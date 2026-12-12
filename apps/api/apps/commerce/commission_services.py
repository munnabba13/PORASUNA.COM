# -*- coding: utf-8 -*-
"""
apps/commerce/commission_services.py
Referral Attribution (30-day window), Commission Calculation (DISCOUNTED_PRICE default),
7-day Cooling-Off Period, Immutable Ledger Adjustments, and Refund Clawback Engine.
"""

import hashlib
import uuid
from datetime import timedelta
from decimal import Decimal
from typing import Optional, Tuple, Dict, Any

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone

from apps.core_platform.exceptions import PorasunaException, NotFoundException
from apps.core_platform.models import AuditLog, PlatformSetting
from apps.commerce.models import (
    Order,
    Coupon,
    CouponUsage,
    ReferralPartner,
    ReferralClick,
    UserReferralAttribution,
    CommissionRecord,
    CommissionAdjustment,
)


ATTRIBUTION_WINDOW_DAYS = 30
COOLING_OFF_DAYS = 7


def _hash_ip(ip_address: str) -> str:
    clean = (ip_address or "").strip()
    if not clean:
        return ""
    return hashlib.sha256(clean.encode("utf-8")).hexdigest()


def _normalize_phone(phone: Optional[str]) -> str:
    digits = "".join(ch for ch in str(phone or "") if ch.isdigit())
    if len(digits) >= 10:
        return digits[-10:]
    return digits


