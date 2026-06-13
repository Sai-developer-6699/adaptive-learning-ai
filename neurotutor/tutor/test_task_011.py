import os
import sys
import django
from datetime import date, timedelta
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
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from tutor.models import (
    PlacementCell, Student, CompanyPack, TutorQuestion,
    TutorInterviewSession, Answer, SemanticEvaluation, StudentProfile,
    StudentProfileSnapshot, StaffProfile, CohortAnalyticsSnapshot, SurveyRecord
)
from tutor.tasks import generate_cohort_snapshot_task, rebuild_all_cohort_snapshots_task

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
    print("  RUNNING DASHBOARD & RECOMMENDATION ENGINE INTEGRATION TESTS (TASK-011)")
    print(f"{'='*60}\n")

    # Clean test tables
    User.objects.filter(email__endswith="@dash.test").delete()
    PlacementCell.objects.filter(name__startswith="DashTestCollege").delete()

    try:
        # 1. Setup Test Data
        college1 = PlacementCell.objects.create(name="DashTestCollegeA", domain="collegea.test")
        college2 = PlacementCell.objects.create(name="DashTestCollegeB", domain="collegeb.test")
        
        # Staff Users
        staff1_user = User.objects.create_user(email="staff1@dash.test", password="Password123!", name="Staff A", is_staff=True)
        staff1_profile = StaffProfile.objects.create(user=staff1_user, college=college1, role="placement_officer")
        
        staff2_user = User.objects.create_user(email="staff2@dash.test", password="Password123!", name="Staff B", is_staff=True)
        staff2_profile = StaffProfile.objects.create(user=staff2_user, college=college2, role="placement_officer")

        # Superuser
        superuser = User.objects.create_user(email="super@dash.test", password="Password123!", name="Super Admin", is_superuser=True)
        
        # Student 1 (College A)
        student1_user = User.objects.create_user(email="stud1@dash.test", password="Password123!", name="Student A")
        student1 = Student.objects.create(user=student1_user, college=college1, roll_number="SA-001", cohort_year=2026, branch="CS")

        # Student 2 (College B)
        student2_user = User.objects.create_user(email="stud2@dash.test", password="Password123!", name="Student B")
        student2 = Student.objects.create(user=student2_user, college=college2, roll_number="SB-001", cohort_year=2026, branch="CS")

        # Company Packs & Questions (College A)
        pack_a = CompanyPack.objects.create(college=college1, company_name="Google", description="SWE", refresh_date=date.today())
        q_a1 = TutorQuestion.objects.create(
            company_pack=pack_a, question_text="DBMS normalization?", expected_keywords=["Normalization"],
            rubric_guidelines="G1", difficulty="medium", bloom_level="understand"
        )
        q_a2 = TutorQuestion.objects.create(
            company_pack=pack_a, question_text="DBMS Transactions?", expected_keywords=["ACID"],
            rubric_guidelines="G2", difficulty="medium", bloom_level="understand"
        )

        # Mock Session and evaluations for Student 1
        session = TutorInterviewSession.objects.create(student=student1, college=college1, company_pack=pack_a, status="completed")
        ans1 = Answer.objects.create(session=session, question=q_a1, transcript_text="First normal form.")
        ans2 = Answer.objects.create(session=session, question=q_a2, transcript_text="ACID properties.")
        
        # Q1: score 30 (mistake)
        SemanticEvaluation.objects.create(
            answer=ans1, score=Decimal("3.0"), matching_concepts=[], missing_concepts=["Normalization"],
            recommended_topics=["Normalization"], confidence=Decimal("0.90"), evaluator_model="mock"
        )
        # Q2: score 85
        SemanticEvaluation.objects.create(
            answer=ans2, score=Decimal("8.5"), matching_concepts=["ACID"], missing_concepts=[],
            recommended_topics=[], confidence=Decimal("0.90"), evaluator_model="mock"
        )

        # Survey rating
        SurveyRecord.objects.create(session=session, student=student1, score_trust_rating=5, feedback_text="Accurate.")

        # Update profile for Student 1
        profile1 = StudentProfile.objects.create(
            student=student1, college=college1,
            concept_mastery={"Normalization": 30.0, "ACID": 85.0},
            recurring_mistakes={"Normalization": 1},
            stale_concepts={"Normalization": True},
            concept_last_tested={"Normalization": (timezone.now() - timedelta(days=40)).isoformat(), "ACID": timezone.now().isoformat()},
            strong_concepts=["ACID"], weak_concepts=["Normalization"],
            completed_sessions=1, total_sessions=1,
            readiness_index=Decimal("72.5"), first_pri=Decimal("72.5"), latest_pri=Decimal("72.5")
        )

        # Timeline snapshot
        StudentProfileSnapshot.objects.create(
            student=student1, session=session, readiness_index=Decimal("72.5"),
            concept_mastery=profile1.concept_mastery, recurring_mistakes=profile1.recurring_mistakes,
            stale_concepts=profile1.stale_concepts
        )

        client = APIClient()

        # Test Case 1: Staff Profile mapping
        print("Test 1: StaffProfile mapping validation")
        check("Staff 1 profile linked to College A", staff1_profile.college == college1)
        check("Staff 2 profile linked to College B", staff2_profile.college == college2)

        # Test Case 2: Cohort snapshot generation task
        print("Test 2: Rebuilding snapshot Celery task")
        generate_cohort_snapshot_task(college1.id)
        snap = CohortAnalyticsSnapshot.objects.filter(college=college1).first()
        check("Cohort snapshot record created", snap is not None)
        check("Snapshot avg_pri is 72.5", float(snap.avg_pri) == 72.5)
        check("Snapshot completion_rate is 100.0", float(snap.completion_rate) == 100.0)
        check("Snapshot weak_concepts has Normalization", snap.weak_concepts[0]["concept"] == "Normalization")

        # Test Case 3: Summary Dashboard view (/api/v1/dashboard/summary/)
        print("Test 3: Summary Dashboard API checks")
        client.force_authenticate(user=staff1_user)
        res_summary = client.get("/api/v1/dashboard/summary/")
        check("Dashboard summary status 200 OK", res_summary.status_code == status.HTTP_200_OK)
        check("Summary cohort_size is 1", res_summary.data.get("cohort_size") == 1)
        check("Summary average_pri matches snapshot", res_summary.data.get("average_pri") == 72.5)
        check("Summary average_score_trust is 5.0", res_summary.data.get("average_score_trust") == 5.0)
        
        # Test Case 4: Caching validation
        print("Test 4: Redis Caching and invalidation on Company Pack save")
        # Invalidate/Clear summary cache first
        from django.core.cache import cache
        cache_key = f"dashboard_summary_{college1.id}"
        cache.delete(cache_key)
        
        # Request summary to populate cache
        client.get("/api/v1/dashboard/summary/")
        check("Summary cached in Redis", cache.get(cache_key) is not None)
        
        # Save a new Company Pack to trigger invalidation
        pack_new = CompanyPack.objects.create(college=college1, company_name="Amazon", description="SWE", refresh_date=date.today())
        check("Summary cache deleted on Company Pack creation", cache.get(cache_key) is None)

        # Test Case 5: Student Recommendations endpoint (/api/v1/dashboard/student/{id}/recommendations/)
        print("Test 5: Student Recommendation Engine priority P1/P2/P3 mapping")
        # Authenticate student 1
        client.force_authenticate(user=student1_user)
        res_rec = client.get(f"/api/v1/dashboard/student/{student1.id}/recommendations/")
        check("Recommendations status 200 OK", res_rec.status_code == status.HTTP_200_OK)
        check("Returns Normalization recommendation", len(res_rec.data.get("recommendations")) > 0)
        
        # Normalization calculation:
        # weakness_frequency = 1 -> weakness_frequency_score = 3.5 -> 0.6 * 3.5 = 2.1
        # concept_importance = 0 -> concept_importance_score = 0
        # staleness = 1 -> stale_score = 10.0 -> 0.1 * 10.0 = 1.0
        # rec_score = 2.1 + 1.0 = 3.1.
        # Thresholds: P1=5.0, P2=2.0 -> rec_score 3.1 >= 2.0 -> priority P2.
        norm_rec = next(r for r in res_rec.data.get("recommendations") if r["concept"] == "Normalization")
        check("Normalization mapped to priority P2", norm_rec["priority"] == "P2")
        check("Normalization reasons contain Recently identified as a weakness", "Recently identified as a weakness" in norm_rec["reasons"])
        check("Normalization reasons contain Not practiced recently", "Not practiced recently" in norm_rec["reasons"])

        # Test Case 6: Timeline endpoint (/api/v1/dashboard/student/{id}/timeline/)
        print("Test 6: Student Timeline API check")
        res_timeline = client.get(f"/api/v1/dashboard/student/{student1.id}/timeline/")
        check("Timeline status 200 OK", res_timeline.status_code == status.HTTP_200_OK)
        check("Timeline returns 1 snapshot entry", len(res_timeline.data) == 1)
        check("Timeline PRI is 72", res_timeline.data[0]["pri"] == 72)

        # Test Case 7: Strict Security Isolation checks
        print("Test 7: Security and Tenant Isolation enforcements")
        # A. Student 2 tries to access Student 1 timeline
        client.force_authenticate(user=student2_user)
        res_timeline_unauth = client.get(f"/api/v1/dashboard/student/{student1.id}/timeline/")
        check("Student denied access to other student's timeline (403)", res_timeline_unauth.status_code == status.HTTP_403_FORBIDDEN)
        
        # B. Student 2 tries to access Student 1 recommendations
        res_rec_unauth = client.get(f"/api/v1/dashboard/student/{student1.id}/recommendations/")
        check("Student denied access to other student's recommendations (403)", res_rec_unauth.status_code == status.HTTP_403_FORBIDDEN)
        
        # C. Student 1 tries to access cohort readiness/summary
        client.force_authenticate(user=student1_user)
        res_summary_unauth = client.get("/api/v1/dashboard/summary/")
        check("Student denied access to cohort summary (403)", res_summary_unauth.status_code == status.HTTP_403_FORBIDDEN)

        # D. Staff of college B tries to access student 1 timeline
        client.force_authenticate(user=staff2_user)
        res_timeline_staff_unauth = client.get(f"/api/v1/dashboard/student/{student1.id}/timeline/")
        check("Staff denied access to student timeline from other college (403)", res_timeline_staff_unauth.status_code == status.HTTP_403_FORBIDDEN)

        # Test Case 8: Cohort Recommendations endpoint (/api/v1/dashboard/cohort/recommendations/)
        print("Test 8: Cohort Recommendations API check")
        client.force_authenticate(user=staff1_user)
        res_cohort_rec = client.get("/api/v1/dashboard/cohort/recommendations/")
        check("Cohort recommendations status 200 OK", res_cohort_rec.status_code == status.HTTP_200_OK)
        check("Cohort recommended Normalization deficiency", len(res_cohort_rec.data.get("top_training_topics")) == 1)
        check("Normalization affected_students is 1", res_cohort_rec.data.get("top_training_topics")[0]["affected_students"] == 1)

        # Test Case 9: Admin Dashboard endpoint (/api/v1/dashboard/admin/)
        print("Test 9: Admin Dashboard API checks")
        client.force_authenticate(user=superuser)
        res_admin = client.get("/api/v1/dashboard/admin/")
        check("Admin dashboard status 200 OK", res_admin.status_code == status.HTTP_200_OK)
        check("Admin dashboard returns average_pri", "average_pri" in res_admin.data)
        check("Admin dashboard database is healthy", res_admin.data["system_health"]["database"] == "healthy")
        check("Admin dashboard database_latency_ms is present", "database_latency_ms" in res_admin.data["system_health"])
        check("Admin dashboard redis_latency_ms is present", "redis_latency_ms" in res_admin.data["system_health"])
        check("Admin dashboard celery_queue_depth is present", "celery_queue_depth" in res_admin.data["system_health"])

        # Test Case 10: Missing Cross-College Snapshot Test (Issue 5)
        print("Test 10: Cross-college Cohort snapshot isolation")
        generate_cohort_snapshot_task(college2.id)
        snap1 = CohortAnalyticsSnapshot.objects.filter(college=college1).first()
        snap2 = CohortAnalyticsSnapshot.objects.filter(college=college2).first()
        check("College A snapshot exists", snap1 is not None)
        check("College B snapshot exists", snap2 is not None)
        check("College A snapshot avg_pri is 72.5", float(snap1.avg_pri) == 72.5)
        check("College B snapshot avg_pri is 0.0", float(snap2.avg_pri) == 0.0)

        print("\n" + "="*60)
        print(f"  RESULTS: {results['passed']} passed, {results['failed']} failed")
        print("="*60 + "\n")

    finally:
        # Clean test data
        User.objects.filter(email__endswith="@dash.test").delete()
        PlacementCell.objects.filter(name__startswith="DashTestCollege").delete()

if __name__ == "__main__":
    run_integration_tests()
