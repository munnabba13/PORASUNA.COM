> [!NOTE]
> **HISTORICAL POINT-IN-TIME AUDIT (`2026-12-07`):** Preserved in full. Several findings reported here (notably `AUTH-CRIT-01` token type confusion in `get_auth_user()`, cookie CSRF enforcement, `fp_default_fallback_hash` collision, `OTPVerification` indexes, `86400s` `user_ver` cache TTL, `<7.0.0` Django requirement, and ARQ `_build_redis_settings()`) have since been modified in current code. See live state in [`AUTHENTICATION_AND_AUTHORIZATION.md`](./reconstruction/AUTHENTICATION_AND_AUTHORIZATION.md).

# Authentication & Identity System — Deep Technical Audit Report

**Project:** PORASUNA.com (`porasuna.com`)  
**Audit Date:** 2026-12-07  
**Scope:** Full-Stack Authentication Ecosystem (Next.js 15 Frontend, Django Ninja Backend, PostgreSQL/SQLite Schema, Cache/Session Layer, OTP/Email/SMS Delivery, OAuth Social Login, Password Recovery, Device Lock, RBAC, and Reverse-Proxy/Deployment Config)  
**Audit Mode:** Read-Only Forensic & Dynamic Verification (Zero source code or production data modified)

---

## 1. Executive Summary

The PORASUNA authentication system implements a rich feature set—password and OTP login, email+phone registration, Email/SMS OTP channel routing with controlled fallback, Google/Facebook OAuth, a Smart 2-Device Lock with slot swapping, email-based password recovery, and an extensive admin security console (`/dashboard/users/*`).

However, deep inspection and isolated runtime verification uncovered **critical (P0) security vulnerabilities and high-severity (P1) functional/architectural defects** that compromise core security invariants:

1. **JWT Token Type Confusion (P0):** `get_auth_user()` calls `verify_token(token)` without specifying `expected_type="access"`. Consequently, 30-day `refresh` tokens, 5-minute `pending_login` tokens, and 10-minute `pw_reset` tokens are all accepted as Bearer access tokens—allowing immediate **bypass of the Smart 2-Device Lock** (`pending_login_token` -> `/auth/me` returns `200 OK`) and **bypass of `user_ver` / `device_id` revocation checks**.
2. **OTP Login Replay & Cross-Purpose Acceptance (P0):** `AuthService.login()` accepts `otp_code: "verified"` for a previously consumed `LOGIN` OTP using only a 300s cache lock (breakable if OTP TTL > 300s or cache restarts) and falls back to `OTPService.verify_otp()` **without `purpose="LOGIN"`**, allowing `REGISTRATION` OTPs to authenticate `LOGIN` for email-only users (`200 OK` verified).
3. **Registration Pre-Verification Account Creation & Verification Bypass (P0):** `AuthService.register()` creates an active `User` (`is_active=True`, `email_verified=False`, `phone_verified=False`), registers a device/session, and issues live JWTs **before** OTP verification—and if OTP email dispatch fails outside the `transaction.atomic()` block, it returns HTTP `400` while leaving the user committed in the database. Furthermore, `/auth/otp/verify` **never flips `email_verified` or `phone_verified` to `True`**.
4. **Zero Backend Password & Email Validation on Registration (P0):** `/auth/register` accepts passwords like `"123"` and malformed emails like `"notanemail"` (`200 OK` verified), creating accounts that cannot even log in via `/auth/login` (which checks `"@" in identifier`).
5. **Social OAuth Token Audience Bypass (P0):** Facebook login never calls `/debug_token` to verify `app_id`, and Google's `userinfo` fallback path (used by `SocialAuthButtons.tsx` via `initTokenClient`) never checks `aud` (`GOOGLE_OAUTH_CLIENT_ID`). Any valid token from *any* third-party Google/Facebook app with the victim's email can take over an existing account.
6. **Short-Lived Global Revocation Cache (`user_ver`) & CSRF-Exempt Session Auth (P0/P1):** `user_ver:{user_id}` is cached with Django's implicit 300-second default TTL (shorter than the 15-minute access token TTL), silently un-revoking logged-out/reset tokens after 5 minutes. Meanwhile, Django Ninja marks all `/api/v1/*` endpoints `csrf_exempt=True` while `get_auth_user()` accepts `sessionid` cookies.
7. **Cosmetic Brute-Force / Turnstile Protection & Missing Policy Enforcement (P1):** Login Turnstile UI is a static React mock, `auth_challenge` rate limit (5/min) is unused, `X-Forwarded-For` is blindly trusted, `max_devices_per_user` is hardcoded to `2`, monthly swap limits are unimplemented, and omitted device fingerprints collide on a constant `'fp_default_fallback_hash'`.

**Overall Risk Rating:** **HIGH / CRITICAL** — Immediate remediation of P0 items is strongly recommended before production traffic scaling.

---

## 2. Existing Architecture

### 2.1 Technology Stack & Structure

| Layer | Technology | Key Files |
|---|---|---|
| **Frontend** | Next.js `^15.1.0` (App Router, React 19, TypeScript `^5.7.2`, Tailwind CSS) | `apps/web/src/components/auth/*`, `apps/web/src/app/(login\|register\|forgot-password\|verify-reset-otp\|reset-password\|devices)/page.tsx`, `apps/web/src/lib/api-client.ts`, `apps/web/src/lib/fingerprint.ts`, `apps/web/src/lib/redirect-utils.ts`, `apps/web/src/app/dashboard/layout.tsx` |
| **Backend API** | Django (runtime `6.1.3`; `requirements.txt` specifies `>=5.1.0,<5.2.0`) + Django Ninja (`1.8.0`), Uvicorn ASGI | `apps/api/config/api.py`, `apps/api/config/settings/{base,dev,prod}.py`, `apps/api/apps/users_auth/{models,services,api,email,sms,admin,tests}.py`, `apps/api/apps/core_platform/{middleware,tokens,rate_limit,exceptions,envelopes,models}.py` |
| **Database** | PostgreSQL 16 (via PgBouncer transaction pooling `CONN_MAX_AGE=0` in prod); SQLite fallback in dev/tests | `apps/api/apps/users_auth/models.py`, `apps/api/apps/users_auth/migrations/0001..0004` |
| **Cache & Queues** | Redis 7 (`LocMemCache` fallback in dev); ARQ background workers (`workers/high_priority.py` defined, currently unused by auth) | `apps/api/config/settings/base.py`, `apps/api/apps/core_platform/rate_limit.py` |
| **Reverse Proxy** | Caddy 2.8 (`deploy/caddy/Caddyfile`) routing `/api/*`, `/admin*`, `/static/*`, `/media/*` to `api:8000` and SSR to `frontend:3000` | `deploy/caddy/Caddyfile`, `deploy/docker-compose.prod.yml` |

### 2.2 Database Schema (Domain 1: `users_auth`)

- **`users` (`User`):** UUID PK, `legacy_id` (unique nullable), `email` (unique nullable), `phone` (unique nullable `max_length=20`), `password_hash`, `first_name`, `last_name`, `avatar_url`, `is_active`, `is_staff`, `is_superuser`, `email_verified`, `phone_verified`, `last_login_at`, `created_at`, `updated_at`. Indexes on `email`, `phone`, `-created_at`.
- **`roles` (`Role`) & `user_roles` (`UserRole`):** String PK (`CUSTOMER`, `ADMIN`, `SUPER_ADMIN`, `SUPPORT`, custom roles); M2M via `UserRole` (`unique_together=('user', 'role')`). Plus Django `auth.Group` & `auth.Permission`.
- **`user_devices` (`UserDevice`):** UUID PK, `user` FK, `device_fingerprint` (`max_length=64`), `device_name`, `device_type` (`WEB`/`ANDROID`/`IOS`), `user_agent`, `ip_address`, `slot_number` (`default=1`), `is_active`, `registered_at`, `last_active_at`. `unique_together=[('user', 'device_fingerprint')]` (note: migration `0003` removed `('user', 'slot_number')` uniqueness). Index on `(user, is_active)`.
- **`user_sessions` (`UserSession`):** UUID PK, `user` FK, `device` FK (nullable), `refresh_token_hash` (unique SHA-256), `ip_address`, `expires_at`, `is_revoked`, `created_at`.
- **`otp_verifications` (`OTPVerification`):** UUID PK, `phone`, `email`, `channel` (`EMAIL`/`SMS`/`BOTH`), `raw_code` (nullable plain text), `otp_code_hash` (SHA-256), `otp_purpose` (`LOGIN`/`REGISTRATION`/`PASSWORD_RESET`/`DEVICE_SWAP`), `attempts_count`, `expires_at`, `is_consumed`, `ip_address`, `created_at`. **No secondary indexes.**
- **`auth_system_settings` (`GlobalAuthSetting`):** Key-value JSON store controlling `otp_enabled`, `email_otp_enabled`, `mobile_otp_enabled`, `otp_test_mode_enabled`, `google_login_enabled`, `facebook_login_enabled`, `otp_smtp_config`, `otp_policy`, and `device_reset_policy`.
- **`staff_profiles` (`StaffProfile`) & `support_device_reset_audits` (`SupportDeviceResetAudit`):** Staff metadata and immutable support reset logs.

