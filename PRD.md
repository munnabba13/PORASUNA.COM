# 📘 PORASUNA — Master Product Requirements Document (PRD)

> **Document Version:** 2.2.0 (Audited & Production-Approved Enterprise PRD)  
> **Target Path:** `E:\PORASUNA\porasuna.com\PRD.md`  
> **Project Name:** **PORASUNA** *(Strictly "PORASUNA", no version suffixes)*  
> **Product Category:** Integrated EdTech, LMS, Skills Academy & Education Commerce Operating System  
> **Primary Market:** Bangladesh & Global Bengali Diaspora  
> **Primary Languages:** Bengali (বাংলা - Primary UI & Content), English (Secondary/Technical)  
> **Target Platforms:** Web (Desktop/Tablet/Mobile), Installable PWA, and Future Native Apps (Flutter iOS & Android)  
> **Source-of-Truth Hierarchy:** PRD governs business behavior and product scope; Architecture governs technical implementation. In conflicts, PRD prevails on requirements; Architecture prevails on infrastructure.  
> **Source Foundation:** `architecture.md` (v3.1.0), `plan.md` (v1.1.0), `PORASUNA_COMPLETE_VALIDATION_REPORT.md`, `idea.md`, and legacy MySQL database (`porasun1_course.sql`)

---

## 1. Executive Summary & Strategic Product Vision

### 1.1 Product Introduction
**PORASUNA** is an enterprise-grade digital learning, examination, and education-business operating system. It bridges the critical divide between structured academic learning (Primary to HSC and University Admission) and 21st-century practical skills development (Software Engineering, Graphic Design, Digital Marketing, Freelancing, and Career Readiness).

Unlike fragmented platforms that rely on disconnected external tools (e.g., streaming on unlisted YouTube, sharing unformatted Google Drive links, running quizzes on Google Forms, receiving bKash money manually, and tracking finances in separate spreadsheets), PORASUNA provides a single, unified, secure ecosystem:
- **For Students:** A frictionless learning path combining recorded video lectures, live interactive classes, downloadable/protected study sheets, high-concurrency model tests, personal Google Drive assignment submissions, and a unified Learning Passport.
- **For Teachers:** Comprehensive course authoring, live class scheduling (Google Meet, Zoom, Jitsi Meet), script grading workspaces with split-screen review, and transparent revenue-share ledgers.
- **For Education Business Owners & Admins:** Complete control over curriculum, multi-tier content DRM, 2-device access policies, bKash automated/manual payments, double-entry financial accounting, and server-side Meta CAPI marketing attribution.
- **For Parents / Guardians:** Automated SMS updates on model test scores, fee receipts, and live class attendance tracking.

### 1.2 Core Product Positioning
> **"PORASUNA — Learn for Exams. Build Real Skills. Prepare for What Comes Next."**  
> *(পরীক্ষার সেরা প্রস্তুতি, বাস্তবমুখী দক্ষতা অর্জন এবং ভবিষ্যতের ক্যারিয়ার গড়ার এক বিশ্বস্ত প্ল্যাটফর্ম।)*

### 1.3 Strategic Business Goals
1. **Consolidated Digital Operating System:** Replace fragmented legacy systems (CodeIgniter 3 + cPanel) with a high-throughput, modern stack: Next.js 15 (React 19 App Router) + Django Ninja (ASGI, Python 3.12+) + PostgreSQL 16 + Redis 7.
2. **Zero-Data-Loss Migration:** Modernize and preserve all 43 tables, user accounts, course data, exam records, and financial ledgers from `porasun1_course.sql`, upgrading monetary fields from vulnerable `decimal(8,2)` to overflow-proof `NUMERIC(14,2)`.
3. **Zero-Piracy Content Delivery:** Provide a hardened, custom video player (supporting YouTube Unlisted, Google Drive, and Bunny.net HLS) and a clean DRM canvas reader (no watermarks, zero-copy, zero-print DOM wipe) without sacrificing UX.
4. **Bandwidth & Storage Optimization:** Protect platform server storage by routing heavy student assignment and exam script submissions through students' personal Google Drive share links.
5. **High-Concurrency Exam Engine:** Execute live competitive exams for up to 10,000 simultaneous students with sub-second instant merit ranking and negative marking via Redis Sorted Sets.
6. **Financial Integrity & Attribution:** Support multi-mode bKash payments (Live PGW, Sandbox Simulator, Manual TrxID) backed by automated double-entry accounting vouchers, two-step gateway clearing settlements, and 100% ad conversion tracking via Meta CAPI server-to-server deduplication.

---

## 2. Market Analysis & Competitive Positioning

An in-depth review of the primary Bangladeshi EdTech landscape (10 Minute School, Shikho, Bondi Pathshala, and Ghoori Learning) highlights key industry standards and areas where PORASUNA sets a new benchmark:

| Dimension | 10 Minute School / Shikho / Bondi Pathshala | PORASUNA Competitive Advantage |
| :--- | :--- | :--- |
| **Content Scope** | Typically polarized: either purely academic or purely skills-based. | **Unified Ecosystem:** Seamlessly connects Academic (Class 1-12 & Admission) with Professional Skills & Freelancing. |
| **Video Playback & Security** | Standard video embeds with exposed URLs or vulnerable to IDM scrapers. | **Hardened PORASUNA Player:** Custom UI, pointer-events click-jacking guard over YouTube, Bunny.net signed HLS tokens, and IDM download blocking. |
| **Study Materials & DRM** | Vulnerable raw PDF downloads or distracting full-screen floating student watermarks. | **Universal Downloadable Switch [ON/OFF]:** Switch ON provides open PDF downloads; Switch OFF activates a **Clean DRM Canvas Reader** with zero watermarks, clickable TOC, and DOM RAM wipe on print attempts. |
| **Exam Engine** | Often suffers high latency or server crashes during massive simultaneous model tests. | **High-Throughput Redis Architecture:** Redis Hashes for live student answer auto-saving and Redis Sorted Sets calculating ranks for **10,000 students in <1 second**. |
| **Assignment Submissions**| High server hosting costs due to students uploading heavy images directly to the host server. | **Personal Google Drive Pipeline:** Students submit share links from their personal Google Drive, keeping platform storage completely lightweight and free from disk exhaustion. |
| **Payment & Finance** | Only automated gateway or purely manual tracking, decoupled from accounting. | **Enterprise Double-Entry Engine:** Tri-Mode bKash Engine directly feeding a **Double-Entry General Ledger** with two-step Gateway Clearing & Bank Reconciliation. |
| **Ad Tracking (ROAS)** | Browser pixel only, losing 30-40% of sales data to iOS Safari and ad-blockers. | **Hybrid Tracking:** Client-side Meta Pixel + Server-to-Server **Meta Conversions API (CAPI)** with `order.uuid` deduplication for 100% accurate ROAS. |

---

## 3. User Personas & Stakeholder Ecosystem

```mermaid
flowchart TD
    Platform[PORASUNA Ecosystem]
    
    subgraph Users ["Target User Roles & Granular RBAC (8 Distinct Personas)"]
        Student["🎓 Students & Learners\n(Academic & Skills)"]
        Teacher["👨‍🏫 Teachers & Instructors\n(Course Authors & Evaluators)"]
        Admin["👑 Super Admin & Business Owners\n(Platform Governance)"]
        FinanceMaker["📝 Finance Maker (Accountant)\n(Draft Vouchers & Trx Verification)"]
        FinanceChecker["✅ Finance Approver (Checker)\n(Post Vouchers, Payouts & Refunds)"]
        AcademicOp["📚 Academic Operator / Moderator\n(Course & Question Moderation)"]
        SupportAgent["🎧 Support Agent\n(Device Resets & Inquiries)"]
        Parent["👨‍👩‍👦 Parents / Guardians\n(Read-Only Progress & SMS Alerts)"]
    end
    
    Platform --> Users
    
    Student --> S_Needs["• Discover & Buy Courses\n• Watch DRM Videos & Join Live Classes\n• Read Clean DRM Sheets / Download\n• Attend Live Model Tests\n• Submit GDrive Homework & View Feedback\n• Unified Learning Passport"]
    Teacher --> T_Needs["• Curriculum & Lesson Management\n• Schedule Meet/Zoom/Jitsi Classes\n• Upload Materials (GDrive/R2)\n• Split-View Student Script Grading\n• Track Enrolled Student Progress & Royalties"]
    Admin --> A_Needs["• 3-Way File Uploads (Disk/R2/GDrive)\n• 2-Device Lock Management & Resets\n• bKash Payment Approval & Reconciliation\n• Double-Entry Ledgers & Gateway Settlements\n• Meta CAPI & ROAS Campaign Analytics"]
    Visitor --> V_Needs["• Course Catalog Discovery & Filters\n• Watch Free Lesson Previews\n• E-Book & Study Sheet Marketplace\n• Goal-Based Learning Path Finder"]
    Parent --> P_Needs["• Student Progress & Exam Scorecards\n• Attendance Tracking\n• SMS Alerts for Live Classes & Results"]
```

### 3.1 Persona Profiles
1. **Academic Student (Class 1–12, SSC, HSC, Admission):** Focused on syllabus completion, board exam question banks, high-yield lecture sheets, and live timed model tests with realistic ranking.
2. **Skills Learner (University Students, Job Seekers, Freelancers):** Focused on practical project portfolios (web development, design, video editing), mentor feedback, and verifiable certificates.
3. **Teacher / Course Instructor:** Needs an intuitive course-building dashboard, flexible live class options (Google Meet, Zoom, Jitsi), seamless homework marking, and transparent earnings tracking with automated royalty calculation.
4. **Platform Administrator & Business Owner:** Requires a unified command center to manage user device locks, content access policies, payment reconciliation, marketing attribution, financial statements, and system health.
5. **Parent / Guardian:** Receives automated transactional SMS & Email scorecards after live model tests and accesses a simplified read-only student progress portal authenticated via Email OTP or Phone OTP.
   - **Privacy & Consent Protection:** Linking a parent to a student account strictly requires a two-way handshake: the student requests the link, and the parent verifies an OTP sent to their email or phone. The relationship becomes active (`is_verified = TRUE`) only upon parent confirmation.
   - **Multi-Child & Multi-Parent Support:** A single parent account can monitor multiple enrolled children; multiple verified parents (e.g., father and mother) can monitor the same child.

