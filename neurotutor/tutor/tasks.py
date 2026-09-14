import os
import json
import logging
from celery import shared_task
from django.conf import settings
from django.utils import timezone
from tutor.models import (
    TutorInterviewSession, TutorQuestion, Answer, 
    SemanticEvaluation, VoiceEvaluation, AsyncJob, StudentProfile
)
from tutor.services.stt_service import stt_service
from tutor.services.voice_metrics_service import voice_metrics_service
from tutor.services.tts_service import tts_service
from tutor.services.evaluation_service import evaluation_service
from tutor.services.pri_service import pri_service
from tutor.services.memory_service import memory_service
from tutor.services.depth_scorer import depth_scorer
from tutor.services.followup_generator import followup_generator

logger = logging.getLogger(__name__)


def _select_pack_questions(session):
    """Return active TutorQuestions for the session's pack, filtered cleanly by interview_type when matching questions exist."""
    qs = TutorQuestion.objects.filter(company_pack=session.company_pack, is_active=True).order_by('id')
    itype = (session.interview_type or '').strip().lower()
    if itype in ('behavioral', 'hr'):
        filtered = qs.filter(category='behavioral')
        if filtered.exists():
            return filtered
    elif itype == 'technical':
        filtered = qs.exclude(category='behavioral')
        if filtered.exists():
            return filtered
    return qs


def run_inline_evaluation(session_id, question_id, audio_file_path=None, transcript_text=None, duration_seconds=10.0, job_id=None):
    """
    Runs full evaluation + next-question generation directly in-process (used in background thread
    when a separate Celery worker/Redis broker is not running on Windows).
    """
    from django.db import close_old_connections, transaction
    close_old_connections()
    try:
        job = AsyncJob.objects.get(id=job_id)
        job.started_at = timezone.now()
        job.task_type = "text_evaluation" if transcript_text is not None else "audio_evaluation"
        job.progress = 20
        job.save()

        if transcript_text is not None:
            text_val = " ".join(str(transcript_text).split())
            words = len(text_val.split())
            safe_dur = max(2.0, float(duration_seconds or max(4.0, words / 2.2)))
            transcript_data = {
                "text": text_val,
                "segments": [{"start": 0.0, "end": safe_dur, "text": text_val}],
                "confidence": 1.0,
            }
        else:
            transcript_data = stt_service.transcribe(audio_file_path)
            text_val = transcript_data["text"]
            safe_dur = max(1.0, float(duration_seconds or 2.0))

        job.progress = 40
        job.save()

        metrics = voice_metrics_service.analyze(transcript_data, safe_dur)
        low_quality = False if transcript_text is not None else voice_metrics_service.is_low_quality(metrics)
        voice_score = None if low_quality else voice_metrics_service.compute_voice_score(metrics)

        job.progress = 60
        job.save()

        question = TutorQuestion.objects.get(id=question_id)
        session = TutorInterviewSession.objects.get(id=session_id)
        eval_result = evaluation_service.evaluate(
            transcript_text=text_val,
            rubric_guidelines=question.rubric_guidelines or "",
            expected_keywords=list(question.expected_keywords or []),
        )

        job.progress = 80
        job.save()

        answer = Answer.objects.create(
            session=session,
            question=question,
            transcript_text=text_val,
            audio_duration_seconds=safe_dur,
        )
        SemanticEvaluation.objects.create(
            answer=answer,
            score=eval_result.semantic_score / 10.0,
            evidence_quotes=[],
            matching_concepts=eval_result.mentioned_concepts,
            missing_concepts=eval_result.missing_concepts,
            strengths="; ".join(eval_result.strengths) if eval_result.strengths else "",
            weaknesses="; ".join(eval_result.weaknesses) if eval_result.weaknesses else "",
            confidence=eval_result.confidence,
            feedback=f"Coverage: {eval_result.concept_coverage_pct}%, Depth: {eval_result.llm_depth_score}/100",
            evaluator_model=eval_result.evaluator_model,
            recommended_topics=eval_result.recommended_topics,
            score_explanation=eval_result.score_explanation,
            evaluation_version="v2",
        )
        VoiceEvaluation.objects.create(
            answer=answer,
            pace_wpm=metrics["pace_wpm"],
            filler_words_count=metrics["filler_words_count"],
            filler_words_detected=metrics["filler_words_detected"],
            pause_duration_seconds=metrics["pause_duration_seconds"],
            clarity_score=voice_score / 100.0 if voice_score is not None else None,
            transcription_confidence=metrics["transcription_confidence"],
            voice_metrics_version=metrics["voice_metrics_version"],
            voice_quality_low=low_quality,
        )

        if audio_file_path and os.path.exists(audio_file_path):
            try:
                os.remove(audio_file_path)
            except Exception:
                pass

        try:
            StudentProfile.objects.get_or_create(student=session.student, college=session.college)
            with transaction.atomic():
                profile = StudentProfile.objects.select_for_update().get(
                    student=session.student,
                    college=session.college,
                )
                pri_service.update_aggregates(profile, eval_result, voice_score, session)
        except Exception as e_mem:
            logger.error(f"Failed to update student profile: {e_mem}")

        try:
            depth_result = depth_scorer.score(
                transcript=text_val,
                expected_keywords=list(question.expected_keywords or []),
            )
        except Exception:
            depth_result = None

        process_next_question_task(session_id, job_id, answer.id, depth_result, run_inline=True)
    except Exception as exc:
        logger.exception(f"Error in run_inline_evaluation: {exc}")
        try:
            job = AsyncJob.objects.get(id=job_id)
            job.status = 'failed'
            job.completed_at = timezone.now()
            job.error_code = 'eval_error'
            job.save()
        except Exception:
            pass
    finally:
        close_old_connections()


