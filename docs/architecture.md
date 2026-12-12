> [!WARNING]
> **AUTHORITATIVE RECONCILIATION NOTICE (2026 Reconstruction):**  
> Canonical live architecture is documented in [`SYSTEM_ARCHITECTURE.md`](./reconstruction/SYSTEM_ARCHITECTURE.md) and [`INFRASTRUCTURE_ARCHITECTURE.md`](./reconstruction/INFRASTRUCTURE_ARCHITECTURE.md).  
> Several claims below no longer match the live repository: DB schema expanded from **24 to 50 models**; no React Native Expo apps or `legacy_archive/` directory exist in the repo; `deploy/docker-compose.prod.yml` uses services `caddy, frontend, api, worker, pdf-worker, db, redis`; and **Digital & Smart Meter** is part of the authoritative product identity (`Not Implemented` in code).

# 🏛️ PORASUNA — Complete Technical Architecture Document

> **Document Version:** 4.0.0 (Audited & Production-Approved E-Book Marketplace Architecture)  
> **Target Path:** `E:\PORASUNA\porasuna.com\architecture.md`  
> **Project Name:** **PORASUNA** *(Strictly "PORASUNA", no version suffixes)*  
> **Product Category:** E-Commerce, Digital E-Book Marketplace & Secure DRM Reader Platform  
> **Primary Market:** Bangladesh and Bengali-Speaking Global Customers  
> **System Architecture:** Unified Omnichannel Monolith (Next.js 15 App Router + Django Ninja ASGI + PostgreSQL 16 + Redis 7 + Caddy HTTP/3)  
> **Source-of-Truth Hierarchy:** PRD governs business behavior and product scope; Architecture governs technical implementation. In conflicts, PRD prevails on requirements; Architecture prevails on infrastructure.  
> **Source Foundation:** `PRD.md` (v1.0.0 E-Book Marketplace Master PRD)  
> **Architecture Status:** Approved Master Architecture  

---

## ১. সিস্টেম ওভারভিউ ও অমনিচ্যানেল দর্শন (System Overview & Philosophy)

**PORASUNA** হলো একটি বিশেষায়িত ডিজিটাল ই-বুক মার্কেটপ্লেস ও রিডিং প্ল্যাটফর্ম। গ্রাহকরা অনলাইনে প্রকাশিত ই-বুক ব্রাউজ, প্রিভিউ এবং ক্রয় করতে পারেন। পেমেন্ট গেটওয়ের মাধ্যমে সার্ভার-ভেরিফাইড পেমেন্ট সম্পন্ন হওয়ার সাথে সাথে স্বয়ংক্রিয়ভাবে বইটির অ্যাক্সেস গ্রাহকের ব্যক্তিগত **My Library**-তে যুক্ত হয় এবং প্ল্যাটফর্মের ইন-বিল্ট সিকিউর DRM রিডারে পড়া যায়।

প্ল্যাটফর্মটি সচেতনভাবে শুধুমাত্র **ডিজিটাল ই-বুক বাণিজ্য ও সুরক্ষিত পঠন ব্যবস্থার (Digital E-book Commerce & Secure Reading)** মধ্যে সীমাবদ্ধ। এটি কোনো কোর্স প্ল্যাটফর্ম (LMS), লাইভ ক্লাস, পরীক্ষা বা ফিজিক্যাল বইয়ের ডেলিভারি প্ল্যাটফর্ম নয়।

```mermaid
flowchart TD
    subgraph Clients ["Omnichannel Client Layer"]
        WebClient["Next.js 15 Web / PWA\n(Responsive Desktop, Tablet, Mobile)"]
        AndroidApp["Android Mobile App\n(React Native + Expo)"]
        iOSApp["iOS Mobile App\n(React Native + Expo + ATT Framework)"]
    end

    subgraph Edge ["Edge Gateway & Reverse Proxy"]
        Caddy["Caddy 2.8 Reverse Proxy\n(Automatic TLS, HTTP/3 QUIC, Security Headers)"]
    end

    subgraph Security_Gate ["Security & Device Guard Layer"]
        DualAuth["Dual Auth Handler\n(HttpOnly SameSite Cookie for Web / Bearer JWT for Apps)"]
        DeviceGuard["Smart 2-Device Lock Guard\n(Redis Atomic Lock Concurrency Controller)"]
        ConsentGate["Privacy & Consent Resolver\n(GDPR/ePrivacy Banner & iOS ATT Validator)"]
    end

    subgraph Backend_Services ["Django Ninja ASGI Unified Core"]
        StoreAPI["Catalog & Storefront API\n(/api/v1/ebooks, /api/v1/categories)"]
        CartOrderAPI["Cart, Orders & Coupons\n(/api/v1/cart, /api/v1/checkout, /api/v1/orders)"]
        PaymentAPI["bKash Gateway & Settlements\n(/api/v1/payments/bkash, /api/v1/payments/verify)"]
        StorageEngine["Dual Storage Engine Service\n(Google Drive API Adapter & Server Storage Adapter)"]
        ReaderEngine["DRM Content Delivery Pipeline\n(Short-lived Stream Tokens, RAM DOM Wipe)"]
        TrackingEngine["Attribution & CAPI Service\n(30-Day UTM Engine, Meta CAPI, GA4 Protocol)"]
        ProgressEngine["Reading Progress Service\n(2-Device Synced Resume from Last Page)"]
        AdminAPI["Central Admin Control Center\n(/api/v1/admin, /admin Django Control Panel)"]
    end

    subgraph Data_Storage ["Data & Persistent Storage Layer"]
        Postgres[(PostgreSQL 16 Primary DB\n24 Core Tables, NUMERIC 14,2)]
        Redis[(Redis 7 In-Memory Cache\n2-Device Locks, Rate Limits, Token Blacklist)]
        ServerVolume["Private Server Storage Volume\n(/data/ebook_storage/ - UUID Encrypted Paths)"]
        GoogleDrive["Google Drive Business Storage\n(Service Account Private Folder API)"]
    end

    Clients --> Caddy
    Caddy --> DualAuth
    DualAuth --> DeviceGuard
    DeviceGuard --> ConsentGate
    ConsentGate --> Backend_Services

    Backend_Services --> Postgres
    Backend_Services --> Redis
    StorageEngine --> ServerVolume
    StorageEngine --> GoogleDrive
```

### ১.১ প্রধান স্থাপত্য বৈশিষ্ট্যসমূহ (Core Architectural Pillars)
1. **ডুয়াল ই-বুক স্টোরেজ ইঞ্জিন (Dual Storage Engine):**
   - **Google Drive Storage:** ব্যাকএন্ড গুগল ড্রাইভ এপিআই (Service Account / OAuth) ব্যবহার করে ফাইল সরাসরি কোম্পানির প্রাইভেট ড্রাইভে আপলোড করে। কোনো পাবলিক শেয়ার লিংক ছাড়াই ব্যাকএন্ডের মাধ্যমে সুরক্ষিত স্ট্রিম পরিচালিত হয়।
   - **Server Storage:** সার্ভারের সাথে সংযুক্ত প্রাইভেট পারসিস্টেন্ট ভলিউমে ফাইল সংরক্ষণ করা হয় (UUID ফাইলনেম, SHA-256 চেকার, ডিরেক্টরি ট্রাভার্সাল ব্লকার)।
   - অ্যাডমিন বই তৈরির সময় পছন্দের স্টোরেজ সিলেক্ট করেন।
2. **স্মার্ট ২-ডিভাইস লক ও কনকারেন্সি গার্ড (Smart 2-Device Lock):**
   - প্রতিটি গ্রাহক অ্যাকাউন্টে সর্বোচ্চ **২টি সক্রিয় রেজিস্টার্ড ডিভাইস** অনুমোদিত।
   - ৩য় ডিভাইসে লগইনের চেষ্টা করলে ডিভাইস সোয়াপ চ্যালেঞ্জ টোকেন ইস্যু করা হয় (মাসে সর্বোচ্চ ২টি সেলফ-সোয়াপ)। অ্যাডমিন ১-ক্লিকে সব স্লট রিসেট করতে পারেন।
   - একই সাথে একাধিক ডিভাইসের লগইন রেস-কন্ডিশন রুখতে **Redis Distributed Lock** ব্যবহৃত হয়।
3. **ইন-প্ল্যাটফর্ম ক্লিন DRM রিডার (`is_downloadable = False`):**
   - ক্যানভাস ভিত্তিক সুরক্ষিত পিডিএফ রিডার।
   - কোনো স্থায়ী ফাইল ইউআরএল প্রকাশ পাবে না; টাইম-লিমিটেড ও সেশন-বাউন্ড স্ট্রিম টোকেন দিয়ে পেজ লোড হবে।
   - অস্বস্তিকর ভাসমান ওয়াটারমার্ক থাকবে না (ক্লিন রিডার)।
   - টেক্সট সিলেক্ট/কপি নিষিদ্ধ (`user-select: none`), `Ctrl+P/S` ব্লক এবং ব্রাউজারে প্রিন্ট কমান্ড দিলে রিডিং সারফেস মেমোরি থেকে হাইড/মুছে দেওয়া হবে।
