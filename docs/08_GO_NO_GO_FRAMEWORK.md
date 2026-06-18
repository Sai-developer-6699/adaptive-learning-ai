# Go / No-Go Framework

This document establishes the precise operational criteria for launching and scaling the NeuroTutor MVP.

---

## 1. Go Criteria
The MVP is ready to scale to subsequent colleges if all the following conditions are satisfied:

* **Completion Rate:** $> 60\%$ of all initiated mock interviews are successfully completed by students.
* **Trust Score:** $> 70\%$ of students report trusting the AI semantic scoring in post-interview feedback surveys.
* **Dashboard Usage:** Placement Officers log into and actively use the dashboard weekly.
* **Latency:** End-to-end conversational latency (the roundtrip of recording processing to next question playback starting) averages $< 2$ seconds.

---

## 2. No-Go Criteria
The pilot must be paused immediately if any of the following occur:

* **Trust Score:** Average trust score drops below $50\%$, indicating a fundamental breakdown of student trust in the grading engine.
* **Completion Rate:** Average completion rate falls below $40\%$, indicating critical stability or user flow drop-off issues.
* **Major Security Issues:** Any multi-tenant query failure resulting in cross-college data visibility, or a breach of the zero-raw-audio policy (retaining WAV files on disk).
