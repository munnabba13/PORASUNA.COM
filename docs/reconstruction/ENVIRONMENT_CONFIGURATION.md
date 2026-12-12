# PORASUNA — Environment & Runtime Configuration Reference (`ENVIRONMENT_CONFIGURATION.md`)

> **Verified Total:** **78 Environment Variables** scanned directly across `porasuna.com/apps/api`, `porasuna.com/apps/web`, and `porasuna.com/deploy` (`scratch/env_vars_dump.json`).  
> **Security Rule:** Zero live secret values, API keys, or production `.env.production` values appear in this specification. Sanitized placeholders (`<replace_me>`) only.

---

## 1. Software & Toolchain Baseline

| Layer | Version / Requirement (Verified in Code / CI) | Source |
| :--- | :--- | :--- |
| **Python Runtime** | `3.12+` (`python:3.12-slim` container, GitHub Actions `3.12`) | `deploy/Dockerfile.api`, `.github/workflows/ci.yml` |
| **Django & Ninja** | `django>=5.1.0,<7.0.0`, `django-ninja>=1.3.0`, `uvicorn[standard]>=0.30.0` | `apps/api/requirements.txt` |
| **Node.js & Package Manager** | Node `20` LTS (`node:20-alpine`), `npm` (`package-lock.json` present; no `pnpm`/`yarn`) | `deploy/Dockerfile.web.prod`, `.github/workflows/ci.yml` |
| **Next.js & React** | `next ^15.1.0`, `react ^19.0.0`, `typescript ^5.7.2`, `tailwindcss ^3.4.16` | `apps/web/package.json` |
| **Database** | PostgreSQL `16-alpine` (PgBouncer `edoburu/pgbouncer:v1.22.1` in dev; SQLite fallback in dev/test) | `deploy/docker-compose.*.yml`, `config/settings/{dev,test}.py` |
| **Cache & Queue** | Redis `7-alpine` (`AOF` + `volatile-lru`), Python `arq>=0.26.0` | `deploy/docker-compose.prod.yml`, `requirements.txt` |
| **Reverse Proxy** | Caddy `2.8-alpine` (HTTP/3 QUIC, Let's Encrypt TLS) | `deploy/caddy/Caddyfile` |
| **Host OS Assumptions** | Linux containers (`Ubuntu` VPS prod / Coolify / `ubuntu-latest` CI); local Windows 11 scripts (`run_local.ps1` / `.bat`) supported | `.github/workflows/ci.yml`, `run_local.ps1` |

---

## 2. Complete Inventory of All 78 Environment Variables

### 2.1 Core Django, Security & Networking (`14` Vars)

| Variable | Req (Prod) | Default / Format | Service / Used In | Sensitivity |
| :--- | :---: | :--- | :--- | :---: |
| `ENVIRONMENT` | Yes | `"production"` / `"development"` | `base.py`, `prod.py`, `commerce/{api,services}.py`, `cms_settings.py` | Internal |
| `DJANGO_ENV` | Optional | `"production"` alias for `ENVIRONMENT` | `base.py`, `prod.py`, `commerce/*`, `cms_settings.py` | Internal |
| `DJANGO_SETTINGS_MODULE` | Yes | `config.settings.prod` (prod) / `dev` / `test` | `docker-compose.prod.yml`, `users_auth/services.py` | Internal |
| `DJANGO_DEBUG` | Optional | `'True'` in `base.py` (overridden `DEBUG=False` in `prod.py`) | `config/settings/base.py` | Internal |
| `DEBUG` *(template)* | Note | Used in `.env.example` (note `base.py` reads `DJANGO_DEBUG`) | `.env.example` | Internal |
| `SECRET_KEY` | **Yes** | `>= 32` random chars; default placeholder rejected by `prod.py` | `base.py`, `test.py`, `prod.py` | **Secret** |
| `ALLOWED_HOSTS` | Yes | Comma-separated hostnames | `base.py` | Internal |
| `TRUSTED_PROXY_IPS` | Yes | Comma-separated proxy IPs/CIDRs (`127.0.0.1,::1,...`) | `base.py`, `core_platform/network.py` | Security |
| `CORS_ALLOWED_ORIGINS` | Yes | Comma-separated HTTPS origins | `base.py`, `middleware.py` | Security |
| `CSRF_TRUSTED_ORIGINS` | Yes | Comma-separated HTTPS origins | `base.py` | Security |
| `SECURE_SSL_REDIRECT` | Prod | `'True'` (`False` in `test.py`) | `prod.py`, `test.py` | Security |
| `SESSION_COOKIE_SECURE` | Prod | `'True'` | `prod.py` | Security |
| `CSRF_COOKIE_SECURE` | Prod | `'True'` | `prod.py` | Security |
| `SECURE_HSTS_SECONDS` | Prod | `'31536000'` | `prod.py` | Security |
| `TESTING` | CI/Test | `'1'` / `'True'` (set by CI & `test.py`) | `test.py`, `prod.py`, `tokens.py`, `commerce/*`, `users_auth/*` | Internal |

*(Note: Notice `.env.example` uses `DEBUG=...` while `config/settings/base.py:13` reads `DJANGO_DEBUG`; `prod.py` always forces `DEBUG = False` regardless.)*

### 2.2 PostgreSQL Database & Redis / ARQ (`14` Vars)

| Variable | Req (Prod) | Default / Format | Service / Used In | Sensitivity |
| :--- | :---: | :--- | :--- | :---: |
| `DB_ENGINE` | Optional | `django.db.backends.postgresql` | `base.py`, `dev.py`, `test.py` | Internal |
| `DB_NAME` | **Yes** | e.g. `porasuna_prod_db` | `base.py`, `docker-compose.*.yml` | Internal |
| `DB_USER` | **Yes** | e.g. `porasuna_admin` | `base.py`, `docker-compose.*.yml` | Internal |
| `DB_PASSWORD` | **Yes** | Strong DB password | `base.py`, `docker-compose.*.yml` | **Secret** |
| `DB_HOST` | **Yes** | `db` (Docker prod) / `127.0.0.1` | `base.py` | Internal |
| `DB_PORT` | Optional | `5432` (direct Postgres) / `6432` (PgBouncer) | `base.py` | Internal |
| `USE_SQLITE` | Must be `False` | `False` (`True` forbidden in `prod.py`) | `dev.py`, `test.py`, `prod.py` | Internal |
| `REDIS_URL_CACHE` | Yes | `redis://redis:6379/0` | `base.py`, `workers/high_priority.py` | Security |
| `REDIS_URL_QUEUE` | Optional | Dedicated ARQ Redis DSN (`redis://...`) | `workers/high_priority.py` | Security |
| `REDIS_URL` | Optional | Fallback Redis DSN for workers | `workers/high_priority.py` | Security |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_QUEUE_DB` | Optional | Host/port/`1` fallback if DSN omitted | `workers/high_priority.py` | Internal |
| `REDIS_PASSWORD` | Prod Recommended | Password injected into Redis & ARQ | `base.py`, `workers/high_priority.py`, `docker-compose.prod.yml` | **Secret** |
| `USE_LOCMEM_CACHE` | Dev/Test | `False` in prod (`True` fallback in `dev.py`/`test.py`) | `dev.py`, `test.py` | Internal |
| `USE_ASYNC_ARQ_WORKER` | Prod Async | `'False'` default (`'True'` to offload OTP/outbox to ARQ) | `workers/high_priority.py` | Internal |

### 2.3 Payment Gateways & QR Storage (`16` Vars)

| Variable | Req (Prod) | Default / Format | Service / Used In | Sensitivity |
| :--- | :---: | :--- | :--- | :---: |
| `BKASH_SIMULATED` | **Must be `False`** | `'False'` in prod (`prod.py` aborts startup if `True`) | `base.py`, `prod.py` | Security |
| `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD` | If bKash live | Live merchant tokenized credentials (sandbox defaults rejected by `prod.py`) | `base.py`, `prod.py` | **Secret** |
| `BKASH_BASE_URL` | If bKash live | Tokenized checkout URL | `base.py` | Config |
| `BKASH_CALLBACK_URL` | If bKash live | `https://porasuna.com/pay/callback` | `base.py` | Config |
| `BKASH_WEBHOOK_SECRET`, `PAYMENT_WEBHOOK_SECRET` | Recommended | HMAC-SHA256 shared secrets | `base.py`, `commerce/api.py` | **Secret** |
| `PAYMENT_CALLBACK_ALLOWED_ORIGINS` | Yes | Allowed redirect callback origins | `base.py` | Security |
| `PAYMENT_QR_STORAGE_PATH` | Optional | Private disk directory (default `data/payment_qr_vault`) | `commerce/qr_service.py` | Internal |
| `NAGAD_MERCHANT_ID`, `NAGAD_PRIVATE_KEY`, `NAGAD_SIMULATED` | Optional | Live/sim Nagad online config (`False` default sim) | `manual_payments.py`, `gateways/nagad.py` | **Secret** |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWD` | Optional (Stub) | Checked by `sslcommerz_stub.py` | `gateways/sslcommerz_stub.py` | **Secret** |

### 2.4 Storage, Auth, OAuth, Bot Shield, Email, SMS, AI/TTS & Marketing (`28` Vars)

| Variable Group | Exact Variable Names | Used In | Sensitivity |
| :--- | :--- | :--- | :---: |
| **Private Book Storage** | `EBOOK_STORAGE_PATH`, `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_SERVICE_ACCOUNT_FILE`, `GOOGLE_SERVICE_ACCOUNT_JSON` | `storage/{server_storage,google_drive}.py` | **Secret** (JSON/File) |
| **OAuth & Turnstile** | `GOOGLE_OAUTH_CLIENT_ID`, `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | `users_auth/{routers/auth,services}.py`, `base.py` | **Secret** (`SECRET*`) |
| **Email / SMTP** | `EMAIL_BACKEND`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `DEFAULT_FROM_EMAIL` | `base.py` (console fallback if `EMAIL_HOST` unset/localhost) | **Secret** (`PASSWORD`) |
| **SMS Gateway** | `SMS_PROVIDER` (`console`/`greenweb`/`ssl_wireless`), `GREENWEB_SMS_TOKEN`, `SSL_SMS_API_TOKEN`, `SSL_SMS_SID`, `SSL_SMS_DOMAIN` | `base.py`, `users_auth/sms.py` | **Secret** (tokens) |
| **Marketing Analytics** | `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, `META_ACCESS_TOKEN`, `GA4_MEASUREMENT_ID`, `GA4_API_SECRET` | `base.py` (`META_ACCESS_TOKEN` alias checked before `META_CAPI_ACCESS_TOKEN`) | **Secret** |
| **Reader AI / Study Modes** | `GEMINI_API_KEY`, `GEMINI_TTS_MODEL` | `ebooks/reader_modes_service.py` (optional; falls back to `smart-local`) | **Secret** |

### 2.5 Next.js Frontend Public Variables (`4` Vars + `NODE_ENV`/`PORT` Container Env)

| Variable | Purpose | Locations Referenced | Sensitivity |
| :--- | :--- | :--- | :---: |
| `NEXT_PUBLIC_API_URL` | Backend REST base URL (`http://localhost:8000/api/v1` local; `/api/v1` prod Caddy) | `api-client.ts`, `reader-drm.ts`, `SamplePreviewViewer.tsx`, dashboard types, `docker-compose.prod.yml` | Public |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google Sign-In client ID | `social-auth-buttons.tsx` + backend `users_auth` | Public |
| `NEXT_PUBLIC_FACEBOOK_APP_ID` | Facebook Login SDK App ID | `social-auth-buttons.tsx` + backend `users_auth` | Public |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile widget key | `login-form.tsx` | Public |

*(Legacy Note: `.env.example` also lists deprecated/unreferenced vars such as `REDIS_URL_EXAM`, `ARQ_QUEUE_*`, `JWT_*`, `NAGAD_PUBLIC_KEY`, `NAGAD_BASE_URL`, `R2_*`, `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_META_PIXEL_ID` which do not have active code reads in the 78 runtime env references above.)*

---

## 3. Sanitized Environment Profile Template

```dotenv
# Production Sanitized Reference (Never commit secrets)
ENVIRONMENT=production
DJANGO_SETTINGS_MODULE=config.settings.prod
SECRET_KEY=<64-char-random-cryptographic-secret>
ALLOWED_HOSTS=porasuna.com,www.porasuna.com,api.porasuna.com
TRUSTED_PROXY_IPS=172.16.0.0/12,127.0.0.1,::1
CORS_ALLOWED_ORIGINS=https://porasuna.com,https://www.porasuna.com
CSRF_TRUSTED_ORIGINS=https://porasuna.com,https://www.porasuna.com

DB_ENGINE=django.db.backends.postgresql
DB_NAME=porasuna_prod_db
DB_USER=porasuna_admin
DB_PASSWORD=<strong-db-password>
DB_HOST=db
DB_PORT=5432
USE_SQLITE=False

REDIS_URL_CACHE=redis://redis:6379/0
REDIS_URL_QUEUE=redis://redis:6379/1
REDIS_PASSWORD=<strong-redis-password>
USE_LOCMEM_CACHE=False
USE_ASYNC_ARQ_WORKER=True

BKASH_SIMULATED=False
BKASH_APP_KEY=<live-app-key>
BKASH_APP_SECRET=<live-app-secret>
BKASH_USERNAME=<live-username>
BKASH_PASSWORD=<live-password>
BKASH_BASE_URL=https://tokenized.pay.bka.sh/v1.2.0-beta
BKASH_CALLBACK_URL=https://porasuna.com/pay/callback
BKASH_WEBHOOK_SECRET=<strong-hmac-secret>
PAYMENT_WEBHOOK_SECRET=<strong-hmac-secret>
PAYMENT_CALLBACK_ALLOWED_ORIGINS=https://porasuna.com,https://www.porasuna.com

EBOOK_STORAGE_PATH=/data/ebook_storage/vault
PAYMENT_QR_STORAGE_PATH=/data/payment_qr_vault
NEXT_PUBLIC_API_URL=/api/v1
```
