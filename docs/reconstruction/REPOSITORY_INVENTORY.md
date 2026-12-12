# PORASUNA — Complete Repository Inventory (`REPOSITORY_INVENTORY.md`)

> **Workspace Root:** `E:\PORASUNA`  
> **Git Repository Root:** `E:\PORASUNA\porasuna.com`  
> **Total Non-Build Workspace Files Scanned:** `2,740` (including `2,029` local e-book vault files, `187` vendored `pdfjs` static assets, and `130` collected Django admin static assets; source code + documentation + deploy configs comprise ~`394` authored files)

---

## 1. Git Repository Baseline & Pre-Reconstruction State

Git history in `E:\PORASUNA\porasuna.com` preserves **5 commits** on the initial LMS scaffolding/documentation wave (`2026-11-13`), followed by extensive uncommitted application development that built the live 5-app digital e-book & commerce platform:

- **Historical Commits (all dated `2026-11-13`):**
  - `213b45e` — `feat(core): initialize PORASUNA monorepo scaffolding (Phase 0)`
  - `1088fa1` — `feat(docs): integrate 7 core critical technical fixes across PRD, Architecture & Plan`
  - `6927a3a` — `feat(frontend-arch): integrate Section 15 (Dynamic-by-Data Frontend Architecture) & PRD Module 16`
  - `7734859` — `fix(arch/prd): resolve all 15 critique points across architecture, PRD, docker and plan`
  - `9708500` — `feat(arch/prd): integrate Sonnet 5.5 architectural critique & innovative business features`
- **Working Tree State Before Reconstruction Documentation:**
  - `13` Modified (`M`), `35` Deleted (`D`, removing legacy `apps/academics`, `apps/exams`, `apps/finance`, `apps/notifications`, root SQL/doc mirrors, and old tests), and `72` Untracked (`??`, representing the active 5-app backend, Next.js frontend routes/components, Caddy/Docker deploy updates, and Playwright/node unit tests).
  - Zero code/runtime files were altered during this documentation reconstruction phase.

---

## 2. Top-Level Workspace Map (`E:\PORASUNA\`)

| Path | Role & Architectural Purpose | Relationship to Other Components |
| :--- | :--- | :--- |
| `.github/workflows/ci.yml` | GitHub Actions CI pipeline | Runs Django `check --deploy` + `migrate` (`config.settings.test`) and Next.js `npx tsc --noEmit` + `npm run build` on push/PR to `main`/`master`/`develop`. |
| `.vscode/settings.json` | Root editor settings | Workspace formatting/Python interpreter hints. |
| `run_local.ps1`, `run_local.bat` | Windows native local dev launchers | Starts Django `runserver 0.0.0.0:8000 --settings=config.settings.dev` alongside `npm run dev` on port `3000`. |
| `porasuna.com/` | Canonical application monorepo & Git root | Houses backend (`apps/api`), frontend (`apps/web`), infra (`deploy/`), documentation (`docs/`), and env templates. |
| `porasuna.com/.env.example` | Sanitized environment template (117 lines) | Documents baseline env vars (note: contains legacy `REDIS_URL_EXAM` and some stale comments documented in [`ENVIRONMENT_CONFIGURATION.md`](./ENVIRONMENT_CONFIGURATION.md)). |
| `porasuna.com/.env.production` | Production deployment env file | **Confidential — excluded from documentation exposure.** |
| `porasuna.com/.dockerignore`, `.gitignore` | Build & VCS exclusion rules | Excludes caches, local SQLite DB, virtual environments, secrets, build output. |

---

## 3. Backend Monolith Architecture (`porasuna.com/apps/api/`)

The backend uses **Django** (`>=5.1.0,<7.0.0` in `requirements.txt`) + **Django Ninja** (`>=1.3.0`) under **Uvicorn ASGI** (`config/asgi.py`), with split settings in `config/settings/{base,dev,test,prod}.py`.

### 3.1 Configuration & Entrypoints (`apps/api/config/` & root helpers)

