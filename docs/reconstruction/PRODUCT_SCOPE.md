# PORASUNA — Authoritative Product Scope Specification

> **Document Status:** Authoritative Baseline (Phase 0–1 Reconstruction)  
> **Project Identity:** **PORASUNA** (`porasuna.com`) — **Digital & Smart Meter and Book-Selling E-commerce Platform**  
> **Primary Runtime Markets:** Bangladesh and Bengali-speaking global readers (`Asia/Dhaka`, BDT primary currency with multi-currency FX snapshot support)  
> **Inspection Baseline:** Read-only code and repository verification across `E:\PORASUNA` (strict documentation-only reconstruction phase; zero source code or database state modified)

---

## 1. Authoritative Product Identity

**PORASUNA** is defined authoritatively as the **Digital & Smart Meter and Book-Selling E-commerce Platform**.

Across the repository, there is a critical distinction between:
1. **Authoritative Product Scope (Target + Live Code):** What PORASUNA is chartered to be as a product (**Digital & Smart Meter + Book-Selling E-commerce Platform**) and what is currently implemented in the active source tree (`apps/api` and `apps/web`).
2. **Legacy Pre-Pivot / Historical Documentation Scope (Explicitly Out of Scope):** Earlier LMS / EdTech OS / online examination documentation and deleted scaffolding modules (`apps/academics`, `apps/exams`, `apps/finance`, `apps/notifications`, `apps/cms`).

This document establishes the single clean boundary across all reconstructed documentation.

---

## 2. Scope Boundary Matrix (In-Scope Implemented vs. Not Implemented vs. Out-of-Scope)

| Domain / Capability | Authoritative Product Status | Source Code Evidence Status | Primary Code Modules |
| :--- | :--- | :--- | :--- |
| **Digital & Smart Meter** | **IN-SCOPE (Core Product Pillar)** | **Not Implemented (`Not Found` in codebase)** — zero models, endpoints, protocols, hardware drivers, or UI pages exist today. Requires Product Owner Clarification (see [`DIGITAL_SMART_METER.md`](./DIGITAL_SMART_METER.md)). | None (`0` modules, `0` models, `0` endpoints) |
| **Digital Book Catalog & E-Book Combos** | **IN-SCOPE (Core Product Pillar)** | **Implemented** — categories, authors, e-books, multi-file uploads, sample previews, curated combo bundles. | `apps/api/apps/ebooks/`, `apps/web/src/app/ebooks/`, `apps/web/src/app/combos/` |
| **Physical Books & Courier Logistics** | **Unverified / Historical Pivot Removed** | **Not Implemented in live codebase** — earlier `Shipment` / courier docs were removed during LMS/physical-book decoupling (`PRD.md` v1.0.0 §2). Only digital e-book & combo commerce exists today. | None in active `commerce/models.py` |
| **Cart, Checkout, Coupons & Multi-Channel Payments** | **IN-SCOPE** | **Implemented** — session/cache cart, coupon validation & 15m reservations, bKash tokenized online gateway, Nagad adapter, SSLCommerz adapter stub, Manual Personal/Merchant bKash & Nagad MFS accounts + QR poster lifecycle, BDT + FX snapshot readiness. | `apps/api/apps/commerce/`, `apps/api/apps/commerce/gateways/`, `apps/web/src/app/cart/` |
| **Orders, Entitlements, Refunds & Accounting Ledger** | **IN-SCOPE** | **Implemented** — immutable order snapshots, instant `BookEntitlement` issuance, double-entry Chart of Accounts (`Account`, `JournalEntry`, `JournalLine`, `FinancialPeriod`), CSV settlement reconciliation (`SettlementBatch`, `SettlementStatementRow`), fraud scoring (`RiskAlert`), refund requests & commission clawback. | `apps/api/apps/commerce/{accounting,finance,reconciliation,fraud,services}.py` |
| **Affiliate Partners, Referrals & Commissions** | **IN-SCOPE** | **Implemented** — referral partners (internal + external), click logs, 30-day attribution cookies, order commission ledger with 7-day cooling-off maturation, payout batches. | `apps/api/apps/commerce/commission_{api,services}.py`, `apps/web/src/app/ref/` |
| **Customer Accounts, Auth & Smart 2-Device Lock** | **IN-SCOPE** | **Implemented** — Email/Phone + Argon2id password, Email/SMS OTP, Google/Facebook OAuth, TOTP 2FA, Smart Device Lock (admin-configurable limit via `GlobalAuthSetting`), monthly slot swaps & audited admin resets, 17-capability RBAC matrix. | `apps/api/apps/users_auth/`, `apps/web/src/components/auth/` |
| **Dual E-Book Storage & DRM In-Platform Reader** | **IN-SCOPE** | **Implemented (with Watermark Requirement Gap)** — private server local vault + Google Drive API storage, ephemeral 900s HMAC stream tokens, AES-256-GCM `/cipher-stream` envelope, IndexedDB offline vault, PDF (`CanvasReader` + PDF.js) & HTML (`HtmlReader` + Paged.js) readers, Edge TTS + AI/local study modes. See §3 regarding mandatory watermark-free policy. | `apps/api/apps/ebooks/`, `apps/api/apps/core_platform/storage/`, `apps/web/src/components/reader/` |
| **Dynamic Storefront CMS, Marketing Attribution & CAPI** | **IN-SCOPE** | **Implemented** — public `PlatformSetting` blocks (navbar, hero slides, announcements, stats counters, footer, themes, payment UI), Meta CAPI v19.0 + GA4 Measurement Protocol with SHA-256 PII hashing & order UUID deduplication. | `apps/api/apps/core_platform/`, `apps/api/apps/marketing/`, `apps/web/src/app/dashboard/frontend/` |
| **EdTech LMS, Courses, Exams, Live Classes, OMR** | **EXPLICITLY OUT OF SCOPE** | Removed from live runtime (`apps/academics`, `apps/exams`, `apps/finance`, `apps/notifications` deleted prior to reconstruction). Legacy doc references corrected as `[HISTORICAL / SUPERSEDED]`. | Only historical comments in old docs & stale `seed_master_data.py` |

