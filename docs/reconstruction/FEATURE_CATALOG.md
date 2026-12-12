# PORASUNA — Complete Feature Catalog (`FEATURE_CATALOG.md`)

> **Document Purpose:** Exhaustive inventory of every implemented feature across the live `E:\PORASUNA` codebase, plus explicit status tracking for the authoritative **Digital & Smart Meter** pillar and excluded LMS items.  
> **Codebase Totals Covered:** `5` Django apps, `50` models, `353` REST endpoints, `78` App Router pages/layouts, `102` shared UI components/hooks/libs.

---

## Domain Index

1. **Domain M: Digital & Smart Meter** (`FEAT-MTR-01` — Not Implemented / Pending PO Clarification)
2. **Domain C1: Book Catalog & Combo Bundles** (`FEAT-CAT-01` .. `FEAT-CAT-04`)
3. **Domain C2: Dual Storage, DRM & Secure Digital Reader** (`FEAT-DRM-01` .. `FEAT-DRM-06`)
4. **Domain I: Identity, Authentication, RBAC & Smart Device Lock** (`FEAT-IAM-01` .. `FEAT-IAM-05`)
5. **Domain O: Cart, Coupons, Checkout, Gateways, Manual MFS & QR Management** (`FEAT-COM-01` .. `FEAT-COM-07`)
6. **Domain A: Refunds, Affiliate Commissions, Double-Entry Accounting & Reconciliation** (`FEAT-FIN-01` .. `FEAT-FIN-05`)
7. **Domain P: Storefront CMS, Outbox, Audit Logs & Server-Side Marketing Attribution** (`FEAT-PLT-01` .. `FEAT-PLT-03`)

---

## Domain M: Digital & Smart Meter

### `FEAT-MTR-01` — Digital & Smart Meter Integration & Commerce Flows
- **Feature ID:** `FEAT-MTR-01`
- **Feature Name:** Digital & Smart Meter Domain
- **Module:** `Not Implemented` (Authoritative product pillar)
- **Purpose:** Digital & smart meter functionality paired with book-selling e-commerce under PORASUNA's authoritative product scope.
- **User Types:** `Requires Product Owner Clarification` (Administrators, Customers, Meter Technicians — unverified)
- **Entry Point:** `Not Found`
- **Frontend Components:** `Not Found` (`0` routes/components in `apps/web/src/`)
- **Backend Components:** `Not Found` (`0` apps/modules in `apps/api/apps/`)
- **API Endpoints:** `None`
- **Database Models:** `None`
- **Required Inputs / Validation Rules / Business Logic:** `Unknown — Requires Product Owner Clarification`
- **Execution Sequence / Database Operations / External Dependencies / Output / Error Handling / Permissions:** `Not Implemented`
- **Related Features:** Storefront & Checkout (potential future product linkage)
- **Current Implementation Status:** **Not Implemented** (Exhaustive workspace scan across Python, TypeScript, SQL, Docker, and Markdown files verified zero meter models, APIs, UI routes, or hardware telemetry adapters; `"meter"` occurs only in password-strength meter docs and substring `"parameter"`.)
- **Test Coverage:** `None`
- **Known Limitations:** Cannot be reconstructed from code; see [`DIGITAL_SMART_METER.md`](./DIGITAL_SMART_METER.md).
- **Source Code References:** Verified absent across `apps/api/apps/` and `apps/web/src/`.

---

## Domain C1: Book Catalog & Combo Bundles

### `FEAT-CAT-01` — Public E-Book Storefront, Search, Category & Author Catalog
- **Feature ID:** `FEAT-CAT-01`
- **Feature Name:** Public E-Book Storefront & Multi-Facet Filtering
- **Module:** `apps/ebooks`, `apps/web/src/app/ebooks/`
- **Purpose:** Allows visitors and customers to browse, search, filter, and inspect published e-books by class/category, author, price, sale status, and tags without exposing protected file locations.
- **User Types:** Visitor, Customer, Admin
- **Entry Point:** `/`, `/ebooks`, `/ebooks/[slug]`
- **Frontend Components:** `apps/web/src/app/page.tsx`, `apps/web/src/app/ebooks/page.tsx`, `apps/web/src/app/ebooks/[slug]/page.tsx`, `apps/web/src/components/ebooks/*`, `apps/web/src/components/home/*`
- **Backend Components:** `apps/api/apps/ebooks/api.py` (catalog routes), `apps/api/apps/core_platform/media.py` (`resolve_media_url`)
- **API Endpoints:** `GET /api/v1/categories`, `GET /api/v1/authors`, `GET /api/v1/ebooks`, `GET /api/v1/ebooks/{ebook_id_or_slug}`, plus admin CRUD under `/api/v1/admin/categories*`, `/api/v1/admin/authors*`, `/api/v1/admin/ebooks*`
- **Database Models:** `EBookCategory`, `EBookAuthor`, `EBook`
- **Required Inputs:** Optional query parameters (`search`, `category`, `author`, `is_featured`, `page`, `page_size`); admin payloads include title, slug, prices, descriptions, status (`DRAFT`, `PUBLISHED`, `ARCHIVED`).
- **Validation Rules:** Monetary fields strictly `DecimalField(max_digits=14, decimal_places=2)`; public queries restrict `status="PUBLISHED"`; slugs must be unique (`EBookCategory`, `EBookAuthor`, `EBook`).
- **Business Logic:** Effective price resolves `sale_price` (if `0 < sale_price < price` or discounted) over regular `price`; admin cover uploads normalize `/media/covers/...` via `resolve_media_url`.
- **Execution Sequence:** Browser/SSR fetches `/api/v1/public/settings` + `/api/v1/ebooks` -> Django Ninja queries filtered ORM queryset -> returns enveloped paginated book cards -> client links to `/ebooks/[slug]`.
- **Database Operations:** Read-only `SELECT` on `ebooks`, `ebook_categories`, `ebook_authors` for public storefront; transactional `INSERT`/`UPDATE` in admin routes.
- **External Dependencies:** None (covers served locally from `MEDIA_ROOT/covers` or external HTTPS URL).
- **Output:** Enveloped book lists and detail metadata (`id`, `slug`, `title`, `price`, `sale_price`, `cover_image_url`, `total_pages`, `is_downloadable`, `is_free`, `sample_pages_spec`).
- **Error Handling:** `404` `NotFoundException` (`"ই-বুকটি পাওয়া যায়নি।"`) for unpublished/missing slugs.
- **Permissions:** Public `GET`; Admin endpoints guarded by `check_capability(request, "ebooks.view_and_edit")` or `"ebooks.upload_and_delete"`.
- **Related Features:** `FEAT-CAT-02`, `FEAT-DRM-01`, `FEAT-COM-01`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered indirectly in `apps/ebooks/tests.py` and `apps/commerce/tests.py`.
- **Known Limitations:** None notable.
- **Source Code References:** `apps/api/apps/ebooks/models.py`, `apps/api/apps/ebooks/api.py`, `apps/web/src/app/ebooks/page.tsx`, `apps/web/src/app/ebooks/[slug]/page.tsx`.

### `FEAT-CAT-02` — E-Book Combo Bundles & Bundle Checkout Pricing
- **Feature ID:** `FEAT-CAT-02`
- **Feature Name:** Curated E-Book Combo Packages (`EBookCombo`)
- **Module:** `apps/ebooks`, `apps/commerce`, `apps/web/src/app/combos/`
- **Purpose:** Enables bundling multiple published e-books at a package discount price with optional individual cover banner, savings calculation, and coupon compatibility.
- **User Types:** Visitor, Customer, Admin
- **Entry Point:** `/combos`, `/combos/[slug]`, `/dashboard/combos`
- **Frontend Components:** `apps/web/src/app/combos/page.tsx`, `apps/web/src/app/combos/[slug]/page.tsx`, `apps/web/src/app/dashboard/combos/page.tsx`
- **Backend Components:** `EBookCombo` model (`apps/ebooks/models.py`), `apps/ebooks/api.py` combo routes, `apps/commerce/services.py` & `api.py` combo checkout handlers
- **API Endpoints:** `GET /api/v1/combos`, `GET /api/v1/combos/{slug_or_id}`, `GET/POST/PUT/DELETE /api/v1/admin/combos*`, `POST /api/v1/checkout/combo*` (see full paths in `API_ENDPOINT_INVENTORY.md`)
- **Database Models:** `EBookCombo`, `Order` (`combo` FK, `combo_title`), `OrderItem`, `BookEntitlement`
- **Required Inputs:** `title`, `slug`, `combo_price`, list of `ebook_ids`, optional `discount_badge`, `cover_image_url`, `is_active`.
- **Validation Rules:** `combo_price` strictly `NUMERIC(14,2)`; only active combos sellable publicly; coupon applicability rules (`Coupon.applicable_ebooks` / `applicable_combos` / `applicable_categories` M2M) check both combo and constituent books.
- **Business Logic:** Purchasing a combo creates one `Order` (`combo` FK populated) with prorated `OrderItem` rows per included e-book so entitlements grant atomic access to every book inside the bundle and accounting prorates accurately.
- **Execution Sequence:** Customer opens `/combos/[slug]` -> views constituent books & savings -> optionally applies coupon box -> submits bKash/Nagad/Manual payment -> fulfillment unlocks `BookEntitlement` for every book in `combo.ebooks`.
- **Database Operations:** M2M relation `ebook_combos_ebooks`; atomic `Order` + `OrderItem` + `BookEntitlement` creation on completion.
- **External Dependencies:** Same payment gateways as `FEAT-COM-03`/`FEAT-COM-04`.
- **Output:** Combo cards, included book previews, direct combo purchase confirmation.
- **Error Handling:** `400`/`404` on inactive/empty combos or already-owned books.
- **Permissions:** Public browse; authenticated checkout; admin capability `ebooks.view_and_edit`.
- **Related Features:** `FEAT-CAT-01`, `FEAT-COM-02`, `FEAT-COM-03`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Partial in `apps/ebooks/tests.py` / `apps/commerce/tests.py`.
- **Known Limitations:** Recent user feedback UI screenshots showed combo coupon visibility fixes verified on `/combos/[slug]`; checkout parity must be preserved on updates.
- **Source Code References:** `apps/api/apps/ebooks/models.py` (`EBookCombo`), `apps/web/src/app/combos/[slug]/page.tsx`.

