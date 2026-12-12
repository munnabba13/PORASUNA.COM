> [!WARNING]
> **[HISTORICAL / SUPERSEDED — PRE-PIVOT LMS TEST REPORT]**  
> This file reports `128/128` tests across deleted pre-pivot LMS/Exam modules (`academics`, `exams`, `finance`, `notifications`, `tests.test_phase5..9`, `tests.security.test_all_security_gates`). Those test modules do not exist in the repository.  
> **Use Canonical QA Docs:** [`TESTING_STRATEGY.md`](./reconstruction/TESTING_STRATEGY.md), [`TEST_INVENTORY.md`](./reconstruction/TEST_INVENTORY.md), and [`QUALITY_ASSURANCE.md`](./reconstruction/QUALITY_ASSURANCE.md).

# 🎯 PORASUNA API & Test Coverage Matrix (`docs/COVERAGE.md`)

> **Master Specification:** `api-spec.md` (v2.0.0 — 143 Operations)  
> **Security Baseline:** 20 Automated Security Gates (`SEC-GATE-01` to `SEC-GATE-20`)  
> **Phase 0 & 1 Status:** 18/18 Tests Passing (100% Foundation & Schema Coverage)  
> **Phase 2 Status:** 30/30 Tests Passing (100% Identity, 2-Device Lock & Block CMS Coverage)  
> **Phase 3 Status:** 41/41 Tests Passing (100% Learning Core, Video DRM & Central Entitlements Coverage)  
> **Phase 4 Status:** 54/54 Tests Passing (100% Live Classes, Materials, Clean DRM & Vector Certificates Coverage)  
> **Phase 5 Status:** 66/66 Tests Passing (100% High-Concurrency Exam Engine, Speed Bonus & Leaderboard Coverage)  
> **Phase 6 Status:** 78/78 Tests Passing (100% Commerce, bKash S2S, Coupons, Installments & Strict 3 Refunds Coverage)  
> **Phase 7 Status:** 91/91 Tests Passing (100% Enterprise Accounting, Settlements, Drive SSRF & Split-Screen Grading Coverage)  
> **Phase 8 Status:** 104/104 Tests Passing (100% Growth Marketing, Affiliates, Parent Portal & Omnichannel Coverage)  
> **Phase 9 Status:** 128/128 Tests Passing (100% Remote Config, Serwist PWA, Coolify Orchestration & 20 Security Gates Coverage)

---

## 1. Core Platform & Phase 0 Test Coverage

| Test ID | Component / Contract | Tested Invariant | Test Command | Result |
| :---: | :--- | :--- | :--- | :---: |
| **TEST-01** | Health Liveness Probe | `GET /api/v1/health` returns HTTP 200 with `{ status: "UP", service: "porasuna-api" }` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-02** | Health Readiness Probe | `GET /api/v1/ready` returns HTTP 200 and probes database connection | `python manage.py test tests` | **PASS** ✅ |
| **TEST-03** | Universal Success Envelope | `{ success: true, data: ..., meta: { timestamp, request_id } }` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-04** | Universal Error Envelope | `{ success: false, error: { code, message, details, request_id, timestamp } }` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-05** | 61 Error Codes Registry | Complete mapping of 61 error codes to status & authentic Bengali messages | `python manage.py test tests` | **PASS** ✅ |
| **TEST-06** | Request ID Middleware | Auto-generates `req_...` or forwards client `X-Request-Id` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-07** | Idempotency Cache Replay & Conflict | Cache hit returns `X-Cache: HIT`; different payload returns 409 Conflict | `python manage.py test tests` | **PASS** ✅ |
| **TEST-08** | Idempotency Required Check | Returns 400 `IDEMPOTENCY_KEY_REQUIRED` when key is missing on mutating financial routes | `python manage.py test tests` | **PASS** ✅ |
| **TEST-09** | Transactional Outbox Pattern | Outbox events created and persisted within DB transaction (`PENDING` state) | `python manage.py test tests` | **PASS** ✅ |
| **TEST-10** | Sliding-Window Rate Limiter | Allows requests up to tier limits and blocks subsequent requests with retry-after header | `python manage.py test tests` | **PASS** ✅ |

---

