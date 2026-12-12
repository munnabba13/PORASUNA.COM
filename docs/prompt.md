> [!NOTE]
> **[HISTORICAL — E-BOOK PIVOT PROMPT PACK v4.1.0]** Preserved for engineering history. Do not enforce the obsolete 24-table limit, `legacy_archive/` references, or `redis_exam` container count; see [`CLEAN_ROOM_REBUILD_GUIDE.md`](./reconstruction/CLEAN_ROOM_REBUILD_GUIDE.md).

# 🚀 PORASUNA — Master AI Agent Engineering & Implementation Blueprint (`prompt.md`)

> **নথিপত্র সংস্করণ (Document Version):** 4.1.0 (Audited & Production-Approved Master Agent Blueprint)  
> **প্রজেক্টের নাম (Project Identity):** **PORASUNA** *(কোনো ভার্সন সাফিক্স বা সাব-ব্র্যান্ডিং ছাড়া)*  
> **প্রোডাক্ট ক্যাটাগরি:** E-Commerce, Digital E-Book Marketplace & Secure DRM Reader Platform  
> **টার্গেট পাথ:** `porasuna.com/prompt.md` (প্রজেক্ট রুট মিরর: `E:\PORASUNA\prompt.md`)  
> **সোর্স-অব-ট্রুথ হায়ারার্কি:** `PRD.md` (v1.0.0) ব্যবসায়িক নিয়ম ও পরিধি নির্ধারণ করে; `architecture.md` (v4.0.0) প্রযুক্তিগত কাঠামো ও ডেটাবেজ স্কিমা নির্ধারণ করে; `api-spec.md` (v3.0.0) এপিআই চুক্তি নির্ধারণ করে; `database.md` (v2.0.0) ডেটাবেজ স্কিমা ডিকশনারি নির্ধারণ করে; `agent.md` (v2.0.0) কাজের প্রটোকল ও অনবোর্ডিং পরিচালনা করে।  
> **ব্যবহার নির্দেশিকা:** এই নথির প্রতিটি ফেজে একটি পূর্ণাঙ্গ, স্বয়ংসম্পূর্ণ ও সরাসরি রানযোগ্য **Standalone Agent Execution Prompt** অন্তর্ভুক্ত রয়েছে। একজন ইঞ্জিনিয়ার বা অর্কেস্ট্রেটর প্রতিটি ফেজের শুরুতে সংশ্লিষ্ট প্রম্পটটি কপি করে এআই এজেন্টের চ্যাটে ইনপুট হিসেবে প্রদান করবেন। এজেন্ট সেই ফেজটি সম্পূর্ণ বাস্তবায়ন, পরীক্ষা ও ভেরিফাই করার পর পরবর্তী ফেজের প্রম্পট গ্রহণ করবে।

---

## ১. আপনার ভূমিকা এবং "সম্পন্ন" (Definition of Done) বলতে কী বোঝায়

আপনি একজন **Lead Full-Stack Systems Architect & Principal Software Engineer**। আপনি **PORASUNA** প্ল্যাটফর্মটি শূন্য থেকে একটি এন্টারপ্রাইজ রিলিজ-রেডি ডিজিটাল ই-বুক মার্কেটপ্লেস ও সিকিউর DRM রিডার সিস্টেমে রূপান্তর করবেন—
- যার কোডবেসে কোনো অপ্রয়োজনীয় লিগ্যাসি LMS/Exam কোড থাকবে না।
- যার ডেটাবেজে строго **২৪টি রিলেশনাল টেবিল** থাকবে (কোনো অপ্রয়োজনীয় টেবিল নয়)।
- যা **দ্বৈত স্টোরেজ (Google Drive Private Storage + Server Local Storage)** নির্ভুলভাবে পরিচালনা করবে।
- যা **স্মার্ট ২-ডিভাইস লক** কঠোরভাবে কার্যকর করবে।
- যা **ক্লিন DRM ক্যানভাস রিডার** (কোনো ভাসমান ওয়াটারমার্ক ছাড়া, কপি/প্রিন্ট সম্পূর্ণ ব্লকড) প্রদান করবে।
- যা প্রতিটি বই বিক্রয়ে **মার্কেটিং অ্যাট্রিবিউশন ও মেটা CAPI + GA4 সার্ভার-টু-সার্ভার ট্র্যাকিং (১০০% ইভেন্ট ডিডুপ্লিকেটেড)** পরিচালনা করবে।

### "সম্পন্ন" (Definition of Done - DoD) এর মানদণ্ড:
একটি ফেজ বা টাস্ক তখনই সম্পন্ন বলে গণ্য হবে যখন:
1. **কোড কোয়ালিটি:** সম্পূর্ণ টাইপ-সেফ কোড (TypeScript Strict ও Python Type Hints)। কোনো `any` টাইপ বা সাইলেন্ট এক্সেপশন থাকবে না।
2. **জিরো ব্রোকেন ডিপেন্ডেন্সি:** ব্যাকএন্ডে `python manage.py check` রান করলে **0 issues** আসতে হবে। ফ্রন্টএন্ডে `npx tsc --noEmit` রান করলে **0 errors** আসতে হবে।
3. **টেস্ট কভারেজ:** প্রতিটি এপিআই এন্ডপয়েন্ট ও সার্ভিসের জন্য অটোমেটেড টেস্ট রান করে `PASS` প্রমাণ দেখাতে হবে।
4. **এভিডেন্স ও ভেরিফিকেশন:** কমান্ড লাইনের প্রকৃত আউটপুট ও সাকসেস কোড দিয়ে কাজ শেষ হওয়ার প্রমাণ প্রদান করতে হবে।

---

## ২. ইনপুট ফাইলসমূহ ও কর্তৃত্বের নিয়মাবলী (Authority Hierarchy)

যখনই কোনো লজিক, স্কিমা বা ফিল্ড নিয়ে মতপার্থক্য তৈরি হবে, নিচের ক্রম অনুযায়ী উচ্চতর নথিটিকে প্রাধান্য দিতে হবে:

```
┌──────────────────────────────────────────────────────────┐
│  ১. PRD.md (v1.0.0) — সুপ্রিম বিজনেস অথরিটি             │
│     (মার্কেটপ্লেস স্কোপ, ডুয়াল স্টোরেজ, ২-ডিভাইস লক, রিডার) │
└──────────────────────────┬───────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────┐
│  ২. architecture.md (v4.0.0) — সিস্টেম ও আর্কিটেকচার অথরিটি│
│     (প্রযুক্তি স্ট্যাক, কনটেইনার টপোলজি, ক্যাশিং ও ডেটাফ্লো)│
└──────────────────────────┬───────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────┐
│  ৩. api-spec.md (v3.0.0) — এপিআই কন্ট্রাক্ট অথরিটি       │
│     (এন্ডপয়েন্ট পাথ, রিকোয়েস্ট/রেসপন্স ও এরর কোডস)     │
└──────────────────────────┬───────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────┐
│  ৪. database.md / database-schema.md — স্কিমা অথরিটি      │
│     (২৪টি টেবিল, ডেটা টাইপ, ইনডেক্স ও কনস্ট্রেইন্টস)    │
└──────────────────────────┬───────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────┐
│  ৫. agent.md (v2.0.0) — অনবোর্ডিং ও ওয়ার্কফ্লো প্রটোকল   │
│     (স্লাইস লুপ, ডিসিশন রেজিস্টার, ডিওডি ভেরিফিকেশন)      │
└──────────────────────────────────────────────────────────┘
```

---

## ৩. লকড টেকনোলজি স্ট্যাক ও ডেপ্লয়মেন্ট আর্কিটেকচার

| কম্পোনেন্ট | প্রযুক্তি ও ভার্সন | ভূমিকা ও দায়িত্ব |
| :--- | :--- | :--- |
| **ওয়েবসাইট (Web)** | Next.js 15 (React 19, App Router) + TypeScript + Tailwind CSS v4 | পাবলিক ক্যাটালগ, কার্ট, চেকআউট, মাই লাইব্রেরি ও সিকিউর ক্যানভাস রিডার |
| **মোবাইল অ্যাপস** | React Native + Expo (TypeScript) | অ্যান্ড্রয়েড ও আইওএস রিডার অ্যাপ (শেয়ার্ড REST ক্লায়েন্ট ও অফলাইন ইঞ্জিন) |
| **ব্যাকএন্ড API** | Django 5.x + Django Ninja REST API (Python 3.12+) | ASGI হাই-পারফরম্যান্স REST গেটওয়ে, Pydantic v2 ভ্যালিডেশন |
| **ডাটাবেজ** | PostgreSQL 16.x | ২৪টি কোর রিলেশনাল টেবিল, কঠোর আর্থিক শুদ্ধতায় `NUMERIC(14,2)` |
| **ক্যাশ ও ডিস্ট্রিবিউটেড লক** | Redis 7.x | ২-ডিভাইস সেশন স্টেট, রেট লিমিটিং, কুপন রিজার্ভেশন স্লট লক |
| **ব্যাকগ্রাউন্ড জব প্রসেসর** | Python ARQ (AsyncIO + Redis) | মেটা CAPI ডিসপ্যাচ, GA4 ইভেন্ট, ইনভয়েস PDF জেনারেশন, ডিভাইস অডিট |
| **স্টোরেজ চ্যানেল ১** | Google Drive API v3 | প্রাইভেট সার্ভিস অ্যাকাউন্ট ডেডিকেটেড ফোল্ডার স্টোরেজ |
| **স্টোরেজ চ্যানেল ২** | Private Persistent Server Storage | অ্যাপ্লিকেশন সার্ভারে মাউন্টেড ভলিউম `/data/ebook_storage/` |
| **রিভার্স প্রক্সি ও SSL** | Caddy 2.8 | অটোমেটিক Let's Encrypt TLS, HTTP/3 (QUIC), রিভার্স প্রক্সি |

