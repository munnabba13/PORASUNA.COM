> [!WARNING]
> **AUTHORITATIVE RECONCILIATION NOTICE (2026 Reconstruction):**  
> This v3.0.0 contract covers only a subset of the live backend. The running Django Ninja API exposes **353 endpoints** across 5 routers (including 8 modular `users_auth` sub-routers, combos, cipher-stream, TTS/reader-modes, manual MFS & QR management, double-entry accounting, settlement CSV reconciliation, risk alerts, and affiliate commissions).  
> **Use Canonical Spec:** [`API_REFERENCE.md`](./reconstruction/API_REFERENCE.md), [`API_ENDPOINT_INVENTORY.md`](./reconstruction/API_ENDPOINT_INVENTORY.md), and [`API_AUTHORIZATION_MATRIX.md`](./reconstruction/API_AUTHORIZATION_MATRIX.md).

# 🚀 PORASUNA — Master REST API Reference Specification (`api-spec.md`)

> **নথিপত্র সংস্করণ (Document Version):** 3.0.0 (Audited & Production-Approved E-Book Marketplace REST API Specification)  
> **ক্যানোনিকাল ফাইল পাথ:** `porasuna.com/api-spec.md` (প্রজেক্ট রুট মিরর: `api-spec.md`)  
> **প্রাইমারি ফ্রেমওয়ার্ক:** Django 5.x + Django Ninja (Fast ASGI under Uvicorn, Pydantic v2, OpenAPI 3.1)  
> **বেস ইউআরএল (Base URLs):**
> - **Production:** `https://api.porasuna.com/api/v1`
> - **Local Development:** `http://localhost:8000/api/v1` (বা Caddy রিভার্স প্রক্সি: `http://localhost/api/v1`)  
> **ইন্টারেক্টিভ ডকস:** `/api/docs` (Swagger UI), `/api/redoc` (ReDoc)  
> **কভারেজ ও পরিধি:** ডিজিটাল ই-বুক ক্যাটালগ, ডুয়াল স্টোরেজ আপলোড (Google Drive API + Server Storage), স্মার্ট ২-ডিভাইস লক, bKash সার্ভার-ভেরিফাইড পেমেন্ট, ক্লিন DRM ক্যানভাস রিডার, কন্টিনিউ রিডিং সিঙ্ক, ৩০-দিনের UTM মার্কেটিং অ্যাট্রিবিউশন ও Meta CAPI (১০০% ডিডুপ্লিকেশন)।  
> **সোর্স ভিত্তি:** `PRD.md` (v1.0.0), `architecture.md` (v4.0.0), `database.md` (v2.0.0), `plan.md` (v2.0.0), `prompt.md` (v4.0.0)  

---

## ১. গ্লোবাল আর্কিটেকচার, হেডার ও রেসপন্স স্ট্যান্ডার্ডস (Global Standards)

### ১.১ রেসপন্স এনভেলপ স্ট্যান্ডার্ড (Standard API Envelopes)

প্ল্যাটফর্মের প্রতিটি এপিআই এন্ডপয়েন্ট একটি সার্বজনীন ও সুসংগত এনভেলপ ফরম্যাট অনুসরণ করে:

#### ক. সফল রেসপন্স ফরম্যাট (Success Envelope - 2xx):
```json
{
  "success": true,
  "data": {},
  "meta": {
    "timestamp": "2026-11-17T20:30:00Z",
    "request_id": "req-uuid-v4",
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 150,
      "total_pages": 8
    }
  }
}
```

