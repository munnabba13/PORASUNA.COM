# -*- coding: utf-8 -*-
"""
Android Direct APK Distribution & iOS PWA Configuration APIs.
Reuses private local storage isolation, Django Ninja standard envelopes,
check_capability RBAC, and immutable AuditLog governance.
"""
import hashlib
import os
import re
import shutil
import tempfile
import uuid
import zipfile
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

from django.conf import settings
from django.db import models, transaction
from django.db.models import F
from django.http import FileResponse, HttpResponse, JsonResponse, StreamingHttpResponse
from django.utils import timezone
from ninja import File, Form, Router, Schema
from ninja.files import UploadedFile

from apps.core_platform.envelopes import build_success_envelope
from apps.core_platform.exceptions import NotFoundException, PorasunaException
from apps.core_platform.models import AppDownloadEvent, AppRelease, AuditLog, PWAConfiguration
from apps.users_auth.api import _normalize_ip_address, check_capability, get_client_ip

router = Router()

APK_MIME_TYPE = "application/vnd.android.package-archive"
ALLOWED_UPLOAD_MIMES = {
    "application/vnd.android.package-archive",
    "application/zip",
    "application/x-zip-compressed",
    "application/octet-stream",
    "",
}
ALLOWED_PUBLIC_EVENTS = {
    "PWA_GUIDE_VIEW",
    "PWA_INSTALL_CLICK",
    "PWA_STANDALONE_LAUNCH",
    "APK_DOWNLOAD_ERROR",
}
ALLOWED_PLATFORMS = {"ANDROID", "IOS", "DESKTOP", "OTHER"}
ALLOWED_DISPLAY_MODES = {"standalone", "minimal-ui", "fullscreen"}
_HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
_VERSION_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._+-]{0,30}$")
_CHUNK_SIZE = 65536
_MAX_ZIP_ENTRIES = 25000
_MAX_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024  # 1 GB zip-bomb safety ceiling


def _get_releases_root() -> Path:
    configured = getattr(settings, "APP_RELEASES_STORAGE_PATH", None)
    if configured:
        root = Path(configured)
    else:
        root = Path(getattr(settings, "BASE_DIR", ".")).resolve() / "data" / "app_releases"
    root.mkdir(parents=True, exist_ok=True)
    return root


def _resolve_release_file(rel_path: str) -> Path:
    root_resolved = _get_releases_root().resolve()
    clean = str(rel_path or "").lstrip("/\\")
    if not clean:
        raise ValueError("Empty release storage path.")
    candidate = (_get_releases_root() / clean).resolve()
    if not candidate.is_relative_to(root_resolved):
        raise ValueError(f"Path traversal blocked: {rel_path}")
    return candidate


def _get_or_create_pwa_config() -> PWAConfiguration:
    cfg, _ = PWAConfiguration.objects.get_or_create(id="default")
    return cfg


def _get_max_upload_bytes(cfg: PWAConfiguration) -> int:
    env_mb = int(getattr(settings, "APP_APK_MAX_UPLOAD_MB", 200))
    cfg_mb = int(getattr(cfg, "max_apk_upload_mb", env_mb) or env_mb)
    effective_mb = max(10, min(500, min(env_mb, cfg_mb) if env_mb > 0 else cfg_mb))
    return effective_mb * 1024 * 1024


def _detect_ua_meta(request) -> tuple[str, str, str]:
    ua = str(request.META.get("HTTP_USER_AGENT", "") or "").lower()
    if "android" in ua:
        platform, device = "ANDROID", "ANDROID_PHONE"
    elif "ipad" in ua:
        platform, device = "IOS", "IPAD"
    elif "iphone" in ua or "ipod" in ua:
        platform, device = "IOS", "IPHONE"
    elif any(k in ua for k in ("windows", "macintosh", "linux", "cros", "x11")):
        platform, device = "DESKTOP", "DESKTOP"
    else:
        platform, device = "OTHER", "OTHER"

    if any(k in ua for k in ("fban", "fbav", "instagram", "wv)")):
        browser = "inapp"
    elif "edg" in ua:
        browser = "edge"
    elif "firefox" in ua or "fxios" in ua:
        browser = "firefox"
    elif "samsungbrowser" in ua:
        browser = "samsung"
    elif "chrome" in ua or "crios" in ua:
        browser = "chrome"
    elif "safari" in ua:
        browser = "safari"
    else:
        browser = "other"
    return platform, device, browser


