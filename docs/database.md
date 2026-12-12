> [!WARNING]
> **AUTHORITATIVE RECONCILIATION NOTICE (2026 Reconstruction):**  
> This specification documents a stale **24-table** pivot design. The live Django schema contains **50 models / tables** and **35 migrations** across 5 domain apps (`core_platform`: 3, `users_auth`: 9, `ebooks`: 12, `commerce`: 24, `marketing`: 2).  
> **Use Canonical Schema:** [`DATABASE_SCHEMA.md`](./reconstruction/DATABASE_SCHEMA.md), [`DATABASE_ERD.md`](./reconstruction/DATABASE_ERD.md), and [`DATABASE_MIGRATION_HISTORY.md`](./reconstruction/DATABASE_MIGRATION_HISTORY.md).

# 🗄️ PORASUNA — Master Database Schema Reference Specification (`database.md`)

> **নথিপত্র সংস্করণ (Document Version):** 2.0.0 (Audited & Production-Approved E-Book Marketplace Schema)  
> **ক্যানোনিকাল ফাইল পাথ:** `porasuna.com/database.md` (প্রজেক্ট রুট মিরর: `database.md`, `database-schema.md`)  
> **প্রাইমারি ডেটাবেস ইঞ্জিন:** PostgreSQL 16.x (Alpine Linux, UTF-8 Encoding)  
> **ক্যাশিং ও কনকারেন্সি লক ইঞ্জিন:** Redis 7.x (Port 6379, ২-ডিভাইস লক, সেশন ম্যানেজমেন্ট ও কুপন স্লট লক)  
> **টাইমজোন পলিসি (Timezone Standard):** `Asia/Dhaka` (UTC+06:00), ডাটাবেস লেভেলে কঠোরভাবে `TIMESTAMPTZ` (UTC)  
> **আর্থিক প্রিসিশন স্ট্যান্ডার্ড (Monetary Precision):** সমস্ত আর্থিক ও মূল্যের ফিল্ড কঠোরভাবে **`NUMERIC(14,2)`**, রাউন্ডিং `ROUND_HALF_UP`  
> **সোর্স ভিত্তি:** `PRD.md` (v1.0.0), `architecture.md` (v4.0.0), `plan.md` (v2.0.0), `prompt.md` (v4.0.0)  
> **আর্কিটেকচারাল স্কোপ:** সম্পূর্ণ অপ্টিমাইজড **২৪টি কোর টেবিল**, ৬টি কার্যকরী ডোমেন, ০টি অপ্রয়োজনীয় লিগেসি টেবিল  

---

## ১. ভূমিকা ও ডাটাবেস ডিজাইন মূলনীতি (Database Design Principles)

**PORASUNA** ডিজিটাল ই-বুক মার্কেটপ্লেসের ডেটাবেস আর্কিটেকচারটি একটি হাই-পারফরম্যান্স, সিকিউর এবং ডেটা অখণ্ডতা-নিশ্চিতকারী রিলেশনাল মডেলে ডিজাইন করা হয়েছে। পুরোনো হাইব্রিড LMS/Exam/Physical Books-এর অপ্রয়োজনীয় ৪৩টি টেবিল সম্পূর্ণ বাদ দিয়ে ডিজিটাল ই-বুক ইকমার্স, ডুয়াল স্টোরেজ এবং সুরক্ষিত ক্যানভাস রিডিংয়ের জন্য **২৪টি সুসংগঠিত টেবিল** নির্ধারণ করা হয়েছে।

### মূল ডিজাইন প্রিন্সিপালসমূহ:
1. **ক্রিপ্টোগ্রাফিক প্রাইমারি কি (UUIDv4 / gen_random_uuid()):**
   সমস্ত কোর এনটিটিতে (`users`, `ebooks`, `orders`, `payments`, `book_entitlements`) `UUID` প্রাইমারি কি হিসেবে ব্যবহৃত হয়েছে। এটি আইডি গণনা (enumeration attack) এবং বহিঃস্থ স্ক্র্যাপিং সম্পূর্ণ প্রতিরোধ করে।
2. **ওভারফ্লো-প্রুফ আর্থিক নির্ভুলতা (`NUMERIC(14,2)`):**
   বইয়ের বিক্রয়মূল্য, অর্ডার টোটাল, ডিসকাউন্ট, ট্যাক্স, এবং বিজ্ঞাপন খরচের প্রতিটি কলামে `NUMERIC(14,2)` নির্ধারিত। কোনো অবস্থাতেই `float` বা `double` ব্যবহার নিষিদ্ধ।
3. **আন্তর্জাতিক ফোন ফরম্যাট (E.164):**
   ব্যবহারকারীর ফোন নম্বর কঠোরভাবে E.164 ফরম্যাটে (`+8801[3-9]\d{8}`) ইউনিক কনস্ট্রেইন্ট সহ সংরক্ষিত হবে।
4. **ইমিউটেবল আর্থিক রেকর্ড (Immutable Financial Records):**
   অর্ডার, পেমেন্ট ও ইনভয়েস রেকর্ড কখনো `DELETE` বা সরাসরি পরিবর্তন করা যাবে না। ভুল সংশোধন বা টাকা ফেরতের জন্য ডেডিকেটেড `refunds` টেবিল ব্যবহৃত হবে।
5. **স্মার্ট ২-ডিভাইস লক ও দ্রুত চেক:**
   `user_devices` টেবিলে `(user_id, is_active)` এবং `device_fingerprint`-এর ওপর ইউনিক কম্পোজিট ইনডেক্স রাখা হয়েছে যাতে সাব-মিলিসেকেন্ডে ডিভাইস সীমা যাচাই করা যায়।
