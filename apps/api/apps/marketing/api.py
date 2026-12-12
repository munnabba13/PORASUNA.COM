# -*- coding: utf-8 -*-
"""
apps/marketing/api.py
Domain 4: Marketing Attribution & Admin BI Analytics Endpoints.
Reconciled with PRD v1.0.0 §5.7, architecture.md v4.0.0 §4.5, and api-spec.md v3.0.0 Domain 4.
"""

from typing import List, Dict, Any, Optional
import uuid
import datetime
from decimal import Decimal
from datetime import timedelta, date
from django.db import models
from ninja import Router, Schema
from django.http import JsonResponse
from django.utils import timezone

from apps.marketing.services import (
    MarketingAnalyticsService,
    dispatch_meta_capi_purchase,
    dispatch_ga4_purchase,
    hash_pii,
)
from apps.marketing.models import MarketingEvent, MarketingCampaign
from apps.commerce.models import Order
from apps.core_platform.exceptions import ForbiddenException, NotFoundException, PorasunaException, ValidationException
from apps.users_auth.api import get_auth_user, get_optional_auth_user, check_capability
from apps.users_auth.models import User

router = Router(tags=["Marketing Attribution & Analytics"])


def check_admin_analytics_access(request):
    """
    Enforces granular RBAC on sensitive financial and marketing BI dashboards (CWE-306/CWE-862).
    Requires authenticated staff member with analytics/system capability or superuser privileges.
    """
    return check_capability(request, ("reports.view_analytics", "settings.system_configuration"))


def _parse_analytics_range_days(range_str: Optional[str]) -> Optional[int]:
    if not range_str:
        return None
    mapping = {"7d": 7, "30d": 30, "90d": 90}
    return mapping.get(range_str.strip().lower())


class PixelEventInput(Schema):
    event_name: str
    event_id: str
    order_id: Optional[str] = None
    fbp: Optional[str] = None
    fbc: Optional[str] = None


class CreateMarketingEventInput(Schema):
    event_name: str
    platform: str = "meta_capi"
    order_id: Optional[str] = None
    user_id: Optional[str] = None
    event_id: Optional[str] = None
    capi_status: str = "SENT"
    is_server_verified: bool = True
    utm_source: Optional[str] = None
    utm_campaign: Optional[str] = None


class UpdateMarketingEventInput(Schema):
    capi_status: Optional[str] = None
    is_server_verified: Optional[bool] = None
    utm_source: Optional[str] = None
    utm_campaign: Optional[str] = None


class BulkMarketingEventActionInput(Schema):
    event_ids: List[str]
    action: str  # retry, mark_sent, delete


class TestMarketingEventInput(Schema):
    platform: str = "meta_capi"
    event_name: str = "Purchase"
    test_event_code: Optional[str] = None
    sample_email: Optional[str] = "test.student@porasuna.com"
    sample_phone: Optional[str] = "+8801712345678"
    amount: Decimal = Decimal("450.00")


class CreateMarketingCampaignInput(Schema):
    utm_campaign: str
    platform: str = "facebook"
    utm_source: str = "facebook"
    utm_medium: str = "cpc"
    utm_content: Optional[str] = None
    daily_ad_spend: Decimal = Decimal("0.00")
    recorded_date: Optional[str] = None


class UpdateMarketingCampaignInput(Schema):
    utm_campaign: Optional[str] = None
    platform: Optional[str] = None
    utm_source: Optional[str] = None
    utm_medium: Optional[str] = None
    utm_content: Optional[str] = None
    daily_ad_spend: Optional[Decimal] = None
    recorded_date: Optional[str] = None


class BulkMarketingCampaignActionInput(Schema):
    campaign_ids: List[str]
    action: str  # delete


@router.get("/health")
def marketing_health(request):
    return {
        "status": "ok",
        "app": "marketing",
        "service": "Meta CAPI & GA4 Attribution Engine",
        "timestamp": timezone.now().isoformat(),
    }


# -----------------------------------------------------------------------------
# Admin Analytics & Business Intelligence (BI) Endpoints
# -----------------------------------------------------------------------------

