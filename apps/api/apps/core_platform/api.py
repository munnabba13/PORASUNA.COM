# -*- coding: utf-8 -*-
from typing import Any, Dict, Optional, List
import csv
import io
import math
import uuid
import json
import sys
from datetime import timedelta
from django.conf import settings
from django.db import models
from django.utils import timezone
from ninja import Router, Schema, Body
from django.http import JsonResponse, HttpResponse
from apps.core_platform.envelopes import build_success_envelope, build_error_envelope
from apps.core_platform.health import check_liveness, check_readiness, check_deep_health
from apps.core_platform.exceptions import PorasunaException, NotFoundException, ForbiddenException
from apps.core_platform.models import PlatformSetting, AuditLog, TransactionalOutboxEvent
from apps.core_platform.cms_settings import (
    validate_hero_slides_setting as _validate_hero_slides_setting,
    validate_platform_setting_value,
    get_live_stats_metrics,
    resolve_dynamic_stats_counters,
    FRONTEND_CMS_DEFAULTS,
    CMS_EXPORT_KEYS,
)
from apps.core_platform.outbox import process_single_outbox_event, process_pending_outbox_events
from apps.users_auth.api import check_admin_permission, check_capability, get_client_ip, _normalize_ip_address
from apps.users_auth.models import User
from apps.core_platform.testimonials import router as testimonials_router
from apps.core_platform.notifications import router as notifications_router
from apps.core_platform.app_distribution import router as app_distribution_router

_SENSITIVE_SETTING_FRAGMENTS = ("secret", "private_key", "password", "webhook", "api_key", "token")


def _csv_safe(val: Any) -> str:
    s = str(val if val is not None else "")
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def _ensure_safe_public_setting(setting_id: str, is_public: bool) -> None:
    if is_public and any(frag in setting_id for frag in _SENSITIVE_SETTING_FRAGMENTS):
        raise PorasunaException(
            message="স্পর্শকাতর কনফিগারেশন কী কখনোই পাবলিক করা যাবে না।",
            code="SENSITIVE_SETTING_CANNOT_BE_PUBLIC",
            status=400,
        )

router = Router()
router.add_router("", testimonials_router)
router.add_router("", notifications_router)
router.add_router("", app_distribution_router)

class TestMutationSchema(Schema):
    action: str
    course_id: Optional[str] = None

@router.get("/health", tags=["System Health"], operation_id="core_get_health")
def get_health(request):
    """GET /api/v1/health (§10.16) - Liveness Probe"""
    data = check_liveness()
    return build_success_envelope(data, request=request)

@router.get("/health/live", tags=["System Health"], operation_id="core_get_health_live")
def get_health_live(request):
    """GET /api/v1/health/live - Liveness Probe Alias"""
    data = check_liveness()
    return build_success_envelope(data, request=request)

@router.get("/ready", tags=["System Health"])
def get_ready(request):
    """GET /api/v1/ready (§10.17) - Readiness Probe with Universal Envelope"""
    data = check_readiness()
    status_code = 200 if data["healthy"] else 503
    envelope = build_success_envelope(data, request=request)
    return JsonResponse(envelope, status=status_code)

@router.get("/health/ready", tags=["System Health"])
def get_deep_health(request):
    """GET /api/v1/health/ready (SEC-GATE-20) - Deep Production Health Probe"""
    data = check_deep_health()
    status_code = 200 if data.get("status") == "healthy" else 503
    return JsonResponse(data, status=status_code)


@router.get("/admin/system/health", tags=["System Health"], summary="Admin Comprehensive System Diagnostics")
def admin_system_health_endpoint(request):
    """GET /api/v1/admin/system/health - Full Diagnostic Metrics for Admin Dashboard"""
    import sys
    import platform
    import shutil
    import django
    from django.db import connection

    check_capability(request, ("settings.system_configuration", "reports.view_analytics"))
    deep = check_deep_health()
    readiness = check_readiness()

    disk_total_gb = 0
    disk_free_gb = 0
    disk_used_percent = 0
    try:
        total, used, free = shutil.disk_usage(".")
        disk_total_gb = round(total / (1024**3), 2)
        disk_free_gb = round(free / (1024**3), 2)
        disk_used_percent = round((used / total) * 100, 1)
    except Exception:
        pass

    outbox_pending = TransactionalOutboxEvent.objects.filter(status='PENDING').count()
    outbox_failed = TransactionalOutboxEvent.objects.filter(status='FAILED').count()

    data = {
        "deep": deep,
        "readiness": readiness,
        "metrics": {
            "db_engine": connection.vendor,
            "python_version": platform.python_version(),
            "django_version": django.get_version(),
            "os_name": platform.system(),
            "outbox_pending": outbox_pending,
            "outbox_failed": outbox_failed,
            "disk_total_gb": disk_total_gb,
            "disk_free_gb": disk_free_gb,
            "disk_used_percent": disk_used_percent,
        }
    }
    return build_success_envelope(data, request=request)