def _serialize_public_release(rel: AppRelease) -> Dict[str, Any]:
    safe_filename = f"porasuna-v{re.sub(r'[^A-Za-z0-9._-]+', '-', rel.version_name)}.apk"
    return {
        "id": str(rel.id),
        "platform": rel.platform,
        "version_name": rel.version_name,
        "version_code": rel.version_code,
        "download_filename": safe_filename,
        "file_size_bytes": rel.file_size_bytes,
        "sha256_checksum": rel.sha256_checksum,
        "mime_type": rel.mime_type,
        "min_android_version": rel.min_android_version,
        "release_notes": rel.release_notes,
        "release_notes_en": rel.release_notes_en,
        "download_count": rel.download_count,
        "released_at": rel.released_at.isoformat() if rel.released_at else rel.created_at.isoformat(),
        "download_url": "/api/v1/public/app-distribution/android/download",
    }


def _serialize_admin_release(rel: AppRelease) -> Dict[str, Any]:
    uploader = None
    if rel.uploaded_by:
        uploader = (
            f"{rel.uploaded_by.first_name} {rel.uploaded_by.last_name or ''}".strip()
            or rel.uploaded_by.email
            or rel.uploaded_by.phone
        )
    return {
        **_serialize_public_release(rel),
        "original_filename": rel.original_filename,
        "is_active": rel.is_active,
        "is_archived": rel.is_archived,
        "uploaded_by_name": uploader,
        "created_at": rel.created_at.isoformat(),
        "updated_at": rel.updated_at.isoformat(),
    }


def _serialize_pwa_config(cfg: PWAConfiguration, *, include_admin_fields: bool = False) -> Dict[str, Any]:
    data: Dict[str, Any] = {
        "enabled": cfg.enabled,
        "apk_distribution_enabled": cfg.apk_distribution_enabled,
        "show_ios_guide": cfg.show_ios_guide,
        "install_prompt_banner_enabled": cfg.install_prompt_banner_enabled,
        "app_name": cfg.app_name,
        "app_name_en": cfg.app_name_en,
        "short_name": cfg.short_name,
        "description": cfg.description,
        "description_en": cfg.description_en,
        "theme_color": cfg.theme_color,
        "background_color": cfg.background_color,
        "display_mode": cfg.display_mode,
        "android_install_notes": cfg.android_install_notes,
        "android_install_notes_en": cfg.android_install_notes_en,
        "ios_install_notes": cfg.ios_install_notes,
        "ios_install_notes_en": cfg.ios_install_notes_en,
        "updated_at": cfg.updated_at.isoformat() if cfg.updated_at else None,
    }
    if include_admin_fields:
        data["max_apk_upload_mb"] = cfg.max_apk_upload_mb
        data["env_max_apk_upload_mb"] = int(getattr(settings, "APP_APK_MAX_UPLOAD_MB", 200))
    return data


def _validate_apk_archive(file_path: Path) -> None:
    """
    Validates file signature (ZIP magic bytes) and real Android APK package
    contents (`AndroidManifest.xml` + `classes.dex` or `lib/`), while guarding
    against path-traversal archive entries and zip-bombs.
    """
    with open(file_path, "rb") as fh:
        magic = fh.read(4)
    if magic != b"PK\x03\x04":
        raise PorasunaException(
            code="INVALID_APK_SIGNATURE",
            message="আপলোডকৃত ফাইলটি বৈধ Android APK (ZIP স্বাক্ষর) নয়।",
            status=400,
        )

    try:
        with zipfile.ZipFile(file_path, "r") as zf:
            infos = zf.infolist()
            if not infos or len(infos) > _MAX_ZIP_ENTRIES:
                raise PorasunaException(
                    code="INVALID_APK_STRUCTURE",
                    message="APK ফাইলের ভেতরের এন্ট্রি সংখ্যা গ্রহণযোগ্য সীমার বাইরে।",
                    status=400,
                )

            total_uncompressed = 0
            names = set()
            for info in infos:
                name = info.filename.replace("\\", "/")
                if name.startswith("/") or ".." in name.split("/"):
                    raise PorasunaException(
                        code="UNSAFE_APK_ENTRY",
                        message="APK আর্কাইভে অনিরাপদ পাথ (path traversal) শনাক্ত হয়েছে।",
                        status=400,
                    )
                total_uncompressed += max(0, int(info.file_size))
                if total_uncompressed > _MAX_UNCOMPRESSED_BYTES:
                    raise PorasunaException(
                        code="APK_DECOMPRESSION_LIMIT",
                        message="APK আর্কাইভের আনকমপ্রেসড সাইজ সীমা অতিক্রম করেছে।",
                        status=400,
                    )
                names.add(name)

            if "AndroidManifest.xml" not in names:
                raise PorasunaException(
                    code="MISSING_ANDROID_MANIFEST",
                    message="ফাইলটিতে AndroidManifest.xml পাওয়া যায়নি; এটি বৈধ APK নয়।",
                    status=400,
                )

            has_code = any(
                n == "classes.dex"
                or (n.startswith("classes") and n.endswith(".dex"))
                or n.startswith("lib/")
                for n in names
            )
            if not has_code:
                raise PorasunaException(
                    code="INVALID_APK_PAYLOAD",
                    message="APK ফাইলে classes.dex বা native lib/ পাওয়া যায়নি।",
                    status=400,
                )
    except PorasunaException:
        raise
    except (zipfile.BadZipFile, OSError, ValueError):
        raise PorasunaException(
            code="CORRUPT_APK_FILE",
            message="APK ফাইলটি নষ্ট বা পড়ার অযোগ্য।",
            status=400,
        )