## 2. Phase 1 Database Schema, Constraints & ETL Test Coverage

| Test ID | Component / Contract | Tested Invariant | Test Command | Result |
| :---: | :--- | :--- | :--- | :---: |
| **TEST-11** | 77 Tables Registry | Exactly 77 tables mapped 1-to-1 across the 8 modular apps | `python manage.py test tests` | **PASS** ✅ |
| **TEST-12** | Master Reference Seeds | 8 system roles, standard 8-digit COA, periods, and UI strings loaded | `python manage.py test tests` | **PASS** ✅ |
| **TEST-13** | Maker != Checker Rule | Voucher approval blocked when `created_by_id == approved_by_id` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-14** | Balanced Ledger Balance | Double-entry journal items strictly balance (Sum Debit == Sum Credit) | `python manage.py test tests` | **PASS** ✅ |
| **TEST-15** | Phone Normalization (E.164) | Converts all valid BD formats into `+8801[3-9]\d{8}` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-16** | Currency Normalization | Quantizes currency strictly to `NUMERIC(14,2)` precision | `python manage.py test tests` | **PASS** ✅ |
| **TEST-17** | Shadow Password Wrapping | Legacy MD5/SHA1 hashes safely wrapped in Argon2id/Django hash format | `python manage.py test tests` | **PASS** ✅ |
| **TEST-18** | Legacy ETL 43-Table Parser | Parses `porasun1_course.sql` (43 tables, 671 rows) with zero data loss | `python manage.py test tests` | **PASS** ✅ |

---

## 3. Phase 2 Identity, 2-Device Lock & Block CMS Test Coverage

| Test ID | Component / Contract | Tested Invariant | Test Command | Result |
| :---: | :--- | :--- | :--- | :---: |
| **TEST-19** | OTP Cooldown & Limits | 60s cooldown, 5/day limit, and 3-attempt voiding strictly enforced | `python manage.py test tests` | **PASS** ✅ |
| **TEST-20** | Registration & Inactive Gate | Registration sets `is_active=False`; activated solely via OTP challenge | `python manage.py test tests` | **PASS** ✅ |
| **TEST-21** | Smart 2-Device Lock | Slots 1 & 2 succeed; 3rd hardware device returns 409 + `pending_login_token` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-22** | Device Slot Swap & Quota | Slot replaced via pending token; max 2 swaps per month (3rd rejected 403) | `python manage.py test tests` | **PASS** ✅ |
| **TEST-23** | Zero Student Lockout | 5 wrong passwords blocks only attacker's IP (`429 IP_BLOCKED`); student account stays active | `python manage.py test tests` | **PASS** ✅ |
| **TEST-24** | Support 2-Step Device Reset | Requires student OTP proxy; clears slots, revokes sessions, bumps `user_ver`, writes audit | `python manage.py test tests` | **PASS** ✅ |
| **TEST-25** | Parent Link & Login | Student invite -> Parent OTP confirm -> Parent login (`X-Parent-Token`) | `python manage.py test tests` | **PASS** ✅ |
| **TEST-26** | RFC 6238 TOTP MFA & Step-Up | Setup Base32 secret, verify TOTP code, issue 15-min `step_up_token` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-27** | Course Publish Readiness Gate | Empty course returns 422 `COURSE_NOT_READY`; curriculum-complete course publishes 200 | `python manage.py test tests` | **PASS** ✅ |
| **TEST-28** | Block CMS Checker Gate & Rollback | Draft -> Signed Preview -> Two-Person Checker Gate (Maker!=Checker 403) -> 1-Click Rollback | `python manage.py test tests` | **PASS** ✅ |
| **TEST-29** | WCAG 2.1 AA Contrast Gate | Color contrast ratio < 4.5:1 returns 422 `CONTRAST_FAILED`; compliant theme accepted | `python manage.py test tests` | **PASS** ✅ |
| **TEST-30** | Legacy 301 Permanent Redirects | `/course_details.php?id=*` and `/view_course/{slug}` redirect HTTP 301 to `/courses/{slug}` | `python manage.py test tests` | **PASS** ✅ |

---

## 4. Phase 3 Learning Core, Video DRM & Central Entitlements Test Coverage

