# 📑 PORASUNA — Master Product Requirements Document (PRD)

> **Document Version:** 1.0.0 (Consolidated Production Specification)  
> **Target Path:** `E:\PORASUNA\porasuna.com\prd.md`  
> **Project Name:** **PORASUNA**  
> **Product Category:** Integrated EdTech, LMS, Skills Academy & Education Commerce Operating System  
> **Primary Market:** Bangladesh (Global Bengali diaspora extension)  
> **Primary Languages:** Bengali (বাংলা - Primary UI & Content), English (Secondary/Technical)  
> **Target Platforms:** Web (Desktop/Tablet/Mobile), Installable PWA, and Future Native Apps (Flutter iOS & Android)  
> **Source Documents:** `idea_updated.md`, `prompt.md` (v2.4), `architecture.md` (v2.9), `plan.md` (v1.0), and legacy CI3 database (`porasun1_course.sql`)

---

## 1. Executive Summary & Product Vision

### 1.1 Product Introduction
**PORASUNA** is an enterprise-grade digital learning, examination, and education-business operating system. It bridges the critical divide between structured academic learning (Primary to HSC and University Admission) and 21st-century practical skills development (Software Engineering, Graphic Design, Digital Marketing, Freelancing, and Career Readiness).

Unlike fragmented platforms that rely on third-party disconnected tools, PORASUNA provides a single unified ecosystem:
- **For Students:** A frictionless learning path combining recorded video lectures, live interactive classes, downloadable/protected study sheets, high-concurrency model tests, personal Google Drive assignment submissions, and a unified Learning Passport.
- **For Teachers:** Comprehensive course authoring, live class scheduling (Google Meet, Zoom, Jitsi Meet), script grading workspaces with split-screen review, and transparent revenue-share ledgers.
- **For Education Business Owners & Admins:** Complete control over curriculum, multi-tier content DRM, 2-device access policies, bKash automated/manual payments, double-entry financial accounting, and server-side Meta CAPI marketing attribution.

### 1.2 Core Product Positioning
> **"PORASUNA — Learn for Exams. Build Real Skills. Prepare for What Comes Next."**
> *(পরীক্ষার সেরা প্রস্তুতি, বাস্তবমুখী দক্ষতা অর্জন এবং ভবিষ্যতের ক্যারিয়ার গড়ার এক বিশ্বস্ত প্ল্যাটফর্ম।)*

### 1.3 Strategic Business Goals
1. **Consolidated Architecture:** Replace fragmented legacy systems (CodeIgniter 3 + cPanel) with a high-throughput, modern stack: Next.js 15 (React 19 App Router) + Django Ninja (ASGI, Python 3.12+) + PostgreSQL 16 + Redis 7.
2. **Zero-Data-Loss Migration:** Modernize and preserve all 43 tables, user accounts, course data, exam records, and financial ledgers from `porasun1_course.sql`.
3. **Zero-Piracy Content Delivery:** Provide a hardened, custom video player (supporting YouTube Unlisted, Google Drive, and Bunny.net HLS) and a clean DRM canvas reader (no watermarks, zero-copy, zero-print DOM wipe) without sacrificing UX.
4. **Bandwidth & Storage Optimization:** Protect platform server storage by routing heavy student assignment and exam script submissions through students' personal Google Drive share links.
5. **High-Concurrency Exam Engine:** Execute live competitive exams for up to 10,000 simultaneous students with sub-second instant merit ranking and negative marking via Redis Sorted Sets.
6. **Financial Integrity & Attribution:** Support multi-mode bKash payments (Live PGW, Sandbox Simulator, Manual TrxID) backed by automated double-entry accounting vouchers and 100% ad conversion tracking via Meta CAPI server-to-server deduplication.

---

## 2. Target User Personas & User Ecosystem

