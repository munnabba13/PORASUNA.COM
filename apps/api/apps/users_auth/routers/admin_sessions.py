# -*- coding: utf-8 -*-
"""Admin User Sessions Management & Hygiene Endpoints"""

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


SESSION_TOKEN_LIFETIME_DAYS = 30


def _serialize_session(
    s: UserSession,
    now: datetime,
    active_sid: Optional[str] = None,
) -> Dict[str, Any]:
    is_expired = bool(s.expires_at and s.expires_at <= now)
    if s.is_revoked:
        status = "REVOKED"
    elif is_expired:
        status = "EXPIRED"
    else:
        status = "ACTIVE"

    remaining_seconds = 0
    if s.expires_at and s.expires_at > now:
        remaining_seconds = int((s.expires_at - now).total_seconds())

    is_expiring_soon = status == "ACTIVE" and remaining_seconds <= 72 * 3600
    token_hash = s.refresh_token_hash or ""
    hash_short = f"{token_hash[:8]}…{token_hash[-6:]}" if len(token_hash) > 16 else token_hash

    dev = s.device
    device_type = dev.device_type if dev else "UNLINKED"
    device_name = dev.device_name if dev else "ওয়েব ব্রাউজার (আনলিংকড)"
    user_agent = dev.user_agent if dev and dev.user_agent else device_name

    return {
        "id": str(s.id),
        "user_id": str(s.user.id),
        "user_email": s.user.email or "-",
        "user_phone": s.user.phone or "-",
        "user_name": s.user.get_full_name() or (s.user.email.split("@")[0] if s.user.email else "User"),
        "user_is_active": s.user.is_active,
        "user_is_staff": s.user.is_staff,
        "user_is_superuser": s.user.is_superuser,
        "device_id": str(dev.id) if dev else None,
        "device_name": device_name,
        "device_type": device_type,
        "device_slot": dev.slot_number if dev else None,
        "device_is_active": dev.is_active if dev else None,
        "device_fingerprint": dev.device_fingerprint if dev else None,
        "ip_address": s.ip_address,
        "user_agent": user_agent,
        "refresh_token_hash": token_hash,
        "refresh_token_hash_short": hash_short,
        "status": status,
        "is_revoked": s.is_revoked,
        "is_expired": is_expired,
        "is_expiring_soon": is_expiring_soon,
        "is_current": bool(active_sid and str(s.id) == str(active_sid)),
        "remaining_seconds": remaining_seconds,
        "expires_at": s.expires_at.isoformat() if s.expires_at else None,
        "created_at": s.created_at.isoformat() if s.created_at else None,
    }


