# PORASUNA — Complete System Architecture (`SYSTEM_ARCHITECTURE.md`)

> **Architecture Classification:** Unified Modular Monolith + Edge Reverse Proxy + Async Worker Stack  
> **Product Identity:** **PORASUNA** — Digital & Smart Meter (`Not Implemented`) and Book-Selling E-commerce Platform  
> **Verified Live Topology:** Next.js 15 SSR/PWA (`frontend`) + Django/Django Ninja ASGI (`api`) + PostgreSQL 16 + Redis 7 + Python ARQ (`worker`, `pdf-worker`) behind Caddy 2.8 HTTP/3 (`caddy`)

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph ClientTier ["Client Layer (Browser & PWA)"]
        WebDesktop["Next.js 15 Desktop Web\n(Catalog, Cart, Combos, Admin Dashboard)"]
        WebMobile["Next.js 15 Responsive Mobile / PWA\n(Offline IndexedDB AES-GCM Vault + sw.js)"]
    end

    subgraph EdgeTier ["Edge Reverse Proxy (deploy/caddy/Caddyfile)"]
        Caddy["Caddy 2.8 (Ports 80/443 HTTP/3 QUIC)\nHSTS, CSP, X-Frame-Options: SAMEORIGIN"]
    end

    subgraph FrontendTier ["Frontend Server (apps/web)"]
        NextSSR["Next.js 15.1 Standalone Node Server\nApp Router (78 routes/layouts) + edge middleware.ts"]
    end

    subgraph BackendTier ["Backend ASGI API Core (apps/api - Django + Ninja v1.0.0)"]
        MW["8-Stage Middleware Pipeline\nCORS -> RequestID -> DualAuth -> DeviceFP\n-> RateLimit -> Idempotency -> RefCookie -> UTMCookie"]
        CoreAPI["apps.core_platform (30 EPs)\nHealth, Public CMS, Outbox, Audit Logs, Dual Storage"]
        AuthAPI["apps.users_auth (107 EPs, 8 sub-routers)\nAuth, OTP, OAuth, TOTP, Device Lock, 17-Cap RBAC"]
        EbookAPI["apps.ebooks (80 EPs)\nCatalog, Combos, Stream/Cipher DRM, Progress, TTS/Modes"]
        CommAPI["apps.commerce (115 EPs)\nCart, Checkout, GatewayRegistry, MFS/QR, Ledger, Recon, Fraud, Referrals"]
        MktAPI["apps.marketing (21 EPs)\nCampaigns, Meta CAPI v19.0, GA4 MP, ROAS"]
    end

    subgraph WorkerTier ["Async Workers (apps/api/workers)"]
        ARQHigh["ARQ high_priority\nOutbox Cron (5m), OTP Email/SMS, Cleanup, Commission Maturation"]
        ARQBulk["ARQ bulk_evaluation (service: pdf-worker)\nLedger Backfill & Stale bKash S2S Recovery"]
    end

    subgraph DataAndExternal ["Data Stores, Private Vaults & External Integrations"]
        PG[(PostgreSQL 16 / SQLite Dev\n50 Models, 35 Migrations\nPgBouncer Pool in Dev)]
        Redis[(Redis 7 / LocMem Dev\nRate Limit, Idempotency, Device Lock, Cart, Token Revocation)]
        LocalVault["Private Local Vaults\n/data/ebook_storage (0o600)\n/data/payment_qr_vault"]
        GDrive["Google Drive API v3\n(Private Service Account)"]
        ExtPay["External APIs\nbKash Tokenized v1.2.0 / Nagad / SMTP / Greenweb-SSL SMS / Meta CAPI / GA4 / Gemini / Edge TTS"]
    end

    ClientTier --> Caddy
    Caddy -->|"/api/*, /admin*, /static/*, /media/*, /health/*"| MW
    Caddy -->|"All SSR Pages"| NextSSR
    NextSSR -->|"HTTP REST /api/v1/*"| MW
    MW --> CoreAPI & AuthAPI & EbookAPI & CommAPI & MktAPI
    CoreAPI & AuthAPI & EbookAPI & CommAPI & MktAPI --> PG
    CoreAPI & AuthAPI & EbookAPI & CommAPI --> Redis
    CoreAPI & EbookAPI --> LocalVault & GDrive
    CommAPI & CoreAPI & AuthAPI & EbookAPI & MktAPI --> ExtPay
    ARQHigh & ARQBulk --> PG & Redis & ExtPay