def _ensure_test_endpoints_enabled():
    """Block diagnostic test routes in production unless DEBUG or automated test runner is active."""
    if not (getattr(settings, "DEBUG", False) or "test" in sys.argv or getattr(settings, "TESTING", False)):
        raise NotFoundException(details={"message": "রিসোর্সটি পাওয়া যায়নি।"})


@router.get("/test/envelope", tags=["Testing"])
def test_success_envelope(request, name: Optional[str] = "Student"):
    """Test endpoint verifying the standard success envelope."""
    _ensure_test_endpoints_enabled()
    return build_success_envelope({"greeting": f"স্বাগতম, {name}!", "role": "STUDENT"}, request=request)

@router.post("/test/error", tags=["Testing"])
def test_error_envelope(request, code: str = "INVALID_CREDENTIALS"):
    """Test endpoint verifying the standard error envelope."""
    _ensure_test_endpoints_enabled()
    raise PorasunaException(code=code)

@router.post("/test/idempotent-mutation", tags=["Testing"])
def test_idempotent_mutation(request, payload: TestMutationSchema):
    """Test endpoint verifying Idempotency-Key caching and 409 conflict detection."""
    _ensure_test_endpoints_enabled()
    return build_success_envelope({
        "mutation_id": "mut_12345",
        "received_payload": payload.dict(),
        "action": "PROCESSED"
    }, request=request)


# -----------------------------------------------------------------------------
# Admin Core Platform & Logs Endpoints (Domain 5)
# -----------------------------------------------------------------------------

class CreatePlatformSettingInput(Schema):
    id: str
    value: Any = {}
    description: Optional[str] = None
    is_public: bool = False


class CreateOutboxEventInput(Schema):
    event_type: str
    payload: Dict[str, Any] = {}
    status: str = "PENDING"


# --- 1. Platform Settings ---

@router.get("/public/settings", tags=["Public Platform Settings"], summary="Public endpoint to fetch public platform & frontend configuration")
def public_get_platform_settings(request):
    """Returns all public settings as a dictionary of key-values for frontend rendering."""
    settings = PlatformSetting.objects.filter(is_public=True)
    data = {s.id: s.value for s in settings}
    if "frontend_stats_counters" in data:
        data["frontend_stats_counters"] = resolve_dynamic_stats_counters(data["frontend_stats_counters"])
    try:
        from apps.commerce.manual_payments import ManualPaymentAccountService
        data["payment_gateways_config"] = ManualPaymentAccountService.enrich_public_payment_config(
            data.get("payment_gateways_config")
        )
    except Exception as exc:
        import logging
        logging.getLogger(__name__).warning("Failed to enrich public payment_gateways_config: %s", exc)
    resp = JsonResponse(build_success_envelope(data, request=request))
    resp["Cache-Control"] = "no-cache, no-store, must-revalidate"
    resp["Pragma"] = "no-cache"
    resp["Expires"] = "0"
    return resp


