import os
import sys
import django
from datetime import date
from decimal import Decimal
from unittest.mock import patch

# Bootstrap Django
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "neurotutor.settings")
django.setup()

from django.conf import settings
settings.CELERY_TASK_ALWAYS_EAGER = True
if "testserver" not in settings.ALLOWED_HOSTS:
    settings.ALLOWED_HOSTS.append("testserver")

from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status

from tutor.models import (
    PlacementCell, Student, CompanyPack, TutorQuestion,
    TutorInterviewSession, Answer, SemanticEvaluation,
    VoiceEvaluation, StudentProfile
)
from tutor.services.evaluation_service import evaluation_service, EvaluationResult
from tutor.services.pri_service import pri_service
from tutor.services.voice_metrics_service import voice_metrics_service

User = get_user_model()
PASS = "[PASS]"
FAIL = "[FAIL]"

results = {"passed": 0, "failed": 0}

def check(label, condition, detail=""):
    if condition:
        print(f"  {PASS}  {label}")
        results["passed"] += 1
    else:
        print(f"  {FAIL}  {label}" + (f"\n         → {detail}" if detail else ""))
        results["failed"] += 1

def run_integration_tests():
    print(f"\n{'='*60}")
    print("  RUNNING EVALUATION ENGINE INTEGRATION TESTS (TASK-009)")
    print(f"{'='*60}\n")

    # Clean test tables
    User.objects.filter(email__endswith="@evalengine.test").delete()
    PlacementCell.objects.filter(name__startswith="EvalTestCollege").delete()

    try:
        # 1. Setup Test Data
        college = PlacementCell.objects.create(name="EvalTestCollege", domain="eval.test")
        student_user = User.objects.create_user(email="stud@evalengine.test", password="Password123!", name="Eval Student")
        student = Student.objects.create(user=student_user, college=college, roll_number="E-001", cohort_year=2026, branch="CS")
        
        staff_user = User.objects.create_user(email="staff@evalengine.test", password="Password123!", name="Staff User", is_staff=True)

        pack = CompanyPack.objects.create(college=college, company_name="Google", refresh_date=date.today())
        
        # Test Case 1: Deterministic Concept Matching with aliases
        print("Test 1: Concept Matching with Aliases")
        transcript = "We use REST APIs because they are stateless and run over HTTP."
        expected_keywords = [
            {"concept": "Statelessness", "aliases": ["stateless", "does not maintain state"]},
            {"concept": "HTTP", "aliases": []},
            {"concept": "GraphQL", "aliases": ["graphql query"]}
        ]
        mentioned, missing, coverage = evaluation_service._match_concepts(transcript, expected_keywords)
        check("Mentioned list has Statelessness", "Statelessness" in mentioned)
        check("Mentioned list has HTTP", "HTTP" in mentioned)
        check("Missing list has GraphQL", "GraphQL" in missing)
        check("Coverage percentage is 66.67%", round(coverage, 2) == 66.67)

        # Test Case 2: Deterministic Concept Matching - Plain strings
        print("Test 2: Concept Matching - Plain Strings")
        plain_keywords = ["REST", "HTTP", "GraphQL"]
        mentioned_p, missing_p, coverage_p = evaluation_service._match_concepts(transcript, plain_keywords)
        check("Mentioned list has REST", "REST" in mentioned_p)
        check("Mentioned list has HTTP", "HTTP" in mentioned_p)
        check("Missing list has GraphQL", "GraphQL" in missing_p)
        check("Coverage percentage is 66.67%", round(coverage_p, 2) == 66.67)

        # Test Case 3: Score Blending (70% coverage + 30% LLM depth)
        print("Test 3: Score Blending Logic")
        # Mock _call_groq to return a valid depth evaluation
        with patch.object(evaluation_service, "_call_groq") as mock_groq:
            mock_groq.return_value = '{"depth_score": 80, "strengths": ["Clear definition"], "weaknesses": ["Missed caching"], "recommended_topics": ["Caching"]}'
            
            res = evaluation_service.evaluate(
                transcript_text=transcript,
                rubric_guidelines="Explain REST constraints.",
                expected_keywords=expected_keywords
            )
            # Coverage is 66.67% (from Test 1). LLM Depth is 80.
            # Blend score: 0.70 * 66.666... + 0.30 * 80 = 46.67 + 24 = 70.67 -> round to 71.
            check("Blended semantic score is 71", res.semantic_score == 71)
            check("LLM Depth score is 80", res.llm_depth_score == 80)
            check("Confidence is 0.85", res.confidence == 0.85)
            check("Evaluator model is groq-llama-3.3", res.evaluator_model == "groq-llama-3.3")

        # Test Case 4: LLM Fallback Graceful Degradation
        print("Test 4: LLM Fallback Graceful Degradation")
        # Force LLM error to trigger fallback
        with patch.object(evaluation_service, "_call_groq", side_effect=Exception("Timeout")):
            res_fallback = evaluation_service.evaluate(
                transcript_text=transcript,
                rubric_guidelines="Explain REST constraints.",
                expected_keywords=expected_keywords
            )
            # Blended score should be 100% deterministic coverage (66.67% -> round to 67)
            check("Blended score is 67 under fallback", res_fallback.semantic_score == 67)
            check("LLM Depth score is 0", res_fallback.llm_depth_score == 0)
            check("Confidence is 0.40", res_fallback.confidence == 0.40)
            check("Evaluator model is keyword-fallback", res_fallback.evaluator_model == "keyword-fallback")

        # Test Case 5: O(1) PRI Service Computations
        print("Test 5: O(1) PRI Service Aggregate Updates")
        profile = StudentProfile.objects.create(student=student, college=college)
        
        session = TutorInterviewSession.objects.create(
            student=student, college=college, company_pack=pack,
            interview_type="technical", status="completed"
        )
        
        eval_res = EvaluationResult(
            semantic_score=80, concept_coverage_pct=100.0, llm_depth_score=80,
            mentioned_concepts=["REST", "HTTP"], missing_concepts=[],
            strengths=["Excellent"], weaknesses=[], score_explanation=["Ok"],
            confidence=0.85, recommended_topics=[], evaluator_model="groq-llama-3.3",
            latency_ms=100
        )
        
        profile.total_sessions = 1
        profile.completed_sessions = 1
        pri_service.update_aggregates(profile, eval_res, voice_score=90, session=session)
        
        # Verify aggregates
        check("Semantic score sum is 8.0", float(profile.total_semantic_score_sum) == 8.0)
        check("Semantic count is 1", profile.total_semantic_count == 1)
        check("Voice score sum is 90.0", float(profile.total_voice_score_sum) == 90.0)
        check("Voice count is 1", profile.total_voice_count == 1)
        check("Concepts covered is 2", profile.total_concepts_covered == 2)
        check("Concepts expected is 2", profile.total_concepts_expected == 2)
        
        # PRI component values check:
        # T_d = (8.0 / 1) * 10 = 80
        # C_c = (2 / 2) * 100 = 100
        # C_m = (1 / 1) * 100 = 100
        # V_d = 90 / 1 = 90
        # PRI = 0.50 * 80 + 0.20 * 100 + 0.15 * 100 + 0.15 * 90 = 40 + 20 + 15 + 13.5 = 88.5
        check("Readiness Index computed correctly (88.5)", float(profile.readiness_index) == 88.5)
        check("First PRI set to 88.5", float(profile.first_pri) == 88.5)
        check("Best PRI set to 88.5", float(profile.best_pri) == 88.5)
        check("Latest PRI set to 88.5", float(profile.latest_pri) == 88.5)
        check("Improvement trend is 0.0", float(profile.improvement_trend) == 0.0)

        # Test Case 6: Audio Quality Gate
        print("Test 6: Audio Quality Gate (Low Quality Audio)")
        low_quality_metrics = {
            "pace_wpm": 0,  # no words
            "filler_words_count": 0,
            "pause_duration_seconds": 0.0,
            "clarity_score": 0.0,
            "transcription_confidence": 0.15  # very low confidence
        }
        is_low = voice_metrics_service.is_low_quality(low_quality_metrics)
        check("Metrics correctly classified as low quality", is_low is True)
        
        # Test Case 7: Student Dashboard API
        print("Test 7: Student Dashboard API & Tenant Isolation")
        client = APIClient()
        
        # A. Authenticated as the student in question
        client.force_authenticate(user=student_user)
        res_dash = client.get(f"/api/v1/dashboard/student/{student.id}/")
        check("Student dashboard access 200 OK", res_dash.status_code == status.HTTP_200_OK)
        check("Dashboard readiness_score is 88", res_dash.data.get("readiness_score") == 88)
        check("Dashboard roll_number matches E-001", res_dash.data.get("roll_number") == "E-001")
        
        # B. Attempt to access other student (isolation check)
        other_user = User.objects.create_user(email="other@evalengine.test", password="Password123!", name="Other Student")
        other_student = Student.objects.create(user=other_user, college=college, roll_number="E-002", cohort_year=2026, branch="CS")
        
        res_dash_unauth = client.get(f"/api/v1/dashboard/student/{other_student.id}/")
        check("Accessing other student's dashboard returns 403 Forbidden", res_dash_unauth.status_code == status.HTTP_403_FORBIDDEN)
        
        # C. Accessing other student's dashboard as staff (permitted)
        client.force_authenticate(user=staff_user)
        res_dash_staff = client.get(f"/api/v1/dashboard/student/{other_student.id}/")
        check("Staff access to student dashboard is 200 OK", res_dash_staff.status_code == status.HTTP_200_OK)

        # Test Case 8: Cohort Readiness API
        print("Test 8: Cohort Readiness API")
        # A. Authorized as staff
        res_cohort = client.get("/api/v1/dashboard/cohort-readiness/")
        check("Cohort readiness access 200 OK for staff", res_cohort.status_code == status.HTTP_200_OK)
        check("Cohort contains two students", res_cohort.data.get("count") == 2)
        
        # B. Unauthorized as student
        client.force_authenticate(user=student_user)
        res_cohort_unauth = client.get("/api/v1/dashboard/cohort-readiness/")
        check("Cohort readiness access returns 403 Forbidden for students", res_cohort_unauth.status_code == status.HTTP_403_FORBIDDEN)

        print("\n" + "="*60)
        print(f"  RESULTS: {results['passed']} passed, {results['failed']} failed")
        print("="*60 + "\n")

    finally:
        # Clean test tables
        User.objects.filter(email__endswith="@evalengine.test").delete()
        PlacementCell.objects.filter(name__startswith="EvalTestCollege").delete()

if __name__ == "__main__":
    run_integration_tests()