---

## Domain C2: Dual Storage, DRM & Secure Digital Reader

### `FEAT-DRM-01` — Dual E-Book Storage Engine (`server_local` & `google_drive`)
- **Feature ID:** `FEAT-DRM-01`
- **Feature Name:** Dual Private Storage Providers (`ServerStorageProvider` & `GoogleDriveProvider`)
- **Module:** `apps/core_platform/storage/`, `apps/ebooks/`
- **Purpose:** Lets admins upload/link paid or sample e-books (`.pdf` or `.html`) into either an isolated local server disk vault (`data/ebook_storage/vault/`) or private Google Drive business folders via Service Account, storing SHA-256 hashes without exposing public storage paths.
- **User Types:** Admin (`ebooks.upload_and_delete`)
- **Entry Point:** `/dashboard/ebooks`, `/dashboard/storage`
- **Frontend Components:** `apps/web/src/app/dashboard/ebooks/**`, `apps/web/src/app/dashboard/storage/page.tsx`
- **Backend Components:** `StorageProvider` ABC (`storage/base.py`), `get_storage_provider` (`storage/factory.py`), `ServerStorageProvider` (`storage/server_storage.py`), `GoogleDriveProvider` (`storage/google_drive.py`)
- **API Endpoints:** `/api/v1/admin/ebooks/{id}/upload`, `/api/v1/admin/storage*`, `/api/v1/admin/ebooks/{id}/files*`
- **Database Models:** `StorageConnection`, `EBookFile` (`storage_provider`, `file_path_or_id`, `file_format`, `file_size_bytes`, `sha256_hash`, `is_sample`)
- **Required Inputs:** Binary file stream or Google Drive file ID, `storage_provider` (`server_local` | `google_drive`), `is_sample` flag.
- **Validation Rules:** `ServerStorageProvider._get_absolute_path` enforces `.resolve().is_relative_to(base_dir)` against path traversal and writes files `0o600`; magic-byte sniffing detects `%PDF-` vs HTML regardless of filename extension (`_detect_content_type_from_bytes`).
- **Business Logic:** Files upload in 64KB `CHUNK_SIZE` blocks; SHA-256 checksum recorded for tamper detection; Drive provider maintains local stream caching when configured.
- **Execution Sequence:** Admin uploads file -> storage provider streams bytes -> computes SHA-256 -> inserts `EBookFile` + `AuditLog` (`EBOOK_UPLOAD`).
- **Database Operations:** Writes `EBookFile`, `StorageConnection`, `AuditLog`.
- **External Dependencies:** `google-api-python-client` / Google Drive v3 OAuth2 Service Account (`GOOGLE_SERVICE_ACCOUNT_FILE` / `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_DRIVE_FOLDER_ID`).
- **Output:** File metadata (`id`, `file_format`, `file_size_bytes`, `sha256_hash`, `storage_provider`).
- **Error Handling:** `ValueError` on path traversal; `404`/`500` on missing remote Drive file or unreadable local vault file.
- **Permissions:** Admin only (`ebooks.upload_and_delete`).
- **Related Features:** `FEAT-DRM-02`, `FEAT-DRM-03`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Tested in `apps/ebooks/tests.py`.
- **Known Limitations:** Cloudflare R2 exists only in legacy docs/env stubs (`R2_*`), not registered in `storage/factory.py` (`server_local` and `google_drive` are the sole active storage drivers).
- **Source Code References:** `apps/api/apps/core_platform/storage/{base,factory,server_storage,google_drive}.py`, `apps/api/apps/ebooks/api.py`.

### `FEAT-DRM-02` — Ephemeral Session Tokens, AES-256-GCM `/cipher-stream` & HTTP 206 Streaming
- **Feature ID:** `FEAT-DRM-02`
- **Feature Name:** Fingerprint-Bound DRM Content Delivery Pipeline
- **Module:** `apps/ebooks`, `apps/web/src/components/reader/`
- **Purpose:** Delivers protected e-book bytes only after entitlement, active-session, and device verification, encrypting payloads per-session (`AES-256-GCM`) for in-memory WebCrypto decryption with zero persistent plain URLs.
- **User Types:** Customer (entitled / free book), Admin Preview (`is_admin_preview`), Visitor (public sample only via `/sample-stream`)
- **Entry Point:** `/read/[id]`, `/ebooks/[slug]` (sample modal)
- **Frontend Components:** `apps/web/src/components/reader/reader-drm.ts`, `CanvasReader.tsx`, `HtmlReader.tsx`, `reader-download.ts`, `apps/web/src/lib/offline-vault.ts`
- **Backend Components:** `apps/api/apps/ebooks/api.py` (`generate_read_token`, `_issue_reader_session_token`, `_verify_stream_request_token`, `read_stream`, `cipher_stream_endpoint`, `sample_stream_endpoint`), `apps/api/apps/ebooks/crypto_drm.py` (`derive_session_cipher_key`, `build_encrypted_envelope`)
- **API Endpoints:** `GET /api/v1/ebooks/{id}/read-token`, `GET /api/v1/ebooks/{id}/read-stream`, `GET /api/v1/ebooks/{id}/cipher-stream`, `GET /api/v1/ebooks/{id}/sample-stream`
- **Database Models:** `EBook`, `EBookFile`, `BookEntitlement`, `UserDevice`, `UserSession`
- **Required Inputs:** Authenticated JWT + `X-Device-Fingerprint` header; query `token` and optional `download=true` on stream endpoints.
- **Validation Rules:** 900-second (`15m`) HMAC-SHA256 `reader_stream` token scoped to `sub`, `eid`, `fid`, `jti`, `k_nonce`, `fp`, `is_download_allowed`, `is_admin_preview`; `cipher-stream` checks AAD `ebook_id:file_id:device_fingerprint`.
- **Business Logic:** `_verify_stream_request_token` rejects mismatches in device fingerprint (`fp`), token type (`reader_stream`), or missing entitlements; free books (`is_free` or `price <= 0`) & admin previews bypass paid purchase checks cleanly; `download=true` succeeds only if `ebook.is_downloadable` or `entitlement.is_download_allowed` or admin preview is true.
- **Execution Sequence:** `acquireReaderSession` GETs `/read-token` -> receives `{token, stream_url, cipher_stream_url, cipher_key_b64, device_fingerprint}` -> `fetchDecryptedBookBytes` GETs `/cipher-stream` -> `decryptServerCipherEnvelope` decrypts in browser memory via `crypto.subtle` -> passes `Uint8Array` / HTML string directly into PDF.js or sandboxed iframe (`read-stream` used as HTTP 206 fallback).
- **Database Operations:** Reads `EBook`, `EBookFile`, `BookEntitlement`, `UserDevice`.
- **External Dependencies:** Browser WebCrypto API (`AES-GCM`), Python `cryptography` (with `_PureAES256GCM` fallback).
- **Output:** Encrypted envelope JSON `{iv_b64, aad_b64, payload_b64, file_format, sha256_hash}` or `StreamingHttpResponse` / `206 Partial Content`.
- **Error Handling:** `403` `HttpResponseForbidden` on fingerprint/token/download violations; Bengali error card HTML/JSON on storage fetch failures.
- **Permissions:** Entitled owners, free-book users, admins (`is_staff`/`is_superuser` checked server-side), plus unauthenticated sample slices.
- **Related Features:** `FEAT-DRM-03`, `FEAT-DRM-04`, `FEAT-IAM-02`
- **Current Implementation Status:** **Complete / Live (with Client Admin-Preview Gap noted in `reader-auth.ts`)**
- **Test Coverage:** Covered in `apps/ebooks/tests.py`.
- **Known Limitations:** Frontend `ReaderWatermarkOverlay.tsx` returns `null`, whereas `crypto_drm.py` still defines legacy `stamp_html_forensic_watermark` & `stamp_pdf_forensic_watermark`; per authoritative product rules, reader & downloads must remain strictly watermark-free.
- **Source Code References:** `apps/api/apps/ebooks/crypto_drm.py`, `apps/api/apps/ebooks/api.py:795-1380`, `apps/web/src/components/reader/reader-drm.ts`, `apps/web/src/lib/offline-vault.ts`.

