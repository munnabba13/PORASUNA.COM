# -*- coding: utf-8 -*-
"""Shared helpers, auth guards, cross-domain utilities, and Pydantic schemas for users_auth routers."""

import csv
import io
import os
import time
import uuid
import json
import hashlib
from typing import Optional, List, Dict, Any, Iterable, Union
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

def get_client_ip(request) -> str:
    from apps.core_platform.network import get_trusted_client_ip
    return get_trusted_client_ip(request)


def get_client_fingerprint(request) -> str:
    explicit = (
        request.headers.get('X-Device-Fingerprint')
        or request.COOKIES.get('device_fingerprint')
        or ''
    ).strip()
    if explicit and explicit != 'fp_default_fallback_hash':
        return explicit[:64]
    ip = get_client_ip(request)
    ua = (request.META.get('HTTP_USER_AGENT') or '').strip()
    lang = (request.META.get('HTTP_ACCEPT_LANGUAGE') or '').strip()
    digest = hashlib.sha256(f"{ip}|{ua}|{lang}".encode('utf-8')).hexdigest()[:32]
    return f"srv:{digest}"


def get_client_device_name(request) -> str:
    explicit_name = (
        request.headers.get('X-Device-Name')
        or request.META.get('HTTP_X_DEVICE_NAME')
        or ''
    ).strip()
    if explicit_name:
        return explicit_name[:128]
    ua = request.META.get('HTTP_USER_AGENT', 'Browser')
    if 'Mobile' in ua or 'Android' in ua or 'iPhone' in ua:
        return 'Mobile Browser'
    return 'Web Browser (Desktop)'


def _enforce_csrf_if_mutating(request) -> None:
    """Enforces Django CSRF verification on cookie-authenticated mutating HTTP requests."""
    if request.method not in ("GET", "HEAD", "OPTIONS", "TRACE"):
        from django.middleware.csrf import CsrfViewMiddleware

        def _non_exempt_cb(req):
            return None

        csrf_resp = CsrfViewMiddleware(lambda req: None).process_view(request, _non_exempt_cb, (), {})
        if csrf_resp is not None:
            raise ForbiddenException(details={"code": "CSRF_FAILED", "message": "CSRF নিরাপত্তা যাচাই ব্যর্থ হয়েছে।"})


def get_auth_user(request) -> User:
    # 1. Extract explicit Bearer token first (takes precedence over cookies/session)
    # Never accept JWT access_token in URL query parameters or unauthenticated preview headers.
    auth_header = request.headers.get('Authorization', '')
    explicit_token = None
    if auth_header.startswith('Bearer '):
        explicit_token = auth_header.split('Bearer ', 1)[1].strip()

    token = explicit_token or request.COOKIES.get('access_token')
    if token:
        token = token.strip()
        payload = verify_token(token, expected_type="access")
        if payload:
            user_id = payload.get('sub') or payload.get('user_id')
            token_ver = payload.get('ver')
            dev_id = payload.get('device_id')
            sid = payload.get('sid')

            user = User.objects.filter(id=user_id, is_active=True).first() if user_id else None
            if not user:
                if explicit_token:
                    raise UnauthorizedException(details={"message": "অবৈধ বা মেয়াদোত্তীর্ণ অথেনটিকেশন টোকেন।"})
            else:
                effective_ver = get_user_token_version(user.id, user)
                try:
                    parsed_ver = 0 if token_ver is None else int(token_ver)
                except (TypeError, ValueError):
                    parsed_ver = -1

                is_revoked_token = parsed_ver < effective_ver
                is_device_revoked = bool(dev_id and cache.get(f"revoked_dev:{dev_id}"))
                if is_device_revoked:
                    is_revoked_token = True
                if sid:
                    if cache.get(f"revoked_sess:{sid}"):
                        is_revoked_token = True
                    elif not is_revoked_token:
                        try:
                            sid_uuid = uuid.UUID(str(sid))
                            if UserSession.objects.filter(id=sid_uuid, is_revoked=True).exists():
                                is_revoked_token = True
                                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
                        except (ValueError, TypeError):
                            is_revoked_token = True

                if is_device_revoked:
                    raise UnauthorizedException(
                        message="একটি অ্যাকাউন্টে সর্বোচ্চ ২টি ডিভাইসে একসাথে লগইন রাখা যায়। অন্য একটি ডিভাইসে লগইন করায় এই ডিভাইসের সেশন বন্ধ হয়েছে। আবার পড়তে চাইলে পুনরায় লগইন করুন।",
                        details={"code": "DEVICE_REVOKED"},
                    )
                if is_revoked_token:
                    raise UnauthorizedException(
                        message="নিরাপত্তার জন্য আপনার এই লগইন সেশনটি বন্ধ করা হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।",
                        details={"code": "TOKEN_REVOKED"},
                    )

                if not explicit_token:
                    _enforce_csrf_if_mutating(request)

                request.auth_session_id = sid
                request.auth_device_id = dev_id
                return user
        elif explicit_token:
            raise UnauthorizedException(
                message="নিরাপত্তার জন্য আপনার লগইন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।",
                details={"code": "SESSION_EXPIRED"},
            )

    # 2. Django session authentication (e.g. admin portal session when no valid Bearer token was sent)
    if getattr(request, 'user', None) and request.user.is_authenticated:
        if not getattr(request.user, 'is_active', True):
            raise UnauthorizedException(
                message="আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। অনুগ্রহ করে সাপোর্টে যোগাযোগ করুন।",
                details={"code": "ACCOUNT_INACTIVE"},
            )
        _enforce_csrf_if_mutating(request)
        return request.user

    raise UnauthorizedException(
        message="আপনার লাইব্রেরি ও অ্যাকাউন্ট দেখতে অনুগ্রহ করে লগইন করুন।",
        details={"code": "AUTH_REQUIRED"},
    )



