# PORASUNA — Complete Technical Audit Report (`COMPLETE_AUDIT_REPORT.md`)

> **Classification:** `P0` Critical · `P1` High · `P2` Medium · `P3` Low  
> **Post-Remediation Status:** 2026-12-11 (`Phases C–H` implemented & test-verified; remaining approval-gated items flagged explicitly).  
> **Related Deliverables:** [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md), [`CODE_REDUNDANCY_REPORT.md`](./CODE_REDUNDANCY_REPORT.md), [`GITHUB_READINESS.md`](./GITHUB_READINESS.md), [`TEST_RESULTS.md`](./TEST_RESULTS.md).

---

## 1. Commerce, Accounting & Financial Integrity Findings (`FIN-*`)

### `FIN-001` [P0] — Unverified Simulated Nagad Checkout & Auto-Fulfillment Bypass
- **Affected File:** `apps/api/apps/commerce/api.py` (`nagad_checkout_endpoint` & `bkash_callback_endpoint`)
- **Remediation & Verification (`Phase C`):** Inverted production check fixed so `nagad_checkout_endpoint` and `bkash_callback_endpoint` Nagad path fail closed (`400 NAGAD_GATEWAY_UNAVAILABLE`) whenever `ENVIRONMENT=production` and `not is_dev_or_test`, even if `NAGAD_*` credentials exist.
- **Status:** `FIXED & VERIFIED` (`PhaseCNagadProductionGuardTests` passes).

### `FIN-002` [P1] — External bKash HTTP Refund Calls Executed Inside `transaction.atomic()` Locks
- **Affected Files:** `apps/api/apps/commerce/services.py` (`OrderFulfillmentService.refund_order`), `apps/api/apps/commerce/api.py` (`admin_create_refund_endpoint`, `admin_approve_refund_endpoint`)
- **Problem:** All three refund code paths executed live bKash `/payment/refund` HTTP requests while holding `select_for_update()` DB locks.
- **Remediation (`Phase D`):** Refactored into 3-step lock-safe execution: (1) validate and reserve `PENDING` refund / check cumulative cap inside `atomic()`; (2) execute `BKashPaymentGateway._execute_live_refund` outside DB locks (guarded on approve by distributed `cache.add("refund_exec_lock:...")`, marking newly created live refunds `REJECTED` on upstream failure); (3) commit `COMPLETED` refund, GL journal, commission clawback, receipt update & entitlement revocation in a short second `atomic()`.
- **Status:** `FIXED & VERIFIED` (`PhaseDReliabilityAndAccountingTests.test_live_bkash_refund_failure_marks_pending_rejected_without_revocation` passes).

### `FIN-003` [P1] — Pre-Existing Book Ownership Overwritten by Combo Order & `RefundAdmin` Partial/GL Bypass
- **Affected Files:** `apps/api/apps/commerce/services.py` (`fulfill_order`), `apps/api/apps/commerce/admin.py` (`RefundAdmin.save_model`)
- **Remediation (`Phase D`):**
  - Updated `OrderFulfillmentService.fulfill_order` to preserve pre-existing `ACTIVE` `BookEntitlement.order` FK instead of reassigning ownership to a newly fulfilled combo/duplicate order.
  - Updated `RefundAdmin.save_model` (fixing `obj.approved_by_id` check & wrapping in `transaction.atomic()`) to evaluate cumulative refunds for partial vs full handling, update receipts, call `CommissionService.reverse_for_order(partial_refund_amount=...)`, and post `post_refund_issued_entry`.
- **Status:** `FIXED & VERIFIED` (`test_combo_refund_preserves_previously_owned_entitlement_order_fk` & `test_coupon_usages_pagination_and_partial_refund_admin_save` pass).

### `FIN-004` [P2] — Coupon Reservation Atomicity, Partial `ebook_ids` Match, & Manual Order FX Snapshots
- **Affected Files:** `apps/api/apps/commerce/services.py` (`create_order`, `create_combo_order`), `apps/api/apps/commerce/api.py` (`admin_create_order_endpoint`)
- **Remediation (`Phase D`):** Wrapped `CouponService.validate_and_reserve_coupon` + `Order`/`OrderItem` writes inside `transaction.atomic()` in `create_order` & `create_combo_order`; enforced strict `len(ebooks) == len(unique_ids)` validation so invalid/draft book IDs cannot be silently dropped; added FX snapshot (`BASE_CURRENCY`, `fx_rate_snapshot`, `base_payable_amount`, `settlement_currency`) & coupon quota guard to `admin_create_order_endpoint`.
- **Status:** `FIXED & VERIFIED` (`test_create_order_rejects_partial_draft_ebook_ids_atomically` passes).

