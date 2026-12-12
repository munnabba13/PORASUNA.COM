# PORASUNA — Repository Inventory (`REPOSITORY_INVENTORY.md`)

> **Discovery & Final Inventory Date:** 2026-12-11 (`Phase A` baseline reconciled through `Phase I`).  
> **Git Repository Root:** `E:\PORASUNA\porasuna.com` (`main` branch, `5` Phase-0 commits `213b45e`..`9708500`).

---

## 1. Workspace & Git Repository Topology

| Path | Role | Current Status |
| :--- | :--- | :--- |
| `E:\PORASUNA\` | Outer Workspace Root (non-Git) | Contains `porasuna.com/`, `run_local.ps1`, `run_local.bat`, and redundant outer `.github/workflows/ci.yml` (preserved pending user approval to delete). |
| `E:\PORASUNA\porasuna.com\` | **Actual Git Repository Root** | Working tree currently has `14 M`, `35 D`, and `73 ??` entries (`git status --short` — note `.env.production` and `apps/api/data/` are now ignored and excluded from `??`). |
| `E:\PORASUNA\porasuna.com\.github\workflows\ci.yml` | **Active GitHub Actions CI Workflow** | Placed cleanly inside Git root during Phase C. |

---

## 2. Technology Stack & Verified Runtimes

| Layer | Production Target | Locally Verified Runtime |
| :--- | :--- | :--- |
| **Backend API** | Django + Django Ninja (`1.8.0`) + Uvicorn ASGI (`--workers 4`) | Python `3.15.2` (`C:\Python315\python.exe`), `Django 6.1.3`, `django-ninja 1.8.0`, `pydantic 2.14.3` |
| **Frontend Web** | Next.js 15 (`^15.1.0`) + React 19 + TypeScript `^5.7.2` + Tailwind CSS | Node `v26.13.0`, npm `11.20.0`, Next.js `15.5.29` (installed) |
| **Database** | PostgreSQL 16 Alpine (`deploy/docker-compose.prod.yml` `db`; PgBouncer config in `deploy/pgbouncer.ini` & `docker-compose.dev.yml`) | SQLite `:memory:` verified via `config.settings.test` (`psycopg2-binary 2.9.13` installed) |
| **Cache & Workers** | Redis 7 Alpine + ARQ (`workers.high_priority`, `workers.bulk_evaluation`) | `LocMemCache` verified in test mode (`workers.*` module imports verified) |
| **Reverse Proxy & TLS** | Caddy `2.8-alpine` (`deploy/caddy/Caddyfile`) | Validated compose config (`docker compose config --quiet` exit `0`; Docker Engine daemon stopped locally) |

---

## 3. Backend Structure (`porasuna.com/apps/api`)

### 3.1 Entry Points & Runtime Bootstraps
- `manage.py`, `config/asgi.py`, `config/wsgi.py`, `config/urls.py` (`/admin/`, `/api/v1/`, `/health/ready`, `/health/live`, static/media routes).
- `config/settings/{base,dev,prod,test}.py` -> `base.py` configures 15 middlewares, PostgreSQL (`CONN_MAX_AGE=0`), Redis cache, Argon2id primary hasher, bKash/SMS/SMTP/Meta CAPI/GA4 config; `prod.py` enforces non-default `SECRET_KEY >= 32` chars, disables `DEBUG`, forbids `USE_SQLITE` and `BKASH_SIMULATED=True` when `ENVIRONMENT=production`.
- `workers/high_priority.py` (`WorkerSettings`) & `workers/bulk_evaluation.py` (`BulkWorkerSettings`) -> bootstrap `DJANGO_SETTINGS_MODULE` (`config.settings.prod` default) + idempotent `django.setup()` on import (`Phase D`).

### 3.2 Django Applications (`5` Active Apps, `35` Migrations)

| App (`apps/`) | Key Modules | Migrations | Tests (`tests.py`) | Primary Domain |
| :--- | :--- | :---: | :---: | :--- |
| `apps.core_platform` | `models.py`, `api.py`, `middleware.py`, `envelopes.py`, `exceptions.py`, `rate_limit.py`, `idempotency.py`, `outbox.py`, `health.py`, `tokens.py`, `network.py`, `qr.py`, `storage/{base,server_local,google_drive,factory}.py`, `management/commands/*` | `5` (`0001`–`0005`) | Active (`tests.py`) | Envelopes, exceptions, dual auth/rate-limit/idempotency/UTM/ref middlewares, outbox, storage backends, CMS settings, audit logs |
| `apps.users_auth` | `models.py`, `services.py`, `api.py`, `email.py`, `sms.py`, `admin.py`, `routers/{__init__,shared,auth,admin_users,admin_roles,admin_otp,admin_resets,admin_sessions,admin_devices,admin_staff_groups}.py` | `6` (`0001`–`0006`) | Active (`tests.py` incl. `PhaseCSecurityAuditHardeningTests`) | Custom `User`, Argon2id, OTP, OAuth, TOTP 2FA, 2-device lock/swap, 17-capability RBAC, sessions, admin studio APIs |
| `apps.ebooks` | `models.py`, `api.py`, `crypto_drm.py`, `reader_modes_service.py`, `tts_service.py` | `10` (`0001`–`0010`) | Active (`tests.py` incl. `PhaseCSecurityHardeningEbooksTests`) | E-books, categories, authors, combos, private file storage (`EBookFile`), AES-256-GCM cipher stream, sample slice stream, forensic downloads, progress, study tools, TTS |
| `apps.commerce` | `models.py`, `api.py`, `services.py`, `manual_payments.py`, `accounting.py`, `subledger.py`, `finance.py`, `commission_api.py`, `commission_services.py`, `reconciliation.py`, `fraud.py`, `currency.py`, `qr_service.py`, `pdf_export.py`, `xlsx_export.py`, `gateways/*`, `admin.py` | `12` (`0001`–`0012`) | Active (`tests.py` incl. `PhaseCNagadProductionGuardTests` & `PhaseDReliabilityAndAccountingTests`) | Cart, checkout, coupons/reservations, bKash/Manual/Merchant/QR payments, fulfillment, invoices, refunds, double-entry GL (`Account`, `JournalEntry`, `JournalLine`), subledgers, FX snapshots, commissions, bank recon, exports |
| `apps.marketing` | `models.py`, `services.py`, `api.py` | `3` (`0001`–`0003`) | Active (`tests.py`) | Campaigns, Meta CAPI v19.0, GA4 Measurement Protocol, PII SHA-256 hashing, browser pixel sync, BI analytics |

*(Legacy untracked proxy `apps/api/core_platform/` was removed in Phase F after normalizing imports in `apps/core_platform/{middleware.py,tests.py}`.)*

---

## 4. Frontend Structure (`porasuna.com/apps/web`)

- **Core Libraries (`src/lib/`):** `api-client.ts`, `auth-context.tsx`, `auth-storage.ts`, `redirect-utils.ts`, `purchased-books-context.tsx`, `payment-config.ts`, `offline-vault.ts`, `reader-auth.ts`, `fingerprint.ts`.
- **Edge Guard (`src/middleware.ts`):** Pre-checks `porasuna_logged_in=1` on `/dashboard/:path*`.
- **Storefront, Reader, Auth & Dashboard Routes:** `83` built Next.js routes (`next build` output). Includes storefront (`/`, `/ebooks`, `/ebooks/[slug]`, `/books/[slug]`, `/combos`, `/combos/[slug]`), commerce (`/cart`, `/orders`, `/library`, `/pay/callback`, `/ref/[code]`, `/partner/dashboard`), clean DRM reader (`/reader`, `/reader/[id]`, `/read/[id]`), auth (`/login`, `/register`, `/forgot-password`, `/verify-reset-otp`, `/reset-password`, `/devices`), and modular `/dashboard/*` studios plus `/admin` (redirect -> `/dashboard`) & `/admin/analytics`.
- **Orphaned Pre-Pivot LMS Routes (Preserved Pending Approval):** `/pay/req/[token]` (`src/app/pay/req/[token]/page.tsx`) and `/verify/[id]` (`src/app/verify/[id]/page.tsx`).

---

## 5. Third-Party Dependency Inventory (Post-Phase F Sanitization)

### Backend Runtime (`apps/api/requirements.txt`) & Dev (`apps/api/requirements-dev.txt`)
- **Runtime (`requirements.txt`):** `django>=5.1.0,<7.0.0`, `django-ninja>=1.3.0`, `uvicorn[standard]>=0.30.0`, `psycopg2-binary>=2.9.9`, `redis>=5.0.8`, `arq>=0.26.0`, `pydantic>=2.8.2`, `argon2-cffi>=23.1.0`, `cryptography>=43.0.0`, `edge-tts>=7.0.0`, `pillow>=10.4.0`, `pypdf>=4.0.0`, `reportlab>=4.0.0`, `google-api-python-client>=2.100.0`, `google-auth>=2.25.0`, `python-dotenv>=1.0.1`.
- **Development/Test/Lint (`requirements-dev.txt`):** References `-r requirements.txt` plus `pytest>=8.3.0`, `pytest-django>=4.8.0`, `pytest-asyncio>=0.23.0`, `pytest-cov>=5.0.0`, `ruff>=0.5.5`, `black>=24.8.0`.
- **Removed Unused Packages:** `dj-database-url`, `pydantic-settings`, `pyjwt`, `httpx`, `requests`, `weasyprint`, `boto3`, `django-storages`.

### Frontend (`apps/web/package.json`)
- **Dependencies:** `next`, `react`, `react-dom`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority` (all 7 verified used in `src/`).
- **Note on E2E:** `@playwright/test` is referenced by `package.json` `"test:e2e": "playwright test"` (`e2e/{auth.spec.ts,manual-payment.spec.ts}`), but `playwright` is not currently installed in `node_modules` or `devDependencies`.

---

## 6. Excluded Uncommitted Local Runtime Assets

*(Verified excluded by `.gitignore` and `.dockerignore`; contents/secrets never printed.)*
- `porasuna.com/.env.production`
- `porasuna.com/apps/web/.env.local`
- `porasuna.com/deploy/userlist.txt`
- `porasuna.com/apps/api/db.sqlite3`
- `porasuna.com/apps/api/data/` (private e-book PDFs, simulated Drive cache & payment QR vault)
- `porasuna.com/apps/api/media/` (verified contains only `covers/51a81b24923c4559a45f5d2b8da6527e.jpg`)
- `porasuna.com/apps/api/staticfiles/`