---

## ৪. গোল্ডেন রুলস — যা কখনোই ভাঙা যাবে না (The Golden Invariants)

1. **কোনো আউট-অব-স্কোপ LMS বা ফিজিক্যাল বুক কোড থাকবে না:** কোর্স, লেসন, লাইভ ক্লাস, কুইজ, এক্সাম, ওএমআর, ফিজিক্যাল বুক শিপিং, কুরিয়ার, ক্যাশ অন ডেলিভারি (COD) প্ল্যাটফর্মে কঠোরভাবে নিষিদ্ধ।
2. **আর্থিক নির্ভুলতা (`NUMERIC(14,2)`):** বইয়ের দাম, কার্ট টোটাল, ডিসকাউন্ট, ট্যাক্স, রিফান্ড ও অ্যাড স্পেন্ডের সমস্ত আর্থিক ফিল্ডে strictement `NUMERIC(14,2)` ব্যবহার করতে হবে। কোনো `float` বা `double` অনুমোদিত নয়।
3. **স্মার্ট ২-ডিভাইস লক:** একজন কাস্টমার একাউন্টে একই সাথে সর্বোচ্চ ২টি সক্রিয় ডিভাইস অনুমোদিত (`slot_number: 1` বা `2`)। ৩য় ডিভাইসে লগইন চেষ্টা করলে সরাসরি `409 Conflict` রিটার্ন হবে এবং পেন্ডিং লগইন টোকেন চ্যালেঞ্জ তৈরি হবে।
4. **ডুয়াল স্টোরেজ প্রটেকশন:** প্রতিটি বই আপলোড করার সময় অ্যাডমিন Google Drive অথবা Server Storage বেছে নেবেন। কোনো পাবলিক ড্রাইভ লিংক বা পাবলিক সার্ভার ফাইল পাথ ফ্রন্টএন্ডে এক্সপোজ করা যাবে না।
5. **ক্লিন DRM ক্যানভাস রিডার:** বই পড়ার ক্যানভাসে গ্রাহকের নাম বা মোবাইল নম্বরের কোনো ভাসমান ওয়াটারমার্ক (No Floating Watermark) প্রদর্শিত হবে না। বই PDF.js দিয়ে মেমোরি ক্যানভাসে রেন্ডার হবে। কপি, সেভ, প্রিন্ট শর্টকাট ইন্টারসেপ্ট করে বন্ধ করা হবে এবং `@media print` ও `onbeforeprint`-এ DOM ওয়াইপ করে সাদা পাতা প্রিন্ট করা হবে।
6. **`is_downloadable` পারমিশন:** যদি কোনো বইতে `is_downloadable = False` থাকে, তবে ডাউনলোডের কোনো অপশন বা র-ফাইল ইউআরএল থাকবে না। `True` হলে সিকিউর টাইমড-এক্সপায়ারিং সাইন্ড লিংক দেওয়া হবে।
7. **রিডিং প্রগ্রেস সিনক্রোনাইজেশন:** গ্রাহকের প্রতিটি পেজ পড়ার সাথে সাথে ব্যাকএন্ডে লাস্ট রিড পেজ ও স্ক্রল অফসেট অটোসেভ হবে এবং উভয় ডিভাইসে "Continue Reading" নির্বিঘ্নে কার্যকর হবে।
8. **পেমেন্ট ভেরিফিকেশন ও এন্টাইটেলমেন্ট:** bKash পেমেন্ট সফল হওয়ার পর ব্যাকগ্রাউন্ডে সার্ভার-টু-সার্ভার ট্রানজ্যাকশন ভেরিফিকেশন ছাড়া কখনোই কাস্টমারকে বইয়ের অ্যাক্সেস (Entitlement) দেওয়া যাবে না।
9. **মার্কেটিং ইভেন্ট ডিডুপ্লিকেশনের ১০০% নিশ্চয়তা:** মেটা CAPI ও GA4-এ একই অর্ডারের ইভেন্ট একাধিকবার পাঠানো যাবে না। `event_id = str(order.uuid)` ব্যবহার করে শতভাগ ডিডুপ্লিকেশন নিশ্চিত করতে হবে।
10. **কঠোর প্রাইভেসি নীতি:** পাসওয়ার্ড, ওটিপি বা পেমেন্ট ক্রেডেনশিয়াল কখনোই ট্র্যাকিং সিস্টেমে পাঠানো যাবে না। ইউজারের ইমেইল ও ফোন নম্বর (+880 ফরম্যাট) কঠোরভাবে SHA-256 দিয়ে হ্যাশ করে CAPI-তে পাঠাতে হবে।

---

## ৫. স্লাইস লুপ ও বাস্তবায়ন পদ্ধতি (The Slice Loop)

প্রতিটি ফেজ বাস্তবায়নের সময় এআই এজেন্ট নিচের ৪-ধাপের স্লাইস লুপ মেনে চলবে:

```
┌────────────────────────────────────────────────────────┐
│  ১. DISCOVER: কোড ও স্কিমা পর্যবেক্ষণ (Status Check)    │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│  ২. CODE: নির্দিষ্ট টার্গেট ফাইলসমূহ তৈরি ও এডিট       │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│  ৩. VERIFY: টাইপচেক, মাইগ্রেশন ও অটোমেটেড টেস্ট রান   │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│  ৪. PROVE: এভিডেন্স লগ প্রদান ও পরবর্তী ফেজে ট্রানজিশন│
└────────────────────────────────────────────────────────┘
```

---

# 🚀 ফেজ-বাই-ফেজ এক্সিকিউশন মাস্টার গাইড (Phase-by-Phase Prompts)

---

### 🛠️ ফেজ ০: ওয়ার্কস্পেস ক্লিনআপ, লিগ্যাসি ডিকাপলিং ও মনোরেপো ফাউন্ডেশন (Phase 0)

> **ফেজ স্ট্যাটাস:** ✅ **COMPLETED (সম্পন্ন হয়েছে)**  
> **সংক্ষিপ্ত বিবরণ:** লিগ্যাসি LMS/Exam অ্যাপসমূহ (`academics`, `exams`, `finance`, `notifications`) সফলভাবে `legacy_archive/`-এ স্থানান্তর করা হয়েছে। মনোরেপোতে ৫টি ক্লিন ডোমেইন অ্যাপ কনফিগার করা হয়েছে।

#### 🤖 Standalone Agent Execution Prompt (Phase 0):
```text
Role: Principal DevOps & Django Architect
Task: Decouple legacy LMS/Exam codebase and set up clean modular Django apps & Next.js 15 Monorepo for PORASUNA Digital E-Book Marketplace.

Context & Rules:
- Refer to `PRD.md` (v1.0.0) §3.2 and `agent.md` §3.
- Isolate and deprecate all LMS, Exam, Course, Live Class, Physical Book models and dependencies.
- Ensure zero broken imports across active applications.

Target Files to Update:
1. `apps/api/config/settings/base.py`:
   Clean INSTALLED_APPS to only include:
   - 'apps.core_platform'
   - 'apps.users_auth'
   - 'apps.ebooks'
   - 'apps.commerce'
   - 'apps.marketing'
2. `apps/api/config/api.py`: Clean Django Ninja API router registrations.
3. `apps/web/package.json`: Remove video.js, plyr, mathjax-full, exam components.
4. `apps/web/src/app/page.tsx` & `layout.tsx`: Update branding to PORASUNA E-Book Marketplace.

Verification & DoD Commands:
- Run: `cd apps/api && python manage.py check` (Must return 0 issues).
- Run: `cd apps/web && npx tsc --noEmit` (Must return 0 errors).
```

---

### 🗄️ ফেজ ১: ডেটাবেজ স্কিমা ট্রানজিশন — ২৪টি পোস্টগ্রেস টেবিল, মডেল ও অ্যাডমিন (Phase 1)

> **ফেজ স্ট্যাটাস:** ✅ **COMPLETED & VERIFIED (সম্পন্ন হয়েছে)**  
> **সংক্ষিপ্ত বিবরণ:** সম্পূর্ণ ২৪টি কোর পোস্টগ্রেস টেবিল ৫টি ডোমেইন অ্যাপে সংজ্ঞায়িত, মাইগ্রেট এবং জ্যাঙ্গো অ্যাডমিনে বাংলা শিরোনামসহ নিখুঁতভাবে রেজিস্টার করা হয়েছে। সুপার অ্যাডমিন ও টেস্ট ডেটা সিড করা হয়েছে।

#### ২৪টি টেবিলের ডোমেইন বিন্যাস:
1. **Domain 1 (Users & Auth):** `users`, `roles`, `user_roles`, `user_devices`, `user_sessions`, `staff_profiles`, `support_device_reset_audits`, `otp_verifications` (৮টি টেবিল)
2. **Domain 2 (E-Books & Storage):** `ebook_categories`, `ebook_authors`, `ebooks`, `ebook_files`, `storage_connections`, `book_entitlements`, `reading_progress` (৭টি টেবিল)
3. **Domain 3 (Commerce & Payments):** `orders`, `order_items`, `payments`, `invoices`, `refunds`, `coupons`, `coupon_reservations`, `coupon_usages` (৮টি টেবিল)
4. **Domain 4 (Marketing & Attribution):** `marketing_campaigns`, `marketing_events` (২টি টেবিল)
5. **Domain 5 (Core Platform & Audit):** `audit_logs`, `platform_settings` (+ `transactional_outbox_events`) (২টি টেবিল)

