# PORASUNA — Development History & Evidence Log (`DEVELOPMENT_HISTORY.md`)

> **Methodology:** Strictly distinguishes **verifiable repository evidence** (Git commits, Django migration chains, existing audit/plan docs) from unverified history. Nothing is fabricated.

---

## 1. What Can Be Verified vs. What Cannot Be Verified

### Verified From Git History (`E:\PORASUNA\porasuna.com`)
Five commits exist in the local Git repository, all committed on **`2026-11-13`**:
1. `213b45e` (`15:28 +06:00`) — `feat(core): initialize PORASUNA monorepo scaffolding (Phase 0)`
2. `1088fa1` (`16:46 +06:00`) — `feat(docs): integrate 7 core critical technical fixes across PRD, Architecture & Plan`
3. `6927a3a` (`16:53 +06:00`) — `feat(frontend-arch): integrate Section 15 (Dynamic-by-Data Frontend Architecture) & PRD Module 16`
4. `7734859` (`17:33 +06:00`) — `fix(arch/prd): resolve all 15 critique points across architecture, PRD, docker and plan`
5. `9708500` (`18:14 +06:00`) — `feat(arch/prd): integrate Sonnet 5.5 architectural critique & innovative business features`

These 5 commits capture the **Wave 1 EdTech LMS documentation & initial scaffolding baseline** (`academics`, `exams`, `finance`, `notifications`, `70-table` specs).

### Verified From Uncommitted Working Tree & Django Migration Sequence (`2026-11-14` – `2026-12-11`)
Following commit `9708500`, development continued in the working tree across multiple evolutionary waves (reflected in `git status` deletions `D`, modifications `M`, untracked additions `??`, docs timestamps, and `35` Django migrations):
1. **Wave 2 — E-Book Pivot (`PRD.md`, `architecture.md`, `database.md`, `api-spec.md`, `0001_initial` migrations):** Deleted pre-pivot `academics`, `exams`, `finance`, `notifications` apps (`35` deletions tracked in git) and built the `5`-app monorepo (`core_platform`, `users_auth`, `ebooks`, `commerce`, `marketing`) + Next.js 15 catalog/reader storefront (`CanvasReader`, `HtmlReader`, dual storage `server_local` + `google_drive`).
2. **Wave 3 — Combos, Study Reader & CMS Growth (`ebooks 0002..0010`):** Added `EBookCombo`, free books, sample page specs, `EBookBookmark`, `EBookStudyNote`, `DailyReadingActivity`, `UserReaderPreference`, bilingual Edge TTS + Hybrid AI/local reader modes, AES-256-GCM `/cipher-stream` + IndexedDB offline vault, and `PlatformSetting` dynamic CMS editors (`dashboard/frontend/*`).
3. **Wave 4 — Affiliates & Manual MFS Expansion (`commerce 0002..0006`, `coupon_referral_commission_plan.md`):** Implemented `ReferralPartner`, `ReferralClick`, `UserReferralAttribution`, `CommissionRecord`, `CommissionAdjustment`, `PartnerPayout`, and Personal/Merchant bKash & Nagad receiving-account period & QR poster management (`01570263959` helpline isolation).
4. **Wave 5 — Auth Hardening & Financial/Gateway Audit Remediation (`Dec 7 – Dec 11, 2026`, `users_auth 0002..0006`, `commerce 0007..0011`):**
   - Split `users_auth/api.py` into 8 modular sub-routers, added 17-capability RBAC matrix, fixed JWT `expected_type="access"`, CSRF mutating checks, OTP-gated registration, refresh rotation reuse detection, OAuth audience verification, and removed URL admin-preview bypass.
   - Executed multi-phase Payment System Remediation (`implementation_plan.md`): fixed dashboard confirmation modal state/close lifecycle, enlarged responsive QR UI + Cart/Combo checkout UX, added `AdaptiveNavbar`, implemented 4-digit double-entry ledger (`Account`, `FinancialPeriod`, `JournalEntry`, `JournalLine`), CSV settlement reconciliation (`SettlementBatch`, `SettlementStatementRow`), pre-checkout fraud scoring (`RiskAlert`), multi-currency FX snapshots (`currency.py`), and pluggable `GatewayRegistry`.

### Cannot Be Verified From Repo History
- Exact individual commit timestamps and author history between commit `9708500` and `2026-12-11` (all post-pivot application work sits uncommitted in the working tree).
- Origin or exact prior requirements for **Digital & Smart Meter** (no commits, branches, or source files document its omission).
- External production database contents or Coolify server deployment logs.