4. **ডাউনলোডেবল অন/অফ সুইচ (`is_downloadable = True`):**
   - উন্মুক্ত বইয়ের ক্ষেত্রে গ্রাহকের কেনা নিশ্চিত হওয়ার পর অথরাইজড ডাউনলোড বাটন প্রদর্শিত হবে।
5. **রিডিং প্রগ্রেস ও 'Continue Reading' সিঙ্ক:**
   - গ্রাহক কোন বইয়ের কত নম্বর পৃষ্ঠায় আছেন তা ব্যাকএন্ডে স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে।
   - গ্রাহকের ২টি ডিভাইসের মধ্যেই পেজ সিঙ্ক থাকবে। My Library থেকে এক ক্লিকে শেষ পঠিত পৃষ্ঠা থেকে বই ওপেন হবে।
6. **মার্কেটিং অ্যাট্রিবিউশন ও মাল্টি-প্ল্যাটফর্ম ট্র্যাকিং (Attribution & CAPI):**
   - ৩০ দিনের ফার্স্ট-টাচ ও লাস্ট-টাচ অ্যাট্রিবিউশন (`utm_source`, `utm_campaign`, `fbclid`, `gclid`)।
   - অ্যাডমিন ড্যাশবোর্ডে ROAS, CPP, এবং Facebook বনাম Google Ads আয়ের রিয়েল-টাইম তুলনা।
   - Web, Android ও iOS-এর জন্য সেন্ট্রাল Meta CAPI ও GA4 ট্র্যাকিং।
   - `event_id = str(order.uuid)` ব্যবহার করে ক্লায়েন্ট ও সার্ভার ইভেন্টের **১০০% নিখুঁত ডিডুপ্লিকেশন**।
   - পাসওয়ার্ড, ওটিপি বা পেমেন্ট তথ্যের কোনো ডাটা ট্র্যাকিং প্ল্যাটফর্মে পাঠানো সম্পূর্ণ নিষিদ্ধ (Zero-Leakage); অনুমোদিত কাস্টমার ডাটা SHA-256 হ্যাশ করে পাঠানো হবে।
7. **সিঙ্গেল ব্যাকএন্ড, অমনিচ্যানেল ক্লায়েন্ট (Omnichannel API):**
   - একই RESTful Django Ninja API দিয়ে **Next.js 15 Web/PWA**, **Android App** এবং **iOS App** সমান্তরালে পরিচালিত হবে।

---

## ২. ডুয়াল ই-বুক আপলোড ও স্টোরেজ ইঞ্জিন আর্কিটেকচার (Dual Storage Engine)

ডিজিটাল ই-বুক সংরক্ষণের জন্য প্ল্যাটফর্মে একটি ইউনিফাইড স্টোরেজ অ্যাবস্ট্রাকশন লেয়ার (`StorageService`) ডিজাইন করা হয়েছে।

```mermaid
classDiagram
    class StorageService {
        <<interface>>
        +upload(file, destination_path) dict
        +validate(file) bool
        +get_metadata(storage_key) dict
        +open_authorized_stream(storage_key, user, device) StreamResponse
        +replace(storage_key, new_file) dict
        +delete_or_archive(storage_key) bool
        +health_check() dict
    }

    class GoogleDriveStorageAdapter {
        -credentials_json: str
        -folder_id: str
        +upload()
        +open_authorized_stream()
        +health_check()
    }

    class ServerStorageAdapter {
        -storage_root_path: Path
        +upload()
        +open_authorized_stream()
        +health_check()
    }

    class CloudflareR2Adapter {
        -s3_client: Boto3Client
        +upload()
        +open_authorized_stream()
    }

    StorageService <|-- GoogleDriveStorageAdapter
    StorageService <|-- ServerStorageAdapter
    StorageService <|-- CloudflareR2Adapter
```

### ২.১ গুগল ড্রাইভ স্টোরেজ আপলোড আর্কিটেকচার (Google Drive Storage Pipeline)
1. **সার্ভার-সাইড ইন্টিগ্রেশন:** প্ল্যাটফর্মটি Google Drive API (v3) ব্যবহার করে। কোনো ব্যক্তিগত ড্রাইভ নয়, বরং কোম্পানির বিজনেস সার্ভিস অ্যাকাউন্ট (Service Account) বা OAuth Refresh Token ব্যাকএন্ডের এনভায়রনমেন্টে সুরক্ষিত থাকে।
2. **আপলোড ফ্লো:**
   - অ্যাডমিন প্যানেল থেকে PDF ফাইল সিলেক্ট করে "Google Drive Storage" অপশন নির্বাচন করেন।
   - ব্যাকএন্ড ফাইলটির MIME টাইপ, সাইজ ও SHA-256 চেকার ভ্যালিডেশন করে Google Drive-এর কনফিগার করা প্রাইভেট ফোল্ডারে রেজুমেবল চাঙ্কড আপলোড (Resumable Chunked Upload) সম্পন্ন করে।
   - ডাটাবেসের `ebook_files` টেবিলে Google Drive File ID, সাইজ ও চেকার সংরক্ষিত হয়।
3. **নিরাপত্তা ও প্রাইভেসি:**
   - ফাইলটি সম্পূর্ণ **প্রাইভেট** থাকে ("Anyone with link" কখনো সক্রিয় করা হয় না)।
   - ক্লায়েন্ট বা ব্রাউজারের কাছে গুগল ড্রাইভের ফাইল আইডি বা ডিরেক্ট লিংক প্রকাশ পায় না।
   - কনটেন্ট ডেলিভারির সময় ব্যাকএন্ড গ্রাহকের অথেন্টিকেশন, ২-ডিভাইস ভ্যালিডিটি এবং অর্ডারের স্ট্যাটাস যাচাই করে ড্রাইভ এপিআই থেকে অথরাইজড বাইট-স্ট্রিম হিসেবে রিডারে পাঠায়।

### ২.২ সার্ভার স্টোরেজ আপলোড আর্কিটেকচার (Server Storage Pipeline)
1. **প্রাইভেট পারসিস্টেন্ট ভলিউম:** সার্ভারের সোর্স কোড ও পাবলিক স্ট্যাটিক অ্যাসেট থেকে সম্পূর্ণ আলাদা একটি সুরক্ষিত ফোল্ডারে (`/data/ebook_storage/` মাউন্টেড ডকার ভলিউম) ফাইল সংরক্ষিত হয়।
2. **আপলোড ও ফাইলনেম সিকিউরিটি:**
   - ফাইলের ইউজার-প্রদত্ত নাম কখনোই ফাইলসিস্টেমে ব্যবহার করা হয় না। পাথম ট্রাভার্সাল (`../`) রুখতে `uuid4().hex` দিয়ে ইউনিক নাম তৈরি করা হয়:  
     `/data/ebook_storage/books/{year}/{month}/{file_uuid}.pdf`
   - ফাইলটি প্রথমে একটি টেম্পোরারি ফাইলে লেখা হয় এবং আপলোড সফল হলে পারমাণবিকভাবে রিনেম (Atomic Write/Rename) করা হয়।
   - ফাইলের SHA-256 চেকার ও সাইজ ডাটাবেসে সেভ হয়।
3. **কন্টেন্ট সার্ভিং:**
   - পাবলিক ওয়েব সার্ভার (Nginx/Caddy) সরাসরি এই ডিরেক্টরি সার্ভ করে না।
   - শুধুমাত্র জ্যাঙ্গোর অথরাইজড এন্ডপয়েন্ট (`/api/v1/reader/{book_id}/stream`) রেঞ্জ রিকোয়েস্ট (HTTP 206 Partial Content) সমর্থন করে চাঙ্ক আকারে রিডারে স্ট্রিম করে।

### ২.৩ স্টোরেজ গ্রহণযোগ্যতা ও ফলব্যাক পলিসি (Acceptance & Fallback Criteria)
* কোনো স্টোরেজ ডাউন থাকলে প্ল্যাটফর্ম কখনোই অনিরাপদ পাবলিক লিংক প্রদর্শন করবে না (Strict Fail-Closed Policy)।
* ফাইল রিপ্লেস বা আপডেট করা হলে পূর্ববর্তী ক্রয়ের রেকর্ড অপরিবর্তিত থাকবে এবং নতুন ফাইল অডিট ট্রেইলে সংরক্ষিত হবে।
* ক্লাউডফ্লেয়ার R2 অ্যাডাপ্টার ফিউচার এক্সটেনশন হিসেবে সিস্টেমে সংযুক্ত থাকবে।