6. **জিরো-লিকিজ ট্র্যাকিং ও ইভেন্ট ডিডুপ্লিকেশন:**
   `marketing_events` টেবিলে `(order_id, event_name)` ইউনিক কনস্ট্রেইন্ট এবং `event_id = str(order.uuid)` নিশ্চিত করে যে কোনো বিজ্ঞাপন কনভার্সন দুইবার গণনা হবে না।

---

## ২. সত্তা-সম্পর্ক চিত্র (Entity-Relationship Diagram — 24 Tables)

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

---

## ৩. ডোমেন ১: ইউজার, রোলস, ডিভাইস ও সেশন (Domain 1: Users & Auth — 5 Tables)

### ৩.১ `users` (গ্রাহক ও অ্যাডমিন মূল অ্যাকাউন্ট)
সিস্টেমের সমস্ত গ্রাহক, অ্যাডমিনিস্ট্রেটর এবং সাপোর্ট এজেন্টের কেন্দ্রীয় অ্যাকাউন্ট রেকর্ড।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | ডিফল্ট মান | বিবরণ |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY | `gen_random_uuid()` | ইউনিক ইউজার আইডেন্টিফায়ার |
| `email` | `VARCHAR(255)` | UNIQUE, NULLABLE | `NULL` | কাস্টমার/অ্যাডমিন ইমেইল |
| `phone` | `VARCHAR(20)` | UNIQUE, NULLABLE | `NULL` | E.164 ফরম্যাট (`+8801XXXXXXXXX`) |
| `password_hash` | `VARCHAR(255)` | NOT NULL | — | Argon2id ক্রিপ্টোগ্রাফিক হ্যাশ |
| `first_name` | `VARCHAR(100)` | NOT NULL | — | ব্যবহারকারীর প্রথম নাম |
| `last_name` | `VARCHAR(100)` | NULLABLE | `NULL` | ব্যবহারকারীর শেষ নাম |
| `avatar_url` | `TEXT` | NULLABLE | `NULL` | প্রোফাইল ছবির লিংক |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | অ্যাকাউন্ট সক্রিয় কিনা |
| `is_staff` | `BOOLEAN` | NOT NULL | `FALSE` | অ্যাডমিন প্যানেল এক্সেস অনুমতি |
| `is_superuser` | `BOOLEAN` | NOT NULL | `FALSE` | সুপার অ্যাডমিন পারমিশন |
| `email_verified`| `BOOLEAN` | NOT NULL | `FALSE` | ইমেইল যাচাইকৃত কিনা |
| `phone_verified`| `BOOLEAN` | NOT NULL | `FALSE` | ফোন নম্বর যাচাইকৃত কিনা |
| `last_login_at` | `TIMESTAMPTZ` | NULLABLE | `NULL` | শেষ সফল লগইন টাইমস্ট্যাম্প |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | অ্যাকাউন্ট সৃষ্টির সময় |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | শেষ আপডেটের সময় |

- **ইনডেক্সসমূহ:**
  - `idx_users_email` (B-Tree on `email` WHERE `email IS NOT NULL`)
  - `idx_users_phone` (B-Tree on `phone` WHERE `phone IS NOT NULL`)
  - `idx_users_created_at` (B-Tree on `created_at DESC`)

---

### ৩.২ `roles` (সিস্টেম ভূমিকা ও পারমিশন)
সিস্টেমের রোলসমূহ সংজ্ঞায়িত করে।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | ডিফল্ট মান | বিবরণ |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `VARCHAR(30)` | PRIMARY KEY | — | রোলের নাম (`SUPER_ADMIN`, `CUSTOMER`, `SUPPORT_AGENT`) |
| `name` | `VARCHAR(100)` | NOT NULL | — | রোলের পূর্ণ নাম |
| `description` | `TEXT` | NULLABLE | `NULL` | রোলের দায়িত্ব ও বিবরণ |
| `is_system_role`| `BOOLEAN` | NOT NULL | `TRUE` | সিস্টেম ডিফল্ট রোল কিনা |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | রোল সৃষ্টির সময় |

---

