# -*- coding: utf-8 -*-
"""
apps/commerce/api.py
PORASUNA Digital E-Book Commerce, Cart, Coupons, Orders & bKash Payment API.
Reconciled with PRD v1.0.0, Architecture v4.0.0, and API Specification Domain 3.
"""

import os
import hmac
import logging
import uuid
from decimal import Decimal
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from django.conf import settings
from django.core.cache import cache
from django.db import models, transaction
from django.http import JsonResponse, HttpResponse
from django.utils import timezone
from django.utils.html import escape as html_escape
from ninja import File, Form, Router, Schema
from ninja.files import UploadedFile

from apps.core_platform.envelopes import build_success_envelope
from apps.core_platform.media import resolve_media_url
from apps.core_platform.models import AuditLog
from apps.core_platform.outbox import publish_outbox_event
from apps.core_platform.exceptions import (
    PorasunaException,
    NotFoundException,
    ForbiddenException,
    UnauthorizedException
)
from apps.users_auth.api import get_auth_user, check_admin_permission, check_capability, get_client_ip, _normalize_ip_address
from apps.users_auth.models import User
from apps.commerce.models import (
    Order,
    OrderItem,
    Payment,
    PaymentQRCode,
    PaymentReceivingAccount,
    PaymentReceivingAccountPeriod,
    Coupon,
    CouponReservation,
    CouponUsage,
    IncomingSmsPayment,
    Invoice,
    Refund
)
from apps.commerce.manual_payments import (
    OFFICIAL_SUPPORT_CONTACT_NUMBER,
    ManualPaymentAccountService,
    has_live_nagad_credentials,
    normalize_bd_mobile,
    resolve_gateway_slot,
    validate_trx_id,
)
from apps.commerce.services import (
    CartService,
    CouponService,
    BKashPaymentGateway,
    OrderFulfillmentService
)
from apps.commerce.sms_webhook import (
    SmsPaymentMatchingService,
    verify_sms_webhook_signature,
)
from apps.ebooks.models import BookEntitlement, EBook

router = Router(tags=["Commerce, Orders & Payments"])


# -----------------------------------------------------------------------------
# Input & Output Schemas
# -----------------------------------------------------------------------------

class CartItemInput(Schema):
    ebook_id: str


class CouponApplyInput(Schema):
    code: str
    subtotal: Optional[Decimal] = None
    ebook_ids: Optional[List[str]] = None
    combo_id: Optional[str] = None


class CreateOrderInput(Schema):
    ebook_ids: Optional[List[str]] = None
    combo_id: Optional[str] = None
    coupon_code: Optional[str] = None
    utm_source: Optional[str] = None
    utm_campaign: Optional[str] = None
    utm_content: Optional[str] = None
    ref_code: Optional[str] = None
    visitor_token: Optional[str] = None


class CreateComboCheckoutInput(Schema):
    combo_id: str
    coupon_code: Optional[str] = None
    utm_source: Optional[str] = None
    utm_campaign: Optional[str] = None
    ref_code: Optional[str] = None
    visitor_token: Optional[str] = None


class BKashCreatePaymentInput(Schema):
    order_id: Optional[str] = None
    order_number: Optional[str] = None
    callback_url: Optional[str] = None


class BKashCallbackInput(Schema):
    paymentID: Optional[str] = None
    payment_id: Optional[str] = None
    status: Optional[str] = "success"


class RefundOrderInput(Schema):
    reason: str = "Customer requested refund"
    amount: Optional[Decimal] = None


class FinanceAccountingConfigInput(Schema):
    gateway_fee_rates: Optional[Dict[str, float]] = None
    default_author_royalty_rate: Optional[float] = None
    author_royalty_overrides: Optional[Dict[str, Optional[float]]] = None
    vat_rate: Optional[float] = None
    vat_mode: Optional[str] = None


class RecoverPaymentInput(Schema):
    transaction_id: Optional[str] = None
    force_manual_approve: bool = False
    reason: Optional[str] = None


class CreateRefundInput(Schema):
    order_id: str
    payment_id: Optional[str] = None
    amount: Optional[Decimal] = None
    reason: str = "Customer requested refund"
    status: str = "COMPLETED"  # COMPLETED, PENDING, FAILED



class ManualPaymentInput(Schema):
    payment_method: str = "manual_bkash"  # manual_bkash, manual_nagad
    sender_phone: str
    transaction_id: str
    coupon_code: Optional[str] = None
    ebook_ids: Optional[List[str]] = None
    combo_id: Optional[str] = None
    utm_source: Optional[str] = None
    utm_campaign: Optional[str] = None
    ref_code: Optional[str] = None
    visitor_token: Optional[str] = None


class SmsPaymentWebhookInput(Schema):
    sender_id: str
    body: str
    receiver_number: Optional[str] = None
    device_id: Optional[str] = None
    received_at: Optional[datetime] = None


class NagadCheckoutInput(Schema):
    coupon_code: Optional[str] = None
    ebook_ids: Optional[List[str]] = None
    combo_id: Optional[str] = None
    utm_source: Optional[str] = None
    utm_campaign: Optional[str] = None
    ref_code: Optional[str] = None
    visitor_token: Optional[str] = None


class ReferralTrackInput(Schema):
    partner_code: str
    visitor_token: Optional[str] = None
    landing_path: Optional[str] = "/"
    referrer_url: Optional[str] = ""


class ReferralBindInput(Schema):
    partner_code: Optional[str] = None
    visitor_token: Optional[str] = None


class CreateCouponInput(Schema):
    code: str
    discount_type: str = "PERCENTAGE"  # PERCENTAGE or FIXED_AMOUNT
    discount_value: Decimal
    min_order_amount: Optional[Decimal] = Decimal("0.00")
    max_discount_cap: Optional[Decimal] = None
    usage_limit_total: Optional[int] = None
    usage_limit_per_user: Optional[int] = 1
    valid_from: Optional[str] = None
    valid_until: Optional[str] = None
    is_active: bool = True
    partner_id: Optional[str] = None
    commission_type: Optional[str] = None
    commission_rate: Optional[Decimal] = Decimal("0.00")
    commission_basis: Optional[str] = "DISCOUNTED_PRICE"
    commission_enabled: bool = True
    allow_self_referral: bool = False
    applicable_ebook_ids: Optional[List[str]] = None
    applicable_combo_ids: Optional[List[str]] = None
    applicable_category_ids: Optional[List[str]] = None


class CreateCouponReservationInput(Schema):
    coupon_id: Optional[str] = None
    coupon_code: Optional[str] = None
    user_id: Optional[str] = None
    user_email: Optional[str] = None
    duration_minutes: Optional[int] = 15


class CreateOrderItemInput(Schema):
    order_id: str
    ebook_id: str
    unit_price: Optional[Decimal] = None
    final_price: Optional[Decimal] = None
    recalculate_order: bool = True


class UpdateOrderItemInput(Schema):
    unit_price: Optional[Decimal] = None
    final_price: Optional[Decimal] = None
    recalculate_order: bool = True


class CreateCouponUsageInput(Schema):
    coupon_id: Optional[str] = None
    coupon_code: Optional[str] = None
    user_id: Optional[str] = None
    user_email: Optional[str] = None
    order_id: str
    discount_applied_amount: Optional[Decimal] = Decimal("0.00")


class CreateInvoiceInput(Schema):
    order_id: str
    custom_invoice_number: Optional[str] = None


class AdminCreateOrderInput(Schema):
    user_id: Optional[str] = None
    user_identifier: Optional[str] = None  # email or phone
    ebook_ids: Optional[List[str]] = None
    combo_id: Optional[str] = None
    coupon_code: Optional[str] = None
    gateway: str = "manual_admin"
    transaction_id: Optional[str] = None
    sender_phone: Optional[str] = None
    custom_discount_amount: Optional[Decimal] = None
    auto_approve: bool = True
    utm_source: Optional[str] = None
    utm_campaign: Optional[str] = None


class AdminUpdateOrderInput(Schema):
    order_status: Optional[str] = None
    utm_source: Optional[str] = None
    utm_campaign: Optional[str] = None


class BulkOrderActionInput(Schema):
    order_ids: List[str]
    action: str  # approve, cancel, refund
    reason: Optional[str] = None


class BulkPaymentActionInput(Schema):
    payment_ids: List[str]
    action: str  # approve, reject, refund
    reason: Optional[str] = None


class RejectPaymentInput(Schema):
    reason: Optional[str] = None


class PaymentQRUpdateInput(Schema):
    is_enabled: Optional[bool] = None
    title: Optional[str] = None


class ManualReceivingAccountCreateInput(Schema):
    method: str  # BKASH or NAGAD
    account_number: str
    account_type: Optional[str] = "personal"
    label: Optional[str] = ""
    notes: Optional[str] = ""
    reason: Optional[str] = ""


class ManualReceivingAccountReactivateInput(Schema):
    reason: Optional[str] = ""


class ManualPaymentToggleInput(Schema):
    manual_enabled: Optional[bool] = None
    manual_bkash_enabled: Optional[bool] = None
    merchant_bkash_enabled: Optional[bool] = None
    manual_nagad_enabled: Optional[bool] = None
    merchant_nagad_enabled: Optional[bool] = None
    nagad_enabled: Optional[bool] = None
    bkash_enabled: Optional[bool] = None


class UpdateCouponInput(Schema):
    code: Optional[str] = None
    discount_type: Optional[str] = None
    discount_value: Optional[Decimal] = None
    min_order_amount: Optional[Decimal] = None
    max_discount_cap: Optional[Decimal] = None
    clear_max_discount_cap: bool = False
    usage_limit_total: Optional[int] = None
    clear_usage_limit_total: bool = False
    usage_limit_per_user: Optional[int] = None
    valid_from: Optional[str] = None
    valid_until: Optional[str] = None
    is_active: Optional[bool] = None
    partner_id: Optional[str] = None
    clear_partner: bool = False
    commission_type: Optional[str] = None
    commission_rate: Optional[Decimal] = None
    commission_basis: Optional[str] = None
    commission_enabled: Optional[bool] = None
    allow_self_referral: Optional[bool] = None
    applicable_ebook_ids: Optional[List[str]] = None
    applicable_combo_ids: Optional[List[str]] = None
    applicable_category_ids: Optional[List[str]] = None


class BulkCouponActionInput(Schema):
    coupon_ids: List[str]
    action: str  # activate, deactivate, delete


class ExtendReservationInput(Schema):
    minutes: int = 15





# -----------------------------------------------------------------------------
# 1. Cart Management Endpoints
# -----------------------------------------------------------------------------

@router.get("/cart", summary="Retrieve active customer cart")
def get_cart_endpoint(request):
    user = get_auth_user(request)
    cart = CartService.get_cart(user)
    return build_success_envelope(cart, request=request)


@router.post("/cart/items", summary="Add e-book to customer cart")
def add_cart_item_endpoint(request, payload: CartItemInput):
    user = get_auth_user(request)
    cart = CartService.add_item(user, payload.ebook_id)
    return build_success_envelope(cart, request=request)


@router.delete("/cart/items/{ebook_id}", summary="Remove e-book from customer cart")
def remove_cart_item_endpoint(request, ebook_id: str):
    user = get_auth_user(request)
    cart = CartService.remove_item(user, ebook_id)
    return build_success_envelope(cart, request=request)


# -----------------------------------------------------------------------------
# 2. Coupon Validation & Reservation
# -----------------------------------------------------------------------------

@router.post("/coupons/apply", summary="Validate and reserve coupon for 15 minutes")
def apply_coupon_endpoint(request, payload: CouponApplyInput):
    user = get_auth_user(request)
    from apps.ebooks.models import EBookCombo

    eff_combo_id = payload.combo_id
    eff_ebook_ids = payload.ebook_ids

    if eff_combo_id:
        combo = EBookCombo.objects.filter(id=eff_combo_id, is_active=True).first()
        if not combo:
            raise NotFoundException(details={"message": "কম্বো অফারটি পাওয়া যায়নি বা সক্রিয় নেই।"})
        subtotal = Decimal(combo.combo_price).quantize(Decimal("0.01"))
    elif eff_ebook_ids:
        books = list(EBook.objects.filter(id__in=eff_ebook_ids, status='PUBLISHED'))
        subtotal = sum((b.price for b in books), Decimal("0.00")).quantize(Decimal("0.01"))
        eff_ebook_ids = [str(b.id) for b in books]
    else:
        cart = CartService.get_cart(user)
        subtotal = Decimal(cart["subtotal"]).quantize(Decimal("0.01"))
        eff_ebook_ids = [str(item["ebook_id"]) for item in cart.get("items", []) if item.get("ebook_id")]

    if subtotal <= Decimal("0.00"):
        raise PorasunaException(
            code="EMPTY_AMOUNT",
            message="কুপন ব্যবহারের জন্য কার্টে বা অর্ডারে মূল্য থাকা আবশ্যক।",
            status=400
        )

    coupon, discount, reservation = CouponService.validate_and_reserve_coupon(
        code=payload.code,
        user=user,
        order_amount=subtotal,
        ebook_ids=eff_ebook_ids,
        combo_id=eff_combo_id,
    )

    final_payable = max(Decimal("0.00"), subtotal - discount).quantize(Decimal("0.01"))

    return build_success_envelope({
        "coupon_code": coupon.code,
        "discount_type": coupon.discount_type,
        "discount_value": str(coupon.discount_value),
        "discount_applied": str(discount),
        "final_payable": str(final_payable),
        "reservation_id": str(reservation.id),
        "reserved_until": reservation.reserved_until.isoformat()
    }, request=request)


# -----------------------------------------------------------------------------
# 3. Checkout & bKash Payment Workflow
# -----------------------------------------------------------------------------

def is_payment_gateway_enabled(gateway_key: str) -> bool:
    """Checks whether the specified gateway (bkash, nagad, manual) is enabled in platform settings."""
    default_map = {"bkash": True, "nagad": False, "manual": True}
    try:
        from apps.core_platform.models import PlatformSetting
        setting = PlatformSetting.objects.filter(id="payment_gateways_config").first()
        if setting and isinstance(setting.value, dict):
            return bool(setting.value.get(f"{gateway_key}_enabled", default_map.get(gateway_key, True)))
    except Exception:
        pass
    return default_map.get(gateway_key, True)


def _fulfill_zero_amount_order(request, order: Order, redirect_key: Optional[str] = None):
    """Fulfills a zero-payable (free/100%-discounted) order immediately without external gateway calls."""
    free_payment = Payment.objects.create(
        order=order,
        gateway='promo_free',
        payment_id=f"FREE_{uuid.uuid4().hex[:12].upper()}",
        amount=Decimal("0.00"),
        currency=order.currency,
        status='PENDING'
    )
    fulfillment = OrderFulfillmentService.fulfill_order(
        free_payment,
        free_payment.payment_id,
        {"status": "Completed", "free_order": True}
    )
    res_payload = {
        "order_id": str(order.id),
        "order_number": order.order_number,
        "subtotal_amount": str(order.subtotal_amount),
        "discount_amount": str(order.discount_amount),
        "payable_amount": "0.00",
        "currency": order.currency,
        "order_status": "COMPLETED",
        "payment_id": free_payment.payment_id,
        "bkash_redirect_url": None,
        "is_free": True,
        "fulfillment": fulfillment,
    }
    if redirect_key:
        res_payload[redirect_key] = f"/pay/callback?paymentID={free_payment.payment_id}&status=success"
    return build_success_envelope(res_payload, request=request)


@router.post("/checkout/create-order", summary="Create pending order from cart or ebook items")
@router.post("/checkout", summary="Alias for Create Order and checkout initiate")
def create_order_endpoint(request, payload: Optional[CreateOrderInput] = None):
    user = get_auth_user(request)
    ebook_ids = payload.ebook_ids if payload else None
    coupon_code = payload.coupon_code if payload else None
    utm_data = getattr(request, 'utm_data', {}) or {}
    utm_source = (payload.utm_source if payload and payload.utm_source else None) or utm_data.get('utm_source')
    utm_campaign = (payload.utm_campaign if payload and payload.utm_campaign else None) or utm_data.get('utm_campaign')
    ref_code = (payload.ref_code if payload and payload.ref_code else None) or request.COOKIES.get("porasuna_ref")
    visitor_token = (payload.visitor_token if payload and payload.visitor_token else None) or request.COOKIES.get("porasuna_visitor")

    if payload and payload.combo_id:
        order, reservation = OrderFulfillmentService.create_combo_order(
            user=user,
            combo_id=payload.combo_id,
            coupon_code=coupon_code,
            utm_source=utm_source,
            utm_campaign=utm_campaign,
            ref_code=ref_code,
            visitor_token=visitor_token,
        )
    else:
        order, reservation = OrderFulfillmentService.create_order(
            user=user,
            ebook_ids=ebook_ids,
            coupon_code=coupon_code,
            utm_source=utm_source,
            utm_campaign=utm_campaign,
            ref_code=ref_code,
            visitor_token=visitor_token,
        )

    # If order is completely free (0.00 BDT) after 100% coupon or promotional waiver
    if order.payable_amount <= Decimal("0.00"):
        return _fulfill_zero_amount_order(request, order)

    # Verify if bKash gateway is enabled
    if not is_payment_gateway_enabled('bkash'):
        raise PorasunaException(
            code="BKASH_GATEWAY_DISABLED",
            message="বিকাশ পেমেন্ট গেটওয়ে সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে নগদ বা ম্যানুয়াল সেন্ড মানি ব্যবহার করুন।",
            status=400
        )

    # Automatically initiate bKash payment URL
    bkash_res = BKashPaymentGateway.create_payment(order)

    return build_success_envelope({
        "order_id": str(order.id),
        "order_number": order.order_number,
        "subtotal_amount": str(order.subtotal_amount),
        "discount_amount": str(order.discount_amount),
        "payable_amount": str(order.payable_amount),
        "currency": order.currency,
        "order_status": order.order_status,
        "payment_id": bkash_res["payment_id"],
        "bkash_redirect_url": bkash_res["bkash_redirect_url"],
    }, request=request)


@router.post("/checkout/combo", summary="Create order and initiate checkout for a combo offer")
def checkout_combo_endpoint(request, payload: CreateComboCheckoutInput):
    order_input = CreateOrderInput(
        combo_id=payload.combo_id,
        coupon_code=payload.coupon_code,
        utm_source=payload.utm_source,
        utm_campaign=payload.utm_campaign,
        ref_code=payload.ref_code,
        visitor_token=payload.visitor_token,
    )
    return create_order_endpoint(request, order_input)


@router.post("/referrals/track", summary="Track public referral link visit (30-day attribution window)")
def track_referral_click_endpoint(request, payload: ReferralTrackInput):
    from apps.commerce.commission_services import ReferralService, ATTRIBUTION_WINDOW_DAYS
    user = None
    try:
        from apps.users_auth.api import get_optional_auth_user
        user = get_optional_auth_user(request)
    except Exception:
        user = getattr(request, "user", None)
        if user and not getattr(user, "is_authenticated", False):
            user = None

    from apps.core_platform.network import get_trusted_client_ip
    ip_addr = get_trusted_client_ip(request)
    ua = request.META.get("HTTP_USER_AGENT", "")
    vt = payload.visitor_token or request.COOKIES.get("porasuna_visitor")
    data = ReferralService.track_click(
        partner_code=payload.partner_code,
        visitor_token=vt,
        landing_path=payload.landing_path or "/",
        referrer_url=payload.referrer_url or request.META.get("HTTP_REFERER", ""),
        ip_address=ip_addr,
        user_agent=ua,
        user=user,
    )
    resp = JsonResponse({"success": True, "data": data})
    max_age = ATTRIBUTION_WINDOW_DAYS * 86400
    resp.set_cookie("porasuna_ref", data["partner_code"], max_age=max_age, samesite="Lax", path="/")
    resp.set_cookie("porasuna_visitor", data["visitor_token"], max_age=max_age, samesite="Lax", path="/")
    return resp


@router.post("/referrals/bind", summary="Bind authenticated user to active 30-day referral click")
def bind_referral_user_endpoint(request, payload: Optional[ReferralBindInput] = None):
    from apps.commerce.commission_services import ReferralService
    user = get_auth_user(request)
    partner_code = (payload.partner_code if payload and payload.partner_code else None) or request.COOKIES.get("porasuna_ref")
    visitor_token = (payload.visitor_token if payload and payload.visitor_token else None) or request.COOKIES.get("porasuna_visitor")
    attr = ReferralService.bind_visitor_to_user(
        user=user,
        partner_code=partner_code,
        visitor_token=visitor_token,
    )
    return build_success_envelope({
        "attributed": attr is not None,
        "partner_code": attr.partner.partner_code if attr else None,
        "expires_at": attr.expires_at.isoformat() if attr else None,
    }, request=request)


@router.post("/checkout/bkash/create-payment", summary="Initiate bKash payment for an existing order")
def bkash_create_payment_endpoint(request, payload: BKashCreatePaymentInput):
    user = get_auth_user(request)
    if not is_payment_gateway_enabled('bkash'):
        raise PorasunaException(
            code="BKASH_GATEWAY_DISABLED",
            message="বিকাশ পেমেন্ট গেটওয়ে সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে অন্য পেমেন্ট মেথড ব্যবহার করুন।",
            status=400
        )
    order = None

    if payload.order_id:
        order = Order.objects.filter(id=payload.order_id, user=user).first()
    elif payload.order_number:
        order = Order.objects.filter(order_number=payload.order_number, user=user).first()

    if not order:
        raise NotFoundException(details={"message": "নির্দিষ্ট অর্ডারটি পাওয়া যায়নি।"})

    if order.order_status == 'COMPLETED':
        raise PorasunaException(code="ORDER_ALREADY_PAID", message="এই অর্ডারটি ইতোমধ্যে পরিশোধিত হয়েছে।", status=400)

    bkash_res = BKashPaymentGateway.create_payment(order, callback_url=payload.callback_url)
    safe_res = {k: v for k, v in bkash_res.items() if k != "payment"}
    safe_res.setdefault("order_id", str(order.id))
    return build_success_envelope(safe_res, request=request)


