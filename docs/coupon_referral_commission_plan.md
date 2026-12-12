> [!NOTE]
> **IMPLEMENTATION STATUS NOTE (2026 Reconstruction):** Originally authored as a design plan; the Referral Partner, Click Tracking, Coupon Scopes (`CouponApplicableProduct`), Commission Ledger, Cooling-Off Maturation CRON (`workers/high_priority.py`), and Payout Batch (`PartnerPayout`, `PartnerPayoutItem`) modules are now **implemented** in `apps/commerce/`. See [`PAYMENT_AND_COMMERCE.md`](./reconstruction/PAYMENT_AND_COMMERCE.md) & [`DATABASE_SCHEMA.md`](./reconstruction/DATABASE_SCHEMA.md).

# Coupon Management, Referral Tracking & Sales Commission System — Technical & Business Implementation Plan

> [!IMPORTANT]
> এই পরিকল্পনাটি আমাদের বিদ্যমান **PORASUNA.COM** আর্কিটেকচার (`apps/commerce`, `apps/ebooks`, `apps/users_auth`, `apps/core_platform`, `dashboard/orders/coupons`, `dashboard/finance`) বিশ্লেষণ করে তৈরি করা হয়েছে। কোনো বিদ্যমান ফিচার বা ডেটা নষ্ট না করে **Additive, Modular ও Idempotent** পদ্ধতিতে এটি ধাপে ধাপে বাস্তবায়ন করা হবে।

---

## ১. বর্তমান সিস্টেম বিশ্লেষণ ও প্রস্তাবিত আর্কিটেকচার (Recommended System Architecture)

### ১.১ বর্তমান সিস্টেমের অবস্থা
আমাদের বিদ্যমান `apps/commerce/models.py`-এ কুপন ও অর্ডারের জন্য নিচের টেবিলগুলো রয়েছে:
- `Coupon`: `code`, `discount_type` (`PERCENTAGE` / `FIXED_AMOUNT`), `discount_value`, `max_discount_cap`, `min_order_amount`, `valid_from`, `valid_until`, `usage_limit_total`, `usage_limit_per_user`, `is_active`।
- `CouponReservation`: চেকআউটের সময় ১৫ মিনিটের জন্য কুপন স্লট রিজার্ভ করে (`POST /coupons/apply`)।
- `CouponUsage`: অর্ডার সম্পন্ন হলে কুপন, ইউজার ও অর্ডারের `OneToOneField` রেকর্ড রাখে (`discount_applied_amount`)।
- `Order` & `OrderItem`: `subtotal_amount`, `discount_amount`, `payable_amount`, `utm_source`, `utm_campaign`, `combo`।
- `Payment` & `Refund`: bKash, Nagad, Manual এবং `promo_free` গেটওয়ে এবং অ্যাডমিন অনুমোদিত রিফান্ড সিস্টেম।

**বর্তমান সীমাবদ্ধতা:**
1. কুপনের সাথে কোনো **Owner / Referral Partner** সংযুক্ত নেই।
2. নির্দিষ্ট প্রোডাক্ট বা ক্যাটাগরিতে কুপন সীমাবদ্ধ করা যায় না (Applicable Products নেই)।
3. **Referral Link** (`/ref/teacher01`) ট্র্যাকিং ও ভিজিটর-টু-অর্ডার অ্যাট্রিবিউশন নেই।
4. বিক্রয়ের বিপরীতে **Commission Calculation, Ledger, Approval ও Payout** সিস্টেম নেই।

### ১.২ প্রস্তাবিত মডুলার আর্কিটেকচার
নতুন সিস্টেমটি `apps/commerce` (অর্ডার ও কুপন) এবং `apps/affiliates` (অথবা `apps/commerce`-এর ভেতর আলাদা `partners` সাব-মডিউল)—এই দুইয়ের মধ্যে পরিষ্কার Event/Service-ভিত্তিক বাউন্ডারিতে কাজ করবে:

```mermaid
flowchart LR
    U["Visitor / Student"] -->|"1. Visits /ref/teacher01"| R["Referral Tracker Middleware/API"]
    R -->|"Sets Attribution Cookie + DB Click Log"| U
    U -->|"2. Applies Coupon (TEACHER10) or Checks Out"| C["Coupon & Checkout Service"]
    C -->|"Validates Rules + Self-Referral Guard"| P["Payment Gateway (bKash/Nagad/Manual)"]
    P -->|"3. Order COMPLETED (Idempotent Trigger)"| CE["Commission Engine"]
    CE -->|"Creates 1 Ledger Entry per Order (Unique)"| CL["CommissionLedger (PENDING)"]
    CL -->|"Admin Approve / Auto-Mature"| PAY["Payable & Payout System"]
    P -->|"If Order REFUNDED / CANCELLED"| REV["Auto Clawback (REVERSED)"]
```

---

## ২. সম্পূর্ণ ফিচার ব্রেকডাউন (Complete Feature Breakdown)

### ২.১ Referral Partner Management (পার্টনার প্রোফাইল)
- **Registered ও External উভয় ধরনের পার্টনার সাপোর্ট:**
  - `user` (Optional `ForeignKey` to `User`): প্ল্যাটফর্মে নিবন্ধিত Admin, Student, Teacher, Author হলে তাঁর ইউজার অ্যাকাউন্ট লিংক করা যাবে।
  - External Promoter (যাঁরা প্ল্যাটফর্মে রেজিস্টার্ড নন, যেমন কোনো কোচিং সেন্টার, ইউটিউবার বা এজেন্সি): তাঁদের জন্য শুধু নাম, ফোন, ইমেইল, পেমেন্ট মেথড (bKash/Nagad/Bank) দিয়েই **External Partner Profile** তৈরি করা যাবে।
- **Partner Types:** `ADMIN`, `STUDENT`, `TEACHER`, `AUTHOR`, `YOUTUBER`, `INSTITUTION`, `AFFILIATE`, `OTHER`।
- **ডিফল্ট কমিশন ও অ্যাট্রিবিউশন সেটিংস:** প্রতিটি পার্টনারের জন্য ডিফল্ট কমিশন টাইপ/রেট, রেফারেল কোড (`/ref/<code>`), এবং কুপন-ছাড়া অর্ডারে কমিশন পাবেন কি না তা কনফিগার করা যাবে।

### ২.২ উন্নত কুপন তৈরি ও ম্যানেজমেন্ট ফর্ম (Enhanced Coupon Form)
বিদ্যমান কুপন ফর্মে কোনো ব্রেকিং চেঞ্জ না করে নিচের ফিল্ডগুলো যুক্ত হবে:
1. **Coupon Code** (যেমন: `TEACHER10`)
2. **Coupon Owner / Referral Partner** (সার্চেবল ড্রপডাউন: Registered User অথবা Partner Profile, অথবা নতুন External Partner তৈরির কুইক অপশন)
3. **Partner Type** (অটো-ফিলড বা ম্যানুয়াল সিলেক্ট)
4. **Discount Type & Value** (`PERCENTAGE` / `FIXED_AMOUNT`)
5. **Commission Type & Rate** (`PERCENTAGE` / `FIXED_AMOUNT` — ডিসকাউন্ট থেকে সম্পূর্ণ স্বাধীন)
6. **Commission Calculation Basis** (`PRODUCT_PRICE` / `DISCOUNTED_PRICE` / `NET_REVENUE`)
7. **Applicable Scope** (`ALL` / নির্দিষ্ট `EBooks` / নির্দিষ্ট `Combos` / নির্দিষ্ট `Categories`)
8. **Coupon Usage Limit** (সর্বমোট ব্যবহারের সীমা) & **Per User Usage Limit**
9. **Start Date & Expiry Date**
10. **Minimum Purchase Amount** & **Maximum Discount Amount**
11. **Commission Eligibility Status** (`ELIGIBLE` / `PAUSED` / `DISABLED`)
12. **Self-Referral Block** (বাই ডিফল্ট অন: কুপন মালিক নিজের অর্ডারে কমিশন পাবেন না)
13. **Coupon Status** (`Active` / `Inactive`)

