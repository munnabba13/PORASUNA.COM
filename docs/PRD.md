> [!WARNING]
> **AUTHORITATIVE RECONCILIATION NOTICE (2026 Reconstruction):**  
> Authoritative product identity is **PORASUNA — Digital & Smart Meter and Book-Selling E-commerce Platform** ([`PRODUCT_SCOPE.md`](./reconstruction/PRODUCT_SCOPE.md)).  
> 1. **Digital & Smart Meter:** Not yet implemented (`Not Found`) in the active codebase; see [`DIGITAL_SMART_METER.md`](./reconstruction/DIGITAL_SMART_METER.md).  
> 2. **Schema & Feature Drift:** This v1.0.0 e-book PRD predates Combos, Personal/Merchant Nagad & QR Poster Management, Affiliate/Referral Commissions, Double-Entry Accounting Ledger, CSV Settlement Reconciliation, Fraud Monitoring, and Multi-Currency FX readiness (**50 models / 353 API endpoints**). See [`FEATURE_CATALOG.md`](./reconstruction/FEATURE_CATALOG.md) & [`PAYMENT_AND_COMMERCE.md`](./reconstruction/PAYMENT_AND_COMMERCE.md).  
> 3. **LMS/Exams Exclusion:** LMS, course, live-class, and exam scopes remain explicitly out of scope.

# 📘 PORASUNA — Product Requirements Document (PRD)

| Document Field | Value |
| :--- | :--- |
| **Product Name** | **PORASUNA** |
| **Document** | `PRD.md` |
| **Version** | **1.0.0** |
| **Status** | Draft for review |
| **Product Category** | E-commerce, Digital E-book Marketplace |
| **Primary Market** | Bangladesh and Bengali-speaking global customers |
| **Primary Language** | Bengali (`bn-BD`) |
| **Secondary Language** | English |
| **Platforms** | Responsive web, installable PWA-ready |
| **Product Scope** | **Digital e-book sales and secure reading only** |

---

## 1. Executive Summary

**PORASUNA** is a digital e-book e-commerce platform. Visitors can discover and preview published e-books, customers can purchase them online, and after verified payment they can access purchased titles through their personal library and a secure in-platform reader.

The platform is intentionally limited to digital e-book commerce. It is **not** an LMS, course platform, examination system, live-class platform, or physical-book store.

A core requirement is that administrators must be able to upload e-book files through both of the following storage channels:
1. **Google Drive storage upload:** An administrator uploads a file through the platform, and the backend stores it in a configured private Google Drive location.
2. **Server storage upload:** An administrator uploads a file to private storage attached to the application server or its mounted persistent volume.

These are two supported, first-class upload methods. The administrator selects the storage provider for each e-book. The platform records the storage provider and private file reference, and serves content only after authorization. Public Google Drive sharing links and public server file URLs must not be exposed as the normal delivery mechanism.

The platform must retain the following critical security and reading capabilities from the source PRD:
- **Smart maximum two active devices** per customer account.
- **Third-device login challenge** and controlled device replacement.
- **Admin device reset** and audit trail.
- **Secure authentication**, OTP abuse protection, and session controls.
- **Per-book Downloadable ON/OFF permission.**
- **Clean DRM reader** when downloads are disabled.
- **Reading progress persistence** and resume from the last reading position ("Continue Reading" / "Fresh Reading").

---

## 2. Product Vision and Goals

### 2.1 Vision
Build a reliable, Bengali-first e-book marketplace where buying and reading a digital book is simple, while customer accounts, payment records, and original e-book files remain protected.

### 2.2 Business Goals
1. Sell standalone digital e-books online.
2. Provide a clear catalog, category navigation, search, product details, cart, checkout, and order history.
3. Automate payment verification and book access activation.
4. Give administrators reliable Google Drive and server-storage upload options.
5. Protect non-downloadable books through a secure reader and backend authorization.
6. Enforce a maximum of two active customer devices.
7. Give administrators practical control over books, customers, orders, payments, storage, and security events.

### 2.3 Success Measures
- Customers can complete a purchase and see the purchased book in My Library after verified payment.
- No book is granted on the basis of an unverified client-side payment callback.
- Every published e-book has a valid private storage reference and a configured access policy.
- Both Google Drive and server-storage upload flows pass upload, retrieval, replacement, and failure tests.
- A third active device cannot silently become an authorized device.
- A non-downloadable book cannot be retrieved through an unauthenticated public file URL.
- Reading progress is saved and restored reliably across authorized devices.

