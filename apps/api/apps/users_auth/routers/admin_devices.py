# -*- coding: utf-8 -*-
"""Admin Registered User Devices Management Endpoints"""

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


MAX_DEVICES_PER_USER = 3


def _sync_device_security_state(
    user_ids: List[Any],
    revoke_device_ids: Optional[List[Any]] = None,
    unlock_device_ids: Optional[List[Any]] = None,
    bump_user_ver: bool = False,
) -> int:
    """
    Synchronizes active session revocations and Redis device caches after any
    admin lock, unlock, edit, or delete operation.
    """
    revoked_sessions = 0
    if revoke_device_ids:
        sess_qs = UserSession.objects.filter(device_id__in=revoke_device_ids, is_revoked=False)
        revoked_sids = list(sess_qs.values_list("id", flat=True))
        revoked_sessions = sess_qs.update(is_revoked=True)
        for sid in revoked_sids:
            cache.set(f"revoked_sess:{sid}", True, timeout=86400)
        for did in revoke_device_ids:
            cache.set(f"revoked_dev:{did}", True, timeout=86400)

    if unlock_device_ids:
        for did in unlock_device_ids:
            cache.delete(f"revoked_dev:{did}")

    for uid in set(user_ids):
        active_ids = list(
            UserDevice.objects.filter(user_id=uid, is_active=True).values_list("id", flat=True)
        )
        cache.set(f"user:{uid}:devices", [str(i) for i in active_ids], timeout=86400)
        if bump_user_ver:
            bump_user_token_version(uid)

    return revoked_sessions


def _compute_user_device_stats() -> Dict[str, Dict[str, Any]]:
    """
    Computes active device counts, exemption flags, and conflict flags keyed by user_id str.
    Platform Admins (superusers & SUPERADMIN/ADMIN role holders) are exempt from slot limits.
    """
    exempt_uids = set(
        str(uid)
        for uid in User.objects.filter(
            models.Q(is_superuser=True) |
            models.Q(user_roles__role_id__in=DeviceService.EXEMPT_ROLE_IDS)
        ).values_list("id", flat=True).distinct()
    )

    stats: Dict[str, Dict[str, Any]] = {}
    for row in UserDevice.objects.filter(is_active=True).values("user_id", "slot_number"):
        uid = str(row["user_id"])
        entry = stats.setdefault(
            uid,
            {
                "active_count": 0,
                "slots": [],
                "has_duplicate_slot": False,
                "is_exempt": uid in exempt_uids,
            },
        )
        entry["active_count"] += 1
        if row["slot_number"] in entry["slots"]:
            entry["has_duplicate_slot"] = True
        entry["slots"].append(row["slot_number"])

    for uid in exempt_uids:
        if uid not in stats:
            stats[uid] = {
                "active_count": 0,
                "slots": [],
                "has_duplicate_slot": False,
                "is_exempt": True,
            }

    for uid, entry in stats.items():
        if entry["is_exempt"]:
            entry["has_conflict"] = False
        else:
            entry["has_conflict"] = (
                entry["active_count"] > _get_max_devices_per_user() or entry["has_duplicate_slot"]
            )
    return stats


def _serialize_device(
    d: UserDevice,
    user_stats: Optional[Dict[str, Dict[str, Any]]] = None,
    active_sessions_map: Optional[Dict[str, int]] = None,
) -> Dict[str, Any]:
    uid = str(d.user_id)
    ust = (user_stats or {}).get(uid, {})
    is_exempt = bool(ust.get("is_exempt") or d.user.is_superuser)
    return {
        "id": str(d.id),
        "user_id": uid,
        "user_email": d.user.email,
        "user_phone": d.user.phone or "-",
        "user_name": d.user.get_full_name() or (d.user.email.split("@")[0] if d.user.email else "User"),
        "user_is_active": d.user.is_active,
        "user_is_staff": d.user.is_staff,
        "user_is_superuser": d.user.is_superuser,
        "user_is_exempt": is_exempt,
        "device_name": d.device_name,
        "device_type": d.device_type,
        "device_fingerprint": d.device_fingerprint,
        "user_agent": d.user_agent or "-",
        "slot_number": d.slot_number,
        "is_active": d.is_active,
        "ip_address": d.ip_address,
        "registered_at": d.registered_at.isoformat(),
        "last_active_at": d.last_active_at.isoformat() if d.last_active_at else None,
        "active_sessions_count": (active_sessions_map or {}).get(str(d.id), 0),
        "user_active_devices_count": ust.get("active_count", 1 if d.is_active else 0),
        "has_conflict": False if is_exempt else bool(d.is_active and ust.get("has_conflict", False)),
    }


