# -*- coding: utf-8 -*-
"""
apps/commerce/services.py
PORASUNA E-Commerce, Coupon Reservation Engine, bKash Gateway & Order Fulfillment.
Reconciled with PRD §5.4, Architecture §4.1, Database Domain 3, and API Specification Domain 3.
"""

import os
import uuid
import time
import json
import urllib.request
import urllib.error
import urllib.parse
from decimal import Decimal
from datetime import timedelta
from typing import Dict, Any, List, Optional, Tuple
from contextlib import contextmanager

from django.db import models, transaction
from django.utils import timezone
from django.core.cache import cache
from django.conf import settings

from apps.core_platform.exceptions import (
    PorasunaException,
    NotFoundException,
    ValidationException,
    UnauthorizedException
)
from apps.core_platform.media import resolve_media_url
from apps.core_platform.outbox import publish_outbox_event
from apps.commerce.models import (
    Order,
    OrderItem,
    Payment,
    Invoice,
    Refund,
    Coupon,
    CouponReservation,
    CouponUsage
)
from apps.ebooks.models import EBook, BookEntitlement, ReadingProgress


def _bkash_http_post(url: str, body: dict, headers: dict, timeout: int = 10) -> dict:
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode('utf-8'),
        headers=headers,
        method='POST'
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode('utf-8'))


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

    # Atomic add fallback
    acquired = False
    start_time = time.time()
    try:
        while time.time() - start_time < timeout:
            if cache.add(lock_key, "locked", timeout=timeout):
                acquired = True
                break
            time.sleep(0.05)
        if not acquired:
            raise PorasunaException(
                code="LOCK_TIMEOUT",
                message="সিস্টেম ব্যস্ত রয়েছে। অনুগ্রহ করে কয়েক সেকেন্ড পর পুনরায় চেষ্টা করুন।",
                status=503,
            )
        yield
    finally:
        if acquired:
            cache.delete(lock_key)


# =============================================================================
# 1. Cart Service (Persistent Cache per User)
# =============================================================================

class CartService:
    @staticmethod
    def _cart_key(user_id: str) -> str:
        return f"cart:{user_id}"

    @classmethod
    def get_cart(cls, user) -> Dict[str, Any]:
        """
        Retrieves active customer cart from cache.
        """
        ebook_ids = cache.get(cls._cart_key(user.id), [])
        if not ebook_ids:
            return {
                "items": [],
                "total_items": 0,
                "subtotal": "0.00",
                "currency": "BDT"
            }

        ebooks = list(
            EBook.objects.filter(id__in=ebook_ids, status='PUBLISHED')
            .select_related('author', 'category')
        )

        subtotal = sum((e.price for e in ebooks), Decimal("0.00"))

        items = [
            {
                "id": str(e.id),
                "ebook_id": str(e.id),
                "title": e.title,
                "slug": e.slug,
                "cover_image_url": resolve_media_url(e.cover_image_url),
                "author_name": e.author.name if e.author else "",
                "category_name": e.category.name if e.category else "",
                "price": str(e.price),
                "regular_price": str(e.regular_price),
                "original_price": str(e.regular_price),
                "is_downloadable": e.is_downloadable,
            }
            for e in ebooks
        ]

        return {
            "items": items,
            "total_items": len(items),
            "subtotal": str(subtotal.quantize(Decimal("0.01"))),
            "currency": "BDT"
        }

    @classmethod
    def add_item(cls, user, ebook_id: str) -> Dict[str, Any]:
        """
        Adds ebook to cart:
        - Prevents duplicate cart additions.
        - Prevents adding already purchased books.
        """
        ebook = EBook.objects.filter(id=ebook_id, status='PUBLISHED').first()
        if not ebook:
            raise PorasunaException(
                code="EBOOK_NOT_FOUND",
                message="ই-বুকটি পাওয়া যায়নি বা বর্তমানে বিক্রয়ের জন্য সক্রিয় নেই।",
                status=404
            )

        # Check if user already owns this ebook
        if BookEntitlement.objects.filter(user=user, ebook=ebook, status='ACTIVE').exists():
            raise PorasunaException(
                code="ALREADY_ENTITLED",
                message="আপনি ইতোমধ্যে এই ই-বুকটির মালিক। পুনরায় ক্রয়ের প্রয়োজন নেই।",
                status=400
            )

        key = cls._cart_key(user.id)
        current_ids = cache.get(key, [])
        ebook_id_str = str(ebook.id)

        if ebook_id_str in current_ids:
            raise PorasunaException(
                code="ITEM_ALREADY_IN_CART",
                message="বইটি ইতোমধ্যে আপনার কার্টে যুক্ত রয়েছে।",
                status=400
            )

        current_ids.append(ebook_id_str)
        cache.set(key, current_ids, timeout=86400 * 30)

        return cls.get_cart(user)

    @classmethod
    def remove_item(cls, user, ebook_id: str) -> Dict[str, Any]:
        """
        Removes ebook from customer cart.
        """
        key = cls._cart_key(user.id)
        current_ids = cache.get(key, [])
        ebook_id_str = str(ebook_id)

        if ebook_id_str in current_ids:
            current_ids.remove(ebook_id_str)
            cache.set(key, current_ids, timeout=86400 * 30)

        return cls.get_cart(user)

    @classmethod
    def clear_cart(cls, user) -> None:
        """
        Empties customer cart upon successful checkout.
        """
        cache.delete(cls._cart_key(user.id))


# =============================================================================
# 2. Coupon Reservation Engine
# =============================================================================