---

## 3. Scope

### 3.1 In Scope
- Public storefront and e-book catalog.
- E-book categories, authors, metadata, covers, previews, and pricing.
- Customer registration, login, OTP, password reset, and account settings.
- Smart two-device lock.
- Cart, checkout, coupons, orders, payments, invoices, and refunds.
- Customer My Library and secure reader.
- Reading progress and continue-reading functionality.
- Admin dashboard and role-based permissions.
- E-book upload using Google Drive storage.
- E-book upload using private server storage.
- Optional Cloudflare R2 adapter as a future/optional storage provider, not a replacement for the two required upload methods.
- Security audit logs, backups, monitoring, and deployment.

### 3.2 Explicitly Out of Scope
- LMS, course, cohort, batch, and lesson management.
- Teacher/instructor portals, instructor commissions, and royalty payouts.
- Live classes, webinars, video lecture player, and attendance.
- Exams, quizzes, model tests, question banks, OMR, rankings, and scorecards.
- Homework, assignment submission, and student Google Drive submissions.
- Parent/guardian portal and student progress reporting.
- Learning Passport, certificates, study planner, and AI tutor.
- Physical books, inventory, shipping, courier integrations, and cash on delivery.
- Course installments and course access extensions.
- Exam-specific high-concurrency Redis architecture.
- Legacy 43-table migration as a blanket requirement. Only data that is demonstrably needed for the e-book store should be migrated after a separate mapping and approval.

---

## 4. User Roles and Access Control

The initial product uses three role groups:

| Role | Capabilities |
| :--- | :--- |
| **Visitor** | Browse public catalog, search, view book details and permitted previews. |
| **Customer** | Manage own account, purchase e-books, view own orders, read owned books, manage permitted devices. |
| **Admin** | Manage catalog, storage uploads, customers, orders, payments, coupons, refunds, settings, and security. |

### Recommended Admin Permission Groups:
- `MANAGE_EBOOKS`
- `UPLOAD_EBOOK_FILES`
- `MANAGE_CATEGORIES`
- `MANAGE_CUSTOMERS`
- `MANAGE_ORDERS`
- `VERIFY_MANUAL_PAYMENTS`
- `MANAGE_REFUNDS`
- `MANAGE_COUPONS`
- `MANAGE_DEVICES`
- `VIEW_AUDIT_LOGS`
- `MANAGE_PLATFORM_SETTINGS`

A support role may be introduced later with read-only customer/order access and device-reset permission only. It must not receive payment-editing or e-book deletion rights by default.

---

## 5. Functional Requirements

### 5.1 Module 1: Public Storefront and E-book Catalog (P0)
- Responsive homepage for desktop, tablet, and mobile.
- Featured, latest, popular, and discounted e-books.
- Category and subcategory navigation.
- Search by title, author, category, and relevant keywords.
- Filters for category, price range, author, and publication status where appropriate.
- E-book detail page with cover, title, author, description, language, page count (if known), file format, price, discount, preview, and availability.
- Related e-books.
- SEO-friendly slugs, metadata, canonical URLs, sitemap, and structured data where appropriate.
- Public pages must never expose private original file locations.

### 5.2 Module 2: Customer Authentication and Account (P0)
- Registration and login using email or mobile number.
- Email and/or SMS OTP verification according to configured providers.
- Password hashing using Argon2id.
- Password reset with time-limited verification.
- Secure web sessions using HttpOnly, Secure, and appropriate SameSite cookies.
- CSRF protection for cookie-authenticated state-changing requests.
- Session revocation on logout, password reset, account suspension, or security action.
- Normalize phone numbers to E.164 format.
- Never reveal whether an email or phone number exists in public authentication error messages.
- Rate-limit login, OTP issue, and OTP verification endpoints.
- Apply progressive delay and abuse controls without allowing an attacker to permanently lock a victim's whole account.

### 5.3 Module 3: Smart Two-Device Lock (P0, Mandatory)
- Maximum two active registered devices per customer account.
- Track a device record with a stable client-generated identifier, device label, platform/browser details, first registration time, last active time, and security metadata.
- Device fingerprinting may be used as a risk signal, but must not be treated as an unforgeable hardware identity.
- On a third-device login attempt, do not silently authorize the new device. Return a controlled device-limit response and show currently registered devices.
- Provide a short-lived, signed pending-login challenge for the device replacement flow.
- Customer can replace one registered device through an authenticated, rate-limited flow (default: max 2 replacements per calendar month, admin-configurable).
- Admin can reset all device slots for a customer.
- Device registration and replacement must use a database transaction and an atomic Redis lock or equivalent concurrency control.
- Notify customer when a new device is registered, replaced, or reset.
- Record device registration, failed third-device attempts, replacement, and admin reset in audit logs.
- Device reset must revoke relevant sessions and reader access tokens.