| Path | Responsibility |
| :--- | :--- |
| `apps/api/manage.py` | Standard Django CLI entrypoint (`migrate`, `test`, management commands). |
| `apps/api/config/settings/base.py` | Shared settings: 5 `INSTALLED_APPS`, custom middleware stack (`SimpleCorsMiddleware` -> `RequestIdMiddleware` -> `DualAuthMiddleware` -> `DeviceFingerprintMiddleware` -> `RateLimiterMiddleware` -> `IdempotencyMiddleware` -> `ReferralCookieMiddleware` -> `UTMAttributionMiddleware`), `AUTH_USER_MODEL = 'users_auth.User'`, Argon2id password hasher, PgBouncer `CONN_MAX_AGE = 0`, `bn-bd` + `Asia/Dhaka`, bKash/SMTP/SMS/Redis defaults. |
| `apps/api/config/settings/dev.py` | Enables `DEBUG = True`, SQLite fallback (`USE_SQLITE=True`), and `LocMemCache` fallback (`USE_LOCMEM_CACHE=True`). |
| `apps/api/config/settings/test.py` | CI & test suite settings (`TESTING = True`, SQLite + `LocMemCache`, console SMS, locmem email, `SECURE_SSL_REDIRECT = False`). |
| `apps/api/config/settings/prod.py` | Hardened production checks: forbids default/short `SECRET_KEY`, forbids SQLite, enforces `BKASH_SIMULATED=False` and rejects sandbox placeholder credentials, configures HSTS + proxy SSL header. |
| `apps/api/config/urls.py` | Root URL dispatcher: `admin/`, `api/v1/` (Ninja API), `health/ready`, `health/live`, and dev static/media serving. |
| `apps/api/config/api.py` | Instantiates `NinjaAPI(title="PORASUNA API", version="1.0.0", docs_url="/docs")`, global exception handlers (`PorasunaException`, `ValidationError`, `Http404`, generic `Exception` masking tracebacks when `DEBUG=False`), and mounts the 5 domain routers. |
| `apps/api/config/asgi.py`, `wsgi.py` | ASGI (`uvicorn`) and WSGI entrypoints. |
| `apps/api/core_platform/__init__.py` | Compatibility symlink/import shim aliasing `apps.core_platform` for legacy imports (`from core_platform...` used in `middleware.py`). |
| `apps/api/requirements.txt` | Python dependency manifest (50 lines): Django, Django Ninja, Uvicorn, psycopg2-binary, redis, arq, pydantic, pyjwt, argon2-cffi, cryptography, httpx, requests, edge-tts, weasyprint, pillow, boto3, django-storages, pytest/ruff/black. *(Note: `google-genai` / `pypdf` / `reportlab` are optionally imported at runtime if installed; see disrepancies.)* |
| `apps/api/assets/fonts/` | Local font files (e.g., `Hind Siliguri` for rendering / PDF). |
| `apps/api/templates/admin/` | Custom Django Admin template overrides (2 files). |
| `apps/api/data/ebook_storage/` | Default local private e-book storage root (`2,029` runtime vault files; must never be served statically). |
| `apps/api/data/payment_qr_vault/` | Isolated private vault storing uploaded Personal/Merchant bKash & Nagad QR posters. |

### 3.2 Domain App 1: `apps/api/apps/core_platform/` (36 source/migration files, 3 models, 30 endpoints)