@router.post("/checkout/manual", summary="Submit Personal or Merchant manual Send Money / Make Payment (bKash/Nagad)")
@router.post("/checkout/merchant", summary="Submit Merchant Make Payment (bKash Merchant / Nagad Merchant TrxID)")
def manual_checkout_endpoint(request, payload: ManualPaymentInput):
    from django.db import IntegrityError, transaction

    user = get_auth_user(request)

    if not is_payment_gateway_enabled('manual'):
        raise PorasunaException(
            code="MANUAL_PAYMENT_DISABLED",
            message="ম্যানুয়াল / মার্চেন্ট পেমেন্ট মেথড বর্তমানে সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে অন্য গেটওয়ে ব্যবহার করুন।",
            status=400
        )

    raw_sender = (payload.sender_phone or "").strip()
    raw_trx = (payload.transaction_id or "").strip()
    if not raw_sender or not raw_trx:
        raise PorasunaException(
            code="MANUAL_PAYMENT_DETAILS_REQUIRED",
            message="প্রেরক মোবাইল নম্বর এবং ট্রানজেকশন আইডি (TrxID) উভয়ই আবশ্যক।",
            status=400
        )

    sender_phone = normalize_bd_mobile(raw_sender, field_label="প্রেরক মোবাইল নম্বর")
    trx_id = validate_trx_id(raw_trx)

    from apps.commerce.fraud import FraudMonitoringService
    from apps.core_platform.network import get_trusted_client_ip
    FraudMonitoringService.evaluate_checkout_risk(
        user=user,
        ip_address=get_trusted_client_ip(request),
        transaction_id=trx_id,
        sender_phone=sender_phone,
        raise_on_block=True,
    )

    if Payment.objects.filter(transaction_id__iexact=trx_id).exists():
        raise PorasunaException(
            code="DUPLICATE_TRANSACTION_ID",
            message="এই ট্রানজ্যাকশন আইডিটি ইতোমধ্যে অন্য একটি অর্ডারে ব্যবহৃত হয়েছে। অনুগ্রহ করে সঠিক TrxID দিন।",
            status=400
        )

    utm_data = getattr(request, 'utm_data', {}) or {}
    utm_source = payload.utm_source or utm_data.get('utm_source')
    utm_campaign = payload.utm_campaign or utm_data.get('utm_campaign')

    target_method_key, acc_type, gateway, flag_key = resolve_gateway_slot(payload.payment_method)
    is_merchant = acc_type == "merchant"

    from apps.core_platform.models import PlatformSetting
    pg_setting = PlatformSetting.objects.filter(id="payment_gateways_config").first()
    pg_val = pg_setting.value if (pg_setting and isinstance(pg_setting.value, dict)) else {}

    # Strict server-side enablement guard per individual channel (personal vs merchant, bKash vs Nagad)
    if pg_val.get(flag_key) is False:
        disabled_codes = {
            "manual_bkash_enabled": ("MANUAL_BKASH_DISABLED", "পার্সোনাল বিকাশ পেমেন্ট বর্তমানে বন্ধ আছে।"),
            "merchant_bkash_enabled": ("MERCHANT_BKASH_DISABLED", "বিকাশ মার্চেন্ট পেমেন্ট বর্তমানে বন্ধ আছে।"),
            "manual_nagad_enabled": ("MANUAL_NAGAD_DISABLED", "পার্সোনাল নগদ পেমেন্ট বর্তমানে বন্ধ আছে।"),
            "merchant_nagad_enabled": ("MERCHANT_NAGAD_DISABLED", "নগদ মার্চেন্ট পেমেন্ট বর্তমানে বন্ধ আছে।"),
        }
        code_err, msg_err = disabled_codes.get(flag_key, ("PAYMENT_METHOD_DISABLED", "এই পেমেন্ট মেথডটি বর্তমানে বন্ধ রয়েছে।"))
        raise PorasunaException(code=code_err, message=msg_err, status=400)

    active_acc, active_period = ManualPaymentAccountService.get_active_account_and_period(
        target_method_key,
        account_type=acc_type,
    )
    if not active_acc:
        slot_title = ManualPaymentAccountService._method_display_label(target_method_key, acc_type)
        raise PorasunaException(
            code="MANUAL_ACCOUNT_NOT_CONFIGURED",
            message=(
                f"বর্তমানে কোনো সক্রিয় {slot_title} রিসিভিং নম্বর সেট করা নেই। "
                f"সহায়তার জন্য {OFFICIAL_SUPPORT_CONTACT_NUMBER} নম্বরে যোগাযোগ করুন।"
            ),
            status=400,
        )

    # Create Order, Payment snapshot & initial Receipt Slip inside atomic transaction (NEVER auto-complete/simulate)
    ref_code = (payload.ref_code if payload and payload.ref_code else None) or request.COOKIES.get("porasuna_ref")
    visitor_token = (payload.visitor_token if payload and payload.visitor_token else None) or request.COOKIES.get("porasuna_visitor")
    now = timezone.now()

    gateway_name_map = {
        "manual_bkash": "বিকাশ (পার্সোনাল)",
        "merchant_bkash": "বিকাশ (মার্চেন্ট Make Payment)",
        "manual_nagad": "নগদ (পার্সোনাল)",
        "merchant_nagad": "নগদ (মার্চেন্ট Make Payment)",
    }
    gateway_name = gateway_name_map.get(gateway, gateway.upper())

    try:
        with transaction.atomic():
            if payload.combo_id:
                order, reservation = OrderFulfillmentService.create_combo_order(
                    user=user,
                    combo_id=payload.combo_id,
                    coupon_code=payload.coupon_code,
                    utm_source=utm_source,
                    utm_campaign=utm_campaign,
                    ref_code=ref_code,
                    visitor_token=visitor_token,
                )
            else:
                order, reservation = OrderFulfillmentService.create_order(
                    user=user,
                    ebook_ids=payload.ebook_ids,
                    coupon_code=payload.coupon_code,
                    utm_source=utm_source,
                    utm_campaign=utm_campaign,
                    ref_code=ref_code,
                    visitor_token=visitor_token,
                )

            if order.payable_amount <= Decimal("0.00"):
                return _fulfill_zero_amount_order(request, order)

            if Payment.objects.filter(transaction_id__iexact=trx_id).exists():
                raise PorasunaException(
                    code="DUPLICATE_TRANSACTION_ID",
                    message="এই ট্রানজ্যাকশন আইডিটি ইতোমধ্যে অন্য একটি অর্ডারে ব্যবহৃত হয়েছে। অনুগ্রহ করে সঠিক TrxID দিন।",
                    status=400,
                )

            active_qr = PaymentQRCode.objects.filter(
                method=target_method_key,
                account_type=acc_type,
                is_active=True,
                is_enabled=True,
            ).filter(
                models.Q(receiving_account=active_acc) | models.Q(receiving_account__isnull=True)
            ).first()
            prefix = "MRC" if is_merchant else "MAN"
            gw_tag = "BK" if target_method_key == "BKASH" else "NGD"
            payment_id = f"{prefix}_{gw_tag}_{uuid.uuid4().hex[:10].upper()}"
            payment = Payment.objects.create(
                order=order,
                gateway=gateway,
                transaction_id=trx_id,
                payment_id=payment_id,
                amount=order.payable_amount,
                currency=order.currency,
                status='PENDING',
                receiving_account=active_acc,
                receiving_account_period=active_period,
                qr_code=active_qr,
                receiving_account_number=active_acc.account_number,
                sender_phone=sender_phone,
                submitted_at=now,
                raw_gateway_response={
                    "sender_phone": sender_phone,
                    "method": gateway_name,
                    "payment_method": target_method_key,
                    "account_type": acc_type,
                    "is_merchant": is_merchant,
                    "trx_id": trx_id,
                    "receiving_account_id": str(active_acc.id),
                    "receiving_account_number": active_acc.account_number,
                    "receiving_account_type": active_acc.account_type,
                    "receiving_period_id": str(active_period.id) if active_period else None,
                    "qr_code_id": str(active_qr.id) if active_qr else None,
                    "support_contact_number": OFFICIAL_SUPPORT_CONTACT_NUMBER,
                    "submitted_at": now.isoformat(),
                    "note": "অ্যাডমিন অনুমোদনের অপেক্ষায় রয়েছে।",
                }
            )
            receipt = OrderFulfillmentService.create_or_update_receipt_for_payment(
                order,
                payment,
                receipt_status="PENDING_VERIFICATION",
            )
    except IntegrityError:
        raise PorasunaException(
            code="DUPLICATE_TRANSACTION_ID",
            message="এই ট্রানজ্যাকশন আইডিটি ইতোমধ্যে অন্য একটি অর্ডারে ব্যবহৃত হয়েছে। অনুগ্রহ করে সঠিক TrxID দিন।",
            status=400,
        )

    # Direction 2: If matching MFS SMS already arrived before customer submitted TrxID, auto-verify immediately.
    auto_fulfillment = None
    try:
        auto_fulfillment = SmsPaymentMatchingService.try_match_payment_with_unused_sms(
            payment,
            request=request,
        )
        if auto_fulfillment:
            order.refresh_from_db()
            receipt.refresh_from_db()
    except Exception as auto_err:
        logging.getLogger(__name__).warning(
            f"SMS auto-match check failed for payment {payment.payment_id}: {auto_err}"
        )

    is_auto_verified = bool(auto_fulfillment)
    response_message = (
        "আপনার পেমেন্ট SMS-এর মাধ্যমে স্বয়ংক্রিয়ভাবে যাচাই সম্পন্ন হয়েছে এবং ই-বুক অ্যাক্সেস সক্রিয় করা হয়েছে!"
        if is_auto_verified
        else (
            f"আপনার {'মার্চেন্ট মেক পেমেন্ট' if is_merchant else 'পার্সোনাল সেন্ড মানি'} তথ্য সফলভাবে জমা হয়েছে! "
            f"দ্রুত ভেরিফিকেশনের জন্য এখনই {OFFICIAL_SUPPORT_CONTACT_NUMBER} "
            "নম্বরে যোগাযোগ করে আপনার Sender Mobile Number ও Transaction ID জানিয়ে দিন।"
        )
    )

    return build_success_envelope({
        "order_id": str(order.id),
        "order_number": order.order_number,
        "invoice_number": receipt.invoice_number,
        "receipt_number": receipt.invoice_number,
        "receipt_status": receipt.receipt_status,
        "payable_amount": str(order.payable_amount),
        "currency": order.currency,
        "order_status": order.order_status,
        "payment_id": payment.payment_id,
        "gateway": gateway,
        "gateway_name": gateway_name,
        "payment_method": target_method_key,
        "account_type": acc_type,
        "transaction_id": trx_id,
        "sender_phone": sender_phone,
        "receiving_account_id": str(active_acc.id),
        "receiving_account_number": active_acc.account_number,
        "receiving_account_type": active_acc.account_type,
        "support_contact_number": OFFICIAL_SUPPORT_CONTACT_NUMBER,
        "submitted_at": now.isoformat(),
        "auto_verified": is_auto_verified,
        "books_unlocked": auto_fulfillment.get("books_unlocked", []) if auto_fulfillment else [],
        "message": response_message,
    }, request=request)


@router.post("/checkout/nagad/create-payment", summary="Initiate Nagad Mobile Banking payment")
def nagad_checkout_endpoint(request, payload: Optional[NagadCheckoutInput] = None):
    user = get_auth_user(request)

    if not is_payment_gateway_enabled('nagad'):
        raise PorasunaException(
            code="NAGAD_GATEWAY_DISABLED",
            message="নগদ পেমেন্ট গেটওয়ে সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে বিকাশ বা ম্যানুয়াল সেন্ড মানি ব্যবহার করুন।",
            status=400
        )

    is_dev_or_test = bool(getattr(settings, "DEBUG", False) or os.getenv("TESTING") or getattr(settings, "TESTING", False))
    is_prod_env = (os.environ.get("DJANGO_ENV") or os.environ.get("ENVIRONMENT") or "").strip().lower() == "production"
    # Fail closed in production until a real server-to-server Nagad PGW initiate/verify integration exists.
    if is_prod_env and not is_dev_or_test:
        raise PorasunaException(
            code="NAGAD_GATEWAY_UNAVAILABLE",
            message="অনলাইন নগদ গেটওয়ে ভেরিফিকেশন কনফিগার করা নেই। অনুগ্রহ করে পার্সোনাল বা মার্চেন্ট নগদ ব্যবহার করুন।",
            status=400,
        )

    ebook_ids = payload.ebook_ids if payload else None
    coupon_code = payload.coupon_code if payload else None
    utm_data = getattr(request, 'utm_data', {}) or {}
    utm_source = (payload.utm_source if payload and payload.utm_source else None) or utm_data.get('utm_source')
    utm_campaign = (payload.utm_campaign if payload and payload.utm_campaign else None) or utm_data.get('utm_campaign')
    ref_code = (payload.ref_code if payload and payload.ref_code else None) or request.COOKIES.get("porasuna_ref")
    visitor_token = (payload.visitor_token if payload and payload.visitor_token else None) or request.COOKIES.get("porasuna_visitor")

    if payload and payload.combo_id:
        order, reservation = OrderFulfillmentService.create_combo_order(
            user=user,
            combo_id=payload.combo_id,
            coupon_code=coupon_code,
            utm_source=utm_source,
            utm_campaign=utm_campaign,
            ref_code=ref_code,
            visitor_token=visitor_token,
        )
    else:
        order, reservation = OrderFulfillmentService.create_order(
            user=user,
            ebook_ids=ebook_ids,
            coupon_code=coupon_code,
            utm_source=utm_source,
            utm_campaign=utm_campaign,
            ref_code=ref_code,
            visitor_token=visitor_token,
        )

    if order.payable_amount <= Decimal("0.00"):
        return _fulfill_zero_amount_order(request, order, redirect_key="nagad_redirect_url")

    payment_id = f"NGD_{uuid.uuid4().hex[:12].upper()}"
    payment = Payment.objects.create(
        order=order,
        gateway='nagad',
        payment_id=payment_id,
        amount=order.payable_amount,
        currency=order.currency,
        status='PENDING',
        raw_gateway_response={"gateway": "Nagad Mobile Banking", "mode": "simulated_direct"}
    )

    # Nagad direct simulation redirect to callback
    nagad_redirect_url = f"/pay/callback?paymentID={payment_id}&gateway=nagad&status=success"

    return build_success_envelope({
        "order_id": str(order.id),
        "order_number": order.order_number,
        "payable_amount": str(order.payable_amount),
        "currency": order.currency,
        "order_status": order.order_status,
        "payment_id": payment_id,
        "nagad_redirect_url": nagad_redirect_url,
    }, request=request)


@router.post("/checkout/bkash/callback", summary="bKash Server-to-Server Payment Callback")
@router.post("/payments/bkash/callback", summary="Alias for bKash Payment Callback")
def bkash_callback_endpoint(request, payload: BKashCallbackInput):
    from django.db import transaction

    payment_id = (payload.paymentID or payload.payment_id or "").strip()
    if not payment_id:
        raise PorasunaException(code="PAYMENT_ID_REQUIRED", message="paymentID ফিল্ড আবশ্যক।", status=400)

    webhook_secret = getattr(settings, "PAYMENT_WEBHOOK_SECRET", "") or os.getenv("PAYMENT_WEBHOOK_SECRET", "")
    hdr_secret = request.headers.get("X-Porasuna-Webhook-Secret", "")
    is_trusted_webhook = bool(webhook_secret and hdr_secret and hmac.compare_digest(webhook_secret, hdr_secret))

    auth_user = None
    if not is_trusted_webhook:
        auth_user = get_auth_user(request)

    payment = Payment.objects.filter(payment_id=payment_id).select_related("order", "order__user").first()
    if not payment:
        raise NotFoundException(details={"message": "পেমেন্ট রেকর্ড পাওয়া যায়নি।"})

    if auth_user and payment.order.user_id != auth_user.id and not auth_user.is_staff and not auth_user.is_superuser:
        raise ForbiddenException(details={"message": "অন্যের পেমেন্ট কলব্যাক পরিবর্তন করার অনুমতি নেই।"})

    status_str = (payload.status or "success").lower().strip()
    if status_str not in ("success", "completed"):
        with transaction.atomic():
            lp = Payment.objects.select_for_update().select_related("order").get(id=payment.id)
            if lp.status in ("INITIATED", "PENDING"):
                lp.status = "FAILED"
                lp.save(update_fields=["status"])
                if lp.order.order_status == "PENDING":
                    lp.order.order_status = "FAILED"
                    lp.order.save(update_fields=["order_status"])
                CouponService.release_order_reservation(lp.order)
        raise PorasunaException(
            code="PAYMENT_CANCELLED_OR_FAILED",
            message="গেটওয়েতে পেমেন্ট বাতিল বা ব্যর্থ হয়েছে।",
            status=400
        )

    # Disallow simulated direct Nagad completion outside dev/testing unless real Nagad gateway verification exists
    if payment_id.startswith("NGD_") or payment.gateway == "nagad":
        if payment.gateway != "nagad":
            raise PorasunaException(
                code="INVALID_PAYMENT_GATEWAY",
                message="অবৈধ গেটওয়ে সমন্বয়।",
                status=400,
            )
        if not is_payment_gateway_enabled("nagad"):
            raise PorasunaException(
                code="NAGAD_GATEWAY_DISABLED",
                message="সিমুলেটেড নগদ গেটওয়ে বন্ধ আছে। অনুগ্রহ করে পার্সোনাল বা মার্চেন্ট নগদ মেথড ব্যবহার করুন।",
                status=400,
            )
        is_dev_or_test = bool(getattr(settings, "DEBUG", False) or os.getenv("TESTING") or getattr(settings, "TESTING", False))
        is_prod_env = (os.environ.get("DJANGO_ENV") or os.environ.get("ENVIRONMENT") or "").strip().lower() == "production"
        # Fail closed in production because only simulated Nagad fulfillment is implemented here (no S2S verification).
        if not is_dev_or_test and is_prod_env:
            raise PorasunaException(
                code="NAGAD_GATEWAY_UNAVAILABLE",
                message="প্রোডাকশনে অটোমেটিক নগদ গেটওয়ে ভেরিফিকেশন কনফিগার করা নেই।",
                status=400,
            )
        if payment.status in ("FAILED", "CANCELLED", "REJECTED", "REFUNDED"):
            raise PorasunaException(
                code="INVALID_PAYMENT_TRANSITION",
                message="বাতিল বা ব্যর্থ পেমেন্ট পুনরায় সম্পন্ন করা যাবে না।",
                status=400,
            )
        trx = f"NGD_TRX_{uuid.uuid4().hex[:8].upper()}"
        res = OrderFulfillmentService.fulfill_order(
            payment,
            trx,
            {"gateway": "Nagad Mobile Banking", "status": "Completed"},
        )
        return build_success_envelope(res, request=request)

    # Execute and fulfill bKash payment strictly
    res = BKashPaymentGateway.execute_payment(payment_id)
    return build_success_envelope(res, request=request)


@router.post("/webhooks/sms-payment", summary="Ingest signed bKash/Nagad SMS from Android listener for automatic TrxID matching")
def sms_payment_webhook_endpoint(request, payload: SmsPaymentWebhookInput):
    verify_sms_webhook_signature(request)
    res = SmsPaymentMatchingService.ingest_and_match_sms(
        sender_id=payload.sender_id,
        raw_sms=payload.body,
        receiver_number=payload.receiver_number,
        device_id=payload.device_id,
        received_at=payload.received_at,
        request=request,
    )
    return build_success_envelope(res, request=request)


# -----------------------------------------------------------------------------
# 4. Orders History, Details & Invoice
# -----------------------------------------------------------------------------

def _serialize_primary_order_payment(payments_list: List[Payment]) -> Optional[Dict[str, Any]]:
    """Serializes the authoritative customer payment slot summary for an order."""
    first_p = next(
        (p for p in payments_list if p.status in ('SUCCESS', 'REFUNDED')),
        None,
    ) or (payments_list[0] if payments_list else None)
    if not first_p:
        return None
    resp = first_p.raw_gateway_response if isinstance(first_p.raw_gateway_response, dict) else {}
    gw = first_p.gateway or ""
    acc_type = (
        "merchant"
        if gw in ("merchant_bkash", "merchant_nagad")
        else ("personal" if gw in ("manual_bkash", "manual_nagad") else ("gateway" if gw in ("bkash", "nagad") else "system"))
    )
    return {
        "payment_id": first_p.payment_id,
        "gateway": first_p.gateway,
        "account_type": acc_type,
        "transaction_id": first_p.transaction_id,
        "status": first_p.status,
        "sender_phone": first_p.sender_phone or resp.get("sender_phone"),
        "receiving_account_number": first_p.receiving_account_number or resp.get("receiving_account_number"),
        "method_name": resp.get("method") or first_p.gateway.replace("_", " ").upper(),
    }


def _serialize_customer_order_items(items_list: List[OrderItem]) -> List[Dict[str, Any]]:
    """Serializes order line items with normalized cover media URLs."""
    return [
        {
            "id": str(i.id),
            "ebook_id": str(i.ebook.id),
            "title": i.ebook.title,
            "cover_image_url": resolve_media_url(i.ebook.cover_image_url),
            "unit_price": str(i.unit_price),
            "final_price": str(i.final_price),
        }
        for i in items_list
    ]


@router.get("/orders", summary="List authenticated customer order history")
def list_orders_endpoint(request):
    user = get_auth_user(request)
    orders = (
        Order.objects.filter(user=user)
        .prefetch_related('items__ebook', 'payments__receiving_account', 'invoices')
        .order_by('-created_at')
    )

    data = []
    for o in orders:
        payments_list = list(o.payments.all())
        p_data = _serialize_primary_order_payment(payments_list)
        invoices_list = list(o.invoices.all())
        inv = max(invoices_list, key=lambda x: x.created_at) if invoices_list else None
        items_list = list(o.items.all())

        data.append({
            "id": str(o.id),
            "order_number": o.order_number,
            "order_status": o.order_status,
            "invoice_number": inv.invoice_number if inv else None,
            "receipt_status": inv.receipt_status if inv else None,
            "subtotal_amount": str(o.subtotal_amount),
            "discount_amount": str(o.discount_amount),
            "payable_amount": str(o.payable_amount),
            "currency": o.currency,
            "completed_at": o.completed_at.isoformat() if o.completed_at else None,
            "created_at": o.created_at.isoformat(),
            "items_count": len(items_list),
            "payment": p_data,
            "items": _serialize_customer_order_items(items_list),
        })

    return build_success_envelope(data, request=request)


@router.get("/orders/{order_id}", summary="Get order details by UUID or order number")
def get_order_endpoint(request, order_id: str):
    user = get_auth_user(request)
    order = None

    q = (Order.objects.all() if user.is_staff else Order.objects.filter(user=user)).prefetch_related(
        'items__ebook', 'payments__receiving_account', 'invoices', 'refunds'
    )
    try:
        order = q.filter(id=order_id).first()
    except Exception:
        pass

    if not order:
        order = q.filter(order_number=order_id).first()

    if not order:
        raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

    invoices_list = list(order.invoices.all())
    invoice = max(invoices_list, key=lambda x: x.created_at) if invoices_list else None
    payments_list = list(order.payments.all())
    successful_payment = next((p for p in payments_list if p.status in ('SUCCESS', 'REFUNDED')), None)
    refunds_list = sorted(order.refunds.all(), key=lambda r: r.created_at, reverse=True)
    completed_refunds_total = sum(
        (r.amount for r in refunds_list if r.status == 'COMPLETED'),
        Decimal("0.00"),
    ).quantize(Decimal("0.01"))
    effective_refunded = (
        completed_refunds_total
        if completed_refunds_total > Decimal("0.00")
        else Decimal(str((invoice.refunded_amount if invoice else None) or "0.00")).quantize(Decimal("0.01"))
    )

    return build_success_envelope({
        "id": str(order.id),
        "order_number": order.order_number,
        "order_status": order.order_status,
        "subtotal_amount": str(order.subtotal_amount),
        "discount_amount": str(order.discount_amount),
        "payable_amount": str(order.payable_amount),
        "currency": order.currency,
        "completed_at": order.completed_at.isoformat() if order.completed_at else None,
        "created_at": order.created_at.isoformat(),
        "invoice_number": invoice.invoice_number if invoice else None,
        "receipt_status": invoice.receipt_status if invoice else None,
        "combo_id": str(order.combo_id) if order.combo_id else None,
        "combo_title": order.combo_title or None,
        "transaction_id": successful_payment.transaction_id if successful_payment else None,
        "payment_gateway": successful_payment.gateway if successful_payment else None,
        "payment": _serialize_primary_order_payment(payments_list),
        "refunded_amount": str(effective_refunded),
        "refunds": [
            {
                "id": str(r.id),
                "amount": str(r.amount),
                "reason": r.reason,
                "status": r.status,
                "gateway_refund_id": r.gateway_refund_id,
                "created_at": r.created_at.isoformat(),
            }
            for r in refunds_list
        ],
        "items": _serialize_customer_order_items(list(order.items.all())),
    }, request=request)


@router.get("/orders/{order_id}/invoice", summary="Download / view official tax invoice & payment receipt")
def get_invoice_endpoint(request, order_id: str):
    user = get_auth_user(request)
    q = Order.objects.all() if user.is_staff else Order.objects.filter(user=user)
    order = None
    try:
        uuid.UUID(str(order_id))
        order = q.filter(id=order_id).prefetch_related('items__ebook', 'payments__receiving_account', 'payments__verified_by', 'user').first()
    except (ValueError, TypeError):
        pass
    if not order:
        order = q.filter(order_number=order_id).prefetch_related('items__ebook', 'payments__receiving_account', 'payments__verified_by', 'user').first()

    if not order:
        raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

    invoice = Invoice.objects.filter(order=order).select_related('payment', 'receiving_account').first()
    if not invoice:
        raise NotFoundException(details={"message": "এই অর্ডারের রিসিট/ইনভয়েস প্রস্তুত হয়নি।"})

    payment = invoice.payment or order.payments.filter(status__in=('SUCCESS', 'REFUNDED')).first() or order.payments.first()
    customer_user = order.user

    gw = invoice.gateway_snapshot or (payment.gateway if payment else "manual_admin")
    payment_method = invoice.payment_method_snapshot or (
        "BKASH" if "bkash" in gw else ("NAGAD" if "nagad" in gw else ("PROMO" if "promo" in gw else "ADMIN"))
    )
    account_type = invoice.account_type_snapshot or (
        "merchant" if gw in ("merchant_bkash", "merchant_nagad")
        else ("personal" if gw in ("manual_bkash", "manual_nagad") else ("gateway" if gw in ("bkash", "nagad") else "system"))
    )
    account_type_labels = {
        "personal": "Personal",
        "merchant": "Merchant",
        "agent": "Agent",
        "gateway": "Online Gateway",
        "system": "System",
    }
    account_type_label = account_type_labels.get(account_type, account_type.title())
    method_titles = {
        "BKASH": f"bKash ({account_type_label})",
        "NAGAD": f"Nagad ({account_type_label})",
        "PROMO": "Promo Free",
        "ADMIN": "Admin Grant",
    }
    gateway_label = method_titles.get(payment_method, gw.replace('_', ' ').upper())

    resp = (payment.raw_gateway_response if (payment and isinstance(payment.raw_gateway_response, dict)) else {})
    recv_number = invoice.receiving_account_number_snapshot or (payment.receiving_account_number if payment else "") or resp.get("receiving_account_number") or ""
    sender_phone = invoice.sender_phone_snapshot or (payment.sender_phone if payment else "") or resp.get("sender_phone") or None
    trx_id_val = invoice.transaction_id_snapshot or (payment.transaction_id if payment else None)
    ver_at = invoice.verified_at or (payment.verified_at if payment else None)
    ver_by_name = invoice.verified_by_name or ""
    if not ver_by_name and payment and payment.verified_by:
        ver_by_name = f"{payment.verified_by.first_name} {payment.verified_by.last_name or ''}".strip() or payment.verified_by.email or ""

    payment_dt = (
        ver_at
        or (payment.submitted_at if payment and payment.submitted_at else None)
        or (payment.created_at if payment else None)
        or invoice.created_at
    )
    rec_status = invoice.receipt_status or ("REFUNDED" if order.order_status == "REFUNDED" else "ISSUED")

    # If client requests HTML representation
    accept = request.headers.get("Accept", "")
    if "text/html" in accept and "application/json" not in accept:
        safe_inv_num   = html_escape(str(invoice.invoice_number))
        safe_ord_num   = html_escape(str(order.order_number))
        safe_pay_id    = html_escape(str(payment.payment_id) if payment else "N/A")
        safe_fname     = html_escape(str(customer_user.first_name or ""))
        safe_lname     = html_escape(str(customer_user.last_name or ""))
        safe_uid       = html_escape(str(customer_user.id))
        safe_contact   = html_escape(str(customer_user.email or customer_user.phone or ""))
        safe_trx_id    = html_escape(str(trx_id_val) if trx_id_val else "N/A")
        safe_gateway   = html_escape(gateway_label)
        safe_acc_type  = html_escape(account_type_label)
        safe_recv_num  = html_escape(recv_number or "-")
        safe_sender    = html_escape(sender_phone or "-")
        safe_status    = html_escape(rec_status)
        safe_combo     = html_escape(str(order.combo_title)) if order.combo_title else ""
        safe_inv_date  = html_escape(payment_dt.strftime('%Y-%m-%d %H:%M'))
        safe_subtotal  = html_escape(str(order.subtotal_amount))
        safe_discount  = html_escape(str(order.discount_amount))
        safe_total     = html_escape(str(order.payable_amount))
        safe_ref_amt   = html_escape(str(invoice.refunded_amount or Decimal("0.00")))
        safe_items_rows = "".join(
            f"<tr><td>{idx2+1}</td><td>{html_escape(str(item.ebook.title))}</td>"
            f"<td>৳{html_escape(str(item.unit_price))}</td>"
            f"<td>৳{html_escape(str(item.final_price))}</td></tr>"
            for idx2, item in enumerate(order.items.all())
        )
        combo_line = f"<br><strong>বান্ডেল / কম্বো:</strong> {safe_combo}" if safe_combo else ""
        refund_line = f"<br><strong style='color:#9333ea'>রিফান্ডকৃত:</strong> ৳{safe_ref_amt} ({html_escape(invoice.refund_reference)})" if Decimal(str(invoice.refunded_amount or "0.00")) > Decimal("0.00") else ""
        html_content = f"""<!DOCTYPE html>
<html lang="bn">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>রিসিট / ইনভয়েস - {safe_inv_num}</title>
    <style>
        body {{ font-family: sans-serif; margin: 32px; color: #1e293b; max-width: 820px; margin-inline: auto; }}
        .header {{ display: flex; justify-content: space-between; flex-wrap: wrap; gap: 16px; border-bottom: 2px solid #0b836c; padding-bottom: 16px; }}
        .badge {{ display: inline-block; padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: bold; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }}
        .table {{ width: 100%; border-collapse: collapse; margin-top: 24px; }}
        .table th, .table td {{ border: 1px solid #cbd5e1; padding: 10px; text-align: left; font-size: 14px; }}
        .table th {{ background-color: #f1f5f9; }}
        .total-box {{ margin-top: 20px; text-align: right; }}
        .print-btn {{ background: #0b836c; color: #fff; border: 0; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: bold; margin-bottom: 16px; }}
        @media print {{ .print-btn {{ display: none; }} body {{ margin: 0; }} }}
    </style>
</head>
<body>
    <button class="print-btn" onclick="window.print()">🖨️ প্রিন্ট / PDF সেভ করুন</button>
    <div class="header">
        <div>
            <h1 style="margin:0;color:#0b836c;">PORASUNA.COM</h1>
            <p style="margin:4px 0 0;">ডিজিটাল ই-বুক মার্কেটপ্লেস ও নিরাপদ রিডার</p>
        </div>
        <div>
            <h3 style="margin:0;">রিসিট / ইনভয়েস: {safe_inv_num}</h3>
            <p style="margin:4px 0;">তারিখ: {safe_inv_date}</p>
            <p style="margin:4px 0;">অর্ডার: {safe_ord_num} • পেমেন্ট ID: {safe_pay_id}</p>
            <span class="badge">{safe_status}</span>
        </div>
    </div>
    <div style="margin-top: 20px; line-height: 1.75;">
        <strong>শিক্ষার্থী:</strong> {safe_fname} {safe_lname} (ID: {safe_uid})<br>
        <strong>যোগাযোগ:</strong> {safe_contact}<br>
        <strong>পেমেন্ট মেথড:</strong> {safe_gateway} • <strong>ধরন:</strong> {safe_acc_type}<br>
        <strong>রিসিভিং নম্বর:</strong> {safe_recv_num} • <strong>প্রেরক:</strong> {safe_sender} • <strong>TrxID:</strong> {safe_trx_id}{combo_line}{refund_line}
    </div>
    <table class="table">
        <thead>
            <tr>
                <th>ক্রম</th>
                <th>বইয়ের নাম</th>
                <th>একক মূল্য</th>
                <th>ছাড়কৃত মূল্য</th>
            </tr>
        </thead>
        <tbody>
            {safe_items_rows}
        </tbody>
    </table>
    <div class="total-box">
        <p>সাবটোটাল: ৳{safe_subtotal}</p>
        <p>ডিসকাউন্ট: ৳{safe_discount}</p>
        <h2>সর্বমোট পরিশোধিত: ৳{safe_total}</h2>
    </div>
</body>
</html>"""
        return HttpResponse(html_content, content_type="text/html; charset=utf-8")

    return build_success_envelope({
        "invoice_number": invoice.invoice_number,
        "receipt_number": invoice.invoice_number,
        "receipt_status": rec_status,
        "order_number": order.order_number,
        "order_id": str(order.id),
        "order_status": order.order_status,
        "payment_id": payment.payment_id if payment else None,
        "payment_status": payment.status if payment else None,
        "payment_method": payment_method,
        "account_type": account_type,
        "account_type_label": account_type_label,
        "receiving_account_number": recv_number or None,
        "combo_title": order.combo_title,
        "customer": {
            "id": str(customer_user.id),
            "name": f"{customer_user.first_name} {customer_user.last_name or ''}".strip(),
            "email": customer_user.email,
            "phone": customer_user.phone
        },
        "created_at": invoice.created_at.isoformat(),
        "payment_date": payment_dt.isoformat() if payment_dt else invoice.created_at.isoformat(),
        "verified_at": ver_at.isoformat() if ver_at else None,
        "verified_by_name": ver_by_name or None,
        "refunded_amount": str(invoice.refunded_amount or Decimal("0.00")),
        "refunded_at": invoice.refunded_at.isoformat() if invoice.refunded_at else None,
        "refund_reference": invoice.refund_reference or None,
        "subtotal_amount": str(order.subtotal_amount),
        "discount_amount": str(order.discount_amount),
        "total_amount": str(invoice.total_amount),
        "currency": order.currency,
        "transaction_id": trx_id_val,
        "sender_phone": sender_phone,
        "payment_gateway": gateway_label,
        "gateway_key": gw,
        "items": [
            {
                "ebook_id": str(item.ebook.id),
                "title": item.ebook.title,
                "unit_price": str(item.unit_price),
                "final_price": str(item.final_price)
            }
            for item in order.items.all()
        ]
    }, request=request)


