# -*- coding: utf-8 -*-
"""Customer Authentication, OTP, Password Recovery, Session & 2FA Endpoints"""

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
    parse_allowed_google_client_ids,
    validate_registration_email,
    validate_registration_password,
)

from apps.users_auth.routers.shared import *  # noqa: F401, F403

router = Router()


@router.post("/auth/register", summary="Register new customer with Argon2id hash")
def register_endpoint(request, payload: RegisterSchema):
    client_ip = get_client_ip(request)
    client_ua = request.META.get('HTTP_USER_AGENT', 'Browser')
    client_fp = payload.device_fingerprint or get_client_fingerprint(request)
    client_dev_name = payload.device_name or get_client_device_name(request)

    first_name = payload.first_name
    last_name = payload.last_name or ""
    if not first_name and payload.full_name:
        parts = payload.full_name.strip().split(" ", 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ""
    if not first_name:
        first_name = "User"

    res = AuthService.register(
        first_name=first_name,
        last_name=last_name,
        email=payload.email,
        phone=payload.phone,
        password=payload.password,
        curriculum_type=payload.curriculum_type or "",
        grade_level=payload.grade_level or "",
        device_fingerprint=client_fp,
        device_name=client_dev_name,
        device_type=payload.device_type or "WEB",
        user_agent=client_ua,
        ip_address=client_ip
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/login", summary="Customer Login with Smart 2-Device Lock (409 Guard)")
def login_endpoint(request, payload: LoginSchema):
    client_ip = get_client_ip(request)
    client_ua = request.META.get('HTTP_USER_AGENT', 'Browser')
    client_fp = payload.device_fingerprint or get_client_fingerprint(request)
    client_dev_name = payload.device_name or get_client_device_name(request)

    try:
        res = AuthService.login(
            identifier=payload.identifier,
            password=payload.password,
            fingerprint=client_fp,
            device_name=client_dev_name,
            device_type=payload.device_type or "WEB",
            user_agent=client_ua,
            ip_address=client_ip,
            otp_challenge_id=payload.otp_challenge_id,
            otp_code=payload.otp_code,
            turnstile_token=payload.turnstile_token or request.headers.get("X-Turnstile-Token"),
            remember_me=payload.remember_me,
            totp_code=payload.totp_code,
        )
        return build_success_envelope(res, request=request)
    except DeviceLimitExceededException as exc:
        details = exc.details or {}
        return JsonResponse({
            "success": False,
            "error": {
                "code": "DEVICE_LIMIT_EXCEEDED",
                "message": "ইতিমধ্যে ২টি ডিভাইসে লগইন করা আছে। এই ডিভাইসে লগইন করতে পুরোনো যেকোনো ১টি ডিভাইস লগআউট করুন।",
                "status": 409,
                "details": details
            }
        }, status=409)


@router.get("/auth/social/config", summary="Get public Google & Facebook OAuth configuration")
def social_config_endpoint(request):
    import os
    from django.conf import settings as django_settings

    raw_google_ids = (
        getattr(django_settings, "GOOGLE_OAUTH_CLIENT_ID", "")
        or os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")
        or os.environ.get("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "")
    ).strip()
    google_client_ids = parse_allowed_google_client_ids(raw_google_ids)
    google_id = google_client_ids[0] if google_client_ids else ""
    fb_id = (
        getattr(django_settings, "FACEBOOK_APP_ID", "")
        or os.environ.get("FACEBOOK_APP_ID", "")
        or os.environ.get("NEXT_PUBLIC_FACEBOOK_APP_ID", "")
    ).strip()
    return build_success_envelope(
        {
            "google_login_enabled": GlobalAuthSetting.is_google_login_enabled(),
            "facebook_login_enabled": GlobalAuthSetting.is_facebook_login_enabled(),
            "google_enabled": bool(google_id) and GlobalAuthSetting.is_google_login_enabled(),
            "google_client_id": google_id,
            "google_client_ids": google_client_ids,
            "facebook_enabled": bool(fb_id) and GlobalAuthSetting.is_facebook_login_enabled(),
            "facebook_app_id": fb_id,
        },
        request=request,
    )


@router.post("/auth/social/login", summary="Login or Register via Google or Facebook OAuth")
def social_login_endpoint(request, payload: SocialLoginSchema):
    client_ip = get_client_ip(request)
    client_ua = request.META.get('HTTP_USER_AGENT', 'Browser')
    client_fp = payload.device_fingerprint or get_client_fingerprint(request)
    client_dev_name = payload.device_name or get_client_device_name(request)

    try:
        res = AuthService.social_login(
            provider=payload.provider,
            token=payload.token,
            fingerprint=client_fp,
            device_name=client_dev_name,
            device_type=payload.device_type or "WEB",
            user_agent=client_ua,
            ip_address=client_ip,
        )
        return build_success_envelope(res, request=request)
    except DeviceLimitExceededException as exc:
        details = exc.details or {}
        return JsonResponse({
            "success": False,
            "error": {
                "code": "DEVICE_LIMIT_EXCEEDED",
                "message": "ইতিমধ্যে ২টি ডিভাইসে লগইন করা আছে। এই ডিভাইসে লগইন করতে পুরোনো যেকোনো ১টি ডিভাইস লগআউট করুন।",
                "status": 409,
                "details": details
            }
        }, status=409)


@router.post("/auth/device-challenge/swap", summary="Swap an existing active device with pending device")
@router.post("/auth/device/swap", summary="Alias for Device Swap")
def device_swap_endpoint(request, payload: DeviceSwapSchema):
    replace_device_id = payload.device_id_to_replace or payload.target_device_id
    if not replace_device_id:
        raise PorasunaException(
            code="BAD_REQUEST",
            message="target_device_id or device_id_to_replace is required"
        )
    client_ip = get_client_ip(request)
    client_ua = request.META.get('HTTP_USER_AGENT', 'Browser')
    client_fp = payload.device_fingerprint or get_client_fingerprint(request)
    client_dev_name = payload.device_name or get_client_device_name(request)

    res = DeviceService.swap_device(
        pending_token=payload.pending_login_token,
        device_id_to_replace=replace_device_id,
        new_fingerprint=client_fp,
        new_name=client_dev_name,
        user_agent=client_ua,
        ip=client_ip,
        device_type=payload.device_type,
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/otp/send", summary="Send 6-digit OTP challenge")
@router.post("/auth/otp/request", summary="Alias for Send OTP")
def send_otp_endpoint(request, payload: OTPSendSchema):
    client_ip = get_client_ip(request)
    req_ch = (payload.force_channel or "").upper().strip()
    safe_force_ch = req_ch if req_ch in {"EMAIL", "SMS"} else None
    res = OTPService.send_otp(
        phone=payload.phone,
        email=payload.email,
        purpose=payload.purpose or "LOGIN",
        ip_address=client_ip,
        force_channel=safe_force_ch,
    )
    return build_success_envelope(res, request=request)


@router.get("/auth/otp/status", summary="Get public OTP system enabled/channel status")
def public_otp_status_endpoint(request):
    from django.conf import settings as django_settings
    policy = GlobalAuthSetting.get_otp_policy()
    site_key = (getattr(django_settings, "TURNSTILE_SITE_KEY", "") or os.environ.get("TURNSTILE_SITE_KEY", "") or "").strip()
    secret_key = (getattr(django_settings, "TURNSTILE_SECRET_KEY", "") or os.environ.get("TURNSTILE_SECRET_KEY", "") or "").strip()
    return build_success_envelope(
        {
            "otp_enabled": policy["otp_enabled"],
            "email_otp_enabled": policy["email_otp_enabled"],
            "mobile_otp_enabled": policy["mobile_otp_enabled"],
            "otp_test_mode_enabled": policy["otp_test_mode_enabled"],
            "turnstile_enabled": bool(site_key and secret_key),
            "turnstile_site_key": site_key if secret_key else "",
        },
        request=request,
    )


@router.post("/auth/otp/verify", summary="Verify OTP code challenge")
def verify_otp_endpoint(request, payload: OTPVerifySchema):
    code_val = payload.otp_code or payload.code
    effective_purpose = payload.purpose
    if not payload.challenge_id and not effective_purpose:
        effective_purpose = "LOGIN"
    res = OTPService.verify_otp(
        phone=payload.phone,
        email=payload.email,
        code=code_val,
        purpose=effective_purpose,
        challenge_id=payload.challenge_id
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/forgot-password", summary="Request password reset Email or SMS OTP")
def forgot_password_endpoint(request, payload: ForgotPasswordSchema):
    client_ip = get_client_ip(request)
    res = PasswordResetService.request_reset_otp(
        email=payload.email,
        ip_address=client_ip,
        phone=payload.phone,
        identifier=payload.identifier,
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/verify-reset-otp", summary="Verify 6-digit password reset OTP")
def verify_reset_otp_endpoint(request, payload: VerifyResetOTPSchema):
    res = PasswordResetService.verify_reset_otp(
        email=payload.email,
        otp_code=payload.otp_code,
        phone=payload.phone,
        identifier=payload.identifier,
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/resend-reset-otp", summary="Resend 6-digit password reset OTP with cooldown")
def resend_reset_otp_endpoint(request, payload: ForgotPasswordSchema):
    client_ip = get_client_ip(request)
    res = PasswordResetService.resend_reset_otp(
        email=payload.email,
        ip_address=client_ip,
        phone=payload.phone,
        identifier=payload.identifier,
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/reset-password", summary="Set new password using single-use reset authorization token")
def reset_password_endpoint(request, payload: ResetPasswordSchema):
    res = PasswordResetService.reset_password(
        reset_token=payload.reset_token,
        new_password=payload.new_password,
        confirm_password=payload.confirm_password,
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/refresh", summary="Rotate JWT Access & Refresh Tokens")
def refresh_token_endpoint(request):
    client_ip = get_client_ip(request)
    client_ua = request.META.get('HTTP_USER_AGENT', 'Browser')
    body_data = _parse_optional_json(request)
    raw_refresh = body_data.get("refresh_token") or request.COOKIES.get("refresh_token")
    res = AuthService.refresh_token(
        refresh_token_str=raw_refresh or "",
        ip_address=client_ip,
        user_agent=client_ua
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/logout", summary="Logout and revoke active session")
def logout_endpoint(request):
    from django.contrib.auth import logout as django_logout

    try:
        user = get_auth_user(request)
    except Exception:
        user = None

    body_data = _parse_optional_json(request)
    refresh_tok = body_data.get("refresh_token") or request.COOKIES.get("refresh_token")
    dev_id = body_data.get("device_id")
    logout_all = bool(body_data.get("logout_all", False))
    sess_id = getattr(request, "auth_session_id", None)

    res = AuthService.logout(
        user=user,
        refresh_token_str=refresh_tok,
        device_id=dev_id,
        session_id=sess_id,
        logout_all=logout_all,
    )

    if (
        getattr(request, "user", None)
        and request.user.is_authenticated
        and (user is None or str(request.user.pk) == str(user.pk))
    ):
        try:
            django_logout(request)
        except Exception:
            pass

    response = JsonResponse(build_success_envelope(res, request=request))
    for cookie_name in ("sessionid", "access_token", "refresh_token", "porasuna_session"):
        if cookie_name in request.COOKIES:
            response.delete_cookie(cookie_name, path="/")
    return response


@router.post("/auth/me/phone", summary="Update authenticated user's mobile phone number")
def update_my_phone_endpoint(request, payload: UpdatePhoneSchema):
    from apps.users_auth.services import normalize_phone

    user = get_auth_user(request)
    norm_phone = normalize_phone(payload.phone)
    if User.objects.filter(phone=norm_phone).exclude(id=user.id).exists():
        raise PorasunaException(
            code="PHONE_ALREADY_EXISTS",
            message="এই মোবাইল নম্বরটি ইতোমধ্যে অন্য অ্যাকাউন্টে ব্যবহৃত হচ্ছে।",
            status=400,
        )
    user.phone = norm_phone
    user.save(update_fields=["phone"])
    roles = list(user.user_roles.values_list("role_id", flat=True))
    return build_success_envelope(
        {
            "id": str(user.id),
            "email": user.email,
            "phone": user.phone,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "roles": roles,
            "is_staff": user.is_staff,
            "is_superuser": user.is_superuser,
            "message": "মোবাইল নম্বর সফলভাবে আপডেট হয়েছে।",
        },
        request=request,
    )


def _serialize_user_profile(user: User) -> Dict[str, Any]:
    roles = list(user.user_roles.values_list('role_id', flat=True))
    reader_preferences = {}
    try:
        from apps.ebooks.models import UserReaderPreference
        pref = UserReaderPreference.objects.filter(user=user).first()
        if pref and isinstance(pref.preferences, dict):
            reader_preferences = pref.preferences
    except Exception:
        pass
    return {
        "id": str(user.id),
        "email": user.email,
        "phone": user.phone or "",
        "first_name": user.first_name,
        "last_name": user.last_name,
        "full_name": user.get_full_name(),
        "roles": roles,
        "is_staff": user.is_staff,
        "is_superuser": user.is_superuser,
        "is_active": user.is_active,
        "email_verified": user.email_verified,
        "phone_verified": user.phone_verified,
        "curriculum_type": getattr(user, "curriculum_type", ""),
        "grade_level": getattr(user, "grade_level", ""),
        "totp_enabled": bool(getattr(user, "totp_enabled", False)),
        "reader_preferences": reader_preferences,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


@router.get("/auth/me", summary="Get current authenticated user profile")
def me_endpoint(request):
    user = get_auth_user(request)
    return build_success_envelope(_serialize_user_profile(user), request=request)


@router.patch("/auth/me", summary="Update current authenticated user profile")
def update_me_endpoint(request, payload: UpdateProfileSchema):
    user = get_auth_user(request)
    updated_user = AuthService.update_profile(
        user=user,
        first_name=payload.first_name,
        last_name=payload.last_name,
        curriculum_type=payload.curriculum_type,
        grade_level=payload.grade_level,
        ip_address=get_client_ip(request),
        user_agent=request.META.get("HTTP_USER_AGENT", "Browser"),
    )
    return build_success_envelope(_serialize_user_profile(updated_user), request=request)


@router.delete("/auth/me", summary="Self-delete and anonymize current customer account")
def delete_me_endpoint(request, payload: DeleteAccountSchema):
    user = get_auth_user(request)
    res = AuthService.delete_own_account(
        user=user,
        password=payload.password,
        confirm_delete=payload.confirm_delete,
        reason=payload.reason or "",
        ip_address=get_client_ip(request),
        user_agent=request.META.get("HTTP_USER_AGENT", "Browser"),
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/change-password", summary="Change password for authenticated user & revoke other sessions")
def change_password_endpoint(request, payload: ChangePasswordSchema):
    user = get_auth_user(request)
    client_ip = get_client_ip(request)
    res = AuthService.change_password(
        user=user,
        current_password=payload.current_password,
        new_password=payload.new_password,
        confirm_password=payload.confirm_password,
        current_session_id=getattr(request, "auth_session_id", None),
        current_device_id=getattr(request, "auth_device_id", None),
        ip_address=client_ip,
    )
    return build_success_envelope(res, request=request)


@router.get("/auth/sessions", summary="List active sessions for current authenticated user")
def list_my_sessions_endpoint(request):
    user = get_auth_user(request)
    sessions = AuthService.list_user_sessions(
        user=user,
        current_session_id=getattr(request, "auth_session_id", None),
    )
    return build_success_envelope({"sessions": sessions}, request=request)


@router.delete("/auth/sessions/{session_id}", summary="Revoke a specific active session of current user")
def revoke_my_session_endpoint(request, session_id: str):
    user = get_auth_user(request)
    res = AuthService.logout(user=user, session_id=session_id)
    return build_success_envelope(res, request=request)


@router.post("/auth/logout-others", summary="Revoke all other active sessions except current session")
def logout_other_sessions_endpoint(request):
    user = get_auth_user(request)
    res = AuthService.revoke_other_sessions(
        user=user,
        current_session_id=getattr(request, "auth_session_id", None),
    )
    return build_success_envelope(res, request=request)


@router.post("/auth/2fa/setup", summary="Generate TOTP 2FA secret & URI for staff user")
def setup_totp_endpoint(request):
    user = get_auth_user(request)
    res = AuthService.setup_totp(user)
    return build_success_envelope(res, request=request)


@router.post("/auth/2fa/enable", summary="Verify TOTP code and enable 2FA")
def enable_totp_endpoint(request, payload: TOTPVerifyCodeSchema):
    user = get_auth_user(request)
    res = AuthService.enable_totp(user, payload.code)
    return build_success_envelope(res, request=request)


@router.post("/auth/2fa/disable", summary="Disable TOTP 2FA after password & code verification")
def disable_totp_endpoint(request, payload: TOTPDisableSchema):
    user = get_auth_user(request)
    res = AuthService.disable_totp(user, payload.password, payload.code)
    return build_success_envelope(res, request=request)


@router.get("/auth/devices", summary="Customer list active devices")
def customer_list_devices_endpoint(request):
    user = get_auth_user(request)
    current_dev_id = getattr(request, "auth_device_id", None)
    devices = DeviceService.list_user_devices(user, current_device_id=current_dev_id)
    max_slots = GlobalAuthSetting.get_device_reset_policy()["max_devices_per_user"]
    return build_success_envelope(
        {"devices": devices, "max_slots": max_slots, "is_exempt": DeviceService.is_user_exempt(user)},
        request=request,
    )


@router.delete("/auth/devices/{device_id}", summary="Customer voluntarily disconnect an active device")
def customer_disconnect_device_endpoint(request, device_id: str):
    user = get_auth_user(request)
    res = DeviceService.disconnect_device(user, device_id)
    return build_success_envelope(res, request=request)