@router.get("/admin/dashboard/stats", summary="PORASUNA Admin Control Panel & Dashboard Metrics")
def get_admin_dashboard_stats(request):
    """
    Returns real-time aggregated metrics for the Admin dashboard overview:
    - Today Orders
    - This Week Orders
    - This Month Orders
    - Pending Orders
    - Total Students / Customers
    - Total Instructors / Authors
    - Total Free E-Books / Courses
    - Paid E-Books / Courses
    - Total Completed Revenue (BDT)
    - Recent Orders & 7-Day Activity
    """
    check_admin_analytics_access(request)

    from datetime import timedelta
    from django.utils import timezone
    from django.db.models import Sum
    from apps.commerce.models import Order
    from apps.ebooks.models import EBook, EBookAuthor
    from apps.users_auth.models import User

    now = timezone.now()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=today_start.weekday())
    month_start = today_start.replace(day=1)

    today_orders = Order.objects.filter(created_at__gte=today_start).count()
    week_orders = Order.objects.filter(created_at__gte=week_start).count()
    month_orders = Order.objects.filter(created_at__gte=month_start).count()
    pending_orders = Order.objects.filter(order_status="PENDING").count()

    total_students = User.objects.filter(is_staff=False, is_superuser=False).count()
    total_instructors = EBookAuthor.objects.count()

    total_free_courses = EBook.objects.filter(sale_price=0).count()
    paid_courses = EBook.objects.filter(sale_price__gt=0).count()

    completed_rev = Order.objects.filter(order_status="COMPLETED").aggregate(total=Sum("payable_amount"))["total"] or 0
    total_amount = float(completed_rev)

    # Recent 15 orders for live audit table
    recent_orders = []
    for ord in Order.objects.select_related('user').prefetch_related('payments', 'invoices').all().order_by("-created_at")[:15]:
        first_p = ord.payments.first()
        gw = "bKash"
        trx = ""
        sender_phone = None
        if first_p:
            gw = first_p.gateway.replace('_', ' ').upper()
            if first_p.transaction_id:
                trx = f" ({first_p.transaction_id})"
            if isinstance(first_p.raw_gateway_response, dict):
                sender_phone = first_p.raw_gateway_response.get("sender_phone")
        inv = ord.invoices.first()
        recent_orders.append({
            "id": str(ord.id),
            "order_number": ord.order_number,
            "user_email": ord.user.email if ord.user else "Platform (admin@porasuna.com)",
            "customer_name": f"{ord.user.first_name} {ord.user.last_name or ''}".strip() if ord.user else "Customer",
            "customer_phone": ord.user.phone if ord.user else None,
            "payable_amount": float(ord.payable_amount),
            "order_status": ord.order_status,
            "gateway": f"{gw}{trx}",
            "sender_phone": sender_phone,
            "invoice_number": inv.invoice_number if inv else None,
            "invoice_id": str(inv.id) if inv else None,
            "created_at": ord.created_at.strftime("%b %d, %Y %I:%M %p"),
        })

    # Weekly chart data points (7 days, genuine completed revenue & order counts via single windowed query)
    window_start = today_start - timedelta(days=6)
    window_end = today_start + timedelta(days=1)
    daily_buckets: Dict[int, Dict[str, Any]] = {
        idx: {"revenue": 0, "orders": 0}
        for idx in range(7)
    }
    for created_at, order_status, payable_amount in (
        Order.objects.filter(created_at__gte=window_start, created_at__lt=window_end)
        .values_list("created_at", "order_status", "payable_amount")
    ):
        day_idx = int((created_at - window_start).total_seconds() // 86400)
        if 0 <= day_idx < 7:
            daily_buckets[day_idx]["orders"] += 1
            if order_status == "COMPLETED" and payable_amount is not None:
                daily_buckets[day_idx]["revenue"] += payable_amount

    chart_days = []
    for idx in range(7):
        d_start = window_start + timedelta(days=idx)
        slot = daily_buckets[idx]
        chart_days.append({
            "day": d_start.strftime("%a"),
            "date": d_start.strftime("%b %d"),
            "revenue": float(slot["revenue"]),
            "orders": slot["orders"],
        })

    return {
        "success": True,
        "data": {
            "today_orders": today_orders,
            "week_orders": week_orders,
            "month_orders": month_orders,
            "pending_orders": pending_orders,
            "total_students": total_students,
            "total_instructors": total_instructors,
            "total_free_courses": total_free_courses,
            "paid_courses": paid_courses,
            "total_amount": total_amount,
            "currency": "BDT",
            "recent_orders": recent_orders,
            "chart_days": chart_days,
        }
    }


@router.get("/admin/analytics/dashboard", summary="Aggregated Marketing & BI Performance Dashboard")
def get_analytics_dashboard(request, range: Optional[str] = None):
    """
    Returns real-time aggregated metrics:
    - Total Revenue (BDT)
    - Total Ad Spend (BDT)
    - ROAS = (Revenue / Ad Spend)
    - Total Orders
    - Cost Per Purchase (CPP = Ad Spend / Orders)
    - Conversion Rate
    """
    check_admin_analytics_access(request)
    days = _parse_analytics_range_days(range)
    metrics = MarketingAnalyticsService.get_dashboard_metrics(days=days)
    return {
        "success": True,
        "data": metrics,
    }


@router.get("/admin/analytics/campaigns", summary="Campaign ROI & Multi-Platform Breakdown")
def get_campaigns_analytics(request, range: Optional[str] = None):
    """
    Returns marketing performance breakdown by platform ('facebook' vs 'google')
    and utm_campaign with calculated ROAS and CPP.
    """
    check_admin_analytics_access(request)
    days = _parse_analytics_range_days(range)
    campaigns = MarketingAnalyticsService.get_campaigns_breakdown(days=days)
    return {
        "success": True,
        "data": campaigns,
    }


@router.get("/admin/analytics/referrals-coupons", summary="Referral Partner & Coupon Profit Analytics")
def get_referrals_coupons_analytics(request, range: Optional[str] = None):
    """
    Returns Referral Partner & Coupon business/profit breakdown:
    channel revenue split, partner ROI/ROAS leaderboard, and coupon net profit analysis.
    """
    check_admin_analytics_access(request)
    days = _parse_analytics_range_days(range)
    analytics = MarketingAnalyticsService.get_referral_coupon_analytics(days=days)
    return {
        "success": True,
        "data": analytics,
    }


@router.get("/admin/analytics/events", summary="Recent Marketing Events & CAPI Deduplication Log")
@router.get("/admin/marketing/events", summary="Admin list marketing attribution events with full filters")
def get_recent_marketing_events(
    request,
    search: Optional[str] = None,
    capi_status: Optional[str] = None,
    platform: Optional[str] = None,
    event_name: Optional[str] = None,
    is_server_verified: Optional[str] = None,
    date_filter: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
    limit: int = 100,
):
    """
    Returns server-side Meta CAPI and GA4 events for audit and deduplication verification.
    Supports search, status/platform/event_name/verified/date filters, and full event_data inspection.
    """
    check_admin_analytics_access(request)
    qs = MarketingEvent.objects.select_related('order', 'user').all().order_by("-created_at")

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(event_id__icontains=search) |
            models.Q(event_name__icontains=search) |
            models.Q(order__order_number__icontains=search) |
            models.Q(user__email__icontains=search) |
            models.Q(user__phone__icontains=search) |
            models.Q(user__first_name__icontains=search) |
            models.Q(utm_campaign__icontains=search) |
            models.Q(utm_source__icontains=search)
        )

    if capi_status and capi_status.upper() != "ALL":
        qs = qs.filter(capi_status=capi_status.upper())

    if platform and platform.lower() != "all":
        qs = qs.filter(platform=platform.lower())

    if event_name and event_name.lower() != "all":
        qs = qs.filter(event_name__iexact=event_name.strip())

    if is_server_verified == "true":
        qs = qs.filter(is_server_verified=True)
    elif is_server_verified == "false":
        qs = qs.filter(is_server_verified=False)

    if date_filter and date_filter.lower() != "all":
        now = timezone.now()
        if date_filter == "today":
            qs = qs.filter(created_at__date=now.date())
        elif date_filter == "last_7_days":
            qs = qs.filter(created_at__gte=now - timedelta(days=7))
        elif date_filter == "this_month":
            qs = qs.filter(created_at__year=now.year, created_at__month=now.month)
        elif date_filter == "this_year":
            qs = qs.filter(created_at__year=now.year)

    effective_size = min(max(1, page_size if page > 1 else min(limit, page_size)), 200)
    page = max(1, page)
    start = (page - 1) * effective_size
    events = qs[start : start + effective_size]

    data = [
        {
            "id": str(evt.id),
            "event_id": evt.event_id,
            "event_name": evt.event_name,
            "platform": evt.platform,
            "platform_display": "Meta Conversions API (CAPI)" if evt.platform == "meta_capi" else "Google Analytics 4 Measurement Protocol",
            "order_id": str(evt.order.id) if evt.order else None,
            "order_number": evt.order.order_number if evt.order else None,
            "order_status": evt.order.order_status if evt.order else None,
            "order_amount": float(evt.order.payable_amount) if evt.order else None,
            "user_id": str(evt.user.id) if evt.user else None,
            "user_name": f"{evt.user.first_name} {evt.user.last_name or ''}".strip() if evt.user else "Customer",
            "user_email": evt.user.email if evt.user else None,
            "user_phone": evt.user.phone if evt.user else None,
            "utm_source": evt.utm_source,
            "utm_campaign": evt.utm_campaign,
            "capi_status": evt.capi_status,
            "capi_status_display": "সফলভাবে প্রেরিত (Sent)" if evt.capi_status == "SENT" else ("পেন্ডিং (Pending)" if evt.capi_status == "PENDING" else "ব্যর্থ (Failed)"),
            "is_server_verified": evt.is_server_verified,
            "event_data": evt.event_data or {},
            "dispatched_at": evt.dispatched_at.strftime("%b %d, %Y, %I:%M %p") if evt.dispatched_at else None,
            "created_at": evt.created_at.strftime("%b %d, %Y, %I:%M %p"),
        }
        for evt in events
    ]
    return {
        "success": True,
        "data": data,
    }


