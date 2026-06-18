# TASK-003: MVP Scope

This document details the functional boundaries of the NeuroTutor MVP.

---

## 1. Functional Scope Matrix

| Functional Area | In MVP | Post-MVP / Postponed |
|---|---|---|
| **Student UI** | - Linear mock interview widget<br>- Speech activity indicator<br>- Final transcript feedback view | - Live video feed widget<br>- Real-time peer-to-peer battle rooms |
| **Authentication** | - JWT login & register<br>- Tenant-based login | - Google SSO integration<br>- SAML integration |
| **Voice Processing** | - Local in-memory STT (`NVIDIA Parakeet`) & TTS (`Piper`) | - Raw audio files archiving<br>- Complex phonetic accent analyzer |
| **AI Evaluation** | - Groq semantic grading against manual rubrics<br>- Local Ollama fallback | - Multi-agent autonomous debate cycles |
| **Dashboard** | - Readiness score table<br>- Core concept deficiency lists | - Custom PDF report builders<br>- Automated mock placement schedules |
| **Data Storage** | - Transcript and metric records | - Audio recording server directories |

---

## 2. Hard Constraints (The Kill List)

Do NOT build or import the following packages/dependencies under any circumstances:
- **Kubernetes / Helm / Service Meshes:** Strictly forbidden. Deployment is simple Docker Compose.
- **DeepSpeed / Large Local TTS:** Forbidden due to RTX 4060 VRAM constraints.
- **Auto-scraping bots (Playwright/Scrapy):** Avoid company scraping; utilize manual curation for MVP.
- **Real-time audio databases:** No MongoDB GridFS or S3 raw audio buckets. Only store text.
- **Auto-agents Frameworks (LangChain LangGraph / CrewAI):** Do not implement agent chains; stick to a deterministic Django state machine.
