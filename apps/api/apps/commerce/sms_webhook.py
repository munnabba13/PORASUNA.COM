# -*- coding: utf-8 -*-
"""
apps/commerce/sms_webhook.py
Android SMS Listener Webhook Verification, Bangladesh MFS (bKash / Nagad) SMS Parser,
and Bidirectional Atomic Payment Auto-Matching Service.
"""

import hashlib
import hmac
import logging
import os
import re
import time
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, Optional, Tuple

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.commerce.manual_payments import normalize_bd_mobile
from apps.commerce.models import IncomingSmsPayment, Payment
from apps.commerce.services import OrderFulfillmentService
from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.models import AuditLog
from apps.core_platform.network import get_trusted_client_ip

logger = logging.getLogger(__name__)

MAX_TIMESTAMP_SKEW_SECONDS = 300

_PROVIDER_SENDER_MAP = {
    "bkash": "BKASH",
    "16247": "BKASH",
    "nagad": "NAGAD",
    "16167": "NAGAD",
}

_ALLOWED_GATEWAYS_BY_PROVIDER = {
    "BKASH": ("manual_bkash", "merchant_bkash"),
    "NAGAD": ("manual_nagad", "merchant_nagad"),
}

# Explicit outgoing / non-credit phrases that must NEVER be accepted as incoming payments
_OUTGOING_EXCLUSION_PATTERN = re.compile(
    r"(?:\byou have sent\b|\bcash out\b|\bsend money\s+(?:tk|bdt|৳)[\s\d,.]+\s+to\b|"
    r"\bpayment\s+(?:of\s+)?(?:tk|bdt|৳)[\s\d,.]+\s+to\b|\bmobile recharge\b|\bpay bill\b|"
    r"\bbill pay\b|\bpaid\s+(?:tk|bdt|৳)[\s\d,.]+\s+to\b)",
    re.IGNORECASE,
)

# Explicit incoming credit keywords (English + common Bengali templates)
_INCOMING_CREDIT_PATTERN = re.compile(
    r"(?:\breceived\b|\bmoney received\b|\bpayment received\b|\bcash in\b|"
    r"পেয়েছেন|ক্যাশ ইন)",
    re.IGNORECASE,
)

# Multi-pattern SMS extractors covering bKash Personal, bKash Merchant, Nagad Personal, Nagad Merchant
_SMS_PATTERNS = (
    # bKash Personal: "You have received Tk 500.00 from 01711223344. Ref 123. Fee Tk 0.00. Balance Tk 1,500.00. TrxID ABC123DEF4"
    # bKash Merchant: "You have received payment Tk 500.00 from 01711223344. ... TrxID ABC123DEF4"
    re.compile(
        r"(?:you\s+have\s+received(?:\s+payment)?|cash\s+in)\s+(?:tk|bdt|৳)\.?\s*([\d,]+(?:\.\d{1,2})?)\s+"
        r"from\s+((?:\+?88)?01[3-9]\d{8}|[0-9*]{6,15}).*?"
        r"(?:trxid|txnid|transaction\s*id)[:\s]*([a-z0-9]{6,32})",
        re.IGNORECASE | re.DOTALL,
    ),
    # Payment of Tk X received from Y ... TrxID Z
    re.compile(
        r"payment\s+of\s+(?:tk|bdt|৳)\.?\s*([\d,]+(?:\.\d{1,2})?)\s+received\s+"
        r"from\s+((?:\+?88)?01[3-9]\d{8}|[0-9*]{6,15}).*?"
        r"(?:trxid|txnid|transaction\s*id)[:\s]*([a-z0-9]{6,32})",
        re.IGNORECASE | re.DOTALL,
    ),
    # Nagad Personal / Merchant:
    # "Money Received. Amount: Tk 500.00 Sender: 01711223344 Ref: ... TxnID: 72A1B2C3"
    # "Payment Received. Amount: Tk 500.00 Customer: 01711223344 ... TxnID: 72A1B2C3"
    re.compile(
        r"(?:money|payment)\s+received\.?\s*amount[:\s]*(?:tk|bdt|৳)\.?\s*([\d,]+(?:\.\d{1,2})?)\s*"
        r"(?:sender|customer|from)[:\s]*((?:\+?88)?01[3-9]\d{8}|[0-9*]{6,15})?.*?"
        r"(?:txnid|trxid|transaction\s*id)[:\s]*([a-z0-9]{6,32})",
        re.IGNORECASE | re.DOTALL,
    ),
    # Generic fallback for incoming credit SMS where amount & TrxID/TxnID exist without explicit sender phone
    re.compile(
        r"(?:received|cash\s+in|পেয়েছেন|ক্যাশ ইন).*?(?:tk|bdt|৳)\.?\s*([\d,]+(?:\.\d{1,2})?).*?"
        r"(?:trxid|txnid|transaction\s*id)[:\s]*([a-z0-9]{6,32})",
        re.IGNORECASE | re.DOTALL,
    ),
)

