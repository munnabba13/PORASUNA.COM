# PORASUNA — Audit & Remediation Changelog (`REMEDIATION_CHANGELOG.md`)

> Chronological phase-by-phase record of all inspected files, verified root causes, code/config changes, affected files, and validation runs (`Phases A–I`).

---

## Phase A — Discovery & Baseline (Completed)
- **Scope Inspected:** Workspace `E:\PORASUNA`, Git root `E:\PORASUNA\porasuna.com` (5 baseline commits `213b45e`..`9708500`), all 5 Django backend apps, Next.js 15 frontend (`209` source/test files), `.github/workflows/ci.yml`, `deploy/*`, `.env.example`, and `docs/*`.
- **Changes Made:** None (`0` files edited).
- **Baseline Checks:** Backend `160/160` passed (`26.924s`), `check` (`0`), `makemigrations --check` (`No changes`), `check --deploy` (`0`); Frontend `tsc --noEmit` (`0`), `test:unit` (`4/4`), `lint` (`0` errors, `27` warnings), `next build` (`0`).

---

## Phase B — Audit & Risk Classification (Completed)
- **Deliverables Created (`porasuna.com/docs/audit/`):** `EXECUTIVE_SUMMARY.md`, `REPOSITORY_INVENTORY.md`, `SECURITY_AUDIT.md`, `COMPLETE_AUDIT_REPORT.md`, `CODE_REDUNDANCY_REPORT.md`, `GITHUB_READINESS.md`, `PRODUCTION_DEPLOYMENT_RUNBOOK.md`, `TEST_RESULTS.md`, `REMEDIATION_CHANGELOG.md`.
- **Changes to Code/Config:** None (`0` files edited).

---

## Phase C — Critical Security & Git Hygiene Fixes (Completed & Verified)
- **Modified/Added Files:**
  - `porasuna.com/.gitignore`, `porasuna.com/.dockerignore` — Excluded `.env.*` (`!.env.example`), `deploy/userlist.txt`, `apps/api/data/`, `media/`, `staticfiles/`, `db.sqlite3*`, Playwright outputs, and docs from Git/Docker build contexts.
  - `porasuna.com/.github/workflows/ci.yml` — Created CI workflow inside actual `.git` root with fixed `apps/api` / `apps/web` working directories, Python `3.12`, Node `24`, `tsc`, `lint`, `test:unit`, and `build`.
  - `apps/api/apps/users_auth/services.py` — Fixed `change_password` cache invalidation key (`user_tok_ver:{id}` -> `user_ver:{id}`).
  - `apps/api/apps/users_auth/routers/{admin_users,admin_roles,admin_otp,admin_resets,admin_devices,admin_sessions}.py` — Enforced granular `check_capability()`, blocked non-superuser mutation/cloning of superusers or privileged roles, redacted raw OTP/hashes, added `_csv_safe` CSV injection escaping.
  - `apps/api/apps/core_platform/{middleware.py,outbox.py,api.py}` — Verified access JWT in `RateLimiterMiddleware` before tier elevation; removed unsigned `json.loads` UTM fallback; redacted `SMS_OTP_REQUESTED` OTP codes on outbox dispatch; added capability check on `/admin/system/health`.
  - `apps/api/apps/marketing/{api.py,services.py}` — Enforced `check_capability` analytics RBAC, hardened `/marketing/events` against unauthenticated overwrites of user/order-bound events, moved Meta CAPI token out of URL query strings into POST body and redacted query secrets in error logs.
  - `apps/api/apps/ebooks/api.py` — Removed shadowed `_read_ebook_file_bytes` & fixed sample PDF 4-tuple unpacking, restricted `DRAFT`/`ARCHIVED` metadata to staff, enforced active `BookEntitlement` check on study endpoints, blocked deleting ordered e-books (`409 EBOOK_IN_ORDERS`), enforced `check_capability` across 38 admin endpoints.
  - `apps/api/apps/commerce/api.py` — Fixed inverted Nagad production guard to fail closed (`400 NAGAD_GATEWAY_UNAVAILABLE`) when `ENVIRONMENT=production`; added capability checks at L2715/L3573.
  - `apps/api/apps/{users_auth,ebooks,commerce}/tests.py` — Added `PhaseCSecurityAuditHardeningTests`, `PhaseCSecurityHardeningEbooksTests`, `PhaseCNagadProductionGuardTests`.