def get_optional_auth_user(request) -> Optional[User]:
    """Returns authenticated User if valid Bearer/cookie/session credentials are present, else None."""
    try:
        return get_auth_user(request)
    except PorasunaException:
        return None


def check_admin_permission(request) -> Optional[User]:
    user = get_auth_user(request)
    if not user.is_staff and not user.is_superuser:
        raise ForbiddenException(details={"message": "শুধুমাত্র অ্যাডমিন বা স্টাফ এই অ্যাকশন নিতে পারেন।"})
    return user


def get_user_capabilities(user: User) -> set:
    """Returns effective RBAC capability IDs resolved from all assigned UserRole records."""
    if getattr(user, "is_superuser", False):
        return {c["id"] for c in _CAPABILITY_CATALOG}
    role_ids = list(UserRole.objects.filter(user=user).values_list("role_id", flat=True))
    if not role_ids:
        return set()
    caps_map = _get_role_capabilities_map()
    effective = set()
    for rid in role_ids:
        effective.update(_resolve_role_capabilities(rid, caps_map=caps_map))
    if "orders.manage_all" in effective:
        effective.add("orders.view_order_details")
    if "finance.view_and_refund" in effective:
        effective.add("orders.view_order_details")
    if "users.manage_all" in effective:
        effective.add("users.view_profiles")
    if "ebooks.upload_and_delete" in effective:
        effective.add("ebooks.view_and_edit")
    return effective


def check_capability(request, capability: Union[str, Iterable[str]]) -> User:
    """Ensures caller is an authenticated staff member holding any required RBAC capability (or is_superuser)."""
    user = check_admin_permission(request)
    if user.is_superuser:
        return user
    caps = get_user_capabilities(user)
    required = [capability] if isinstance(capability, str) else list(capability)
    if not any(c in caps for c in required):
        raise ForbiddenException(
            details={
                "code": "INSUFFICIENT_CAPABILITY",
                "message": "এই কাজটি করার জন্য আপনার প্রয়োজনীয় রোল পারমিশন নেই।",
                "required_capability": required[0] if len(required) == 1 else required,
            }
        )
    return user


class LoginSchema(Schema):
    identifier: str
    password: Optional[str] = None
    auth_type: Optional[str] = "PASSWORD"
    otp_challenge_id: Optional[str] = None
    otp_code: Optional[str] = None
    device_fingerprint: Optional[str] = None
    device_name: Optional[str] = None
    device_type: Optional[str] = "WEB"
    turnstile_token: Optional[str] = None
    remember_me: bool = True
    totp_code: Optional[str] = None


class SocialLoginSchema(Schema):
    provider: str  # "google"
    token: str
    device_fingerprint: Optional[str] = None
    device_name: Optional[str] = None
    device_type: Optional[str] = "WEB"


class UpdatePhoneSchema(Schema):
    phone: str


class ForgotPasswordSchema(Schema):
    email: Optional[str] = None
    phone: Optional[str] = None
    identifier: Optional[str] = None


class VerifyResetOTPSchema(Schema):
    email: Optional[str] = None
    phone: Optional[str] = None
    identifier: Optional[str] = None
    otp_code: str


class ResetPasswordSchema(Schema):
    reset_token: str
    new_password: str
    confirm_password: str


class ChangePasswordSchema(Schema):
    current_password: str
    new_password: str
    confirm_password: str


class TOTPVerifyCodeSchema(Schema):
    code: str


class TOTPDisableSchema(Schema):
    password: str
    code: str


class RegisterSchema(Schema):
    first_name: Optional[str] = ""
    last_name: Optional[str] = ""
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    password: str
    curriculum_type: Optional[str] = ""
    grade_level: Optional[str] = ""
    device_fingerprint: Optional[str] = None
    device_name: Optional[str] = None
    device_type: Optional[str] = "WEB"
    otp_challenge_id: Optional[str] = None
    otp_code: Optional[str] = None


class OTPSendSchema(Schema):
    phone: Optional[str] = None
    email: Optional[str] = None
    purpose: Optional[str] = "LOGIN"
    force_channel: Optional[str] = None


class OTPVerifySchema(Schema):
    challenge_id: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    otp_code: Optional[str] = None
    code: Optional[str] = None
    purpose: Optional[str] = None


class DeviceSwapSchema(Schema):
    pending_login_token: str
    target_device_id: Optional[str] = None
    device_id_to_replace: Optional[str] = None
    device_fingerprint: Optional[str] = None
    device_name: Optional[str] = None
    device_type: Optional[str] = None


