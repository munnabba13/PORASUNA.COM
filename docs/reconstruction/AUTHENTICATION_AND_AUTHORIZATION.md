# PORASUNA — Authentication, Authorization & Device Lock Specification (`AUTHENTICATION_AND_AUTHORIZATION.md`)

> **Modules Covered:** `apps/api/apps/users_auth/{models,services,email,sms}.py`, `apps/api/apps/users_auth/routers/{shared,auth,admin_*}.py`, `apps/api/apps/core_platform/{middleware,tokens,network,rate_limit}.py`, `apps/web/src/components/auth/*`, `apps/web/src/lib/{auth-storage,api-client,fingerprint}.ts`, `apps/web/src/middleware.ts`  
> **Database Footprint (`9` Models):** `User` (`users`), `Role` (`roles`), `UserRole` (`user_roles`), `UserDevice` (`user_devices`), `UserSession` (`user_sessions`), `GlobalAuthSetting` (`auth_system_settings`), `OTPVerification` (`otp_verifications`), `StaffProfile` (`staff_profiles`), `SupportDeviceResetAudit` (`support_device_reset_audits`).

---

## 1. Identity & Token Architecture

### 1.1 Custom User Model (`users_auth.User`, table `users`)
- **Primary Key:** `UUIDv4` (`id`).
- **Identifiers:** Nullable unique `email` + PostgreSQL functional `UniqueConstraint(Lower('email'), name='uniq_users_email_lower')`; nullable unique `phone` normalized via `normalize_phone()` into E.164 `+8801[3-9]\d{8}` (`services.py:57-69`).
- **Password Hashing:** `Argon2PasswordHasher` primary (`argon2-cffi`), `PBKDF2PasswordHasher` fallback (`config/settings/base.py:107-110`); validators require min length 8 + Django similarity/common/numeric checks (`base.py:100-105`).
- **Durable Revocation Counter (`token_version`):** Stored permanently in PostgreSQL (`User.token_version`) and mirrored into cache (`user_ver:{user_id}` with `86400s` TTL via `get_user_token_version` / `bump_user_token_version`, `services.py:80-100`).

### 1.2 Dual Token Transport & Verification (`shared.py:88-151`)
- `DualAuthMiddleware` extracts `Authorization: Bearer <token>` or browser cookies (`porasuna_session` / `access_token`), attaching them to `request.auth_token` / `request.auth_type`.
- `get_auth_user(request)` enforces:
  1. `verify_token(token, expected_type="access")` — strictly rejects `refresh`, `pending_login`, `pw_reset`, or `reader_stream` tokens from being used as access credentials.
  2. Active user check (`is_active=True`).
  3. Revocation checks: `parsed_ver < effective_ver`, `revoked_dev:{dev_id}`, `revoked_sess:{sid}`, and DB `UserSession.is_revoked=True`.
  4. **CSRF Enforcement:** Non-Bearer cookie JWTs and fallback Django `sessionid` cookies run `_enforce_csrf_if_mutating(request)` on all non-safe HTTP methods (`POST`/`PUT`/`PATCH`/`DELETE`).

---

## 2. Core Authentication Flows

### 2.1 OTP-Gated Registration (`AuthService.register`, `services.py:1456-1560`)
1. Requires `email` or `phone`; validates format (`validate_registration_email`), checks duplicates across active & inactive rows, and enforces `validate_registration_password`.
2. When `GlobalAuthSetting.is_otp_enabled()` is true (default), instead of pre-creating an active `User`, `register()` sends a `REGISTRATION` OTP challenge and caches `pending_payload` (`reg_pending:{otp_challenge_id}`, TTL `max(expiry_seconds * 3, 900)` seconds) containing pre-hashed Argon2 password & metadata.
3. Upon `POST /api/v1/auth/otp/verify` (`OTPService.verify_otp` using `select_for_update()` + constant-time `hmac.compare_digest`), account creation commits atomically (`is_active=True`, `email_verified` / `phone_verified` flagged true) alongside initial `UserRole(CUSTOMER)`, `UserDevice`, `UserSession`, and JWT tokens.

