# Tech Stack Specification

This document details the software and hardware components approved for the NeuroTutor MVP.

---

## 1. Tech Stack Overview

### Backend Framework
- **Technology:** Django 5 + Django REST Framework (DRF) + Async Django REST Framework (`adrf`).
- **Why:** Mature ORM for schema validation, built-in migration tracking, and native support for async endpoints (`async def`) required for non-blocking worker handshakes.

### Frontend Client
- **Technology:** React 19 + Vite 6 + Tailwind CSS v4 + Framer Motion.
- **Why:** Ultra-fast page loading (HMR), modern responsive layouts, and smooth micro-animations for dashboard metrics and session celebrations.

### Databases
- **Core Storage:** PostgreSQL 16 (tenant-isolated tables, indexed `college_id`).
- **Vector Index:** ChromaDB (local process instance for semantic student profile mistake vectors).
- **In-Memory Cache:** Redis (Broker for Celery and session caching).

### Inference & Speech Pipelines
- **STT Engine:** `faster-whisper` (int8 quantized).
- **TTS Engine:** `Piper` (int8 quantized medium voices).
- **Live LLM:** Groq API (`llama-3.3-70b-versatile`).
- **Local Fallback:** Ollama running `qwen2.5:14b-instruct` / `llama3.1:8b` on RTX 4060 GPU.
- **Embeddings:** `sentence-transformers` (local sentence-transformers class model).

---

## 2. Infrastructure Requirements
- **Local Dev Server:**
  - GPU: 1x NVIDIA RTX 4060 (8GB VRAM).
  - CPU: Intel Core i7 / AMD Ryzen 7 (8 cores, 16 threads).
  - RAM: 32GB DDR4.
  - OS: Ubuntu 22.04 LTS (Dockerized).
- **Pilot Server Host:** Single VM instance (e.g., Vultr / DigitalOcean Droplet) for API hosting, communicating with the local GPU box via secure VPN (Tailscale) for model execution.
