# PORASUNA — Reconstructed End-to-End Business Workflows (`BUSINESS_WORKFLOWS.md`)

> **Scope Rule:** Documents **every major end-to-end execution workflow verified in live source code** across E-Commerce, Digital Book DRM/Reading, Identity & Smart Device Lock, Double-Entry Accounting & Commissions, plus explicit gap tracking for **Digital & Smart Meter**. Zero pre-pivot LMS/Exam flows are included.

---

## 1. Workflow Index

1. **WF-01:** E-Book Publishing & Dual Private Upload (`server_local` & `google_drive`)
2. **WF-02:** Customer Auth, Smart Device Lock & Slot Swap Challenge
3. **WF-03:** Cart / Combo Checkout, Coupon Hold, Fraud Check & bKash Online S2S Fulfillment
4. **WF-04:** Manual Personal/Merchant bKash & Nagad MFS Lifecycle + QR Synchronization
5. **WF-05:** Refunds, Entitlement Revocation, Ledger Reversal & Commission Clawback
6. **WF-06:** Ephemeral Token, AES-256-GCM `/cipher-stream`, DRM Reader & Offline Vault
7. **WF-07:** Referral Clicks, 7-Day Cooling-Off Maturation & CSV Settlement Reconciliation
8. **WF-08:** Digital & Smart Meter Workflows (`Not Implemented` — explicit gap specification)

---

## 2. WF-01 — E-Book Publishing & Dual Private Storage Upload

1. **User Action & Entry Point:** Admin opens `/dashboard/ebooks`, creates/edits book metadata (title, slug, price, sale_price, category, author, `is_downloadable`, optional `sample_pages_spec`) and chooses a storage channel (`server_local` or `google_drive`).
2. **Client Validation & API Call:** Admin form submits metadata + multipart file upload to `POST /api/v1/admin/ebooks` and `/api/v1/admin/ebooks/{id}/upload` (`Idempotency-Key` optional/middleware supported).
3. **Auth & Permission Gate:** `get_auth_user()` validates Bearer/cookie JWT (`expected_type="access"`) + CSRF; `check_capability(request, "ebooks.upload_and_delete")` asserts admin permission.
4. **Backend Storage & Integrity Pipeline (`apps/ebooks/api.py`, `apps/core_platform/storage/`):**
   - `get_storage_provider(provider_name)` returns `ServerStorageProvider` or `GoogleDriveProvider`.
   - `ServerStorageProvider` enforces path traversal containment (`abs_path.resolve().is_relative_to(base_dir)`), writes bytes under `data/ebook_storage/vault/{year}/{month}/{uuid}.ext` with permissions `0o600`.
   - `GoogleDriveProvider` streams file privately into configured `GOOGLE_DRIVE_FOLDER_ID` via Service Account credentials (`GOOGLE_SERVICE_ACCOUNT_FILE`/`JSON`), storing only the Drive file ID.
   - Leading bytes are sniffed (`_detect_content_type_from_bytes`) and SHA-256 checksum calculated.
5. **Database Writes & Side Effects:** Creates/updates `EBook`, `EBookFile` (`is_sample` separated from main payload), and `AuditLog(action="EBOOK_UPLOAD")`.
6. **Failure / Recovery:** Path traversal throws `ValueError` -> 400; unreadable Drive permissions return structured Bengali help card on read-stream (`404 STORAGE_FILE_UNREACHABLE`).

```mermaid
sequenceDiagram
    actor Admin
    participant Web as Next.js (/dashboard/ebooks)
    participant API as Django Ninja (ebooks/api.py)
    participant Factory as StorageFactory
    participant Local as ServerStorageProvider (0o600)
    participant Drive as GoogleDriveProvider (API v3)
    participant DB as PostgreSQL (EBookFile + AuditLog)

    Admin->>Web: Fill metadata & upload PDF/HTML (choose provider)
    Web->>API: POST /api/v1/admin/ebooks/{id}/upload (Bearer JWT)
    API->>API: check_capability("ebooks.upload_and_delete") & sniff bytes
    API->>Factory: get_storage_provider(provider)
    alt server_local
        Factory->>Local: save_stream(64KB chunks, UUID path)
        Local-->>API: stored relative vault path + sha256
    else google_drive
        Factory->>Drive: upload_private(folder_id)
        Drive-->>API: drive file_id + sha256
    end
    API->>DB: INSERT/UPDATE ebook_files + audit_logs
    API-->>Web: 200 {success: true, data: file_metadata}
```