---

## ৩. স্মার্ট ২-ডিভাইস লক ও সিকিউরিটি আর্কিটেকচার (Smart 2-Device Lock)

ডিজিটাল বইয়ের অপব্যবহার ও অ্যাকাউন্ট শেয়ারিং রোধে প্রতিটি গ্রাহকের অ্যাকাউন্টে সর্বোচ্চ **২টি সক্রিয় রেজিস্টার্ড ডিভাইস** সীমাবদ্ধ করা হয়েছে।

```mermaid
sequenceDiagram
    autonumber
    actor User as Customer / Browser / App
    participant Middleware as DeviceFingerprintMiddleware
    participant Redis as Redis Atomic Lock
    participant DB as PostgreSQL (user_devices)
    participant API as Auth API Service

    User->>Middleware: Request Login (Identifier + Password/OTP + Device Fingerprint)
    Middleware->>API: Process Credentials
    API->>Redis: Acquire Lock: device_reg:{user_id}
    Note over Redis: Prevents Concurrent 3rd Device Race Conditions
    API->>DB: Query Active Devices for User (limit 2)
    
    alt Device already registered in Slot 1 or 2
        API->>DB: Update last_active_at & IP
        API->>Redis: Release Lock
        API-->>User: 200 OK + Auth Token (Access Granted)
    else Active Devices < 2 (Empty Slot Available)
        API->>DB: Register New Device in Slot (1 or 2)
        API->>Redis: Release Lock
        API-->>User: 200 OK + Device Registered + Auth Token
    else Active Devices == 2 (Third Device Attempted!)
        API->>Redis: Release Lock
        API-->>User: 403 DEVICE_LIMIT_EXCEEDED<br/>Returns Registered Devices & Signed pending_login_token
        
        opt Customer Chooses Self-Swap
            User->>API: POST /api/v1/auth/device/replace (Target Slot + pending_login_token)
            API->>DB: Check Monthly Swap Count (< 2 per month)
            alt Monthly Swap Allowed
                API->>DB: Deactivate Old Slot Device & Register New Device
                API->>DB: Revoke Old Device Sessions
                API-->>User: 200 OK + Device Swapped Successfully
            else Monthly Swap Limit Reached
                API-->>User: 429 MONTHLY_SWAP_LIMIT_EXCEEDED (Contact Admin)
            end
        end
    end
```

### ৩.১ ডিভাইস আইডেন্টিফায়ার ও ফিঙ্গারপ্রিন্টিং
* **ডিভাইস ফিঙ্গারপ্রিন্ট:** ব্রাউজার আর্কিটেকচার, স্ক্রিন রেজোলিউশন, প্ল্যাটফর্ম, কালার ডেপথ ও রেন্ডারার হ্যাশ সমন্বয়ে ক্লায়েন্ট সাইড স্টেবল আইডেন্টিফায়ার তৈরি করে।
* **স্লট অ্যালোকেশন:** ডাটাবেসের `user_devices` টেবিলে `slot_number` (১ ও ২) বরাদ্দ করা হয়। `unique_together = [('user', 'slot_number')]` কনস্ট্রেইন্ট নিশ্চিত করে কোনো গ্রাহকের ৩টি স্লট কখনো তৈরি হতে পারবে না।
* **রেস-কন্ডিশন গার্ড:** একসাথে ২টি ডিভাইস থেকে একই মিলি-সেকেন্ডে লগইনের চেষ্টা ঠেকাতে **Redis Distributed Lock** (`device_reg:{user_id}`) বাধ্যতামূলক।
* **অ্যাডমিন ১-ক্লিক রিসেট:** অ্যাডমিন চাইলে ১ ক্লিকে কোনো গ্রাহকের সব স্লট মুছে দিতে পারেন (`/api/v1/admin/users/{id}/reset-device`), যা সাথে সাথে গ্রাহকের সক্রিয় সেশন ও রিডার টোকেন বাতিল (Revoke) করে এবং অডিট লগে রেকর্ড রাখে।

---

## ৪. ইন-প্ল্যাটফর্ম ক্লিন DRM রিডার ও রিডিং প্রগ্রেস আর্কিটেকচার (Secure DRM Reader)

```mermaid
flowchart LR
    subgraph Client_Side ["Next.js Clean DRM Canvas Reader"]
        CanvasUI["HTML5 Canvas PDF Renderer\n(Zero Floating Watermark)"]
        EventTrap["Security Interceptor\n(Blocks Ctrl+P/S, Right-Click, Print DOM Wipe)"]
        TOCNav["Interactive Table of Contents & Zoom"]
        ProgressReporter["Debounced Reading Progress Tracker\n(Fires on Page Change & Window Unload)"]
    end

    subgraph Backend_Gateway ["Django Ninja Authorized Pipeline"]
        TokenAuth["Reader Token Validator\n(HMAC-SHA256, 15-Minute Expiry, Bound to Device Slot)"]
        EntitlementCheck["Book Entitlement Guard\n(Checks Order is PAID & Entitlement Active)"]
        StreamServer["Range-Header Chunked Byte Streamer\n(Proxies Google Drive / Server Volume)"]
        ProgressSaver["Progress Persistence Endpoint\n(/api/v1/reader/{id}/progress)"]
    end

    CanvasUI --> EventTrap
    CanvasUI --> TOCNav
    CanvasUI --> ProgressReporter

    CanvasUI -.->|Request PDF Chunks with Bearer Token| TokenAuth
    TokenAuth --> EntitlementCheck
    EntitlementCheck --> StreamServer

    ProgressReporter -.->|POST Current Page & Percentage| ProgressSaver
```

### ৪.১ রিডার সিকিউরিটি ও ক্যানভাস টেকনোলজি
1. **ক্লিন রিডার আর্কিটেকচার (Zero Watermark):**  
   গ্রাহকের স্বাচ্ছন্দ্যের জন্য পুরো স্ক্রিন জুড়ে কোনো ভাসমান নাম বা ফোন নম্বরের ওয়াটারমার্ক থাকবে না।
2. **মেমোরি প্রটেকশন ও প্রিন্ট DOM Wipe:**
   - ব্রাউজারের প্রিন্ট ইভেন্ট (`window.matchMedia('print')` এবং `beforeprint`) ট্রিগার হওয়ামাত্রই রিডার ক্যানভাসের DOM কনটেন্ট মেমোরি থেকে সরিয়ে সম্পূর্ণ সাদা পর্দা প্রদর্শন করা হবে।
   - টেক্সট সিলেকশন সম্পূর্ণ বন্ধ (`user-select: none`).
   - মাউসের রাইট ক্লিক এবং সাধারণ কীবোর্ড শর্টকাট (`Ctrl+P`, `Ctrl+S`, `Ctrl+C`, `Ctrl+U`) ইন্টারসেপ্ট করে ব্লক করা হয়।
3. **টাইম-বাউন্ড অথরাইজড স্ট্রিম:**
   - মূল PDF ফাইলের কোনো স্ট্যাটিক লিংক ক্লায়েন্টে যায় না।
   - রিডার চালু হলে ব্যাকএন্ড একটি স্বল্পমেয়াদী সাইনড টোকেন (১৫ মিনিট মেয়াদের) প্রদান করে।
   - জ্যাঙ্গো ব্যাকএন্ড HTTP Range Requests (RFC 7233) সমর্থন করে চাঙ্ক আকারে বাইট ডেটা পাঠায়। গ্রাহকের লগআউট বা ডিভাইস রিসেট হলে টোকেন সাথে সাথে বাতিল হয়ে যায়।

### ৪.২ রিডিং প্রগ্রেস ও 'Continue Reading' পারসিস্টেন্স
* গ্রাহক বই পড়ার সময় প্রতি পৃষ্ঠা পরিবর্তনের ৩ সেকেন্ড পর ডিবউন্সড (Debounced) হয়ে এবং পেজ ছাড়ার সময় (onBeforeUnload) বর্তমান পৃষ্ঠা নম্বর ও পার্সেন্টেজ ব্যাকএন্ডে সংরক্ষিত হয়।
* গ্রাহক পরবর্তীতে যেকোনো অনুমোদিত ডিভাইস থেকে My Library-তে প্রবেশ করলে **"Continue Reading"** বাটনে ক্লিক করে সরাসরি শেষ পঠিত পৃষ্ঠা থেকে বই শুরু করতে পারেন।
* এছাড়া প্রথম পৃষ্ঠা থেকে নতুন করে শুরু করার জন্য **"Restart from Beginning"** অপশনও সংরক্ষিত থাকে।

---

