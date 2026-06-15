# Risk Policy

## 1. Risk Management Framework
This document defines the risk policy for the NeuroTutor project, aligning with constraints of a small team (3 developers) and a tight timeline (8-12 weeks).

## 2. Risk Classification Matrix
- **Critical:** Risks that block the MVP launch or invalidate core metrics.
- **High:** Risks affecting core features (e.g., Evaluation Engine, Voice Pipeline).
- **Medium:** Risks with manual workarounds or non-blocking technical debt.
- **Low:** Minor aesthetic or auxiliary issues.

## 3. Mitigation Strategies
- **Technical Complexity:** Keep architectures simple (Monolith First), avoid forbidden technologies (Kubernetes, microservices).
- **Vendor Dependency:** Ensure fallback routes (e.g., fallback to local/simple grading if Groq/LLM fails).
- **Security & Privacy:** Store only transcripts, never raw audio. Ensure strong JWT rotation.
