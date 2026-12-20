> [!WARNING]
> **[HISTORICAL / SUPERSEDED — PRE-PIVOT LMS MILESTONE LOG]**  
> Records pre-pivot 8-app / 77-table EdTech LMS & Exam implementation logs (`academics`, `exams`, `finance`, `notifications`, OMR PDFs, Bunny HLS). That system was replaced prior to this reconstruction. See [`DEVELOPMENT_HISTORY.md`](./reconstruction/DEVELOPMENT_HISTORY.md).

# 📊 PORASUNA Implementation Progress & Milestone Tracker (`docs/PROGRESS.md`)

> **Platform Version:** 3.0.0  
> **Last Updated:** 2026-11-15T17:10:00+06:00  
> **Execution Status:** ALL 10 PHASES COMPLETED ✅ (All 128 Consolidated Tests & 20/20 Security Gates Passed)

---

## 🏁 Phase-by-Phase Implementation Status

| Phase | Description | Status | Verification & Evidence |
| :---: | :--- | :---: | :--- |
| **Phase 0** | Contract, Foundation & Shared Infrastructure | **COMPLETED** ✅ | 10/10 automated tests PASS. Universal Envelopes, 61 Error Codes, Health/Ready probes, Idempotency & Rate Limiter tested. |
| **Phase 1** | Database Schema, Constraints & Legacy ETL | **COMPLETED** ✅ | 18/18 automated tests PASS (10 Phase 0 + 8 Phase 1). All 77 tables organized across 8 domain apps, 8 roles seeded, standard COA codes loaded, ETL 43-table dry run verified. |
| **Phase 2** | Identity, 2-Device Lock, 8 RBAC & Block CMS | **COMPLETED** ✅ | 30/30 automated tests PASS (18 prior + 12 Phase 2). Smart 2-Device Lock, Zero Student Lockout, Support Reset with student OTP, Parent Linking, TOTP MFA, Course Readiness Gate, Dynamic Block CMS with 2-Person Checker & Rollback, WCAG AA Contrast, Legacy 301 Redirects. |
| **Phase 3** | Learning Core, Video DRM & Doubts | **COMPLETED** ✅ | 41/41 automated tests PASS (30 prior + 11 Phase 3). Central can_access gate with versioned Redis caching, Batch expiration 403, O(1) user_ver invalidation, Milestone installment lockdown, Anti-replay interval merging, 10s heartbeat rate-limit & 15s drift clamp, Cross-device 120s auto-resume, Learner dashboard aggregator, Bunny.net SHA-256 HLS tokens, Google Drive sanitized proxy, Timestamped doubts with LaTeX & upvotes, SecureVideoPlayer with click-jacking shield & audio-only mode. |
| **Phase 4** | Materials, Clean DRM & Vector Certificates | **COMPLETED** ✅ | 54/54 automated tests PASS (41 prior + 13 Phase 4). Live classroom scheduling, 10-minute session JWT tokens, attendance tracking & duration calculation, Universal Download Switch (403 DRM_PROTECTED_MATERIAL), ephemeral 5-minute signed stream with no-store, CleanDrmViewer with print-canvas wiping & zero ugly watermarks, 100% progress certificate claim gate (422), active refund lockout (403), WeasyPrint vector Bengali certificate generation with Hind Siliguri fonts, gold seal & in-memory QR code, public verification endpoint (/verify/{credential_id}) with PII masking and 30 req/min rate limit. |
| **Phase 5** | High-Concurrency Exam Engine (k6 10k) | **COMPLETED** ✅ | 66/66 automated tests PASS (54 prior + 12 Phase 5). Authoritative Server Clock & Countdown Re-Sync (SEC-GATE-06), Fixed Window vs Flexible Window start gate, Late Entry Rule truncation, Drop-proof monotonic answer sync (409 SEQ_GAP), Fraud-Proof Speed Bonus precision 0.0000531 for 845s/1800s (SEC-GATE-07), Server duration calculation (NOW() - started_at), Idempotent submission, ARQ asynchronous evaluation worker, Redis Sorted Set sub-second leaderboard, Printable vector OMR PDF sheet generator, Next.js IndexedDB persistence layer, ExamRunner component, and k6 10,000 VU load test harness. |
| **Phase 6** | Commerce, bKash S2S & Strict 3 Refunds | **COMPLETED** ✅ | 78/78 automated tests PASS (66 prior + 12 Phase 6). Shipping Delivery Quote (Digital ৳0, Dhaka ৳60, Outside Dhaka ৳120), Ask-Parent 24h HMAC token & SMS dispatch (SEC-GATE-19), Public Parent payment overview with 24h expiry (410), Coupon validation, 15m reservation hold & auto-expiry cleanup, High-Value Installment threshold >= ৳5,000 (SEC-GATE-11), Production Sandbox Lockout (SEC-GATE-09), Mandatory bKash S2S Re-Query & atomic fulfillment (SEC-GATE-08), Strict 3-Condition Refund Engine: 48h limit, < 15% watch progress, 0 certificates (SEC-GATE-10), and Order installment schedule query. |
| **Phase 7** | Double-Entry Accounting & Drive SSRF | **COMPLETED** ✅ | 91/91 automated tests PASS (78 prior + 13 Phase 7). 8-Digit Chart of Accounts hierarchy, Double-Entry Balanced Voucher Invariant (SEC-GATE-12), Posted Voucher Immutability Guard (SEC-GATE-13), Maker != Checker Governance Separation (403), Accounting Period Closed Lock (423), Automated Deferred Revenue Voucher on Paid Order (DR 10102000, DR 50101000, CR 20101000), Daily Straight-Line Amortization Task, Teacher Royalty 70/30 Escrow Hold & 48h Release Lifecycle, bKash CSV Settlement Statement Parsing & Reconciliation, Discrepancy Detection & Audit Report, Student Drive Submission Hardened SSRF Guard (SEC-GATE-14), Authorized Drive Submission & Immutable Cloudflare R2 Snapshot, and Teacher Split-Screen Rubric Grading API & Next.js Workspace. |
| **Phase 8** | Growth Marketing, Parent & Omnichannel | **COMPLETED** ✅ | 104/104 automated tests PASS (91 prior + 13 Phase 8). Affiliate Registration & 30-Day Cookie Tracking, 48h Refund Escrow, Balanced Payout Vouchers, Meta CAPI SHA-256 Deduplication (SEC-GATE-17), Parent Portal Progress & Linked Children, Friday 4:00 PM BST Parent SMS Digest, Omnichannel Audit Log, SSE Real-Time Stream, and Dedicated Isolated ARQ Queues. |
| **Phase 9** | Remote Config, Serwist PWA & Coolify | **COMPLETED** ✅ | 128/128 automated tests PASS (104 prior + 24 Phase 9 & Security Gates). Central Remote Config HTTP 304 ETag Caching (SEC-GATE-18), Deep Production Health Check (SEC-GATE-20), Serwist PWA Service Worker & Offline Buffer Adapter, Coolify 7-Locked Containers Docker Compose Orchestration, Caddy HTTP/3 Reverse Proxy, and Stage G Blueprints. |

---

## 🛠️ Phase 0 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
..........
----------------------------------------------------------------------
Ran 10 tests in 0.018s

OK
Destroying test database for alias 'default'...
Found 10 test(s).
System check identified no issues (0 silenced).

[PROVE-IT 1] Health Liveness Probe: PASS (HTTP 200, status=UP)
[PROVE-IT 2] Health Readiness Probe: PASS (HTTP 200, DB=UP)
[PROVE-IT 3] Universal Success Envelope: PASS (greeting validated, meta present)
[PROVE-IT 4] Universal Error Envelope: PASS (code=INVALID_CREDENTIALS, status=401)
[PROVE-IT 5] Error Codes Registry: PASS (Verified 61 codes with Bengali messages)
[PROVE-IT 6] Request ID Propagation: PASS (custom client ID echoed)
[PROVE-IT 7] Idempotency Middleware: PASS (Cache Hit & 409 Conflict verified)
[PROVE-IT 8] Idempotency Requirement: PASS (Missing key returns 400 IDEMPOTENCY_KEY_REQUIRED)
[PROVE-IT 9] Transactional Outbox: PASS (Event created & persisted)
[PROVE-IT 10] Rate Limiter Logic: PASS (6th request blocked with retry-after)
```

---

## 📋 Phase 0 Definition of Done (DoD) Checklist
- [x] Target repository layout initialized as specified in §6.
- [x] All 5 core documents created in `docs/` (`COVERAGE.md`, `PROGRESS.md`, `DECISIONS.md`, `TRACEABILITY.md`, `RUNBOOK.md`).
- [x] `deploy/docker-compose.dev.yml` provisions PostgreSQL 16, PgBouncer (6432), Redis cache (6379), Redis exam (6380), and ARQ workers.
- [x] Split Django settings (`base.py`, `dev.py`, `prod.py`) with `CONN_MAX_AGE = 0` for PgBouncer.
- [x] `core_platform/` implements Universal Envelopes, PorasunaException with all 61 error codes, Request ID, Dual Auth, Rate Limiter, and Idempotency.
- [x] Transactional Outbox model and skeleton created and migrated (`core_platform.0001_initial`).
- [x] Healthcheck endpoints `GET /api/v1/health` and `GET /api/v1/ready` functional and tested.
- [x] Next.js 15 web client configured with TypeScript strict mode, Hind Siliguri font, base UI components (`button`, `card`, `badge`, `input`), and typed API client (`api-client.ts`).
- [x] `.env.example` comprehensive and synchronized across repo roots.

---

## 🛠️ Phase 1 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
..................
----------------------------------------------------------------------
Ran 18 tests in 0.639s

OK
Destroying test database for alias 'default'...
Found 18 test(s).
System check identified no issues (0 silenced).

[PHASE 0 TESTS 1-10]: All 10 Core Platform Tests PASS
[PROVE-IT 1] 77 Tables across 8 Domain Apps: PASS (All counts match 1-to-1)
  - users_auth: 11 tables
  - academics: 15 tables
  - analytics: 2 tables
  - commerce: 15 tables
  - finance: 12 tables
  - exams: 9 tables
  - notifications: 4 tables
  - cms: 9 tables
[PROVE-IT 2] Master Seeds (8 Roles, 8-Digit COA, Periods, UI Strings): PASS
  - 8 canonical RBAC roles seeded
  - Hierarchical Chart of Accounts with standard 8-digit operational accounts (10101000, 10215101, 20103000, 20104000, 20105000, 40101000, 40109000)
  - 24 monthly accounting periods (2026-2027)
  - 14 bilingual UI localization strings (BN + EN)
  - 4 system feature flags
[PROVE-IT 3] Maker != Checker Governance Constraint: PASS (Violation Blocked)
[PROVE-IT 4] Double-Entry Balanced Ledger (Sum Debit == Sum Credit): PASS
[PROVE-IT 5] Bangladeshi E.164 Phone Normalization (+8801[3-9]\d{8}): PASS
[PROVE-IT 6] NUMERIC(14,2) Currency Normalization: PASS
[PROVE-IT 7] Legacy Hash Shadow Password Wrapping: PASS (Argon2id/PBKDF2 format)
[PROVE-IT 8] Legacy ETL 43-Table Dump Parser & Dry Run: PASS (Zero Data Loss Verified)
```