class UpdateProfileSchema(Schema):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    curriculum_type: Optional[str] = None
    grade_level: Optional[str] = None


class DeleteAccountSchema(Schema):
    password: Optional[str] = None
    confirm_delete: bool = False
    reason: Optional[str] = ""


class RefreshTokenSchema(Schema):
    refresh_token: Optional[str] = None


class LogoutSchema(Schema):
    refresh_token: Optional[str] = None
    device_id: Optional[str] = None
    logout_all: bool = False


class AdminDeviceResetSchema(Schema):
    reason: Optional[str] = "Customer Support Reset"
    otp_verified: Optional[bool] = None
    verification_mode: Optional[str] = None  # "OTP_VERIFIED" | "STAFF_BYPASS"
    otp_challenge_id: Optional[str] = None
    otp_code: Optional[str] = None


class AdminExecuteResetSchema(Schema):
    user_id: Optional[str] = None
    identifier: Optional[str] = None
    reason: str
    verification_mode: Optional[str] = "STAFF_BYPASS"
    otp_verified: Optional[bool] = None
    otp_challenge_id: Optional[str] = None
    otp_code: Optional[str] = None


class AdminResetPolicySchema(Schema):
    allow_staff_reset: Optional[bool] = None
    require_otp_verification: Optional[bool] = None
    monthly_abuse_threshold: Optional[int] = None
    monthly_swap_limit: Optional[int] = None
    require_reason_min_length: Optional[int] = None
    max_devices_per_user: Optional[int] = None


class AdminCreateUserSchema(Schema):
    email: str
    phone: Optional[str] = None
    first_name: Optional[str] = ""
    last_name: Optional[str] = ""
    password: Optional[str] = "P@ssw0rd2026!"
    role: Optional[str] = "STUDENT"
    role_ids: Optional[List[str]] = None
    group_ids: Optional[List[int]] = None
    user_permission_ids: Optional[List[int]] = None
    is_active: bool = True
    is_staff: bool = False
    is_superuser: bool = False
    email_verified: bool = False
    phone_verified: bool = False
    employee_code: Optional[str] = None
    department: Optional[str] = None
    designation: Optional[str] = None


class AdminUpdateUserSchema(Schema):
    email: Optional[str] = None
    phone: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    password: Optional[str] = None
    role: Optional[str] = None
    role_ids: Optional[List[str]] = None
    group_ids: Optional[List[int]] = None
    user_permission_ids: Optional[List[int]] = None
    is_active: Optional[bool] = None
    is_staff: Optional[bool] = None
    is_superuser: Optional[bool] = None
    email_verified: Optional[bool] = None
    phone_verified: Optional[bool] = None
    employee_code: Optional[str] = None
    department: Optional[str] = None
    designation: Optional[str] = None


class AdminBulkUserActionSchema(Schema):
    user_ids: List[str]
    action: str  # "activate", "deactivate", "verify_email", "verify_phone", "make_staff", "remove_staff", "revoke_sessions", "reset_devices", "assign_role", "assign_group", "delete"
    role_id: Optional[str] = None
    group_id: Optional[int] = None
    reason: Optional[str] = None


class AdminOTPSettingsSchema(Schema):
    otp_enabled: Optional[bool] = None
    email_otp_enabled: Optional[bool] = None
    mobile_otp_enabled: Optional[bool] = None
    otp_test_mode_enabled: Optional[bool] = None
    google_login_enabled: Optional[bool] = None
    facebook_login_enabled: Optional[bool] = None
    expiry_seconds: Optional[int] = None
    max_attempts: Optional[int] = None
    rate_limit_max: Optional[int] = None
    rate_limit_window_minutes: Optional[int] = None
    smtp_host: Optional[str] = None
    smtp_port: Optional[int] = None
    smtp_user: Optional[str] = None
    smtp_password: Optional[str] = None
    smtp_from_email: Optional[str] = None
    smtp_use_tls: Optional[bool] = None


class AdminTestOTPSchema(Schema):
    recipient: str
    purpose: Optional[str] = "LOGIN"
    bypass_rate_limit: bool = True
    force_channel: Optional[str] = None


class AdminUpdateOTPSchema(Schema):
    is_consumed: Optional[bool] = None
    attempts_count: Optional[int] = None
    extend_minutes: Optional[int] = None
    expires_at: Optional[str] = None
    reason: Optional[str] = None


class AdminBulkOTPActionSchema(Schema):
    otp_ids: List[str]
    action: str  # "invalidate", "reset_attempts", "delete"


class AdminOTPCleanupSchema(Schema):
    mode: str  # "expired_and_failed", "expired_only", "consumed_older_than_7d", "void_all_pending"


class AdminClearOTPRateLimitSchema(Schema):
    identifier: str


class AdminBulkDeviceActionSchema(Schema):
    device_ids: List[str]
    action: str  # "lock", "unlock", "revoke_sessions", "reset_with_audit", "delete"
    reason: Optional[str] = None