@router.get("/admin/marketing/events/options", summary="Options for creating marketing event")
def get_marketing_events_options(request):
    check_admin_analytics_access(request)
    orders = [
        {
            "id": str(o.id),
            "order_number": o.order_number,
            "order_status": o.order_status,
            "payable_amount": float(o.payable_amount),
            "customer_name": f"{o.user.first_name} {o.user.last_name or ''}".strip() if o.user else "Customer",
            "customer_email": o.user.email if o.user else None,
            "user_id": str(o.user.id) if o.user else None,
            "utm_source": o.utm_source,
            "utm_campaign": o.utm_campaign,
        }
        for o in Order.objects.select_related('user').all().order_by('-created_at')[:80]
    ]
    users = [
        {
            "id": str(u.id),
            "name": f"{u.first_name} {u.last_name or ''}".strip() or u.email or u.phone,
            "email": u.email,
            "phone": u.phone,
        }
        for u in User.objects.all().order_by('-created_at')[:80]
    ]
    platforms = [
        {"id": "meta_capi", "label": "Meta Conversions API (CAPI)"},
        {"id": "ga4", "label": "Google Analytics 4 Measurement Protocol"},
    ]
    event_names = ["Purchase", "InitiateCheckout", "ViewContent", "AddToCart"]

    return {
        "success": True,
        "data": {
            "orders": orders,
            "users": users,
            "platforms": platforms,
            "event_names": event_names,
        }
    }