```mermaid
flowchart TD
    Platform[PORASUNA Ecosystem]
    
    subgraph Users ["Target User Roles"]
        Student["🎓 Students & Learners\n(Academic & Skills)"]
        Teacher["👨‍🏫 Teachers & Instructors\n(Course Authors & Evaluators)"]
        Admin["👑 Administrators & Owners\n(Business, Finance & Ops)"]
        Visitor["🌐 Public Visitors\n(Prospective Buyers)"]
    end
    
    Platform --> Users
    
    Student --> S_Needs["• Discover & Buy Courses\n• Watch DRM Videos & Join Live Classes\n• Read Clean DRM Sheets / Download\n• Attend Live Model Tests\n• Submit GDrive Homework & View Feedback"]
    Teacher --> T_Needs["• Curriculum & Lesson Management\n• Schedule Meet/Zoom/Jitsi Classes\n• Upload Materials (GDrive/R2)\n• Split-View Student Script Grading\n• Track Enrolled Student Progress"]
    Admin --> A_Needs["• 3-Way File Uploads (Disk/R2/GDrive)\n• 2-Device Lock Management & Resets\n• bKash Payment Approval & Reconciliation\n• Double-Entry Ledgers & Financial Vouchers\n• Meta CAPI & ROAS Campaign Analytics"]
    Visitor --> V_Needs["• Course Catalog Discovery & Filters\n• Watch Free Lesson Previews\n• E-Book & Study Sheet Marketplace\n• Goal-Based Learning Path Finder"]
```

### 2.1 Persona Breakdown

| Role | Primary Needs | Key Pain Points Solved |
| :--- | :--- | :--- |
| **Academic Student** (Classes 1–12, SSC, HSC, Admission) | Affordable, high-quality board exam preparation, model tests with instant ranking, clear Bengali lectures, and distraction-free study sheets. | Eliminates buggy legacy video players, confusing PDF links, and slow exam result publication. |
| **Skills Learner** (Job Seekers, Freelancers, Professionals) | Practical hands-on projects, portfolio building, industry-recognized certificates, and flexible self-paced learning. | Replaces theoretical lectures with project-based submissions and mentor evaluations. |
| **Teacher / Instructor** | Frictionless class delivery, flexible live class options (Google Meet/Zoom/Jitsi), and quick script evaluation tools. | Removes manual spreadsheet tracking and email-based homework submissions. |
| **Platform Administrator / Business Owner** | Account sharing prevention, accurate ad spend ROI (ROAS), automated bKash bookkeeping, and reliable cloud operations. | Solves password sharing/credential reselling, untracked ad sales, and manual accounting mismatches. |

---

## 3. Role-Based Permissions & Media Matrix

To balance cost, security, and hosting storage capacity, media permissions are strictly segregated:

```mermaid
flowchart LR
    UploadRequest[File / Material Addition] --> RoleCheck{User Role?}
    
    RoleCheck -->|ADMIN| AdminPerms["Admin: 3 Upload Channels\n1. Google Drive PDF Link\n2. Cloudflare R2 Cloud Storage\n3. Local Server Disk (/media/materials/)\n[Downloadable Switch: ON / OFF]"]
    RoleCheck -->|TEACHER| TeacherPerms["Teacher: 2 Upload Channels\n1. Google Drive PDF Link\n2. Cloudflare R2 Cloud Storage\n(Server Disk Upload Strictly Blocked)\n[Downloadable Switch: ON / OFF]"]
    RoleCheck -->|STUDENT| StudentPerms["Student: Personal Google Drive Only\nSubmit shareable link for:\n• Written Exam Answer Scripts\n• Homework Photos & PDFs\n• Practical Skill Projects"]
```

---

## 4. Comprehensive Functional Requirements

### 4.1 Module 1: Public Portal, Course Discovery & Commerce
*Priority: P0 (Must Have)*
- **Modern Responsive Portal:** Next.js 15 SSR/SSG home page with category taxonomies: Academic (Class 1–12, Admission), Skills (Coding, Design, Video, Marketing, Freelancing, Spoken English).
- **Faceted Search & Filtering:** Filter by Class/Grade, Subject, Skill Level, Price (Free/Paid), Format (Recorded/Live/Blended).
- **Rich Course Detail Pages (CDP):** Video syllabus breakdown, instructor bio, learning outcomes, included study sheets, student testimonials, and free preview lectures.
- **Digital E-Book & Sheet Store:** Marketplace for standalone revision guides and books with the Universal Downloadable Switch.
- **Cart & Instant Checkout:** Single-course "Enroll Now" instant checkout and multi-product cart.

### 4.2 Module 2: Authentication & Smart 2-Device Lock
*Priority: P0 (Must Have)*
- **Dual Authentication Mechanism:**
  - **Web Applications:** High-security `HttpOnly`, `SameSite=Lax`, `Secure` cookies.
  - **Mobile / Flutter:** RFC 6750 `Authorization: Bearer <jwt_token>` header.