### 3.2 Enterprise Role-Based Access Control (RBAC) Matrix
The platform defines 8 distinct system roles to enforce strict Maker-Checker governance and zero unauthorized access:

| Role Name | Scope & Responsibilities | Key Permissions & Guardrails |
| :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Platform Governance & Business Owners | Master system access, remote config, emergency kill-switches, employee role assignments. |
| **`FINANCE_CHECKER`** | Senior Accountant / Finance Approver | **Checker Role:** Approves & posts journal vouchers, authorizes instructor payouts, approves student refunds, runs period closing. |
| **`FINANCE_MAKER`** | Junior Accountant / Accounts Officer | **Maker Role:** Creates draft journal vouchers, uploads settlement CSVs, reviews manual bKash TrxIDs. Cannot post vouchers. |
| **`ACADEMIC_OPERATOR`** | Content Moderator & Exam Manager | Moderates course curricula, reviews video uploads, manages question banks, verifies creative exam questions. |
| **`SUPPORT_AGENT`** | Customer Support Specialist | Views student profile, executes 1-click device resets, reviews student inquiry tickets. No access to financial edits or content deletion. |
| **`INSTRUCTOR`** | Course Author & Evaluator | Manages assigned courses, schedules live classes (Meet/Zoom/Jitsi), evaluates student GDrive scripts on split-screen, views royalty reports. |
| **`STUDENT`** | Learner & Consumer | Enrolls in courses, attends live classes, reads DRM study sheets, takes exams, submits assignments, manages up to 2 active devices. |
| **`PARENT`** | Guardian / Progress Monitor | Authenticates via Email OTP or Phone OTP; read-only access to linked children's live class attendance, model test OMR scorecards, and payment receipts. |

---

## 4. Role-Based Permissions & Media Matrix

To balance cost, security, and hosting storage capacity, media permissions are strictly segregated:

```mermaid
flowchart LR
    UploadRequest[File / Material Addition] --> RoleCheck{User Role?}
    
    RoleCheck -->|ADMIN| AdminPerms["Admin: 3 Upload Channels\n1. Google Drive PDF Link\n2. Cloudflare R2 Cloud Storage\n3. Local Server Disk (/media/materials/)\n[Downloadable Switch: ON / OFF]"]
    RoleCheck -->|TEACHER| TeacherPerms["Teacher: 2 Upload Channels\n1. Google Drive PDF Link\n2. Cloudflare R2 Cloud Storage\n(Server Disk Upload Strictly Blocked)\n[Downloadable Switch: ON / OFF]"]
    RoleCheck -->|STUDENT| StudentPerms["Student: Personal Google Drive Only\nSubmit shareable link for:\n• Written Exam Answer Scripts\n• Homework Photos & PDFs\n• Practical Skill Projects"]
```

---

## 5. Comprehensive Functional Requirements (Modules 1–16)

### 5.1 Module 1: Public Discovery, Course Catalog & Commerce
*Priority: P0 (Must Have)*
- **Modern Responsive Portal:** Next.js 15 SSR/SSG home page with category taxonomies: Academic (Class 1–12, Admission), Skills (Coding, Design, Video, Marketing, Freelancing, Spoken English).
- **Faceted Search & Filtering:** Filter by Class/Grade, Subject, Skill Level, Price (Free/Paid), Format (Recorded/Live/Blended).
- **Rich Course Detail Pages (CDP):** Video syllabus breakdown, instructor bio, learning outcomes, included study sheets, student testimonials, and free preview lectures.
- **Digital E-Book & Sheet Store:** Marketplace for standalone revision guides and books with the Universal Downloadable Switch.
- **Cart & Immutable Checkout Price Snapshot:**
  - Unified cart supporting mixed product types: Digital Courses, Physical Lecture Notes/Books, and Access Extensions.
  - When physical products are added, delivery address selection and courier option become mandatory.
  - **Immutable Price Snapshot:** At checkout initiation, `order_items` records an unalterable price snapshot (`unit_price_at_purchase`, `coupon_discount_applied`, `tax_amount`, `shipping_fee_allocated`). Subsequent changes to catalog prices or coupon expiration do not alter placed orders.
  - **Coupon Reservation Lifecycle via Redis ZSET (Zero Quota Leakage):**
    - `RESERVED`: At checkout initiation, system creates a 15-minute temporary hold in a Redis Sorted Set (`coupon:{code}:holds`) where member is `user_id` and score is `expiration_timestamp`. An atomic Redis Lua script sweeps expired holds (`ZREMRANGEBYSCORE`) and validates active capacity (`ZCARD`) before reserving, completely eliminating quota leakages caused by standalone key expiration.
    - `REDEEMED`: Upon successful payment verification (`PAYMENT_PAID`), the reservation is atomically committed to the persistent database (`orders_coupon_usages`) and the user hold is purged from Redis.
    - `RELEASED`: If the checkout is abandoned, cancelled (`ORDER_CANCELLED`), or the 15-minute payment window times out, the hold naturally expires and is pruned by the Lua sweep, immediately releasing the coupon quota for other students.
- **"Ask Parent to Pay" Workflow (অভিভাবককে দিয়ে পরিশোধ করান):**
  - Students selecting courses at checkout can delegate payment to their parents by providing the parent's mobile phone number or email address.
  - The system generates an unalterable, cryptographically signed 24-hour payment request URL: `https://porasuna.com/pay/req/{uuid}`.
  - Automated SMS and WhatsApp messages are instantly dispatched to the parent: *"আপনার সন্তান [কোর্সের নাম]-এ ভর্তির জন্য পেমেন্ট রিকোয়েস্ট পাঠিয়েছে। ফি: ৳[মূল্য]। পরিশোধের লিঙ্ক: [URL] (মেয়াদ ২৪ ঘণ্টা)।"*
  - Parents can pay securely from their own bKash, Nagad, or Bank cards; upon payment confirmation, the student is instantly enrolled and both student and parent receive SMS confirmation and PDF invoices.
- **Dynamic Coupon & Promotion Engine:**
  - Support Percentage discounts (e.g., 20% off), Fixed discounts (e.g., ৳500 off), First-order promos, Course-specific codes, and Category vouchers.
  - Granular validation rules: `min_order_amount`, `max_discount_cap`, `valid_until`, `max_uses_total`, `max_uses_per_user`.
  - Real-time coupon validation endpoint (`/api/v1/orders/coupons/validate`) with contra-revenue ledger integration.

### 5.2 Module 2: Student Authentication, Smart 2-Device Lock & Security Guard
*Priority: P0 (Must Have)*
- **Universal Dual-Identifier Authentication (Email OR Mobile Phone):**
  - **Single Input Field:** Students, Teachers, Admins, and Parents can register and log in using either their **Email Address** OR **Mobile Phone Number**.
  - **Dual OTP Channels:** Verification codes (OTPs) can be dispatched via **Transactional Email (SendGrid/SMTP)** or **Bangladeshi Bulk SMS (Greenweb/SSL Wireless)** based on user preference.
  - **Web Applications:** High-security `HttpOnly`, `SameSite=Lax`, `Secure` cookies.
  - **Mobile / Flutter:** RFC 6750 `Authorization: Bearer <jwt_token>` header.
- **2-Device Enforcement Policy:**
  - Maximum 2 registered active devices per student account (e.g., Phone + Laptop).
  - Track `device_fingerprint` (Canvas hash + Client UUID), `device_name`, `ip_address`, and `last_active_at`.
  - On 3rd device login attempt: Return `HTTP 409 Conflict` with active device list and short-lived `pending_login_token` (5-minute signed JWT).
  - **Self-Service Device Swap:** Student can replace 1 older device via `/api/v1/auth/device/replace` authorized by `pending_login_token` (Rate-limited to **2 swaps per calendar month**).
  - **Admin 1-Click Reset:** Administrative override endpoint `/api/v1/admin/users/{id}/reset-device` to clear all device slots instantly.
  - **Concurrency Guard:** Atomic Redis distributed lock with UUID token (`SET lock:login:{uid} {token} NX PX 5000`) and safe Lua script release.
- **Rate Limiting, Anti-DoS Auth & OTP Abuse Protection:**
  - **Anti-DoS Lockout Policy (Zero Student Lockout):** To prevent malicious actors from locking out students before high-stakes model tests, **the student's user account itself is NEVER locked globally**. Instead:
    - Failed login attempts trigger progressive delays (1s, 2s, 4s, 8s) per client.
    - After 3 failed attempts, Cloudflare Turnstile CAPTCHA becomes mandatory.
    - After 5 consecutive failed attempts from an IP or client fingerprint, only that specific **IP / Device Fingerprint** is rate-limited for 15 minutes. The student can still log in from their registered phone or laptop.
  - **Phone Normalization (E.164):** All phone numbers are strictly sanitized and stored in E.164 international format (e.g., `+8801XXXXXXXXX`) during registration, login, and SMS dispatch, eliminating duplicate account vulnerabilities.
  - **Email & SMS OTP Adaptive 3-Tier Rate Limiting (Coaching Center & Shared Wi-Fi Friendly):**
    - **Tier 1 (User / Identifier):** Minimum 60-second cooldown between consecutive OTP requests; maximum 5 OTP requests per phone number and email address per 24 hours (preventing SMS toll fraud and email bombing). Maximum 3 verification attempts per issued OTP code before code invalidation.
    - **Tier 2 (Device Fingerprint):** Maximum 10 OTP requests per hardware/browser fingerprint per 24 hours.
    - **Tier 3 (Shared Network IP - Leaky Bucket):** To prevent blocking legitimate students in coaching centers, student hostels, and university campuses who share a single public IP address, the system applies a **Leaky Bucket Velocity Limiter (capacity: 60 OTPs per IP per hour)**. If a high-velocity burst occurs on a shared IP, instead of dropping requests, students are presented with a **Cloudflare Turnstile CAPTCHA** challenge, preserving the "Zero Student Lockout" policy.
    - Cloudflare Turnstile CAPTCHA verification required before issuing registration OTP or retrying failed logins.



