# Technical Debt Registry

This document lists the shortcuts, fragile dependencies, and structural compromises accepted for the NeuroTutor MVP, classifying them as Safe or Dangerous.

---

## 1. Active Technical Debt Items

### TD-001: Local RTX 4060 VPN Tunneling
- **Description:** Connecting the cloud droplet (production API) to a local hardware worker (RTX 4060) using a Tailscale VPN tunnel for STT/TTS execution.
- **Classification:** **Dangerous Debt**
- **Impact:** Network failures in the VPN tunnel can stop all interview audio pipelines.
- **Mitigation Plan:** Revisit after pilot. If metrics are validated, migrate the GPU workers to dedicated cloud GPU nodes (e.g., RunPod or Vultr GPU).
- **Date Registered:** 2026-06-13

### TD-002: In-Memory Audio Buffering
- **Description:** Client audio blobs are loaded entirely in the student's browser memory and sent as a single POST blob to the server instead of streaming raw chunks.
- **Classification:** **Safe Debt**
- **Impact:** Limits mock interviews to a maximum length of 3 minutes per answer to avoid client memory exhaustion.
- **Mitigation Plan:** Keep as-is for MVP. Upgrade to WebSocket audio streaming only if students demand longer answers.
- **Date Registered:** 2026-06-13

### TD-003: Simple JWT Blacklist Caching
- **Description:** Utilizing memory-based Redis blacklist keys for JWT invalidation without a hard database-backed session table.
- **Classification:** **Safe Debt**
- **Impact:** If Redis crashes, blacklisted tokens temporarily become valid again until expiration.
- **Mitigation Plan:** Re-validate after pilot launch. Safe to defer for MVP scope.
- **Date Registered:** 2026-06-13

### TD-004: Manual Company Pack CSV Uploads
- **Description:** Relying on placement officers formatting raw CSV files to refresh company knowledge packs.
- **Classification:** **Dangerous Debt**
- **Impact:** High possibility of database constraint errors due to bad officer input.
- **Mitigation Plan:** Implement a simple Pydantic validation parser. If pilot succeeds, build a step-by-step form-based pack editor UI.
- **Date Registered:** 2026-06-13
