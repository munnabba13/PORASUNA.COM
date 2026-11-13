# 📋 PORASUNA - Complete Step-by-Step Implementation Plan & Agent Playbook

> **Document Version:** 1.1.0 (Audited & Production-Approved Engineering Roadmap)  
> **Target Path:** `E:\PORASUNA\porasuna.com\plan.md`  
> **Source-of-Truth Hierarchy:** PRD v2.2.0 governs business requirements; Architecture v3.1.0 governs technical design.  

> **Document Version:** 1.0.0  
> **Target Path:** `E:\PORASUNA\porasuna.com\plan.md`  
> **Project Name:** **PORASUNA**  
> **Blueprint Reference:** `prompt.md` & `architecture.md`  
> **Format:** Executable Phase-by-Phase Agent Prompts with Exact Commands, Tools & DoD

---

## 🎯 প্রজেক্ট বাস্তবায়ন কাঠামোর সারসংক্ষেপ (Execution Matrix)

এই প্ল্যানটি এমনভাবে সাজানো হয়েছে যেন যেকোনো এআই কোডিং এজেন্ট বা সিনিয়র ইঞ্জিনিয়ার **প্রতিটি ফেজের প্রম্পট কপি করে সরাসরি কাজ শুরু করতে পারে**। প্রতিটি ফেজে প্রয়োজনীয় টুলস, ফাইল পাথ, কমান্ড, টেস্ট কেস এবং ডেফিনিশন অব ডান (DoD) পরিষ্কারভাবে উল্লেখ করা আছে।

```mermaid
flowchart LR
    P0["Phase 0:\nMonorepo & Tooling"] --> P1["Phase 1:\nDB & Schema (PG)"]
    P1 --> P2["Phase 2:\nAuth & 2-Device Lock"]
    P2 --> P3["Phase 3:\nCourses & Video Player"]
    P3 --> P4["Phase 4:\nDRM Reader & DL Switch"]
    P4 --> P5["Phase 5:\nExams & Leaderboard"]
    P5 --> P6["Phase 6:\nPayments & Accounting"]
    P6 --> P7["Phase 7:\nStudent Submissions"]
    P7 --> P8["Phase 8:\nMarketing & Meta CAPI"]
    P8 --> P9["Phase 9:\nPWA & Coolify Deploy"]
```

---

## 🛠️ ফেজ ০: মনোরেপো সেটআপ ও ইনিশিয়ালাইজেশন (Monorepo & Tooling Foundation)

### ১. উদ্দেশ্য:
Next.js 15 (App Router, TypeScript) ফ্রন্টএন্ড এবং Django Ninja (Python 3.12+ ASGI) ব্যাকএন্ডের জন্য একটি প্রফেশনাল ও ক্লিন মনোরেপো কাঠামো প্রস্তুত করা।

### ২. প্রয়োজনীয় টুলস ও লাইব্রেরি:
- **Node.js 20+ / pnpm** (`apps/web`)
- **Python 3.12+ / Poetry বা venv** (`apps/api`)
- **Git** (Version Control)

### ৩. ধাপে ধাপে করণীয় কাজ:
1. `porasuna.com` রুট ডিরেক্টরিতে `apps/web` এবং `apps/api` তৈরি করো।
2. `apps/web`-এ Next.js 15 ইনিশিয়ালাইজ করো:
   ```bash
   npx create-next-app@latest apps/web --typescript --tailwind --eslint --app --src-dir=false --import-alias="@/*" --use-pnpm
   ```
3. `apps/web`-এ প্রয়োজনীয় ডিপেন্ডেন্সি ইনস্টল করো:
   - UI: `pnpm dlx shadcn@latest init` এবং `pnpm add lucide-react clsx tailwind-merge`
   - Video & Icons: `pnpm add video.js @types/video.js plyr`
   - Math: `pnpm add mathjax-full katex`
4. `apps/api`-তে পাইথন ভার্চুয়াল এনভায়রনমেন্ট তৈরি ও ডিপেন্ডেন্সি ইনস্টল করো:
   ```bash
   python -m venv venv
   source venv/bin/activate  # Windows: .\venv\Scripts\activate
   pip install django django-ninja psycopg[binary] pydantic redis arq uvicorn python-dotenv httpx argon2-cffi PyJWT
   django-admin startproject config apps/api
   ```
5. এনভায়রনমেন্ট ফাইল `.env.example` প্রস্তুত করো (DATABASE_URL, REDIS_URL, BKASH_*, BUNNY_*, META_*).

### 🤖 Agent Execution Prompt (Phase 0):
```text
Task: Initialize the PORASUNA Monorepo structure with Next.js 15 (App Router) in `apps/web` and Django Ninja in `apps/api`.
Configure TypeScript strict mode, Tailwind CSS v4, shadcn/ui base components (Button, Input, Switch, Dialog, Toast) in `apps/web`.
Configure Django 5 ASGI project with Django Ninja NinjaAPI instance in `apps/api/config/api.py`.
Create root .gitignore, .env.example, and verify that both web (port 3000) and api (uvicorn port 8000) run without errors.
```

---

## 🗄️ ফেজ ১: ডেটাবেস স্কিমা ও লিগেসি ডেটা মাইগ্রেশন (Database Migration)

### ১. উদ্দেশ্য:
`E:\PORASUNA\porasun1_course.sql`-এর ৪৩টি MySQL টেবিলের সমস্ত ডেটা লস ছাড়াই আধুনিক PostgreSQL 16 স্কিমায় কনভার্ট ও লোড করা।

### ২. প্রয়োজনীয় টুলস:
- PostgreSQL 16 (pgAdmin / psql)
- Django ORM Migrations & Python Data Extraction Script

### ৩. ধাপে ধাপে করণীয় কাজ:
1. `porasun1_course.sql` পার্স করে ৪৩টি টেবিলের জন্য Django Models তৈরি করো:
   - `users_auth`: User, UserProfile, DeviceSession, Role
   - `catalog_courses`: Course, Lesson, Topic, Category, LessonProgress
   - `materials_drm`: StudySheet, Book, MaterialCategory
   - `exams_analytics`: Exam, Question, Option, ExamSubmission, QuizResult
   - `orders_payments`: Order, OrderItem, Payment, Coupon, Invoice
   - `admin_finance`: Account, JournalVoucher, JournalItem, Settlement, InstructorContract
   - `core_cms`: Setting, Slider, Notice, BlogPost, AboutSection
2. প্রতিটি মডেলে নতুন প্রয়োজনীয় ফিল্ড যুক্ত করো:
   - `Topic`: `is_downloadable = models.BooleanField(default=False)`
   - `StudySheet`: `is_downloadable = models.BooleanField(default=False)`
   - `StudySheet`: `source_type = models.CharField(choices=['gdrive', 'r2', 'local'])`
3. **জিরো-ডেটা-লস ETL স্ক্রিপ্ট ও টাইপ কনভার্সন:**
   - ডেটা রূপান্তরের সময় সমস্ত কারেন্সি ফিল্ডকে লিগেসি `decimal(8,2)` থেকে ওভারফ্লো-প্রুফ **`NUMERIC(14,2)`**-তে রূপান্তর করো।
   - সকল মোবাইল নম্বরকে আন্তর্জাতিক E.164 ফরম্যাটে (`+8801XXXXXXXXX`) নর্মালাইজ করো এবং ডুপ্লিকেট অ্যাকাউন্ট মার্জ করো।
   - JSON মেটাডেটা ও টাইমস্ট্যাম্পগুলোকে PostgreSQL native `JSONB` এবং `TIMESTAMPTZ`-এ রূপান্তর করো।
4. **প্রগ্রেসিভ শ্যাডো অথেনটিকেশন ও বাল্ক Argon2id র‍্যাপিং:**
   - কাটওভারের সময় ডেটাবেসের সমস্ত লিগেসি MD5/SHA1 পাসওয়ার্ডকে একযোগে **`Argon2id(legacy_hash)`** দিয়ে র‍্যাপ করে নাও। এর ফলে যেসকল ব্যবহারকারী কখনোই লগইন করবে না, তাদের পাসওয়ার্ডও সুরক্ষিত থাকবে।
   - লগইনের সময় লিগেসি পাসওয়ার্ড মিললে সরাসরি আধুনিক সিঙ্গেল-লেয়ার `Argon2id(raw_password)` দিয়ে ডেটাবেস আপডেট করো।
