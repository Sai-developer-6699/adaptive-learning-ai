# TASK-006: State Machine

This document details the deterministic state machine governing NeuroTutor mock interviews.

---

## 1. State Machine Diagram

```mermaid
stateDiagram-v2
    [*] --> Session_Created : Student initiates session
    Session_Created --> Candidate_Joined : Student connects / joins
    Candidate_Joined --> Warmup : Intro sound finishes / trigger
    Warmup --> Question_Selection : Warmup text confirmed
    Question_Selection --> Question_Delivery : Question selected from DB
    Question_Delivery --> Listening : Audio prompt playback ends
    Listening --> Transcript_Processing : Silence detected / Submit clicked
    Transcript_Processing --> Evaluation_Queue : Transcript generated
    Evaluation_Queue --> Follow_Up_Decision : Semantic grading complete
    Follow_Up_Decision --> Next_Question : Follow-up generated
    Follow_Up_Decision --> Interview_Complete : Max questions reached
    Next_Question --> Question_Delivery : Iteration incremented
    Interview_Complete --> Report_Generation : Final metrics compiled
    Report_Generation --> [*] : Results saved
```

---

## 2. State Definitions & Transitions

### State 1: Session Created
- **Entry Conditions:** Student clicks "Start Interview" with a valid session configuration (Company Pack ID, Technical/HR type).
- **Exit Conditions:** HTTP response returns `201 Session Created`.
- **Inputs:** `student_id`, `company_pack_id`, `interview_type`.
- **Outputs:** `session_id`, initial state marker.
- **Failure Handling:** Rollback database transaction; return standard error to UI.

### State 2: Candidate Joined
- **Entry Conditions:** Client successfully connects to the interview session view.
- **Exit Conditions:** Client completes device audio calibration.
- **Inputs:** `session_id`, client hardware confirmation.
- **Outputs:** System greeting prompt.
- **Timeout Handling:** If client does not calibrate within 300 seconds, transit to `Interview Complete` with status `Abandoned`.

### State 3: Warmup
- **Entry Conditions:** Client enters active state. TTS synthesizes initial greeting: *"Welcome to your mock interview. Let's begin."*
- **Exit Conditions:** Greeting audio ends and student clicks "Begin".
- **Inputs:** Start trigger.
- **Outputs:** Welcome prompt transcript.
- **Recovery:** Fallback to text prompt immediately if TTS initialization fails.

### State 4: Question Selection
- **Entry Conditions:** Session state loops back or transitions from Warmup.
- **Exit Conditions:** A question matching the company pack, interview type, and student's current Bloom taxonomy level is fetched.
- **Inputs:** `session_id`, `bloom_level`, historical questions answered.
- **Outputs:** `question_id`, question text.
- **Failure Handling / Retry:** If no questions match, fall back to a default question pool matching the general interview type.

### State 5: Question Delivery
- **Entry Conditions:** Selected question is retrieved. TTS synthesized question audio is ready.
- **Exit Conditions:** TTS audio WAV plays on client, or student clicks "Skip".
- **Inputs:** `question_id`, question text.
- **Outputs:** TTS audio WAV URL (`/media/questions/q{id}.wav`).
- **Timeout Handling:** If TTS synthesis takes > 3 seconds, fallback to displaying the text question immediately without synthesized audio.

### State 6: Listening
- **Entry Conditions:** Client microphone activates automatically.
- **Exit Conditions:** Silence detected (VAD triggers) or student clicks "Submit Answer".
- **Inputs:** Captured audio buffer.
- **Outputs:** In-memory audio file payload.
- **Timeout Handling:** Max recording limit of 180 seconds. At 180s, the client recording stops and auto-submits.

### State 7: Transcript Processing
- **Entry Conditions:** Audio buffer sent to API.
- **Exit Conditions:** `NVIDIA Parakeet` returns text transcript.
- **Inputs:** In-memory audio payload.
- **Outputs:** Raw transcript text, confidence score.
- **Failure Handling:** If STT task crashes, prompt the student to type their answer (Text fallback).

### State 8: Evaluation Queue
- **Entry Conditions:** Transcript text saved. Celery evaluation task queued.
- **Exit Conditions:** Groq semantic grader writes grading JSON payload to database.
- **Inputs:** Student transcript, question rubric.
- **Outputs:** Score, matching concepts, missing concepts.
- **Retry Logic:** Groq failures retry up to 3 times before falling back to local Qwen-14B model via Ollama.

### State 9: Follow-Up Decision
- **Entry Conditions:** Score stored.
- **Exit Conditions:** System decides whether to serve a follow-up question, move to the next topic, or finish the session.
- **Inputs:** `session_id`, current answer score, current depth.
- **Outputs:** Decision directive (`follow_up`, `new_question`, `complete`).

### State 10: Next Question
- **Entry Conditions:** Decision is to continue.
- **Exit Conditions:** Increment counter and trigger `Question Selection`.
- **Inputs:** Session stats.
- **Outputs:** Updated loop counters.

### State 11: Interview Complete
- **Entry Conditions:** Max questions reached (e.g., 5 questions) or user exits.
- **Exit Conditions:** Release session locks.
- **Inputs:** Final answers list.
- **Outputs:** Completed status update.

### State 12: Report Generation
- **Entry Conditions:** State changes to Complete.
- **Exit Conditions:** Aggregate metrics saved. Final readiness index updated.
- **Inputs:** Student session responses.
- **Outputs:** Final JSON report card.
- **Asynchronous Execution:** This state runs entirely in a background Celery task. The student is shown a loading screen until the task writes the report.

---

## 3. Synchronous vs. Asynchronous Execution Boundaries

### Synchronous (Must be Instant)
- State transitions in the DB (Session Created → Candidate Joined → Warmup).
- In-memory audio capture to client buffer.
- UI state updates (Active, Listening, Loading).

### Asynchronous (Celery Offloaded)
- Audio transcription (STT).
- Audio synthesis (TTS).
- Semantic Grading (Groq API call).
- Final Report compilation.
