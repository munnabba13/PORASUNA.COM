# PORASUNA `.gitignore` Audit & Validation Report

## 1. Repository Root & Structure

- **Actual Git Repository Root:** `E:/PORASUNA/porasuna.com` (verified via `git rev-parse --show-toplevel`).
- **Parent Workspace (`E:/PORASUNA`):** Not a Git repository itself; contains helper scripts (`run_local.bat`, `run_local.ps1`) and the `porasuna.com/` repository.
- **Verified Stack:**
  - **Backend (`apps/api`):** Django (`>=5.1.0,<7.0.0`), Django Ninja, Uvicorn, ARQ workers (`workers/high_priority.py`, `workers/bulk_evaluation.py`), PostgreSQL (`psycopg2-binary`), Redis, ReportLab/pypdf, Google Drive client.
  - **Frontend (`apps/web`):** Next.js 15 (`^15.1.0`, `output: "standalone"`), React 19 (`^19.0.0`), TypeScript (`^5.7.2`), Tailwind CSS, Playwright (`playwright.config.ts`).
  - **Infrastructure (`deploy/`, `.github/workflows/`):** Dockerfiles (`Dockerfile.api`, `Dockerfile.web`, `Dockerfile.web.prod`), Docker Compose (`docker-compose.dev.yml`, `docker-compose.prod.yml`), Caddy (`deploy/caddy/Caddyfile`), PgBouncer (`deploy/pgbouncer.ini`), GitHub Actions (`ci.yml`).

---

## 2. Critical Issues Resolved from Previous `.gitignore`

1. **Unanchored `lib/` Pattern Ignored Frontend Source Code:**
   - The previous `.gitignore` had `lib/` and `lib64/` unanchored, which caused Git to ignore `apps/web/src/lib/` (15 TypeScript/React modules including `api-client.ts`, `auth-context.tsx`, `payment-config.ts`, and `offline-vault.ts`).
   - **Fix:** Anchored Python packaging/virtualenv directories (`/lib/`, `/lib64/`, `/build/`, `/dist/`, `/var/`, `/parts/`, `/sdist/`, `/wheels/`, `/downloads/`, `/eggs/`, `/.eggs/`).
2. **Unanchored Runtime Storage & Static Directories:**
   - Replaced unanchored `data/`, `media/`, and `staticfiles/` with explicit root-anchored paths (`/apps/api/data/`, `/apps/api/media/`, `/apps/api/staticfiles/`, `/apps/api/db.sqlite3*`).
3. **Environment Template Negations in Subdirectories:**
   - Added `!**/.env.example`, `!**/.env.sample`, and `!**/.env.template` alongside root negations so sanitized templates in `apps/api/` or `apps/web/` remain trackable.
4. **Cleanup & Completeness:**
   - Removed the duplicate `.next/` rule.
   - Added missing patterns for `nosetests.xml`, `coverage.xml`, `coverage/`, `.parcel-cache/`, `.cursor/`, `docker-compose.override.yml`, `*.sql`, `*.dump`, `*.bak`, `logs/`, `tmp/`, `temp/`, `.cache/`, `*.pid`, and `*.seed`.
   - Preserved shared `.vscode/settings.json` (used for Tailwind CSS `unknownAtRules` lint settings) and `.vscode/extensions.json` while ignoring personal `.vscode/*` files.

---

## 3. Excluded File Categories

| Category | Key Patterns | Purpose |
| :--- | :--- | :--- |
| **Python & Django** | `__pycache__/`, `*.py[cod]`, `.venv/`, `venv/`, `.pytest_cache/`, `.mypy_cache/`, `.ruff_cache/`, `.coverage`, `htmlcov/`, `nosetests.xml`, `/apps/api/staticfiles/` | Bytecode, virtualenvs, test/lint caches, collected static assets |
| **Next.js, React & Node.js** | `node_modules/`, `.next/`, `/apps/web/out/`, `.turbo/`, `.vercel/`, `.parcel-cache/`, `coverage/`, `*.tsbuildinfo`, `playwright-report/`, `test-results/`, `/apps/web/.auth/` | Dependencies, build/cache outputs, TypeScript incremental build info, Playwright artifacts |
| **Environment & Secrets** | `.env`, `.env.*`, `*.env`, `.env.local`, `.env.development*`, `.env.test*`, `.env.production*`, `**/userlist.txt`, `*-credentials.json`, `service-account*.json` | Runtime secrets, PgBouncer `deploy/userlist.txt`, service account keys |
| **Databases & Dumps** | `*.sqlite3`, `*.sqlite3-journal`, `*.sqlite3-wal`, `*.sqlite3-shm`, `/apps/api/db.sqlite3*`, `*.sql`, `*.dump`, `*.bak` | Local SQLite DBs and database backups/dumps |
| **Private Storage & Media** | `/apps/api/data/`, `/apps/api/media/` | `ServerStorageProvider` vaults (`ebook_storage/vault/`, `ebook_storage/simulated_drive/`, `payment_qr_vault/`) and `MEDIA_ROOT` (`covers/`, `temp_pdf_uploads/`, uploaded receipts) |
| **Logs & Temp** | `*.log`, `logs/`, `tmp/`, `temp/`, `.cache/`, `*.pid`, `*.seed` | Runtime logs, PID files, temporary exports |
| **IDE & OS** | `.idea/`, `*.iml`, `.cursor/`, `.vscode/*` (except `settings.json`, `extensions.json`), `*.swp`, `.DS_Store`, `Thumbs.db`, `desktop.ini` | Editor state and OS metadata |
| **Docker Overrides** | `docker-compose.override.yml`, `*.local.yml` | Machine-specific local Compose overrides |

