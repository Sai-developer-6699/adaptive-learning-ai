# API Specification (v1)

This document contains the finalized, locked API specifications for the NeuroTutor MVP. All endpoints are versioned with the `/api/v1/` prefix.

---

## 1. Role Matrix & Access Control

| Endpoint | HTTP Method | Student | Instructor | Placement Officer | Super Admin |
| --- | --- | :---: | :---: | :---: | :---: |
| `/api/v1/auth/login/` | `POST` | ✅ | ✅ | ✅ | ✅ |
| `/api/v1/interview/session/create/` | `POST` | ✅ | ❌ | ❌ | ✅ |
| `/api/v1/interview/session/{id}/submit-audio/` | `POST` | ✅ | ❌ | ❌ | ✅ |
| `/api/v1/interview/session/{id}/status/` | `GET` | ✅ | ❌ | ❌ | ✅ |
| `/api/v1/interview/session/{id}/next-question/` | `GET` | ✅ | ❌ | ❌ | ✅ |
| `/api/v1/interview/session/{id}/question/{qid}/evaluation/` | `GET` | ✅ | ❌ | ❌ | ✅ |
| `/api/v1/interview/session/{id}/report/` | `GET` | ✅ | ❌ | ❌ | ✅ |
| `/api/v1/admin/company-packs/upload/` | `POST` | ❌ | ❌ | ✅ | ✅ |
| `/api/v1/company-packs/` | `GET`, `POST` | ❌ | ❌ | ✅ | ✅ |
| `/api/v1/company-packs/{id}/` | `PUT`, `DELETE` | ❌ | ❌ | ✅ | ✅ |
| `/api/v1/tasks/{task_id}/` | `GET` | ✅ | ❌ | ✅ | ✅ |
| `/api/v1/dashboard/student/{id}/` | `GET` | ✅ | ✅ | ✅ | ✅ |
| `/api/v1/dashboard/cohort-readiness/` | `GET` | ❌ | ✅ | ✅ | ✅ |

---

## 2. Global Standards

### Error Format
All errors return HTTP status codes matching the scenario, and a standardized JSON body structure:
```json
{
  "success": false,
  "error": {
    "code": "INVALID_SESSION",
    "message": "Interview session not found."
  }
}
```

### Pagination Standard
All list responses (e.g., dashboard lists, company packs) use the standard Django REST Framework pagination format:
```json
{
  "count": 250,
  "next": "http://localhost:8000/api/v1/dashboard/students/?page=2",
  "previous": null,
  "results": [...]
}
```

---

## 3. Authentication

### POST `/api/v1/auth/login/`
- **Access:** Public
- **Request:**
```json
{
  "username": "student_roll_number",
  "password": "user_secure_password"
}
```
- **Response (200 OK):**
```json
{
  "access": "jwt_access_token_here",
  "refresh": "jwt_refresh_token_here",
  "user": {
    "id": 8,
    "username": "student_roll_number",
    "role": "student",
    "college_id": 2
  }
}
```

---

## 4. Interview Lifecycle

### POST `/api/v1/interview/session/create/`
- **Access:** Student Only
- **Request:**
```json
{
  "company_pack_id": 5,
  "interview_type": "technical"
}
```
- **Response (201 Created):**
```json
{
  "session_id": 42,
  "current_state": "Session Created",
  "status": "ongoing",
  "created_at": "2026-06-13T12:00:00Z"
}
```

### GET `/api/v1/interview/session/{id}/status/`
- **Access:** Student Only (Tenant Isolated)
- **Response (200 OK):**
```json
{
  "session_id": 42,
  "state": "Listening",
  "question_number": 4,
  "total_questions": 5,
  "current_question_id": 105,
  "remaining_time": 78
}
```

### GET `/api/v1/interview/session/{id}/next-question/`
- **Access:** Student Only (Tenant Isolated)
- **Response (200 OK):**
```json
{
  "question_id": 105,
  "question_text": "Describe the difference between clustered and non-clustered indexes in SQL.",
  "audio_url": "/media/questions/q105.wav"
}
```