@router.get("/admin/platform-settings", summary="Admin list platform configuration settings")
def admin_list_platform_settings(
    request,
    search: Optional[str] = None,
    is_public: Optional[str] = None,
):
    check_capability(request, "settings.system_configuration")
    qs = PlatformSetting.objects.all().order_by("id")

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(id__icontains=search) |
            models.Q(description__icontains=search)
        )

    if is_public and is_public.lower() != "all":
        if is_public.lower() in ("true", "1", "yes"):
            qs = qs.filter(is_public=True)
        elif is_public.lower() in ("false", "0", "no"):
            qs = qs.filter(is_public=False)

    rows = list(qs)
    setting_ids = [s.id for s in rows]
    latest_audits: Dict[str, AuditLog] = {}
    if setting_ids:
        audit_qs = (
            AuditLog.objects.select_related("actor_user")
            .filter(resource_type="PlatformSetting", resource_id__in=setting_ids)
            .order_by("-created_at")
        )
        for al in audit_qs:
            if al.resource_id not in latest_audits:
                latest_audits[al.resource_id] = al

    data = []
    for s in rows:
        latest_audit = latest_audits.get(s.id)
        actor_name = (
            f"{latest_audit.actor_user.first_name} {latest_audit.actor_user.last_name or ''}".strip()
            if latest_audit and latest_audit.actor_user
            else ("System" if latest_audit else None)
        )
        data.append(
            {
                "id": s.id,
                "value": s.value,
                "description": s.description or "",
                "is_public": s.is_public,
                "updated_at": s.updated_at.strftime("%b %d, %Y, %I:%M %p"),
                "updated_at_iso": s.updated_at.isoformat(),
                "last_actor_name": actor_name,
                "last_action": latest_audit.action if latest_audit else None,
            }
        )
    return build_success_envelope(data, request=request)


@router.get("/admin/platform-settings/summary", summary="Admin fetch DB-wide platform settings counts")
def admin_platform_settings_summary(request):
    check_capability(request, "settings.system_configuration")
    total = PlatformSetting.objects.count()
    public_count = PlatformSetting.objects.filter(is_public=True).count()
    return build_success_envelope({
        "total": total,
        "public": public_count,
        "private": total - public_count,
    }, request=request)


@router.get("/admin/platform-settings/live-stats-metrics", summary="Admin fetch live DB metrics for Stats Counters CMS")
def admin_live_stats_metrics(request):
    check_capability(request, ("settings.system_configuration", "reports.view_analytics"))
    return build_success_envelope(get_live_stats_metrics(), request=request)


class ImportCmsBundleInput(Schema):
    settings: Dict[str, Any] = {}


@router.get("/admin/platform-settings/export-bundle", summary="Admin export all Frontend CMS configuration keys as JSON")
def admin_export_cms_bundle(request):
    check_capability(request, "settings.system_configuration")
    existing = {s.id: s for s in PlatformSetting.objects.filter(id__in=CMS_EXPORT_KEYS)}
    exported: Dict[str, Any] = {}
    for key in CMS_EXPORT_KEYS:
        if key in existing:
            exported[key] = existing[key].value
        elif key in FRONTEND_CMS_DEFAULTS:
            exported[key] = FRONTEND_CMS_DEFAULTS[key]["value"]
        elif key == "bkash_live_enabled":
            exported[key] = {"enabled": False}
    return build_success_envelope(
        {
            "version": "1.0",
            "exported_at": timezone.now().isoformat(),
            "keys": CMS_EXPORT_KEYS,
            "settings": exported,
        },
        request=request,
    )


@router.post("/admin/platform-settings/import-bundle", summary="Admin validate and import full Frontend CMS JSON backup")
def admin_import_cms_bundle(request, payload: ImportCmsBundleInput):
    from django.db import transaction

    admin_user = check_capability(request, "settings.system_configuration")
    incoming = payload.settings or {}
    if not isinstance(incoming, dict) or not incoming:
        raise PorasunaException(
            message="ইমপোর্ট ফাইলে বৈধ CMS সেটিংস পাওয়া যায়নি।",
            code="EMPTY_IMPORT_BUNDLE",
            status=400,
        )

    allowed_set = set(CMS_EXPORT_KEYS)
    validated_entries: List[tuple[str, Any, str, bool]] = []
    for raw_key, raw_val in incoming.items():
        key = str(raw_key).strip().lower().replace(" ", "_")
        if key not in allowed_set:
            continue
        if key == "bkash_live_enabled":
            norm_val = validate_platform_setting_value("bkash_live_enabled", raw_val)
            desc = "Enable bKash Live Payment Gateway"
            is_pub = True
        else:
            norm_val = validate_platform_setting_value(key, raw_val)
            spec = FRONTEND_CMS_DEFAULTS.get(key, {})
            desc = str(spec.get("description", key))
            is_pub = bool(spec.get("is_public", True))
        validated_entries.append((key, norm_val, desc, is_pub))

    if not validated_entries:
        raise PorasunaException(
            message="ইমপোর্ট ফাইলে স্বীকৃত কোনো ফ্রন্টএন্ড CMS কী পাওয়া যায়নি।",
            code="NO_VALID_CMS_KEYS",
            status=400,
        )

    imported_keys: List[str] = []
    with transaction.atomic():
        for key, norm_val, desc, is_pub in validated_entries:
            existing = PlatformSetting.objects.filter(id=key).first()
            previous_value = existing.value if existing else None
            setting, created = PlatformSetting.objects.update_or_create(
                id=key,
                defaults={
                    "value": norm_val,
                    "description": desc,
                    "is_public": is_pub,
                },
            )
            AuditLog.objects.create(
                actor_user=admin_user,
                action="PLATFORM_SETTING_CREATE" if created else "PLATFORM_SETTING_IMPORT",
                resource_type="PlatformSetting",
                resource_id=setting.id,
                ip_address=_normalize_ip_address(get_client_ip(request)),
                user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
                payload={
                    "is_public": setting.is_public,
                    "previous_value": previous_value,
                    "new_value": norm_val,
                    "source": "json_bundle_import",
                },
            )
            imported_keys.append(key)

    return build_success_envelope(
        {
            "message": f"{len(imported_keys)}টি CMS সেটিং সফলভাবে ইমপোর্ট ও অডিট-লগ করা হয়েছে।",
            "imported_keys": imported_keys,
        },
        request=request,
    )


