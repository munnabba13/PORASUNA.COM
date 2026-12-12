# -*- coding: utf-8 -*-
"""Admin RBAC Roles & User Role Assignment Endpoints"""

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


def _log_role_audit(
    request,
    actor_user: Optional[User],
    action: str,
    resource_id: str,
    payload: Optional[Dict[str, Any]] = None,
) -> None:
    try:
        from apps.core_platform.models import AuditLog
        AuditLog.objects.create(
            actor_user=actor_user,
            action=action,
            resource_type="Role",
            resource_id=str(resource_id),
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") or "Admin Dashboard")[:500],
            payload=payload or {},
        )
    except Exception:
        pass


def _serialize_role(
    r: Role,
    *,
    caps_map: Dict[str, List[str]],
    user_counts: Dict[str, int],
    sample_users: Dict[str, List[Dict[str, Any]]],
) -> Dict[str, Any]:
    rid = r.id.upper().strip()
    caps = _resolve_role_capabilities(rid, caps_map)
    return {
        "id": r.id,
        "name": r.name,
        "description": r.description or "",
        "is_system_role": r.is_system_role,
        "is_protected_core": rid in _CORE_PROTECTED_ROLES,
        "users_count": user_counts.get(r.id, 0),
        "capabilities": caps,
        "capabilities_count": len(caps),
        "sample_users": sample_users.get(r.id, []),
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


@router.get("/admin/roles", summary="List all system roles with filters, sorting, capability matrix & statistics")
def admin_list_roles_endpoint(
    request,
    search: Optional[str] = None,
    is_system_role: Optional[bool] = None,
    created_at_filter: Optional[str] = None,
    ordering: Optional[str] = "id",
):
    check_capability(request, ("roles.assign_and_manage", "users.view_profiles"))
    now = datetime.now(timezone.utc)
    caps_map = _get_role_capabilities_map()

    all_roles = list(Role.objects.all())
    user_counts: Dict[str, int] = {
        row["role_id"]: row["cnt"]
        for row in UserRole.objects.values("role_id").annotate(cnt=models.Count("id"))
    }
    sample_users: Dict[str, List[Dict[str, Any]]] = {}
    for ur in UserRole.objects.select_related("user").order_by("-assigned_at"):
        lst = sample_users.setdefault(ur.role_id, [])
        if len(lst) < 4:
            u = ur.user
            lst.append({
                "id": str(u.id),
                "name": u.get_full_name() or (u.email or u.phone or "User"),
                "email": u.email or u.phone or "-",
                "is_staff": u.is_staff,
            })

    qs = Role.objects.all()
    if search and search.strip():
        s = search.strip()
        qs = qs.filter(
            models.Q(id__icontains=s) |
            models.Q(name__icontains=s) |
            models.Q(description__icontains=s)
        )
    if is_system_role is not None:
        qs = qs.filter(is_system_role=is_system_role)

    if created_at_filter == "today":
        qs = qs.filter(created_at__date=now.date())
    elif created_at_filter == "7days":
        qs = qs.filter(created_at__gte=now - timedelta(days=7))
    elif created_at_filter == "this_month":
        qs = qs.filter(created_at__year=now.year, created_at__month=now.month)
    elif created_at_filter == "this_year":
        qs = qs.filter(created_at__year=now.year)

    serialized = [
        _serialize_role(r, caps_map=caps_map, user_counts=user_counts, sample_users=sample_users)
        for r in qs
    ]

    if ordering == "-users_count":
        serialized.sort(key=lambda x: (-x["users_count"], x["id"]))
    elif ordering == "users_count":
        serialized.sort(key=lambda x: (x["users_count"], x["id"]))
    elif ordering == "-created_at":
        serialized.sort(key=lambda x: (x["created_at"] or "", x["id"]), reverse=True)
    elif ordering == "name":
        serialized.sort(key=lambda x: x["name"].lower())
    else:
        serialized.sort(key=lambda x: x["id"])

    sys_cnt = sum(1 for r in all_roles if r.is_system_role)
    custom_cnt = len(all_roles) - sys_cnt
    unassigned_cnt = sum(1 for r in all_roles if user_counts.get(r.id, 0) == 0)
    missing_desc_cnt = sum(1 for r in all_roles if not (r.description or "").strip())
    unique_assigned_users = UserRole.objects.values("user_id").distinct().count()
    total_assignments = UserRole.objects.count()

    return build_success_envelope({
        "roles": serialized,
        "counts": {
            "total": len(all_roles),
            "filtered": len(serialized),
            "system_roles": sys_cnt,
            "custom_roles": custom_cnt,
            "unassigned_roles": unassigned_cnt,
            "missing_descriptions": missing_desc_cnt,
            "total_assignments": total_assignments,
            "unique_assigned_users": unique_assigned_users,
        },
        "capability_catalog": _CAPABILITY_CATALOG,
    }, request=request)


@router.post("/admin/roles", summary="Create new system role with validated code and capabilities")
def admin_create_role_endpoint(request, payload: AdminCreateRoleSchema):
    import re
    admin_user = check_capability(request, "roles.assign_and_manage")
    role_id = re.sub(r"[^A-Z0-9_]", "_", (payload.id or "").upper().strip()).strip("_")
    name = (payload.name or "").strip()

    _ensure_system_role_edit_authorized(admin_user, role_id)
    if not admin_user.is_superuser and payload.capabilities:
        if "settings.system_configuration" in payload.capabilities or "roles.assign_and_manage" in payload.capabilities:
            raise ForbiddenException(details={"message": "সিস্টেম কনফিগারেশন বা রোল-নিয়ন্ত্রণ সক্ষমতা শুধুমাত্র সুপারইউজার বরাদ্দ করতে পারবেন।"})

    if not role_id or len(role_id) < 2 or len(role_id) > 30:
        raise PorasunaException(
            code="INVALID_ROLE_ID",
            message="রোল কোড কমপক্ষে ২ থেকে ৩০ অক্ষরের ইংরেজি বর্ণ/সংখ্যা/আন্ডারস্কোর হতে হবে।",
            status=400,
        )
    if not name:
        raise PorasunaException(code="INVALID_NAME", message="রোলের নাম খালি হতে পারে না।", status=400)
    if Role.objects.filter(id=role_id).exists():
        raise PorasunaException(code="ROLE_EXISTS", message="এই রোলের আইডি ইতিমধ্যে রয়েছে।", status=400)

    role = Role.objects.create(
        id=role_id,
        name=name[:100],
        description=(payload.description or "").strip(),
        is_system_role=bool(payload.is_system_role),
    )

    saved_caps = []
    if payload.capabilities is not None:
        saved_caps = _save_role_capabilities(role.id, payload.capabilities)

    _log_role_audit(
        request,
        admin_user,
        "ROLE_CREATED",
        role.id,
        {"name": role.name, "is_system_role": role.is_system_role, "capabilities_count": len(saved_caps)},
    )

    return build_success_envelope({
        "id": role.id,
        "name": role.name,
        "capabilities": saved_caps,
        "message": "নতুন রোল সফলভাবে তৈরি করা হয়েছে।",
    }, request=request)


@router.get("/admin/roles/{role_id}/member-candidates", summary="Search users to assign or revoke a specific role")
def admin_role_member_candidates_endpoint(request, role_id: str, search: Optional[str] = None):
    check_capability(request, ("roles.assign_and_manage", "users.view_profiles"))
    role = Role.objects.filter(id=role_id.upper().strip()).first() or Role.objects.filter(id=role_id).first()
    if not role:
        raise NotFoundException(details={"message": "রোলটি পাওয়া যায়নি।"})

    member_ids = set(UserRole.objects.filter(role=role).values_list("user_id", flat=True))
    qs = User.objects.all()
    if search and search.strip():
        s = search.strip()
        qs = qs.filter(
            models.Q(email__icontains=s) |
            models.Q(phone__icontains=s) |
            models.Q(first_name__icontains=s) |
            models.Q(last_name__icontains=s)
        )
    users = list(qs.order_by("-is_staff", "-created_at")[:25])
    return build_success_envelope({
        "candidates": [
            {
                "id": str(u.id),
                "name": u.get_full_name() or (u.email.split("@")[0] if u.email else u.phone or "User"),
                "email": u.email or "",
                "phone": u.phone or "",
                "is_staff": u.is_staff,
                "is_superuser": u.is_superuser,
                "is_active": u.is_active,
                "has_role": u.id in member_ids,
            }
            for u in users
        ]
    }, request=request)


@router.post("/admin/roles/{role_id}/members", summary="Bulk add or revoke role for selected users")
def admin_role_members_mutation_endpoint(request, role_id: str, payload: AdminRoleMembersSchema):
    admin_user = check_capability(request, ("roles.assign_and_manage", "users.manage_all"))
    role = Role.objects.filter(id=role_id.upper().strip()).first() or Role.objects.filter(id=role_id).first()
    if not role:
        raise NotFoundException(details={"message": "রোলটি পাওয়া যায়নি।"})

    valid_uids = _parse_valid_uuids(payload.user_ids)
    if not valid_uids:
        raise PorasunaException(code="NO_USERS_SELECTED", message="কোনো ব্যবহারকারী নির্বাচিত হয়নি।", status=400)

    users = list(User.objects.filter(id__in=valid_uids))
    act = (payload.action or "").strip().lower()
    if act not in {"add", "remove"}:
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ মেম্বার অ্যাকশন।", status=400)

    _ensure_role_mutation_authorized(admin_user, [role.id], operation="assign" if act == "add" else "revoke")

    affected_user_ids: List[str] = []
    skipped_reasons: List[str] = []
    with transaction.atomic():
        if act == "add":
            for u in users:
                _ensure_role_mutation_authorized(admin_user, [role.id], target_user=u, operation="assign")
                UserRole.objects.get_or_create(user=u, role=role, defaults={"assigned_by": admin_user})
                _sync_user_flags_from_roles(u, added_roles=[role.id])
                affected_user_ids.append(str(u.id))
            msg = f"{len(users)} জন ব্যবহারকারীকে '{role.name}' রোল বরাদ্দ করা হয়েছে।"
        else:
            existing_assignments = list(
                UserRole.objects.select_related("user", "role")
                .filter(role=role, user_id__in=[u.id for u in users])
            )
            removed_cnt = 0
            for ur in existing_assignments:
                _ensure_role_mutation_authorized(admin_user, [role.id], target_user=ur.user, operation="revoke")
                err = _can_revoke_user_role(ur, admin_user)
                if err:
                    skipped_reasons.append(f"{ur.user.email or ur.user.phone}: {err}")
                    continue
                target_u = ur.user
                ur.delete()
                _sync_user_flags_from_roles(target_u, removed_roles=[role.id])
                affected_user_ids.append(str(target_u.id))
                removed_cnt += 1
            if removed_cnt == 0 and skipped_reasons:
                raise PorasunaException(code="ROLE_REVOKE_PROTECTED", message=skipped_reasons[0], status=400)
            msg = f"{removed_cnt} জন ব্যবহারকারীর '{role.name}' রোল প্রত্যাহার করা হয়েছে।"
            if skipped_reasons:
                msg += f" ({len(skipped_reasons)} টি সুরক্ষিত বরাদ্দ স্কিপ করা হয়েছে)"

    _log_role_audit(
        request,
        admin_user,
        f"ROLE_MEMBERS_{act.upper()}",
        role.id,
        {"user_ids": affected_user_ids, "skipped_count": len(skipped_reasons)},
    )

    return build_success_envelope({
        "users_count": UserRole.objects.filter(role=role).count(),
        "skipped_count": len(skipped_reasons),
        "message": msg,
    }, request=request)


@router.post("/admin/roles/{role_id}/clone", summary="Clone an existing role and its capability policy")
def admin_clone_role_endpoint(request, role_id: str, payload: AdminCloneRoleSchema):
    import re
    admin_user = check_capability(request, "roles.assign_and_manage")
    src = Role.objects.filter(id=role_id.upper().strip()).first() or Role.objects.filter(id=role_id).first()
    if not src:
        raise NotFoundException(details={"message": "উৎস রোলটি পাওয়া যায়নি।"})
    if not admin_user.is_superuser:
        if src.id.upper().strip() in _SUPERADMIN_ROLES:
            raise ForbiddenException(details={"message": "সুপারঅ্যাডমিন রোল ক্লোন করার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})

    new_id = re.sub(r"[^A-Z0-9_]", "_", (payload.id or "").upper().strip()).strip("_")
    new_name = (payload.name or "").strip()
    if not new_id or len(new_id) < 2 or len(new_id) > 30:
        raise PorasunaException(code="INVALID_ROLE_ID", message="নতুন রোলের আইডি কোড সঠিক নয়।", status=400)
    if not new_name:
        raise PorasunaException(code="INVALID_NAME", message="নতুন রোলের নাম প্রদান করুন।", status=400)
    if Role.objects.filter(id=new_id).exists():
        raise PorasunaException(code="ROLE_EXISTS", message="এই রোলের আইডি ইতিমধ্যে রয়েছে।", status=400)

    caps_map = _get_role_capabilities_map()
    src_caps = caps_map.get(src.id.upper(), [])
    if not admin_user.is_superuser and any(c in {"settings.system_configuration", "roles.assign_and_manage", "finance.view_and_refund"} for c in src_caps):
        raise ForbiddenException(details={"message": "উচ্চাধিকারী সক্ষমতা সম্পন্ন রোল ক্লোন করার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})
    new_role = Role.objects.create(
        id=new_id,
        name=new_name[:100],
        description=(payload.description if payload.description is not None else src.description) or "",
        is_system_role=False,
    )
    saved_caps = _save_role_capabilities(new_role.id, src_caps)
    _log_role_audit(
        request,
        admin_user,
        "ROLE_CLONED",
        new_role.id,
        {"source_role": src.id, "capabilities_count": len(saved_caps)},
    )
    return build_success_envelope({
        "id": new_role.id,
        "name": new_role.name,
        "capabilities": saved_caps,
        "message": f"'{src.id}'-এর ক্লোন হিসেবে '{new_role.name}' তৈরি হয়েছে।",
    }, request=request)


@router.get("/admin/roles/{role_id}", summary="Inspect detailed role profile, capabilities, assigned members & audit history")
def admin_role_detail_endpoint(request, role_id: str):
    check_capability(request, ("roles.assign_and_manage", "users.view_profiles"))
    role = Role.objects.filter(id=role_id.upper().strip()).first() or Role.objects.filter(id=role_id).first()
    if not role:
        raise NotFoundException(details={"message": "রোলটি পাওয়া যায়নি।"})

    caps_map = _get_role_capabilities_map()
    user_counts = {role.id: UserRole.objects.filter(role=role).count()}
    members = []
    for ur in UserRole.objects.filter(role=role).select_related("user", "assigned_by").order_by("-assigned_at"):
        u = ur.user
        members.append({
            "assignment_id": ur.id,
            "user_id": str(u.id),
            "name": u.get_full_name() or (u.email.split("@")[0] if u.email else u.phone or "User"),
            "email": u.email or "-",
            "phone": u.phone or "-",
            "is_active": u.is_active,
            "is_staff": u.is_staff,
            "is_superuser": u.is_superuser,
            "assigned_by": ur.assigned_by.email if ur.assigned_by else "System",
            "assigned_at": ur.assigned_at.isoformat() if ur.assigned_at else None,
        })

    audit_logs = []
    try:
        from apps.core_platform.models import AuditLog
        for al in AuditLog.objects.filter(resource_type="Role", resource_id=role.id).select_related("actor_user").order_by("-created_at")[:12]:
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

    role_data = _serialize_role(
        role,
        caps_map=caps_map,
        user_counts=user_counts,
        sample_users={role.id: members[:4]},
    )

    return build_success_envelope({
        "role": role_data,
        "members": members,
        "audit_logs": audit_logs,
        "capability_catalog": _CAPABILITY_CATALOG,
    }, request=request)


@router.patch("/admin/roles/{role_id}", summary="Update existing role name, description, capabilities & metadata")
def admin_update_role_endpoint(request, role_id: str, payload: AdminUpdateRoleSchema):
    admin_user = check_capability(request, "roles.assign_and_manage")
    role = Role.objects.filter(id=role_id.upper().strip()).first() or Role.objects.filter(id=role_id).first()
    if not role:
        raise NotFoundException(details={"message": "রোলটি পাওয়া যায়নি।"})
    _ensure_system_role_edit_authorized(admin_user, role.id)
    if not admin_user.is_superuser and payload.capabilities is not None:
        if "settings.system_configuration" in payload.capabilities or "roles.assign_and_manage" in payload.capabilities:
            existing_caps = set(_resolve_role_capabilities(role.id))
            requested_caps = set(payload.capabilities)
            newly_elevated = (requested_caps - existing_caps) & {"settings.system_configuration", "roles.assign_and_manage"}
            if newly_elevated:
                raise ForbiddenException(details={"message": "সিস্টেম কনফিগারেশন বা রোল-নিয়ন্ত্রণ সক্ষমতা শুধুমাত্র সুপারইউজার যুক্ত করতে পারবেন।"})

    if payload.name is not None:
        clean_name = payload.name.strip()
        if not clean_name:
            raise PorasunaException(code="INVALID_NAME", message="রোলের নাম খালি হতে পারে না।", status=400)
        role.name = clean_name[:100]
    if payload.description is not None:
        role.description = payload.description.strip()
    if payload.is_system_role is not None:
        if role.id.upper().strip() in _CORE_PROTECTED_ROLES and not payload.is_system_role:
            raise PorasunaException(
                code="CORE_SYSTEM_ROLE_LOCKED",
                message="প্ল্যাটফর্মের মূল কোর সিস্টেম রোলের সুরক্ষা সরানো যাবে না।",
                status=400,
            )
        role.is_system_role = payload.is_system_role
    role.save()

    saved_caps = None
    if payload.capabilities is not None:
        saved_caps = _save_role_capabilities(role.id, payload.capabilities)

    _log_role_audit(
        request,
        admin_user,
        "ROLE_UPDATED",
        role.id,
        {"name": role.name, "capabilities_updated": payload.capabilities is not None},
    )

    return build_success_envelope({
        "id": role.id,
        "name": role.name,
        "capabilities": saved_caps if saved_caps is not None else _get_role_capabilities_map().get(role.id.upper(), []),
        "message": f"'{role.name}' রোলটি সফলভাবে আপডেট হয়েছে।",
    }, request=request)


@router.delete("/admin/roles/{role_id}", summary="Delete non-system custom role safely")
def admin_delete_role_endpoint(request, role_id: str):
    admin_user = check_capability(request, "roles.assign_and_manage")
    role = Role.objects.filter(id=role_id.upper().strip()).first() or Role.objects.filter(id=role_id).first()
    if not role:
        raise NotFoundException(details={"message": "রোলটি পাওয়া যায়নি।"})
    if role.is_system_role or role.id.upper().strip() in _CORE_PROTECTED_ROLES:
        raise PorasunaException(code="SYSTEM_ROLE_PROTECTED", message="কোর সিস্টেম রোল মুছে ফেলা সম্ভব নয়।", status=400)

    with transaction.atomic():
        unassigned_cnt, _ = UserRole.objects.filter(role=role).delete()
        role_id_val = role.id
        role_name = role.name
        role.delete()

    # Clean saved capability override if any
    raw_caps = GlobalAuthSetting.get_setting("role_capabilities", {})
    if isinstance(raw_caps, dict) and role_id_val.upper() in raw_caps:
        cfg = dict(raw_caps)
        cfg.pop(role_id_val.upper(), None)
        GlobalAuthSetting.set_setting("role_capabilities", cfg, description="Dynamic granular capabilities matrix per System Role")

    _log_role_audit(
        request,
        admin_user,
        "ROLE_DELETED",
        role_id_val,
        {"name": role_name, "unassigned_users": unassigned_cnt},
    )

    return build_success_envelope({
        "message": f"'{role_name}' রোলটি সফলভাবে মুছে ফেলা হয়েছে।",
    }, request=request)


def _log_user_role_audit(
    request,
    actor_user: Optional[User],
    action: str,
    resource_id: str,
    payload: Optional[Dict[str, Any]] = None,
) -> None:
    try:
        from apps.core_platform.models import AuditLog
        AuditLog.objects.create(
            actor_user=actor_user,
            action=action,
            resource_type="UserRole",
            resource_id=str(resource_id),
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") or "Admin Dashboard")[:500],
            payload=payload or {},
        )
    except Exception:
        pass


@router.get("/admin/user-roles/export.csv", summary="Export all filtered user role allocations as CSV")
def admin_export_user_roles_csv(
    request,
    search=None,
    role_id=None,
    assigned_by_filter="ALL",
    user_status="ALL",
    assigned_at_filter="all",
    ordering="-assigned_at",
):
    """Server-side CSV export with same filters as list endpoint but no pagination."""
    check_capability(request, ("roles.assign_and_manage", "users.view_profiles"))
    now = datetime.now(timezone.utc)

    qs = UserRole.objects.select_related("user", "role", "assigned_by").all()

    if search and search.strip():
        s = search.strip()
        qs = qs.filter(
            models.Q(user__email__icontains=s)
            | models.Q(user__phone__icontains=s)
            | models.Q(user__first_name__icontains=s)
            | models.Q(user__last_name__icontains=s)
            | models.Q(role__id__icontains=s)
            | models.Q(role__name__icontains=s)
        )

    if role_id and role_id != "ALL":
        if role_id == "STAFF_PANEL":
            qs = qs.filter(role_id__in=list(_STAFF_PANEL_ROLES))
        elif role_id == "PRIVILEGED":
            qs = qs.exclude(role_id__in=list(_CUSTOMER_ROLES))
        elif role_id == "CUSTOM":
            qs = qs.filter(role__is_system_role=False)
        else:
            qs = qs.filter(role_id__iexact=role_id)

    if assigned_by_filter == "SYSTEM":
        qs = qs.filter(assigned_by__isnull=True)
    elif assigned_by_filter == "ADMIN":
        qs = qs.filter(assigned_by__isnull=False)

    if user_status == "ACTIVE":
        qs = qs.filter(user__is_active=True)
    elif user_status == "INACTIVE":
        qs = qs.filter(user__is_active=False)

    if assigned_at_filter == "today":
        qs = qs.filter(assigned_at__date=now.date())
    elif assigned_at_filter == "7d":
        qs = qs.filter(assigned_at__gte=now - timedelta(days=7))
    elif assigned_at_filter == "30d":
        qs = qs.filter(assigned_at__gte=now - timedelta(days=30))
    elif assigned_at_filter == "90d":
        qs = qs.filter(assigned_at__gte=now - timedelta(days=90))

    valid_orderings = {"assigned_at", "-assigned_at", "user__email", "-user__email", "role__name", "-role__name"}
    qs = qs.order_by(ordering if ordering in valid_orderings else "-assigned_at")

    from apps.core_platform.api import _csv_safe

    buf = io.StringIO()
    buf.write("\ufeff")  # UTF-8 BOM for Excel compatibility
    writer = csv.writer(buf)
    writer.writerow(["ID", "User Name", "Email", "Phone", "Active", "Role Code", "Role Name", "Assigned By", "Assigned At"])
    for ur in qs:
        u = ur.user
        writer.writerow([
            _csv_safe(str(ur.id)),
            _csv_safe((u.get_full_name() or "").strip() or (u.email or str(u.id))),
            _csv_safe(u.email or ""),
            _csv_safe(u.phone or ""),
            "Active" if u.is_active else "Inactive",
            _csv_safe(ur.role.id),
            _csv_safe(ur.role.name or ur.role.id),
            _csv_safe(ur.assigned_by.email if ur.assigned_by else "System"),
            ur.assigned_at.strftime("%Y-%m-%d %H:%M:%S") if ur.assigned_at else "",
        ])

    resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = 'attachment; filename="user_role_allocations.csv"'
    resp["Cache-Control"] = "no-store"
    return resp


@router.get("/admin/user-roles", summary="List user role assignments with filters, pagination, and KPI counts")
def admin_list_user_roles_endpoint(
    request,
    search: Optional[str] = None,
    role_id: Optional[str] = None,
    assigned_by_filter: Optional[str] = "ALL",
    user_status: Optional[str] = "ALL",
    assigned_at_filter: Optional[str] = "all",
    ordering: Optional[str] = "-assigned_at",
    page: int = 1,
    page_size: int = 25,
):
    check_capability(request, ("roles.assign_and_manage", "users.view_profiles"))
    now = datetime.now(timezone.utc)

    base_qs = UserRole.objects.select_related("user", "role", "assigned_by").all()

    # DB-wide KPI counts (independent of active filters)
    total_allocations = base_qs.count()
    unique_users = base_qs.values("user_id").distinct().count()
    super_admin_count = base_qs.filter(role_id__in=["SUPER_ADMIN", "SUPERADMIN"]).values("user_id").distinct().count()
    admin_staff_count = base_qs.filter(role_id__in=list(_STAFF_PANEL_ROLES)).values("user_id").distinct().count()
    customer_count = base_qs.filter(role_id__in=list(_CUSTOMER_ROLES)).values("user_id").distinct().count()
    custom_role_count = base_qs.filter(role__is_system_role=False).count()
    system_assigned_count = base_qs.filter(assigned_by__isnull=True).count()

    qs = base_qs
    if search and search.strip():
        s = search.strip()
        qs = qs.filter(
            models.Q(user__email__icontains=s)
            | models.Q(user__phone__icontains=s)
            | models.Q(user__first_name__icontains=s)
            | models.Q(user__last_name__icontains=s)
            | models.Q(role__id__icontains=s)
            | models.Q(role__name__icontains=s)
            | models.Q(assigned_by__email__icontains=s)
            | models.Q(assigned_by__first_name__icontains=s)
        )

    if role_id and role_id != "ALL":
        if role_id == "STAFF_PANEL":
            qs = qs.filter(role_id__in=list(_STAFF_PANEL_ROLES))
        elif role_id == "PRIVILEGED":
            qs = qs.exclude(role_id__in=list(_CUSTOMER_ROLES))
        elif role_id == "CUSTOM":
            qs = qs.filter(role__is_system_role=False)
        else:
            qs = qs.filter(role__id=role_id)

    if assigned_by_filter == "SYSTEM":
        qs = qs.filter(assigned_by__isnull=True)
    elif assigned_by_filter == "ADMIN":
        qs = qs.filter(assigned_by__isnull=False)

    if user_status == "ACTIVE":
        qs = qs.filter(user__is_active=True)
    elif user_status == "INACTIVE":
        qs = qs.filter(user__is_active=False)
    elif user_status == "STAFF":
        qs = qs.filter(user__is_staff=True)

    if assigned_at_filter == "today":
        qs = qs.filter(assigned_at__date=now.date())
    elif assigned_at_filter == "7days":
        qs = qs.filter(assigned_at__gte=now - timedelta(days=7))
    elif assigned_at_filter == "this_month":
        qs = qs.filter(assigned_at__year=now.year, assigned_at__month=now.month)
    elif assigned_at_filter == "this_year":
        qs = qs.filter(assigned_at__year=now.year)

    ordering_map = {
        "-assigned_at": ("-assigned_at", "-id"),
        "assigned_at": ("assigned_at", "id"),
        "user__email": ("user__email", "user__first_name"),
        "-user__email": ("-user__email", "-user__first_name"),
        "role__name": ("role__name", "-assigned_at"),
    }
    qs = qs.order_by(*ordering_map.get(ordering or "-assigned_at", ("-assigned_at", "-id")))

    safe_page = max(1, int(page or 1))
    safe_page_size = max(5, min(100, int(page_size or 25)))
    filtered_count = qs.count()
    total_pages = max(1, (filtered_count + safe_page_size - 1) // safe_page_size)
    if safe_page > total_pages:
        safe_page = total_pages
    offset = (safe_page - 1) * safe_page_size

    page_items = list(qs[offset : offset + safe_page_size])

    user_ids_on_page = {ur.user_id for ur in page_items}
    role_counts_per_user: Dict[Any, int] = {}
    if user_ids_on_page:
        for row in (
            UserRole.objects.filter(user_id__in=user_ids_on_page)
            .values("user_id")
            .annotate(cnt=models.Count("id"))
        ):
            role_counts_per_user[row["user_id"]] = row["cnt"]

    caps_map = _get_role_capabilities_map()

    data = [
        {
            "id": str(ur.id),
            "user_id": str(ur.user.id),
            "user_email": ur.user.email or "-",
            "user_phone": ur.user.phone or "-",
            "user_name": ur.user.get_full_name() or "User",
            "user_is_active": ur.user.is_active,
            "user_is_staff": ur.user.is_staff,
            "user_is_superuser": ur.user.is_superuser,
            "role_id": ur.role.id,
            "role_name": ur.role.name,
            "role_is_system": ur.role.is_system_role,
            "role_capabilities_count": len(caps_map.get(ur.role.id.upper(), [])),
            "user_total_roles": role_counts_per_user.get(ur.user_id, 1),
            "assigned_by": ur.assigned_by.email if ur.assigned_by else "System",
            "assigned_by_name": ur.assigned_by.get_full_name() if ur.assigned_by else "System",
            "assigned_at": ur.assigned_at.isoformat() if ur.assigned_at else None,
        }
        for ur in page_items
    ]

    return build_success_envelope({
        "user_roles": data,
        "total_count": filtered_count,
        "counts": {
            "total_allocations": total_allocations,
            "filtered": filtered_count,
            "unique_users": unique_users,
            "super_admin_count": super_admin_count,
            "admin_staff_count": admin_staff_count,
            "customer_count": customer_count,
            "custom_role_count": custom_role_count,
            "system_assigned_count": system_assigned_count,
        },
        "pagination": {
            "page": safe_page,
            "page_size": safe_page_size,
            "total": filtered_count,
            "total_pages": total_pages,
        },
    }, request=request)


@router.get("/admin/user-roles/user-candidates", summary="Search users for role allocation")
def admin_user_role_candidates_endpoint(
    request,
    search: Optional[str] = None,
    role_id: Optional[str] = None,
):
    check_capability(request, ("roles.assign_and_manage", "users.view_profiles"))
    qs = User.objects.prefetch_related("user_roles__role").order_by("-created_at")
    if search and search.strip():
        s = search.strip()
        qs = qs.filter(
            models.Q(email__icontains=s)
            | models.Q(phone__icontains=s)
            | models.Q(first_name__icontains=s)
            | models.Q(last_name__icontains=s)
        )

    candidates = []
    for u in qs[:40]:
        u_roles = [{"id": ur.role.id, "name": ur.role.name} for ur in u.user_roles.all()]
        candidates.append({
            "id": str(u.id),
            "name": u.get_full_name() or "User",
            "email": u.email or "-",
            "phone": u.phone or "-",
            "is_active": u.is_active,
            "is_staff": u.is_staff,
            "is_superuser": u.is_superuser,
            "roles": u_roles,
            "already_has_role": bool(role_id and any(r["id"] == role_id for r in u_roles)),
        })

    return build_success_envelope({"candidates": candidates}, request=request)


@router.post("/admin/user-roles", summary="Assign role(s) to one or multiple users")
def admin_assign_user_role_endpoint(request, payload: AdminAssignUserRoleSchema):
    admin_user = check_capability(request, ("roles.assign_and_manage", "users.manage_all"))

    target_user_ids: List[str] = []
    if payload.user_ids:
        target_user_ids.extend([str(uid).strip() for uid in payload.user_ids if str(uid).strip()])
    if payload.user_id and str(payload.user_id).strip():
        target_user_ids.append(str(payload.user_id).strip())
    target_user_ids = list(dict.fromkeys(target_user_ids))

    target_role_ids: List[str] = []
    if payload.role_ids:
        target_role_ids.extend([str(rid).strip() for rid in payload.role_ids if str(rid).strip()])
    if payload.role_id and str(payload.role_id).strip():
        target_role_ids.append(str(payload.role_id).strip())
    target_role_ids = list(dict.fromkeys(target_role_ids))

    if not target_user_ids:
        raise PorasunaException(code="MISSING_USER", message="কমপক্ষে একজন ব্যবহারকারী নির্বাচন করুন।", status=400)
    if not target_role_ids:
        raise PorasunaException(code="MISSING_ROLE", message="কমপক্ষে একটি ভূমিকা (Role) নির্বাচন করুন।", status=400)

    valid_uuids = _parse_valid_uuids(target_user_ids)
    users = list(User.objects.filter(id__in=valid_uuids))
    if not users:
        raise NotFoundException(details={"message": "ব্যবহারকারী পাওয়া যায়নি।"})

    roles = list(Role.objects.filter(id__in=target_role_ids))
    if not roles:
        raise NotFoundException(details={"message": "রোল পাওয়া যায়নি।"})

    created_count = 0
    already_existed_count = 0
    first_ur_id = None

    # Security: prevent non-superuser from assigning SUPER_ADMIN
    _ensure_role_mutation_authorized(admin_user, [r.id for r in roles], operation="assign")
    for u in users:
        _ensure_role_mutation_authorized(admin_user, [r.id for r in roles], target_user=u, operation="assign")

    with transaction.atomic():
        for u in users:
            for r in roles:
                ur, created = UserRole.objects.get_or_create(
                    user=u,
                    role=r,
                    defaults={"assigned_by": admin_user},
                )
                if first_ur_id is None:
                    first_ur_id = str(ur.id)
                if created:
                    created_count += 1
                    _sync_user_flags_from_roles(u, added_roles=[r.id])
                else:
                    already_existed_count += 1

    if created_count > 0:
        _log_user_role_audit(
            request,
            admin_user,
            "USER_ROLE_ASSIGNED" if (len(users) == 1 and len(roles) == 1) else "USER_ROLE_BULK_ASSIGNED",
            first_ur_id or "",
            {
                "users": [u.email or str(u.id) for u in users[:10]],
                "roles": [r.id for r in roles],
                "created_count": created_count,
                "already_existed_count": already_existed_count,
            },
        )

    if len(users) == 1 and len(roles) == 1:
        u0, r0 = users[0], roles[0]
        if created_count == 0:
            msg = f"'{u0.email or u0.phone}' ইতিমধ্যেই '{r0.name}' রোলে যুক্ত আছেন।"
        else:
            msg = f"'{u0.email or u0.phone}' কে '{r0.name}' রোল সফলভাবে বরাদ্দ করা হয়েছে।"
    else:
        msg = f"{created_count} টি নতুন রোল বরাদ্দ সম্পন্ন হয়েছে"
        if already_existed_count > 0:
            msg += f" ({already_existed_count} টি ইতিমধ্যে বরাদ্দ ছিল)"
        msg += "।"

    return build_success_envelope({
        "id": first_ur_id,
        "created_count": created_count,
        "already_existed_count": already_existed_count,
        "message": msg,
    }, request=request)


@router.post("/admin/user-roles/bulk-action", summary="Bulk revoke or assign user role allocations")
def admin_bulk_user_role_action_endpoint(request, payload: AdminBulkUserRoleActionSchema):
    admin_user = check_capability(request, ("roles.assign_and_manage", "users.manage_all"))
    action = (payload.action or "").strip().lower()

    if action == "revoke":
        raw_ids = payload.ids or []
        int_ids = []
        for raw in raw_ids:
            try:
                int_ids.append(int(str(raw).strip()))
            except (TypeError, ValueError):
                continue
        if not int_ids:
            raise PorasunaException(code="INVALID_IDS", message="প্রত্যাহারের জন্য বৈধ রোল বরাদ্দ নির্বাচন করুন।", status=400)

        targets = list(UserRole.objects.select_related("user", "role").filter(id__in=int_ids))
        revoked_count = 0
        skipped_reasons: List[str] = []

        with transaction.atomic():
            for ur in targets:
                err = _can_revoke_user_role(ur, admin_user)
                if err:
                    skipped_reasons.append(f"{ur.user.email or ur.user.phone} ({ur.role.name}): {err}")
                    continue
                ur.delete()
                revoked_count += 1

        if revoked_count > 0:
            _log_user_role_audit(
                request,
                admin_user,
                "USER_ROLE_BULK_REVOKED",
                ",".join(str(x) for x in int_ids[:10]),
                {"revoked_count": revoked_count, "skipped_count": len(skipped_reasons)},
            )

        msg = f"{revoked_count} টি রোল বরাদ্দ সফলভাবে প্রত্যাহার করা হয়েছে।"
        if skipped_reasons:
            msg += f" ({len(skipped_reasons)} টি সুরক্ষিত রোল স্কিপ করা হয়েছে)"
        return build_success_envelope({
            "revoked_count": revoked_count,
            "skipped_count": len(skipped_reasons),
            "skipped_reasons": skipped_reasons,
            "message": msg,
        }, request=request)

    if action == "assign":
        return admin_assign_user_role_endpoint(
            request,
            AdminAssignUserRoleSchema(user_ids=payload.user_ids, role_ids=payload.role_ids),
        )

    raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন।", status=400)


@router.get("/admin/user-roles/{id}", summary="Get full details of a user role allocation")
def admin_get_user_role_detail_endpoint(request, id: str):
    check_capability(request, ("roles.assign_and_manage", "users.view_profiles"))
    try:
        ur_id = int(id)
    except (TypeError, ValueError):
        raise NotFoundException(details={"message": "রোল বরাদ্দ পাওয়া যায়নি।"})

    ur = UserRole.objects.select_related("user", "role", "assigned_by").filter(id=ur_id).first()
    if not ur:
        raise NotFoundException(details={"message": "রোল বরাদ্দ পাওয়া যায়নি।"})

    caps_map = _get_role_capabilities_map()
    cap_labels = {c["id"]: c for c in _CAPABILITY_CATALOG}
    role_cap_ids = caps_map.get(ur.role.id.upper(), [])
    role_capabilities = [
        cap_labels.get(cid, {"id": cid, "label": cid, "module": "অন্যান্য"})
        for cid in role_cap_ids
    ]

    user_all_roles = [
        {
            "id": str(item.id),
            "role_id": item.role.id,
            "role_name": item.role.name,
            "role_is_system": item.role.is_system_role,
            "assigned_by": item.assigned_by.email if item.assigned_by else "System",
            "assigned_at": item.assigned_at.isoformat() if item.assigned_at else None,
        }
        for item in UserRole.objects.filter(user=ur.user).select_related("role", "assigned_by").order_by("-assigned_at")
    ]

    audit_logs = []
    try:
        from apps.core_platform.models import AuditLog
        u_email = ur.user.email or str(ur.user.id)
        from django.db.models import Q as _AuditQ
        for al in AuditLog.objects.filter(
            resource_type="UserRole",
        ).filter(
            _AuditQ(resource_id=str(ur.id)) | _AuditQ(payload__icontains=u_email)
        ).select_related("actor_user").order_by("-created_at")[:20]:
            payload_str = str(al.payload or {})
            if True:
                audit_logs.append({
                    "id": str(al.id),
                    "action": al.action,
                    "actor_email": al.actor_user.email if al.actor_user else "System",
                    "ip_address": al.ip_address,
                    "payload": al.payload,
                    "created_at": al.created_at.isoformat() if al.created_at else None,
                })
                if len(audit_logs) >= 12:
                    break
    except Exception:
        pass

    return build_success_envelope({
        "allocation": {
            "id": str(ur.id),
            "role_id": ur.role.id,
            "role_name": ur.role.name,
            "role_description": ur.role.description or "",
            "role_is_system": ur.role.is_system_role,
            "assigned_by": ur.assigned_by.email if ur.assigned_by else "System",
            "assigned_by_name": ur.assigned_by.get_full_name() if ur.assigned_by else "System",
            "assigned_at": ur.assigned_at.isoformat() if ur.assigned_at else None,
        },
        "user": {
            "id": str(ur.user.id),
            "name": ur.user.get_full_name() or "User",
            "email": ur.user.email or "-",
            "phone": ur.user.phone or "-",
            "is_active": ur.user.is_active,
            "is_staff": ur.user.is_staff,
            "is_superuser": ur.user.is_superuser,
            "email_verified": ur.user.email_verified,
            "phone_verified": ur.user.phone_verified,
            "last_login": ur.user.last_login.isoformat() if ur.user.last_login else None,
            "created_at": ur.user.created_at.isoformat() if ur.user.created_at else None,
        },
        "user_all_roles": user_all_roles,
        "role_capabilities": role_capabilities,
        "audit_logs": audit_logs,
    }, request=request)


@router.patch("/admin/user-roles/{id}", summary="Change the role on an existing UserRole allocation")
def admin_update_user_role_endpoint(request, id: str, payload: AdminUpdateUserRoleSchema):
    admin_user = check_capability(request, ("roles.assign_and_manage", "users.manage_all"))
    try:
        ur_id = int(id)
    except (TypeError, ValueError):
        raise NotFoundException(details={"message": "রোল বরাদ্দ পাওয়া যায়নি।"})

    ur = UserRole.objects.select_related("user", "role").filter(id=ur_id).first()
    if not ur:
        raise NotFoundException(details={"message": "রোল বরাদ্দ পাওয়া যায়নি।"})

    new_role = Role.objects.filter(id=payload.role_id).first()
    if not new_role:
        raise NotFoundException(details={"message": "নতুন রোল পাওয়া যায়নি।"})

    if ur.role_id == new_role.id:
        return build_success_envelope({
            "id": str(ur.id),
            "message": "রোল অপরিবর্তিত রয়েছে।",
        }, request=request)

    err = _can_revoke_user_role(ur, admin_user)
    if err and new_role.id.upper() not in _PRIVILEGED_ADMIN_ROLES:
        raise PorasunaException(code="ROLE_LOCKED", message=err, status=400)

    if UserRole.objects.filter(user=ur.user, role=new_role).exclude(id=ur.id).exists():
        raise PorasunaException(
            code="DUPLICATE_USER_ROLE",
            message=f"'{ur.user.email or ur.user.phone}' এর ইতিমধ্যেই '{new_role.name}' ভূমিকা রয়েছে।",
            status=400,
        )

    _ensure_role_mutation_authorized(admin_user, [new_role.id], target_user=ur.user, operation="reassign")

    old_role_id = ur.role.id
    old_role_name = ur.role.name
    with transaction.atomic():
        ur.role = new_role
        ur.assigned_by = admin_user
        ur.save(update_fields=["role", "assigned_by"])
        _sync_user_flags_from_roles(ur.user, added_roles=[new_role.id], removed_roles=[old_role_id])

    _log_user_role_audit(
        request,
        admin_user,
        "USER_ROLE_REASSIGNED",
        str(ur.id),
        {
            "user": ur.user.email or str(ur.user.id),
            "old_role": old_role_id,
            "new_role": new_role.id,
        },
    )

    return build_success_envelope({
        "id": str(ur.id),
        "message": f"ভূমিকা '{old_role_name}' থেকে '{new_role.name}' এ পরিবর্তন করা হয়েছে।",
    }, request=request)


@router.delete("/admin/user-roles/{id}", summary="Remove a user role assignment")
def admin_delete_user_role_endpoint(request, id: str):
    admin_user = check_capability(request, ("roles.assign_and_manage", "users.manage_all"))
    try:
        ur_id = int(id)
    except (TypeError, ValueError):
        raise NotFoundException(details={"message": "রোল বরাদ্দ পাওয়া যায়নি।"})

    ur = UserRole.objects.select_related("user", "role").filter(id=ur_id).first()
    if not ur:
        raise NotFoundException(details={"message": "রোল বরাদ্দ পাওয়া যায়নি।"})

    err = _can_revoke_user_role(ur, admin_user)
    if err:
        raise PorasunaException(code="ROLE_REVOKE_PROTECTED", message=err, status=400)

    _ensure_role_mutation_authorized(admin_user, [ur.role.id], target_user=ur.user, operation="revoke")

    user_label = ur.user.email or ur.user.phone or str(ur.user.id)
    role_id_val = ur.role.id
    role_name_val = ur.role.name
    ur_id_str = str(ur.id)
    target_user_ref = ur.user
    with transaction.atomic():
        ur.delete()
        _sync_user_flags_from_roles(target_user_ref, removed_roles=[role_id_val])

    _log_user_role_audit(
        request,
        admin_user,
        "USER_ROLE_REVOKED",
        ur_id_str,
        {"user": user_label, "role_id": role_id_val, "role_name": role_name_val},
    )
    return build_success_envelope({
        "message": f"'{user_label}' এর '{role_name_val}' ভূমিকা প্রত্যাহার করা হয়েছে।",
    }, request=request)


