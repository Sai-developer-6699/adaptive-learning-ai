# 📋 Program Manifest & Engineering Roadmap

This document serves as the master program manifest and sprint-by-sprint engineering roadmap for the 8-12 week NeuroTutor MVP launch.

---

## 1. EPIC Progress Tracker

- **[x] EPIC 1: Discovery & Strategy (Sprints 1-2)**
  - [x] [`TASK-001`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-01/TASK-001-Risk-Register.md) Risk Register
  - [x] [`TASK-002`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-01/TASK-002-Validation-Strategy.md) Validation Strategy
  - [x] [`TASK-003`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-01/TASK-003-MVP-Scope.md) MVP Scope
  - [x] [`TASK-004`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-01/TASK-004-Feature-Prioritization.md) Feature Prioritization
- **[ ] EPIC 2: Core Architecture & Engines (Sprints 3-4)**
  - [x] [`TASK-005`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-02/TASK-005-Architecture.md) Architecture
  - [x] [`TASK-006`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-02/TASK-006-State-Machine.md) State Machine
  - [x] [`TASK-007`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-02/TASK-007-Data-Model.md) Data Model
  - [x] [`TASK-008`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-02/TASK-008-Voice-Pipeline.md) Voice Pipeline
  - [ ] [`TASK-009`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-02/TASK-009-Evaluation-Engine.md) Evaluation Engine
  - [ ] [`TASK-010`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-02/TASK-010-Student-Memory.md) Student Memory
- **[ ] EPIC 3: Dashboard, Security, & Release (Sprints 5-6)**
  - [ ] [`TASK-011`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-03/TASK-011-Dashboard.md) Dashboard
  - [ ] [`TASK-012`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-03/TASK-012-Deployment.md) Deployment
  - [ ] [`TASK-013`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-03/TASK-013-Security.md) Security
  - [ ] [`TASK-014`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-03/TASK-014-Observability.md) Observability
  - [ ] [`TASK-015`](file:///d:/CodingProjects/Competition/AI_Championship_Cup/tasks/EPIC-03/TASK-015-Testing.md) Testing

---

## 2. Sprint-by-Sprint Roadmap (10-Week Schedule)

### Sprint 1: Alignment & Strategy (Weeks 1-2)
- **Objective:** Finalize product boundaries, risk strategies, and validation criteria.
- **Deliverables:** Approved Risk Register, Scope limits, and validated Pilot criteria.
- **Dependencies:** None.
- **Risks:** Scope creep.
- **Acceptance Criteria:** Constitution files locked under docs.
- **Owner:** Founder / Product Owner.
- **Review Requirement:** Must review Scope limits before writing code.

### Sprint 2: Core Data Layout & Schema Sync (Weeks 3-4)
- **Objective:** Establish PostgreSQL schemas, multi-tenant middleware, and migration scripts.
- **Deliverables:** Complete migrations for `Student`, `PlacementCell`, `InterviewSession`, `Answer`, and `Evaluation` tables.
- **Dependencies:** Sprint 1 deliverables.
- **Risks:** Cross-tenant leaks during schema draft.
- **Acceptance Criteria:** Django models verify isolation tests successfully.
- **Owner:** Backend Engineer.
- **Review Requirement:** Code review of security middleware.

### Sprint 3: Live Voice Pipeline & STT/TTS (Weeks 5-6)
- **Objective:** Integrate local `NVIDIA Parakeet` and `Piper` pipelines on the GPU worker.
- **Deliverables:** Audio capture client, async transcription task queue, and speech synthesis stream handler.
- **Dependencies:** Sprint 2.
- **Risks:** Processing latency exceeding 2.0s.
- **Acceptance Criteria:** Perceived audio roundtrip latency is $\le 2.0$ seconds on development machines.
- **Owner:** AI Engineer / Frontend Engineer.
- **Review Requirement:** Latency benchmark dashboard review.

### Sprint 4: Explainable Semantic Grader (Weeks 7-8)
- **Objective:** Develop the rubric evidence extraction layer using Groq.
- **Deliverables:** Prompt template schemas, token usage limit configs, and local Ollama fallback logic.
- **Dependencies:** Sprint 3.
- **Risks:** Groq API timeouts.
- **Acceptance Criteria:** 100% of test grading payloads parse correct JSON evidence quotes.
- **Owner:** AI Engineer.
- **Review Requirement:** Evaluation accuracy checks with sample rubrics.

### Sprint 5: Placement Dashboard & Security Hardening (Week 9)
- **Objective:** Implement Web UI dashboard views and RBAC auth rules.
- **Deliverables:** Student readiness charts, deficit cluster indicators, and data export endpoints.
- **Dependencies:** Sprint 4.
- **Risks:** Complex UI slowdowns on render.
- **Acceptance Criteria:** Dashboard loads inside 800ms using Redis caching.
- **Owner:** Frontend Engineer / Backend Engineer.
- **Review Requirement:** Dashboard security pen-tests.

### Sprint 6: Pilot Launch & Observability (Week 10)
- **Objective:** Deploy monolithic environment, configure metrics pipelines, and launch pilot.
- **Deliverables:** Docker Compose configuration, Prometheus dashboard setup, and active cohort onboarding.
- **Dependencies:** Sprint 5.
- **Risks:** Server overload at peak hours.
- **Acceptance Criteria:** System maintains 20 concurrent mock interviews with zero data loss.
- **Owner:** Whole Team.
- **Review Requirement:** Final Go/No-Go Decision Gate sign-off.

---

## 3. Project Status
**Readiness Status:** 🟢 **GREEN** (Ready for implementation)

