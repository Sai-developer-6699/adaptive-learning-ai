import os
import sys
import django
from datetime import date

# Bootstrap Django
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "neurotutor.settings")
django.setup()

from django.utils import timezone
from django.contrib.auth import get_user_model
from tutor.models import (
    PlacementCell, Student, CompanyPack, TutorQuestion, 
    TutorInterviewSession, Answer, SemanticEvaluation, 
    VoiceEvaluation, StudentProfile, SurveyRecord, AuditLog
)

User = get_user_model()

# helper indicators
PASS = "\033[92m✅ PASS\033[0m"
FAIL = "\033[91m❌ FAIL\033[0m"
INFO = "\033[94mℹ️  INFO\033[0m"

results = {"passed": 0, "failed": 0}

def check(label, condition, detail=""):
    if condition:
        print(f"  {PASS}  {label}")
        results["passed"] += 1
    else:
        print(f"  {FAIL}  {label}" + (f"\n         → {detail}" if detail else ""))
        results["failed"] += 1

def run_tests():
    print(f"\n{'='*60}")
    print("  RUNNING MOCK INTERVIEW SCHEMA TESTS (TASK-007)")
    print(f"{'='*60}\n")

    # Clean up any residual test data
    User.objects.filter(email__endswith="@neurotutor.test").delete()
    PlacementCell.objects.filter(name__startswith="TestCollege").delete()

    try:
        # ── Test 1: PlacementCell & Student ──────────────────────────────────────────
        cell1 = PlacementCell.objects.create(name="TestCollege A", domain="collegea.neurotutor.test")
        cell2 = PlacementCell.objects.create(name="TestCollege B", domain="collegeb.neurotutor.test")
        check("PlacementCell creation", cell1.id is not None and cell2.id is not None)
        check("PlacementCell db_table mapping", PlacementCell._meta.db_table == "tutor_placementcell")

        user1 = User.objects.create_user(email="stud1@neurotutor.test", password="Password123!", name="Student 1")
        user2 = User.objects.create_user(email="stud2@neurotutor.test", password="Password123!", name="Student 2")

        stud1 = Student.objects.create(
            user=user1,
            college=cell1,
            roll_number="CS-001",
            cohort_year=2026,
            branch="Computer Science"
        )
        stud2 = Student.objects.create(
            user=user2,
            college=cell2,
            roll_number="CS-002",
            cohort_year=2026,
            branch="Computer Science"
        )
        check("Student profile creation", stud1.id is not None and stud2.id is not None)
        check("Student db_table mapping", Student._meta.db_table == "tutor_student")

        # ── Test 2: CompanyPack & Questions ──────────────────────────────────────────
        pack = CompanyPack.objects.create(
            college=cell1,
            company_name="Google",
            description="Mock Google placement drive",
            refresh_date=date.today(),
            version=1
        )
        check("CompanyPack creation", pack.id is not None)
        check("CompanyPack db_table mapping", CompanyPack._meta.db_table == "tutor_companypack")

        q1 = TutorQuestion.objects.create(
            company_pack=pack,
            question_text="What is a clustered index?",
            expected_keywords=["clustered", "index", "physical", "order"],
            rubric_guidelines="Check if physical order is mentioned.",
            difficulty="medium",
            bloom_level="understand"
        )
        check("TutorQuestion creation & expected_keywords array storage", q1.id is not None and isinstance(q1.expected_keywords, list))
        check("TutorQuestion db_table mapping", TutorQuestion._meta.db_table == "tutor_question")

        # ── Test 3: InterviewSession & Answers ─────────────────────────────────────────
        session = TutorInterviewSession.objects.create(
            student=stud1,
            college=cell1,
            company_pack=pack,
            interview_type="technical",
            current_state="Session Created"
        )
        check("TutorInterviewSession creation", session.id is not None)
        check("TutorInterviewSession db_table mapping", TutorInterviewSession._meta.db_table == "tutor_interviewsession")

        answer = Answer.objects.create(
            session=session,
            question=q1,
            transcript_text="A clustered index physically orders the table records on disk.",
            audio_duration_seconds=15.45
        )
        check("Answer creation", answer.id is not None)
        check("Answer db_table mapping", Answer._meta.db_table == "tutor_answer")

        # ── Test 4: Evaluation records (Semantic & Voice) ──────────────────────────────
        semeval = SemanticEvaluation.objects.create(
            answer=answer,
            score=8.50,
            evidence_quotes=["physically orders the table records on disk"],
            matching_concepts=["clustered", "physical order"],
            missing_concepts=["SQL schema index"],
            strengths="Good description of physical layout.",
            weaknesses="Did not mention primary key mapping.",
            confidence=0.95,
            feedback="Well explained.",
            evaluator_model="groq-llama-3.3"
        )
        check("SemanticEvaluation creation", semeval.id is not None)
        check("SemanticEvaluation db_table mapping", SemanticEvaluation._meta.db_table == "tutor_semanticevaluation")

        voiceval = VoiceEvaluation.objects.create(
            answer=answer,
            pace_wpm=130,
            filler_words_count=2,
            filler_words_detected=["um", "like"],
            pause_duration_seconds=2.50,
            clarity_score=0.85,
            transcription_confidence=0.90
        )
        check("VoiceEvaluation creation", voiceval.id is not None)
        check("VoiceEvaluation db_table mapping", VoiceEvaluation._meta.db_table == "tutor_voiceevaluation")

        # ── Test 5: StudentProfile & SurveyRecord ─────────────────────────────────────
        profile = StudentProfile.objects.create(
            student=stud1,
            college=cell1,
            weak_concepts=["indexing"],
            strong_concepts=["sql basics"],
            improvement_trend=0.10,
            readiness_index=75.50
        )
        check("StudentProfile creation", profile.id is not None)
        check("StudentProfile db_table mapping", StudentProfile._meta.db_table == "tutor_studentprofile")

        survey = SurveyRecord.objects.create(
            session=session,
            student=stud1,
            score_trust_rating=5,
            feedback_text="Very accurate scoring."
        )
        check("SurveyRecord creation", survey.id is not None)
        check("SurveyRecord db_table mapping", SurveyRecord._meta.db_table == "tutor_surveyrecord")

        # ── Test 6: AuditLog ────────────────────────────────────────────────────────
        log = AuditLog.objects.create(
            college=cell1,
            user_id=user1.id,
            action_type="UPLOAD_PACK",
            target_object="CompanyPack",
            details="Uploaded TCS pack",
            ip_address="127.0.0.1"
        )
        check("AuditLog creation", log.id is not None)
        check("AuditLog db_table mapping", AuditLog._meta.db_table == "tutor_auditlog")

        # ── Test 7: Multi-Tenant Query Validation ──────────────────────────────────────
        # Ensure college 1 student session cannot be queried by college 2 filters
        sessions_cell1 = TutorInterviewSession.objects.filter(college=cell1)
        sessions_cell2 = TutorInterviewSession.objects.filter(college=cell2)
        check("Multi-tenant isolation: College 1 sessions filter matches", session in sessions_cell1)
        check("Multi-tenant isolation: College 2 sessions filter excludes College 1", session not in sessions_cell2)

        print("\n" + "="*60)
        print(f"  RESULTS: {results['passed']} passed, {results['failed']} failed")
        print("="*60 + "\n")

    finally:
        # Clean up test data
        User.objects.filter(email__endswith="@neurotutor.test").delete()
        PlacementCell.objects.filter(name__startswith="TestCollege").delete()

if __name__ == "__main__":
    run_tests()
