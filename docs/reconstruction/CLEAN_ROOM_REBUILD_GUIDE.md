# PORASUNA — Clean-Room Rebuild Blueprint (`CLEAN_ROOM_REBUILD_GUIDE.md`)

> **Objective:** Complete 9-stage step-by-step blueprint allowing an independent engineering team or AI agent to recreate the entire existing PORASUNA system cleanly from an empty repository.  
> **Target Scope:** Matches live implemented **Book-Selling E-Commerce, DRM Reader, Manual MFS/QR, Ledger & Marketing** platform (`5` Django apps, `50` models, `353` endpoints, `78` frontend routes/layouts). Note **Digital & Smart Meter** is tracked separately in [`DIGITAL_SMART_METER.md`](./DIGITAL_SMART_METER.md) (`Not Implemented` / requires Product Owner specs before Stage 5 addition).

---

## Stage 1 — Repository & Monorepo Foundation
- **Prerequisites:** Python `3.12+`, Node.js `20.x`, Git.
- **Exact Tasks:**
  1. Initialize `porasuna.com/{apps/api,apps/web,deploy,docs}` directory tree and root `.gitignore`, `.env.example`, `.github/workflows/ci.yml`.
  2. Create `apps/api/requirements.txt` (`django>=5.1.0,<7.0.0`, `django-ninja>=1.3.0`, `uvicorn[standard]`, `psycopg2-binary`, `redis`, `arq`, `pyjwt`, `argon2-cffi`, `cryptography`, `httpx`, `requests`, `edge-tts`, `weasyprint`, `pillow`, `boto3`).
  3. Configure `apps/api/config/settings/{base,dev,test,prod}.py`: enforce `AUTH_USER_MODEL = 'users_auth.User'`, `Argon2PasswordHasher`, `CONN_MAX_AGE = 0`, `bn-bd` + `Asia/Dhaka`, and production secret/bKash guards in `prod.py`.
  4. Initialize Next.js `15.1` (`output: "standalone"`) + React `19` + TypeScript `5.7` + Tailwind CSS `3.4` inside `apps/web/`.
- **Acceptance Criteria:** `python manage.py check --settings=config.settings.test` and `npx tsc --noEmit` return exit code `0`.

## Stage 2 — Infrastructure & Containers (`deploy/`)
- **Prerequisites:** Docker + Docker Compose v2.
- **Exact Tasks:**
  1. Author `deploy/Dockerfile.api` (`python:3.12-slim` + Cairo/Pango/Noto libs) and `deploy/Dockerfile.web.prod` (multi-stage standalone Next runner).
  2. Author `deploy/caddy/Caddyfile` (HTTP/3, HSTS, CSP, proxy `/api/*`, `/admin*`, `/static/*`, `/media/*`, `/health/*` -> `api:8000`, everything else -> `frontend:3000`).
  3. Author `deploy/docker-compose.prod.yml` (`caddy`, `frontend`, `api`, `worker`, `pdf-worker`, `db` Postgres 16, `redis` 7 AOF) **plus explicit host/named persistent volumes** for `/app/data/ebook_storage`, `/app/data/payment_qr_vault`, and `/app/media`.
- **Acceptance Criteria:** `docker compose -f deploy/docker-compose.prod.yml config` parses cleanly; `db` and `redis` reach healthy states.

