# TASK-010: Student Memory

This document outlines the design for the Long-Term Memory and Student Profile tracking system for the NeuroTutor MVP.

---

## 1. Memory Architecture Overview

NeuroTutor splits memory into two isolated layers to maintain fast execution and avoid LLM context bloat:

```
[Session Memory] (Transient)
   │   - Tracks the active 3-turn dialog history.
   │   - Kept in Redis cache.
   │   - Deleted immediately when the session ends.
   ▼
[Long-Term Student Profile] (Persistent)
       - Structured database table (tutor_studentprofile).
       - Aggregate statistics: weak/strong concepts, improvement slope.
       - ChromaDB embeddings representing semantic topics of failed questions.
```

---

## 2. Profile Update Rules & Tasks

### Session Completion Event
When a mock interview session is completed, a Celery worker is spawned to digest the session:
1. **Calculate Session Score:** Score the candidate's average semantic accuracy.
2. **Classify Concepts:**
   - Add concepts with question scores $\ge 7.0/10.0$ to `strong_concepts`.
   - Add concepts with question scores $< 5.0/10.0$ to `weak_concepts`.
3. **Generate Summary:** Call Groq to summarize the student's main technical gap in this session in one sentence. Save this to `tutor_studentprofile`.

### ChromaDB Vector Updates
- For every question answered with a score $< 5.0$, store the question ID, concept tag, and student ID inside the local ChromaDB `mistakes` collection.
- During future interview initializations, query this ChromaDB collection to retrieve similar concepts the student struggled with and fetch related prerequisite questions.

### ChromaDB Metadata Schema
Every document indexed in the ChromaDB `mistakes` collection must store the following metadata payload:
```json
{
  "student_id": "string",
  "question_id": "string",
  "concepts": ["string"],
  "weaknesses": ["string"],
  "readiness_score": 0.0
}
```


---

## 3. Summarization, Decay & Retention Policy

- **What is Retained:**
  - Aggregated concept lists (`strong_concepts`, `weak_concepts`).
  - History of session scores (needed to plot the dashboard trend lines).
  - One-sentence summaries of the last 5 sessions.
- **What is Summarized (and then deleted):**
  - Question-level transcripts are summarized into a concise technical profile description after 30 days. The raw transcripts older than 30 days are archived for legal purposes but removed from active database queries.
- **Decay Rules (Concept Strength):**
  - If a concept resides in `weak_concepts` and the user gets a score $\ge 7.0$ in a subsequent session containing that concept, it is immediately migrated to `strong_concepts`.
  - Concepts that are not tested for 30 days decay in weight by 20% on the readiness index, encouraging students to return to practice.