def _stream_file_range(abs_path: Path, start: int, length: int):
    remaining = length
    with open(abs_path, "rb") as fh:
        fh.seek(start)
        while remaining > 0:
            chunk = fh.read(min(_CHUNK_SIZE, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


def _build_analytics_summary() -> Dict[str, Any]:
    now = timezone.now()
    seven_days_ago = now - timedelta(days=7)
    counts = dict(
        AppDownloadEvent.objects.order_by()
        .values_list("event_type")
        .annotate(total=models.Count("id"))
    )
    downloads_7d = AppDownloadEvent.objects.filter(
        event_type="APK_DOWNLOAD_STARTED",
        created_at__gte=seven_days_ago,
    ).count()
    total_release_downloads = (
        AppRelease.objects.aggregate(s=models.Sum("download_count"))["s"] or 0
    )
    return {
        "total_downloads": total_release_downloads,
        "downloads_last_7d": downloads_7d,
        "apk_download_errors": counts.get("APK_DOWNLOAD_ERROR", 0),
        "pwa_guide_views": counts.get("PWA_GUIDE_VIEW", 0),
        "pwa_install_clicks": counts.get("PWA_INSTALL_CLICK", 0),
        "pwa_standalone_launches": counts.get("PWA_STANDALONE_LAUNCH", 0),
    }


def _record_audit(request, actor_user, action: str, resource_type: str, resource_id: str, payload: Dict[str, Any]) -> None:
    AuditLog.objects.create(
        actor_user=actor_user,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id),
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
        payload=payload,
    )


def _parse_release_uuid(raw_id: str) -> AppRelease:
    try:
        uid = uuid.UUID(str(raw_id).strip())
    except (ValueError, TypeError):
        raise NotFoundException(details={"message": "অ্যাপ রিলিজটি পাওয়া যায়নি।"})
    rel = AppRelease.objects.select_related("uploaded_by").filter(id=uid).first()
    if not rel:
        raise NotFoundException(details={"message": "অ্যাপ রিলিজটি পাওয়া যায়নি।"})
    return rel


# -----------------------------------------------------------------------------
# Public Endpoints (No Login Required)
# -----------------------------------------------------------------------------

@router.get("/public/app-distribution", tags=["App Distribution"], summary="Public active Android APK release & PWA configuration")
def public_get_app_distribution(request):
    cfg = _get_or_create_pwa_config()
    active_release = None
    if cfg.apk_distribution_enabled:
        rel = AppRelease.objects.filter(platform="ANDROID", is_active=True, is_archived=False).first()
        if rel:
            active_release = _serialize_public_release(rel)

    resp = JsonResponse(
        build_success_envelope(
            {
                "android_release": active_release,
                "pwa_config": _serialize_pwa_config(cfg),
            },
            request=request,
        )
    )
    resp["Cache-Control"] = "no-cache, no-store, must-revalidate"
    return resp


@router.get("/public/app-distribution/android/download", tags=["App Distribution"], summary="Stream active Android APK with proper MIME & Range support")
def public_download_android_apk(request, release_id: Optional[str] = None):
    cfg = _get_or_create_pwa_config()
    platform, device_category, browser_family = _detect_ua_meta(request)

    if not cfg.apk_distribution_enabled:
        raise PorasunaException(
            code="APK_DISTRIBUTION_DISABLED",
            message="Android APK ডাউনলোড সাময়িকভাবে বন্ধ রয়েছে।",
            status=503,
        )

    qs = AppRelease.objects.filter(platform="ANDROID", is_active=True, is_archived=False)
    if release_id:
        try:
            uid = uuid.UUID(release_id.strip())
            qs = qs.filter(id=uid)
        except (ValueError, TypeError):
            raise NotFoundException(details={"message": "বৈধ সক্রিয় রিলিজ পাওয়া যায়নি।"})
    rel = qs.first()
    if not rel:
        raise NotFoundException(details={"message": "বর্তমানে কোনো সক্রিয় Android APK রিলিজ নেই।"})

    try:
        abs_path = _resolve_release_file(rel.storage_path)
    except ValueError:
        AppDownloadEvent.objects.create(
            release=rel,
            event_type="APK_DOWNLOAD_ERROR",
            platform=platform,
            device_category=device_category,
            browser_family=browser_family,
            version_name=rel.version_name,
            status_code=500,
            error_code="INVALID_STORAGE_PATH",
        )
        raise PorasunaException(
            code="APK_FILE_UNAVAILABLE",
            message="APK ফাইলটি সার্ভার স্টোরেজে নিরাপদে পাওয়া যায়নি।",
            status=500,
        )

    if not abs_path.exists() or not abs_path.is_file():
        AppDownloadEvent.objects.create(
            release=rel,
            event_type="APK_DOWNLOAD_ERROR",
            platform=platform,
            device_category=device_category,
            browser_family=browser_family,
            version_name=rel.version_name,
            status_code=404,
            error_code="FILE_MISSING",
        )
        raise NotFoundException(details={"message": "APK ফাইলটি সার্ভার স্টোরেজে পাওয়া যায়নি।"})

    file_size = abs_path.stat().st_size
    safe_filename = f"porasuna-v{re.sub(r'[^A-Za-z0-9._-]+', '-', rel.version_name)}.apk"
    range_header = str(request.headers.get("Range") or request.META.get("HTTP_RANGE") or "").strip()

    # Handle RFC 7233 single-range resumable downloads without double counting retries.
    if range_header.startswith("bytes="):
        spec = range_header[len("bytes="):].split(",", 1)[0].strip()
        match = re.match(r"^(\d*)-(\d*)$", spec)
        if not match:
            return HttpResponse(status=416, headers={"Content-Range": f"bytes */{file_size}"})
        start_s, end_s = match.groups()
        if start_s == "" and end_s == "":
            return HttpResponse(status=416, headers={"Content-Range": f"bytes */{file_size}"})
        if start_s == "":
            suffix = int(end_s)
            start = max(0, file_size - suffix)
            end = file_size - 1
        else:
            start = int(start_s)
            end = int(end_s) if end_s else file_size - 1
        if start >= file_size or start > end:
            return HttpResponse(status=416, headers={"Content-Range": f"bytes */{file_size}"})
        end = min(end, file_size - 1)
        length = end - start + 1

        if start == 0:
            AppRelease.objects.filter(id=rel.id).update(download_count=F("download_count") + 1)
            AppDownloadEvent.objects.create(
                release=rel,
                event_type="APK_DOWNLOAD_STARTED",
                platform=platform,
                device_category=device_category,
                browser_family=browser_family,
                version_name=rel.version_name,
                status_code=206,
            )

        resp = StreamingHttpResponse(
            _stream_file_range(abs_path, start, length),
            status=206,
            content_type=APK_MIME_TYPE,
        )
        resp["Content-Range"] = f"bytes {start}-{end}/{file_size}"
        resp["Content-Length"] = str(length)
    else:
        AppRelease.objects.filter(id=rel.id).update(download_count=F("download_count") + 1)
        AppDownloadEvent.objects.create(
            release=rel,
            event_type="APK_DOWNLOAD_STARTED",
            platform=platform,
            device_category=device_category,
            browser_family=browser_family,
            version_name=rel.version_name,
            status_code=200,
        )
        resp = FileResponse(open(abs_path, "rb"), content_type=APK_MIME_TYPE)
        resp["Content-Length"] = str(file_size)

    resp["Content-Disposition"] = f'attachment; filename="{safe_filename}"'
    resp["Accept-Ranges"] = "bytes"
    resp["X-Content-Type-Options"] = "nosniff"
    resp["X-SHA256-Checksum"] = rel.sha256_checksum
    resp["ETag"] = f'"{rel.sha256_checksum}"'
    resp["Cache-Control"] = "public, max-age=300"
    return resp


class PublicAppEventInput(Schema):
    event_type: str
    platform: Optional[str] = None
    device_category: Optional[str] = None
    browser_family: Optional[str] = None
    version_name: Optional[str] = None
    error_code: Optional[str] = None
    release_id: Optional[str] = None


@router.post("/public/app-distribution/events", tags=["App Distribution"], summary="Track PWA guidance or APK error events (privacy-minimal)")
def public_track_app_distribution_event(request, payload: PublicAppEventInput):
    event_type = (payload.event_type or "").strip().upper()
    if event_type not in ALLOWED_PUBLIC_EVENTS:
        raise PorasunaException(
            code="INVALID_EVENT_TYPE",
            message="অবৈধ ইভেন্ট টাইপ।",
            status=400,
        )

    ua_plat, ua_device, ua_browser = _detect_ua_meta(request)
    plat = (payload.platform or ua_plat).strip().upper()
    if plat not in ALLOWED_PLATFORMS:
        plat = ua_plat

    rel = None
    if payload.release_id:
        try:
            uid = uuid.UUID(payload.release_id.strip())
            rel = AppRelease.objects.filter(id=uid).first()
        except (ValueError, TypeError):
            rel = None

    AppDownloadEvent.objects.create(
        release=rel,
        event_type=event_type,
        platform=plat,
        device_category=(payload.device_category or ua_device)[:32],
        browser_family=(payload.browser_family or ua_browser)[:32],
        version_name=(payload.version_name or (rel.version_name if rel else ""))[:32],
        error_code=(payload.error_code or "")[:64],
    )
    return build_success_envelope({"recorded": True, "event_type": event_type}, request=request)


# -----------------------------------------------------------------------------
# Admin Endpoints (RBAC Protected + Audited)
# -----------------------------------------------------------------------------

@router.get("/admin/app-releases", tags=["Admin App Distribution"], summary="Admin list all APK releases and analytics")
def admin_list_app_releases(request):
    check_capability(request, "settings.system_configuration")
    cfg = _get_or_create_pwa_config()
    releases = AppRelease.objects.select_related("uploaded_by").all().order_by("-is_active", "-version_code", "-created_at")
    return build_success_envelope(
        {
            "releases": [_serialize_admin_release(r) for r in releases],
            "analytics": _build_analytics_summary(),
            "pwa_config": _serialize_pwa_config(cfg, include_admin_fields=True),
        },
        request=request,
    )


@router.post("/admin/app-releases", tags=["Admin App Distribution"], summary="Admin upload, verify, and store a new Android APK release")
def admin_upload_app_release(
    request,
    file: UploadedFile = File(...),
    version_name: str = Form(...),
    version_code: int = Form(1),
    min_android_version: str = Form("Android 6.0+"),
    release_notes: str = Form(""),
    release_notes_en: str = Form(""),
    activate_now: bool = Form(True),
):
    admin_user = check_capability(request, "settings.system_configuration")
    cfg = _get_or_create_pwa_config()

    clean_version = (version_name or "").strip()
    if not _VERSION_RE.match(clean_version):
        raise PorasunaException(
            code="INVALID_VERSION_NAME",
            message="সঠিক অ্যাপ ভার্সন নাম লিখুন (যেমন: 1.0.1)।",
            status=400,
        )
    if int(version_code) < 1:
        raise PorasunaException(
            code="INVALID_VERSION_CODE",
            message="ভার্শন কোড কমপক্ষে ১ হতে হবে।",
            status=400,
        )

    orig_name = os.path.basename(str(getattr(file, "name", "") or "release.apk"))
    if not orig_name.lower().endswith(".apk"):
        raise PorasunaException(
            code="INVALID_APK_EXTENSION",
            message="শুধুমাত্র .apk এক্সটেনশনযুক্ত ফাইল আপলোড করা যাবে।",
            status=400,
        )

    content_type = str(getattr(file, "content_type", "") or "").lower().split(";", 1)[0].strip()
    if content_type not in ALLOWED_UPLOAD_MIMES:
        raise PorasunaException(
            code="INVALID_APK_MIME",
            message="অসমর্থিত ফাইল MIME টাইপ। অনুগ্রহ করে বৈধ Android APK আপলোড করুন।",
            status=400,
        )

    max_bytes = _get_max_upload_bytes(cfg)
    declared_size = getattr(file, "size", None)
    if declared_size is not None and int(declared_size) > max_bytes:
        raise PorasunaException(
            code="APK_FILE_TOO_LARGE",
            message=f"APK সাইজ সর্বোচ্চ {max_bytes // (1024 * 1024)} MB হতে পারবে।",
            status=413,
        )

    releases_root = _get_releases_root()
    now = datetime.now()
    rel_dir = Path("android") / now.strftime("%Y") / now.strftime("%m")
    target_dir = releases_root / rel_dir
    target_dir.mkdir(parents=True, exist_ok=True)
    file_uuid = uuid.uuid4().hex
    rel_storage_path = f"{rel_dir.as_posix()}/{file_uuid}.apk"
    final_abs_path = target_dir / f"{file_uuid}.apk"

    fd, tmp_path_str = tempfile.mkstemp(prefix=".tmp_apk_", suffix=".apk", dir=str(target_dir))
    tmp_path = Path(tmp_path_str)
    hasher = hashlib.sha256()
    size_bytes = 0
    try:
        with os.fdopen(fd, "wb") as tmp_out:
            for chunk in file.chunks(chunk_size=_CHUNK_SIZE):
                size_bytes += len(chunk)
                if size_bytes > max_bytes:
                    raise PorasunaException(
                        code="APK_FILE_TOO_LARGE",
                        message=f"APK সাইজ সর্বোচ্চ {max_bytes // (1024 * 1024)} MB হতে পারবে।",
                        status=413,
                    )
                hasher.update(chunk)
                tmp_out.write(chunk)

        if size_bytes == 0:
            raise PorasunaException(
                code="EMPTY_APK_FILE",
                message="খালি APK ফাইল আপলোড করা যাবে না।",
                status=400,
            )

        _validate_apk_archive(tmp_path)

        try:
            os.chmod(tmp_path, 0o600)
        except OSError:
            pass
        shutil.move(str(tmp_path), str(final_abs_path))
    except Exception:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass
        raise

    sha256_hex = hasher.hexdigest()

    try:
        with transaction.atomic():
            if activate_now:
                AppRelease.objects.filter(platform="ANDROID", is_active=True).update(
                    is_active=False,
                    updated_at=timezone.now(),
                )
            rel = AppRelease.objects.create(
                platform="ANDROID",
                version_name=clean_version,
                version_code=int(version_code),
                storage_path=rel_storage_path,
                original_filename=orig_name[:255],
                file_size_bytes=size_bytes,
                sha256_checksum=sha256_hex,
                mime_type=APK_MIME_TYPE,
                min_android_version=(min_android_version or "Android 6.0+").strip()[:32],
                release_notes=(release_notes or "").strip(),
                release_notes_en=(release_notes_en or "").strip(),
                is_active=bool(activate_now),
                released_at=timezone.now() if activate_now else None,
                uploaded_by=admin_user,
            )
            _record_audit(
                request,
                admin_user,
                "APP_RELEASE_UPLOAD",
                "AppRelease",
                str(rel.id),
                {
                    "version_name": rel.version_name,
                    "version_code": rel.version_code,
                    "file_size_bytes": rel.file_size_bytes,
                    "sha256_checksum": rel.sha256_checksum,
                    "activated": rel.is_active,
                },
            )
    except Exception:
        if final_abs_path.exists():
            try:
                final_abs_path.unlink()
            except OSError:
                pass
        raise

    return build_success_envelope(
        {
            "message": f"Android APK v{rel.version_name} সফলভাবে আপলোড ও যাচাই করা হয়েছে।",
            "release": _serialize_admin_release(rel),
        },
        request=request,
    )


class UpdateAppReleaseInput(Schema):
    version_name: Optional[str] = None
    min_android_version: Optional[str] = None
    release_notes: Optional[str] = None
    release_notes_en: Optional[str] = None
    is_archived: Optional[bool] = None


@router.patch("/admin/app-releases/{release_id}", tags=["Admin App Distribution"], summary="Admin update app release notes or metadata")
def admin_update_app_release(request, release_id: str, payload: UpdateAppReleaseInput):
    admin_user = check_capability(request, "settings.system_configuration")
    rel = _parse_release_uuid(release_id)
    update_fields: List[str] = []

    if payload.version_name is not None:
        clean_v = payload.version_name.strip()
        if not _VERSION_RE.match(clean_v):
            raise PorasunaException(code="INVALID_VERSION_NAME", message="সঠিক ভার্সন নাম লিখুন।", status=400)
        rel.version_name = clean_v
        update_fields.append("version_name")
    if payload.min_android_version is not None:
        rel.min_android_version = payload.min_android_version.strip()[:32]
        update_fields.append("min_android_version")
    if payload.release_notes is not None:
        rel.release_notes = payload.release_notes.strip()
        update_fields.append("release_notes")
    if payload.release_notes_en is not None:
        rel.release_notes_en = payload.release_notes_en.strip()
        update_fields.append("release_notes_en")
    if payload.is_archived is not None:
        if payload.is_archived and rel.is_active:
            raise PorasunaException(
                code="CANNOT_ARCHIVE_ACTIVE_RELEASE",
                message="সক্রিয় রিলিজ আর্কাইভ করার আগে সেটি নিষ্ক্রিয় করুন।",
                status=400,
            )
        rel.is_archived = bool(payload.is_archived)
        update_fields.append("is_archived")

    if update_fields:
        rel.save(update_fields=[*update_fields, "updated_at"])
        _record_audit(
            request,
            admin_user,
            "APP_RELEASE_UPDATE",
            "AppRelease",
            str(rel.id),
            {"updated_fields": update_fields},
        )
    return build_success_envelope(
        {"message": "রিলিজ তথ্য আপডেট হয়েছে।", "release": _serialize_admin_release(rel)},
        request=request,
    )


@router.post("/admin/app-releases/{release_id}/activate", tags=["Admin App Distribution"], summary="Admin activate or restore an approved APK release")
def admin_activate_app_release(request, release_id: str):
    admin_user = check_capability(request, "settings.system_configuration")
    rel = _parse_release_uuid(release_id)
    abs_path = _resolve_release_file(rel.storage_path)
    if not abs_path.exists():
        raise NotFoundException(details={"message": "রিলিজটির APK ফাইল স্টোরেজে নেই।"})

    with transaction.atomic():
        AppRelease.objects.filter(platform=rel.platform, is_active=True).exclude(id=rel.id).update(
            is_active=False,
            updated_at=timezone.now(),
        )
        rel.is_active = True
        rel.is_archived = False
        rel.released_at = timezone.now()
        rel.save(update_fields=["is_active", "is_archived", "released_at", "updated_at"])
        _record_audit(
            request,
            admin_user,
            "APP_RELEASE_ACTIVATE",
            "AppRelease",
            str(rel.id),
            {"version_name": rel.version_name, "version_code": rel.version_code},
        )
    return build_success_envelope(
        {"message": f"v{rel.version_name} এখন পাবলিক ডাউনলোডের জন্য সক্রিয়।", "release": _serialize_admin_release(rel)},
        request=request,
    )


@router.post("/admin/app-releases/{release_id}/deactivate", tags=["Admin App Distribution"], summary="Admin deactivate an APK release")
def admin_deactivate_app_release(request, release_id: str):
    admin_user = check_capability(request, "settings.system_configuration")
    rel = _parse_release_uuid(release_id)
    rel.is_active = False
    rel.save(update_fields=["is_active", "updated_at"])
    _record_audit(
        request,
        admin_user,
        "APP_RELEASE_DEACTIVATE",
        "AppRelease",
        str(rel.id),
        {"version_name": rel.version_name},
    )
    return build_success_envelope(
        {"message": f"v{rel.version_name} নিষ্ক্রিয় করা হয়েছে।", "release": _serialize_admin_release(rel)},
        request=request,
    )


@router.delete("/admin/app-releases/{release_id}", tags=["Admin App Distribution"], summary="Admin delete an inactive APK release")
def admin_delete_app_release(request, release_id: str):
    admin_user = check_capability(request, "settings.system_configuration")
    rel = _parse_release_uuid(release_id)
    if rel.is_active:
        raise PorasunaException(
            code="CANNOT_DELETE_ACTIVE_RELEASE",
            message="সক্রিয় রিলিজ মুছতে হলে আগে সেটি নিষ্ক্রিয় করুন বা অন্য রিলিজ সক্রিয় করুন।",
            status=400,
        )

    rel_id = str(rel.id)
    version = rel.version_name
    storage_path = rel.storage_path
    rel.delete()

    try:
        abs_path = _resolve_release_file(storage_path)
        if abs_path.exists():
            abs_path.unlink()
    except (ValueError, OSError):
        pass

    _record_audit(
        request,
        admin_user,
        "APP_RELEASE_DELETE",
        "AppRelease",
        rel_id,
        {"version_name": version},
    )
    return build_success_envelope({"message": f"রিলিজ v{version} মুছে ফেলা হয়েছে।"}, request=request)


class UpdatePWAConfigInput(Schema):
    enabled: Optional[bool] = None
    apk_distribution_enabled: Optional[bool] = None
    show_ios_guide: Optional[bool] = None
    install_prompt_banner_enabled: Optional[bool] = None
    app_name: Optional[str] = None
    app_name_en: Optional[str] = None
    short_name: Optional[str] = None
    description: Optional[str] = None
    description_en: Optional[str] = None
    theme_color: Optional[str] = None
    background_color: Optional[str] = None
    display_mode: Optional[str] = None
    max_apk_upload_mb: Optional[int] = None
    android_install_notes: Optional[str] = None
    android_install_notes_en: Optional[str] = None
    ios_install_notes: Optional[str] = None
    ios_install_notes_en: Optional[str] = None


@router.get("/admin/pwa-config", tags=["Admin App Distribution"], summary="Admin get PWA & App Distribution settings")
def admin_get_pwa_config(request):
    check_capability(request, "settings.system_configuration")
    cfg = _get_or_create_pwa_config()
    return build_success_envelope(
        {
            "pwa_config": _serialize_pwa_config(cfg, include_admin_fields=True),
            "analytics": _build_analytics_summary(),
        },
        request=request,
    )


@router.put("/admin/pwa-config", tags=["Admin App Distribution"], summary="Admin update PWA & App Distribution settings")
def admin_update_pwa_config(request, payload: UpdatePWAConfigInput):
    admin_user = check_capability(request, "settings.system_configuration")
    cfg = _get_or_create_pwa_config()
    env_max = int(getattr(settings, "APP_APK_MAX_UPLOAD_MB", 200))
    changed: List[str] = []

    for field in (
        "enabled",
        "apk_distribution_enabled",
        "show_ios_guide",
        "install_prompt_banner_enabled",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(cfg, field, bool(val))
            changed.append(field)

    for field, limit in (
        ("app_name", 120),
        ("app_name_en", 120),
        ("short_name", 60),
        ("description", 500),
        ("description_en", 500),
        ("android_install_notes", 1000),
        ("android_install_notes_en", 1000),
        ("ios_install_notes", 1000),
        ("ios_install_notes_en", 1000),
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(cfg, field, str(val).strip()[:limit])
            changed.append(field)

    for color_field in ("theme_color", "background_color"):
        val = getattr(payload, color_field)
        if val is not None:
            c = val.strip()
            if not _HEX_COLOR_RE.match(c):
                raise PorasunaException(
                    code="INVALID_COLOR",
                    message=f"{color_field} অবশ্যই বৈধ হেক্স রঙ হতে হবে (যেমন #075E59)।",
                    status=400,
                )
            setattr(cfg, color_field, c)
            changed.append(color_field)

    if payload.display_mode is not None:
        dm = payload.display_mode.strip().lower()
        if dm not in ALLOWED_DISPLAY_MODES:
            raise PorasunaException(code="INVALID_DISPLAY_MODE", message="অবৈধ display_mode।", status=400)
        cfg.display_mode = dm
        changed.append("display_mode")

    if payload.max_apk_upload_mb is not None:
        cfg.max_apk_upload_mb = max(10, min(env_max, int(payload.max_apk_upload_mb)))
        changed.append("max_apk_upload_mb")

    cfg.updated_by = admin_user
    cfg.save()
    _record_audit(
        request,
        admin_user,
        "PWA_CONFIG_UPDATE",
        "PWAConfiguration",
        cfg.id,
        {"changed_fields": changed},
    )
    return build_success_envelope(
        {
            "message": "PWA ও অ্যাপ ডিস্ট্রিবিউশন সেটিংস সংরক্ষিত হয়েছে।",
            "pwa_config": _serialize_pwa_config(cfg, include_admin_fields=True),
        },
        request=request,
    )
