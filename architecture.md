# 🏛️ PORASUNA - Complete Technical Architecture Document

> **Document Version:** 3.1.0 (Audited & Production-Approved Enterprise Architecture)  
> **Target Path:** `E:\PORASUNA\porasuna.com\architecture.md`  
> **Project Name:** **PORASUNA** *(Strictly "PORASUNA", no version suffixes)*  
> **System Architecture:** Omnichannel Modular Monolith (Next.js 15 App Router + Django Ninja ASGI + PostgreSQL 16 + Redis 7 + Coolify PaaS)  
> **Source-of-Truth Hierarchy:** PRD governs business behavior and product scope; Architecture governs technical implementation. In conflicts, PRD prevails on requirements; Architecture prevails on infrastructure.  
> **Source Foundation:** `PRD.md` (v2.2.0), `plan.md` (v1.1.0), `PORASUNA_COMPLETE_VALIDATION_REPORT.md`, `idea.md`, and legacy MySQL database (`porasun1_course.sql`)  
> **Architecture Status:** Approved Master Architecture  
> **Author:** Antigravity Architect for PORASUNA Engineering Team

---

## ১. ভূমিকা ও অমনিচ্যানেল দর্শন (Omnichannel & Media Philosophy)

**PORASUNA** হলো একটি আধুনিক, উচ্চ-রূপান্তরকারী (High-Converting), নমনীয় (Flexible) এবং অমনিচ্যানেল এডটেক প্ল্যাটফর্ম ও এডুকেশন বিজনেস অপারেটিং সিস্টেম। 

### মূল স্থাপত্য বৈশিষ্ট্যসমূহ:
1. **নিজস্ব স্পেশাল সিকিউরড ভিডিও প্লেয়ার (Custom Hardened Video Player):**  
   প্ল্যাটফর্মের প্রতিটি ভিডিও লেকচার চলবে আমাদের নিজস্ব ব্র‍্যান্ডেড স্পেশাল ভিডিও প্লেয়ারে:
   - **১০০% আধুনিক ভিডিও ফিচার:** প্লে/পজ, ১০ সেকেন্ড ফরোয়ার্ড/রিওয়াইন্ড, স্পিড কন্ট্রোল (0.5x থেকে 2.0x), কোয়ালিটি সুইচার (Auto, 360p, 480p, 720p, 1080p), ভলিউম, সিকবার স্ক্রাবিং, ফুলস্ক্রিন টগল এবং যেখানে শেষ করেছিল সেখান থেকে স্বয়ংক্রিয় রিজিউম (Auto-Resume)।
   - **কপিরাইট ও ক্লিক প্রটেকশন (DRM & Anti-Click Guard):** ভিডিওটি YouTube বা Google Drive যেখান থেকেই আসুক—কোনো অবস্থাতেই ইউটিউব লোগো বা "Watch on YouTube" লিঙ্কে ক্লিক করা যাবে না। মাউসের রাইট-ক্লিক ব্লক ("Save video as..." আসবে না) এবং আইডিএম (IDM) দিয়ে ডাউনলোড সম্পূর্ণ বন্ধ থাকবে।
2. **মাল্টি-প্ল্যাটফর্ম লাইভ ক্লাস হাব (Live Class & Attendance Hub):**  
   গুগল মিট (`google_meet`), জুম (`zoom`), জিটসি মিট (`jitsi` — ইন-পোর্টাল এমবেডেড রুম) এবং কাস্টম ওয়েবিনার/লাইভ স্ট্রিম। এতে রয়েছে রিয়েল-টাইম কাউন্টডাউন, অটো `🔴 Live Now` পালসিং ব্যাজ, শিক্ষার্থী উপস্থিতি ট্র্যাকিং (`LiveClassAttendance`) এবং ক্লাস পরবর্তী রেকর্ডিং অটো-আর্কাইভ।
3. **ইউনিভার্সাল ডাউনলোডেবল অন/অফ সুইচ (Downloadable Toggle: ON / OFF):**  
   অ্যাডমিন ও শিক্ষক প্যানেলের প্রতিটি কন্টেন্ট আপলোড ও সংযুক্তির পাশে (কোর্স ম্যানেজমেন্ট, সেলস/ই-বুক শপ এবং স্টাডি মেটেরিয়ালস) একটি স্বজ্ঞাত **Switch বাটন** থাকবে:
   - **সুইচ ON (`is_downloadable = True` / DRM OFF):** সম্পূর্ণ সিকিউরিটি সুরক্ষা ছাড়া উন্মুক্ত; শিক্ষার্থী সরাসরি ফাইল ডিভাইসে ডাউনলোড ও প্রিন্ট করতে পারবে।
   - **সুইচ OFF (`is_downloadable = False` / DRM ON):** সম্পূর্ণ `porasuna_1.1` লেভেলের নিরাপত্তা সক্রিয় থাকবে। কোনো ডাউনলোড অপশন থাকবে না; কেবল সুরক্ষিত ক্যানভাসে ফুলস্ক্রিন ও ক্লিকেবল লিংক সহ পড়া যাবে; কপি ও প্রিন্ট সম্পূর্ণ নিষিদ্ধ।
4. **রোল-ভিত্তিক ম্যাটেরিয়ালস আপলোড পলিসি (Role-Based Content Permissions):**  
   - **অ্যাডমিন (৩টি মাধ্যম):** Google Drive PDF লিঙ্ক, Cloudflare R2 স্টোরেজ এবং হোস্টিং সার্ভার লোকাল আপলোড (Direct PDF/HTML Upload)।  
   - **শিক্ষকগণ (২টি মাধ্যম):** Google Drive PDF লিঙ্ক এবং Cloudflare R2 স্টোরেজ। *(সার্ভারের ডিস্ক স্পেস ও নিরাপত্তার স্বার্থে শিক্ষকরা সরাসরি হোস্টিং সার্ভার হার্ডডিস্কে ফাইল আপলোড করতে পারবেন না)*।  
   - **শিক্ষার্থীবৃন্দ (পরীক্ষার খাতা ও অ্যাসাইনমেন্ট সাবমিশন):** লিখিত পরীক্ষার খাতার ছবি, হোমওয়ার্ক বা অ্যাসাইনমেন্ট জমা দেওয়ার ক্ষেত্রে শিক্ষার্থীরা তাদের **নিজস্ব Google Drive লিঙ্ক** ব্যবহার করবে।
5. **সুরক্ষিত পরিচ্ছন্ন রিডিং ক্যানভাস (Clean DRM Viewer - No Watermark):**  
   নট-ডাউনলোডেবল শিটে পড়ার সুবিধার জন্য কোনো অস্বস্তিকর ভাসমান ওয়াটারমার্ক থাকবে না। তবে ফুলস্ক্রিন মোড, ক্লিকেবল সূচিপত্র ও লিঙ্কসমূহ এবং শতভাগ কপি/প্রিন্ট প্রটেকশন (`user-select: none`, `Ctrl+P/S` ব্লক, RAM DOM Wipe) থাকবে।
6. **স্মার্ট ২-ডিভাইস লক ও কনকারেন্সি গার্ড (2-Device Lock Policy):**  
   শিক্ষার্থীদের সর্বোচ্চ **২টি ডিভাইস** (যেমন: ১টি স্মার্টফোন + ১টি ল্যাপটপ/পিসি) অনুমোদিত থাকবে। ৩য় ডিভাইসে লগইনের চেষ্টা করলে পুরনো কোনো একটি ডিভাইস রিমুভ করার বিকল্প থাকবে (মাসে ২টি সেলফ-সোয়াপ) অথবা অ্যাডমিন ১-ক্লিকে রিসেট করতে পারবে। একসাথে ২টি ডিভাইসে লগইনের রেস-কন্ডিশন রুখতে Redis Distributed Lock ব্যবহৃত হবে।
7. **এন্টারপ্রাইজ ডাবল-এন্ট্রি অ্যাকাউন্টিং ও গেটওয়ে সেটেলমেন্ট (Double-Entry General Ledger):**  
   আর্থিক লেনদেনের জন্য দ্বি-ধাপের ক্লিয়ারিং মডেল: কালেকশন হলে ক্লিয়ারিং অ্যাকাউন্টে জমা এবং টি+২ দিনে ফি কেটে ব্যাংকে সেটেলমেন্ট। সংবিধিবদ্ধ ৪টি বিবরণী (Trial Balance, Balance Sheet, P&L, Cash Flow), শিক্ষকের রয়্যালটি স্প্লিট এবং `NUMERIC(14,2)` প্রিসিশন স্ট্যান্ডার্ড।
8. **সার্ভার-সাইড মেটা, গুগল ও লোকাল এসএমএস ট্র্যাকিং (Meta CAPI + GA4 + SMS):**  
   ফেসবুক বিজ্ঞাপন ও গুগল ক্যাম্পেইনের ১০০% নিখুঁত ডেটা ট্র্যাকিং। ব্রাউজারের অ্যাড-ব্লকার বা iOS Safari ট্র্যাকিং বাইপাস করার জন্য সরাসরি ব্যাকএন্ড থেকে **Server-Side Conversions API (CAPI)** ইভেন্ট পাঠানো হবে। ওটিপি ও পরীক্ষার রেজাল্ট কার্ডের জন্য বাংলাদেশি বাল্ক এসএমএস গেটওয়ে ইন্টিগ্রেশন থাকবে।
9. **সিঙ্গেল ব্যাকএন্ড, অমনিচ্যানেল ক্লায়েন্ট (Web, Android & iOS):**  
   ভবিষ্যতে মোবাইল অ্যাপ তৈরির সময় ব্যাকএন্ডের কোড পরিবর্তন না করে একই REST API দিয়ে **Next.js 15 Web**, **Android App** এবং **iOS App (Flutter)** পরিচালিত হবে।

```mermaid
flowchart TD
    subgraph Clients ["Client Layer"]
        WebClient["Next.js 15 Web & PWA (Desktop/Mobile)"]
        AndroidApp["Flutter Android App (.apk / .aab)"]
        iOSApp["Flutter iOS App (.ipa)"]
        ParentPortal["Parent Read-Only Progress Portal & SMS"]
    end

    subgraph Security_Gate ["API Gateway & Dual-Auth"]
        Cloudflare["Cloudflare DNS & WAF DDoS Shield"]
        Traefik["Traefik Reverse Proxy and SSL (Coolify Managed)"]
        AuthMiddleware["Hybrid Auth Handler (Cookie for Web / Bearer for Apps)"]
        DeviceLock["2-Device Slot Guard with Redis Atomic Lock"]
        RemoteConfig["Central Remote Config & Feature Flag Controller"]
    end

    subgraph Core_Backend ["Unified Backend (Django Ninja ASGI)"]
        API_Auth["/api/v1/auth (Dual Auth & 2-Device Lock)"]
        API_Courses["/api/v1/courses (Special Player, Batch Expiry & Live Classes)"]
        API_DRM["/api/v1/materials (Dual Mode: Downloadable ON/OFF)"]
        API_Submissions["/api/v1/submissions (Student GDrive Scripts & Teacher Grading)"]
        API_Exams["/api/v1/exams (Redis High-Concurrency Live Tests)"]
        API_Payments["/api/v1/payments (bKash Tri-Mode & Re-Query Guard)"]
        API_Marketing["/api/v1/marketing (Tracking & CAPI)"]
        API_Finance["/api/v1/finance (Double-Entry GL, Clearing & Statements)"]
        API_Config["/api/v1/core/config (Remote Config & SMS Dispatcher)"]
    end

    subgraph Storage_Media ["Storage & External Providers"]
        Postgres[(PostgreSQL 16 DB - 43 Tables, NUMERIC 14,2)]
        Redis[(Redis 7 - 2-Device Sessions, Live Exam Cache, Leaderboards)]
        LocalServerDisk["Admin Only: Server Local Disk (/media/materials/)"]
        GoogleDrive["Google Drive API / Stream (Videos, PDFs & Student Submissions)"]
        CloudflareR2["Cloudflare R2 (PDFs, Study Sheets, Zero Egress)"]
        BunnyStream["Bunny.net Stream (HLS Video CDN)"]
        YouTube["YouTube CDN (Unlisted / Public Video Embeds)"]
        SMS_Gateway["Bangladeshi Bulk SMS Gateway (Greenweb / SSL Wireless)"]
        Courier_API["Courier Logistics API (Steadfast / Pathao)"]
    end

    Clients --> Cloudflare --> Traefik --> AuthMiddleware
    AuthMiddleware --> DeviceLock --> RemoteConfig
    RemoteConfig --> Core_Backend
    Core_Backend --> Postgres
    Core_Backend --> Redis
    Core_Backend --> LocalServerDisk
    Core_Backend --> GoogleDrive
    Core_Backend --> CloudflareR2
    Core_Backend --> BunnyStream
    Core_Backend --> SMS_Gateway
    Core_Backend --> Courier_API
```

---

## ২. নিজস্ব স্পেশাল ভিডিও প্লেয়ার আর্কিটেকচার (Custom Hardened Video Player)

শিক্ষার্থী যে ভিডিওটিই দেখুক না কেন (YouTube Unlisted, Google Drive, Bunny.net বা Direct MP4), সে কেবল আমাদের নিজস্ব প্ল্যাটফর্মের ব্র‍্যান্ডেড **PORASUNA Video Player** দেখতে পাবে:

```mermaid
flowchart TD
    VideoSource[Video Source: YouTube / Google Drive / Bunny.net] --> PlayerHost[PORASUNA Custom Video Host]
    
    subgraph SecurityShield ["Transparent Click-Jacking & Copy Protection Layer"]
        ClickGuard["🛡️ Transparent Click-Interception Shield (pointer-events: none on iframe)"]
        NoContextMenu["🚫 Universal contextmenu preventDefault (No 'Save video as...')"]
        NoSourceExposure["🔒 Obfuscated Stream Buffer (No Direct URL in Inspector)"]
        IDMBlock["🚫 Bunny.net Encrypted Segment Tokens (IDM & Extension Download Block)"]
    end

    subgraph PlayerControls ["100% Native Custom Playback Controls"]
        PlayPause["⏯️ Custom Play / Pause (Spacebar / Click)"]
        SeekControls["⏪ 10s Rewind | 10s Fast-Forward ⏩"]
        SpeedControl["⚡ Speed Controls: 0.5x, 0.75x, 1.0x, 1.25x, 1.5x, 2.0x"]
        QualitySelector["⚙️ Quality Selector: Auto, 1080p, 720p, 480p, 360p"]
        FullscreenToggle["⛶ Fullscreen Mode Toggle ('f' key)"]
        AutoResume["⏱️ Auto-Resume Timestamp Tracker (Remembers exact watch position)"]
    end

    PlayerHost --> SecurityShield
    PlayerHost --> PlayerControls
```

### ২.১ ভিডিও প্লেয়ারের মূল নিরাপত্তা মেকানিজম ও বাস্তবসম্মত বাউন্ডারি (Anti-Piracy, IFrame API & Realistic Security Boundary):
1. **জিরো এক্সটার্নাল রিডাইরেক্ট ও আইফ্রেম গার্ড (Anti-Click-Through via YouTube IFrame API):**  
   - YouTube আনলিস্টেড ভিডিও প্লেব্যাকের ক্ষেত্রে অফিসিয়াল YouTube IFrame Player API (`enablejsapi=1`, `origin=https://porasuna.com`, `modestbranding=1`, `rel=0`) ব্যবহার করা হয়।
   - ব্যাকগ্রাউন্ড প্লেয়ারের ওপর একটি স্বচ্ছ সিকিউরিটি শিল্ড লেয়ার (`pointer-events: none` on iframe, `pointer-events: auto` on custom controls) সক্রিয় থাকে। ফলে ভিডিও স্ক্রিনে যেকোনো সাধারণ ক্লিকে আমাদের নিজস্ব কাস্টম প্লে/পজ ও সিক টগল হয়—ইউটিউব লোগো বা "Watch on YouTube" রিডাইরেক্ট লিংক সাধারণ শিক্ষার্থী সরাসরি ক্লিক করতে পারে না।
2. **বাস্তবসম্মত প্রটেকশন বাউন্ডারি ও ডিসক্লেইমার (Honest DRM & Protection Boundary):**  
   - **ইউটিউব স্ট্রিমিং বাউন্ডারি:** ইউটিউব আনলিস্টেড ভিডিওর ডাটা গুগলের পাবলিক CDN থেকে ব্রাউজারে আসে। এটি হার্ডওয়্যার-লেভেল Widevine DRM নয়। ব্রাউজারের নেটওয়ার্ক ইনস্পেক্টর বা স্ক্রিপ্টেড ডাউনলোডারের বিরুদ্ধে ইউটিউব ভিডিও শতভাগ অভেদ্য দাবি করা অবাস্তব। PORASUNA-র প্লেয়ার শিল্ড সাধারণ ৯৯% শিক্ষার্থীর জন্য এক্সটার্নাল ক্লিক, সরাসরি শেয়ারিং এবং কন্টেন্ট পাইরেসির বিরুদ্ধে শক্তিশালী ক্লায়েন্ট-সাইড প্রতিবন্ধকতা তৈরি করে।
   - **Bunny.net Tokenized HLS Stream (Hardened DRM):** সর্বোচ্চ সুরক্ষাপ্রাপ্ত পেইড কোর্সের জন্য Bunny.net HLS স্ট্রিমিং ব্যবহৃত হয়। এখানে ডায়নামিক ক্লায়েন্ট আইপি ও স্বল্পমেয়াদি এক্সপায়ারি টোকেন (`bunny_cdn_token_auth`), এনক্রিপ্টেড সেগমেন্টস ও সাইনড প্লেলিস্ট ব্যবহার করা হয়, যা সাধারণ ডাউনলোডার এক্সটেনশন ও ইন্টারনেট ডাউনলোড ম্যানেজার (IDM)-এর সরাসরি ডাউনলোড কার্যকরভাবে প্রতিরোধ করে।
3. **ক্লিপবোর্ড ও কন্টেক্সট মেনু প্রটেকশন:**  
   - রাইট-ক্লিক সম্পূর্ণ নিষ্ক্রিয় (`contextmenu` preventDefault)। ব্রাউজারের নেটিভ "Copy video URL" বা "Save video as..." মেনু প্রদর্শিত হয় না।
4. **অটো-রিজিউম ও ব্যাচড প্রগ্রেস ট্র্যাকিং:**  
   - শিক্ষার্থী কত মিনিট পর্যন্ত ক্লাস দেখেছে তা প্রতি ৫ সেকেন্ড পর পর লোকাল স্টেটে ট্র্যাকিং হয় এবং প্রতি ১৫–৩০ সেকেন্ড অন্তর ব্যাচ আকারে ব্যাকএন্ডে সিঙ্ক হয়। ভিডিও পজ বা পেজ ছেড়ে যাওয়ার সময় (`pagehide`) সাথে সাথে সর্বশেষ ওয়াচ টাইম সার্ভারে ফ্লাশ হয়, ফলে ১০,০০০ শিক্ষার্থীর ক্ষেত্রেও সার্ভার ডাটাবেস রাইট চাপমুক্ত থাকে।
5. **স্ক্রিন রেকর্ড ও ওএস বাউন্ডারি:**  
   - ওয়েব ব্রাউজার স্তরে ওএস-লেভেল স্ক্রিনশট বা স্ক্রিন রেকর্ডিং সম্পূর্ণ টেকনিক্যালি আটকানো সম্ভব নয়; ডাইনামিক ওয়াটারমার্ক (শিক্ষার্থীর ইমেইল/ফোন নম্বর ক্যানভাসে ঘুরিয়ে প্রদর্শন) দিয়ে অপব্যবহার চিহ্নিত করা হয়। ভবিষ্যৎ নেটিভ মোবাইল অ্যাপে ওএস-লেভেল `FLAG_SECURE` দিয়ে স্ক্রিনশট ও স্ক্রিন রেকর্ডার সম্পূর্ণ ব্লক করা হবে।


### ২.২ লেকচার টাইমস্ট্যাম্পভিত্তিক ডাউট-সলভিং (Timestamped Q&A & Doubt Engine):
1. **ভিডিওর সুনির্দিষ্ট সেকেন্ডে প্রশ্ন:** শিক্ষার্থী লেকচার চলাকালীন যেকোনো মুহূর্তে পজ করে প্রশ্ন জিজ্ঞাসা করতে পারে। ফ্রন্টএন্ড স্বয়ংক্রিয়ভাবে ভিডিওর সুনির্দিষ্ট সেকেন্ড (`timestamp_seconds: 754`) রেকর্ড করে ব্যাকএন্ডে সাবমিট করে।
2. **শিক্ষক ও টিএ ফিল্টারিং ওয়ার্কস্পেস:** শিক্ষক প্যানেলে কোর্স ও লেকচারভিত্তিক টাইমস্ট্যাম্পড প্রশ্ন কিউ জমা হয়। শিক্ষক বা টিএ প্রশ্নের টাইমস্ট্যাম্প লিঙ্কে ক্লিক করামাত্র প্লেয়ার সরাসরি ভিডিওর উক্ত ফ্রেমে পৌঁছে যায় এবং শিক্ষক সেখানেই টেক্সট, ম্যাথ সমীকরণ বা ভয়েস নোটের মাধ্যমে উত্তর প্রদান করতে পারেন।
3. **কমিউনিটি আপভোট ও ১-ক্লিক FAQ কনভার্সন:** অন্য শিক্ষার্থীরা একই প্রশ্নের পুনরাবৃত্তি না করে তাতে "Me Too / Upvote" দিতে পারে। শিক্ষক চাইলে যেকোনো গুরুত্বপূর্ণ আলোচনাকে ১-ক্লিকে "Lecture FAQ"-তে রূপান্তরিত করতে পারেন।

### ২.৩ অডিও-অনলি ও লো-ব্যান্ডউইথ মোড (Audio-Only & Data-Saver Mode for Rural Students):
1. **মফস্বল ও ধীরগতির ৩জি ফ্রেন্ডলি:** প্রান্তিক এলাকার শিক্ষার্থীদের ধীরগতির মোবাইল নেটওয়ার্ক এবং উচ্চ ডেটা খরচের কথা বিবেচনা করে প্লেয়ারে একটি **"Audio Only / Data Saver"** টগল যুক্ত থাকবে।
2. **৯০% ব্যান্ডউইথ সাশ্রয়:** টগল অন করলে ক্লায়েন্ট ভিডিও ট্রানজ্যাকশন বন্ধ করে শুধুমাত্র লো-বিট্রেট অডিও স্ট্রিম ফেচ করবে এবং ব্যাকগ্রাউন্ডে অপ্টিমাইজড লেকচার শিট ওপেন রাখবে। ফলে কম ব্যান্ডউইথেও কোনো বাফারিং ছাড়াই শিক্ষার্থী সম্পূর্ণ ক্লাস সম্পন্ন করতে পারবে।
---

## ৩. মাল্টি-প্ল্যাটফর্ম লাইভ ক্লাস ও ওয়েবিনার আর্কিটেকচার (Live Classes & Webinar Engine)

পূর্ববর্তী প্রজেক্টের `live_class` টেবিল ও লাইভস্ট্রিম ফিচারকে আরও আধুনিক ও শক্তিশালী করে নতুন **PORASUNA** আর্কিটেকচারে একীভূত করা হয়েছে। শিক্ষার্থীরা সরাসরি প্ল্যাটফর্ম থেকেই গুগল মিট, জুম, জিটসি মিট ও কাস্টম ওয়েবিনার ক্লাসে অংশ নিতে পারবে।

```mermaid
flowchart TD
    TeacherAdmin[Admin / Teacher Schedules Live Class] --> SelectPlatform{Select Media Platform}
    
    SelectPlatform -->|Google Meet| GMeet[Google Meet Integration\nURL: meet.google.com/xxx]
    SelectPlatform -->|Zoom| ZoomMeeting[Zoom Meeting Integration\nURL: zoom.us/j/xxx]
    SelectPlatform -->|Jitsi Meet| JitsiMeet[Jitsi Meet WebRTC\nIn-Portal Embedded or External]
    SelectPlatform -->|Custom Webinar / FB| WebinarStream[Custom Webinar / Live Stream\nYouTube Live / FB Live / Webcast]

    GMeet --> LiveClassSchedule[Live Class Scheduler & Notification Engine]
    ZoomMeeting --> LiveClassSchedule
    JitsiMeet --> LiveClassSchedule
    WebinarStream --> LiveClassSchedule

    subgraph StudentLiveExperience ["Student Dashboard & Course Live Hall"]
        UpcomingBadge["🟡 Upcoming Status: Dynamic Countdown Timer\n('Starts in: 2d 4h 15m 30s')"]
        LiveNowBadge["🔴 Live Now Status: Pulsing Alert Badge\n('Meeting is live now! - Join Class')"]
        EmbeddedJitsi["💻 In-Portal Embedded Meeting Room\n(No external app needed for Jitsi Meet)"]
        AttendanceLog["⏱️ Attendance Logging: LiveClassAttendance\n(Logs Join Timestamp for Teacher/Parent)"]
        PostClassRecording["📼 Post-Class Recording Archive\n(Auto-converts to Custom Video Player Lesson)"]
    end

    LiveClassSchedule --> UpcomingBadge
    UpcomingBadge -->|Time Reached| LiveNowBadge
    LiveNowBadge --> EmbeddedJitsi
    LiveNowBadge --> AttendanceLog
    LiveNowBadge --> PostClassRecording
```

### ৩.১ লাইভ ক্লাসের মূল সুবিধাসমূহ (Key Features):
1. **মাল্টি-মিডিয়া প্ল্যাটফর্ম সাপোর্ট (Multi-Platform Media):**
   - **Google Meet (`google_meet`):** সরাসরি ১-ক্লিক গুগল মিট ক্লাসে যোগদান।
   - **Zoom Meeting (`zoom`):** জুম মিটিং লিঙ্ক ও পাসকোড সহ সরাসরি অ্যাপ বা ওয়েব ক্লায়েন্টে জয়েন করার সুবিধা।
   - **Jitsi Meet (`jitsi`):** প্ল্যাটফর্মের ভেতরেই ইন-পোর্টাল এমবেডেড ফুলস্ক্রিন মিটিং রুম (`@jitsi/react-sdk`) অথবা এক্সটার্নাল লিঙ্ক। শিক্ষার্থীরা কোনো থার্ড-পার্টি অ্যাপ ছাড়াই সরাসরি ব্রাউজার থেকে শিক্ষক-শিক্ষার্থী দ্বিমুখী অডিও-ভিডিও, স্ক্রিন শেয়ার ও চ্যাট করতে পারবে।
   - **Custom Webinar / Facebook Live (`webinar` / `facebook`):** বড় আকারের ওরিয়েন্টেশন ক্লাস বা ফ্রি পাবলিক ওয়েবিনারের জন্য লাইভ লিঙ্ক সাপোর্ট।
