> [!NOTE]
> **[HISTORICAL — E-BOOK PIVOT PLAN v2.0.0]** Preserved for development history. Live codebase subsequently grew from 24 to 50 models and lacks any `legacy_archive/` directory. For exact clean-room recreation, follow [`CLEAN_ROOM_REBUILD_GUIDE.md`](./reconstruction/CLEAN_ROOM_REBUILD_GUIDE.md) and [`DEVELOPMENT_SEQUENCE.md`](./reconstruction/DEVELOPMENT_SEQUENCE.md).

# 📋 PORASUNA — মাস্টার ইমপ্লিমেন্টেশন প্ল্যান ও ইঞ্জিনিয়ারিং প্লেবুক (Master Implementation Plan)

> **Document Version:** 2.0.0 (Audited & Production-Approved E-Book Marketplace Roadmap)  
> **Target Path:** `E:\PORASUNA\porasuna.com\plan.md`  
> **Project Name:** **PORASUNA** *(Strictly "PORASUNA", no version suffixes)*  
> **Product Category:** E-Commerce, Digital E-Book Marketplace & Secure DRM Reader Platform  
> **Primary Market:** Bangladesh and Bengali-Speaking Global Customers  
> **System Architecture:** Unified Omnichannel Monolith (Next.js 15 App Router + React Native Expo Mobile + Django Ninja ASGI + PostgreSQL 16 + Redis 7 + Caddy HTTP/3)  
> **Source-of-Truth Hierarchy:** `PRD.md` (v1.0.0) governs business requirements; `architecture.md` (v4.0.0) governs technical design; `plan.md` (v2.0.0) governs execution order, commands, tools, and Definition of Done (DoD).  
> **Status:** Production Approved Roadmap  

---

## 🎯 প্রজেক্ট বাস্তবায়ন কাঠামোর সারসংক্ষেপ (Execution Roadmap)

এই ইমপ্লিমেন্টেশন প্ল্যানটি **PORASUNA** ডিজিটাল ই-বুক মার্কেটপ্লেসের প্রতিটি মডিউল তৈরির জন্য একটি সুনির্দিষ্ট, ধাপে ধাপে এক্সিকিউটেবল গাইড। পুরোনো হাইব্রিড LMS/Exam/Physical Books আর্কিটেকচার থেকে সম্পূর্ণ পৃথক করে শুধুমাত্র **ডিজিটাল ই-বুক বিক্রয় ও সুরক্ষিত পঠন ব্যবস্থা** নিশ্চিত করতে এটি তৈরি করা হয়েছে।

```mermaid
flowchart TD
    P0["ফেজ ০: ওয়ার্কস্পেস ক্লিনআপ, লিগেসি ডিকাপলিং ও মনোরেপো ফাউন্ডেশন"]
    P1["ফেজ ১: ডাটাবেস স্কিমা ট্রানজিশন (২৪টি কোর পোস্টগ্রেস টেবিল)"]
    P2["ফেজ ২: ডুয়াল স্টোরেজ ইঞ্জিন (Google Drive API + Server Persistent Storage)"]
    P3["ফেজ ৩: কমার্স, কুপন ও bKash সার্ভার-টু-সার্ভার পেমেন্ট গেটওয়ে"]
    P4["ফেজ ৪: স্মার্ট ২-ডিভাইস লক ও ইন-প্ল্যাটফর্ম ক্লিন DRM রিডার (Continue Reading)"]
    P5["ফেজ ৫: মার্কেটিং অ্যাট্রিবিউশন, Meta CAPI / GA4 ট্র্যাকিং ও প্রোডাকশন ডেপ্লয়মেন্ট"]

    P0 --> P1
    P1 --> P2
    P2 --> P3
    P3 --> P4
    P4 --> P5
```

---

## 🧭 স্কোপ বাউন্ডারি ও এক্সক্লুশন পলিসি (Scope Boundary Matrix)

প্ল্যান বাস্তবায়নের সময় নিচের বাউন্ডারিগুলো কঠোরভাবে মেনে চলতে হবে:

| ডোমেন | ইন-স্কোপ (অবশ্যই বাস্তবায়ন করতে হবে) | এক্সপ্লিসিটলি আউট-অব-স্কোপ (সম্পূর্ণ নিষিদ্ধ) |
| :--- | :--- | :--- |
| **পণ্য (Products)** | শুধুমাত্র ডিজিটাল ই-বুক (PDF/EPUB) | ফিজিক্যাল বই, ইনভেন্টরি ব্যাচ, কুরিয়ার শিপিং, ক্যাশ অন ডেলিভারি |
| **লার্নিং (LMS)** | ইন-প্ল্যাটফর্ম DRM রিডার, পেজ ট্র্যাকিং | কোর্স, ব্যাচ, লেকচার ভিডিও প্লেয়ার, লাইভ ক্লাস, জুম/মিট |
| **পরীক্ষা (Exams)** | কোনো পরীক্ষা সিস্টেম নেই | কুইজ, মডেল টেস্ট, প্রশ্ন ব্যাংক, OMR শিট, লিডারবোর্ড |
| **ইউজার রোলস** | Visitor, Customer, Admin (ঐচ্ছিক Support) | শিক্ষক, ইন্সট্রাক্টর রয়্যালটি, অভিভাবক পোর্টাল, স্টুডেন্ট সাবমিশন |
| **স্টোরেজ** | Google Drive API + Private Server Persistent Storage | পাবলিক ড্রাইভ লিংক, স্টুডেন্ট হোমওয়ার্ক ড্রাইভ |
| **ডিভাইস ও রিডার** | স্মার্ট ২-ডিভাইস লক, ক্লিন রিডার (নো ফ্লোটিং ওয়াটারমার্ক) | স্ক্রিনে বিরক্তিকর ফ্লোটিং টেক্সট, আনলিমিটেড মাল্টি-ডিভাইস লগইন |
| **মার্কেটিং** | ROAS, CPP, 30-Day UTM, Meta CAPI (Server-side) | ক্লায়েন্ট-সাইড আনভেরিফাইড পেমেন্ট ট্র্যাকিং, PII ডেটা লিকেজ |