### `FEAT-DRM-03` — Multi-Format Reader UI, Privacy Curtain & Offline Vault
- **Feature ID:** `FEAT-DRM-03`
- **Feature Name:** Canvas PDF Reader (`PDF.js`), Paginated HTML Reader (`Paged.js`), Privacy Curtain & IndexedDB Offline Vault
- **Module:** `apps/web/src/components/reader/`, `apps/web/src/hooks/`, `apps/web/src/lib/offline-vault.ts`
- **Purpose:** Renders encrypted PDFs on HTML5 `<canvas>` and rich Bengali/English HTML books in controlled layouts without exposing native browser PDF download/print toolbars, while optionally persisting AES-256-GCM PBKDF2-encrypted copies for offline PWA reading.
- **User Types:** Customer, Visitor (sample), Admin Preview
- **Entry Point:** `/read/[id]`
- **Frontend Components:** `ReaderPageClient.tsx`, `CanvasReader.tsx`, `HtmlReader.tsx`, `PdfPageItem.tsx`, `DrmPrivacyCurtain.tsx`, `ReaderWatermarkOverlay.tsx` (null no-op), `ReaderSettingsSheet.tsx`, `RoughPenCanvas.tsx`
- **Backend Components:** `ReadingProgress`, `EBookBookmark`, `EBookStudyNote`, `DailyReadingActivity`, `UserReaderPreference`
- **API Endpoints:** `/api/v1/ebooks/{id}/progress`, `/api/v1/ebooks/{id}/bookmarks*`, `/api/v1/ebooks/{id}/notes*`, `/api/v1/reader/preferences`, `/api/v1/reading/activity*`
- **Database Models:** `ReadingProgress`, `EBookBookmark`, `EBookStudyNote`, `DailyReadingActivity`, `UserReaderPreference`
- **Required Inputs:** Page updates, scroll ratios, bookmarks/highlights, themes (`dark`, `sepia`, `ash`, `sage`, `light`), font/zoom prefs.
- **Validation Rules:** Clamped zoom/percentage (`0.00`–`100.00`), PBKDF2 100,000 iterations SHA-256 key derivation (`porasuna-offline-vault-v1`) for IndexedDB encryption.
- **Business Logic:** `useReaderDrmShield` activates `#porasuna-drm-curtain` (<1ms CSS blackout + React state) on window blur, visibility hidden, `PrintScreen`, OS snip shortcuts, 3-finger touch, clipboard copy, `beforeprint`, and screen-capture checks. Progress autosaves across devices enabling Continue Reading from `My Library`.
- **Execution Sequence:** `ReaderPageClient` checks online network or `offline-vault` -> picks `CanvasReader` (PDF) or `HtmlReader` (HTML) -> restores last `current_page` & `scroll_ratio` -> debounces progress sync back to Django.
- **Database Operations:** Upserts `ReadingProgress` `(user, ebook)` unique pair, `DailyReadingActivity` `(user, activity_date)` unique pair, bookmarks, notes, preferences.
- **External Dependencies:** Vendored Mozilla `pdfjs/` (`/public/pdfjs`), IndexedDB + WebCrypto.
- **Output:** Interactive paginated reader, bookmarks, study notes, reading streaks, offline-saved local bundle.
- **Error Handling:** Offline fallback auto-switches to local IndexedDB copy if previously saved when network is absent.
- **Permissions:** Entitled customer; sample disabled for persistent progress unless owned.
- **Related Features:** `FEAT-DRM-02`, `FEAT-DRM-04`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered via `apps/ebooks/tests.py` API tests + client manual QA.
- **Known Limitations:** Browser-based anti-capture shields deter casual copying/printing but cannot defeat external physical cameras or OS-level capture hardware.
- **Source Code References:** `apps/web/src/components/reader/*.tsx`, `apps/web/src/hooks/useReader*.ts`, `apps/web/src/lib/offline-vault.ts`.

### `FEAT-DRM-04` — Bilingual Neural TTS & Interactive Study Reader Modes
- **Feature ID:** `FEAT-DRM-04`
- **Feature Name:** Hybrid AI/Local Reader Modes (`teacher`/`dialogue`/`revision`) & Bilingual Edge TTS Audio
- **Module:** `apps/ebooks/reader_modes_service.py`, `apps/ebooks/tts_service.py`, `apps/web/src/components/reader/AudioTtsBar.tsx`
- **Purpose:** Segments mixed Bengali and English text cleanly for neural text-to-speech playback and transforms textbook/study paragraphs into teacher-lecture, teacher-student dialogue, or quick revision bullets.
- **User Types:** Customer, Admin Preview
- **Entry Point:** Reader toolbar audio/study buttons inside `/read/[id]`
- **Frontend Components:** `AudioTtsBar.tsx`, `StudySearchDrawer.tsx`, `StudyNotesDrawer.tsx`, `tts-text.ts`
- **Backend Components:** `reader_modes_service.py` (`prepare_reader_mode_content`), `tts_service.py` (`synthesize_bilingual_speech`), `ebooks/api.py`
- **API Endpoints:** `POST /api/v1/ebooks/{id}/reader-mode`, `POST /api/v1/ebooks/{id}/tts` (see `API_ENDPOINT_INVENTORY.md` for exact routes)
- **Database Models:** Stateless service with Python `@lru_cache` (`128` reader mode results, `256` TTS audio segments)
- **Required Inputs:** Page/excerpt text, mode (`reading`, `teacher`, `dialogue`, `revision`), voice gender, speed.
- **Validation Rules:** Strips metadata/MP3 frames safely when concatenating chunks; falls back deterministically to `smart-local` heuristic segmentation if `GEMINI_API_KEY` is unset or Gemini fails; falls back between `edge-tts` (`bn-BD-NabanitaNeural`/`PradeepNeural`, `en-US-AriaNeural`/`AndrewNeural`) and Google TTS HTTP fallback.
- **Business Logic:** `segment_bilingual_text` splits Bangla vs Latin runs so pronunciation stays natural across bilingual STEM books.
- **Execution Sequence:** Reader extracts page text (`tts-text.ts`) -> calls backend reader-mode/TTS endpoint -> plays MP3 stream in `AudioTtsBar`.
- **Database Operations:** None (in-memory LRU cache only).
- **External Dependencies:** Optional Google Gemini REST (`GEMINI_API_KEY`, `GEMINI_TTS_MODEL`), Microsoft Edge TTS (`edge-tts` Python package).
- **Output:** Structured study cards/dialogues + MP3 audio bytes.
- **Error Handling:** Graceful fallback to local deterministic formatter (`smart-local`) instead of hard failure if Gemini quota is exhausted.
- **Permissions:** Requires valid reader entitlement/session (`get_auth_user`).
- **Related Features:** `FEAT-DRM-03`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Limited unit tests; relies mostly on `ebooks/tests.py` core checks.
- **Known Limitations:** `google-genai` not pinned in `requirements.txt` (uses HTTPS or optional import with safe fallback); outbound Edge TTS requires internet access.
- **Source Code References:** `apps/api/apps/ebooks/reader_modes_service.py`, `apps/api/apps/ebooks/tts_service.py`.

---

## Domain I: Identity, Authentication, RBAC & Smart Device Lock