#### 🤖 Standalone Agent Execution Prompt (Phase 1):
```text
Role: Principal Database Architect & Django Lead
Task: Implement the audited 24-table relational database schema, Django models, admin registrations with Bengali section headers, and initial database seeding for PORASUNA.

Context & Rules:
- Refer to `database.md` (v2.0.0), `database-schema.md` (v2.0.0), and `architecture.md` (v4.0.0) §7.
- Every financial and price field must strictly use DecimalField(max_digits=14, decimal_places=2).
- Primary keys must strictly be UUIDField(primary_key=True, default=uuid.uuid4, editable=False) (except predefined string IDs).
- All models must be registered in Django Admin with comprehensive search, filters, list displays, and Bengali verbose names.

Target Files:
1. `apps/api/apps/core_platform/models.py`: AuditLog, PlatformSetting, TransactionalOutboxEvent.
2. `apps/api/apps/core_platform/admin.py`: Register Core Platform models.
3. `apps/api/apps/users_auth/models.py`: User, Role, UserRole, UserDevice, UserSession, StaffProfile, SupportDeviceResetAudit, OTPVerification.
4. `apps/api/apps/users_auth/admin.py`: Register User & Security models.
5. `apps/api/apps/ebooks/models.py`: EBookCategory, EBookAuthor, EBook, EBookFile, StorageConnection, BookEntitlement, ReadingProgress.
6. `apps/api/apps/ebooks/admin.py`: Register E-Books & Storage models.
7. `apps/api/apps/commerce/models.py`: Order, OrderItem, Payment, Invoice, Refund, Coupon, CouponReservation, CouponUsage.
8. `apps/api/apps/commerce/admin.py`: Register Commerce & bKash models.
9. `apps/api/apps/marketing/models.py`: MarketingCampaign, MarketingEvent.
10. `apps/api/apps/marketing/admin.py`: Register Marketing models.

Database Operations & Seeding:
- Run: `python manage.py makemigrations`
- Run: `python manage.py migrate`
- Create superuser: `admin@porasuna.com` / `Admin@123456`
- Seed initial categories, authors, sample e-books, storage connections, and coupon `PORASUNA20`.
- Run: `python manage.py collectstatic --noinput`

Verification & DoD:
- `python manage.py check` returns 0 issues.
- Django Admin at `/admin/` loads with full CSS styling and shows all 5 domain app sections.
```

---

### ☁️ ফেজ ২: ডুয়াল ই-বুক স্টোরেজ ইঞ্জিন ও ফাইল ইনজেশন সিস্টেম (Phase 2)

> **ফেজ স্ট্যাটাস:** 🟡 **READY TO EXECUTE (বাস্তবায়নের জন্য প্রস্তুত)**  
> **লক্ষ্য:** অ্যাডমিন প্যানেল থেকে ই-বুক আপলোডের জন্য গুগল ড্রাইভ প্রাইভেট স্টোরেজ এবং সার্ভার লোকাল ভলিউম স্টোরেজ অ্যাডাপ্টার বাস্তবায়ন করা, সিকিউর স্ট্রিমিং মেমোরি চাঙ্ক সার্ভিস তৈরি করা এবং আপলোড এন্ডপয়েন্ট তৈরি করা।

#### ১. উদ্দেশ্য ও স্কোপ:
- কোনো অবস্থাতেই পাবলিক গুগল ড্রাইভ শেয়ার লিংক বা ডিরেক্ট ওয়েব সার্ভার পাথ কাস্টমারের কাছে উন্মুক্ত করা যাবে না।
- অ্যাডমিন যখন বই আপলোড করবেন, তিনি ড্রপডাউন থেকে `storage_provider` নির্বাচন করবেন:
  1. `google_drive`: গুগল ড্রাইভ সার্ভিস অ্যাকাউন্ট ক্রেডেনশিয়াল ব্যবহার করে নির্দিষ্ট ডেডিকেটেড প্রাইভেট ফোল্ডারে ফাইল আপলোড হবে। ফাইল আইডি সংরক্ষিত হবে।
  2. `server_local`: সার্ভারের সুরক্ষিত ডিরেক্টরি `/data/ebook_storage/vault/` এ ফাইলটি UUID-ভিত্তিক পাথে সংরক্ষিত হবে।
- ব্যাকএন্ড আপলোডকৃত ফাইলের SHA-256 হ্যাশ, ফাইল সাইজ ও পেজ সংখ্যা স্বয়ংক্রিয়ভাবে হিসাব করে `ebook_files` টেবিলে সেভ করবে।
- বই পড়ার সময় একটি ১৫ মিনিটের সাইন্ড ওয়ান-টাইম স্ট্রিমিং টোকেন জেনারেট হবে, যা মেমোরিতে চাঙ্ক আকারে ক্যানভাস রিডারে ফাইল স্ট্রিম করবে।

#### ২. টার্গেট ফাইলসমূহ:
- `apps/api/apps/core_platform/storage/base.py`: অ্যাবস্ট্রাক্ট `StorageService` ইন্টারফেস।
- `apps/api/apps/core_platform/storage/google_drive.py`: Google Drive API v3 অ্যাডাপ্টার।
- `apps/api/apps/core_platform/storage/server_storage.py`: সার্ভার লোকাল ভলিউম অ্যাডাপ্টার।
- `apps/api/apps/core_platform/storage/factory.py`: স্টোরেজ প্রোভাইডার ফ্যাক্টরি।
- `apps/api/apps/ebooks/services.py`: ই-বুক ফাইল প্রসেসিং, হ্যাশিং ও ভ্যালিডেশন সার্ভিস।
- `apps/api/apps/ebooks/api.py`: অ্যাডমিন আপলোড এন্ডপয়েন্ট ও স্টোরেজ হেলথ চেক এন্ডপয়েন্ট।

#### 🤖 Standalone Agent Execution Prompt (Phase 2):
```text
Role: Principal Cloud Storage Architect & Python Systems Engineer
Task: Build the Dual Storage Engine (Google Drive API v3 & Server Storage Volume) and Secure Streaming Chunk Service for PORASUNA Digital E-Book Marketplace.

Context & Rules:
- Refer to `PRD.md` (v1.0.0) §5.5, `architecture.md` (v4.0.0) §4.3, and `api-spec.md` (v3.0.0) Domain 2.
- Golden Invariant: Never expose raw Google Drive URLs or public web server paths to the frontend.
- Admin chooses storage_provider per ebook ('google_drive' or 'server_local').
- Secure reader token must have a 15-minute TTL signed with HMAC-SHA256.

Step-by-Step Implementation Instructions:
1. Implement `apps/api/apps/core_platform/storage/base.py`:
   - Define abstract class `StorageProvider(ABC)` with methods:
     - `upload_file(file_obj, filename: str) -> dict` (returns storage_file_id, size_bytes, sha256)
     - `download_stream(file_id: str) -> Iterator[bytes]` (streams file in 64KB chunks)
     - `delete_file(file_id: str) -> bool`
     - `check_health() -> dict` (status, latency_ms)

2. Implement `apps/api/apps/core_platform/storage/google_drive.py`:
   - Use `google-api-python-client` and `google-auth` with Service Account credentials.
   - Upload file directly to configured folder ID (`GOOGLE_DRIVE_FOLDER_ID`).
   - Implement chunked streaming via `MediaIoBaseDownload`.
   - Never set file permission to 'anyoneWithLink' (must remain strictly private).

3. Implement `apps/api/apps/core_platform/storage/server_storage.py`:
   - Store files under `/data/ebook_storage/vault/{year}/{month}/{uuid}.pdf`.
   - Ensure secure file permissions (0600) and atomic writes.
   - Stream files using Python generator yielding 64KB chunks.

4. Implement `apps/api/apps/core_platform/storage/factory.py`:
   - Function `get_storage_provider(provider_type: str) -> StorageProvider` returning appropriate singleton.

5. Implement Endpoints in `apps/api/apps/ebooks/api.py`:
   - `POST /api/v1/admin/ebooks/{id}/upload`:
     Accepts multipart form-data: `file`, `storage_provider` ('google_drive'|'server_local'), `is_sample` (bool).
     Validates PDF format, calculates SHA-256, extracts total pages, uploads to chosen provider, creates `EBookFile` record, updates `EBook` total_pages and storage_provider.
   - `GET /api/v1/admin/storage/connections`:
     Returns active storage connections and their health status.
   - `POST /api/v1/admin/storage/connections/test`:
     Tests connectivity and latency for Google Drive and Server Storage.

6. Implement Reader Stream Token Generation & Endpoint:
   - `GET /api/v1/ebooks/{id}/read-token`:
     Requires active customer BookEntitlement.
     Generates encrypted, time-limited token (15-min TTL) bound to `(user_id, ebook_id, device_fingerprint)`.
   - `GET /api/v1/ebooks/{id}/read-stream?token=...`:
     Validates token, streams PDF bytes chunk-by-chunk with `Content-Type: application/pdf` and `Content-Disposition: inline`.
     Sets cache-control to `no-store, no-cache, must-revalidate, private`.

Verification & DoD:
- Test server storage upload and streaming with sample PDF.
- Verify that streaming returns 200 OK with correct content length and chunked encoding.
- Verify that requesting stream without valid token or entitlement returns 403 Forbidden.
- Run `python manage.py test apps.ebooks` and verify 100% pass rate.
```