5. **পয়েন্ট-অফ-নো-রিটার্ন ও ৩০১ এসইও পার্মানেন্ট রিডাইরেক্ট:**
   - লাইভ পেমেন্ট শুরু হওয়ামাত্র Point-of-No-Return কার্যকর হবে; রিভার্স সিঙ্ক ছাড়া পুরনো ডেটাবেসে রোলব্যাক নিষিদ্ধ।
   - পুরনো সকল PHP URL (যেমন: `/course_details.php?id=123`) থেকে নতুন `/courses/{slug}` রুটে HTTP 301 Permanent Redirect কনফিগার করো।
6. **চেকসাম ও রো-কাউন্ট ভ্যালিডেশন:**
   - একটি মাইগ্রেশন স্ক্রিপ্ট `apps/api/scripts/migrate_legacy_data.py` লিখো যা পুরাতন ডেটাবেসের তথ্য নতুন পোস্টগ্রেস টেবিলে ইনসার্ট করবে।
   - মাইগ্রেশনের পর ৪৩টি টেবিলের মোট রো সংখ্যা এবং আর্থিক টেবিলগুলোর SHA256 চেকসাম যাচাই করার স্বয়ংক্রিয় স্ক্রিপ্ট রান করো।

### 🤖 Agent Execution Prompt (Phase 1):
```text
Task: Map all 43 legacy MySQL tables from `E:\PORASUNA\porasun1_course.sql` to normalized Django Models across the 6 modular apps in `apps/api/apps/`.
Ensure `is_downloadable` boolean field is present on Topic and StudySheet models, and all monetary fields use NUMERIC(14,2).
Implement progressive shadow authentication to migrate legacy password hashes to Argon2id on first login.
Run `python manage.py makemigrations` and `python manage.py migrate` on PostgreSQL.
Execute `migrate_legacy_data.py` to port existing course, exam, question, and user records.
Verify zero data loss by running row count parity checks and SHA256 checksum comparisons on financial records.
```

---

## 🔐 ফেজ ২: অথেনটিকেশন, স্মার্ট ২-ডিভাইস লক, এন্টারপ্রাইজ RBAC ও অভিভাবক পোর্টাল (Auth, Security & RBAC)

### ১. উদ্দেশ্য:
ডুয়াল-অথ (Web-এর জন্য HttpOnly Cookie এবং Mobile App-এর জন্য Bearer Token), স্মার্ট ২-ডিভাইস লক, অ্যান্টি-DoS লগইন সিকিউরিটি, ৮টি গ্র্যানুলার RBAC রোল (মেকার-চেকার সহ) এবং অভিভাবকের সম্মতি-ভিত্তিক পোর্টাল কার্যকর করা।

### ২. প্রয়োজনীয় প্যাকেজ ও টুলস:
- `PyJWT`, `argon2-cffi`, `redis` (Python)
- Next.js Middleware, FingerprintJS / Canvas Hash (Web), Cloudflare Turnstile

### ৩. ধাপে ধাপে করণীয় কাজ:
1. **ডুয়াল-অথ ও ইউনিভার্সাল আইডেন্টিফায়ার:**
   - সমস্ত ইউজার রোলে (Student, Instructor, Admin, Parent) একক ইনপুটে **Email OR Mobile Phone** লগইন সাপোর্ট করো।
   - Django Ninja সিকিউরিটি ক্লাসে হেডার `Authorization: Bearer <token>` এবং কুকি `access_token` ভ্যালিডেট করো।
2. **২-ডিভাইস স্লট লজিক (`/api/v1/auth/login`):**
   - প্রতি লগইনে ক্লায়েন্ট থেকে `device_fingerprint` এবং `device_name` গ্রহণ করো।
   - যদি সক্রিয় ডিভাইস `< 2`: নতুন স্লট যুক্ত করো ও টোকেন ইস্যু করো।
   - যদি `== 2` এবং নতুন ডিভাইস: `HTTP 409 Conflict` রিটার্ন করো সক্রিয় ২ ডিভাইসের তালিকা এবং স্বল্পমেয়াদী `pending_login_token` (৫ মিনিট) সহ।
3. **কনকারেন্সি, Redlock ও নিরাপদ সোয়াপ কন্ট্রোল:**
   - একই সময়ে লগইন রুখতে UUID টোকেন সহ Redis Lock (`SET lock:login:{user_id} {token} NX PX 5000`) এবং নিরাপদ Lua স্ক্রিপ্ট দিয়ে রিলিজ নিশ্চিত করো।
   - ৩য় ডিভাইসে লগইন আটকে গেলে (409 Conflict) জারিকৃত `pending_login_token` ব্যবহার করে `/api/v1/auth/device/replace` এণ্ডপয়েন্টে পুরনো ডিভাইস সোয়াপ কার্যকর করো (মাসে সর্বোচ্চ ২টি সোয়াপ)।
   - অ্যাডমিন প্যানেলে ১-ক্লিকে ইউজারের সকল ডিভাইস ক্লিয়ার করার রিসেট এণ্ডপয়েন্ট তৈরি করো।
4. **অ্যান্টি-DoS লগইন গার্ড ও অ্যাডাপ্টিভ ওটিপি প্রটেকশন (Coaching Center Friendly):**
   - **ছাত্রের অ্যাকাউন্ট কখনো গ্লোবালি লক হবে না** (পরীক্ষার পূর্বে হয়রানি রোধে)।
   - লগইন ব্যর্থ হলে প্রগ্রেসিভ ডিলে (১s, ২s, ৪s) এবং ৩য় বারে Turnstile CAPTCHA বাধ্যতামূলক করো।
   - একটানা ৫ বার ভুল পাসওয়ার্ড দিলে শুধুমাত্র উক্ত **আক্রমণকারী IP / ব্রাউজার সেশন** ১৫ মিনিটের জন্য ব্লক হবে।
   - **৩-টিয়ার অ্যাডাপ্টিভ রেট লিমিটিং:**
     - টিয়ার ১: প্রতি ফোন/ইমেইলে ৬০ সেকেন্ড কুলডাউন ও ২৪ ঘণ্টায় সর্বোচ্চ ৫টি ওটিপি।
     - টিয়ার ২: প্রতি ডিভাইস ফিঙ্গারপ্রিন্টে ২৪ ঘণ্টায় সর্বোচ্চ ১০টি ওটিপি।
     - টিয়ার ৩: কোচিং সেন্টার ও হোস্টেলের শেয়ার্ড ওয়াই-ফাইয়ের জন্য Leaky Bucket (ঘণ্টায় ৬০ ওটিপি); বাস্ট ট্রাফিকে ড্রপ না করে Cloudflare Turnstile CAPTCHA চ্যালেঞ্জ উপস্থাপন।
