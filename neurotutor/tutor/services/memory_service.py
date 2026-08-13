"""
tutor/services/memory_service.py

Long-term memory service for Student Profile updates (TASK-010).
Handles session digestion, running average concept mastery tracking,
mistake count frequencies, staleness flags, and profile snapshotting.
"""

import logging
import time
from datetime import datetime
from decimal import Decimal
from django.conf import settings
from django.utils import timezone
from asgiref.sync import async_to_sync

from tutor.models import TutorInterviewSession, StudentProfile, StudentProfileSnapshot, SemanticEvaluation, Answer
from tutor.agents.base import get_groq_client, parse_json_response
from tutor.services.pri_service import pri_service

logger = logging.getLogger(__name__)


class MemoryService:
    """
    Singleton service implementing Student Memory and Profile digestion.
    """

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(MemoryService, cls).__new__(cls)
            logger.info("MemoryService initialised")
        return cls._instance

    def digest_session(self, session_id: int) -> None:
        """
        Main entry point for session completion digestion.
        Calculates session score, updates concept mastery running averages,
        tracks recurring mistake frequencies, generates AI gap summaries,
        and saves a historical profile snapshot.
        """
        logger.info(f"Digesting mock session {session_id}...")
        
        try:
            session = TutorInterviewSession.objects.get(id=session_id)
        except TutorInterviewSession.DoesNotExist:
            logger.error(f"Mock session {session_id} does not exist.")
            return

        answers = Answer.objects.filter(session=session)
        if not answers.exists():
            logger.warning(f"No answers found for session {session_id}. Skipping digestion.")
            return

        # Fetch semantic evaluations for these answers
        evals = SemanticEvaluation.objects.filter(answer__in=answers)
        if not evals.exists():
            logger.warning(f"No semantic evaluations found for session {session_id}. Skipping digestion.")
            return

        # 1. Calculate Session Score
        total_eval_score = sum(float(se.score) for se in evals)
        avg_score_10 = total_eval_score / evals.count()
        session_score = round(avg_score_10 * 10.0, 1)  # scale 0-10 -> 0-100
        session.session_score = Decimal(str(session_score))

        # 2. Get/Create Student Profile
        profile, _ = StudentProfile.objects.get_or_create(
            student=session.student,
            college=session.college
        )

        # Ensure JSON fields are dicts
        concept_mastery = dict(profile.concept_mastery or {})
        recurring_mistakes = dict(profile.recurring_mistakes or {})
        concept_last_tested = dict(profile.concept_last_tested or {})
        stale_concepts = dict(profile.stale_concepts or {})

        now_iso = timezone.now().isoformat()
        
        # 3. Process each answer for Concept Mastery and Recurring Mistakes
        for se in evals:
            # Match expected concept name from the answer's question
            question = se.answer.question
            concept_name = question.company_pack.company_name if question else "General"
            
            # Semantic score for this answer (scale 0-100)
            answer_score = float(se.score) * 10.0
            
            # Update last tested timestamp
            concept_last_tested[concept_name] = now_iso
            
            # Concept Mastery Running Average:
            # 60% latest score + 40% historical mastery (defaults to 100% on first test)
            if concept_name in concept_mastery:
                old_mastery = float(concept_mastery[concept_name])
                new_mastery = round(0.6 * answer_score + 0.4 * old_mastery, 1)
            else:
                new_mastery = round(answer_score, 1)
            concept_mastery[concept_name] = new_mastery

            # Recurring Mistakes tracking:
            # Increment failure counter if answer score is under 50
            if answer_score < 50.0:
                recurring_mistakes[concept_name] = recurring_mistakes.get(concept_name, 0) + 1

        profile.concept_mastery = concept_mastery
        profile.recurring_mistakes = recurring_mistakes
        profile.concept_last_tested = concept_last_tested

        # 4. Synchronize derived strong / weak concepts lists
        profile.strong_concepts = [c for c, m in concept_mastery.items() if float(m) >= 70.0]
        profile.weak_concepts = [c for c, m in concept_mastery.items() if float(m) < 50.0]

        # 5. Check and update Stale Concepts
        self._update_staleness(concept_last_tested, stale_concepts)
        profile.stale_concepts = stale_concepts

        # 6. Generate Session Summary (LLM or deterministic fallback)
        summary = self._generate_session_summary(answers, evals, profile.strong_concepts, profile.weak_concepts)
        session.session_summary = summary
        profile.profile_summary = summary  # Set latest summary

        # 7. Recalculate PRI readiness index from running aggregates
        pri_data = pri_service.compute_pri(profile)
        profile.readiness_index = Decimal(str(pri_data["pri"]))
        profile.latest_pri = profile.readiness_index
        
        if profile.first_pri is None:
            profile.first_pri = profile.readiness_index
        if profile.best_pri is None or profile.readiness_index > profile.best_pri:
            profile.best_pri = profile.readiness_index
        if profile.first_pri and profile.first_pri > 0:
            profile.improvement_trend = profile.readiness_index - profile.first_pri

        # Save updates to session and profile
        session.save()
        profile.save()

        # 8. Create historical Profile Snapshot
        StudentProfileSnapshot.objects.create(
            student=profile.student,
            session=session,
            profile_summary=profile.profile_summary,
            readiness_index=profile.readiness_index,
            concept_mastery=profile.concept_mastery,
            recurring_mistakes=profile.recurring_mistakes,
            stale_concepts=profile.stale_concepts
        )

        logger.info(
            f"Mock session {session_id} digested. Score: {session_score}, Summary: '{summary}', PRI: {profile.readiness_index}"
        )

    def mark_all_stale_concepts(self) -> int:
        """
        Invoked by a daily cron job. Scans all student profiles, checks
        untested concepts (inactivity > 30 days), updates stale mapping,
        and recalculates PRI indices.
        
        Returns
        -------
        int
            Count of modified profiles.
        """
        logger.info("Running daily concept staleness evaluation...")
        profiles = StudentProfile.objects.all()
        modified_count = 0

        for profile in profiles:
            concept_last_tested = dict(profile.concept_last_tested or {})
            stale_concepts = dict(profile.stale_concepts or {})
            
            if not concept_last_tested:
                continue

            changed = self._update_staleness(concept_last_tested, stale_concepts)
            if changed:
                profile.stale_concepts = stale_concepts
                # Recalculate PRI (in case completion rates or other aggregates changed)
                pri_data = pri_service.compute_pri(profile)
                profile.readiness_index = Decimal(str(pri_data["pri"]))
                profile.save()
                modified_count += 1

        logger.info(f"Daily concept staleness complete. Updated {modified_count} profiles.")
        return modified_count

    def generate_cohort_snapshot(self, college_id: int) -> None:
        """
        Computes cohort-wide performance metrics for a college and saves a
        historical CohortAnalyticsSnapshot (TASK-011).
        """
        from tutor.models import Student, StudentProfile, CohortAnalyticsSnapshot, PlacementCell
        from django.db.models import Avg, Sum
        
        try:
            college = PlacementCell.objects.get(id=college_id)
        except PlacementCell.DoesNotExist:
            logger.error(f"PlacementCell {college_id} does not exist. Skipping cohort snapshot.")
            return

        students = Student.objects.filter(college=college)
        cohort_size = students.count()
        if cohort_size == 0:
            logger.warning(f"No students found for college {college.name}. Creating empty snapshot.")
            CohortAnalyticsSnapshot.objects.create(
                college=college,
                avg_pri=Decimal("0.00"),
                completion_rate=Decimal("0.00"),
                active_students=0,
                weak_concepts=[]
            )
            return

        profiles = StudentProfile.objects.filter(college=college)
        
        # 1. Average Cohort PRI
        avg_pri_val = profiles.aggregate(Avg('readiness_index'))['readiness_index__avg'] or 0.0
        avg_pri = Decimal(str(round(avg_pri_val, 2)))

        # 2. Completion Rate
        total_comp = profiles.aggregate(sum_comp=Sum('completed_sessions'), sum_tot=Sum('total_sessions'))
        sum_comp = total_comp['sum_comp'] or 0
        sum_tot = total_comp['sum_tot'] or 0
        if sum_tot > 0:
            completion_rate = Decimal(str(round((sum_comp / sum_tot) * 100.0, 2)))
        else:
            completion_rate = Decimal("0.00")

        # 3. Active Students (created session in the last 7 days)
        from django.utils import timezone
        from datetime import timedelta
        from tutor.models import TutorInterviewSession
        cutoff = timezone.now() - timedelta(days=7)
        active_students = TutorInterviewSession.objects.filter(
            college=college,
            created_at__gte=cutoff
        ).values('student').distinct().count()

        # 4. Weak Concepts (bottom 3 concepts by cohort average score)
        concept_scores = {}  # {concept_name: [scores]}
        for profile in profiles:
            concept_mastery = profile.concept_mastery or {}
            for concept, score in concept_mastery.items():
                if concept not in concept_scores:
                    concept_scores[concept] = []
                concept_scores[concept].append(float(score))

        weak_concepts = []
        for concept, scores in concept_scores.items():
            if scores:
                avg_score = sum(scores) / len(scores)
                # Convert 0-100 concept mastery to 0-10 scale
                avg_score_10 = round(avg_score / 10.0, 1)
                weak_concepts.append({
                    "concept": concept,
                    "average_score": avg_score_10
                })
        
        # Sort ascending by score and take top 3
        weak_concepts.sort(key=lambda x: x["average_score"])
        weak_concepts = weak_concepts[:3]

        # 5. Save Snapshot
        CohortAnalyticsSnapshot.objects.create(
            college=college,
            avg_pri=avg_pri,
            completion_rate=completion_rate,
            active_students=active_students,
            weak_concepts=weak_concepts
        )
        logger.info(f"Cohort snapshot generated for {college.name}. avg_pri: {avg_pri}, active: {active_students}")

    # ── Helpers ───────────────────────────────────────────────────────────

    def _update_staleness(self, last_tested: dict, stale_map: dict) -> bool:
        """
        Helper to scan last tested timestamps and update staleness in-place.
        Returns True if any changes were made, False otherwise.
        """
        now = timezone.now()
        changed = False
        
        for concept_name, ts_str in last_tested.items():
            try:
                ts = datetime.fromisoformat(ts_str)
                # Ensure timezone-aware
                if timezone.is_naive(ts):
                    ts = timezone.make_aware(ts)
                
                days_inactive = (now - ts).days
                is_stale = days_inactive > 30
                
                if stale_map.get(concept_name) != is_stale:
                    stale_map[concept_name] = is_stale
                    changed = True
            except (ValueError, TypeError) as e:
                logger.warning(f"Could not parse timestamp '{ts_str}' for concept '{concept_name}': {e}")
                
        return changed

    def _generate_session_summary(self, answers, evals, strong_concepts, weak_concepts) -> str:
        """
        Generate technical gap summary. Uses settings MEMORY_SUMMARY_ENABLED
        to decide whether to call Groq or use the deterministic fallback.
        """
        enabled = getattr(settings, "MEMORY_SUMMARY_ENABLED", True)
        model = getattr(settings, "MEMORY_SUMMARY_MODEL", "openai/gpt-oss-120b")
        
        # Build deterministic fallback summary
        strong_str = ", ".join(strong_concepts) if strong_concepts else "None"
        weak_str = ", ".join(weak_concepts) if weak_concepts else "None"
        fallback_summary = f"Strong concepts: [{strong_str}]. Weaknesses detected: [{weak_str}]."

        if not enabled:
            return fallback_summary

        # Build prompt from session Q&A
        qa_pairs = []
        for ans in answers:
            q_text = ans.question.question_text if ans.question else "Q"
            ans_text = ans.transcript_text or ""
            qa_pairs.append(f"Question: {q_text}\nAnswer Transcript: \"{ans_text}\"")
        
        prompt = (
            "You are an expert technical interviewer summarizing a mock interview session.\n"
            "Review the following question and student response pairs from the session:\n\n"
            + "\n\n".join(qa_pairs)
            + "\n\n"
            "Identify the main technical gaps and summarize the student's primary technical weakness/gap in this session in exactly one concise sentence.\n"
            "Do not output any introductory, conversational, or markdown wrapper text."
        )

        try:
            client = get_groq_client()

            async def _async_summary() -> str:
                response = await client.chat.completions.create(
                    model=model,
                    messages=[{"role": "user", "content": prompt}],
                    temperature=0.3,
                    max_tokens=300,
                    reasoning_effort="low",
                    timeout=8,
                )
                return response.choices[0].message.content.strip()

            result = async_to_sync(_async_summary)()
            if result:
                # Remove any surrounding quotes from LLM
                if result.startswith('"') and result.endswith('"'):
                    result = result[1:-1].strip()
                return result
        except Exception as exc:
            logger.warning(f"MemoryService LLM summary call failed: {exc}. Falling back to deterministic summary.")
            
        return fallback_summary


# ── Module-level singleton ────────────────────────────────────────────────────
memory_service = MemoryService()
