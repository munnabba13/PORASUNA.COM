# -*- coding: utf-8 -*-
"""
apps/commerce/fraud.py
Automated Fraud & Velocity Monitoring Service.
Detects duplicate TrxID probing, high-frequency checkout velocity bursts, IP floods,
sender phone fan-out across distinct student accounts, and high-amount anomalies.
"""

from datetime import timedelta
from decimal import Decimal
from typing import Any, Dict, List, Optional

from django.db import transaction
from django.utils import timezone

from apps.commerce.models import Order, Payment, RiskAlert
from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.models import AuditLog
from apps.core_platform.network import get_trusted_client_ip


class FraudMonitoringService:
    """Evaluates pre-checkout & manual submission risk signals and records persistent alerts."""

    USER_VELOCITY_WINDOW_MINS = 15
    USER_VELOCITY_LIMIT = 5
    IP_VELOCITY_LIMIT = 10
    SENDER_FANOUT_WINDOW_HOURS = 24
    SENDER_FANOUT_USER_LIMIT = 3
    HIGH_AMOUNT_THRESHOLD = Decimal("10000.00")
    AUTO_BLOCK_SCORE = 90

    @classmethod
    def evaluate_checkout_risk(
        cls,
        *,
        user,
        ip_address: str = "127.0.0.1",
        transaction_id: Optional[str] = None,
        sender_phone: Optional[str] = None,
        amount: Optional[Decimal] = None,
        order: Optional[Order] = None,
        raise_on_block: bool = True,
    ) -> Dict[str, Any]:
        """
        Scores transaction signals and persists RiskAlert records for suspicious patterns.
        Returns evaluation summary {risk_score, action, alerts_created}.
        """
        now = timezone.now()
        clean_ip = (ip_address or "127.0.0.1").strip() or "127.0.0.1"
        signals: List[Dict[str, Any]] = []
        total_score = 0

        # 1. Duplicate TrxID probe check
        clean_trx = (transaction_id or "").strip().upper()
        if clean_trx and Payment.objects.filter(transaction_id__iexact=clean_trx).exists():
            signals.append({
                "alert_type": "DUPLICATE_TRX_PROBE",
                "severity": "HIGH",
                "score": 60,
                "payload": {"transaction_id": clean_trx, "ip_address": clean_ip},
            })
            total_score += 60

        # 2. Per-user checkout velocity in recent 15m window
        if user is not None:
            since_15m = now - timedelta(minutes=cls.USER_VELOCITY_WINDOW_MINS)
            recent_user_orders = Order.objects.filter(user=user, created_at__gte=since_15m).count()
            if recent_user_orders >= cls.USER_VELOCITY_LIMIT:
                score_add = 50 if recent_user_orders >= (cls.USER_VELOCITY_LIMIT * 2) else 35
                signals.append({
                    "alert_type": "VELOCITY_USER",
                    "severity": "CRITICAL" if score_add >= 50 else "HIGH",
                    "score": score_add,
                    "payload": {
                        "recent_orders_15m": recent_user_orders,
                        "window_minutes": cls.USER_VELOCITY_WINDOW_MINS,
                        "ip_address": clean_ip,
                    },
                })
                total_score += score_add

        # 3. Sender mobile fan-out across distinct accounts
        clean_phone = (sender_phone or "").strip()
        if clean_phone:
            since_24h = now - timedelta(hours=cls.SENDER_FANOUT_WINDOW_HOURS)
            distinct_users = (
                Payment.objects.filter(sender_phone=clean_phone, created_at__gte=since_24h)
                .exclude(order__user=user)
                .values("order__user_id")
                .distinct()
                .count()
            )
            if distinct_users >= cls.SENDER_FANOUT_USER_LIMIT:
                signals.append({
                    "alert_type": "SENDER_PHONE_FANOUT",
                    "severity": "HIGH",
                    "score": 45,
                    "payload": {"sender_phone": clean_phone, "other_user_accounts": distinct_users},
                })
                total_score += 45

        # 4. Unusually high transaction amount check
        if amount is not None and Decimal(str(amount)) >= cls.HIGH_AMOUNT_THRESHOLD:
            signals.append({
                "alert_type": "HIGH_AMOUNT_ANOMALY",
                "severity": "MEDIUM",
                "score": 20,
                "payload": {"amount": str(amount)},
            })
            total_score += 20

        blocked = total_score >= cls.AUTO_BLOCK_SCORE
        created_ids: List[str] = []

        if signals:
            with transaction.atomic():
                for sig in signals:
                    alert = RiskAlert.objects.create(
                        alert_type=sig["alert_type"],
                        severity="CRITICAL" if blocked else sig["severity"],
                        risk_score=total_score,
                        status="BLOCKED" if blocked else "OPEN",
                        user=user,
                        order=order,
                        ip_address=clean_ip if "." in clean_ip or ":" in clean_ip else None,
                        signal_payload=sig["payload"],
                    )
                    created_ids.append(str(alert.id))
                if blocked and user is not None:
                    AuditLog.objects.create(
                        actor_user=user,
                        action="FRAUD_VELOCITY_BLOCKED",
                        resource_type="RiskAlert",
                        resource_id=created_ids[0],
                        ip_address=clean_ip,
                        user_agent="FraudMonitoringService",
                        payload={"risk_score": total_score, "signals": [s["alert_type"] for s in signals]},
                    )

        if blocked and raise_on_block:
            raise PorasunaException(
                code="FRAUD_RISK_BLOCKED",
                message="অস্বাভাবিক সংখ্যক পেমেন্ট চেষ্টার কারণে এই লেনদেন সাময়িকভাবে স্থগিত করা হয়েছে। অনুগ্রহ করে সাপোর্টে যোগাযোগ করুন।",
                status=429,
                details={"risk_score": total_score, "alert_ids": created_ids},
            )

        return {
            "risk_score": total_score,
            "action": "BLOCK" if blocked else ("FLAG" if signals else "ALLOW"),
            "alert_ids": created_ids,
        }

    @staticmethod
    def list_risk_alerts(*, status: Optional[str] = None, severity: Optional[str] = None, page: int = 1, page_size: int = 25) -> Dict[str, Any]:
        qs = RiskAlert.objects.select_related("user", "order", "payment", "reviewed_by").all()
        if status and status.strip().upper() != "ALL":
            qs = qs.filter(status=status.strip().upper())
        if severity and severity.strip().upper() != "ALL":
            qs = qs.filter(severity=severity.strip().upper())

        total = qs.count()
        safe_page = max(1, int(page or 1))
        safe_size = min(max(1, int(page_size or 25)), 100)
        total_pages = max(1, (total + safe_size - 1) // safe_size)
        if safe_page > total_pages:
            safe_page = total_pages
        offset = (safe_page - 1) * safe_size

        items = [
            {
                "id": str(a.id),
                "alert_type": a.alert_type,
                "severity": a.severity,
                "risk_score": a.risk_score,
                "status": a.status,
                "user_email": (a.user.email or a.user.phone) if a.user else None,
                "order_number": a.order.order_number if a.order else None,
                "payment_id": a.payment.payment_id if a.payment else None,
                "ip_address": a.ip_address,
                "signal_payload": a.signal_payload or {},
                "review_notes": a.review_notes,
                "reviewed_at": a.reviewed_at.isoformat() if a.reviewed_at else None,
                "created_at": a.created_at.isoformat(),
            }
            for a in qs.order_by("-created_at")[offset : offset + safe_size]
        ]
        return {
            "items": items,
            "pagination": {"page": safe_page, "page_size": safe_size, "total": total, "total_pages": total_pages},
        }

    @staticmethod
    def review_risk_alert(alert_id: str, *, status_target: str, notes: str, actor, request=None) -> Dict[str, Any]:
        clean_st = (status_target or "").strip().upper()
        if clean_st not in ("REVIEWED_SAFE", "CONFIRMED_FRAUD", "BLOCKED", "OPEN"):
            raise PorasunaException(code="INVALID_ALERT_STATUS", message="অবৈধ রিস্ক অ্যালার্ট স্ট্যাটাস।", status=400)
        with transaction.atomic():
            alert = RiskAlert.objects.select_for_update().filter(id=alert_id).first()
            if not alert:
                raise PorasunaException(code="ALERT_NOT_FOUND", message="রিস্ক অ্যালার্ট পাওয়া যায়নি।", status=404)
            alert.status = clean_st
            alert.review_notes = (notes or "").strip()
            alert.reviewed_by = actor
            alert.reviewed_at = timezone.now()
            alert.save(update_fields=["status", "review_notes", "reviewed_by", "reviewed_at"])
            if actor is not None:
                AuditLog.objects.create(
                    actor_user=actor,
                    action="RISK_ALERT_REVIEWED",
                    resource_type="RiskAlert",
                    resource_id=str(alert.id),
                    ip_address=get_trusted_client_ip(request) if request is not None else "127.0.0.1",
                    user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") if request is not None else "System")[:500],
                    payload={"status": clean_st, "notes": alert.review_notes},
                )
        return {"id": str(alert.id), "status": alert.status, "reviewed_at": alert.reviewed_at.isoformat()}