_REF_PATTERN = re.compile(r"\bref(?:erence)?[:\s]+([^.\n;]{1,120})", re.IGNORECASE)
_PHONE_EXTRACT_PATTERN = re.compile(r"(?:\+?88)?(01[3-9]\d{8})")


@dataclass
class ParsedSmsResult:
    parsed: bool
    is_outgoing: bool = False
    amount: Optional[Decimal] = None
    trx_id: Optional[str] = None
    payer_phone: str = ""
    reference_text: str = ""
    reason: str = ""


def _get_webhook_secret() -> str:
    return (
        getattr(settings, "SMS_WEBHOOK_SECRET", "")
        or os.getenv("SMS_WEBHOOK_SECRET", "")
        or ""
    ).strip()


def is_sms_auto_verify_enabled() -> bool:
    val = getattr(settings, "SMS_AUTO_VERIFY_ENABLED", None)
    if val is not None:
        return bool(val)
    return os.getenv("SMS_AUTO_VERIFY_ENABLED", "True").lower() in ("true", "1", "yes")


def requires_sender_phone_match() -> bool:
    val = getattr(settings, "SMS_MATCH_REQUIRE_SENDER_PHONE", None)
    if val is not None:
        return bool(val)
    return os.getenv("SMS_MATCH_REQUIRE_SENDER_PHONE", "False").lower() in ("true", "1", "yes")


def verify_sms_webhook_signature(request) -> None:
    """
    Validates HMAC-SHA256 signature on incoming Android SMS listener webhook requests.
    Fails closed when SMS_WEBHOOK_SECRET is not configured.
    If X-Timestamp is supplied, enforces <= 300s clock skew and signs '{timestamp}.{raw_body}'.
    Otherwise signs raw_body directly.
    """
    secret = _get_webhook_secret()
    if not secret:
        raise PorasunaException(
            code="SMS_WEBHOOK_NOT_CONFIGURED",
            message="SMS webhook secret কনফিগার করা নেই।",
            status=503,
        )

    raw_sig = (request.headers.get("X-Signature") or "").strip().lower()
    if raw_sig.startswith("sha256="):
        raw_sig = raw_sig[7:].strip()
    if not raw_sig:
        raise PorasunaException(
            code="INVALID_WEBHOOK_SIGNATURE",
            message="Webhook signature অনুপস্থিত।",
            status=401,
        )

    raw_body = request.body or b""
    ts_header = (request.headers.get("X-Timestamp") or "").strip()
    if ts_header:
        try:
            ts_int = int(ts_header)
        except ValueError:
            raise PorasunaException(
                code="INVALID_WEBHOOK_TIMESTAMP",
                message="অবৈধ X-Timestamp হেডার।",
                status=401,
            )
        if abs(int(time.time()) - ts_int) > MAX_TIMESTAMP_SKEW_SECONDS:
            raise PorasunaException(
                code="STALE_WEBHOOK_TIMESTAMP",
                message="Webhook রিকোয়েস্টের সময়সীমা মেয়াদোত্তীর্ণ।",
                status=401,
            )
        signed_payload = f"{ts_header}.".encode("utf-8") + raw_body
    else:
        signed_payload = raw_body

    expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest().lower()
    if not hmac.compare_digest(raw_sig, expected):
        raise PorasunaException(
            code="INVALID_WEBHOOK_SIGNATURE",
            message="Webhook signature যাচাই ব্যর্থ হয়েছে।",
            status=401,
        )


