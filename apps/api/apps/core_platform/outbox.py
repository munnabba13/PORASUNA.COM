# -*- coding: utf-8 -*-
"""
apps/core_platform/outbox.py
Transactional Outbox Pattern Implementation for PORASUNA:
1. publish_outbox_event: Atomically writes event to DB within caller's active transaction.
2. process_single_outbox_event: Dispatches background notifications (SMS, Email, Analytics).
3. process_pending_outbox_events: Batch processor for ARQ worker or management command.
"""

import logging
from typing import Any, Dict, Optional, List
from django.db import transaction
from django.utils import timezone
from apps.core_platform.models import TransactionalOutboxEvent

logger = logging.getLogger(__name__)


def publish_outbox_event(event_type: str, payload: Dict[str, Any], using_db: str = "default") -> TransactionalOutboxEvent:
    """
    Writes an event to the outbox table within the caller's active database transaction.
    Guarantees at-least-once delivery semantics.
    """
    return TransactionalOutboxEvent.objects.using(using_db).create(
        event_type=event_type,
        payload=payload,
        status="PENDING"
    )


def process_single_outbox_event(event: TransactionalOutboxEvent) -> bool:
    """
    Dispatches a single outbox event based on event_type:
    - ORDER_PURCHASE_COMPLETED: Sends customer purchase SMS and email receipt.
    - ORDER_REFUND_COMPLETED: Sends refund confirmation alert.
    - USER_DEVICE_SWAPPED: Sends security alert about device slot replacement.
    """
    payload = event.payload or {}
    now = timezone.now()

    try:
        if event.event_type == "ORDER_PURCHASE_COMPLETED":
            from apps.core_platform.notifications import dispatch_push_and_record_notification

            order_id = payload.get("order_id", "")
            order_number = payload.get("order_number", "")
            user_id = payload.get("user_id")
            user_phone = payload.get("user_phone")
            payable_amount = payload.get("payable_amount", "0.00")
            books_unlocked = payload.get("books_unlocked", [])
            books_count = len(books_unlocked)

            # 1. Send SMS Notification if phone is registered
            if user_phone:
                try:
                    from apps.users_auth.sms import get_sms_provider
                    provider = get_sms_provider()
                    msg = (
                        f"পড়াশুনা (PORASUNA): আপনার অর্ডার {order_number} সফলভাবে পরিশোধিত হয়েছে (৳{payable_amount})। "
                        f"{books_count}টি ই-বুক আপনার লাইব্রেরিতে আনলক করা হয়েছে। এখনই পড়তে ভিজিট করুন: porasuna.com/library"
                    )
                    provider.send_sms(user_phone, msg)
                except Exception as sms_err:
                    logger.warning(f"Outbox SMS delivery failed for {order_number}: {sms_err}")

            # 2. Record UserNotification & dispatch FCM push (if configured)
            try:
                dispatch_push_and_record_notification(
                    user_id=user_id,
                    category="ORDER",
                    title=f"অর্ডার সম্পন্ন ({order_number})",
                    body=f"৳{payable_amount} পেমেন্ট সফল হয়েছে এবং {books_count}টি ই-বুক আপনার লাইব্রেরিতে আনলক হয়েছে।",
                    deep_link=f"/orders/{order_id}" if order_id else "/library",
                    outbox_event_id=event.id,
                    metadata={
                        "order_id": str(order_id),
                        "order_number": str(order_number),
                        "payable_amount": str(payable_amount),
                    },
                )
            except Exception as push_err:
                logger.warning(f"Outbox purchase notification failed for {order_number}: {push_err}")

        elif event.event_type == "ORDER_REFUND_COMPLETED":
            from apps.commerce.models import Order
            from apps.core_platform.notifications import dispatch_push_and_record_notification
            from apps.users_auth.email import send_refund_confirmation_email
            from apps.users_auth.sms import get_sms_provider

            order_id = payload.get("order_id", "")
            order_number = payload.get("order_number", "")
            user_id = payload.get("user_id")
            user_email = (payload.get("user_email") or "").strip()
            user_phone = (payload.get("user_phone") or "").strip()
            amount = str(payload.get("amount", "0.00"))
            reason = str(payload.get("reason", ""))
            gateway_refund_id = str(payload.get("gateway_refund_id", ""))
            is_partial = bool(payload.get("is_partial", False))

            if order_id and (not order_number or not user_id or (not user_email and not user_phone)):
                ord_obj = Order.objects.select_related("user").filter(id=order_id).first()
                if ord_obj:
                    order_number = order_number or ord_obj.order_number
                    if ord_obj.user:
                        user_id = user_id or str(ord_obj.user.id)
                        user_email = user_email or (ord_obj.user.email or "")
                        user_phone = user_phone or (ord_obj.user.phone or "")

            dispatched_channel = False
            channel_errors = []
            if user_email and "@" in user_email:
                email_res = send_refund_confirmation_email(
                    user_email,
                    order_number=order_number or order_id,
                    amount=amount,
                    reason=reason,
                    gateway_refund_id=gateway_refund_id,
                    is_partial=is_partial,
                )
                if email_res.get("success"):
                    dispatched_channel = True
                else:
                    channel_errors.append(email_res.get("error") or email_res.get("status") or "EMAIL_FAILED")
            if user_phone:
                try:
                    sms_provider = get_sms_provider()
                    sms_msg = (
                        f"Porasuna.com: Order {order_number or order_id} er BDT {amount} refund "
                        f"somponno hoyeche. Ref: {gateway_refund_id or 'N/A'}"
                    )
                    sms_provider.send_sms(user_phone, sms_msg)
                    dispatched_channel = True
                except Exception as sms_err:
                    channel_errors.append(str(sms_err))
            try:
                dispatch_push_and_record_notification(
                    user_id=user_id,
                    category="REFUND",
                    title=f"রিফান্ড সম্পন্ন ({order_number or order_id})",
                    body=f"অর্ডার {order_number or order_id}-এর ৳{amount} রিফান্ড প্রক্রিয়া সম্পন্ন হয়েছে।",
                    deep_link=f"/orders/{order_id}" if order_id else "/orders",
                    outbox_event_id=event.id,
                    metadata={"order_id": str(order_id), "amount": amount},
                )
            except Exception as push_err:
                logger.warning(f"Outbox refund notification failed: {push_err}")
            if not dispatched_channel and channel_errors:
                raise RuntimeError("; ".join(channel_errors))
            logger.info(f"[OUTBOX] Refund notification processed for order {order_number or order_id}: BDT {amount}")

        elif event.event_type == "ANALYTICS_PURCHASE_DISPATCH":
            from apps.commerce.models import Order
            from apps.marketing.services import dispatch_meta_capi_purchase, dispatch_ga4_purchase

            order_id = payload.get("order_id", "")
            ord_obj = Order.objects.select_related("user").filter(id=order_id).first()
            if ord_obj:
                dispatch_meta_capi_purchase(ord_obj)
                dispatch_ga4_purchase(ord_obj)

        elif event.event_type == "USER_DEVICE_SWAPPED":
            from apps.core_platform.notifications import dispatch_push_and_record_notification

            user_id = payload.get("user_id")
            user_phone = payload.get("user_phone")
            new_device = payload.get("new_device_name", "Unknown Device")
            if user_phone:
                try:
                    from apps.users_auth.sms import get_sms_provider
                    provider = get_sms_provider()
                    msg = f"পড়াশুনা নিরাপত্তা সতর্কতা: আপনার অ্যাকাউন্টে নতুন ডিভাইস ({new_device}) সংযুক্ত করা হয়েছে।"
                    provider.send_sms(user_phone, msg)
                except Exception as sms_err:
                    logger.warning(f"Outbox device-swap SMS failed: {sms_err}")
            try:
                dispatch_push_and_record_notification(
                    user_id=user_id,
                    category="SECURITY",
                    title="নতুন ডিভাইস সংযুক্ত হয়েছে",
                    body=f"আপনার অ্যাকাউন্টে নতুন ডিভাইস ({new_device}) সক্রিয় করা হয়েছে। আপনি না হলে ডিভাইসটি রিমুভ করুন।",
                    deep_link="/devices",
                    outbox_event_id=event.id,
                    metadata={"new_device_name": str(new_device)},
                )
            except Exception as push_err:
                logger.warning(f"Outbox device-swap notification failed: {push_err}")

        elif event.event_type == "SMS_OTP_REQUESTED":
            user_phone = payload.get("user_phone")
            otp_code = payload.get("otp_code", "")
            if user_phone and otp_code:
                from apps.users_auth.sms import get_sms_provider
                provider = get_sms_provider()
                provider.send_sms(user_phone, f"পড়াশুনা (PORASUNA) OTP কোড: {otp_code}")
            if "otp_code" in payload:
                payload = {**payload, "otp_code": "[REDACTED]"}
                event.payload = payload

        elif event.event_type == "CAPI_PURCHASE_DISPATCH":
            order_number = payload.get("order_number", "")
            logger.info(f"[OUTBOX] CAPI purchase event dispatched for {order_number}")

        # Mark event as DISPATCHED
        event.status = "DISPATCHED"
        event.dispatched_at = now
        event.next_retry_at = None
        event.error_log = ""
        event.save(update_fields=["status", "payload", "dispatched_at", "next_retry_at", "error_log"])
        return True

    except Exception as err:
        from datetime import timedelta

        logger.error(f"Failed to process outbox event {event.id} ({event.event_type}): {err}")
        now = timezone.now()
        event.retry_count += 1
        event.error_log = str(err)
        if event.retry_count >= 5:
            event.status = "FAILED"
            event.next_retry_at = None
            event.save(update_fields=["status", "retry_count", "next_retry_at", "error_log"])
        else:
            backoff_seconds = min(3600, 60 * (2 ** max(0, event.retry_count - 1)))
            event.status = "PENDING"
            event.next_retry_at = now + timedelta(seconds=backoff_seconds)
            event.save(update_fields=["status", "retry_count", "next_retry_at", "error_log"])
        return False


