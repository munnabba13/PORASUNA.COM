# PORASUNA — Code Redundancy, Dead Code & Cleanup Report (`CODE_REDUNDANCY_REPORT.md`)

> **Verification Standard:** Every item was verified against AST imports, call sites, Django/Next.js routing, and automated tests (`Phases C–H`). No active business features or user assets were removed.

---

## 1. Confirmed Dead / Shadowed / Duplicate Code

| ID | Severity | Location | Finding | Verification & Resolution Status |
| :--- | :---: | :--- | :--- | :--- |
| `RED-001` | `P1` | `apps/api/apps/ebooks/api.py:271-299` vs `L1132` | Duplicate `_read_ebook_file_bytes` function definition shadowed first definition & broke `sample_pages_spec` PDF slicing. | **FIXED (`Phase C`):** Removed shadowed definition; unpacked 4-tuple cleanly at sample stream caller; verified in `ebooks.tests`. |
| `RED-002` | `P2` | `apps/api/apps/core_platform/management/commands/{apply_db_objects.py, seed_master_data.py}` | Broken Phase-0 pre-pivot management commands importing deleted `apps.finance`/`apps.cms` and non-existent `schema.sql`. | **PENDING_APPROVAL:** Preserved as documented in `docs/RUNBOOK.md:28` pending explicit user sign-off to delete legacy files. |
| `RED-003` | `P2` | `apps/api/apps/core_platform/qr.py` (107L) | Unused hash SVG grid generator for deprecated LMS certificates (`0` callers). | **PENDING_APPROVAL:** Preserved untouched pending user approval to remove legacy files. |
| `RED-004` | `P2` | `apps/api/core_platform/__init__.py` & `middleware.py` / `tests.py` | Untracked legacy root namespace proxy aliasing `core_platform` -> `apps.core_platform`. | **FIXED (`Phase F`):** Normalized imports in `apps/core_platform/{middleware.py,tests.py}` directly to `apps.core_platform.*` and removed untracked `apps/api/core_platform/` proxy directory (`manage.py check` & tests pass). |
| `RED-005` | `P3` | `apps/api/apps/commerce/api.py:15,25-26` | Duplicate `transaction` import on L15 and duplicate `from apps.core_platform.outbox import publish_outbox_event` on L25-26. | **FIXED (`Phase D`):** Consolidated duplicate imports cleanly. |
| `RED-006` | `P3` | `apps/api/apps/commerce/{api.py,admin.py}` | `RefundAdmin.save_model` bypassed partial refund logic, receipt updates, commission partial reversal, and GL journal entry; live bKash calls ran inside `atomic()`. | **FIXED (`Phase D`):** Aligned `RefundAdmin.save_model` (`approved_by_id` guard + `atomic()` + receipts + commission reversal + GL posting) and unified lock-safe live bKash refund pattern across `services.py` & `api.py`. |

---

## 2. Unused Dependencies & Bloated Container Packages

| ID | Severity | Location | Finding | Resolution Status |
| :--- | :---: | :--- | :--- | :--- |
| `RED-007` | `P2` | `apps/api/requirements.txt` & `deploy/Dockerfile.api` | Unused libraries in `requirements.txt`: `weasyprint`, `pyjwt`, `httpx`, `requests`, `boto3`, `django-storages`, `dj-database-url`, `pydantic-settings`. Missing used libraries: `pypdf`, `reportlab`, `google-api-python-client`, `google-auth`. Meanwhile `Dockerfile.api` installed GTK/Cairo/Pango Debian libs for unused `weasyprint` and shipped `build-essential` in runtime layer. | **FIXED (`Phase F` & `Phase G`):** Removed 8 unused packages, added 4 missing used runtime packages to `requirements.txt`, switched `Dockerfile.api` to two-stage wheel build dropping GTK/Cairo/Pango & C compilers from runtime layer. |
| `RED-008` | `P3` | `apps/api/requirements.txt` & `requirements-dev.txt` | Test/lint packages (`pytest*`, `ruff`, `black`) unnecessarily installed into production container image. | **FIXED (`Phase F`):** Moved dev/lint/test tools to `apps/api/requirements-dev.txt` referencing `-r requirements.txt`. |

---

## 3. Obsolete Infrastructure, Config & Frontend Artifacts

| ID | Severity | Location | Finding | Resolution Status |
| :--- | :---: | :--- | :--- | :--- |
| `RED-009` | `P2` | `docs/docker-compose.prod.yml` | Superseded pre-pivot Compose file duplicating `deploy/docker-compose.prod.yml`. | **PENDING_APPROVAL:** Preserved for historical reference pending approval to archive/remove. |
| `RED-010` | `P2` | `apps/web/src/app/pay/req/[token]/page.tsx` & `apps/web/src/app/verify/[id]/page.tsx` | Orphaned pre-pivot LMS routes calling nonexistent APIs. | **PENDING_APPROVAL:** Preserved untouched pending user decision on removal vs deprecation notice. |
| `RED-011` | `P3` | `apps/web/next.config.ts:6-8` | `eslint: { ignoreDuringBuilds: true }` suppressed ESLint error checks during `npm run build`. | **FIXED (`Phase F` & `Phase H`):** Set `ignoreDuringBuilds: false`; verified `npm run build` succeeds with `0` ESLint errors. |
| `RED-012` | `P3` | `deploy/{docker-compose.prod.yml,docker-compose.dev.yml}` | Obsolete top-level `version: '3.9'` attribute emitting Docker Compose v2 warnings. | **FIXED (`Phase G`):** Removed obsolete `version:` header from both Compose files. |
