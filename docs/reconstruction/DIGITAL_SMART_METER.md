# PORASUNA — Digital & Smart Meter Domain Audit (`DIGITAL_SMART_METER.md`)

> **Authoritative Product Pillar:** Part of PORASUNA's authoritative identity (**PORASUNA — Digital & Smart Meter and Book-Selling E-commerce Platform**)  
> **Reconstructed Codebase Status:** **`Not Implemented` / `Not Found`**  
> **Verification Evidence:** Full-workspace search across Python backend (`apps/api`), TypeScript frontend (`apps/web`), SQL/migrations (`35` files), CI/CD (`.github/workflows/ci.yml`), Docker/Compose (`deploy/`), environment templates (`.env.example`), and all `20` pre-existing `docs/` files (`scratch/domain_keywords_scan.txt`).

---

## 1. Strict Evidence-Based Codebase Findings

An exhaustive automated and manual search was executed across the entire `E:\PORASUNA` repository (`2,740` non-build workspace files) for any occurrence of `meter`, `smart meter`, `digital meter`, `amr`, `ami`, `kwh`, `tariff`, `prepaid`, `postpaid`, `iot`, or `telemetry`.

### Observed Occurrences of `"meter"` in Repository
1. `porasuna.com/docs/AUTHENTICATION_SYSTEM_AUDIT_REPORT.md` (lines `252`, `310`): Refers exclusively to **"Registration Strength Meter"** / **"password-strength meter"** on the authentication form — zero connection to utility/digital/smart meters.
2. Substring `parameter` across codebase comments (e.g., `apps/users_auth/routers/admin_resets.py:2`).
3. Matches of `"smart"` across codebase refer exclusively to **"Smart 2-Device Lock"** (`apps/users_auth`) and header brand tagline **"ডিজিটাল ই-বুক ও স্মার্ট রিডার"** (`apps/web/src/components/layout/Header.tsx`).

### Component Inventory Verification for Digital & Smart Meter

| Technical Layer | Expected Artifact | Verified Status in Current Repository |
| :--- | :--- | :--- |
| **Backend Django App** | Dedicated meter module (e.g., `apps/meters` or telemetry service) | **Not Found** (`0` apps; only `core_platform`, `users_auth`, `ebooks`, `commerce`, `marketing` exist) |
| **Database Models & Migrations** | Meter devices, readings, tariffs, billing, tokens, or hardware catalogs | **Not Implemented** (`0` of `50` models) |
| **REST API Endpoints** | Telemetry ingestion, token generation, meter linking, tariff/bill query | **Not Implemented** (`0` of `353` endpoints) |
| **External Protocols / Drivers** | MQTT, CoAP, DLMS/COSEM, Modbus, STS prepaid token generators, or SMS/GSM gateway bridges for meters | **Not Found** (`0` dependencies in `requirements.txt`; `0` adapters) |
| **Background Workers** | Meter polling, consumption aggregation, alert jobs | **Not Found** (`workers/high_priority.py` & `bulk_evaluation.py` handle only outbox, auth OTP/cleanup, commissions, ledger backfill, and stale bKash queries) |
| **Frontend UI Pages & Components** | Meter dashboard, hardware shop pages, live usage charts, recharge flows | **Not Found** (`0` of `78` routes & `0` of `102` shared UI modules) |
| **Legacy Documentation (`docs/*.md`)** | Historical specs mentioning Digital & Smart Meter | **Not Found** (`PRD.md`, `architecture.md`, `database.md`, and `api-spec.md` omit Digital & Smart Meter completely) |

---

## 2. Feature Specification Matrix (`Unknown / Requires Product Owner Clarification`)

Because **zero implementation and zero legacy requirements** exist inside the repository for Digital & Smart Meter, **no protocol, hardware spec, database table, or API is invented here**. Every aspect below is formally flagged for Product Owner alignment before engineering begins:

| Requirement Dimension | Current Status | Open Questions Requiring Product Owner Clarification |
| :--- | :--- | :--- |
| **Product Offering Scope** | **Requires Clarification** | Is Digital & Smart Meter a **physical hardware catalog SKU** sold via PORASUNA e-commerce, a **SaaS metering/telemetry & recharge utility platform**, or **educational/engineering smart-meter kits + software**? |
| **Data Sources & Hardware Integration** | **Not Implemented** | Which communication protocols (HTTPS REST webhooks, MQTT broker, GSM/GPRS, DLMS/COSEM, manual CSV upload) and device vendors/models must be supported? |
| **Telemetry & Reading Schema** | **Not Implemented** | What metrics (voltage, current, kWh, power factor, timestamps, tamper alerts), sampling intervals, and retention policies are required? |
| **Commerce & Recharge Workflows** | **Not Implemented** | Will customers purchase physical meters via `commerce` (requiring re-introduction of shipping/inventory models currently absent) or purchase prepaid meter recharge tokens/vouchers via bKash/Nagad/Manual MFS? |
| **Customer & Technician Roles** | **Not Implemented** | What permissions (read live usage, bind meter serial number, issue recharge token, calibrate tariff rules) map onto `_CAPABILITY_CATALOG` in `users_auth`? |
| **Double-Entry Accounting Integration** | **Not Implemented** | Which `Account` codes (deferred meter recharge liability, hardware inventory COGS, VAT, vendor splits) must be added to `commerce/accounting.py`? |

---

## 3. Architectural Readiness Notes (Existing Reusable Foundation)

Should Digital & Smart Meter workflows be built in a future engineering phase on top of the current codebase:
- **Reusable Today Without Breaking Changes:**
  - `users_auth` (`User`, roles, 17-capability matrix in `GlobalAuthSetting`) can add meter-related capability IDs cleanly.
  - `commerce` (`Order`, `GatewayRegistry`, Manual/Online bKash & Nagad, `Account`/`JournalEntry`/`FinancialPeriod`) provides an already-hardened payment & double-entry ledger core.
  - `core_platform` (`TransactionalOutboxEvent`, `AuditLog`, `RateLimiterMiddleware`, `IdempotencyMiddleware`) handles reliable async alerting and API safety.
- **Work Required From Scratch Once Clarified:** New Django domain app (`apps/meters` or extended `commerce` SKUs), dedicated ingestion worker/broker if hardware pushes MQTT/HTTP streams, meter serial & reading models, frontend meter portal/catalog pages, and end-to-end automated tests.
