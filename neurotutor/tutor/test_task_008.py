import os
import sys
import django
import uuid
import wave
import struct
import math
from datetime import date
from unittest.mock import AsyncMock, patch, MagicMock

# Bootstrap Django
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "neurotutor.settings")
django.setup()

from django.conf import settings
# Force Celery to execute tasks synchronously for the integration test
settings.CELERY_TASK_ALWAYS_EAGER = True
settings.ALLOWED_HOSTS.append("testserver")

from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status

from tutor.models import (
    PlacementCell, Student, CompanyPack, TutorQuestion,
    TutorInterviewSession, Answer, SemanticEvaluation,
    VoiceEvaluation, AsyncJob, StudentProfile
)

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

def create_dummy_wav(path, duration=3.0):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sample_rate = 16000
    num_samples = int(sample_rate * duration)
    with wave.open(path, "wb") as wav_file:
        wav_file.setparams((1, 2, sample_rate, num_samples, "NONE", "not compressed"))
        for i in range(num_samples):
            value = int(16384.0 * math.sin(2.0 * math.pi * 440.0 * i / sample_rate))
            wav_file.writeframesraw(struct.pack("<h", value))

@patch("tutor.tasks.stt_service.transcribe")
@patch("tutor.tasks.evaluation_service.evaluate")
def run_integration_tests(mock_eval, mock_stt):
    print(f"\n{'='*60}")
    print("  RUNNING VOICE PIPELINE INTEGRATION TESTS (TASK-008)")
    print(f"{'='*60}\n")

    # Mock STT output
    mock_stt.return_value = {
        "text": "A clustered index physically orders the table records on disk.",
        "transcription_confidence": 0.94,
        "segments": [
            {"start": 0.0, "end": 1.5, "text": "A clustered index", "probability": 0.95},
            {"start": 2.5, "end": 4.5, "text": "physically orders the records", "probability": 0.93}
        ]
    }

    # Mock Semantic Grading agent
    from tutor.services.evaluation_service import EvaluationResult
    mock_eval.return_value = EvaluationResult(
        semantic_score=100,
        concept_coverage_pct=100.0,
        llm_depth_score=100,
        mentioned_concepts=["clustered", "physical order"],
        missing_concepts=[],
        strengths=["Good description of physical layout."],
        weaknesses=["Did not mention primary key mapping."],
        score_explanation=["Good job"],
        confidence=0.95,
        recommended_topics=[],
        evaluator_model="groq-llama-3.3",
        latency_ms=120
    )

    # Clean test tables
    User.objects.filter(email__endswith="@voicepipeline.test").delete()
    PlacementCell.objects.filter(name__startswith="VoiceTestCollege").delete()

    try:
        # 1. Setup Test Data
        college = PlacementCell.objects.create(name="VoiceTestCollege", domain="voice.test")
        user = User.objects.create_user(email="stud@voicepipeline.test", password="Password123!", name="Voice Student")
        student = Student.objects.create(user=user, college=college, roll_number="V-001", cohort_year=2026, branch="CS")
        
        pack = CompanyPack.objects.create(college=college, company_name="Microsoft", refresh_date=date.today())
        q1 = TutorQuestion.objects.create(
            company_pack=pack,
            question_text="What is a clustered index?",
            expected_keywords=["clustered", "index"],
            rubric_guidelines="Check if physical order is mentioned.",
            difficulty="medium",
            bloom_level="understand"
        )
        q2 = TutorQuestion.objects.create(
            company_pack=pack,
            question_text="What is a non-clustered index?",
            expected_keywords=["non-clustered", "index"],
            rubric_guidelines="Check if pointer mapping is mentioned.",
            difficulty="medium",
            bloom_level="understand"
        )

        client = APIClient()
        client.force_authenticate(user=user)

        # 2. Test Session Creation API
        res_create = client.post("/api/v1/interview/session/create/", {"company_pack_id": pack.id, "interview_type": "technical"})
        check("Create Session API response status", res_create.status_code == status.HTTP_201_CREATED)
        session_id = res_create.data.get("session_id")
        check("Session ID exists in response", session_id is not None)

        # 3. Test Audio Submission Validations
        # A. Missing Audio File
        res_missing = client.post(f"/api/v1/interview/session/{session_id}/submit-audio/", {"question_id": q1.id, "duration_seconds": 10.0})
        check("Validation: Missing audio returns 400", res_missing.status_code == status.HTTP_400_BAD_REQUEST)

        # B. Out of bounds duration (< 2 seconds)
        dummy_path = os.path.join(settings.MEDIA_ROOT, "temp_audio", "test_dummy.wav")
        create_dummy_wav(dummy_path, duration=1.0)
        with open(dummy_path, "rb") as f:
            res_short = client.post(
                f"/api/v1/interview/session/{session_id}/submit-audio/",
                {"audio_file": f, "question_id": q1.id, "duration_seconds": 1.0},
                format="multipart"
            )
        check("Validation: Too short audio (1s) returns 400", res_short.status_code == status.HTTP_400_BAD_REQUEST)

        # C. Out of bounds duration (> 180 seconds)
        with open(dummy_path, "rb") as f:
            res_long = client.post(
                f"/api/v1/interview/session/{session_id}/submit-audio/",
                {"audio_file": f, "question_id": q1.id, "duration_seconds": 181.0},
                format="multipart"
            )
        check("Validation: Too long audio (181s) returns 400", res_long.status_code == status.HTTP_400_BAD_REQUEST)

        # 4. Test Valid Audio Submission and Asynchronous Job Execution
        create_dummy_wav(dummy_path, duration=5.0)
        with open(dummy_path, "rb") as f:
            res_submit = client.post(
                f"/api/v1/interview/session/{session_id}/submit-audio/",
                {"audio_file": f, "question_id": q1.id, "duration_seconds": 5.0},
                format="multipart"
            )
        check("Valid Audio Submission status is 202 Accepted", res_submit.status_code == status.HTTP_202_ACCEPTED)
        task_id = res_submit.data.get("task_id")
        check("Task ID exists in submission response", task_id is not None)

        # Check AsyncJob DB record
        job = AsyncJob.objects.filter(id=task_id).first()
        check("AsyncJob record persisted in DB", job is not None)
        
        # Since Celery is in synchronous eager mode, tasks completed immediately during post view processing
        check("AsyncJob completed successfully", job.status == "completed")
        check("AsyncJob progress is 100", job.progress == 100)

        # 5. Check Output Records (Answer, evaluations, profiles)
        ans = Answer.objects.filter(session_id=session_id).first()
        check("Answer record created", ans is not None)
        check("Answer has duration correct", float(ans.audio_duration_seconds) == 5.0)

        semeval = SemanticEvaluation.objects.filter(answer=ans).first()
        check("SemanticEvaluation record created", semeval is not None)
        check("SemanticEvaluation score derived correctly", float(semeval.score) == 10.0)

        voiceval = VoiceEvaluation.objects.filter(answer=ans).first()
        check("VoiceEvaluation record created", voiceval is not None)
        check("VoiceEvaluation metrics version is v2", voiceval.voice_metrics_version == "v2")
        check("VoiceEvaluation has transcription_confidence score", float(voiceval.transcription_confidence) == 0.94)

        # 6. Test Polling API Contract
        res_poll = client.get(f"/api/v1/tasks/{task_id}/")
        check("Task Polling status is 200 OK", res_poll.status_code == status.HTTP_200_OK)
        check("Polling response next_question_id matches q2", res_poll.data.get("next_question_id") == q2.id)

        # 7. Test Session Status API
        res_status = client.get(f"/api/v1/interview/session/{session_id}/status/")
        check("Session Status status is 200 OK", res_status.status_code == status.HTTP_200_OK)
        check("Session state is Listening", res_status.data.get("state") == "Listening")

        # 8. Test Next Question fetch API
        res_nq = client.get(f"/api/v1/interview/session/{session_id}/next-question/")
        check("Next Question status is 200 OK", res_nq.status_code == status.HTTP_200_OK)
        check("Next Question text matches q2", res_nq.data.get("question_text") == q2.question_text)
        expected_audio_name = f"session_{session_id}_question_{q2.id}.wav"
        check("Question WAV filename is session_id and question_id structured", expected_audio_name in res_nq.data.get("audio_url"))

        # 9. Test Report API
        res_report = client.get(f"/api/v1/interview/session/{session_id}/report/")
        check("Report status is 200 OK", res_report.status_code == status.HTTP_200_OK)
        check("Report contains semantic score", "semantic_score" in res_report.data)

        # 10. Test Single Question Evaluation API
        res_qeval = client.get(f"/api/v1/interview/session/{session_id}/question/{q1.id}/evaluation/")
        check("Question Evaluation status is 200 OK", res_qeval.status_code == status.HTTP_200_OK)
        check("Question Evaluation returns voice score", "voice_score" in res_qeval.data)

        # Clean temp wav files
        if os.path.exists(dummy_path):
            os.remove(dummy_path)
            
        print("\n" + "="*60)
        print(f"  RESULTS: {results['passed']} passed, {results['failed']} failed")
        print("="*60 + "\n")

    finally:
        # Clean test tables
        User.objects.filter(email__endswith="@voicepipeline.test").delete()
        PlacementCell.objects.filter(name__startswith="VoiceTestCollege").delete()

if __name__ == "__main__":
    run_integration_tests()
