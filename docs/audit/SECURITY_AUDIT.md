# PORASUNA — Security Audit (`SECURITY_AUDIT.md`)

> **Severity Scale:** `P0` Critical · `P1` High · `P2` Medium · `P3` Low  
> **Post-Remediation Update:** 2026-12-11 (`Phase C`, `Phase D`, `Phase G`, and `Phase H` complete).  
> **Secret Handling Policy:** No real secret values were printed or stored in logs or audit documentation.

---

## 1. Critical Security Findings (`P0`)

### `SEC-001` [P0] — Missing Granular RBAC & Superuser Escalation in `users_auth` Admin Routers
- **Affected Files:** `apps/api/apps/users_auth/routers/{admin_users,admin_roles,admin_otp,admin_devices,admin_sessions,admin_resets}.py`
- **Root Cause & Risk:** Six admin routers enforced only `check_admin_permission` (`is_staff`), enabling lower-privilege staff to mutate superuser credentials/permissions/groups (`admin_update_user_endpoint`), clone `SUPER_ADMIN` (`admin_clone_role_endpoint`), export formulas without escaping, or view unmasked OTP codes/hashes.
- **Remediation Implemented (`Phase C`):**
  - Enforced granular `check_capability()` (`users.view_profiles`, `users.manage_all`, `roles.assign_and_manage`, `security.manage_otp_sessions`, `security.reset_device_lock`, `settings.system_configuration`).
  - Blocked non-superusers from creating/editing/promoting/demoting/deleting superusers or modifying `group_ids` / `user_permission_ids`, and blocked cloning `SUPER_ADMIN` or elevated capabilities.
  - Redacted `raw_code` and `otp_code_hash` from admin API responses and added `_csv_safe` CSV injection quoting to `admin_roles.py`.
- **Implementation Status:** `FIXED & VERIFIED`
- **Validation Evidence:** `PhaseCSecurityAuditHardeningTests` (`test_privilege_escalation_blocks_non_superuser_mutations_and_role_cloning`) & `PorasunaAdminResetAuditTestCase` pass in full suite (`168/168`).

### `SEC-002` [P0] — Sensitive Files & Private E-Book Vault Exposed to Git and Docker Build Contexts
- **Affected Files:** `.gitignore`, `.dockerignore`, `deploy/Dockerfile.api`, `deploy/Dockerfile.web.prod`
- **Root Cause & Risk:** `.gitignore` used `*.env` (failing to ignore `.env.production`) and omitted `apps/api/data/` (212+ MB private e-book storage & QR vault) and `deploy/userlist.txt`. `.dockerignore` allowed private env files, vaults, media, and SQLite DBs into Docker build contexts.
- **Remediation Implemented (`Phase C` & `Phase G`):**
  - Updated `.gitignore` to exclude `.env.*` (`!.env.example`), `deploy/userlist.txt`, `apps/api/data/`, `media/`, `staticfiles/`, `db.sqlite3*`, and Playwright outputs.
  - Hardened `.dockerignore` to exclude `**/.env*` (`!**/.env.example`), `**/data`, `**/media`, `**/staticfiles`, `**/userlist.txt`, `**/db.sqlite3*`, `**/.git*`, `.github`, `**/e2e`, `docs`.
  - Updated `Dockerfile.api` (two-stage non-root image cleanly running `collectstatic`) and `Dockerfile.web.prod` (`npm ci`, non-root user, explicit `ARG NEXT_PUBLIC_API_URL`).
- **Implementation Status:** `FIXED & VERIFIED` (`git status` confirms `.env.production` & `apps/api/data/` no longer untracked; `docker compose config --quiet` exited `0`).

### `FIN-001` [P0] — Unverified Simulated Nagad Checkout & Auto-Fulfillment in Production
- **Affected File:** `apps/api/apps/commerce/api.py` (`nagad_checkout_endpoint` & `bkash_callback_endpoint`)
- **Problem & Remediation (`Phase C`):** Inverted condition allowed simulated Nagad callback auto-fulfillment in production whenever `NAGAD_*` env vars existed. Inverted guard fixed to fail closed (`400 NAGAD_GATEWAY_UNAVAILABLE`) whenever `ENVIRONMENT=production` and `not is_dev_or_test`, even if `NAGAD_*` credentials are populated.
- **Implementation Status:** `FIXED & VERIFIED` (`PhaseCNagadProductionGuardTests.test_simulated_nagad_blocked_in_production_even_with_credentials_set` passes).

---

## 2. High-Severity Vulnerabilities (`P1`)