class ReferralService:
    @staticmethod
    def track_click(
        partner_code: str,
        visitor_token: Optional[str] = None,
        landing_path: str = "/",
        referrer_url: str = "",
        ip_address: str = "",
        user_agent: str = "",
        user=None,
    ) -> Dict[str, Any]:
        """
        Records a referral link click for an active partner and returns attribution metadata
        for a 30-day browser cookie / localStorage window.
        """
        clean_code = str(partner_code or "").strip().lower()
        partner = ReferralPartner.objects.filter(partner_code__iexact=clean_code, status="ACTIVE").first()
        if not partner:
            raise NotFoundException(details={"message": "রেফারেল পার্টনার পাওয়া যায়নি বা বর্তমানে সক্রিয় নেই।"})

        now = timezone.now()
        token = (visitor_token or "").strip() or uuid.uuid4().hex
        ip_h = _hash_ip(ip_address)

        # Deduplicate rapid repeat clicks from same visitor/IP within 30 minutes
        recent_cutoff = now - timedelta(minutes=30)
        existing_click = None
        if token:
            existing_click = ReferralClick.objects.filter(
                partner=partner,
                visitor_token=token,
                created_at__gte=recent_cutoff,
            ).first()
        if not existing_click and ip_h:
            existing_click = ReferralClick.objects.filter(
                partner=partner,
                ip_hash=ip_h,
                created_at__gte=recent_cutoff,
            ).first()

        if existing_click:
            click = existing_click
            if user and not click.attributed_user_id and not CommissionService.is_self_referral(user, partner):
                click.attributed_user = user
                click.save(update_fields=["attributed_user"])
        else:
            attributed_u = user if (user and not CommissionService.is_self_referral(user, partner)) else None
            click = ReferralClick.objects.create(
                partner=partner,
                visitor_token=token,
                landing_path=(landing_path or "/")[:500],
                referrer_url=referrer_url or "",
                ip_hash=ip_h,
                user_agent=user_agent or "",
                attributed_user=attributed_u,
            )

        if user and not CommissionService.is_self_referral(user, partner):
            ReferralService.bind_visitor_to_user(
                user=user,
                partner_code=partner.partner_code,
                visitor_token=click.visitor_token,
            )

        expires_at = now + timedelta(days=ATTRIBUTION_WINDOW_DAYS)
        return {
            "partner_id": str(partner.id),
            "partner_code": partner.partner_code,
            "partner_name": partner.display_name,
            "visitor_token": click.visitor_token,
            "click_id": str(click.id),
            "attribution_window_days": ATTRIBUTION_WINDOW_DAYS,
            "expires_at": expires_at.isoformat(),
        }

    @staticmethod
    def bind_visitor_to_user(
        user,
        partner_code: Optional[str] = None,
        visitor_token: Optional[str] = None,
    ) -> Optional[UserReferralAttribution]:
        """
        Binds a newly registered or logged-in user to the Last Valid Referral Click within 30 days.
        Blocks self-referral.
        """
        if not user or not getattr(user, "id", None):
            return None

        now = timezone.now()
        window_cutoff = now - timedelta(days=ATTRIBUTION_WINDOW_DAYS)
        partner = None
        click = None

        if visitor_token:
            click = (
                ReferralClick.objects.filter(
                    visitor_token=str(visitor_token).strip(),
                    created_at__gte=window_cutoff,
                    partner__status="ACTIVE",
                )
                .select_related("partner")
                .order_by("-created_at")
                .first()
            )
            if click:
                partner = click.partner
                if not click.attributed_user_id and not CommissionService.is_self_referral(user, partner):
                    click.attributed_user = user
                    click.save(update_fields=["attributed_user"])

        if not partner and partner_code:
            partner = ReferralPartner.objects.filter(
                partner_code__iexact=str(partner_code).strip().lower(),
                status="ACTIVE",
            ).first()

        if not partner or CommissionService.is_self_referral(user, partner):
            return None

        expires_at = now + timedelta(days=ATTRIBUTION_WINDOW_DAYS)
        existing = UserReferralAttribution.objects.filter(user=user).first()
        if existing:
            # Last valid referral click updates within window if a new click arrived
            existing.partner = partner
            existing.referral_click = click or existing.referral_click
            existing.attribution_window_days = ATTRIBUTION_WINDOW_DAYS
            existing.expires_at = expires_at
            existing.save(update_fields=["partner", "referral_click", "attribution_window_days", "expires_at"])
            return existing

        return UserReferralAttribution.objects.create(
            user=user,
            partner=partner,
            referral_click=click,
            attribution_window_days=ATTRIBUTION_WINDOW_DAYS,
            expires_at=expires_at,
        )

    @staticmethod
    def resolve_order_attribution(
        user,
        coupon: Optional[Coupon] = None,
        ref_code: Optional[str] = None,
        visitor_token: Optional[str] = None,
    ) -> Tuple[Optional[ReferralPartner], str]:
        """
        Deterministic Attribution Priority:
        1. Coupon Owner (if valid coupon has an active partner) -> 'COUPON'
        2. Active Referral Link / Visitor Token (within 30-day window, Last Valid Click) -> 'REFERRAL_LINK'
        3. User Signup/Account Attribution (within 30-day window) -> 'USER_ATTRIBUTION'
        """
        now = timezone.now()
        window_cutoff = now - timedelta(days=ATTRIBUTION_WINDOW_DAYS)

        if coupon and coupon.partner_id and coupon.partner and coupon.partner.status == "ACTIVE":
            return coupon.partner, "COUPON"

        # Priority 2: Active referral link / visitor token (Last Valid Click in 30 days)
        if visitor_token:
            click = (
                ReferralClick.objects.filter(
                    visitor_token=str(visitor_token).strip(),
                    created_at__gte=window_cutoff,
                    partner__status="ACTIVE",
                    partner__commission_on_link_without_coupon=True,
                )
                .select_related("partner")
                .order_by("-created_at")
                .first()
            )
            if click:
                return click.partner, "REFERRAL_LINK"

        if ref_code:
            partner = ReferralPartner.objects.filter(
                partner_code__iexact=str(ref_code).strip().lower(),
                status="ACTIVE",
                commission_on_link_without_coupon=True,
            ).first()
            if partner:
                return partner, "REFERRAL_LINK"

        # Priority 3: Stored UserReferralAttribution (within 30-day window)
        if user and getattr(user, "id", None):
            attr = (
                UserReferralAttribution.objects.filter(
                    user=user,
                    expires_at__gt=now,
                    partner__status="ACTIVE",
                    partner__commission_on_link_without_coupon=True,
                )
                .select_related("partner")
                .first()
            )
            if attr:
                return attr.partner, "USER_ATTRIBUTION"

        return None, "NONE"


