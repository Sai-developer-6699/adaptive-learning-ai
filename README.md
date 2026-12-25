<div align="center">

# NeuroTutor

**AI-Powered Placement Readiness, Adaptive Mastery & 3D Mock Interview Platform**

*Understand concepts deeply, practice live with a lip-synced 3D interviewer, and unlock faculty-moderated alumni mentorship.*

<p>
  <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" /></a>
  <a href="https://www.djangoproject.com/"><img src="https://img.shields.io/badge/Django%205-DRF%20%2B%20Daphne-092E20?style=for-the-badge&logo=django&logoColor=white" alt="Django" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React%2019-Three.js%20%2B%20Vite-162BF5?style=for-the-badge&logo=react&logoColor=white" alt="React" /></a>
  <a href="https://console.groq.com/"><img src="https://img.shields.io/badge/Groq-openai%2Fgpt--oss--120b-F55036?style=for-the-badge" alt="Groq LLM" /></a>
  <a href="https://console.groq.com/docs/text-to-speech"><img src="https://img.shields.io/badge/Voice-Orpheus%20TTS%20%2B%20Whisper-C9F61C?style=for-the-badge" alt="Voice Pipeline" /></a>
  <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/Data-PostgreSQL%20%2B%20ChromaDB-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL and ChromaDB" /></a>
</p>

<p>
  <a href="#-the-3-stage-quest">Overview</a> &nbsp;·&nbsp;
  <a href="#-product-walkthrough">Screenshots &amp; Walkthrough</a> &nbsp;·&nbsp;
  <a href="#-how-it-works-under-the-hood">Architecture Flow</a> &nbsp;·&nbsp;
  <a href="#-role-based-portals">Portals</a> &nbsp;·&nbsp;
  <a href="#-quick-start">Quick Start</a> &nbsp;·&nbsp;
  <a href="#-api--project-reference">API Reference</a>
</p>

</div>

---

## 🎯 Why NeuroTutor?

Interview preparation usually breaks into disconnected tools: static flashcards, isolated text editors, and cold alumni outreach. **NeuroTutor** unifies the entire journey inside one cohesive, **Neo-Brutalist Arcade** platform built for the **AI Championship Cup**.

Instead of string-matching answers, NeuroTutor grades *understanding* semantically using **Groq `openai/gpt-oss-120b`**, schedules targeted reviews right before forgetting sets in, runs live mock interviews with **Daniel** (a real-time 3D avatar powered by **Groq Orpheus TTS** and **`faster-whisper`**), and closes the loop with **teacher-approved alumni resume reviews**.

> **TL;DR:** Learn core CS concepts adaptively → Simulate company mock interviews in 3D → Connect with verified alumni for feedback and referrals.

---

## 🧭 The 3-Stage Quest

| Stage | Module | What Happens |
|---|---|---|
| **Stage 01 · Learn** | **Learning Room** | Adaptive conceptual drills across 6 Bloom's Taxonomy levels (`Remember` → `Create`), SM-2 spaced repetition, hybrid RAG (`ChromaDB` + `BM25`) `.md` study guides, Socratic hints, and XP streaks. |
| **Stage 02 · Simulate** | **AI Interview Studio** | Company-tailored technical & behavioral rounds (`Amazon`, `Google`, `Microsoft`, `General`) with a 3D lip-synced interviewer (`Daniel`), voice or typed/scratchpad answers, pacing & clarity scoring, and readiness reports linked straight back to weak topics (`/learn?concept=...`). |
| **Stage 03 · Connect** | **Alumni Hub & Portals** | Students request mentorship & resume validation; faculty approve requests via the **Teacher Portal**; alumni inspect attached resumes directly and chat in the **Alumni Portal** — with zero friction and disconnect anytime. |

---

## 📸 Product Walkthrough

### 1. Public Landing & Interactive Learning Curve
Students start on a Neo-Brutalist Arcade landing page featuring an interactive **Learning Curve** quest visualizer showing how spaced repetition turns forgetting curves into XP progression.

![NeuroTutor Landing Page](./docs/landing_page.png)

---

### 2. Quest Sign-In & Role-Aware Onboarding
Clean authentication split view showing active streaks and XP alongside email/password sign-in. Faculty and alumni join safely via one-time invite tokens (`/setup-account`) with forced initial password setup.

