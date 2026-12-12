# -*- coding: utf-8 -*-
"""
apps/commerce/manual_payments.py
Production Service Layer for Personal & Merchant bKash / Nagad Receiving Account Lifecycle,
Strict Customer Support Number Separation (01570263959), and Historical Period Management.
"""

import os
import re
from typing import Any, Dict, List, Optional, Tuple
from django.conf import settings as django_settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.commerce.models import (
    Payment,
    PaymentReceivingAccount,
    PaymentReceivingAccountPeriod,
)
from apps.core_platform.exceptions import PorasunaException, NotFoundException
from apps.core_platform.models import AuditLog, PlatformSetting


OFFICIAL_SUPPORT_CONTACT_NUMBER = "01570263959"
OFFICIAL_SUPPORT_DISPLAY = "01570263959"
OFFICIAL_SUPPORT_TEL = "tel:01570263959"

VALID_METHODS = {"BKASH", "NAGAD"}
VALID_ACCOUNT_TYPES = {"personal", "merchant", "agent"}

MANUAL_GATEWAY_SLOTS = {
    "manual_bkash": ("BKASH", "personal", "বিকাশ (পার্সোনাল)", "manual_bkash_enabled"),
    "merchant_bkash": ("BKASH", "merchant", "বিকাশ (মার্চেন্ট)", "merchant_bkash_enabled"),
    "manual_nagad": ("NAGAD", "personal", "নগদ (পার্সোনাল)", "manual_nagad_enabled"),
    "merchant_nagad": ("NAGAD", "merchant", "নগদ (মার্চেন্ট)", "merchant_nagad_enabled"),
}


def normalize_bd_mobile(raw_phone: Any, field_label: str = "মোবাইল নম্বর") -> str:
    """Normalizes Bangladeshi mobile input into canonical 11-digit 01XXXXXXXXX format."""
    cleaned = re.sub(r"[\s\-]+", "", str(raw_phone or "").strip())
    if cleaned.startswith("+880"):
        cleaned = cleaned[3:]
    elif cleaned.startswith("880"):
        cleaned = cleaned[2:]

    if not re.match(r"^01[3-9]\d{8}$", cleaned):
        raise PorasunaException(
            code="INVALID_MOBILE_NUMBER",
            message=f"{field_label} অবশ্যই সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর (01XXXXXXXXX) হতে হবে।",
            status=400,
        )
    return cleaned


def validate_receiving_account_number(raw_phone: Any, method: str) -> str:
    """Validates a bKash/Nagad receiving account number and forbids using the helpline 01570263959."""
    norm = normalize_bd_mobile(raw_phone, field_label=f"{method} রিসিভিং নম্বর")
    if norm == OFFICIAL_SUPPORT_CONTACT_NUMBER:
        raise PorasunaException(
            code="SUPPORT_NUMBER_CANNOT_BE_RECEIVING_ACCOUNT",
            message=(
                f"{OFFICIAL_SUPPORT_CONTACT_NUMBER} নম্বরটি অফিসিয়াল কাস্টমার সাপোর্ট নম্বর। "
                "পার্সোনাল বা মার্চেন্ট বিকাশ/নগদ পেমেন্ট রিসিভিং নম্বর হিসেবে আলাদা নম্বর সেট করুন।"
            ),
            status=400,
        )
    return norm


def validate_trx_id(raw_trx: Any) -> str:
    """Validates and normalizes a mobile banking Transaction ID (TrxID)."""
    trx = re.sub(r"\s+", "", str(raw_trx or "").strip()).upper()
    if not re.match(r"^[A-Z0-9]{6,32}$", trx):
        raise PorasunaException(
            code="INVALID_TRANSACTION_ID",
            message="সঠিক ট্রানজেকশন আইডি (TrxID) প্রদান করুন (৬ থেকে ৩২ অক্ষরের ইংরেজি বর্ণ বা সংখ্যা)।",
            status=400,
        )
    return trx


def normalize_method(raw_method: Any) -> str:
    val = str(raw_method or "").strip().upper()
    if val in ("BKASH", "MANUAL_BKASH", "MERCHANT_BKASH"):
        return "BKASH"
    if val in ("NAGAD", "MANUAL_NAGAD", "MERCHANT_NAGAD"):
        return "NAGAD"
    raise PorasunaException(
        code="INVALID_PAYMENT_METHOD",
        message="পেমেন্ট মেথড অবশ্যই bKash অথবা Nagad হতে হবে।",
        status=400,
    )


