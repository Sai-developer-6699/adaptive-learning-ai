# TASK-007: Data Model

This document outlines the PostgreSQL schemas for the NeuroTutor MVP. All tenant-facing tables include a `college_id` foreign key to ensure strict multi-tenancy.

---

## 1. Database Schema Definitions

### PlacementCell (College Admin)
```sql
CREATE TABLE tutor_placementcell (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    domain VARCHAR(100) UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE
);
```

### Student
```sql
CREATE TABLE tutor_student (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL, -- Django Auth User FK
    college_id INTEGER REFERENCES tutor_placementcell(id) ON DELETE CASCADE,
    roll_number VARCHAR(50) NOT NULL,
    cohort_year INTEGER NOT NULL,
    branch VARCHAR(100) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_student_college ON tutor_student(college_id);
```

### CompanyPack
```sql
CREATE TABLE tutor_companypack (
    id SERIAL PRIMARY KEY,
    college_id INTEGER REFERENCES tutor_placementcell(id) ON DELETE CASCADE,
    company_name VARCHAR(100) NOT NULL,
    description TEXT,
    refresh_date DATE NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE
);
CREATE UNIQUE INDEX idx_company_version ON tutor_companypack(college_id, company_name, version);
```

### Question
```sql
CREATE TABLE tutor_question (
    id SERIAL PRIMARY KEY,
    company_pack_id INTEGER REFERENCES tutor_companypack(id) ON DELETE CASCADE,
    question_text TEXT NOT NULL,
    expected_keywords VARCHAR(255)[] NOT NULL, -- Array of expected terms
    rubric_guidelines TEXT NOT NULL,
    difficulty VARCHAR(20) CHECK (difficulty IN ('easy', 'medium', 'hard')),
    bloom_level VARCHAR(20) CHECK (bloom_level IN ('remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'))
);
CREATE INDEX idx_question_pack ON tutor_question(company_pack_id);
```

### InterviewSession (State Machine Store)
```sql
CREATE TABLE tutor_interviewsession (
    id SERIAL PRIMARY KEY,
    student_id INTEGER REFERENCES tutor_student(id) ON DELETE CASCADE,
    college_id INTEGER REFERENCES tutor_placementcell(id) ON DELETE CASCADE,
    company_pack_id INTEGER REFERENCES tutor_companypack(id),
    interview_type VARCHAR(20) CHECK (interview_type IN ('technical', 'hr', 'company_specific')),
    current_state VARCHAR(50) NOT NULL DEFAULT 'Session Created',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    duration_seconds INTEGER DEFAULT 0,
    status VARCHAR(20) DEFAULT 'ongoing' CHECK (status IN ('ongoing', 'completed', 'abandoned'))
);
CREATE INDEX idx_session_student ON tutor_interviewsession(student_id);
CREATE INDEX idx_session_college ON tutor_interviewsession(college_id);
```

### Answer
```sql
CREATE TABLE tutor_answer (
    id SERIAL PRIMARY KEY,
    session_id INTEGER REFERENCES tutor_interviewsession(id) ON DELETE CASCADE,
    question_id INTEGER REFERENCES tutor_question(id),
    transcript_text TEXT NOT NULL,
    audio_duration_seconds DECIMAL(5,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

### SemanticEvaluation
```sql
CREATE TABLE tutor_semanticevaluation (
    id SERIAL PRIMARY KEY,
    answer_id INTEGER REFERENCES tutor_answer(id) ON DELETE CASCADE,
    score DECIMAL(4,2) NOT NULL, -- e.g., 8.50 out of 10.00
    evidence_quotes TEXT[] NOT NULL,
    matching_concepts VARCHAR(100)[] NOT NULL,
    missing_concepts VARCHAR(100)[] NOT NULL,
    strengths TEXT NOT NULL,
    weaknesses TEXT NOT NULL,
    confidence DECIMAL(3,2) NOT NULL, -- Scale: 0.00 to 1.00
    feedback TEXT NOT NULL,
    evaluator_model VARCHAR(50) NOT NULL -- 'groq-llama-3.3' or 'local-qwen'
);
```

### VoiceEvaluation
```sql
CREATE TABLE tutor_voiceevaluation (
    id SERIAL PRIMARY KEY,
    answer_id INTEGER REFERENCES tutor_answer(id) ON DELETE CASCADE,
    pace_wpm INTEGER NOT NULL,
    filler_words_count INTEGER NOT NULL,
    filler_words_detected VARCHAR(50)[] NOT NULL,
    pause_duration_seconds DECIMAL(4,2) NOT NULL,
    clarity_score DECIMAL(3,2) NOT NULL,
    confidence_score DECIMAL(3,2) NOT NULL
);
```

### LongTermStudentProfile (Student Memory)
```sql
CREATE TABLE tutor_studentprofile (
    id SERIAL PRIMARY KEY,
    student_id INTEGER REFERENCES tutor_student(id) ON DELETE CASCADE,
    college_id INTEGER REFERENCES tutor_placementcell(id) ON DELETE CASCADE,
    weak_concepts VARCHAR(100)[] NOT NULL DEFAULT '{}',
    strong_concepts VARCHAR(100)[] NOT NULL DEFAULT '{}',
    improvement_trend DECIMAL(4,2) DEFAULT 0.00,
    readiness_index DECIMAL(4,2) DEFAULT 0.00, -- Aggregate Placement Readiness Index
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_profile_student ON tutor_studentprofile(student_id);
```

### SurveyRecord
```sql
CREATE TABLE tutor_surveyrecord (
    id SERIAL PRIMARY KEY,
    session_id INTEGER REFERENCES tutor_interviewsession(id) ON DELETE CASCADE,
    student_id INTEGER REFERENCES tutor_student(id) ON DELETE CASCADE,
    score_trust_rating INTEGER CHECK (score_trust_rating BETWEEN 1 AND 5),
    feedback_text TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

### AuditLog
```sql
CREATE TABLE tutor_auditlog (
    id SERIAL PRIMARY KEY,
    college_id INTEGER REFERENCES tutor_placementcell(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    action_type VARCHAR(100) NOT NULL,
    target_object VARCHAR(100) NOT NULL,
    details TEXT,
    ip_address INET,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_audit_college ON tutor_auditlog(college_id);
```

---

## 2. Constraints & Data Retention Guidelines

1. **What NOT to store (Strictly Forbidden):**
   - **No Audio Files:** Raw audio blobs must be received by the API in-memory, parsed into transient files on `/tmp/` (ramdisk) for STT conversion, and immediately shredded. Never store `.wav` or `.mp3` paths in PostgreSQL.
   - **No Video Data:** Reject any video input.
   - **No General Credentials:** Store only Django auth tokens.

2. **Scaling Considerations:**
   - Multi-tenancy is enforced at the database level by indexing the `college_id` column. All API queries from dashboard or student actions MUST filter using:
     `WHERE college_id = <authenticated_user_college_id>`.

3. **Data Retention Rules:**
   - Transcripts and evaluation data are preserved for 1 year.
   - Audit logs are kept for 90 days.
   - In-memory VAD audio fragments are deleted immediately after transcription completes.