---

## 🛠️ ফেজ ০: ওয়ার্কস্পেস ক্লিনআপ, লিগেসি ডিকাপলিং ও মনোরেপো ফাউন্ডেশন (Phase 0)

### ১. উদ্দেশ্য:
পুরোনো অপ্রয়োজনীয় কোর্স, পরীক্ষা, ফিজিক্যাল ইনভেন্টরি ও অভিভাবক ডোমেনের ফাইলগুলো নিরাপদভাবে ব্যাকআপ রেখে কোডবেস থেকে সরিয়ে নেওয়া এবং একটি পরিষ্কার, সুসংগঠিত মনোরেপো ডিরেক্টরি কাঠামো নিশ্চিত করা।

### ২. ধাপে ধাপে করণীয় কাজ:
1. **ব্যাকআপ ভ্যালিডেশন:** মূল লিগেসি ডেটাবেস ডাম্প `E:\PORASUNA\porasun1_course.sql` এবং ব্যাকআপ ডিরেক্টরি সুরক্ষিত রয়েছে কিনা নিশ্চিত করা।
2. **লিগেসি অ্যাপস ডিকাপলিং ও রিমুভাল:**
   - `apps/api/apps/academics` (কোর্স, লেসন, লাইভ ক্লাস)
   - `apps/api/apps/exams` (পরীক্ষা, ওএমআর, প্রশ্ন)
   - `apps/api/apps/commerce` থেকে ফিজিক্যাল ইনভেন্টরি মডেল (`PhysicalBook`, `InventoryBatch`, `Shipment`) বাদ দেওয়া।
   - `apps/api/apps/users_auth` থেকে অভিভাবক/শিক্ষক প্রোফাইল (`ParentStudent`, `InstructorProfile`) বাদ দেওয়া।
3. **নতুন মডিউলার অ্যাপস স্ট্রাকচার প্রস্তুত করা:**
   - `apps/api/apps/ebooks/`: ই-বুক ক্যাটালগ, ক্যাটাগরি, লেখক, ফাইল স্টোরেজ রেফারেন্স, এনটাইটেলমেন্ট ও রিডিং প্রগ্রেস।
   - `apps/api/apps/commerce/`: ডিজিটাল ই-বুক কার্ট, অর্ডার, পেমেন্ট, ইনভয়েস, রিফান্ড ও কুপন।
   - `apps/api/apps/users_auth/`: কাস্টমার ও অ্যাডমিন অ্যাকাউন্ট, ডিভাইস সেশন, ২-ডিভাইস লক ও ওটিপি।
   - `apps/api/apps/marketing/`: ক্যাম্পেইন পারফরম্যান্স, UTM অ্যাট্রিবিউশন ও ট্র্যাকিং ইভেন্টস।
   - `apps/api/core_platform/`: ডুয়াল স্টোরেজ সার্ভিস ইন্টারফেস, সিকিউরিটি ও ইউটিলিটি।
4. **ফ্রন্টএন্ড ক্লিনআপ (`apps/web`):**
   - ভিডিও প্লেয়ার ডিপেন্ডেন্সি (`video.js`, `plyr`) এবং ওএমআর/কোর্স পেজগুলো রিমুভ করা।
   - ক্লিন ই-বুক স্টোরফ্রন্ট, কার্ট, চেকআউট, মাই লাইব্রেরি এবং ক্যানভাস রিডার আর্কিটেকচার সেটআপ করা।

### ৩. Definition of Done (DoD):
- [ ] কোডবেসে কোনো কোর্স, পরীক্ষা বা ফিজিক্যাল বইয়ের রেফারেন্স অবশিষ্ট নেই।
- [ ] Django `INSTALLED_APPS`-এ শুধুমাত্র ই-বুক সংশ্লিষ্ট অ্যাপস যুক্ত আছে।
- [ ] `apps/web` বিল্ড কোনো ব্রোকেন ইমপোর্ট ছাড়া সফলভাবে পাস করে।

---

## 🗄️ ফেজ ১: ডাটাবেস স্কিমা ট্রানজিশন (২৪টি পোস্টগ্রেস টেবিল) (Phase 1)

### ১. উদ্দেশ্য:
`architecture.md` (v4.0.0) অনুসারে PostgreSQL 16 ডাটাবেসে নির্ভুলভাবে **২৪টি কোর টেবিল** তৈরি ও মাইগ্রেট করা।

### ২. টেবিল স্ট্রাকচার বাস্তবায়ন প্ল্যান:

#### ২.১ ইউজার ও অ্যাক্সেস কন্ট্রোল (Domain 1: Users & Auth - 5 Tables)
- **`users`**: UUID PK, email, phone (E.164), password_hash (Argon2id), is_active, is_staff, is_superuser, email_verified, phone_verified.
- **`roles`**: `SUPER_ADMIN`, `CUSTOMER`, `SUPPORT_AGENT`.
- **`user_roles`**: Many-to-many user-role assignment.
- **`user_devices`**: `device_fingerprint`, `device_name`, `device_type`, `is_active`, `last_active_at`, `login_ip`. (Strictly max 2 active per user).
- **`user_sessions`**: `refresh_token_hash`, `device_id`, `ip_address`, `expires_at`, `is_revoked`.

#### ২.২ ই-বুক ক্যাটালগ ও স্টোরেজ ইঞ্জিন (Domain 2: E-Book Catalog & Storage - 5 Tables)
- **`ebook_categories`**: `name`, `slug`, `icon_url`, `display_order`, `is_active`.
- **`ebook_authors`**: `name`, `slug`, `bio`, `avatar_url`, `is_active`.
- **`ebooks`**: `title`, `slug`, `category_id`, `author_id`, `regular_price`, `sale_price` (NUMERIC 14,2), `cover_image_url`, `description`, `total_pages`, `is_downloadable` (BOOLEAN DEFAULT FALSE), `storage_provider` (`google_drive` / `server_local`), `status` (`DRAFT`/`PUBLISHED`/`ARCHIVED`), `published_at`.
- **`ebook_files`**: `ebook_id`, `storage_provider`, `file_path_or_id`, `file_format` (`pdf`/`epub`), `file_size_bytes`, `sha256_hash`, `is_sample` (BOOLEAN).
- **`storage_connections`**: `provider` (`google_drive`/`server_local`), `credentials_json` (Encrypted), `base_path_or_folder_id`, `is_active`, `health_status`.

#### ২.৩ কমার্স, চেকআউট ও পেমেন্টস (Domain 3: Commerce & Payments - 7 Tables)
- **`orders`**: `order_number` (Unique prefix `ORD-YYYYMMDD-XXXX`), `user_id`, `subtotal_amount`, `discount_amount`, `payable_amount` (NUMERIC 14,2), `order_status` (`PENDING`, `COMPLETED`, `FAILED`, `CANCELLED`), `completed_at`.
- **`order_items`**: `order_id`, `ebook_id`, `unit_price`, `final_price`.
- **`payments`**: `order_id`, `gateway` (`bkash`), `transaction_id` (TrxID), `amount`, `status` (`PENDING`, `SUCCESS`, `FAILED`), `raw_gateway_response` (JSONB).
- **`invoices`**: `invoice_number` (`INV-YYYYMMDD-XXXX`), `order_id`, `user_id`, `total_amount`, `pdf_url`, `created_at`.
- **`refunds`**: `order_id`, `payment_id`, `amount`, `reason`, `status`, `approved_by`.
- **`coupons`**: `code`, `discount_type` (`PERCENTAGE`/`FIXED_AMOUNT`), `discount_value`, `max_discount_cap`, `min_order_amount`, `valid_from`, `valid_until`, `usage_limit_total`, `usage_limit_per_user`, `is_active`.
- **`coupon_usages`**: `coupon_id`, `user_id`, `order_id`, `discount_applied_amount`, `used_at`.

#### ২.৪ রিডিং ও ডিজিটাল এক্সেস কন্ট্রোল (Domain 4: Library & Reading - 2 Tables)
- **`book_entitlements`**: `user_id`, `ebook_id`, `order_id`, `is_download_allowed`, `status` (`ACTIVE`/`REVOKED`), `granted_at`.
- **`reading_progress`**: `user_id`, `ebook_id`, `last_read_page`, `total_pages`, `scroll_offset_ratio`, `reading_percentage`, `last_device_name`, `updated_at`.

#### ২.৫ মার্কেটিং অ্যাট্রিবিউশন ও ট্র্যাকিং (Domain 5: Marketing - 2 Tables)
- **`marketing_campaigns`**: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `platform` (`facebook`/`google_ads`), `daily_ad_spend`, `recorded_date`.
- **`marketing_events`**: `event_id` (UUID - Order UUID for Purchase), `event_name` (`Purchase`, `AddToCart`, `ViewContent`), `user_id`, `order_id`, `platform`, `utm_source`, `utm_campaign`, `event_data` (JSONB), `is_server_verified`, `capi_status`, `dispatched_at`.

#### ২.৬ সিস্টেম অডিট ও কনফিগারেশন (Domain 6: System & Audit - 2 Tables)
- **`audit_logs`**: `actor_user_id`, `action`, `resource_type`, `resource_id`, `ip_address`, `user_agent`, `payload` (JSONB), `created_at`.
- **`platform_settings`**: `key`, `value` (JSONB), `description`, `is_public`, `updated_at`.

### ৩. এক্সিকিউটেবল কমান্ডস:
```bash
# ১. Django মডেল রূপান্তর ও মাইগ্রেশন জেনারেশন
python manage.py makemigrations users_auth ebooks commerce marketing core_platform
python manage.py migrate

# ২. প্রাথমিক ডাটাবেস সিডিং (Super Admin, Roles, Test Category)
python manage.py shell -c "from apps.users_auth.seeders import bootstrap_initial_data; bootstrap_initial_data()"
```

### ৪. Definition of Done (DoD):
- [ ] PostgreSQL ডাটাবেসে মোট ২৪টি টেবিল সফলভাবে তৈরি হয়েছে।
- [ ] সমস্ত আর্থিক ফিল্ডে `NUMERIC(14,2)` সংরক্ষিত হয়েছে।
- [ ] ফোন নম্বর ইউনিক ও `+880` ফরম্যাটে যাচাইকৃত।
- [ ] টেস্ট অ্যাডমিন (`admin@porasuna.com`) এবং টেস্ট কাস্টমার অ্যাকাউন্ট প্রস্তুত।