| File / Subpackage | Architectural Responsibility |
| :--- | :--- |
| `models.py` | `TransactionalOutboxEvent`, `AuditLog`, `PlatformSetting` (public & private JSON config store). |
| `api.py` | 30 endpoints: `/health`, `/health/live`, `/ready`, `/health/ready`, `/admin/system/health`, `/public/settings`, CMS CRUD for settings, hero slides, announcements, stats counters, navbar, footer, payment gateways CMS metadata, audit log query & CSV export (with formula-injection `_csv_safe` guard), outbox admin controls. |
| `cms_settings.py` | Canonical defaults and validators (`validate_hero_slides_setting`, hex colors, schedule windows, live stat aggregation from ORM). |
| `envelopes.py`, `exceptions.py` | Universal response envelope builders (`success: true/false`, `meta`, `error`) and structured `PorasunaException` hierarchy + Bengali error messages. |
| `middleware.py` | 8 custom middlewares: CORS (strictly honoring `CORS_ALLOWED_ORIGINS`), `X-Request-Id`, `DualAuthMiddleware` (`Bearer` + cookie), `DeviceFingerprintMiddleware`, `RateLimiterMiddleware` (tier + sensitive fail-closed rate limits), `IdempotencyMiddleware` (24h cached replay + `409` conflict + `IN_PROGRESS` lock), referral cookie capture (`porasuna_ref`), UTM attribution cookie capture. |
| `idempotency.py`, `rate_limit.py` | Redis/LocMem backing engines for `IdempotencyManager` and sliding-window `RateLimiter`. |
| `tokens.py`, `network.py`, `qr.py`, `media.py` | HMAC/HS256 JWT signing/verification with `expected_type` + TOTP helpers, trusted-proxy IP extraction, QR generation helpers, `resolve_media_url`. |
| `health.py`, `outbox.py` | Readiness/deep-health probes (DB, cache, storage) and transactional outbox dispatcher (`ORDER_PURCHASE_COMPLETED`, `ORDER_REFUND_COMPLETED`, `USER_DEVICE_SWAPPED`, retry scheduling). |
| `storage/{base,factory,google_drive,server_storage}.py` | Dual storage abstraction (`StorageProvider` ABC, 64KB chunked streaming, Google Drive v3 Service Account adapter, private local vault with `0o600` & path traversal guard). |
| `management/commands/` | 5 management commands: `seed_porasuna.py` (canonical E-book platform seeder), `setup_test_accounts.py`, `process_outbox.py`, plus legacy `seed_master_data.py` (broken imports to removed `apps.finance`/`apps.cms`) and `apply_db_objects.py` (references external `database/schema.sql`). |

### 3.3 Domain App 2: `apps/api/apps/users_auth/` (27 files + routers/, 9 models, 107 endpoints)

| File / Subpackage | Architectural Responsibility |
| :--- | :--- |
| `models.py` | `Role`, `User` (`UUID` PK, email/phone unique lowercase constraint, `token_version`, `totp_secret`), `UserRole`, `UserDevice`, `UserSession`, `GlobalAuthSetting` (OTP policy, device reset policy, dynamic RBAC capability map), `OTPVerification`, `StaffProfile`, `SupportDeviceResetAudit`. |
| `services.py` | Core auth business logic (`AuthService`, `DeviceService`, `OTPService`, `PasswordResetService`), BD phone normalization (`+8801XXXXXXXXX`), Redis device lock, `token_version` durable revocation. |
| `email.py`, `sms.py` | SMTP email OTP & security/refund templates; Greenweb / SSL Wireless SMS providers with console fallback. |
| `api.py` + `routers/` | Modular router facade mounting 8 sub-routers: `shared.py` (997 lines: `get_auth_user` enforcing `expected_type="access"` + CSRF on cookies + 17-capability RBAC matrix), `auth.py` (27), `admin_users.py` (9), `admin_otp.py` (12), `admin_devices.py` (8), `admin_sessions.py` (10), `admin_resets.py` (7), `admin_roles.py` (16), `admin_staff_groups.py` (18). |

### 3.4 Domain App 3: `apps/api/apps/ebooks/` (20 files, 12 models, 80 endpoints)

| File | Architectural Responsibility |
| :--- | :--- |
| `models.py` | `EBookCategory`, `EBookAuthor`, `EBook`, `EBookFile`, `StorageConnection`, `BookEntitlement`, `ReadingProgress`, `EBookCombo`, `EBookBookmark`, `EBookStudyNote`, `DailyReadingActivity`, `UserReaderPreference`. |
| `api.py` (3,575 lines) | 80 endpoints covering public catalog, combo bundles, file/cover uploads (`google_drive`/`server_local`), entitlement checks, 900s stream token generation, HTTP 206 byte-range `/read-stream`, AES-256-GCM `/cipher-stream`, sample preview slicing (`pypdf`), bookmarks, study notes, reading progress & daily streaks, reader mode script generation, Edge TTS synthesis, and admin CRUD. |
| `crypto_drm.py` | Ephemeral session AES-256-GCM key derivation + AAD-bound envelope builder; also contains legacy `stamp_html_forensic_watermark` and `stamp_pdf_forensic_watermark` functions (conflict with mandatory watermark-free policy documented in [`DRM_AND_READER_ARCHITECTURE.md`](./DRM_AND_READER_ARCHITECTURE.md)). |
| `reader_modes_service.py` | Hybrid Gemini AI (`GEMINI_API_KEY`) + deterministic local script synthesizer (`smart-local`) for `reading`, `teacher`, `dialogue`, and `revision` modes with 128-entry LRU cache. |
| `tts_service.py` | Bilingual Bangla/English segmentation (`edge-tts` neural voices) with 256-entry LRU cache. |