# -----------------------------------------------------------------------------
# 5. Admin Refund & Entitlement Revocation
# -----------------------------------------------------------------------------

@router.post("/admin/orders/{order_id}/refund", summary="Admin refund order and revoke library entitlements")
def admin_refund_endpoint(request, order_id: str, payload: RefundOrderInput):
    agent = check_capability(request, "finance.view_and_refund")

    res = OrderFulfillmentService.refund_order(
        order_id=order_id,
        reason=payload.reason,
        approved_by=agent,
        amount=payload.amount,
    )
    return build_success_envelope(res, request=request)


# -----------------------------------------------------------------------------
# 6. Admin Endpoints for Modified Dashboard (/dashboard/orders)
# -----------------------------------------------------------------------------

def _apply_date_filter(qs, date_filter: Optional[str], field: str = "created_at"):
    if not date_filter or date_filter == "ALL":
        return qs
    now = timezone.now()
    if date_filter == "today":
        return qs.filter(**{f"{field}__date": now.date()})
    if date_filter == "last_7_days":
        return qs.filter(**{f"{field}__gte": now - timedelta(days=7)})
    if date_filter == "this_month":
        return qs.filter(**{f"{field}__year": now.year, f"{field}__month": now.month})
    if date_filter == "this_year":
        return qs.filter(**{f"{field}__year": now.year})
    return qs


def _find_order(order_id_or_number: str):
    order = None
    try:
        order = Order.objects.filter(id=order_id_or_number).first()
    except Exception:
        pass
    if not order:
        order = Order.objects.filter(order_number=order_id_or_number).first()
    return order


def _find_payment(payment_id_or_pk: str):
    p = Payment.objects.filter(payment_id=payment_id_or_pk).first()
    if not p:
        try:
            p = Payment.objects.filter(id=payment_id_or_pk).first()
        except Exception:
            pass
    return p


@router.get("/admin/orders", summary="Admin list all orders with full filters, pagination and details")
def admin_list_orders_endpoint(
    request,
    search: Optional[str] = None,
    status: Optional[str] = None,
    gateway: Optional[str] = None,
    date_filter: Optional[str] = None,
    has_combo: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
):
    check_capability(request, "orders.view_order_details")
    qs = (
        Order.objects.select_related('user', 'combo')
        .prefetch_related('items__ebook', 'payments__receipt', 'invoices', 'refunds', 'entitlements')
        .all()
        .order_by('-created_at')
    )

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(order_number__icontains=search) |
            models.Q(user__email__icontains=search) |
            models.Q(user__phone__icontains=search) |
            models.Q(user__first_name__icontains=search) |
            models.Q(user__last_name__icontains=search) |
            models.Q(utm_source__icontains=search) |
            models.Q(utm_campaign__icontains=search) |
            models.Q(combo_title__icontains=search) |
            models.Q(payments__transaction_id__icontains=search) |
            models.Q(payments__payment_id__icontains=search)
        ).distinct()

    if status and status.upper() != "ALL":
        qs = qs.filter(order_status=status.upper())

    if gateway and gateway.lower() != "all":
        qs = qs.filter(payments__gateway__iexact=gateway.lower()).distinct()

    if has_combo == "yes":
        qs = qs.filter(models.Q(combo__isnull=False) | models.Q(combo_title__isnull=False)).exclude(combo_title="")
    elif has_combo == "no":
        qs = qs.filter(combo__isnull=True).filter(models.Q(combo_title__isnull=True) | models.Q(combo_title=""))

    qs = _apply_date_filter(qs, date_filter, "created_at")

    from django.db.models import Sum
    now = timezone.now()
    all_orders_cnt = Order.objects.count()
    completed_orders = Order.objects.filter(order_status="COMPLETED").count()
    pending_orders = Order.objects.filter(order_status="PENDING").count()
    processing_orders = Order.objects.filter(order_status="PROCESSING").count()
    refunded_orders = Order.objects.filter(order_status="REFUNDED").count()
    cancelled_orders = Order.objects.filter(order_status="CANCELLED").count()
    failed_orders = Order.objects.filter(order_status="FAILED").count()
    rev_sum = Order.objects.filter(order_status="COMPLETED").aggregate(tot=Sum("payable_amount"))["tot"] or Decimal("0.00")
    pending_amt = Order.objects.filter(order_status="PENDING").aggregate(tot=Sum("payable_amount"))["tot"] or Decimal("0.00")
    active_coupons = Coupon.objects.filter(is_active=True, valid_from__lte=now, valid_until__gte=now).count()
    payments_pending_count = Payment.objects.filter(status="PENDING").count()
    invoices_count = Invoice.objects.count()
    refunds_count = Refund.objects.count()
    reservations_active_count = CouponReservation.objects.filter(reserved_until__gt=now).count()
    order_items_count = OrderItem.objects.count()
    coupon_usages_count = CouponUsage.objects.count()

    page = max(1, page)
    page_size = min(max(1, page_size), 200)
    filtered_total = qs.count()
    total_pages = max(1, (filtered_total + page_size - 1) // page_size)
    start = (page - 1) * page_size
    orders_slice = qs[start : start + page_size]

    data = []
    for o in orders_slice:
        all_payments = list(o.payments.all())
        first_p = next((p for p in all_payments if p.status == "SUCCESS"), all_payments[0] if all_payments else None)
        gw_display = "N/A"
        trx_id = None
        sender_phone = None
        p_status = "PENDING"
        if first_p:
            gw_display = first_p.gateway.replace('_', ' ').upper()
            trx_id = first_p.transaction_id
            p_status = first_p.status
            if isinstance(first_p.raw_gateway_response, dict):
                sender_phone = first_p.raw_gateway_response.get("sender_phone")

        inv = o.invoices.first()
        try:
            cu = o.coupon_usage
            coupon_usage_data = {
                "coupon_code": cu.coupon.code,
                "discount_applied": float(cu.discount_applied_amount),
            }
        except Exception:
            coupon_usage_data = None

        active_entitlements = sum(1 for e in o.entitlements.all() if e.status == "ACTIVE")

        data.append({
            "id": str(o.id),
            "order_number": o.order_number,
            "user_id": str(o.user.id) if o.user else None,
            "user_email": o.user.email if o.user else None,
            "customer_name": f"{o.user.first_name} {o.user.last_name or ''}".strip() if o.user else "Customer",
            "customer_phone": o.user.phone if o.user else None,
            "order_status": o.order_status,
            "subtotal_amount": float(o.subtotal_amount),
            "discount_amount": float(o.discount_amount),
            "payable_amount": float(o.payable_amount),
            "currency": o.currency,
            "combo_id": str(o.combo_id) if o.combo_id else None,
            "combo_title": o.combo_title,
            "utm_source": o.utm_source,
            "utm_campaign": o.utm_campaign,
            "gateway": gw_display,
            "gateway_key": first_p.gateway if first_p else None,
            "payment_status": p_status,
            "transaction_id": trx_id,
            "sender_phone": sender_phone,
            "invoice_number": inv.invoice_number if inv else None,
            "invoice_id": str(inv.id) if inv else None,
            "entitlements_count": active_entitlements,
            "coupon_usage": coupon_usage_data,
            "items_count": o.items.count(),
            "items": [
                {
                    "id": str(it.id),
                    "ebook_id": str(it.ebook.id),
                    "title": it.ebook.title,
                    "unit_price": float(it.unit_price),
                    "final_price": float(it.final_price),
                    "cover_image_url": resolve_media_url(it.ebook.cover_image_url)
                }
                for it in o.items.all()
            ],
            "payments": [
                {
                    "id": str(p.id),
                    "payment_id": p.payment_id,
                    "gateway": p.gateway,
                    "account_type": (
                        "merchant"
                        if (p.gateway or "") in ("merchant_bkash", "merchant_nagad")
                        else ("personal" if (p.gateway or "") in ("manual_bkash", "manual_nagad") else ("gateway" if (p.gateway or "") in ("bkash", "nagad") else "system"))
                    ),
                    "receiving_account_number": p.receiving_account_number or (
                        p.raw_gateway_response.get("receiving_account_number")
                        if isinstance(p.raw_gateway_response, dict)
                        else None
                    ),
                    "receipt_number": (
                        p.receipt.invoice_number
                        if getattr(p, "receipt", None)
                        else (inv.invoice_number if inv else None)
                    ),
                    "transaction_id": p.transaction_id,
                    "sender_phone": p.sender_phone or (p.raw_gateway_response.get("sender_phone") if isinstance(p.raw_gateway_response, dict) else None),
                    "amount": float(p.amount),
                    "status": p.status,
                    "verified_at": p.verified_at.strftime("%b %d, %Y %I:%M %p") if p.verified_at else None,
                    "created_at": p.created_at.strftime("%b %d, %Y %I:%M %p"),
                    "raw_gateway_response": p.raw_gateway_response,
                }
                for p in all_payments
            ],
            "refunds": [
                {
                    "id": str(r.id),
                    "gateway_refund_id": r.gateway_refund_id,
                    "amount": float(r.amount),
                    "reason": r.reason,
                    "status": r.status,
                    "created_at": r.created_at.strftime("%b %d, %Y %I:%M %p"),
                }
                for r in o.refunds.all()
            ],
            "completed_at": o.completed_at.strftime("%b %d, %Y %I:%M %p") if o.completed_at else None,
            "created_at": o.created_at.strftime("%b %d, %Y %I:%M %p"),
            "created_at_iso": o.created_at.isoformat(),
        })

    return build_success_envelope({
        "orders": data,
        "pagination": {
            "page": page,
            "page_size": page_size,
            "total": filtered_total,
            "total_pages": total_pages,
        },
        "counts": {
            "total_orders": all_orders_cnt,
            "filtered_orders": filtered_total,
            "completed_orders": completed_orders,
            "pending_orders": pending_orders,
            "processing_orders": processing_orders,
            "refunded_orders": refunded_orders,
            "cancelled_orders": cancelled_orders,
            "failed_orders": failed_orders,
            "total_revenue": float(rev_sum),
            "pending_amount": float(pending_amt),
            "active_coupons_count": active_coupons,
            "payments_pending_count": payments_pending_count,
            "invoices_count": invoices_count,
            "refunds_count": refunds_count,
            "reservations_active_count": reservations_active_count,
            "order_items_count": order_items_count,
            "coupon_usages_count": coupon_usages_count,
        }
    }, request=request)


@router.get("/admin/orders/options", summary="Admin get users, ebooks, combos, coupons for manual order creation")
def admin_orders_options_endpoint(request, user_search: Optional[str] = None):
    check_capability(request, "orders.view_order_details")
    from apps.ebooks.models import EBookCombo
    users_qs = User.objects.filter(is_active=True).order_by('-created_at')
    if user_search and user_search.strip():
        q = user_search.strip()
        users_qs = users_qs.filter(
            models.Q(email__icontains=q) |
            models.Q(phone__icontains=q) |
            models.Q(first_name__icontains=q) |
            models.Q(last_name__icontains=q)
        )
    users = [
        {
            "id": str(u.id),
            "name": f"{u.first_name} {u.last_name or ''}".strip() or u.email or u.phone or "User",
            "email": u.email,
            "phone": u.phone,
        }
        for u in users_qs[:80]
    ]
    ebooks = [
        {
            "id": str(e.id),
            "title": e.title,
            "price": float(e.price),
            "regular_price": float(e.regular_price),
            "status": e.status,
        }
        for e in EBook.objects.order_by('title')
    ]
    combos = [
        {
            "id": str(c.id),
            "title": c.title,
            "combo_price": float(c.combo_price),
            "regular_price": float(c.regular_price),
            "books_count": c.ebooks.count(),
        }
        for c in EBookCombo.objects.filter(is_active=True).order_by('display_order', '-created_at')
    ]
    now = timezone.now()
    coupons = [
        {
            "id": str(c.id),
            "code": c.code,
            "discount_type": c.discount_type,
            "discount_value": float(c.discount_value),
        }
        for c in Coupon.objects.filter(is_active=True, valid_until__gte=now).order_by('code')
    ]
    return build_success_envelope({"users": users, "ebooks": ebooks, "combos": combos, "coupons": coupons}, request=request)


@router.post("/admin/orders", summary="Admin create a manual/direct customer order")
def admin_create_order_endpoint(request, payload: AdminCreateOrderInput):
    admin = check_capability(request, "orders.manage_all")
    from django.db import transaction as db_transaction
    from apps.ebooks.models import EBookCombo

    user = None
    if payload.user_id:
        user = User.objects.filter(id=payload.user_id).first()
    if not user and payload.user_identifier:
        ident = payload.user_identifier.strip()
        user = User.objects.filter(models.Q(email__iexact=ident) | models.Q(phone__iexact=ident)).first()
    if not user:
        raise NotFoundException(details={"message": "গ্রাহক/ইউজার খুঁজে পাওয়া যায়নি।"})

    trx_clean = (payload.transaction_id or "").strip() or None
    gw = (payload.gateway or "manual_admin").strip().lower()
    if gw in ("manual_bkash", "merchant_bkash", "manual_nagad", "merchant_nagad") and trx_clean:
        trx_clean = validate_trx_id(trx_clean)
    if trx_clean and Payment.objects.filter(transaction_id__iexact=trx_clean).exists():
        raise PorasunaException(code="DUPLICATE_TRANSACTION_ID", message="এই TrxID ইতিমধ্যে অন্য অর্ডারে ব্যবহৃত হয়েছে।", status=400)

    sender_val = (payload.sender_phone or "").strip() or None
    if gw in ("manual_bkash", "merchant_bkash", "manual_nagad", "merchant_nagad") and sender_val:
        sender_val = normalize_bd_mobile(sender_val, field_label="প্রেরক মোবাইল নম্বর")

    combo = None
    ebooks = []
    if payload.combo_id:
        combo = EBookCombo.objects.prefetch_related('ebooks').filter(id=payload.combo_id).first()
        if not combo:
            raise NotFoundException(details={"message": "নির্বাচিত কম্বো পাওয়া যায়নি।"})
        ebooks = list(combo.ebooks.all())
        if not ebooks:
            raise PorasunaException(code="EMPTY_COMBO", message="এই কম্বোতে কোনো বই যুক্ত নেই।", status=400)
        sum_book_prices = sum((e.price for e in ebooks), Decimal("0.00"))
        subtotal = combo.regular_price if combo.regular_price and combo.regular_price > Decimal("0.00") else sum_book_prices
        combo_discount = max(Decimal("0.00"), subtotal - combo.combo_price)
    else:
        if not payload.ebook_ids:
            raise PorasunaException(code="EMPTY_ITEMS", message="অন্তত একটি ই-বুক বা কম্বো নির্বাচন করুন।", status=400)
        unique_ids = list(dict.fromkeys(str(eid) for eid in payload.ebook_ids if str(eid).strip()))
        ebooks = list(EBook.objects.filter(id__in=unique_ids))
        if not ebooks or len(ebooks) != len(unique_ids):
            raise NotFoundException(details={"message": "নির্বাচিত এক বা একাধিক ই-বুক পাওয়া যায়নি।"})
        subtotal = sum((e.price for e in ebooks), Decimal("0.00"))
        combo_discount = Decimal("0.00")

    extra_discount = payload.custom_discount_amount if payload.custom_discount_amount is not None else Decimal("0.00")
    if extra_discount < Decimal("0.00"):
        raise PorasunaException(code="INVALID_DISCOUNT", message="ডিসকাউন্ট ঋণাত্মক হতে পারবে না।", status=400)

    date_str = timezone.now().strftime('%Y%m%d')
    order_number = f"ORD-{date_str}-{uuid.uuid4().hex[:6].upper()}"
    from apps.commerce.currency import BASE_CURRENCY, convert_to_base_bdt, resolve_fx_snapshot

    fulfillment = None
    with db_transaction.atomic():
        coupon = None
        if payload.coupon_code and extra_discount == Decimal("0.00"):
            now_cp = timezone.now()
            coupon = (
                Coupon.objects.select_for_update()
                .filter(code__iexact=payload.coupon_code.strip(), is_active=True, valid_from__lte=now_cp, valid_until__gte=now_cp)
                .first()
            )
            if not coupon:
                raise PorasunaException(code="INVALID_COUPON", message="প্রদত্ত কুপন কোডটি সঠিক বা সক্রিয় নয়।", status=400)
            if coupon.usage_limit_total:
                total_used_or_pending = (
                    CouponUsage.objects.filter(coupon=coupon).count()
                    + Order.objects.filter(coupon=coupon, order_status__in=('PENDING', 'PROCESSING')).count()
                )
                if total_used_or_pending >= coupon.usage_limit_total:
                    raise PorasunaException(
                        code="COUPON_USAGE_LIMIT_EXCEEDED",
                        message="এই কুপনের সার্বিক ব্যবহারের সীমা পূর্ণ হয়ে গেছে।",
                        status=400,
                    )
            base_amt = subtotal - combo_discount
            if coupon.discount_type == 'PERCENTAGE':
                raw_d = (base_amt * coupon.discount_value) / Decimal("100.00")
                if coupon.max_discount_cap and raw_d > coupon.max_discount_cap:
                    raw_d = coupon.max_discount_cap
            else:
                raw_d = coupon.discount_value
            extra_discount = min(raw_d, base_amt).quantize(Decimal("0.01"))

        total_discount = min(subtotal, (combo_discount + extra_discount)).quantize(Decimal("0.01"))
        payable = max(Decimal("0.00"), subtotal - total_discount).quantize(Decimal("0.01"))
        fx_rate = resolve_fx_snapshot(BASE_CURRENCY)

        order = Order.objects.create(
            order_number=order_number,
            user=user,
            order_status='PENDING',
            subtotal_amount=subtotal,
            discount_amount=total_discount,
            payable_amount=payable,
            currency=BASE_CURRENCY,
            base_currency=BASE_CURRENCY,
            fx_rate_snapshot=fx_rate,
            base_payable_amount=convert_to_base_bdt(payable, BASE_CURRENCY, fx_rate),
            utm_source=payload.utm_source or 'admin_manual',
            utm_campaign=payload.utm_campaign,
            combo=combo,
            combo_title=combo.title if combo else None,
            coupon=coupon,
        )

        sum_e = sum((e.price for e in ebooks), Decimal("0.00"))
        running_sum = Decimal("0.00")
        last_idx = len(ebooks) - 1
        for idx, ebook in enumerate(ebooks):
            if idx == last_idx:
                item_final = max(Decimal("0.00"), payable - running_sum).quantize(Decimal("0.01"))
            else:
                proportion = (ebook.price / sum_e) if sum_e > Decimal("0.00") else (Decimal("1.00") / len(ebooks))
                item_final = (payable * proportion).quantize(Decimal("0.01"))
                running_sum += item_final
            OrderItem.objects.create(
                order=order,
                ebook=ebook,
                unit_price=ebook.price,
                final_price=item_final,
            )

        if coupon and extra_discount > Decimal("0.00") and not payload.auto_approve:
            CouponUsage.objects.create(
                coupon=coupon,
                user=user,
                order=order,
                discount_applied_amount=extra_discount,
            )

        active_acc = None
        active_per = None
        if gw in ("manual_bkash", "merchant_bkash", "manual_nagad", "merchant_nagad"):
            slot_m, slot_t, _, _ = resolve_gateway_slot(gw)
            active_acc, active_per = ManualPaymentAccountService.get_active_account_and_period(slot_m, account_type=slot_t)

        now_ts = timezone.now()
        payment = Payment.objects.create(
            order=order,
            gateway=gw,
            transaction_id=trx_clean,
            payment_id=f"ADM_{uuid.uuid4().hex[:10].upper()}",
            amount=payable,
            currency=BASE_CURRENCY,
            settlement_currency=BASE_CURRENCY,
            fx_rate_snapshot=fx_rate,
            status='PENDING',
            receiving_account=active_acc,
            receiving_account_period=active_per,
            receiving_account_number=active_acc.account_number if active_acc else None,
            sender_phone=sender_val,
            submitted_at=now_ts,
            raw_gateway_response={
                "created_by_admin": getattr(admin, 'email', 'admin'),
                "sender_phone": sender_val,
                "receiving_account_number": active_acc.account_number if active_acc else None,
                "receiving_account_id": str(active_acc.id) if active_acc else None,
                "mode": "admin_manual_order",
            },
        )
        if not payload.auto_approve:
            OrderFulfillmentService.create_or_update_receipt_for_payment(
                order,
                payment,
                receipt_status="PENDING_VERIFICATION",
            )
        else:
            final_trx = trx_clean or f"ORD_{order.order_number}"
            fulfillment = OrderFulfillmentService.fulfill_order(
                payment,
                final_trx,
                {
                    "approved_by": getattr(admin, 'email', 'admin'),
                    "sender_phone": sender_val,
                    "admin_action": "manual_order_create_and_approve",
                },
                verified_by=admin,
            )

    return build_success_envelope({
        "message": f"অর্ডার {order.order_number} সফলভাবে তৈরি হয়েছে" + (" এবং বই সক্রিয় করা হয়েছে।" if payload.auto_approve else " (পেন্ডিং)।"),
        "id": str(order.id),
        "order_number": order.order_number,
        "fulfillment": fulfillment,
    }, request=request)


@router.post("/admin/orders/bulk-action", summary="Admin bulk approve, cancel, or refund orders")
def admin_bulk_orders_endpoint(request, payload: BulkOrderActionInput):
    action = (payload.action or "").lower()
    if action not in ("approve", "cancel", "refund"):
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন।", status=400)
    admin = check_capability(request, "finance.view_and_refund" if action == "refund" else "orders.manage_all")

    orders = Order.objects.filter(id__in=payload.order_ids).prefetch_related('payments')
    processed = 0
    skipped = 0
    errors = []

    for order in orders:
        try:
            if action == "approve":
                if order.order_status == 'COMPLETED':
                    skipped += 1
                    continue
                payment = (
                    order.payments.filter(status__in=('PENDING', 'SUBMITTED', 'PROCESSING', 'INITIATED'))
                    .order_by('-created_at')
                    .first()
                    or order.payments.order_by('-created_at').first()
                )
                if not payment:
                    payment = Payment.objects.create(
                        order=order,
                        gateway='manual_admin',
                        payment_id=f"ADMIN_{uuid.uuid4().hex[:10].upper()}",
                        amount=order.payable_amount,
                        currency=order.currency,
                        status='PENDING'
                    )
                elif payment.status in ('FAILED', 'REJECTED', 'CANCELLED', 'REFUNDED'):
                    skipped += 1
                    continue
                trx = payment.transaction_id or f"ORD_{order.order_number}"
                OrderFulfillmentService.fulfill_order(
                    payment,
                    trx,
                    {"approved_by": getattr(admin, 'email', 'admin'), "admin_action": "bulk_order_approve"},
                    verified_by=admin,
                )
                AuditLog.objects.create(
                    actor_user=admin,
                    action="ORDER_APPROVED",
                    resource_type="Order",
                    resource_id=str(order.id),
                    ip_address=_normalize_ip_address(get_client_ip(request)),
                    user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
                    payload={"order_number": order.order_number, "payment_id": payment.payment_id, "mode": "bulk"},
                )
                processed += 1
            elif action == "cancel":
                if order.order_status != 'PENDING':
                    skipped += 1
                    continue
                res_cancel = OrderFulfillmentService.cancel_order(
                    order,
                    admin,
                    payload.reason or "অ্যাডমিন বাল্ক বাতিল।",
                    ip_address=_normalize_ip_address(get_client_ip(request)),
                    user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
                    mode="bulk",
                )
                if res_cancel.get("already_cancelled"):
                    skipped += 1
                else:
                    processed += 1
            elif action == "refund":
                if order.order_status != 'COMPLETED':
                    skipped += 1
                    continue
                OrderFulfillmentService.refund_order(
                    order_id=str(order.id),
                    reason=payload.reason or "অ্যাডমিন বাল্ক রিফান্ড।",
                    approved_by=admin
                )
                processed += 1
        except Exception as e:
            errors.append(f"{order.order_number}: {str(e)}")

    return build_success_envelope({
        "message": f"{processed}টি অর্ডারে '{action}' অ্যাকশন সম্পন্ন হয়েছে (স্কিপ: {skipped})।",
        "processed_count": processed,
        "skipped_count": skipped,
        "errors": errors,
    }, request=request)


@router.patch("/admin/orders/{order_id}", summary="Admin update order metadata or status")
def admin_update_order_endpoint(request, order_id: str, payload: AdminUpdateOrderInput):
    check_capability(request, "orders.manage_all")
    order = _find_order(order_id)
    if not order:
        raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

    update_fields = []
    if payload.order_status is not None and payload.order_status.upper() != order.order_status:
        raise PorasunaException(
            code="DIRECT_STATUS_OVERRIDE_DISABLED",
            message="অর্ডারের স্ট্যাটাস সরাসরি পরিবর্তন করা যাবে না। অনুমোদন, বাতিল বা রিফান্ড বাটন ব্যবহার করুন।",
            status=400,
        )
    if payload.utm_source is not None:
        order.utm_source = payload.utm_source.strip() or None
        update_fields.append("utm_source")
    if payload.utm_campaign is not None:
        order.utm_campaign = payload.utm_campaign.strip() or None
        update_fields.append("utm_campaign")

    if update_fields:
        order.save(update_fields=update_fields)

    return build_success_envelope({
        "message": f"অর্ডার {order.order_number} আপডেট করা হয়েছে।",
        "order_status": order.order_status,
    }, request=request)


@router.post("/admin/orders/{order_id}/approve", summary="Admin approve order and unlock books")
def admin_approve_order_endpoint(request, order_id: str):
    admin = check_capability(request, "orders.manage_all")
    order = _find_order(order_id)
    if not order:
        raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

    if order.order_status == 'COMPLETED':
        return build_success_envelope({"message": "এই অর্ডারটি ইতোমধ্যে সম্পন্ন হয়েছে।", "order_status": "COMPLETED"}, request=request)

    payment = order.payments.filter(status__in=('PENDING', 'SUBMITTED', 'PROCESSING', 'INITIATED')).order_by('-created_at').first() or order.payments.order_by('-created_at').first()
    if not payment:
        payment = Payment.objects.create(
            order=order,
            gateway='manual_admin',
            payment_id=f"ADMIN_{uuid.uuid4().hex[:10].upper()}",
            amount=order.payable_amount,
            currency=order.currency,
            status='PENDING'
        )
    elif payment.status in ('FAILED', 'REJECTED', 'CANCELLED', 'REFUNDED'):
        raise PorasunaException(
            code="PAYMENT_NOT_APPROVABLE",
            message=f"সর্বশেষ পেমেন্ট '{payment.status}' অবস্থায় আছে। রিকভারি ব্যবহার করুন।",
            status=400,
        )
    trx = payment.transaction_id or f"ORD_{order.order_number}"
    res = OrderFulfillmentService.fulfill_order(
        payment,
        trx,
        {"approved_by": getattr(admin, 'email', 'admin'), "admin_action": "dashboard_order_approve"},
        verified_by=admin,
    )
    AuditLog.objects.create(
        actor_user=admin,
        action="ORDER_APPROVED",
        resource_type="Order",
        resource_id=str(order.id),
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
        payload={"order_number": order.order_number, "payment_id": payment.payment_id, "amount": str(order.payable_amount)},
    )
    return build_success_envelope({
        "message": "অর্ডার সফলভাবে অনুমোদিত হয়েছে এবং বই শিক্ষার্থীর অ্যাকাউন্টে সক্রিয় হয়েছে।",
        "fulfillment": res
    }, request=request)


@router.post("/admin/orders/{order_id}/cancel", summary="Admin cancel pending order")
def admin_cancel_order_endpoint(request, order_id: str, payload: Optional[RejectPaymentInput] = None):
    admin = check_capability(request, "orders.manage_all")
    order = _find_order(order_id)
    if not order:
        raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

    if payload is not None and payload.reason is not None and not payload.reason.strip():
        raise PorasunaException(code="REASON_REQUIRED", message="বাতিলের কারণ উল্লেখ করা আবশ্যক।", status=400)
    reason_text = (payload.reason.strip() if payload and payload.reason else "অ্যাডমিন কর্তৃক বাতিলকৃত।")

    OrderFulfillmentService.cancel_order(
        order,
        admin,
        reason_text,
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
        mode="single",
    )
    return build_success_envelope({"message": "অর্ডারটি সফলভাবে বাতিল করা হয়েছে।", "order_status": "CANCELLED"}, request=request)


@router.get("/admin/manual-payments/accounts", summary="Admin list manual payment receiving accounts and historical usage periods")
def admin_list_manual_receiving_accounts_endpoint(request):
    check_capability(request, "orders.view_order_details")
    data = ManualPaymentAccountService.list_accounts_with_history()
    return build_success_envelope(data, request=request)


@router.post("/admin/manual-payments/accounts", summary="Admin add or switch active Personal bKash / Personal Nagad receiving number")
def admin_save_manual_receiving_account_endpoint(request, payload: ManualReceivingAccountCreateInput):
    admin = check_capability(request, "settings.system_configuration")
    acc = ManualPaymentAccountService.activate_or_create_account(
        method=payload.method,
        account_number=payload.account_number,
        admin_user=admin,
        account_type=payload.account_type or "personal",
        label=payload.label or "",
        notes=payload.notes or "",
        reason=payload.reason or "",
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
    )
    return build_success_envelope(
        {
            "account": ManualPaymentAccountService.serialize_account(acc, include_periods=True),
            "message": f"{acc.method} রিসিভিং নম্বর সফলভাবে {acc.account_number}-এ সক্রিয় করা হয়েছে।",
        },
        request=request,
    )


@router.post("/admin/manual-payments/accounts/{account_id}/activate", summary="Admin reactivate a historical receiving account number")
def admin_reactivate_manual_receiving_account_endpoint(
    request,
    account_id: str,
    payload: Optional[ManualReceivingAccountReactivateInput] = None,
):
    admin = check_capability(request, "settings.system_configuration")
    acc = ManualPaymentAccountService.reactivate_account(
        account_id,
        admin_user=admin,
        reason=(payload.reason if payload and payload.reason else ""),
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
    )
    return build_success_envelope(
        {
            "account": ManualPaymentAccountService.serialize_account(acc, include_periods=True),
            "message": f"পূর্ববর্তী {acc.method} নম্বর {acc.account_number} পুনরায় সক্রিয় করা হয়েছে।",
        },
        request=request,
    )


@router.patch("/admin/manual-payments/settings", summary="Admin toggle Personal & Merchant manual payment availability")
def admin_toggle_manual_payment_settings_endpoint(request, payload: ManualPaymentToggleInput):
    admin = check_capability(request, "settings.system_configuration")
    updated = ManualPaymentAccountService.toggle_manual_settings(
        admin_user=admin,
        manual_enabled=payload.manual_enabled,
        manual_bkash_enabled=payload.manual_bkash_enabled,
        merchant_bkash_enabled=payload.merchant_bkash_enabled,
        manual_nagad_enabled=payload.manual_nagad_enabled,
        merchant_nagad_enabled=payload.merchant_nagad_enabled,
        nagad_enabled=payload.nagad_enabled,
        bkash_enabled=payload.bkash_enabled,
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
    )
    return build_success_envelope(
        {
            "settings": updated,
            "message": "ম্যানুয়াল পেমেন্ট সেটিংস সফলভাবে আপডেট করা হয়েছে।",
        },
        request=request,
    )


@router.get("/public/payment-qr/{qr_id}", summary="Serve active and enabled payment QR code poster image publicly")
def public_serve_payment_qr_endpoint(request, qr_id: str):
    from apps.commerce.qr_service import PaymentQrService

    qr, raw = PaymentQrService.get_public_qr_bytes(qr_id)
    resp = HttpResponse(raw, content_type=qr.mime_type or "image/png")
    resp["Cache-Control"] = "public, max-age=300"
    resp["X-Content-Type-Options"] = "nosniff"
    resp["Content-Disposition"] = f'inline; filename="{qr.gateway_key}_qr"'
    return resp


@router.get("/admin/manual-payments/qr", summary="Admin list active and historical payment QR posters per method")
def admin_list_payment_qr_codes_endpoint(request, gateway: Optional[str] = None):
    check_capability(request, "orders.view_order_details")
    from apps.commerce.qr_service import PaymentQrService

    return build_success_envelope(
        PaymentQrService.list_qr_management_data(gateway_key=gateway),
        request=request,
    )


@router.post("/admin/manual-payments/qr", summary="Admin upload or replace QR code poster for Personal/Merchant bKash/Nagad")
def admin_upload_payment_qr_code_endpoint(
    request,
    payment_method: str = Form(...),
    file: UploadedFile = File(...),
    title: Optional[str] = Form(""),
    is_enabled: bool = Form(True),
):
    from apps.commerce.qr_service import MAX_QR_UPLOAD_BYTES, PaymentQrService

    admin = check_capability(request, "settings.system_configuration")
    if getattr(file, "size", None) and file.size > MAX_QR_UPLOAD_BYTES:
        raise PorasunaException(
            code="QR_IMAGE_TOO_LARGE",
            message="QR কোড ছবির আকার সর্বোচ্চ ৫ মেগাবাইট (5 MB) হতে পারবে।",
            status=400,
        )
    raw_bytes = file.read(MAX_QR_UPLOAD_BYTES + 1)
    if len(raw_bytes) > MAX_QR_UPLOAD_BYTES:
        raise PorasunaException(
            code="QR_IMAGE_TOO_LARGE",
            message="QR কোড ছবির আকার সর্বোচ্চ ৫ মেগাবাইট (5 MB) হতে পারবে।",
            status=400,
        )
    qr = PaymentQrService.upload_or_replace_qr(
        raw_bytes=raw_bytes,
        orig_filename=file.name or "qr.png",
        payment_method=payment_method,
        admin_user=admin,
        title=title or "",
        is_enabled=bool(is_enabled),
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
    )
    label = ManualPaymentAccountService._method_display_label(qr.method, qr.account_type)
    return build_success_envelope(
        {
            "qr": PaymentQrService.serialize_qr(qr),
            "message": f"{label} QR কোড পোস্টার সফলভাবে আপলোড হয়েছে।",
        },
        request=request,
    )


@router.patch("/admin/manual-payments/qr/{qr_id}", summary="Admin enable/disable or rename an uploaded payment QR poster")
def admin_update_payment_qr_code_endpoint(request, qr_id: str, payload: PaymentQRUpdateInput):
    from apps.commerce.qr_service import PaymentQrService

    admin = check_capability(request, "settings.system_configuration")
    qr = PaymentQrService.update_qr(
        qr_id,
        is_enabled=payload.is_enabled,
        title=payload.title,
        admin_user=admin,
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
    )
    return build_success_envelope(
        {
            "qr": PaymentQrService.serialize_qr(qr),
            "message": "QR কোড সেটিংস সফলভাবে আপডেট করা হয়েছে।",
        },
        request=request,
    )


@router.delete("/admin/manual-payments/qr/{qr_id}", summary="Admin delete or deactivate an uploaded payment QR poster")
def admin_delete_payment_qr_code_endpoint(request, qr_id: str):
    from apps.commerce.qr_service import PaymentQrService

    admin = check_capability(request, "settings.system_configuration")
    res = PaymentQrService.delete_qr(
        qr_id,
        admin_user=admin,
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
    )
    return build_success_envelope(
        {
            **res,
            "message": "QR কোড পোস্টার সফলভাবে সরানো হয়েছে।",
        },
        request=request,
    )


@router.get("/admin/manual-payments/qr/{qr_id}/image", summary="Admin preview active, disabled or historical QR poster image")
def admin_preview_payment_qr_image_endpoint(request, qr_id: str):
    from apps.commerce.qr_service import PaymentQrService

    check_capability(request, "orders.view_order_details")
    qr, raw = PaymentQrService.get_admin_qr_bytes(qr_id)
    resp = HttpResponse(raw, content_type=qr.mime_type or "image/png")
    resp["Cache-Control"] = "private, no-store"
    resp["X-Content-Type-Options"] = "nosniff"
    return resp


@router.get("/admin/payments", summary="Admin list payment transactions")
def admin_list_payments_endpoint(
    request,
    search: Optional[str] = None,
    status: Optional[str] = None,
    gateway: Optional[str] = None,
    account_type: Optional[str] = None,
    date_filter: Optional[str] = None,
    receiving_number: Optional[str] = None,
    receiving_account_id: Optional[str] = None,
):
    from django.core.exceptions import ObjectDoesNotExist

    check_capability(request, "orders.view_order_details")
    qs = (
        Payment.objects.select_related(
            'order__user',
            'receiving_account',
            'verified_by',
            'rejected_by',
            'receipt',
        )
        .all()
        .order_by('-created_at')
    )

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(payment_id__icontains=search) |
            models.Q(transaction_id__icontains=search) |
            models.Q(sender_phone__icontains=search) |
            models.Q(receiving_account_number__icontains=search) |
            models.Q(order__order_number__icontains=search) |
            models.Q(receipt__invoice_number__icontains=search) |
            models.Q(order__user__email__icontains=search) |
            models.Q(order__user__phone__icontains=search) |
            models.Q(order__user__first_name__icontains=search) |
            models.Q(order__user__last_name__icontains=search)
        )

    if status and status.upper() != "ALL":
        qs = qs.filter(status=status.upper())

    if gateway and gateway.lower() != "all":
        qs = qs.filter(gateway__iexact=gateway.lower())

    if account_type and account_type.lower() != "all":
        at = account_type.lower()
        if at == "merchant":
            qs = qs.filter(
                models.Q(gateway__in=["merchant_bkash", "merchant_nagad"])
                | models.Q(receiving_account__account_type="merchant")
            )
        elif at == "personal":
            qs = qs.filter(
                models.Q(gateway__in=["manual_bkash", "manual_nagad"])
                & (models.Q(receiving_account__isnull=True) | models.Q(receiving_account__account_type="personal"))
            )
        elif at == "gateway":
            qs = qs.filter(gateway__in=["bkash", "nagad"])

    if receiving_number and receiving_number.strip():
        qs = qs.filter(receiving_account_number=receiving_number.strip())

    if receiving_account_id and receiving_account_id.strip():
        try:
            qs = qs.filter(receiving_account_id=uuid.UUID(receiving_account_id.strip()))
        except ValueError:
            pass

    qs = _apply_date_filter(qs, date_filter, "created_at")

    data = []
    for p in qs:
        resp = p.raw_gateway_response if isinstance(p.raw_gateway_response, dict) else {}
        sender_phone = p.sender_phone or resp.get("sender_phone")
        recv_number = p.receiving_account_number or resp.get("receiving_account_number")
        gw = p.gateway or ""
        p_method = "BKASH" if "bkash" in gw else ("NAGAD" if "nagad" in gw else ("PROMO" if "promo" in gw else "ADMIN"))
        acc_type = (
            "merchant"
            if gw in ("merchant_bkash", "merchant_nagad")
            else (
                p.receiving_account.account_type
                if p.receiving_account_id and gw in ("manual_bkash", "manual_nagad")
                else ("personal" if gw in ("manual_bkash", "manual_nagad") else ("gateway" if gw in ("bkash", "nagad") else "system"))
            )
        )
        try:
            rec = p.receipt
        except ObjectDoesNotExist:
            rec = None
        ver_name = (
            f"{p.verified_by.first_name} {p.verified_by.last_name or ''}".strip() or p.verified_by.email
            if p.verified_by
            else None
        )
        rej_name = (
            f"{p.rejected_by.first_name} {p.rejected_by.last_name or ''}".strip() or p.rejected_by.email
            if p.rejected_by
            else None
        )
        data.append({
            "id": str(p.id),
            "payment_id": p.payment_id,
            "order_id": str(p.order.id),
            "order_number": p.order.order_number,
            "order_status": p.order.order_status,
            "receipt_number": rec.invoice_number if rec else None,
            "receipt_status": rec.receipt_status if rec else None,
            "customer_name": f"{p.order.user.first_name} {p.order.user.last_name or ''}".strip() if p.order.user else "Customer",
            "customer_email": p.order.user.email if p.order.user else None,
            "customer_phone": p.order.user.phone if p.order.user else None,
            "gateway": p.gateway,
            "payment_method": p_method,
            "account_type": acc_type,
            "transaction_id": p.transaction_id or "-",
            "sender_phone": sender_phone or "-",
            "receiving_account_id": str(p.receiving_account_id) if p.receiving_account_id else None,
            "receiving_account_number": recv_number or "-",
            "submitted_at": p.submitted_at.strftime("%b %d, %Y %I:%M %p") if p.submitted_at else None,
            "amount": float(p.amount),
            "currency": p.currency,
            "status": p.status,
            "raw_gateway_response": resp,
            "verified_at": p.verified_at.strftime("%b %d, %Y %I:%M %p") if p.verified_at else None,
            "verified_by_name": ver_name,
            "rejected_at": p.rejected_at.strftime("%b %d, %Y %I:%M %p") if p.rejected_at else None,
            "rejected_by_name": rej_name,
            "rejection_reason": p.rejection_reason or "",
            "created_at": p.created_at.strftime("%b %d, %Y %I:%M %p"),
        })

    return build_success_envelope(data, request=request)