---

### 🔐 ফেজ ৩: কাস্টমার অথেনটিকেশন, স্মার্ট ২-ডিভাইস লক ও সেশন সিকিউরিটি (Phase 3)

> **ফেজ স্ট্যাটাস:** 🟡 **READY TO EXECUTE (বাস্তবায়নের জন্য প্রস্তুত)**  
> **লক্ষ্য:** কাস্টমার রেজিস্ট্রেশন, ওটিপি ভেরিফিকেশন, পাসওয়ার্ড হ্যাশিং (Argon2id), রেডিস-ব্যাকড স্মার্ট ২-ডিভাইস লক এবং ডিভাইস সোয়াপ চ্যালেঞ্জ বাস্তবায়ন করা।

#### ১. উদ্দেশ্য ও স্কোপ:
- কাস্টমার ইমেইল ও বাংলাদেশি ফোন নম্বর (`+8801[3-9]\d{8}`) দিয়ে রেজিস্টার করবেন।
- ওটিপি সিকিউরিটি: প্রতি ফোন নম্বরে প্রতি ১৫ মিনিটে সর্বোচ্চ ৩টি ওটিপি রিকোয়েস্ট, ওটিপি লাইফটাইম ৩ মিনিট, ৩ বার ভুল কোড দিলে ওটিপি স্বয়ংক্রিয়ভাবে বাতিল।
- **স্মার্ট ২-ডিভাইস লক অ্যালগরিদম:**
  - প্রতিটি লগইনে ব্রাউজার/ডিভাইস ফিঙ্গারপ্রিন্ট (`device_fingerprint`) হিসাব করা হবে।
  - যদি কাস্টমারের সক্রিয় ডিভাইসের সংখ্যা < ২ হয়, নতুন ডিভাইসটি স্বয়ংক্রিয়ভাবে স্লট ১ বা ২ হিসেবে অনুমোদিত হবে।
  - যদি ২টিতেই সক্রিয় ডিভাইস থাকে এবং বর্তমান ফিঙ্গারপ্রিন্ট কোনোটির সাথে না মেলে, সিস্টেম তাৎক্ষণিকভাবে **`409 Conflict` (DEVICE_LIMIT_REACHED)** রিটার্ন করবে।
  - রেসপন্সে একটি ৫ মিনিটের লাইফটাইমের `pending_login_token` এবং বর্তমানে সক্রিয় ২টি ডিভাইসের তালিকা প্রদান করা হবে।
  - কাস্টমার যেকোনো একটি ডিভাইস সিলেক্ট করে `/api/v1/auth/device-challenge/swap` কল করলে পুরোনো ডিভাইসটি ড্রপ হয়ে নতুন ডিভাইসটি সক্রিয় হবে।
  - অ্যাডমিন ড্যাশবোর্ড থেকে ১-ক্লিক ডিভাইস রিসেট (`POST /api/v1/admin/users/{id}/reset-devices`) থাকবে, যার অডিট লগ `support_device_reset_audits` টেবিলে সেভ হবে।

#### ২. টার্গেট ফাইলসমূহ:
- `apps/api/apps/users_auth/services.py`: ওটিপি সার্ভিস, জেডব্লিউটি ইস্যু ও ডিভাইস ভ্যালিডেশন ইঞ্জিন।
- `apps/api/apps/users_auth/api.py`: অথেনটিকেশন ও ডিভাইস ম্যানেজমেন্ট এপিআই রাউটার।
- `apps/api/apps/core_platform/middleware.py`: ডিভাইস ফিঙ্গারপ্রিন্ট ও সেশন ভ্যালিডেশন মিডলওয়্যার।
- `apps/web/src/app/login/page.tsx`: ২-ডিভাইস চ্যালেঞ্জ ও সোয়াপ হ্যান্ডলিং সহ লগইন পেজ।
- `apps/web/src/app/devices/page.tsx`: কাস্টমার অ্যাক্টিভ ডিভাইস ম্যানেজমেন্ট ড্যাশবোর্ড।

#### 🤖 Standalone Agent Execution Prompt (Phase 3):
```text
Role: Principal Security Architect & Lead Backend Engineer
Task: Implement Customer Authentication, Argon2id Password Hashing, OTP Abuse Protection, Redis Smart 2-Device Lock, and Device Replacement Challenge for PORASUNA.

Context & Rules:
- Refer to `PRD.md` (v1.0.0) §5.3, `architecture.md` (v4.0.0) §4.2, `api-spec.md` (v3.0.0) Domain 1, and `database.md` (v2.0.0) Domain 1.
- Golden Invariant: Maximum 2 concurrent active devices per customer account.
- 3rd device login attempt must raise 409 Conflict with `pending_login_token`.
- Device slot swap must be atomic using Redis locks to prevent race conditions.

Step-by-Step Implementation Instructions:
1. Implement Services in `apps/api/apps/users_auth/services.py`:
   - `DeviceService.register_or_verify_device(user, fingerprint, name, user_agent, ip)`:
     Atomically checks active devices in Redis & PostgreSQL.
     If existing active device: updates last_active_at, returns (device, True).
     If active count < 2: assigns next slot (1 or 2), creates UserDevice record, sets Redis key `user:{id}:devices`, returns (device, True).
     If active count == 2: generates secure pending_login_token (5-min TTL in Redis), returns (pending_token, active_devices, False).
   - `DeviceService.swap_device(pending_token, device_id_to_replace, new_fingerprint, new_name, user_agent, ip)`:
     Validates pending token, deactivates chosen device, invalidates its refresh tokens/sessions, registers new device in the vacated slot.
   - `OTPService.send_otp(phone, email, purpose)`:
     Enforces rate limits (max 3 per 15 min via Redis sliding window).
     Stores SHA-256 hash of 6-digit OTP with 3-minute expiry.
   - `OTPService.verify_otp(phone, email, code, purpose)`:
     Validates hash, tracks attempt count (max 3), marks is_consumed=True on success.

2. Implement REST Endpoints in `apps/api/apps/users_auth/api.py`:
   - `POST /api/v1/auth/register`: Create user with verified phone/email.
   - `POST /api/v1/auth/login`: Email/Password or Phone/Password + device fingerprint. Returns JWT access & refresh tokens on success, or 409 Conflict with `pending_login_token` and `active_devices`.
   - `POST /api/v1/auth/otp/send`: Request OTP.
   - `POST /api/v1/auth/otp/verify`: Verify OTP.
   - `POST /api/v1/auth/device-challenge/swap`: Replace one device with the pending device.
   - `POST /api/v1/auth/refresh`: Refresh JWT access token.
   - `POST /api/v1/auth/logout`: Revoke active session and device.
   - `GET /api/v1/auth/devices`: List current customer's 2 devices.
   - `DELETE /api/v1/auth/devices/{id}`: Customer voluntarily disconnects one device.
   - `POST /api/v1/admin/users/{id}/reset-devices`: Admin 1-click device reset (records SupportDeviceResetAudit).

3. Frontend Implementation in `apps/web`:
   - Integrate `FingerprintJS` or client-side fingerprint generator in `src/lib/fingerprint.ts`.
   - In `src/app/login/page.tsx`, handle 409 Conflict response: display modal listing currently active devices with device names, browser types, and last active dates. Customer selects one device to replace, triggering `swap_device` API seamlessly.

Verification & DoD:
- Test 1: Log in with Device A (succeeds, Slot 1).
- Test 2: Log in with Device B (succeeds, Slot 2).
- Test 3: Log in with Device C (fails with 409 Conflict, receives pending_login_token).
- Test 4: Swap Device A for Device C (Device A session revoked, Device C becomes active in Slot 1).
- Test 5: Verify Device A can no longer access protected endpoints (returns 401 Unauthorized).
- Run automated tests: `python manage.py test apps.users_auth` (100% pass).
```

---

### 💳 ফেজ ৪: ডিজিটাল ই-কমার্স, bKash সার্ভার-টু-সার্ভার পেমেন্ট গেটওয়ে, কুপন ও ইনভয়েস (Phase 4)

> **ফেজ স্ট্যাটাস:** 🟡 **READY TO EXECUTE (বাস্তবায়নের জন্য প্রস্তুত)**  
> **লক্ষ্য:** কাস্টমার কার্ট, চেকআউট, কুপন স্লট লক, bKash টোকেনাইজড পেমেন্ট গেটওয়ে সার্ভার ভেরিফিকেশন, স্বয়ংক্রিয় লাইব্রেরি এন্টাইটেলমেন্ট এবং ইনভয়েস তৈরি।

#### ১. উদ্দেশ্য ও স্কোপ:
- কাস্টমার এক বা একাধিক ডিজিটাল ই-বুক কার্টে যুক্ত করবেন বা সরাসরি "Buy Now" করবেন।
- কুপন কোড ভ্যালিডেশন: শতকরা বা ফিক্সড ছাড়, মিনিমাম অর্ডার ভ্যালু চেক এবং চেকআউটের সময় ১৫ মিনিটের জন্য রেডিসে কুপন স্লট লক (`CouponReservation`)।
- **bKash Checkout (Tokenized API v1.2.0):**
  1. `create-payment`: ব্যাকএন্ড bKash-এর সাথে সার্ভার-টু-সার্ভার হ্যান্ডশেক করে পেমেন্ট আইডি ও `bkashURL` তৈরি করবে।
  2. `callback`: গ্রাহক পিন/ওটিপি দেওয়ার পর bKash ব্যাকএন্ডে কলব্যাক পাঠাবে। ব্যাকএন্ড `executePayment` কল করে স্ট্যাটাস নিশ্চিত করবে।
  3. কোনো অবস্থাতেই ক্লায়েন্ট-সাইড পেমেন্ট সাকসেসের ওপর ভিত্তি করে বইয়ের অ্যাক্সেস দেওয়া যাবে না।
  4. পেমেন্ট নিশ্চিত হলে `Order` স্ট্যাটাস `COMPLETED` হবে, `BookEntitlement` স্বয়ংক্রিয়ভাবে সক্রিয় হবে এবং গ্রাহকের অ্যাকাউন্টে ইনভয়েস পিডিএফ জেনারেট হবে।