### 2.3 End-to-End Authentication Flows

1. **Password Login:** `LoginForm` generates a client SHA-256 device fingerprint (cached in `localStorage.porasuna_device_fp`) -> `POST /api/v1/auth/login` -> `AuthService.login()` verifies Argon2id/PBKDF2 hash -> `DeviceService.register_or_verify_device()` checks active devices (returns `409 DEVICE_LIMIT_EXCEEDED` with `pending_login_token` if ≥ 2 and non-admin) -> creates `UserSession`, signs 15-minute HS256 `access_token` + 30-day `refresh_token` -> frontend stores tokens & `user_info` in `localStorage`.
2. **OTP Login:** `LoginForm` calls `POST /api/v1/auth/otp/request` -> opens `OTPModal` -> user submits 6-digit code to `POST /api/v1/auth/otp/verify` (marks `is_consumed=True`) -> `LoginForm.handleOtpSuccess()` calls `POST /api/v1/auth/login` with `auth_type="OTP"`, `otp_challenge_id`, and `otp_code: "verified"`.
3. **Registration:** `RegisterForm` submits `POST /api/v1/auth/register` -> `AuthService.register()` creates `User`, `UserRole`, `UserDevice`, `UserSession`, generates tokens, then sends `REGISTRATION` Email OTP -> frontend opens `OTPModal`, and on verify commits the already-issued tokens to `localStorage`.
4. **Password Reset:** `/forgot-password` -> `POST /api/v1/auth/forgot-password` -> `/verify-reset-otp` -> `POST /api/v1/auth/verify-reset-otp` (returns single-use `pw_reset` JWT) -> `/reset-password` -> `POST /api/v1/auth/reset-password` (updates password, revokes all `UserSession`s, bumps `user_ver`).

---

## 3. Critical Bugs & Vulnerabilities (Summary)

All confirmed P0 issues (detailed in Roadmap Section 12 with exact code references and fixes):

- **AUTH-CRIT-01 (P0):** Token type confusion in `get_auth_user()` (`apps/users_auth/api.py:84`) — accepts `refresh`, `pending_login`, and `pw_reset` tokens as Bearer access tokens, bypassing 2-Device Lock and `user_ver`/`device_id` checks.
- **AUTH-CRIT-02 (P0):** Registration partial commit on OTP delivery failure + pre-verification active account & session creation + `email_verified`/`phone_verified` never updated (`apps/users_auth/services.py:1022-1129`).
- **AUTH-CRIT-03 (P0):** OTP login replay window (`consumed_login_otp` 300s TTL vs up to 900s OTP TTL) and cross-purpose OTP acceptance when `purpose="LOGIN"` is omitted in `AuthService.login()` (`apps/users_auth/services.py:1170-1191`).
- **AUTH-CRIT-04 (P0):** Complete absence of backend password strength and email format validation during registration (`RegisterSchema` / `AuthService.register()`), allowing `"123"` passwords and `"notanemail"` identifiers (`200 OK` verified).
- **AUTH-CRIT-05 (P0):** OAuth audience verification bypass in Google `userinfo` fallback and Facebook `/me` verification (`AuthService.social_login()`, `apps/users_auth/services.py:1418-1450`), plus unverified account auto-linking.
- **AUTH-CRIT-06 (P0):** Hardcoded fallback `SECRET_KEY` values in `config/settings/base.py:12` and `core_platform/tokens.py:24` without production startup assertion.
- **AUTH-CRIT-07 (P0):** Client-side DRM admin-bypass via URL query params (`?preview=admin`, `?role=admin` in `apps/web/src/lib/reader-auth.ts:16-28`) and CSRF-exempt Ninja endpoints accepting Django `sessionid` cookies (`api.py:116`, `csrf_exempt: True`).

---

## 4. Login System Findings

### 4.1 Functional & Behavioral Findings

| Area | Finding | Status / Evidence |
|---|---|---|
| **Email & Mobile Login** | Email normalized via `.lower().strip()`; BD phone normalized via `normalize_phone()` (`01...`, `8801...`, `+8801...` -> `+8801XXXXXXXXX`). Username login is not supported (by design). | Working, except non-`@` malformed emails registered via API cannot log in (`services.py:1149`). |
| **OTP Login Direct API Bug** | If a user has both `email` and `phone` and calls `POST /auth/login` with `auth_type="OTP"` + `otp_code` (without calling `/auth/otp/verify` first), `AuthService.login` passes both `phone` and `email` to `OTPService.verify_otp()`, which **only checks `phone`** (`if phone: ... elif email:`), causing valid Email OTPs to fail with `428 CHALLENGE_EXPIRED`. | Confirmed in `services.py:526-532, 1186-1191`. |
| **Inactive / Suspended Accounts** | `AuthService.login()` checks `if not user.is_active:` and returns `403 USER_SUSPENDED` *after* password/OTP verification. However, `AuthService.register()` does not check inactive accounts before returning `400 IDENTIFIER_ALREADY_EXISTS`. | Confirmed (`services.py:1195`). |
| **Missing `is_staff`/`is_superuser` on Login Response** | `AuthService.login()` (`services.py:1255-1262`) omits `is_staff` and `is_superuser` from `data.user` (unlike `social_login()`). `LoginForm.tsx:166` checks `userObj?.is_staff \|\| userObj?.is_superuser \|\| roles.includes("ADMIN")`. Staff users with role `SUPER_ADMIN` or `SUPPORT` (not literally `"ADMIN"`) are wrongly redirected to `/library` instead of `/dashboard` immediately after login. | Confirmed in `services.py:1255` vs `login-form.tsx:165-171`. |
| **Default Fingerprint Collision** | `api.py:63` defaults `X-Device-Fingerprint` to `'fp_default_fallback_hash'`. Any login omitting both body `device_fingerprint` and header collides on this shared constant in Slot 1, bypassing the 2-device limit (`QA8` confirmed `dev_ids_equal=True`). | Confirmed (`api.py:63, 547`). |
| **Monthly Swap Limit & Dynamic Max Devices Broken** | `GlobalAuthSetting` exposes `max_devices_per_user` (1–5), and `/devices` & `DeviceSwapModal` reference a "2 swaps per calendar month" limit and `DEVICE_SWAP_MONTHLY_LIMIT`. However, `DeviceService.register_or_verify_device()` hardcodes `< 2` (`services.py:674`), and `DeviceService.swap_device()` never counts or enforces monthly swaps. | Confirmed (`services.py:674, 742-888`). |
| **Logout Behavior** | `AuthService.logout()` bumps `user_ver:{user.id}` globally (`services.py:1348`) even when `refresh_token_str` or `device_id` is passed for a single-device logout—unexpectedly invalidating access tokens on the user's *other* active device until they refresh. Additionally, `user_ver` cache has no explicit `timeout`, defaulting to 300s (5 minutes), so revoked 15-minute access tokens become valid again after 5 minutes if `revoked_sess:{sid}` is not also set (e.g., if logout was called without refresh token or user_id-only). | Confirmed (`services.py:1348`, `base.py:127`). |

### 4.2 Login UX & Frontend/Backend Mismatches

- **Remember Me Mismatch:** The "মনে রাখুন (Remember me)" checkbox (`login-form.tsx:24, 179-183`) only persists `porasuna_remember_id` (input prefill). Unchecking it still stores `access_token` and `refresh_token` in persistent `localStorage` for 30 days.
- **Fake Turnstile / Lockout Message:** `login-form.tsx:301-305, 394-399` uses volatile React `useState(0)` for `failedAttempts`. After 3 failures, it displays `"ক্লাউডফ্লেয়ার টার্নস্টাইল সুরক্ষা ভেরিফাইড"` ("Cloudflare Turnstile protection verified") and warns `"৫ বার ভুল হলে সাময়িক স্থগিত করা হবে"`, neither of which exists on frontend or backend.
- **Misleading `INVALID_CREDENTIALS` Error:** `exceptions.py:33` always says `"ভুল মোবাইল নম্বর বা পাসওয়ার্ড প্রদান করা হয়েছে"` even when the user entered an email address.
- **Double `/auth/refresh` on Failed Login:** `api-client.ts:176-185` intercepts every HTTP `401`—including failed `POST /auth/login` attempts—and triggers `refreshAccessToken()` before surfacing the login error, causing spurious `/auth/refresh` calls and clearing any existing `localStorage` session.
- **Duplicate `authchange` + `storage` Events:** `login-form.tsx:197-198` and `register-form.tsx:73-74` dispatch both `authchange` and `storage` events synchronously, causing `Header.tsx` and `DashboardLayout` to invoke `GET /auth/me` twice per auth transition.
- **Disabled OTP State Persistence:** When `otp_enabled=false`, `LoginForm` hides the OTP tab (`login-form.tsx:265`). However, `PhoneRequiredModal` after Google login has no way to skip or cancel if a user doesn't have a BD phone number, trapping them in a blocking modal while tokens are held in component memory (Wait: `pendingAuthData` isn't in `localStorage` yet, so refreshing logs them out, yet the backend already created their `User`, `UserDevice`, and `UserSession`).