- **Mandatory TOTP MFA for Sensitive Roles:**
  - `SUPER_ADMIN`, `FINANCE_CHECKER`, and `FINANCE_MAKER` require mandatory Google Authenticator / TOTP Multi-Factor Authentication upon login.
  - High-risk operations (voucher posting, payout approvals, refunds) mandate **Step-Up Authentication (Re-Prompt OTP/TOTP)**.
- **Support Agent Device Reset Guard & Audit:**
  - `SUPPORT_AGENT` 1-click device reset requires student OTP verification on their registered mobile number, preventing account hijacking via social engineering.
  - Every reset event is immutably logged in `support_device_reset_audits` capturing agent ID, timestamp, IP, session, and administrative rationale.
- **Automated Weekly Parent Digest:**
  - Every Friday afternoon, an automated SMS and Email digest is dispatched to linked parents summarizing student weekly attendance percentage, model test scores, and upcoming installment reminders.

### 5.3 Module 3: Student Learning Dashboard & Journey
*Priority: P0 (Must Have)*
- **Central Learning Workspace:**
  - "Continue Learning" banner showing exact lesson and video progress.
  - "Upcoming Live Classes" with dynamic countdown timer.
  - "Pending Homework & Exams" with deadline alerts.
  - "Recent Exam Results & Teacher Feedback" scorecard.
  - "My Devices" view allowing self-swap management.

### 5.4 Module 4: Course, Cohort & Curriculum Management System
*Priority: P0 (Must Have)*
- **Tri-Partite Content Model:**
  - **Course:** Reusable educational curriculum (Course → Module/Chapter → Lesson → Topic).
  - **Cohort / Batch:** Scheduled delivery instance (e.g., "HSC 2026 Batch A", "Web Dev Cohort 4").
  - **Commerce Product:** Purchasable entitlement with pricing and access duration.
- **Topic Content Types:** Video Lecture, Live Class Session, Study Sheet, Practice Quiz, Assignment Submission.
- **Batch Expiration & Access Extensions:**
  - Support `access_valid_until: Date` timestamp on enrollments.
  - Upon batch expiration, video and sheet access locks while retaining historical test results and certificates.
  - Students can purchase discounted "Access Extension" entitlements.
- **Central Entitlement Service (`can_access` Engine):**
  - Single authoritative backend gatekeeper governing all student resource requests:
    `can_access(user: User, resource_type: ResourceType, resource_id: UUID) -> EntitlementDecision(allowed: bool, delivery_mode: DeliveryMode, reason: str)`
  - **Clean Architectural Separation of Concerns:**
    1. **Resource Ownership & Validity Evaluation (Cached):** Evaluates if user has an active enrollment, verifies order status (`PAID` or `PARTIALLY_PAID` with milestone check), and confirms `access_valid_until >= now()`.
    2. **Device Slot Compliance (Evaluated at Middleware, NOT Cached in Entitlement):** Because device slots depend on the active request session, device slot verification executes per-request at the API gateway / middleware layer. This eliminates the cache device-bypass vulnerability entirely.
    3. **Content Delivery Mode:** Determines `delivery_mode` (`NATIVE_DOWNLOAD` when `is_downloadable = True` vs `CLEAN_DRM` when `False`).
  - **Versioned Key Invalidation (O(1) Performance):**
    - Cache key incorporates user and resource versions: `ent:{uid}:v{user_ver}:{type}:{id}:v{res_ver}`.
    - TTL set to: `min(60, seconds_until_access_expiry)`.
    - Invalidation requires merely incrementing `user_ver` (on refund revocation, installment lock, device reset) or `res_ver` (on instructor `is_downloadable` toggle), avoiding expensive Redis key pattern scans.

### 5.5 Module 5: PORASUNA Custom Hardened Video Player
*Priority: P0 (Must Have)*
- **Multi-Source Video Engine:**
  - YouTube Unlisted (embedded via custom player shield).
  - Google Drive video streaming proxy.
  - Bunny.net HLS Tokenized Stream (secure signed tokens with IP/expiry lock).
  - Direct MP4 / HTML5 video.
- **Zero-Click Piracy Shield:**
  - Invisible click-interception overlay (`pointer-events: none` on iframe, `pointer-events: auto` on custom UI).
  - Students cannot click YouTube logos, channel titles, or "Watch on YouTube" links.
  - Universal context menu block (`onContextMenu` preventDefault).
  - Keyboard shortcuts (`Space` = Play/Pause, `F` = Fullscreen, `M` = Mute, `Left/Right` = 10s seek).
- **Auto-Resume & Progress Tracking:**
  - Timestamp saved to Redis/PostgreSQL every 5 seconds.
  - Player automatically resumes from the last-watched position.


- **Audio-Only & Data-Saver Mode for Rural Students:**
  - Built-in "Audio Only" toggle designed for 2G/3G low-bandwidth connections in rural Bangladesh.
  - Stops video segment decoding, streams lightweight audio, and retains the active lecture sheet canvas, saving up to 90% mobile data bandwidth.
- **Timestamped Doubt-Solving & Q&A Engine:**
  - Students can pause lecture playback at any timestamp (e.g. 14m 25s) to submit contextual academic questions.
  - Teacher/TA portal displays questions pinned to exact video frames with 1-click jump-to-timestamp playback and mathematical LaTeX response inputs.
  - Peer upvoting and 1-click promotion to Lecture FAQs.

### 5.6 Module 6: Multi-Platform Live Class & Webinar Hub
*Priority: P0 (Must Have)*
- **Supported Live Platforms:**
  - **Google Meet (`google_meet`):** 1-click meeting join with automated status badge.
  - **Zoom (`zoom`):** Direct meeting launch with meeting ID and passcode.
  - **Jitsi Meet (`jitsi`):** In-portal embedded meeting room (`@jitsi/react-sdk`) without installing external software.
  - **Custom Webinar / Facebook Live (`webinar` / `facebook`):** Custom webcast/stream embed.
- **Dynamic State Engine:** Real-time countdown (`Starts in: Xd Xh Xm Xs`) switching to `🔴 Live Now` pulsing badge at class start time.
- **Live Attendance Logging:**
  - When student clicks "Join Class" or connects via the in-portal Jitsi room, create a `LiveClassAttendance` timestamp record.
  - Enables teachers and parents to view attendance percentages for cohorts.
- **Live-to-Recorded Archival:** Post-session recording link converts the live class into a recorded video topic.

### 5.7 Module 7: Universal Downloadable ON/OFF Permission Engine
*Priority: P0 (Must Have)*
- **The Universal Toggle Switch:**
  - Available across: (1) Course Lecture Attachments, (2) Digital E-Book Store, and (3) Materials Library.
  - **Switch ON [Green] (Downloadable):** Displays active "Download PDF" button; standard PDF download and printing allowed.
  - **Switch OFF [Gray] (Not Downloadable):** Hides direct file URL; routes document exclusively through the Clean DRM Reader.
- Backend authorization strictly checks `is_downloadable: bool` before serving raw file buffers.

### 5.8 Module 8: Clean DRM Canvas Document Reader
*Priority: P0 (Must Have)*
- **Zero Watermark Canvas:** Clean, distraction-free reading with **no floating name or phone number watermarks**.
- **Native Navigation:** Fullscreen toggle, clickable table of contents (TOC), and active document hyperlinks.
- **Copy & Print Deterrence:** `user-select: none`, right-click disabled, keyboard shortcuts (Ctrl+P, Ctrl+S, Ctrl+C) intercepted.
- **RAM DOM Wipe:** Viewport DOM wiped on `beforeprint` event to prevent browser print-to-PDF scraping.
- **Google Drive Pop-out Bypass:** Strips default Google Drive viewer toolbars and external pop-out redirects.

### 5.9 Module 9: High-Concurrency Examination & Practice Lab (Enterprise Exam Engine)
*Priority: P0 (Must Have — Complete High-Throughput Specification)*
- **Question Types:** MCQs (Single/Multiple choice), Creative/CQ (Written with file upload), Short questions.
- **Equation Rendering:** Seamless MathJax 3 LaTeX formula rendering (`tex-svg.js`) in questions and options.
- **Server-Authoritative Clock & Dual Timing Windows (Leak Prevention):**
  - **Competitive Live Exams (Model Tests):** Strict **Fixed Global Window (`global_start_time` & `global_end_time`)**. All candidates must submit by `global_end_time` regardless of when they start (late entrants only receive remaining time; zero extensions). The server terminates all live attempts simultaneously at deadline, completely preventing post-completion question leaks.
  - **Practice / Self-Paced Quizzes:** Flexible duration calculated per attempt (`attempt_end_time = start_time + duration`).
  - The client UI countdown uses browser monotonic timing (`performance.now()`) with periodic resync from `/api/v1/exams/{id}/time` every 60 seconds.
- **Client-Side IndexedDB Offline Buffer & Sequence Acknowledgement:**
  - Student answer clicks are immediately persisted in client-side `IndexedDB` with a local sequence number (`seq_no`).
  - The backend returns an acknowledgement receipt (`ack_seq_no`) once the answer is persisted in Redis.
  - In network failure or WiFi dropouts, the client buffers answers locally and automatically flushes them with exponential backoff upon reconnection.