---

## ☁️ ফেজ ২: ডুয়াল ই-বুক স্টোরেজ ইঞ্জিন ও ফাইল প্রসেসিং সিস্টেম (Phase 2)

### ১. উদ্দেশ্য:
অ্যাডমিনের জন্য প্ল্যাটফর্মে ই-বুক আপলোড করার দুটি স্বাধীন স্টোরেজ চ্যানেল তৈরি করা: (১) গুগল ড্রাইভ স্টোরেজ এবং (২) সার্ভার প্রাইভেট স্টোরেজ। কোনো পাবলিক শেয়ারিং লিংক বা ফাইল URL উন্মুক্ত না করে সম্পূর্ণ সুরক্ষিত প্রক্সি স্ট্রিমিং চ্যানেল প্রতিষ্ঠা করা।

```mermaid
flowchart TD
    Admin["এডমিনিস্ট্রেটর"] --> UploadUI["Admin E-Book Upload Dashboard"]
    UploadUI --> StorageSelector{"স্টোরেজ সিলেক্টর"}

    StorageSelector -->|Google Drive| GDriveAdapter["GoogleDriveStorageAdapter\n(Service Account Private Folder)"]
    StorageSelector -->|Server Storage| ServerAdapter["ServerStorageAdapter\n(/data/ebook_storage/ UUID Path)"]

    GDriveAdapter --> GDriveRef["Store: file_id, sha256, format in ebook_files"]
    ServerAdapter --> ServerRef["Store: encrypted_path, sha256 in ebook_files"]

    ClientReq["কাস্টমার রিডার রিকোয়েস্ট\n(Short-lived Token)"] --> AuthCheck{"BookEntitlement Verified?"}
    AuthCheck -->|Yes| StreamPipe["Authorised Stream Pipeline\n(Chunks to Memory, Zero Public URL)"]
    AuthCheck -->|No| Block["HTTP 403 Forbidden"]
```

### ২. বাস্তবায়নের ফাইলসমূহ:
- `apps/core_platform/storage/base.py`: অ্যাবস্ট্রাক্ট `StorageService` ইন্টারফেস।
- `apps/core_platform/storage/google_drive.py`: Google Drive API V3 ক্লায়েন্ট (Service Account দিয়ে প্রাইভেট ফোল্ডারে আপলোড ও চাঙ্ক স্ট্রিমিং)।
- `apps/core_platform/storage/server_storage.py`: লোকাল মাউন্টেড ভলিউম `/data/ebook_storage/`-এ UUID ফাইলনেম ও SHA-256 চেকার সহ ফাইল স্টোরেজ।
- `apps/ebooks/services/upload_service.py`: আপলোড কন্ট্রোলার ও ভ্যালিডেটর।
- `apps/ebooks/api.py`: ফাইল আপলোড ও স্টোরেজ হেলথচেক এন্ডপয়েন্টস।

### ৩. স্পেসিফিকেশন ও সিকিউরিটি রুলস:
1. **Google Drive Storage Upload:**
   - সার্ভিস অ্যাকাউন্ট ক্রেডেনশিয়াল ব্যবহার করে অ্যাডমিন কর্তৃক আপলোডকৃত ফাইল নির্ধারিত প্রাইভেট গুগল ড্রাইভ ফোল্ডারে সংরক্ষিত হবে।
   - ড্রাইভের কোনো পাবলিক লিংক জেনারেট বা এক্সপোজ হবে না।
   - কাস্টমারকে বই সার্ভ করার সময় ব্যাকএন্ড প্রক্সি ড্রাইভ থেকে চাঙ্ক বাইট রিড করে অথরাইজড মেমোরি স্ট্রিমে পাঠাবে।
2. **Server Storage Upload:**
   - অ্যাপ সার্ভারের লোকাল মাউন্টেড প্রাইভেট ভলিউম `/data/ebook_storage/`-এ আপলোড হবে।
   - প্রতিটি ফাইলের নাম হবে র্যান্ডম UUID (`UUID4.pdf`) এবং এর অ্যাক্সেস পাবলিক ওয়েব ডিরেক্টরির বাইরে থাকবে। Caddy বা Django স্ট্যাটিক/মিডিয়া দিয়ে এই ডিরেক্টরি সার্ভ করা নিষিদ্ধ।
3. **আপলোড ভ্যালিডেশন:**
   - ফাইল টাইপ শুধু PDF বা EPUB (MIME টাইপ ও ম্যাজিক বাইট ভ্যালিডেশন)।
   - ফাইলের সাইজ লিমিট: অ্যাডমিন কনফিগারেশনযোগ্য (ডিফল্ট ৩০০ MB)।
   - আপলোডের পর ফাইলের ইন্টিগ্রিটি নিশ্চিত করতে SHA-256 চেকসাম জেনারেট ও সেভ করা।

### ৪. Definition of Done (DoD):
- [ ] অ্যাডমিন প্যানেল থেকে Google Drive নির্বাচন করে সফলভাবে ফাইল আপলোড করা যায়।
- [ ] অ্যাডমিন প্যানেল থেকে Server Storage নির্বাচন করে সফলভাবে ফাইল আপলোড করা যায়।
- [ ] ডাটাবেসে `ebook_files` টেবিলে সঠিক রেফারেন্স ও চেকসাম যুক্ত হয়।
- [ ] কোনো পাবলিক স্টোরেজ লিংক সরাসরি ব্রাউজারে দৃশ্যমান হয় না।