@router.post("/admin/payments/bulk-action", summary="Admin bulk approve, reject, or refund payments")
def admin_bulk_payments_endpoint(request, payload: BulkPaymentActionInput):
    from django.db import transaction

    admin = (
        check_capability(request, "finance.view_and_refund")
        if (payload.action or "").lower() == "refund"
        else check_capability(request, "orders.manage_all")
    )
    action = (payload.action or "").lower()
    if action not in ("approve", "reject", "refund"):
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ পেমেন্ট বাল্ক অ্যাকশন।", status=400)

    payments = Payment.objects.filter(id__in=payload.payment_ids).select_related('order')
    processed = 0
    skipped = 0
    errors = []
    client_ip = _normalize_ip_address(get_client_ip(request))
    client_ua = str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500]
    now = timezone.now()

    for p in payments:
        try:
            if action == "approve":
                if p.status not in ('PENDING', 'INITIATED'):
                    skipped += 1
                    continue
                trx = p.transaction_id or f"APPR_{uuid.uuid4().hex[:8].upper()}"
                OrderFulfillmentService.fulfill_order(
                    p,
                    trx,
                    {"approved_by": getattr(admin, 'email', 'admin'), "admin_action": "bulk_payment_approve", "prev_resp": p.raw_gateway_response},
                    verified_by=admin,
                )
                AuditLog.objects.create(
                    actor_user=admin,
                    action="PAYMENT_APPROVED",
                    resource_type="Payment",
                    resource_id=str(p.id),
                    ip_address=client_ip,
                    user_agent=client_ua,
                    payload={"payment_id": p.payment_id, "order_number": p.order.order_number, "receiving_account_number": p.receiving_account_number, "mode": "bulk"},
                )
                processed += 1
            elif action == "reject":
                if p.status != 'PENDING':
                    skipped += 1
                    continue
                res_rej = OrderFulfillmentService.reject_payment(
                    p,
                    admin,
                    payload.reason or "বাল্ক অ্যাকশনের মাধ্যমে বাতিলকৃত।",
                    ip_address=client_ip,
                    user_agent=client_ua,
                    mode="bulk",
                )
                if res_rej.get("already_rejected"):
                    skipped += 1
                else:
                    processed += 1
            elif action == "refund":
                if p.status != 'SUCCESS':
                    skipped += 1
                    continue
                OrderFulfillmentService.refund_order(
                    order_id=str(p.order.id),
                    reason=payload.reason or "পেমেন্ট সেকশন থেকে বাল্ক রিফান্ড।",
                    approved_by=admin
                )
                processed += 1
        except Exception as e:
            errors.append(f"{p.payment_id}: {str(e)}")

    return build_success_envelope({
        "message": f"{processed}টি পেমেন্টে '{action}' সম্পন্ন হয়েছে (স্কিপ: {skipped})।",
        "processed_count": processed,
        "skipped_count": skipped,
        "errors": errors,
    }, request=request)


@router.post("/admin/payments/reconcile-pending", summary="Reconcile stale initiated/pending online bKash payments against gateway")
def admin_reconcile_pending_payments_endpoint(request, min_age_minutes: int = 10):
    admin = check_capability(request, "orders.manage_all")
    cutoff = timezone.now() - timedelta(minutes=max(1, min(1440, min_age_minutes)))
    stale_payments = (
        Payment.objects.select_related("order")
        .filter(gateway="bkash", status__in=("PENDING", "INITIATED"), created_at__lte=cutoff)
        .order_by("created_at")[:50]
    )
    recovered_ids = []
    unchanged = 0
    errors = []
    for p in stale_payments:
        try:
            gw_res = BKashPaymentGateway.query_payment(p.payment_id)
            gw_status = str(gw_res.get("transactionStatus", "")).strip()
            if gw_status == "Completed":
                trx = str(gw_res.get("trxID", "") or p.transaction_id or f"REC_{uuid.uuid4().hex[:8].upper()}").strip()
                if not Payment.objects.filter(transaction_id__iexact=trx).exclude(id=p.id).exists():
                    OrderFulfillmentService.fulfill_order(
                        p,
                        trx,
                        {"reconciled_by": getattr(admin, "email", "admin"), "gateway_response": gw_res},
                        verified_by=admin,
                        allow_recovery=True,
                    )
                    recovered_ids.append(p.payment_id)
                    continue
            unchanged += 1
        except Exception as e:
            errors.append(f"{p.payment_id}: {str(e)}")
    return build_success_envelope({
        "recovered_count": len(recovered_ids),
        "recovered_payment_ids": recovered_ids,
        "unchanged_count": unchanged,
        "errors": errors,
        "message": f"{len(recovered_ids)}টি পেন্ডিং bKash পেমেন্ট রিকভার সম্পন্ন হয়েছে।",
    }, request=request)


@router.post("/admin/payments/{payment_id}/query-gateway", summary="Query live bKash gateway status for a payment")
def admin_query_payment_gateway_endpoint(request, payment_id: str):
    check_capability(request, "orders.view_order_details")
    p = _find_payment(payment_id)
    if not p:
        raise NotFoundException(details={"message": "পেমেন্ট পাওয়া যায়নি।"})

    res = BKashPaymentGateway.query_payment(p.payment_id)
    return build_success_envelope({
        "payment_id": p.payment_id,
        "gateway": p.gateway,
        "local_status": p.status,
        "gateway_response": res,
    }, request=request)


@router.post("/admin/payments/{payment_id}/approve", summary="Admin approve payment")
def admin_approve_payment_endpoint(request, payment_id: str):
    admin = check_capability(request, "orders.manage_all")
    p = _find_payment(payment_id)
    if not p:
        raise NotFoundException(details={"message": "পেমেন্ট পাওয়া যায়নি।"})

    if p.status == 'SUCCESS':
        return build_success_envelope({"message": "এই পেমেন্ট ইতোমধ্যে সফল হয়েছে।", "idempotent_replay": True}, request=request)
    if p.status in ('FAILED', 'REJECTED', 'CANCELLED', 'REFUNDED'):
        raise PorasunaException(
            code="PAYMENT_NOT_APPROVABLE",
            message=f"'{p.status}' স্ট্যাটাসের পেমেন্ট সরাসরি অনুমোদন করা যাবে না। প্রয়োজনে রিকভারি ব্যবহার করুন।",
            status=400,
        )

    trx = p.transaction_id or f"APPR_{uuid.uuid4().hex[:8].upper()}"
    res = OrderFulfillmentService.fulfill_order(
        p,
        trx,
        {"approved_by": getattr(admin, 'email', 'admin'), "admin_action": "dashboard_payment_approve", "prev_resp": p.raw_gateway_response},
        verified_by=admin,
    )
    AuditLog.objects.create(
        actor_user=admin,
        action="PAYMENT_APPROVED",
        resource_type="Payment",
        resource_id=str(p.id),
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
        payload={
            "payment_id": p.payment_id,
            "order_number": p.order.order_number,
            "receiving_account_id": str(p.receiving_account_id) if p.receiving_account_id else None,
            "receiving_account_number": p.receiving_account_number,
            "amount": str(p.amount),
        },
    )
    return build_success_envelope({"message": "পেমেন্ট অনুমোদিত হয়েছে এবং বই সক্রিয় হয়েছে।", "fulfillment": res}, request=request)


@router.post("/admin/payments/{payment_id}/reject", summary="Admin reject payment")
def admin_reject_payment_endpoint(request, payment_id: str, payload: Optional[RejectPaymentInput] = None):
    admin = check_capability(request, "orders.manage_all")
    p = _find_payment(payment_id)
    if not p:
        raise NotFoundException(details={"message": "পেমেন্ট পাওয়া যায়নি।"})

    if payload is not None and payload.reason is not None and not payload.reason.strip():
        raise PorasunaException(code="REASON_REQUIRED", message="বাতিলের সুনির্দিষ্ট কারণ উল্লেখ করা আবশ্যক।", status=400)
    reason_text = (payload.reason.strip() if payload and payload.reason else "অ্যাডমিন দ্বারা বাতিলকৃত।")
    res_rej = OrderFulfillmentService.reject_payment(
        p,
        admin,
        reason_text,
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
        mode="single",
    )
    if res_rej.get("already_rejected"):
        return build_success_envelope({"message": "পেমেন্টটি ইতোমধ্যেই বাতিল অবস্থায় রয়েছে।"}, request=request)
    return build_success_envelope({"message": "পেমেন্ট বাতিল করা হয়েছে।"}, request=request)


@router.post("/admin/payments/{payment_id}/recover", summary="Recover a FAILED or PENDING payment via live gateway check or verified manual recovery")
def admin_recover_payment_endpoint(request, payment_id: str, payload: Optional[RecoverPaymentInput] = None):
    admin = check_capability(request, "orders.manage_all")
    p = _find_payment(payment_id)
    if not p:
        raise NotFoundException(details={"message": "পেমেন্ট পাওয়া যায়নি।"})

    if p.status == "SUCCESS":
        return build_success_envelope({
            "recovered": True,
            "message": "এই পেমেন্ট ইতোমধ্যেই সফল রয়েছে।",
            "payment_id": p.payment_id,
        }, request=request)

    if p.status == "REFUNDED":
        raise PorasunaException(
            code="PAYMENT_REFUNDED",
            message="রিফান্ডকৃত পেমেন্ট রিকভার করা যাবে না।",
            status=400,
        )

    force_manual = bool(payload and payload.force_manual_approve)
    submitted_trx = (payload.transaction_id.strip() if payload and payload.transaction_id else "") or ""
    if p.status == "REJECTED" and not (force_manual and submitted_trx):
        raise PorasunaException(
            code="PAYMENT_REJECTED_REQUIRES_TRX",
            message="বাতিলকৃত পেমেন্ট রিকভার করতে হলে বৈধ TrxID ও force_manual_approve আবশ্যক।",
            status=400,
        )

    gateway_res = None
    if p.gateway == "bkash" and not force_manual:
        gateway_res = BKashPaymentGateway.query_payment(p.payment_id)
        gw_status = str(gateway_res.get("transactionStatus", "")).strip()
        gw_trx = str(gateway_res.get("trxID", "") or "").strip()
        if gw_status == "Completed":
            trx = submitted_trx or gw_trx or p.transaction_id or f"RECOV_{uuid.uuid4().hex[:8].upper()}"
            if Payment.objects.filter(transaction_id__iexact=trx).exclude(id=p.id).exists():
                raise PorasunaException(
                    code="TRX_ID_ALREADY_USED",
                    message="এই ট্রানজ্যাকশন আইডি ইতোমধ্যে অন্য পেমেন্টে ব্যবহৃত হয়েছে।",
                    status=409,
                )
            fulfillment = OrderFulfillmentService.fulfill_order(
                p,
                trx,
                {
                    "recovered_by": getattr(admin, "email", "admin"),
                    "recovery_mode": "bkash_live_query",
                    "gateway_response": gateway_res,
                    "prev_resp": p.raw_gateway_response,
                },
                verified_by=admin,
                allow_recovery=True,
            )
            AuditLog.objects.create(
                actor_user=admin,
                action="PAYMENT_RECOVERED",
                resource_type="Payment",
                resource_id=str(p.id),
                ip_address=_normalize_ip_address(get_client_ip(request)),
                user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
                payload={"payment_id": p.payment_id, "order_number": p.order.order_number, "mode": "bkash_live_query", "trx": trx},
            )
            return build_success_envelope({
                "recovered": True,
                "message": f"bKash লাইভ যাচাইয়ের মাধ্যমে পেমেন্ট {p.payment_id} সফলভাবে রিকভার হয়েছে এবং বই আনলক করা হয়েছে।",
                "gateway_response": gateway_res,
                "fulfillment": fulfillment,
            }, request=request)

        return build_success_envelope({
            "recovered": False,
            "message": f"গেটওয়েতে পেমেন্টটি এখনো সম্পন্ন হয়নি (স্ট্যাটাস: {gw_status or 'Unknown'})। গ্রাহক টাকা পরিশোধ করে থাকলে TrxID দিয়ে ম্যানুয়াল রিকভারি ব্যবহার করুন।",
            "gateway_response": gateway_res,
        }, request=request)

    trx = submitted_trx or p.transaction_id or f"RECOV_{uuid.uuid4().hex[:8].upper()}"
    if Payment.objects.filter(transaction_id__iexact=trx).exclude(id=p.id).exists():
        raise PorasunaException(
            code="TRX_ID_ALREADY_USED",
            message="এই ট্রানজ্যাকশন আইডি ইতোমধ্যে অন্য পেমেন্টে ব্যবহৃত হয়েছে।",
            status=409,
        )

    fulfillment = OrderFulfillmentService.fulfill_order(
        p,
        trx,
        {
            "recovered_by": getattr(admin, "email", "admin"),
            "recovery_mode": "manual_admin_recovery",
            "recovery_reason": (payload.reason if payload and payload.reason else "অ্যাডমিন ম্যানুয়াল পেমেন্ট রিকভারি"),
            "prev_resp": p.raw_gateway_response,
        },
        verified_by=admin,
        allow_recovery=True,
    )
    AuditLog.objects.create(
        actor_user=admin,
        action="PAYMENT_RECOVERED",
        resource_type="Payment",
        resource_id=str(p.id),
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
        payload={"payment_id": p.payment_id, "order_number": p.order.order_number, "mode": "manual_admin_recovery", "trx": trx},
    )
    return build_success_envelope({
        "recovered": True,
        "message": f"পেমেন্ট {p.payment_id} ম্যানুয়াল রিকভারির মাধ্যমে অনুমোদিত হয়েছে এবং অর্ডার সম্পন্ন করা হয়েছে।",
        "fulfillment": fulfillment,
    }, request=request)