### `FEAT-IAM-01` — Registration, Password/OTP/OAuth Login & Password Recovery
- **Feature ID:** `FEAT-IAM-01`
- **Feature Name:** Multi-Channel Identity, Argon2id Auth & Password Reset
- **Module:** `apps/users_auth`, `apps/web/src/components/auth/`
- **Purpose:** Authenticates customers and staff via email or Bangladeshi mobile number using password, Email/SMS OTP, or Google/Facebook OAuth, plus multi-step OTP password reset and authenticated password change.
- **User Types:** Visitor, Customer, Support, Admin, Super Admin
- **Entry Point:** `/login`, `/register`, `/forgot-password`, `/verify-reset-otp`, `/reset-password`
- **Frontend Components:** `login-form.tsx`, `register-form.tsx`, `otp-modal.tsx`, `social-auth-buttons.tsx`, `auth-split-layout.tsx`, `src/lib/api-client.ts`
- **Backend Components:** `AuthService`, `OTPService`, `PasswordResetService`, `email.py`, `sms.py`, `users_auth/routers/auth.py`
- **API Endpoints:** `27` routes under `/api/v1/auth/*` (`/register`, `/login`, `/social`, `/refresh`, `/logout`, `/me`, `/otp/request`, `/otp/verify`, `/otp/status`, `/forgot-password`, `/verify-reset-otp`, `/reset-password`, `/change-password`, `/totp/*`, `/profile`)
- **Database Models:** `User`, `Role`, `UserRole`, `OTPVerification`, `GlobalAuthSetting`, `StaffProfile`
- **Required Inputs:** Identifier (`email` or BD mobile normalized to `+8801[3-9]\d{8}` via `normalize_phone`), password, OTP challenge ID/code, device fingerprint & type (`WEB`/`ANDROID`/`IOS`), `remember_me` flag.
- **Validation Rules:** Argon2id default password hasher (`PBKDF2` fallback); configurable OTP expiry/attempt/rate limits via `GlobalAuthSetting.get_otp_policy()`; registration email/password validators (`validate_registration_email`, `validate_registration_password`); `access_token` requires `expected_type="access"` in `get_auth_user()` (`shared.py:99`).
- **Business Logic:** Issues 15-minute `access_token` and 30-day `refresh_token` bound to `UserSession` (`sid`) and `UserDevice` (`device_id`) and durable `token_version` (`ver`); unchecking Remember Me stores tokens in browser `sessionStorage` instead of `localStorage`. Cookie-authenticated mutating calls enforce Django CSRF (`_enforce_csrf_if_mutating`).
- **Execution Sequence:** Login request -> verifies password/OTP -> checks device lock -> creates `UserSession` + HMAC JWTs -> frontend persists tokens -> triggers `authchange` event to update Adaptive Navbar.
- **Database Operations:** Reads/writes `users`, `user_sessions`, `user_devices`, `otp_verifications`, `auth_system_settings`.
- **External Dependencies:** SMTP host, Greenweb / SSL Wireless SMS APIs, Google OAuth, Facebook Graph API, optional Cloudflare Turnstile.
- **Output:** `{access_token, refresh_token, user}` or `409 DEVICE_LIMIT_EXCEEDED` challenge.
- **Error Handling:** Standardized Bengali `PorasunaException` codes (`INVALID_CREDENTIALS`, `INVALID_PHONE_FORMAT`, `RATE_LIMIT_EXCEEDED`, `TOKEN_REVOKED`, `CSRF_FAILED`).
- **Permissions:** Public auth challenge routes + authenticated `/me`, `/change-password`, `/totp/*`.
- **Related Features:** `FEAT-IAM-02`, `FEAT-IAM-03`
- **Current Implementation Status:** **Complete / Live** (with remaining audit hardening items tracked in `AUTHENTICATION_AND_AUTHORIZATION.md`).
- **Test Coverage:** `apps/api/apps/users_auth/tests.py` + `apps/web/e2e/auth.spec.ts`.
- **Known Limitations:** SMS providers fall back to console logs if API tokens are omitted; remaining audit items detailed in `AUTHENTICATION_AND_AUTHORIZATION.md`.
- **Source Code References:** `apps/api/apps/users_auth/{models,services,email,sms}.py`, `apps/api/apps/users_auth/routers/{shared,auth}.py`.

### `FEAT-IAM-02` — Smart Device Lock, Self Slot-Swap & Admin Audited Reset
- **Feature ID:** `FEAT-IAM-02`
- **Feature Name:** Concurrent Active Device Concurrency Guard (Default Max 2)
- **Module:** `apps/users_auth`, `apps/web/src/components/auth/device-swap-modal.tsx`, `/devices`
- **Purpose:** Limits account sharing by permitting up to `max_devices_per_user` (default `2`, configurable `1..5` via `GlobalAuthSetting`) concurrent active devices, offering a `5`-minute `pending_login_token` swap challenge and 1-click audited admin resets.
- **User Types:** Customer, Support Agent, Admin
- **Entry Point:** `/login` (swap modal on `409`), `/devices`, `/dashboard/users/devices`, `/dashboard/users/resets`
- **Frontend Components:** `device-swap-modal.tsx`, `apps/web/src/app/devices/page.tsx`, `apps/web/src/app/dashboard/users/{devices,resets}/page.tsx`, `apps/web/src/lib/fingerprint.ts`
- **Backend Components:** `DeviceService`, `acquire_redis_lock`, `routers/{auth,admin_devices,admin_resets}.py`
- **API Endpoints:** `POST /api/v1/auth/device-challenge/swap`, `GET/DELETE /api/v1/auth/devices*`, `/api/v1/admin/devices*`, `/api/v1/admin/device-resets*`
- **Database Models:** `UserDevice`, `UserSession`, `SupportDeviceResetAudit`, `GlobalAuthSetting`
- **Required Inputs:** `X-Device-Fingerprint` (fallback `srv:<sha256>` if omitted or `fp_default_fallback_hash`), `device_name`, `device_type`, swap target device ID, admin reset reason.
- **Validation Rules:** Redis distributed lock prevents race conditions during concurrent logins; `SupportDeviceResetAudit` stores immutable actor, target user, reason, IP, user agent, optional OTP timestamp.
- **Business Logic:** On exceeding active device limit during login, non-staff users receive `409 DEVICE_LIMIT_EXCEEDED` with existing device list + short-lived `pending_login_token` to evict a slot atomically, revoking old device sessions & incrementing `token_version`.
- **Execution Sequence:** Login -> Redis lock per user -> check active `UserDevice` rows -> reuse matching fingerprint OR register free slot OR raise `409` -> user picks evicted device -> swaps slot -> revokes old sessions -> completes login.
- **Database Operations:** Atomic updates to `user_devices`, `user_sessions`, `users.token_version`, `support_device_reset_audits`, `audit_logs`.
- **External Dependencies:** Redis cache (with locmem lock fallback in dev/test).
- **Output:** Active device list, swap result, reset audit log entries.
- **Error Handling:** `409 DEVICE_LIMIT_EXCEEDED`, `403`, `404` on invalid device/challenge token.
- **Permissions:** Customer owns own devices; staff require `security.request_device_unlock` or `security.reset_device_lock`.
- **Related Features:** `FEAT-IAM-01`, `FEAT-DRM-02`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered in `apps/users_auth/tests.py`.
- **Known Limitations:** Verify monthly swap quota enforcement per policy (`monthly_swap_limit`) against live `DeviceService.swap_device()` details in [`AUTHENTICATION_AND_AUTHORIZATION.md`](./AUTHENTICATION_AND_AUTHORIZATION.md).
- **Source Code References:** `apps/api/apps/users_auth/services.py`, `apps/api/apps/users_auth/routers/{shared,admin_devices,admin_resets}.py`.

### `FEAT-IAM-03` — Dynamic Role & 17-Capability RBAC Governance Console
- **Feature ID:** `FEAT-IAM-03`
- **Feature Name:** Dynamic RBAC Roles, Capabilities Matrix, Staff Profiles & Django Groups
- **Module:** `apps/users_auth/routers/{admin_roles,admin_staff_groups,admin_users,admin_sessions,admin_otp}.py`, `/dashboard/users/*`
- **Purpose:** Allows platform administrators to manage users, assign/revoke roles, customize the 17-capability permission matrix dynamically in `GlobalAuthSetting`, manage OTP policies/logs, inspect/revoke live JWT sessions, and administer staff departments.
- **User Types:** Admin, Super Admin
- **Entry Point:** `/dashboard/users`, `/dashboard/users/{roles,staff,sessions,otp,devices,resets}`
- **Frontend Components:** `apps/web/src/app/dashboard/users/**`
- **Backend Components:** `_CAPABILITY_CATALOG` (`17` capabilities in `shared.py`), `_DEFAULT_ROLE_CAPABILITIES`, `_sync_user_flags_from_roles`, `_ensure_role_mutation_authorized`, `admin_*.py` routers
- **API Endpoints:** `72` admin endpoints across `/api/v1/admin/{users,roles,staff,groups,otp,devices,sessions,device-resets}/*`
- **Database Models:** `User`, `Role`, `UserRole`, `StaffProfile`, `OTPVerification`, `UserSession`, `GlobalAuthSetting`, Django `auth.Group`/`Permission`
- **Required Inputs:** Role/group assignments, capability arrays, user flags (`is_active`, `is_staff`), OTP & reset policies.
- **Validation Rules:** Only `is_superuser` can assign/revoke/edit `SUPER_ADMIN` or `SUPERADMIN`; prevents self-revocation of own admin role and blocks removal of the last remaining superadmin (`_can_revoke_user_role`); keeps `User.is_staff`/`is_superuser` synchronized atomically with `UserRole` (`_sync_user_flags_from_roles`).
- **Business Logic:** Capabilities cascade (`orders.manage_all` -> `orders.view_order_details`, etc.); capability definitions persist in `GlobalAuthSetting(key="role_capabilities")`.
- **Execution Sequence:** Admin updates role matrix or assigns user role -> transaction updates `UserRole`/`GlobalAuthSetting` -> syncs `is_staff`/`is_superuser` -> revokes sessions if suspended/demoted.
- **Database Operations:** Reads/writes `users`, `roles`, `user_roles`, `staff_profiles`, `auth_system_settings`, `audit_logs`.
- **External Dependencies:** None.
- **Output:** Capability matrices, paginated user/OTP/session/staff tables.
- **Error Handling:** `403 INSUFFICIENT_CAPABILITY` with `required_capability` list in details.
- **Permissions:** Enforced via `check_capability(request, ...)` across admin endpoints.
- **Related Features:** `FEAT-IAM-01`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered in `apps/users_auth/tests.py`.
- **Known Limitations:** Frontend Next.js middleware (`src/middleware.ts`) checks cookie `porasuna_logged_in === "1"` while full staff RBAC is enforced on client dashboard layout + backend API.
- **Source Code References:** `apps/api/apps/users_auth/routers/{shared,admin_roles,admin_staff_groups,admin_users,admin_otp,admin_sessions}.py`.