![NeuroTutor Login Page](./docs/login_page.png)

---

### 3. Placement Hub Dashboard
Central command center displaying the user's current level, XP, daily streak tracker, weekly cohort leaderboard, and direct entry points into all three quest stages.

![NeuroTutor Hub Dashboard](./docs/hub_dashboard.png)

---

### 4. Adaptive Learning Room
Pick a category (`Technical`, `System Design`, `Coding`, `Behavioral`, `Theoretical`) or specific topic, inspect the current Bloom level, open curated `.md` study notes indexed in ChromaDB/BM25, request rate-limited Socratic hints, and submit natural-language explanations for semantic grading.

![NeuroTutor Learning Room](./docs/learning_room.png)

---

### 5. AI Interview Lobby
Loads deduplicated company packs directly from PostgreSQL with real question counts, estimated session lengths, mode selectors (`Technical`, `Behavioral`, `Full Mock`), and clickable **Past Sessions** reports — while preloading the 3D avatar model in the background.

![NeuroTutor AI Interview Lobby](./docs/interview_lobby.png)

---

### 6. 3D AI Interview Studio ("Daniel")
Full-viewport studio experience combining:
- **3D Lip-Synced GLB Rig (`Daniel`)** framed head-to-hands inside a local procedural-lit studio with conversational gestures and viseme mouth sync.
- **Voice & Text Dual Input** with `Groq Orpheus` neural male voice (`daniel`), `faster-whisper` (`small.en`) transcription, live `Candidate PiP` camera toggle, and an inline `<> Scratchpad`.
- **Live Transcript & Signals** tracking real evaluated clarity, speaking pace (`WPM`), filler count, and question progress.

![NeuroTutor AI Interview Studio](./docs/interview_studio.png)

---

### 7. Alumni Hub & Teacher-Moderated Chat
Students attach their resume PDF directly for alumni mentors and request connections. Once approved by a faculty moderator (`Teacher Portal`), direct 1-to-1 chat unlocks with instant disconnect controls.

![NeuroTutor Alumni Hub](./docs/alumni_hub.png)

---

## ⚙️ How It Works Under the Hood

```mermaid
flowchart LR
    U["Candidate Voice / Scratchpad"] -->|"POST /submit-audio or /submit-text"| API["Django REST + ASGI"]
    API -->|"Background Evaluation / Celery"| STT["faster-whisper (small.en)\nTranscript · WPM · Fillers"]
    STT --> LLM["Groq openai/gpt-oss-120b\nSemantic Score · Rubric · Follow-up"]
    LLM --> MEM["PostgreSQL + Session Memory\nWeak Concepts & Readiness Index"]
    LLM --> TTS["Groq Orpheus TTS (daniel)\nNormalized Cached WAV"]
    TTS -->|"AudioBuffer Cache + Visemes"| AVA["Three.js 3D Avatar + Live Signals"]
    MEM -->|"Weak Concept Deep-Link"| LEARN["/learn?concept=... (ChromaDB + BM25 RAG)"]
```

### Engineering Highlights
- **Always-On Evaluation Pipeline:** Interview audio and typed submissions automatically fall back to an inline background evaluation thread (`run_inline_evaluation`) when Redis/Celery isn't running locally — eliminating `503` worker errors out of the box.
- **Smooth Audio & 3D Framing:** Normalizes Groq Orpheus streaming WAV headers (`wave.open`) so `AudioContext.decodeAudioData` reads exact durations, caches per-question WAVs on disk + `AudioBuffer`s in memory, preloads the 3D GLB in the Lobby, and uses local `<Lightformer>` environment maps instead of external HDR CDN fetches.
- **Multi-Agent + Hybrid RAG Grading:** Quiz answers combine semantic LLM verdicts (`evaluation_agent`), hints (`hint_agent`), difficulty tuning, and hybrid `ChromaDB` + `BM25` retrieval over Markdown study notes.
- **Privacy & Identity Hygiene:** Uses gender-neutral `MonogramAvatar` initials across Student, Alumni, Teacher, and Admin portals, plus faculty-moderated mentor routing.

---

## 👥 Role-Based Portals