class AdminCreateDeviceSchema(Schema):
    user_id: str
    device_name: str
    device_type: Optional[str] = "WEB"
    device_fingerprint: Optional[str] = None
    slot_number: Optional[int] = None
    ip_address: Optional[str] = "127.0.0.1"
    user_agent: Optional[str] = "Admin Registered Device"
    is_active: bool = True
    force_replace_oldest: bool = False


class AdminUpdateDeviceSchema(Schema):
    device_name: Optional[str] = None
    device_type: Optional[str] = None
    slot_number: Optional[int] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    is_active: Optional[bool] = None
    force: bool = False


class AdminDeviceConflictResolveSchema(Schema):
    user_id: Optional[str] = None
    max_devices: int = 2
    reason: Optional[str] = "Admin Auto-Resolved Device Limit & Slot Conflict"


class AdminBulkSessionRevokeSchema(Schema):
    session_ids: List[str]


class AdminBulkSessionActionSchema(Schema):
    session_ids: List[str]
    action: str  # "revoke", "restore", "extend_7d", "extend_30d", "revoke_user_all", "delete"
    reason: Optional[str] = None


class AdminUpdateSessionSchema(Schema):
    is_revoked: Optional[bool] = None
    expires_at: Optional[str] = None
    extend_days: Optional[int] = None
    ip_address: Optional[str] = None
    reason: Optional[str] = None


class AdminSessionRevokeSchema(Schema):
    bump_user_ver: bool = False
    reason: Optional[str] = None


class AdminSessionExtendSchema(Schema):
    days: int = 30
    reason: Optional[str] = None


class AdminSessionCleanupSchema(Schema):
    mode: str  # "expired_and_revoked", "expired_only", "deduplicate_device", "lock_orphaned"
    older_than_days: Optional[int] = None


class AdminAssignUserRoleSchema(Schema):
    user_id: Optional[str] = None
    user_ids: Optional[List[str]] = None
    role_id: Optional[str] = None
    role_ids: Optional[List[str]] = None


class AdminUpdateUserRoleSchema(Schema):
    role_id: str


class AdminBulkUserRoleActionSchema(Schema):
    action: str  # "revoke" | "assign"
    ids: Optional[List[str]] = None
    user_ids: Optional[List[str]] = None
    role_ids: Optional[List[str]] = None


class AdminCreateStaffProfileSchema(Schema):
    user_id: Optional[str] = None
    create_new_user: bool = False
    email: Optional[str] = None
    phone: Optional[str] = None
    first_name: Optional[str] = ""
    last_name: Optional[str] = ""
    password: Optional[str] = None
    employee_code: Optional[str] = None
    department: str
    designation: str
    is_superuser: bool = False
    is_active: bool = True
    role_ids: Optional[List[str]] = None
    group_ids: Optional[List[int]] = None


class AdminUpdateStaffProfileSchema(Schema):
    employee_code: Optional[str] = None
    department: Optional[str] = None
    designation: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = None
    is_staff: Optional[bool] = None
    is_superuser: Optional[bool] = None
    role_ids: Optional[List[str]] = None
    group_ids: Optional[List[int]] = None


class AdminBulkStaffActionSchema(Schema):
    staff_ids: List[str]
    action: str  # "activate", "deactivate", "change_department", "revoke_sessions", "delete_profiles", "delete_and_demote"
    department: Optional[str] = None


class AdminCreateRoleSchema(Schema):
    id: str
    name: str
    description: Optional[str] = ""
    is_system_role: Optional[bool] = False
    capabilities: Optional[List[str]] = None


class AdminUpdateRoleSchema(Schema):
    name: Optional[str] = None
    description: Optional[str] = None
    is_system_role: Optional[bool] = None
    capabilities: Optional[List[str]] = None


class AdminCloneRoleSchema(Schema):
    id: str
    name: str
    description: Optional[str] = None


class AdminRoleMembersSchema(Schema):
    action: str  # "add" | "remove"
    user_ids: List[str]


class AdminCreateGroupSchema(Schema):
    name: str
    permission_ids: Optional[List[int]] = []


class AdminUpdateGroupSchema(Schema):
    name: Optional[str] = None
    permission_ids: Optional[List[int]] = None


class AdminCloneGroupSchema(Schema):
    name: str


class AdminGroupMembersSchema(Schema):
    action: str  # "add" | "remove"
    user_ids: List[str]


class AdminBulkGroupDeleteSchema(Schema):
    group_ids: List[int]


def _parse_optional_json(request) -> Dict[str, Any]:
    """Safely parses optional JSON request bodies without failing on empty POST bodies."""
    try:
        raw = (getattr(request, "body", b"") or b"").decode("utf-8").strip()
        if not raw:
            return {}
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _log_reset_audit(
    request,
    actor_user: Optional[User],
    action: str,
    resource_id: str,
    payload: Optional[Dict[str, Any]] = None,
) -> None:
    """Records device reset & policy actions into immutable AuditLog."""
    try:
        from apps.core_platform.models import AuditLog
        AuditLog.objects.create(
            actor_user=actor_user,
            action=action,
            resource_type="SupportDeviceResetAudit",
            resource_id=str(resource_id),
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") or "Admin Dashboard")[:500],
            payload=payload or {},
        )
    except Exception:
        pass