---

## 3. WF-02 — Customer Auth, Smart Device Lock & Slot Swap Challenge

1. **Entry & Client Pre-Check:** User opens `/login` or `/register` (`LoginForm` / `RegisterForm`). `fingerprint.ts` generates/retrieves `X-Device-Fingerprint` (`localStorage.porasuna_device_fp`).
2. **Backend Request & Validation (`apps/users_auth/services.py`):**
   - Identifier normalized (`email.lower().strip()` or `normalize_phone()` -> `+8801XXXXXXXXX`).
   - Registration validates email & password (`validate_registration_email`, `validate_registration_password`), hashes with Argon2id, enforces OTP rules per `GlobalAuthSetting.get_otp_policy()`.
   - Login verifies password/OTP/OAuth token (and optional TOTP).
3. **Smart Device Concurrency Lock (`DeviceService` + `acquire_redis_lock`):**
   - Acquires per-user Redis lock (`device_lock:{user_id}`) so simultaneous logins from 3 devices cannot bypass slot limit.
   - Reads `max_devices_per_user` from `GlobalAuthSetting.get_device_reset_policy()` (default `2`, range `1..5`).
   - If fingerprint already matches an active `UserDevice`, refreshes `last_active_at`; if under limit, allocates next slot; if at limit (non-staff/configured), creates 5-minute signed `pending_login_token` and returns `409 DEVICE_LIMIT_EXCEEDED` listing currently active devices.
4. **Device Swap Resolution (`/login` -> `DeviceSwapModal`):**
   - User picks an old device to disconnect and POSTs `/api/v1/auth/device-challenge/swap`.
   - Backend deactivates selected `UserDevice`, marks its `UserSession` rows `is_revoked=True`, sets Redis `revoked_dev:{dev_id}` & `revoked_sess:{sid}`, bumps durable `User.token_version`, registers new device, creates new `UserSession`, and signs fresh 15m `access_token` + 30d `refresh_token`.
5. **Frontend State Update:** Stores tokens in `localStorage` (or `sessionStorage` when `remember_me=false`), updates `porasuna_logged_in` cookie for edge middleware, dispatches `authchange` event, redirects to `/library` (or `/dashboard` for staff/admin).

```mermaid
flowchart TD
    A[POST /api/v1/auth/login] --> B[Verify Password / OTP / OAuth]
    B -->|Invalid| Err1[401 INVALID_CREDENTIALS]
    B -->|Valid| Lock[Acquire Redis Device Lock]
    Lock --> Match{Active UserDevice matches FP?}
    Match -->|Yes| Issue[Create UserSession + Sign 15m Access & 30d Refresh JWT]
    Match -->|No| Cap{Active Devices < max_devices?}
    Cap -->|Yes| Reg[Insert UserDevice Slot + Sign JWTs]
    Cap -->|No| Swap[409 DEVICE_LIMIT_EXCEEDED + 5m pending_login_token + Active Device List]
    Swap --> Choice[POST /auth/device-challenge/swap]
    Choice --> Revoke[Deactivate Old Device + Revoke Sessions + Bump token_version]
    Revoke --> Issue
```

---

## 4. WF-03 — Cart / Combo Checkout, Coupon Hold, Fraud Scoring & bKash S2S Fulfillment