@router.post("/admin/platform-settings", summary="Admin create or update platform configuration setting")
def admin_save_platform_setting(request, payload: CreatePlatformSettingInput):
    from django.db import transaction

    admin_user = check_capability(request, "settings.system_configuration")
    setting_id = payload.id.strip().lower().replace(" ", "_")
    _ensure_safe_public_setting(setting_id, bool(payload.is_public))
    normalized_value = validate_platform_setting_value(setting_id, payload.value)

    with transaction.atomic():
        existing = PlatformSetting.objects.filter(id=setting_id).first()
        previous_value = existing.value if existing else None

        setting, created = PlatformSetting.objects.update_or_create(
            id=setting_id,
            defaults={
                "value": normalized_value,
                "description": payload.description.strip() if payload.description else "",
                "is_public": payload.is_public,
            }
        )

        if setting_id == "payment_gateways_config" and isinstance(normalized_value, dict):
            from apps.commerce.manual_payments import ManualPaymentAccountService
            ManualPaymentAccountService.sync_from_platform_setting(
                normalized_value,
                actor_user=admin_user,
                ip_address=_normalize_ip_address(get_client_ip(request)),
                user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
            )

        AuditLog.objects.create(
            actor_user=admin_user,
            action="PLATFORM_SETTING_CREATE" if created else "PLATFORM_SETTING_UPDATE",
            resource_type="PlatformSetting",
            resource_id=setting.id,
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
            payload={
                "is_public": setting.is_public,
                "previous_value": previous_value,
                "new_value": normalized_value,
            },
        )

    action_str = "যোগ" if created else "আপডেট"
    return build_success_envelope({
        "message": f"প্ল্যাটফর্ম সেটিং '{setting.id}' সফলভাবে {action_str} করা হয়েছে।",
        "setting": {
            "id": setting.id,
            "is_public": setting.is_public,
            "description": setting.description,
        }
    }, request=request)


@router.get("/admin/platform-settings/{setting_id}/history", summary="Admin list change history snapshots for a platform setting")
def admin_get_platform_setting_history(request, setting_id: str, limit: int = 12):
    check_capability(request, "settings.system_configuration")
    normalized_id = setting_id.strip().lower().replace(" ", "_")
    logs = (
        AuditLog.objects.select_related("actor_user")
        .filter(resource_type="PlatformSetting", resource_id=normalized_id)
        .order_by("-created_at")[: max(1, min(30, limit))]
    )
    data = [
        {
            "id": str(l.id),
            "action": l.action,
            "actor_name": f"{l.actor_user.first_name} {l.actor_user.last_name or ''}".strip() if l.actor_user else "System",
            "actor_email": l.actor_user.email if l.actor_user else None,
            "created_at": l.created_at.strftime("%b %d, %Y, %I:%M %p"),
            "previous_value": (l.payload or {}).get("previous_value"),
            "new_value": (l.payload or {}).get("new_value"),
        }
        for l in logs
    ]
    return build_success_envelope(data, request=request)