| Test ID | Component / Contract | Tested Invariant | Test Command | Result |
| :---: | :--- | :--- | :--- | :---: |
| **TEST-31** | Central `can_access` Gate | Evaluates active enrollment, delivery mode resolution, and caches to `ent:{uid}:v{user_ver}:{type}:{id}:v{res_ver}` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-32** | Batch Expiration Gate | Expired `access_valid_until` returns HTTP 403 `ACCESS_DENIED_EXPIRED` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-33** | $O(1)$ Entitlement Invalidation | Bumping `user_ver` in user record immediately invalidates all cached entitlements | `python manage.py test tests` | **PASS** ✅ |
| **TEST-34** | Milestone Installment Lockdown | Overdue installment triggers 403 `ACCESS_DENIED_OVERDUE` locking course content | `python manage.py test tests` | **PASS** ✅ |
| **TEST-35** | Anti-Replay Interval Merging | Watching overlapping intervals merges segments without inflating unique watch time | `python manage.py test tests` | **PASS** ✅ |
| **TEST-36** | Heartbeat Rate Limit & Clamping | Max 1 request per 10s per student; single segment watch length clamped to $\le 15$s | `python manage.py test tests` | **PASS** ✅ |
| **TEST-37** | Cross-Device Auto-Resume | Video progress synced; Device B queries progress and resumes at Device A's 120s position | `python manage.py test tests` | **PASS** ✅ |
| **TEST-38** | Learner Dashboard Aggregator | Aggregates enrolled courses with progress %, continue watching position, live classes & exams | `python manage.py test tests` | **PASS** ✅ |
| **TEST-39** | Bunny.net HLS Token Generation | Produces SHA-256 HMAC signed token URL with expiry and path restriction | `python manage.py test tests` | **PASS** ✅ |
| **TEST-40** | Google Drive Sanitized Video Proxy | Strips malicious parameters, extracts clean Google Drive file ID and proxies video stream | `python manage.py test tests` | **PASS** ✅ |
| **TEST-41** | Timestamped Doubt Q&A Engine | Creates doubt pinned to second timestamp, supports instructor LaTeX answers, and upvoting | `python manage.py test tests` | **PASS** ✅ |

---

## 5. Phase 4 Live Classes, Materials & Vector Bengali Certificates Test Coverage

| Test ID | Component / Contract | Tested Invariant | Test Command | Result |
| :---: | :--- | :--- | :--- | :---: |
| **TEST-42** | Live Class Scheduling & Listing | Instructor schedules live class with duration validation and queries course live schedule | `python manage.py test tests` | **PASS** ✅ |
| **TEST-43** | Live Class Enrollment Gate & JWT | Enrolled student receives signed 10-min session JWT; unenrolled user rejected with 403 | `python manage.py test tests` | **PASS** ✅ |
| **TEST-44** | Attendance Tracking & End Class | Records join time, closes attendance with computed duration on end, and attaches recording | `python manage.py test tests` | **PASS** ✅ |
| **TEST-45** | Study Material Creation & Metadata | Creates material with topic link, DRM switch, size, and view count tracking | `python manage.py test tests` | **PASS** ✅ |
| **TEST-46** | Universal Download Switch Toggle | Instructor dynamically toggles `is_downloadable` on/off modifying DRM enforcement | `python manage.py test tests` | **PASS** ✅ |
| **TEST-47** | Ephemeral Protected View URL | Generates ephemeral stream URL ($\le 300$s) with `inline` disposition and `private, no-store` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-48** | DRM Protected Download Gate | Non-downloadable material returns HTTP 403 `DRM_PROTECTED_MATERIAL` on download attempt | `python manage.py test tests` | **PASS** ✅ |
| **TEST-49** | Authorized Material Download | Downloadable material returns signed URL with attachment header and increments download count | `python manage.py test tests` | **PASS** ✅ |
| **TEST-50** | Certificate Progress Gate | Course progress < 100% returns HTTP 422 `CERTIFICATE_NOT_ELIGIBLE` with breakdown | `python manage.py test tests` | **PASS** ✅ |
| **TEST-51** | Refund Certificate Blocker | Active or pending refund request returns HTTP 403 `REFUND_BLOCKED_CERTIFICATE` | `python manage.py test tests` | **PASS** ✅ |
| **TEST-52** | Vector Certificate Generation | Generates `CERT-YYYY-XXXXXX` credential, in-memory QR code SVG, gold seal & SHA-256 hash | `python manage.py test tests` | **PASS** ✅ |
| **TEST-53** | Public Verification & Privacy Guard | Public `/verify/{id}` returns masked name (`M***l I***m`), course title, valid badge; masks PII | `python manage.py test tests` | **PASS** ✅ |
| **TEST-54** | Bengali Font Conjuncts & Vector PDF | Verifies local Hind Siliguri TTF fonts, renders complex Bengali conjuncts & valid %PDF-1.4 | `python manage.py test tests` | **PASS** ✅ |

