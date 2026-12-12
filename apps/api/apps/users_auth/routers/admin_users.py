# -*- coding: utf-8 -*-
"""Admin Users & 1-Click Audited Device Reset Endpoints"""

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


@router.post("/admin/users/{user_id}/reset-devices", summary="Admin 1-click device reset with audit log")
@router.post("/admin/users/{user_id}/reset-device", summary="Alias for Admin Reset Devices")
def admin_reset_devices_endpoint(request, user_id: str, payload: Optional[AdminDeviceResetSchema] = None):
    agent = check_capability(request, ("security.reset_device_lock", "users.manage_all"))
    target_user = User.objects.filter(id=user_id).first()
    if not target_user:
        raise NotFoundException(details={"message": "উদ্দিষ্ট ব্যবহারকারী পাওয়া যায়নি।"})
    if target_user.is_superuser and agent and not agent.is_superuser and target_user.id != agent.id:
        raise ForbiddenException(details={"message": "সুপারইউজারের ডিভাইস রিসেট করার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})

    res = _execute_audited_device_reset(
        request,
        agent=agent,
        target_user=target_user,
        reason=payload.reason if payload and payload.reason else "Admin 1-Click Support Device Reset",
        otp_verified=payload.otp_verified if payload else None,
        verification_mode=payload.verification_mode if payload else None,
        otp_challenge_id=payload.otp_challenge_id if payload else None,
        otp_code=payload.otp_code if payload else None,
        enforce_strict_reason=False,
    )
    return build_success_envelope(res, request=request)


def _safe_delete_users(users_qs, acting_admin: Optional[User] = None) -> int:
    """
    Safely deletes users in a single transaction, guarding against self-deletion
    and clearing RESTRICT-protected child rows (orders, entitlements, staff profiles, audits).
    """
    if acting_admin and users_qs.filter(id=acting_admin.id).exists():
        raise PorasunaException(
            code="CANNOT_DELETE_SELF",
            message="নিরাপত্তার স্বার্থে আপনি নিজের অ্যাডমিন অ্যাকাউন্ট মুছে ফেলতে পারবেন না।",
            status=400,
        )
    if acting_admin and not acting_admin.is_superuser and users_qs.filter(is_superuser=True).exists():
        raise ForbiddenException(
            details={"message": "সুপারইউজার অ্যাকাউন্ট মুছে ফেলার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"}
        )

    user_ids = list(users_qs.values_list("id", flat=True))
    if not user_ids:
        return 0

    with transaction.atomic():
        from apps.commerce.models import Order, Payment, Invoice, Refund, CouponUsage
        from apps.ebooks.models import BookEntitlement

        BookEntitlement.objects.filter(user_id__in=user_ids).delete()
        Refund.objects.filter(
            models.Q(approved_by_id__in=user_ids) | models.Q(order__user_id__in=user_ids)
        ).delete()
        Invoice.objects.filter(
            models.Q(user_id__in=user_ids) | models.Q(order__user_id__in=user_ids)
        ).delete()
        Payment.objects.filter(order__user_id__in=user_ids).delete()
        CouponUsage.objects.filter(
            models.Q(user_id__in=user_ids) | models.Q(order__user_id__in=user_ids)
        ).delete()
        Order.objects.filter(user_id__in=user_ids).delete()
        StaffProfile.objects.filter(user_id__in=user_ids).delete()
        SupportDeviceResetAudit.objects.filter(
            models.Q(user_id__in=user_ids) | models.Q(agent_id__in=user_ids)
        ).delete()
        for uid in user_ids:
            cache.delete(f"user:{uid}:devices")
            cache.delete(f"user_ver:{uid}")
        User.objects.filter(id__in=user_ids).delete()

    return len(user_ids)


@router.get("/admin/users", summary="Admin list users with search, filters, pagination & full security metadata")
def admin_list_users_endpoint(
    request,
    search: Optional[str] = None,
    is_active: Optional[bool] = None,
    is_staff: Optional[bool] = None,
    is_superuser: Optional[bool] = None,
    email_verified: Optional[bool] = None,
    phone_verified: Optional[bool] = None,
    role_id: Optional[str] = None,
    group_id: Optional[int] = None,
    created_at_filter: Optional[str] = None,
    ordering: Optional[str] = "-created_at",
    page: int = 1,
    page_size: int = 25,
):
    check_capability(request, "users.view_profiles")
    qs = User.objects.all()

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(email__icontains=search) |
            models.Q(phone__icontains=search) |
            models.Q(first_name__icontains=search) |
            models.Q(last_name__icontains=search)
        )
    if is_active is not None:
        qs = qs.filter(is_active=is_active)
    if is_staff is not None:
        qs = qs.filter(is_staff=is_staff)
    if is_superuser is not None:
        qs = qs.filter(is_superuser=is_superuser)
    if email_verified is not None:
        qs = qs.filter(email_verified=email_verified)
    if phone_verified is not None:
        qs = qs.filter(phone_verified=phone_verified)
    if role_id and role_id != "ALL":
        qs = qs.filter(user_roles__role_id=role_id).distinct()
    if group_id:
        qs = qs.filter(groups__id=group_id).distinct()

    now = datetime.now(timezone.utc)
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
        "email", "-email",
        "first_name", "-first_name",
        "last_login", "-last_login",
    }
    order_field = ordering if ordering in allowed_ordering else "-created_at"
    qs = qs.order_by(order_field)

    filtered_total = qs.count()
    safe_page_size = max(1, min(page_size, 200))
    total_pages = max(1, (filtered_total + safe_page_size - 1) // safe_page_size)
    safe_page = max(1, min(page, total_pages))
    offset = (safe_page - 1) * safe_page_size

    page_users = list(
        qs.prefetch_related(
            "user_roles__role",
            "groups",
        ).select_related("staff_profile")[offset:offset + safe_page_size]
    )
    page_uids = [u.id for u in page_users]

    dev_totals: Dict[uuid.UUID, int] = {}
    dev_actives: Dict[uuid.UUID, int] = {}
    sess_actives: Dict[uuid.UUID, int] = {}
    books_map: Dict[uuid.UUID, int] = {}
    orders_map: Dict[uuid.UUID, int] = {}

    if page_uids:
        for row in (
            UserDevice.objects.filter(user_id__in=page_uids)
            .values("user_id")
            .annotate(
                total=models.Count("id"),
                active=models.Count("id", filter=models.Q(is_active=True)),
            )
        ):
            dev_totals[row["user_id"]] = row["total"]
            dev_actives[row["user_id"]] = row["active"]

        for row in (
            UserSession.objects.filter(user_id__in=page_uids, is_revoked=False)
            .filter(models.Q(expires_at__isnull=True) | models.Q(expires_at__gt=now))
            .values("user_id")
            .annotate(cnt=models.Count("id"))
        ):
            sess_actives[row["user_id"]] = row["cnt"]

        try:
            from apps.ebooks.models import BookEntitlement
            for row in (
                BookEntitlement.objects.filter(user_id__in=page_uids, status="ACTIVE")
                .values("user_id")
                .annotate(cnt=models.Count("id"))
            ):
                books_map[row["user_id"]] = row["cnt"]
        except Exception:
            pass

        try:
            from apps.commerce.models import Order
            for row in (
                Order.objects.filter(user_id__in=page_uids)
                .values("user_id")
                .annotate(cnt=models.Count("id"))
            ):
                orders_map[row["user_id"]] = row["cnt"]
        except Exception:
            pass

    users_data = []
    for u in page_users:
        role_items = [
            {"id": ur.role.id, "name": ur.role.name}
            for ur in u.user_roles.all()
        ]
        roles_list = [r["name"] for r in role_items]
        if role_items:
            primary_role = role_items[0]["id"]
        elif u.is_superuser:
            primary_role = "SUPERADMIN"
        elif u.is_staff:
            primary_role = "STAFF"
        else:
            primary_role = "CUSTOMER"

        group_items = [{"id": g.id, "name": g.name} for g in u.groups.all()]
        active_dev_count = dev_actives.get(u.id, 0)
        total_dev_count = dev_totals.get(u.id, 0)
        active_sess_count = sess_actives.get(u.id, 0)
        books_count = books_map.get(u.id, 0)
        orders_count = orders_map.get(u.id, 0)

        staff_prof = None
        try:
            sp = u.staff_profile
            if sp:
                staff_prof = {
                    "employee_code": sp.employee_code,
                    "department": sp.department,
                    "designation": sp.designation,
                }
        except StaffProfile.DoesNotExist:
            staff_prof = None

        users_data.append({
            "id": str(u.id),
            "email": u.email or "-",
            "phone": u.phone or "-",
            "first_name": u.first_name or "",
            "last_name": u.last_name or "",
            "full_name": u.get_full_name() or "User",
            "is_active": u.is_active,
            "is_staff": u.is_staff,
            "is_superuser": u.is_superuser,
            "email_verified": u.email_verified,
            "phone_verified": u.phone_verified,
            "created_at": u.created_at.isoformat(),
            "last_login": u.last_login.isoformat() if u.last_login else None,
            "role": primary_role,
            "roles": roles_list,
            "role_items": role_items,
            "groups": group_items,
            "group_ids": [g["id"] for g in group_items],
            "devices_count": active_dev_count,
            "total_devices_count": total_dev_count,
            "active_sessions_count": active_sess_count,
            "books_count": books_count,
            "orders_count": orders_count,
            "staff_profile": staff_prof,
        })

    user_agg = User.objects.aggregate(
        total=models.Count("id"),
        active=models.Count("id", filter=models.Q(is_active=True)),
        staff=models.Count("id", filter=models.Q(is_staff=True)),
        superuser=models.Count("id", filter=models.Q(is_superuser=True)),
        email_verified=models.Count("id", filter=models.Q(email_verified=True)),
        phone_verified=models.Count("id", filter=models.Q(phone_verified=True)),
    )
    total_count = user_agg["total"] or 0
    active_count = user_agg["active"] or 0
    staff_count = user_agg["staff"] or 0
    superuser_count = user_agg["superuser"] or 0
    email_verified_count = user_agg["email_verified"] or 0
    phone_verified_count = user_agg["phone_verified"] or 0
    total_devices = UserDevice.objects.filter(is_active=True).count()
    total_sessions = UserSession.objects.filter(is_revoked=False, expires_at__gt=now).count()
    staff_profiles_count = StaffProfile.objects.count()
    roles_count = Role.objects.count()
    groups_count = Group.objects.count()
    resets_count = SupportDeviceResetAudit.objects.count()
    otp_pending_count = OTPVerification.objects.filter(is_consumed=False, expires_at__gt=now).count()

    return build_success_envelope({
        "users": users_data,
        "counts": {
            "filtered": filtered_total,
            "total": total_count,
            "active": active_count,
            "inactive": total_count - active_count,
            "staff": staff_count,
            "superuser": superuser_count,
            "email_verified": email_verified_count,
            "phone_verified": phone_verified_count,
            "devices": total_devices,
            "sessions": total_sessions,
            "staff_profiles": staff_profiles_count,
            "roles": roles_count,
            "groups": groups_count,
            "resets": resets_count,
            "otp_pending": otp_pending_count,
            "max_devices_per_user": _get_max_devices_per_user(),
        }
    }, request=request, pagination={
        "page": safe_page,
        "page_size": safe_page_size,
        "total": filtered_total,
        "total_pages": total_pages,
    })


@router.post("/admin/users", summary="Admin create user with roles, groups & optional staff profile")
def admin_create_user_endpoint(request, payload: AdminCreateUserSchema):
    admin_user = check_capability(request, "users.manage_all")
    if not payload.email or not payload.email.strip():
        raise PorasunaException(code="EMAIL_REQUIRED", message="ইমেইল ঠিকানা আবশ্যক।", status=400)
    email = validate_registration_email(payload.email)
    if User.objects.filter(email=email).exists():
        raise PorasunaException(code="EMAIL_EXISTS", message="এই ইমেইলের ব্যবহারকারী ইতিমধ্যে রয়েছে।", status=400)

    norm_phone = payload.phone.strip() if payload.phone else None
    if norm_phone == "":
        norm_phone = None
    if norm_phone and User.objects.filter(phone=norm_phone).exists():
        raise PorasunaException(code="PHONE_EXISTS", message="এই ফোন নম্বরের ব্যবহারকারী ইতিমধ্যে রয়েছে।", status=400)

    if not admin_user.is_superuser:
        if payload.is_superuser:
            raise ForbiddenException(details={"message": "সুপারইউজার মর্যাদা দেওয়ার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})
        if payload.group_ids or payload.user_permission_ids:
            raise ForbiddenException(details={"message": "ডিরেক্ট গ্রুপ বা পারমিশন বরাদ্দের অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})
        target_roles_check = payload.role_ids if payload.role_ids else ([payload.role] if payload.role else [])
        if any(str(r).upper().strip() in _SUPERADMIN_ROLES for r in target_roles_check):
            raise ForbiddenException(details={"message": "সুপারঅ্যাডমিন ভূমিকা বরাদ্দ শুধুমাত্র সুপারইউজার করতে পারবেন।"})

    raw_pw = payload.password if payload.password is not None else "P@ssw0rd2026!"
    validate_registration_password(
        raw_pw,
        user=User(
            email=email,
            phone=norm_phone,
            first_name=(payload.first_name or "").strip(),
            last_name=(payload.last_name or "").strip(),
        ),
    )

    with transaction.atomic():
        user = User(
            email=email,
            phone=norm_phone,
            first_name=(payload.first_name or "").strip(),
            last_name=(payload.last_name or "").strip(),
            is_active=payload.is_active,
            is_staff=payload.is_staff,
            is_superuser=payload.is_superuser,
            email_verified=payload.email_verified,
            phone_verified=payload.phone_verified,
        )
        user.set_password(raw_pw)
        user.save()

        target_roles = payload.role_ids if payload.role_ids else ([payload.role] if payload.role else [])
        assigned_codes: List[str] = []
        for r_code in target_roles:
            clean_code = str(r_code).upper().strip()
            if clean_code:
                role_obj, _ = Role.objects.get_or_create(id=clean_code, defaults={"name": clean_code})
                UserRole.objects.get_or_create(user=user, role=role_obj, defaults={"assigned_by": admin_user})
                assigned_codes.append(role_obj.id)
        if assigned_codes:
            _sync_user_flags_from_roles(user, added_roles=assigned_codes)

        if payload.group_ids:
            user.groups.set(payload.group_ids)
        if payload.user_permission_ids:
            user.user_permissions.set(payload.user_permission_ids)

        if payload.employee_code and payload.employee_code.strip():
            emp_code = payload.employee_code.strip()
            if StaffProfile.objects.filter(employee_code=emp_code).exists():
                raise PorasunaException(code="CODE_EXISTS", message="এই এমপ্লয়ি কোড ইতিমধ্যে ব্যবহৃত হয়েছে।", status=400)
            StaffProfile.objects.create(
                user=user,
                employee_code=emp_code,
                department=(payload.department or "General").strip(),
                designation=(payload.designation or "Staff Member").strip(),
            )
            if not user.is_staff:
                user.is_staff = True
                user.save(update_fields=["is_staff"])

    return build_success_envelope({
        "id": str(user.id),
        "email": user.email,
        "message": "ব্যবহারকারী সফলভাবে তৈরি করা হয়েছে।"
    }, request=request)


@router.post("/admin/users/bulk-action", summary="Admin bulk actions for selected users")
def admin_bulk_user_action_endpoint(request, payload: AdminBulkUserActionSchema):
    if payload.action == "reset_devices":
        admin_user = check_capability(request, ("security.reset_device_lock", "users.manage_all"))
    else:
        admin_user = check_capability(request, "users.manage_all")
    users = User.objects.filter(id__in=payload.user_ids)
    count = users.count()

    if not admin_user.is_superuser:
        if users.filter(is_superuser=True).exclude(id=admin_user.id).exists():
            raise ForbiddenException(details={"message": "সুপারইউজারদের ওপর বাল্ক পরিবর্তন শুধুমাত্র সুপারইউজার করতে পারবেন।"})
        if payload.action in ("make_staff", "remove_staff", "assign_group"):
            raise ForbiddenException(details={"message": "স্টাফ মর্যাদা বা ডিরেক্ট গ্রুপ পরিবর্তন শুধুমাত্র সুপারইউজার করতে পারবেন।"})

    if payload.action == "activate":
        users.update(is_active=True)
        msg = f"{count} জন ব্যবহারকারী সক্রিয় (Active) করা হয়েছে।"
    elif payload.action == "deactivate":
        if admin_user and users.filter(id=admin_user.id).exists():
            raise PorasunaException(
                code="CANNOT_DEACTIVATE_SELF",
                message="আপনি নিজের অ্যাডমিন অ্যাকাউন্ট নিষ্ক্রিয় করতে পারবেন না।",
                status=400,
            )
        users.update(is_active=False)
        for uid in users.values_list("id", flat=True):
            _revoke_user_sessions_and_tokens(uid)
        msg = f"{count} জন ব্যবহারকারী নিষ্ক্রিয় ও লগআউট করা হয়েছে।"
    elif payload.action == "verify_email":
        users.update(email_verified=True)
        msg = f"{count} জন ব্যবহারকারীর ইমেইল ভেরিফাইড করা হয়েছে।"
    elif payload.action == "verify_phone":
        users.update(phone_verified=True)
        msg = f"{count} জন ব্যবহারকারীর ফোন ভেরিফাইড করা হয়েছে।"
    elif payload.action == "make_staff":
        users.update(is_staff=True)
        msg = f"{count} জন ব্যবহারকারীকে স্টাফ (Staff) মর্যাদা দেওয়া হয়েছে।"
    elif payload.action == "remove_staff":
        if admin_user and users.filter(id=admin_user.id).exists():
            raise PorasunaException(
                code="CANNOT_DEMOTE_SELF",
                message="আপনি নিজের স্টাফ মর্যাদা সরাতে পারবেন না।",
                status=400,
            )
        users.update(is_staff=False)
        msg = f"{count} জন ব্যবহারকারীর স্টাফ মর্যাদা সরানো হয়েছে।"
    elif payload.action == "revoke_sessions":
        revoked_total = 0
        for uid in users.values_list("id", flat=True):
            revoked_total += _revoke_user_sessions_and_tokens(uid)
        msg = f"{count} জন ব্যবহারকারীর {revoked_total} টি সেশন রিভোক (ফোর্স লগআউট) করা হয়েছে।"
    elif payload.action == "reset_devices":
        client_ip = get_client_ip(request)
        client_ua = request.META.get("HTTP_USER_AGENT", "Support Admin Portal")
        reason_text = payload.reason or "Admin Bulk Device Reset"
        for target_u in users:
            DeviceService.admin_reset_devices(
                user=target_u,
                agent=admin_user,
                reason=reason_text,
                ip=client_ip,
                user_agent=client_ua,
            )
        msg = f"{count} জন ব্যবহারকারীর ডিভাইস রিসেট ও অডিট লগ সম্পন্ন হয়েছে।"
    elif payload.action == "assign_role":
        if not payload.role_id:
            raise PorasunaException(code="ROLE_REQUIRED", message="অনুগ্রহ করে একটি রোল নির্বাচন করুন।", status=400)
        role_obj = Role.objects.filter(id__iexact=payload.role_id.strip()).first() or Role.objects.filter(id=payload.role_id).first()
        if not role_obj:
            raise NotFoundException(details={"message": "রোল পাওয়া যায়নি।"})
        _ensure_role_mutation_authorized(admin_user, [role_obj.id], operation="assign")
        with transaction.atomic():
            for target_u in users:
                _ensure_role_mutation_authorized(admin_user, [role_obj.id], target_user=target_u, operation="assign")
                UserRole.objects.get_or_create(user=target_u, role=role_obj, defaults={"assigned_by": admin_user})
                _sync_user_flags_from_roles(target_u, added_roles=[role_obj.id])
        msg = f"{count} জন ব্যবহারকারীকে '{role_obj.name}' রোল বরাদ্দ করা হয়েছে।"
    elif payload.action == "assign_group":
        if not payload.group_id:
            raise PorasunaException(code="GROUP_REQUIRED", message="অনুগ্রহ করে একটি দল (Group) নির্বাচন করুন।", status=400)
        group_obj = Group.objects.filter(id=payload.group_id).first()
        if not group_obj:
            raise NotFoundException(details={"message": "দল (Group) পাওয়া যায়নি।"})
        for target_u in users:
            target_u.groups.add(group_obj)
        msg = f"{count} জন ব্যবহারকারীকে '{group_obj.name}' দলে যুক্ত করা হয়েছে।"
    elif payload.action == "delete":
        deleted_count = _safe_delete_users(users, acting_admin=admin_user)
        count = deleted_count
        msg = f"{deleted_count} জন ব্যবহারকারী স্থায়ীভাবে মুছে ফেলা হয়েছে।"
    else:
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন নির্দেশ করা হয়েছে।", status=400)

    return build_success_envelope({
        "action": payload.action,
        "affected_count": count,
        "message": msg,
    }, request=request)


@router.get("/admin/users/{user_id}/details", summary="Get complete user details with devices, roles, groups, sessions, staff & audit")
def admin_user_details_endpoint(request, user_id: str):
    check_capability(request, "users.view_profiles")
    user = User.objects.prefetch_related("groups", "user_permissions").filter(id=user_id).first()
    if not user:
        raise NotFoundException(details={"message": "ব্যবহারকারী পাওয়া যায়নি।"})

    now = datetime.now(timezone.utc)

    devices = [
        {
            "id": str(d.id),
            "slot_number": d.slot_number,
            "device_name": d.device_name,
            "device_type": d.device_type,
            "device_fingerprint": d.device_fingerprint,
            "is_active": d.is_active,
            "ip_address": d.ip_address,
            "last_active_at": d.last_active_at.isoformat() if d.last_active_at else None,
            "registered_at": d.registered_at.isoformat() if d.registered_at else None,
        }
        for d in UserDevice.objects.filter(user=user).order_by('slot_number', '-last_active_at')
    ]
    roles = [
        {
            "id": str(r.id),
            "role_id": r.role.id,
            "role_name": r.role.name,
            "assigned_by": r.assigned_by.email if r.assigned_by else "System",
            "assigned_at": r.assigned_at.isoformat() if r.assigned_at else None,
        }
        for r in UserRole.objects.filter(user=user).select_related('role', 'assigned_by')
    ]
    sessions = [
        {
            "id": str(s.id),
            "device_name": s.device.device_name if s.device else "Web Browser",
            "device_type": s.device.device_type if s.device else "WEB",
            "ip_address": s.ip_address,
            "is_revoked": s.is_revoked,
            "is_expired": s.expires_at < now if s.expires_at else False,
            "expires_at": s.expires_at.isoformat() if s.expires_at else None,
            "created_at": s.created_at.isoformat() if s.created_at else None,
        }
        for s in UserSession.objects.filter(user=user).select_related("device").order_by('-created_at')[:15]
    ]

    staff_profile = None
    try:
        sp = StaffProfile.objects.filter(user=user).first()
        if sp:
            staff_profile = {
                "id": str(sp.id),
                "employee_code": sp.employee_code,
                "department": sp.department,
                "designation": sp.designation,
                "created_at": sp.created_at.isoformat() if sp.created_at else None,
            }
    except Exception:
        pass

    reset_audits = [
        {
            "id": str(ra.id),
            "agent_email": ra.agent.email if ra.agent else "System",
            "reason": ra.reason,
            "ip_address": ra.ip_address,
            "created_at": ra.created_at.isoformat() if ra.created_at else None,
        }
        for ra in SupportDeviceResetAudit.objects.filter(user=user).select_related("agent").order_by("-created_at")[:10]
    ]

    entitlements = []
    orders_summary = {"total_orders": 0, "completed_orders": 0, "total_spent": "0.00"}
    try:
        from apps.ebooks.models import BookEntitlement
        from apps.commerce.models import Order
        entitlements = [
            {
                "id": str(e.id),
                "ebook_id": str(e.ebook.id),
                "ebook_title": e.ebook.title,
                "status": e.status,
                "granted_at": e.granted_at.isoformat() if e.granted_at else None,
            }
            for e in BookEntitlement.objects.filter(user=user).select_related("ebook").order_by("-granted_at")[:20]
        ]
        user_orders = Order.objects.filter(user=user)
        completed = user_orders.filter(order_status="COMPLETED")
        spent = completed.aggregate(total=models.Sum("payable_amount"))["total"] or 0
        orders_summary = {
            "total_orders": user_orders.count(),
            "completed_orders": completed.count(),
            "total_spent": str(spent),
        }
    except Exception:
        pass

    otp_q = models.Q()
    if user.email:
        otp_q |= models.Q(email__iexact=user.email)
    if user.phone:
        otp_q |= models.Q(phone=user.phone)
    recent_otps = []
    if otp_q:
        recent_otps = [
            {
                "id": str(o.id),
                "channel": o.channel,
                "purpose": o.otp_purpose,
                "code": "******",
                "is_consumed": o.is_consumed,
                "attempts": o.attempts_count,
                "expires_at": o.expires_at.isoformat() if o.expires_at else None,
                "created_at": o.created_at.isoformat() if o.created_at else None,
            }
            for o in OTPVerification.objects.filter(otp_q).order_by("-created_at")[:5]
        ]

    groups_list = [{"id": g.id, "name": g.name} for g in user.groups.all()]
    perm_ids = list(user.user_permissions.values_list("id", flat=True))

    return build_success_envelope({
        "user": {
            "id": str(user.id),
            "email": user.email or "",
            "phone": user.phone or "",
            "first_name": user.first_name or "",
            "last_name": user.last_name or "",
            "is_active": user.is_active,
            "is_staff": user.is_staff,
            "is_superuser": user.is_superuser,
            "email_verified": user.email_verified,
            "phone_verified": user.phone_verified,
            "created_at": user.created_at.isoformat(),
            "last_login": user.last_login.isoformat() if user.last_login else None,
            "groups": groups_list,
            "group_ids": [g["id"] for g in groups_list],
            "user_permission_ids": perm_ids,
        },
        "devices": devices,
        "roles": roles,
        "sessions": sessions,
        "staff_profile": staff_profile,
        "reset_audits": reset_audits,
        "entitlements": entitlements,
        "orders_summary": orders_summary,
        "recent_otps": recent_otps,
    }, request=request)


@router.patch("/admin/users/{user_id}", summary="Admin update user including roles, groups, permissions & staff profile")
def admin_update_user_endpoint(request, user_id: str, payload: AdminUpdateUserSchema):
    admin_user = check_capability(request, "users.manage_all")
    user = User.objects.filter(id=user_id).first()
    if not user:
        raise NotFoundException(details={"message": "ব্যবহারকারী পাওয়া যায়নি।"})

    if not admin_user.is_superuser:
        if user.is_superuser and user.id != admin_user.id:
            raise ForbiddenException(details={"message": "সুপারইউজার অ্যাকাউন্ট পরিবর্তন করার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})
        if payload.is_superuser is True:
            raise ForbiddenException(details={"message": "সুপারইউজার মর্যাদা দেওয়ার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})
        if payload.group_ids is not None or payload.user_permission_ids is not None:
            raise ForbiddenException(details={"message": "ডিরেক্ট গ্রুপ বা পারমিশন পরিবর্তন শুধুমাত্র সুপারইউজার করতে পারবেন।"})
        if payload.role_ids is not None and any(str(r).upper().strip() in _SUPERADMIN_ROLES for r in payload.role_ids):
            raise ForbiddenException(details={"message": "সুপারঅ্যাডমিন ভূমিকা বরাদ্দ শুধুমাত্র সুপারইউজার করতে পারবেন।"})
        if payload.role and payload.role.upper().strip() in _SUPERADMIN_ROLES:
            raise ForbiddenException(details={"message": "সুপারঅ্যাডমিন ভূমিকা বরাদ্দ শুধুমাত্র সুপারইউজার করতে পারবেন।"})

    with transaction.atomic():
        if payload.email is not None:
            if not payload.email.strip():
                raise PorasunaException(code="EMAIL_REQUIRED", message="ইমেইল খালি হতে পারে না।", status=400)
            new_email = validate_registration_email(payload.email)
            if User.objects.filter(email=new_email).exclude(id=user.id).exists():
                raise PorasunaException(code="EMAIL_EXISTS", message="এই ইমেইলটি অন্য ব্যবহারকারীর জন্য ব্যবহৃত হচ্ছে।", status=400)
            user.email = new_email

        if payload.phone is not None:
            new_phone = payload.phone.strip() or None
            if new_phone and User.objects.filter(phone=new_phone).exclude(id=user.id).exists():
                raise PorasunaException(code="PHONE_EXISTS", message="এই ফোন নম্বরটি অন্য ব্যবহারকারীর জন্য ব্যবহৃত হচ্ছে।", status=400)
            user.phone = new_phone

        if payload.first_name is not None:
            user.first_name = payload.first_name.strip()
        if payload.last_name is not None:
            user.last_name = payload.last_name.strip()
        if payload.is_active is not None:
            if not payload.is_active and admin_user and user.id == admin_user.id:
                raise PorasunaException(code="CANNOT_DEACTIVATE_SELF", message="আপনি নিজের অ্যাকাউন্ট নিষ্ক্রিয় করতে পারবেন না।", status=400)
            user.is_active = payload.is_active
            if not payload.is_active:
                _revoke_user_sessions_and_tokens(user.id)
        if payload.is_staff is not None:
            user.is_staff = payload.is_staff
        if payload.is_superuser is not None:
            user.is_superuser = payload.is_superuser
        if payload.email_verified is not None:
            user.email_verified = payload.email_verified
        if payload.phone_verified is not None:
            user.phone_verified = payload.phone_verified
        if payload.password:
            validate_registration_password(payload.password, user=user)
            user.set_password(payload.password)
        user.save()

        if payload.role_ids is not None:
            clean_ids = [str(r).upper().strip() for r in payload.role_ids if str(r).strip()]
            UserRole.objects.filter(user=user).exclude(role_id__in=clean_ids).delete()
            for r_code in clean_ids:
                role_obj, _ = Role.objects.get_or_create(id=r_code, defaults={"name": r_code})
                UserRole.objects.get_or_create(user=user, role=role_obj, defaults={"assigned_by": admin_user})
        elif payload.role:
            role_obj, _ = Role.objects.get_or_create(id=payload.role.upper(), defaults={"name": payload.role})
            UserRole.objects.filter(user=user).delete()
            UserRole.objects.create(user=user, role=role_obj, assigned_by=admin_user)

        if payload.group_ids is not None:
            user.groups.set(payload.group_ids)

        if payload.user_permission_ids is not None:
            user.user_permissions.set(payload.user_permission_ids)

        if payload.employee_code is not None and payload.employee_code.strip():
            emp_code = payload.employee_code.strip()
            if StaffProfile.objects.filter(employee_code=emp_code).exclude(user=user).exists():
                raise PorasunaException(code="CODE_EXISTS", message="এই এমপ্লয়ি কোড ইতিমধ্যে ব্যবহৃত হয়েছে।", status=400)
            StaffProfile.objects.update_or_create(
                user=user,
                defaults={
                    "employee_code": emp_code,
                    "department": (payload.department or "General").strip(),
                    "designation": (payload.designation or "Staff Member").strip(),
                }
            )
            if not user.is_staff:
                user.is_staff = True
                user.save(update_fields=["is_staff"])

    return build_success_envelope({
        "id": str(user.id),
        "message": "ব্যবহারকারীর তথ্য সফলভাবে আপডেট হয়েছে।"
    }, request=request)


@router.post("/admin/users/{user_id}/force-logout", summary="Admin force-logout all active sessions for a user")
def admin_force_logout_endpoint(request, user_id: str):
    admin_user = check_capability(request, ("users.manage_all", "security.manage_otp_sessions"))
    user = User.objects.filter(id=user_id).first()
    if not user:
        raise NotFoundException(details={"message": "ব্যবহারকারী পাওয়া যায়নি।"})
    if user.is_superuser and not admin_user.is_superuser and user.id != admin_user.id:
        raise ForbiddenException(details={"message": "সুপারইউজার সেশন বাতিল করার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"})
    revoked = _revoke_user_sessions_and_tokens(user.id)
    _log_session_audit(
        request,
        admin_user,
        "USER_FORCE_LOGOUT",
        str(user.id),
        {"user_email": user.email, "revoked_sessions": revoked},
    )
    return build_success_envelope({
        "revoked_sessions": revoked,
        "message": f"'{user.email or user.phone}' এর {revoked} টি সেশন রিভোক (ফোর্স লগআউট) করা হয়েছে।"
    }, request=request)


@router.delete("/admin/users/{user_id}", summary="Admin delete user")
def admin_delete_user_endpoint(request, user_id: str):
    admin_user = check_capability(request, "users.manage_all")
    users_qs = User.objects.filter(id=user_id)
    if not users_qs.exists():
        raise NotFoundException(details={"message": "ব্যবহারকারী পাওয়া যায়নি।"})
    _safe_delete_users(users_qs, acting_admin=admin_user)
    return build_success_envelope({"message": "ব্যবহারকারী মুছে ফেলা হয়েছে।"}, request=request)