### 2.2 Password, OTP & TOTP Login + Refresh Token Rotation (`services.py`)
- **Access & Refresh Tokens:** Access JWT (`15m`, `expires_in: 900`), Refresh JWT (`30d`, SHA-256 hashed in `UserSession.refresh_token_hash`).
- **Staff 2FA (`TOTP`):** `enable_totp` / `disable_totp` (`services.py:2208-2243`) allow `is_staff`/`is_superuser` accounts to enable RFC 6238 6-digit authenticator verification.
- **Refresh Rotation & Replay Detection (`AuthService.refresh_token`, `services.py:1886-1960+`):** Locks `UserSession` via `select_for_update()`, rotates `refresh_token_hash`, tracks rotated hashes (`rotated_rt:{hash}`), and **immediately revokes the entire `UserSession` (`is_revoked=True`)** if a rotated refresh token is replayed.
- **Frontend Remember Me (`auth-storage.ts`, `api-client.ts`):** When unchecked (`remember_me=false`), tokens live cleanly in `sessionStorage` instead of persistent `localStorage` (`e2e/auth.spec.ts` verified). Single shared `refreshPromise` prevents parallel 401 refresh storms.

### 2.3 Hardened Social OAuth (`AuthService.social_login`, `services.py:2246-2395`)
- Toggled dynamically via `GlobalAuthSetting.is_google_login_enabled()` and `is_facebook_login_enabled()`.
- In non-debug/production runs (`_strict_oauth_config`), missing `GOOGLE_OAUTH_CLIENT_ID` or `FACEBOOK_APP_ID`/`FACEBOOK_APP_SECRET` raises `503 SOCIAL_CONFIG_ERROR`.
- **Google:** Verifies `id_token` via `oauth2.googleapis.com/tokeninfo` and checks `aud == expected_aud`; fallback `access_token` checks `tokeninfo?access_token` (`aud`/`azp == expected_aud`) and enforces `email_verified in {'true', '1'}` cleanly before fetching profile info.
- **Facebook:** Verifies token app ownership via `https://graph.facebook.com/debug_token` (`is_valid` and `app_id == fb_app_id`) when credentials are present.

---

## 3. Smart Device Concurrency Lock (`DeviceService`)

- **Configurable Device Ceiling:** `GlobalAuthSetting.get_device_reset_policy()` governs `max_devices_per_user` (default `2`, clamped `1..5`), `monthly_swap_limit` (default `2`, clamped `1..20`), `monthly_abuse_threshold` (`3`), `allow_staff_reset` (`True`), `require_otp_verification` (`False`), and `require_reason_min_length` (`5`).
- **Fingerprint Resolution (`shared.py:53-65`):** Uses explicit client `X-Device-Fingerprint` (rejecting legacy constant sentinel `fp_default_fallback_hash`) and falls back server-side to `srv:<sha256(ip|ua|lang)[:32]>`.
- **Atomic Registration & Conflict (`409`):** `acquire_redis_lock` serializes concurrent device logins per user; exceeding `max_devices` returns `409` + active device list + `5m` single-use `pending_login_token` (`consumed_pending:{jti}`).
- **Monthly Swap Quota (`DeviceService.swap_device`, `services.py:1041-1120`):** Locks user row (`select_for_update`), enforces `monthly_swaps_used >= swaps_max` (`403 DEVICE_SWAP_MONTHLY_LIMIT`) for non-exempt accounts, evicts target device slot, revokes its sessions, bumps `token_version`, and issues fresh JWTs.
- **Support 1-Click Reset (`admin_resets.py`):** Deactivates devices, revokes all sessions, bumps `token_version`, and appends an immutable `SupportDeviceResetAudit` record capturing `user`, `agent`, `reason`, `ip_address`, `user_agent`, and optional `otp_verified_at`.

---

## 4. Roles, Capabilities Matrix & Admin Governance (`users_auth/routers/shared.py`)