### ২.৩ Referral Tracking ও Attribution
- প্রতিটি পার্টনারের ইউনিক লিংক: `porasuna.com/ref/teacher01` (অথবা `?ref=teacher01`)।
- ভিজিটর ক্লিক করলে:
  - `ReferralClick` লগে IP hash, User-Agent, Landing Page, Partner রেকর্ড হবে।
  - ব্রাউজারে একটি `porasuna_ref` কুকি/লোকাল-স্টোরেজ টোকেন সেভ হবে (কনফিগারযোগ্য Attribution Window: যেমন **৩০ দিন**)।
  - ভিজিটর নতুন অ্যাকাউন্ট খুললে `UserReferralAttribution` টেবিলে সাইন-আপ অ্যাট্রিবিউশন সেভ হবে।

### ২.৪ Sales Commission Management & Payouts
- অর্ডার `COMPLETED` হলে স্বয়ংক্রিয়ভাবে `CommissionRecord` তৈরি হবে (`PENDING` স্ট্যাটাসে)।
- স্ট্যাটাস ফ্লো: `PENDING` → `APPROVED` → `PAYABLE` → `PAID` (অথবা রিফান্ড/বাতিল হলে `REVERSED` / অ্যাডমিন বাতিল করলে `REJECTED`)।
- অ্যাডমিন কুলিং-অফ পিরিয়ড (যেমন ৭ দিন) শেষে বা ম্যানুয়ালি Approve করে Payout ব্যাচ তৈরি করতে পারবেন (bKash / Nagad / Bank Transfer রেফারেন্সসহ)।

---

## ৩. ডাটাবেজ স্কিমা ও টেবিল রিলেশনশিপ (Database Schema & Relationships)

```mermaid
erDiagram
    User ||--o| ReferralPartner : "optional owner"
    ReferralPartner ||--o{ Coupon : "owns many"
    ReferralPartner ||--o{ ReferralClick : "tracks"
    ReferralPartner ||--o{ UserReferralAttribution : "refers"
    ReferralPartner ||--o{ CommissionRecord : "earns"
    ReferralPartner ||--o{ PartnerPayout : "receives"
    Coupon ||--o{ CouponApplicableEBook : "optional scope"
    Order ||--o| CouponUsage : "uses"
    Order ||--o| CommissionRecord : "generates at most 1"
    PartnerPayout ||--o{ CommissionRecord : "settles"
```

### ৩.১ নতুন ও আপডেটেড টেবিলসমূহ

1. **`referral_partners` (নতুন টেবিল)**
   - `id` (UUID PK), `partner_code` (CharField, unique, e.g. `teacher01`)
   - `user` (OneToOne/ForeignKey to `User`, `null=True, blank=True`) — Registered ও External উভয়ই সাপোর্ট করবে
   - `display_name`, `partner_type` (`ADMIN`, `STUDENT`, `TEACHER`, `AUTHOR`, `YOUTUBER`, `INSTITUTION`, `AFFILIATE`, `OTHER`)
   - `phone`, `email`, `organization_name`
   - `default_commission_type` (`PERCENTAGE` / `FIXED_AMOUNT`), `default_commission_rate` (Decimal)
   - `commission_on_link_without_coupon` (Boolean, default=True) — কুপন ছাড়া শুধু রেফারেল লিংকে বিক্রি হলে কমিশন পাবে কি না
   - `payout_method` (`BKASH`, `NAGAD`, `BANK`), `payout_account_details` (JSONField)
   - `status` (`ACTIVE`, `SUSPENDED`, `INACTIVE`), `created_at`, `updated_at`