- **Verification:** `manage.py test apps --verbosity=2` -> `164` tests passing in `30.297s`.

---

## Phase D — Backend, Database & Finance Fixes (Completed & Verified)
- **Modified Files:**
  - `apps/api/workers/{high_priority.py,bulk_evaluation.py}` — Added explicit `DJANGO_SETTINGS_MODULE` default & idempotent `django.setup()` bootstrap for standalone ARQ execution.
  - `apps/api/apps/commerce/pdf_export.py` — Sanitized `Content-Disposition` filename & set `Cache-Control: no-store`.
  - `apps/api/apps/commerce/services.py` — Wrapped `CouponService.validate_and_reserve_coupon` inside `transaction.atomic()` for `create_order` & `create_combo_order`; enforced strict `len(ebooks) == len(unique_ids)`; preserved existing `ACTIVE` `BookEntitlement.order` FK on combo fulfillment; refactored live bKash `refund_order` execution outside DB row locks (`PENDING` -> external gateway -> `COMPLETED`/`REJECTED`).
  - `apps/api/apps/commerce/api.py` — Deduped imports (`transaction`, `publish_outbox_event`); eliminated prefetched `list_orders_endpoint` N+1 queries; added FX snapshot fields & coupon quota validation to `admin_create_order_endpoint`; enforced `transaction_id__iexact` on reconciliation/recovery; moved `BKashPaymentGateway._execute_live_refund` outside `transaction.atomic()` in `admin_create_refund_endpoint` and `admin_approve_refund_endpoint`; added pagination (`page`, `page_size`) + `meta.pagination` to `/admin/coupon-usages`; added 5 MB bounded chunked read on reconciliation CSV import.
  - `apps/api/apps/commerce/admin.py` — Fixed `RefundAdmin.save_model` (`approved_by_id` guard, `atomic()`, partial vs full refund handling, receipts, commission reversal, and `post_refund_issued_entry`).
  - `apps/api/apps/commerce/finance.py` — Replaced ~150 sequential trend bucket aggregate/count queries with 3 single-pass windowed `values_list` queries.
  - `apps/api/apps/commerce/commission_api.py` — Annotated coupon `usages_count_ann` in `partner_overview_endpoint` and added lightweight `_mature_if_due()` `.exists()` guard before running `mature_pending_commissions()` on GET routes.
  - `apps/api/apps/marketing/api.py` — Replaced 14-query 7-day dashboard chart loop with 1 single range query.
  - `apps/api/apps/ebooks/api.py` — Annotated `ebooks_count_ann` on `admin_list_categories_endpoint` and bounded local file sync budget (`sync_budget = 5`) on `admin_list_files_endpoint`.
  - `apps/api/apps/commerce/tests.py` — Added `PhaseDReliabilityAndAccountingTests`.
- **Verification:** `manage.py check`, `makemigrations --check --dry-run`, `manage.py test apps --verbosity=2` -> `168` tests passing in `29.334s`.

---

## Phase E — Frontend Session & UX Fixes (Completed & Verified)
- **Modified Files (`apps/web/src/`):**
  - `components/catalog/ebook-card.tsx`, `components/layout/ReferralTracker.tsx`, `app/reader/page.tsx`, `components/reader/ReaderPageClient.tsx` — Switched direct `localStorage` access to `getAccessToken()` / `setStoredUserInfo()`, supporting non-remembered `sessionStorage` sessions cleanly.
  - `lib/api-client.ts` — Preserved `Idempotency-Key` across 401 token-refresh retry requests.
  - `lib/auth-storage.ts`, `lib/auth-context.tsx`, `lib/purchased-books-context.tsx`, `app/dashboard/layout.tsx` — Removed redundant synthetic same-tab `"storage"` dispatch and filtered cross-tab `StorageEvent.key` changes.
  - `app/verify-reset-otp/page.tsx` — Masked destination address in UI, fixed `useEffect` `[queryIdent]` dependency, and preserved `identifier` in `sessionStorage` on OTP resend.
  - `components/auth/device-swap-modal.tsx` — Synced `selectedId` state when `activeDevices` updates on modal open.
  - `components/catalog/ebook-details.tsx` & `ebook-card.tsx` — Dispatched `"cartchange"` after cart add so header badge syncs immediately.