2. **ডাইনামিক কাউন্টডাউন টাইমার ও স্টেট ট্র্যাকিং:**
   - ক্লাস শুরু হওয়ার আগ পর্যন্ত রিয়েল-টাইম টাইমার (`Starts in: Xd Xh Xm Xs`) চলবে।
   - ক্লাসের সময় পৌঁছামাত্র ইন্টারফেস স্বয়ংক্রিয়ভাবে রিফ্রেশ না হয়েই `🔴 Live Now` পালসিং ব্যাজ ধারণ করবে এবং "Join Class" বাটন দৃশ্যমান হবে।
3. **লাইভ উপস্থিতি লগিং (Live Attendance Logging):**
   - শিক্ষার্থী যখন "Join Class" বাটনে ক্লিক করবে বা ইন-পোর্টাল জিটসি রুমে প্রবেশ করবে, ব্যাকএন্ড স্বয়ংক্রিয়ভাবে `LiveClassAttendance` টাইমস্ট্যাম্প রেকর্ড সংরক্ষণ করবে। এর ফলে শিক্ষক ও অভিভাবক শিক্ষার্থীদের উপস্থিতির হার পর্যবেক্ষণ করতে পারবেন।
4. **পোস্ট-লাইভ রেকর্ডিং আর্কাইভ (Live to Recorded Pipeline):**
   - লাইভ ক্লাস শেষ হওয়ার পর শিক্ষক বা অ্যাডমিন ১-ক্লিকেই ক্লাসের রেকর্ডিং লিঙ্ক (YouTube Unlisted, Google Drive বা Bunny.net) যুক্ত করতে পারবেন।
   - এটি স্বয়ংক্রিয়ভাবে আমাদের নিজস্ব **PORASUNA Secure Video Player**-এ সংরক্ষিত লেকচার হিসেবে শিক্ষার্থীদের আর্কাইভে যুক্ত হবে।

---

## ৪. ডাউনলোডেবল অন/অফ সুইচ ও ডেলিভারি আর্কিটেকচার (Downloadable ON / OFF Pipeline)

```mermaid
flowchart TD
    ContentForm[Admin / Teacher Uploads or Attaches Material] --> SwitchCheck{Downloadable Switch State}
    
    SwitchCheck -->|Switch: ON| DownloadablePipeline[SWITCH: ON ➜ DOWNLOADABLE MODE\n(DRM OFF)]
    SwitchCheck -->|Switch: OFF| ProtectedPipeline[SWITCH: OFF ➜ PROTECTED CLEAN DRM\n(DRM ON)]

    subgraph Downloadable_Experience ["Student Downloadable Experience (Switch: ON)"]
        DirectBtn["📥 Active 'Download File' Button Visible"]
        BrowserPrint["🖨️ Browser Printing (Ctrl+P) & Copy Allowed"]
        LocalFileSave["💾 Saves directly to Student's OS Downloads Folder"]
    end

    subgraph Protected_Experience ["Student Protected Experience (Switch: OFF)"]
        HideDownload["🚫 Download Button Completely Hidden"]
        CanvasRenderer["🎨 PDF.js / Paged.js High-DPI Canvas Rendering"]
        ZeroWatermark["✨ Clean Reading: Zero Floating Name/Mobile Watermarks"]
        FullscreenMode["🖥️ 1-Click Responsive Fullscreen Reader Toggle"]
        ClickableLinks["🔗 Active Clickable TOC & Internal Document Jump Links"]
        AntiCopyPrint["🛡️ user-select: none, Keyboard Block & RAM DOM Wipe"]
    end

    DownloadablePipeline --> Downloadable_Experience
    ProtectedPipeline --> Protected_Experience
```

### ৪.১ ইউনিভার্সাল প্রয়োগ ক্ষেত্রসমূহ (Universal Application):
1. **কোর্স কারিকুলাম ও লেকচার নোটস (`catalog_courses`):**  
   প্রতিটি লেকচারের পাশে ক্লাস নোট বা শিট যুক্ত করার সময়: `[🔘 Switch: ON / OFF]`।
2. **ডিজিটাল শপ ও ই-বুক প্রোডাক্টস (`orders_payments`):**  
   ডিজিটাল বই বা পেইড স্টাডি শিট বিক্রির সময় অ্যাডমিন নির্ধারণ করবেন শিক্ষার্থী কেনার পর ফাইলটি সরাসরি ডাউনলোড করতে পারবে নাকি শুধু আমাদের সুরক্ষিত রিডারে পড়তে পারবে: `[🔘 Switch: ON / OFF]`।  
   *(ফিজিক্যাল হার্ডকপি বইয়ের ক্ষেত্রে কুরিয়ার চেকআউট ও ডেলিভারি ফি আর্কিটেকচার প্রযোজ্য হবে)*।
3. **ম্যাটেরিয়ালস লাইব্রেরি (`materials_drm`):**  
   ফ্রি ও পেইড স্টাডি শিট লাইব্রেরির প্রতিটি ডকুমেন্টে এই অপশন থাকবে: `[🔘 Switch: ON / OFF]`।

---

## ৫. রোল-ভিত্তিক কনটেন্ট ও ডকুমেন্ট পারমিশন ম্যাট্রিক্স

```mermaid
flowchart TD
    User([User Requests Material Creation]) --> CheckRole{Check User Role}
    
    CheckRole -->|ADMIN| AdminOptions["Admin Options (3 Methods):\n1. Google Drive PDF Link\n2. Cloudflare R2 Storage\n3. Hosting Server Local Disk Upload\n(Has Downloadable ON/OFF Switch)"]
    CheckRole -->|TEACHER| TeacherOptions["Teacher Options (2 Methods):\n1. Google Drive PDF Link\n2. Cloudflare R2 Storage\n(Server Disk Upload Blocked)\n(Has Downloadable ON/OFF Switch)"]
    CheckRole -->|STUDENT| StudentSubmission["Student Submissions:\nExam Scripts, Homework, Assignment Photos\nvia Student's Personal Google Drive Link"]
    
    AdminOptions --> StorageProcessor[Materials Storage Processor]
    TeacherOptions --> StorageProcessor
    StudentSubmission --> SubmissionDB[(PostgreSQL Submissions Table)]
    
    StorageProcessor --> SecurityRouter{is_downloadable == True?}
    SecurityRouter -->|Yes (Switch ON)| NativeDownload[Native Download Endpoint]
    SecurityRouter -->|No (Switch OFF)| CleanDRMViewer[Universal Clean DRM Canvas Viewer]
```

### ৫.১ শিক্ষার্থী সাবমিশন সুবিধা ও SSRF প্রতিরোধ (Student Drive Submission & SSRF Guard):
1. **শিক্ষার্থী গুগল ড্রাইভ সাবমিশন মডেল:**
   - শিক্ষার্থীরা লিখিত পরীক্ষার উত্তরপত্র (খাতার ছবি/পিডিএফ), হোমওয়ার্ক বা অ্যাসাইনমেন্ট নিজেদের গুগল ড্রাইভে আপলোড করে ড্রাইভ লিঙ্ক সাবমিট করবে।
   - এর ফলে মূল সার্ভারের স্টোরেজ সর্বদা হালকা ও চাপমুক্ত থাকবে; কোনো বাড়তি ক্লাউড স্টোরেজ বিল আসবে না।
2. **ড্রাইভ মেটাডাটা স্ন্যাপশট ও টেম্পারিং প্রতিরোধ (Immutability & Late-Edit Detection):**
   - শিক্ষার্থী যখন পরীক্ষার ড্রাইভ লিঙ্ক সাবমিট করে, ব্যাকএন্ড স্বয়ংক্রিয়ভাবে Google Drive API / সার্ভিস অ্যাকাউন্ট দিয়ে ফাইলের পাবলিক অ্যাক্সেস যাচাই করে এবং তাৎক্ষণিকভাবে ৪টি অপরিবর্তনীয় মেটাডাটা ফিল্ড সংরক্ষণ করে:
     - `drive_file_id`: ড্রাইভের ইউনিক ফাইল আইডি
     - `file_size_bytes`: জমার মুহূর্তের ফাইলের সুনির্দিষ্ট সাইজ
     - `mime_type`: অনুমোদিত ফাইল ফরম্যাট (যেমন: `application/pdf`, `image/jpeg`)
     - `modified_time_at_submission`: গুগল ড্রাইভে ফাইলটির সর্বশেষ পরিবর্তনের টাইমস্ট্যাম্প
   - পরীক্ষার নির্ধারিত সময়সীমা (Exam Deadline) শেষ হওয়ার পর কোনো শিক্ষার্থী যদি তার ড্রাইভের ফাইলে পরিবর্তন (Late Modification) বা রিপ্লেস করে, তবে শিক্ষক মূল্যায়ন প্যানেলে সাথে সাথে `LATE_EDIT_DISQUALIFIED` ওয়ার্নিং দেখতে পাবেন। গ্রেডিংয়ের সুবিধার জন্য ব্যাকএন্ডে সাময়িক লাইটওয়েট অপ্টিমাইজড পিডিএফ ক্যাশ রাখা হয়।
3. **ক্লাউডফ্লেয়ার R2 ব্যাকআপ স্ন্যাপশট (Cloudflare R2 Immutable Submission Archive):**  
   শিক্ষার্থী যখন গুগল ড্রাইভ লিংক সাবমিট করে, ব্যাকএন্ড ব্যাকগ্রাউন্ড ওয়ার্কার তাৎক্ষণিকভাবে ড্রাইভ ফাইলটির একটি অপরিবর্তনীয় স্ন্যাপশট কপি ডাউনলোড করে **Cloudflare R2 Object Storage**-এ স্থায়ীভাবে সংরক্ষণ করে (`student-submissions/{submission_id}.pdf`)। এর ফলে শিক্ষার্থী পরবর্তী সময়ে গুগল ড্রাইভের পারমিশন প্রত্যাহার, ফাইল ডিলিট বা পরিবর্তন করলেও শিক্ষকের মূল্যায়ন বা অতীত একাডেমিক রেকর্ডে কোনো ধরনের ব্যাঘাত ঘটে না।
4. **সার্ভার-সাইড রিকোয়েস্ট ফোরজারি (SSRF) প্রটেকশন (OWASP Cheat Sheet Compliant):**
   - ব্যাকএন্ড সার্ভার যখন কোনো এক্সটার্নাল ড্রাইভ বা ওয়েব লিঙ্ক যাচাই করতে যায়, তখন আক্রমণকারীরা যেন লোকালহোস্ট বা অভ্যন্তরীণ ক্লাউড মেটাডাটা সার্ভিসে অ্যাটাক করতে না পারে, সেজন্য কঠোর SSRF ফিল্টার কার্যকর থাকবে:
     - **হোস্টনেম অ্যালৌলিস্ট (Strict Allowlist):** ব্যাকএন্ড সাবমিশন ভ্যালিডেটর কঠোরভাবে শুধুমাত্র গুগল অনুমোদিত হোস্টনেম (`drive.google.com`, `docs.google.com`) গ্রহণ করবে।
     - **প্রাইভেট আইপি ও মেটাডাটা ব্লকিং:** যেকোনো লুপব্যাক বা প্রাইভেট আইপি রেঞ্জ (`127.0.0.1`, `localhost`, `::1`, AWS/GCP/Cloud মেটাডাটা `169.254.169.254`, এবং RFC 1918 প্রাইভেট নেটওয়ার্ক `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`) কঠোরভাবে ড্রপ হবে।
     - **DNS Re-binding ও রিডাইরেক্ট গার্ড:** কানেকশন তৈরির পূর্বে DNS রেজোলিউশন আইপি চেক করা হবে এবং কোনো HTTP 301/302 রিডাইরেক্টেড টার্গেট আইপি যদি প্রাইভেট হয়, তবে ট্রানজ্যাকশন তাৎক্ষণিক বাতিল হবে।

---


### ৫.২ গ্র্যানুলার এন্টারপ্রাইজ আরব্যাক ও মেকার-চেকার পারমিশন ম্যাট্রিক্স (8 RBAC Roles):
সিস্টেমে কঠোর আর্থিক ও একাডেমিক শৃঙ্খলা বজায় রাখতে ৮টি নির্দিষ্ট রোল সংজ্ঞায়িত করা হয়েছে:

```mermaid
flowchart TD
    subgraph Enterprise_Roles ["PORASUNA 8 Distinct RBAC Roles"]
        SuperAdmin["👑 SUPER_ADMIN
(Master System Governance & Emergency Switches)"]
        FinChecker["✅ FINANCE_CHECKER
(Approves & Posts Vouchers, Payouts, Refunds)"]
        FinMaker["📝 FINANCE_MAKER
(Creates Draft Vouchers, Reviews Manual TrxIDs)"]
        AcadOp["📚 ACADEMIC_OPERATOR
(Curriculum & Question Bank Moderation)"]
        Support["🎧 SUPPORT_AGENT
(Student Profile Views, 1-Click Device Resets)"]
        Instructor["👨‍🏫 INSTRUCTOR
(Course Authoring, Live Classes, Script Grading)"]
        Student["🎓 STUDENT
(Course Learning, Exams, Submissions, 2 Devices)"]
        Parent["👨‍👩‍👦 PARENT
(Read-Only Progress, Attendance & Scorecards via Phone OTP)"]
    end

    FinMaker -->|Creates Draft Voucher| FinChecker
    FinChecker -->|Posts to General Ledger| PostedGL[(Posted General Ledger)]
```

1. **মেকার-চেকার নীতি (Maker-Checker Policy):**  
   - `FINANCE_MAKER` কেবল ড্রাফট ভাউচার প্রস্তুত ও স্টেটমেন্ট CSV আপলোড করতে পারে; কোনো ভাউচার সরাসরি পোস্ট করার ক্ষমতা তার নেই।  
   - `FINANCE_CHECKER` ভাউচার অডিট করে চূড়ান্ত পোস্ট করেন, রিফান্ড ও টিচার পে-আউট অনুমোদন করেন।
2. **প্যারেন্ট অথেনটিকেশন ও প্রগ্রেস গেটওয়ে (Parent Portal via Email / Phone OTP):**  
   - অভিভাবক তার সুবিধামতো **ইমেইল অথবা মোবাইল নম্বরে** ওটিপি পেয়ে সরাসরি লগইন করতে পারেন (`/api/v1/auth/parent/login` এণ্ডপয়েন্ট `{identifier: "email or phone", otp: "..."}` গ্রহণ করে)।  
   - **গোপনীয়তা ও সম্মতির নিশ্চয়তা (Parent Consent Handshake):** কোনো ছাত্র ইচ্ছা করলেই যেকোনো নম্বর দিয়ে অভিভাবক লিংক করতে পারবে না। ছাত্র লিংক রিকোয়েস্ট পাঠালে সংশ্লিষ্ট অভিভাবকের ইমেইল/ফোনে ভেরিফিকেশন ওটিপি যাবে। অভিভাবক তা অনুমোদন করলে তবেই `parent_students` টেবিল সক্রিয় (`is_verified = TRUE`) হবে।  
   - **ডাটাবেস স্কিমা নীতি:** `PARENTS` টেবিলে `email` এবং `phone` ইউনিক থাকবে; আর `parent_students` টেবিলে যৌথ ইউনিক কনস্ট্রেইন্ট থাকবে: `UNIQUE (parent_id, student_id)`। ফলে একজন অভিভাবক একাধিক সন্তান মনিটর করতে পারবেন এবং একাধিক অভিভাবক (বাবা ও মা) একই সন্তানকে লিংক করতে পারবেন।  
   - অভিভাবক ড্যাশবোর্ডে সন্তানের লাইভ ক্লাস উপস্থিতির হার, প্রতিটি মডেল টেস্টের ওএমআর রেজাল্ট কার্ড, পেমেন্ট ইনভয়েস এবং কিস্তির বকেয়া অ্যালার্ট পর্যবেক্ষণ করতে পারেন (সম্পূর্ণ রিড-অনলি মোডে)।  
   - সন্তান পরীক্ষায় অংশ নিলে বা ফলাফল প্রকাশিত হলে এসএমএস-এর পাশাপাশি অভিভাবকের ইমেইলে সুন্দর ব্র্যান্ডেড HTML স্কোরকার্ড ও পিডিএফ ইনভয়েস স্বয়ংক্রিয়ভাবে প্রেরিত হয়।

3. **ফিন্যান্স ও অ্যাডমিন রোলে বাধ্যতামূলক TOTP MFA (Mandatory Multi-Factor Authentication):**  
   - `SUPER_ADMIN`, `FINANCE_CHECKER` এবং `FINANCE_MAKER` রোলের জন্য ইউজারনেম/পাসওয়ার্ডের পাশাপাশি বাধ্যতামূলক Google Authenticator / TOTP MFA কার্যকর থাকবে।
   - ভাউচার পোস্টিং, বাল্ক পে-আউট অনুমোদন বা রিফান্ড এক্সিকিউশনের মতো উচ্চ-ঝুঁকিপূর্ণ আর্থিক অপারেশনে বাধ্যতামূলক **Step-Up Authentication (Re-Prompt OTP/TOTP)** প্রযোজ্য হবে।
4. **সাপোর্ট এজেন্টের ১-ক্লিক ডিভাইস রিসেট অডিট ও ওটিপি গার্ড (Support Agent Reset Abuse Guard):**  
   - সোশ্যাল ইঞ্জিনিয়ারিং বা অননুমোদিত অ্যাক্সেস রোধে `SUPPORT_AGENT` যখন কোনো শিক্ষার্থীর ডিভাইস স্লট রিসেট করতে যাবে, সিস্টেম শিক্ষার্থীর নিবন্ধিত মোবাইল নম্বরে একটি ৬-ডিজিটের কনফার্মেশন ওটিপি পাঠাবে। ওটিপি ভেরিফিকেশন ছাড়া সাপোর্ট রিসেট কার্যকর হবে না।
   - প্রতিটি রিসেট অ্যাকশন অপরিবর্তনীয় `support_device_reset_audits` টেবিলে এজেন্টের আইডি, আইপি অ্যাড্রেস, সেশন ও উপযুক্ত কারণ সহ আজীবনের জন্য সংরক্ষিত থাকবে।
5. **সাপ্তাহিক অভিভাবক ডাইজেস্ট (Automated Weekly Parent Digest):**  
   - পুরো পোর্টাল প্রতিদিন চেক করার সময় না থাকা ব্যস্ত অভিভাবকদের জন্য প্রতি শুক্রবার বিকেলে একটি সমন্বিত SMS ও ইমেইল ডাইজেস্ট স্বয়ংক্রিয়ভাবে প্রেরিত হবে।
   - ডাইজেস্টে সন্তানের বিগত সপ্তাহের লাইভ ক্লাস উপস্থিতির শতকরা হার, মডেল টেস্টের প্রাপ্ত নম্বর ও মেরিট পজিশন এবং আসন্ন কিস্তির বকেয়া থাকলে তার পেমেন্ট রিমাইন্ডার অন্তর্ভুক্ত থাকবে।

### ৫.৩ "অভিভাবককে দিয়ে পরিশোধ করান" ইঞ্জিন (Ask Parent to Pay Architecture):
বাংলাদেশের এডুকেশন কমার্সের একটি প্রধান বাস্তবতা হলো—শিক্ষার্থীরা নিজেরা কোর্স নির্বাচন করে কিন্তু তাদের নিজস্ব বিকাশ বা ব্যাংক কার্ড থাকে না, অর্থ পরিশোধ করেন তাদের পিতা-মাতা।
```mermaid
sequenceDiagram
    autonumber
    actor Student
    actor Parent
    participant Web as Next.js Web App
    participant API as Django Ninja Backend
    participant SMS as SMS / WhatsApp Gateway
    participant PGW as bKash / Nagad PGW

    Student->>Web: কোর্স পছন্দ করে চেকআউটে "Ask Parent to Pay" সিলেক্ট করল
    Student->>Web: অভিভাবকের ফোন নম্বর ও নাম প্রদান করল
    Web->>API: POST /api/v1/orders/checkout/ask-parent {course_id, parent_phone}
    API->>API: অর্ডার তৈরি (status: ORDER_PENDING, payment: PAYMENT_UNPAID)
    API->>API: ২৪ ঘণ্টার ভ্যালিডিটি সহ সাইনড টোকেন তৈরি: /pay/req/{uuid}
    API->>SMS: অভিভাবকের ফোনে SMS ও WhatsApp নোটিফিকেশন প্রেরণ
    SMS-->>Parent: "আপনার সন্তান [কোর্সের নাম]-এ ভর্তির জন্য পেমেন্ট রিকোয়েস্ট পাঠিয়েছে। ফি: ৳[মূল্য]। পরিশোধের লিংক: porasuna.com/pay/req/xxx (মেয়াদ ২৪ ঘণ্টা)"
    Parent->>Web: লিংকে ক্লিক করে নিরাপদ চেকআউট পেজ ওপেন করল
    Parent->>PGW: বিকাশ / নগদ / কার্ড দিয়ে পেমেন্ট সম্পন্ন করল
    PGW-->>API: সার্ভার-টু-সার্ভার পেমেন্ট ভেরিফিকেশন কলব্যাক
    API->>API: অর্ডার PAYMENT_PAID এবং শিক্ষার্থীর অ্যাকাউন্টে কোর্স তাৎক্ষণিক সক্রিয়
    API->>SMS: শিক্ষার্থী ও অভিভাবক উভয়কে অভিনন্দন ও ইনভয়েস SMS প্রেরণ
```
- **২৪ ঘণ্টার সুরক্ষিত পেমেন্ট উইন্ডো:** সাধারণ শিক্ষার্থীর ১৫ মিনিটের টাইমআউটের বিপরীতে অভিভাবকের পেমেন্ট রিকোয়েস্ট অর্ডার ২৪ ঘণ্টার জন্য সংরক্ষিত থাকে। অভিভাবক ২৪ ঘণ্টার মধ্যে যেকোনো সুবিধাজনক সময়ে অর্থ পরিশোধ করতে পারেন।
---

## ৬. সুরক্ষিত পরিচ্ছন্ন রিডিং ক্যানভাস (Clean DRM Viewer - No Watermark)

`is_downloadable = False` (সুইচ OFF) থাকা অবস্থায় শিক্ষার্থীর পড়ার অভিজ্ঞতা হবে সম্পূর্ণ পরিচ্ছন্ন ও ডিস্টার্বেন্স-মুক্ত:

```
[Clean Protected Canvas Reader - Downloadable: OFF]
  │
  ├── ✨ জিরো ওয়াটারমার্ক (স্ক্রিনে কোনো নাম বা মোবাইল নম্বরের অস্বস্তিকর জলছাপ থাকবে না)
  ├── 🖥️ ফুলস্ক্রিন বাটন (এক ক্লিকেই মনিটর বা ফোনের সম্পূর্ণ স্ক্রিন জুড়ে বড় আকারে পড়ার সুবিধা)
  ├── 🔗 ক্লিকযোগ্য লিংক (সূচিপত্র ও ডকুমেন্টের ভেতরের সকল জাম্প লিংক সম্পূর্ণ কার্যকর)
  ├── 🚫 জিরো কপি (user-select: none, টেক্সট সিলেকশন ও রাইট-ক্লিক সম্পূর্ণ বন্ধ)
  ├── 🚫 জিরো প্রিন্ট (Ctrl+P, Ctrl+S ব্লক এবং @media print সম্পূর্ণ ডিসপ্লে বন্ধ)
  └── ⚡ র‍্যাম ওয়াইপ গার্ড (window.print কল হলে সাথে সাথে DOM মেমোরি ফ্ল্যাশ হয়ে যাবে)
```

- **গুগল ড্রাইভ পপ-আউট বাইপাস:** গুগল ড্রাইভ লিঙ্ক হলেও আমাদের ব্যাকএন্ড ফাইল স্ট্রিমকে সিকিউরড ক্যানভাসে রেন্ডার করবে, ফলে ড্রাইভের আসল ইউআরএল বা পপ-আউট/ডাউনলোড বাটন শিক্ষার্থীর সামনে আসবে না।
- **রেটিনা শার্প টেক্সট:** MathJax 3 সমীকরণ এবং বাংলা ফন্ট (`Hind Siliguri`) রেটিনা ডিসপ্লেতে নিখুঁত ও স্পষ্ট দেখাবে।

---

## ৭. স্মার্ট ২-ডিভাইস লক আর্কিটেকচার (2-Device Lock Specification)

PORASUNA প্ল্যাটফর্মে শিক্ষার্থী, শিক্ষক, অ্যাডমিন এবং অভিভাবক—প্রত্যেকের জন্য **ইউনিভার্সাল ডুয়াল-আইডেন্টিফায়ার অথেনটিকেশন (Email OR Mobile Phone)** কার্যকর থাকবে। ব্যবহারকারী চাইলে তার ইমেইল অথবা মোবাইল নম্বর যেকোনোটি ব্যবহার করে পাসওয়ার্ড বা ওটিপির মাধ্যমে লগইন করতে পারবেন।

