# PORASUNA — DRM & Digital Reader Architecture (`DRM_AND_READER_ARCHITECTURE.md`)

> **Modules Covered:** `apps/api/apps/ebooks/{models,api,crypto_drm,reader_modes_service,tts_service}.py`, `apps/api/apps/core_platform/storage/*`, `apps/web/src/components/reader/*`, `apps/web/src/hooks/*`, `apps/web/src/lib/{offline-vault,reader-auth,fingerprint}.ts`

---

## 1. Authoritative Requirement vs. Verified Current State (Watermark Policy)

> [!IMPORTANT]
> **Authoritative Target Specification (Strict Watermark-Free Policy):**  
> The PORASUNA digital reader and permitted e-book delivery flows **must remain 100% watermark-free**. There must be **no visible watermark overlay, no diagonal background watermark, no hidden DOM watermark element, and no user-specific identifying stamp (email/phone/user ID)** rendered in the reader viewport or injected into copied/streamed outputs.

### Current Codebase Reality (Documented Without Modification in Documentation Phase)
1. **Frontend Viewport Overlay (`ReaderWatermarkOverlay.tsx:1-28`):** **Already Compliant.** Renders `null` cleanly (*"Clean DRM mode: visual watermarks are intentionally disabled per user preference"*).
2. **Backend Legacy Forensic Stamp Code (`apps/ebooks/crypto_drm.py:280-439`, `apps/ebooks/api.py`):**
   - `crypto_drm.py` still defines helper functions `stamp_html_forensic_watermark` (injects comment + `#porasuna-forensic-footer` DOM block) and `stamp_pdf_forensic_watermark` (renders diagonal/footer overlay & PDF metadata via `pypdf`/`reportlab`).
   - `ebooks/api.py` `_build_forensic_meta` still reads `frontend_ebooks_config.watermark_text` and passes `forensic_meta` inside `/read-token` responses.
   - Note: `read_stream` (`ebooks/api.py:1220,1242-1248`) explicitly states *"When download=true is permitted, streams clean DRM-authorized copy without visible watermarks"* and streams via `_stream_ebook_file` cleanly without invoking stamps; `/cipher-stream` encrypts raw bytes cleanly as well.
   - **Remediation Note (Future Code Phase):** Remove/deprecate `stamp_html_forensic_watermark`, `stamp_pdf_forensic_watermark`, and `forensic_meta` watermark metadata from `crypto_drm.py` and `ebooks/api.py` so zero vestigial watermark logic remains.

---

## 2. Dual Private Storage & Book Upload Pipeline (`apps/core_platform/storage/`)

| Provider Key | Implementation Class | Storage Target & Security Mechanism |
| :--- | :--- | :--- |
| `server_local` | `ServerStorageProvider` (`storage/server_storage.py`) | Private vault directory (`EBOOK_STORAGE_PATH` or `data/ebook_storage/vault/{YYYY}/{MM}/{uuid}.ext`), `0o600` file mode, strict `.resolve().is_relative_to(base_dir)` path traversal check, 64KB `CHUNK_SIZE` streaming. Never served statically via `/media/*` or `/static/*`. |
| `google_drive` | `GoogleDriveProvider` (`storage/google_drive.py`) | Private Google Drive folder (`GOOGLE_DRIVE_FOLDER_ID`) accessed server-side via Service Account (`GOOGLE_SERVICE_ACCOUNT_FILE`/`JSON`), optionally cached locally for range performance. Credentials & raw Drive links never exposed to clients. |

- **Format Sniffing & Checksums:** `ebooks/api.py` sniffs actual file bytes (`_detect_content_type_from_bytes`) to distinguish `%PDF-` vs HTML accurately even if extension metadata drifted, computing SHA-256 hashes on `EBookFile`. Max upload limits: `150 MB` for e-book files, `5 MB` for cover images.

---

## 3. Entitlement Verification & Ephemeral Cryptographic Session Flow

1. **Public Preview (`GET /api/v1/ebooks/{id}/sample-stream`):** Serves only explicitly uploaded sample files (`EBookFile.is_sample=True`), PDF page subsets parsed from `EBook.sample_pages_spec` via `pypdf`, or full payload if book is free (`is_free=True` or `price <= 0`). Never leaks full paid files.
2. **Session Token Issuance (`GET /api/v1/ebooks/{id}/read-token`):**
   - Requires `get_authenticated_user(request)` (strict Bearer/Cookie access JWT + `token_version` + device/session validation).
   - Verifies active `BookEntitlement(user=user, ebook=ebook, status="ACTIVE")` OR verified `is_staff`/`is_superuser`.
   - Computes requester fingerprint via `get_client_fingerprint(request)` (`X-Device-Fingerprint` / cookie / `srv:<sha256>` fallback).
   - `_issue_reader_session_token` generates `jti` + `k_nonce`, derives an ephemeral 256-bit AES-GCM key (`derive_session_cipher_key(jti, user_id, file_id, device_fingerprint, k_nonce)`), and signs a **900-second (`15m`)** HMAC-SHA256 `reader_stream` token.
