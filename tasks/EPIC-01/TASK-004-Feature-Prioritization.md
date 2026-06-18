# TASK-004: Feature Prioritization

This document prioritizes proposed product features based on User Value, Implementation Effort, Operational Cost, Risk Reduction Value, and Dependency Criticality.

---

## 1. Feature Prioritization Matrix

| Feature | User Value | Effort | Ops Cost | Risk Reduc. | Dep. Criticality | Status |
|---|---|---|---|---|---|---|
| **Semantic Grading (Groq)** | Very High | Medium | Medium | High | High | **Must-Have** |
| **Deterministic State Machine** | High | Low | Low | Very High | High | **Must-Have** |
| **Local STT (`NVIDIA Parakeet`)** | High | Medium | Low | High | High | **Must-Have** |
| **Local TTS (`Piper`)** | Medium | Medium | Low | Medium | Medium | **Must-Have** |
| **Placement Dashboard (Admin)** | High | Medium | Low | High | Medium | **Must-Have** |
| **Student Long-Term Memory** | Medium | Medium | Low | Low | Low | **Should-Have** |
| **Company-Specific Packs** | High | Medium | Low | Medium | Low | **Should-Have** |
| **Local Ollama Fallback** | Medium | High | Low | High | Low | **Should-Have** |
| **Voice Delivery Coach** | Medium | High | Low | Low | Low | **Later** |
| **Supabase Migration** | Low | Very High | Medium | Low | Low | **Deleted** (No Benefit) |
| **Raw Audio Archiving** | Low | High | Very High | Low | Low | **Deleted** (Privacy Risk) |
| **Agent Swarm Debate** | Low | High | High | Low | Low | **Deleted** (Overengineering) |

---

## 2. Feature Scoping Guidelines

1. **Delete Unnecessary Features Immediately:**
   - **No Audio Playback:** Students do not need to listen to their own voices during the MVP phase. It adds storage costs, complexity, and privacy concerns.
   - **No Web Scraping Engine:** Avoid developing brittle scrapers. Rely on placement officers manually populating question tables via CSV or the Django admin panel.
   - **No Automated Resumes:** Exclude resume parsers. Stick to interview performance.

2. **Simplify the Voice Coach:**
   - Voice evaluation must be conducted offline/async by Celery workers to avoid blocking the live interview conversational flow.
   - Focus purely on simple derived metrics (words per minute, pause duration) extracted from transcription timestamps, rather than raw signal processing.