@router.get("/admin/sessions", summary="List user sessions with full Django Admin filters, search, sorting, pagination & user overview")
def admin_list_sessions_endpoint(
    request,
    search: Optional[str] = None,
    status: Optional[str] = None,
    is_revoked: Optional[bool] = None,
    device_type: Optional[str] = None,
    user_role: Optional[str] = None,
    user_id: Optional[str] = None,
    device_id: Optional[str] = None,
    created_at_filter: Optional[str] = None,
    expires_at_filter: Optional[str] = None,
    ordering: Optional[str] = "-created_at",
    include_summary: Optional[bool] = False,
    page: int = 1,
    page_size: int = 25,
):
    check_capability(request, ("security.manage_otp_sessions", "users.view_profiles"))
    now = datetime.now(timezone.utc)
    qs = UserSession.objects.select_related("user", "device").all()

    if search:
        search = search.strip()
        search_q = (
            models.Q(user__email__icontains=search) |
            models.Q(user__phone__icontains=search) |
            models.Q(user__first_name__icontains=search) |
            models.Q(user__last_name__icontains=search) |
            models.Q(ip_address__icontains=search) |
            models.Q(refresh_token_hash__icontains=search) |
            models.Q(device__device_name__icontains=search) |
            models.Q(device__device_fingerprint__icontains=search) |
            models.Q(device__user_agent__icontains=search)
        )
        try:
            search_q |= models.Q(id=uuid.UUID(search))
        except (ValueError, TypeError):
            pass
        qs = qs.filter(search_q)

    norm_status = (status or "").upper().strip()
    if norm_status == "ACTIVE":
        qs = qs.filter(is_revoked=False, expires_at__gt=now)
    elif norm_status == "REVOKED":
        qs = qs.filter(is_revoked=True)
    elif norm_status == "EXPIRED":
        qs = qs.filter(is_revoked=False, expires_at__lte=now)
    elif norm_status == "EXPIRING_SOON":
        qs = qs.filter(is_revoked=False, expires_at__gt=now, expires_at__lte=now + timedelta(days=3))
    elif norm_status == "LOCKED_DEVICE":
        qs = qs.filter(is_revoked=False, expires_at__gt=now, device__isnull=False, device__is_active=False)
    elif is_revoked is not None:
        qs = qs.filter(is_revoked=is_revoked)

    if device_type and device_type != "ALL":
        dt_upper = device_type.upper().strip()
        if dt_upper == "UNLINKED":
            qs = qs.filter(device__isnull=True)
        elif dt_upper in {"WEB", "ANDROID", "IOS"}:
            qs = qs.filter(device__device_type=dt_upper)

    if user_role and user_role != "ALL":
        ur_upper = user_role.upper().strip()
        if ur_upper == "STAFF":
            qs = qs.filter(models.Q(user__is_staff=True) | models.Q(user__is_superuser=True))
        elif ur_upper == "CUSTOMER":
            qs = qs.filter(user__is_staff=False, user__is_superuser=False)

    if user_id:
        try:
            qs = qs.filter(user_id=uuid.UUID(user_id.strip()))
        except (ValueError, TypeError):
            pass

    if device_id:
        try:
            qs = qs.filter(device_id=uuid.UUID(device_id.strip()))
        except (ValueError, TypeError):
            pass

    if created_at_filter == "today":
        qs = qs.filter(created_at__date=now.date())
    elif created_at_filter == "7days":
        qs = qs.filter(created_at__gte=now - timedelta(days=7))
    elif created_at_filter == "this_month":
        qs = qs.filter(created_at__year=now.year, created_at__month=now.month)
    elif created_at_filter == "this_year":
        qs = qs.filter(created_at__year=now.year)

    if expires_at_filter == "expired":
        qs = qs.filter(expires_at__lte=now)
    elif expires_at_filter == "valid":
        qs = qs.filter(expires_at__gt=now)
    elif expires_at_filter == "24h":
        qs = qs.filter(expires_at__gt=now, expires_at__lte=now + timedelta(hours=24))
    elif expires_at_filter == "7days":
        qs = qs.filter(expires_at__gt=now, expires_at__lte=now + timedelta(days=7))

    allowed_ordering = {
        "created_at", "-created_at",
        "expires_at", "-expires_at",
        "is_revoked", "-is_revoked",
        "ip_address", "-ip_address",
        "user__email", "-user__email",
        "device__device_name", "-device__device_name",
    }
    order_field = ordering if ordering in allowed_ordering else "-created_at"
    qs = qs.order_by(order_field)

    filtered_total = qs.count()
    safe_page_size = max(1, min(page_size, 200))
    total_pages = max(1, (filtered_total + safe_page_size - 1) // safe_page_size)
    safe_page = max(1, min(page, total_pages))
    offset = (safe_page - 1) * safe_page_size
    page_items = list(qs[offset:offset + safe_page_size])

    active_sid = getattr(request, "auth_session_id", None)
    data = [_serialize_session(s, now, active_sid=active_sid) for s in page_items]

    # Comprehensive analytics counts across entire DB
    all_sessions_qs = UserSession.objects.all()
    active_qs = all_sessions_qs.filter(is_revoked=False, expires_at__gt=now)

    total_sessions = all_sessions_qs.count()
    active_sessions = active_qs.count()
    revoked_sessions = all_sessions_qs.filter(is_revoked=True).count()
    expired_sessions = all_sessions_qs.filter(is_revoked=False, expires_at__lte=now).count()
    expiring_soon_sessions = active_qs.filter(expires_at__lte=now + timedelta(days=3)).count()
    unique_users_active = active_qs.values("user_id").distinct().count()
    unique_ips_active = active_qs.values("ip_address").distinct().count()
    staff_active = active_qs.filter(
        models.Q(user__is_staff=True) | models.Q(user__is_superuser=True)
    ).count()
    orphaned_or_locked_device = active_qs.filter(device__isnull=False, device__is_active=False).count()

    # Detect duplicate active sessions per (user, device)
    dup_device_groups = (
        active_qs.filter(device__isnull=False)
        .values("user_id", "device_id")
        .annotate(cnt=models.Count("id"))
        .filter(cnt__gt=1)
    )
    duplicate_device_sessions = sum(max(0, r["cnt"] - 1) for r in dup_device_groups)
    multi_session_users = (
        active_qs.values("user_id")
        .annotate(cnt=models.Count("id"))
        .filter(cnt__gt=1)
        .count()
    )

    by_device_type = {"WEB": 0, "ANDROID": 0, "IOS": 0, "UNLINKED": 0}
    for row in active_qs.values("device__device_type").annotate(cnt=models.Count("id")):
        key = row["device__device_type"] or "UNLINKED"
        by_device_type[key] = row["cnt"]

    response_payload: Dict[str, Any] = {
        "sessions": data,
        "counts": {
            "filtered": filtered_total,
            "total": total_sessions,
            "active": active_sessions,
            "revoked": revoked_sessions,
            "expired": expired_sessions,
            "expiring_soon": expiring_soon_sessions,
            "unique_users_active": unique_users_active,
            "unique_ips_active": unique_ips_active,
            "staff_active": staff_active,
            "orphaned_or_locked_device": orphaned_or_locked_device,
            "duplicate_device_sessions": duplicate_device_sessions,
            "multi_session_users": multi_session_users,
            "by_device_type": by_device_type,
            "token_lifetime_days": SESSION_TOKEN_LIFETIME_DAYS,
        },
    }

    if include_summary:
        users_with_sess_qs = (
            User.objects.filter(sessions__isnull=False)
            .distinct()
            .prefetch_related("sessions__device", "devices")
            .order_by("-last_login", "email")
        )
        if search:
            users_with_sess_qs = users_with_sess_qs.filter(
                models.Q(email__icontains=search) |
                models.Q(phone__icontains=search) |
                models.Q(first_name__icontains=search) |
                models.Q(last_name__icontains=search) |
                models.Q(sessions__ip_address__icontains=search)
            ).distinct()

        user_summaries = []
        for u in users_with_sess_qs[:100]:
            all_u_sess = sorted(u.sessions.all(), key=lambda x: x.created_at, reverse=True)
            active_u_sess = [x for x in all_u_sess if not x.is_revoked and x.expires_at > now]
            revoked_u_cnt = sum(1 for x in all_u_sess if x.is_revoked)
            expired_u_cnt = sum(1 for x in all_u_sess if not x.is_revoked and x.expires_at <= now)
            unique_ips = list(dict.fromkeys(x.ip_address for x in active_u_sess if x.ip_address))

            dev_counts: Dict[str, int] = {}
            has_locked_dev = False
            for x in active_u_sess:
                if x.device:
                    did = str(x.device_id)
                    dev_counts[did] = dev_counts.get(did, 0) + 1
                    if not x.device.is_active:
                        has_locked_dev = True
            has_dup_dev = any(c > 1 for c in dev_counts.values())

            user_summaries.append({
                "user_id": str(u.id),
                "user_name": u.get_full_name() or (u.email.split("@")[0] if u.email else "User"),
                "user_email": u.email or "-",
                "user_phone": u.phone or "-",
                "is_staff": u.is_staff,
                "is_superuser": u.is_superuser,
                "is_active": u.is_active,
                "active_count": len(active_u_sess),
                "revoked_count": revoked_u_cnt,
                "expired_count": expired_u_cnt,
                "total_count": len(all_u_sess),
                "unique_ips": unique_ips,
                "has_duplicate_device_session": has_dup_dev,
                "has_locked_device_session": has_locked_dev,
                "latest_login_at": all_u_sess[0].created_at.isoformat() if all_u_sess else None,
                "sessions": [_serialize_session(x, now, active_sid=active_sid) for x in all_u_sess[:10]],
            })
        response_payload["user_summaries"] = user_summaries

    return build_success_envelope(
        response_payload,
        request=request,
        pagination={
            "page": safe_page,
            "page_size": safe_page_size,
            "total": filtered_total,
            "total_pages": total_pages,
        },
    )


@router.post("/admin/sessions/cleanup", summary="Run session hygiene & anomaly cleanup")
def admin_cleanup_sessions_endpoint(request, payload: AdminSessionCleanupSchema):
    admin_user = check_capability(request, ("security.manage_otp_sessions", "users.manage_all"))
    now = datetime.now(timezone.utc)
    mode = (payload.mode or "").strip().lower()
    affected = 0

    with transaction.atomic():
        if mode == "expired_only":
            qs = UserSession.objects.filter(is_revoked=False, expires_at__lte=now)
            sids = list(qs.values_list("id", flat=True))
            affected, _ = qs.delete()
            for sid in sids:
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            msg = f"{len(sids)} টি মেয়াদোত্তীর্ণ সেশন ডাটাবেজ থেকে পরিষ্কার করা হয়েছে।"

        elif mode == "expired_and_revoked":
            qs = UserSession.objects.filter(models.Q(is_revoked=True) | models.Q(expires_at__lte=now))
            if payload.older_than_days and payload.older_than_days > 0:
                cutoff = now - timedelta(days=payload.older_than_days)
                qs = qs.filter(created_at__lte=cutoff)
            sids = list(qs.values_list("id", flat=True))
            affected, _ = qs.delete()
            for sid in sids:
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            msg = f"{len(sids)} টি রিভোকড ও মেয়াদোত্তীর্ণ সেশন ডাটাবেজ থেকে মুছে ফেলা হয়েছে।"

        elif mode == "deduplicate_device":
            active_qs = UserSession.objects.filter(
                is_revoked=False, expires_at__gt=now, device__isnull=False
            ).order_by("user_id", "device_id", "-created_at")
            seen_pairs = set()
            dup_ids = []
            for s in active_qs:
                pair = (str(s.user_id), str(s.device_id))
                if pair in seen_pairs:
                    dup_ids.append(s.id)
                else:
                    seen_pairs.add(pair)
            if dup_ids:
                affected = UserSession.objects.filter(id__in=dup_ids).update(is_revoked=True)
                for sid in dup_ids:
                    cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            msg = (
                f"প্রতি ডিভাইসে সর্বশেষ ১টি রেখে {affected} টি অতিরিক্ত ডুপ্লিকেট সেশন রিভোক করা হয়েছে।"
                if affected else "কোনো ডুপ্লিকেট ডিভাইস সেশন পাওয়া যায়নি।"
            )

        elif mode == "lock_orphaned":
            qs = UserSession.objects.filter(is_revoked=False, expires_at__gt=now, device__isnull=False, device__is_active=False)
            sids = list(qs.values_list("id", flat=True))
            uids = list(qs.values_list("user_id", flat=True).distinct())
            affected = qs.update(is_revoked=True)
            for sid in sids:
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            for uid in uids:
                bump_user_token_version(uid)
            msg = (
                f"লকড ডিভাইসের সাথে যুক্ত {affected} টি সক্রিয় সেশন রিভোক করা হয়েছে।"
                if affected else "লকড ডিভাইসের কোনো সক্রিয় সেশন নেই।"
            )
        else:
            raise PorasunaException(code="INVALID_CLEANUP_MODE", message="অবৈধ ক্লিনআপ মোড নির্বাচন করা হয়েছে।", status=400)

    _log_session_audit(request, admin_user, "SESSION_CLEANUP", mode, {"mode": mode, "affected_count": affected})
    return build_success_envelope({
        "mode": mode,
        "affected_count": affected,
        "message": msg,
    }, request=request)


@router.post("/admin/sessions/bulk-revoke", summary="Bulk revoke user sessions")
def admin_bulk_revoke_sessions_endpoint(request, payload: AdminBulkSessionRevokeSchema):
    admin_user = check_capability(request, ("security.manage_otp_sessions", "users.manage_all"))
    valid_ids = _parse_valid_uuids(payload.session_ids)
    sessions = UserSession.objects.filter(id__in=valid_ids)
    sids = list(sessions.values_list("id", flat=True))
    count = sessions.update(is_revoked=True)
    for sid in sids:
        cache.set(f"revoked_sess:{sid}", True, timeout=86400)
    _log_session_audit(request, admin_user, "SESSION_BULK_REVOKE", "bulk", {"count": count})
    return build_success_envelope({
        "affected_count": count,
        "message": f"{count} টি সেশন সফলভাবে রিভোক করা হয়েছে।"
    }, request=request)


@router.post("/admin/sessions/bulk-action", summary="Full Django Admin bulk actions for user sessions")
def admin_bulk_session_action_endpoint(request, payload: AdminBulkSessionActionSchema):
    admin_user = check_capability(request, ("security.manage_otp_sessions", "users.manage_all"))
    valid_ids = _parse_valid_uuids(payload.session_ids)
    if not valid_ids:
        raise PorasunaException(code="NO_SESSIONS_SELECTED", message="কোনো সেশন নির্বাচিত হয়নি।", status=400)

    now = datetime.now(timezone.utc)
    qs = UserSession.objects.select_related("user").filter(id__in=valid_ids)
    sessions_list = list(qs)
    if not sessions_list:
        raise NotFoundException(details={"message": "নির্বাচিত সেশনসমূহ পাওয়া যায়নি।"})

    action = (payload.action or "").strip().lower()
    affected = 0
    skipped = 0

    with transaction.atomic():
        if action == "revoke":
            sids = [s.id for s in sessions_list]
            affected = UserSession.objects.filter(id__in=sids, is_revoked=False).update(is_revoked=True)
            for sid in sids:
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            msg = f"{affected} টি সেশন সফলভাবে রিভোক করা হয়েছে।"

        elif action == "restore":
            for s in sessions_list:
                if s.expires_at and s.expires_at <= now:
                    skipped += 1
                    continue
                if s.is_revoked:
                    s.is_revoked = False
                    s.save(update_fields=["is_revoked"])
                cache.delete(f"revoked_sess:{s.id}")
                affected += 1
            msg = f"{affected} টি সেশন পুনরায় সক্রিয় করা হয়েছে।" + (f" ({skipped} টি মেয়াদোত্তীর্ণ হওয়ায় স্কিপ হয়েছে)" if skipped else "")

        elif action in {"extend_7d", "extend_30d"}:
            days = 7 if action == "extend_7d" else 30
            for s in sessions_list:
                base_time = s.expires_at if (s.expires_at and s.expires_at > now) else now
                s.expires_at = base_time + timedelta(days=days)
                if s.is_revoked:
                    s.is_revoked = False
                s.save(update_fields=["expires_at", "is_revoked"])
                cache.delete(f"revoked_sess:{s.id}")
                affected += 1
            msg = f"{affected} টি সেশনের মেয়াদ +{days} দিন বাড়ানো হয়েছে।"

        elif action == "revoke_user_all":
            user_ids = list({s.user_id for s in sessions_list})
            for uid in user_ids:
                affected += _revoke_user_sessions_and_tokens(uid)
            msg = f"{len(user_ids)} জন ইউজারের মোট {affected} টি সক্রিয় সেশন ফোর্স লগআউট করা হয়েছে।"

        elif action == "delete":
            sids = [s.id for s in sessions_list]
            for sid in sids:
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            affected, _ = UserSession.objects.filter(id__in=sids).delete()
            msg = f"{len(sids)} টি সেশন রেকর্ড স্থায়ীভাবে মুছে ফেলা হয়েছে।"

        else:
            raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন নির্বাচন করা হয়েছে।", status=400)

    _log_session_audit(
        request,
        admin_user,
        f"SESSION_BULK_{action.upper()}",
        "bulk",
        {"count": affected, "skipped": skipped, "reason": payload.reason},
    )
    return build_success_envelope({
        "action": action,
        "affected_count": affected,
        "skipped_count": skipped,
        "message": msg,
    }, request=request)


@router.get("/admin/sessions/{session_id}", summary="Get complete session details, user profile, device & audit logs")
def admin_get_session_detail_endpoint(request, session_id: str):
    check_capability(request, ("security.manage_otp_sessions", "users.view_profiles"))
    sid_uuid = _parse_session_uuid(session_id)
    sess = UserSession.objects.select_related("user", "device").filter(id=sid_uuid).first()
    if not sess:
        raise NotFoundException(details={"message": "সেশন পাওয়া যায়নি।"})

    now = datetime.now(timezone.utc)
    active_sid = getattr(request, "auth_session_id", None)
    serialized = _serialize_session(sess, now, active_sid=active_sid)

    user_roles = list(sess.user.user_roles.values_list("role_id", flat=True))
    sibling_sessions = [
        _serialize_session(x, now, active_sid=active_sid)
        for x in UserSession.objects.select_related("user", "device")
        .filter(user=sess.user)
        .exclude(id=sess.id)
        .order_by("-created_at")[:15]
    ]

    device_detail = None
    if sess.device:
        d = sess.device
        device_detail = {
            "id": str(d.id),
            "device_name": d.device_name,
            "device_type": d.device_type,
            "device_fingerprint": d.device_fingerprint,
            "user_agent": d.user_agent,
            "ip_address": d.ip_address,
            "slot_number": d.slot_number,
            "is_active": d.is_active,
            "registered_at": d.registered_at.isoformat() if d.registered_at else None,
            "last_active_at": d.last_active_at.isoformat() if d.last_active_at else None,
        }

    audit_logs = []
    try:
        from apps.core_platform.models import AuditLog
        logs_qs = AuditLog.objects.select_related("actor_user").filter(
            resource_type="UserSession",
            resource_id__in=[str(sess.id), str(sess.user_id)],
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
        "session": serialized,
        "user": {
            "id": str(sess.user.id),
            "full_name": serialized["user_name"],
            "email": sess.user.email or "-",
            "phone": sess.user.phone or "-",
            "is_active": sess.user.is_active,
            "is_staff": sess.user.is_staff,
            "is_superuser": sess.user.is_superuser,
            "roles": user_roles,
            "last_login": sess.user.last_login.isoformat() if sess.user.last_login else None,
        },
        "device": device_detail,
        "sibling_sessions": sibling_sessions,
        "audit_logs": audit_logs,
    }, request=request)