---

## 4. Protected Essential Files

The following essential files and directories were verified to remain trackable:

- **Sanitized Templates:** `.env.example`, `apps/web/.env.example`, `.env.sample`, `.env.template`
- **Dependency Manifests & Lockfiles:** `apps/web/package.json`, `apps/web/package-lock.json`, `apps/api/requirements.txt`, `apps/api/requirements-dev.txt`
- **Source & Migrations:** `apps/web/src/lib/*`, `apps/api/apps/*/migrations/*`, `apps/api/apps/ebooks/*`
- **Static & Brand Assets:** `apps/web/public/*`, `apps/api/assets/fonts/*`, `apps/api/apps/users_auth/assets/brand-logo.png`
- **Deployment & CI/CD:** `deploy/Dockerfile.api`, `deploy/Dockerfile.web`, `deploy/Dockerfile.web.prod`, `deploy/docker-compose.dev.yml`, `deploy/docker-compose.prod.yml`, `deploy/caddy/Caddyfile`, `deploy/pgbouncer.ini`, `.github/workflows/ci.yml`
- **Shared Workspace Config:** `.vscode/settings.json`

---

## 5. Existing Git Tracking Audit

Inspected `git ls-files` (52 tracked files in the repository index) and `git status --ignored --short`:

- **Tracked environment/secret files:** Only `.env.example` is tracked (safe sanitized template).
- **Sensitive/runtime files on disk (untracked & properly ignored):**
  - `.env.production`
  - `apps/web/.env.local`
  - `deploy/userlist.txt`
  - `apps/api/db.sqlite3`
  - `apps/api/data/` (`ebook_storage/vault/`, `ebook_storage/simulated_drive/`, `payment_qr_vault/`)
  - `apps/api/media/` (`covers/`)
  - `apps/api/staticfiles/`
  - `apps/web/node_modules/`, `apps/web/.next/`, `apps/web/tsconfig.tsbuildinfo`
- **Findings:** No actual secrets, SQLite databases, private e-books, payment QR posters, or build artifacts are currently tracked in `git ls-files`.

---

## 6. Validation Results

All checks were executed against `E:/PORASUNA/porasuna.com` after writing `.gitignore`:

1. **`git check-ignore -v` on ignored paths (29/29 matched expected rules):**
   - Python caches, `.venv/`, `.pytest_cache/`, `.mypy_cache/`, `.ruff_cache/`, `.coverage`, `htmlcov/`, `nosetests.xml`, `apps/api/staticfiles/`
   - `apps/web/node_modules/`, `apps/web/.next/`, `apps/web/tsconfig.tsbuildinfo`, `apps/web/out/`
   - `.env`, `.env.local`, `.env.production`, `apps/web/.env.local`, `.env.development.local`, `deploy/userlist.txt`
   - `apps/api/db.sqlite3`, `apps/api/db.sqlite3-journal`, `backup.sql`
   - `apps/api/data/ebook_storage/vault/...`, `apps/api/data/payment_qr_vault/...`, `apps/api/media/covers/...`, `apps/api/media/temp_pdf_uploads/...`
   - `apps/api/logs/app.log`, `docker-compose.override.yml`, `.DS_Store`
2. **`git check-ignore -v` on protected paths (24/24 remain trackable):**
   - `.env.example`, `apps/web/.env.example`, `.env.sample`, `.env.template`
   - `apps/api/apps/commerce/migrations/0001_initial.py`, `apps/api/apps/ebooks/migrations/0001_initial.py`
   - `apps/web/package.json`, `apps/web/package-lock.json`, `apps/api/requirements.txt`, `apps/api/requirements-dev.txt`
   - `deploy/Dockerfile.api`, `deploy/Dockerfile.web.prod`, `deploy/docker-compose.prod.yml`, `deploy/docker-compose.dev.yml`, `deploy/caddy/Caddyfile`, `deploy/pgbouncer.ini`, `.github/workflows/ci.yml`
   - `apps/web/src/lib/api-client.ts`, `apps/web/src/lib/auth-context.tsx`, `apps/web/public/manifest.json`, `apps/api/apps/ebooks/models.py`, `apps/api/assets/fonts/HindSiliguri-Regular.ttf`, `apps/api/apps/users_auth/assets/brand-logo.png`, `.vscode/settings.json`
3. **`git status --ignored --short`:** Confirmed `apps/web/src/lib/` is no longer listed as ignored (`!!`), while `.env.production`, `apps/web/.env.local`, `deploy/userlist.txt`, `apps/api/db.sqlite3`, `apps/api/data/`, `apps/api/media/`, `apps/api/staticfiles/`, `apps/web/node_modules/`, `apps/web/.next/`, and `apps/web/tsconfig.tsbuildinfo` remain properly ignored.
