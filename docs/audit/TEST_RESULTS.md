# PORASUNA — Automated Testing & Verification Results (`TEST_RESULTS.md`)

---

## 1. Final Post-Remediation Verification Run (`Phase H` — Executed After All Code & Config Edits)

- **Execution Date:** 2026-12-11
- **Environment:**
  - Windows host (`E:\PORASUNA\porasuna.com`)
  - Python `3.15.2` (`C:\Python315\python.exe`)
  - Node `v26.13.0`, npm `11.20.0`, Next.js `15.5.29`

### 1.1 Backend Checks (`porasuna.com/apps/api`)

| Check | Settings / Environment | Outcome | Verified Exact Result |
| :--- | :--- | :---: | :--- |
| Standalone Worker Imports | `DJANGO_SETTINGS_MODULE=config.settings.test`, `USE_LOCMEM_CACHE=True`, `USE_SQLITE=True`, `TESTING=1` | **PASS** | `python -c "import workers.high_priority, workers.bulk_evaluation; print('WORKERS_IMPORT_OK')"` -> `WORKERS_IMPORT_OK` (exit `0`). |
| `python manage.py check` | `config.settings.test` | **PASS** | `System check identified no issues (0 silenced).` |
| `python manage.py makemigrations --check --dry-run` | `config.settings.test` | **PASS** | `No changes detected` across all 35 migrations. |
| `python manage.py test apps --settings=config.settings.test --verbosity=2` | SQLite `:memory:`, `LocMemCache`, `TESTING=1` | **PASS** | **`Ran 168 tests in 34.728s — OK`** (`core_platform`, `users_auth`, `ebooks`, `commerce`, `marketing`: `0` failures, `0` errors, `0` skipped; includes `8` new security & accounting regression tests added in Phases C–D). |
| `python manage.py check --deploy --settings=config.settings.prod` | `config.settings.prod`, synthetic 68-char `SECRET_KEY`, `TESTING=1` | **PASS** | `System check identified no issues (0 silenced).` |

### 1.2 Frontend Checks (`porasuna.com/apps/web`)

| Check | Outcome | Verified Exact Result |
| :--- | :---: | :--- |
| `npx tsc --noEmit` | **PASS** | Exit code `0`, `0` TypeScript compilation errors. |
| `npm run lint` | **PASS** | Exit code `0`, `0` ESLint errors (remaining non-blocking warnings only, primarily `@next/next/no-img-element` & legacy dashboard `exhaustive-deps`). |
| `npm run test:unit` | **PASS** | `4` tests, `4` passed, `0` failed, `0` skipped (`254.8807ms` on Node `v26.13.0`: payment config isolation, QR gating, phone/TrxID normalization, status badge mappers). |
| `npm run build` | **PASS** | Exit code `0` with `eslint.ignoreDuringBuilds: false` enabled (`Linting and checking validity of types` succeeded; emitted `83` route rows (`○` static + `ƒ` dynamic) and `34 kB` middleware). |

### 1.3 Infrastructure & Container Checks (`porasuna.com`)

| Check | Outcome | Verified Exact Result & Scope Caveat |
| :--- | :---: | :--- |
| `docker compose --project-directory . -f deploy/docker-compose.prod.yml --env-file .env.example config --quiet` | **PASS** | Exit code `0`, zero YAML or interpolation errors (`DB_PASSWORD` placeholder supplied in env). |
| `docker compose -f deploy/docker-compose.dev.yml --env-file .env.example config --quiet` | **CONDITIONAL** | Exited `1` locally solely because `.env` does not exist on disk in `porasuna.com/` (`env_file: ../.env` expected after developer copies `.env.example` to `.env`); obsolete `version` warning resolved. |
| Live `docker build` / Container Startup | **NOT RUN LOCALLY** | `docker.exe` CLI present (`docker info` exited `1` because Docker Desktop Linux Engine daemon `//./pipe/dockerDesktopLinuxEngine` is stopped on this workstation). Full image builds (`Dockerfile.api`, `Dockerfile.web.prod`) must run on CI / target host with active Docker Engine. |
| Playwright E2E (`npm run test:e2e`) | **NOT RUN LOCALLY** | `playwright` package is not installed in `apps/web/node_modules` (`NO_NODE_PLAYWRIGHT`) and no live Postgres/Redis/Next.js stack was launched for E2E. |

---

## 2. Test Coverage Expansion Added During Remediation

- **`apps.users_auth.tests.PhaseCSecurityAuditHardeningTests` (`Phase C`):**
  - Verifies non-superuser staff (`SUPPORT`) cannot mutate superuser passwords/emails/groups/permissions (`403`) or clone `SUPER_ADMIN` (`403`), OTP endpoints enforce capabilities and mask raw OTP/hashes, and `AuthService.change_password` updates `user_ver:{id}` immediately to invalidate existing JWTs.
- **`apps.ebooks.tests.PhaseCSecurityHardeningEbooksTests` (`Phase C`):**
  - Verifies public catalog hides `DRAFT` book details, paid book study endpoints (progress/bookmarks/notes/heartbeat) deny non-entitled users (`403`), sample PDF page slicing works via 4-tuple `_read_ebook_file_bytes`, and ordered e-books cannot be hard-deleted (`409 EBOOK_IN_ORDERS`).
- **`apps.commerce.tests.PhaseCNagadProductionGuardTests` (`Phase C`):**
  - Verifies simulated Nagad checkout & callback fail closed (`400 NAGAD_GATEWAY_UNAVAILABLE`) in `ENVIRONMENT=production` even when `NAGAD_*` credentials are populated.
- **`apps.commerce.tests.PhaseDReliabilityAndAccountingTests` (`Phase D`):**
  - Verifies combo order fulfillment + refund preserves prior `BookEntitlement.order` ownership FK, live bKash refund exceptions transition pending refund to `REJECTED` without holding DB locks or revoking entitlements, `create_order` rejects partial `DRAFT` `ebook_ids` atomically, and `/admin/coupon-usages` returns paginated envelopes while `RefundAdmin.save_model` handles partial refunds cleanly.