def recover_stale_processing_outbox_events(stale_minutes: int = 5) -> int:
    """
    Reclaims events orphaned in PROCESSING status beyond stale_minutes back to PENDING
    (or FAILED once retry_count >= 5) so worker crashes never wedge notifications permanently.
    """
    from datetime import timedelta

    now = timezone.now()
    cutoff = now - timedelta(minutes=max(1, int(stale_minutes)))
    reclaimed = 0
    with transaction.atomic():
        stale_qs = TransactionalOutboxEvent.objects.filter(
            status="PROCESSING",
            updated_at__lte=cutoff,
        ).order_by("created_at")
        try:
            stale_events = list(stale_qs.select_for_update(skip_locked=True))
        except Exception:
            stale_events = list(stale_qs)

        for ev in stale_events:
            ev.retry_count += 1
            ev.error_log = "Recovered from stale PROCESSING lock timeout"
            if ev.retry_count >= 5:
                ev.status = "FAILED"
                ev.next_retry_at = None
            else:
                ev.status = "PENDING"
                ev.next_retry_at = now
            ev.save(update_fields=["status", "retry_count", "next_retry_at", "error_log", "updated_at"])
            reclaimed += 1
    return reclaimed


def process_pending_outbox_events(batch_size: int = 50) -> Dict[str, int]:
    """
    Polls and processes pending transactional outbox events in chronological order.
    Recovers stale PROCESSING locks, respects next_retry_at exponential backoff,
    and uses select_for_update(skip_locked=True) to prevent duplicate delivery.
    """
    from django.db.models import Q

    reclaimed_count = recover_stale_processing_outbox_events()
    now = timezone.now()

    with transaction.atomic():
        qs = (
            TransactionalOutboxEvent.objects.filter(status="PENDING")
            .filter(Q(next_retry_at__isnull=True) | Q(next_retry_at__lte=now))
            .order_by("created_at")[:batch_size]
        )
        try:
            events = list(qs.select_for_update(skip_locked=True))
        except Exception:
            events = list(qs)

        event_ids = [e.id for e in events]
        if event_ids:
            TransactionalOutboxEvent.objects.filter(id__in=event_ids).update(
                status="PROCESSING",
                updated_at=now,
            )

    dispatched_count = 0
    failed_count = 0

    for event in events:
        success = process_single_outbox_event(event)
        if success:
            dispatched_count += 1
        else:
            failed_count += 1

    return {
        "total_picked": len(events),
        "dispatched": dispatched_count,
        "failed": failed_count,
        "reclaimed": reclaimed_count,
        "remaining_pending": TransactionalOutboxEvent.objects.filter(status="PENDING").count(),
    }