### `FIN-005` [P2] — Reconciliation CSV Size Cap, Case-Insensitive `transaction_id`, & PDF Header Sanitization
- **Affected Files:** `apps/api/apps/commerce/{api.py,pdf_export.py}`
- **Remediation (`Phase D`):** Added 5 MB upload ceiling (`MAX_RECON_CSV_BYTES`) with chunked reading in `admin_finance_reconciliation_import_endpoint`, normalized `transaction_id__iexact` on reconciliation/recovery checks, added bounded pagination (`page=1, page_size=100` + `meta.pagination`) to `admin_list_coupon_usages_endpoint`, and sanitized `Content-Disposition` filename + `Cache-Control: no-store` in `commerce/pdf_export.py`. *(Note: PDF typography in `pdf_export.py` keeps ReportLab ASCII normalization for Latin ledger tables and stays functional.)*
- **Status:** `FIXED & VERIFIED` (`test_coupon_usages_pagination_and_partial_refund_admin_save` & full `commerce.tests` pass).

---

## 2. Database, ORM & Performance Findings (`DB-*`)

### `DB-001` [P2] — Sequential Aggregation Loops, Bypassed Prefetches & Sync I/O in GET Endpoints
- **Affected Files:**
  - `apps/api/apps/commerce/finance.py`: `_build_trend_buckets` replaced ~150 sequential daily/monthly aggregate queries with 3 single-pass windowed `values_list` queries bucketed in Python.
  - `apps/api/apps/commerce/api.py`: `list_orders_endpoint` replaced `.payments.filter().first()`, `.invoices.order_by().first()`, and `.items.count()` (which bypassed `prefetch_related`) with Python iteration over prefetched lists.
  - `apps/api/apps/commerce/commission_api.py`: `partner_overview_endpoint` replaced per-coupon `c.usages.count()` with `annotate(usages_count_ann=Count("usages"))` and added `_mature_if_due()` existence fast-guard before calling `mature_pending_commissions()` on GETs.
  - `apps/api/apps/marketing/api.py`: `get_admin_dashboard_stats` replaced 14 sequential 7-day queries with 1 single range query.
  - `apps/api/apps/ebooks/api.py`: `admin_list_categories_endpoint` added `.annotate(ebooks_count_ann=models.Count("ebooks"))`; `admin_list_files_endpoint` bounded inline local file sync (`sync_budget = 5` per GET).
- **Status:** `FIXED & VERIFIED` (`Phase H` test suite passes).

---

## 3. Infrastructure, Docker, Workers & Proxy Findings (`INF-*`)

### `INF-001` [P0] — Docker Build Context Leaks & `Dockerfile.web.prod` Unpinned `npm install` + Missing Build Arg
- **Affected Files:** `.dockerignore`, `deploy/{Dockerfile.api,Dockerfile.web,Dockerfile.web.prod}`
- **Remediation (`Phase C` & `Phase G`):** Excluded `.env*`, vaults, media, staticfiles, SQLite, tests, docs via `.dockerignore`; switched `Dockerfile.api` to multi-stage slim build (`appuser`, removes WeasyPrint GTK/Cairo bloat & C compiler from final stage, runs `collectstatic`); upgraded `Dockerfile.web.prod` & `Dockerfile.web` to Node 24 Alpine + lockfile `npm ci` + non-root `nextjs` + `ARG NEXT_PUBLIC_API_URL=/api/v1`.
- **Status:** `FIXED (Config Validated; Live Image Build Pending Docker Daemon Availability)`