---

## 5. Registration System Findings

### 5.1 Workflow & Data Integrity Audit

1. **Premature Account Creation & Non-Atomic OTP Dispatch (P0):**
   In `AuthService.register()` (`services.py:1022-1105`), `User`, `UserRole`, `UserDevice`, and `UserSession` are committed *before* `OTPService.send_otp()` runs.
   - **Verified Bug (`QA1`):** When SMTP is unconfigured or fails (`otp_test_mode_enabled=False`), `POST /api/v1/auth/register` returns HTTP `400 EMAIL_DELIVERY_FAILED`, **yet the `User` row remains committed in the DB**. Any subsequent retry by the user fails with `400 IDENTIFIER_ALREADY_EXISTS`.
   - Even when OTP delivery succeeds, `access_token` and `refresh_token` are immediately returned and `is_active=True` is set. Closing `OTPModal` or skipping verification leaves a fully usable account.
2. **`email_verified` & `phone_verified` Never Updated (P0):**
   `OTPService.verify_otp()` (`services.py:577-587`) marks `OTPVerification.is_consumed=True` and returns metadata, without touching `User.email_verified` or `User.phone_verified`. Verified empirically in `QA2` (`email_verified_after: False`).
3. **Missing Backend Validation (P0):**
   - `RegisterSchema` (`api.py:171-183`) lacks email format validation (allows `"notanemail"` -> `QA5: 200 OK`) and password strength validation (allows `"123"` -> `QA1b: 200 OK`).
   - `RegisterForm.tsx:141-142` sends `curriculum_type` and `grade_level`, which `RegisterSchema` silently drops.
   - `RegisterForm.tsx` accepts `fullName` of whitespace (e.g., `"   "` passes `required` & `!fullName`, trimmed to `""` and saved as `"User"` on backend).
4. **Concurrent Registration Race Condition (P1):**
   `AuthService.register()` checks `.exists()` outside `transaction.atomic()` (`services.py:1004, 1014`) and does not catch `IntegrityError`. Two concurrent requests with the same email or phone will race past `.exists()` and cause an unhandled `500 INTERNAL_SERVER_ERROR` on the DB unique constraint.
5. **No Rate Limiting / CAPTCHA on Registration (P1):**
   `/api/v1/auth/register` only inherits the global `public` rate limit (60 req/min per IP), allowing automated bulk registration and duplicate-account probing.

### 5.2 Evaluation of Critical Registration UX Requirement

> *Requirement: If a user attempts to register with an email or mobile number that already belongs to an existing account, the system must clearly inform the user that an account already exists and guide them to the login page, without creating duplicate accounts or exposing sensitive information about existing users.*

- **Current Implementation:**
  - **Backend (`services.py:1004-1020`):** Checks `User.objects.filter(email=norm_email).exists()` and `User.objects.filter(phone=norm_phone).exists()`, returning `400 IDENTIFIER_ALREADY_EXISTS` with `details: {"field": "email" | "phone"}` and no PII beyond echoing which submitted field conflicted.
  - **Frontend (`register-form.tsx:162-185, 216-230`):** Detects `IDENTIFIER_ALREADY_EXISTS`, displays a friendly amber prompt (`existingAccountPrompt`), and renders a prominent CTA button linking to `/login?identifier=<submitted_value>&redirect=...` (via `buildAuthRouteWithParams`), preserving redirect/coupon params and prefilling the identifier on the login page.
- **Strengths:** The UX flow is clean, preserves checkout/redirect context, avoids duplicate accounts (under non-concurrent requests), and avoids leaking user names, IDs, or masked contact info.
- **Gaps & Recommendations:**
  1. Wrap user creation in `try ... except IntegrityError` inside `transaction.atomic()` so concurrent requests return the same `400 IDENTIFIER_ALREADY_EXISTS` instead of `500`.
  2. Enforce strict per-IP registration throttling (e.g., 5–10/hour) and Turnstile CAPTCHA to mitigate automated account enumeration via the duplicate-detection response.
  3. Handle **abandoned unverified accounts**: either use a pending-registration cache/table before creating `User` (recommended), or allow re-registration / OTP re-verification for unverified accounts (`email_verified=False` and `phone_verified=False` with no orders) after a short TTL so typos/abandoned attempts don't permanently squat on someone's email/phone.

---

## 6. OTP System Findings

### 6.1 Delivery Scenario Verification

| Scenario | Backend Behavior (`OTPService.send_otp`) | Frontend Behavior (`LoginForm`, `RegisterForm`, `OTPModal`) | Findings / Gaps |
|---|---|---|---|
| **1. Both Email & Mobile OTP Enabled** | Phone request -> `channel="SMS"`, `delivery_channel="sms"`, dispatches via `send_otp_sms()`. Email request -> `channel="EMAIL"`, `delivery_channel="email"`, dispatches via `send_otp_email()`. Both passed -> defaults to `EMAIL` unless `force_channel="SMS"\|"BOTH"`. | `OTPModal` reads `delivery_channel`, `masked_destination`, `message`, and displays `"আপনার মোবাইল নম্বরে..."` or `"আপনার ইমেইলে..."`. | **Gap 1:** `RegisterForm` passes both `email` and `phone` to `OTPModal`; on resend (`OTPModal.tsx:131`), it omits `force_channel="EMAIL"`, unlike `AuthService.register()`. **Gap 2:** In `sms.py:63-65, 116-118`, missing SSL Wireless/Greenweb credentials silently fall back to `ConsoleSMSProvider` returning `success=True` (`SENT_SIMULATED`), causing a **false success** in production! |
| **2. Mobile OTP Disabled, Email OTP Enabled** | Email input -> sends via `EMAIL`. Phone input -> looks up `User` by `phone`; if user has `email`, sends to `user.email` with `fallback_used=True`, `delivery_channel="email"`, masked email (`s*****t@gmail.com`), and Bengali fallback message. If user/email missing -> `400 MOBILE_OTP_DISABLED`. | `OTPModal` correctly displays fallback banner (`activeFallback && activeChannel === "email"`) and masked email without exposing raw email or phone. | **Security/Privacy Concern:** Fallback sends OTP to `user.email` even when `user.email_verified` is `False`! Also leaks whether a phone number is registered and has a linked email (`400` vs `200` with masked email). |
| **3. Both OTP Options Disabled (or Master `otp_enabled=False`)** | `OTPService.send_otp()` raises `400 OTP_SYSTEM_DISABLED` or `400 OTP_CHANNELS_DISABLED` unless `bypass_rate_limit=True`. | `LoginForm` queries `/auth/otp/status` on mount, hides OTP tab, and shows a notice. | **Gap:** `AuthService.register()` checks `otp_policy.get("otp_enabled", True)` (`services.py:1082`)—if `otp_enabled=True` but *both* `email_otp_enabled=False` and `mobile_otp_enabled=False`, `AuthService.register()` catches/re-raises `PorasunaException("OTP_CHANNELS_DISABLED")` **after** committing the user (`services.py:1101-1102`), breaking registration! Also `PasswordResetService` completely ignores `otp_enabled` and `email_otp_enabled` toggles. |

### 6.2 OTP Security & State Management Findings

- **Non-Cryptographic RNG (P1):** `OTPService.send_otp()` uses `random.randint(100000, 999999)` (`services.py:307`) instead of `secrets.randbelow(900000) + 100000`.
- **Plain-Text OTP Persistence & Email Subject Exposure (P0/P1):** `OTPVerification.raw_code` stores plain-text OTPs in the database (`services.py:317`) and exposes them in `/admin/otp/logs` and `/admin/users/{id}/details` to any `is_staff` user. `email.py:252` puts `[{code}]` directly in the email subject line for `LOGIN`/`REGISTRATION`/`DEVICE_SWAP`.
- **No Backend Resend Cooldown & Non-Atomic Rate Limiting (P1):** `OTPService.send_otp()` has no 60s resend cooldown (`QA10` confirmed immediate back-to-back `200 OK` resends) and uses non-atomic `cache.get` + `cache.set` (resetting the 15-minute window on every request, raceable under concurrency).
- **Previous OTPs Not Invalidated on Resend (P1):** Unlike `PasswordResetService`, `OTPService.send_otp()` leaves prior pending OTPs active when issuing a new one, allowing multiple valid codes simultaneously.
- **Race Condition in `OTPService.verify_otp()` (P1):** Lacks `transaction.atomic()` + `select_for_update()`, allowing concurrent brute-force requests to exceed `max_attempts`.
- **Template Expiry Mismatch (P1):** `email.py:82, 167, 253` and `sms.py:179` hardcode **1 minute** (`১ মিনিট`), whereas `GlobalAuthSetting.get_otp_policy()` defaults to **180 seconds (3 minutes)** and allows up to 15 minutes.
- **Cached OTP Unused (`otp_val:{challenge_id}`):** `send_otp` writes `otp_val:{challenge_id}` to cache (`services.py:329`), but `verify_otp` never reads it—pure dead cache write.
- **Admin Can Un-consume / Reset Attempts on Any OTP (`api.py:2330-2375`):** Any `is_staff` user can reset `attempts_count=0`, un-consume an OTP, extend expiry by 24 hours, and read `raw_code` via `OtpDetailDrawer.tsx`.