### POST `/api/v1/interview/session/{id}/submit-audio/`
- **Access:** Student Only (Tenant Isolated)
- **Request (Multipart Form-Data):**
  - `audio_file`: binary WAV file payload
  - `question_id`: 105
  - `duration_seconds`: 45.2
- **Response (202 Accepted):**
```json
{
  "task_id": "job_uuid_789",
  "status": "processing"
}
```

### GET `/api/v1/tasks/{task_id}/` (Async Job Status)
- **Access:** Student / Placement Officer
- **Response (200 OK - Processing):**
```json
{
  "task_id": "job_uuid_789",
  "status": "processing",
  "progress": 50,
  "result_url": null
}
```
- **Response (200 OK - Completed):**
```json
{
  "task_id": "job_uuid_789",
  "status": "completed",
  "progress": 100,
  "result_url": "/api/v1/interview/session/42/report/"
}
```

### GET `/api/v1/interview/session/{id}/report/`
- **Access:** Student Only (Tenant Isolated)
- **Response (200 OK):**
```json
{
  "semantic_score": 78,
  "voice_score": 72,
  "readiness_score": 75,
  "mentioned_concepts": ["REST", "HTTP"],
  "missing_concepts": ["Statelessness"],
  "strengths": ["Clear explanation of client-server separation."],
  "weaknesses": ["Missed discussing why statelessness matters for scalability."],
  "confidence": 0.89,
  "recommended_topics": ["Stateful vs Stateless Architectures", "Web Caching"]
}
```

### GET `/api/v1/interview/session/{id}/question/{qid}/evaluation/`
- **Access:** Student Only (Tenant Isolated)
- **Response (200 OK):**
```json
{
  "semantic_score": 82,
  "voice_score": 75,
  "strengths": ["Accurately described physical ordering for clustered indexes."],
  "weaknesses": ["Omitted non-clustered pointer mapping structure."],
  "missing_concepts": ["non-clustered index lookup"]
}
```

---

## 5. Company Pack Management

### POST `/api/v1/admin/company-packs/upload/`
- **Access:** Placement Officer / Admin
- **Request (Multipart Form-Data):**
  - `file`: CSV file (following CSV format specification)
  - `company_name`: "TCS"
  - `role`: "Backend Engineer"
- **Response (200 OK):**
```json
{
  "status": "success",
  "questions_imported": 48,
  "concepts_imported": 173,
  "warnings": []
}
```

### GET `/api/v1/company-packs/`
- **Access:** Placement Officer / Admin
- **Response (200 OK - Paginated):**
```json
{
  "count": 1,
  "next": null,
  "previous": null,
  "results": [
    {
      "id": 5,
      "company_name": "TCS",
      "role": "Backend Engineer",
      "description": "Standard placement test for TCS",
      "is_active": true
    }
  ]
}
```

### DELETE `/api/v1/company-packs/{id}/`
- **Access:** Placement Officer / Admin
- **Response (204 No Content):** Null response.

---

## 6. Dashboards

### GET `/api/v1/dashboard/student/{id}/`
- **Access:** Student / Placement Officer / Admin
- **Response (200 OK):**
```json
{
  "student_id": 8,
  "roll_number": "CS2026-08",
  "readiness_score": 75,
  "improvement_trend": 0.12,
  "interviews_completed": 5,
  "weak_concepts": ["B-Trees", "Indexing"],
  "strong_concepts": ["SQL Basics", "Normalization"]
}
```

### GET `/api/v1/dashboard/cohort-readiness/`
- **Access:** Instructor / Placement Officer / Admin
- **Response (200 OK - Paginated):**
```json
{
  "count": 150,
  "next": null,
  "previous": null,
  "results": [
    {
      "student_id": 8,
      "student_name": "Rohan Gupta",
      "readiness_score": 75,
      "interviews_completed": 5,
      "last_active": "2026-06-13T12:00:00Z"
    }
  ]
}
```
