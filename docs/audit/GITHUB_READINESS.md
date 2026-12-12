# PORASUNA — GitHub Readiness & Source Control Audit (`GITHUB_READINESS.md`)

> **Post-Remediation Check Date:** 2026-12-11 (`Phase I`)  
> **Git Repository Root:** `E:\PORASUNA\porasuna.com` (Branch: `main`, `5` baseline Phase-0 commits `213b45e`..`9708500`)

---

## 1. Repository Readiness Summary (Before vs After Phase C–G)

| Item | Baseline (`Phase B`) | Current State (`Phase I`) | Verification |
| :--- | :---: | :---: | :--- |
| **GitHub Actions CI Location & Paths** | `E:\PORASUNA\.github\workflows\ci.yml` (outside `.git` repo) | **`E:\PORASUNA\porasuna.com\.github\workflows\ci.yml`** created inside `.git` root | Uses Python `3.12`, `apps/api/requirements.txt`, Node `24`, `apps/web/package-lock.json`, `tsc --noEmit`, `npm run lint`, `npm run test:unit`, `npm run build`. *(Outer `E:\PORASUNA\.github\` kept until user approves removal.)* |
| **`.gitignore` Secret & Vault Exclusions** | `.env.production` & `apps/api/data/` (212+ MB) appeared as `??` untracked | **Fixed in `.gitignore`** | Excludes `.env.*` (`!.env.example`), `deploy/userlist.txt`, `apps/api/data/`, `apps/api/media/`, `apps/api/staticfiles/`, `apps/api/db.sqlite3*`, Playwright outputs (`playwright-report/`, `test-results/`, `.auth/`). |
| **`.dockerignore` Build Context Exclusions** | Lacked env/vault/media/git exclusions | **Fixed in `.dockerignore`** | Excludes `**/.env*` (`!**/.env.example`), `**/userlist.txt`, `**/data`, `**/media`, `**/staticfiles`, `**/db.sqlite3*`, `**/.git*`, `.github`, `**/e2e`, `docs`. |
| **Environment Template** | `.env.example` lacked Caddy CIDR & prod Compose DB port note | **Updated `.env.example`** | Contains placeholders only; documents `TRUSTED_PROXY_IPS` Docker bridge CIDR & `DB_HOST=db`/`DB_PORT=5432` for direct prod Compose. |
| **Dependency Lockfiles / Manifests** | `requirements.txt` missing `pypdf`/`reportlab`/Google Drive libs; had unused packages | **Fixed in `requirements.txt` + `requirements-dev.txt`** | `apps/web/package-lock.json` present (`npm ci` ready); runtime & dev Python requirements cleanly separated. |
| **Spurious Untracked Shims** | Untracked `apps/api/core_platform/__init__.py` duplicate dir | **Removed (`Phase F`)** | Imports normalized to `apps.core_platform.*`. |

---

## 2. Current `git status --short` Breakdown (`E:\PORASUNA\porasuna.com`)

- **`14` Modified (`M`) Tracked Files:** `.env.example`, `.gitignore`, `apps/api/apps/commerce/apps.py`, `apps/api/apps/users_auth/{api,apps}.py`, `apps/api/manage.py`, `apps/api/requirements.txt`, `apps/web/{next.config.ts,package.json,tailwind.config.ts,tsconfig.json}`, `apps/web/src/app/{globals.css,layout.tsx,page.tsx}`.
- **`35` Deleted (`D`) Tracked Phase-0 Files:** Pre-pivot scaffolding (`apps/api/core/*`, `apps/api/apps/{academics,analytics,exams,finance,migration,notifications}/*`, legacy root docs `PRD.md`, `architecture.md`, etc., old `docker/*`, `scripts/*`).
- **`73` Untracked (`??`) Clean Source / Config / Docs Entries:** `.dockerignore`, `.github/`, `apps/api/apps/{commerce,core_platform,ebooks,marketing}/*`, `apps/api/apps/users_auth/*`, `apps/api/{assets,config,requirements-dev.txt,templates,workers}/*`, `apps/web/{.eslintrc.json,e2e,next-env.d.ts,package-lock.json,playwright.config.ts,public,src/*,tests}`, `deploy/*`, `docs/*`.
- **Verified Absent from `git status`:** `.env.production`, `apps/web/.env.local`, `apps/api/data/`, `apps/api/media/`, `apps/api/staticfiles/`, `apps/api/db.sqlite3`, `deploy/userlist.txt` (`deploy/` appears as `?? deploy/` in un-staged summary — ensure `.gitignore` ignores `deploy/userlist.txt` before `git add deploy/`!).

---

## 3. Git History Secret Check & Commit Approval Gate

- **History Verification (`213b45e`..`9708500`):** Zero real secrets exist in the 5 committed Phase-0 snapshots.
- **Safety Gate (`PENDING_APPROVAL`):** Per §12/§13 governance, no `git add`, `git commit`, history rewrite, or `git push` has been executed without explicit user authorization. Once approved, stage files inside `porasuna.com` (double-checking `git diff --cached --name-only` confirms `.env*`, `userlist.txt`, `data/`, `media/`, `db.sqlite3*` are excluded), commit, and push.
