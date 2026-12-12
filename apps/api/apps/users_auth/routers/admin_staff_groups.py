# -*- coding: utf-8 -*-
"""Admin Staff Profiles, Django Groups & Permissions Endpoints"""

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


def _log_staff_audit(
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
            resource_type="StaffProfile",
            resource_id=str(resource_id),
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") or "Admin Dashboard")[:500],
            payload=payload or {},
        )
    except Exception:
        pass


def _suggest_next_employee_code() -> str:
    import re
    existing = set(StaffProfile.objects.values_list("employee_code", flat=True))
    max_num = 0
    for code in existing:
        m = re.search(r"EMP-(\d+)$", str(code or "").strip(), re.IGNORECASE)
        if m:
            max_num = max(max_num, int(m.group(1)))
    candidate_num = max_num + 1 if max_num > 0 else max(101, len(existing) + 1)
    while True:
        cand = f"EMP-{candidate_num:03d}" if candidate_num < 100 else f"EMP-{candidate_num}"
        if not StaffProfile.objects.filter(employee_code__iexact=cand).exists():
            return cand
        candidate_num += 1


def _serialize_staff_profile(
    sp: StaffProfile,
    *,
    now: Optional[datetime] = None,
    reset_counts_by_uid: Optional[Dict[str, int]] = None,
    active_sess_by_uid: Optional[Dict[str, int]] = None,
    dev_counts_by_uid: Optional[Dict[str, int]] = None,
) -> Dict[str, Any]:
    u = sp.user
    uid_str = str(u.id)
    now = now or datetime.now(timezone.utc)
    name = u.get_full_name() or (u.email.split("@")[0] if u.email else u.phone or "Staff Member")
    roles = [
        {"id": ur.role.id, "name": ur.role.name}
        for ur in u.user_roles.all()
    ]
    groups = [
        {"id": g.id, "name": g.name}
        for g in u.groups.all()
    ]
    return {
        "id": str(sp.id),
        "user_id": uid_str,
        "name": name,
        "first_name": u.first_name or "",
        "last_name": u.last_name or "",
        "email": u.email or "-",
        "phone": u.phone or "-",
        "employee_code": sp.employee_code,
        "department": sp.department,
        "designation": sp.designation,
        "is_active": bool(u.is_active),
        "is_staff": bool(u.is_staff),
        "is_superuser": bool(u.is_superuser),
        "email_verified": bool(u.email_verified),
        "phone_verified": bool(u.phone_verified),
        "last_login": u.last_login.isoformat() if u.last_login else None,
        "roles": roles,
        "groups": groups,
        "resets_performed_count": (reset_counts_by_uid or {}).get(uid_str, 0),
        "active_sessions_count": (active_sess_by_uid or {}).get(uid_str, 0),
        "devices_count": (dev_counts_by_uid or {}).get(uid_str, 0),
        "created_at": sp.created_at.isoformat() if sp.created_at else None,
    }


def _collect_staff_telemetry(now: datetime):
    reset_counts = {
        str(row["agent_id"]): row["cnt"]
        for row in SupportDeviceResetAudit.objects.values("agent_id").annotate(cnt=models.Count("id"))
        if row["agent_id"]
    }
    active_sess = {
        str(row["user_id"]): row["cnt"]
        for row in UserSession.objects.filter(is_revoked=False, expires_at__gt=now)
        .values("user_id")
        .annotate(cnt=models.Count("id"))
    }
    dev_counts = {
        str(row["user_id"]): row["cnt"]
        for row in UserDevice.objects.filter(is_active=True)
        .values("user_id")
        .annotate(cnt=models.Count("id"))
    }
    return reset_counts, active_sess, dev_counts


@router.get("/admin/staff-profiles/candidates", summary="Search users eligible to be onboarded or linked with StaffProfile")
def admin_staff_candidates_endpoint(request, search: Optional[str] = None):
    check_capability(request, ("users.manage_all", "roles.assign_and_manage"))
    qs = User.objects.all().select_related("staff_profile")
    if search and search.strip():
        s = search.strip()
        q_obj = (
            models.Q(email__icontains=s) |
            models.Q(phone__icontains=s) |
            models.Q(first_name__icontains=s) |
            models.Q(last_name__icontains=s)
        )
        try:
            q_obj |= models.Q(id=uuid.UUID(s))
        except (ValueError, TypeError):
            pass
        qs = qs.filter(q_obj)

    users = list(qs.order_by("-is_staff", "-created_at")[:30])
    out = []
    for u in users:
        sp = None
        try:
            sp = u.staff_profile
        except StaffProfile.DoesNotExist:
            sp = None
        out.append({
            "id": str(u.id),
            "name": u.get_full_name() or (u.email.split("@")[0] if u.email else u.phone or "User"),
            "email": u.email or "",
            "phone": u.phone or "",
            "is_active": u.is_active,
            "is_staff": u.is_staff,
            "is_superuser": u.is_superuser,
            "has_staff_profile": sp is not None,
            "employee_code": sp.employee_code if sp else None,
            "department": sp.department if sp else None,
        })
    return build_success_envelope({"candidates": out}, request=request)


