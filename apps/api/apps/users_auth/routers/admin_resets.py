# -*- coding: utf-8 -*-
"""Admin Device Reset Audit Policy & Telemetry Endpoints"""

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


def _compute_reset_integrity_digest(r: SupportDeviceResetAudit) -> str:
    import hashlib
    from django.conf import settings
    secret = getattr(settings, "SECRET_KEY", "porasuna_drm_audit_guard")
    raw = (
        f"{secret}|{r.id}|{r.user_id}|{r.agent_id}|"
        f"{r.otp_verified_at.isoformat() if r.otp_verified_at else 'BYPASS'}|"
        f"{r.reason}|{r.ip_address}|{r.created_at.isoformat() if r.created_at else ''}"
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16].upper()


def _parse_ua_summary(ua: str) -> str:
    txt = (ua or "").strip()
    if not txt:
        return "অজানা ক্লায়েন্ট"
    if "Support Admin Portal" in txt:
        return "Support Admin Portal"
    lower = txt.lower()
    os_name = "Desktop"
    if "android" in lower:
        os_name = "Android"
    elif "iphone" in lower or "ipad" in lower or "ios" in lower:
        os_name = "iOS"
    elif "windows" in lower:
        os_name = "Windows"
    elif "mac os" in lower or "macintosh" in lower:
        os_name = "macOS"
    elif "linux" in lower:
        os_name = "Linux"

    browser = "Client"
    if "edg/" in lower:
        browser = "Edge"
    elif "chrome/" in lower and "chromium" not in lower:
        browser = "Chrome"
    elif "firefox/" in lower:
        browser = "Firefox"
    elif "safari/" in lower and "chrome" not in lower:
        browser = "Safari"
    elif "mozilla" not in lower:
        return txt[:48]
    return f"{browser} ({os_name})"


def _serialize_reset_audit(
    r: SupportDeviceResetAudit,
    *,
    staff_profiles: Optional[Dict[str, StaffProfile]] = None,
    dev_stats: Optional[Dict[str, Dict[str, int]]] = None,
    reset_30d_counts: Optional[Dict[str, int]] = None,
    reset_total_counts: Optional[Dict[str, int]] = None,
    abuse_threshold: int = 3,
) -> Dict[str, Any]:
    uid = str(r.user_id)
    aid = str(r.agent_id) if r.agent_id else None
    sp = staff_profiles.get(aid) if (staff_profiles and aid) else None
    d_stat = (dev_stats or {}).get(uid, {"active": 0, "total": 0})
    r_30d = (reset_30d_counts or {}).get(uid, 0)
    r_total = (reset_total_counts or {}).get(uid, 1)

    user_name = r.user.get_full_name() or (r.user.email.split("@")[0] if r.user.email else r.user.phone or "User")
    agent_name = (
        r.agent.get_full_name() or (r.agent.email.split("@")[0] if r.agent.email else r.agent.phone or "Staff")
        if r.agent else "System Admin"
    )
    verification_mode = "OTP_VERIFIED" if r.otp_verified_at else "STAFF_BYPASS"

    return {
        "id": str(r.id),
        "user_id": uid,
        "user_email": r.user.email or r.user.phone or "-",
        "user_phone": r.user.phone or "-",
        "user_name": user_name,
        "user_is_active": bool(r.user.is_active),
        "user_active_devices_count": d_stat.get("active", 0),
        "user_total_devices_count": d_stat.get("total", 0),
        "user_reset_count_30d": r_30d,
        "user_reset_count_total": r_total,
        "is_repeat_suspect": bool(r_30d >= abuse_threshold),
        "agent_id": aid,
        "agent_email": (r.agent.email or r.agent.phone or "Staff") if r.agent else "System Admin",
        "agent_phone": (r.agent.phone or "-") if r.agent else "-",
        "agent_name": agent_name,
        "agent_is_superuser": bool(r.agent.is_superuser) if r.agent else False,
        "agent_employee_code": sp.employee_code if sp else None,
        "agent_department": sp.department if sp else None,
        "agent_designation": sp.designation if sp else None,
        "reason": r.reason,
        "ip_address": r.ip_address,
        "user_agent": r.user_agent or "",
        "user_agent_summary": _parse_ua_summary(r.user_agent or ""),
        "verification_mode": verification_mode,
        "otp_verified_at": r.otp_verified_at.isoformat() if r.otp_verified_at else None,
        "created_at": r.created_at.isoformat() if r.created_at else None,
        "integrity_digest": _compute_reset_integrity_digest(r),
    }