### 5.4 Module 4: E-book Management (P0)
Admin can:
- Create, edit, publish, unpublish, archive, and soft-delete e-book listings.
- Add title, slug, subtitle, description, author, category, language, ISBN/identifier if applicable, page count, tags, price, discount price, cover image, and publication status.
- Set a preview file or preview page range.
- Set the `is_downloadable` permission per e-book.
- Select the file storage provider: **Google Drive** or **Server Storage**.
- Upload a new file, replace an existing file, and view upload status.
- Inspect file provider, original filename, MIME type, size, checksum, upload timestamp, and storage object identifier.
- Prevent publishing if the required e-book file is missing, invalid, or not retrievable.
- Keep a version history or replacement audit record for rollback/audit.

### 5.5 Module 5: Dual E-book Upload and Storage System (P0, Mandatory)
The upload interface presents two clearly identified options:
1. **Google Drive Storage**
2. **Server Storage**

The administrator chooses either option for each e-book. The selected provider is stored as part of the e-book file record.

#### 5.5.1 Google Drive Storage Upload
1. Admin selects Google Drive Storage.
2. Admin chooses a destination folder or uses the default private e-book folder.
3. Admin selects a PDF file and uploads it through the PORASUNA admin interface.
4. Backend validates the upload and transfers the file to Google Drive using the configured Google integration.
5. Backend stores Drive file ID, destination folder ID, original filename, MIME type, file size, checksum, upload status, and provider metadata in the database.
6. The file remains private. It must not be made public.
7. Content delivery is authorized per request (checks session, device limit, payment entitlement).
8. Admin can replace the file and inspect upload results.

**Security & Quota Controls:**
- Server-side Google Drive API integration with least-privilege service account or OAuth refresh token.
- No client-side exposure of Drive credentials or file URLs.
- Fail closed if Drive file is missing; no public fallback.

#### 5.5.2 Server Storage Upload
1. Admin selects Server Storage.
2. Admin selects a PDF file through the admin upload interface.
3. Backend streams the upload to a configured private storage directory or persistent mounted volume.
4. Backend validates file and calculates SHA-256 checksum.
5. Backend stores relative storage key/path and metadata in the database.
6. File is kept outside public static web roots.
7. Customer access passes through authorization and entitlement checks.
8. Admin can replace file, inspect metadata, and check disk availability.

**Server Storage Requirements:**
- Mounted persistent volume separate from application code and public static assets.
- UUID-based filenames to prevent path traversal.
- File-size limits, MIME validation, atomic write/rename.
- Disk capacity monitoring and alerting.

#### 5.5.3 Shared Storage Abstraction
A single application-level storage interface:
- `upload(file, destination)`
- `validate(file)`
- `get_metadata(file_ref)`
- `open_authorized_stream(file_ref, user, device)`
- `replace(file_ref, new_file)`
- `delete_or_archive(file_ref)`
- `health_check()`

### 5.6 Module 6: Secure E-book Reader and Downloadable Switch (P0)

#### When `is_downloadable = false`:
- Book opens only in the PORASUNA in-platform secure reader.
- Raw file URL is never exposed.
- Short-lived, customer/session-bound authorization tokens for content streaming.
- Page navigation, zoom, fullscreen, table of contents (TOC), internal links.
- Disable text selection and intercept copy/print/save shortcuts.
- No floating customer watermarks (clean DRM reader per source PRD).
- On print attempts, clear or hide the rendered reading canvas.
- Re-check entitlement and session validity on reader requests.

#### When `is_downloadable = true`:
- Show an authorized download action.
- Require authentication and valid book entitlement.
- Log download events with rate limits.
- Proxied or short-lived signed download path.

### 5.7 Module 7: Reading Progress and Fresh/Continue Reading (P0)
- Save last read page/position for each customer and e-book.
- Save progress periodically and on navigation/close events.
- Show "Continue Reading" in My Library.
- Resume from last saved position or allow "Restart from Beginning".
- Progress is synchronized across the customer's two authorized devices.