```

---

## 2. Backend Request Pipeline & Cross-Cutting Layers (`apps/api`)

### 2.1 URL Dispatching (`config/urls.py` & `config/api.py`)
- `/admin/` — Django built-in Admin site (`staticfiles` + `templates/admin`).
- `/health/ready`, `/health/live` — Direct root Django probes (`apps/core_platform/health.py`).
- `/api/v1/` — `NinjaAPI(title="PORASUNA API", version="1.0.0", docs_url="/docs")` mounting:
  1. `""` -> `core_platform.api.router` (`30` endpoints)
  2. `""` -> `users_auth.api.router` (`107` endpoints from 8 sub-routers in `users_auth/routers/`)
  3. `""` -> `ebooks.api.router` (`80` endpoints)
  4. `""` -> `commerce.api.router` (`115` endpoints including `commission_api`)
  5. `""` -> `marketing.api.router` (`21` endpoints)

### 2.2 Middleware Execution Order (`config/settings/base.py:39-55`)
1. `SimpleCorsMiddleware` — Handles `OPTIONS` preflight & `Vary: Origin`, enforces `CORS_ALLOWED_ORIGINS` even when `DEBUG=True`, exposes range headers (`Content-Range`, `Accept-Ranges`).
2. `django.middleware.security.SecurityMiddleware`
3. `RequestIdMiddleware` — Reads or creates `req_<hex24>` and echoes `X-Request-Id`.
4. `SessionMiddleware`, `CommonMiddleware`, `CsrfViewMiddleware`, `AuthenticationMiddleware`
5. `DualAuthMiddleware` — Populates `request.auth_token` / `request.auth_type` from `Authorization: Bearer ...` or `porasuna_session` / `access_token` cookies.
6. `DeviceFingerprintMiddleware` — Extracts `X-Device-Fingerprint` header or `device_fingerprint` cookie onto `request.device_fingerprint`.
7. `RateLimiterMiddleware` — Sliding-window IP+endpoint limiter:
   - `POST /api/v1/coupons/apply`: `15 req / 60s` (`fail_closed=True`)
   - `POST /api/v1/checkout*` & `/api/v1/pay/req/*`: `30 req / 60s` (`fail_closed=True`)
   - Admin QR & E-Book uploads marked `is_sensitive_endpoint` (`fail_closed=True` returns `503` if cache unreachable)
   - Default tiers: `public` (`60/60s`), `student` (`120/60s`).
8. `IdempotencyMiddleware` — Guards `POST`/`PATCH`/`DELETE` when `Idempotency-Key` is provided (`24h` response cache, `60s` atomic `IN_PROGRESS` lock, `409` conflict if payload hash differs, auto-cleared on 4xx/5xx retries).
9. `ReferralCookieMiddleware` & `UTMAttributionMiddleware` — Captures `?ref=` and `utm_*`/`fbclid`/`gclid` into first-party tracking cookies.
10. `MessageMiddleware`, `XFrameOptionsMiddleware`.

### 2.3 Exception & Response Envelope Contract (`envelopes.py` & `exceptions.py`)
- Global `NinjaAPI` handlers catch `PorasunaException` (returning structured `{success: false, error: {code, message, details, request_id, timestamp}}`), Pydantic/Ninja `ValidationError` (`422 VALIDATION_ERROR`), `Http404` (`404 NOT_FOUND`), and unhandled `Exception` (`500 INTERNAL_SERVER_ERROR`, hiding tracebacks unless `DEBUG=True`).

---

## 3. Frontend Architecture Overview (`apps/web`)

- **Framework:** Next.js 15.1 (`output: "standalone"`, `reactStrictMode: true`, `typescript.ignoreBuildErrors: false`, `eslint.ignoreDuringBuilds: true`).
- **Routing & Guard:** `78` App Router `page.tsx`/`layout.tsx` definitions across Storefront (`/`), Catalog (`/ebooks`, `/combos`), Purchase & Library (`/cart`, `/orders`, `/library`, `/pay/callback`), Reader (`/read/[id]`), Auth (`/login`, `/register`, `/forgot-password`, `/verify-reset-otp`, `/reset-password`, `/devices`, `/profile`), Referral landing (`/ref/[code]`), Legacy aliases (`/admin/**`), and Admin Operations Studio (`/dashboard/**`).
- **Edge Security Boundary:** `src/middleware.ts` checks `porasuna_logged_in=1` cookie on `/dashboard/:path*`; fine-grained staff authorization runs on dashboard layout load + backend `check_capability()`.
- **Adaptive Header Navigation (`src/components/layout/Header.tsx`):** Dynamically measures header container width with `ResizeObserver`, adapts spacing, moves overflowing secondary nav items into an accessible `"More"` dropdown on tighter viewports, and maintains alignment across logged-in and logged-out states.
- **Resilient API Client (`src/lib/api-client.ts`):** Sends credentials (`Bearer` + cookies) + `X-Device-Fingerprint`, transparently refreshes expired access tokens on `401` (with login-route exception handling and `localStorage`/`sessionStorage` split for `remember_me`).

---

## 4. Digital Book Delivery & DRM Architecture Summary

1. **Storage Isolation:** Both `ServerStorageProvider` (`data/ebook_storage/vault/`, mode `0o600`) and `GoogleDriveProvider` (private Drive folder) keep master files unexposed to static HTTP serving (`Caddy` proxies `/media/*` only for public assets like book covers, never `/data/`).
2. **Encrypted Stream Transport:** Client acquires a 900-second `reader_stream` HMAC token + per-session 256-bit `cipher_key_b64` bound to `(jti, user_id, file_id, device_fingerprint, k_nonce)` -> fetches `/cipher-stream` AES-256-GCM ciphertext -> decrypts in browser WebCrypto memory -> renders via PDF.js (`CanvasReader`) or sandboxed Paged.js iframe (`HtmlReader`).
3. **Offline Vault:** Saves AES-256-GCM PBKDF2-encrypted payloads inside IndexedDB (`porasuna_offline_vault`) keyed by `${ebookId}::${fileId}::full|sample` + `device_fingerprint`.
4. **Target vs Legacy Watermark Alignment:** Frontend overlay `ReaderWatermarkOverlay.tsx` is intentionally `null`; backend legacy forensic stamp functions in `crypto_drm.py` must be kept inactive/removed to strictly honor PORASUNA's watermark-free reader specification.

---

## 5. Missing System Domain: Digital & Smart Meter (`Not Implemented`)

At the architecture level, **zero ingestion queues, MQTT/HTTP telemetry collectors, device registries, tariff calculators, or meter UI components exist**. See [`DIGITAL_SMART_METER.md`](./DIGITAL_SMART_METER.md).
