# TASK-014: Observability

This document details the telemetry metrics, logging schema, and alert thresholds for the NeuroTutor platform.

---

## 1. Core Platform Metrics

The following metrics are collected and formatted for Prometheus scraping:

| Metric Name | Type | Description | Target Threshold |
|---|---|---|---|
| `stt_failure_rate` | Counter | Ratio of failed transcriptions to total requests. | $< 1.0\%$ |
| `stt_latency_seconds` | Histogram | Duration of Whisper transcription task. | $< 800$ ms |
| `tts_latency_seconds` | Histogram | Duration of Piper speech synthesis task. | $< 500$ ms |
| `groq_evaluation_latency` | Histogram | Duration of LLM semantic grading request. | $< 1500$ ms |
| `celery_queue_depth` | Gauge | Count of active pending tasks in Redis. | $< 10$ tasks |
| `interview_completion_rate`| Gauge | Completed sessions / created sessions ratio. | $> 70\%$ |
| `token_cost_per_interview` | Counter | Calculated dollar expense for Groq requests. | $< \$0.05$ |

---

## 2. Structured Logging Schema

All application logs must be printed in JSON format to stdout, adhering to the following structure:

```json
{
  "timestamp": "ISO-8601 String",
  "level": "INFO | WARNING | ERROR | CRITICAL",
  "trace_id": "UUID-v4 (Cross-system tracker)",
  "session_id": "Integer ID",
  "user_id": "Integer ID",
  "college_id": "Integer ID",
  "module": "tutor.views | tutor.agents.orchestrator | tutor.services.rag",
  "message": "Human readable log message",
  "details": {
    "model_used": "llama-3.3-70b",
    "latency_ms": 450,
    "failure_reason": "Exception stack trace (if error)"
  }
}
```

---

## 3. Incident Alerting Rules

### Critical Alerts (Trigger Pager / Immediate Slack Notification)
- **STT Failure Rate:** `stt_failure_rate` exceeds $5\%$ over a 5-minute rolling window.
- **Queue Backlog:** `celery_queue_depth` exceeds 30 tasks for more than 3 minutes.
- **API Outage:** Groq API returns $500$ error codes consecutively for 3 requests.

### Warning Alerts (Logged for Weekly Engineering Review)
- **High Latency:** Average next-question latency exceeds 3.0 seconds for over 15% of sessions.
- **Low Trust Flags:** Post-session student trust scores fall below 60% in a single day.
- **Rate Limit Trigger:** High frequency of HTTP 429 warnings logged on student sub-endpoints.