@router.patch("/admin/sessions/{session_id}", summary="Edit session revocation state, expiry or IP (Django Admin Change View parity)")
def admin_update_session_endpoint(request, session_id: str, payload: AdminUpdateSessionSchema):
    admin_user = check_capability(request, ("security.manage_otp_sessions", "users.manage_all"))
    sid_uuid = _parse_session_uuid(session_id)
    sess = UserSession.objects.select_related("user", "device").filter(id=sid_uuid).first()
    if not sess:
        raise NotFoundException(details={"message": "সেশন পাওয়া যায়নি।"})

    now = datetime.now(timezone.utc)
    changes: Dict[str, Any] = {}

    with transaction.atomic():
        if payload.ip_address is not None and payload.ip_address.strip():
            new_ip = _normalize_ip_address(payload.ip_address, fallback=sess.ip_address)
            if new_ip != sess.ip_address:
                changes["ip_address"] = new_ip
                sess.ip_address = new_ip

        if payload.extend_days is not None and payload.extend_days > 0:
            days = min(365, payload.extend_days)
            base_time = sess.expires_at if (sess.expires_at and sess.expires_at > now) else now
            sess.expires_at = base_time + timedelta(days=days)
            changes["extend_days"] = days
        elif payload.expires_at is not None and payload.expires_at.strip():
            try:
                parsed_dt = datetime.fromisoformat(payload.expires_at.strip().replace("Z", "+00:00"))
                if parsed_dt.tzinfo is None:
                    parsed_dt = parsed_dt.replace(tzinfo=timezone.utc)
                sess.expires_at = parsed_dt
                changes["expires_at"] = parsed_dt.isoformat()
            except ValueError:
                raise PorasunaException(code="INVALID_DATETIME", message="সঠিক তারিখ ও সময় ফরম্যাট প্রদান করুন।", status=400)

        if payload.is_revoked is not None:
            sess.is_revoked = payload.is_revoked
            changes["is_revoked"] = payload.is_revoked
            if payload.is_revoked:
                cache.set(f"revoked_sess:{sess.id}", True, timeout=86400)
            else:
                if sess.expires_at and sess.expires_at <= now:
                    raise PorasunaException(
                        code="SESSION_EXPIRED",
                        message="মেয়াদোত্তীর্ণ সেশন পুনরায় সক্রিয় করতে আগে মেয়াদ বাড়ান।",
                        status=400,
                    )
                cache.delete(f"revoked_sess:{sess.id}")

        sess.save()

    _log_session_audit(request, admin_user, "SESSION_UPDATE", str(sess.id), {**changes, "reason": payload.reason})
    return build_success_envelope({
        "session": _serialize_session(sess, now, active_sid=getattr(request, "auth_session_id", None)),
        "message": "সেশনের তথ্য সফলভাবে আপডেট করা হয়েছে।",
    }, request=request)


