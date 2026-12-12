# -*- coding: utf-8 -*-
"""Admin OTP Management, Diagnostics & Gateway Configuration Endpoints"""

import csv
import io
import os
import time
import uuid
import json
import hashlib
from typing import Optional, List, Dict, Any, Iterable
from datetime import datetime, timezone, timedelta
from django.db import models, transaction
from django.db.models.functions import Concat
from django.http import HttpResponse, JsonResponse
from django.utils import timezone as dj_timezone
from django.core.cache import cache
from django.contrib.auth.models import Group, Permission
from django.contrib.auth.hashers import make_password
from ninja import Router, Schema
from pydantic import Field
from apps.core_platform.exceptions import (
    PorasunaException,
    InvalidCredentialsException,
    DeviceLimitExceededException,
    RateLimitExceededException,
    UnauthorizedException,
    ForbiddenException,
    NotFoundException
)
from apps.core_platform.envelopes import build_success_envelope, build_error_envelope
from apps.core_platform.tokens import verify_token, sign_payload
from apps.users_auth.models import (
    User, Role, UserRole, UserDevice, UserSession,
    StaffProfile, SupportDeviceResetAudit, OTPVerification, GlobalAuthSetting
)
from apps.users_auth.services import (
    AuthService,
    DeviceService,
    OTPService,
    PasswordResetService,
    bump_user_token_version,
    get_user_token_version,
    validate_registration_email,
    validate_registration_password,
)

from apps.users_auth.routers.shared import *  # noqa: F401, F403

router = Router()


def _log_otp_audit(
    request,
    actor_user: Optional[User],
    action: str,
    resource_id: str,
    payload: Optional[Dict[str, Any]] = None,
) -> None:
    """Records immutable OTP admin actions into AuditLog."""
    try:
        from apps.core_platform.models import AuditLog
        AuditLog.objects.create(
            actor_user=actor_user,
            action=action,
            resource_type="OTPVerification",
            resource_id=str(resource_id),
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") or "Admin Dashboard")[:500],
            payload=payload or {},
        )
    except Exception:
        pass


def _get_otp_gateway_diagnostics() -> Dict[str, Any]:
    from django.conf import settings
    from apps.users_auth.email import get_effective_smtp_config

    smtp = get_effective_smtp_config()
    email_configured = bool(smtp.get("has_smtp"))
    sms_provider = (getattr(settings, "SMS_PROVIDER", "console") or "console").lower().strip()
    ssl_ok = bool(getattr(settings, "SSL_SMS_API_TOKEN", "") and getattr(settings, "SSL_SMS_SID", ""))
    greenweb_ok = bool(getattr(settings, "GREENWEB_SMS_TOKEN", ""))
    return {
        "email_provider": "smtp" if email_configured else "unconfigured",
        "email_configured": email_configured,
        "smtp_source": smtp.get("source", "none"),
        "smtp_host": smtp.get("host", ""),
        "smtp_port": smtp.get("port", 587),
        "smtp_user": smtp.get("username", ""),
        "smtp_from_email": smtp.get("from_email", ""),
        "smtp_use_tls": smtp.get("use_tls", True),
        "has_smtp_password": bool(smtp.get("password")),
        "sms_provider": sms_provider,
        "sms_configured": (sms_provider == "ssl_wireless" and ssl_ok) or (sms_provider == "greenweb" and greenweb_ok),
    }


def _serialize_otp(rec: OTPVerification, now: datetime, max_attempts: int = 3) -> Dict[str, Any]:
    status = _classify_otp_status(rec, now, max_attempts=max_attempts)
    has_raw_code = bool(rec.raw_code)
    code_str = rec.raw_code or "******"
    code_masked = f"{code_str[:2]}****" if has_raw_code and len(code_str) == 6 else ("****" if has_raw_code else "******")
    code_hash = rec.otp_code_hash or ""
    hash_short = f"{code_hash[:8]}…{code_hash[-6:]}" if len(code_hash) > 16 else code_hash

    remaining_seconds = 0
    if status == "PENDING" and rec.expires_at and rec.expires_at > now:
        remaining_seconds = int((rec.expires_at - now).total_seconds())

    recipient_display = rec.email or rec.phone or "-"
    return {
        "id": str(rec.id),
        "recipient": recipient_display,
        "email": rec.email,
        "phone": rec.phone,
        "channel": rec.channel or ("EMAIL" if rec.email else "SMS"),
        "purpose": rec.otp_purpose,
        "code": code_masked,
        "code_masked": code_masked,
        "has_raw_code": has_raw_code,
        "otp_code_hash_short": hash_short,
        "attempts": rec.attempts_count,
        "max_attempts": max_attempts,
        "status": status,
        "ip_address": rec.ip_address,
        "remaining_seconds": remaining_seconds,
        "created_at": rec.created_at.isoformat(),
        "expires_at": rec.expires_at.isoformat(),
        "is_consumed": rec.is_consumed,
    }


