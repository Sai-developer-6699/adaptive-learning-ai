# TASK-002: Validation Strategy

This document defines the validation strategy, key metric thresholds, and explicit Kill Criteria for the NeuroTutor MVP pilot phase.

---

## 1. Core Hypotheses to Validate Before Scaling
Before scaling beyond the 1-3 college pilot, the following product hypotheses must be proven:
1. **Student Trust:** Students believe the AI's semantic score accurately reflects their technical performance and they use the feedback to improve.
2. **Dashboard Value:** Placement officers utilize the dashboard to organize cohort training and report placement readiness.
3. **Conversational Flow:** The combined latency of STT, processing, and TTS is low enough to resemble a natural mock interview.

---

## 2. Measurable Pilot Metrics & Thresholds

| Metric | Target Threshold (30 Days) | Minimum Acceptable Threshold | Measurement Method |
|---|---|---|---|
| **Average Interviews Per Student** | $\ge$ 4 interviews | $\ge$ 2 interviews | Database session logs |
| **Score Trust Rate** | $\ge$ 75% | $\ge$ 60% | In-app post-interview survey ("Do you trust this score?") |
| **Placement Dashboard Usage** | $\ge$ 2 sessions / week | $\ge$ 1 session / week | Admin access log telemetry |
| **Interview Completion Rate** | $\ge$ 70% | $\ge$ 50% | Ratio of completed sessions to created sessions |
| **Student Retention (Active Users)** | $\ge$ 60% return rate | $\ge$ 40% return rate | Proportion of students starting a session in week 3+ |
| **Next-Question Latency** | $\le$ 2.0 seconds | $\le$ 3.0 seconds | Telemetry measuring audio silence to audio output |

---

## 3. Explicit MVP Kill Criteria
The pilot will be paused or aborted if any of the following occur:
1. **Critical Latency Cap:** Core next-question audio delay is continuously $\ge$ 4.0 seconds for over 30% of users.
2. **Trust Collapse:** Score trust rating drops below 50% for 3 consecutive cohorts.
3. **Dashboard Abandonment:** Placement officers do not log into the admin panel for 14 consecutive days during an active pilot.
4. **Completion Failure:** Interview completion rate drops below 40% due to software crashes, VAD errors, or timeout loops.

---

## 4. Failure Response Protocol

### If Score Trust rate fails (< 60%):
- **Immediate Action:** Pause automated grading display on the student UI.
- **Root Cause Analysis:** Inspect the last 100 low-trust evaluations. Cross-reference LLM output against the rubrics.
- **Remediation:** Toughen the rubric evidence-extraction requirement (force quotes). Add the "Request Placement Officer Review" button to the UI to handle disputes manually.

### If Placement Dashboard Usage fails (< 1 session/week):
- **Immediate Action:** Schedule a 15-minute call with the college placement lead.
- **Remediation:** Remove complex dashboards. Replace the landing screen with a single, simplified table containing:
  - Students ready for interview.
  - Students needing urgent remedial help.
  - Export to Excel button.
- **Automation:** Send a simple weekly summary email (CSV attachment) directly to the officer.

### If Interview Completion Rate fails (< 50%):
- **Immediate Action:** Audit the state machine logs.
- **Remediation:** Pinpoint the state where drop-offs occur. If caused by speech timeout, increase Silence Threshold to 3.0 seconds and add a manual "Done Speaking" button on the UI.