### 3.5 Domain App 4: `apps/api/apps/commerce/` (37 files + gateways/, 24 models, 115 endpoints)

| File / Subpackage | Architectural Responsibility |
| :--- | :--- |
| `models.py` (1,263 lines) | 24 models spanning Orders/Cart (`Order`, `OrderItem`, `Payment`, `Invoice`, `Refund`, `Coupon`, `CouponReservation`, `CouponUsage`), Partners/Commissions (`ReferralPartner`, `ReferralClick`, `UserReferralAttribution`, `CommissionRecord`, `CommissionAdjustment`, `PartnerPayout`, `CouponApplicableProduct`, `PartnerPayoutItem` — exact 24 listed in [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md)), Manual MFS & QR (`PaymentReceivingAccount`, `PaymentReceivingAccountPeriod`, `PaymentQRCode`), Double-Entry Ledger (`Account`, `FinancialPeriod`, `JournalEntry`, `JournalLine`), Reconciliation & Risk (`SettlementBatch`, `SettlementStatementRow`, `RiskAlert`). |
| `gateways/` | Pluggable gateway strategy: `base.py` (`PaymentGatewayAdapter` ABC + `GatewayCapabilities`), `registry.py` (`GatewayRegistry`), `bkash.py`, `nagad.py`, `manual_mfs.py` (parameterized Personal/Merchant bKash/Nagad), `sslcommerz_stub.py`. |
| `services.py` (1,675 lines) | Redis-cached cart, atomic checkout, coupon reservation hold, `BKashPaymentGateway` S2S token/create/execute/query/refund, `OrderFulfillmentService`. |
| `manual_payments.py` | Personal vs Merchant bKash & Nagad receiving-account lifecycle, historical period transitions, helpline separation (`01570263959` strictly blocked as a receiving account), TrxID validation. |
| `qr_service.py` | Image magic-byte (`PNG`/`JPG`/`WEBP`) & resolution validation (`120px`–`1600px`), EXIF stripping, lossless optimization, private `payment_qr_vault` storage & channel isolation. |
| `accounting.py`, `finance.py` | Double-entry Chart of Accounts (`1010`–`5100`), immutable posted `JournalEntry` + `JournalLine` creation (`SUM(debit)==SUM(credit)`), closed-period guard, backfill engine (`backfill_ledger`), P&L/trial balance/royalty/VAT aggregations, recovery queues, CSV/XLSX exports (`xlsx_export.py`). |
| `reconciliation.py`, `fraud.py`, `currency.py` | CSV settlement parser & discrepancy flagging (`MISSING_REMOTE`, `UNMATCHED_EXTERNAL`, `AMOUNT_MISMATCH`, `FEE_VARIANCE`, `DUPLICATE_ROW`), checkout velocity/duplicate-TrxID/fan-out fraud scoring, multi-currency FX snapshot conversion (`BDT` base). |
| `commission_api.py`, `commission_services.py` | 13 affiliate/referral/commission endpoints & 7-day cooling-off maturation + refund clawback service. |
| `api.py` | 102 core commerce, checkout, gateway, manual verification, refund, finance, ledger, reconciliation, QR & receiving-account endpoints. |

### 3.6 Domain App 5 & Workers (`apps/api/apps/marketing/`, `apps/api/workers/`)

| Path | Responsibility |
| :--- | :--- |
| `apps/marketing/models.py`, `services.py`, `api.py` (21 endpoints) | `MarketingCampaign`, `MarketingEvent`; Meta CAPI v19.0 & GA4 Measurement Protocol dispatcher with SHA-256 PII hashing and `event_id = str(order.id)` deduplication, ROAS/CPP attribution dashboards. |
| `apps/api/workers/high_priority.py` | ARQ `WorkerSettings` (`high_priority` queue): `process_outbox_task` (every 5 min), `send_otp_email_task`, `send_otp_sms_task`, `send_security_notification_task`, `cleanup_expired_auth_records_task` (every 6h), `mature_pending_commissions_task` (twice daily). |
| `apps/api/workers/bulk_evaluation.py` | ARQ `BulkWorkerSettings` (`bulk_evaluation` queue, named after legacy container slot `pdf-worker`): `backfill_ledger_task`, `reconcile_pending_payments_task`. |