@router.get("/admin/otp/settings", summary="Get OTP security settings & gateway diagnostics")
def admin_get_otp_settings_endpoint(request):
    check_capability(request, ("security.manage_otp_sessions", "settings.system_configuration"))
    policy = GlobalAuthSetting.get_otp_policy()
    diag = _get_otp_gateway_diagnostics()
    return build_success_envelope({
        "otp_enabled": policy["otp_enabled"],
        "email_otp_enabled": policy["email_otp_enabled"],
        "mobile_otp_enabled": policy["mobile_otp_enabled"],
        "otp_test_mode_enabled": policy["otp_test_mode_enabled"],
        "google_login_enabled": GlobalAuthSetting.is_google_login_enabled(),
        "facebook_login_enabled": GlobalAuthSetting.is_facebook_login_enabled(),
        "primary_channel": "EMAIL",
        "secondary_channel": "SMS",
        "expiry_seconds": policy["expiry_seconds"],
        "max_attempts": policy["max_attempts"],
        "rate_limit_max": policy["rate_limit_max"],
        "rate_limit_window_minutes": policy["rate_limit_window_minutes"],
        **diag,
    }, request=request)


@router.post("/admin/otp/settings", summary="Update OTP security settings & policy")
def admin_update_otp_settings_endpoint(request, payload: AdminOTPSettingsSchema):
    admin_user = check_capability(request, "settings.system_configuration")
    current = GlobalAuthSetting.get_otp_policy()

    if payload.otp_enabled is not None:
        GlobalAuthSetting.set_setting(
            key="otp_enabled",
            value=payload.otp_enabled,
            description="Master toggle for OTP verification system"
        )

    if payload.email_otp_enabled is not None:
        GlobalAuthSetting.set_setting(
            key="email_otp_enabled",
            value=payload.email_otp_enabled,
            description="Admin toggle for Email OTP verification"
        )

    if payload.mobile_otp_enabled is not None:
        GlobalAuthSetting.set_setting(
            key="mobile_otp_enabled",
            value=payload.mobile_otp_enabled,
            description="Admin toggle for mobile phone OTP verification"
        )

    if payload.otp_test_mode_enabled is not None:
        GlobalAuthSetting.set_setting(
            key="otp_test_mode_enabled",
            value=payload.otp_test_mode_enabled,
            description="Admin toggle between Live Functional Mode (False) and Test Mode (True)"
        )

    if payload.google_login_enabled is not None:
        GlobalAuthSetting.set_setting(
            key="google_login_enabled",
            value=payload.google_login_enabled,
            description="Admin toggle for Google OAuth login button"
        )

    if payload.facebook_login_enabled is not None:
        GlobalAuthSetting.set_setting(
            key="facebook_login_enabled",
            value=payload.facebook_login_enabled,
            description="Admin toggle for Facebook OAuth login button"
        )

    if any(
        v is not None
        for v in (
            payload.smtp_host,
            payload.smtp_port,
            payload.smtp_user,
            payload.smtp_password,
            payload.smtp_from_email,
            payload.smtp_use_tls,
        )
    ):
        existing_smtp = GlobalAuthSetting.get_otp_smtp_config()
        updated_smtp = {
            "host": (payload.smtp_host if payload.smtp_host is not None else existing_smtp.get("host", "")).strip(),
            "port": int(payload.smtp_port if payload.smtp_port is not None else (existing_smtp.get("port") or 587)),
            "username": (payload.smtp_user if payload.smtp_user is not None else existing_smtp.get("username", "")).strip(),
            "password": (
                payload.smtp_password
                if payload.smtp_password is not None and payload.smtp_password != ""
                else existing_smtp.get("password", "")
            ),
            "from_email": (payload.smtp_from_email if payload.smtp_from_email is not None else existing_smtp.get("from_email", "")).strip(),
            "use_tls": payload.smtp_use_tls if payload.smtp_use_tls is not None else existing_smtp.get("use_tls", True),
        }
        GlobalAuthSetting.set_setting(
            key="otp_smtp_config",
            value=updated_smtp,
            description="Admin-configured Live SMTP settings for Email OTP"
        )

    def _clamp(val, fallback, lo, hi):
        if val is None:
            return fallback
        return max(lo, min(hi, int(val)))

    new_policy = {
        "expiry_seconds": _clamp(payload.expiry_seconds, current["expiry_seconds"], 60, 900),
        "max_attempts": _clamp(payload.max_attempts, current["max_attempts"], 1, 10),
        "rate_limit_max": _clamp(payload.rate_limit_max, current["rate_limit_max"], 1, 20),
        "rate_limit_window_minutes": _clamp(payload.rate_limit_window_minutes, current["rate_limit_window_minutes"], 1, 120),
    }
    if any(
        v is not None
        for v in (
            payload.expiry_seconds,
            payload.max_attempts,
            payload.rate_limit_max,
            payload.rate_limit_window_minutes,
        )
    ):
        GlobalAuthSetting.set_setting(
            key="otp_policy",
            value=new_policy,
            description="Dynamic OTP expiry, attempt limit & rate-limit policy"
        )

    final_policy = GlobalAuthSetting.get_otp_policy()
    diag = _get_otp_gateway_diagnostics()
    if payload.otp_enabled is not None:
        msg = f"ওটিপি ভেরিফিকেশন সিস্টেম সফলভাবে {'চালু (ON)' if final_policy['otp_enabled'] else 'বন্ধ (OFF)'} করা হয়েছে।"
    elif payload.otp_test_mode_enabled is not None:
        msg = f"ওটিপি মোড {'টেস্ট মোড (Test)' if final_policy['otp_test_mode_enabled'] else 'লাইভ ফাংশনাল মোড (Live)'}-এ পরিবর্তন করা হয়েছে।"
    elif payload.google_login_enabled is not None:
        msg = f"Google লগইন সফলভাবে {'চালু (ON)' if GlobalAuthSetting.is_google_login_enabled() else 'বন্ধ (OFF)'} করা হয়েছে।"
    elif payload.facebook_login_enabled is not None:
        msg = f"Facebook লগইন সফলভাবে {'চালু (ON)' if GlobalAuthSetting.is_facebook_login_enabled() else 'বন্ধ (OFF)'} করা হয়েছে।"
    elif payload.email_otp_enabled is not None:
        msg = f"ইমেইল ওটিপি সফলভাবে {'চালু (ON)' if final_policy['email_otp_enabled'] else 'বন্ধ (OFF)'} করা হয়েছে।"
    elif payload.mobile_otp_enabled is not None and payload.expiry_seconds is None:
        msg = f"মোবাইল ওটিপি ভেরিফিকেশন সফলভাবে {'সক্রিয় (ON)' if final_policy['mobile_otp_enabled'] else 'নিষ্ক্রিয় (OFF)'} করা হয়েছে।"
    elif payload.smtp_host is not None:
        msg = "লাইভ ইমেইল SMTP সেটিংস সফলভাবে সংরক্ষণ করা হয়েছে।"
    else:
        msg = "ওটিপি সিকিউরিটি পলিসি সফলভাবে আপডেট করা হয়েছে।"
    _log_otp_audit(request, admin_user, "OTP_SETTINGS_UPDATE", "global", {k: v for k, v in final_policy.items()})
    return build_success_envelope({
        "otp_enabled": final_policy["otp_enabled"],
        "email_otp_enabled": final_policy["email_otp_enabled"],
        "mobile_otp_enabled": final_policy["mobile_otp_enabled"],
        "otp_test_mode_enabled": final_policy["otp_test_mode_enabled"],
        "google_login_enabled": GlobalAuthSetting.is_google_login_enabled(),
        "facebook_login_enabled": GlobalAuthSetting.is_facebook_login_enabled(),
        "primary_channel": "EMAIL",
        "secondary_channel": "SMS",
        "expiry_seconds": final_policy["expiry_seconds"],
        "max_attempts": final_policy["max_attempts"],
        "rate_limit_max": final_policy["rate_limit_max"],
        "rate_limit_window_minutes": final_policy["rate_limit_window_minutes"],
        **diag,
        "message": msg,
    }, request=request)