- **High-Throughput Redis Key Architecture & Data Structures:**
  - **Live Answer Auto-Save:** `HSET exam:{exam_id}:student:{user_id} {question_id} {selected_option_id}` (Sub-5ms write latency).
  - **Student Heartbeat & State:** `SET exam:{exam_id}:student:{user_id}:state "in_progress" EX {exam_duration + 300}`.
  - **Instant Merit Leaderboard:** `ZADD exam:{exam_id}:leaderboard {final_score} {user_id}`.
  - **Instant Top-100 Extraction:** `ZREVRANGE exam:{exam_id}:leaderboard 0 99 WITHSCORES` (< 1ms execution).
- **Dual Independent Redis Instances (Zero Task Loss Architecture):**
  - **`redis-cache` (Port 6379, 1GB RAM, `volatile-lru`):** Dedicated to catalog cache, session metadata, and rate-limit buckets. Keys with explicit TTLs (catalog/response caches) are evicted under memory pressure, preserving active student sessions and security states.
  - **`redis-exam-state` (Port 6380, 2GB RAM, strict `noeviction` + `appendonly yes` + `appendfsync everysec`):** Dedicated to live exam state, distributed locks, real-time leaderboards, and the **ARQ `high_priority` queue** (OTP, payment callbacks, invoices). Guaranteed zero data loss across server restarts.
- **Automated Negative Marking & Tie-Breaking Engine:**
  - Mathematical Scoring Formula:
    $$\text{Marks} = (N_{correct} \times M_{pos}) - (N_{incorrect} \times M_{neg})$$
    where $M_{pos} = 1.0$ (or question marks), $M_{neg} \in \{0.00, 0.25, 0.50, 1.00\}$ (configurable per exam), and unanswered questions incur 0 penalty.
  - **Fair Tie-Breaking Composite Score in Redis Sorted Sets:**
    - Speed is mathematically encoded into the leaderboard score:
      $$\text{Leaderboard Score} = \text{Marks} + \left(1 - \frac{\text{TimeTakenSeconds}}{\text{TotalExamSeconds}}\right) \times 0.0001$$
- **Client Full-Payload Backup & Durable 202 Accepted:**
  - At final submit, the client sends its complete IndexedDB answer-map backup.
  - The backend returns **`HTTP 202 Accepted`** strictly after the submission payload is committed to the persistent `redis-exam-state` stream/queue.
- **Lazy / On-Demand WeasyPrint OMR PDF Generation (CPU Starvation Prevention):**
  - Batch generation of 10,000 WeasyPrint PDFs during mass submission is strictly prohibited to avoid CPU event-loop starvation.
  - ARQ evaluation workers write raw student scores, negative marking subtotals, and percentile ranks to Redis and PostgreSQL in sub-second batches.
  - Graphical OMR scorecard PDFs are generated on-demand when student/parent clicks "Download OMR Card" and permanently cached in Cloudflare R2.
- **Answer Key Revision & Automated Re-scoring Engine:**
  - Includes `exam_answer_key_revisions` audit tracking.
  - In the event of an official answer key discrepancy or question drop, Academic Operators can submit an approved correction triggering `re_evaluate_exam(exam_id, revision_id)`.
  - The system recalculates all student marks, updates OMR summaries, and atomically reconstructs the Redis Sorted Sets leaderboard without idempotency deadlocks.
- **MCQ + Written (CQ) Composite Ranking:**
  - Total Merit Score = MCQ Auto-Graded Score + CQ Teacher-Graded Score (from Drive script review).
  - Displays provisional MCQ merit rank instantly, and publishes final composite rank once teacher script grading completes.
- **Dedicated Priority Queues & Worker Segregation:**
  - **Queue 1 (`high_priority`):** Transactional OTPs, payment callbacks, enrollment activation, and PDF invoice generation.
  - **Queue 2 (`bulk_evaluation`):** Exam answer evaluation, re-scoring workers, and Meta CAPI telemetry.

### 5.10 Module 10: Student Google Drive Submissions & Teacher Grading Portal
*Priority: P0 (Must Have)*
- **Student Submission Pipeline & Immutability Snapshot:**
  - Students complete written exam scripts or homework on paper, photograph/scan to PDF, upload to their personal Google Drive, and submit the shareable URL.
  - **Drive Metadata Snapshot:** At submission, the backend calls Google Drive API / URL inspector and permanently records `drive_file_id`, `file_size_bytes`, `mime_type`, and `modified_time_at_submission`. Any post-deadline modification of the file is flagged as disqualified (`LATE_EDIT_DISQUALIFIED`).
  - **Cloudflare R2 Immutable Submission Archive:** Upon submission, an automated background task downloads and archives an immutable PDF/image snapshot of the student's submission to Cloudflare R2 object storage (`student-submissions/{submission_id}.pdf`). This guarantees uninterrupted teacher evaluation and permanent academic records even if the student subsequently unshares or deletes the Google Drive file.
- **Server-Side Request Forgery (SSRF) Protection (OWASP Compliant):**
  - Strict host allowlist limited to `drive.google.com` and `docs.google.com`.
  - Rejection of private, internal, and link-local IP addresses (`127.0.0.1`, `localhost`, `::1`, `169.254.169.254` Cloud metadata, RFC 1918 subnets `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`).
  - Pre-request DNS resolution checks and redirect hop validation to prevent DNS rebinding attacks.
- **Teacher Split-Screen Grading Workspace:**
  - **Left Pane:** Embedded Google Drive script viewer with zoom and page controls.
  - **Right Pane:** Grading rubric, question-by-question marks entry, qualitative feedback box, and "Publish Grade" action.
  - Immediate notification and result card updates on the student dashboard.

### 5.11 Module 11: Education Commerce, Multi-Mode bKash & Order Pipeline
*Priority: P0 (Must Have)*
- **Tri-Mode bKash Engine:**
  - `live_pgw`: Official bKash Tokenized Checkout API (`create`, `execute`, `query`).
  - `sandbox_sim`: Local development simulator modal styled in official bKash pink (`#e2136e`), accepting mock OTP (`123456`) and PIN (`12121`) for instant testing.
  - `manual_trx`: Student submits Send Money Transaction ID (TrxID) and sender phone number for administrator manual review.

> [!CAUTION]
> **`sandbox_sim` MUST be gated by a strict environment check. The mock OTP (`123456`) and PIN (`12121`) must NEVER be accepted in a production environment.**
>
> **Implementation Rule:** The `sandbox_sim` mode MUST be enabled **only** when `DJANGO_ENV=development` or `BKASH_MODE=sandbox` is explicitly set in the server's environment variables. If `DJANGO_ENV=production` is detected, the backend must refuse to load the sandbox simulator route entirely — returning `HTTP 403 Forbidden`. This prevents accidental course unlocking in production via the mock OTP. The frontend remote config (`/api/v1/core/config`) must also suppress the sandbox UI when in production mode.
- **Decoupled 3-Axis Order, Payment & Fulfillment State Machines:**
  - **`order_status`:** `ORDER_PENDING` → `ORDER_CONFIRMED` → `ORDER_PROCESSING` → `ORDER_COMPLETED` | `ORDER_CANCELLED`.
  - **`payment_status`:** `PAYMENT_UNPAID` → `PENDING_VERIFICATION` (Manual TrxID with 24-hr review window) → `PAYMENT_PROCESSING` → `PAYMENT_PAID` | `PARTIALLY_PAID` | `COD_PENDING` | `REFUND_FROZEN` → `REFUNDED` (or returns to `PAYMENT_PAID` if refund rejected) | `PAYMENT_FAILED`.
  - **`fulfillment_status`:** `UNFULFILLED` → `PACKED` → `SHIPPED` → `DELIVERED` | `RETURNED_UNDELIVERED` | `RETURNED_DEFECTIVE`.
  - **Item-Level Entitlement Granularity in Mixed Carts:** Entitlement decisions (`can_access`) are evaluated strictly at the `order_item` level rather than order-wide. If a customer purchases a digital course and a physical book in a single order, a returned physical parcel (`RETURNED_UNDELIVERED`) updates logistics status without affecting or revoking access to the digital course.
  - **COD Decoupling:** For physical books, shipment occurs while payment is `COD_PENDING`. When courier delivers and collects cash, payment updates to `PAYMENT_PAID` and fulfillment updates to `DELIVERED`.
  - **Manual Payments (24-Hour Timeout Window):** Orders with `payment_status = 'PENDING_VERIFICATION'` bypass the 15-minute checkout timeout and remain active for 24 hours for finance maker audit.
  - **Watch Progress Snapshot on Refund Request:** When a student clicks "Request Refund", the system freezes `refund_watch_progress_snapshot = current_progress` at that exact timestamp. Eligibility (< 15%) is evaluated solely against the snapshot, preventing students from exhausting courses while awaiting administrative review. If refund is rejected, payment state reverts to `PAYMENT_PAID` and royalties return to normal escrow.
- **Installment (কিস্তি) Proportional Royalty Recognition:**
  - For courses purchased via installments, instructor royalties are **strictly accrued in proportion to each collected installment cash payment** (e.g., 70% of the actual installment received).
  - Uncollected installment balances are tracked in `Accounts Receivable (10211000)`. If a student drops out after Installment 1, the platform never owes uncollected royalties on future installments. Uncollectible installments are written off to `Bad Debt Expense (50180030)`.
- **48-Hour Payout Escrow & Dispute Freeze:**
  - Instructor royalties and affiliate commissions are credited to their ledger accounts immediately upon sale, but enter an **"Escrow / Pending"** state.
  - Earnings become strictly **"Withdrawable" only after the 48-hour student refund window has expired** (`withdrawable_at = order.paid_at + 48h`).
  - **Dispute Freeze:** If a student files a refund request at any point during the 48-hour window, the associated royalties and commissions transition immediately into `FROZEN_PENDING_DISPUTE` status, preventing automated release until resolved by finance review.