2. **`coupons` (বিদ্যমান টেবিলে Non-Breaking নতুন কলাম)**
   - `partner` (`ForeignKey(ReferralPartner, null=True, blank=True, on_delete=SET_NULL)`)
   - `commission_type` (`PERCENTAGE` / `FIXED_AMOUNT`, `null=True, blank=True`)
   - `commission_rate` (`DecimalField(14,2)`, default=`0.00`)
   - `commission_basis` (`PRODUCT_PRICE`, `DISCOUNTED_PRICE`, `NET_REVENUE`, default=`DISCOUNTED_PRICE`)
   - `commission_enabled` (`BooleanField`, default=`True`)
   - `allow_self_referral` (`BooleanField`, default=`False`)
   - `applicable_ebooks` (`ManyToManyField('ebooks.EBook', blank=True)`) — খালি থাকলে সব বইয়ে প্রযোজ্য
   - `applicable_combos` (`ManyToManyField('ebooks.EBookCombo', blank=True)`)

3. **`referral_clicks` (নতুন টেবিল — অ্যানালিটিক্স)**
   - `id`, `partner` (FK), `visitor_token` (CharField, indexed), `landing_path`, `referrer_url`, `ip_hash`, `user_agent`, `created_at`

4. **`user_referral_attributions` (নতুন টেবিল)**
   - `id`, `user` (OneToOne to `User`), `partner` (FK), `referral_click` (FK, null=True), `attributed_at`, `expires_at`

5. **`orders` (বিদ্যমান টেবিলে Non-Breaking কলাম)**
   - `referral_partner` (`ForeignKey(ReferralPartner, null=True, blank=True)`)
   - `attribution_source` (`COUPON`, `REFERRAL_LINK`, `USER_ATTRIBUTION`, `NONE`)

6. **`commission_records` (নতুন টেবিল — Financial Ledger)**
   - `id` (UUID PK)
   - `order` (`OneToOneField(Order, on_delete=RESTRICT)`) — **ডাটাবেজ লেভেলে গ্যারান্টি দেয় যে একটি অর্ডারে কখনোই ২টি কমিশন তৈরি হবে না**
   - `partner` (`ForeignKey(ReferralPartner, on_delete=RESTRICT)`)
   - `coupon` (`ForeignKey(Coupon, null=True, blank=True, on_delete=SET_NULL)`)
   - `attribution_source` (`COUPON` / `REFERRAL_LINK`)
   - `order_subtotal`, `discount_amount`, `net_payable_amount`, `gateway_fee_deducted`
   - `calculation_basis`, `commission_type`, `commission_rate`
   - `commission_amount` (`DecimalField(14,2)`)
   - `status` (`PENDING`, `APPROVED`, `PAYABLE`, `PAID`, `REVERSED`, `REJECTED`)
   - `payout` (`ForeignKey('PartnerPayout', null=True, blank=True)`)
   - `notes`, `approved_by`, `approved_at`, `reversed_at`, `created_at`

7. **`partner_payouts` (নতুন টেবিল)**
   - `id`, `payout_reference` (unique), `partner` (FK), `total_amount`, `payment_method`, `account_number`, `transaction_reference`, `status` (`PROCESSING`, `PAID`, `FAILED`), `paid_by`, `paid_at`, `created_at`

---

## ৪. API এন্ডপয়েন্ট স্ট্রাকচার (API Endpoint Structure)