- **2-Device Enforcement Policy:**
  - Maximum 2 registered active devices per student account (e.g., Phone + Laptop).
  - Track `device_fingerprint` (Canvas hash + Client UUID), `device_name`, `ip_address`, and `last_active_at`.
  - On 3rd device login attempt: Return `HTTP 409 Conflict` with the active device list.
  - **Self-Service Device Swap:** Student can replace 1 older device (Rate-limited to **2 swaps per calendar month**).
  - **Admin 1-Click Reset:** Administrative override endpoint `/api/v1/admin/users/{id}/reset-device` to clear all device slots instantly.

### 4.3 Module 3: Custom Hardened Video Player & Live Class Hub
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
- **Multi-Platform Live Class Hub:**
  - **Google Meet (`google_meet`):** 1-click meeting join with automated status badge.
  - **Zoom (`zoom`):** Direct meeting launch with meeting ID and passcode.
  - **Jitsi Meet (`jitsi`):** In-portal embedded meeting room (`@jitsi/react-sdk`) without installing external software.
  - **Custom Webinar / Facebook Live (`webinar` / `facebook`):** Custom webcast/stream embed.
  - **Dynamic State Engine:** Real-time countdown (`Starts in: Xd Xh Xm Xs`) switching to `🔴 Live Now` pulsing badge at class start time.
  - **Live-to-Recorded Archival:** Post-session recording link converts the live class into a recorded video topic.

### 4.4 Module 4: Materials DRM & Universal Downloadable Switch
*Priority: P0 (Must Have)*
- **The Universal Toggle Switch:**
  - Available across: (1) Course Lecture Attachments, (2) Digital E-Book Store, and (3) Materials Library.
  - **Switch ON [Green] (Downloadable):** Displays active "Download PDF" button; standard PDF download and printing allowed.
  - **Switch OFF [Gray] (Not Downloadable):** Hides direct file URL; routes document exclusively through the Clean DRM Reader.
- **Clean DRM Canvas Reader:**
  - **Zero Watermark:** Clean, distraction-free reading with **no floating name or phone number watermarks**.
  - **Native Navigation:** Fullscreen toggle, clickable table of contents (TOC), and active document hyperlinks.
  - **Copy & Print Deterrence:** `user-select: none`, right-click disabled, keyboard shortcuts (Ctrl+P, Ctrl+S, Ctrl+C) intercepted.
  - **RAM DOM Wipe:** Viewport DOM wiped on `beforeprint` event to prevent browser print-to-PDF scraping.
  - **Google Drive Pop-out Bypass:** Strips default Google Drive viewer toolbars and external pop-out redirects.

### 4.5 Module 5: High-Concurrency Examination & Practice Engine
*Priority: P0 (Must Have)*
- **Question Types:** MCQs (Single/Multiple choice), Creative/CQ (Written with file upload), Short questions.
- **Equation Rendering:** Seamless MathJax 3 LaTeX formula rendering (`tex-svg.js`) in questions and options.
- **Server-Authoritative Clock:** Examination timer synced with the server to prevent client-side device clock tampering.
- **High-Throughput Redis State:**
  - Active student selections stored in Redis Hashes (`HSET exam:{id}:student:{uid} {qid} {ans}`).
  - Instant auto-save on every answer click.
- **Instant Result & Leaderboard:**
  - Automatic submission upon timer expiry.
  - ARQ background worker evaluates answers with negative marking rules.
  - Real-time merit rankings computed via Redis Sorted Sets (`ZADD`, `ZREVRANGE`) supporting up to **10,000 learners in under 1 second**.
  - OMR-style graphical scorecards and weak-topic analysis.

### 4.6 Module 6: Student Drive Submissions & Teacher Grading Portal
*Priority: P0 (Must Have)*
- **Student Submission Pipeline:**
  - Students complete written exam scripts or homework on paper, photograph/scan to PDF, upload to their personal Google Drive, and submit the shareable URL.
  - Frontend URL validation ensures valid Google Drive formats.
- **Teacher Split-Screen Grading Workspace:**
  - **Left Pane:** Embedded Google Drive script viewer with zoom and page controls.
  - **Right Pane:** Grading rubric, question-by-question marks entry, qualitative feedback box, and "Publish Grade" action.
  - Immediate notification and result card updates on the student dashboard.

