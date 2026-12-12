# PORASUNA — Testing Strategy (`TESTING_STRATEGY.md`)

> **Scope:** Verification methodology for backend (`Django` / `Ninja`), frontend unit (`Node 20` native runner), static typing (`tsc`), and Playwright E2E specs.  
> **Reconciliation Note:** Replaces superseded `docs/COVERAGE.md` (`tests.test_phase5..9` LMS report).

---

## 1. Multi-Tier Verification Architecture

1. **Tier 1 — Backend Unit & API Integration (`apps/*/tests.py`, `158` tests):**
   - Uses Django's `TestCase` against `config.settings.test` (`DEBUG=False`, `TESTING=True`, deterministic SQLite, `LocMemCache`, `locmem.EmailBackend`, `console` SMS provider, `BKASH_SIMULATED` mocked gateway flows).
   - Validates REST contracts, fail-closed rate limiters, idempotency conflict/replay, OTP & device lock state transitions, 17-capability RBAC permission checks, AES-256-GCM `/cipher-stream` & HTTP 206 `/read-stream`, dual storage path traversal isolation, double-entry general ledger invariants, CSV reconciliation discrepancy rules, referral commission self-referral blocking, and Meta CAPI SHA-256 PII hashing.
2. **Tier 2 — Frontend Logic & Static Type Verification (`apps/web`):**
   - `npx tsc --noEmit` (`typescript.ignoreBuildErrors: false`) verifies strict static typing across all `78` App Router pages/layouts and `102` shared components/hooks/libs.
   - `npm run test:unit` runs pure-TS business helpers (`payment-config.ts`, `dashboard/orders/types.ts`) via Node 20 `node --test --import ./tests/register-alias.mjs`.
3. **Tier 3 — Browser End-to-End Specs (`apps/web/e2e/*.spec.ts`):**
   - Playwright (`chromium` project in `playwright.config.ts`, `30s` timeout, `baseURL: http://localhost:3000`) exercises real browser storage (`localStorage` vs `sessionStorage`), form validation, QR rendering, and manual MFS instructions using deterministic `page.route` API stubs.
4. **Tier 4 — Production Boot Verification (`config/settings/prod.py`):**
   - Enforces boot-time assertions forbidding default `SECRET_KEY`, `USE_SQLITE=True`, `BKASH_SIMULATED=True`, and sandbox bKash strings in production deployments.

---

## 2. CI/CD Gate Alignment (`.github/workflows/ci.yml`)

- **Backend CI Job:** Runs `pip install -r requirements.txt`, `python manage.py check --deploy`, `python manage.py migrate`, and `python manage.py test` with `DJANGO_SETTINGS_MODULE=config.settings.test` (`USE_SQLITE=True`, `USE_LOCMEM_CACHE=True`, `TESTING=1`). *(Note: `pytest` & `ruff` & `black` are listed in `requirements.txt`, while `ci.yml` executes Django `manage.py` checks.)*
- **Frontend CI Job:** Runs `npm ci`, `npx tsc --noEmit`, and `npm run build` with `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1`. *(Note: `eslint.ignoreDuringBuilds: true` is configured in `next.config.ts`.)*