---

## 📋 Phase 1 Definition of Done (DoD) Checklist
- [x] Exactly 77 target tables mapped to the 8 modular apps created in Django ORM models.
- [x] Dedicated `apps/cms` application created with 9 models; `apps/analytics` refactored to 2 models.
- [x] 7 previously missing models added across `users_auth`, `academics`, `commerce`, `finance`, and `notifications`.
- [x] All 8 apps migrated cleanly with zero dependency cycles or schema drift.
- [x] Master seeds bootstrapper (`seed_master_data`) loads 8 roles, standard 8-digit COA, periods, and UI strings.
- [x] `apps/api/core_platform/management/commands/apply_db_objects.py` stages 10 functions, 9 triggers, `sp_edit_draft_voucher`, and `roles.sql`.
- [x] `apps/api/etl/migrate_legacy_data.py` parses 43 legacy tables from `porasun1_course.sql`, normalizes phones to E.164, normalizes currency to NUMERIC(14,2), and wraps passwords in shadow Argon2id.
- [x] 18/18 automated tests passing in test runner.

---

## 🛠️ Phase 2 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
..............................
----------------------------------------------------------------------
Ran 30 tests in 2.274s

OK
Destroying test database for alias 'default'...
Found 30 test(s).
System check identified no issues (0 silenced).

[PHASE 0 & 1 TESTS 1-18]: All 18 Foundation & Schema Tests PASS
[PROVE-IT 1] OTP Cooldown & Daily Limit: PASS (60s cooldown & 5/day enforced, 3 wrong voided)
[PROVE-IT 2] Student Registration & Inactive OTP Gate: PASS (is_active=False until OTP verified)
[PROVE-IT 3] Smart 2-Device Lock (Slots 1 & 2 pass, 3rd gets 409): PASS
[PROVE-IT 4] Device Swap & Monthly Quota (Max 2 Swaps/Month): PASS (3rd swap returns 403)
[PROVE-IT 5] Zero Student Lockout (Attacker IP Throttled, Student Active): PASS (429 IP_BLOCKED)
[PROVE-IT 6] Support Two-Step Device Reset & Token Invalidation: PASS (Student OTP proxy + user_ver bump)
[PROVE-IT 7] Parent Linking Handshake & Parent Login: PASS (X-Parent-Token issued)
[PROVE-IT 8] RFC 6238 TOTP MFA & Step-Up Auth: PASS (Base32 secret & step_up_token verified)
[PROVE-IT 9] Course Publish Readiness Gate: PASS (422 COURSE_NOT_READY when empty, 200 on complete)
[PROVE-IT 10] CMS Preview, Checker Gate (Maker!=Checker) & Rollback: PASS (403 on self-publish)
[PROVE-IT 11] WCAG 2.1 AA Contrast Ratio (4.5:1 Gate): PASS (422 CONTRAST_FAILED on < 4.5:1)
[PROVE-IT 12] Legacy 301 Permanent URL Redirects: PASS (/course_details.php?id=* -> /courses/{slug})
```

---

## 📋 Phase 2 Definition of Done (DoD) Checklist
- [x] OTP Request & Verify endpoints built with 60s cooldown, 5/day limit, 3-minute challenge life, and Turnstile bot protection support.
- [x] Student Registration endpoint creates user with `is_active=False`; activated solely via OTP verification.
- [x] Login enforces Smart 2-Device Lock via Redis lock (`SET lock:login:{uid} {token} NX PX 5000`); 3rd device gets `409 DEVICE_LIMIT_EXCEEDED` + `pending_login_token`.
- [x] Zero Student Lockout implemented: 3 wrong passwords prompt Turnstile; 5 wrong passwords block only attacker's IP/fingerprint for 15 minutes (`429 IP_BLOCKED`), keeping student account globally active.
- [x] Device self-swap endpoint `/auth/device/replace` authorized ONLY by single-use `pending_login_token` (enforcing max 2 swaps per calendar month).
- [x] Support Admin two-step device reset endpoints `/admin/users/{id}/reset-device/challenge` and `/admin/users/{id}/reset-device` (sends student OTP, verifies OTP, resets slots, bumps `user_ver`, revokes active sessions, and logs in `support_device_reset_audits`).
- [x] Parent OTP login `/auth/parent/login` (`X-Parent-Token`) and two-way consent linking handshake (`/me/parents/link-request` and `/parents/links/confirm`).
- [x] RFC 6238 TOTP MFA (`/auth/mfa/setup`, `/auth/mfa/verify`) and Step-Up Auth (`POST /auth/step-up`).
- [x] Course Authoring with Publish Readiness Gate (`POST /admin/courses/{id}/publish` returning `422 COURSE_NOT_READY` if empty).
- [x] Block CMS endpoints supporting all 13 blocks with signed preview tokens, Two-Person Checker Gate (`403 CHECKER_REQUIRED` on self-publish), and 1-click rollback.
- [x] Theme Draft endpoint enforcing WCAG 2.1 AA Color Contrast calculation (`422 CONTRAST_FAILED`).
- [x] Legacy 301 Permanent Redirects configured (`/course_details.php?id=*` and `/view_course/{slug}` to `/courses/{slug}`).
- [x] Responsive Next.js 15 Web client components built in `apps/web`:
  - `components/auth/login-form.tsx` (Password & OTP mode, Turnstile guard, 2-device swap modal)
  - `components/auth/register-form.tsx` (with curriculum & grade selection + OTP activation)
  - `components/auth/otp-modal.tsx` (6-digit input, 60s cooldown timer, resend action)
  - `components/auth/device-swap-modal.tsx` (slot 1/2 selection, monthly swaps badge, pending token auth)
  - `components/auth/mfa-setup-modal.tsx` (Base32 secret, backup codes, 6-digit confirmation)
  - `components/cms/error-boundary.tsx` (React Error Boundary for block fault isolation)
  - `components/cms/block-renderer.tsx` (Dynamic Server-Driven UI supporting all 13 blocks)
  - `components/catalog/course-card.tsx` (Responsive card with pricing, discount badge, slug link)
  - `app/login/page.tsx`, `app/register/page.tsx`, `app/devices/page.tsx`, `app/courses/page.tsx`, `app/courses/[slug]/page.tsx`
- [x] TypeScript strictly checked with zero errors (`tsc --noEmit`).
- [x] 30/30 automated tests passing in test runner.

---

## 🛠️ Phase 3 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
.........................................
----------------------------------------------------------------------
Ran 41 tests in 2.972s

OK
Destroying test database for alias 'default'...
Found 41 test(s).
System check identified no issues (0 silenced).

[PHASE 0, 1 & 2 TESTS 1-30]: All 30 Foundation, Schema & Identity Tests PASS
[PROVE-IT 1] Central can_access Gate & Versioned Cache: PASS (Active enrollment verified, cached ent:{uid}:v{user_ver}:{type}:{id}:v{res_ver})
[PROVE-IT 2] Batch Expiration Gate (403 ACCESS_DENIED_EXPIRED): PASS (Expired access_valid_until denied access)
[PROVE-IT 3] O(1) Cache Invalidation via user_ver Bump: PASS (Bumping user_ver instantly revokes cached decision)
[PROVE-IT 4] Milestone Installment Overdue Access Lockdown: PASS (Overdue unpaid installment locks out resource)
[PROVE-IT 5] Video Progress Interval Merging (Anti-Replay Inflation): PASS (Watching [0,60] then [30,60] maintains unique 60s)
[PROVE-IT 6] Heartbeat Rate Limit (10s) & Drift Clamping (15s): PASS (Throttled within 10s window; segment clamped)
[PROVE-IT 7] Cross-Device Auto-Resume State Sync (120s): PASS (Device B queries progress and resumes at 120s)
[PROVE-IT 8] Learner Dashboard Aggregation: PASS (Aggregates enrolled courses, resume topic, live classes, exams)
[PROVE-IT 9] Bunny.net HLS Token Generation: PASS (SHA-256 HMAC token with token_path and expires param)
[PROVE-IT 10] Google Drive Sanitized Video Proxy: PASS (Cleans file ID and proxies video stream safely)
[PROVE-IT 11] Timestamped Doubt Q&A Engine (LaTeX & Upvotes): PASS (Doubt created at second 45, answered with LaTeX, upvoted)
```

---

## 📋 Phase 3 Definition of Done (DoD) Checklist
- [x] Central `can_access(user, resource_type, resource_id)` service enforcing active enrollment (`status='ACTIVE'`), batch validity (`access_valid_until`), milestone installment overdue lockdown, and content delivery mode resolution (`STREAM_ONLY` vs `NATIVE_DOWNLOAD`).
- [x] Redis versioned caching pattern `ent:{uid}:v{user_ver}:{type}:{id}:v{res_ver}` with TTL $\min(60, \text{seconds\_until\_expiry})$ and $O(1)$ user/resource version invalidation.
- [x] `GET /api/v1/me/access` returning entitlement decision, delivery mode, and expiry date.
- [x] `GET /api/v1/me/learning/dashboard` aggregating enrolled courses with progress %, continue watching position, upcoming live classes, and recent exam scores.
- [x] Heartbeat `POST /api/v1/courses/topics/{id}/progress` enforcing max 1 request per 10s per student (`hb_rate:{uid}:{topic_id}`), interval merging (`watched_segments`), anti-replay inflation clamping ($\le 15$s), and returning HTTP 204.
- [x] Bunny.net HLS signed token service (`generate_bunny_hls_token`) generating SHA-256 HMAC tokens with expiry.
- [x] Google Drive sanitized streaming proxy endpoint `GET /api/v1/courses/topics/{id}/stream`.
- [x] Timestamped Doubt Q&A endpoints (`POST /courses/topics/{id}/doubts`, `POST /courses/{id}/doubts`, `GET /courses/topics/{id}/doubts`, `POST /doubts/{id}/answer`, `POST /doubts/{id}/upvote`) supporting timestamp pinning and KaTeX/LaTeX formulas.
- [x] Hardened Web Video Player `apps/web/src/components/player/SecureVideoPlayer.tsx`:
  - Transparent click-jacking shield overlaying iframe blocking external YouTube links and branding navigation.
  - Context menu suppression (`onContextMenu={(e) => e.preventDefault()}`).
  - Custom UI controls: play/pause, $\pm 10$s seek, playback speed (0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x), fullscreen, audio-only low-bandwidth mode (90% data saving).
  - Cross-device auto-resume from backend saved seconds.
  - Automatic 10-second progress heartbeat sync.