#### খ. ত্রুটি রেসপন্স ফরম্যাট (Error Envelope - 4xx, 5xx):
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE_STRING",
    "message": "ব্যবহারকারী পাঠযোগ্য স্পষ্ট বাংলা বার্তা।",
    "details": {},
    "timestamp": "2026-11-17T20:30:00Z",
    "request_id": "req-uuid-v4"
  }
}
```

---

### ১.২ প্রমিত রিকোয়েস্ট হেডার্স (Standard Headers)

| হেডার | প্রকার | প্রয়োজনীয়তা | বিবরণ |
| :--- | :---: | :---: | :--- |
| `Authorization` | String | ঐচ্ছিক/বাধ্যতামূলক | `Bearer <access_token>` (মোবাইল অ্যাপের জন্য) |
| `X-Device-Fingerprint` | String | বাধ্যতামূলক | ক্লায়েন্ট কর্তৃক প্রস্তুতকৃত ক্রিপ্টোগ্রাফিক ফিঙ্গারপ্রিন্ট |
| `X-Device-Name` | String | বাধ্যতামূলক | ডিভাইসের নাম (যেমন: "Chrome on Windows 11", "iPhone 15") |
| `X-CSRF-Token` | String | ব্রাউজার রিকোয়েস্টে | কুকি-অথেনটিকেটেড POST/PUT/DELETE অপারেশনের জন্য |
| `Idempotency-Key` | UUIDv4 | পেমেন্ট ও অর্ডারে | ডুপ্লিকেট পেমেন্ট ও রেস কন্ডিশন রোধে বাধ্যতামূলক |

---

## ২. অথেনটিকেশন ও ২-ডিভাইস লক এপিআই (`/api/v1/auth`)

### ২.১ গ্রাহক ও অ্যাডমিন লগইন
- **রুট:** `POST /api/v1/auth/login`
- **অ্যাক্সেস:** পাবলিক (Public)
- **উদ্দেশ্য:** ইমেইল/ফোন ও পাসওয়ার্ড দিয়ে প্রমাণীকরণ এবং স্মার্ট ২-ডিভাইস লক যাচাই।

#### রিকোয়েস্ট পেলোড:
```json
{
  "identifier": "01711111111", 
  "password": "Student@123456",
  "device_fingerprint": "a94a8fe5ccb19ba61c4c0873d391e987982fbbd3",
  "device_name": "Chrome on Windows",
  "device_type": "WEB"
}
```

#### রেসপন্স ক (ডিভাইস সীমা অনুমোদিত - HTTP 200 OK):
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "c1f7808c-9b16-419b-a01f-0e9e9a405523",
      "first_name": "আরিফুল",
      "last_name": "ইসলাম",
      "email": "student@porasuna.com",
      "phone": "+8801711111111",
      "roles": ["CUSTOMER"]
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "expires_in": 3600
  }
}
```
*(নোট: ওয়েব ব্রাউজারের ক্ষেত্রে `HttpOnly`, `Secure`, `SameSite=Lax` কুকিতে `access_token` ও `refresh_token` সেট হয়।)*

#### রেসপন্স খ (৩য় ডিভাইস সনাক্ত - HTTP 409 Conflict):
```json
{
  "success": false,
  "error": {
    "code": "DEVICE_LIMIT_EXCEEDED",
    "message": "আপনার অ্যাকাউন্টে ইতিমধ্যে সর্বোচ্চ ২টি সক্রিয় ডিভাইস নিবন্ধিত রয়েছে। নতুন ডিভাইসে লগইন করতে পূর্বের যেকোনো একটি ডিভাইস পরিবর্তন করুন।",
    "details": {
      "active_devices": [
        {
          "id": "9a01f98c-8f12-45e3-99d1-0f7e1b504411",
          "name": "Chrome on Windows",
          "registered_at": "2026-11-10T14:20:00Z",
          "last_active_at": "2026-11-17T20:10:00Z"
        },
        {
          "id": "4e12b77a-1a34-42b1-88f2-9c3e4b702233",
          "name": "Safari on iPhone",
          "registered_at": "2026-11-12T10:15:00Z",
          "last_active_at": "2026-11-17T18:30:00Z"
        }
      ],
      "pending_login_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "swap_limit_remaining_this_month": 2
    }
  }
}
```

---

### ২.২ ডিভাইস সোয়াপ চ্যালেঞ্জ (`/api/v1/auth/device/swap`)
- **রুট:** `POST /api/v1/auth/device/swap`
- **অ্যাক্সেস:** চ্যালেঞ্জ টোকেন ভ্যালিডেশন
- **উদ্দেশ্য:** ৩য় ডিভাইসে লগইন আটকে গেলে গ্রাহক পুরনো একটি ডিভাইস বাদ দিয়ে নতুনটি সক্রিয় করতে পারেন (মাসে সর্বোচ্চ ২টি সোয়াপ)।