### ৩.৩ `user_roles` (ইউজার ও রোলের ম্যাপিং)
ব্যবহারকারীদের সাথে রোলের বহু-থেকে-বহু (Many-to-Many) সম্পর্ক।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PRIMARY KEY, GENERATED ALWAYS AS IDENTITY | রো আইডি |
| `user_id` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE CASCADE | ইউজার রেফারেন্স |
| `role_id` | `VARCHAR(30)` | NOT NULL, REFERENCES `roles(id)` ON DELETE RESTRICT | রোল রেফারেন্স |
| `assigned_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | রোল বরাদ্দের সময় |
| `assigned_by` | `UUID` | NULLABLE, REFERENCES `users(id)` ON DELETE SET NULL | যে অ্যাডমিন অ্যাসাইন করেছেন |

- **কনস্ট্রেইন্ট:** `UNIQUE(user_id, role_id)`

---

### ৩.৪ `user_devices` (নিবন্ধিত ডিভাইস — স্মার্ট ২-ডিভাইস লক)
গ্রাহকের অনুমোদিত ডিভাইস ট্র্যাকিং। সর্বোচ্চ ২টি সক্রিয় ডিভাইস অনুমোদিত।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | ডিফল্ট মান | বিবরণ |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY | `gen_random_uuid()` | ডিভাইস রেকর্ড আইডি |
| `user_id` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE CASCADE | গ্রাহক রেফারেন্স |
| `device_fingerprint`| `VARCHAR(64)` | NOT NULL | — | ব্রাউজার/অ্যাপ ক্রিপ্টোগ্রাফিক ফিঙ্গারপ্রিন্ট |
| `device_name` | `VARCHAR(128)` | NOT NULL | — | ডিভাইসের নাম (যেমন: Chrome Windows, iPhone 15) |
| `device_type` | `VARCHAR(30)` | NOT NULL | `'WEB'` | ডিভাইসের ধরন (`WEB`, `ANDROID`, `IOS`) |
| `user_agent` | `TEXT` | NOT NULL | — | ক্লায়েন্ট ব্রাউজার ইউজার এজেন্ট স্ট্রিং |
| `ip_address` | `INET` | NOT NULL | — | রেজিস্ট্রেশন বা শেষ সক্রিয় আইপি |
| `is_active` | `BOOLEAN` | NOT NULL | `TRUE` | ডিভাইসটি সক্রিয় অনুমোদিত কিনা |
| `registered_at`| `TIMESTAMPTZ` | NOT NULL | `NOW()` | ডিভাইস নিবন্ধনের সময় |
| `last_active_at`| `TIMESTAMPTZ` | NOT NULL | `NOW()` | শেষ রিকোয়েস্টের সময় |

- **কনস্ট্রেইন্ট:** `UNIQUE(user_id, device_fingerprint)`
- **ইনডেক্স:** `idx_user_devices_active` (B-Tree on `user_id, is_active`)

---

### ৩.৫ `user_sessions` (ব্যবহারকারী সক্রিয় সেশন)
JWT রিফ্রেশ টোকেন ও সক্রিয় সেশন ট্র্যাকিং।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | সেশন আইডি |
| `user_id` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE CASCADE | ইউজার রেফারেন্স |
| `device_id` | `UUID` | NULLABLE, REFERENCES `user_devices(id)` ON DELETE CASCADE | ডিভাইস রেফারেন্স |
| `refresh_token_hash`| `VARCHAR(64)` | NOT NULL, UNIQUE | SHA-256 রিফ্রেশ টোকেন হ্যাশ |
| `ip_address` | `INET` | NOT NULL | ক্লায়েন্ট আইপি |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL | সেশনের মেয়াদোত্তীর্ণ সময় |
| `is_revoked` | `BOOLEAN` | NOT NULL, DEFAULT `FALSE` | সেশন বাতিল করা হয়েছে কিনা |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | সেশন শুরুর সময় |

---

## ৪. ডোমেন ২: ই-বুক ক্যাটালগ ও ডুয়াল স্টোরেজ ইঞ্জিন (Domain 2: E-Book Catalog & Storage — 5 Tables)

### ৪.১ `ebook_categories` (ই-বুক ক্যাটাগরি ও সাব-ক্যাটাগরি)
ই-বুকের বিষয়ভিত্তিক শ্রেণিবিভাগ।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | ক্যাটাগরি আইডি |
| `name` | `VARCHAR(150)` | NOT NULL | ক্যাটাগরির নাম (যেমন: বিজ্ঞান, সাহিত্য, ক্যারিয়ার) |
| `slug` | `VARCHAR(160)` | NOT NULL, UNIQUE | এসইও বান্ধব স্লাগ (`biggan`, `sahitya`) |
| `parent_id` | `UUID` | NULLABLE, REFERENCES `ebook_categories(id)` ON DELETE SET NULL | সাব-ক্যাটাগরির প্যারেন্ট |
| `icon_url` | `TEXT` | NULLABLE | ক্যাটাগরি আইকন ইমেজ |
| `display_order`| `INT` | NOT NULL, DEFAULT `0` | প্রদর্শনের ক্রম |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | সক্রিয় কিনা |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | তৈরির সময় |

---

### ৪.২ `ebook_authors` (লেখক পরিচিতি)
ই-বুকের লেখক ও প্রকাশনা পরিচিতি।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | লেখক আইডি |
| `name` | `VARCHAR(150)` | NOT NULL | লেখকের নাম |
| `slug` | `VARCHAR(160)` | NOT NULL, UNIQUE | লেখকের স্লাগ |
| `bio` | `TEXT` | NULLABLE | লেখকের সংক্ষিপ্ত জীবনবৃত্তান্ত |
| `avatar_url` | `TEXT` | NULLABLE | লেখকের ছবি |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | সক্রিয় কিনা |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | যুক্ত করার সময় |

---

### ৪.৩ `ebooks` (ডিজিটাল ই-বুক মূল টেবিল)
ই-বুকের সমস্ত মেটাডেটা, মূল্য এবং পারমিশন পলিসি।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | ডিফল্ট মান | বিবরণ |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY | `gen_random_uuid()` | বইয়ের মূল আইডি |
| `title` | `VARCHAR(255)` | NOT NULL | — | বইয়ের শিরোনাম |
| `slug` | `VARCHAR(280)` | NOT NULL, UNIQUE | — | এসইও বান্ধব ইউআরএল স্লাগ |
| `category_id` | `UUID` | NOT NULL, REFERENCES `ebook_categories(id)` ON DELETE RESTRICT | ক্যাটাগরি রেফারেন্স |
| `author_id` | `UUID` | NOT NULL, REFERENCES `ebook_authors(id)` ON DELETE RESTRICT | লেখক রেফারেন্স |
| `regular_price`| `NUMERIC(14,2)`| NOT NULL | — | নিয়মিত বাজার মূল্য |
| `sale_price` | `NUMERIC(14,2)`| NOT NULL | — | বিক্রয় মূল্য |
| `cover_image_url`| `TEXT` | NOT NULL | — | প্রচ্ছদ ছবির ইউআরএল |
| `description` | `TEXT` | NULLABLE | `NULL` | বইয়ের পূর্ণ বিবরণ |
| `total_pages` | `INT` | NOT NULL, DEFAULT `0` | `0` | মোট পৃষ্ঠা সংখ্যা |
| `is_downloadable`| `BOOLEAN` | NOT NULL | `FALSE` | ডাউনলোড অনুমতি সুইচ (True=DL, False=Only DRM Reader) |
| `storage_provider`| `VARCHAR(20)` | NOT NULL | `'server_local'` | স্টোরেজ চ্যানেল (`google_drive` অথবা `server_local`) |
| `status` | `VARCHAR(20)` | NOT NULL | `'DRAFT'` | অবস্থা (`DRAFT`, `PUBLISHED`, `ARCHIVED`) |
| `published_at` | `TIMESTAMPTZ` | NULLABLE | `NULL` | প্রকাশের সময় |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | সৃষ্টির সময় |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | আপডেটের সময় |

- **কনস্ট্রেইন্ট:** `CHECK (sale_price <= regular_price)`
- **ইনডেক্সসমূহ:**
  - `idx_ebooks_slug` (B-Tree on `slug`)
  - `idx_ebooks_category_status` (B-Tree on `category_id, status`)
  - `idx_ebooks_author` (B-Tree on `author_id`)

---

### ৪.৪ `ebook_files` (ডুয়াল স্টোরেজ ফাইল রেফারেন্স)
Google Drive এবং Private Server Storage-এর আপলোডকৃত ফাইল ও ক্রিপ্টোগ্রাফিক চেকসাম।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | ফাইল রেকর্ড আইডি |
| `ebook_id` | `UUID` | NOT NULL, REFERENCES `ebooks(id)` ON DELETE CASCADE | সংশ্লিষ্ট ই-বুক |
| `storage_provider`| `VARCHAR(20)` | NOT NULL | `'google_drive'` অথবা `'server_local'` |
| `file_path_or_id`| `VARCHAR(500)` | NOT NULL | ড্রাইভ File ID অথবা লোকাল পাথ `/data/ebook_storage/<uuid>.pdf` |
| `file_format` | `VARCHAR(10)` | NOT NULL, DEFAULT `'pdf'` | ফরম্যাট (`pdf` বা `epub`) |
| `file_size_bytes`| `BIGINT` | NOT NULL | ফাইলের সঠিক বাইট সাইজ |
| `sha256_hash` | `CHAR(64)` | NOT NULL | ফাইলের ইন্টিগ্রিটি চেকসাম (SHA-256) |
| `is_sample` | `BOOLEAN` | NOT NULL, DEFAULT `FALSE` | এটি ফ্রি স্যাম্পল প্রিভিউ ফাইল কিনা |
| `uploaded_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | আপলোডের সময় |

