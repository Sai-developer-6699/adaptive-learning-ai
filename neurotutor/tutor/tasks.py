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

logger = logging.getLogger(__name__)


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
            
        # ── Step 7: Trigger Task B ────────────────────────────────────────
        logger.info("Triggering Task B (process_next_question_task)...")
        process_next_question_task.delay(session_id, job_id, answer.id)
        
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
def process_next_question_task(session_id, job_id, answer_id):
    """
    Task B: Select next question and generate TTS audio.
    
    Unchanged from TASK-008 — deterministic question selection
    and Piper TTS synthesis.
    """
    logger.info(f"Running Task B: process_next_question_task for session {session_id}")
    
    try:
        job = AsyncJob.objects.get(id=job_id)
        session = TutorInterviewSession.objects.get(id=session_id)
        
        # 1. Select Next Question (Unanswered from the Company Pack)
        logger.info("Step 1: Selecting next question...")
        company_pack = session.company_pack
        all_questions = TutorQuestion.objects.filter(company_pack=company_pack).order_by('id')
        
        answered_question_ids = Answer.objects.filter(session=session).values_list('question_id', flat=True)
        
        next_question = None
        for q in all_questions:
            if q.id not in answered_question_ids:
                next_question = q
                break
                
        # 2. Transition State Machine
        if next_question:
            logger.info(f"Selected next question ID {next_question.id}. Synthesizing TTS...")
            session.current_state = "Listening"
            session.status = "ongoing"
            session.save()
            
            # 3. Generate TTS audio (Piper TTS)
            output_dir = os.path.join(settings.MEDIA_ROOT, "questions")
            output_filename = f"session_{session.id}_question_{next_question.id}.wav"
            output_path = os.path.join(output_dir, output_filename)
            
            tts_service.generate_speech(next_question.question_text, output_path)
            
            # 4. Update Async Job completed
            job.status = 'completed'
            job.completed_at = timezone.now()
            if job.started_at:
                job.duration_ms = int((job.completed_at - job.started_at).total_seconds() * 1000)
            job.progress = 100
            job.result_payload = {
                "evaluation_id": answer_id,
                "next_question_id": next_question.id,
                "audio_url": f"{settings.MEDIA_URL}questions/{output_filename}"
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
                "evaluation_id": answer_id,
                "next_question_id": None,
                "audio_url": None
            }
            job.save()
            
            # Trigger background memory digestion task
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