@router.post("/admin/platform-settings/{setting_id}/toggle-public", summary="Admin toggle is_public on platform setting")
def admin_toggle_platform_setting_public(request, setting_id: str):
    admin_user = check_capability(request, "settings.system_configuration")
    setting = PlatformSetting.objects.filter(id=setting_id).first()
    if not setting:
        raise NotFoundException(details={"message": "প্ল্যাটফর্ম সেটিং পাওয়া যায়নি।"})

    _ensure_safe_public_setting(setting.id, not setting.is_public)

    prev_public = setting.is_public
    setting.is_public = not setting.is_public
    setting.save(update_fields=["is_public", "updated_at"])

    try:
        AuditLog.objects.create(
            actor_user=admin_user,
            action="PLATFORM_SETTING_TOGGLE_PUBLIC",
            resource_type="PlatformSetting",
            resource_id=setting.id,
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
            payload={"previous_is_public": prev_public, "new_is_public": setting.is_public},
        )
    except Exception as exc:
        import logging
        logging.getLogger(__name__).warning("Failed to enrich public payment_gateways_config: %s", exc)

    status_label = "পাবলিক" if setting.is_public else "প্রাইভেট"
    return build_success_envelope({
        "message": f"সেটিং '{setting.id}' এখন {status_label}।",
        "id": setting.id,
        "is_public": setting.is_public,
    }, request=request)


@router.delete("/admin/platform-settings/{setting_id}", summary="Admin delete platform setting")
def admin_delete_platform_setting(request, setting_id: str):
    admin_user = check_capability(request, "settings.system_configuration")
    setting = PlatformSetting.objects.filter(id=setting_id).first()
    if not setting:
        raise NotFoundException(details={"message": "প্ল্যাটফর্ম সেটিং পাওয়া যায়নি।"})

    s_id = setting.id
    deleted_snapshot = {
        "is_public": setting.is_public,
        "description": setting.description,
        "previous_value": setting.value,
    }
    setting.delete()

    try:
        AuditLog.objects.create(
            actor_user=admin_user,
            action="PLATFORM_SETTING_DELETE",
            resource_type="PlatformSetting",
            resource_id=s_id,
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
            payload=deleted_snapshot,
        )
    except Exception as exc:
        import logging
        logging.getLogger(__name__).warning("Failed to enrich public payment_gateways_config: %s", exc)

    return build_success_envelope({
        "message": f"প্ল্যাটফর্ম সেটিং '{s_id}' মুছে ফেলা হয়েছে।"
    }, request=request)


# --- 2. Audit Logs ---

def _build_audit_logs_queryset(
    search: Optional[str] = None,
    action: Optional[str] = None,
    resource_type: Optional[str] = None,
    date_filter: Optional[str] = None,
):
    qs = AuditLog.objects.select_related("actor_user").all().order_by("-created_at")
    if search:
        s = search.strip()
        qs = qs.filter(
            models.Q(action__icontains=s) |
            models.Q(resource_type__icontains=s) |
            models.Q(resource_id__icontains=s) |
            models.Q(actor_user__email__icontains=s) |
            models.Q(actor_user__phone__icontains=s) |
            models.Q(ip_address__icontains=s)
        )
    if action and action.upper() != "ALL":
        qs = qs.filter(action__iexact=action)
    if resource_type and resource_type.upper() != "ALL":
        qs = qs.filter(resource_type__iexact=resource_type)
    if date_filter and date_filter.lower() != "all":
        now = timezone.now()
        if date_filter == "today":
            qs = qs.filter(created_at__date=now.date())
        elif date_filter == "last_7_days":
            qs = qs.filter(created_at__gte=now - timedelta(days=7))
        elif date_filter == "this_month":
            qs = qs.filter(created_at__year=now.year, created_at__month=now.month)
        elif date_filter == "this_year":
            qs = qs.filter(created_at__year=now.year)
    return qs


@router.get("/admin/audit-logs/options", summary="Admin get audit log action, resource types, and DB-wide counts")
def admin_audit_logs_options(request):
    check_capability(request, "settings.system_configuration")
    actions = sorted(list(AuditLog.objects.values_list("action", flat=True).distinct()))
    resource_types = sorted(list(AuditLog.objects.values_list("resource_type", flat=True).distinct()))
    now = timezone.now()
    total = AuditLog.objects.count()
    today_count = AuditLog.objects.filter(created_at__date=now.date()).count()
    return build_success_envelope({
        "actions": actions,
        "resource_types": resource_types,
        "counts": {
            "total": total,
            "today": today_count,
            "unique_actions": len(actions),
            "unique_resources": len(resource_types),
        },
    }, request=request)