---

## 💳 ফেজ ৩: কমার্স, কুপন ও bKash সার্ভার-টু-সার্ভার পেমেন্ট গেটওয়ে (Phase 3)

### ১. উদ্দেশ্য:
গ্রাহকদের জন্য কার্ট, চেকআউট, ডায়নামিক কুপন ডিসকাউন্ট এবং bKash সরাসরি সার্ভার-টু-সার্ভার পেমেন্ট ভেরিফিকেশন সহ অটোমেটিক ইনস্ট্যান্ট লাইব্রেরি অ্যাক্টিভেশন নিশ্চিত করা।

### ২. ধাপে ধাপে করণীয় কাজ:
1. **ক্যাটালগ ও স্টোরফ্রন্ট এপিআই:**
   - `/api/v1/ebooks`: ফিল্টার (ক্যাটাগরি, লেখক, মূল্য সীমা, সার্চ)।
   - `/api/v1/ebooks/{slug}`: বিস্তারিত তথ্য, মেটাডেটা ও অনুমোদিত স্যাম্পল প্রিভিউ।
2. **কার্ট ও কুপন ইঞ্জিন:**
   - লোকাল কার্ট এবং সার্ভার কার্ট সিঙ্ক (`/api/v1/cart`).
   - কুপন ভ্যালিডেশন এপিআই (`/api/v1/coupons/apply`): মেয়াদ, ন্যূনতম ক্রয়ের পরিমাণ, একাউন্ট প্রতি সর্বোচ্চ ব্যবহার ও কুপন ক্যাপিং লজিক।
   - কনকারেন্সি রেস কন্ডিশন রোধে Redis Lock দিয়ে কুপন স্লট ১৫ মিনিটের জন্য রিজার্ভ করা।
3. **bKash পেমেন্ট ইন্টিগ্রেশন:**
   - **Create Payment (`/api/v1/payments/bkash/create`):**
     - সার্ভার থেকে bKash `createPayment` এপিআই কল করে গেটওয়ে রিডাইরেক্ট URL গ্রহণ করা।
   - **Execute Payment (`/api/v1/payments/bkash/callback`):**
     - কাস্টমার পেমেন্ট সম্পন্ন করার পর bKash সার্ভার থেকে সরাসরি পেমেন্ট `execute` ও `query` করা।
     - কোনো ক্লায়েন্ট-সাইড কলব্যাকের ওপর ভিত্তি করে বই প্রদান সম্পূর্ণ নিষিদ্ধ।
   - **ইন্ডিপোটেন্ট বুক এনটাইটেলমেন্ট এক্টিভেশন:**
     - পেমেন্ট ভ্যালিড হওয়ামাত্র স্বয়ংক্রিয়ভাবে `book_entitlements` টেবিলে `status = 'ACTIVE'` এন্ট্রি তৈরি।
     - একই অর্ডারের জন্য দ্বিতীয়বার এনটাইটেলমেন্ট ডুপ্লিকেট হবে না (Idempotent lock)।
     - স্বয়ংক্রিয় ইনভয়েস জেনারেশন (`INV-YYYYMMDD-XXXX`).
4. **মাই লাইব্রেরি এপিআই (`/api/v1/library`):**
   - কাস্টমার শুধুমাত্র যেসকল বই ক্রয় করেছে তা ফিল্টার করে দেখার এপিআই।

### ৩. Definition of Done (DoD):
- [ ] কাস্টমার ই-বুক কার্টে যুক্ত করে চেকআউট সম্পন্ন করতে পারে।
- [ ] bKash টেস্ট মোডে পেমেন্ট সফলভাবে ভেরিফাই হয়ে অর্ডারের স্ট্যাটাস `COMPLETED` হয়।
- [ ] পেমেন্ট সফল হওয়ার সাথে সাথে বইটি গ্রাহকের My Library-তে দৃশ্যমান হয়।
- [ ] ব্যর্থ বা অসম্পূর্ণ পেমেন্টে কোনো বই অ্যাক্সেস পায় না।

---

## 🔒 ফেজ ৪: স্মার্ট ২-ডিভাইস লক ও ইন-প্ল্যাটফর্ম ক্লিন DRM রিডার (Phase 4)