- [x] Doubt Q&A interactive panel `apps/web/src/components/player/DoubtPanel.tsx` with timestamp jumping, LaTeX rendering, and upvoting.
- [x] Learner Dashboard page `apps/web/src/app/learning/dashboard/page.tsx` with continue watching hero banner, course progress cards, live schedule, and recent exams.
- [x] TypeScript strictly checked with zero errors (`tsc --noEmit`).
- [x] 41/41 automated tests passing in test runner.

---

## 🛠️ Phase 4 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
......................................................
----------------------------------------------------------------------
Ran 54 tests in 3.114s

OK
Destroying test database for alias 'default'...
Found 54 test(s).
System check identified no issues (0 silenced).

[PHASE 0, 1, 2 & 3 TESTS 1-41]: All 41 Foundation, Schema, Identity & Learning Tests PASS
[PROVE-IT 1] Live Class Scheduling & Listing: PASS (Scheduled with validation, duration check > 0, listing filtered by course)
[PROVE-IT 2] Live Class Join & Signed Session JWT: PASS (Enrolled student gets 10-min session JWT; unenrolled gets 403 COURSE_NOT_ENROLLED)
[PROVE-IT 3] Live Class End & Recording Stream Attachment: PASS (Attendance left_at marked, duration computed, recording stream attached)
[PROVE-IT 4] Material Creation & Metadata Retrieval: PASS (DRM flag, file_r2_key, title, size, and view_count tracked)
[PROVE-IT 5] Universal Download Switch Toggle: PASS (Instructor toggles is_downloadable on/off dynamically)
[PROVE-IT 6] Ephemeral Protected Stream URL (Max 5 mins & No-Store): PASS (Signed URL with max 300s expiry, Content-Disposition: inline, Cache-Control: private, no-store)
[PROVE-IT 7] DRM Protected Download Forbidden (403 DRM_PROTECTED_MATERIAL): PASS (is_downloadable=False strictly blocks direct download)
[PROVE-IT 8] Authorized Material Download (is_downloadable=True): PASS (Returns signed attachment download URL and increments download_count)
[PROVE-IT 9] Certificate Eligibility Gate (< 100% Progress Returns 422): PASS (422 CERTIFICATE_NOT_ELIGIBLE with current vs required progress details)
[PROVE-IT 10] Active Refund Gate (403 REFUND_BLOCKED_CERTIFICATE): PASS (Active/requested refund locks certificate issuance)
[PROVE-IT 11] Vector Bengali Certificate Generation & Cryptographic Hash: PASS (CERT-YYYY-XXXXXX format, in-memory QR code SVG, gold seal, SHA-256 hash)
[PROVE-IT 12] Public Certificate Verification, PII Masking & Rate Limit: PASS (Returns masked name M***l I***m, validation badge VALID/REVOKED, never leaks phone/email, 30 req/min limit enforced)
[PROVE-IT 13] Bengali Font Conjuncts & Vector PDF Integrity: PASS (Local Hind Siliguri TTF fonts verified, conjuncts intact, %PDF-1.4 header & %%EOF footer verified)
```

---

## 📋 Phase 4 Definition of Done (DoD) Checklist
- [x] Django models `LiveClass`, `LiveClassAttendance` (`LiveAttendance`), and `Material` fully implemented and migrated in `apps/academics/models.py`.
- [x] Live Classroom module endpoints (`GET /courses/{slug}/live-classes`, `POST /courses/{slug}/live-classes`, `GET /live-classes/{id}`, `PATCH /live-classes/{id}`, `POST /live-classes/{id}/join`, `POST /live-classes/{id}/end`, `POST /live-classes/{id}/recording`) functional with enrollment validation and signed 10-minute session JWT tokens.
- [x] Attendance tracking engine recording student join time, leave time, and active duration in seconds upon class completion.
- [x] Material Universal Download Switch engine:
  - `GET /materials/{id}/view`: Ephemeral signed stream URL (max 5 minutes) with `Content-Disposition: inline` and `Cache-Control: private, no-store`.
  - `GET /materials/{id}/download`: Enforces `is_downloadable == True`. If false, immediately returns HTTP 403 `DRM_PROTECTED_MATERIAL`.
  - `PATCH /materials/{id}/toggle-downloadable`: Instructor/Admin toggle controlling DRM enforcement.
- [x] Frontend Next.js Clean DRM Viewer `apps/web/src/components/materials/CleanDrmViewer.tsx`:
  - HTML5 `<canvas>` rendering with zero obstructive watermarks.
  - Context menu disabled (`onContextMenu={(e) => e.preventDefault()}`).
  - Print protection: `@media print { #viewer-container { display: none !important; } }`.
  - Dynamic canvas wiping on `window.onbeforeprint` and keydown interception for `Ctrl+P`, `Ctrl+S`, `Cmd+P`, `F12`.
- [x] WeasyPrint & Vector Bengali Certificate Generator:
  - Local Google Font assets configured in `assets/fonts/` (`HindSiliguri-Regular.ttf`, `HindSiliguri-Bold.ttf`) ensuring 100% accurate Bengali conjunct rendering.
  - HTML/CSS template `certificate_template.html` featuring ornate vector border SVG, official PORASUNA gold seal, student name, and SHA-256 digital signature hash.
  - In-memory vector QR code generator (`core_platform/qr.py`) pointing to `https://porasuna.com/verify/{credential_id}`.
  - High-entropy credential ID generation: `CERT-YYYY-XXXXXX`.
  - Strict Eligibility Gate: Course progress must be 100%; otherwise returns HTTP 422 `CERTIFICATE_NOT_ELIGIBLE`.
  - Strict Refund Gate: Returns HTTP 403 `REFUND_BLOCKED_CERTIFICATE` if an active refund request exists.
- [x] Public Certificate Verification Engine:
  - Endpoints `GET /verify/{credential_id}` and `GET /api/v1/verify/{credential_id}`.
  - Rate limiting enforced at 30 requests/minute per client IP (`429 RATE_LIMIT_EXCEEDED`).
  - Privacy Guard: Returns masked student name (`M***l I***m` / `তা***দ`), course title, issue date, validation badge (`VALID` / `REVOKED`), and signature hash.
  - Never leaks student phone number, email address, or unauthenticated raw PDF download link.
- [x] TypeScript strictly checked with zero errors (`tsc --noEmit`).
- [x] 54/54 automated tests passing in test runner.

---

## 🛠️ Phase 5 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
..................................................................
----------------------------------------------------------------------
Ran 66 tests in 3.437s

OK
Destroying test database for alias 'default'...
Found 66 test(s).
System check identified no issues (0 silenced).

[PHASE 0, 1, 2, 3 & 4 TESTS 1-54]: All 54 Foundation, Schema, Identity, Learning & Materials Tests PASS
[PROVE-IT 1] Server Clock & Live Countdown Re-Sync (SEC-GATE-06): PASS
[PROVE-IT 2] Fixed Window vs Flexible Window Start Gate & Anti-Cheating Scrub: PASS
[PROVE-IT 3] Single Attempt Limit Enforcement (409 Conflict): PASS
[PROVE-IT 4] Late Entry Rule Truncation (Clamped to Live Window End): PASS
[PROVE-IT 5] Drop-Proof Monotonic Answer Sync & Sequence Gap Detection: PASS
[PROVE-IT 6] Fraud-Proof Speed Bonus Precision 0.0000531 (SEC-GATE-07): PASS
[PROVE-IT 7] Server-Authoritative Duration Calculation & Anti-Fraud Timing: PASS
[PROVE-IT 8] Idempotent Exam Submission Handling: PASS
[PROVE-IT 9] Auto-Grading Engine, Marks & Negative Deduction Invariant: PASS
[PROVE-IT 10] Sub-Second Redis Leaderboard & Micro-Point Tie-Breaking: PASS
[PROVE-IT 11] Printable Vector OMR Answer Sheet PDF Generation: PASS
[PROVE-IT 12] ARQ Bulk Evaluation Worker Async Task Execution: PASS
```

---

## 📋 Phase 5 Definition of Done (DoD) Checklist
- [x] Django models in `apps/exams/models.py` updated with `speed_bonus` (precision `max_digits=10, decimal_places=7`), `tie_break_score` (`max_digits=14, decimal_places=7`), and `attempt_number`.
- [x] Database migration `0003_alter_examsubmission_unique_together_and_more.py` successfully generated and applied.
- [x] Authoritative Server Clock & Countdown Re-Sync:
  - Endpoint `GET /api/v1/exams/{id}/time` returning server UTC timestamp, epoch ms, remaining seconds, and auto-submit flag (`SEC-GATE-06`).
- [x] Exam Window & Attempt Enforcement:
  - Endpoint `POST /api/v1/exams/{id}/start` enforcing fixed windows (`LIVE_CONTEST`) vs flexible windows (`MODEL_TEST`, `PRACTICE_QUIZ`).
  - Late Entry Rule strictly clamping late examinee deadlines to live window end.
  - Single attempt guard for `MODEL_TEST` and `LIVE_CONTEST` returning `409 ATTEMPT_ALREADY_EXISTS`.
  - Question options served with correct answers and explanations strictly scrubbed.
- [x] Drop-Proof Real-Time Answer Synchronization:
  - Endpoint `POST /api/v1/exams/{id}/answers` & `/sync` saving transient answers to Redis state.
  - Monotonic `seq_no` gap protection returning `409 SEQ_GAP` on dropped sequence numbers.
- [x] Fraud-Proof Speed Bonus & Asynchronous Submissions:
  - Endpoint `POST /api/v1/exams/{id}/submit` with mandatory `Idempotency-Key` and idempotent replay.
  - Disregards client duration; computes duration authoritatively via `NOW() - started_at`.
  - Exact speed bonus formula: `speed_bonus = max(0, round((1.0 - (time_taken / total_seconds)) * 0.0001, 7))`.
  - Proved `0.0000531` precision for 845s taken out of 1800s total duration (`SEC-GATE-07`).
  - Returns HTTP `202 Accepted` immediately with ARQ job tracking URL.
- [x] ARQ Evaluation Worker & Sub-Second Leaderboard:
  - Worker task `evaluate_exam_submission_task` in `workers/bulk_evaluation.py` auto-grading positive marks and negative mark deductions (`negative_mark_per_question`).
  - Bulk upsert into `student_answers` table.
  - Pushes scores to Redis Sorted Set `leaderboard:exam:{exam_id}` with micro-point tie-break scores.
  - Endpoint `GET /api/v1/exams/{id}/leaderboard` returning instantaneous merit ranking via `ZREVRANGE`.
- [x] Printable Vector OMR Answer Sheet PDF:
  - Endpoint `GET /api/v1/exams/{id}/omr-pdf` and `/omr` generating compliant `%PDF-1.4` vector sheets with 4 corner scanner alignment targets, candidate roll bubbles, and question bubble columns.
- [x] Next.js Frontend Exam Persistence & Runner:
  - IndexedDB persistence layer `apps/web/src/lib/storage/exam-indexeddb.ts` caching answers locally during mobile flakiness.
  - Interactive exam runner `apps/web/src/components/exam/ExamRunner.tsx` with 60s clock re-sync, countdown warning badge, drop-proof auto-sync, offline banner, and question palette.
  - TypeScript strictly checked with zero errors (`tsc --noEmit`).
- [x] k6 10,000 Concurrent Virtual Student Load Testing:
  - Script `tests/load/k6_exam_concurrency.js` simulating 10k VUs ramping over 2 minutes, drop-proof sync waves, and submission waves.
  - Enforces thresholds: error rate < 0.1%, p95 < 200ms, p99 < 500ms.
- [x] 66/66 automated tests passing in test runner.

---

## 🛠️ Phase 6 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
..............................................................................
----------------------------------------------------------------------
Ran 78 tests in 3.465s

OK
Destroying test database for alias 'default'...
Found 78 test(s).
System check identified no issues (0 silenced).

[PHASE 0-5 TESTS 1-66]: All 66 Core Platform, Schema, Identity, Learning, Materials & Exam Tests PASS
[PROVE-IT 1] Shipping Delivery Quote Calculator: PASS
[PROVE-IT 2] Ask-Parent 24-Hour Cryptographic HMAC Token (SEC-GATE-19): PASS
[PROVE-IT 3] Public Parent Payment Overview & Expiration Gate: PASS
[PROVE-IT 4] Coupon 15-Minute Reservation & Cleanup Lifecycle: PASS
[PROVE-IT 5] High-Value Installment Threshold Rules (SEC-GATE-11): PASS
[PROVE-IT 6] Production Sandbox Lockout (SEC-GATE-09): PASS
[PROVE-IT 7] bKash S2S Mandatory Re-Query & Atomic Fulfillment (SEC-GATE-08): PASS
[PROVE-IT 8] Strict Refund Condition 1 (48-Hour Time Limit): PASS
[PROVE-IT 9] Strict Refund Condition 2 (< 15% Watch Progress): PASS
[PROVE-IT 10] Strict Refund Condition 3 (Certificate Blocker): PASS
[PROVE-IT 11] Successful Refund Request & Enrollment Freeze: PASS
[PROVE-IT 12] Order Installment Schedule Query: PASS
```

---

## 📋 Phase 6 Definition of Done (DoD) Checklist
- [x] Django models in `apps/commerce/models.py` updated:
  - Added `paid_at = models.DateTimeField(null=True, blank=True)` to `Order`.
  - Database migration `0003_order_paid_at.py` generated and applied.
- [x] Shipping Quote Calculation & Physical Logistics:
  - Endpoints `POST /api/v1/cart/shipping-quote` & `POST /api/v1/checkout/shipping-quote`.
  - Implemented delivery zones: `DIGITAL_DELIVERY` (৳0.00), `INSIDE_DHAKA` (৳60.00), `OUTSIDE_DHAKA` (৳120.00).
- [x] Ask-Parent Checkout & Public Payment Landing (`SEC-GATE-19`):
  - Endpoints `POST /api/v1/orders/checkout/ask-parent` & `POST /api/v1/checkout/ask-parent`.
  - Generates 24-hour cryptographic HMAC token (`pr_tok_...`).
  - Dispatches SMS to parent with link `https://porasuna.com/pay/req/{token}`.
  - Endpoints `GET /api/v1/orders/parent-requests/{token}` & `GET /api/v1/pay/req/{token}`: Public parent payment landing page requiring zero authentication; returns HTTP 410 `PARENT_PAYMENT_LINK_EXPIRED` if expired (> 24 hours).
- [x] Coupon 15-Minute Reservation Lifecycle:
  - Endpoints `POST /api/v1/orders/coupons/validate` & `POST /api/v1/checkout/coupon/apply`.
  - Validates active status, total limit, per-user limit, min spend, and date range.
  - Creates `CouponReservation` with status `RESERVED` and 15-minute expiration window.
  - Background cleanup function `CommerceService.cleanup_expired_coupon_reservations()` marks expired holds as `EXPIRED`.
- [x] High-Value Installment Rules (`SEC-GATE-11`):
  - Strictly enforces order total >= ৳5,000 threshold for installment eligibility.
  - Rejects attempts on courses < ৳5,000 with HTTP 422 `INSTALLMENT_NOT_ELIGIBLE`.
  - Automatically calculates 2 or 3 installments with 30-day schedules and records in `order_installments`.
  - Endpoint `GET /api/v1/orders/{order_id}/installments` returns schedule and status.
- [x] Production Sandbox Lockout (`SEC-GATE-09`):
  - If server environment is production, passing bKash gateway URLs or keys containing "sandbox" immediately aborts with HTTP 403 `SANDBOX_IN_PROD`.
- [x] Mandatory bKash S2S Re-Query & Atomic Fulfillment (`SEC-GATE-08`):
  - Endpoints `POST /api/v1/payments/bkash/callback` and `GET /api/v1/payments/bkash/callback`.
  - Never trusts client or callback payload alone; re-queries bKash S2S endpoint passing `paymentID`.
  - Verifies `transactionStatus == "Completed"` and exact match of `amount` and currency `BDT`.
  - Under atomic database transaction: sets payment `PAID`, sets order `ORDER_PAID`, records `paid_at = NOW()`, activates student `CourseEnrollment` (`status = 'ACTIVE'`), converts reserved coupon to `REDEEMED`, and creates `CouponRedemption`.
- [x] Strict 3-Condition Refund Engine (`SEC-GATE-10`):
  - Endpoints `POST /api/v1/payments/refunds/request` and `POST /api/v1/refunds/request`.
  - Condition 1: Verify `NOW() - order.paid_at <= 48 HOURS`; returns HTTP 400 `REFUND_TIME_LIMIT_EXCEEDED` if exceeded.
  - Condition 2: Calculate total course topic watch progress for user; returns HTTP 400 `REFUND_WATCH_LIMIT_EXCEEDED` if >= 15%.
  - Condition 3: Check `certificates` table; returns HTTP 400 `REFUND_CERTIFICATE_ISSUED` if any active certificate exists.
  - When all 3 pass: commits `PaymentRefund` in `REQUESTED` status and immediately freezes `CourseEnrollment` (`status = 'FROZEN'`).
- [x] Idempotency & Rate Limiter Protection:
  - Idempotency middleware configured for financial checkout, parent checkout, installment pay, and refunds.
- [x] Automated Test Suite:
  - `tests/test_phase6.py` and `tests/commerce/test_bkash_and_refunds.py` verifying all 12 invariants.
  - All 78 tests across Phases 0–6 passing with 100% success rate (3.465s).
- [x] Frontend TypeScript verification:
  - Verified `porasuna.com/apps/web` with `tsc --noEmit` (0 errors).

---

## 🛠️ Phase 7 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
...........................................................................................
----------------------------------------------------------------------
Ran 91 tests in 3.522s

OK
Destroying test database for alias 'default'...
Found 91 test(s).
System check identified no issues (0 silenced).

[PHASE 0-6 TESTS 1-78]: All 78 Foundation, Schema, Identity, Learning, Materials, Exams & Commerce Tests PASS
[PROVE-IT 1] 8-Digit Chart of Accounts Hierarchy & Pre-seeds: PASS
[PROVE-IT 2] Double-Entry Balanced Voucher Invariant (SEC-GATE-12): PASS
[PROVE-IT 3] Posted Voucher Immutability Guard (SEC-GATE-13): PASS
[PROVE-IT 4] Maker != Checker Governance Separation Rule: PASS
[PROVE-IT 5] Accounting Period Closed Lock: PASS
[PROVE-IT 6] Automated Deferred Revenue Voucher on Paid Order: PASS
[PROVE-IT 7] Daily Straight-Line Revenue Recognition Task: PASS
[PROVE-IT 8] Teacher Royalty 70/30 Escrow Hold & Release: PASS
[PROVE-IT 9] bKash CSV Settlement Statement Parsing & Reconciliation: PASS
[PROVE-IT 10] bKash CSV Discrepancy Detection & Audit Report: PASS
[PROVE-IT 11] Student Drive Submission Hardened SSRF Guard (SEC-GATE-14): PASS
[PROVE-IT 12] Authorized Drive Submission & Immutable R2 Snapshot: PASS
[PROVE-IT 13] Teacher Split-Screen Rubric Grading API: PASS
```

---

## 📋 Phase 7 Definition of Done (DoD) Checklist
- [x] 8-Digit Chart of Accounts & General Ledger Engine:
  - Models in `apps/finance/models.py`: `ChartOfAccount`, `AccountingPeriod`, `JournalVoucher`, `JournalItem`, `SettlementBatch`, `FrozenEarning`, `TeacherPayout`.
  - Aliases defined: `JournalVoucherEntry = JournalItem`, `TeacherRoyalty = FrozenEarning`.
  - Pre-seeded 8-digit standard Chart of Accounts across 5 categories: `10101000` (Operational Bank), `10102000` (bKash Clearing), `10215101` (bKash PGW Clearing), `20101000` (Deferred Revenue), `20103000` (Teacher Royalties), `30101000` (Retained Earnings), `40101000` (Earned Revenue), `40109000` (Discounts), `50101000` (PGW Fee).
- [x] Double-Entry Balanced Invariant (`SEC-GATE-12`):
  - Model validation and service level enforcement ensuring `sum(Debit) == sum(Credit)` to 2 decimal places.
  - Unbalanced vouchers rejected with HTTP 422 `VOUCHER_UNBALANCED`.
- [x] Posted Voucher Immutability Guard (`SEC-GATE-13`):
  - Invariant: Updates, modifications, or deletions strictly forbidden on vouchers marked `is_posted = true` or `status = 'POSTED'`.
  - Rejects attempts with HTTP 409 `VOUCHER_IMMUTABLE`.
- [x] Maker != Checker Governance Separation Rule:
  - Voucher preparer (`created_by`) cannot self-approve (`approved_by`).
  - Self-approval attempt rejected with HTTP 403 `MAKER_CANNOT_BE_CHECKER`.
- [x] Accounting Period Closed Lock:
  - Once a monthly period is marked `is_closed = True`, new voucher postings are rejected with HTTP 423 `PERIOD_CLOSED`.
- [x] Automated Payment Vouchers & Daily Revenue Recognition:
  - When an order transitions to `ORDER_PAID`, automatically creates balanced deferred revenue voucher:
    `DR 10102000` (bKash Clearing), `DR 50101000` (Gateway Fee), `CR 20101000` (Deferred Course Revenue).
  - ARQ cron task `recognize_daily_course_revenue`: Straight-line daily amortization from Deferred Revenue (`20101000`) to Earned Revenue (`40101000`).
  - Teacher royalty escrow: Holds 70/30 split in `IN_ESCROW` status until `order.paid_at + 48 HOURS`; releases past the window via `release_eligible_escrow_royalties()`.
- [x] bKash CSV Settlement & Reconciliation:
  - Endpoints `POST /api/v1/finance/settlements/upload-csv` & `upload`.
  - Parses official bKash Merchant CSV statements, matches TrxIDs against database, validates gross/fee/net parity, and generates discrepancy audit report.
- [x] Student Drive Submission with Hardened SSRF Guard (`SEC-GATE-14`):
  - Endpoints `POST /api/v1/assignments/{id}/submit` & `/courses/assignments/{id}/submit`.
  - Hostname allowlist: Must be `drive.google.com` or `docs.google.com`.
  - DNS pre-resolution: Resolves hostname and strictly blocks loopback (`127.0.0.1`), RFC 1918 private subnets (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), and AWS metadata IP (`169.254.169.254`). Rejects with HTTP 400 `SSRF_ATTEMPT_BLOCKED`.
  - In-memory immutable snapshot: Downloads PDF in memory, creates snapshot in Cloudflare R2 bucket (`assignments/{sub_id}.pdf`), and records SHA-256 cryptographic hash.
- [x] Teacher Split-Screen Grading Workspace:
  - Next.js component `apps/web/src/components/assignment/SplitScreenGrading.tsx` featuring left-column document canvas viewer and right-column rubric grading panel.
  - Endpoints `POST /api/v1/admin/assignments/grade/{sub_id}` and `GET /api/v1/instructor/assignments/{id}/submissions/{sub_id}`.
  - Stores rubric breakdown, calculated total marks, and qualitative feedback.
- [x] Automated Test Suite & Coverage:
  - `tests/test_phase7.py` and `tests/finance/test_double_entry_and_ssrf.py` verifying all 13 invariants.
  - All 91 tests across Phases 0–7 passing with 100% success rate (3.522s).
- [x] Frontend TypeScript verification:
  - Verified `porasuna.com/apps/web` with `tsc --noEmit` (0 errors).

---

## 🛠️ Phase 8 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
........................................................................................................
----------------------------------------------------------------------
Ran 104 tests in 3.766s

OK
Destroying test database for alias 'default'...
Found 104 test(s).
System check identified no issues (0 silenced).

[PHASE 0-7 TESTS 1-91]: All 91 Core Platform, Schema, Identity, Learning, Materials, Exams, Commerce & Finance Tests PASS
[PROVE-IT 1] Affiliate Registration & Unique Code: PASS
[PROVE-IT 2] 30-Day Referral Cookie Middleware Tracking: PASS
[PROVE-IT 3] Order Checkout Referral Attribution & 48h Escrow: PASS
[PROVE-IT 4] Self-Referral Prevention Guard: PASS
[PROVE-IT 5] Escrow Maturation & Commission Availability (48h Window): PASS
[PROVE-IT 6] Affiliate Payout Request & Balanced Double-Entry Voucher: PASS
[PROVE-IT 7] Meta CAPI SHA-256 Hashing & Deduplication (SEC-GATE-17): PASS
[PROVE-IT 8] Parent Portal Dashboard & Linked Children: PASS
[PROVE-IT 9] Parent Portal Student Progress Breakdown: PASS
[PROVE-IT 10] Friday 4:00 PM BST Parent SMS Digest Compilation: PASS
[PROVE-IT 11] Omnichannel Notifications & Delivery Audit Log: PASS
[PROVE-IT 12] Server-Sent Events (SSE) Live Stream: PASS
[PROVE-IT 13] Dedicated Isolated ARQ Worker Queues Topology: PASS
```

---

## 📋 Phase 8 Definition of Done (DoD) Checklist
- [x] Affiliate Marketing & 30-Day Cookie Attribution Engine:
  - Django models in `apps/commerce/models.py`: `Affiliate`, `AffiliateReferral`, `AffiliatePayout`.
  - Middleware `ReferralCookieMiddleware` in `core_platform/middleware.py`: intercepts `?ref=CODE`, validates format, sets 30-day cookie `porasuna_ref` (`max_age=2592000`, `httponly=True`, `samesite='Lax'`), and attaches `request.referral_code`.
  - Checkout Integration: When order is placed with referral code or cookie, automatically credits 10% commission in `PENDING_ESCROW` status.
  - Self-referral prevention guard verified: Buyers cannot use their own referral code.
  - Escrow maturation lifecycle: Commissions are held during the 48-hour course refund window; `release_matured_escrows()` transitions eligible escrows to `AVAILABLE` balance.
  - Balanced double-entry payout voucher: `POST /api/v1/affiliates/payouts/request` posts balanced accounting voucher (`DR 20105000` Affiliate Commissions Payable / `CR 10102000` bKash Clearing Account, $\sum Debit == \sum Credit$), marks referrals `PAID`, and dispatches `AffiliatePayout`.
- [x] Meta Conversions API (CAPI) Integration (`SEC-GATE-17`):
  - Service `MetaCapiService` in `apps/analytics/services.py`:
    - Dispatches `Purchase`, `AddToCart`, and `InitiateCheckout` server-to-server to Meta Graph API.
    - Normalizes phone numbers with `+880` prefix and generates SHA-256 hash. Lowercases email and generates SHA-256 hash.
    - Passes `event_id = str(order.uuid)` (or `str(order.id)`) guaranteeing 100% deduplication with client-side Meta Pixel (`SEC-GATE-17`).
    - Persists audit records in `marketing_events` table (`apps/analytics/models.py`).
    - Endpoints `POST /api/v1/analytics/capi/event`, `POST /api/v1/marketing/events`, and `GET /api/v1/marketing/roas`.
- [x] Parent Portal & Friday 4:00 PM BST Automated SMS Digest:
  - Models: `ParentStudent` and alias `ParentProfile` in `apps/users_auth/models.py`.
  - Endpoints: `GET /api/v1/parent/dashboard`, `GET /api/v1/parent/children`, `GET /api/v1/parent/student/{id}/progress`, `GET /api/v1/parent/children/{id}/attendance`, `GET /api/v1/parent/children/{id}/exams`, `GET /api/v1/parent/children/{id}/payments`.
  - Weekly Digest Aggregator: `compile_parent_sms(student_id)` aggregates weekly watch hours, exam count, and average score %.
  - Concise Bengali template: `"অভিভাবক মহোদয়, এই সপ্তাহে আপনার সন্তান [নাম] [X]টি পরীক্ষায় অংশ নিয়ে গড় [Y]% নম্বর পেয়েছে এবং [Z] ঘণ্টা ক্লাস করেছে। বিস্তারিত: porasuna.com/parent"`.
  - ARQ Cron Task: `send_weekly_parent_sms_digest` scheduled every Friday at 16:00 BST dispatches SMS to all verified guardians and logs delivery in `NotificationDeliveryLog`.
- [x] Omnichannel Notification Engine & Server-Sent Events (SSE):
  - Bangladeshi Telecom SMS Gateway client `SmsGatewayClient` in `apps/notifications/services.py` with retry logic and DLR logging.
  - Firebase Cloud Messaging client `FcmPushClient` for Web and Android push alerts.
  - Notification dispatcher `NotificationService` respecting student and guardian `NotificationPreference`.
  - Endpoints: `GET /api/v1/notifications`, `PATCH /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all`, `POST /api/v1/notifications/push-subscriptions`, `POST /api/v1/admin/notifications/broadcast`, `GET /api/v1/admin/notifications/delivery-logs`.
  - Server-Sent Events live stream endpoint `GET /notifications/stream` and `/api/v1/notifications/stream` (`Content-Type: text/event-stream`) streaming initial connection handshake, unread alerts, and keep-alive pings.
  - 4 Dedicated Isolated ARQ Queues configured in `workers/notification_workers.py`: `queue_sms`, `queue_push`, `queue_email`, `queue_default`.
- [x] Automated Test Suite & Coverage:
  - `tests/test_phase8.py` and `tests/notifications/test_affiliates_and_notifications.py` verifying all 13 Phase 8 invariants.
  - All 104 tests across Phases 0–8 passing with 100% success rate (3.766s).
- [x] Frontend TypeScript verification:
  - Verified `porasuna.com/apps/web` with `tsc --noEmit` (0 errors).

---

## 🛠️ Phase 9 Real Execution Evidence Log

Execution Command:
```powershell
python "e:\PORASUNA\porasuna.com\apps\api\manage.py" test tests
```

Execution Output:
```text
Creating test database for alias 'default'...
................................................................................................................................
----------------------------------------------------------------------
Ran 128 tests in 4.729s

OK
Destroying test database for alias 'default'...
Found 128 test(s).
System check identified no issues (0 silenced).

[PHASE 0-8 TESTS 1-104]: All 104 Core Platform, Schema, Identity, Learning, Materials, Exams, Commerce, Finance, and Notifications Tests PASS
[PROVE-IT 1] Remote Config Default Generation: PASS
[PROVE-IT 2] Remote Config HTTP 304 ETag Caching (SEC-GATE-18): PASS
[PROVE-IT 3] Admin Remote Config Mutation & New ETag: PASS
[PROVE-IT 4] Deep Production Health Check (SEC-GATE-20): PASS

Master 20 Automated Security Gates Suite (tests/security/test_all_security_gates.py):
[SEC-GATE-01 PASS] Argon2id Password Hashing Format: Verified.
[SEC-GATE-02 PASS] 2-Device Concurrency Lock Enforcement (409 on 3rd device): Verified.
[SEC-GATE-03 PASS] Zero Student Lockout Policy (IP Throttled, Student Active): Verified.
[SEC-GATE-04 PASS] Signed Video Token Expiration Gate: Verified.
[SEC-GATE-05 PASS] Clean DRM Viewer Print Protection & Zero Watermark: Verified.
[SEC-GATE-06 PASS] Exam Server Clock Sync & Anti-Tamper Timing: Verified.
[SEC-GATE-07 PASS] Speed Bonus Numerical Precision (0.0000531): Verified.
[SEC-GATE-08 PASS] bKash S2S Mandatory Re-Query & Atomic Fulfillment: Verified.
[SEC-GATE-09 PASS] Production Sandbox Lockout (403 SANDBOX_IN_PROD): Verified.
[SEC-GATE-10 PASS] Strict 3-Condition Refund Verification: Verified.
[SEC-GATE-11 PASS] High-Value Installment Threshold Rules (Min ৳5,000): Verified.
[SEC-GATE-12 PASS] Double-Entry Balanced Voucher Invariant (Debit == Credit): Verified.
[SEC-GATE-13 PASS] Posted Voucher Immutability Guard: Verified.
[SEC-GATE-14 PASS] Student Drive Submission SSRF Guard: Verified.
[SEC-GATE-15 PASS] WeasyPrint Bengali Vector Font Conjuncts: Verified.
[SEC-GATE-16 PASS] Public Certificate PII Masking (Masked Name): Verified.
[SEC-GATE-17 PASS] Meta CAPI Server Deduplication (event_id == order.uuid): Verified.
[SEC-GATE-18 PASS] Remote Config HTTP 304 ETag Caching: Verified.
[SEC-GATE-19 PASS] Ask-Parent 24-Hour Signed Cryptographic HMAC Token: Verified.
[SEC-GATE-20 PASS] Deep Production Health Check (DB, Redis, Storage): Verified.
```

---

## 📋 Phase 9 Definition of Done (DoD) Checklist
- [x] Central Remote Config & HTTP 304 ETag Caching (`SEC-GATE-18`):
  - Models: `RemoteConfig` and `AppReleaseVersion` in `apps/cms/models.py`. Migration `cms.0003_appreleaseversion_remoteconfig`.
  - Service: `RemoteConfigService` in `apps/cms/services.py` calculating SHA-256 / MD5 ETag from config attributes.
  - Endpoints: `GET /config/remote` and `GET /api/v1/config/remote` (Public) with HTTP 304 Not Modified caching on matching `If-None-Match`.
  - Endpoint: `POST /api/v1/admin/config/remote` (Super Admin) for updating maintenance mode, minimum supported app version, latest release version, force update notices, and theme color tokens.
- [x] Serwist Progressive Web App (PWA) & Offline Buffering:
  - Configuration: `apps/web/public/manifest.json` with Bengali metadata, standalone display, and emerald green (`#1B5E20`) / gold (`#FF8F00`) theme tokens.
  - Next.js root layout metadata: theme-color meta tag, manifest link, apple-touch-icon.
  - Service Worker: `apps/web/public/sw.js` with Cache First strategy for fonts and static assets, Network First with fallback for navigation.
  - Offline Exam Buffer Adapter: `apps/web/src/lib/pwa/offlineExamBuffer.ts` with IndexedDB persistence for questions, answer queue with monotonic sequence numbers, and background sync retry.
  - Client Registration: `apps/web/src/lib/pwa/serviceWorkerRegistration.ts`.
- [x] Coolify Production 7-Locked Containers Docker Orchestration:
  - Orchestration file: `docker-compose.prod.yml` and `porasuna.com/docker-compose.prod.yml` locking the 7 containers:
    1. `caddy` (Let's Encrypt TLS, HTTP/3 QUIC, security headers, reverse proxy).
    2. `frontend` (Next.js 15 Node SSR, port 3000).
    3. `api` (Django ASGI / Uvicorn 4-worker cluster, port 8000).
    4. `worker` (Python ARQ background processor for notifications, SMS, outbox).
    5. `pdf-worker` (WeasyPrint isolated container for certificates and OMR sheets).
    6. `db` (PostgreSQL 16 Alpine with persistent volume and health check).
    7. `redis` (Redis 7 Alpine with persistent AOF mode and volatile-lru caching).
  - Production Caddyfile: `deploy/caddy/Caddyfile` with HTTP/3, automatic Let's Encrypt TLS for `porasuna.com`, HSTS, X-Frame-Options, X-Content-Type-Options, unbuffered SSE reverse proxying for `/notifications/stream`.
  - Deep Production Health Check: `GET /health/ready` and `GET /api/v1/health/ready` probing Database, Redis, and Storage, returning `{"status": "healthy", "database": "connected", "redis": "connected", "storage": "connected"}` (`SEC-GATE-20`).
- [x] 20 Automated Security Gates 100% Verification:
  - Master test suite: `porasuna.com/apps/api/tests/security/test_all_security_gates.py`.
  - Verified 100% PASS on all 20 Security Gates (`SEC-GATE-01` through `SEC-GATE-20`).
- [x] Post-Launch Stage G Technical Blueprints & Architecture:
  - Comprehensive documentation: `docs/stage-g-blueprints.md` and `porasuna.com/docs/stage-g-blueprints.md`.
  - Blueprints for G1 (Learning Passport & XP Economy), G2 (Goal-Based Course Finder), G3 (Smart Study Planner), G4 (PORASUNA Bondhu AI with Gemini 1.5 Flash), G5 (Flutter Mobile App Architecture), and Stage G Django migration template.
- [x] Frontend TypeScript verification:
  - Verified `porasuna.com/apps/web` with `npx tsc --noEmit` (0 errors).
- [x] Consolidated Automated Test Suite:
  - All 128 tests across Phase 0 to Phase 9 and all 20 Security Gates pass with 100% success rate (`Ran 128 tests in 4.729s`, `OK`).

---

## PORASUNA Mobile Application — Phase Progress

> **Isolated Mobile Workspace:** `E:\PORASUNA\porasuna app\`  
> **Single Source of Truth Backend:** `E:\PORASUNA\porasuna.com\apps\api\` (`/api/v1/*`) — Unified database & business logic preserved.

### Phase 0 — Complete Repository Audit & Mobile Blueprint
- [x] Reconciled live codebase (`54` models across 5 Django apps, `40` migrations, `308` unique paths / `378` OpenAPI operations) against `docs/reconstruction/` and Next.js storefront/reader (`apps/web/`).
- [x] Created mobile blueprint and 9 technical audit documents under `E:\PORASUNA\porasuna app\` (`PORASUNA_MOBILE_AUDIT_AND_ARCHITECTURE.md`, `finale prompt.md`, `docs/mobile/MOBILE_*.md`).

### Phase 1 — Mobile Architecture, Foundation & Header Readiness
- [x] **Toolchain Setup:** Installed Flutter `3.50.3` (`Dart 3.14.3`) at `C:\src\flutter`, configured Android SDK (`C:\Users\hi\AppData\Local\Android\Sdk`) + Android Studio JBR OpenJDK `25.0.4.1`, and installed NDK `28.2.13676358`, Build-Tools `36.0.0`, Platforms `35`/`36`, and CMake `3.22.1`. (iOS compilation noted as requiring macOS + Xcode.)
- [x] **Backward-Compatible Backend Readiness (`apps/api`):**
  - Updated `apps/users_auth/routers/shared.py:get_client_device_name` to honor `X-Device-Name` (stripped, clamped to 128 chars) with existing `HTTP_USER_AGENT` fallback.
  - Added `X-Device-Name` to `SimpleCorsMiddleware._ALLOW_HEADERS` (`apps/core_platform/middleware.py`).
  - Added tests: `MobileDeviceNameHeaderReadinessTestCase` (`apps/users_auth/tests.py`) and `MobileCorsHeadersTestCase` (`apps/core_platform/tests.py`).
- [x] **Flutter Mobile Foundation (`E:\PORASUNA\porasuna app\`):**
  - Flavor/env configuration via `--dart-define=APP_ENV` & `--dart-define=API_BASE_URL` with strict HTTPS validation in `prod` and zero hardcoded production secrets (`lib/core/config/app_config.dart`).
  - Design system aligned with `apps/web` (`#0B836C` / `#075E59` emerald, Light/Dark Material 3 themes, bundled `HindSiliguri` 400–700 fonts, `bn`/`en` switcher, Bangladeshi/South Asian `৳` BDT & Bengali numeral formatters).
  - `GoRouter` navigation shell (`Home`, `Catalog`, `Library`, `Profile` tabs + deep-link route stubs for `/login`, `/cart`, `/orders`, `/devices`, `/ebooks/:slug`, `/combos/:slug`, `/ref/:code`, `/read/:id`).
  - Security & Identity layer: `flutter_secure_storage` token/device vault + stable 64-char hex `X-Device-Fingerprint` generator (`fp_default_fallback_hash` blocked) + `X-Device-Name`/`device_type` resolver (`lib/core/security/device_identity.dart`).
  - `Dio` HTTP client (`lib/core/network/dio_client.dart`): standard `{success, data, meta}` / `PorasunaApiException` (`409 DEVICE_LIMIT_EXCEEDED`, `428 TOTP_REQUIRED`, etc.), security/request headers, UUIDv4 `Idempotency-Key` auto-attachment on financial mutations (preserved across 401 retries), and single-flight `Completer<String?>` 401 refresh lock.
  - `Drift` (`sqlite3`) relational local DB (`lib/core/storage/app_database.dart` + generated `app_database.g.dart`) for catalog cache, encrypted book manifests, offline sync queue, and preferences.
- [x] **Phase 1 Verification Gates:**
  - Backend: `python manage.py test apps --settings=config.settings.test --verbosity=1` (`Ran 175 tests in 33.202s`, `OK`) & `manage.py check` (0 issues).
  - Web: `npm run test:unit` (`4/4 pass`), `npx tsc --noEmit` (0 errors).
  - Mobile: `flutter analyze` (0 issues), `flutter test` (13/13 passed), `flutter build apk --debug` (`build\app\outputs\flutter-apk\app-debug.apk` built cleanly).

### Phase 2 — Authentication, Smart 2-Device Lock, Sessions & Profile
- [x] **Backward-Compatible Backend Enhancements (`apps/users_auth`):**
  - Added `PATCH /api/v1/auth/me` (`UpdateProfileSchema`, `AuthService.update_profile`, shared `_serialize_user_profile`) allowing validated updates to `first_name`, `last_name`, `curriculum_type`, and `grade_level` with `AuditLog(action="PROFILE_UPDATE")`.
  - Added optional `device_type` on `DeviceSwapSchema` (`POST /api/v1/auth/device-challenge/swap`) normalized via `normalize_device_type` against `UserDevice.DEVICE_TYPES` (`WEB`, `ANDROID`, `IOS`), defaulting to the pending login token's `device_type`.
  - Supported comma-separated `GOOGLE_OAUTH_CLIENT_ID` allowlists in `AuthService.social_login` (`parse_allowed_google_client_ids`) and exposed `google_client_ids` on `GET /api/v1/auth/social/config` while keeping single-ID `google_client_id` compatibility for web.
  - Added `Phase2MobileAuthEnhancementsTestCase` in `apps/users_auth/tests.py` covering `PATCH /auth/me`, cross-platform Web + Android + iOS `409` device lock swap + evicted token revocation, and multi-client Google OAuth validation.
- [x] **Mobile Auth, Security, Device Lock & Profile (`E:\PORASUNA\porasuna app\`):**
  - Added `google_sign_in 7.2.0`, `flutter_facebook_auth 7.3.3` (with AGP 9 `resValues` + `--dart-define` Meta resource placeholders and `url_launcher 6.3.3` for `tel:01570263959` & `otpauth://`).
  - Implemented `PorasunaValidators` (`+8801[3-9]\d{8}`, password rules), `AuthRepository`, `NativeSocialOAuthBridge`, `VaultPurgeService` (purges tokens, offline vault keys/files, and Drift user-scoped state while preserving hardware device fingerprint), and `AuthController` (`authControllerProvider` + `GoRouter` guards).
  - Implemented UI screens & sheets: `LoginScreen` (Password, `LOGIN` OTP grant, `428 TOTP_REQUIRED` dialog, dynamic Google/Facebook buttons via `/auth/social/config`), `RegisterScreen` (with live password rules + `REGISTRATION` OTP challenge sheet), `DeviceSwapSheet` (`409 DEVICE_LIMIT_EXCEEDED` + `403 DEVICE_SWAP_MONTHLY_LIMIT` support call `01570263959`), `ForgotPasswordScreen` (3-step OTP + resend cooldown + reset), `ProfileScreen` (`GET`/`PATCH /auth/me`, `/me/phone`, `/change-password` token rotation, staff TOTP 2FA `/auth/2fa/*`, Logout/Logout All), and `DevicesAndSessionsScreen` (`/auth/devices*`, `/auth/sessions*`, `/auth/logout-others`).
- [x] **Phase 2 Verification Gates:**
  - Backend: `python manage.py test apps --settings=config.settings.test --verbosity=1` (`Ran 178 tests in 30.588s`, `OK`).
  - Web: `npm run test:unit` (`4/4 pass`), `npx tsc --noEmit` (`0` errors).
  - Mobile: `flutter analyze` (`0` issues), `flutter test -r expanded` (`21/21` passed), `flutter build apk --debug` (`app-debug.apk` built cleanly, `212,392,508` bytes).

### Phase 3 — Storefront, Discovery, Catalog, Combos, Cart & Student Library
- [x] **Core Media & Transport Readiness (`E:\PORASUNA\porasuna app\`):**
  - Updated `PorasunaFormatters.resolveMediaUrl` / `resolveCoverImageUrl` (`lib/core/utils/formatters.dart`) to mirror `apps/web/src/lib/utils.ts` (rewrites Google Drive `/file/d/{id}` and `?id={id}` sharing URLs to `https://drive.google.com/thumbnail?id={id}&sz=w800`, resolves relative `/media/...` & `/api/...` paths against `apiOrigin`, and blocks `javascript:`/`data:` URIs).
  - Added `PorasunaApiClient.getRawBytes` (`lib/core/network/dio_client.dart`) for raw binary/HTML sample stream retrieval (`/ebooks/{id}/sample-stream`).
  - Added `pdfrx 3.7.1` and `webview_flutter 4.14.1` (AGP `9.3.1`-compatible HTML + PDF sample rendering), extended `PorasunaStrings` (`bn`/`en` Phase 3 strings), and added cart count badge shortcut on `PorasunaShellScaffold`.
- [x] **Storefront CMS, Catalog, Combos, Cart & Library Modules:**
  - Storefront CMS (`lib/features/storefront/`): `StorefrontRepository`, `StorefrontHomeController`, `StorefrontHomeScreen` consuming `GET /public/settings` & `GET /public/testimonials` (scheduled/dismissible `frontend_announcements` banner persisted in Drift, `PageView` `frontend_hero_slides`, `grade_cards`, `frontend_stats_counters`, popular e-books, active combos, approved student testimonials, helpline call shortcut `tel:`).
  - Catalog, Combos & Sample Preview (`lib/features/catalog/`): `CatalogRepository` (with Drift `CachedCatalogItems` offline fallback), `CatalogController` (`/categories`, `/authors`, `/ebooks` search & client sort `newest`/`popular`/`price_asc`/`price_desc`/`free`), `CatalogScreen`, `CombosScreen`, `EbookDetailScreen`, `ComboDetailScreen`, and watermark-free `SamplePreviewScreen` (`SampleStreamPayload.fromRaw` detecting `%PDF` magic bytes vs HTML fallback card).
  - Cart & Library (`lib/features/cart/` & `lib/features/library/`): `CartRepository`/`CartController`/`CartScreen` (`/cart`, `POST /cart/items`, `DELETE /cart/items/{ebook_id}`, `ALREADY_ENTITLED`/`ITEM_ALREADY_IN_CART` handling, `0.00` BDT instant unlock via `POST /checkout` `promo_free` with `Idempotency-Key`, Phase 5 notice for paid gateways) and `LibraryRepository`/`LibraryController`/`LibraryScreen` (`/library`, reading progress bars, `is_download_allowed` badges, `/read/:id` launch, live `entitledEbookIdsProvider`).
- [x] **Zero Backend/Web Regression:** Existing Django REST endpoints (`/public/settings`, `/public/testimonials`, `/categories`, `/authors`, `/ebooks*`, `/combos*`, `/library`, `/cart*`, free `/checkout`) reused directly without separate databases or payment ledgers.
- [x] **Phase 3 Verification Gates:**
  - Backend: `python manage.py test apps --settings=config.settings.test --verbosity=1` (`Ran 178 tests in 37.481s`, `OK`; `System check identified no issues`).
  - Web: `npm run test:unit` (`4/4 pass`), `npx tsc --noEmit` (`0` errors).
  - Mobile: `flutter analyze` (`0` issues), `flutter test -r expanded` (`30/30` passed), `flutter build apk --debug` (`app-debug.apk` built cleanly, `256,990,151` bytes).

### Phase 4 — Advanced E-Book Reader, AES-256-GCM DRM, TTS & Core Offline Vault
- [x] **Cryptographic Delivery & Background Isolate Decryption (`lib/features/reader/data/drm_crypto_service.dart`):**
  - Added `cryptography 2.9.0`, `crypto 3.0.8`, `just_audio 0.10.6`, and `flutter_tts 4.2.5`.
  - Implemented `ReaderRepository` (`acquireReadToken`, `fetchCipherEnvelope`, `fetchAndDecryptOnlineBook`, `fetchGatedDownloadBytes`) parsing live `GET /api/v1/ebooks/{id}/read-token` (`stream_token`, `cipher_key`, `cipher_stream_url`, `stream_url`, `file_format`, `file_id`, `is_downloadable`) and `/cipher-stream`.
  - Verified AAD (`{ebook_id}:{file_id}:{fp}`) and SHA-256 integrity inside background Dart Isolates (`Isolate.run`), keeping zero plaintext temp files on disk and enforcing 100% watermark-free display.
- [x] **Dual-Format Protected Reader & OS Screen Shield:**
  - **PDF Reader (`lib/features/reader/presentation/protected_pdf_viewer.dart`):** Renders decrypted `Uint8List` purely in PDFium RAM (`PdfViewer.data` / `PdfDocument.openData`), with dark-invert `ColorFiltered`, fit-width toggle, outline TOC drawer, page thumbnails grid, in-book text search, and `RoughPenScratchpadOverlay`.
  - **HTML Reader (`lib/features/reader/presentation/protected_html_viewer.dart`):** Injects `porasuna-render-bridge` into in-memory HTML supporting `.pagedjs_page` / `.pagedjs_pages` pagination & `#MJX-SVG-global-cache` MathJax SVG scaling, 3 themes (`dark`, `light`, `sepia`), typography/reflow/margin CSS injection, in-book search, and disabled copy/context-menu/print/external URL navigation.
  - **OS Screen Shield:** Implemented Android `WindowManager.LayoutParams.FLAG_SECURE` channel in `android/app/src/main/kotlin/com/porasuna/porasuna_mobile/MainActivity.kt`, iOS capture/recording/background blackout event bridge (`UIScreen.capturedDidChangeNotification`, `userDidTakeScreenshotNotification`, `willResignActiveNotification`) in `ios/Runner/AppDelegate.swift`, and Flutter `ScreenShieldService` + full-screen privacy curtain in `ProtectedReaderScreen`.
- [x] **Encrypted Offline Vault, Cloud Sync & Bilingual TTS:**
  - Implemented `OfflineVaultService` wrapping a random 256-bit vault key in OS Keystore/Keychain (`flutter_secure_storage`), writing `[12B IV][CT][16B TAG]` AES-256-GCM `.enc` blobs (`AAD = userId:ebookId:fileId:fp`) in `AppSupportDirectory/porasuna_vault/`, and purging revoked books when `LibraryController.refresh()` reconciles entitlements.
  - Implemented bi-directional progress sync (`/ebooks/{id}/progress` with `X-Device-Name`, 15s debounce + exit flush + Drift sync queue fallback), bookmarks (`/bookmarks*`), study notes/highlights/flashcards (`/study-notes*`), study heartbeat & streak (`/study-heartbeat`, `/study-stats`), and profile reader preferences (`/reader/preferences`).
  - Implemented `ReaderTtsService` streaming `POST /ebooks/{id}/tts` (`audio/mpeg`) from RAM via `just_audio` with automatic `flutter_tts` (`bn-BD` / `en-US`) offline/503 fallback and `POST /ebooks/{id}/tts/prepare-mode` Teacher/Dialogue/Revision presentation cards.
  - Implemented gated clean download strictly when `is_downloadable == true` (`GET /read-stream?download=true`).
- [x] **Phase 4 Verification Gates:**
  - Backend: `python manage.py test apps --settings=config.settings.test --verbosity=1` (`Ran 178 tests in 39.058s`, `OK`; `System check identified no issues`).
  - Web: `npm run test:unit` (`4/4 pass`), `npx tsc --noEmit` (`0` errors).
  - Mobile: `flutter analyze` (`0` issues), `flutter test -r expanded` (`36/36` passed, including real AES-256-GCM vector cross-check generated from `apps/ebooks/crypto_drm.py`), `flutter build apk --debug` (`app-debug.apk` built cleanly, `257,836,009` bytes).

### Phase 5 — Payments (bKash, 4-Channel MFS/QR), Coupons, Orders, Invoices & Accounting Integration
- [x] **Backward-Compatible Backend Enrichment (`apps/commerce`):**
  - Extracted shared `_serialize_primary_order_payment` and `_serialize_customer_order_items` (resolving cover media URLs via `resolve_media_url`) in `apps/commerce/api.py`.
  - Enriched `GET /api/v1/orders/{order_id}` (`get_order_endpoint`) backward-compatibly with `receipt_status`, `combo_id`, `combo_title`, `payment`, `refunded_amount`, and `refunds[]` while preserving `invoice_number`, `transaction_id`, `payment_gateway`, and all existing fields.
  - Added `Phase5MobileOrderEnrichmentTestCase` in `apps/commerce/tests.py` verifying `merchant_bkash` checkout, admin approval, entitlement creation, balanced double-entry `JournalLine` entries (`debit == credit`), and `GET /orders/{id}` refund exposure.
- [x] **Mobile Commerce, Payment Gateways, Orders & Invoices (`E:\PORASUNA\porasuna app\`):**
  - Fixed `PorasunaApiClient.getRawBytes` & `postRawBytes` header merging in `lib/core/network/dio_client.dart` (`'Accept': '*/*'` before caller headers) so explicit `Accept: text/html` requests pass through cleanly to `GET /orders/{order_id}/invoice`.
  - Ported `apps/web/src/lib/payment-config.ts` rules into `lib/features/commerce/domain/commerce_models.dart` (`PaymentGatewayConfig`, `ManualProviderChoice` isolating `manual_bkash`, `merchant_bkash`, `manual_nagad`, `merchant_nagad`, and `officialPaymentSupportPhone = '01570263959'`), suppressing unconfigured Online Nagad cleanly.
  - Implemented `CommerceRepository` & Riverpod providers (`lib/features/commerce/data/commerce_repository.dart`, `lib/features/commerce/presentation/commerce_controller.dart`) across `/public/settings`, `/public/payment-qr/{qr_id}`, `/coupons/apply`, `/checkout`, `/checkout/combo`, `/checkout/bkash/create-payment`, `/checkout/bkash/callback`, `/checkout/manual`, `/orders`, `/orders/{id}`, and `/orders/{id}/invoice` (JSON + HTML).
  - Implemented `CheckoutScreen` (Cart + Combo unified checkout, coupon `Idempotency-Key` + 15-minute reservation countdown + `0.00` BDT instant unlock, Online bKash gateway + `BkashWebViewScreen` HTTPS guard intercepting `/pay/callback`, 4-channel MFS + QR viewer + `tel:01570263959` helpline + 4s SMS-webhook polling) and `OrdersScreen` / `OrderDetailScreen` / `InvoiceScreen` (`ALL`/`COMPLETED`/`PENDING`, refunds summary, JSON/HTML invoice toggle).
  - Wired `/checkout`, `/orders`, `/orders/:id`, and `/orders/:id/invoice` in `lib/app/router.dart`, connected `CartScreen` and `ComboDetailScreen`, added `my_orders_tile` in `ProfileScreen`, and added `bn`/`en` labels in `lib/core/l10n/app_localizations.dart`.
- [x] **Phase 5 Verification Gates:**
  - Backend: `python manage.py test apps --settings=config.settings.test --verbosity=1` (`Ran 179 tests in 31.259s`, `OK`; `System check identified no issues (0 silenced)`).
  - Web: `npm run test:unit` (`4/4` pass), `npx tsc --noEmit` (`0` errors).
  - Mobile: `flutter analyze` (`0` issues), `flutter test -r expanded` (`41/41` passed, including `commerce_payment_unit_test.dart` & `checkout_and_orders_flow_test.dart`), `flutter build apk --debug` (`app-debug.apk` built cleanly, `257,930,827` bytes).

### Phase 6 — Marketing, Referral, Partner Portal, Notifications & Offline Sync
- [x] **Backward-Compatible Backend Push Tokens, Notifications Inbox & Sync Conflict Guards (`apps/core_platform`, `apps/users_auth`, `apps/ebooks`):**
  - Added `PushDeviceToken` and `UserNotification` models + migration `apps/core_platform/migrations/0008_pushdevicetoken_usernotification.py`, indexed per `(user, device_fingerprint)` and idempotent `(user, outbox_event_id)`.
  - Added `/api/v1/notifications/push-tokens` (`POST`/`DELETE`), `/api/v1/notifications`, `/api/v1/notifications/{id}/read`, and `/api/v1/notifications/read-all` in `apps/core_platform/notifications.py` (with best-effort FCM dispatch gated by `FCM_SERVER_KEY` env var and automatic token deactivation on invalid registration).
  - Hooked `TransactionalOutboxEvent` dispatches (`ORDER_PURCHASE_COMPLETED`, `ORDER_REFUND_COMPLETED`, `USER_DEVICE_SWAPPED`) into `apps/core_platform/outbox.py` to record persistent `UserNotification` rows, and wired automatic `PushDeviceToken` deactivation + swap outbox publishing inside `AuthService.swap_device`, `AuthService.disconnect_device`, and `AuthService.logout` (`apps/users_auth/services.py`).
  - Added optional `client_timestamp` monotonic conflict guard to `POST /api/v1/ebooks/{id}/progress` (`apps/ebooks/api.py`) so stale offline updates ignore older client timestamps without regressing web progress.
  - Added tests: `Phase6PushAndNotificationsTestCase` (`apps/core_platform/tests.py`), `test_offline_progress_monotonic_timestamp_conflict_guard` (`apps/ebooks/tests.py`), and `test_mobile_deep_link_referral_attribution_and_commission_record` (`apps/commerce/tests.py`).
- [x] **Mobile Referrals, Partner Portal, Testimonials, Push & Background Sync (`E:\PORASUNA\porasuna app\`):**
  - Added `app_links`, `connectivity_plus`, `workmanager`, `flutter_local_notifications`, `firebase_core`, `firebase_messaging`, and `share_plus` in `pubspec.yaml`; updated `android/app/build.gradle.kts` (`compileSdk = maxOf(37, flutter.compileSdkVersion)` + `coreLibraryDesugaring`), Android App Links (`/ref`, `/ebooks/`, `/combos/`, `/orders`, `/partner` + `porasuna://`) in `AndroidManifest.xml`, iOS Universal Links in `Runner.entitlements`/`Info.plist`, and setup instructions in `docs/mobile/MOBILE_APP_LINKS_SETUP.md`.
  - Implemented `MarketingRepository` (`lib/features/marketing/data/marketing_repository.dart`), `ReferralAttributionService` (`30`-day Drift-persisted window, offline fallback, body injection into Cart/Checkout `POST /checkout*`, single bind via `POST /referrals/bind`), `ReferralCaptureScreen`, `PartnerApplyScreen`, `PartnerDashboardScreen` (KPIs, masked customer IDs, 7-day cooling-off notice, coupons, payouts), and `StudentTestimonialSheet`.
  - Implemented `NotificationsRepository`, `PushCoordinatorService` (defensive `FirebaseAndLocalPushBridge` gracefully skipped when Firebase configs are absent in local dev), `NotificationsController`, and `NotificationsScreen` (CMS `frontend_announcements` + `UserNotification` inbox) plus shell badge & Profile shortcuts.
  - Upgraded `AppDatabase` (`schemaVersion: 2`, `CachedKeyValues` table) with Drift offline read-through caches across `StorefrontRepository` (`/public/settings`, `/public/testimonials`), `CatalogRepository` (`/categories`, `/authors`, `/ebooks`, `/combos`, detail views), `LibraryRepository` (`/library`, reconciling offline vault only on authoritative server responses), and `NotificationsRepository`; wired `OfflineSyncEngine` & `Workmanager` + `ConnectivityMonitor` in `ReaderController` and `PorasunaApp`.
- [x] **Phase 6 Verification Gates:**
  - Backend: `python manage.py check --settings=config.settings.test` (0 issues) & `python manage.py test apps --settings=config.settings.test --verbosity=1` (`Ran 183 tests in 37.798s`, `OK`).
  - Web: `npm run test:unit` (`4/4` pass), `npx tsc --noEmit` (`0` errors).
  - Mobile: `flutter analyze` (`0` issues), `flutter test -r expanded` (`45/45` passed, including `referral_and_partner_test.dart` & `notifications_and_offline_sync_test.dart`), `flutter build apk --debug` (`app-debug.apk` built cleanly, `259,393,153` bytes).

### Phase 7 — Complete QA, Security Hardening & Production Release
- [x] **Production Release & Security Hardening (`porasuna app/`):**
  - Hardened `AppConfig.fromEnvironment()` (`lib/core/config/app_config.dart`) to default `kReleaseMode` builds to `AppEnvironment.prod` (`https://porasuna.com/api/v1`) and reject cleartext HTTP endpoints across `prod`, `staging`, and release modes.
  - Tightened `BkashWebViewScreen.isTrustedGatewayUri` (`lib/features/commerce/presentation/bkash_webview_screen.dart`) to require HTTPS on `*.porasuna.com` and `*.bka.sh`/`*.bkash.com`, and added `window.open` suppression in `ProtectedHtmlViewer` (`lib/features/reader/presentation/protected_html_viewer.dart`).
  - Configured Android release builds (`android/app/build.gradle.kts`, `android/app/proguard-rules.pro`, `AndroidManifest.xml`, `backup_rules.xml`, `data_extraction_rules.xml`, `MainActivity.kt`) with R8/ProGuard shrinking (`isMinifyEnabled = true`, `isShrinkResources = true`), optional `android/key.properties` release upload signing, `allowBackup="false"` + backup exclusion of `porasuna_vault`/`porasuna_mobile.sqlite`/`FlutterSecureStorage`, `usesCleartextTraffic="false"`, `FLAG_SECURE`, and `WebView.setWebContentsDebuggingEnabled(false)` in non-debuggable builds.
  - Hardened iOS release configurations (`ios/Podfile`, `ios/Runner/Info.plist`, `ios/Runner/AppDelegate.swift`) with `NSAllowsArbitraryLoads = false`, `ITSAppUsesNonExemptEncryption = false`, `Application Support/porasuna_vault` iCloud backup exclusion (`isExcludedFromBackup = true`), `willResignActiveNotification` native App Switcher privacy curtain, and updated honest iOS DRM limitation notes in `docs/mobile/MOBILE_DRM_ARCHITECTURE.md`.
- [x] **CI Workflow, Security Penetration Tests & Store Checklists:**
  - Added automated security & DRM penetration test suite (`test/security/phase7_security_penetration_test.dart`), mobile GitHub Actions CI workflow (`.github/workflows/mobile-ci.yml`), and Play Store / App Store submission guide (`docs/mobile/MOBILE_STORE_RELEASE_CHECKLIST.md`); updated `.gitignore` to ignore Firebase credential files and symbolication output.
  - Installed Android SDK `cmdline-tools;latest` (`apkanalyzer`) so Flutter release AAB debug-symbol stripping verification executes cleanly end-to-end.
- [x] **Phase 7 Final Verification Gates:**
  - Backend: `python manage.py check --settings=config.settings.test` (0 issues), `python manage.py makemigrations --check --dry-run --settings=config.settings.test` (`No changes detected`), `python manage.py check --deploy --settings=config.settings.prod` (0 issues), and `python manage.py test apps --settings=config.settings.test --verbosity=1` (`Ran 183 tests in 35.832s`, `OK`).
  - Web: `npm run test:unit` (`4/4` pass), `npx tsc --noEmit` (`0` errors), and `npm run build` (Next.js `15.5.29` production build succeeded cleanly).
  - Mobile: `flutter analyze` (`0` issues), `flutter test -r expanded` (`51/51` passed), `flutter build apk --release --obfuscate --split-debug-info=build/symbols --dart-define=APP_ENV=prod --dart-define=API_BASE_URL=https://porasuna.com/api/v1` (`app-release.apk`, `87,990,718` bytes), and `flutter build appbundle --release --obfuscate --split-debug-info=build/symbols --dart-define=APP_ENV=prod --dart-define=API_BASE_URL=https://porasuna.com/api/v1` (`app-release.aab`, `79,587,552` bytes; native debug symbols stripped + R8 `mapping.txt` `31,546,434` bytes). *(Note: iOS `.ipa` compilation/archiving remains gated on macOS + Xcode via `.github/workflows/mobile-ci.yml`.)*