- **Physical Book Returns & Inventory Costing (FIFO):**
  - **Undelivered Returned COD Parcels (RTO):** If a parcel is returned undelivered by the courier, warehouse stock is unreserved back to inventory (`Reserved Stock → Available Stock`). **No COGS reversal is posted** because COGS is strictly recognized upon delivery. The return shipping fee is expensed: `Debit: Courier Delivery Expense (50180015)`, `Credit: Accounts Payable - Logistics Partner (20101000)`.
  - **Delivered Returns / Replacements & Damaged Scrap Write-Off:** If a customer accepts delivery and subsequently returns a defective copy, defective goods are not returned to active saleable inventory at full value. They are recognized in a damaged inventory asset or written off: `Debit: Damaged/Defective Book Inventory Asset (10300050) / Inventory Write-Off Expense (50180035)`, `Credit: Cost of Goods Sold - COGS (50110000)`.
- **Platform Promotional Discount Absorption Policy:**
  - Promotional discounts (coupons) are absorbed by the platform as a Contra-Revenue (`Debit: 40109000`) and do not reduce the instructor's contractual gross royalty percentage, unless an instructor contract explicitly enables proportional discount sharing (`deduct_discounts = TRUE`).
- **Payment Idempotency & Double-Charge Protection:**
  - Checkout initiation requires an `Idempotency-Key: UUID` header.
  - Mandatory PostgreSQL `UNIQUE` constraint on `orders_payments.trx_id`. Duplicate webhook or callback attempts return existing order status with `200 OK` without creating duplicate vouchers or double-crediting student enrollments.
- **Server-to-Server Verification Guard:**
  - Payment success cannot be declared by client callback alone. Backend must execute a mandatory **Server-to-Server Re-Query** (`/tokenized/checkout/query-payment`) before marking orders as `PAID`.
- **Physical vs. Digital Distinction & Cash on Delivery (COD):**
  - `DIGITAL`: Instant access to course/e-book + Downloadable Switch.
  - `PHYSICAL`: Prompts recipient name, mobile, district, delivery address, and calculates courier shipping fees (৳60 Inside Dhaka, ৳120 Outside Dhaka) via Steadfast/Pathao Courier API integration.
  - **Cash on Delivery (COD) Pipeline:** Physical study books support COD. Automated consignment booking via Steadfast/Pathao API generates parcel tracking IDs; courier webhook syncs delivery statuses (`In-Transit`, `Delivered`, `Returned`) and manages COD cash collection clearing.
- **Installment (কিস্তি) Payment System:**
  - Available for high-ticket academic & skills courses (e.g., courses priced $\ge$ ৳5,000).
  - Flexible schedules: 2 or 3 installments (e.g., ৳2,000 upfront + ৳1,500 at Day 30 + ৳1,500 at Day 60).
  - **Milestone-Based Course Access:** Initial installment unlocks starting modules/chapters; subsequent modules lock automatically with an "Installment Due" prompt until next installment payment.
  - Automated 7-day grace period with SMS payment reminders sent at $T-3$, $T$, and $T+3$ days.
  - Financial ledger tracks uncollected balances in `Accounts Receivable (10211000)` until fully cleared.
- **Statutory Refund & Instructor Clawback Engine:**
  - **Eligibility Gate:**
    1. Refund requested within 48 hours of payment timestamp (`order.paid_at + 48h >= now()`).
    2. Total video watch progress strictly < 15% across the enrolled course topics.
    3. **Certificate Block:** No course completion certificate generated or claimed (`is_certificate_issued == FALSE`). If certificate is already issued, refund request is rejected (`HTTP 422 REFUND_BLOCKED_CERTIFICATE_ISSUED`).
  - **Two-Step Approval Workflow:** Student submits refund request with reason → Admin / Finance Approver reviews automated telemetry (watch percentage and transaction logs).
  - **Execution & Financial Reversal (Transactional Outbox):**
    - On approval, backend calls official bKash Refund API (`/tokenized/checkout/payment/refund`).
    - Within a single `transaction.atomic()` block: order status updates to `REFUNDED`, enrollment is revoked, and an offsetting Reversal Journal Voucher (`reverse_tnx = 1`) is posted:
      - `Debit: Course Sales Revenue ৳1,500` (Platform revenue reversal)
      - `Debit: Teacher Payable Liability ৳3,500` (Instructor royalty clawback)
      - `Credit: bKash Clearing Account ৳5,000` (Refund disbursement)
    - If instructor royalty was already disbursed, a negative balance is carried forward against future course sales for that instructor.

---

### 5.12 Module 12: Enterprise Double-Entry Accounting & Financial Management
*Priority: P0 (Must Have — Complete Audited Specification)*

PORASUNA provides a complete, statutory education-business double-entry accounting system.

```mermaid
flowchart TD
    subgraph Step1 ["1. Payment Collection (Order Placed)"]
        OrderPaid["Student pays ৳5,000 via bKash"] --> JV_Col["Collection Journal Voucher (JV-COL-001)"]
        JV_Col --> DebitClearing["Debit: bKash Clearing Account ৳5,000"]
        JV_Col --> CreditRev["Credit: Course Sales Revenue ৳1,500 (30%)\nCredit: Teacher Payable Liability ৳3,500 (70%)"]
    end
    
    subgraph Step2 ["2. Gateway Settlement (T+2 Days)"]
        SettleNotice["bKash net transfer ৳4,950 (Fee ৳50)"] --> JV_Set["Settlement Journal Voucher (JV-SET-001)"]
        JV_Set --> DebitBank["Debit: Bank Current Account ৳4,950"]
        JV_Set --> DebitFee["Debit: Payment Gateway Fee Expense ৳50"]
        JV_Set --> CreditClearing["Credit: bKash Clearing Account ৳5,000"]
    end

    DebitClearing -.->|Clearing Balance Returns to ৳0.00| CreditClearing
```

#### 5.12.1 Chart of Accounts (COA) Architecture
The COA is structured under 5 root account types, modernizing legacy `acc_chart_of_accounts`:
1. **Assets (`10000000`):**
   - Fixed Assets (`10100000`)
   - Current Assets (`10200000`): Cash in Hand (`10214110`), Bank Balance (`10215001`), Accounts Receivable (`10211000`).
   - **Physical Book Inventory (`10300000`):** Asset value of printed book stock in warehouse (FIFO valuation).
   - **Gateway Clearing Accounts:** `10215101` (bKash Clearing), `10215102` (Nagad Clearing), `10215103` (SSLCommerz Clearing), `10215104` (Courier COD Clearing).
2. **Liabilities (`20000000`):**
   - Current Liabilities (`20100000`): Accounts Payable (`20101000`), Customer Advance (`20102000`).
   - **Teacher Payable Liabilities (`20103000`):** Accrued royalties owed to instructors (subject to 48-hr refund escrow).
   - **Affiliate Payable Liabilities (`20105000`):** Accrued commissions owed to marketing affiliates (subject to 48-hr refund escrow).
   - **VAT/Tax Payable (`20104000`):** Output VAT collected from students.
3. **Equity (`30000000`):** Retained Earnings (`30100000`), Opening Balance Equity (`30200000`).
4. **Income (`40000000`):** Academic Course Sales (`40101000`), Skills Course Sales (`40102000`), E-Book Sales (`40103000`), Physical Book Sales (`40104000`), **Courier Delivery Fee Income (`40105000`)**.
   - **Contra-Revenue Account:** `Sales Discounts & Coupon Allowances (40109000)` (Debit normal balance reducing gross revenue).
5. **Expenses (`50000000`):** 
   - **Cost of Goods Sold - COGS (`50110000`):** Acquisition and printing cost of delivered physical books.
   - Operating Expenses: Payment Gateway Fees (`50180005`), Teacher Commission Expense (`50180010`), Courier Delivery Expense (`50180015`), Affiliate Commission Expense (`50180025`), **Bad Debt Expense (`50180030`)**, Server/Cloud Hosting (`50180020`), Ads/Marketing (`50401000`).

#### 5.12.2 Balanced Journal Voucher Engine & Deferred Constraint Trigger
- **Draft Voucher Flexibility & Two-Way Deferred Balance Verification:** Finance makers can draft multi-line vouchers incrementally (`status = 'DRAFT'`). To ensure zero unbalanced vouchers can ever be committed, PostgreSQL enforces two complementary deferred constraint triggers:
  1. `trg_check_voucher_balance AFTER INSERT OR UPDATE ON journal_items DEFERRABLE INITIALLY DEFERRED`
  2. `trg_check_voucher_balance_on_post AFTER UPDATE OF status ON journal_vouchers DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.status = 'POSTED') EXECUTE FUNCTION fn_verify_voucher_balance();`
  - When transitioning `DRAFT → POSTED`, the trigger verifies $\sum \text{Debit} \equiv \sum \text{Credit}$ at transaction `COMMIT`; any fractional mismatch rolls back the entire transaction.
- **Posting Stored Procedure (`post_journal_voucher`):**
  - All voucher postings execute strictly through a transactional PostgreSQL function `post_journal_voucher(voucher_id, checker_id)` that validates approver permissions and mathematical balance before setting status.
- **Maker-Checker Database Constraints:**
  - `CHECK (status != 'POSTED' OR approved_by_id IS NOT NULL)` ensures posted vouchers cannot bypass approval via NULL.
  - `CHECK (approved_by_id IS NULL OR created_by_id != approved_by_id)` guarantees independent four-eyes review.
- **System Bot vs Human Maker-Checker Scope:**
  - Automated gateway collection vouchers (`JV-COL`) are generated and posted by system bot (`is_system_bot = TRUE`) based on server-to-server bKash `/query-payment` cryptographic verification.
  - CSV Settlement batches (`JV-SET`), instructor payouts, manual TrxIDs, and student refunds strictly require human Maker-Checker execution (`FINANCE_MAKER` stages drafts; `FINANCE_CHECKER` audits and posts).
