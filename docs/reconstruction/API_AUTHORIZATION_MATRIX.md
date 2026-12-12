# PORASUNA — API Authorization & RBAC Security Matrix (`API_AUTHORIZATION_MATRIX.md`)

> **Verified Across:** All `353` Django Ninja endpoints + `apps/users_auth/routers/shared.py` (`_CAPABILITY_CATALOG` & `_DEFAULT_ROLE_CAPABILITIES`).

---

## 1. Authentication & Authorization Layers

1. **Layer 1 (`DualAuthMiddleware` + `get_auth_user()`):** Extracts Bearer JWT (`Authorization: Bearer <token>`) or HTTP cookie (`access_token` / `porasuna_session`) + fallback Django admin `sessionid`. Strictly passes `expected_type="access"` to `verify_token()`, checks durable `User.token_version`, checks `revoked_dev:{device_id}` and `revoked_sess:{sid}`, and enforces `_enforce_csrf_if_mutating(request)` for non-Bearer cookie/session mutating calls.
2. **Layer 2 (`check_admin_permission()` / `check_admin_analytics_access()`):** Asserts `user.is_staff or user.is_superuser` (`403` otherwise).
3. **Layer 3 (`check_capability(request, capability)`):** Evaluates effective dynamic capabilities from `UserRole -> Role -> GlobalAuthSetting('role_capabilities')` merged with `_DEFAULT_ROLE_CAPABILITIES`, plus cascade implications (`orders.manage_all -> orders.view_order_details`, `finance.view_and_refund -> orders.view_order_details`, `users.manage_all -> users.view_profiles`, `ebooks.upload_and_delete -> ebooks.view_and_edit`). `is_superuser` automatically satisfies all 17 capabilities.
4. **Layer 4 (Ephemeral Stream Token Gate `_verify_stream_request_token()`):** Validates 900-second HMAC-SHA256 `reader_stream` JWT signature, `eid`, `fid`, `jti`, `k_nonce`, and requester `X-Device-Fingerprint` before reading private storage bytes.
5. **Edge Layer (`apps/web/src/middleware.ts`):** Redirects `/dashboard/:path*` to `/login` if cookie `porasuna_logged_in !== "1"` (UX pre-guard; real authority enforced on API).

---

## 2. The 17 System Capabilities & Default Role Mapping (`users_auth/routers/shared.py`)

| Capability ID | Module | Default Roles Assigned |
| :--- | :--- | :--- |
| `users.view_profiles` | Core Catalog / RBAC | SUPER_ADMIN, ADMIN, SUPPORT, SUPPORT_AGENT, STAFF (+ implied by `users.manage_all`) |
| `users.manage_all` | Core Catalog / RBAC | SUPER_ADMIN, ADMIN |
| `roles.assign_and_manage` | Core Catalog / RBAC | SUPER_ADMIN |
| `security.request_device_unlock` | Core Catalog / RBAC | SUPPORT, SUPPORT_AGENT, STAFF |
| `security.reset_device_lock` | Core Catalog / RBAC | SUPER_ADMIN, ADMIN, SUPPORT, SUPPORT_AGENT |
| `security.manage_otp_sessions` | Core Catalog / RBAC | SUPER_ADMIN, ADMIN |
| `ebooks.view_and_edit` | Core Catalog / RBAC | SUPER_ADMIN, ADMIN (+ implied by `ebooks.upload_and_delete`) |
| `ebooks.upload_and_delete` | Core Catalog / RBAC | SUPER_ADMIN |
| `orders.view_order_details` | Core Catalog / RBAC | SUPPORT, SUPPORT_AGENT, STAFF (+ implied by `orders.manage_all` & `finance.view_and_refund`) |
| `orders.manage_all` | Core Catalog / RBAC | SUPER_ADMIN, ADMIN |
| `finance.view_and_refund` | Core Catalog / RBAC | SUPER_ADMIN |
| `reports.view_analytics` | Core Catalog / RBAC | SUPER_ADMIN, ADMIN, STAFF |
| `settings.system_configuration` | Core Catalog / RBAC | SUPER_ADMIN |
| `store.browse_catalog` | Core Catalog / RBAC | CUSTOMER |
| `orders.create_checkout` | Core Catalog / RBAC | CUSTOMER |
| `reader.access_entitled_books` | Core Catalog / RBAC | CUSTOMER |
| `profile.manage_own_devices` | Core Catalog / RBAC | CUSTOMER |

---

## 3. Endpoint Authorization Distribution (`353` Total Endpoints)