## ৫. কমার্স, চেকআউট ও পেমেন্ট আর্কিটেকচার (Commerce & Payments)

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT : Order Created via Checkout
    PENDING_PAYMENT --> PAID : Server-to-Server Gateway Success (bKash)
    PENDING_PAYMENT --> FAILED : Payment Cancelled / Declined
    PENDING_PAYMENT --> EXPIRED : 30-Minute Checkout Lock Expired
    
    state PAID {
        [*] --> ACTIVATE_ENTITLEMENT
        ACTIVATE_ENTITLEMENT --> DISPATCH_CAPI : Async ARQ Background Job
        DISPATCH_CAPI --> REDEEM_COUPON
        REDEEM_COUPON --> GENERATE_INVOICE
    }

    PAID --> REFUNDED : Admin Approved Refund
    state REFUNDED {
        [*] --> REVOKE_ENTITLEMENT
        REVOKE_ENTITLEMENT --> REVOKE_READER_TOKENS
    }
```

### ৫.১ চেকআউট ও কুপন ইঞ্জিন
* **কার্ট ও ডুপ্লিকেট রোধ:** কার্টে একাধিকবার একই বই যুক্ত করা বন্ধ রাখা হয়েছে; একক অর্ডারে ডুপ্লিকেট বই চার্জ হওয়ার কোনো সুযোগ নেই।
* **ইমিউটেবল প্রাইস স্ন্যাপশট:** ভবিষ্যতে বইয়ের মূল্য পরিবর্তিত হলেও পূর্ববর্তী অর্ডারের `order_items` টেবিলে ক্রয়ের সময়ের মূল্য অপরিবর্তিত থাকে।
* **কুপন রিজার্ভেশন:** চেকআউটের সময় কুপন ১৫ মিনিটের জন্য রিজার্ভ করা হয়। পেমেন্ট সফল হলে স্থায়ীভাবে রিডিম হয়; অন্যথায় স্বয়ংক্রিয়ভাবে স্টক রিলিজ পায়।

### ৫.২ bKash পেমেন্ট ইন্টিগ্রেশন ও সার্ভার-সাইড ভেরিফিকেশন
* **টোকেনাইজড / চেকআউট এপিআই:** bKash মার্চেন্ট এপিআই ব্যবহার করে সিকিউর পেমেন্ট উইন্ডো ওপেন হয়।
* **জিরো-ট্রাস্ট ব্রাউজার রিডাইরেক্ট:** ব্রাউজারের কোনো সাকসেস রিডাইরেক্ট বা ফ্রন্টএন্ড কলব্যাককে বিশ্বাস করা হয় না। গ্রাহক পেমেন্ট সম্পন্ন করার পর ব্যাকএন্ড সরাসরি সার্ভার-টু-সার্ভার bKash `executePayment` এপিআই কল করে ট্রানজ্যাকশন আইডি ও স্ট্যাটাস যাচাই করে।
* **আইডেমপোটেন্সি গার্ড (Idempotency):** প্রতিটি পেমেন্ট ট্রানজ্যাকশনের একটি ইউনিক আইডেমপোটেন্সি কি থাকে। কোনো ডুপ্লিকেট কলব্যাক এলে এটি একাধিকবার ট্রানজ্যাকশন প্রসেস হওয়া রুখে দেয়।
* **তাৎক্ষণিক লাইব্রেরি ডেলিভারি:** পেমেন্ট স্ট্যাটাস `PAID` হওয়ামাত্রই ডেটাবেস ট্রানজ্যাকশনে `book_entitlements` রেকর্ড সক্রিয় হয় এবং বই গ্রাহকের My Library-তে উন্মুক্ত হয়।

---

## ৬. মার্কেটিং অ্যাট্রিবিউশন ও মাল্টি-প্ল্যাটফর্ম ট্র্যাকিং আর্কিটেকচার (Marketing Attribution & CAPI)

```mermaid
flowchart TD
    subgraph Ad_Traffic ["Ad Traffic Sources"]
        FB_Ads["Facebook / Instagram Ads\n(?fbclid=...&utm_campaign=...)"]
        Google_Ads["Google Ads / YouTube\n(?gclid=...&utm_campaign=...)"]
        Organic["Organic / Direct Traffic"]
    end

    subgraph Attribution_Layer ["Attribution Engine (Backend Middleware)"]
        CookieManager["Attribution Cookie Manager\n(Stores UTMs, Click-IDs for 30 Days)"]
        OrderAttributor["Order Attribution Resolver\n(Captures First-Touch & Last-Touch at Checkout)"]
    end

    subgraph Conversion_Dispatch ["Multi-Platform Conversion Dispatcher"]
        BrowserPixel["Browser Client Tag\n(Meta Pixel & GA4 gtag.js)"]
        AppSDK["Mobile App SDK\n(Meta App SDK & Firebase GA4)"]
        ServerCAPI["ARQ Background Worker (Meta CAPI)\n(Direct Server-to-Server Graph API Call)"]
        ServerGA4["GA4 Measurement Protocol\n(Server-to-Server Purchase Event)"]
    end

    subgraph Deduplication_Engine ["Meta & Google Deduplication"]
        SharedEventID["Shared Deterministic Event ID:\nevent_id = str(order.uuid)"]
        HashEngine["SHA-256 PII Hashing:\n+880 Phone, Normalized Email"]
    end

    FB_Ads --> CookieManager
    Google_Ads --> CookieManager
    Organic --> CookieManager

    CookieManager --> OrderAttributor
    OrderAttributor -->|Order Becomes PAID| SharedEventID

    SharedEventID --> BrowserPixel
    SharedEventID --> AppSDK
    SharedEventID --> HashEngine
    HashEngine --> ServerCAPI
    HashEngine --> ServerGA4
```

### ৬.১ ৩০ দিনের অ্যাট্রিবিউশন ইঞ্জিন (30-Day Attribution Engine)
* **UTM ও Click ID রেজোলিউশন:** ব্যবহারকারী যখন কোনো বিজ্ঞাপন থেকে ভিজিট করেন, ব্যাকএন্ড মিডলওয়্যার `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `fbclid`, এবং `gclid` সংগ্রহ করে গ্রাহকের ব্রাউজারে ৩০ দিনের জন্য সিকিউর কুকিতে সংরক্ষণ করে।
* **অর্ডার অ্যাট্রিবিউশন:** চেকআউট সম্পন্ন হওয়ার সময় অর্ডারের সাথে এই ক্যাম্পেইন প্যারামিটারগুলো স্থায়ীভাবে যুক্ত হয়।
* **অ্যাডমিন ড্যাশবোর্ড অ্যানালিটিক্স:**
  * **ROAS (Return On Ad Spend):** মোট অর্জিত আয় ভাগ মোট বিজ্ঞাপন খরচ।
  * **CPP (Cost Per Purchase):** প্রতিটি বই বিক্রির পেছনে গড় বিজ্ঞাপন খরচ।
  * **Facebook Ads বনাম Google Ads:** দুটি চ্যানেলের আয় ও কনভার্সন রেটের তুলনামূলক চার্ট।
  * **Campaign, Ad Set & Creative পারফরম্যান্স:** কোন ছবিটি বা বিজ্ঞাপনের লেখাটি বেশি রূপান্তর এনেছে তার পুঙ্খানুপুঙ্খ পরিসংখ্যান।

### ৬.২ মাল্টি-প্ল্যাটফর্ম ট্র্যাকিং ও ১০০% ইভেন্ট ডিডুপ্লিকেশন (Deduplication)
* **একই ব্যাকএন্ড, তিন প্ল্যাটফর্ম:** Website, Android এবং iOS অ্যাপ একই সার্ভার মেকানিজম ব্যবহার করে।
* **Deterministic Event ID:** ব্রাউজার বা অ্যাপের ক্লায়েন্ট-সাইড ইভেন্ট (Meta Pixel / SDK) এবং ব্যাকএন্ডের সার্ভার-সাইড ইভেন্ট (Meta CAPI) উভয়েই একই **`event_id = str(order.uuid)`** পাঠানো হয়। মেটা গ্রাফ এপিআই উভয়ের আইডি মেলালে স্বয়ংক্রিয়ভাবে সার্ভার ইভেন্টটিকে অগ্রাধিকার দিয়ে ডুপ্লিকেট বাতিল করে দেয়।
* **iOS App Tracking Transparency (ATT):** iOS গ্রাহকদের সম্মতি নেওয়া হয়। সম্মতি না থাকলে কোনো বিজ্ঞাপন ট্র্যাকিং আইডি ব্যবহার না করে সার্ভার-সাইড মডেলড উপায়ে ইভেন্ট প্রেরণ করা হয়।