@router.get("/admin/devices", summary="List registered user devices with filters, pagination, and conflict analytics")
def admin_list_devices_endpoint(
    request,
    search: Optional[str] = None,
    is_active: Optional[bool] = None,
    device_type: Optional[str] = None,
    slot_number: Optional[int] = None,
    user_id: Optional[str] = None,
    conflict_only: Optional[bool] = None,
    last_active_filter: Optional[str] = None,
    ordering: Optional[str] = "-last_active_at",
    include_summary: Optional[bool] = False,
    page: int = 1,
    page_size: int = 25,
):
    check_capability(request, ("security.reset_device_lock", "users.view_profiles"))
    qs = UserDevice.objects.select_related("user").all()

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(user__email__icontains=search) |
            models.Q(user__phone__icontains=search) |
            models.Q(user__first_name__icontains=search) |
            models.Q(user__last_name__icontains=search) |
            models.Q(device_name__icontains=search) |
            models.Q(device_fingerprint__icontains=search) |
            models.Q(ip_address__icontains=search) |
            models.Q(user_agent__icontains=search)
        )
    if is_active is not None:
        qs = qs.filter(is_active=is_active)
    if device_type and device_type != "ALL":
        qs = qs.filter(device_type=device_type)
    if slot_number:
        qs = qs.filter(slot_number=slot_number)
    if user_id:
        qs = qs.filter(user_id=user_id)

    now = datetime.now(timezone.utc)
    if last_active_filter == "today":
        qs = qs.filter(last_active_at__date=now.date())
    elif last_active_filter == "7days":
        qs = qs.filter(last_active_at__gte=now - timedelta(days=7))
    elif last_active_filter == "this_month":
        qs = qs.filter(last_active_at__year=now.year, last_active_at__month=now.month)
    elif last_active_filter == "this_year":
        qs = qs.filter(last_active_at__year=now.year)

    user_stats = _compute_user_device_stats()
    conflict_user_ids = [uid for uid, st in user_stats.items() if st["has_conflict"]]
    if conflict_only:
        qs = qs.filter(user_id__in=conflict_user_ids, is_active=True)

    allowed_ordering = {
        "last_active_at", "-last_active_at",
        "registered_at", "-registered_at",
        "device_name", "-device_name",
        "slot_number", "-slot_number",
        "is_active", "-is_active",
        "user__email", "-user__email",
    }
    order_field = ordering if ordering in allowed_ordering else "-last_active_at"
    qs = qs.order_by(order_field)

    filtered_total = qs.count()
    safe_page_size = max(1, min(page_size, 200))
    total_pages = max(1, (filtered_total + safe_page_size - 1) // safe_page_size)
    safe_page = max(1, min(page, total_pages))
    offset = (safe_page - 1) * safe_page_size
    page_items = list(qs[offset:offset + safe_page_size])

    device_ids = [d.id for d in page_items]
    session_counts_rows = (
        UserSession.objects.filter(device_id__in=device_ids, is_revoked=False, expires_at__gt=now)
        .values("device_id")
        .annotate(cnt=models.Count("id"))
    )
    active_sessions_map = {str(r["device_id"]): r["cnt"] for r in session_counts_rows}

    data = [_serialize_device(d, user_stats, active_sessions_map) for d in page_items]

    total_devices = UserDevice.objects.count()
    active_devices = UserDevice.objects.filter(is_active=True).count()
    locked_devices = UserDevice.objects.filter(is_active=False).count()
    type_counts_raw = UserDevice.objects.values("device_type").annotate(cnt=models.Count("id"))
    by_type = {"WEB": 0, "ANDROID": 0, "IOS": 0}
    for row in type_counts_raw:
        t = row["device_type"]
        by_type[t] = row["cnt"]

    max_devs = _get_max_devices_per_user()
    active_sessions_total = UserSession.objects.filter(
        device__isnull=False, is_revoked=False, expires_at__gt=now
    ).count()
    users_with_devices_count = UserDevice.objects.values("user_id").distinct().count()
    users_at_limit = sum(
        1
        for st in user_stats.values()
        if (not st.get("is_exempt")) and st["active_count"] >= max_devs
    )
    conflict_devices_count = (
        UserDevice.objects.filter(user_id__in=conflict_user_ids, is_active=True).count()
        if conflict_user_ids else 0
    )

    response_payload: Dict[str, Any] = {
        "devices": data,
        "counts": {
            "filtered": filtered_total,
            "total": total_devices,
            "active": active_devices,
            "locked": locked_devices,
            "active_sessions": active_sessions_total,
            "users_with_devices": users_with_devices_count,
            "users_at_limit": users_at_limit,
            "conflict_users": len(conflict_user_ids),
            "conflict_devices": conflict_devices_count,
            "max_devices_per_user": max_devs,
            "by_type": by_type,
        },
    }

    if include_summary:
        users_with_dev_qs = (
            User.objects.filter(devices__isnull=False)
            .distinct()
            .prefetch_related("devices", "user_roles")
            .order_by("-last_login", "email")
        )
        if search:
            users_with_dev_qs = users_with_dev_qs.filter(
                models.Q(email__icontains=search) |
                models.Q(phone__icontains=search) |
                models.Q(first_name__icontains=search) |
                models.Q(last_name__icontains=search) |
                models.Q(devices__device_name__icontains=search)
            ).distinct()

        summary_users = list(users_with_dev_qs[:100])
        summary_uids = [u.id for u in summary_users]
        summary_sess_map: Dict[uuid.UUID, int] = {}
        summary_resets_map: Dict[uuid.UUID, int] = {}
        if summary_uids:
            for r in (
                UserSession.objects.filter(user_id__in=summary_uids, is_revoked=False, expires_at__gt=now)
                .values("user_id")
                .annotate(cnt=models.Count("id"))
            ):
                summary_sess_map[r["user_id"]] = r["cnt"]
            for r in (
                SupportDeviceResetAudit.objects.filter(user_id__in=summary_uids)
                .values("user_id")
                .annotate(cnt=models.Count("id"))
            ):
                summary_resets_map[r["user_id"]] = r["cnt"]

        summaries = []
        for u in summary_users:
            all_devs = sorted(u.devices.all(), key=lambda x: (not x.is_active, x.slot_number, x.registered_at))
            active_devs = [x for x in all_devs if x.is_active]
            st = user_stats.get(str(u.id), {"has_conflict": False, "is_exempt": u.is_superuser})
            active_sess = summary_sess_map.get(u.id, 0)
            summaries.append({
                "user_id": str(u.id),
                "user_name": u.get_full_name() or (u.email.split("@")[0] if u.email else "User"),
                "user_email": u.email,
                "user_phone": u.phone or "-",
                "is_staff": u.is_staff,
                "is_superuser": u.is_superuser,
                "is_exempt": bool(st.get("is_exempt") or u.is_superuser),
                "active_count": len(active_devs),
                "total_count": len(all_devs),
                "active_sessions_count": active_sess,
                "resets_count": summary_resets_map.get(u.id, 0),
                "has_conflict": bool(st.get("has_conflict", False)),
                "devices": [
                    {
                        "id": str(x.id),
                        "device_name": x.device_name,
                        "device_type": x.device_type,
                        "slot_number": x.slot_number,
                        "is_active": x.is_active,
                        "ip_address": x.ip_address,
                        "last_active_at": x.last_active_at.isoformat() if x.last_active_at else None,
                    }
                    for x in all_devs
                ],
            })
        response_payload["user_summaries"] = summaries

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


@router.post("/admin/devices", summary="Admin manually register / whitelist a device for a user")
def admin_create_device_endpoint(request, payload: AdminCreateDeviceSchema):
    agent = check_capability(request, ("security.reset_device_lock", "users.manage_all"))
    target_user = User.objects.filter(id=payload.user_id).first()
    if not target_user:
        raise NotFoundException(details={"message": "উদ্দিষ্ট ব্যবহারকারী পাওয়া যায়নি।"})
    if target_user.is_superuser and not agent.is_superuser and target_user.id != agent.id:
        raise ForbiddenException(details={"message": "সুপারইউজার ডিভাইস পরিবর্তনের অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})

    fp = (payload.device_fingerprint or "").strip()
    if not fp:
        fp = f"manual_{uuid.uuid4().hex[:24]}"

    existing_same_fp = UserDevice.objects.filter(user=target_user, device_fingerprint=fp).first()
    if existing_same_fp:
        raise PorasunaException(
            code="DEVICE_ALREADY_EXISTS",
            message="এই ব্যবহারকারীর জন্য একই ফিঙ্গারপ্রিন্টের ডিভাইস ইতিমধ্যেই নিবন্ধিত আছে।",
            status=400,
        )

    valid_type = (payload.device_type or "WEB").upper()
    if valid_type not in {"WEB", "ANDROID", "IOS"}:
        valid_type = "WEB"

    safe_ip = _normalize_ip_address(payload.ip_address, fallback=get_client_ip(request))
    is_exempt = DeviceService.is_user_exempt(target_user)

    max_devs = _get_max_devices_per_user()
    with transaction.atomic():
        active_devs = list(
            UserDevice.objects.filter(user=target_user, is_active=True).order_by("last_active_at", "registered_at")
        )
        revoked_ids = []
        if payload.is_active and (not is_exempt) and len(active_devs) >= max_devs:
            if not payload.force_replace_oldest:
                raise PorasunaException(
                    code="DEVICE_LIMIT_EXCEEDED",
                    message=f"এই ইউজারের ইতিমধ্যেই {len(active_devs)}/{max_devs} টি সক্রিয় ডিভাইস রয়েছে। পুরোনো ডিভাইস অটো-প্রতিস্থাপন অপশন অন করুন অথবা আগে রিসেট করুন।",
                    status=409,
                )
            while len(active_devs) >= max_devs:
                oldest = active_devs.pop(0)
                oldest.is_active = False
                oldest.save(update_fields=["is_active"])
                revoked_ids.append(oldest.id)

        used_slots = {d.slot_number for d in active_devs}
        if payload.slot_number and payload.slot_number >= 1 and payload.slot_number not in used_slots:
            slot_num = payload.slot_number
        else:
            slot_num = DeviceService.next_available_slot(active_devs)

        dev = UserDevice.objects.create(
            user=target_user,
            device_fingerprint=fp[:64],
            device_name=(payload.device_name or "Registered Device").strip()[:128],
            device_type=valid_type,
            user_agent=(payload.user_agent or "Admin Registered Device").strip(),
            ip_address=safe_ip,
            slot_number=slot_num,
            is_active=payload.is_active,
        )
        _sync_device_security_state(
            [target_user.id],
            revoke_device_ids=revoked_ids or None,
            unlock_device_ids=[dev.id] if payload.is_active else None,
            bump_user_ver=bool(revoked_ids),
        )

    return build_success_envelope({
        "device": _serialize_device(dev, _compute_user_device_stats(), {}),
        "message": f"ডিভাইস '{dev.device_name}' সফলভাবে স্লট {dev.slot_number}-এ নিবন্ধিত হয়েছে।",
    }, request=request)


@router.get("/admin/devices/{device_id}", summary="Get complete device details, sessions, sibling devices & reset history")
def admin_get_device_detail_endpoint(request, device_id: str):
    check_capability(request, ("security.reset_device_lock", "users.view_profiles"))
    dev = UserDevice.objects.select_related("user").filter(id=device_id).first()
    if not dev:
        raise NotFoundException(details={"message": "ডিভাইসটি পাওয়া যায়নি।"})

    now = datetime.now(timezone.utc)
    user_stats = _compute_user_device_stats()
    sessions = list(
        UserSession.objects.filter(device=dev).order_by("-created_at")[:20]
    )
    active_sess_cnt = sum(1 for s in sessions if not s.is_revoked and s.expires_at > now)
    sibling_devices = list(
        UserDevice.objects.filter(user=dev.user).exclude(id=dev.id).order_by("-is_active", "slot_number")
    )
    resets = list(
        SupportDeviceResetAudit.objects.select_related("agent")
        .filter(user=dev.user)
        .order_by("-created_at")[:10]
    )

    return build_success_envelope({
        "device": _serialize_device(dev, user_stats, {str(dev.id): active_sess_cnt}),
        "sessions": [
            {
                "id": str(s.id),
                "ip_address": s.ip_address,
                "is_revoked": s.is_revoked,
                "is_expired": s.expires_at <= now,
                "expires_at": s.expires_at.isoformat(),
                "created_at": s.created_at.isoformat(),
            }
            for s in sessions
        ],
        "sibling_devices": [
            {
                "id": str(sd.id),
                "device_name": sd.device_name,
                "device_type": sd.device_type,
                "slot_number": sd.slot_number,
                "is_active": sd.is_active,
                "ip_address": sd.ip_address,
                "last_active_at": sd.last_active_at.isoformat() if sd.last_active_at else None,
            }
            for sd in sibling_devices
        ],
        "reset_audits": [
            {
                "id": str(r.id),
                "reason": r.reason,
                "agent_email": r.agent.email if r.agent else "Admin",
                "ip_address": r.ip_address,
                "created_at": r.created_at.isoformat(),
            }
            for r in resets
        ],
    }, request=request)


@router.patch("/admin/devices/{device_id}", summary="Edit device metadata, slot number, or active state")
def admin_update_device_endpoint(request, device_id: str, payload: AdminUpdateDeviceSchema):
    agent = check_capability(request, ("security.reset_device_lock", "users.manage_all"))
    dev = UserDevice.objects.select_related("user").filter(id=device_id).first()
    if not dev:
        raise NotFoundException(details={"message": "ডিভাইসটি পাওয়া যায়নি।"})
    if dev.user.is_superuser and not agent.is_superuser and dev.user_id != agent.id:
        raise ForbiddenException(details={"message": "সুপারইউজার ডিভাইস পরিবর্তনের অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})

    with transaction.atomic():
        if payload.device_name is not None and payload.device_name.strip():
            dev.device_name = payload.device_name.strip()[:128]
        if payload.device_type is not None and payload.device_type.upper() in {"WEB", "ANDROID", "IOS"}:
            dev.device_type = payload.device_type.upper()
        if payload.ip_address is not None and payload.ip_address.strip():
            dev.ip_address = _normalize_ip_address(payload.ip_address, fallback=dev.ip_address)
        if payload.user_agent is not None:
            dev.user_agent = payload.user_agent.strip()
        if payload.slot_number is not None and 1 <= payload.slot_number <= 99:
            dev.slot_number = payload.slot_number

        revoked_ids = []
        unlock_ids = []
        bump_ver = False
        is_exempt = DeviceService.is_user_exempt(dev.user)

        if payload.is_active is not None and payload.is_active != dev.is_active:
            if payload.is_active:
                max_devs = _get_max_devices_per_user()
                other_active = list(
                    UserDevice.objects.filter(user=dev.user, is_active=True)
                    .exclude(id=dev.id)
                    .order_by("last_active_at")
                )
                if (not is_exempt) and len(other_active) >= max_devs and not payload.force:
                    raise PorasunaException(
                        code="DEVICE_LIMIT_EXCEEDED",
                        message=f"এই ইউজারের ইতিমধ্যেই {len(other_active)}/{max_devs} টি সক্রিয় ডিভাইস রয়েছে! আনলক করতে আগে অন্য একটি ডিভাইস লক বা রিসেট করুন।",
                        status=409,
                    )
                if not is_exempt:
                    while len(other_active) >= max_devs:
                        oldest = other_active.pop(0)
                        oldest.is_active = False
                        oldest.save(update_fields=["is_active"])
                        revoked_ids.append(oldest.id)
                        bump_ver = True

                used_slots = {d.slot_number for d in other_active}
                if dev.slot_number in used_slots:
                    dev.slot_number = DeviceService.next_available_slot(other_active)
                dev.is_active = True
                unlock_ids.append(dev.id)
            else:
                dev.is_active = False
                revoked_ids.append(dev.id)
                bump_ver = True

        dev.save()
        _sync_device_security_state(
            [dev.user_id],
            revoke_device_ids=revoked_ids or None,
            unlock_device_ids=unlock_ids or None,
            bump_user_ver=bump_ver,
        )

    return build_success_envelope({
        "device": _serialize_device(dev, _compute_user_device_stats(), {}),
        "message": "ডিভাইসের তথ্য সফলভাবে আপডেট করা হয়েছে।",
    }, request=request)


@router.post("/admin/devices/resolve-conflicts", summary="Auto-normalize duplicate slots and trim users exceeding Smart 2-Device Limit")
def admin_resolve_device_conflicts_endpoint(request, payload: Optional[AdminDeviceConflictResolveSchema] = None):
    agent = check_capability(request, ("security.reset_device_lock", "users.manage_all"))
    user_stats = _compute_user_device_stats()
    max_limit = max(1, min(payload.max_devices if payload else _get_max_devices_per_user(), 5))
    target_uid = payload.user_id if payload else None
    reason_text = (payload.reason if payload and payload.reason else "Admin Auto-Resolved Device Limit & Slot Conflict")
    client_ip = get_client_ip(request)
    client_ua = request.META.get("HTTP_USER_AGENT", "Support Admin Portal")

    target_uids = [target_uid] if target_uid else [uid for uid, st in user_stats.items() if st["has_conflict"]]
    if not target_uids:
        return build_success_envelope({
            "resolved_users": 0,
            "deactivated_devices": 0,
            "reassigned_slots": 0,
            "message": "বর্তমানে কোনো ডিভাইস স্লট কনফ্লিক্ট পাওয়া যায়নি।",
        }, request=request)

    deactivated_count = 0
    reassigned_count = 0
    resolved_users = 0

    with transaction.atomic():
        for uid in target_uids:
            u = User.objects.filter(id=uid).first()
            if not u or DeviceService.is_user_exempt(u):
                continue
            active_devs = list(
                UserDevice.objects.filter(user=u, is_active=True).order_by("-last_active_at", "-registered_at")
            )
            if not active_devs:
                continue

            keep_devs = active_devs[:max_limit]
            excess_devs = active_devs[max_limit:]
            revoked_ids = []

            for ed in excess_devs:
                ed.is_active = False
                ed.save(update_fields=["is_active"])
                revoked_ids.append(ed.id)
                deactivated_count += 1

            for idx, kd in enumerate(keep_devs, start=1):
                if kd.slot_number != idx:
                    kd.slot_number = idx
                    kd.save(update_fields=["slot_number"])
                    reassigned_count += 1

            if excess_devs:
                SupportDeviceResetAudit.objects.create(
                    user=u,
                    agent=agent,
                    otp_verified_at=None,
                    reason=f"{reason_text} ({len(excess_devs)} excess devices deactivated)",
                    ip_address=_normalize_ip_address(client_ip),
                    user_agent=client_ua,
                )

            _sync_device_security_state(
                [u.id],
                revoke_device_ids=revoked_ids or None,
                bump_user_ver=bool(revoked_ids),
            )
            resolved_users += 1

    return build_success_envelope({
        "resolved_users": resolved_users,
        "deactivated_devices": deactivated_count,
        "reassigned_slots": reassigned_count,
        "message": f"{resolved_users} জন ইউজারের স্লট কনফ্লিক্ট সমাধান সম্পন্ন হয়েছে ({deactivated_count} টি অতিরিক্ত ডিভাইস লক, {reassigned_count} টি স্লট রিশাফল)।",
    }, request=request)


@router.post("/admin/devices/bulk-action", summary="Bulk actions for registered devices with session & audit sync")
def admin_bulk_device_action_endpoint(request, payload: AdminBulkDeviceActionSchema):
    agent = check_capability(request, ("security.reset_device_lock", "users.manage_all"))
    devices = list(UserDevice.objects.select_related("user").filter(id__in=payload.device_ids))
    if not devices:
        raise NotFoundException(details={"message": "কোনো ডিভাইস নির্বাচিত হয়নি।"})
    if not agent.is_superuser and any(d.user.is_superuser and d.user_id != agent.id for d in devices):
        raise ForbiddenException(details={"message": "সুপারইউজার ডিভাইস পরিবর্তনের অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})

    user_ids = [d.user_id for d in devices]
    affected = 0
    skipped = 0

    with transaction.atomic():
        if payload.action == "lock":
            dev_ids = [d.id for d in devices]
            affected = UserDevice.objects.filter(id__in=dev_ids).update(is_active=False)
            _sync_device_security_state(user_ids, revoke_device_ids=dev_ids, bump_user_ver=True)
            msg = f"{affected} টি ডিভাইস লক ও সংশ্লিষ্ট সেশন রিভোক করা হয়েছে।"
        elif payload.action == "unlock":
            unlock_ids = []
            for d in devices:
                if d.is_active:
                    affected += 1
                    continue
                is_exempt = DeviceService.is_user_exempt(d.user)
                max_devs = _get_max_devices_per_user()
                other_active = list(UserDevice.objects.filter(user=d.user, is_active=True).exclude(id=d.id))
                if (not is_exempt) and len(other_active) >= max_devs:
                    skipped += 1
                    continue
                used_slots = {x.slot_number for x in other_active}
                if d.slot_number in used_slots:
                    d.slot_number = DeviceService.next_available_slot(other_active)
                d.is_active = True
                d.save(update_fields=["is_active", "slot_number"])
                unlock_ids.append(d.id)
                affected += 1
            _sync_device_security_state(user_ids, unlock_device_ids=unlock_ids or None)
            msg = f"{affected} টি ডিভাইস আনলক করা হয়েছে।" + (f" ({skipped} টি ২-ডিভাইস লিমিটের কারণে স্কিপ হয়েছে)" if skipped else "")
        elif payload.action == "revoke_sessions":
            dev_ids = [d.id for d in devices]
            revoked_cnt = _sync_device_security_state(user_ids, revoke_device_ids=dev_ids, bump_user_ver=True)
            affected = len(dev_ids)
            msg = f"{affected} টি ডিভাইসের {revoked_cnt} টি সক্রিয় সেশন ফোর্স রিভোক করা হয়েছে।"
        elif payload.action == "reset_with_audit":
            distinct_users = {d.user_id: d.user for d in devices}.values()
            reason_text = payload.reason or "Bulk Support Device Reset"
            client_ip = get_client_ip(request)
            client_ua = request.META.get("HTTP_USER_AGENT", "Support Admin Portal")
            for u in distinct_users:
                DeviceService.admin_reset_devices(
                    user=u,
                    agent=agent,
                    reason=reason_text,
                    ip=client_ip,
                    user_agent=client_ua,
                )
                affected += 1
            msg = f"{affected} জন ইউজারের সকল ডিভাইস রিসেট ও অডিট লগ সম্পন্ন হয়েছে।"
        elif payload.action == "delete":
            dev_ids = [d.id for d in devices]
            _sync_device_security_state(user_ids, revoke_device_ids=dev_ids, bump_user_ver=True)
            affected, _ = UserDevice.objects.filter(id__in=dev_ids).delete()
            msg = f"নির্বাচিত ডিভাইসসমূহ নিরাপদে বিচ্ছিন্ন (ডিলিট) করা হয়েছে।"
        else:
            raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন নির্বাচন করা হয়েছে।", status=400)

    return build_success_envelope({
        "action": payload.action,
        "affected_count": affected,
        "skipped_count": skipped,
        "message": msg,
    }, request=request)


@router.post("/admin/devices/{device_id}/toggle-active", summary="Toggle device active / lock state with session & slot guard")
def admin_toggle_device_active_endpoint(request, device_id: str):
    agent = check_capability(request, ("security.reset_device_lock", "users.manage_all"))
    dev = UserDevice.objects.select_related("user").filter(id=device_id).first()
    if not dev:
        raise NotFoundException(details={"message": "ডিভাইসটি পাওয়া যায়নি।"})
    if dev.user.is_superuser and not agent.is_superuser and dev.user_id != agent.id:
        raise ForbiddenException(details={"message": "সুপারইউজার ডিভাইস পরিবর্তনের অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})

    with transaction.atomic():
        if dev.is_active:
            dev.is_active = False
            dev.save(update_fields=["is_active"])
            revoked_cnt = _sync_device_security_state(
                [dev.user_id], revoke_device_ids=[dev.id], bump_user_ver=True
            )
            status_str = f"লক / নিষ্ক্রিয় (ও {revoked_cnt} টি সেশন রিভোক)"
        else:
            is_exempt = DeviceService.is_user_exempt(dev.user)
            max_devs = _get_max_devices_per_user()
            other_active = list(UserDevice.objects.filter(user=dev.user, is_active=True).exclude(id=dev.id))
            if (not is_exempt) and len(other_active) >= max_devs:
                raise PorasunaException(
                    code="DEVICE_LIMIT_EXCEEDED",
                    message=f"এই ইউজারের ইতিমধ্যেই {len(other_active)}/{max_devs} টি সক্রিয় ডিভাইস রয়েছে! আনলক করতে আগে অন্য একটি ডিভাইস লক বা রিসেট করুন।",
                    status=409,
                )
            used_slots = {d.slot_number for d in other_active}
            if dev.slot_number in used_slots:
                dev.slot_number = DeviceService.next_available_slot(other_active)
            dev.is_active = True
            dev.save(update_fields=["is_active", "slot_number"])
            _sync_device_security_state([dev.user_id], unlock_device_ids=[dev.id])
            status_str = f"আনলক / সক্রিয় (স্লট {dev.slot_number})"

    return build_success_envelope({
        "id": str(dev.id),
        "is_active": dev.is_active,
        "slot_number": dev.slot_number,
        "message": f"ডিভাইসটি সফলভাবে {status_str} করা হয়েছে।",
    }, request=request)


@router.delete("/admin/devices/{device_id}", summary="Delete / disconnect a registered device")
def admin_delete_device_endpoint(request, device_id: str):
    agent = check_capability(request, ("security.reset_device_lock", "users.manage_all"))
    dev = UserDevice.objects.select_related("user").filter(id=device_id).first()
    if not dev:
        raise NotFoundException(details={"message": "ডিভাইস পাওয়া যায়নি।"})
    if dev.user.is_superuser and not agent.is_superuser and dev.user_id != agent.id:
        raise ForbiddenException(details={"message": "সুপারইউজার ডিভাইস বিচ্ছিন্ন করার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})
    uid = dev.user_id
    with transaction.atomic():
        _sync_device_security_state([uid], revoke_device_ids=[dev.id], bump_user_ver=True)
        dev.delete()
    return build_success_envelope({"message": "ডিভাইসটি সফলভাবে বিচ্ছিন্ন (ডিলিট) ও ক্যাশ ক্লিয়ার করা হয়েছে।"}, request=request)


