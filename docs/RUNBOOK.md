# PORASUNA Operational Runbook & Quick Reference (`docs/RUNBOOK.md`)

> **Status:** Reconciled with Live Repository (`config/settings/*.py`, `deploy/`, `.github/workflows/ci.yml`, `run_local.ps1`).  
> **Canonical Detailed Guides:** [`DEVELOPMENT_SETUP.md`](./reconstruction/DEVELOPMENT_SETUP.md), [`PRODUCTION_DEPLOYMENT.md`](./reconstruction/PRODUCTION_DEPLOYMENT.md), [`TROUBLESHOOTING.md`](./reconstruction/TROUBLESHOOTING.md).  
> **Correction Note:** Earlier revisions instructed running `python manage.py test tests --settings=config.settings.dev` and described a pre-pivot topology. Automated tests live inside `apps/*/tests.py` and run against `config.settings.test`.

---

## 1. Local Development Startup (Verified)

### Option A: Native Host Scripts (Windows)
From `E:\PORASUNA`:
```powershell
.\run_local.ps1   # or run_local.bat
```
Starts Django (`python manage.py runserver 0.0.0.0:8000 --settings=config.settings.dev` using SQLite + `LocMemCache` by default) and Next.js (`npm run dev` on port `3000`).

### Option B: Manual Host Commands
**Backend (`porasuna.com/apps/api`):**
```bash
python -m venv .venv
# Activate .venv, then:
pip install -r requirements.txt
python manage.py migrate --settings=config.settings.dev
python manage.py seed_porasuna --settings=config.settings.dev
python manage.py runserver 0.0.0.0:8000 --settings=config.settings.dev
```
*(Note: Do NOT run `seed_master_data` — it imports deleted `apps.finance`/`apps.cms` modules.)*

**Frontend (`porasuna.com/apps/web`):**
```bash
npm install
npm run dev
```

### Option C: Local Docker Cluster
```bash
cd porasuna.com
cp .env.example .env
docker compose -f deploy/docker-compose.dev.yml up -d
docker compose -f deploy/docker-compose.dev.yml ps
```

---

## 2. Verification & Test Commands (Verified)

### Backend Django Checks & Unit/Integration Tests (`porasuna.com/apps/api`)
```bash
cd porasuna.com/apps/api
python manage.py check --settings=config.settings.test
python manage.py test apps --settings=config.settings.test
```

### Frontend Typecheck, Build, Unit & E2E Tests (`apps/web`)
```bash
npx tsc --noEmit
npm run test:unit     # node --test --import ./tests/register-alias.mjs tests/payment-logic.test.ts
npm run build
npx playwright test   # runs e2e/auth.spec.ts and e2e/manual-payment.spec.ts
```

### Runtime Health Probes
- `GET http://localhost:8000/api/v1/health` (or `/api/v1/health/live`) — Liveness probe (`status: "UP"`).
- `GET http://localhost:8000/api/v1/ready` — Readiness probe (DB + cache check, Universal Envelope).
- `GET http://localhost:8000/api/v1/health/ready` — Deep production health probe.

---

## 3. Production Orchestration (`deploy/docker-compose.prod.yml`)

- Uses 7 services in `porasuna.com/deploy/docker-compose.prod.yml`: `caddy`, `frontend`, `api`, `worker`, `pdf-worker`, `db`, `redis`.
- Enforces `DJANGO_SETTINGS_MODULE=config.settings.prod`.
- `config/settings/prod.py` enforces strong `SECRET_KEY` (>= 32 chars, non-default), forbids `USE_SQLITE=True`, forbids `BKASH_SIMULATED=True`, and rejects sandbox placeholder bKash credentials when `ENVIRONMENT=production`.
