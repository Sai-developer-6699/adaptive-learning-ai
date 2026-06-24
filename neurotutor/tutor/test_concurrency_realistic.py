import os
import sys
import django
import time
import uuid
import wave
import struct
import math
import requests
import numpy as np
import shutil
from concurrent.futures import ThreadPoolExecutor, as_completed

# Bootstrap Django to access database models
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "neurotutor.settings")
django.setup()

from django.contrib.auth import get_user_model
from django.utils import timezone
from datetime import date
from tutor.models import PlacementCell, Student, CompanyPack, TutorQuestion, AsyncJob

User = get_user_model()

# Configuration
CONCURRENT_USERS = 10
NUM_QUESTIONS = 5
BASE_URL = os.getenv("TEST_BASE_URL", "http://localhost:8000")
TEMP_WAV = "load_test_60s_temp.wav"

def generate_mock_wav(filename, duration=60.0):
    """Generates a realistic 60-second spoken audio WAV file (16kHz mono 16-bit) using real human speech."""
    spoken_base = "spoken_60s.wav"
    
    # 1. If we already have the processed spoken_60s.wav, copy and return
    if os.path.exists(spoken_base):
        print(f"Using cached spoken audio file: {spoken_base}")
        shutil.copy(spoken_base, filename)
        return

    # 2. Check if we have raw harvard.wav in test_assets
    raw_wav = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_assets", "harvard.wav")
    if not os.path.exists(raw_wav):
        # Fallback to project root if test_assets is not relative to this file
        raw_wav = "tutor/test_assets/harvard.wav"

    if not os.path.exists(raw_wav):
        print(f"ERROR: test asset {raw_wav} not found.")
        # We will fall back to sine wave below if raw_wav is missing

    # 3. If raw harvard.wav is available, resample and loop it to create spoken_base
    if os.path.exists(raw_wav):
        print(f"Processing {raw_wav} to create 16kHz mono 60s speech...")
        try:
            with wave.open(raw_wav, "rb") as wav_in:
                params = wav_in.getparams()
                n_channels, sampwidth, sr, n_frames = params[:4]
                raw_bytes = wav_in.readframes(n_frames)
            
            if sampwidth == 2:
                dtype = np.int16
            elif sampwidth == 4:
                dtype = np.int32
            else:
                raise ValueError("Unsupported sample width")
                
            data = np.frombuffer(raw_bytes, dtype=dtype)
            
            # Stereo to Mono
            if n_channels == 2:
                data = data.reshape(-1, 2)
                data = data.mean(axis=1).astype(dtype)
            
            # Linear Resampling to 16kHz
            target_sr = 16000
            n_samples_resampled = int(len(data) * target_sr / sr)
            t_orig = np.arange(len(data))
            t_new = np.linspace(0, len(data) - 1, n_samples_resampled)
            data_resampled = np.interp(t_new, t_orig, data).astype(np.int16)
            
            # Loop to target duration (60.0s)
            target_samples = int(target_sr * duration)
            loops = int(np.ceil(target_samples / len(data_resampled)))
            data_looped = np.tile(data_resampled, loops)[:target_samples]
            
            # Write to spoken_base
            with wave.open(spoken_base, "wb") as wav_out:
                wav_out.setnchannels(1)
                wav_out.setsampwidth(2)
                wav_out.setframerate(target_sr)
                wav_out.writeframes(data_looped.tobytes())
                
            print(f"Created {spoken_base}")
            shutil.copy(spoken_base, filename)
            return
        except Exception as e:
            print(f"Failed to process raw WAV: {e}")

    # 4. Fallback to sine wave if everything else failed
    print("WARNING: Falling back to 60s sine wave placeholder")
    sample_rate = 16000
    num_samples = int(sample_rate * duration)
    with wave.open(filename, "wb") as wav_file:
        wav_file.setparams((1, 2, sample_rate, num_samples, "NONE", "not compressed"))
        for i in range(num_samples):
            value = int(16384.0 * math.sin(2.0 * math.pi * 440.0 * i / sample_rate))
            wav_file.writeframesraw(struct.pack("<h", value))