@router.get("/admin/sms-payments", summary="Admin list incoming Android SMS payment webhook logs")
def admin_list_sms_payments_endpoint(
    request,
    status: Optional[str] = None,
    provider: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 100,
):
    check_capability(request, "orders.manage_all")
    qs = IncomingSmsPayment.objects.select_related("matched_payment", "matched_order").order_by("-created_at")
    if status and status.upper() != "ALL":
        qs = qs.filter(status=status.upper())
    if provider and provider.upper() != "ALL":
        qs = qs.filter(provider=provider.upper())
    if search and search.strip():
        q_str = search.strip()
        qs = qs.filter(
            models.Q(trx_id__icontains=q_str)
            | models.Q(payer_phone__icontains=q_str)
            | models.Q(receiver_number__icontains=q_str)
            | models.Q(raw_sms__icontains=q_str)
            | models.Q(matched_order__order_number__icontains=q_str)
        )

    capped_limit = max(1, min(int(limit or 100), 250))
    rows = [
        {
            "id": str(s.id),
            "provider": s.provider,
            "sender_id": s.sender_id,
            "receiver_number": s.receiver_number,
            "trx_id": s.trx_id,
            "amount": str(s.amount) if s.amount is not None else None,
            "payer_phone": s.payer_phone,
            "reference_text": s.reference_text,
            "status": s.status,
            "matched_order_number": s.matched_order.order_number if s.matched_order else None,
            "matched_payment_id": s.matched_payment.payment_id if s.matched_payment else None,
            "matched_at": s.matched_at.isoformat() if s.matched_at else None,
            "parse_notes": s.parse_notes,
            "device_id": s.device_id,
            "created_at": s.created_at.isoformat(),
        }
        for s in qs[:capped_limit]
    ]
    counts = {
        "unused": IncomingSmsPayment.objects.filter(status="UNUSED").count(),
        "matched": IncomingSmsPayment.objects.filter(status="MATCHED").count(),
        "unparsed": IncomingSmsPayment.objects.filter(status="UNPARSED").count(),
    }
    return build_success_envelope({"records": rows, "counts": counts}, request=request)


@router.post("/admin/sms-payments/{sms_id}/match", summary="Admin retry matching an unused SMS payment record")
def admin_retry_sms_payment_match_endpoint(request, sms_id: str):
    admin = check_capability(request, "orders.manage_all")
    res = SmsPaymentMatchingService.admin_retry_match(sms_id, actor=admin, request=request)
    return build_success_envelope(res, request=request)


@router.get("/admin/invoices", summary="Admin list invoices and payment receipts")
def admin_list_invoices_endpoint(
    request,
    search: Optional[str] = None,
    date_filter: Optional[str] = None,
    receipt_status: Optional[str] = None,
    account_type: Optional[str] = None,
):
    check_capability(request, "orders.view_order_details")
    qs = (
        Invoice.objects.select_related('order', 'user', 'payment', 'receiving_account')
        .prefetch_related('order__payments')
        .all()
        .order_by('-created_at')
    )

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(invoice_number__icontains=search) |
            models.Q(order__order_number__icontains=search) |
            models.Q(transaction_id_snapshot__icontains=search) |
            models.Q(receiving_account_number_snapshot__icontains=search) |
            models.Q(user__email__icontains=search) |
            models.Q(user__phone__icontains=search) |
            models.Q(user__first_name__icontains=search)
        )

    if receipt_status and receipt_status.upper() != "ALL":
        qs = qs.filter(receipt_status=receipt_status.upper())

    if account_type and account_type.lower() != "all":
        qs = qs.filter(account_type_snapshot=account_type.lower())

    qs = _apply_date_filter(qs, date_filter, "created_at")

    data = []
    for inv in qs:
        p = inv.payment or inv.order.payments.filter(status__in=('SUCCESS', 'REFUNDED')).first() or inv.order.payments.first()
        gw = inv.gateway_snapshot or (p.gateway if p else "manual_admin")
        acc_type = inv.account_type_snapshot or (
            "merchant" if gw in ("merchant_bkash", "merchant_nagad")
            else ("personal" if gw in ("manual_bkash", "manual_nagad") else ("gateway" if gw in ("bkash", "nagad") else "system"))
        )
        p_method = inv.payment_method_snapshot or (
            "BKASH" if "bkash" in gw else ("NAGAD" if "nagad" in gw else ("PROMO" if "promo" in gw else "ADMIN"))
        )
        data.append({
            "id": str(inv.id),
            "invoice_number": inv.invoice_number,
            "receipt_number": inv.invoice_number,
            "receipt_status": inv.receipt_status,
            "order_id": str(inv.order.id),
            "order_number": inv.order.order_number,
            "order_status": inv.order.order_status,
            "payment_id": p.payment_id if p else None,
            "gateway": gw.replace('_', ' ').upper(),
            "gateway_key": gw,
            "payment_method": p_method,
            "account_type": acc_type,
            "receiving_account_number": inv.receiving_account_number_snapshot or (p.receiving_account_number if p else None) or "-",
            "sender_phone": inv.sender_phone_snapshot or (p.sender_phone if p else None) or "-",
            "transaction_id": inv.transaction_id_snapshot or (p.transaction_id if p else None),
            "customer_name": f"{inv.user.first_name} {inv.user.last_name or ''}".strip() if inv.user else "Customer",
            "customer_email": inv.user.email if inv.user else None,
            "customer_phone": inv.user.phone if inv.user else None,
            "subtotal_amount": float(inv.order.subtotal_amount),
            "discount_amount": float(inv.order.discount_amount),
            "total_amount": float(inv.total_amount),
            "refunded_amount": float(inv.refunded_amount or 0),
            "verified_at": inv.verified_at.strftime("%b %d, %Y %I:%M %p") if inv.verified_at else None,
            "view_url": f"/api/v1/orders/{inv.order.id}/invoice",
            "created_at": inv.created_at.strftime("%b %d, %Y %I:%M %p"),
        })

    return build_success_envelope(data, request=request)


@router.get("/admin/invoices/options", summary="Admin get orders for creating invoice")
def admin_invoices_options_endpoint(request):
    check_capability(request, "orders.view_order_details")
    orders = [
        {
            "id": str(o.id),
            "order_number": o.order_number,
            "order_status": o.order_status,
            "payable_amount": float(o.payable_amount),
            "customer_name": f"{o.user.first_name} {o.user.last_name or ''}".strip() if o.user else "Customer",
            "customer_email": o.user.email if o.user else None,
            "customer_phone": o.user.phone if o.user else None,
            "has_invoice": o.invoices.exists(),
        }
        for o in Order.objects.select_related('user').prefetch_related('invoices').all().order_by('-created_at')[:100]
    ]
    return build_success_envelope({"orders": orders}, request=request)


@router.post("/admin/invoices", summary="Admin create invoice for order")
def admin_create_invoice_endpoint(request, payload: CreateInvoiceInput):
    check_capability(request, "finance.view_and_refund")
    order = _find_order(payload.order_id)
    if not order:
        raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

    existing = Invoice.objects.filter(order=order).first()
    if existing:
        raise PorasunaException(
            code="INVOICE_ALREADY_EXISTS",
            message=f"এই অর্ডারের জন্য ইতিমধ্যে ইনভয়েস ({existing.invoice_number}) তৈরি করা আছে।",
            status=400,
        )

    now = timezone.now()
    date_str = now.strftime('%Y%m%d')
    inv_num = payload.custom_invoice_number.strip() if payload.custom_invoice_number else f"INV-{date_str}-{uuid.uuid4().hex[:6].upper()}"
    if Invoice.objects.filter(invoice_number__iexact=inv_num).exists():
        raise PorasunaException(
            code="INVOICE_NUMBER_EXISTS",
            message=f"ইনভয়েস নম্বর '{inv_num}' ইতিমধ্যে ব্যবহৃত হয়েছে। অন্য নম্বর দিন।",
            status=400,
        )

    pay_obj = order.payments.filter(status__in=('SUCCESS', 'REFUNDED')).first() or order.payments.first()
    snap = OrderFulfillmentService._snapshot_fields_for_payment(pay_obj) if pay_obj else {
        "payment_method_snapshot": "ADMIN",
        "account_type_snapshot": "system",
        "gateway_snapshot": "manual_admin",
        "receiving_account": None,
        "receiving_account_number_snapshot": "",
        "transaction_id_snapshot": "",
        "sender_phone_snapshot": "",
        "verified_by_name": "",
    }
    rec_status = (
        "REFUNDED"
        if order.order_status == "REFUNDED"
        else ("PENDING_VERIFICATION" if order.order_status == "PENDING" else "ISSUED")
    )
    invoice = Invoice.objects.create(
        invoice_number=inv_num,
        order=order,
        payment=pay_obj if (pay_obj and not Invoice.objects.filter(payment=pay_obj).exists()) else None,
        user=order.user,
        total_amount=order.payable_amount,
        receipt_status=rec_status,
        payment_method_snapshot=snap["payment_method_snapshot"],
        account_type_snapshot=snap["account_type_snapshot"],
        gateway_snapshot=snap["gateway_snapshot"],
        receiving_account=snap["receiving_account"],
        receiving_account_number_snapshot=snap["receiving_account_number_snapshot"],
        transaction_id_snapshot=snap["transaction_id_snapshot"],
        sender_phone_snapshot=snap["sender_phone_snapshot"],
        verified_at=pay_obj.verified_at if (pay_obj and rec_status == "ISSUED") else None,
        verified_by_name=snap["verified_by_name"],
        pdf_url=f"/api/v1/orders/{order.id}/invoice"
    )
    return build_success_envelope({
        "message": f"ইনভয়েস {invoice.invoice_number} সফলভাবে তৈরি হয়েছে।",
        "invoice_id": str(invoice.id),
        "invoice_number": invoice.invoice_number
    }, request=request)


@router.delete("/admin/invoices/{invoice_id}", summary="Admin delete invoice")
def admin_delete_invoice_endpoint(request, invoice_id: str):
    check_capability(request, "finance.view_and_refund")
    invoice = Invoice.objects.filter(id=invoice_id).first()
    if not invoice:
        raise NotFoundException(details={"message": "ইনভয়েস পাওয়া যায়নি।"})
    if invoice.receipt_status in ("ISSUED", "PARTIALLY_REFUNDED", "REFUNDED"):
        raise PorasunaException(
            code="INVOICE_IMMUTABLE",
            message=f"'{invoice.receipt_status}' অবস্থার ইনভয়েস মুছে ফেলা যাবে না।",
            status=400,
        )

    inv_num = invoice.invoice_number
    invoice.delete()
    return build_success_envelope({"message": f"ইনভয়েস {inv_num} সফলভাবে মুছে ফেলা হয়েছে।"}, request=request)


@router.get("/admin/coupons/options", summary="Options for enhanced coupon creation form")
def admin_coupon_options_endpoint(request):
    check_capability(request, "orders.view_order_details")
    from apps.commerce.models import ReferralPartner
    from apps.ebooks.models import EBook, EBookCombo, EBookCategory

    partners = [
        {
            "id": str(p.id),
            "partner_code": p.partner_code,
            "display_name": p.display_name,
            "partner_type": p.partner_type,
            "default_commission_type": p.default_commission_type,
            "default_commission_rate": float(p.default_commission_rate),
            "status": p.status,
        }
        for p in ReferralPartner.objects.filter(status="ACTIVE").order_by("display_name")
    ]
    ebooks = [
        {"id": str(b.id), "title": b.title, "price": float(b.price)}
        for b in EBook.objects.filter(status="PUBLISHED").order_by("title")
    ]
    combos = [
        {"id": str(c.id), "title": c.title, "price": float(c.combo_price)}
        for c in EBookCombo.objects.filter(is_active=True).order_by("title")
    ]
    categories = [
        {"id": str(cat.id), "name": cat.name}
        for cat in EBookCategory.objects.filter(is_active=True).order_by("display_order", "name")
    ]
    return build_success_envelope({
        "partners": partners,
        "ebooks": ebooks,
        "combos": combos,
        "categories": categories,
    }, request=request)


@router.get("/admin/coupons", summary="Admin list coupons")
def admin_list_coupons_endpoint(
    request,
    search: Optional[str] = None,
    discount_type: Optional[str] = None,
    status: Optional[str] = None,
):
    check_capability(request, "orders.view_order_details")
    qs = (
        Coupon.objects.select_related('partner')
        .prefetch_related(
            'usages', 'reservations', 'commissions',
            'applicable_ebooks', 'applicable_combos', 'applicable_categories',
        )
        .all()
        .order_by('-created_at')
    )

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(code__icontains=search)
            | models.Q(partner__partner_code__icontains=search)
            | models.Q(partner__display_name__icontains=search)
        )

    if discount_type and discount_type.upper() != "ALL":
        qs = qs.filter(discount_type=discount_type.upper())

    now = timezone.now()
    if status and status.upper() != "ALL":
        st = status.upper()
        if st == "ACTIVE":
            qs = qs.filter(is_active=True, valid_from__lte=now, valid_until__gte=now)
        elif st == "INACTIVE":
            qs = qs.filter(is_active=False)
        elif st == "UPCOMING":
            qs = qs.filter(is_active=True, valid_from__gt=now)
        elif st == "EXPIRED":
            qs = qs.filter(valid_until__lt=now)

    data = []
    for c in qs:
        is_expired = c.valid_until < now
        is_upcoming = c.valid_from > now
        usages = list(c.usages.all())
        active_res = sum(1 for r in c.reservations.all() if r.reserved_until > now)
        total_discount_given = sum((u.discount_applied_amount for u in usages), Decimal("0.00"))
        comms = [cm for cm in c.commissions.all() if cm.status != "REVERSED"]
        total_referral_sales = sum((cm.net_payable_amount for cm in comms), Decimal("0.00"))
        total_commission_generated = sum((cm.commission_amount for cm in comms), Decimal("0.00"))
        data.append({
            "id": str(c.id),
            "code": c.code,
            "partner": (
                {
                    "id": str(c.partner.id),
                    "partner_code": c.partner.partner_code,
                    "display_name": c.partner.display_name,
                    "partner_type": c.partner.partner_type,
                }
                if c.partner
                else None
            ),
            "partner_id": str(c.partner_id) if c.partner_id else None,
            "discount_type": c.discount_type,
            "discount_value": float(c.discount_value),
            "min_order_amount": float(c.min_order_amount),
            "max_discount_cap": float(c.max_discount_cap) if c.max_discount_cap else None,
            "commission_type": c.commission_type or (c.partner.default_commission_type if c.partner else "PERCENTAGE"),
            "commission_rate": float(c.commission_rate or 0),
            "commission_basis": c.commission_basis or "DISCOUNTED_PRICE",
            "commission_enabled": bool(c.commission_enabled),
            "allow_self_referral": bool(c.allow_self_referral),
            "applicable_ebook_ids": [str(b.id) for b in c.applicable_ebooks.all()],
            "applicable_combo_ids": [str(cb.id) for cb in c.applicable_combos.all()],
            "applicable_category_ids": [str(ct.id) for ct in c.applicable_categories.all()],
            "usage_limit_total": c.usage_limit_total,
            "usage_limit_per_user": c.usage_limit_per_user,
            "current_usages": len(usages),
            "active_reservations": active_res,
            "total_discount_given": float(total_discount_given),
            "total_referral_sales": float(total_referral_sales),
            "total_commission_generated": float(total_commission_generated),
            "is_active": c.is_active,
            "is_expired": is_expired,
            "is_upcoming": is_upcoming,
            "valid_from": c.valid_from.strftime("%Y-%m-%d"),
            "valid_until": c.valid_until.strftime("%Y-%m-%d"),
            "valid_from_iso": c.valid_from.isoformat(),
            "valid_until_iso": c.valid_until.isoformat(),
            "created_at": c.created_at.strftime("%b %d, %Y"),
        })

    return build_success_envelope(data, request=request)


@router.post("/admin/coupons", summary="Admin create coupon")
def admin_create_coupon_endpoint(request, payload: CreateCouponInput):
    check_capability(request, "orders.manage_all")
    code_clean = payload.code.strip().upper()
    if Coupon.objects.filter(code=code_clean).exists():
        raise PorasunaException(code="COUPON_EXISTS", message="এই কুপন কোডটি ইতিমধ্যে ব্যবহৃত হচ্ছে।", status=400)

    from django.utils.dateparse import parse_datetime
    now = timezone.now()
    v_from = parse_datetime(payload.valid_from) if payload.valid_from else now
    if not v_from:
        v_from = now
    v_until = parse_datetime(payload.valid_until) if payload.valid_until else (now + timedelta(days=30))
    if not v_until:
        v_until = now + timedelta(days=30)
    if v_until <= v_from:
        raise PorasunaException(code="INVALID_DATES", message="মেয়াদ শেষের তারিখ অবশ্যই শুরুর তারিখের পরের হতে হবে।", status=400)

    from apps.commerce.models import ReferralPartner
    partner = ReferralPartner.objects.filter(id=payload.partner_id).first() if payload.partner_id else None

    coupon = Coupon.objects.create(
        code=code_clean,
        partner=partner,
        discount_type=payload.discount_type,
        discount_value=payload.discount_value,
        min_order_amount=payload.min_order_amount or Decimal("0.00"),
        max_discount_cap=payload.max_discount_cap,
        commission_type=(payload.commission_type or (partner.default_commission_type if partner else "PERCENTAGE")),
        commission_rate=(
            payload.commission_rate
            if payload.commission_rate is not None
            else (partner.default_commission_rate if partner else Decimal("0.00"))
        ),
        commission_basis=(payload.commission_basis or "DISCOUNTED_PRICE"),
        commission_enabled=bool(payload.commission_enabled),
        allow_self_referral=bool(payload.allow_self_referral),
        usage_limit_total=payload.usage_limit_total,
        usage_limit_per_user=payload.usage_limit_per_user or 1,
        valid_from=v_from,
        valid_until=v_until,
        is_active=payload.is_active
    )
    if payload.applicable_ebook_ids:
        coupon.applicable_ebooks.set(payload.applicable_ebook_ids)
    if payload.applicable_combo_ids:
        coupon.applicable_combos.set(payload.applicable_combo_ids)
    if payload.applicable_category_ids:
        coupon.applicable_categories.set(payload.applicable_category_ids)
    return build_success_envelope({
        "message": f"কুপন {coupon.code} সফলভাবে তৈরি হয়েছে।",
        "id": str(coupon.id),
        "code": coupon.code
    }, request=request)


@router.post("/admin/coupons/bulk-action", summary="Admin bulk activate/deactivate/delete coupons")
def admin_bulk_coupons_endpoint(request, payload: BulkCouponActionInput):
    check_capability(request, "orders.manage_all")
    action = (payload.action or "").lower()
    qs = Coupon.objects.filter(id__in=payload.coupon_ids)
    if action == "activate":
        cnt = qs.update(is_active=True)
        return build_success_envelope({"message": f"{cnt}টি কুপন সক্রিয় করা হয়েছে।", "processed_count": cnt}, request=request)
    if action == "deactivate":
        cnt = qs.update(is_active=False)
        return build_success_envelope({"message": f"{cnt}টি কুপন নিষ্ক্রিয় করা হয়েছে।", "processed_count": cnt}, request=request)
    if action == "delete":
        deleted = 0
        errors = []
        for c in qs:
            try:
                c.delete()
                deleted += 1
            except Exception as e:
                errors.append(f"{c.code}: {str(e)}")
        return build_success_envelope({"message": f"{deleted}টি কুপন মুছে ফেলা হয়েছে।", "processed_count": deleted, "errors": errors}, request=request)
    raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন।", status=400)


@router.patch("/admin/coupons/{coupon_id}", summary="Admin update coupon")
def admin_update_coupon_endpoint(request, coupon_id: str, payload: UpdateCouponInput):
    check_capability(request, "orders.manage_all")
    coupon = Coupon.objects.filter(id=coupon_id).first()
    if not coupon:
        raise NotFoundException(details={"message": "কুপন পাওয়া যায়নি।"})

    from django.utils.dateparse import parse_datetime
    if payload.code is not None:
        code_clean = payload.code.strip().upper()
        if Coupon.objects.filter(code=code_clean).exclude(id=coupon.id).exists():
            raise PorasunaException(code="COUPON_EXISTS", message="এই কুপন কোডটি ইতিমধ্যে অন্য কুপনে ব্যবহৃত হচ্ছে।", status=400)
        coupon.code = code_clean
    if payload.discount_type is not None:
        coupon.discount_type = payload.discount_type
    if payload.discount_value is not None:
        coupon.discount_value = payload.discount_value
    if payload.min_order_amount is not None:
        coupon.min_order_amount = payload.min_order_amount
    if payload.clear_max_discount_cap:
        coupon.max_discount_cap = None
    elif payload.max_discount_cap is not None:
        coupon.max_discount_cap = payload.max_discount_cap
    if payload.clear_usage_limit_total:
        coupon.usage_limit_total = None
    elif payload.usage_limit_total is not None:
        coupon.usage_limit_total = payload.usage_limit_total
    if payload.usage_limit_per_user is not None:
        coupon.usage_limit_per_user = payload.usage_limit_per_user
    if payload.valid_from is not None:
        dt = parse_datetime(payload.valid_from)
        if dt:
            coupon.valid_from = dt
    if payload.valid_until is not None:
        dt = parse_datetime(payload.valid_until)
        if dt:
            coupon.valid_until = dt
    if payload.is_active is not None:
        coupon.is_active = payload.is_active
    if payload.clear_partner:
        coupon.partner = None
    elif payload.partner_id is not None:
        from apps.commerce.models import ReferralPartner
        coupon.partner = ReferralPartner.objects.filter(id=payload.partner_id).first() if payload.partner_id else None
    if payload.commission_type is not None:
        coupon.commission_type = payload.commission_type
    if payload.commission_rate is not None:
        coupon.commission_rate = payload.commission_rate
    if payload.commission_basis is not None:
        coupon.commission_basis = payload.commission_basis
    if payload.commission_enabled is not None:
        coupon.commission_enabled = payload.commission_enabled
    if payload.allow_self_referral is not None:
        coupon.allow_self_referral = payload.allow_self_referral

    if coupon.valid_until <= coupon.valid_from:
        raise PorasunaException(code="INVALID_DATES", message="মেয়াদ শেষের তারিখ শুরুর তারিখের পরের হতে হবে।", status=400)

    coupon.save()
    if payload.applicable_ebook_ids is not None:
        coupon.applicable_ebooks.set(payload.applicable_ebook_ids)
    if payload.applicable_combo_ids is not None:
        coupon.applicable_combos.set(payload.applicable_combo_ids)
    if payload.applicable_category_ids is not None:
        coupon.applicable_categories.set(payload.applicable_category_ids)
    return build_success_envelope({
        "message": f"কুপন {coupon.code} সফলভাবে আপডেট হয়েছে।",
        "id": str(coupon.id),
    }, request=request)


@router.get("/admin/coupons/{coupon_id}/usages", summary="Admin get usage history for a coupon")
def admin_coupon_detail_usages_endpoint(request, coupon_id: str):
    check_capability(request, "orders.view_order_details")
    coupon = Coupon.objects.filter(id=coupon_id).first()
    if not coupon:
        raise NotFoundException(details={"message": "কুপন পাওয়া যায়নি।"})

    usages = [
        {
            "id": str(u.id),
            "user_email": u.user.email if u.user else None,
            "user_phone": u.user.phone if u.user else None,
            "customer_name": f"{u.user.first_name} {u.user.last_name or ''}".strip() if u.user else "Customer",
            "order_number": u.order.order_number,
            "order_id": str(u.order.id),
            "discount_applied": float(u.discount_applied_amount),
            "used_at": u.used_at.strftime("%b %d, %Y %I:%M %p"),
        }
        for u in CouponUsage.objects.filter(coupon=coupon).select_related('user', 'order').order_by('-used_at')
    ]
    return build_success_envelope({"code": coupon.code, "usages": usages}, request=request)


@router.post("/admin/coupons/{coupon_id}/toggle", summary="Admin toggle coupon active state")
def admin_toggle_coupon_endpoint(request, coupon_id: str):
    check_capability(request, "orders.manage_all")
    coupon = Coupon.objects.filter(id=coupon_id).first()
    if not coupon:
        raise NotFoundException(details={"message": "কুপন পাওয়া যায়নি।"})

    coupon.is_active = not coupon.is_active
    coupon.save(update_fields=['is_active'])
    state_str = "সক্রিয়" if coupon.is_active else "নিষ্ক্রিয়"
    return build_success_envelope({
        "message": f"কুপন {coupon.code} এখন {state_str}।",
        "is_active": coupon.is_active
    }, request=request)


@router.delete("/admin/coupons/{coupon_id}", summary="Admin delete coupon")
def admin_delete_coupon_endpoint(request, coupon_id: str):
    check_capability(request, "orders.manage_all")
    coupon = Coupon.objects.filter(id=coupon_id).first()
    if not coupon:
        raise NotFoundException(details={"message": "কুপন পাওয়া যায়নি।"})
    if coupon.usages.exists():
        raise PorasunaException(code="COUPON_IN_USE", message="এই কুপনে ব্যবহার হিস্ট্রি থাকায় সরাসরি মুছা যাবে না; নিষ্ক্রিয় করুন।", status=400)
    code = coupon.code
    coupon.delete()
    return build_success_envelope({"message": f"কুপন {code} মুছে ফেলা হয়েছে।"}, request=request)