@router.post("/admin/sessions/{session_id}/revoke", summary="Revoke a single user session")
def admin_revoke_session_endpoint(request, session_id: str):
    admin_user = check_capability(request, ("security.manage_otp_sessions", "users.manage_all"))
    sid_uuid = _parse_session_uuid(session_id)
    sess = UserSession.objects.select_related("user").filter(id=sid_uuid).first()
    if not sess:
        raise NotFoundException(details={"message": "সেশন পাওয়া যায়নি।"})

    body_data = _parse_optional_json(request)
    bump_ver = bool(body_data.get("bump_user_ver", False))
    reason_text = body_data.get("reason")

    sess.is_revoked = True
    sess.save(update_fields=["is_revoked"])
    cache.set(f"revoked_sess:{sess.id}", True, timeout=86400)

    if bump_ver:
        bump_user_token_version(sess.user_id)

    _log_session_audit(
        request,
        admin_user,
        "SESSION_REVOKE",
        str(sess.id),
        {"user_email": sess.user.email, "bump_user_ver": bump_ver, "reason": reason_text},
    )
    return build_success_envelope({"message": "সেশনটি সফলভাবে রিভোক (লগআউট) করা হয়েছে।"}, request=request)


@router.post("/admin/sessions/{session_id}/restore", summary="Restore a revoked non-expired session")
def admin_restore_session_endpoint(request, session_id: str):
    admin_user = check_capability(request, ("security.manage_otp_sessions", "users.manage_all"))
    sid_uuid = _parse_session_uuid(session_id)
    sess = UserSession.objects.select_related("user").filter(id=sid_uuid).first()
    if not sess:
        raise NotFoundException(details={"message": "সেশন পাওয়া যায়নি।"})

    now = datetime.now(timezone.utc)
    if sess.expires_at and sess.expires_at <= now:
        raise PorasunaException(
            code="SESSION_EXPIRED",
            message="এই সেশনটির মেয়াদ উত্তীর্ণ হয়েছে। মেয়াদ বাড়াতে এডিট বা এক্সটেন্ড ব্যবহার করুন।",
            status=400,
        )

    sess.is_revoked = False
    sess.save(update_fields=["is_revoked"])
    cache.delete(f"revoked_sess:{sess.id}")

    _log_session_audit(request, admin_user, "SESSION_RESTORE", str(sess.id), {"user_email": sess.user.email})
    return build_success_envelope({"message": "সেশনটি সফলভাবে পুনরায় সক্রিয় করা হয়েছে।"}, request=request)


