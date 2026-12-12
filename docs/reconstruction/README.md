# PORASUNA — Complete Technical Reconstruction & Developer Handover

> **Authoritative Product Identity:** **PORASUNA (`porasuna.com`) — Digital & Smart Meter and Book-Selling E-commerce Platform**  
> **Documentation Status:** Independently Reconstructed & Verified Against Live Source Code (`2026-12-11`)  
> **Codebase Snapshot Metrics:** `5` Django Apps | `50` Database Models | `35` Migrations | `353` Ninja API Endpoints | `78` Next.js Routes/Layouts | `102` Shared Frontend Modules | `78` Env Vars | `158` Backend Tests (`PASS`) | `4` Frontend Unit Tests (`PASS`)

---

## Navigation Index (`35` Reconstruction Documents)

### 1. Product Scope, Repository & Existing Docs Audit
- [`PRODUCT_SCOPE.md`](./PRODUCT_SCOPE.md) — Authoritative boundary separating implemented Digital Book E-Commerce from unimplemented Digital & Smart Meter and excluded pre-pivot LMS scope.
- [`REPOSITORY_INVENTORY.md`](./REPOSITORY_INVENTORY.md) — Complete structural and architectural map of every directory across `E:\PORASUNA`.
- [`DOCUMENTATION_DISCREPANCY_REPORT.md`](./DOCUMENTATION_DISCREPANCY_REPORT.md) — Line-by-line forensic correction report covering all `20` pre-existing files in `porasuna.com/docs/`.

### 2. Features, Workflows & System Architecture
- [`FEATURE_CATALOG.md`](./FEATURE_CATALOG.md) — Detailed feature-by-feature specification covering all domains (plus `Not Implemented` Smart Meter entry).
- [`BUSINESS_WORKFLOWS.md`](./BUSINESS_WORKFLOWS.md) — Step-by-step execution flows + Mermaid sequence/flow diagrams (E-Book upload, Auth/Device Lock, bKash S2S checkout, Manual MFS & QR, Refunds, DRM/Offline Reader, Commissions/Reconciliation).
- [`SYSTEM_ARCHITECTURE.md`](./SYSTEM_ARCHITECTURE.md) — End-to-end backend/frontend/infra architecture diagrams, 8-stage middleware pipeline, and DRM boundaries.
- [`MODULE_DEPENDENCY_MAP.md`](./MODULE_DEPENDENCY_MAP.md) — AST-verified backend import graph (including upward coupling notes) and frontend module layering.

### 3. Database Architecture (`50` Models, `35` Migrations)
- [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md) — Full field-by-field table specification for every ORM model across all 5 apps.
- [`DATABASE_ERD.md`](./DATABASE_ERD.md) — Domain Mermaid ER diagrams representing all `102` verified ForeignKey / OneToOne / M2M links.
- [`DATABASE_MIGRATION_HISTORY.md`](./DATABASE_MIGRATION_HISTORY.md) — Chronological record of all `35` schema migrations.

### 4. REST API Specifications (`353` Ninja Endpoints + `6` Root Routes)
- [`API_REFERENCE.md`](./API_REFERENCE.md) — Envelopes, headers, error codes, request/response contracts, and examples by domain.
- [`API_ENDPOINT_INVENTORY.md`](./API_ENDPOINT_INVENTORY.md) — Complete route-by-route catalog of all `353` Ninja endpoints + `6` root Django dispatch rules.
- [`API_AUTHORIZATION_MATRIX.md`](./API_AUTHORIZATION_MATRIX.md) — 17-capability RBAC matrix, role permissions, token gates, and coarse-vs-granular staff audit notes.

### 5. Frontend UI & Component Architecture (`Next.js 15.1`)
- [`FRONTEND_ARCHITECTURE.md`](./FRONTEND_ARCHITECTURE.md) — Context providers, `PorasunaApiClient`, Adaptive Navbar (`ResizeObserver`), DRM Reader pipeline, and edge guard.
- [`FRONTEND_ROUTE_CATALOG.md`](./FRONTEND_ROUTE_CATALOG.md) — Complete table of all `78` App Router `.tsx` pages/layouts and API call sites.
- [`COMPONENT_CATALOG.md`](./COMPONENT_CATALOG.md) — Complete catalog of all `102` shared UI components, hooks, and libraries.
- [`UI_WORKFLOWS.md`](./UI_WORKFLOWS.md) — Interactive state flows across Auth modals, Responsive Cart/Combo/QR checkout, Multi-format Reader, and Admin Dashboard.