class CouponService:
    @staticmethod
    def validate_and_reserve_coupon(
        code: str,
        user,
        order_amount: Decimal,
        ebook_ids: Optional[List[str]] = None,
        combo_id: Optional[str] = None,
    ) -> Tuple[Coupon, Decimal, CouponReservation]:
        """
        Validates coupon dates, product/category/combo scope, total limits, per-user limits,
        and min order amount. Creates a 15-minute temporary reservation in DB & Redis.
        Calculates discount capped at max_discount_cap.
        """
        clean_code = str(code or "").strip()
        coupon = Coupon.objects.filter(code__iexact=clean_code, is_active=True).first()
        if not coupon:
            raise PorasunaException(
                code="COUPON_NOT_FOUND",
                message="কুপন কোডটি সঠিক নয় বা সক্রিয় নেই।",
                status=400
            )

        now = timezone.now()

        # 0. Check product / combo / category applicability if scoped
        has_ebook_scope = coupon.applicable_ebooks.exists()
        has_combo_scope = coupon.applicable_combos.exists()
        has_cat_scope = coupon.applicable_categories.exists()
        if has_ebook_scope or has_combo_scope or has_cat_scope:
            scope_matched = False
            if combo_id and has_combo_scope:
                if coupon.applicable_combos.filter(id=combo_id).exists():
                    scope_matched = True
            target_ebook_ids = list(ebook_ids or [])
            if not target_ebook_ids and combo_id:
                from apps.ebooks.models import EBookCombo
                c_obj = EBookCombo.objects.filter(id=combo_id).first()
                if c_obj:
                    target_ebook_ids = [str(eid) for eid in c_obj.ebooks.values_list('id', flat=True)]
            if target_ebook_ids:
                if has_ebook_scope and coupon.applicable_ebooks.filter(id__in=target_ebook_ids).exists():
                    scope_matched = True
                if not scope_matched and has_cat_scope:
                    target_cats = EBook.objects.filter(id__in=target_ebook_ids).values_list('category_id', flat=True)
                    if coupon.applicable_categories.filter(id__in=target_cats).exists():
                        scope_matched = True
            elif not combo_id and user:
                # Try active cart items if caller did not pass explicit ebook_ids
                cart_ids = cache.get(CartService._cart_key(user.id), [])
                if cart_ids:
                    if has_ebook_scope and coupon.applicable_ebooks.filter(id__in=cart_ids).exists():
                        scope_matched = True
                    if not scope_matched and has_cat_scope:
                        cart_cats = EBook.objects.filter(id__in=cart_ids).values_list('category_id', flat=True)
                        if coupon.applicable_categories.filter(id__in=cart_cats).exists():
                            scope_matched = True
            if not scope_matched:
                raise PorasunaException(
                    code="COUPON_SCOPE_MISMATCH",
                    message="এই কুপন কোডটি নির্বাচিত বই, কম্বো বা ক্যাটাগরির জন্য প্রযোজ্য নয়।",
                    status=400
                )

        # 1. Check validity window
        if now < coupon.valid_from or now > coupon.valid_until:
            raise PorasunaException(
                code="COUPON_EXPIRED",
                message="কুপনের মেয়াদ শেষ হয়ে গেছে বা এখনও শুরু হয়নি।",
                status=400
            )

        # 2. Check min order amount
        if order_amount < coupon.min_order_amount:
            raise PorasunaException(
                code="COUPON_MIN_ORDER_NOT_MET",
                message=f"এই কুপন ব্যবহারের জন্য সর্বনিম্ন ৳{coupon.min_order_amount} টাকার অর্ডার আবশ্যক।",
                status=400
            )

        # Clean expired reservations
        CouponReservation.objects.filter(coupon=coupon, reserved_until__lte=now).delete()

        # 3. Check total usage limit (committed usages + active pending orders + unexpired other-user reservations)
        total_committed = CouponUsage.objects.filter(coupon=coupon).count()
        pending_coupon_orders = Order.objects.filter(
            coupon=coupon,
            order_status__in=('PENDING', 'PROCESSING'),
        ).count()
        active_reservations = CouponReservation.objects.filter(
            coupon=coupon,
            reserved_until__gt=now
        ).exclude(user=user).count()

        if coupon.usage_limit_total and (total_committed + pending_coupon_orders + active_reservations) >= coupon.usage_limit_total:
            raise PorasunaException(
                code="COUPON_USAGE_LIMIT_EXCEEDED",
                message="কুপনের সার্বিক ব্যবহারের সীমা পূর্ণ হয়ে গেছে।",
                status=400
            )

        # 4. Check per-user limit (including pending orders already using this coupon)
        user_committed = CouponUsage.objects.filter(coupon=coupon, user=user).count()
        user_pending_orders = Order.objects.filter(
            coupon=coupon,
            user=user,
            order_status__in=('PENDING', 'PROCESSING'),
        ).count()
        if (user_committed + user_pending_orders) >= coupon.usage_limit_per_user:
            raise PorasunaException(
                code="COUPON_USER_LIMIT_EXCEEDED",
                message="আপনি ইতোমধ্যে এই কুপন ব্যবহারের সর্বোচ্চ সীমা অতিক্রম করেছেন।",
                status=400
            )

        # 5. Calculate discount amount
        if coupon.discount_type == 'PERCENTAGE':
            raw_discount = (order_amount * coupon.discount_value) / Decimal("100.00")
            if coupon.max_discount_cap and raw_discount > coupon.max_discount_cap:
                raw_discount = coupon.max_discount_cap
        else:
            raw_discount = coupon.discount_value

        discount = min(raw_discount, order_amount).quantize(Decimal("0.01"))

        # 6. Reserve coupon for 15 minutes with distributed lock to prevent overselling
        reserved_until = now + timedelta(minutes=15)
        with acquire_redis_lock(f"lock:coupon:{coupon.id}", timeout=5):
            with transaction.atomic():
                # Re-check total & per-user limit inside lock to prevent race condition
                total_committed = CouponUsage.objects.filter(coupon=coupon).count()
                pending_coupon_orders = Order.objects.filter(
                    coupon=coupon,
                    order_status__in=('PENDING', 'PROCESSING'),
                ).count()
                active_reservations = CouponReservation.objects.filter(
                    coupon=coupon,
                    reserved_until__gt=now
                ).exclude(user=user).count()

                if coupon.usage_limit_total and (total_committed + pending_coupon_orders + active_reservations) >= coupon.usage_limit_total:
                    raise PorasunaException(
                        code="COUPON_USAGE_LIMIT_EXCEEDED",
                        message="কুপনের সার্বিক ব্যবহারের সীমা পূর্ণ হয়ে গেছে।",
                        status=400
                    )

                user_committed = CouponUsage.objects.filter(coupon=coupon, user=user).count()
                user_pending_orders = Order.objects.filter(
                    coupon=coupon,
                    user=user,
                    order_status__in=('PENDING', 'PROCESSING'),
                ).count()
                if (user_committed + user_pending_orders) >= coupon.usage_limit_per_user:
                    raise PorasunaException(
                        code="COUPON_USER_LIMIT_EXCEEDED",
                        message="আপনি ইতোমধ্যে এই কুপন ব্যবহারের সর্বোচ্চ সীমা অতিক্রম করেছেন।",
                        status=400
                    )

                # Delete any existing reservation by this user for clean refresh
                CouponReservation.objects.filter(user=user, coupon=coupon).delete()

                reservation = CouponReservation.objects.create(
                    coupon=coupon,
                    user=user,
                    reserved_until=reserved_until
                )

        # Cache reservation in Redis for sub-millisecond lookup
        cache.set(
            f"coupon_res:{reservation.id}",
            {
                "id": str(reservation.id),
                "coupon_code": coupon.code,
                "user_id": str(user.id),
                "discount": str(discount),
                "reserved_until": reserved_until.isoformat()
            },
            timeout=900
        )

        return coupon, discount, reservation

    @staticmethod
    def release_order_reservation(order: Order) -> None:
        """Releases any CouponReservation linked to an order upon rejection/cancellation/failure."""
        if not order:
            return
        if order.coupon_reservation_id:
            CouponReservation.objects.filter(id=order.coupon_reservation_id).delete()
            cache.delete(f"coupon_res:{order.coupon_reservation_id}")
        elif order.coupon_id:
            CouponReservation.objects.filter(user=order.user, coupon_id=order.coupon_id).delete()

    @staticmethod
    def commit_coupon_usage(reservation_id: str, order: Order) -> Optional[CouponUsage]:
        """
        Permanently converts order's bound coupon or reservation into a single CouponUsage
        upon payment completion, preventing expired-manual-approval bypass and cross-coupon swaps.
        """
        target_res_id = reservation_id or (str(order.coupon_reservation_id) if order.coupon_reservation_id else None)
        reservation = None
        if target_res_id:
            try:
                reservation = CouponReservation.objects.filter(id=target_res_id).select_related('coupon').first()
            except Exception:
                reservation = None

        target_coupon = order.coupon or (reservation.coupon if reservation else None)
        if not target_coupon:
            # Never hijack an unrelated active coupon reservation when the order did not apply a coupon
            return None

        if not reservation:
            reservation = CouponReservation.objects.filter(
                user=order.user,
                coupon=target_coupon,
            ).first()

        with transaction.atomic():
            usage, _created = CouponUsage.objects.get_or_create(
                order=order,
                defaults={
                    "coupon": target_coupon,
                    "user": order.user,
                    "discount_applied_amount": order.discount_amount,
                },
            )
            if reservation:
                res_pk = reservation.id
                reservation.delete()
                cache.delete(f"coupon_res:{res_pk}")

        return usage


# =============================================================================
# 3. bKash Tokenized API v1.2.0 Gateway
# =============================================================================