- **Strict Database-Level Immutability Guard:** The `trg_protect_posted_journals` trigger enforces that once a voucher has `status = 'POSTED'`, any `UPDATE` or `DELETE` attempt on `journal_items` or the parent `journal_vouchers` record is blocked with a database exception (`RAISE EXCEPTION 'Cannot modify or delete items of a POSTED voucher'`). Corrections must be made strictly via offsetting **Reversal Journal Vouchers** (`reverse_tnx = 1`).

#### 5.12.3 Gateway Settlement & Bank Reconciliation Workflow

> [!IMPORTANT]
> The Collection JV must split the credit side into Revenue + Teacher Payable, **not** credit the full amount to Revenue. The diagram in §5.12 is the authoritative source of truth.

1. **Payment Collection Event (JV-COL):**
   - `Debit: bKash Clearing Account (Asset) ৳5,000`
   - `Credit: Course Sales Revenue (Income) ৳1,500` ← Platform 30%
   - `Credit: Teacher Payable Liability ৳3,500` ← Instructor 70%
   - *Rule: Debit (৳5,000) = Credit (৳1,500 + ৳3,500) ✓ Balanced*

2. **Settlement Event — T+2 Days (JV-SET):**
   - `Debit: Bank Current Account (Asset) ৳4,950`
   - `Debit: Payment Gateway Fee Expense ৳50`
   - `Credit: bKash Clearing Account (Asset) ৳5,000`
   - *Rule: Debit (৳4,950 + ৳50) = Credit (৳5,000) ✓ Balanced*

3. **Reconciliation Target:** Complete settlement brings the bKash Clearing Account balance to **৳0.00**. Partial settlements maintain an outstanding clearing balance. Duplicate settlements are rejected via the unique `trx_id` database constraint.
4. **bKash & Bank Settlement CSV Auto-Reconciliation & Maker-Checker Governance:**
   - **1-to-N Settlement Batch Architecture:** A single bank settlement advice or bKash payout remittance maps to multiple individual transactions (`SETTLEMENT_BATCHES 1 ──< PAYMENTS`).
   - **Maker-Checker Enforcement (No Auto-Posting):**
     - Junior Accountant (`FINANCE_MAKER`) uploads official statement CSVs.
     - System automatically matches `trx_id` against pending clearing entries, verifies configurable gateway fees, and stages a **`SettlementBatch (Draft)`** with associated draft journal vouchers.
     - Senior Accountant / Approver (`FINANCE_CHECKER`) audits the batch discrepancy report and clicks "Approve & Post".
     - **Database Constraint:** Strict PostgreSQL constraint `CHECK (created_by_id != approved_by_id)` guarantees that no single user can create and self-post financial vouchers. Even `SUPER_ADMIN` cannot self-approve their own drafts.

#### 5.12.4 Statutory Financial Statements Engine
The system generates official financial reports derived dynamically from posted journal vouchers:
1. **Trial Balance:** Verification that total debits equal total credits across all COA heads.
2. **Balance Sheet:** Assets = Liabilities + Equity at any specific date.
3. **Profit & Loss Statement (Income Statement):** Operating Revenue minus Cost of Sales and Operating Expenses.
4. **Statement of Cash Flows:** Cash flow movements categorized by Operating, Investing, and Financing activities.
5. **General Ledger & Sub-Ledgers:** Running balance by account with date and voucher filters.
6. **Accounts Payable (AP) & Accounts Receivable (AR) Aging Reports.**
7. **Tax & VAT Reports.**

#### 5.12.5 Teacher / Instructor Royalties & Payouts
- Configurable revenue share defined per course in `InstructorContract` (e.g., 70% Teacher, 30% Platform).
- Automatic liability credit upon sale: `Credit: Teacher Payable Liability ৳3,500` (70% of ৳5,000).
- Teacher payout request portal: Teachers request withdrawal to their bKash/Nagad/Bank account; admin approval debits `Teacher Payable` and credits `Bank Current Account`.

#### 5.12.6 Maker-Checker & Accounting Period Closing
- Separate permissions for Journal Creation (Maker) and Journal Posting (Checker).
- Accounting periods (monthly/yearly) can be officially closed by Admin, preventing backdated entry insertions.

#### 5.12.7 Monetary Database Precision Standard
- All monetary fields in PostgreSQL must strictly use **`NUMERIC(14,2)`** or **`NUMERIC(16,2)`** (supporting values up to ৳999,999,999,999.99).
- Floating point (`FLOAT`/`DOUBLE`) is strictly forbidden to eliminate legacy MySQL `decimal(8,2)` overflow crashes.

---

### 5.13 Module 13: Growth Marketing, Meta CAPI & Analytics
*Priority: P0 (Must Have)*
- **Dual-Layer Conversions Tracking:**
  - **Client-Side:** Meta Pixel (`fbq`) and Google Analytics 4 (`gtag`) for standard page views and checkout initiation.
  - **Server-Side Meta CAPI:** Django Ninja background worker dispatches `Purchase` events directly to the Facebook Graph API upon payment confirmation.
  - **Event Deduplication:** Uses shared `order.uuid` as `event_id` across client and server events to ensure 100% attribution without double counting.
- **UTM & Referral Tracking:** Captures `utm_source`, `utm_medium`, `utm_campaign`, and `affiliate_code` in user sessions and links them to the order for accurate ROAS reporting.
- **Affiliate Partner & Ambassador Commission Engine:**
  - Dedicated self-service Affiliate Portal for educational influencers, campus ambassadors, and top alumni.
  - Unique tracking links (`porasuna.com/course/xxx?ref=AMBASSADOR10`) with 30-day attribution cookie window.
  - Automated commission calculation (e.g., 10% on confirmed course sales) credited to `Affiliate Payable Liability (20105000)`.
  - Affiliate payout request workflow: Affiliates request withdrawal to bKash/Nagad/Bank upon reaching minimum threshold (e.g., ৳1,000); finance approval debits `Affiliate Payable` and credits `Bank Current Account`.

### 5.14 Module 14: Central Remote Config, PWA & Omnichannel Notification Engine
*Priority: P0 (Must Have)*
- **Centralized Remote Config:** `/api/v1/core/config` delivers maintenance mode toggles, minimum supported app versions, emergency alert banners, and active payment gateway flags.
- **Serwist PWA Integration:** Progressive Web App manifest and service worker caching for offline app shell and free resources. Protected DRM documents (`is_downloadable = False`) must never be cached offline.
- **Unified Omnichannel Notification Engine:**
  - **Channel 1 — Bangladeshi Bulk SMS:** Integrated in `core_platform/services/sms.py` (Greenweb, SSL Wireless, BulkSMSBD) for transactional OTPs, payment receipts, live class 15-minute alerts, and model test scorecards.
  - **Channel 2 — Web & Mobile Push (FCM):** Firebase Cloud Messaging and W3C Web Push API for browser and Flutter mobile background alerts (e.g., "Class is Live Now!").
  - **Channel 3 — Transactional Email:** Branded HTML emails (SendGrid / Postmark / SMTP) for detailed payment invoices, course welcome guides, and verifiable certificates.
  - **Channel 4 — In-App Real-Time Alerts:** Server-Sent Events (SSE) / Polling for instant feedback notifications, assignment marks, and administrative announcements.
  - **Notification Dispatcher & Preference Center:** Dispatches are managed through an asynchronous ARQ background queue with delivery logging and student preference controls.

### 5.15 Module 15: Verifiable Digital Certificates & Public Verification Engine
*Priority: P0 (Must Have)*
- **Automated Issuance Criteria:** Triggered when student achieves $\ge 95\%$ unique video watch duration across the course AND passes the final model test (or submits practical portfolio for skills courses).
- **Cryptographic Certificate Signature & Anti-Scraping:**
  - Crypto-Random Certificate ID: `CERT-YYYY-XXXX-XXXX-XXXX` (128-bit entropy preventing brute-force ID guessing).
  - Cryptographic Verification Signature: `HMAC-SHA256(certificate_id + "|" + student_id + "|" + course_id, secret_salt)`.
- **Public Verification Portal & Privacy Controls:**
  - Dynamic QR code embedded on the certificate linking to: `https://porasuna.com/verify/{certificate_id}`.
  - **Learner Privacy Toggle:** Students can toggle "Public Name Display" on/off; when off, public verification confirms certificate validity and course title while masking sensitive learner identity details.
- **WeasyPrint Bengali PDF Rendering Engine:**
  - To eliminate ReportLab's known rendering defects with complex Bengali conjuncts (যুক্তাক্ষর), the platform **standardizes exclusively on WeasyPrint (HTML5/CSS3 + Pango + HarfBuzz)** for all certificates, OMR scorecards, and invoices.
  - Vector PDF output includes anti-tamper guilloche borders, crisp Bengali typography (`Hind Siliguri`), official seals, and verified digital signatures.

### 5.16 Module 16: Dynamic Frontend, Content & Theme Management System (Server-Driven UI & Block CMS)
*Priority: P0 (Core Block CMS & Dynamic Theming) / P1 (Dynamic Forms & Dashboard Widgets)*
- **"Dynamic-by-Data, Static-by-Code" Security Boundary:**
  - Public marketing pages, course discovery grids, seasonal campaign banners, theme tokens (colors/fonts), navigation menus, and form structures are 100% dynamic and configurable via Admin CMS without code deployments.
  - **Security Invariance:** Security-critical workflows (**Authentication, 2-Device Lock, Payment Processing & Re-queries, Exam Engine Timer & Auto-Save, DRM Canvas Anti-Copy, and Entitlement `can_access`**) remain strictly hardcoded in audited application code and can NEVER be overridden by CMS data.
