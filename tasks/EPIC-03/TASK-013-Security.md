# TASK-013: Security

This document covers threat modeling, access controls, tenant isolation, and security policy guidelines for the NeuroTutor MVP.

---

## 1. Threat Modeling & Incident Contingency Matrix

| Threat | Severity | Likelihood | Mitigation | Monitoring | Contingency |
|---|---|---|---|---|---|
| **Cross-Tenant Data Leak** | Critical | Low | Ensure every query filters on `college_id` verified via JWT claim. | Audit logs matching `college_id` requests. | Isolate affected tenant, expire all active sessions. |
| **Prompt Injection Attack** | Medium | High | Sanitize student text transcript before passing to Groq prompt. | Log raw inputs flagged with regex injection signatures. | Reject evaluation, default response to local fallback model. |
| **API Abuse (DDoS/Token Drain)** | High | Medium | Implement strict DRF throttling rules (Submit: 120/hr, Hint: 10/hr). | Track API error logs returning 429 status codes. | Programmatically ban malicious client IP addresses. |
| **Unauthorized Dashboard Access** | Critical | Low | Enforce Role-Based Access Control (RBAC) on all dashboard views. | Log failed login attempts to the admin console. | Lock admin account and trigger multi-factor reset. |

---

## 2. Authentication & Authorization (RBAC)

Three distinct access tiers are enforced across the Django app:

1. **Student Tier:** Can read assigned questions, submit responses, view personal progress profiles, and submit post-session surveys.
2. **Placement Officer Tier:** Can view cohort readiness dashboard metrics, upload company knowledge packs, adjust session rules, and export statistics.
3. **Super Admin Tier:** Full database administration access via standard Django Admin dashboard.

---

## 3. Transcript Encryption & Retention Policy

- **In-Transit:** All API traffic is forced over HTTPS using TLS 1.3 protocol.
- **At-Rest:** Transcripts and student records are stored in PostgreSQL on encrypted VM volumes.
- **Zero Raw Audio Policy:** Audio inputs are processed in-memory and immediately destroyed. No raw audio files are stored at rest.