@shared_task(bind=True, max_retries=3, queue='evaluation_queue')
def process_evaluation_task(self, session_id, question_id, audio_file_path, duration_seconds, job_id):
    """
    Task A: Full evaluation pipeline (TASK-009 v3).

    1. STT transcription (faster-whisper)
    2. Voice metrics extraction + voice score computation
    3. Rubric-based semantic evaluation (deterministic + LLM)
    4. Save evaluation records (SemanticEvaluation, VoiceEvaluation)
    5. Delete temp audio
    6. Update student profile + PRI aggregates
    7. Trigger Task B (next question + TTS)
    """
    logger.info(f"Running Task A: process_evaluation_task for session {session_id}, question {question_id}")
    
    try:
        # Load AsyncJob tracker
        job = AsyncJob.objects.get(id=job_id)
        job.started_at = timezone.now()
        job.task_type = "audio_evaluation"
        job.progress = 20
        job.save()
        
        # ── Step 1: STT Transcription ─────────────────────────────────────
        logger.info("Step 1: Running STT transcription...")
        transcript_data = stt_service.transcribe(audio_file_path)
        transcript_text = transcript_data["text"]
        
        job.progress = 40
        job.save()
        
        # ── Step 2: Voice Metrics + Score ─────────────────────────────────
        logger.info("Step 2: Extracting voice metrics...")
        metrics = voice_metrics_service.analyze(transcript_data, duration_seconds)
        
        low_quality = voice_metrics_service.is_low_quality(metrics)
        if low_quality:
            voice_score = None  # "unavailable", NOT zero
            logger.warning("Audio flagged as low quality — voice score unavailable")
        else:
            voice_score = voice_metrics_service.compute_voice_score(metrics)
        
        job.progress = 60
        job.save()
        
        # ── Step 3: Rubric-Based Semantic Evaluation ──────────────────────
        logger.info("Step 3: Running rubric-based semantic evaluation...")
        question = TutorQuestion.objects.get(id=question_id)
        session = TutorInterviewSession.objects.get(id=session_id)
        
        eval_result = evaluation_service.evaluate(
            transcript_text=transcript_text,
            rubric_guidelines=question.rubric_guidelines or "",
            expected_keywords=list(question.expected_keywords or []),
        )
        
        logger.info(
            "Evaluation complete: score=%d, coverage=%.1f%%, depth=%d, model=%s, latency=%dms",
            eval_result.semantic_score,
            eval_result.concept_coverage_pct,
            eval_result.llm_depth_score,
            eval_result.evaluator_model,
            eval_result.latency_ms,
        )
        
        job.progress = 80
        job.save()
        
        # ── Step 4: Save Evaluation Records ───────────────────────────────
        logger.info("Step 4: Saving evaluation records to database...")
        answer = Answer.objects.create(
            session=session,
            question=question,
            transcript_text=transcript_text,
            audio_duration_seconds=duration_seconds,
        )
        
        SemanticEvaluation.objects.create(
            answer=answer,
            score=eval_result.semantic_score / 10.0,  # Store as 0-10.00 DECIMAL
            evidence_quotes=[],                        # No fabricated quotes
            matching_concepts=eval_result.mentioned_concepts,
            missing_concepts=eval_result.missing_concepts,
            strengths="; ".join(eval_result.strengths) if eval_result.strengths else "",
            weaknesses="; ".join(eval_result.weaknesses) if eval_result.weaknesses else "",
            confidence=eval_result.confidence,
            feedback=f"Coverage: {eval_result.concept_coverage_pct}%, Depth: {eval_result.llm_depth_score}/100",
            evaluator_model=eval_result.evaluator_model,
            recommended_topics=eval_result.recommended_topics,
            score_explanation=eval_result.score_explanation,
            evaluation_version="v2",
        )
        
        VoiceEvaluation.objects.create(
            answer=answer,
            pace_wpm=metrics["pace_wpm"],
            filler_words_count=metrics["filler_words_count"],
            filler_words_detected=metrics["filler_words_detected"],
            pause_duration_seconds=metrics["pause_duration_seconds"],
            clarity_score=voice_score / 100.0 if voice_score is not None else None,
            transcription_confidence=metrics["transcription_confidence"],
            voice_metrics_version=metrics["voice_metrics_version"],
            voice_quality_low=low_quality,
        )
        
        # ── Step 5: Cleanup temp audio ────────────────────────────────────
        logger.info("Step 5: Cleaning up temporary audio file...")
        if os.path.exists(audio_file_path):
            try:
                os.remove(audio_file_path)
            except Exception as e_del:
                logger.warning(f"Could not delete temp audio file {audio_file_path}: {e_del}")
                
        # ── Step 6: Update Student Profile + PRI ──────────────────────────
        logger.info("Step 6: Updating student profile and PRI aggregates...")
        try:
            from django.db import transaction
            StudentProfile.objects.get_or_create(
                student=session.student,
                college=session.college
            )
            with transaction.atomic():
                profile = StudentProfile.objects.select_for_update().get(
                    student=session.student,
                    college=session.college
                )
                pri_service.update_aggregates(profile, eval_result, voice_score, session)
                logger.info(
                    "PRI updated: readiness=%.1f, best=%.1f, trend=%+.1f",
                    float(profile.readiness_index),
                    float(profile.best_pri or 0),
                    float(profile.improvement_trend),
                )
        except Exception as e_mem:
            logger.error(f"Failed to update student profile: {e_mem}")
            
        # ── Step 6.5: Depth Scoring for conversational routing ─────────────
        logger.info("Step 6.5: Running depth analysis on transcript...")
        try:
            depth_result = depth_scorer.score(
                transcript=transcript_text,
                expected_keywords=list(question.expected_keywords or []),
            )
            logger.info(
                "Depth analysis: score=%d, should_probe=%s, reason=%s, keywords=%s",
                depth_result.depth_score,
                depth_result.should_probe,
                depth_result.probe_reason,
                depth_result.detected_keywords,
            )
        except Exception as e_depth:
            logger.warning(f"Depth scoring failed (non-critical): {e_depth}")
            depth_result = None

        # ── Step 7: Trigger Task B ────────────────────────────────────────
        logger.info("Triggering Task B (process_next_question_task)...")
        process_next_question_task.delay(session_id, job_id, answer.id, depth_result)
        
    except Exception as exc:
        logger.exception(f"Error in process_evaluation_task: {exc}")
        try:
            job = AsyncJob.objects.get(id=job_id)
            job.status = 'failed'
            job.completed_at = timezone.now()
            if job.started_at:
                job.duration_ms = int((job.completed_at - job.started_at).total_seconds() * 1000)
            job.error_code = 'stt_error' if 'Whisper' in str(exc) else 'eval_error'
            job.save()
        except Exception:
            pass
        raise self.retry(exc=exc)

