# PORASUNA — Background Jobs, Redis & External Integrations (`BACKGROUND_JOBS_AND_INTEGRATIONS.md`)

> **Modules Covered:** `apps/api/workers/{high_priority,bulk_evaluation}.py`, `apps/api/apps/core_platform/{outbox,idempotency,rate_limit,storage/google_drive}.py`, `apps/api/apps/users_auth/{email,sms}.py`, `apps/api/apps/ebooks/{tts_service,reader_modes_service}.py`, `apps/api/apps/marketing/services.py`, `apps/api/apps/commerce/{services,gateways/*}.py`  
> **Digital & Smart Meter Integrations:** `0` (`Not Implemented`).

---

## 1. Asynchronous Background Workers (Python ARQ)

PORASUNA runs **Python ARQ** against Redis (`arq.connections.RedisSettings` configured via `REDIS_URL_QUEUE` / `REDIS_URL` / `REDIS_URL_CACHE` or `REDIS_HOST` + `REDIS_PORT` + `REDIS_QUEUE_DB=1`).

### 1.1 Worker 1: `workers/high_priority.py` (`WorkerSettings`, `queue_name = "high_priority"`)
- **Container Service (`deploy/docker-compose.prod.yml`):** `worker` (`command: python -m arq workers.high_priority.WorkerSettings --burst=false`, `max_jobs = 10`, `job_timeout = 60`).
- **Registered Async Task Functions:**
  1. `process_outbox_task(ctx, batch_size=50)` -> calls `apps.core_platform.outbox.process_pending_outbox_events`.
  2. `send_otp_email_task(ctx, to_email, code, purpose, expiry_seconds, allow_simulated)` -> calls `users_auth.email.send_otp_email`.
  3. `send_otp_sms_task(ctx, phone, code, purpose, expiry_seconds)` -> calls `users_auth.sms.send_otp_sms`.
  4. `send_security_notification_task(ctx, to_email, user_name="")` -> calls `users_auth.email.send_password_changed_notification_email`.
  5. `cleanup_expired_auth_records_task(ctx)` -> calls `users_auth.services.cleanup_expired_auth_records`.
  6. `mature_pending_commissions_task(ctx)` -> calls `commerce.commission_services.CommissionService.mature_pending_commissions`.
  7. `sample_high_priority_task(ctx, user_id, message)` -> smoke diagnostic task.
- **Scheduled Cron Jobs:**
  - `process_outbox_task`: every `5` minutes (`minute={0, 5, ..., 55}`).
  - `cleanup_expired_auth_records_task`: every `6` hours (`hour={0, 6, 12, 18}, minute=15`).
  - `mature_pending_commissions_task`: twice daily (`hour={2, 14}, minute=30`).
- **Synchronous Fallback (`enqueue_arq_task`):** Checks `USE_ASYNC_ARQ_WORKER=True` and non-null `redis_settings`; otherwise returns `False` cleanly so callers execute synchronously without failing in dev/test.

### 1.2 Worker 2: `workers/bulk_evaluation.py` (`BulkWorkerSettings`, `queue_name = "bulk_evaluation"`)
- **Container Service (`deploy/docker-compose.prod.yml`):** `pdf-worker` *(historical container service name retained from pre-pivot compose; executes `python -m arq workers.bulk_evaluation.BulkWorkerSettings --burst=false`, `max_jobs = 4`, `job_timeout = 300`)*.
- **Registered Tasks:**
  1. `backfill_ledger_task(ctx, allow_closed_adjustment=False)` -> calls `commerce.accounting.backfill_historical_ledger`.
  2. `reconcile_pending_payments_task(ctx, min_age_minutes=10)` -> scans up to `50` stale `bkash` `INITIATED`/`PENDING` payments older than `min_age_minutes`, queries `BKashPaymentGateway.query_payment`, and recovers completed orders via `OrderFulfillmentService.fulfill_order(..., allow_recovery=True)`.

### 1.3 Transactional Outbox (`apps/core_platform/outbox.py`)
- Writes `TransactionalOutboxEvent(status="PENDING")` atomically inside the caller's DB transaction (`ORDER_PURCHASE_COMPLETED`, `ORDER_REFUND_COMPLETED`, `USER_DEVICE_SWAPPED`).
- Processed via ARQ cron OR manually via `python manage.py process_outbox`. Increments `retry_count` & sets `next_retry_at` on transient errors so no committed purchase/refund alert is lost silently.

---

## 2. Actual Redis 7 Usage (Zero Exam-State Cache in Runtime)

