# TASK-008: Voice Pipeline

This document defines the simplified mock interview voice pipeline for the NeuroTutor MVP.

---

## 1. Simplified REST-Based Voice Flow

```
[Student Speech]
       │ (Microphone capture in-memory)
       ▼
[React client audio blob]
       │
       │ POST /api/v1/interview/session/{id}/submit-audio/
       ▼
[Django API (Queues transcription task)]
       │
       │ (Async Celery execution on RTX 4060 GPU)
       ▼
[faster-whisper STT] ──► [Transcript] ──► [Groq Semantic Evaluation]
                                                      │ (Triggers question selection)
                                                      ▼
[Piper TTS (Creates static WAV file)] ◄── [Next Question text]
       │
       │ (Saves to temp media storage)
       ▼
[Static WAV URL returned in poll/status response]
       │
       │ (React client loads standard HTML5 <audio> tag)
       ▼
[Conversational Playback]
```

---

## 2. Latency Budget Allocation
To maintain a natural conversational flow, the **Perceived Response Time (PRT)** target is **$\le$ 2.0 seconds** for REST polling.

| Stage | Component | Target Latency | Max Timeout | Fallback Action |
|---|---|---|---|---|
| **Audio Submission** | HTTP POST Payload | 200 ms | 1000 ms | Retry payload upload |
| **Speech-to-Text** | `faster-whisper` (int8) | 400 ms | 1500 ms | Text fallback UI |
| **Next-Question Fetch** | Django DB Query | 100 ms | 500 ms | Default fallback pool |
| **Speech Synthesis** | Piper TTS (int8 model) | 300 ms | 1200 ms | Return empty audio_url, display text |
| **Audio Playback Init** | Web Browser Buffer | 100 ms | 500 ms | Render question as plain text |
| **Total Target** | — | **1100 ms** | **2.0 seconds** | — |

---

## 3. Simplified Client-Side Interaction (No Streaming/No Cancel API)

### Silence Detection & Submission
- **VAD Engine:** Client-side WebRTC VAD in React.
- **Threshold:** 2.5 seconds of silence below -45dB.
- **Action:** Triggers the upload of the WAV file via a single standard HTTP POST multipart request.

### Audio Output
- **No Streaming:** The server does not stream audio chunks. Question TTS audio is pre-synthesized by Celery to a static WAV file, which is served via Nginx:
  `GET /media/questions/q105.wav`
- **Interruption Handling:** Deployed client-side only. If the student triggers the microphone while the question audio is playing, the React UI stops the HTML5 `<audio>` playback locally. No backend cancel/interruption APIs exist.