@shared_task(queue='tts_queue')
def process_next_question_task(session_id, job_id, answer_id, depth_result=None, run_inline=False):
    """
    Task B: Select next question, generate conversational response.

    Now enhanced with:
      - Depth-aware probing: if depth_result.should_probe, the same question
        is returned with a targeted follow-up probe (response_type='probe').
      - Groq follow-up generator: produces natural acknowledgment + question.
      - Enriched result payload: {acknowledgment, question_text, response_type,
        next_question_id, depth_score, audio_url}
    """
    logger.info(f"Running Task B: process_next_question_task for session {session_id}")
    
    try:
        job = AsyncJob.objects.get(id=job_id)
        session = TutorInterviewSession.objects.get(id=session_id)
        
        # 1. Select Next Question (Unanswered from the Company Pack)
        logger.info("Step 1: Selecting next question...")
        all_questions = _select_pack_questions(session)
        answered_question_ids = list(
            Answer.objects.filter(session=session).values_list('question_id', flat=True)
        )

        # Get the current answered question (the one just submitted)
        current_answer = Answer.objects.get(id=answer_id)
        current_question = current_answer.question

        # Determine probe count for the current question
        current_q_answers = Answer.objects.filter(
            session=session, question=current_question
        ).count()
        MAX_PROBES = 2  # max re-probes per question before forcing progression

        # If depth scoring says probe AND we haven't exceeded the probe limit,
        # stay on the current question and return a probe follow-up
        force_probe = (
            depth_result is not None
            and depth_result.should_probe
            and current_q_answers <= MAX_PROBES
        )

        next_question = None
        if not force_probe:
            for q in all_questions:
                if q.id not in answered_question_ids:
                    next_question = q
                    break
                
        # 2. Transition State Machine
        if force_probe or next_question:
            target_question = current_question if force_probe else next_question
            logger.info(
                f"{'Probing current' if force_probe else 'Advancing to next'} question ID {target_question.id}."
            )
            session.current_state = "Listening"
            session.status = "ongoing"
            session.save()

            # 3. Generate Conversational Response (acknowledgment + question)
            logger.info("Step 3: Generating conversational response via Groq...")
            conv_response = None
            try:
                # For probes, next_question_text is the same question or a probe variant
                # For progression, it's the next real question
                next_q_text = target_question.question_text

                conv_response = followup_generator.generate(
                    transcript=current_answer.transcript_text or "",
                    depth_result=depth_result,
                    next_question_text=next_q_text,
                    detected_keywords=(depth_result.detected_keywords if depth_result else []),
                )
                logger.info(
                    "Conversational response generated: type=%s, ack=%s",
                    conv_response["response_type"],
                    conv_response["acknowledgment"][:60],
                )
            except Exception as e_conv:
                logger.warning(f"Conversational response generation failed: {e_conv}")
                conv_response = {
                    "acknowledgment": "Let me ask you the next question.",
                    "question_text": target_question.question_text,
                    "response_type": "probe" if force_probe else "next",
                }

            # 4. Generate TTS audio if a real TTS backend is available
            output_dir = os.path.join(settings.MEDIA_ROOT, "questions")
            os.makedirs(output_dir, exist_ok=True)
            output_filename = f"session_{session.id}_question_{target_question.id}_conv.wav"
            output_path = os.path.join(output_dir, output_filename)

            audio_url = None
            if tts_service.is_tts_available():
                # TTS for the full conversational turn (ack + question combined)
                full_text = f"{conv_response['acknowledgment']} {conv_response['question_text']}"
                if tts_service.generate_real_speech(full_text, output_path):
                    audio_url = f"{settings.MEDIA_URL}questions/{output_filename}"

            # 5. Update Async Job completed
            job.status = 'completed'
            job.completed_at = timezone.now()
            if job.started_at:
                job.duration_ms = int((job.completed_at - job.started_at).total_seconds() * 1000)
            job.progress = 100
            job.result_payload = {
                "evaluation_id": answer_id,
                # Conversational context for frontend two-phase playback
                "acknowledgment":  conv_response["acknowledgment"],
                "question_text":   conv_response["question_text"],
                "response_type":   conv_response["response_type"],  # "probe" | "next"
                "probe_count":     current_q_answers,
                "depth_score":     depth_result.depth_score if depth_result else None,
                # Question routing
                "next_question_id":  target_question.id,
                "is_probe":          force_probe,
                "audio_url":         audio_url,
            }
            job.save()
        else:
            logger.info("No more questions. Completing mock interview session.")
            session.current_state = "Completed"
            session.status = "completed"
            session.save()
            
            # Update session completion count on profile
            try:
                from django.db import transaction
                from decimal import Decimal
                StudentProfile.objects.get_or_create(
                    student=session.student,
                    college=session.college,
                )
                with transaction.atomic():
                    profile = StudentProfile.objects.select_for_update().get(
                        student=session.student,
                        college=session.college,
                    )
                    profile.completed_sessions += 1
                    
                    pri_data = pri_service.compute_pri(profile)
                    profile.readiness_index = Decimal(str(pri_data["pri"]))
                    profile.latest_pri = profile.readiness_index
                    if profile.best_pri is None or profile.readiness_index > profile.best_pri:
                        profile.best_pri = profile.readiness_index
                    if profile.first_pri is None:
                        profile.first_pri = profile.readiness_index
                    if profile.first_pri and profile.first_pri > 0:
                        profile.improvement_trend = profile.readiness_index - profile.first_pri
                        
                    profile.save()
                    logger.info("Session completion count incremented and PRI recalculated for profile %s", profile)
            except Exception as e_mem:
                logger.error(f"Failed to update session completion aggregates: {e_mem}")
            
            job.status = 'completed'
            job.completed_at = timezone.now()
            if job.started_at:
                job.duration_ms = int((job.completed_at - job.started_at).total_seconds() * 1000)
            job.progress = 100
            job.result_payload = {
                "evaluation_id":  answer_id,
                "acknowledgment": "Thank you for your time. You've completed all the questions. That was an excellent session.",
                "question_text":  None,
                "response_type":  "complete",
                "depth_score":    depth_result.depth_score if depth_result else None,
                "next_question_id": None,
                "is_probe":       False,
                "audio_url":      None,
            }
            job.save()
            
            # Trigger background memory digestion (inline when worker not running)
            if run_inline:
                try:
                    memory_service.digest_session(session_id)
                except Exception as e_dig:
                    logger.warning(f"Inline session digestion skipped: {e_dig}")
            else:
                digest_session_task.delay(session_id)
            
    except Exception as e:
        logger.exception(f"Error in process_next_question_task: {e}")
        try:
            job = AsyncJob.objects.get(id=job_id)
            job.status = 'failed'
            job.completed_at = timezone.now()
            if job.started_at:
                job.duration_ms = int((job.completed_at - job.started_at).total_seconds() * 1000)
            job.error_code = 'tts_error'
            job.save()
        except Exception:
            pass
        raise e


@shared_task(queue='evaluation_queue')
def digest_session_task(session_id):
    """
    Background worker task to digest mock session performance (TASK-010).
    """
    logger.info(f"Triggering background digestion for session {session_id}")
    memory_service.digest_session(session_id)


@shared_task(queue='evaluation_queue')
def apply_concept_decay_task():
    """
    Daily cron task to flag untested concepts as stale (TASK-010).
    """
    logger.info("Triggering daily concept decay review")
    memory_service.mark_all_stale_concepts()


@shared_task(queue='evaluation_queue')
def generate_cohort_snapshot_task(college_id):
    """
    Rebuild the cohort analytics snapshot for a college (TASK-011).
    """
    logger.info(f"Generating cohort analytics snapshot for college {college_id}")
    memory_service.generate_cohort_snapshot(college_id)


@shared_task(queue='evaluation_queue')
def rebuild_all_cohort_snapshots_task():
    """
    Periodic task to trigger snapshot rebuilds for all colleges (TASK-011).
    """
    from tutor.models import PlacementCell
    colleges = PlacementCell.objects.all()
    logger.info(f"Rebuilding cohort snapshots for {colleges.count()} colleges")
    for cell in colleges:
        generate_cohort_snapshot_task.delay(cell.id)