@router.get("/admin/audit-logs/export.csv", summary="Admin export filtered audit logs as CSV")
def admin_export_audit_logs_csv(
    request,
    search: Optional[str] = None,
    action: Optional[str] = None,
    resource_type: Optional[str] = None,
    date_filter: Optional[str] = None,
):
    check_capability(request, "settings.system_configuration")
    qs = _build_audit_logs_queryset(search=search, action=action, resource_type=resource_type, date_filter=date_filter)[:2000]
    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow(["ID", "Created At", "Actor Name", "Actor Email", "Action", "Resource Type", "Resource ID", "IP Address", "Payload"])
    for l in qs:
        actor_name = f"{l.actor_user.first_name} {l.actor_user.last_name or ''}".strip() if l.actor_user else "System Engine"
        writer.writerow([
            _csv_safe(str(l.id)),
            l.created_at.strftime("%Y-%m-%d %H:%M:%S"),
            _csv_safe(actor_name),
            _csv_safe(l.actor_user.email if l.actor_user else ""),
            _csv_safe(l.action),
            _csv_safe(l.resource_type),
            _csv_safe(l.resource_id),
            _csv_safe(l.ip_address),
            _csv_safe(json.dumps(l.payload or {}, ensure_ascii=False)),
        ])
    resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = 'attachment; filename="audit_logs.csv"'
    resp["Cache-Control"] = "no-store"
    return resp


@router.get("/admin/audit-logs", summary="Admin list immutable security audit logs with pagination")
def admin_list_audit_logs(
    request,
    search: Optional[str] = None,
    action: Optional[str] = None,
    resource_type: Optional[str] = None,
    date_filter: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    limit: Optional[int] = None,
):
    check_capability(request, "settings.system_configuration")
    qs = _build_audit_logs_queryset(search=search, action=action, resource_type=resource_type, date_filter=date_filter)
    total = qs.count()
    eff_size = max(1, min(200, limit if limit is not None else page_size))
    eff_page = max(1, page)
    total_pages = max(1, math.ceil(total / eff_size)) if total > 0 else 1
    if eff_page > total_pages:
        eff_page = total_pages
    offset = (eff_page - 1) * eff_size
    logs = qs[offset:offset + eff_size]

    data = [
        {
            "id": str(l.id),
            "action": l.action,
            "resource_type": l.resource_type,
            "resource_id": l.resource_id,
            "actor_name": f"{l.actor_user.first_name} {l.actor_user.last_name or ''}".strip() if l.actor_user else "System Engine",
            "actor_email": l.actor_user.email if l.actor_user else None,
            "ip_address": l.ip_address,
            "user_agent": l.user_agent,
            "payload": l.payload,
            "created_at": l.created_at.strftime("%b %d, %Y, %I:%M %p"),
            "created_at_iso": l.created_at.isoformat(),
        }
        for l in logs
    ]
    return build_success_envelope(
        data,
        request=request,
        pagination={
            "page": eff_page,
            "page_size": eff_size,
            "total": total,
            "total_pages": total_pages,
        },
    )


# --- 3. Transactional Outbox Events ---

def _build_outbox_queryset(
    search: Optional[str] = None,
    status: Optional[str] = None,
    event_type: Optional[str] = None,
    date_filter: Optional[str] = None,
):
    qs = TransactionalOutboxEvent.objects.all().order_by("-created_at")
    if search:
        s = search.strip()
        qs = qs.filter(
            models.Q(event_type__icontains=s) |
            models.Q(id__icontains=s) |
            models.Q(error_log__icontains=s)
        )
    if status and status.upper() != "ALL":
        qs = qs.filter(status=status.upper())
    if event_type and event_type.upper() != "ALL":
        qs = qs.filter(event_type__iexact=event_type)
    if date_filter and date_filter.lower() != "all":
        now = timezone.now()
        if date_filter == "today":
            qs = qs.filter(created_at__date=now.date())
        elif date_filter == "last_7_days":
            qs = qs.filter(created_at__gte=now - timedelta(days=7))
        elif date_filter == "this_month":
            qs = qs.filter(created_at__year=now.year, created_at__month=now.month)
        elif date_filter == "this_year":
            qs = qs.filter(created_at__year=now.year)
    return qs


