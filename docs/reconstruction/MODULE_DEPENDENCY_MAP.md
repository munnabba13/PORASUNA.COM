# PORASUNA — Module & Package Dependency Map (`MODULE_DEPENDENCY_MAP.md`)

> **Methodology:** Derived automatically by parsing AST `ImportFrom` statements across all `90` backend `.py` modules (`scratch/extract_symbols.py`) and mapping frontend module boundaries in `apps/web/src/`.

---

## 1. Backend Intra-Monolith Dependency Graph

```mermaid
flowchart LR
    Config["config/\n(urls, api, settings, asgi)"] --> Core["apps.core_platform\n(envelopes, exceptions, middleware, storage, tokens, outbox)"]
    Config --> Auth["apps.users_auth\n(models, services, routers/*)"]
    Config --> Ebooks["apps.ebooks\n(models, api, crypto_drm, tts, reader_modes)"]
    Config --> Comm["apps.commerce\n(models, services, gateways/*, accounting, finance, reconciliation, fraud, commission_*)"]
    Config --> Mkt["apps.marketing\n(models, services, api)"]
    Config --> Workers["workers/\n(high_priority, bulk_evaluation)"]

    Workers --> Core & Auth & Comm
    Mkt --> Comm & Auth & Core
    Comm --> Ebooks & Auth & Core
    Ebooks --> Auth & Core
    Auth --> Core
    Core -. "Upward runtime import!\n(api.py -> check_admin_permission, User;\ncms_settings -> live ORM counts)" .-> Auth & Ebooks & Comm
```

### Observed Architectural Coupling & Layer Boundaries (Evidence-Based)

1. **Intended Foundation Layer (`apps.core_platform`):** Provides `PorasunaException`, envelopes, `RateLimiter`, `IdempotencyManager`, `DualAuthMiddleware`, `tokens`, `storage`, `TransactionalOutboxEvent`, `AuditLog`, and `PlatformSetting`.
2. **Observed Upward Coupling in `core_platform`:**
   - `core_platform/api.py:28-29` imports `check_admin_permission`, `check_capability`, `get_client_ip`, and `User` from `apps.users_auth` (`api` & `models`).
   - `core_platform/cms_settings.py:58-60` performs lazy function-local imports of `EBook`, `EBookCombo`, `Order`, `User` to compute live storefront stats counters.
   - `core_platform/outbox.py:52,63-65` imports `Order`, email templates, and SMS providers inside `process_single_outbox_event`.
   - `core_platform/management/commands/seed_master_data.py:19-20` holds a **broken legacy import** to removed apps `apps.finance.models` and `apps.cms.models`. *(Live seeder is `seed_porasuna.py`.)*
3. **Compatibility Package Alias (`apps/api/core_platform/`):** Re-exports `apps.core_platform` so imports written without the `apps.` prefix (e.g., `core_platform/middleware.py:7-14`) continue functioning cleanly.
4. **Domain Layering (`users_auth` -> `ebooks` -> `commerce` -> `marketing`):**
   - `users_auth/services.py` depends strictly downward on `core_platform` (`exceptions`, `network`, `rate_limit`, `tokens`) and `users_auth.models`.
   - `ebooks/api.py` depends on `ebooks.{models,crypto_drm}`, `core_platform.{envelopes,exceptions,media,storage.factory,tokens}`, and `users_auth.{api,models}`. *(No circular import back from `users_auth` into `ebooks`.)*
   - `commerce/services.py` depends on `commerce.models`, `ebooks.models` (`EBook`, `BookEntitlement`, `ReadingProgress`), and `core_platform`. `commerce/api.py` additionally wires `users_auth` permissions and sub-modules (`manual_payments`, `commission_api`, `accounting`, `finance`, `reconciliation`, `fraud`, `qr_service`, `gateways`).
   - `marketing/services.py` & `marketing/api.py` sit cleanly at the top, consuming `Order` from `commerce` and admin auth guards from `users_auth`.

---

## 2. Internal Package Module Breakdown

| Package | Core Modules | Consumed By | Notes on Clean-Room Build Order |
| :--- | :--- | :--- | :--- |
| **`core_platform`** | `exceptions`, `envelopes`, `network`, `tokens`, `idempotency`, `rate_limit`, `models`, `storage/*` | All 4 business apps + workers | Must be initialized first alongside `users_auth.User` (`AUTH_USER_MODEL`). |
| **`users_auth`** | `models`, `services`, `email`, `sms`, `routers/shared`, `routers/{auth,admin_*}` | `core_platform.api`, `ebooks`, `commerce`, `marketing`, `workers` | `AUTH_USER_MODEL = 'users_auth.User'` makes its initial migration a prerequisite for every FK to `settings.AUTH_USER_MODEL`. |
| **`ebooks`** | `models`, `crypto_drm`, `reader_modes_service`, `tts_service`, `api` | `commerce.services`, `core_platform.cms_settings` | Owns `EBook`, `EBookCombo`, `BookEntitlement`, `ReadingProgress`; must migrate before `commerce` FKs (`OrderItem.ebook`, `Order.combo`, `CouponApplicableProduct`). |
| **`commerce`** | `models`, `currency`, `manual_payments`, `qr_service`, `fraud`, `services`, `gateways/*`, `accounting`, `finance`, `reconciliation`, `commission_*`, `api` | `marketing`, `workers`, `core_platform.cms_settings` | Largest domain module (`24` models, `115` endpoints); internal circular risk avoided because `services.py` stays separate from `gateways/*`, `accounting.py`, `commission_services.py`. |
| **`marketing`** | `models`, `services`, `api` | `commerce.services` (order CAPI dispatch hook), `config/api.py` | Leaf analytics/attribution app. |
| **`workers`** | `high_priority.py`, `bulk_evaluation.py` | Deployed containers (`worker`, `pdf-worker`), lazy enqueue from `users_auth`/`commerce` | Falls back automatically to synchronous execution unless `USE_ASYNC_ARQ_WORKER=True`. |

---

## 3. Frontend (`apps/web/src/`) Dependency Layers

```mermaid
flowchart TD
    Middleware["src/middleware.ts\n(Edge cookie presence gate for /dashboard)"] --> Layouts["src/app/**/{layout,page}.tsx (78 files)"]
    Layouts --> Components["src/components/\n(layout, auth, ebooks, commerce, reader, dashboard, ui)"]
    Components --> Hooks["src/hooks/ (7 custom hooks)\nuseReaderDrmShield, useReadingProgress,\nuseReaderPreferences, useStudyTools, useOfflineBookVault"]
    Components & Hooks --> Lib["src/lib/ (15 core libs)\napi-client, payment-config, fingerprint,\noffline-vault, reader-auth, theme-config, redirect-utils"]
    Lib --> Backend["Django Ninja API (/api/v1/*)"]
    Offline["src/lib/offline-vault.ts"] --> IDB[(Browser IndexedDB + WebCrypto)]
    PDF["CanvasReader.tsx"] --> PDFJS["public/pdfjs/* (Vendored Mozilla PDF.js)"]
```

- **Decoupled Logic for Fast Unit Testing:** Shared payment configuration (`src/lib/payment-config.ts`) and dashboard status mappers (`src/components/dashboard/orders/types.ts`) contain pure TypeScript helper functions runnable directly in Node 20 without DOM/Next server (`npm run test:unit`).