- **Verification:** `npx tsc --noEmit` (`0`), `npm run lint` (`0` errors), `npm run test:unit` (`4/4` passing).

---

## Phase F — Code Cleanup & Dependency Optimization (Completed & Verified)
- **Modified/Added/Removed Files:**
  - `apps/api/apps/core_platform/{middleware.py,tests.py}` — Normalized `core_platform.*` imports to `apps.core_platform.*`; removed untracked duplicate `apps/api/core_platform/` proxy directory.
  - `apps/api/requirements.txt` & Added `apps/api/requirements-dev.txt` — Removed 8 unused packages (`dj-database-url`, `pydantic-settings`, `pyjwt`, `httpx`, `requests`, `weasyprint`, `boto3`, `django-storages`), added 4 missing active runtime dependencies (`pypdf`, `reportlab`, `google-api-python-client`, `google-auth`), and split dev/lint/test tools into `requirements-dev.txt`.
  - `apps/web/next.config.ts` — Changed `eslint.ignoreDuringBuilds` from `true` to `false`.

---

## Phase G — Docker, Caddy & Production Deployment Hardening (Completed)
- **Modified Files:**
  - `deploy/Dockerfile.api` — Switched to two-stage wheel build, removed unused WeasyPrint GTK/Pango/Cairo libs and runtime build compilers, added non-root `appuser`, pre-created `/app/data` & `/app/media`, ran clean `collectstatic --noinput` via `config.settings.test`.
  - `deploy/Dockerfile.web.prod` & `deploy/Dockerfile.web` — Upgraded to `node:24-alpine`, switched `npm install` to lockfile-deterministic `npm ci`, added `ARG NEXT_PUBLIC_API_URL=/api/v1` build-time injection and non-root `nextjs` user (`UID 1001`).
  - `deploy/docker-compose.prod.yml` & `deploy/docker-compose.dev.yml` — Removed obsolete `version: '3.9'`; replaced public `3000:3000` & `8000:8000` `ports:` with `expose:` in prod; mounted persistent `ebook_prod_data:/app/data` & `media_prod_data:/app/media` across `api`, `worker`, `pdf-worker`; added `frontend` build args & healthcheck.
  - `deploy/caddy/Caddyfile` — Routed `/admin` & `/admin/analytics*` cleanly to `frontend:3000` and scoped `/admin/*` to `api:8000`; removed broken `/verify/*` hijack and dead `/notifications/stream`, `/config/*`, & `experimental_http3` blocks.
  - `.env.example` — Documented `TRUSTED_PROXY_IPS` Docker bridge CIDR & `DB_HOST=db`/`DB_PORT=5432` for direct production Compose.
  - `docs/audit/PRODUCTION_DEPLOYMENT_RUNBOOK.md` — Finalized deployment, migration, persistent storage, backup/restore, and rollback runbook.

---

## Phase H & Phase I — Final Full Validation & Deliverable Reconciliation (Completed)
- **Verified Post-Edit Suite (`Phase H`):**
  - Backend: `WORKERS_IMPORT_OK`, `manage.py check` (`0`), `makemigrations --check --dry-run` (`No changes`), `manage.py test apps` (`168/168` in `34.728s`), `manage.py check --deploy` (`0` with synthetic key).
  - Frontend: `npx tsc --noEmit` (`0`), `npm run lint` (`0` errors), `npm run test:unit` (`4/4`), `npm run build` (`83` route rows built cleanly with `eslint.ignoreDuringBuilds: false`).
  - Infrastructure: `docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.example config --quiet` (`exit 0`).
- **Deliverables Updated (`Phase I`):** All 9 files in `docs/audit/` synchronized with final evidence and explicit approval gates (`"otp_code": "verified"` / `social_login` 2FA redesign, legacy pre-pivot routes/commands/compose removal, outer `.github/` removal, Git commit/push, and live server deployment).
