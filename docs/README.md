# PORASUNA — Platform Documentation Index

> **Authoritative Product Identity:** **PORASUNA (`porasuna.com`) — Digital & Smart Meter and Book-Selling E-commerce Platform**  
> **Canonical Documentation Suite:** [`docs/reconstruction/README.md`](./reconstruction/README.md)  
> **Reconciliation Note:** Previous versions of this file described PORASUNA as an *"EdTech LMS + Education Commerce OS"* with `academics/`, `exams/`, `finance/`, `notifications/`, `70-table schema.sql`, Traefik, and Redis Exam State (`6380`). Those LMS/Exam modules are **explicitly out of scope** and were removed from the active codebase. All authoritative specifications now live in [`docs/reconstruction/`](./reconstruction/README.md).

---

## 1. Quick Navigation to Canonical Documentation (`docs/reconstruction/`)

| Category | Authoritative Documents |
| :--- | :--- |
| **Product Scope & Inventory** | [`PRODUCT_SCOPE.md`](./reconstruction/PRODUCT_SCOPE.md), [`REPOSITORY_INVENTORY.md`](./reconstruction/REPOSITORY_INVENTORY.md), [`DOCUMENTATION_DISCREPANCY_REPORT.md`](./reconstruction/DOCUMENTATION_DISCREPANCY_REPORT.md) |
| **Features, Workflows & Architecture** | [`FEATURE_CATALOG.md`](./reconstruction/FEATURE_CATALOG.md), [`BUSINESS_WORKFLOWS.md`](./reconstruction/BUSINESS_WORKFLOWS.md), [`SYSTEM_ARCHITECTURE.md`](./reconstruction/SYSTEM_ARCHITECTURE.md), [`MODULE_DEPENDENCY_MAP.md`](./reconstruction/MODULE_DEPENDENCY_MAP.md) |
| **Database (50 Models, 35 Migrations)** | [`DATABASE_SCHEMA.md`](./reconstruction/DATABASE_SCHEMA.md), [`DATABASE_ERD.md`](./reconstruction/DATABASE_ERD.md), [`DATABASE_MIGRATION_HISTORY.md`](./reconstruction/DATABASE_MIGRATION_HISTORY.md) |
| **REST API (353 Endpoints)** | [`API_REFERENCE.md`](./reconstruction/API_REFERENCE.md), [`API_ENDPOINT_INVENTORY.md`](./reconstruction/API_ENDPOINT_INVENTORY.md), [`API_AUTHORIZATION_MATRIX.md`](./reconstruction/API_AUTHORIZATION_MATRIX.md) |
| **Frontend (Next.js 15, 78 Routes)** | [`FRONTEND_ARCHITECTURE.md`](./reconstruction/FRONTEND_ARCHITECTURE.md), [`FRONTEND_ROUTE_CATALOG.md`](./reconstruction/FRONTEND_ROUTE_CATALOG.md), [`COMPONENT_CATALOG.md`](./reconstruction/COMPONENT_CATALOG.md), [`UI_WORKFLOWS.md`](./reconstruction/UI_WORKFLOWS.md) |
| **Core Domains** | [`AUTHENTICATION_AND_AUTHORIZATION.md`](./reconstruction/AUTHENTICATION_AND_AUTHORIZATION.md), [`PAYMENT_AND_COMMERCE.md`](./reconstruction/PAYMENT_AND_COMMERCE.md), [`DRM_AND_READER_ARCHITECTURE.md`](./reconstruction/DRM_AND_READER_ARCHITECTURE.md), [`DIGITAL_SMART_METER.md`](./reconstruction/DIGITAL_SMART_METER.md) |
| **Ops, Config & Quality Assurance** | [`BACKGROUND_JOBS_AND_INTEGRATIONS.md`](./reconstruction/BACKGROUND_JOBS_AND_INTEGRATIONS.md), [`ENVIRONMENT_CONFIGURATION.md`](./reconstruction/ENVIRONMENT_CONFIGURATION.md), [`DEVELOPMENT_SETUP.md`](./reconstruction/DEVELOPMENT_SETUP.md), [`PRODUCTION_DEPLOYMENT.md`](./reconstruction/PRODUCTION_DEPLOYMENT.md), [`INFRASTRUCTURE_ARCHITECTURE.md`](./reconstruction/INFRASTRUCTURE_ARCHITECTURE.md), [`TROUBLESHOOTING.md`](./reconstruction/TROUBLESHOOTING.md), [`TESTING_STRATEGY.md`](./reconstruction/TESTING_STRATEGY.md), [`TEST_INVENTORY.md`](./reconstruction/TEST_INVENTORY.md), [`QUALITY_ASSURANCE.md`](./reconstruction/QUALITY_ASSURANCE.md) |
| **Handover & Clean-Room Rebuild** | [`DEVELOPMENT_HISTORY.md`](./reconstruction/DEVELOPMENT_HISTORY.md), [`DEVELOPMENT_SEQUENCE.md`](./reconstruction/DEVELOPMENT_SEQUENCE.md), [`CLEAN_ROOM_REBUILD_GUIDE.md`](./reconstruction/CLEAN_ROOM_REBUILD_GUIDE.md), [`DOCUMENTATION_COMPLETENESS_REPORT.md`](./reconstruction/DOCUMENTATION_COMPLETENESS_REPORT.md) |

---

## 2. Live Architecture Summary (Verified Against Codebase)

- **Backend (`apps/api`):** Django (`>=5.1.0,<7.0.0`) + Django Ninja (`>=1.3.0`) ASGI under Uvicorn across **5 active apps**: `core_platform`, `users_auth`, `ebooks`, `commerce`, `marketing` (**50 models**, **353 endpoints**, **35 migrations**).
- **Frontend (`apps/web`):** Next.js 15 (`output: "standalone"`), React 19, TypeScript 5.7, Tailwind CSS 3.4 (**78 route/layout files**, **102 shared components/hooks/libs**).
- **Data & Workers (`deploy/`):** PostgreSQL 16 (via PgBouncer transaction pool in dev / direct container in prod compose), Redis 7 (`LocMemCache` fallback in dev/test), Python ARQ (`workers/high_priority.py` & `workers/bulk_evaluation.py`), Caddy 2.8 HTTP/3 reverse proxy.
- **Digital & Smart Meter Scope Note:** Defined in the authoritative product identity, but **not yet implemented (`Not Found`) in source code**. See [`DIGITAL_SMART_METER.md`](./reconstruction/DIGITAL_SMART_METER.md).
- **Watermark-Free Reader Policy:** Target policy prohibits all visible or hidden user watermarks. Frontend [`ReaderWatermarkOverlay.tsx`](../apps/web/src/components/reader/ReaderWatermarkOverlay.tsx) is disabled (`null`), while legacy backend forensic stamp helpers in [`crypto_drm.py`](../apps/api/apps/ebooks/crypto_drm.py) are documented in [`DRM_AND_READER_ARCHITECTURE.md`](./reconstruction/DRM_AND_READER_ARCHITECTURE.md).

---

## 3. Historical Context (Superseded Pre-Pivot Documents)

Other root files inside `docs/` (`PRD.md`, `architecture.md`, `api-spec.md`, `database.md`, `database-schema.md`, `COVERAGE.md`, `PROGRESS.md`, `plan.md`, `prompt.md`, `agent.md`, `dfd.md`, `dfd.drawio`, `stage-g-blueprints.md`, `docker-compose.prod.yml`) are preserved with explicit reconciliation banners for historical traceability. Do **not** use pre-pivot LMS/Exam claims or 24-table assumptions in place of `docs/reconstruction/`.