### 6. Core Domain Deep-Dives
- [`AUTHENTICATION_AND_AUTHORIZATION.md`](./AUTHENTICATION_AND_AUTHORIZATION.md) — Argon2id identity, OTP registration gate, TOTP 2FA, Smart Device Lock, OAuth hardening, 17-capability RBAC, and remaining security gaps.
- [`PAYMENT_AND_COMMERCE.md`](./PAYMENT_AND_COMMERCE.md) — Pluggable `GatewayRegistry`, bKash S2S, Nagad/SSLCommerz status, Personal/Merchant MFS & QR vault (`01570263959` isolation), double-entry CoA ledger (`1010`–`5100`), CSV reconciliation, fraud scoring, FX snapshots.
- [`DRM_AND_READER_ARCHITECTURE.md`](./DRM_AND_READER_ARCHITECTURE.md) — Dual private storage, AES-256-GCM `/cipher-stream`, IndexedDB offline vault, bilingual Edge TTS, and explicit reconciliation between mandatory **watermark-free** policy and legacy backend stamp helpers.
- [`DIGITAL_SMART_METER.md`](./DIGITAL_SMART_METER.md) — Strictly honest evidence audit confirming `0` implemented meter modules/APIs/models and listing open questions for Product Owner clarification.

### 7. Operations, Infrastructure & Quality Assurance
- [`BACKGROUND_JOBS_AND_INTEGRATIONS.md`](./BACKGROUND_JOBS_AND_INTEGRATIONS.md) — ARQ worker queues, cron schedules, Redis usage, outbox dispatcher, and external service fallbacks.
- [`ENVIRONMENT_CONFIGURATION.md`](./ENVIRONMENT_CONFIGURATION.md) — Complete inventory of all `78` environment variables (zero exposed secrets) + sanitized production profile.
- [`DEVELOPMENT_SETUP.md`](./DEVELOPMENT_SETUP.md) — Verified host-mode & Docker Compose local startup instructions.
- [`PRODUCTION_DEPLOYMENT.md`](./PRODUCTION_DEPLOYMENT.md) — 7-container Caddy/Next/Uvicorn/ARQ/Postgres/Redis deployment guide, backup/rollback, and missing-volume warning.
- [`INFRASTRUCTURE_ARCHITECTURE.md`](./INFRASTRUCTURE_ARCHITECTURE.md) — Caddyfile routes, Dockerfiles, PgBouncer pool config, and GitHub Actions CI pipeline.
- [`TROUBLESHOOTING.md`](./TROUBLESHOOTING.md) — Code-grounded diagnostics for startup, auth, storage, payment, and build errors.
- [`TESTING_STRATEGY.md`](./TESTING_STRATEGY.md) — 4-tier QA strategy across Django tests, `tsc`, Node unit runner, Playwright E2E, and prod config assertions.
- [`TEST_INVENTORY.md`](./TEST_INVENTORY.md) — Exhaustive test inventory listing all `158` backend tests, `4` frontend unit tests, and `2` Playwright E2E specs.
- [`QUALITY_ASSURANCE.md`](./QUALITY_ASSURANCE.md) — Latest live execution log (`158/158` backend PASS, `4/4` frontend unit PASS, `tsc` `0` errors) and pre-release risk register.

### 8. History, Clean-Room Rebuild & Final Traceability Validation
- [`DEVELOPMENT_HISTORY.md`](./DEVELOPMENT_HISTORY.md) — Verifiable commit/migration timeline vs unverified history.
- [`DEVELOPMENT_SEQUENCE.md`](./DEVELOPMENT_SEQUENCE.md) — Dependency-driven build sequence.
- [`CLEAN_ROOM_REBUILD_GUIDE.md`](./CLEAN_ROOM_REBUILD_GUIDE.md) — 9-stage step-by-step clean-room reconstruction guide.
- [`DOCUMENTATION_COMPLETENESS_REPORT.md`](./DOCUMENTATION_COMPLETENESS_REPORT.md) — Independent audit validation & traceability matrix across all deliverables.