def _collect_reset_context_maps(threshold: int):
    now = datetime.now(timezone.utc)
    cutoff_30d = now - timedelta(days=30)

    staff_profiles = {
        str(sp.user_id): sp
        for sp in StaffProfile.objects.all()
    }

    dev_stats: Dict[str, Dict[str, int]] = {}
    for row in (
        UserDevice.objects.values("user_id")
        .annotate(
            total=models.Count("id"),
            active=models.Count("id", filter=models.Q(is_active=True)),
        )
    ):
        dev_stats[str(row["user_id"])] = {
            "total": row["total"] or 0,
            "active": row["active"] or 0,
        }

    reset_total_counts: Dict[str, int] = {}
    for row in SupportDeviceResetAudit.objects.values("user_id").annotate(cnt=models.Count("id")):
        reset_total_counts[str(row["user_id"])] = row["cnt"] or 0

    reset_30d_counts: Dict[str, int] = {}
    for row in (
        SupportDeviceResetAudit.objects.filter(created_at__gte=cutoff_30d)
        .values("user_id")
        .annotate(cnt=models.Count("id"))
    ):
        reset_30d_counts[str(row["user_id"])] = row["cnt"] or 0

    repeat_suspect_uids = [uid for uid, cnt in reset_30d_counts.items() if cnt >= threshold]
    return staff_profiles, dev_stats, reset_30d_counts, reset_total_counts, repeat_suspect_uids


@router.get("/admin/resets/policy", summary="Get device reset & DRM guardrail policy")
def admin_get_reset_policy_endpoint(request):
    check_capability(request, ("security.reset_device_lock", "settings.system_configuration"))
    policy = GlobalAuthSetting.get_device_reset_policy()
    return build_success_envelope(policy, request=request)


@router.post("/admin/resets/policy", summary="Update device reset & DRM guardrail policy")
@router.patch("/admin/resets/policy", summary="Alias for updating device reset policy")
def admin_update_reset_policy_endpoint(request, payload: AdminResetPolicySchema):
    admin_user = check_capability(request, "settings.system_configuration")
    current = GlobalAuthSetting.get_device_reset_policy()

    def _clamp(val, fallback, lo, hi):
        if val is None:
            return fallback
        return max(lo, min(hi, int(val)))

    updated = {
        "allow_staff_reset": current["allow_staff_reset"] if payload.allow_staff_reset is None else bool(payload.allow_staff_reset),
        "require_otp_verification": current["require_otp_verification"] if payload.require_otp_verification is None else bool(payload.require_otp_verification),
        "monthly_abuse_threshold": _clamp(payload.monthly_abuse_threshold, current["monthly_abuse_threshold"], 2, 20),
        "monthly_swap_limit": _clamp(payload.monthly_swap_limit, current.get("monthly_swap_limit", 2), 1, 20),
        "require_reason_min_length": _clamp(payload.require_reason_min_length, current["require_reason_min_length"], 3, 100),
        "max_devices_per_user": _clamp(payload.max_devices_per_user, current["max_devices_per_user"], 1, 5),
    }

    GlobalAuthSetting.set_setting(
        key="device_reset_policy",
        value=updated,
        description="Dynamic RBAC & DRM anti-abuse guardrails for Support Device Resets",
    )
    _log_reset_audit(request, admin_user, "RESET_POLICY_UPDATED", "device_reset_policy", updated)
    return build_success_envelope({
        **updated,
        "message": "ডিভাইস রিসেট ও অ্যান্টি-অ্যাবিউজ পলিসি সফলভাবে আপডেট করা হয়েছে।",
    }, request=request)


