# -*- coding: utf-8 -*-
"""
apps/users_auth/services.py
Identity & Access Management Core Services for PORASUNA:
- Customer Authentication & Registration (Argon2id Hasher)
- OTP Service (Rate Limiting max 3/15 min, 180s Challenge Life, 3-try Lockout)
- Smart 2-Device Lock (Redis Lock + Max 2 Concurrent Active Devices)
- Atomic Device Slot Swap Challenge
- Customer Voluntary Device Disconnection
- Admin 1-Click Device Reset with Immutable SupportDeviceResetAudit
"""

import uuid
import re
import hmac
import secrets
import time
import hashlib
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, Tuple, Dict, Any, List
from contextlib import contextmanager

from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email as django_validate_email
from django.db import IntegrityError, transaction
from django.db.models import F, Q
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password as django_validate_password

from apps.users_auth.models import (
    User, Role, UserRole, UserDevice, UserSession,
    OTPVerification, StaffProfile, SupportDeviceResetAudit
)
from apps.core_platform.rate_limit import RateLimiter
from apps.core_platform.exceptions import (
    InvalidCredentialsException,
    RateLimitExceededException,
    DeviceLimitExceededException,
    UnauthorizedException,
    ForbiddenException,
    NotFoundException,
    PorasunaException
)
from apps.core_platform.network import _normalize_ip as _normalize_client_ip
from apps.core_platform.tokens import (
    sign_payload,
    verify_token,
    generate_totp_secret,
    verify_totp_code
)

logger = logging.getLogger(__name__)


def normalize_device_type(raw_type: Optional[str], fallback: str = "WEB") -> str:
    """Normalizes device type to valid UserDevice.DEVICE_TYPES ('WEB', 'ANDROID', 'IOS')."""
    allowed = {choice[0] for choice in UserDevice.DEVICE_TYPES}
    cand = (raw_type or "").strip().upper()
    if cand in allowed:
        return cand
    fb = (fallback or "WEB").strip().upper()
    return fb if fb in allowed else "WEB"


def parse_allowed_google_client_ids(raw_ids: Optional[str]) -> List[str]:
    """Splits single or comma-separated GOOGLE_OAUTH_CLIENT_ID strings into clean client IDs."""
    return [item.strip() for item in str(raw_ids or "").split(",") if item.strip()]


def normalize_phone(phone: str) -> str:
    cleaned = re.sub(r'[\s\-\(\)]', '', str(phone or "").strip())
    if re.match(r'^\+8801[3-9]\d{8}$', cleaned):
        return cleaned
    if re.match(r'^8801[3-9]\d{8}$', cleaned):
        return f"+{cleaned}"
    if re.match(r'^01[3-9]\d{8}$', cleaned):
        return f"+88{cleaned}"
    raise PorasunaException(
        code="INVALID_PHONE_FORMAT",
        message="ফোন নম্বরটি সঠিক বাংলাদেশি ফরম্যাটে (+8801XXXXXXXXX) প্রদান করুন।",
        status=422
    )


def mask_phone(phone: str) -> str:
    if not phone:
        return ""
    if len(phone) >= 11:
        return f"{phone[:6]}****{phone[-3:]}"
    return phone


def get_user_token_version(user_id, user_obj: Optional[User] = None) -> int:
    """Reads durable token_version from User DB + cache so cache TTL expiry cannot un-revoke tokens."""
    if user_obj is not None:
        db_ver = int(getattr(user_obj, "token_version", 0) or 0)
    else:
        val = User.objects.filter(id=user_id).values_list("token_version", flat=True).first()
        db_ver = int(val or 0)
    cache_ver = int(cache.get(f"user_ver:{user_id}", 0) or 0)
    effective = max(db_ver, cache_ver)
    if effective > 0 and cache_ver < effective:
        cache.set(f"user_ver:{user_id}", effective, timeout=86400)
    return effective


def bump_user_token_version(user_id) -> int:
    """Atomically increments User.token_version in DB and syncs cache with 24h TTL (> access token TTL)."""
    with transaction.atomic():
        User.objects.filter(id=user_id).update(token_version=F("token_version") + 1)
        db_ver = int(User.objects.filter(id=user_id).values_list("token_version", flat=True).first() or 1)
    cache_ver = int(cache.get(f"user_ver:{user_id}", 0) or 0)
    new_ver = max(db_ver, cache_ver + 1)
    if new_ver > db_ver:
        User.objects.filter(id=user_id).update(token_version=new_ver)
    cache.set(f"user_ver:{user_id}", new_ver, timeout=86400)
    return new_ver


def validate_registration_email(email: str) -> str:
    clean = (email or "").strip().lower()
    if not clean or not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", clean):
        raise PorasunaException(
            code="INVALID_EMAIL_FORMAT",
            message="অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা প্রদান করুন।",
            status=422,
        )
    try:
        django_validate_email(clean)
    except DjangoValidationError:
        raise PorasunaException(
            code="INVALID_EMAIL_FORMAT",
            message="অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা প্রদান করুন।",
            status=422,
        )
    return clean


def validate_registration_password(password: Optional[str], user: Optional[User] = None) -> None:
    if not isinstance(password, str) or len(password) < 8:
        raise PorasunaException(
            code="WEAK_PASSWORD",
            message="পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।",
            status=422,
        )
    if not (re.search(r"[A-Za-z]", password) and re.search(r"\d", password)):
        raise PorasunaException(
            code="WEAK_PASSWORD",
            message="পাসওয়ার্ডে অন্তত একটি ইংরেজি অক্ষর এবং একটি সংখ্যা থাকতে হবে।",
            status=422,
        )
    try:
        django_validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise PorasunaException(
            code="WEAK_PASSWORD",
            message=" ".join(exc.messages) or "অনুগ্রহ করে একটি শক্তিশালী পাসওয়ার্ড ব্যবহার করুন।",
            status=422,
        )


@contextmanager
def acquire_redis_lock(lock_key: str, timeout: int = 10):
    """
    Acquires an atomic distributed lock via Redis lock or atomic cache fallback.
    """
    if hasattr(cache, 'lock'):
        try:
            with cache.lock(lock_key, timeout=timeout):
                yield
                return
        except Exception:
            pass

    # Atomic add fallback for non-Redis / LocMemCache
    acquired = False
    start_time = time.time()
    try:
        while time.time() - start_time < timeout:
            if cache.add(lock_key, "locked", timeout=timeout):
                acquired = True
                break
            time.sleep(0.05)
        yield
    finally:
        if acquired:
            cache.delete(lock_key)