### 5.8 Module 8: Cart, Checkout, Orders, and Coupons (P0)
- Add/remove e-books from cart.
- Prevent duplicate cart line items from duplicate billing.
- Checkout with customer identity and order summary.
- Store immutable price snapshots on order items.
- Percentage and fixed-amount coupons with usage limits and expiry.
- Reserve coupon during checkout, redeem on verified payment.
- Idempotent order UUIDs and payment initiation.
- Digital products require zero shipping address or courier fields.

### 5.9 Module 9: Payment Gateway (P0)
- Initial Bangladesh payment support: bKash gateway integration (Checkout API / Tokenized).
- Aggregators: SSLCommerz, Nagad support.
- Optional manual transaction verification (TrxID) for admin review.
- Strict server-to-server verification before marking orders paid.
- Prevent duplicate payment with idempotency keys.
- Never trust client-side redirects or callbacks.
- Immediate entitlement grant upon confirmed payment.
- Invoice/receipt generation upon payment.

### 5.10 Module 10: My Library and Customer Dashboard (P0)
- My Library lists purchased e-books.
- Book cover, title, author, purchase date, reading progress.
- "Continue Reading" button.
- "Open in Secure Reader" button.
- "Download" button (only when `is_downloadable = true`).
- Order history and invoices.
- Profile settings, registered device management, and device swap.

### 5.11 Module 11: Admin Dashboard (P0)
- Overview: total customers, published e-books, orders, sales metrics, storage health, security events.
- E-book CRUD and publishing workflow.
- Category and author management.
- Google Drive vs. Server Storage upload selection.
- File replacement and metadata inspection.
- Downloadable ON/OFF toggle.
- Customer and device management with 1-click device reset.
- Order and payment inspection, manual payment review, and refund processing.
- Coupon creation and analytics.
- Audit log search.

### 5.12 Module 12: Notifications and Invoices (P1)
- Email order confirmation & receipts.
- SMS confirmation where provider is configured.
- New-device, device-reset, and OTP notifications.
- Admin alerts for storage errors and disk capacity.

### 5.13 Module 13: Refunds and Access Revocation (P1)
- Admin-controlled refund review and processing.
- Record refund reason, amount, gateway reference, approving admin.
- Immediate entitlement and reader token revocation upon completed refund.
- Immutable transaction logs (no deletion of financial records).

### 5.14 Module 14: Content and Storefront CMS (P1)
- Admin-editable homepage banners and promotional blocks.
- Navigation menus and footer links.
- FAQ and policy pages.
- Announcement bar.
- Bengali and English UI localization strings.

### 5.15 Module 15: Marketing Attribution System & Ad Performance Analytics (P0, Mandatory)
The platform must attribute digital e-book sales directly to the marketing campaigns, ad sets, and creatives that generated them, ensuring complete visibility into marketing return on investment.

#### Admin Marketing Dashboard Metrics:
- **Total Ad Spend:** Synced or manually input ad spend across platforms.
- **Total Revenue:** Gross and net revenue generated from attributed sales.
- **Total Purchases:** Attributed e-book conversion count.
- **Cost Per Purchase (CPP / CPA):** `Total Ad Spend / Total Purchases`.
- **Conversion Rate (CR):** `(Total Purchases / Total Ad Clicks or Sessions) * 100`.
- **Return On Ad Spend (ROAS):** `Total Revenue / Total Ad Spend`.
- **Granular Attribution Reporting:**
  - **Campaign Performance:** Breakdown by campaign name and UTM campaign.
  - **Ad Set Performance:** Breakdown by targeting groups, ad sets, and UTM ad set.
  - **Creative Performance:** Breakdown by specific creative, image, copy, and UTM content.
  - **Platform Comparison:** Direct comparative analysis of **Facebook Ads vs. Google Ads Revenue & ROAS**.
- **Attribution Window:** 30-day first-touch & last-touch attribution models via persistent cookies and query params (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `fbclid`, `gclid`).

### 5.16 Module 16: Website & Mobile App Multi-Platform Tracking Architecture (P0, Mandatory)
Since a single, shared backend powers the Web Platform, Android App, and iOS App, the tracking architecture must be unified, cross-platform, and resilient against ad-blockers and browser privacy restrictions.