### 4.7 Module 7: Multi-Mode bKash Payment & Double-Entry Accounting
*Priority: P0 (Must Have)*
- **Tri-Mode bKash Engine:**
  - `live_pgw`: Official bKash Tokenized Checkout API (`create`, `execute`, `query`).
  - `sandbox_sim`: Local development simulator modal styled in official bKash pink (`#e2136e`), accepting mock OTP (`123456`) and PIN (`12121`) for instant testing.
  - `manual_trx`: Student submits Send Money Transaction ID (TrxID) and sender phone number for administrator manual review.
- **Atomic Fulfillment:**
  - Payment verified -> Order status set to `PAID` -> Course enrollment activated -> PDF invoice generated.
- **Double-Entry General Ledger:**
  - Automated journal voucher creation for every transaction:
    - `Debit: bKash MFS Asset Account`
    - `Credit: Course Sales Revenue Account`
  - Strict preservation of legacy `acc_*` tables and accounting principles.

### 4.8 Module 8: Growth Marketing, Meta CAPI & Analytics
*Priority: P0 (Must Have)*
- **Dual-Layer Conversions Tracking:**
  - **Client-Side:** Meta Pixel (`fbq`) and Google Analytics 4 (`gtag`) for standard page views and checkout initiation.
  - **Server-Side Meta CAPI:** Django Ninja background worker dispatches `Purchase` events directly to the Facebook Graph API upon payment confirmation.
  - **Event Deduplication:** Uses shared `order.uuid` as `event_id` across client and server events to ensure 100% attribution without double counting.
- **UTM & Referral Tracking:** Captures `utm_source`, `utm_medium`, `utm_campaign`, and `affiliate_code` in user sessions and links them to the order for accurate ROAS reporting.

### 4.9 Module 9: Omnichannel Remote Config & PWA
*Priority: P0 (API Foundation & PWA) / Mobile Apps (Phase 9+)*
- **Centralized Remote Config:** `/api/v1/core/config` delivers maintenance mode toggles, minimum supported app versions, emergency alert banners, and active payment gateway flags.
- **Serwist PWA Integration:** Progressive Web App manifest and service worker caching for offline app shell and study sheet reading.

---

## 5. Non-Functional Requirements (NFRs)

| Dimension | Standard / Metric | Implementation Mechanism |
| :--- | :--- | :--- |
| **Response Latency** | P95 < 250ms for REST APIs; P95 < 50ms for cached course catalogs. | Django Ninja async ASGI endpoints + Redis cache layer. |
| **Exam Concurrency** | 10,000 concurrent students taking exams simultaneously. | Redis in-memory answer buffers + asynchronous ARQ worker evaluation. |
| **Security & Auth** | OWASP Top 10 compliance; strict CSRF & XSS protection; Argon2id password hashing. | Django Ninja Security handlers, HttpOnly cookies, and parameterized SQL queries. |
| **DRM Integrity** | Anti-click-jacking, right-click disabled, print DOM RAM wipe. | CSS pointer-event shield, JavaScript event listeners, and tokenized media URLs. |
| **Availability & Uptime**| 99.9% uptime on Coolify VPS infrastructure. | Traefik reverse proxy, Docker healthchecks, and automated PostgreSQL WAL backups. |
| **Data Integrity** | Zero data loss from legacy migration. | Automated table row count verification and checksum validation during migration. |
| **Typography & UX** | High-DPI Bangla rendering; mathematical notation clarity. | Google Font `Hind Siliguri` + MathJax 3 (`tex-svg.js`). |

---

## 6. Gap Analysis & Business Analyst Recommendations

As a Senior Product and Business Analyst, reviewing the provided PRD against our system architecture revealed **7 vital operational gaps** that must be formally clarified and addressed in the product lifecycle:

```mermaid
flowchart TD
    GapAnalysis[Business & Product Gap Analysis]
    
    GapAnalysis --> G1["1. Multi-Teacher Commission Splits & Payouts"]
    GapAnalysis --> G2["2. Physical Books vs Digital E-Books Scope"]
    GapAnalysis --> G3["3. Live Class Attendance & Engagement Tracking"]
    GapAnalysis --> G4["4. Bangladesh SMS Gateway & OTP Integration"]
    GapAnalysis --> G5["5. Parent / Guardian Access Role"]
    GapAnalysis --> G6["6. Refund Policy & Journal Voucher Reversals"]
    GapAnalysis --> G7["7. Course Batch Validity & Access Extension"]
```