| Role | Route | Core Capabilities |
|---|---|---|
| **Student** | `/dashboard`, `/learn`, `/interview`, `/alumni` | Adaptive quizzes, spaced repetition, 3D mock interviews, readiness reports, alumni mentorship |
| **Alumni Mentor** | `/mentor` | Inspect approved mentee resumes directly, validate resumes, real-time mentoring chat |
| **Faculty / Teacher** | `/teacher` | Approve/reject mentorship requests, upload `.md` study guides to RAG, author & tag company pack questions, invite alumni |
| **Admin** | `/admin-console` | View cohort readiness analytics, provision faculty accounts, issue one-time invite tokens (`/setup-account`) |

---

## 🧰 Tech Stack

- **Backend:** Python 3.10+, Django 5, Django REST Framework, Daphne (ASGI), Django Channels, Celery (optional with inline thread fallback), SimpleJWT
- **LLM & Voice:** Groq (`openai/gpt-oss-120b` for reasoning/grading, `canopylabs/orpheus-v1-english` with voice `daniel` via dedicated `GROQ_API_KEY_2` for TTS), `faster-whisper` (`small.en`) for local STT
- **RAG & Storage:** PostgreSQL (`psycopg2-binary`) / SQLite fallback, ChromaDB + `sentence-transformers` + `rank-bm25`
- **Frontend:** React 19, Vite 6, Tailwind CSS, Zustand, Framer Motion, Three.js (`@react-three/fiber`, `@react-three/drei`), Lucide Icons

---

## 🚀 Quick Start