### ৬.৩ সিকিউরিটি ও প্রাইভেসি প্রটেকশন (Zero-Leakage Policy)
* **কোনো সেনসিটিভ ক্রেডেনশিয়াল পাঠানো নিষিদ্ধ:** পাসওয়ার্ড, ওটিপি, কার্ড বা bKash পেমেন্ট ক্রেডেনশিয়াল কখনো কোনো ট্র্যাকিং পে-লোডে পাঠানো হবে না।
* **SHA-256 PII হ্যাশিং:** গ্রাহকের ইমেইল লোয়ারকেস করে এবং ফোন নম্বর আন্তর্জাতিক ফরম্যাটে (`+8801XXXXXXXXX`) রূপান্তর করে SHA-256 এনক্রিপ্ট করে মেটা CAPI-তে পাঠানো হয়।
* **ডাইনামিক অ্যাডমিন কনফিগারেশন:** কোড পরিবর্তন না করে অ্যাডমিন প্যানেল থেকে যেকোনো সময় ট্র্যাকিং চালু/বন্ধ এবং Pixel ID, CAPI টোকেন পরিবর্তন করা যায়।

---

## ৭. সম্পূর্ণ ডাটাবেস স্কিমা আর্কিটেকচার (Complete Database Schema — 24 Tables)

পুরোনো অপ্রয়োজনীয় ৪৩টি টেবিল সম্পূর্ণ বাদ দিয়ে একটি আধুনিক, সুসংগঠিত **২৪টি টেবিলের রিলেশনাল স্কিমা** ডিজাইন করা হয়েছে।

```mermaid
erDiagram
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : assigned_to
    users ||--o{ user_devices : registers
    users ||--o{ user_sessions : creates
    users ||--o{ orders : places
    users ||--o{ book_entitlements : owns
    users ||--o{ reading_progress : tracks

    ebook_categories ||--o{ ebooks : categorizes
    ebook_authors ||--o{ ebooks : writes
    ebooks ||--o{ ebook_files : stores
    ebooks ||--o{ order_items : ordered_in
    ebooks ||--o{ book_entitlements : grants_access_to
    ebooks ||--o{ reading_progress : logged_for

    orders ||--o{ order_items : contains
    orders ||--o{ payments : paid_via
    orders ||--o{ invoices : bills
    orders ||--o{ refunds : refunds_for
    orders ||--o{ marketing_events : triggers

    coupons ||--o{ coupon_usages : redeemed
    coupons ||--o{ coupon_reservations : locked
```

### ৭.১ ব্যবহারকারী ও অ্যাক্সেস কন্ট্রোল (Users & Access Tables)

#### ১. `users` (গ্রাহক ও অ্যাডমিন মূল অ্যাকাউন্ট)
| কলাম | টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, default `gen_random_uuid()` | ইউনিক ইউজার আইডি |
| `email` | `VARCHAR(255)` | UNIQUE, NULLABLE | কাস্টমার/অ্যাডমিন ইমেইল |
| `phone` | `VARCHAR(20)` | UNIQUE, NULLABLE | E.164 ফরম্যাট (`+8801XXXXXXXXX`) |
| `password_hash` | `VARCHAR(255)` | NOT NULL | Argon2id এনক্রিপ্টেড পাসওয়ার্ড |
| `first_name` | `VARCHAR(100)` | NOT NULL | প্রথম নাম |
| `last_name` | `VARCHAR(100)` | NULLABLE | শেষ নাম |
| `avatar_url` | `TEXT` | NULLABLE | প্রোফাইল ছবি |
| `is_active` | `BOOLEAN` | DEFAULT TRUE | অ্যাকাউন্ট সক্রিয় কিনা |
| `is_staff` | `BOOLEAN` | DEFAULT FALSE | অ্যাডমিন প্যানেল অ্যাক্সেস |
| `is_superuser`| `BOOLEAN` | DEFAULT FALSE | সুপার অ্যাডমিন পারমিশন |
| `email_verified` | `BOOLEAN` | DEFAULT FALSE | ইমেইল যাচাইকৃত |
| `phone_verified` | `BOOLEAN` | DEFAULT FALSE | ফোন যাচাইকৃত |
| `last_login_at` | `TIMESTAMPTZ` | NULLABLE | শেষ লগইন সময় |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW() | রেজিস্ট্রেশন সময় |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT NOW() | আপডেট সময় |

#### ২. `roles` (সিস্টেম রোলসমূহ)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `VARCHAR(30)` | PRIMARY KEY (`SUPER_ADMIN`, `CUSTOMER`, `SUPPORT_AGENT`) |
| `name` | `VARCHAR(100)` | রোলের পূর্ণ নাম |
| `description` | `TEXT` | রোলের বিবরণ ও দায়িত্ব |
| `is_system_role` | `BOOLEAN` | ডিফল্ট সিস্টেম রোল কিনা |
| `created_at` | `TIMESTAMPTZ` | তৈরির সময় |

#### ৩. `user_roles` (ইউজার-রোল ম্যাপিং)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` | PRIMARY KEY |
| `user_id` | `UUID` | FK -> `users.id` (ON DELETE CASCADE) |
| `role_id` | `VARCHAR(30)` | FK -> `roles.id` (ON DELETE RESTRICT) |
| `assigned_at` | `TIMESTAMPTZ` | রোল বরাদ্দের সময় |
| *কনস্ট্রেইন্ট* | `UNIQUE(user_id, role_id)` | ডুপ্লিকেট রোল অ্যাসাইনমেন্ট প্রতিরোধ |

#### ৪. `user_devices` (স্মার্ট ২-ডিভাইস স্লট ট্র্যাকিং)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `user_id` | `UUID` | FK -> `users.id` (ON DELETE CASCADE) |
| `slot_number` | `SMALLINT` | ডিভাইস স্লট: `1` অথবা `2` |
| `device_fingerprint` | `VARCHAR(64)` | ব্রাউজার/হার্ডওয়্যার ইউনিক হ্যাশ |
| `device_name` | `VARCHAR(128)` | ডিভাইসের নাম (যেমন: Chrome on Windows) |
| `user_agent` | `TEXT` | রিকোয়েস্টের পূর্ণ ইউজার এজেন্ট |
| `ip_address` | `INET` | ডিভাইসের শেষ আইপি অ্যাড্রেস |
| `is_active` | `BOOLEAN` | স্লটটি সক্রিয় কিনা |
| `registered_at` | `TIMESTAMPTZ` | নিবন্ধনের সময় |
| `last_active_at` | `TIMESTAMPTZ` | শেষ সক্রিয়তার সময় |
| *কনস্ট্রেইন্ট* | `UNIQUE(user_id, slot_number)` | প্রতি ইউজারের সর্বোচ্চ ২টি স্লট |

#### ৫. `user_sessions` (অ্যাক্টিভ সেশন ও রিভোকাল)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `user_id` | `UUID` | FK -> `users.id` (ON DELETE CASCADE) |
| `device_id` | `UUID` | FK -> `user_devices.id` (ON DELETE CASCADE) |
| `refresh_token_hash` | `VARCHAR(64)` | রিফ্রেশ টোকেনের SHA-256 হ্যাশ |
| `ip_address` | `INET` | সেশনের আইপি |
| `expires_at` | `TIMESTAMPTZ` | মেয়াদ উত্তীর্ণের সময় |
| `is_revoked` | `BOOLEAN` | সেশন বাতিল করা হয়েছে কিনা |
| `created_at` | `TIMESTAMPTZ` | সেশন তৈরির সময় |

#### ৬. `otp_verifications` (ওটিপি চ্যালেঞ্জ ও নিরাপত্তা)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY (challenge_id) |
| `phone` | `VARCHAR(20)` | টার্গেট ফোন নম্বর |
| `email` | `VARCHAR(255)` | টার্গেট ইমেইল |
| `otp_code_hash` | `VARCHAR(64)` | ওটিপি কোডের হ্যাশ |
| `otp_purpose` | `VARCHAR(30)` | উদ্দেশ্য (`REGISTRATION`, `LOGIN`, `PASSWORD_RESET`, `DEVICE_SWAP`) |
| `attempts_count` | `SMALLINT` | ভুল চেষ্টার সংখ্যা (সর্বোচ্চ ৩) |
| `expires_at` | `TIMESTAMPTZ` | মেয়াদ (সাধারণত ৩ মিনিট) |
| `is_consumed` | `BOOLEAN` | ওটিপি ব্যবহৃত হয়েছে কিনা |
| `ip_address` | `INET` | ওটিপি রিকোয়েস্টের আইপি |
| `created_at` | `TIMESTAMPTZ` | তৈরির সময় |

---

### ৭.২ ই-বুক ক্যাটালগ ও ডুয়াল স্টোরেজ টেবিল (Catalog & Dual Storage)

#### ৭. `ebook_categories` (ই-বুক ক্যাটাগরি)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `parent_id` | `UUID` | সেলফ-রেফারেন্সিং সাব-ক্যাটাগরি (NULLABLE) |
| `name` | `VARCHAR(150)` | ক্যাটাগরির নাম (বাংলা ও ইংরেজি) |
| `slug` | `VARCHAR(150)` | UNIQUE এসইও-বান্ধব স্লাগ |
| `description` | `TEXT` | ক্যাটাগরির বিবরণ |
| `icon_url` | `TEXT` | আইকন বা ব্যাজ ইমেজ |
| `order_index` | `INT` | প্রদর্শনের ক্রম |
| `is_active` | `BOOLEAN` | সক্রিয় কিনা |
| `created_at` | `TIMESTAMPTZ` | তৈরির সময় |