3. **AES-256-GCM Encrypted Delivery (`GET /api/v1/ebooks/{id}/cipher-stream`):**
   - `_verify_stream_request_token` validates token signature, type (`reader_stream`), `ebook_id`, and exact `device_fingerprint` match (`HttpResponseForbidden` on mismatch).
   - `build_encrypted_envelope` encrypts raw PDF/HTML bytes using AES-256-GCM (`cryptography.hazmat` native C-backed or `_PureAES256GCM` fallback) with AAD `f"{ebook_id}:{file_id}:{device_fingerprint}"`.
   - Returns JSON envelope `{iv_b64, aad_b64, payload_b64, file_format, sha256_hash}` with headers `Cache-Control: private, no-cache, no-store, must-revalidate`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.
4. **HTTP 206 Fallback & Gated Download (`GET /api/v1/ebooks/{id}/read-stream`):**
   - Streams bytes via RFC 7233 HTTP `206 Partial Content` byte-range support when direct streaming is used.
   - When `download=true`, enforces strict dual check (`is_download_allowed` claim in token **AND** live check on `ebook.is_downloadable` or `entitlement.is_download_allowed` or `is_admin_or_staff` admin preview), returning `403` if revoked.

---

## 4. Client In-Memory Rendering, Privacy Shield & Offline Vault

1. **In-Memory Decryption (`apps/web/src/components/reader/reader-drm.ts`):** `fetchDecryptedBookBytes` fetches `/cipher-stream` and calls `decryptServerCipherEnvelope` (`window.crypto.subtle.decrypt` AES-GCM), feeding plaintext `Uint8Array` directly to **PDF.js** (`CanvasReader.tsx`) or clean HTML into a sandboxed iframe (`HtmlReader.tsx` with `Paged.js`) — avoiding clear persistent Blob download links where possible.
2. **Multi-Format Reader Capabilities:**
   - **PDF (`CanvasReader.tsx`):** Vendored Mozilla `public/pdfjs/*`, mobile auto fit-width zoom, outline TOC drawer, page thumbnails, rough-pen scratchpad (`RoughPenCanvas`), search/notes (`StudySearchDrawer`, `StudyNotesDrawer`).
   - **HTML (`HtmlReader.tsx`):** Paginated reflow via Paged.js, 5 color themes + eye-care warmth overlay, automatic page/scroll-ratio resume across user devices (`ReadingProgress`), bookmarks, daily reading streak (`DailyReadingActivity`).
   - **Bilingual Neural Audio & Study Modes:** `AudioTtsBar` calls `/tts` (`edge-tts` Bangla/English segmentation) and `/tts/prepare-mode` (`Gemini` + `smart-local` deterministic fallback).
3. **Encrypted PWA Offline Vault (`apps/web/src/lib/offline-vault.ts`):** Stores book payloads in IndexedDB (`porasuna_offline_vault`) encrypted with PBKDF2 (`100,000` SHA-256 iterations over `${fingerprint}:porasuna-offline-vault-v1`) -> AES-256-GCM.
4. **Synchronous Privacy Curtain (`DrmPrivacyCurtain.tsx` + `useReaderDrmShield.ts`):** Toggles `#porasuna-drm-curtain` (<1ms CSS blackout + React state) on window `blur`, `visibilitychange`, `pagehide`, `PrintScreen`, OS snip shortcuts, blocked copy/save/inspect keys, `beforeprint`, 3-finger touch gestures, and screen-capture attempts (bypassed for verified staff preview via `reader-auth.ts`, which explicitly ignores `?preview=admin` URL tampering).

---

## 5. Honest Security Capabilities vs. Browser Limitations

- **Enforced:** Eliminates casual sharing of raw URLs (`900s` expiring tokens, device-fingerprint AAD binding), limits simultaneous account sharing via Smart Device Lock, protects cached offline files at rest on disk with PBKDF2 + device-bound AES-GCM, and deters direct download/copy/print flows.
- **Inherent Web Threat Boundaries:** Once plaintext bytes exist in browser RAM to render pixels on screen (`<canvas>` or DOM), **no web DRM can guarantee absolute prevention** against an external physical camera filming the screen, kernel-level screen capture drivers, or a compromised local browser debugger inspecting RAM.
