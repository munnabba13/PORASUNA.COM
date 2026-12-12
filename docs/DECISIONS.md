# PORASUNA Architectural Decisions Log (`docs/DECISIONS.md`)

> **Status:** Reconciled against Live Codebase (`apps/api`, `apps/web`, `deploy/`) & [`PRODUCT_SCOPE.md`](./reconstruction/PRODUCT_SCOPE.md).  
> **Correction Note:** Original ADRs (`DEC-01`..`DEC-10`) mixed valid platform mechanics with deleted pre-pivot LMS/Exam decisions (`academics`, `exams`, 8-digit COA, WeasyPrint certificates). Historical ADRs are retained below and explicitly tagged `[SUPERSEDED]` or `[ACTIVE / AMENDED]`.

---

## Active & Amended Decisions

### DEC-01 `[AMENDED]`: Canonical User Table Name is `users`
- **Original Statement:** Proposed `users_auth` to align with Django app label.
- **Actual Code Decision:** `apps/users_auth/models.py:96` sets `db_table = 'users'` with `AUTH_USER_MODEL = 'users_auth.User'`. All FKs reference `users(id)`.

### DEC-02 `[ACTIVE]`: Device Concurrency Identification (`X-Device-Fingerprint` + Server Fallback)
- **Implementation:** `apps/users_auth/routers/shared.py:53-65` and `apps/web/src/lib/fingerprint.ts` read `X-Device-Fingerprint` / `device_fingerprint` cookie, falling back to `srv:<sha256(ip|user_agent|accept_language)[:32]>` when absent or equal to legacy sentinel `fp_default_fallback_hash`. Maximum devices is now admin-configurable (`GlobalAuthSetting.get_device_reset_policy()["max_devices_per_user"]`, default `2`, range `1..5`).

### DEC-06 `[ACTIVE]`: Coupon 15-Minute Reservation Lifecycle
- **Implementation:** `CouponReservation` in `apps/commerce/models.py` + `apps/commerce/services.py` locks coupon capacity during checkout (`expires_at`) and converts to `CouponUsage` upon fulfillment.

### DEC-10 `[AMENDED]`: Asynchronous Worker Queues (`2` Active ARQ Worker Modules)
- **Original Statement:** Specified 7 dedicated ARQ queues (including exam bulk evaluation, SMS/Push).
- **Actual Code Decision:** Two ARQ worker definitions exist in `apps/api/workers/`:
  1. `workers/high_priority.py` (`queue_name = "high_priority"`): outbox dispatch cron, OTP email/SMS tasks, security alert emails, expired auth cleanup, commission cooling-off maturation.
  2. `workers/bulk_evaluation.py` (`queue_name = "bulk_evaluation"`, mounted in `deploy/docker-compose.prod.yml` as service `pdf-worker`): `backfill_ledger_task` and `reconcile_pending_payments_task`.
- **Gate:** Sync fallback runs automatically unless `USE_ASYNC_ARQ_WORKER=True` and Redis DSN are set (`workers/high_priority.py:136`).

### DEC-11 `[ACTIVE — AUTHORITATIVE PRODUCT REQUIREMENT]`: Strictly Watermark-Free Reader
- **Scope Rule:** All reading views and permitted copy outputs must contain **no visible, hidden, or user-specific watermarks**.
- **Current Gap:** `ReaderWatermarkOverlay.tsx` returns `null`, whereas `apps/ebooks/crypto_drm.py` still defines legacy `stamp_html_forensic_watermark` / `stamp_pdf_forensic_watermark`. Tracked in [`DRM_AND_READER_ARCHITECTURE.md`](./reconstruction/DRM_AND_READER_ARCHITECTURE.md).

### DEC-12 `[ACTIVE — ARCHITECTURE EVOLUTION]`: Double-Entry Chart of Accounts Uses 4-Digit Codes (`1010`–`5100`)
- **Supersedes `DEC-09`:** Live `apps/commerce/accounting.py` implements 4-digit codes (`1010`, `1015`, `1016`, `1020`, `1025`, `1026`, `1030`, `1090`, `2010`, `2020`, `2030`, `4010`, `4020`, `4030`, `5010`, `5020`, `5100`) inside the `accounts`, `financial_periods`, `journal_entries`, and `journal_lines` tables, plus `PaymentReceivingAccount` & `PaymentQRCode` channel isolation and helpline guard (`01570263959`).

---

## Superseded Pre-Pivot Historical ADRs `[SUPERSEDED — OUT OF SCOPE]`

*Preserved strictly for historical audit traceability; do **not** implement in PORASUNA:*
- **DEC-03 `[SUPERSEDED]`:** Single vs Multi-Attempt Exam Submissions (`exam_submissions` removed with `apps.exams`).
- **DEC-04 `[SUPERSEDED]`:** Live Contest Speed Bonus `0.0000531` (`NUMERIC(14,7)` tie-break removed with `apps.exams`).
- **DEC-05 `[SUPERSEDED]`:** Course-based `< 15% watch / 0 certificates` refund trigger (replaced by digital e-book `OrderFulfillmentService.refund_order` & commission clawback in `apps/commerce/`).
- **DEC-07 `[SUPERSEDED]`:** Student Assignment Google Drive SSRF Downloader (assignments module removed with `apps.academics`).
- **DEC-08 `[SUPERSEDED]`:** Public Certificate `/verify/{credential_id}` PII Masking (certificates module removed with `apps.academics`).
- **DEC-09 `[SUPERSEDED]`:** 8-digit COA `20104000`/`20105000` (superseded by live 4-digit `Account` table `1010`–`5100` in `apps/commerce/accounting.py`).