### ১. উদ্দেশ্য:
গ্রাহক অ্যাকাউন্টের অপব্যবহার ও পাইরেসি রোধে সর্বোচ্চ দুটি সক্রিয় ডিভাইসে সীমাবদ্ধ রাখা এবং কোনো বিরক্তিকর ফ্লোটিং ওয়াটারমার্ক ছাড়াই সম্পূর্ণ ক্লিন, নিরাপদ ইন-প্ল্যাটফর্ম ক্যানভাস রিডার সরবরাহ করা।

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant Browser as Next.js 15 Client
    participant Django as Django Ninja Backend
    participant Redis as Redis 7 Lock Engine
    participant DB as PostgreSQL 16
    participant Storage as Storage Engine (GDrive/Server)

    Note over Customer, Storage: ১. স্মার্ট ২-ডিভাইস লক লজিক
    Customer->>Browser: লগইন ক্রেডেনশিয়াল ও ডিভাইস ফিঙ্গারপ্রিন্ট সাবমিট
    Browser->>Django: POST /api/v1/auth/login
    Django->>Redis: Acquire lock:login:{user_id}
    Django->>DB: চেক সক্রিয় ডিভাইস সংখ্যা (user_devices)
    alt সক্রিয় ডিভাইস < 2
        Django->>DB: নতুন ডিভাইস রেজিস্টার (is_active = True)
        Django-->>Browser: 200 OK + Auth Token
    else ডিভাইস সংখ্যা == 2 এবং বর্তমান ডিভাইস নতুন
        Django-->>Browser: 409 Conflict (স্মার্ট সোয়াপ চ্যালেঞ্জ + pending_login_token)
        Customer->>Browser: যেকোনো ১টি পুরনো ডিভাইস রিমুভ নিশ্চিত
        Browser->>Django: POST /api/v1/auth/device/swap (pending_login_token)
        Django->>DB: পুরনো ডিভাইস নিষ্ক্রিয় ও নতুন ডিভাইস সক্রিয়
        Django-->>Browser: 200 OK + Auth Token
    end

    Note over Customer, Storage: ২. ক্লিন DRM রিডার ও ক্যানভাস রেন্ডারিং
    Customer->>Browser: My Library থেকে বই ওপেন
    Browser->>Django: GET /api/v1/ebooks/{id}/read-token
    Django->>DB: ভেরিফাই BookEntitlement (ACTIVE)
    Django-->>Browser: স্বল্পমেয়াদী রিডার টোকেন (15 Min TTL)
    Browser->>Django: GET /api/v1/ebooks/{id}/read-stream?token=...
    Django->>Storage: সিকিউর প্রাইভেট চাঙ্ক স্ট্রিম রিকোয়েস্ট
    Storage-->>Django: Raw PDF Stream Bytes
    Django-->>Browser: Chunks to In-Memory Buffer
    Browser->>Browser: PDF.js ক্যানভাসে রেন্ডার (No native PDF UI, No Floating Watermark)

    Note over Customer, Storage: ৩. পাইরেসি ইন্টারসেপশন ও DOM Wipe
    Customer->>Browser: Ctrl+P / Print রিকোয়েস্ট
    Browser->>Browser: CSS @media print { display: none !important }
    Browser->>Browser: onbeforeprint -> Destroy RAM Canvas Buffer
    Browser-->>Customer: সম্পূর্ণ ফাঁকা প্রিন্ট পেজ (Blank Print)

    Note over Customer, Storage: ৪. রিডিং প্রগ্রেস সিঙ্ক (Continue Reading)
    Browser->>Django: POST /api/v1/ebooks/{id}/progress (page: 42, offset: 0.65)
    Django->>DB: Upsert reading_progress
    Django-->>Browser: 200 OK