def normalize_account_type(raw_account_type: Any, raw_method: Any = None) -> str:
    m_upper = str(raw_method or "").strip().upper()
    if m_upper in ("MERCHANT_BKASH", "MERCHANT_NAGAD"):
        return "merchant"
    clean = str(raw_account_type or "").strip().lower()
    if clean in VALID_ACCOUNT_TYPES:
        return clean
    return "personal"


def resolve_gateway_slot(raw_method: Any, raw_account_type: Any = None) -> Tuple[str, str, str, str]:
    """
    Resolves input method/account_type into (method, account_type, gateway_key, setting_flag_key).
    Ensures strict isolation between Personal and Merchant channels.
    """
    raw_key = str(raw_method or "").strip().lower()
    if raw_key in MANUAL_GATEWAY_SLOTS:
        method_key, acc_type, _label_bn, flag_key = MANUAL_GATEWAY_SLOTS[raw_key]
        return (method_key, acc_type, raw_key, flag_key)

    clean_method = normalize_method(raw_method)
    clean_type = normalize_account_type(raw_account_type, raw_method)
    if clean_type == "merchant":
        gw_key = "merchant_bkash" if clean_method == "BKASH" else "merchant_nagad"
    else:
        gw_key = "manual_bkash" if clean_method == "BKASH" else "manual_nagad"
    method_key, acc_type, _label_bn, flag_key = MANUAL_GATEWAY_SLOTS[gw_key]
    return (method_key, acc_type, gw_key, flag_key)


def has_live_bkash_credentials() -> bool:
    """Checks server-side bKash Tokenized API live readiness without exposing secrets."""
    live_flag = False
    try:
        ps = PlatformSetting.objects.filter(id="bkash_live_enabled").first()
        if ps and isinstance(ps.value, dict):
            live_flag = bool(ps.value.get("enabled"))
    except Exception:
        pass
    if not live_flag:
        return False
    app_key = str(getattr(django_settings, "BKASH_APP_KEY", "") or "")
    app_secret = str(getattr(django_settings, "BKASH_APP_SECRET", "") or "")
    return bool(
        app_key
        and app_secret
        and not app_key.startswith("sandbox_")
        and not app_secret.startswith("sandbox_")
    )


def has_live_nagad_credentials() -> bool:
    """Checks whether real Nagad PGW merchant credentials are configured on the server."""
    merchant_id = str(getattr(django_settings, "NAGAD_MERCHANT_ID", os.getenv("NAGAD_MERCHANT_ID", "")) or "").strip()
    priv_key = str(getattr(django_settings, "NAGAD_PRIVATE_KEY", os.getenv("NAGAD_PRIVATE_KEY", "")) or "").strip()
    placeholders = {"", "sandbox", "change-me", "placeholder"}
    return bool(merchant_id.lower() not in placeholders and priv_key.lower() not in placeholders)