#### রিকোয়েস্ট পেলোড:
```json
{
  "pending_login_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "retire_device_id": "4e12b77a-1a34-42b1-88f2-9c3e4b702233"
}
```

#### রেসপন্স (HTTP 200 OK):
```json
{
  "success": true,
  "data": {
    "message": "ডিভাইস সফলভাবে প্রতিস্থাপন করা হয়েছে।",
    "retired_device_id": "4e12b77a-1a34-42b1-88f2-9c3e4b702233",
    "active_device_id": "b712c98a-44c1-4b11-a8d2-1c2e3b405566",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

## ৩. ই-বুক ক্যাটালগ ও স্টোরফ্রন্ট এপিআই (`/api/v1/ebooks`)

### ৩.১ ক্যাটালগ ফিল্টারিং ও সার্চ
- **রুট:** `GET /api/v1/ebooks`
- **কোয়েরি প্যারামিটার্স:**
  - `category`: ক্যাটাগরি স্লাগ (যেমন `biggan`, `sahitya`)
  - `author`: লেখক স্লাগ
  - `search`: সার্চ টেক্সট (শিরোনাম, লেখক, বা বিবরণ)
  - `min_price` ও `max_price`: মূল্য পরিসীমা
  - `sort`: `latest`, `popular`, `price_low_high`, `price_high_low`
  - `page` (ডিফল্ট: 1) ও `page_size` (ডিফল্ট: 20)

#### রেসপন্স (HTTP 200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "e4b1092a-33b2-4d11-9a7f-7a1b2c3d4e5f",
      "title": "মহাবিশ্বের প্রথম তিন মিনিট",
      "slug": "mohabissher-prothom-tin-minute",
      "category": {
        "id": "c1f7808c-9b16-419b-a01f-0e9e9a405523",
        "name": "বিজ্ঞান ও জ্যোতির্বিদ্যা",
        "slug": "science-astronomy"
      },
      "author": {
        "id": "a94a8fe5-ccb1-4ba6-1c4c-0873d391e987",
        "name": "স্টিভেন ওয়েইনবার্গ",
        "slug": "steven-weinberg"
      },
      "regular_price": "450.00",
      "sale_price": "350.00",
      "cover_image_url": "https://assets.porasuna.com/covers/mohabissho.webp",
      "total_pages": 240,
      "is_downloadable": false,
      "status": "PUBLISHED"
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total_items": 45,
      "total_pages": 3
    }
  }
}
```

---

### ৩.২ ই-বুক বিস্তারিত বিবরণ (`/api/v1/ebooks/{slug}`)
- **রুট:** `GET /api/v1/ebooks/{slug}`
- **রেসপন্স (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "e4b1092a-33b2-4d11-9a7f-7a1b2c3d4e5f",
    "title": "মহাবিশ্বের প্রথম তিন মিনিট",
    "slug": "mohabissher-prothom-tin-minute",
    "description": "মহাবিশ্বের উৎপত্তি, বিগ ব্যাং এবং প্রাথমিক কণার সৃষ্টি নিয়ে একটি প্রামাণ্য গ্রন্থ...",
    "regular_price": "450.00",
    "sale_price": "350.00",
    "total_pages": 240,
    "is_downloadable": false,
    "has_sample_preview": true,
    "sample_preview_pages": 15,
    "author": {
      "name": "স্টিভেন ওয়েইনবার্গ",
      "bio": "নোবেল বিজয়ী তাত্ত্বিক পদার্থবিজ্ঞানী...",
      "avatar_url": "https://assets.porasuna.com/authors/weinberg.webp"
    },
    "is_owned_by_current_user": false
  }
}
```

---

## ৪. কার্ট, চেকআউট ও কুপন এপিআই (`/api/v1/cart`, `/api/v1/coupons`)

### ৪.১ কার্ট ম্যানেজমেন্ট
- **রুট:** `POST /api/v1/cart/items`
- **পেলোড:** `{"ebook_id": "e4b1092a-33b2-4d11-9a7f-7a1b2c3d4e5f"}`
- **নিয়ম:** একই ডিজিটাল বই কার্টে দুইবার যোগ করা যাবে না; ইতিমধ্যে ক্রয়কৃত বই কার্টে যোগ করা নিষিদ্ধ।

### ৪.২ কুপন যাচাই ও ১৫ মিনিটের স্লট রিজার্ভেশন
- **রুট:** `POST /api/v1/coupons/apply`
- **পেলোড:** `{"code": "EID2026", "subtotal": "700.00"}`
- **রেসপন্স (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "coupon_code": "EID2026",
    "discount_type": "PERCENTAGE",
    "discount_value": "20.00",
    "discount_applied": "140.00",
    "final_payable": "560.00",
    "reserved_until": "2026-11-17T20:45:00Z"
  }
}
```