#### ৮. `ebook_authors` (লেখকবৃন্দ)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `name` | `VARCHAR(150)` | লেখকের নাম |
| `slug` | `VARCHAR(150)` | UNIQUE স্লাগ |
| `bio` | `TEXT` | লেখকের সংক্ষিপ্ত জীবনী |
| `photo_url` | `TEXT` | লেখকের ছবি |
| `created_at` | `TIMESTAMPTZ` | তৈরির সময় |

#### ৯. `ebooks` (মূল ডিজিটাল ই-বুক ক্যাটালগ)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `category_id` | `UUID` | FK -> `ebook_categories.id` (ON DELETE RESTRICT) |
| `author_id` | `UUID` | FK -> `ebook_authors.id` (ON DELETE RESTRICT) |
| `title` | `VARCHAR(255)` | বইয়ের নাম |
| `subtitle` | `VARCHAR(255)` | বইয়ের সাবটাইটেল |
| `slug` | `VARCHAR(255)` | UNIQUE এসইও স্লাগ |
| `description` | `TEXT` | বইয়ের বিস্তারিত বিবরণ |
| `isbn` | `VARCHAR(50)` | ISBN নম্বর (ঐচ্ছিক) |
| `page_count` | `INT` | মোট পৃষ্ঠা সংখ্যা |
| `language` | `VARCHAR(20)` | ভাষা (ডিফল্ট: `bn-BD`) |
| `regular_price` | `NUMERIC(14,2)` | সাধারণ মূল্য (BDT) |
| `sale_price` | `NUMERIC(14,2)` | বিক্রয় মূল্য / ছাড় পরবর্তী মূল্য (BDT) |
| `cover_image_url` | `TEXT` | বইয়ের কভার আর্ট |
| `preview_page_range` | `VARCHAR(50)` | প্রিভিউ পৃষ্ঠা (যেমন: `1-10`) |
| `is_downloadable` | `BOOLEAN` | **ডাউনলোডেবল সুইচ:** `False` = ক্লিন DRM রিডার; `True` = সরাসরি ডাউনলোড |
| `status` | `VARCHAR(30)` | স্ট্যাটাস (`DRAFT`, `PUBLISHED`, `ARCHIVED`) |
| `is_featured` | `BOOLEAN` | হোমপেজে ফিচার্ড কিনা |
| `created_at` | `TIMESTAMPTZ` | তৈরির সময় |
| `updated_at` | `TIMESTAMPTZ` | আপডেটের সময় |

#### ১০. `ebook_files` (ডুয়াল স্টোরেজ মেটাডাটা ও সক্রিয় ফাইল ভার্সন)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `ebook_id` | `UUID` | FK -> `ebooks.id` (ON DELETE CASCADE) |
| `provider` | `VARCHAR(30)` | স্টোরেজ প্রোভাইডার: `GOOGLE_DRIVE`, `SERVER_STORAGE`, `CLOUDFLARE_R2` |
| `provider_file_id` | `VARCHAR(255)` | ড্রাইভ ফাইল আইডি অথবা সার্ভারের রিলেটিভ পাথ |
| `original_filename`| `VARCHAR(255)` | অ্যাডমিনের আপলোড করা মূল ফাইলের নাম |
| `mime_type` | `VARCHAR(100)` | MIME টাইপ (যেমন: `application/pdf`) |
| `file_size_bytes` | `BIGINT` | ফাইলের আকার (বাইট) |
| `sha256_checksum` | `VARCHAR(64)` | ফাইলের SHA-256 ইন্টিগ্রিটি চেকসাম |
| `upload_status` | `VARCHAR(30)` | স্ট্যাটাস (`UPLOADING`, `COMPLETED`, `FAILED`) |
| `is_active` | `BOOLEAN` | বর্তমানে বইটির সক্রিয় ফাইল কিনা |
| `uploaded_by_id` | `UUID` | FK -> `users.id` (যে অ্যাডমিন আপলোড করেছেন) |
| `uploaded_at` | `TIMESTAMPTZ` | আপলোডের সময় |
| `replaced_at` | `TIMESTAMPTZ` | রিপ্লেস করার সময় |

#### ১১. `storage_connections` (প্রোভাইডার কনফিগারেশন মেটাডাটা)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `provider` | `VARCHAR(30)` | `GOOGLE_DRIVE` বা `SERVER_STORAGE` |
| `connection_name`| `VARCHAR(100)` | কানেকশনের নাম (যেমন: Primary Business Drive) |
| `target_folder_id`| `VARCHAR(255)` | গুগল ড্রাইভের ডেস্টিনেশন ফোল্ডার আইডি |
| `is_default` | `BOOLEAN` | ডিফল্ট প্রোভাইডার কিনা |
| `is_healthy` | `BOOLEAN` | সংযোগ সক্রিয় ও স্বাস্থ্যবান কিনা |
| `last_checked_at` | `TIMESTAMPTZ` | শেষ স্বাস্থ্য পরীক্ষার সময় |

---

### ৭.৩ কমার্স, অর্ডার ও পেমেন্ট টেবিল (Commerce & Payments)

#### ১২. `orders` (অর্ডার হেডার)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `order_number` | `VARCHAR(32)` | ইউনিক মানব-পঠনযোগ্য অর্ডার কোড (`ORD-YYYYMMDD-XXXX`) |
| `user_id` | `UUID` | FK -> `users.id` (ক্রেতা গ্রাহক) |
| `order_status` | `VARCHAR(30)` | `PENDING`, `PROCESSING`, `COMPLETED`, `CANCELLED`, `REFUNDED` |
| `payment_status` | `VARCHAR(30)` | `UNPAID`, `PAID`, `FAILED`, `REFUNDED` |
| `subtotal_amount`| `NUMERIC(14,2)`| বইসমূহের মোট তালিকা মূল্য |
| `discount_amount`| `NUMERIC(14,2)`| কুপন বা প্রোমোশন ছাড় |
| `payable_amount` | `NUMERIC(14,2)`| গ্রাহকের প্রদেয় চূড়ান্ত মূল্য |
| `currency` | `VARCHAR(10)` | মুদ্রা (ডিফল্ট: `BDT`) |
| `paid_at` | `TIMESTAMPTZ` | পেমেন্ট নিশ্চিত হওয়ার সময় |
| `created_at` | `TIMESTAMPTZ` | অর্ডার তৈরির সময় |
| `updated_at` | `TIMESTAMPTZ` | অর্ডার আপডেটের সময় |

#### ১৩. `order_items` (অর্ডারের আইটেম ও ইমিউটেবল মূল্য স্ন্যাপশট)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `order_id` | `UUID` | FK -> `orders.id` (ON DELETE CASCADE) |
| `ebook_id` | `UUID` | FK -> `ebooks.id` (ON DELETE RESTRICT) |
| `unit_price` | `NUMERIC(14,2)`| ক্রয়ের সময় বইটির নির্ধারিত মূল্য |
| `discount_amount`| `NUMERIC(14,2)`| আইটেমে বরাদ্দকৃত ছাড় |
| `net_amount` | `NUMERIC(14,2)`| আইটেমটির প্রকৃত নেট মূল্য |
| `created_at` | `TIMESTAMPTZ` | আইটেম তৈরির সময় |

#### ১৪. `payments` (পেমেন্ট ট্রানজ্যাকশন)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `order_id` | `UUID` | FK -> `orders.id` (ON DELETE RESTRICT) |
| `payment_number` | `VARCHAR(64)` | প্ল্যাটফর্ম পেমেন্ট ট্র্যাকিং আইডি |
| `gateway_name` | `VARCHAR(30)` | `BKASH`, `SSLCOMMERZ`, `NAGAD`, `MANUAL` |
| `gateway_trx_id` | `VARCHAR(128)`| গেটওয়ের মূল ট্রানজ্যাকশন আইডি (যেমন: bKash TrxID) |
| `payment_status` | `VARCHAR(30)` | `INITIATED`, `PENDING_VERIFICATION`, `PAID`, `FAILED` |
| `amount` | `NUMERIC(14,2)`| পরিশোধিত অর্থ |
| `idempotency_key`| `VARCHAR(64)` | ডুপ্লিকেট পেমেন্ট রুখতে ইউনিক কি |
| `verified_at` | `TIMESTAMPTZ` | সার্ভার-টু-সার্ভার ভেরিফিকেশনের সময় |
| `created_at` | `TIMESTAMPTZ` | তৈরির সময় |