```

### ২. বাস্তবায়নের ফাইলসমূহ:
- `apps/users_auth/services/device_guard.py`: ২-ডিভাইস এনফোর্সমেন্ট, ফিঙ্গারপ্রিন্টিং ও সোয়াপ সার্ভিস।
- `apps/ebooks/services/drm_streamer.py`: সাইনড রিডার টোকেন জেনারেশন ও চাঙ্কড স্ট্রিমিং পাইপলাইন।
- `apps/web/src/components/reader/CanvasReader.tsx`: Next.js ক্লায়েন্ট-সাইড PDF.js ক্যানভাস কম্পোনেন্ট।
- `apps/web/src/components/reader/PrintInterceptor.ts`: প্রিন্ট ও কপি ইন্টারসেপ্টর।
- `apps/ebooks/api.py`: `/api/v1/ebooks/{id}/read-token`, `/api/v1/ebooks/{id}/read-stream`, `/api/v1/ebooks/{id}/progress`.

### ৩. স্পেসিফিকেশন ও সিকিউরিটি রুলস:
1. **স্মার্ট ২-ডিভাইস লক:**
   - প্রতি কাস্টমার একাউন্টে একই সাথে সর্বোচ্চ ২টি সক্রিয় ডিভাইস অনুমোদিত।
   - ৩য় ডিভাইসে লগইন প্রচেষ্টা হলে স্বয়ংক্রিয়ভাবে `409 Conflict` আসবে। গ্রাহক ওটিপি বা পাসওয়ার্ড ভেরিফিকেশনের মাধ্যমে আগের ১টি ডিভাইস বাদ দিয়ে নতুন ডিভাইসটি সক্রিয় করতে পারবেন (মাসে সর্বোচ্চ ২টি সোয়াপ)।
   - অ্যাডমিন প্যানেল থেকে ওয়ান-ক্লিকে যেকোনো ইউজারের সক্রিয় ডিভাইস রিসেট করার ক্ষমতা থাকবে।
2. **ক্লিন DRM ইন-প্ল্যাটফর্ম রিডার:**
   - **কোনো ফ্লোটিং ওয়াটারমার্ক নেই:** গ্রাহকের পড়ার স্বাচ্ছন্দ্য বজায় রাখতে স্ক্রিনে কোনো ভাসমান নাম বা ফোন নম্বরের ওয়াটারমার্ক থাকবে না।
   - **HTML5 ক্যানভাস রেন্ডারিং:** ব্রাউজারের নেটিভ PDF এম্বেড বা প্লাগইন সম্পূর্ণ পরিহার করে PDF.js দিয়ে মেমোরিতে প্রতিটি পেজ ক্যানভাস এলিমেন্টে ড্র করা হবে।
   - **প্রিন্ট ও কপি প্রিভেনশন:**
     - কীবোর্ড শর্টকাট (`Ctrl+P`, `Cmd+P`, `Ctrl+S`, `Ctrl+C`, `F12`) এবং রাইট-ক্লিক কনটেক্সট মেনু ব্লক থাকবে।
     - CSS প্রিন্ট স্টাইলে DOM ক্যানভাস হাইড থাকবে: `@media print { body * { display: none !important; } }`।
     - জাভাস্ক্রিপ্ট `window.onbeforeprint` ইভেন্টে মেমোরি থেকে ক্যানভাস ডাটা মুছে ফাঁকা সাদা পেজ প্রদর্শিত হবে।
3. **ডাউনলোডেবল পারমিশন সুইচ (`is_downloadable`):**
   - প্রতিটি বইয়ের জন্য অ্যাডমিন দ্বারা নির্ধারিত `is_downloadable` বুলিয়ান ফিল্ড চেক হবে।
   - `False` হলে: কোনো ডাউনলোড অপশন থাকবে না, শুধুমাত্র ক্লিন রিডারে পড়া যাবে।
   - `True` হলে: অনুমোদিত কাস্টমারকে একটি স্বল্পমেয়াদী সাইনড ওয়ান-টাইম ডাউনলোড লিংক দেওয়া হবে।
4. **রিডিং প্রগ্রেস ও কন্টিনিউ রিডিং (Continue Reading):**
   - প্রতিবার পেজ পরিবর্তন হলে বা প্রতি ১৫ সেকেন্ডে স্বয়ংক্রিয়ভাবে কাস্টমারের বর্তমান পেজ নম্বর ও স্ক্রোল পজিশন ব্যাকএন্ডে সেভ হবে।
   - কাস্টমার ১ম ডিভাইস বা ২য় যেকোনো ডিভাইস থেকে পুনরায় বইটিতে প্রবেশ করলে সরাসরি শেষ পঠিত পেজ ও জুম লেভেল থেকে রিজিউম হবে ("Continue Reading")।

### ৪. Definition of Done (DoD):
- [ ] ৩য় ডিভাইসে লগইন করার চেষ্টা করলে স্মার্ট সোয়াপ ডায়লগ আসে।
- [ ] রিডারে কোনো ফ্লোটিং ওয়াটারমার্ক ছাড়াই পরিষ্কার ঝকঝকে বাংলা টেক্সট রেন্ডার হয়।
- [ ] ব্রাউজারে `Ctrl+P` দিলে কোনো বইয়ের কনটেন্ট প্রিন্ট হয় না (ব্ল্যাঙ্ক পেজ আসে)।
- [ ] কাস্টমার পেজ পরিবর্তন করে ব্রাউজার বন্ধ করলেও পুনরায় প্রবেশের পর শেষ পেজ থেকে চালু হয়।

---

## 📊 ফেজ ৫: মার্কেটিং অ্যাট্রিবিউশন, Meta CAPI / GA4 ট্র্যাকিং ও প্রোডাকশন ডেপ্লয়মেন্ট (Phase 5)

### ১. উদ্দেশ্য:
কোন বিজ্ঞাপন বা প্রচারণা থেকে কত টাকার বই বিক্রি হয়েছে তা নিখুঁতভাবে জানার জন্য ৩০ দিনের UTM অ্যাট্রিবিউশন সিস্টেম তৈরি করা, Meta Conversions API (CAPI) ও GA4-এর মাধ্যমে শতভাগ সার্ভার-সাইড পেমেন্ট ট্র্যাকিং কার্যকর করা এবং পুরো সিস্টেম প্রোডাকশনে সফলভাবে ডেপ্লয় করা।

```mermaid
flowchart LR
    Ad["Facebook / Google Ad\n(With UTM Parameters)"] --> Click["কাস্টমার ওয়েবসাইট বা অ্যাপে প্রবেশ"]
    Click --> Engine["30-Day First/Last Touch\nUTM Attribution Engine"]
    Engine --> Cart["কার্ট ও চেকআউট"]
    Cart --> PaySuccess["bKash সার্ভার-ভেরিফাইড পেমেন্ট সম্পন্ন"]

    PaySuccess --> CAPI["Meta Conversions API (CAPI)\n(Server-to-Server Event Dispatch)"]
    PaySuccess --> GA4["GA4 Measurement Protocol\n(Server-to-Server Purchase)"]
    PaySuccess --> AdminDashboard["Admin Marketing Dashboard\n(ROAS, CPP, Spend vs Revenue)"]

    CAPI --> Deduplication["100% Deduplication Check\n(event_id = str(order.uuid))"]