---

## 7. Forgot Password Findings

Implemented in `PasswordResetService` (`services.py:1538-1859`) and `/forgot-password`, `/verify-reset-otp`, `/reset-password`:

- **Strengths Observed:** Uses `secrets.randbelow(900000) + 100000`, stores `raw_code=None` (SHA-256 hash only), enforces 5-minute TTL, invalidates prior unconsumed reset OTPs, enforces `select_for_update()` + 5-attempt lockout, uses single-use `pw_reset` JWT (`consumed_pw_reset:{jti}`), revokes all `UserSession`s, enforces strong password policy (8+ chars, upper, lower, digit, symbol), and hides OTP from the `PASSWORD_RESET` email subject.
- **Weaknesses Identified:**
  1. **Account Enumeration Oracles (P1):**
     - `QA7` confirmed `/auth/forgot-password` returns `400 EMAIL_DELIVERY_FAILED` for existing accounts vs `200 OK` for non-existent accounts whenever SMTP is unconfigured or fails (`services.py:1672-1680`).
     - `/auth/verify-reset-otp` returns `428 CHALLENGE_EXPIRED` when no active OTP exists (ghost account) vs `400 INVALID_OTP_CODE` when a real OTP exists (`services.py:1727-1761`).
  2. **Cooldown Bypass via `/forgot-password` (P1):** `/resend-reset-otp` enforces the 60s cooldown (`enforce_cooldown=True`), but `/forgot-password` passes `enforce_cooldown=False` (`services.py:1692`), allowing an attacker to bypass the 60s cooldown simply by hitting `/forgot-password` instead of `/resend-reset-otp`.
  3. **No Mobile/SMS Password Recovery (P2):** `ForgotPasswordSchema` only accepts `email: str`; phone-only accounts (allowed by `User` model & `AuthService.register`) have no recovery path.
  4. **No Password Change Confirmation Notification (P2):** `reset_password()` does not send an email alerting the user that their password was changed.
  5. **Password Reset Ignores `user_ver` Cache TTL & Same-Password Reuse (P1/P2):** `user_ver` expires after 300s (see Section 8), and `reset_password()` does not block reusing the old password or run Django's `CommonPasswordValidator` / `UserAttributeSimilarityValidator`.
  6. **Client Reset Token Stored in `sessionStorage` + URL Email Exposure (P2):** `/verify-reset-otp?email=...` leaks the email in browser history/referer headers.

---

## 8. Security Audit (OWASP Alignment)