- **কনস্ট্রেইন্ট:** `UNIQUE(ebook_id, is_sample)`

---

### ৪.৫ `storage_connections` (স্টোরেজ চ্যানেল কনফিগারেশন)
গুগল ড্রাইভ ও সার্ভার স্টোরেজ ক্রেডেনশিয়াল ও মনিটরিং কনফিগারেশন।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `VARCHAR(30)` | PRIMARY KEY | কানেকশন নাম (`google_drive_primary`, `server_local_primary`) |
| `provider` | `VARCHAR(20)` | NOT NULL | `'google_drive'` অথবা `'server_local'` |
| `credentials_json`| `JSONB` | NULLABLE | এনক্রিপ্টেড সার্ভিস অ্যাকাউন্ট ক্রেডেনশিয়াল |
| `base_path_or_folder_id`| `VARCHAR(255)`| NOT NULL | ড্রাইভ ডেডিকেটেড ফোল্ডার আইডি বা লোকাল মাউন্ট পাথ |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | চ্যানেলটি সক্রিয় কিনা |
| `health_status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'HEALTHY'` | স্ট্যাটাস (`HEALTHY`, `WARNING`, `DOWN`) |
| `last_checked_at`| `TIMESTAMPTZ`| NOT NULL, DEFAULT `NOW()` | শেষ হেলথ চেক সময় |

---

## ৫. ডোমেন ৩: কমার্স, অর্ডার, কুপন ও পেমেন্ট (Domain 3: Commerce & Payments — 8 Tables)