### 6.1 Gap 1: Instructor Commission Splits & Royalty Payouts
* **The Gap:** The PRD mentions assigning instructors and affiliate commissions, but lacks a formal revenue-share rule (e.g., 70% to teacher, 30% to platform).
* **Recommendation:** Under `admin_finance`, define an `InstructorContract` model with a configurable `commission_percentage`. When a course sells, the automated journal voucher will record:
  - `Debit: bKash Asset (100%)`
  - `Credit: Platform Revenue (30%)`
  - `Credit: Teacher Payable Liability (70%)`
  Teachers should have a "Payout Request" tab to withdraw accrued earnings to their bKash/Nagad/Bank account.

### 6.2 Gap 2: Physical Books vs. Digital E-Books Fulfillment
* **The Gap:** Section 8 notes that physical book delivery requirements should be defined, but legacy data contains physical book orders with courier fields.
* **Recommendation:** Maintain a strict product type separation:
  - `ProductType: DIGITAL` -> Downloadable Switch applies (Clean DRM Viewer or instant PDF download).
  - `ProductType: PHYSICAL` -> Prompts courier delivery fields (Recipient Name, Mobile, District, Delivery Address, Courier Partner: Steadfast/Pathao/RedX). Shipping charges (e.g., ৳60 Inside Dhaka, ৳120 Outside Dhaka) are appended at checkout.

### 6.3 Gap 3: Live Class Attendance Tracking
* **The Gap:** The PRD includes scheduling and a "Join Class" button, but does not capture student attendance metrics.
* **Recommendation:** When a student clicks "Join Class" or connects via the in-portal Jitsi room, log a `LiveClassAttendance` record with `joined_at` timestamp. This enables teachers and admins to generate attendance percentage reports for parents and cohorts.

### 6.4 Gap 4: Bangladesh SMS Gateway Integration
* **The Gap:** In Bangladesh, students frequently rely on SMS for exam reminders, live class alerts, and account OTPs rather than email.
* **Recommendation:** Integrate an official Bangladeshi SMS Gateway (e.g., Greenweb, SSL Wireless, or BulkSMSBD) into `core_platform/services/sms.py` to support transactional SMS notifications for:
  - Account OTP verification.
  - Payment confirmation & Invoice link.
  - Live class starting in 15 minutes.
  - Exam result publication.

### 6.5 Gap 5: Parent / Guardian Guardian Role (Academic Batches)
* **The Gap:** For Classes 1–12 and SSC/HSC admission programs, parents are the primary financial decision-makers and want to monitor their children's progress.
* **Recommendation:** Introduce an optional `ParentProfile` linked to student accounts, allowing parents to receive automated SMS scorecards after model tests and access a simplified read-only progress dashboard.

### 6.6 Gap 6: Refund & Course Cancellation Policy
* **The Gap:** Section 5.2 mentions refund processes, but lacks technical accounting reversal rules.
* **Recommendation:** Establish a 48-hour refund policy (valid only if < 15% of course content has been viewed and no certificate has been claimed). When an admin approves a refund:
  - Revoke course enrollment.
  - Dispatch a bKash Refund API call.
  - Generate an offsetting Reversal Journal Voucher in `admin_finance`.

### 6.7 Gap 7: Course Batch Validity & Access Extensions
* **The Gap:** Academic admission batches (e.g., "Medical Admission 2026") have fixed exam season lifespans.
* **Recommendation:** Add `access_valid_until: Date` on `CourseEnrollment`. Once expired, students retain their exam history and certificates, but video/lecture access is locked unless an "Access Extension" package is purchased.

---

## 7. Product Release Roadmaps & Priorities

### 7.1 Product Rollout Phases

```mermaid
timeline
    title PORASUNA Product Rollout Timeline
    Stage A : Public Discovery : Responsive Home : Academic & Skills Catalog : Free Previews
    Stage B : Academic Pilot : Recorded Video Player : Clean DRM Reader : Downloadable Switch : Weekly Quizzes
    Stage C : Admission Engine : Live Classes (Meet/Zoom/Jitsi) : High-Concurrency Exam Engine : Leaderboards
    Stage D : Skills Academy : Student Drive Submissions : Teacher Grading Portal : Portfolio Projects
    Stage E : Growth & Commerce : Tri-Mode bKash : Double-Entry Accounting : Meta CAPI : UTM Attribution
    Stage F : Omnichannel : Serwist PWA : Central Remote Config : Native Flutter Apps (iOS & Android)
```