def detect_sms_provider(sender_id: str) -> Optional[str]:
    norm = re.sub(r"[\s\-_]+", "", str(sender_id or "").strip()).lower()
    return _PROVIDER_SENDER_MAP.get(norm)


def _safe_normalize_phone(raw_phone: Optional[str]) -> str:
    if not raw_phone:
        return ""
    m = _PHONE_EXTRACT_PATTERN.search(str(raw_phone))
    if not m:
        return ""
    try:
        return normalize_bd_mobile(m.group(1))
    except PorasunaException:
        return ""


def parse_mfs_sms(raw_sms: str) -> ParsedSmsResult:
    """
    Parses an incoming bKash / Nagad SMS message safely.
    Explicitly ignores outgoing transfers (Cash Out, Send Money out, Recharge, Pay Bill).
    """
    text = (raw_sms or "").strip()
    if not text:
        return ParsedSmsResult(parsed=False, reason="empty_sms")

    if _OUTGOING_EXCLUSION_PATTERN.search(text):
        return ParsedSmsResult(parsed=False, is_outgoing=True, reason="outgoing_or_non_credit")

    if not _INCOMING_CREDIT_PATTERN.search(text):
        return ParsedSmsResult(parsed=False, reason="missing_incoming_credit_keyword")

    amount_str = None
    raw_phone = ""
    trx_raw = None

    for idx, pattern in enumerate(_SMS_PATTERNS):
        m = pattern.search(text)
        if not m:
            continue
        if idx < 3:
            amount_str, raw_phone, trx_raw = m.group(1), m.group(2) or "", m.group(3)
        else:
            amount_str, trx_raw = m.group(1), m.group(2)
        break

    if not amount_str or not trx_raw:
        return ParsedSmsResult(parsed=False, reason="regex_no_match")

    try:
        amount = Decimal(amount_str.replace(",", "")).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        return ParsedSmsResult(parsed=False, reason="invalid_amount")

    if amount <= Decimal("0.00"):
        return ParsedSmsResult(parsed=False, reason="non_positive_amount")

    trx_id = re.sub(r"\s+", "", trx_raw).upper()
    if not re.match(r"^[A-Z0-9]{6,32}$", trx_id):
        return ParsedSmsResult(parsed=False, reason="invalid_trx_format")

    payer_phone = _safe_normalize_phone(raw_phone)
    ref_match = _REF_PATTERN.search(text)
    ref_text = ref_match.group(1).strip()[:120] if ref_match else ""

    return ParsedSmsResult(
        parsed=True,
        amount=amount,
        trx_id=trx_id,
        payer_phone=payer_phone,
        reference_text=ref_text,
    )