### ৫.১ `orders` (অর্ডার হেডার)
ডিজিটাল ই-বুক ক্রয়ের মূল অর্ডার রেকর্ড।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | ডিফল্ট মান | বিবরণ |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY | `gen_random_uuid()` | অর্ডারের ক্রিপ্টোগ্রাফিক আইডি |
| `order_number` | `VARCHAR(32)` | NOT NULL, UNIQUE | — | মানবপাঠ্য নম্বর (`ORD-YYYYMMDD-XXXX`) |
| `user_id` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE RESTRICT | ক্রেতা গ্রাহক |
| `subtotal_amount`| `NUMERIC(14,2)`| NOT NULL | `0.00` | মোট সাধারণ মূল্য |
| `discount_amount`| `NUMERIC(14,2)`| NOT NULL | `0.00` | কুপন বা প্রোমোশন ডিসকাউন্ট |
| `payable_amount` | `NUMERIC(14,2)`| NOT NULL | — | গ্রাহকের চূড়ান্ত পরিশোধযোগ্য অঙ্ক |
| `currency` | `VARCHAR(3)` | NOT NULL | `'BDT'` | মুদ্রা কোড (`BDT`) |
| `order_status` | `VARCHAR(30)` | NOT NULL | `'PENDING'` | অবস্থা (`PENDING`, `COMPLETED`, `FAILED`, `CANCELLED`) |
| `utm_source` | `VARCHAR(100)` | NULLABLE | `NULL` | মার্কেটিং সোর্স (`facebook`, `google`) |
| `utm_campaign` | `VARCHAR(150)` | NULLABLE | `NULL` | ক্যাম্পেইন নাম |
| `completed_at` | `TIMESTAMPTZ` | NULLABLE | `NULL` | সফল পেমেন্ট ও সম্পন্ন হওয়ার সময় |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | অর্ডার তৈরির সময় |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | শেষ পরিবর্তনের সময় |

- **কনস্ট্রেইন্ট:** `CHECK (payable_amount = subtotal_amount - discount_amount)`
- **ইনডেক্স:** `idx_orders_user_status` (B-Tree on `user_id, order_status`)

---

### ৫.২ `order_items` (অর্ডার আইটেম ও মূল্যের স্ন্যাপশট)
প্রতিটি অর্ডারে অন্তর্ভুক্ত নির্দিষ্ট ই-বুকের অপরিবর্তনীয় মূল্যের রেকর্ড।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | আইটেম আইডি |
| `order_id` | `UUID` | NOT NULL, REFERENCES `orders(id)` ON DELETE CASCADE | মূল অর্ডার রেফারেন্স |
| `ebook_id` | `UUID` | NOT NULL, REFERENCES `ebooks(id)` ON DELETE RESTRICT | ক্রয়কৃত ই-বুক রেফারেন্স |
| `unit_price` | `NUMERIC(14,2)`| NOT NULL | বইয়ের মূল রেগুলার মূল্য স্ন্যাপশট |
| `final_price`| `NUMERIC(14,2)`| NOT NULL | ডিসকাউন্ট পরবর্তী চূড়ান্ত বিক্রয়মূল্য |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | যুক্ত করার সময় |

- **কনস্ট্রেইন্ট:** `UNIQUE(order_id, ebook_id)` (এক অর্ডারে একই বই দুইবার যোগ হওয়া নিষিদ্ধ)

---