| OWASP Category / Control | Assessment & Findings | Severity |
|---|---|---|
| **Broken Authentication (JWT / Token Handling)** | `get_auth_user()` omits `expected_type="access"`, allowing `refresh` (30d), `pending_login` (5m), and `pw_reset` (10m) tokens as Bearer tokens (`QA3: 200`, `QA11: 200`). Default fallback `SECRET_KEY` in `base.py:12` & `tokens.py:24` is not blocked in `prod.py`. `user_ver` cache has no `timeout=` (defaults to 300s < 900s access token TTL). Refresh tokens do not rotate (`services.py:1266`). | **P0 / P1** |
| **CSRF & Session Auth** | Django Ninja sets `csrf_exempt=True` on all `/api/v1/*` routes (verified via Python inspection), while `get_auth_user()` falls back to cookie-based Django `sessionid` (`api.py:116`). `CSRF_TRUSTED_ORIGINS` is not configured in `base.py`/`prod.py` for HTTPS admin behind Caddy. | **P0 / P1** |
| **CORS & Cookie Security** | `SimpleCorsMiddleware` (`middleware.py:21, 38`) reflects *any* `Origin` with `Access-Control-Allow-Credentials: true` whenever `settings.DEBUG=True`. `UTMAttributionMiddleware` sets `porasuna_utm` without `secure=not DEBUG`. JWTs are stored in `localStorage` instead of `HttpOnly; Secure; SameSite` cookies. | **P1 / P2** |
| **Brute Force & Rate Limiting** | No per-account login lockout or progressive backoff; Turnstile UI in `login-form.tsx` is a static mock; `RateLimiterMiddleware` (`public` 60/min) and `get_client_ip()` blindly trust `X-Forwarded-For` header (trivially spoofable). `OTPService.send_otp` uses non-atomic cache rate limiting with no resend cooldown. | **P1** |
| **OAuth 2.0 / Social Login** | Google `userinfo` fallback lacks `aud` validation; Facebook `/me` lacks `/debug_token` app verification; unverified local accounts are auto-linked by email. | **P0** |
| **Authorization & Client Trust** | `reader-auth.ts:16-28` disables DRM protections via `?preview=admin` or `?role=admin` URL query params. Next.js has no `middleware.ts`; `/dashboard` relies on client-side `useEffect` checks. Admin `is_staff` users can view/copy/modify plain-text OTPs (`raw_code`) and extend/unconsume OTPs. | **P0 / P2** |
| **Password Security** | `Argon2PasswordHasher` is primary (strong), **but** registration & admin user creation skip all password validation (`"123"` accepted). | **P0** |
| **XSS / SQLi / Open Redirect** | Django ORM parameterized queries prevent SQLi across inspected auth code. `getSafeRedirectPath()` (`redirect-utils.ts:5-12`) properly blocks `//`, `/\`, and protocol schemes (safe against open redirect). No `dangerouslySetInnerHTML` in auth components. However, `localStorage` JWT storage amplifies impact of any XSS elsewhere in the SPA. | **Low / Info** |
| **Security Headers & Deployment** | `Caddyfile` sets HSTS, `nosniff`, `X-Frame-Options: SAMEORIGIN` (differs from `prod.py` `DENY`), `Referrer-Policy`, `Permissions-Policy`, but **no `Content-Security-Policy` (CSP)** is set in Caddy or Next.js. `prod.py` enables `SECURE_SSL_REDIRECT=True` without exempting internal HTTP healthchecks (`/api/v1/health`), risking 301 failures on Docker healthchecks (`docker-compose.prod.yml:87`). | **P2** |
| **Secrets & Env Hygiene** | `.env.example` documents `JWT_SECRET` (unused) and `SMS_API_TOKEN` (code expects `GREENWEB_SMS_TOKEN` / `SSL_SMS_API_TOKEN`). `docker-compose.prod.yml:151` contains a non-empty fallback DB password string. | **P2** |

---

## 9. Database & API Findings

### 9.1 Database Architecture Findings

- **Missing Indexes on High-Traffic Auth Tables:** `OTPVerification` (`models.py:293`) has zero secondary indexes despite frequent lookups by `(email, otp_purpose, is_consumed, -created_at)`, `(phone, ...)`, and `expires_at`. `UserSession` lacks indexes on `(user, is_revoked, expires_at)` and `(-created_at)`.
- **Case-Sensitive Unique Email in PostgreSQL:** `User.email` (`EmailField(unique=True)`) relies on application-level `.lower()` normalization rather than a DB `CITEXT` or functional `LOWER(email)` unique constraint.
- **Unvalidated `GenericIPAddressField` Risk:** `UserDevice`, `UserSession`, and `OTPVerification` store `get_client_ip(request)` directly into `GenericIPAddressField()`. Unlike `AuditLog` (which uses `_normalize_ip_address`), a malformed or `ip:port` string in `X-Forwarded-For` will raise an unhandled `ValidationError`/`DataError` (`500`) on PostgreSQL.
- **Inconsistent `UserDevice` Constraint:** Migration `0003` removed `unique_together=('user', 'slot_number')`, which allows concurrent/admin bugs to assign two active devices to the same `slot_number` (requiring the manual `/admin/devices/resolve-conflicts` endpoint).
- **No Automated Pruning:** Expired `OTPVerification` and `UserSession` records accumulate indefinitely unless an admin manually triggers `/cleanup`.

### 9.2 Authentication API Endpoint Inventory

All routes are mounted under `/api/v1` (`config/urls.py:25`) with JSON envelopes (`build_success_envelope` / `build_error_envelope`), except `409` device conflicts which return a custom `JsonResponse` (`api.py:565-573, 624-632`).

| Method & URL | Auth | Purpose & Key Params | Validation / Rate Limit | Security & Consistency Concerns |
|---|---|---|---|---|
| `POST /auth/register` | Public | Register user (`full_name`/`first_name`, `email`, `phone`, `password`, `device_fingerprint`) | `public` (60/m). Phone BD regex only. | **P0:** No email format or password validation; commits user before OTP send; ignores `curriculum_type`/`grade_level`. |
| `POST /auth/login` | Public | Password or OTP login (`identifier`, `password` / `auth_type`, `otp_challenge_id`, `otp_code`) | `public` (60/m). No per-account lockout. | **P0/P1:** `"verified"` OTP replay window; omits `purpose="LOGIN"` in fallback; omits `is_staff`/`is_superuser` in response; default FP collision. |
| `GET /auth/social/config` | Public | Returns Google/Facebook enabled flags & client/app IDs | `public` (60/m). | Safe (public IDs only), though falls back to `NEXT_PUBLIC_*` env vars on backend. |
| `POST /auth/social/login` | Public | Google/Facebook OAuth (`provider`, `token`, `device_fingerprint`) | `public` (60/m). | **P0:** Missing `aud`/app verification for Google access tokens & Facebook tokens; auto-links unverified accounts. |
| `POST /auth/device-challenge/swap` (alias `/auth/device/swap`) | `pending_login_token` | Replace active device (`pending_login_token`, `device_id_to_replace`/`target_device_id`) | `public` (60/m). | Monthly swap limit not enforced; `pending_login_token` works as Bearer elsewhere. |
| `POST /auth/otp/send` (alias `/auth/otp/request`) | Public | Request 6-digit OTP (`phone`, `email`, `purpose`) | `otp_rate:{id}` (default 3/15m, non-atomic). | **P1:** No backend resend cooldown; weak `random.randint`; enumeration via fallback errors; `raw_code` stored. |
| `GET /auth/otp/status` | Public | Public OTP master & channel toggles | `public` (60/m). | Exposes `otp_test_mode_enabled` boolean publicly. |
| `POST /auth/otp/verify` | Public | Verify OTP (`challenge_id`, `phone`, `email`, `otp_code`/`code`, `purpose`) | `max_attempts` (default 3). | **P0/P1:** Does not set `email_verified`/`phone_verified`; lacks `select_for_update()`; `if phone: ... elif email:` bug. |
| `POST /auth/forgot-password` | Public | Request password reset email OTP (`email`) | `pw_reset_ip` (10/15m), `pw_reset_rate` (5/15m). | **P1:** Enumeration oracle when SMTP fails (`400` vs `200`); bypasses 60s cooldown. |
| `POST /auth/verify-reset-otp` | Public | Verify reset OTP -> returns `pw_reset` JWT (`email`, `otp_code`) | 5 wrong attempts lockout + `select_for_update()`. | **P1:** `428` vs `400` oracle; `pw_reset` token accepted as Bearer on `/auth/me`. |
| `POST /auth/resend-reset-otp` | Public | Resend reset OTP with 60s cooldown (`email`) | 60s cooldown + IP/email limits. | Same SMTP failure oracle as `/forgot-password`. |
| `POST /auth/reset-password` | `reset_token` | Set new password (`reset_token`, `new_password`, `confirm_password`) | Strong password regex + single-use `jti`. | No confirmation email; `user_ver` cache expires in 300s. |
| `POST /auth/refresh` | `refresh_token` | Issue new access token (`refresh_token` in body or cookie) | `public` (60/m). | Does **not** rotate `refresh_token`; `refresh_token` accepted as Bearer. |
| `POST /auth/logout` | Optional Auth | Revoke session(s) & clear cookies (`refresh_token`, `device_id`) | `public` (60/m). | Bumps global `user_ver` (logs out other devices); `csrf_exempt=True` with session auth. |
| `GET /auth/me` | Auth | Current user profile & `reader_preferences` | `student` (120/m). | Accepts non-`access` JWTs (`refresh`, `pending_login`, `pw_reset`). |
| `POST /auth/me/phone` | Auth | Set/update user phone (`phone`) | `student` (120/m). BD regex. | Does not require OTP or set `phone_verified=True`. |
| `GET /auth/devices` & `DELETE /auth/devices/{id}` | Auth | List active devices / disconnect a device | `student` (120/m). | Disconnecting a device does not bump `user_ver` (unlike logout); relies on 24h `revoked_dev` cache. |
| `POST/GET/PATCH/DELETE /admin/...` | Staff (`is_staff`) | Users, Devices, Sessions, OTPs, Resets, Roles, Staff, Groups | `admin` rate tier **never applied** (`middleware.py` only uses `public`/`student`). | `csrf_exempt=True` with session auth; any `is_staff` user can view/edit OTPs & `raw_code`, create/delete users, and escalate non-superuser roles (except `SUPER_ADMIN`). |

---

## 10. Performance & Code Quality

- **Synchronous Email & SMS Dispatch (P2):** `OTPService.send_otp()` and `PasswordResetService._issue_reset_otp()` call SMTP (15s timeout) and SMS HTTP APIs (10s timeout) synchronously inside ASGI/WSGI request handlers, despite `workers/high_priority.py` (ARQ) and `TransactionalOutboxEvent` existing in the repo (note: `workers/high_priority.py:28` also has `redis_settings = None`).
- **Admin Users List Memory/Query Bloat (P2):** `admin_list_users_endpoint()` (`api.py:1150-1184`) prefetches full `orders`, `book_entitlements`, `devices`, and `sessions` querysets into Python memory just to count items per user instead of using SQL `Count()` subqueries/annotations.
- **Unbounded Aggregations in Admin OTP Logs (P2):** `admin_list_otp_logs_endpoint()` (`api.py:2051-2066`) executes 7 separate full-table `COUNT` / `GROUP BY` queries across `OTPVerification` on every page load/auto-refresh (every 15s when live monitor is toggled).
- **Frontend Auth Overhead & Duplication (P2):**
  - `Header.tsx` fetches `/auth/me` and `/cart` on every `pathname` change, and both `Header.tsx` and `DashboardLayout` duplicate identical `localStorage` + `/auth/me` polling logic.
  - `LoginForm.tsx` and `RegisterForm.tsx` duplicate `performPostAuthRedirect` / `finalizeSessionAndRedirect` and `409` device-swap handling.
  - `users_auth/api.py` is **7,077 lines** in a single monolithic file mixing customer auth, admin CRUD, RBAC, OTP, sessions, and CSV exports—hurting maintainability and testability.
- **SMS `csms_id` Collision Risk (P2):** `SSLWirelessSMSProvider.send_sms()` (`sms.py:75`) generates `"csms_id": f"porasuna_{int(os.times().system * 1000)}"`, using process CPU kernel time instead of a UUID or timestamp, which frequently evaluates to `0` or collides across workers.
- **Unused / Misaligned Config:** `config/settings/base.py` ignores `JWT_SECRET` from `.env.example`, and `DualAuthMiddleware` (`middleware.py:79`) reads cookie `porasuna_session` while `get_auth_user()` reads `access_token` (neither of which is set by login/register!).

---

## 11. Missing Features

### Essential Improvements
1. **Verified Registration State Machine:** Pending verification (or inactive/unverified gating) so unverified accounts cannot access protected resources or squat on identifiers, plus automatic setting of `email_verified=True` / `phone_verified=True` upon OTP verification.
2. **Real Brute-Force & Turnstile Enforcement:** Backend Cloudflare Turnstile verification + per-account failed-login tracking & exponential/timed throttling + `auth_challenge` rate limit tier.
3. **Authenticated Password Change Endpoint:** `POST /api/v1/auth/change-password` requiring current password and revoking other sessions.
4. **Refresh Token Rotation & Reuse Detection:** Rotating refresh tokens on `/auth/refresh` with token-family revocation on replay.
5. **Admin/Staff 2FA Enforcement:** Enforcing the already-written TOTP primitives (`tokens.py:81-123`, `exceptions.py:262` `MFA_REQUIRED`) for staff/superadmin accounts.
6. **Phone-Based Password Recovery:** Supporting SMS OTP recovery (with Email fallback when SMS is disabled) for phone-only users.

### Optional Enhancements
1. **User-Facing Active Sessions & Login Activity Page:** Allow users to view login timestamps/IPs and revoke individual sessions or "Log out of all other devices."
2. **Password Breach Check (HIBP k-anonymity) & Registration Strength Meter:** Match the live checklist from `/reset-password` inside `RegisterForm.tsx`.
3. **HttpOnly Cookie-Based Token Delivery (BFF / Cookie Mode):** Eliminate `localStorage` JWT exposure to XSS by issuing `HttpOnly; Secure; SameSite=Lax` cookies with CSRF double-submit protection.
4. **Email Notifications for Security Events:** Alert users on password reset/change, new device login, and admin device resets.

---

## 12. Prioritized Development Roadmap

### P0 — CRITICAL (Immediate Action Required)

| ID | Priority | Problem Description | Business Impact | Technical Impact | Recommended Solution | Affected Files / Modules | Complexity |
|---|---|---|---|---|---|---|---|
| **AUTH-CRIT-01** | **P0** | `get_auth_user()` calls `verify_token(token)` without `expected_type="access"`, accepting `refresh`, `pending_login`, and `pw_reset` tokens as Bearer tokens. | Complete bypass of the 2-Device DRM Lock; 30-day refresh tokens act as un-expiring access tokens bypassing `user_ver`/`device_id` checks. | Token type confusion across all `@router` endpoints using `get_auth_user()`. | Pass `expected_type="access"` in `get_auth_user()`. Remove `{ token: pendingToken }` from `DeviceSwapModal` (swap endpoint reads `pending_login_token` from body). | `apps/api/apps/users_auth/api.py`, `apps/web/src/components/auth/device-swap-modal.tsx` | **Low** |
| **AUTH-CRIT-02** | **P0** | `AuthService.register()` commits `User`, `UserDevice`, `UserSession` and returns live JWTs *before* OTP verification; OTP failure returns `400` while leaving user committed; `/auth/otp/verify` never sets `email_verified`/`phone_verified`. | Users bypass verification entirely; failed email delivery locks out legitimate users (`400 IDENTIFIER_ALREADY_EXISTS`); squatted unverified accounts block real owners. | Non-atomic registration transaction; broken verification flags (`email_verified` always `False`). | Gate registration behind OTP verification (store pending registration payload in cache/pending table until OTP verified, or create inactive/unverified user + atomic rollback on OTP send failure) and update `email_verified`/`phone_verified` inside `verify_otp`. | `apps/api/apps/users_auth/services.py`, `apps/web/src/components/auth/register-form.tsx`, `apps/web/src/components/auth/otp-modal.tsx` | **High** |
| **AUTH-CRIT-03** | **P0** | `AuthService.login()` accepts `otp_code="verified"` on already-consumed OTPs using a 300s cache key (shorter than up to 900s OTP TTL) and calls `OTPService.verify_otp()` without `purpose="LOGIN"`. | Replay of consumed login OTPs if TTL > 300s or cache resets; cross-purpose `REGISTRATION` OTPs allow login for email-only users. | Purpose-isolation failure and single-use bypass in OTP login flow. | Issue a dedicated single-use signed `otp_login_grant` token (tied to `challenge_id` & `user_id`, `typ="otp_login"`) upon `/auth/otp/verify` OR verify OTP inline inside `AuthService.login()` with `purpose="LOGIN"` and `Q(phone=...) \| Q(email=...)`. | `apps/api/apps/users_auth/services.py`, `apps/web/src/components/auth/login-form.tsx` | **Medium** |
| **AUTH-CRIT-04** | **P0** | Registration performs zero backend password strength or email format validation (`"123"` and `"notanemail"` return `200 OK`). | Accounts created with trivial passwords or un-loginable malformed emails; high support/compromise risk. | `RegisterSchema` / `AuthService.register()` bypasses Django `AUTH_PASSWORD_VALIDATORS` and email regex. | Validate email format (RFC regex / Django `validate_email`) and run unified strong password policy + Django `AUTH_PASSWORD_VALIDATORS` in `AuthService.register()` and admin user endpoints. | `apps/api/apps/users_auth/api.py`, `apps/api/apps/users_auth/services.py` | **Low** |
| **AUTH-CRIT-05** | **P0** | OAuth `social_login()` accepts Google `access_token` via `userinfo` without checking `aud`/`azp`, accepts Facebook tokens from any app without `/debug_token`, and auto-links unverified local accounts. | Cross-app OAuth token reuse enables full account takeover of any user by email. | Confused-deputy OAuth vulnerability (`CWE-287` / `CWE-346`). | For Google `access_token`, verify `tokeninfo?access_token=...` checks `aud == GOOGLE_OAUTH_CLIENT_ID` (or migrate frontend to Google ID Token / Auth Code flow). For Facebook, require `FACEBOOK_APP_SECRET` and verify via `/debug_token`. Require verified email match before auto-linking. | `apps/api/apps/users_auth/services.py`, `apps/api/config/settings/base.py`, `apps/web/src/components/auth/social-auth-buttons.tsx` | **Medium** |
| **AUTH-CRIT-06** | **P0** | Hardcoded default `SECRET_KEY` fallback in `base.py` & `tokens.py` with no production startup check. | If `SECRET_KEY` env var is missing, attackers can forge arbitrary JWTs and admin sessions. | Insecure cryptographic key default (`CWE-798`). | Assert in `prod.py` and `tokens.py` that `SECRET_KEY` is explicitly set, ≥ 50 chars, and not a default placeholder when `DEBUG=False`. | `apps/api/config/settings/prod.py`, `apps/api/apps/core_platform/tokens.py` | **Low** |
| **AUTH-CRIT-07** | **P0** | `reader-auth.ts` disables DRM protections via `?preview=admin` / `?role=admin` URL query params; Ninja `/api/v1/*` endpoints are `csrf_exempt=True` while `get_auth_user()` accepts `sessionid` cookies. | Any student can bypass DRM shields via URL param; admin users logged into Django session are exposed to CSRF attacks on `/api/v1/admin/*`. | Client-side auth bypass + CSRF on cookie-authenticated endpoints (`CWE-352`, `CWE-602`). | Remove all URL query param admin checks from `reader-auth.ts` (rely strictly on verified `/auth/me`). Require CSRF validation when authenticating via Django `sessionid` cookie (or disable session fallback on mutating Ninja routes) and configure `CSRF_TRUSTED_ORIGINS`. | `apps/web/src/lib/reader-auth.ts`, `apps/api/apps/users_auth/api.py`, `apps/api/config/settings/prod.py` | **Medium** |

---

### P1 — HIGH (Serious Functional Bugs, Security Weaknesses & Data Integrity)

| ID | Priority | Problem Description | Business Impact | Technical Impact | Recommended Solution | Affected Files / Modules | Complexity |
|---|---|---|---|---|---|---|---|
| **AUTH-HIGH-01** | **P1** | `user_ver:{user_id}` cache writes omit `timeout=`, inheriting Django's 300s default TTL (shorter than 900s access tokens). | Logged-out, force-logged-out, and password-reset users regain API access for up to 10 minutes after cache expiry. | Premature cache eviction breaks global JWT version invalidation. | Persist `token_version` column on `User` (or set Redis TTL ≥ access token lifetime + DB fallback). | `apps/api/apps/users_auth/models.py`, `services.py`, `api.py` | **Medium** |
| **AUTH-HIGH-02** | **P1** | `OTPService.send_otp()` uses `random.randint()`, lacks 60s backend resend cooldown, uses non-atomic `cache.get/set` rate limiting, does not invalidate prior OTPs, and `verify_otp()` lacks `select_for_update()`. | Predictable OTP PRNG, SMS/email bombing, concurrent brute-force race conditions, and multiple simultaneously valid OTPs. | Weak RNG (`CWE-338`) and TOCTOU race conditions (`CWE-362`). | Switch to `secrets.randbelow()`, reuse atomic `RateLimiter`, enforce 60s backend cooldown, invalidate prior pending OTPs on resend, and wrap `verify_otp` in `transaction.atomic()` + `select_for_update()`. | `apps/api/apps/users_auth/services.py` | **Medium** |
| **AUTH-HIGH-03** | **P1** | `OTPService.verify_otp()` uses `if phone: ... elif email:` while `AuthService.login()` passes both `user.phone` and `user.email`, breaking direct Email OTP logins for users who also have a phone. | Mobile/API clients authenticating directly via `/auth/login` with Email OTP fail with `428 CHALLENGE_EXPIRED`. | Query filter drops `email` whenever `phone` is non-empty. | Filter by `Q(phone=...) \| Q(email=...)` (or match the submitted `identifier` channel) and always pass `purpose="LOGIN"`. | `apps/api/apps/users_auth/services.py` | **Low** |
| **AUTH-HIGH-04** | **P1** | `OTPVerification.raw_code` stores plain-text OTPs in DB and exposes them to all `is_staff` users; `email.py` puts raw OTP in email subject lines. | Insider threat / DB leak exposes live OTPs; lock-screen notifications leak OTPs over shoulder. | Plain-text credential storage (`CWE-256`). | Stop storing `raw_code` (`raw_code=None` for all purposes, matching `PasswordResetService`), and remove `[{code}]` from all email subjects. | `apps/api/apps/users_auth/services.py`, `email.py`, `api.py`, `models.py` | **Low** |
| **AUTH-HIGH-05** | **P1** | `SSLWirelessSMSProvider` & `GreenwebSMSProvider` silently return simulated `success=True` when env credentials are missing; `.env.example` names `SMS_API_TOKEN` instead of `GREENWEB_SMS_TOKEN`/`SSL_SMS_API_TOKEN`. | Users in production receive "OTP sent to your mobile" while zero SMS messages are dispatched. | Silent delivery failure and broken fallback trigger. | When `SMS_PROVIDER` is `ssl_wireless` or `greenweb` and credentials are missing (outside `DEBUG`/tests), return `success=False` so controlled email fallback or explicit error triggers. Align `.env.example` keys. | `apps/api/apps/users_auth/sms.py`, `.env.example` | **Low** |
| **AUTH-HIGH-06** | **P1** | Login brute-force protection & Turnstile CAPTCHA are frontend-only static mocks; `X-Forwarded-For` is blindly trusted for IP rate limiting. | Unlimited password guessing (60/min/IP, bypassable via spoofed `X-Forwarded-For` header). | Missing server-side brute-force defense (`CWE-307`). | Enforce per-account + per-IP failed login counters (`auth_challenge` tier), real Turnstile siteverify on backend after N failures, and trust `X-Forwarded-For` only from configured proxy IPs. | `apps/api/apps/users_auth/services.py`, `api.py`, `core_platform/middleware.py`, `apps/web/src/components/auth/login-form.tsx` | **Medium** |
| **AUTH-HIGH-07** | **P1** | `AuthService.refresh_token()` does not rotate refresh tokens despite endpoint summary; `logout()` bumps global `user_ver`, logging out other devices. | Stolen refresh token remains valid for 30 days; single-device logout disrupts user's second device. | Missing refresh token rotation (`CWE-613`). | Issue a new `refresh_token` and revoke/rotate the old `UserSession.refresh_token_hash` (with reuse detection) on `/auth/refresh`; scope single-device logout to `sid` / `device_id`. | `apps/api/apps/users_auth/services.py` | **Medium** |
| **AUTH-HIGH-08** | **P1** | Concurrent `AuthService.register()` calls race on `.exists()` -> unhandled `500 IntegrityError`; missing `device_fingerprint` collides on `'fp_default_fallback_hash'`; `max_devices_per_user` & monthly swap limits are ignored. | 500 crashes on double-submit; 2-device lock bypassed when fingerprint header omitted; infinite device swaps allowed. | Race condition + policy enforcement mismatch. | Catch `IntegrityError` in `register()`, reject or derive unique fingerprint when missing, honor `GlobalAuthSetting.get_device_reset_policy()["max_devices_per_user"]`, and track monthly swaps. | `apps/api/apps/users_auth/services.py`, `api.py` | **Medium** |
| **AUTH-HIGH-09** | **P1** | Password reset enumeration oracles (`/forgot-password` 400 vs 200 on SMTP failure; `/verify-reset-otp` 428 vs 400) + `/forgot-password` bypasses 60s cooldown. | Attackers can enumerate registered emails and spam reset emails rapidly. | Account enumeration (`CWE-204`). | Return uniform `200` on `/forgot-password` (queue/log SMTP errors asynchronously), return uniform `400` on invalid/missing reset OTP, and enforce cooldown on `/forgot-password` too. | `apps/api/apps/users_auth/services.py` | **Low** |
| **AUTH-HIGH-10** | **P1** | `AuthService.login()` omits `is_staff`/`is_superuser` in `data.user`; `OTPModal` resend from `RegisterForm` drops `force_channel="EMAIL"`; `email.py`/`sms.py` hardcode "1 minute" expiry when policy defaults to 3 minutes. | Staff without `"ADMIN"` role ID redirect to `/library` instead of `/dashboard`; users see conflicting OTP expiry durations. | Frontend/backend contract and template drift. | Include `is_staff` and `is_superuser` in `AuthService.login()` & `register()`; pass `expiry_seconds // 60` dynamically to email/SMS templates; pass `forceChannel` prop to `OTPModal`. | `apps/api/apps/users_auth/services.py`, `email.py`, `sms.py`, `apps/web/src/components/auth/otp-modal.tsx` | **Low** |

---

### P2 — MEDIUM (UX, Reliability, Performance & Architecture)

| ID | Priority | Problem Description | Business Impact | Technical Impact | Recommended Solution | Affected Files / Modules | Complexity |
|---|---|---|---|---|---|---|---|
| **AUTH-MED-01** | **P2** | `Remember Me` checkbox only prefills identifier; session always persists in `localStorage` for 30 days. | Privacy risk on shared/public computers when users uncheck "Remember me". | Token storage ignores user persistence choice. | Store tokens in `sessionStorage` when `rememberMe=false` and shorten `refresh_token` TTL on backend via `remember_me` flag. | `apps/web/src/components/auth/login-form.tsx`, `apps/api/apps/users_auth/services.py` | **Low** |
| **AUTH-MED-02** | **P2** | `localStorage` JWT storage exposes tokens to XSS; no Next.js `middleware.ts` server-side route protection for `/dashboard`. | XSS anywhere in frontend leaks 30-day tokens; dashboard shell flashes before client redirect. | Missing defense-in-depth (`CWE-922`). | Migrate to `HttpOnly; Secure; SameSite=Lax` cookies via Next.js/Django BFF and add `apps/web/src/middleware.ts` route guards. | `apps/web/src/lib/api-client.ts`, `apps/web/src/app/dashboard/layout.tsx`, `apps/api/apps/users_auth/api.py` | **High** |
| **AUTH-MED-03** | **P2** | `SimpleCorsMiddleware` reflects any `Origin` with credentials when `DEBUG=True`; `UTMAttributionMiddleware` omits `secure` cookie flag; no CSP header in `Caddyfile`; `prod.py` `SECURE_SSL_REDIRECT` lacks internal healthcheck exemption. | Risk of misconfiguration if `DEBUG` enabled in staging; internal Docker healthcheck can fail with HTTP 301. | Overly permissive CORS in debug; redirect loop/healthcheck failure. | Restrict `SimpleCorsMiddleware` to explicit `CORS_ALLOWED_ORIGINS` even in dev; add `secure=not DEBUG` to `porasuna_utm`; add `SECURE_REDIRECT_EXEMPT = [r"^api/v1/health", r"^health/"]`; add CSP in `Caddyfile`. | `apps/api/apps/core_platform/middleware.py`, `config/settings/prod.py`, `deploy/caddy/Caddyfile` | **Low** |
| **AUTH-MED-04** | **P2** | Missing DB indexes on `OTPVerification` & `UserSession`, case-sensitive `User.email`, unnormalized `GenericIPAddressField` in auth models, and memory-heavy `admin_list_users` prefetches. | Slow admin queries and login/OTP lookups as user base grows; potential 500 on malformed `X-Forwarded-For` IP. | Full table scans and excessive ORM memory allocation. | Add composite DB indexes on `OTPVerification` and `UserSession`; add functional `Lower('email')` unique constraint; apply `_normalize_ip_address()`; replace full `orders`/`entitlements` prefetches with `Count()` annotations. | `apps/api/apps/users_auth/models.py`, `apps/api/apps/users_auth/api.py` | **Medium** |
| **AUTH-MED-05** | **P2** | Synchronous SMTP (15s) and SMS (10s) calls block Uvicorn HTTP workers; `workers/high_priority.py` has `redis_settings=None`; `SSLWirelessSMSProvider` `csms_id` uses `os.times()`. | Slow mail/SMS gateways stall API workers and degrade login/OTP throughput under load. | Blocking I/O in request path; `csms_id` collisions. | Dispatch Email/SMS via ARQ (`workers/high_priority.py` with configured RedisSettings) or async `httpx`/outbox; use `uuid.uuid4().hex[:16]` for `csms_id`. | `apps/api/apps/users_auth/email.py`, `sms.py`, `services.py`, `workers/high_priority.py` | **Medium** |
| **AUTH-MED-06** | **P2** | `apiClient` attempts `/auth/refresh` on failed `401` logins; `Header.tsx` calls `/auth/me` & `/cart` on every route change and double-fires on login (`authchange` + `storage`); `RegisterForm` sends `curriculum_type`/`grade_level` which backend drops. | Unnecessary API load, spurious `/auth/refresh` calls on wrong passwords, lost onboarding metadata. | Frontend/backend drift and redundant network traffic. | Skip refresh-retry on `/auth/login` and `/auth/refresh`; use a single React `AuthProvider` context instead of per-route `/auth/me` fetches; persist or remove `curriculum_type`/`grade_level`. | `apps/web/src/lib/api-client.ts`, `Header.tsx`, `register-form.tsx`, `login-form.tsx` | **Medium** |
| **AUTH-MED-07** | **P2** | `PasswordResetService` has no mobile recovery path, no password-change confirmation email, and ignores `otp_enabled` / `email_otp_enabled` flags. | Phone-only users cannot reset forgotten passwords; users aren't notified of password changes. | Incomplete recovery coverage and missing security alert. | Support SMS/Email recovery aligned with `OTPService` policy, and send a confirmation email upon successful password reset. | `apps/api/apps/users_auth/services.py`, `email.py`, `apps/web/src/app/forgot-password/page.tsx` | **Medium** |
| **AUTH-MED-08** | **P2** | `apps/users_auth/api.py` is 7,077 lines in one file; `RegisterForm` / `LoginForm` duplicate post-auth logic. | Slows maintenance and increases regression risk. | Poor separation of concerns. | Split `users_auth/api.py` into `routers/` (`auth.py`, `admin_users.py`, `admin_otp.py`, `admin_devices.py`, `admin_sessions.py`, `admin_rbac.py`) and extract a shared `usePostAuthFlow()` hook on frontend. | `apps/api/apps/users_auth/api.py`, `apps/web/src/components/auth/*` | **Medium** |

---

### P3 — LOW (Optional Enhancements & Minor Improvements)

| ID | Priority | Problem Description | Business Impact | Technical Impact | Recommended Solution | Affected Files / Modules | Complexity |
|---|---|---|---|---|---|---|---|
| **AUTH-LOW-01** | **P3** | No authenticated `POST /auth/change-password` endpoint or password-strength meter on `RegisterForm`. | Users must log out / use Forgot Password to change password; weak registration passwords look accepted until submission. | Missing standard account self-service & UX parity. | Add `/auth/change-password` (requiring current password) and reuse the `/reset-password` policy checklist in `RegisterForm`. | `apps/api/apps/users_auth/api.py`, `apps/web/src/components/auth/register-form.tsx` | **Low** |
| **AUTH-LOW-02** | **P3** | Admin/staff 2FA (`TOTP`) primitives in `tokens.py` and `MFA_REQUIRED` in `exceptions.py` are unimplemented. | Staff accounts rely solely on single-factor passwords. | Unused TOTP infrastructure. | Enable optional/mandatory TOTP enrollment and step-up verification for `is_staff`/`is_superuser` logins. | `apps/api/apps/users_auth/*`, `apps/api/apps/core_platform/tokens.py` | **Medium** |
| **AUTH-LOW-03** | **P3** | No customer-facing login history / active session revocation UI (users only see devices, not sessions), and no automated pruning of expired `UserSession` / `OTPVerification` rows. | Users cannot audit suspicious logins or sign out individual sessions; DB tables grow unbounded. | Missing observability and periodic cleanup cron/ARQ job. | Add `GET /auth/sessions` + `POST /auth/logout-others` and a scheduled ARQ cleanup task. | `apps/api/apps/users_auth/*`, `apps/api/workers/*` | **Medium** |
| **AUTH-LOW-04** | **P3** | `requirements.txt` pins `django>=5.1.0,<5.2.0` while local runtime uses Django `6.1.3`; CI workflow references `config.settings.test` which does not exist. | Local vs CI/prod dependency mismatch; CI workflow (`ci.yml:31`) will fail without `config/settings/test.py`. | Environment drift. | Align `requirements.txt` with tested Django version and create `config/settings/test.py` or update `.github/workflows/ci.yml` to `config.settings.dev`. | `apps/api/requirements.txt`, `.github/workflows/ci.yml` | **Low** |

---

## 13. Recommended Implementation Sequence

1. **Phase A — Emergency Security Patching (Days 1–2, P0s):**
   - **Step A1:** Fix `get_auth_user()` (`expected_type="access"`), remove `token: pendingToken` from `DeviceSwapModal`, fix `user_ver` persistence/TTL (`AUTH-CRIT-01`, `AUTH-HIGH-01`), and add `prod.py` `SECRET_KEY` assertion (`AUTH-CRIT-06`).
   - **Step A2:** Remove URL query-param admin bypass in `reader-auth.ts`, enforce CSRF or disable session-cookie fallback on mutating Ninja routes, and add `CSRF_TRUSTED_ORIGINS` (`AUTH-CRIT-07`).
   - **Step A3:** Enforce backend email & password validation on `/auth/register` (`AUTH-CRIT-04`), fix OAuth `aud` / `/debug_token` checks (`AUTH-CRIT-05`), and fix `AuthService.login()` OTP replay + `purpose="LOGIN"` + `Q(phone) | Q(email)` (`AUTH-CRIT-03`, `AUTH-HIGH-03`).
   - *Tests required:* Token type rejection tests (`refresh`, `pending_login`, `pw_reset` -> `401` on `/auth/me`), OAuth invalid-audience tests, weak-password/bad-email rejection tests, cross-purpose OTP rejection tests.

2. **Phase B — Registration & OTP Hardening (Days 3–5, P0/P1):**
   - **Step B1:** Refactor `AuthService.register()` so `User` is only activated/committed cleanly with verified OTP (or atomic rollback on OTP send failure + `IntegrityError` handling) and update `email_verified` / `phone_verified` in `verify_otp()` (`AUTH-CRIT-02`, `AUTH-HIGH-08`).
   - **Step B2:** Replace `random.randint()` with `secrets.randbelow()`, stop storing `raw_code`, strip OTP from email subjects, add 60s backend resend cooldown, atomic rate limiting, previous-OTP invalidation, `select_for_update()` in `verify_otp()`, and fix SMS provider silent mock fallback + template expiry strings (`AUTH-HIGH-02`, `04`, `05`, `10`).
   - *Tests required:* Concurrent registration test (on PostgreSQL), failed-SMTP rollback test, `email_verified=True` post-OTP test, immediate-resend `429` test, SMS unconfigured fallback test.

3. **Phase C — Brute-Force, Session Rotation & Device Lock (Days 6–8, P1):**
   - **Step C1:** Implement backend failed-login tracking, Turnstile verification, and trusted-proxy IP extraction (`AUTH-HIGH-06`); eliminate `'fp_default_fallback_hash'` bypass (`AUTH-HIGH-08`).
   - **Step C2:** Implement refresh token rotation + reuse detection, scope single-device logout (`AUTH-HIGH-07`), enforce dynamic `max_devices_per_user` & monthly swap counter (`AUTH-HIGH-08`), and close password-reset enumeration oracles (`AUTH-HIGH-09`).
   - *Tests required:* Brute-force lockout + Turnstile test, refresh-token rotation + replay revocation test, monthly swap limit (`403 DEVICE_SWAP_MONTHLY_LIMIT`) test, forgot-password uniform timing/status test.

4. **Phase D — Performance, Architecture & UX Polish (Days 9–14, P2/P3):**
   - Add DB indexes & `Lower('email')` migration (`AUTH-MED-04`), move Email/SMS dispatch to ARQ (`AUTH-MED-05`), add Next.js `middleware.ts` + `AuthProvider` + `Remember Me` handling (`AUTH-MED-01`, `02`, `06`), split `users_auth/api.py` (`AUTH-MED-08`), and add Playwright E2E auth tests.

---

## 14. Final System Health Assessment

### Scorecard (Evidence-Based)

| Dimension | Rating | Assessment Summary |
|---|---|---|
| **Security** | **Critical Risk (3/10)** | Strong Argon2id hashing, `PasswordResetService` cryptography, and open-redirect sanitization are undermined by JWT token-type confusion, OAuth `aud` bypass, client-side DRM URL bypass, `user_ver` 300s cache expiry, missing registration validation, and CSRF-exempt cookie auth. |
| **Functionality** | **Moderate (5.5/10)** | Core happy paths work in UI, but registration commits active users before OTP verification (and leaves orphaned users on SMTP failure), `email_verified`/`phone_verified` never flip to `True`, direct Email OTP login fails for dual email+phone users, and monthly swap / dynamic device limits aren't enforced. |
| **Reliability** | **Moderate (5/10)** | Atomic device locks (`acquire_redis_lock`) and `PasswordResetService` (`select_for_update`) are well-designed, but `AuthService.register()` lacks `IntegrityError` handling and atomic OTP rollback, SMS missing credentials silently report success, and synchronous SMTP/SMS calls can stall workers. |
| **Performance** | **Fair (6/10)** | Cache-backed rate limiting and token signing are fast, but `OTPVerification`/`UserSession` lack DB indexes, `admin_list_users` prefetches entire order histories into memory, and `Header.tsx` fires redundant `/auth/me` + `/cart` calls per navigation. |
| **Maintainability** | **Fair (5.5/10)** | Clean separation in `services.py` and frontend auth components, offset by a 7,077-line `users_auth/api.py`, duplicated frontend post-auth logic, and config/env mismatches (`JWT_SECRET`, `SMS_API_TOKEN`, `django 6.1.3` vs `5.1.x`). |
| **Scalability** | **Fair (6/10)** | Stateless HS256 JWTs + PgBouncer + Redis + ARQ topology is sound in `docker-compose.prod.yml`, but ARQ isn't wired for OTP delivery (`redis_settings=None`) and unindexed auth/OTP tables will degrade at scale. |
| **User Experience** | **Good with Gaps (7/10)** | Polished bilingual UI, clear existing-account guidance on registration, smooth OTP modal and device-swap UX; weakened by misleading `Remember Me`, fake Turnstile badge, and inconsistent password rules between registration and reset. |

### Verification Scope & Limitations

- **Verified by Execution:**
  - Ran existing backend test suite (`python manage.py test apps.users_auth.tests`): **31/31 tests passed** in 4.317s using in-memory SQLite + `LocMemCache`.
  - Ran Next.js TypeScript check (`npx tsc --noEmit`): **passed with 0 errors**.
  - Ran Django deployment check (`python manage.py check --deploy --settings=config.settings.prod` with synthetic `SECRET_KEY`): **0 issues**.
  - Executed isolated in-memory Django `Client()` QA verification scripts confirming: `QA1` partial DB commit on failed registration OTP (`400` with user created), `QA1b`/`QA5` weak password `"123"` & bad email `"notanemail"` registration (`200`), `QA2` `email_verified` remaining `False` after OTP verify, `QA3` `refresh_token` accepted as Bearer (`200`), `QA11` `pending_login_token` accepted as Bearer (`200`), `QA6b` `REGISTRATION` OTP accepted for `LOGIN` (`200`), `QA7` `/forgot-password` `400` vs `200` enumeration oracle, `QA8` missing-fingerprint Slot 1 collision, and `QA10` missing backend resend cooldown (`200`/`200`).
  - Verified `csrf_exempt: True` on `/api/v1/admin/users` via Django URL resolver inspection.

- **Verified by Static Source Inspection Only (Not Runtime-Executed):**
  - Live SMTP delivery, live SSL Wireless / Greenweb SMS gateway HTTP calls, and live Google/Facebook OAuth popup flows (external provider credentials not invoked; `sms.py` and `email.py` were audited at source level).
  - Multi-worker / multi-thread PostgreSQL concurrency (e.g., concurrent registration `IntegrityError` and `LocMemCache` vs Redis `cache.lock` behavior; in-memory SQLite does not support true multi-thread write concurrency).
  - Live browser rendering / end-to-end Playwright interaction on `localhost:3000` (code paths audited in TSX source).