- রিফান্ড ম্যানেজমেন্ট: অ্যাডমিন চাইলে অর্ডার রিফান্ড করতে পারবেন (`Refund` টেবিল), যা গ্রাহকের বই অ্যাক্সেস রিভোক করবে।

#### ২. টার্গেট ফাইলসমূহ:
- `apps/api/apps/commerce/services.py`: কার্ট, কুপন ইঞ্জিন, bKash গেটওয়ে অ্যাডাপ্টার ও অর্ডার ফুলফিলমেন্ট সার্ভিস।
- `apps/api/apps/commerce/api.py`: কার্ট, চেকআউট, পেমেন্ট ও ইনভয়েস এপিআই রাউটার।
- `apps/web/src/app/cart/page.tsx`: কার্ট ম্যানেজমেন্ট ও কুপন অ্যাপ্লাই।
- `apps/web/src/app/checkout/page.tsx`: bKash পেমেন্ট রিডাইরেক্ট ও পেমেন্ট হ্যান্ডলিং।
- `apps/web/src/app/orders/[id]/page.tsx`: অর্ডার রিসিট ও ইনভয়েস ডাউনলোড ভিউ।

#### 🤖 Standalone Agent Execution Prompt (Phase 4):
```text
Role: Principal FinTech Architect & Payment Integration Engineer
Task: Implement Digital E-Commerce, Coupon Reservation Engine, Server-to-Server bKash Tokenized Payment Integration, and Book Entitlement Activation for PORASUNA.

Context & Rules:
- Refer to `PRD.md` (v1.0.0) §5.4, `architecture.md` (v4.0.0) §4.1, `api-spec.md` (v3.0.0) Domain 3, and `database.md` (v2.0.0) Domain 3.
- All monetary amounts strictly use `DecimalField(max_digits=14, decimal_places=2)`.
- Zero client-side trust: Book access is granted strictly after server-verified payment execution.
- Payment idempotent lock via Redis prevents double execution.

Step-by-Step Implementation Instructions:
1. Implement Coupon Service in `apps/api/apps/commerce/services.py`:
   - `validate_and_reserve_coupon(code, user, order_amount)`:
     Validates dates, usage limits, user limit, min order amount.
     Creates a 15-minute temporary reservation in Redis & `coupon_reservations`.
     Calculates discount capped at `max_discount_cap`.
   - `commit_coupon_usage(reservation_id, order)`:
     Permanently converts reservation to `CouponUsage` upon payment completion.

2. Implement bKash Tokenized API v1.2.0 Gateway:
   - Methods: `grant_token()`, `create_payment(order)`, `execute_payment(payment_id)`, `query_payment(payment_id)`, `refund_payment(payment, amount, reason)`.
   - Automatic token caching in Redis with 50-minute TTL.
   - Idempotency check on `transaction_id` (unique index in database).

3. Implement Order Fulfillment Workflow:
   - When payment succeeds:
     a) Update `Payment` status to 'SUCCESS', save transaction_id and raw_gateway_response.
     b) Update `Order` status to 'COMPLETED', set completed_at.
     c) For each item in `order.items.all()`:
        Create `BookEntitlement` (user=order.user, ebook=item.ebook, order=order, status='ACTIVE', is_download_allowed=item.ebook.is_downloadable).
        Initialize empty `ReadingProgress` record for resume tracking.
     d) Generate sequential invoice: `Invoice.objects.create(invoice_number=f"INV-{date}-{uuid[:6]}", order=order, user=order.user, total_amount=order.payable_amount)`.
     e) Emit `TransactionalOutboxEvent` for email receipt and Meta CAPI Purchase event dispatch.

4. Implement REST Endpoints in `apps/api/apps/commerce/api.py`:
   - `GET /api/v1/cart`: Get current user's cart.
   - `POST /api/v1/cart/items`: Add ebook to cart.
   - `DELETE /api/v1/cart/items/{id}`: Remove ebook from cart.
   - `POST /api/v1/coupons/apply`: Validate and calculate discount.
   - `POST /api/v1/checkout/create-order`: Create pending order with items and coupon.
   - `POST /api/v1/checkout/bkash/create-payment`: Initiate bKash payment URL.
   - `POST /api/v1/checkout/bkash/callback`: Server callback URL for executePayment.
   - `GET /api/v1/orders`: Customer order history.
   - `GET /api/v1/orders/{id}`: Order details.
   - `GET /api/v1/orders/{id}/invoice`: Download PDF invoice.
   - `POST /api/v1/admin/orders/{id}/refund`: Admin process refund and revoke entitlements.

5. Frontend Implementation in `apps/web`:
   - Cart Drawer & Cart Page with Bengali currency formatting (৳).
   - Checkout flow redirecting seamlessly to bKash gateway.
   - Payment Callback page (`/pay/callback`) polling order status and redirecting to "My Library".

Verification & DoD:
- Test coupon discount calculation and max cap enforcement.
- Test simulated bKash checkout flow (create -> execute -> order completed).
- Verify that customer immediately sees purchased book in `BookEntitlement` / My Library.
- Verify invoice record creation with accurate tax/discount breakdown.
- Run automated tests: `python manage.py test apps.commerce` (100% pass).
```

---

### 📖 ফেজ ৫: ইন-প্ল্যাটফর্ম ক্লিন DRM রিডার ইঞ্জিন, রিডিং প্রগ্রেস ও স্টোরফ্রন্ট UI (Phase 5)

> **ফেজ স্ট্যাটাস:** 🟡 **READY TO EXECUTE (বাস্তবায়নের জন্য প্রস্তুত)**  
> **লক্ষ্য:** ব্রাউজারে কাস্টমারের জন্য সম্পূর্ণ পাইরেসি-প্রতিরোধী ক্লিন DRM রিডার (HTML5 ক্যানভাস, জিরো ওয়াটারমার্ক, নো প্রিন্ট/কপি), কন্টিনিউ রিডিং অটো-সিনক্রোনাইজেশন এবং আধুনিক স্টোরফ্রন্ট UI তৈরি।

#### ১. উদ্দেশ্য ও স্কোপ:
- **ক্লিন রিডার অভিজ্ঞতা (No Floating Watermark):**
  - রিডারের ভিউপোর্টে গ্রাহকের নাম, ফোন নম্বর বা কোনো ভাসমান ওয়াটারমার্ক প্রদর্শন করা যাবে না।
  - গ্রাহক যাতে বই পড়ার সময় কোনো দৃষ্টি-বিভ্রান্তিকর উপাদান ছাড়াই স্বচ্ছভাবে পড়তে পারেন।
- **কঠোর পাইরেসি প্রতিরোধ (Clean DRM & Anti-Theft):**
  - মূল PDF ফাইল সরাসরি ডোম ট্রিতে বা `<iframe>` বা `<embed>` দিয়ে লোড হবে না।
  - PDF.js ব্যবহার করে প্রতিটি পেজ মেমোরিতে লোড করে **HTML5 `<canvas>`** এ ড্র করা হবে।
  - মাউস রাইট ক্লিক (`contextmenu`), ড্র্যাগ ও টেক্সট সিলেক্ট (`user-select: none`) বন্ধ থাকবে।
  - কীবোর্ড শর্টকাট ইন্টারসেপশন: `Ctrl+P`, `Ctrl+S`, `Ctrl+C`, `Ctrl+U`, `F12` ইন্টারসেপ্ট করে বন্ধ রাখা হবে।
  - প্রিন্ট ইন্টারসেপশন: CSS `@media print { body * { display: none !important; } }` দিয়ে প্রিন্ট হাইড থাকবে এবং `window.onbeforeprint` ইভেন্টে ক্যানভাস মেমোরি ক্লিয়ার করে প্রিন্টারে সম্পূর্ণ ফাঁকা সাদা পাতা পাঠানো হবে।
- **`is_downloadable` নীতি:**
  - যদি কোনো বইতে `is_downloadable = False` থাকে, তবে ডাউনলোডের কোনো বাটন বা অপশন থাকবে না।
  - যদি `True` হয়, তবে আলাদা সিকিউর টাইমড ডাউনলোড লিংক পাওয়া যাবে।
- **রিডিং প্রগ্রেস ও কন্টিনিউ রিডিং (Continue Reading):**
  - কাস্টমার প্রতিটি পেজ উল্টানোর পর বা স্ক্রল করার সাথে সাথে ব্যাকএন্ডে Debounced API কল (`POST /api/v1/ebooks/{id}/reading-progress`) হবে।
  - সংরক্ষিত হবে: `last_read_page`, `total_pages`, `scroll_offset_ratio`, `reading_percentage`, `last_device_name`।
  - কাস্টমার পরবর্তীতে যেকোনো অনুমোদিত ডিভাইস থেকে বইটি ওপেন করলে স্বয়ংক্রিয়ভাবে সর্বশেষ পড়ার পৃষ্ঠা থেকে রিডিং শুরু হবে।