| ক্যাটাগরি | মেথড ও পাথ | কাজ |
| :--- | :--- | :--- |
| **Public Tracking** | `POST /api/v1/referrals/track` | `/ref/{code}` ভিজিট লগ করা ও `visitor_token` রিটার্ন করা |
| **Checkout** | `POST /api/v1/coupons/apply` | বিদ্যমান এন্ডপয়েন্টে `applicable_ebooks`/`combos` ও Self-Referral ভ্যালিডেশন যুক্ত করা |
| **Partner Portal** | `GET /api/v1/partner/overview` | লগইন করা পার্টনারের নিজের ক্লিক, রেফারেল, বিক্রি ও কমিশন সামারি |
| **Partner Portal** | `GET /api/v1/partner/commissions` | পার্টনারের নিজস্ব কমিশন তালিকা (গ্রাহকের ব্যক্তিগত তথ্য/ফোন মাস্ক করা থাকবে) |
| **Partner Portal** | `GET /api/v1/partner/payouts` | পার্টনারের পেমেন্ট হিস্ট্রি |
| **Admin Partners** | `GET / POST / PATCH /api/v1/admin/partners` | পার্টনার তৈরি (Registered/External), রেট সেট ও স্ট্যাটাস ম্যানেজমেন্ট |
| **Admin Coupons** | `POST / PATCH /api/v1/admin/coupons` | বিদ্যমান কুপন CRUD-এ পার্টনার, কমিশন ও প্রোডাক্ট স্কোপ ফিল্ড সাপোর্ট |
| **Admin Commissions** | `GET /api/v1/admin/commissions` | ফিল্টার, সার্চ ও স্ট্যাটাসসহ কমিশন লেজার তালিকা |
| **Admin Commissions** | `POST /api/v1/admin/commissions/{id}/approve` | কমিশন Approve / Reject / Adjust |
| **Admin Payouts** | `POST /api/v1/admin/payouts/settle` | নির্বাচিত `APPROVED`/`PAYABLE` কমিশনগুলোর বিপরীতে পেমেন্ট রেকর্ড তৈরি ও `PAID` মার্ক |
| **Admin Reports** | `GET /api/v1/admin/reports/commissions/export` | Partner-wise, Coupon-wise, Product-wise, Date-wise CSV/Excel এক্সপোর্ট |

---

## ৫. কুপন ও কমিশন ক্যালকুলেশন লজিক (Calculation Logic)

### ৫.১ উদাহরণ: `TEACHER10`
ধরা যাক একটি বইয়ের মূল্য **৳১,০০০**, কুপন `TEACHER10`-এ **শিক্ষার্থী ছাড় = ১০%** এবং **শিক্ষকের কমিশন = ১০%**:
- **শিক্ষার্থীর ডিসকাউন্ট:** `৳১,০০০ × ১০% = ৳১০০` (ক্যাপিং থাকলে `min(৳১০০, max_discount_cap)`)।
- **শিক্ষার্থীর প্রদেয় মূল্য:** `৳১,০০০ - ৳১০০ = ৳৯০০`।

### ৫.২ কমিশন ক্যালকুলেশনের ৩টি ভিত্তি (Basis)
1. **`PRODUCT_PRICE` (মূল মূল্য ভিত্তিক):**
   - `৳১,০০০ × ১০% = ৳১০০` (মূল দামের ওপর)
2. **`DISCOUNTED_PRICE` (বিক্রয়মূল্য ভিত্তিক — Recommended Default):**
   - `(৳১,০০০ - ৳১০০) × ১০% = ৳৯০০ × ১০% = ৳৯০` (প্রকৃত বিক্রয়মূল্যের ওপর)
3. **`NET_REVENUE` (গেটওয়ে ফি বাদে নিট আয় ভিত্তিক):**
   - ধরা যাক bKash চার্জ ২% (`৳১৮`), তাহলে নিট আয় `৳৯০০ - ৳১৮ = ৳৮৮২` → `৳৮৮২ × ১০% = ৳৮৮.২০`।
4. **Fixed Amount কমিশন:** প্রতিটি সফল অর্ডারে নির্দিষ্ট টাকা (যেমন `৳৫০`), তবে কখনোই `payable_amount`-এর চেয়ে বেশি হবে না (`min(fixed_rate, payable_amount)`)।
5. **Zero-Payable (`promo_free`) অর্ডার:** ১০০% ছাড়ে অর্ডার মূল্য `৳০.০০` হলে কমিশন `৳০.০০` হবে (কোনো কমিশন তৈরি হবে না)।

---

