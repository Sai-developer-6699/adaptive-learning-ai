# TASK-011: Dashboard

This document details the layout, data structure, APIs, and caching strategy for the Placement Cell Dashboard.

---

## 1. Dashboard Views & Information Architecture

The dashboard is structured to help placement officers perform their weekly work in under 5 minutes.

### A. Landing View (The Action Board)
- **Top Metric Cards:**
  - Active Students this week.
  - Average Cohort Readiness Index (PRI).
  - Interview Completion Rate.
- **Critical Action Lists:**
  - **Ready for Placements:** List of top 10 students with PRI $\ge$ 80% ready for upcoming drives.
  - **Needs Attention:** List of students with PRI $<$ 50% or completion rates $<$ 40%.
  - **Weakest Concept Clusters:** Top 3 subject categories (e.g., "Dynamic Programming", "SQL Joins") where the cohort has the lowest average score.

### B. Deep Drill-Down View (Student Profile Card)
- Individual student readiness charts mapping technical depth, confidence, and consistency over time.
- Verifiable semantic feedback summaries containing student transcripts and LLM matching justifications.

---

## 2. API Reference & Data Contracts

### GET `/api/dashboard/summary/`
- **Auth:** Admin / Placement Officer only (JWT verified).
- **Tenant Isolation:** Enforced via `request.user.student.college_id`.
- **Response Payload:**
```json
{
  "cohort_size": 250,
  "average_pri": 68.5,
  "completion_rate": 78.4,
  "weak_concepts": [
    {"concept": "Pointers", "average_score": 4.2},
    {"concept": "System Design", "average_score": 4.8}
  ],
  "upcoming_drives": [
    {"company": "TCS", "eligible_students_count": 45}
  ]
}
```

---

## 3. Caching Strategy
- **Why it matters:** Aggregating student profiles across 300 students can slow down SQL database execution.
- **Mechanism:** Cache the dashboard API response in Redis with a TTL of 1 hour.
- **Cache Invalidation:** Invalidate the cached dashboard metrics when a student completes a mock interview or when a new company pack is uploaded.