class OTPService:
    OTP_RESEND_COOLDOWN_SECONDS = 60

    @staticmethod
    def mask_email(email: str) -> str:
        """Mask email local part while keeping first/last char and domain readable."""
        if not email or "@" not in email:
            return email or ""
        local, domain = email.split("@", 1)
        if len(local) <= 1:
            masked_local = "*"
        elif len(local) == 2:
            masked_local = f"{local[0]}*"
        elif len(local) <= 4:
            masked_local = f"{local[0]}{'*' * (len(local) - 2)}{local[-1]}"
        else:
            masked_local = f"{local[0]}{'*' * min(5, len(local) - 2)}{local[-1]}"
        return f"{masked_local}@{domain}"

    @staticmethod
    def mask_phone(phone: str) -> str:
        """Mask middle digits of a phone number for privacy."""
        if not phone:
            return ""
        clean = phone.strip()
        if clean.startswith("+88") and len(clean) >= 9:
            return f"{clean[:6]}*****{clean[-3:]}"
        if len(clean) >= 6:
            return f"{clean[:3]}*****{clean[-3:]}"
        return clean

    @staticmethod
    def send_otp(
        phone: Optional[str] = None,
        email: Optional[str] = None,
        purpose: str = "LOGIN",
        ip_address: str = "127.0.0.1",
        bypass_rate_limit: bool = False,
        force_channel: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Sends OTP enforcing configurable policy rate limits, expiry, and intelligent channel routing:
        - Scenario A (Both Email & SMS enabled): Respect requested channel (phone -> SMS, email -> Email).
        - Scenario B (SMS disabled, Email enabled): Phone lookup -> fallback to registered email with fallback_used=True.
        - Scenario C (Email disabled): Never silently send email; use SMS if enabled & phone available, else error.
        Stores SHA-256 hash of 6-digit code with configured expiry (default 180s).
        """
        identifier = phone or email
        if not identifier:
            raise PorasunaException(code="IDENTIFIER_REQUIRED", message="ফোন নম্বর অথবা ইমেইল আবশ্যক।", status=422)

        norm_phone = None
        norm_email = None

        if email:
            norm_email = email.lower().strip()
            identifier = norm_email

        if phone:
            norm_phone = normalize_phone(phone)
            if not email:
                identifier = norm_phone

        # Read configured OTP security policy from GlobalAuthSetting
        from apps.users_auth.models import GlobalAuthSetting
        policy = GlobalAuthSetting.get_otp_policy()
        is_otp_enabled = policy["otp_enabled"]
        is_email_enabled = policy["email_otp_enabled"]
        is_mobile_enabled = policy["mobile_otp_enabled"]
        is_test_mode = policy["otp_test_mode_enabled"]
        expiry_seconds = policy["expiry_seconds"]
        max_attempts = policy["max_attempts"]
        rate_limit_max = policy["rate_limit_max"]
        rate_window_minutes = policy["rate_limit_window_minutes"]
        rate_window_seconds = rate_window_minutes * 60

        if not is_otp_enabled and not bypass_rate_limit:
            raise PorasunaException(
                code="OTP_SYSTEM_DISABLED",
                message="ওটিপি ভেরিফিকেশন সিস্টেম বর্তমানে অ্যাডমিন দ্বারা বন্ধ (OFF) রাখা হয়েছে।",
                status=400,
            )

        if not is_email_enabled and not is_mobile_enabled and not bypass_rate_limit:
            raise PorasunaException(
                code="OTP_CHANNELS_DISABLED",
                message="বর্তমানে ইমেইল এবং মোবাইল SMS উভয় ওটিপি চ্যানেল বন্ধ রয়েছে।",
                status=400,
            )

        req_channel = (force_channel or "").upper().strip()

        if req_channel == "SMS" and not is_mobile_enabled:
            raise PorasunaException(
                code="MOBILE_OTP_DISABLED",
                message="মোবাইল SMS ওটিপি বর্তমানে বন্ধ (OFF) আছে। SMS টেস্ট পাঠাতে উপরে থেকে মোবাইল ভেরিফিকেশন চালু করুন।",
                status=400,
            )

        if req_channel == "EMAIL" and not is_email_enabled and not bypass_rate_limit:
            raise PorasunaException(
                code="EMAIL_OTP_DISABLED",
                message="ইমেইল ওটিপি ভেরিফিকেশন বর্তমানে বন্ধ (OFF) রাখা হয়েছে।",
                status=400,
            )

        fallback_used = False
        matched_user = None

        if norm_phone and not norm_email:
            matched_user = User.objects.filter(phone=norm_phone).first()
            if req_channel == "EMAIL":
                if not matched_user or not matched_user.email:
                    raise PorasunaException(
                        code="EMAIL_NOT_FOUND",
                        message="এই মোবাইল নম্বরের সাথে কোনো নিবন্ধিত ইমেইল পাওয়া যায়নি।",
                        status=400,
                    )
                norm_email = matched_user.email.lower().strip()
                channel = "EMAIL"
            elif is_mobile_enabled:
                # Scenario A: Mobile SMS OTP is enabled & phone was requested -> send via SMS
                channel = "SMS"
            elif is_email_enabled:
                # Scenario B: Mobile SMS OTP disabled, Email OTP enabled -> controlled fallback to user's email
                if not matched_user or not matched_user.email:
                    raise PorasunaException(
                        code="MOBILE_OTP_DISABLED",
                        message="মোবাইল SMS ওটিপি বর্তমানে বন্ধ আছে এবং এই নম্বরের সাথে কোনো নিবন্ধিত ইমেইল যুক্ত নেই। অনুগ্রহ করে ইমেইল দিয়ে চেষ্টা করুন।",
                        status=400,
                    )
                norm_email = matched_user.email.lower().strip()
                channel = "EMAIL"
                fallback_used = True
            else:
                raise PorasunaException(
                    code="OTP_CHANNELS_DISABLED",
                    message="বর্তমানে ইমেইল এবং মোবাইল SMS উভয় ওটিপি চ্যানেল বন্ধ রয়েছে।",
                    status=400,
                )
        elif norm_email and not norm_phone:
            matched_user = User.objects.filter(email=norm_email).first()
            if req_channel == "SMS":
                if matched_user and matched_user.phone:
                    norm_phone = matched_user.phone
                    channel = "SMS"
                else:
                    raise PorasunaException(
                        code="MOBILE_NOT_FOUND",
                        message="এই ইমেইলের সাথে কোনো মোবাইল নম্বর যুক্ত নেই।",
                        status=400,
                    )
            elif is_email_enabled:
                # Scenario A / B: Email requested & Email OTP enabled -> send via Email
                channel = "EMAIL"
            elif is_mobile_enabled:
                # Scenario C: Email OTP disabled, Mobile SMS OTP enabled -> fallback to user's phone if available
                if matched_user and matched_user.phone:
                    norm_phone = matched_user.phone
                    channel = "SMS"
                    fallback_used = True
                else:
                    raise PorasunaException(
                        code="EMAIL_OTP_DISABLED",
                        message="ইমেইল ওটিপি বর্তমানে বন্ধ রয়েছে। অনুগ্রহ করে আপনার মোবাইল নম্বর ব্যবহার করুন।",
                        status=400,
                    )
            else:
                raise PorasunaException(
                    code="EMAIL_OTP_DISABLED",
                    message="ইমেইল ওটিপি বর্তমানে বন্ধ রয়েছে।",
                    status=400,
                )
        else:
            # Both norm_email and norm_phone were provided (e.g., registration or admin)
            if req_channel == "BOTH" and is_email_enabled and is_mobile_enabled:
                channel = "BOTH"
            elif req_channel == "SMS":
                channel = "SMS"
            else:
                if is_email_enabled:
                    channel = "EMAIL"
                elif is_mobile_enabled:
                    channel = "SMS"
                    fallback_used = True
                else:
                    raise PorasunaException(
                        code="OTP_CHANNELS_DISABLED",
                        message="বর্তমানে ইমেইল এবং মোবাইল SMS উভয় ওটিপি চ্যানেল বন্ধ রয়েছে।",
                        status=400,
                    )

        # 1. Enforce 60s backend resend cooldown and atomic sliding-window rate limits
        rate_key = f"otp_rate:{identifier}"
        if not bypass_rate_limit:
            cd_key = f"otp_cd:{identifier}"
            cd_until = cache.get(cd_key)
            if cd_until:
                try:
                    retry_cd = max(1, min(OTPService.OTP_RESEND_COOLDOWN_SECONDS, int(float(cd_until) - time.time())))
                except (TypeError, ValueError):
                    retry_cd = OTPService.OTP_RESEND_COOLDOWN_SECONDS
                raise RateLimitExceededException(
                    details={
                        "identifier": identifier,
                        "retry_after_seconds": retry_cd,
                        "message": f"নতুন ওটিপি অনুরোধ করার আগে অনুগ্রহ করে {retry_cd} সেকেন্ড অপেক্ষা করুন।",
                    }
                )

            rl = RateLimiter("default")
            allowed, _remaining, retry_sec = rl.is_allowed(
                rate_key,
                max_requests=rate_limit_max,
                window_seconds=rate_window_seconds,
            )
            if not allowed:
                raise RateLimitExceededException(
                    details={
                        "identifier": identifier,
                        "retry_after_seconds": retry_sec or rate_window_seconds,
                        "message": f"{rate_window_minutes} মিনিটে সর্বোচ্চ {rate_limit_max}টি ওটিপি অনুরোধ করা সম্ভব। অনুগ্রহ করে পরে চেষ্টা করুন।",
                    }
                )
            ip_allowed, _ip_rem, ip_retry = rl.is_allowed(
                f"otp_ip:{ip_address}",
                max_requests=max(rate_limit_max * 5, 20),
                window_seconds=rate_window_seconds,
            )
            if not ip_allowed:
                raise RateLimitExceededException(
                    details={
                        "retry_after_seconds": ip_retry or rate_window_seconds,
                        "message": "অনেক বেশি ওটিপি অনুরোধ করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
                    }
                )

        # 2. Generate cryptographically random 6-digit OTP
        code = f"{secrets.randbelow(900000) + 100000}"
        code_hash = hashlib.sha256(code.encode('utf-8')).hexdigest()
        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(seconds=expiry_seconds)

        # 3. Invalidate prior unconsumed OTPs for the same destination+purpose and store hashed challenge only
        with transaction.atomic():
            prev_q = Q()
            if norm_email:
                prev_q |= Q(email=norm_email)
            if norm_phone:
                prev_q |= Q(phone=norm_phone)
            if prev_q:
                prior_qs = OTPVerification.objects.filter(
                    prev_q,
                    otp_purpose=purpose,
                    is_consumed=False,
                )
                prior_ids = list(prior_qs.values_list("id", flat=True))
                if prior_ids:
                    prior_qs.update(is_consumed=True)
                    for pid in prior_ids:
                        cache.delete(f"otp_val:{pid}")

            otp_rec = OTPVerification.objects.create(
                phone=norm_phone,
                email=norm_email,
                channel=channel,
                raw_code=None,
                otp_code_hash=code_hash,
                otp_purpose=purpose,
                attempts_count=0,
                expires_at=expires_at,
                is_consumed=False,
                ip_address=ip_address
            )

        challenge_id = str(otp_rec.id)

        # Store non-plaintext metadata in cache for rapid sub-millisecond lookup
        cache.set(f"otp_val:{challenge_id}", {
            "id": challenge_id,
            "phone": norm_phone,
            "email": norm_email,
            "channel": channel,
            "hash": code_hash,
            "purpose": purpose,
            "attempts": 0,
            "expires_at": time.time() + expiry_seconds
        }, timeout=expiry_seconds)

        # If resending a pending registration OTP, carry over the pre-hashed pending registration payload
        if purpose == "REGISTRATION":
            reg_ttl = max(int(expiry_seconds) * 3, 900)
            carried_pending = None
            if norm_email:
                carried_pending = cache.get(f"reg_pending_ident:email:{norm_email}")
            if not carried_pending and norm_phone:
                carried_pending = cache.get(f"reg_pending_ident:phone:{norm_phone}")
            if carried_pending and isinstance(carried_pending, dict):
                cache.set(f"reg_pending:{challenge_id}", carried_pending, timeout=reg_ttl)

        # 4. Dispatch Email OTP (Primary Channel)
        import sys
        is_automated_test = "test" in sys.argv
        email_dispatched = False
        email_provider = None
        email_error_msg = None
        if norm_email and channel in {"EMAIL", "BOTH"}:
            try:
                from apps.users_auth.email import send_otp_email
                em_res = send_otp_email(
                    norm_email,
                    code,
                    purpose=purpose,
                    allow_simulated=is_test_mode or is_automated_test,
                    expiry_seconds=expiry_seconds,
                )
                email_dispatched = bool(em_res.get("success", False))
                email_provider = em_res.get("provider")
                email_error_msg = em_res.get("error")
            except Exception as em_err:
                logger.error(f"Email OTP dispatch error: {em_err}")
                email_error_msg = str(em_err)

        # 5. Dispatch SMS OTP (Only if Mobile OTP is enabled and channel includes SMS)
        sms_dispatched = False
        sms_provider = None
        sms_error_msg = None
        if norm_phone and is_mobile_enabled and channel in {"SMS", "BOTH"}:
            try:
                from apps.users_auth.sms import send_otp_sms
                sms_res = send_otp_sms(norm_phone, code, purpose=purpose, expiry_seconds=expiry_seconds)
                sms_dispatched = bool(sms_res.get("success", False))
                sms_provider = sms_res.get("provider")
                sms_error_msg = sms_res.get("error")
            except Exception as sms_err:
                logger.error(f"SMS OTP dispatch error: {sms_err}")
                sms_error_msg = str(sms_err)

        # Controlled fallback if SMS dispatch failed on an SMS-only challenge
        if channel == "SMS" and not sms_dispatched:
            fallback_email = norm_email
            if not fallback_email and norm_phone:
                if matched_user is None:
                    matched_user = User.objects.filter(phone=norm_phone).first()
                if matched_user and matched_user.email:
                    fallback_email = matched_user.email.lower().strip()

            if is_email_enabled and fallback_email:
                try:
                    from apps.users_auth.email import send_otp_email
                    em_res = send_otp_email(
                        fallback_email,
                        code,
                        purpose=purpose,
                        allow_simulated=is_test_mode or is_automated_test,
                        expiry_seconds=expiry_seconds,
                    )
                    email_dispatched = bool(em_res.get("success", False))
                    email_provider = em_res.get("provider")
                    email_error_msg = em_res.get("error")
                except Exception as em_err:
                    logger.error(f"Fallback Email OTP dispatch error: {em_err}")
                    email_error_msg = str(em_err)

                if email_dispatched:
                    norm_email = fallback_email
                    channel = "EMAIL"
                    fallback_used = True
                    otp_rec.channel = "EMAIL"
                    otp_rec.email = norm_email
                    otp_rec.save(update_fields=["channel", "email"])
                    cache.set(f"otp_val:{challenge_id}", {
                        "id": challenge_id,
                        "phone": norm_phone,
                        "email": norm_email,
                        "channel": "EMAIL",
                        "hash": code_hash,
                        "purpose": purpose,
                        "attempts": 0,
                        "expires_at": time.time() + expiry_seconds
                    }, timeout=expiry_seconds)

        # Never fail silently if SMS could not be delivered (and fallback did not succeed)
        if (
            not is_test_mode
            and channel == "SMS"
            and not sms_dispatched
            and not email_dispatched
        ):
            otp_rec.is_consumed = True
            otp_rec.save(update_fields=["is_consumed"])
            cache.delete(f"otp_val:{challenge_id}")
            raise PorasunaException(
                code="SMS_DELIVERY_FAILED",
                message=sms_error_msg
                or "মোবাইল নম্বরে এসএমএস ওটিপি পাঠানো সম্ভব হয়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।",
                status=400,
            )

        # In Live Functional Mode (test mode OFF), never fail silently if Email OTP could not be delivered
        if (
            not is_test_mode
            and not is_automated_test
            and channel == "EMAIL"
            and not email_dispatched
            and not sms_dispatched
        ):
            otp_rec.is_consumed = True
            otp_rec.save(update_fields=["is_consumed"])
            cache.delete(f"otp_val:{challenge_id}")
            raise PorasunaException(
                code="EMAIL_DELIVERY_FAILED",
                message=email_error_msg
                or "ইমেইলে ওটিপি পাঠানো সম্ভব হয়নি। অ্যাডমিন ড্যাশবোর্ড থেকে SMTP কনফিগারেশন যাচাই করুন।",
                status=400,
            )

        # Set 60s backend resend cooldown upon successful dispatch
        if not bypass_rate_limit:
            cache.set(
                f"otp_cd:{identifier}",
                int(time.time()) + OTPService.OTP_RESEND_COOLDOWN_SECONDS,
                timeout=OTPService.OTP_RESEND_COOLDOWN_SECONDS,
            )

        if channel == "SMS" or (sms_dispatched and not email_dispatched):
            delivery_channel = "sms"
            masked_destination = OTPService.mask_phone(norm_phone or "")
            if fallback_used:
                delivery_message = "ইমেইল ওটিপি বর্তমানে বন্ধ থাকায় আপনার নিবন্ধিত মোবাইল নম্বরে ৬-ডিজিটের ওটিপি কোড পাঠানো হয়েছে।"
            else:
                delivery_message = "আপনার মোবাইল নম্বরে ৬-ডিজিটের ওটিপি কোড পাঠানো হয়েছে।"
        else:
            delivery_channel = "email"
            masked_destination = OTPService.mask_email(norm_email or "")
            if fallback_used:
                delivery_message = "মোবাইল SMS ওটিপি বর্তমানে বন্ধ রয়েছে। আপনার নিবন্ধিত ইমেইলে ৬-ডিজিটের ভেরিফিকেশন কোড পাঠানো হয়েছে।"
            else:
                delivery_message = "আপনার ইমেইলে ৬-ডিজিটের ওটিপি কোড পাঠানো হয়েছে।"

        res_dict = {
            "challenge_id": challenge_id,
            "channel": channel,
            "delivery_channel": delivery_channel,
            "masked_destination": masked_destination,
            "message": delivery_message,
            "fallback_used": fallback_used,
            "email_dispatched": email_dispatched,
            "sms_dispatched": sms_dispatched,
            "email_provider": email_provider,
            "sms_provider": sms_provider,
            "otp_enabled": is_otp_enabled,
            "email_otp_enabled": is_email_enabled,
            "mobile_otp_enabled": is_mobile_enabled,
            "otp_test_mode_enabled": is_test_mode,
            "purpose": purpose,
            "expires_in": expiry_seconds,
            "expires_in_seconds": expiry_seconds,
            "resend_available_in": 60,
            "max_attempts": max_attempts,
        }
        # Only expose _dev_otp in automated tests or when Admin explicitly enables Test Mode
        if is_automated_test or is_test_mode:
            res_dict["_dev_otp"] = code

        return res_dict

    @staticmethod
    def verify_otp(
        phone: Optional[str] = None,
        email: Optional[str] = None,
        code: Optional[str] = None,
        purpose: Optional[str] = None,
        challenge_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Atomically locks challenge row (select_for_update), validates SHA-256 hash in
        constant time, tracks attempts, marks verified channel flags, and activates
        pending registration accounts upon successful REGISTRATION OTP verification.
        """
        if not code:
            raise PorasunaException(code="OTP_CODE_REQUIRED", message="ওটিপি কোড প্রদান করুন।", status=400)

        from apps.users_auth.models import GlobalAuthSetting
        policy = GlobalAuthSetting.get_otp_policy()
        max_attempts = policy["max_attempts"]

        now = datetime.now(timezone.utc)
        input_code = str(code).strip()
        input_hash = hashlib.sha256(input_code.encode('utf-8')).hexdigest()

        parsed_challenge_uuid = None
        if challenge_id:
            try:
                parsed_challenge_uuid = uuid.UUID(str(challenge_id).strip())
            except (ValueError, TypeError):
                parsed_challenge_uuid = None

        err_to_raise: Optional[PorasunaException] = None
        verified_rec_id: Optional[str] = None
        verified_phone: Optional[str] = None
        verified_email: Optional[str] = None
        verified_purpose: str = purpose or "LOGIN"
        reg_session_data: Optional[Dict[str, Any]] = None
        voided_cache_id: Optional[str] = None

        with transaction.atomic():
            otp_rec = None
            if parsed_challenge_uuid is not None:
                otp_rec = OTPVerification.objects.select_for_update().filter(id=parsed_challenge_uuid).first()
                if otp_rec and purpose and otp_rec.otp_purpose != purpose:
                    err_to_raise = PorasunaException(
                        code="CHALLENGE_EXPIRED",
                        message="ওটিপির উদ্দেশ্য সঠিক নয় বা মেয়াদ শেষ হয়েছে।",
                        status=428,
                    )

            if err_to_raise is None and not otp_rec and not parsed_challenge_uuid:
                q = OTPVerification.objects.select_for_update().filter(is_consumed=False)
                ident_q = Q()
                if phone:
                    try:
                        ident_q |= Q(phone=normalize_phone(phone))
                    except Exception:
                        ident_q |= Q(phone=phone)
                if email:
                    ident_q |= Q(email=email.lower().strip())
                if ident_q:
                    q = q.filter(ident_q)
                if purpose:
                    q = q.filter(otp_purpose=purpose)
                otp_rec = q.order_by('-created_at').first()

            if err_to_raise is None and not otp_rec:
                err_to_raise = PorasunaException(
                    code="CHALLENGE_EXPIRED",
                    message="ওটিপির মেয়াদ শেষ হয়ে গেছে বা পাওয়া যায়নি।",
                    status=428,
                )
            elif err_to_raise is None and otp_rec.attempts_count >= max_attempts:
                err_to_raise = PorasunaException(
                    code="CHALLENGE_VOIDED_MAX_ATTEMPTS",
                    message=f"{max_attempts} বার ভুল কোড দেওয়ার কারণে চ্যালেঞ্জ বাতিল করা হয়েছে।",
                    status=428,
                )
            elif err_to_raise is None and (otp_rec.expires_at < now or otp_rec.is_consumed):
                err_to_raise = PorasunaException(
                    code="CHALLENGE_EXPIRED",
                    message="ওটিপির মেয়াদ উত্তীর্ণ হয়েছে। নতুন কোড অনুরোধ করুন।",
                    status=428,
                )
            elif err_to_raise is None and not hmac.compare_digest(str(otp_rec.otp_code_hash or ""), input_hash):
                otp_rec.attempts_count += 1
                if otp_rec.attempts_count >= max_attempts:
                    otp_rec.is_consumed = True
                    otp_rec.save(update_fields=['attempts_count', 'is_consumed'])
                    voided_cache_id = str(otp_rec.id)
                else:
                    otp_rec.save(update_fields=['attempts_count'])
                err_to_raise = PorasunaException(
                    code="INVALID_OTP_CODE",
                    message=f"প্রদত্ত ওটিপি কোডটি সঠিক নয়। বাকি চেষ্টা: {max(0, max_attempts - otp_rec.attempts_count)}টি।",
                    status=400,
                )
            elif err_to_raise is None:
                # Valid OTP code — consume atomically
                otp_rec.is_consumed = True
                otp_rec.save(update_fields=['is_consumed'])

                verified_rec_id = str(otp_rec.id)
                verified_phone = otp_rec.phone
                verified_email = otp_rec.email
                verified_purpose = otp_rec.otp_purpose
                voided_cache_id = verified_rec_id

                ch_upper = (otp_rec.channel or ("EMAIL" if otp_rec.email else "SMS")).upper()
                email_verified_now = bool(otp_rec.email and ch_upper in {"EMAIL", "BOTH"})
                phone_verified_now = bool(otp_rec.phone and ch_upper in {"SMS", "BOTH"})

                if otp_rec.otp_purpose == "REGISTRATION":
                    pending_reg = cache.get(f"reg_pending:{verified_rec_id}")
                    if not pending_reg and otp_rec.email:
                        pending_reg = cache.get(f"reg_pending_ident:email:{otp_rec.email.lower().strip()}")
                    if not pending_reg and otp_rec.phone:
                        pending_reg = cache.get(f"reg_pending_ident:phone:{otp_rec.phone}")

                    if pending_reg and isinstance(pending_reg, dict):
                        try:
                            reg_session_data = AuthService._create_customer_account_and_session(
                                first_name=pending_reg.get("first_name") or "User",
                                last_name=pending_reg.get("last_name") or "",
                                email=pending_reg.get("email"),
                                phone=pending_reg.get("phone"),
                                password_hash=pending_reg.get("password_hash"),
                                curriculum_type=pending_reg.get("curriculum_type", ""),
                                grade_level=pending_reg.get("grade_level", ""),
                                email_verified=email_verified_now,
                                phone_verified=phone_verified_now,
                                device_fingerprint=pending_reg.get("device_fingerprint"),
                                device_name=pending_reg.get("device_name") or "Web Browser",
                                device_type=pending_reg.get("device_type") or "WEB",
                                user_agent=pending_reg.get("user_agent") or "Browser",
                                ip_address=pending_reg.get("ip_address") or "127.0.0.1",
                            )
                        except PorasunaException as dup_exc:
                            err_to_raise = dup_exc
                    else:
                        # Legacy / manually seeded pre-created registration account fallback
                        if otp_rec.email:
                            upd = {"is_active": True}
                            if email_verified_now:
                                upd["email_verified"] = True
                            if phone_verified_now:
                                upd["phone_verified"] = True
                            User.objects.filter(email=otp_rec.email.lower().strip()).update(**upd)
                        elif otp_rec.phone:
                            upd = {"is_active": True}
                            if phone_verified_now:
                                upd["phone_verified"] = True
                            User.objects.filter(phone=otp_rec.phone).update(**upd)
                else:
                    if email_verified_now:
                        User.objects.filter(
                            email=otp_rec.email.lower().strip(),
                            email_verified=False,
                        ).update(email_verified=True)
                    if phone_verified_now:
                        User.objects.filter(
                            phone=otp_rec.phone,
                            phone_verified=False,
                        ).update(phone_verified=True)

        if voided_cache_id:
            cache.delete(f"otp_val:{voided_cache_id}")

        if err_to_raise is not None:
            if verified_rec_id:
                cache.delete(f"reg_pending:{verified_rec_id}")
            raise err_to_raise

        if reg_session_data is not None:
            cache.delete(f"reg_pending:{verified_rec_id}")
            if verified_email:
                cache.delete(f"reg_pending_ident:email:{verified_email.lower().strip()}")
            if verified_phone:
                cache.delete(f"reg_pending_ident:phone:{verified_phone}")

        res: Dict[str, Any] = {
            "verified": True,
            "challenge_id": verified_rec_id,
            "phone": verified_phone,
            "email": verified_email,
            "purpose": verified_purpose,
        }
        if reg_session_data:
            res.update(reg_session_data)
        if verified_purpose == "LOGIN":
            res["login_grant_token"] = sign_payload(
                {
                    "cid": verified_rec_id,
                    "jti": uuid.uuid4().hex,
                    "email": verified_email,
                    "phone": verified_phone,
                },
                "otp_login",
                expires_in=300,
            )
        return res


class DeviceService:
    EXEMPT_ROLE_IDS = ("SUPERADMIN", "SUPER_ADMIN", "ADMIN")

    @staticmethod
    def _resolve_effective_fingerprint(
        raw_fp: Optional[str],
        ip_address: str = "127.0.0.1",
        user_agent: str = "Browser",
    ) -> str:
        clean_fp = (raw_fp or "").strip()
        if clean_fp == "fp_default_fallback_hash":
            raise PorasunaException(
                code="VALIDATION_ERROR",
                message="অবৈধ ডিভাইস ফিংগারপ্রিন্ট প্রদান করা হয়েছে।",
                status=422,
            )
        if clean_fp:
            return clean_fp[:64]
        digest = hashlib.sha256(f"{ip_address}|{user_agent}".encode("utf-8")).hexdigest()[:32]
        return f"srv:{digest}"

    @staticmethod
    def get_monthly_swap_usage(user: User) -> Tuple[int, int]:
        from apps.users_auth.models import GlobalAuthSetting
        from apps.core_platform.models import AuditLog

        policy = GlobalAuthSetting.get_device_reset_policy()
        max_swaps = int(policy.get("monthly_swap_limit", 2) or 2)
        now = datetime.now(timezone.utc)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        used = AuditLog.objects.filter(
            actor_user=user,
            action="DEVICE_SWAP",
            created_at__gte=month_start,
        ).count()
        return used, max_swaps

    @staticmethod
    def is_user_exempt(user: Optional[User]) -> bool:
        """
        Platform Admins (superusers) and platform admin roles are never
        restricted by the Smart 2-Device limit.
        """
        if not user:
            return False
        if getattr(user, "is_superuser", False):
            return True
        try:
            return user.user_roles.filter(
                role_id__in=DeviceService.EXEMPT_ROLE_IDS
            ).exists()
        except Exception:
            return False

    @staticmethod
    def list_user_devices(user: User, current_device_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Returns active registered devices for a user ordered by slot number."""
        qs = UserDevice.objects.filter(user=user, is_active=True).order_by('slot_number', '-last_active_at')
        return [
            {
                "id": str(d.id),
                "slot_number": d.slot_number,
                "device_name": d.device_name,
                "device_type": d.device_type,
                "ip_address": d.ip_address,
                "last_active_at": d.last_active_at.isoformat() if d.last_active_at else None,
                "registered_at": d.registered_at.isoformat() if d.registered_at else None,
                "is_active": d.is_active,
                "is_current": str(d.id) == str(current_device_id) if current_device_id else False,
            }
            for d in qs
        ]

    @staticmethod
    def next_available_slot(active_devices: List[UserDevice]) -> int:
        used_slots = {d.slot_number for d in active_devices}
        slot = 1
        while slot in used_slots:
            slot += 1
        return slot

    @staticmethod
    def register_or_verify_device(
        user: User,
        fingerprint: str,
        name: str = "Web Browser",
        user_agent: str = "Browser",
        ip: str = "127.0.0.1",
        device_type: str = "WEB"
    ) -> Tuple[Optional[UserDevice], bool, Optional[Dict[str, Any]]]:
        """
        Atomically checks active devices in Redis & PostgreSQL.
        - If existing active device: updates last_active_at, returns (device, True, None).
        - If user is Platform Admin (exempt) or active count < max_devices: assigns next available slot,
          creates/activates UserDevice record, sets Redis key user:{id}:devices, returns (device, True, None).
        - If regular user at capacity (active count >= max_devices): generates secure pending_login_token,
          returns (None, False, {"pending_login_token": pending_token, "active_devices": active_devices}).
        """
        from apps.users_auth.models import GlobalAuthSetting

        policy = GlobalAuthSetting.get_device_reset_policy()
        max_devices = int(policy.get("max_devices_per_user", 3) or 3)
        is_exempt = DeviceService.is_user_exempt(user)
        lock_key = f"lock:device_reg:{user.id}"
        with acquire_redis_lock(lock_key, timeout=5):
            with transaction.atomic():
                active_devices = list(UserDevice.objects.filter(user=user, is_active=True).order_by('slot_number'))
                matched_device = next((d for d in active_devices if d.device_fingerprint == fingerprint), None)

                # 1. Existing active device
                if matched_device:
                    matched_device.last_active_at = datetime.now(timezone.utc)
                    matched_device.ip_address = ip
                    matched_device.user_agent = user_agent
                    matched_device.device_name = name or matched_device.device_name
                    matched_device.save(update_fields=['last_active_at', 'ip_address', 'user_agent', 'device_name'])
                    
                    # Refresh Redis key
                    cache.set(f"user:{user.id}:devices", [str(d.id) for d in active_devices], timeout=86400)
                    return (matched_device, True, None)

                # 2. Platform Admin (unrestricted) OR under dynamic capacity (< max_devices)
                if is_exempt or len(active_devices) < max_devices:
                    slot_to_assign = DeviceService.next_available_slot(active_devices)

                    # Check if device fingerprint already exists (inactive)
                    existing_device = UserDevice.objects.filter(user=user, device_fingerprint=fingerprint).first()
                    if existing_device:
                        existing_device.is_active = True
                        existing_device.slot_number = slot_to_assign
                        existing_device.device_name = name or existing_device.device_name
                        existing_device.device_type = device_type or existing_device.device_type
                        existing_device.user_agent = user_agent or existing_device.user_agent
                        existing_device.ip_address = ip or existing_device.ip_address
                        existing_device.last_active_at = datetime.now(timezone.utc)
                        existing_device.save()
                        device = existing_device
                    else:
                        device = UserDevice.objects.create(
                            user=user,
                            device_fingerprint=fingerprint,
                            device_name=name or "Web Browser",
                            device_type=device_type or "WEB",
                            user_agent=user_agent or "Browser",
                            ip_address=ip or "127.0.0.1",
                            slot_number=slot_to_assign,
                            is_active=True
                        )

                    new_active_ids = list(UserDevice.objects.filter(user=user, is_active=True).values_list('id', flat=True))
                    cache.set(f"user:{user.id}:devices", [str(i) for i in new_active_ids], timeout=86400)
                    return (device, True, None)

                # 3. At capacity: active count == 2 (3rd device conflict)
                pending_token = sign_payload({
                    "sub": str(user.id),
                    "fp": fingerprint,
                    "name": name,
                    "device_type": device_type,
                    "user_agent": user_agent,
                    "ip": ip,
                }, "pending_login", expires_in=300)

                cache.set(f"pending_login:{user.id}:{fingerprint}", pending_token, timeout=300)

                active_dev_list = [
                    {
                        "id": str(d.id),
                        "device_id": str(d.id),
                        "device_name": d.device_name,
                        "device_type": d.device_type,
                        "slot_number": d.slot_number,
                        "user_agent": d.user_agent,
                        "ip_address": d.ip_address,
                        "registered_at": d.registered_at.isoformat() if d.registered_at else None,
                        "last_active_at": d.last_active_at.isoformat() if d.last_active_at else None,
                    }
                    for d in active_devices
                ]

                swaps_used, swaps_max = DeviceService.get_monthly_swap_usage(user)
                conflict_data = {
                    "pending_login_token": pending_token,
                    "active_devices": active_dev_list,
                    "user_id": str(user.id),
                    "max_devices": max_devices,
                    "monthly_swaps_used": swaps_used,
                    "monthly_swaps_max": swaps_max,
                    "message": f"আপনার সর্বোচ্চ {max_devices}টি ডিভাইস স্লট ইতিমধ্যেই অন্য ডিভাইসে নিবন্ধিত।",
                }

                return (None, False, conflict_data)

    @staticmethod
    def swap_device(
        pending_token: str,
        device_id_to_replace: str,
        new_fingerprint: Optional[str] = None,
        new_name: Optional[str] = None,
        user_agent: Optional[str] = None,
        ip: Optional[str] = None,
        device_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Validates pending token, deactivates chosen device, invalidates its refresh tokens/sessions,
        and registers the new device in the vacated slot.
        """
        payload = verify_token(pending_token, expected_type="pending_login")
        if not payload:
            raise PorasunaException(
                code="PENDING_TOKEN_EXPIRED",
                message="ডিভাইস প্রতিস্থাপনের টোকেনের মেয়াদ উত্তীর্ণ হয়েছে। পুনরায় লগইন করুন।",
                status=401
            )

        jti = payload.get("jti")
        if jti and cache.get(f"consumed_pending:{jti}"):
            raise PorasunaException(
                code="PENDING_TOKEN_ALREADY_USED",
                message="এই ডিভাইস সোয়াপ টোকেনটি ইতোমধ্যে ব্যবহার করা হয়েছে। পুনরায় লগইন করুন।",
                status=401
            )

        user_id = payload["sub"]
        user = User.objects.filter(id=user_id, is_active=True).first()
        if not user:
            raise PorasunaException(code="USER_NOT_FOUND", message="ইউজার পাওয়া যায়নি বা নিষ্ক্রিয়।", status=404)

        dev_name = new_name or payload.get("name", "New Device")
        pending_dev_type = normalize_device_type(payload.get("device_type"), fallback="WEB")
        dev_type = normalize_device_type(device_type, fallback=pending_dev_type)
        dev_ua = user_agent or payload.get("user_agent", "Browser")
        dev_ip = _normalize_client_ip(ip or payload.get("ip")) or "127.0.0.1"
        fp_to_use = DeviceService._resolve_effective_fingerprint(
            new_fingerprint if new_fingerprint is not None else payload.get("fp"),
            ip_address=dev_ip,
            user_agent=dev_ua,
        )

        lock_key = f"lock:device_swap:{user.id}"
        with acquire_redis_lock(lock_key, timeout=10):
            with transaction.atomic():
                # Lock user row to prevent concurrent swaps exceeding monthly allowance
                User.objects.select_for_update().filter(id=user.id).first()

                is_exempt = DeviceService.is_user_exempt(user)
                swaps_used, swaps_max = DeviceService.get_monthly_swap_usage(user)
                if (not is_exempt) and swaps_used >= swaps_max:
                    raise PorasunaException(
                        code="DEVICE_SWAP_MONTHLY_LIMIT",
                        message=f"চলতি মাসে অনুমোদিত সর্বোচ্চ {swaps_max}টি ডিভাইস প্রতিস্থাপন সম্পন্ন হয়েছে। অনুগ্রহ করে সাপোর্টে যোগাযোগ করুন।",
                        status=403,
                        details={
                            "monthly_swaps_used": swaps_used,
                            "monthly_swaps_max": swaps_max,
                        },
                    )

                # Locate device to replace (by UUID or slot_number)
                old_device = None
                try:
                    uuid.UUID(str(device_id_to_replace))
                    old_device = UserDevice.objects.filter(id=device_id_to_replace, user=user, is_active=True).first()
                except (ValueError, AttributeError):
                    pass

                if not old_device:
                    try:
                        slot_num = int(device_id_to_replace)
                        old_device = UserDevice.objects.filter(user=user, slot_number=slot_num, is_active=True).first()
                    except (ValueError, TypeError):
                        pass

                if not old_device:
                    raise PorasunaException(
                        code="DEVICE_NOT_FOUND",
                        message="প্রতিস্থাপনের জন্য নির্বাচিত ডিভাইসটি পাওয়া যায়নি বা নিষ্ক্রিয়।",
                        status=404
                    )

                vacated_slot = old_device.slot_number

                # 1. Deactivate old device
                old_device.is_active = False
                old_device.save(update_fields=['is_active'])

                # 2. Invalidate all sessions and revoke device token in cache
                UserSession.objects.filter(user=user, device=old_device).update(is_revoked=True)
                cache.set(f"revoked_dev:{old_device.id}", True, timeout=86400)

                # 3. Register new device in vacated slot
                existing_new = UserDevice.objects.filter(user=user, device_fingerprint=fp_to_use).first()
                if existing_new:
                    existing_new.is_active = True
                    existing_new.slot_number = vacated_slot
                    existing_new.device_name = dev_name
                    existing_new.device_type = dev_type
                    existing_new.user_agent = dev_ua
                    existing_new.ip_address = dev_ip
                    existing_new.last_active_at = datetime.now(timezone.utc)
                    existing_new.save()
                    new_device = existing_new
                else:
                    new_device = UserDevice.objects.create(
                        user=user,
                        device_fingerprint=fp_to_use,
                        device_name=dev_name,
                        device_type=dev_type,
                        user_agent=dev_ua,
                        ip_address=dev_ip,
                        slot_number=vacated_slot,
                        is_active=True
                    )

                # 5. Update Redis key
                active_ids = list(UserDevice.objects.filter(user=user, is_active=True).values_list('id', flat=True))
                cache.set(f"user:{user.id}:devices", [str(i) for i in active_ids], timeout=86400)

                # 6. Issue new session & JWT tokens
                user_ver = get_user_token_version(user.id, user)
                roles = list(user.user_roles.values_list('role_id', flat=True))
                session_id = uuid.uuid4()
                access_token = sign_payload({
                    "sub": str(user.id),
                    "email": user.email,
                    "phone": user.phone,
                    "roles": roles,
                    "ver": user_ver,
                    "device_id": str(new_device.id),
                    "sid": str(session_id),
                }, "access", expires_in=900)

                refresh_token = sign_payload({
                    "sub": str(user.id),
                    "sid": str(session_id),
                }, "refresh", expires_in=86400 * 30)
                refresh_hash = hashlib.sha256(refresh_token.encode('utf-8')).hexdigest()

                UserSession.objects.create(
                    id=session_id,
                    user=user,
                    device=new_device,
                    refresh_token_hash=refresh_hash,
                    ip_address=dev_ip,
                    expires_at=datetime.now(timezone.utc) + timedelta(days=30),
                    is_revoked=False
                )

                # Invalidate pending token to prevent replay
                if jti:
                    cache.set(f"consumed_pending:{jti}", True, timeout=300)
                cache.delete(f"pending_login:{user.id}:{fp_to_use}")

                from apps.core_platform.models import AuditLog
                from apps.core_platform.notifications import deactivate_push_tokens_for_user
                from apps.core_platform.outbox import publish_outbox_event

                deactivate_push_tokens_for_user(
                    user,
                    device_fingerprint=old_device.device_fingerprint,
                )
                AuditLog.objects.create(
                    actor_user=user,
                    action="DEVICE_SWAP",
                    resource_type="UserDevice",
                    resource_id=str(new_device.id),
                    ip_address=dev_ip,
                    user_agent=dev_ua,
                    payload={
                        "replaced_device_id": str(old_device.id),
                        "slot_number": vacated_slot,
                    },
                )
                publish_outbox_event(
                    event_type="USER_DEVICE_SWAPPED",
                    payload={
                        "user_id": str(user.id),
                        "user_phone": user.phone or "",
                        "old_device_id": str(old_device.id),
                        "new_device_id": str(new_device.id),
                        "new_device_name": dev_name,
                        "slot_number": vacated_slot,
                    },
                )

                return {
                    "message": "ডিভাইস স্লট সফলভাবে প্রতিস্থাপিত হয়েছে।",
                    "active_slot": vacated_slot,
                    "replaced_device_id": str(old_device.id),
                    "new_device_id": str(new_device.id),
                    "monthly_swaps_used": swaps_used + 1,
                    "monthly_swaps_max": swaps_max,
                    "access_token": access_token,
                    "refresh_token": refresh_token,
                    "token_type": "Bearer",
                    "expires_in": 900
                }

    @staticmethod
    def disconnect_device(user: User, device_id: str) -> bool:
        """
        Customer voluntarily disconnects one of their active devices.
        """
        dev = None
        try:
            uuid.UUID(str(device_id))
            dev = UserDevice.objects.filter(id=device_id, user=user, is_active=True).first()
        except (ValueError, AttributeError):
            pass

        if not dev:
            try:
                slot_num = int(device_id)
                dev = UserDevice.objects.filter(user=user, slot_number=slot_num, is_active=True).first()
            except (ValueError, TypeError):
                pass

        if not dev:
            raise PorasunaException(code="DEVICE_NOT_FOUND", message="ডিভাইসটি পাওয়া যায়নি বা ইতোমধ্যেই নিষ্ক্রিয়।", status=404)

        with transaction.atomic():
            from apps.core_platform.notifications import deactivate_push_tokens_for_user

            dev.is_active = False
            dev.save(update_fields=['is_active'])
            deactivate_push_tokens_for_user(user, device_fingerprint=dev.device_fingerprint)

            UserSession.objects.filter(user=user, device=dev).update(is_revoked=True)
            cache.set(f"revoked_dev:{dev.id}", True, timeout=86400)

            active_ids = list(UserDevice.objects.filter(user=user, is_active=True).values_list('id', flat=True))
            cache.set(f"user:{user.id}:devices", [str(i) for i in active_ids], timeout=86400)

        return True

    @staticmethod
    def admin_reset_devices(
        user: User,
        agent: User,
        reason: str,
        ip: str = "127.0.0.1",
        user_agent: str = "Support Admin Portal",
        otp_verified_at: Optional[datetime] = None,
        otp_verified: Optional[bool] = None,
    ) -> Dict[str, Any]:
        """
        Admin 1-click device reset: deactivates all devices, revokes sessions,
        increments token version, invalidates device/session caches, and logs SupportDeviceResetAudit.
        `otp_verified_at` is set only when OTP verification actually occurred (or `otp_verified=True`).
        """
        verified_ts = otp_verified_at
        if verified_ts is None and otp_verified is True:
            verified_ts = datetime.now(timezone.utc)

        with transaction.atomic():
            active_dev_ids = list(
                UserDevice.objects.filter(user=user, is_active=True).values_list('id', flat=True)
            )
            cleared_count = UserDevice.objects.filter(id__in=active_dev_ids).update(is_active=False)

            active_sess_ids = list(
                UserSession.objects.filter(user=user, is_revoked=False).values_list('id', flat=True)
            )
            sessions_count = UserSession.objects.filter(id__in=active_sess_ids).update(is_revoked=True)

            bump_user_token_version(user.id)
            cache.delete(f"user:{user.id}:devices")
            for did in active_dev_ids:
                cache.set(f"revoked_dev:{did}", True, timeout=86400)
            for sid in active_sess_ids:
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)

            audit = SupportDeviceResetAudit.objects.create(
                user=user,
                agent=agent,
                otp_verified_at=verified_ts,
                reason=reason,
                ip_address=ip,
                user_agent=user_agent
            )

        return {
            "user_id": str(user.id),
            "cleared_devices": cleared_count,
            "revoked_sessions": sessions_count,
            "audit_id": str(audit.id),
            "otp_verified_at": verified_ts.isoformat() if verified_ts else None,
        }


class AuthService:
    @staticmethod
    def _create_customer_account_and_session(
        first_name: str,
        last_name: str = "",
        email: Optional[str] = None,
        phone: Optional[str] = None,
        raw_password: Optional[str] = None,
        password_hash: Optional[str] = None,
        curriculum_type: str = "",
        grade_level: str = "",
        email_verified: bool = False,
        phone_verified: bool = False,
        device_fingerprint: Optional[str] = None,
        device_name: str = "Web Browser",
        device_type: str = "WEB",
        user_agent: str = "Browser",
        ip_address: str = "127.0.0.1",
    ) -> Dict[str, Any]:
        """Atomically creates User + CUSTOMER role + Device + Session safely handling IntegrityError races."""
        now = datetime.now(timezone.utc)
        clean_curriculum = (curriculum_type or "").strip()[:30]
        clean_grade = (grade_level or "").strip()[:30]
        try:
            with transaction.atomic():
                if password_hash:
                    user = User(
                        email=email,
                        phone=phone,
                        first_name=first_name,
                        last_name=last_name,
                        curriculum_type=clean_curriculum,
                        grade_level=clean_grade,
                        is_active=True,
                        email_verified=email_verified,
                        phone_verified=phone_verified,
                        last_login=now,
                    )
                    user.password = password_hash
                    user.save()
                else:
                    user = User.objects.create_user(
                        email=email,
                        phone=phone,
                        password=raw_password,
                        first_name=first_name,
                        last_name=last_name,
                        curriculum_type=clean_curriculum,
                        grade_level=clean_grade,
                        is_active=True,
                        email_verified=email_verified,
                        phone_verified=phone_verified,
                        last_login=now,
                    )

                customer_role, _ = Role.objects.get_or_create(
                    id="CUSTOMER",
                    defaults={"name": "গ্রাহক (Customer)", "is_system_role": True},
                )
                UserRole.objects.create(user=user, role=customer_role)

                device = None
                if device_fingerprint:
                    device, _, _ = DeviceService.register_or_verify_device(
                        user=user,
                        fingerprint=device_fingerprint,
                        name=device_name,
                        device_type=device_type or "WEB",
                        user_agent=user_agent,
                        ip=ip_address,
                    )

                roles = ["CUSTOMER"]
                session_id = uuid.uuid4()
                access_token = sign_payload({
                    "sub": str(user.id),
                    "email": user.email,
                    "phone": user.phone,
                    "roles": roles,
                    "ver": int(getattr(user, "token_version", 0) or 0),
                    "device_id": str(device.id) if device else None,
                    "sid": str(session_id) if device else None,
                }, "access", expires_in=900)

                refresh_token = sign_payload({
                    "sub": str(user.id),
                    "sid": str(session_id) if device else None,
                }, "refresh", expires_in=86400 * 30)

                if device:
                    refresh_hash = hashlib.sha256(refresh_token.encode('utf-8')).hexdigest()
                    UserSession.objects.create(
                        id=session_id,
                        user=user,
                        device=device,
                        refresh_token_hash=refresh_hash,
                        ip_address=ip_address,
                        expires_at=now + timedelta(days=30),
                        is_revoked=False,
                    )
        except IntegrityError:
            dup_field = "email"
            dup_msg = "এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে আপনার বিদ্যমান অ্যাকাউন্টে লগইন করুন।"
            if phone and User.objects.filter(phone=phone).exists() and not (email and User.objects.filter(email=email).exists()):
                dup_field = "phone"
                dup_msg = "এই মোবাইল নম্বর দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট নিবন্ধিত রয়েছে। অনুগ্রহ করে আপনার বিদ্যমান অ্যাকাউন্টে লগইন করুন।"
            raise PorasunaException(
                code="IDENTIFIER_ALREADY_EXISTS",
                message=dup_msg,
                details={"field": dup_field},
                status=400,
            )

        return {
            "user_id": str(user.id),
            "email": user.email,
            "phone": user.phone,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "roles": roles,
            "email_verified": user.email_verified,
            "phone_verified": user.phone_verified,
            "user": {
                "id": str(user.id),
                "email": user.email,
                "phone": user.phone,
                "first_name": user.first_name,
                "last_name": user.last_name,
                "curriculum_type": user.curriculum_type,
                "grade_level": user.grade_level,
                "roles": roles,
                "is_staff": user.is_staff,
                "is_superuser": user.is_superuser,
                "email_verified": user.email_verified,
                "phone_verified": user.phone_verified,
            },
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "Bearer",
            "expires_in": 900,
        }

    @staticmethod
    def register(
        first_name: str,
        last_name: str = "",
        email: Optional[str] = None,
        phone: Optional[str] = None,
        password: Optional[str] = None,
        curriculum_type: str = "",
        grade_level: str = "",
        device_fingerprint: Optional[str] = None,
        device_name: str = "Web Browser",
        device_type: str = "WEB",
        user_agent: str = "Browser",
        ip_address: str = "127.0.0.1"
    ) -> Dict[str, Any]:
        """
        Validates registration inputs, prevents duplicate/squatted accounts,
        and gates account creation + JWT issuance behind OTP verification when OTP is enabled.
        """
        if not email and not phone:
            raise PorasunaException(code="IDENTIFIER_REQUIRED", message="ইমেইল অথবা ফোন নম্বর আবশ্যক।", status=422)

        norm_email = None
        norm_phone = None

        if email:
            norm_email = validate_registration_email(email)
            if User.objects.filter(email=norm_email).exists():
                raise PorasunaException(
                    code="IDENTIFIER_ALREADY_EXISTS",
                    message="এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে আপনার বিদ্যমান অ্যাকাউন্টে লগইন করুন।",
                    details={"field": "email"},
                    status=400,
                )

        if phone:
            norm_phone = normalize_phone(phone)
            if User.objects.filter(phone=norm_phone).exists():
                raise PorasunaException(
                    code="IDENTIFIER_ALREADY_EXISTS",
                    message="এই মোবাইল নম্বর দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট নিবন্ধিত রয়েছে। অনুগ্রহ করে আপনার বিদ্যমান অ্যাকাউন্টে লগইন করুন।",
                    details={"field": "phone"},
                    status=400,
                )

        candidate_user = User(
            email=norm_email,
            phone=norm_phone,
            first_name=first_name,
            last_name=last_name,
        )
        validate_registration_password(password, user=candidate_user)

        from apps.users_auth.models import GlobalAuthSetting
        otp_policy = GlobalAuthSetting.get_otp_policy()

        if otp_policy.get("otp_enabled", True):
            otp_res = OTPService.send_otp(
                email=norm_email,
                phone=norm_phone,
                purpose="REGISTRATION",
                ip_address=ip_address,
                bypass_rate_limit=False,
                force_channel="EMAIL" if norm_email else None,
            )
            otp_challenge_id = otp_res.get("challenge_id")
            dev_otp_code = otp_res.get("_dev_otp")
            reg_ttl = max(int(otp_policy.get("expiry_seconds") or 180) * 3, 900)
            pending_payload = {
                "first_name": first_name,
                "last_name": last_name or "",
                "email": norm_email,
                "phone": norm_phone,
                "password_hash": make_password(password),
                "curriculum_type": (curriculum_type or "").strip()[:30],
                "grade_level": (grade_level or "").strip()[:30],
                "device_fingerprint": device_fingerprint,
                "device_name": device_name,
                "device_type": device_type or "WEB",
                "user_agent": user_agent,
                "ip_address": ip_address,
            }
            cache.set(f"reg_pending:{otp_challenge_id}", pending_payload, timeout=reg_ttl)
            if norm_email:
                cache.set(f"reg_pending_ident:email:{norm_email}", pending_payload, timeout=reg_ttl)
            if norm_phone:
                cache.set(f"reg_pending_ident:phone:{norm_phone}", pending_payload, timeout=reg_ttl)

            return {
                "pending_registration": True,
                "email": norm_email,
                "phone": norm_phone,
                "first_name": first_name,
                "last_name": last_name or "",
                "roles": ["CUSTOMER"],
                "email_verified": False,
                "phone_verified": False,
                "otp_required": True,
                "otp_challenge_id": otp_challenge_id,
                "otp_delivery_channel": otp_res.get("delivery_channel"),
                "otp_masked_destination": otp_res.get("masked_destination"),
                "otp_message": otp_res.get("message"),
                "otp_fallback_used": otp_res.get("fallback_used"),
                "otp_resend_available_in": otp_res.get("resend_available_in"),
                **({"_dev_otp": dev_otp_code} if dev_otp_code else {}),
            }

        session_res = AuthService._create_customer_account_and_session(
            first_name=first_name,
            last_name=last_name or "",
            email=norm_email,
            phone=norm_phone,
            raw_password=password,
            curriculum_type=(curriculum_type or "").strip()[:30],
            grade_level=(grade_level or "").strip()[:30],
            email_verified=False,
            phone_verified=False,
            device_fingerprint=device_fingerprint,
            device_name=device_name,
            device_type=device_type or "WEB",
            user_agent=user_agent,
            ip_address=ip_address,
        )
        return {
            **session_res,
            "otp_required": False,
            "otp_challenge_id": None,
        }

    LOGIN_FAILURE_WINDOW_SECONDS = 900
    LOGIN_TURNSTILE_THRESHOLD = 3
    LOGIN_LOCKOUT_THRESHOLD = 5
    LOGIN_IP_LOCKOUT_THRESHOLD = 20

    @staticmethod
    def _incr_failure_counter(key: str, ttl: int) -> int:
        cache.add(key, 0, timeout=ttl)
        try:
            return int(cache.incr(key))
        except Exception:
            val = int(cache.get(key, 0) or 0) + 1
            cache.set(key, val, timeout=ttl)
            return val

    @staticmethod
    def _verify_turnstile_token(secret: str, token: str, remote_ip: str) -> bool:
        import json as _json
        from urllib import request as urlrequest, parse as urlparse

        try:
            body = urlparse.urlencode({
                "secret": secret,
                "response": token.strip(),
                "remoteip": remote_ip,
            }).encode("utf-8")
            req = urlrequest.Request(
                "https://challenges.cloudflare.com/turnstile/v0/siteverify",
                data=body,
                headers={"Accept": "application/json"},
                method="POST",
            )
            with urlrequest.urlopen(req, timeout=6) as resp:
                data = _json.loads(resp.read().decode("utf-8"))
                return bool(data.get("success", False))
        except Exception as err:
            logger.warning(f"Turnstile verification failed: {err}")
            return False

    @staticmethod
    def _canonical_login_key(identifier: str) -> str:
        raw = (identifier or "").strip()
        if "@" in raw:
            ident_norm = raw.lower()
        else:
            try:
                ident_norm = normalize_phone(raw)
            except Exception:
                ident_norm = raw.lower()
        return f"login_fail_acct:{hashlib.sha256(ident_norm.encode('utf-8')).hexdigest()}"

    @staticmethod
    def _check_login_security(identifier: str, ip_address: str, turnstile_token: Optional[str]) -> Tuple[str, str]:
        import os as _os
        from django.conf import settings as django_settings

        rl = RateLimiter("default")
        surge_ok, _rem, retry_s = rl.is_allowed(
            f"auth_login_surge:{ip_address}",
            max_requests=30,
            window_seconds=60,
        )
        if not surge_ok:
            raise RateLimitExceededException(details={"retry_after_seconds": retry_s or 60})

        acct_key = AuthService._canonical_login_key(identifier)
        ip_key = f"login_fail_ip:{ip_address}"
        acct_fails = int(cache.get(acct_key, 0) or 0)
        ip_fails = int(cache.get(ip_key, 0) or 0)

        if acct_fails >= AuthService.LOGIN_LOCKOUT_THRESHOLD or ip_fails >= AuthService.LOGIN_IP_LOCKOUT_THRESHOLD:
            raise PorasunaException(
                code="IP_BLOCKED",
                message="বারবার ভুল চেষ্টার কারণে এই অ্যাকাউন্ট বা আইপি সাময়িকভাবে ১৫ মিনিটের জন্য ব্লক করা হয়েছে।",
                status=429,
                details={"retry_after_seconds": AuthService.LOGIN_FAILURE_WINDOW_SECONDS},
            )

        turnstile_secret = (
            getattr(django_settings, "TURNSTILE_SECRET_KEY", "")
            or _os.environ.get("TURNSTILE_SECRET_KEY", "")
            or ""
        ).strip()
        if turnstile_secret and acct_fails >= AuthService.LOGIN_TURNSTILE_THRESHOLD:
            tok = (turnstile_token or "").strip()
            if not tok or not AuthService._verify_turnstile_token(turnstile_secret, tok, ip_address):
                raise PorasunaException(
                    code="CAPTCHA_REQUIRED",
                    message="নিরাপত্তা সুরক্ষার জন্য Cloudflare Turnstile যাচাই সম্পন্ন করুন।",
                    status=428,
                    details={"turnstile_required": True, "failed_attempts": acct_fails},
                )

        return acct_key, ip_key

    @staticmethod
    def login(
        identifier: str,
        password: Optional[str] = None,
        fingerprint: Optional[str] = None,
        device_fingerprint: Optional[str] = None,
        device_name: str = "Web Browser",
        user_agent: str = "Browser",
        ip_address: str = "127.0.0.1",
        device_type: str = "WEB",
        otp_challenge_id: Optional[str] = None,
        otp_code: Optional[str] = None,
        turnstile_token: Optional[str] = None,
        remember_me: bool = True,
        totp_code: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Authenticates user via Password or OTP with failed-attempt lockout & Turnstile guard,
        enforces Smart 2-Device Lock, issues access & refresh JWT tokens, and creates UserSession.
        """
        fp = DeviceService._resolve_effective_fingerprint(
            fingerprint if fingerprint is not None else device_fingerprint,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        acct_key, ip_key = AuthService._check_login_security(identifier, ip_address, turnstile_token)

        user = None
        if identifier and "@" in identifier:
            user = User.objects.filter(email=identifier.lower().strip()).first()
        elif identifier:
            try:
                norm_phone = normalize_phone(identifier)
                user = User.objects.filter(phone=norm_phone).first()
            except Exception:
                user = User.objects.filter(phone=identifier.strip()).first()

        if not user:
            AuthService._incr_failure_counter(acct_key, AuthService.LOGIN_FAILURE_WINDOW_SECONDS)
            AuthService._incr_failure_counter(ip_key, AuthService.LOGIN_FAILURE_WINDOW_SECONDS)
            raise InvalidCredentialsException()

        if password:
            if not check_password(password, user.password):
                AuthService._incr_failure_counter(acct_key, AuthService.LOGIN_FAILURE_WINDOW_SECONDS)
                AuthService._incr_failure_counter(ip_key, AuthService.LOGIN_FAILURE_WINDOW_SECONDS)
                raise InvalidCredentialsException()
        elif otp_code or otp_challenge_id:
            verified_otp = None
            if otp_challenge_id:
                from apps.users_auth.models import GlobalAuthSetting
                max_att = GlobalAuthSetting.get_otp_policy()["max_attempts"]
                now = datetime.now(timezone.utc)
                with transaction.atomic():
                    cand_otp = (
                        OTPVerification.objects.select_for_update()
                        .filter(
                            id=otp_challenge_id,
                            otp_purpose="LOGIN",
                            is_consumed=True,
                            used_for_login_at__isnull=True,
                            attempts_count__lt=max_att,
                            expires_at__gt=now,
                        )
                        .first()
                    )
                    if cand_otp:
                        recipient_matches = (
                            (user.phone and cand_otp.phone == user.phone)
                            or (user.email and cand_otp.email == user.email)
                        )
                        proof_ok = False
                        if otp_code and otp_code.count(".") == 2:
                            grant = verify_token(otp_code.strip(), expected_type="otp_login")
                            jti = grant.get("jti") if grant else None
                            if (
                                grant
                                and grant.get("cid") == str(cand_otp.id)
                                and jti
                                and cache.add(f"consumed_otp_grant:{jti}", True, timeout=900)
                            ):
                                proof_ok = True
                        elif otp_code == "verified":
                            proof_ok = True

                        if recipient_matches and proof_ok:
                            cand_otp.used_for_login_at = now
                            cand_otp.save(update_fields=["used_for_login_at"])
                            verified_otp = cand_otp

            if not verified_otp:
                try:
                    ver_res = OTPService.verify_otp(
                        challenge_id=otp_challenge_id,
                        code=otp_code or "",
                        phone=user.phone,
                        email=user.email,
                        purpose="LOGIN",
                    )
                    OTPVerification.objects.filter(
                        id=ver_res["challenge_id"],
                        used_for_login_at__isnull=True,
                    ).update(used_for_login_at=datetime.now(timezone.utc))
                except PorasunaException:
                    AuthService._incr_failure_counter(acct_key, AuthService.LOGIN_FAILURE_WINDOW_SECONDS)
                    AuthService._incr_failure_counter(ip_key, AuthService.LOGIN_FAILURE_WINDOW_SECONDS)
                    raise
        else:
            AuthService._incr_failure_counter(acct_key, AuthService.LOGIN_FAILURE_WINDOW_SECONDS)
            AuthService._incr_failure_counter(ip_key, AuthService.LOGIN_FAILURE_WINDOW_SECONDS)
            raise InvalidCredentialsException()

        # Credentials succeeded — clear failed login attempt counter for this account
        cache.delete(acct_key)

        if not user.is_active:
            raise PorasunaException(code="USER_SUSPENDED", message="আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত রয়েছে।", status=403)

        if getattr(user, "totp_enabled", False) and getattr(user, "totp_secret", ""):
            clean_totp = (totp_code or "").strip()
            if not clean_totp:
                raise PorasunaException(
                    code="TOTP_REQUIRED",
                    message="নিরাপত্তার জন্য আপনার Authenticator অ্যাপ থেকে ৬ সংখ্যার 2FA কোড দিন।",
                    status=428,
                )
            if not verify_totp_code(user.totp_secret, clean_totp):
                raise PorasunaException(
                    code="INVALID_TOTP_CODE",
                    message="প্রদত্ত 2FA Authenticator কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে।",
                    status=401,
                )

        # Enforce Smart Device Lock
        device, is_allowed, conflict_details = DeviceService.register_or_verify_device(
            user=user,
            fingerprint=fp,
            name=device_name,
            user_agent=user_agent,
            ip=ip_address,
            device_type=device_type
        )

        if not is_allowed:
            # 3rd device detected: raise DeviceLimitExceededException (status 409)
            raise DeviceLimitExceededException(details=conflict_details)

        # Generate JWT access & refresh tokens
        roles = list(user.user_roles.values_list('role_id', flat=True))
        user_ver = get_user_token_version(user.id, user)
        session_id = uuid.uuid4()
        session_ttl_seconds = (86400 * 30) if remember_me else 86400
        access_token = sign_payload({
            "sub": str(user.id),
            "email": user.email,
            "phone": user.phone,
            "roles": roles,
            "ver": user_ver,
            "device_id": str(device.id),
            "sid": str(session_id),
        }, "access", expires_in=900)

        refresh_token = sign_payload({
            "sub": str(user.id),
            "sid": str(session_id),
            "rem": bool(remember_me),
        }, "refresh", expires_in=session_ttl_seconds)
        refresh_hash = hashlib.sha256(refresh_token.encode('utf-8')).hexdigest()

        UserSession.objects.create(
            id=session_id,
            user=user,
            device=device,
            refresh_token_hash=refresh_hash,
            ip_address=ip_address,
            expires_at=datetime.now(timezone.utc) + timedelta(seconds=session_ttl_seconds),
            is_revoked=False
        )

        user.last_login = datetime.now(timezone.utc)
        user.save(update_fields=['last_login'])

        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "Bearer",
            "expires_in": 900,
            "remember_me": bool(remember_me),
            "registered_slot": device.slot_number,
            "device_id": str(device.id),
            "user": {
                "id": str(user.id),
                "email": user.email,
                "phone": user.phone,
                "first_name": user.first_name,
                "last_name": user.last_name,
                "curriculum_type": getattr(user, "curriculum_type", ""),
                "grade_level": getattr(user, "grade_level", ""),
                "totp_enabled": bool(getattr(user, "totp_enabled", False)),
                "roles": roles,
                "is_staff": user.is_staff,
                "is_superuser": user.is_superuser,
            }
        }

    @staticmethod
    def refresh_token(
        refresh_token_str: str,
        ip_address: str = "127.0.0.1",
        user_agent: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Rotates refresh tokens atomically with reuse detection:
        - Issues a fresh access_token AND new refresh_token while updating UserSession.refresh_token_hash.
        - If an already-rotated refresh token is replayed, revokes the entire session immediately.
        """
        if not refresh_token_str:
            raise UnauthorizedException(details={"message": "রিফ্রেশ টোকেন প্রদান করুন।"})

        payload = verify_token(refresh_token_str, expected_type="refresh")
        if not payload:
            raise UnauthorizedException(details={"message": "অবৈধ বা মেয়াদোত্তীর্ণ রিফ্রেশ টোকেন।"})

        user_id = payload.get("sub")
        user = User.objects.filter(id=user_id, is_active=True).first()
        if not user:
            raise UnauthorizedException(details={"message": "ব্যবহারকারী পাওয়া যায়নি।"})

        refresh_hash = hashlib.sha256(refresh_token_str.encode('utf-8')).hexdigest()
        now = datetime.now(timezone.utc)
        norm_ip = _normalize_client_ip(ip_address) or "127.0.0.1"

        err_msg: Optional[str] = None
        err_code: Optional[str] = None
        new_access_token: Optional[str] = None
        new_refresh_token: Optional[str] = None
        session_id_str: Optional[str] = None

        with transaction.atomic():
            session = (
                UserSession.objects.select_related("device")
                .select_for_update()
                .filter(refresh_token_hash=refresh_hash)
                .first()
            )
            if not session:
                reused_sid = cache.get(f"rotated_rt:{refresh_hash}") or payload.get("sid")
                if reused_sid:
                    try:
                        sid_uuid = uuid.UUID(str(reused_sid))
                        compromised = UserSession.objects.select_for_update().filter(id=sid_uuid).first()
                        if compromised and (
                            cache.get(f"rotated_rt:{refresh_hash}")
                            or compromised.refresh_token_hash != refresh_hash
                        ):
                            compromised.is_revoked = True
                            compromised.save(update_fields=["is_revoked"])
                            cache.set(f"revoked_sess:{sid_uuid}", True, timeout=86400)
                            err_code = "TOKEN_REVOKED"
                            err_msg = "নিরাপত্তার স্বার্থে আপনার এই লগইন সেশনটি বন্ধ করা হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।"
                    except (ValueError, TypeError):
                        pass
                if not err_msg:
                    err_code = "TOKEN_REVOKED"
                    err_msg = "নিরাপত্তার জন্য আপনার এই লগইন সেশনটি বন্ধ করা হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।"
            elif session.device and not session.device.is_active:
                err_code = "DEVICE_REVOKED"
                err_msg = "একটি অ্যাকাউন্টে সর্বোচ্চ ২টি ডিভাইসে একসাথে লগইন রাখা যায়। অন্য একটি ডিভাইসে লগইন করায় এই ডিভাইসের সেশন বন্ধ হয়েছে। আবার পড়তে চাইলে পুনরায় লগইন করুন।"
            elif session.is_revoked or cache.get(f"revoked_sess:{session.id}"):
                err_code = "TOKEN_REVOKED"
                err_msg = "নিরাপত্তার জন্য আপনার এই লগইন সেশনটি বন্ধ করা হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।"
            elif session.expires_at and session.expires_at <= now:
                err_code = "SESSION_EXPIRED"
                err_msg = "নিরাপত্তার জন্য আপনার লগইন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।"
            else:
                roles = list(user.user_roles.values_list('role_id', flat=True))
                user_ver = get_user_token_version(user.id, user)
                session_id_str = str(session.id)
                new_access_token = sign_payload({
                    "sub": str(user.id),
                    "email": user.email,
                    "phone": user.phone,
                    "roles": roles,
                    "ver": user_ver,
                    "device_id": str(session.device.id) if session.device else None,
                    "sid": session_id_str,
                }, "access", expires_in=900)
                remember_flag = bool(payload.get("rem", True))
                refresh_ttl = (86400 * 30) if remember_flag else 86400
                new_refresh_token = sign_payload({
                    "sub": str(user.id),
                    "sid": session_id_str,
                    "rem": remember_flag,
                }, "refresh", expires_in=refresh_ttl)
                new_refresh_hash = hashlib.sha256(new_refresh_token.encode('utf-8')).hexdigest()
                session.refresh_token_hash = new_refresh_hash
                session.ip_address = norm_ip
                session.expires_at = now + timedelta(seconds=refresh_ttl)
                session.save(update_fields=["refresh_token_hash", "ip_address", "expires_at"])

        if err_msg is not None:
            raise UnauthorizedException(
                message=err_msg,
                details={"code": err_code or "TOKEN_REVOKED"},
            )

        if session_id_str:
            cache.set(f"rotated_rt:{refresh_hash}", session_id_str, timeout=86400 * 30)

        return {
            "access_token": new_access_token,
            "refresh_token": new_refresh_token,
            "token_type": "Bearer",
            "expires_in": 900,
        }

    @staticmethod
    def logout(
        user: Optional[User] = None,
        refresh_token_str: Optional[str] = None,
        device_id: Optional[str] = None,
        session_id: Optional[str] = None,
        logout_all: bool = False,
    ) -> Dict[str, Any]:
        """
        Revokes the targeted session/device without disrupting the user's other active devices,
        or revokes all sessions & increments global User.token_version when logout_all=True (or no target specified).
        """
        with transaction.atomic():
            from apps.core_platform.notifications import deactivate_push_tokens_for_user

            if logout_all or (user and not refresh_token_str and not device_id and not session_id):
                qs = UserSession.objects.filter(user=user, is_revoked=False)
                for sid in qs.values_list("id", flat=True):
                    cache.set(f"revoked_sess:{sid}", True, timeout=86400)
                qs.update(is_revoked=True)
                deactivate_push_tokens_for_user(user, all_devices=True)
                bump_user_token_version(user.id)
            elif refresh_token_str:
                refresh_hash = hashlib.sha256(refresh_token_str.encode('utf-8')).hexdigest()
                qs = UserSession.objects.filter(refresh_token_hash=refresh_hash)
                if user:
                    qs = qs.filter(user=user)
                sids = list(qs.values_list("id", flat=True))
                if not sids:
                    # Also resolve session if refresh_token was already rotated
                    sid_candidate = cache.get(f"rotated_rt:{refresh_hash}")
                    if not sid_candidate:
                        parsed = verify_token(refresh_token_str, expected_type="refresh")
                        sid_candidate = parsed.get("sid") if parsed else None
                    if sid_candidate:
                        try:
                            sid_uuid = uuid.UUID(str(sid_candidate))
                            qs = UserSession.objects.filter(id=sid_uuid)
                            if user:
                                qs = qs.filter(user=user)
                            sids = list(qs.values_list("id", flat=True))
                        except (ValueError, TypeError):
                            pass
                for sess_row in qs.select_related("user", "device"):
                    if sess_row.user and sess_row.device and sess_row.device.device_fingerprint:
                        deactivate_push_tokens_for_user(
                            sess_row.user,
                            device_fingerprint=sess_row.device.device_fingerprint,
                        )
                for sid in sids:
                    cache.set(f"revoked_sess:{sid}", True, timeout=86400)
                qs.update(is_revoked=True)
            elif user and device_id:
                qs = UserSession.objects.filter(user=user, device_id=device_id)
                for sid in qs.values_list("id", flat=True):
                    cache.set(f"revoked_sess:{sid}", True, timeout=86400)
                qs.update(is_revoked=True)
                dev = UserDevice.objects.filter(id=device_id, user=user).first()
                if dev and dev.device_fingerprint:
                    deactivate_push_tokens_for_user(user, device_fingerprint=dev.device_fingerprint)
            elif session_id:
                try:
                    sid_uuid = uuid.UUID(str(session_id))
                    qs = UserSession.objects.filter(id=sid_uuid)
                    if user:
                        qs = qs.filter(user=user)
                    for sess_row in qs.select_related("user", "device"):
                        if sess_row.user and sess_row.device and sess_row.device.device_fingerprint:
                            deactivate_push_tokens_for_user(
                                sess_row.user,
                                device_fingerprint=sess_row.device.device_fingerprint,
                            )
                    for sid in qs.values_list("id", flat=True):
                        cache.set(f"revoked_sess:{sid}", True, timeout=86400)
                    qs.update(is_revoked=True)
                except (ValueError, TypeError):
                    pass

        return {
            "success": True,
            "message": "সফলভাবে লগআউট সম্পন্ন হয়েছে।"
        }

    @staticmethod
    def list_user_sessions(user: User, current_session_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Lists active non-revoked, non-expired sessions for the authenticated customer."""
        now = datetime.now(timezone.utc)
        sessions = (
            UserSession.objects.select_related("device")
            .filter(user=user, is_revoked=False, expires_at__gt=now)
            .order_by("-created_at")[:25]
        )
        cur_sid = str(current_session_id) if current_session_id else ""
        return [
            {
                "id": str(s.id),
                "device_id": str(s.device_id) if s.device_id else None,
                "device_name": s.device.device_name if s.device else "Web Session",
                "device_type": s.device.device_type if s.device else "WEB",
                "ip_address": s.ip_address,
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "expires_at": s.expires_at.isoformat() if s.expires_at else None,
                "is_current": bool(cur_sid and str(s.id) == cur_sid),
            }
            for s in sessions
        ]

    @staticmethod
    def revoke_other_sessions(user: User, current_session_id: Optional[str] = None) -> Dict[str, Any]:
        """Revokes all active sessions belonging to the user except the current session."""
        with transaction.atomic():
            qs = UserSession.objects.filter(user=user, is_revoked=False)
            if current_session_id:
                try:
                    cur_uuid = uuid.UUID(str(current_session_id))
                    qs = qs.exclude(id=cur_uuid)
                except (ValueError, TypeError):
                    pass
            sids = list(qs.values_list("id", flat=True))
            for sid in sids:
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            revoked_count = qs.update(is_revoked=True)

        return {
            "success": True,
            "revoked_count": revoked_count,
            "message": f"অন্যান্য {revoked_count}টি সক্রিয় সেশন সফলভাবে লগআউট করা হয়েছে।",
        }

    @staticmethod
    def change_password(
        user: User,
        current_password: str,
        new_password: str,
        confirm_password: str,
        current_session_id: Optional[str] = None,
        current_device_id: Optional[str] = None,
        ip_address: str = "127.0.0.1",
    ) -> Dict[str, Any]:
        """Authenticated password change: checks current password, enforces strength policy,
        revokes other sessions, rotates token_version, issues fresh current session tokens,
        and sends password-change notification email."""
        if user.has_usable_password():
            if not current_password or not check_password(current_password, user.password):
                raise PorasunaException(
                    code="INVALID_CURRENT_PASSWORD",
                    message="বর্তমান পাসওয়ার্ডটি সঠিক নয়।",
                    status=400,
                )

        PasswordResetService._validate_password_policy(new_password, confirm_password)
        if user.has_usable_password() and check_password(new_password, user.password):
            raise PorasunaException(
                code="PASSWORD_UNCHANGED",
                message="নতুন পাসওয়ার্ডটি বর্তমান পাসওয়ার্ডের চেয়ে ভিন্ন হতে হবে।",
                status=422,
            )

        now = datetime.now(timezone.utc)
        norm_ip = _normalize_client_ip(ip_address) or "127.0.0.1"
        fresh_access_token = None
        fresh_refresh_token = None
        revoked_count = 0

        with transaction.atomic():
            locked_user = User.objects.select_for_update().get(id=user.id)
            locked_user.set_password(new_password)
            locked_user.token_version = int(getattr(locked_user, "token_version", 0) or 0) + 1
            locked_user.save(update_fields=["password", "token_version"])
            cache.set(f"user_ver:{locked_user.id}", int(locked_user.token_version), timeout=86400 * 30)

            others_qs = UserSession.objects.filter(user=locked_user, is_revoked=False)
            cur_sess = None
            if current_session_id:
                try:
                    cur_uuid = uuid.UUID(str(current_session_id))
                    cur_sess = UserSession.objects.select_for_update().filter(
                        id=cur_uuid, user=locked_user, is_revoked=False
                    ).first()
                    others_qs = others_qs.exclude(id=cur_uuid)
                except (ValueError, TypeError):
                    pass

            other_sids = list(others_qs.values_list("id", flat=True))
            for sid in other_sids:
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            revoked_count = others_qs.update(is_revoked=True)

            roles = list(locked_user.user_roles.values_list("role_id", flat=True))
            if cur_sess:
                rem_flag = not cur_sess.expires_at or (cur_sess.expires_at - now) > timedelta(days=2)
                ttl_secs = (86400 * 30) if rem_flag else 86400
                fresh_access_token = sign_payload({
                    "sub": str(locked_user.id),
                    "email": locked_user.email,
                    "phone": locked_user.phone,
                    "roles": roles,
                    "ver": int(locked_user.token_version),
                    "device_id": str(cur_sess.device_id) if cur_sess.device_id else current_device_id,
                    "sid": str(cur_sess.id),
                }, "access", expires_in=900)
                fresh_refresh_token = sign_payload({
                    "sub": str(locked_user.id),
                    "sid": str(cur_sess.id),
                    "rem": rem_flag,
                }, "refresh", expires_in=ttl_secs)
                cur_sess.refresh_token_hash = hashlib.sha256(fresh_refresh_token.encode("utf-8")).hexdigest()
                cur_sess.ip_address = norm_ip
                cur_sess.save(update_fields=["refresh_token_hash", "ip_address"])

        _dispatch_password_changed_email(locked_user.email, locked_user.get_full_name())

        resp: Dict[str, Any] = {
            "success": True,
            "revoked_other_sessions": revoked_count,
            "message": "আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে এবং অন্যান্য সেশন লগআউট করা হয়েছে।",
        }
        if fresh_access_token and fresh_refresh_token:
            resp["access_token"] = fresh_access_token
            resp["refresh_token"] = fresh_refresh_token
        return resp

    @staticmethod
    def setup_totp(user: User) -> Dict[str, Any]:
        """Generates a fresh Base32 TOTP secret + otpauth provisioning URI without enabling 2FA yet."""
        if not (user.is_staff or user.is_superuser):
            raise ForbiddenException(details={"message": "শুধুমাত্র অ্যাডমিন ও স্টাফ অ্যাকাউন্টের জন্য 2FA এনরোলমেন্ট সক্রিয় রয়েছে।"})
        secret = generate_totp_secret()
        user.totp_secret = secret
        user.totp_enabled = False
        user.save(update_fields=["totp_secret", "totp_enabled"])
        label = (user.email or user.phone or str(user.id)).replace(" ", "")
        uri = f"otpauth://totp/Porasuna:{label}?secret={secret}&issuer=Porasuna"
        return {
            "secret": secret,
            "otpauth_uri": uri,
            "totp_enabled": False,
        }

    @staticmethod
    def enable_totp(user: User, code: str) -> Dict[str, Any]:
        """Verifies Authenticator 6-digit code and activates 2FA on staff account."""
        if not (user.is_staff or user.is_superuser):
            raise ForbiddenException(details={"message": "শুধুমাত্র অ্যাডমিন ও স্টাফ অ্যাকাউন্টের জন্য 2FA সক্রিয় রয়েছে।"})
        if not user.totp_secret:
            raise PorasunaException(
                code="TOTP_NOT_INITIALIZED",
                message="প্রথমে 2FA সেটআপ শুরু করে QR/সিক্রেট তৈরি করুন।",
                status=400,
            )
        if not verify_totp_code(user.totp_secret, (code or "").strip()):
            raise PorasunaException(
                code="INVALID_TOTP_CODE",
                message="প্রদত্ত ৬ সংখ্যার 2FA কোডটি সঠিক নয়।",
                status=400,
            )
        user.totp_enabled = True
        user.save(update_fields=["totp_enabled"])
        return {"totp_enabled": True, "message": "টু-ফ্যাক্টর অথেনটিকেশন (2FA) সফলভাবে চালু হয়েছে।"}

    @staticmethod
    def disable_totp(user: User, password: str, code: str) -> Dict[str, Any]:
        """Disables 2FA after verifying current password and TOTP code."""
        if user.has_usable_password() and (not password or not check_password(password, user.password)):
            raise InvalidCredentialsException()
        if user.totp_enabled and user.totp_secret and not verify_totp_code(user.totp_secret, (code or "").strip()):
            raise PorasunaException(
                code="INVALID_TOTP_CODE",
                message="প্রদত্ত ৬ সংখ্যার 2FA কোডটি সঠিক নয়।",
                status=400,
            )
        user.totp_enabled = False
        user.totp_secret = ""
        user.save(update_fields=["totp_enabled", "totp_secret"])
        return {"totp_enabled": False, "message": "টু-ফ্যাক্টর অথেনটিকেশন (2FA) বন্ধ করা হয়েছে।"}

    @staticmethod
    def update_profile(
        user: User,
        first_name: Optional[str] = None,
        last_name: Optional[str] = None,
        curriculum_type: Optional[str] = None,
        grade_level: Optional[str] = None,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Browser",
    ) -> User:
        """Validates and updates editable student profile fields with immutable AuditLog."""
        update_fields: List[str] = []
        changed_payload: Dict[str, Any] = {}

        if first_name is not None:
            clean_first = re.sub(r"\s+", " ", str(first_name)).strip()
            if not clean_first:
                raise PorasunaException(
                    code="VALIDATION_ERROR",
                    message="নামের প্রথম অংশ খালি রাখা যাবে না।",
                    details={"field": "first_name"},
                    status=422,
                )
            if len(clean_first) > 100:
                raise PorasunaException(
                    code="VALIDATION_ERROR",
                    message="নামের প্রথম অংশ সর্বোচ্চ ১০০ অক্ষরের হতে পারবে।",
                    details={"field": "first_name"},
                    status=422,
                )
            if clean_first != user.first_name:
                user.first_name = clean_first
                update_fields.append("first_name")
                changed_payload["first_name"] = clean_first

        if last_name is not None:
            clean_last = re.sub(r"\s+", " ", str(last_name)).strip()
            if len(clean_last) > 100:
                raise PorasunaException(
                    code="VALIDATION_ERROR",
                    message="নামের শেষ অংশ সর্বোচ্চ ১০০ অক্ষরের হতে পারবে।",
                    details={"field": "last_name"},
                    status=422,
                )
            if clean_last != (user.last_name or ""):
                user.last_name = clean_last
                update_fields.append("last_name")
                changed_payload["last_name"] = clean_last

        def _validate_academic_tag(field_name: str, raw_val: str) -> str:
            cleaned = re.sub(r"\s+", " ", str(raw_val)).strip()
            if len(cleaned) > 30:
                raise PorasunaException(
                    code="VALIDATION_ERROR",
                    message=f"{field_name} সর্বোচ্চ ৩০ অক্ষরের হতে পারবে।",
                    details={"field": field_name},
                    status=422,
                )
            if cleaned and not re.match(r"^[A-Za-z0-9_\-\s]+$", cleaned):
                raise PorasunaException(
                    code="VALIDATION_ERROR",
                    message="একাডেমিক তথ্যে অনুমোদিত নয় এমন চিহ্ন রয়েছে।",
                    details={"field": field_name},
                    status=422,
                )
            return cleaned.upper() if cleaned else ""

        if curriculum_type is not None:
            clean_curr = _validate_academic_tag("curriculum_type", curriculum_type)
            if clean_curr != (getattr(user, "curriculum_type", "") or ""):
                user.curriculum_type = clean_curr
                update_fields.append("curriculum_type")
                changed_payload["curriculum_type"] = clean_curr

        if grade_level is not None:
            clean_grade = _validate_academic_tag("grade_level", grade_level)
            if clean_grade != (getattr(user, "grade_level", "") or ""):
                user.grade_level = clean_grade
                update_fields.append("grade_level")
                changed_payload["grade_level"] = clean_grade

        if update_fields:
            user.save(update_fields=[*update_fields, "updated_at"])
            from apps.core_platform.models import AuditLog

            AuditLog.objects.create(
                actor_user=user,
                action="PROFILE_UPDATE",
                resource_type="User",
                resource_id=str(user.id),
                ip_address=_normalize_client_ip(ip_address) or "127.0.0.1",
                user_agent=user_agent or "Browser",
                payload=changed_payload,
            )

        return user

    @staticmethod
    def delete_own_account(
        user: User,
        password: Optional[str] = None,
        confirm_delete: bool = False,
        reason: str = "",
        ip_address: str = "127.0.0.1",
        user_agent: str = "Browser",
    ) -> Dict[str, Any]:
        """
        Soft-deletes and anonymizes a customer account for Play Store / App Store
        account deletion compliance while preserving financial/order FK integrity.
        """
        if user.is_staff or user.is_superuser:
            raise PorasunaException(
                code="STAFF_ACCOUNT_DELETE_BLOCKED",
                message="অ্যাডমিন বা স্টাফ অ্যাকাউন্ট নিজে থেকে মুছে ফেলা যাবে না। সুপার অ্যাডমিনের সাথে যোগাযোগ করুন।",
                status=403,
            )

        if user.has_usable_password():
            if not password or not user.check_password(password):
                raise InvalidCredentialsException(
                    message="অ্যাকাউন্ট মুছতে সঠিক বর্তমান পাসওয়ার্ড প্রদান করুন।"
                )
        elif not confirm_delete:
            raise PorasunaException(
                code="VALIDATION_ERROR",
                message="অ্যাকাউন্ট মুছে ফেলার নিশ্চিতকরণ (confirm_delete=true) আবশ্যক।",
                details={"field": "confirm_delete"},
                status=422,
            )

        from apps.core_platform.models import AuditLog
        from apps.core_platform.notifications import deactivate_push_tokens_for_user

        with transaction.atomic():
            # Revoke all active sessions & devices
            sess_qs = UserSession.objects.filter(user=user, is_revoked=False)
            for sid in sess_qs.values_list("id", flat=True):
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            revoked_sessions = sess_qs.update(is_revoked=True)

            dev_qs = UserDevice.objects.filter(user=user, is_active=True)
            for did in dev_qs.values_list("id", flat=True):
                cache.set(f"revoked_dev:{did}", True, timeout=86400)
            revoked_devices = dev_qs.update(is_active=False)

            deactivate_push_tokens_for_user(user, all_devices=True)

            # Anonymize PII while keeping immutable order/invoice FKs intact
            user.email = None
            user.phone = None
            user.first_name = "Deleted"
            user.last_name = "User"
            user.avatar_url = None
            user.curriculum_type = ""
            user.grade_level = ""
            user.email_verified = False
            user.phone_verified = False
            user.totp_secret = ""
            user.totp_enabled = False
            user.is_active = False
            user.set_unusable_password()
            user.token_version = (user.token_version or 0) + 1
            user.save()
            cache.set(f"user_ver:{user.id}", user.token_version, timeout=86400 * 30)

            AuditLog.objects.create(
                actor_user=user,
                action="ACCOUNT_SELF_DELETE",
                resource_type="User",
                resource_id=str(user.id),
                ip_address=_normalize_client_ip(ip_address) or "127.0.0.1",
                user_agent=(user_agent or "Browser")[:500],
                payload={
                    "revoked_sessions": revoked_sessions,
                    "revoked_devices": revoked_devices,
                    "reason": (reason or "")[:200],
                },
            )

        return {
            "deleted": True,
            "message": "আপনার অ্যাকাউন্টটি সফলভাবে মুছে ফেলা ও অ্যানোনিমাইজ করা হয়েছে।",
        }

    @staticmethod
    def social_login(
        provider: str,
        token: str,
        fingerprint: Optional[str] = None,
        device_name: str = "Web Browser",
        device_type: str = "WEB",
        user_agent: str = "Browser",
        ip_address: str = "127.0.0.1",
    ) -> Dict[str, Any]:
        """
        Authenticates or registers a user via Google or Facebook OAuth token,
        enforcing Smart 2-Device Lock and issuing Porasuna JWT tokens.
        """
        import os as _os
        import sys as _sys
        import json as _json
        from urllib import request as urlrequest, parse as urlparse
        from django.conf import settings as django_settings

        _settings_mod = (
            getattr(django_settings, "SETTINGS_MODULE", None)
            or _os.environ.get("DJANGO_SETTINGS_MODULE", "")
            or ""
        )
        _in_test_runner = "test" in _sys.argv or "pytest" in _sys.modules or bool(_os.getenv("TESTING"))
        _strict_oauth_config = (
            not getattr(django_settings, "DEBUG", False)
            and (not _in_test_runner or str(_settings_mod).endswith(".prod"))
        )

        prov = (provider or "").strip().lower()
        if prov not in {"google", "facebook"}:
            raise PorasunaException(code="UNSUPPORTED_PROVIDER", message="অসমর্থিত সোশ্যাল লগইন প্রোভাইডার।", status=400)
        from apps.users_auth.models import GlobalAuthSetting
        if prov == "google" and not GlobalAuthSetting.is_google_login_enabled():
            raise PorasunaException(
                code="SOCIAL_LOGIN_DISABLED",
                message="Google দিয়ে লগইন বর্তমানে অ্যাডমিন দ্বারা বন্ধ (OFF) রাখা হয়েছে।",
                status=400,
            )
        if prov == "facebook" and not GlobalAuthSetting.is_facebook_login_enabled():
            raise PorasunaException(
                code="SOCIAL_LOGIN_DISABLED",
                message="Facebook দিয়ে লগইন বর্তমানে অ্যাডমিন দ্বারা বন্ধ (OFF) রাখা হয়েছে।",
                status=400,
            )
        if not token or not token.strip():
            raise PorasunaException(code="TOKEN_REQUIRED", message="সোশ্যাল অ্যাক্সেস টোকেন আবশ্যক।", status=422)

        email = None
        first_name = ""
        last_name = ""

        if prov == "google":
            expected_aud_raw = (
                getattr(django_settings, "GOOGLE_OAUTH_CLIENT_ID", "")
                or _os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")
                or _os.environ.get("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "")
            ).strip()
            allowed_auds = parse_allowed_google_client_ids(expected_aud_raw)
            if _strict_oauth_config and not allowed_auds:
                raise PorasunaException(
                    code="SOCIAL_CONFIG_ERROR",
                    message="Google OAuth ক্লায়েন্ট আইডি কনফিগার করা নেই।",
                    status=503,
                )
            info = None
            raw_tok = token.strip()
            try:
                req = urlrequest.Request(
                    f"https://oauth2.googleapis.com/tokeninfo?id_token={urlparse.quote(raw_tok)}",
                    headers={"Accept": "application/json"},
                )
                with urlrequest.urlopen(req, timeout=8) as resp:
                    info = _json.loads(resp.read().decode("utf-8"))
                if allowed_auds and info.get("aud") not in allowed_auds:
                    raise UnauthorizedException(details={"message": "Google ক্লায়েন্ট আইডি মেলেনি।"})
            except UnauthorizedException:
                raise
            except Exception:
                # Fallback for Google OAuth2 access_token: verify audience via tokeninfo?access_token first
                try:
                    treq = urlrequest.Request(
                        f"https://oauth2.googleapis.com/tokeninfo?access_token={urlparse.quote(raw_tok)}",
                        headers={"Accept": "application/json"},
                    )
                    with urlrequest.urlopen(treq, timeout=8) as resp:
                        info = _json.loads(resp.read().decode("utf-8"))
                    if (
                        allowed_auds
                        and info.get("aud") not in allowed_auds
                        and info.get("azp") not in allowed_auds
                    ):
                        raise UnauthorizedException(details={"message": "Google ক্লায়েন্ট আইডি মেলেনি।"})
                    if not info.get("given_name") and not info.get("name"):
                        try:
                            ureq = urlrequest.Request(
                                "https://www.googleapis.com/oauth2/v3/userinfo",
                                headers={"Authorization": f"Bearer {raw_tok}", "Accept": "application/json"},
                            )
                            with urlrequest.urlopen(ureq, timeout=8) as uresp:
                                uinfo = _json.loads(uresp.read().decode("utf-8"))
                                if uinfo.get("email") and info.get("email") and uinfo["email"].lower() == info["email"].lower():
                                    info.update(uinfo)
                        except Exception:
                            pass
                except UnauthorizedException:
                    raise
                except Exception:
                    raise UnauthorizedException(details={"message": "Google টোকেন যাচাই করা যায়নি। পুনরায় চেষ্টা করুন।"})

            if str(info.get("email_verified", "")).lower() not in {"true", "1"}:
                raise UnauthorizedException(details={"message": "আপনার Google ইমেইলটি ভেরিফাইড নয়।"})

            email = (info.get("email") or "").lower().strip()
            first_name = (info.get("given_name") or info.get("name") or "").strip()
            last_name = (info.get("family_name") or "").strip()

        elif prov == "facebook":
            fb_app_id = (
                getattr(django_settings, "FACEBOOK_APP_ID", "")
                or _os.environ.get("FACEBOOK_APP_ID", "")
                or _os.environ.get("NEXT_PUBLIC_FACEBOOK_APP_ID", "")
            ).strip()
            fb_app_secret = (
                getattr(django_settings, "FACEBOOK_APP_SECRET", "")
                or _os.environ.get("FACEBOOK_APP_SECRET", "")
            ).strip()
            if _strict_oauth_config and (not fb_app_id or not fb_app_secret):
                raise PorasunaException(
                    code="SOCIAL_CONFIG_ERROR",
                    message="Facebook OAuth কনফিগারেশন সম্পূর্ণ নয়।",
                    status=503,
                )

            raw_fb_tok = token.strip()
            expected_fb_user_id = None
            if fb_app_id and fb_app_secret:
                try:
                    app_access_tok = f"{fb_app_id}|{fb_app_secret}"
                    dbg_url = (
                        "https://graph.facebook.com/debug_token"
                        f"?input_token={urlparse.quote(raw_fb_tok)}"
                        f"&access_token={urlparse.quote(app_access_tok)}"
                    )
                    with urlrequest.urlopen(urlrequest.Request(dbg_url), timeout=8) as dbg_resp:
                        dbg_data = _json.loads(dbg_resp.read().decode("utf-8")).get("data", {})
                    if not dbg_data.get("is_valid") or str(dbg_data.get("app_id", "")) != str(fb_app_id):
                        raise UnauthorizedException(details={"message": "Facebook অ্যাপ আইডি যাচাই ব্যর্থ হয়েছে।"})
                    expected_fb_user_id = str(dbg_data.get("user_id") or "")
                except UnauthorizedException:
                    raise
                except Exception:
                    raise UnauthorizedException(details={"message": "Facebook টোকেন যাচাই করা যায়নি। পুনরায় চেষ্টা করুন।"})

            try:
                fb_url = (
                    "https://graph.facebook.com/me?fields=id,name,email,first_name,last_name"
                    f"&access_token={urlparse.quote(raw_fb_tok)}"
                )
                with urlrequest.urlopen(urlrequest.Request(fb_url), timeout=8) as resp:
                    info = _json.loads(resp.read().decode("utf-8"))
            except Exception:
                raise UnauthorizedException(details={"message": "Facebook টোকেন যাচাই করা যায়নি। পুনরায় চেষ্টা করুন।"})

            if expected_fb_user_id and str(info.get("id", "")) != expected_fb_user_id:
                raise UnauthorizedException(details={"message": "Facebook ইউজার আইডি মেলেনি।"})

            email = (info.get("email") or "").lower().strip()
            first_name = (info.get("first_name") or info.get("name") or "").strip()
            last_name = (info.get("last_name") or "").strip()

        if not email:
            raise PorasunaException(
                code="SOCIAL_EMAIL_MISSING",
                message="সোশ্যাল অ্যাকাউন্ট থেকে ইমেইল পাওয়া যায়নি। অনুগ্রহ করে ইমেইল পারমিশন দিন বা ইমেইল দিয়ে লগইন করুন।",
                status=422,
            )

        user = User.objects.filter(email=email).first()
        if not user:
            with transaction.atomic():
                user = User.objects.create(
                    email=email,
                    first_name=first_name or email.split("@")[0],
                    last_name=last_name,
                    password=make_password(None),
                    is_active=True,
                    email_verified=(prov == "google"),
                )
                customer_role, _ = Role.objects.get_or_create(
                    id="CUSTOMER",
                    defaults={"name": "শিক্ষার্থী / ক্রেতা (Customer)", "description": "Standard E-Book Reader & Buyer"},
                )
                UserRole.objects.get_or_create(user=user, role=customer_role)

        if not user.is_active:
            raise PorasunaException(code="USER_SUSPENDED", message="আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত রয়েছে।", status=403)

        fp = DeviceService._resolve_effective_fingerprint(
            fingerprint,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        device, is_allowed, conflict_details = DeviceService.register_or_verify_device(
            user=user,
            fingerprint=fp,
            name=device_name,
            user_agent=user_agent,
            ip=ip_address,
            device_type=device_type,
        )
        if not is_allowed:
            raise DeviceLimitExceededException(details=conflict_details)

        roles = list(user.user_roles.values_list("role_id", flat=True))
        user_ver = get_user_token_version(user.id, user)
        session_id = uuid.uuid4()
        access_token = sign_payload({
            "sub": str(user.id),
            "email": user.email,
            "phone": user.phone,
            "roles": roles,
            "ver": user_ver,
            "device_id": str(device.id),
            "sid": str(session_id),
        }, "access", expires_in=900)

        refresh_token = sign_payload({
            "sub": str(user.id),
            "sid": str(session_id),
        }, "refresh", expires_in=86400 * 30)

        refresh_hash = hashlib.sha256(refresh_token.encode("utf-8")).hexdigest()
        UserSession.objects.create(
            id=session_id,
            user=user,
            device=device,
            refresh_token_hash=refresh_hash,
            ip_address=ip_address,
            expires_at=datetime.now(timezone.utc) + timedelta(days=30),
            is_revoked=False,
        )

        user.last_login = datetime.now(timezone.utc)
        user.save(update_fields=["last_login"])

        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "Bearer",
            "expires_in": 900,
            "registered_slot": device.slot_number,
            "device_id": str(device.id),
            "user": {
                "id": str(user.id),
                "email": user.email,
                "phone": user.phone,
                "first_name": user.first_name,
                "last_name": user.last_name,
                "roles": roles,
                "is_staff": user.is_staff,
                "is_superuser": user.is_superuser,
            },
        }


def _dispatch_password_changed_email(to_email: Optional[str], user_name: str = "") -> None:
    """Dispatches password-change alert email via ARQ when enabled, falling back safely to sync."""
    clean_email = (to_email or "").strip().lower()
    if not clean_email or "@" not in clean_email:
        return
    try:
        from workers.high_priority import enqueue_arq_task
        if enqueue_arq_task("send_security_notification_task", clean_email, user_name=user_name):
            return
    except Exception:
        pass
    try:
        from apps.users_auth.email import send_password_changed_notification_email
        send_password_changed_notification_email(clean_email, user_name=user_name)
    except Exception as err:
        logger.warning(f"Password change alert email fallback failed for {clean_email}: {err}")


def cleanup_expired_auth_records(
    session_grace_days: int = 7,
    otp_grace_hours: int = 24,
) -> Dict[str, int]:
    """Prunes expired/revoked UserSession and expired/consumed OTPVerification records."""
    now = datetime.now(timezone.utc)
    sess_cutoff = now - timedelta(days=session_grace_days)
    otp_cutoff = now - timedelta(hours=otp_grace_hours)

    deleted_sessions, _ = UserSession.objects.filter(
        Q(expires_at__lt=sess_cutoff) | (Q(is_revoked=True) & Q(created_at__lt=sess_cutoff))
    ).delete()
    deleted_otps, _ = OTPVerification.objects.filter(
        Q(expires_at__lt=otp_cutoff) | (Q(is_consumed=True) & Q(created_at__lt=otp_cutoff))
    ).delete()

    logger.info(
        f"[AUTH PRUNE] Deleted {deleted_sessions} expired sessions and {deleted_otps} stale OTP records."
    )
    return {
        "deleted_sessions": int(deleted_sessions),
        "deleted_otps": int(deleted_otps),
    }


class PasswordResetService:
    """
    Secure Email & Mobile OTP Password Reset Pipeline:
    - Cryptographically random 6-digit OTP (secrets.randbelow), 5-minute TTL, SHA-256 hashed storage only
    - Single-use OTP, max 5 wrong attempts, 60s resend cooldown, rate limiting, previous-OTP invalidation
    - Account enumeration protection via generic response on forgot-password
    - Short-lived single-use reset authorization token + full session/JWT invalidation + security alert email on password change
    """

    OTP_TTL_SECONDS = 300        # 5 minutes
    MAX_OTP_ATTEMPTS = 5         # 5 incorrect attempts max
    RESEND_COOLDOWN_SECONDS = 60 # 60 seconds resend cooldown
    RATE_LIMIT_MAX = 5           # 5 requests per 15 min per identifier / IP
    RATE_LIMIT_WINDOW = 900      # 15 minutes
    GENERIC_SENT_MESSAGE = (
        "If an account exists with this email address, "
        "a password reset verification code has been sent."
    )

    @staticmethod
    def _validate_email_format(email: str) -> str:
        clean = (email or "").strip().lower()
        if not clean or not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", clean):
            raise PorasunaException(
                code="INVALID_EMAIL_FORMAT",
                message="অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা প্রদান করুন। (Please enter a valid email address.)",
                status=422,
            )
        return clean

    @staticmethod
    def _resolve_target(
        email: Optional[str] = None,
        phone: Optional[str] = None,
        identifier: Optional[str] = None,
    ) -> Tuple[Optional[str], Optional[str], str]:
        """Returns (norm_email, norm_phone, rate_key) from email/phone/identifier."""
        raw_ident = (identifier or "").strip()
        raw_phone = (phone or "").strip()
        raw_email = (email or "").strip()

        if raw_phone:
            norm_p = normalize_phone(raw_phone)
            return None, norm_p, f"phone:{norm_p}"
        if raw_ident:
            if "@" in raw_ident:
                norm_e = PasswordResetService._validate_email_format(raw_ident)
                return norm_e, None, norm_e
            if re.match(r"^(?:\+?88)?01[3-9]\d{8}$", re.sub(r"\s+", "", raw_ident)):
                norm_p = normalize_phone(raw_ident)
                return None, norm_p, f"phone:{norm_p}"
            norm_e = PasswordResetService._validate_email_format(raw_ident)
            return norm_e, None, norm_e

        norm_e = PasswordResetService._validate_email_format(raw_email)
        return norm_e, None, norm_e

    @staticmethod
    def _validate_password_policy(new_password: str, confirm_password: str) -> None:
        if not new_password or new_password != confirm_password:
            raise PorasunaException(
                code="PASSWORD_MISMATCH",
                message="নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মেলেনি। (Passwords do not match.)",
                status=422,
            )
        checks = [
            len(new_password) >= 8,
            bool(re.search(r"[A-Z]", new_password)),
            bool(re.search(r"[a-z]", new_password)),
            bool(re.search(r"\d", new_password)),
            bool(re.search(r"[^A-Za-z0-9]", new_password)),
        ]
        if not all(checks):
            raise PorasunaException(
                code="WEAK_PASSWORD",
                message="পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং বড় হাতের অক্ষর, ছোট হাতের অক্ষর, সংখ্যা ও বিশেষ চিহ্ন থাকতে হবে।",
                status=422,
            )

    @staticmethod
    def _enforce_request_rate_limit(norm_email: str, ip_address: str, enforce_cooldown: bool = False) -> None:
        if enforce_cooldown:
            cd_key = f"pw_reset_cd:{norm_email}"
            if cache.get(cd_key):
                raise RateLimitExceededException(
                    details={
                        "retry_after_seconds": PasswordResetService.RESEND_COOLDOWN_SECONDS,
                        "message": "নতুন ওটিপি অনুরোধ করার আগে ৬০ সেকেন্ড অপেক্ষা করুন।",
                    }
                )

        ip_key = f"pw_reset_ip:{ip_address}"
        ip_cnt = cache.get(ip_key, 0)
        if ip_cnt >= PasswordResetService.RATE_LIMIT_MAX * 2:
            raise RateLimitExceededException(
                details={
                    "retry_after_seconds": PasswordResetService.RATE_LIMIT_WINDOW,
                    "message": "অনেক বেশি পাসওয়ার্ড রিসেট অনুরোধ করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
                }
            )
        cache.set(ip_key, ip_cnt + 1, timeout=PasswordResetService.RATE_LIMIT_WINDOW)

        em_key = f"pw_reset_rate:{norm_email}"
        em_cnt = cache.get(em_key, 0)
        if em_cnt >= PasswordResetService.RATE_LIMIT_MAX:
            raise RateLimitExceededException(
                details={
                    "retry_after_seconds": PasswordResetService.RATE_LIMIT_WINDOW,
                    "message": "১৫ মিনিটে সর্বোচ্চ ৫ বার পাসওয়ার্ড রিসেট ওটিপি অনুরোধ করা যাবে। পরে চেষ্টা করুন।",
                }
            )
        cache.set(em_key, em_cnt + 1, timeout=PasswordResetService.RATE_LIMIT_WINDOW)

    @staticmethod
    def _issue_reset_otp(
        norm_email: Optional[str],
        ip_address: str,
        enforce_cooldown: bool = False,
        norm_phone: Optional[str] = None,
        rate_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        import sys
        from apps.users_auth.models import GlobalAuthSetting
        from apps.users_auth.email import send_otp_email
        from apps.users_auth.sms import send_otp_sms

        target_key = rate_key or norm_email or (f"phone:{norm_phone}" if norm_phone else "")
        PasswordResetService._enforce_request_rate_limit(target_key, ip_address, enforce_cooldown=enforce_cooldown)

        policy = GlobalAuthSetting.get_otp_policy()
        if not policy.get("otp_enabled", True):
            raise PorasunaException(
                code="OTP_DISABLED",
                message="পাসওয়ার্ড রিসেট ওটিপি সেবাটি সাময়িকভাবে বন্ধ রয়েছে।",
                status=403,
            )

        user = None
        if norm_email:
            user = User.objects.filter(email=norm_email, is_active=True).first()
        elif norm_phone:
            user = User.objects.filter(phone=norm_phone, is_active=True).first()

        # Set resend cooldown either way to prevent timing/cooldown enumeration
        cache.set(f"pw_reset_cd:{target_key}", True, timeout=PasswordResetService.RESEND_COOLDOWN_SECONDS)

        if user:
            send_via_sms = False
            dest_email = user.email if user.email else norm_email
            if norm_phone and not norm_email:
                if policy.get("mobile_otp_enabled", False):
                    send_via_sms = True
                elif not (policy.get("email_otp_enabled", True) and dest_email):
                    dest_email = None
            elif not policy.get("email_otp_enabled", True):
                if policy.get("mobile_otp_enabled", False) and user.phone:
                    send_via_sms = True
                else:
                    dest_email = None

            if send_via_sms or dest_email:
                code = f"{secrets.randbelow(900000) + 100000}"
                code_hash = hashlib.sha256(code.encode("utf-8")).hexdigest()
                now = datetime.now(timezone.utc)
                expires_at = now + timedelta(seconds=PasswordResetService.OTP_TTL_SECONDS)
                clean_dest_email = dest_email.strip().lower() if dest_email else None
                rec_phone = user.phone or norm_phone

                with transaction.atomic():
                    inval_q = Q(otp_purpose="PASSWORD_RESET", is_consumed=False)
                    if clean_dest_email and rec_phone:
                        inval_q &= (Q(email=clean_dest_email) | Q(phone=rec_phone))
                    elif clean_dest_email:
                        inval_q &= Q(email=clean_dest_email)
                    elif rec_phone:
                        inval_q &= Q(phone=rec_phone)
                    OTPVerification.objects.filter(inval_q).update(is_consumed=True)
                    cache.set(f"pw_reset_revoked_before:{user.id}", time.time(), timeout=900)

                    otp_rec = OTPVerification.objects.create(
                        email=clean_dest_email if not send_via_sms else None,
                        phone=norm_phone or (rec_phone if send_via_sms else None),
                        channel="SMS" if send_via_sms else "EMAIL",
                        raw_code=None,
                        otp_code_hash=code_hash,
                        otp_purpose="PASSWORD_RESET",
                        attempts_count=0,
                        expires_at=expires_at,
                        is_consumed=False,
                        ip_address=ip_address,
                    )

                is_test_mode = GlobalAuthSetting.is_otp_test_mode_enabled()
                is_automated_test = "test" in sys.argv
                try:
                    if send_via_sms:
                        send_res = send_otp_sms(
                            rec_phone,
                            code,
                            purpose="পাসওয়ার্ড রিসেট",
                            expiry_seconds=PasswordResetService.OTP_TTL_SECONDS,
                        )
                    else:
                        send_res = send_otp_email(
                            clean_dest_email,
                            code,
                            purpose="PASSWORD_RESET",
                            allow_simulated=is_test_mode or is_automated_test,
                        )
                except Exception as deliv_err:
                    logger.error(f"Password reset delivery error for {target_key}: {deliv_err}")
                    send_res = {"success": False, "error": str(deliv_err)}
                if not is_test_mode and not is_automated_test and not send_res.get("success", False):
                    otp_rec.is_consumed = True
                    otp_rec.save(update_fields=["is_consumed"])
                    logger.error(f"Password reset OTP delivery failed for {target_key}: {send_res.get('error')}")

        return {
            "message": PasswordResetService.GENERIC_SENT_MESSAGE,
            "expires_in_seconds": PasswordResetService.OTP_TTL_SECONDS,
            "cooldown_seconds": PasswordResetService.RESEND_COOLDOWN_SECONDS,
        }

    @staticmethod
    def request_reset_otp(
        email: Optional[str] = None,
        ip_address: str = "127.0.0.1",
        phone: Optional[str] = None,
        identifier: Optional[str] = None,
    ) -> Dict[str, Any]:
        norm_email, norm_phone, rate_key = PasswordResetService._resolve_target(email, phone, identifier)
        return PasswordResetService._issue_reset_otp(
            norm_email,
            ip_address,
            enforce_cooldown=True,
            norm_phone=norm_phone,
            rate_key=rate_key,
        )

    @staticmethod
    def resend_reset_otp(
        email: Optional[str] = None,
        ip_address: str = "127.0.0.1",
        phone: Optional[str] = None,
        identifier: Optional[str] = None,
    ) -> Dict[str, Any]:
        norm_email, norm_phone, rate_key = PasswordResetService._resolve_target(email, phone, identifier)
        return PasswordResetService._issue_reset_otp(
            norm_email,
            ip_address,
            enforce_cooldown=True,
            norm_phone=norm_phone,
            rate_key=rate_key,
        )

    @staticmethod
    def _uniform_reset_otp_error() -> PorasunaException:
        return PorasunaException(
            code="INVALID_OTP_CODE",
            message="প্রদত্ত ওটিপি কোডটি সঠিক নয় অথবা মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।",
            status=400,
        )

    @staticmethod
    def verify_reset_otp(
        email: Optional[str] = None,
        otp_code: str = "",
        phone: Optional[str] = None,
        identifier: Optional[str] = None,
    ) -> Dict[str, Any]:
        norm_email, norm_phone, _ = PasswordResetService._resolve_target(email, phone, identifier)
        clean_code = (otp_code or "").strip()
        if not re.match(r"^\d{6}$", clean_code):
            raise PasswordResetService._uniform_reset_otp_error()

        now = datetime.now(timezone.utc)
        input_hash = hashlib.sha256(clean_code.encode("utf-8")).hexdigest()

        err_to_raise: Optional[PorasunaException] = None
        verified_otp_id: Optional[str] = None
        verified_channel: str = "EMAIL"
        matched_email: Optional[str] = norm_email
        matched_phone: Optional[str] = norm_phone

        filter_q = Q(otp_purpose="PASSWORD_RESET", is_consumed=False)
        if norm_email:
            filter_q &= Q(email=norm_email)
        elif norm_phone:
            filter_q &= Q(phone=norm_phone)

        with transaction.atomic():
            otp_rec = (
                OTPVerification.objects.select_for_update()
                .filter(filter_q)
                .order_by("-created_at")
                .first()
            )
            if not otp_rec:
                err_to_raise = PasswordResetService._uniform_reset_otp_error()
            elif otp_rec.expires_at < now:
                otp_rec.is_consumed = True
                otp_rec.save(update_fields=["is_consumed"])
                err_to_raise = PasswordResetService._uniform_reset_otp_error()
            elif otp_rec.attempts_count >= PasswordResetService.MAX_OTP_ATTEMPTS:
                otp_rec.is_consumed = True
                otp_rec.save(update_fields=["is_consumed"])
                err_to_raise = PasswordResetService._uniform_reset_otp_error()
            elif not hmac.compare_digest(str(otp_rec.otp_code_hash or ""), input_hash):
                otp_rec.attempts_count += 1
                if otp_rec.attempts_count >= PasswordResetService.MAX_OTP_ATTEMPTS:
                    otp_rec.is_consumed = True
                    otp_rec.save(update_fields=["attempts_count", "is_consumed"])
                else:
                    otp_rec.save(update_fields=["attempts_count"])
                err_to_raise = PasswordResetService._uniform_reset_otp_error()
            else:
                otp_rec.is_consumed = True
                otp_rec.save(update_fields=["is_consumed"])
                verified_otp_id = str(otp_rec.id)
                verified_channel = (otp_rec.channel or "EMAIL").upper()
                matched_email = otp_rec.email or matched_email
                matched_phone = otp_rec.phone or matched_phone

        if err_to_raise is not None:
            raise err_to_raise

        user = None
        if matched_email:
            user = User.objects.filter(email=matched_email, is_active=True).first()
        if not user and matched_phone:
            user = User.objects.filter(phone=matched_phone, is_active=True).first()
        if not user:
            raise PasswordResetService._uniform_reset_otp_error()

        upd_fields = []
        if verified_channel == "EMAIL" and user.email and not user.email_verified:
            user.email_verified = True
            upd_fields.append("email_verified")
        elif verified_channel == "SMS" and user.phone and not user.phone_verified:
            user.phone_verified = True
            upd_fields.append("phone_verified")
        if upd_fields:
            user.save(update_fields=upd_fields)

        reset_jti = uuid.uuid4().hex
        reset_token = sign_payload(
            {
                "sub": str(user.id),
                "email": user.email or "",
                "phone": user.phone or "",
                "otp_id": verified_otp_id,
                "jti": reset_jti,
                "issued_ts": time.time(),
            },
            "pw_reset",
            expires_in=600,
        )

        return {
            "verified": True,
            "reset_token": reset_token,
            "expires_in_seconds": 600,
            "message": "ভেরিফিকেশন সফল হয়েছে। এবার নতুন পাসওয়ার্ড সেট করুন।",
        }

    @staticmethod
    def reset_password(reset_token: str, new_password: str, confirm_password: str) -> Dict[str, Any]:
        PasswordResetService._validate_password_policy(new_password, confirm_password)

        payload = verify_token((reset_token or "").strip(), expected_type="pw_reset")
        if not payload:
            raise UnauthorizedException(
                details={"message": "পাসওয়ার্ড রিসেট সেশনের মেয়াদ শেষ বা অবৈধ। অনুগ্রহ করে পুনরায় ওটিপি ভেরিফাই করুন।"}
            )

        user_id = payload.get("sub")
        jti = payload.get("jti")
        issued_ts = payload.get("issued_ts", 0)
        norm_email = (payload.get("email") or "").lower().strip()
        norm_phone = (payload.get("phone") or "").strip()

        if not user_id or not jti:
            raise UnauthorizedException(details={"message": "অবৈধ পাসওয়ার্ড রিসেট টোকেন।"})

        revoked_before = cache.get(f"pw_reset_revoked_before:{user_id}")
        if revoked_before and float(issued_ts) < float(revoked_before):
            raise UnauthorizedException(
                details={"message": "নতুন ওটিপি অনুরোধ করায় এই রিসেট সেশনটি বাতিল হয়েছে।"}
            )

        # Single-use authorization guard
        if not cache.add(f"consumed_pw_reset:{jti}", True, timeout=900):
            raise UnauthorizedException(
                details={"message": "এই পাসওয়ার্ড রিসেট লিংক/টোকেন ইতোমধ্যেই ব্যবহৃত হয়েছে।"}
            )

        with transaction.atomic():
            u_q = Q(id=user_id, is_active=True)
            if norm_email:
                u_q &= Q(email=norm_email)
            elif norm_phone:
                u_q &= Q(phone=norm_phone)
            user = User.objects.select_for_update().filter(u_q).first()
            if not user:
                raise UnauthorizedException(details={"message": "ব্যবহারকারী পাওয়া যায়নি।"})

            user.set_password(new_password)
            user.save(update_fields=["password"])

            inval_q = Q(otp_purpose="PASSWORD_RESET", is_consumed=False)
            if user.email and user.phone:
                inval_q &= (Q(email=user.email) | Q(phone=user.phone))
            elif user.email:
                inval_q &= Q(email=user.email)
            elif user.phone:
                inval_q &= Q(phone=user.phone)
            OTPVerification.objects.filter(inval_q).update(is_consumed=True)

            active_sess_ids = list(
                UserSession.objects.filter(user=user, is_revoked=False).values_list("id", flat=True)
            )
            for sid in active_sess_ids:
                cache.set(f"revoked_sess:{sid}", True, timeout=86400)
            UserSession.objects.filter(id__in=active_sess_ids).update(is_revoked=True)

            bump_user_token_version(user.id)
            cache.set(f"pw_reset_revoked_before:{user.id}", time.time(), timeout=900)

        _dispatch_password_changed_email(user.email, user.get_full_name())

        return {
            "success": True,
            "message": "Your password has been reset successfully!",
        }