---

## ৫. চেকআউট ও bKash সার্ভার পেমেন্ট এপিআই (`/api/v1/checkout`, `/api/v1/payments`)

### ৫.১ চেকআউট ইনিশিয়েট
- **রুট:** `POST /api/v1/checkout`
- **হেডার:** `Idempotency-Key: <uuid4>`
- **পেলোড:**
```json
{
  "coupon_code": "EID2026",
  "utm_source": "facebook",
  "utm_campaign": "eid_mega_sale",
  "utm_content": "creative_video_01"
}
```
- **রেসপন্স (HTTP 201 Created):**
```json
{
  "success": true,
  "data": {
    "order_id": "5f1a234b-7c89-4d01-bf23-4e5f6a7b8c9d",
    "order_number": "ORD-20261117-8892",
    "payable_amount": "560.00",
    "bkash_redirect_url": "https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout/create?paymentID=TR0011..."
  }
}
```

---

### ৫.২ bKash সার্ভার-টু-সার্ভার পেমেন্ট কলব্যাক ও ভেরিফিকেশন
- **রুট:** `POST /api/v1/payments/bkash/callback`
- **পেলোড:** `{"paymentID": "TR0011...", "status": "success"}`
- **ব্যাকএন্ড প্রসেস:**
  1. ক্লায়েন্ট স্ট্যাটাস সরাসরি বিশ্বাস না করে bKash Query Payment API সার্ভার-টু-সার্ভার কল করা।
  2. `transactionStatus == "Completed"` এবং `statusCode == "0000"` নিশ্চিত করা।
  3. পরিশোধিত অঙ্ক অর্ডারের `payable_amount`-এর সাথে নিখুঁতভাবে মেলানো।
  4. অ্যাটমিক ট্রানজ্যাকশনে `book_entitlements` টেবিলে `status = 'ACTIVE'` রেকর্ড তৈরি করা।
  5. ব্যাকগ্রাউন্ড কিউতে `queue_marketing_capi`-তে `Purchase` ইভেন্ট ডিসপ্যাচ করা (`event_id = str(order.uuid)` সহ)।

#### রেসপন্স (HTTP 200 OK):
```json
{
  "success": true,
  "data": {
    "order_number": "ORD-20261117-8892",
    "transaction_id": "BKASH_TRX_992182746",
    "order_status": "COMPLETED",
    "books_unlocked": [
      {
        "id": "e4b1092a-33b2-4d11-9a7f-7a1b2c3d4e5f",
        "title": "মহাবিশ্বের প্রথম তিন মিনিট"
      }
    ],
    "invoice_number": "INV-20261117-4401"
  }
}
```

---

## ৬. গ্রাহক মাই লাইব্রেরি ও সিকিউর DRM রিডার এপিআই (`/api/v1/library`, `/api/v1/ebooks/{id}/read-*`)