- **স্টোরফ্রন্ট UI (Next.js 15 App Router):**
  - হোমপেজ (হিরো ব্যানার, জনপ্রিয় বই, ক্যাটাগরি গ্রিড, নতুন প্রকাশিত বই)।
  - বইয়ের বিস্তারিত পেজ (কভার ইমেজ, নমুনা প্রিভিউ রিডার, মূল্য ও ছাড়ের ব্যাজ, লেখকের তথ্য, কার্ট বাটন)।
  - মাই লাইব্রেরি পেজ (`/library`): কেনা বইয়ের তালিকা, পড়ার অগ্রগতির পারসেন্টেজ বার এবং "পড়া চালিয়ে যান" বাটন।

#### ২. টার্গেট ফাইলসমূহ:
- `apps/web/src/components/reader/CanvasReader.tsx`: মূল HTML5 ক্যানভাস DRM রিডার ইঞ্জিন।
- `apps/web/src/components/reader/ReaderToolbar.tsx`: পেজিনেশন, জুম, ফুলস্ক্রিন, নাইট মোড টুলবার।
- `apps/web/src/hooks/useReadingProgress.ts`: রিডিং প্রগ্রেস অটো-সেভ ও সিন্ক হুক।
- `apps/web/src/app/library/page.tsx`: গ্রাহকের মাই লাইব্রেরি ড্যাশবোর্ড।
- `apps/web/src/app/books/[slug]/page.tsx`: বইয়ের ক্যাটালগ ডিটেইলস পেজ।
- `apps/web/src/app/read/[id]/page.tsx`: পূর্ণাঙ্গ রিডার ভিউ।

#### 🤖 Standalone Agent Execution Prompt (Phase 5):
```text
Role: Principal Frontend Engineer & Web DRM Specialist
Task: Build the Clean In-Platform DRM Canvas Reader, Reading Progress Auto-Sync Engine, and Next.js 15 Storefront UI for PORASUNA Digital E-Book Marketplace.

Context & Rules:
- Refer to `PRD.md` (v1.0.0) §5.2, §5.6, `architecture.md` (v4.0.0) §4.3, §4.4, §6, and `api-spec.md` (v3.0.0) Domain 2.
- Golden Invariant 1: No Floating Watermarks on reader canvas (Clean Reader Experience).
- Golden Invariant 2: Zero raw PDF leaks; render strictly via PDF.js on HTML5 Canvas.
- Golden Invariant 3: Intercept and disable copy, save, dev tools, and print (DOM wipe on print).
- Golden Invariant 4: `is_downloadable = False` completely hides download UI.
- Golden Invariant 5: Seamless reading progress persistence across customer's 2 devices.

Step-by-Step Implementation Instructions:
1. Implement DRM Canvas Reader in `apps/web/src/components/reader/CanvasReader.tsx`:
   - Fetch 15-min signed stream token via `GET /api/v1/ebooks/{id}/read-token`.
   - Load PDF bytes through PDF.js worker into memory ArrayBuffer.
   - Render page to HTML5 `<canvas>` element scaled to device pixel ratio (`window.devicePixelRatio`).
   - Anti-theft Event Listeners:
     - `contextmenu`: `e.preventDefault()`
     - `keydown`: Block `Ctrl+P`, `Ctrl+S`, `Ctrl+C`, `Ctrl+U`, `F12`, `PrintScreen`.
     - `copy`: Wipe clipboard or prevent default.
     - `@media print`: Inject CSS ensuring all body elements have `display: none !important`.
     - `window.addEventListener('beforeprint', () => { clearCanvasBuffers(); })`.
   - If `book.is_downloadable === false`: Do not render any download icon or anchor tag.

2. Implement Reading Progress Hook (`useReadingProgress.ts`):
   - On book open: Fetch progress from `GET /api/v1/ebooks/{id}/reading-progress`. Jump directly to `last_read_page`.
   - On page change: Debounce (500ms) and dispatch `POST /api/v1/ebooks/{id}/reading-progress` with `{last_read_page, total_pages, scroll_offset_ratio, reading_percentage, device_name}`.

3. Implement Storefront Pages in `apps/web`:
   - `src/app/page.tsx`: E-Book storefront with featured carousels, category pills, search bar, bestsellers.
   - `src/app/books/[slug]/page.tsx`: Book details, author bio, sample preview button, buy now / add to cart buttons, pricing badge.
   - `src/app/library/page.tsx`: Customer purchased books grid with continue reading progress bar, last read date.
   - `src/app/read/[id]/page.tsx`: Dedicated clean fullscreen reader page.

Verification & DoD:
- Verify that PDF loads in HTML5 Canvas without exposing raw PDF link in network tab or DOM inspector.
- Verify that `Ctrl+P` and Print dialog shows blank white page without book content.
- Verify that text selection and right-click context menu are disabled inside reader.
- Verify that reading page changes are saved to DB and restored on another browser tab/device.
- Run `cd apps/web && npx tsc --noEmit` (0 errors).
```

---

### 📊 ফেজ ৬: মার্কেটিং অ্যাট্রিবিউশন, Meta CAPI & GA4 ট্র্যাকিং, অ্যাডমিন BI ও প্রোডাকশন হার্ডেনিং (Phase 6)

> **ফেজ স্ট্যাটাস:** 🟡 **READY TO EXECUTE (বাস্তবায়নের জন্য প্রস্তুত)**  
> **লক্ষ্য:** ৩০ দিনের First/Last-Touch UTM অ্যাট্রিবিউশন, মেটা কনভার্সন এপিআই (CAPI) ও GA4 সার্ভার ইভেন্ট ডিসপ্যাচ (১০০% ডিডুপ্লিকেটেড), কঠোর প্রাইভেসি হ্যাশিং (SHA-256), অ্যাডমিন BI ড্যাশবোর্ড এবং প্রোডাকশন Caddy/Docker ডিপ্লয়মেন্ট।

#### ১. উদ্দেশ্য ও স্কোপ:
- **মাল্টি-চ্যানেল ট্র্যাকিং ও অ্যাট্রিবিউশন:**
  - কাস্টমার যখন ফেসবুক বা গুগল অ্যাড লিংক দিয়ে ওয়েবসাইটে প্রবেশ করবেন, মিডলওয়্যার `utm_source`, `utm_medium`, `utm_campaign`, `fbclid`, `gclid` কুকিতে ৩০ দিনের মেয়াদে স্টোর করবে।
  - অর্ডার প্লেস হওয়ার সময় অর্ডারের সাথে UTM সোর্স ট্যাগ হয়ে যাবে।
- **সার্ভার-সাইড ট্র্যাকিং (Meta CAPI & GA4):**
  - পেমেন্ট ভেরিফাই হওয়ার পর ব্যাকগ্রাউন্ড ARQ ওয়ার্কার মেটা CAPI ও GA4 Measurement Protocol-এ `Purchase` ইভেন্ট পাঠাবে।
  - ডিডুপ্লিকেশন নিশ্চিত করতে ব্রাউজার পিক্সেল এবং সার্ভার CAPI উভয়ের জন্য `event_id = str(order.uuid)` ব্যবহার করা হবে।
  - প্রাইভেসি রুল: কোনো পাসওয়ার্ড বা কার্ডের তথ্য পাঠানো যাবে না। ইমেইল এবং ফোন নম্বর (`+880...`) লোয়ারকেস ও স্ট্রিপ করে строго **SHA-256** দিয়ে হ্যাশ করে CAPI-তে পাঠাতে হবে।
- **অ্যাডমিন মার্কেটিং BI ড্যাশবোর্ড (`/admin/analytics`):**
  - Total Ad Spend, Total Revenue, Total Purchases.
  - Cost Per Purchase (CPP), Conversion Rate (CR), Return on Ad Spend (ROAS).
  - Facebook বনাম Google Ads ক্যাম্পেইন ভিত্তিক পারফরম্যান্স তুলনা।
- **প্রোডাকশন হার্ডেনিং:**
  - Caddy 2.8 রিভার্স প্রক্সি কনফিগারেশন (অটো TLS ও HTTP/3)।
  - ৭টি ডকার কনটেইনার প্রোডাকশন টপোলজি ও হেলথচেক ভেরিফিকেশন।

#### ২. টার্গেট ফাইলসমূহ:
- `apps/api/apps/marketing/services.py`: মেটা CAPI ডিসপ্যাচার, GA4 প্রোটোকল সার্ভিস ও PII হ্যাশার।
- `apps/api/apps/marketing/api.py`: মার্কেটিং ইভেন্ট ডিসপ্যাচ ও অ্যানালিটিক্স মেট্রিক্স এপিআই।
- `apps/api/apps/core_platform/middleware.py`: UTM অ্যাট্রিবিউশন কুকি মিডলওয়্যার।
- `apps/web/src/app/admin/analytics/page.tsx`: অ্যাডমিন BI চার্ট ও ROAS ড্যাশবোর্ড।
- `Caddyfile`: প্রোডাকশন Caddy কনফিগারেশন।
- `docker-compose.prod.yml`: প্রোডাকশন ডেপ্লয়মেন্ট কনটেইনার টপোলজি।