def _execute_audited_device_reset(
    request,
    *,
    agent: User,
    target_user: User,
    reason: Optional[str],
    otp_verified: Optional[bool] = None,
    verification_mode: Optional[str] = None,
    otp_challenge_id: Optional[str] = None,
    otp_code: Optional[str] = None,
    enforce_strict_reason: bool = False,
) -> Dict[str, Any]:
    policy = GlobalAuthSetting.get_device_reset_policy()

    if not policy["allow_staff_reset"] and not getattr(agent, "is_superuser", False):
        raise ForbiddenException(
            details={"message": "রিসেট পলিসি অনুযায়ী বর্তমানে শুধুমাত্র সুপারএডমিন ডিভাইস রিসেট অনুমোদন করতে পারবেন।"}
        )

    reason_text = (reason or "").strip() or "Admin 1-Click Support Device Reset"
    if enforce_strict_reason and len(reason_text) < policy["require_reason_min_length"]:
        raise PorasunaException(
            code="REASON_TOO_SHORT",
            message=f"অডিট নিরবচ্ছিন্নতার জন্য অনুগ্রহ করে অন্তত {policy['require_reason_min_length']} অক্ষরের স্পষ্ট কারণ উল্লেখ করুন।",
            status=400,
        )

    verified_at: Optional[datetime] = None
    mode_upper = (verification_mode or "").upper().strip()

    if otp_challenge_id or otp_code:
        if not otp_code:
            raise PorasunaException(
                code="OTP_CODE_REQUIRED",
                message="লাইভ ওটিপি যাচাইয়ের জন্য ৬ সংখ্যার কোড দিন।",
                status=400,
            )
        OTPService.verify_otp(
            challenge_id=otp_challenge_id,
            email=target_user.email if not otp_challenge_id else None,
            phone=target_user.phone if not otp_challenge_id and not target_user.email else None,
            code=otp_code,
        )
        verified_at = datetime.now(timezone.utc)
    elif otp_verified is True or mode_upper == "OTP_VERIFIED":
        verified_at = datetime.now(timezone.utc)

    if policy["require_otp_verification"] and verified_at is None:
        raise PorasunaException(
            code="OTP_VERIFICATION_REQUIRED",
            message="রিসেট পলিসি অনুযায়ী ডিভাইস রিসেটের আগে শিক্ষার্থীর ওটিপি ভেরিফিকেশন সম্পন্ন করা আবশ্যক।",
            status=400,
        )

    client_ip = _normalize_ip_address(get_client_ip(request))
    client_ua = (request.META.get('HTTP_USER_AGENT', 'Support Admin Portal') or 'Support Admin Portal')[:500]

    res = DeviceService.admin_reset_devices(
        user=target_user,
        agent=agent,
        reason=reason_text,
        ip=client_ip,
        user_agent=client_ua,
        otp_verified_at=verified_at,
    )
    _log_reset_audit(
        request,
        agent,
        "DEVICE_RESET_EXECUTED",
        res.get("audit_id", target_user.id),
        {
            "target_user_id": str(target_user.id),
            "target_user_email": target_user.email,
            "cleared_devices": res.get("cleared_devices", 0),
            "revoked_sessions": res.get("revoked_sessions", 0),
            "verification_mode": "OTP_VERIFIED" if verified_at else "STAFF_BYPASS",
            "reason": reason_text,
        },
    )
    return res


def _log_session_audit(
    request,
    actor_user: Optional[User],
    action: str,
    resource_id: str,
    payload: Optional[Dict[str, Any]] = None,
) -> None:
    """Records immutable session admin action into AuditLog."""
    try:
        from apps.core_platform.models import AuditLog
        AuditLog.objects.create(
            actor_user=actor_user,
            action=action,
            resource_type="UserSession",
            resource_id=str(resource_id),
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") or "Admin Dashboard")[:500],
            payload=payload or {},
        )
    except Exception:
        pass


def _revoke_user_sessions_and_tokens(user_id: uuid.UUID) -> int:
    """Revokes all active sessions and increments durable JWT version for immediate logout."""
    qs = UserSession.objects.filter(user_id=user_id, is_revoked=False)
    sids = list(qs.values_list("id", flat=True))
    revoked = qs.update(is_revoked=True)
    for sid in sids:
        cache.set(f"revoked_sess:{sid}", True, timeout=86400)
    bump_user_token_version(user_id)
    return revoked


def _classify_otp_status(rec: OTPVerification, now: datetime, max_attempts: int = 3) -> str:
    if rec.attempts_count >= max_attempts:
        return "FAILED"
    if rec.is_consumed:
        return "VERIFIED"
    if rec.expires_at < now:
        return "EXPIRED"
    return "PENDING"


def _get_max_devices_per_user() -> int:
    return GlobalAuthSetting.get_device_reset_policy()["max_devices_per_user"]


def _normalize_ip_address(raw_ip: Optional[str], fallback: str = "127.0.0.1") -> str:
    """Validates an IPv4/IPv6 string for GenericIPAddressField or returns fallback."""
    import ipaddress
    candidate = (raw_ip or "").strip()
    if not candidate:
        return fallback
    try:
        ipaddress.ip_address(candidate)
        return candidate
    except ValueError:
        return fallback


