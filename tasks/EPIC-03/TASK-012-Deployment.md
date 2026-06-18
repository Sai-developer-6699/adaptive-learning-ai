# TASK-012: Deployment

This document describes the deployment architecture, configuration parameters, monthly cost estimation, and the migration strategy from local environments to cloud servers.

---

## 1. Local Monolithic Architecture

For development and pilot validation (1-3 colleges, 300 students), the platform is deployed on a local server equipped with an NVIDIA RTX 4060 GPU to minimize hosting costs.

```mermaid
graph TD
    User[Student Browser] -->|HTTPS| Nginx[Nginx Reverse Proxy]
    Nginx -->|Route Web / API| Gunicorn[Gunicorn / Django Monolith]
    Nginx -->|Static Assets| Static[Disk Storage]
    Gunicorn -->|Read/Write| DB[(PostgreSQL Local)]
    Gunicorn -->|Queue Jobs| Redis[(Redis Local)]
    Celery[Celery Workers] -->|Read Queue| Redis
    Celery -->|Local Inference| GPU[(RTX 4060 GPU / NVIDIA Parakeet & Piper)]
```

---

## 2. Docker Compose Configuration (Local / VM Deployment)

A simple, robust `docker-compose.yml` runs all key service boundaries:
- **`web`**: Gunicorn running Django.
- **`worker`**: Celery worker mounting the GPU for model inference.
- **`db`**: PostgreSQL 16 image.
- **`redis`**: Redis caching service.

---

## 3. Deployment Cost Model (Pilot Phase)

All costs are kept to a minimum by leveraging local development servers first.

| Category | Component | Monthly Cost (Local Dev) | Monthly Cost (Cloud VM Pilot) | Status |
|---|---|---|---|---|
| **Inference API** | Groq API | \$0.00 (Free Tier) | \$25.00 | Mandatory |
| **Compute Node** | Dedicated GPU server | \$0.00 (Self-Hosted) | \$90.00 (Vultr GPU Instance) | Optional |
| **App Server** | VM Monolith | \$0.00 (Self-Hosted) | \$15.00 (DigitalOcean droplet) | Mandatory |
| **Database** | PostgreSQL | \$0.00 (Self-Hosted) | \$12.00 (DO Managed DB) | Mandatory |
| **Emails** | SendGrid API | \$0.00 (Free Tier) | \$9.00 | Optional |
| **Total Cost** | — | **\$0.00** | **\$151.00** | — |

---

## 4. Backups, Secrets, & Rollback Strategy

1. **Backups:**
   - Celery triggers a nightly script executing `pg_dump` on the PostgreSQL database, uploading the compressed SQL backup to a secure offsite node.
2. **Secrets Management:**
   - Secrets are loaded into memory using environment variables (.env files) handled by `python-dotenv`.
3. **Rollback Plan:**
   - If a release crashes, Nginx configurations are immediately reverted to point to the previous Docker container version, and database migrations are rolled back via `python manage.py migrate <app_name> <previous_migration_name>`.