### `INF-002` [P0] — CI Workflow Outside Git Repo & Incompatible Node/Python Dependencies
- **Affected Files:** `porasuna.com/.github/workflows/ci.yml`, `apps/api/requirements.txt`, `apps/api/requirements-dev.txt`
- **Remediation (`Phase C` & `Phase F`):** Placed CI workflow inside `porasuna.com/.github/workflows/ci.yml` matching Python `3.12`, Node `24`, `tsc --noEmit`, `npm run lint`, `npm run test:unit`, and `npm run build`; added missing used runtime packages (`pypdf`, `reportlab`, `google-api-python-client`, `google-auth`) and split test tools into `requirements-dev.txt`. *(Outer `E:\PORASUNA\.github\workflows\ci.yml` flagged `PENDING_APPROVAL` for deletion.)*
- **Status:** `FIXED & VERIFIED`

### `INF-003` [P1] — Missing Persistent Storage Volumes, Host Port Exposure & Standalone ARQ Bootstrap
- **Affected Files:** `deploy/docker-compose.prod.yml`, `apps/api/workers/{high_priority,bulk_evaluation}.py`
- **Remediation (`Phase D` & `Phase G`):** Added explicit `DJANGO_SETTINGS_MODULE` + idempotent `django.setup()` at module top of both ARQ worker files; removed public `ports:` (`3000:3000`, `8000:8000`) in `docker-compose.prod.yml`, removed obsolete `version`, added `ebook_prod_data:/app/data` and `media_prod_data:/app/media` across `api`, `worker`, `pdf-worker`, and added `frontend` healthcheck + build args.
- **Status:** `FIXED & VERIFIED` (`WORKERS_IMPORT_OK`; `docker compose config --quiet` exited `0`).

### `INF-004` [P1] — Caddy Reverse Proxy Path Collisions
- **Affected File:** `deploy/caddy/Caddyfile`
- **Remediation (`Phase G`):** Fixed `/admin*` collision by routing `/admin` and `/admin/analytics*` to `frontend:3000` while scoping `/admin/*` to `api:8000`; removed broken `/verify/*` backend hijack (restoring Next.js `/verify/[id]`); removed nonexistent `/notifications/stream`, `/config/*`, and deprecated `experimental_http3`.
- **Status:** `FIXED` (Config inspection verified; runtime verification awaits live Caddy container).

---

## 4. Frontend & UX Findings (`FE-*`)

### `FE-001` [P1] — Ephemeral Login (`Remember me` Unchecked) Broken Across 4 Frontend Modules
- **Affected Files:** `ebook-card.tsx`, `ReferralTracker.tsx`, `app/reader/page.tsx`, `ReaderPageClient.tsx`
- **Remediation (`Phase E`):** Migrated all remaining direct `localStorage.getItem("access_token")` and `localStorage.setItem("user_info")` calls to `getAccessToken()` and `setStoredUserInfo()` from `@/lib/auth-storage`.
- **Status:** `FIXED & VERIFIED`

### `FE-002` [P2] — 401 Retry Idempotency Loss, Duplicate Storage Events, Reset-OTP UI & Modal State
- **Affected Files:** `api-client.ts`, `auth-storage.ts`, `auth-context.tsx`, `purchased-books-context.tsx`, `dashboard/layout.tsx`, `verify-reset-otp/page.tsx`, `device-swap-modal.tsx`, `ebook-details.tsx`, `next.config.ts`
- **Remediation (`Phase E` & `Phase F`):**
  - Preserved `Idempotency-Key` across 401 refresh retries in `api-client.ts`.
  - Removed synthetic duplicate same-tab `"storage"` dispatch from `auth-storage.ts` and filtered cross-tab `StorageEvent.key` in auth/library/dashboard providers.
  - Masked destination identifier in `verify-reset-otp/page.tsx`, fixed `useEffect` `[queryIdent]` dependency, and preserved `identifier` on resend.
  - Synced `DeviceSwapModal` `selectedId` on open; dispatched `"cartchange"` in `ebook-card.tsx` and `ebook-details.tsx`; enabled Next.js build linting (`ignoreDuringBuilds: false`).
- **Status:** `FIXED & VERIFIED` (`tsc=0`, `lint=0`, `test:unit=4/4`, `next build` exit `0`).

### `FE-003` [P2] — Orphaned LMS Pages Calling Unimplemented Endpoints
- **Affected Files:** `apps/web/src/app/pay/req/[token]/page.tsx`, `apps/web/src/app/verify/[id]/page.tsx`
- **Status:** `PENDING_APPROVAL` (preserved unmodified pending explicit user instruction to deprecate or delete).
