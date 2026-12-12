# PORASUNA — Production Deployment & Operations Guide (`PRODUCTION_DEPLOYMENT.md`)

> **Verified Deployment Files:** `porasuna.com/deploy/{docker-compose.prod.yml,Dockerfile.api,Dockerfile.web.prod,caddy/Caddyfile,pgbouncer.ini}`, `porasuna.com/apps/api/config/settings/prod.py`.  
> **Strict Rule:** Do **not** deploy or use `porasuna.com/docs/docker-compose.prod.yml` (superseded pre-pivot duplicate). Always deploy from `porasuna.com/deploy/docker-compose.prod.yml`.

---

## 1. Production Build & Service Topology (`deploy/docker-compose.prod.yml`)

The canonical production stack runs **7 containers** on bridge network `porasuna_prod_net`:

| Service | Image / Dockerfile | Command / Ports | Role & Dependencies |
| :--- | :--- | :--- | :--- |
| **`caddy`** | `caddy:2.8-alpine` | Ports `80:80`, `443:443`, `443:443/udp` | Edge reverse proxy, TLS (Let's Encrypt), HTTP/3 QUIC, CSP/HSTS headers. Depends on `frontend` & `api`. |
| **`frontend`** | `deploy/Dockerfile.web.prod` (multi-stage Node 20 standalone) | `node server.js` (Port `3000`) | Next.js 15 SSR server; `NEXT_PUBLIC_API_URL` baked/configured to `/api/v1`. Depends on healthy `api`. |
| **`api`** | `deploy/Dockerfile.api` (`python:3.12-slim`) | `uvicorn config.asgi:application --host 0.0.0.0 --port 8000 --workers 4 --lifespan off` | 4-worker ASGI API gateway (`DJANGO_SETTINGS_MODULE=config.settings.prod`). Healthchecked via `/api/v1/health`. Depends on healthy `db` & `redis`. |
| **`worker`** | `porasuna-api:latest` | `python -m arq workers.high_priority.WorkerSettings --burst=false` | ARQ queue `high_priority` (outbox cron, OTP, cleanup, commission maturation). |
| **`pdf-worker`** | `porasuna-api:latest` | `python -m arq workers.bulk_evaluation.BulkWorkerSettings --burst=false` | ARQ queue `bulk_evaluation` (ledger backfill, stale bKash query recovery). |
| **`db`** | `postgres:16-alpine` | Internal `5432`, volume `postgres_prod_data` | Primary PostgreSQL 16 database (`pg_isready` healthcheck). |
| **`redis`** | `redis:7-alpine` | `appendonly yes --appendfsync everysec --maxmemory 2gb --maxmemory-policy volatile-lru`, volume `redis_prod_data` | Shared cache, locks, session revocations, ARQ queue store (optional `--requirepass $REDIS_PASSWORD`). |

*(Important Docker Storage Volume Note: `deploy/Dockerfile.api` does not declare persistent volumes for `EBOOK_STORAGE_PATH` (`data/ebook_storage/vault`), `PAYMENT_QR_STORAGE_PATH` (`data/payment_qr_vault`), or `/app/media` (`covers`) in `docker-compose.prod.yml` right now! Operators deploying to production **MUST mount persistent host volumes** for these paths on `api`, `worker`, and `pdf-worker` so container rebuilds do not wipe uploaded e-books, cover images, or payment QR posters.)*

---

## 2. Production Hardening Guards (`config/settings/prod.py`)

When `DJANGO_SETTINGS_MODULE=config.settings.prod` and `ENVIRONMENT=production` (without `TESTING` set), Django refuses to start (`ImproperlyConfigured` / `AssertionError`) if any of these fail:
1. `SECRET_KEY` is missing, shorter than `32` chars, or matches known default placeholders.
2. `USE_SQLITE=True` is set.
3. `BKASH_SIMULATED=True` is enabled.
4. Any `BKASH_*` credential equals sandbox placeholders (`sandbox_app_key_porasuna`, etc.).

Additional production security defaults active in `prod.py` + `Caddyfile`:
- `SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')`
- `SECURE_SSL_REDIRECT = True` (exempting `/api/v1/health`, `/api/v1/ready`, `/health`)
- `SESSION_COOKIE_SECURE = True`, `CSRF_COOKIE_SECURE = True`, `X_FRAME_OPTIONS = 'DENY'`, HSTS (`1 year`, subdomains + preload)
- `Caddyfile`: strips `Server` header, sets CSP + HSTS + `X-Frame-Options: SAMEORIGIN`, redirects `www.porasuna.com` -> `https://porasuna.com`, serves HTTP/3.

---

## 3. Production Deployment & Upgrade Procedure

1. Prepare `.env.production` at `porasuna.com/.env.production` (using [`ENVIRONMENT_CONFIGURATION.md`](./ENVIRONMENT_CONFIGURATION.md) checklist; ensure persistent volume binds are added for vault/media directories).
2. Validate compose config & build images:
   ```bash
   cd porasuna.com
   docker compose -f deploy/docker-compose.prod.yml build
   ```
3. Bring up `db` and `redis`, then apply database migrations & collect static assets inside `api`:
   ```bash
   docker compose -f deploy/docker-compose.prod.yml up -d db redis
   docker compose -f deploy/docker-compose.prod.yml run --rm api python manage.py migrate --settings=config.settings.prod
   docker compose -f deploy/docker-compose.prod.yml run --rm api python manage.py collectstatic --noinput --settings=config.settings.prod
   ```
4. Launch full cluster (`up -d`) and verify probes:
   ```bash
   docker compose -f deploy/docker-compose.prod.yml up -d
   docker compose -f deploy/docker-compose.prod.yml ps
   curl -fsS https://porasuna.com/api/v1/ready
   ```

---

## 4. Backup, Restoration & Rollback Checklist

- **Database Backups:** Take logical dumps from `porasuna-db` before every upgrade:
  ```bash
  docker exec porasuna-db pg_dump -U "$DB_USER" -Fc "$DB_NAME" > porasuna_backup_$(date +%F).dump
  ```
- **Persistent Vault & Media Backups:** Back up host-mounted directories storing `/app/data/ebook_storage`, `/app/data/payment_qr_vault`, and `/app/media`.
- **Rollback:** Stop app containers (`api`, `frontend`, `worker`, `pdf-worker`), restore prior image tag + DB dump (`pg_restore`) + run `migrate <app> <previous_migration>` if a destructive schema change occurred.