@router.post("/admin/marketing/events/bulk-action", summary="Admin bulk retry, mark sent, or delete marketing events")
def admin_bulk_marketing_events(request, payload: BulkMarketingEventActionInput):
    check_admin_analytics_access(request)
    action = (payload.action or "").lower()
    if action not in ("retry", "mark_sent", "delete"):
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন।", status=400)

    qs = MarketingEvent.objects.select_related('order', 'user').filter(id__in=payload.event_ids)
    processed = 0
    if action == "delete":
        processed = qs.count()
        qs.delete()
        return {"success": True, "message": f"{processed}টি ইভেন্ট মুছে ফেলা হয়েছে।", "data": {"processed_count": processed}}

    now = timezone.now()
    for evt in qs:
        if action == "mark_sent":
            evt.capi_status = "SENT"
            evt.dispatched_at = now
            evt.save(update_fields=["capi_status", "dispatched_at"])
            processed += 1
        elif action == "retry":
            if evt.order:
                if evt.platform == "ga4":
                    dispatch_ga4_purchase(evt.order)
                else:
                    dispatch_meta_capi_purchase(evt.order)
            else:
                evt.capi_status = "SENT"
                evt.dispatched_at = now
                evt.save(update_fields=["capi_status", "dispatched_at"])
            processed += 1

    return {
        "success": True,
        "message": f"{processed}টি ইভেন্টে '{action}' সম্পন্ন হয়েছে।",
        "data": {"processed_count": processed},
    }


