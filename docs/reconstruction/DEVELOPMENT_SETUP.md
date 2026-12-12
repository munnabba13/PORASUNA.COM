# PORASUNA — Local Development Setup Guide (`DEVELOPMENT_SETUP.md`)

> **Verified Against:** `run_local.ps1`, `run_local.bat`, `apps/api/config/settings/{dev,test}.py`, `apps/web/package.json`, `deploy/docker-compose.dev.yml`, `seed_porasuna.py`, `setup_test_accounts.py`.

---

## 1. Prerequisites

- **Python:** `3.12+` (with `pip` and `venv`)
- **Node.js:** `20.x` LTS (with `npm`)
- **Optional (Container Mode):** Docker & Docker Compose v2 (`docker compose`)
- *(Note on Host Windows Dev):* Backend defaults transparently to SQLite (`apps/api/db.sqlite3`) and `LocMemCache` via `config/settings/dev.py`, allowing full local execution without PostgreSQL or Redis daemons running.

---

## 2. Host Mode Setup (Recommended Quick Start)

### 2.1 Backend Setup (`porasuna.com/apps/api`)
```powershell
cd E:\PORASUNA\porasuna.com\apps\api
python -m venv .venv
.\.venv\Scripts\Activate.ps1    # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate --settings=config.settings.dev
python manage.py seed_porasuna --settings=config.settings.dev
python manage.py setup_test_accounts --settings=config.settings.dev
```
*Warning:* Never run `python manage.py seed_master_data` — it imports deleted pre-pivot `apps.finance` and `apps.cms` modules and will fail with `ModuleNotFoundError`. Use **`seed_porasuna`** instead.

### 2.2 Frontend Setup (`porasuna.com/apps/web`)
```powershell
cd E:\PORASUNA\porasuna.com\apps\web
npm install
# Ensure NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1 in .env.local
```

### 2.3 Simultaneous Launch (Windows)
Run from `E:\PORASUNA`:
```powershell
.\run_local.ps1    # or run_local.bat
```
This launches:
- **Backend API:** `http://localhost:8000/api/v1` (Docs: `http://localhost:8000/api/v1/docs`) via `python manage.py runserver 0.0.0.0:8000 --settings=config.settings.dev`
- **Frontend Web:** `http://localhost:3000` via `npm run dev` (note `predev` deletes stale `.next/BUILD_ID` automatically)

### 2.4 Seeded Local Accounts (`setup_test_accounts.py` / `seed_porasuna.py`)
- **Super Admin:** `admin@porasuna.com` / `Admin@123456` (`is_staff=True`, `is_superuser=True`, role `SUPER_ADMIN`)
- **Customer:** `+8801711111111` (`customer@porasuna.com`) / `Customer@123456` (role `CUSTOMER`)
- **Demo Promo Coupon (`seed_porasuna.py`):** `PORASUNA20`

---

## 3. Docker Compose Development Topology (`deploy/docker-compose.dev.yml`)

To test PostgreSQL 16 + PgBouncer (`6432`) + Redis:
```bash
cd E:\PORASUNA\porasuna.com
cp .env.example .env
# IMPORTANT: Set DJANGO_SETTINGS_MODULE=config.settings.dev and verify DB_PORT=6432 (PgBouncer) or 5432
docker compose -f deploy/docker-compose.dev.yml up -d
docker compose -f deploy/docker-compose.dev.yml ps
```
*(Legacy Note: `deploy/docker-compose.dev.yml` still starts a second `redis_exam` service on port `6380`; live code uses `REDIS_URL_CACHE` on port `6379`.)*

---

## 4. Verification Smoke Commands

```powershell
# From porasuna.com\apps\api:
python manage.py check --settings=config.settings.test
python manage.py test apps --settings=config.settings.test

# From porasuna.com\apps\web:
npx tsc --noEmit
npm run test:unit
```