---

## 3. Explicit Authoritative Product Rules Resolved During Reconstruction

### 3.1 Removal of Incorrect LMS / Examination Identity
PORASUNA must **never** be documented or reinterpreted as an EdTech LMS or Examination Management platform. All authoritative documents exclude:
- LMS course/batch/lesson/curriculum APIs and video streaming (Bunny.net HLS).
- Examination engines, MCQ/CQ banks, OMR PDF generation, speed-bonus tie-breaking (`0.0000531`), and live-exam Redis (`redis_exam` on port 6380).
- Live classrooms (Zoom/Jitsi/Meet), attendance tracking, academic certificates (`WeasyPrint`), assignment grading, and parent-student portals.

Where any of those appear in historical files under `docs/` or leftover management scripts (such as `apps/core_platform/management/commands/seed_master_data.py`), they are documented strictly as legacy drift / superseded artifacts without modifying application code in this phase.

### 3.2 Mandatory Watermark-Free Reader Target Specification
- **Authoritative Target Requirement:** The PORASUNA digital reader must be **100% watermark-free** — there must be **no visible overlay watermark, no hidden DOM watermark, no user-specific email/phone/ID overlay, and no visible forensic footer/diagonal stamp** inside the reading experience or copy output.
- **Verified Current Code State:**
  - Frontend [`ReaderWatermarkOverlay.tsx`](../../apps/web/src/components/reader/ReaderWatermarkOverlay.tsx) is already a clean no-op (`return null` — visual watermarks disabled).
  - However, backend [`apps/ebooks/crypto_drm.py`](../../apps/api/apps/ebooks/crypto_drm.py) still implements `stamp_html_forensic_watermark` and `stamp_pdf_forensic_watermark`, and [`apps/ebooks/api.py`](../../apps/api/apps/ebooks/api.py) (`_build_forensic_meta`) still reads `watermark_text` metadata.
  - Under strict documentation-only rules, both the live implementation and the mandatory watermark-free target specification are recorded transparently in [`DRM_AND_READER_ARCHITECTURE.md`](./DRM_AND_READER_ARCHITECTURE.md).

### 3.3 Digital & Smart Meter Honest Baseline
- Thorough full-workspace scans (source code, migrations, environment files, CI workflows, Docker configs, and docs) confirm **zero Digital & Smart Meter modules exist in the current repository**.
- The substring `meter` appears solely inside password-strength UI references in `docs/AUTHENTICATION_SYSTEM_AUDIT_REPORT.md` and substring `parameter`.
- Rather than inventing hardware protocols, smart-meter telemetry, billing formulas, or APIs, [`DIGITAL_SMART_METER.md`](./DIGITAL_SMART_METER.md) explicitly marks every meter requirement as `Not Implemented` / `Requires Product Owner Clarification`.

---

## 4. Live System Footprint Summary (Verified Counts)

| Metric | Verified Count | Source Verification |
| :--- | :---: | :--- |
| **Active Django Domain Apps** | **5** | `core_platform`, `users_auth`, `ebooks`, `commerce`, `marketing` (`config/settings/base.py`) |
| **PostgreSQL / ORM Models** | **50** | `core_platform`: 3, `users_auth`: 9, `ebooks`: 12, `commerce`: 24, `marketing`: 2 |
| **Database Migrations** | **35** | `core_platform`: 5, `users_auth`: 6, `ebooks`: 10, `commerce`: 11, `marketing`: 3 |
| **Django Ninja REST Endpoints** | **353** | `core_platform`: 30, `users_auth`: 107 (8 sub-routers), `ebooks`: 80, `commerce`: 115, `marketing`: 21 |
| **Root Non-Ninja Django Routes** | **6** | `/admin/`, `/api/v1/`, `/health/ready`, `/health/live`, `/static/*`, `/media/*` (`config/urls.py`) |
| **Next.js App Router Pages/Layouts** | **78** | Mapped across `apps/web/src/app/**/{page,layout}.tsx` (80 `.tsx` files including components under `src/app`) |
| **Frontend Shared Components/Hooks/Libs** | **102** | `apps/web/src/{components,hooks,lib}` |
| **Environment Variables Cataloged** | **78** | Spanning `.env.example`, Django settings, ARQ workers, gateways, Next.js build/runtime |
| **Backend Test Files** | **5** | One `tests.py` inside each active Django app |
| **Frontend Unit & E2E Test Files** | **3** | `tests/payment-logic.test.ts`, `e2e/auth.spec.ts`, `e2e/manual-payment.spec.ts` |