@router.post("/admin/staff-profiles/bulk-action", summary="Bulk actions for selected staff profiles")
def admin_bulk_staff_action_endpoint(request, payload: AdminBulkStaffActionSchema):
    admin_user = check_capability(request, "users.manage_all")
    valid_ids = _parse_valid_uuids(payload.staff_ids)
    if not valid_ids:
        raise PorasunaException(code="NO_STAFF_SELECTED", message="কোনো স্টাফ প্রোফাইল নির্বাচিত হয়নি।", status=400)

    profiles = list(StaffProfile.objects.select_related("user").filter(id__in=valid_ids))
    if not profiles:
        raise NotFoundException(details={"message": "নির্বাচিত স্টাফ প্রোফাইলসমূহ পাওয়া যায়নি।"})

    action = (payload.action or "").strip().lower()
    if not getattr(admin_user, "is_superuser", False) and any(sp.user.is_superuser for sp in profiles):
        raise ForbiddenException(
            details={"message": "শুধুমাত্র Superuser অন্য Superuser-এর প্রোফাইল বা অ্যাকাউন্ট পরিবর্তন করতে পারেন।"}
        )
    affected = 0
    skipped = 0

    with transaction.atomic():
        if action == "activate":
            uids = [sp.user_id for sp in profiles]
            affected = User.objects.filter(id__in=uids).update(is_active=True)
            msg = f"{affected} জন স্টাফ সদস্যকে সক্রিয় করা হয়েছে।"
        elif action == "deactivate":
            for sp in profiles:
                if admin_user and sp.user_id == admin_user.id:
                    skipped += 1
                    continue
                if sp.user.is_active:
                    sp.user.is_active = False
                    sp.user.save(update_fields=["is_active"])
                _revoke_user_sessions_and_tokens(sp.user_id)
                affected += 1
            msg = f"{affected} জন স্টাফ সদস্যকে নিষ্ক্রিয় ও লগআউট করা হয়েছে।" + (" (নিজের অ্যাকাউন্ট সুরক্ষিত রাখা হয়েছে)" if skipped else "")
        elif action == "change_department":
            dept = (payload.department or "").strip()
            if not dept:
                raise PorasunaException(code="DEPARTMENT_REQUIRED", message="অনুগ্রহ করে নতুন ডিপার্টমেন্ট উল্লেখ করুন।", status=400)
            affected = StaffProfile.objects.filter(id__in=[sp.id for sp in profiles]).update(department=dept[:100])
            msg = f"{affected} জন স্টাফ সদস্যকে '{dept}' ডিপার্টমেন্টে স্থানান্তর করা হয়েছে।"
        elif action == "revoke_sessions":
            revoked = 0
            for sp in profiles:
                revoked += _revoke_user_sessions_and_tokens(sp.user_id)
                affected += 1
            msg = f"{affected} জন স্টাফ সদস্যের {revoked} টি সক্রিয় সেশন রিভোক করা হয়েছে।"
        elif action in {"delete_profiles", "delete_and_demote"}:
            demote = action == "delete_and_demote"
            for sp in profiles:
                if admin_user and sp.user_id == admin_user.id:
                    skipped += 1
                    continue
                target_u = sp.user
                sp.delete()
                if demote and not target_u.is_superuser:
                    target_u.is_staff = False
                    target_u.save(update_fields=["is_staff"])
                    _revoke_user_sessions_and_tokens(target_u.id)
                affected += 1
            msg = (
                f"{affected} টি স্টাফ প্রোফাইল মুছে ফেলা হয়েছে"
                + (" ও স্টাফ এক্সেস প্রত্যাহার করা হয়েছে।" if demote else "।")
                + (" (নিজের প্রোফাইল সুরক্ষিত রাখা হয়েছে)" if skipped else "")
            )
        else:
            raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন।", status=400)

    _log_staff_audit(
        request,
        admin_user,
        f"STAFF_BULK_{action.upper()}",
        "bulk",
        {"affected": affected, "skipped": skipped, "department": payload.department},
    )
    return build_success_envelope({
        "action": action,
        "affected_count": affected,
        "skipped_count": skipped,
        "message": msg,
    }, request=request)