শিক্ষার্থীরা পড়ার সুবিধার জন্য একই সাথে মোবাইল এবং ল্যাপটপ ব্যবহার করে। তাই ১-ডিভাইসের বদলে **২-ডিভাইস লক** হলো সেরা ব্যবহারকারী অভিজ্ঞতা।

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant Client as Web / Mobile App
    participant API as Django Ninja Backend
    participant Redis as Redis Session Cache
    participant DB as PostgreSQL DB

    Student->>Client: লগইন তথ্য প্রদান
    Client->>API: POST /api/v1/auth/login {creds, device_fingerprint, device_name}
    API->>Redis: SET lock:login:{user_id} {lock_token} NX PX 5000 (Atomic Lock with UUID)
    API->>DB: ইউজার ক্রেডেনশিয়াল ও সক্রিয় ডিভাইস স্লট চেক
    API->>DB: SELECT COUNT(*) FROM user_devices WHERE user_id = :id AND is_active = TRUE

    alt সক্রিয় ডিভাইস সংখ্যা < ২ (স্লট খালি রয়েছে)
        API->>DB: নতুন ডিভাইসটি ২য় স্লটে সেভ করো
        API->>Redis: SADD active_devices:{user_id} session_id
        API->>Client: 200 OK + সেশন টোকেন ইস্যু
    else ডিভাইস ইতোমধ্যে ঠিক ২টিতে রয়েছে কিন্তু বর্তমান ডিভাইসটি পূর্বেই রেজিস্টার্ড
        API->>DB: বর্তমান ডিভাইসের last_active_at আপডেট করো
        API->>Client: 200 OK + সেশন টোকেন ইস্যু
    else ৩য় কোনো নতুন ডিভাইস থেকে লগইনের চেষ্টা
        API->>Client: 409 Conflict {error: "DEVICE_LIMIT_REACHED", active_devices: [...], pending_login_token: "jwt_signed_5m"}
        Client->>Student: ডায়ালগ দেখাও: "২টি ডিভাইস লিমিট পূর্ণ। কোন ডিভাইসটি সরাতে চান?"
        Student->>Client: পুরাতন একটি ডিভাইস নির্বাচন করে "লগআউট" চাপল
        Client->>API: POST /api/v1/auth/device/replace (Auth: Bearer <pending_login_token>) {old_device_id, new_device_info}
        API->>API: Verify pending_login_token (User ID match & 5-minute expiry)
        API->>DB: চেক করো চলতি মাসে সোয়াপ সংখ্যা <= ২ কি না
        API->>Redis: পূর্বের ডিভাইসের টোকেন রিভোক করো
        API->>DB: পূর্বেরটি Inactive করে নতুনটি সক্রিয় করো
        API->>Client: 200 OK (সফলভাবে নতুন ডিভাইসে যুক্ত)
    end
    API->>Redis: EVAL lua_unlock(lock:login:{user_id}, lock_token) (Safe Redlock Release)
```

### ৭.১ সিকিউরিটি গার্ড ও লকিং রুলস (2-Device Lock & Redlock Safety Rules):
1. **Redlock Token ভ্যালু ও নিরাপদ Lua স্ক্রিপ্ট:**  
   লগইনের সময় `SET lock:login:{user_id} {lock_token} NX PX 5000` ব্যবহৃত হবে যেখানে `lock_token` হলো একটি ইউনিক ক্রিপ্টোগ্রাফিক UUID4 স্ট্রিং। আনলক করার সময় নিরাপদ রিলিজের জন্য Lua Script ব্যবহার করা বাধ্যতামূলক:
   ```lua
   if redis.call("get", KEYS[1]) == ARGV[1] then
       return redis.call("del", KEYS[1])
   else
       return 0
   end
   ```
   এর ফলে কোনো দীর্ঘমেয়াদী রিকোয়েস্টে TTL (5000ms) শেষ হয়ে গেলেও অন্য রিকোয়েস্টের লক দুর্ঘটনাবশত ডিলিট হয়ে রেস-কন্ডিশন তৈরি হওয়া সম্পূর্ণ অসম্ভব।
2. **অপ্রমাণিত সোয়াপ প্রতিরোধে `pending_login_token` (Short-Lived 5-Min Signed JWT):**  
   ডিভাইস লিমিট পৌঁছালে (409 Conflict) কোনো ক্রেডেনশিয়াল ছাড়া আনঅথেনটিকেটেড রিকোয়েস্টে ডিভাইস রিমুভ কল করা যাবে না। লগইনের ক্রেডেনশিয়াল সঠিক প্রমাণিত হওয়ার পরেই ব্যাকএন্ড ৫ মিনিট মেয়াদের ক্রিপ্টোগ্রাফিকালি সাইনড `pending_login_token` ইস্যু করবে। `/api/v1/auth/device/replace` এণ্ডপয়েন্ট কেবল তখনই ডিভাইস সোয়াপ কার্যকর করবে যখন রিকোয়েস্ট হেডারে এই ভ্যালিড সাইনড টোকেন থাকবে এবং টোকেনের `user_id` রিকোয়েস্টের সাথে ম্যাচ করবে।
3. **সোয়াপ রেট লিমিটিং কোটা (Monthly Swap Quota):**  
   প্রতি ক্যালেন্ডার মাসে একজন শিক্ষার্থী সর্বোচ্চ ২টি ডিভাইস সোয়াপ করতে পারবে (`user_device_swaps` টেবিলে টাইমস্ট্যাম্প সংরক্ষিত)। কোটা শেষ হয়ে গেলে সেলফ-সোয়াপ ডায়ালগ ব্লক হয়ে যাবে এবং শিক্ষার্থীকে অ্যাডমিন সাপোর্টের সাথে যোগাযোগ করতে হবে।
4. **অ্যাডমিন ১-ক্লিক রিসেট (`/api/v1/admin/users/{id}/reset-device`):**  
   প্রয়োজনে অ্যাডমিন এক ক্লিকে সংশ্লিষ্ট শিক্ষার্থীর সকল ডিভাইস স্লট রিসেট করে অ্যাকাউন্ট উন্মুক্ত করতে পারবেন।

---


### ৭.২ রেট লিমিটিং, অ্যান্টি-DoS লগইন গার্ড ও ওটিপি প্রটেকশন:
1. **অ্যান্টি-DoS লগইন পলিসি (Zero Student Account Lockout):**  
   পরীক্ষার পূর্বে কোনো শিক্ষার্থীকে ক্ষতিকরভাবে লকআউট করা প্রতিরোধ করতে **ছাত্রের ইউজার অ্যাকাউন্ট কখনো গ্লোবালি লক করা যাবে না**। এর বদলে:
   - লগইন ফেইলর হলে ক্লায়েন্ট রেসপন্সে প্রগ্রেসিভ ডিলে (১s, ২s, ৪s, ৮s) কার্যকর হবে।
   - ৩ বার ভুল পাসওয়ার্ড দিলে Cloudflare Turnstile CAPTCHA বাধ্যতামূলক হবে।
   - একটানা ৫ বার ভুল পাসওয়ার্ড দিলে শুধুমাত্র উক্ত **আক্রমণকারী IP / ব্রাউজার সেশন** ১৫ মিনিটের জন্য ব্লক হবে। শিক্ষার্থী তার নিবন্ধিত যেকোনো ডিভাইস থেকে নিরাপদে লগইন করতে পারবে।
2. **ইমেইল ও এসএমএস ওটিপি অ্যাডাপ্টিভ রেট লিমিটিং (Coaching Center & Shared Wi-Fi Friendly):**  
   কোচিং সেন্টার, হোস্টেল বা কলেজ ক্যাম্পাসে একটি মাত্র পাবলিক আইপি থেকে শত শত শিক্ষার্থী একসাথে কানেক্ট করে। প্রচলিত অনমনীয় "প্রতি আইপিতে ৫ ওটিপি" নীতি কার্যকর করলে বৈধ শিক্ষার্থীরা পরীক্ষা থেকে বঞ্চিত হয়। তাই ৩-টিয়ার অ্যাডাপ্টিভ রেট লিমিটিং মডেল কার্যকর করা হয়েছে:
   - **টিয়ার ১ (ইউজার/আইডেন্টিফায়ার লিমিট):** প্রতি ফোন নম্বর অথবা ইমেইলে ন্যূনতম ৬০ সেকেন্ডের কুলডাউন এবং ২৪ ঘণ্টায় সর্বোচ্চ ৫টি ওটিপি রিকোয়েস্ট (এসএমএস টোল ফ্রড ও বোম্বিং রোধে)। সর্বোচ্চ ৩ বার ভুল কোড দিলে ওটিপি স্বয়ংক্রিয় বাতিল হয়।
   - **টিয়ার ২ (ডিভাইস ফিঙ্গারপ্রিন্ট লিমিট):** প্রতি ব্রাউজার বা মোবাইল হার্ডওয়্যার ফিঙ্গারপ্রিন্টে ২৪ ঘণ্টায় সর্বোচ্চ ১০টি ওটিপি ইস্যু করা যায়।
   - **টিয়ার ৩ (শেয়ার্ড আইপি ভেলোসিটি বাকেট - Leaky Bucket):** পাবলিক আইপির জন্য কঠোর গ্লোবাল ব্লকের বদলে **Leaky Bucket Velocity Limiter (প্রতি আইপিতে ঘণ্টায় সর্বোচ্চ ৬০টি ওটিপি)** নির্ধারণ করা হয়েছে। যদি কোনো কোচিং সেন্টারের পাবলিক আইপি থেকে পিক টাইমে তীব্র বাস্ট আসে, তবে শিক্ষার্থীদের রিকোয়েস্ট ড্রপ না করে স্বয়ংক্রিয়ভাবে **Cloudflare Turnstile CAPTCHA** চ্যালেঞ্জ দেওয়া হবে। এর ফলে বৈধ শিক্ষার্থীরা ক্যাপচা সমাধান করে নিরবচ্ছিন্নভাবে লগইন ও ওটিপি গ্রহণ করতে পারে ("Zero Student Lockout" শতভাগ বাস্তবায়িত)।
   - রেজিস্ট্রেশন, পাসওয়ার্ড রিসেট এবং চেকআউটের পূর্বে Cloudflare Turnstile CAPTCHA ভ্যালিডেশন বাধ্যতামূলক।
3. **কনকারেন্সি ও ডেটাবেস রো-লেভেল লকিং গার্ড:**  
   রেডিসে একক-নোড অ্যাটমিক ডিস্ট্রিবিউটেড লক (`SET lock:login:{uid} {token} NX PX 5000` + Lua unlock) দ্রুতগতির ফ্রন্ট গার্ড হিসেবে কাজ করে। তবে চরম কনকারেন্সিতে আসল গ্যারান্টি দেয় PostgreSQL-এর ট্রানজেকশনাল রো-লেভেল লক (`SELECT ... FOR UPDATE`) এবং ইউনিক ডাটাবেস কনস্ট্রেইন্ট।

---

## ৮. হাই-কনকারেন্সি এক্সাম ইঞ্জিন ও সাব-সেকেন্ড লিডারবোর্ড আর্কিটেকচার (High-Concurrency Exam Engine & Sub-Second Leaderboards)

PORASUNA-র পরীক্ষা ইঞ্জিনটি মেডিকেল ও বিশ্ববিদ্যালয় ভর্তি পরীক্ষার মতো চরম প্রতিযোগিতামূলক মডেল টেস্টের জন্য ডিজাইন করা হয়েছে, যেখানে একই মুহূর্তে **১০,০০০ শিক্ষার্থী** কোনো ধরনের সার্ভার ল্যাগ বা ক্র্যাশ ছাড়া পরীক্ষায় অংশ নিতে পারে।

```mermaid
flowchart TD
    subgraph Live_Exam_Session ["১. লাইভ এক্সাম সেশন ও সার্ভার ক্লক সিঙ্ক"]
        StudentDevice["শিক্ষার্থীর ব্রাউজার / মোবাইল"] -->|GET /api/v1/exams/:id/time| ServerClock["সার্ভার-অথরিটেটিভ ক্লক (attempt_end_time = start + duration)"]
        ServerClock --> LocalTimer["মোনোটনিক কাউন্টডাউন টাইমার (performance.now() + Periodic Resync)"]
        StudentDevice -->|IndexedDB বাফার + HSET| RedisExamState["redis-exam-state:6380 (noeviction + AOF)\n{qid: option_id} (Sub-5ms Latency)"]
        RedisExamState -.->|Server Sequence ACK (ack_seq_no)| StudentDevice
    end

    subgraph Durability ["২. রেডিস ডিউরেবিলিটি ও ক্লায়েন্ট IndexedDB ব্যাকআপ"]
        RedisExamState --> RedisAOF["Redis AOF Persistence (appendonly yes + appendfsync everysec)\nক্র্যাশেও সর্বোচ্চ ১ সেকেন্ডের ডেটা সংরক্ষিত"]
        StudentDevice -.->|ফাইনাল সাবমিটে সম্পূর্ণ IndexedDB ব্যাকআপ| FinalSubmit["ক্লায়েন্ট ফুল-পেলোড ব্যাকআপ (Zero Answer Loss)"]
    end

    subgraph Auto_Submission ["৩. প্রায়োরিটি কিউ ও থান্ডারিং হার্ড সাবমিশন"]
        LocalTimer -->|টাইমার সমাপ্তি / ম্যানুয়াল সাবমিট| BurstSubmit["১০,০০০ শিক্ষার্থীর একযোগে সাবমিশন রিকোয়েস্ট"]
        FinalSubmit --> BurstSubmit
        BurstSubmit --> FastAck["Django Ninja: 202 Accepted (Only after Stream/Queue Persist)"]
        FastAck --> BulkQueue["ARQ Queue 2: bulk_evaluation (আইসোলেটেড কিউ - OTP/পেমেন্ট আটকাবে না)"]
        BulkQueue --> Workers["ARQ Background Evaluator Workers (Worker Pool)"]
    end

    subgraph Ranking_Analytics ["৪. সাব-সেকেন্ড লিডারবোর্ড ও অ্যানালিটিক্স"]
        Workers --> ScoreEngine["নেগেটিভ মার্কিং + ফেয়ার টাই-ব্রেকিং ইঞ্জিন\nScore = Marks + (1 - TimeTaken/TotalTime) * 0.0001"]
        ScoreEngine --> ZSetLeaderboard["redis-exam-state (ZADD exam:{id}:leaderboard)\n১০,০০০ জনের র‍্যাঙ্কিং তৈরি হয় < ১ সেকেন্ডে!"]
        ScoreEngine --> BatchDB["PostgreSQL 16: বাচ ইনসার্ট (ExamSubmissions & OMR Cards)"]
        ZSetLeaderboard --> InstantRank["ZREVRANGE exam:{id}:leaderboard 0 99 WITHSCORES\nইনস্ট্যান্ট টপ-১০০ মেরিট লিস্ট (< ১ মিলিসেকেন্ড)"]
    end