def _parse_valid_uuids(raw_ids: List[str]) -> List[uuid.UUID]:
    parsed: List[uuid.UUID] = []
    for raw in raw_ids or []:
        try:
            parsed.append(uuid.UUID(str(raw).strip()))
        except (ValueError, TypeError, AttributeError):
            continue
    return parsed


def _parse_session_uuid(session_id: str) -> uuid.UUID:
    try:
        return uuid.UUID(str(session_id).strip())
    except (ValueError, TypeError, AttributeError):
        raise NotFoundException(details={"message": "অবৈধ সেশন আইডি। সেশন পাওয়া যায়নি।"})


_CAPABILITY_CATALOG = [
    {"id": "users.view_profiles", "label": "ইউজার প্রোফাইল দেখা", "module": "Users & Access"},
    {"id": "users.manage_all", "label": "ইউজার তৈরি, এডিট ও ডিলিট", "module": "Users & Access"},
    {"id": "roles.assign_and_manage", "label": "রোল ও গ্রুপ পারমিশন নিয়ন্ত্রণ", "module": "Users & Access"},
    {"id": "security.request_device_unlock", "label": "ডিভাইস স্লট দেখা ও আনলক অনুরোধ", "module": "DRM Security"},
    {"id": "security.reset_device_lock", "label": "১-ক্লিক ডিভাইস রিসেট ও অডিট", "module": "DRM Security"},
    {"id": "security.manage_otp_sessions", "label": "OTP ও লাইভ JWT সেশন নিয়ন্ত্রণ", "module": "DRM Security"},
    {"id": "ebooks.view_and_edit", "label": "ই-বুক, লেখক ও ক্যাটাগরি সম্পাদনা", "module": "E-Books"},
    {"id": "ebooks.upload_and_delete", "label": "ই-বুক PDF আপলোড ও স্টোরেজ", "module": "E-Books"},
    {"id": "orders.view_order_details", "label": "অর্ডার ও পেমেন্ট ইতিহাস দেখা", "module": "Commerce"},
    {"id": "orders.manage_all", "label": "অর্ডার ও কুপন পরিচালনা", "module": "Commerce"},
    {"id": "finance.view_and_refund", "label": "ফাইন্যান্স ও রিফান্ড অনুমোদন", "module": "Commerce"},
    {"id": "reports.view_analytics", "label": "প্ল্যাটফর্ম অ্যানালিটিক্স ও রিপোর্ট", "module": "Platform"},
    {"id": "settings.system_configuration", "label": "গ্লোবাল সিস্টেম কনফিগারেশন", "module": "Platform"},
    {"id": "store.browse_catalog", "label": "ই-বুক স্টোর ও প্রিভিউ ব্রাউজ", "module": "Customer Portal"},
    {"id": "orders.create_checkout", "label": "অর্ডার চেকআউট ও পেমেন্ট", "module": "Customer Portal"},
    {"id": "reader.access_entitled_books", "label": "এনটাইটেল্ড ই-বুক রিডার অ্যাক্সেস", "module": "Customer Portal"},
    {"id": "profile.manage_own_devices", "label": "নিজস্ব ডিভাইস ডিসকানেক্ট", "module": "Customer Portal"},
]


_DEFAULT_ROLE_CAPABILITIES = {
    "SUPER_ADMIN": [
        "users.manage_all", "roles.assign_and_manage", "security.reset_device_lock",
        "security.manage_otp_sessions", "ebooks.upload_and_delete", "ebooks.view_and_edit",
        "orders.manage_all", "finance.view_and_refund", "reports.view_analytics",
        "settings.system_configuration",
    ],
    "SUPERADMIN": [
        "users.manage_all", "roles.assign_and_manage", "security.reset_device_lock",
        "security.manage_otp_sessions", "ebooks.upload_and_delete", "ebooks.view_and_edit",
        "orders.manage_all", "finance.view_and_refund", "reports.view_analytics",
        "settings.system_configuration",
    ],
    "ADMIN": [
        "users.view_profiles", "users.manage_all", "security.reset_device_lock",
        "security.manage_otp_sessions", "ebooks.view_and_edit", "orders.manage_all",
        "reports.view_analytics",
    ],
    "SUPPORT": [
        "users.view_profiles", "security.request_device_unlock", "security.reset_device_lock",
        "orders.view_order_details",
    ],
    "SUPPORT_AGENT": [
        "users.view_profiles", "security.request_device_unlock", "security.reset_device_lock",
        "orders.view_order_details",
    ],
    "STAFF": [
        "users.view_profiles", "security.request_device_unlock", "orders.view_order_details",
        "reports.view_analytics",
    ],
    "CUSTOMER": [
        "store.browse_catalog", "orders.create_checkout",
        "reader.access_entitled_books", "profile.manage_own_devices",
    ],
}


_CORE_PROTECTED_ROLES = {"SUPER_ADMIN", "SUPERADMIN", "ADMIN", "SUPPORT", "SUPPORT_AGENT", "CUSTOMER"}