## ৬. Referral Tracking, Attribution ও Conflict Resolution

### ৬.১ Attribution Priority Rule (কোন সোর্স অগ্রাধিকার পাবে?)
একটি অর্ডারে ক্রেতা যদি পার্টনার A-এর রেফারেল লিংকে ঢোকেন, কিন্তু চেকআউটে পার্টনার B-এর কুপন `PARTNERB10` ব্যবহার করেন:
- **নিয়ম (Coupon-First + Last-Touch Attribution):**
  1. **প্রথম অগ্রাধিকার — Coupon Owner:** চেকআউটে বৈধ কুপন ব্যবহার করলে **কুপনটির মালিক পার্টনার** কমিশন পাবেন (কারণ কুপনটিই সরাসরি কনভার্শন ঘটিয়েছে)।
  2. **দ্বিতীয় অগ্রাধিকার — Active Referral Link Cookie:** কুপন ব্যবহার না করলে, অ্যাক্টিভ `porasuna_ref` কুকি অনুযায়ী (Last-Touch, যেমন ৩০ দিনের মধ্যে) রেফারেল পার্টনার কমিশন পাবেন (যদি পার্টনারের `commission_on_link_without_coupon = True` থাকে)।
  3. **তৃতীয় অগ্রাধিকার — User Sign-up Attribution:** কুকি না থাকলে, ইউজার যে পার্টনারের লিংক থেকে নতুন অ্যাকাউন্ট খুলেছিলেন (`UserReferralAttribution`), সেই পার্টনার নির্ধারিত মেয়াদের মধ্যে কমিশন পাবেন।
- **এক অর্ডারে সর্বোচ্চ ১টি কুপন ও ১ জন কমিশন প্রাপক:** `CommissionRecord.order` যেহেতু `OneToOneField`, তাই একই অর্ডারের বিপরীতে ডাবল কমিশন হওয়া অসম্ভব।

---

## ৭. Admin ও Partner Dashboard স্ট্রাকচার

### ৭.১ Admin Dashboard (`/dashboard/orders/coupons` + নতুন `/dashboard/finance/commissions`)
- **Coupons পেজ আপগ্রেড:** কুপন টেবিলে Owner/Partner ব্যাজ, কমিশন রেট, জেনারেটেড সেলস ও মোট কমিশন কলাম।
- **Referral Partners ট্যাব:** Registered ও External পার্টনার তৈরি, পার্টনারভেদে রেফারেল লিংক কপি ও পারফরম্যান্স দেখা।
- **Commission Ledger & Payouts পেজ:**
  - KPI কার্ড: Total Referral Sales, Pending Commission, Approved/Payable Commission, Total Paid, Total Coupons (Active/Expired), Total Discount Given।
  - রিপোর্ট ট্যাব: Partner-wise, Coupon-wise, Product-wise, Date-wise ফিল্টার ও **CSV/Excel Export**।
  - এক-ক্লিক **Approve / Reject / Adjust / Record Payout** অ্যাকশন।

### ৭.২ Partner Dashboard (`/partner/dashboard` — Role-Based Isolated)
- শুধু নিজস্ব ডেটা অ্যাক্সেস (`request.user == partner.user`):
  - নিজের Coupon Code ও Referral Link (১-ক্লিক কপি বাটন)।
  - Referral Clicks, Registered Signups, Completed Orders, Total Sales।
  - Pending / Approved / Paid Commission কার্ড এবং Payout History।
  - **Privacy Rule:** পার্টনার অন্য কোনো পার্টনারের ডেটা দেখতে পাবেন না এবং ক্রেতা শিক্ষার্থীর মোবাইল নম্বর বা ইমেইল সম্পূর্ণ গোপন/মাস্ক করা থাকবে।

---

## ৮. Accounting ও বিদ্যমান মডিউলের সঙ্গে ইন্টিগ্রেশন