@router.get("/admin/outbox-events/options", summary="Admin get outbox event types and DB-wide counts")
def admin_outbox_events_options(request):
    check_capability(request, "settings.system_configuration")
    # Clear Meta.ordering (created_at) so SQL DISTINCT deduplicates event_type properly.
    event_types = sorted(
        set(
            TransactionalOutboxEvent.objects.order_by()
            .values_list("event_type", flat=True)
            .distinct()
        )
    )
    return build_success_envelope({
        "event_types": event_types,
        "counts": {
            "total": TransactionalOutboxEvent.objects.count(),
            "pending": TransactionalOutboxEvent.objects.filter(status="PENDING").count(),
            "processing": TransactionalOutboxEvent.objects.filter(status="PROCESSING").count(),
            "dispatched": TransactionalOutboxEvent.objects.filter(status="DISPATCHED").count(),
            "failed": TransactionalOutboxEvent.objects.filter(status="FAILED").count(),
        },
    }, request=request)


@router.get("/admin/outbox-events/export.csv", summary="Admin export filtered outbox events as CSV")
def admin_export_outbox_events_csv(
    request,
    search: Optional[str] = None,
    status: Optional[str] = None,
    event_type: Optional[str] = None,
    date_filter: Optional[str] = None,
):
    check_capability(request, "settings.system_configuration")
    qs = _build_outbox_queryset(search=search, status=status, event_type=event_type, date_filter=date_filter)[:2000]
    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow(["ID", "Event Type", "Status", "Retry Count", "Created At", "Dispatched At", "Error Log", "Payload"])
    for e in qs:
        writer.writerow([
            _csv_safe(str(e.id)),
            _csv_safe(e.event_type),
            _csv_safe(e.status),
            e.retry_count,
            e.created_at.strftime("%Y-%m-%d %H:%M:%S"),
            e.dispatched_at.strftime("%Y-%m-%d %H:%M:%S") if e.dispatched_at else "",
            _csv_safe(e.error_log or ""),
            _csv_safe(json.dumps(e.payload or {}, ensure_ascii=False)),
        ])
    resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = 'attachment; filename="outbox_events.csv"'
    resp["Cache-Control"] = "no-store"
    return resp


@router.post("/admin/outbox-events/dispatch-all", summary="Admin batch dispatch all pending transactional outbox events")
def admin_dispatch_all_outbox_events(request):
    check_capability(request, "settings.system_configuration")
    summary = process_pending_outbox_events(batch_size=100)
    return build_success_envelope({
        "message": f"{summary['dispatched']}টি আউটবক্স ইভেন্ট সফলভাবে প্রসেস ও প্রেরণ করা হয়েছে।",
        "summary": summary
    }, request=request)


@router.post("/admin/outbox-events/retry-failed", summary="Admin retry all failed outbox events")
def admin_retry_failed_outbox_events(request):
    check_capability(request, "settings.system_configuration")
    failed_events = list(TransactionalOutboxEvent.objects.filter(status__in=["FAILED", "PROCESSING"]).order_by("created_at")[:100])
    dispatched = 0
    still_failed = 0
    for ev in failed_events:
        ev.status = "PENDING"
        ev.save(update_fields=["status"])
        if process_single_outbox_event(ev):
            dispatched += 1
        else:
            still_failed += 1
    return build_success_envelope({
        "message": f"{dispatched}টি ব্যর্থ ইভেন্ট সফলভাবে রিট্রাই ও প্রেরণ করা হয়েছে।",
        "dispatched": dispatched,
        "failed": still_failed,
    }, request=request)


