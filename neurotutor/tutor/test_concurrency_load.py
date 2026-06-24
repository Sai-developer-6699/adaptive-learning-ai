import os
import sys
import django
import time
import uuid
import wave
import struct
import math
import requests
from concurrent.futures import ThreadPoolExecutor, as_completed

# Bootstrap Django to access database models
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "neurotutor.settings")
django.setup()

from django.contrib.auth import get_user_model
from django.utils import timezone
from datetime import date
from tutor.models import PlacementCell, Student, CompanyPack, TutorQuestion

User = get_user_model()

# Configuration
CONCURRENT_USERS = 10
BASE_URL = os.getenv("TEST_BASE_URL", "http://localhost:8000") # Bypass Nginx rate-limiting for backend load test
TEMP_WAV = "load_test_temp.wav"

def generate_mock_wav(filename):
    """Generates a simple 5-second 16kHz mono 16-bit WAV file"""
    sample_rate = 16000
    duration = 5.0
    num_samples = int(sample_rate * duration)
    with wave.open(filename, "wb") as wav_file:
        wav_file.setparams((1, 2, sample_rate, num_samples, "NONE", "not compressed"))
        # Sine wave tone
        for i in range(num_samples):
            value = int(16384.0 * math.sin(2.0 * math.pi * 440.0 * i / sample_rate))
            wav_file.writeframesraw(struct.pack("<h", value))

class SimulatedUser:
    def __init__(self, index):
        self.index = index
        self.email = f"load_stud_{index}_{uuid.uuid4().hex[:6]}@dash.test"
        self.password = "Password123!"
        self.session = requests.Session()
        self.token = None
        self.student_id = None
        self.session_id = None
        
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
                "company_pack_id": self.pack_id
            }
            res = self.session.post(session_url, json=session_payload)
            if res.status_code != 201:
                return False, f"Session creation failed ({res.status_code}): {res.text}"
            self.session_id = res.json().get("session_id")
            steps.append(("Create Session", time.perf_counter() - start))
            
            # 3. Submit Audio Upload (Trigger STT & Eval)
            start = time.perf_counter()
            upload_url = f"{BASE_URL}/api/v1/interview/session/{self.session_id}/submit-audio/"
            with open(TEMP_WAV, "rb") as f:
                res = self.session.post(
                    upload_url,
                    files={"audio_file": f},
                    data={"duration_seconds": 5.0, "question_id": self.question_id}
                )
            if res.status_code != 202:
                return False, f"Audio submission failed ({res.status_code}): {res.text}"
            task_id = res.json().get("task_id")
            steps.append(("Upload Audio", time.perf_counter() - start))
            
            # 4. Poll Async Job Status
            start = time.perf_counter()
            task_url = f"{BASE_URL}/api/v1/tasks/{task_id}/"
            polls = 0
            while True:
                polls += 1
                res = self.session.get(task_url)
                if res.status_code != 200:
                    return False, f"Task polling failed ({res.status_code}): {res.text}"
                status = res.json().get("status")
                if status == "completed":
                    break
                elif status == "failed":
                    return False, f"Async processing failed: {res.json().get('error_code')}"
                if polls > 40:
                    return False, "Async processing timed out (exceeded 40 seconds)"
                time.sleep(1.0)
            steps.append(("Process Job (STT+Eval)", time.perf_counter() - start))
            
            # 5. Retrieve Student Dashboard Progress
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
    print(f"\n{'='*70}")
    print(f"  RUNNING CONCURRENCY LOAD TEST ({CONCURRENT_USERS} SIMULTANEOUS USERS)")
    print(f"  Target Backend: {BASE_URL}")
    print(f"{'='*70}\n")
    
    # Generate mock wave file
    generate_mock_wav(TEMP_WAV)
    
    # ── Setup database records for load testing ──────────────────────────────
    # Clean previous load test data
    User.objects.filter(email__endswith="@dash.test").delete()
    PlacementCell.objects.filter(name="LoadTestCollege").delete()
    
    college = PlacementCell.objects.create(name="LoadTestCollege", domain="load.test")
    pack = CompanyPack.objects.create(college=college, company_name="LoadTestCorp", refresh_date=date.today())
    q = TutorQuestion.objects.create(
        company_pack=pack, question_text="What is DBMS normalization?", expected_keywords=["Normalization"],
        rubric_guidelines="G", difficulty="medium", bloom_level="understand"
    )
    
    users = [SimulatedUser(i+1) for i in range(CONCURRENT_USERS)]
    for u in users:
        u.college_id = college.id
        u.pack_id = pack.id
        db_user = User.objects.create_user(email=u.email, password=u.password, name=f"Load Student {u.index}")
        db_student = Student.objects.create(
            user=db_user,
            college=college,
            roll_number=f"LSTUD-{u.index}-{uuid.uuid4().hex[:4]}",
            cohort_year=2026,
            branch="CS"
        )
        u.student_id = db_student.id
        u.question_id = q.id
        
    start_total = time.perf_counter()
    
    results = []
    with ThreadPoolExecutor(max_workers=CONCURRENT_USERS) as executor:
        futures = {executor.submit(u.execute_flow): u for u in users}
        for fut in as_completed(futures):
            u = futures[fut]
            success, detail = fut.result()
            results.append((u.email, success, detail))
            
    total_elapsed = time.perf_counter() - start_total
    
    # ── Report Generation ─────────────────────────────────────────────────────
    print(f"\n{'='*70}")
    print(f"  LOAD TEST RESULTS SUMMARY")
    print(f"{'='*70}")
    
    successful_runs = 0
    step_latencies = {}
    
    for email, success, detail in results:
        status_str = "SUCCESS" if success else "FAILED"
        print(f"Student: {email:<40} -> {status_str}")
        if success:
            successful_runs += 1
            for step_name, latency in detail:
                step_latencies[step_name] = step_latencies.get(step_name, []) + [latency]
        else:
            print(f"  → Reason: {detail}")
            
    print(f"\nAdoption Metrics:")
    print(f"  Success Rate: {successful_runs}/{CONCURRENT_USERS} ({successful_runs/CONCURRENT_USERS*100:.1f}%)")
    print(f"  Total Duration: {total_elapsed:.2f} seconds")
    
    if successful_runs > 0:
        print(f"\nAverage Latency Per Step:")
        for step_name, times in step_latencies.items():
            avg_time = sum(times) / len(times)
            print(f"  - {step_name:<25}: {avg_time:.2f}s (min: {min(times):.2f}s, max: {max(times):.2f}s)")
            
    print(f"{'='*70}\n")
    
    # Clean temporary wave file
    if os.path.exists(TEMP_WAV):
        os.remove(TEMP_WAV)
        
    # Clean test data
    User.objects.filter(email__endswith="@dash.test").delete()
    PlacementCell.objects.filter(name="LoadTestCollege").delete()
    
    if successful_runs == CONCURRENT_USERS:
        print("  [PASS] Concurrency Load Test Completed Successfully.")
        sys.exit(0)
    else:
        print("  [FAIL] Concurrency Load Test encountered failures.")
        sys.exit(1)

if __name__ == "__main__":
    # Ensure django settings are loaded and app is running
    run_load_test()
