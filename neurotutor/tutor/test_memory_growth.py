import os
import sys
import django
import time
import json
from datetime import date
from decimal import Decimal

# Bootstrap Django
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "neurotutor.settings")
django.setup()

from django.contrib.auth import get_user_model
from django.db import connection
from tutor.models import (
    PlacementCell, Student, CompanyPack, TutorQuestion,
    TutorInterviewSession, Answer, SemanticEvaluation, StudentProfile,
    StudentProfileSnapshot
)
from tutor.services.memory_service import memory_service

User = get_user_model()

def get_snapshot_size_bytes(snapshot):
    """Calculates the estimated serialized size in bytes of a StudentProfileSnapshot."""
    summary_sz = len(snapshot.profile_summary or "")
    mastery_sz = len(json.dumps(snapshot.concept_mastery or {}))
    mistakes_sz = len(json.dumps(snapshot.recurring_mistakes or {}))
    stale_sz = len(json.dumps(snapshot.stale_concepts or {}))
    pri_sz = len(str(snapshot.readiness_index or "0.00"))
    return summary_sz + mastery_sz + mistakes_sz + stale_sz + pri_sz

def run_scalability_test():
    print(f"\n{'='*75}")
    print("  RUNNING SCALABILITY & PROFILE MEMORY GROWTH TEST (100 SESSIONS)")
    print(f"{'='*75}\n")

    # Clean previous test data
    User.objects.filter(email="scalability_stud@growth.test").delete()
    PlacementCell.objects.filter(name="GrowthTestCollege").delete()

    # Create base records
    college = PlacementCell.objects.create(name="GrowthTestCollege", domain="growth.test")
    user = User.objects.create_user(email="scalability_stud@growth.test", password="Password123!", name="Scalability Student")
    student = Student.objects.create(user=user, college=college, roll_number="GROWTH-001", cohort_year=2026, branch="CS")
    pack = CompanyPack.objects.create(college=college, company_name="GrowthCorp", refresh_date=date.today())

    # Generate some questions for the sessions
    questions = []
    for i in range(20):
        q = TutorQuestion.objects.create(
            company_pack=pack,
            question_text=f"Explain concept {i}?",
            expected_keywords=[f"Concept_{i}"],
            rubric_guidelines=f"Verify candidate understands Concept_{i}",
            difficulty="medium"
        )
        questions.append(q)

    # Variables for tracking checkpoints
    checkpoints = [10, 25, 50, 75, 100]
    results = []

    print("Simulating 100 interview sessions & running O(1) digests...")
    
    for session_idx in range(1, 101):
        # 1. Create a session
        session = TutorInterviewSession.objects.create(
            student=student,
            college=college,
            company_pack=pack,
            status="completed"
        )

        # 2. Add an answer and evaluation for a dynamic concept
        q_idx = (session_idx - 1) % 20
        question = questions[q_idx]
        
        ans = Answer.objects.create(
            session=session,
            question=question,
            transcript_text=f"This is an explanation of Concept_{q_idx}.",
            audio_duration_seconds=Decimal("60.00")
        )

        # Simulate evaluation (alternate scores to create realistic variance)
        score = Decimal("7.5") if session_idx % 2 == 0 else Decimal("4.0")
        SemanticEvaluation.objects.create(
            answer=ans,
            score=score,
            matching_concepts=[f"Concept_{q_idx}"],
            missing_concepts=[] if session_idx % 2 == 0 else [f"Concept_Missing_{q_idx}"],
            strengths="Good definition" if session_idx % 2 == 0 else "",
            weaknesses="" if session_idx % 2 == 0 else "Lacked detail",
            confidence=Decimal("0.85"),
            evaluator_model="groq-llama-3.3"
        )

        # 3. Digest session (creates snapshot and updates aggregates)
        memory_service.digest_session(session.id)

        # 4. Measure metrics at checkpoints
        if session_idx in checkpoints:
            profile = StudentProfile.objects.get(student=student)
            
            # Fetch dashboard response time simulation
            start_dash = time.perf_counter()
            _ = StudentProfile.objects.get(student=student)
            snapshots = list(StudentProfileSnapshot.objects.filter(student=student)[:10])
            dash_elapsed_ms = (time.perf_counter() - start_dash) * 1000.0

            # Measure profile size / JSON length
            mastery_sz = len(str(profile.concept_mastery))
            mistakes_sz = len(str(profile.recurring_mistakes))
            stale_sz = len(str(profile.stale_concepts))
            total_json_chars = mastery_sz + mistakes_sz + stale_sz

            # Measure profile read latency (average of 10 reads)
            start_read = time.perf_counter()
            for _ in range(10):
                _ = StudentProfile.objects.get(student=student)
            read_latency_ms = ((time.perf_counter() - start_read) / 10.0) * 1000.0

            # Snapshot growth analysis
            snapshots_queryset = StudentProfileSnapshot.objects.filter(student=student)
            snapshot_count = snapshots_queryset.count()
            sizes = [get_snapshot_size_bytes(s) for s in snapshots_queryset]
            avg_size_bytes = sum(sizes) / len(sizes) if sizes else 0
            largest_size_bytes = max(sizes) if sizes else 0

            results.append({
                "sessions": session_idx,
                "snapshots": snapshot_count,
                "json_chars": total_json_chars,
                "avg_size_bytes": avg_size_bytes,
                "largest_size_bytes": largest_size_bytes,
                "read_latency_ms": read_latency_ms,
                "dash_latency_ms": dash_elapsed_ms
            })
            
            print(f"  Checkpoint {session_idx:3d} Sessions: Snapshots={snapshot_count:3d}, Avg Size={avg_size_bytes:.1f}B, Max Size={largest_size_bytes:d}B, Read Latency={read_latency_ms:.3f}ms, Dash Latency={dash_elapsed_ms:.3f}ms")

    # Clean up database
    User.objects.filter(email="scalability_stud@growth.test").delete()
    PlacementCell.objects.filter(name="GrowthTestCollege").delete()

    # Print Report Table
    print(f"\n{'='*95}")
    print("  SCALABILITY REPORT - SNAPSHOT GROWTH METRICS")
    print(f"{'='*95}")
    print(f"{'Sessions':<10} | {'Snapshots':<10} | {'Avg Size (B)':<15} | {'Max Size (B)':<15} | {'Read Latency (ms)':<18} | {'Dash Query (ms)':<15}")
    print("-" * 95)
    for r in results:
        print(f"{r['sessions']:<10} | {r['snapshots']:<10} | {r['avg_size_bytes']:<15.1f} | {r['largest_size_bytes']:<15d} | {r['read_latency_ms']:<18.3f} | {r['dash_latency_ms']:<15.3f}")
    print(f"{'='*95}\n")

    # Verification checks
    final_result = results[-1]
    passed = True
    
    if final_result["snapshots"] != 100:
        print(f"[FAIL] Expected 100 snapshots, got {final_result['snapshots']}")
        passed = False
        
    if final_result["dash_latency_ms"] > 250.0:
        print(f"[FAIL] Dashboard query latency is too high: {final_result['dash_latency_ms']:.2f}ms (fail limit > 250ms)")
        passed = False
    elif final_result["dash_latency_ms"] > 100.0:
        print(f"[WARN] Dashboard query latency is slow: {final_result['dash_latency_ms']:.2f}ms (warning limit > 100ms)")
        
    if passed:
        print("[PASS] Scalability & Memory Growth validation successful.")
        sys.exit(0)
    else:
        print("[FAIL] Scalability & Memory Growth validation failed.")
        sys.exit(1)

if __name__ == "__main__":
    run_scalability_test()