1. **User Action & Entry Point:** Buyer adds books on `/ebooks/[slug]` or opens combo on `/combos/[slug]` and navigates to `/cart`.
2. **Cart & Coupon Validation:**
   - `CartService` persists items in cache (`cart:{user_id}`), blocking purchases of books where buyer already holds `BookEntitlement(status='ACTIVE')`.
   - Buyer submits coupon (`POST /api/v1/coupons/apply`, rate-limited `15 req / 60s` fail-closed). `CouponService` validates active window, min spend, M2M product/combo/category scopes, usage quotas, and creates a `CouponReservation`.
3. **Authoritative Checkout Initiation (`POST /api/v1/checkout`, rate-limited `30 req / 60s` fail-closed):**
   - Middleware checks optional `Idempotency-Key` (replaying cached response or returning `409` on payload mismatch).
   - Server ignores any client-submitted prices, recomputes `subtotal_amount`, `discount_amount`, `payable_amount`, and locks `fx_rate_snapshot` (`currency.py`) in DB.
   - `FraudMonitoringService.evaluate_checkout_risk` scores velocity, duplicate TrxID probes, fan-out, and high amounts; if `score >= 90`, logs `RiskAlert` and blocks (`raise_on_block=True`).
   - Creates `Order(PENDING)` + `OrderItem` rows + resolves `referral_partner` (from coupon owner, referral cookie `porasuna_ref`, or `UserReferralAttribution`, blocking self-referral).
   - If `payable_amount == 0.00` (100% coupon / free combo), executes immediate `promo_free` fulfillment cleanly.
4. **Online bKash Tokenized S2S Verification & Fulfillment:**
   - `BKashGatewayAdapter` / `BKashPaymentGateway` acquires bKash grant token and calls Create Payment (`paymentID`, `bkashURL`).
   - Browser returns to `/pay/callback` -> backend **never trusts query params alone**; calls bKash Execute Payment + mandatory **Query Payment S2S check**, verifying returned status `Completed` and matching amount.
   - Inside `transaction.atomic()` (`select_for_update()` on Order & Payment): marks `Payment(COMPLETED)`, `Order(COMPLETED)`, unlocks `BookEntitlement(ACTIVE)` per `OrderItem`, generates `Invoice(INV-...)`, consumes `CouponReservation` into `CouponUsage`, calls `accounting.post_order_settled_entry` (`DR 1010 / DR 5010 / CR 4010 / ...`), creates `CommissionRecord(PENDING)` if referral-attributed, writes `TransactionalOutboxEvent(ORDER_PURCHASE_COMPLETED)`, and fires Meta CAPI/GA4 (`event_id = str(order.id)`).
5. **Recovery Path:** Stale `INITIATED`/`PENDING` bKash payments (`>= 10` minutes old) can be re-queried and recovered idempotently by `workers/bulk_evaluation.py` (`reconcile_pending_payments_task`) or admin recovery queue.

```mermaid
sequenceDiagram
    actor Buyer
    participant UI as Cart / Combo UI
    participant MW as Middleware (RL + Idempotency)
    participant API as Commerce API + Fraud
    participant GW as bKash S2S API
    participant DB as PostgreSQL (Atomic TX)
    participant Out as Outbox / Ledger / CAPI

    Buyer->>UI: Click Pay with bKash
    UI->>MW: POST /api/v1/checkout (Idempotency-Key)
    MW->>API: Rate limit (30/min) pass
    API->>API: Recompute DB prices + FraudMonitoringService
    API->>DB: Create Order(PENDING) + OrderItem + Payment(INITIATED)
    API->>GW: create_payment()
    GW-->>API: paymentID + bkashURL
    API-->>UI: 200 redirect bkashURL
    Buyer->>GW: Authorize payment on bKash
    GW-->>UI: Redirect /pay/callback?paymentID=...
    UI->>API: POST /api/v1/payments/bkash/callback
    API->>GW: execute_payment() + S2S query_payment()
    GW-->>API: transactionStatus=Completed, trxID, amount
    API->>DB: TX lock Order+Payment -> Order COMPLETED + BookEntitlement ACTIVE + Invoice + CouponUsage
    API->>Out: Post JournalEntry (Balanced) + CommissionRecord + Outbox Event + Meta CAPI
    Out-->>Buyer: Library unlocked + SMS/Email confirmation
```

