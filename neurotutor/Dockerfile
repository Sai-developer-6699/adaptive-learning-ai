# Multi-stage Dockerfile for NeuroTutor
FROM python:3.11-slim AS base

# Set environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/models/huggingface

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    build-essential \
    libpq-dev \
    ffmpeg \
    wget \
    tar \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Piper TTS CLI
RUN wget -q https://github.com/rhasspy/piper/releases/download/v1.2.0/piper_amd64.tar.gz && \
    tar -xf piper_amd64.tar.gz -C /usr/local/share && \
    ln -s /usr/local/share/piper/piper /usr/local/bin/piper && \
    rm piper_amd64.tar.gz

# Copy requirements and install dependencies
COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

# Install gunicorn for production web serving
RUN pip install gunicorn>=21.2.0

# Copy application code
COPY . .

# Standardize line endings and grant execution permission for entrypoint script
RUN sed -i 's/\r$//' entrypoint.sh && chmod +x entrypoint.sh

# Expose Django Gunicorn port
EXPOSE 8000

# Target for Web Application (Django Gunicorn)
FROM base AS web
ENTRYPOINT ["./entrypoint.sh"]
CMD ["gunicorn", "neurotutor.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3", "--timeout", "120"]

# Target for Celery Worker
FROM base AS worker
CMD ["celery", "-A", "neurotutor", "worker", "--loglevel=info", "-Q", "evaluation_queue,tts_queue"]