---

## Domain O: Cart, Coupons, Checkout, Gateways & Manual MFS / QR

### `FEAT-COM-01` — Persistent Cart, Promo Coupons & Scoped Reservations
- **Feature ID:** `FEAT-COM-01`
- **Feature Name:** Digital Cart, Coupon Validation, Scoping & 15-Min Hold Engine
- **Module:** `apps/commerce`, `apps/web/src/app/cart/`
- **Purpose:** Manages digital items in user carts, checks duplicate already-owned books, applies coupon codes respecting discount caps, min spend, total/per-user limits, and product/combo/category M2M scopes (`Coupon.applicable_*`).
- **User Types:** Customer, Admin (`orders.manage_all`)
- **Entry Point:** `/cart`, `/combos/[slug]`, `/dashboard/orders/coupons`
- **Frontend Components:** `apps/web/src/app/cart/page.tsx`, `apps/web/src/app/combos/[slug]/page.tsx`, `apps/web/src/app/dashboard/orders/coupons/**`
- **Backend Components:** `CartService`, `CouponService` (`apps/commerce/services.py`), `Coupon`, `CouponReservation`, `CouponUsage`
- **API Endpoints:** `/api/v1/cart*`, `POST /api/v1/coupons/apply`, `/api/v1/admin/coupons*`
- **Database Models:** `Coupon`, `CouponReservation`, `CouponUsage` (plus `Coupon.applicable_ebooks`, `Coupon.applicable_combos`, `Coupon.applicable_categories` M2M tables)
- **Required Inputs:** E-book / combo IDs, coupon code.
- **Validation Rules:** Rate-limited (`15 req / 60s` fail-closed in `RateLimiterMiddleware` on `POST /api/v1/coupons/apply`); validates active dates, spend minimum, scope match, per-user & global limits; self-referral coupon commission rules handled atomically.
- **Business Logic:** Applies either `PERCENTAGE` (capped by `max_discount_cap`) or `FIXED_AMOUNT` (`<= subtotal`); creates `CouponReservation` hold and locks `CouponUsage` 1-to-1 with completed `Order`; 100% discount (`payable_amount == 0`) routes safely through `promo_free`.
- **Execution Sequence:** Add items -> apply coupon -> reserve coupon slot -> return authoritative subtotal/discount/payable figures -> checkout validates server-side totals again.
- **Database Operations:** Reads `ebooks`, `ebook_combos`, `book_entitlements`, `coupons`; writes `coupon_reservations` and `coupon_usages`.
- **External Dependencies:** Redis/cache for cart & distributed locks.
- **Output:** Validated cart & discount breakdown.
- **Error Handling:** `400`/`404`/`429` structured errors (`RATE_LIMIT_EXCEEDED`, coupon invalid/expired/limit reached).
- **Permissions:** Customer for cart/apply; Admin capability `orders.manage_all` for coupon CRUD.
- **Related Features:** `FEAT-COM-02`, `FEAT-FIN-02`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered in `apps/commerce/tests.py`.
- **Known Limitations:** None notable.
- **Source Code References:** `apps/api/apps/commerce/{models,services,api}.py`, `apps/api/apps/core_platform/middleware.py`.

### `FEAT-COM-02` — Pluggable Payment Gateway Registry & Online Checkout (bKash / Nagad / SSLCommerz Stub)
- **Feature ID:** `FEAT-COM-02`
- **Feature Name:** Strategy-Pattern Gateway Adapters (`GatewayRegistry`) & Authoritative Checkout
- **Module:** `apps/commerce/gateways/`, `apps/commerce/services.py`
- **Purpose:** Provides an extensible `PaymentGatewayAdapter` abstraction supporting online bKash Tokenized Checkout (v1.2.0), Nagad Online Merchant adapter, Manual MFS slots, and an SSLCommerz stub, ensuring backend S2S amount/currency verification and idempotent order fulfillment.
- **User Types:** Customer, Admin
- **Entry Point:** `/cart`, `/combos/[slug]`, `/pay/callback`
- **Frontend Components:** `apps/web/src/app/cart/page.tsx`, `apps/web/src/app/pay/callback/page.tsx`, `apps/web/src/lib/payment-config.ts`
- **Backend Components:** `GatewayRegistry`, `PaymentGatewayAdapter`, `BKashGatewayAdapter`, `NagadGatewayAdapter`, `SSLCommerzGatewayAdapter`, `BKashPaymentGateway`, `OrderFulfillmentService`, `FraudMonitoringService`
- **API Endpoints:** `GET /api/v1/gateways*`, `POST /api/v1/checkout`, `POST /api/v1/payments/bkash/callback`, `POST /api/v1/payments/webhook*`, `POST /api/v1/checkout/combo*`
- **Database Models:** `Order`, `OrderItem`, `Payment`, `Invoice`, `BookEntitlement`, `JournalEntry`
- **Required Inputs:** Gateway code (`bkash`, `nagad`, `manual_bkash`, `merchant_bkash`, `manual_nagad`, `merchant_nagad`), optional `Idempotency-Key` header, coupon code.
- **Validation Rules:** Server computes `payable_amount` exclusively from authoritative DB prices + FX snapshot (`resolve_fx_snapshot`); `prod.py` forbids `BKASH_SIMULATED=True` and placeholder sandbox keys; callback origin validation (`PAYMENT_CALLBACK_ALLOWED_ORIGINS`); webhook HMAC verification (`BKASH_WEBHOOK_SECRET` / `PAYMENT_WEBHOOK_SECRET`); checkout rate-limited fail-closed (`30 req / 60s`).
- **Business Logic:** `BKashPaymentGateway` verifies token, creates payment, executes and re-queries bKash S2S API to confirm exact amount & status before calling `OrderFulfillmentService.fulfill_order()` inside `transaction.atomic()`, creating `BookEntitlement`, `Invoice`, double-entry `JournalEntry`, `CommissionRecord`, `TransactionalOutboxEvent`, and CAPI dispatch.
- **Execution Sequence:** Checkout POST -> `FraudMonitoringService.evaluate_checkout_risk` -> `Order` created (`PENDING`) -> adapter `create_intent` -> customer completes gateway flow -> callback/webhook executes S2S verify -> atomic fulfillment.
- **Database Operations:** Atomic `select_for_update()` transitions across `orders`, `payments`, `invoices`, `book_entitlements`, `journal_entries`.
- **External Dependencies:** bKash Tokenized Checkout HTTP API (`BKASH_*`), Nagad PGW env config, SSLCommerz env placeholders.
- **Output:** Payment redirect URL or instant fulfillment confirmation.
- **Error Handling:** `403` sandbox in prod, `503` unconfigured Nagad/SSLCommerz, `503` rate-limit store failure, `409` idempotency conflict.
- **Permissions:** Authenticated buyer; webhook HMAC protected.
- **Related Features:** `FEAT-COM-03`, `FEAT-FIN-01`, `FEAT-FIN-03`
- **Current Implementation Status:** **Complete / Live for bKash & Manual MFS; Nagad Online PGW & SSLCommerz are partially implemented / stubbed adapters** (see [`PAYMENT_AND_COMMERCE.md`](./PAYMENT_AND_COMMERCE.md)).
- **Test Coverage:** Extensive coverage in `apps/commerce/tests.py` + `apps/web/tests/payment-logic.test.ts`.
- **Known Limitations:** Live Nagad PGW cryptographic RSA checkout requests & live SSLCommerz session calls are stubbed/unwired beyond adapter configuration guards (`sslcommerz_stub.py` returns `501`/`503`).
- **Source Code References:** `apps/api/apps/commerce/gateways/{base,registry,bkash,nagad,manual_mfs,sslcommerz_stub}.py`, `apps/api/apps/commerce/{services,api}.py`.

