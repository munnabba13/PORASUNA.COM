# PORASUNA — Production Deployment Runbook (`PRODUCTION_DEPLOYMENT_RUNBOOK.md`)

> **Status:** Production-Hardened (Phase G Deployment Configuration Complete — Compose Config Validated; Live Image Build Requires Active Docker Engine)  
> **Compose Topology:** [`deploy/docker-compose.prod.yml`](../../deploy/docker-compose.prod.yml)  
> **Reverse Proxy:** [`deploy/caddy/Caddyfile`](../../deploy/caddy/Caddyfile)

---

## 1. Verified Target Production Architecture

All production traffic enters through **Caddy 2.8** (automatic Let's Encrypt TLS, HTTP/3 QUIC, HSTS, CSP, and security headers). Internal application containers (`frontend`, `api`, `worker`, `pdf-worker`, `db`, `redis`) bind only to the isolated `porasuna_prod_net` Docker bridge network (`expose:` only — no public host `ports:` on `3000` or `8000`):

1. `caddy` (`caddy:2.8-alpine`, public `80`, `443`, `443/udp`):
   - `/api/*`, `/static/*`, `/media/*`, `/health/*`, and `/admin/*` (Django Admin subroutes) -> `api:8000`
   - `/admin` (redirect), `/admin/analytics*`, `/verify/*`, `/_next/static/*`, and all frontend pages -> `frontend:3000`
2. `frontend` ([`deploy/Dockerfile.web.prod`](../../deploy/Dockerfile.web.prod), Node 24 Alpine SSR):
   - Uses `npm ci` against `apps/web/package-lock.json`, bakes `NEXT_PUBLIC_API_URL` (`ARG NEXT_PUBLIC_API_URL=/api/v1`) at build time, runs as non-root `nextjs` (`UID 1001`).
3. `api` ([`deploy/Dockerfile.api`](../../deploy/Dockerfile.api), Python 3.12 Slim, two-stage wheel build):
   - Runs `uvicorn config.asgi:application --host 0.0.0.0 --port 8000 --workers 4 --lifespan off` as non-root `appuser`.
   - Pre-populates `/app/staticfiles` during image build (`collectstatic --noinput` via `config.settings.test`) and excludes private secrets/vaults/media via [`.dockerignore`](../../.dockerignore).
4. `worker` (`porasuna-api:latest`, ARQ `workers.high_priority.WorkerSettings`):
   - Dispatches transactional outbox events every 5m, runs auth/OTP/session cleanup every 6h, and matures pending affiliate commissions twice daily.
5. `pdf-worker` (`porasuna-api:latest`, ARQ `workers.bulk_evaluation.BulkWorkerSettings`):
   - Executes GL backfill jobs (`1 AM`) and recovers stale pending bKash payments every 15m using ReportLab / pypdf.
6. `db` (`postgres:16-alpine`):
   - Primary PostgreSQL database stored in `postgres_prod_data` volume (connect via `DB_HOST=db`, `DB_PORT=5432` in default 7-container Compose; or configure `DB_PORT=6432` if fronting with PgBouncer via `deploy/pgbouncer.ini`).
7. `redis` (`redis:7-alpine`):
   - Persistent AOF (`--appendonly yes --appendfsync everysec`) with `redis_prod_data` volume and password authentication (`--requirepass` when `REDIS_PASSWORD` is set).

### Persistent Named Volumes

| Volume Name | Container Mount Path | Purpose & Services Sharing Mount |
| :--- | :--- | :--- |
| `postgres_prod_data` | `/var/lib/postgresql/data` | Primary PostgreSQL database (`db`) |
| `redis_prod_data` | `/data` | Redis AOF state, idempotency, rate limits, ARQ queues (`redis`) |
| `ebook_prod_data` | `/app/data` | Private encrypted e-books (`/app/data/ebook_storage`) and payment QR vault (`/app/data/payment_qr_vault`) (`api`, `worker`, `pdf-worker`) |
| `media_prod_data` | `/app/media` | Public book covers (`/app/media/covers`) (`api`, `worker`, `pdf-worker`) |
| `caddy_data`, `caddy_config`, `caddy_logs` | `/data`, `/config`, `/var/log/caddy` | TLS certificates, Caddy state, and rolled JSON access logs (`caddy`) |

---

## 2. Prerequisites & Server Environment Configuration

1. Install Docker Engine (`>= 24`) and Docker Compose v2 (`docker compose version`) on the Linux VPS.
2. Point DNS `A`/`AAAA` records for `porasuna.com` and `www.porasuna.com` to the server's public IPv4/IPv6 address and open host ports `80/tcp`, `443/tcp`, `443/udp` only.
3. Clone the repository and create a restricted `.env.production` file at the repository root (`porasuna.com/.env.production`, permission `0600`) based on [`.env.example`](../../.env.example).

### Critical Production Environment Variables (`.env.production`)

Do **NOT** commit `.env.production` to Git. Ensure the following values are configured cleanly on the host:

```dotenv
ENVIRONMENT=production
DJANGO_DEBUG=False
SECRET_KEY=<64+ char cryptographically random secret>
JWT_SECRET=<64+ char cryptographically random secret (distinct from SECRET_KEY)>

ALLOWED_HOSTS=porasuna.com,www.porasuna.com,api.porasuna.com,api,localhost,127.0.0.1
TRUSTED_PROXY_IPS=127.0.0.1,::1,172.16.0.0/12
CORS_ALLOWED_ORIGINS=https://porasuna.com,https://www.porasuna.com
CSRF_TRUSTED_ORIGINS=https://porasuna.com,https://www.porasuna.com
PAYMENT_CALLBACK_ALLOWED_ORIGINS=https://porasuna.com,https://www.porasuna.com

DB_ENGINE=django.db.backends.postgresql
DB_NAME=porasuna_prod_db
DB_USER=porasuna_admin
DB_PASSWORD=<strong database password>
DB_HOST=db
DB_PORT=5432
USE_SQLITE=False

REDIS_PASSWORD=<strong redis password>
REDIS_URL_CACHE=redis://redis:6379/0
USE_LOCMEM_CACHE=False

# Live bKash credentials (prod.py raises ImproperlyConfigured if BKASH_SIMULATED=True or sandbox values are used)
BKASH_SIMULATED=False
BKASH_APP_KEY=<live app key>
BKASH_APP_SECRET=<live app secret>
BKASH_USERNAME=<live username>
BKASH_PASSWORD=<live password>
BKASH_BASE_URL=https://tokenized.pay.bka.sh/v1.2.0-beta/tokenized/checkout
BKASH_CALLBACK_URL=https://porasuna.com/pay/callback
BKASH_WEBHOOK_SECRET=<hmac-sha256 webhook secret>

# SMTP & Media
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp.resend.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=resend
EMAIL_HOST_PASSWORD=<live smtp api key>
DEFAULT_FROM_EMAIL=PORASUNA <noreply@porasuna.com>

# Frontend build-time API endpoint (served behind same-origin Caddy /api/v1)
NEXT_PUBLIC_API_URL=/api/v1
NEXT_PUBLIC_APP_NAME=PORASUNA
```

*(Note: `allowed_hosts` must include internal healthcheck host `127.0.0.1` or `api` unless healthcheck uses an allowed host header; `TRUSTED_PROXY_IPS=127.0.0.1,::1,172.16.0.0/12` ensures real client IPs behind Caddy are extracted cleanly without spoofing.)*

---

## 3. Initial Production Deployment & Migration Procedure

Run all Compose commands from the repository root (`porasuna.com/`) using `--project-directory . --env-file .env.production -f deploy/docker-compose.prod.yml` so relative context, `.dockerignore`, and `Caddyfile` mounts resolve accurately:

```bash
cd porasuna.com

# 1. Validate rendered Compose configuration
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production config --quiet

# 2. Build fresh reproducible images
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production build --no-cache

# 3. Start PostgreSQL and Redis first and verify health
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production up -d db redis
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production ps

# 4. Run Django deployment check & database migrations safely BEFORE starting web traffic
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production run --rm api python manage.py check --deploy --settings=config.settings.prod
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production run --rm api python manage.py migrate --noinput --settings=config.settings.prod

# 5. Seed initial roles/accounts if brand new database (optional — interactive review first)
# docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production run --rm api python manage.py seed_porasuna --settings=config.settings.prod

# 6. Start complete 7-container production stack
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production up -d

# 7. Verify health across all services
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production ps
curl -fsS https://porasuna.com/api/v1/health/ready
```

---

## 4. Standard Zero-Downtime Update Procedure

1. Take an immediate pre-upgrade backup (see §5).
2. Pull the vetted release tag on the VPS (`git pull origin main --ff-only` or checkout release tag).
3. Tag the currently running backend image as a local rollback target:
   ```bash
   docker tag porasuna-api:latest porasuna-api:rollback
   ```
4. Build new images and run pending migrations:
   ```bash
   docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production build
   docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production run --rm api python manage.py migrate --noinput --settings=config.settings.prod
   ```
5. Roll updated containers cleanly and confirm health:
   ```bash
   docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production up -d --remove-orphans
   docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production exec -T api curl -fsS http://127.0.0.1:8000/api/v1/health/ready
   ```

---

## 5. Automated Backup & Restore Procedures

Schedule daily off-host backups (cron / systemd timer + encrypted object storage sync) for **PostgreSQL**, **Private Vault (`/app/data`)**, and **Media (`/app/media`)**:

### Daily Backup Commands
```bash
BACKUP_DIR=/var/backups/porasuna/$(date +%F_%H%M%S)
mkdir -p "$BACKUP_DIR"

# 1. PostgreSQL consistent compressed dump
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production exec -T db \
  pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$BACKUP_DIR/postgres.dump"

# 2. Private encrypted e-books & QR vault (/app/data)
docker run --rm -v porasuna_ebook_prod_data:/data:ro -v "$BACKUP_DIR":/backup alpine:3.20 \
  tar -czf /backup/ebook_data.tar.gz -C /data .

# 3. Public covers & uploaded media (/app/media)
docker run --rm -v porasuna_media_prod_data:/media:ro -v "$BACKUP_DIR":/backup alpine:3.20 \
  tar -czf /backup/media_data.tar.gz -C /media .
```
*(Verify actual Docker volume prefix via `docker volume ls` — Compose prefixes volumes with the project directory name unless `name:` is fixed.)*

### Database Restore Example (Disaster Recovery)
```bash
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production stop api worker pdf-worker frontend
cat /var/backups/porasuna/<TIMESTAMP>/postgres.dump | \
  docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production exec -T db \
  pg_restore -U "$DB_USER" -d "$DB_NAME" --clean --if-exists --no-owner
docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production start api worker pdf-worker frontend
```

---

## 6. Rollback Procedure

1. If only application containers regressed (no destructive schema change):
   ```bash
   git checkout <previous-known-good-tag>
   docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production up -d --build
   ```
   Or if `porasuna-api:rollback` was tagged pre-upgrade:
   ```bash
   docker tag porasuna-api:rollback porasuna-api:latest
   docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.production up -d --no-build api worker pdf-worker
   ```
2. If a database migration must be reverted:
   - Prefer restoring the pre-upgrade PostgreSQL dump (`§5`) when data migrations occurred, OR explicitly roll back the single app migration:
     `docker compose ... run --rm api python manage.py migrate <app_label> <previous_migration_name> --settings=config.settings.prod`
   - Never run unapproved destructive schema rollbacks directly on live customer data without first snapshot-backing up PostgreSQL.
