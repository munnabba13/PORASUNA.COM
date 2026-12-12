# PORASUNA — Frontend Architecture (`FRONTEND_ARCHITECTURE.md`)

> **Framework:** Next.js `^15.1.0` (App Router, `output: "standalone"`) + React `^19.0.0` + TypeScript `^5.7.2` + Tailwind CSS `^3.4.16`  
> **UI Icons & Utilities:** `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`  
> **Total Inspected Files:** `78` App Router `.tsx` pages/layouts (`src/app/`) + `102` shared components, hooks, and libs (`src/components/`, `src/hooks/`, `src/lib/`)

---

## 1. Root Shell & Global Context Provider Stack (`src/app/layout.tsx`)

The root layout loads Bengali-friendly typography (`Hind Siliguri` weights `400, 500, 600, 700` via Google Fonts, `lang="bn"`) and wraps the entire tree in four nested client context providers:

```mermaid
flowchart TD
    Root["RootLayout (src/app/layout.tsx)"] --> Lang["LanguageProvider (bn / en switcher)"]
    Lang --> Settings["PlatformSettingsProvider\n(Fetches GET /api/v1/public/settings)"]
    Settings --> Auth["AuthProvider\n(Tokens, /auth/me hydration, cross-tab sync, logout)"]
    Auth --> Owned["PurchasedBooksProvider\n(Customer active BookEntitlement lookup)"]
    Owned --> Shell["Sticky Header + ReferralTracker + <main> + Footer + WhatsAppButton"]
```

- **PWA & Static Assets (`public/`):** `manifest.json`, `sw.js`, PNG app icons (`192x192`, `512x512`, `apple-touch-icon`), and vendored Mozilla `pdfjs/` (`187` files) ensuring PDF worker execution with zero unverified CDN dependency during runtime.
- **Edge Next.js Middleware (`src/middleware.ts`):** Matches `/dashboard/:path*` and checks presence cookie `porasuna_logged_in === "1"`, redirecting anonymous browsers cleanly to `/login?redirect=...`. Full RBAC capabilities & JWT verification happen inside backend Django Ninja endpoints and dashboard layout guards.

---

## 2. Typed REST Client & Auth Token Lifecycle (`src/lib/api-client.ts` & `auth-storage.ts`)

`PorasunaApiClient` (`apiFetch`) standardizes every frontend-to-backend HTTP call:
1. **Dynamic Base URL:** Resolves `process.env.NEXT_PUBLIC_API_URL` (default `http://localhost:8000/api/v1` in host dev; `/api/v1` via Caddy in prod).
2. **Automatic Headers:** Sets `Accept: application/json`, `Content-Type: application/json` (omitted cleanly for `FormData` uploads), `X-Request-Id`, `Authorization: Bearer <token>`, optional `X-Device-Fingerprint`, and automatic UUID `Idempotency-Key` generation on mutating requests to `/checkout`, `/orders`, `/payments`, `/finance`, `/coupons/apply`, `/pay/req`, `/admin/orders`, `/admin/payments`, `/admin/refunds`, `/admin/payouts`, `/admin/commissions`, `/admin/finance`.
3. **Singleton Refresh Lock (`Bug F fix`):** When multiple concurrent calls receive HTTP `401` (excluding auth challenge endpoints like `/auth/login`, `/auth/register`, `/auth/otp/*`, `/auth/forgot-password`), a single shared `refreshPromise` calls `POST /api/v1/auth/refresh`, updates tokens, and retries queued requests sequentially without thundering-herd token invalidation.
4. **Remember Me Storage Split (`auth-storage.ts`):** Honors `remember_me=false` by keeping tokens in `sessionStorage` instead of persistent `localStorage` (verified in `e2e/auth.spec.ts`).

---

## 3. Adaptive Navbar Architecture (`src/components/layout/Header.tsx` & `useAdaptiveNavbar.ts`)

Implemented to prevent header link collisions and right-boundary overflow across desktop, laptop, tablet, and mobile viewports in both authenticated and anonymous states:
- **Measurements:** Uses `ResizeObserver` on the header container + measured link widths (`useAdaptiveNavbar`) rather than relying solely on static breakpoints.
- **Progressive Compression:** Dynamically transitions across density tiers (`NAV_DENSITIES` / `NAV_DENSITY_STYLES`), tightening gap & horizontal padding within readable limits before hiding overflow.
- **Overflow Menu (`NavMoreMenu.tsx`):** Automatically shifts lower-priority links into an accessible `"More"` dropdown when container space stays constrained, restoring items seamlessly on widen, and switching to a touch-friendly drawer on mobile viewports.

---

## 4. Protected Multi-Format Reader & Offline Vault Subsystem (`src/components/reader/` & `src/lib/offline-vault.ts`)

```mermaid
flowchart LR
    Page["/read/[id] (ReaderPageClient.tsx)"] --> Offline{Offline Vault Saved?}
    Offline -->|Playing Offline| IDB["IndexedDB (porasuna_offline_vault)\nPBKDF2 100k SHA-256 -> AES-GCM"]
    Offline -->|Online Stream| Tok["GET /ebooks/{id}/read-token\n-> 900s token + cipher_key_b64"]
    Tok --> CStream["GET /ebooks/{id}/cipher-stream\n-> WebCrypto AES-256-GCM Decrypt"]
    IDB & CStream --> Fmt{fileFormat}
    Fmt -->|pdf| Canvas["CanvasReader (Mozilla PDF.js HTML5 Canvas)"]
    Fmt -->|html| Html["HtmlReader (Paged.js Sandboxed Iframe)"]
    Canvas & Html --> Shield["useReaderDrmShield + DrmPrivacyCurtain\n(CSS <1ms + React Screen Blackout)"]
    Canvas & Html --> Sync["useReadingProgress (Debounced Server Sync)\n+ StudyNotes / Bookmarks / AudioTtsBar"]
```

- **Zero Visual Overlay Watermark (`ReaderWatermarkOverlay.tsx`):** Returns `null` cleanly per target watermark-free product policy.
- **Audit Note (`reader-auth.ts`):** Keep verifying that `isAdminPreview` is never trusted without backend `is_staff`/`is_superuser` checks (backend `_verify_stream_request_token` and `generate_read_token` enforce server-side checks).

---

## 5. Commerce, Combo Checkout & Admin Dashboard Architecture

- **Public Storefront Commerce (`src/app/cart/`, `src/app/combos/[slug]/`, `src/lib/payment-config.ts`):**
  - Reads dynamic `payment_gateways_config` cleanly via `payment-config.ts` (`resolvePreferredMethod`, `getAvailableManualProviders`, `getReceivingNumberForProvider`, `getQrPosterForProvider`).
  - Strictly isolates Personal bKash, bKash Merchant, Personal Nagad, and Nagad Merchant channels, displays enlarged scannable QR cards (`object-fit: contain`), separates support helpline `01570263959`, normalizes BD mobile + TrxID inputs, and aligns container widths with the Adaptive Header.
- **Admin Operations Studio (`src/app/dashboard/`):**
  - Modular admin sub-pages across `ebooks/`, `combos/`, `orders/`, `orders/manual-payments/`, `orders/coupons/`, `commissions/`, `finance/`, `frontend/*` (overview, hero, payments, ebooks, announcements, stats, footer), `marketing/`, `storage/`, `system/`, and `users/*` (devices, otp, resets, roles, sessions, staff).
  - Confirmation modals for MFS receiving-account activation/reactivation await API promises before closing, preserve inputs on failure, prevent double submission, and refresh server configuration state.