### Prerequisites
- **Python 3.10+** and **Node.js 18+**
- **PostgreSQL** (recommended) or SQLite fallback
- **Groq API Key(s)** from [console.groq.com](https://console.groq.com/) *(accept Groq Orpheus terms to enable neural `daniel` voice)*

### 1. Backend Setup

```bash
cd neurotutor

python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # Linux / macOS

pip install -r requirements.txt
cp .env.example .env
```

Configure `neurotutor/.env`:
```env
SECRET_KEY=<your-django-secret-key>
DEBUG=True
GROQ_API_KEY=gsk_...
GROQ_API_KEY_2=gsk_...          # Dedicated key for Orpheus TTS audio generation
GROQ_MODEL=openai/gpt-oss-120b
GROQ_TTS_MODEL=canopylabs/orpheus-v1-english
GROQ_TTS_VOICE=daniel
```

Apply migrations, seed questions, and launch:
```bash
python manage.py migrate
python manage.py populate_questions
python manage.py runserver --noreload
```
API runs at **`http://127.0.0.1:8000`**.

### 2. Frontend Setup

> **3D Avatar Note:** Large binary `.glb` files are excluded from Git tracking. Place `interview_lipsync_complete.glb` inside `neurotutor-ui/public/models/` locally for the 3D rig (the UI falls back cleanly to `ai_recruiter_avatar.png` if omitted).

```bash
cd neurotutor-ui
npm install
npm run dev
```
App runs at **`http://localhost:5173`**.

---

## 📚 API & Project Reference

<details>
<summary><strong>📁 Expand Repository Structure</strong></summary>

```text
AI_Championship_Cup/
├── docs/                                  # Specs & live UI screenshots
├── neurotutor/                            # Django 5 + DRF + Daphne ASGI backend
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example
│   ├── data/course_materials/             # Curated .md notes (DB, OS, Cloud, System Design)
│   ├── neurotutor/                        # Project settings, URLs, ASGI, Celery
│   └── tutor/
│       ├── models.py                      # Users, Mastery, Interviews, Evaluations, Alumni Hub, Invites
│       ├── views.py                       # Auth, Adaptive Learning, Gamification & v1 Interview APIs
│       ├── alumni_views.py                # Alumni directory, resumes, moderated requests & chat
│       ├── teacher_views.py               # Teacher RAG uploader, packs, approvals & Admin APIs
│       ├── tasks.py                       # Celery + inline threading evaluation worker
│       ├── consumers.py / routing.py      # WebSocket speech consumer
│       ├── ai_service.py & agents/        # Groq gpt-oss-120b grading, hints & follow-ups
│       └── services/                      # Orpheus TTS, Whisper STT, Chroma/BM25 RAG, SM-2, Memory
└── neurotutor-ui/                         # React 19 + Vite + Three.js frontend
    ├── avatar/                            # Blender facial rig scripts & viseme setup docs
    ├── public/digital-human/              # Portrait fallback & textures
    └── src/
        ├── App.jsx                        # Role-based router
        ├── pages/                         # Landing, Login, Register, HubDashboard, MinimalDashboard, TeacherPortal, AdminConsole
        ├── alumni/pages/                  # AlumniConnect (Student) & AlumniPortal (Mentor)
        └── interview/                     # Lobby, Studio Room, 3D DigitalHumanCanvas, Audio/Flow hooks, Report
```

</details>

<details>
<summary><strong>🔌 Expand REST & Interview API Endpoints</strong></summary>

#### Authentication & Onboarding
- `POST /api/auth/register/` · `POST /api/auth/login/` · `POST /api/auth/logout/` · `GET /api/auth/profile/`
- `POST /api/auth/token/refresh/` · `GET /api/auth/invite/<token>/` · `POST /api/auth/invite/accept/`

#### Adaptive Learning, Mastery & RAG
- `GET /api/mastery/summary/` · `GET /api/mastery/next-question/` · `GET /api/mastery/recommended/`
- `GET /api/question/random/` · `GET /api/question/id/<id>/` · `POST /api/submit-answer/`
- `GET /api/question/hint/` · `GET /api/question/explanation/` · `POST /api/question/skip/`
- `GET /api/review/queue/` · `GET /api/review/stats/` · `POST /api/question/mark-review/` · `POST /api/question/rate-review/`
- `GET /api/course/catalog/` · `GET /api/course/material/` · `GET /api/concept/map/`
- `GET /api/gamification/me/` · `GET /api/gamification/heatmap/` · `GET /api/gamification/leaderboard/`

#### AI Interview v1 Pipeline
- `GET /api/v1/interview/packs/` — Deduplicated active company packs (`question_count`, `estimated_minutes`, `categories`)
- `GET /api/v1/interview/history/` — Student's past mock interview sessions and readiness scores
- `POST /api/v1/interview/session/create/` — Create session and return queued questions
- `GET /api/v1/interview/session/<id>/next-question/` — Prompt metadata + cached Orpheus WAV URL
- `POST /api/v1/interview/session/<id>/submit-audio/` · `POST /api/v1/interview/session/<id>/submit-text/` — Queue/run evaluation (`202`)
- `GET /api/v1/tasks/<task_id>/` — Poll task completion, acknowledgment & next prompt
- `GET /api/v1/interview/session/<id>/question/<qid>/evaluation/` — Semantic score, clarity, `pace_wpm`, `filler_words_count` & transcript
- `POST /api/v1/interview/session/<id>/complete/` · `GET /api/v1/interview/session/<id>/report/` — Final readiness report

#### Alumni Hub, Teacher Portal & Admin
- **Student:** `/api/alumni/directory/`, `/api/alumni/resume/`, `/api/alumni/connect/`, `/api/alumni/disconnect/`, `/api/alumni/connections/<id>/messages/`
- **Alumni Mentor:** `/api/mentor/dashboard/`, `/api/mentor/connections/<id>/resume/`, `/api/mentor/connections/<id>/validation/`, `/api/mentor/submissions/`
- **Teacher / Faculty:** `/api/teacher/overview/`, `/api/teacher/requests/<id>/approve|reject/`, `/api/teacher/connections/`, `/api/teacher/knowledge/topics/`, `/api/teacher/questions/`, `/api/teacher/packs/`, `/api/teacher/alumni/`
- **Admin:** `/api/admin/teachers/`, `/api/dashboard/admin/`

</details>

<details>
<summary><strong>🧪 Expand Verification &amp; Test Commands</strong></summary>

```bash
# Backend Django test suite
cd neurotutor
pytest

# Frontend ESLint & Vite production build
cd ../neurotutor-ui
npx eslint src/interview/
npm run build
```

</details>

---

<div align="center">

Built with ⚡ for the **AI Championship Cup**

*Django 5 + ASGI · React 19 + Three.js · Groq `gpt-oss-120b` &amp; Orpheus TTS · ChromaDB*

</div>