@router.get("/admin/staff-profiles", summary="List staff profiles with full search, filters, RBAC roles, unprofiled staff detection & pagination")
def admin_list_staff_profiles_endpoint(
    request,
    search: Optional[str] = None,
    department: Optional[str] = None,
    privilege: Optional[str] = None,
    created_at_filter: Optional[str] = None,
    ordering: Optional[str] = "-created_at",
    page: int = 1,
    page_size: int = 25,
):
    check_capability(request, ("users.manage_all", "roles.assign_and_manage"))
    now = datetime.now(timezone.utc)
    reset_counts, active_sess, dev_counts = _collect_staff_telemetry(now)

    qs = (
        StaffProfile.objects.select_related("user")
        .prefetch_related("user__user_roles__role", "user__groups")
        .all()
    )

    if search and search.strip():
        s = search.strip()
        search_q = (
            models.Q(user__email__icontains=s) |
            models.Q(user__phone__icontains=s) |
            models.Q(user__first_name__icontains=s) |
            models.Q(user__last_name__icontains=s) |
            models.Q(employee_code__icontains=s) |
            models.Q(department__icontains=s) |
            models.Q(designation__icontains=s)
        )
        try:
            u_val = uuid.UUID(s)
            search_q |= models.Q(id=u_val) | models.Q(user_id=u_val)
        except (ValueError, TypeError):
            pass
        qs = qs.filter(search_q)

    if department and department != "ALL":
        qs = qs.filter(department__iexact=department.strip())

    priv = (privilege or "ALL").upper().strip()
    if priv == "SUPERUSER":
        qs = qs.filter(user__is_superuser=True)
    elif priv == "STAFF_ONLY":
        qs = qs.filter(user__is_superuser=False, user__is_staff=True)
    elif priv == "INACTIVE":
        qs = qs.filter(user__is_active=False)
    elif priv == "ACTIVE":
        qs = qs.filter(user__is_active=True)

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
        "employee_code", "-employee_code",
        "department", "-department",
        "designation", "-designation",
        "user__first_name", "-user__first_name",
        "user__email", "-user__email",
    }
    order_field = ordering if ordering in allowed_ordering else "-created_at"
    qs = qs.order_by(order_field)

    filtered_total = qs.count()
    safe_page_size = max(1, min(page_size, 200))
    total_pages = max(1, (filtered_total + safe_page_size - 1) // safe_page_size)
    safe_page = max(1, min(page, total_pages))
    offset = (safe_page - 1) * safe_page_size
    page_items = list(qs[offset:offset + safe_page_size])

    data = [
        _serialize_staff_profile(
            sp,
            now=now,
            reset_counts_by_uid=reset_counts,
            active_sess_by_uid=active_sess,
            dev_counts_by_uid=dev_counts,
        )
        for sp in page_items
    ]

    # True DB-wide analytics (unaffected by filters!)
    all_sp = StaffProfile.objects.select_related("user").all()
    total_all = all_sp.count()
    superusers_all = all_sp.filter(user__is_superuser=True).count()
    staff_only_all = all_sp.filter(user__is_superuser=False).count()
    active_all = all_sp.filter(user__is_active=True).count()
    inactive_all = all_sp.filter(user__is_active=False).count()

    departments_list = [
        {
            "department": row["department"],
            "count": row["cnt"],
            "superusers": row["sup_cnt"],
            "active": row["act_cnt"],
        }
        for row in (
            all_sp.values("department")
            .annotate(
                cnt=models.Count("id"),
                sup_cnt=models.Count("id", filter=models.Q(user__is_superuser=True)),
                act_cnt=models.Count("id", filter=models.Q(user__is_active=True)),
            )
            .order_by("-cnt", "department")
        )
        if row["department"]
    ]

    # Detect users with is_staff=True or is_superuser=True who lack a StaffProfile
    unprofiled_qs = User.objects.filter(
        models.Q(is_staff=True) | models.Q(is_superuser=True),
        staff_profile__isnull=True,
    ).order_by("-is_superuser", "-created_at")
    unprofiled_list = [
        {
            "id": str(u.id),
            "name": u.get_full_name() or (u.email or u.phone or "Staff"),
            "email": u.email or "",
            "phone": u.phone or "",
            "is_superuser": u.is_superuser,
            "is_active": u.is_active,
        }
        for u in unprofiled_qs[:20]
    ]

    roles_options = [{"id": r.id, "name": r.name} for r in Role.objects.all().order_by("id")]
    groups_options = [{"id": g.id, "name": g.name} for g in Group.objects.all().order_by("name")]

    return build_success_envelope(
        {
            "staff": data,
            "total_count": total_all,
            "counts": {
                "filtered": filtered_total,
                "total": total_all,
                "superusers": superusers_all,
                "staff_only": staff_only_all,
                "active_staff": active_all,
                "inactive_staff": inactive_all,
                "departments_count": len(departments_list),
                "unprofiled_staff_count": unprofiled_qs.count(),
            },
            "departments_list": departments_list,
            "unprofiled_staff_users": unprofiled_list,
            "roles_options": roles_options,
            "groups_options": groups_options,
            "next_employee_code": _suggest_next_employee_code(),
        },
        request=request,
        pagination={
            "page": safe_page,
            "page_size": safe_page_size,
            "total": filtered_total,
            "total_pages": total_pages,
        },
    )


@router.post("/admin/staff-profiles", summary="Create or link staff profile (or onboard a brand new staff user)")
def admin_create_staff_profile_endpoint(request, payload: AdminCreateStaffProfileSchema):
    admin_user = check_capability(request, "users.manage_all")
    from apps.users_auth.services import normalize_phone

    requested_roles = {str(r).upper().strip() for r in (payload.role_ids or []) if str(r).strip()}
    if not getattr(admin_user, "is_superuser", False) and (
        bool(payload.is_superuser) or bool(requested_roles & {"SUPER_ADMIN", "SUPERADMIN"})
    ):
        raise ForbiddenException(
            details={"message": "শুধুমাত্র Superuser স্টাফকে Superuser বা Super Admin রোল প্রদান করতে পারেন।"}
        )

    dept = (payload.department or "").strip()
    desig = (payload.designation or "").strip()
    if not dept or not desig:
        raise PorasunaException(
            code="FIELDS_REQUIRED",
            message="বিভাগ (Department) এবং পদবি (Designation) পূরণ করা আবশ্যক।",
            status=400,
        )

    emp_code = (payload.employee_code or "").strip() or _suggest_next_employee_code()

    with transaction.atomic():
        if payload.create_new_user:
            norm_email = payload.email.lower().strip() if payload.email and payload.email.strip() else None
            norm_phone = None
            if payload.phone and payload.phone.strip():
                try:
                    norm_phone = normalize_phone(payload.phone.strip())
                except Exception:
                    norm_phone = payload.phone.strip()

            if not norm_email and not norm_phone:
                raise PorasunaException(
                    code="IDENTIFIER_REQUIRED",
                    message="নতুন স্টাফ অ্যাকাউন্টের জন্য ইমেইল অথবা ফোন নম্বর আবশ্যক।",
                    status=400,
                )
            if norm_email and User.objects.filter(email=norm_email).exists():
                raise PorasunaException(code="EMAIL_EXISTS", message="এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট রয়েছে।", status=400)
            if norm_phone and User.objects.filter(phone=norm_phone).exists():
                raise PorasunaException(code="PHONE_EXISTS", message="এই ফোন নম্বর দিয়ে ইতিমধ্যেই অ্যাকাউন্ট রয়েছে।", status=400)

            user = User.objects.create_user(
                email=norm_email,
                phone=norm_phone,
                password=payload.password or "Staff@2026!",
                first_name=(payload.first_name or "Staff").strip(),
                last_name=(payload.last_name or "").strip(),
                is_active=payload.is_active,
                is_staff=True,
                is_superuser=bool(payload.is_superuser),
                email_verified=bool(norm_email),
            )
            created_user = True
        else:
            if not payload.user_id:
                raise PorasunaException(code="USER_REQUIRED", message="অনুগ্রহ করে একজন ব্যবহারকারী নির্বাচন করুন।", status=400)
            user = User.objects.filter(id=payload.user_id).first()
            if not user:
                raise NotFoundException(details={"message": "ব্যবহারকারী পাওয়া যায়নি।"})
            created_user = False

        if StaffProfile.objects.filter(employee_code__iexact=emp_code).exclude(user=user).exists():
            raise PorasunaException(code="CODE_EXISTS", message="এই এমপ্লয়ি কোড ইতিমধ্যে অন্য স্টাফের জন্য ব্যবহৃত হয়েছে।", status=400)

        sp, created = StaffProfile.objects.update_or_create(
            user=user,
            defaults={
                "employee_code": emp_code,
                "department": dept[:100],
                "designation": desig[:100],
            },
        )

        update_fields = []
        if not user.is_staff:
            user.is_staff = True
            update_fields.append("is_staff")
        if payload.is_superuser and not user.is_superuser:
            user.is_superuser = True
            update_fields.append("is_superuser")
        if update_fields:
            user.save(update_fields=update_fields)

        if payload.role_ids is not None:
            for r_id in payload.role_ids:
                r_obj = Role.objects.filter(id=str(r_id).upper().strip()).first()
                if r_obj:
                    UserRole.objects.get_or_create(user=user, role=r_obj, defaults={"assigned_by": admin_user})
        elif created_user:
            staff_role, _ = Role.objects.get_or_create(
                id="STAFF" if not payload.is_superuser else "SUPER_ADMIN",
                defaults={"name": "সাপোর্ট স্টাফ" if not payload.is_superuser else "সুপার অ্যাডমিন", "is_system_role": True},
            )
            UserRole.objects.get_or_create(user=user, role=staff_role, defaults={"assigned_by": admin_user})

        if payload.group_ids is not None:
            user.groups.set(payload.group_ids)

    _log_staff_audit(
        request,
        admin_user,
        "STAFF_PROFILE_CREATED" if created else "STAFF_PROFILE_UPDATED",
        sp.id,
        {"user_id": str(user.id), "employee_code": sp.employee_code, "department": sp.department, "created_new_user": created_user},
    )

    return build_success_envelope({
        "id": str(sp.id),
        "user_id": str(user.id),
        "employee_code": sp.employee_code,
        "message": f"'{user.get_full_name() or user.email}'-এর স্টাফ প্রোফাইল সফলভাবে সংরক্ষিত হয়েছে।"
    }, request=request)


@router.get("/admin/staff-profiles/{profile_id}", summary="Inspect staff profile with RBAC roles, groups, resets performed, sessions & audit logs")
def admin_staff_profile_detail_endpoint(request, profile_id: str):
    check_capability(request, ("users.manage_all", "roles.assign_and_manage"))
    try:
        sp_uuid = uuid.UUID(profile_id.strip())
    except (ValueError, TypeError):
        raise NotFoundException(details={"message": "অবৈধ স্টাফ প্রোফাইল আইডি।"})

    sp = (
        StaffProfile.objects.select_related("user")
        .prefetch_related("user__user_roles__role", "user__groups")
        .filter(id=sp_uuid)
        .first()
    )
    if not sp:
        raise NotFoundException(details={"message": "স্টাফ প্রোফাইল পাওয়া যায়নি।"})

    now = datetime.now(timezone.utc)
    reset_counts, active_sess, dev_counts = _collect_staff_telemetry(now)
    profile_data = _serialize_staff_profile(
        sp,
        now=now,
        reset_counts_by_uid=reset_counts,
        active_sess_by_uid=active_sess,
        dev_counts_by_uid=dev_counts,
    )

    u = sp.user
    resets_performed = [
        {
            "id": str(ra.id),
            "user_email": ra.user.email or ra.user.phone or "-",
            "user_name": ra.user.get_full_name() or "Student",
            "reason": ra.reason,
            "ip_address": ra.ip_address,
            "otp_verified_at": ra.otp_verified_at.isoformat() if ra.otp_verified_at else None,
            "created_at": ra.created_at.isoformat() if ra.created_at else None,
        }
        for ra in SupportDeviceResetAudit.objects.filter(agent=u).select_related("user").order_by("-created_at")[:10]
    ]

    sessions = [
        {
            "id": str(s.id),
            "device_name": s.device.device_name if s.device else "Web Browser",
            "ip_address": s.ip_address,
            "is_revoked": s.is_revoked,
            "is_expired": s.expires_at <= now if s.expires_at else True,
            "created_at": s.created_at.isoformat() if s.created_at else None,
        }
        for s in UserSession.objects.filter(user=u).select_related("device").order_by("-created_at")[:8]
    ]

    audit_logs = []
    try:
        from apps.core_platform.models import AuditLog
        for al in AuditLog.objects.filter(
            models.Q(actor_user=u) | models.Q(resource_type="StaffProfile", resource_id=str(sp.id))
        ).select_related("actor_user").order_by("-created_at")[:12]:
            audit_logs.append({
                "id": str(al.id),
                "action": al.action,
                "resource_type": al.resource_type,
                "actor_email": al.actor_user.email if al.actor_user else "System",
                "ip_address": al.ip_address,
                "created_at": al.created_at.isoformat() if al.created_at else None,
            })
    except Exception:
        pass

    return build_success_envelope({
        "profile": profile_data,
        "resets_performed": resets_performed,
        "sessions": sessions,
        "audit_logs": audit_logs,
        "roles_options": [{"id": r.id, "name": r.name} for r in Role.objects.all().order_by("id")],
        "groups_options": [{"id": g.id, "name": g.name} for g in Group.objects.all().order_by("name")],
    }, request=request)


@router.patch("/admin/staff-profiles/{profile_id}", summary="Update staff profile, department, designation, RBAC roles, groups & privileges")
def admin_update_staff_profile_endpoint(request, profile_id: str, payload: AdminUpdateStaffProfileSchema):
    admin_user = check_capability(request, "users.manage_all")
    requested_roles = {str(r).upper().strip() for r in (payload.role_ids or []) if str(r).strip()}
    if not getattr(admin_user, "is_superuser", False) and (
        payload.is_superuser is not None or bool(requested_roles & {"SUPER_ADMIN", "SUPERADMIN"})
    ):
        raise ForbiddenException(
            details={"message": "শুধুমাত্র Superuser স্টাফের Superuser স্ট্যাটাস বা Super Admin রোল পরিবর্তন করতে পারেন।"}
        )
    try:
        sp_uuid = uuid.UUID(profile_id.strip())
    except (ValueError, TypeError):
        raise NotFoundException(details={"message": "অবৈধ স্টাফ প্রোফাইল আইডি।"})

    sp = StaffProfile.objects.select_related("user").filter(id=sp_uuid).first()
    if not sp:
        raise NotFoundException(details={"message": "স্টাফ প্রোফাইল পাওয়া যায়নি।"})

    u = sp.user
    is_self = bool(admin_user and u.id == admin_user.id)

    with transaction.atomic():
        if payload.employee_code is not None and payload.employee_code.strip():
            new_code = payload.employee_code.strip()
            if StaffProfile.objects.filter(employee_code__iexact=new_code).exclude(id=sp.id).exists():
                raise PorasunaException(code="CODE_EXISTS", message="এই এমপ্লয়ি কোড ইতিমধ্যে অন্য স্টাফের জন্য ব্যবহৃত হয়েছে।", status=400)
            sp.employee_code = new_code

        if payload.department is not None and payload.department.strip():
            sp.department = payload.department.strip()[:100]
        if payload.designation is not None and payload.designation.strip():
            sp.designation = payload.designation.strip()[:100]
        sp.save()

        u_fields = []
        if payload.first_name is not None:
            u.first_name = payload.first_name.strip()[:100]
            u_fields.append("first_name")
        if payload.last_name is not None:
            u.last_name = payload.last_name.strip()[:100] or None
            u_fields.append("last_name")
        if payload.phone is not None:
            clean_p = payload.phone.strip()
            if clean_p and clean_p != "-" and User.objects.filter(phone=clean_p).exclude(id=u.id).exists():
                raise PorasunaException(code="PHONE_EXISTS", message="এই ফোন নম্বর অন্য ইউজারের সাথে যুক্ত।", status=400)
            u.phone = clean_p if (clean_p and clean_p != "-") else None
            u_fields.append("phone")

        if payload.is_active is not None:
            if is_self and not payload.is_active:
                raise PorasunaException(code="CANNOT_DEACTIVATE_SELF", message="আপনি নিজের অ্যাকাউন্ট নিষ্ক্রিয় করতে পারবেন না।", status=400)
            u.is_active = payload.is_active
            u_fields.append("is_active")
            if not payload.is_active:
                _revoke_user_sessions_and_tokens(u.id)

        if payload.is_staff is not None:
            if is_self and not payload.is_staff:
                raise PorasunaException(code="CANNOT_DEMOTE_SELF", message="আপনি নিজের স্টাফ মর্যাদা সরাতে পারবেন না।", status=400)
            u.is_staff = payload.is_staff
            u_fields.append("is_staff")

        if payload.is_superuser is not None:
            if is_self and not payload.is_superuser:
                raise PorasunaException(code="CANNOT_DEMOTE_SELF", message="আপনি নিজের সুপারইউজার মর্যাদা সরাতে পারবেন না।", status=400)
            u.is_superuser = payload.is_superuser
            u_fields.append("is_superuser")
            if payload.is_superuser and not u.is_staff:
                u.is_staff = True
                if "is_staff" not in u_fields:
                    u_fields.append("is_staff")

        if u_fields:
            u.save(update_fields=list(dict.fromkeys(u_fields)))

        if payload.role_ids is not None:
            clean_roles = [str(r).upper().strip() for r in payload.role_ids if str(r).strip()]
            UserRole.objects.filter(user=u).exclude(role_id__in=clean_roles).delete()
            for rc in clean_roles:
                ro = Role.objects.filter(id=rc).first()
                if ro:
                    UserRole.objects.get_or_create(user=u, role=ro, defaults={"assigned_by": admin_user})

        if payload.group_ids is not None:
            u.groups.set(payload.group_ids)

    _log_staff_audit(
        request,
        admin_user,
        "STAFF_PROFILE_UPDATED",
        sp.id,
        {"employee_code": sp.employee_code, "department": sp.department, "designation": sp.designation},
    )

    now = datetime.now(timezone.utc)
    reset_counts, active_sess, dev_counts = _collect_staff_telemetry(now)
    sp.refresh_from_db()
    return build_success_envelope({
        "profile": _serialize_staff_profile(
            sp,
            now=now,
            reset_counts_by_uid=reset_counts,
            active_sess_by_uid=active_sess,
            dev_counts_by_uid=dev_counts,
        ),
        "message": "স্টাফ প্রোফাইল ও পারমিশন সফলভাবে আপডেট করা হয়েছে।",
    }, request=request)


@router.delete("/admin/staff-profiles/{profile_id}", summary="Delete a staff profile with self-guard and optional staff demotion")
def admin_delete_staff_profile_endpoint(request, profile_id: str, demote_user: Optional[bool] = False):
    admin_user = check_capability(request, "users.manage_all")
    try:
        sp_uuid = uuid.UUID(profile_id.strip())
    except (ValueError, TypeError):
        raise NotFoundException(details={"message": "অবৈধ স্টাফ প্রোফাইল আইডি।"})

    sp = StaffProfile.objects.select_related("user").filter(id=sp_uuid).first()
    if not sp:
        raise NotFoundException(details={"message": "স্টাফ প্রোফাইল পাওয়া যায়নি।"})

    if admin_user and sp.user_id == admin_user.id:
        raise PorasunaException(
            code="CANNOT_DELETE_OWN_STAFF_PROFILE",
            message="নিরাপত্তার স্বার্থে আপনি নিজের স্টাফ প্রোফাইল মুছে ফেলতে পারবেন না।",
            status=400,
        )
    if not getattr(admin_user, "is_superuser", False) and sp.user.is_superuser:
        raise ForbiddenException(
            details={"message": "শুধুমাত্র Superuser অন্য Superuser-এর স্টাফ প্রোফাইল মুছে বা পরিবর্তন করতে পারেন।"}
        )

    target_user = sp.user
    emp_code = sp.employee_code
    with transaction.atomic():
        sp.delete()
        if demote_user:
            if target_user.is_superuser:
                other_super = User.objects.filter(is_superuser=True, is_active=True).exclude(id=target_user.id).exists()
                if not other_super:
                    raise PorasunaException(
                        code="LAST_SUPERUSER_GUARD",
                        message="সিস্টেমে অন্তত একজন সক্রিয় সুপারইউজার থাকা আবশ্যক।",
                        status=400,
                    )
            target_user.is_staff = False
            target_user.save(update_fields=["is_staff"])
            _revoke_user_sessions_and_tokens(target_user.id)

    _log_staff_audit(
        request,
        admin_user,
        "STAFF_PROFILE_DELETED",
        profile_id,
        {"user_id": str(target_user.id), "employee_code": emp_code, "demote_user": bool(demote_user)},
    )
    msg = (
        f"'{target_user.get_full_name() or target_user.email}'-এর স্টাফ প্রোফাইল ও অ্যাডমিন এক্সেস প্রত্যাহার করা হয়েছে।"
        if demote_user
        else "স্টাফ প্রোফাইলটি মুছে ফেলা হয়েছে।"
    )
    return build_success_envelope({"message": msg}, request=request)


_APP_MODULE_LABELS = {
    "users_auth": "ইউজার, ডিভাইস, সেশন ও সিকিউরিটি",
    "ebooks": "ডিজিটাল ই-বুক, কম্বো ও স্টোরেজ",
    "commerce": "অর্ডার, পেমেন্ট, ইনভয়েস ও রিফান্ড",
    "marketing": "মার্কেটিং, ক্যাম্পেইন ও মেটা CAPI",
    "core_platform": "কোর প্ল্যাটফর্ম, আউটবক্স ও অডিট লগ",
    "auth": "ডিজাঙ্গো গ্রুপ ও পারমিশন",
    "admin": "ডিজাঙ্গো অ্যাডমিন এন্ট্রি",
    "contenttypes": "কন্টেন্ট টাইপ মেটাডাটা",
    "sessions": "ডিজাঙ্গো সেশন স্টোর",
}


def _perm_action_kind(codename: str) -> str:
    cn = (codename or "").lower()
    if cn.startswith("view_"):
        return "view"
    if cn.startswith("add_"):
        return "add"
    if cn.startswith("change_"):
        return "change"
    if cn.startswith("delete_"):
        return "delete"
    return "other"


def _log_group_audit(
    request,
    actor_user: Optional[User],
    action: str,
    resource_id: Any,
    payload: Optional[Dict[str, Any]] = None,
) -> None:
    try:
        from apps.core_platform.models import AuditLog
        AuditLog.objects.create(
            actor_user=actor_user,
            action=action,
            resource_type="Group",
            resource_id=str(resource_id),
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") or "Admin Dashboard")[:500],
            payload=payload or {},
        )
    except Exception:
        pass


def _serialize_group(g: Group) -> Dict[str, Any]:
    members_qs = g.porasuna_users.all() if hasattr(g, "porasuna_users") else (
        g.user_set.all() if hasattr(g, "user_set") else User.objects.none()
    )
    members_list = list(members_qs.order_by("-is_superuser", "-is_staff", "first_name"))
    perms = list(g.permissions.all())

    app_counts: Dict[str, int] = {}
    for p in perms:
        app_lbl = p.content_type.app_label
        app_counts[app_lbl] = app_counts.get(app_lbl, 0) + 1

    return {
        "id": g.id,
        "name": g.name,
        "user_count": len(members_list),
        "permission_count": len(perms),
        "permission_ids": [p.id for p in perms],
        "permissions": [
            {
                "id": p.id,
                "name": str(p.name),
                "codename": p.codename,
                "app_label": p.content_type.app_label,
                "action": _perm_action_kind(p.codename),
            }
            for p in perms
        ],
        "app_breakdown": [
            {"app_label": k, "count": v}
            for k, v in sorted(app_counts.items(), key=lambda kv: (-kv[1], kv[0]))
        ],
        "members_preview": [
            {
                "id": str(u.id),
                "name": u.get_full_name() or (u.email.split("@")[0] if u.email else u.phone or "User"),
                "email": u.email or u.phone or "-",
                "is_staff": u.is_staff,
                "is_superuser": u.is_superuser,
            }
            for u in members_list[:6]
        ],
    }


@router.get("/admin/groups/permissions", summary="List all system permissions with app labels, action kind & group usage")
def admin_list_permissions_endpoint(request):
    check_admin_permission(request)
    perms = (
        Permission.objects.select_related("content_type")
        .prefetch_related("group_set")
        .all()
        .order_by("content_type__app_label", "content_type__model", "codename")
    )
    data = []
    for p in perms:
        grp_names = list(p.group_set.values_list("name", flat=True))
        data.append({
            "id": p.id,
            "name": str(p.name),
            "raw_name": str(p.name),
            "codename": p.codename,
            "app_label": p.content_type.app_label,
            "model": p.content_type.model,
            "action": _perm_action_kind(p.codename),
            "group_count": len(grp_names),
            "group_names": grp_names,
        })
    return build_success_envelope(data, request=request)


@router.get("/admin/groups/overview", summary="Get group statistics, permission module coverage & recommended RBAC blueprints")
def admin_groups_overview_endpoint(request):
    check_admin_permission(request)
    all_groups = list(Group.objects.prefetch_related("permissions", "porasuna_users").all())
    all_perms = list(Permission.objects.select_related("content_type").all())

    unique_user_ids = set()
    total_memberships = 0
    empty_groups = 0
    for g in all_groups:
        u_ids = list(g.porasuna_users.values_list("id", flat=True))
        unique_user_ids.update(u_ids)
        total_memberships += len(u_ids)
        if len(u_ids) == 0 or g.permissions.count() == 0:
            empty_groups += 1

    app_map: Dict[str, Dict[str, Any]] = {}
    for p in all_perms:
        lbl = p.content_type.app_label
        if lbl not in app_map:
            app_map[lbl] = {
                "app_label": lbl,
                "label_bn": _APP_MODULE_LABELS.get(lbl, lbl),
                "perm_count": 0,
                "models": set(),
            }
        app_map[lbl]["perm_count"] += 1
        app_map[lbl]["models"].add(p.content_type.model)

    app_modules = [
        {
            "app_label": v["app_label"],
            "label_bn": v["label_bn"],
            "perm_count": v["perm_count"],
            "models_count": len(v["models"]),
        }
        for v in sorted(app_map.values(), key=lambda x: (-x["perm_count"], x["app_label"]))
    ]

    existing_names_lower = {g.name.lower(): g.id for g in all_groups}

    def _pick_perms(app_labels=None, actions=None):
        ids = []
        for p in all_perms:
            if app_labels and p.content_type.app_label not in app_labels:
                continue
            if actions and _perm_action_kind(p.codename) not in actions:
                continue
            ids.append(p.id)
        return ids

    blueprint_defs = [
        {
            "key": "support_desk",
            "name": "Support Executives",
            "title_bn": "কাস্টমার সাপোর্ট ও ডিভাইস ডেস্ক",
            "description": "ইউজার দেখা, সেশন/ডিভাইস ও রিসেট অডিট দেখা, এবং অর্ডার সাপোর্ট অনুমোদন।",
            "permission_ids": _pick_perms(app_labels={"users_auth", "commerce", "ebooks"}, actions={"view"})
            + [
                p.id for p in all_perms
                if p.codename in {
                    "change_userdevice", "change_usersession", "add_supportdeviceresetaudit",
                    "view_otpverification", "change_user",
                }
            ],
        },
        {
            "key": "ebook_editors",
            "name": "E-Book Content Managers",
            "title_bn": "ই-বুক কন্টেন্ট ও কম্বো ম্যানেজার",
            "description": "ই-বুক, লেখক, ক্যাটাগরি, ফাইল এবং কম্বো-বান্ডেল সম্পাদনার পূর্ণ ক্ষমতা।",
            "permission_ids": _pick_perms(app_labels={"ebooks"}, actions={"view", "add", "change", "delete"}),
        },
        {
            "key": "finance_ops",
            "name": "Finance & Commerce Ops",
            "title_bn": "অর্ডার, পেমেন্ট ও রিফান্ড টিম",
            "description": "অর্ডার, ইনভয়েস, কুপন, পেমেন্ট এবং রিফান্ড পরিচালনার অনুমোদন।",
            "permission_ids": _pick_perms(app_labels={"commerce"}, actions={"view", "add", "change"}),
        },
        {
            "key": "marketing_team",
            "name": "Marketing & CAPI Growth",
            "title_bn": "মার্কেটিং ক্যাম্পেইন ও ট্র্যাকিং টিম",
            "description": "ক্যাম্পেইন ও ইভেন্ট ডেটা পরিচালনা করার অনুমোদন।",
            "permission_ids": _pick_perms(app_labels={"marketing"}, actions={"view", "add", "change"})
            + _pick_perms(app_labels={"ebooks"}, actions={"view"}),
        },
        {
            "key": "read_only_auditors",
            "name": "Security & Platform Auditors",
            "title_bn": "সিকিউরিটি ও রিড-অনলি অডিটর",
            "description": "সকল মডিউলের তথ্য ও অডিট লগ দেখার ক্ষমতা (কোনো পরিবর্তনের ক্ষমতা ছাড়া)।",
            "permission_ids": _pick_perms(actions={"view"}),
        },
    ]

    presets = []
    for bp in blueprint_defs:
        uniq_ids = list(dict.fromkeys(bp["permission_ids"]))
        presets.append({
            "key": bp["key"],
            "name": bp["name"],
            "title_bn": bp["title_bn"],
            "description": bp["description"],
            "permission_ids": uniq_ids,
            "permission_count": len(uniq_ids),
            "already_exists": bp["name"].lower() in existing_names_lower,
            "existing_group_id": existing_names_lower.get(bp["name"].lower()),
        })

    return build_success_envelope({
        "counts": {
            "total_groups": len(all_groups),
            "total_permissions": len(all_perms),
            "unique_assigned_users": len(unique_user_ids),
            "total_memberships": total_memberships,
            "empty_groups": empty_groups,
            "app_count": len(app_modules),
        },
        "app_modules": app_modules,
        "presets": presets,
    }, request=request)


@router.post("/admin/groups/bulk-delete", summary="Bulk delete multiple Django auth groups safely")
def admin_bulk_delete_groups_endpoint(request, payload: AdminBulkGroupDeleteSchema):
    admin_user = check_capability(request, "users.manage_all")
    if not payload.group_ids:
        raise PorasunaException(code="NO_GROUPS_SELECTED", message="কোনো দল নির্বাচিত হয়নি।", status=400)

    qs = Group.objects.filter(id__in=payload.group_ids)
    deleted_names = list(qs.values_list("name", flat=True))
    deleted_count = qs.count()
    qs.delete()

    _log_group_audit(
        request,
        admin_user,
        "GROUP_BULK_DELETED",
        "bulk",
        {"deleted_names": deleted_names, "count": deleted_count},
    )
    return build_success_envelope({
        "deleted_count": deleted_count,
        "message": f"{deleted_count} টি দল সফলভাবে মুছে ফেলা হয়েছে।",
    }, request=request)


@router.get("/admin/groups", summary="List all user groups with permissions & membership previews")
def admin_list_groups_endpoint(request, search: Optional[str] = None, ordering: Optional[str] = "name"):
    check_admin_permission(request)
    groups_qs = Group.objects.prefetch_related("permissions__content_type", "porasuna_users").all()
    if search and search.strip():
        s = search.strip()
        groups_qs = groups_qs.filter(
            models.Q(name__icontains=s) |
            models.Q(permissions__name__icontains=s) |
            models.Q(permissions__codename__icontains=s) |
            models.Q(permissions__content_type__app_label__icontains=s)
        ).distinct()

    groups = list(groups_qs)
    serialized = [_serialize_group(g) for g in groups]

    if ordering == "-permissions":
        serialized.sort(key=lambda x: (-x["permission_count"], x["name"].lower()))
    elif ordering == "-users":
        serialized.sort(key=lambda x: (-x["user_count"], x["name"].lower()))
    elif ordering == "-id":
        serialized.sort(key=lambda x: -x["id"])
    else:
        serialized.sort(key=lambda x: x["name"].lower())

    return build_success_envelope(serialized, request=request)


@router.post("/admin/groups", summary="Create new user group with case-insensitive guard & audit log")
def admin_create_group_endpoint(request, payload: AdminCreateGroupSchema):
    admin_user = check_capability(request, "users.manage_all")
    name = payload.name.strip()
    if not name:
        raise PorasunaException(code="INVALID_NAME", message="দলের নাম খালি হতে পারে না।", status=400)
    if Group.objects.filter(name__iexact=name).exists():
        raise PorasunaException(code="GROUP_EXISTS", message=f"'{name}' নামের দল ইতিমধ্যে বিদ্যমান রয়েছে।", status=400)

    group = Group.objects.create(name=name)
    if payload.permission_ids:
        valid_perms = list(Permission.objects.filter(id__in=payload.permission_ids).values_list("id", flat=True))
        group.permissions.set(valid_perms)

    _log_group_audit(
        request,
        admin_user,
        "GROUP_CREATED",
        group.id,
        {"name": group.name, "permission_count": group.permissions.count()},
    )

    return build_success_envelope({
        "id": group.id,
        "name": group.name,
        "permission_ids": list(group.permissions.values_list("id", flat=True)),
        "permission_count": group.permissions.count(),
        "user_count": 0,
        "message": f"'{group.name}' দলটি সফলভাবে তৈরি হয়েছে।",
    }, request=request)


@router.post("/admin/groups/{group_id}/clone", summary="Clone an existing group and all its permissions")
def admin_clone_group_endpoint(request, group_id: int, payload: AdminCloneGroupSchema):
    admin_user = check_capability(request, "users.manage_all")
    src = Group.objects.prefetch_related("permissions").filter(id=group_id).first()
    if not src:
        raise NotFoundException(details={"message": "উৎস দলটি পাওয়া যায়নি।"})

    new_name = (payload.name or "").strip()
    if not new_name:
        raise PorasunaException(code="INVALID_NAME", message="নতুন দলের নাম প্রদান করুন।", status=400)
    if Group.objects.filter(name__iexact=new_name).exists():
        raise PorasunaException(code="GROUP_EXISTS", message=f"'{new_name}' নামের দল ইতিমধ্যে রয়েছে।", status=400)

    cloned = Group.objects.create(name=new_name)
    cloned.permissions.set(list(src.permissions.values_list("id", flat=True)))
    _log_group_audit(
        request,
        admin_user,
        "GROUP_CLONED",
        cloned.id,
        {"source_group_id": src.id, "source_name": src.name, "new_name": cloned.name},
    )

    return build_success_envelope({
        **_serialize_group(cloned),
        "message": f"'{src.name}'-এর কপি হিসেবে '{cloned.name}' তৈরি হয়েছে।",
    }, request=request)


@router.get("/admin/groups/{group_id}/member-candidates", summary="Search users to add into a group")
def admin_group_member_candidates_endpoint(request, group_id: int, search: Optional[str] = None):
    check_admin_permission(request)
    group = Group.objects.filter(id=group_id).first()
    if not group:
        raise NotFoundException(details={"message": "দল পাওয়া যায়নি।"})

    member_ids = set(group.porasuna_users.values_list("id", flat=True))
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
                "is_member": u.id in member_ids,
            }
            for u in users
        ]
    }, request=request)


