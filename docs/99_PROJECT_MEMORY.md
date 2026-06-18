# Project Memory

This becomes gold later.

Every completed task writes:

Decision:
No Raw Audio

Reason:
Storage Cost

Date:
2026-06-13

Open Issues:
Future Auditing

---

## TASK-007: Data Model Customizations

Decision:
Rename schema classes (`TutorQuestion`, `TutorInterviewSession`, `StudentProfile`)

Reason:
Avoid Python class collisions with pre-existing models in `models.py` while preserving exact table mapping (`db_table` matches target tables exactly).

Date:
2026-06-13

Open Issues:
None

---

## TASK-008: Voice Pipeline Implementation

Decision:
1. Split into Task A (STT + metrics + evaluation) and Task B (question selection + TTS) executing on separate queues (`evaluation_queue` and `tts_queue`).
2. Persist execution progress via custom DB-backed `AsyncJob` table instead of relying only on Celery results backends.
3. Decouple transcription confidence metrics from student confidence scores and version the metrics format to `v1`.
4. Restrict uploaded audio to between 2 and 180 seconds.
5. Standardize on `faster-whisper small.en` with CUDA/CPU singleton caching, and Piper with waves-based audio fallback.
6. Use `MEDIA_ROOT/temp_audio/` instead of `/tmp/` to guarantee cross-platform execution on Windows and Linux.

Reason:
Adhere to final approved Principal Engineer architectural design.

Date:
2026-06-13

Open Issues:
None