---

## 5. WF-04 — Manual Personal/Merchant bKash & Nagad MFS Lifecycle + QR Sync

1. **Admin Configuration (`/dashboard/frontend/payments`):**
   - Admin sets active 11-digit Bangladeshi mobile numbers per isolated slot (`manual_bkash`, `merchant_bkash`, `manual_nagad`, `merchant_nagad`).
   - Backend (`manual_payments.py`) rejects `01570263959` (`SUPPORT_NUMBER_CANNOT_BE_RECEIVING_ACCOUNT`), opens a new `PaymentReceivingAccountPeriod` (`active=True`) while closing prior periods (`historical records remain linked to prior periods`). Confirmation modals await resolved backend response before closing, re-fetching config state, and displaying toast feedback.
   - Admin uploads/replaces/deletes channel QR posters via `PaymentQrService`: validates `PNG`/`JPG`/`WEBP`, `<= 5MB`, `120..1600px`, strips EXIF, stores safely outside web root in `data/payment_qr_vault`, syncs flags inside `PlatformSetting("payment_gateways_config")`.
2. **Buyer Payment & Submission:**
   - Cart / Combo / Checkout UI reads `PlatformSetting` dynamically -> highlights active channel -> shows dedicated padded QR poster (`object-fit: contain`) + copyable receiving number + separate Helpline card (`01570263959`) -> buyer submits normalized `sender_phone` and `[A-Z0-9]{6,32}` `transaction_id` to `POST /api/v1/checkout/manual`.
   - Backend checks uniqueness of `transaction_id` + runs `FraudMonitoringService` (detecting duplicate TrxID probes & sender phone fan-out across accounts), creating `Order(PENDING)` and `Payment(PENDING/SUBMITTED)` pinned to the exact active `PaymentReceivingAccountPeriod`.
3. **Admin Verification & Approval:**
   - Admin inspects pending payment queue (`/dashboard/orders/manual-payments`), verifies TrxID against merchant statement/SMS, and approves (`OrderFulfillmentService.fulfill_order` with `1015`/`1016`/`1025`/`1026` cash account debit) or rejects with reason.

---

## 6. WF-05 — Refunds, Entitlement Revocation, Ledger Reversal & Commission Clawback

1. **Trigger:** Authorized admin (`finance.view_and_refund`) opens `/dashboard/finance/refunds` or order detail and submits refund amount + reason.
2. **Atomic Execution (`OrderFulfillmentService.refund_order`):**
   - Acquires `select_for_update()` lock on `Order` and `Payment` rows.
   - Validates `amount > 0` and cumulative refunded sum `<= order.payable_amount`.
   - If online bKash payment, invokes `BKashPaymentGateway` refund call (when configured).
   - Creates immutable `Refund` record; updates `Order.order_status` (`REFUNDED` on full refund); transitions matching `BookEntitlement` rows to `REVOKED` (immediately blocking `/read-token` and `/cipher-stream`).
   - Posts balanced ledger reversal (`accounting.post_refund_issued_entry`: `DR 4030 Sales Refunds / DR 2030 VAT / CR 10xx or 2020 Refund Payable`).
   - Reverses or claws back linked partner commission (`CommissionAdjustment` if already paid, or sets `CommissionRecord.status = 'REVERSED'`).
   - Writes `TransactionalOutboxEvent(ORDER_REFUND_COMPLETED)` inside the same TX for post-commit email & SMS notification (`outbox.py`).

---

## 7. WF-06 — DRM Session Acquisition, AES-256-GCM Cipher Delivery, Reading & Offline Vault

1. **Initialization (`/read/[id]` -> `ReaderPageClient.tsx`):**
   - Checks browser online status vs encrypted IndexedDB store (`porasuna_offline_vault`); if offline copy exists and user/browser is offline, decrypts offline copy locally using PBKDF2-derived AES-GCM key bound to `device_fingerprint`.