def _get_role_capabilities_map() -> Dict[str, List[str]]:
    raw = GlobalAuthSetting.get_setting("role_capabilities", {})
    cfg = raw if isinstance(raw, dict) else {}
    merged = {k: list(v) for k, v in _DEFAULT_ROLE_CAPABILITIES.items()}
    for rk, rv in cfg.items():
        if isinstance(rv, list):
            merged[str(rk).upper().strip()] = [str(x).strip() for x in rv if str(x).strip()]
    return merged


def _save_role_capabilities(role_id: str, capabilities: List[str]) -> List[str]:
    raw = GlobalAuthSetting.get_setting("role_capabilities", {})
    cfg = dict(raw) if isinstance(raw, dict) else {}
    clean_caps = list(dict.fromkeys(str(c).strip() for c in capabilities if str(c).strip()))
    cfg[role_id.upper().strip()] = clean_caps
    GlobalAuthSetting.set_setting(
        key="role_capabilities",
        value=cfg,
        description="Dynamic granular capabilities matrix per System Role",
    )
    return clean_caps


def _resolve_role_capabilities(role_id: str, caps_map: Optional[Dict[str, List[str]]] = None) -> List[str]:
    """Return consistent effective capabilities for any system or custom role."""
    rid = (role_id or "").upper().strip()
    resolved_map = caps_map if caps_map is not None else _get_role_capabilities_map()
    caps = resolved_map.get(rid)
    if caps is None and rid:
        return [f"{rid.lower()}.access_portal", f"{rid.lower()}.view_content"]
    return list(caps or [])


_PRIVILEGED_ADMIN_ROLES = {"SUPER_ADMIN", "SUPERADMIN", "ADMIN"}


_STAFF_PANEL_ROLES = {"ADMIN", "SUPPORT", "SUPPORT_AGENT", "STAFF"}


_CUSTOMER_ROLES = {"CUSTOMER", "STUDENT"}


_SUPERADMIN_ROLES = {"SUPER_ADMIN", "SUPERADMIN"}


def _ensure_role_mutation_authorized(
    acting_admin,
    role_ids,
    target_user=None,
    operation="assign",
):
    """Raise ForbiddenException if acting_admin lacks privilege for the role mutation."""
    if acting_admin.is_superuser:
        return
    for rid in role_ids:
        if (rid or "").upper().strip() in _SUPERADMIN_ROLES:
            raise ForbiddenException(details={
                "message": f"সুপারঅ্যাডমিন ভূমিকা {operation} করার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"
            })
    if target_user and target_user.is_superuser and target_user.id != acting_admin.id:
        raise ForbiddenException(details={
            "message": "অন্য সুপারইউজারের ভূমিকা পরিবর্তন করার অনুমতি শুধুমাত্র সুপারইউজারদের রয়েছে।"
        })


def _ensure_system_role_edit_authorized(admin_user, role_id):
    """Raise ForbiddenException if non-superuser tries to edit a privileged system role."""
    if admin_user.is_superuser:
        return
    if (role_id or "").upper().strip() in _SUPERADMIN_ROLES:
        raise ForbiddenException(details={
            "message": "সুপারঅ্যাডমিন সিস্টেম রোল শুধুমাত্র সুপারইউজার সম্পাদনা করতে পারবেন।"
        })


def _sync_user_flags_from_roles(user, added_roles=None, removed_roles=None):
    """
    Keep user.is_staff and user.is_superuser consistent with assigned UserRole rows.
    Call after any UserRole create/delete within an atomic block.
    """
    added = {(r or "").upper().strip() for r in (added_roles or [])}
    removed = {(r or "").upper().strip() for r in (removed_roles or [])}

    update_fields = []

    # Promote flags based on newly added roles
    if added & _SUPERADMIN_ROLES and not user.is_superuser:
        user.is_superuser = True
        user.is_staff = True
        update_fields = ["is_superuser", "is_staff"]
    elif added & (_PRIVILEGED_ADMIN_ROLES | _STAFF_PANEL_ROLES) and not user.is_staff:
        user.is_staff = True
        update_fields = ["is_staff"]

    # Demote flags only if no remaining privileged roles exist
    if removed and not update_fields:
        remaining = set(user.user_roles.values_list("role_id", flat=True)) - removed
        remaining_upper = {r.upper().strip() for r in remaining}
        if user.is_superuser and not (remaining_upper & _SUPERADMIN_ROLES):
            # Only demote superuser if another superuser exists (safety net)
            other_su = User.objects.filter(
                is_superuser=True, is_active=True
            ).exclude(id=user.id).exists()
            if other_su:
                user.is_superuser = False
                update_fields.append("is_superuser")
        if user.is_staff and not (remaining_upper & (_PRIVILEGED_ADMIN_ROLES | _STAFF_PANEL_ROLES)):
            user.is_staff = False
            if "is_staff" not in update_fields:
                update_fields.append("is_staff")

    if update_fields:
        user.save(update_fields=list(dict.fromkeys(update_fields)))