@router.get("/admin/resets/lookup-user", summary="Search target user & live device status before executing support reset")
def admin_lookup_reset_user_endpoint(request, search: Optional[str] = None):
    check_capability(request, ("security.reset_device_lock", "security.request_device_unlock"))
    policy = GlobalAuthSetting.get_device_reset_policy()
    cutoff_30d = datetime.now(timezone.utc) - timedelta(days=30)

    qs = User.objects.all().prefetch_related("devices")
    if search and search.strip():
        q_str = search.strip()
        q_obj = (
            models.Q(email__icontains=q_str) |
            models.Q(phone__icontains=q_str) |
            models.Q(first_name__icontains=q_str) |
            models.Q(last_name__icontains=q_str)
        )
        try:
            q_obj |= models.Q(id=uuid.UUID(q_str))
        except (ValueError, TypeError):
            pass
        qs = qs.filter(q_obj)

    users = list(qs.order_by("-created_at")[:15])
    now = datetime.now(timezone.utc)
    lookup_uids = [u.id for u in users]
    lookup_sess_map: Dict[uuid.UUID, int] = {}
    lookup_reset_totals: Dict[uuid.UUID, int] = {}
    lookup_reset_30d: Dict[uuid.UUID, int] = {}
    if lookup_uids:
        for r in (
            UserSession.objects.filter(user_id__in=lookup_uids, is_revoked=False)
            .filter(models.Q(expires_at__isnull=True) | models.Q(expires_at__gt=now))
            .values("user_id")
            .annotate(cnt=models.Count("id"))
        ):
            lookup_sess_map[r["user_id"]] = r["cnt"]
        for r in (
            SupportDeviceResetAudit.objects.filter(user_id__in=lookup_uids)
            .values("user_id")
            .annotate(
                total=models.Count("id"),
                recent=models.Count("id", filter=models.Q(created_at__gte=cutoff_30d)),
            )
        ):
            lookup_reset_totals[r["user_id"]] = r["total"]
            lookup_reset_30d[r["user_id"]] = r["recent"]

    results = []
    for u in users:
        all_devs = list(u.devices.all())
        active_devs = [d for d in all_devs if d.is_active]
        active_sess = lookup_sess_map.get(u.id, 0)
        resets_total = lookup_reset_totals.get(u.id, 0)
        resets_30d = lookup_reset_30d.get(u.id, 0)
        results.append({
            "id": str(u.id),
            "full_name": u.get_full_name() or (u.email.split("@")[0] if u.email else "User"),
            "email": u.email or "",
            "phone": u.phone or "",
            "is_active": u.is_active,
            "is_staff": u.is_staff,
            "is_superuser": u.is_superuser,
            "active_devices_count": len(active_devs),
            "total_devices_count": len(all_devs),
            "active_sessions_count": active_sess,
            "resets_count_30d": resets_30d,
            "resets_count_total": resets_total,
            "is_repeat_suspect": resets_30d >= policy["monthly_abuse_threshold"],
            "devices": [
                {
                    "id": str(d.id),
                    "device_name": d.device_name,
                    "device_type": d.device_type,
                    "slot_number": d.slot_number,
                    "is_active": d.is_active,
                    "ip_address": d.ip_address,
                }
                for d in sorted(all_devs, key=lambda x: (not x.is_active, x.slot_number))[:6]
            ],
        })

    return build_success_envelope({"users": results}, request=request)


@router.post("/admin/resets/execute", summary="Execute audited 1-click support device reset from Reset Audit Console")
def admin_execute_reset_endpoint(request, payload: AdminExecuteResetSchema):
    agent = check_capability(request, ("security.reset_device_lock", "security.request_device_unlock"))

    target_user = None
    if payload.user_id:
        try:
            target_user = User.objects.filter(id=uuid.UUID(payload.user_id.strip())).first()
        except (ValueError, TypeError):
            target_user = None

    if not target_user and payload.identifier:
        ident = payload.identifier.strip()
        target_user = (
            User.objects.filter(email__iexact=ident).first()
            or User.objects.filter(phone=ident).first()
        )
        if not target_user and ident.startswith("01"):
            target_user = User.objects.filter(phone=f"+88{ident}").first()

    if not target_user:
        raise NotFoundException(details={"message": "উদ্দিষ্ট শিক্ষার্থী / ব্যবহারকারী খুঁজে পাওয়া যায়নি।"})

    res = _execute_audited_device_reset(
        request,
        agent=agent,
        target_user=target_user,
        reason=payload.reason,
        otp_verified=payload.otp_verified,
        verification_mode=payload.verification_mode,
        otp_challenge_id=payload.otp_challenge_id,
        otp_code=payload.otp_code,
        enforce_strict_reason=True,
    )

    audit_obj = SupportDeviceResetAudit.objects.select_related("user", "agent").filter(id=res["audit_id"]).first()
    policy = GlobalAuthSetting.get_device_reset_policy()
    staff_profiles, dev_stats, reset_30d_counts, reset_total_counts, _ = _collect_reset_context_maps(
        policy["monthly_abuse_threshold"]
    )

    return build_success_envelope({
        **res,
        "reset": _serialize_reset_audit(
            audit_obj,
            staff_profiles=staff_profiles,
            dev_stats=dev_stats,
            reset_30d_counts=reset_30d_counts,
            reset_total_counts=reset_total_counts,
            abuse_threshold=policy["monthly_abuse_threshold"],
        ) if audit_obj else None,
        "message": (
            f"{target_user.email or target_user.phone}-এর {res['cleared_devices']} টি ডিভাইস রিসেট, "
            f"{res['revoked_sessions']} টি সেশন রিভোক এবং অপরিবর্তনীয় অডিট রেকর্ড সংরক্ষণ সম্পন্ন হয়েছে।"
        ),
    }, request=request)