---

## 4. Frontend Application Architecture (`porasuna.com/apps/web/`)

Built on **Next.js 15.1 (`output: "standalone"`) + React 19 + TypeScript 5.7 + Tailwind CSS 3.4**.

| Directory | File Count | Architectural Responsibility |
| :--- | :---: | :--- |
| `src/app/` | `78` routes/layouts (`80` files) | App Router storefront (`/`, `/ebooks`, `/ebooks/[slug]`, `/combos`, `/combos/[slug]`, `/cart`, `/library`, `/read/[id]`, `/orders`, `/devices`, `/profile`, `/ref/[code]`), auth pages (`/login`, `/register`, `/forgot-password`, `/verify-reset-otp`, `/reset-password`), legacy `/admin/**` redirects/views, and full Admin Operations Studio under `/dashboard/**`. |
| `src/components/` | `80` files | Modular UI suites: `layout/` (Adaptive Navbar, Footer, Announcement bar, Dynamic theme wrapper), `auth/` (Login, Register, OTP, Social, Device Swap), `reader/` (PDF `CanvasReader`, `HtmlReader`, `DrmPrivacyCurtain`, `ReaderWatermarkOverlay` no-op, TTS bar, study notes, rough pen), `ebooks/` (Catalog cards, Sample viewer, Combo purchase card), `commerce/` (Payment instructions, coupon box, checkout forms), `dashboard/` (Admin shell, QR poster & gateway controls, manual payment queue, accounting ledger, reconciliation, commissions, CMS editors, user/RBAC matrices), `ui/`. |
| `src/hooks/` | `7` hooks | `useReaderDrmShield`, `useReadingProgress`, `useReaderPreferences`, `useStudyTools`, `useOfflineBookVault`, audio/TTS hooks. |
| `src/lib/` | `15` modules | `api-client.ts` (401 refresh interceptor, request envelopes), `payment-config.ts`, `fingerprint.ts`, `offline-vault.ts` (WebCrypto AES-GCM + IndexedDB), `reader-auth.ts`, `redirect-utils.ts`, `theme-config.ts`. |
| `src/middleware.ts` | `1` | Edge cookie presence gate (`porasuna_logged_in`) redirecting unauthenticated `/dashboard/:path*` requests to `/login`. |
| `public/` | `193` files | `manifest.json`, `sw.js` (PWA Service Worker), app icons, and vendored Mozilla `pdfjs/` runtime worker/cmaps. |
| `tests/` & `e2e/` | `4` files | Node native unit tests (`payment-logic.test.ts` via `register-alias.mjs`) and Playwright E2E specs (`auth.spec.ts`, `manual-payment.spec.ts`). |

---

## 5. Deployment & Edge Infrastructure (`porasuna.com/deploy/`)

| File | Responsibility |
| :--- | :--- |
| `deploy/docker-compose.prod.yml` | 7-service production stack: `caddy`, `frontend`, `api`, `worker`, `pdf-worker`, `db` (`postgres:16-alpine`), `redis` (`redis:7-alpine`). |
| `deploy/docker-compose.dev.yml` | Local cluster compose: `postgres`, `pgbouncer`, `redis_cache`, legacy `redis_exam`, ARQ workers, `api`, `web`. |
| `deploy/caddy/Caddyfile` | Edge TLS (HTTP/3 QUIC), security headers (HSTS, CSP, `X-Frame-Options: SAMEORIGIN`), `/api/*`, `/admin*`, `/static/*`, `/media/*` -> `api:8000`; SSR -> `frontend:3000`. |
| `deploy/Dockerfile.api`, `Dockerfile.web`, `Dockerfile.web.prod` | Python 3.12-slim + WeasyPrint libs backend image; multi-stage Node 20 standalone Next.js production image. |
| `deploy/pgbouncer.ini`, `userlist.txt` | Transaction pooling (`pool_mode=transaction`, port `6432`, max `1,000` client connections / `100` pool size). |