class SimulatedUser:
    def __init__(self, index, college_id, pack_id, question_ids):
        self.index = index
        self.email = f"real_stud_{index}_{uuid.uuid4().hex[:6]}@dash.test"
        self.password = "Password123!"
        self.session = requests.Session()
        self.token = None
        self.student_id = None
        self.session_id = None
        self.college_id = college_id
        self.pack_id = pack_id
        self.question_ids = question_ids
        
    def execute_flow(self):
        steps = []
        try:
            # 1. Login User
            start = time.perf_counter()
            login_url = f"{BASE_URL}/api/auth/login/"
            login_payload = {
                "email": self.email,
                "password": self.password
            }
            res = self.session.post(login_url, json=login_payload)
            if res.status_code != 200:
                return False, f"Login failed ({res.status_code}): {res.text}"
            steps.append(("Login", time.perf_counter() - start))
            
            # Extract JWT Token
            tokens = res.json().get("tokens", {})
            self.token = tokens.get("access")
            if not self.token:
                return False, f"Access token missing in login response: {res.text}"
            self.session.headers.update({"Authorization": f"Bearer {self.token}"})
            
            # 2. Start Interview Session
            start = time.perf_counter()
            session_url = f"{BASE_URL}/api/v1/interview/session/create/"
            session_payload = {
                "company_pack_id": self.pack_id,
                "interview_type": "technical"
            }
            res = self.session.post(session_url, json=session_payload)
            if res.status_code != 201:
                return False, f"Session creation failed ({res.status_code}): {res.text}"
            self.session_id = res.json().get("session_id")
            steps.append(("Create Session", time.perf_counter() - start))
            
            # Run 5 question-answer cycles
            for q_idx, q_id in enumerate(self.question_ids):
                # A. Submit Audio Upload (Trigger STT & Eval)
                start_api = time.perf_counter()
                upload_url = f"{BASE_URL}/api/v1/interview/session/{self.session_id}/submit-audio/"
                with open(TEMP_WAV, "rb") as f:
                    res = self.session.post(
                        upload_url, 
                        files={"audio_file": f}, 
                        data={"duration_seconds": 60.0, "question_id": q_id}
                    )
                api_latency = time.perf_counter() - start_api
                
                if res.status_code != 202:
                    return False, f"Audio submission failed on Q{q_idx+1} ({res.status_code}): {res.text}"
                
                task_id = res.json().get("task_id")
                steps.append((f"Q{q_idx+1} API Upload", api_latency))
                
                # B. Poll Async Job Status (Background task execution)
                start_job = time.perf_counter()
                task_url = f"{BASE_URL}/api/v1/tasks/{task_id}/"
                polls = 0
                while True:
                    polls += 1
                    res = self.session.get(task_url)
                    if res.status_code != 200:
                        return False, f"Task polling failed on Q{q_idx+1} ({res.status_code}): {res.text}"
                    status = res.json().get("status")
                    if status == "completed":
                        break
                    elif status == "failed":
                        return False, f"Async processing failed on Q{q_idx+1}: {res.json().get('error_code')}"
                    if polls > 120:  # Allow up to 120 seconds for 60s audio processing (CPU/GPU)
                        return False, f"Async processing timed out on Q{q_idx+1}"
                    time.sleep(1.0)
                
                job_latency = time.perf_counter() - start_job
                steps.append((f"Q{q_idx+1} Job Process", job_latency))
                
                # C. Fetch Next Question (if not the last question)
                if q_idx < len(self.question_ids) - 1:
                    start_next = time.perf_counter()
                    next_url = f"{BASE_URL}/api/v1/interview/session/{self.session_id}/next-question/"
                    res = self.session.get(next_url)
                    if res.status_code != 200:
                        return False, f"Next question retrieval failed on Q{q_idx+1} ({res.status_code}): {res.text}"
                    steps.append((f"Q{q_idx+1} Next Question", time.perf_counter() - start_next))
            
            # 3. Retrieve Student Dashboard Progress
            start = time.perf_counter()
            dash_url = f"{BASE_URL}/api/v1/dashboard/student/{self.student_id}/"
            res = self.session.get(dash_url)
            if res.status_code != 200:
                return False, f"Dashboard retrieval failed ({res.status_code}): {res.text}"
            steps.append(("Fetch Dashboard", time.perf_counter() - start))
            
            return True, steps
            
        except Exception as e:
            return False, f"Exception occurred: {str(e)}"