@router.post("/admin/groups/{group_id}/members", summary="Add or remove users from a Django Auth Group")
def admin_update_group_members_endpoint(request, group_id: int, payload: AdminGroupMembersSchema):
    admin_user = check_capability(request, "users.manage_all")
    group = Group.objects.filter(id=group_id).first()
    if not group:
        raise NotFoundException(details={"message": "দল পাওয়া যায়নি।"})

    valid_uids = _parse_valid_uuids(payload.user_ids)
    if not valid_uids:
        raise PorasunaException(code="NO_USERS_SELECTED", message="কোনো ব্যবহারকারী নির্বাচিত হয়নি।", status=400)

    users = list(User.objects.filter(id__in=valid_uids))
    act = (payload.action or "").strip().lower()
    if act == "add":
        for u in users:
            u.groups.add(group)
        msg = f"{len(users)} জন সদস্যকে '{group.name}' দলে যুক্ত করা হয়েছে।"
    elif act == "remove":
        for u in users:
            u.groups.remove(group)
        msg = f"{len(users)} জন সদস্যকে '{group.name}' দল থেকে সরানো হয়েছে।"
    else:
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ মেম্বার অ্যাকশন।", status=400)

    _log_group_audit(
        request,
        admin_user,
        f"GROUP_MEMBERS_{act.upper()}",
        group.id,
        {"group_name": group.name, "user_ids": [str(u.id) for u in users]},
    )

    return build_success_envelope({
        "user_count": group.porasuna_users.count(),
        "message": msg,
    }, request=request)