@router.get("/admin/refunds", summary="Admin list refunds")
def admin_list_refunds_endpoint(
    request,
    search: Optional[str] = None,
    status: Optional[str] = None
):
    check_capability(request, "finance.view_and_refund")
    qs = Refund.objects.select_related('order__user', 'payment', 'approved_by').all().order_by('-created_at')

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(order__order_number__icontains=search) |
            models.Q(gateway_refund_id__icontains=search) |
            models.Q(reason__icontains=search) |
            models.Q(order__user__email__icontains=search) |
            models.Q(order__user__phone__icontains=search) |
            models.Q(order__user__first_name__icontains=search) |
            models.Q(payment__payment_id__icontains=search)
        )

    if status and status.upper() != "ALL":
        st = status.upper()
        if st == "FAILED":
            st = "REJECTED"
        qs = qs.filter(status=st)

    data = []
    for r in qs:
        u = r.order.user if r.order else None
        data.append({
            "id": str(r.id),
            "order_id": str(r.order.id),
            "order_number": r.order.order_number,
            "order_status": r.order.order_status,
            "customer_name": f"{u.first_name} {u.last_name or ''}".strip() if u else "Customer",
            "customer_email": u.email if u else None,
            "customer_phone": u.phone if u else None,
            "payment_id": r.payment.payment_id if r.payment else None,
            "gateway": r.payment.gateway if r.payment else "manual_admin",
            "amount": float(r.amount),
            "reason": r.reason,
            "status": r.status,
            "approved_by": (r.approved_by.email or r.approved_by.phone) if r.approved_by else "System",
            "gateway_refund_id": r.gateway_refund_id or "-",
            "created_at": r.created_at.strftime("%b %d, %Y %I:%M %p"),
        })

    return build_success_envelope(data, request=request)


def _complete_refund_atomic(
    *,
    refund: Refund,
    order: Order,
    payment: Optional[Payment],
    actor,
    existing_completed: Decimal,
    reason: str,
    request,
    audit_action: str,
) -> bool:
    """Apply order/payment/entitlement/invoice/commission/outbox/audit effects inside a locked atomic block."""
    now = timezone.now()
    cumulative_refunded = existing_completed + refund.amount
    is_full_refund = cumulative_refunded >= order.payable_amount
    revoked_count = 0
    if is_full_refund:
        order.order_status = 'REFUNDED'
        order.save(update_fields=['order_status'])
        if payment:
            payment.status = 'REFUNDED'
            payment.save(update_fields=['status'])
        revoked_count = BookEntitlement.objects.filter(order=order).update(
            status='REVOKED',
            revoked_at=now,
        )

    OrderFulfillmentService.create_or_update_receipt_for_payment(
        order,
        payment,
        receipt_status='REFUNDED' if is_full_refund else 'PARTIALLY_REFUNDED',
        refunded_amount=cumulative_refunded,
        refund_reference=refund.gateway_refund_id,
        refunded_at=now,
    )

    from apps.commerce.commission_services import CommissionService
    CommissionService.reverse_for_order(
        order=order,
        reason=reason,
        actor=actor,
        partial_refund_amount=None if is_full_refund else refund.amount,
    )

    from apps.commerce.accounting import post_refund_issued_entry
    post_refund_issued_entry(order, payment, refund, actor=actor)

    publish_outbox_event(
        event_type="ORDER_REFUND_COMPLETED",
        payload={
            "order_id": str(order.id),
            "order_number": order.order_number,
            "user_email": order.user.email if order.user else "",
            "user_phone": order.user.phone if order.user else "",
            "refund_id": str(refund.id),
            "amount": str(refund.amount),
            "is_partial": not is_full_refund,
            "reason": reason,
            "revoked_books_count": revoked_count,
            "gateway_refund_id": refund.gateway_refund_id,
        },
    )
    AuditLog.objects.create(
        actor_user=actor,
        action=audit_action,
        resource_type="Refund",
        resource_id=str(refund.id),
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
        payload={
            "order_number": order.order_number,
            "amount": str(refund.amount),
            "is_full_refund": is_full_refund,
            "gateway_refund_id": refund.gateway_refund_id,
        },
    )
    return is_full_refund


@router.get("/admin/refunds/options", summary="Admin get orders and payments options for refund form")
def admin_refunds_options_endpoint(request):
    check_capability(request, "finance.view_and_refund")
    orders = [
        {
            "id": str(o.id),
            "order_number": o.order_number,
            "order_status": o.order_status,
            "customer_name": f"{o.user.first_name} {o.user.last_name or ''}".strip() if o.user else "Customer",
            "customer_email": o.user.email if o.user else None,
            "customer_phone": o.user.phone if o.user else None,
            "payable_amount": float(o.payable_amount),
            "payment_id": str(o.payments.first().id) if o.payments.exists() else None,
            "gateway": o.payments.first().gateway if o.payments.exists() else "manual_admin",
        }
        for o in Order.objects.select_related('user').prefetch_related('payments').filter(order_status='COMPLETED').order_by('-created_at')[:80]
    ]
    return build_success_envelope({"orders": orders}, request=request)


@router.post("/admin/refunds", summary="Admin create payment refund")
def admin_create_refund_endpoint(request, payload: CreateRefundInput):
    admin = check_capability(request, "finance.view_and_refund")
    order_ref = _find_order(payload.order_id)
    if not order_ref:
        raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

    status = (payload.status or "COMPLETED").upper()
    if status == "FAILED":
        status = "REJECTED"
    if status not in ("PENDING", "COMPLETED", "REJECTED"):
        raise PorasunaException(code="INVALID_STATUS", message="অবৈধ রিফান্ড স্ট্যাটাস।", status=400)

    is_partial = False
    needs_live_bkash = False
    reason_text = payload.reason or "Admin initiated refund"
    refund_id = None
    payment_snapshot = None
    order_number = order_ref.order_number
    amount = Decimal("0.00")

    with transaction.atomic():
        order = Order.objects.select_for_update().get(id=order_ref.id)
        if order.order_status != 'COMPLETED':
            raise PorasunaException(
                code="ORDER_NOT_REFUNDABLE",
                message=f"অর্ডারটি '{order.order_status}' অবস্থায় আছে। শুধুমাত্র COMPLETED অর্ডারে রিফান্ড করা যাবে।",
                status=400,
            )

        payment = None
        if payload.payment_id:
            p_ref = _find_payment(payload.payment_id)
            if p_ref:
                payment = Payment.objects.select_for_update().filter(id=p_ref.id, order=order).first()
        if not payment:
            payment = (
                order.payments.select_for_update().filter(status='SUCCESS').first()
                or order.payments.select_for_update().first()
            )
        if not payment:
            payment = Payment.objects.create(
                order=order,
                gateway='manual_admin',
                payment_id=f"ADMIN_REF_{uuid.uuid4().hex[:8].upper()}",
                amount=order.payable_amount,
                currency=order.currency,
                status='SUCCESS',
            )

        amount = payload.amount if payload.amount is not None else order.payable_amount
        if amount <= Decimal("0.00"):
            raise PorasunaException(code="INVALID_AMOUNT", message="রিফান্ডের পরিমাণ অবশ্যই শূন্যের বেশি হতে হবে।", status=400)

        existing_completed = (
            Refund.objects.filter(order=order, status='COMPLETED').aggregate(s=models.Sum('amount'))['s']
            or Decimal("0.00")
        )
        existing_reserved = (
            Refund.objects.filter(order=order, status__in=['COMPLETED', 'PENDING']).aggregate(s=models.Sum('amount'))['s']
            or Decimal("0.00")
        )
        if status in ('COMPLETED', 'PENDING') and (amount > order.payable_amount or (existing_reserved + amount > order.payable_amount)):
            raise PorasunaException(
                code="AMOUNT_EXCEEDS_ORDER",
                message="সর্বমোট রিফান্ড পরিমাণ (সক্রিয় পেন্ডিং সহ) অর্ডারের মূল মূল্যের চেয়ে বেশি হতে পারবে না।",
                status=400,
            )

        needs_live_bkash = (
            status == 'COMPLETED'
            and payment.gateway == 'bkash'
            and not BKashPaymentGateway.is_simulated_mode()
            and bool(payment.payment_id)
            and bool(payment.transaction_id)
        )
        gw_refund_id = f"REF_{uuid.uuid4().hex[:10].upper()}"
        refund = Refund.objects.create(
            order=order,
            payment=payment,
            amount=amount,
            reason=reason_text,
            status='PENDING' if needs_live_bkash else status,
            approved_by=admin,
            gateway_refund_id=gw_refund_id,
        )
        refund_id = refund.id
        payment_snapshot = payment
        order_number = order.order_number

        if status == 'COMPLETED' and not needs_live_bkash:
            is_full = _complete_refund_atomic(
                refund=refund,
                order=order,
                payment=payment,
                actor=admin,
                existing_completed=existing_completed,
                reason=payload.reason or "অ্যাডমিন রিফান্ড তৈরি",
                request=request,
                audit_action="REFUND_CREATED",
            )
            is_partial = not is_full

    if needs_live_bkash:
        try:
            gw_refund_id = BKashPaymentGateway._execute_live_refund(payment_snapshot, amount, reason_text)
        except Exception:
            Refund.objects.filter(id=refund_id, status='PENDING').update(status='REJECTED')
            raise

        with transaction.atomic():
            order = Order.objects.select_for_update().get(id=order_ref.id)
            payment = Payment.objects.select_for_update().get(id=payment_snapshot.id)
            refund = Refund.objects.select_for_update().get(id=refund_id)
            existing_completed = (
                Refund.objects.filter(order=order, status='COMPLETED')
                .exclude(id=refund.id)
                .aggregate(s=models.Sum('amount'))['s']
                or Decimal("0.00")
            )
            refund.status = 'COMPLETED'
            refund.gateway_refund_id = gw_refund_id
            refund.save(update_fields=['status', 'gateway_refund_id'])
            is_full = _complete_refund_atomic(
                refund=refund,
                order=order,
                payment=payment,
                actor=admin,
                existing_completed=existing_completed,
                reason=payload.reason or "অ্যাডমিন রিফান্ড তৈরি",
                request=request,
                audit_action="REFUND_CREATED",
            )
            is_partial = not is_full

    return build_success_envelope({
        "message": f"অর্ডার {order_number} এর জন্য ৳{amount} টাকা রিফান্ড ({refund.status}" + (" - আংশিক" if is_partial else "") + ") সংরক্ষিত হয়েছে।",
        "id": str(refund.id),
        "order_number": order_number,
        "amount": float(refund.amount),
        "is_partial": is_partial,
        "gateway_refund_id": refund.gateway_refund_id,
        "status": refund.status,
    }, request=request)


@router.post("/admin/refunds/{refund_id}/approve", summary="Admin approve pending refund and revoke book access")
def admin_approve_refund_endpoint(request, refund_id: str):
    admin = check_capability(request, "finance.view_and_refund")
    lock_key = f"refund_exec_lock:{refund_id}"
    if not cache.add(lock_key, "1", timeout=30):
        raise PorasunaException(
            code="REFUND_IN_PROGRESS",
            message="এই রিফান্ড অনুমোদন প্রক্রিয়া ইতোমধ্যেই চলমান রয়েছে।",
            status=409,
        )

    try:
        needs_live_bkash = False
        payment_snapshot = None
        refund_amount = Decimal("0.00")
        refund_reason = "Refund approved"
        order_pk = None

        with transaction.atomic():
            refund = Refund.objects.select_for_update(of=("self",)).select_related('order', 'payment').filter(id=refund_id).first()
            if not refund:
                raise NotFoundException(details={"message": "রিফান্ড রেকর্ড পাওয়া যায়নি।"})

            if refund.status == 'COMPLETED':
                return build_success_envelope({
                    "message": f"রিফান্ড {refund.gateway_refund_id} ইতোমধ্যেই অনুমোদিত।",
                    "idempotent_replay": True,
                }, request=request)

            order = Order.objects.select_for_update().get(id=refund.order_id)
            if refund.status != 'PENDING' or order.order_status != 'COMPLETED':
                raise PorasunaException(
                    code="REFUND_NOT_APPROVABLE",
                    message="শুধুমাত্র COMPLETED অর্ডারের PENDING রিফান্ড অনুমোদন করা যায়।",
                    status=400,
                )

            existing_completed = (
                Refund.objects.filter(order=order, status='COMPLETED')
                .exclude(id=refund.id)
                .aggregate(s=models.Sum('amount'))['s']
                or Decimal("0.00")
            )
            if existing_completed + refund.amount > order.payable_amount:
                raise PorasunaException(
                    code="AMOUNT_EXCEEDS_ORDER",
                    message="এই রিফান্ড অনুমোদন করলে অর্ডারের প্রদেয় মূল্যের চেয়ে বেশি রিফান্ড হয়ে যাবে।",
                    status=400,
                )

            payment = (
                Payment.objects.select_for_update().filter(id=refund.payment_id).first()
                if refund.payment_id
                else None
            )
            needs_live_bkash = bool(
                payment
                and payment.gateway == 'bkash'
                and not BKashPaymentGateway.is_simulated_mode()
                and payment.payment_id
                and payment.transaction_id
            )
            if not needs_live_bkash:
                refund.status = 'COMPLETED'
                refund.approved_by = admin
                if not refund.gateway_refund_id:
                    refund.gateway_refund_id = f"REF_{uuid.uuid4().hex[:10].upper()}"
                refund.save(update_fields=['status', 'approved_by', 'gateway_refund_id'])

                is_full_refund = _complete_refund_atomic(
                    refund=refund,
                    order=order,
                    payment=payment,
                    actor=admin,
                    existing_completed=existing_completed,
                    reason=refund.reason or "অ্যাডমিন রিফান্ড অনুমোদিত",
                    request=request,
                    audit_action="REFUND_APPROVED",
                )
            else:
                payment_snapshot = payment
                refund_amount = refund.amount
                refund_reason = refund.reason or "Refund approved"
                order_pk = order.id

        if needs_live_bkash:
            gw_refund_id = BKashPaymentGateway._execute_live_refund(payment_snapshot, refund_amount, refund_reason)
            with transaction.atomic():
                refund = Refund.objects.select_for_update().get(id=refund_id)
                if refund.status == 'COMPLETED':
                    return build_success_envelope({
                        "message": f"রিফান্ড {refund.gateway_refund_id} ইতোমধ্যেই অনুমোদিত।",
                        "idempotent_replay": True,
                    }, request=request)
                order = Order.objects.select_for_update().get(id=order_pk)
                payment = Payment.objects.select_for_update().filter(id=payment_snapshot.id).first() if payment_snapshot else None
                existing_completed = (
                    Refund.objects.filter(order=order, status='COMPLETED')
                    .exclude(id=refund.id)
                    .aggregate(s=models.Sum('amount'))['s']
                    or Decimal("0.00")
                )
                refund.status = 'COMPLETED'
                refund.approved_by = admin
                refund.gateway_refund_id = gw_refund_id
                refund.save(update_fields=['status', 'approved_by', 'gateway_refund_id'])

                is_full_refund = _complete_refund_atomic(
                    refund=refund,
                    order=order,
                    payment=payment,
                    actor=admin,
                    existing_completed=existing_completed,
                    reason=refund.reason or "অ্যাডমিন রিফান্ড অনুমোদিত",
                    request=request,
                    audit_action="REFUND_APPROVED",
                )
    finally:
        cache.delete(lock_key)

    if is_full_refund:
        msg = f"পূর্ণ রিফান্ড {refund.gateway_refund_id} অনুমোদিত হয়েছে এবং বই অ্যাক্সেস প্রত্যাহার হয়েছে।"
    else:
        msg = f"আংশিক রিফান্ড {refund.gateway_refund_id} অনুমোদিত হয়েছে (বই অ্যাক্সেস সচল রয়েছে)।"
    return build_success_envelope({"message": msg, "is_partial": not is_full_refund}, request=request)


@router.post("/admin/refunds/{refund_id}/reject", summary="Admin reject pending refund")
def admin_reject_refund_endpoint(request, refund_id: str):
    admin = check_capability(request, "finance.view_and_refund")
    with transaction.atomic():
        refund = Refund.objects.select_for_update().filter(id=refund_id).first()
        if not refund:
            raise NotFoundException(details={"message": "রিফান্ড রেকর্ড পাওয়া যায়নি।"})
        if refund.status == 'COMPLETED':
            raise PorasunaException(
                code="REFUND_ALREADY_COMPLETED",
                message="ইতোমধ্যেই সম্পন্ন হওয়া রিফান্ড বাতিল করা যাবে না।",
                status=400,
            )
        refund.status = 'REJECTED'
        refund.approved_by = admin
        refund.save(update_fields=['status', 'approved_by'])
        AuditLog.objects.create(
            actor_user=admin,
            action="REFUND_REJECTED",
            resource_type="Refund",
            resource_id=str(refund.id),
            ip_address=_normalize_ip_address(get_client_ip(request)),
            user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
            payload={"gateway_refund_id": refund.gateway_refund_id},
        )
    return build_success_envelope({"message": f"রিফান্ড {refund.gateway_refund_id} বাতিল (Rejected) করা হয়েছে।"}, request=request)


@router.delete("/admin/refunds/{refund_id}", summary="Admin delete refund")
def admin_delete_refund_endpoint(request, refund_id: str):
    check_capability(request, "finance.view_and_refund")
    refund = Refund.objects.filter(id=refund_id).first()
    if not refund:
        raise NotFoundException(details={"message": "রিফান্ড রেকর্ড পাওয়া যায়নি।"})
    if refund.status == 'COMPLETED':
        raise PorasunaException(
            code="CANNOT_DELETE_COMPLETED_REFUND",
            message="সম্পন্ন হওয়া রিফান্ড রেকর্ড মুছে ফেলা যাবে না।",
            status=400,
        )
    ref_id = refund.gateway_refund_id
    refund.delete()
    return build_success_envelope({"message": f"রিফান্ড {ref_id} সফলভাবে মুছে ফেলা হয়েছে।"}, request=request)


@router.get("/admin/coupon-usages", summary="Admin list coupon usages")
def admin_list_coupon_usages_endpoint(
    request,
    search: Optional[str] = None,
    coupon: Optional[str] = None,
    page: int = 1,
    page_size: int = 100,
):
    check_capability(request, "orders.view_order_details")
    qs = CouponUsage.objects.select_related('coupon', 'user', 'order').all().order_by('-used_at')

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(coupon__code__icontains=search) |
            models.Q(user__email__icontains=search) |
            models.Q(user__phone__icontains=search) |
            models.Q(user__first_name__icontains=search) |
            models.Q(user__last_name__icontains=search) |
            models.Q(order__order_number__icontains=search)
        )

    if coupon and coupon.upper() != "ALL":
        qs = qs.filter(models.Q(coupon__code__iexact=coupon) | models.Q(coupon__id=coupon))

    safe_page = max(1, page)
    safe_page_size = max(1, min(500, page_size))
    total_count = qs.count()
    total_pages = max(1, (total_count + safe_page_size - 1) // safe_page_size)
    offset = (safe_page - 1) * safe_page_size
    page_qs = qs[offset:offset + safe_page_size]

    data = []
    for cu in page_qs:
        data.append({
            "id": str(cu.id),
            "coupon_id": str(cu.coupon.id),
            "coupon_code": cu.coupon.code,
            "user_email": cu.user.email if cu.user else None,
            "user_phone": cu.user.phone if cu.user else None,
            "customer_name": f"{cu.user.first_name} {cu.user.last_name or ''}".strip() if cu.user else "Customer",
            "order_number": cu.order.order_number,
            "order_id": str(cu.order.id),
            "order_payable": float(cu.order.payable_amount),
            "discount_applied": float(cu.discount_applied_amount),
            "used_at": cu.used_at.strftime("%b %d, %Y %I:%M %p"),
        })

    return build_success_envelope(
        data,
        request=request,
        pagination={
            "page": safe_page,
            "page_size": safe_page_size,
            "total": total_count,
            "total_pages": total_pages,
        },
    )


@router.get("/admin/coupon-usages/options", summary="Admin get coupons, users and orders options for coupon usage form")
def admin_coupon_usages_options_endpoint(request):
    check_capability(request, "orders.view_order_details")
    coupons = [
        {
            "id": str(c.id),
            "code": c.code,
            "discount_type": c.discount_type,
            "discount_value": float(c.discount_value),
        }
        for c in Coupon.objects.all().order_by('code')
    ]
    used_order_ids = set(CouponUsage.objects.values_list('order_id', flat=True))
    orders = [
        {
            "id": str(o.id),
            "order_number": o.order_number,
            "user_id": str(o.user.id) if o.user else None,
            "customer_name": f"{o.user.first_name} {o.user.last_name or ''}".strip() if o.user else "Customer",
            "customer_email": o.user.email if o.user else None,
            "discount_amount": float(o.discount_amount),
            "has_coupon_usage": o.id in used_order_ids,
        }
        for o in Order.objects.select_related('user').all().order_by('-created_at')[:80]
    ]
    users = [
        {
            "id": str(u.id),
            "email": u.email,
            "phone": u.phone,
            "name": f"{u.first_name} {u.last_name or ''}".strip(),
        }
        for u in User.objects.filter(is_active=True).order_by('-created_at')[:80]
    ]
    return build_success_envelope({"coupons": coupons, "orders": orders, "users": users}, request=request)


@router.post("/admin/coupon-usages", summary="Admin create coupon usage record")
def admin_create_coupon_usage_endpoint(request, payload: CreateCouponUsageInput):
    check_capability(request, "orders.manage_all")
    coupon = None
    if payload.coupon_id:
        coupon = Coupon.objects.filter(id=payload.coupon_id).first()
    if not coupon and payload.coupon_code:
        coupon = Coupon.objects.filter(code__iexact=payload.coupon_code.strip()).first()
    if not coupon:
        raise NotFoundException(details={"message": "কুপন পাওয়া যায়নি।"})

    order = _find_order(payload.order_id)
    if not order:
        raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

    if CouponUsage.objects.filter(order=order).exists():
        raise PorasunaException(
            code="COUPON_USAGE_EXISTS",
            message=f"অর্ডার {order.order_number}-এ ইতিমধ্যে একটি কুপন ব্যবহার রেকর্ড আছে।",
            status=400,
        )

    user = order.user
    if payload.user_id:
        user = User.objects.filter(id=payload.user_id).first() or user
    elif payload.user_email:
        user = User.objects.filter(email__iexact=payload.user_email.strip()).first() or user

    if not user:
        raise NotFoundException(details={"message": "গ্রাহক পাওয়া যায়নি।"})

    amount = payload.discount_applied_amount if payload.discount_applied_amount is not None else order.discount_amount

    cu = CouponUsage.objects.create(
        coupon=coupon,
        user=user,
        order=order,
        discount_applied_amount=amount
    )

    return build_success_envelope({
        "message": f"কুপন {coupon.code} এর ব্যবহার হিস্ট্রি সফলভাবে সংরক্ষিত হয়েছে।",
        "id": str(cu.id),
        "coupon_code": coupon.code,
        "order_number": order.order_number,
        "discount_applied": float(cu.discount_applied_amount),
    }, request=request)


@router.delete("/admin/coupon-usages/{usage_id}", summary="Admin delete coupon usage record")
def admin_delete_coupon_usage_endpoint(request, usage_id: str):
    check_capability(request, "orders.manage_all")
    cu = CouponUsage.objects.filter(id=usage_id).first()
    if not cu:
        raise NotFoundException(details={"message": "কুপন ব্যবহারের রেকর্ড পাওয়া যায়নি।"})
    code = cu.coupon.code
    cu.delete()
    return build_success_envelope({"message": f"কুপন {code} এর ব্যবহারের রেকর্ড মুছে ফেলা হয়েছে।"}, request=request)


@router.get("/admin/order-items", summary="Admin list order items")
def admin_list_order_items_endpoint(
    request,
    search: Optional[str] = None,
    status: Optional[str] = None
):
    check_capability(request, "orders.view_order_details")
    qs = OrderItem.objects.select_related('order__user', 'ebook').all().order_by('-created_at')

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(order__order_number__icontains=search) |
            models.Q(ebook__title__icontains=search) |
            models.Q(order__user__email__icontains=search) |
            models.Q(order__user__phone__icontains=search) |
            models.Q(order__user__first_name__icontains=search) |
            models.Q(order__user__last_name__icontains=search)
        )

    if status and status.upper() != "ALL":
        qs = qs.filter(order__order_status=status.upper())

    data = []
    for oi in qs:
        u = oi.order.user
        data.append({
            "id": str(oi.id),
            "order_id": str(oi.order.id),
            "order_number": oi.order.order_number,
            "order_status": oi.order.order_status,
            "customer_name": f"{u.first_name} {u.last_name or ''}".strip() if u else "Customer",
            "customer_email": u.email if u else None,
            "customer_phone": u.phone if u else None,
            "ebook_id": str(oi.ebook.id),
            "ebook_title": oi.ebook.title,
            "unit_price": float(oi.unit_price),
            "final_price": float(oi.final_price),
            "discount_amount": float(oi.unit_price - oi.final_price),
            "created_at": oi.created_at.strftime("%b %d, %Y %I:%M %p"),
        })

    return build_success_envelope(data, request=request)


@router.get("/admin/order-items/options", summary="Admin get orders and ebooks options for order item form")
def admin_order_items_options_endpoint(request):
    check_capability(request, "orders.view_order_details")
    orders = [
        {
            "id": str(o.id),
            "order_number": o.order_number,
            "order_status": o.order_status,
            "customer_name": f"{o.user.first_name} {o.user.last_name or ''}".strip() if o.user else "Customer",
        }
        for o in Order.objects.select_related('user').all().order_by('-created_at')[:100]
    ]
    ebooks = [
        {
            "id": str(e.id),
            "title": e.title,
            "status": e.status,
            "regular_price": float(e.regular_price),
            "price": float(e.price),
        }
        for e in EBook.objects.all().order_by('title')
    ]
    return build_success_envelope({"orders": orders, "ebooks": ebooks}, request=request)


def _sync_order_totals(order: Order):
    items = list(order.items.all())
    subtotal = sum((i.unit_price for i in items), Decimal("0.00"))
    final_sum = sum((i.final_price for i in items), Decimal("0.00"))
    discount = max(Decimal("0.00"), subtotal - final_sum).quantize(Decimal("0.01"))
    order.subtotal_amount = subtotal
    order.discount_amount = discount
    order.payable_amount = final_sum
    order.save(update_fields=['subtotal_amount', 'discount_amount', 'payable_amount'])