### ৫.৩ `payments` (bKash পেমেন্ট ট্রানজ্যাকশন)
সার্ভার-টু-সার্ভার ভেরিফাইড পেমেন্ট ট্রানজ্যাকশন হিস্ট্রি।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | পেমেন্ট আইডি |
| `order_id` | `UUID` | NOT NULL, REFERENCES `orders(id)` ON DELETE RESTRICT | অর্ডার রেফারেন্স |
| `gateway` | `VARCHAR(30)` | NOT NULL, DEFAULT `'bkash'` | গেটওয়ে (`bkash`) |
| `transaction_id`| `VARCHAR(100)`| NULLABLE, UNIQUE | গেটওয়ের অফিসিয়াল TrxID |
| `payment_id` | `VARCHAR(100)`| NOT NULL, UNIQUE | bKash PaymentID |
| `amount` | `NUMERIC(14,2)`| NOT NULL | পরিশোধিত সঠিক টাকার অঙ্ক |
| `currency` | `VARCHAR(3)` | NOT NULL, DEFAULT `'BDT'` | কারেন্সি |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'PENDING'` | অবস্থা (`PENDING`, `SUCCESS`, `FAILED`) |
| `raw_gateway_response`| `JSONB`| NULLABLE | গেটওয়ের অরিজিনাল অডিট রেসপন্স |
| `verified_at` | `TIMESTAMPTZ` | NULLABLE | সার্ভার রিকোয়েরি সম্পন্ন হওয়ার সময় |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | পেমেন্ট শুরুর সময় |

---

### ৫.৪ `invoices` (বিল ও ইনভয়েস)
সফল বিক্রয়ের পর গ্রাহকের জন্য স্বয়ংক্রিয়ভাবে তৈরি ইনভয়েস।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | ইনভয়েস আইডি |
| `invoice_number`| `VARCHAR(32)` | NOT NULL, UNIQUE | ইনভয়েস নম্বর (`INV-YYYYMMDD-XXXX`) |
| `order_id` | `UUID` | NOT NULL, REFERENCES `orders(id)` ON DELETE RESTRICT | অর্ডার রেফারেন্স |
| `user_id` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE RESTRICT | গ্রাহক রেফারেন্স |
| `total_amount` | `NUMERIC(14,2)`| NOT NULL | ইনভয়েসের মোট অঙ্ক |
| `pdf_url` | `TEXT` | NULLABLE | রেন্ডারকৃত ইনভয়েস ডাউনলোড পাথ |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | জারির সময় |

---

### ৫.৫ `refunds` (রিফান্ড ও পেমেন্ট রিভার্সাল)
অ্যাডমিন দ্বারা অনুমোদিত রিফান্ড রেকর্ড।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | রিফান্ড আইডি |
| `order_id` | `UUID` | NOT NULL, REFERENCES `orders(id)` ON DELETE RESTRICT | অর্ডার রেফারেন্স |
| `payment_id` | `UUID` | NOT NULL, REFERENCES `payments(id)` ON DELETE RESTRICT | পেমেন্ট রেফারেন্স |
| `amount` | `NUMERIC(14,2)`| NOT NULL | রিফান্ডের সঠিক অঙ্ক |
| `reason` | `TEXT` | NOT NULL | রিফান্ডের সুনির্দিষ্ট কারণ |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `'COMPLETED'` | অবস্থা (`PENDING`, `COMPLETED`, `REJECTED`) |
| `gateway_refund_id`| `VARCHAR(100)`| NULLABLE | bKash রিফান্ড TrxID |
| `approved_by` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE RESTRICT | অনুমোদনকারী অ্যাডমিন |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | রিফান্ডের সময় |

---

### ৫.৬ `coupons` (ডিসকাউন্ট কুপন)
প্রচারণামূলক ডিসকাউন্ট কোড ও পলিসি।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | কুপন আইডি |
| `code` | `VARCHAR(50)` | NOT NULL, UNIQUE | কুপন কোড (যেমন: `EID2026`) |
| `discount_type`| `VARCHAR(20)` | NOT NULL | `'PERCENTAGE'` অথবা `'FIXED_AMOUNT'` |
| `discount_value`| `NUMERIC(14,2)`| NOT NULL | ডিসকাউন্টের পরিমাণ (যেমন: ২০% বা ৳১০০) |
| `max_discount_cap`| `NUMERIC(14,2)`| NULLABLE | পার্সেন্টেজের ক্ষেত্রে সর্বোচ্চ ডিসকাউন্ট সীমা |
| `min_order_amount`| `NUMERIC(14,2)`| NOT NULL, DEFAULT `0.00` | কুপন প্রযোজ্য হওয়ার ন্যূনতম ক্রয়মূল্য |
| `valid_from` | `TIMESTAMPTZ` | NOT NULL | মেয়াদের শুরুর সময় |
| `valid_until` | `TIMESTAMPTZ` | NOT NULL | মেয়াদের শেষ সময় |
| `usage_limit_total`| `INT` | NULLABLE | প্ল্যাটফর্মে মোট ব্যবহারের সর্বোচ্চ সীমা |
| `usage_limit_per_user`| `INT` | NOT NULL, DEFAULT `1` | প্রতি গ্রাহকের সর্বোচ্চ ব্যবহারের সীমা |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | সক্রিয় কিনা |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | তৈরির সময় |

---

### ৫.৭ `coupon_usages` (কুপন ব্যবহার অডিট লগ)
কুপনের সফল ক্লেইম অডিট ট্রেইল।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | ইউসেজ আইডি |
| `coupon_id` | `UUID` | NOT NULL, REFERENCES `coupons(id)` ON DELETE RESTRICT | ব্যবহৃত কুপন |
| `user_id` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE RESTRICT | ব্যবহারকারী গ্রাহক |
| `order_id` | `UUID` | NOT NULL, UNIQUE, REFERENCES `orders(id)` ON DELETE CASCADE | সংশ্লিষ্ট অর্ডার |
| `discount_applied_amount`| `NUMERIC(14,2)`| NOT NULL | মোট কত টাকা ছাড় দেওয়া হয়েছে |
| `used_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | ব্যবহারের সময় |

---

### ৫.৮ `coupon_reservations` (চেকআউট কনকারেন্সি স্লট রিজার্ভেশন)
চেকআউট পেজে কুপন কনকারেন্সি রেস কন্ডিশন রোধে ১৫ মিনিটের সাময়িক লক।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | রিজার্ভেশন আইডি |
| `coupon_id` | `UUID` | NOT NULL, REFERENCES `coupons(id)` ON DELETE CASCADE | কুপন রেফারেন্স |
| `user_id` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE CASCADE | ইউজার রেফারেন্স |
| `reserved_until`| `TIMESTAMPTZ`| NOT NULL | লকের মেয়াদ (ডিফল্ট: তৈরির সময় + ১৫ মিনিট) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | রিজার্ভের সময় |

---

## ৬. ডোমেন ৪: লাইব্রেরি, ডিজিটাল এক্সেস ও রিডিং প্রগ্রেস (Domain 4: Library & DRM — 2 Tables)