class BKashPaymentGateway:
    """
    Implements bKash Tokenized Checkout v1.2.0:
    - Grant Token with 50-min Redis caching
    - Create Payment URL
    - Execute Payment (with server-to-server re-query & idempotency guard)
    - Query Payment Status
    - Refund Payment with entitlement revocation
    """

    @staticmethod
    def is_simulated_mode() -> bool:
        """
        Determines whether bKash operates in sandbox simulation mode.
        Hard-blocked in production (DJANGO_ENV/ENVIRONMENT=production & DEBUG=False & not TESTING).
        """
        env_name = (os.getenv("DJANGO_ENV") or os.getenv("ENVIRONMENT") or "").strip().lower()
        if (
            env_name == "production"
            and not os.getenv("TESTING")
            and not getattr(settings, "DEBUG", False)
        ):
            return False
        try:
            from apps.core_platform.models import PlatformSetting
            setting = PlatformSetting.objects.filter(id="bkash_live_enabled").first()
            if setting and isinstance(setting.value, dict) and "enabled" in setting.value:
                return not bool(setting.value.get("enabled"))
        except Exception:
            pass
        return bool(getattr(settings, 'BKASH_SIMULATED', True))

    @classmethod
    def grant_token(cls) -> str:
        cache_key = "bkash_tokenized_id_token"
        cached_token = cache.get(cache_key)
        if cached_token:
            return cached_token

        # Double-checked locking to prevent thundering herd under concurrent checkouts
        with acquire_redis_lock("lock:bkash_grant_token", timeout=10):
            cached_token = cache.get(cache_key)
            if cached_token:
                return cached_token

            is_simulated = cls.is_simulated_mode()
            if is_simulated:
                mock_token = f"simulated_token_{uuid.uuid4().hex}"
                cache.set(cache_key, mock_token, timeout=3000)
                return mock_token

            # Live bKash HTTP call
            app_key = getattr(settings, 'BKASH_APP_KEY', '')
            app_secret = getattr(settings, 'BKASH_APP_SECRET', '')
            username = getattr(settings, 'BKASH_USERNAME', '')
            password = getattr(settings, 'BKASH_PASSWORD', '')
            base_url = getattr(settings, 'BKASH_BASE_URL', '').rstrip('/')

            url = f"{base_url}/token/grant"
            headers = {
                "Content-Type": "application/json",
                "username": username,
                "password": password
            }
            body = {"app_key": app_key, "app_secret": app_secret}

            try:
                data = _bkash_http_post(url, body, headers, timeout=10)
                id_token = data.get("id_token")
                if not id_token:
                    raise PorasunaException(code="BKASH_AUTH_FAILED", message="bKash অথেনটিকেশন টোকেন পেতে ব্যর্থ হয়েছে।", status=502)
                cache.set(cache_key, id_token, timeout=3000)
                return id_token
            except Exception as e:
                if isinstance(e, PorasunaException):
                    raise
                raise PorasunaException(code="BKASH_GATEWAY_ERROR", message=f"bKash গেটওয়ে সংযোগে ত্রুটি: {str(e)}", status=502)

    @staticmethod
    def _validate_callback_url(callback_url: Optional[str]) -> str:
        default_cb = getattr(settings, 'BKASH_CALLBACK_URL', 'http://localhost:3000/pay/callback')
        raw = (callback_url or "").strip()
        if not raw:
            return default_cb
        if raw.startswith("/") and not raw.startswith("//"):
            return raw
        parsed = urllib.parse.urlparse(raw)
        default_parsed = urllib.parse.urlparse(default_cb)
        allowed_hosts = {default_parsed.netloc.lower()} if default_parsed.netloc else set()
        for origin in getattr(settings, "CSRF_TRUSTED_ORIGINS", []):
            o_parsed = urllib.parse.urlparse(origin)
            if o_parsed.netloc:
                allowed_hosts.add(o_parsed.netloc.lower())
        for h in getattr(settings, "ALLOWED_HOSTS", []):
            if h and h != "*":
                allowed_hosts.add(h.lower())
        if parsed.scheme not in ("http", "https") or parsed.netloc.lower() not in allowed_hosts:
            raise PorasunaException(
                code="INVALID_CALLBACK_URL",
                message="অবৈধ পেমেন্ট কলব্যাক URL অনুমোদিত নয়।",
                status=400,
            )
        return raw

    @classmethod
    def create_payment(cls, order: Order, callback_url: Optional[str] = None) -> Dict[str, Any]:
        """
        Initiates bKash payment and returns redirection URL.
        """
        token = cls.grant_token()
        cb_url = cls._validate_callback_url(callback_url)
        is_simulated = cls.is_simulated_mode()

        if is_simulated:
            payment_id = f"BK_{uuid.uuid4().hex[:12].upper()}"
            bkash_url = f"https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout/create?paymentID={payment_id}&callbackURL={cb_url}"
            res_data = {
                "paymentID": payment_id,
                "bkashURL": bkash_url,
                "statusCode": "0000",
                "statusMessage": "Successful",
                "amount": str(order.payable_amount),
                "currency": order.currency,
                "merchantInvoiceNumber": order.order_number
            }
        else:
            base_url = getattr(settings, 'BKASH_BASE_URL', '').rstrip('/')
            url = f"{base_url}/create"
            headers = {
                "Content-Type": "application/json",
                "Authorization": token,
                "X-APP-Key": getattr(settings, 'BKASH_APP_KEY', '')
            }
            body = {
                "mode": "0011",
                "payerReference": order.user.phone or str(order.user.id),
                "callbackURL": cb_url,
                "amount": str(order.payable_amount),
                "currency": order.currency,
                "intent": "sale",
                "merchantInvoiceNumber": order.order_number
            }
            try:
                res_data = _bkash_http_post(url, body, headers, timeout=10)
                if res_data.get("statusCode") != "0000":
                    raise PorasunaException(
                        code="BKASH_CREATE_FAILED",
                        message=res_data.get("statusMessage", "bKash পেমেন্ট তৈরি ব্যর্থ হয়েছে।"),
                        status=400,
                        details=res_data
                    )
            except Exception as e:
                if isinstance(e, PorasunaException):
                    raise
                raise PorasunaException(code="BKASH_GATEWAY_ERROR", message=f"bKash গেটওয়ে কল ব্যর্থ: {str(e)}", status=502)

        # Record Payment model in DB
        payment_id = res_data["paymentID"]
        with transaction.atomic():
            payment = Payment.objects.create(
                order=order,
                gateway='bkash',
                payment_id=payment_id,
                amount=order.payable_amount,
                currency=order.currency,
                status='PENDING',
                raw_gateway_response=res_data
            )

        return {
            "payment": payment,
            "payment_id": payment_id,
            "bkash_redirect_url": res_data.get("bkashURL"),
            "order_number": order.order_number,
            "payable_amount": str(order.payable_amount)
        }

    @classmethod
    def execute_payment(cls, payment_id: str) -> Dict[str, Any]:
        """
        Executes bKash payment with server-to-server re-query, idempotent lock,
        and triggers complete order fulfillment.
        """
        lock_key = f"lock:bkash_exec:{payment_id}"
        with acquire_redis_lock(lock_key, timeout=10):
            payment = Payment.objects.filter(payment_id=payment_id).select_related('order', 'order__user').first()
            if not payment:
                raise PorasunaException(code="PAYMENT_NOT_FOUND", message="পেমেন্ট রেকর্ড পাওয়া যায়নি।", status=404)

            if payment.gateway != 'bkash':
                raise PorasunaException(
                    code="INVALID_PAYMENT_GATEWAY",
                    message="এই পেমেন্টটি bKash অনলাইন গেটওয়ের মাধ্যমে তৈরি করা হয়নি।",
                    status=400,
                )

            if payment.status in ('FAILED', 'CANCELLED', 'REJECTED', 'REFUNDED') or payment.order.order_status in ('FAILED', 'CANCELLED', 'REFUNDED'):
                raise PorasunaException(
                    code="INVALID_PAYMENT_TRANSITION",
                    message="বাতিল, ব্যর্থ বা রিফান্ডকৃত পেমেন্ট পুনরায় সম্পন্ন করা যাবে না।",
                    status=400,
                )

            # Idempotency check: already executed
            if payment.status == 'SUCCESS':
                invoice = Invoice.objects.filter(order=payment.order).first()
                books_unlocked = [
                    {"id": str(item.ebook.id), "title": item.ebook.title}
                    for item in payment.order.items.select_related('ebook').all()
                ]
                return {
                    "order_id": str(payment.order.id),
                    "order_number": payment.order.order_number,
                    "transaction_id": payment.transaction_id,
                    "order_status": "COMPLETED",
                    "payment_id": payment.payment_id,
                    "invoice_number": invoice.invoice_number if invoice else "",
                    "payable_amount": str(payment.order.payable_amount),
                    "books_unlocked": books_unlocked,
                    "already_executed": True
                }

            token = cls.grant_token()
            is_simulated = cls.is_simulated_mode()

            if is_simulated:
                trx_id = f"BKASH_TRX_{uuid.uuid4().hex[:10].upper()}"
                exec_data = {
                    "paymentID": payment_id,
                    "trxID": trx_id,
                    "transactionStatus": "Completed",
                    "statusCode": "0000",
                    "statusMessage": "Successful",
                    "amount": str(payment.amount),
                    "currency": payment.currency,
                    "merchantInvoiceNumber": payment.order.order_number
                }
            else:
                base_url = getattr(settings, 'BKASH_BASE_URL', '').rstrip('/')
                url = f"{base_url}/execute"
                headers = {
                    "Content-Type": "application/json",
                    "Authorization": token,
                    "X-APP-Key": getattr(settings, 'BKASH_APP_KEY', '')
                }
                body = {"paymentID": payment_id}
                try:
                    exec_data = _bkash_http_post(url, body, headers, timeout=15)
                except Exception as e:
                    # Live network/timeout recovery: query remote bKash before treating as failed
                    try:
                        queried = cls.query_payment(payment_id)
                        if str(queried.get("statusCode", "")) == "0000" and str(queried.get("transactionStatus", "")) == "Completed":
                            exec_data = queried
                        else:
                            raise PorasunaException(code="BKASH_EXECUTE_ERROR", message=f"bKash পেমেন্ট এক্সিকিউশন সংযোগ ব্যর্থ: {str(e)}", status=502)
                    except PorasunaException:
                        raise
                    except Exception:
                        raise PorasunaException(code="BKASH_EXECUTE_ERROR", message=f"bKash পেমেন্ট এক্সিকিউশন সংযোগ ব্যর্থ: {str(e)}", status=502)

            status_code = exec_data.get("statusCode")
            trx_status = exec_data.get("transactionStatus")

            if status_code != "0000" or trx_status != "Completed":
                payment.status = 'FAILED'
                payment.raw_gateway_response = exec_data
                payment.save(update_fields=['status', 'raw_gateway_response'])
                payment.order.order_status = 'FAILED'
                payment.order.save(update_fields=['order_status'])
                CouponService.release_order_reservation(payment.order)
                raise PorasunaException(
                    code="PAYMENT_EXECUTION_FAILED",
                    message=exec_data.get("statusMessage", "পেমেন্ট এক্সিকিউশন ব্যর্থ হয়েছে।"),
                    status=400,
                    details=exec_data
                )

            # Verify gateway response amount, currency & invoice match DB record
            try:
                exec_amt = Decimal(str(exec_data.get("amount", "")))
            except Exception:
                exec_amt = None
            exec_curr = str(exec_data.get("currency", payment.currency) or "").upper()
            exec_inv = str(exec_data.get("merchantInvoiceNumber", payment.order.order_number) or "")
            if (
                exec_amt is None
                or exec_amt != payment.amount
                or exec_curr != (payment.currency or "BDT").upper()
                or exec_inv != payment.order.order_number
            ):
                raise PorasunaException(
                    code="GATEWAY_AMOUNT_MISMATCH",
                    message="গেটওয়ে পেমেন্ট পরিমাণ বা ইনভয়েস নম্বর অর্ডারের সাথে মেলেনি।",
                    status=400,
                    details={"expected_amount": str(payment.amount), "received": exec_data},
                )

            trx_id = exec_data["trxID"]

            # Idempotency check on transaction_id
            if Payment.objects.filter(transaction_id=trx_id).exclude(id=payment.id).exists():
                raise PorasunaException(
                    code="TRX_ID_ALREADY_USED",
                    message="এই ট্রানজ্যাকশন আইডি ইতোমধ্যে ব্যবহৃত হয়েছে। ডুপ্লিকেট পেমেন্ট নিষিদ্ধ।",
                    status=409
                )

            # Trigger Order Fulfillment Workflow
            fulfillment = OrderFulfillmentService.fulfill_order(payment, trx_id, exec_data)
            return fulfillment

    @classmethod
    def query_payment(cls, payment_id: str) -> Dict[str, Any]:
        """
        Queries live bKash server payment status.
        """
        payment = Payment.objects.filter(payment_id=payment_id).first()
        is_simulated = cls.is_simulated_mode()

        if is_simulated:
            return {
                "paymentID": payment_id,
                "trxID": payment.transaction_id if payment else None,
                "transactionStatus": "Completed" if payment and payment.status == 'SUCCESS' else "Initiated",
                "amount": str(payment.amount) if payment else "0.00"
            }

        token = cls.grant_token()
        base_url = getattr(settings, 'BKASH_BASE_URL', '').rstrip('/')
        url = f"{base_url}/payment/status"
        headers = {
            "Content-Type": "application/json",
            "Authorization": token,
            "X-APP-Key": getattr(settings, 'BKASH_APP_KEY', '')
        }
        return _bkash_http_post(url, {"paymentID": payment_id}, headers=headers, timeout=10)

    @classmethod
    def _execute_live_refund(cls, payment: Payment, amount: Decimal, reason: str) -> str:
        """Calls live bKash Tokenized /payment/refund API and returns bKash refundTrxID."""
        if not payment.transaction_id:
            raise PorasunaException(
                code="BKASH_REFUND_FAILED",
                message="লাইভ bKash রিফান্ডের জন্য মূল TrxID আবশ্যক।",
                status=400,
            )
        token = cls.grant_token()
        base_url = getattr(settings, 'BKASH_BASE_URL', '').rstrip('/')
        url = f"{base_url}/payment/refund"
        headers = {
            "Content-Type": "application/json",
            "Authorization": token,
            "X-APP-Key": getattr(settings, 'BKASH_APP_KEY', ''),
        }
        body = {
            "paymentID": payment.payment_id,
            "trxID": payment.transaction_id,
            "amount": f"{amount:.2f}",
            "sku": payment.order.order_number if payment.order_id else payment.payment_id,
            "reason": (reason or "Customer refund")[:200],
        }
        try:
            ref_res = _bkash_http_post(url, body, headers, timeout=15)
        except Exception as e:
            raise PorasunaException(
                code="BKASH_REFUND_ERROR",
                message=f"bKash লাইভ রিফান্ড অনুরোধ ব্যর্থ হয়েছে: {str(e)}",
                status=502,
            )
        if str(ref_res.get("statusCode", "")) != "0000" or str(ref_res.get("transactionStatus", "")).lower() not in ("completed", "success", ""):
            raise PorasunaException(
                code="BKASH_REFUND_REJECTED",
                message=ref_res.get("statusMessage") or "bKash গেটওয়ে রিফান্ড প্রত্যাখ্যান করেছে।",
                status=400,
                details=ref_res,
            )
        return str(ref_res.get("refundTrxID") or ref_res.get("trxID") or f"BKREF_{uuid.uuid4().hex[:8].upper()}")

    @classmethod
    def refund_payment(cls, payment: Payment, amount: Decimal, reason: str, approved_by) -> Dict[str, Any]:
        """
        Initiates bKash refund and revokes book entitlements.
        """
        return OrderFulfillmentService.refund_order(str(payment.order.id), reason, approved_by, amount=amount)


