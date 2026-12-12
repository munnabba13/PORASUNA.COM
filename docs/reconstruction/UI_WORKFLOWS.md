# PORASUNA — Frontend UI Workflows (`UI_WORKFLOWS.md`)

> **Scope:** Client-side state machines, form validation, loading/error states, modals, and responsive UI interactions verified across `apps/web/src/`.

---

## 1. Storefront Discovery, Adaptive Header & Language Switching

1. **Bootstrap & Announcement Banner:** `PlatformSettingsProvider` fetches `/api/v1/public/settings`. `Header.tsx` renders active scheduled/queued announcement notices (`getActiveNotices`) with dismissal state cached by notice signature in `localStorage`.
2. **Dynamic Adaptive Navigation:** `useAdaptiveNavbar` runs `ResizeObserver` on container boundaries; links compress spacing gracefully and move overflowing items into `NavMoreMenu` dropdown instead of breaking container boundaries or causing horizontal page scroll.
3. **Bilingual Switching (`LanguageProvider`):** Header toggles `bn` <-> `en` immediately with inline toast indicator (`langToast`).

---

## 2. Authentication, OTP Modal, Remember Me & Device Swap UI

1. **Login Flow (`/login` -> `LoginForm`):**
   - Toggles between **Password** and **OTP** tabs (OTP tab respects live `/api/v1/auth/otp/status` flags).
   - Password input supports show/hide toggle (`aria-label`).
   - Checkbox **মনে রাখুন (Remember me)** controls storage backend (`localStorage` vs `sessionStorage` via `auth-storage.ts`) while optionally remembering identifier only.
   - `409 DEVICE_LIMIT_EXCEEDED` triggers `DeviceSwapModal`, displaying currently active devices (`slot_number`, `device_name`, `device_type`, `last_active_at`) and submitting `POST /auth/device-challenge/swap` with `pending_login_token`.
2. **Registration & Password Recovery (`/register`, `/forgot-password`, `/verify-reset-otp`, `/reset-password`):**
   - Client validates email/BD mobile (`01XXXXXXXXX`) and password confirmation; opens `OTPModal` with countdown timer + resend cooldown; password reset completes cleanly via single-use reset token and clears stale sessions.

---

## 3. Cart, Combo Purchase, Coupon Box & Responsive Payment UI (`/cart`, `/combos/[slug]`)

1. **Balanced Two-Column Desktop / Single-Column Mobile Layout:**
   - **Desktop:** Left column renders selected e-books / combo details, thumbnails, regular vs sale prices, and removal actions; right column houses sticky Order Summary, Coupon Input Box (present on both Cart and Combo pages), Subtotal/Discount/Payable totals, Payment Method Selector, and checkout submit CTA aligned cleanly to the main header container width.
   - **Mobile (`360px`–`768px`):** Stacks cleanly into a zero-overflow vertical flow with touch-sized payment method buttons, copyable receiving numbers, and responsive sender/TrxID inputs.
2. **Channel-Isolated Manual MFS & QR Poster Modal (`payment-config.ts`):**
   - Selecting `manual_bkash`, `merchant_bkash`, `manual_nagad`, or `merchant_nagad` dynamically swaps:
     - Active channel badge (`Personal Send Money` vs `Merchant Make Payment`)
     - Exact receiving number (`getReceivingNumberForProvider`) with 1-click Copy button
     - Enlarged responsive QR card (`object-fit: contain`, padded white framing, tap-to-zoom preview modal; hidden cleanly if disabled or missing URL via `getQrPosterForProvider`)
     - Separate clickable Helpline Banner (`tel:01570263959`)
     - Input normalization (`01XXXXXXXXX`, uppercase trimmed TrxID) + double-submit disabled lock during request execution.
3. **bKash Redirect Return (`/pay/callback`):** Displays loading spinner while backend executes S2S verification, then routes to Library/Orders with status feedback.

---

## 4. Digital Reader Workspace UI (`/read/[id]`, `CanvasReader.tsx`, `HtmlReader.tsx`)

1. **Format Detection & Hydration:** `ReaderPageClient` checks URL mode, optional offline vault copy (`useOfflineBookVault`), and `/read-token` -> chooses `CanvasReader` (PDF) or `HtmlReader` (HTML).
2. **Reading Tools & Personalization (`ReaderHeaderBar`, `ReaderFooterBar`, `ReaderSettingsSheet`):**
   - 5 Reading Themes (`dark`, `sepia`, `ash`, `sage`, `light`) + eye-care amber warmth overlay (`ReaderEyeCareOverlay`), zoom (`scale` + fit-width auto-calculated on `<768px` screens), page layout modes, TOC drawer (`TocDrawer`), page thumbnails drawer (`PageThumbnailsDrawer`), study bookmarks & notes drawers (`StudySearchDrawer`, `StudyNotesDrawer`), freehand rough-pen scratchpad (`RoughPenCanvas`), and bilingual TTS playback + Teacher/Dialogue/Revision modes (`AudioTtsBar`).
   - HUD auto-hide / tap-to-toggle with swipe left/right mobile pagination.
3. **DRM Shield & Privacy Curtain (`useReaderDrmShield` + `DrmPrivacyCurtain`):**
   - Always-mounted `#porasuna-drm-curtain` black screen activates instantaneously via `body.drm-blackout-active` CSS (`<1ms`) + React state on focus loss, visibility change, print/copy/devtool/screenshot shortcuts, and 3-finger touch gestures.
   - **Watermark UI:** `ReaderWatermarkOverlay` renders `null` (strictly clean canvas/DOM per watermark-free product standard).
4. **Offline Encrypted Vault Toggle:** Saves/removes book payload in browser IndexedDB encrypted with PBKDF2-derived AES-GCM key; switches seamlessly to offline playback when disconnected.

---

## 5. Admin Operations & Payment Control Flows (`/dashboard/**`)

1. **Sidebar & Layout Shell (`/dashboard/layout.tsx`):** Collapsible grouped admin navigation (E-Books/Combos, Orders/Coupons/Manual Verification, Finance/Accounting/Recon/Receiving Numbers, Referrals/Commissions, Marketing/Analytics, Users/Devices/Sessions/OTP/Roles, Frontend CMS/Payments/QR).
2. **Payment Gateway & QR Management (`/dashboard/frontend/payments`):**
   - Separate configuration cards for bKash Gateway, Nagad Gateway, Manual/Merchant MFS toggle switches, Receiving Account forms, and the 4 isolated QR Poster Upload/Replace/Toggle/Delete cards (`Personal bKash`, `bKash Merchant`, `Personal Nagad`, `Nagad Merchant`) + QR Upload Audit History.
   - **Confirmation Modals (Activate & Confirm / Reactivate Number):**
     - Clicking confirm sets loading spinner & disables button (preventing duplicate submissions), awaits backend response, and **only on HTTP success** closes the dialog automatically, fires toast notification, and refreshes the active server numbers/status immediately without page reload. On API failure, dialog stays open showing the error message and retaining user input for retry.
3. **Manual Payment Queue & Financial Dashboards:** Split status filtering (`PENDING`, `SUBMITTED`, `PROCESSING`, `COMPLETED`, `REJECTED`, `CANCELLED`), CSV exports, settlement statement importer, and audit log filtering across responsive admin tables.
