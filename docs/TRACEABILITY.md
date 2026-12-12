# PORASUNA End-to-End Traceability Matrix (`docs/TRACEABILITY.md`)

> **Status:** Reconciled against Live Codebase (`apps/api`, `apps/web`, `deploy/`) & Authoritative Scope ([`PRODUCT_SCOPE.md`](./reconstruction/PRODUCT_SCOPE.md)).  
> **Correction Note:** The previous version of this matrix mapped deleted pre-pivot LMS apps (`apps.academics`, `apps.exams`, `apps.finance`, `apps.notifications`, `apps.core_cms`, `apps.analytics`) and LMS/Steadfast journeys. Those rows are now marked `[SUPERSEDED]` in Section 3 below and replaced with the live 5-app architecture.

---

## 1. Live Application & Domain Mapping (`5 Apps`, `50 Models`, `353 Endpoints`)

| App Directory | Live Domain Focus | Models | Endpoints | Key Reconstruction Docs |
| :--- | :--- | :---: | :---: | :--- |
| **`apps.core_platform`** | Envelopes, Exceptions, Middleware (CORS, Rate Limit, Idempotency, Referral/UTM), Dual Storage (`server_local`, `google_drive`), Dynamic CMS `PlatformSetting`, Outbox, Audit Logs | 3 | 30 | [`SYSTEM_ARCHITECTURE.md`](./reconstruction/SYSTEM_ARCHITECTURE.md), [`BACKGROUND_JOBS_AND_INTEGRATIONS.md`](./reconstruction/BACKGROUND_JOBS_AND_INTEGRATIONS.md) |
| **`apps.users_auth`** | Identity (`User`), Roles & 17-Capability RBAC, Smart Device Lock (`UserDevice`), Sessions (`UserSession`), OTP (`EMAIL`/`SMS`), TOTP 2FA, OAuth, Support Device Reset Audits | 9 | 107 | [`AUTHENTICATION_AND_AUTHORIZATION.md`](./reconstruction/AUTHENTICATION_AND_AUTHORIZATION.md) |
| **`apps.ebooks`** | Categories, Authors, E-Books, E-Book Files, Combos, Storage Connections, `BookEntitlement`, Reading Progress, Bookmarks, Study Notes, Daily Activity, Reader Preferences, AES-256-GCM `/cipher-stream`, Edge TTS & AI/Local Modes | 12 | 80 | [`DRM_AND_READER_ARCHITECTURE.md`](./reconstruction/DRM_AND_READER_ARCHITECTURE.md) |
| **`apps.commerce`** | Orders, OrderItems, Payments (bKash S2S, Nagad, Personal/Merchant bKash/Nagad Manual + QR vault, SSLCommerz stub), Invoices, Refunds, Coupons/Reservations, Referral Partners & Commissions, Double-Entry COA & Journals, CSV Settlement Reconciliation, Fraud Alerts, FX Snapshots | 24 | 115 | [`PAYMENT_AND_COMMERCE.md`](./reconstruction/PAYMENT_AND_COMMERCE.md) |
| **`apps.marketing`** | Marketing Campaigns, Server-Side Events (Meta CAPI v19.0 & GA4 Measurement Protocol, SHA-256 PII Hashing, `order.id` Deduplication), Attribution/ROAS | 2 | 21 | [`BACKGROUND_JOBS_AND_INTEGRATIONS.md`](./reconstruction/BACKGROUND_JOBS_AND_INTEGRATIONS.md) |
| **Digital & Smart Meter** *(Authoritative Product Domain)* | Meter telemetry / integration / e-commerce linkage | 0 | 0 | **Not Implemented in Codebase** — [`DIGITAL_SMART_METER.md`](./reconstruction/DIGITAL_SMART_METER.md) |

---

## 2. Live Core End-to-End Critical User Journeys

1. **CUJ-1 — Registration, Login & Smart Device Lock:**  
   `/register` or `/login` -> `POST /api/v1/auth/{register,login,social}` -> `UserDevice` concurrency lock (`409` pending swap challenge) -> JWT `access`/`refresh` + `UserSession` -> `/library`.
2. **CUJ-2 — Dual Storage Upload & E-Book Publishing (Admin):**  
   `/dashboard/ebooks` -> `POST /api/v1/admin/ebooks` -> file stream upload via `ServerStorageProvider` or `GoogleDriveProvider` -> `EBookFile` (SHA-256 checksum) -> publish status & preview slices.
3. **CUJ-3 — Cart/Combo Checkout, Coupon & Multi-Channel Payment Fulfillment:**  
   `/ebooks/[slug]` / `/combos/[slug]` / `/cart` -> `POST /api/v1/coupons/apply` -> `POST /api/v1/checkout` or `/checkout/manual` -> Fraud scoring (`RiskAlert`) -> `BKashPaymentGateway` S2S query OR Admin manual approval -> `Order` `COMPLETED`, `BookEntitlement` `ACTIVE`, `Invoice`, `JournalEntry`, `CommissionRecord`, `TransactionalOutboxEvent`, Meta CAPI dispatch.
4. **CUJ-4 — Protected DRM Reader & Encrypted Offline Vault:**  
   `/read/[id]` -> `GET /api/v1/ebooks/{id}/read-token` -> `GET /cipher-stream` (AES-256-GCM envelope bound to fingerprint & `jti`) or `GET /read-stream` -> `CanvasReader` / `HtmlReader` -> debounced `ReadingProgress` sync + optional IndexedDB vault. *(Target policy requires strictly watermark-free reader & copy output.)*
5. **CUJ-5 — Double-Entry Ledger, Settlement CSV Reconciliation & Refund Clawback:**  
   `/dashboard/finance/*` -> `JournalEntry`/`JournalLine` (`SUM(debit)==SUM(credit)`), `import_settlement_csv` (`SettlementBatch`), `OrderFulfillmentService.refund_order` (revokes `BookEntitlement`, reverses ledger, claws back `CommissionRecord`).

---

## 3. Historical Pre-Pivot Reference `[SUPERSEDED]`

- **Obsolete Apps Removed from Codebase:** `apps.academics`, `apps.exams`, `apps.finance`, `apps.notifications`, `apps.core_cms`, `apps.analytics`.
- **Obsolete Pre-Pivot CUJs:** Live contest 10k concurrency (`GET /exams/{id}/time`, `0.0000531` speed bonus), Bunny.net HLS videos, Steadfast shipping quotes, Assignment Drive SSRF grading, and WeasyPrint Bengali course certificates. See [`DOCUMENTATION_DISCREPANCY_REPORT.md`](./reconstruction/DOCUMENTATION_DISCREPANCY_REPORT.md).