- **Order Lifecycle Integration:** `Order` যখন `COMPLETED` হয় (bKash/Nagad callback বা Admin Manual Approve-এর ভেতর একটি সিঙ্গেল কমন ফাংশন `CommissionService.record_for_order(order)` কল হবে), তখন `@transaction.atomic` ব্লকে `get_or_create(order=order)` ব্যবহার করে কমিশন এন্ট্রি তৈরি হবে।
- **Refund / Cancellation Integration:** `admin_approve_refund_endpoint` বা অর্ডার `REFUNDED`/`CANCELLED` হলে স্বয়ংক্রিয়ভাবে সংশ্লিষ্ট `CommissionRecord`:
  - `PENDING`/`APPROVED` থাকলে → **`REVERSED`** হয়ে যাবে।
  - ইতোমধ্যে `PAID` হয়ে গিয়ে থাকলে → পার্টনারের পরবর্তী ব্যালেন্স থেকে **Negative Adjustment (Clawback)** হিসেবে সমন্বয় হবে এবং `AuditLog`-এ রেকর্ড থাকবে।
- **Finance / Accounting:** `admin_finance_coupons_endpoint`-এর পাশাপাশি Net Revenue = `Gross Sales - Discounts - Refunds - Commissions` হিসেবে নিখুঁত হিসাব দেখা যাবে।

---

## ৯. Security, Fraud Prevention ও ঝুঁকি বিশ্লেষণ

| ঝুঁকি (Risk) | প্রতিরোধমূলক ব্যবস্থা (Mitigation) |
| :--- | :--- |
| **১. Self-Referral (নিজের কুপনে নিজে কমিশন)** | চেকআউটে `order.user_id == coupon.partner.user_id` বা একই ফোন/ইমেইল হলে কমিশন ব্লক (`commission_amount = 0`)। |
| **২. একই অর্ডারে একাধিকবার কমিশন তৈরি** | ডাটাবেজে `CommissionRecord.order` হবে `OneToOneField` (Unique constraint) + `transaction.atomic()`। |
| **৩. ভুয়া/বাতিল/পেন্ডিং অর্ডারে কমিশন** | কেবল পেমেন্ট সফল হয়ে `order.order_status == 'COMPLETED'` হলেই কমিশন তৈরি হবে; `PENDING`/`FAILED` অর্ডারে নয়। |
| **৪. Refund নিয়ে প্রতারণা (Commission Fraud)** | কুলিং-অফ পিরিয়ড (যেমন ৭ দিন `PENDING` থাকার পর `APPROVED`) + রিফান্ড হলে স্বয়ংক্রিয় `REVERSED` / Clawback। |
| **৫. কুপন শেয়ারিং ও সীমা অতিক্রম** | বিদ্যমান `CouponReservation` (১৫ মিনিট লক) + `usage_limit_total` ও `usage_limit_per_user` কঠোরভাবে কার্যকর থাকবে। |
| **৬. Attribution Conflict (লিংক বনাম কুপন)** | স্পষ্ট Priority Rule: Coupon Owner > Active Link Cookie > Signup Attribution। |
| **৭. ভিজিটর স্প্যাম ক্লিক** | `ReferralClick`-এ IP + User-Agent ডুপ্লিকেট উইন্ডো (যেমন প্রতি ৩০ মিনিটে ১টি ইউনিক ক্লিক) ও রেট-লিমিটিং। |
| **৮. External Partner পেমেন্ট নিরাপত্তা** | Payout রেকর্ড কেবল অ্যাডমিন অনুমোদনের পরই `PAID` হবে এবং `AuditLog`-এ `paid_by`, `transaction_reference` ও সময় সংরক্ষিত থাকবে। |
| **৯. ভবিষ্যতে Multi-Partner Split** | স্কিমার `CommissionRecord`-এ `parent_commission` বা `split_group_id` এক্সটেনশন সহজেই যুক্ত করা যাবে। |

---

## ১০. Pros & Cons Analysis (সুবিধা ও অসুবিধা)