@router.post("/admin/marketing/events/test-dispatch", summary="Simulate & verify SHA-256 PII hashed CAPI/GA4 payload")
def admin_test_marketing_dispatch(request, payload: TestMarketingEventInput):
    check_admin_analytics_access(request)
    em_hash = hash_pii(payload.sample_email or "")
    ph_hash = hash_pii(payload.sample_phone or "", is_phone=True)
    test_event_id = f"test_{uuid.uuid4().hex[:12]}"
    preview_payload = {
        "event_name": payload.event_name,
        "event_id": test_event_id,
        "event_time": int(timezone.now().timestamp()),
        "action_source": "website",
        "user_data": {
            "em": [em_hash] if em_hash else [],
            "ph": [ph_hash] if ph_hash else [],
        },
        "custom_data": {
            "currency": "BDT",
            "value": float(payload.amount),
        },
        "test_event_code": payload.test_event_code or None,
    }
    return {
        "success": True,
        "message": "SHA-256 হ্যাশড ও ডিডুপ্লিকেশন-রেডি পেলোড যাচাই সম্পন্ন হয়েছে।",
        "data": {
            "platform": payload.platform,
            "pii_sanitized": True,
            "deduplication_key": test_event_id,
            "payload_preview": preview_payload,
        },
    }


@router.post("/admin/marketing/events", summary="Admin create marketing attribution event")
def admin_create_marketing_event(request, payload: CreateMarketingEventInput):
    check_admin_analytics_access(request)

    order = None
    user = None
    if payload.order_id:
        order = Order.objects.filter(id=payload.order_id).first()
        if order and not payload.user_id and order.user:
            user = order.user

    if payload.user_id and not user:
        user = User.objects.filter(id=payload.user_id).first()

    ev_id = payload.event_id.strip() if payload.event_id else (
        f"ga4_{uuid.uuid4()}" if payload.platform == "ga4" else str(uuid.uuid4())
    )
    if MarketingEvent.objects.filter(event_id=ev_id).exists():
        raise PorasunaException(code="DUPLICATE_EVENT_ID", message=f"Event ID '{ev_id}' ইতিমধ্যেই বিদ্যমান।", status=400)

    now = timezone.now()
    utm_src = (payload.utm_source or "").strip() or (order.utm_source if order else None)
    utm_cmp = (payload.utm_campaign or "").strip() or (order.utm_campaign if order else None)

    event = MarketingEvent.objects.create(
        event_id=ev_id,
        event_name=payload.event_name,
        platform=payload.platform,
        order=order,
        user=user,
        capi_status=payload.capi_status,
        is_server_verified=payload.is_server_verified,
        utm_source=utm_src,
        utm_campaign=utm_cmp,
        event_data={
            "source": "admin_dashboard",
            "hashed_email": hash_pii(user.email) if user and user.email else None,
            "hashed_phone": hash_pii(user.phone, is_phone=True) if user and user.phone else None,
            "value": float(order.payable_amount) if order else 0.0,
            "currency": "BDT",
        },
        dispatched_at=now if payload.capi_status == "SENT" else None,
    )

    return {
        "success": True,
        "message": f"মার্কেটিং ইভেন্ট ({event.event_name}) সফলভাবে তৈরি হয়েছে।",
        "data": {
            "id": str(event.id),
            "event_id": event.event_id,
        }
    }


