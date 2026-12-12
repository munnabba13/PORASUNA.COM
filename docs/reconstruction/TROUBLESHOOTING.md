# PORASUNA — Operational Troubleshooting Playbook (`TROUBLESHOOTING.md`)

> **Grounded In:** Real code paths, settings validation checks (`prod.py`, `middleware.py`, `ebooks/api.py`, `users_auth/services.py`, `commerce/manual_payments.py`), and observed Windows/Linux execution behaviors.

---

## 1. Startup & Environment Errors

| Symptom / Error | Root Cause Verified in Code | Resolution |
| :--- | :--- | :--- |
| **`ImproperlyConfigured: SECRET_KEY` or `BKASH_SIMULATED must be False`** on prod boot | `apps/api/config/settings/prod.py:15-55` blocks insecure default secrets, `USE_SQLITE=True`, `BKASH_SIMULATED=True`, and sandbox bKash strings in production. | Populate valid random `SECRET_KEY` (>=32 chars), real PostgreSQL host, `BKASH_SIMULATED=False`, and real live bKash credentials in `.env.production`. |
| **`ModuleNotFoundError: No module named 'apps.finance'`** running `seed_master_data` | `seed_master_data.py` is an obsolete pre-pivot script referencing removed apps (`apps.finance`, `apps.cms`). | Run `python manage.py seed_porasuna --settings=config.settings.dev` (and `setup_test_accounts` for demo credentials). |
| **`ModuleNotFoundError: No module named 'apps.api'`** when running `manage.py test` from repo root | Django package root is `porasuna.com/apps/api/`, not `E:\PORASUNA\`. | Always `cd` / `Push-Location` into `E:\PORASUNA\porasuna.com\apps\api` before running `python manage.py test apps --settings=config.settings.test`. |
| **`manage.py test tests` runs 0 tests or errors** | Stale docs referenced non-existent `tests/` folder; tests live inside each Django app (`apps/*/tests.py`). | Run `python manage.py test apps --settings=config.settings.test`. |

---

## 2. Authentication, OTP & Device Lock Issues

| Symptom | Root Cause | Resolution |
| :--- | :--- | :--- |
| **`409 DEVICE_LIMIT_EXCEEDED`** on login | Active `UserDevice` count reached `max_devices_per_user` (default `2`). | Use `DeviceSwapModal` (`POST /auth/device-challenge/swap`) to replace an old device slot (respecting monthly swap quota), or ask Support/Admin to run audited device reset (`/dashboard/users/resets`). |
| **`403 CSRF_FAILED`** on POST/PATCH/DELETE from browser | Cookie-authenticated non-Bearer request missing Django CSRF token (`_enforce_csrf_if_mutating` in `users_auth/routers/shared.py:75`). | Send `Authorization: Bearer <access_token>` (handled automatically by `apiFetch`) OR obtain & forward Django `csrftoken` cookie / `X-CSRFToken` header. |
| **OTP Emails print to console instead of arriving in inbox** | `config/settings/base.py:197-200` switches `EMAIL_BACKEND` to `console.EmailBackend` when `EMAIL_HOST` is blank or `'localhost'`. | Configure valid SMTP `EMAIL_HOST`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` (or configure `otp_smtp_config` in `GlobalAuthSetting`). |
| **SSL Wireless SMS fails with `SMS_NOT_CONFIGURED`** | `users_auth/sms.py:64-72` fails closed when `SSL_SMS_API_TOKEN` or `SSL_SMS_SID` is missing. | Provide live `SSL_SMS_API_TOKEN` + `SSL_SMS_SID`, switch `SMS_PROVIDER=greenweb` with `GREENWEB_SMS_TOKEN`, or `SMS_PROVIDER=console` in local dev. |

---

## 3. E-Book Upload, Reader DRM & Payment Troubleshooting

| Symptom | Root Cause | Resolution |
| :--- | :--- | :--- |
| **`404 STORAGE_FILE_UNREACHABLE`** or Bengali Google Drive help HTML card (`ebooks/api.py:1251`) | Google Drive file permissions block service account OR file was deleted/moved from `GOOGLE_DRIVE_FOLDER_ID` OR local container rebuilt without persistent volume for `data/ebook_storage`. | Check Google Drive sharing / Service Account JSON env vars (`GOOGLE_SERVICE_ACCOUNT_*`), or upload directly using `server_local` backed by a persistent host Docker volume. |
| **`403` on `/cipher-stream` or `/read-stream`** | `900s` stream token expired OR `X-Device-Fingerprint` changed between `/read-token` and `/cipher-stream` OR `download=true` requested without `is_downloadable`/`ACTIVE` entitlement. | Re-acquire fresh token via `GET /api/v1/ebooks/{id}/read-token` and ensure `X-Device-Fingerprint` matches consistently. |
| **`400 SUPPORT_NUMBER_CANNOT_BE_RECEIVING_ACCOUNT`** | Admin tried setting `01570263959` as a personal/merchant bKash or Nagad payment number (`manual_payments.py:60`). | Keep `01570263959` exclusively for customer support and enter dedicated personal/merchant MFS receiving numbers. |
| **Frontend `next build` / hydration / stale `.next` issues** | Cached Next.js artifacts (`BUILD_ID` mismatch). | `package.json` `predev` script clears `.next` if `BUILD_ID` exists; verify `NEXT_PUBLIC_API_URL` matches backend host before building standalone image. |
| **Uploaded QR / E-books disappear after container redeploy** | `deploy/docker-compose.prod.yml` currently omits explicit named/host volumes for `/app/data` and `/app/media`. | Add persistent host volume mounts for `/app/data/ebook_storage`, `/app/data/payment_qr_vault`, and `/app/media` in production compose. |