def _can_revoke_user_role(ur: UserRole, acting_admin: Optional[User]) -> Optional[str]:
    """Return error message if revoking this UserRole violates safety guardrails, else None."""
    rid = (ur.role_id or "").upper().strip()
    if acting_admin and ur.user_id == acting_admin.id and rid in _PRIVILEGED_ADMIN_ROLES:
        return "নিরাপত্তার স্বার্থে আপনি নিজের অ্যাডমিন/সুপারঅ্যাডমিন ভূমিকা প্রত্যাহার করতে পারবেন না।"
    if rid in {"SUPER_ADMIN", "SUPERADMIN"}:
        remaining = UserRole.objects.filter(role_id__in=["SUPER_ADMIN", "SUPERADMIN"]).exclude(id=ur.id).count()
        if remaining == 0:
            return "প্ল্যাটফর্মের সর্বশেষ সুপারঅ্যাডমিন ভূমিকা প্রত্যাহার করা যাবে না।"
    return None



__all__ = ['AdminAssignUserRoleSchema', 'AdminBulkDeviceActionSchema', 'AdminBulkGroupDeleteSchema', 'AdminBulkOTPActionSchema', 'AdminBulkSessionActionSchema', 'AdminBulkSessionRevokeSchema', 'AdminBulkStaffActionSchema', 'AdminBulkUserActionSchema', 'AdminBulkUserRoleActionSchema', 'AdminClearOTPRateLimitSchema', 'AdminCloneGroupSchema', 'AdminCloneRoleSchema', 'AdminCreateDeviceSchema', 'AdminCreateGroupSchema', 'AdminCreateRoleSchema', 'AdminCreateStaffProfileSchema', 'AdminCreateUserSchema', 'AdminDeviceConflictResolveSchema', 'AdminDeviceResetSchema', 'AdminExecuteResetSchema', 'AdminGroupMembersSchema', 'AdminOTPCleanupSchema', 'AdminOTPSettingsSchema', 'AdminResetPolicySchema', 'AdminRoleMembersSchema', 'AdminSessionCleanupSchema', 'AdminSessionExtendSchema', 'AdminSessionRevokeSchema', 'AdminTestOTPSchema', 'AdminUpdateDeviceSchema', 'AdminUpdateGroupSchema', 'AdminUpdateOTPSchema', 'AdminUpdateRoleSchema', 'AdminUpdateSessionSchema', 'AdminUpdateStaffProfileSchema', 'AdminUpdateUserRoleSchema', 'AdminUpdateUserSchema', 'Any', 'AuthService', 'ChangePasswordSchema', 'Concat', 'DeviceLimitExceededException', 'DeviceService', 'DeviceSwapSchema', 'Dict', 'Field', 'ForbiddenException', 'ForgotPasswordSchema', 'GlobalAuthSetting', 'Group', 'HttpResponse', 'InvalidCredentialsException', 'Iterable', 'JsonResponse', 'List', 'LoginSchema', 'LogoutSchema', 'NotFoundException', 'OTPSendSchema', 'OTPService', 'OTPVerification', 'OTPVerifySchema', 'Optional', 'PasswordResetService', 'Permission', 'PorasunaException', 'RateLimitExceededException', 'RefreshTokenSchema', 'RegisterSchema', 'ResetPasswordSchema', 'Role', 'Router', 'Schema', 'SocialLoginSchema', 'StaffProfile', 'SupportDeviceResetAudit', 'TOTPDisableSchema', 'TOTPVerifyCodeSchema', 'UnauthorizedException', 'Union', 'UpdatePhoneSchema', 'UpdateProfileSchema', 'DeleteAccountSchema', 'User', 'UserDevice', 'UserRole', 'UserSession', 'VerifyResetOTPSchema', '_CAPABILITY_CATALOG', '_CORE_PROTECTED_ROLES', '_CUSTOMER_ROLES', '_DEFAULT_ROLE_CAPABILITIES', '_PRIVILEGED_ADMIN_ROLES', '_STAFF_PANEL_ROLES', '_SUPERADMIN_ROLES', '_can_revoke_user_role', '_classify_otp_status', '_enforce_csrf_if_mutating', '_ensure_role_mutation_authorized', '_ensure_system_role_edit_authorized', '_execute_audited_device_reset', '_get_max_devices_per_user', '_get_role_capabilities_map', '_log_reset_audit', '_log_session_audit', '_normalize_ip_address', '_parse_optional_json', '_parse_session_uuid', '_parse_valid_uuids', '_resolve_role_capabilities', '_revoke_user_sessions_and_tokens', '_save_role_capabilities', '_sync_user_flags_from_roles', 'build_error_envelope', 'build_success_envelope', 'bump_user_token_version', 'cache', 'check_admin_permission', 'check_capability', 'csv', 'datetime', 'dj_timezone', 'get_auth_user', 'get_client_device_name', 'get_client_fingerprint', 'get_client_ip', 'get_optional_auth_user', 'get_user_capabilities', 'get_user_token_version', 'hashlib', 'io', 'json', 'make_password', 'models', 'os', 'sign_payload', 'time', 'timedelta', 'timezone', 'transaction', 'uuid', 'validate_registration_email', 'validate_registration_password', 'verify_token']