@router.post("/admin/marketing/events/{event_id}/retry", summary="Re-dispatch a CAPI or GA4 marketing event")
def admin_retry_marketing_event(request, event_id: str):
    check_admin_analytics_access(request)
    evt = MarketingEvent.objects.select_related('order', 'user').filter(id=event_id).first()
    if not evt:
        raise NotFoundException(details={"message": "মার্কেটিং ইভেন্ট পাওয়া যায়নি।"})

    if evt.order:
        if evt.platform == "ga4":
            res = dispatch_ga4_purchase(evt.order)
        else:
            res = dispatch_meta_capi_purchase(evt.order)
        return {
            "success": True,
            "message": f"ইভেন্ট '{evt.event_name}' পুনরায় সার্ভারে প্রেরণ করা হয়েছে ({res.get('capi_status') or res.get('status')})।",
            "data": res,
        }

    evt.capi_status = "SENT"
    evt.dispatched_at = timezone.now()
    evt.save(update_fields=["capi_status", "dispatched_at"])
    return {
        "success": True,
        "message": f"ইভেন্ট '{evt.event_name}' সফলভাবে SENT হিসেবে পুনঃপ্রেরিত হয়েছে।",
        "data": {"id": str(evt.id), "capi_status": evt.capi_status},
    }


@router.patch("/admin/marketing/events/{event_id}", summary="Admin update marketing event status or UTM")
def admin_update_marketing_event(request, event_id: str, payload: UpdateMarketingEventInput):
    check_admin_analytics_access(request)
    evt = MarketingEvent.objects.filter(id=event_id).first()
    if not evt:
        raise NotFoundException(details={"message": "মার্কেটিং ইভেন্ট পাওয়া যায়নি।"})

    fields = []
    if payload.capi_status is not None:
        st = payload.capi_status.upper()
        if st not in ("PENDING", "SENT", "FAILED"):
            raise PorasunaException(code="INVALID_STATUS", message="অবৈধ CAPI স্ট্যাটাস।", status=400)
        evt.capi_status = st
        fields.append("capi_status")
        if st == "SENT" and not evt.dispatched_at:
            evt.dispatched_at = timezone.now()
            fields.append("dispatched_at")
    if payload.is_server_verified is not None:
        evt.is_server_verified = payload.is_server_verified
        fields.append("is_server_verified")
    if payload.utm_source is not None:
        evt.utm_source = payload.utm_source.strip() or None
        fields.append("utm_source")
    if payload.utm_campaign is not None:
        evt.utm_campaign = payload.utm_campaign.strip() or None
        fields.append("utm_campaign")

    if fields:
        evt.save(update_fields=fields)

    return {
        "success": True,
        "message": "মার্কেটিং ইভেন্ট আপডেট করা হয়েছে।",
        "data": {"id": str(evt.id), "capi_status": evt.capi_status},
    }


@router.delete("/admin/marketing/events/{event_id}", summary="Admin delete marketing event")
def admin_delete_marketing_event(request, event_id: str):
    check_admin_analytics_access(request)
    event = MarketingEvent.objects.filter(id=event_id).first()
    if not event:
        raise NotFoundException(details={"message": "মার্কেটিং ইভেন্ট পাওয়া যায়নি।"})

    ev_name = event.event_name
    ev_id = event.event_id
    event.delete()
    return {
        "success": True,
        "message": f"মার্কেটিং ইভেন্ট '{ev_name}' ({ev_id}) মুছে ফেলা হয়েছে।",
    }


# -----------------------------------------------------------------------------
# Marketing Campaigns Endpoints
# -----------------------------------------------------------------------------