### ৬.১ মাই লাইব্রেরি তালিকা
- **রুট:** `GET /api/v1/library`
- **অ্যাক্সেস:** Customer Authenticated (২-ডিভাইস গার্ড যাচাই)
- **রেসপন্স (HTTP 200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "ebook_id": "e4b1092a-33b2-4d11-9a7f-7a1b2c3d4e5f",
      "title": "মহাবিশ্বের প্রথম তিন মিনিট",
      "slug": "mohabissher-prothom-tin-minute",
      "cover_image_url": "https://assets.porasuna.com/covers/mohabissho.webp",
      "total_pages": 240,
      "is_downloadable": false,
      "reading_progress": {
        "last_read_page": 42,
        "scroll_offset_ratio": 0.6500,
        "reading_percentage": 17.50,
        "last_synced_at": "2026-11-17T19:40:00Z"
      }
    }
  ]
}
```

---

### ৬.২ রিডার স্ট্রিমিং সাইনড টোকেন জেনারেশন
- **রুট:** `GET /api/v1/ebooks/{id}/read-token`
- **শর্ত:** সক্রিয় BookEntitlement থাকতে হবে।
- **রেসপন্স (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "stream_token": "stream_jwt_token_valid_for_15_minutes",
    "expires_at": "2026-11-17T20:45:00Z",
    "stream_url": "/api/v1/ebooks/e4b1092a-33b2-4d11-9a7f-7a1b2c3d4e5f/read-stream?token=stream_jwt_token..."
  }
}
```

---

### ৬.৩ সুরক্ষিত চাঙ্ক বাইট স্ট্রিমিং
- **রুট:** `GET /api/v1/ebooks/{id}/read-stream`
- **কোয়েরি:** `token=<stream_jwt>`
- **রেসপন্স হেডার্স:**
  - `Content-Type: application/pdf`
  - `Content-Disposition: inline`
  - `Cache-Control: private, no-cache, no-store, must-revalidate`
- **আচরণ:** কোনো পাবলিক স্টোরেজ লিংক এক্সপোজ না করে ব্যাকএন্ড প্রক্সি গুগল ড্রাইভ বা সার্ভার ভলিউম থেকে বাইট চাঙ্ক আকারে ব্রাউজার মেমোরি ক্যানভাসে পাঠাবে।

---

### ৬.৪ রিডিং প্রগ্রেস অটোসেভ (Continue Reading)
- **রুট:** `POST /api/v1/ebooks/{id}/progress`
- **পেলোড:**
```json
{
  "page_number": 43,
  "scroll_offset_ratio": 0.2500,
  "device_name": "Chrome on Windows"
}
```
- **রেসপন্স (HTTP 200 OK):** `{"success": true, "message": "Reading progress updated."}`

---

## ৭. অ্যাডমিন ম্যানেজমেন্ট ও ডুয়াল স্টোরেজ আপলোড এপিআই (`/api/v1/admin/*`)

### ৭.১ ডুয়াল স্টোরেজ ই-বুক ফাইল আপলোড
- **রুট:** `POST /api/v1/admin/ebooks/{id}/upload`
- **অ্যাক্সেস:** Admin / Staff
- **কনটেন্ট-টাইপ:** `multipart/form-data`
- **ফর্ম ফিল্ডস:**
  - `file`: PDF বা EPUB ফাইল
  - `storage_provider`: `'google_drive'` অথবা `'server_local'`
  - `is_sample`: `true` বা `false`
- **প্রসেস:**
  - `google_drive` হলে: সার্ভিস অ্যাকাউন্ট দিয়ে প্রাইভেট ফোল্ডারে ফাইল সেভ হবে এবং ড্রাইভ File ID সংরক্ষিত হবে।
  - `server_local` হলে: মাউন্টেড ভলিউম `/data/ebook_storage/<uuid>.pdf`-এ সেভ হবে।
  - ফাইলের ক্রিপ্টোগ্রাফিক SHA-256 চেকসাম জেনারেট করে `ebook_files` টেবিলে সংরক্ষিত হবে।

#### রেসপন্স (HTTP 201 Created):
```json
{
  "success": true,
  "data": {
    "file_id": "99b1a2c3-4d5e-6f7a-8b9c-0d1e2f3a4b5c",
    "storage_provider": "google_drive",
    "storage_reference": "1xK9_google_drive_private_file_id_8829",
    "file_size_bytes": 15482910,
    "sha256_hash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "is_sample": false,
    "health_status": "VERIFIED"
  }
}
```

---