| Authorization Enforcement Tier | Endpoint Count |
| :--- | :---: |
| Staff/Admin (`is_staff` or `is_superuser`) | 131 |
| Authenticated User (JWT/Cookie) | 53 |
| Staff + Capability (`finance.view_and_refund`) | 43 |
| Public | 37 |
| Staff + Capability (`settings.system_configuration`) | 26 |
| Staff + Capability (`orders.manage_all`) | 22 |
| Staff + Capability (`orders.view_order_details`) | 18 |
| Staff + Capability (`users.manage_all`) | 10 |
| Staff + Capability (`users.manage_all | roles.assign_and_manage`) | 3 |
| Signed Stream Token (`900s` HMAC + Device FP) | 2 |
| Entitlement / Public Sample Rate-Limited (`120/m` Auth, `60/m` Sample) | 2 |
| Staff + Capability (`settings.system_configuration | reports.view_analytics`) | 1 |
| Staff + Capability (`ebooks.upload_and_delete`) | 1 |
| Staff + Capability (`ebooks.upload_and_delete | ebooks.view_and_edit`) | 1 |
| Public + Optional Auth | 1 |
| Staff + Capability (`admin capability`) | 1 |
| Staff + Capability (`finance.view_and_refund`, `orders.manage_all`) | 1 |

---

## 4. Security Observation: Granular Capability vs Generic Staff Endpoints

- **Capability-Guarded Admin Endpoints (`check_capability`):** `131` routes explicitly restrict sensitive operations (`settings.system_configuration`, `finance.view_and_refund`, `orders.manage_all`, `orders.view_order_details`, `users.manage_all`, `roles.assign_and_manage`, `ebooks.upload_and_delete`, `ebooks.view_and_edit`, `reports.view_analytics`).
- **Coarse `is_staff`-Only Admin Endpoints (`check_admin_permission` / `check_admin_analytics_access`):** Routes without an explicit `check_capability` check permit **any** `is_staff=True` user (including `SUPPORT_AGENT` or custom staff roles) to invoke them once logged in (notably some analytics/ebook/user endpoints). Recommend auditing whether lower-privilege staff roles should be restricted further via `check_capability` during future hardening.
- **Debug/Test Core Endpoints (`/api/v1/test/envelope`, `/api/v1/test/error`, `/api/v1/test/idempotent-mutation`):** Exposed publicly without auth (`core_platform/api.py:133-145`) for envelope/idempotency verification; consider disabling in production or gating behind `DEBUG`.

---

## 5. Complete Role & Endpoint Group Access Matrix

| Endpoint Domain / Resource Group | Visitor | Customer | Staff / Support | Admin (`ADMIN`) | Super Admin | Enforcement Reference |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Health Probes (`/health`, `/ready`, `/health/ready`) | Allow | Allow | Allow | Allow | Allow | Public |
| Public Storefront Settings (`/public/settings`, CMS) | Allow | Allow | Allow | Allow | Allow | Public (excludes sensitive fragments) |
| Public Catalog (`/ebooks`, `/categories`, `/authors`, `/combos`, `/sample-stream`) | Allow | Allow | Allow | Allow | Allow | Public (`PUBLISHED` filter) |
| Auth Challenges (`/auth/register`, `/login`, `/otp/*`, `/forgot-password`, `/social/*`) | Allow | Allow | Allow | Allow | Allow | Rate-limited + OTP/Argon2/OAuth |
| Account Self-Service (`/auth/me`, `/devices`, `/change-password`, `/totp/*`) | Deny (401) | Allow | Allow | Allow | Allow | `get_auth_user()` + own ownership |
| Cart, Coupons, Checkout, Customer Orders (`/cart*`, `/coupons/apply`, `/checkout*`, `/orders`) | Deny (401) | Allow | Allow | Allow | Allow | `get_auth_user()` + RateLimiter fail-closed |
| Reader Token, Stream, Cipher Stream & Progress (`/read-token`, `/read-stream`, `/cipher-stream`, `/progress`, `/bookmarks`, `/notes`, `/tts`) | Sample Only | Owned / Free Books | Owned / Free Books | Staff Preview + Owned | Full | `get_authenticated_user()` + `BookEntitlement` + `_verify_stream_request_token()` |
| Referral Click Tracking (`/referrals/track`, `/marketing/events*`) | Allow | Allow | Allow | Allow | Allow | Public (optional auth attribution) |
| Admin Marketing & Analytics BI (`/admin/analytics/*`, `/admin/marketing/*`, `/admin/dashboard/stats`) | Deny | Deny | Allow (`is_staff`) | Allow | Allow | `check_admin_analytics_access()` |
| Admin Finance, Ledger, Recon, Refunds & Manual MFS/QR (`/admin/finance/*`, `/admin/manual-payments/*`, `/admin/refunds*`) | Deny | Deny | Conditional (`is_staff` or cap) | Conditional | Full | `finance.view_and_refund` / `settings.system_configuration` / `orders.*` |
| Admin Roles, Capabilities & System Config (`/admin/roles*`, `/admin/settings*`) | Deny | Deny | Deny | Restricted (no `SUPER_ADMIN` escalation) | Full | `roles.assign_and_manage`, `settings.system_configuration`, `is_superuser` guards |