@router.get("/admin/otp/logs", summary="List OTP verification challenges with search, filters, sorting & pagination")
def admin_list_otp_logs_endpoint(
    request,
    search: Optional[str] = None,
    channel: Optional[str] = None,
    purpose: Optional[str] = None,
    status: Optional[str] = None,
    is_consumed: Optional[bool] = None,
    created_at_filter: Optional[str] = None,
    ordering: Optional[str] = "-created_at",
    page: int = 1,
    page_size: int = 25,
):
    check_capability(request, "security.manage_otp_sessions")
    now = datetime.now(timezone.utc)
    policy = GlobalAuthSetting.get_otp_policy()
    max_attempts = policy["max_attempts"]
    diag = _get_otp_gateway_diagnostics()

    qs = OTPVerification.objects.all()

    if search:
        search = search.strip()
        search_q = (
            models.Q(email__icontains=search) |
            models.Q(phone__icontains=search) |
            models.Q(ip_address__icontains=search) |
            models.Q(raw_code__icontains=search) |
            models.Q(otp_code_hash__icontains=search)
        )
        try:
            search_q |= models.Q(id=uuid.UUID(search))
        except (ValueError, TypeError):
            pass
        qs = qs.filter(search_q)

    if channel and channel != "ALL":
        qs = qs.filter(channel=channel.upper().strip())

    if purpose and purpose != "ALL":
        qs = qs.filter(otp_purpose=purpose.upper().strip())

    if is_consumed is not None:
        qs = qs.filter(is_consumed=is_consumed)

    norm_status = (status or "").upper().strip()
    if norm_status == "FAILED":
        qs = qs.filter(attempts_count__gte=max_attempts)
    elif norm_status == "VERIFIED":
        qs = qs.filter(is_consumed=True, attempts_count__lt=max_attempts)
    elif norm_status == "EXPIRED":
        qs = qs.filter(is_consumed=False, attempts_count__lt=max_attempts, expires_at__lt=now)
    elif norm_status == "PENDING":
        qs = qs.filter(is_consumed=False, attempts_count__lt=max_attempts, expires_at__gte=now)

    if created_at_filter == "today":
        qs = qs.filter(created_at__date=now.date())
    elif created_at_filter == "7days":
        qs = qs.filter(created_at__gte=now - timedelta(days=7))
    elif created_at_filter == "this_month":
        qs = qs.filter(created_at__year=now.year, created_at__month=now.month)
    elif created_at_filter == "this_year":
        qs = qs.filter(created_at__year=now.year)

    allowed_ordering = {
        "created_at", "-created_at",
        "expires_at", "-expires_at",
        "attempts_count", "-attempts_count",
        "otp_purpose", "-otp_purpose",
        "is_consumed", "-is_consumed",
        "ip_address", "-ip_address",
    }
    order_field = ordering if ordering in allowed_ordering else "-created_at"
    qs = qs.order_by(order_field)

    filtered_total = qs.count()
    safe_page_size = max(1, min(page_size, 200))
    total_pages = max(1, (filtered_total + safe_page_size - 1) // safe_page_size)
    safe_page = max(1, min(page, total_pages))
    offset = (safe_page - 1) * safe_page_size
    page_items = list(qs[offset:offset + safe_page_size])

    logs_data = [_serialize_otp(rec, now, max_attempts=max_attempts) for rec in page_items]

    # Accurate aggregate metrics across entire table
    all_qs = OTPVerification.objects.all()
    total_challenges = all_qs.count()
    total_failed = all_qs.filter(attempts_count__gte=max_attempts).count()
    total_verified = all_qs.filter(is_consumed=True, attempts_count__lt=max_attempts).count()
    total_expired = all_qs.filter(is_consumed=False, attempts_count__lt=max_attempts, expires_at__lt=now).count()
    total_pending = all_qs.filter(is_consumed=False, attempts_count__lt=max_attempts, expires_at__gte=now).count()

    by_channel = {"EMAIL": 0, "SMS": 0, "BOTH": 0}
    for row in all_qs.values("channel").annotate(cnt=models.Count("id")):
        if row["channel"]:
            by_channel[row["channel"]] = row["cnt"]

    by_purpose = {"LOGIN": 0, "REGISTRATION": 0, "PASSWORD_RESET": 0, "DEVICE_SWAP": 0}
    for row in all_qs.values("otp_purpose").annotate(cnt=models.Count("id")):
        if row["otp_purpose"]:
            by_purpose[row["otp_purpose"]] = row["cnt"]

    return build_success_envelope({
        "logs": logs_data,
        "counts": {
            "filtered": filtered_total,
            "total": total_challenges,
            "verified": total_verified,
            "pending": total_pending,
            "expired": total_expired,
            "failed": total_failed,
            "by_channel": by_channel,
            "by_purpose": by_purpose,
            "rate_limit_policy": f"সর্বোচ্চ {policy['rate_limit_max']} বার",
            "expiry_seconds": policy["expiry_seconds"],
            "max_attempts": max_attempts,
            "rate_limit_max": policy["rate_limit_max"],
            "rate_limit_window_minutes": policy["rate_limit_window_minutes"],
        },
        "otp_enabled": policy["otp_enabled"],
        "email_otp_enabled": policy["email_otp_enabled"],
        "mobile_otp_enabled": policy["mobile_otp_enabled"],
        "otp_test_mode_enabled": policy["otp_test_mode_enabled"],
        "google_login_enabled": GlobalAuthSetting.is_google_login_enabled(),
        "facebook_login_enabled": GlobalAuthSetting.is_facebook_login_enabled(),
        "gateway": diag,
    }, request=request, pagination={
        "page": safe_page,
        "page_size": safe_page_size,
        "total": filtered_total,
        "total_pages": total_pages,
    })


@router.post("/admin/otp/send-test", summary="Send a test OTP to verify email/sms delivery")
def admin_send_test_otp_endpoint(request, payload: AdminTestOTPSchema):
    admin_user = check_capability(request, "security.manage_otp_sessions")
    client_ip = get_client_ip(request)
    target = payload.recipient.strip()

    is_email = "@" in target
    res = OTPService.send_otp(
        email=target if is_email else None,
        phone=None if is_email else target,
        purpose=payload.purpose or "LOGIN",
        ip_address=client_ip,
        bypass_rate_limit=payload.bypass_rate_limit,
        force_channel=payload.force_channel,
    )
    _log_otp_audit(request, admin_user, "OTP_SEND_TEST", res.get("challenge_id", "test"), {"recipient": target, "channel": res.get("channel")})
    return build_success_envelope(res, request=request)


@router.post("/admin/otp/rate-limit/clear", summary="Clear OTP rate-limit block for a phone number or email")
def admin_clear_otp_rate_limit_endpoint(request, payload: AdminClearOTPRateLimitSchema):
    admin_user = check_capability(request, "security.manage_otp_sessions")
    raw = (payload.identifier or "").strip()
    if not raw:
        raise PorasunaException(code="IDENTIFIER_REQUIRED", message="ইমেইল অথবা ফোন নম্বর প্রদান করুন।", status=400)

    keys_cleared = []
    candidates = {raw, raw.lower()}
    if "@" not in raw:
        try:
            from apps.users_auth.services import normalize_phone
            norm = normalize_phone(raw)
            candidates.add(norm)
            matched = User.objects.filter(phone=norm).first()
            if matched and matched.email:
                candidates.add(matched.email.lower().strip())
        except Exception:
            pass
    else:
        matched = User.objects.filter(email=raw.lower()).first()
        if matched and matched.phone:
            candidates.add(matched.phone)

    policy = GlobalAuthSetting.get_otp_policy()
    now_ts = int(time.time())
    window_candidates = {900, max(60, int(policy.get("rate_limit_window_minutes", 15)) * 60)}

    for ident in candidates:
        cleared_any = False
        for single_key in (f"otp_rate:{ident}", f"otp_cd:{ident}"):
            if cache.get(single_key) is not None:
                cleared_any = True
            cache.delete(single_key)
        for win_sec in window_candidates:
            bucket = now_ts // win_sec
            for b in (bucket, bucket - 1):
                rl_key = f"rl:otp_rate:{ident}:{b}"
                if cache.get(rl_key) is not None:
                    cleared_any = True
                cache.delete(rl_key)
        if cleared_any:
            keys_cleared.append(ident)

    _log_otp_audit(request, admin_user, "OTP_RATE_LIMIT_CLEAR", raw, {"cleared": list(candidates)})
    return build_success_envelope({
        "identifier": raw,
        "cleared_keys": keys_cleared,
        "message": f"'{raw}' এর OTP রেট-লিমিট কাউন্টার রিসেট করা হয়েছে। ব্যবহারকারী এখন নতুন OTP অনুরোধ করতে পারবেন।",
    }, request=request)


@router.post("/admin/otp/cleanup", summary="Clean up expired, failed, or stale OTP challenge logs")
def admin_cleanup_otp_logs_endpoint(request, payload: AdminOTPCleanupSchema):
    admin_user = check_capability(request, "security.manage_otp_sessions")
    now = datetime.now(timezone.utc)
    policy = GlobalAuthSetting.get_otp_policy()
    max_attempts = policy["max_attempts"]
    mode = (payload.mode or "").strip().lower()
    affected = 0

    with transaction.atomic():
        if mode == "expired_only":
            qs = OTPVerification.objects.filter(is_consumed=False, attempts_count__lt=max_attempts, expires_at__lt=now)
            ids = list(qs.values_list("id", flat=True))
            affected, _ = qs.delete()
            for oid in ids:
                cache.delete(f"otp_val:{oid}")
            msg = f"{len(ids)} টি মেয়াদোত্তীর্ণ ওটিপি চ্যালেঞ্জ মুছে ফেলা হয়েছে।"

        elif mode == "expired_and_failed":
            qs = OTPVerification.objects.filter(
                models.Q(attempts_count__gte=max_attempts) |
                models.Q(is_consumed=False, expires_at__lt=now)
            )
            ids = list(qs.values_list("id", flat=True))
            affected, _ = qs.delete()
            for oid in ids:
                cache.delete(f"otp_val:{oid}")
            msg = f"{len(ids)} টি মেয়াদোত্তীর্ণ ও ব্যর্থ ওটিপি রেকর্ড পরিষ্কার করা হয়েছে।"

        elif mode == "consumed_older_than_7d":
            cutoff = now - timedelta(days=7)
            qs = OTPVerification.objects.filter(is_consumed=True, created_at__lt=cutoff)
            ids = list(qs.values_list("id", flat=True))
            affected, _ = qs.delete()
            msg = f"৭ দিনের পুরোনো {len(ids)} টি ব্যবহৃত ওটিপি লগ পরিষ্কার করা হয়েছে।"

        elif mode == "void_all_pending":
            qs = OTPVerification.objects.filter(is_consumed=False, attempts_count__lt=max_attempts, expires_at__gte=now)
            ids = list(qs.values_list("id", flat=True))
            affected = qs.update(expires_at=now - timedelta(seconds=1))
            for oid in ids:
                cache.delete(f"otp_val:{oid}")
            msg = f"{affected} টি চলমান পেন্ডিং ওটিপি তাৎক্ষণিকভাবে বাতিল করা হয়েছে।"

        else:
            raise PorasunaException(code="INVALID_CLEANUP_MODE", message="অবৈধ ক্লিনআপ মোড নির্বাচন করা হয়েছে।", status=400)

    _log_otp_audit(request, admin_user, "OTP_CLEANUP", mode, {"mode": mode, "affected_count": affected})
    return build_success_envelope({
        "mode": mode,
        "affected_count": affected,
        "message": msg,
    }, request=request)


@router.post("/admin/otp/bulk-action", summary="Bulk actions on selected OTP challenges")
def admin_bulk_otp_action_endpoint(request, payload: AdminBulkOTPActionSchema):
    admin_user = check_capability(request, "security.manage_otp_sessions")
    valid_ids = _parse_valid_uuids(payload.otp_ids)
    if not valid_ids:
        raise PorasunaException(code="NO_OTP_SELECTED", message="কোনো ওটিপি চ্যালেঞ্জ নির্বাচিত হয়নি।", status=400)

    now = datetime.now(timezone.utc)
    qs = OTPVerification.objects.filter(id__in=valid_ids)
    if not qs.exists():
        raise NotFoundException(details={"message": "নির্বাচিত ওটিপি রেকর্ডসমূহ পাওয়া যায়নি।"})

    action = (payload.action or "").strip().lower()
    affected = 0

    with transaction.atomic():
        if action == "invalidate":
            ids = list(qs.values_list("id", flat=True))
            affected = qs.filter(is_consumed=False, expires_at__gte=now).update(expires_at=now - timedelta(seconds=1))
            for oid in ids:
                cache.delete(f"otp_val:{oid}")
            msg = f"{affected} টি পেন্ডিং ওটিপি বাতিল করা হয়েছে।"

        elif action == "reset_attempts":
            affected = qs.update(attempts_count=0)
            msg = f"{affected} টি চ্যালেঞ্জের ভুল প্রচেষ্টা কাউন্টার (attempts) রিসেট করা হয়েছে।"

        elif action == "delete":
            ids = list(qs.values_list("id", flat=True))
            for oid in ids:
                cache.delete(f"otp_val:{oid}")
            affected, _ = qs.delete()
            msg = f"{len(ids)} টি ওটিপি রেকর্ড স্থায়ীভাবে মুছে ফেলা হয়েছে।"

        else:
            raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন নির্দেশ করা হয়েছে।", status=400)

    _log_otp_audit(request, admin_user, f"OTP_BULK_{action.upper()}", "bulk", {"count": affected})
    return build_success_envelope({
        "action": action,
        "affected_count": affected,
        "message": msg,
    }, request=request)


@router.get("/admin/otp/{otp_id}", summary="Get complete OTP challenge detail, matched user, history & audit trail")
def admin_get_otp_detail_endpoint(request, otp_id: str):
    check_capability(request, "security.manage_otp_sessions")
    oid_uuid = _parse_session_uuid(otp_id)
    rec = OTPVerification.objects.filter(id=oid_uuid).first()
    if not rec:
        raise NotFoundException(details={"message": "ওটিপি চ্যালেঞ্জ পাওয়া যায়নি।"})

    now = datetime.now(timezone.utc)
    policy = GlobalAuthSetting.get_otp_policy()
    max_attempts = policy["max_attempts"]
    serialized = _serialize_otp(rec, now, max_attempts=max_attempts)

    matched_user = None
    user_q = models.Q()
    if rec.email:
        user_q |= models.Q(email__iexact=rec.email)
    if rec.phone:
        user_q |= models.Q(phone=rec.phone)
    if user_q:
        u = User.objects.filter(user_q).first()
        if u:
            matched_user = {
                "id": str(u.id),
                "full_name": u.get_full_name() or u.email or u.phone,
                "email": u.email or "-",
                "phone": u.phone or "-",
                "is_active": u.is_active,
                "email_verified": u.email_verified,
                "phone_verified": u.phone_verified,
            }

    recent_q = models.Q()
    if rec.email:
        recent_q |= models.Q(email__iexact=rec.email)
    if rec.phone:
        recent_q |= models.Q(phone=rec.phone)
    recent_challenges = []
    if recent_q:
        recent_challenges = [
            _serialize_otp(x, now, max_attempts=max_attempts)
            for x in OTPVerification.objects.filter(recent_q).exclude(id=rec.id).order_by("-created_at")[:10]
        ]

    audit_logs = []
    try:
        from apps.core_platform.models import AuditLog
        logs_qs = AuditLog.objects.select_related("actor_user").filter(
            resource_type="OTPVerification",
            resource_id=str(rec.id),
        ).order_by("-created_at")[:15]
        audit_logs = [
            {
                "id": str(al.id),
                "action": al.action,
                "actor_email": al.actor_user.email if al.actor_user else "System",
                "ip_address": al.ip_address,
                "payload": al.payload,
                "created_at": al.created_at.isoformat(),
            }
            for al in logs_qs
        ]
    except Exception:
        pass

    return build_success_envelope({
        "otp": serialized,
        "matched_user": matched_user,
        "recent_challenges": recent_challenges,
        "audit_logs": audit_logs,
    }, request=request)


@router.patch("/admin/otp/{otp_id}", summary="Edit OTP challenge status, attempts or expiration (Django Admin parity)")
def admin_update_otp_endpoint(request, otp_id: str, payload: AdminUpdateOTPSchema):
    admin_user = check_capability(request, "security.manage_otp_sessions")
    oid_uuid = _parse_session_uuid(otp_id)
    rec = OTPVerification.objects.filter(id=oid_uuid).first()
    if not rec:
        raise NotFoundException(details={"message": "ওটিপি চ্যালেঞ্জ পাওয়া যায়নি।"})

    now = datetime.now(timezone.utc)
    changes: Dict[str, Any] = {}

    with transaction.atomic():
        if payload.attempts_count is not None:
            rec.attempts_count = max(0, min(20, payload.attempts_count))
            changes["attempts_count"] = rec.attempts_count

        if payload.extend_minutes is not None and payload.extend_minutes > 0:
            mins = min(1440, payload.extend_minutes)
            base_time = rec.expires_at if rec.expires_at > now else now
            rec.expires_at = base_time + timedelta(minutes=mins)
            changes["extend_minutes"] = mins
        elif payload.expires_at is not None and payload.expires_at.strip():
            try:
                parsed_dt = datetime.fromisoformat(payload.expires_at.strip().replace("Z", "+00:00"))
                if parsed_dt.tzinfo is None:
                    parsed_dt = parsed_dt.replace(tzinfo=timezone.utc)
                rec.expires_at = parsed_dt
                changes["expires_at"] = parsed_dt.isoformat()
            except ValueError:
                raise PorasunaException(code="INVALID_DATETIME", message="সঠিক তারিখ ও সময় ফরম্যাট প্রদান করুন।", status=400)

        if payload.is_consumed is not None:
            rec.is_consumed = payload.is_consumed
            changes["is_consumed"] = payload.is_consumed
            if payload.is_consumed:
                cache.delete(f"otp_val:{rec.id}")

        rec.save()

    policy = GlobalAuthSetting.get_otp_policy()
    _log_otp_audit(request, admin_user, "OTP_UPDATE", str(rec.id), {**changes, "reason": payload.reason})
    return build_success_envelope({
        "otp": _serialize_otp(rec, now, max_attempts=policy["max_attempts"]),
        "message": "ওটিপি চ্যালেঞ্জের তথ্য সফলভাবে আপডেট করা হয়েছে।",
    }, request=request)


@router.post("/admin/otp/{otp_id}/invalidate", summary="Immediately expire/invalidate an active pending OTP challenge")
def admin_invalidate_otp_endpoint(request, otp_id: str):
    admin_user = check_capability(request, "security.manage_otp_sessions")
    oid_uuid = _parse_session_uuid(otp_id)
    rec = OTPVerification.objects.filter(id=oid_uuid).first()
    if not rec:
        raise NotFoundException(details={"message": "ওটিপি চ্যালেঞ্জ পাওয়া যায়নি।"})

    now = datetime.now(timezone.utc)
    rec.expires_at = now - timedelta(seconds=1)
    rec.save(update_fields=["expires_at"])
    cache.delete(f"otp_val:{rec.id}")

    _log_otp_audit(request, admin_user, "OTP_INVALIDATE", str(rec.id), {"recipient": rec.email or rec.phone})
    return build_success_envelope({"message": "ওটিপি চ্যালেঞ্জটি তাৎক্ষণিকভাবে বাতিল (মেয়াদোত্তীর্ণ) করা হয়েছে।"}, request=request)


@router.post("/admin/otp/{otp_id}/resend", summary="Re-dispatch a fresh OTP for the same recipient and purpose")
def admin_resend_otp_endpoint(request, otp_id: str):
    admin_user = check_capability(request, "security.manage_otp_sessions")
    oid_uuid = _parse_session_uuid(otp_id)
    rec = OTPVerification.objects.filter(id=oid_uuid).first()
    if not rec:
        raise NotFoundException(details={"message": "ওটিপি চ্যালেঞ্জ পাওয়া যায়নি।"})

    client_ip = get_client_ip(request)
    res = OTPService.send_otp(
        email=rec.email,
        phone=rec.phone,
        purpose=rec.otp_purpose or "LOGIN",
        ip_address=client_ip,
        bypass_rate_limit=True,
    )
    _log_otp_audit(request, admin_user, "OTP_RESEND", str(rec.id), {"new_challenge_id": res.get("challenge_id")})
    return build_success_envelope(res, request=request)


@router.delete("/admin/otp/{otp_id}", summary="Permanently delete an OTP challenge record")
def admin_delete_otp_endpoint(request, otp_id: str):
    admin_user = check_capability(request, "security.manage_otp_sessions")
    oid_uuid = _parse_session_uuid(otp_id)
    rec = OTPVerification.objects.filter(id=oid_uuid).first()
    if not rec:
        raise NotFoundException(details={"message": "ওটিপি চ্যালেঞ্জ পাওয়া যায়নি।"})

    recipient = rec.email or rec.phone or "-"
    cache.delete(f"otp_val:{rec.id}")
    rec.delete()

    _log_otp_audit(request, admin_user, "OTP_DELETE", str(oid_uuid), {"recipient": recipient})
    return build_success_envelope({"message": "ওটিপি রেকর্ডটি স্থায়ীভাবে মুছে ফেলা হয়েছে।"}, request=request)