### `FEAT-COM-03` — Manual Personal/Merchant bKash & Nagad MFS, QR Vault & Approval Queue
- **Feature ID:** `FEAT-COM-03`
- **Feature Name:** Isolated 4-Channel Manual MFS Accounts, Receiving Periods, QR Posters & Admin Verification Queue
- **Module:** `apps/commerce/{manual_payments,qr_service,api}.py`, `apps/web/src/app/dashboard/frontend/payments/`, `/dashboard/orders/`
- **Purpose:** Supports offline/manual bKash & Nagad Send Money (Personal) and Make Payment (Merchant) workflows with historical receiving-number periods (`PaymentReceivingAccountPeriod`), image-validated QR poster uploads (`PaymentQRCode`), strict separation from the helpline `01570263959`, duplicate `TrxID` collision guards, and admin approval/rejection modals.
- **User Types:** Customer (submit sender mobile + TrxID), Admin (`finance.view_and_refund` / `orders.manage_all` / `settings.system_configuration`)
- **Entry Point:** `/cart`, `/combos/[slug]`, `/dashboard/frontend/payments`, `/dashboard/orders/manual-payments`, `/dashboard/finance/receiving-numbers`
- **Frontend Components:** `apps/web/src/app/cart/page.tsx`, `apps/web/src/app/dashboard/frontend/payments/page.tsx`, `apps/web/src/components/dashboard/orders/**`, `apps/web/src/lib/payment-config.ts`
- **Backend Components:** `ManualPaymentAccountService`, `PaymentQrService`, `validate_receiving_account_number`, `validate_trx_id`, `validate_and_optimize_qr_image`, `ManualMfsGatewayAdapter`
- **API Endpoints:** `POST /api/v1/checkout/manual`, `/api/v1/admin/manual-payments/*` (accounts, activate/reactivate, QR upload/toggle/delete/stream, queue approve/reject)
- **Database Models:** `PaymentReceivingAccount`, `PaymentReceivingAccountPeriod`, `PaymentQRCode`, `Payment`, `Order`, `AuditLog`
- **Required Inputs:** Buyer `sender_phone`, `transaction_id` (`[A-Z0-9]{6,32}`), `payment_method` (`manual_bkash` | `merchant_bkash` | `manual_nagad` | `merchant_nagad`); Admin QR upload (`PNG`/`JPG`/`WEBP`, `<= 5MB`, `120px`–`1600px`).
- **Validation Rules:** `01570263959` (`OFFICIAL_SUPPORT_CONTACT_NUMBER`) is programmatically rejected as a receiving account; TrxID uniqueness enforced across pending/completed `Payment` records; Pillow verifies image magic bytes, strips EXIF, saves into isolated `payment_qr_vault`. Confirmation dialogs close **only after awaited backend success** (re-enabling retry on error and refreshing server state).
- **Business Logic:** Switching active bKash/Nagad number closes the previous `PaymentReceivingAccountPeriod` (`deactivated_at`, `active=False`) and opens a new period while preserving `receiving_account_period` links on all historical transactions; reactivating an older number creates a new period without losing historical totals. QR posters sync dynamically per slot (`personal` vs `merchant`).
- **Execution Sequence:** Admin configures number + uploads QR -> `PlatformSetting` (`payment_gateways_config`) + DB records sync -> Buyer views number & enlarged responsive QR on cart/combo -> transfers money -> submits sender mobile + TrxID -> `Payment` created `SUBMITTED`/`PENDING` -> Admin verifies & approves -> `OrderFulfillmentService.fulfill_order` unlocks books & posts double-entry ledger voucher.
- **Database Operations:** Writes `payment_receiving_accounts`, `payment_receiving_account_periods`, `payment_qr_codes`, `payments`, `orders`, `book_entitlements`, `audit_logs`.
- **External Dependencies:** Pillow (`PIL`) image processing.
- **Output:** Enlarged crisp scannable QR display, instant copy number UI, pending queue status, approval confirmation.
- **Error Handling:** Duplicate TrxID raises fraud alert + rejection; `SUPPORT_NUMBER_CANNOT_BE_RECEIVING_ACCOUNT` prevents accidentally setting `01570263959`.
- **Permissions:** Admin capabilities checked per operation.
- **Related Features:** `FEAT-COM-02`, `FEAT-FIN-01`, `FEAT-FIN-03`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered by `apps/commerce/tests.py`, `apps/web/tests/payment-logic.test.ts`, `apps/web/e2e/manual-payment.spec.ts`.
- **Known Limitations:** Frontend verification scripts validate layout & dialog fixes against mock/local runs; live production image traffic depends on mounted persistent vault storage (`PAYMENT_QR_STORAGE_PATH`).
- **Source Code References:** `apps/api/apps/commerce/{manual_payments,qr_service,api}.py`, `apps/web/src/lib/payment-config.ts`.

---

## Domain A: Refunds, Affiliate Commissions, Double-Entry Accounting & Reconciliation

### `FEAT-FIN-01` — Double-Entry General Ledger, Chart of Accounts & Financial Periods
- **Feature ID:** `FEAT-FIN-01`
- **Feature Name:** Automated Double-Entry Accounting Engine (`1010`–`5100`) & Period Locking
- **Module:** `apps/commerce/{accounting,finance,xlsx_export}.py`
- **Purpose:** Ensures every financial event (live/manual settlement, gateway fee, promotional discount, VAT/tax, refund, partner commission approval/clawback, partner payout) generates balanced, immutable double-entry `JournalEntry` + `JournalLine` records where `SUM(debit) == SUM(credit)`.
- **User Types:** Admin / Accountant (`finance.view_and_refund`, `reports.view_analytics`)
- **Entry Point:** `/dashboard/finance`, `/dashboard/finance/accounting`, `/dashboard/finance/periods`, `/dashboard/finance/vouchers`
- **Frontend Components:** `apps/web/src/app/dashboard/finance/**`
- **Backend Components:** `accounting.py` (`ensure_default_chart_of_accounts`, `post_journal_entry`, `post_order_settled_entry`, `post_refund_issued_entry`, `post_commission_approved_entry`, `post_commission_clawback_entry`, `post_partner_payout_entry`), `finance.py`, `xlsx_export.py`
- **API Endpoints:** `/api/v1/admin/finance/*`, `/api/v1/admin/accounting/*`, `/api/v1/admin/reports/*`
- **Database Models:** `Account`, `FinancialPeriod`, `JournalEntry`, `JournalLine`
- **Required Inputs:** Event keys (idempotency guard `event_key`), line amounts quantized to 2 decimals (`_q2`), target financial period, manual adjustment descriptions.
- **Validation Rules:** Rejects unbalanced entries (`SUM(debit) != SUM(credit)`), forbids posting directly into `CLOSED` or `LOCKED` `FinancialPeriod` unless explicit adjustment bypass permitted, prevents negative/corrupt ledger edits.
- **Business Logic:** Seeds 17 standard 4-digit accounts (`1010` bKash Live, `1015` Manual bKash Personal, `1016` Manual bKash Merchant, `1020` Nagad Live, `1025` Manual Nagad Personal, `1026` Manual Nagad Merchant, `1030` Manual Admin Cash, `1090` Clearing Receivable, `2010` Partner Commission Payable, `2020` Refund Payable, `2030` Output VAT Payable, `4010` Gross Sales Revenue, `4020` Promo Discounts, `4030` Sales Refunds, `5010` Gateway Fees, `5020` Commission Expense, `5100` Recon Variance). Includes historical backfill (`backfill_historical_ledger`) via CLI or ARQ worker.
- **Execution Sequence:** Payment completed/refunded/payout settled -> `accounting.py` resolves cash account (`_resolve_cash_account_code`) & open `FinancialPeriod` -> validates balanced legs -> creates immutable `JournalEntry` & `JournalLine` rows -> recalculates trial balance / P&L.
- **Database Operations:** Atomic inserts into `accounts`, `financial_periods`, `journal_entries`, `journal_lines`.
- **External Dependencies:** None.
- **Output:** P&L statements, Trial Balance, General Ledger exports (CSV with Excel formula sanitization & XLSX).
- **Error Handling:** `PorasunaException` on period locked (`CLOSED`/`LOCKED`), unbalanced journal, or duplicate `event_key`.
- **Permissions:** Admin capabilities `finance.view_and_refund` / `reports.view_analytics`.
- **Related Features:** `FEAT-COM-02`, `FEAT-FIN-02`, `FEAT-FIN-04`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered in `apps/commerce/tests.py`.
- **Known Limitations:** `seed_master_data.py` retains obsolete 8-digit CoA script importing removed `apps.finance`; live system uses `accounting.ensure_default_chart_of_accounts()`.
- **Source Code References:** `apps/api/apps/commerce/{accounting,finance,models,xlsx_export}.py`.