@router.get("/admin/groups/{group_id}", summary="Inspect full Django Group permissions, assigned members & audit history")
def admin_group_detail_endpoint(request, group_id: int):
    check_admin_permission(request)
    group = Group.objects.prefetch_related("permissions__content_type", "porasuna_users__staff_profile").filter(id=group_id).first()
    if not group:
        raise NotFoundException(details={"message": "দল পাওয়া যায়নি।"})

    serialized = _serialize_group(group)
    members = []
    for u in group.porasuna_users.all().order_by("-is_superuser", "-is_staff", "first_name"):
        sp = None
        try:
            sp = u.staff_profile
        except StaffProfile.DoesNotExist:
            sp = None
        members.append({
            "id": str(u.id),
            "name": u.get_full_name() or (u.email.split("@")[0] if u.email else u.phone or "User"),
            "email": u.email or "-",
            "phone": u.phone or "-",
            "is_active": u.is_active,
            "is_staff": u.is_staff,
            "is_superuser": u.is_superuser,
            "employee_code": sp.employee_code if sp else None,
            "department": sp.department if sp else None,
        })

    audit_logs = []
    try:
        from apps.core_platform.models import AuditLog
        for al in AuditLog.objects.filter(resource_type="Group", resource_id=str(group.id)).select_related("actor_user").order_by("-created_at")[:12]:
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
        "group": serialized,
        "members": members,
        "audit_logs": audit_logs,
    }, request=request)


