# PORASUNA — Master REST API Reference (`API_REFERENCE.md`)

> **API Engine:** Django Ninja (`v1.0.0`, OpenAPI 3.1 schema served at `/api/v1/docs`) running on Django + Uvicorn ASGI (`config/api.py`)  
> **Base Paths:** Production via Caddy `/api/v1/*`; Localhost dev `http://localhost:8000/api/v1`  
> **Total Endpoints:** **353** (for complete endpoint listing see [`API_ENDPOINT_INVENTORY.md`](./API_ENDPOINT_INVENTORY.md); for full RBAC rules see [`API_AUTHORIZATION_MATRIX.md`](./API_AUTHORIZATION_MATRIX.md))  
> **Digital & Smart Meter APIs:** `0` (`Not Implemented`)

---

## 1. Universal Request & Response Contracts

### 1.1 Standard Headers
- `Authorization: Bearer <access_token>` — Primary auth header for SPA/API requests (`DualAuthMiddleware` & `get_auth_user`). Browser cookie sessions (`access_token`, `porasuna_session`) also supported with Django CSRF enforcement on mutating verbs.
- `X-Device-Fingerprint` — Client hardware/browser SHA-256 fingerprint (`fingerprint.ts`); falls back server-side to `srv:<sha256(ip|ua|lang)[:32]>` when absent.
- `X-Request-Id` — Optional client correlation token; auto-generated as `req_<24hex>` if omitted and returned in response headers + envelope metadata.
- `Idempotency-Key` — Prevents duplicate execution on `POST`/`PATCH`/`DELETE` (`24h` replay cache, `409 IDEMPOTENCY_CONFLICT` on mismatched body hash, auto-cleared on 4xx/5xx failures; automatically attached by `PorasunaApiClient` on financial/checkout mutations).

### 1.2 Standard Response Envelopes (`core_platform/envelopes.py`)
*Note: Newer/core endpoints use `build_success_envelope`; a small subset of internal/health helpers return compact JSON `{status: "ok"}` or direct stream responses.*

**Success (`2xx`):**
```json
{
  "success": true,
  "data": { "...": "..." },
  "meta": {
    "timestamp": "2026-12-11T12:00:00Z",
    "request_id": "req_a1b2c3d4e5f6"
  }
}
```

**Error (`4xx` / `5xx`, `PorasunaException`):**
```json
{
  "success": false,
  "error": {
    "code": "DEVICE_LIMIT_EXCEEDED",
    "message": "আপনার সর্বোচ্চ ডিভাইস সীমা পূর্ণ হয়েছে।",
    "details": {},
    "timestamp": "2026-12-11T12:00:00Z",
    "request_id": "req_a1b2c3d4e5f6"
  }
}
```
Validation failures return HTTP `422` (`VALIDATION_ERROR`); unhandled exceptions return `500` (`INTERNAL_SERVER_ERROR`, hiding tracebacks unless `DEBUG=True`).

---

## 2. Core Platform & Public CMS (`/api/v1/health`, `/public/settings`, `/admin/*`)

| Operation | Method & Path | Request / Query | Response & Notes |
| :--- | :--- | :--- | :--- |
| Liveness Probe | `GET /api/v1/health` (`& /health/live`) | — | `200 {success: true, data: {status: "UP", service: "porasuna-api"}}` |
| Readiness Probe | `GET /api/v1/ready` | — | `200` / `503` inspecting DB + cache health (`meta` included) |
| Deep Probe | `GET /api/v1/health/ready` | — | `200` / `503` comprehensive checks (`status: "healthy"`) |
| Public Storefront Settings | `GET /api/v1/public/settings` | — | Returns all `PlatformSetting(is_public=True)` blocks (hero slides, announcements, navbar, stats counters, footer, themes, public payment config); blocks sensitive keys (`secret`, `private_key`, `password`, `webhook`, `api_key`, `token`). |
| Admin System Config | `GET/PUT/POST /api/v1/admin/settings*`, `/admin/cms/*`, `/admin/audit-logs*`, `/admin/outbox*` | JSON config payloads | Guarded by `settings.system_configuration`; CSV audit export sanitizes spreadsheet formulas (`=`, `+`, `-`, `@`). |

---

## 3. Identity, Auth, Smart Device Lock & Admin Governance (`107` Endpoints)

### 3.1 Public & Customer Auth (`users_auth/routers/auth.py`)

**`POST /api/v1/auth/register`**
- Request: `{first_name, last_name?, full_name?, email?, phone?, password, device_fingerprint?, device_name?, device_type?, otp_challenge_id?, otp_code?}`
- Validates email & password strength, normalizes BD phone (`+8801XXXXXXXXX`), registers initial device/session, and enforces OTP rules from `GlobalAuthSetting`.