- **Server-Driven Block-Based Page Builder:**
  - Modular block registry supporting: `hero`, `announcement_bar`, `countdown_offer`, `category_tiles`, `course_grid` (faceted), `featured_course`, `exam_cta` (free model tests), `testimonials`, `teacher_showcase`, `faq`, `rich_text` (sanitized with dual server/DOMPurify layers), `stats_counter`, and `app_download`.
  - **Block Fault Isolation:** A malformed block or schema mismatch fails gracefully (caught by ErrorBoundary, logged to Sentry, and omitted from the render tree) without crashing the rest of the page.
  - **Immutable Editorial Workflow:** `Draft` → `Signed Preview Token` → `Checker Approval for High-Risk Pages` → `Publish (HMAC-signed webhook revalidating Next.js ISR tags)` → `1-Click Instant Rollback`.
- **Dynamic Design Tokens & Theming API:**
  - Admin-configurable CSS tokens (Primary/Secondary bottle green and red palettes, border radiuses, typography scaling) injected server-side into root layout to eliminate Flash of Unstyled Content (FOUC).
  - Automated WCAG AA color contrast accessibility validation gate blocking publication of inaccessible color combinations.
- **Dynamic Navigation & Role-Based Dashboard Widgets:**
  - Navigation headers and footers driven by `ui_menus` with strict internal path and external domain allowlists preventing open-redirect exploits.
  - Student, Parent, and Instructor dashboards rendered as composite widgets (`continue_learning`, `upcoming_live_classes`, `pending_homework_exams`, `recent_results`, `my_devices`), each streaming data independently via React Suspense.
- **JSON Schema Dynamic Form Engine:**
  - Dynamic rendering for student profiles, survey questionnaires, checkout addresses, and the Goal-Based Course Finder (§6.2).
  - Strict backend re-validation across all dynamic form submissions; login and payment forms remain hardcoded in static code.
- **Dynamic Localization & UI Strings (`ui_strings`):**
  - Bundled JSON base strings with admin database overrides merged at runtime (`bn-BD` primary, `en` fallback) with ICU message formatting and Bengali numeral formatting.

## 6. Signature Innovation Features (Phased Rollout)

### 6.1 Learning Passport (Priority: P1 — Stage E)
A unified learner profile aggregating:
- Academic milestones and completed grade curricula.
- Skill course completions and practical project deliverables.
- Verifiable digital certificates with public verification hashes.
- Comprehensive exam history, percentiles, and subject masteries.

### 6.2 Goal-Based Course Finder (Priority: P1 — Stage F)
An interactive diagnostic questionnaire that asks:
1. Current education/career level (e.g., Class 10, HSC 2026, Job Seeker).
2. Primary goal (e.g., Medical Admission, Freelance Video Editor, Spoken English).
3. Available daily study time.  
*Outputs a customized step-by-step course pathway with starter free preview modules.*

### 6.3 Smart Study Planner (Priority: P1 — Stage F)
- Breaks down semester/board exam syllabuses into daily actionable study chunks.
- Synchronizes with upcoming live classes and model tests.
- Recommends revisions for weak topics identified during exams.

### 6.4 PORASUNA Bondhu — AI Learning Assistant (Priority: P2 — Stage G)
- Bengali-first conversational tutor supporting Bangla, English, and Banglish.
- Image OCR for textbook math/science problems.
- Socratic hint generator (provides step-by-step hints before giving full answers).
- Escalation path to course teachers for human intervention.

---

## 7. Business Analyst Recommendations & Operational Gap Solutions

```mermaid
flowchart TD
    GapAnalysis[Business & Operational Gap Resolutions]
    
    GapAnalysis --> G1["1. Multi-Teacher Commission Splits & Payouts"]
    GapAnalysis --> G2["2. Physical Books vs Digital E-Books Pipeline"]
    GapAnalysis --> G3["3. Live Class Attendance Logging"]
    GapAnalysis --> G4["4. Bangladesh SMS Gateway & OTP Integration"]
    GapAnalysis --> G5["5. Parent / Guardian Progress Portal"]
    GapAnalysis --> G6["6. Refund Policy & Journal Voucher Reversals"]
    GapAnalysis --> G7["7. Course Batch Validity & Access Extension"]
```

1. **Teacher Commission Splits:** Implemented in `admin_finance` via `InstructorContract` models. System automatically bifurcates sales into platform revenue and teacher liability ledger accounts, with an automated payout request workflow.
2. **Physical Books vs. Digital Products:** Strict bifurcation at checkout. Digital items apply the Downloadable Switch; physical books prompt courier shipping details (Steadfast/Pathao API) and calculate delivery fees.
3. **Live Class Attendance Logging:** Student click on "Join Class" or entry into the Jitsi room creates a `LiveClassAttendance` timestamp record, accessible by teachers and parents.
4. **Bangladeshi SMS Gateway Integration:** Integrated into `core_platform/services/sms.py` (supporting Greenweb, SSL Wireless, BulkSMSBD) for transactional OTPs, live class reminders, and model test results.
5. **Parent / Guardian Visibility:** Optional parent mobile number linkage on student accounts, providing automated SMS report cards and read-only progress views.
6. **Refund & Cancellation Engine:** 48-hour refund policy (<15% course watched). Admin approval triggers bKash refund API, revokes course enrollment, and generates reversing double-entry accounting vouchers.
7. **Batch Validity & Access Extensions:** Academic batches support `access_valid_until` dates. Post-expiry, lecture access locks while allowing students to purchase discounted access extensions.

---

## 8. Data Model & Architecture Contract

### 8.1 43 Legacy MySQL Tables Mapped to PostgreSQL 16 & Migration Architecture
All 43 tables from `porasun1_course.sql` are mapped across 7 normalized Django apps, governed by a zero-data-loss migration architecture:

#### 8.1.1 Zero-Data-Loss Migration Pipeline (ETL)
- **Extraction:** Automated extraction from MySQL `porasun1_course.sql` dumps via a dedicated Python ETL engine.
- **Transformation:**
  - Upgrades all monetary fields from vulnerable `decimal(8,2)` to overflow-proof `NUMERIC(14,2)`.
  - Normalizes JSON metadata and timestamps into PostgreSQL native `JSONB` and `TIMESTAMPTZ`.
- **Validation:** Automated row count comparison and cryptographic SHA256 checksum hashing across all 43 tables before and after import.
- **Point-of-No-Return Cutover Protocol:** The legacy MySQL database is retained in read-only backup mode. Once the first live paid transaction or live exam submission occurs on the new system, Point-of-No-Return is locked; blind rollback to legacy MySQL is strictly prohibited to prevent data loss. Any post-launch emergency is resolved via container rollbacks, hotfixes, or read replicas.
- **301 SEO Permanent Redirects:** Next.js and Traefik edge proxy enforce HTTP 301 Permanent Redirects from legacy course and catalog URLs (e.g. `/course_details.php?id=123`, `/view_course/slug`) to modern `/courses/{slug}` routes, protecting organic search equity.

#### 8.1.2 Progressive Shadow Authentication & Bulk Pre-Cutover Argon2id Hash Wrapping
- **Bulk Pre-Cutover Argon2id Wrapping:** At cutover, an automated ETL query wraps all legacy MD5/SHA1 hashes as `Argon2id(legacy_md5_hash)`. This eliminates raw weak hashes from the database even for dormant users who never log in.
- **Shadow Auth Login Protocol:**
  1. Student enters mobile/email and password at login.
  2. If the user record already has a single-layer `Argon2id` hash, authenticate normally.
  3. If the user record has a wrapped legacy hash:
     - Verify `Argon2id(MD5(raw_password))` matches the stored hash.
     - Upon successful verification, immediately upgrade the password to single-layer modern `Argon2id(raw_password)`, update `users.password`, and set `legacy_password_migrated = TRUE`.
     - Return authenticated JWT session seamlessly.
  4. If verification fails, return standard `HTTP 401 Unauthorized` without revealing hash migration status.

```mermaid
erDiagram
    USERS ||--o{ USER_DEVICES : "2-device slots"
    USERS ||--o{ ORDERS : "places"
    USERS ||--o{ COURSE_ENROLLMENTS : "studies"
    USERS ||--o{ EXAM_SUBMISSIONS : "takes exam"
    USERS ||--o{ STUDENT_SUBMISSIONS : "submits gdrive scripts"
    USERS }|--|| ROLES : "authorized by 8 granular roles"
    USERS ||--o{ PARENT_STUDENTS : "student link"
    USERS ||--o{ CERTIFICATES : "earns verified credentials"

    PARENTS ||--o{ PARENT_STUDENTS : "verified consent link (UNIQUE parent_id, student_id)"
    PARENTS {
        uuid id PK
        string email UK
        string phone UK
        boolean is_active
    }

    PARENT_STUDENTS {
        uuid id PK
        uuid parent_id FK
        uuid student_id FK
        boolean is_verified
        timestamp verified_at
    }

    COURSES ||--o{ COHORTS : "scheduled instances"
    COHORTS ||--o{ LESSONS : "curriculum chapters"
    LESSONS ||--o{ TOPICS : "video lectures & sheets (is_downloadable toggle)"
    COURSES ||--o{ LIVE_CLASSES : "schedules live classes"
    LIVE_CLASSES ||--o{ LIVE_CLASS_ATTENDANCE : "logs attendance"
    COURSES ||--o{ COURSE_ENROLLMENTS : "enrolled students"

    ORDERS ||--o{ ORDER_ITEMS : "purchased items"
    ORDERS ||--o{ ORDER_INSTALLMENTS : "tracks milestone kisti schedules"
    ORDERS }o--o| COUPONS : "applies contra-revenue discount"
    ORDERS }o--o| AFFILIATE_PARTNERS : "credits commission"
    ORDER_ITEMS ||--o| SHIPMENTS : "courier logistics COD"

    PAYMENTS }o--|| SETTLEMENT_BATCHES : "grouped in batch reconciliation (1-to-N)"
    SETTLEMENT_BATCHES {
        uuid id PK
        string statement_id UK
        numeric total_amount
        numeric gateway_fee
        string status
        uuid approved_by_id FK
    }

    CHART_OF_ACCOUNTS ||--o{ JOURNAL_ITEMS : "ledger aggregation"
    JOURNAL_VOUCHERS ||--o{ JOURNAL_ITEMS : "double-entry records (NUMERIC 14,2)"
    INVENTORY_ITEMS ||--o{ SHIPMENTS : "stock tracking (FIFO)"
```