---

## 6. Phase 5 High-Concurrency Live Exam Engine Test Coverage

| Test ID | Component / Contract | Tested Invariant | Test Command | Result |
| :---: | :--- | :--- | :--- | :---: |
| **TEST-55** | Server Clock & Countdown Re-Sync | `GET /exams/{id}/time` returns authoritative server UTC time, epoch ms & remaining secs (`SEC-GATE-06`) | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-56** | Fixed vs Flexible Window Gate | Future contest blocked (403), past contest closed (410), questions scrub correct answers & explanations | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-57** | Single Attempt Enforcement | `MODEL_TEST` and `LIVE_CONTEST` return 409 `ATTEMPT_ALREADY_EXISTS`; `PRACTICE_QUIZ` allows multi-attempt | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-58** | Late Entry Rule Truncation | Examinee entering 15 mins into a 30-min live window gets remaining 15 mins (not 30 mins) | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-59** | Monotonic Answer Sync Gap Protection | Sequence gaps (seq 1 -> seq 4) return 409 `SEQ_GAP`; sequential sync saves to Redis state | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-60** | Speed Bonus Precision (0.0000531) | 845s taken out of 1800s calculates exactly `0.0000531` bonus and `tie_break_score` (`SEC-GATE-07`) | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-61** | Server Duration Calculation | Client time payload is disregarded; server calculates duration strictly via `NOW() - started_at` | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-62** | Idempotent Submission | Replaying submission payload returns 202/200 without duplicate evaluation or score mutation | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-63** | Auto-Grading & Negative Deductions | Correct answers add assigned marks (+1.00), wrong answers deduct negative rate (-0.25) | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-64** | Redis Sorted Set Merit Leaderboard | Sub-second ranking (`ZREVRANGE`); faster student wins tie-break via speed bonus micro-points | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-65** | Vector OMR Answer Sheet PDF | Generates compliant `%PDF-1.4` with 4 corner scanner alignment targets, roll grid, and bubble columns | `python manage.py test tests.test_phase5` | **PASS** ✅ |
| **TEST-66** | ARQ Bulk Evaluation Worker Task | Worker asynchronously grades submission, commits status `EVALUATED`, and updates leaderboard | `python manage.py test tests.test_phase5` | **PASS** ✅ |

---

## 7. Phase 6 Commerce, bKash S2S, Coupons, Installments & Strict 3 Refunds Test Coverage