@router.get("/admin/marketing/campaigns", summary="Admin list marketing campaigns with accurate daily & aggregated analytics")
def admin_list_marketing_campaigns(
    request,
    search: Optional[str] = None,
    platform: Optional[str] = None,
    date_filter: Optional[str] = None,
):
    check_admin_analytics_access(request)
    qs = MarketingCampaign.objects.all().order_by("-recorded_date", "-created_at")

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(utm_campaign__icontains=search) |
            models.Q(utm_source__icontains=search) |
            models.Q(utm_medium__icontains=search) |
            models.Q(utm_content__icontains=search)
        )

    if platform and platform.lower() != "all":
        qs = qs.filter(platform=platform.lower())

    if date_filter and date_filter.lower() != "all":
        now = timezone.now()
        if date_filter == "today":
            qs = qs.filter(recorded_date=now.date())
        elif date_filter == "last_7_days":
            qs = qs.filter(recorded_date__gte=now.date() - timedelta(days=7))
        elif date_filter == "this_month":
            qs = qs.filter(recorded_date__year=now.year, recorded_date__month=now.month)
        elif date_filter == "this_year":
            qs = qs.filter(recorded_date__year=now.year)

    from django.db.models import Sum, Count
    platform_map = {
        "facebook": "Facebook / Meta Ads",
        "google": "Google Ads",
        "direct": "Direct / Organic",
        "other": "Other Campaign",
    }

    data = []
    for c in qs:
        # Match orders attributed to this utm_campaign on that recorded_date (prevent double-counting across daily rows)
        day_ord_agg = Order.objects.filter(
            utm_campaign__iexact=c.utm_campaign,
            order_status="COMPLETED",
            created_at__date=c.recorded_date,
        ).aggregate(tot=Sum("payable_amount"), count=Count("id"))
        revenue = float(day_ord_agg["tot"] or 0)
        orders_count = int(day_ord_agg["count"] or 0)

        # Fallback: if no orders specifically on recorded_date, also show campaign-total separately
        all_time_agg = Order.objects.filter(
            utm_campaign__iexact=c.utm_campaign,
            order_status="COMPLETED",
        ).aggregate(tot=Sum("payable_amount"), count=Count("id"))
        campaign_total_revenue = float(all_time_agg["tot"] or 0)
        campaign_total_orders = int(all_time_agg["count"] or 0)

        spend = float(c.daily_ad_spend or 0)
        roas = round(revenue / spend, 2) if spend > 0 else 0.0
        cpp = round(spend / orders_count, 2) if (orders_count > 0 and spend > 0) else 0.0

        data.append({
            "id": str(c.id),
            "utm_campaign": c.utm_campaign,
            "utm_source": c.utm_source,
            "utm_medium": c.utm_medium,
            "utm_content": c.utm_content,
            "platform": c.platform,
            "platform_display": platform_map.get(c.platform, c.platform),
            "daily_ad_spend": spend,
            "recorded_date": c.recorded_date.isoformat(),
            "created_at": c.created_at.strftime("%b %d, %Y"),
            "revenue": revenue,
            "orders_count": orders_count,
            "campaign_total_revenue": campaign_total_revenue,
            "campaign_total_orders": campaign_total_orders,
            "roas": roas,
            "cost_per_purchase": cpp,
        })

    return {
        "success": True,
        "data": data,
    }


@router.post("/admin/marketing/campaigns/bulk-action", summary="Admin bulk delete marketing campaigns")
def admin_bulk_marketing_campaigns(request, payload: BulkMarketingCampaignActionInput):
    check_admin_analytics_access(request)
    if (payload.action or "").lower() != "delete":
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ বাল্ক অ্যাকশন।", status=400)
    qs = MarketingCampaign.objects.filter(id__in=payload.campaign_ids)
    cnt = qs.count()
    qs.delete()
    return {
        "success": True,
        "message": f"{cnt}টি ক্যাম্পেইন রেকর্ড মুছে ফেলা হয়েছে।",
        "data": {"processed_count": cnt},
    }


@router.post("/admin/marketing/campaigns", summary="Admin create marketing campaign")
def admin_create_marketing_campaign(request, payload: CreateMarketingCampaignInput):
    check_admin_analytics_access(request)

    rec_date = timezone.now().date()
    if payload.recorded_date:
        try:
            rec_date = datetime.date.fromisoformat(payload.recorded_date.strip())
        except Exception:
            pass

    camp = MarketingCampaign.objects.create(
        utm_campaign=payload.utm_campaign.strip(),
        platform=payload.platform,
        utm_source=payload.utm_source.strip() or payload.platform,
        utm_medium=payload.utm_medium.strip() or "cpc",
        utm_content=payload.utm_content.strip() if payload.utm_content else None,
        daily_ad_spend=payload.daily_ad_spend,
        recorded_date=rec_date,
    )

    return {
        "success": True,
        "message": f"মার্কেটিং ক্যাম্পেইন '{camp.utm_campaign}' সফলভাবে যোগ করা হয়েছে।",
        "data": {
            "id": str(camp.id),
            "utm_campaign": camp.utm_campaign,
        }
    }