## Stage 3 — Core Platform & Relational Database Schema (`50` Models)
- **Prerequisites:** Stage 1 & 2.
- **Exact Tasks:** Implement models & generate migrations in exact dependency order (`DATABASE_SCHEMA.md` & `DATABASE_MIGRATION_HISTORY.md`):
  1. `core_platform` (`3` models): `TransactionalOutboxEvent`, `AuditLog`, `PlatformSetting`.
  2. `users_auth` (`9` models): `Role`, `User` (`UUID` PK, `Lower('email')` unique constraint, `token_version`, `totp_secret`), `UserRole`, `UserDevice`, `UserSession`, `GlobalAuthSetting`, `OTPVerification`, `StaffProfile`, `SupportDeviceResetAudit`.
  3. `ebooks` (`12` models): `EBookCategory`, `EBookAuthor`, `EBook`, `EBookFile`, `StorageConnection`, `BookEntitlement`, `ReadingProgress`, `EBookCombo`, `EBookBookmark`, `EBookStudyNote`, `DailyReadingActivity`, `UserReaderPreference`.
  4. `commerce` (`24` models): `Order`, `OrderItem`, `PaymentReceivingAccount`, `PaymentReceivingAccountPeriod`, `PaymentQRCode`, `Payment`, `Invoice`, `Refund`, `Coupon`, `CouponReservation`, `CouponUsage`, `ReferralPartner`, `ReferralClick`, `UserReferralAttribution`, `PartnerPayout`, `CommissionRecord`, `CommissionAdjustment`, `Account`, `FinancialPeriod`, `JournalEntry`, `JournalLine` (`debit/credit` constraints), `SettlementBatch`, `SettlementStatementRow`, `RiskAlert`.
  5. `marketing` (`2` models): `MarketingCampaign`, `MarketingEvent`.
- **Acceptance Criteria:** `python manage.py migrate` succeeds cleanly on both SQLite and PostgreSQL 16; `seed_porasuna` seeds admin/customer roles, demo accounts, and storage definitions.

## Stage 4 — Core Backend Middleware, Security & Storage
- **Exact Tasks:**
  1. Build `envelopes.py`, `exceptions.py`, `network.py` (`get_trusted_client_ip` respecting `TRUSTED_PROXY_IPS`), `tokens.py` (HS256 JWT + `expected_type` + TOTP), `idempotency.py`, `rate_limit.py`, and the 8 middlewares in `core_platform/middleware.py`.
  2. Build `core_platform/storage/{base,factory,server_storage,google_drive}.py` (`0o600` local vault + path containment + Google Drive Service Account) and `core_platform/{outbox,cms_settings,health}.py`.
  3. Build `config/urls.py` & `config/api.py` (`NinjaAPI` + exception handlers).
- **Acceptance Criteria:** `/api/v1/health`, `/api/v1/ready`, rate limits (`429`/`503` fail-closed), idempotency replay/conflict (`409`), and outbox creation pass tests.

## Stage 5 — Business Domain Services & APIs (`353` Endpoints)
- **Exact Tasks:**
  1. **IAM (`users_auth` — 107 EPs):** Argon2 auth, OTP-gated registration, OTP verification (`select_for_update` + `hmac.compare_digest`), Smart Device Lock (`acquire_redis_lock`, `409` pending swap, monthly quota), refresh rotation + reuse detection, TOTP, hardened Google/Facebook OAuth, and 8 modular routers enforcing 17-capability RBAC + CSRF on non-Bearer cookie requests.
  2. **E-Books & Reader (`ebooks` — 80 EPs):** Catalog/Combo APIs, 150MB upload/5MB cover byte-sniffed pipelines, 900s stream tokens, AES-256-GCM `/cipher-stream`, HTTP 206 `/read-stream`, `/sample-stream`, progress/bookmarks/notes/streaks, bilingual Edge TTS & Hybrid Gemini/`smart-local` reader modes. **Do NOT include any visible or hidden watermarks** (clean output strictly enforced).
  3. **Commerce, MFS, Ledger & Affiliates (`commerce` — 115 EPs):** `GatewayRegistry` (`bkash`, `nagad`, 4 `ManualMfsGatewayAdapter` slots, `sslcommerz` stub), `ManualPaymentAccountService` (forbidding helpline `01570263959`), `PaymentQrService` (`120..1600px` EXIF-stripped QR vault), `FraudMonitoringService`, `OrderFulfillmentService.fulfill_order` & `refund_order`, 17-account 4-digit double-entry ledger (`accounting.py`), CSV settlement reconciliation (`reconciliation.py`), 30-day referral & 7-day commission lifecycle (`commission_services.py`).
  4. **Marketing (`marketing` — 21 EPs):** SHA-256 PII hashing, `order.id` deduplication across Meta CAPI v19.0 & GA4, campaign spend vs revenue ROAS analytics.
  5. *(Digital & Smart Meter Domain)*: Left blank intentionally pending Product Owner requirements (`DIGITAL_SMART_METER.md`).