### ৬.১ `book_entitlements` (বইয়ের লাইব্রেরি অ্যাক্টিভেশন ও ডিজিটাল অধিকার)
সার্ভার-ভেরিফাইড পেমেন্টের পর গ্রাহককে বই পড়ার স্বয়ংক্রিয় অনুমতি প্রদান।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | ডিফল্ট মান | বিবরণ |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY | `gen_random_uuid()` | এনটাইটেলমেন্ট আইডি |
| `user_id` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE CASCADE | গ্রাহক রেফারেন্স |
| `ebook_id` | `UUID` | NOT NULL, REFERENCES `ebooks(id)` ON DELETE RESTRICT | বইয়ের রেফারেন্স |
| `order_id` | `UUID` | NOT NULL, REFERENCES `orders(id)` ON DELETE RESTRICT | যে অর্ডারের মাধ্যমে প্রাপ্ত |
| `is_download_allowed`| `BOOLEAN` | NOT NULL | `FALSE` | ডাউনলোড অনুমতি (বইয়ের সেটিংস থেকে কপি হয়) |
| `status` | `VARCHAR(20)` | NOT NULL | `'ACTIVE'` | অবস্থা (`ACTIVE`, `REVOKED`) |
| `granted_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | অধিকার সক্রিয় হওয়ার সময় |
| `revoked_at` | `TIMESTAMPTZ` | NULLABLE | `NULL` | অধিকার বাতিল হওয়ার সময় (রিফান্ডের ক্ষেত্রে) |

- **কনস্ট্রেইন্ট:** `UNIQUE(user_id, ebook_id)` (গ্রাহক একটি বই একবারই কিনতে পারেন)
- **ইনডেক্স:** `idx_entitlements_lookup` (B-Tree on `user_id, ebook_id, status`)

---

### ৬.২ `reading_progress` (কন্টিনিউ রিডিং ও পেজ ট্র্যাকিং)
উভয় ডিভাইসে শেষ পঠিত পেজ ও স্ক্রোল পজিশনের নিরবচ্ছিন্ন সিঙ্ক্রোনাইজেশন।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | ডিফল্ট মান | বিবরণ |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY | `gen_random_uuid()` | প্রগ্রেস রেকর্ড আইডি |
| `user_id` | `UUID` | NOT NULL, REFERENCES `users(id)` ON DELETE CASCADE | পাঠক গ্রাহক |
| `ebook_id` | `UUID` | NOT NULL, REFERENCES `ebooks(id)` ON DELETE CASCADE | যে বইটি পড়ছেন |
| `last_read_page`| `INT` | NOT NULL | `1` | শেষ পঠিত পেজ নম্বর |
| `total_pages` | `INT` | NOT NULL | — | বইয়ের মোট পৃষ্ঠা |
| `scroll_offset_ratio`| `NUMERIC(5,4)`| NOT NULL | `0.0000` | পেজের ভেতরে স্ক্রোল অবস্থান (০.০০০০ থেকে ১.০০০০) |
| `reading_percentage`| `NUMERIC(5,2)` | NOT NULL | `0.00` | পড়ার অগ্রগতির শতকরা হার |
| `last_device_name` | `VARCHAR(128)` | NULLABLE | `NULL` | শেষ যে ডিভাইস থেকে পড়া হয়েছে |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | `NOW()` | শেষ প্রগ্রেস সিঙ্কের সময় |

- **কনস্ট্রেইন্ট:** `UNIQUE(user_id, ebook_id)`
- **ইনডেক্স:** `idx_reading_progress_user` (B-Tree on `user_id, updated_at DESC`)

---

## ৭. ডোমেন ৫: মার্কেটিং অ্যাট্রিবিউশন ও ট্র্যাকিং (Domain 5: Marketing — 2 Tables)

### ৭.১ `marketing_campaigns` (বিজ্ঞাপন ক্যাম্পেইন খরচ ও পারফরম্যান্স)
Facebook Ads ও Google Ads-এর দৈনিক খরচ ও ট্র্যাক রেকর্ড।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | ক্যাম্পেইন রেকর্ড আইডি |
| `utm_source` | `VARCHAR(100)` | NOT NULL | বিজ্ঞাপনী উৎস (`facebook`, `google_ads`) |
| `utm_medium` | `VARCHAR(100)` | NOT NULL | মাধ্যম (`cpc`, `banner`, `social`) |
| `utm_campaign` | `VARCHAR(150)` | NOT NULL | ক্যাম্পেইন নাম |
| `utm_content` | `VARCHAR(150)` | NULLABLE | নির্দিষ্ট ক্রিয়েটিভ বা অ্যাড ভ্যারিয়েন্ট |
| `platform` | `VARCHAR(30)` | NOT NULL | প্ল্যাটফর্ম (`facebook`, `google`) |
| `daily_ad_spend`| `NUMERIC(14,2)`| NOT NULL, DEFAULT `0.00` | উক্ত দিনের মোট ব্যয় |
| `recorded_date` | `DATE` | NOT NULL | তারিখ |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | তৈরির সময় |

- **কনস্ট্রেইন্ট:** `UNIQUE(utm_source, utm_campaign, utm_content, recorded_date)`

---

### ৭.২ `marketing_events` (Meta CAPI ও সার্ভার ট্র্যাকিং ইভেন্টস)
বিজ্ঞাপনী কনভার্সন ট্র্যাকিং ও শতভাগ ডিডুপ্লিকেশন নিশ্চিতকারী ইভেন্ট লগ।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | ইন্টারনাল লগ আইডি |
| `event_id` | `VARCHAR(100)` | NOT NULL | শেয়ার্ড ডিডুপ্লিকেশন আইডি (`event_id = str(order.uuid)`) |
| `event_name` | `VARCHAR(50)` | NOT NULL | ইভেন্ট নাম (`Purchase`, `AddToCart`, `ViewContent`) |
| `user_id` | `UUID` | NULLABLE, REFERENCES `users(id)` ON DELETE SET NULL | সংশ্লিষ্ট গ্রাহক |
| `order_id` | `UUID` | NULLABLE, REFERENCES `orders(id)` ON DELETE CASCADE | সংশ্লিষ্ট অর্ডার |
| `platform` | `VARCHAR(30)` | NOT NULL | ট্র্যাকিং চ্যানেল (`meta_capi`, `ga4_measurement`) |
| `utm_source` | `VARCHAR(100)` | NULLABLE | সোর্স |
| `utm_campaign` | `VARCHAR(150)` | NULLABLE | ক্যাম্পেইন |
| `event_data` | `JSONB` | NOT NULL | ইভেন্টের মেটাডেটা (মুদ্রা, অঙ্ক, হ্যাশড ইমেইল/ফোন) |
| `is_server_verified`| `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | সার্ভার-ভেরিফাইড ইভেন্ট কিনা |
| `capi_status` | `VARCHAR(20)` | NOT NULL, DEFAULT `'PENDING'` | ডিসপ্যাচ অবস্থা (`PENDING`, `SENT`, `FAILED`) |
| `dispatched_at` | `TIMESTAMPTZ` | NULLABLE | মেটাতে প্রেরণের সঠিক সময় |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | ইভেন্ট ট্রিপের সময় |