### 7.2 Engineering Implementation Mapping

| Phase | Module Name | Deliverables | Key Technologies |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Monorepo & Tooling | Next.js 15 App Router + Django Ninja ASGI foundation | TypeScript, Tailwind v4, shadcn/ui, Uvicorn |
| **Phase 1** | DB & Legacy Migration | 43 MySQL tables migrated to normalized PostgreSQL schema | PostgreSQL 16, Django ORM, Pydantic v2 |
| **Phase 2** | Auth & 2-Device Lock | Dual-Auth (Cookie/Bearer) + 2-Device slot manager & swap dialog | Redis 7, Argon2id, PyJWT, FingerprintJS |
| **Phase 3** | Courses, Video & Live | Custom Video Player (Shielded YT/Bunny) + Meet/Zoom/Jitsi hub | Video.js, HLS.js, `@jitsi/react-sdk` |
| **Phase 4** | DRM Reader & Switch | Universal Downloadable ON/OFF switch + Clean Canvas DRM | PDF.js, Paged.js, MathJax 3, Web Crypto |
| **Phase 5** | Exam & Leaderboard | Server-authoritative timer, Redis answer cache, 10k sub-sec rank | Redis Hashes, Redis Sorted Sets, ARQ Worker |
| **Phase 6** | Payments & Finance | bKash (Live/Sim/Manual) + Double-entry accounting vouchers | bKash Tokenized SDK, ReportLab PDF Invoice |
| **Phase 7** | Student Submissions | Student Google Drive submissions + Teacher split-view grading | React Split-Pane, Drive Embed Proxy |
| **Phase 8** | Marketing & Tracking | Client Pixel + Server Meta CAPI + GA4 + ROAS reporting | Meta Graph API v19, Google Measurement Protocol |
| **Phase 9** | PWA & VPS Deploy | PWA manifest, remote config API, Docker Compose on Coolify | Serwist PWA, Coolify, Traefik, Docker Alpine |

---

## 8. Definition of Done (DoD)

The PORASUNA platform release will be officially accepted when:
1. **Branding Integrity:** All interfaces, documentation, and metadata display **PORASUNA** (without any version suffixes).
2. **Data Integrity:** All 43 legacy tables from `porasun1_course.sql` are migrated to PostgreSQL with zero data loss.
3. **2-Device Enforcement:** Students can log in on at most 2 devices; 3rd device triggers the self-swap modal (max 2/month) or admin reset.
4. **Custom Player Security:** Playing YouTube unlisted or Bunny.net videos prevents external redirects on click, disables right-click, and auto-resumes smoothly.
5. **Multi-Platform Live Classes:** Teachers can schedule Google Meet, Zoom, Jitsi, or Webinars; countdown switches to `🔴 Live Now` dynamically.
6. **Downloadable Switch Parity:** Switch ON allows open download/print; Switch OFF opens the Clean DRM Reader with zero watermarks and active copy/print DOM wipe.
7. **Exam Concurrency:** Simulated test with 50 simultaneous submissions calculates negative marking and updates Redis leaderboards in < 1 second.
8. **Drive Submission Flow:** Students submit valid Google Drive links; teachers evaluate submissions on the split-screen grading portal.
9. **bKash Multi-Mode & Accounting:** Purchases activate enrollments, generate PDF invoices, and create balanced double-entry Journal Vouchers.
10. **Meta CAPI Attribution:** Purchase events are dispatched to Facebook Graph API and deduplicated with client Pixel events via `order.uuid`.
11. **PWA & Production Deployment:** Platform runs containerized on Coolify VPS with SSL, healthcheck endpoints, and daily automated backups.
12. **Mobile Readiness:** All endpoints support `Authorization: Bearer` tokens for future Flutter iOS and Android integration.

---

*Document approved for engineering and product alignment.*  
*Maintained under version control at [`E:\PORASUNA\porasuna.com\prd.md`](file:///E:/PORASUNA/porasuna.com/prd.md).*