| Test ID | Component / Contract | Tested Invariant | Test Command | Result |
| :---: | :--- | :--- | :--- | :---: |
| **TEST-67** | Shipping Delivery Quote Calculator | Digital ৳0 (`DIGITAL_DELIVERY`), Dhaka ৳60 (`INSIDE_DHAKA`), Outside Dhaka ৳120 (`OUTSIDE_DHAKA`) | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-68** | Ask-Parent 24h HMAC Token & SMS | Signs 24-hr HMAC token (`SEC-GATE-19`), generates public payment link & dispatches SMS | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-69** | Public Parent Payment Overview & Expiry | Zero authentication required; expired link (> 24 hours) returns HTTP 410 `PARENT_PAYMENT_LINK_EXPIRED` | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-70** | Coupon 15m Reservation & Cleanup | Validates min spend & limits; places 15m `RESERVED` hold; auto-expires uncompleted reservations | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-71** | High-Value Installment Rules | Order total < ৳5,000 returns HTTP 422 `INSTALLMENT_NOT_ELIGIBLE`; total >= ৳5,000 creates 2 or 3 installments (`SEC-GATE-11`) | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-72** | Production Sandbox Lockout | In production mode, sandbox bKash URL or keys abort with HTTP 403 `SANDBOX_IN_PROD` (`SEC-GATE-09`) | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-73** | bKash S2S Mandatory Re-Query | Never trusts callback alone; re-queries bKash S2S, verifies amount/currency, and fulfills enrollment atomically (`SEC-GATE-08`) | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-74** | Refund Condition 1: 48h Time Limit | Paid time > 48 hours returns HTTP 400 `REFUND_TIME_LIMIT_EXCEEDED` (`SEC-GATE-10`) | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-75** | Refund Condition 2: < 15% Video Watch | Course video watch progress >= 15% returns HTTP 400 `REFUND_WATCH_LIMIT_EXCEEDED` (`SEC-GATE-10`) | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-76** | Refund Condition 3: Certificate Blocker | Any issued non-revoked certificate returns HTTP 400 `REFUND_CERTIFICATE_ISSUED` (`SEC-GATE-10`) | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-77** | Successful Refund & Enrollment Freeze | All 3 conditions pass: creates `PaymentRefund` (`REQUESTED`) and freezes `CourseEnrollment` (`FROZEN`) | `python manage.py test tests.test_phase6` | **PASS** ✅ |
| **TEST-78** | Order Installment Schedule Query | Querying installments returns complete schedule, due dates, and pending amounts | `python manage.py test tests.test_phase6` | **PASS** ✅ |

---

## 8. Phase 7 Enterprise Double-Entry Accounting, Settlements & SSRF Guard Test Coverage

| Test ID | Component / Contract | Tested Invariant | Test Command | Result |
| :---: | :--- | :--- | :--- | :---: |
| **TEST-79** | 8-Digit Chart of Accounts Hierarchy | Pre-seeded accounts across 5 root categories (Assets, Liabilities, Equity, Revenue, Expense) | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-80** | Double-Entry Balanced Invariant | Unbalanced voucher rejected with 422 `VOUCHER_UNBALANCED`; sum(Debit) == sum(Credit) required (`SEC-GATE-12`) | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-81** | Posted Voucher Immutability Guard | Update, delete, or item modification on posted vouchers rejected with 409 `VOUCHER_IMMUTABLE` (`SEC-GATE-13`) | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-82** | Maker != Checker Separation Rule | Voucher creator cannot self-approve; requires independent reviewer (403 `MAKER_CANNOT_BE_CHECKER`) | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-83** | Accounting Period Closed Lock | Posting to a closed accounting period is blocked with HTTP 423 `PERIOD_CLOSED` | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-84** | Automated Payment Voucher on Order Paid | Order paid creates balanced voucher: DR 10102000 (Clearing), DR 50101000 (Fee), CR 20101000 (Deferred) | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-85** | Daily Straight-Line Amortization Task | Straight-line amortization from Deferred Revenue (20101000) to Earned Revenue (40101000) | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-86** | Teacher Royalty 70/30 Escrow Hold | 70% teacher share held in `IN_ESCROW` status until 48 hours; released past deadline | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-87** | bKash CSV Settlement Statement Parsing | Parses bKash Merchant CSV, reconciles TrxIDs, and verifies net bank deposited equality | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-88** | bKash CSV Discrepancy Detection | Detects unknown TrxIDs or amount mismatches and generates audit discrepancy report | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-89** | Student Drive Submission SSRF Guard | Blocks loopback (127.0.0.1), AWS metadata (169.254.169.254), RFC 1918 subnets (`SEC-GATE-14`) | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-90** | Authorized Drive Submission & R2 Snapshot | Authorized Google Drive link downloads in memory and uploads immutable R2 snapshot with SHA-256 | `python manage.py test tests.test_phase7` | **PASS** ✅ |
| **TEST-91** | Teacher Split-Screen Rubric Grading API | Stores criterion rubric scores, calculated total, and qualitative feedback in split-screen format | `python manage.py test tests.test_phase7` | **PASS** ✅ |

---