@router.get("/admin/outbox-events", summary="Admin list transactional outbox queue events with pagination")
def admin_list_outbox_events(
    request,
    search: Optional[str] = None,
    status: Optional[str] = None,
    event_type: Optional[str] = None,
    date_filter: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    limit: Optional[int] = None,
):
    check_capability(request, "settings.system_configuration")
    qs = _build_outbox_queryset(search=search, status=status, event_type=event_type, date_filter=date_filter)
    total = qs.count()
    eff_size = max(1, min(200, limit if limit is not None else page_size))
    eff_page = max(1, page)
    total_pages = max(1, math.ceil(total / eff_size)) if total > 0 else 1
    if eff_page > total_pages:
        eff_page = total_pages
    offset = (eff_page - 1) * eff_size
    events = qs[offset:offset + eff_size]

    status_map = {
        "PENDING": "অপেক্ষমাণ (Pending Dispatch)",
        "PROCESSING": "প্রক্রিয়াকরণাধীন (Processing)",
        "DISPATCHED": "প্রেরিত (Successfully Dispatched)",
        "FAILED": "ব্যর্থ (Failed)",
    }

    data = []
    for e in events:
        summary = ""
        if isinstance(e.payload, dict):
            if "order_number" in e.payload:
                summary = f"অর্ডার {e.payload['order_number']} (৳{e.payload.get('payable_amount', '0')})"
            elif "user_phone" in e.payload:
                summary = f"ফোন {e.payload['user_phone']}"
            else:
                summary = json.dumps(e.payload)[:80]
        data.append({
            "id": str(e.id),
            "event_type": e.event_type,
            "payload": e.payload,
            "payload_summary": summary,
            "status": e.status,
            "status_display": status_map.get(e.status, e.status),
            "retry_count": e.retry_count,
            "error_log": e.error_log,
            "dispatched_at": e.dispatched_at.strftime("%b %d, %Y, %I:%M %p") if e.dispatched_at else "-",
            "created_at": e.created_at.strftime("%b %d, %Y, %I:%M %p"),
        })

    return build_success_envelope(
        data,
        request=request,
        pagination={
            "page": eff_page,
            "page_size": eff_size,
            "total": total,
            "total_pages": total_pages,
        },
    )


@router.post("/admin/outbox-events", summary="Admin create manual transactional outbox event")
def admin_create_outbox_event(request, payload: CreateOutboxEventInput):
    check_capability(request, "settings.system_configuration")
    event = TransactionalOutboxEvent.objects.create(
        event_type=payload.event_type.strip(),
        payload=payload.payload,
        status=payload.status,
    )
    return build_success_envelope({
        "message": f"আউটবক্স ইভেন্ট '{event.event_type}' সফলভাবে তৈরি হয়েছে।",
        "id": str(event.id),
        "status": event.status,
    }, request=request)


@router.post("/admin/outbox-events/{event_id}/retry", summary="Admin retry a failed or stuck outbox event")
def admin_retry_single_outbox_event(request, event_id: str):
    check_capability(request, "settings.system_configuration")
    event = TransactionalOutboxEvent.objects.filter(id=event_id).first()
    if not event:
        raise NotFoundException(details={"message": "আউটবক্স ইভেন্ট পাওয়া যায়নি।"})

    event.status = "PENDING"
    event.save(update_fields=["status"])
    success = process_single_outbox_event(event)
    msg = f"ইভেন্ট '{event.event_type}' সফলভাবে রিট্রাই ও প্রেরিত হয়েছে।" if success else f"রিট্রাই ব্যর্থ হয়েছে: {event.error_log}"
    return build_success_envelope({
        "message": msg,
        "success": success,
        "id": str(event.id),
        "status": event.status,
    }, request=request)


@router.post("/admin/outbox-events/{event_id}/dispatch", summary="Admin dispatch single outbox event")
def admin_dispatch_single_outbox_event(request, event_id: str):
    check_capability(request, "settings.system_configuration")
    event = TransactionalOutboxEvent.objects.filter(id=event_id).first()
    if not event:
        raise NotFoundException(details={"message": "আউটবক্স ইভেন্ট পাওয়া যায়নি।"})

    success = process_single_outbox_event(event)
    msg = f"ইভেন্ট '{event.event_type}' সফলভাবে প্রেরিত হয়েছে।" if success else f"ইভেন্ট প্রেরণ ব্যর্থ হয়েছে: {event.error_log}"
    return build_success_envelope({
        "message": msg,
        "success": success,
        "id": str(event.id),
        "status": event.status,
    }, request=request)


@router.delete("/admin/outbox-events/{event_id}", summary="Admin delete outbox event")
def admin_delete_outbox_event(request, event_id: str):
    check_capability(request, "settings.system_configuration")
    event = TransactionalOutboxEvent.objects.filter(id=event_id).first()
    if not event:
        raise NotFoundException(details={"message": "আউটবক্স ইভেন্ট পাওয়া যায়নি।"})

    ev_type = event.event_type
    event.delete()
    return build_success_envelope({
        "message": f"আউটবক্স ইভেন্ট '{ev_type}' মুছে ফেলা হয়েছে।"
    }, request=request)