### `FEAT-FIN-02` — Refunds, Entitlement Revocation & Commission Clawbacks
- **Feature ID:** `FEAT-FIN-02`
- **Feature Name:** Atomic Refund Processing, Entitlement Revocation & Commission Reversal
- **Module:** `apps/commerce/services.py`, `apps/commerce/commission_services.py`
- **Purpose:** Lets authorized admins issue full or partial refunds on completed orders, atomically triggering gateway refund calls, revoking buyer `BookEntitlement` access, reversing revenue ledger entries, clawing back unpaid/paid partner commissions, and enqueueing refund confirmation notifications via `TransactionalOutboxEvent`.
- **User Types:** Admin (`finance.view_and_refund`)
- **Entry Point:** `/dashboard/orders`, `/dashboard/finance/refunds`
- **Frontend Components:** `apps/web/src/app/dashboard/finance/refunds/**`, `apps/web/src/components/dashboard/orders/**`
- **Backend Components:** `OrderFulfillmentService.refund_order`, `CommissionService`, `accounting.post_refund_issued_entry`, `outbox.publish_outbox_event` (`ORDER_REFUND_COMPLETED`)
- **API Endpoints:** `/api/v1/admin/refunds*`, `/api/v1/refunds*`
- **Database Models:** `Refund`, `Order`, `Payment`, `BookEntitlement`, `CommissionRecord`, `CommissionAdjustment`, `JournalEntry`, `TransactionalOutboxEvent`
- **Required Inputs:** `order_id`, `reason`, optional partial `amount`, optional admin TOTP/confirmation.
- **Validation Rules:** Checks completed/eligible status, caps cumulative refunds `<= payable_amount` inside `transaction.atomic()` row locks (`select_for_update()`), records immutable `Refund` rows.
- **Business Logic:** Revokes unlocked `BookEntitlement` rows (`REVOKED`), creates reversing `JournalEntry` on accounts `4030`/`2020`/`101x`, creates `CommissionAdjustment` clawback & reverses `PENDING`/`APPROVED` commissions if applicable, and commits `ORDER_REFUND_COMPLETED` outbox event cleanly.
- **Execution Sequence:** Admin triggers refund -> `select_for_update()` locks Order/Payments -> invokes gateway adapter refund if applicable -> creates `Refund` -> updates Order & Entitlements -> posts ledger reversal + commission clawback -> dispatches email/SMS outbox event.
- **Database Operations:** Multi-table atomic update/insert under PostgreSQL row locks.
- **External Dependencies:** bKash Refund API (when `bkash` live gateway), SMTP/SMS for outbox notifications.
- **Output:** Refund reference, updated order status, ledger voucher ID.
- **Error Handling:** Full rollback on gateway refund error or amount overflow.
- **Permissions:** `finance.view_and_refund`.
- **Related Features:** `FEAT-FIN-01`, `FEAT-FIN-03`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered in `apps/commerce/tests.py`.
- **Known Limitations:** Live Nagad/SSLCommerz gateway refund calls are not integrated beyond adapter interface.
- **Source Code References:** `apps/api/apps/commerce/{services,commission_services,accounting,api}.py`, `apps/api/apps/core_platform/outbox.py`.

### `FEAT-FIN-03` — Referral Partners, 30-Day Attribution, 7-Day Cooling-Off & Payout Batches
- **Feature ID:** `FEAT-FIN-03`
- **Feature Name:** Affiliate / Teacher / Coaching Referral & Commission Lifecycle
- **Module:** `apps/commerce/{commission_services,commission_api,models}.py`, `apps/web/src/app/ref/`
- **Purpose:** Tracks referral clicks (`/ref/<code>`, `?ref=`), binds sign-up attribution (`UserReferralAttribution`), assigns referral or coupon owner commissions on `DISCOUNTED_PRICE`/`PRODUCT_PRICE`/`NET_REVENUE`, enforces self-referral blocking (matching user ID, email, or phone), matures commissions after 7 days via ARQ cron, and pays partners in settled batches.
- **User Types:** Visitor, Customer, Partner (internal or external), Admin
- **Entry Point:** `/ref/[code]`, `/dashboard/commissions*`
- **Frontend Components:** `apps/web/src/app/ref/**`, `apps/web/src/app/dashboard/commissions/**`, `apps/web/src/app/dashboard/orders/coupons/**`
- **Backend Components:** `ReferralService`, `CommissionService`, `ReferralCookieMiddleware` (`core_platform/middleware.py`), `mature_pending_commissions_task` (`workers/high_priority.py`)
- **API Endpoints:** `13` endpoints in `commerce/commission_api.py` + public ref tracking endpoints
- **Database Models:** `ReferralPartner`, `ReferralClick`, `UserReferralAttribution`, `CommissionRecord` (`payout` FK -> `PartnerPayout`), `CommissionAdjustment`, `PartnerPayout`
- **Required Inputs:** `partner_code`, partner payout wallet/bank info, commission type/rate/basis.
- **Validation Rules:** Prevents self-referral across user ID, normalized email, and last-10-digit phone (`CommissionService.is_self_referral`); max 1 `CommissionRecord` per `Order` (`OneToOneField` constraint).
- **Business Logic:** `ReferralCookieMiddleware` sets 30-day attribution cookie; `mature_pending_commissions_task` promotes eligible `PENDING` records older than `COOLING_OFF_DAYS = 7` without refund/dispute to `APPROVED`, posting ledger `DR 5020 / CR 2010`; payout batching transitions commissions to `PAID` and posts `DR 2010 / CR 10xx`.
- **Execution Sequence:** Visitor clicks `/ref/teacher01` -> `ReferralClick` logged (`30m` dedup by visitor token/IP hash) + cookie set -> buyer purchases -> `CommissionRecord` created -> 7 days later matured -> Admin generates `PartnerPayout` batch.
- **Database Operations:** Writes across `referral_*`, `commission_*`, `partner_payout*`, `journal_*`.
- **External Dependencies:** None automated (manual payout transfer refs).
- **Output:** Partner analytics, payable commission totals, payout receipts.
- **Error Handling:** Self-referral flagged (`NONE`) cleanly without blocking purchase.
- **Permissions:** Public click tracking; admin capabilities for partner/payout management.
- **Related Features:** `FEAT-COM-01`, `FEAT-FIN-01`, `FEAT-FIN-02`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered in `apps/commerce/tests.py` + ARQ worker task.
- **Known Limitations:** Payout disbursement itself is recorded manually by admin (not automated bKash B2C disbursement).
- **Source Code References:** `apps/api/apps/commerce/{commission_services,commission_api,models}.py`, `apps/api/workers/high_priority.py`.

### `FEAT-FIN-04` — MFS / Bank CSV Settlement Reconciliation & Automated Fraud Scoring
- **Feature ID:** `FEAT-FIN-04`
- **Feature Name:** Statement CSV Reconciler (`SettlementBatch`) & Pre-Checkout Risk Monitor (`RiskAlert`)
- **Module:** `apps/commerce/{reconciliation,fraud,api}.py`
- **Purpose:** Detects financial mismatches between internal payment records and external gateway/bank CSV statements (`MISSING_REMOTE`, `UNMATCHED_EXTERNAL`, `AMOUNT_MISMATCH`, `FEE_VARIANCE`, `DUPLICATE_ROW`) and scores/blocks suspicious checkout bursts, duplicate TrxID probing, and sender phone fan-out.
- **User Types:** Admin / Finance Auditor
- **Entry Point:** `/dashboard/finance/reconciliation`, `/dashboard/finance/fraud` (or orders risk views)
- **Frontend Components:** `apps/web/src/app/dashboard/finance/**`
- **Backend Components:** `reconciliation.py` (`import_settlement_csv`, `resolve_settlement_row`), `fraud.py` (`FraudMonitoringService`)
- **API Endpoints:** Reconciliation upload/batch/row endpoints & RiskAlert management endpoints under `/api/v1/admin/finance/*` / `/api/v1/admin/reconciliation*` / `/api/v1/admin/risk*`
- **Database Models:** `SettlementBatch`, `SettlementStatementRow`, `RiskAlert`, `Payment`, `Order`
- **Required Inputs:** CSV file (`<= 5MB`), gateway slug, statement date, fee tolerance (default `1.00` BDT).
- **Validation Rules:** Flexible column alias matching (`trxid`/`transaction_id`/`reference`, etc.), BDT currency symbol stripping, duplicate batch hash detection.
- **Business Logic:** `FraudMonitoringService` scores duplicate TrxID (`+60`), high 15m user order velocity (`+35`/`+50`), multi-account sender phone fan-out in 24h (`+45`), and high amount (`>= 10000 BDT`); auto-blocks checkout when `score >= 90` (`AUTO_BLOCK_SCORE`) and logs persistent `RiskAlert`.
- **Execution Sequence:** Admin uploads CSV -> parses rows -> creates immutable `SettlementBatch` -> matches `Payment` by TrxID -> flags discrepancies -> admin resolves rows.
- **Database Operations:** Inserts `settlement_batches`, `settlement_statement_rows`, `risk_alerts`, `audit_logs`.
- **External Dependencies:** None.
- **Output:** Reconciliation variance summary, open risk alerts queue.
- **Error Handling:** `400` on invalid CSV/oversized file (`> 5MB`); `403`/`429` risk block when auto-block score threshold exceeded.
- **Permissions:** Admin only.
- **Related Features:** `FEAT-COM-02`, `FEAT-COM-03`, `FEAT-FIN-01`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered in `apps/commerce/tests.py`.
- **Known Limitations:** CSV statement upload is admin-initiated (not automated SFTP pull from bKash/Nagad).
- **Source Code References:** `apps/api/apps/commerce/{reconciliation,fraud}.py`.

---

## Domain P: Storefront CMS, Outbox, Audit Logs & Marketing Attribution