#### 🤖 Standalone Agent Execution Prompt (Phase 6):
```text
Role: Principal Marketing Data Architect & DevOps Engineer
Task: Implement 30-Day UTM Attribution, Server-Side Meta CAPI & GA4 Tracking with Zero Deduplication Leakage, Admin BI Analytics Dashboard, and Production Deployment Infrastructure for PORASUNA.

Context & Rules:
- Refer to `PRD.md` (v1.0.0) §5.7, `architecture.md` (v4.0.0) §4.5, §5, §10, and `api-spec.md` (v3.0.0) Domain 4.
- Golden Invariant 1: 100% Event Deduplication via event_id = str(order.uuid).
- Golden Invariant 2: Hash customer PII (normalized email, phone in E.164 +880) with SHA-256 before dispatching to Meta CAPI.
- Golden Invariant 3: Zero leakage of credentials or financial pins to analytics engines.
- Golden Invariant 4: Admin BI calculates real-time ROAS = (Revenue / Ad Spend).

Step-by-Step Implementation Instructions:
1. Implement PII Hasher & CAPI Service in `apps/api/apps/marketing/services.py`:
   - `hash_pii(value: str) -> str`: Lowercases, strips whitespace, returns hashlib.sha256(value.encode('utf-8')).hexdigest().
   - `dispatch_meta_capi_purchase(order, client_ip, user_agent, fbp, fbc)`:
     Constructs Meta Conversions API v19.0 payload:
     - `event_name`: "Purchase"
     - `event_id`: str(order.uuid) (Crucial for deduplication with browser pixel)
     - `event_time`: int(order.completed_at.timestamp())
     - `user_data`: `em`: [hash_pii(order.user.email)], `ph`: [hash_pii(order.user.phone)], `client_ip_address`, `client_user_agent`, `fbp`, `fbc`.
     - `custom_data`: `currency`: "BDT", `value`: float(order.payable_amount), `content_type`: "product", `contents`: [{id: str(item.ebook_id), quantity: 1, item_price: float(item.final_price)} for item in order.items.all()].
     Dispatches asynchronously via httpx; updates `MarketingEvent` status to 'SENT' or 'FAILED'.
   - `dispatch_ga4_purchase(order, client_id)`:
     Sends Measurement Protocol POST to Google Analytics 4 with items array and transaction_id = str(order.uuid).

2. Implement 30-Day Referral & UTM Cookie Middleware:
   - In `apps/api/apps/core_platform/middleware.py`:
     Capture `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` from query params.
     Persist in signed cookie `porasuna_utm` with 30-day TTL (First-touch / Last-touch attribution policy).

3. Implement Admin Analytics Endpoints in `apps/api/apps/marketing/api.py`:
   - `GET /api/v1/admin/analytics/dashboard`:
     Aggregates: Total Revenue, Total Ad Spend, ROAS (Revenue / Ad Spend), Total Orders, Cost Per Purchase (CPP = Ad Spend / Orders), Conversion Rate.
   - `GET /api/v1/admin/analytics/campaigns`:
     Returns breakdown by platform ('facebook' vs 'google') and utm_campaign.

4. Implement Admin Analytics Dashboard UI in `apps/web`:
   - Metric cards: Total Revenue (৳), Total Ad Spend (৳), ROAS (x.xx), Cost Per Purchase (৳).
   - Comparative chart: Facebook Ads vs Google Ads performance.
   - Campaign ROI table with UTM source, spend, conversions, and revenue.

5. Production Hardening & Caddy:
   - Configure `Caddyfile` for automated HTTPS, TLS 1.3, HTTP/3, and reverse proxy routing to web (port 3000) and api (port 8000).
   - Validate `docker-compose.prod.yml` (7 containers: web, api, db, redis_cache, redis_exam, arq_worker, caddy).

Verification & DoD:
- Simulate purchase and verify that Meta CAPI event payload contains SHA-256 hashed email/phone and correct event_id.
- Verify deduplication: verify that browser pixel event_id matches CAPI event_id.
- Verify Admin Analytics calculations: ROAS and CPP reflect seeded spend and orders.
- Full system check: `python manage.py check --deploy` passes without critical warnings.
```

---

## 📚 পরিশিষ্টসমূহ (Appendices)

### পরিশিষ্ট ক: সম্পূর্ণ ২৪টি পোস্টগ্রেস টেবিল রেফারেন্স (Database Schema Dictionary)

| ক্র | টেবিলের নাম (SQL Table) | ডোমেইন (App) | প্রাথমিক কী (PK) | মূল দায়িত্ব ও বৈশিষ্ট্য |
| :---: | :--- | :--- | :--- | :--- |
| **১** | `users` | `users_auth` | UUID | কাস্টমার ও অ্যাডমিন অ্যাকাউন্ট, Argon2id হ্যাশ, ইমেইল/ফোন |
| **২** | `roles` | `users_auth` | VARCHAR(30) | সিস্টেম রোলসমূহ (ADMIN, SUPPORT, CUSTOMER) |
| **৩** | `user_roles` | `users_auth` | Composite | ইউজার ও রোলের অ্যাসাইনমেন্ট |
| **৪** | `user_devices` | `users_auth` | UUID | স্মার্ট ২-ডিভাইস স্লট ট্র্যাকিং (স্লট ১ ও ২, ফিঙ্গারপ্রিন্ট) |
| **৫** | `user_sessions` | `users_auth` | UUID | অ্যাক্টিভ লগইন সেশন ও রিফ্রেশ টোকেন হ্যাশ |
| **৬** | `staff_profiles` | `users_auth` | UUID | সাপোর্ট ও অ্যাডমিন স্টাফদের এমপ্লয়ি প্রোফাইল |
| **৭** | `support_device_reset_audits` | `users_auth` | UUID | অ্যাডমিন কর্তৃক কাস্টমার ডিভাইস রিসেটের অপরিবর্তনীয় অডিট লগ |
| **৮** | `otp_verifications` | `users_auth` | UUID | ফোন/ইমেইল ওটিপি কোড হ্যাশ, এক্সপায়ারি ও অপব্যবহার রোধ |
| **৯** | `ebook_categories` | `ebooks` | UUID | বইয়ের ক্যাটাগরি ও প্যারেন্ট-চাইল্ড হায়ারার্কি |
| **১০** | `ebook_authors` | `ebooks` | UUID | লেখক ও সম্পাদকদের প্রোফাইল ও বায়ো |
| **১১** | `ebooks` | `ebooks` | UUID | বইয়ের মেটাডেটা, মূল্য (`NUMERIC 14,2`), ডাউনলোড পারমিশন, স্টোরেজ মোড |
| **১২** | `ebook_files` | `ebooks` | UUID | ড্রাইভ ফাইল আইডি বা লোকাল ভলিউম পাথ, সাইজ, SHA-256 হ্যাশ |
| **১৩** | `storage_connections` | `ebooks` | VARCHAR(50) | গুগল ড্রাইভ ও সার্ভার স্টোরেজ কানেকশন কনফিগারেশন |
| **১৪** | `book_entitlements` | `ebooks` | UUID | ভেরিফায়েড পেমেন্ট পরবর্তী কাস্টমার লাইব্রেরি অ্যাক্সেস অনুমতি |
| **১৫** | `reading_progress` | `ebooks` | UUID | লাস্ট রিড পেজ, পারসেন্টেজ ও ২-ডিভাইসে কন্টিনিউ রিডিং সিন্ক |
| **১৬** | `orders` | `commerce` | UUID | কাস্টমার অর্ডার, পেয়েবল অ্যামাউন্ট (`NUMERIC 14,2`), UTM সোর্স |
| **১৭** | `order_items` | `commerce` | UUID | অর্ডারের প্রতি লাইনের ই-বুক রেফারেন্স ও ইউনিট মূল্য |
| **১৮** | `payments` | `commerce` | UUID | bKash গেটওয়ে ট্রানজ্যাকশন আইডি ও ভেরিফিকেশন স্ট্যাটাস |
| **১৯** | `invoices` | `commerce` | UUID | ইউনিক ইনভয়েস নম্বর ও পিডিএফ মেটাডেটা |
| **২০** | `refunds` | `commerce` | UUID | অনুমোদিত রিফান্ডের ইতিহাস ও গেটওয়ে রিফান্ড রেফারেন্স |
| **২১** | `coupons` | `commerce` | UUID | ডিসকাউন্ট কুপন, পারসেন্টেজ/ফিক্সড ছাড়, ক্যাপ ও ভ্যালিডিটি |
| **২২** | `coupon_reservations` | `commerce` | UUID | চেকআউটের সময় ১৫ মিনিটের সাময়িক কুপন স্লট লক |
| **২৩** | `coupon_usages` | `commerce` | UUID | অর্ডার সফল হওয়ার পর কুপন ব্যবহারের চূড়ান্ত রেকর্ড |
| **২৪** | `marketing_campaigns` | `marketing` | UUID | ফেসবুক ও গুগল অ্যাড স্পেন্ড এবং UTM ক্যাম্পেইন ট্র্যাকিং |
| **২৫** | `marketing_events` | `marketing` | UUID | মেটা CAPI ও GA4 সার্ভার ইভেন্ট স্ট্যাটাস এবং `event_id` ডিডুপ্লিকেশন |
| **২৬** | `audit_logs` | `core_platform` | UUID | প্ল্যাটফর্ম সিকিউরিটি অ্যাকশন ও ইভেন্ট অডিট ট্রেইল |
| **২৭** | `platform_settings` | `core_platform` | VARCHAR(100) | সাইট কনফিগারেশন, মেটা পিক্সেল আইডি, bKash ক্রেডেনশিয়াল কিজ |
| **২৮** | `transactional_outbox_events` | `core_platform` | UUID | অ্যাট-লিস্ট-ওয়ান্স গ্যারান্টিযুক্ত ব্যাকগ্রাউন্ড আউটবক্স ডিসপ্যাচ |

