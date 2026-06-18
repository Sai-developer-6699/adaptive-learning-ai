# Go / No-Go Decision Framework & Final Verdict

This document establishes the operational boundaries, pivot gates, and final release verdict for the NeuroTutor platform.

---

## 1. Pivot & Escalation Gates

### A. Pausing the Project / Pilot Exit
- **Criteria:** Active student survey trust scores fall below $50\%$ for three consecutive days, or next-question latency consistently exceeds 4.0 seconds.
- **Action:** Stop active mock interview registrations and display a maintenance notice.

### B. Scaling to the Next College
- **Criteria:** The pilot college achieves a completion rate $\ge 70\%$, student retention rate $\ge 60\%$, and Placement Officers log into the dashboard at least twice per week.
- **Action:** Open sign-ups for the second pilot cohort.

### C. AWS Migration / Cloud GPU Deployment
- **Criteria:** Pilot traffic exceeds 20 concurrent sessions, causing local RTX 4060 VRAM or CPU overload.
- **Action:** Terminate the local Tailscale VPN worker tunnel and provision cloud VM instances with dedicated NVIDIA A10G GPUs.

### D. Upgrading to Agentic Workflows
- **Criteria:** Explicit validation that deterministic state paths are insufficient for advanced student profiles (e.g., scoring trust fails because the static flow feels too repetitive).
- **Action:** Implement a dual-agent scenario loop in sandbox tests.

### E. Activating Company Scraping
- **Criteria:** Placement officers refuse or fail to upload CSV files, and manual pack updates fall behind the 15-day target.
- **Action:** Deploy scheduled web crawling workers.

### F. Adding Raw Audio Storage
- **Criteria:** Placement cells prove that they are willing to pay a premium fee specifically for recording playback, and students sign a privacy consent form.
- **Action:** Add encrypted PostgreSQL audio byte columns.

---

## 2. Final Engineering Verdict

- **Final Verdict:** **GO** (Ready for Sprint 1 initialization under locked monolithic scope).
- **Highest-Risk Subsystem:** The **Voice Pipeline** (Tailscale VPN bridge to local RTX 4060 GPU worker).
- **Most Likely Failure Point:** High network roundtrip latency in the STT/TTS loop causing student frustration and conversational dropouts.
- **What to Simplify Immediately:** Disable full-voice evaluation metrics during the live session; compute Derived voice metrics (WPM, pause density) asynchronously post-interview.
- **What to Keep Exactly As-Is:** The Django 5 + React 19 codebase and standard REST API endpoints with simple JWT auth.
- **What to Validate First:** The accuracy and stability of the `NVIDIA Parakeet` transcription task running on the local GPU server.
