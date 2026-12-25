<div align="center">

# 🧠 NeuroTutor

### AI-Powered Placement Readiness, Adaptive Learning & 3D Mock Interview Platform

*Semantic grading with `openai/gpt-oss-120b` · Bloom's Taxonomy mastery · SM-2 spaced repetition · Real-time 3D AI Interviewer (`Groq Orpheus` + `faster-whisper`) · Faculty-moderated Alumni Mentorship*

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![Django](https://img.shields.io/badge/Django-5.x%20%7C%20DRF%20%2B%20Daphne-092E20?style=flat-square&logo=django&logoColor=white)](https://www.djangoproject.com/)
[![React](https://img.shields.io/badge/React-19%20%2B%20Three.js-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Groq LLM](https://img.shields.io/badge/LLM-Groq%20%7C%20openai%2Fgpt--oss--120b-F55036?style=flat-square)](https://console.groq.com/)
[![Groq TTS](https://img.shields.io/badge/Voice-Groq%20Orpheus%20TTS%20(Daniel)-C9F61C?style=flat-square&logoColor=black)](https://console.groq.com/docs/text-to-speech)
[![Database](https://img.shields.io/badge/DB-PostgreSQL%20%2F%20ChromaDB-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](./LICENSE)

</div>

---

## What is NeuroTutor?

NeuroTutor is a full-stack placement-preparation and adaptive engineering mastery platform built with a **Neo-Brutalist Arcade** interface. It guides students through a structured **3-Stage Placement Quest**:

1. **Learn (`Learning Room`)** — Adaptive technical & conceptual drills graded semantically by **`openai/gpt-oss-120b`**, backed by Bloom's Taxonomy mastery tracking, SM-2 spaced repetition, hybrid RAG (`ChromaDB` + `BM25`) `.md` study notes, and gamified XP/streaks.
2. **Simulate (`AI Interview Studio`)** — Live mock interviews with **Daniel**, a lip-synced 3D GLB interviewer speaking via **Groq Orpheus TTS** (`canopylabs/orpheus-v1-english`, voice `daniel`), local **`faster-whisper` (`small.en`)** transcription, real-time pace/clarity scoring, interactive prompt scratchpad, and company-specific packs (`Amazon`, `Google`, `Microsoft`, `General`).
3. **Connect (`Alumni Hub` & Faculty Portals)** — Faculty-moderated student-to-alumni mentorship with direct resume validation, real-time chat, a **Teacher Portal** for RAG course curation and pack authoring, and an **Admin Console** for cohort analytics and invite-token onboarding.

> Built for the **AI Championship Cup** — running end-to-end across Django ASGI (Daphne), React 19 + Three.js, PostgreSQL, ChromaDB, and Groq inference/voice APIs.

---

## 📸 Visual Showcase

### 1. Landing Page & Interactive Learning Curve
![NeuroTutor Landing Page](./docs/landing_page.png)

### 2. Neo-Brutalist Sign-In & Quest Progress Card
![NeuroTutor Login Page](./docs/login_page.png)

### 3. Student Placement Hub, Daily Streak & Weekly Leaderboard
![NeuroTutor Hub Dashboard](./docs/hub_dashboard.png)

### 4. Adaptive Learning Room (Bloom's Level, Categories & Study Notes)
![NeuroTutor Learning Room](./docs/learning_room.png)

### 5. AI Interview Lobby (Live Company Packs & Past Session Reports)
![NeuroTutor AI Interview Lobby](./docs/interview_lobby.png)

### 6. 3D AI Interview Studio (Daniel GLB Avatar, Candidate PiP, Scratchpad & Live Transcript)
![NeuroTutor AI Interview Studio](./docs/interview_studio.png)

### 7. Alumni Hub (Faculty-Approved Mentorship & Resume Validation)
![NeuroTutor Alumni Hub](./docs/alumni_hub.png)

---

## ✨ Key Capabilities

| Pillar | Highlights |
|---|---|
| **Semantic Grading & Multi-Agent Loop** | Evaluates conceptual accuracy using **Groq `openai/gpt-oss-120b`**, generates Socratic hints without spoiling answers, recommends difficulty adjustments, and digests session memory. |
| **Bloom's Mastery & SM-2 Spaced Repetition** | Tracks mastery across all 6 Bloom tiers (`Remember` → `Create`) and schedules due reviews via SuperMemo-2 (`quality` 0–5 ratings). |
| **Hybrid RAG Course Knowledge Base** | Combines `ChromaDB` dense embeddings (`sentence-transformers`) + BM25 keyword retrieval over curated `.md` guides (`Database Systems`, `Operating Systems`, `System Design`, `Cloud`). |
| **3D Lip-Synced AI Interviewer (Daniel)** | Real-time React Three Fiber studio canvas with procedural `Lightformer` lighting, Azure/Orpheus viseme lip-sync (`interviewer_lipsync.js`), conversational motions, webcam Candidate PiP, and zero-stall WebAudio `AudioBuffer` caching. |
| **Speech & Rubric Pipeline** | Synthesizes Daniel's questions via **Groq Orpheus TTS** (`GROQ_API_KEY_2`, WAV header-normalized & cached per question+voice), transcribes candidate audio with `faster-whisper` (`small.en`), scores pace (`WPM`), clarity, filler words, and semantic depth, and links weak concepts directly to `/learn?concept=...`. |
| **Role-Based Portals & Moderation** | Dedicated experiences for **Students** (`/dashboard`, `/learn`, `/interview`, `/alumni`), **Alumni Mentors** (`/mentor`), **Faculty/Teachers** (`/teacher` — connection approvals, `.md` RAG upload, question bank & company pack tagging), and **Admins** (`/admin-console` — cohort readiness & invite tokens). |

---

## 🏗️ Project Architecture

```text
AI_Championship_Cup/
│
├── docs/                                  ← Architecture specs & live UI screenshots
│
├── neurotutor/                            ← Django 5 + DRF + Daphne ASGI backend
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example
│   ├── data/course_materials/             ← Curated Markdown notes (DB, OS, Cloud, System Design)
│   ├── neurotutor/
│   │   ├── settings.py / urls.py / asgi.py / celery.py
│   └── tutor/
│       ├── models.py                      ← User, Student, TutorQuestion, CompanyPack, TutorInterviewSession,
│       │                                    Answer, SemanticEvaluation, VoiceEvaluation, AlumniMentor,
│       │                                    AlumniConnection, AlumniMessage, AccountInviteToken, ...
│       ├── views.py                       ← Learning, mastery, gamification & v1 AI interview APIs
│       ├── alumni_views.py                ← Alumni directory, resume visibility, moderated requests & chat
│       ├── teacher_views.py               ← Teacher RAG uploader, pack builder, approvals & admin endpoints
│       ├── tasks.py                       ← Celery tasks + inline background thread evaluation fallback
│       ├── consumers.py / routing.py      ← Real-time WebSocket speech consumer
│       ├── ai_service.py                  ← Groq `openai/gpt-oss-120b` evaluation/hint/explanation client
│       ├── agents/                        ← Orchestrator, evaluation, hint, difficulty, concept mapper agents
│       └── services/
│           ├── tts_service.py             ← Groq Orpheus TTS (`daniel`) + WAV normalization + ElevenLabs/Piper fallbacks
│           ├── stt_service.py             ← faster-whisper (`small.en`) transcription & WPM/filler metrics
│           ├── rag_service.py             ← ChromaDB + BM25 hybrid retrieval
│           ├── mastery_service.py         ← Bloom's level tracking & adaptive question selection
│           ├── evaluation_service.py      ← Semantic rubric scoring & missing concept detection
│           ├── memory_service.py          ← Interview session summarization & recommendations
│           └── spaced_repetition_service.py ← SM-2 scheduling
│
└── neurotutor-ui/                         ← React 19 + Vite 6 + Tailwind CSS + Three.js frontend
    ├── index.html
    ├── tailwind.config.js / vite.config.js
    ├── public/models/                     ← Place `interview_lipsync_complete.glb` here locally (gitignored)
    ├── avatar/                            ← Blender facial rig scripts, morph docs & viseme mapping
    └── src/
        ├── App.jsx                        ← Role-aware routes (`/`, `/dashboard`, `/learn`, `/interview`, `/alumni`, `/mentor`, `/teacher`, `/admin-console`)
        ├── context/AuthContext.jsx        ← JWT state & refresh handling
        ├── services/api.js                ← Axios client for core, learning, alumni, teacher & admin APIs
        ├── components/                    ← `ArcadeNavbar`, `MinimalQuiz`, `LearningCurveQuestCard`, `MonogramAvatar`, charts
        ├── pages/
        │   ├── Landing.jsx / Register.jsx / HubDashboard.jsx / MinimalDashboard.jsx / ReviewMode.jsx
        │   ├── auth/Login.jsx / SetupAccount.jsx
        │   ├── teacher/TeacherPortal.jsx
        │   └── admin/AdminConsole.jsx
        ├── alumni/pages/                  ← `AlumniConnect.jsx` (Student) & `AlumniPortal.jsx` (Mentor)
        └── interview/
            ├── pages/InterviewLobby.jsx / InterviewRoom.jsx
            ├── stores/interviewStore.js   ← Live session, queued questions, transcript & signal state
            ├── services/interviewAPI.js
            ├── hooks/                     ← `useAudio.js` (AudioBuffer cache), `useInterviewFlow.js`, `useMicrophone.js`, `useInterviewSocket.js`
            └── components/
                ├── Avatar/                ← `DigitalHumanCanvas.jsx`, `interviewer_lipsync.js`
                ├── Interview/             ← `CurrentQuestion.jsx`, `InterviewControls.jsx`, `LiveTranscriptPanel.jsx`, `QuestionHistory.jsx`, `InterviewReport.jsx`
                ├── Layout/InterviewShell.jsx
                └── Voice/VoiceVisualizer.jsx
```

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Backend & ASGI** | Django 5, Django REST Framework, Daphne, Channels | REST APIs, JWT auth, WebSockets, background thread/Celery evaluation |
| **LLM Inference** | Groq API (`openai/gpt-oss-120b`) | Semantic answer evaluation, hints, follow-up probes, interview rubric scoring |
| **Voice TTS & STT** | Groq Orpheus (`canopylabs/orpheus-v1-english` · `daniel`) + `faster-whisper` (`small.en`) | Expressive neural interviewer audio + local speech-to-text & pace analysis |
| **3D Avatar Studio** | Three.js, `@react-three/fiber`, `@react-three/drei` | Real-time GLB facial rig, procedural studio lighting, viseme lip-sync |
| **Vector DB & Search** | ChromaDB + `sentence-transformers` + `rank-bm25` | Hybrid semantic + keyword retrieval across `.md` study materials |
| **Database** | PostgreSQL (`psycopg2-binary`) / SQLite fallback | Persistent mastery, interviews, evaluations, alumni chat, invites |
| **Frontend** | React 19, Vite 6, Zustand, Framer Motion, Tailwind CSS, Lucide | Neo-Brutalist Arcade workspace across Student, Alumni, Teacher & Admin roles |

---

## 🔌 API Overview

### Auth & Invites
- `POST /api/auth/register/` · `POST /api/auth/login/` · `POST /api/auth/logout/` · `GET /api/auth/profile/`
- `POST /api/auth/token/refresh/` · `GET /api/auth/invite/<token>/` · `POST /api/auth/invite/accept/`

### Learning Room, Mastery & RAG
- `GET /api/mastery/summary/` · `GET /api/mastery/next-question/` · `GET /api/mastery/recommended/`
- `GET /api/question/random/` · `GET /api/question/id/<id>/` · `POST /api/submit-answer/`
- `GET /api/question/hint/` · `GET /api/question/explanation/` · `POST /api/question/skip/`
- `GET /api/review/queue/` · `GET /api/review/stats/` · `POST /api/question/mark-review/` · `POST /api/question/rate-review/`
- `GET /api/course/catalog/` · `GET /api/course/material/` · `GET /api/concept/map/`
- `GET /api/gamification/me/` · `GET /api/gamification/heatmap/` · `GET /api/gamification/leaderboard/`

### AI Interview v1 Pipeline
- `GET /api/v1/interview/packs/` — Deduplicated active company packs (`question_count`, `estimated_minutes`, `categories`)
- `GET /api/v1/interview/history/` — Past mock interview sessions and readiness scores
- `POST /api/v1/interview/session/create/` — Start session and return queued questions
- `GET /api/v1/interview/session/<id>/next-question/` — Next prompt, metadata, and cached Orpheus `.wav`
- `POST /api/v1/interview/session/<id>/submit-audio/` · `POST /api/v1/interview/session/<id>/submit-text/` — Async evaluation task (`202`)
- `GET /api/v1/tasks/<task_id>/` — Poll evaluation status, acknowledgment & follow-up prompt
- `GET /api/v1/interview/session/<id>/question/<qid>/evaluation/` — Semantic score, voice clarity, `pace_wpm`, `filler_words_count`, and transcript
- `POST /api/v1/interview/session/<id>/complete/` · `GET /api/v1/interview/session/<id>/report/` — Final readiness report

### Alumni Hub, Teacher Portal & Admin Console
- **Student:** `/api/alumni/directory/`, `/api/alumni/resume/`, `/api/alumni/connect/`, `/api/alumni/disconnect/`, `/api/alumni/connections/<id>/messages/`
- **Alumni Mentor:** `/api/mentor/dashboard/`, `/api/mentor/connections/<id>/resume/`, `/api/mentor/connections/<id>/validation/`, `/api/mentor/submissions/`
- **Teacher / Faculty:** `/api/teacher/overview/`, `/api/teacher/requests/<id>/approve|reject/`, `/api/teacher/connections/`, `/api/teacher/knowledge/topics/`, `/api/teacher/questions/`, `/api/teacher/packs/`, `/api/teacher/alumni/`
- **Admin:** `/api/admin/teachers/`, `/api/dashboard/admin/`

---

## 🚀 Local Setup

### Prerequisites
- Python **3.10+**
- Node.js **18+** / npm **9+**
- PostgreSQL (recommended) or SQLite fallback
- [Groq API key(s)](https://console.groq.com/) (accept Groq Orpheus terms if using `canopylabs/orpheus-v1-english`)

### 1 — Backend

```bash
cd neurotutor

python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # Linux / macOS

pip install -r requirements.txt
cp .env.example .env
```

Update `neurotutor/.env`:
```env
SECRET_KEY=<your-django-secret-key>
DEBUG=True
GROQ_API_KEY=gsk_...
GROQ_API_KEY_2=gsk_...       # Optional dedicated key for Orpheus TTS voice synthesis
GROQ_MODEL=openai/gpt-oss-120b
GROQ_TTS_MODEL=canopylabs/orpheus-v1-english
GROQ_TTS_VOICE=daniel
```

Run migrations, seed content, and start the ASGI server:
```bash
python manage.py migrate
python manage.py populate_questions
python manage.py runserver --noreload
```
Backend available at **`http://127.0.0.1:8000`**.

### 2 — Frontend

> Note: Large `.glb` 3D avatar binaries are gitignored; ensure `neurotutor-ui/public/models/interview_lipsync_complete.glb` is present locally if running the 3D rig (falls back gracefully to `ai_recruiter_avatar.png` otherwise).

```bash
cd neurotutor-ui
npm install
npm run dev
```
Frontend available at **`http://localhost:5173`**.

---

## 🧪 Verification & Tests

```bash
# Backend Django & test suites
cd neurotutor
pytest

# Frontend lint & production bundle
cd ../neurotutor-ui
npx eslint src/interview/
npm run build
```

---

## 📄 License

MIT — see [LICENSE](./LICENSE).

---

<div align="center">

Built with ⚡ for the **AI Championship Cup**

*Django ASGI · React 19 · Three.js · Groq `gpt-oss-120b` & Orpheus TTS · ChromaDB*

</div>