### `FEAT-PLT-01` — Dynamic Storefront CMS, Navbar, Hero, Announcements, Themes & Payments UI Config
- **Feature ID:** `FEAT-PLT-01`
- **Feature Name:** Dynamic-by-Data `PlatformSetting` Storefront Configuration Engine
- **Module:** `apps/core_platform/{models,cms_settings,api}.py`, `apps/web/src/components/layout/`, `/dashboard/frontend/*`
- **Purpose:** Lets admins customize storefront hero sliders, navbar menus, footer/contact info, scheduled announcement bars, live stat counters (sourced from real DB counts), payment gateway toggles/labels, and brand themes dynamically without code redeploys.
- **User Types:** Visitor (public read), Admin (`settings.system_configuration`)
- **Entry Point:** Sitewide header/footer (`apps/web/src/app/layout.tsx`) & `/dashboard/frontend/*`
- **Frontend Components:** `apps/web/src/components/layout/Header.tsx` (Adaptive Navbar with ResizeObserver & Overflow "More" menu), `AnnouncementBar.tsx`, `Footer.tsx`, `apps/web/src/app/dashboard/frontend/**`
- **Backend Components:** `PlatformSetting`, `cms_settings.py` (`validate_hero_slides_setting`, `validate_platform_setting_value`, `get_live_stats_metrics`, `resolve_dynamic_stats_counters`), `core_platform/api.py`
- **API Endpoints:** `GET /api/v1/public/settings`, admin settings/CMS CRUD & export under `/api/v1/admin/settings*` and `/api/v1/admin/cms*`
- **Database Models:** `PlatformSetting`, `AuditLog`
- **Required Inputs:** Validated JSON payloads per setting key (`frontend_hero_slides`, `frontend_navbar_config`, `payment_gateways_config`, `frontend_ebooks_config`, etc.).
- **Validation Rules:** Blocks marking sensitive keys containing `secret`, `private_key`, `password`, `webhook`, `api_key`, `token` as `is_public=True` (`SENSITIVE_SETTING_CANNOT_BE_PUBLIC`); checks hex colors (`HEX_COLOR_RE`), safe URL schemes, and ISO schedule windows (`starts_at <= ends_at`).
- **Business Logic:** `get_live_stats_metrics` injects live counts (`total_users`, `published_ebooks`, `completed_orders`, `active_combos`) cleanly into storefront stats counters.
- **Execution Sequence:** App loads -> fetches `/api/v1/public/settings` -> renders brand tokens, Adaptive Navbar items, announcements, payment options.
- **Database Operations:** Reads/writes `platform_settings`, logs `AuditLog`.
- **External Dependencies:** None.
- **Output:** Sanitized public config map + admin CMS management views.
- **Error Handling:** `400` validation errors on malformed colors, URLs, schedules, or sensitive public key leaks.
- **Permissions:** Public `GET /public/settings`; Admin write protected by `settings.system_configuration`.
- **Related Features:** `FEAT-COM-03`, `FEAT-CAT-01`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered in `apps/core_platform/tests.py`.
- **Known Limitations:** None notable.
- **Source Code References:** `apps/api/apps/core_platform/{models,cms_settings,api}.py`, `apps/web/src/components/layout/`.

### `FEAT-PLT-02` — Transactional Outbox, Audit Logs & System Diagnostics
- **Feature ID:** `FEAT-PLT-02`
- **Feature Name:** Guaranteed At-Least-Once Outbox Dispatcher, Immutable Audit Trail & Health Probes
- **Module:** `apps/core_platform/{models,outbox,health,api}.py`, `workers/high_priority.py`
- **Purpose:** Writes post-commit side effects (`ORDER_PURCHASE_COMPLETED`, `ORDER_REFUND_COMPLETED`, `USER_DEVICE_SWAPPED`) inside the same DB transaction as financial/security state transitions and dispatches them safely asynchronously or via retryable batch command, alongside queryable CSV-exportable `AuditLog` records and K8s/Docker health probes.
- **User Types:** System / ARQ Worker, Admin
- **Entry Point:** `/api/v1/health`, `/api/v1/ready`, `/api/v1/health/ready`, `/dashboard/system*`
- **Frontend Components:** `apps/web/src/app/dashboard/system/**`
- **Backend Components:** `TransactionalOutboxEvent`, `AuditLog`, `outbox.py` (`publish_outbox_event`, `process_single_outbox_event`, `process_pending_outbox_events`), `health.py`, `process_outbox` CLI command
- **API Endpoints:** Health probes (`core_platform/api.py`), admin audit log & outbox replay/retry endpoints
- **Database Models:** `TransactionalOutboxEvent`, `AuditLog`
- **Required Inputs:** `event_type`, JSON `payload`, optional retry limits/filters.
- **Validation Rules:** CSV export sanitizes formula characters (`=`, `+`, `-`, `@`, `\t`, `\r` via `_csv_safe`).
- **Business Logic:** `process_outbox_task` runs every 5 minutes via ARQ cron (or `python manage.py process_outbox`); failed events advance `retry_count` & `next_retry_at`.
- **Execution Sequence:** Business TX calls `publish_outbox_event` -> committed atomically with primary DB row -> worker polls `PENDING` events -> sends SMS/email -> marks `DISPATCHED` or schedules retry.
- **Database Operations:** Reads/writes `transactional_outbox_events`, `audit_logs`.
- **External Dependencies:** Redis (ARQ), SMTP, Greenweb / SSL Wireless SMS.
- **Output:** Health JSON probes, CSV audit exports, SMS/Email dispatch logs.
- **Error Handling:** `503` on unhealthy `/ready` or `/health/ready`; isolated per-event exception catching preserves outbox queue progress.
- **Permissions:** Health routes public; system/audit/outbox endpoints require admin capabilities.
- **Related Features:** `FEAT-IAM-02`, `FEAT-COM-02`, `FEAT-FIN-02`
- **Current Implementation Status:** **Complete / Live**
- **Test Coverage:** Covered in `apps/core_platform/tests.py`.
- **Known Limitations:** SMS notifications fail softly if provider credentials aren't configured.
- **Source Code References:** `apps/api/apps/core_platform/{outbox,health,api,models}.py`, `apps/api/workers/high_priority.py`.

### `FEAT-PLT-03` — 30-Day UTM Attribution, Meta CAPI v19.0 & GA4 Server-Side Tracking
- **Feature ID:** `FEAT-PLT-03`
- **Feature Name:** Server-Side Conversion Tracking, SHA-256 PII Hashing & ROAS Analytics
- **Module:** `apps/marketing/`, `apps/core_platform/middleware.py` (`UTMAttributionMiddleware`)
- **Purpose:** Tracks acquisition sources/campaigns over 30 days, sends server-verified `Purchase` conversions to Meta Conversions API (v19.0) & GA4 Measurement Protocol with `event_id = str(order.id)` deduplication and strict SHA-256 PII hashing, and calculates real-time ROAS and CPP vs campaign ad spend.
- **User Types:** Admin / Marketing Analyst (`reports.view_analytics`)
- **Entry Point:** Automated middleware & checkout/fulfillment hooks; Admin UI at `/dashboard/marketing` & `/admin/analytics`
- **Frontend Components:** `apps/web/src/app/dashboard/marketing/**`, `apps/web/src/app/admin/analytics/page.tsx`
- **Backend Components:** `MarketingCampaign`, `MarketingEvent`, `MarketingAnalyticsService`, `dispatch_meta_capi_purchase`, `dispatch_ga4_purchase`, `hash_pii`
- **API Endpoints:** `21` endpoints in `apps/marketing/api.py`
- **Database Models:** `MarketingCampaign`, `MarketingEvent`
- **Required Inputs:** `utm_source`, `utm_campaign`, `fbclid`, `gclid`, optional `_fbp`/`_fbc`, campaign spend entries.
- **Validation Rules:** Phone normalized to `+880...` E.164 and SHA-256 hashed (`hash_pii`); zero passwords, OTPs, or payment secrets transmitted externally; `(order_id, event_name)` deduplication enforced.
- **Business Logic:** Records campaign spend in BDT (`NUMERIC(14,2)`); joins settled `Order` totals (`utm_source`, `utm_campaign`) to compute ROAS & Cost Per Purchase dynamically.
- **Execution Sequence:** Buyer visits URL with UTM params -> `UTMAttributionMiddleware` captures attribution -> attaches to `Order` at checkout -> fulfillment dispatches `dispatch_meta_capi_purchase` + `dispatch_ga4_purchase` -> logs `MarketingEvent`.
- **Database Operations:** Writes `marketing_events`, reads/writes `marketing_campaigns`, aggregates `orders`.
- **External Dependencies:** Meta Graph CAPI (`META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`), GA4 Measurement Protocol (`GA4_MEASUREMENT_ID`, `GA4_API_SECRET`).
- **Output:** ROAS/CPP attribution dashboards and dispatch logs.
- **Error Handling:** External API transport errors logged on `MarketingEvent` without rolling back paid order fulfillment.
- **Permissions:** `reports.view_analytics`.
- **Related Features:** `FEAT-COM-02`
- **Current Implementation Status:** **Complete / Live** (uses mock fallback tokens if Meta/GA4 env vars are omitted in non-prod).
- **Test Coverage:** Covered in `apps/marketing/tests.py`.
- **Known Limitations:** Live Meta/GA4 HTTP calls require production env secrets.
- **Source Code References:** `apps/api/apps/marketing/{models,services,api}.py`, `apps/api/apps/core_platform/middleware.py`.