```

### ২. বাস্তবায়নের ফাইলসমূহ:
- `apps/marketing/services/attribution_engine.py`: ৩০ দিনের কুকি ও ডাটাবেস ভিত্তিক UTM অ্যাট্রিবিউশন লজিক।
- `apps/marketing/services/meta_capi.py`: Meta Graph API Conversions Client (SHA-256 PII Hashing সহ)।
- `apps/marketing/services/ga4_protocol.py`: Google Analytics 4 Measurement Protocol ক্লায়েন্ট।
- `apps/marketing/api.py`: মার্কেটিং অ্যানালিটিক্স, ROAS ও ক্যাম্পেইন পারফরম্যান্স এপিআই।
- `apps/web/src/components/analytics/TrackingProvider.tsx`: ওয়েব পিক্সেল ও সার্ভার ইভেন্ট সিনক্রোনাইজার।

### ৩. স্পেসিফিকেশন ও প্রাইভেসি রুলস:
1. **মার্কেটিং অ্যাট্রিবিউশন ড্যাশবোর্ড:**
   - অ্যাডমিন ড্যাশবোর্ডে রিয়েলটাইমে প্রদর্শিত হবে:
     - Total Ad Spend
     - Total Revenue
     - Total Purchases
     - Cost Per Purchase (CPP)
     - Conversion Rate
     - Return on Ad Spend (ROAS)
     - Facebook বনাম Google Ads আয়ের তুলনা।
2. **মাল্টি-প্ল্যাটফর্ম ট্র্যাকিং ও সার্ভার CAPI:**
   - Website, Android এবং iOS অ্যাপের জন্য সমন্বিত ট্র্যাকিং আর্কিটেকচার।
   - শুধুমাত্র সফল ও সার্ভার-ভেরিফাইড পেমেন্টের পর `Purchase` ইভেন্ট ডিসপ্যাচ করা হবে।
   - ব্রাউজার পিক্সেল এবং সার্ভার CAPI-এর মধ্যে ১০০% ডুপ্লিকেশন রোধ করতে উভয় জায়গায় ইউনিক `event_id = str(order.uuid)` ব্যবহার করতে হবে।
3. **জিরো-লিকিজ প্রাইভেসি ও সিকিউরিটি নীতি:**
   - কাস্টমারের কোনো পাসওয়ার্ড, ওটিপি বা পেমেন্ট ক্রেডেনশিয়াল কখনো ট্র্যাকিং প্ল্যাটফর্মে পাঠানো সম্পূর্ণ নিষিদ্ধ।
   - কাস্টমারের ইমেইল ও ফোন নম্বর পাঠানোর পূর্বে আন্তর্জাতিক ফরম্যাটে নর্মালাইজ করে ক্রিপ্টোগ্রাফিক **SHA-256 হ্যাশ** তৈরি করে পাঠাতে হবে।
   - অ্যাডমিন ড্যাশবোর্ড থেকে ট্র্যাকিং পিক্সেল ও টোকেন ওয়ান-ক্লিকে সক্রিয় বা নিষ্ক্রিয় করার ব্যবস্থা থাকবে।
4. **প্রোডাকশন কন্টেইনারাইজেশন ও ডেপ্লয়মেন্ট:**
   - Caddy 2.8 রিভার্স প্রক্সি কনফিগারেশন (অটোমেটিক TLS, HTTP/3 QUIC, রিভার্স প্রক্সি টু ওয়েব ও এপিআই)।
   - Docker Compose স্ট্যাক ভ্যালিডেশন:
     - `porasuna-web` (Next.js 15, Port 3000)
     - `porasuna-api` (Django Ninja ASGI, Port 8000)
     - `porasuna-db` (PostgreSQL 16, Port 5432)
     - `porasuna-redis` (Redis 7, Port 6379)
     - `porasuna-worker` (ARQ Background Worker)
     - `porasuna-caddy` (Ports 80, 443)

### ৪. Definition of Done (DoD):
- [ ] ফেসবুক ও গুগল অ্যাডের UTM প্যারামিটার অর্ডারের সাথে ডাটাবেসে সেভ হয়।
- [ ] bKash পেমেন্ট সফল হওয়ার পর ব্যাকএন্ড থেকে Meta CAPI-তে হ্যাশড ডেটা সহ Purchase ইভেন্ট চলে যায়।
- [ ] অ্যাডমিন ড্যাশবোর্ডে ক্যাম্পেইন ভিত্তিক বিক্রয়, খরচ ও ROAS সঠিকভাবে ক্যালকুলেট হয়।
- [ ] ডকার কম্পোজ প্রোডাকশন স্ট্যাক সমস্ত কন্টেইনার নিয়ে নিরবচ্ছিন্নভাবে চালু থাকে।

---

## 📈 প্রজেক্ট বাস্তবায়ন ট্র্যাকিং চেকলিস্ট (Execution Checklist)

| ফেজ | টাস্ক বিবরণী | স্ট্যাটাস |
| :--- | :--- | :---: |
| **ফেজ ০** | লিগেসি কোডবেস ডিকাপলিং ও ক্লিন মনোরেপো কাঠামো | ⏳ প্রস্তুত |
| **ফেজ ১** | ২৪টি পোস্টগ্রেস টেবিল তৈরি, মাইগ্রেশন ও ডাটাবেস সিডিং | ⏳ প্রস্তুত |
| **ফেজ ২** | ডুয়াল স্টোরেজ ইঞ্জিন (Google Drive API + Server Storage) | ⏳ প্রস্তুত |
| **ফেজ ৩** | কমার্স, চেকআউট, কুপন ও bKash সার্ভার-টু-সার্ভার পেমেন্ট | ⏳ প্রস্তুত |
| **ফেজ ৪** | স্মার্ট ২-ডিভাইস লক, ক্লিন ইন-প্ল্যাটফর্ম DRM রিডার ও Continue Reading | ⏳ প্রস্তুত |
| **ফেজ ৫** | মার্কেটিং অ্যাট্রিবিউশন, Meta CAPI / GA4 ট্র্যাকিং ও প্রোডাকশন ডেপ্লয়মেন্ট | ⏳ প্রস্তুত |

---
*মাস্টার বাস্তবায়ন রোডম্যাপ অনুমোদিত এবং বাস্তবায়নের জন্য সম্পূর্ণ প্রস্তুত।*