**`POST /api/v1/auth/login`**
- Request: `{identifier, password?, auth_type="PASSWORD"|"OTP", otp_challenge_id?, otp_code?, device_fingerprint?, device_name?, device_type="WEB", remember_me=true, totp_code?}`
- Response `200 OK`: `{success: true, data: {access_token, refresh_token, remember_me, user: {id, email, phone, first_name, roles, is_staff, is_superuser}}}`
- Response `409 Conflict` (`DEVICE_LIMIT_EXCEEDED`): Includes `pending_login_token` (`5m` TTL) + active `devices[]` array when active devices reached `max_devices_per_user`.

**`POST /api/v1/auth/device-challenge/swap`** (alias `/auth/device/swap`)
- Request: `{pending_login_token, evict_device_id}` -> Atomically deactivates chosen device slot, revokes its sessions, bumps durable `User.token_version`, registers new device, issues JWT pair.

**Additional Auth Routes:**
- `POST /api/v1/auth/refresh` — Exchanges valid `refresh_token` (`expected_type="refresh"`) for new `access_token` (plus rotated refresh token when enabled).
- `POST /api/v1/auth/logout` — Revokes active session(s) (`revoked_sess:{sid}`) & bumps durable `token_version`.
- `POST /api/v1/auth/otp/request` (`/otp/send`), `POST /api/v1/auth/otp/verify`, `GET /api/v1/auth/otp/status`
- `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/verify-reset-otp`, `POST /api/v1/auth/resend-reset-otp`, `POST /api/v1/auth/reset-password`, `POST /api/v1/auth/change-password`
- `POST /api/v1/auth/social/login`, `GET /api/v1/auth/social/config` (Google & Facebook)
- `GET/POST/DELETE /api/v1/auth/totp/*` — TOTP 2FA setup/verify/disable.
- `GET/DELETE /api/v1/auth/devices*` — Customer own-device inspection & voluntary unlink.

### 3.2 Admin Identity & RBAC Sub-Routers (`8` Admin Files, `80` Endpoints)
- `/api/v1/admin/users*` (`users.view_profiles` / `users.manage_all`)
- `/api/v1/admin/otp*` (`security.manage_otp_sessions`)
- `/api/v1/admin/devices*` (`security.request_device_unlock` / `security.reset_device_lock`)
- `/api/v1/admin/sessions*` (`security.manage_otp_sessions`)
- `/api/v1/admin/device-resets*` (`security.reset_device_lock` + immutable `SupportDeviceResetAudit`)
- `/api/v1/admin/roles*` (`roles.assign_and_manage` + dynamic `GlobalAuthSetting('role_capabilities')` persistence)
- `/api/v1/admin/staff*`, `/api/v1/admin/groups*` (`StaffProfile` & Django `Group` administration)

---

## 4. E-Books, Combos, DRM Streaming, Reader Sync & TTS (`80` Endpoints)

### 4.1 Public Catalog & Combos
- `GET /api/v1/categories`, `GET /api/v1/authors`
- `GET /api/v1/ebooks` (alias `/catalog/ebooks`) — Query: `search`, `category`, `author`, `is_featured`, `page`, `page_size`
- `GET /api/v1/ebooks/{ebook_id}` (alias `/catalog/ebooks/{ebook_id}`) — Accepts UUID or slug
- `GET /api/v1/combos`, `GET /api/v1/combos/{combo_id_or_slug}`
- `GET /api/v1/ebooks/{ebook_id}/sample-stream` — Public sample stream (`is_sample=True` file or `sample_pages_spec` PDF slice or free e-book)

### 4.2 Customer Library, DRM Stream & Reader State
- `GET /api/v1/library` (aliases `/ebooks/my-library`, `/library/my-books`)
- `GET /api/v1/ebooks/{ebook_id}/read-token?file_id=&is_sample=` — Verifies `BookEntitlement` (or staff privilege) + device fingerprint; returns:
  ```json
  {
    "success": true,
    "data": {
      "token": "<900s hmac jwt>",
      "stream_url": "/api/v1/ebooks/{id}/read-stream?token=...",
      "cipher_stream_url": "/api/v1/ebooks/{id}/cipher-stream?token=...",
      "cipher_key_b64": "<32-byte base64 key>",
      "key_derivation_algo": "AES-256-GCM",
      "file_format": "pdf",
      "expires_in": 900,
      "device_fingerprint": "...",
      "is_download_allowed": false
    }
  }
  ```
