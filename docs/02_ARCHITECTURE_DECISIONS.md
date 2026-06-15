# Architecture Decision Records (ADRs)

This document registers the core architectural decisions made for the NeuroTutor MVP.

---

## ADR-001: Monolith First
- **Decision:** Build a modular monolithic structure combining Django 5 + React 19 in a single code repository.
- **Reason:** Small team (3 developers) and a tight timeline (8-12 weeks) require minimizing network complexity and integration overhead.
- **Alternative:** Microservices.
- **Status:** Accepted.

---

## ADR-002: Local STT (faster-whisper)
- **Decision:** Use `faster-whisper` quantized to `int8` on a local GPU worker for speech-to-text.
- **Reason:** Sub-second transcription latency with lower VRAM consumption, mature ecosystem, and simpler local setup on the RTX 4060 hardware worker.
- **Alternative:** NVIDIA Parakeet, Cloud Whisper API.
- **Status:** Accepted.

---

## ADR-003: Local TTS (Piper)
- **Decision:** Deploy `Piper` as the default text-to-speech engine.
- **Reason:** Extremely high synthesis speeds (2x-4x real-time) on low hardware profiles with satisfactory English naturalness.
- **Alternative:** Coqui TTS (heavy, slow latency profiles).
- **Status:** Accepted.

---

## ADR-004: Transcript-Only Storage
- **Decision:** Process audio strictly in-memory or in transient RAM disk files, transcribing and immediately shredding the audio payload. No raw audio files are stored.
- **Reason:** Dramatically reduces disk storage costs and eliminates student privacy compliance risks.
- **Alternative:** Archiving WAV audio in PostgreSQL / S3.
- **Status:** Accepted.

---

## ADR-005: Hybrid LLM Strategy
- **Decision:** Use Groq (hosted Llama 3.3) for live question generation and semantic grading, with a local Ollama fallback for preprocessing, embeddings, and background worker jobs.
- **Reason:** Leverages Groq's sub-second inference speeds during active user interaction, while maintaining free local processing for non-interactive workloads on the RTX 4060.
- **Alternative:** OpenAI API, Full Local Inference.
- **Status:** Accepted.

---

## ADR-006: Ingestion via Audio Upload (Option A)
- **Decision:** Standardize on raw audio multipart uploads (`POST /api/v1/interview/session/{id}/submit-audio/`) for student submissions. The backend transcribes this in Celery using `faster-whisper` and performs evaluations. Transcript submission APIs are excluded for students.
- **Reason:** Prevents transcript tampering, ensures better voice evaluation quality, and maintains a single source of truth.
- **Alternative:** Student transcribes locally and submits text transcript.
- **Status:** Accepted.

---

## ADR-007: Simplified Static TTS Playback (No WebSockets / No Streaming)
- **Decision:** Exclude real-time audio streaming, WebSockets, and TTS cancellation endpoints. TTS is generated on question creation as a static WAV file, and the browser plays it back locally via standard HTML5 `<audio>` URLs.
- **Reason:** Reduces infrastructure complexity (no WebSocket setup needed) while meeting pilot scale requirements (200-300 students).
- **Alternative:** WebSocket-based chunk streaming with cancellation frames.
- **Status:** Accepted.