@router.post("/admin/order-items", summary="Admin create order item")
def admin_create_order_item_endpoint(request, payload: CreateOrderItemInput):
    check_capability(request, "orders.manage_all")
    order_ref = _find_order(payload.order_id)
    if not order_ref:
        raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

    ebook = EBook.objects.filter(id=payload.ebook_id).first()
    if not ebook:
        raise NotFoundException(details={"message": "ই-বুক পাওয়া যায়নি।"})

    with transaction.atomic():
        order = Order.objects.select_for_update().get(id=order_ref.id)
        if order.order_status != 'PENDING':
            raise PorasunaException(
                code="ORDER_IMMUTABLE",
                message=f"'{order.order_status}' অবস্থার অর্ডারে নতুন আইটেম যুক্ত করা যাবে না।",
                status=400,
            )

        if OrderItem.objects.filter(order=order, ebook=ebook).exists():
            raise PorasunaException(
                code="ORDER_ITEM_EXISTS",
                message=f"'{ebook.title}' ইতিমধ্যেই অর্ডার {order.order_number}-এ যুক্ত রয়েছে।",
                status=400,
            )

        unit_p = payload.unit_price if payload.unit_price is not None else ebook.regular_price
        final_p = payload.final_price if payload.final_price is not None else ebook.price

        item = OrderItem.objects.create(
            order=order,
            ebook=ebook,
            unit_price=unit_p,
            final_price=final_p
        )

        if payload.recalculate_order:
            _sync_order_totals(order)

    return build_success_envelope({
        "message": f"অর্ডার {order.order_number}-এ '{ebook.title}' সফলভাবে যুক্ত হয়েছে।",
        "id": str(item.id),
        "order_number": order.order_number,
        "ebook_title": ebook.title,
    }, request=request)


@router.patch("/admin/order-items/{item_id}", summary="Admin update order item prices")
def admin_update_order_item_endpoint(request, item_id: str, payload: UpdateOrderItemInput):
    check_capability(request, "orders.manage_all")
    with transaction.atomic():
        item = OrderItem.objects.select_for_update().select_related('order', 'ebook').filter(id=item_id).first()
        if not item:
            raise NotFoundException(details={"message": "অর্ডার আইটেম পাওয়া যায়নি।"})
        order = Order.objects.select_for_update().get(id=item.order_id)
        if order.order_status != 'PENDING':
            raise PorasunaException(
                code="ORDER_IMMUTABLE",
                message=f"'{order.order_status}' অবস্থার অর্ডারের আইটেম মূল্য পরিবর্তন করা যাবে না।",
                status=400,
            )
        if payload.unit_price is not None:
            item.unit_price = payload.unit_price
        if payload.final_price is not None:
            item.final_price = payload.final_price
        item.save()
        if payload.recalculate_order:
            _sync_order_totals(order)
    return build_success_envelope({"message": f"'{item.ebook.title}' এর মূল্য আপডেট হয়েছে।"}, request=request)


@router.delete("/admin/order-items/{item_id}", summary="Admin delete order item")
def admin_delete_order_item_endpoint(request, item_id: str):
    check_capability(request, "orders.manage_all")
    with transaction.atomic():
        item = OrderItem.objects.select_for_update().select_related('order', 'ebook').filter(id=item_id).first()
        if not item:
            raise NotFoundException(details={"message": "অর্ডার আইটেম পাওয়া যায়নি।"})
        order = Order.objects.select_for_update().get(id=item.order_id)
        if order.order_status != 'PENDING':
            raise PorasunaException(
                code="ORDER_IMMUTABLE",
                message=f"'{order.order_status}' অবস্থার অর্ডারের আইটেম মুছে ফেলা যাবে না।",
                status=400,
            )
        title = item.ebook.title
        item.delete()
        _sync_order_totals(order)
    return build_success_envelope({"message": f"'{title}' অর্ডার আইটেমটি সফলভাবে মুছে ফেলা হয়েছে।"}, request=request)


@router.get("/admin/coupon-reservations", summary="Admin list coupon reservations")
def admin_list_coupon_reservations_endpoint(request, search: Optional[str] = None):
    check_capability(request, "orders.view_order_details")
    now = timezone.now()
    qs = CouponReservation.objects.select_related('coupon', 'user').all().order_by('-created_at')

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(coupon__code__icontains=search) |
            models.Q(user__email__icontains=search) |
            models.Q(user__phone__icontains=search) |
            models.Q(user__first_name__icontains=search)
        )

    data = []
    for r in qs:
        is_expired = r.reserved_until < now
        rem_sec = max(0, int((r.reserved_until - now).total_seconds())) if not is_expired else 0
        data.append({
            "id": str(r.id),
            "coupon_code": r.coupon.code,
            "user_email": r.user.email if r.user else None,
            "customer_name": f"{r.user.first_name} {r.user.last_name or ''}".strip() if r.user else "Customer",
            "customer_phone": r.user.phone if r.user else None,
            "reserved_until": r.reserved_until.strftime("%b %d, %Y %I:%M %p"),
            "is_expired": is_expired,
            "remaining_seconds": rem_sec,
            "remaining_minutes": round(rem_sec / 60, 1),
            "created_at": r.created_at.strftime("%b %d, %Y %I:%M %p"),
        })

    return build_success_envelope(data, request=request)


@router.post("/admin/coupon-reservations/clear-expired", summary="Admin clear all expired coupon reservations")
def admin_clear_expired_coupon_reservations_endpoint(request):
    check_capability(request, "orders.manage_all")
    now = timezone.now()
    deleted_count, _ = CouponReservation.objects.filter(reserved_until__lt=now).delete()
    return build_success_envelope({
        "message": f"মোট {deleted_count} টি মেয়াদোত্তীর্ণ কুপন স্লট লক সফলভাবে মুক্ত করা হয়েছে।",
        "cleared_count": deleted_count
    }, request=request)


@router.get("/admin/coupon-reservations/options", summary="Admin get coupons and users options for reservation form")
def admin_coupon_reservation_options_endpoint(request):
    check_capability(request, "orders.view_order_details")
    coupons = [
        {
            "id": str(c.id),
            "code": c.code,
            "discount_type": c.discount_type,
            "discount_value": float(c.discount_value),
        }
        for c in Coupon.objects.filter(is_active=True).order_by("code")
    ]
    users = [
        {
            "id": str(u.id),
            "email": u.email,
            "name": f"{u.first_name} {u.last_name or ''}".strip(),
            "phone": u.phone,
        }
        for u in User.objects.filter(is_active=True).order_by("-created_at")[:100]
    ]
    return build_success_envelope({"coupons": coupons, "users": users}, request=request)


@router.post("/admin/coupon-reservations", summary="Admin create coupon reservation lock")
def admin_create_coupon_reservation_endpoint(request, payload: CreateCouponReservationInput):
    check_capability(request, "orders.manage_all")
    coupon = None
    if payload.coupon_id:
        coupon = Coupon.objects.filter(id=payload.coupon_id).first()
    if not coupon and payload.coupon_code:
        coupon = Coupon.objects.filter(code__iexact=payload.coupon_code.strip()).first()
    if not coupon:
        raise NotFoundException(details={"message": "কুপন পাওয়া যায়নি। একটি সঠিক কুপন নির্বাচন করুন বা কোড লিখুন।"})

    user = None
    if payload.user_id:
        user = User.objects.filter(id=payload.user_id).first()
    if not user and payload.user_email:
        ident = payload.user_email.strip()
        user = User.objects.filter(models.Q(email__iexact=ident) | models.Q(phone__iexact=ident)).first()
    if not user:
        raise NotFoundException(details={"message": "গ্রাহক/ইউজার পাওয়া যায়নি। সঠিক ইউজার নির্বাচন করুন বা ইমেইল/ফোন লিখুন।"})

    minutes = payload.duration_minutes or 15
    if minutes <= 0:
        minutes = 15

    reserved_until = timezone.now() + timedelta(minutes=minutes)

    res, created = CouponReservation.objects.update_or_create(
        coupon=coupon,
        user=user,
        defaults={"reserved_until": reserved_until}
    )

    action_word = "যুক্ত" if created else "নবায়ন"
    return build_success_envelope({
        "message": f"কুপন {coupon.code} এর স্লট রিজার্ভেশন সফলভাবে {action_word} হয়েছে ({minutes} মিনিটের জন্য)।",
        "id": str(res.id),
        "coupon_code": coupon.code,
        "user_email": user.email or user.phone,
        "reserved_until": res.reserved_until.strftime("%b %d, %Y %I:%M %p"),
    }, request=request)


@router.post("/admin/coupon-reservations/{reservation_id}/extend", summary="Admin extend a coupon reservation lock")
def admin_extend_coupon_reservation_endpoint(request, reservation_id: str, payload: Optional[ExtendReservationInput] = None):
    check_capability(request, "orders.manage_all")
    res = CouponReservation.objects.select_related('coupon').filter(id=reservation_id).first()
    if not res:
        raise NotFoundException(details={"message": "রিজার্ভেশন পাওয়া যায়নি।"})
    mins = (payload.minutes if payload and payload.minutes > 0 else 15)
    base = max(timezone.now(), res.reserved_until)
    res.reserved_until = base + timedelta(minutes=mins)
    res.save(update_fields=['reserved_until'])
    return build_success_envelope({
        "message": f"কুপন {res.coupon.code} এর লক মেয়াদ আরও {mins} মিনিট বাড়ানো হয়েছে।",
        "reserved_until": res.reserved_until.strftime("%b %d, %Y %I:%M %p"),
    }, request=request)


@router.delete("/admin/coupon-reservations/{reservation_id}", summary="Admin release single coupon reservation")
def admin_release_coupon_reservation_endpoint(request, reservation_id: str):
    check_capability(request, "orders.manage_all")
    res = CouponReservation.objects.filter(id=reservation_id).first()
    if not res:
        raise NotFoundException(details={"message": "রিজার্ভেশন পাওয়া যায়নি।"})
    code = res.coupon.code
    res.delete()
    return build_success_envelope({
        "message": f"কুপন {code} এর স্লট রিজার্ভেশন সফলভাবে মুক্ত করা হয়েছে।"
    }, request=request)


# -----------------------------------------------------------------------------
# 14. Financial & Accounting Reports APIs (Standardized Audit, Config, Exports)
# -----------------------------------------------------------------------------

@router.get("/admin/finance/config", summary="Get configurable gateway fee rates, VAT, and author royalty settings")
def admin_get_finance_config_endpoint(request):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import get_finance_accounting_config

    return build_success_envelope(get_finance_accounting_config(), request=request)


@router.post("/admin/finance/config", summary="Update configurable gateway fee rates, VAT, and author royalty settings")
def admin_save_finance_config_endpoint(request, payload: FinanceAccountingConfigInput):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import save_finance_accounting_config

    updated = save_finance_accounting_config(
        payload.dict(exclude_unset=True),
        actor_user=admin_user,
        request=request,
    )
    return build_success_envelope({
        "message": "ফাইন্যান্স ও অ্যাকাউন্টিং কনফিগারেশন সফলভাবে আপডেট ও অডিট-লগ করা হয়েছে।",
        "config": updated,
    }, request=request)