#### ১৫. `coupons` (ডিসকাউন্ট কুপন)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `code` | `VARCHAR(50)` | UNIQUE কুপন কোড (যেমন: `EBOOK20`) |
| `discount_type` | `VARCHAR(20)` | `PERCENTAGE` বা `FIXED_AMOUNT` |
| `discount_value`| `NUMERIC(14,2)`| ছাড়ের পরিমাণ (যেমন: ২০% বা ১০০ টাকা) |
| `max_discount_amount`| `NUMERIC(14,2)`| সর্বোচ্চ ছাড়ের সীমা |
| `min_order_amount` | `NUMERIC(14,2)`| কুপন ব্যবহারের সর্বনিম্ন অর্ডার মূল্য |
| `total_usage_limit`| `INT` | মোট কতবার ব্যবহার করা যাবে |
| `per_user_limit` | `INT` | একজন গ্রাহক কতবার ব্যবহার করতে পারবেন |
| `valid_from` | `TIMESTAMPTZ` | শুরুর তারিখ |
| `valid_to` | `TIMESTAMPTZ` | মেয়াদের শেষ তারিখ |
| `is_active` | `BOOLEAN` | সক্রিয় কিনা |
| `created_at` | `TIMESTAMPTZ` | তৈরির সময় |

#### ১৬. `coupon_usages` (ব্যবহৃত কুপন ট্র্যাকিং)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` | PRIMARY KEY |
| `coupon_id` | `UUID` | FK -> `coupons.id` |
| `order_id` | `UUID` | FK -> `orders.id` |
| `user_id` | `UUID` | FK -> `users.id` |
| `redeemed_at` | `TIMESTAMPTZ` | সফল পেমেন্টের পর ব্যবহারের সময় |

#### ১৭. `coupon_reservations` (চেকআউট সাময়িক রিজার্ভেশন)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `coupon_id` | `UUID` | FK -> `coupons.id` |
| `order_id` | `UUID` | FK -> `orders.id` |
| `user_id` | `UUID` | FK -> `users.id` |
| `expires_at` | `TIMESTAMPTZ` | ১৫ মিনিটের রিজার্ভেশন মেয়াদ |

---

### ৭.৪ কাস্টমার লাইব্রেরি ও রিডিং প্রগ্রেস টেবিল (Library & Reading Experience)

#### ১৮. `book_entitlements` (গ্রাহকের বই পড়ার সক্রিয় অধিকার)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `user_id` | `UUID` | FK -> `users.id` (গ্রাহক) |
| `ebook_id` | `UUID` | FK -> `ebooks.id` (অনুমোদিত বই) |
| `order_id` | `UUID` | FK -> `orders.id` (যে অর্ডারের মাধ্যমে প্রাপ্ত) |
| `is_active` | `BOOLEAN` | সক্রিয় কিনা |
| `is_revoked` | `BOOLEAN` | রিফান্ডের কারণে বাতিল করা হয়েছে কিনা |
| `revoked_reason`| `VARCHAR(255)`| বাতিলের কারণ |
| `granted_at` | `TIMESTAMPTZ` | অ্যাক্সেস মঞ্জুরির সময় |
| *কনস্ট্রেইন্ট* | `UNIQUE(user_id, ebook_id)` | একজন গ্রাহকের একটি বইয়ের জন্য একটি এন্টাইটেলমেন্ট |

#### ১৯. `reading_progress` (রিডিং প্রগ্রেস ও 'Continue Reading' সিঙ্ক)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `user_id` | `UUID` | FK -> `users.id` (গ্রাহক) |
| `ebook_id` | `UUID` | FK -> `ebooks.id` (বই) |
| `last_page_read`| `INT` | সর্বশেষ পঠিত পৃষ্ঠা নম্বর |
| `progress_percentage`| `DECIMAL(5,2)`| পঠনের অগ্রগতি (শতাংশ) |
| `total_seconds_spent`| `BIGINT` | মোট পঠন সময় |
| `device_id` | `UUID` | FK -> `user_devices.id` (কোন ডিভাইসে শেষ পড়া হয়েছে) |
| `last_opened_at`| `TIMESTAMPTZ` | বই শেষ খোলার সময় |
| `updated_at` | `TIMESTAMPTZ` | প্রগ্রেস আপডেটের সময় |
| *কনস্ট্রেইন্ট* | `UNIQUE(user_id, ebook_id)` | প্রতি গ্রাহক-বই জুটির একটি রেকর্ড |

#### ২০. `invoices` (ইনভয়েস ও রশিদ)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `order_id` | `UUID` | FK -> `orders.id` (UNIQUE) |
| `invoice_number`| `VARCHAR(64)` | ইনভয়েস নম্বর (`INV-YYYY-XXXX`) |
| `pdf_storage_key`| `TEXT` | সার্ভারে সংরক্ষিত ইনভয়েস ফাইলের পাথ |
| `issued_at` | `TIMESTAMPTZ` | ইস্যু করার সময় |

#### ২১. `refunds` (রিফান্ড ও অ্যাক্সেস রিভোকাল অডিট)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `order_id` | `UUID` | FK -> `orders.id` |
| `payment_id` | `UUID` | FK -> `payments.id` |
| `refund_amount` | `NUMERIC(14,2)`| ফেরতকৃত অর্থ |
| `refund_reason` | `TEXT` | রিফান্ডের কারণ |
| `gateway_refund_trx_id`| `VARCHAR(128)`| গেটওয়ের রিফান্ড ট্রানজ্যাকশন আইডি |
| `status` | `VARCHAR(30)` | `REQUESTED`, `APPROVED`, `PROCESSED`, `REJECTED` |
| `approved_by_id`| `UUID` | FK -> `users.id` (অনুমোদনকারী অ্যাডমিন) |
| `created_at` | `TIMESTAMPTZ` | তৈরির সময় |

---

### ৭.৫ মার্কেটিং অ্যাট্রিবিউশন ও ট্র্যাকিং টেবিল (Marketing Attribution & Analytics)

#### ২২. `marketing_campaigns` (বিজ্ঞাপন ক্যাম্পেইন, অ্যাড সেট ও স্পেন্ড ট্র্যাকিং)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `platform` | `VARCHAR(30)` | `FACEBOOK`, `GOOGLE`, `DIRECT`, `AFFILIATE` |
| `campaign_name` | `VARCHAR(255)`| ক্যাম্পেইনের নাম |
| `campaign_id` | `VARCHAR(128)`| মেটা/গুগলের ক্যাম্পেইন আইডি |
| `ad_set_name` | `VARCHAR(255)`| অ্যাড সেট / টার্গেটিং গ্রুপের নাম |
| `ad_set_id` | `VARCHAR(128)`| অ্যাড সেট আইডি |
| `creative_name` | `VARCHAR(255)`| বিজ্ঞাপনের ছবি/কপির নাম (Creative) |
| `creative_id` | `VARCHAR(128)`| ক্রিয়েটিভ আইডি |
| `ad_spend` | `NUMERIC(14,2)`| মোট বিজ্ঞাপন খরচ (BDT) |
| `currency` | `VARCHAR(10)` | মুদ্রা (`BDT` / `USD`) |
| `campaign_date` | `DATE` | খরচের তারিখ |
| `created_at` | `TIMESTAMPTZ` | তৈরির সময় |

#### ২৩. `marketing_events` (সার্ভার-সাইড মেটা CAPI ও মাল্টি-প্ল্যাটফর্ম ট্র্যাকিং লগ)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY |
| `order_id` | `UUID` | FK -> `orders.id` (NULLABLE) |
| `event_name` | `VARCHAR(64)` | ইভেন্ট (`Purchase`, `InitiateCheckout`, `AddToCart`, `ViewContent`) |
| `event_id` | `VARCHAR(128)`| **ডিডুপ্লিকেশন আইডি** (`event_id = str(order.uuid)`) |
| `user_data_hashed`| `JSONB` | SHA-256 হ্যাশড ইমেইল (`em`), হ্যাশড ফোন (`ph`) |
| `custom_data` | `JSONB` | ই-বুকের আইডি, মূল্য, কারেন্সি |
| `utm_source` | `VARCHAR(100)`| ট্রাফিকের উৎস |
| `utm_campaign` | `VARCHAR(100)`| ক্যাম্পেইনের নাম |
| `fbclid` | `VARCHAR(255)`| ফেসবুক ক্লিক আইডি |
| `gclid` | `VARCHAR(255)`| গুগল ক্লিক আইডি |
| `capi_status` | `VARCHAR(30)` | `PENDING`, `SYNCED`, `FAILED` |
| `capi_response` | `JSONB` | মেটা গ্রাফ এপিআই-এর রেসপন্স ও ইভেন্ট কাউন্ট |
| `dispatched_at` | `TIMESTAMPTZ` | পাঠানোর সময় |
| *কনস্ট্রেইন্ট* | `UNIQUE(event_id, event_name)`| একটি পারচেজ একবারের বেশি ট্র্যাকিং প্রতিরোধ |

