# Future Memory & Reasoning Agent Architecture

This document tracks future scope, design patterns, and scaling strategies for the NeuroTutor memory and cognitive layers beyond the MVP. These concepts are frozen for future iterations.

---

## 1. Vector Memory Agent
*   **Purpose:** Allow semantic search and context retrieval over the entirety of a student's interview transcripts and historical mistakes, rather than relying on discrete keyword lists.
*   **Architecture:**
    *   **Embeddings:** Generate 384-dimensional dense vectors using a lightweight local embedding model (e.g., `all-MiniLM-L6-v2`).
    *   **Storage:** Migrate from in-process ChromaDB to a production-grade pgvector extension inside the main PostgreSQL database.
    *   **Retrieval:** Use Cosine Similarity queries to pull the top-3 most similar past mistakes when selecting new questions, injecting past transcripts into the generation context for personalized prompting.

---

## 2. Autonomous Learning Agent
*   **Purpose:** Shift the tutoring system from a static company-pack interview sequence to an autonomous loop that designs dynamic lesson plans on the fly.
*   **Architecture:**
    *   **Loop:** An autonomous agent evaluates the student's derived `concept_mastery` and triggers RAG search over course materials to curate personalized reading assignments, coding exercises, and voice quizzes.
    *   **Self-Correction:** The agent tracks progress rates and dynamically scales the bloom level (e.g., from "Remember" to "Apply") based on mastery velocity.

---

## 3. Knowledge Graph
*   **Purpose:** Map the prerequisite and successor relationships between computer science topics to perform multi-hop diagnostic reasoning (e.g., diagnosing that a student's weakness in "Join Optimization" stems from a deeper misunderstanding of "Index structures").
*   **Architecture:**
    *   **Storage:** Neo4j graph database or PostgreSQL recursive CTEs representing Directed Acyclic Graphs (DAGs) of concepts.
    *   **Inference:** If a student fails a concept node, the graph walker marks all dependent descendant concepts as "stale" or "high risk", adjusting the student's readiness index dynamically based on structural graph dependencies.

---

## 4. Multi-Agent Reflection System
*   **Purpose:** Improve grading trust and reduce LLM hallucination rate through a debate/consensus protocol.
*   **Architecture:**
    *   **Role Division:**
        1.  *Evaluator Agent:* Generates initial score and highlights candidate quotes.
        2.  *Critic Agent:* Attempts to find contradictions or ungrounded claims in the Evaluator's summary.
        3.  *Orchestrator Agent:* Blends scores and produces final output.
    *   **Execution:** Runs asynchronously inside Celery queues, resolving consensus before writing evaluations to the database.

---

## 5. Long-Term Reasoning Chains
*   **Purpose:** Enable the tutor to plan deep, multi-turn conversational hints during interviews (e.g., guiding the student to discover a solution themselves rather than directly explaining it).
*   **Architecture:**
    *   **Inference:** Use tree-of-thought (ToT) reasoning chains or state-space search models to plan the optimal conversational pathway based on student responses.
    *   **State Tracking:** Maintain conversational state maps representing the student's current hypothesis state (e.g., "Naive solution proposed", "Edge case discovered", "Optimizing time complexity").
