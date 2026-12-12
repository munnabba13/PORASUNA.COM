# PORASUNA — Architectural Build & Dependency Sequence (`DEVELOPMENT_SEQUENCE.md`)

> **Purpose:** Optimal technical build order derived from live foreign keys (`DATABASE_SCHEMA.md`) and AST import edges (`MODULE_DEPENDENCY_MAP.md`) so an independent team never encounters circular dependency or migration deadlocks.

---

## Recommended Clean-Room Implementation Sequence

```mermaid
flowchart LR
    S1["1. Monorepo & Settings Foundation"] --> S2["2. core_platform\nEnvelopes, Exceptions, Storage, Tokens"]
    S2 --> S3["3. users_auth\nCustom User, Roles, Devices, OTP, RBAC"]
    S3 --> S4["4. ebooks\nCatalog, Combos, Dual Storage, DRM Cipher, Progress"]
    S4 --> S5["5. commerce\nOrders, MFS/QR, Gateways, Ledger, Recon, Fraud, Referrals"]
    S5 --> S6["6. marketing & workers\nMeta CAPI/GA4 & ARQ Queues"]
    S6 --> S7["7. apps/web Next.js 15\nAdaptive Layout, Auth, Storefront, Reader, Admin Studio"]
    S7 --> S8["8. QA & Deploy\nTests, Caddy HTTP/3, Docker Compose"]
```

### Critical Ordering Rules From Code Dependencies
1. **`users_auth.User` + `core_platform` Must Co-Exist at Step 1–2:** Nearly every table in `ebooks`, `commerce`, and `marketing` declares a foreign key to `settings.AUTH_USER_MODEL = 'users_auth.User'`. Initialize `users_auth.0001_initial` immediately after `core_platform` exceptions/tokens utilities exist.
2. **`ebooks` Must Precede `commerce`:** `commerce.OrderItem.ebook`, `Order.combo`, and `Coupon.applicable_{ebooks,combos,categories}` all reference `ebooks` models directly via Django FKs/M2Ms (`commerce/models.py`).
3. **Resolving Upward Coupling Safely:** `core_platform/api.py` & `cms_settings.py` call `users_auth` guards & lazy `ebooks`/`commerce` counters at request time; during clean-room implementation, create `core_platform` core utilities (`models`, `exceptions`, `envelopes`, `middleware`, `storage`, `tokens`) before `users_auth`, and wire `core_platform/api.py` admin CMS routes after `users_auth`, `ebooks`, and `commerce` exist.
4. **Workers & Marketing Last in Backend:** `marketing` depends on `commerce.Order`; `workers/{high_priority,bulk_evaluation}.py` invoke tasks inside `core_platform`, `users_auth`, and `commerce`.
5. **Digital & Smart Meter Addition:** Once clarified by the Product Owner, add as a clean new app (`apps/meters`) depending on `users_auth` and `commerce` without breaking existing e-book tables.
