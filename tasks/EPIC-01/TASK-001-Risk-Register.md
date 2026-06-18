# TASK-001: Risk Register

This document registers the 8 core risk categories for the NeuroTutor MVP pilot (300 students, 1-3 colleges).

---

## 1. Product Risks
### Risk: Students do not trust AI scoring
* **Why it is a risk:** If students receive scores they feel are arbitrary or unfair, they will reject the platform, leading to negative feedback to Placement Cells and pilot termination.
* **Likelihood:** High
* **Impact:** Critical
* **Root Cause:** LLM grading variance, lack of written evidence, or severe penalties on minor grammatical errors.
* **Mitigations:** 
  1. Rubric-based deterministic grading where the LLM must extract quotes as evidence.
  2. Clear separation of Semantic accuracy from Communication style.
  3. "Request Human Review" button on the UI.
* **Best Mitigation:** Textual evidence extraction (forcing the LLM to quote the student's answer to justify deductions).
* **Tradeoffs:** Increases evaluation token usage and latency.
* **Early Warning Signals:** High count of "Report Score" feedback clicks; students complaining directly to placement coordinators.
* **Monitoring:** Ratio of human review requests to total completed interviews (target: < 5%).
* **Contingency if mitigation fails:** Fallback to a semi-automated queue where placement officers review responses flagged with low LLM confidence.

---

## 2. Technical Risks
### Risk: Monolith server overload at 20 concurrent voice interview sessions
* **Why it is a risk:** Processing audio transcription (STT) and text-to-speech (TTS) concurrently on a single server can cause API timeouts and break the conversational flow.
* **Likelihood:** Medium
* **Impact:** High
* **Root Cause:** Blocked worker threads, high CPU utilization from local STT/TTS models, or slow API responses.
* **Mitigations:**
  1. Offload STT transcription using `NVIDIA Parakeet` and TTS (`Piper`) to async Celery workers.
  2. Implement request queuing and session slot limits (maximum 20 concurrent interviews).
  3. Host models on a dedicated local RTX 4060 development machine acting as a worker pool.
* **Best Mitigation:** Decoupling web-request lifecycle from audio transcription/synthesis using a Celery task queue with a Redis broker.
* **Tradeoffs:** Increases infrastructure complexity and introduces task synchronization overhead.
* **Early Warning Signals:** Celery queue delay > 3 seconds; CPU utilization > 85% on model workers.
* **Monitoring:** Prometheus dashboard tracking Celery queue depth and CPU/VRAM usage.
* **Contingency if mitigation fails:** Temporarily disable TTS playback and switch the platform to a text-only interface with manual mic inputs.

---

## 3. AI Risks
### Risk: Groq API downtime or rate limiting halts live interviews
* **Why it is a risk:** Groq handles the live question generation and semantic evaluation loop. If Groq is down, the interview cannot proceed.
* **Likelihood:** Medium
* **Impact:** Critical
* **Root Cause:** Overuse of free tier, service outage, or network timeouts.
* **Mitigations:**
  1. Implement a local Ollama fallback using a fine-tuned Qwen/Llama open-weights model hosted on the local RTX 4060 dev server.
  2. Cache common questions and static evaluation rubrics.
  3. Implement exponential backoff retry mechanisms on the client.
* **Best Mitigation:** Local Ollama secondary path with automatic fallback when Groq HTTP requests return status 503 or 429.
* **Tradeoffs:** Local fallback increases latency to ~3-4 seconds per turn compared to Groq's sub-second response.
* **Early Warning Signals:** Groq API response error rate > 2%.
* **Monitoring:** Alerting on HTTP status codes 429/500/503 from the Groq API client in application logs.
* **Contingency if mitigation fails:** Serve pre-generated, static follow-up questions from a fallback pool instead of dynamically generating them.

---

## 4. Voice-System Risks
### Risk: High latency in live STT/TTS breaks the conversational flow
* **Why it is a risk:** A conversational pause > 2.5 seconds feels awkward and breaks the mock interview experience, causing students to disengage.
* **Likelihood:** High
* **Impact:** High
* **Root Cause:** Model load times, large audio payload transmission, or sequential execution of translation/synthesis tasks.
* **Mitigations:**
  1. Use `NVIDIA Parakeet` (int8 quantization) on the local RTX 4060 node.
  2. Implement client-side VAD (Voice Activity Detection) to stream audio in chunks.
  3. Pre-load model weights into VRAM on startup to avoid loading latency spikes.
* **Best Mitigation:** Use lightweight `NVIDIA Parakeet` (int8 model) and lightweight Piper voices in int8 format.
* **Tradeoffs:** High initial VRAM usage on the RTX 4060 node, which limits co-hosting other heavy models.
* **Early Warning Signals:** Roundtrip audio latency > 3 seconds.
* **Monitoring:** Measuring timestamp difference between client silence detection and next question playback starting.
* **Contingency if mitigation fails:** Provide a "Text fallback" mode where students type their answers if the audio pipeline latency spikes.

---

## 5. Security Risks
### Risk: Student transcript data leak or unauthorized tenant access
* **Why it is a risk:** Leak of student placement interview transcripts or private grades damages the reputation of the college and results in pilot cancellation.
* **Likelihood:** Low
* **Impact:** Critical
* **Root Cause:** Missing tenant isolation (cross-college leak) in multi-tenant queries or compromised JWT keys.
* **Mitigations:**
  1. Implement strict tenant-based filtering on all Django ORM queries using a tenant identifier (`college_id`).
  2. Set short expiration limits on JWT access tokens and implement a secure token blacklist on logout.
  3. Maintain zero raw audio storage—transcribe audio in-memory and overwrite buffers immediately.
* **Best Mitigation:** Mandatory `college_id` foreign key on all core models with Django middleware verifying access against the authenticated user's JWT claim.
* **Tradeoffs:** Marginally increases database lookup and query complexity.
* **Early Warning Signals:** API requests attempting to access query parameters containing foreign college IDs.
* **Monitoring:** Middleware logging of rejected requests due to tenant mismatch.
* **Contingency if mitigation fails:** Immediately revoke all active tokens, enable maintenance mode, and isolate database schemas.

---

## 6. Operational Risks
### Risk: Refreshing company knowledge packs breaks database consistency or vector index
* **Why it is a risk:** Placement officers refresh company-specific packs every 15 days. Brittle imports can corrupt question pools or cause vector database misalignment.
* **Likelihood:** Medium
* **Impact:** High
* **Root Cause:** Malformed CSV uploads by placement officers, or failures during ChromaDB embedding indexing.
* **Mitigations:**
  1. Implement a schema-validated import pipeline with transactional database rollbacks (`transaction.atomic`).
  2. Version company knowledge packs and run index builds in a separate background Celery task.
  3. Provide manual override dashboards for placement officers to fix issues directly.
* **Best Mitigation:** Strict JSON Schema/Pydantic validation on all uploads before parsing.
* **Tradeoffs:** Requires placement officers to format uploads precisely, or forces engineers to build an upload UI.
* **Early Warning Signals:** Failed Celery background indexing tasks.
* **Monitoring:** Track upload error rates and ChromaDB connection health.
* **Contingency if mitigation fails:** Lock the index update, fall back to the previous stable version of the company pack, and notify support.

---

## 7. Financial Risks
### Risk: Excessive Groq API token costs during peak pilot testing
* **Why it is a risk:** 300 active students running full multi-question mock interviews can consume millions of tokens, leading to budget exhaustion.
* **Likelihood:** Medium
* **Impact:** Medium
* **Root Cause:** Overly verbose LLM prompt templates or unthrottled concurrent sessions.
* **Mitigations:**
  1. Enforce strict rate limits: maximum 2 full mock interviews per student per day.
  2. Truncate context window: keep only the last 3 dialog turns in the evaluation prompt.
  3. Optimize evaluation prompts to return compact, structured JSON payloads.
* **Best Mitigation:** Hard limit on interview sessions per user combined with prompt response length restriction (`max_tokens`).
* **Tradeoffs:** Limits student practice time, but keeps pilot cost under control.
* **Early Warning Signals:** Weekly Groq bill exceeds the allocated pilot budget.
* **Monitoring:** Track daily token usage per user ID.
* **Contingency if mitigation fails:** Route non-essential grading feedback drafts to local Qwen-14B models on the RTX 4060 machine.

---

## 8. Adoption Risks
### Risk: Placement officers ignore the admin dashboard
* **Why it is a risk:** If placement officers do not view student readiness statistics or cohort reports, they will not perceive the platform's value, resulting in zero renewals.
* **Likelihood:** High
* **Impact:** Critical
* **Root Cause:** Dashboard is too complex, contains useless vanity metrics, or does not integrate into the cell's weekly workflow.
* **Mitigations:**
  1. Deliver actionable cohort reports directly to their email weekly.
  2. Focus the dashboard landing view on key placement tasks (e.g., "Top 10 Students Ready for Google", "20 Students Lacking Basic Data Structure Mastery").
  3. Conduct weekly syncs with placement officers during the pilot.
* **Best Mitigation:** Automated weekly email summaries containing direct links to actionable dashboard segments.
* **Tradeoffs:** Requires setting up a reliable email delivery service (e.g., SendGrid).
* **Early Warning Signals:** Zero login events by placement officer accounts for 7 consecutive days.
* **Monitoring:** Track admin login frequency and specific page view events.
* **Contingency if mitigation fails:** Conduct manual bi-weekly feedback interviews with officers and adjust key dashboard views immediately.