- **Acceptance Criteria:** Full Django suite passes (`158/158` OK) covering all domain endpoints and security invariants.

## Stage 6 — Frontend Next.js 15 Application (`78` Routes, `102` Modules)
- **Exact Tasks:**
  1. Wire root providers (`LanguageProvider`, `PlatformSettingsProvider`, `AuthProvider`, `PurchasedBooksProvider`) and `PorasunaApiClient` (`api-client.ts` with singleton 401 refresh lock & `sessionStorage`/`localStorage` `remember_me` split) + edge `/dashboard` middleware guard.
  2. Build **Adaptive Navbar** (`Header.tsx`, `useAdaptiveNavbar.ts`, `NavMoreMenu.tsx`) using `ResizeObserver` to compress links and overflow smoothly without horizontal scroll.
  3. Build Storefront (`/`), Catalog (`/ebooks/[slug]`), Combos (`/combos/[slug]` with Coupon box), Responsive 2-column Desktop / 1-column Mobile Cart (`/cart`) with enlarged scannable QR displays & isolated MFS channels, Auth pages (`/login` with `DeviceSwapModal`), Library (`/library`), Orders (`/orders`), Devices (`/devices`), Referral Landing (`/ref/[code]`).
  4. Build Secure Reader (`/read/[id]`, `CanvasReader` + vendored `public/pdfjs`, `HtmlReader` + Paged.js, synchronous `DrmPrivacyCurtain`, WebCrypto `/cipher-stream` decryption, IndexedDB `offline-vault.ts`, `AudioTtsBar`). Ensure zero watermark overlays are rendered (`ReaderWatermarkOverlay` omitted/clean).
  5. Build Admin Operations Studio (`/dashboard/**`), specifically ensuring MFS activation/reactivation modals await API responses before closing and refresh server state.
- **Acceptance Criteria:** `npx tsc --noEmit` exits `0`; `npm run test:unit` passes `4/4`; `npm run build` produces `.next/standalone`.

## Stage 7 — Asynchronous Background Workers (`workers/`)
- **Exact Tasks:** Configure `workers/high_priority.py` (`process_outbox_task` 5m cron, async OTP dispatch, auth pruning cron, twice-daily commission maturation) and `workers/bulk_evaluation.py` (`backfill_ledger_task`, `reconcile_pending_payments_task`). Ensure graceful sync fallback when `USE_ASYNC_ARQ_WORKER=False`.
- **Acceptance Criteria:** Worker processes start against Redis without error and execute outbox / maturation tasks idempotently.

## Stage 8 — Automated Testing & Security Verification
- **Exact Tasks:** Implement `apps/*/tests.py`, `apps/web/tests/payment-logic.test.ts`, and Playwright specs (`auth.spec.ts`, `manual-payment.spec.ts`) checking all payment dialog states, QR scannability/isolation, viewport alignment (`360px` to `1920px`), RBAC denial tests, ledger balancing, and DRM token expiration/fingerprint locks.
- **Acceptance Criteria:** CI pipeline (`.github/workflows/ci.yml`) green across backend and frontend jobs + E2E specs passing against running servers.

## Stage 9 — Production Hardening, Launch & Operations
- **Exact Tasks:** Set `.env.production` secrets (`prod.py` assertions enforced), mount persistent storage volumes, run `migrate --settings=config.settings.prod` & `collectstatic`, boot 7 containers via `deploy/docker-compose.prod.yml`, verify `/api/v1/ready`, schedule Postgres dumps & vault backups, and seed initial Super Admin / payment channels.
- **Acceptance Criteria:** HTTPS/HTTP3 responds via Caddy with HSTS/CSP active; `/api/v1/ready` returns `200`; live bKash/MFS checkout, reader delivery, and ledger journal posting verified end-to-end.
