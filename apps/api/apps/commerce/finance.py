# -*- coding: utf-8 -*-
"""
apps/commerce/finance.py
Financial & Accounting aggregation engine for PORASUNA Commerce.
Provides GAAP/IFRS-reconciled metrics without refund double-deduction,
custom date range + previous period comparison, configurable gateway fee rates,
VAT/Tax & monthly closing statements, category & author royalty breakdowns,
real-time pending/failed payment recovery queues, and server-side pagination + CSV exports.
"""

import csv
import io
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, List, Optional, Tuple

from django.db import models
from django.db.models.functions import Coalesce
from django.http import HttpResponse
from django.utils import timezone

from apps.commerce.models import (
    Coupon,
    CouponUsage,
    Invoice,
    Order,
    OrderItem,
    Payment,
    PaymentReceivingAccount,
    PaymentReceivingAccountPeriod,
    Refund,
)
from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.models import AuditLog, PlatformSetting


GATEWAY_DISPLAY_MAP: Dict[str, str] = {
    "bkash": "bKash (অটোমেটিক গেটওয়ে)",
    "nagad": "নগদ (অটোমেটিক গেটওয়ে)",
    "manual_bkash": "বিকাশ (পার্সোনাল — সেন্ড মানি)",
    "merchant_bkash": "বিকাশ (মার্চেন্ট — মেক পেমেন্ট)",
    "manual_nagad": "নগদ (পার্সোনাল — সেন্ড মানি)",
    "merchant_nagad": "নগদ (মার্চেন্ট — মেক পেমেন্ট)",
    "manual_admin": "অ্যাডমিন সরাসরি এন্ট্রি",
    "promo_free": "১০০% কুপন / প্রমো ফ্রি",
}

CORE_GATEWAY_ORDER: List[str] = [
    "bkash",
    "nagad",
    "manual_bkash",
    "merchant_bkash",
    "manual_nagad",
    "merchant_nagad",
    "manual_admin",
    "promo_free",
]

FINANCE_CONFIG_SETTING_ID = "finance_accounting_config"

DEFAULT_GATEWAY_FEE_RATES: Dict[str, float] = {
    "bkash": 1.50,
    "nagad": 1.50,
    "manual_bkash": 0.00,
    "merchant_bkash": 0.00,
    "manual_nagad": 0.00,
    "merchant_nagad": 0.00,
    "manual_admin": 0.00,
    "promo_free": 0.00,
}

DEFAULT_FINANCE_CONFIG: Dict[str, Any] = {
    "gateway_fee_rates": dict(DEFAULT_GATEWAY_FEE_RATES),
    "default_author_royalty_rate": 30.0,
    "author_royalty_overrides": {},
    "vat_rate": 0.0,
    "vat_mode": "inclusive",
}


def _to_decimal(val: Any, fallback: Decimal = Decimal("0.00")) -> Decimal:
    try:
        return Decimal(str(val))
    except (InvalidOperation, TypeError, ValueError):
        return fallback


def _to_quantized_rate(val: Any, min_val: float, max_val: float, label: str) -> float:
    try:
        num = float(val)
    except (TypeError, ValueError):
        raise PorasunaException(
            code="INVALID_FINANCE_CONFIG",
            message=f"{label} অবশ্যই একটি বৈধ সংখ্যা হতে হবে।",
            status=400,
        )
    if num < min_val or num > max_val:
        raise PorasunaException(
            code="INVALID_FINANCE_CONFIG",
            message=f"{label} অবশ্যই {min_val}% থেকে {max_val}% এর মধ্যে হতে হবে।",
            status=400,
        )
    return round(num, 2)