2. **Online Session (`GET /api/v1/ebooks/{id}/read-token`):**
   - Backend verifies user authentication, device fingerprint match against active `UserDevice`, and active `BookEntitlement` (or `is_free` book / verified `is_staff` preview).
   - Generates random `jti` and `k_nonce`, derives ephemeral 256-bit AES-GCM session key (`derive_session_cipher_key`), signs 900s HMAC-SHA256 `reader_stream` token, and returns JSON `{stream_url, cipher_stream_url, cipher_key_b64, key_derivation_algo: "AES-256-GCM", reader_identity, forensic_meta}`. *(Note: `ReaderWatermarkOverlay.tsx` returns `null` for clean UX; target product spec requires removing backend legacy stamp helpers too.)*
3. **Encrypted Transport (`GET /api/v1/ebooks/{id}/cipher-stream`):**
   - `_verify_stream_request_token` validates token signature, expiry, `ebook_id`, and requester `device_fingerprint`.
   - `_read_ebook_file_bytes` streams private bytes from `server_local` or `google_drive`, encrypts with ephemeral session key + AAD (`ebook_id:file_id:device_fingerprint`), returns JSON envelope with `Cache-Control: private, no-store`.
4. **In-Memory Rendering & Privacy Shield:**
   - `decryptServerCipherEnvelope` decrypts bytes cleanly in RAM via `window.crypto.subtle.decrypt` with **zero persistent clear blob URLs**.
   - `CanvasReader` feeds decrypted `Uint8Array` into Mozilla `PDF.js` canvas; `HtmlReader` renders sanitized HTML/CSS via `Paged.js` inside sandboxed iframe.
   - `useReaderDrmShield` attaches synchronous `DrmPrivacyCurtain` (`blur`, `visibilitychange`, `PrintScreen`, OS snip combos, `beforeprint`, copy shortcuts, 3-finger touch).
   - `useReadingProgress` debounces `current_page` & `scroll_ratio` sync to `/api/v1/ebooks/{id}/progress`, updating `DailyReadingActivity`.

---

## 8. WF-07 — Referral Attribution, Commission Maturation & Settlement CSV Reconciliation

1. **Attribution Chain:** `/ref/[code]` click -> `ReferralService.track_click` deduplicates 30m repeats, persists `ReferralClick` (hashed IP), sets 30-day `porasuna_ref` cookie -> signup records `UserReferralAttribution` -> paid order creates `CommissionRecord(PENDING)` with 7-day cooling-off timestamp (unless buyer matches partner ID/email/phone -> self-referral blocked).
2. **Maturation Cron (`workers/high_priority.py`):** `mature_pending_commissions_task` runs twice daily (`02:30` & `14:30`), promotes un-refunded commissions past 7 days to `APPROVED`, posting ledger `DR 5020 / CR 2010`.
3. **Payouts:** Admin selects approved commissions (linked via `CommissionRecord.payout` FK) into a `PartnerPayout` batch and records bank/MFS transfer -> marks `PAID` -> posts `DR 2010 / CR 10xx`.
4. **CSV Settlement Reconciliation (`reconciliation.py`):** Admin uploads gateway/bank CSV (`<= 5MB`) -> parser normalizes headers/BDT decimals -> compares against internal `Payment` rows -> flags `MATCHED`, `MISSING_REMOTE`, `UNMATCHED_EXTERNAL`, `AMOUNT_MISMATCH`, `FEE_VARIANCE`, or `DUPLICATE_ROW` in `SettlementStatementRow` -> admin resolves variances.

---

## 9. WF-08 — Digital & Smart Meter Workflows (`Not Implemented`)

- **Current Codebase Status:** `Not Implemented` (`0` UI forms, `0` API endpoints, `0` database tables, `0` background workers, `0` device protocols).
- **Required Action:** Product Owner must define meter data acquisition, telemetry schemas, billing/reading rules, and e-commerce linkage before engineering implementation. Tracked in [`DIGITAL_SMART_METER.md`](./DIGITAL_SMART_METER.md).