@router.get("/admin/finance/summary", summary="Admin Financial & Accounting Reports Summary")
def admin_financial_summary_endpoint(
    request,
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import compute_financial_summary

    data = compute_financial_summary(
        period=period or "all",
        start_date=start_date,
        end_date=end_date,
    )
    return build_success_envelope(data, request=request)


@router.get("/admin/finance/products", summary="Paginated product, combo, category & author royalty sales ledger with CSV export")
def admin_finance_products_endpoint(
    request,
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    mode: str = "books",
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import get_paginated_products_report, render_csv_response

    report = get_paginated_products_report(
        period=period or "all",
        start_date=start_date,
        end_date=end_date,
        mode=mode,
        search=search,
        page=page,
        page_size=page_size,
    )
    if (export or "").strip().lower() == "csv":
        all_rows = report["all_filtered_items"]
        m = report["mode"]
        if m == "combos":
            headers = [
                "ক্রমিক (#)", "কম্বো শিরোনাম", "ইউনিক ক্রেতা/পাঠক", "বিক্রিত অর্ডার",
                "রিফান্ড অর্ডার", "গ্রস মূল্য (BDT)", "ছাড় (BDT)", "বিক্রয় রেভিনিউ (BDT)",
                "রিফান্ড (BDT)", "নিট রেভিনিউ (BDT)",
            ]
            rows = [
                [
                    i + 1, c["title"], c.get("unique_buyers", 0), c["units_sold"],
                    c.get("refunded_orders_count", 0), c["gross_amount"], c["discount_amount"],
                    c["revenue"], c.get("refunded_amount", "0.00"), c.get("net_revenue", c["revenue"]),
                ]
                for i, c in enumerate(all_rows)
            ]
        elif m == "categories":
            headers = ["ক্রমিক (#)", "ক্যাটাগরি", "বই সংখ্যা", "বিক্রিত কপি", "গ্রস মূল্য (BDT)", "ছাড় (BDT)", "নিট রেভিনিউ (BDT)", "শেয়ার %"]
            rows = [[i + 1, c["name"], c["books_count"], c["units_sold"], c["gross_amount"], c["discount_amount"], c["revenue"], f"{c['share_percentage']}%"] for i, c in enumerate(all_rows)]
        elif m == "authors":
            headers = ["ক্রমিক (#)", "লেখক", "বই সংখ্যা", "বিক্রিত কপি", "গ্রস মূল্য (BDT)", "নিট রেভিনিউ (BDT)", "রয়্যালটি হার (%)", "প্রদেয় রয়্যালটি (BDT)", "প্ল্যাটফর্ম শেয়ার (BDT)"]
            rows = [[i + 1, a["author_name"], a["books_count"], a["units_sold"], a["gross_amount"], a["revenue"], f"{a['royalty_rate']}%", a["royalty_payable"], a["platform_share"]] for i, a in enumerate(all_rows)]
        else:
            headers = [
                "ক্রমিক (#)", "ই-বুক শিরোনাম", "ক্যাটাগরি", "লেখক", "ইউনিক ক্রেতা/পাঠক",
                "বিক্রিত কপি", "রিফান্ড অর্ডার", "গ্রস মূল্য (BDT)", "ছাড় (BDT)",
                "বিক্রয় রেভিনিউ (BDT)", "রিফান্ড (BDT)", "নিট রেভিনিউ (BDT)",
                "রয়্যালটি %", "রয়্যালটি (BDT)", "প্ল্যাটফর্ম নিট (BDT)",
            ]
            rows = [
                [
                    i + 1, b["title"], b["category_name"], b["author_name"],
                    b.get("unique_buyers", 0), b["units_sold"], b.get("refunded_orders_count", 0),
                    b["gross_amount"], b.get("discount_amount", "0.00"), b["revenue"],
                    b.get("refunded_amount", "0.00"), b.get("net_revenue", b["revenue"]),
                    f"{b['royalty_rate']}%", b["royalty_amount"], b["platform_net_revenue"],
                ]
                for i, b in enumerate(all_rows)
            ]
        return render_csv_response(f"porasuna_finance_products_{m}_{report['period']}", headers, rows)

    report.pop("all_filtered_items", None)
    return build_success_envelope(report, request=request)


@router.get("/admin/finance/products/buyers", summary="Detailed buyer/reader list for a specific book or combo with CSV export")
def admin_finance_product_buyers_endpoint(
    request,
    mode: str,
    item_id: str,
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    search: Optional[str] = None,
    include_refunded: bool = False,
    page: int = 1,
    page_size: int = 25,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import get_product_buyers_report, render_csv_response

    report = get_product_buyers_report(
        mode=mode,
        item_id=item_id,
        period=period or "all",
        start_date=start_date,
        end_date=end_date,
        search=search,
        include_refunded=bool(include_refunded),
        page=page,
        page_size=page_size,
    )
    if (export or "").strip().lower() == "csv":
        all_rows = report["all_filtered_items"]
        headers = [
            "ক্রমিক (#)", "অর্ডার নং", "স্ট্যাটাস", "পাঠকের নাম", "ইমেইল", "মোবাইল নম্বর",
            "গ্রস মূল্য (BDT)", "ছাড় (BDT)", "পরিশোধিত (BDT)", "রিফান্ড (BDT)", "নিট (BDT)",
            "কুপন", "গেটওয়ে", "TrxID", "সেন্ডার নম্বর", "অর্ডারের ধরন", "তারিখ ও সময়",
        ]
        rows = [
            [
                i + 1,
                r["order_number"],
                r["order_status"],
                r["customer_name"],
                r["email"],
                r["phone"],
                r["gross_amount"],
                r["discount_amount"],
                r["paid_amount"],
                r["refunded_amount"],
                r["net_amount"],
                r["coupon_code"],
                r["gateway_label"],
                r["transaction_id"],
                r["sender_phone"],
                f"কম্বো: {r['combo_title']}" if r["is_combo_order"] and r["combo_title"] else ("কম্বো" if r["is_combo_order"] else "একক বই"),
                r["purchased_at_display"],
            ]
            for i, r in enumerate(all_rows)
        ]
        return render_csv_response(f"porasuna_buyers_{report['mode']}_{item_id[:8]}_{report['period']}", headers, rows)

    report.pop("all_filtered_items", None)
    return build_success_envelope(report, request=request)


@router.get("/admin/finance/coupons", summary="Paginated coupon impact & ROI audit ledger with CSV export")
def admin_finance_coupons_endpoint(
    request,
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    view: str = "used",
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import get_paginated_coupons_report, render_csv_response

    report = get_paginated_coupons_report(
        period=period or "all",
        start_date=start_date,
        end_date=end_date,
        view=view,
        search=search,
        page=page,
        page_size=page_size,
    )
    if (export or "").strip().lower() == "csv":
        all_rows = report["all_filtered_items"]
        headers = [
            "কুপন কোড", "ধরন", "মান", "সর্বোচ্চ ক্যাপ", "স্ট্যাটাস",
            "মোট ব্যবহার/সীমা", "রিজার্ভেশন লক", "পিরিয়ড ব্যবহার",
            "মোট ছাড় (BDT)", "অর্জিত রেভিনিউ (BDT)", "ROI অনুপাত",
        ]
        rows = [
            [
                c["code"], c["discount_type"], c["discount_value"],
                c["max_discount_cap"] or "Unlimited", c["validity_status"],
                f"{c['lifetime_used']}/{c['usage_limit_total'] or 'Unlimited'}",
                c["active_reservations"], c["times_used"],
                c["total_discount"], c["attributed_revenue"], f"{c['roi_ratio']}x",
            ]
            for c in all_rows
        ]
        return render_csv_response(f"porasuna_finance_coupons_{report['view']}_{report['period']}", headers, rows)

    report.pop("all_filtered_items", None)
    return build_success_envelope(report, request=request)


@router.get("/admin/finance/refunds", summary="Paginated refund audit ledger with CSV export")
def admin_finance_refunds_endpoint(
    request,
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import get_paginated_refunds_report, render_csv_response

    report = get_paginated_refunds_report(
        period=period or "all",
        start_date=start_date,
        end_date=end_date,
        status=status,
        search=search,
        page=page,
        page_size=page_size,
    )
    if (export or "").strip().lower() == "csv":
        all_rows = report["all_filtered_items"]
        headers = [
            "অর্ডার নম্বর", "রিফান্ড আইডি", "ধরন", "গেটওয়ে",
            "স্ট্যাটাস", "পরিমাণ (BDT)", "মূল অর্ডার মূল্য (BDT)",
            "অনুমোদনকারী", "কারণ", "তারিখ ও সময়",
        ]
        rows = [
            [
                r["order_number"], r["gateway_refund_id"],
                "Partial" if r["is_partial"] else "Full", r["gateway_name"],
                r["status"], r["amount"], r["order_payable"],
                r["approved_by"], r["reason"], r["created_at"],
            ]
            for r in all_rows
        ]
        return render_csv_response(f"porasuna_finance_refunds_{report['period']}", headers, rows)

    report.pop("all_filtered_items", None)
    return build_success_envelope(report, request=request)


@router.get("/admin/finance/gateways", summary="Paginated gateway reconciliation & transaction ledger with CSV export")
def admin_finance_gateways_endpoint(
    request,
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    gateway: Optional[str] = None,
    account_type: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import get_paginated_gateways_report, render_csv_response

    report = get_paginated_gateways_report(
        period=period or "all",
        start_date=start_date,
        end_date=end_date,
        gateway=gateway,
        account_type=account_type,
        status=status,
        search=search,
        page=page,
        page_size=page_size,
    )
    if (export or "").strip().lower() == "csv":
        all_rows = report["all_filtered_items"]
        headers = [
            "Payment ID", "অর্ডার নম্বর", "গেটওয়ে", "অ্যাকাউন্ট ধরন", "রিসিভিং নম্বর", "রশিদ নম্বর",
            "TrxID", "প্রেরক নম্বর", "গ্রাহক", "পরিমাণ (BDT)", "স্ট্যাটাস", "তারিখ ও সময়",
        ]
        rows = [
            [
                t["payment_id"], t["order_number"], t["gateway_name"],
                (t.get("account_type") or "-").title(), t.get("receiving_account_number") or "-",
                t.get("receipt_number") or "-",
                t["transaction_id"], t["sender_phone"], t["customer_name"],
                t["amount"], t["status"], t["created_at"],
            ]
            for t in all_rows
        ]
        return render_csv_response(f"porasuna_finance_gateways_{report['period']}", headers, rows)

    report.pop("all_filtered_items", None)
    return build_success_envelope(report, request=request)


@router.get("/admin/finance/statements", summary="Paginated revenue trend, monthly VAT closing statements & tax invoice ledger with CSV export")
def admin_finance_statements_endpoint(
    request,
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    view: str = "trend",
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import get_paginated_statements_report, render_csv_response

    report = get_paginated_statements_report(
        period=period or "all",
        start_date=start_date,
        end_date=end_date,
        view=view,
        search=search,
        page=page,
        page_size=page_size,
    )
    if (export or "").strip().lower() == "csv":
        all_rows = report["all_filtered_items"]
        v = report["view"]
        if v == "monthly_closing":
            headers = [
                "মাস", "সম্পন্ন অর্ডার", "ইস্যুকৃত ইনভয়েস", "ইনভয়েস ঘাটতি",
                "গ্রস সেলস (BDT)", "ছাড় (BDT)", "সংগৃহীত ক্যাশ (BDT)",
                "রিফান্ড (BDT)", "নিট রেভিনিউ (BDT)", "ট্যাক্সযোগ্য বিক্রয় (BDT)",
                "ভ্যাট / ট্যাক্স (BDT)", "গেটওয়ে ফি (BDT)", "Ad Spend (BDT)",
                "অপারেটিং নিট প্রফিট (BDT)", "অডিট স্ট্যাটাস",
            ]
            rows = [
                [
                    m["month_label"], m["completed_orders_count"], m["invoiced_orders_count"],
                    m["missing_invoice_count"], m["gross_sales"], m["total_discounts"],
                    m["collected_cash"], m["refunded_amount"], m["net_revenue"],
                    m["taxable_sales"], m["vat_amount"], m["gateway_fee_amount"],
                    m["ad_spend"], m["operating_net_profit"], m["reconciliation_status"],
                ]
                for m in all_rows
            ]
        elif v == "invoices":
            headers = [
                "অর্ডার নম্বর", "ট্যাক্স ইনভয়েস", "গ্রাহক", "যোগাযোগ",
                "গেটওয়ে", "TrxID", "মূল মূল্য (BDT)", "ছাড় (BDT)", "পরিশোধিত (BDT)", "সময়",
            ]
            rows = [
                [
                    o["order_number"], o.get("invoice_number") or "N/A",
                    o["customer_name"], o["customer_contact"], o["gateway_name"],
                    o.get("transaction_id") or "-", o["subtotal_amount"],
                    o["discount_amount"], o["payable_amount"], o["settled_at"],
                ]
                for o in all_rows
            ]
        else:
            headers = [
                "তারিখ / মাস", "সম্পন্ন অর্ডার", "গ্রস সেলস (BDT)", "ছাড় (BDT)",
                "নিট সেলস (BDT)", "সংগৃহীত ক্যাশ (BDT)", "রিফান্ড (BDT)", "নিট রেভিনিউ (BDT)",
            ]
            rows = [
                [
                    r["display_date"], r["orders_count"], r["gross_sales"],
                    r["discount_amount"], r["net_sales"], r["collected"],
                    r["refunded_amount"], r["net_revenue"],
                ]
                for r in all_rows
            ]
        return render_csv_response(f"porasuna_finance_{v}_{report['period']}", headers, rows)

    report.pop("all_filtered_items", None)
    return build_success_envelope(report, request=request)


@router.get("/admin/finance/receiving-accounts", summary="Receiving number-wise historical collection report with CSV & Excel (.xlsx) export")
def admin_finance_receiving_accounts_endpoint(
    request,
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    method: Optional[str] = "all",
    account_type: Optional[str] = "all",
    receiving_account_id: Optional[str] = None,
    receiving_number: Optional[str] = None,
    status: Optional[str] = "ALL",
    search: Optional[str] = None,
    granularity: Optional[str] = "daily",
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import (
        compute_receiving_number_collections,
        render_csv_response,
    )
    from apps.commerce.xlsx_export import render_xlsx_response

    report = compute_receiving_number_collections(
        period=period or "all",
        start_date=start_date,
        end_date=end_date,
        method=method or "all",
        account_type=account_type or "all",
        receiving_account_id=receiving_account_id,
        receiving_number=receiving_number,
        status=status or "ALL",
        search=search,
        granularity=granularity or "daily",
    )

    exp = (export or "").strip().lower()
    if exp in ("csv", "xlsx"):
        acc_headers = [
            "Payment Method", "Account Type", "Receiving Number", "Label", "Status",
            "Total Tx", "Submitted (BDT)", "Approved Collection (BDT)",
            "Pending (BDT)", "Rejected (BDT)", "Refunded (BDT)", "Net Collection (BDT)",
            "First Transaction", "Last Transaction", "Activated At", "Deactivated At",
        ]
        acc_rows = [
            [
                r["method"],
                r.get("account_type_label") or ("Merchant" if r.get("account_type") == "merchant" else "Personal"),
                r["account_number"],
                r["label"],
                "Active" if r["is_active"] else "Historical",
                r["total_transactions"],
                float(r["total_submitted_amount"]),
                float(r["approved_collection"]),
                float(r["pending_amount"]),
                float(r["rejected_amount"]),
                float(r["refunded_amount"]),
                float(r["net_collection"]),
                r["first_transaction_at"] or "-",
                r["last_transaction_at"] or "-",
                r["activated_at"] or "-",
                r["deactivated_at"] or "-",
            ]
            for r in report["accounts"]
        ]
        s = report["summary"]
        totals_row = [
            "TOTAL",
            report.get("account_type", "all").title(),
            f"{s['total_historical_accounts']} accounts",
            "",
            f"{s['active_accounts_count']} active",
            s["total_transactions"],
            float(s["total_submitted_amount"]),
            float(s["combined_approved_collection"]),
            float(s["total_pending_amount"]),
            float(s["total_rejected_amount"]),
            float(s["total_refunded_amount"]),
            float(s["combined_net_collection"]),
            "", "", "", "",
        ]
        date_range_label = (
            f"{report['start_date']} to {report['end_date']}"
            if report.get("start_date") or report.get("end_date")
            else "All Time"
        )
        file_slug = f"porasuna_receiving_numbers_{report['method'].lower()}_{report.get('account_type', 'all')}_{report['period']}"
        if exp == "csv":
            csv_rows = acc_rows + [totals_row]
            return render_csv_response(file_slug, acc_headers, csv_rows)

        date_headers = [
            "Period", "Transactions",
            "Personal bKash (BDT)", "Merchant bKash (BDT)", "bKash Combined (BDT)",
            "Personal Nagad (BDT)", "Merchant Nagad (BDT)", "Nagad Combined (BDT)",
            "Total Approved (BDT)", "Pending (BDT)", "Rejected (BDT)", "Refunded (BDT)", "Net Collection (BDT)",
        ]
        date_rows = [
            [
                d["label"],
                d["transactions_count"],
                float(d.get("personal_bkash_approved", "0.00")),
                float(d.get("merchant_bkash_approved", "0.00")),
                float(d["bkash_approved"]),
                float(d.get("personal_nagad_approved", "0.00")),
                float(d.get("merchant_nagad_approved", "0.00")),
                float(d["nagad_approved"]),
                float(d["approved_amount"]),
                float(d["pending_amount"]),
                float(d["rejected_amount"]),
                float(d["refunded_amount"]),
                float(d["net_collection"]),
            ]
            for d in report["date_breakdown"]
        ]
        return render_xlsx_response(
            file_slug,
            [
                {
                    "name": "Receiving Numbers",
                    "title": "PORASUNA - Personal & Merchant Receiving Number Collection Report",
                    "subtitle": f"Method: {report['method']} | Type: {report.get('account_type', 'all').title()} | Period: {date_range_label} | Status: {report['status']}",
                    "headers": acc_headers,
                    "rows": acc_rows,
                    "totals_row": totals_row,
                },
                {
                    "name": "Date Summary",
                    "title": f"Date-Wise Collection ({report['granularity'].title()})",
                    "subtitle": f"Period: {date_range_label} | Personal & Merchant Breakdown",
                    "headers": date_headers,
                    "rows": date_rows,
                    "totals_row": None,
                },
            ],
        )

    return build_success_envelope(report, request=request)


@router.get("/admin/finance/receiving-accounts/{account_id}/transactions", summary="Detailed transactions received on a specific historical receiving number")
def admin_finance_receiving_account_transactions_endpoint(
    request,
    account_id: str,
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status: Optional[str] = "ALL",
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.finance import (
        get_receiving_account_transactions,
        render_csv_response,
    )
    from apps.commerce.xlsx_export import render_xlsx_response

    report = get_receiving_account_transactions(
        account_id=account_id,
        period=period or "all",
        start_date=start_date,
        end_date=end_date,
        status=status or "ALL",
        search=search,
        page=page,
        page_size=page_size,
    )

    exp = (export or "").strip().lower()
    if exp in ("csv", "xlsx"):
        all_rows = report["all_filtered_items"]
        headers = [
            "TrxID", "Receipt Number", "Sender Mobile", "Student Name", "Student Contact", "Student ID",
            "Method", "Account Type", "Receiving Number", "Order Number", "Package / E-Book",
            "Amount (BDT)", "Refunded (BDT)", "Net (BDT)", "Submitted At", "Verified At", "Status",
        ]
        rows = [
            [
                r["transaction_id"],
                r.get("receipt_number") or "-",
                r["sender_phone"],
                r["student_name"],
                r["student_contact"],
                r["student_id"] or "-",
                r["method"],
                r.get("account_type_label") or ("Merchant" if r.get("account_type") == "merchant" else "Personal"),
                r["receiving_account_number"],
                r["order_number"],
                r["package_name"],
                float(r["amount"]),
                float(r["refunded_amount"]),
                float(r["net_amount"]),
                r["submitted_at"] or "-",
                r["verified_at"] or "-",
                r["status"],
            ]
            for r in all_rows
        ]
        t = report["totals"]
        totals_row = [
            "TOTAL",
            "",
            "",
            f"{t['total_transactions']} transactions",
            "", "",
            report["account"]["method"],
            report["account"].get("account_type_label") or "Personal",
            report["account"]["account_number"],
            "", "",
            float(t["approved_collection"]),
            float(t["refunded_amount"]),
            float(t["net_collection"]),
            "", "", "",
        ]
        fname = f"porasuna_account_{report['account']['account_number']}_{report['period']}"
        if exp == "csv":
            return render_csv_response(fname, headers, rows + [totals_row])
        return render_xlsx_response(
            fname,
            [
                {
                    "name": report["account"]["account_number"][:31],
                    "title": f"Receiving Account Transactions: {report['account'].get('method_label') or report['account']['method']} ({report['account']['account_number']})",
                    "subtitle": f"Approved: BDT {t['approved_collection']} | Pending: BDT {t['pending_amount']} | Rejected: BDT {t['rejected_amount']} | Refunded: BDT {t['refunded_amount']} | Net: BDT {t['net_collection']}",
                    "headers": headers,
                    "rows": rows,
                    "totals_row": totals_row,
                }
            ],
        )

    report.pop("all_filtered_items", None)
    return build_success_envelope(report, request=request)


from apps.commerce.commission_api import register_commission_routes
register_commission_routes(router)


# -----------------------------------------------------------------------------
# Phase 3: Double-Entry Ledger, Period Closing & Automated Reconciliation API
# -----------------------------------------------------------------------------

class AdminJournalLineIn(Schema):
    account_code: str
    debit: float = 0.0
    credit: float = 0.0
    memo: str = ""
    party_id: Optional[str] = None


class AdminJournalAdjustIn(Schema):
    entry_date: str
    description: str
    lines: List[AdminJournalLineIn]
    allow_closed_adjustment: bool = True


class AdminCreateAccountIn(Schema):
    code: str
    name: str
    account_type: str
    normal_balance: Optional[str] = None
    account_scope: str = "GL"
    party_category: str = ""
    parent_code: Optional[str] = None
    description: str = ""


class AdminUpdateAccountIn(Schema):
    name: Optional[str] = None
    parent_code: Optional[str] = None
    clear_parent: bool = False
    account_scope: Optional[str] = None
    party_category: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None


class AdminCreatePartyIn(Schema):
    party_code: Optional[str] = None
    full_name: str
    category: str
    contact_number: str = ""
    email: str = ""
    address: str = ""
    reference_number: str = ""
    status: str = "ACTIVE"
    control_account_code: Optional[str] = None
    opening_balance: float = 0.0
    opening_balance_type: Optional[str] = None
    opening_balance_date: Optional[str] = None
    notes: str = ""


class AdminUpdatePartyIn(Schema):
    full_name: Optional[str] = None
    category: Optional[str] = None
    contact_number: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    reference_number: Optional[str] = None
    status: Optional[str] = None
    control_account_code: Optional[str] = None
    notes: Optional[str] = None


class AdminPeriodCloseIn(Schema):
    target_status: str = "CLOSED"
    notes: str = ""


class AdminResolveSettlementRowIn(Schema):
    notes: str = ""


@router.get("/admin/finance/accounts", summary="Chart of Accounts with cumulative debit/credit balances")
def admin_finance_accounts_endpoint(request):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.accounting import compute_trial_balance

    tb = compute_trial_balance()
    return build_success_envelope(tb, request=request)


@router.get("/admin/finance/trial-balance", summary="Double-entry Trial Balance by financial period or date range")
def admin_finance_trial_balance_endpoint(
    request,
    period_key: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.accounting import compute_trial_balance

    tb = compute_trial_balance(period_key=period_key, start_date=start_date, end_date=end_date)
    return build_success_envelope(tb, request=request)


@router.get("/admin/finance/journal", summary="Paginated Double-Entry General Ledger Journal Entries with CSV export")
def admin_finance_journal_endpoint(
    request,
    period_key: Optional[str] = None,
    source_type: Optional[str] = None,
    account_code: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.accounting import list_journal_entries
    from apps.commerce.finance import render_csv_response

    if (export or "").strip().lower() == "csv":
        full_data = list_journal_entries(
            period_key=period_key,
            source_type=source_type,
            account_code=account_code,
            search=search,
            export_all=True,
        )
        headers = ["Entry No", "Date", "Period", "Source Type", "Order", "Description", "Account", "Debit", "Credit"]
        rows = []
        for entry in full_data["items"]:
            for ln in entry["lines"]:
                rows.append([
                    entry["entry_number"],
                    entry["entry_date"],
                    entry["period_key"],
                    entry["source_type"],
                    entry["order_number"] or "-",
                    entry["description"],
                    f"{ln['account_code']} - {ln['account_name']}",
                    ln["debit"],
                    ln["credit"],
                ])
        return render_csv_response(f"porasuna_general_ledger_{period_key or 'all'}", headers, rows)

    data = list_journal_entries(
        period_key=period_key,
        source_type=source_type,
        account_code=account_code,
        search=search,
        page=page,
        page_size=page_size,
    )
    return build_success_envelope(data, request=request)


@router.post("/admin/finance/journal/adjust", summary="Post a balanced manual adjusting journal entry")
def admin_finance_journal_adjust_endpoint(request, payload: AdminJournalAdjustIn):
    from datetime import datetime as _dt
    from apps.commerce.accounting import post_journal_entry

    admin_user = check_capability(request, "finance.view_and_refund")
    try:
        entry_dt = _dt.strptime((payload.entry_date or "").strip(), "%Y-%m-%d").date()
    except ValueError:
        raise PorasunaException(code="INVALID_ENTRY_DATE", message="তারিখ অবশ্যই YYYY-MM-DD ফরম্যাটে হতে হবে।", status=400)

    desc = (payload.description or "").strip()
    if len(desc) < 4:
        raise PorasunaException(code="DESCRIPTION_REQUIRED", message="জার্নাল সমন্বয়ের বিবরণ লেখা আবশ্যক।", status=400)

    from apps.commerce.accounting import ensure_default_chart_of_accounts
    accounts_map = ensure_default_chart_of_accounts()
    for ln in payload.lines:
        acc_obj = accounts_map.get((ln.account_code or "").strip())
        if acc_obj and acc_obj.account_scope in ("CONTROL", "SUB_LEDGER") and acc_obj.party_category and not ln.party_id:
            raise PorasunaException(
                code="PARTY_REQUIRED_FOR_CONTROL_ACCOUNT",
                message=f"অ্যাকাউন্ট {acc_obj.code} ({acc_obj.name})-এ লেনদেনের জন্য সংশ্লিষ্ট পার্টি (Student/Partner/Party) নির্বাচন করা আবশ্যক।",
                status=400,
            )

    entry = post_journal_entry(
        entry_date=entry_dt,
        source_type="ADJUSTMENT",
        source_id=f"ADJ-{uuid.uuid4().hex[:8].upper()}",
        idempotency_key=f"MANUAL_ADJ:{uuid.uuid4().hex}",
        description=desc,
        lines=[ln.dict() for ln in payload.lines],
        is_adjusting=True,
        allow_closed_adjustment=bool(payload.allow_closed_adjustment),
        posted_by=admin_user,
    )
    if not entry:
        raise PorasunaException(code="EMPTY_JOURNAL", message="অন্তত দুটি ভারসাম্যপূর্ণ ডেবিট/ক্রেডিট লাইন প্রয়োজন।", status=400)

    AuditLog.objects.create(
        actor_user=admin_user,
        action="MANUAL_JOURNAL_POSTED",
        resource_type="JournalEntry",
        resource_id=str(entry.id),
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
        payload={"entry_number": entry.entry_number, "entry_date": entry_dt.isoformat(), "description": desc},
    )
    return build_success_envelope({"entry_number": entry.entry_number, "id": str(entry.id)}, request=request)


@router.get("/admin/finance/periods", summary="List monthly Financial Periods and closing snapshots")
def admin_finance_periods_endpoint(request):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.accounting import list_financial_periods

    return build_success_envelope({"periods": list_financial_periods()}, request=request)


@router.post("/admin/finance/periods/{period_key}/close", summary="Close or lock a YYYY-MM financial period")
def admin_finance_period_close_endpoint(request, period_key: str, payload: AdminPeriodCloseIn):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.accounting import close_financial_period

    res = close_financial_period(
        period_key=period_key,
        actor=admin_user,
        target_status=payload.target_status,
        notes=payload.notes,
        request=request,
    )
    return build_success_envelope(res, request=request)


@router.post("/admin/finance/ledger/backfill", summary="Idempotently backfill historical transactions into Double-Entry General Ledger")
def admin_finance_ledger_backfill_endpoint(request):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.accounting import backfill_historical_ledger

    stats = backfill_historical_ledger()
    AuditLog.objects.create(
        actor_user=admin_user,
        action="LEDGER_BACKFILL_EXECUTED",
        resource_type="JournalEntry",
        resource_id="backfill",
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
        payload=stats,
    )
    return build_success_envelope(stats, request=request)


@router.post("/admin/finance/reconciliation/import", summary="Import gateway settlement CSV for automated reconciliation")
def admin_finance_reconciliation_import_endpoint(
    request,
    gateway: str = Form(...),
    statement_date: str = Form(...),
    fee_tolerance: str = Form("1.00"),
    file: UploadedFile = File(...),
):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.reconciliation import import_settlement_csv

    MAX_RECON_CSV_BYTES = 5 * 1024 * 1024  # 5 MB upload cap
    declared_size = getattr(file, "size", None)
    if declared_size is not None and int(declared_size) > MAX_RECON_CSV_BYTES:
        raise PorasunaException(
            code="CSV_TOO_LARGE",
            message="সেটেলমেন্ট CSV ফাইলের আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে।",
            status=400,
        )

    if hasattr(file, "chunks"):
        chunks: List[bytes] = []
        total_read = 0
        for chunk in file.chunks():
            total_read += len(chunk)
            if total_read > MAX_RECON_CSV_BYTES:
                raise PorasunaException(
                    code="CSV_TOO_LARGE",
                    message="সেটেলমেন্ট CSV ফাইলের আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে।",
                    status=400,
                )
            chunks.append(chunk)
        raw_bytes = b"".join(chunks)
    else:
        raw_bytes = file.read(MAX_RECON_CSV_BYTES + 1)
        if len(raw_bytes) > MAX_RECON_CSV_BYTES:
            raise PorasunaException(
                code="CSV_TOO_LARGE",
                message="সেটেলমেন্ট CSV ফাইলের আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে।",
                status=400,
            )
    try:
        tol = Decimal(str(fee_tolerance or "1.00"))
    except Exception:
        tol = Decimal("1.00")

    detail = import_settlement_csv(
        gateway=gateway,
        statement_date_str=statement_date,
        raw_content=raw_bytes,
        filename=getattr(file, "name", "settlement.csv"),
        actor=admin_user,
        request=request,
        fee_tolerance=tol,
    )
    return build_success_envelope(detail, request=request)


@router.get("/admin/finance/reconciliation/batches", summary="List imported gateway settlement reconciliation batches")
def admin_finance_reconciliation_batches_endpoint(
    request,
    gateway: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.reconciliation import list_settlement_batches

    return build_success_envelope(
        list_settlement_batches(gateway=gateway, page=page, page_size=page_size),
        request=request,
    )


@router.get("/admin/finance/reconciliation/batches/{batch_id}", summary="Inspect row-level discrepancies of a settlement batch")
def admin_finance_reconciliation_batch_detail_endpoint(request, batch_id: str):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.reconciliation import get_settlement_batch_detail

    return build_success_envelope(get_settlement_batch_detail(batch_id), request=request)


@router.post("/admin/finance/reconciliation/rows/{row_id}/resolve", summary="Mark a settlement discrepancy row resolved")
def admin_finance_reconciliation_row_resolve_endpoint(
    request,
    row_id: str,
    payload: AdminResolveSettlementRowIn,
):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.reconciliation import resolve_settlement_row

    res = resolve_settlement_row(row_id=row_id, actor=admin_user, notes=payload.notes, request=request)
    return build_success_envelope(res, request=request)


# -----------------------------------------------------------------------------
# Phase 4: Pluggable Gateway Capabilities, Fraud Alerts & Multi-Currency FX API
# -----------------------------------------------------------------------------

class AdminReviewRiskAlertIn(Schema):
    status_target: str
    notes: str = ""


class AdminUpdateFxRatesIn(Schema):
    rates: Dict[str, float]


@router.get("/admin/gateways/capabilities", summary="List pluggable payment gateway adapters and capabilities")
def admin_gateway_capabilities_endpoint(request):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.gateways import gateway_registry

    return build_success_envelope({"gateways": gateway_registry.describe_all()}, request=request)


@router.get("/admin/finance/risk-alerts", summary="List automated fraud and velocity monitoring alerts")
def admin_list_risk_alerts_endpoint(
    request,
    status: Optional[str] = None,
    severity: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.fraud import FraudMonitoringService

    return build_success_envelope(
        FraudMonitoringService.list_risk_alerts(status=status, severity=severity, page=page, page_size=page_size),
        request=request,
    )


@router.post("/admin/finance/risk-alerts/{alert_id}/review", summary="Review and resolve/confirm a fraud risk alert")
def admin_review_risk_alert_endpoint(request, alert_id: str, payload: AdminReviewRiskAlertIn):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.fraud import FraudMonitoringService

    res = FraudMonitoringService.review_risk_alert(
        alert_id,
        status_target=payload.status_target,
        notes=payload.notes,
        actor=admin_user,
        request=request,
    )
    return build_success_envelope(res, request=request)


@router.get("/admin/finance/currency-rates", summary="Get active FX conversion rates relative to BDT base currency")
def admin_get_currency_fx_rates_endpoint(request):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.currency import BASE_CURRENCY, get_currency_fx_rates

    rates = {k: str(v) for k, v in get_currency_fx_rates().items()}
    return build_success_envelope({"base_currency": BASE_CURRENCY, "rates": rates}, request=request)


@router.post("/admin/finance/currency-rates", summary="Update configurable FX rates for multi-currency orders")
def admin_update_currency_fx_rates_endpoint(request, payload: AdminUpdateFxRatesIn):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.currency import CURRENCY_FX_SETTING_ID, BASE_CURRENCY, get_currency_fx_rates
    from apps.core_platform.models import PlatformSetting

    cleaned: Dict[str, str] = {"BDT": "1.000000"}
    for k, v in (payload.rates or {}).items():
        code = str(k or "").strip().upper()[:3]
        if not code or code == BASE_CURRENCY:
            continue
        dec = Decimal(str(v)).quantize(Decimal("0.000001"))
        if dec <= Decimal("0.000000"):
            raise PorasunaException(code="INVALID_FX_RATE", message=f"অবৈধ বিনিময় হার: {code}", status=400)
        cleaned[code] = str(dec)

    PlatformSetting.objects.update_or_create(
        id=CURRENCY_FX_SETTING_ID,
        defaults={"value": cleaned, "is_public": False, "description": "Multi-currency FX rates to BDT"},
    )
    AuditLog.objects.create(
        actor_user=admin_user,
        action="CURRENCY_FX_RATES_UPDATED",
        resource_type="PlatformSetting",
        resource_id=CURRENCY_FX_SETTING_ID,
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", "Admin Dashboard"))[:500],
        payload=cleaned,
    )
    return build_success_envelope({"rates": {k: str(v) for k, v in get_currency_fx_rates().items()}}, request=request)


# -----------------------------------------------------------------------------
# Individual Account Ledger, Account Hierarchy & Party Sub-Ledger Endpoints
# -----------------------------------------------------------------------------

def _export_ledger_statement(
    ledger_data: Dict[str, Any],
    *,
    mode: str,
    exp: str,
):
    from apps.commerce.finance import render_csv_response
    from apps.commerce.pdf_export import render_account_ledger_pdf, render_party_ledger_pdf
    from apps.commerce.xlsx_export import render_xlsx_response

    if exp == "pdf":
        return render_account_ledger_pdf(ledger_data) if mode == "account" else render_party_ledger_pdf(ledger_data)

    summary = ledger_data["summary"]
    txs = ledger_data["transactions"]
    if mode == "account":
        acc = ledger_data["account"]
        fname = f"porasuna-account-ledger-{acc['code']}"
        title = f"Account Ledger: {acc['code']} - {acc['name']}"
        headers = [
            "Date", "Voucher No", "Trx / Ref ID", "Source Type", "Account",
            "Related Account", "Party", "Description", "Debit (BDT)", "Credit (BDT)", "Running Balance", "Side",
        ]
    else:
        p = ledger_data["party"]
        fname = f"porasuna-party-ledger-{p['party_code']}"
        title = f"Party Ledger: {p['party_code']} - {p['full_name']} ({p['category']})"
        headers = [
            "Date", "Voucher No", "Trx / Ref ID", "Source Type", "Account",
            "Related Account", "Party", "Description", "Debit (BDT)", "Credit (BDT)", "Running Balance", "Side",
        ]

    opening_row = [
        "", "OPENING", "", "OPENING_BALANCE", "", "", "",
        "Opening Balance brought forward", "", "",
        summary["opening_balance"], summary["opening_balance_side"],
    ]
    rows = [
        [
            t["transaction_date"],
            t["voucher_number"],
            t["transaction_id"],
            t["source_type"],
            f"{t['account_code']} - {t['account_name']}",
            t["related_account"],
            f"{t['party_code']} ({t['party_name']})" if t.get("party_code") else "-",
            t["description"],
            float(t["debit"]) if exp == "xlsx" else t["debit"],
            float(t["credit"]) if exp == "xlsx" else t["credit"],
            float(t["running_balance"]) if exp == "xlsx" else t["running_balance"],
            t["running_balance_side"],
        ]
        for t in txs
    ]
    closing_row = [
        "", "TOTAL / CLOSING", "", "", "", "", "",
        f"Total Transactions: {summary['transaction_count']}",
        float(summary["total_debit"]) if exp == "xlsx" else summary["total_debit"],
        float(summary["total_credit"]) if exp == "xlsx" else summary["total_credit"],
        float(summary["closing_balance"]) if exp == "xlsx" else summary["closing_balance"],
        summary["closing_balance_side"],
    ]

    if exp == "xlsx":
        return render_xlsx_response(
            fname,
            [
                {
                    "name": "Ledger Statement",
                    "title": title,
                    "subtitle": f"Opening: BDT {summary['opening_balance']} {summary['opening_balance_side']} | Debit: BDT {summary['total_debit']} | Credit: BDT {summary['total_credit']} | Closing: BDT {summary['closing_balance']} {summary['closing_balance_side']}",
                    "headers": headers,
                    "rows": [opening_row] + rows,
                    "totals_row": closing_row,
                }
            ],
        )

    return render_csv_response(fname, headers, [opening_row] + rows + [closing_row])


@router.post("/admin/finance/accounts", summary="Create a new GL, Control, or Child Sub-Ledger account")
def admin_finance_create_account_endpoint(request, payload: AdminCreateAccountIn):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.subledger import create_chart_account

    res = create_chart_account(
        code=payload.code,
        name=payload.name,
        account_type=payload.account_type,
        normal_balance=payload.normal_balance,
        account_scope=payload.account_scope,
        party_category=payload.party_category,
        parent_code=payload.parent_code,
        description=payload.description,
        actor=admin_user,
        request=request,
    )
    return build_success_envelope(res, request=request)


@router.patch("/admin/finance/accounts/{account_code}", summary="Update Chart of Accounts hierarchy/category/metadata")
def admin_finance_update_account_endpoint(request, account_code: str, payload: AdminUpdateAccountIn):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.subledger import update_chart_account

    res = update_chart_account(
        account_code,
        name=payload.name,
        parent_code=payload.parent_code,
        clear_parent=payload.clear_parent,
        account_scope=payload.account_scope,
        party_category=payload.party_category,
        description=payload.description,
        is_active=payload.is_active,
        actor=admin_user,
        request=request,
    )
    return build_success_envelope(res, request=request)


@router.get("/admin/finance/accounts/{account_code}/ledger", summary="Individual Account Ledger statement with running balances & exports")
def admin_finance_account_ledger_endpoint(
    request,
    account_code: str,
    include_children: bool = True,
    date_preset: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    transaction_id: Optional[str] = None,
    voucher_number: Optional[str] = None,
    source_type: Optional[str] = None,
    dc_side: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.subledger import get_account_ledger

    exp = (export or "").strip().lower()
    is_export = exp in ("csv", "xlsx", "pdf")
    data = get_account_ledger(
        account_code,
        include_children=include_children,
        date_preset=date_preset,
        date_from=date_from,
        date_to=date_to,
        transaction_id=transaction_id,
        voucher_number=voucher_number,
        source_type=source_type,
        dc_side=dc_side,
        page=page,
        page_size=page_size,
        export_all=is_export,
    )
    if is_export:
        return _export_ledger_statement(data, mode="account", exp=exp)
    return build_success_envelope(data, request=request)


@router.get("/admin/finance/parties", summary="List & search Party Sub-Ledger profiles with live balances")
def admin_finance_list_parties_endpoint(
    request,
    category: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    control_account_code: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.subledger import list_parties

    data = list_parties(
        category=category,
        status=status,
        search=search,
        control_account_code=control_account_code,
        page=page,
        page_size=page_size,
    )
    return build_success_envelope(data, request=request)


@router.post("/admin/finance/parties", summary="Create a Party Sub-Ledger profile with optional Opening Balance")
def admin_finance_create_party_endpoint(request, payload: AdminCreatePartyIn):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.subledger import create_party

    res = create_party(
        full_name=payload.full_name,
        category=payload.category,
        party_code=payload.party_code,
        contact_number=payload.contact_number,
        email=payload.email,
        address=payload.address,
        reference_number=payload.reference_number,
        status=payload.status,
        control_account_code=payload.control_account_code,
        opening_balance=Decimal(str(payload.opening_balance or 0.0)),
        opening_balance_type=payload.opening_balance_type,
        opening_balance_date=payload.opening_balance_date,
        notes=payload.notes,
        actor=admin_user,
        request=request,
    )
    return build_success_envelope(res, request=request)


@router.patch("/admin/finance/parties/{party_id_or_code}", summary="Update a Party Sub-Ledger profile")
def admin_finance_update_party_endpoint(request, party_id_or_code: str, payload: AdminUpdatePartyIn):
    admin_user = check_capability(request, "finance.view_and_refund")
    from apps.commerce.subledger import update_party

    res = update_party(
        party_id_or_code,
        full_name=payload.full_name,
        category=payload.category,
        contact_number=payload.contact_number,
        email=payload.email,
        address=payload.address,
        reference_number=payload.reference_number,
        status=payload.status,
        notes=payload.notes,
        control_account_code=payload.control_account_code,
        actor=admin_user,
        request=request,
    )
    return build_success_envelope(res, request=request)


@router.get("/admin/finance/parties/{party_id_or_code}/ledger", summary="Individual Party Sub-Ledger statement with running balances & exports")
def admin_finance_party_ledger_endpoint(
    request,
    party_id_or_code: str,
    date_preset: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    transaction_id: Optional[str] = None,
    voucher_number: Optional[str] = None,
    source_type: Optional[str] = None,
    dc_side: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
    export: Optional[str] = None,
):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.subledger import get_party_ledger

    exp = (export or "").strip().lower()
    is_export = exp in ("csv", "xlsx", "pdf")
    data = get_party_ledger(
        party_id_or_code,
        date_preset=date_preset,
        date_from=date_from,
        date_to=date_to,
        transaction_id=transaction_id,
        voucher_number=voucher_number,
        source_type=source_type,
        dc_side=dc_side,
        page=page,
        page_size=page_size,
        export_all=is_export,
    )
    if is_export:
        return _export_ledger_statement(data, mode="party", exp=exp)
    return build_success_envelope(data, request=request)


@router.get("/admin/finance/subledger-reconciliation", summary="Reconcile GL Control Account balances against Party Sub-Ledger totals")
def admin_finance_subledger_reconciliation_endpoint(request):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.subledger import get_subledger_reconciliation

    return build_success_envelope(get_subledger_reconciliation(), request=request)


@router.get("/admin/finance/ledger-search", summary="Quick search across Chart of Accounts & Party Sub-Ledgers")
def admin_finance_ledger_search_endpoint(request, q: str = "", limit: int = 12):
    check_capability(request, "finance.view_and_refund")
    from apps.commerce.subledger import search_accounts_and_parties

    return build_success_envelope(search_accounts_and_parties(q, limit=limit), request=request)