class SmsPaymentMatchingService:
    """
    Coordinates atomic, race-safe bidirectional matching between IncomingSmsPayment
    records and pending manual Payment/Order records.
    Always acquires locks in consistent order: IncomingSmsPayment -> Payment.
    """

    @staticmethod
    def _check_match_eligibility(sms: IncomingSmsPayment, payment: Payment) -> Tuple[bool, str]:
        if payment.status != "PENDING":
            return False, f"payment_status_{payment.status.lower()}"

        order = payment.order
        if order.order_status != "PENDING":
            return False, f"order_status_{order.order_status.lower()}"

        allowed_gateways = _ALLOWED_GATEWAYS_BY_PROVIDER.get(sms.provider, ())
        if payment.gateway not in allowed_gateways:
            return False, f"gateway_mismatch:{sms.provider}!={payment.gateway}"

        if sms.amount is None:
            return False, "missing_sms_amount"

        pay_amt = Decimal(str(payment.amount)).quantize(Decimal("0.01"))
        sms_amt = Decimal(str(sms.amount)).quantize(Decimal("0.01"))
        if pay_amt != sms_amt:
            return False, f"amount_mismatch:order={pay_amt},sms={sms_amt}"

        if sms.receiver_number and payment.receiving_account_number:
            norm_sms_recv = _safe_normalize_phone(sms.receiver_number)
            norm_pay_recv = _safe_normalize_phone(payment.receiving_account_number)
            if norm_sms_recv and norm_pay_recv and norm_sms_recv != norm_pay_recv:
                return False, "receiving_number_mismatch"

        if requires_sender_phone_match() and sms.payer_phone and payment.sender_phone:
            norm_sms_payer = _safe_normalize_phone(sms.payer_phone)
            norm_pay_sender = _safe_normalize_phone(payment.sender_phone)
            if norm_sms_payer and norm_pay_sender and norm_sms_payer != norm_pay_sender:
                return False, "sender_phone_mismatch"

        return True, ""

    @staticmethod
    def _apply_match_and_fulfill(
        *,
        sms: IncomingSmsPayment,
        payment: Payment,
        trigger_source: str,
        actor=None,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Android SMS Webhook",
    ) -> Dict[str, Any]:
        now = timezone.now()
        sender_phone_matched = bool(
            sms.payer_phone
            and payment.sender_phone
            and _safe_normalize_phone(sms.payer_phone) == _safe_normalize_phone(payment.sender_phone)
        )
        raw_payload = {
            "approved_by": (getattr(actor, "email", None) or "SMS Auto-Verifier"),
            "verification_mode": trigger_source,
            "sms_record_id": str(sms.id),
            "sms_provider": sms.provider,
            "sms_sender_id": sms.sender_id,
            "sms_amount": str(sms.amount),
            "sms_payer_phone": sms.payer_phone,
            "sms_receiver_number": sms.receiver_number,
            "sender_phone_matched": sender_phone_matched,
            "matched_at": now.isoformat(),
            "prev_resp": payment.raw_gateway_response,
        }

        fulfillment = OrderFulfillmentService.fulfill_order(
            payment,
            sms.trx_id or payment.transaction_id or "",
            raw_payload,
            verified_by=actor,
        )

        sms.status = "MATCHED"
        sms.matched_payment = payment
        sms.matched_order = payment.order
        sms.matched_at = now
        sms.parse_notes = f"Matched order {payment.order.order_number} ({trigger_source})"[:255]
        sms.save(update_fields=["status", "matched_payment", "matched_order", "matched_at", "parse_notes"])

        AuditLog.objects.create(
            actor_user=actor,
            action="PAYMENT_AUTO_VERIFIED_SMS",
            resource_type="Payment",
            resource_id=str(payment.id),
            ip_address=ip_address,
            user_agent=str(user_agent)[:500],
            payload={
                "sms_record_id": str(sms.id),
                "trigger_source": trigger_source,
                "order_number": payment.order.order_number,
                "payment_id": payment.payment_id,
                "trx_id": sms.trx_id,
                "provider": sms.provider,
                "amount": str(sms.amount),
                "payer_phone": sms.payer_phone,
                "sender_phone_matched": sender_phone_matched,
            },
        )
        return fulfillment

    @classmethod
    def ingest_and_match_sms(
        cls,
        *,
        sender_id: str,
        raw_sms: str,
        receiver_number: Optional[str] = None,
        device_id: Optional[str] = None,
        received_at: Optional[datetime] = None,
        request=None,
    ) -> Dict[str, Any]:
        provider = detect_sms_provider(sender_id)
        if not provider:
            return {
                "ok": True,
                "status": "IGNORED",
                "reason": "unsupported_sender",
            }

        parsed = parse_mfs_sms(raw_sms)
        if parsed.is_outgoing:
            return {
                "ok": True,
                "status": "IGNORED",
                "provider": provider,
                "reason": parsed.reason,
            }

        client_ip = get_trusted_client_ip(request) if request else "127.0.0.1"
        norm_recv = _safe_normalize_phone(receiver_number)
        clean_device = str(device_id or "").strip()[:100]
        clean_sender = str(sender_id or "").strip()[:64]

        if not parsed.parsed:
            unparsed = IncomingSmsPayment.objects.create(
                provider=provider,
                sender_id=clean_sender,
                receiver_number=norm_recv,
                trx_id=None,
                amount=None,
                payer_phone="",
                raw_sms=raw_sms,
                status="UNPARSED",
                received_at=received_at,
                webhook_ip=client_ip,
                device_id=clean_device,
                parse_notes=parsed.reason[:255],
            )
            return {
                "ok": True,
                "status": "UNPARSED",
                "sms_id": str(unparsed.id),
                "provider": provider,
                "reason": parsed.reason,
            }

        with transaction.atomic():
            try:
                sms, created = IncomingSmsPayment.objects.get_or_create(
                    trx_id=parsed.trx_id,
                    defaults={
                        "provider": provider,
                        "sender_id": clean_sender,
                        "receiver_number": norm_recv,
                        "amount": parsed.amount,
                        "payer_phone": parsed.payer_phone,
                        "reference_text": parsed.reference_text,
                        "raw_sms": raw_sms,
                        "status": "UNUSED",
                        "received_at": received_at,
                        "webhook_ip": client_ip,
                        "device_id": clean_device,
                    },
                )
            except IntegrityError:
                sms = IncomingSmsPayment.objects.get(trx_id=parsed.trx_id)
                created = False

            sms = IncomingSmsPayment.objects.select_for_update().get(id=sms.id)

            if sms.status == "MATCHED":
                return {
                    "ok": True,
                    "status": "MATCHED",
                    "duplicate_sms": not created,
                    "sms_id": str(sms.id),
                    "trx_id": sms.trx_id,
                    "order_number": sms.matched_order.order_number if sms.matched_order_id else None,
                    "matched": True,
                }

            if not is_sms_auto_verify_enabled():
                return {
                    "ok": True,
                    "status": sms.status,
                    "duplicate_sms": not created,
                    "sms_id": str(sms.id),
                    "trx_id": sms.trx_id,
                    "amount": str(sms.amount),
                    "matched": False,
                    "reason": "auto_verify_disabled",
                }

            payment = (
                Payment.objects.select_for_update()
                .select_related("order", "order__user", "receiving_account")
                .filter(transaction_id__iexact=sms.trx_id, status="PENDING")
                .first()
            )
            if not payment:
                return {
                    "ok": True,
                    "status": "UNUSED",
                    "duplicate_sms": not created,
                    "sms_id": str(sms.id),
                    "trx_id": sms.trx_id,
                    "amount": str(sms.amount),
                    "matched": False,
                }

            eligible, reason = cls._check_match_eligibility(sms, payment)
            if not eligible:
                sms.parse_notes = f"Pending match blocked ({reason})"[:255]
                sms.save(update_fields=["parse_notes"])
                return {
                    "ok": True,
                    "status": "UNUSED",
                    "duplicate_sms": not created,
                    "sms_id": str(sms.id),
                    "trx_id": sms.trx_id,
                    "amount": str(sms.amount),
                    "matched": False,
                    "reason": reason,
                }

            fulfillment = cls._apply_match_and_fulfill(
                sms=sms,
                payment=payment,
                trigger_source="sms_webhook_ingest",
                ip_address=client_ip,
                user_agent=(request.META.get("HTTP_USER_AGENT", "Android SMS Webhook") if request else "Android SMS Webhook"),
            )
            return {
                "ok": True,
                "status": "MATCHED",
                "duplicate_sms": not created,
                "sms_id": str(sms.id),
                "trx_id": sms.trx_id,
                "amount": str(sms.amount),
                "matched": True,
                "order_number": fulfillment.get("order_number"),
                "invoice_number": fulfillment.get("invoice_number"),
            }

    @classmethod
    def try_match_payment_with_unused_sms(
        cls,
        payment: Payment,
        *,
        request=None,
    ) -> Optional[Dict[str, Any]]:
        """
        Direction 2 (Customer submits TrxID AFTER SMS arrived):
        Attempts to match a newly submitted PENDING manual Payment against an UNUSED IncomingSmsPayment.
        Acquires locks in consistent order (IncomingSmsPayment -> Payment) to avoid deadlocks.
        """
        if not is_sms_auto_verify_enabled() or not payment.transaction_id:
            return None

        trx_norm = re.sub(r"\s+", "", payment.transaction_id).upper()
        client_ip = get_trusted_client_ip(request) if request else "127.0.0.1"
        user_agent = (request.META.get("HTTP_USER_AGENT", "Checkout Client") if request else "Checkout Client")

        with transaction.atomic():
            sms = (
                IncomingSmsPayment.objects.select_for_update()
                .filter(trx_id=trx_norm, status="UNUSED")
                .first()
            )
            if not sms:
                return None

            locked_payment = (
                Payment.objects.select_for_update()
                .select_related("order", "order__user", "receiving_account")
                .filter(id=payment.id)
                .first()
            )
            if not locked_payment:
                return None

            eligible, reason = cls._check_match_eligibility(sms, locked_payment)
            if not eligible:
                sms.parse_notes = f"Checkout match blocked ({reason})"[:255]
                sms.save(update_fields=["parse_notes"])
                return None

            return cls._apply_match_and_fulfill(
                sms=sms,
                payment=locked_payment,
                trigger_source="sms_webhook_checkout_match",
                ip_address=client_ip,
                user_agent=user_agent,
            )

    @classmethod
    def admin_retry_match(cls, sms_id: str, *, actor=None, request=None) -> Dict[str, Any]:
        client_ip = get_trusted_client_ip(request) if request else "127.0.0.1"
        with transaction.atomic():
            sms = IncomingSmsPayment.objects.select_for_update().filter(id=sms_id).first()
            if not sms:
                raise PorasunaException(code="SMS_RECORD_NOT_FOUND", message="এসএমএস রেকর্ড পাওয়া যায়নি।", status=404)

            if sms.status == "MATCHED":
                return {
                    "matched": True,
                    "already_matched": True,
                    "sms_id": str(sms.id),
                    "order_number": sms.matched_order.order_number if sms.matched_order_id else None,
                }

            if sms.status != "UNUSED" or not sms.trx_id:
                raise PorasunaException(
                    code="SMS_NOT_MATCHABLE",
                    message=f"'{sms.status}' স্ট্যাটাসের এসএমএস অটো-ম্যাচ করা যাবে না।",
                    status=400,
                )

            payment = (
                Payment.objects.select_for_update()
                .select_related("order", "order__user", "receiving_account")
                .filter(transaction_id__iexact=sms.trx_id, status="PENDING")
                .first()
            )
            if not payment:
                return {
                    "matched": False,
                    "reason": "no_matching_pending_payment",
                    "sms_id": str(sms.id),
                    "trx_id": sms.trx_id,
                }

            eligible, reason = cls._check_match_eligibility(sms, payment)
            if not eligible:
                sms.parse_notes = f"Admin retry blocked ({reason})"[:255]
                sms.save(update_fields=["parse_notes"])
                return {
                    "matched": False,
                    "reason": reason,
                    "sms_id": str(sms.id),
                    "trx_id": sms.trx_id,
                }

            fulfillment = cls._apply_match_and_fulfill(
                sms=sms,
                payment=payment,
                trigger_source="sms_admin_retry_match",
                actor=actor,
                ip_address=client_ip,
                user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") if request else "Admin Dashboard"),
            )
            return {
                "matched": True,
                "sms_id": str(sms.id),
                "order_number": fulfillment.get("order_number"),
                "invoice_number": fulfillment.get("invoice_number"),
            }