5. **সেন্ট্রাল এনটাইটেলমেন্ট গেটকিপার (`can_access`):**
   - রিসোর্স মালিকানা ও ব্যাচ মেয়াদ (`access_valid_until >= now()`) ক্যাশ করো ভার্সনড কী দিয়ে: `ent:{uid}:v{user_ver}:{type}:{id}:v{res_ver}` (TTL = `min(60s, expiry)`।
   - **ডিভাইস স্লট ভ্যালিডেশন মিডলওয়্যারে প্রতি রিকোয়েস্টে সরাসরি চেক হবে, এনটাইটেলমেন্ট ক্যাশের ভেতর নয়** (ক্যাশ ডিভাইস-বাইপাস রোধে)।
   - কিস্তিতে `PARTIALLY_PAID` অর্ডারের ক্ষেত্রে পরিশোধিত মাইলস্টোন অধ্যায়গুলোই কেবল অনুমোদিত হবে।
6. **৮টি এন্টারপ্রাইজ RBAC রোল, মেকার-চেকার ও বাধ্যতামূলক TOTP MFA:**
   - `SUPER_ADMIN`, `FINANCE_CHECKER`, `FINANCE_MAKER`, `ACADEMIC_OPERATOR`, `SUPPORT_AGENT`, `INSTRUCTOR`, `STUDENT`, `PARENT` রোল সংজ্ঞায়িত করো।
   - `SUPER_ADMIN` এবং `FINANCE_CHECKER` রোলে লগইন ও আর্থিক কাজে বাধ্যতামূলক **Google Authenticator / TOTP MFA** কার্যকর করো।
   - `SUPPORT_AGENT`-এর ১-ক্লিক ডিভাইস রিসেটে শিক্ষার্থীর ফোনে কনফার্মেশন ওটিপি অথবা `support_device_reset_audits` টেবিলে অপরিবর্তনীয় অডিট লগ সংরক্ষণ করো।
7. **প্যারেন্ট ভেরিফাইড কনসেন্ট পোর্টাল ও সাপ্তাহিক ডাইজেস্ট:**
   - ছাত্র অভিভাবক লিংক রিকোয়েস্ট পাঠালে অভিভাবকের ইমেইল/ফোনে ভেরিফিকেশন ওটিপি যাবে। অভিভাবক অনুমোদন করলেই কেবল `parent_students` সক্রিয় (`is_verified = TRUE`) হবে।
   - প্রতি শুক্রবার বিকেলে অভিভাবকের কাছে সন্তানের সারা সপ্তাহের উপস্থিতি, মডেল টেস্ট রেজাল্ট ও বকেয়া কিস্তির নোটিফিকেশন সমন্বিত **Weekly Digest** এসএমএস/ইমেইলে পাঠাও।

### 🤖 Agent Execution Prompt (Phase 2):
```text
Task: Implement Authentication, 2-Device Lock, Anti-DoS Security, 8 RBAC Roles & Parent Verified Portal.
In `apps/api/apps/users_auth/`:
1. Build `HybridAuth` supporting Universal Email OR Phone login (Cookies for Web, Bearer for Mobile).
2. Implement 2-device slot enforcement using Redis lock (UUID token + Lua script) and `user_devices` table.
3. Build `/api/v1/auth/device/replace` endpoint authorized by short-lived `pending_login_token` (max 2 monthly swaps).
4. Implement Anti-DoS Rate Limiter (IP-based progressive delay + Turnstile CAPTCHA; zero global student account lockout) and Email/SMS OTP abuse guard.
5. Implement central `can_access(user, resource_type, resource_id)` with versioned cache keys and per-request middleware device check.
6. Implement 8 granular RBAC roles enforcing Maker-Checker boundaries for finance operations.
7. Build Parent OTP authentication (`/api/v1/auth/parent/login`) with two-way consent verification handshake.
In `apps/web/`:
Build the responsive Login/Register UI, device swap dialog, and Parent Progress Dashboard.
Verify: Test 2-device lock; test 8 RBAC role permissions; test parent login via OTP with student consent link.
```

---

## 🎥 ফেজ ৩: কোর্স কারিকুলাম, স্পেশাল ভিডিও প্লেয়ার ও লাইভ ক্লাস হাব (Courses, Video & Live Classes)

### ১. উদ্দেশ্য:
ইউটিউব, গুগল ড্রাইভ ও বানি.নেট স্ট্রিমিং সাপোর্ট সহ ১০০% ফিচারযুক্ত কপিরাইট-মুক্ত নিজস্ব সিকিউরড ভিডিও প্লেয়ার এবং গুগল মিট, জুম, জিটসি মিট ও কাস্টম ওয়েবিনার লাইভ ক্লাস সিস্টেম তৈরি করা।

### ২. প্রয়োজনীয় প্যাকেজ ও টুলস:
- Video.js / Plyr, Lucide Icons, HLS.js
- `@jitsi/react-sdk` (In-Portal Jitsi Meet Integration)
- Django Bunny Stream Token Generator Service

### ৩. ধাপে ধাপে করণীয় কাজ:
1. **কোর্স প্লেয়ার কম্পোনেন্ট (`apps/web/components/player/SecureVideoPlayer.tsx`):**
   - প্লে/পজ, ১০ সেকেন্ড ফরোয়ার্ড/রিওয়াইন্ড বাটন।
   - স্পিড কন্ট্রোল ড্রপডাউন (0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x)।
   - কোয়ালিটি সুইচার (Auto, 1080p, 720p, 480p, 360p)।
   - ফুলস্ক্রিন টগল ('f' শর্টকাট)।
   - অটো-রিজিউম লজিক (প্রতি ৫ সেকেন্ডে `last_watched_timestamp` ব্যাকএন্ডে সেভ হবে)।
2. **কপিরাইট ও জিরো-ক্লিক সিকিউরিটি শিল্ড:**
   - প্লেয়ারের ভিডিও ফ্রেমের ওপর একটি স্বচ্ছ ইনভিজিবল লেয়ার স্থাপন করো (`pointer-events: none` on iframe, `pointer-events: auto` on custom UI)।
   - ইউটিউব লোগো বা "Watch on YouTube" এ কোনো ক্লিক কাজ করবে না। স্ক্রিনে যেকোনো জায়গায় ক্লিক করলে শুধু প্লে/পজ হবে।
   - মাউস রাইট-ক্লিক সম্পূর্ণ ব্লক করো (`onContextMenu={(e) => e.preventDefault()}`).
3. **Bunny.net HLS Tokenized Stream:**
   - ব্যাকএন্ড এন্ডপয়েন্ট `/api/v1/courses/topic/{id}/stream-token` তৈরি করো যা ইউজারের আইপি ও এক্সপায়ারি দিয়ে সাইনড টোকেন তৈরি করবে (আইডিএম ডাউনলোড ব্লক)।
4. **মাল্টি-প্ল্যাটফর্ম লাইভ ক্লাস হাব (`apps/web/components/course/LiveClassHall.tsx`):**
   - `LiveClass` মডেল (`course`, `title`, `media`, `link`, `class_date`, `start_time`, `end_time`, `description`)।
   - গুগল মিট (`google_meet`), জুম (`zoom`), জিটসি (`jitsi`), ফেসবুক লাইভ/ওয়েবিনার (`webinar`) সাপোর্ট।
   - লাইভ কাউন্টডাউন টাইমার (`Starts in: Xd Xh Xm Xs`) এবং ক্লাস শুরুর মুহূর্তে `🔴 Live Now` পালসিং ব্যাজ ও "Join Class" বাটন সক্রিয় হওয়া।
   - ইন-পোর্টাল জিটসি রুম এমবেড সাপোর্ট (`@jitsi/react-sdk`) যাতে ছাত্র-ছাত্রীদের আলাদা অ্যাপ ছাড়াই ব্রাউজারে ক্লাস করা যায়।
   - লাইভ ক্লাস শেষে এক ক্লিকে রেকর্ডিং লিংক যুক্ত করে সিকিউরড ভিডিও প্লেয়ারে লেকচার হিসেবে সংরক্ষণ করার সুবিধা।

### 🤖 Agent Execution Prompt (Phase 3):
```text
Task: Build the Custom Hardened Video Player and Multi-Platform Live Class Hub.
In `apps/web/components/player/SecureVideoPlayer.tsx`:
1. Build full-featured custom HTML5 controls (Play/Pause, 10s seek forward/backward, speed 0.5x-2x, quality, timeline scrubber, fullscreen, auto-resume).
2. Implement transparent click-jacking shield over embedded YouTube / Google Drive iframes so users CANNOT click YouTube logos, channel titles, or "Watch on YouTube".
3. Disable right-click context menu on player.
In `apps/api/apps/catalog_courses/`:
1. Build endpoints for Course detail, Lesson topics list, and Bunny.net HLS signed token generator.
2. Build `LiveClass` CRUD endpoints for scheduling Google Meet, Zoom, Jitsi, and Custom Webinars.
In `apps/web/components/course/LiveClassHall.tsx`:
1. Build live class hall with real-time countdown timer ('Starts in: Xd Xh Xm Xs') switching to '🔴 Live Now' pulsing badge.
2. Provide 1-click launch for Google Meet / Zoom and embedded in-portal room for Jitsi Meet.
Verify: Play YouTube unlisted video in custom player (click anywhere toggles play/pause without leaving site); schedule a test Google Meet and verify countdown & join button render properly.
```

---

## 📖 ফেজ ৪: ম্যাটেরিয়ালস ডিআরএম, ক্লিন ভিউয়ার ও ভেরিফায়েবল সার্টিফিকেট ইঞ্জিন (DRM & Certificates)

### ১. উদ্দেশ্য:
কোর্স ও সেলস ম্যাটেরিয়ালসের জন্য ডাউনলোডেবল অন/অফ সুইচ, নট-ডাউনলোডেবল শিটের জন্য ওয়াটারমার্ক ছাড়া ফুলস্ক্রিন ক্লিন ক্যানভাস ভিউয়ার এবং WeasyPrint ইঞ্জিন দিয়ে নিখুঁত বাংলা যুক্তাক্ষর সহ ডিজিটাল সার্টিফিকেট জেনারেশন।

### ২. প্রয়োজনীয় প্যাকেজ ও টুলস:
- PDF.js, Paged.js, MathJax 3 (`tex-svg.js`), WeasyPrint (HTML5/CSS3 + Pango + HarfBuzz), qrcode (Python)
- Web Crypto API, IndexedDB

### ৩. ধাপে ধাপে করণীয় কাজ:
1. **ডাউনলোডেবল অন/অফ সুইচ (`is_downloadable: Boolean`):**
   - অ্যাডমিন ও শিক্ষক প্যানেলের শিট আপলোড ফর্মে shadcn/ui Switch বাটন যুক্ত করো।
   - `Switch ON`: স্টুডেন্ট প্যানেলে স্পষ্ট "Download PDF" বাটন থাকবে।
   - `Switch OFF`: কোনো ডাউনলোড বাটন থাকবে না; ফাইলটি সরাসরি সুরক্ষিত ক্যানভাসে লোড হবে।
2. **সুরক্ষিত পরিচ্ছন্ন ক্যানভাস ভিউয়ার (`CleanDRMViewer.tsx`):**
   - **জিরো ওয়াটারমার্ক:** কোনো শিক্ষার্থীর নাম/মোবাইল নম্বরের ভাসমান জলছাপ থাকবে না (ক্লিন ভিউ)।
   - **ফুলস্ক্রিন বাটন:** এক ক্লিকে ব্রাউজার ফুলস্ক্রিন করার বাটন।
   - **ক্লিকযোগ্য সূচিপত্র ও লিংক:** হাই-ডিপিআই রেটিনা ক্যানভাসে PDF অ্যানোটেশন লেয়ার সচল রাখো (`pdf-annotation-layer`)।
   - **কপি ও প্রিন্ট ব্লক:** `user-select: none`, `Ctrl+C`, `Ctrl+P`, `Ctrl+S`, `F12` ব্লক এবং `window.print` কল হলে তাৎক্ষণিক RAM DOM Wipe।
3. **গুগল ড্রাইভ পপ-আউট বাইপাস:**
   - ড্রাইভের আসল লিঙ্ক লুকানোর জন্য ব্যাকএন্ড ফাইল আইডি দিয়ে স্ট্রিম সংগ্রহ করবে এবং ড্রাইভের নেটিভ পপ-আউট/ডাউনলোড বার হাইড করে ক্যানভাসে রেন্ডার করবে।
4. **ভেরিফায়েবল ডিজিটাল সার্টিফিকেট ও WeasyPrint বাংলা রেন্ডারিং:**
   - $\ge ৯৫\%$ ইউনিক ভিডিও ওয়াচ টাইম এবং ফাইনাল মডেল টেস্টে পাস করলে সার্টিফিকেট জেনারেট করো।
   - ক্রিপ্টো-র্যান্ডম আইডি তৈরি করো: `CERT-YYYY-XXXX-XXXX-XXXX` এবং ক্রিপ্টোগ্রাফিক সিগনেচার: `HMAC-SHA256(cert_id + '|' + uid + '|' + cid, salt)`।
   - **WeasyPrint ইঞ্জিন** ব্যবহার করে ভেক্টর PDF তৈরি করো, যা বাংলা ফন্টের (`Hind Siliguri`) সকল যুক্তাক্ষর নিখুঁতভাবে শেপিং করে। এতে থাকবে অ্যান্টি-টেম্পার প্যাটার্ন, সিল, স্বাক্ষর এবং ইউনিক ডায়নামিক কিউআর কোড।
   - পাবলিক ভেরিফিকেশন পোর্টাল পেজ তৈরি করো: `porasuna.com/verify/{certificate_id}` (শিক্ষার্থীর নাম হাইড করার প্রাইভেসি টগল এবং ১-ক্লিকে LinkedIn Add বাটন সহ)।

### 🤖 Agent Execution Prompt (Phase 4):
```text
Task: Implement Downloadable Switch, Clean DRM Reader & WeasyPrint Verifiable Certificate Engine.
In `apps/api/apps/materials_drm/`:
1. Add `is_downloadable: bool = False` to Topic, StudySheet, and Product models.
2. Build Google Drive stream proxy endpoint that serves sanitized PDF buffers to the viewer.
3. Build Certificate Generator Service using WeasyPrint (HTML5/CSS3 + Pango + HarfBuzz) and qrcode generating vector PDF certificates with HMAC-SHA256 verification hash and crisp Bengali conjunct typography.
4. Build public verification endpoint `/api/v1/certificates/verify/{certificate_id}` with learner privacy toggle.
In `apps/web/`:
1. Build `CleanDRMViewer.tsx` with Fullscreen toggle, clickable TOC/links, and copy/print DOM wipe.
2. Build public `/verify/[id]` page displaying official certificate preview with LinkedIn add button.
Verify: Open a protected PDF (verify zero copy/print); complete course to generate certificate; inspect that Bengali conjuncts render perfectly without font corruption.
```

---

## 📝 ফেজ ৫: হাই-কনকারেন্সি লাইভ এক্সাম ও ইনস্ট্যান্ট লিডারবোর্ড (Exam Engine)

### ১. উদ্দেশ্য:
১০,০০০ পরীক্ষার্থীর লাইভ মডেল টেস্ট হ্যান্ডেল করার জন্য Redis ইন-মেমোরি স্টেট ট্র্যাকিং, প্রায়োরিটি কিউ আইসোলেশন, ফেয়ার টাই-ব্রেকিং এবং সাব-সেকেন্ড মেরিট লিডারবোর্ড তৈরি।

### ২. প্রয়োজনীয় প্যাকেজ ও টুলস:
- Redis 7 Sorted Sets, MathJax 3 LaTeX Renderer, ARQ Worker (2 Pools), k6 / Locust, PgBouncer

### ৩. ধাপে ধাপে করণীয় কাজ:
1. **সার্ভার-অথরিটেটিভ ক্লক ও ডুয়াল এক্সাম টাইমিং উইন্ডো (Fixed Global vs Flexible Window):**
   - লাইভ প্রতিযোগিতামূলক ভর্তি মডেল টেস্টে **Fixed Global Window (`global_start_time` ও `global_end_time`)** কার্যকর করো। দেরিতে আসা পরীক্ষার্থী অতিরিক্ত সময় পাবে না; নির্দিষ্ট সময়ে সবার খাতা একসাথে লক হবে (প্রশ্ন ফাঁস রোধ)।
   - প্র্যাকটিস টেস্টে শিক্ষার্থীর শুরুর সময় থেকে নিজস্ব ডিউরেশন কার্যকর হবে।
   - ক্লায়েন্ট ব্রাউজারের সিস্টেম ঘড়ির বদলে `performance.now()` মোনোটনিক টাইমার এবং প্রতি ৬০ সেকেন্ডে রি-সিঙ্ক ব্যবহার করবে।
2. **ডুয়াল রেডিস ইনস্ট্যান্স ও হাই-স্পিড অটো-সেভ (`redis-exam-state:6380`):**
   - সাধারণ ক্যাশের (`redis-cache:6379`, `volatile-lru`) বাইরে স্বাধীন **`redis-exam-state` (Port 6380, `noeviction` + AOF `appendfsync everysec`)** ইনস্ট্যান্স কনফিগার করো। এতে লাইভ এক্সাম ডেটা এবং **ARQ `high_priority` কিউ (OTP ও পেমেন্ট)** থাকবে, যা জিরো জব লস নিশ্চিত করে।
   - প্রতি অপশন সিলেকশন সাব-৫ মিলিসেকেন্ডে Redis Hashes-এ সেভ হবে।
   - **৩-স্তরীয় এক্সাম স্থায়িত্ব ও ডিউরেবিলিটি মডেল (3-Tier Durability):**
     - Tier 1: লোকাল IndexedDB বাফার সিকোয়েন্স একনলেজমেন্ট (`ack_seq_no`) সহ প্রতি ক্লিক সেভ করে।
     - Tier 2: ব্যাকএন্ডের `redis-exam-state` স্ট্রিমে পূর্ণ উত্তর-ম্যাপ জমা হওয়ার পরই কেবল ক্লায়েন্টকে **`HTTP 202 Accepted`** রিটার্ন করে (Zero Answer Loss)।
     - Tier 3: ARQ `bulk_evaluation` ওয়ার্কার ডাটাবেসে `SELECT ... FOR UPDATE` দিয়ে `exam_attempts` রো লক করে খাতা মূল্যায়ন সম্পন্ন করে।
3. **অন-ডিমান্ড ওএমআর পিডিএফ ও রিভিশন রিক্যালকুলেশন ইঞ্জিন:**
   - WeasyPrint ওএমআর PDF তাৎক্ষণিকভাবে ১০,০০০ খাতার জন্য তৈরি হবে না (CPU Starvation রোধে); ফলাফল প্রকাশের পর শিক্ষার্থী ড্যাশবোর্ড থেকে "Download OMR Card" ক্লিক করলে অন-ডিমান্ডে তৈরি হয়ে Cloudflare R2-তে ক্যাশ হবে।
   - **উত্তরমালা রিভিশন ফ্লো:** প্রশ্ন বা উত্তরে অসঙ্গতি থাকলে `re_evaluate_exam(exam_id, revision_id)` কল করে স্বয়ংক্রিয়ভাবে সমস্ত পরীক্ষার্থীর নম্বর পুনর্গণনা ও লিডারবোর্ড পুনর্গঠন করো।
4. **MCQ ও লিখিত (CQ) সমন্বিত মেধা তালিকা (Composite Merit Ranking):**
   - মোট নম্বর = MCQ স্বয়ংক্রিয় স্কোর + CQ গুগল ড্রাইভ খাতার শিক্ষক গ্রেডিং স্কোর।
5. **নেগেটিভ মার্কিং ও ফেয়ার টাই-ব্রেকিং ইঞ্জিন:**
   - মার্কস সূত্র: `Marks = (Correct * M_pos) - (Incorrect * M_neg)`।
   - সমান মার্কস পেলে যে দ্রুত পরীক্ষা শেষ করেছে সে উপরে থাকবে:  
     `Leaderboard_Score = Marks + (1 - TimeTakenSeconds / TotalExamSeconds) * 0.0001`।
   - Redis Sorted Sets (`ZADD exam:{exam_id}:leaderboard {score} {user_id}`) ব্যবহার করে ১০,০০০ জনের লিডারবোর্ড তৈরি হবে < ১ সেকেন্ডে।
6. **k6 / Locust লোড টেস্টিং ভ্যালিডেশন (১০,০০০ কনকারেন্সি):**
   - PgBouncer কানেকশন পুলার সক্রিয় রেখে ৩ মিনিটে ১০,০০০ ভার্চুয়াল শিক্ষার্থীর অটো-সেভ ও ১৫ সেকেন্ড বার্স্ট সাবমিশন পরীক্ষা করো।

### 🤖 Agent Execution Prompt (Phase 5):
```text
Task: Build High-Concurrency Exam Engine with Queue Segregation, Fair Tie-Breaking & 10,000 Load Test.
In `apps/api/apps/exams_analytics/`:
1. Implement server clock delta sync endpoint `/api/v1/exams/{id}/time`.
2. Store active student answers in Redis DB 1 Hashes with AOF durability.
3. Configure 2 dedicated ARQ queues: `high_priority` (auth/payments) and `bulk_evaluation` (exam grading).
4. Implement auto-grading worker with negative marking and fair tie-breaking composite score in Redis Sorted Sets.
5. Accept client full-payload answer map backup on final submit to guarantee zero answer loss.
In `apps/web/`:
Build the Exam Hall UI with MathJax 3 LaTeX equation rendering, delta countdown timer, and WeasyPrint OMR scorecard.
In `tests/load/`:
Write k6 load test script simulating 10,000 concurrent students with PgBouncer connection pooling.
Verify: Confirm P95 answer latency < 50ms, all 10,000 results processed in <= 30 seconds, and zero 5xx errors.
```

---

## 💳 ফেজ ৬: পেমেন্ট, কিস্তি, কুপন, সিওডি, মেকার-চেকার সেটেলমেন্ট ও ডাবল-এন্ট্রি অ্যাকাউন্টিং (Finance & Commerce)

### ১. উদ্দেশ্য:
বিকাশ টোকেনাইজড ডিরেক্ট এপিআই, স্যান্ডবক্স সিমুলেটর, ম্যানুয়াল TrxID, কিস্তি পেমেন্ট (Installments), কুপন ও কন্ট্রা-রেভিনিউ, ফিজিক্যাল বইয়ের সিওডি (COD) ও রিটার্ন লজিস্টিকস, মেকার-চেকার ১-টু-N সেটেলমেন্ট ব্যাচ এবং ৪৮ ঘণ্টা রয়্যালটি এসক্রো হোল্ড।

### ২. প্রয়োজনীয় প্যাকেজ ও টুলস:
- bKash Tokenized Direct API SDK, SSLCommerz, WeasyPrint (PDF Invoice), pandas/csv (Python)

### ৩. ধাপে ধাপে করণীয় কাজ:
1. **মাল্টি-মোড বিকাশ সার্ভিস ও "Ask Parent to Pay" ইঞ্জিন:**
   - `Mode 1 (live_pgw)`: অফিশিয়াল bKash Tokenized Checkout API ও বাধ্যতামূলক Re-Query।
   - `Mode 2 (sandbox_sim)`: লোকাল ডেভেলপার সিমুলেটর মোডাল (`#e2136e`), যা `DJANGO_ENV=production`-এ `HTTP 403 Forbidden` দ্বারা সুরক্ষিত থাকবে।
   - `Mode 3 (manual_trx)`: শিক্ষার্থী সেন্ড মানি করে TrxID সাবমিট করলে `PENDING_VERIFICATION` স্টেটে যাবে (২৪ ঘণ্টা উইন্ডো)।
   - **"Ask Parent to Pay":** শিক্ষার্থী অভিভাবকের নম্বর দিলে ২৪ ঘণ্টার সাইনড পেমেন্ট লিংক (`/pay/req/{uuid}`) সহ SMS/WhatsApp বার্তা প্রেরণ। অভিভাবক পে করলে স্বয়ংক্রিয় এনরোলমেন্ট।
2. **ট্রিপল-অ্যাক্সিস ডিকাপল্ড স্টেট মেশিন ও আইটেম-লেভেল এনটাইটেলমেন্ট:**
   - `order_status`: `ORDER_PENDING` → `ORDER_CONFIRMED` → `ORDER_PROCESSING` → `ORDER_COMPLETED` | `ORDER_CANCELLED`।
   - `payment_status`: `PAYMENT_UNPAID` → `PENDING_VERIFICATION` → `PAYMENT_PROCESSING` → `PAYMENT_PAID` | `PARTIALLY_PAID` | `COD_PENDING` | `REFUND_FROZEN` → `REFUNDED` (বা রিজেক্ট হলে `PAYMENT_PAID`)-এ প্রত্যাবর্তন।
   - `fulfillment_status`: `UNFULFILLED` → `PACKED` → `SHIPPED` → `DELIVERED` | `RETURNED_UNDELIVERED` | `RETURNED_DEFECTIVE`।
   - মিক্সড কার্টে ডিজিটাল কোর্স ও ফিজিক্যাল বইয়ের এনটাইটেলমেন্ট আইটেম-লেভেলে পরিচালিত হবে।
3. **ডাবল-এন্ট্রি অ্যাকাউন্টিং, ডুয়াল ডিফার্ড ট্রিগার ও মেকার-চেকার:**
   - `journal_items` এবং `journal_vouchers` উভয় টেবিলে ডিফার্ড ট্রিগার (`trg_check_voucher_balance_on_post`) কার্যকর করো, যা `DRAFT → POSTED` ট্রানজিশনের সময় $\sum 	ext{Debit} \equiv \sum 	ext{Credit}$ পরীক্ষা করবে।
   - কনস্ট্রেইন্ট: `CHECK (status != 'POSTED' OR approved_by_id IS NOT NULL)` এবং `CHECK (approved_by_id IS NULL OR created_by_id != approved_by_id)`।
   - পোস্টিং প্রোসিডিউর: `SELECT post_journal_voucher(:voucher_id, :checker_id);`।
   - সিস্টেম বট (`is_system_bot = TRUE`) পেমেন্ট কালেকশন ভাউচার (`JV-COL`) অটো-পোস্ট করবে; কিন্তু ব্যাংক সেটেলমেন্ট (`JV-SET`), টিচার পে-আউট ও রিফান্ড মানুষের মেকার-চেকার দ্বারা ছাড় হবে।
   - **৪৮ ঘণ্টার এসক্রো হোল্ড ও ওয়াচ-প্রগ্রেস স্ন্যাপশট:** রিফান্ড আবেদনে তৎক্ষণাৎ ওয়াচ-টাইম স্ন্যাপশট লক করো; রয়্যালটি ৪৮ ঘণ্টা এসক্রোতে থাকবে।
4. **কার্ট, কুপন ZSET হোল্ড ইঞ্জিন ও কন্ট্রা-রেভিনিউ অ্যাকাউন্টিং:**
   - Redis ZSET (`coupon:{code}:holds` with user_id, expiry_timestamp) ভিত্তিক কুপন হোল্ড মেকানিজম তৈরি করো (Zero Quota Leakage)।
   - প্ল্যাটফর্ম প্রমোশনাল ডিসকাউন্ট ডিফল্টভাবে প্ল্যাটফর্মের আয় থেকে বহন করবে (`Debit: 40109000`), শিক্ষকের চুক্তিবদ্ধ মূল রয়্যালটি অপরিবর্তিত থাকবে।
5. **কিস্তি পেমেন্ট সিস্টেম (Installments) ও আনুপাতিক রয়্যালটি:**
   - কোর্স মূল্য $\ge$ ৳৫,০০০ হলে ২-৩ কিস্তির অপশন দাও। মাইলস্টোন ভিত্তিক অধ্যায় আনলক এবং সংগৃহীত কিস্তির অনুপাতে রয়্যালটি এক্রুয়াল।
6. **ক্যাশ অন ডেলিভারি (COD), ত্রুটিযুক্ত বই রাইট-অফ ও ভ্যাট:**
   - ডেলিভারি সম্পন্ন হলে: `Debit: COD Clearing (10215104)`, `Debit: COGS (50110000)`, `Credit: Book Revenue (40104000)`, `Credit: Inventory (10300000)`।
   - অডেলিভারকৃত পার্সেল ফেরত: কোনো COGS রিভার্সাল নেই; সংরক্ষিত স্টক ইনভেন্টরিতে ফেরত; রিটার্ন চার্জ: `Debit: Courier Delivery Expense (50180015)`।
   - ডেলিভারির পর ত্রুটিযুক্ত বই ফেরত: সাধারণ স্টকে ফেরত না দিয়ে ড্যামেজড স্ক্র্যাপ রাইট-অফ করো (`Debit: Damaged Inventory 10300050 / Write-off 50180035`, `Credit: COGS 50110000`)।
   - কালেকশন জার্নালে ভ্যাট আউটপুট ক্রেডিট: `Credit: VAT Payable (20104000)`।

### 🤖 Agent Execution Prompt (Phase 6):
```text
Task: Build Payment Engine, Order FSM, Installments, Coupons, COD Logistics, Maker-Checker CSV Reconciliation & Accounting.
In `apps/api/apps/orders_payments/` & `admin_finance/`:
1. Implement `bKashService` (live_pgw, sandbox_sim with prod guard, manual_trx) and mandatory re-query.
2. Implement Order FSM (PENDING -> PROCESSING -> PARTIALLY_PAID / PAID / FAILED / REFUNDED / SHIPPED / RETURNED).
3. Build Coupon Engine with contra-revenue ledger integration (`Sales Discounts 40109000`).
4. Build Installment Engine with milestone chapter locking, proportional royalty accrual, and Accounts Receivable tracking.
5. Integrate Courier API for COD book delivery, return parcel inventory reversal (FIFO), and delivery fee income (`40105000`).
6. Implement 1-to-N `SettlementBatch (Draft)` generator from CSV statement requiring `FINANCE_CHECKER` approval with `CHECK (created_by != approved_by)`.
7. Implement 48-hour Payout Escrow Hold on teacher royalties and affiliate commissions.
8. Implement Refund Engine with 48h / <15% consumption check, bKash Refund API, and reversal voucher (`reverse_tnx=1`).
In `apps/web/`:
Build Checkout flow supporting bKash, Coupons, Installment selection, COD address form, and Finance CSV Upload portal.
Verify: Test coupon contra-revenue entry; test installment milestone lock; test CSV statement Maker-Checker approval; verify teacher royalty is locked for 48h.
```

---

## 📤 ফেজ ৭: শিক্ষার্থী ড্রাইভ সাবমিশন ও শিক্ষক রিভিউ পোর্টাল (Student Submissions)

### ১. উদ্দেশ্য:
শিক্ষার্থীদের পরীক্ষার খাতার ছবি ও অ্যাসাইনমেন্ট নিজস্ব গুগল ড্রাইভ লিঙ্কের মাধ্যমে জমা নেওয়া এবং শিক্ষকের মূল্যায়ন পোর্টাল তৈরি করা।

### ২. ধাপে ধাপে করণীয় কাজ:
1. **শিক্ষার্থী সাবমিশন ফর্ম ও ড্রাইভ মেটাডাটা স্ন্যাপশট (`apps/web/components/exam/StudentDriveSubmission.tsx`):**
   - শিক্ষার্থীরা তাদের লিখিত পরীক্ষার খাতার ছবি বা পিডিএফ গুগল ড্রাইভে তুলে শেয়ার লিঙ্ক সাবমিট করবে।
   - **ড্রাইভ মেটাডাটা স্ন্যাপশট:** ব্যাকএন্ড সাবমিশন সময়ে গুগল ড্রাইভ API কল করে `drive_file_id`, `file_size_bytes`, `mime_type` এবং `modified_time_at_submission` অপরিবর্তনীয়ভাবে সংরক্ষণ করবে। ডেডলাইনের পর এডিট হলে `LATE_EDIT_DISQUALIFIED` ফ্ল্যাগ হবে।
   - **Cloudflare R2 ব্যাকআপ স্ন্যাপশট:** সাবমিশনের পর ব্যাকগ্রাউন্ড ওয়ার্কার সাথে সাথে ড্রাইভ ফাইলের অপরিবর্তনীয় কপি ডাউনলোড করে **Cloudflare R2 Object Storage**-এ স্থায়ীভাবে সংরক্ষণ করবে (`student-submissions/{submission_id}.pdf`), যাতে শিক্ষার্থী পরবর্তীতে ড্রাইভ ফাইল আনশেয়ার বা মুছে দিলেও শিক্ষকের গ্রেডিং বিঘ্নিত না হয়।
   - **SSRF গার্ড (OWASP Standards):** এক্সটার্নাল URL ভ্যালিডেশনে শুধুমাত্র `drive.google.com` এবং `docs.google.com` অনুমোদিত হবে; লোকালহোস্ট ও প্রাইভেট আইপি (`127.0.0.1`, `169.254.169.254`, RFC 1918) এবং DNS রি-বাইন্ডিং কঠোরভাবে ড্রপ হবে।
2. **শিক্ষক ও অ্যাডমিন রিভিউ ইন্টারফেস (`apps/web/app/(admin)/submissions/`):**
   - শিক্ষক প্যানেলে শিক্ষার্থীদের জমা দেওয়া ড্রাইভ লিঙ্কের খাতা সরাসরি পাশে প্রিভিউ দেখা যাবে এবং ডানপাশে মার্কস ও মন্তব্য এন্ট্রি দিয়ে সাবমিট করার সুবিধা থাকবে।

### 🤖 Agent Execution Prompt (Phase 7):
```text
Task: Build the Student Google Drive Script Submission and Teacher Grading Portal.
In `apps/api/apps/exams_analytics/`:
Create `StudentSubmission` model with fields: `exam_id`, `student_id`, `gdrive_url`, `marks_obtained`, `feedback`, `status`.
In `apps/web/`:
1. Build student submission modal accepting Google Drive URLs.
2. Build teacher grading screen with split-view (Drive Script Viewer on left, Marking & Feedback form on right).
Verify: Submit a test Drive link as student; grade it as teacher and verify marks appear on student dashboard.
```

---

## 📈 ফেজ ৮: গ্রোথ মার্কেটিং, মেটা CAPI, অ্যাফিলিয়েট ইঞ্জিন ও অমনিচ্যানেল নোটিফিকেশন (Marketing & Affiliates)

### ১. উদ্দেশ্য:
মেটা পিক্সেল, সার্ভার-সাইড মেটা কনভার্সন এপিআই (Meta CAPI), গুগল অ্যানালিটিক্স ৪, ইউটিএম আরওএএস ট্র্যাকিং, অ্যাফিলিয়েট পার্টনার কমিশন ও পে-আউট ইঞ্জিন এবং অমনিচ্যানেল নোটিফিকেশন সার্ভিস।

### ২. ধাপে ধাপে করণীয় কাজ:
1. **ক্লায়েন্ট সাইড ট্র্যাকিং (`apps/web/lib/analytics.ts`):**
   - Meta Pixel (`fbq`) এবং GA4 ডেটালেয়ার ইভেন্ট ফায়ার (`PageView`, `ViewContent`, `InitiateCheckout`, `Purchase`)।
2. **সার্ভার-সাইড মেটা CAPI সার্ভিস (`apps/api/services/meta_capi.py`):**
   - বিকাশ পেমেন্ট সম্পন্ন হওয়া মাত্র ব্যাকগ্রাউন্ড ARQ Worker থেকে সরাসরি Facebook Graph API-তে `Purchase` ইভেন্ট পাঠাও (Hashed Phone, Hashed Email, Value, Currency BDT, Event ID)।
   - ব্রাউজার পিক্সেল ও সার্ভার CAPI ইভেন্টকে একই `order.uuid` দিয়ে Deduplicate করো।
3. **ইউটিএম ও ক্যাম্পেইন ROAS অ্যানালিটিক্স:**
   - ভিজিটর এলে `utm_source`, `utm_medium`, `utm_campaign` পার্স করে সেশনে রাখো এবং অর্ডারের সাথে ডাটাবেসে সেভ করে ক্যাম্পেইন আরওএএস ক্যালকুলেট করো।
4. **অ্যাফিলিয়েট পার্টনার ও অ্যাম্বাসেডর কমিশন ইঞ্জিন:**
   - ইউনিক রেফারেল লিঙ্ক তৈরি করো: `porasuna.com/course/xxx?ref=AMBASSADOR10` (৩০ দিনের অ্যাট্রিবিউশন কুকি)।
   - বিক্রি সম্পন্ন হলে স্বয়ংক্রিয় কমিশন হিসাব করে লেজারে ক্রেডিট করো: `Credit: Affiliate Payable (20105000)` এবং `Debit: Affiliate Marketing Expense (50180025)`।
   - সেলফ-সার্ভিস অ্যাফিলিয়েট পোর্টাল তৈরি করো যাতে পার্টনাররা উপার্জিত কমিশন দেখতে পারে এবং বিকাশ/ব্যাংকে উইথড্র রিকোয়েস্ট পাঠাতে পারে।
5. **অমনিচ্যানেল নোটিফিকেশন ডিসপ্যাচার (`core_platform/services/notifications.py`):**
   - চ্যানেল ১ (এসএমএস): Greenweb/SSL Wireless দিয়ে ওটিপি, ইনভয়েস লিংক ও ওএমআর রেজাল্ট কার্ড পাঠাও।
   - চ্যানেল ২ (পুশ FCM): Firebase Cloud Messaging ও Web Push API দিয়ে লাইভ ক্লাস অ্যালার্ট পাঠাও।
   - চ্যানেল ৩ (ইমেইল): SendGrid/SMTP দিয়ে ব্র্যান্ডেড HTML ইনভয়েস ও সার্টিফিকেট পাঠাও।
   - চ্যানেল ৪ (ইন-অ্যাপ SSE): সার্ভার-সেন্ট ইভেন্টস দিয়ে ইনস্ট্যান্ট গ্রেডিং অ্যালার্ট পাঠাও।

### 🤖 Agent Execution Prompt (Phase 8):
```text
Task: Implement Meta CAPI, GA4, UTM Attribution, Affiliate Commission Engine & Omnichannel Dispatcher.
In `apps/api/services/meta_capi.py`:
Implement async server-to-server POST to Meta Graph API for `Purchase` event deduplicated with `order.uuid`.
In `apps/api/apps/admin_finance/`:
Implement Affiliate Partner tracking (`?ref=CODE`), 30-day cookie attribution, and `Affiliate Payable Liability (20105000)` ledger entries with withdrawal payout approval workflow.
In `core_platform/services/notifications.py`:
Implement unified multi-channel dispatcher supporting SMS (Greenweb/SSL Wireless), Web/Mobile Push (FCM), Transactional Email, and In-App SSE alerts via background ARQ tasks.
In `apps/web/lib/analytics.ts` & `apps/web/`:
Push standard e-commerce events to dataLayer and fbq; build the Affiliate Dashboard and Payout Request UI.
Verify: Trigger purchase via ?ref=CODE; verify affiliate commission ledger entry, Meta CAPI payload, and SMS dispatch.
```

---

## 🌐 ফেজ ৯: অমনিচ্যানেল রিমোট কনফিগ, PWA ও প্রোডাকশন ডেপ্লয়মেন্ট (PWA & VPS Deploy)

### ১. উদ্দেশ্য:
সার্ভিস ওয়ার্কার PWA, সেন্ট্রাল রিমোট কনফিগ (`/api/v1/core/config`) এবং Coolify দিয়ে VPS-এ স্বয়ংক্রিয় ডেপ্লয়মেন্ট।

### ২. ধাপে ধাপে করণীয় কাজ:
1. **সেন্ট্রাল রিমোট কনফিগ (`/api/v1/core/config`):**
   - মেইনটেন্যান্স মোড টগল, ফোর্সড অ্যাপ আপডেট ভার্সন এবং জরুরি ব্যানার নোটিশ এপিআই প্রস্তুত করো।
2. **Serwist PWA কনফিগারেশন (`apps/web`):**
   - `@serwist/next` দিয়ে সার্ভিস ওয়ার্কার কনফিগার করো; অফলাইনে অ্যাপ শেল ও ফন্ট ক্যাশ করো।
3. **Coolify প্রোডাকশন ডেপ্লয়মেন্ট কনফিগারেশন (`deploy/`):**
   - Next.js Standalone Dockerfile এবং Django Ninja ASGI Dockerfile তৈরি করো।
   - `docker-compose.prod.yml` প্রস্তুত করো (Nginx, Next.js, Django, Redis, PostgreSQL)।
   - গিটহাবে পুশ করলে Coolify এক ক্লিকে অটো-ডেপ্লয় করবে।

### 🤖 Agent Execution Prompt (Phase 9):
```text
Task: Finalize PWA Service Worker, Central Remote Config, and Coolify VPS Deployment.
In `apps/api/apps/core_platform/`:
Build `/api/v1/core/config` supporting remote maintenance mode toggle and dynamic alert banners.
In `apps/web/`:
Configure Serwist PWA manifest and service worker.
In `deploy/`:
Create multi-stage production Dockerfiles for Next.js and Django Ninja with healthcheck endpoints.
Verify: Run production build locally with Docker Compose; verify website loads, PWA installs, and APIs respond.
```

---

## 🏁 চূড়ান্ত সফলতার মাপকাঠি (Definition of Done - DoD)

প্রজেক্টটি সফলভাবে সম্পন্ন হয়েছে বলে গণ্য হবে যখন:
1. ✅ **PORASUNA** ব্র্যান্ডিংয়ে প্ল্যাটফর্মটি লাইভ হবে (কোনো ভার্সন বা সাফিক্স ছাড়া)।
2. ✅ কোর্স, সেলস এবং ম্যাটেরিয়ালসে **Downloadable Switch: ON/OFF** কাজ করবে।
3. ✅ নট-ডাউনলোডেবল শিটগুলো ওয়াটারমার্ক ছাড়া ফুলস্ক্রিন ও ক্লিকেবল লিংক সহ শতভাগ কপি ও প্রিন্ট প্রটেকশনে চলবে।
4. ✅ কাস্টম স্পেশাল ভিডিও প্লেয়ারে ইউটিউব/ড্রাইভ লোগোতে ক্লিক করা যাবে না এবং সোর্স সম্পূর্ণ সুরক্ষিত থাকবে।
5. ✅ শিক্ষার্থীরা নিজেদের গুগল ড্রাইভ লিঙ্ক দিয়ে পরীক্ষার খাতা ও হোমওয়ার্ক জমা দিতে পারবে।
6. ✅ ২-ডিভাইস লক (UUID Redlock + নিরাপদ Lua স্ক্রিপ্ট), `pending_login_token` ভিত্তিক সেলফ-সোয়াপ এবং অ্যান্টি-DoS রেট লিমিটিং (ছাত্রের অ্যাকাউন্ট কখনো গ্লোবালি লক হবে না) সম্পূর্ণ সক্রিয় থাকবে।
7. ✅ সেন্ট্রাল এনটাইটেলমেন্ট সার্ভিস (`can_access`) ভার্সনড কী দিয়ে ক্যাশ হবে এবং ডিভাইস স্লট প্রতি রিকোয়েস্টে মিডলওয়্যারে যাচাই হবে।
8. ✅ বিকাশ ট্রাই-মোড পেমেন্ট চলবে এবং `DJANGO_ENV=production`-এ স্যান্ডবক্স সিমুলেটর কঠোরভাবে `HTTP 403 Forbidden` দ্বারা সুরক্ষিত থাকবে।
9. ✅ অর্ডার স্টেট মেশিন (`PENDING` → `PARTIALLY_PAID` / `PAID` / `REFUNDED` / `SHIPPED` / `RETURNED`) এবং ৪৮ ঘণ্টার রিফান্ড ইঞ্জিনে রিভার্সাল ভাউচার ও রয়্যালটি ক্ল-ব্যাক সফলভাবে কাজ করবে।
10. ✅ শিক্ষক রয়্যালটি ও অ্যাফিলিয়েট কমিশন ৪৮ ঘণ্টার রিফান্ড এসক্রো হোল্ডে থাকবে এবং রিফান্ড উইন্ডো পার হলেই কেবল উত্তোলনযোগ্য হবে।
11. ✅ লাইভ ক্লাসে Google Meet, Zoom, Jitsi Meet (ইন-পোর্টাল) ও ওয়েবিনার কার্যকর থাকবে এবং স্বয়ংক্রিয় উপস্থিতি ট্র্যাকিং চলবে।
12. ✅ লাইভ এক্সাম ইঞ্জিনে ১০,০০০ কনকারেন্ট শিক্ষার্থীর k6 লোড টেস্টে P95 অটো-সেভ লেটেন্সি < ৫০ms, ফেয়ার টাই-ব্রেকিং এবং সাবমিশন সমাপ্তির $\le ৩০$ সেকেন্ডে মেধা তালিকা তৈরি প্রমাণিত থাকবে।
13. ✅ ৪৩টি লিগেসি টেবিল জিরো-ডেটা-লস ও E.164 ফোন নর্মালাইজেশন সহ PostgreSQL-এ মাইগ্রেট হবে এবং শ্যাডো অথেনটিকেশনের মাধ্যমে প্রথম লগইনে ইউজার পাসওয়ার্ড স্বয়ংক্রিয়ভাবে modern Argon2id-তে আপগ্রেড হবে।
14. ✅ অমনিচ্যানেল নোটিফিকেশন ইঞ্জিন এসএমএস, পুশ (FCM), ইমেইল এবং ইন-অ্যাপ এসএসই চ্যানেলে নোটিফিকেশন নির্ভুলভাবে ডিসপ্যাচ করবে (আইসোলেটেড প্রায়োরিটি কিউ সহ)।
15. ✅ ডাবল-এন্ট্রি অ্যাকাউন্টিংয়ে কালেকশন ও সেটেলমেন্ট জার্নাল (Gateway Clearing Model) সঠিকভাবে পোস্ট হবে এবং ব্যালেন্স ৳০.০০-তে রিকনসাইল্ড হবে।
16. ✅ মেটা CAPI ও গুগল অ্যানালিটিক্স ৪-এ ১০০% সেলস ট্র্যাকিং সফলভাবে পৌঁছাবে (Deduplicated via `order.uuid`)।
17. ✅ কুপন ও ডিসকাউন্টের জন্য কন্ট্রা-রেভিনিউ লেজার (`Sales Discounts 40109000`) সঠিকভাবে ডেবিট হবে।
18. ✅ উচ্চমূল্যের কোর্সে কিস্তি পেমেন্ট (Installments), মাইলস্টোন চ্যাপ্টার আনলকিং এবং সংগৃহীত কিস্তির অনুপাতে রয়্যালটি এক্রুয়াল কার্যকর থাকবে।
19. ✅ WeasyPrint ইঞ্জিনে বাংলা যুক্তাক্ষর সহ কিউআর কোডযুক্ত ভেরিফায়েবল ডিজিটাল সার্টিফিকেট জেনারেট হবে এবং পাবলিক ভেরিফিকেশন পোর্টাল সত্যতা প্রমাণ করবে।
20. ✅ অ্যাফিলিয়েট রেফারেল লিঙ্ক (`?ref=CODE`) ৩০ দিনের কুকিতে ট্র্যাক হবে এবং কমিশন `Affiliate Payable Liability (20105000)`-তে জমা হবে।
21. ✅ ফিজিক্যাল বইয়ের ক্ষেত্রে Steadfast/Pathao Courier API দিয়ে ক্যাশ অন ডেলিভারি (COD) ট্র্যাকিং, রিটার্ন পার্সেল হ্যান্ডলিং এবং Inventory ও COGS লেজার (FIFO) সমন্বিত থাকবে।
22. ✅ বিকাশ ও ব্যাংক স্টেটমেন্ট CSV আপলোড করে ১-টু-N ব্যাচ রিকনসিলিয়েশন মেকার-চেকার বাধ্যবাধকতা (`created_by != approved_by`) মেনে পরিচালিত হবে।
23. ✅ ৮টি গ্র্যানুলার RBAC রোলে মেকার-চেকার পলিসি প্রযোজ্য থাকবে এবং অভিভাবক সম্মতি-ভিত্তিক ওটিপি দিয়ে লিঙ্ক হয়ে সন্তানের অগ্রগতি দেখতে পারবে।
24. ✅ ভবিষ্যতের মোবাইল অ্যাপের জন্য একই REST API কোনো পরিবর্তন ছাড়াই প্রস্তুত থাকবে।
25. ✅ **ডাইনামিক ফ্রন্টএন্ড ও সার্ভার-ড্রিভেন পেজ বিল্ডার (Dynamic-by-Data Frontend & Block CMS):** কোড ডেপ্লয় ছাড়াই অ্যাডমিন প্যানেল থেকে থিম টোকেন, মেনু, ব্যানার ও ব্লক লেআউট পরিবর্তনযোগ্য থাকবে; ইচ্ছাকৃত ভাঙা ব্লক পুরো পেজ ভাঙবে না; এবং CMS বন্ধ থাকলেও সাইটের অথেনটিকেশন, পেমেন্ট ও এক্সাম ইঞ্জিন নির্বিঘ্নে চলবে।
4. **লেকচার টাইমস্ট্যাম্পভিত্তিক ডাউট-সলভিং (Timestamped Doubt-Solving & Q&A):**
   - শিক্ষার্থী ভিডিওর নির্দিষ্ট সেকেন্ডে পজ করে প্রশ্ন করবে (`timestamp_seconds`)।
   - শিক্ষক/টিএ প্যানেলে টাইমস্ট্যাম্পযুক্ত প্রশ্ন তালিকা থাকবে এবং এক ক্লিকে ভিডিওর নির্দিষ্ট ফ্রেমে গিয়ে উত্তর প্রদান করা যাবে।
5. **অডিও-অনলি ও লো-ব্যান্ডউইথ মোড (Audio-Only Mode):**
   - প্রান্তিক এলাকার ধীরগতির ৩জি শিক্ষার্থীদের জন্য প্লেয়ারে "Audio Only" টগল বাটন দাও, যা ভিডিও অফ করে অডিও ও লেকচার শিট দেখাবে (৯০% ডেটা সাশ্রয়ী)।