### 8.2 Technology Architecture Stack
- **Frontend:** Next.js 15 (React 19 App Router) + TypeScript + Tailwind CSS v4 + shadcn/ui.
- **Backend API:** Python 3.12+ / Django 5.x + Django Ninja ASGI (Async High-Throughput REST).
- **Primary Database:** PostgreSQL 16 (Relational, JSONB, PostGIS) with `NUMERIC(14,2)` monetary precision.
- **In-Memory Cache & State:** Redis 7 (2-Device Locks, Live Exam Buffers, Leaderboard Sorted Sets).
- **Background Tasks:** ARQ / Redis Workers (Meta CAPI events, PDF Invoice Generation, Exam Grading).
- **Cloud Infrastructure:** Coolify PaaS on Ubuntu 24.04 VPS + Traefik Reverse Proxy + Docker Alpine.

---

## 9. Non-Functional Requirements (NFRs)

| Metric / Dimension | Target SLA | Implementation Mechanism |
| :--- | :--- | :--- |
| **API Response Time** | P95 < 250ms for authenticated REST APIs; P95 < 50ms for cached catalogs. | Django Ninja async endpoints + Redis response caching. |
| **Exam Concurrency** | 10,000 simultaneous students taking exams without database lockups. | Redis Hashes for auto-save + Redis Sorted Sets for ranks + k6 load test validation. |
| **Security & Auth** | OWASP Top 10 compliance; strict CSRF, XSS, and SQLi protection. | Argon2id password hashing, HttpOnly cookies, parameterized ORM. |
| **DRM Robustness** | Zero-click redirection, context menu blocked, DOM RAM wipe on print. | Pointer-events shield, JS event interceptors, tokenized HLS segments. |
| **Financial Integrity** | $\sum \text{Debit} \equiv \sum \text{Credit}$; Zero clearing account leakages. | Strict DB constraints, transactional services (`transaction.atomic()`), `NUMERIC(14,2)`. |
| **System Availability** | 99.5% uptime (Realistic single-node VPS SLA). RPO = 1 hr (continuous PostgreSQL WAL archiving to R2), RTO = 2 hrs (automated restore drill). | Dockerized micro-services managed by Coolify, automated DB WAL backups. |
| **Data Integrity** | Zero data loss during legacy migration. | Automated row count comparisons and cryptographic checksum verifications. |
| **Typography & UX** | Crisp Bangla readability & mathematical rendering. | `Hind Siliguri` font + MathJax 3 (`tex-svg.js`). |
| **Core Web Vitals** | LCP $\le$ 2.5s, INP $\le$ 200ms, CLS $\le$ 0.1 on 4G mid-range mobile devices. | Next.js 15 Server Components, lazy block components, AVIF/WebP image optimization. |
| **CMS Propagation SLA** | $\le$ 30 seconds from Admin Publish to live CDN/ISR edge availability. | Django HMAC-signed webhook triggering Next.js on-demand `revalidateTag` cache purges. |
| **CMS Fault Tolerance** | 100% uptime on critical student paths during CMS outages. | Bundled "last-known-good" fallbacks and stale ISR caches; Auth, Payment, and Exam paths completely decoupled from CMS. |
| **Accessibility (a11y)** | WCAG 2.1 AA compliance across all public and learner pages. | Automated color contrast validation gate blocking inaccessible theme token publishing. |

---

## 10. Dual Roadmaps: Product Rollout vs Engineering Execution

To maintain complete architectural integrity, **Product Rollout Priorities** are strictly mapped to the **Engineering Execution Phases**:

```mermaid
timeline
    title PORASUNA Product Rollout vs Engineering Execution
    Stage A (Phases 0-2) : Public Discovery & Block CMS (Module 16) : 43-Table DB Migration with NUMERIC(14,2) : Dual-Auth & 2-Device Lock
    Stage B (Phases 3-4) : Hardened Video Player : Live Class Hub : Universal Downloadable Switch : Clean Canvas DRM
    Stage C (Phase 5) : High-Concurrency Exam Engine : Sub-second Redis Leaderboards : OMR Scorecards
    Stage D (Phases 6-7) : Tri-Mode bKash Payments : Gateway Clearing & Full GL : Student Drive Submissions
    Stage E (Phase 8) : Meta CAPI Server Tracking : GA4 Analytics : SMS Gateway : ROAS Dashboards
    Stage F (Phase 9) : Central Remote Config : Serwist PWA : Production VPS Coolify Deployment
    Stage G (Post-Launch) : Learning Passport : Smart Study Planner : Native Flutter Mobile Apps
```

---

## 11. Consolidated Definition of Done (DoD) & Acceptance Test Suite

The PORASUNA platform release will be officially accepted when:
1. **Branding Integrity:** All interfaces, documentation, and metadata display **PORASUNA** (without any version suffixes).
2. **Data Integrity:** All 43 legacy tables from `porasun1_course.sql` are migrated to PostgreSQL with zero data loss, and all monetary columns upgraded to `NUMERIC(14,2)`.
3. **2-Device Enforcement:** Students can log in on at most 2 devices; 3rd device triggers the self-swap modal (max 2/month) or admin reset.
4. **Custom Player Security:** Playing YouTube unlisted or Bunny.net videos prevents external redirects on click, disables right-click, and auto-resumes smoothly.
5. **Multi-Platform Live Classes:** Teachers can schedule Google Meet, Zoom, Jitsi, or Webinars; countdown switches to `🔴 Live Now` dynamically with attendance logging.
6. **Downloadable Switch Parity:** Switch ON allows open download/print; Switch OFF opens the Clean DRM Reader with zero watermarks and active copy/print DOM wipe.
7. **High-Concurrency Exam Engine Validation (10,000 Users):**
   - Automated k6 / Locust load test script simulates 10,000 concurrent students taking an exam:
     - 10,000 students connect within a 3-minute ramp-up.
     - Students auto-save answer selections every 20-30 seconds via Redis Hashes.
     - 10,000 submissions fire within a 15-second burst window upon exam end.
   - **Acceptance Criteria:**
     - Auto-save P95 latency < 50ms.
     - 10,000 students ranked via Redis Sorted Sets in < 1 second.
     - Zero database connection pool exhaustion and zero HTTP 5xx errors.
8. **Drive Submission Flow:** Students submit valid Google Drive links; teachers evaluate submissions on the split-screen grading portal.
9. **bKash Multi-Mode & Re-Query:** Purchases activate enrollments, execute server-to-server bKash `/query-payment` verification, and generate PDF invoices.
10. **Accounting Engine Validation:** All 25 Accounting Acceptance Tests (**ACC-001 through ACC-025**) pass successfully, including:
    - Balanced debits and credits on every posted voucher.
    - Two-step Gateway Clearing Account collection and settlement workflow (clearing balance returns to ৳0.00).
    - Dynamic generation of Trial Balance, Balance Sheet, Profit & Loss Statement, and General Ledger.
    - Immutability of posted transactions (reversals executed strictly via Reversal Journal Vouchers).
11. **Meta CAPI Attribution:** Purchase events are dispatched to Facebook Graph API and deduplicated with client Pixel events via `order.uuid`.
12. **SMS Gateway:** Transactional SMS notifications (OTP, invoices, live class reminders, exam scorecards) deliver via Bangladeshi gateway.
13. **PWA & Production Deployment:** Platform runs containerized on Coolify VPS with SSL, healthcheck endpoints, and daily automated backups.
14. **Mobile Readiness:** All endpoints support `Authorization: Bearer` tokens for future Flutter iOS and Android integration.
15. **Coupon & Contra-Revenue Parity:** Valid coupons discount checkout, respect usage caps, and accurately debit `Sales Discounts & Allowances (40109000)`.
16. **Installment (কিস্তি) Engine:** High-value courses can be purchased via 2-3 installments; uncollected balance tracks in Accounts Receivable; milestone access locks/unlocks accordingly.
17. **Verifiable Certificates:** Course completion automatically generates verifiable PDF certificates with dynamic QR code and public `/verify/{id}` verification hash.
18. **Affiliate Attribution:** Purchases via `?ref=CODE` accurately credit `Affiliate Payable Liability (20105000)` and support payout request approvals.
19. **Courier COD & Inventory:** Physical books book seamlessly via Steadfast/Pathao Courier API, manage Cash on Delivery (COD) clearing, and post COGS & Inventory asset updates.
20. **Settlement CSV Auto-Reconciliation:** Uploading official bKash/Bank settlement CSV auto-matches TrxIDs and posts reconciling settlement vouchers.
21. **Granular RBAC, Universal Email Auth & Parent Portal:** All 8 enterprise roles adhere to strict Maker-Checker boundaries; universal Email OR Phone authentication is active across all roles; parents can log in via Email OTP or Phone OTP to monitor children's attendance, scorecards, and invoices.
22. **Dynamic Frontend & CMS Fault Isolation:** Administrators can modify and publish homepage blocks, announcement banners, menus, and theme colors without developer code deployment; a malformed block never crashes the page; and total CMS outage leaves the core learning, payment, and exam engines fully functional.

---

*Master Product Requirements Document approved for production engineering.*  
*Maintained under version control at [`E:\PORASUNA\porasuna.com\PRD.md`](file:///E:/PORASUNA/porasuna.com/PRD.md).*