### 4.1 System Roles & Synced Django Flags
- Core roles in `_CORE_PROTECTED_ROLES`: `SUPER_ADMIN`, `SUPERADMIN`, `ADMIN`, `SUPPORT`, `SUPPORT_AGENT`, `CUSTOMER` (+ `STAFF` defaults).
- `_sync_user_flags_from_roles` keeps `User.is_staff` and `User.is_superuser` consistent on every `UserRole` assignment/revocation inside transactions.
- Privilege escalation guards (`_ensure_role_mutation_authorized`, `_can_revoke_user_role`): non-superusers cannot assign/modify/revoke `SUPER_ADMIN`/`SUPERADMIN` users/roles; users cannot self-revoke their own admin role; system blocks revoking the last remaining Super Admin.

### 4.2 Authoritative 17-Capability Catalog (`_CAPABILITY_CATALOG`, `shared.py:808-863`)

| Category | Capability IDs | Assigned Default Roles |
| :--- | :--- | :--- |
| **Users & Roles** | `users.view_profiles`, `users.manage_all`, `roles.assign_and_manage` | `SUPER_ADMIN` (all 3), `ADMIN` (`view_profiles`, `manage_all`), `SUPPORT`/`STAFF` (`view_profiles`) |
| **DRM Security** | `security.request_device_unlock`, `security.reset_device_lock`, `security.manage_otp_sessions` | `SUPER_ADMIN`/`ADMIN` (`reset_device_lock`, `manage_otp_sessions`); `SUPPORT` (`request_device_unlock`, `reset_device_lock`); `STAFF` (`request_device_unlock`) |
| **E-Books** | `ebooks.view_and_edit`, `ebooks.upload_and_delete` | `SUPER_ADMIN` (both), `ADMIN` (`view_and_edit`) |
| **Commerce & Finance** | `orders.view_order_details`, `orders.manage_all`, `finance.view_and_refund` | `SUPER_ADMIN` (`manage_all`, `view_and_refund`), `ADMIN` (`manage_all`), `SUPPORT`/`STAFF` (`view_order_details`) |
| **Platform** | `reports.view_analytics`, `settings.system_configuration` | `SUPER_ADMIN` (both), `ADMIN`/`STAFF` (`reports.view_analytics`) |
| **Customer Portal** | `store.browse_catalog`, `orders.create_checkout`, `reader.access_entitled_books`, `profile.manage_own_devices` | `CUSTOMER` (all 4) |

*(Note: Dynamic role capability overrides persist in `GlobalAuthSetting(key="role_capabilities")` via `/api/v1/admin/roles/*`.)*

---

## 5. Remaining Verified Security Gaps vs. Resolved Historical Findings

Compared against the `2026-12-07` `AUTHENTICATION_SYSTEM_AUDIT_REPORT.md`:
- **Resolved in Current Code:** JWT token type enforcement (`expected_type="access"`), non-Bearer CSRF verification (`_enforce_csrf_if_mutating`), OTP-gated registration (`reg_pending:*`), refresh token rotation with reuse detection, OAuth audience + `email_verified` verification, composite `OTPVerification` indexes, `86400s` `user_ver` cache TTL, and `reader-auth.ts` removal of URL admin-preview impersonation.
- **Unresolved / Requires Future Hardening (No Code Modified Here):**
  1. `config/settings/base.py:12` retains a hardcoded fallback `SECRET_KEY` (already blocked at startup in `config/settings/prod.py:15` when running `--settings=config.settings.prod`, so ensure `prod` settings are strictly active in deployed containers).
  2. Coarse `is_staff`-only endpoints (`check_admin_permission` / `check_admin_analytics_access`) remain accessible to any staff member without capability-level restriction (tracked in [`API_AUTHORIZATION_MATRIX.md`](./API_AUTHORIZATION_MATRIX.md)).
  3. Edge route protection (`apps/web/src/middleware.ts`) checks presence cookie `porasuna_logged_in === "1"` rather than verifying JWT claims at the Next.js edge (mitigated because actual data & mutations are guarded server-side on Django API).
