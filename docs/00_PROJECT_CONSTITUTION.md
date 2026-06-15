# 🧠 NeuroTutor — Project Constitution

## 1. Product & Mission
**NeuroTutor** is a low-latency, AI-powered mock interview and learning platform designed to help college students prepare for technical, HR, and company-specific placements. Its mission is to deliver high-trust, explainable semantic grading and voice-delivery feedback within a monolithic architecture that prioritizes simplicity and risk reduction over technical complexity.

## 2. Target Market & Scale
- **Customer:** College Placement Cells.
- **Primary Users:** 
  - Students preparing for placements.
  - Placement Officers (dashboard consumers).
  - Optional Instructors/Alumni (acting as question/pack curators).
- **MVP Cohort Scale:**
  - 1 to 3 college pilots.
  - 200 to 300 active students.
  - 10 to 20 concurrent active interview sessions.
- **Language Focus:** English only (Indian English accent and tone are explicitly acceptable). Multilingual support is strictly postponed.

## 3. MVP Scope Boundary & Kill List

### In-Scope (MVP)
- **Deterministic State Machine:** A sequential mock interview loop (Warmup → Core Questions → Semantic Grading → TTS Feedback).
- **Explainable Evaluation Engine:** Rubric-based scoring yielding a multi-dimensional **Placement Readiness Index** (PRI) with visible textual evidence, separating semantic content from voice delivery quality.
- **Transcript-Only Storage:** Saving text transcripts, timestamps, evaluation metrics, and metadata.
- **Voice Pipeline (Coach, not Examiner):** Local STT (`NVIDIA Parakeet`) and TTS (`Piper`) for live conversational flow. Groq utilized for low-latency live question generation and semantic grading.
- **Manual Company Packs:** Placement officers manually approve and curate question rubrics. Refreshed every 15 days.
- **Placement Cell Dashboard:** Basic Web UI displaying readiness scores, weak skill clusters, and completion metrics.
- **Monolith Deployment:** Extended Django 5 + React 19 codebase with PostgreSQL, Celery, and Redis. Local RTX 4060 environment fallback.

### Out-of-Scope (Excluded/Postponed)
- **Raw Audio Storage:** Audio files are processed in-memory and immediately discarded. Never stored on disk.
- **Agent Swarms / Autonomic Agent Chains:** Completely forbidden. The interview flow is governed by a deterministic database state machine.
- **Web Scraping Pipeline:** Automated scraping of company questions is deferred. Curation is done manually by placement officers.
- **AWS Cloud Native Services:** No AWS-managed databases or serverless architecture for MVP. Simple monolithic container deployment on VMs.
- **Supabase / Backend Migration:** Do not rewrite or migrate away from Django + PostgreSQL.

### The Kill List (Never Build Unless Validated)
- **Automated Mock Interview Video Feeds:** Do not capture or process video or facial expressions.
- **AI Peer-to-Peer Interview Matching:** No real-time student-to-student competitive matching.
- **Automatic Resume Generation:** Do not build resume builders or parsers.
- **Multilingual TTS/STT Translation:** Exclude all translation layer dependencies.