#### ২৪. `audit_logs` (সিকিউরিটি ও সিস্টেম অডিট ট্রেইল)
| কলাম | টাইপ | বিবরণ |
| :--- | :--- | :--- |
| `id` | `BIGSERIAL` | PRIMARY KEY |
| `actor_id` | `UUID` | FK -> `users.id` (যিনি অ্যাকশন নিয়েছেন) |
| `action` | `VARCHAR(100)`| অ্যাকশন (`DEVICE_RESET`, `FILE_REPLACE`, `REFUND_APPROVE`, `CONFIG_CHANGE`) |
| `target_entity` | `VARCHAR(100)`| টার্গেট টেবিল বা অবজেক্ট |
| `target_id` | `VARCHAR(128)`| টার্গেটের আইডি |
| `metadata` | `JSONB` | আগের ও পরের পরিবর্তনের স্ন্যাপশট |
| `ip_address` | `INET` | আইপি অ্যাড্রেস |
| `created_at` | `TIMESTAMPTZ` | সময় |

---

## ৮. সিকিউরিটি, প্রাইভেসি ও এনএফআর আর্কিটেকচার (Security & Non-Functional)

### ৮.১ অথেন্টিকেশন ও ক্রিপ্টোগ্রাফি
* **Argon2id পাসওয়ার্ড হ্যাশিং:** আধুনিক মেমোরি-হার্ড Argon2id অ্যালগরিদম ব্যবহৃত হবে।
* **সেশন ম্যানেজমেন্ট:** ব্রাউজারের জন্য HttpOnly, Secure, SameSite=Lax কুকি। মোবাইল অ্যাপের জন্য স্বল্পমেয়াদী JWT এক্সেস টোকেন (১৫ মিনিট) এবং ঘূর্ণায়মান (Rotating) রিফ্রেশ টোকেন।
* **স্মার্ট ওটিপি গার্ড:** প্রতিটি ওটিপি ৩ মিনিট মেয়াদী এবং সর্বোচ্চ ৩ বার ভুল ইনপুট দিলে চ্যালেঞ্জ স্বয়ংক্রিয়ভাবে বাতিল হয়ে যায়।

### ৮.২ নন-ফাংশনাল পারফরম্যান্স স্ট্যান্ডার্ড
| এরিয়া | টার্গেট স্ট্যান্ডার্ড | অর্জনের কৌশল |
| :--- | :--- | :--- |
| **অথেনটিকেটেড এপিআই রেসপন্স** | P95 < ২৫০ মিলি-সেকেন্ড | অপ্টিমাইজড PostgreSQL ইনডেক্স ও রেডিস ক্যাশিং |
| **ক্যাটালগ ব্রাউজিং** | P95 < ১০০ মিলি-সেকেন্ড | নেক্সট.জেএস এসএসআর ও ক্যাশড ক্যাটালগ কোয়েরি |
| **DRM ক্যানভাস রেন্ডারিং** | প্রথম পেজ < ১ সেকেন্ড | চাঙ্কড বাইট রেঞ্জ স্ট্রিমিং ও ওয়েব ওয়ার্কার্স |
| **সিস্টেম অ্যাভেইলেবিলিটি** | ৯৯.৯% আপটাইম | ডকার কন্টেইনার হেলথচেক ও সিডুয়েলড ব্যাকআপ |
| **ডিভাইস কনকারেন্সি** | ০% লিকেজ | রেডিস ডিস্ট্রিবিউটেড লক ও ইউনিক ডাটাবেস স্লট |

---

## ৯. প্রোডাকশন ডেপ্লয়মেন্ট ও কন্টেইনার টপোলজি (Coolify & Docker Compose)

প্ল্যাটফর্মটি Coolify / Docker Compose-এর মাধ্যমে ৭টি আইসোলেটেড কন্টেইনারে ক্লাস্টারিং করা হয়েছে:

```mermaid
flowchart TD
    subgraph Host_Machine ["Ubuntu 24.04 LTS VPS (Coolify Host)"]
        subgraph Ingress ["Edge Proxy (Ports 80 & 443)"]
            Caddy["porasuna-caddy (Caddy 2.8 Alpine)\nHTTP/3, Automatic TLS, Security Headers"]
        end

        subgraph Applications ["Application Tier"]
            Frontend["porasuna-frontend (Next.js 15)\nNode SSR, Port 3000"]
            API["porasuna-api (Django Ninja ASGI)\nUvicorn 4-Worker, Port 8000"]
            Worker["porasuna-worker (ARQ Background Worker)\nMeta CAPI, Notifications, Invoices"]
        end

        subgraph Databases ["Stateful Data Tier (Isolated Volumes)"]
            DB["porasuna-db (PostgreSQL 16 Alpine)\nPersistent Volume: postgres_prod_data"]
            Redis["porasuna-redis (Redis 7 Alpine)\nPersistent AOF Volume: redis_prod_data"]
            DiskStorage["Mounted Volume: /data/ebook_storage/\n(Private Encrypted Server E-books)"]
        end
    end

    Caddy -->|/_next/* & SSR| Frontend
    Caddy -->|/api/* & /admin*| API
    Caddy -->|/static/*| API
    API --> DB
    API --> Redis
    API --> DiskStorage
    Worker --> DB
    Worker --> Redis
```

### ৯.১ কন্টেইনার দায়িত্ব বণ্টন
1. **`caddy` (Caddy 2.8 Alpine):** এজ গেটওয়ে; স্বয়ংক্রিয় SSL প্রভিশনিং (Let's Encrypt), HTTP/3 QUIC ব্রাউজার সাপোর্ট এবং রিভার্স প্রক্সি।
2. **`frontend` (Next.js 15 SSR):** ক্যাটালগ পেজ, ই-বুক শপ, কার্ট, চেকআউট, গ্রাহক লাইব্রেরি ও ক্যানভাস DRM রিডার।
3. **`api` (Django ASGI / Uvicorn):** কোর বিজনেস লজিক, ২-ডিভাইস গার্ড, গুগল ড্রাইভ ইন্টিগ্রেশন, সার্ভার স্টোরেজ বাইট-স্ট্রিমার, কমার্স ও bKash এপিআই।
4. **`worker` (Python ARQ):** ব্যাকগ্রাউন্ড কর্মী; সার্ভার-টু-সার্ভার Meta CAPI কল, GA4 পারচেজ ডিসপ্যাচ, ইনভয়েস জেনারেশন ও বাল্ক এসএমএস নোটিফিকেশন।
5. **`db` (PostgreSQL 16):** মূল ডাটাবেস; ২৪টি টেবিল, ACID ট্রানজ্যাকশন এবং `NUMERIC(14,2)` আর্থিক হিসেব।
6. **`redis` (Redis 7):** ইন-মেমোরি ২-ডিভাইস লক, অথেন্টিকেশন ক্যাশ ও রেট লিমিটিং।
7. **`ebook_storage` (মাউন্টেড ভলিউম):** সার্ভার স্টোরেজের সকল বইয়ের প্রাইভেট পারসিস্টেন্ট ডিরেক্টরি।

---

## ১০. পরিশিষ্ট: স্কোপ সামারি (Scope Boundary Matrix)

* **অন্তর্ভুক্ত (KEEP):** ডিজিটাল ই-বুক মার্কেটপ্লেস, ডুয়াল স্টোরেজ আপলোড (গুগল ড্রাইভ ও সার্ভার স্টোরেজ), স্মার্ট ২-ডিভাইস লক, ক্লিন DRM রিডার (ভাসমান ওয়াটারমার্ক ছাড়া), ডাউনলোড অন/অফ সুইচ, রিডিং প্রগ্রেস ও 'Continue Reading', কার্ট ও চেকআউট, bKash সার্ভার-টু-সার্ভার পেমেন্ট, কুপন ও ইনভয়েস, My Library, মার্কেটিং অ্যাট্রিবিউশন (ROAS, CPP, Facebook বনাম Google Ads), মেটা CAPI ও GA4 ট্র্যাকিং (১০০% ডিডুপ্লিকেশন), অ্যাডমিন ড্যাশবোর্ড, রিফান্ড ও অডিট ট্রেইল।
* **বর্জিত (REMOVE):** LMS, কোর্স, কোহর্ট, লেসন ও ভিডিও লেকচার, লাইভ ক্লাস (Zoom/Meet), পরীক্ষা, কুইজ, মডেল টেস্ট, OMR শিট, হোমওয়ার্ক সাবমিশন, অভিভাবক পোর্টাল, লার্নিং পাসপোর্ট, সার্টিফিকেট, ফিজিক্যাল বইয়ের ইনভেন্টরি, কুরিয়ার ডেলিভারি ও ক্যাশ অন ডেলিভারি।
