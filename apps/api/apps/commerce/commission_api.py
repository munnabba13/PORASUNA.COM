# -*- coding: utf-8 -*-
"""
apps/commerce/commission_api.py
Admin Partner Management, Commission Ledger, Adjustments, Payout Settlement,
and Aggregated Reporting + CSV Export endpoints (Phase 3).
"""

import csv
import io
import uuid
from decimal import Decimal
from typing import Optional, List, Dict, Any

from django.db import models, transaction
from django.db.models import Sum, Count, Q
from django.http import HttpResponse
from django.utils import timezone
from ninja import Schema

from apps.core_platform.envelopes import build_success_envelope
from apps.core_platform.exceptions import PorasunaException, NotFoundException
from apps.core_platform.models import AuditLog
from apps.core_platform.network import get_trusted_client_ip
from apps.users_auth.api import check_admin_permission, check_capability, get_auth_user


def _csv_safe(val: Any) -> Any:
    if isinstance(val, str) and val and val[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{val}"
    return val
from apps.users_auth.models import User
from apps.commerce.models import (
    Order,
    OrderItem,
    Coupon,
    CouponUsage,
    ReferralPartner,
    ReferralClick,
    UserReferralAttribution,
    CommissionRecord,
    CommissionAdjustment,
    PartnerPayout,
    PartnerApplication,
)
from apps.commerce.commission_services import CommissionService

VALID_APPLICANT_TYPES = {"TEACHER", "AUTHOR", "INSTITUTION", "YOUTUBER"}
VALID_APP_PAYOUT_METHODS = {"BKASH", "NAGAD", "BANK"}


class AdminPartnerIn(Schema):
    partner_code: str
    display_name: str
    partner_type: str = "TEACHER"
    user_id: Optional[str] = None
    user_identifier: Optional[str] = None
    phone: Optional[str] = ""
    email: Optional[str] = ""
    organization_name: Optional[str] = ""
    default_commission_type: str = "PERCENTAGE"
    default_commission_rate: Decimal = Decimal("10.00")
    commission_on_link_without_coupon: bool = True
    payout_method: str = "BKASH"
    payout_account_details: Optional[Dict[str, Any]] = None
    status: str = "ACTIVE"
    notes: Optional[str] = ""


class AdminPartnerPatchIn(Schema):
    partner_code: Optional[str] = None
    display_name: Optional[str] = None
    partner_type: Optional[str] = None
    user_id: Optional[str] = None
    user_identifier: Optional[str] = None
    clear_user: bool = False
    phone: Optional[str] = None
    email: Optional[str] = None
    organization_name: Optional[str] = None
    default_commission_type: Optional[str] = None
    default_commission_rate: Optional[Decimal] = None
    commission_on_link_without_coupon: Optional[bool] = None
    payout_method: Optional[str] = None
    payout_account_details: Optional[Dict[str, Any]] = None
    status: Optional[str] = None
    notes: Optional[str] = None


class AdminCommissionAdjustIn(Schema):
    adjustment_type: str = "STATUS_CHANGE"  # STATUS_CHANGE, MANUAL_BONUS, MANUAL_DEDUCTION, REFUND_CLAWBACK, CHARGEBACK_CLAWBACK
    amount_delta: Decimal = Decimal("0.00")
    new_status: Optional[str] = None  # APPROVED, REJECTED, PAYABLE, REVERSED
    reason: str


class AdminSettlePayoutIn(Schema):
    partner_id: str
    commission_ids: Optional[List[str]] = None
    payment_method: Optional[str] = None
    account_number: Optional[str] = ""
    transaction_reference: Optional[str] = ""
    notes: Optional[str] = ""


def _resolve_user(user_id: Optional[str], identifier: Optional[str]) -> Optional[User]:
    if user_id:
        u = User.objects.filter(id=user_id).first()
        if not u:
            raise NotFoundException(details={"message": "নির্বাচিত ইউজার অ্যাকাউন্টটি পাওয়া যায়নি।"})
        return u
    if identifier and identifier.strip():
        ident = identifier.strip()
        u = User.objects.filter(Q(email__iexact=ident) | Q(phone__iexact=ident)).first()
        if not u:
            raise NotFoundException(details={"message": f"'{ident}' ইমেইল বা ফোন দিয়ে কোনো নিবন্ধিত ইউজার পাওয়া যায়নি।"})
        return u
    return None


def _get_partner_payable_breakdown(partner: ReferralPartner) -> Dict[str, Any]:
    """
    Computes exact partner ledger totals:
    - paid_total: true cash settled via PartnerPayout (status='PAID')
    - unsettled_adjustments: MANUAL_BONUS/MANUAL_DEDUCTION on APPROVED/PAYABLE records
      plus REFUND_CLAWBACK/CHARGEBACK_CLAWBACK on previously PAID records (previous_status='PAID')
    - payable_balance: max(0, approved_recs_sum + adjustment_net)
    """
    approved_recs_sum = (
        CommissionRecord.objects.filter(
            partner=partner,
            status__in=("APPROVED", "PAYABLE"),
            payout__isnull=True,
        ).aggregate(s=Sum("commission_amount"))["s"]
        or Decimal("0.00")
    )
    unsettled_adjustments = list(
        CommissionAdjustment.objects.filter(
            partner=partner,
            payout__isnull=True,
        ).filter(CommissionService.get_unsettled_adjustments_q())
    )
    adj_net = sum((a.amount_delta for a in unsettled_adjustments), Decimal("0.00"))
    payable_balance = max(Decimal("0.00"), approved_recs_sum + adj_net)
    paid_total = (
        PartnerPayout.objects.filter(partner=partner, status="PAID").aggregate(s=Sum("total_amount"))["s"]
        or Decimal("0.00")
    )
    return {
        "approved_recs_sum": approved_recs_sum,
        "unsettled_adjustments": unsettled_adjustments,
        "adjustment_net": adj_net,
        "payable_balance": payable_balance,
        "paid_total": paid_total,
    }


def _serialize_partner(p: ReferralPartner) -> Dict[str, Any]:
    clicks_count = p.clicks.count()
    users_count = p.attributed_users.count()
    coupons_count = p.coupons.count()
    comms = list(p.commissions.all())
    completed_orders = len([c for c in comms if c.status != "REVERSED"])
    total_sales = sum((c.net_payable_amount for c in comms if c.status != "REVERSED"), Decimal("0.00"))
    pending_comm = sum((c.commission_amount for c in comms if c.status == "PENDING"), Decimal("0.00"))
    reversed_comm = sum((c.commission_amount for c in comms if c.status == "REVERSED"), Decimal("0.00"))
    breakdown = _get_partner_payable_breakdown(p)
    approved_comm = breakdown["payable_balance"]
    paid_comm = breakdown["paid_total"]

    return {
        "id": str(p.id),
        "partner_code": p.partner_code,
        "referral_path": f"/ref/{p.partner_code}",
        "display_name": p.display_name,
        "partner_type": p.partner_type,
        "user_id": str(p.user_id) if p.user_id else None,
        "user_email": p.user.email if p.user else None,
        "user_phone": p.user.phone if p.user else None,
        "is_registered_user": bool(p.user_id),
        "phone": p.phone,
        "email": p.email,
        "organization_name": p.organization_name,
        "default_commission_type": p.default_commission_type,
        "default_commission_rate": float(p.default_commission_rate),
        "commission_on_link_without_coupon": p.commission_on_link_without_coupon,
        "payout_method": p.payout_method,
        "payout_account_details": p.payout_account_details or {},
        "status": p.status,
        "notes": p.notes,
        "clicks_count": clicks_count,
        "attributed_users_count": users_count,
        "coupons_count": coupons_count,
        "completed_orders_count": completed_orders,
        "total_sales": float(total_sales),
        "pending_commission": float(pending_comm),
        "approved_commission": float(approved_comm),
        "paid_commission": float(paid_comm),
        "reversed_commission": float(reversed_comm),
        "created_at": p.created_at.isoformat(),
    }


def _build_commission_reports(
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    partner_id: Optional[str] = None,
) -> Dict[str, Any]:
    from django.utils.dateparse import parse_date
    qs = CommissionRecord.objects.select_related("partner", "coupon", "order").all()
    if partner_id:
        qs = qs.filter(partner_id=partner_id)
    if date_from:
        d_from = parse_date(date_from)
        if d_from:
            qs = qs.filter(created_at__date__gte=d_from)
    if date_to:
        d_to = parse_date(date_to)
        if d_to:
            qs = qs.filter(created_at__date__lte=d_to)

    records = list(qs.order_by("-created_at"))

    # Partner-wise report
    partner_map: Dict[str, Dict[str, Any]] = {}
    coupon_map: Dict[str, Dict[str, Any]] = {}
    date_map: Dict[str, Dict[str, Any]] = {}
    order_ids = []

    for r in records:
        order_ids.append(r.order_id)
        pid = str(r.partner_id)
        if pid not in partner_map:
            partner_map[pid] = {
                "partner_id": pid,
                "partner_code": r.partner.partner_code,
                "display_name": r.partner.display_name,
                "partner_type": r.partner.partner_type,
                "orders_count": 0,
                "total_sales": Decimal("0.00"),
                "discount_given": Decimal("0.00"),
                "commission_total": Decimal("0.00"),
                "pending_commission": Decimal("0.00"),
                "approved_commission": Decimal("0.00"),
                "paid_commission": Decimal("0.00"),
                "reversed_commission": Decimal("0.00"),
            }
        pm = partner_map[pid]
        pm["orders_count"] += 1
        if r.status != "REVERSED":
            pm["total_sales"] += r.net_payable_amount
            pm["discount_given"] += r.discount_amount
            pm["commission_total"] += r.commission_amount
        if r.status == "PENDING":
            pm["pending_commission"] += r.commission_amount
        elif r.status in ("APPROVED", "PAYABLE"):
            pm["approved_commission"] += r.commission_amount
        elif r.status == "PAID":
            pm["paid_commission"] += r.commission_amount
        elif r.status == "REVERSED":
            pm["reversed_commission"] += r.commission_amount

        # Coupon-wise
        ckey = str(r.coupon_id) if r.coupon_id else "DIRECT_REFERRAL"
        if ckey not in coupon_map:
            coupon_map[ckey] = {
                "coupon_id": str(r.coupon_id) if r.coupon_id else None,
                "coupon_code": r.coupon.code if r.coupon else "লিংক রেফারেল (No Coupon)",
                "partner_code": r.partner.partner_code,
                "partner_name": r.partner.display_name,
                "usages_count": 0,
                "total_sales": Decimal("0.00"),
                "discount_given": Decimal("0.00"),
                "commission_generated": Decimal("0.00"),
            }
        cm = coupon_map[ckey]
        cm["usages_count"] += 1
        if r.status != "REVERSED":
            cm["total_sales"] += r.net_payable_amount
            cm["discount_given"] += r.discount_amount
            cm["commission_generated"] += r.commission_amount

        # Date-wise
        dkey = r.created_at.strftime("%Y-%m-%d")
        if dkey not in date_map:
            date_map[dkey] = {
                "date": dkey,
                "orders_count": 0,
                "total_sales": Decimal("0.00"),
                "discount_given": Decimal("0.00"),
                "commission_generated": Decimal("0.00"),
                "reversed_commission": Decimal("0.00"),
            }
        dm = date_map[dkey]
        dm["orders_count"] += 1
        if r.status == "REVERSED":
            dm["reversed_commission"] += r.commission_amount
        else:
            dm["total_sales"] += r.net_payable_amount
            dm["discount_given"] += r.discount_amount
            dm["commission_generated"] += r.commission_amount

    # Product-wise referral sales report
    product_map: Dict[str, Dict[str, Any]] = {}
    if order_ids:
        rec_by_order = {r.order_id: r for r in records}
        items = OrderItem.objects.filter(order_id__in=order_ids).select_related("ebook", "order")
        for item in items:
            r = rec_by_order.get(item.order_id)
            if not r or r.status == "REVERSED":
                continue
            eid = str(item.ebook_id)
            if eid not in product_map:
                product_map[eid] = {
                    "ebook_id": eid,
                    "title": item.ebook.title,
                    "slug": item.ebook.slug,
                    "units_sold": 0,
                    "total_sales": Decimal("0.00"),
                    "estimated_commission": Decimal("0.00"),
                }
            prod = product_map[eid]
            prod["units_sold"] += 1
            prod["total_sales"] += item.final_price
            if r.net_payable_amount > Decimal("0.00"):
                share = item.final_price / r.net_payable_amount
                prod["estimated_commission"] += (r.commission_amount * share).quantize(Decimal("0.01"))

    def _to_floats(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        out = []
        for row in rows:
            out.append({k: (float(v) if isinstance(v, Decimal) else v) for k, v in row.items()})
        return out

    return {
        "partner_wise": sorted(_to_floats(list(partner_map.values())), key=lambda x: x["total_sales"], reverse=True),
        "coupon_wise": sorted(_to_floats(list(coupon_map.values())), key=lambda x: x["total_sales"], reverse=True),
        "product_wise": sorted(_to_floats(list(product_map.values())), key=lambda x: x["total_sales"], reverse=True),
        "date_wise": sorted(_to_floats(list(date_map.values())), key=lambda x: x["date"], reverse=True),
    }


def register_commission_routes(router):
    @router.get("/admin/partners/user-suggestions", summary="Search existing registered users for partner linking")
    def admin_partner_user_suggestions(request, q: str = ""):
        check_capability(request, "orders.view_order_details")
        query = (q or "").strip()
        if not query:
            users_qs = User.objects.order_by("-date_joined")[:8]
        else:
            cond = (
                Q(first_name__icontains=query)
                | Q(last_name__icontains=query)
                | Q(email__icontains=query)
                | Q(phone__icontains=query)
            )
            try:
                uid = uuid.UUID(query)
                cond = cond | Q(id=uid)
            except ValueError:
                pass
            users_qs = User.objects.filter(cond).order_by("first_name", "email")[:10]

        results = []
        for u in users_qs:
            full_name = f"{u.first_name or ''} {u.last_name or ''}".strip() or (u.email or u.phone or "User")
            results.append({
                "id": str(u.id),
                "full_name": full_name,
                "email": u.email or "",
                "phone": u.phone or "",
                "is_staff": bool(u.is_staff),
            })
        return build_success_envelope(results, request=request)

    @router.get("/admin/partners", summary="Admin list referral partners with stats")
    def admin_list_partners(
        request,
        search: Optional[str] = None,
        partner_type: Optional[str] = None,
        status: Optional[str] = None,
    ):
        check_capability(request, "orders.view_order_details")
        qs = ReferralPartner.objects.select_related("user").prefetch_related(
            "clicks", "attributed_users", "coupons", "commissions"
        ).all().order_by("-created_at")

        if search:
            s = search.strip()
            qs = qs.filter(
                Q(partner_code__icontains=s)
                | Q(display_name__icontains=s)
                | Q(phone__icontains=s)
                | Q(email__icontains=s)
                | Q(organization_name__icontains=s)
            )
        if partner_type and partner_type.upper() != "ALL":
            qs = qs.filter(partner_type=partner_type.upper())
        if status and status.upper() != "ALL":
            qs = qs.filter(status=status.upper())

        data = [_serialize_partner(p) for p in qs]
        return build_success_envelope(data, request=request)

    @router.post("/admin/partners", summary="Admin create referral partner (Registered or External)")
    def admin_create_partner(request, payload: AdminPartnerIn):
        check_capability(request, "finance.view_and_refund")
        code = (payload.partner_code or "").strip().lower()
        if not code:
            raise PorasunaException(code="PARTNER_CODE_REQUIRED", message="পার্টনার কোড আবশ্যক।", status=400)
        if ReferralPartner.objects.filter(partner_code__iexact=code).exists():
            raise PorasunaException(code="PARTNER_CODE_EXISTS", message=f"পার্টনার কোড '{code}' ইতিমধ্যে ব্যবহৃত হয়েছে।", status=400)

        linked_user = _resolve_user(payload.user_id, payload.user_identifier)
        partner = ReferralPartner.objects.create(
            partner_code=code,
            user=linked_user,
            display_name=payload.display_name.strip(),
            partner_type=(payload.partner_type or "TEACHER").upper(),
            phone=(payload.phone or (linked_user.phone if linked_user else "") or "").strip(),
            email=(payload.email or (linked_user.email if linked_user else "") or "").strip(),
            organization_name=(payload.organization_name or "").strip(),
            default_commission_type=(payload.default_commission_type or "PERCENTAGE").upper(),
            default_commission_rate=payload.default_commission_rate or Decimal("0.00"),
            commission_on_link_without_coupon=bool(payload.commission_on_link_without_coupon),
            payout_method=(payload.payout_method or "BKASH").upper(),
            payout_account_details=payload.payout_account_details or {},
            status=(payload.status or "ACTIVE").upper(),
            notes=(payload.notes or "").strip(),
        )
        return build_success_envelope({
            "message": f"পার্টনার '{partner.display_name}' সফলভাবে তৈরি হয়েছে।",
            "partner": _serialize_partner(partner),
        }, request=request)

    @router.patch("/admin/partners/{partner_id}", summary="Admin update referral partner")
    def admin_update_partner(request, partner_id: str, payload: AdminPartnerPatchIn):
        check_capability(request, "finance.view_and_refund")
        partner = ReferralPartner.objects.filter(id=partner_id).first()
        if not partner:
            raise NotFoundException(details={"message": "পার্টনার প্রোফাইল পাওয়া যায়নি।"})

        if payload.partner_code is not None:
            new_code = payload.partner_code.strip().lower()
            if not new_code:
                raise PorasunaException(code="PARTNER_CODE_REQUIRED", message="পার্টনার কোড খালি রাখা যাবে না।", status=400)
            if ReferralPartner.objects.filter(partner_code__iexact=new_code).exclude(id=partner.id).exists():
                raise PorasunaException(code="PARTNER_CODE_EXISTS", message=f"পার্টনার কোড '{new_code}' ইতিমধ্যে ব্যবহৃত হয়েছে।", status=400)
            partner.partner_code = new_code

        if payload.clear_user:
            partner.user = None
        elif payload.user_id is not None or payload.user_identifier is not None:
            if payload.user_id or (payload.user_identifier and payload.user_identifier.strip()):
                partner.user = _resolve_user(payload.user_id, payload.user_identifier)

        for field in (
            "display_name",
            "phone",
            "email",
            "organization_name",
            "notes",
        ):
            val = getattr(payload, field)
            if val is not None:
                setattr(partner, field, val.strip())

        if payload.partner_type is not None:
            partner.partner_type = payload.partner_type.upper()
        if payload.default_commission_type is not None:
            partner.default_commission_type = payload.default_commission_type.upper()
        if payload.default_commission_rate is not None:
            partner.default_commission_rate = payload.default_commission_rate
        if payload.commission_on_link_without_coupon is not None:
            partner.commission_on_link_without_coupon = payload.commission_on_link_without_coupon
        if payload.payout_method is not None:
            partner.payout_method = payload.payout_method.upper()
        if payload.payout_account_details is not None:
            partner.payout_account_details = payload.payout_account_details
        if payload.status is not None:
            partner.status = payload.status.upper()

        partner.save()
        return build_success_envelope({
            "message": "পার্টনার তথ্য সফলভাবে আপডেট হয়েছে।",
            "partner": _serialize_partner(partner),
        }, request=request)

    def _mature_if_due(partner_filter=None) -> None:
        qs_check = CommissionRecord.objects.filter(
            status="PENDING",
            cooling_off_until__lte=timezone.now(),
            order__order_status="COMPLETED",
        )
        if partner_filter is not None:
            qs_check = qs_check.filter(partner=partner_filter)
        if qs_check.only("id").exists():
            CommissionService.mature_pending_commissions()

    @router.get("/admin/commissions", summary="Admin list commissions with KPIs and adjustments")
    def admin_list_commissions(
        request,
        search: Optional[str] = None,
        status: Optional[str] = None,
        partner_id: Optional[str] = None,
        attribution_source: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
    ):
        check_capability(request, "finance.view_and_refund")
        _mature_if_due()

        from django.utils.dateparse import parse_date
        qs = CommissionRecord.objects.select_related(
            "order", "order__user", "partner", "coupon", "payout"
        ).prefetch_related("adjustments__actor").all().order_by("-created_at")

        if search:
            s = search.strip()
            qs = qs.filter(
                Q(order__order_number__icontains=s)
                | Q(partner__partner_code__icontains=s)
                | Q(partner__display_name__icontains=s)
                | Q(coupon__code__icontains=s)
            )
        if status and status.upper() != "ALL":
            qs = qs.filter(status=status.upper())
        if partner_id and partner_id.upper() != "ALL":
            qs = qs.filter(partner_id=partner_id)
        if attribution_source and attribution_source.upper() != "ALL":
            qs = qs.filter(attribution_source=attribution_source.upper())
        if date_from:
            d_from = parse_date(date_from)
            if d_from:
                qs = qs.filter(created_at__date__gte=d_from)
        if date_to:
            d_to = parse_date(date_to)
            if d_to:
                qs = qs.filter(created_at__date__lte=d_to)

        now = timezone.now()
        all_coupons = Coupon.objects.all()
        total_coupons = all_coupons.count()
        active_coupons = all_coupons.filter(is_active=True, valid_from__lte=now, valid_until__gte=now).count()
        expired_coupons = all_coupons.filter(valid_until__lt=now).count()
        total_coupon_usage = CouponUsage.objects.count()
        total_discount_given = CouponUsage.objects.aggregate(s=Sum("discount_applied_amount"))["s"] or Decimal("0.00")

        all_recs = CommissionRecord.objects.all()
        total_referral_sales = all_recs.exclude(status="REVERSED").aggregate(s=Sum("net_payable_amount"))["s"] or Decimal("0.00")
        total_commission_generated = all_recs.exclude(status__in=("REVERSED", "REJECTED")).aggregate(s=Sum("commission_amount"))["s"] or Decimal("0.00")
        pending_commission = all_recs.filter(status="PENDING").aggregate(s=Sum("commission_amount"))["s"] or Decimal("0.00")
        approved_raw = all_recs.filter(status__in=("APPROVED", "PAYABLE"), payout__isnull=True).aggregate(s=Sum("commission_amount"))["s"] or Decimal("0.00")
        unsettled_adj_sum = (
            CommissionAdjustment.objects.filter(payout__isnull=True)
            .filter(CommissionService.get_unsettled_adjustments_q())
            .aggregate(s=Sum("amount_delta"))["s"]
            or Decimal("0.00")
        )
        approved_commission = max(Decimal("0.00"), approved_raw + unsettled_adj_sum)
        paid_commission = PartnerPayout.objects.filter(status="PAID").aggregate(s=Sum("total_amount"))["s"] or Decimal("0.00")
        reversed_commission = all_recs.filter(status="REVERSED").aggregate(s=Sum("commission_amount"))["s"] or Decimal("0.00")

        items = []
        for r in qs:
            items.append({
                "id": str(r.id),
                "order_id": str(r.order_id),
                "order_number": r.order.order_number,
                "order_status": r.order.order_status,
                "customer_name": r.order.user.full_name or r.order.user.email or r.order.user.phone,
                "partner_id": str(r.partner_id),
                "partner_code": r.partner.partner_code,
                "partner_name": r.partner.display_name,
                "partner_type": r.partner.partner_type,
                "coupon_code": r.coupon.code if r.coupon else None,
                "attribution_source": r.attribution_source,
                "order_subtotal": float(r.order_subtotal),
                "discount_amount": float(r.discount_amount),
                "net_payable_amount": float(r.net_payable_amount),
                "calculation_basis": r.calculation_basis,
                "commission_type": r.commission_type,
                "commission_rate": float(r.commission_rate),
                "commission_amount": float(r.commission_amount),
                "status": r.status,
                "cooling_off_until": r.cooling_off_until.isoformat() if r.cooling_off_until else None,
                "payout_reference": r.payout.payout_reference if r.payout else None,
                "notes": r.notes,
                "created_at": r.created_at.isoformat(),
                "adjustments": [
                    {
                        "id": str(a.id),
                        "adjustment_type": a.adjustment_type,
                        "amount_delta": float(a.amount_delta),
                        "previous_status": a.previous_status,
                        "new_status": a.new_status,
                        "reason": a.reason,
                        "actor": (a.actor.full_name or a.actor.email) if a.actor else "System",
                        "created_at": a.created_at.isoformat(),
                    }
                    for a in r.adjustments.all().order_by("-created_at")
                ],
            })

        return build_success_envelope({
            "summary": {
                "total_coupons": total_coupons,
                "active_coupons": active_coupons,
                "expired_coupons": expired_coupons,
                "total_coupon_usage": total_coupon_usage,
                "total_discount_given": float(total_discount_given),
                "total_referral_sales": float(total_referral_sales),
                "total_commission_generated": float(total_commission_generated),
                "pending_commission": float(pending_commission),
                "approved_commission": float(approved_commission),
                "paid_commission": float(paid_commission),
                "reversed_commission": float(reversed_commission),
            },
            "commissions": items,
        }, request=request)

    @router.post("/admin/commissions/{commission_id}/adjust", summary="Admin approve, reject, or ledger-adjust commission")
    def admin_adjust_commission(request, commission_id: str, payload: AdminCommissionAdjustIn):
        admin = check_capability(request, "finance.view_and_refund")
        ip = get_trusted_client_ip(request)
        ua = request.META.get("HTTP_USER_AGENT", "AdminDashboard")
        rec = CommissionService.adjust_commission(
            commission_id=commission_id,
            adjustment_type=payload.adjustment_type,
            amount_delta=payload.amount_delta,
            reason=payload.reason,
            actor=admin,
            new_status=payload.new_status,
            ip_address=ip,
            user_agent=ua,
        )
        return build_success_envelope({
            "message": f"কমিশন রেকর্ড ({rec.order.order_number}) সফলভাবে আপডেট ও অডিট লগ করা হয়েছে।",
            "id": str(rec.id),
            "status": rec.status,
            "commission_amount": float(rec.commission_amount),
        }, request=request)

    @router.get("/admin/payouts", summary="Admin list partner payouts")
    def admin_list_payouts(request, partner_id: Optional[str] = None):
        check_capability(request, "finance.view_and_refund")
        qs = PartnerPayout.objects.select_related("partner", "paid_by").all().order_by("-created_at")
        if partner_id and partner_id.upper() != "ALL":
            qs = qs.filter(partner_id=partner_id)
        data = [
            {
                "id": str(p.id),
                "payout_reference": p.payout_reference,
                "partner_id": str(p.partner_id),
                "partner_code": p.partner.partner_code,
                "partner_name": p.partner.display_name,
                "total_amount": float(p.total_amount),
                "payment_method": p.payment_method,
                "account_number": p.account_number,
                "transaction_reference": p.transaction_reference,
                "status": p.status,
                "notes": p.notes,
                "paid_by": (p.paid_by.full_name or p.paid_by.email) if p.paid_by else None,
                "paid_at": p.paid_at.isoformat() if p.paid_at else None,
                "created_at": p.created_at.isoformat(),
            }
            for p in qs
        ]
        return build_success_envelope(data, request=request)

    @router.post("/admin/payouts/settle", summary="Settle approved/payable partner commissions into a payout")
    def admin_settle_payout(request, payload: AdminSettlePayoutIn):
        admin = check_capability(request, "finance.view_and_refund")
        partner = ReferralPartner.objects.filter(id=payload.partner_id).first()
        if not partner:
            raise NotFoundException(details={"message": "পার্টনার পাওয়া যায়নি।"})

        now = timezone.now()
        with transaction.atomic():
            qs = CommissionRecord.objects.select_for_update().filter(
                partner=partner,
                status__in=("APPROVED", "PAYABLE"),
                payout__isnull=True,
            )
            if payload.commission_ids:
                qs = qs.filter(id__in=payload.commission_ids)
            recs = list(qs)
            if not recs:
                raise PorasunaException(
                    code="NO_PAYABLE_COMMISSIONS",
                    message="এই পার্টনারের পরিশোধযোগ্য কোনো Approved/Payable কমিশন পাওয়া যায়নি।",
                    status=400,
                )

            gross_amount = sum((r.commission_amount for r in recs), Decimal("0.00"))
            unsettled_adjs = list(
                CommissionAdjustment.objects.select_for_update()
                .filter(partner=partner, payout__isnull=True)
                .filter(CommissionService.get_unsettled_adjustments_q(record_ids=[r.id for r in recs]))
            )
            adj_net = sum((a.amount_delta for a in unsettled_adjs), Decimal("0.00"))
            total_amount = max(Decimal("0.00"), gross_amount + adj_net).quantize(Decimal("0.01"))
            if total_amount <= Decimal("0.00"):
                raise PorasunaException(
                    code="ZERO_PAYABLE_AFTER_CLAWBACK",
                    message=f"আগের রিফান্ড সমন্বয় (৳{abs(adj_net)}) বাদ দেওয়ার পর পরিশোধযোগ্য ব্যালেন্স শূন্য বা ঋণাত্মক।",
                    status=400,
                )

            payout_ref = f"PAYOUT-{now.strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
            payout = PartnerPayout.objects.create(
                payout_reference=payout_ref,
                partner=partner,
                total_amount=total_amount,
                payment_method=(payload.payment_method or partner.payout_method or "BKASH").upper(),
                account_number=(payload.account_number or partner.phone or "").strip(),
                transaction_reference=(payload.transaction_reference or "").strip(),
                status="PAID",
                notes=(payload.notes or "").strip(),
                paid_by=admin,
                paid_at=now,
            )

            for adj in unsettled_adjs:
                adj.payout = payout
                adj.save(update_fields=["payout"])

            for r in recs:
                prev = r.status
                r.status = "PAID"
                r.payout = payout
                r.save(update_fields=["status", "payout", "updated_at"])
                CommissionAdjustment.objects.create(
                    commission_record=r,
                    partner=partner,
                    adjustment_type="STATUS_CHANGE",
                    amount_delta=Decimal("0.00"),
                    previous_status=prev,
                    new_status="PAID",
                    reason=f"পেআউট {payout_ref} এর মাধ্যমে পরিশোধিত",
                    actor=admin,
                    payout=payout,
                )

            from apps.commerce.accounting import post_partner_payout_entry
            post_partner_payout_entry(payout, actor=admin)

            AuditLog.objects.create(
                actor_user=admin,
                action="PARTNER_PAYOUT_SETTLED",
                resource_type="PartnerPayout",
                resource_id=str(payout.id),
                ip_address=get_trusted_client_ip(request),
                user_agent=request.META.get("HTTP_USER_AGENT", "AdminDashboard"),
                payload={
                    "payout_reference": payout_ref,
                    "partner_code": partner.partner_code,
                    "total_amount": str(total_amount),
                    "commissions_count": len(recs),
                },
            )

        return build_success_envelope({
            "message": f"{partner.display_name}-কে ৳{total_amount} টাকা পেআউট ({payout_ref}) সফলভাবে সম্পন্ন হয়েছে।",
            "payout_reference": payout_ref,
            "total_amount": float(total_amount),
            "commissions_settled": len(recs),
        }, request=request)

    @router.get("/admin/reports/commissions", summary="Aggregated Partner, Coupon, Product & Date-wise reports")
    def admin_commission_reports(
        request,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        partner_id: Optional[str] = None,
    ):
        check_capability(request, "finance.view_and_refund")
        _mature_if_due()
        data = _build_commission_reports(date_from=date_from, date_to=date_to, partner_id=partner_id)
        return build_success_envelope(data, request=request)

    @router.get("/admin/reports/commissions/export", summary="Export commission reports as UTF-8 CSV")
    def admin_export_commission_reports(
        request,
        report_type: str = "commissions",
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        partner_id: Optional[str] = None,
    ):
        check_capability(request, "finance.view_and_refund")
        _mature_if_due()

        buf = io.StringIO()
        writer = csv.writer(buf)
        rtype = (report_type or "commissions").lower()

        if rtype in ("partner_wise", "coupon_wise", "product_wise", "date_wise"):
            reports = _build_commission_reports(date_from=date_from, date_to=date_to, partner_id=partner_id)
            rows = reports.get(rtype, [])
            if rows:
                headers = list(rows[0].keys())
                writer.writerow(headers)
                for row in rows:
                    writer.writerow([_csv_safe(row.get(h, "")) for h in headers])
            else:
                writer.writerow(["No Data"])
        else:
            from django.utils.dateparse import parse_date
            qs = CommissionRecord.objects.select_related("order", "partner", "coupon").all().order_by("-created_at")
            if partner_id and partner_id.upper() != "ALL":
                qs = qs.filter(partner_id=partner_id)
            if date_from:
                d_from = parse_date(date_from)
                if d_from:
                    qs = qs.filter(created_at__date__gte=d_from)
            if date_to:
                d_to = parse_date(date_to)
                if d_to:
                    qs = qs.filter(created_at__date__lte=d_to)
            writer.writerow([
                "Order Number", "Partner Code", "Partner Name", "Partner Type",
                "Coupon Code", "Attribution Source", "Subtotal", "Discount",
                "Payable Amount", "Calculation Basis", "Commission Rate",
                "Commission Amount", "Status", "Created At"
            ])
            for r in qs:
                writer.writerow([
                    _csv_safe(r.order.order_number),
                    _csv_safe(r.partner.partner_code),
                    _csv_safe(r.partner.display_name),
                    _csv_safe(r.partner.partner_type),
                    _csv_safe(r.coupon.code if r.coupon else ""),
                    _csv_safe(r.attribution_source),
                    str(r.order_subtotal),
                    str(r.discount_amount),
                    str(r.net_payable_amount),
                    _csv_safe(r.calculation_basis),
                    str(r.commission_rate),
                    str(r.commission_amount),
                    _csv_safe(r.status),
                    r.created_at.strftime("%Y-%m-%d %H:%M"),
                ])

        csv_bytes = ("\ufeff" + buf.getvalue()).encode("utf-8")
        resp = HttpResponse(csv_bytes, content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="porasuna-{rtype}-report.csv"'
        return resp

    # =========================================================================
    # PARTNER PORTAL ENDPOINTS (Strictly Role-Based & Data-Isolated)
    # =========================================================================

    def _get_partner_for_user(user) -> Optional[ReferralPartner]:
        return ReferralPartner.objects.filter(user=user, status="ACTIVE").first()

    @router.get("/partner/overview", summary="Partner portal overview (RBAC isolated)")
    def partner_overview_endpoint(request):
        user = get_auth_user(request)
        partner = _get_partner_for_user(user)
        if not partner:
            return build_success_envelope({
                "is_partner": False,
                "partner": None,
                "coupons": [],
                "metrics": None,
            }, request=request)

        _mature_if_due(partner)
        clicks_count = partner.clicks.count()
        referred_users_count = partner.attributed_users.count()
        coupons = list(
            partner.coupons.annotate(usages_count_ann=Count("usages")).order_by("-created_at")
        )
        total_coupon_usages = sum(c.usages_count_ann for c in coupons)

        comms = list(partner.commissions.all())
        total_orders = len([c for c in comms if c.status != "REVERSED"])
        total_sales = sum((c.net_payable_amount for c in comms if c.status != "REVERSED"), Decimal("0.00"))
        pending_comm = sum((c.commission_amount for c in comms if c.status == "PENDING"), Decimal("0.00"))
        reversed_comm = sum((c.commission_amount for c in comms if c.status == "REVERSED"), Decimal("0.00"))
        breakdown = _get_partner_payable_breakdown(partner)
        approved_comm = breakdown["payable_balance"]
        paid_comm = breakdown["paid_total"]

        return build_success_envelope({
            "is_partner": True,
            "partner": {
                "id": str(partner.id),
                "partner_code": partner.partner_code,
                "referral_path": f"/ref/{partner.partner_code}",
                "display_name": partner.display_name,
                "partner_type": partner.partner_type,
                "default_commission_type": partner.default_commission_type,
                "default_commission_rate": float(partner.default_commission_rate),
                "commission_on_link_without_coupon": partner.commission_on_link_without_coupon,
                "payout_method": partner.payout_method,
                "status": partner.status,
            },
            "coupons": [
                {
                    "id": str(c.id),
                    "code": c.code,
                    "discount_type": c.discount_type,
                    "discount_value": float(c.discount_value),
                    "commission_type": c.commission_type or partner.default_commission_type,
                    "commission_rate": float(c.commission_rate or partner.default_commission_rate),
                    "commission_basis": c.commission_basis,
                    "usages_count": c.usages_count_ann,
                    "valid_until": c.valid_until.strftime("%Y-%m-%d"),
                    "is_active": c.is_active,
                }
                for c in coupons
            ],
            "metrics": {
                "total_clicks": clicks_count,
                "referred_customers_count": referred_users_count,
                "total_coupon_usages": total_coupon_usages,
                "total_orders_count": total_orders,
                "total_sales": float(total_sales),
                "pending_commission": float(pending_comm),
                "approved_commission": float(approved_comm),
                "paid_commission": float(paid_comm),
                "reversed_commission": float(reversed_comm),
            },
        }, request=request)

    @router.get("/partner/commissions", summary="Partner own commission ledger (customer PII masked)")
    def partner_commissions_endpoint(request, status: Optional[str] = None):
        user = get_auth_user(request)
        partner = _get_partner_for_user(user)
        if not partner:
            raise PorasunaException(
                code="NOT_A_PARTNER",
                message="আপনার অ্যাকাউন্টে কোনো সক্রিয় রেফারেল পার্টনার প্রোফাইল যুক্ত নেই।",
                status=403,
            )

        _mature_if_due(partner)
        qs = CommissionRecord.objects.filter(partner=partner).select_related("order", "coupon", "payout").order_by("-created_at")
        if status and status.upper() != "ALL":
            qs = qs.filter(status=status.upper())

        data = [
            {
                "id": str(r.id),
                "order_number": r.order.order_number,
                "customer_masked": f"শিক্ষার্থী #{r.order.order_number[-6:]}",
                "coupon_code": r.coupon.code if r.coupon else None,
                "attribution_source": r.attribution_source,
                "net_payable_amount": float(r.net_payable_amount),
                "calculation_basis": r.calculation_basis,
                "commission_rate": float(r.commission_rate),
                "commission_amount": float(r.commission_amount),
                "status": r.status,
                "cooling_off_until": r.cooling_off_until.isoformat() if r.cooling_off_until else None,
                "payout_reference": r.payout.payout_reference if r.payout else None,
                "created_at": r.created_at.isoformat(),
            }
            for r in qs
        ]
        return build_success_envelope(data, request=request)

    @router.get("/partner/payouts", summary="Partner own payout history")
    def partner_payouts_endpoint(request):
        user = get_auth_user(request)
        partner = _get_partner_for_user(user)
        if not partner:
            raise PorasunaException(
                code="NOT_A_PARTNER",
                message="আপনার অ্যাকাউন্টে কোনো সক্রিয় রেফারেল পার্টনার প্রোফাইল যুক্ত নেই।",
                status=403,
            )

        payouts = PartnerPayout.objects.filter(partner=partner).order_by("-created_at")
        return build_success_envelope([
            {
                "id": str(p.id),
                "payout_reference": p.payout_reference,
                "total_amount": float(p.total_amount),
                "payment_method": p.payment_method,
                "transaction_reference": p.transaction_reference,
                "status": p.status,
                "paid_at": p.paid_at.isoformat() if p.paid_at else None,
                "created_at": p.created_at.isoformat(),
            }
            for p in payouts
        ], request=request)

    # =========================================================================
    # TEACHER, AUTHOR & PARTNER SELF-SERVICE ONBOARDING + ADMIN REVIEW
    # =========================================================================

    class PartnerApplicationSubmitIn(Schema):
        applicant_type: str = "TEACHER"
        full_name: Optional[str] = None
        phone: Optional[str] = ""
        email: Optional[str] = ""
        organization_or_pen_name: Optional[str] = ""
        expertise_or_genre: Optional[str] = ""
        bio_or_proposal: Optional[str] = ""
        portfolio_url: Optional[str] = ""
        payout_method: Optional[str] = "BKASH"
        payout_account: Optional[str] = ""

    class AdminReviewApplicationIn(Schema):
        action: str
        partner_code: Optional[str] = None
        default_commission_rate: Optional[Decimal] = Decimal("10.00")
        create_author_profile: bool = False
        admin_notes: Optional[str] = ""

    def _serialize_partner_application(app: PartnerApplication) -> Dict[str, Any]:
        reviewer_name = None
        if app.reviewed_by:
            reviewer_name = (
                f"{app.reviewed_by.first_name or ''} {app.reviewed_by.last_name or ''}".strip()
                or app.reviewed_by.email
            )
        return {
            "id": str(app.id),
            "user_id": str(app.user_id),
            "user_email": app.user.email if app.user else None,
            "user_phone": app.user.phone if app.user else None,
            "applicant_type": app.applicant_type,
            "full_name": app.full_name,
            "phone": app.phone,
            "email": app.email,
            "organization_or_pen_name": app.organization_or_pen_name,
            "expertise_or_genre": app.expertise_or_genre,
            "bio_or_proposal": app.bio_or_proposal,
            "portfolio_url": app.portfolio_url,
            "payout_method": app.payout_method,
            "payout_account": app.payout_account,
            "status": app.status,
            "admin_notes": app.admin_notes,
            "reviewed_by_name": reviewer_name,
            "reviewed_at": app.reviewed_at.strftime("%b %d, %Y, %I:%M %p") if app.reviewed_at else None,
            "created_partner_code": app.created_partner.partner_code if app.created_partner else None,
            "created_at": app.created_at.strftime("%b %d, %Y, %I:%M %p"),
            "created_at_iso": app.created_at.isoformat(),
        }

    def _generate_unique_partner_code(preferred: Optional[str], fallback_name: str, fallback_email: str) -> str:
        import re
        raw = (preferred or "").strip().lower()
        if not raw:
            seed = (fallback_email.split("@")[0] if fallback_email else "") or fallback_name or "partner"
            raw = re.sub(r"[^a-z0-9]+", "", seed.lower())[:20] or "partner"
        else:
            raw = re.sub(r"[^a-z0-9_-]+", "", raw)[:40] or "partner"
        candidate = raw
        idx = 1
        while ReferralPartner.objects.filter(partner_code__iexact=candidate).exists():
            candidate = f"{raw[:32]}{idx}"
            idx += 1
        return candidate

    @router.get("/partner/apply/mine", summary="Get logged-in user's Teacher/Author/Partner application status")
    def partner_application_mine_endpoint(request):
        user = get_auth_user(request)
        active_partner = _get_partner_for_user(user)
        latest_app = (
            PartnerApplication.objects.select_related("user", "reviewed_by", "created_partner")
            .filter(user=user)
            .order_by("-created_at")
            .first()
        )
        return build_success_envelope(
            {
                "is_partner": bool(active_partner),
                "partner": (
                    {
                        "id": str(active_partner.id),
                        "partner_code": active_partner.partner_code,
                        "partner_type": active_partner.partner_type,
                        "display_name": active_partner.display_name,
                    }
                    if active_partner
                    else None
                ),
                "application": _serialize_partner_application(latest_app) if latest_app else None,
            },
            request=request,
        )

    @router.post("/partner/apply", summary="Submit Teacher, Author, or Partner onboarding application")
    def partner_application_submit_endpoint(request, payload: PartnerApplicationSubmitIn):
        user = get_auth_user(request)
        if _get_partner_for_user(user):
            raise PorasunaException(
                code="ALREADY_ACTIVE_PARTNER",
                message="আপনার অ্যাকাউন্টটি ইতিমধ্যেই সক্রিয় পার্টনার হিসেবে নিবন্ধিত রয়েছে।",
                status=400,
            )

        app_type = (payload.applicant_type or "TEACHER").strip().upper()
        if app_type not in VALID_APPLICANT_TYPES:
            raise PorasunaException(
                code="INVALID_APPLICANT_TYPE",
                message="আবেদনের ধরন অবশ্যই TEACHER, AUTHOR, INSTITUTION অথবা YOUTUBER হতে হবে।",
                status=400,
            )

        payout_method = (payload.payout_method or "BKASH").strip().upper()
        if payout_method not in VALID_APP_PAYOUT_METHODS:
            payout_method = "BKASH"

        portfolio_url = (payload.portfolio_url or "").strip()
        if portfolio_url and not portfolio_url.startswith(("http://", "https://")):
            raise PorasunaException(
                code="INVALID_PORTFOLIO_URL",
                message="পোর্টফোলিও বা লিংক অবশ্যই http:// অথবা https:// দিয়ে শুরু হতে হবে।",
                status=400,
            )

        full_name = (payload.full_name or "").strip() or user.get_full_name()
        if len(full_name) < 2:
            raise PorasunaException(
                code="FULL_NAME_REQUIRED",
                message="অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।",
                status=400,
            )

        phone = (payload.phone or user.phone or "").strip()[:32]
        email = (payload.email or user.email or "").strip()[:254]
        org_pen = (payload.organization_or_pen_name or "").strip()[:200]
        expertise = (payload.expertise_or_genre or "").strip()[:200]
        bio = (payload.bio_or_proposal or "").strip()[:2000]
        payout_acc = (payload.payout_account or "").strip()[:64]

        with transaction.atomic():
            pending_existing = PartnerApplication.objects.filter(user=user, status="PENDING").first()
            if pending_existing:
                pending_existing.applicant_type = app_type
                pending_existing.full_name = full_name[:150]
                pending_existing.phone = phone
                pending_existing.email = email
                pending_existing.organization_or_pen_name = org_pen
                pending_existing.expertise_or_genre = expertise
                pending_existing.bio_or_proposal = bio
                pending_existing.portfolio_url = portfolio_url[:500]
                pending_existing.payout_method = payout_method
                pending_existing.payout_account = payout_acc
                pending_existing.save()
                app_obj = pending_existing
                created = False
            else:
                app_obj = PartnerApplication.objects.create(
                    user=user,
                    applicant_type=app_type,
                    full_name=full_name[:150],
                    phone=phone,
                    email=email,
                    organization_or_pen_name=org_pen,
                    expertise_or_genre=expertise,
                    bio_or_proposal=bio,
                    portfolio_url=portfolio_url[:500],
                    payout_method=payout_method,
                    payout_account=payout_acc,
                    status="PENDING",
                )
                created = True

            AuditLog.objects.create(
                actor_user=user,
                action="PARTNER_APPLICATION_SUBMIT",
                resource_type="PartnerApplication",
                resource_id=str(app_obj.id),
                ip_address=get_trusted_client_ip(request),
                user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
                payload={"applicant_type": app_type, "created": created},
            )

        return build_success_envelope(
            {
                "message": "আপনার শিক্ষক/লেখক আবেদন সফলভাবে জমা হয়েছে! অ্যাডমিন অনুমোদনের পর পার্টনার ড্যাশবোর্ড সক্রিয় হবে।",
                "application": _serialize_partner_application(app_obj),
            },
            request=request,
        )

    @router.get("/admin/partner-applications", summary="Admin list Teacher/Author/Partner onboarding applications")
    def admin_list_partner_applications(
        request,
        status: Optional[str] = "ALL",
        applicant_type: Optional[str] = "ALL",
        search: Optional[str] = None,
    ):
        check_capability(request, ("orders.view_order_details", "orders.manage_all", "finance.view_and_refund"))
        qs = PartnerApplication.objects.select_related("user", "reviewed_by", "created_partner").all().order_by("-created_at")
        if status and status.upper() != "ALL":
            qs = qs.filter(status=status.upper())
        if applicant_type and applicant_type.upper() != "ALL":
            qs = qs.filter(applicant_type=applicant_type.upper())
        if search and search.strip():
            s = search.strip()
            qs = qs.filter(
                Q(full_name__icontains=s)
                | Q(phone__icontains=s)
                | Q(email__icontains=s)
                | Q(organization_or_pen_name__icontains=s)
                | Q(expertise_or_genre__icontains=s)
            )

        counts = {
            "total": PartnerApplication.objects.count(),
            "pending": PartnerApplication.objects.filter(status="PENDING").count(),
            "approved": PartnerApplication.objects.filter(status="APPROVED").count(),
            "rejected": PartnerApplication.objects.filter(status="REJECTED").count(),
        }
        return build_success_envelope(
            {
                "items": [_serialize_partner_application(a) for a in qs[:200]],
                "counts": counts,
            },
            request=request,
        )

    @router.post("/admin/partner-applications/{app_id}/review", summary="Admin approve or reject a Teacher/Author application")
    def admin_review_partner_application(request, app_id: str, payload: AdminReviewApplicationIn):
        admin_user = check_capability(request, ("orders.manage_all", "finance.view_and_refund"))
        try:
            uid = uuid.UUID(str(app_id).strip())
        except (ValueError, TypeError):
            raise NotFoundException(details={"message": "আবেদনটি পাওয়া যায়নি।"})
        app_obj = PartnerApplication.objects.select_related("user", "created_partner").filter(id=uid).first()
        if not app_obj:
            raise NotFoundException(details={"message": "আবেদনটি পাওয়া যায়নি।"})

        action = (payload.action or "").strip().upper()
        if action not in {"APPROVE", "REJECT"}:
            raise PorasunaException(
                code="INVALID_REVIEW_ACTION",
                message="অ্যাকশন অবশ্যই APPROVE অথবা REJECT হতে হবে।",
                status=400,
            )

        with transaction.atomic():
            if action == "APPROVE":
                existing_partner = ReferralPartner.objects.filter(user=app_obj.user).first()
                if existing_partner:
                    existing_partner.status = "ACTIVE"
                    existing_partner.partner_type = app_obj.applicant_type
                    if not existing_partner.organization_name and app_obj.organization_or_pen_name:
                        existing_partner.organization_name = app_obj.organization_or_pen_name
                    existing_partner.save()
                    partner = existing_partner
                else:
                    code = _generate_unique_partner_code(
                        payload.partner_code,
                        app_obj.full_name,
                        app_obj.email,
                    )
                    if payload.partner_code and payload.partner_code.strip():
                        req_code = payload.partner_code.strip().lower()
                        if ReferralPartner.objects.filter(partner_code__iexact=req_code).exists():
                            raise PorasunaException(
                                code="PARTNER_CODE_EXISTS",
                                message=f"পার্টনার কোড '{req_code}' ইতিমধ্যে ব্যবহৃত হয়েছে।",
                                status=400,
                            )
                        code = req_code
                    partner = ReferralPartner.objects.create(
                        partner_code=code,
                        user=app_obj.user,
                        display_name=app_obj.full_name,
                        partner_type=app_obj.applicant_type,
                        phone=app_obj.phone,
                        email=app_obj.email,
                        organization_name=app_obj.organization_or_pen_name,
                        default_commission_type="PERCENTAGE",
                        default_commission_rate=payload.default_commission_rate or Decimal("10.00"),
                        commission_on_link_without_coupon=True,
                        payout_method=app_obj.payout_method,
                        payout_account_details={"account": app_obj.payout_account} if app_obj.payout_account else {},
                        status="ACTIVE",
                        notes=f"Approved from {app_obj.applicant_type} application",
                    )

                if app_obj.applicant_type == "AUTHOR" and payload.create_author_profile:
                    import re
                    from apps.ebooks.models import EBookAuthor

                    author_name = app_obj.organization_or_pen_name or app_obj.full_name
                    base_slug = re.sub(r"[^a-z0-9]+", "-", author_name.lower()).strip("-")[:45] or f"author-{str(app_obj.user_id)[:8]}"
                    slug = base_slug
                    idx = 1
                    while EBookAuthor.objects.filter(slug=slug).exists():
                        slug = f"{base_slug}-{idx}"
                        idx += 1
                    EBookAuthor.objects.get_or_create(
                        name=author_name,
                        defaults={
                            "slug": slug,
                            "bio": app_obj.bio_or_proposal[:1000],
                            "is_active": True,
                        },
                    )

                app_obj.status = "APPROVED"
                app_obj.created_partner = partner
                app_obj.reviewed_by = admin_user
                app_obj.reviewed_at = timezone.now()
                app_obj.admin_notes = (payload.admin_notes or "").strip()
                app_obj.save()

                AuditLog.objects.create(
                    actor_user=admin_user,
                    action="PARTNER_APPLICATION_APPROVE",
                    resource_type="PartnerApplication",
                    resource_id=str(app_obj.id),
                    ip_address=get_trusted_client_ip(request),
                    user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
                    payload={"partner_code": partner.partner_code, "partner_type": partner.partner_type},
                )
                msg = f"{app_obj.full_name}-এর আবেদন অনুমোদন করা হয়েছে এবং পার্টনার (@{partner.partner_code}) সক্রিয় হয়েছে।"
            else:
                app_obj.status = "REJECTED"
                app_obj.reviewed_by = admin_user
                app_obj.reviewed_at = timezone.now()
                app_obj.admin_notes = (payload.admin_notes or "").strip()
                app_obj.save()

                AuditLog.objects.create(
                    actor_user=admin_user,
                    action="PARTNER_APPLICATION_REJECT",
                    resource_type="PartnerApplication",
                    resource_id=str(app_obj.id),
                    ip_address=get_trusted_client_ip(request),
                    user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
                    payload={"admin_notes": app_obj.admin_notes},
                )
                msg = f"{app_obj.full_name}-এর আবেদন প্রত্যাখ্যান করা হয়েছে।"

        return build_success_envelope(
            {
                "message": msg,
                "application": _serialize_partner_application(app_obj),
            },
            request=request,
        )
