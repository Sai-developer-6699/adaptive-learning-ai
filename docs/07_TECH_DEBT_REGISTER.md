# Technical Debt Register

This document registers known technical debt, architectural short-circuits, and scaling limits accepted for the NeuroTutor MVP. It outlines the remediation triggers and future migration paths.

---

## 1. Active Technical Debt Matrix

| ID | Category | Description | Remediation Trigger | Priority | Target Resolution File |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **TD-001** | Infrastructure | **Local GPU Worker:** Speech models (`faster-whisper`, `Piper`) run on a single local RTX 4060 GPU server, connected to the VM Droplet via Tailscale VPN. | Concurrent interview sessions exceed 20, or Tailscale VPN connection latency averages $>300$ ms. | High | `tasks/EPIC-03/TASK-012-Deployment.md` |
| **TD-002** | Database | **In-Process Vector Store:** ChromaDB runs as a local in-process instance on the worker, limiting scalability and concurrency. | Active student database size exceeds 1,000 users or vector query response times exceed $150$ ms. | Medium | `tasks/EPIC-02/TASK-010-Student-Memory.md` |
| **TD-003** | Operations | **Zero-Audio Auditing Gap:** The zero-raw-audio policy shreds WAV files immediately post-transcription. This prevents post-hoc debugging of VAD silence thresholds, speech clarity, or accent bias errors. | In-app feedback complaints regarding voice engine errors exceed 5% of all sessions. | Medium | `tasks/EPIC-03/TASK-014-Observability.md` |
| **TD-004** | Caching | **Broad Redis Invalidation:** Dashboard cache is completely invalidated on any session completion or company pack upload, rather than invalidating only tenant-specific keys. | Admin page response time (including cache rebuilding) exceeds $1.0$ second. | Low | `tasks/EPIC-03/TASK-011-Dashboard.md` |
| **TD-005** | Database | **Linear Snapshot Growth:** Storing a database snapshot of the student profile after every interview session, leading to linear row growth. | Snapshot table size exceeds 1,000,000 rows or query latency exceeds 100ms. | Low | `tasks/EPIC-02/TASK-010-Student-Memory.md` |
| **TD-006** | Algorithm | **Concept Mastery Drift:** The running average formula (`0.6 * latest + 0.4 * old`) is sensitive to instant performance drops, allowing a single bad interview to excessively dominate the score. | Pilot data shows mastery scores fluctuating by $>30$ points between consecutive sessions. | Medium | `tutor/services/memory_service.py` |
| **TD-007** | Database | **Cohort Concept Analytics Cost:** Aggregating every student profile's concept mastery JSON live during summary requests will scale poorly as cohort sizes grow. | College size exceeds 1,000 active students or dashboard summary load time exceeds 800ms. | Medium | `tutor/views.py` |
| **TD-008** | Algorithm | **Recommendation Bias:** The priority practice recommendation score is calculated via a heuristic weighted formula. | Pilot feedback indicates recommended topics do not correlate strongly with actual student placement success. | Low | `tutor/views.py` |
| **TD-009** | Database | **Snapshot Archival Strategy:** StudentProfileSnapshot entries grow linearly with every session completed. Lack of archiving policy will lead to snapshot explosion. | Database snapshot count exceeds 500,000 or table scan times degrade performance. | Low | `tutor/models.py` |
| **TD-010** | Algorithm | **Recommendation Score Calibration:** Recommendation priority and impact thresholds are statically mapped in settings, lacking dynamic adaptivity. | Pilot metrics show skewed distribution of priority tiers (e.g. too many P1/P3). | Low | `tutor/views.py` |
| **TD-011** | Database | **Dashboard Aggregate Materialization:** Live aggregations of company pack drives and eligibility scan student profiles on every request. | Number of company packs exceeds 500 or dashboard latency exceeds 500ms. | Medium | `tutor/views.py` |
| **TD-012** | Observability | **Async Job Duration Instrumentation:** Measuring task durations synchronously via began/ended datetimes on AsyncJob instead of metrics gateway (Prometheus/CloudWatch). | Production scalability requires standardized distributed tracing/APM tool. | Low | `tutor/tasks.py` |