```

### ৮.১ এক্সাম ইঞ্জিনের মূল টেকনিক্যাল মেকানিজম:
1. **সার্ভার-অথরিটেটিভ ক্লক ও ডুয়াল এক্সাম টাইমিং উইন্ডো (Fixed Global Window vs Flexible Window):**  
   - **প্রতিযোগিতামূলক লাইভ মডেল টেস্ট (Live Competitive Exams - প্রশ্ন ফাঁস রোধ):**  
     সকল পরীক্ষার্থীর জন্য ব্যাকএন্ডে কঠোর **Fixed Global Window (`global_start_time` ও `global_end_time`)** নির্ধারিত থাকে (যেমন: সকাল ১০:০০ থেকে ১০:৪৫)। শিক্ষার্থী ১০:১৫-তে দেরিতে লগইন করলেও তার পরীক্ষা ১০:৪৫-এই শেষ হবে (সে কেবল ৩০ মিনিট সময় পাবে)। ১০:৪৫-এ সার্ভার স্বয়ংক্রিয়ভাবে সমস্ত সক্রিয় খাতা একযোগে সাবমিট ও ক্লোজ করে দেবে। ফলে আগে পরীক্ষা শেষ করে বাইরে প্রশ্ন ফাঁস করার কোনো সুযোগ থাকে না।
   - **প্র্যাকটিস ও সেলফ-পেসড কুইজ (Practice Quizzes):**  
     শিক্ষার্থীর শুরুর সময় থেকে নিজস্ব ডিউরেশন কার্যকর হয়: `attempt_end_time = start_time + exam_duration_seconds`।
   - ফ্রন্টএন্ড UI কাউন্টডাউন ব্রাউজারের সিস্টেম ঘড়ির বদলে ব্রাউজারের হাই-রেজোলিউশন **মোনোটনিক টাইমার (`performance.now()`)** ব্যবহার করে এবং প্রতি ৬০ সেকেন্ডে ব্যাকএন্ডের `/api/v1/exams/{id}/time` এন্ডপয়েন্ট থেকে রি-সিঙ্ক্রোনাইজ করে।
2. **ডুয়াল রেডিস ইনস্ট্যান্স ও কিউ আইসোলেশন (Zero Task Loss Architecture):**  
   - **`redis-cache` (Port 6379, 1GB RAM, `volatile-lru`):** সাধারণ ক্যাটালগ ক্যাশ, সেশন মেটাডাটা এবং রেট-লিমিট বাকেটের জন্য। ক্যাটালগ ও রেসপন্স ক্যাশের মতো কিগুলোতে স্পষ্ট TTL নির্ধারণ করা থাকে; ফলে মেমোরি চাপে পড়লে শুধুমাত্র মেয়াদযুক্ত কিগুলো LRU ভিত্তিতে ইভিক্ট হয়। সেশন টোকেনের অথরিটেটিভ রেকর্ড ডাটাবেসে থাকায় রেডিস রিস্টার্টেও সেশন নিরাপত্তা বিঘ্নিত হয় না।
   - **`redis-exam-state` (Port 6380, 2GB RAM, `noeviction` + `appendonly yes` + `appendfsync everysec`):** লাইভ পরীক্ষার উত্তরপত্র, রেডলক, রিয়েল-টাইম লিডারবোর্ড এবং **ARQ `high_priority` কিউ (OTP, পেমেন্ট ও ইনভয়েস)**-এর জন্য ডেডিকেটেড। AOF পারসিস্টেন্স থাকায় সার্ভার রিস্টার্টেও কোনো আর্থিক জব বা পরীক্ষার উত্তর হারায় না।
3. **৩-স্তরীয় এক্সাম স্থায়িত্ব ও ডিউরেবিলিটি মডেল (3-Tier Exam Durability Architecture):**  
   - **Tier 1 (Client-Side IndexedDB Buffer):** প্রতিটি ক্লিকে উত্তর ব্রাউজারের লোকাল `IndexedDB`-তে একটি ইউনিক সিকোয়েন্স আইডি (`seq_no`) সহ সেভ হয়। ব্যাকএন্ড থেকে `ack_seq_no` পেলে উত্তর "Synced" মার্ক হয়; নেটওয়ার্ক ড্রপ হলে ক্লায়েন্টে নিরাপদ থাকে।  
   - **Tier 2 (In-Memory Persistent Journal):** ব্যাকএন্ড `redis-exam-state` কিউ বা স্ট্রিমে পেলোডটি নিরাপদে জমা হওয়ার পরেই কেবল ক্লায়েন্টকে **`HTTP 202 Accepted`** প্রদান করা হয়। চূড়ান্ত সাবমিটের সময় ক্লায়েন্ট তার সম্পূর্ণ IndexedDB উত্তর-ম্যাপ পাঠায়, যা Redis AOF-এর ১-সেকেন্ড বাফার ঝুঁকি সম্পূর্ণ নির্মূল করে।  
   - **Tier 3 (PostgreSQL Persistence & ARQ Worker Idempotency):** সাবমিশন প্রাপ্তির পর ARQ `bulk_evaluation` ওয়ার্কার ব্যাকগ্রাউন্ডে মূল্যায়ন পরিচালনা করে। মূল্যায়নের সময় ওয়ার্কার ডাটাবেসে `SELECT ... FOR UPDATE` কুয়েরি দিয়ে `exam_attempts` রো লক করে (`status != 'EVALUATED'`)।
4. **অন-ডিমান্ড ওএমআর পিডিএফ জেনারেশন (Lazy/On-Demand OMR to Prevent CPU Starvation):**  
   - ১০,০০০ শিক্ষার্থীর খাতা মূল্যায়নের সময় WeasyPrint দিয়ে একযোগে ১০,০০০ PDF তৈরি করা সম্পূর্ণ নিষিদ্ধ (এটি CPU-bound কাজ এবং সার্ভার ইভেন্ট লুপ ফ্রিজ করে দেয়)।
   - ARQ ওয়ার্কার খাতা মূল্যায়ন শেষে শুধুমাত্র কাঁচা স্কোর, নেগেটিভ মার্কস ও লিডারবোর্ড রেকর্ড ডাটাবেস ও রেডিসে সেভ করে (যা সাব-সেকেন্ডে সম্পন্ন হয়)।
   - ওএমআর PDF ফাইল কেবল তখনই জেনারেট হয় যখন শিক্ষার্থী বা অভিভাবক ড্যাশবোর্ড থেকে "Download OMR Card" বাটনে ক্লিক করে (`/api/v1/exams/{id}/omr-pdf`)। জেনারেট হওয়া ফাইল Cloudflare R2-তে ক্যাশ হয়ে যায়, ফলে একই ফাইলের জন্য পুনরায় CPU খরচ হয় না।
5. **উত্তরমালা রিভিশন ও স্বয়ংক্রিয় রি-স্কোরিং ইঞ্জিন (Answer Key Revision & Re-scoring Flow):**  
   - ভর্তি ও একাডেমিক পরীক্ষায় প্রশ্ন বা অফিশিয়াল উত্তরমালা সংশোধন একটি অনিবার্য বাস্তবতা।
   - সিস্টেমে `exam_answer_key_revisions` অডিট টেবিল থাকবে। একাডেমিক অপারেটর কোনো প্রশ্নের সঠিক উত্তর বা বিকল্প সংশোধন করলে সিস্টেমে নতুন `revision_id` তৈরি হবে।
   - অপারেটরের ১-ক্লিকে ব্যাকগ্রাউন্ডে `re_evaluate_exam(exam_id, revision_id)` টাস্ক রান হবে। এটি পূর্বের মূল্যায়ন আনলক করে সংশোধিত কী অনুযায়ী সমস্ত পরীক্ষার্থীর খাতা পুনরায় গ্রেড করবে, ওএমআর মার্কস আপডেট করবে এবং Redis Sorted Sets লিডারবোর্ড স্বয়ংক্রিয়ভাবে পুনর্গঠন করবে।
6. **MCQ ও লিখিত (CQ) সমন্বিত মেধা তালিকা (Composite Merit Ranking):**  
   - পরীক্ষার মোট নম্বর = MCQ স্বয়ংক্রিয় স্কোর + CQ শিক্ষক-মূল্যায়িত স্কোর (গুগল ড্রাইভ স্ক্রিপ্ট গ্রেডিং থেকে প্রাপ্ত)।
   - পরীক্ষা শেষ হওয়ামাত্র লিডারবোর্ডে "MCQ Provisional Rank" প্রদর্শিত হবে এবং শিক্ষকের লিখিত খাতা মূল্যায়ন সম্পন্ন হওয়ামাত্র চূড়ান্ত "Composite Final Merit List" স্বয়ংক্রিয়ভাবে সমন্বিত হবে।
7. **নেগেটিভ মার্কিং ও ফেয়ার টাই-ব্রেকিং ইঞ্জিন:**  
   - মূল নম্বর সূত্র:  
     $$	ext{Marks} = (N_{correct} 	imes M_{pos}) - (N_{incorrect} 	imes M_{neg})$$  
     যেখানে $M_{pos} = 1.0$, $M_{neg} \in \{0.00, 0.25, 0.50, 1.00\}$ (কনফিগারেবল)।
   - **রেডিস সর্টেড সেটে গাণিতিক টাই-ব্রেকিং:**  
     সমান নম্বর পেলে যেন ইউজার আইডির বর্ণানুক্রমে র‍্যাংক না হয়ে যে আগে সাবমিট করেছে সে উপরে থাকে, তাই রেডিস স্কোরে সাবমিশন টাইম এনকোড করা হয়:  
     $$	ext{Leaderboard Score} = 	ext{Marks} + \left(1 - rac{	ext{TimeTakenSeconds}}{	ext{TotalExamSeconds}}ight) 	imes 0.0001$$
8. **আইসোলেটেড প্রায়োরিটি কিউ (Worker Queue Segregation):**  
   - **Queue 1 (`high_priority`):** ওটিপি এসএমএস/ইমেইল, পেমেন্ট কলব্যাক এবং ইনভয়েস জেনারেশন।
   - **Queue 2 (`bulk_evaluation`):** পরীক্ষার খাতা মূল্যায়ন এবং মেটা CAPI ইভেন্ট।
   - এর ফলে ১০,০০০ পরীক্ষার খাতা প্রসেস হওয়ার সময়ও সাধারণ ব্যবহারকারীর ওটিপি বা পেমেন্ট ১ সেকেন্ডের জন্যও আটকে থাকবে না।

---

## ৯. সেন্ট্রাল এনটাইটেলমেন্ট ও এক্সেস পলিসি ইঞ্জিন (Central Entitlement Engine: can_access)

প্ল্যাটফর্মের প্রতিটি লেকচার ভিডিও, লাইভ ক্লাস, স্টাডি শিট, এবং পরীক্ষার এক্সেস আলাদা আলাদা জায়গায় হার্ডকোড না করে একটি একক সেন্ট্রাল গেটকিপার সার্ভিসের মাধ্যমে পরিচালিত হয়।

```mermaid
flowchart TD
    ClientReq[Student Requests Course Content / Video / Sheet / Exam] --> Gatekeeper["Central Entitlement Gatekeeper
can_access(user, resource_type, resource_id)"]
    
    Gatekeeper --> CacheCheck{Redis Cache Hit?
ent:uid:v{uver}:type:id:v{rver}}
    CacheCheck -->|Cache HIT (TTL min 60s, expiry)| ReturnDecision[Return EntitlementDecision
allowed, delivery_mode]
    CacheCheck -->|Cache MISS| PolicyChain[Execute Policy Evaluation Chain]
    
    subgraph Evaluation_Chain ["Policy Evaluation Hierarchy"]
        Rule1["১. ক্রয় ও এনরোলমেন্ট চেক:
Is payment_status == PAYMENT_PAID or is_free == True?
(Or PARTIALLY_PAID with Milestone Check)"]
        Rule2["২. ব্যাচ ভ্যালিডিটি চেক:
Is access_valid_until >= now()?"]
        Rule3["৩. কন্টেন্ট ডেলিভারি মোড নির্ধারণ:
Is is_downloadable == True/False?
(Returns NATIVE_DOWNLOAD vs CLEAN_DRM)"]
    end
    
    PolicyChain --> Rule1
    Rule1 -->|Pass| Rule2
    Rule2 -->|Pass| Rule3
    Rule3 --> SetCache["Store in Redis (TTL = min 60s, time_until_expiry)"]
    SetCache --> ReturnDecision
    
    Rule1 -->|Fail: Not Enrolled| Deny403["403 Forbidden: COURSE_NOT_ENROLLED"]
    Rule1 -->|Fail: Installment Due| DenyMilestone["403 Forbidden: INSTALLMENT_MILESTONE_LOCKED"]
    Rule2 -->|Fail: Expired| DenyExpiry["403 Forbidden: BATCH_ACCESS_EXPIRED (Prompt Extension)"]

    ReturnDecision --> EdgeGuard["API Gateway / Middleware Device Slot Guard
(Evaluates Active Session vs 2-Device Slot per request)"]
```

### ৯.১ এনটাইটেলমেন্ট সার্ভিসের মূল বৈশিষ্ট্যসমূহ:
1. **ডিভাইস-বাইপাস মুক্ত আর্কিটেকচার:**  
   ডিভাইস স্লট ভ্যালিডেশন সেশনের ওপর নির্ভরশীল হওয়ায় এটি এনটাইটেলমেন্ট অবজেক্টের ভেতর ক্যাশ হয় না। গেটওয়ে মিডলওয়্যারে প্রতি রিকোয়েস্টে সরাসরি ডিভাইস স্লট যাচাই হয়। ফলে নিবন্ধিত ডিভাইস থেকে ক্যাশ হওয়া "allow" কোনো অনিবন্ধিত ৩য় ডিভাইসে ব্যবহার করা অসম্ভব।
2. **ভার্সন-ভিত্তিক O(1) ক্যাশ ইনভ্যালিডেশন (Versioned Keys):**  
   - ক্যাশ কী স্ট্রাকচার: `ent:{uid}:v{user_ver}:{type}:{id}:v{res_ver}`।  
   - TTL ডায়নামিক: `min(60, seconds_until_batch_expiry)`।  
   - রিফান্ড বাতিল, কিস্তি লক বা ডিভাইস রিসেট হলে কেবল `user_ver` ইনক্রিমেন্ট করলেই পূর্বের সব ক্যাশ ১ মিলিসেকেন্ডে অকার্যকর হয়ে যায়। শিক্ষক `is_downloadable` পরিবর্তন করলে `res_ver` ইনক্রিমেন্ট হয়। কোনো ব্যয়বহুল কী স্ক্যান করতে হয় না।
3. **কিস্তি মাইলস্টোন এক্সেস কন্ট্রোল:**  
   `PARTIALLY_PAID` অর্ডারের ক্ষেত্রে শিক্ষার্থী যে কয়টি কিস্তি পরিশোধ করেছে, কেবল সেই কিস্তির আওতাধীন অধ্যায়গুলোতে `allowed = True` রিটার্ন করবে। পরবর্তী অধ্যায়ে রিকোয়েস্ট আসলে `INSTALLMENT_MILESTONE_LOCKED` প্রম্পট প্রদর্শিত হবে।
4. **মিক্সড কার্ট ও আইটেম-লেভেল গ্র্যানুলারিটি (Item-Level Entitlement):**  
   এনটাইটেলমেন্ট সম্পূর্ণ অর্ডার লেভেলে নয়, বরং নির্দিষ্ট `order_item` এবং প্রোডাক্ট টাইপ অনুযায়ী পৃথকভাবে নির্ধারিত হয়। ফলে একই অর্ডারে কেনা ফিজিক্যাল বই কুরিয়ারে রিটার্ন হলে (`RETURNED_UNDELIVERED`) শুধুমাত্র বইয়ের শিপমেন্ট স্ট্যাটাস পরিবর্তিত হবে; একই অর্ডারের ডিজিটাল কোর্সের এক্সেস সম্পূর্ণ অক্ষুণ্ণ ও বৈধ থাকবে।
5. **ক্যানোনিক্যাল স্ট্যাটাস এনাম (Canonical FSM Enums):**  
   - `order_status`: `ORDER_PENDING`, `ORDER_CONFIRMED`, `ORDER_PROCESSING`, `ORDER_COMPLETED`, `ORDER_CANCELLED`
   - `payment_status`: `PAYMENT_UNPAID`, `PENDING_VERIFICATION` (ম্যানুয়াল TrxID), `COD_PENDING`, `PAYMENT_PROCESSING`, `PAYMENT_PAID`, `PARTIALLY_PAID`, `REFUND_FROZEN`, `REFUNDED`, `PAYMENT_FAILED`
   - `fulfillment_status`: `UNFULFILLED`, `PACKED`, `SHIPPED`, `DELIVERED`, `RETURNED_UNDELIVERED`, `RETURNED_DEFECTIVE`

### ৯.২ ভেরিফায়েবল ডিজিটাল সার্টিফিকেট ও WeasyPrint ইঞ্জিন (Verifiable Certificates):

```mermaid
flowchart LR
    Completion[Student >= 95% Course Watch Duration + Exam Pass] --> CertGen[Certificate Generator Service]
    CertGen --> HashGen["Generate Cryptographic HMAC:
HMAC_SHA256(cert_id + '|' + uid + '|' + cid, secret_key)"]
    HashGen --> PDFRender["WeasyPrint Engine (HTML5/CSS3 + Pango + HarfBuzz)
(Crisp Bengali Typography + Anti-Tamper Guilloche + Dynamic QR)"]
    PDFRender --> PublicVerify["Public Verification Portal:
porasuna.com/verify/CERT-2026-XXXX-XXXX-XXXX
(1-Click LinkedIn Add & Learner Privacy Toggle)"]
```

1. **স্বয়ংক্রিয় ইস্যু শর্ত:** $\ge ৯৫\%$ ইউনিক ভিডিও ওয়াচ টাইম এবং ফাইনাল মডেল টেস্টে পাস করলে স্বয়ংক্রিয়ভাবে সার্টিফিকেট তৈরি হয়।
2. **ক্রিপ্টো-র্যান্ডম আইডি ও HMAC-SHA256 সিগনেচার:**  
   অনুমানযোগ্য ছোট আইডি পরিহার করে ১২৮-বিট এন্ট্রপি সমৃদ্ধ র্যান্ডম আইডি `CERT-YYYY-XXXX-XXXX-XXXX` এবং ক্রিপ্টোগ্রাফিক `HMAC-SHA256` সিগনেচার ব্যবহার করা হয়।
3. **WeasyPrint বাংলা PDF রেন্ডারিং ইঞ্জিন:**  
   ReportLab-এর বাংলা যুক্তাক্ষর ভাঙার ত্রুটি সম্পূর্ণ পরিহার করতে **WeasyPrint (Pango + HarfBuzz)** স্ট্যান্ডার্ডাইজ করা হয়েছে। এটি রেটিনা শার্প বাংলা ফন্ট (`Hind Siliguri`), অ্যান্টি-টেম্পার প্যাটার্ন এবং প্রাতিষ্ঠানিক ডিজিটাল সিল নিখুঁতভাবে রেন্ডার করে।
4. **শিক্ষার্থীর গোপনীয়তা রক্ষা (Privacy Toggle):**  
   পাবলিক ভেরিফিকেশন পেজে শিক্ষার্থী চাইলে তার নাম প্রদর্শন বন্ধ রাখতে পারে; সেক্ষেত্রে পোর্টাল সনদের বৈধতা ও কোর্সের নাম নিশ্চিত করবে কিন্তু শিক্ষার্থীর নাম গোপন রাখবে।

---

## ১০. ডিজিটাল মার্কেটিং, মেটা CAPI ও অমনিচ্যানেল নোটিফিকেশন ইঞ্জিন (Marketing & Omnichannel Notifications)

একটি সফল অনলাইন এডটেক বিজনেসের জন্য পেইড অ্যাডভার্টাইজিং ও লোকাল কমিউনিকেশনের সঠিক ট্র্যাকিং অত্যাবশ্যক।

### ১০.১ ডুয়াল-লেয়ার ট্র্যাকিং ও অমনিচ্যানেল নোটিফিকেশন আর্কিটেকচার

```mermaid
flowchart LR
    Browser["Next.js Web Client"] -->|fbq('track', 'Purchase')| MetaPixel["Meta Browser Pixel"]
    Browser -->|gtag('event', 'purchase')| GA4["Google Analytics 4"]

    Backend["Django Ninja Backend"] -->|POST CAPI Event| CAPI["Meta Conversions API (Server)"]
    Backend -->|POST Measurement Protocol| MP["Google Analytics 4 (Server)"]
    Backend -->|Async ARQ Notification Queue| NotifDispatcher["Omnichannel Notification Dispatcher"]

    subgraph Channels ["Omnichannel Notification Delivery Channels"]
        NotifDispatcher --> SMS["১. বাংলাদেশি বাল্ক এসএমএস (Greenweb / SSL Wireless)
[OTP, ইনভয়েস লিংক, রেজাল্ট কার্ড]"]
        NotifDispatcher --> FCM["২. মোবাইল ও ওয়েব পুশ নোটিফিকেশন (Firebase FCM)
['ক্লাস শুরু হয়েছে!', নতুন লেকচার নোটিশ]"]
        NotifDispatcher --> Email["৩. ট্রানজেকশনাল ইমেইল (SendGrid / Postmark / SMTP)
[ব্র্যান্ডেড HTML ইনভয়েস, সার্টিফিকেট]"]
        NotifDispatcher --> SSE["৪. ইন-পোর্টাল রিয়েল-টাইম অ্যালার্ট (Server-Sent Events)
[হোমওয়ার্ক গ্রেড, টিচার ফিডব্যাক]"]
    end

    MetaPixel -.->|Deduplication via event_id = order.uuid| MetaServers["Meta Ad Manager (100% Attribution)"]
    CAPI -.->|Deduplication via event_id = order.uuid| MetaServers
```

1. **ব্রাউজার ট্র্যাকিং (Client-Side):**  
   সাধারণ ইউজারদের জন্য ফেসবুক পিক্সেল ও গুগল ট্যাগ ম্যানেজার ব্রাউজার থেকে ইভেন্ট ট্র্যাক করবে।
2. **সার্ভার-সাইড কনভার্সন এপিআই (Meta CAPI & Google MP):**  
   ব্রাউজারের অ্যাড-ব্লকার বা iOS Safari কুকি ব্লকিং বাইপাস করে সরাসরি **Django Ninja ব্যাকএন্ড থেকে মেটার অফিশিয়াল গ্রাফ এপিআই (Graph API)-তে Purchase ইভেন্ট পাঠানো হবে**।
3. **ইভেন্ট ডিডুপ্লিকেশন (Deduplication):**  
   ব্রাউজার ও সার্ভার উভয় জায়গা থেকে একই অর্ডারের জন্য `event_id = order.uuid` পাঠানো হবে, যাতে একই বিক্রি দুবার কাউন্ট না হয়।
4. **অমনিচ্যানেল নোটিফিকেশন ইঞ্জিন:**  
   - **চ্যানেল ১ (বাংলাদেশি বাল্ক এসএমএস):** `core_platform/services/sms.py` (Greenweb, SSL Wireless, BulkSMSBD) ওটিপি, লাইভ ক্লাস রিমাইন্ডার এবং ওএমআর রেজাল্ট কার্ড পাঠায়।
   - **চ্যানেল ২ (ওয়েব ও মোবাইল পুশ FCM):** ব্রাউজার ও ফ্লটার মোবাইল ব্যাকগ্রাউন্ড পুশ মেসেজিং।
   - **চ্যানেল ৩ (ট্রানজেকশনাল ইমেইল):** স্টুডেন্ট ওয়েলকাম গাইড, ডিজিটাল ইনভয়েস ও সার্টিফিকেট পিডিএফে ডেলিভারি।
   - **চ্যানেল ৪ (ইন-অ্যাপ এসএসই অ্যালার্ট):** পোর্টালে রিয়েল-টাইম নোটিফিকেশন ড্রপডাউন ও ফিডব্যাক।
   - সমস্ত ডিসপ্যাচ ব্যাকগ্রাউন্ড ARQ টাস্কের মাধ্যমে অ্যাসিঙ্ক্রোনাসলি রান করে, যাতে কোনো বাহ্যিক গেটওয়ের স্লোনেসের কারণে ক্লায়েন্ট রিকোয়েস্ট আটকে না থাকে।

---

## ১১. এন্টারপ্রাইজ ডাবল-এন্ট্রি অ্যাকাউন্টিং, অর্ডার স্টেট মেশিন ও রিফান্ড ইঞ্জিন (Enterprise Double-Entry Accounting, Order FSM & Refund Engine)

PORASUNA একটি পূর্ণাঙ্গ সংবিধিবদ্ধ এডুকেশন-বিজনেস ডাবল-এন্ট্রি অ্যাকাউন্টিং সিস্টেম ধারণ করে, যা পেমেন্ট কালেকশন এবং ব্যাংক সেটেলমেন্টকে দুটি পৃথক আর্থিক ঘটনা হিসেবে নিখুঁতভাবে পরিচালনা করে।

```mermaid
flowchart TD
    subgraph Step1 ["১. পেমেন্ট কালেকশন ইভেন্ট (অর্ডার সম্পন্ন হওয়ার সময়)"]
        StudentOrder["শিক্ষার্থী কোর্স কিনল: ৳৫,০০০ (bKash দিয়ে)"] --> VerifyServer["bKash API Re-Query Guard (/query-payment)"]
        VerifyServer --> AtomicBlock["Django transaction.atomic() Block"]
        AtomicBlock --> OrderPaid["Order Status = PAID & Course Enrolled"]
        AtomicBlock --> JV_Col["কালেকশন জার্নাল ভাউচার (JV-COL-001)"]
        JV_Col --> DebitClearing["Debit: bKash Clearing Account (Asset) ৳৫,০০০"]
        JV_Col --> CreditRev["Credit: Course Sales Revenue ৳১,৫০০ (Platform 30%)
Credit: Teacher Payable Liability ৳৩,৫০০ (Instructor 70% in Escrow)"]
    end
    
    subgraph Step2 ["২. গেটওয়ে সেটেলমেন্ট ইভেন্ট (T+2 দিনে ব্যাংক ট্রান্সফার - 1-to-N Batch)"]
        SettleBank["Bank Settlement Advice: 1 Batch contains N Payments"] --> JV_Set["সেটেলমেন্ট জার্নাল ভাউচার (JV-SET-001)"]
        JV_Set --> DebitBank["Debit: Bank Current Account (Asset) ৳৪,৯৫০"]
        JV_Set --> DebitFee["Debit: Payment Gateway Fee Expense ৳৫০"]
        JV_Set --> CreditClearing["Credit: bKash Clearing Account (Asset) ৳৫,০০০"]
    end

    DebitClearing -.->|Clearing Account Balance = ৳০.০০ (Reconciled)| CreditClearing
```

### ১১.১ চার্ট অফ অ্যাকাউন্টস (COA) আর্কিটেকচার:
লিগেসি `acc_chart_of_accounts`-কে আধুনিক করে ৫টি মূল রুট ক্যাটাগরিতে বিভক্ত:
1. **Assets (`10000000`):**
   - Fixed Assets (`10100000`)
   - Current Assets (`10200000`): Cash in Hand (`10214110`), Bank Balance (`10215001`), Accounts Receivable (`10211000`).
   - **Physical Book Inventory (`10300000`):** গুদামে থাকা বইয়ের মোট ক্রয়/ছাপা মূল্য (FIFO মূল্যায়ন)।
   - **Gateway Clearing Accounts:** `10215101` (bKash Clearing), `10215102` (Nagad Clearing), `10215103` (SSLCommerz Clearing), `10215104` (Courier COD Clearing)।
2. **Liabilities (`20000000`):**
   - Current Liabilities (`20100000`): Accounts Payable (`20101000`), Customer Advance (`20102000`).
   - **Teacher Payable Liabilities (`20103000`):** শিক্ষকদের প্রাপ্য রয়্যালটি (৪৮ ঘণ্টা রিফান্ড এসক্রো সাপেক্ষে)।
   - **Affiliate Payable Liabilities (`20105000`):** অ্যাফিলিয়েটদের প্রাপ্য কমিশন (৪৮ ঘণ্টা রিফান্ড এসক্রো সাপেক্ষে)।
   - **VAT/Tax Payable (`20104000`):** শিক্ষার্থীদের কাছ থেকে সংগৃহীত আউটপুট ভ্যাট।
3. **Equity (`30000000`):** Retained Earnings (`30100000`), Opening Balance Equity (`30200000`)।
4. **Income (`40000000`):**
   - Academic Course Revenue (`40101000`), Skills Course Revenue (`40102000`), E-Book Sales Revenue (`40103000`), Physical Book Sales Revenue (`40104000`), **Courier Delivery Fee Income (`40105000`)**।
   - **Contra-Revenue Account:** `Sales Discounts & Coupon Allowances (40109000)` (গ্রস রেভিনিউ হ্রাসকারী ডেবিট ব্যালেন্স)।
5. **Expenses (`50000000`):**
   - **Cost of Goods Sold - COGS (`50110000`):** সরবরাহকৃত ফিজিক্যাল বইয়ের মুদ্রণ ও ক্রয় খরচ।
   - পরিচালন ব্যয়: Payment Gateway Fees (`50180005`), Teacher Commission Expense (`50180010`), Courier Delivery Expense (`50180015`), Affiliate Commission Expense (`50180025`), **Bad Debt Expense (`50180030`)**, Server/Cloud Hosting (`50180020`), Ads/Marketing (`50401000`)।

### ১১.২ ব্যালেন্সড জার্নাল ভাউচার, ডিফার্ড ট্রিগার ও অপরিবর্তনীয়তা (PostgreSQL Deferred Trigger & Immutability):
- **ড্রাফট ভাউচার প্রস্তুতিতে নমনীয়তা ও ডুয়াল ডেফার্ড ব্যালেন্স গার্ড (Draft Flexibility & Two-Way Constraint Triggers):**  
  ফিন্যান্স মেকার যখন একটি ভাউচার তৈরি করেন (`status = 'DRAFT'`), তখন ডেবিট ও ক্রেডিট লাইন আইটেমগুলো ক্রমান্বয়ে এন্ট্রি হতে পারে। ফলে ড্রাফট প্রস্তুতকালে সাময়িক অসমতা অনুমোদিত।  
  পোস্টিংয়ের মুহূর্তে অসম ভাউচার আটকানোর জন্য সিস্টেমে দুটি সমন্বিত ডাটাবেস ট্রিগার কার্যকর থাকে:
  1. **`journal_items` ট্রিগার:** `CONSTRAINT TRIGGER trg_check_voucher_balance AFTER INSERT OR UPDATE ON journal_items DEFERRABLE INITIALLY DEFERRED`—যা ড্রাফট পরবর্তী কোনো আইটেম মডিফিকেশনের সমতা যাচাই করে।
  2. **`journal_vouchers` পোস্টিং ট্রিগার:** যখন কোনো ভাউচারের স্ট্যাটাস `POSTED` করা হয় (`UPDATE journal_vouchers SET status = 'POSTED', approved_by_id = ...`), তখন `journal_items` টেবিলে কোনো পরিবর্তন হয় না। তাই ভাউচার টেবিলে ডেডিকেটেড ট্রিগার বসানো হয়েছে:  
     `CONSTRAINT TRIGGER trg_check_voucher_balance_on_post AFTER UPDATE OF status ON journal_vouchers DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.status = 'POSTED') EXECUTE FUNCTION fn_verify_voucher_balance();`
  - ট্রানজ্যাকশন `COMMIT` হওয়ার মুহূর্তে এই ফাংশনটি মোট ডেবিট ও ক্রেডিটের নিখুঁত সমতা ($\sum \text{Debit} \equiv \sum \text{Credit}$) পরীক্ষা করে; ১ পয়সারও গরমিল থাকলে সম্পূর্ণ ট্রানজ্যাকশন অ্যাটমিকালি `ROLLBACK` হয়ে যায়।
- **পোস্টিং স্টোরড প্রোসিডিউর (`post_journal_voucher`):**  
  অ্যাপ্লিকেশন লেয়ারে সরাসরি `UPDATE` কুয়েরির বদলে সমস্ত ভাউচার অনুমোদন ও পোস্টিং একটি নিরাপদ ট্রানজ্যাকশনাল ডাটাবেস ফাংশন `SELECT post_journal_voucher(:voucher_id, :checker_id);`-এর মাধ্যমে পরিচালিত হয়, যা পোস্টিংয়ের পূর্বশর্তগুলো কঠোরভাবে যাচাই করে।
- **মেকার-চেকার ডাটাবেস কনস্ট্রেইন্ট গার্ড:**  
  SQL-এ কলামের মান `NULL` থাকলে সাধারণ `CHECK (created_by_id != approved_by_id)` পাস হয়ে যায়। তাই সিস্টেমে দুটি শর্তযুক্ত কনস্ট্রেইন্ট নিশ্চিত করা হয়েছে:
  ```sql
  ALTER TABLE journal_vouchers 
    ADD CONSTRAINT chk_posted_requires_approver 
    CHECK (status != 'POSTED' OR approved_by_id IS NOT NULL);

  ALTER TABLE journal_vouchers 
    ADD CONSTRAINT chk_maker_checker_distinct 
    CHECK (approved_by_id IS NULL OR created_by_id != approved_by_id);
  ```
- **সিস্টেম বট বনাম হিউম্যান মেকার-চেকারের স্পষ্ট বিভাজন:**  
  - **অনলাইন পেমেন্ট কালেকশন ভাউচার (`JV-COL`):** সিস্টেম সার্ভিস অ্যাকাউন্ট (`is_system_bot = TRUE`) মেকার হিসেবে কাজ করে এবং পেমেন্ট গেটওয়ের ক্রিপ্টোগ্রাফিক API Re-Query ভেরিফিকেশনের ভিত্তিতে স্বয়ংক্রিয়ভাবে কালেকশন ভাউচার পোস্ট করে।
  - **সেটেলমেন্ট CSV ব্যাচ (`JV-SET`), টিচার পে-আউট ও রিফান্ড:** কোনো অবস্থাতেই বট দ্বারা অটো-পোস্ট হবে না; এগুলো কঠোরভাবে জুনিয়র ফিন্যান্স মেকার (`FINANCE_MAKER`) দ্বারা ড্রাফট হয়ে স্বাধীন সিনিয়র চেকার (`FINANCE_CHECKER`) দ্বারা অনুমোদিত হবে।
- **পোস্টেড ভাউচার আইটেমের কঠোর অপরিবর্তনীয়তা (Strict Immutability Guard):**  
  `trg_protect_posted_journals` ট্রিগার নিশ্চিত করে যে, মূল ভাউচারের স্ট্যাটাস `POSTED` থাকা অবস্থায় `journal_items` বা `journal_vouchers` টেবিলে কোনো প্রকার `UPDATE` বা `DELETE` অপারেশন ঘটলে ডাটাবেস তাৎক্ষণিক ব্যতিক্রম ছুড়বে (`RAISE EXCEPTION 'Cannot modify or delete items of a POSTED voucher'`)। কোনো ভুল সংশোধন করতে হলে অডিট ট্রেইল বজায় রেখে সম্পূর্ণ বিপরীত **Reversal Journal Voucher (`reverse_tnx = 1`)** তৈরি করতে হবে।

### ১১.৩ সংবিধিবদ্ধ ৭টি আর্থিক বিবরণী ইঞ্জিন (Financial Statements Engine):
1. **ট্রায়াল ব্যালেন্স (Trial Balance):** সকল খতিয়ানের মোট ডেবিট ও ক্রেডিট সমতা যাচাই।
2. **ব্যালেন্স শিট (Balance Sheet):** নির্দিষ্ট তারিখে মোট সম্পদ = মোট দায় + মোট মালিকানা স্বত্ব ($A = L + E$)।
3. **লাভ-ক্ষতি বিবরণী (Profit & Loss Statement):** মোট রাজস্ব বিয়োগ মোট পরিচালন ব্যয় = নেট মুনাফা।
4. **ক্যাশ ফ্লো বিবরণী (Statement of Cash Flows):** অপারেটিং, ইনভেস্টিং ও ফিন্যান্সিং ক্যাশ প্রবাহের পূর্ণাঙ্গ রূপ।
5. **সাধারণ খতিয়ান ও সাব-লেজার (General Ledger & Sub-Ledgers):** অ্যাকাউন্টভিত্তিক রানিং ব্যালেন্স ও ট্রানজেকশন ফিল্টার।
6. **এপি ও এআর এজিং রিপোর্ট (AP & AR Aging Reports):** বকেয়া কিস্তি ও দেনা-পাওনার সময়ভিত্তিক বিশ্লেষণ।
7. **ট্যাক্স ও ভ্যাট রিপোর্ট (Tax & VAT Reports):** সংবিধিবদ্ধ নিরীক্ষার জন্য ভ্যাট বিবরণী।

### ১১.৪ অ্যাকাউন্টিং পিরিয়ড ক্লোজিং (Period Closing Architecture):
- প্রতি মাস ও অর্থবছর শেষে অ্যাডমিন ফিন্যান্স প্যানেল থেকে অ্যাকাউন্টিং পিরিয়ড লক করতে পারেন।
- পিরিয়ড লক হয়ে গেলে ব্যাকডেটেড কোনো জার্নাল ভাউচার তৈরি বা পোস্ট করা ডাটাবেস লেভেলে সম্পূর্ণ ব্লক থাকে।

### ১১.৫ শিক্ষকদের রয়্যালটি, ৪৮-ঘণ্টা পে-আউট এসক্রো ও ডিসপিউট ফ্রিজ (48-Hour Payout Hold & Dispute Freeze):
- `InstructorContract` মডেলে কোর্সভিত্তিক রেভিনিউ স্প্লিট (যেমন: ৭০% শিক্ষক, ৩০% প্ল্যাটফর্ম) সংরক্ষিত থাকবে।
- বিক্রি সম্পন্ন হওয়ামাত্র শিক্ষকের পাওনা `Credit: Teacher Payable Liability`-তে জমা হবে, তবে তা **"Pending / Escrow"** অবস্থায় থাকবে।
- **৪৮ ঘণ্টার রিফান্ড উইন্ডো অতিক্রান্ত হওয়ার পরেই কেবল এই অর্থ "উত্তোলনযোগ্য (Withdrawable)" হবে**। এর ফলে রিফান্ড হওয়া বিক্রির অর্থ শিক্ষক বা অ্যাফিলিয়েট ভুলবশত তুলে নেওয়ার ঝুঁকি শূন্যে নেমে আসে।
- **রয়্যালটি এসক্রো ফ্রিজ মেকানিজম (Pending Refund Freeze):**  
  যদি কোনো শিক্ষার্থী ৪৮ ঘণ্টার রিফান্ড উইন্ডোর শেষ মুহূর্তেও (যেমন: ৪৭ ঘণ্টা ৫৯ মিনিটে) রিফান্ড রিকোয়েস্ট সাবমিট করে, ব্যাকএন্ড স্বয়ংক্রিয়ভাবে উক্ত অর্ডারের সাথে সংশ্লিষ্ট শিক্ষকের রয়্যালটি এবং অ্যাফিলিয়েট কমিশন রেকর্ডকে `ESCROW_HOLD` থেকে `FROZEN_PENDING_DISPUTE` স্টেটে লক করে দেবে। ফলে স্বয়ংক্রিয় ৪৮-ঘণ্টার পে-আউট রিলিজ ক্রন উক্ত পাওনা ছাড় করবে না যতক্ষণ না ফিন্যান্স চেকার রিফান্ডটি অনুমোদন বা বাতিল করেন। এর ফলে শিক্ষক বা অ্যাফিলিয়েটকে অতিরিক্ত অর্থ দিয়ে প্ল্যাটফর্মের ক্ষতির ঝুঁকি সম্পূর্ণ শূন্যে নেমে আসে।

### ১১.৬ বিকাশ ট্রাই-মোড ইঞ্জিন ও স্যান্ডবক্স প্রোডাকশন গার্ড:
1. **লাইভ পিজিডব্লিউ (`live_pgw`):** অফিশিয়াল bKash Tokenized Checkout API (`create`, `execute`, `query`) + সার্ভার-টু-সার্ভার রিকোয়ারি (`/query-payment`) + ডাটাবেস লেভেলে `orders_payments.trx_id` ইউনিক কনস্ট্রেইন্ট।
2. **স্যান্ডবক্স সিমুলেটর (`sandbox_sim`):** লোকাল ডেভেলপমেন্টের জন্য `#e2136e` থিমযুক্ত মডাল। `DJANGO_ENV=production` হলে ব্যাকএন্ড সরাসরি `HTTP 403 Forbidden` রিটার্ন করবে এবং ফ্রন্টএন্ড UI থেকে সিমুলেটর সম্পূর্ণ লুকানো থাকবে।
3. **ম্যানুয়াল ট্রানজেকশন (`manual_trx`):** শিক্ষার্থী সেন্ড মানি করে TrxID পাঠালে `PENDING_VERIFICATION` স্টেটে যাবে এবং ফিন্যান্স মেকার যাচাই করে চেকার অনুমোদন দিলে কোর্স সক্রিয় হবে।

### ১১.৭ ট্রিপল-অ্যাক্সিস স্টেট মেশিন ও পেমেন্ট আইডেমপোটেন্সি (Decoupled Order, Payment & Fulfillment FSM):
ক্যাশ অন ডেলিভারি (COD) এবং ডিজিটাল কোর্সের ভিন্নধর্মী গতিপ্রকৃতি সামাল দিতে একক স্টেট মেশিনের বদলে ৩টি স্বাধীন অথচ সমন্বিত স্টেট মেশিন কার্যকর করা হয়েছে:

```mermaid
stateDiagram-v2
    direction TB
    
    state "১. অর্ডার স্টেট (Order Lifecycle)" as OS {
        [*] --> ORDER_PENDING: শিক্ষার্থী চেকআউট শুরু করল
        ORDER_PENDING --> ORDER_CONFIRMED: অনলাইন পেমেন্ট সফল / ম্যানুয়াল TrxID অনুমোদিত / COD ভেরিফাইড
        ORDER_CONFIRMED --> ORDER_PROCESSING: প্যাকেজিং ও ব্যাচ এনরোলমেন্ট
        ORDER_PROCESSING --> ORDER_COMPLETED: সম্পূর্ণ সার্ভিস/পণ্য ডেলিভারি সম্পন্ন
        ORDER_PENDING --> ORDER_CANCELLED: ১৫ মিনিট অনলাইন টাইমআউট / শিক্ষার্থী বাতিল
    }
    
    state "২. পেমেন্ট স্টেট (Financial Ledger)" as PS {
        [*] --> PAYMENT_UNPAID: অর্ডার সৃষ্টি হলো
        PAYMENT_UNPAID --> PAYMENT_PROCESSING: পেমেন্ট গেটওয়েতে রিকোয়েস্ট
        PAYMENT_PROCESSING --> PAYMENT_PAID: গেটওয়ে Re-Query ভেরিফাইড
        PAYMENT_UNPAID --> PENDING_VERIFICATION: ম্যানুয়াল বিকাশ/নগদ TrxID জমা দিল (২৪ ঘণ্টা উইন্ডো)
        PENDING_VERIFICATION --> PAYMENT_PAID: ফিন্যান্স চেকার TrxID অনুমোদন করল
        PENDING_VERIFICATION --> PAYMENT_FAILED: TrxID ভুয়া বা বাতিল
        PAYMENT_UNPAID --> COD_PENDING: COD অর্ডার নিশ্চিত (পেমেন্ট বকেয়া)
        COD_PENDING --> PAYMENT_PAID: কুরিয়ার ক্যাশ কালেকশন রিকনসাইলড
        PAYMENT_PAID --> REFUND_FROZEN: রিফান্ড রিকোয়েস্ট জমা হলো (ওয়াচ প্রগ্রেস স্ন্যাপশট লক)
        REFUND_FROZEN --> REFUNDED: রিফান্ড অনুমোদন ও গেটওয়ে রিভার্স
        REFUND_FROZEN --> PAYMENT_PAID: রিফান্ড আবেদন প্রত্যাখ্যাত (এনরোলমেন্ট ও রয়্যালটি বহাল)
        PAYMENT_PROCESSING --> PAYMENT_FAILED: বাতিল / ব্যালেন্স অপর্যাপ্ত
    }
    
    state "৩. ফুলফিলমেন্ট স্টেট (Logistics & Delivery)" as FS {
        [*] --> UNFULFILLED: ফিজিক্যাল বই অর্ডার
        UNFULFILLED --> PACKED: ইনভেন্টরি বরাদ্দ (Stock Reserved)
        PACKED --> SHIPPED: কুরিয়ারে হস্তান্তর (পেমেন্ট COD_PENDING)
        SHIPPED --> DELIVERED: গ্রাহক পার্সেল গ্রহণ করল
        SHIPPED --> RETURNED_UNDELIVERED: গ্রাহক পার্সেল নেয়নি (RTO: স্টক ফেরত, নো COGS)
        DELIVERED --> RETURNED_DEFECTIVE: গ্রাহক ত্রুটিযুক্ত বই ফেরত দিল (স্ক্র্যাপ/ড্যামেজড রাইট-অফ)
    }
```

1. **আইডেমপোটেন্সি কি ও লেট পেমেন্ট:** চেকআউটে `Idempotency-Key: UUID` হেডার বাধ্যতামূলক। গেটওয়ে কলব্যাক দেরিতে আসলে কোর্স সিট ফাঁকা সাপেক্ষে স্বয়ংক্রিয়ভাবে অ্যাক্টিভ হয়।
2. **ম্যানুয়াল TrxID টাইমআউট এক্সেম্পশন:** যেসকল শিক্ষার্থী সেন্ড-মানি করে ম্যানুয়াল TrxID জমা দেয় (`PENDING_VERIFICATION`), তাদের অর্ডার অনলাইন পেমেন্টের মতো ১৫ মিনিটে অটো-ক্যান্সেল হবে না; ফিন্যান্স মেকারের পর্যালোচনার জন্য এটি **২৪ ঘণ্টা পর্যন্ত সক্রিয়** থাকবে।
3. **রিফান্ড ওয়াচ-প্রগ্রেস স্ন্যাপশট গার্ড (Snapshot Freeze on Refund Request):**  
   শিক্ষার্থী যখনই "Request Refund" বাটনে ক্লিক করে, ব্যাকএন্ড তাৎক্ষণিকভাবে শিক্ষার্থীর তৎকালীন ভিডিও ওয়াচটাইমের একটি অপরিবর্তনীয় স্ন্যাপশট (`refund_watch_progress_snapshot = current_progress`) ডেটাবেসে লক করে দেয়। অ্যাডমিন বা ফিন্যান্স চেকার পর্যালোচনা করতে ২৪ ঘণ্টা দেরি করলেও এবং এই সময়ের মধ্যে শিক্ষার্থী বাকি কোর্স দেখে ফেললেও, এলিজিবিলিটি (<১৫%) কঠোরভাবে আবেদনের মুহূর্তের স্ন্যাপশটের ভিত্তিতে মূল্যায়িত হবে।
4. **রিফান্ড প্রত্যাখ্যাত হলে স্টেট পুনরুদ্ধার:** ফিন্যান্স চেকার যদি কোনো রিফান্ড আবেদন খারিজ করে দেন, তবে পেমেন্ট স্টেট `REFUND_FROZEN` থেকে পুনরায় **`PAYMENT_PAID`**-এ ফিরে আসবে এবং শিক্ষক ও অ্যাফিলিয়েটের ফ্রিজ হওয়া রয়্যালটি পুনরায় তাদের সাধারণ এসক্রো বা উত্তোলনযোগ্য ব্যালেন্সে ফিরে যাবে।

### ১১.৮ কিস্তি পেমেন্ট সিস্টেম (Installments) ও আনুপাতিক রয়্যালটি এক্রুয়াল:
- **প্রযোজ্যতা:** উচ্চমূল্যের কোর্স (মূল্য $\ge$ ৳৫,০০০)। ২ বা ৩টি কিস্তির শিডিউল।
- **মাইলস্টোন এক্সেস:** ১ম কিস্তিতে কোর্সের প্রথম ধাপ আনলক হবে; বাকিগুলো বকেয়া কিস্তি পরিশোধ না করা পর্যন্ত স্বয়ংক্রিয়ভাবে লক থাকবে।
- **সংগৃহীত কিস্তির অনুপাতে রয়্যালটি এক্রুয়াল (Proportional Royalty):**  
  শিক্ষকের রয়্যালটি পুরো কোর্স মূল্যের ওপর একবারে ক্রেডিট হবে না; বরং ছাত্র যে কিস্তি পরিশোধ করবে, কেবল সেই নগদ প্রাপ্তির ৭০% শিক্ষকের পেয়েবলে ক্রেডিট হবে।  
  অনাদায়ী কিস্তি `Accounts Receivable (10211000)` অ্যাসেট হিসেবে ট্র্যাক হবে এবং ৭ দিনের গ্রেস পিরিয়ড সহ $T-3$, $T$, $T+3$ দিনে স্বয়ংক্রিয় এসএমএস পেমেন্ট রিমাইন্ডার প্রেরিত হবে। ছাত্র কিস্তি খেলাপি হলে অনাদায়ী ব্যালেন্স `Bad Debt Expense (50180030)`-এ চার্জ হবে।

### ১১.৯ কুপন ও প্রমোশন ইঞ্জিন, রেডিস ZSET হোল্ড ও রয়্যালটি পলিসি:
- **রেডিস ZSET-ভিত্তিক কুপন হোল্ড আর্কিটেকচার (Zero Quota Leakage):**  
  সাধারণ Redis Key TTL ব্যবহার করলে কি মেয়াদোত্তীর্ণ হওয়ার পর গ্লোবাল ব্যবহার কাউন্টার স্বয়ংক্রিয়ভাবে হ্রাস পায় না, যা কুপন কোটা চিরতরে লিক করিয়ে দেয়। তাই PORASUNA-তে **Redis Sorted Sets (ZSET) হোল্ড মেকানিজম** কার্যকর করা হয়েছে:
  - কুপন হোল্ড ডেটা স্ট্রাকচার: `coupon:{code}:holds` যেখানে প্রতিটি মেম্বার হলো `user_id` এবং স্কোর হলো তার এক্সপায়ারি টাইমস্ট্যাম্প (`now + 900` সেকেন্ড বা ১৫ মিনিট)।
  - চেকআউটের সময় একটি অ্যাটমিক Redis Lua স্ক্রিপ্ট কার্যকর হয়:
    1. প্রথমে মেয়াদোত্তীর্ণ হোল্ডগুলো একযোগে মুছে ফেলে: `ZREMRANGEBYSCORE coupon:{code}:holds 0 {current_timestamp}`
    2. এরপর বর্তমান সক্রিয় হোল্ড সংখ্যা গণনা করে: `active_holds = ZCARD coupon:{code}:holds`
    3. যদি `(database_redeemed_count + active_holds) < max_limit` হয়, তবেই নতুন রিজার্ভেশন যোগ করে: `ZADD coupon:{code}:holds {expire_timestamp} {user_id}`
  - পেমেন্ট সম্পন্ন হলে (`PAYMENT_PAID`) ডাটাবেসে `orders_coupon_usages` পারসিস্ট হয় এবং ZSET থেকে `user_id` অপসারিত হয়। কোনো শিক্ষার্থী পেমেন্ট না করে চলে গেলে পরবর্তী রিকোয়েস্টেই তার হোল্ড স্বয়ংক্রিয়ভাবে মুছে যায়, ফলে ১টি কুপন কোটাও কখনো লিক হয় না।
- **প্ল্যাটফর্ম প্রমোশনাল ডিসকাউন্ট ও শিক্ষক রয়্যালটি নীতি (Contractual Royalty Base):**  
  প্ল্যাটফর্মের মার্কেটিং ক্যাম্পেইন বা প্রমোশনাল কুপনের কারণে শিক্ষকের রয়্যালটি ক্ষুণ্ণ হবে না। **ডিফল্ট চুক্তি অনুযায়ী সমস্ত প্রমোশনাল ডিসকাউন্ট প্ল্যাটফর্ম নিজস্ব আয়ের অংশ থেকে বহন করবে** এবং তা সংবিধিবদ্ধ **Sales Discounts & Allowances (40109000)** নামক Contra-Revenue অ্যাকাউন্টে ডেবিট হবে:
  - *কোর্স মূল মূল্য: ৳৫,০০০, কুপন ডিসকাউন্ট: ৳১,০০০, শিক্ষার্থী পরিশোধ করল: ৳৪,০০০*  
  - `Debit: bKash Clearing Account (Asset) ৳৪,০০০` (শিক্ষার্থীর নগদ প্রাপ্তি)  
  - `Debit: Sales Discounts & Allowances (40109000) ৳১,০০০` (প্ল্যাটফর্মের প্রদত্ত ছাড়)  
  - `Credit: Course Sales Revenue (40101000) ৳১,৫০০` (প্ল্যাটফর্মের গ্রস ৩০%)  
  - `Credit: Teacher Payable Liability (20103000) ৳৩,৫০০` (শিক্ষকের চুক্তিবদ্ধ ৭০% অপরিবর্তিত)  
  *(ব্যতিক্রম: কোনো বিশেষ পার্টনারশিপ চুক্তিতে যদি শিক্ষক ডিসকাউন্ট শেয়ার করতে সম্মত হন (`deduct_discounts = TRUE`), কেবল তখনই আনুপাতিক হারে শিক্ষকের পেয়েবল থেকে ছাড় সমন্বয় হবে)।*

### ১১.১০ ক্যাশ অন ডেলিভারি (COD), রিটার্ন পার্সেল, ত্রুটিযুক্ত বই রাইট-অফ ও ভ্যাট:
- **ডেলিভারি সম্পন্ন হলে (Delivered COD):**  
  কুরিয়ার বই ডেলিভারি ও ক্যাশ কালেকশন করলে সংবিধিবদ্ধ ডাবল-এন্ট্রি ও COGS জার্নাল হয়:  
  `Debit: Accounts Receivable - Courier COD Clearing (10215104) ৳মূল্য`  
  `Debit: Cost of Goods Sold - COGS (50110000) ৳মুদ্রণ খরচ`  
  `Credit: Physical Book Sales Revenue (40104000) ৳মূল্য`  
  `Credit: Book Inventory Asset (10300000) ৳মুদ্রণ খরচ`  
  ইনভেন্টরি মূল্যায়ন পদ্ধতি কঠোরভাবে **FIFO**।
- **অডেলিভারকৃত পার্সেল ফেরত (Undelivered RTO - Return To Origin):**  
  গ্রাহক পার্সেল গ্রহণ না করলে পণ্য ডেলিভারি হয়নি, ফলে কোনো রাজস্ব বা COGS পূর্বে স্বীকৃত হয়নি। তাই **কোনো ভুল COGS রিভার্সাল জার্নাল হবে না**। সংরক্ষিত স্টক সরাসরি সক্রিয় ইনভেন্টরিতে পুনঃসংরক্ষিত হয় (`Reserved Stock → Available Stock`)। কেবল কুরিয়ারের রিটার্ন পার্সেল চার্জ রেকর্ড হয়:  
  `Debit: Courier Delivery Expense (50180015) ৳রিটার্ন চার্জ`  
  `Credit: Accounts Payable - Logistics Partner (20101000) ৳রিটার্ন চার্জ`
- **ডেলিভারি-পরবর্তী ত্রুটিপূর্ণ বই ফেরত ও ড্যামেজড স্ক্র্যাপ রাইট-অফ (Defective Return & Scrap Write-off):**  
  গ্রাহক ডেলিভারি নেওয়ার পর ত্রুটিযুক্ত বা ছেঁড়া বই ফেরত দিলে তা আর পুনরায় সাধারণ বিক্রয়যোগ্য ইনভেন্টরিতে যুক্ত করা যায় না। এটি সংবিধিবদ্ধ নিয়মে ড্যামেজড ইনভেন্টরি বা স্ক্র্যাপ হিসেবে রাইট-অফ হয়:  
  `Debit: Damaged/Defective Book Inventory (10300050) / Inventory Write-Off Expense (50180035) ৳মুদ্রণ খরচ`  
  `Credit: Cost of Goods Sold - COGS (50110000) ৳মুদ্রণ খরচ`  
  *(গ্রাহককে নতুন ফ্রেশ কপি রিপ্লেসমেন্ট পাঠালে নতুন পার্সেলের জন্য স্বাভাবিক নিয়মে পুনরায় COGS ও শিপিং এন্ট্রি কার্যকর হবে)।*
- **কালেকশন জার্নাল ভাউচারে ভ্যাট (VAT Output Tax Handling):**  
  কোর্সে বা বইয়ে প্রযোজ্য সংবিধিবদ্ধ ভ্যাট (যেমন: ৫% বা ৭.৫%) অন্তর্ভুক্ত থাকলে কালেকশন জার্নালেই সংবিধিবদ্ধ ভ্যাট দায়ের অ্যাকাউন্টে ক্রেডিট হয়:  
  - `Debit: bKash Clearing Account ৳৫,০০০`  
  - `Credit: VAT/Tax Payable (20104000) ৳২৫০` (সরকারের প্রাপ্য ভ্যাট)  
  - `Credit: Course Sales Revenue (40101000) ৳১,৪২৫` (প্ল্যাটফর্মের নেট আয়)  
  - `Credit: Teacher Payable Liability (20103000) ৳৩,৩২৫` (শিক্ষকের নেট রয়্যালটি)

### ১১.১১ বিকাশ ও ব্যাংক সেটেলমেন্ট CSV অটো-রিকনসিলিয়েশন ও মেকার-চেকার গভর্ন্যান্স:
- **1-to-N সেটেলমেন্ট ব্যাচ:** ব্যাংকের একটি সেটেলমেন্টে শত শত পেমেন্ট অন্তর্ভুক্ত থাকে (`SETTLEMENT_BATCHES 1 ──< PAYMENTS`)।
- **মেকার-চেকার বাধ্যবাধকতা:**  
  ১. ফিন্যান্স মেকার (`FINANCE_MAKER`) বিকাশ বা ব্যাংক স্টেটমেন্ট CSV ফাইল আপলোড করেন।  
  ২. সিস্টেম `trx_id` ম্যাচ করে এবং ফি হিসাব করে একটি ড্রাফট ব্যাচ (`SettlementBatch Draft`) প্রস্তুত করে।  
  ৩. ফিন্যান্স চেকার (`FINANCE_CHECKER`) ড্রাফটটি অডিট করে ১-ক্লিকে "Approve & Post" করেন।  
  ৪. ডাটাবেসে কঠোর কনস্ট্রেইন্ট: `CHECK (created_by_id != approved_by_id)`। এমনকি `SUPER_ADMIN`-ও নিজের ড্রাফট অনুমোদন করতে পারবে না।

### ১১.১২ সংবিধিবদ্ধ রিফান্ড ইঞ্জিন, সার্টিফিকেট গার্ড ও রয়্যালটি ক্ল-ব্যাক:
- **এলিজিবিলিটি ও সার্টিফিকেট ব্লক গেট:** রিফান্ড আবেদনের জন্য ৪৮ ঘণ্টার মধ্যে হতে হবে এবং মোট ওয়াচ টাইম < ১৫% হতে হবে।  
  **সার্টিফিকেট গার্ড:** শিক্ষার্থী যদি ইতিমধ্যে কোর্সের ডিজিটাল সার্টিফিকেট অর্জন করে থাকে (`is_certificate_issued = TRUE`), তবে রিফান্ড আবেদন স্বয়ংক্রিয়ভাবে প্রত্যাখ্যাত হবে (`HTTP 422: REFUND_BLOCKED_CERTIFICATE_ISSUED`)।
- **রিভার্সাল ভাউচার ও ট্রানজ্যাকশনাল আউটবক্স (`reverse_tnx = 1`):**  
  রিফান্ড কার্যকর করার পূর্বে ট্রানজ্যাকশনাল আউটবক্স মডেলে ইভেন্ট রেকর্ড হয়। বিকাশ রিফান্ড API সফল হলে বিপরীত জার্নাল পোস্ট হয়:  
  `Debit: Course Sales Revenue ৳১,৫০০`, `Debit: Teacher Payable Liability ৳৩,৫০০`, `Credit: bKash Clearing Account ৳৫,০০০`। যদি রয়্যালটি ৪৮-ঘণ্টার হোল্ডে বা ডিসপিউট ফ্রিজে থাকে, তবে তা তাৎক্ষণিক রিভার্স হয়; কোনো নগদ ক্ষতি হয় না।

### ১১.১৩ অ্যাফিলিয়েট কমিশন ও পে-আউট ইঞ্জিন (Affiliate Ledger & Payouts):
- **অ্যাফিলিয়েট ট্র্যাকিং:** `?ref=AMBASSADOR10` লিঙ্কে ৩০ দিনের ব্রাউজার কুকি। সেলফ-রেফারেল সম্পূর্ণ ব্লকড (`affiliate_user_id != buyer_user_id`)।
- **লেজার এন্ট্রি:** `Debit: Affiliate Marketing Expense (50180025) ৳৫০০`, `Credit: Affiliate Payable Liability (20105000) ৳৫০০` (৪৮ ঘণ্টার এসক্রো হোল্ডে থাকবে)।
- **উইথড্র রিকোয়েস্ট:** নূন্যতম ৳১,০০০ হলে পে-আউট রিকোয়েস্ট করা যাবে; ফিন্যান্স চেকার অনুমোদন করলে ব্যাংক/বিকাশে ট্রান্সফার হবে।

### ১১.১৪ কার্ট ও চেকআউট প্রাইস স্ন্যাপশট আর্কিটেকচার (Cart & Checkout Price Snapshot):
1. **ইউনিফাইড কার্ট মডেল:** কার্টে একই সাথে ডিজিটাল কোর্স, ফিজিক্যাল লেকচার বই এবং এক্সেস এক্সটেনশন যুক্ত হতে পারে। কার্টে কোনো ফিজিক্যাল আইটেম থাকলে ফ্রন্টএন্ড বাধ্যতামূলকভাবে ডেলিভারি ঠিকানা ও কুরিয়ার অপশন গ্রহণ করে।
2. **অপরিবর্তনীয় প্রাইস স্ন্যাপশট (`order_items`):** চেকআউটের মুহূর্তে ব্যাকএন্ড প্রতিটি পণ্যের মূল্য, কুপন ডিসকাউন্ট, ভ্যাট এবং ডেলিভারি চার্জ স্ন্যাপশট আকারে পারসিস্ট করে:
   - `unit_price_at_purchase`
   - `coupon_discount_applied`
   - `tax_amount`
   - `shipping_fee_allocated`
   অর্ডার সম্পন্ন হওয়ার পর ক্যাটালগে কোর্সের মূল্য পরিবর্তন হলেও বা কুপনের মেয়াদ শেষ হলেও প্লেসড অর্ডারের আর্থিক অঙ্কে কোনো বিকৃতি ঘটবে না।

---

## ১২. ডেটাবেস স্কিমা, ৪৩টি লিগেসি টেবিল ও জিরো-ডেটা-লস মাইগ্রেশন আর্কিটেকচার (PostgreSQL 16 & Shadow Auth Migration)

পুরাতন `porasun1_course.sql`-এর ৪৩টি টেবিল আধুনিক ৮টি ডোমেন মডিউলে সম্পূর্ণ ডেটা লস ছাড়া সংরক্ষিত থাকবে:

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

### ১২.১ জিরো-ডেটা-লস মাইগ্রেশন পাইপলাইন (Zero-Data-Loss ETL Architecture):
1. **এক্সট্রাকশন, নর্মালাইজেশন ও টাইপ কনভার্সন:**  
   `porasun1_course.sql`-এর ৪৩টি টেবিলের সমস্ত ডেটা পাইথন মাইগ্রেশন স্ক্রিপ্টের মাধ্যমে PostgreSQL 16-এ রূপান্তরিত হবে। সমস্ত আর্থিক কলাম `decimal(8,2)` থেকে ওভারফ্লো-প্রুফ `NUMERIC(14,2)`-তে রূপান্তরিত হবে। সকল মোবাইল নম্বর আন্তর্জাতিক E.164 ফরম্যাটে (`+8801XXXXXXXXX`) নর্মালাইজ করা হবে।
2. **কাটওভারে বাল্ক Argon2id হ্যাশ-র‍্যাপিং (Bulk Pre-Cutover Hash Wrapping):**  
   লিগেসি ব্যবহারকারীদের পাসওয়ার্ড MD5 / SHA1 অ্যালগরিদমে এনক্রিপ্ট করা থাকায় কাটওভারের সময় ডাটাবেসে কোনো উইক হ্যাশ ওপেন না রাখার জন্য **Bulk Argon2id Wrapping** স্ক্রিপ্ট চালানো হবে:  
   `stored_hash = Argon2id(legacy_md5_hash)`  
   - এর ফলে যেসকল ব্যবহারকারী কখনোই লগইন করবে না, তাদের পাসওয়ার্ডও আধুনিক ক্রিপ্টোগ্রাফিক সুরক্ষার আওতায় চলে আসে এবং ডাটাবেস লিক হলেও কেউ MD5 রেইনবো টেবিল দিয়ে ডিক্রিপ্ট করতে পারবে না।
   - ব্যবহারকারী লগইন করার সময় ব্যাকএন্ড `Argon2id(MD5(raw_password))` দিয়ে মিলিয়ে দেখবে; সঠিক হলে ব্যাকগ্রাউন্ডে স্বয়ংক্রিয়ভাবে সরাসরি `Argon2id(raw_password)` দিয়ে আপডেট করে আধুনিক সিঙ্গেল-লেয়ার হ্যাশে রূপান্তর করবে।
3. **পয়েন্ট-অফ-নো-রিটার্ন ও ফরওয়ার্ড রোলব্যাক পলিসি (Point-of-No-Return Protocol):**  
   নতুন সিস্টেমে কাটওভার সম্পন্ন হওয়ার পর যখনই প্রথম কোনো শিক্ষার্থী পেমেন্ট গেটওয়ে দিয়ে অর্থ পরিশোধ করবে বা লাইভ পরীক্ষা সম্পন্ন করবে, তখনই সিস্টেমে **Point-of-No-Return** কার্যকর হবে। এর পর কোনো টেকনিক্যাল সমস্যা হলে DNS ঘুরিয়ে অন্ধভাবে পুরনো লিগেসি MySQL-এ ফিরে যাওয়া সম্পূর্ণ নিষিদ্ধ (কারণ এতে নতুন শিক্ষার্থীদের প্রদত্ত পেমেন্ট ও এনরোলমেন্ট ডেটা চিরতরে হারিয়ে যাবে)। যেকোনো ক্রাইসিসে সমাধান হবে হটফিক্স, কনটেইনার রোলব্যাক বা ডাটাবেস রেপ্লিকা ফেইলওভারের মাধ্যমে—রিভার্স সিঙ্ক ছাড়া কখনো পুরনো ডেটাবেসে ফেরা হবে না।
4. **এসইও র‍্যাঙ্কিং সুরক্ষায় ৩০১ পার্মানেন্ট রিডাইরেক্ট ম্যাপ (301 SEO Redirect Map):**  
   লিগেসি সাইটের সার্চ ইঞ্জিন র‍্যাঙ্কিং ধরে রাখতে পুরনো সমস্ত URL (যেমন: `/course_details.php?id=123`, `/view_course/slug`) থেকে আধুনিক Next.js রুটে (`/courses/{slug}`) Traefik ও Next.js মিডলওয়্যার স্তরে কঠোর **HTTP 301 Permanent Redirect** কনফিগার করা হবে।
5. **লিগেসি মিডিয়া ফাইল মাইগ্রেশন:**  
   cPanel ডিস্কের `/uploads/` ডিরেক্টরির সমস্ত লেকচার শিট ও মেটেরিয়াল স্বয়ংক্রিয় স্ক্রিপ্ট দিয়ে ক্লাউডফ্লেয়ার R2 বাকেটে স্থানান্তর করা হবে এবং ডাটাবেসের সকল রিলেটিভ পাথ R2 CDN URL-এ আপডেট করা হবে।

---

## ১৩. সোর্স প্রজেক্টের শ্রেষ্ঠ সলিউশনসমূহ (`porasuna_1.1` ও `PORASUNA` থেকে)

1. **Blob URL Document Loading (`URL.createObjectURL`):**  
   Chrome-এর `document.write` পার্সার ব্লকিং ইন্টারভেনশন পরিহার করতে একই অরিজিনে Blob URL তৈরি করে আইফ্রেমে লোড করা হয় (`porasuna_1.1`)।
2. **Paged.js & MathJax Anti-Stall Guard:**  
   গণিত ও সমীকরণ রেন্ডারিং যাতে আটকে না যায় তার জন্য ওয়াচডগ টাইমার এবং রেন্ডারিং সম্পন্ন হলে প্যারেন্ট উইন্ডোতে `postMessage` পাঠানো (`porasuna_1.1`)।
3. **মাল্টি-মোড বিকাশ ইঞ্জিন ও প্রোডাকশন গার্ড:**  
   Mode 1 (টোকেনাইজড এপিআই), Mode 2 (লোকাল স্যান্ডবক্স সিমুলেটর `#e2136e` পপআপ, ওটিপি `123456`, পিন `12121` — `DJANGO_ENV=production`-এ কঠোরভাবে ব্লকড), এবং Mode 3 (ম্যানুয়াল TrxID অনুমোদন) (`porasuna_1.1`)।
4. **সম্পূর্ণ ডাবল-এন্ট্রি অ্যাকাউন্টিং (Gateway Clearing Accounts মডেল — §৯ অনুসারে):**  
   কোর্স বিক্রির সাথে সাথে দুই-ধাপের Clearing মডেল অনুযায়ী জার্নাল তৈরি হয়:
   - **ধাপ ১ — কালেকশন (JV-COL):** `Debit: bKash Clearing Account (Asset)` এবং `Credit: Course Sales Revenue + Credit: Teacher Payable Liability` (প্ল্যাটফর্ম ও শিক্ষকের ভাগ আলাদা সংরক্ষিত)।
   - **ধাপ ২ — সেটেলমেন্ট T+2 (JV-SET):** `Debit: Bank Current Account + Debit: Gateway Fee Expense` এবং `Credit: bKash Clearing Account` (Clearing ব্যালেন্স ৳০.০০-তে রিকনসাইল্ড)।  
   > ⚠️ **Legacy Note:** পূর্ববর্তী `porasuna_1.1`-এ ব্যবহৃত `Accounts Receivable` ও `bKash MFS Asset` মডেলটি নতুন PORASUNA-তে সম্পূর্ণরূপে বাতিল করে §৯-এর ক্লিয়ারিং অ্যাকাউন্টস ইঞ্জিন বাধ্যতামূলক করা হয়েছে।
5. **হাই-কনকারেন্সি এক্সাম ও লিডারবোর্ড:**  
   Redis Sorted Sets (`ZADD`, `ZREVRANGE`) ব্যবহার করে ১ সেকেন্ডের মধ্যে হাজারো শিক্ষার্থীর লাইভ মেরিট ও ওএমআর অ্যানালাইসিস।
6. **মাল্টি-প্ল্যাটফর্ম লাইভ ক্লাস রিমাইন্ডার ও আর্কাইভ:**  
   গুগল মিট, জুম, জিটসি ও ফেসবুক লাইভ ক্লাসের কাউন্টডাউন টাইমার এবং ক্লাস পরবর্তী সিকিউরড রেকর্ডিং আর্কাইভ (`PORASUNA`)।

---

## ১৪. ক্লাউড ডেপ্লয়মেন্ট, লোড টেস্টিং (১০,০০০ কনকারেন্সি) ও হোস্টিং আর্কিটেকচার (Coolify + VPS & Load Testing)

### ১৪.১ বাস্তবসম্মত এসএলএ (SLA), ব্যাকআপ ও ডিজাস্টার রিকভারি (RPO / RTO):
- **বাস্তবসম্মত ৯৯.৫% আপটাইম SLA:** একক VPS হোস্টিংয়ে তাত্ত্বিক ৯৯.৯% দাবি অবাস্তব (যেখানে মাসিক ডাউনটাইম মাত্র ৪৩ মিনিট)। ওএস কার্নেল আপডেট, ডকার রিস্টার্ট ও নেটওয়ার্ক মেইনটেন্যান্স বিবেচনায় প্ল্যাটফর্মের বাস্তবসম্মত এসএলএ **৯৯.৫% আপটাইম**।
- **রিকভারি পয়েন্ট অবজেক্টিভ (RPO = ১ ঘণ্টা):** PostgreSQL-এর কন্টিনিউয়াস **WAL Archiving** সরাসরি ক্লাউডফ্লেয়ার R2 / AWS S3-তে স্ট্রিম হয়। কোনো হার্ডওয়্যার ক্র্যাশে সর্বোচ্চ ১ ঘণ্টার ডেটা লস ঝুঁকি থাকবে।
- **রিকভারি টাইম অবজেক্টিভ (RTO = ২ ঘণ্টা):** স্বয়ংক্রিয় ডকারাইজড ব্যাকআপ ড্রিল এবং Coolify ব্লুপ্রিন্ট স্ক্রিপ্ট ব্যবহার করে সম্পূর্ণ ফ্রেশ একটি VPS-এ ২ ঘণ্টার মধ্যে পুরো সিস্টেম রিস্টোর করার সক্ষমতা নিশ্চিত থাকবে।

```
[GitHub Private Repository (porasuna)]
          │
          ▼ Webhook on Push (main branch)
[Coolify PaaS Controller (Ubuntu 24.04 LTS VPS)]
          │
          ├── [Container 1] Next.js 15 Standalone Node Runtime (Port 3000)
          ├── [Container 2] Django Ninja Uvicorn ASGI Server (Port 8000)
          ├── [Container 3] ARQ Worker Pool 1: High Priority (OTP, Payments & Invoices)
          ├── [Container 4] ARQ Worker Pool 2: Bulk Evaluation (Exams, SMS & CAPI)
          ├── [Container 5] redis-cache: Redis 7 (Port 6379, Volatile Cache & Sessions - volatile-lru)
          ├── [Container 6] redis-exam-state: Redis 7 (Port 6380, Live Exams & Redlocks - noeviction + AOF)
          ├── [Container 7] PostgreSQL 16 Alpine + PgBouncer (Port 5432 / Pooler: 6432 + S3 Backups)
          └── [Reverse Proxy] Traefik (Coolify-managed Reverse Proxy, Auto SSL via Let's Encrypt)
```

### ১৪.১ PWA অফলাইন ও ডিআরএম বাউন্ডারি গার্ড:
- Serwist PWA সার্ভিস ওয়ার্কার অ্যাপ শেল, লেআউট সিএসএস এবং ফ্রি উন্মুক্ত কন্টেন্ট ক্যাশ করবে।
- তবে **সুরক্ষিত নট-ডাউনলোডেবল শিট (`is_downloadable = False`) কখনোই ব্রাউজারের IndexedDB বা CacheStorage-এ সেভ করা যাবে না**; এটি কেবল ট্রানজিয়েন্ট র‍্যাম মেমোরিতে ক্যানভাস রেন্ডার হবে।

### ১৪.২ হাই-কনকারেন্সি লোড টেস্ট আর্কিটেকচার (k6 / Locust ১০,০০০ কনকারেন্সি):
প্ল্যাটফর্ম চালুর পূর্বে Phase 5-এ k6 লোড টেস্টিং স্ক্রিপ্ট দিয়ে প্রোডাকশন সিমুলেশন সম্পন্ন করা হবে:
- **সিমুলেশন প্রোফাইল:** ৩ মিনিটে ১০,০০০ ভার্চুয়াল শিক্ষার্থী পরীক্ষায় যুক্ত হবে (Ramp-up)।
- **লাইভ ট্রাফিক:** শিক্ষার্থীরা প্রতি ক্লিকে ডিবউন্সড রেডিস হ্যাশ অটো-সেভ পাঠাবে।
- **সাবমিশন বার্স্ট:** পরীক্ষার সমাপ্তিতে ১৫ সেকেন্ডের মধ্যে ১০,০০০ জন একসাথে সাবমিট করবে।
- **ইনফ্রাস্ট্রাকচার অপ্টিমাইজেশন:** PostgreSQL-এর পূর্বে **PgBouncer** কানেকশন পুলার সক্রিয় থাকবে (Pool Size: 100 connections), যা থান্ডারিং হার্ডে ডাটাবেস ম্যাক্স কানেকশন এরর রুখে দেয়।
- **স্বীকৃতির মানদণ্ড (Acceptance Criteria):**
  - অটো-সেভ P95 লেটেন্সি < ৫০ মিলিসেকেন্ড।
  - সাবমিশন সমাপ্তির $\le ৩০$ সেকেন্ডের মধ্যে সম্পূর্ণ ১০,০০০ শিক্ষার্থীর খাতা মূল্যায়ন ও Redis Sorted Sets-এ মেধা তালিকা তৈরি হতে হবে।
  - ডাটাবেস কানেকশন পুল ফুল হওয়া বা কোনো ধরনের HTTP 5xx ত্রুটি থাকা যাবে না।


### ১৪.৩ জ্যাঙ্গো এএসজিআই (Django Ninja ASGI) বনাম সিঙ্ক্রোনাস ট্রানজ্যাকশনাল ওআরএম বাউন্ডারি (ASGI vs Sync ORM Boundaries):
1. **এএসজিআই রেসপন্স ও আই/ও বাউন্ডারি:**  
   Django Ninja ASGI ইঞ্জিন Uvicorn-এর ওপর পরিচালিত হয়ে নন-ব্লকিং ক্লায়েন্ট রিকোয়েস্ট পার্সিং, JWT অথেনটিকেশন ডিকোড, রেডিস ক্যাশ লুকআপ এবং সার্ভার-সেন্ট ইভেন্টস (SSE) পরিচালনা করে।
2. **ট্রানজ্যাকশনাল ডোমেন সার্ভিস ও `sync_to_async`:**  
   আর্থিক লেনদেন, ডাবল-এন্ট্রি জার্নাল ভাউচার পোস্টিং, ইনভেন্টরি অ্যালোকেশন এবং পেমেন্ট স্টেট মেশিনের মতো জটিল ACID অপারেশনগুলো কোনো অবস্থাতেই অসংলগ্ন অ্যাসিনক্রোনাস কো-রুটিনের মধ্যে সরাসরি কল করা যাবে না (যা কানেকশন লিকেজ বা রেস কন্ডিশন ঘটাতে পারে)। এই সমস্ত কোর মিউটেশন সার্ভিসকে সিঙ্ক্রোনাস মেথড হিসেবে রাখা হয়েছে এবং ভিউ লেয়ার থেকে কঠোরভাবে **`asgiref.sync.sync_to_async(thread_sensitive=True)`** দিয়ে এক্সিকিউট করা হয়।
3. **PgBouncer ট্রানজ্যাকশন পুলিং মোড ও `CONN_MAX_AGE=0`:**  
   প্রোডাকশনে PgBouncer `POOL_MODE=transaction`-এ পরিচালিত হওয়ায় একাধিক রিকোয়েস্ট একই ডাটাবেস সার্ভার কানেকশন ভাগাভাগি করতে পারে। সেশন স্টেট দূষণ ও কানেকশন স্টারভেশন রোধ করতে জ্যাঙ্গো সেটিংসে **`CONN_MAX_AGE=0`** নির্ধারিত থাকবে, যা প্রতিটি রিকোয়েস্ট শেষে ক্লায়েন্ট কানেকশন বন্ধ করে পুলারের কাছে ফিরিয়ে দেয়।
---

## ১৫. ফ্রন্টএন্ড আর্কিটেকচার (Dynamic-by-Data Frontend Architecture)

### ১৫.১ উদ্দেশ্য ও মূলনীতি

PORASUNA-র ফ্রন্টএন্ড (Next.js 15 App Router) যতটা সম্ভব **ডাইনামিক** হবে। এখানে "ডাইনামিক" মানে: **কোড ডেপ্লয় না করেই অ্যাডমিন প্যানেল থেকে ডেটা বদলে UI বদলানো**। ক্যাম্পেইন, ঈদ-অফার, নতুন ব্যাচ, ব্যানার, মেনু, থিম, টেক্সট বা ফর্ম ফিল্ড বদলাতে ডেভেলপারের দরকার হবে না।

> **সোনালি নিয়ম:** *"ডাইনামিক বাই ডেটা, স্ট্যাটিক বাই কোড — নিরাপত্তা-সংবেদনশীল লজিকের জন্য।"*
> কনটেন্ট, লেআউট, থিম, টেক্সট ও কনফিগ ডেটা থেকে আসবে। কিন্তু অথেনটিকেশন, ডিভাইস-লক, পেমেন্ট, এক্সাম টাইমার/সাবমিট, DRM ও এনটাইটেলমেন্ট সিদ্ধান্ত **কখনোই** CMS-চালিত হবে না। এগুলো কোডে থাকবে এবং রিভিউ-করা ডেপ্লয়ে বদলাবে।

এই বিভাজনের কারণ: CMS-এ একটি ভুল বা আক্রান্ত অ্যাডমিন অ্যাকাউন্ট ব্লকের মাধ্যমে stored-XSS ঢুকিয়ে সব শিক্ষার্থীর সেশন ও পেমেন্ট ফ্লো ঝুঁকিতে ফেলতে পারে। তাই ডাইনামিক সীমানা নিচের ম্যাট্রিক্সে স্পষ্ট করা হলো।

#### ১৫.১.১ ডাইনামিক সীমানা ম্যাট্রিক্স (Dynamic Boundary Matrix)

| উপাদান | ডাইনামিক? | কীভাবে | গার্ডরেইল |
| :--- | :---: | :--- | :--- |
| হোম, ক্যাটাগরি, ল্যান্ডিং পেজের সেকশন | ✅ | Block CMS (§১৫.৪) | স্কিমা-ভ্যালিডেশন, ড্রাফট→পাবলিশ, রোলব্যাক |
| ব্যানার, ঘোষণা, জরুরি অ্যালার্ট, কাউন্টডাউন | ✅ | Remote Config + Block | শিডিউল (from/to), kill-switch |
| থিম টোকেন (রঙ, ফন্ট, radius, স্পেসিং) | ✅ | Theme API (§১৫.৫) | WCAG AA কনট্রাস্ট চেক, মান-ভ্যালিডেশন |
| মেনু, ফুটার, কুইক-লিংক | ✅ | Menu API | লিংক allowlist |
| স্টুডেন্ট/প্যারেন্ট/ইন্সট্রাক্টর ড্যাশবোর্ড উইজেট | ✅ | Widget Registry + role-ভিত্তিক লেআউট | উইজেট allowlist, রোল-চেক সার্ভারে |
| ফর্মের ফিল্ড (প্রোফাইল, ঠিকানা, সার্ভে, Goal Finder) | ✅ আংশিক | JSON Schema ফর্ম (§১৫.৬) | সার্ভারে পুনরায় ভ্যালিডেশন বাধ্যতামূলক |
| মাইক্রোকপি, এরর/সাফল্যের বার্তা, বাংলা/ইংরেজি টেক্সট | ✅ | `ui_strings` (§১৫.৭) | বান্ডেলড ফলব্যাক |
| SEO মেটা, OpenGraph, structured data | ✅ | CMS ফিল্ড | দৈর্ঘ্য/ফরম্যাট ভ্যালিডেশন |
| ফিচার ফ্ল্যাগ ও পেমেন্ট-গেটওয়ে ফ্ল্যাগ | ✅ | Remote Config | `sandbox_sim` প্রোডাকশনে কখনো `true` নয় (সার্ভার-এনফোর্সড) |
| কোর্স/CDP কনটেন্ট (সিলেবাস, শিক্ষক, রিভিউ) | ✅ | ইতোমধ্যে ডেটা-চালিত | — |
| অথেনটিকেশন ও ডিভাইস-লক ফ্লো | ❌ | কোড | রিভিউ-করা ডেপ্লয় |
| পেমেন্ট এক্সিকিউশন (bKash create/execute/query) | ❌ | কোড (সার্ভার) | ক্লায়েন্ট শুধু রিডাইরেক্ট/স্ট্যাটাস দেখায় |
| এক্সাম টাইমার, অটো-সেভ, সাবমিট লজিক | ❌ | কোড | শুধু *ডিউরেশন/নিয়ম* ডেটা থেকে আসে |
| DRM / `is_downloadable` / অ্যান্টি-কপি | ❌ | কোড + সার্ভার-সিদ্ধান্ত | ক্লায়েন্ট-কনফিগে বদলানো যায় না |
| Entitlement (`can_access`) সিদ্ধান্ত | ❌ | সার্ভার | UI শুধু ফলাফল দেখায় |
| CSP ও নিরাপত্তা হেডার | ❌ | কোড/ইনফ্রা | — |

---

### ১৫.২ স্তরভিত্তিক ডাইনামিক আর্কিটেকচার

```mermaid
flowchart TD
    subgraph Authoring ["১. অথরিং: অ্যাডমিন CMS"]
        Editor["Editor: ব্লক, থিম, মেনু, ফ্ল্যাগ, টেক্সট"] --> Draft["Django: ড্রাফট ভার্সন"]
        Draft --> Review{"হাই-রিস্ক পেজ? Checker অনুমোদন"}
        Review --> Published["Published Version (Immutable)"]
    end

    Published -->|"HMAC-signed webhook"| Reval["Next.js: revalidateTag"]
    Published --> UIAPI["Django: /api/v1/ui/* (ETag, Cache-Control)"]

    subgraph Delivery ["২. ডেলিভারি"]
        Reval --> NextCache["Next.js ISR / Data Cache"]
        UIAPI --> NextCache
        NextCache --> CF["Cloudflare: স্ট্যাটিক অ্যাসেট ও নিরাপদ ক্যাশ"]
    end

    subgraph Client ["৩. ক্লায়েন্ট (ব্রাউজার / PWA)"]
        CF --> RSC["Server Components: Block Renderer"]
        RSC --> Registry["Block Registry (type → কম্পোনেন্ট + Zod স্কিমা)"]
        RSC --> Tokens["থিম টোকেন (CSS Variables)"]
        Registry --> Fallback["ব্যর্থ হলে: ব্লক বাদ + লগ, পেজ চালু থাকে"]
        Client_Static["স্ট্যাটিক-কোড মডিউল: Auth, Checkout, Exam, Player, DRM Reader"]
    end

    RemoteCfg["Remote Config: /api/v1/core/config"] --> RSC
    RemoteCfg --> Client_Static
```

| স্তর | কী বদলায় | উৎস | ডেলিভারি |
| :--- | :--- | :--- | :--- |
| L0 | ফিচার ফ্ল্যাগ, মেইনটেন্যান্স, অ্যালার্ট, গেটওয়ে ফ্ল্যাগ | `/api/v1/core/config` | ETag + stale-while-revalidate |
| L1 | থিম টোকেন | `/api/v1/ui/theme` | সার্ভারে CSS ভ্যারিয়েবল হিসেবে ইনজেক্ট (ফ্ল্যাশ ছাড়া) |
| L2 | মেনু, ফুটার | `/api/v1/ui/menus/{name}` | ISR + ট্যাগ রিভ্যালিডেশন |
| L3 | পেজের ব্লক-তালিকা | `/api/v1/ui/pages/{slug}` | ISR + অন-ডিমান্ড রিভ্যালিডেশন |
| L4 | ড্যাশবোর্ড উইজেট লেআউট | `/api/v1/ui/layouts/{role}` | per-user ডেটা স্ট্রিম, লেআউট ক্যাশড |
| L5 | ফর্ম স্কিমা | `/api/v1/ui/forms/{name}` | ক্যাশড, সংস্করণযুক্ত |
| L6 | টেক্সট/মাইক্রোকপি | `/api/v1/ui/strings/{ns}?locale=bn` | বান্ডেল + ডিবি-ওভাররাইড মার্জ |

---

### ১৫.৩ রেন্ডারিং কৌশল (পেজ-ভিত্তিক)

| পেজ / এলাকা | কৌশল | ক্যাশ | নোট |
| :--- | :--- | :--- | :--- |
| হোম, ক্যাটাগরি, ল্যান্ডিং (CMS পেজ) | **ISR** + `[[...slug]]` ক্যাচ-অল | ট্যাগ-ভিত্তিক অন-ডিমান্ড রিভ্যালিডেশন | পাবলিশ করলে সাথে সাথে আপডেট |
| কোর্স ডিটেইল (CDP), ই-বুক | ISR | ট্যাগ `course:{id}` | SEO ও দ্রুত লোড |
| সার্চ/ফিল্টার ফলাফল | SSR + ক্লায়েন্ট ফেচ | সংক্ষিপ্ত | ফ্যাসেট সার্চ ইঞ্জিন থেকে |
| স্টুডেন্ট ড্যাশবোর্ড | Server Components + Suspense স্ট্রিমিং | লেআউট ক্যাশড, ডেটা **no-store** | per-user |
| প্যারেন্ট পোর্টাল | SSR, ডাইনামিক | no-store | সংবেদনশীল ডেটা |
| চেকআউট ও পেমেন্ট স্ট্যাটাস | SSR + ক্লায়েন্ট | no-store | `Idempotency-Key` ক্লায়েন্টে তৈরি |
| ভিডিও প্লেয়ার | Client Component, `dynamic()` ইমপোর্ট | — | লেজি-লোড |
| **এক্সাম রুম** | **Client-only**, ন্যূনতম বান্ডেল | no-store | SSR-এর ওপর নির্ভর নয় (§১৫.৯.১) |
| **DRM রিডার** | Client-only, `dynamic()` | `no-store`, Service Worker বাইপাস | কখনো ক্যাশ হয় না |
| পাবলিক সার্টিফিকেট যাচাই | SSR/ISR (সংক্ষিপ্ত রিভ্যালিডেট) | ছোট TTL | ডেটা সীমিত (§১৫.১১) |
| অ্যাডমিন/ফাইন্যান্স/ইন্সট্রাক্টর প্যানেল | Client-heavy, রুট-ভিত্তিক কোড-স্প্লিট | no-store | পাবলিক বান্ডেলে ঢোকে না |

নিয়ম: Next.js 15-এ `fetch` ডিফল্টে ক্যাশ হয় না। তাই CMS-ডেটা ফেচে স্পষ্টভাবে `next: { revalidate, tags }` দিতে হবে (যাচাই-তালিকা দেখুন)। একক কন্টেইনারে ISR ক্যাশ `.next/cache` ডিরেক্টরিতে থাকে। Coolify-তে সেটি **persistent volume**-এ রাখুন, আর একাধিক রেপ্লিকায় গেলে shared cache handler লাগবে।

---

### ১৫.৪ সার্ভার-ড্রিভেন পেজ বিল্ডার (Block CMS)

#### ১৫.৪.১ ধারণা

প্রতিটি পাবলিক পেজ একটি **ব্লকের ক্রমতালিকা**। প্রতিটি ব্লকের `type` ফ্রন্টএন্ডের **Block Registry**-র একটি কম্পোনেন্টে ম্যাপ হয়। অ্যাডমিন ব্লক যোগ, সরানো, ক্রম বদলানো ও দৃশ্যমানতার নিয়ম ঠিক করে। ফ্রন্টএন্ড শুধু রেন্ডার করে।

**শুরুর ব্লক-তালিকা (প্রস্তাবিত):** `hero`, `announcement_bar`, `countdown_offer`, `category_tiles`, `course_grid` (ফিল্টার-নির্ভর), `featured_course`, `exam_cta` (ফ্রি মডেল টেস্ট), `testimonials`, `teacher_showcase`, `faq`, `rich_text` (স্যানিটাইজড), `video_preview`, `stats_counter`, `goal_finder_cta`, `app_download`।

#### ১৫.৪.২ ডেটা চুক্তি (JSON)

```json
{
  "slug": "home",
  "version": 14,
  "schema_version": 2,
  "locale": "bn",
  "seo": { "title": "...", "description": "...", "og_image": "..." },
  "blocks": [
    {
      "id": "b_01",
      "type": "hero",
      "props": { "headline": "...", "cta": { "label": "...", "href": "/courses" } },
      "visibility": {
        "from": "2026-12-01T00:00:00+06:00",
        "to": "2026-12-31T23:59:59+06:00",
        "audience": ["visitor", "student"],
        "geo": ["BD"],
        "flag": "home_hero_v2"
      }
    }
  ]
}
```

- `visibility.audience` হবে **মোটা সেগমেন্ট** (visitor, student, parent, BD বনাম diaspora)। কখনো per-user নয়, নইলে CDN/ISR ক্যাশ ভেঙে যাবে।
- per-user অংশ ("আপনার চলমান কোর্স") ব্লক নয়, ড্যাশবোর্ড উইজেট (§১৫.৬)।
- `schema_version` সংযোজন-নির্ভর: নতুন প্রপ যোগ হবে, পুরনোটি অন্তত ২ রিলিজ চলবে।

#### ১৫.৪.৩ Block Registry ও রেন্ডারার (সিউডো-কোড)

```tsx
// blocks/registry.ts
import dynamic from "next/dynamic";
export const blockRegistry = {
  hero:        { schema: HeroSchema,       component: dynamic(() => import("./hero/Hero")) },
  course_grid: { schema: CourseGridSchema, component: dynamic(() => import("./course-grid/CourseGrid")) },
  // ... বাকি ব্লক
} as const;

// blocks/BlockRenderer.tsx
export function BlockRenderer({ blocks, ctx }: Props) {
  return blocks.filter((b) => isVisible(b, ctx)).map((b) => {
    const entry = blockRegistry[b.type];
    if (!entry) { reportUnknownBlock(b); return null; }          // অজানা টাইপ: বাদ + লগ
    const parsed = entry.schema.safeParse(b.props);
    if (!parsed.success) { reportInvalidBlock(b, parsed.error); return null; }
    const C = entry.component;
    return <ErrorBoundary key={b.id} fallback={null}><C {...parsed.data} /></ErrorBoundary>;
  });
}
```

গুরুত্বপূর্ণ নিয়ম: **একটি ব্লক ভাঙলে পুরো পেজ ভাঙবে না**। শুধু ওই ব্লক বাদ যাবে আর Sentry-তে লগ হবে। শুধু `blockRegistry`-তে নথিভুক্ত ব্লকই রেন্ডার হবে (allowlist)। CMS থেকে নতুন *কম্পোনেন্ট* তৈরি করা যাবে না, কেবল বিদ্যমান ব্লক সাজানো যাবে। নতুন ব্লক-টাইপ মানে কোডে রিলিজ।

#### ১৫.৪.৫ ওয়ার্কফ্লো: ড্রাফট → প্রিভিউ → পাবলিশ → রোলব্যাক

1. **ড্রাফট:** Editor ব্লক সাজায়। প্রতিটি সেভ একটি অপরিবর্তনীয় ভার্সন (ledger-এর immutability দর্শনের সাথে সামঞ্জস্যপূর্ণ)।
2. **প্রিভিউ:** সাইনড প্রিভিউ-টোকেন + Next.js Draft Mode। ড্রাফট পাবলিক URL-এ দেখা যায় না।
3. **পাবলিশ:** হাই-রিস্ক পেজ (হোম, চেকআউট-সংলগ্ন, থিম, নেভিগেশন)-এর জন্য **দুই-জন নিয়ম** (Maker-Checker)। শিডিউল-পাবলিশও সমর্থিত।
4. **রিভ্যালিডেশন:** পাবলিশ হলে Django HMAC-সাইনড webhook দিয়ে Next.js-কে `revalidateTag("ui:page:home")` ডাকে।
5. **রোলব্যাক:** এক ক্লিকে আগের ভার্সনে ফেরা (নতুন ভার্সন হিসেবে, ইতিহাস মুছে নয়)।
6. **অডিট লগ:** কে, কখন, কোন ভার্সন, কী বদলেছে। এটি সাধারণ অ্যাডমিন-অডিট লগের অংশ।

**কে এডিট করবে (সিদ্ধান্ত বাকি, §১৫.১৬):** বর্তমান ৮ রোলের মধ্যে `ACADEMIC_OPERATOR` কনটেন্ট-ব্লক এডিট করতে পারে, `SUPER_ADMIN` থিম/নেভিগেশন/ফ্ল্যাগ। ক্যাম্পেইন ঘনঘন বদলায়, তাই নবম রোল `MARKETING_EDITOR` (ল্যান্ডিং/ব্যানার, কারিকুলাম ছাড়া) বিবেচনা করুন।

#### ১৫.৪.৬ ব্যাকএন্ড সংযোজন (প্রস্তাবিত টেবিল ও এন্ডপয়েন্ট)

| টেবিল | কাজ |
| :--- | :--- |
| `ui_pages` | স্লাগ, টাইপ, বর্তমান published ভার্সন |
| `ui_page_versions` | অপরিবর্তনীয় ভার্সন (JSONB ব্লক), স্ট্যাটাস, author, approver, scheduled_at |
| `ui_menus` | নাম, আইটেম, ভার্সন |
| `ui_theme_versions` | টোকেন-সেট, স্ট্যাটাস, ভার্সন |
| `ui_strings` | namespace, key, locale, value, ভার্সন |
| `ui_forms` | JSON Schema + uiSchema, ভার্সন |
| `ui_layouts` | রোল-ভিত্তিক ড্যাশবোর্ড উইজেট-তালিকা |
| `feature_flags` | কী, মান, অডিয়েন্স, rollout %, env |
| `ui_experiments` (ঐচ্ছিক, P2) | A/B ভ্যারিয়েন্ট, বন্টন, শুরু/শেষ |
| `admin_audit_log` | সব অ্যাডমিন অ্যাকশন (শুধু UI নয়) |

| এন্ডপয়েন্ট | বিবরণ |
| :--- | :--- |
| `GET /api/v1/ui/pages/{slug}` | পাবলিক, ETag, `locale`/`audience` কোয়েরি |
| `GET /api/v1/ui/theme`, `/menus/{name}`, `/strings/{ns}`, `/forms/{name}` | পাবলিক, ক্যাশযোগ্য |
| `GET /api/v1/core/config` | বিদ্যমান; এই সংস্করণে স্কিমা-ভার্সন ও ETag যোগ |
| `POST /api/v1/admin/ui/pages/{slug}/drafts` | ড্রাফট সেভ |
| `POST /api/v1/admin/ui/pages/{slug}/publish` | পাবলিশ (Checker-নিয়ম প্রযোজ্য) |
| `POST /api/v1/admin/ui/pages/{slug}/rollback` | রোলব্যাক |
| `POST /api/v1/admin/ui/preview-token` | সাইনড প্রিভিউ টোকেন |

**CMS: নিজস্ব না হেডলেস?** প্রস্তাব: Django-র মধ্যেই হালকা Block CMS। কারণ একই Postgres, একই RBAC, একই অডিট, একই অথেনটিকেশন, আর নতুন কোনো আক্রমণ-তল নেই। হেডলেস CMS (Strapi/Payload/Directus) দ্রুত শুরু দেয়, কিন্তু আলাদা লগইন, আলাদা পারমিশন, আলাদা সার্ভার ও আলাদা ব্যাকআপ আনে।

---

### ১৫.৫ ডাইনামিক ডিজাইন টোকেন ও থিম

- Tailwind v4-এর CSS-ভ্যারিয়েবল ভিত্তিক থিমিং ব্যবহার হবে। রঙ, radius, spacing, ফন্ট-ফ্যামিলি, শ্যাডো, সবই **টোকেন**। কম্পোনেন্ট কখনো hex কোড হার্ডকোড করবে না।
- Root Layout (Server Component) থিম API থেকে টোকেন এনে `<style>`-এ CSS ভ্যারিয়েবল হিসেবে বসায়। ক্লায়েন্টে বসালে দেখা যায় প্রথমে ডিফল্ট রঙ, পরে বদলে যায় (flash), তাই সার্ভারেই।
- **ভ্যালিডেশন:** টোকেনের মান কঠোর regex/allowlist দিয়ে পাস (রঙ, দৈর্ঘ্য ইউনিট, ফন্ট allowlist)। CSS ইনজেকশন ঠেকাতে কোনো ফ্রি-টেক্সট CSS নয়।
- **অ্যাক্সেসিবিলিটি গেট:** পাবলিশের সময় টেক্সট/ব্যাকগ্রাউন্ড কনট্রাস্ট (WCAG AA) স্বয়ংক্রিয় যাচাই। ব্যর্থ হলে পাবলিশ ব্লকড।
- **ডার্ক/লাইট:** দুই সেট টোকেন; `prefers-color-scheme` ও ব্যবহারকারীর পছন্দ।
- **মৌসুমি/ক্যাম্পেইন থিম:** শিডিউল করা থিম-ভার্সন (যেমন ঈদ) এবং সময়ান্তে স্বয়ংক্রিয় ফেরা।

```tsx
// app/layout.tsx (Server Component, সিউডো-কোড)
const theme = await getTheme(); // fetch(..., { next: { revalidate: 300, tags: ["ui:theme"] } })
const css = tokensToCss(validateTokens(theme)); // কঠোর ভ্যালিডেশন
// CSP nonce সহ <style nonce={nonce}>{css}</style>
```

**বাংলা ফন্ট:** Hind Siliguri সেলফ-হোস্টেড (`next/font`), বাংলা + ল্যাটিন সাবসেট, `display: swap`, ওজন সীমিত। ফন্ট ব্যর্থ হলে সিস্টেম বাংলা ফন্টে ফলব্যাক।

---

### ১৫.৬ ডাইনামিক নেভিগেশন, ড্যাশবোর্ড উইজেট ও ফর্ম

#### ১৫.৬.১ নেভিগেশন

হেডার, ফুটার ও মোবাইল-মেনু `ui_menus` থেকে। আইটেমের লক্ষ্য হবে অভ্যন্তরীণ পাথ অথবা allowlist-করা ডোমেইন (ওপেন-রিডাইরেক্ট প্রতিরোধ)। রোল-ভিত্তিক মেনু-আইটেম **শুধু দেখানো/লুকানো**র জন্য, প্রকৃত অ্যাক্সেস সবসময় সার্ভারে যাচাই।

#### ১৫.৬.২ ড্যাশবোর্ড উইজেট রেজিস্ট্রি

স্টুডেন্ট ড্যাশবোর্ড (PRD Module 3) হবে উইজেটের সমষ্টি, যেমন `continue_learning`, `upcoming_live_classes`, `pending_homework_exams`, `recent_results`, `my_devices`, `installment_due`, `streak`। রোল-ভিত্তিক ডিফল্ট লেআউট `ui_layouts` থেকে আসে। ব্যবহারকারী চাইলে উইজেট সাজাতে/লুকাতে পারবে (ব্যক্তিগত পছন্দ আলাদা সংরক্ষিত)। প্রতিটি উইজেট নিজের ডেটা আলাদা Suspense-এ আনে, ফলে ধীর উইজেট বাকিটা আটকায় না। প্যারেন্ট ও ইন্সট্রাক্টর ড্যাশবোর্ডেও একই কাঠামো।

#### ১৫.৬.৩ JSON-Schema ফর্ম ইঞ্জিন

| ব্যবহার | উদাহরণ |
| :--- | :--- |
| প্রোফাইল ও রেজিস্ট্রেশন | শ্রেণি, প্রতিষ্ঠান, অভিভাবকের নম্বর (যাচাই-সহ, §আরেকটি সেকশনে প্যারেন্ট-লিংক) |
| চেকআউট ঠিকানা (ফিজিক্যাল বই) | জেলা, থানা, ঠিকানা |
| সার্ভে ও ফিডব্যাক | কোর্স শেষে রেটিং/মন্তব্য |
| অথরিং ফর্ম | কোর্স, ব্যাচ, কুপন, এক্সাম সেটিংস |
| **Goal-Based Course Finder (PRD §৬.২)** | প্রশ্নমালা ও শাখা-নিয়ম ডেটা হিসেবে; অ্যাডমিন প্রশ্ন বদলাতে পারে |

নিয়ম: ফর্ম-রেন্ডার ডাইনামিক, কিন্তু **সার্ভার সবসময় নিজে ভ্যালিডেট করে**। ক্লায়েন্ট-স্কিমা কেবল UX-এর জন্য। **পেমেন্ট ও লগইন ফর্মের ফিল্ড ডাইনামিক নয়।** এগুলো কোডে। Zod/JSON-Schema থেকে ক্লায়েন্ট ভ্যালিডেশন তৈরি হবে, আর ফর্ম-স্কিমা `schema_version` মানবে।

---

### ১৫.৭ ইন্টারন্যাশনালাইজেশন (i18n) ও ডাইনামিক টেক্সট

- **ভাষা:** বাংলা প্রাথমিক, ইংরেজি দ্বিতীয়। ফলব্যাক চেইন: `bn → en`।
- **লাইব্রেরি:** App Router-সামঞ্জস্যপূর্ণ i18n (যেমন `next-intl`), ICU message format। স্ট্রিং জোড়া দেওয়া (concatenation) নিষিদ্ধ, যাতে বাক্যগঠন বদলালে সমস্যা না হয়।
- **ডাইনামিক টেক্সট:** বান্ডেলড JSON হলো ভিত্তি (সবসময় বিল্ডে থাকে)। `ui_strings` ডিবি-ওভাররাইড তার ওপর মার্জ হয়। অ্যাডমিন ডেপ্লয় ছাড়াই মাইক্রোকপি বদলাতে পারে। ডিবি-সোর্স ব্যর্থ হলে বান্ডেলেই চলে।
- **ফরম্যাটিং:** বাংলা অঙ্ক, তারিখ, সংখ্যা ও মুদ্রা (৳) `Intl` API দিয়ে (`bn-BD`)। ডিফল্ট টাইমজোন `Asia/Dhaka`, প্রবাসী ব্যবহারকারীর জন্য ডিভাইস/প্রোফাইল টাইমজোন, লাইভ ক্লাসের সময় স্থানীয় সময়ে দেখানো।
- **টেক্সট দৈর্ঘ্য:** বাংলা টেক্সট ইংরেজির চেয়ে বেশি জায়গা নিতে পারে, তাই UI ফিক্সড-উইডথ ধরে ডিজাইন করা যাবে না।
- **সার্চ:** Postgres FTS-এ বাংলা stemmer নেই। ফ্যাসেট/টেক্সট সার্চের জন্য `pg_trgm` বা Meilisearch/Typesense (বিশ্লেষণ বাকি)।

---

### ১৫.৮ Next.js ↔ Django ইন্টিগ্রেশন ও অথেনটিকেশন প্রবাহ

#### ১৫.৮.১ ট্রাফিক ও সীমানা

- **একই-অরিজিন পাথ-রাউটিং ও পাথ কলিশন প্রতিরোধ:**  
  Traefik এজ প্রক্সির মাধ্যমে রুট বিভাজন স্পষ্ট করা হয়েছে যাতে Next.js এবং Django এপিআই-এর মধ্যে কোনো সংঘাত না ঘটে:
  - `api.porasuna.com` অথবা `porasuna.com/api/v1/*`, `porasuna.com/admin/*`, `porasuna.com/django-static/*` সরাসরি Django Ninja ASGI কন্টেইনারে (`porasuna_api:8000`) রাউট হয় (Priority: 10)।
  - `porasuna.com/`-এর অন্যান্য সমস্ত রুট এবং ফ্রন্টএন্ডের নিজস্ব অভ্যন্তরীণ এপিআই পাথ—যেমন ISR ক্যাশ রিভ্যালিডেশনের জন্য **`porasuna.com/api/revalidate`**—সরাসরি Next.js কন্টেইনারে (`porasuna_web:3000`) রাউট হয় (Priority: 1)। এতে জ্যাঙ্গো দ্বারা Next.js রুট শ্যাডো হওয়ার কোনো সুযোগ থাকে না।
- **SSR থেকে Django:** Server Components অভ্যন্তরীণ ডকার-নেটওয়ার্কে (`http://django:8000`) ডাকে। ইউজার কুকি ফরওয়ার্ড হয় শুধু প্রয়োজনীয় রুটে। ইউজার-নির্দিষ্ট রেসপন্স কখনো shared cache-এ ঢোকে না (`no-store`)।
- **টাইপ-সেফ API ক্লায়েন্ট:** Django Ninja-র OpenAPI স্কিমা থেকে TypeScript ক্লায়েন্ট জেনারেট (CI-তে)। একই স্কিমা থেকে Flutter-এর জন্য Dart ক্লায়েন্টও। স্কিমা ডিফ ভাঙলে CI ব্যর্থ।
- **ডেটা ফেচিং:** পাবলিক ও SEO ডেটা Server Components-এ। ইন্টারঅ্যাকটিভ ডেটা ক্লায়েন্ট-কুয়েরি লাইব্রেরিতে (যেমন TanStack Query), স্পষ্ট ক্যাশ-কী ও ইনভ্যালিডেশন নিয়ম সহ।

#### ১৫.৮.২ অথেনটিকেশন (ওয়েব)

- `HttpOnly + Secure + SameSite=Lax` সেশন কুকি। টোকেন কখনো `localStorage`-এ নয়।
- মিউটেটিং রিকোয়েস্টে CSRF-সুরক্ষা (হেডার-টোকেন বা double-submit)। `Idempotency-Key` চেকআউটে।
- **৩য় ডিভাইসের 409 ফ্লো:** `pending_login_token` শুধু **ইন-মেমোরি** থাকবে (সংরক্ষিত স্টোরেজে নয়), ৫ মিনিটে শেষ। UI ডিভাইস-তালিকা দেখিয়ে "কোনটি সরাবেন" জিজ্ঞেস করে। টোকেন একবার-ব্যবহারযোগ্য রাখুন।
- **ডিভাইস শনাক্তকরণ:** ক্লায়েন্ট UUID (সংরক্ষিত) + ফিঙ্গারপ্রিন্ট সহায়ক সংকেত। শুধু Canvas-হ্যাশের ওপর নির্ভর নয়, কারণ ব্রাউজার আপডেটে বদলে ভুয়া লকআউট হয়। এটি সার্ভার-পক্ষের সিদ্ধান্তের সাথে সমন্বয় করুন।
- **সেশন বাতিল:** ডিভাইস সোয়াপ/অ্যাডমিন রিসেটের পর পুরনো ডিভাইস পরের রিকোয়েস্টে 401/403 পেয়ে স্বয়ংক্রিয়ভাবে লগইন-পেজে যাবে।

---

### ১৫.৯ রিয়েল-টাইম ও সুরক্ষিত ক্লায়েন্ট মডিউল (স্ট্যাটিক-কোড অঞ্চল)

এই মডিউলগুলো ডাইনামিক-সীমানার **বাইরে**। এখানে ডেটা শুধু নিয়ম/কনফিগ জোগায়।

#### ১৫.৯.১ এক্সাম ক্লায়েন্ট

```mermaid
flowchart TD
    Boot["বুট: সার্ভার-সময় নমুনা + RTT সংশোধন"] --> Timer["টাইমার: performance.now() + অফসেট"]
    Click["উত্তর ক্লিক"] --> Local["লোকাল স্টেট ও IndexedDB (লেখা-সাথে-সাথে)"]
    Local --> Queue["প্রেরণ কিউ: ডিবাউন্স, পুনঃচেষ্টা, জিটারসহ ব্যাকঅফ"]
    Queue -->|"HSET (idempotent)"| Redis["Redis হ্যাশ"]
    Timer --> Submit["সময় শেষ / ম্যানুয়াল সাবমিট"]
    Submit --> Full["পুরো উত্তর-ম্যাপ সহ ফাইনাল সাবমিট"]
    Full --> Ack["202 Accepted → ফলাফলের জন্য SSE/পোলিং"]
    Hide["ট্যাব লুকানো / পেজ বন্ধ"] --> Beacon["sendBeacon: অপ্রেরিত উত্তর ফ্লাশ"]
```

নিয়মাবলি:

1. **টাইমার:** `Date.now()` নয়, কারণ ডিভাইসের ঘড়ি বদলানো যায়। সূত্র:
   ```ts
   const sendAt = performance.now();
   const { server_time_ms, ends_at_ms } = await api.get(`/exams/${id}/time`);
   const rtt = performance.now() - sendAt;
   const serverNow = server_time_ms + rtt / 2;   // RTT-সংশোধিত সার্ভার-সময়
   const anchor = performance.now();
   const remainingMs = () => ends_at_ms - (serverNow + (performance.now() - anchor));
   ```
   প্রতি ~৬০ সেকেন্ডে এবং ট্যাব ফিরে এলে পুনঃসিঙ্ক। শেষ-সময় সার্ভারে নির্ধারিত, ক্লায়েন্টের টাইমার শুধু প্রদর্শন।
2. **উত্তর সংরক্ষণ:** প্রতিটি ক্লিকে অপটিমিস্টিক UI + লোকাল সংরক্ষণ + কিউ। প্রতিটি রিকোয়েস্টে `question_id` ও `client_seq` (idempotent)। নেটওয়ার্ক গেলে "অফলাইন" সূচক, ফিরলে কিউ ফ্লাশ।
3. **ফাইনাল সাবমিটে পুরো উত্তর-ম্যাপ:** সাবমিটের পেলোডে সব উত্তর। ফলে Redis হ্যাশ শুধু ক্র্যাশ-রিকভারি, ফলাফলের একমাত্র উৎস নয়। এটি Redis AOF-এর ১-সেকেন্ড ঝুঁকিকে অকার্যকর করে।
4. **সাবমিট-বার্স্ট:** ক্লায়েন্টে র‍্যান্ডম 0–2s জিটার (ম্যানুয়াল সাবমিটে নয়, শুধু স্বয়ংক্রিয় সময়-শেষে) এবং `202` পেলে "জমা হয়েছে, ফলাফল প্রস্তুত হলে জানানো হবে" দেখানো।
5. **আচরণ-সংকেত:** ট্যাব-সুইচ, ফুলস্ক্রিন-বহির্গমন লগ করে সার্ভারে (নরম সংকেত, শিক্ষকের জন্য ফ্ল্যাগ)। স্বয়ংক্রিয় শাস্তি নয়।
6. **প্রশ্ন/অপশন র‍্যান্ডমাইজেশন সার্ভারে** (শিক্ষার্থী-ভিত্তিক seed); ক্লায়েন্ট শুধু পাওয়া ক্রম দেখায়।
7. **গণিত রেন্ডারিং:** MathJax শুধু এক্সাম/প্রশ্ন পেজে লেজি-লোড (Anti-Stall গার্ড সহ)। লো-এন্ড ফোনের CPU বাঁচাতে প্রশ্ন পাবলিশের সময় LaTeX → SVG/HTML সার্ভারে প্রি-রেন্ডার করে CDN-এ রাখা বিবেচনা করুন (প্রস্তাব, যাচাই বাকি)।
8. **লাইভ আপডেট (SSE):** `EventSource` অটো-রিকানেক্ট; সার্ভার প্রতি ১৫–৩০ সেকেন্ডে হার্টবিট (প্রক্সি/Cloudflare idle টাইমআউটের কারণে); ব্যর্থ হলে ব্যাকঅফ+জিটারসহ পোলিংয়ে ফলব্যাক। ১০,০০০ কনকারেন্ট কানেকশনের ফাইল-ডেস্ক্রিপ্টর সীমা ইনফ্রাতে যাচাই।

#### ১৫.৯.২ ভিডিও প্লেয়ার (Provider Adapter প্যাটার্ন)

```ts
interface VideoProvider {
  load(src: PlaybackSource): Promise<void>;
  play(): void; pause(): void; seek(sec: number): void;
  setRate(r: number): void; setQuality(q: string): void;
  getCurrentTime(): number; getDuration(): number;
  on(event: "timeupdate" | "ended" | "error" | "buffering", cb: Function): void;
  destroy(): void;
}
// অ্যাডাপ্টার: YouTubeProvider (IFrame API), BunnyHlsProvider (hls.js), DriveProvider, Mp4Provider
```

- UI, শিল্ড-ওভারলে, কীবোর্ড শর্টকাট ও প্রগ্রেস লজিক **একটি**; সোর্স-ভেদে শুধু অ্যাডাপ্টার বদলায়। নতুন সোর্স যোগ মানে নতুন অ্যাডাপ্টার।
- **প্রগ্রেস:** PRD-র ৫-সেকেন্ড স্যাম্পলিং ক্লায়েন্টে থাকবে, কিন্তু নেটওয়ার্কে পাঠানো হবে **ব্যাচ করে** (যেমন ১৫–৩০ সেকেন্ডে, সাথে pause/`pagehide`-এ ফ্লাশ)। এতে ১০,০০০ জনে ~২,০০০ রাইট/সেকেন্ডের চাপ কমে। (এটি PRD-র সাথে মিলিয়ে নেওয়ার প্রস্তাব।)
- **ইউনিক-ওয়াচড-সেকেন্ড:** শুধু শেষ অবস্থান নয়, দেখা অংশের রেঞ্জ সংরক্ষণ। এটি ১৫%-রিফান্ড গেট ও সার্টিফিকেট-সম্পন্নতার ভিত্তি।
- শিল্ড ও অ্যান্টি-ক্লিক সংক্রান্ত সৎ নিরাপত্তা-সীমা §২.১(৫) ডিসক্লেইমার অনুযায়ী।

#### ১৫.৯.৩ DRM ক্যানভাস রিডার

- Client-only রুট; PDF.js ও worker `dynamic()` ইমপোর্ট।
- পেজ-বাই-পেজ ফেচ, প্রতিটির জন্য স্বল্পমেয়াদি টোকেন (একসাথে পুরো ফাইল নয়)। রেসপন্সে `Cache-Control: no-store`; **Service Worker এই রুট বাইপাস** করে; IndexedDB/CacheStorage-এ কিছু রাখা যাবে না (§১২.১ PWA গার্ড)।
- `beforeprint`/`visibilitychange` DOM-ওয়াইপ, `user-select: none` ইত্যাদি **কোডে স্থির**, কনফিগ থেকে বন্ধ করা যায় না।
- **অ্যাক্সেসিবিলিটি:** `user-select: none` স্ক্রিন-রিডার ও সহায়ক প্রযুক্তিকে প্রভাবিত করে। DRM-সুরক্ষিত শিটের জন্য অ্যাক্সেসিবিলিটি-নীতি আগেই ঠিক করুন (সিদ্ধান্ত বাকি)।

#### ১৫.৯.৪ iframe/এমবেড সীমানা (Jitsi, প্লেয়ার, অ্যাডমিন-আপলোড HTML)

- `<iframe sandbox>` ব্যবহার, `allow-same-origin` ছাড়া যেখানে সম্ভব। অ্যাডমিন-আপলোড করা HTML **আলাদা, কুকিহীন ডোমেইন** (যেমন `content.porasuna-usercontent.com`) থেকে সার্ভ করুন, মূল অ্যাপের একই origin-এ Blob URL দিয়ে নয়। এটি §১৩(১)-এর Blob URL পদ্ধতির নিরাপত্তা-সংশোধনী।
- Jitsi/ইউটিউব ইত্যাদির এমবেড শুধু allowlist-করা ডোমেইন থেকে (CSP `frame-src`)।
- iframe ↔ পেরেন্ট যোগাযোগ `postMessage`-এ, `origin` ও `schema` যাচাই সহ।

---

### ১৫.১০ পারফরম্যান্স বাজেট ও লো-ব্যান্ডউইথ

লক্ষ্য ডিভাইস: মিড/লো-এন্ড অ্যান্ড্রয়েড, ৪জি/ধীর ৩জি। এই সংখ্যাগুলো **প্রাথমিক লক্ষ্য**; মাপার পর ক্যালিব্রেট করুন।

| মেট্রিক | লক্ষ্য (পাবলিক পেজ) | লক্ষ্য (এক্সাম রুম) |
| :--- | :--- | :--- |
| LCP (৪জি, মিড-রেঞ্জ ফোন) | ≤ ২.৫ সেকেন্ড | ≤ ৩ সেকেন্ড |
| INP | ≤ ২০০ মিলিসেকেন্ড | ≤ ১০০ মিলিসেকেন্ড (উত্তর ক্লিক) |
| CLS | ≤ ০.১ | ≤ ০.০৫ |
| প্রাথমিক JS (gzip) | বাজেট নির্ধারণ করে CI-তে এনফোর্স (শুরুর প্রস্তাব ≈ ১৭০ KB) | ন্যূনতম; সম্ভাব্য সবচেয়ে ছোট বান্ডেল |

কৌশল:
- ব্লক-কম্পোনেন্ট **লেজি**; পেজে যে ব্লক আছে শুধু সেটিরই কোড লোড। অ্যাডমিন/ফাইন্যান্স কোড পাবলিক বান্ডেলে নয়।
- ছবি: `next/image` বা CDN ট্রান্সফর্ম, AVIF/WebP, সঠিক সাইজ, lazy; hero ছবি `priority`।
- **ডেটা-সেভার মোড:** ব্যবহারকারীর টগল (এবং যেখানে সমর্থিত `Save-Data` ক্লায়েন্ট হিন্ট): কম মানের ছবি, অটোপ্লে বন্ধ, ডিফল্ট ভিডিও কোয়ালিটি কম, অ্যানিমেশন কম।
- থার্ড-পার্টি স্ক্রিপ্ট (Pixel, GA4) পেজ ইন্টার‍্যাক্টিভ হওয়ার পর (`afterInteractive`/`lazyOnload`), সম্মতি-ব্যানারের পর।
- CI গেট: Lighthouse CI + bundle-size চেক; বাজেট ভাঙলে PR ব্লকড।
- RUM: `web-vitals` ফিল্ড-ডেটা ব্যাকএন্ড/GA4-তে।

---

### ১৫.১১ ফ্রন্টএন্ড নিরাপত্তা

1. **রুট-অ্যাওয়ার ডুয়াল কনটেন্ট সিকিউরিটি পলিসি (Route-Aware Dual CSP):**  
   Next.js 15 App Router-এ প্রতি রিকোয়েস্টে ননস (Nonce) জেনারেট করতে `headers()` রিড করলে পেজের স্ট্যাটিক ক্যাশিং ও ISR নষ্ট হয়ে ফুল SSR ডাইনামিক হয়ে যায়। তাই উচ্চ পারফরম্যান্স ও সর্বোচ্চ নিরাপত্তা নিশ্চিত করতে রুট-ভিত্তিক দ্বৈত CSP নীতি প্রয়োগ করা হয়েছে:
   - **পাবলিক স্ট্যাটিক ও ISR পেজ (`/`, `/courses/*`, `/blog/*`):** হ্যাশ-ভিত্তিক CSP (`script-src 'self' 'sha256-...' https:; style-src 'self' 'unsafe-inline'`) ব্যবহৃত হয়। এতে কোনো ডাইনামিক রিকোয়েস্ট ননস ছাড়াই এজ ক্যাশিং ও ISR (`revalidate: 300`) সম্পূর্ণ ১০০% কার্যকর থাকে এবং সার্ভার মেমোরির ওপর অতিরিক্ত লোড পড়ে না।
   - **ডাইনামিক ও অথেনটিকেটেড পেজ (`/dashboard/*`, `/checkout/*`, `/learn/*`, `/admin/*`):** Next.js মিডলওয়্যার দ্বারা প্রতি রিকোয়েস্টে ক্রিপ্টোগ্রাফিক ননস ইনজেক্ট করা হয় (`script-src 'nonce-<random>' 'strict-dynamic'`), যা শিক্ষার্থী সেশন ও পেমেন্ট পেজকে ক্রস-সাইট স্ক্রিপ্টিং (XSS) থেকে সর্বোচ্চ সুরক্ষা প্রদান করে।
2. **রিচ টেক্সট:** সার্ভারে স্যানিটাইজ (allowlist ট্যাগ/অ্যাট্রিবিউট) এবং ক্লায়েন্টে দ্বিতীয় স্তর (যেমন DOMPurify)। `dangerouslySetInnerHTML` শুধু একটি কেন্দ্রীয় `SafeHtml` কম্পোনেন্টে।
3. **লিংক/CTA:** অভ্যন্তরীণ পাথ অথবা allowlist-করা ডোমেইন; UTM/`ref` সংরক্ষণ।
4. **CMS-ইনপুট অবিশ্বস্ত:** অ্যাডমিন-ডেটাকেও ইউজার-ইনপুটের মতো ভ্যালিডেট। পাবলিক এন্ডপয়েন্টে রেট-লিমিট, অ্যাডমিন এন্ডপয়েন্টে MFA/শক্ত সেশন ও অডিট।
5. **সার্টিফিকেট পাবলিক পেজ:** সীমিত তথ্য, দীর্ঘ random ID, রেট-লিমিট, নাবালকের জন্য "পাবলিক দেখানো বন্ধ" অপশন।
6. **কনসেন্ট:** Pixel/GA4 কনসেন্ট-ব্যানারের পর (প্রবাসী ব্যবহারকারী, GDPR-ধরনের নিয়ম বিবেচনা)।
7. **সিক্রেট:** কোনো সিক্রেট/টোকেন `NEXT_PUBLIC_*`-এ নয়।

#### ১৫.১১.১ ট্র্যাকিং ও অ্যাট্রিবিউশন (ক্লায়েন্ট-পক্ষ)

- **`event_id`:** সার্ভার অর্ডার তৈরির সময় `order.uuid` ক্লায়েন্টকে পাঠায়। ক্লায়েন্ট Pixel `Purchase`-এ সেটিই ব্যবহার করে, ফলে ডিডুপ্লিকেশন নির্ভরযোগ্য।
- **`fbp`/`fbc`, UTM, `ref`:** মিডলওয়্যার/সার্ভার থেকে ফার্স্ট-পার্টি কুকিতে ধরে চেকআউটে ব্যাকএন্ডে পাঠানো (CAPI match quality)। যতদূর জানি, Safari-র ITP ক্লায়েন্ট-সেট কুকির মেয়াদ সীমিত করে, তাই সার্ভার-সেট কুকি পছন্দনীয় (যাচাই বাকি)।
- ইভেন্ট শুধু `Purchase` নয়: `ViewContent`, `AddToCart`, `InitiateCheckout`, `Lead` ইত্যাদিও।

---

### ১৫.১২ রেজিলিয়েন্স, ফলব্যাক ও অবজার্ভেবিলিটি

ডাইনামিক সিস্টেমের সবচেয়ে বড় ঝুঁকি: কনফিগ/CMS ডাউন বা ভুল হলে পুরো সাইট ভাঙা। তাই:

| ঝুঁকি | প্রতিরোধ |
| :--- | :--- |
| CMS/API ডাউন | বিল্ডে বান্ডেলড "last-known-good" ফলব্যাক ও ISR-এর stale কপি; সময়সীমা (যেমন ≈ ৮০০ms) পেরোলে ফলব্যাক |
| ভুল/ভাঙা ব্লক | Zod ভ্যালিডেশন + ErrorBoundary; শুধু ওই ব্লক বাদ |
| ভুল থিম | WCAG/মান-গেট; রোলব্যাক; ফলব্যাক থিম |
| ভুল ফ্ল্যাগ | ফ্ল্যাগের কঠিন ডিফল্ট ("বন্ধ"), kill-switch, এনভায়রনমেন্ট-গার্ড |
| ক্রিটিক্যাল পাথ (লগইন, পেমেন্ট, এক্সাম) | কনফিগ-লোডের ওপর **ব্লকিং নির্ভরতা নেই** |
| পুরনো অ্যাপ-ক্লায়েন্ট | ক্লায়েন্ট `X-Client: web/1.x` / `app/2.x` পাঠায়; সার্ভার অসমর্থিত ব্লক ছেঁকে দেয়; ন্যূনতম অ্যাপ ভার্সন remote config-এ |

অবজার্ভেবিলিটি: Sentry (ব্রাউজার, সোর্স-ম্যাপ সহ), অজানা/অবৈধ ব্লকের কাউন্টার, ফ্ল্যাগ-এক্সপোজার লগ, CSP-রিপোর্ট, web-vitals RUM, ডেপ্লয়-ও-পাবলিশ ঘটনার টাইমলাইন (কখন কনটেন্ট বদলাল আর কখন এরর বাড়ল, মিলিয়ে দেখতে)।

---

### ১৫.১৩ টেস্টিং ও CI গেট

| স্তর | টুল (প্রস্তাব) | কী যাচাই |
| :--- | :--- | :--- |
| ব্লক কন্ট্রাক্ট | Storybook + স্কিমা-ফিক্সচার | প্রতিটি ব্লক সব `schema_version`-এ রেন্ডার হয় |
| API কন্ট্রাক্ট | OpenAPI ডিফ | ব্রেকিং চেঞ্জ ধরা |
| E2E ক্রিটিক্যাল ফ্লো | Playwright | ৩য় ডিভাইস 409 ফ্লো, চেকআউট (সব bKash মোড), এক্সাম সাবমিট ও অফলাইন-রিকভারি, DRM রিডার-সীমা |
| পারফরম্যান্স | Lighthouse CI, bundle-size | বাজেট |
| অ্যাক্সেসিবিলিটি | axe | WCAG AA |
| লোড | k6/Locust | ক্লায়েন্ট-আচরণ সহ (প্রতি-ক্লিক সেভ, ৩ মিনিট র‍্যাম্প, ১৫ সেকেন্ড বার্স্ট) |
| ভিজ্যুয়াল রিগ্রেশন | স্ন্যাপশট | থিম-পরিবর্তন প্রভাব |

---

### ১৫.১৪ প্রস্তাবিত ফোল্ডার কাঠামো

```
apps/web/
├─ app/
│  ├─ (public)/[[...slug]]/page.tsx     # CMS-চালিত ক্যাচ-অল (SDUI)
│  ├─ (auth)/                           # লগইন, রেজিস্ট্রেশন, OTP
│  ├─ (student)/dashboard/              # উইজেট-ভিত্তিক
│  ├─ (parent)/                         # রিড-অনলি পোর্টাল
│  ├─ (instructor)/  (admin)/           # আলাদা বান্ডেল
│  ├─ exam/[id]/                        # client-only, ন্যূনতম বান্ডেল
│  └─ api/revalidate/route.ts           # HMAC-যাচাইকৃত রিভ্যালিডেশন
├─ blocks/                              # registry.ts + প্রতিটি ব্লক ও স্কিমা
├─ widgets/                             # ড্যাশবোর্ড উইজেট রেজিস্ট্রি
├─ features/                            # player/, drm-reader/, exam/, checkout/
├─ lib/                                 # api (জেনারেটেড), config, i18n, tracking, theme
└─ styles/                              # টোকেন-ভিত্তিক বেস স্টাইল
packages/ (ঐচ্ছিক মনোরেপো)             # schemas (Zod/JSON Schema), api-client, ui
```

---

### ১৫.১৫ Flutter (ভবিষ্যৎ) সামঞ্জস্য

- ব্লক ও ফর্ম JSON ভাষা-নিরপেক্ষ। একই `/api/v1/ui/*` Flutter অ্যাপ ব্যবহার করতে পারে, তাতে একটি **নেটিভ ব্লক-রেজিস্ট্রি** লাগবে (ফ্রন্টএন্ডের মতো)।
- অসমর্থিত ব্লক ছেঁকে দেওয়ার জন্য ক্লায়েন্ট-সক্ষমতা হেডার (§১৫.১২)।
- "ব্যাকএন্ডের এক লাইনও বদলাতে হবে না" দাবিটি (§১৫ কনক্লুশন ১২) **UI/কনফিগ স্তরে আংশিক সত্য**। মোবাইলে push-টোকেন নিবন্ধন, ডিপ-লিংক, রিফ্রেশ-টোকেন ঘূর্ণন, ভার্সন গেটিং এবং অ্যাপ-স্টোর নীতি (বিশেষত iOS-এ ডিজিটাল কনটেন্ট কেনা) আলাদা কাজ আনে; দাবিটি নরম করুন।

---

### ১৫.১৬ ধাপে ধাপে বাস্তবায়ন ও খোলা সিদ্ধান্ত

| ধাপ | কী | মন্তব্য |
| :--- | :--- | :--- |
| **F1 (Stage A-র সাথে)** | টোকেন+থিম API, Remote Config সংস্করণ/ETag, মেনু, ISR হোম + ~৮–১০ ব্লক, ড্রাফট/প্রিভিউ/পাবলিশ/রোলব্যাক, অডিট | সবচেয়ে বড় মূল্য, সবচেয়ে কম ঝুঁকি |
| **F2 (Stage B–C)** | ড্যাশবোর্ড উইজেট, `ui_strings`, ফর্ম ইঞ্জিন (Goal Finder সহ), এক্সাম ক্লায়েন্ট কঠিনীকরণ | |
| **F3 (Stage D–E)** | সেগমেন্ট-ভিত্তিক দৃশ্যমানতা, শিডিউল-পাবলিশ, ট্র্যাকিং/কনসেন্ট পূর্ণ, ডেটা-সেভার মোড | |
| **F4 (পোস্ট-লঞ্চ)** | A/B এক্সপেরিমেন্ট, Flutter-এ ব্লক-রেন্ডারিং | |

**সিদ্ধান্ত বাকি (আপনার):**
1. CMS: নিজস্ব Django Block CMS (প্রস্তাবিত) নাকি হেডলেস CMS?
2. এডিটর-রোল: বিদ্যমান `ACADEMIC_OPERATOR` + `SUPER_ADMIN`, নাকি নতুন `MARKETING_EDITOR`?
3. কোন পেজ "হাই-রিস্ক" (Checker-অনুমোদন লাগবে)?
4. A/B টেস্ট কি লঞ্চে লাগবে, নাকি পরে?
5. DRM রিডারে অ্যাক্সেসিবিলিটি-নীতি।
6. একই-অরিজিন পাথ-রাউটিং বনাম আলাদা `api.` সাবডোমেইন।
7. Flutter-এ ব্লক-ভিত্তিক UI কতটা হবে।

---

### ১৫.১৭ যাচাই-তালিকা (বাস্তবায়নের আগে মিলিয়ে নিন)

এই দাবিগুলো সংস্করণ-নির্ভর বা আমার জানার ওপর ভিত্তি করে লেখা; চূড়ান্ত করার আগে অফিশিয়াল ডকুমেন্টেশনে মিলিয়ে নিন:

- Next.js 15-এ `fetch`/GET রুট-হ্যান্ডলারের ডিফল্ট ক্যাশ আচরণ, `revalidateTag`-এর বর্তমান সিগনেচার এবং `draftMode()` (বিশেষত নতুন মেজর ভার্সনে গেলে)।
- Tailwind v4-এ CSS-ভ্যারিয়েবল/`@theme` ভিত্তিক থিমিং-এর বর্তমান পদ্ধতি।
- নির্বাচিত i18n লাইব্রেরির (যেমন `next-intl`) App Router সমর্থন।
- `Save-Data` ক্লায়েন্ট-হিন্ট ব্রাউজার-সমর্থন (সীমিত হতে পারে, তাই ব্যবহারকারী-টগলকে প্রধান ধরুন)।
- Safari ITP-র কুকি-মেয়াদ সীমা ও সার্ভার-সেট কুকির আচরণ।
- Cloudflare-এর SSE/দীর্ঘ-কানেকশন idle টাইমআউট এবং VPS-এ ১০,০০০ কানেকশনের সীমা।
- সার্ভারে LaTeX → SVG প্রি-রেন্ডারের বাস্তব সাশ্রয় (প্রোটোটাইপে মেপে)।
- ISR ক্যাশ একক কন্টেইনারে persistent volume, একাধিক রেপ্লিকায় shared cache handler।

---

---

## ১৬. কনক্লুশন (Architect's Guarantee)

এই আর্কিটেকচার বাস্তবায়িত হলে:
1. **প্রজেক্টের নাম থাকবে অফিসিয়ালি "PORASUNA"।**
2. **ভিডিও প্লেয়ারটি হবে শতভাগ কাস্টম স্পেশাল প্লেয়ার—সব আধুনিক ফিচার থাকবে, কিন্তু ইউটিউব/ড্রাইভ লোগোতে কোনো ক্লিক করা যাবে না, সোর্স কপি করা যাবে না এবং আইডিএম/ডাউনলোড সম্পূর্ণ ব্লক থাকবে।**
3. **গুগল মিট, জুম, জিটসি মিট (ইন-পোর্টাল এমবেডেড) ও কাস্টম ওয়েবিনার মাধ্যমে সরাসরি রিয়েল-টাইম ইন্টারঅ্যাক্টিভ লাইভ ক্লাস ও উপস্থিতি ট্র্যাকিং কার্যকর থাকবে।**
4. **কোর্স ম্যানেজমেন্ট, সেলস/ই-বুক প্রোডাক্টস এবং ম্যাটেরিয়ালস লাইব্রেরির প্রতিটি ক্ষেত্রে স্বজ্ঞাত Switch (ON / OFF) বাটন থাকবে।**
5. **সুইচ ON থাকলে ওপেন ডাউনলোড হবে; সুইচ OFF থাকলে শতভাগ সুরক্ষিত ক্যানভাসে ফুলস্ক্রিন ও ক্লিকেবল লিংক সহ পড়া যাবে (জিরো প্রিন্ট ও জিরো কপি)।**
6. **শিক্ষার্থীরা তাদের পরীক্ষার খাতা, হোমওয়ার্ক ও ছবি জমা দেওয়ার ক্ষেত্রে নিজস্ব গুগল ড্রাইভ লিঙ্ক ব্যবহার করতে পারবে, যার ফলে মূল সার্ভারের স্টোরেজ সর্বদা চাপমুক্ত থাকবে।**
7. **শিক্ষার্থীরা তাদের মোবাইল এবং কম্পিউটার—দুটি অনুমোদিত ডিভাইসে স্বাচ্ছন্দ্যে ক্লাস করতে পারবে (মাসে ২টি সেলফ-সোয়াপ ও অ্যাডমিন রিসেট)।**
8. **দ্বি-ধাপের গেটওয়ে ক্লিয়ারিং ও পূর্ণাঙ্গ ডাবল-এন্ট্রি অ্যাকাউন্টিং (Trial Balance, Balance Sheet, P&L, Cash Flow) এবং `NUMERIC(14,2)` প্রিসিশন সহ শতভাগ স্বচ্ছ থাকবে।**
9. **বিজ্ঞাপনের প্রতিটি টাকার নিখুঁত হিসাব পাওয়া যাবে (Facebook Pixel + Meta CAPI + Google Analytics 4)।**
10. **অভিভাবকদের জন্য এসএমএস ওটিপি ও ওএমআর রেজাল্ট কার্ড স্বয়ংক্রিয়ভাবে প্রেরিত হবে।**
11. **ফিজিক্যাল বই বিক্রির ক্ষেত্রে কুরিয়ার পার্টনার (Steadfast/Pathao) স্বয়ংক্রিয়ভাবে ডেলিভারি চার্জ নির্ধারণ করবে।**
12. **ভবিষ্যতে Flutter Android বা iOS অ্যাপ তৈরির সময় কোর বিজনেস লজিক, API কন্ট্রাক্ট ও SDUI ব্লক-স্কিমা অপরিবর্তিত থাকবে (শুধু পুশ টোকেন, ডিপ-লিংক ও ইন-অ্যাপ পারচেস হ্যান্ডলিং ছাড়া)।**
13. **কুপন ও ছাড়ের জন্য কন্ট্রা-রেভিনিউ লেজার (`40109000`), কিস্তিতে কোর্স কেনা (Installments), এবং ফিজিক্যাল বইয়ের COD ও ইনভেন্টরি/COGS হিসাব শতভাগ স্বচ্ছ থাকবে।**
14. **সনদপত্রের জন্য কিউআর কোড ও পাবলিক ভেরিফিকেশন পোর্টাল (`porasuna.com/verify/CERT-xxx`) কার্যকর থাকবে।**
15. **বিকাশ ও ব্যাংক স্টেটমেন্ট CSV ফাইল আপলোড করে ১-ক্লিকে স্বয়ংক্রিয় রিকনসিলিয়েশন সম্পন্ন করা যাবে।**
16. **ইউনিভার্সাল ইমেইল ও মোবাইল অথেনটিকেশন কার্যকর থাকবে; অভিভাবকদের জন্য ইমেইল ও মোবাইল ওটিপি-ভিত্তিক রিড-অনলি পোর্টাল এবং ৮টি এন্টারপ্রাইজ রোলে মেকার-চেকার পলিসি কঠোরভাবে বাস্তবায়িত থাকবে।**
17. **WeasyPrint ইঞ্জিনে বাংলা যুক্তাক্ষর সহ নিখুঁত সার্টিফিকেট, OMR রেজাল্ট কার্ড এবং ইনভয়েস রেন্ডারিং নিশ্চিত থাকবে।**
18. **এক্সাম লিডারবোর্ডে ফেয়ার টাই-ব্রেকিং (দ্রুত সাবমিশনকারী অগ্রাধিকার) এবং প্রায়োরিটি কিউ আইসোলেশন কার্যকর থাকবে।**
19. **ডাইনামিক ফ্রন্টএন্ড ও সার্ভার-ড্রিভেন পেজ বিল্ডার (Dynamic-by-Data Frontend & Block CMS): কোড ডেপ্লয় ছাড়াই অ্যাডমিন প্যানেল থেকে থিম, মেনু, ব্যানার ও ব্লক লেআউট পরিবর্তনযোগ্য, যার সাথে Zod ভ্যালিডেশন, ড্রাফট-প্রিভিউ-পাবলিশ-রোলব্যাক মেকার-চেকার গভর্ন্যান্স এবং কঠোর নিরাপত্তা বাউন্ডারি (DRM, Auth, Payment ও Exam লজিক CMS-এর বাইরে কোডে সুরক্ষিত) শতভাগ নিশ্চিত থাকবে।**

---

*Master Architecture Document updated and synchronized with PRD v2.2.0.*  
*Maintained under version control at [`E:\PORASUNA\porasuna.com\architecture.md`](file:///E:/PORASUNA/porasuna.com/architecture.md).*