@router.patch("/admin/marketing/campaigns/{campaign_id}", summary="Admin update marketing campaign")
def admin_update_marketing_campaign(request, campaign_id: str, payload: UpdateMarketingCampaignInput):
    check_admin_analytics_access(request)
    camp = MarketingCampaign.objects.filter(id=campaign_id).first()
    if not camp:
        raise NotFoundException(details={"message": "মার্কেটিং ক্যাম্পেইন পাওয়া যায়নি।"})

    if payload.utm_campaign is not None:
        camp.utm_campaign = payload.utm_campaign.strip()
    if payload.platform is not None:
        camp.platform = payload.platform
    if payload.utm_source is not None:
        camp.utm_source = payload.utm_source.strip()
    if payload.utm_medium is not None:
        camp.utm_medium = payload.utm_medium.strip()
    if payload.utm_content is not None:
        camp.utm_content = payload.utm_content.strip() or None
    if payload.daily_ad_spend is not None:
        camp.daily_ad_spend = payload.daily_ad_spend
    if payload.recorded_date is not None:
        try:
            camp.recorded_date = datetime.date.fromisoformat(payload.recorded_date.strip())
        except Exception:
            pass

    camp.save()
    return {
        "success": True,
        "message": f"ক্যাম্পেইন '{camp.utm_campaign}' সফলভাবে আপডেট করা হয়েছে।",
        "data": {"id": str(camp.id)},
    }


@router.delete("/admin/marketing/campaigns/{campaign_id}", summary="Admin delete marketing campaign")
def admin_delete_marketing_campaign(request, campaign_id: str):
    check_admin_analytics_access(request)
    camp = MarketingCampaign.objects.filter(id=campaign_id).first()
    if not camp:
        raise NotFoundException(details={"message": "মার্কেটিং ক্যাম্পেইন পাওয়া যায়নি।"})

    camp_name = camp.utm_campaign
    camp.delete()
    return {
        "success": True,
        "message": f"মার্কেটিং ক্যাম্পেইন '{camp_name}' সফলভাবে মুছে ফেলা হয়েছে।",
    }


# -----------------------------------------------------------------------------
# Client-Side Pixel Deduplication Endpoint
# -----------------------------------------------------------------------------

@router.post("/marketing/events/pixel-sync", summary="Client-Side Browser Pixel Deduplication Sync")
@router.post("/marketing/events", summary="Client browser marketing event ingest & deduplication sync")
def sync_browser_pixel_event(request, payload: PixelEventInput):
    """
    Receives client-side Meta Pixel event_id and links it with server-side CAPI event
    to guarantee zero event deduplication leakage.
    """
    viewer = get_optional_auth_user(request)
    order = None
    if payload.order_id:
        order_qs = Order.objects.filter(id=payload.order_id)
        if viewer and not (viewer.is_staff or viewer.is_superuser):
            order_qs = order_qs.filter(user=viewer)
        elif not viewer:
            order_qs = Order.objects.none()
        order = order_qs.first()

    evt = MarketingEvent.objects.select_related("order").filter(event_id=payload.event_id).first()
    linked = False
    if evt:
        owner_id = evt.user_id or (evt.order.user_id if evt.order else None)
        can_mutate = False
        if viewer and (viewer.is_staff or viewer.is_superuser or (owner_id and viewer.id == owner_id)):
            can_mutate = True
        elif owner_id is None and not (evt.event_data or {}).get("browser_pixel_synced"):
            can_mutate = True

        if can_mutate:
            data_dict = dict(evt.event_data or {})
            data_dict["browser_pixel_synced"] = True
            data_dict["browser_synced_at"] = timezone.now().isoformat()
            if payload.fbp:
                data_dict["fbp"] = payload.fbp
            if payload.fbc:
                data_dict["fbc"] = payload.fbc
            evt.event_data = data_dict
            evt.save(update_fields=["event_data"])
            linked = True

    return {
        "success": True,
        "message": "Pixel event registered for server deduplication.",
        "data": {
            "event_id": payload.event_id,
            "event_name": payload.event_name,
            "linked_server_event": linked,
            "order_matched": bool(order),
            "deduplication_ready": True,
        },
    }