---

### পরিশিষ্ট খ: কোর এপিআই রাউটার ম্যাট্রিক্স (Core API Endpoints)

| মেথড | এন্ডপয়েন্ট পাথ | ফেজ | পারমিশন | বর্ণনা ও রেসপন্স কোড |
| :--- | :--- | :---: | :--- | :--- |
| `POST` | `/api/v1/auth/register` | ফেজ ৩ | পাবলিক | কাস্টমার রেজিস্ট্রেশন (`201 Created`) |
| `POST` | `/api/v1/auth/login` | ফেজ ৩ | পাবলিক | লগইন + ২-ডিভাইস চেক (`200 OK` বা `409 Conflict`) |
| `POST` | `/api/v1/auth/device-challenge/swap` | ফেজ ৩ | পাবলিক (Token) | ৩য় ডিভাইসে সোয়াপ চ্যালেঞ্জ হ্যান্ডলিং (`200 OK`) |
| `GET` | `/api/v1/auth/devices` | ফেজ ৩ | কাস্টমার | কাস্টমারের সক্রিয় ২ ডিভাইসের তালিকা (`200 OK`) |
| `POST` | `/api/v1/admin/users/{id}/reset-devices` | ফেজ ৩ | অ্যাডমিন | অ্যাডমিন ১-ক্লিক ডিভাইস রিসেট (`200 OK`) |
| `POST` | `/api/v1/admin/ebooks/{id}/upload` | ফেজ ২ | অ্যাডমিন | ডুয়াল স্টোরেজ ফাইল আপলোড (`201 Created`) |
| `GET` | `/api/v1/ebooks/{id}/read-token` | ফেজ ২ | এন্টাইটেল্ড | ১৫ মিনিটের সাইন্ড রিডার টোকেন জেনারেট (`200 OK`) |
| `GET` | `/api/v1/ebooks/{id}/read-stream` | ফেজ ২ | সাইন্ড টোকেন | সুরক্ষিত মেমোরি চাঙ্ক স্ট্রিমিং (`200 OK`) |
| `GET` | `/api/v1/catalog/ebooks` | ফেজ ৫ | পাবলিক | ই-বুক ক্যাটালগ ফিল্টারিং ও সার্চ (`200 OK`) |
| `GET` | `/api/v1/catalog/ebooks/{slug}` | ফেজ ৫ | পাবলিক | ই-বুক বিস্তারিত পেজ ও স্যাম্পল তথ্য (`200 OK`) |
| `GET` | `/api/v1/library/my-books` | ফেজ ৫ | কাস্টমার | মাই লাইব্রেরি (কেনা বইয়ের তালিকা) (`200 OK`) |
| `POST` | `/api/v1/ebooks/{id}/reading-progress` | ফেজ ৫ | কাস্টমার | পেজ রিডিং পজিশন অটো-সেভ (`200 OK`) |
| `POST` | `/api/v1/cart/items` | ফেজ ৪ | কাস্টমার | কার্টে ই-বুক যোগ করা (`200 OK`) |
| `POST` | `/api/v1/coupons/apply` | ফেজ ৪ | কাস্টমার | কুপন ভ্যালিডেশন ও ১৫-মিনিট স্লট রিজার্ভেশন (`200 OK`) |
| `POST` | `/api/v1/checkout/create-order` | ফেজ ৪ | কাস্টমার | অর্ডার ইনিশিয়েট (`201 Created`) |
| `POST` | `/api/v1/checkout/bkash/create-payment` | ফেজ ৪ | কাস্টমার | bKash টোকেনাইজড পেমেন্ট URL জেনারেশন (`200 OK`) |
| `POST` | `/api/v1/checkout/bkash/callback` | ফেজ ৪ | bKash/সার্ভার | bKash পেমেন্ট এক্সিকিউশন ও ভেরিফিকেশন (`200 OK`) |
| `GET` | `/api/v1/orders/{id}/invoice` | ফেজ ৪ | কাস্টমার/অ্যাডমিন | সিকিউর ইনভয়েস পিডিএফ ডাউনলোড (`200 OK`) |
| `POST` | `/api/v1/marketing/events` | ফেজ ৬ | পাবলিক/কুকি | ক্লায়েন্ট ব্রাউজার ইভেন্ট লগ (`200 OK`) |
| `GET` | `/api/v1/admin/analytics/dashboard` | ফেজ ৬ | অ্যাডমিন | মার্কেটিং BI ড্যাশবোর্ড ও ROAS অ্যানালিটিক্স (`200 OK`) |

---

### পরিশিষ্ট গ: প্রধান সসীম অবস্থা মেশিন (Finite State Machines - FSM)

#### ১. অর্ডার ও পেমেন্ট লাইফসাইকেল FSM:
```
[PENDING] ────(Customer Initiates bKash)────► [PROCESSING]
    │                                             │
    ├─(bKash Execute Verified)─► [COMPLETED] ◄────┘
    │                                  │
    ├─(Payment Fails / Timeout)─► [FAILED]
    │                                  │
    └─(Admin Issues Refund)──────► [REFUNDED] (Entitlement Revoked)
```

#### ২. স্মার্ট ২-ডিভাইস লক স্টেট মেশিন:
```
[Login Request Received]
         │
         ▼
[Check Active Devices in Redis/DB]
         │
  ┌──────┴──────────────────────────┐
  │ Active Count < 2                │ Active Count == 2
  ▼                                 ▼
[Assign Slot 1 or 2]       [Check Fingerprint Match]
  │                                 │
  ▼                          ┌──────┴───────────────────┐
[Issue JWT Tokens (200 OK)]  │ Match Found              │ No Match
                             ▼                          ▼
                   [Update Last Active]     [Emit 409 Conflict]
                             │                          │
                             ▼                          ▼
                   [Issue JWT (200 OK)]     [Issue Pending Token (5m TTL)]
                                                        │
                                                        ▼
                                            [Wait for Swap Challenge]
                                                        │
                                                        ▼
                                            [Swap Device & Issue JWT]
```

---

### পরিশিষ্ট ঘ: প্রমিত এরর রেসপন্স এনভেলপ ও এরর কোড (Standard Error Dictionary)

সমস্ত ব্যর্থ এপিআই রিকোয়েস্টে কঠোরভাবে নিচের স্ট্যান্ডার্ড JSON ফরম্যাট বজায় রাখতে হবে:

```json
{
  "success": false,
  "error": {
    "code": "DEVICE_LIMIT_REACHED",
    "message": "আপনার অ্যাকাউন্টে সর্বোচ্চ ২টি ডিভাইস সীমাবদ্ধতা অতিক্রম করেছে। অনুগ্রহ করে একটি ডিভাইস প্রতিস্থাপন করুন।",
    "details": {
      "pending_login_token": "plt_9f83a21b4e...",
      "active_devices": [
        {
          "device_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
          "device_name": "Chrome on Windows 11",
          "last_active_at": "2026-11-17T22:30:00Z"
        },
        {
          "device_id": "1c2e3f4a-5b6c-7d8e-9f0a-1b2c3d4e5f6a",
          "device_name": "Safari on iPhone 15",
          "last_active_at": "2026-11-17T18:15:00Z"
        }
      ]
    }
  },
  "request_id": "req_01h9zxy...",
  "timestamp": "2026-11-17T23:55:00Z"
}
```

| HTTP স্ট্যাটাস | এরর কোড (`code`) | ব্যবহারের ক্ষেত্র ও কারণ |
| :---: | :--- | :--- |
| `400` | `BAD_REQUEST` | অবৈধ বা ভুল প্যারামিটার ইনপুট |
| `401` | `UNAUTHORIZED` | টোকেন নেই, অবৈধ বা এক্সপায়ার্ড টোকেন |
| `403` | `FORBIDDEN` | বইয়ের কেনা অ্যাক্সেস (Entitlement) নেই |
| `404` | `NOT_FOUND` | বই, অর্ডার বা রিসোর্স পাওয়া যায়নি |
| `409` | `DEVICE_LIMIT_REACHED` | স্মার্ট ২-ডিভাইস সীমা পূর্ণ (সোয়াপ চ্যালেঞ্জ আবশ্যক) |
| `409` | `COUPON_USAGE_EXCEEDED` | কুপন লিমিট শেষ বা ব্যবহারকারীর জন্য প্রযোজ্য নয় |
| `422` | `VALIDATION_ERROR` | Pydantic ফিল্ড ভ্যালিডেশন ব্যর্থ |
| `429` | `RATE_LIMIT_EXCEEDED` | ওটিপি বা এপিআই রেট লিমিট অতিক্রম |
| `500` | `INTERNAL_SERVER_ERROR` | সার্ভার বা ব্যাকএন্ডে অপ্রত্যাশিত ত্রুটি |
| `502` | `PAYMENT_GATEWAY_ERROR` | bKash সার্ভার বা গেটওয়ে ড্রপ/টাইমআউট |

---

> **পরবর্তী পদক্ষেপ নির্দেশিকা:** যেকোনো এআই এজেন্ট বা ডেভেলপার এখন সরাসরি **Phase 2 (Dual Storage Engine)** অথবা **Phase 3 (Customer Auth & 2-Device Lock)** এর Standalone Prompt টি ব্যবহার করে সম্পূর্ণ স্বাধীনভাবে কোডিং ও টেস্ট রান সম্পন্ন করতে পারবেন।
