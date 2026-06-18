# TASK-005: Architecture

This document describes the high-level architecture, component responsibilities, and communication flows for the NeuroTutor MVP.

---

## 1. Monolithic Architecture Diagram

```mermaid
graph TD
    subgraph Client ["Client (React 19)"]
        UI["UI Components"]
        AudioRec["Audio Recorder Widget (In-Memory Buffer)"]
    end

    subgraph Backend ["Backend Monolith (Django 5 + ADRF)"]
        API["REST APIs / HTTP Ends"]
        SM["State Machine Handler"]
        DB["PostgreSQL (Data Store)"]
        Cache["Redis (Cache & Celery Broker)"]
    end

    subgraph Workers ["Async Workers (Celery)"]
        STT["NVIDIA Parakeet (STT Task)"]
        TTS["Piper (TTS Task)"]
        Eval["Evaluation Engine Task"]
        VectorDB["ChromaDB (Local Vector Store)"]
    end

    subgraph AI ["External Inference"]
        Groq["Groq API (Llama 3.3)"]
        Ollama["Local Ollama (RTX 4060 Fallback)"]
    end

    UI -->|API Requests / JWT| API
    AudioRec -->|Post Audio Chunk / Blob| API
    API -->|Read/Write State| DB
    API -->|Push Jobs| Cache
    Cache -->|Execute Tasks| Workers
    Workers -->|Write Transcripts/Scores| DB
    Workers -->|Read Context| VectorDB
    Workers -->|Semantic Queries| Groq
    Workers -->|Inference Fallback| Ollama
```

---

## 2. Component Responsibilities

| Component | Responsibility | State Ownership | Communication Mode |
|---|---|---|---|
| **React UI** | Render interview screens, handle microphone inputs in-memory, manage local authentication tokens. | Local UI State (session status, recording UI status). | Synchronous REST requests (Axios). |
| **Django API** | Validate JWT tokens, handle tenant isolation via `college_id`, manage HTTP requests, enforce rate limits. | None (Stateless). | Sync database queries, Async worker trigger. |
| **State Machine** | Maintain the interview session state (Created → Warmup → Selection → COMPLETE) in the database. | Persistent state in PostgreSQL (`tutor_interviewsession`). | Synchronous updates inside API transactions. |
| **Celery Workers** | Run long-running tasks: transcript extraction (STT), voice synthesis (TTS), and LLM evaluations. | Temporary state (Task metadata). | Asynchronous message queues (Redis). |
| **ChromaDB** | Store vector embeddings of company interview packs for retrieval. | Searchable vector indexes. | Local process socket (ChromaDB Client). |
| **Groq / Ollama** | Perform semantic scoring, follow-up generation, and prompt drafting. | None (Stateless). | HTTPS request with connection timeouts. |

---

## 3. Communication Boundaries (Sync vs. Async Flows)

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant UI as React UI
    participant API as Django API
    participant Celery as Celery Worker
    participant STT as faster-whisper (STT)
    participant Groq as Groq LLM

    Student->>UI: Speak Answer
    UI->>API: POST /api/v1/interview/session/{id}/submit-audio/ (audio WAV file)
    Note over API: Sync Validation & State Check
    API->>Celery: Queue STT & Eval Task (payload)
    API-->>UI: 202 Accepted (Task ID)
    
    Note over Celery: Async Execution
    Celery->>STT: Transcribe Audio
    STT-->>Celery: Text Transcript
    Celery->>Groq: Evaluate semantic correctness
    Groq-->>Celery: Rubric evaluation result (JSON)
    Celery->>API: Write results to DB (State = Next Question)
    
    loop Poll Status
        UI->>API: GET /api/v1/tasks/{task_id}/
        API-->>UI: Return state (Completed / Pending)
    end
```

---

## 4. Failure Modes & Fallback Paths

### A. Groq Outage during Semantic Evaluation
- **Failure Mode:** HTTP 500, 503, or 429 received from Groq client.
- **Fallback Path:** Celery worker intercepts connection error, logs the incident with level `WARNING`, and re-routes the prompt to the local Ollama instance running Qwen-14B on the RTX 4060 machine.
- **User Impact:** Round-trip latency increases by ~1.5s, but mock interview continues seamlessly.

### B. STT Quality Degradation (Low Confidence Transcription)
- **Failure Mode:** `NVIDIA Parakeet` confidence score drops below 0.4 due to background noise or heavy accent.
- **Fallback Path:** Do not fail the state machine. Proceed to evaluation, but flag the response as `low_confidence_transcription = True`. In evaluation prompt, instruct LLM: *"The student transcription may contain typos. Attempt to evaluate meaning leniently."*
- **User Impact:** User is shown a prompt warning about mic quality on their dashboard feedback.

### C. Worker Queue Backlog
- **Failure Mode:** Active interviews exceed 20, Celery task queue backs up.
- **Fallback Path:** Implementing a strict session cap. If active queue length in Redis > 20, new mock interview requests are rejected at API level with `HTTP 429 Tool Busy. Please wait.`