| সুবিধা (Pros) | সম্ভাব্য চ্যালেঞ্জ ও সমাধান (Cons & Mitigation) |
| :--- | :--- |
| • শিক্ষক, ইউটিউবার ও কোচিং সেন্টারের মাধ্যমে **Zero-Upfront Marketing** (বিক্রি হলেই কেবল কমিশন)। | • **ক্যালকুলেশন জটিলতা:** বিভিন্ন প্রোডাক্ট/কম্বোতে ডিসকাউন্ট ও রিফান্ড হিসাব জটিল হতে পারে → `DISCOUNTED_PRICE` ডিফল্ট রেখে স্পষ্ট লেজার স্ন্যাপশট সংরক্ষণ করলে সমাধান হবে। |
| • কুপন ও রেফারেল লিংকের **Exact ROI ট্র্যাকিং** (কোন পার্টনার কত বিক্রি আনল)। | • **Payout ম্যানেজমেন্টের কাজ বাড়বে:** ম্যানুয়াল পেমেন্ট যাচাই সময়সাপেক্ষ → বাল্ক Payout ব্যাচ ও CSV এক্সপোর্ট দিয়ে সহজ করা হবে। |
| • ভবিষ্যতে পূর্ণাঙ্গ **Affiliate Marketplace** চালুর শক্ত ভিত্তি তৈরি হবে। | • **Self-referral / Coupon leak:** পাবলিক সাইটে কুপন লিক হলে অর্গানিক ক্রেতাও ব্যবহার করতে পারে → `usage_limit`, `expiry`, ও `commission_enabled` টগল দিয়ে নিয়ন্ত্রণ করা যাবে। |

---

## ১১. Development Roadmap (ধাপে ধাপে বাস্তবায়ন পরিকল্পনা)

- **Phase 1 — Database & Core Models (১ম ধাপ):**
  - `ReferralPartner`, `ReferralClick`, `UserReferralAttribution`, `CommissionRecord`, `PartnerPayout` মডেল ও মাইগ্রেশন তৈরি।
  - `Coupon` ও `Order` মডেলে nullable নতুন ফিল্ড যোগ (বিদ্যমান কোনো ডেটা ভাঙবে না)।
- **Phase 2 — Attribution, Coupon Rules & Commission Engine (২য় ধাপ):**
  - `/ref/[code]` রাউট ও `POST /referrals/track`।
  - `CouponService`-এ প্রোডাক্ট/কম্বো স্কোপ এবং `CommissionService.record_for_order` + রিফান্ড `reverse_for_order` হুক।
- **Phase 3 — Admin Dashboard & Reporting (৩য় ধাপ):**
  - কুপন তৈরি/এডিট ফর্মে পার্টনার, কমিশন ও প্রোডাক্ট স্কোপ ফিল্ড।
  - Partner Management পেজ ও Commission Ledger + Payout + CSV Export।
- **Phase 4 — Partner Portal (৪র্থ ধাপ):**
  - `/partner/dashboard` (RBAC-সুরক্ষিত, শুধু পার্টনারের নিজস্ব কুপন, লিংক, সেলস ও কমিশন)।
- **Phase 5 — Testing & Deployment (৫ম ধাপ):**
  - ইউনিট ও ইন্টিগ্রেশন টেস্ট: Self-referral, Duplicate prevention, Percentage/Fixed & all 3 Calculation Basis, Refund clawback, RBAC isolation।

---

## ১২. পরবর্তী পদক্ষেপ
আপনি যদি এই আর্কিটেকচার ও রোডম্যাপে সম্মত থাকেন, তাহলে অনুমোদন দিন এবং **কোন কোন নিয়ম চূড়ান্ত করতে চান** তা জানান (যেমন: ডিফল্ট `Commission Basis` কি `DISCOUNTED_PRICE` থাকবে, এবং `Attribution Window` কি ৩০ দিন থাকবে?)—এরপর আমি **Phase 1** দিয়ে কোডিং শুরু করব।