#### Multi-Platform Tracking Matrix:
| Tracking Channel / Tool | Website | Android App | iOS App | Execution Layer |
| :--- | :---: | :---: | :---: | :--- |
| **Google Analytics 4 (GA4)** | Yes | Yes | Yes | Client Web / Firebase SDK |
| **Google Ads Conversion Tracking** | Yes | Yes | Yes | Web Tag / Google Ads SDK |
| **Meta Pixel** | Yes | Supported SDK | Supported SDK | Client Web / Meta App SDK |
| **Meta Conversions API (CAPI)** | **Shared Backend** | **Shared Backend** | **Shared Backend** | Server-to-Server via Celery/ARQ |
| **Server Purchase Tracking** | Yes | Yes | Yes | Server-verified event dispatch |
| **Attribution Engine** | Yes | Yes | Yes | Unified Backend UTM & Click-ID Resolver |

#### Event Deduplication & Privacy Frameworks:
- **100% Server & Client Event Deduplication:**
  - Every conversion event transmits a shared, deterministic `event_id = str(order.uuid)` both in the browser/app event (Meta Pixel / SDK) and in the backend dispatch (Meta CAPI / GA4 Measurement Protocol).
  - Meta Graph API deduplicates client and server events seamlessly, preventing inflated conversion counts.
- **iOS App Tracking Transparency (ATT):**
  - iOS app must prompt for ATT permission before initializing device advertising identifiers (IDFA).
  - If user denies ATT, backend gracefully switches to SKAdNetwork / modeled server-side attribution without breaking core e-book commerce.

---

## 6. Security Requirements

### 6.1 Authentication & API Security
- OWASP Top 10-aligned controls.
- Argon2id password hashing.
- Secure, HttpOnly, SameSite cookies.
- CSRF protection on state-changing requests.
- Rate limiting on authentication, OTP, payments, and file endpoints.
- Admin TOTP MFA.

### 6.2 Book Entitlement Verification
Every reader or download request must verify:
1. Customer is authenticated and active.
2. Current device is registered and within the 2-device limit.
3. Order/payment state is `PAID` with valid entitlement.
4. E-book is published and active.
5. Entitlement is not revoked or refunded.
6. Action matches `is_downloadable` setting.

### 6.3 File Security
- Primary format: PDF (with future EPUB support).
- Validate file signatures, MIME types, and file extensions.
- Configurable maximum upload size (e.g., 100MB).
- Originals stored in private locations; served only via authorized byte streams.
- SHA-256 checksum verification on all uploads.

### 6.4 Audit Logging
Record at minimum:
- Login success/failure.
- OTP issuance and verification.
- Device registration, replacement, and admin reset.
- E-book creation, file uploads, replacements, and storage provider.
- Payment status transitions and manual verifications.
- Refund approvals and entitlement revocations.
- Admin permissions and setting modifications.

### 6.5 Security & Privacy Policy for Tracking & Attribution
To protect customer privacy and comply with global standards:
- **User Consent Verification:**
  - Tracking pixels and analytical cookies must only fire after explicit customer consent via a GDPR/ePrivacy-compliant banner.
- **Zero-Credential & Zero-Sensitive Leakage:**
  - **Passwords, OTP codes, card numbers, and payment credentials must NEVER be logged, intercepted, or transmitted** to any tracking platform (Meta, Google, etc.).
- **Strict PII Hashing (SHA-256):**
  - Customer personal details must never be sent in plaintext.
  - Emails must be lowercased, whitespace-stripped, and SHA-256 hashed.
  - Phone numbers must be normalized to E.164 (prefixed with `+880`), whitespace-stripped, and SHA-256 hashed before dispatch to Meta CAPI.
- **Server-Verified Purchase Events Only:**
  - A `Purchase` event is dispatched to Meta CAPI and Google Ads ONLY when the payment status reaches `PAID` via server-to-server webhook verification. Client-side browser triggers alone are never trusted to record financial purchases.
- **Duplicate Conversion Prevention:**
  - Database uniqueness constraint on `(order_id, event_name)` ensures no order is attributed or counted more than once.
- **Admin Dynamic Configuration:**
  - Tracking toggles, Meta Pixel ID, Meta CAPI Access Token, Test Event Code, GA4 Measurement ID, and Google Ads Conversion Tags must be dynamically configurable from the Admin Dashboard via Remote Config / Platform Settings without requiring code redeployments.

---

## 7. Data Model and Schema Scope

A focused e-commerce database with 22 core tables (replacing legacy 43-table bloat):