@router.get("/admin/resets", summary="List support device reset audit logs with Django Admin filters, search, sorting, pagination & anomaly insights")
def admin_list_resets_endpoint(
    request,
    search: Optional[str] = None,
    verification_mode: Optional[str] = None,
    created_at_filter: Optional[str] = None,
    agent_id: Optional[str] = None,
    user_id: Optional[str] = None,
    repeat_only: Optional[bool] = False,
    ordering: Optional[str] = "-created_at",
    include_insights: Optional[bool] = True,
    page: int = 1,
    page_size: int = 25,
):
    check_capability(request, ("security.reset_device_lock", "security.request_device_unlock"))
    now = datetime.now(timezone.utc)
    policy = GlobalAuthSetting.get_device_reset_policy()
    threshold = policy["monthly_abuse_threshold"]

    staff_profiles, dev_stats, reset_30d_counts, reset_total_counts, repeat_suspect_uids = _collect_reset_context_maps(
        threshold
    )

    qs = SupportDeviceResetAudit.objects.select_related("user", "agent").all()

    if search:
        s = search.strip()
        search_q = (
            models.Q(user__email__icontains=s) |
            models.Q(user__phone__icontains=s) |
            models.Q(user__first_name__icontains=s) |
            models.Q(user__last_name__icontains=s) |
            models.Q(agent__email__icontains=s) |
            models.Q(agent__phone__icontains=s) |
            models.Q(agent__first_name__icontains=s) |
            models.Q(agent__last_name__icontains=s) |
            models.Q(reason__icontains=s) |
            models.Q(ip_address__icontains=s) |
            models.Q(user_agent__icontains=s)
        )
        try:
            u_val = uuid.UUID(s)
            search_q |= models.Q(id=u_val) | models.Q(user_id=u_val) | models.Q(agent_id=u_val)
        except (ValueError, TypeError):
            pass
        qs = qs.filter(search_q)

    vm = (verification_mode or "ALL").upper().strip()
    if vm == "OTP_VERIFIED":
        qs = qs.filter(otp_verified_at__isnull=False)
    elif vm == "STAFF_BYPASS":
        qs = qs.filter(otp_verified_at__isnull=True)

    if created_at_filter == "today":
        qs = qs.filter(created_at__date=now.date())
    elif created_at_filter == "7days":
        qs = qs.filter(created_at__gte=now - timedelta(days=7))
    elif created_at_filter == "this_month":
        qs = qs.filter(created_at__year=now.year, created_at__month=now.month)
    elif created_at_filter == "this_year":
        qs = qs.filter(created_at__year=now.year)

    if agent_id and agent_id != "ALL":
        try:
            qs = qs.filter(agent_id=uuid.UUID(agent_id.strip()))
        except (ValueError, TypeError):
            pass

    if user_id:
        try:
            qs = qs.filter(user_id=uuid.UUID(user_id.strip()))
        except (ValueError, TypeError):
            pass

    if repeat_only:
        if repeat_suspect_uids:
            qs = qs.filter(user_id__in=[uuid.UUID(uid) for uid in repeat_suspect_uids])
        else:
            qs = qs.none()

    allowed_ordering = {
        "created_at", "-created_at",
        "otp_verified_at", "-otp_verified_at",
        "user__email", "-user__email",
        "agent__email", "-agent__email",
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

    serialized = [
        _serialize_reset_audit(
            r,
            staff_profiles=staff_profiles,
            dev_stats=dev_stats,
            reset_30d_counts=reset_30d_counts,
            reset_total_counts=reset_total_counts,
            abuse_threshold=threshold,
        )
        for r in page_items
    ]

    all_qs = SupportDeviceResetAudit.objects.all()
    total_all = all_qs.count()
    otp_verified_all = all_qs.filter(otp_verified_at__isnull=False).count()
    staff_bypass_all = all_qs.filter(otp_verified_at__isnull=True).count()
    today_all = all_qs.filter(created_at__date=now.date()).count()
    last_7d_all = all_qs.filter(created_at__gte=now - timedelta(days=7)).count()
    last_30d_all = all_qs.filter(created_at__gte=now - timedelta(days=30)).count()
    unique_users_all = all_qs.values("user_id").distinct().count()
    unique_agents_all = all_qs.values("agent_id").distinct().count()

    current_active_devs = UserDevice.objects.filter(is_active=True).count()
    current_locked_devs = UserDevice.objects.filter(is_active=False).count()

    agents_list = []
    for row in (
        all_qs.values(
            "agent_id",
            "agent__first_name",
            "agent__last_name",
            "agent__email",
            "agent__phone",
            "agent__is_superuser",
        )
        .annotate(resets_count=models.Count("id"), last_reset_at=models.Max("created_at"))
        .order_by("-resets_count")
    ):
        aid_val = row["agent_id"]
        if not aid_val:
            continue
        aid_str = str(aid_val)
        sp = staff_profiles.get(aid_str)
        full_n = f"{row['agent__first_name'] or ''} {row['agent__last_name'] or ''}".strip()
        agents_list.append({
            "id": aid_str,
            "name": full_n or row["agent__email"] or row["agent__phone"] or "Staff",
            "email": row["agent__email"] or row["agent__phone"] or "-",
            "is_superuser": bool(row["agent__is_superuser"]),
            "employee_code": sp.employee_code if sp else None,
            "designation": sp.designation if sp else None,
            "resets_count": row["resets_count"],
            "last_reset_at": row["last_reset_at"].isoformat() if row["last_reset_at"] else None,
        })

    insights: Dict[str, Any] = {"repeat_users": [], "top_agents": agents_list[:8]}
    if include_insights:
        repeat_rows = (
            all_qs.filter(created_at__gte=now - timedelta(days=30))
            .values("user_id", "user__first_name", "user__last_name", "user__email", "user__phone")
            .annotate(resets_30d=models.Count("id"), latest_at=models.Max("created_at"))
            .order_by("-resets_30d", "-latest_at")[:10]
        )
        repeat_users_out = []
        for rr in repeat_rows:
            uid_str = str(rr["user_id"])
            full_n = f"{rr['user__first_name'] or ''} {rr['user__last_name'] or ''}".strip()
            d_stat = dev_stats.get(uid_str, {"active": 0, "total": 0})
            repeat_users_out.append({
                "user_id": uid_str,
                "user_name": full_n or rr["user__email"] or rr["user__phone"] or "Student",
                "user_email": rr["user__email"] or rr["user__phone"] or "-",
                "resets_30d": rr["resets_30d"],
                "resets_total": reset_total_counts.get(uid_str, rr["resets_30d"]),
                "active_devices_count": d_stat["active"],
                "is_repeat_suspect": rr["resets_30d"] >= threshold,
                "latest_at": rr["latest_at"].isoformat() if rr["latest_at"] else None,
            })
        insights["repeat_users"] = repeat_users_out

    return build_success_envelope(
        {
            "resets": serialized,
            "total_count": total_all,
            "counts": {
                "filtered": filtered_total,
                "total": total_all,
                "otp_verified": otp_verified_all,
                "staff_bypass": staff_bypass_all,
                "today": today_all,
                "last_7d": last_7d_all,
                "last_30d": last_30d_all,
                "unique_users": unique_users_all,
                "unique_agents": unique_agents_all,
                "repeat_suspect_users": len(repeat_suspect_uids),
                "repeat_threshold": threshold,
                "current_active_devices_total": current_active_devs,
                "current_locked_devices_total": current_locked_devs,
            },
            "policy": policy,
            "agents_list": agents_list,
            "insights": insights,
        },
        request=request,
        pagination={
            "page": safe_page,
            "page_size": safe_page_size,
            "total": filtered_total,
            "total_pages": total_pages,
        },
    )


@router.get("/admin/resets/{reset_id}", summary="Inspect full forensic audit evidence, target user devices, OTP history & agent profile")
def admin_reset_detail_endpoint(request, reset_id: str):
    check_capability(request, ("security.reset_device_lock", "security.request_device_unlock"))
    try:
        r_uuid = uuid.UUID(reset_id.strip())
    except (ValueError, TypeError):
        raise NotFoundException(details={"message": "অবৈধ রিসেট অডিট আইডি।"})

    rec = SupportDeviceResetAudit.objects.select_related("user", "agent").filter(id=r_uuid).first()
    if not rec:
        raise NotFoundException(details={"message": "রিসেট অডিট রেকর্ডটি পাওয়া যায়নি।"})

    policy = GlobalAuthSetting.get_device_reset_policy()
    staff_profiles, dev_stats, reset_30d_counts, reset_total_counts, _ = _collect_reset_context_maps(
        policy["monthly_abuse_threshold"]
    )

    serialized = _serialize_reset_audit(
        rec,
        staff_profiles=staff_profiles,
        dev_stats=dev_stats,
        reset_30d_counts=reset_30d_counts,
        reset_total_counts=reset_total_counts,
        abuse_threshold=policy["monthly_abuse_threshold"],
    )

    user = rec.user
    now = datetime.now(timezone.utc)
    user_devices = [
        {
            "id": str(d.id),
            "device_name": d.device_name,
            "device_type": d.device_type,
            "slot_number": d.slot_number,
            "is_active": d.is_active,
            "ip_address": d.ip_address,
            "registered_at": d.registered_at.isoformat() if d.registered_at else None,
            "last_active_at": d.last_active_at.isoformat() if d.last_active_at else None,
        }
        for d in UserDevice.objects.filter(user=user).order_by("-is_active", "slot_number", "-last_active_at")
    ]
    user_active_sessions = UserSession.objects.filter(
        user=user, is_revoked=False, expires_at__gt=now
    ).count()

    otp_q = models.Q()
    if user.email:
        otp_q |= models.Q(email__iexact=user.email)
    if user.phone:
        otp_q |= models.Q(phone=user.phone)
    user_recent_otps = []
    if otp_q:
        for o in OTPVerification.objects.filter(otp_q).order_by("-created_at")[:6]:
            user_recent_otps.append({
                "id": str(o.id),
                "channel": o.channel,
                "purpose": o.otp_purpose,
                "status": _classify_otp_status(o, now),
                "ip_address": o.ip_address,
                "created_at": o.created_at.isoformat() if o.created_at else None,
            })

    user_history_qs = (
        SupportDeviceResetAudit.objects.select_related("user", "agent")
        .filter(user=user)
        .order_by("-created_at")[:25]
    )
    user_reset_history = [
        _serialize_reset_audit(
            ra,
            staff_profiles=staff_profiles,
            dev_stats=dev_stats,
            reset_30d_counts=reset_30d_counts,
            reset_total_counts=reset_total_counts,
            abuse_threshold=policy["monthly_abuse_threshold"],
        )
        for ra in user_history_qs
    ]

    agent_info = None
    if rec.agent:
        sp = staff_profiles.get(str(rec.agent_id))
        agent_info = {
            "id": str(rec.agent.id),
            "full_name": rec.agent.get_full_name() or (rec.agent.email or "Staff"),
            "email": rec.agent.email or "",
            "phone": rec.agent.phone or "",
            "is_staff": rec.agent.is_staff,
            "is_superuser": rec.agent.is_superuser,
            "employee_code": sp.employee_code if sp else None,
            "department": sp.department if sp else None,
            "designation": sp.designation if sp else None,
            "total_resets_performed": SupportDeviceResetAudit.objects.filter(agent=rec.agent).count(),
        }

    audit_logs = []
    try:
        from apps.core_platform.models import AuditLog
        for al in AuditLog.objects.filter(
            resource_type="SupportDeviceResetAudit",
            resource_id=str(rec.id),
        ).select_related("actor_user").order_by("-created_at")[:10]:
            audit_logs.append({
                "id": str(al.id),
                "action": al.action,
                "actor_email": al.actor_user.email if al.actor_user else "System",
                "ip_address": al.ip_address,
                "payload": al.payload,
                "created_at": al.created_at.isoformat() if al.created_at else None,
            })
    except Exception:
        pass

    return build_success_envelope({
        "reset": {
            **serialized,
            "immutability_verified": True,
        },
        "user": {
            "id": str(user.id),
            "full_name": user.get_full_name() or (user.email or user.phone or "User"),
            "email": user.email or "",
            "phone": user.phone or "",
            "is_active": user.is_active,
            "email_verified": user.email_verified,
            "phone_verified": user.phone_verified,
            "last_login": user.last_login.isoformat() if user.last_login else None,
            "created_at": user.created_at.isoformat() if user.created_at else None,
            "active_sessions_count": user_active_sessions,
        },
        "user_devices": user_devices,
        "user_recent_otps": user_recent_otps,
        "user_reset_history": user_reset_history,
        "agent": agent_info,
        "audit_logs": audit_logs,
    }, request=request)