class ManualPaymentAccountService:
    """Manages active & historical Personal and Merchant receiving accounts with atomic period tracking."""

    @staticmethod
    def _method_display_label(method: str, account_type: str) -> str:
        is_merchant = str(account_type or "").lower() == "merchant"
        is_agent = str(account_type or "").lower() == "agent"
        if method == "BKASH":
            if is_merchant:
                return "বিকাশ (মার্চেন্ট)"
            if is_agent:
                return "বিকাশ (এজেন্ট)"
            return "বিকাশ (পার্সোনাল)"
        if is_merchant:
            return "নগদ (মার্চেন্ট)"
        if is_agent:
            return "নগদ (এজেন্ট)"
        return "নগদ (পার্সোনাল)"

    @staticmethod
    def _gateway_key_for(method: str, account_type: str) -> str:
        is_merchant = str(account_type or "").lower() == "merchant"
        if method == "BKASH":
            return "merchant_bkash" if is_merchant else "manual_bkash"
        return "merchant_nagad" if is_merchant else "manual_nagad"

    @staticmethod
    def get_active_account(method: str, account_type: Optional[str] = None) -> Optional[PaymentReceivingAccount]:
        clean_method = normalize_method(method)
        qs = PaymentReceivingAccount.objects.filter(method=clean_method, is_active=True)
        if account_type is not None:
            clean_type = normalize_account_type(account_type, method)
            qs = qs.filter(account_type=clean_type)
        else:
            # Default legacy lookups resolve to personal/non-merchant first unless only one exists
            qs = qs.order_by("account_type", "-activated_at", "-created_at")
        return qs.order_by("-activated_at", "-created_at").first()

    @staticmethod
    def get_active_account_and_period(
        method: str,
        account_type: Optional[str] = "personal",
    ) -> Tuple[Optional[PaymentReceivingAccount], Optional[PaymentReceivingAccountPeriod]]:
        acc = ManualPaymentAccountService.get_active_account(method, account_type=account_type)
        if not acc:
            return None, None
        period = (
            PaymentReceivingAccountPeriod.objects.filter(account=acc, deactivated_at__isnull=True)
            .order_by("-activated_at")
            .first()
        )
        return acc, period

    @staticmethod
    def _actor_name(user) -> Optional[str]:
        if not user:
            return None
        full = f"{getattr(user, 'first_name', '') or ''} {getattr(user, 'last_name', '') or ''}".strip()
        return full or getattr(user, "email", None) or getattr(user, "phone", None) or str(user.pk)

    @staticmethod
    def _serialize_period(per: PaymentReceivingAccountPeriod) -> Dict[str, Any]:
        return {
            "id": str(per.id),
            "activated_at": per.activated_at.isoformat() if per.activated_at else None,
            "deactivated_at": per.deactivated_at.isoformat() if per.deactivated_at else None,
            "is_current": per.deactivated_at is None,
            "activated_by_name": ManualPaymentAccountService._actor_name(per.activated_by),
            "deactivated_by_name": ManualPaymentAccountService._actor_name(per.deactivated_by),
            "reason": per.reason or "",
        }

    @staticmethod
    def serialize_account(acc: PaymentReceivingAccount, include_periods: bool = True) -> Dict[str, Any]:
        acc_type = (acc.account_type or "personal").lower()
        payload: Dict[str, Any] = {
            "id": str(acc.id),
            "method": acc.method,
            "method_label": ManualPaymentAccountService._method_display_label(acc.method, acc_type),
            "gateway_key": ManualPaymentAccountService._gateway_key_for(acc.method, acc_type),
            "account_number": acc.account_number,
            "account_type": acc_type,
            "is_merchant": acc_type == "merchant",
            "label": acc.label or "",
            "notes": acc.notes or "",
            "is_active": acc.is_active,
            "activated_at": acc.activated_at.isoformat() if acc.activated_at else None,
            "deactivated_at": acc.deactivated_at.isoformat() if acc.deactivated_at else None,
            "created_by_name": ManualPaymentAccountService._actor_name(acc.created_by),
            "updated_by_name": ManualPaymentAccountService._actor_name(acc.updated_by),
            "created_at": acc.created_at.isoformat() if acc.created_at else None,
            "updated_at": acc.updated_at.isoformat() if acc.updated_at else None,
        }
        if include_periods:
            periods = list(acc.periods.select_related("activated_by", "deactivated_by").all().order_by("-activated_at"))
            payload["periods"] = [ManualPaymentAccountService._serialize_period(p) for p in periods]
            payload["usage_periods_count"] = len(periods)
        return payload

    @staticmethod
    def sync_platform_setting(
        actor_user=None,
        extra_flags: Optional[Dict[str, Any]] = None,
        ip_address: str = "127.0.0.1",
        user_agent: str = "ManualPaymentAccountService",
    ) -> Dict[str, Any]:
        """Synchronizes all 4 Personal & Merchant DB receiving slots into PlatformSetting('payment_gateways_config')."""
        from apps.core_platform.cms_settings import FRONTEND_CMS_DEFAULTS

        defaults = dict(FRONTEND_CMS_DEFAULTS.get("payment_gateways_config", {}).get("value", {}))
        existing = PlatformSetting.objects.filter(id="payment_gateways_config").first()
        current_val = dict(defaults)
        if existing and isinstance(existing.value, dict):
            current_val.update(existing.value)

        if extra_flags:
            for k, v in extra_flags.items():
                if v is not None:
                    current_val[k] = v

        active_personal_bkash = ManualPaymentAccountService.get_active_account("BKASH", "personal")
        active_merchant_bkash = ManualPaymentAccountService.get_active_account("BKASH", "merchant")
        active_personal_nagad = ManualPaymentAccountService.get_active_account("NAGAD", "personal")
        active_merchant_nagad = ManualPaymentAccountService.get_active_account("NAGAD", "merchant")

        current_val["bkash_account_number"] = active_personal_bkash.account_number if active_personal_bkash else ""
        current_val["bkash_account_type"] = active_personal_bkash.account_type if active_personal_bkash else "personal"
        current_val["merchant_bkash_account_number"] = active_merchant_bkash.account_number if active_merchant_bkash else ""

        current_val["nagad_account_number"] = active_personal_nagad.account_number if active_personal_nagad else ""
        current_val["nagad_account_type"] = active_personal_nagad.account_type if active_personal_nagad else "personal"
        current_val["merchant_nagad_account_number"] = active_merchant_nagad.account_number if active_merchant_nagad else ""

        current_val["manual_account_number"] = (
            current_val["bkash_account_number"]
            or current_val["merchant_bkash_account_number"]
            or current_val["nagad_account_number"]
            or current_val["merchant_nagad_account_number"]
        )
        current_val["support_contact_number"] = OFFICIAL_SUPPORT_CONTACT_NUMBER
        current_val["helpline_number"] = OFFICIAL_SUPPORT_CONTACT_NUMBER

        if "nagad_enabled" not in current_val:
            current_val["nagad_enabled"] = False
        if "manual_bkash_enabled" not in current_val:
            current_val["manual_bkash_enabled"] = bool(active_personal_bkash)
        if "merchant_bkash_enabled" not in current_val:
            current_val["merchant_bkash_enabled"] = bool(active_merchant_bkash)
        if "manual_nagad_enabled" not in current_val:
            current_val["manual_nagad_enabled"] = bool(active_personal_nagad)
        if "merchant_nagad_enabled" not in current_val:
            current_val["merchant_nagad_enabled"] = bool(active_merchant_nagad)

        PlatformSetting.objects.update_or_create(
            id="payment_gateways_config",
            defaults={
                "value": current_val,
                "description": "পেমেন্ট গেটওয়ে ও ম্যানুয়াল পার্সোনাল/মার্চেন্ট বিকাশ ও নগদ সেটিংস",
                "is_public": True,
            },
        )
        return current_val

    @staticmethod
    def activate_or_create_account(
        *,
        method: str,
        account_number: str,
        admin_user=None,
        account_type: str = "personal",
        label: str = "",
        notes: str = "",
        reason: str = "",
        enable_manual: bool = True,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Admin Dashboard",
    ) -> PaymentReceivingAccount:
        clean_method = normalize_method(method)
        norm_number = validate_receiving_account_number(account_number, clean_method)
        clean_type = normalize_account_type(account_type, method)
        clean_label = str(label or "").strip()[:120]
        clean_notes = str(notes or "").strip()
        clean_reason = str(reason or "").strip()[:255]
        now = timezone.now()

        with transaction.atomic():
            # Prevent mixing Personal and Merchant receiving numbers on the same MFS method
            if (
                PaymentReceivingAccount.objects.select_for_update()
                .filter(method=clean_method, account_number=norm_number)
                .exclude(account_type=clean_type)
                .exists()
            ):
                conflict_label = "Personal" if clean_type == "merchant" else "Merchant"
                raise PorasunaException(
                    code="CANNOT_MIX_PERSONAL_AND_MERCHANT_NUMBER",
                    message=(
                        f"{norm_number} নম্বরটি ইতোমধ্যে {clean_method} ({conflict_label}) হিসেবে সংরক্ষিত আছে। "
                        "Personal এবং Merchant একাউন্টের জন্য অবশ্যই আলাদা নম্বর ব্যবহার করুন।"
                    ),
                    status=400,
                )

            # Lock only this (method, account_type) slot so Personal and Merchant remain 100% independent
            locked_qs = list(
                PaymentReceivingAccount.objects.select_for_update()
                .filter(method=clean_method, account_type=clean_type)
                .order_by("-created_at")
            )
            current_active = next((a for a in locked_qs if a.is_active), None)
            existing_target = next((a for a in locked_qs if a.account_number == norm_number), None)

            if current_active and existing_target and current_active.id == existing_target.id:
                if clean_label:
                    current_active.label = clean_label
                if clean_notes or notes == "":
                    current_active.notes = clean_notes
                current_active.updated_by = admin_user
                current_active.save(update_fields=["label", "notes", "updated_by", "updated_at"])
                target = current_active
                action_name = (
                    "MERCHANT_RECEIVING_ACCOUNT_UPDATED"
                    if clean_type == "merchant"
                    else "MANUAL_RECEIVING_ACCOUNT_UPDATED"
                )
                prev_number = current_active.account_number
            else:
                prev_number = current_active.account_number if current_active else None
                if current_active:
                    current_active.is_active = False
                    current_active.deactivated_at = now
                    current_active.updated_by = admin_user
                    current_active.save(update_fields=["is_active", "deactivated_at", "updated_by", "updated_at"])
                    PaymentReceivingAccountPeriod.objects.filter(
                        account=current_active,
                        deactivated_at__isnull=True,
                    ).update(
                        deactivated_at=now,
                        deactivated_by=admin_user,
                        reason=clean_reason or f"Replaced by {norm_number}",
                    )

                if existing_target:
                    existing_target.is_active = True
                    existing_target.activated_at = now
                    existing_target.deactivated_at = None
                    if clean_label:
                        existing_target.label = clean_label
                    if clean_notes:
                        existing_target.notes = clean_notes
                    existing_target.updated_by = admin_user
                    existing_target.save(
                        update_fields=[
                            "is_active",
                            "activated_at",
                            "deactivated_at",
                            "label",
                            "notes",
                            "updated_by",
                            "updated_at",
                        ]
                    )
                    target = existing_target
                    action_name = (
                        "MERCHANT_RECEIVING_ACCOUNT_REACTIVATED"
                        if clean_type == "merchant"
                        else "MANUAL_RECEIVING_ACCOUNT_REACTIVATED"
                    )
                else:
                    target = PaymentReceivingAccount.objects.create(
                        method=clean_method,
                        account_number=norm_number,
                        account_type=clean_type,
                        label=clean_label or f"{clean_method.title()} ({clean_type.title()})",
                        is_active=True,
                        activated_at=now,
                        deactivated_at=None,
                        created_by=admin_user,
                        updated_by=admin_user,
                        notes=clean_notes,
                    )
                    action_name = (
                        "MERCHANT_RECEIVING_ACCOUNT_CREATED"
                        if clean_type == "merchant"
                        else "MANUAL_RECEIVING_ACCOUNT_CREATED"
                    )

                PaymentReceivingAccountPeriod.objects.create(
                    account=target,
                    activated_at=now,
                    activated_by=admin_user,
                    reason=clean_reason or (
                        f"Reactivated (previous: {prev_number})" if prev_number else "Activated by administrator"
                    ),
                )

                # Auto-disable any active QR belonging to a different receiving number in this slot so mismatched QR is never shown
                from apps.commerce.models import PaymentQRCode
                stale_qrs = list(
                    PaymentQRCode.objects.select_for_update()
                    .filter(method=clean_method, account_type=clean_type, is_enabled=True)
                    .exclude(receiving_account_id=target.id)
                )
                for sq in stale_qrs:
                    sq.is_enabled = False
                    sq.updated_by = admin_user
                    sq.save(update_fields=["is_enabled", "updated_by", "updated_at"])
                    AuditLog.objects.create(
                        actor_user=admin_user,
                        action="PAYMENT_QR_AUTO_DISABLED_ON_ACCOUNT_SWITCH",
                        resource_type="PaymentQRCode",
                        resource_id=str(sq.id),
                        ip_address=ip_address or "127.0.0.1",
                        user_agent=(user_agent or "Admin Dashboard")[:500],
                        payload={
                            "method": clean_method,
                            "account_type": clean_type,
                            "previous_qr_receiving_number": sq.receiving_account_number_snapshot,
                            "new_active_receiving_number": target.account_number,
                            "reason": "রিসিভিং নম্বর পরিবর্তনের কারণে পূর্ববর্তী QR স্বয়ংক্রিয়ভাবে নিষ্ক্রিয় হয়েছে।",
                        },
                    )

            extra_flags: Dict[str, Any] = {}
            if enable_manual:
                extra_flags["manual_enabled"] = True
                if clean_method == "BKASH":
                    if clean_type == "merchant":
                        extra_flags["merchant_bkash_enabled"] = True
                    else:
                        extra_flags["manual_bkash_enabled"] = True
                else:
                    if clean_type == "merchant":
                        extra_flags["merchant_nagad_enabled"] = True
                    else:
                        extra_flags["manual_nagad_enabled"] = True

            ManualPaymentAccountService.sync_platform_setting(
                actor_user=admin_user,
                extra_flags=extra_flags,
                ip_address=ip_address,
                user_agent=user_agent,
            )

            AuditLog.objects.create(
                actor_user=admin_user,
                action=action_name,
                resource_type="PaymentReceivingAccount",
                resource_id=str(target.id),
                ip_address=ip_address or "127.0.0.1",
                user_agent=(user_agent or "Admin Dashboard")[:500],
                payload={
                    "method": clean_method,
                    "account_type": target.account_type,
                    "account_number": target.account_number,
                    "previous_active_number": prev_number,
                    "reason": clean_reason,
                },
            )
            return target

    @staticmethod
    def reactivate_account(
        account_id: str,
        *,
        admin_user=None,
        reason: str = "",
        ip_address: str = "127.0.0.1",
        user_agent: str = "Admin Dashboard",
    ) -> PaymentReceivingAccount:
        acc = PaymentReceivingAccount.objects.filter(id=account_id).first()
        if not acc:
            raise NotFoundException(details={"message": "রিসিভিং অ্যাকাউন্ট পাওয়া যায়নি।"})
        return ManualPaymentAccountService.activate_or_create_account(
            method=acc.method,
            account_number=acc.account_number,
            admin_user=admin_user,
            account_type=acc.account_type,
            label=acc.label,
            notes=acc.notes,
            reason=reason or "Reactivated from historical list",
            ip_address=ip_address,
            user_agent=user_agent,
        )

    @staticmethod
    def sync_from_platform_setting(
        value: Dict[str, Any],
        *,
        actor_user=None,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Admin Dashboard",
    ) -> None:
        """Keeps all 4 Personal & Merchant PaymentReceivingAccount history slots synced with PlatformSetting."""
        if not isinstance(value, dict):
            return

        sync_targets = [
            ("BKASH", str(value.get("bkash_account_type") or "personal").strip().lower(), "bkash_account_number", "manual_bkash_enabled"),
            ("BKASH", "merchant", "merchant_bkash_account_number", "merchant_bkash_enabled"),
            ("NAGAD", str(value.get("nagad_account_type") or "personal").strip().lower(), "nagad_account_number", "manual_nagad_enabled"),
            ("NAGAD", "merchant", "merchant_nagad_account_number", "merchant_nagad_enabled"),
        ]
        for method_key, acc_type, num_field, enabled_field in sync_targets:
            raw_num = str(value.get(num_field) or "").strip()
            if not raw_num:
                continue
            if acc_type not in VALID_ACCOUNT_TYPES:
                acc_type = "personal"
            norm_num = validate_receiving_account_number(raw_num, method_key)
            current = ManualPaymentAccountService.get_active_account(method_key, account_type=acc_type)
            if current and current.account_number == norm_num and current.account_type == acc_type:
                continue
            if value.get(enabled_field, True) or not current:
                ManualPaymentAccountService.activate_or_create_account(
                    method=method_key,
                    account_number=norm_num,
                    admin_user=actor_user,
                    account_type=acc_type,
                    reason="Synced from Payment Gateways configuration save",
                    enable_manual=bool(value.get("manual_enabled", True)),
                    ip_address=ip_address,
                    user_agent=user_agent,
                )

    @staticmethod
    def toggle_manual_settings(
        *,
        admin_user=None,
        manual_enabled: Optional[bool] = None,
        manual_bkash_enabled: Optional[bool] = None,
        merchant_bkash_enabled: Optional[bool] = None,
        manual_nagad_enabled: Optional[bool] = None,
        merchant_nagad_enabled: Optional[bool] = None,
        nagad_enabled: Optional[bool] = None,
        bkash_enabled: Optional[bool] = None,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Admin Dashboard",
    ) -> Dict[str, Any]:
        with transaction.atomic():
            flags: Dict[str, Any] = {}
            if manual_enabled is not None:
                flags["manual_enabled"] = bool(manual_enabled)
            if manual_bkash_enabled is not None:
                flags["manual_bkash_enabled"] = bool(manual_bkash_enabled)
            if merchant_bkash_enabled is not None:
                flags["merchant_bkash_enabled"] = bool(merchant_bkash_enabled)
            if manual_nagad_enabled is not None:
                flags["manual_nagad_enabled"] = bool(manual_nagad_enabled)
            if merchant_nagad_enabled is not None:
                flags["merchant_nagad_enabled"] = bool(merchant_nagad_enabled)
            if nagad_enabled is not None:
                flags["nagad_enabled"] = bool(nagad_enabled)
            if bkash_enabled is not None:
                flags["bkash_enabled"] = bool(bkash_enabled)

            if (
                any(
                    flag is True
                    for flag in (
                        manual_bkash_enabled,
                        merchant_bkash_enabled,
                        manual_nagad_enabled,
                        merchant_nagad_enabled,
                    )
                )
                and manual_enabled is None
            ):
                flags["manual_enabled"] = True

            updated = ManualPaymentAccountService.sync_platform_setting(
                actor_user=admin_user,
                extra_flags=flags,
                ip_address=ip_address,
                user_agent=user_agent,
            )

            AuditLog.objects.create(
                actor_user=admin_user,
                action="MANUAL_PAYMENT_METHODS_TOGGLED",
                resource_type="PlatformSetting",
                resource_id="payment_gateways_config",
                ip_address=ip_address or "127.0.0.1",
                user_agent=(user_agent or "Admin Dashboard")[:500],
                payload=flags,
            )
            return updated

    @staticmethod
    def list_accounts_with_history() -> Dict[str, Any]:
        accounts = list(
            PaymentReceivingAccount.objects.select_related("created_by", "updated_by")
            .prefetch_related("periods__activated_by", "periods__deactivated_by")
            .all()
            .order_by("method", "account_type", "-is_active", "-activated_at", "-created_at")
        )
        serialized = [ManualPaymentAccountService.serialize_account(a, include_periods=True) for a in accounts]

        active_personal_bkash = next(
            (a for a in serialized if a["method"] == "BKASH" and a["account_type"] == "personal" and a["is_active"]),
            None,
        )
        active_merchant_bkash = next(
            (a for a in serialized if a["method"] == "BKASH" and a["account_type"] == "merchant" and a["is_active"]),
            None,
        )
        active_personal_nagad = next(
            (a for a in serialized if a["method"] == "NAGAD" and a["account_type"] == "personal" and a["is_active"]),
            None,
        )
        active_merchant_nagad = next(
            (a for a in serialized if a["method"] == "NAGAD" and a["account_type"] == "merchant" and a["is_active"]),
            None,
        )

        setting = PlatformSetting.objects.filter(id="payment_gateways_config").first()
        pg_val = setting.value if (setting and isinstance(setting.value, dict)) else {}

        audit_logs = [
            {
                "id": str(al.id),
                "action": al.action,
                "resource_id": al.resource_id,
                "actor_name": ManualPaymentAccountService._actor_name(al.actor_user) or "System",
                "payload": al.payload,
                "created_at": al.created_at.isoformat() if al.created_at else None,
            }
            for al in AuditLog.objects.select_related("actor_user")
            .filter(
                Q(resource_type="PaymentReceivingAccount")
                | Q(resource_type="PaymentQRCode")
                | Q(
                    resource_type="PlatformSetting",
                    resource_id="payment_gateways_config",
                    action__in=("MANUAL_PAYMENT_METHODS_TOGGLED", "PLATFORM_SETTING_UPDATE", "PLATFORM_SETTING_CREATE"),
                )
            )
            .order_by("-created_at")[:60]
        ]

        from apps.commerce.qr_service import PaymentQrService
        qr_data = PaymentQrService.list_qr_management_data()

        has_any_manual = bool(
            active_personal_bkash or active_merchant_bkash or active_personal_nagad or active_merchant_nagad
        )
        return {
            "support_contact_number": OFFICIAL_SUPPORT_CONTACT_NUMBER,
            "settings": {
                "bkash_enabled": bool(pg_val.get("bkash_enabled", True)),
                "nagad_enabled": bool(pg_val.get("nagad_enabled", False)),
                "bkash_live_credentials_configured": has_live_bkash_credentials(),
                "manual_enabled": bool(pg_val.get("manual_enabled", has_any_manual)),
                "manual_bkash_enabled": bool(pg_val.get("manual_bkash_enabled", bool(active_personal_bkash))),
                "merchant_bkash_enabled": bool(pg_val.get("merchant_bkash_enabled", bool(active_merchant_bkash))),
                "manual_nagad_enabled": bool(pg_val.get("manual_nagad_enabled", bool(active_personal_nagad))),
                "merchant_nagad_enabled": bool(pg_val.get("merchant_nagad_enabled", bool(active_merchant_nagad))),
            },
            "active_bkash": active_personal_bkash,
            "active_personal_bkash": active_personal_bkash,
            "active_merchant_bkash": active_merchant_bkash,
            "active_nagad": active_personal_nagad,
            "active_personal_nagad": active_personal_nagad,
            "active_merchant_nagad": active_merchant_nagad,
            "active_qrs": qr_data["active_qrs"],
            "qr_history": qr_data["history"],
            "accounts": serialized,
            "history_logs": audit_logs,
        }

    @staticmethod
    def enrich_public_payment_config(base_val: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Returns dynamic public payment gateway config separating Personal, Merchant, Online & Support Contact."""
        cfg = dict(base_val) if isinstance(base_val, dict) else {}

        active_personal_bkash = ManualPaymentAccountService.get_active_account("BKASH", "personal")
        active_merchant_bkash = ManualPaymentAccountService.get_active_account("BKASH", "merchant")
        active_personal_nagad = ManualPaymentAccountService.get_active_account("NAGAD", "personal")
        active_merchant_nagad = ManualPaymentAccountService.get_active_account("NAGAD", "merchant")

        manual_enabled_flag = cfg.get("manual_enabled", True) is not False
        p_bkash_flag = cfg.get("manual_bkash_enabled", True) is not False
        m_bkash_flag = cfg.get("merchant_bkash_enabled", True) is not False
        p_nagad_flag = cfg.get("manual_nagad_enabled", True) is not False
        m_nagad_flag = cfg.get("merchant_nagad_enabled", True) is not False

        p_bkash_num = active_personal_bkash.account_number if active_personal_bkash else ""
        m_bkash_num = active_merchant_bkash.account_number if active_merchant_bkash else ""
        p_nagad_num = active_personal_nagad.account_number if active_personal_nagad else ""
        m_nagad_num = active_merchant_nagad.account_number if active_merchant_nagad else ""

        cfg["support_contact_number"] = OFFICIAL_SUPPORT_CONTACT_NUMBER
        cfg["helpline_number"] = OFFICIAL_SUPPORT_CONTACT_NUMBER
        cfg["nagad_enabled"] = bool(cfg.get("nagad_enabled", False))
        cfg["bkash_online_live_configured"] = has_live_bkash_credentials()
        cfg["nagad_online_live_configured"] = has_live_nagad_credentials()

        cfg["bkash_account_number"] = p_bkash_num
        cfg["bkash_account_id"] = str(active_personal_bkash.id) if active_personal_bkash else None
        cfg["bkash_account_type"] = active_personal_bkash.account_type if active_personal_bkash else "personal"

        cfg["merchant_bkash_account_number"] = m_bkash_num
        cfg["merchant_bkash_account_id"] = str(active_merchant_bkash.id) if active_merchant_bkash else None

        cfg["nagad_account_number"] = p_nagad_num
        cfg["nagad_account_id"] = str(active_personal_nagad.id) if active_personal_nagad else None
        cfg["nagad_account_type"] = active_personal_nagad.account_type if active_personal_nagad else "personal"

        cfg["merchant_nagad_account_number"] = m_nagad_num
        cfg["merchant_nagad_account_id"] = str(active_merchant_nagad.id) if active_merchant_nagad else None

        cfg["manual_account_number"] = p_bkash_num or m_bkash_num or p_nagad_num or m_nagad_num

        # Each sub-method is usable ONLY when toggled ON AND a valid active receiving account exists
        cfg["manual_bkash_enabled"] = bool(manual_enabled_flag and p_bkash_flag and p_bkash_num)
        cfg["merchant_bkash_enabled"] = bool(manual_enabled_flag and m_bkash_flag and m_bkash_num)
        cfg["manual_nagad_enabled"] = bool(manual_enabled_flag and p_nagad_flag and p_nagad_num)
        cfg["merchant_nagad_enabled"] = bool(manual_enabled_flag and m_nagad_flag and m_nagad_num)

        cfg["manual_enabled"] = bool(
            manual_enabled_flag
            and (
                cfg["manual_bkash_enabled"]
                or cfg["merchant_bkash_enabled"]
                or cfg["manual_nagad_enabled"]
                or cfg["merchant_nagad_enabled"]
            )
        )

        from apps.commerce.models import PaymentQRCode
        from apps.commerce.qr_service import PaymentQrService

        active_qrs = {
            q.gateway_key: q
            for q in PaymentQRCode.objects.filter(is_active=True, is_enabled=True)
        }
        for slot_key, flag_name, acc_obj in (
            ("manual_bkash", "manual_bkash_enabled", active_personal_bkash),
            ("merchant_bkash", "merchant_bkash_enabled", active_merchant_bkash),
            ("manual_nagad", "manual_nagad_enabled", active_personal_nagad),
            ("merchant_nagad", "merchant_nagad_enabled", active_merchant_nagad),
        ):
            qr_obj = active_qrs.get(slot_key)
            account_matches = bool(
                acc_obj
                and qr_obj
                and (qr_obj.receiving_account_id is None or qr_obj.receiving_account_id == acc_obj.id)
            )
            can_show = bool(cfg.get(flag_name) and qr_obj and qr_obj.storage_key and account_matches)
            cfg[f"{slot_key}_qr_enabled"] = can_show
            cfg[f"{slot_key}_qr_url"] = PaymentQrService.build_public_url(qr_obj) if can_show else None
            cfg[f"{slot_key}_qr_title"] = (qr_obj.title or "") if can_show else ""
            cfg[f"{slot_key}_qr_width"] = qr_obj.width if can_show else 0
            cfg[f"{slot_key}_qr_height"] = qr_obj.height if can_show else 0
            cfg[f"{slot_key}_qr_updated_at"] = (
                qr_obj.updated_at.isoformat() if (can_show and qr_obj.updated_at) else None
            )

        return cfg