| Table Name | Purpose |
| :--- | :--- |
| `users` | Customer and admin accounts (email, phone, Argon2id hash) |
| `roles` | Role definitions (`SUPER_ADMIN`, `CUSTOMER`, `SUPPORT_AGENT`) |
| `user_roles` | User-to-role mappings |
| `user_devices` | Smart 2-device registration records |
| `user_sessions` | Active sessions and token revocation tracking |
| `otp_verifications` | OTP challenge metadata and state |
| `ebook_categories` | Hierarchical e-book categories |
| `ebook_authors` | Book authors and biographies |
| `ebooks` | Core e-book catalog metadata, pricing, status, `is_downloadable` |
| `ebook_files` | Dual storage metadata (provider, file_id/key, size, checksum) |
| `storage_connections`| Provider configuration references (non-secret metadata) |
| `orders` | Customer order headers (order_number, total, status) |
| `order_items` | Immutable purchase snapshots (ebook_id, price) |
| `payments` | Gateway payments (bKash, SSLCommerz, status, trx_id) |
| `coupons` | Discount coupon definitions and rules |
| `coupon_usages` | Redeemed coupon records |
| `coupon_reservations`| Temporary checkout coupon locks |
| `book_entitlements` | Active customer reading access rights |
| `reading_progress` | Last read page/position, progress timestamp |
| `ebook_reviews` | Optional customer ratings and reviews |
| `refunds` | Refund records and authorization audit |
| `invoices` | Generated invoice references |
| `marketing_campaigns` | Ad campaigns, ad sets, creatives, ad spend, and ROAS metrics |
| `marketing_events` | Multi-platform conversion events, event_id deduplication, CAPI sync status |
| `audit_logs` | Immutable security and admin activity logs |
| `platform_settings` | Non-secret system settings, tracking toggles, and feature flags |

---

## 8. Technology Architecture

| Layer | Technology |
| :--- | :--- |
| **Web Frontend & PWA** | Next.js 15 (React 19 App Router), TypeScript |
| **Mobile Apps (Android & iOS)** | React Native + Expo (TypeScript) |
| **UI Design System** | Tailwind CSS v4, shadcn/ui, Lucide Icons |
| **Backend API** | Python 3.12+, Django 5.x, Django Ninja / ASGI |
| **Database** | PostgreSQL 16 Alpine |
| **Cache & Concurrency** | Redis 7 Alpine (Device atomic locks & rate limiting) |
| **Background Tasks** | ARQ / Redis workers (Async upload verification, email/SMS) |
| **Dual Storage** | **Google Drive API** (Server-side) + **Private Persistent Server Volume** |
| **Reverse Proxy** | Caddy 2.8 (HTTP/3, Automatic TLS) |
| **Containerization** | Docker & Docker Compose (Coolify-ready) |

---

## 9. Product Rollout Plan

### Phase 1: Clean Foundation & Schema Transition
- Remove legacy LMS, exam, teacher, parent, and physical shipping modules.
- Establish clean 22-table e-book schema.
- Implement User Auth, OTP, and Smart 2-Device Lock.

### Phase 2: Dual Storage Upload & E-book Catalog
- Implement `StorageService` abstraction.
- Build Google Drive server-side upload adapter.
- Build Server Storage private volume adapter.
- Implement E-book CRUD, categories, authors, and admin upload UI.

### Phase 3: E-commerce & bKash Gateway
- Cart, checkout, and coupon engine.
- bKash server-to-server payment integration.
- Order creation, payment verification, and instant `book_entitlements` activation.

### Phase 4: Secure DRM Reader & Reading Progress
- PDF in-platform canvas reader with zero-watermark clean DRM.
- `is_downloadable = false` copy/print deterrents.
- `is_downloadable = true` authorized download action.
- Reading progress persistence & "Continue Reading" sync.

### Phase 5: Customer My Library & Admin Dashboard
- My Library, purchase history, invoices, device management.
- Comprehensive Admin Dashboard for e-books, orders, storage health, and refunds.
- Production hardening, backup drills, and deployment.

---

## 10. Appendix: Product Scope Summary

* **KEEP:** E-book marketplace, customer accounts, two-device lock, Google Drive upload, server-storage upload, cart, checkout, bKash payments, coupons, orders, invoices, My Library, secure reader, Downloadable ON/OFF, reading progress, marketing attribution & multi-platform tracking (Meta CAPI + GA4 + Google Ads), admin dashboard, refunds, audit logs, backups, and deployment.
* **REMOVE:** LMS, courses, cohorts, lessons, instructors, live classes, webinars, video player, exams, question banks, OMR, assignments, parent portal, learning passport, certificates, AI tutor, study planner, physical inventory, courier, COD, course installments, instructor royalties, and exam-specific concurrency systems.