@router.post("/admin/sessions/{session_id}/extend", summary="Extend session expiration lifetime")
def admin_extend_session_endpoint(request, session_id: str):
    admin_user = check_capability(request, ("security.manage_otp_sessions", "users.manage_all"))
    sid_uuid = _parse_session_uuid(session_id)
    sess = UserSession.objects.select_related("user").filter(id=sid_uuid).first()
    if not sess:
        raise NotFoundException(details={"message": "সেশন পাওয়া যায়নি।"})

    body_data = _parse_optional_json(request)
    try:
        raw_days = int(body_data.get("days", 30))
    except (TypeError, ValueError):
        raw_days = 30
    days = max(1, min(365, raw_days))
    now = datetime.now(timezone.utc)
    base_time = sess.expires_at if (sess.expires_at and sess.expires_at > now) else now
    sess.expires_at = base_time + timedelta(days=days)
    sess.is_revoked = False
    sess.save(update_fields=["expires_at", "is_revoked"])
    cache.delete(f"revoked_sess:{sess.id}")

    _log_session_audit(request, admin_user, "SESSION_EXTEND", str(sess.id), {"days": days, "expires_at": sess.expires_at.isoformat()})
    return build_success_envelope({
        "expires_at": sess.expires_at.isoformat(),
        "message": f"সেশনের মেয়াদ সফলভাবে +{days} দিন বাড়ানো হয়েছে।",
    }, request=request)


@router.delete("/admin/sessions/{session_id}", summary="Permanently delete a user session record")
def admin_delete_session_endpoint(request, session_id: str):
    admin_user = check_capability(request, ("security.manage_otp_sessions", "users.manage_all"))
    sid_uuid = _parse_session_uuid(session_id)
    sess = UserSession.objects.select_related("user").filter(id=sid_uuid).first()
    if not sess:
        raise NotFoundException(details={"message": "সেশন পাওয়া যায়নি।"})

    uid_email = sess.user.email
    cache.set(f"revoked_sess:{sess.id}", True, timeout=86400)
    sess.delete()

    _log_session_audit(request, admin_user, "SESSION_DELETE", str(sid_uuid), {"user_email": uid_email})
    return build_success_envelope({"message": "সেশন রেকর্ডটি স্থায়ীভাবে মুছে ফেলা হয়েছে।"}, request=request)