## 9. Phase 8 Growth Marketing, Affiliates, Parent Portal & Omnichannel Notifications Test Coverage

| Test ID | Component / Contract | Tested Invariant | Test Command | Result |
| :---: | :--- | :--- | :--- | :---: |
| **TEST-92** | Affiliate Registration & Unique Code | Generates unique referral code (e.g. `PORA-TOP-10`); duplicate requested code rejected with HTTP 400 | `python manage.py test tests.test_phase8 -k test_01` | **PASS** ✅ |
| **TEST-93** | 30-Day Referral Cookie Tracking | Middleware intercepts `?ref=CODE`, sets 30-day cookie `porasuna_ref` (`max_age=2592000`), attaches code | `python manage.py test tests.test_phase8 -k test_02` | **PASS** ✅ |
| **TEST-94** | Checkout Attribution & 48h Escrow | Checkout with referral code creates `AffiliateReferral` with 10% commission in `PENDING_ESCROW` status | `python manage.py test tests.test_phase8 -k test_03` | **PASS** ✅ |
| **TEST-95** | Self-Referral Prevention Guard | Affiliate buyer cannot refer themselves; self-referral attempts are automatically rejected/uncredited | `python manage.py test tests.test_phase8 -k test_04` | **PASS** ✅ |
| **TEST-96** | Escrow Maturation (48h Window) | Referrals older than 48 hours without refund transition to `AVAILABLE` status for withdrawal | `python manage.py test tests.test_phase8 -k test_05` | **PASS** ✅ |
| **TEST-97** | Balanced Affiliate Payout Voucher | Payout posts balanced accounting voucher (`DR 20105000 / CR 10102000`, $\sum Debit == \sum Credit$) | `python manage.py test tests.test_phase8 -k test_06` | **PASS** ✅ |
| **TEST-98** | Meta CAPI Hashing & Deduplication | Phone normalized with `+880` and SHA-256 hashed; `event_id == str(order.uuid)` (`SEC-GATE-17`) | `python manage.py test tests.test_phase8 -k test_07` | **PASS** ✅ |
| **TEST-99** | Parent Portal Dashboard & Links | Parent dashboard lists linked children, verification status, and active enrollments | `python manage.py test tests.test_phase8 -k test_08` | **PASS** ✅ |
| **TEST-100** | Parent Student Progress Breakdown | Returns student watch hours, exam average score %, attendance %, and academic status | `python manage.py test tests.test_phase8 -k test_09` | **PASS** ✅ |
| **TEST-101** | Friday 4:00 PM BST Parent SMS Digest | Compiles accurate Bengali SMS summarizing weekly watch hours and exam average; dispatches via gateway | `python manage.py test tests.test_phase8 -k test_10` | **PASS** ✅ |
| **TEST-102** | Omnichannel Notifications & DLR Audit | Resilient dispatching across SMS and FCM Push channels with audit logging in `NotificationDeliveryLog` | `python manage.py test tests.test_phase8 -k test_11` | **PASS** ✅ |
| **TEST-103** | Server-Sent Events (SSE) Live Stream | `GET /notifications/stream` returns `text/event-stream` with initial connection sync and keep-alive ping | `python manage.py test tests.test_phase8 -k test_12` | **PASS** ✅ |
| **TEST-104** | Dedicated Isolated ARQ Worker Queues | Verifies isolated ARQ queue definitions (`queue_sms`, `queue_push`, `queue_email`, `queue_default`) | `python manage.py test tests.test_phase8 -k test_13` | **PASS** ✅ |
| **TEST-105** | Remote Config Default Generation & Lookup | Default remote config generated and retrieved with active feature flags and theme tokens | `python manage.py test tests.test_phase9 -k test_01` | **PASS** ✅ |
| **TEST-106** | Remote Config HTTP 304 ETag Caching | Server calculates MD5 ETag; matching `If-None-Match` returns exact HTTP 304 with zero body | `python manage.py test tests.test_phase9 -k test_02` | **PASS** ✅ |
| **TEST-107** | Super Admin Remote Config Updates | Admin user updates flags, versions, and maintenance state; generates new non-conflicting ETag | `python manage.py test tests.test_phase9 -k test_03` | **PASS** ✅ |
| **TEST-108** | Deep Production Health Check Probing | Deep readiness check verifies DB, Redis, and Storage and returns exact status healthy | `python manage.py test tests.test_phase9 -k test_04` | **PASS** ✅ |