def run_load_test():
    print(f"\n{'='*75}")
    print(f"  RUNNING REALISTIC CONCURRENCY LOAD TEST ({CONCURRENT_USERS} USERS x {NUM_QUESTIONS} Qs x 60s AUDIO)")
    print(f"  Target Backend: {BASE_URL}")
    print(f"{'='*75}\n")
    
    # Generate 60-second mock wave file
    print("Generating 60-second mock audio WAV file...")
    generate_mock_wav(TEMP_WAV, duration=60.0)
    print(f"Placeholder audio generated: {TEMP_WAV}")
    
    # ── Setup database records for load testing ──────────────────────────────
    # Clean previous load test data
    User.objects.filter(email__endswith="@dash.test").delete()
    PlacementCell.objects.filter(name="LoadTestCollege").delete()
    
    college = PlacementCell.objects.create(name="LoadTestCollege", domain="load.test")
    pack = CompanyPack.objects.create(college=college, company_name="RealisticLoadCorp", refresh_date=date.today())
    
    # Create 5 distinct questions
    question_ids = []
    concepts = ["ACID Transactions", "Database Indexing", "OOP Polymorphism", "OS Deadlocks", "REST Statelessness"]
    for i in range(NUM_QUESTIONS):
        q = TutorQuestion.objects.create(
            company_pack=pack,
            question_text=f"Explain {concepts[i]} in detail and why it is important.",
            expected_keywords=[concepts[i].split()[-1]],
            rubric_guidelines=f"Check for clear explanation of {concepts[i]}.",
            difficulty="medium",
            bloom_level="understand"
        )
        question_ids.append(q.id)
    
    users = []
    for i in range(CONCURRENT_USERS):
        u = SimulatedUser(i+1, college.id, pack.id, question_ids)
        db_user = User.objects.create_user(email=u.email, password=u.password, name=f"Realistic Load Student {u.index}")
        db_student = Student.objects.create(
            user=db_user,
            college=college,
            roll_number=f"RSTUD-{u.index}-{uuid.uuid4().hex[:4]}",
            cohort_year=2026,
            branch="CS"
        )
        u.student_id = db_student.id
        users.append(u)
        
    start_total = time.perf_counter()
    
    results = []
    print(f"Spawning {CONCURRENT_USERS} concurrent users...")
    with ThreadPoolExecutor(max_workers=CONCURRENT_USERS) as executor:
        futures = {executor.submit(u.execute_flow): u for u in users}
        for fut in as_completed(futures):
            u = futures[fut]
            success, detail = fut.result()
            results.append((u.email, success, detail))
            
    total_elapsed = time.perf_counter() - start_total
    
    # ── Report Generation ─────────────────────────────────────────────────────
    print(f"\n{'='*75}")
    print(f"  REALISTIC CONCURRENCY LOAD TEST SUMMARY")
    print(f"{'='*75}")
    
    successful_runs = 0
    step_latencies = {}
    
    for email, success, detail in results:
        status_str = "SUCCESS" if success else "FAILED"
        print(f"Student: {email:<40} -> {status_str}")
        if success:
            successful_runs += 1
            for step_name, latency in detail:
                # Group Q1..Q5 step names for cleaner aggregation
                agg_name = step_name
                if "API Upload" in step_name:
                    agg_name = "Audio Upload (API Latency)"
                elif "Job Process" in step_name:
                    agg_name = "STT + Evaluation (Celery Latency)"
                elif "Next Question" in step_name:
                    agg_name = "Next Question Retrieval"
                
                step_latencies[agg_name] = step_latencies.get(agg_name, []) + [latency]
        else:
            print(f"  → Reason: {detail}")
            
    print(f"\nAdoption Metrics:")
    print(f"  Success Rate: {successful_runs}/{CONCURRENT_USERS} ({successful_runs/CONCURRENT_USERS*100:.1f}%)")
    print(f"  Total Duration: {total_elapsed:.2f} seconds")
    
    if successful_runs > 0:
        print(f"\nAverage Latency Per Step:")
        for step_name, times in step_latencies.items():
            avg_time = sum(times) / len(times)
            print(f"  - {step_name:<38}: {avg_time:.2f}s (min: {min(times):.2f}s, max: {max(times):.2f}s)")
            
    print(f"{'='*75}\n")
    
    # Clean temporary wave file
    if os.path.exists(TEMP_WAV):
        os.remove(TEMP_WAV)
        
    # Clean test data
    User.objects.filter(email__endswith="@dash.test").delete()
    PlacementCell.objects.filter(name="LoadTestCollege").delete()
    
    if successful_runs == CONCURRENT_USERS:
        print("  [PASS] Realistic Concurrency Load Test Completed Successfully.")
        sys.exit(0)
    else:
        print("  [FAIL] Realistic Concurrency Load Test encountered failures.")
        sys.exit(1)

if __name__ == "__main__":
    run_load_test()