class CommissionService:
    @staticmethod
    def is_self_referral(user, partner: Optional[ReferralPartner]) -> bool:
        if not user or not partner:
            return False
        if partner.user_id and str(partner.user_id) == str(user.id):
            return True
        user_email = (getattr(user, "email", "") or "").strip().lower()
        partner_email = (partner.email or "").strip().lower()
        if user_email and partner_email and user_email == partner_email:
            return True
        user_phone = _normalize_phone(getattr(user, "phone", ""))
        partner_phone = _normalize_phone(partner.phone)
        if user_phone and partner_phone and user_phone == partner_phone:
            return True
        return False

    @staticmethod
    def _estimate_gateway_fee(order: Order) -> Decimal:
        """
        Estimates payment gateway fee when NET_REVENUE calculation basis is explicitly chosen.
        Online gateways default to 1.8% unless overridden in PlatformSetting ('commission_config').
        """
        payment = order.payments.filter(status="SUCCESS").first()
        if not payment or payment.gateway in (
            "promo_free",
            "manual_admin",
            "manual_bkash",
            "merchant_bkash",
            "manual_nagad",
            "merchant_nagad",
        ):
            return Decimal("0.00")

        fee_rate = Decimal("0.018")
        try:
            cfg = PlatformSetting.objects.filter(id="commission_config").first()
            if cfg and isinstance(cfg.value, dict) and cfg.value.get("gateway_fee_percent") is not None:
                fee_rate = Decimal(str(cfg.value["gateway_fee_percent"])) / Decimal("100.00")
        except Exception:
            pass
        return (order.payable_amount * fee_rate).quantize(Decimal("0.01"))

    @staticmethod
    def calculate_commission(
        order: Order,
        partner: ReferralPartner,
        coupon: Optional[Coupon] = None,
    ) -> Dict[str, Any]:
        """
        Computes commission amount using DISCOUNTED_PRICE as the default basis.
        Zero-payable orders yield BDT 0.00 commission.
        """
        payable = Decimal(str(order.payable_amount or "0.00")).quantize(Decimal("0.01"))
        subtotal = Decimal(str(order.subtotal_amount or "0.00")).quantize(Decimal("0.01"))
        discount = Decimal(str(order.discount_amount or "0.00")).quantize(Decimal("0.01"))

        if payable <= Decimal("0.00"):
            return {
                "calculation_basis": (coupon.commission_basis if coupon else "DISCOUNTED_PRICE"),
                "commission_type": (coupon.commission_type if coupon and coupon.commission_type else partner.default_commission_type),
                "commission_rate": Decimal("0.00"),
                "gateway_fee_deducted": Decimal("0.00"),
                "commission_amount": Decimal("0.00"),
            }

        if coupon:
            comm_type = coupon.commission_type or partner.default_commission_type
            comm_rate = coupon.commission_rate if (coupon.commission_rate and coupon.commission_rate > Decimal("0.00")) else partner.default_commission_rate
            basis = coupon.commission_basis or "DISCOUNTED_PRICE"
        else:
            comm_type = partner.default_commission_type
            comm_rate = partner.default_commission_rate
            basis = "DISCOUNTED_PRICE"

        comm_rate = Decimal(str(comm_rate or "0.00"))
        gateway_fee = Decimal("0.00")

        if basis == "PRODUCT_PRICE":
            base_amount = subtotal
        elif basis == "NET_REVENUE":
            gateway_fee = CommissionService._estimate_gateway_fee(order)
            base_amount = max(Decimal("0.00"), payable - gateway_fee)
        else:
            # Default: DISCOUNTED_PRICE (actual payable sale price after discount)
            base_amount = payable

        if comm_rate <= Decimal("0.00"):
            amount = Decimal("0.00")
        elif comm_type == "FIXED_AMOUNT":
            amount = min(comm_rate, payable).quantize(Decimal("0.01"))
        else:
            amount = min((base_amount * comm_rate) / Decimal("100.00"), payable).quantize(Decimal("0.01"))

        return {
            "calculation_basis": basis,
            "commission_type": comm_type,
            "commission_rate": comm_rate,
            "gateway_fee_deducted": gateway_fee,
            "commission_amount": amount,
        }

    @staticmethod
    def record_for_order(order: Order) -> Optional[CommissionRecord]:
        """
        Idempotently records at most ONE CommissionRecord for a COMPLETED order.
        Starts in PENDING status with a 7-day cooling-off period.
        """
        if not order or order.order_status != "COMPLETED":
            return None

        with transaction.atomic():
            existing = CommissionRecord.objects.filter(order=order).first()
            if existing:
                return existing

            if Decimal(str(order.payable_amount or "0.00")) <= Decimal("0.00"):
                return None

            coupon_usage = (
                CouponUsage.objects.filter(order=order)
                .select_related("coupon", "coupon__partner")
                .first()
            )
            coupon = coupon_usage.coupon if coupon_usage else None

            if coupon:
                if not coupon.commission_enabled:
                    return None
                partner = coupon.partner
                attr_source = "COUPON"
            else:
                partner = order.referral_partner
                attr_source = order.attribution_source if order.attribution_source in ("REFERRAL_LINK", "USER_ATTRIBUTION") else "REFERRAL_LINK"

            if not partner or partner.status != "ACTIVE":
                return None

            allow_self = bool(coupon.allow_self_referral) if coupon else False
            if not allow_self and CommissionService.is_self_referral(order.user, partner):
                return None

            calc = CommissionService.calculate_commission(order, partner, coupon=coupon)
            if calc["commission_amount"] <= Decimal("0.00"):
                return None

            # Ensure Order stores final attribution snapshot
            if order.referral_partner_id != partner.id or order.attribution_source != attr_source:
                order.referral_partner = partner
                order.attribution_source = attr_source
                order.save(update_fields=["referral_partner", "attribution_source"])

            completed_ts = order.completed_at or timezone.now()
            cooling_off_until = completed_ts + timedelta(days=COOLING_OFF_DAYS)

            record = CommissionRecord.objects.create(
                order=order,
                partner=partner,
                coupon=coupon,
                attribution_source=attr_source,
                order_subtotal=order.subtotal_amount,
                discount_amount=order.discount_amount,
                net_payable_amount=order.payable_amount,
                gateway_fee_deducted=calc["gateway_fee_deducted"],
                calculation_basis=calc["calculation_basis"],
                commission_type=calc["commission_type"],
                commission_rate=calc["commission_rate"],
                commission_amount=calc["commission_amount"],
                status="PENDING",
                cooling_off_until=cooling_off_until,
                notes=f"অর্ডার {order.order_number} সম্পন্ন হওয়ার পর ৭ দিনের কুলিং-অফ পিরিয়ডসহ পেন্ডিং কমিশন তৈরি।",
            )

            CommissionAdjustment.objects.create(
                commission_record=record,
                partner=partner,
                adjustment_type="STATUS_CHANGE",
                amount_delta=record.commission_amount,
                previous_status="",
                new_status="PENDING",
                reason=f"অর্ডার {order.order_number} সফল পেমেন্ট ({attr_source})",
                actor=None,
            )

            return record

    @staticmethod
    def mature_pending_commissions() -> int:
        """
        Auto-approves PENDING commissions whose 7-day cooling-off period has passed
        with no refund/cancellation/dispute.
        """
        now = timezone.now()
        candidates = (
            CommissionRecord.objects.filter(
                status="PENDING",
                cooling_off_until__lte=now,
                order__order_status="COMPLETED",
            )
            .select_related("order", "partner")
        )
        matured_count = 0
        for rec in candidates:
            if rec.order.order_status == "REFUNDED" or rec.status == "REVERSED":
                continue
            with transaction.atomic():
                locked = CommissionRecord.objects.select_for_update().get(id=rec.id)
                if locked.status != "PENDING":
                    continue
                locked.status = "APPROVED"
                locked.approved_at = now
                locked.save(update_fields=["status", "approved_at", "updated_at"])
                CommissionAdjustment.objects.create(
                    commission_record=locked,
                    partner=locked.partner,
                    adjustment_type="STATUS_CHANGE",
                    amount_delta=Decimal("0.00"),
                    previous_status="PENDING",
                    new_status="APPROVED",
                    reason="৭ দিনের কুলিং-অফ পিরিয়ড শেষে স্বয়ংক্রিয় অনুমোদন (Auto-matured)",
                    actor=None,
                )
                from apps.commerce.accounting import post_commission_approved_entry
                already_clawed = CommissionService._already_clawed_back_amount(locked)
                net_accrual = max(Decimal("0.00"), locked.commission_amount - already_clawed)
                post_commission_approved_entry(locked, net_amount=net_accrual)
                matured_count += 1
        return matured_count

    @staticmethod
    def get_unsettled_adjustments_q(record_ids: Optional[list] = None) -> Q:
        """
        Shared ledger filter for unsettled adjustments impacting partner payouts:
        - Bonuses, deductions, and partial refund/chargeback clawbacks on APPROVED/PAYABLE records
        - Full/partial refund/chargeback clawbacks owed against previously PAID records
        """
        approved_filter = Q(
            adjustment_type__in=("MANUAL_BONUS", "MANUAL_DEDUCTION", "REFUND_CLAWBACK", "CHARGEBACK_CLAWBACK"),
            commission_record__status__in=("APPROVED", "PAYABLE"),
            commission_record__payout__isnull=True,
        )
        if record_ids is not None:
            approved_filter &= Q(commission_record__id__in=record_ids)
        paid_clawback_filter = Q(
            adjustment_type__in=("REFUND_CLAWBACK", "CHARGEBACK_CLAWBACK"),
            previous_status="PAID",
        )
        return approved_filter | paid_clawback_filter

    @staticmethod
    def _already_clawed_back_amount(rec: CommissionRecord) -> Decimal:
        total_neg = (
            CommissionAdjustment.objects.filter(
                commission_record=rec,
                adjustment_type__in=("REFUND_CLAWBACK", "CHARGEBACK_CLAWBACK"),
            ).aggregate(s=Sum("amount_delta"))["s"]
            or Decimal("0.00")
        )
        return abs(min(Decimal("0.00"), total_neg))

    @staticmethod
    def reverse_for_order(
        order: Order,
        reason: str,
        actor=None,
        is_chargeback: bool = False,
        partial_refund_amount: Optional[Decimal] = None,
    ) -> Optional[CommissionRecord]:
        """
        Handles automatic commission reversal / ledger clawback when an order is
        refunded, cancelled, or charged back—even if already APPROVED or PAID.
        Keeps rec.commission_amount immutable as original gross earned commission and
        appends delta adjustments into CommissionAdjustment without double-counting.
        """
        if not order:
            return None

        now = timezone.now()
        with transaction.atomic():
            rec = CommissionRecord.objects.select_for_update().filter(order=order).first()
            if not rec or rec.status in ("REVERSED", "REJECTED"):
                return rec

            prev_status = rec.status
            adj_type = "CHARGEBACK_CLAWBACK" if is_chargeback else "REFUND_CLAWBACK"
            already_clawed = CommissionService._already_clawed_back_amount(rec)
            remaining_commission = max(Decimal("0.00"), rec.commission_amount - already_clawed)

            if partial_refund_amount is not None and rec.net_payable_amount > Decimal("0.00"):
                ratio = min(Decimal("1.00"), Decimal(str(partial_refund_amount)) / rec.net_payable_amount)
                if ratio < Decimal("1.00"):
                    clawback = min(
                        remaining_commission,
                        (rec.commission_amount * ratio).quantize(Decimal("0.01")),
                    )
                    if clawback > Decimal("0.00"):
                        adj = CommissionAdjustment.objects.create(
                            commission_record=rec,
                            partner=rec.partner,
                            adjustment_type=adj_type,
                            amount_delta=-clawback,
                            previous_status=prev_status,
                            new_status=prev_status,
                            reason=f"আংশিক রিফান্ড (৳{partial_refund_amount}) সমন্বয়: {reason}",
                            actor=actor,
                        )
                        from apps.commerce.accounting import post_commission_clawback_entry
                        post_commission_clawback_entry(rec, adj, actor=actor)
                    return rec

            # Full reversal: reverse only remaining un-clawed-back balance
            rec.status = "REVERSED"
            rec.reversed_at = now
            rec.save(update_fields=["status", "reversed_at", "updated_at"])

            adj = CommissionAdjustment.objects.create(
                commission_record=rec,
                partner=rec.partner,
                adjustment_type=adj_type,
                amount_delta=-remaining_commission,
                previous_status=prev_status,
                new_status="REVERSED",
                reason=reason or "অর্ডার রিফান্ড বা বাতিলজনিত কমিশন সমন্বয়",
                actor=actor,
            )
            from apps.commerce.accounting import post_commission_clawback_entry
            post_commission_clawback_entry(rec, adj, actor=actor)

            return rec

    @staticmethod
    def adjust_commission(
        commission_id: str,
        adjustment_type: str,
        amount_delta: Decimal,
        reason: str,
        actor,
        new_status: Optional[str] = None,
        ip_address: str = "127.0.0.1",
        user_agent: str = "AdminDashboard",
    ) -> CommissionRecord:
        """
        Admin manual adjustment / approval / rejection with immutable ledger trail & AuditLog.
        Approved or Paid records are never deleted or silently overwritten.
        """
        if not reason or not reason.strip():
            raise PorasunaException(
                code="REASON_REQUIRED",
                message="কমিশন পরিবর্তনের কারণ (Reason) উল্লেখ করা আবশ্যক।",
                status=400,
            )

        now = timezone.now()
        delta = Decimal(str(amount_delta or "0.00")).quantize(Decimal("0.01"))

        with transaction.atomic():
            rec = CommissionRecord.objects.select_for_update().select_related("partner", "order").filter(id=commission_id).first()
            if not rec:
                raise NotFoundException(details={"message": "কমিশন রেকর্ড পাওয়া যায়নি।"})

            prev_status = rec.status
            target_status = (new_status or prev_status).upper()

            if prev_status == "PAID" and target_status not in ("PAID", "REVERSED"):
                raise PorasunaException(
                    code="IMMUTABLE_PAID_RECORD",
                    message="পরিশোধিত কমিশন সরাসরি পরিবর্তন বা মুছে ফেলা যাবে না; প্রয়োজনে রিভার্সাল বা নেগেটিভ লেজার অ্যাডজাস্টমেন্ট করুন।",
                    status=400,
                )

            if target_status != prev_status:
                rec.status = target_status
                if target_status == "APPROVED" and not rec.approved_at:
                    rec.approved_at = now
                    rec.approved_by = actor
                elif target_status == "REVERSED":
                    rec.reversed_at = now

            rec.save()

            adj = CommissionAdjustment.objects.create(
                commission_record=rec,
                partner=rec.partner,
                adjustment_type=adjustment_type,
                amount_delta=delta,
                previous_status=prev_status,
                new_status=rec.status,
                reason=reason.strip(),
                actor=actor,
            )

            from apps.commerce.accounting import get_or_create_partner_party, post_commission_approved_entry, post_journal_entry

            partner_party = get_or_create_partner_party(rec.partner)
            partner_party_id = str(partner_party.id) if partner_party else None

            if prev_status == "PENDING" and rec.status in ("APPROVED", "PAYABLE"):
                already_clawed = CommissionService._already_clawed_back_amount(rec)
                net_accrual = max(Decimal("0.00"), rec.commission_amount - already_clawed)
                post_commission_approved_entry(rec, net_amount=net_accrual, actor=actor)
            elif prev_status in ("APPROVED", "PAYABLE", "PAID") and rec.status in ("REVERSED", "REJECTED") and delta == Decimal("0.00"):
                already_clawed = CommissionService._already_clawed_back_amount(rec)
                unreversed = max(Decimal("0.00"), rec.commission_amount - already_clawed)
                if unreversed > Decimal("0.00"):
                    post_journal_entry(
                        entry_date=timezone.localdate(now),
                        source_type="COMMISSION_CLAWBACK",
                        source_id=str(adj.id),
                        idempotency_key=f"COMMISSION_STATUS_REV:{adj.id}",
                        description=f"Commission status reversal ({prev_status} -> {rec.status}) for {rec.partner.partner_code}",
                        lines=[
                            {"account_code": "2013", "debit": unreversed, "credit": Decimal("0.00"), "memo": reason.strip()[:255], "party_id": partner_party_id},
                            {"account_code": "5020", "debit": Decimal("0.00"), "credit": unreversed, "memo": reason.strip()[:255]},
                        ],
                        order=rec.order,
                        posted_by=actor,
                    )

            if delta != Decimal("0.00") and rec.status in ("APPROVED", "PAYABLE", "PAID"):
                abs_delta = abs(delta)
                if delta > Decimal("0.00"):
                    lines = [
                        {"account_code": "5020", "debit": abs_delta, "credit": Decimal("0.00"), "memo": reason.strip()[:255]},
                        {"account_code": "2013", "debit": Decimal("0.00"), "credit": abs_delta, "memo": reason.strip()[:255], "party_id": partner_party_id},
                    ]
                else:
                    lines = [
                        {"account_code": "2013", "debit": abs_delta, "credit": Decimal("0.00"), "memo": reason.strip()[:255], "party_id": partner_party_id},
                        {"account_code": "5020", "debit": Decimal("0.00"), "credit": abs_delta, "memo": reason.strip()[:255]},
                    ]
                post_journal_entry(
                    entry_date=timezone.localdate(now),
                    source_type="COMMISSION_ADJUSTMENT",
                    source_id=str(adj.id),
                    idempotency_key=f"COMMISSION_ADJ:{adj.id}",
                    description=f"Commission adjustment ({adjustment_type}) on {rec.order.order_number}",
                    lines=lines,
                    order=rec.order,
                    posted_by=actor,
                )

            AuditLog.objects.create(
                actor_user=actor,
                action="COMMISSION_ADJUSTMENT",
                resource_type="CommissionRecord",
                resource_id=str(rec.id),
                ip_address=ip_address or "127.0.0.1",
                user_agent=user_agent or "AdminDashboard",
                payload={
                    "adjustment_id": str(adj.id),
                    "adjustment_type": adjustment_type,
                    "amount_delta": str(delta),
                    "previous_status": prev_status,
                    "new_status": rec.status,
                    "reason": reason.strip(),
                    "order_number": rec.order.order_number,
                    "partner_code": rec.partner.partner_code,
                },
            )

            return rec