- `GET /api/v1/ebooks/{ebook_id}/cipher-stream?token=` — Returns `{success: true, data: {iv_b64, aad_b64, payload_b64, file_format, sha256_hash}}` encrypted for requester's browser WebCrypto memory (`Cache-Control: private, no-store`).
- `GET /api/v1/ebooks/{ebook_id}/read-stream?token=&download=` — Supports HTTP `206 Partial Content` range streaming and gated attachment downloads (`download=true` requires explicit entitlement/book download flag).
- `GET/POST /api/v1/ebooks/{ebook_id}/progress` (alias `/reading-progress`) — Cross-device `{last_read_page, total_pages, scroll_offset_ratio, reading_percentage}`.
- `/api/v1/ebooks/{ebook_id}/bookmarks*`, `/study-notes*`, `/study-stats`, `/study-heartbeat`, `/api/v1/reader/preferences`
- `POST /api/v1/ebooks/{ebook_id}/tts` (returns `audio/mpeg` bytes with `X-TTS-Engine`) & `POST /api/v1/ebooks/{ebook_id}/tts/prepare-mode` (`reading`, `teacher`, `dialogue`, `revision`; `120/min` authenticated, `60/min` sample by IP).

### 4.3 Admin Catalog, Upload & Storage (`ebooks/api.py`)
- `/api/v1/admin/ebooks*`, `/admin/ebooks/{id}/upload`, `/admin/ebooks/{id}/cover`, `/admin/combos*`, `/admin/categories*`, `/admin/authors*`, `/admin/storage*`.

---

## 5. Commerce, Payments, QR Vault, Ledger, Reconciliation, Fraud & Referrals (`115` Endpoints)

### 5.1 Buyer Cart, Coupons, Checkout & Orders
- `GET/POST/DELETE /api/v1/cart*`
- `POST /api/v1/coupons/apply` — Rate-limited `15/min` fail-closed; returns `{subtotal_amount, discount_amount, payable_amount, coupon}`.
- `GET /api/v1/gateways*` — Lists configured adapters (`GatewayRegistry`) + enabled channels.
- `POST /api/v1/checkout`, `POST /api/v1/checkout/combo` — Rate-limited `30/min` fail-closed; computes authoritative DB price, checks `FraudMonitoringService`, initiates online gateway payment or fulfills `promo_free` (`0.00` total).
- `POST /api/v1/checkout/manual` — Submits `{ebook_ids / combo_id, payment_method: "manual_bkash"|"merchant_bkash"|"manual_nagad"|"merchant_nagad", sender_phone, transaction_id, coupon_code?}`.
- `POST /api/v1/payments/bkash/callback` & `/payments/webhook*` — Performs mandatory S2S execute/query verification before atomic fulfillment (`OrderFulfillmentService.fulfill_order`).
- `GET /api/v1/orders*`, `/invoices*` — Customer purchase history & receipts.
- `POST /api/v1/referrals/track` — Logs referral click & issues 30-day attribution metadata.

### 5.2 Admin Manual Accounts, QR Posters, Verification, Accounting, Reconciliation & Commissions
- **Manual Receiving Numbers & QR (`/api/v1/admin/manual-payments/*`):** Create/activate/reactivate Personal & Merchant bKash/Nagad receiving numbers (`PaymentReceivingAccountPeriod`), upload/replace/toggle/delete/stream channel QR posters (`PaymentQRCode`), approve/reject pending submissions.
- **Orders & Refunds (`/api/v1/admin/orders*`, `/api/v1/admin/refunds*`):** Full/partial refund with atomic `BookEntitlement` revocation, journal reversal, commission clawback, outbox email/SMS.
- **Double-Entry Accounting & Reports (`/api/v1/admin/finance/*`, `/api/v1/admin/accounting/*`):** COA listing, custom journal vouchers (`SUM(debit)==SUM(credit)`), period closing/locking, historical ledger backfill, P&L / Trial Balance / Royalty / VAT CSV & XLSX exports.
- **CSV Reconciliation & Fraud (`/api/v1/admin/reconciliation*`, `/api/v1/admin/risk*`):** `POST` settlement CSV statement upload (`<= 5MB`), batch/row variance review, `RiskAlert` triage.
- **Referrals & Commissions (`/api/v1/admin/partners*`, `/api/v1/admin/commissions*`, `/api/v1/admin/payouts*`, `/api/v1/commissions/*`):** `13` endpoints in `commission_api.py` covering partner CRUD, cooling-off maturation trigger, manual adjustments, and batch payouts.

---

## 6. Marketing Attribution & Analytics (`21` Endpoints)

- `POST /api/v1/marketing/events/pixel-sync` (`/marketing/events`) — Links client Meta Pixel `event_id` with server-side `MarketingEvent`.
- `GET/POST/PATCH/DELETE /api/v1/admin/marketing/*` & `/api/v1/admin/analytics/*` & `/api/v1/admin/dashboard/stats` — Guarded by `check_admin_analytics_access()`; computes campaign spend vs completed BDT order ROAS/CPP, tests & retries CAPI v19.0 / GA4 dispatches.