### ৭.২ গ্রাহক ডিভাইস ১-ক্লিক রিসেট
- **রুট:** `POST /api/v1/admin/devices/{user_id}/reset`
- **অ্যাক্সেস:** Admin (`SUPER_ADMIN` বা অনুমোদিত সাপোর্ট)
- **উদ্দেশ্য:** কোনো গ্রাহক ডিভাইস জটিলতায় পড়লে অ্যাডমিন এক ক্লিকেই তার সমস্ত ডিভাইস স্লট ও সক্রিয় সেশন ক্লিয়ার করে দিতে পারবেন।
- **রেসপন্স (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "user_id": "c1f7808c-9b16-419b-a01f-0e9e9a405523",
    "devices_cleared_count": 2,
    "sessions_revoked_count": 3,
    "message": "গ্রাহকের সমস্ত সক্রিয় ডিভাইস স্লট রিসেট করা হয়েছে।"
  }
}
```

---

## ৮. মার্কেটিং অ্যাট্রিবিউশন ও ট্র্যাকিং এপিআই (`/api/v1/marketing/*`)

### ৮.১ অ্যাডমিন মার্কেটিং ড্যাশবোর্ড পারফরম্যান্স
- **রুট:** `GET /api/v1/marketing/performance`
- **অ্যাক্সেস:** Admin
- **কোয়েরি:** `from_date=2026-11-01&to_date=2026-11-17`

#### রেসপন্স (HTTP 200 OK):
```json
{
  "success": true,
  "data": {
    "summary": {
      "total_ad_spend": "45000.00",
      "total_revenue": "185000.00",
      "total_purchases": 528,
      "cost_per_purchase": "85.23",
      "conversion_rate": "3.85",
      "overall_roas": "4.11"
    },
    "platform_breakdown": {
      "facebook_ads": {
        "ad_spend": "30000.00",
        "revenue": "135000.00",
        "purchases": 385,
        "roas": "4.50"
      },
      "google_ads": {
        "ad_spend": "15000.00",
        "revenue": "50000.00",
        "purchases": 143,
        "roas": "3.33"
      }
    },
    "top_campaigns": [
      {
        "campaign_name": "eid_mega_sale",
        "utm_source": "facebook",
        "spend": "18000.00",
        "revenue": "89000.00",
        "roas": "4.94"
      }
    ]
  }
}
```

---

## ৯. প্রমিত এরর কোড ডিকশনারি (Standard Error Code Dictionary)

| এরর কোড | HTTP স্ট্যাটাস | অর্থ ও ব্যবহারের ক্ষেত্র |
| :--- | :---: | :--- |
| `DEVICE_LIMIT_EXCEEDED` | 409 | সর্বোচ্চ ২টি ডিভাইস সীমা অতিক্রম। সোয়াপ অপশন দৃশ্যমান। |
| `INVALID_CREDENTIALS` | 401 | ইমেইল/ফোন বা পাসওয়ার্ড ভুল। ইউজার অস্তিত্ব প্রকাশ নিষিদ্ধ। |
| `TOKEN_EXPIRED` | 401 | সেশন বা রিডার টোকেনের মেয়াদ উত্তীর্ণ। |
| `FORBIDDEN_ENTITLEMENT_REQUIRED` | 403 | বইটির সক্রিয় মালিকানা (Entitlement) নেই। |
| `DOWNLOAD_DISABLED` | 403 | বইটির `is_downloadable = False`, শুধু রিডারে পড়া যাবে। |
| `COUPON_EXPIRED_OR_INVALID` | 400 | কুপন কোড ভুল, মেয়াদোত্তীর্ণ বা ক্রয়ের শর্ত অপূর্ণ। |
| `COUPON_LIMIT_EXCEEDED` | 409 | কুপনটির সর্বোচ্চ ব্যবহারের সীমা অতিক্রম করেছে। |
| `PAYMENT_VERIFICATION_FAILED` | 402 | bKash সার্ভার ভেরিফিকেশনে লেনদেন অসমাপ্ত বা ব্যর্থ। |
| `STORAGE_FILE_NOT_FOUND` | 404 | ড্রাইভ বা সার্ভার ভলিউমে ফাইল অনুপস্থিত বা অ্যাক্সেসযোগ্য নয়। |
| `RATE_LIMIT_EXCEEDED` | 429 | ওটিপি বা রিকোয়েস্টের নির্ধারিত লিমিট অতিক্রম করেছে। |

---

*মাস্টার রেস্ট এপিআই স্পেসিফিকেশন (`api-spec.md`) অনুমোদিত এবং সম্পূর্ণ প্রস্তুত।*
