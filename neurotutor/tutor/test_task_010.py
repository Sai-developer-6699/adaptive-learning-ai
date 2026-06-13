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
    TutorInterviewSession, Answer, SemanticEvaluation, StudentProfile, StudentProfileSnapshot
)
from tutor.services.memory_service import memory_service
from tutor.services.pri_service import pri_service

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
    print("  RUNNING LONG-TERM STUDENT MEMORY INTEGRATION TESTS (TASK-010)")
    print(f"{'='*60}\n")

    # Clean test tables
    User.objects.filter(email__endswith="@memoryengine.test").delete()
    PlacementCell.objects.filter(name__startswith="MemoryTestCollege").delete()

    try:
        # 1. Setup Test Data
        college = PlacementCell.objects.create(name="MemoryTestCollege", domain="memory.test")
        student_user = User.objects.create_user(email="stud@memoryengine.test", password="Password123!", name="Memory Student")
        student = Student.objects.create(user=student_user, college=college, roll_number="M-001", cohort_year=2026, branch="CS")
        
        pack = CompanyPack.objects.create(college=college, company_name="Netflix", refresh_date=date.today())
        
        q1 = TutorQuestion.objects.create(
            company_pack=pack, question_text="Q1", expected_keywords=["Netflix"],
            rubric_guidelines="G1", difficulty="medium", bloom_level="understand"
        )
        q2 = TutorQuestion.objects.create(
            company_pack=pack, question_text="Q2", expected_keywords=["Netflix"],
            rubric_guidelines="G2", difficulty="medium", bloom_level="understand"
        )

        client = APIClient()
        client.force_authenticate(user=student_user)

        # Test Case 1: Session creation and total_sessions increment
        print("Test 1: Session Creation API and total_sessions increment")
        res_create = client.post("/api/v1/interview/session/create/", {"company_pack_id": pack.id, "interview_type": "technical"})
        check("Create Session status is 201 Created", res_create.status_code == status.HTTP_201_CREATED)
        session_id = res_create.data.get("session_id")
        
        profile = StudentProfile.objects.get(student=student, college=college)
        check("total_sessions incremented to 1", profile.total_sessions == 1)

        # Create dummy answers and evaluations
        ans1 = Answer.objects.create(session_id=session_id, question=q1, transcript_text="REST is good.")
        ans2 = Answer.objects.create(session_id=session_id, question=q2, transcript_text="HTTP is stateless.")

        # Q1 semantic score: 8.0/10.0 (80.0/100) -> Strong
        SemanticEvaluation.objects.create(
            answer=ans1, score=Decimal("8.0"), matching_concepts=["REST"], missing_concepts=[],
            confidence=Decimal("0.90"), evaluator_model="mock"
        )
        # Q2 semantic score: 4.0/10.0 (40.0/100) -> Weak
        SemanticEvaluation.objects.create(
            answer=ans2, score=Decimal("4.0"), matching_concepts=[], missing_concepts=["Statelessness"],
            confidence=Decimal("0.90"), evaluator_model="mock"
        )

        # Transition session to completed
        session = TutorInterviewSession.objects.get(id=session_id)
        session.status = "completed"
        session.save()

        # Test Case 2: Session digestion and score calculation
        print("Test 2: Session Digestion and Score Calculation")
        with patch.object(memory_service, "_generate_session_summary", return_value="Student struggled with statelessness."):
            memory_service.digest_session(session_id)
            
        session.refresh_from_db()
        # Avg score: (8.0 + 4.0) / 2 = 6.0 -> 60.0/100
        check("Session score calculated correctly (60.0)", float(session.session_score) == 60.0)
        check("Session summary saved", session.session_summary == "Student struggled with statelessness.")

        profile.refresh_from_db()
        check("profile_summary updated with latest summary", profile.profile_summary == "Student struggled with statelessness.")

        # Test Case 3: Concept Mastery running average and Strong/Weak derivation
        print("Test 3: Concept Mastery Updates and Strong/Weak sets")
        # Concept tag is the company pack name: "Netflix"
        # Two evaluations on concept "Netflix": 80.0 and 40.0
        # 1st answer mastery (80.0): Netflix -> 80.0
        # 2nd answer mastery (40.0): Netflix -> 0.6 * 40.0 + 0.4 * 80.0 = 24.0 + 32.0 = 56.0
        check("Concept mastery running average is 56.0", float(profile.concept_mastery.get("Netflix")) == 56.0)
        check("Netflix is not in strong_concepts (mastery < 70)", "Netflix" not in profile.strong_concepts)
        check("Netflix is not in weak_concepts (mastery >= 50)", "Netflix" not in profile.weak_concepts)

        # Test Case 4: Mistakes Frequency tracking
        print("Test 4: Mistakes Frequency tracking")
        # Q2 score was 40.0 (< 50) -> mistakes counter should increment
        check("Concept Netflix has 1 mistake recorded", profile.recurring_mistakes.get("Netflix") == 1)

        # Test Case 4b: Multiple Concepts testing (DBMS, OS, OOP)
        print("Test 4b: Multiple Concepts testing (DBMS, OS, OOP)")
        dbms_pack = CompanyPack.objects.create(college=college, company_name="DBMS", refresh_date=date.today())
        os_pack = CompanyPack.objects.create(college=college, company_name="OS", refresh_date=date.today())
        oop_pack = CompanyPack.objects.create(college=college, company_name="OOP", refresh_date=date.today())

        q_dbms = TutorQuestion.objects.create(
            company_pack=dbms_pack, question_text="DBMS Q", expected_keywords=["SQL"],
            rubric_guidelines="G_DBMS", difficulty="medium", bloom_level="understand"
        )
        q_os = TutorQuestion.objects.create(
            company_pack=os_pack, question_text="OS Q", expected_keywords=["Kernel"],
            rubric_guidelines="G_OS", difficulty="medium", bloom_level="understand"
        )
        q_oop = TutorQuestion.objects.create(
            company_pack=oop_pack, question_text="OOP Q", expected_keywords=["Class"],
            rubric_guidelines="G_OOP", difficulty="medium", bloom_level="understand"
        )

        # 1. DBMS Session (score 84%)
        res_dbms = client.post("/api/v1/interview/session/create/", {"company_pack_id": dbms_pack.id, "interview_type": "technical"})
        sess_dbms_id = res_dbms.data.get("session_id")
        ans_dbms = Answer.objects.create(session_id=sess_dbms_id, question=q_dbms, transcript_text="SQL databases are relational.")
        SemanticEvaluation.objects.create(
            answer=ans_dbms, score=Decimal("8.4"), matching_concepts=["SQL"], missing_concepts=[],
            confidence=Decimal("0.90"), evaluator_model="mock"
        )
        sess_dbms = TutorInterviewSession.objects.get(id=sess_dbms_id)
        sess_dbms.status = "completed"
        sess_dbms.save()
        with patch.object(memory_service, "_generate_session_summary", return_value="Good SQL knowledge."):
            memory_service.digest_session(sess_dbms_id)

        # 2. OS Session (score 42% -> weak concept and mistake)
        res_os = client.post("/api/v1/interview/session/create/", {"company_pack_id": os_pack.id, "interview_type": "technical"})
        sess_os_id = res_os.data.get("session_id")
        ans_os = Answer.objects.create(session_id=sess_os_id, question=q_os, transcript_text="Kernel does stuff.")
        SemanticEvaluation.objects.create(
            answer=ans_os, score=Decimal("4.2"), matching_concepts=[], missing_concepts=["Virtual Memory"],
            confidence=Decimal("0.90"), evaluator_model="mock"
        )
        sess_os = TutorInterviewSession.objects.get(id=sess_os_id)
        sess_os.status = "completed"
        sess_os.save()
        with patch.object(memory_service, "_generate_session_summary", return_value="Struggled with OS scheduling."):
            memory_service.digest_session(sess_os_id)

        # 3. OOP Session (score 91%)
        res_oop = client.post("/api/v1/interview/session/create/", {"company_pack_id": oop_pack.id, "interview_type": "technical"})
        sess_oop_id = res_oop.data.get("session_id")
        ans_oop = Answer.objects.create(session_id=sess_oop_id, question=q_oop, transcript_text="Classes define objects.")
        SemanticEvaluation.objects.create(
            answer=ans_oop, score=Decimal("9.1"), matching_concepts=["Class"], missing_concepts=[],
            confidence=Decimal("0.90"), evaluator_model="mock"
        )
        sess_oop = TutorInterviewSession.objects.get(id=sess_oop_id)
        sess_oop.status = "completed"
        sess_oop.save()
        with patch.object(memory_service, "_generate_session_summary", return_value="Excellent OOP mastery."):
            memory_service.digest_session(sess_oop_id)

        # Refresh profile and assert multiple concept scores
        profile.refresh_from_db()
        check("DBMS concept mastery is 84.0", float(profile.concept_mastery.get("DBMS")) == 84.0)
        check("OS concept mastery is 42.0", float(profile.concept_mastery.get("OS")) == 42.0)
        check("OOP concept mastery is 91.0", float(profile.concept_mastery.get("OOP")) == 91.0)

        # Assert strong/weak sets derive correctly
        check("DBMS in strong_concepts", "DBMS" in profile.strong_concepts)
        check("OOP in strong_concepts", "OOP" in profile.strong_concepts)
        check("OS in weak_concepts", "OS" in profile.weak_concepts)
        check("Netflix (56.0) not in strong_concepts", "Netflix" not in profile.strong_concepts)
        check("Netflix (56.0) not in weak_concepts", "Netflix" not in profile.weak_concepts)

        # Assert mistakes frequency mapping
        check("OS mistake count is 1", profile.recurring_mistakes.get("OS") == 1)
        check("Netflix mistake count is 1", profile.recurring_mistakes.get("Netflix") == 1)

        # Test Case 5: Stale Concepts Mapping (No PRI penalty)
        print("Test 5: Stale Concepts mapping")
        # Artificially set last tested timestamp to 40 days ago for Netflix and OS
        past_time = timezone.now() - timedelta(days=40)
        profile.concept_last_tested["Netflix"] = past_time.isoformat()
        profile.concept_last_tested["OS"] = past_time.isoformat()
        profile.concept_last_tested["DBMS"] = timezone.now().isoformat()
        profile.concept_last_tested["OOP"] = timezone.now().isoformat()
        profile.save()
        
        # Run staleness update
        memory_service.mark_all_stale_concepts()
        profile.refresh_from_db()
        
        check("Netflix concept marked stale", profile.stale_concepts.get("Netflix") is True)
        check("OS concept marked stale", profile.stale_concepts.get("OS") is True)
        check("DBMS concept not marked stale", profile.stale_concepts.get("DBMS") is False)
        check("OOP concept not marked stale", profile.stale_concepts.get("OOP") is False)
        
        # Verify readiness index is unaffected by concept staleness (should remain based on PRI aggregates)
        pri_data = pri_service.compute_pri(profile)
        check("PRI score matches index", float(profile.readiness_index) == pri_data["pri"])

        # Test Case 6: Student Dashboard API fields & Snapshot checks
        print("Test 6: Student Dashboard API returns new fields & Profile snapshot saved")
        res_dash = client.get(f"/api/v1/dashboard/student/{student.id}/")
        check("Dashboard response has profile_summary", "profile_summary" in res_dash.data)
        check("Dashboard response has recurring_mistakes", "recurring_mistakes" in res_dash.data)
        check("Dashboard response has stale_concepts", "stale_concepts" in res_dash.data)
        check("Dashboard response has improvement_since_first", "improvement_since_first" in res_dash.data)
        
        # Snapshot check (from the last session oop)
        snap = StudentProfileSnapshot.objects.filter(student=student, session=sess_oop).first()
        check("Historical snapshot record created for latest session", snap is not None)
        check("Snapshot readiness index matches profile", float(snap.readiness_index) == float(profile.readiness_index))
        check("Snapshot concept mastery saved", float(snap.concept_mastery.get("OOP")) == 91.0)
        check("Snapshot timestamp (generated_at) is saved", snap.generated_at is not None)

        print("\n" + "="*60)
        print(f"  RESULTS: {results['passed']} passed, {results['failed']} failed")
        print("="*60 + "\n")

    finally:
        # Clean test tables
        User.objects.filter(email__endswith="@memoryengine.test").delete()
        PlacementCell.objects.filter(name__startswith="MemoryTestCollege").delete()

if __name__ == "__main__":
    run_integration_tests()