Contrary to legacy `.env.example` / `deploy/docker-compose.dev.yml` comments referencing `redis_exam:6380` ("Exam State"), the live application uses **Redis** strictly for:
1. **Default Cache & Distributed Locks (`CACHES['default']`):**
   - Rate limiter sliding windows (`rl:{ip}:{tier}:{bucket}`).
   - Mutation idempotency cache (`idempotency:{user_scope}:{key}`, `24h` TTL).
   - Distributed locks (`acquire_redis_lock` for Smart Device Lock, device slot swaps, coupon/order concurrency).
   - Durable `token_version` read-through cache (`user_ver:{user_id}`, `86400s`), revoked session/device caches (`revoked_sess:*`, `revoked_dev:*`), rotated refresh-token reuse traps (`rotated_rt:*`), OTP-pending registrations (`reg_pending:*`), persistent cart (`cart:{user_id}`), and TTS rate limits (`tts_rl:*`).
2. **ARQ Job Queue (`WorkerSettings.redis_settings`):** Enqueued background jobs and cron locks (defaults to `REDIS_QUEUE_DB=1` if host/port vars are used, or `REDIS_URL_QUEUE`).
*(Note: `config/settings/dev.py` & `test.py` define a second locmem alias named `'exam'` solely as an unused settings leftover from pre-pivot cleanup; live prod uses a single Redis 7 container `redis` with AOF persistence & `volatile-lru`.)*

---

## 3. External Services & Fallback Matrix

| External Service | Trigger / Module | Configuration Vars | Fallback / Degraded Behavior |
| :--- | :--- | :--- | :--- |
| **bKash Tokenized PGW v1.2.0** | Checkout, S2S Execute/Query, Refunds (`commerce/services.py`, `gateways/bkash.py`) | `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD`, `BKASH_BASE_URL`, `BKASH_CALLBACK_URL`, `BKASH_SIMULATED`, `BKASH_WEBHOOK_SECRET` | Simulated mode works in dev/test only; strictly forbidden by `config/settings/prod.py`. |
| **Nagad Online PGW** | Gateway intent (`commerce/gateways/nagad.py`) | `NAGAD_MERCHANT_ID`, `NAGAD_PRIVATE_KEY`, `NAGAD_SIMULATED` | Partial/simulated adapter; raises `503 NAGAD_GATEWAY_UNAVAILABLE` when unconfigured and non-simulated. |
| **Google Drive API v3** | Private E-book upload & streaming (`core_platform/storage/google_drive.py`) | `GOOGLE_SERVICE_ACCOUNT_FILE` / `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_DRIVE_FOLDER_ID` | Fails closed on missing Drive file (`404 STORAGE_FILE_UNREACHABLE`); alternative provider `server_local` works completely offline. |
| **SMTP Email (e.g. Resend)** | OTP codes, password reset, refund confirmations (`users_auth/email.py`) | `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `DEFAULT_FROM_EMAIL`, or DB `GlobalAuthSetting('otp_smtp_config')` | Falls back to `django.core.mail.backends.console.EmailBackend` when `EMAIL_HOST` is blank or `localhost` (`base.py:197-200`). |
| **Greenweb BD / SSL Wireless SMS** | SMS OTP, order/refund alerts (`users_auth/sms.py`) | `SMS_PROVIDER`, `GREENWEB_SMS_TOKEN`, `SSL_SMS_API_TOKEN`, `SSL_SMS_SID`, `SSL_SMS_DOMAIN` | `ConsoleSMSProvider` in dev/test; `SSLWirelessSMSProvider` fails closed (`SMS_NOT_CONFIGURED`) if credentials are absent. |
| **Google & Facebook OAuth** | Social login (`users_auth/services.py`) | `GOOGLE_OAUTH_CLIENT_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `NEXT_PUBLIC_FACEBOOK_APP_ID` | Disabled/blocked (`503 SOCIAL_CONFIG_ERROR`) in prod if client/app IDs missing; toggleable per platform in `GlobalAuthSetting`. |
| **Cloudflare Turnstile** | Bot check (`users_auth`, `login-form.tsx`) | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Optional verification; note audit findings regarding UI fallback behavior. |
| **Meta CAPI v19.0 & GA4 MP** | Purchase conversions (`marketing/services.py`) | `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN` / `META_ACCESS_TOKEN`, `GA4_MEASUREMENT_ID`, `GA4_API_SECRET` | Logs warning / mock dispatch result on `MarketingEvent` without aborting checkout fulfillment. |
| **Google Gemini & Edge TTS** | Bilingual TTS audio & study reader modes (`ebooks/{tts_service,reader_modes_service}.py`) | `GEMINI_API_KEY`, `GEMINI_TTS_MODEL` | Reader modes fall back deterministically to `smart-local`; audio falls back from `edge-tts` to Google TTS HTTP fallback. |
