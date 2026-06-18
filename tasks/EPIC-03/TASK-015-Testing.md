# TASK-015: Testing

This document details the testing strategy, automated test suites, and manual validation targets for the NeuroTutor platform.

---

## 1. Core Testing Targets

### A. Automated Integration Tests (Priority 1)
- **State Machine Transitions:** Execute mock API calls to step through an entire interview session, verifying that the session state updates correctly in PostgreSQL and invalid transitions return HTTP 400.
- **Tenant Isolation Boundaries:** Run unit tests that spawn two separate user clients belonging to different colleges. Assert that user A cannot query transcripts or dashboard statistics of college B.
- **RAG ChromaDB Index Verification:** Seed mock documents into ChromaDB. Assert that hybrid search (embeddings + BM25 keyword matching) retrieves relevant context documents.

### B. Prompt & Evaluation Regression Tests (Priority 2)
- **Static Rubric Evaluation Tests:** Run a test suite containing 20 pre-written transcripts with known grading thresholds. Assert that LLM-based grading scores remain consistent ($\pm$ 1.0 margin) across prompt adjustments.
- **JSON Output Validation:** Mock the Groq API client to assert that the JSON parser handles and sanitizes prompt injections and invalid formatting gracefully.

### C. Voice Pipeline Load Tests (Priority 3)
- **Concurrence Load Test:** Use Locust to run concurrent audio submissions representing 20 active sessions. Verify that celery task execution latency for `faster-whisper` stays below 1.5 seconds.

---

## 2. Automation vs. Manual Testing Matrix

| Test Type | Automated | Manual | Rationale |
|---|---|---|---|
| **Database Migrations** | Yes | No | Ensure column consistency across PostgreSQL targets automatically. |
| **API Endpoints (JWT)** | Yes | No | Fast validation of authentication state via pytest-django. |
| **TTS Audio Playback Quality** | No | Yes | Hard to automate subjective naturalness and pronunciation review. |
| **VAD Silence Triggers** | No | Yes | Best evaluated in real browser tests with different headset hardware. |
| **Dashboard UI Aesthetics** | No | Yes | Manual visual inspection of Framer Motion layout transitions. |
| **Security Penetration** | Deferred | Yes | Full penetration automation is deferred past the MVP phase. |