---

## 2. Remediation and Migration Path Details

### TD-001: Cloud-GPU Migration Path
*   **Concession:** Running local hardware reduces hosting costs to $0 for the pilot, but exposes the pipeline to local power/network outages and limited bandwidth.
*   **Remediation Path:** Migrate Celery workers to a managed GPU VM instance (e.g., RunPod or Vultr GPU droplets) running Docker containers. Update the Docker Compose deployment scripts to provision container environments with Nvidia CUDA runtimes.

### TD-002: ChromaDB Client-Server Separation
*   **Concession:** In-process ChromaDB stores SQLite vector files on the worker's local storage. This blocks running multiple worker instances.
*   **Remediation Path:** Deploy ChromaDB in client-server mode as a standalone Docker container (`chromadb/chroma`) or migrate to a managed vector search provider (e.g., pgvector in PostgreSQL).

### TD-003: Audio Debugging Workarounds
*   **Concession:** Compliance dictates no raw audio storage. If students report issues with VAD truncation or Piper synthesis voice quality, engineers have no audio recordings to audit.
*   **Remediation Path:** Implement an opt-in "Developer Debugging Mode" during pilots where selected test accounts temporarily upload audio files to a secure, auto-deleting S3 bucket with a 24-hour TTL.

### TD-005: Snapshot Creation Thresholding
*   **Concession:** Creating a snapshot for every completed session provides granular progress history but results in rapid row accumulation.
*   **Remediation Path:** Implement delta-thresholding in `MemoryService` (e.g., only capture snapshots if `abs(new_pri - last_pri) >= 5`, a new weak concept is detected, or the summary changes significantly).

### TD-006: Concept Mastery Drift Formula
*   **Concession:** The MVP formula is highly sensitive to recent performance, allowing a single poor performance to instantly drop mastery from high to low.
*   **Remediation Path:** Evaluate pilot feedback and transition to an Exponential Moving Average (EMA) with a higher history coefficient (e.g., `0.8 * old + 0.2 * new`) once baseline metrics are established.

### TD-007: Materialized Cohort Concept Analytics
*   **Concession:** Cohort concept averages are recalculated live from student profiles if snapshots do not exist, which can degrade DB execution times at scale.
*   **Remediation Path:** Migrate the active aggregation logic to offline materialized database views in PostgreSQL or rebuild them completely via scheduled cron Celery tasks.

### TD-008: Recommendation Bias Optimization
*   **Concession:** The recommendation engine relies on static heuristic weights ($60\%$ mistakes, $30\%$ importance, $10\%$ staleness) rather than learning from outcomes.
*   **Remediation Path:** Track actual hiring outcomes and placement drive success rates to train a simple classifier/regression model, optimizing recommendation weights based on placement outcomes.

### TD-009: Snapshot Archival Strategy
*   **Concession:** Snapshots are kept indefinitely in the database to support the timeline progress chart for the pilot.
*   **Remediation Path:** Implement an archival policy where snapshots older than 2 years are aggregated into yearly averages and purged from the main database.

### TD-010: Recommendation Score Calibration
*   **Concession:** Recommendation scores rely on static settings values for priority thresholds (P1=5.0, P2=2.0).
*   **Remediation Path:** Refactor the thresholds to be dynamic based on the active cohort's average PRI and concept mastery standard deviations.

### TD-011: Dashboard Aggregate Materialization
*   **Concession:** Company drive eligibility (students with PRI >= 60) and missing concepts are computed live by scanning StudentProfile and SemanticEvaluation records.
*   **Remediation Path:** Pre-calculate these aggregations during snapshot generation tasks and persist them directly in the CohortAnalyticsSnapshot table.

### TD-012: Async Job Duration Instrumentation
*   **Concession:** Celery task durations are computed using `started_at` and `completed_at` timestamps on database-backed `AsyncJob` objects, creating DB write overhead.
*   **Remediation Path:** Integrate OpenTelemetry or standard APM tools (e.g. Sentry, Datadog) to track and report task durations directly to an observability dashboard without DB persistence.