def normalize_finance_config(raw: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Normalizes and fills missing keys in finance accounting config."""
    src = raw if isinstance(raw, dict) else {}
    rates = dict(DEFAULT_GATEWAY_FEE_RATES)
    raw_rates = src.get("gateway_fee_rates")
    if isinstance(raw_rates, dict):
        for k, v in raw_rates.items():
            key = str(k or "").strip().lower()
            if not key:
                continue
            try:
                fval = float(v)
                if 0.0 <= fval <= 25.0:
                    rates[key] = round(fval, 2)
            except (TypeError, ValueError):
                pass

    try:
        def_royalty = float(src.get("default_author_royalty_rate", DEFAULT_FINANCE_CONFIG["default_author_royalty_rate"]))
        def_royalty = round(max(0.0, min(100.0, def_royalty)), 2)
    except (TypeError, ValueError):
        def_royalty = DEFAULT_FINANCE_CONFIG["default_author_royalty_rate"]

    overrides: Dict[str, float] = {}
    raw_ov = src.get("author_royalty_overrides")
    if isinstance(raw_ov, dict):
        for aid, rval in raw_ov.items():
            if not aid:
                continue
            try:
                fval = float(rval)
                if 0.0 <= fval <= 100.0:
                    overrides[str(aid)] = round(fval, 2)
            except (TypeError, ValueError):
                pass

    try:
        vat_rate = float(src.get("vat_rate", 0.0))
        vat_rate = round(max(0.0, min(50.0, vat_rate)), 2)
    except (TypeError, ValueError):
        vat_rate = 0.0

    vat_mode = str(src.get("vat_mode", "inclusive") or "inclusive").strip().lower()
    if vat_mode not in ("inclusive", "exclusive"):
        vat_mode = "inclusive"

    return {
        "gateway_fee_rates": rates,
        "default_author_royalty_rate": def_royalty,
        "author_royalty_overrides": overrides,
        "vat_rate": vat_rate,
        "vat_mode": vat_mode,
    }


def get_finance_accounting_config() -> Dict[str, Any]:
    """Reads admin finance accounting configuration from PlatformSetting with defaults."""
    try:
        setting = PlatformSetting.objects.filter(id=FINANCE_CONFIG_SETTING_ID).first()
        if setting and isinstance(setting.value, dict):
            return normalize_finance_config(setting.value)
    except Exception:
        pass
    return normalize_finance_config(DEFAULT_FINANCE_CONFIG)


def save_finance_accounting_config(
    payload: Dict[str, Any],
    actor_user=None,
    request=None,
) -> Dict[str, Any]:
    """Validates and saves finance configuration to PlatformSetting with AuditLog."""
    current = get_finance_accounting_config()
    rates = dict(current["gateway_fee_rates"])
    if "gateway_fee_rates" in payload and payload["gateway_fee_rates"] is not None:
        if not isinstance(payload["gateway_fee_rates"], dict):
            raise PorasunaException(
                code="INVALID_FINANCE_CONFIG",
                message="গেটওয়ে ফি রেট অবশ্যই কী-ভ্যালু অবজেক্ট হতে হবে।",
                status=400,
            )
        for gw_key, val in payload["gateway_fee_rates"].items():
            clean_key = str(gw_key or "").strip().lower()
            if clean_key:
                rates[clean_key] = _to_quantized_rate(val, 0.0, 25.0, f"গেটওয়ে ফি ({clean_key})")

    default_royalty = current["default_author_royalty_rate"]
    if "default_author_royalty_rate" in payload and payload["default_author_royalty_rate"] is not None:
        default_royalty = _to_quantized_rate(payload["default_author_royalty_rate"], 0.0, 100.0, "ডিফল্ট লেখক রয়্যালটি রেট")

    overrides = dict(current["author_royalty_overrides"])
    if "author_royalty_overrides" in payload and payload["author_royalty_overrides"] is not None:
        if not isinstance(payload["author_royalty_overrides"], dict):
            raise PorasunaException(
                code="INVALID_FINANCE_CONFIG",
                message="লেখক রয়্যালটি ওভাররাইড অবৈধ ফরম্যাটে আছে।",
                status=400,
            )
        overrides = {}
        for aid, rval in payload["author_royalty_overrides"].items():
            if not str(aid or "").strip():
                continue
            if rval is None:
                continue
            overrides[str(aid).strip()] = _to_quantized_rate(rval, 0.0, 100.0, f"লেখক রয়্যালটি ({aid})")

    vat_rate = current["vat_rate"]
    if "vat_rate" in payload and payload["vat_rate"] is not None:
        vat_rate = _to_quantized_rate(payload["vat_rate"], 0.0, 50.0, "ভ্যাট / ট্যাক্স হার")

    vat_mode = current["vat_mode"]
    if "vat_mode" in payload and payload["vat_mode"] is not None:
        vat_mode = str(payload["vat_mode"]).strip().lower()
        if vat_mode not in ("inclusive", "exclusive"):
            raise PorasunaException(
                code="INVALID_FINANCE_CONFIG",
                message="ভ্যাট মোড অবশ্যই inclusive অথবা exclusive হতে হবে।",
                status=400,
            )

    new_value = {
        "gateway_fee_rates": rates,
        "default_author_royalty_rate": default_royalty,
        "author_royalty_overrides": overrides,
        "vat_rate": vat_rate,
        "vat_mode": vat_mode,
    }

    existing = PlatformSetting.objects.filter(id=FINANCE_CONFIG_SETTING_ID).first()
    previous_value = existing.value if existing else None
    setting, created = PlatformSetting.objects.update_or_create(
        id=FINANCE_CONFIG_SETTING_ID,
        defaults={
            "value": new_value,
            "description": "ফাইন্যান্স ও অ্যাকাউন্টিং ফি, ভ্যাট ও লেখক রয়্যালটি কনফিগারেশন",
            "is_public": False,
        },
    )

    try:
        ip = "127.0.0.1"
        ua = ""
        if request:
            from apps.users_auth.api import _normalize_ip_address, get_client_ip
            ip = _normalize_ip_address(get_client_ip(request))
            ua = str(request.META.get("HTTP_USER_AGENT", ""))[:500]
        AuditLog.objects.create(
            actor_user=actor_user,
            action="FINANCE_CONFIG_CREATE" if created else "FINANCE_CONFIG_UPDATE",
            resource_type="PlatformSetting",
            resource_id=setting.id,
            ip_address=ip,
            user_agent=ua,
            payload={
                "previous_value": previous_value,
                "new_value": new_value,
            },
        )
    except Exception:
        pass

    return new_value


def _parse_iso_date(raw: Optional[str]) -> Optional[date]:
    s = str(raw or "").strip()
    if not s:
        return None
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except ValueError:
        raise PorasunaException(
            code="INVALID_DATE_RANGE",
            message=f"অবৈধ তারিখ '{s}'। অনুগ্রহ করে YYYY-MM-DD ফরম্যাটে তারিখ দিন।",
            status=400,
        )


def _resolve_period_bounds(
    period: str,
    now: datetime,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Tuple[str, Optional[datetime], Optional[datetime], Optional[str], Optional[str]]:
    """
    Computes inclusive start/end timestamps in local timezone for presets or custom range.
    Returns (normalized_period, start_dt, end_dt, start_str, end_str).
    """
    local_now = timezone.localtime(now)
    parsed_start = _parse_iso_date(start_date)
    parsed_end = _parse_iso_date(end_date)

    p = (period or "all").strip().lower()
    if parsed_start or parsed_end or p == "custom":
        today_d = local_now.date()
        s_d = parsed_start or parsed_end or today_d
        e_d = parsed_end or parsed_start or today_d
        if s_d > e_d:
            raise PorasunaException(
                code="INVALID_DATE_RANGE",
                message="শুরুর তারিখ শেষের তারিখের পর হতে পারবে না।",
                status=400,
            )
        start_dt = timezone.make_aware(datetime.combine(s_d, datetime.min.time()))
        end_dt = timezone.make_aware(datetime.combine(e_d, datetime.max.time()))
        return "custom", start_dt, end_dt, s_d.strftime("%Y-%m-%d"), e_d.strftime("%Y-%m-%d")

    if p not in ("all", "today", "week", "month", "last_30_days", "year"):
        p = "all"

    if p == "today":
        s_d = local_now.date()
        return p, local_now.replace(hour=0, minute=0, second=0, microsecond=0), None, s_d.strftime("%Y-%m-%d"), s_d.strftime("%Y-%m-%d")
    if p == "week":
        s_d = (local_now - timedelta(days=6)).date()
        return p, timezone.make_aware(datetime.combine(s_d, datetime.min.time())), None, s_d.strftime("%Y-%m-%d"), local_now.date().strftime("%Y-%m-%d")
    if p == "month":
        s_dt = local_now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        return p, s_dt, None, s_dt.date().strftime("%Y-%m-%d"), local_now.date().strftime("%Y-%m-%d")
    if p == "last_30_days":
        s_d = (local_now - timedelta(days=29)).date()
        return p, timezone.make_aware(datetime.combine(s_d, datetime.min.time())), None, s_d.strftime("%Y-%m-%d"), local_now.date().strftime("%Y-%m-%d")
    if p == "year":
        s_dt = local_now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
        return p, s_dt, None, s_dt.date().strftime("%Y-%m-%d"), local_now.date().strftime("%Y-%m-%d")
    return "all", None, None, None, None


def _month_start(dt: datetime) -> datetime:
    return dt.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def _next_month_start(dt: datetime) -> datetime:
    if dt.month == 12:
        return dt.replace(year=dt.year + 1, month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    return dt.replace(month=dt.month + 1, day=1, hour=0, minute=0, second=0, microsecond=0)


def _prev_month_start(dt: datetime) -> datetime:
    if dt.month == 1:
        return dt.replace(year=dt.year - 1, month=12, day=1, hour=0, minute=0, second=0, microsecond=0)
    return dt.replace(month=dt.month - 1, day=1, hour=0, minute=0, second=0, microsecond=0)


def _apply_dt_window(qs, field_name: str, start_dt: Optional[datetime], end_dt: Optional[datetime]):
    if start_dt is not None:
        qs = qs.filter(**{f"{field_name}__gte": start_dt})
    if end_dt is not None:
        qs = qs.filter(**{f"{field_name}__lte": end_dt})
    return qs


def _resolve_previous_window(
    period: str,
    start_dt: Optional[datetime],
    end_dt: Optional[datetime],
    now: datetime,
) -> Optional[Tuple[datetime, datetime, str]]:
    """Computes the preceding comparison window and Bengali label for delta KPIs."""
    if period == "all" or start_dt is None:
        return None
    local_now = timezone.localtime(now)
    eff_end = end_dt or local_now

    if period == "today":
        prev_start = start_dt - timedelta(days=1)
        prev_end = timezone.make_aware(datetime.combine(prev_start.date(), datetime.max.time()))
        return prev_start, prev_end, "গতকালের তুলনায়"
    if period == "week":
        prev_end = start_dt - timedelta(microseconds=1)
        prev_start = start_dt - timedelta(days=7)
        return prev_start, prev_end, "আগের ৭ দিনের তুলনায়"
    if period == "last_30_days":
        prev_end = start_dt - timedelta(microseconds=1)
        prev_start = start_dt - timedelta(days=30)
        return prev_start, prev_end, "পূর্ববর্তী ৩০ দিনের তুলনায়"
    if period == "month":
        prev_start = _prev_month_start(start_dt)
        prev_end = start_dt - timedelta(microseconds=1)
        return prev_start, prev_end, "গত মাসের তুলনায়"
    if period == "year":
        prev_start = start_dt.replace(year=start_dt.year - 1, month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
        prev_end = start_dt - timedelta(microseconds=1)
        return prev_start, prev_end, "গত বছরের তুলনায়"

    # custom range: exact same span of days directly preceding start_dt
    num_days = (eff_end.date() - start_dt.date()).days + 1
    prev_end = start_dt - timedelta(microseconds=1)
    prev_start_date = start_dt.date() - timedelta(days=num_days)
    prev_start = timezone.make_aware(datetime.combine(prev_start_date, datetime.min.time()))
    return prev_start, prev_end, "পূর্ববর্তী সময়কালের তুলনায়"


def _calculate_vat_metrics(net_revenue: Decimal, vat_rate: float, vat_mode: str) -> Tuple[Decimal, Decimal]:
    """Calculates (taxable_sales, vat_amount) cleanly for inclusive vs exclusive VAT modes."""
    r = Decimal(str(vat_rate))
    if r <= Decimal("0.00") or net_revenue <= Decimal("0.00"):
        return net_revenue.quantize(Decimal("0.01")), Decimal("0.00")
    if vat_mode == "exclusive":
        vat_amt = (net_revenue * r / Decimal("100")).quantize(Decimal("0.01"))
        return net_revenue.quantize(Decimal("0.01")), vat_amt
    # inclusive
    vat_amt = (net_revenue * r / (Decimal("100") + r)).quantize(Decimal("0.01"))
    taxable = (net_revenue - vat_amt).quantize(Decimal("0.01"))
    return taxable, vat_amt


def _compute_gateway_fee_sum(collected_payments_qs, fee_rates: Dict[str, float]) -> Decimal:
    """Computes total gateway fee across collected payments grouped by gateway using configured rates."""
    total_fee = Decimal("0.00")
    gw_sums = collected_payments_qs.values("gateway").annotate(total=models.Sum("amount"))
    for row in gw_sums:
        gw_key = row["gateway"] or ""
        gw_amt = row["total"] or Decimal("0.00")
        default_rate = 1.50 if gw_key in ("bkash", "nagad") else 0.00
        rate = Decimal(str(fee_rates.get(gw_key, default_rate)))
        total_fee += (gw_amt * rate / Decimal("100")).quantize(Decimal("0.01"))
    return total_fee.quantize(Decimal("0.01"))


def _compute_ad_spend_for_window(start_dt: Optional[datetime], end_dt: Optional[datetime]) -> Decimal:
    try:
        from apps.marketing.models import MarketingCampaign
        camp_qs = MarketingCampaign.objects.all()
        if start_dt is not None:
            camp_qs = camp_qs.filter(recorded_date__gte=timezone.localtime(start_dt).date())
        if end_dt is not None:
            camp_qs = camp_qs.filter(recorded_date__lte=timezone.localtime(end_dt).date())
        return camp_qs.aggregate(s=models.Sum("daily_ad_spend"))["s"] or Decimal("0.00")
    except Exception:
        return Decimal("0.00")


def _compute_window_core_metrics(
    start_dt: Optional[datetime],
    end_dt: Optional[datetime],
    config: Dict[str, Any],
) -> Dict[str, Any]:
    """Shared accounting core calculator reused by active KPIs, comparisons, and monthly closings."""
    fulfilled_orders_qs = _apply_dt_window(
        Order.objects.filter(order_status__in=["COMPLETED", "REFUNDED"]).annotate(
            effective_at=Coalesce("completed_at", "created_at")
        ),
        "effective_at",
        start_dt,
        end_dt,
    )
    collected_payments_qs = _apply_dt_window(
        Payment.objects.filter(status__in=["SUCCESS", "REFUNDED"]).annotate(
            effective_at=Coalesce("verified_at", "created_at")
        ),
        "effective_at",
        start_dt,
        end_dt,
    )
    completed_refunds_qs = _apply_dt_window(
        Refund.objects.filter(status="COMPLETED"),
        "created_at",
        start_dt,
        end_dt,
    )

    gross_sales = fulfilled_orders_qs.aggregate(s=models.Sum("subtotal_amount"))["s"] or Decimal("0.00")
    total_discounts = fulfilled_orders_qs.aggregate(s=models.Sum("discount_amount"))["s"] or Decimal("0.00")
    net_sales = gross_sales - total_discounts

    total_collected = collected_payments_qs.aggregate(s=models.Sum("amount"))["s"] or Decimal("0.00")
    total_refunded = completed_refunds_qs.aggregate(s=models.Sum("amount"))["s"] or Decimal("0.00")
    net_revenue = total_collected - total_refunded

    active_orders = fulfilled_orders_qs.filter(order_status="COMPLETED")
    completed_cnt = active_orders.count()
    refunded_cnt = fulfilled_orders_qs.filter(order_status="REFUNDED").count()
    active_sales_sum = active_orders.aggregate(s=models.Sum("payable_amount"))["s"] or Decimal("0.00")
    aov = (active_sales_sum / completed_cnt).quantize(Decimal("0.01")) if completed_cnt > 0 else Decimal("0.00")

    est_gateway_fee = _compute_gateway_fee_sum(collected_payments_qs, config["gateway_fee_rates"])
    total_ad_spend = _compute_ad_spend_for_window(start_dt, end_dt)
    taxable_sales, vat_amount = _calculate_vat_metrics(net_revenue, config["vat_rate"], config["vat_mode"])
    operating_net_profit = (net_revenue - vat_amount - est_gateway_fee - total_ad_spend).quantize(Decimal("0.01"))

    return {
        "gross_sales": gross_sales,
        "total_discounts": total_discounts,
        "net_sales": net_sales,
        "total_collected": total_collected,
        "total_refunded": total_refunded,
        "net_revenue": net_revenue,
        "estimated_gateway_fee": est_gateway_fee,
        "total_ad_spend": total_ad_spend,
        "taxable_sales": taxable_sales,
        "vat_amount": vat_amount,
        "operating_net_profit": operating_net_profit,
        "completed_orders_count": completed_cnt,
        "refunded_orders_count": refunded_cnt,
        "average_order_value": aov,
    }


def _pct_delta(cur: Decimal, prev: Decimal) -> Dict[str, Any]:
    if prev == Decimal("0.00"):
        delta = 100.0 if cur > Decimal("0.00") else (-100.0 if cur < Decimal("0.00") else 0.0)
    else:
        delta = round(float(((cur - prev) / abs(prev)) * Decimal("100")), 1)
    direction = "up" if delta > 0 else ("down" if delta < 0 else "flat")
    return {
        "current": str(cur),
        "previous": str(prev),
        "delta_pct": delta,
        "direction": direction,
    }


def _build_trend_buckets(
    period: str,
    now: datetime,
    start_dt: Optional[datetime],
    end_dt: Optional[datetime],
    fulfilled_orders_base,
    collected_payments_base,
    completed_refunds_base,
) -> Tuple[str, List[Dict[str, Any]]]:
    """
    Builds dynamic daily or monthly trend buckets matching the active preset or custom date range
    so bucket totals reconcile cleanly with period KPIs.
    """
    local_now = timezone.localtime(now)
    today_date = local_now.date()

    use_daily = period in ("today", "week", "month", "last_30_days")
    if period == "custom" and start_dt is not None:
        eff_end_d = (timezone.localtime(end_dt).date() if end_dt else today_date)
        span_days = (eff_end_d - timezone.localtime(start_dt).date()).days + 1
        use_daily = span_days <= 45

    if use_daily:
        if period == "custom" and start_dt is not None:
            start_date = timezone.localtime(start_dt).date()
            end_date = timezone.localtime(end_dt).date() if end_dt else today_date
        elif period == "today":
            start_date = today_date
            end_date = today_date
        elif period == "week":
            start_date = today_date - timedelta(days=6)
            end_date = today_date
        elif period == "month":
            start_date = today_date.replace(day=1)
            end_date = today_date
        else:
            start_date = today_date - timedelta(days=29)
            end_date = today_date

        win_start = timezone.make_aware(datetime.combine(start_date, datetime.min.time()))
        win_end = timezone.make_aware(datetime.combine(end_date, datetime.max.time()))

        daily_orders: Dict[Any, Dict[str, Any]] = {}
        for eff_dt, sub_amt, disc_amt in (
            fulfilled_orders_base.filter(effective_at__range=(win_start, win_end))
            .values_list("effective_at", "subtotal_amount", "discount_amount")
        ):
            if eff_dt is None:
                continue
            aware_dt = timezone.make_aware(eff_dt) if timezone.is_naive(eff_dt) else eff_dt
            d_key = timezone.localtime(aware_dt).date()
            slot = daily_orders.setdefault(d_key, {"gross": Decimal("0.00"), "disc": Decimal("0.00"), "cnt": 0})
            slot["gross"] += sub_amt or Decimal("0.00")
            slot["disc"] += disc_amt or Decimal("0.00")
            slot["cnt"] += 1

        daily_collected: Dict[Any, Decimal] = {}
        for eff_dt, amt in (
            collected_payments_base.filter(effective_at__range=(win_start, win_end))
            .values_list("effective_at", "amount")
        ):
            if eff_dt is None:
                continue
            aware_dt = timezone.make_aware(eff_dt) if timezone.is_naive(eff_dt) else eff_dt
            d_key = timezone.localtime(aware_dt).date()
            daily_collected[d_key] = daily_collected.get(d_key, Decimal("0.00")) + (amt or Decimal("0.00"))

        daily_refunded: Dict[Any, Decimal] = {}
        for cr_dt, amt in (
            completed_refunds_base.filter(created_at__range=(win_start, win_end))
            .values_list("created_at", "amount")
        ):
            if cr_dt is None:
                continue
            aware_dt = timezone.make_aware(cr_dt) if timezone.is_naive(cr_dt) else cr_dt
            d_key = timezone.localtime(aware_dt).date()
            daily_refunded[d_key] = daily_refunded.get(d_key, Decimal("0.00")) + (amt or Decimal("0.00"))

        buckets: List[Dict[str, Any]] = []
        cur_date = start_date
        while cur_date <= end_date:
            o_slot = daily_orders.get(cur_date)
            day_gross = o_slot["gross"] if o_slot else Decimal("0.00")
            day_disc = o_slot["disc"] if o_slot else Decimal("0.00")
            day_net = day_gross - day_disc
            day_cnt = o_slot["cnt"] if o_slot else 0
            day_collected = daily_collected.get(cur_date, Decimal("0.00"))
            day_refunded = daily_refunded.get(cur_date, Decimal("0.00"))

            buckets.append({
                "date": cur_date.strftime("%Y-%m-%d"),
                "display_date": cur_date.strftime("%b %d"),
                "gross_sales": str(day_gross),
                "discount_amount": str(day_disc),
                "net_sales": str(day_net),
                "collected": str(day_collected),
                "refunded_amount": str(day_refunded),
                "net_revenue": str(day_collected - day_refunded),
                "orders_count": day_cnt,
            })
            cur_date += timedelta(days=1)

        return "daily", buckets

    cur_month = _month_start(timezone.localtime(end_dt) if (period == "custom" and end_dt) else local_now)
    if period == "custom" and start_dt is not None:
        start_month = _month_start(timezone.localtime(start_dt))
    elif period == "year":
        start_month = local_now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    else:
        earliest_ord = fulfilled_orders_base.order_by("effective_at").values_list("effective_at", flat=True).first()
        earliest_pay = collected_payments_base.order_by("effective_at").values_list("effective_at", flat=True).first()
        candidates = [d for d in (earliest_ord, earliest_pay) if d is not None]
        if candidates:
            earliest = min(candidates)
            if timezone.is_naive(earliest):
                earliest = timezone.make_aware(earliest)
            earliest_m = _month_start(timezone.localtime(earliest))
            min_cap = cur_month.replace(year=max(2020, cur_month.year - 3))
            start_month = max(earliest_m, min_cap)
        else:
            start_month = cur_month

    win_month_start = start_month
    win_month_end = _next_month_start(cur_month)

    monthly_orders: Dict[Tuple[int, int], Dict[str, Any]] = {}
    for eff_dt, sub_amt, disc_amt in (
        fulfilled_orders_base.filter(effective_at__gte=win_month_start, effective_at__lt=win_month_end)
        .values_list("effective_at", "subtotal_amount", "discount_amount")
    ):
        if eff_dt is None:
            continue
        aware_dt = timezone.make_aware(eff_dt) if timezone.is_naive(eff_dt) else eff_dt
        l_dt = timezone.localtime(aware_dt)
        m_key = (l_dt.year, l_dt.month)
        slot = monthly_orders.setdefault(m_key, {"gross": Decimal("0.00"), "disc": Decimal("0.00"), "cnt": 0})
        slot["gross"] += sub_amt or Decimal("0.00")
        slot["disc"] += disc_amt or Decimal("0.00")
        slot["cnt"] += 1

    monthly_collected: Dict[Tuple[int, int], Decimal] = {}
    for eff_dt, amt in (
        collected_payments_base.filter(effective_at__gte=win_month_start, effective_at__lt=win_month_end)
        .values_list("effective_at", "amount")
    ):
        if eff_dt is None:
            continue
        aware_dt = timezone.make_aware(eff_dt) if timezone.is_naive(eff_dt) else eff_dt
        l_dt = timezone.localtime(aware_dt)
        m_key = (l_dt.year, l_dt.month)
        monthly_collected[m_key] = monthly_collected.get(m_key, Decimal("0.00")) + (amt or Decimal("0.00"))

    monthly_refunded: Dict[Tuple[int, int], Decimal] = {}
    for cr_dt, amt in (
        completed_refunds_base.filter(created_at__gte=win_month_start, created_at__lt=win_month_end)
        .values_list("created_at", "amount")
    ):
        if cr_dt is None:
            continue
        aware_dt = timezone.make_aware(cr_dt) if timezone.is_naive(cr_dt) else cr_dt
        l_dt = timezone.localtime(aware_dt)
        m_key = (l_dt.year, l_dt.month)
        monthly_refunded[m_key] = monthly_refunded.get(m_key, Decimal("0.00")) + (amt or Decimal("0.00"))

    buckets = []
    iter_month = start_month
    while iter_month <= cur_month:
        m_key = (iter_month.year, iter_month.month)
        o_slot = monthly_orders.get(m_key)
        m_gross = o_slot["gross"] if o_slot else Decimal("0.00")
        m_disc = o_slot["disc"] if o_slot else Decimal("0.00")
        m_net = m_gross - m_disc
        m_cnt = o_slot["cnt"] if o_slot else 0
        m_collected = monthly_collected.get(m_key, Decimal("0.00"))
        m_refunded = monthly_refunded.get(m_key, Decimal("0.00"))

        buckets.append({
            "date": iter_month.strftime("%Y-%m"),
            "display_date": iter_month.strftime("%b %Y"),
            "gross_sales": str(m_gross),
            "discount_amount": str(m_disc),
            "net_sales": str(m_net),
            "collected": str(m_collected),
            "refunded_amount": str(m_refunded),
            "net_revenue": str(m_collected - m_refunded),
            "orders_count": m_cnt,
        })
        iter_month = _next_month_start(iter_month)

    return "monthly", buckets


def _build_monthly_closing_statements(
    monthly_trend_buckets: List[Dict[str, Any]],
    start_dt: Optional[datetime],
    end_dt: Optional[datetime],
    config: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """
    Produces monthly Tax/VAT & Invoice audit reconciliation closing statements.
    """
    now = timezone.now()
    local_now = timezone.localtime(now)

    # Determine month list cleanly
    month_starts: List[datetime] = []
    if len(monthly_trend_buckets) > 0 and len(monthly_trend_buckets[0]["date"]) == 7:
        for b in monthly_trend_buckets:
            y, m = map(int, b["date"].split("-"))
            month_starts.append(timezone.make_aware(datetime(y, m, 1)))
    else:
        base_orders = _apply_dt_window(
            Order.objects.filter(order_status__in=["COMPLETED", "REFUNDED"]).annotate(
                effective_at=Coalesce("completed_at", "created_at")
            ),
            "effective_at",
            start_dt,
            end_dt,
        )
        seen_months = set()
        for dt_val in base_orders.values_list("effective_at", flat=True):
            if dt_val is None:
                continue
            ld = timezone.localtime(dt_val)
            seen_months.add((ld.year, ld.month))
        if not seen_months:
            seen_months.add((local_now.year, local_now.month))
        for y, m in sorted(seen_months):
            month_starts.append(timezone.make_aware(datetime(y, m, 1)))

    statements: List[Dict[str, Any]] = []
    for m_start in reversed(month_starts):
        m_end = _next_month_start(m_start) - timedelta(microseconds=1)
        eff_start = max(m_start, start_dt) if start_dt else m_start
        eff_end = min(m_end, end_dt) if end_dt else m_end
        if eff_start > eff_end:
            continue

        core = _compute_window_core_metrics(eff_start, eff_end, config)

        month_orders_qs = _apply_dt_window(
            Order.objects.filter(order_status__in=["COMPLETED", "REFUNDED"]).annotate(
                effective_at=Coalesce("completed_at", "created_at")
            ),
            "effective_at",
            eff_start,
            eff_end,
        )
        total_settled_orders = month_orders_qs.count()
        invoiced_qs = Invoice.objects.filter(order__in=month_orders_qs)
        invoiced_orders_cnt = invoiced_qs.values("order_id").distinct().count()
        total_invoiced_amt = invoiced_qs.aggregate(s=models.Sum("total_amount"))["s"] or Decimal("0.00")
        missing_invoice_cnt = max(0, total_settled_orders - invoiced_orders_cnt)

        # Skip completely empty future/historical zero months unless it's current month or only 1 month
        if total_settled_orders == 0 and core["total_collected"] == Decimal("0.00") and len(month_starts) > 1:
            continue

        status = "VERIFIED" if missing_invoice_cnt == 0 else "ATTENTION"
        statements.append({
            "month_key": m_start.strftime("%Y-%m"),
            "month_label": m_start.strftime("%b %Y"),
            "completed_orders_count": core["completed_orders_count"],
            "refunded_orders_count": core["refunded_orders_count"],
            "invoiced_orders_count": invoiced_orders_cnt,
            "missing_invoice_count": missing_invoice_cnt,
            "total_invoiced_amount": str(total_invoiced_amt),
            "gross_sales": str(core["gross_sales"]),
            "total_discounts": str(core["total_discounts"]),
            "net_sales": str(core["net_sales"]),
            "collected_cash": str(core["total_collected"]),
            "refunded_amount": str(core["total_refunded"]),
            "net_revenue": str(core["net_revenue"]),
            "taxable_sales": str(core["taxable_sales"]),
            "vat_rate": config["vat_rate"],
            "vat_amount": str(core["vat_amount"]),
            "gateway_fee_amount": str(core["estimated_gateway_fee"]),
            "ad_spend": str(core["total_ad_spend"]),
            "operating_net_profit": str(core["operating_net_profit"]),
            "reconciliation_status": status,
        })

    return statements


def _coupon_validity_status(coupon: Coupon, now: datetime) -> str:
    if not coupon.is_active:
        return "INACTIVE"
    if coupon.valid_from > now:
        return "UPCOMING"
    if coupon.valid_until < now:
        return "EXPIRED"
    return "ACTIVE"


def _compute_product_breakdowns(
    items_qs,
    combo_orders_qs,
    config: Dict[str, Any],
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]], Decimal]:
    """
    Computes single books (with category & author royalty), combo bundles,
    category sales breakdown, and author royalty breakdown from completed OrderItems.
    """
    def_royalty = float(config.get("default_author_royalty_rate", 30.0))
    overrides = config.get("author_royalty_overrides", {})

    top_books_qs = (
        items_qs.values(
            "ebook__id",
            "ebook__title",
            "ebook__category__id",
            "ebook__category__name",
            "ebook__author__id",
            "ebook__author__name",
        )
        .annotate(
            units_sold=models.Count("id"),
            unique_buyers=models.Count("order__user", distinct=True),
            gross_amount=models.Sum("unit_price"),
            revenue=models.Sum("final_price"),
        )
        .order_by("-revenue", "-units_sold")
    )

    # Precompute partial refunds attributed to completed orders containing each book (no N+1)
    book_partial_refunds: Dict[str, Decimal] = {}
    book_order_ids = list(items_qs.values_list("order_id", flat=True).distinct())
    if book_order_ids:
        order_refund_rows = (
            Refund.objects.filter(order_id__in=book_order_ids, status="COMPLETED")
            .values("order_id")
            .annotate(total=models.Sum("amount"))
        )
        refund_by_order = {
            r["order_id"]: (r["total"] or Decimal("0.00"))
            for r in order_refund_rows
            if (r["total"] or Decimal("0.00")) > 0
        }
        if refund_by_order:
            items_in_ref_orders = list(
                items_qs.filter(order_id__in=list(refund_by_order.keys())).values(
                    "order_id", "ebook_id", "final_price"
                )
            )
            order_items_grouped: Dict[Any, List[Dict[str, Any]]] = {}
            for row in items_in_ref_orders:
                order_items_grouped.setdefault(row["order_id"], []).append(row)
            for oid, ref_amt in refund_by_order.items():
                rows_for_ord = order_items_grouped.get(oid, [])
                if not rows_for_ord:
                    continue
                total_final = sum((r["final_price"] or Decimal("0.00")) for r in rows_for_ord)
                count_items = len(rows_for_ord)
                for r in rows_for_ord:
                    fp = r["final_price"] or Decimal("0.00")
                    if total_final > 0:
                        share = (ref_amt * fp / total_final).quantize(Decimal("0.01"))
                    else:
                        share = (ref_amt / Decimal(str(count_items))).quantize(Decimal("0.01"))
                    if fp > 0 and share > fp:
                        share = fp
                    bid_key = str(r["ebook_id"])
                    book_partial_refunds[bid_key] = book_partial_refunds.get(bid_key, Decimal("0.00")) + share

    # Count fully refunded orders per book within the same effective date window (if inferable)
    book_refunded_counts: Dict[str, int] = {}
    book_window_bounds = (
        getattr(items_qs, "_porasuna_start_dt", None),
        getattr(items_qs, "_porasuna_end_dt", None),
    )
    refunded_items_qs = _apply_dt_window(
        OrderItem.objects.filter(order__order_status="REFUNDED").annotate(
            effective_at=Coalesce("order__completed_at", "order__created_at")
        ),
        "effective_at",
        book_window_bounds[0],
        book_window_bounds[1],
    )
    for r in refunded_items_qs.values("ebook_id").annotate(cnt=models.Count("id")):
        book_refunded_counts[str(r["ebook_id"])] = int(r["cnt"] or 0)

    top_books: List[Dict[str, Any]] = []
    cat_acc: Dict[str, Dict[str, Any]] = {}
    auth_acc: Dict[str, Dict[str, Any]] = {}
    total_book_rev = Decimal("0.00")
    total_royalties = Decimal("0.00")

    for b in top_books_qs:
        bid = str(b["ebook__id"])
        cat_id = str(b["ebook__category__id"]) if b["ebook__category__id"] else "uncategorized"
        cat_name = b["ebook__category__name"] or "অনির্ধারিত ক্যাটাগরি"
        auth_id = str(b["ebook__author__id"]) if b["ebook__author__id"] else "unknown"
        auth_name = b["ebook__author__name"] or "অজানা লেখক"
        units = int(b["units_sold"] or 0)
        uniq_buyers = int(b["unique_buyers"] or 0)
        gross = b["gross_amount"] or Decimal("0.00")
        rev = b["revenue"] or Decimal("0.00")
        disc = max(Decimal("0.00"), gross - rev)
        ref_amt = book_partial_refunds.get(bid, Decimal("0.00")).quantize(Decimal("0.01"))
        net_rev = max(Decimal("0.00"), rev - ref_amt).quantize(Decimal("0.01"))
        ref_ord_cnt = book_refunded_counts.get(bid, 0)

        rate = float(overrides.get(auth_id, def_royalty))
        royalty_amt = (rev * Decimal(str(rate)) / Decimal("100")).quantize(Decimal("0.01"))
        platform_net = (rev - royalty_amt).quantize(Decimal("0.01"))

        total_book_rev += rev
        total_royalties += royalty_amt

        top_books.append({
            "id": bid,
            "title": b["ebook__title"] or "অজানা ই-বুক",
            "category_id": cat_id,
            "category_name": cat_name,
            "author_id": auth_id,
            "author_name": auth_name,
            "units_sold": units,
            "unique_buyers": uniq_buyers,
            "gross_amount": str(gross),
            "discount_amount": str(disc),
            "revenue": str(rev),
            "refunded_amount": str(ref_amt),
            "refunded_orders_count": ref_ord_cnt,
            "net_revenue": str(net_rev),
            "royalty_rate": round(rate, 2),
            "royalty_amount": str(royalty_amt),
            "platform_net_revenue": str(platform_net),
        })

        if cat_id not in cat_acc:
            cat_acc[cat_id] = {
                "id": cat_id,
                "name": cat_name,
                "books_count": 0,
                "units_sold": 0,
                "gross_amount": Decimal("0.00"),
                "discount_amount": Decimal("0.00"),
                "revenue": Decimal("0.00"),
            }
        cat_acc[cat_id]["books_count"] += 1
        cat_acc[cat_id]["units_sold"] += units
        cat_acc[cat_id]["gross_amount"] += gross
        cat_acc[cat_id]["discount_amount"] += disc
        cat_acc[cat_id]["revenue"] += rev

        if auth_id not in auth_acc:
            auth_acc[auth_id] = {
                "author_id": auth_id,
                "author_name": auth_name,
                "books_count": 0,
                "units_sold": 0,
                "gross_amount": Decimal("0.00"),
                "revenue": Decimal("0.00"),
                "royalty_rate": round(rate, 2),
                "royalty_payable": Decimal("0.00"),
                "platform_share": Decimal("0.00"),
            }
        auth_acc[auth_id]["books_count"] += 1
        auth_acc[auth_id]["units_sold"] += units
        auth_acc[auth_id]["gross_amount"] += gross
        auth_acc[auth_id]["revenue"] += rev
        auth_acc[auth_id]["royalty_payable"] += royalty_amt
        auth_acc[auth_id]["platform_share"] += platform_net

    category_sales: List[Dict[str, Any]] = []
    for c in sorted(cat_acc.values(), key=lambda x: x["revenue"], reverse=True):
        share = round(float((c["revenue"] / total_book_rev) * 100), 1) if total_book_rev > 0 else 0.0
        category_sales.append({
            "id": c["id"],
            "name": c["name"],
            "books_count": c["books_count"],
            "units_sold": c["units_sold"],
            "gross_amount": str(c["gross_amount"]),
            "discount_amount": str(c["discount_amount"]),
            "revenue": str(c["revenue"]),
            "share_percentage": share,
        })

    author_royalties: List[Dict[str, Any]] = []
    for a in sorted(auth_acc.values(), key=lambda x: x["revenue"], reverse=True):
        author_royalties.append({
            "author_id": a["author_id"],
            "author_name": a["author_name"],
            "books_count": a["books_count"],
            "units_sold": a["units_sold"],
            "gross_amount": str(a["gross_amount"]),
            "revenue": str(a["revenue"]),
            "royalty_rate": a["royalty_rate"],
            "royalty_payable": str(a["royalty_payable"]),
            "platform_share": str(a["platform_share"]),
        })

    combo_sales_qs = (
        combo_orders_qs.values("combo__id", "combo_title", "combo__title")
        .annotate(
            units_sold=models.Count("id"),
            unique_buyers=models.Count("user", distinct=True),
            gross_amount=models.Sum("subtotal_amount"),
            discount_amount=models.Sum("discount_amount"),
            revenue=models.Sum("payable_amount"),
        )
        .order_by("-revenue", "-units_sold")
    )
    combo_partial_refunds: Dict[str, Decimal] = {}
    combo_order_ids = list(combo_orders_qs.values_list("id", flat=True))
    if combo_order_ids:
        for r in (
            Refund.objects.filter(order_id__in=combo_order_ids, status="COMPLETED")
            .values("order__combo_id")
            .annotate(total=models.Sum("amount"))
        ):
            cid_key = str(r["order__combo_id"])
            combo_partial_refunds[cid_key] = (r["total"] or Decimal("0.00")).quantize(Decimal("0.01"))

    combo_window_bounds = (
        getattr(combo_orders_qs, "_porasuna_start_dt", None),
        getattr(combo_orders_qs, "_porasuna_end_dt", None),
    )
    combo_refunded_counts: Dict[str, int] = {}
    refunded_combos_qs = _apply_dt_window(
        Order.objects.filter(order_status="REFUNDED", combo__isnull=False).annotate(
            effective_at=Coalesce("completed_at", "created_at")
        ),
        "effective_at",
        combo_window_bounds[0],
        combo_window_bounds[1],
    )
    for r in refunded_combos_qs.values("combo_id").annotate(cnt=models.Count("id")):
        combo_refunded_counts[str(r["combo_id"])] = int(r["cnt"] or 0)

    combo_sales = []
    for c in combo_sales_qs:
        cid = str(c["combo__id"])
        rev = (c["revenue"] or Decimal("0.00")).quantize(Decimal("0.01"))
        ref_amt = combo_partial_refunds.get(cid, Decimal("0.00")).quantize(Decimal("0.01"))
        net_rev = max(Decimal("0.00"), rev - ref_amt).quantize(Decimal("0.01"))
        combo_sales.append({
            "id": cid,
            "title": c["combo_title"] or c["combo__title"] or "কম্বো প্যাকেজ",
            "units_sold": int(c["units_sold"] or 0),
            "unique_buyers": int(c["unique_buyers"] or 0),
            "gross_amount": str(c["gross_amount"] or Decimal("0.00")),
            "discount_amount": str(c["discount_amount"] or Decimal("0.00")),
            "revenue": str(rev),
            "refunded_amount": str(ref_amt),
            "refunded_orders_count": combo_refunded_counts.get(cid, 0),
            "net_revenue": str(net_rev),
        })

    return top_books, combo_sales, category_sales, author_royalties, total_royalties.quantize(Decimal("0.01"))


def _resolve_payment_account_type(pay: Payment) -> Optional[str]:
    if pay.gateway in ("merchant_bkash", "merchant_nagad"):
        return "merchant"
    if pay.gateway in ("manual_bkash", "manual_nagad"):
        return "personal"
    if getattr(pay, "receiving_account", None):
        return pay.receiving_account.account_type
    return None


def _resolve_payment_method_code(pay: Payment) -> str:
    if pay.gateway in ("bkash", "manual_bkash", "merchant_bkash"):
        return "BKASH"
    if pay.gateway in ("nagad", "manual_nagad", "merchant_nagad"):
        return "NAGAD"
    return pay.gateway.upper()


def _serialize_payment_row(pay: Payment) -> Dict[str, Any]:
    resp = pay.raw_gateway_response if isinstance(pay.raw_gateway_response, dict) else {}
    ord_obj = pay.order
    usr = ord_obj.user if ord_obj else None
    recv_num = pay.receiving_account_number or resp.get("receiving_account_number")
    receipt = getattr(pay, "receipt", None)
    return {
        "id": str(pay.id),
        "payment_id": pay.payment_id,
        "order_id": str(ord_obj.id) if ord_obj else None,
        "order_number": ord_obj.order_number if ord_obj else "N/A",
        "order_status": ord_obj.order_status if ord_obj else "N/A",
        "gateway": pay.gateway,
        "gateway_name": GATEWAY_DISPLAY_MAP.get(pay.gateway, pay.gateway.replace("_", " ").upper()),
        "payment_method": _resolve_payment_method_code(pay),
        "account_type": _resolve_payment_account_type(pay),
        "transaction_id": pay.transaction_id or "-",
        "sender_phone": pay.sender_phone or resp.get("sender_phone") or (usr.phone if usr else "-"),
        "receiving_account_id": str(pay.receiving_account_id) if pay.receiving_account_id else None,
        "receiving_account_number": recv_num or "-",
        "receipt_number": receipt.invoice_number if receipt else None,
        "receipt_status": receipt.receipt_status if receipt else None,
        "customer_name": f"{usr.first_name} {usr.last_name or ''}".strip() if usr else "Customer",
        "customer_contact": (usr.email or usr.phone) if usr else "-",
        "amount": str(pay.amount),
        "status": pay.status,
        "raw_gateway_response": resp,
        "submitted_at": pay.submitted_at.strftime("%b %d, %Y, %I:%M %p") if pay.submitted_at else None,
        "verified_at": pay.verified_at.strftime("%b %d, %Y, %I:%M %p") if pay.verified_at else None,
        "created_at": pay.created_at.strftime("%b %d, %Y, %I:%M %p"),
    }


def compute_financial_summary(
    period: str = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Computes complete financial summary, custom date range + previous period comparison,
    configurable gateway fees, VAT/Tax & monthly closing statements,
    category & author royalty breakdowns, pending/failed payment recovery queue,
    and marketing Net Profit / ROAS integration.
    """
    now = timezone.now()
    p, start_dt, end_dt, start_str, end_str = _resolve_period_bounds(period, now, start_date, end_date)
    config = get_finance_accounting_config()
    fee_rates = config["gateway_fee_rates"]

    fulfilled_orders_qs = _apply_dt_window(
        Order.objects.filter(order_status__in=["COMPLETED", "REFUNDED"]).annotate(
            effective_at=Coalesce("completed_at", "created_at")
        ),
        "effective_at",
        start_dt,
        end_dt,
    )
    pending_orders_qs = _apply_dt_window(Order.objects.filter(order_status="PENDING"), "created_at", start_dt, end_dt)

    payments_all_qs = _apply_dt_window(Payment.objects.all(), "created_at", start_dt, end_dt)
    collected_payments_qs = _apply_dt_window(
        Payment.objects.filter(status__in=["SUCCESS", "REFUNDED"]).annotate(
            effective_at=Coalesce("verified_at", "created_at")
        ),
        "effective_at",
        start_dt,
        end_dt,
    )

    completed_refunds_qs = _apply_dt_window(Refund.objects.filter(status="COMPLETED"), "created_at", start_dt, end_dt)
    pending_refunds_qs = _apply_dt_window(Refund.objects.filter(status="PENDING"), "created_at", start_dt, end_dt)
    all_refunds_qs = _apply_dt_window(Refund.objects.all(), "created_at", start_dt, end_dt)

    items_qs = _apply_dt_window(
        OrderItem.objects.filter(order__order_status="COMPLETED").annotate(
            effective_at=Coalesce("order__completed_at", "order__created_at")
        ),
        "effective_at",
        start_dt,
        end_dt,
    )
    items_qs._porasuna_start_dt = start_dt
    items_qs._porasuna_end_dt = end_dt
    combo_orders_qs = _apply_dt_window(
        Order.objects.filter(order_status="COMPLETED", combo__isnull=False).annotate(
            effective_at=Coalesce("completed_at", "created_at")
        ),
        "effective_at",
        start_dt,
        end_dt,
    )
    combo_orders_qs._porasuna_start_dt = start_dt
    combo_orders_qs._porasuna_end_dt = end_dt
    single_orders_qs = _apply_dt_window(
        Order.objects.filter(order_status="COMPLETED", combo__isnull=True).annotate(
            effective_at=Coalesce("completed_at", "created_at")
        ),
        "effective_at",
        start_dt,
        end_dt,
    )
    coupon_usages_qs = _apply_dt_window(
        CouponUsage.objects.filter(order__order_status__in=["COMPLETED", "REFUNDED"]),
        "used_at",
        start_dt,
        end_dt,
    )

    # 1. Core KPI metrics (reusing shared window core calculator)
    core = _compute_window_core_metrics(start_dt, end_dt, config)
    gross_sales = core["gross_sales"]
    total_discounts = core["total_discounts"]
    net_sales = core["net_sales"]
    total_collected = core["total_collected"]
    total_refunded = core["total_refunded"]
    net_revenue = core["net_revenue"]
    est_gateway_fee = core["estimated_gateway_fee"]
    total_ad_spend = core["total_ad_spend"]
    taxable_sales = core["taxable_sales"]
    vat_amount = core["vat_amount"]
    operating_net_profit = core["operating_net_profit"]
    completed_count = core["completed_orders_count"]
    refunded_orders_count = core["refunded_orders_count"]
    aov = core["average_order_value"]

    pending_refunds_amount = pending_refunds_qs.aggregate(s=models.Sum("amount"))["s"] or Decimal("0.00")
    pending_refunds_count = pending_refunds_qs.count()

    pending_count = pending_orders_qs.count()
    pending_amount = pending_orders_qs.aggregate(s=models.Sum("payable_amount"))["s"] or Decimal("0.00")

    pending_payments_qs = payments_all_qs.filter(status="PENDING")
    failed_payments_qs = payments_all_qs.filter(status="FAILED")
    pending_payments_count = pending_payments_qs.count()
    pending_payments_amount = pending_payments_qs.aggregate(s=models.Sum("amount"))["s"] or Decimal("0.00")
    failed_payments_count = failed_payments_qs.count()
    failed_payments_amount = failed_payments_qs.aggregate(s=models.Sum("amount"))["s"] or Decimal("0.00")

    # Combo vs Single Sales split
    combo_total_sales = combo_orders_qs.aggregate(s=models.Sum("payable_amount"))["s"] or Decimal("0.00")
    combo_orders_cnt = combo_orders_qs.count()
    single_total_sales = single_orders_qs.aggregate(s=models.Sum("payable_amount"))["s"] or Decimal("0.00")
    single_orders_cnt = single_orders_qs.count()

    # Marketing Campaigns UTM attribution breakdown
    utm_campaigns: List[Dict[str, Any]] = []
    try:
        from apps.marketing.models import MarketingCampaign

        camp_qs = MarketingCampaign.objects.all()
        if start_dt is not None:
            camp_qs = camp_qs.filter(recorded_date__gte=timezone.localtime(start_dt).date())
        if end_dt is not None:
            camp_qs = camp_qs.filter(recorded_date__lte=timezone.localtime(end_dt).date())

        grouped_camps: Dict[str, Dict[str, Any]] = {}
        for c in camp_qs.order_by("-recorded_date"):
            key = f"{c.platform}:{c.utm_campaign}"
            if key not in grouped_camps:
                grouped_camps[key] = {
                    "platform": c.platform,
                    "utm_campaign": c.utm_campaign,
                    "utm_source": c.utm_source,
                    "ad_spend": Decimal("0.00"),
                }
            grouped_camps[key]["ad_spend"] += c.daily_ad_spend

        for cdata in grouped_camps.values():
            attr_orders = fulfilled_orders_qs.filter(utm_campaign__iexact=cdata["utm_campaign"])
            attr_gross = attr_orders.aggregate(s=models.Sum("payable_amount"))["s"] or Decimal("0.00")
            attr_refunded = (
                completed_refunds_qs.filter(order__in=attr_orders).aggregate(s=models.Sum("amount"))["s"]
                or Decimal("0.00")
            )
            attr_net = attr_gross - attr_refunded
            spend = cdata["ad_spend"]
            net_roas = round(float(attr_net / spend), 2) if spend > 0 else 0.0
            utm_campaigns.append({
                "platform": cdata["platform"],
                "utm_campaign": cdata["utm_campaign"],
                "utm_source": cdata["utm_source"],
                "ad_spend": str(spend),
                "orders_count": attr_orders.count(),
                "net_revenue": str(attr_net),
                "net_roas": net_roas,
            })
    except Exception:
        pass

    blended_roas = round(float(net_revenue / total_ad_spend), 2) if total_ad_spend > 0 else 0.0

    # Previous period comparison deltas
    comparison: Dict[str, Any] = {
        "enabled": False,
        "label": "সর্বমোট সময়কালে তুলনা প্রযোজ্য নয়",
        "previous_start": None,
        "previous_end": None,
        "deltas": {},
    }
    prev_win = _resolve_previous_window(p, start_dt, end_dt, now)
    if prev_win is not None:
        prev_start, prev_end, prev_label = prev_win
        prev_core = _compute_window_core_metrics(prev_start, prev_end, config)
        comparison = {
            "enabled": True,
            "label": prev_label,
            "previous_start": timezone.localtime(prev_start).strftime("%Y-%m-%d"),
            "previous_end": timezone.localtime(prev_end).strftime("%Y-%m-%d"),
            "deltas": {
                "gross_sales": _pct_delta(gross_sales, prev_core["gross_sales"]),
                "net_sales": _pct_delta(net_sales, prev_core["net_sales"]),
                "total_collected": _pct_delta(total_collected, prev_core["total_collected"]),
                "total_refunded": _pct_delta(total_refunded, prev_core["total_refunded"]),
                "net_revenue": _pct_delta(net_revenue, prev_core["net_revenue"]),
                "operating_net_profit": _pct_delta(operating_net_profit, prev_core["operating_net_profit"]),
                "completed_orders_count": _pct_delta(Decimal(completed_count), Decimal(prev_core["completed_orders_count"])),
                "average_order_value": _pct_delta(aov, prev_core["average_order_value"]),
            },
        }

    # 2. Multi-gateway reconciliation + Configurable Fee Breakdown + Actionable Recovery Queue
    db_gateways = list(Payment.objects.values_list("gateway", flat=True).distinct())
    gateway_keys: List[str] = []
    for k in CORE_GATEWAY_ORDER + db_gateways:
        if k and k not in gateway_keys:
            gateway_keys.append(k)

    gateway_rows = []
    for gw_key in gateway_keys:
        gw_collected_qs = collected_payments_qs.filter(gateway=gw_key)
        gw_all_qs = payments_all_qs.filter(gateway=gw_key)

        has_any_rows = gw_collected_qs.exists() or gw_all_qs.exists()
        if not has_any_rows and gw_key not in (
            "bkash",
            "nagad",
            "manual_bkash",
            "merchant_bkash",
            "manual_nagad",
            "merchant_nagad",
        ):
            continue

        gw_amt = gw_collected_qs.aggregate(s=models.Sum("amount"))["s"] or Decimal("0.00")
        gw_refunded_amt = (
            completed_refunds_qs.filter(payment__gateway=gw_key).aggregate(s=models.Sum("amount"))["s"]
            or Decimal("0.00")
        )
        default_rate = 1.50 if gw_key in ("bkash", "nagad") else 0.00
        fee_rate_pct = float(fee_rates.get(gw_key, default_rate))
        gw_fee_amt = (gw_amt * Decimal(str(fee_rate_pct)) / Decimal("100")).quantize(Decimal("0.01"))
        net_after_fee = (gw_amt - gw_refunded_amt - gw_fee_amt).quantize(Decimal("0.01"))

        gw_success_cnt = gw_collected_qs.filter(status="SUCCESS").count()
        gw_refunded_cnt = gw_collected_qs.filter(status="REFUNDED").count()
        gw_failed_cnt = gw_all_qs.filter(status="FAILED").count()
        gw_pending_cnt = gw_all_qs.filter(status="PENDING").count()
        share = float((gw_amt / total_collected) * 100) if total_collected > 0 else 0.0

        gateway_rows.append({
            "gateway_key": gw_key,
            "gateway_name": GATEWAY_DISPLAY_MAP.get(gw_key, gw_key.replace("_", " ").title()),
            "collected_amount": str(gw_amt),
            "refunded_amount": str(gw_refunded_amt),
            "net_collected_amount": str(gw_amt - gw_refunded_amt),
            "fee_rate_pct": round(fee_rate_pct, 2),
            "gateway_fee_amount": str(gw_fee_amt),
            "net_after_fee_amount": str(net_after_fee),
            "success_count": gw_success_cnt,
            "refunded_count": gw_refunded_cnt,
            "failed_count": gw_failed_cnt,
            "pending_count": gw_pending_cnt,
            "share_percentage": round(share, 1),
        })

    tx_qs = payments_all_qs.select_related("order__user", "receiving_account", "receipt").order_by("-created_at")
    gateway_transactions = [_serialize_payment_row(pay) for pay in tx_qs]

    pending_recovery_qs = (
        payments_all_qs.filter(status__in=["PENDING", "FAILED"])
        .select_related("order__user", "receiving_account", "receipt")
        .order_by("-created_at")
    )
    pending_recovery_queue = [_serialize_payment_row(pay) for pay in pending_recovery_qs]

    # 3. InvoiceAdmin / Settled Orders Ledger for Revenue Statement Tax Invoice Preview
    settled_orders_slice = (
        fulfilled_orders_qs.select_related("user")
        .prefetch_related("invoices", "payments__receiving_account")
        .order_by("-effective_at")
    )
    settled_orders = []
    for ord_obj in settled_orders_slice:
        pay = next((x for x in ord_obj.payments.all() if x.status in ("SUCCESS", "REFUNDED")), ord_obj.payments.first())
        inv = (
            next(
                (x for x in ord_obj.invoices.all() if pay and getattr(x, "payment_id", None) == pay.id),
                ord_obj.invoices.first(),
            )
        )
        usr = ord_obj.user
        eff_dt = ord_obj.completed_at or ord_obj.created_at
        settled_orders.append({
            "id": str(ord_obj.id),
            "order_number": ord_obj.order_number,
            "order_status": ord_obj.order_status,
            "invoice_number": inv.invoice_number if inv else None,
            "receipt_status": inv.receipt_status if inv else None,
            "customer_name": f"{usr.first_name} {usr.last_name or ''}".strip() if usr else "Customer",
            "customer_contact": (usr.email or usr.phone) if usr else "-",
            "gateway": pay.gateway if pay else "manual_admin",
            "gateway_name": GATEWAY_DISPLAY_MAP.get(
                pay.gateway if pay else "manual_admin",
                (pay.gateway if pay else "manual_admin").replace("_", " ").upper(),
            ),
            "account_type": (
                inv.account_type_snapshot
                if inv and inv.account_type_snapshot
                else (_resolve_payment_account_type(pay) if pay else None)
            ),
            "receiving_account_number": (
                inv.receiving_account_number_snapshot
                if inv and inv.receiving_account_number_snapshot
                else (pay.receiving_account_number if pay else None)
            ),
            "transaction_id": pay.transaction_id if pay else None,
            "combo_title": ord_obj.combo_title,
            "subtotal_amount": str(ord_obj.subtotal_amount),
            "discount_amount": str(ord_obj.discount_amount),
            "payable_amount": str(ord_obj.payable_amount),
            "settled_at": eff_dt.strftime("%b %d, %Y, %I:%M %p"),
        })

    # 4. Product, Combo, Category & Author Royalty Breakdowns
    top_books, combo_sales, category_sales, author_royalties, total_author_royalties = _compute_product_breakdowns(
        items_qs, combo_orders_qs, config
    )
    net_after_royalties = (operating_net_profit - total_author_royalties).quantize(Decimal("0.01"))

    # 5. Full Coupons Impact + CouponAdmin rules/status/ROI parity
    coupon_stats_map: Dict[str, Dict[str, Any]] = {}
    coupon_agg = coupon_usages_qs.values("coupon__id").annotate(
        times_used=models.Count("id"),
        total_discount=models.Sum("discount_applied_amount"),
        attributed_revenue=models.Sum("order__payable_amount"),
        gross_order_value=models.Sum("order__subtotal_amount"),
    )
    for row in coupon_agg:
        cid = str(row["coupon__id"])
        coupon_stats_map[cid] = {
            "times_used": row["times_used"] or 0,
            "total_discount": row["total_discount"] or Decimal("0.00"),
            "attributed_revenue": row["attributed_revenue"] or Decimal("0.00"),
            "gross_order_value": row["gross_order_value"] or Decimal("0.00"),
        }

    top_coupons = []
    all_coupons = []
    for coupon_obj in Coupon.objects.prefetch_related("usages", "reservations").order_by("-created_at"):
        cid = str(coupon_obj.id)
        p_stats = coupon_stats_map.get(
            cid,
            {
                "times_used": 0,
                "total_discount": Decimal("0.00"),
                "attributed_revenue": Decimal("0.00"),
                "gross_order_value": Decimal("0.00"),
            },
        )
        disc_sum = p_stats["total_discount"]
        attr_rev = p_stats["attributed_revenue"]
        roi_ratio = round(float(attr_rev / disc_sum), 2) if disc_sum > 0 else 0.0
        active_res = sum(1 for r in coupon_obj.reservations.all() if r.reserved_until > now)
        lifetime_used = coupon_obj.usages.count()

        entry = {
            "id": cid,
            "code": coupon_obj.code,
            "discount_type": coupon_obj.discount_type,
            "discount_value": str(coupon_obj.discount_value),
            "max_discount_cap": str(coupon_obj.max_discount_cap) if coupon_obj.max_discount_cap else None,
            "min_order_amount": str(coupon_obj.min_order_amount),
            "usage_limit_total": coupon_obj.usage_limit_total,
            "usage_limit_per_user": coupon_obj.usage_limit_per_user,
            "lifetime_used": lifetime_used,
            "active_reservations": active_res,
            "valid_from": coupon_obj.valid_from.strftime("%Y-%m-%d"),
            "valid_until": coupon_obj.valid_until.strftime("%Y-%m-%d"),
            "validity_status": _coupon_validity_status(coupon_obj, now),
            "is_active": bool(coupon_obj.is_active),
            "times_used": p_stats["times_used"],
            "total_discount": str(disc_sum),
            "gross_order_value": str(p_stats["gross_order_value"]),
            "attributed_revenue": str(attr_rev),
            "roi_ratio": roi_ratio,
        }
        all_coupons.append(entry)
        if p_stats["times_used"] > 0:
            top_coupons.append(entry)

    top_coupons.sort(key=lambda x: (Decimal(x["total_discount"]), x["times_used"]), reverse=True)

    # 6. Full Refunds Audit ledger with partial/full awareness
    refund_rows = []
    for r in all_refunds_qs.select_related("order", "payment", "approved_by").order_by("-created_at"):
        ord_payable = r.order.payable_amount if r.order else r.amount
        is_partial = bool(r.order and r.amount < ord_payable and r.order.order_status != "REFUNDED")
        refund_rows.append({
            "id": str(r.id),
            "order_id": str(r.order.id) if r.order else None,
            "order_number": r.order.order_number if r.order else "N/A",
            "order_payable": str(ord_payable),
            "is_partial": is_partial,
            "gateway": r.payment.gateway if r.payment else "manual_admin",
            "gateway_name": GATEWAY_DISPLAY_MAP.get(
                r.payment.gateway if r.payment else "manual_admin",
                (r.payment.gateway if r.payment else "manual_admin").replace("_", " ").upper(),
            ),
            "amount": str(r.amount),
            "status": r.status,
            "gateway_refund_id": r.gateway_refund_id or "-",
            "approved_by": (r.approved_by.email or r.approved_by.phone) if r.approved_by else "System",
            "reason": r.reason or "গ্রাহক রিফান্ড",
            "created_at": r.created_at.strftime("%b %d, %Y, %I:%M %p"),
        })

    # 7. Dynamic daily/monthly trend buckets aligned with selected period / custom date range
    trend_granularity, trend_rows = _build_trend_buckets(
        p, now, start_dt, end_dt, fulfilled_orders_qs, collected_payments_qs, completed_refunds_qs
    )

    # 8. Monthly Tax/VAT & Invoice Closing Reconciliation Statements
    monthly_closing_statements = _build_monthly_closing_statements(trend_rows, start_dt, end_dt, config)

    return {
        "period": p,
        "start_date": start_str,
        "end_date": end_str,
        "trend_granularity": trend_granularity,
        "finance_config": config,
        "comparison": comparison,
        "kpis": {
            "gross_sales": str(gross_sales),
            "total_discounts": str(total_discounts),
            "net_sales": str(net_sales),
            "total_collected": str(total_collected),
            "total_refunded": str(total_refunded),
            "net_revenue": str(net_revenue),
            "vat_rate": config["vat_rate"],
            "vat_mode": config["vat_mode"],
            "taxable_sales": str(taxable_sales),
            "vat_amount": str(vat_amount),
            "estimated_gateway_fee": str(est_gateway_fee),
            "total_ad_spend": str(total_ad_spend),
            "total_author_royalties": str(total_author_royalties),
            "operating_net_profit": str(operating_net_profit),
            "net_after_royalties": str(net_after_royalties),
            "blended_roas": blended_roas,
            "combo_sales_amount": str(combo_total_sales),
            "combo_orders_count": combo_orders_cnt,
            "single_sales_amount": str(single_total_sales),
            "single_orders_count": single_orders_cnt,
            "pending_refunds_count": pending_refunds_count,
            "pending_refunds_amount": str(pending_refunds_amount),
            "completed_orders_count": completed_count,
            "refunded_orders_count": refunded_orders_count,
            "pending_orders_count": pending_count,
            "pending_orders_amount": str(pending_amount),
            "pending_payments_count": pending_payments_count,
            "pending_payments_amount": str(pending_payments_amount),
            "failed_payments_count": failed_payments_count,
            "failed_payments_amount": str(failed_payments_amount),
            "average_order_value": str(aov),
        },
        "gateways": gateway_rows,
        "gateway_transactions": gateway_transactions,
        "pending_recovery_queue": pending_recovery_queue,
        "settled_orders": settled_orders,
        "top_books": top_books,
        "combo_sales": combo_sales,
        "category_sales": category_sales,
        "author_royalties": author_royalties,
        "top_coupons": top_coupons,
        "all_coupons": all_coupons,
        "recent_refunds": refund_rows,
        "utm_campaigns": utm_campaigns,
        "daily_trend": trend_rows,
        "monthly_closing_statements": monthly_closing_statements,
    }


# -----------------------------------------------------------------------------
# Server-Side Pagination & Authentic UTF-8 BOM CSV Export Engine
# -----------------------------------------------------------------------------

def _paginate_list(items: List[Any], page: int, page_size: int) -> Tuple[List[Any], Dict[str, int]]:
    safe_page = max(1, int(page or 1))
    safe_size = min(max(1, int(page_size or 25)), 200)
    total = len(items)
    total_pages = max(1, (total + safe_size - 1) // safe_size)
    safe_page = min(safe_page, total_pages)
    start = (safe_page - 1) * safe_size
    return items[start : start + safe_size], {
        "page": safe_page,
        "page_size": safe_size,
        "total": total,
        "total_pages": total_pages,
    }


def render_csv_response(filename: str, headers: List[str], rows: List[List[Any]]) -> HttpResponse:
    """Renders Excel-compatible UTF-8 BOM CSV response with formula-injection protection."""
    from apps.core_platform.api import _csv_safe

    safe_name = "".join(ch if (ch.isalnum() or ch in ("_", "-", ".")) else "_" for ch in filename)
    if not safe_name.endswith(".csv"):
        safe_name = f"{safe_name}.csv"

    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow([_csv_safe(h) for h in headers])
    for row in rows:
        writer.writerow([_csv_safe(cell) for cell in row])

    resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="{safe_name}"'
    resp["Cache-Control"] = "no-store"
    return resp


def get_paginated_products_report(
    period: str = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    mode: str = "books",
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
) -> Dict[str, Any]:
    summary = compute_financial_summary(period=period, start_date=start_date, end_date=end_date)
    q = (search or "").strip().lower()
    m = (mode or "books").strip().lower()

    if m == "combos":
        items = [c for c in summary["combo_sales"] if not q or q in c["title"].lower()]
    elif m == "categories":
        items = [c for c in summary["category_sales"] if not q or q in c["name"].lower()]
    elif m == "authors":
        items = [a for a in summary["author_royalties"] if not q or q in a["author_name"].lower()]
    else:
        m = "books"
        items = [
            b for b in summary["top_books"]
            if not q or q in b["title"].lower() or q in b["author_name"].lower() or q in b["category_name"].lower()
        ]

    # Mode-level reconciled summary across all filtered items (with true distinct buyer count)
    now = timezone.now()
    _, start_dt, end_dt, _, _ = _resolve_period_bounds(period, now, start_date, end_date)
    total_units = sum(int(x.get("units_sold", 0) or 0) for x in items)
    total_gross = sum((_to_decimal(x.get("gross_amount")) for x in items), Decimal("0.00")).quantize(Decimal("0.01"))
    total_disc = sum((_to_decimal(x.get("discount_amount")) for x in items), Decimal("0.00")).quantize(Decimal("0.01"))
    total_rev = sum((_to_decimal(x.get("revenue")) for x in items), Decimal("0.00")).quantize(Decimal("0.01"))
    total_ref = sum((_to_decimal(x.get("refunded_amount")) for x in items), Decimal("0.00")).quantize(Decimal("0.01"))
    total_net = max(Decimal("0.00"), total_rev - total_ref).quantize(Decimal("0.01"))
    total_ref_orders = sum(int(x.get("refunded_orders_count", 0) or 0) for x in items)
    total_royalty = Decimal("0.00")
    total_platform = Decimal("0.00")
    distinct_buyers = 0

    if m == "books":
        total_royalty = sum((_to_decimal(x.get("royalty_amount")) for x in items), Decimal("0.00")).quantize(Decimal("0.01"))
        total_platform = sum((_to_decimal(x.get("platform_net_revenue")) for x in items), Decimal("0.00")).quantize(Decimal("0.01"))
        matched_ids = [x["id"] for x in items if x.get("id")]
        if matched_ids:
            distinct_buyers = _apply_dt_window(
                OrderItem.objects.filter(order__order_status="COMPLETED", ebook_id__in=matched_ids).annotate(
                    effective_at=Coalesce("order__completed_at", "order__created_at")
                ),
                "effective_at",
                start_dt,
                end_dt,
            ).values("order__user_id").distinct().count()
    elif m == "combos":
        matched_ids = [x["id"] for x in items if x.get("id")]
        if matched_ids:
            distinct_buyers = _apply_dt_window(
                Order.objects.filter(order_status="COMPLETED", combo_id__in=matched_ids).annotate(
                    effective_at=Coalesce("completed_at", "created_at")
                ),
                "effective_at",
                start_dt,
                end_dt,
            ).values("user_id").distinct().count()
    elif m == "authors":
        total_royalty = sum((_to_decimal(x.get("royalty_payable")) for x in items), Decimal("0.00")).quantize(Decimal("0.01"))
        total_platform = sum((_to_decimal(x.get("platform_share")) for x in items), Decimal("0.00")).quantize(Decimal("0.01"))

    sliced, pagination = _paginate_list(items, page, page_size)
    return {
        "period": summary["period"],
        "start_date": summary["start_date"],
        "end_date": summary["end_date"],
        "mode": m,
        "finance_config": summary["finance_config"],
        "counts": {
            "books": len(summary["top_books"]),
            "combos": len(summary["combo_sales"]),
            "categories": len(summary["category_sales"]),
            "authors": len(summary["author_royalties"]),
        },
        "mode_summary": {
            "records_count": len(items),
            "units_sold": total_units,
            "unique_buyers": distinct_buyers,
            "gross_amount": str(total_gross),
            "discount_amount": str(total_disc),
            "revenue": str(total_rev),
            "refunded_amount": str(total_ref),
            "refunded_orders_count": total_ref_orders,
            "net_revenue": str(total_net),
            "royalty_amount": str(total_royalty),
            "platform_net_revenue": str(total_platform),
        },
        "items": sliced,
        "all_filtered_items": items,
        "pagination": pagination,
    }


def _pick_primary_payment(payments: List[Payment]) -> Optional[Payment]:
    if not payments:
        return None
    for st in ("SUCCESS", "REFUNDED", "PROCESSING", "SUBMITTED", "PENDING"):
        found = next((p for p in payments if p.status == st), None)
        if found:
            return found
    return payments[0]


def get_product_buyers_report(
    mode: str,
    item_id: str,
    period: str = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    search: Optional[str] = None,
    include_refunded: bool = False,
    page: int = 1,
    page_size: int = 25,
) -> Dict[str, Any]:
    """
    Returns detailed buyer/reader list and reconciled revenue summary for a single
    e-book (mode='books') or combo bundle (mode='combos').
    """
    import uuid as _uuid
    from apps.ebooks.models import EBook, EBookCombo

    m = (mode or "").strip().lower()
    if m not in ("books", "combos"):
        raise PorasunaException(
            code="INVALID_PRODUCT_MODE",
            message="পণ্য মোড অবশ্যই books অথবা combos হতে হবে।",
            status=400,
        )

    try:
        parsed_id = _uuid.UUID(str(item_id).strip())
    except (ValueError, TypeError, AttributeError):
        raise PorasunaException(
            code="INVALID_PRODUCT_ID",
            message="অবৈধ বই বা কম্বো আইডি।",
            status=400,
        )

    now = timezone.now()
    norm_period, start_dt, end_dt, start_str, end_str = _resolve_period_bounds(period, now, start_date, end_date)
    allowed_statuses = ["COMPLETED", "REFUNDED"] if include_refunded else ["COMPLETED"]
    q = (search or "").strip().lower()

    rows: List[Dict[str, Any]] = []
    product_meta: Dict[str, Any] = {}

    if m == "books":
        ebook = EBook.objects.select_related("author", "category").filter(id=parsed_id).first()
        if not ebook:
            raise PorasunaException(
                code="PRODUCT_NOT_FOUND",
                message="নির্বাচিত ই-বুকটি পাওয়া যায়নি।",
                status=404,
            )
        product_meta = {
            "id": str(ebook.id),
            "mode": "books",
            "title": ebook.title,
            "author_name": ebook.author.name if ebook.author else "অজানা লেখক",
            "category_name": ebook.category.name if ebook.category else "অনির্ধারিত ক্যাটাগরি",
        }
        items_qs = (
            _apply_dt_window(
                OrderItem.objects.filter(
                    ebook_id=parsed_id,
                    order__order_status__in=allowed_statuses,
                ).annotate(
                    effective_at=Coalesce("order__completed_at", "order__created_at")
                ),
                "effective_at",
                start_dt,
                end_dt,
            )
            .select_related("order", "order__user", "order__coupon", "order__combo")
            .prefetch_related("order__payments", "order__refunds", "order__items")
            .order_by("-effective_at")
        )
        for oi in items_qs:
            ord_obj = oi.order
            usr = ord_obj.user
            full_name = f"{usr.first_name or ''} {usr.last_name or ''}".strip() if usr else ""
            if not full_name:
                full_name = (usr.email or usr.phone or "পাঠক") if usr else "পাঠক"
            email = (usr.email or "") if usr else ""
            phone = (usr.phone or "") if usr else ""
            pay = _pick_primary_payment(list(ord_obj.payments.all()))
            gw_key = pay.gateway if pay else ""
            gw_label = GATEWAY_DISPLAY_MAP.get(gw_key, gw_key or "—")
            trx_id = (pay.transaction_id or "") if pay else ""
            sender_phone = (pay.sender_phone or "") if pay else ""
            coupon_code = ord_obj.coupon.code if ord_obj.coupon else ""

            gross = (oi.unit_price or Decimal("0.00")).quantize(Decimal("0.01"))
            paid = (oi.final_price or Decimal("0.00")).quantize(Decimal("0.01"))
            disc = max(Decimal("0.00"), gross - paid).quantize(Decimal("0.01"))

            ord_refund_total = sum(
                (r.amount or Decimal("0.00") for r in ord_obj.refunds.all() if r.status == "COMPLETED"),
                Decimal("0.00"),
            )
            if ord_obj.order_status == "REFUNDED":
                ref_amt = paid
            elif ord_refund_total > 0:
                sibs = list(ord_obj.items.all())
                total_fp = sum((s.final_price or Decimal("0.00")) for s in sibs)
                if total_fp > 0:
                    ref_amt = (ord_refund_total * paid / total_fp).quantize(Decimal("0.01"))
                else:
                    ref_amt = (ord_refund_total / Decimal(str(max(1, len(sibs))))).quantize(Decimal("0.01"))
                if paid > 0 and ref_amt > paid:
                    ref_amt = paid
            else:
                ref_amt = Decimal("0.00")

            net_amt = max(Decimal("0.00"), paid - ref_amt).quantize(Decimal("0.01"))
            eff_dt = ord_obj.completed_at or ord_obj.created_at
            local_eff = timezone.localtime(eff_dt) if eff_dt else None

            row = {
                "order_id": str(ord_obj.id),
                "order_number": ord_obj.order_number,
                "order_status": ord_obj.order_status,
                "user_id": str(usr.id) if usr else "",
                "customer_name": full_name,
                "email": email,
                "phone": phone,
                "gross_amount": str(gross),
                "discount_amount": str(disc),
                "paid_amount": str(paid),
                "refunded_amount": str(ref_amt),
                "net_amount": str(net_amt),
                "coupon_code": coupon_code,
                "payment_gateway": gw_key,
                "gateway_label": gw_label,
                "transaction_id": trx_id,
                "sender_phone": sender_phone,
                "is_combo_order": bool(ord_obj.combo_id),
                "combo_title": ord_obj.combo_title or (ord_obj.combo.title if ord_obj.combo else ""),
                "purchased_at": eff_dt.isoformat() if eff_dt else "",
                "purchased_at_display": local_eff.strftime("%d %b %Y, %I:%M %p") if local_eff else "—",
            }
            if q:
                hay = " ".join([
                    row["customer_name"], row["email"], row["phone"],
                    row["order_number"], row["transaction_id"],
                    row["sender_phone"], row["coupon_code"], row["combo_title"],
                ]).lower()
                if q not in hay:
                    continue
            rows.append(row)
    else:
        combo = EBookCombo.objects.prefetch_related("ebooks").filter(id=parsed_id).first()
        if not combo:
            raise PorasunaException(
                code="PRODUCT_NOT_FOUND",
                message="নির্বাচিত কম্বো প্যাকেজটি পাওয়া যায়নি।",
                status=404,
            )
        product_meta = {
            "id": str(combo.id),
            "mode": "combos",
            "title": combo.title,
            "books_count": combo.ebooks.count(),
            "combo_price": str(combo.combo_price),
        }
        orders_qs = (
            _apply_dt_window(
                Order.objects.filter(
                    combo_id=parsed_id,
                    order_status__in=allowed_statuses,
                ).annotate(
                    effective_at=Coalesce("completed_at", "created_at")
                ),
                "effective_at",
                start_dt,
                end_dt,
            )
            .select_related("user", "coupon")
            .prefetch_related("payments", "refunds")
            .order_by("-effective_at")
        )
        for ord_obj in orders_qs:
            usr = ord_obj.user
            full_name = f"{usr.first_name or ''} {usr.last_name or ''}".strip() if usr else ""
            if not full_name:
                full_name = (usr.email or usr.phone or "পাঠক") if usr else "পাঠক"
            email = (usr.email or "") if usr else ""
            phone = (usr.phone or "") if usr else ""
            pay = _pick_primary_payment(list(ord_obj.payments.all()))
            gw_key = pay.gateway if pay else ""
            gw_label = GATEWAY_DISPLAY_MAP.get(gw_key, gw_key or "—")
            trx_id = (pay.transaction_id or "") if pay else ""
            sender_phone = (pay.sender_phone or "") if pay else ""
            coupon_code = ord_obj.coupon.code if ord_obj.coupon else ""

            gross = (ord_obj.subtotal_amount or Decimal("0.00")).quantize(Decimal("0.01"))
            disc = (ord_obj.discount_amount or Decimal("0.00")).quantize(Decimal("0.01"))
            paid = (ord_obj.payable_amount or Decimal("0.00")).quantize(Decimal("0.01"))
            ord_refund_total = sum(
                (r.amount or Decimal("0.00") for r in ord_obj.refunds.all() if r.status == "COMPLETED"),
                Decimal("0.00"),
            ).quantize(Decimal("0.01"))
            ref_amt = min(paid, ord_refund_total) if paid > 0 else ord_refund_total
            if ord_obj.order_status == "REFUNDED" and ref_amt == 0:
                ref_amt = paid
            net_amt = max(Decimal("0.00"), paid - ref_amt).quantize(Decimal("0.01"))
            eff_dt = ord_obj.completed_at or ord_obj.created_at
            local_eff = timezone.localtime(eff_dt) if eff_dt else None

            row = {
                "order_id": str(ord_obj.id),
                "order_number": ord_obj.order_number,
                "order_status": ord_obj.order_status,
                "user_id": str(usr.id) if usr else "",
                "customer_name": full_name,
                "email": email,
                "phone": phone,
                "gross_amount": str(gross),
                "discount_amount": str(disc),
                "paid_amount": str(paid),
                "refunded_amount": str(ref_amt),
                "net_amount": str(net_amt),
                "coupon_code": coupon_code,
                "payment_gateway": gw_key,
                "gateway_label": gw_label,
                "transaction_id": trx_id,
                "sender_phone": sender_phone,
                "is_combo_order": True,
                "combo_title": ord_obj.combo_title or combo.title,
                "purchased_at": eff_dt.isoformat() if eff_dt else "",
                "purchased_at_display": local_eff.strftime("%d %b %Y, %I:%M %p") if local_eff else "—",
            }
            if q:
                hay = " ".join([
                    row["customer_name"], row["email"], row["phone"],
                    row["order_number"], row["transaction_id"],
                    row["sender_phone"], row["coupon_code"],
                ]).lower()
                if q not in hay:
                    continue
            rows.append(row)

    completed_rows = [r for r in rows if r["order_status"] == "COMPLETED"]
    refunded_rows = [r for r in rows if r["order_status"] == "REFUNDED"]
    unique_buyers_all = len({r["user_id"] for r in rows if r["user_id"]})
    unique_buyers_completed = len({r["user_id"] for r in completed_rows if r["user_id"]})
    sum_gross = sum((_to_decimal(r["gross_amount"]) for r in completed_rows), Decimal("0.00")).quantize(Decimal("0.01"))
    sum_disc = sum((_to_decimal(r["discount_amount"]) for r in completed_rows), Decimal("0.00")).quantize(Decimal("0.01"))
    sum_rev = sum((_to_decimal(r["paid_amount"]) for r in completed_rows), Decimal("0.00")).quantize(Decimal("0.01"))
    sum_ref = sum((_to_decimal(r["refunded_amount"]) for r in rows), Decimal("0.00")).quantize(Decimal("0.01"))
    sum_net = max(Decimal("0.00"), sum_rev - sum((_to_decimal(r["refunded_amount"]) for r in completed_rows), Decimal("0.00"))).quantize(Decimal("0.01"))

    sliced, pagination = _paginate_list(rows, page, page_size)
    return {
        "period": norm_period,
        "start_date": start_str,
        "end_date": end_str,
        "mode": m,
        "include_refunded": include_refunded,
        "product": product_meta,
        "summary": {
            "total_orders": len(rows),
            "completed_orders": len(completed_rows),
            "refunded_orders": len(refunded_rows),
            "unique_buyers": unique_buyers_completed if not include_refunded else unique_buyers_all,
            "completed_unique_buyers": unique_buyers_completed,
            "gross_amount": str(sum_gross),
            "discount_amount": str(sum_disc),
            "revenue": str(sum_rev),
            "refunded_amount": str(sum_ref),
            "net_revenue": str(sum_net),
        },
        "items": sliced,
        "all_filtered_items": rows,
        "pagination": pagination,
    }


def get_paginated_coupons_report(
    period: str = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    view: str = "used",
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
) -> Dict[str, Any]:
    summary = compute_financial_summary(period=period, start_date=start_date, end_date=end_date)
    q = (search or "").strip().lower()
    v = (view or "used").strip().lower()
    source = summary["all_coupons"] if v == "all" else summary["top_coupons"]
    filtered = [c for c in source if not q or q in c["code"].lower() or q in c["validity_status"].lower()]
    sliced, pagination = _paginate_list(filtered, page, page_size)
    return {
        "period": summary["period"],
        "start_date": summary["start_date"],
        "end_date": summary["end_date"],
        "view": "all" if v == "all" else "used",
        "counts": {
            "used": len(summary["top_coupons"]),
            "all": len(summary["all_coupons"]),
        },
        "items": sliced,
        "all_filtered_items": filtered,
        "pagination": pagination,
    }


def get_paginated_refunds_report(
    period: str = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
) -> Dict[str, Any]:
    summary = compute_financial_summary(period=period, start_date=start_date, end_date=end_date)
    st = (status or "ALL").strip().upper()
    q = (search or "").strip().lower()
    filtered = [
        r for r in summary["recent_refunds"]
        if (st == "ALL" or r["status"] == st)
        and (
            not q
            or q in r["order_number"].lower()
            or q in r["gateway_refund_id"].lower()
            or q in r["reason"].lower()
            or q in r["approved_by"].lower()
        )
    ]
    sliced, pagination = _paginate_list(filtered, page, page_size)
    return {
        "period": summary["period"],
        "start_date": summary["start_date"],
        "end_date": summary["end_date"],
        "kpis": {
            "total_refunded": summary["kpis"]["total_refunded"],
            "pending_refunds_count": summary["kpis"]["pending_refunds_count"],
            "pending_refunds_amount": summary["kpis"]["pending_refunds_amount"],
        },
        "items": sliced,
        "all_filtered_items": filtered,
        "pagination": pagination,
    }


def get_paginated_gateways_report(
    period: str = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    gateway: Optional[str] = None,
    account_type: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
) -> Dict[str, Any]:
    summary = compute_financial_summary(period=period, start_date=start_date, end_date=end_date)
    gw = (gateway or "all").strip().lower()
    acct_t = (account_type or "all").strip().lower()
    st = (status or "ALL").strip().upper()
    q = (search or "").strip().lower()
    filtered = [
        t for t in summary["gateway_transactions"]
        if (gw == "all" or t["gateway"].lower() == gw)
        and (acct_t == "all" or (t.get("account_type") or "").lower() == acct_t)
        and (st == "ALL" or t["status"] == st)
        and (
            not q
            or q in t["payment_id"].lower()
            or q in t["transaction_id"].lower()
            or q in t["order_number"].lower()
            or q in t["sender_phone"].lower()
            or q in (t.get("receiving_account_number") or "").lower()
            or q in (t.get("receipt_number") or "").lower()
            or q in t["customer_name"].lower()
        )
    ]
    sliced, pagination = _paginate_list(filtered, page, page_size)
    return {
        "period": summary["period"],
        "start_date": summary["start_date"],
        "end_date": summary["end_date"],
        "gateways": summary["gateways"],
        "finance_config": summary["finance_config"],
        "pending_recovery_queue": summary["pending_recovery_queue"],
        "items": sliced,
        "all_filtered_items": filtered,
        "pagination": pagination,
    }


def get_paginated_statements_report(
    period: str = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    view: str = "trend",
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
) -> Dict[str, Any]:
    summary = compute_financial_summary(period=period, start_date=start_date, end_date=end_date)
    v = (view or "trend").strip().lower()
    q = (search or "").strip().lower()

    if v == "monthly_closing":
        items = summary["monthly_closing_statements"]
    elif v == "invoices":
        items = [
            o for o in summary["settled_orders"]
            if not q
            or q in o["order_number"].lower()
            or q in (o.get("invoice_number") or "").lower()
            or q in (o.get("transaction_id") or "").lower()
            or q in o["customer_name"].lower()
            or q in o["customer_contact"].lower()
        ]
    else:
        v = "trend"
        items = summary["daily_trend"]

    sliced, pagination = _paginate_list(items, page, page_size)
    return {
        "period": summary["period"],
        "start_date": summary["start_date"],
        "end_date": summary["end_date"],
        "view": v,
        "trend_granularity": summary["trend_granularity"],
        "kpis": summary["kpis"],
        "items": sliced,
        "all_filtered_items": items,
        "pagination": pagination,
    }


# -----------------------------------------------------------------------------
# Receiving Number-Wise Historical Collection Analytics & Drill-Down Engine
# -----------------------------------------------------------------------------

def _manual_payment_package_title(pay: Payment) -> str:
    ord_obj = pay.order
    if not ord_obj:
        return "-"
    if ord_obj.combo_title:
        return ord_obj.combo_title
    titles = [it.ebook.title for it in ord_obj.items.all() if getattr(it, "ebook", None)]
    return ", ".join(titles) if titles else "-"


def _format_receiving_channel_label(method: str, account_type: Optional[str]) -> str:
    m = (method or "").strip().upper()
    t = (account_type or "personal").strip().lower()
    if m == "BKASH":
        return "বিকাশ (মার্চেন্ট — Make Payment)" if t == "merchant" else "বিকাশ (পার্সোনাল — Send Money)"
    if m == "NAGAD":
        return "নগদ (মার্চেন্ট — Make Payment)" if t == "merchant" else "নগদ (পার্সোনাল — Send Money)"
    return f"{m} ({t.title()})"


def _resolve_receiving_gateway_key(method: str, account_type: Optional[str]) -> str:
    m = (method or "").strip().upper()
    t = (account_type or "personal").strip().lower()
    if m == "BKASH":
        return "merchant_bkash" if t == "merchant" else "manual_bkash"
    return "merchant_nagad" if t == "merchant" else "manual_nagad"


def compute_receiving_number_collections(
    *,
    period: str = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    method: str = "all",
    account_type: str = "all",
    receiving_account_id: Optional[str] = None,
    receiving_number: Optional[str] = None,
    status: str = "ALL",
    search: Optional[str] = None,
    granularity: str = "daily",
) -> Dict[str, Any]:
    """
    Aggregates collections separately per historical Personal & Merchant bKash / Nagad receiving account.
    Accounting invariants:
    - Only SUCCESS / REFUNDED payments count as confirmed approved_collection.
    - PENDING and FAILED/REJECTED/CANCELLED payments are tracked strictly separately and never inflate revenue.
    - Completed refunds deduct once from approved_collection to yield net_collection.
    - Uses Payment.receiving_account / receiving_account_number snapshot rather than current active number.
    """
    now = timezone.now()
    p, start_dt, end_dt, start_str, end_str = _resolve_period_bounds(period, now, start_date, end_date)
    raw_method = (method or "all").strip().upper()
    clean_account_type = (account_type or "all").strip().lower()
    if clean_account_type not in ("all", "personal", "merchant"):
        clean_account_type = "all"

    if raw_method in ("MANUAL_BKASH", "PERSONAL_BKASH"):
        clean_method = "BKASH"
        if clean_account_type == "all":
            clean_account_type = "personal"
    elif raw_method == "MERCHANT_BKASH":
        clean_method = "BKASH"
        if clean_account_type == "all":
            clean_account_type = "merchant"
    elif raw_method in ("MANUAL_NAGAD", "PERSONAL_NAGAD"):
        clean_method = "NAGAD"
        if clean_account_type == "all":
            clean_account_type = "personal"
    elif raw_method == "MERCHANT_NAGAD":
        clean_method = "NAGAD"
        if clean_account_type == "all":
            clean_account_type = "merchant"
    elif raw_method in ("ALL", "BKASH", "NAGAD"):
        clean_method = raw_method
    else:
        clean_method = "ALL"

    clean_status = (status or "ALL").strip().upper()
    clean_gran = (granularity or "daily").strip().lower()
    if clean_gran not in ("daily", "weekly", "monthly"):
        clean_gran = "daily"
    q = (search or "").strip().lower()

    # Load all historical + active receiving accounts
    accounts_qs = (
        PaymentReceivingAccount.objects.select_related("created_by", "updated_by")
        .prefetch_related("periods")
        .all()
        .order_by("method", "account_type", "-is_active", "-activated_at", "-created_at")
    )
    if clean_method in ("BKASH", "NAGAD"):
        accounts_qs = accounts_qs.filter(method=clean_method)
    if clean_account_type in ("personal", "merchant"):
        accounts_qs = accounts_qs.filter(account_type=clean_account_type)
    if receiving_account_id and receiving_account_id.strip():
        accounts_qs = accounts_qs.filter(id=receiving_account_id.strip())
    if receiving_number and receiving_number.strip():
        accounts_qs = accounts_qs.filter(account_number=receiving_number.strip())

    accounts = list(accounts_qs)

    # Filter manual & merchant payments over effective timestamp
    pay_qs = (
        Payment.objects.filter(
            gateway__in=["manual_bkash", "merchant_bkash", "manual_nagad", "merchant_nagad"]
        )
        .select_related("order__user", "order__combo", "receiving_account", "receipt")
        .prefetch_related("order__items__ebook")
        .annotate(effective_at=Coalesce("verified_at", "submitted_at", "created_at"))
    )
    pay_qs = _apply_dt_window(pay_qs, "effective_at", start_dt, end_dt)

    if clean_method == "BKASH":
        pay_qs = pay_qs.filter(gateway__in=["manual_bkash", "merchant_bkash"])
    elif clean_method == "NAGAD":
        pay_qs = pay_qs.filter(gateway__in=["manual_nagad", "merchant_nagad"])

    if clean_account_type == "personal":
        pay_qs = pay_qs.filter(
            models.Q(receiving_account__account_type="personal")
            | models.Q(receiving_account__isnull=True, gateway__in=["manual_bkash", "manual_nagad"])
        )
    elif clean_account_type == "merchant":
        pay_qs = pay_qs.filter(
            models.Q(receiving_account__account_type="merchant")
            | models.Q(receiving_account__isnull=True, gateway__in=["merchant_bkash", "merchant_nagad"])
        )

    if receiving_account_id and receiving_account_id.strip():
        pay_qs = pay_qs.filter(receiving_account_id=receiving_account_id.strip())
    if receiving_number and receiving_number.strip():
        pay_qs = pay_qs.filter(receiving_account_number=receiving_number.strip())
    if clean_status != "ALL":
        pay_qs = pay_qs.filter(status=clean_status)

    matched_payments = list(pay_qs.order_by("-created_at"))
    if q:
        filtered_payments = []
        for pay in matched_payments:
            ord_obj = pay.order
            usr = ord_obj.user if ord_obj else None
            pkg_title = _manual_payment_package_title(pay).lower()
            rec = getattr(pay, "receipt", None)
            haystack = " ".join([
                pay.payment_id or "",
                pay.transaction_id or "",
                rec.invoice_number if rec else "",
                pay.sender_phone or "",
                pay.receiving_account_number or "",
                ord_obj.order_number if ord_obj else "",
                f"{usr.first_name} {usr.last_name or ''}".strip() if usr else "",
                usr.email or "" if usr else "",
                usr.phone or "" if usr else "",
                pkg_title,
            ]).lower()
            if q in haystack:
                filtered_payments.append(pay)
        matched_payments = filtered_payments

    # Completed refunds tied strictly to these payments (single-deduction guarantee)
    payment_ids = [pay.id for pay in matched_payments]
    refund_by_payment: Dict[Any, Decimal] = {}
    if payment_ids:
        refund_qs = Refund.objects.filter(status="COMPLETED", payment_id__in=payment_ids)
        refund_qs = _apply_dt_window(refund_qs, "created_at", start_dt, end_dt)
        for row in refund_qs.values("payment_id").annotate(s=models.Sum("amount")):
            refund_by_payment[row["payment_id"]] = _to_decimal(row["s"])

    # Aggregate buckets per account_id (plus optional UNASSIGNED legacy bucket if unlinked rows exist)
    def _empty_stats(
        acc_id: Optional[str],
        method_key: str,
        num: str,
        acc_obj: Optional[PaymentReceivingAccount],
        fallback_account_type: str = "personal",
    ):
        acct_t = acc_obj.account_type if acc_obj else fallback_account_type
        periods_list = []
        if acc_obj:
            for per in acc_obj.periods.all().order_by("-activated_at"):
                periods_list.append({
                    "id": str(per.id),
                    "activated_at": per.activated_at.isoformat() if per.activated_at else None,
                    "deactivated_at": per.deactivated_at.isoformat() if per.deactivated_at else None,
                    "reason": per.reason or "",
                })
        return {
            "account_id": acc_id,
            "method": method_key,
            "method_label": _format_receiving_channel_label(method_key, acct_t),
            "gateway_key": _resolve_receiving_gateway_key(method_key, acct_t),
            "account_number": num,
            "account_type": acct_t,
            "account_type_label": "Merchant" if acct_t == "merchant" else "Personal",
            "label": acc_obj.label if acc_obj else "Legacy Unassigned",
            "is_active": bool(acc_obj.is_active) if acc_obj else False,
            "activated_at": acc_obj.activated_at.isoformat() if acc_obj and acc_obj.activated_at else None,
            "deactivated_at": acc_obj.deactivated_at.isoformat() if acc_obj and acc_obj.deactivated_at else None,
            "usage_periods": periods_list,
            "total_transactions": 0,
            "total_submitted_amount": Decimal("0.00"),
            "approved_count": 0,
            "approved_collection": Decimal("0.00"),
            "pending_count": 0,
            "pending_amount": Decimal("0.00"),
            "rejected_count": 0,
            "rejected_amount": Decimal("0.00"),
            "refunded_count": 0,
            "refunded_amount": Decimal("0.00"),
            "net_collection": Decimal("0.00"),
            "first_transaction_at": None,
            "last_transaction_at": None,
        }

    buckets: Dict[str, Dict[str, Any]] = {}
    for acc in accounts:
        # When search filter is active and no matching payments hit this account, still show unless search specifically excludes it
        if q and not (
            q in acc.account_number.lower()
            or q in (acc.label or "").lower()
            or q in (acc.account_type or "").lower()
            or any(str(pay.receiving_account_id) == str(acc.id) for pay in matched_payments)
        ):
            continue
        buckets[str(acc.id)] = _empty_stats(str(acc.id), acc.method, acc.account_number, acc, acc.account_type)

    date_buckets: Dict[str, Dict[str, Any]] = {}

    for pay in matched_payments:
        acc = pay.receiving_account
        m_key = acc.method if acc else ("NAGAD" if "nagad" in pay.gateway else "BKASH")
        acct_t = acc.account_type if acc else ("merchant" if pay.gateway.startswith("merchant_") else "personal")
        if acc:
            b_key = str(acc.id)
            if b_key not in buckets:
                buckets[b_key] = _empty_stats(b_key, acc.method, acc.account_number, acc, acct_t)
        else:
            b_key = f"UNASSIGNED:{m_key}:{acct_t}:{pay.receiving_account_number or 'N/A'}"
            if b_key not in buckets:
                buckets[b_key] = _empty_stats(None, m_key, pay.receiving_account_number or "N/A (Legacy)", None, acct_t)

        b = buckets[b_key]
        amt = _to_decimal(pay.amount)
        ref_amt = refund_by_payment.get(pay.id, Decimal("0.00"))
        tx_dt = pay.verified_at or pay.submitted_at or pay.created_at
        local_tx_dt = timezone.localtime(tx_dt) if tx_dt else timezone.localtime(now)

        b["total_transactions"] += 1
        b["total_submitted_amount"] += amt

        if pay.status in ("SUCCESS", "REFUNDED"):
            b["approved_count"] += 1
            b["approved_collection"] += amt
        elif pay.status in ("PENDING", "SUBMITTED", "PROCESSING"):
            b["pending_count"] += 1
            b["pending_amount"] += amt
        elif pay.status in ("FAILED", "REJECTED", "CANCELLED"):
            b["rejected_count"] += 1
            b["rejected_amount"] += amt

        if ref_amt > Decimal("0.00"):
            b["refunded_count"] += 1
            b["refunded_amount"] += ref_amt

        if tx_dt:
            if b["first_transaction_at"] is None or tx_dt < b["first_transaction_at"]:
                b["first_transaction_at"] = tx_dt
            if b["last_transaction_at"] is None or tx_dt > b["last_transaction_at"]:
                b["last_transaction_at"] = tx_dt

        # Date-wise aggregation bucket
        if clean_gran == "monthly":
            dk = local_tx_dt.strftime("%Y-%m")
            dl = local_tx_dt.strftime("%b %Y")
        elif clean_gran == "weekly":
            iso_y, iso_w, _ = local_tx_dt.isocalendar()
            dk = f"{iso_y}-W{iso_w:02d}"
            dl = f"Week {iso_w:02d}, {iso_y}"
        else:
            dk = local_tx_dt.strftime("%Y-%m-%d")
            dl = local_tx_dt.strftime("%d %b %Y")

        if dk not in date_buckets:
            date_buckets[dk] = {
                "bucket_key": dk,
                "label": dl,
                "transactions_count": 0,
                "bkash_approved": Decimal("0.00"),
                "nagad_approved": Decimal("0.00"),
                "personal_bkash_approved": Decimal("0.00"),
                "merchant_bkash_approved": Decimal("0.00"),
                "personal_nagad_approved": Decimal("0.00"),
                "merchant_nagad_approved": Decimal("0.00"),
                "approved_amount": Decimal("0.00"),
                "pending_amount": Decimal("0.00"),
                "rejected_amount": Decimal("0.00"),
                "refunded_amount": Decimal("0.00"),
                "net_collection": Decimal("0.00"),
            }
        db = date_buckets[dk]
        db["transactions_count"] += 1
        if pay.status in ("SUCCESS", "REFUNDED"):
            db["approved_amount"] += amt
            if m_key == "BKASH":
                db["bkash_approved"] += amt
                if acct_t == "merchant":
                    db["merchant_bkash_approved"] += amt
                else:
                    db["personal_bkash_approved"] += amt
            else:
                db["nagad_approved"] += amt
                if acct_t == "merchant":
                    db["merchant_nagad_approved"] += amt
                else:
                    db["personal_nagad_approved"] += amt
        elif pay.status in ("PENDING", "SUBMITTED", "PROCESSING"):
            db["pending_amount"] += amt
        elif pay.status in ("FAILED", "REJECTED", "CANCELLED"):
            db["rejected_amount"] += amt
        if ref_amt > Decimal("0.00"):
            db["refunded_amount"] += ref_amt

    # Finalize net collections & format JSON-serializable account rows + 7-category totals
    summary_totals = {
        "total_personal_bkash_approved": Decimal("0.00"),
        "total_personal_bkash_net": Decimal("0.00"),
        "total_personal_bkash_accounts": 0,
        "total_merchant_bkash_approved": Decimal("0.00"),
        "total_merchant_bkash_net": Decimal("0.00"),
        "total_merchant_bkash_accounts": 0,
        "total_personal_nagad_approved": Decimal("0.00"),
        "total_personal_nagad_net": Decimal("0.00"),
        "total_personal_nagad_accounts": 0,
        "total_merchant_nagad_approved": Decimal("0.00"),
        "total_merchant_nagad_net": Decimal("0.00"),
        "total_merchant_nagad_accounts": 0,
        "total_bkash_approved": Decimal("0.00"),
        "total_bkash_net": Decimal("0.00"),
        "total_bkash_accounts": 0,
        "total_nagad_approved": Decimal("0.00"),
        "total_nagad_net": Decimal("0.00"),
        "total_nagad_accounts": 0,
        "combined_bkash_approved": Decimal("0.00"),
        "combined_bkash_net": Decimal("0.00"),
        "combined_nagad_approved": Decimal("0.00"),
        "combined_nagad_net": Decimal("0.00"),
        "combined_approved_collection": Decimal("0.00"),
        "combined_net_collection": Decimal("0.00"),
        "total_historical_accounts": len(accounts),
        "active_accounts_count": sum(1 for a in accounts if a.is_active),
        "total_transactions": 0,
        "total_submitted_amount": Decimal("0.00"),
        "total_pending_amount": Decimal("0.00"),
        "total_pending_count": 0,
        "total_rejected_amount": Decimal("0.00"),
        "total_rejected_count": 0,
        "total_refunded_amount": Decimal("0.00"),
        "total_refunded_count": 0,
    }

    account_rows: List[Dict[str, Any]] = []
    for b in buckets.values():
        b["net_collection"] = (b["approved_collection"] - b["refunded_amount"]).quantize(Decimal("0.01"))
        is_merchant = b["account_type"] == "merchant"
        if b["account_id"]:
            if b["method"] == "BKASH":
                summary_totals["total_bkash_accounts"] += 1
                if is_merchant:
                    summary_totals["total_merchant_bkash_accounts"] += 1
                else:
                    summary_totals["total_personal_bkash_accounts"] += 1
            else:
                summary_totals["total_nagad_accounts"] += 1
                if is_merchant:
                    summary_totals["total_merchant_nagad_accounts"] += 1
                else:
                    summary_totals["total_personal_nagad_accounts"] += 1

        if b["method"] == "BKASH":
            summary_totals["total_bkash_approved"] += b["approved_collection"]
            summary_totals["total_bkash_net"] += b["net_collection"]
            summary_totals["combined_bkash_approved"] += b["approved_collection"]
            summary_totals["combined_bkash_net"] += b["net_collection"]
            if is_merchant:
                summary_totals["total_merchant_bkash_approved"] += b["approved_collection"]
                summary_totals["total_merchant_bkash_net"] += b["net_collection"]
            else:
                summary_totals["total_personal_bkash_approved"] += b["approved_collection"]
                summary_totals["total_personal_bkash_net"] += b["net_collection"]
        else:
            summary_totals["total_nagad_approved"] += b["approved_collection"]
            summary_totals["total_nagad_net"] += b["net_collection"]
            summary_totals["combined_nagad_approved"] += b["approved_collection"]
            summary_totals["combined_nagad_net"] += b["net_collection"]
            if is_merchant:
                summary_totals["total_merchant_nagad_approved"] += b["approved_collection"]
                summary_totals["total_merchant_nagad_net"] += b["net_collection"]
            else:
                summary_totals["total_personal_nagad_approved"] += b["approved_collection"]
                summary_totals["total_personal_nagad_net"] += b["net_collection"]

        summary_totals["combined_approved_collection"] += b["approved_collection"]
        summary_totals["combined_net_collection"] += b["net_collection"]
        summary_totals["total_transactions"] += b["total_transactions"]
        summary_totals["total_submitted_amount"] += b["total_submitted_amount"]
        summary_totals["total_pending_amount"] += b["pending_amount"]
        summary_totals["total_pending_count"] += b["pending_count"]
        summary_totals["total_rejected_amount"] += b["rejected_amount"]
        summary_totals["total_rejected_count"] += b["rejected_count"]
        summary_totals["total_refunded_amount"] += b["refunded_amount"]
        summary_totals["total_refunded_count"] += b["refunded_count"]

        account_rows.append({
            "account_id": b["account_id"],
            "method": b["method"],
            "method_label": b["method_label"],
            "gateway_key": b["gateway_key"],
            "account_number": b["account_number"],
            "account_type": b["account_type"],
            "account_type_label": b["account_type_label"],
            "label": b["label"],
            "is_active": b["is_active"],
            "activated_at": b["activated_at"],
            "deactivated_at": b["deactivated_at"],
            "usage_periods": b["usage_periods"],
            "total_transactions": b["total_transactions"],
            "total_submitted_amount": str(b["total_submitted_amount"].quantize(Decimal("0.01"))),
            "approved_count": b["approved_count"],
            "approved_collection": str(b["approved_collection"].quantize(Decimal("0.01"))),
            "pending_count": b["pending_count"],
            "pending_amount": str(b["pending_amount"].quantize(Decimal("0.01"))),
            "rejected_count": b["rejected_count"],
            "rejected_amount": str(b["rejected_amount"].quantize(Decimal("0.01"))),
            "refunded_count": b["refunded_count"],
            "refunded_amount": str(b["refunded_amount"].quantize(Decimal("0.01"))),
            "net_collection": str(b["net_collection"]),
            "first_transaction_at": b["first_transaction_at"].isoformat() if b["first_transaction_at"] else None,
            "last_transaction_at": b["last_transaction_at"].isoformat() if b["last_transaction_at"] else None,
        })

    date_series = []
    for dk in sorted(date_buckets.keys()):
        db = date_buckets[dk]
        net_val = (db["approved_amount"] - db["refunded_amount"]).quantize(Decimal("0.01"))
        date_series.append({
            "bucket_key": dk,
            "label": db["label"],
            "transactions_count": db["transactions_count"],
            "bkash_approved": str(db["bkash_approved"].quantize(Decimal("0.01"))),
            "nagad_approved": str(db["nagad_approved"].quantize(Decimal("0.01"))),
            "personal_bkash_approved": str(db["personal_bkash_approved"].quantize(Decimal("0.01"))),
            "merchant_bkash_approved": str(db["merchant_bkash_approved"].quantize(Decimal("0.01"))),
            "personal_nagad_approved": str(db["personal_nagad_approved"].quantize(Decimal("0.01"))),
            "merchant_nagad_approved": str(db["merchant_nagad_approved"].quantize(Decimal("0.01"))),
            "approved_amount": str(db["approved_amount"].quantize(Decimal("0.01"))),
            "pending_amount": str(db["pending_amount"].quantize(Decimal("0.01"))),
            "rejected_amount": str(db["rejected_amount"].quantize(Decimal("0.01"))),
            "refunded_amount": str(db["refunded_amount"].quantize(Decimal("0.01"))),
            "net_collection": str(net_val),
        })

    serialized_summary = {
        k: (str(v.quantize(Decimal("0.01"))) if isinstance(v, Decimal) else v)
        for k, v in summary_totals.items()
    }

    return {
        "period": p,
        "start_date": start_str,
        "end_date": end_str,
        "method": clean_method,
        "account_type": clean_account_type,
        "status": clean_status,
        "granularity": clean_gran,
        "summary": serialized_summary,
        "accounts": account_rows,
        "date_breakdown": date_series,
    }


def get_receiving_account_transactions(
    account_id: str,
    *,
    period: str = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status: str = "ALL",
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
) -> Dict[str, Any]:
    """Returns paginated detailed transaction drill-down for a specific PaymentReceivingAccount."""
    from apps.core_platform.exceptions import NotFoundException

    acc = PaymentReceivingAccount.objects.filter(id=account_id).first()
    if not acc:
        raise NotFoundException(details={"message": "রিসিভিং অ্যাকাউন্ট পাওয়া যায়নি।"})

    now = timezone.now()
    p, start_dt, end_dt, start_str, end_str = _resolve_period_bounds(period, now, start_date, end_date)
    clean_status = (status or "ALL").strip().upper()
    q = (search or "").strip().lower()

    qs = (
        Payment.objects.filter(receiving_account=acc)
        .select_related("order__user", "order__combo", "verified_by", "rejected_by", "receipt")
        .prefetch_related("order__items__ebook", "refunds")
        .annotate(effective_at=Coalesce("verified_at", "submitted_at", "created_at"))
        .order_by("-created_at")
    )
    qs = _apply_dt_window(qs, "effective_at", start_dt, end_dt)
    if clean_status != "ALL":
        qs = qs.filter(status=clean_status)

    rows: List[Dict[str, Any]] = []
    totals = {
        "total_transactions": 0,
        "approved_collection": Decimal("0.00"),
        "pending_amount": Decimal("0.00"),
        "rejected_amount": Decimal("0.00"),
        "refunded_amount": Decimal("0.00"),
    }

    for pay in qs:
        ord_obj = pay.order
        usr = ord_obj.user if ord_obj else None
        student_name = f"{usr.first_name} {usr.last_name or ''}".strip() if usr else "Customer"
        pkg_name = _manual_payment_package_title(pay)
        resp = pay.raw_gateway_response if isinstance(pay.raw_gateway_response, dict) else {}
        sender = pay.sender_phone or resp.get("sender_phone") or "-"
        rec = getattr(pay, "receipt", None)

        if q:
            haystack = " ".join([
                pay.transaction_id or "",
                pay.payment_id or "",
                rec.invoice_number if rec else "",
                sender,
                student_name,
                str(usr.id) if usr else "",
                usr.email or "" if usr else "",
                usr.phone or "" if usr else "",
                ord_obj.order_number if ord_obj else "",
                pkg_name,
            ]).lower()
            if q not in haystack:
                continue

        amt = _to_decimal(pay.amount)
        ref_amt = sum(
            (_to_decimal(r.amount) for r in pay.refunds.all() if r.status == "COMPLETED"),
            Decimal("0.00"),
        )
        totals["total_transactions"] += 1
        if pay.status in ("SUCCESS", "REFUNDED"):
            totals["approved_collection"] += amt
        elif pay.status in ("PENDING", "SUBMITTED", "PROCESSING"):
            totals["pending_amount"] += amt
        elif pay.status in ("FAILED", "REJECTED", "CANCELLED"):
            totals["rejected_amount"] += amt
        totals["refunded_amount"] += ref_amt

        rows.append({
            "id": str(pay.id),
            "payment_id": pay.payment_id,
            "transaction_id": pay.transaction_id or "-",
            "receipt_number": rec.invoice_number if rec else None,
            "receipt_status": rec.receipt_status if rec else None,
            "sender_phone": sender,
            "student_id": str(usr.id) if usr else None,
            "student_name": student_name,
            "student_contact": (usr.phone or usr.email) if usr else "-",
            "method": acc.method,
            "account_type": acc.account_type,
            "account_type_label": "Merchant" if acc.account_type == "merchant" else "Personal",
            "method_label": _format_receiving_channel_label(acc.method, acc.account_type),
            "receiving_account_id": str(acc.id),
            "receiving_account_number": pay.receiving_account_number or acc.account_number,
            "order_id": str(ord_obj.id) if ord_obj else None,
            "order_number": ord_obj.order_number if ord_obj else "-",
            "package_name": pkg_name,
            "amount": str(amt.quantize(Decimal("0.01"))),
            "refunded_amount": str(ref_amt.quantize(Decimal("0.01"))),
            "net_amount": str((amt - ref_amt if pay.status in ("SUCCESS", "REFUNDED") else Decimal("0.00")).quantize(Decimal("0.01"))),
            "submitted_at": (pay.submitted_at or pay.created_at).isoformat() if (pay.submitted_at or pay.created_at) else None,
            "verified_at": pay.verified_at.isoformat() if pay.verified_at else None,
            "verified_by_name": (
                f"{pay.verified_by.first_name} {pay.verified_by.last_name or ''}".strip() or pay.verified_by.email
                if pay.verified_by
                else None
            ),
            "rejected_at": pay.rejected_at.isoformat() if pay.rejected_at else None,
            "rejection_reason": pay.rejection_reason or "",
            "status": pay.status,
        })

    sliced, pagination = _paginate_list(rows, page, page_size)
    net_coll = (totals["approved_collection"] - totals["refunded_amount"]).quantize(Decimal("0.01"))
    return {
        "account": {
            "id": str(acc.id),
            "method": acc.method,
            "method_label": _format_receiving_channel_label(acc.method, acc.account_type),
            "account_number": acc.account_number,
            "account_type": acc.account_type,
            "account_type_label": "Merchant" if acc.account_type == "merchant" else "Personal",
            "label": acc.label,
            "is_active": acc.is_active,
            "activated_at": acc.activated_at.isoformat() if acc.activated_at else None,
            "deactivated_at": acc.deactivated_at.isoformat() if acc.deactivated_at else None,
        },
        "period": p,
        "start_date": start_str,
        "end_date": end_str,
        "status": clean_status,
        "totals": {
            "total_transactions": totals["total_transactions"],
            "approved_collection": str(totals["approved_collection"].quantize(Decimal("0.01"))),
            "pending_amount": str(totals["pending_amount"].quantize(Decimal("0.01"))),
            "rejected_amount": str(totals["rejected_amount"].quantize(Decimal("0.01"))),
            "refunded_amount": str(totals["refunded_amount"].quantize(Decimal("0.01"))),
            "net_collection": str(net_coll),
        },
        "items": sliced,
        "all_filtered_items": rows,
        "pagination": pagination,
    }