@router.patch("/admin/groups/{group_id}", summary="Update existing user group name and permissions")
def admin_update_group_endpoint(request, group_id: int, payload: AdminUpdateGroupSchema):
    admin_user = check_capability(request, "users.manage_all")
    group = Group.objects.filter(id=group_id).first()
    if not group:
        raise NotFoundException(details={"message": "দল পাওয়া যায়নি।"})

    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise PorasunaException(code="INVALID_NAME", message="দলের নাম খালি হতে পারে না।", status=400)
        if Group.objects.filter(name__iexact=name).exclude(id=group.id).exists():
            raise PorasunaException(code="GROUP_EXISTS", message=f"'{name}' নামের দল ইতিমধ্যে বিদ্যমান রয়েছে।", status=400)
        group.name = name
        group.save(update_fields=["name"])

    if payload.permission_ids is not None:
        valid_perms = list(Permission.objects.filter(id__in=payload.permission_ids).values_list("id", flat=True))
        group.permissions.set(valid_perms)

    user_count = group.porasuna_users.count() if hasattr(group, "porasuna_users") else (
        group.user_set.count() if hasattr(group, "user_set") else 0
    )

    _log_group_audit(
        request,
        admin_user,
        "GROUP_UPDATED",
        group.id,
        {"name": group.name, "permission_count": group.permissions.count()},
    )

    return build_success_envelope({
        "id": group.id,
        "name": group.name,
        "permission_ids": list(group.permissions.values_list("id", flat=True)),
        "permission_count": group.permissions.count(),
        "user_count": user_count,
        "message": f"'{group.name}' দলটি সফলভাবে আপডেট হয়েছে।",
    }, request=request)


@router.delete("/admin/groups/{group_id}", summary="Delete a user group")
def admin_delete_group_endpoint(request, group_id: int):
    admin_user = check_capability(request, "users.manage_all")
    group = Group.objects.filter(id=group_id).first()
    if not group:
        raise NotFoundException(details={"message": "দল পাওয়া যায়নি।"})
    group_name = group.name
    group_id_val = group.id
    group.delete()
    _log_group_audit(request, admin_user, "GROUP_DELETED", group_id_val, {"name": group_name})
    return build_success_envelope({
        "message": f"'{group_name}' দলটি মুছে ফেলা হয়েছে।",
    }, request=request)