### `SEC-003` [P1] — `"otp_code == 'verified'"` Login Sentinel, `change_password` Cache Key Mismatch & `social_login` TOTP Bypass
- **Affected File:** `apps/api/apps/users_auth/services.py` (`L1762-1763`, `L2136-2138`, `L2420-2490`)
- **Remediation & Current Status:**
  1. **`change_password` cache key mismatch (`FIXED & VERIFIED` in `Phase C`):** Changed `user_tok_ver:{id}` to `user_ver:{id}` so password resets immediately revoke active JWTs (`PhaseCSecurityAuditHardeningTests.test_change_password_invalidates_cached_user_ver_immediately`).
  2. **`"otp_code == 'verified'"` sentinel & `social_login` TOTP enforcement (`PENDING_APPROVAL`):** Preserved per §12 governance because altering OTP sentinel login or adding OAuth 2FA step changes authentication contract & existing test assumptions. Recommended for post-audit approval and coordinated client/test migration.

### `SEC-004` [P1] — E-Book DRM, Public Draft Metadata Leak, Study-Tool Ownership Gaps & `ebooks` Admin RBAC
- **Affected File:** `apps/api/apps/ebooks/api.py`
- **Remediation Implemented (`Phase C`):**
  - Removed shadowed `_read_ebook_file_bytes` definition and unpacked 4-tuple cleanly in sample PDF streaming.
  - Restricted `get_ebook_details` `DRAFT`/`ARCHIVED` metadata access to authenticated staff only.
  - Enforced `_ensure_ebook_study_access` (active `BookEntitlement`, free `sale_price/price <= 0`, or staff) across reading progress, bookmarks, notes, study heartbeat, and stats.
  - Blocked deleting ordered e-books (`409 EBOOK_IN_ORDERS`) and replaced 38 `check_admin_permission` checks with `check_capability()`.
- **Implementation Status:** `FIXED & VERIFIED` (`PhaseCSecurityHardeningEbooksTests` & `StudyToolsCloudSyncTestCase` pass).

### `SEC-005` [P1] — Unauthenticated `/marketing/events` Mutation & External Secrets in URLs
- **Affected Files:** `apps/api/apps/marketing/{api.py,services.py}`
- **Remediation Implemented (`Phase C`):**
  - Moved Meta CAPI `access_token` from URL query parameter into POST JSON payload and redacted `access_token` / `api_secret` from exception logs.
  - Protected `sync_browser_pixel_event` (`/marketing/events*`) against unauthenticated overwrites of user/order-bound `MarketingEvent` rows; enforced capability check on `check_admin_analytics_access`.
- **Implementation Status:** `FIXED & VERIFIED` (`Phase H` suite passes).

### `SEC-006` [P1] — Public `/media/*` Scope & Caddy Path Collisions (`Caddyfile`)
- **Affected Files:** `apps/api/config/urls.py`, `deploy/caddy/Caddyfile`, `apps/api/media/`
- **Remediation Implemented (`Phase G`):**
  - Verified `apps/api/media/` contains only public book cover artwork (`covers/51a81b24923c4559a45f5d2b8da6527e.jpg`), while private e-books & QR vaults live inside `/app/data/`.
  - Fixed `deploy/caddy/Caddyfile` to route `/admin` and `/admin/analytics*` cleanly to `frontend:3000`, restrict `/admin/*` to Django Admin `api:8000`, remove broken `/verify/*` hijack (preserving Next.js `/verify/[id]`), and remove dead `/notifications/stream` and `/config/*` routes.
- **Implementation Status:** `FIXED & VERIFIED` (Static audit & config checks clean).

---

## 3. Medium & Minor Hardening (`P2` / `P3`)

- **`SEC-007` [P2] — Rate Limiter Spoofing & Unsigned UTM Cookie Fallback (`core_platform/middleware.py`):** **FIXED & VERIFIED (`Phase C`)** — Bearer/cookie token is verified via `verify_token(..., expected_type="access")` before elevating rate-limit tier; unsigned `json.loads` UTM fallback removed.
- **`SEC-008` [P2] — OTP Outbox Plaintext Exposure (`core_platform/outbox.py`):** **FIXED & VERIFIED (`Phase C`)** — `SMS_OTP_REQUESTED` redacts `otp_code` to `"[REDACTED]"` in persisted outbox payload upon dispatch.
- **`SEC-009` [P2] — PDF `Content-Disposition` Header Injection (`commerce/pdf_export.py`):** **FIXED & VERIFIED (`Phase D`)** — Sanitizes exported PDF filename and adds `Cache-Control: no-store`.
- **`SEC-010` [P2] — Missing Capability Guards (`core_platform/api.py:92`, `commerce/api.py:2715,3573`):** **FIXED & VERIFIED (`Phase C`)**.
- **`SEC-011` [P3] — Git History & Host Port Exposure:** Verified `0` real secrets in Git commits (`213b45e`..`9708500`); removed public host `ports:` (`3000:3000`, `8000:8000`) from `deploy/docker-compose.prod.yml` in `Phase G`.