- **কনস্ট্রেইন্ট:** `UNIQUE(order_id, event_name, platform)` (একই অর্ডারের Purchase ইভেন্ট একাধিকবার পাঠানো সম্পূর্ণ নিষিদ্ধ)

---

## ৮. ডোমেন ৬: সিস্টেম কনফিগারেশন ও সিকিউরিটি অডিট (Domain 6: System & Audit — 2 Tables)

### ৮.১ `audit_logs` (সিকিউরিটি ও অ্যাকশন অডিট ট্রেইল)
অ্যাডমিন অপারেশন, ডিভাইস রিসেট ও সংবেদনশীল নিরাপত্তা পরিবর্তনের অডিট লগ।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | অডিট আইডি |
| `actor_user_id`| `UUID` | NULLABLE, REFERENCES `users(id)` ON DELETE SET NULL | যিনি অ্যাকশন পরিচালনা করেছেন |
| `action` | `VARCHAR(100)` | NOT NULL | অ্যাকশন টাইপ (`DEVICE_RESET`, `EBOOK_UPLOAD`, `REFUND_APPROVE`) |
| `resource_type`| `VARCHAR(50)` | NOT NULL | রিসোর্স (`USER`, `EBOOK`, `ORDER`, `PAYMENT`) |
| `resource_id` | `VARCHAR(100)` | NOT NULL | আক্রান্ত রিসোর্সের আইডি |
| `ip_address` | `INET` | NOT NULL | অপারেটরের ক্লায়েন্ট আইপি |
| `user_agent` | `TEXT` | NOT NULL | ব্রাউজার ইউজার এজেন্ট |
| `payload` | `JSONB` | NULLABLE | পরিবর্তিত তথ্যের স্ন্যাপশট |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | অ্যাকশনের সঠিক সময় |

- **ইনডেক্স:** `idx_audit_logs_actor_created` (B-Tree on `actor_user_id, created_at DESC`)

---

### ৮.২ `platform_settings` (ডায়নামিক প্ল্যাটফর্ম কনফিগারেশন)
রিমোট কনফিগারেশন ও ফিচার ফ্ল্যাগস।

| কলামের নাম | ডেটা টাইপ | কনস্ট্রেইন্ট | বিবরণ |
| :--- | :--- | :--- | :--- |
| `id` | `VARCHAR(50)` | PRIMARY KEY | সেটিং কি (যেমন: `bkash_live_enabled`, `meta_capi_enabled`) |
| `value` | `JSONB` | NOT NULL | কনফিগারেশন ভ্যালু |
| `description` | `TEXT` | NULLABLE | সেটিংটির উদ্দেশ্য ও বিবরণ |
| `is_public` | `BOOLEAN` | NOT NULL, DEFAULT `FALSE` | ফ্রন্টএন্ডে পাবলিকলি এক্সপোজ হবে কিনা |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT `NOW()` | শেষ পরিবর্তনের সময় |

---

## ৯. ইনডেক্সিং, কনস্ট্রেইন্ট ও পারফরম্যান্স সামারি (Index Strategy Matrix)

| ইনডেক্স নাম | টেবিল | ইনডেক্স কলাম | প্রকার | উদ্দেশ্য |
| :--- | :--- | :--- | :--- | :--- |
| `idx_users_email` | `users` | `email` | B-Tree | দ্রুত লগইন ও ডুপ্লিকেট রোধ |
| `idx_users_phone` | `users` | `phone` | B-Tree | ওটিপি ও ফোন ভিত্তিক লগইন |
| `idx_user_devices_active` | `user_devices` | `user_id, is_active` | B-Tree | স্মার্ট ২-ডিভাইস সীমা সাব-মিলিসেকেন্ডে চেক |
| `idx_ebooks_slug` | `ebooks` | `slug` | B-Tree | এসইও ডিটেইল পেজ লোড |
| `idx_ebooks_category_status`| `ebooks` | `category_id, status` | B-Tree | ক্যাটালগ ফিল্টারিং ও ব্রাউজিং |
| `idx_orders_user_status`| `orders` | `user_id, order_status`| B-Tree | অর্ডার হিস্ট্রি প্রদর্শন |
| `idx_payments_trx` | `payments` | `transaction_id` | B-Tree | bKash ডুপ্লিকেট পেমেন্ট ভেরিফিকেশন রোধ |
| `idx_entitlements_lookup`| `book_entitlements` | `user_id, ebook_id, status`| B-Tree | রিডার স্ট্রিমিংয়ে তাত্ক্ষণিক অধিকার যাচাই |
| `idx_reading_progress_user`| `reading_progress`| `user_id, updated_at DESC`| B-Tree | কন্টিনিউ রিডিং কার্ড প্রদর্শন |
| `idx_marketing_event_order`| `marketing_events`| `order_id, event_name` | B-Tree | ১০০% ইভেন্ট ডিডুপ্লিকেশন নিশ্চিতকরণ |

---

*মাস্টার ডাটাবেস রেফারেন্স স্পেসিফিকেশন (`database.md` / `database-schema.md`) অনুমোদিত এবং সম্পূর্ণ প্রস্তুত।*