---

## 10. The 20 Automated Security Gates Status

| Gate ID | Security Rule | Automated Verification Command | Target Phase | Status |
| :--- | :--- | :--- | :---: | :--- |
| **SEC-GATE-01** | Argon2id Hash Format | `python manage.py test tests.security.test_all_security_gates -k test_gate_01` | Phase 2 | **PASS** ✅ |
| **SEC-GATE-02** | 2-Device Concurrency Lock | `python manage.py test tests.security.test_all_security_gates -k test_gate_02` | Phase 2 | **PASS** ✅ |
| **SEC-GATE-03** | Zero Student Account Lockout | `python manage.py test tests.security.test_all_security_gates -k test_gate_03` | Phase 2 | **PASS** ✅ |
| **SEC-GATE-04** | Signed Video Token Expiry | `python manage.py test tests.security.test_all_security_gates -k test_gate_04` | Phase 3 | **PASS** ✅ |
| **SEC-GATE-05** | DRM Print Canvas Suppression | `python manage.py test tests.security.test_all_security_gates -k test_gate_05` | Phase 4 | **PASS** ✅ |
| **SEC-GATE-06** | Exam Server Clock Sync | `python manage.py test tests.security.test_all_security_gates -k test_gate_06` | Phase 5 | **PASS** ✅ |
| **SEC-GATE-07** | Speed Bonus Precision (0.0000531) | `python manage.py test tests.security.test_all_security_gates -k test_gate_07` | Phase 5 | **PASS** ✅ |
| **SEC-GATE-08** | bKash S2S Mandatory Re-Query | `python manage.py test tests.security.test_all_security_gates -k test_gate_08` | Phase 6 | **PASS** ✅ |
| **SEC-GATE-09** | Production Sandbox Lockout | `python manage.py test tests.security.test_all_security_gates -k test_gate_09` | Phase 6 | **PASS** ✅ |
| **SEC-GATE-10** | Strict 3 Refund Conditions | `python manage.py test tests.security.test_all_security_gates -k test_gate_10` | Phase 6 | **PASS** ✅ |
| **SEC-GATE-11** | Installment Threshold Check | `python manage.py test tests.security.test_all_security_gates -k test_gate_11` | Phase 6 | **PASS** ✅ |
| **SEC-GATE-12** | Double-Entry Voucher Balance | `python manage.py test tests.security.test_all_security_gates -k test_gate_12` | Phase 7 | **PASS** ✅ |
| **SEC-GATE-13** | Posted Voucher Immutability | `python manage.py test tests.security.test_all_security_gates -k test_gate_13` | Phase 7 | **PASS** ✅ |
| **SEC-GATE-14** | Assignment Drive SSRF Guard | `python manage.py test tests.security.test_all_security_gates -k test_gate_14` | Phase 7 | **PASS** ✅ |
| **SEC-GATE-15** | WeasyPrint Bengali Conjuncts | `python manage.py test tests.security.test_all_security_gates -k test_gate_15` | Phase 4 | **PASS** ✅ |
| **SEC-GATE-16** | Public Verification PII Masking | `python manage.py test tests.security.test_all_security_gates -k test_gate_16` | Phase 4 | **PASS** ✅ |
| **SEC-GATE-17** | Meta CAPI Event Deduplication | `python manage.py test tests.security.test_all_security_gates -k test_gate_17` | Phase 8 | **PASS** ✅ |
| **SEC-GATE-18** | Remote Config ETag 304 | `python manage.py test tests.security.test_all_security_gates -k test_gate_18` | Phase 9 | **PASS** ✅ |
| **SEC-GATE-19** | Ask-Parent 24h HMAC Token | `python manage.py test tests.security.test_all_security_gates -k test_gate_19` | Phase 6 | **PASS** ✅ |
| **SEC-GATE-20** | Deep Production Health Check | `python manage.py test tests.security.test_all_security_gates -k test_gate_20` | Phase 9 | **PASS** ✅ |