# =============================================================================
# 4. Order Fulfillment & Entitlement Activation Service
# =============================================================================

class OrderFulfillmentService:
    @staticmethod
    def create_order(
        user,
        ebook_ids: Optional[List[str]] = None,
        coupon_code: Optional[str] = None,
        utm_source: Optional[str] = None,
        utm_campaign: Optional[str] = None,
        ref_code: Optional[str] = None,
        visitor_token: Optional[str] = None,
    ) -> Tuple[Order, Optional[CouponReservation]]:
        """
        Creates a pending order from selected ebooks or active cart,
        applies coupon reservation if provided, and calculates proportional item pricing.
        """
        if not ebook_ids:
            ebook_ids = cache.get(CartService._cart_key(user.id), [])

        if not ebook_ids:
            raise PorasunaException(
                code="EMPTY_CART",
                message="চেকআউটের জন্য কার্টে অন্তত একটি বই থাকা আবশ্যক।",
                status=400
            )

        unique_ids = list(dict.fromkeys(str(eid) for eid in ebook_ids if str(eid).strip()))
        ebooks = list(EBook.objects.filter(id__in=unique_ids, status='PUBLISHED'))
        if not ebooks or len(ebooks) != len(unique_ids):
            raise PorasunaException(code="NO_VALID_EBOOKS", message="কোনো বৈধ সক্রিয় ই-বুক পাওয়া যায়নি।", status=400)

        # Ensure customer doesn't already own any of these books
        already_owned = list(
            BookEntitlement.objects.filter(user=user, ebook__in=ebooks, status='ACTIVE')
            .values_list('ebook__title', flat=True)
        )
        if already_owned:
            raise PorasunaException(
                code="ALREADY_ENTITLED",
                message=f"আপনি ইতিমধ্যে নিচের বইটির অধিকার প্রাপ্ত: {', '.join(already_owned)}",
                status=400
            )

        subtotal = sum((e.price for e in ebooks), Decimal("0.00"))
        from apps.commerce.currency import BASE_CURRENCY, convert_to_base_bdt, resolve_fx_snapshot
        from apps.commerce.commission_services import ReferralService

        date_str = timezone.now().strftime('%Y%m%d')
        order_number = f"ORD-{date_str}-{uuid.uuid4().hex[:6].upper()}"

        with transaction.atomic():
            discount = Decimal("0.00")
            reservation = None
            applied_coupon = None

            if coupon_code:
                applied_coupon, discount, reservation = CouponService.validate_and_reserve_coupon(
                    coupon_code,
                    user,
                    subtotal,
                    ebook_ids=[str(e.id) for e in ebooks],
                )

            ref_partner, attr_source = ReferralService.resolve_order_attribution(
                user=user,
                coupon=applied_coupon,
                ref_code=ref_code,
                visitor_token=visitor_token,
            )

            payable = max(Decimal("0.00"), subtotal - discount).quantize(Decimal("0.01"))
            fx_rate = resolve_fx_snapshot(BASE_CURRENCY)

            order = Order.objects.create(
                order_number=order_number,
                user=user,
                order_status='PENDING',
                subtotal_amount=subtotal,
                discount_amount=discount,
                payable_amount=payable,
                currency=BASE_CURRENCY,
                base_currency=BASE_CURRENCY,
                fx_rate_snapshot=fx_rate,
                base_payable_amount=convert_to_base_bdt(payable, BASE_CURRENCY, fx_rate),
                utm_source=utm_source,
                utm_campaign=utm_campaign,
                coupon=applied_coupon,
                coupon_reservation_id=reservation.id if reservation else None,
                referral_partner=ref_partner,
                attribution_source=attr_source,
            )

            # Proportionally distribute discount across order items, adjusting last item for exact cent sum
            allocated_sum = Decimal("0.00")
            total_books = len(ebooks)
            for idx, ebook in enumerate(ebooks):
                if idx == total_books - 1:
                    final_item_price = max(Decimal("0.00"), payable - allocated_sum).quantize(Decimal("0.01"))
                else:
                    proportion = (ebook.price / subtotal) if subtotal > Decimal("0.00") else Decimal("1.00")
                    item_discount = (discount * proportion).quantize(Decimal("0.01"))
                    final_item_price = max(Decimal("0.00"), ebook.price - item_discount).quantize(Decimal("0.01"))
                    allocated_sum += final_item_price

                OrderItem.objects.create(
                    order=order,
                    ebook=ebook,
                    unit_price=ebook.price,
                    final_price=final_item_price
                )

        return order, reservation

    @staticmethod
    def create_combo_order(
        user,
        combo_id: str,
        coupon_code: Optional[str] = None,
        utm_source: Optional[str] = None,
        utm_campaign: Optional[str] = None,
        ref_code: Optional[str] = None,
        visitor_token: Optional[str] = None,
    ) -> Tuple[Order, Optional[CouponReservation]]:
        """
        Creates a pending order for an E-Book Combo Offer with the combo discount applied,
        attaches all included ebooks as OrderItems, and prepares single-order fulfillment.
        """
        from apps.ebooks.models import EBookCombo
        try:
            combo = EBookCombo.objects.prefetch_related('ebooks').get(id=combo_id, is_active=True)
        except Exception:
            raise PorasunaException(
                code="COMBO_NOT_FOUND",
                message="কম্বো অফারটি পাওয়া যায়নি বা বর্তমানে সক্রিয় নেই।",
                status=404
            )

        ebooks = list(combo.ebooks.filter(status='PUBLISHED'))
        if not ebooks:
            raise PorasunaException(
                code="EMPTY_COMBO",
                message="এই কম্বোর মধ্যে কোনো সক্রিয় ই-বুক নেই।",
                status=400
            )

        # Check if user already owns ALL books in the combo
        owned_ebook_ids = set(
            BookEntitlement.objects.filter(user=user, ebook__in=ebooks, status='ACTIVE')
            .values_list('ebook_id', flat=True)
        )
        if len(owned_ebook_ids) == len(ebooks):
            raise PorasunaException(
                code="ALREADY_ENTITLED",
                message="আপনি ইতিমধ্যে এই কম্বোর অন্তর্ভুক্ত সকল বইয়ের অধিকার প্রাপ্ত।",
                status=400
            )

        # Subtotal is regular price (or sum of book prices if regular_price <= 0)
        sum_book_prices = sum((e.price for e in ebooks), Decimal("0.00"))
        regular_subtotal = combo.regular_price if (combo.regular_price and combo.regular_price > Decimal("0.00")) else sum_book_prices
        if regular_subtotal <= Decimal("0.00"):
            regular_subtotal = sum_book_prices

        # Combo direct discount
        combo_discount = max(Decimal("0.00"), regular_subtotal - combo.combo_price)

        from apps.commerce.currency import BASE_CURRENCY, convert_to_base_bdt, resolve_fx_snapshot
        from apps.commerce.commission_services import ReferralService

        date_str = timezone.now().strftime('%Y%m%d')
        order_number = f"ORD-{date_str}-{uuid.uuid4().hex[:6].upper()}"

        with transaction.atomic():
            # Extra coupon discount if any, applied on combo price inside the transaction
            coupon_discount = Decimal("0.00")
            reservation = None
            applied_coupon = None
            if coupon_code:
                applied_coupon, coupon_discount, reservation = CouponService.validate_and_reserve_coupon(
                    coupon_code,
                    user,
                    combo.combo_price,
                    combo_id=str(combo.id),
                )

            ref_partner, attr_source = ReferralService.resolve_order_attribution(
                user=user,
                coupon=applied_coupon,
                ref_code=ref_code,
                visitor_token=visitor_token,
            )

            total_discount = (combo_discount + coupon_discount).quantize(Decimal("0.01"))
            payable = max(Decimal("0.00"), regular_subtotal - total_discount).quantize(Decimal("0.01"))
            fx_rate = resolve_fx_snapshot(BASE_CURRENCY)

            order = Order.objects.create(
                order_number=order_number,
                user=user,
                order_status='PENDING',
                subtotal_amount=regular_subtotal,
                discount_amount=total_discount,
                payable_amount=payable,
                currency=BASE_CURRENCY,
                base_currency=BASE_CURRENCY,
                fx_rate_snapshot=fx_rate,
                base_payable_amount=convert_to_base_bdt(payable, BASE_CURRENCY, fx_rate),
                utm_source=utm_source,
                utm_campaign=utm_campaign,
                combo=combo,
                combo_title=combo.title,
                coupon=applied_coupon,
                coupon_reservation_id=reservation.id if reservation else None,
                referral_partner=ref_partner,
                attribution_source=attr_source,
            )

            # Proportionally distribute payable amount across items, assigning rounding remainder to last item
            allocated_sum = Decimal("0.00")
            total_books = len(ebooks)
            for idx, ebook in enumerate(ebooks):
                if idx == total_books - 1:
                    item_final_price = max(Decimal("0.00"), payable - allocated_sum).quantize(Decimal("0.01"))
                else:
                    proportion = (ebook.price / sum_book_prices) if sum_book_prices > Decimal("0.00") else (Decimal("1.00") / total_books)
                    item_final_price = (payable * proportion).quantize(Decimal("0.01"))
                    allocated_sum += item_final_price

                OrderItem.objects.create(
                    order=order,
                    ebook=ebook,
                    unit_price=ebook.price,
                    final_price=item_final_price
                )

        return order, reservation

    @staticmethod
    def _snapshot_fields_for_payment(payment: Payment, verified_by=None) -> Dict[str, Any]:
        gw = (payment.gateway or "manual_admin").lower()
        method = (
            "BKASH"
            if "bkash" in gw
            else ("NAGAD" if "nagad" in gw else ("PROMO" if "promo" in gw else "ADMIN"))
        )
        if gw in ("merchant_bkash", "merchant_nagad"):
            acc_type = "merchant"
        elif gw in ("manual_bkash", "manual_nagad"):
            acc_type = (
                payment.receiving_account.account_type
                if payment.receiving_account_id and getattr(payment, "receiving_account", None)
                else "personal"
            )
        elif gw in ("bkash", "nagad"):
            acc_type = "gateway"
        else:
            acc_type = "system"

        resp = payment.raw_gateway_response if isinstance(payment.raw_gateway_response, dict) else {}
        recv_num = payment.receiving_account_number or resp.get("receiving_account_number") or ""
        sender = payment.sender_phone or resp.get("sender_phone") or ""
        v_name = ""
        actor = verified_by or getattr(payment, "verified_by", None)
        if actor:
            v_name = (
                f"{getattr(actor, 'first_name', '') or ''} {getattr(actor, 'last_name', '') or ''}".strip()
                or getattr(actor, "email", "")
                or ""
            )
        elif resp.get("approved_by"):
            v_name = str(resp.get("approved_by"))

        return {
            "payment_method_snapshot": method,
            "account_type_snapshot": acc_type,
            "gateway_snapshot": gw,
            "receiving_account": payment.receiving_account if payment.receiving_account_id else None,
            "receiving_account_number_snapshot": str(recv_num)[:20],
            "transaction_id_snapshot": str(payment.transaction_id or "")[:100],
            "sender_phone_snapshot": str(sender)[:20],
            "verified_by_name": str(v_name)[:150],
        }

    @staticmethod
    def create_or_update_receipt_for_payment(
        order: Order,
        payment: Optional[Payment],
        *,
        receipt_status: str = "ISSUED",
        verified_by=None,
        refunded_amount: Optional[Decimal] = None,
        refund_reference: str = "",
        refunded_at=None,
    ) -> Invoice:
        """
        Ensures exactly ONE unique Invoice/PaymentReceipt record exists per confirmed/submitted payment,
        preserving original receiving-number & account-type snapshots while syncing verification/refund status.
        """
        now = timezone.now()
        existing = None
        if payment:
            existing = Invoice.objects.select_for_update().filter(payment=payment).first()
        if not existing:
            existing = Invoice.objects.select_for_update().filter(order=order).order_by("-created_at").first()

        snap = (
            OrderFulfillmentService._snapshot_fields_for_payment(payment, verified_by=verified_by)
            if payment
            else {
                "payment_method_snapshot": "ADMIN",
                "account_type_snapshot": "system",
                "gateway_snapshot": "manual_admin",
                "receiving_account": None,
                "receiving_account_number_snapshot": "",
                "transaction_id_snapshot": "",
                "sender_phone_snapshot": "",
                "verified_by_name": "",
            }
        )

        if existing:
            upd = ["receipt_status"]
            existing.receipt_status = receipt_status
            if payment and existing.payment_id is None:
                existing.payment = payment
                upd.append("payment")
            if snap["transaction_id_snapshot"] and not existing.transaction_id_snapshot:
                existing.transaction_id_snapshot = snap["transaction_id_snapshot"]
                upd.append("transaction_id_snapshot")
            if snap["sender_phone_snapshot"] and not existing.sender_phone_snapshot:
                existing.sender_phone_snapshot = snap["sender_phone_snapshot"]
                upd.append("sender_phone_snapshot")
            if not existing.payment_method_snapshot:
                existing.payment_method_snapshot = snap["payment_method_snapshot"]
                upd.append("payment_method_snapshot")
            if not existing.account_type_snapshot:
                existing.account_type_snapshot = snap["account_type_snapshot"]
                upd.append("account_type_snapshot")
            if not existing.gateway_snapshot:
                existing.gateway_snapshot = snap["gateway_snapshot"]
                upd.append("gateway_snapshot")
            # NEVER overwrite existing receiving_account_number_snapshot if already captured!
            if snap["receiving_account_number_snapshot"] and not existing.receiving_account_number_snapshot:
                existing.receiving_account_number_snapshot = snap["receiving_account_number_snapshot"]
                upd.append("receiving_account_number_snapshot")
            if snap["receiving_account"] and not existing.receiving_account_id:
                existing.receiving_account = snap["receiving_account"]
                upd.append("receiving_account")
            if receipt_status == "ISSUED":
                existing.verified_at = (payment.verified_at if payment and payment.verified_at else now)
                upd.append("verified_at")
                if snap["verified_by_name"]:
                    existing.verified_by_name = snap["verified_by_name"]
                    upd.append("verified_by_name")
            if refunded_amount is not None:
                existing.refunded_amount = Decimal(str(refunded_amount)).quantize(Decimal("0.01"))
                upd.append("refunded_amount")
            if refund_reference:
                existing.refund_reference = str(refund_reference)[:100]
                upd.append("refund_reference")
            if refunded_at is not None:
                existing.refunded_at = refunded_at
                upd.append("refunded_at")
            existing.save(update_fields=upd)
            return existing

        date_str = now.strftime("%Y%m%d")
        invoice_number = f"INV-{date_str}-{uuid.uuid4().hex[:6].upper()}"
        return Invoice.objects.create(
            invoice_number=invoice_number,
            order=order,
            payment=payment if (payment and not Invoice.objects.filter(payment=payment).exists()) else None,
            user=order.user,
            total_amount=order.payable_amount,
            fx_rate_snapshot=getattr(order, "fx_rate_snapshot", Decimal("1.000000")),
            receipt_status=receipt_status,
            payment_method_snapshot=snap["payment_method_snapshot"],
            account_type_snapshot=snap["account_type_snapshot"],
            gateway_snapshot=snap["gateway_snapshot"],
            receiving_account=snap["receiving_account"],
            receiving_account_number_snapshot=snap["receiving_account_number_snapshot"],
            transaction_id_snapshot=snap["transaction_id_snapshot"],
            sender_phone_snapshot=snap["sender_phone_snapshot"],
            verified_at=(payment.verified_at or now) if (receipt_status == "ISSUED" and payment) else (now if receipt_status == "ISSUED" else None),
            verified_by_name=snap["verified_by_name"] if receipt_status == "ISSUED" else "",
            refunded_amount=refunded_amount if refunded_amount is not None else Decimal("0.00"),
            refund_reference=str(refund_reference)[:100],
            refunded_at=refunded_at,
            pdf_url=f"/api/v1/orders/{order.id}/invoice",
        )


    @staticmethod
    def fulfill_order(
        payment: Payment,
        trx_id: str,
        raw_response: Dict[str, Any],
        verified_by=None,
        allow_recovery: bool = False,
    ) -> Dict[str, Any]:
        """
        Executes order fulfillment upon verified payment atomically & idempotently:
        1. Row-locks Payment inside transaction.atomic() to prevent duplicate verification/accounting entries.
        2. Updates Payment status to 'SUCCESS', saves transaction_id & verified_by while preserving historical receiving account snapshot.
        3. Updates Order status to 'COMPLETED' and sets completed_at.
        4. Creates BookEntitlement ('ACTIVE') and ReadingProgress for every ebook.
        5. Creates sequential Invoice idempotently.
        6. Emits TransactionalOutboxEvent for email receipt and Meta CAPI Purchase dispatch.
        """
        now = timezone.now()

        with transaction.atomic():
            locked_payment = (
                Payment.objects.select_for_update(of=("self",))
                .select_related('order__user', 'receiving_account')
                .get(id=payment.id)
            )
            order = locked_payment.order

            disallowed_payment_states = ('REFUNDED',) if allow_recovery else ('REFUNDED', 'FAILED', 'CANCELLED', 'REJECTED')
            if locked_payment.status in disallowed_payment_states:
                raise PorasunaException(
                    code="INVALID_PAYMENT_TRANSITION",
                    message="রিফান্ডকৃত, বাতিল বা ব্যর্থ পেমেন্ট পুনরায় অনুমোদন করা যাবে না।",
                    status=400,
                )

            disallowed_order_states = ('REFUNDED', 'CANCELLED') if allow_recovery else ('REFUNDED', 'FAILED', 'CANCELLED')
            if order.order_status in disallowed_order_states:
                raise PorasunaException(
                    code="INVALID_ORDER_TRANSITION",
                    message="বাতিল বা রিফান্ডকৃত অর্ডার পুনরায় সম্পন্ন করা যাবে না।",
                    status=400,
                )

            if locked_payment.status == 'SUCCESS' and order.order_status == 'COMPLETED':
                existing_inv = order.invoices.order_by('-created_at').first()
                books_unlocked = [
                    {"id": str(item.ebook.id), "title": item.ebook.title}
                    for item in order.items.select_related('ebook').all()
                ]
                return {
                    "order_id": str(order.id),
                    "order_number": order.order_number,
                    "transaction_id": locked_payment.transaction_id or trx_id,
                    "order_status": order.order_status,
                    "books_unlocked": books_unlocked,
                    "invoice_number": existing_inv.invoice_number if existing_inv else None,
                    "payable_amount": str(order.payable_amount),
                    "completed_at": (order.completed_at or now).isoformat(),
                    "idempotent_replay": True,
                }

            # Preserve immutable historical manual receiving metadata inside raw_gateway_response too
            merged_raw = dict(raw_response) if isinstance(raw_response, dict) else {"raw": raw_response}
            if locked_payment.receiving_account_number and "receiving_account_number" not in merged_raw:
                merged_raw["receiving_account_number"] = locked_payment.receiving_account_number
            if locked_payment.receiving_account_id and "receiving_account_id" not in merged_raw:
                merged_raw["receiving_account_id"] = str(locked_payment.receiving_account_id)
            if locked_payment.sender_phone and "sender_phone" not in merged_raw:
                merged_raw["sender_phone"] = locked_payment.sender_phone

            # 1. Update Payment (never alters receiving_account / receiving_account_number snapshot)
            locked_payment.status = 'SUCCESS'
            locked_payment.transaction_id = trx_id
            locked_payment.raw_gateway_response = merged_raw
            locked_payment.verified_at = now
            upd_fields = ['status', 'transaction_id', 'raw_gateway_response', 'verified_at']
            if verified_by is not None:
                locked_payment.verified_by = verified_by
                upd_fields.append('verified_by')
            locked_payment.save(update_fields=upd_fields)

            # 2. Update Order
            order.order_status = 'COMPLETED'
            order.completed_at = now
            order.save(update_fields=['order_status', 'completed_at'])

            # Commit coupon reservation if present
            CouponService.commit_coupon_usage(None, order)

            # Record partner commission idempotently (7-day cooling-off, max 1 per order)
            from apps.commerce.commission_services import CommissionService
            CommissionService.record_for_order(order)

            # 3. Create BookEntitlements and ReadingProgress (preserve prior ACTIVE order ownership)
            books_unlocked = []
            for item in order.items.select_related('ebook').all():
                existing_ent = BookEntitlement.objects.select_for_update().filter(
                    user=order.user,
                    ebook=item.ebook,
                ).first()
                if existing_ent:
                    if existing_ent.status != 'ACTIVE':
                        existing_ent.order = order
                        existing_ent.status = 'ACTIVE'
                        existing_ent.is_download_allowed = bool(existing_ent.is_download_allowed or item.ebook.is_downloadable)
                        existing_ent.revoked_at = None
                        existing_ent.save(update_fields=['order', 'status', 'is_download_allowed', 'revoked_at'])
                    elif item.ebook.is_downloadable and not existing_ent.is_download_allowed:
                        existing_ent.is_download_allowed = True
                        existing_ent.save(update_fields=['is_download_allowed'])
                else:
                    BookEntitlement.objects.create(
                        user=order.user,
                        ebook=item.ebook,
                        order=order,
                        status='ACTIVE',
                        is_download_allowed=item.ebook.is_downloadable,
                        revoked_at=None,
                    )

                ReadingProgress.objects.get_or_create(
                    user=order.user,
                    ebook=item.ebook,
                    defaults={
                        'last_read_page': 1,
                        'total_pages': item.ebook.total_pages or 1,
                        'reading_percentage': Decimal("0.00"),
                        'scroll_offset_ratio': Decimal("0.0000")
                    }
                )

                books_unlocked.append({
                    "id": str(item.ebook.id),
                    "title": item.ebook.title
                })

            # 4. Generate or upgrade unique Official Receipt / Invoice idempotently
            inv_obj = OrderFulfillmentService.create_or_update_receipt_for_payment(
                order,
                locked_payment,
                receipt_status="ISSUED",
                verified_by=verified_by,
            )
            invoice_number = inv_obj.invoice_number

            # 4b. Post balanced Double-Entry General Ledger journal entry idempotently
            from apps.commerce.accounting import post_order_settled_entry
            post_order_settled_entry(order, locked_payment, actor=verified_by)

            # 5. Clear customer cart only for storefront cart/direct-book checkout completion (never combo or admin manual orders)
            if order.combo_id is None and (order.utm_source or "").strip() != "admin_manual":
                CartService.clear_cart(order.user)

            # 6. Emit TransactionalOutboxEvent
            publish_outbox_event(
                event_type="ORDER_PURCHASE_COMPLETED",
                payload={
                    "order_id": str(order.id),
                    "order_number": order.order_number,
                    "user_id": str(order.user.id),
                    "user_email": order.user.email,
                    "user_phone": order.user.phone,
                    "payable_amount": str(order.payable_amount),
                    "currency": order.currency,
                    "transaction_id": trx_id,
                    "invoice_number": invoice_number,
                    "books_unlocked": books_unlocked,
                    "receiving_account_number": locked_payment.receiving_account_number,
                    "receiving_account_id": str(locked_payment.receiving_account_id) if locked_payment.receiving_account_id else None,
                    "utm_source": order.utm_source,
                    "utm_campaign": order.utm_campaign,
                    "timestamp": now.isoformat()
                }
            )

        # Keep caller's exact in-memory Payment & Order references synced with committed DB state
        orig_order = getattr(payment, 'order', None)
        try:
            payment.refresh_from_db()
            if orig_order is not None and orig_order.id == order.id:
                orig_order.order_status = order.order_status
                orig_order.completed_at = order.completed_at
                orig_order.referral_partner = order.referral_partner
                orig_order.attribution_source = order.attribution_source
        except Exception:
            pass

        # 6. Trigger Server-Side Meta CAPI & GA4 Tracking (Golden Invariants 1 & 2)
        try:
            from apps.marketing.services import dispatch_meta_capi_purchase, dispatch_ga4_purchase
            dispatch_meta_capi_purchase(order)
            dispatch_ga4_purchase(order)
        except Exception as analytics_err:
            logger.warning(f"Synchronous analytics dispatch failed for {order.order_number}; queuing outbox retry: {analytics_err}")
            try:
                publish_outbox_event(
                    event_type="ANALYTICS_PURCHASE_DISPATCH",
                    payload={"order_id": str(order.id), "order_number": order.order_number},
                )
            except Exception:
                pass

        return {
            "order_id": str(order.id),
            "order_number": order.order_number,
            "transaction_id": trx_id,
            "order_status": "COMPLETED",
            "books_unlocked": books_unlocked,
            "invoice_number": invoice_number,
            "payable_amount": str(order.payable_amount),
            "completed_at": now.isoformat()
        }

    @staticmethod
    def refund_order(
        order_id: str,
        reason: str,
        approved_by,
        amount: Optional[Decimal] = None,
    ) -> Dict[str, Any]:
        """
        Processes order refund (full or partial), deactivates entitlements when cumulative
        completed refunds reach order payable_amount, and logs refund record.
        """
        now = timezone.now()
        gateway_refund_id = f"REF_{uuid.uuid4().hex[:8].upper()}"
        revoked_count = 0

        # Step 1: Validate & reserve refund inside transaction.atomic() (no external HTTP inside DB locks)
        with transaction.atomic():
            order = Order.objects.select_for_update().select_related('user').filter(id=order_id).first()
            if not order:
                raise NotFoundException(details={"message": "অর্ডার পাওয়া যায়নি।"})

            if order.order_status != 'COMPLETED':
                raise PorasunaException(
                    code="INVALID_REFUND_STATUS",
                    message="শুধুমাত্র সফলভাবে সম্পন্ন অর্ডার রিফান্ড করা সম্ভব।",
                    status=400
                )

            payment = order.payments.select_for_update().filter(status='SUCCESS').first()
            if not payment:
                raise PorasunaException(
                    code="PAYMENT_NOT_FOUND",
                    message="সফল পেমেন্ট রেকর্ড পাওয়া যায়নি।",
                    status=400
                )

            existing_completed = (
                order.refunds.filter(status='COMPLETED').aggregate(s=models.Sum('amount'))['s']
                or Decimal("0.00")
            )
            existing_reserved = (
                order.refunds.filter(status__in=['COMPLETED', 'PENDING']).aggregate(s=models.Sum('amount'))['s']
                or Decimal("0.00")
            )
            refund_amount = Decimal(str(amount)) if amount is not None else max(Decimal("0.00"), order.payable_amount - existing_completed)
            if refund_amount <= Decimal("0.00"):
                raise PorasunaException(
                    code="INVALID_AMOUNT",
                    message="রিফান্ডের পরিমাণ অবশ্যই শূন্যের বেশি হতে হবে।",
                    status=400
                )
            if existing_reserved + refund_amount > order.payable_amount:
                raise PorasunaException(
                    code="AMOUNT_EXCEEDS_ORDER",
                    message="মোট রিফান্ড পরিমাণ অর্ডারের প্রদেয় মূল্যের চেয়ে বেশি হতে পারবে না।",
                    status=400
                )

            needs_live_bkash = (
                payment.gateway == 'bkash'
                and not BKashPaymentGateway.is_simulated_mode()
                and bool(payment.payment_id)
                and bool(payment.transaction_id)
            )
            refund = Refund.objects.create(
                order=order,
                payment=payment,
                amount=refund_amount,
                reason=reason,
                status='PENDING' if needs_live_bkash else 'COMPLETED',
                gateway_refund_id=gateway_refund_id,
                approved_by=approved_by
            )
            pending_refund_id = refund.id
            payment_snapshot = payment

        # Step 2: Execute external bKash refund API outside DB transaction locks
        if needs_live_bkash:
            try:
                gateway_refund_id = BKashPaymentGateway._execute_live_refund(payment_snapshot, refund_amount, reason)
            except Exception:
                Refund.objects.filter(id=pending_refund_id, status='PENDING').update(status='REJECTED')
                raise

        # Step 3: Commit final refund effects, GL ledger, receipt & entitlement revocation atomically
        with transaction.atomic():
            order = Order.objects.select_for_update().select_related('user').get(id=order_id)
            payment = Payment.objects.select_for_update().get(id=payment_snapshot.id)
            refund = Refund.objects.select_for_update().get(id=pending_refund_id)
            if needs_live_bkash:
                refund.status = 'COMPLETED'
                refund.gateway_refund_id = gateway_refund_id
                refund.save(update_fields=['status', 'gateway_refund_id'])

            existing_completed_before = (
                order.refunds.filter(status='COMPLETED').exclude(id=refund.id).aggregate(s=models.Sum('amount'))['s']
                or Decimal("0.00")
            )
            is_full_refund = (existing_completed_before + refund_amount) >= order.payable_amount
            revoked_count = 0

            if is_full_refund:
                order.order_status = 'REFUNDED'
                order.save(update_fields=['order_status'])
                payment.status = 'REFUNDED'
                payment.save(update_fields=['status'])

                revoked_count = BookEntitlement.objects.filter(
                    order=order,
                    user=order.user
                ).update(
                    status='REVOKED',
                    revoked_at=now
                )

            OrderFulfillmentService.create_or_update_receipt_for_payment(
                order,
                payment,
                receipt_status='REFUNDED' if is_full_refund else 'PARTIALLY_REFUNDED',
                refunded_amount=existing_completed_before + refund_amount,
                refund_reference=gateway_refund_id,
                refunded_at=now,
            )

            from apps.commerce.commission_services import CommissionService
            CommissionService.reverse_for_order(
                order=order,
                reason=reason,
                actor=approved_by,
                partial_refund_amount=None if is_full_refund else refund_amount,
            )

            from apps.commerce.accounting import post_refund_issued_entry
            post_refund_issued_entry(order, payment, refund, actor=approved_by)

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
                    "gateway_refund_id": gateway_refund_id
                }
            )

        return {
            "refund_id": str(refund.id),
            "order_number": order.order_number,
            "amount": str(refund.amount),
            "is_partial": not is_full_refund,
            "status": "COMPLETED",
            "gateway_refund_id": gateway_refund_id,
            "revoked_entitlements_count": revoked_count
        }

    @staticmethod
    def reject_payment(
        payment: Payment,
        admin_user,
        reason_text: str,
        *,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Admin Dashboard",
        mode: str = "single",
    ) -> Dict[str, Any]:
        """Atomically rejects a pending/submitted payment, cancels order & receipt slip, and writes AuditLog."""
        from apps.core_platform.models import AuditLog

        now = timezone.now()
        clean_reason = (reason_text or "অ্যাডমিন দ্বারা বাতিলকৃত।").strip()
        with transaction.atomic():
            lp = Payment.objects.select_for_update(of=("self",)).select_related("order", "receiving_account").get(id=payment.id)
            if lp.status in ("SUCCESS", "REFUNDED"):
                raise PorasunaException(
                    code="CANNOT_REJECT_SETTLED_PAYMENT",
                    message="ইতোমধ্যে অনুমোদিত বা রিফান্ডকৃত পেমেন্ট সরাসরি রিজেক্ট করা যাবে না।",
                    status=400,
                )
            if lp.status in ("FAILED", "REJECTED", "CANCELLED"):
                return {"already_rejected": True, "payment_id": lp.payment_id}

            lp.status = "REJECTED"
            lp.rejected_at = now
            lp.rejected_by = admin_user
            lp.rejection_reason = clean_reason
            lp.save(update_fields=["status", "rejected_at", "rejected_by", "rejection_reason"])

            order = lp.order
            order.order_status = "CANCELLED"
            order.save(update_fields=["order_status"])
            CouponService.release_order_reservation(order)

            existing_rec = Invoice.objects.select_for_update().filter(models.Q(payment=lp) | models.Q(order=order)).first()
            if existing_rec:
                existing_rec.receipt_status = "CANCELLED"
                existing_rec.save(update_fields=["receipt_status"])

            AuditLog.objects.create(
                actor_user=admin_user,
                action="PAYMENT_REJECTED",
                resource_type="Payment",
                resource_id=str(lp.id),
                ip_address=ip_address or "127.0.0.1",
                user_agent=(user_agent or "Admin Dashboard")[:500],
                payload={
                    "payment_id": lp.payment_id,
                    "order_number": order.order_number,
                    "gateway": lp.gateway,
                    "receiving_account_id": str(lp.receiving_account_id) if lp.receiving_account_id else None,
                    "receiving_account_number": lp.receiving_account_number,
                    "reason": clean_reason,
                    "mode": mode,
                },
            )
            return {"already_rejected": False, "payment_id": lp.payment_id}

    @staticmethod
    def cancel_order(
        order: Order,
        admin_user,
        reason_text: str = "অ্যাডমিন কর্তৃক বাতিলকৃত।",
        *,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Admin Dashboard",
        mode: str = "single",
    ) -> Dict[str, Any]:
        """Atomically cancels a PENDING order, marks pending payments CANCELLED, cancels invoices, releases coupons & audits."""
        from apps.core_platform.models import AuditLog

        now = timezone.now()
        clean_reason = (reason_text or "অ্যাডমিন কর্তৃক বাতিলকৃত।").strip()
        with transaction.atomic():
            locked_order = Order.objects.select_for_update().get(id=order.id)
            if locked_order.order_status == "CANCELLED":
                return {"already_cancelled": True, "order_number": locked_order.order_number}
            if locked_order.order_status != "PENDING":
                raise PorasunaException(
                    code="INVALID_STATE",
                    message="শুধুমাত্র পেন্ডিং অর্ডার বাতিল করা সম্ভব।",
                    status=400,
                )

            locked_order.order_status = "CANCELLED"
            locked_order.save(update_fields=["order_status"])
            locked_order.payments.filter(status__in=("PENDING", "SUBMITTED", "PROCESSING", "INITIATED")).update(
                status="CANCELLED",
                rejected_at=now,
                rejected_by=admin_user,
                rejection_reason=clean_reason,
            )
            locked_order.invoices.filter(receipt_status="PENDING_VERIFICATION").update(receipt_status="CANCELLED")
            CouponService.release_order_reservation(locked_order)

            AuditLog.objects.create(
                actor_user=admin_user,
                action="ORDER_CANCELLED",
                resource_type="Order",
                resource_id=str(locked_order.id),
                ip_address=ip_address or "127.0.0.1",
                user_agent=(user_agent or "Admin Dashboard")[:500],
                payload={"order_number": locked_order.order_number, "reason": clean_reason, "mode": mode},
            )
            return {"already_cancelled": False, "order_number": locked_order.order_number}
