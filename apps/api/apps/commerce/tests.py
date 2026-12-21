# -*- coding: utf-8 -*-
"""
apps/commerce/tests.py
End-to-End Verification Test Suite for PORASUNA Digital Commerce & bKash Payment (Phase 4):
- Test 1: Coupon validation, discount calculation & max discount cap enforcement.
- Test 2: 15-minute coupon reservation lifecycle & usage limit enforcement.
- Test 3: Customer cart management (add, duplicate prevention, already owned check, remove).
- Test 4: Checkout & Order creation with proportional item discount calculation.
- Test 5: Simulated bKash checkout workflow (token grant -> create payment -> execute callback).
- Test 6: Immediate BookEntitlement activation and ReadingProgress initialization.
- Test 7: Sequential Invoice generation with accurate tax/discount breakdown.
- Test 8: Transactional Outbox event emission for purchase completion.
- Test 9: bKash callback idempotency and duplicate transaction prevention.
- Test 10: Admin order refund and automatic library entitlement revocation.
"""

import json
import uuid
from decimal import Decimal
from datetime import timedelta
from django.test import TestCase, Client
from django.utils import timezone
from django.core.cache import cache
from django.db.models import Sum

from apps.users_auth.models import User, Role, UserRole
from apps.users_auth.services import AuthService
from apps.ebooks.models import EBookCategory, EBookAuthor, EBook, BookEntitlement, ReadingProgress
from apps.commerce.models import (
    Order, OrderItem, Payment, Invoice, Refund,
    Coupon, CouponReservation, CouponUsage, ReferralPartner
)
from apps.commerce.services import CartService, CouponService, BKashPaymentGateway, OrderFulfillmentService
from apps.core_platform.models import TransactionalOutboxEvent


class PorasunaCommercePhase4TestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()

        # Seed Roles
        self.customer_role, _ = Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "গ্রাহক"})
        self.admin_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "অ্যাডমিন"})

        # Customer User
        self.customer = User.objects.create_user(
            email="buyer@porasuna.com",
            phone="+8801712000001",
            password="BuyerPass@2026",
            first_name="Anisur",
            last_name="Rahman",
            is_active=True
        )
        UserRole.objects.create(user=self.customer, role=self.customer_role)

        # Admin User
        self.admin_user = User.objects.create_superuser(
            email="admin@porasuna.com",
            password="AdminPass@2026",
            first_name="Admin",
            last_name="Lead"
        )
        UserRole.objects.create(user=self.admin_user, role=self.admin_role)

        # Auth tokens
        login_res = AuthService.login(
            identifier=self.customer.email,
            password="BuyerPass@2026",
            fingerprint="fp_buyer_browser_01"
        )
        self.customer_token = login_res["access_token"]

        admin_login = AuthService.login(
            identifier=self.admin_user.email,
            password="AdminPass@2026",
            fingerprint="fp_admin_console_01"
        )
        self.admin_token = admin_login["access_token"]

        # Category and Author
        self.category = EBookCategory.objects.create(
            name="বিজ্ঞান ও প্রযুক্তি",
            slug="science-tech",
            display_order=1,
            is_active=True
        )
        self.author = EBookAuthor.objects.create(
            name="ড. মুহম্মদ জাফর ইকবাল",
            slug="zafar-iqbal",
            is_active=True
        )

        # E-Books
        self.ebook1 = EBook.objects.create(
            title="মহাবিশ্বের প্রথম তিন মিনিট",
            slug="first-three-minutes",
            category=self.category,
            author=self.author,
            regular_price=Decimal("400.00"),
            total_pages=240,
            status='PUBLISHED',
            is_downloadable=False
        )

        self.ebook2 = EBook.objects.create(
            title="কোয়ান্টাম মেকানিক্স ও মহাজাগতিক রহস্য",
            slug="quantum-mechanics-bangla",
            category=self.category,
            author=self.author,
            regular_price=Decimal("600.00"),
            total_pages=320,
            status='PUBLISHED',
            is_downloadable=True
        )

        # Coupons
        now = timezone.now()
        # Coupon 1: 20% discount with max cap 100 BDT, min order 500 BDT
        self.coupon_capped = Coupon.objects.create(
            code="PORASUNA20",
            discount_type="PERCENTAGE",
            discount_value=Decimal("20.00"),
            max_discount_cap=Decimal("100.00"),
            min_order_amount=Decimal("500.00"),
            valid_from=now - timedelta(days=1),
            valid_until=now + timedelta(days=30),
            usage_limit_total=100,
            usage_limit_per_user=1,
            is_active=True
        )

        # Coupon 2: Fixed 50 BDT discount
        self.coupon_fixed = Coupon.objects.create(
            code="FLAT50",
            discount_type="FIXED_AMOUNT",
            discount_value=Decimal("50.00"),
            min_order_amount=Decimal("200.00"),
            valid_from=now - timedelta(days=1),
            valid_until=now + timedelta(days=30),
            usage_limit_total=50,
            usage_limit_per_user=1,
            is_active=True
        )

    def test_coupon_discount_calculation_and_cap_enforcement(self):
        """
        Test 1 & 2: Coupon validation, percentage discount calculation,
        max cap enforcement, and 15-minute reservation.
        """
        # Order amount 1000.00: 20% would be 200.00, but cap is 100.00
        order_amount = Decimal("1000.00")
        coupon, discount, reservation = CouponService.validate_and_reserve_coupon(
            code="PORASUNA20",
            user=self.customer,
            order_amount=order_amount
        )

        self.assertEqual(discount, Decimal("100.00"), "Discount must be strictly capped at max_discount_cap (৳100.00)")
        self.assertEqual(reservation.coupon, self.coupon_capped)
        self.assertEqual(reservation.user, self.customer)
        self.assertTrue(reservation.reserved_until > timezone.now())

        # Test fixed discount coupon
        _, fixed_discount, _ = CouponService.validate_and_reserve_coupon(
            code="FLAT50",
            user=self.customer,
            order_amount=Decimal("400.00")
        )
        self.assertEqual(fixed_discount, Decimal("50.00"))

        # Test min order amount rejection
        with self.assertRaises(Exception):
            CouponService.validate_and_reserve_coupon(
                code="PORASUNA20",
                user=self.customer,
                order_amount=Decimal("300.00")  # Below min 500
            )

        # Test API endpoint POST /api/v1/coupons/apply
        resp = self.client.post(
            "/api/v1/coupons/apply",
            data=json.dumps({
                "code": "PORASUNA20",
                "subtotal": "1000.00",
                "ebook_ids": [str(self.ebook1.id), str(self.ebook2.id)],
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.customer_token}",
            HTTP_IDEMPOTENCY_KEY="idemp_checkout_test_001"
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["coupon_code"], "PORASUNA20")
        self.assertEqual(data["discount_applied"], "100.00")
        self.assertEqual(data["final_payable"], "900.00")

    def test_customer_cart_management(self):
        """
        Test 3: Cart Management - add item, duplicate prevention, already owned check, removal.
        """
        # 1. Add ebook1 to cart
        resp1 = self.client.post(
            "/api/v1/cart/items",
            data=json.dumps({"ebook_id": str(self.ebook1.id)}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.customer_token}"
        )
        self.assertEqual(resp1.status_code, 200)
        cart = resp1.json()["data"]
        self.assertEqual(cart["total_items"], 1)
        self.assertEqual(cart["subtotal"], "400.00")

        # 2. Duplicate addition must be rejected with 400
        resp_dup = self.client.post(
            "/api/v1/cart/items",
            data=json.dumps({"ebook_id": str(self.ebook1.id)}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.customer_token}"
        )
        self.assertEqual(resp_dup.status_code, 400)

        # 3. Add ebook2 to cart
        resp2 = self.client.post(
            "/api/v1/cart/items",
            data=json.dumps({"ebook_id": str(self.ebook2.id)}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.customer_token}"
        )
        self.assertEqual(resp2.status_code, 200)
        cart2 = resp2.json()["data"]
        self.assertEqual(cart2["total_items"], 2)
        self.assertEqual(cart2["subtotal"], "1000.00")  # 400 + 600

        # 4. Remove ebook1
        resp_del = self.client.delete(
            f"/api/v1/cart/items/{self.ebook1.id}",
            HTTP_AUTHORIZATION=f"Bearer {self.customer_token}"
        )
        self.assertEqual(resp_del.status_code, 200)
        cart3 = resp_del.json()["data"]
        self.assertEqual(cart3["total_items"], 1)
        self.assertEqual(cart3["subtotal"], "600.00")

    def test_bkash_checkout_fulfillment_and_entitlements_workflow(self):
        """
        Test 4, 5, 6, 7, 8:
        Complete checkout lifecycle:
        Add to cart -> Apply coupon -> Create Order -> bKash Create Payment ->
        Execute Payment Callback -> Entitlement activation -> ReadingProgress -> Invoice -> Outbox.
        """
        # Step 1: Add both books to cart (Subtotal: 1000.00)
        CartService.add_item(self.customer, str(self.ebook1.id))
        CartService.add_item(self.customer, str(self.ebook2.id))

        # Step 2: Checkout and create order with coupon PORASUNA20
        # Subtotal: 1000.00, Discount: 100.00, Payable: 900.00
        resp_checkout = self.client.post(
            "/api/v1/checkout/create-order",
            data=json.dumps({
                "coupon_code": "PORASUNA20",
                "utm_source": "facebook_ads",
                "utm_campaign": "winter_book_fair"
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.customer_token}",
            HTTP_IDEMPOTENCY_KEY="idemp_checkout_test_001"
        )
        self.assertEqual(resp_checkout.status_code, 200, f"Checkout failed: {resp_checkout.content}")
        checkout_data = resp_checkout.json()["data"]

        order_id = checkout_data["order_id"]
        order_number = checkout_data["order_number"]
        payment_id = checkout_data["payment_id"]
        payable_amount = checkout_data["payable_amount"]

        self.assertEqual(payable_amount, "900.00")
        self.assertTrue(checkout_data["bkash_redirect_url"].startswith("https://tokenized.sandbox.bka.sh/"))

        # Verify Order state in DB
        order = Order.objects.get(id=order_id)
        self.assertEqual(order.order_status, 'PENDING')
        self.assertEqual(order.subtotal_amount, Decimal("1000.00"))
        self.assertEqual(order.discount_amount, Decimal("100.00"))
        self.assertEqual(order.payable_amount, Decimal("900.00"))
        self.assertEqual(order.items.count(), 2)

        # Verify Payment state in DB
        payment = Payment.objects.get(payment_id=payment_id)
        self.assertEqual(payment.status, 'PENDING')
        self.assertEqual(payment.amount, Decimal("900.00"))

        # Step 3: bKash Callback Execution (requires authenticated owner or trusted webhook signature)
        resp_callback = self.client.post(
            "/api/v1/checkout/bkash/callback",
            data=json.dumps({
                "paymentID": payment_id,
                "status": "success"
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.customer_token}",
        )
        self.assertEqual(resp_callback.status_code, 200, f"Callback failed: {resp_callback.content}")
        cb_data = resp_callback.json()["data"]

        self.assertEqual(cb_data["order_status"], "COMPLETED")
        self.assertEqual(cb_data["order_number"], order_number)
        self.assertIsNotNone(cb_data["transaction_id"])
        self.assertEqual(len(cb_data["books_unlocked"]), 2)

        # Step 4: Verify Order & Payment completed in DB
        order.refresh_from_db()
        self.assertEqual(order.order_status, 'COMPLETED')
        self.assertIsNotNone(order.completed_at)

        payment.refresh_from_db()
        self.assertEqual(payment.status, 'SUCCESS')
        self.assertIsNotNone(payment.transaction_id)
        self.assertIsNotNone(payment.verified_at)

        # Step 5: Verify BookEntitlements immediately created & active
        entitlements = BookEntitlement.objects.filter(user=self.customer, status='ACTIVE')
        self.assertEqual(entitlements.count(), 2, "Customer must have active entitlements for both books")
        entitled_ebook_ids = {str(ent.ebook.id) for ent in entitlements}
        self.assertIn(str(self.ebook1.id), entitled_ebook_ids)
        self.assertIn(str(self.ebook2.id), entitled_ebook_ids)

        # Step 6: Verify ReadingProgress initialized
        progress_records = ReadingProgress.objects.filter(user=self.customer)
        self.assertEqual(progress_records.count(), 2)
        for prog in progress_records:
            self.assertEqual(prog.last_read_page, 1)
            self.assertEqual(prog.reading_percentage, Decimal("0.00"))

        # Step 7: Verify Sequential Invoice generated
        invoice = Invoice.objects.filter(order=order).first()
        self.assertIsNotNone(invoice)
        self.assertTrue(invoice.invoice_number.startswith("INV-"))
        self.assertEqual(invoice.total_amount, Decimal("900.00"))

        # Verify Invoice API endpoint
        resp_inv = self.client.get(
            f"/api/v1/orders/{order.id}/invoice",
            HTTP_AUTHORIZATION=f"Bearer {self.customer_token}"
        )
        self.assertEqual(resp_inv.status_code, 200)
        inv_data = resp_inv.json()["data"]
        self.assertEqual(inv_data["invoice_number"], invoice.invoice_number)
        self.assertEqual(inv_data["subtotal_amount"], "1000.00")
        self.assertEqual(inv_data["discount_amount"], "100.00")
        self.assertEqual(inv_data["total_amount"], "900.00")

        # Step 8: Verify TransactionalOutboxEvent emitted
        outbox_event = TransactionalOutboxEvent.objects.filter(
            event_type="ORDER_PURCHASE_COMPLETED",
            payload__order_id=str(order.id)
        ).first()
        self.assertIsNotNone(outbox_event, "TransactionalOutboxEvent must be emitted on purchase")
        self.assertEqual(outbox_event.payload["transaction_id"], payment.transaction_id)
        self.assertEqual(outbox_event.payload["utm_source"], "facebook_ads")

        # Step 9: Verify My Library endpoint displays newly unlocked books
        resp_lib = self.client.get(
            "/api/v1/library",
            HTTP_AUTHORIZATION=f"Bearer {self.customer_token}"
        )
        self.assertEqual(resp_lib.status_code, 200)
        lib_books = resp_lib.json()["data"]
        self.assertEqual(len(lib_books), 2)
        lib_titles = [b["title"] for b in lib_books]
        self.assertIn("মহাবিশ্বের প্রথম তিন মিনিট", lib_titles)
        self.assertIn("কোয়ান্টাম মেকানিক্স ও মহাজাগতিক রহস্য", lib_titles)

    def test_bkash_callback_idempotency(self):
        """
        Test 9: Callback Idempotency - double callback execution with the same paymentID
        returns existing completed state without duplicate entitlements or invoices.
        """
        order, _ = OrderFulfillmentService.create_order(
            user=self.customer,
            ebook_ids=[str(self.ebook1.id)]
        )
        bkash_res = BKashPaymentGateway.create_payment(order)
        payment_id = bkash_res["payment_id"]

        # First execution: Success
        res1 = BKashPaymentGateway.execute_payment(payment_id)
        self.assertEqual(res1["order_status"], "COMPLETED")

        # Second execution with same paymentID: Idempotent return
        res2 = BKashPaymentGateway.execute_payment(payment_id)
        self.assertEqual(res2["order_status"], "COMPLETED")
        self.assertTrue(res2.get("already_executed", False))

        # Ensure exactly 1 invoice was created
        self.assertEqual(Invoice.objects.filter(order=order).count(), 1)
        self.assertEqual(BookEntitlement.objects.filter(user=self.customer, ebook=self.ebook1).count(), 1)

    def test_admin_order_refund_and_entitlement_revocation(self):
        """
        Test 10: Admin order refund revokes library book entitlements and creates Refund record.
        """
        # Order and complete purchase
        order, _ = OrderFulfillmentService.create_order(
            user=self.customer,
            ebook_ids=[str(self.ebook1.id)]
        )
        bkash_res = BKashPaymentGateway.create_payment(order)
        BKashPaymentGateway.execute_payment(bkash_res["payment_id"])

        # Check entitlement is active
        entitlement = BookEntitlement.objects.get(user=self.customer, ebook=self.ebook1)
        self.assertEqual(entitlement.status, "ACTIVE")

        # Admin performs refund
        resp_refund = self.client.post(
            f"/api/v1/admin/orders/{order.id}/refund",
            data=json.dumps({"reason": "Accidental duplicate customer purchase"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
            HTTP_IDEMPOTENCY_KEY=f"idemp_ref_10_{uuid.uuid4().hex[:10]}",
        )
        self.assertEqual(resp_refund.status_code, 200)
        refund_data = resp_refund.json()["data"]
        self.assertEqual(refund_data["status"], "COMPLETED")
        self.assertEqual(refund_data["revoked_entitlements_count"], 1)

        # Verify entitlement is revoked
        entitlement.refresh_from_db()
        self.assertEqual(entitlement.status, "REVOKED")
        self.assertIsNotNone(entitlement.revoked_at)

        # Verify refund record in DB
        refund = Refund.objects.filter(order=order).first()
        self.assertIsNotNone(refund)
        self.assertEqual(refund.amount, order.payable_amount)
        self.assertEqual(refund.approved_by, self.admin_user)

    def test_commerce_admin_dashboard_controls_and_actions(self):
        """
        Test 11: Comprehensive Django Admin Controls, Inlines & Actions Verification
        for [৩. ই-কমার্স ও পেমেন্ট (Commerce & bKash)].
        Verifies:
        - App index (/admin/commerce/) accessibility
        - All 8 model changelists and change views
        - Inlines (OrderItem, Payment, Invoice, Refund, CouponUsage)
        - Actions: approve_orders, reject_orders, refund_orders
        - Actions: approve_payments, reject_payments, refund_payments
        - Actions: activate/deactivate coupons, clear expired reservations
        """
        self.client.force_login(self.admin_user)

        # 1. Verify app index
        resp_index = self.client.get('/admin/commerce/')
        self.assertEqual(resp_index.status_code, 200)

        # 2. Verify all 8 changelists
        models_to_test = [
            'order', 'orderitem', 'payment', 'invoice',
            'refund', 'coupon', 'couponreservation', 'couponusage'
        ]
        for m in models_to_test:
            r = self.client.get(f'/admin/commerce/{m}/')
            self.assertEqual(r.status_code, 200, f"Changelist for {m} failed")

        # 3. Test Order Admin Actions: approve_orders
        pending_order, _ = OrderFulfillmentService.create_order(
            user=self.customer,
            ebook_ids=[str(self.ebook1.id)]
        )
        self.assertEqual(pending_order.order_status, 'PENDING')

        resp_action = self.client.post('/admin/commerce/order/', {
            'action': 'approve_orders',
            '_selected_action': [str(pending_order.id)]
        })
        self.assertEqual(resp_action.status_code, 302)
        pending_order.refresh_from_db()
        self.assertEqual(pending_order.order_status, 'COMPLETED')
        self.assertTrue(BookEntitlement.objects.filter(user=self.customer, ebook=self.ebook1, status='ACTIVE').exists())

        # 4. Test Order Admin Action: refund_orders
        resp_refund_action = self.client.post('/admin/commerce/order/', {
            'action': 'refund_orders',
            '_selected_action': [str(pending_order.id)]
        })
        self.assertEqual(resp_refund_action.status_code, 302)
        pending_order.refresh_from_db()
        self.assertEqual(pending_order.order_status, 'REFUNDED')
        self.assertTrue(BookEntitlement.objects.filter(user=self.customer, ebook=self.ebook1, status='REVOKED').exists())

        # 5. Test Order Admin Action: reject_orders
        order_to_reject, _ = OrderFulfillmentService.create_order(
            user=self.customer,
            ebook_ids=[str(self.ebook2.id)]
        )
        resp_reject_action = self.client.post('/admin/commerce/order/', {
            'action': 'reject_orders',
            '_selected_action': [str(order_to_reject.id)]
        })
        self.assertEqual(resp_reject_action.status_code, 302)
        order_to_reject.refresh_from_db()
        self.assertEqual(order_to_reject.order_status, 'CANCELLED')

        # 6. Test Payment Admin Actions: approve_payments & reject_payments
        new_order, _ = OrderFulfillmentService.create_order(
            user=self.customer,
            ebook_ids=[str(self.ebook1.id)]
        )
        manual_payment = Payment.objects.create(
            order=new_order,
            gateway='manual_bkash',
            payment_id='TEST_MAN_PAY_001',
            transaction_id='MANTRX12345',
            amount=new_order.payable_amount,
            status='PENDING'
        )
        resp_p_app = self.client.post('/admin/commerce/payment/', {
            'action': 'approve_payments',
            '_selected_action': [str(manual_payment.id)]
        })
        self.assertEqual(resp_p_app.status_code, 302)
        manual_payment.refresh_from_db()
        self.assertEqual(manual_payment.status, 'SUCCESS')
        new_order.refresh_from_db()
        self.assertEqual(new_order.order_status, 'COMPLETED')

        # 7. Test Coupon Admin Actions
        test_coupon = Coupon.objects.create(
            code="ADMTEST",
            discount_type="FIXED_AMOUNT",
            discount_value=Decimal("25.00"),
            valid_from=timezone.now() - timedelta(days=1),
            valid_until=timezone.now() + timedelta(days=5),
            is_active=False
        )
        self.client.post('/admin/commerce/coupon/', {
            'action': 'activate_coupons',
            '_selected_action': [str(test_coupon.id)]
        })
        test_coupon.refresh_from_db()
        self.assertTrue(test_coupon.is_active)

        self.client.post('/admin/commerce/coupon/', {
            'action': 'deactivate_coupons',
            '_selected_action': [str(test_coupon.id)]
        })
        test_coupon.refresh_from_db()
        self.assertFalse(test_coupon.is_active)

        # 8. Test CouponReservation clear_expired_reservations
        expired_res = CouponReservation.objects.create(
            coupon=test_coupon,
            user=self.customer,
            reserved_until=timezone.now() - timedelta(minutes=10)
        )
        self.client.post('/admin/commerce/couponreservation/', {
            'action': 'clear_expired_reservations',
            '_selected_action': [str(expired_res.id)]
        })
        self.assertFalse(CouponReservation.objects.filter(id=expired_res.id).exists())

        # 9. Test Change View with all inlines rendering properly
        resp_change = self.client.get(f'/admin/commerce/order/{new_order.id}/change/')
        self.assertEqual(resp_change.status_code, 200)
        self.assertContains(resp_change, "বইয়ের শিরোনাম")
        self.assertContains(resp_change, "গেটওয়ে")

    def test_modified_dashboard_admin_rest_api_endpoints(self):
        """
        Test 12: REST API Endpoints backing the Next.js Modified Dashboard (/dashboard/orders).
        Verifies:
        - GET /api/v1/admin/orders
        - POST /api/v1/admin/orders/{id}/approve
        - POST /api/v1/admin/orders/{id}/cancel
        - GET /api/v1/admin/payments
        - POST /api/v1/admin/payments/{id}/approve
        - POST /api/v1/admin/payments/{id}/reject
        - GET /api/v1/admin/invoices
        - GET /api/v1/admin/coupons
        - POST /api/v1/admin/coupons
        - POST /api/v1/admin/coupons/{id}/toggle
        - DELETE /api/v1/admin/coupons/{id}
        - GET /api/v1/admin/refunds
        - GET /api/v1/admin/coupon-usages
        - GET /api/v1/admin/order-items
        """
        # Create an order
        order, _ = OrderFulfillmentService.create_order(
            user=self.customer,
            ebook_ids=[str(self.ebook1.id)]
        )
        pay = Payment.objects.create(
            order=order,
            gateway='manual_bkash',
            payment_id='PAY_DASH_TEST_01',
            transaction_id='TRXDASH01',
            amount=order.payable_amount,
            status='PENDING',
            raw_gateway_response={"sender_phone": "01712000001"}
        )

        # 1. GET /api/v1/admin/orders
        res_orders = self.client.get('/api/v1/admin/orders', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_orders.status_code, 200)
        orders_data = res_orders.json()["data"]
        self.assertIn("orders", orders_data)
        self.assertIn("counts", orders_data)
        self.assertTrue(len(orders_data["orders"]) >= 1)

        # 2. POST /api/v1/admin/orders/{id}/approve
        res_app = self.client.post(f'/api/v1/admin/orders/{order.id}/approve', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_app.status_code, 200)
        order.refresh_from_db()
        self.assertEqual(order.order_status, 'COMPLETED')

        # 3. GET /api/v1/admin/payments
        res_pay = self.client.get('/api/v1/admin/payments', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_pay.status_code, 200)
        self.assertTrue(len(res_pay.json()["data"]) >= 1)

        # 4. GET /api/v1/admin/invoices
        res_inv = self.client.get('/api/v1/admin/invoices', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_inv.status_code, 200)
        self.assertTrue(len(res_inv.json()["data"]) >= 1)

        # 5. Coupon lifecycle via admin API
        res_coup_create = self.client.post(
            '/api/v1/admin/coupons',
            data=json.dumps({
                "code": "DASHBOARD50",
                "discount_type": "PERCENTAGE",
                "discount_value": "50.00",
                "min_order_amount": "100.00",
                "max_discount_cap": "200.00"
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}"
        )
        self.assertEqual(res_coup_create.status_code, 200)
        created_coupon_id = res_coup_create.json()["data"]["id"]

        # Toggle coupon
        res_toggle = self.client.post(f'/api/v1/admin/coupons/{created_coupon_id}/toggle', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_toggle.status_code, 200)
        self.assertFalse(res_toggle.json()["data"]["is_active"])

        # Delete coupon
        res_del = self.client.delete(f'/api/v1/admin/coupons/{created_coupon_id}', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_del.status_code, 200)

        # 6. GET /api/v1/admin/refunds
        res_ref = self.client.get('/api/v1/admin/refunds', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_ref.status_code, 200)

        # 6a. Options, POST and DELETE refund
        res_ref_opt = self.client.get('/api/v1/admin/refunds/options', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_ref_opt.status_code, 200)
        self.assertIn("orders", res_ref_opt.json()["data"])

        # COMPLETED refunds cannot be deleted; PENDING refunds can be deleted
        res_create_comp_ref = self.client.post(
            '/api/v1/admin/refunds',
            data=json.dumps({
                "order_id": str(order.id),
                "amount": "50.00",
                "reason": "Completed refund immutable check",
                "status": "COMPLETED"
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
            HTTP_IDEMPOTENCY_KEY=f"idemp_comp_ref_{uuid.uuid4().hex[:8]}",
        )
        self.assertEqual(res_create_comp_ref.status_code, 200)
        comp_ref_id = res_create_comp_ref.json()["data"]["id"]
        res_del_comp = self.client.delete(f'/api/v1/admin/refunds/{comp_ref_id}', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_del_comp.status_code, 400)

        res_create_ref = self.client.post(
            '/api/v1/admin/refunds',
            data=json.dumps({
                "order_id": str(order.id),
                "amount": "100.00",
                "reason": "Test refund reason",
                "status": "PENDING"
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
            HTTP_IDEMPOTENCY_KEY=f"idemp_pend_ref_{uuid.uuid4().hex[:8]}",
        )
        self.assertEqual(res_create_ref.status_code, 200)
        created_ref_id = res_create_ref.json()["data"]["id"]

        res_del_ref = self.client.delete(f'/api/v1/admin/refunds/{created_ref_id}', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_del_ref.status_code, 200)

        # 7. GET /api/v1/admin/order-items
        res_items = self.client.get('/api/v1/admin/order-items', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_items.status_code, 200)

        # 7a. Options and POST order item (blocked on COMPLETED order, allowed on PENDING order)
        res_items_opt = self.client.get('/api/v1/admin/order-items/options', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_items_opt.status_code, 200)
        self.assertIn("orders", res_items_opt.json()["data"])
        self.assertIn("ebooks", res_items_opt.json()["data"])

        res_blocked_item = self.client.post(
            '/api/v1/admin/order-items',
            data=json.dumps({
                "order_id": str(order.id),
                "ebook_id": str(self.ebook2.id),
                "unit_price": "600.00",
                "final_price": "550.00"
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}"
        )
        self.assertEqual(res_blocked_item.status_code, 400)

        extra_book = EBook.objects.create(
            title="অতিরিক্ত পরীক্ষার বই",
            slug=f"extra-test-{uuid.uuid4().hex[:6]}",
            category=self.category,
            author=self.author,
            regular_price=Decimal("450.00"),
            status="PUBLISHED",
        )
        pend_order, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(extra_book.id)])
        res_create_item = self.client.post(
            '/api/v1/admin/order-items',
            data=json.dumps({
                "order_id": str(pend_order.id),
                "ebook_id": str(self.ebook2.id),
                "unit_price": "600.00",
                "final_price": "550.00"
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}"
        )
        self.assertEqual(res_create_item.status_code, 200)
        created_item_id = res_create_item.json()["data"]["id"]

        # Delete order item from PENDING order
        res_del_item = self.client.delete(f'/api/v1/admin/order-items/{created_item_id}', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_del_item.status_code, 200)


        # 8. GET /api/v1/admin/coupon-reservations, clear-expired, and single release
        resv = CouponReservation.objects.create(
            coupon=self.coupon_capped,
            user=self.customer,
            reserved_until=timezone.now() - timedelta(minutes=5)
        )
        res_resv = self.client.get('/api/v1/admin/coupon-reservations', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_resv.status_code, 200)
        self.assertTrue(len(res_resv.json()["data"]) >= 1)

        # Clear expired
        res_clear = self.client.post('/api/v1/admin/coupon-reservations/clear-expired', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_clear.status_code, 200)
        self.assertFalse(CouponReservation.objects.filter(id=resv.id).exists())

        # 9. GET /api/v1/admin/coupon-reservations/options and POST /api/v1/admin/coupon-reservations
        res_opt = self.client.get('/api/v1/admin/coupon-reservations/options', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_opt.status_code, 200)
        self.assertIn("coupons", res_opt.json()["data"])
        self.assertIn("users", res_opt.json()["data"])

        res_create_resv = self.client.post(
            '/api/v1/admin/coupon-reservations',
            data=json.dumps({
                "coupon_id": str(self.coupon_capped.id),
                "user_id": str(self.customer.id),
                "duration_minutes": 20
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}"
        )
        self.assertEqual(res_create_resv.status_code, 200)
        self.assertTrue(CouponReservation.objects.filter(coupon=self.coupon_capped, user=self.customer).exists())

        # 10. GET /api/v1/admin/coupon-usages/options and POST /api/v1/admin/coupon-usages
        res_cu_opt = self.client.get('/api/v1/admin/coupon-usages/options', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_cu_opt.status_code, 200)
        self.assertIn("coupons", res_cu_opt.json()["data"])
        self.assertIn("orders", res_cu_opt.json()["data"])

        res_create_cu = self.client.post(
            '/api/v1/admin/coupon-usages',
            data=json.dumps({
                "coupon_id": str(self.coupon_capped.id),
                "order_id": str(order.id),
                "discount_applied_amount": "50.00"
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}"
        )
        self.assertEqual(res_create_cu.status_code, 200)
        created_cu_id = res_create_cu.json()["data"]["id"]

        res_del_cu = self.client.delete(f'/api/v1/admin/coupon-usages/{created_cu_id}', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_del_cu.status_code, 200)

        # 11. GET /api/v1/admin/invoices/options, POST /api/v1/admin/invoices, and DELETE
        res_inv_opt = self.client.get('/api/v1/admin/invoices/options', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_inv_opt.status_code, 200)
        self.assertIn("orders", res_inv_opt.json()["data"])

        # Create new dummy order for invoice creation test
        new_test_order = Order.objects.create(
            order_number=f"ORD-INVTEST-{uuid.uuid4().hex[:6].upper()}",
            user=self.customer,
            subtotal_amount=Decimal("500.00"),
            payable_amount=Decimal("500.00"),
            order_status="COMPLETED"
        )
        res_create_inv = self.client.post(
            '/api/v1/admin/invoices',
            data=json.dumps({
                "order_id": str(new_test_order.id),
                "custom_invoice_number": f"INV-TEST-{uuid.uuid4().hex[:6].upper()}"
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}"
        )
        self.assertEqual(res_create_inv.status_code, 200)
        created_inv_id = res_create_inv.json()["data"]["invoice_id"]

        # Date filter test
        res_inv_today = self.client.get('/api/v1/admin/invoices?date_filter=today', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_inv_today.status_code, 200)

        # ISSUED invoice is immutable (cannot delete -> 400); PENDING_VERIFICATION invoice can be deleted (200)
        res_del_issued = self.client.delete(f'/api/v1/admin/invoices/{created_inv_id}', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_del_issued.status_code, 400)
        self.assertTrue(Invoice.objects.filter(id=created_inv_id).exists())

        pend_inv_order = Order.objects.create(
            order_number=f"ORD-INV-PEND-{uuid.uuid4().hex[:6].upper()}",
            user=self.customer,
            subtotal_amount=Decimal("250.00"),
            payable_amount=Decimal("250.00"),
            order_status="PENDING",
        )
        res_pend_inv = self.client.post(
            '/api/v1/admin/invoices',
            data=json.dumps({"order_id": str(pend_inv_order.id)}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
        )
        self.assertEqual(res_pend_inv.status_code, 200)
        pend_inv_id = res_pend_inv.json()["data"]["invoice_id"]
        res_del_inv = self.client.delete(f'/api/v1/admin/invoices/{pend_inv_id}', HTTP_AUTHORIZATION=f"Bearer {self.admin_token}")
        self.assertEqual(res_del_inv.status_code, 200)
        self.assertFalse(Invoice.objects.filter(id=pend_inv_id).exists())

    def test_enhanced_commerce_admin_parity_and_bugfixes(self):
        """
        Test 13: Verifies all bug fixes and newly added Django-parity admin endpoints:
        - Manual order creation, order options, PATCH status, bulk action, pagination
        - Duplicate invoice raises clean 400 (no TypeError)
        - Payment live bKash query & bulk action
        - Coupon PATCH update, detail usages, bulk activate/deactivate
        - OrderItem duplicate guard (400) & PATCH update with order total sync
        - CouponUsage duplicate guard (400)
        - Refund creation without prior payment + PENDING -> approve/reject
        - CouponReservation +15m extend
        """
        headers = {"HTTP_AUTHORIZATION": f"Bearer {self.admin_token}"}

        # 1. Orders options + Manual order creation (auto_approve=True)
        res_opt = self.client.get("/api/v1/admin/orders/options", **headers)
        self.assertEqual(res_opt.status_code, 200)
        self.assertIn("ebooks", res_opt.json()["data"])

        res_manual = self.client.post(
            "/api/v1/admin/orders",
            data=json.dumps({
                "user_id": str(self.customer.id),
                "ebook_ids": [str(self.ebook1.id)],
                "gateway": "manual_bkash",
                "transaction_id": "MAN999888",
                "sender_phone": "01712000001",
                "auto_approve": True,
            }),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_manual.status_code, 200, res_manual.content)
        manual_order_id = res_manual.json()["data"]["id"]

        # Verify pagination + combo/date filters on /admin/orders
        res_list = self.client.get("/api/v1/admin/orders?page=1&page_size=10&date_filter=today", **headers)
        self.assertEqual(res_list.status_code, 200)
        self.assertIn("pagination", res_list.json()["data"])
        self.assertEqual(res_list.json()["data"]["pagination"]["page"], 1)

        # Orders bulk-action route resolution
        pending_o, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.ebook2.id)])
        res_ord_bulk = self.client.post(
            "/api/v1/admin/orders/bulk-action",
            data=json.dumps({"order_ids": [str(pending_o.id)], "action": "cancel"}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_ord_bulk.status_code, 200)
        pending_o.refresh_from_db()
        self.assertEqual(pending_o.order_status, "CANCELLED")

        # Duplicate invoice on already-invoiced order must return 400 (not 500 TypeError)
        res_dup_inv = self.client.post(
            "/api/v1/admin/invoices",
            data=json.dumps({"order_id": manual_order_id}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_dup_inv.status_code, 400)

        # PATCH order metadata
        res_patch_ord = self.client.patch(
            f"/api/v1/admin/orders/{manual_order_id}",
            data=json.dumps({"utm_source": "whatsapp_support"}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_patch_ord.status_code, 200)

        # Duplicate OrderItem guard returns 400 + PATCH OrderItem works
        res_dup_oi = self.client.post(
            "/api/v1/admin/order-items",
            data=json.dumps({"order_id": manual_order_id, "ebook_id": str(self.ebook1.id)}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_dup_oi.status_code, 400)

        # COMPLETED orders reject OrderItem mutations; PENDING orders allow PATCH OrderItem & recalculate totals
        oi = OrderItem.objects.get(order_id=manual_order_id, ebook=self.ebook1)
        res_patch_comp_oi = self.client.patch(
            f"/api/v1/admin/order-items/{oi.id}",
            data=json.dumps({"unit_price": "400.00", "final_price": "350.00", "recalculate_order": True}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_patch_comp_oi.status_code, 400)

        extra_book2 = EBook.objects.create(
            title="প্যাচ পরীক্ষার বই",
            slug=f"patch-test-{uuid.uuid4().hex[:6]}",
            category=self.category,
            author=self.author,
            regular_price=Decimal("400.00"),
            status="PUBLISHED",
        )
        pend_oi_order, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(extra_book2.id)])
        pend_oi = OrderItem.objects.get(order=pend_oi_order, ebook=extra_book2)
        res_patch_oi = self.client.patch(
            f"/api/v1/admin/order-items/{pend_oi.id}",
            data=json.dumps({"unit_price": "400.00", "final_price": "350.00", "recalculate_order": True}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_patch_oi.status_code, 200)
        pend_oi_order.refresh_from_db()
        self.assertEqual(pend_oi_order.payable_amount, Decimal("350.00"))
        order_obj = Order.objects.get(id=manual_order_id)

        # Payment live query & bulk action
        pay = order_obj.payments.first()
        res_q = self.client.post(f"/api/v1/admin/payments/{pay.payment_id}/query-gateway", **headers)
        self.assertEqual(res_q.status_code, 200)

        # Coupon PATCH + detail usages + bulk action
        res_cp_patch = self.client.patch(
            f"/api/v1/admin/coupons/{self.coupon_capped.id}",
            data=json.dumps({"discount_value": "25.00"}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_cp_patch.status_code, 200)
        res_cp_usages = self.client.get(f"/api/v1/admin/coupons/{self.coupon_capped.id}/usages", **headers)
        self.assertEqual(res_cp_usages.status_code, 200)
        res_cp_bulk = self.client.post(
            "/api/v1/admin/coupons/bulk-action",
            data=json.dumps({"coupon_ids": [str(self.coupon_fixed.id)], "action": "deactivate"}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_cp_bulk.status_code, 200)
        self.coupon_fixed.refresh_from_db()
        self.assertFalse(self.coupon_fixed.is_active)

        # CouponUsage duplicate guard returns 400
        CouponUsage.objects.create(
            coupon=self.coupon_capped,
            user=self.customer,
            order=order_obj,
            discount_applied_amount=Decimal("50.00"),
        )
        res_dup_cu = self.client.post(
            "/api/v1/admin/coupon-usages",
            data=json.dumps({"coupon_id": str(self.coupon_capped.id), "order_id": manual_order_id}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_dup_cu.status_code, 400)

        # Refund without prior payment + PENDING -> approve / reject
        no_pay_order = Order.objects.create(
            order_number=f"ORD-NOPAY-{uuid.uuid4().hex[:6].upper()}",
            user=self.customer,
            subtotal_amount=Decimal("200.00"),
            payable_amount=Decimal("200.00"),
            order_status="COMPLETED",
        )
        res_pend_ref = self.client.post(
            "/api/v1/admin/refunds",
            data=json.dumps({"order_id": str(no_pay_order.id), "amount": "200.00", "status": "PENDING", "reason": "Pending test"}),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"idemp_nopay_{uuid.uuid4().hex[:8]}",
            **headers,
        )
        self.assertEqual(res_pend_ref.status_code, 200)
        pend_ref_id = res_pend_ref.json()["data"]["id"]

        res_app_ref = self.client.post(
            f"/api/v1/admin/refunds/{pend_ref_id}/approve",
            HTTP_IDEMPOTENCY_KEY=f"idemp_nopay_app_{uuid.uuid4().hex[:8]}",
            **headers,
        )
        self.assertEqual(res_app_ref.status_code, 200)
        no_pay_order.refresh_from_db()
        self.assertEqual(no_pay_order.order_status, "REFUNDED")

        # Extend reservation
        resv = CouponReservation.objects.create(
            coupon=self.coupon_capped,
            user=self.customer,
            reserved_until=timezone.now() + timedelta(minutes=5),
        )
        res_ext = self.client.post(
            f"/api/v1/admin/coupon-reservations/{resv.id}/extend",
            data=json.dumps({"minutes": 15}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_ext.status_code, 200)

    def test_financial_summary_accounting_accuracy_and_gateways(self):
        """
        Test 14: Verifies GAAP/IFRS finance accounting fixes:
        - No double-deduction on completed refunds (net_revenue == collected - completed_refunds)
        - PENDING & REJECTED refunds do NOT reduce net_revenue
        - All gateways (bkash, nagad, manual_bkash, manual_nagad, manual_admin, promo_free) reconcile to total_collected
        - Period filters adjust trend_granularity & daily_trend (not hardcoded 14 days)
        - Effective settlement timestamp attribution (completed_at / verified_at)
        - No [:10]/[:8] caps on top_books / top_coupons / recent_refunds & combo_sales included
        """
        headers = {"HTTP_AUTHORIZATION": f"Bearer {self.admin_token}"}
        now = timezone.now()

        # 1. Completed bKash order (400 BDT) + full refund (COMPLETED) -> net contribution 0
        ord_refunded = Order.objects.create(
            order_number="ORD-FIN-REF-01",
            user=self.customer,
            order_status="COMPLETED",
            subtotal_amount=Decimal("400.00"),
            discount_amount=Decimal("0.00"),
            payable_amount=Decimal("400.00"),
            completed_at=now,
        )
        OrderItem.objects.create(order=ord_refunded, ebook=self.ebook1, unit_price=Decimal("400.00"), final_price=Decimal("400.00"))
        pay_bk = Payment.objects.create(
            order=ord_refunded,
            gateway="bkash",
            payment_id="PAY-FIN-BK-01",
            transaction_id="TRXFINBK01",
            amount=Decimal("400.00"),
            status="SUCCESS",
            verified_at=now,
        )
        OrderFulfillmentService.refund_order(str(ord_refunded.id), "Full refund test", self.admin_user)

        # 2. Active manual_nagad order (600 BDT) with PENDING and REJECTED refunds (must NOT deduct)
        ord_nagad = Order.objects.create(
            order_number="ORD-FIN-NGD-02",
            user=self.customer,
            order_status="COMPLETED",
            subtotal_amount=Decimal("600.00"),
            discount_amount=Decimal("50.00"),
            payable_amount=Decimal("550.00"),
            completed_at=now,
        )
        OrderItem.objects.create(order=ord_nagad, ebook=self.ebook2, unit_price=Decimal("600.00"), final_price=Decimal("550.00"))
        pay_ngd = Payment.objects.create(
            order=ord_nagad,
            gateway="manual_nagad",
            payment_id="PAY-FIN-MNGD-02",
            transaction_id="TRXFINMNGD02",
            amount=Decimal("550.00"),
            status="SUCCESS",
            verified_at=now,
        )
        Refund.objects.create(
            order=ord_nagad,
            payment=pay_ngd,
            amount=Decimal("200.00"),
            reason="Pending request",
            status="PENDING",
            gateway_refund_id="REF-PEND-01",
            approved_by=self.admin_user,
        )
        Refund.objects.create(
            order=ord_nagad,
            payment=pay_ngd,
            amount=Decimal("100.00"),
            reason="Rejected request",
            status="REJECTED",
            gateway_refund_id="REF-REJ-01",
            approved_by=self.admin_user,
        )

        # 3. manual_admin order (300 BDT) created 45 days ago but settled TODAY via completed_at/verified_at
        old_dt = now - timedelta(days=45)
        ord_admin = Order.objects.create(
            order_number="ORD-FIN-ADM-03",
            user=self.customer,
            order_status="COMPLETED",
            subtotal_amount=Decimal("300.00"),
            discount_amount=Decimal("0.00"),
            payable_amount=Decimal("300.00"),
            completed_at=now,
        )
        Order.objects.filter(id=ord_admin.id).update(created_at=old_dt)
        pay_admin = Payment.objects.create(
            order=ord_admin,
            gateway="manual_admin",
            payment_id="PAY-FIN-ADM-03",
            transaction_id="TRXFINADM03",
            amount=Decimal("300.00"),
            status="SUCCESS",
            verified_at=now,
        )
        Payment.objects.filter(id=pay_admin.id).update(created_at=old_dt)

        # Verify TODAY summary includes ord_admin (settled today) and has zero refund double-deduction
        res_today = self.client.get("/api/v1/admin/finance/summary?period=today", **headers)
        self.assertEqual(res_today.status_code, 200)
        d_today = res_today.json()["data"]
        k = d_today["kpis"]
        self.assertEqual(Decimal(k["gross_sales"]), Decimal("1300.00"))
        self.assertEqual(Decimal(k["total_discounts"]), Decimal("50.00"))
        self.assertEqual(Decimal(k["net_sales"]), Decimal("1250.00"))
        self.assertEqual(Decimal(k["total_collected"]), Decimal("1250.00"))
        self.assertEqual(Decimal(k["total_refunded"]), Decimal("400.00"))  # excludes PENDING(200) & REJECTED(100)
        self.assertEqual(Decimal(k["net_revenue"]), Decimal("850.00"))  # NOT -150 or 450!
        self.assertEqual(k["pending_refunds_count"], 1)
        self.assertEqual(Decimal(k["pending_refunds_amount"]), Decimal("200.00"))

        # Check daily_trend length for today == 1, week == 7, year == monthly
        self.assertEqual(d_today["trend_granularity"], "daily")
        self.assertEqual(len(d_today["daily_trend"]), 1)

        res_week = self.client.get("/api/v1/admin/finance/summary?period=week", **headers)
        self.assertEqual(len(res_week.json()["data"]["daily_trend"]), 7)

        res_year = self.client.get("/api/v1/admin/finance/summary?period=year", **headers)
        self.assertEqual(res_year.json()["data"]["trend_granularity"], "monthly")

        # Check all gateways reconcile cleanly to total_collected
        gws = {g["gateway_key"]: g for g in d_today["gateways"]}
        self.assertIn("manual_nagad", gws)
        self.assertIn("manual_admin", gws)
        self.assertNotIn("manual", gws)
        gw_sum = sum(Decimal(g["collected_amount"]) for g in d_today["gateways"])
        self.assertEqual(gw_sum, Decimal(k["total_collected"]))

        # Check refunds carry status, gateway_refund_id, and approved_by
        self.assertEqual(len(d_today["recent_refunds"]), 3)
        statuses = {r["status"] for r in d_today["recent_refunds"]}
        self.assertEqual(statuses, {"COMPLETED", "PENDING", "REJECTED"})
        self.assertIn("combo_sales", d_today)
        self.assertIn("gateway_transactions", d_today)
        self.assertIn("settled_orders", d_today)
        self.assertIn("all_coupons", d_today)

    def test_partial_refund_preserves_access_and_marketing_profit_parity(self):
        """
        Test 15: Verifies Django-to-Next.js parity fixes:
        - Partial refund keeps order COMPLETED and BookEntitlement ACTIVE
        - Cumulative refund exceeding payable_amount raises 400
        - Full/final partial refund reaching payable_amount sets REFUNDED & revokes entitlement
        - Finance summary reconciles MarketingCampaign ad spend & combo vs single sales split
        """
        from apps.marketing.models import MarketingCampaign

        headers = {"HTTP_AUTHORIZATION": f"Bearer {self.admin_token}"}
        now = timezone.now()

        # 1. Create completed order (600 BDT) with BookEntitlement ACTIVE and utm_campaign
        order = Order.objects.create(
            order_number="ORD-PART-REF-01",
            user=self.customer,
            order_status="COMPLETED",
            subtotal_amount=Decimal("600.00"),
            discount_amount=Decimal("0.00"),
            payable_amount=Decimal("600.00"),
            utm_source="facebook",
            utm_campaign="winter_finance_test",
            completed_at=now,
        )
        OrderItem.objects.create(
            order=order,
            ebook=self.ebook2,
            unit_price=Decimal("600.00"),
            final_price=Decimal("600.00"),
        )
        Payment.objects.create(
            order=order,
            gateway="bkash",
            payment_id="PAY-PART-BK-01",
            transaction_id="TRXPARTBK01",
            amount=Decimal("600.00"),
            status="SUCCESS",
            raw_gateway_response={"sender_phone": "01711112222"},
            verified_at=now,
        )
        ent = BookEntitlement.objects.create(
            user=self.customer,
            ebook=self.ebook2,
            order=order,
            status="ACTIVE",
        )
        Invoice.objects.create(
            invoice_number="INV-PART-01",
            order=order,
            user=self.customer,
            total_amount=Decimal("600.00"),
        )

        # Seed MarketingCampaign spend for ROAS / Operating Net Profit bridge
        MarketingCampaign.objects.create(
            utm_campaign="winter_finance_test",
            platform="facebook",
            utm_source="facebook",
            utm_medium="cpc",
            daily_ad_spend=Decimal("100.00"),
            recorded_date=timezone.localtime(now).date(),
        )

        # 2. Issue Partial Refund of 200 BDT (< 600)
        res_part = self.client.post(
            "/api/v1/admin/refunds",
            data=json.dumps({
                "order_id": str(order.id),
                "amount": "200.00",
                "reason": "Partial goodwill refund",
                "status": "COMPLETED",
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"idemp_part1_{uuid.uuid4().hex[:8]}",
            **headers,
        )
        self.assertEqual(res_part.status_code, 200, res_part.content)
        self.assertTrue(res_part.json()["data"]["is_partial"])

        order.refresh_from_db()
        ent.refresh_from_db()
        self.assertEqual(order.order_status, "COMPLETED")
        self.assertEqual(ent.status, "ACTIVE")

        # 3. Over-refund guard (existing 200 + new 450 = 650 > 600 -> 400)
        res_over = self.client.post(
            "/api/v1/admin/refunds",
            data=json.dumps({
                "order_id": str(order.id),
                "amount": "450.00",
                "reason": "Over refund",
                "status": "COMPLETED",
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"idemp_over_{uuid.uuid4().hex[:8]}",
            **headers,
        )
        self.assertEqual(res_over.status_code, 400)

        # 4. Verify Finance Summary reflects net_revenue=400, ad_spend=100, gateway_fee=9.00, profit=291.00, invoice & tx
        res_fin = self.client.get("/api/v1/admin/finance/summary?period=today", **headers)
        self.assertEqual(res_fin.status_code, 200)
        fin = res_fin.json()["data"]
        k = fin["kpis"]
        self.assertEqual(Decimal(k["total_collected"]), Decimal("600.00"))
        self.assertEqual(Decimal(k["total_refunded"]), Decimal("200.00"))
        self.assertEqual(Decimal(k["net_revenue"]), Decimal("400.00"))
        self.assertEqual(Decimal(k["total_ad_spend"]), Decimal("100.00"))
        self.assertEqual(Decimal(k["estimated_gateway_fee"]), Decimal("9.00"))
        self.assertEqual(Decimal(k["operating_net_profit"]), Decimal("291.00"))
        self.assertEqual(k["blended_roas"], 4.0)
        self.assertEqual(Decimal(k["single_sales_amount"]), Decimal("600.00"))
        self.assertEqual(fin["gateway_transactions"][0]["sender_phone"], "01711112222")
        self.assertEqual(fin["settled_orders"][0]["invoice_number"], "INV-PART-01")
        self.assertTrue(fin["recent_refunds"][0]["is_partial"])

        # 5. Completing remaining 400 BDT reaches 600 -> marks REFUNDED and revokes entitlement
        res_final = self.client.post(
            "/api/v1/admin/refunds",
            data=json.dumps({
                "order_id": str(order.id),
                "amount": "400.00",
                "reason": "Remaining refund",
                "status": "COMPLETED",
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"idemp_part2_{uuid.uuid4().hex[:8]}",
            **headers,
        )
        self.assertEqual(res_final.status_code, 200)
        self.assertFalse(res_final.json()["data"]["is_partial"])
        order.refresh_from_db()
        ent.refresh_from_db()
        self.assertEqual(order.order_status, "REFUNDED")
        self.assertEqual(ent.status, "REVOKED")

    def test_custom_range_period_comparison_config_royalty_and_exports(self):
        """
        Test 16: Verifies Section 3 Finance features:
        - Custom start_date/end_date range filtering & invalid range 400 validation
        - Previous period comparison (+/- % deltas)
        - Persistent configurable gateway fee rates, VAT (exclusive), & per-author royalty rates with AuditLog
        - Category sales & Author royalty breakdown reconciliation
        - Server-side paginated APIs & UTF-8 BOM CSV exports (/products, /coupons, /refunds, /gateways, /statements)
        """
        from apps.ebooks.models import EBookCombo
        from apps.core_platform.models import AuditLog

        headers = {"HTTP_AUTHORIZATION": f"Bearer {self.admin_token}"}
        now = timezone.now()
        today_local = timezone.localtime(now).date()
        yesterday_local = today_local - timedelta(days=1)
        yesterday_dt = now - timedelta(days=1)

        # Previous period order (yesterday: 200 BDT) -> allows exact comparison test
        ord_prev = Order.objects.create(
            order_number="ORD-PREV-DAY-01",
            user=self.customer,
            order_status="COMPLETED",
            subtotal_amount=Decimal("200.00"),
            discount_amount=Decimal("0.00"),
            payable_amount=Decimal("200.00"),
            completed_at=yesterday_dt,
        )
        OrderItem.objects.create(order=ord_prev, ebook=self.ebook1, unit_price=Decimal("200.00"), final_price=Decimal("200.00"))
        Payment.objects.create(
            order=ord_prev,
            gateway="manual_bkash",
            payment_id="PAY-PREV-01",
            transaction_id="TRXPREV01",
            amount=Decimal("200.00"),
            status="SUCCESS",
            verified_at=yesterday_dt,
        )

        # Current period orders (today: bKash 1000 BDT + Combo 400 BDT)
        combo = EBookCombo.objects.create(
            title="Science Mega Combo",
            slug="science-mega-combo-test",
            regular_price=Decimal("1000.00"),
            combo_price=Decimal("400.00"),
            is_active=True,
        )
        combo.ebooks.add(self.ebook1, self.ebook2)

        ord_cur = Order.objects.create(
            order_number="ORD-CUR-DAY-01",
            user=self.customer,
            order_status="COMPLETED",
            subtotal_amount=Decimal("1000.00"),
            discount_amount=Decimal("0.00"),
            payable_amount=Decimal("1000.00"),
            completed_at=now,
        )
        OrderItem.objects.create(order=ord_cur, ebook=self.ebook2, unit_price=Decimal("1000.00"), final_price=Decimal("1000.00"))
        Payment.objects.create(
            order=ord_cur,
            gateway="bkash",
            payment_id="PAY-CUR-01",
            transaction_id="TRXCUR01",
            amount=Decimal("1000.00"),
            status="SUCCESS",
            verified_at=now,
        )
        Invoice.objects.create(
            invoice_number="INV-CUR-01",
            order=ord_cur,
            user=self.customer,
            total_amount=Decimal("1000.00"),
        )

        # Combo order without invoice -> verifies missing_invoice_count ATTENTION flag in monthly closing
        ord_combo = Order.objects.create(
            order_number="ORD-COMBO-TODAY-01",
            user=self.customer,
            order_status="COMPLETED",
            subtotal_amount=Decimal("1000.00"),
            discount_amount=Decimal("600.00"),
            payable_amount=Decimal("400.00"),
            combo=combo,
            combo_title=combo.title,
            completed_at=now,
        )
        OrderItem.objects.create(order=ord_combo, ebook=self.ebook1, unit_price=Decimal("400.00"), final_price=Decimal("400.00"))
        Payment.objects.create(
            order=ord_combo,
            gateway="manual_nagad",
            payment_id="PAY-COMBO-01",
            transaction_id="TRXCOMBO01",
            amount=Decimal("400.00"),
            status="SUCCESS",
            verified_at=now,
        )

        # 1. Invalid reversed custom range -> 400
        res_bad = self.client.get(
            f"/api/v1/admin/finance/summary?period=custom&start_date={today_local}&end_date={yesterday_local}",
            **headers,
        )
        self.assertEqual(res_bad.status_code, 400)

        # 2. Configure bKash 1.85%, manual_nagad 0%, VAT 5% exclusive, author override 40%
        res_cfg = self.client.post(
            "/api/v1/admin/finance/config",
            data=json.dumps({
                "gateway_fee_rates": {"bkash": 1.85, "manual_nagad": 0.0},
                "default_author_royalty_rate": 25.0,
                "author_royalty_overrides": {str(self.author.id): 40.0},
                "vat_rate": 5.0,
                "vat_mode": "exclusive",
            }),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_cfg.status_code, 200)
        self.assertTrue(AuditLog.objects.filter(resource_id="finance_accounting_config").exists())

        # 3. Query custom range == today only -> total_collected 1400 vs prev 200 (+600%)
        res_sum = self.client.get(
            f"/api/v1/admin/finance/summary?period=custom&start_date={today_local}&end_date={today_local}",
            **headers,
        )
        self.assertEqual(res_sum.status_code, 200)
        sd = res_sum.json()["data"]
        self.assertEqual(sd["period"], "custom")
        k = sd["kpis"]
        self.assertEqual(Decimal(k["total_collected"]), Decimal("1400.00"))
        # Gateway fee = 1000 * 1.85% + 400 * 0% = 18.50
        self.assertEqual(Decimal(k["estimated_gateway_fee"]), Decimal("18.50"))
        # Exclusive 5% VAT on 1400 = 70.00
        self.assertEqual(Decimal(k["vat_amount"]), Decimal("70.00"))
        self.assertEqual(Decimal(k["operating_net_profit"]), Decimal("1311.50"))
        # Comparison vs yesterday (200 BDT) -> +600.0%
        self.assertTrue(sd["comparison"]["enabled"])
        self.assertEqual(sd["comparison"]["deltas"]["total_collected"]["delta_pct"], 600.0)

        # Category & Author royalty breakdown (1400 product revenue * 40% author override = 560.00)
        self.assertEqual(len(sd["category_sales"]), 1)
        self.assertEqual(sd["author_royalties"][0]["royalty_rate"], 40.0)
        self.assertEqual(Decimal(sd["author_royalties"][0]["royalty_payable"]), Decimal("560.00"))
        self.assertEqual(Decimal(sd["author_royalties"][0]["platform_share"]), Decimal("840.00"))

        # Monthly closing statement flags 1 missing invoice out of 2 settled orders
        mc = sd["monthly_closing_statements"][0]
        self.assertEqual(mc["invoiced_orders_count"], 1)
        self.assertEqual(mc["missing_invoice_count"], 1)
        self.assertEqual(mc["reconciliation_status"], "ATTENTION")

        # Verify invoice endpoint accepts order_number as well as UUID without 500 ValidationError
        res_inv_by_num = self.client.get(f"/api/v1/orders/{ord_cur.order_number}/invoice", **headers)
        self.assertEqual(res_inv_by_num.status_code, 200)
        self.assertEqual(res_inv_by_num.json()["data"]["invoice_number"], "INV-CUR-01")

        # 4. Paginated APIs & UTF-8 BOM CSV exports
        for ep in (
            "/api/v1/admin/finance/products?mode=authors&page=1&page_size=10",
            "/api/v1/admin/finance/products?mode=categories&page=1&page_size=10",
            "/api/v1/admin/finance/coupons?view=all&page=1&page_size=10",
            "/api/v1/admin/finance/refunds?page=1&page_size=10",
            "/api/v1/admin/finance/gateways?page=1&page_size=10",
            "/api/v1/admin/finance/statements?view=monthly_closing&page=1&page_size=10",
        ):
            r_json = self.client.get(ep, **headers)
            self.assertEqual(r_json.status_code, 200, ep)
            r_csv = self.client.get(f"{ep}&export=csv", **headers)
            self.assertEqual(r_csv.status_code, 200, ep)
            self.assertIn("text/csv", r_csv["Content-Type"])
            self.assertTrue(r_csv.content.decode("utf-8").startswith("\ufeff"))

    def test_failed_and_pending_payment_recovery_workflow(self):
        """
        Test 17: Verifies real-time pending queue + FAILED payment recovery endpoint:
        - Live bKash query path checks status gracefully without falsely fulfilling Initiated
        - force_manual_approve=True recovers FAILED payment -> SUCCESS, COMPLETED order, Invoice & ACTIVE BookEntitlement
        """
        headers = {"HTTP_AUTHORIZATION": f"Bearer {self.admin_token}"}
        failed_order = Order.objects.create(
            order_number="ORD-FAIL-REC-01",
            user=self.customer,
            order_status="FAILED",
            subtotal_amount=Decimal("400.00"),
            discount_amount=Decimal("0.00"),
            payable_amount=Decimal("400.00"),
        )
        OrderItem.objects.create(order=failed_order, ebook=self.ebook1, unit_price=Decimal("400.00"), final_price=Decimal("400.00"))
        failed_pay = Payment.objects.create(
            order=failed_order,
            gateway="bkash",
            payment_id="PAY-FAIL-BK-01",
            amount=Decimal("400.00"),
            status="FAILED",
        )

        # Verify failed count & pending_recovery_queue appear in finance summary
        res_fin = self.client.get("/api/v1/admin/finance/summary?period=today", **headers)
        self.assertEqual(res_fin.status_code, 200)
        fd = res_fin.json()["data"]
        self.assertEqual(fd["kpis"]["failed_payments_count"], 1)
        self.assertTrue(any(q["payment_id"] == "PAY-FAIL-BK-01" for q in fd["pending_recovery_queue"]))

        # 1. Live gateway query without force_manual returns recovered=False in sandbox Initiated state
        res_live = self.client.post(
            f"/api/v1/admin/payments/{failed_pay.payment_id}/recover",
            data=json.dumps({"force_manual_approve": False}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_live.status_code, 200)
        self.assertFalse(res_live.json()["data"]["recovered"])

        # 2. Force manual recovery with verified TrxID fulfills order & unlocks ebook
        res_rec = self.client.post(
            f"/api/v1/admin/payments/{failed_pay.payment_id}/recover",
            data=json.dumps({"transaction_id": "TRXRECOV991", "force_manual_approve": True}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(res_rec.status_code, 200)
        self.assertTrue(res_rec.json()["data"]["recovered"])
        failed_pay.refresh_from_db()
        failed_order.refresh_from_db()
        self.assertEqual(failed_pay.status, "SUCCESS")
        self.assertEqual(failed_pay.transaction_id, "TRXRECOV991")
        self.assertEqual(failed_order.order_status, "COMPLETED")
        self.assertTrue(BookEntitlement.objects.filter(user=self.customer, ebook=self.ebook1, status="ACTIVE").exists())
        self.assertTrue(Invoice.objects.filter(order=failed_order).exists())


class ReferralCommissionPhase2TestCase(TestCase):
    """
    Phase 2 verification suite:
    - DISCOUNTED_PRICE commission basis (1000 - 100 = 900 -> 10% = 90.00)
    - Scoped coupons (applicable_ebooks)
    - Self-referral blocking
    - Idempotent single commission per order
    - 30-day referral tracking & priority conflict resolution
    - 7-day cooling-off auto-maturation
    - Refund reversal & immutable paid clawback ledger
    """

    def setUp(self):
        self.cat = EBookCategory.objects.create(name="Test Cat", slug="test-cat-p2")
        self.author = EBookAuthor.objects.create(name="Test Author", slug="test-auth-p2")
        self.admin = User.objects.create_user(
            email="admin_p2@porasuna.com",
            phone="+8801711000901",
            password="pass",
            is_staff=True,
            is_superuser=True,
        )
        self.teacher_user = User.objects.create_user(
            email="teacher_p2@porasuna.com",
            phone="+8801711000902",
            password="pass",
        )
        self.student_user = User.objects.create_user(
            email="student_p2@porasuna.com",
            phone="+8801711000903",
            password="pass",
        )
        self.ebook_1000 = EBook.objects.create(
            title="গণিত মাস্টার",
            slug="math-master-p2",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("1000.00"),
            status="PUBLISHED",
        )
        self.ebook_other = EBook.objects.create(
            title="বাংলা গাইড",
            slug="bangla-guide-p2",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("500.00"),
            status="PUBLISHED",
        )
        self.partner_teacher = ReferralPartner.objects.create(
            partner_code="teacher01",
            user=self.teacher_user,
            display_name="মুন্না স্যার",
            partner_type="TEACHER",
            phone="+8801711000902",
            email="teacher_p2@porasuna.com",
            default_commission_type="PERCENTAGE",
            default_commission_rate=Decimal("10.00"),
            status="ACTIVE",
        )
        self.partner_youtuber = ReferralPartner.objects.create(
            partner_code="youtube01",
            user=None,
            display_name="External YouTuber",
            partner_type="YOUTUBER",
            default_commission_type="PERCENTAGE",
            default_commission_rate=Decimal("15.00"),
            status="ACTIVE",
        )
        now = timezone.now()
        self.coupon_teacher10 = Coupon.objects.create(
            code="TEACHER10",
            partner=self.partner_teacher,
            discount_type="PERCENTAGE",
            discount_value=Decimal("10.00"),
            commission_type="PERCENTAGE",
            commission_rate=Decimal("10.00"),
            commission_basis="DISCOUNTED_PRICE",
            commission_enabled=True,
            allow_self_referral=False,
            valid_from=now - timedelta(days=1),
            valid_until=now + timedelta(days=30),
            usage_limit_per_user=5,
            is_active=True,
        )

    def test_discounted_price_commission_calculation_and_idempotency(self):
        from apps.commerce.models import CommissionRecord
        from apps.commerce.commission_services import CommissionService
        from apps.commerce.services import OrderFulfillmentService

        order, _ = OrderFulfillmentService.create_order(
            user=self.student_user,
            ebook_ids=[str(self.ebook_1000.id)],
            coupon_code="TEACHER10",
        )
        self.assertEqual(order.subtotal_amount, Decimal("1000.00"))
        self.assertEqual(order.discount_amount, Decimal("100.00"))
        self.assertEqual(order.payable_amount, Decimal("900.00"))
        self.assertEqual(order.referral_partner, self.partner_teacher)
        self.assertEqual(order.attribution_source, "COUPON")

        pay = Payment.objects.create(
            order=order,
            gateway="bkash",
            payment_id="PAY_P2_001",
            amount=order.payable_amount,
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(pay, "TRX_P2_001", {"status": "Completed"})

        rec = CommissionRecord.objects.get(order=order)
        self.assertEqual(rec.calculation_basis, "DISCOUNTED_PRICE")
        self.assertEqual(rec.commission_amount, Decimal("90.00"))
        self.assertEqual(rec.status, "PENDING")
        self.assertIsNotNone(rec.cooling_off_until)

        # Calling record_for_order again must NOT create a duplicate commission
        rec2 = CommissionService.record_for_order(order)
        self.assertEqual(rec.id, rec2.id)
        self.assertEqual(CommissionRecord.objects.filter(order=order).count(), 1)

    def test_self_referral_blocks_commission(self):
        from apps.commerce.models import CommissionRecord
        from apps.commerce.services import OrderFulfillmentService

        order, _ = OrderFulfillmentService.create_order(
            user=self.teacher_user,
            ebook_ids=[str(self.ebook_1000.id)],
            coupon_code="TEACHER10",
        )
        pay = Payment.objects.create(
            order=order,
            gateway="bkash",
            payment_id="PAY_P2_SELF",
            amount=order.payable_amount,
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(pay, "TRX_P2_SELF", {"status": "Completed"})
        self.assertFalse(CommissionRecord.objects.filter(order=order).exists())

    def test_scoped_coupon_rejects_non_matching_ebook(self):
        from apps.commerce.services import CouponService
        from apps.core_platform.exceptions import PorasunaException

        self.coupon_teacher10.applicable_ebooks.add(self.ebook_1000)
        with self.assertRaises(PorasunaException) as ctx:
            CouponService.validate_and_reserve_coupon(
                code="TEACHER10",
                user=self.student_user,
                order_amount=Decimal("500.00"),
                ebook_ids=[str(self.ebook_other.id)],
            )
        self.assertEqual(ctx.exception.code, "COUPON_SCOPE_MISMATCH")

    def test_referral_tracking_30_day_window_and_coupon_priority(self):
        from apps.commerce.commission_services import ReferralService
        from apps.commerce.services import OrderFulfillmentService

        click = ReferralService.track_click(
            partner_code="youtube01",
            landing_path="/ebooks",
            ip_address="103.10.10.5",
            user_agent="TestBrowser",
        )
        attr = ReferralService.bind_visitor_to_user(
            user=self.student_user,
            visitor_token=click["visitor_token"],
        )
        self.assertIsNotNone(attr)
        self.assertEqual(attr.partner, self.partner_youtuber)

        # Without coupon, order attributes to YouTuber (USER_ATTRIBUTION)
        order1, _ = OrderFulfillmentService.create_order(
            user=self.student_user,
            ebook_ids=[str(self.ebook_other.id)],
        )
        self.assertEqual(order1.referral_partner, self.partner_youtuber)
        self.assertEqual(order1.attribution_source, "USER_ATTRIBUTION")

        # With TEACHER10 coupon, Coupon Owner overrides Referral Link attribution
        order2, _ = OrderFulfillmentService.create_order(
            user=self.student_user,
            ebook_ids=[str(self.ebook_1000.id)],
            coupon_code="TEACHER10",
            visitor_token=click["visitor_token"],
        )
        self.assertEqual(order2.referral_partner, self.partner_teacher)
        self.assertEqual(order2.attribution_source, "COUPON")

    def test_cooling_off_maturation_and_refund_clawback(self):
        from apps.commerce.models import CommissionRecord, CommissionAdjustment
        from apps.commerce.commission_services import CommissionService
        from apps.commerce.services import OrderFulfillmentService

        order, _ = OrderFulfillmentService.create_order(
            user=self.student_user,
            ebook_ids=[str(self.ebook_1000.id)],
            coupon_code="TEACHER10",
        )
        pay = Payment.objects.create(
            order=order,
            gateway="bkash",
            payment_id="PAY_P2_CLAW",
            amount=order.payable_amount,
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(pay, "TRX_P2_CLAW", {"status": "Completed"})
        rec = CommissionRecord.objects.get(order=order)

        # Before 7 days: stays PENDING
        self.assertEqual(CommissionService.mature_pending_commissions(), 0)

        # After 7 days: auto-matures to APPROVED
        CommissionRecord.objects.filter(id=rec.id).update(cooling_off_until=timezone.now() - timedelta(hours=1))
        self.assertEqual(CommissionService.mature_pending_commissions(), 1)
        rec.refresh_from_db()
        self.assertEqual(rec.status, "APPROVED")

        # Simulate PAID status, then refund order -> must reverse + append negative ledger adjustment
        rec.status = "PAID"
        rec.save(update_fields=["status"])
        OrderFulfillmentService.refund_order(str(order.id), "Customer requested refund", self.admin)
        rec.refresh_from_db()
        self.assertEqual(rec.status, "REVERSED")
        self.assertTrue(
            CommissionAdjustment.objects.filter(
                commission_record=rec,
                adjustment_type="REFUND_CLAWBACK",
                amount_delta=Decimal("-90.00"),
            ).exists()
        )

    def test_partner_rbac_isolation_payout_and_csv_export(self):
        from apps.commerce.models import CommissionRecord
        from apps.commerce.services import OrderFulfillmentService
        from apps.core_platform.models import AuditLog

        # Create order with TEACHER10 and fulfill
        order, _ = OrderFulfillmentService.create_order(
            user=self.student_user,
            ebook_ids=[str(self.ebook_1000.id)],
            coupon_code="TEACHER10",
        )
        pay = Payment.objects.create(
            order=order,
            gateway="bkash",
            payment_id="PAY_P4_RBAC",
            amount=order.payable_amount,
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(pay, "TRX_P4_RBAC", {"status": "Completed"})
        rec = CommissionRecord.objects.get(order=order)

        client = Client()

        # 1. Public /referrals/track sets 30-day cookies
        tr = client.post(
            "/api/v1/referrals/track",
            data=json.dumps({"partner_code": "teacher01", "landing_path": "/ebooks"}),
            content_type="application/json",
        )
        self.assertEqual(tr.status_code, 200)
        self.assertIn("porasuna_ref", tr.cookies)
        self.assertEqual(tr.cookies["porasuna_ref"].value, "teacher01")

        # 2. Student (non-partner) cannot access /partner/commissions (403)
        student_token = AuthService.login(
            identifier=self.student_user.email,
            password="pass",
            fingerprint="fp_stud_p4",
        )["access_token"]
        res_stud = client.get("/api/v1/partner/commissions", HTTP_AUTHORIZATION=f"Bearer {student_token}")
        self.assertEqual(res_stud.status_code, 403)

        # 3. Teacher partner sees own commission with customer PII masked
        teacher_token = AuthService.login(
            identifier=self.teacher_user.email,
            password="pass",
            fingerprint="fp_teach_p4",
        )["access_token"]
        res_ov = client.get("/api/v1/partner/overview", HTTP_AUTHORIZATION=f"Bearer {teacher_token}")
        self.assertEqual(res_ov.status_code, 200)
        self.assertTrue(res_ov.json()["data"]["is_partner"])

        res_comm = client.get("/api/v1/partner/commissions", HTTP_AUTHORIZATION=f"Bearer {teacher_token}")
        self.assertEqual(res_comm.status_code, 200)
        comm_rows = res_comm.json()["data"]
        self.assertEqual(len(comm_rows), 1)
        self.assertNotIn("student_p2@porasuna.com", json.dumps(comm_rows))
        self.assertNotIn("+8801711000903", json.dumps(comm_rows))

        # 4. Admin approves commission -> AuditLog recorded -> Settle payout -> CSV export
        admin_token = AuthService.login(
            identifier=self.admin.email,
            password="pass",
            fingerprint="fp_adm_p4",
        )["access_token"]
        res_adj = client.post(
            f"/api/v1/admin/commissions/{rec.id}/adjust",
            data=json.dumps({
                "adjustment_type": "STATUS_CHANGE",
                "amount_delta": 0,
                "new_status": "APPROVED",
                "reason": "Manual approval for test",
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {admin_token}",
        )
        self.assertEqual(res_adj.status_code, 200)
        self.assertTrue(AuditLog.objects.filter(resource_type="CommissionRecord", resource_id=str(rec.id)).exists())

        res_settle = client.post(
            "/api/v1/admin/payouts/settle",
            data=json.dumps({
                "partner_id": str(self.partner_teacher.id),
                "payment_method": "BKASH",
                "transaction_reference": "BK_TEST_01",
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {admin_token}",
            HTTP_IDEMPOTENCY_KEY=f"idemp_settle_{uuid.uuid4().hex[:8]}",
        )
        self.assertEqual(res_settle.status_code, 200)
        rec.refresh_from_db()
        self.assertEqual(rec.status, "PAID")

        res_csv = client.get(
            "/api/v1/admin/reports/commissions/export?report_type=commissions",
            HTTP_AUTHORIZATION=f"Bearer {admin_token}",
        )
        self.assertEqual(res_csv.status_code, 200)
        self.assertIn("TEACHER10", res_csv.content.decode("utf-8-sig"))

    def test_paid_clawback_deduction_and_unpaid_reversal_isolation(self):
        """
        Audit regression test:
        - Order 1: PAID ৳90, then refunded -> creates -৳90 clawback debt (previous_status='PAID')
        - Order 2: PENDING ৳50, refunded -> unpaid reversal must NOT add debt against Order 3
        - Order 3: APPROVED ৳150 -> payout settlement must net 150 - 90 = ৳60.00!
        """
        from apps.commerce.models import CommissionRecord, PartnerPayout
        from apps.commerce.services import OrderFulfillmentService

        ebook_500 = self.ebook_other
        # Order 1: 1000 - 100 = 900 -> 10% = 90.00 (PAID then refunded)
        o1, _ = OrderFulfillmentService.create_order(
            user=self.student_user, ebook_ids=[str(self.ebook_1000.id)], coupon_code="TEACHER10"
        )
        p1 = Payment.objects.create(order=o1, gateway="bkash", payment_id="PAY_AUD_1", amount=o1.payable_amount, status="PENDING")
        OrderFulfillmentService.fulfill_order(p1, "TRX_AUD_1", {"status": "Completed"})
        r1 = CommissionRecord.objects.get(order=o1)
        r1.status = "APPROVED"
        r1.save(update_fields=["status"])

        client = Client()
        admin_token = AuthService.login(identifier=self.admin.email, password="pass", fingerprint="fp_aud")["access_token"]
        settle1 = client.post(
            "/api/v1/admin/payouts/settle",
            data=json.dumps({"partner_id": str(self.partner_teacher.id)}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {admin_token}",
            HTTP_IDEMPOTENCY_KEY=f"idemp_s1_{uuid.uuid4().hex[:8]}",
        )
        self.assertEqual(settle1.status_code, 200)
        self.assertEqual(settle1.json()["data"]["total_amount"], 90.0)

        # Refund Order 1 after it was PAID
        OrderFulfillmentService.refund_order(str(o1.id), "Late refund after payout", self.admin)

        # Order 2: UNPAID PENDING ৳50 -> refunded (should NOT deduct from Order 3)
        o2, _ = OrderFulfillmentService.create_order(
            user=self.student_user, ebook_ids=[str(ebook_500.id)], coupon_code="TEACHER10"
        )
        p2 = Payment.objects.create(order=o2, gateway="bkash", payment_id="PAY_AUD_2", amount=o2.payable_amount, status="PENDING")
        OrderFulfillmentService.fulfill_order(p2, "TRX_AUD_2", {"status": "Completed"})
        OrderFulfillmentService.refund_order(str(o2.id), "Refund unpaid order", self.admin)

        # Order 3: new APPROVED ৳150 order (1500 BDT)
        ebook_1500 = EBook.objects.create(
            title="পদার্থ গাইড", slug="physics-aud", category=self.cat, author=self.author,
            regular_price=Decimal("1666.67"), status="PUBLISHED"
        )
        # 1666.67 - 10% (166.67) = 1500.00 -> 10% = 150.00
        o3, _ = OrderFulfillmentService.create_order(
            user=self.student_user, ebook_ids=[str(ebook_1500.id)], coupon_code="TEACHER10"
        )
        p3 = Payment.objects.create(order=o3, gateway="bkash", payment_id="PAY_AUD_3", amount=o3.payable_amount, status="PENDING")
        OrderFulfillmentService.fulfill_order(p3, "TRX_AUD_3", {"status": "Completed"})
        r3 = CommissionRecord.objects.get(order=o3)
        r3.status = "APPROVED"
        r3.save(update_fields=["status"])

        settle2 = client.post(
            "/api/v1/admin/payouts/settle",
            data=json.dumps({"partner_id": str(self.partner_teacher.id)}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {admin_token}",
            HTTP_IDEMPOTENCY_KEY=f"idemp_s2_{uuid.uuid4().hex[:8]}",
        )
        self.assertEqual(settle2.status_code, 200)
        # 150.00 - 90.00 (Order 1 paid clawback) = 60.00 (Order 2 unpaid reversal ignored)
        self.assertEqual(settle2.json()["data"]["total_amount"], 60.0)
        self.assertEqual(PartnerPayout.objects.filter(partner=self.partner_teacher, status="PAID").count(), 2)











class ManualPaymentHistoricalAccountingTestCase(TestCase):
    """
    Comprehensive backend verification suite for Manual bKash & Nagad System:
    - Separation of Official Support Contact 01570263959 from receiving account numbers
    - Multi-period historical receiving number lifecycle & reactivation
    - Snapshot immutability across active receiving number changes
    - Server-side validation of disabled methods, invalid phones/TrxIDs, and duplicates
    - Receiving-number-wise collection accounting (approved/pending/rejected/refunded/net)
    - Daily/weekly/monthly & custom date range filtering, drill-down transactions, CSV & native XLSX export
    - Idempotent admin approval and audited rejection workflows
    """

    def setUp(self):
        cache.clear()
        self.client = Client()
        self.customer_role, _ = Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "গ্রাহক"})
        self.admin_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "অ্যাডমিন"})

        self.admin = User.objects.create_user(
            email="manual_admin@porasuna.com",
            phone="+8801710000101",
            password="StrongPass@2026!",
            first_name="Admin",
            last_name="Auditor",
            is_staff=True,
            is_superuser=True,
        )
        UserRole.objects.get_or_create(user=self.admin, role=self.admin_role)

        self.student = User.objects.create_user(
            email="manual_student@porasuna.com",
            phone="+8801710000202",
            password="StrongPass@2026!",
            first_name="Rafiq",
            last_name="Student",
        )
        UserRole.objects.get_or_create(user=self.student, role=self.customer_role)

        self.admin_token = AuthService.login(
            identifier=self.admin.email,
            password="StrongPass@2026!",
            fingerprint="fp_man_admin",
        )["access_token"]
        self.student_token = AuthService.login(
            identifier=self.student.email,
            password="StrongPass@2026!",
            fingerprint="fp_man_student",
        )["access_token"]
        self.admin_headers = {"HTTP_AUTHORIZATION": f"Bearer {self.admin_token}"}
        self.student_headers = {"HTTP_AUTHORIZATION": f"Bearer {self.student_token}"}

        self.cat = EBookCategory.objects.create(name="Manual Cat", slug="manual-cat-test")
        self.author = EBookAuthor.objects.create(name="Manual Author", slug="manual-auth-test")
        self.book_500 = EBook.objects.create(
            title="হিসাববিজ্ঞান গাইড",
            slug="accounting-guide-manual",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("500.00"),
            status="PUBLISHED",
        )
        self.book_300 = EBook.objects.create(
            title="ইংরেজি গ্রামার",
            slug="english-grammar-manual",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("300.00"),
            status="PUBLISHED",
        )
        self.book_500_b = EBook.objects.create(
            title="উচ্চতর গণিত",
            slug="higher-math-manual",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("500.00"),
            status="PUBLISHED",
        )
        self.book_300_b = EBook.objects.create(
            title="সাধারণ বিজ্ঞান",
            slug="general-science-manual",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("300.00"),
            status="PUBLISHED",
        )

    def _add_book_and_submit_manual(self, method: str, sender_phone: str, trx_id: str, ebook=None):
        target_book = ebook or self.book_500
        CartService.clear_cart(self.student)
        CartService.add_item(self.student, str(target_book.id))
        headers = dict(self.student_headers)
        headers["HTTP_IDEMPOTENCY_KEY"] = f"idemp_man_{uuid.uuid4().hex[:12]}"
        return self.client.post(
            "/api/v1/checkout/manual",
            data=json.dumps({
                "payment_method": method,
                "sender_phone": sender_phone,
                "transaction_id": trx_id,
            }),
            content_type="application/json",
            **headers,
        )

    def test_support_number_isolation_and_public_config(self):
        # 1. Support helpline 01570263959 MUST be rejected if an admin attempts to store it as receiving number
        res_bad = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({
                "method": "BKASH",
                "account_number": "01570263959",
                "account_type": "personal",
            }),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(res_bad.status_code, 400)
        self.assertEqual(res_bad.json()["error"]["code"], "SUPPORT_NUMBER_CANNOT_BE_RECEIVING_ACCOUNT")

        # 2. Configuring via PlatformSetting must also reject 01570263959
        res_cms_bad = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "payment_gateways_config",
                "value": {
                    "bkash_enabled": True,
                    "nagad_enabled": True,
                    "manual_enabled": True,
                    "manual_bkash_enabled": True,
                    "manual_nagad_enabled": True,
                    "bkash_account_number": "01570263959",
                    "nagad_account_number": "01811112222",
                    "default_method": "bkash",
                },
                "is_public": True,
            }),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(res_cms_bad.status_code, 400)

        # 3. Public settings must reflect real configured numbers AND permanently expose support contact 01570263959
        self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "BKASH", "account_number": "01711111111", "label": "Primary bKash"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "NAGAD", "account_number": "01622222222", "label": "Primary Nagad"}),
            content_type="application/json",
            **self.admin_headers,
        )

        pub = self.client.get("/api/v1/public/settings")
        self.assertEqual(pub.status_code, 200)
        pg = pub.json()["data"]["payment_gateways_config"]
        self.assertEqual(pg["bkash_account_number"], "01711111111")
        self.assertEqual(pg["nagad_account_number"], "01622222222")
        self.assertEqual(pg["support_contact_number"], "01570263959")
        self.assertTrue(pg["manual_bkash_enabled"])
        self.assertTrue(pg["manual_nagad_enabled"])
        self.assertNotEqual(pg["bkash_account_number"], pg["support_contact_number"])
        self.assertNotEqual(pg["nagad_account_number"], pg["support_contact_number"])

    def test_historical_number_snapshots_accounting_exports_and_lifecycle(self):
        from apps.commerce.models import PaymentReceivingAccount, PaymentReceivingAccountPeriod
        from apps.core_platform.models import AuditLog
        import io
        import zipfile
        import xml.etree.ElementTree as ET

        # Setup bKash #1 (01711111111) & Nagad #1 (01611111111)
        r_bk1 = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "BKASH", "account_number": "+880 1711-111111", "label": "bKash Phase 1"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_bk1.status_code, 200)
        bk1_id = r_bk1.json()["data"]["account"]["id"]
        self.assertEqual(r_bk1.json()["data"]["account"]["account_number"], "01711111111")

        r_ng1 = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "NAGAD", "account_number": "01611111111", "label": "Nagad Phase 1"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_ng1.status_code, 200)
        ng1_id = r_ng1.json()["data"]["account"]["id"]

        # Submit 2 payments to bKash #1 (500 + 300), approve first, reject second
        sub1 = self._add_book_and_submit_manual("manual_bkash", "+8801911000001", "BKASH1TRX01", self.book_500)
        self.assertEqual(sub1.status_code, 200, sub1.content.decode("utf-8"))
        self.assertEqual(sub1.json()["data"]["receiving_account_number"], "01711111111")
        pay1_id = sub1.json()["data"]["payment_id"]

        sub2 = self._add_book_and_submit_manual("manual_bkash", "01911000002", "BKASH1TRX02", self.book_300)
        self.assertEqual(sub2.status_code, 200, sub2.content.decode("utf-8"))
        pay2_id = sub2.json()["data"]["payment_id"]

        # Reject duplicate TrxID (case/whitespace insensitive)
        dup = self._add_book_and_submit_manual("manual_bkash", "01911000002", " bkash1trx02 ", self.book_300)
        self.assertEqual(dup.status_code, 400)
        self.assertEqual(dup.json()["error"]["code"], "DUPLICATE_TRANSACTION_ID")

        # Approve pay1 & verify idempotency on replay
        ap1 = self.client.post(f"/api/v1/admin/payments/{pay1_id}/approve", **self.admin_headers)
        self.assertEqual(ap1.status_code, 200)
        ap1_dup = self.client.post(f"/api/v1/admin/payments/{pay1_id}/approve", **self.admin_headers)
        self.assertEqual(ap1_dup.status_code, 200)
        self.assertTrue(ap1_dup.json()["data"].get("idempotent_replay"))

        # Reject pay2 with custom reason
        rej2 = self.client.post(
            f"/api/v1/admin/payments/{pay2_id}/reject",
            data=json.dumps({"reason": "Fake TrxID submitted"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(rej2.status_code, 200)

        # Submit Nagad #1 (500) and approve -> then switch bKash to #2 (01822222222) and Nagad to #2 (01933333333)
        sub_ng1 = self._add_book_and_submit_manual("manual_nagad", "01755000001", "NAGAD1TRX01", self.book_500_b)
        self.assertEqual(sub_ng1.status_code, 200)
        ng1_pay_id = sub_ng1.json()["data"]["payment_id"]
        self.client.post(f"/api/v1/admin/payments/{ng1_pay_id}/approve", **self.admin_headers)

        r_bk2 = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "BKASH", "account_number": "01822222222", "reason": "Daily limit reached"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_bk2.status_code, 200)
        bk2_id = r_bk2.json()["data"]["account"]["id"]

        r_ng2 = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "NAGAD", "account_number": "01933333333"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_ng2.status_code, 200)

        # Verify historical bKash #1 is deactivated and preserved (never deleted/overwritten)
        bk1_obj = PaymentReceivingAccount.objects.get(id=bk1_id)
        self.assertFalse(bk1_obj.is_active)
        self.assertIsNotNone(bk1_obj.deactivated_at)
        self.assertEqual(bk1_obj.periods.count(), 1)

        # Verify Pay1 still points to bKash #1 snapshot even after bKash #2 activation
        p1_db = Payment.objects.get(payment_id=pay1_id)
        self.assertEqual(p1_db.receiving_account_id, bk1_obj.id)
        self.assertEqual(p1_db.receiving_account_number, "01711111111")

        # Submit new payment to bKash #2 (300) and leave it PENDING
        sub_bk2 = self._add_book_and_submit_manual("manual_bkash", "01799000001", "BKASH2TRX01", self.book_300_b)
        self.assertEqual(sub_bk2.status_code, 200)
        self.assertEqual(sub_bk2.json()["data"]["receiving_account_number"], "01822222222")

        # Reactivate historical bKash #1 -> must create a second period & keep historical snapshot attribution
        react = self.client.post(
            f"/api/v1/admin/manual-payments/accounts/{bk1_id}/activate",
            data=json.dumps({"reason": "Resuming campaign number"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(react.status_code, 200)
        self.assertEqual(PaymentReceivingAccountPeriod.objects.filter(account_id=bk1_id).count(), 2)
        self.assertTrue(PaymentReceivingAccount.objects.get(id=bk1_id).is_active)
        self.assertFalse(PaymentReceivingAccount.objects.get(id=bk2_id).is_active)

        # Refund Nagad #1 (500 -> net 0) and confirm Approved remains 500, Refunded 500, Net 0
        ng1_pay_obj = Payment.objects.get(payment_id=ng1_pay_id)
        OrderFulfillmentService.refund_order(str(ng1_pay_obj.order.id), "Customer requested refund", self.admin)

        # Query receiving number-wise collection report
        rep_res = self.client.get("/api/v1/admin/finance/receiving-accounts", **self.admin_headers)
        self.assertEqual(rep_res.status_code, 200)
        rep = rep_res.json()["data"]
        s = rep["summary"]
        self.assertEqual(s["total_bkash_approved"], "500.00")
        self.assertEqual(s["total_nagad_approved"], "500.00")
        self.assertEqual(s["combined_approved_collection"], "1000.00")
        self.assertEqual(s["total_pending_amount"], "300.00")
        self.assertEqual(s["total_rejected_amount"], "300.00")
        self.assertEqual(s["total_refunded_amount"], "500.00")
        self.assertEqual(s["combined_net_collection"], "500.00")

        by_num = {row["account_number"]: row for row in rep["accounts"]}
        self.assertEqual(by_num["01711111111"]["approved_collection"], "500.00")
        self.assertEqual(by_num["01711111111"]["rejected_amount"], "300.00")
        self.assertEqual(by_num["01822222222"]["pending_amount"], "300.00")
        self.assertEqual(by_num["01822222222"]["approved_collection"], "0.00")
        self.assertEqual(by_num["01611111111"]["approved_collection"], "500.00")
        self.assertEqual(by_num["01611111111"]["refunded_amount"], "500.00")
        self.assertEqual(by_num["01611111111"]["net_collection"], "0.00")

        # Separate method filter + custom date range + weekly/monthly granularity
        bk_only = self.client.get("/api/v1/admin/finance/receiving-accounts?method=bkash&granularity=monthly", **self.admin_headers)
        self.assertEqual(bk_only.status_code, 200)
        self.assertEqual(bk_only.json()["data"]["summary"]["combined_approved_collection"], "500.00")
        self.assertTrue(all(a["method"] == "BKASH" for a in bk_only.json()["data"]["accounts"]))

        # Individual account transaction drill-down
        drill = self.client.get(f"/api/v1/admin/finance/receiving-accounts/{bk1_id}/transactions", **self.admin_headers)
        self.assertEqual(drill.status_code, 200)
        ddata = drill.json()["data"]
        self.assertEqual(ddata["totals"]["approved_collection"], "500.00")
        self.assertEqual(ddata["totals"]["rejected_amount"], "300.00")
        self.assertEqual(len(ddata["items"]), 2)
        self.assertTrue(any(it["transaction_id"] == "BKASH1TRX01" and it["receiving_account_number"] == "01711111111" for it in ddata["items"]))

        # CSV & native XLSX export validation (totals in XLSX match dashboard summary)
        csv_res = self.client.get("/api/v1/admin/finance/receiving-accounts?export=csv", **self.admin_headers)
        self.assertEqual(csv_res.status_code, 200)
        csv_text = csv_res.content.decode("utf-8-sig")
        self.assertIn("01711111111", csv_text)
        self.assertIn("01822222222", csv_text)
        self.assertIn("TOTAL", csv_text)

        xlsx_res = self.client.get("/api/v1/admin/finance/receiving-accounts?export=xlsx", **self.admin_headers)
        self.assertEqual(xlsx_res.status_code, 200)
        self.assertIn("spreadsheetml.sheet", xlsx_res["Content-Type"])
        with zipfile.ZipFile(io.BytesIO(xlsx_res.content)) as zf:
            names = zf.namelist()
            self.assertIn("xl/worksheets/sheet1.xml", names)
            self.assertIn("xl/worksheets/sheet2.xml", names)
            sheet1_xml = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
            self.assertIn("01711111111", sheet1_xml)
            self.assertIn("<v>1000.0</v>", sheet1_xml)
            self.assertIn("<v>1600.0</v>", sheet1_xml)
            self.assertIn("<v>500.0</v>", sheet1_xml)
            root = ET.fromstring(sheet1_xml)
            self.assertIsNotNone(root)

        # Disabled manual method enforcement on backend
        self.client.patch(
            "/api/v1/admin/manual-payments/settings",
            data=json.dumps({"manual_bkash_enabled": False}),
            content_type="application/json",
            **self.admin_headers,
        )
        blocked_bk = self._add_book_and_submit_manual("manual_bkash", "01799000002", "BKASHBLOCK99", self.book_300)
        self.assertEqual(blocked_bk.status_code, 400)
        self.assertEqual(blocked_bk.json()["error"]["code"], "MANUAL_BKASH_DISABLED")

        # AuditLog verification
        self.assertTrue(AuditLog.objects.filter(action="MANUAL_RECEIVING_ACCOUNT_CREATED").exists())
        self.assertTrue(AuditLog.objects.filter(action="MANUAL_RECEIVING_ACCOUNT_REACTIVATED").exists())
        self.assertTrue(AuditLog.objects.filter(action="PAYMENT_APPROVED").exists())
        self.assertTrue(AuditLog.objects.filter(action="PAYMENT_REJECTED").exists())


class MerchantPaymentSystemTestCase(TestCase):
    """Comprehensive verification for bKash Merchant & Nagad Merchant separation, snapshot receipts, rotation & finance reporting."""

    def setUp(self):
        from apps.users_auth.models import Role, User, UserRole
        from apps.users_auth.services import AuthService
        from apps.ebooks.models import EBook, EBookAuthor, EBookCategory

        cache.clear()
        self.client = Client()
        self.admin_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "অ্যাডমিন"})
        self.customer_role, _ = Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "গ্রাহক"})

        self.admin = User.objects.create_user(
            email="merchant_admin@porasuna.com",
            phone="+8801710000901",
            password="StrongPass@2026!",
            first_name="Merchant",
            last_name="Admin",
            is_staff=True,
            is_superuser=True,
        )
        UserRole.objects.get_or_create(user=self.admin, role=self.admin_role)

        self.student = User.objects.create_user(
            email="merchant_student@porasuna.com",
            phone="+8801710000902",
            password="StrongPass@2026!",
            first_name="Karim",
            last_name="Learner",
        )
        UserRole.objects.get_or_create(user=self.student, role=self.customer_role)

        self.admin_headers = {
            "HTTP_AUTHORIZATION": f"Bearer {AuthService.login(identifier=self.admin.email, password='StrongPass@2026!', fingerprint='fp_m_admin')['access_token']}"
        }
        self.student_headers = {
            "HTTP_AUTHORIZATION": f"Bearer {AuthService.login(identifier=self.student.email, password='StrongPass@2026!', fingerprint='fp_m_student')['access_token']}"
        }

        self.cat = EBookCategory.objects.create(name="Merchant Test Cat", slug="merchant-test-cat")
        self.author = EBookAuthor.objects.create(name="Merchant Author", slug="merchant-test-auth")
        self.book_600 = EBook.objects.create(
            title="ফিজিক্স হ্যাকস",
            slug="physics-hacks-m",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("600.00"),
            status="PUBLISHED",
        )
        self.book_400 = EBook.objects.create(
            title="কেমিস্ট্রি শর্টকাট",
            slug="chemistry-shortcut-m",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("400.00"),
            status="PUBLISHED",
        )
        self.book_250 = EBook.objects.create(
            title="বায়োলজি নোটস",
            slug="biology-notes-m",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("250.00"),
            status="PUBLISHED",
        )

    def _submit_channel(self, endpoint: str, method: str, sender: str, trx: str, ebook):
        CartService.clear_cart(self.student)
        CartService.add_item(self.student, str(ebook.id))
        hdr = dict(self.student_headers)
        hdr["HTTP_IDEMPOTENCY_KEY"] = f"idemp_merch_{uuid.uuid4().hex[:12]}"
        return self.client.post(
            endpoint,
            data=json.dumps({
                "payment_method": method,
                "sender_phone": sender,
                "transaction_id": trx,
            }),
            content_type="application/json",
            **hdr,
        )

    def test_merchant_isolation_simulated_nagad_default_receipts_and_accounting(self):
        from apps.commerce.models import Invoice, Payment, PaymentReceivingAccount
        from apps.ebooks.models import BookEntitlement

        # 1. Default public config must disable simulated nagad and expose server live flag false
        pub0 = self.client.get("/api/v1/public/settings").json()["data"]["payment_gateways_config"]
        self.assertFalse(pub0["nagad_enabled"])
        self.assertFalse(pub0["bkash_online_live_configured"])
        self.assertEqual(pub0["support_contact_number"], "01570263959")

        # Simulated Nagad checkout blocked by default
        CartService.add_item(self.student, str(self.book_250.id))
        ngd_sim = self.client.post(
            "/api/v1/checkout/nagad/create-payment",
            data=json.dumps({}),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"idemp_sim_{uuid.uuid4().hex[:10]}",
            **self.student_headers,
        )
        self.assertEqual(ngd_sim.status_code, 400)
        self.assertEqual(ngd_sim.json()["error"]["code"], "NAGAD_GATEWAY_DISABLED")
        CartService.clear_cart(self.student)

        # 2. Configure Personal bKash, bKash Merchant, Personal Nagad, Nagad Merchant separately
        self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "BKASH", "account_type": "personal", "account_number": "01711000101"}),
            content_type="application/json",
            **self.admin_headers,
        )
        r_mbk1 = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "BKASH", "account_type": "merchant", "account_number": "01722000202", "label": "bKash Merchant #1"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_mbk1.status_code, 200)
        mbk1_id = r_mbk1.json()["data"]["account"]["id"]

        # Reject mixing Personal number into Merchant slot & reject helpline 01570263959
        mix_err = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "BKASH", "account_type": "merchant", "account_number": "01711000101"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(mix_err.status_code, 400)
        self.assertEqual(mix_err.json()["error"]["code"], "CANNOT_MIX_PERSONAL_AND_MERCHANT_NUMBER")

        sup_err = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "NAGAD", "account_type": "merchant", "account_number": "01570263959"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(sup_err.status_code, 400)
        self.assertEqual(sup_err.json()["error"]["code"], "SUPPORT_NUMBER_CANNOT_BE_RECEIVING_ACCOUNT")

        r_png = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "NAGAD", "account_type": "personal", "account_number": "01811000303"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_png.status_code, 200)

        r_mng = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "NAGAD", "account_type": "merchant", "account_number": "01822000404", "label": "Nagad Merchant #1"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_mng.status_code, 200)
        mng_id = r_mng.json()["data"]["account"]["id"]

        # Ensure Personal bKash stays active alongside bKash Merchant
        self.assertEqual(PaymentReceivingAccount.objects.filter(method="BKASH", is_active=True).count(), 2)
        self.assertEqual(PaymentReceivingAccount.objects.filter(method="NAGAD", is_active=True).count(), 2)

        # 3. Submit Merchant bKash (600) & Nagad Merchant (400) -> PENDING, zero premature fulfillment
        sub_mbk = self._submit_channel("/api/v1/checkout/merchant", "merchant_bkash", "01955000111", "MRCBK001", self.book_600)
        self.assertEqual(sub_mbk.status_code, 200, sub_mbk.content.decode("utf-8"))
        d_mbk = sub_mbk.json()["data"]
        self.assertEqual(d_mbk["gateway"], "merchant_bkash")
        self.assertEqual(d_mbk["account_type"], "merchant")
        self.assertEqual(d_mbk["receiving_account_number"], "01722000202")
        self.assertEqual(d_mbk["receipt_status"], "PENDING_VERIFICATION")
        self.assertFalse(BookEntitlement.objects.filter(user=self.student, ebook=self.book_600, status="ACTIVE").exists())

        # Receipt accessible in PENDING_VERIFICATION via authenticated student GET /invoice
        inv_pending = self.client.get(
            f"/api/v1/orders/{d_mbk['order_id']}/invoice",
            **self.student_headers,
        )
        self.assertEqual(inv_pending.status_code, 200)
        inv_p_data = inv_pending.json()["data"]
        self.assertEqual(inv_p_data["invoice_number"], d_mbk["invoice_number"])
        self.assertEqual(inv_p_data["account_type"], "merchant")
        self.assertEqual(inv_p_data["receiving_account_number"], "01722000202")
        self.assertEqual(inv_p_data["receipt_status"], "PENDING_VERIFICATION")

        sub_mng = self._submit_channel("/api/v1/checkout/merchant", "merchant_nagad", "01955000222", "MRCNG001", self.book_400)
        self.assertEqual(sub_mng.status_code, 200, sub_mng.content.decode("utf-8"))
        d_mng = sub_mng.json()["data"]
        self.assertEqual(d_mng["receiving_account_number"], "01822000404")

        # 4. Rotate bKash Merchant to #2 (01733000505) BEFORE approving #1, then approve #1 & #2
        r_mbk2 = self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "BKASH", "account_type": "merchant", "account_number": "01733000505"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_mbk2.status_code, 200)

        ap_mbk = self.client.post(f"/api/v1/admin/payments/{d_mbk['payment_id']}/approve", **self.admin_headers)
        self.assertEqual(ap_mbk.status_code, 200)

        # Verify single receipt upgraded to ISSUED WITHOUT overwriting historical merchant number 01722000202
        self.assertEqual(Invoice.objects.filter(order_id=d_mbk["order_id"]).count(), 1)
        inv_issued = self.client.get(f"/api/v1/orders/{d_mbk['order_id']}/invoice", **self.student_headers).json()["data"]
        self.assertEqual(inv_issued["invoice_number"], d_mbk["invoice_number"])
        self.assertEqual(inv_issued["receipt_status"], "ISSUED")
        self.assertEqual(inv_issued["receiving_account_number"], "01722000202")
        self.assertIsNotNone(inv_issued["verified_at"])

        # Approve Nagad Merchant and then refund it -> receipt status transitions to REFUNDED
        self.client.post(f"/api/v1/admin/payments/{d_mng['payment_id']}/approve", **self.admin_headers)
        OrderFulfillmentService.refund_order(d_mng["order_id"], "Duplicate charge", self.admin)
        inv_ref = Invoice.objects.get(order_id=d_mng["order_id"])
        self.assertEqual(inv_ref.receipt_status, "REFUNDED")
        self.assertEqual(inv_ref.refunded_amount, Decimal("400.00"))
        self.assertEqual(inv_ref.receiving_account_number_snapshot, "01822000404")

        # Approve a Personal bKash payment (250) & verify 7-category + account_type filtering in Finance Report
        sub_pbk = self._submit_channel("/api/v1/checkout/manual", "manual_bkash", "01955000333", "PERBK001", self.book_250)
        self.assertEqual(sub_pbk.status_code, 200)
        self.client.post(f"/api/v1/admin/payments/{sub_pbk.json()['data']['payment_id']}/approve", **self.admin_headers)

        rep_all = self.client.get("/api/v1/admin/finance/receiving-accounts", **self.admin_headers).json()["data"]
        s = rep_all["summary"]
        self.assertEqual(s["total_personal_bkash_approved"], "250.00")
        self.assertEqual(s["total_merchant_bkash_approved"], "600.00")
        self.assertEqual(s["total_bkash_approved"], "850.00")
        self.assertEqual(s["total_merchant_nagad_approved"], "400.00")
        self.assertEqual(s["total_nagad_approved"], "400.00")
        self.assertEqual(s["combined_approved_collection"], "1250.00")
        self.assertEqual(s["total_refunded_amount"], "400.00")
        self.assertEqual(s["combined_net_collection"], "850.00")

        rep_merch = self.client.get("/api/v1/admin/finance/receiving-accounts?account_type=merchant", **self.admin_headers).json()["data"]
        self.assertEqual(rep_merch["summary"]["combined_approved_collection"], "1000.00")
        self.assertTrue(all(a["account_type"] == "merchant" for a in rep_merch["accounts"]))

        # Drill-down on rotated Merchant bKash #1 still shows MRBK001 with Receipt Number & Account Type
        drill_m = self.client.get(f"/api/v1/admin/finance/receiving-accounts/{mbk1_id}/transactions", **self.admin_headers).json()["data"]
        self.assertEqual(drill_m["totals"]["approved_collection"], "600.00")
        self.assertEqual(drill_m["items"][0]["receipt_number"], d_mbk["invoice_number"])
        self.assertEqual(drill_m["items"][0]["account_type"], "merchant")

        # Disable merchant_nagad on backend -> submission returns MERCHANT_NAGAD_DISABLED
        self.client.patch(
            "/api/v1/admin/manual-payments/settings",
            data=json.dumps({"merchant_nagad_enabled": False}),
            content_type="application/json",
            **self.admin_headers,
        )
        blocked_mng = self._submit_channel("/api/v1/checkout/merchant", "merchant_nagad", "01955000444", "MNGDIS01", self.book_400)
        self.assertEqual(blocked_mng.status_code, 400)
        self.assertEqual(blocked_mng.json()["error"]["code"], "MERCHANT_NAGAD_DISABLED")


class PaymentQRCodeSystemTestCase(TestCase):
    """Tests for 4-channel Payment QR Poster upload, validation, isolation, replacement, toggle & public gating."""

    def setUp(self):
        from apps.users_auth.models import Role, User, UserRole
        from apps.users_auth.services import AuthService
        from apps.ebooks.models import EBook, EBookAuthor, EBookCategory

        cache.clear()
        self.client = Client()
        self.admin_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "অ্যাডমিন"})
        self.customer_role, _ = Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "গ্রাহক"})

        self.admin = User.objects.create_user(
            email="qr_admin@porasuna.com",
            phone="+8801710000801",
            password="StrongPass@2026!",
            first_name="QR",
            last_name="Admin",
            is_staff=True,
            is_superuser=True,
        )
        UserRole.objects.get_or_create(user=self.admin, role=self.admin_role)

        self.student = User.objects.create_user(
            email="qr_student@porasuna.com",
            phone="+8801710000802",
            password="StrongPass@2026!",
            first_name="QR",
            last_name="Student",
        )
        UserRole.objects.get_or_create(user=self.student, role=self.customer_role)

        self.admin_headers = {
            "HTTP_AUTHORIZATION": f"Bearer {AuthService.login(identifier=self.admin.email, password='StrongPass@2026!', fingerprint='fp_qr_admin')['access_token']}"
        }
        self.student_headers = {
            "HTTP_AUTHORIZATION": f"Bearer {AuthService.login(identifier=self.student.email, password='StrongPass@2026!', fingerprint='fp_qr_student')['access_token']}"
        }

        self.cat = EBookCategory.objects.create(name="QR Test Cat", slug="qr-test-cat")
        self.author = EBookAuthor.objects.create(name="QR Author", slug="qr-test-auth")
        self.book = EBook.objects.create(
            title="QR Test Ebook",
            slug="qr-test-ebook",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("450.00"),
            status="PUBLISHED",
        )

    @staticmethod
    def _make_qr_bytes(fmt: str = "PNG", size: int = 320, color=(15, 23, 42)) -> bytes:
        import io
        from PIL import Image, ImageDraw

        buf = io.BytesIO()
        img = Image.new("RGB", (size, size), (255, 255, 255))
        draw = ImageDraw.Draw(img)
        step = max(8, size // 12)
        draw.rectangle([step, step, size - step, size - step], outline=color, width=max(4, step // 2))
        draw.rectangle([step * 2, step * 2, step * 5, step * 5], fill=color)
        save_kwargs = {"format": fmt}
        if fmt == "WEBP":
            save_kwargs["lossless"] = True
        img.save(buf, **save_kwargs)
        return buf.getvalue()

    def _upload_qr(self, payment_method: str, filename: str, raw_bytes: bytes, auth_headers=None, title: str = ""):
        from django.core.files.uploadedfile import SimpleUploadedFile

        hdrs = dict(auth_headers if auth_headers is not None else self.admin_headers)
        hdrs["HTTP_IDEMPOTENCY_KEY"] = f"idemp_qr_{uuid.uuid4().hex[:12]}"
        mime = "image/png"
        if filename.lower().endswith((".jpg", ".jpeg")):
            mime = "image/jpeg"
        elif filename.lower().endswith(".webp"):
            mime = "image/webp"
        upload = SimpleUploadedFile(filename, raw_bytes, content_type=mime)
        data = {"payment_method": payment_method, "file": upload, "title": title, "is_enabled": "true"}
        return self.client.post("/api/v1/admin/manual-payments/qr", data=data, **hdrs)

    def test_qr_upload_validation_isolation_replacement_toggle_and_security(self):
        import io
        import os
        import tempfile
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.commerce.models import Payment, PaymentQRCode
        from apps.core_platform.models import AuditLog

        with tempfile.TemporaryDirectory() as tmp_dir:
            prev_env = os.environ.get("PAYMENT_QR_STORAGE_PATH")
            os.environ["PAYMENT_QR_STORAGE_PATH"] = tmp_dir
            try:
                # 1. Configure all 4 Personal & Merchant accounts
                for m_key, acct_t, num in [
                    ("BKASH", "personal", "01711100001"),
                    ("BKASH", "merchant", "01722200002"),
                    ("NAGAD", "personal", "01811100003"),
                    ("NAGAD", "merchant", "01822200004"),
                ]:
                    res_acc = self.client.post(
                        "/api/v1/admin/manual-payments/accounts",
                        data=json.dumps({"method": m_key, "account_type": acct_t, "account_number": num}),
                        content_type="application/json",
                        **self.admin_headers,
                    )
                    self.assertEqual(res_acc.status_code, 200)

                valid_png = self._make_qr_bytes("PNG", 320)

                # 2. Non-admin student upload & list MUST be rejected (403)
                no_auth = self._upload_qr("merchant_bkash", "qr.png", valid_png, auth_headers=self.student_headers)
                self.assertEqual(no_auth.status_code, 403)
                no_list = self.client.get("/api/v1/admin/manual-payments/qr", **self.student_headers)
                self.assertEqual(no_list.status_code, 403)

                # 3. Reject disguised SVG/script, unsupported GIF, tiny <120px image, empty file
                fake_svg = self._upload_qr("merchant_bkash", "evil.png", b"<svg><script>alert(1)</script></svg>")
                self.assertEqual(fake_svg.status_code, 400)
                self.assertEqual(fake_svg.json()["error"]["code"], "INVALID_IMAGE_FILE")

                bad_ext = self._upload_qr("merchant_bkash", "bad.gif", valid_png)
                self.assertEqual(bad_ext.status_code, 400)
                self.assertEqual(bad_ext.json()["error"]["code"], "INVALID_IMAGE_FORMAT")

                tiny_img = self._upload_qr("merchant_bkash", "tiny.png", self._make_qr_bytes("PNG", 64))
                self.assertEqual(tiny_img.status_code, 400)
                self.assertEqual(tiny_img.json()["error"]["code"], "QR_IMAGE_TOO_SMALL")

                empty_up = self.client.post(
                    "/api/v1/admin/manual-payments/qr",
                    data={
                        "payment_method": "merchant_bkash",
                        "file": SimpleUploadedFile("empty.png", b"", content_type="image/png"),
                    },
                    HTTP_IDEMPOTENCY_KEY=f"idemp_qr_emp_{uuid.uuid4().hex[:8]}",
                    **self.admin_headers,
                )
                self.assertEqual(empty_up.status_code, 400)

                # 4. Independently upload distinct QR posters for all 4 channels (PNG, JPG 2000px downscale, WEBP)
                up_pbk = self._upload_qr("manual_bkash", "p_bkash.png", self._make_qr_bytes("PNG", 400), title="Personal bKash QR")
                up_mbk1 = self._upload_qr("merchant_bkash", "m_bkash.jpg", self._make_qr_bytes("JPEG", 2000), title="Merchant bKash QR v1")
                up_pngd = self._upload_qr("manual_nagad", "p_nagad.webp", self._make_qr_bytes("WEBP", 360), title="Personal Nagad QR")
                up_mng = self._upload_qr("merchant_nagad", "m_nagad.png", self._make_qr_bytes("PNG", 480), title="Merchant Nagad QR")

                for r in (up_pbk, up_mbk1, up_pngd, up_mng):
                    self.assertEqual(r.status_code, 200, r.content.decode("utf-8"))

                d_mbk1 = up_mbk1.json()["data"]["qr"]
                self.assertNotIn("storage_key", d_mbk1)
                self.assertEqual(d_mbk1["receiving_account_number"], "01722200002")
                self.assertLessEqual(d_mbk1["width"], 1600)
                self.assertEqual(PaymentQRCode.objects.filter(is_active=True).count(), 4)

                # Verify public settings exposes distinct QR URLs for all 4 channels safely
                pub = self.client.get("/api/v1/public/settings").json()["data"]["payment_gateways_config"]
                self.assertTrue(pub["manual_bkash_qr_enabled"])
                self.assertTrue(pub["merchant_bkash_qr_enabled"])
                self.assertTrue(pub["manual_nagad_qr_enabled"])
                self.assertTrue(pub["merchant_nagad_qr_enabled"])
                urls = {
                    pub["manual_bkash_qr_url"],
                    pub["merchant_bkash_qr_url"],
                    pub["manual_nagad_qr_url"],
                    pub["merchant_nagad_qr_url"],
                }
                self.assertEqual(len(urls), 4)
                self.assertNotIn("payment_qr_vault", json.dumps(pub))

                # Anonymous student fetches public active QR bytes cleanly
                qr_resp = self.client.get(pub["merchant_bkash_qr_url"])
                self.assertEqual(qr_resp.status_code, 200)
                self.assertEqual(qr_resp["X-Content-Type-Options"], "nosniff")
                with Image.open(io.BytesIO(qr_resp.content)) as dec:
                    self.assertGreaterEqual(dec.width, 120)

                # 5. Checkout binds optional qr_code snapshot while keeping payment PENDING (never auto-approves)
                CartService.clear_cart(self.student)
                CartService.add_item(self.student, str(self.book.id))
                sub = self.client.post(
                    "/api/v1/checkout/merchant",
                    data=json.dumps({
                        "payment_method": "merchant_bkash",
                        "sender_phone": "01911223344",
                        "transaction_id": "QRTEST001",
                    }),
                    content_type="application/json",
                    HTTP_IDEMPOTENCY_KEY=f"idemp_qr_co_{uuid.uuid4().hex[:8]}",
                    **self.student_headers,
                )
                self.assertEqual(sub.status_code, 200)
                pay_obj = Payment.objects.get(payment_id=sub.json()["data"]["payment_id"])
                self.assertEqual(pay_obj.status, "PENDING")
                self.assertEqual(str(pay_obj.qr_code_id), d_mbk1["id"])

                # 6. Replace merchant_bkash QR -> old becomes historical & 404 publicly, admin preview works, payment intact
                up_mbk2 = self._upload_qr("merchant_bkash", "m_bkash_v2.png", self._make_qr_bytes("PNG", 500), title="Merchant bKash QR v2")
                self.assertEqual(up_mbk2.status_code, 200)
                d_mbk2 = up_mbk2.json()["data"]["qr"]
                self.assertNotEqual(d_mbk1["id"], d_mbk2["id"])

                old_qr_db = PaymentQRCode.objects.get(id=d_mbk1["id"])
                self.assertFalse(old_qr_db.is_active)
                self.assertEqual(str(old_qr_db.replaced_by_id), d_mbk2["id"])
                self.assertEqual(self.client.get(f"/api/v1/public/payment-qr/{d_mbk1['id']}").status_code, 404)
                self.assertEqual(
                    self.client.get(f"/api/v1/admin/manual-payments/qr/{d_mbk1['id']}/image", **self.admin_headers).status_code,
                    200,
                )
                pay_obj.refresh_from_db()
                self.assertEqual(str(pay_obj.qr_code_id), d_mbk1["id"])

                # 7. Disable merchant_bkash QR -> hidden in public settings & 404 publicly, admin preview still works
                tog = self.client.patch(
                    f"/api/v1/admin/manual-payments/qr/{d_mbk2['id']}",
                    data=json.dumps({"is_enabled": False}),
                    content_type="application/json",
                    **self.admin_headers,
                )
                self.assertEqual(tog.status_code, 200)
                pub_after_disable = self.client.get("/api/v1/public/settings").json()["data"]["payment_gateways_config"]
                self.assertFalse(pub_after_disable["merchant_bkash_qr_enabled"])
                self.assertIsNone(pub_after_disable["merchant_bkash_qr_url"])
                self.assertEqual(self.client.get(f"/api/v1/public/payment-qr/{d_mbk2['id']}").status_code, 404)
                self.assertEqual(
                    self.client.get(f"/api/v1/admin/manual-payments/qr/{d_mbk2['id']}/image", **self.admin_headers).status_code,
                    200,
                )

                # 8. Delete unreferenced Personal Nagad QR -> removed publicly + file purged from vault
                d_pngd = up_pngd.json()["data"]["qr"]
                del_res = self.client.delete(
                    f"/api/v1/admin/manual-payments/qr/{d_pngd['id']}",
                    **self.admin_headers,
                )
                self.assertEqual(del_res.status_code, 200)
                self.assertTrue(del_res.json()["data"]["file_removed"])
                self.assertEqual(self.client.get(f"/api/v1/public/payment-qr/{d_pngd['id']}").status_code, 404)

                # Verify AuditLogs cover full lifecycle
                for act in ("PAYMENT_QR_UPLOADED", "PAYMENT_QR_REPLACED", "PAYMENT_QR_TOGGLED", "PAYMENT_QR_DELETED"):
                    self.assertTrue(AuditLog.objects.filter(action=act).exists(), f"Missing AuditLog {act}")
            finally:
                if prev_env is None:
                    os.environ.pop("PAYMENT_QR_STORAGE_PATH", None)
                else:
                    os.environ["PAYMENT_QR_STORAGE_PATH"] = prev_env


class Phase1SecurityAndAtomicityTests(TestCase):
    """P0 Security, RBAC, Atomicity, Callback, Commission & Storage Regression Tests."""

    def setUp(self):
        cache.clear()
        self.client = Client()
        Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "Customer"})
        Role.objects.get_or_create(id="SUPPORT", defaults={"name": "Support"})
        Role.objects.get_or_create(id="ADMIN", defaults={"name": "Admin"})
        Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "Super Admin"})

        self.customer = User.objects.create_user(email="p1_cust@porasuna.com", phone="01755000001", password="pass", first_name="Cust")
        UserRole.objects.create(user=self.customer, role_id="CUSTOMER")
        self.other_customer = User.objects.create_user(email="p1_other@porasuna.com", phone="01755000002", password="pass", first_name="Other")
        UserRole.objects.create(user=self.other_customer, role_id="CUSTOMER")

        self.support_user = User.objects.create_user(email="p1_support@porasuna.com", phone="01755000003", password="pass", first_name="Supp", is_staff=True)
        UserRole.objects.create(user=self.support_user, role_id="SUPPORT")

        self.normal_admin = User.objects.create_user(email="p1_admin@porasuna.com", phone="01755000004", password="pass", first_name="Adm", is_staff=True)
        UserRole.objects.create(user=self.normal_admin, role_id="ADMIN")

        self.superadmin = User.objects.create_superuser(email="p1_super@porasuna.com", phone="01755000005", password="pass", first_name="Super")
        UserRole.objects.create(user=self.superadmin, role_id="SUPER_ADMIN")

        self.cust_token = AuthService.login(identifier=self.customer.email, password="pass", fingerprint="fp_p1_c")["access_token"]
        self.other_token = AuthService.login(identifier=self.other_customer.email, password="pass", fingerprint="fp_p1_o")["access_token"]
        self.support_token = AuthService.login(identifier=self.support_user.email, password="pass", fingerprint="fp_p1_s")["access_token"]
        self.admin_token = AuthService.login(identifier=self.normal_admin.email, password="pass", fingerprint="fp_p1_a")["access_token"]
        self.super_token = AuthService.login(identifier=self.superadmin.email, password="pass", fingerprint="fp_p1_su")["access_token"]

        self.cat = EBookCategory.objects.create(name="P1 Cat", slug="p1-cat")
        self.author = EBookAuthor.objects.create(name="P1 Author")
        self.ebook = EBook.objects.create(title="P1 Book", slug="p1-book", category=self.cat, author=self.author, regular_price=Decimal("500.00"), status="PUBLISHED")

    def test_callback_blocks_anonymous_cross_user_and_wrong_gateway(self):
        order, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.ebook.id)])
        bk = BKashPaymentGateway.create_payment(order)
        pid = bk["payment_id"]

        res_anon = self.client.post("/api/v1/checkout/bkash/callback", data=json.dumps({"paymentID": pid, "status": "success"}), content_type="application/json")
        self.assertEqual(res_anon.status_code, 401)

        res_other = self.client.post(
            "/api/v1/checkout/bkash/callback",
            data=json.dumps({"paymentID": pid, "status": "success"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.other_token}",
        )
        self.assertEqual(res_other.status_code, 403)

        manual_order, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.ebook.id)])
        Payment.objects.create(order=manual_order, gateway="manual_bkash", payment_id="MAN_P1_1", amount=manual_order.payable_amount, status="PENDING")
        res_gw = self.client.post(
            "/api/v1/checkout/bkash/callback",
            data=json.dumps({"paymentID": "MAN_P1_1", "status": "success"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.cust_token}",
        )
        self.assertEqual(res_gw.status_code, 400)

    def test_rbac_blocks_support_and_blocks_superuser_escalation(self):
        # SUPPORT cannot hit finance refunds, payouts, staff, or settings
        self.assertEqual(self.client.get("/api/v1/admin/refunds", HTTP_AUTHORIZATION=f"Bearer {self.support_token}").status_code, 403)
        self.assertEqual(
            self.client.post(
                "/api/v1/admin/payouts/settle",
                data=json.dumps({"partner_id": str(uuid.uuid4())}),
                content_type="application/json",
                HTTP_AUTHORIZATION=f"Bearer {self.support_token}",
                HTTP_IDEMPOTENCY_KEY="idemp_supp_settle",
            ).status_code,
            403,
        )
        self.assertEqual(self.client.get("/api/v1/admin/platform-settings", HTTP_AUTHORIZATION=f"Bearer {self.support_token}").status_code, 403)
        self.assertEqual(self.client.get("/api/v1/admin/staff-profiles", HTTP_AUTHORIZATION=f"Bearer {self.support_token}").status_code, 403)

        # Non-superuser ADMIN cannot create or elevate to is_superuser=True
        res_esc = self.client.post(
            "/api/v1/admin/staff-profiles",
            data=json.dumps({
                "create_new_user": True,
                "email": "p1_esc@porasuna.com",
                "first_name": "Esc",
                "password": "Password123!",
                "department": "OPS",
                "designation": "Staff",
                "is_superuser": True,
                "role_ids": ["SUPER_ADMIN"],
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
        )
        self.assertEqual(res_esc.status_code, 403)

    def test_cookie_auth_enforces_csrf_on_mutating_endpoints(self):
        csrf_client = Client(enforce_csrf_checks=True)
        csrf_client.cookies["access_token"] = self.cust_token
        res_no_csrf = csrf_client.post(
            "/api/v1/coupons/apply",
            data=json.dumps({"code": "NONE", "subtotal": "10.00", "ebook_ids": [str(self.ebook.id)]}),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY="idemp_csrf_1",
        )
        self.assertEqual(res_no_csrf.status_code, 403)

        valid_csrf = "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6"
        csrf_client.cookies["csrftoken"] = valid_csrf
        res_ok_csrf = csrf_client.post(
            "/api/v1/coupons/apply",
            data=json.dumps({"code": "DOESNOTEXIST", "subtotal": "10.00", "ebook_ids": [str(self.ebook.id)]}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=valid_csrf,
            HTTP_IDEMPOTENCY_KEY="idemp_csrf_2",
        )
        # Reaches coupon lookup (400 COUPON_NOT_FOUND) instead of 403 CSRF
        self.assertEqual(res_ok_csrf.status_code, 400)
        self.assertNotIn("CSRF", res_ok_csrf.json()["error"]["code"])

    def test_partial_refund_commission_clawback_and_pending_isolation(self):
        from apps.commerce.models import CommissionRecord, CommissionAdjustment
        from apps.commerce.commission_services import CommissionService

        partner_u = User.objects.create_user(email="p1_part@porasuna.com", phone="01755000010", password="pass", first_name="Partner")
        partner = ReferralPartner.objects.create(
            user=partner_u, partner_code="P1PART", display_name="P1 Partner",
            default_commission_type="PERCENTAGE", default_commission_rate=Decimal("20.00"),
        )
        now = timezone.now()
        cp = Coupon.objects.create(
            code="P1PART20", partner=partner, discount_type="FIXED", discount_value=Decimal("0.00"),
            commission_type="PERCENTAGE", commission_rate=Decimal("20.00"), commission_enabled=True,
            valid_from=now - timedelta(days=1), valid_until=now + timedelta(days=5),
        )
        # Order 1: 500 BDT -> 20% = 100.00 APPROVED, then 40% partial refund (200 BDT) -> -40.00 reversal
        o1, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.ebook.id)], coupon_code="P1PART20")
        p1 = Payment.objects.create(order=o1, gateway="bkash", payment_id="PAY_P1_C1", amount=o1.payable_amount, status="PENDING")
        OrderFulfillmentService.fulfill_order(p1, "TRX_P1_C1", {"status": "Completed"})
        r1 = CommissionRecord.objects.get(order=o1)
        r1.status = "APPROVED"
        r1.save(update_fields=["status"])

        res_part = self.client.post(
            "/api/v1/admin/refunds",
            data=json.dumps({"order_id": str(o1.id), "amount": "200.00", "status": "COMPLETED", "reason": "Partial 40%"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.super_token}",
            HTTP_IDEMPOTENCY_KEY="idemp_p1_part_comm",
        )
        self.assertEqual(res_part.status_code, 200)
        r1.refresh_from_db()
        # Base commission_amount must stay 100.00, not mutated in place
        self.assertEqual(r1.commission_amount, Decimal("100.00"))
        adj = CommissionAdjustment.objects.filter(commission_record=r1, adjustment_type="REFUND_CLAWBACK").first()
        self.assertIsNotNone(adj)
        self.assertEqual(adj.amount_delta, Decimal("-40.00"))

        settle = self.client.post(
            "/api/v1/admin/payouts/settle",
            data=json.dumps({"partner_id": str(partner.id)}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.super_token}",
            HTTP_IDEMPOTENCY_KEY="idemp_p1_settle_net",
        )
        self.assertEqual(settle.status_code, 200)
        # 100.00 gross APPROVED - 40.00 reversal = 60.00 net payable!
        self.assertEqual(settle.json()["data"]["total_amount"], 60.0)

        # Sequential remaining partial refund (300 BDT -> 60% = -60.00, NOT duplicating earlier -40.00)
        res_rem = self.client.post(
            "/api/v1/admin/refunds",
            data=json.dumps({"order_id": str(o1.id), "amount": "300.00", "status": "COMPLETED", "reason": "Remaining 60%"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.super_token}",
            HTTP_IDEMPOTENCY_KEY="idemp_p1_part_rem",
        )
        self.assertEqual(res_rem.status_code, 200)
        total_clawed = CommissionService._already_clawed_back_amount(r1)
        self.assertEqual(total_clawed, Decimal("100.00"))

    def test_coupon_reservation_limit_and_server_subtotal(self):
        now = timezone.now()
        cp = Coupon.objects.create(
            code="ONCE50", discount_type="FIXED", discount_value=Decimal("50.00"),
            min_order_amount=Decimal("200.00"), usage_limit_total=1, usage_limit_per_user=1,
            valid_from=now - timedelta(days=1), valid_until=now + timedelta(days=5),
        )
        # Client tries passing spoofed subtotal=10.00 with ebook priced 500.00 -> server computes 500.00!
        CartService.add_item(self.customer, str(self.ebook.id))
        res_apply = self.client.post(
            "/api/v1/coupons/apply",
            data=json.dumps({"code": "ONCE50", "subtotal": "10.00", "ebook_ids": [str(self.ebook.id)]}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.cust_token}",
            HTTP_IDEMPOTENCY_KEY="idemp_p1_cp_apply",
        )
        self.assertEqual(res_apply.status_code, 200)
        self.assertEqual(Decimal(str(res_apply.json()["data"]["discount_applied"])), Decimal("50.00"))

        # Order created with ONCE50 consumes total limit slot while PENDING
        o1, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.ebook.id)], coupon_code="ONCE50")
        self.assertEqual(o1.coupon_id, cp.id)
        with self.assertRaises(Exception):
            OrderFulfillmentService.create_order(user=self.other_customer, ebook_ids=[str(self.ebook.id)], coupon_code="ONCE50")

        # Simulate reservation expiring >15m ago; manual approval MUST still commit CouponUsage!
        CouponReservation.objects.filter(coupon=cp, user=self.customer).update(reserved_until=now - timedelta(minutes=30))
        p1 = Payment.objects.create(order=o1, gateway="manual_bkash", payment_id="PAY_CP_EXP", amount=o1.payable_amount, status="PENDING")
        OrderFulfillmentService.fulfill_order(p1, "TRX_CP_EXP", {"admin_action": "manual"})
        self.assertTrue(CouponUsage.objects.filter(coupon=cp, order=o1).exists())

    def test_storage_vault_path_traversal_blocked(self):
        from apps.core_platform.storage.server_storage import ServerStorageProvider

        prov = ServerStorageProvider()
        with self.assertRaises(ValueError):
            prov._get_absolute_path("../../../config/settings/base.py")
        with self.assertRaises(ValueError):
            next(prov.download_stream("vault/../../../etc/passwd"))
        self.assertFalse(prov.delete_file("../../outside.txt"))


class Phase2GatewayQRSyncAndManualTests(TestCase):
    """P1 Gateway Execution/Refund, QR-Account Sync, Unified Reject/Cancel & Cart Timing Tests."""

    def setUp(self):
        cache.clear()
        self.client = Client()
        Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "Customer"})
        Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "Super Admin"})

        self.customer = User.objects.create_user(email="p2_cust@porasuna.com", phone="01766000001", password="pass", first_name="P2")
        UserRole.objects.create(user=self.customer, role_id="CUSTOMER")
        self.superadmin = User.objects.create_superuser(email="p2_super@porasuna.com", phone="01766000002", password="pass", first_name="P2Adm")
        UserRole.objects.create(user=self.superadmin, role_id="SUPER_ADMIN")

        self.cust_token = AuthService.login(identifier=self.customer.email, password="pass", fingerprint="fp_p2_c")["access_token"]
        self.super_token = AuthService.login(identifier=self.superadmin.email, password="pass", fingerprint="fp_p2_s")["access_token"]
        self.admin_headers = {"HTTP_AUTHORIZATION": f"Bearer {self.super_token}"}
        self.cust_headers = {"HTTP_AUTHORIZATION": f"Bearer {self.cust_token}"}

        self.cat = EBookCategory.objects.create(name="P2 Cat", slug="p2-cat")
        self.author = EBookAuthor.objects.create(name="P2 Author")
        self.ebook = EBook.objects.create(title="P2 Book 1", slug="p2-book-1", category=self.cat, author=self.author, regular_price=Decimal("300.00"), status="PUBLISHED")
        self.ebook2 = EBook.objects.create(title="P2 Book 2", slug="p2-book-2", category=self.cat, author=self.author, regular_price=Decimal("200.00"), status="PUBLISHED")

    def test_qr_upload_requires_account_and_account_switch_disables_old_qr(self):
        import io, os, tempfile
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.commerce.models import PaymentQRCode
        from apps.commerce.manual_payments import ManualPaymentAccountService

        buf = io.BytesIO()
        Image.new("RGB", (300, 300), "white").save(buf, format="PNG")
        png_bytes = buf.getvalue()

        with tempfile.TemporaryDirectory() as tmp_dir:
            prev = os.environ.get("PAYMENT_QR_STORAGE_PATH")
            os.environ["PAYMENT_QR_STORAGE_PATH"] = tmp_dir
            try:
                # Upload without active account MUST fail cleanly (400)
                up_no_acc = self.client.post(
                    "/api/v1/admin/manual-payments/qr",
                    data={"payment_method": "manual_bkash", "file": SimpleUploadedFile("q.png", png_bytes, content_type="image/png")},
                    HTTP_IDEMPOTENCY_KEY=f"idemp_p2_noacc_{uuid.uuid4().hex[:6]}",
                    **self.admin_headers,
                )
                self.assertEqual(up_no_acc.status_code, 400)

                # Activate first Personal bKash account and upload QR
                acc1 = ManualPaymentAccountService.activate_or_create_account(
                    method="BKASH", account_type="personal", account_number="01711122233", admin_user=self.superadmin
                )
                up_ok = self.client.post(
                    "/api/v1/admin/manual-payments/qr",
                    data={"payment_method": "manual_bkash", "file": SimpleUploadedFile("q.png", png_bytes, content_type="image/png"), "is_enabled": "true"},
                    HTTP_IDEMPOTENCY_KEY=f"idemp_p2_qr1_{uuid.uuid4().hex[:6]}",
                    **self.admin_headers,
                )
                self.assertEqual(up_ok.status_code, 200)
                qr_id = up_ok.json()["data"]["qr"]["id"]
                self.assertEqual(self.client.get(f"/api/v1/public/payment-qr/{qr_id}").status_code, 200)

                # Switch Personal bKash to a new number -> old QR must auto-disable & return 404 publicly!
                acc2 = ManualPaymentAccountService.activate_or_create_account(
                    method="BKASH", account_type="personal", account_number="01799988877", admin_user=self.superadmin
                )
                self.assertNotEqual(acc1.id, acc2.id)
                qr_obj = PaymentQRCode.objects.get(id=qr_id)
                self.assertFalse(qr_obj.is_enabled)
                self.assertEqual(self.client.get(f"/api/v1/public/payment-qr/{qr_id}").status_code, 404)
            finally:
                if prev is None:
                    os.environ.pop("PAYMENT_QR_STORAGE_PATH", None)
                else:
                    os.environ["PAYMENT_QR_STORAGE_PATH"] = prev

    def test_unified_reject_cancel_statuses_and_cart_clear_timing(self):
        from apps.commerce.manual_payments import ManualPaymentAccountService

        ManualPaymentAccountService.activate_or_create_account(
            method="BKASH", account_type="personal", account_number="01711100099", admin_user=self.superadmin
        )
        CartService.add_item(self.customer, str(self.ebook.id))

        # Manual checkout submits PENDING order -> cart must remain intact until approved!
        sub = self.client.post(
            "/api/v1/checkout/manual",
            data=json.dumps({
                "payment_method": "manual_bkash",
                "sender_phone": "01812345678",
                "transaction_id": "P2TRX991122",
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"idemp_p2_man_{uuid.uuid4().hex[:6]}",
            **self.cust_headers,
        )
        self.assertEqual(sub.status_code, 200)
        pay_id = sub.json()["data"]["payment_id"]
        self.assertEqual(len(CartService.get_cart(self.customer)["items"]), 1)

        # Explicit whitespace-only reject reason must return 400
        bad_rej = self.client.post(
            f"/api/v1/admin/payments/{pay_id}/reject",
            data=json.dumps({"reason": "   "}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(bad_rej.status_code, 400)

        # Rejecting sets Payment.status == 'REJECTED' (not 'FAILED') and Order.order_status == 'CANCELLED'
        ok_rej = self.client.post(
            f"/api/v1/admin/payments/{pay_id}/reject",
            data=json.dumps({"reason": "TrxID mismatch"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(ok_rej.status_code, 200)
        p_rej = Payment.objects.get(payment_id=pay_id)
        self.assertEqual(p_rej.status, "REJECTED")
        self.assertEqual(p_rej.order.order_status, "CANCELLED")
        # Cart is STILL preserved after rejection so customer can retry easily!
        self.assertEqual(len(CartService.get_cart(self.customer)["items"]), 1)

        # Admin manual order with combo or admin_manual utm_source + approval must NOT wipe customer cart
        res_adm = self.client.post(
            "/api/v1/admin/orders",
            data=json.dumps({
                "user_id": str(self.customer.id),
                "ebook_ids": [str(self.ebook2.id)],
                "gateway": "manual_admin",
                "auto_approve": True,
                "utm_source": "admin_manual",
            }),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(res_adm.status_code, 200)
        self.assertEqual(len(CartService.get_cart(self.customer)["items"]), 1)

        # Approve a storefront cart payment -> clears customer cart!
        p2 = Payment.objects.create(
            order=OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.ebook.id)])[0],
            gateway="manual_bkash",
            payment_id="MAN_P2_CLEAR",
            transaction_id="P2TRX889900",
            amount=self.ebook.price,
            status="PENDING",
        )
        res_app = self.client.post(f"/api/v1/admin/payments/{p2.payment_id}/approve", **self.admin_headers)
        self.assertEqual(res_app.status_code, 200)
        self.assertEqual(len(CartService.get_cart(self.customer)["items"]), 0)

    def test_live_bkash_timeout_query_recovery_and_refund_rollback(self):
        from unittest.mock import patch

        order, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.ebook.id)])
        p = Payment.objects.create(
            order=order, gateway="bkash", payment_id="BK_LIVE_01", amount=order.payable_amount, status="PENDING"
        )
        with patch.object(BKashPaymentGateway, "is_simulated_mode", return_value=False), \
             patch.object(BKashPaymentGateway, "grant_token", return_value="tok_live"), \
             patch("apps.commerce.services._bkash_http_post", side_effect=TimeoutError("execute timeout")), \
             patch.object(BKashPaymentGateway, "query_payment", return_value={
                 "statusCode": "0000",
                 "transactionStatus": "Completed",
                 "trxID": "BK_QRY_TRX_01",
                 "amount": str(order.payable_amount),
                 "currency": "BDT",
                 "merchantInvoiceNumber": order.order_number,
             }):
            res = BKashPaymentGateway.execute_payment("BK_LIVE_01")
            self.assertEqual(res["order_status"], "COMPLETED")
            self.assertEqual(res["transaction_id"], "BK_QRY_TRX_01")

        # Live refund failing at bKash must roll back without marking order REFUNDED
        with patch.object(BKashPaymentGateway, "is_simulated_mode", return_value=False), \
             patch.object(BKashPaymentGateway, "grant_token", return_value="tok_live"), \
             patch("apps.commerce.services._bkash_http_post", side_effect=RuntimeError("bKash refund down")):
            with self.assertRaises(Exception):
                BKashPaymentGateway.refund_payment(p, order.payable_amount, "Refund fail test", self.superadmin)
        order.refresh_from_db()
        self.assertEqual(order.order_status, "COMPLETED")


class Phase3LedgerReconciliationAndScaleTests(TestCase):
    """
    Phase 3 Verification: Double-entry Chart of Accounts, Trial Balance invariants,
    Period closing/locking, Backfill idempotency, Uncapped Finance pagination + CSV escaping,
    and Automated Settlement CSV Reconciliation.
    """

    def setUp(self):
        cache.clear()
        self.client = Client()
        Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "Super Admin"})
        Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "Customer"})
        self.admin = User.objects.create_superuser(
            email="p3admin@porasuna.com",
            phone="01744000001",
            password="StrongPassword123!",
            first_name="P3Admin",
        )
        UserRole.objects.create(user=self.admin, role_id="SUPER_ADMIN")
        self.student = User.objects.create_user(
            email="p3student@porasuna.com",
            phone="01744000002",
            password="StrongPassword123!",
            first_name="P3Student",
        )
        UserRole.objects.create(user=self.student, role_id="CUSTOMER")
        admin_tok = AuthService.login(identifier=self.admin.email, password="StrongPassword123!", fingerprint="fp_p3_a")["access_token"]
        self.admin_headers = {"HTTP_AUTHORIZATION": f"Bearer {admin_tok}"}
        self.cat = EBookCategory.objects.create(name="Physics", slug=f"physics-{uuid.uuid4().hex[:6]}")
        self.author = EBookAuthor.objects.create(name="Hasan Sir")
        self.ebook = EBook.objects.create(
            title="Mechanics Guide",
            slug=f"mech-{uuid.uuid4().hex[:6]}",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("500.00"),
            status="PUBLISHED",
        )
        self.coupon = Coupon.objects.create(
            code="P3PROMO",
            discount_type="FIXED",
            discount_value=Decimal("50.00"),
            valid_from=timezone.now() - timedelta(days=1),
            valid_until=timezone.now() + timedelta(days=5),
            is_active=True,
        )

    def test_double_entry_lifecycle_trial_balance_and_period_locks(self):
        from apps.commerce.accounting import compute_trial_balance, backfill_historical_ledger
        from apps.commerce.commission_services import CommissionService
        from apps.commerce.models import CommissionRecord, FinancialPeriod, JournalEntry, PartnerPayout, UserReferralAttribution

        # Partner attributed to student + coupon
        partner = ReferralPartner.objects.create(
            user=User.objects.create_user(email="p3partner@porasuna.com", password="StrongPassword123!"),
            partner_code="P3PART",
            display_name="P3 Partner",
            phone="01744000099",
            default_commission_type="PERCENTAGE",
            default_commission_rate=Decimal("10.00"),
            status="ACTIVE",
        )
        self.coupon.partner = partner
        self.coupon.commission_enabled = True
        self.coupon.commission_type = "PERCENTAGE"
        self.coupon.commission_rate = Decimal("10.00")
        self.coupon.save()

        # 1. Create and fulfill discounted order via bKash (500 - 50 = 450 payable; default fee 1.5% = 6.75)
        order, _ = OrderFulfillmentService.create_order(
            user=self.student,
            ebook_ids=[str(self.ebook.id)],
            coupon_code="P3PROMO",
        )
        pay = Payment.objects.create(
            order=order,
            gateway="bkash",
            payment_id=f"P3_PAY_{uuid.uuid4().hex[:8]}",
            amount=order.payable_amount,
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(pay, f"P3TRX{uuid.uuid4().hex[:6].upper()}", {"ok": True}, verified_by=self.admin)

        je_order = JournalEntry.objects.filter(source_type="ORDER_SETTLED", order=order).first()
        self.assertIsNotNone(je_order)
        tb = compute_trial_balance()
        self.assertTrue(tb["is_balanced"])
        self.assertEqual(Decimal(tb["grand_total_debit"]), Decimal(tb["grand_total_credit"]))

        # 2. Mature commission & settle payout -> posts COMMISSION_APPROVED + PARTNER_PAYOUT_PAID
        rec = CommissionRecord.objects.get(order=order)
        rec.cooling_off_until = timezone.now() - timedelta(hours=1)
        rec.save(update_fields=["cooling_off_until"])
        matured = CommissionService.mature_pending_commissions()
        self.assertEqual(matured, 1)

        settle_res = self.client.post(
            "/api/v1/admin/payouts/settle",
            data=json.dumps({"partner_id": str(partner.id), "payment_method": "BKASH"}),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"p3_settle_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(settle_res.status_code, 200)
        self.assertEqual(PartnerPayout.objects.count(), 1)

        # 3. Partial refund -> posts REFUND_ISSUED + COMMISSION_CLAWBACK (both balanced)
        OrderFulfillmentService.refund_order(str(order.id), "Partial refund check", self.admin, amount=Decimal("100.00"))
        tb_after_refund = compute_trial_balance()
        self.assertTrue(tb_after_refund["is_balanced"])
        self.assertGreater(Decimal(tb_after_refund["grand_total_debit"]), Decimal("0.00"))

        # API endpoints return trial balance, accounts, journal & periods cleanly
        tb_api = self.client.get("/api/v1/admin/finance/trial-balance", **self.admin_headers)
        self.assertEqual(tb_api.status_code, 200)
        self.assertTrue(tb_api.json()["data"]["is_balanced"])

        jrnl_csv = self.client.get("/api/v1/admin/finance/journal?export=csv", **self.admin_headers)
        self.assertEqual(jrnl_csv.status_code, 200)
        self.assertIn("ORDER_SETTLED", jrnl_csv.content.decode("utf-8"))

        # 4. Backfill idempotency: running backfill again posts 0 new entries & stays balanced
        stats = backfill_historical_ledger()
        self.assertEqual(stats["orders_posted"], 0)
        self.assertEqual(stats["refunds_posted"], 0)
        self.assertTrue(compute_trial_balance()["is_balanced"])

        # 5. Period closing & locking enforcement
        period_key = timezone.localdate().strftime("%Y-%m")
        close_res = self.client.post(
            f"/api/v1/admin/finance/periods/{period_key}/close",
            data=json.dumps({"target_status": "CLOSED", "notes": "Month end close"}),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"p3_cls_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(close_res.status_code, 200)
        self.assertEqual(FinancialPeriod.objects.get(period_key=period_key).status, "CLOSED")

        # Normal order completion inside CLOSED period is blocked (PERIOD_CLOSED)
        ebook2 = EBook.objects.create(
            title="Optics Guide",
            slug=f"optics-{uuid.uuid4().hex[:6]}",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("300.00"),
            status="PUBLISHED",
        )
        ord2, _ = OrderFulfillmentService.create_order(user=self.student, ebook_ids=[str(ebook2.id)])
        pay2 = Payment.objects.create(order=ord2, gateway="manual_admin", payment_id=f"P3_BLK_{uuid.uuid4().hex[:6]}", amount=ord2.payable_amount, status="PENDING")
        with self.assertRaises(Exception) as ctx:
            OrderFulfillmentService.fulfill_order(pay2, f"P3BLK{uuid.uuid4().hex[:5]}", {}, verified_by=self.admin)
        self.assertEqual(getattr(ctx.exception, "code", None), "PERIOD_CLOSED")

        # Adjusting journal entry IS permitted inside CLOSED period
        adj_res = self.client.post(
            "/api/v1/admin/finance/journal/adjust",
            data=json.dumps({
                "entry_date": timezone.localdate().isoformat(),
                "description": "Month end bank charge accrual",
                "allow_closed_adjustment": True,
                "lines": [
                    {"account_code": "5010", "debit": 15.0, "credit": 0.0, "memo": "Accrual"},
                    {"account_code": "1030", "debit": 0.0, "credit": 15.0, "memo": "Bank charge"},
                ],
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"p3_adj_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(adj_res.status_code, 200)

        # Locking period blocks EVEN adjusting journal entries (PERIOD_LOCKED)
        lock_res = self.client.post(
            f"/api/v1/admin/finance/periods/{period_key}/close",
            data=json.dumps({"target_status": "LOCKED", "notes": "Permanent audit lock"}),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"p3_lck_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(lock_res.status_code, 200)
        adj_blocked = self.client.post(
            "/api/v1/admin/finance/journal/adjust",
            data=json.dumps({
                "entry_date": timezone.localdate().isoformat(),
                "description": "Should fail in locked period",
                "allow_closed_adjustment": True,
                "lines": [
                    {"account_code": "5010", "debit": 10.0, "credit": 0.0, "memo": "Test"},
                    {"account_code": "1030", "debit": 0.0, "credit": 10.0, "memo": "Test"},
                ],
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"p3_adj2_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(adj_blocked.status_code, 400)
        self.assertEqual(adj_blocked.json()["error"]["code"], "PERIOD_LOCKED")

    def test_finance_no_250_truncation_and_csv_formula_escaping(self):
        # Create 256 payments (> 250 legacy cap) + formula injection payload in sender_phone/order
        base_order = Order.objects.create(
            user=self.student,
            order_number="ORD-BULK-BASE",
            order_status="COMPLETED",
            subtotal_amount=Decimal("100.00"),
            discount_amount=Decimal("0.00"),
            payable_amount=Decimal("100.00"),
        )
        payments = []
        for idx in range(256):
            payments.append(
                Payment(
                    order=base_order,
                    gateway="manual_bkash",
                    payment_id=f"BULKPAY_{idx:04d}",
                    transaction_id=f"BULKTRX{idx:04d}",
                    amount=Decimal("100.00"),
                    status="SUCCESS",
                    sender_phone="=CMD|'/C calc'!A0" if idx == 0 else "01711000000",
                    verified_at=timezone.now(),
                )
            )
        Payment.objects.bulk_create(payments)

        page_11 = self.client.get("/api/v1/admin/finance/gateways?page=11&page_size=25", **self.admin_headers)
        self.assertEqual(page_11.status_code, 200)
        data = page_11.json()["data"]
        self.assertEqual(data["pagination"]["total"], 256)
        self.assertEqual(len(data["items"]), 6)

        csv_res = self.client.get("/api/v1/admin/finance/gateways?export=csv", **self.admin_headers)
        self.assertEqual(csv_res.status_code, 200)
        csv_text = csv_res.content.decode("utf-8")
        self.assertEqual(len([line for line in csv_text.strip().splitlines() if line]), 257)  # 1 header + 256 rows
        self.assertIn("'=CMD|'/C calc'!A0", csv_text)

    def test_automated_settlement_csv_reconciliation_and_discrepancies(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        today_d = timezone.localdate()
        # Internal payments on today_d for manual_bkash:
        # P1: MATCHED (Trx RECMATCH1, 500.00)
        # P2: AMOUNT_MISMATCH (Trx RECAMT1, sys 500 vs csv 450)
        # P3: FEE_VARIANCE (Trx RECFEE1, sys 500, exp fee 0, csv fee 25)
        # P4: MISSING_REMOTE (Trx RECMISS1, sys 500, omitted from CSV)
        for pid, trx in [
            ("REC_P1", "RECMATCH1"),
            ("REC_P2", "RECAMT1"),
            ("REC_P3", "RECFEE1"),
            ("REC_P4", "RECMISS1"),
        ]:
            ord_obj = Order.objects.create(
                user=self.student,
                order_number=f"ORD-{pid}",
                order_status="COMPLETED",
                subtotal_amount=Decimal("500.00"),
                discount_amount=Decimal("0.00"),
                payable_amount=Decimal("500.00"),
                completed_at=timezone.now(),
            )
            Payment.objects.create(
                order=ord_obj,
                gateway="manual_bkash",
                payment_id=pid,
                transaction_id=trx,
                amount=Decimal("500.00"),
                status="SUCCESS",
                verified_at=timezone.now(),
            )

        csv_body = (
            "transaction_id,receiving_account_number,gross_amount,fee_amount,net_amount\n"
            "RECMATCH1,01711111111,500.00,0.00,500.00\n"
            "RECAMT1,01711111111,450.00,0.00,450.00\n"
            "RECFEE1,01711111111,500.00,25.00,475.00\n"
            "RECUNKNOWN1,01711111111,300.00,0.00,300.00\n"
            "RECMATCH1,01711111111,500.00,0.00,500.00\n"
        ).encode("utf-8")
        upload = SimpleUploadedFile("bkash_settlement.csv", csv_body, content_type="text/csv")

        imp_res = self.client.post(
            "/api/v1/admin/finance/reconciliation/import",
            data={
                "gateway": "manual_bkash",
                "statement_date": today_d.isoformat(),
                "fee_tolerance": "1.00",
                "file": upload,
            },
            HTTP_IDEMPOTENCY_KEY=f"p3_rec_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(imp_res.status_code, 200)
        payload = imp_res.json()["data"]
        batch = payload["batch"]
        self.assertEqual(batch["matched_count"], 1)
        self.assertEqual(batch["discrepancy_count"], 5)  # AMT_MISMATCH + FEE_VARIANCE + UNMATCHED_EXT + DUP_ROW + MISSING_REMOTE
        self.assertEqual(batch["status"], "DISCREPANCIES")

        statuses = {r["transaction_id"]: r["match_status"] for r in payload["rows"]}
        self.assertEqual(statuses["RECAMT1"], "AMOUNT_MISMATCH")
        self.assertEqual(statuses["RECFEE1"], "FEE_VARIANCE")
        self.assertEqual(statuses["RECUNKNOWN1"], "UNMATCHED_EXTERNAL")
        self.assertEqual(statuses["RECMISS1"], "MISSING_REMOTE")
        self.assertTrue(any(r["match_status"] == "DUPLICATE_ROW" for r in payload["rows"]))

        # Resolve all discrepancy rows -> batch transitions to RECONCILED
        for r in payload["rows"]:
            if r["match_status"] != "MATCHED":
                rres = self.client.post(
                    f"/api/v1/admin/finance/reconciliation/rows/{r['id']}/resolve",
                    data=json.dumps({"notes": "Verified by finance auditor"}),
                    content_type="application/json",
                    HTTP_IDEMPOTENCY_KEY=f"p3_res_{uuid.uuid4().hex[:6]}",
                    **self.admin_headers,
                )
                self.assertEqual(rres.status_code, 200)

        detail_res = self.client.get(f"/api/v1/admin/finance/reconciliation/batches/{batch['id']}", **self.admin_headers)
        self.assertEqual(detail_res.status_code, 200)
        self.assertEqual(detail_res.json()["data"]["batch"]["status"], "RECONCILED")


class Phase4ScalabilityGatewayFraudCurrencyTests(TestCase):
    """Phase 4 Verification: Pluggable gateway registry, fraud velocity/probe blocking & multi-currency FX snapshots."""

    def setUp(self):
        cache.clear()
        self.client = Client()
        Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "Super Admin"})
        Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "Customer"})
        self.admin = User.objects.create_superuser(
            email="p4admin@porasuna.com",
            phone="01766000001",
            password="StrongPassword123!",
            first_name="P4Admin",
        )
        UserRole.objects.create(user=self.admin, role_id="SUPER_ADMIN")
        self.student = User.objects.create_user(
            email="p4student@porasuna.com",
            phone="01766000002",
            password="StrongPassword123!",
            first_name="P4Student",
        )
        UserRole.objects.create(user=self.student, role_id="CUSTOMER")
        admin_tok = AuthService.login(identifier=self.admin.email, password="StrongPassword123!", fingerprint="fp_p4_a")["access_token"]
        cust_tok = AuthService.login(identifier=self.student.email, password="StrongPassword123!", fingerprint="fp_p4_c")["access_token"]
        self.admin_headers = {"HTTP_AUTHORIZATION": f"Bearer {admin_tok}"}
        self.cust_headers = {"HTTP_AUTHORIZATION": f"Bearer {cust_tok}"}

        self.cat = EBookCategory.objects.create(name="Chem", slug=f"chem-{uuid.uuid4().hex[:6]}")
        self.author = EBookAuthor.objects.create(name="Karim Sir")
        self.ebook = EBook.objects.create(
            title="Organic Chemistry",
            slug=f"org-{uuid.uuid4().hex[:6]}",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("400.00"),
            status="PUBLISHED",
        )

    def test_pluggable_gateway_registry_and_capabilities_api(self):
        from apps.commerce.gateways import PaymentGatewayAdapter, GatewayCapabilities, GatewayRegistry, gateway_registry

        codes = [a.gateway_code for a in gateway_registry.list_adapters()]
        for expected in ("bkash", "nagad", "manual_bkash", "merchant_bkash", "manual_nagad", "merchant_nagad", "sslcommerz"):
            self.assertIn(expected, codes)

        cap_res = self.client.get("/api/v1/admin/gateways/capabilities", **self.admin_headers)
        self.assertEqual(cap_res.status_code, 200)
        self.assertGreaterEqual(len(cap_res.json()["data"]["gateways"]), 7)

        # Registering a new gateway adapter extends the registry cleanly without modifying core code
        class StripeStubAdapter(PaymentGatewayAdapter):
            gateway_code = "stripe"
            display_name = "Stripe Global Cards"
            capabilities = GatewayCapabilities(supports_online_redirect=True, supported_currencies=("USD", "EUR"))

            def create_intent(self, order, **kwargs):
                return None

            def execute_and_verify(self, payment, **kwargs):
                return None

        custom_reg = GatewayRegistry()
        custom_reg.register(StripeStubAdapter())
        self.assertEqual(custom_reg.get_or_raise("stripe").capabilities.supported_currencies, ("USD", "EUR"))

    def test_fraud_velocity_duplicate_trx_monitoring_and_admin_review(self):
        from apps.commerce.fraud import FraudMonitoringService
        from apps.commerce.models import PaymentReceivingAccount, RiskAlert
        from apps.core_platform.models import PlatformSetting
        from apps.commerce.services import CartService

        # Seed existing completed TrxID + manual receiving account
        existing_ord, _ = OrderFulfillmentService.create_order(user=self.admin, ebook_ids=[str(self.ebook.id)])
        Payment.objects.create(
            order=existing_ord,
            gateway="manual_bkash",
            payment_id="P4_EXIST_01",
            transaction_id="USEDTRX4444",
            amount=Decimal("400.00"),
            status="SUCCESS",
        )
        # Create 6 recent orders for student to trigger VELOCITY_USER (+35) + duplicate TrxID (+60) -> score 95 >= 90 auto-block!
        for i in range(6):
            Order.objects.create(
                user=self.student,
                order_number=f"ORD-VEL-{i}",
                order_status="PENDING",
                subtotal_amount=Decimal("100.00"),
                discount_amount=Decimal("0.00"),
                payable_amount=Decimal("100.00"),
            )

        res = FraudMonitoringService.evaluate_checkout_risk(
            user=self.student,
            ip_address="203.0.113.10",
            transaction_id="USEDTRX4444",
            sender_phone="01711111111",
            raise_on_block=False,
        )
        self.assertEqual(res["action"], "BLOCK")
        self.assertGreaterEqual(res["risk_score"], 90)
        self.assertTrue(RiskAlert.objects.filter(user=self.student, status="BLOCKED").exists())

        # Blocked actor hitting /checkout/manual receives 429 FRAUD_RISK_BLOCKED
        PlatformSetting.objects.update_or_create(
            id="payment_gateways_config",
            defaults={
                "value": {
                    "manual_enabled": True,
                    "manual_bkash_enabled": True,
                    "bkash_account_number": "01711111111",
                },
                "is_public": True,
            },
        )
        PaymentReceivingAccount.objects.get_or_create(
            method="BKASH",
            account_type="personal",
            account_number="01711111111",
            defaults={"is_active": True},
        )
        CartService.add_item(self.student, str(self.ebook.id))
        blk_res = self.client.post(
            "/api/v1/checkout/manual",
            data=json.dumps({
                "payment_method": "manual_bkash",
                "sender_phone": "01711111111",
                "transaction_id": "USEDTRX4444",
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"p4_blk_{uuid.uuid4().hex[:6]}",
            **self.cust_headers,
        )
        self.assertEqual(blk_res.status_code, 429)
        self.assertEqual(blk_res.json()["error"]["code"], "FRAUD_RISK_BLOCKED")

        # Admin reviews alert via /admin/finance/risk-alerts/{id}/review
        list_alerts = self.client.get("/api/v1/admin/finance/risk-alerts?status=BLOCKED", **self.admin_headers)
        self.assertEqual(list_alerts.status_code, 200)
        alert_id = list_alerts.json()["data"]["items"][0]["id"]
        rev = self.client.post(
            f"/api/v1/admin/finance/risk-alerts/{alert_id}/review",
            data=json.dumps({"status_target": "CONFIRMED_FRAUD", "notes": "Velocity + stolen TrxID"}),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"p4_rev_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(rev.status_code, 200)
        self.assertEqual(rev.json()["data"]["status"], "CONFIRMED_FRAUD")

    def test_multi_currency_fx_snapshots_and_base_bdt_conversion(self):
        from apps.commerce.currency import convert_to_base_bdt, resolve_fx_snapshot

        fx_res = self.client.post(
            "/api/v1/admin/finance/currency-rates",
            data=json.dumps({"rates": {"USD": 122.5, "EUR": 132.0}}),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"p4_fx_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(fx_res.status_code, 200)
        self.assertEqual(resolve_fx_snapshot("USD"), Decimal("122.500000"))
        self.assertEqual(convert_to_base_bdt(Decimal("10.00"), "USD"), Decimal("1225.00"))

        order, _ = OrderFulfillmentService.create_order(user=self.student, ebook_ids=[str(self.ebook.id)])
        self.assertEqual(order.base_currency, "BDT")
        self.assertEqual(order.fx_rate_snapshot, Decimal("1.000000"))
        self.assertEqual(order.base_payable_amount, order.payable_amount)


class IndividualLedgerAndPartySubLedgerTests(TestCase):
    """
    Comprehensive tests for Individual Account Ledger, Account Hierarchy (Parent/Child/Control),
    Party-wise Sub-Ledger Management, Date-Preset Filtering, Opening/Running/Closing Balances,
    GL-to-Subledger Reconciliation, Unified Search, Exports (PDF/XLSX/CSV) & RBAC.
    """

    def setUp(self):
        cache.clear()
        self.client = Client()
        Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "Super Admin"})
        Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "Customer"})
        self.admin = User.objects.create_superuser(
            email="subadmin@porasuna.com",
            phone="01755000001",
            password="StrongPassword123!",
            first_name="LedgerAdmin",
        )
        UserRole.objects.create(user=self.admin, role_id="SUPER_ADMIN")
        self.student = User.objects.create_user(
            email="substudent@porasuna.com",
            phone="01755000002",
            password="StrongPassword123!",
            first_name="Rahim",
            last_name="Uddin",
        )
        UserRole.objects.create(user=self.student, role_id="CUSTOMER")
        admin_tok = AuthService.login(identifier=self.admin.email, password="StrongPassword123!", fingerprint="fp_sl_a")["access_token"]
        cust_tok = AuthService.login(identifier=self.student.email, password="StrongPassword123!", fingerprint="fp_sl_s")["access_token"]
        self.admin_headers = {"HTTP_AUTHORIZATION": f"Bearer {admin_tok}"}
        self.cust_headers = {"HTTP_AUTHORIZATION": f"Bearer {cust_tok}"}

        self.cat = EBookCategory.objects.create(name="Chemistry", slug=f"chem-{uuid.uuid4().hex[:6]}")
        self.author = EBookAuthor.objects.create(name="Karim Sir")
        self.ebook = EBook.objects.create(
            title="Organic Chemistry Mastery",
            slug=f"org-{uuid.uuid4().hex[:6]}",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("400.00"),
            status="PUBLISHED",
        )

    def test_account_hierarchy_individual_ledger_dates_and_exports(self):
        from apps.commerce.accounting import ensure_default_chart_of_accounts, post_journal_entry
        ensure_default_chart_of_accounts()

        # 1. Create a custom child account under 2050 Vendor Payables + verify cycle rejection
        create_acc = self.client.post(
            "/api/v1/admin/finance/accounts",
            data=json.dumps({
                "code": "2051",
                "name": "Printing & Publishing Vendors",
                "account_type": "LIABILITY",
                "account_scope": "SUB_LEDGER",
                "parent_code": "2050",
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"sl_acc_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(create_acc.status_code, 200)
        self.assertEqual(create_acc.json()["data"]["parent_code"], "2050")
        self.assertEqual(create_acc.json()["data"]["party_category"], "VENDOR")

        # Self/circular parent hierarchy must be blocked cleanly
        cyc_res = self.client.patch(
            "/api/v1/admin/finance/accounts/2050",
            data=json.dumps({"parent_code": "2051"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(cyc_res.status_code, 400)
        self.assertEqual(cyc_res.json()["error"]["code"], "CIRCULAR_ACCOUNT_HIERARCHY")

        # 2. Post chronological entries across previous month and current month on Cash 1015
        today = timezone.localdate()
        prev_day = today - timedelta(days=35)
        post_journal_entry(
            entry_date=prev_day,
            source_type="ADJUSTMENT",
            source_id="OPEN-TEST-1",
            idempotency_key="SL_CASH_1",
            description="Prior month bKash deposit",
            lines=[
                {"account_code": "1015", "debit": Decimal("1000.00"), "credit": Decimal("0.00"), "memo": "Prior inflow"},
                {"account_code": "3010", "debit": Decimal("0.00"), "credit": Decimal("1000.00"), "memo": "Prior equity"},
            ],
            is_adjusting=True,
            posted_by=self.admin,
        )
        post_journal_entry(
            entry_date=today,
            source_type="ADJUSTMENT",
            source_id="TRX-CUR-2",
            idempotency_key="SL_CASH_2",
            description="Current day bKash expense payout",
            lines=[
                {"account_code": "5010", "debit": Decimal("250.00"), "credit": Decimal("0.00"), "memo": "Gateway fee"},
                {"account_code": "1015", "debit": Decimal("0.00"), "credit": Decimal("250.00"), "memo": "Paid fee"},
            ],
            is_adjusting=True,
            posted_by=self.admin,
        )

        # Query date range excluding prior month -> Opening Balance MUST equal 1000.00 DR, Closing 750.00 DR
        l_today = self.client.get(
            "/api/v1/admin/finance/accounts/1015/ledger?date_preset=today",
            **self.admin_headers,
        )
        self.assertEqual(l_today.status_code, 200)
        d = l_today.json()["data"]
        self.assertEqual(d["account"]["code"], "1015")
        self.assertEqual(d["summary"]["opening_balance"], "1000.00")
        self.assertEqual(d["summary"]["opening_balance_side"], "DR")
        self.assertEqual(d["summary"]["total_debit"], "0.00")
        self.assertEqual(d["summary"]["total_credit"], "250.00")
        self.assertEqual(d["summary"]["closing_balance"], "750.00")
        self.assertEqual(d["summary"]["closing_balance_side"], "DR")
        self.assertEqual(len(d["transactions"]), 1)
        self.assertEqual(d["transactions"][0]["running_balance"], "750.00")
        self.assertIn("5010", d["transactions"][0]["related_account"])

        # Side filter & voucher filter check
        l_all_dr = self.client.get(
            "/api/v1/admin/finance/accounts/1015/ledger?date_preset=all&dc_side=DEBIT",
            **self.admin_headers,
        )
        self.assertEqual(l_all_dr.status_code, 200)
        self.assertEqual(len(l_all_dr.json()["data"]["transactions"]), 1)
        self.assertEqual(l_all_dr.json()["data"]["transactions"][0]["running_balance"], "1000.00")

        # 3. Verify PDF, XLSX and CSV exports
        pdf_res = self.client.get("/api/v1/admin/finance/accounts/1015/ledger?export=pdf", **self.admin_headers)
        self.assertEqual(pdf_res.status_code, 200)
        self.assertTrue(pdf_res["Content-Type"].startswith("application/pdf"))
        self.assertTrue(pdf_res.content.startswith(b"%PDF-"))

        xlsx_res = self.client.get("/api/v1/admin/finance/accounts/1015/ledger?export=xlsx", **self.admin_headers)
        self.assertEqual(xlsx_res.status_code, 200)
        self.assertTrue(xlsx_res.content.startswith(b"PK\x03\x04"))

        csv_res = self.client.get("/api/v1/admin/finance/accounts/1015/ledger?export=csv", **self.admin_headers)
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("1000.00", csv_res.content.decode("utf-8"))

    def test_party_subledger_auto_linking_opening_balance_reconciliation_and_rbac(self):
        from apps.commerce.accounting import compute_trial_balance
        from apps.commerce.commission_services import CommissionService
        from apps.commerce.models import AccountingParty, CommissionRecord

        # 1. Partner + Student Commerce Flow auto-links Parties & Reconciles 100%
        partner_user = User.objects.create_user(email="slpartner@porasuna.com", password="StrongPassword123!")
        partner = ReferralPartner.objects.create(
            user=partner_user,
            partner_code="SLPART01",
            display_name="SubLedger Partner",
            phone="01755000099",
            default_commission_type="PERCENTAGE",
            default_commission_rate=Decimal("10.00"),
            status="ACTIVE",
        )
        coupon = Coupon.objects.create(
            code="SLPROMO",
            discount_type="FIXED",
            discount_value=Decimal("50.00"),
            partner=partner,
            commission_enabled=True,
            commission_type="PERCENTAGE",
            commission_rate=Decimal("10.00"),
            valid_from=timezone.now() - timedelta(days=1),
            valid_until=timezone.now() + timedelta(days=5),
            is_active=True,
        )
        order, _ = OrderFulfillmentService.create_order(
            user=self.student,
            ebook_ids=[str(self.ebook.id)],
            coupon_code="SLPROMO",
        )
        pay = Payment.objects.create(
            order=order,
            gateway="bkash",
            payment_id=f"SL_PAY_{uuid.uuid4().hex[:8]}",
            amount=order.payable_amount,
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(pay, f"SLTRX{uuid.uuid4().hex[:6].upper()}", {"ok": True}, verified_by=self.admin)

        rec = CommissionRecord.objects.get(order=order)
        rec.cooling_off_until = timezone.now() - timedelta(hours=1)
        rec.save(update_fields=["cooling_off_until"])
        CommissionService.mature_pending_commissions()

        # Check auto-created Student and Partner parties
        stu_party = AccountingParty.objects.filter(user=self.student, category="STUDENT").first()
        ptr_party = AccountingParty.objects.filter(partner=partner, category="PARTNER").first()
        self.assertIsNotNone(stu_party)
        self.assertIsNotNone(ptr_party)

        # Student ledger shows Order Billed (DR 350.00) & Payment Received (CR 350.00) -> Closing Balance 0.00
        stu_ledger = self.client.get(
            f"/api/v1/admin/finance/parties/{stu_party.party_code}/ledger",
            **self.admin_headers,
        )
        self.assertEqual(stu_ledger.status_code, 200)
        sd = stu_ledger.json()["data"]
        self.assertEqual(sd["summary"]["total_debit"], "350.00")
        self.assertEqual(sd["summary"]["total_credit"], "350.00")
        self.assertEqual(sd["summary"]["closing_balance"], "0.00")

        # Partner ledger shows Commission Earned (CR 35.00)
        ptr_ledger = self.client.get(
            f"/api/v1/admin/finance/parties/{ptr_party.party_code}/ledger",
            **self.admin_headers,
        )
        self.assertEqual(ptr_ledger.status_code, 200)
        pd = ptr_ledger.json()["data"]
        self.assertEqual(pd["summary"]["total_credit"], "35.00")
        self.assertEqual(pd["summary"]["closing_balance"], "35.00")
        self.assertEqual(pd["summary"]["closing_balance_side"], "CR")

        # 2. Manual Vendor Party with Opening Balance creates balanced PARTY_OPENING journal
        v_res = self.client.post(
            "/api/v1/admin/finance/parties",
            data=json.dumps({
                "party_code": "VND-TEST-01",
                "full_name": "Dhaka Paper Suppliers Ltd.",
                "category": "VENDOR",
                "contact_number": "01811223344",
                "opening_balance": 12000.0,
                "opening_balance_type": "CREDIT",
                "opening_balance_date": timezone.localdate().isoformat(),
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"sl_vnd_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(v_res.status_code, 200)
        v_id = v_res.json()["data"]["id"]
        self.assertEqual(v_res.json()["data"]["current_balance"], "12000.00")
        self.assertEqual(v_res.json()["data"]["current_balance_side"], "CR")

        # Unified search finds Vendor by code OR name
        srch = self.client.get("/api/v1/admin/finance/ledger-search?q=Dhaka%20Paper", **self.admin_headers)
        self.assertEqual(srch.status_code, 200)
        self.assertEqual(len(srch.json()["data"]["parties"]), 1)
        self.assertEqual(srch.json()["data"]["parties"][0]["party_code"], "VND-TEST-01")

        # Posting manual adjustment to CONTROL account without party_id must be rejected cleanly
        bad_adj = self.client.post(
            "/api/v1/admin/finance/journal/adjust",
            data=json.dumps({
                "entry_date": timezone.localdate().isoformat(),
                "description": "Orphan vendor bill without party",
                "lines": [
                    {"account_code": "5010", "debit": 100.0, "credit": 0.0, "memo": "Exp"},
                    {"account_code": "2050", "debit": 0.0, "credit": 100.0, "memo": "Missing party"},
                ],
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"sl_bad_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(bad_adj.status_code, 400)
        self.assertEqual(bad_adj.json()["error"]["code"], "PARTY_REQUIRED_FOR_CONTROL_ACCOUNT")

        # With party_id succeeds & stays 100% reconciled
        good_adj = self.client.post(
            "/api/v1/admin/finance/journal/adjust",
            data=json.dumps({
                "entry_date": timezone.localdate().isoformat(),
                "description": "Printing bill settled to vendor sub-ledger",
                "lines": [
                    {"account_code": "2050", "debit": 2000.0, "credit": 0.0, "memo": "Part payment", "party_id": v_id},
                    {"account_code": "1030", "debit": 0.0, "credit": 2000.0, "memo": "Paid from clearing"},
                ],
            }),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=f"sl_good_{uuid.uuid4().hex[:6]}",
            **self.admin_headers,
        )
        self.assertEqual(good_adj.status_code, 200)

        v_ledger = self.client.get("/api/v1/admin/finance/parties/VND-TEST-01/ledger", **self.admin_headers)
        self.assertEqual(v_ledger.status_code, 200)
        self.assertEqual(v_ledger.json()["data"]["summary"]["closing_balance"], "10000.00")

        # 3. Verify Control Account Reconciliation & Trial Balance Parity
        rec_res = self.client.get("/api/v1/admin/finance/subledger-reconciliation", **self.admin_headers)
        self.assertEqual(rec_res.status_code, 200)
        self.assertTrue(rec_res.json()["data"]["all_reconciled"])
        for ctrl in rec_res.json()["data"]["controls"]:
            self.assertEqual(ctrl["unallocated_variance"], "0.00")
            self.assertTrue(ctrl["is_reconciled"])

        self.assertTrue(compute_trial_balance()["is_balanced"])

        # Party PDF export works
        v_pdf = self.client.get("/api/v1/admin/finance/parties/VND-TEST-01/ledger?export=pdf", **self.admin_headers)
        self.assertEqual(v_pdf.status_code, 200)
        self.assertTrue(v_pdf.content.startswith(b"%PDF-"))

        # 4. Strict RBAC: unauthorized student must receive 403
        self.assertEqual(
            self.client.get("/api/v1/admin/finance/accounts/1015/ledger", **self.cust_headers).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/api/v1/admin/finance/parties", **self.cust_headers).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/api/v1/admin/finance/subledger-reconciliation", **self.cust_headers).status_code,
            403,
        )


class PhaseCNagadProductionGuardTests(TestCase):
    """Phase C: Verify simulated online Nagad checkout & callback fail closed in production."""

    def setUp(self):
        self.client = Client()
        self.customer = User.objects.create_user(
            email="nagad_prod_test@porasuna.com",
            phone="+8801711118888",
            password="Password@2026",
            first_name="Prod",
        )
        cat = EBookCategory.objects.create(name="NgCat", slug="ng-cat")
        auth = EBookAuthor.objects.create(name="NgAuth", slug="ng-auth")
        self.book = EBook.objects.create(
            title="Prod Nagad Book",
            slug="prod-nagad-book",
            category=cat,
            author=auth,
            regular_price=Decimal("300.00"),
            status="PUBLISHED",
        )

    def test_simulated_nagad_blocked_in_production_even_with_credentials_set(self):
        import os
        from unittest.mock import patch
        from django.test import override_settings
        from apps.core_platform.models import PlatformSetting
        from apps.core_platform.tokens import sign_payload

        PlatformSetting.objects.update_or_create(
            id="payment_gateways_config",
            defaults={"value": {"nagad_enabled": True, "bkash_enabled": True}},
        )
        tok = sign_payload({"sub": str(self.customer.id), "roles": ["CUSTOMER"], "ver": 0}, "access", expires_in=300)
        order, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.book.id)])
        pay = Payment.objects.create(
            order=order,
            gateway="nagad",
            payment_id="NGD_PRODGATE1",
            amount=order.payable_amount,
            currency="BDT",
            status="PENDING",
        )
        with override_settings(DEBUG=False, TESTING=False), patch.dict(
            os.environ,
            {
                "ENVIRONMENT": "production",
                "TESTING": "",
                "NAGAD_MERCHANT_ID": "test_merchant",
                "NAGAD_PUBLIC_KEY": "pub",
                "NAGAD_PRIVATE_KEY": "priv",
            },
            clear=False,
        ):
            chk_res = self.client.post(
                "/api/v1/checkout/nagad/create-payment",
                data=json.dumps({"ebook_ids": [str(self.book.id)]}),
                content_type="application/json",
                HTTP_AUTHORIZATION=f"Bearer {tok}",
                HTTP_IDEMPOTENCY_KEY="idemp_ngd_prod_chk",
            )
            self.assertEqual(chk_res.status_code, 400)
            self.assertEqual(chk_res.json()["error"]["code"], "NAGAD_GATEWAY_UNAVAILABLE")

            cb_res = self.client.post(
                "/api/v1/checkout/bkash/callback",
                data=json.dumps({"paymentID": pay.payment_id, "gateway": "nagad", "status": "success"}),
                content_type="application/json",
                HTTP_AUTHORIZATION=f"Bearer {tok}",
            )
            self.assertEqual(cb_res.status_code, 400)
            self.assertEqual(cb_res.json()["error"]["code"], "NAGAD_GATEWAY_UNAVAILABLE")

        order.refresh_from_db()
        self.assertEqual(order.order_status, "PENDING")
        self.assertFalse(BookEntitlement.objects.filter(user=self.customer, ebook=self.book, status="ACTIVE").exists())


class PhaseDReliabilityAndAccountingTests(TestCase):
    """Phase D: Verify combo entitlement preservation, non-atomic gateway refund resilience, and partial validation."""

    def setUp(self):
        cache.clear()
        self.client = Client()
        self.admin_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "সুপার অ্যাডমিন"})
        self.admin = User.objects.create_user(
            email="phase_d_admin@porasuna.com",
            phone="+8801711009901",
            password="Password@2026",
            first_name="Admin",
            is_staff=True,
            is_superuser=True,
        )
        UserRole.objects.create(user=self.admin, role=self.admin_role)
        self.customer = User.objects.create_user(
            email="phase_d_cust@porasuna.com",
            phone="+8801711009902",
            password="Password@2026",
            first_name="Student",
        )
        cat = EBookCategory.objects.create(name="PhaseDCat", slug="phase-d-cat")
        auth = EBookAuthor.objects.create(name="PhaseDAuth", slug="phase-d-auth")
        self.book_a = EBook.objects.create(
            title="Phase D Book A",
            slug="phase-d-book-a",
            category=cat,
            author=auth,
            regular_price=Decimal("200.00"),
            status="PUBLISHED",
        )
        self.book_b = EBook.objects.create(
            title="Phase D Book B",
            slug="phase-d-book-b",
            category=cat,
            author=auth,
            regular_price=Decimal("300.00"),
            status="PUBLISHED",
        )
        self.draft_book = EBook.objects.create(
            title="Phase D Draft Book",
            slug="phase-d-draft-book",
            category=cat,
            author=auth,
            regular_price=Decimal("150.00"),
            status="DRAFT",
        )

    def test_combo_refund_preserves_previously_owned_entitlement_order_fk(self):
        from apps.ebooks.models import EBookCombo

        # 1. Customer purchases Book A individually
        o1, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.book_a.id)])
        p1 = Payment.objects.create(
            order=o1,
            gateway="bkash",
            payment_id="PD_PAY_1",
            amount=o1.payable_amount,
            currency="BDT",
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(p1, "PD_TRX_1", {"sim": True})

        # 2. Customer buys Combo (Book A + Book B)
        combo = EBookCombo.objects.create(
            title="AB Combo",
            slug="phase-d-ab-combo",
            regular_price=Decimal("500.00"),
            combo_price=Decimal("400.00"),
            is_active=True,
        )
        combo.ebooks.add(self.book_a, self.book_b)
        o2, _ = OrderFulfillmentService.create_combo_order(user=self.customer, combo_id=str(combo.id))
        p2 = Payment.objects.create(
            order=o2,
            gateway="bkash",
            payment_id="PD_PAY_2",
            amount=o2.payable_amount,
            currency="BDT",
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(p2, "PD_TRX_2", {"sim": True})

        ent_a = BookEntitlement.objects.get(user=self.customer, ebook=self.book_a)
        ent_b = BookEntitlement.objects.get(user=self.customer, ebook=self.book_b)
        self.assertEqual(ent_a.order_id, o1.id)
        self.assertEqual(ent_b.order_id, o2.id)

        # 3. Refund Combo Order: Book B must be REVOKED, Book A MUST remain ACTIVE
        OrderFulfillmentService.refund_order(str(o2.id), "Combo refund", self.admin)
        ent_a.refresh_from_db()
        ent_b.refresh_from_db()
        self.assertEqual(ent_a.status, "ACTIVE")
        self.assertEqual(ent_b.status, "REVOKED")

    def test_live_bkash_refund_failure_marks_pending_rejected_without_revocation(self):
        from unittest.mock import patch
        from apps.commerce.models import JournalEntry
        from apps.core_platform.exceptions import PorasunaException

        order, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.book_a.id)])
        payment = Payment.objects.create(
            order=order,
            gateway="bkash",
            payment_id="PD_LIVE_PAY",
            amount=order.payable_amount,
            currency="BDT",
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(payment, "PD_LIVE_TRX", {"live": True})

        with (
            patch.object(BKashPaymentGateway, "is_simulated_mode", return_value=False),
            patch.object(
                BKashPaymentGateway,
                "_execute_live_refund",
                side_effect=PorasunaException(code="BKASH_REFUND_ERROR", message="Gateway timeout", status=502),
            ),
        ):
            with self.assertRaises(PorasunaException):
                OrderFulfillmentService.refund_order(str(order.id), "Live failure test", self.admin)

        order.refresh_from_db()
        ent = BookEntitlement.objects.get(user=self.customer, ebook=self.book_a)
        self.assertEqual(order.order_status, "COMPLETED")
        self.assertEqual(ent.status, "ACTIVE")
        self.assertTrue(Refund.objects.filter(order=order, status="REJECTED").exists())
        self.assertFalse(JournalEntry.objects.filter(order=order, source_type="REFUND_ISSUED").exists())

    def test_create_order_rejects_partial_draft_ebook_ids_atomically(self):
        from apps.core_platform.exceptions import PorasunaException

        Coupon.objects.create(
            code="PHASED10",
            discount_type="FIXED",
            discount_value=Decimal("10.00"),
            is_active=True,
            valid_from=timezone.now() - timedelta(days=1),
            valid_until=timezone.now() + timedelta(days=5),
        )
        initial_orders = Order.objects.count()
        with self.assertRaises(PorasunaException) as ctx:
            OrderFulfillmentService.create_order(
                user=self.customer,
                ebook_ids=[str(self.book_a.id), str(self.draft_book.id)],
                coupon_code="PHASED10",
            )
        self.assertEqual(ctx.exception.code, "NO_VALID_EBOOKS")
        self.assertEqual(Order.objects.count(), initial_orders)
        self.assertEqual(CouponReservation.objects.filter(user=self.customer).count(), 0)

    def test_coupon_usages_pagination_and_partial_refund_admin_save(self):
        from django.contrib.admin.sites import AdminSite
        from apps.commerce.admin import RefundAdmin
        from apps.core_platform.tokens import sign_payload

        tok = sign_payload({"sub": str(self.admin.id), "roles": ["SUPER_ADMIN"], "ver": 0}, "access", expires_in=300)
        res = self.client.get(
            "/api/v1/admin/coupon-usages?page=1&page_size=2",
            HTTP_AUTHORIZATION=f"Bearer {tok}",
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertIsInstance(body["data"], list)
        self.assertEqual(body["meta"]["pagination"]["page_size"], 2)

        order, _ = OrderFulfillmentService.create_order(user=self.customer, ebook_ids=[str(self.book_a.id)])
        payment = Payment.objects.create(
            order=order,
            gateway="manual_admin",
            payment_id="PD_PART_PAY",
            amount=order.payable_amount,
            currency="BDT",
            status="PENDING",
        )
        OrderFulfillmentService.fulfill_order(payment, "PD_PART_TRX", {"admin": True})

        admin_instance = RefundAdmin(Refund, AdminSite())
        partial_ref = Refund(
            order=order,
            payment=payment,
            amount=Decimal("50.00"),
            reason="Partial goodwill",
            status="COMPLETED",
        )

        class _DummyReq:
            user = self.admin

        admin_instance.save_model(_DummyReq(), partial_ref, None, False)
        order.refresh_from_db()
        inv = Invoice.objects.get(order=order)
        ent = BookEntitlement.objects.get(user=self.customer, ebook=self.book_a)
        self.assertEqual(order.order_status, "COMPLETED")
        self.assertEqual(inv.receipt_status, "PARTIALLY_REFUNDED")
        self.assertEqual(ent.status, "ACTIVE")


class SmsPaymentWebhookTestCase(TestCase):
    """Tests for Android SMS listener webhook security, MFS parsing, and bidirectional auto-matching."""

    WEBHOOK_SECRET = "porasuna_sms_webhook_test_secret_key_2026"

    def setUp(self):
        from apps.users_auth.models import Role, User, UserRole
        from apps.users_auth.services import AuthService
        from apps.ebooks.models import EBook, EBookAuthor, EBookCategory

        cache.clear()
        self.client = Client()
        self.admin_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "অ্যাডমিন"})
        self.customer_role, _ = Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "গ্রাহক"})

        self.admin = User.objects.create_user(
            email="sms_admin@porasuna.com",
            phone="+8801710000951",
            password="StrongPass@2026!",
            first_name="SMS",
            last_name="Admin",
            is_staff=True,
            is_superuser=True,
        )
        UserRole.objects.get_or_create(user=self.admin, role=self.admin_role)

        self.student = User.objects.create_user(
            email="sms_student@porasuna.com",
            phone="+8801710000952",
            password="StrongPass@2026!",
            first_name="Rahim",
            last_name="Student",
        )
        UserRole.objects.get_or_create(user=self.student, role=self.customer_role)

        self.admin_headers = {
            "HTTP_AUTHORIZATION": f"Bearer {AuthService.login(identifier=self.admin.email, password='StrongPass@2026!', fingerprint='fp_sms_admin')['access_token']}"
        }
        self.student_headers = {
            "HTTP_AUTHORIZATION": f"Bearer {AuthService.login(identifier=self.student.email, password='StrongPass@2026!', fingerprint='fp_sms_student')['access_token']}"
        }

        self.cat = EBookCategory.objects.create(name="SMS Cat", slug="sms-test-cat")
        self.author = EBookAuthor.objects.create(name="SMS Author", slug="sms-test-auth")
        self.book_500 = EBook.objects.create(
            title="বিকাশ অটো ভেরিফাই গাইড",
            slug="bkash-auto-verify-guide",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("500.00"),
            status="PUBLISHED",
        )
        self.book_300 = EBook.objects.create(
            title="নগদ অটো ভেরিফাই গাইড",
            slug="nagad-auto-verify-guide",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("300.00"),
            status="PUBLISHED",
        )
        self.book_450 = EBook.objects.create(
            title="ফিজিক্স প্র্যাকটিস শিট",
            slug="physics-practice-sheet",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("450.00"),
            status="PUBLISHED",
        )

        # Configure personal bKash & personal Nagad receiving accounts
        self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "BKASH", "account_type": "personal", "account_number": "01711000801"}),
            content_type="application/json",
            **self.admin_headers,
        )
        self.client.post(
            "/api/v1/admin/manual-payments/accounts",
            data=json.dumps({"method": "NAGAD", "account_type": "personal", "account_number": "01811000802"}),
            content_type="application/json",
            **self.admin_headers,
        )

    def _post_sms_webhook(self, payload: dict, *, secret: str = None, timestamp: str = None, signature: str = None):
        import hashlib
        import hmac as _hmac
        import time

        body_bytes = json.dumps(payload).encode("utf-8")
        sec = self.WEBHOOK_SECRET if secret is None else secret
        ts = str(int(time.time())) if timestamp is None else timestamp
        if signature is None:
            signed_bytes = (f"{ts}.".encode("utf-8") + body_bytes) if ts else body_bytes
            sig = _hmac.new(sec.encode("utf-8"), signed_bytes, hashlib.sha256).hexdigest()
        else:
            sig = signature

        headers = {"HTTP_X_SIGNATURE": sig}
        if ts:
            headers["HTTP_X_TIMESTAMP"] = ts

        return self.client.post(
            "/api/v1/webhooks/sms-payment",
            data=body_bytes,
            content_type="application/json",
            **headers,
        )

    def test_webhook_security_and_outgoing_filtering(self):
        import time
        from django.test import override_settings
        from apps.commerce.models import IncomingSmsPayment

        payload = {
            "sender_id": "bKash",
            "body": "You have received Tk 500.00 from 01711223344. Fee Tk 0.00. Balance Tk 1,500.00. TrxID BK11AA22BB",
        }

        # 1. Fail closed when secret is empty
        with override_settings(SMS_WEBHOOK_SECRET=""):
            r_unconf = self._post_sms_webhook(payload, secret="anything")
            self.assertEqual(r_unconf.status_code, 503)
            self.assertEqual(r_unconf.json()["error"]["code"], "SMS_WEBHOOK_NOT_CONFIGURED")

        with override_settings(SMS_WEBHOOK_SECRET=self.WEBHOOK_SECRET):
            # 2. Invalid signature -> 401
            r_bad_sig = self._post_sms_webhook(payload, signature="deadbeef")
            self.assertEqual(r_bad_sig.status_code, 401)

            # 3. Stale timestamp (>300s) -> 401
            stale_ts = str(int(time.time()) - 600)
            r_stale = self._post_sms_webhook(payload, timestamp=stale_ts)
            self.assertEqual(r_stale.status_code, 401)
            self.assertEqual(r_stale.json()["error"]["code"], "STALE_WEBHOOK_TIMESTAMP")

            # 4. Unrelated sender ignored cleanly without DB pollution
            r_gp = self._post_sms_webhook({"sender_id": "GP", "body": "Your OTP is 123456"})
            self.assertEqual(r_gp.status_code, 200)
            self.assertEqual(r_gp.json()["data"]["status"], "IGNORED")
            self.assertEqual(IncomingSmsPayment.objects.count(), 0)

            # 5. Outgoing Send Money / Cash Out SMS MUST NEVER be stored as incoming payment
            r_out1 = self._post_sms_webhook({
                "sender_id": "bKash",
                "body": "You have sent Tk 500.00 to 01711223344. Fee Tk 5.00. TrxID OUT1234567",
            })
            self.assertEqual(r_out1.status_code, 200)
            self.assertEqual(r_out1.json()["data"]["status"], "IGNORED")

            r_out2 = self._post_sms_webhook({
                "sender_id": "bKash",
                "body": "Cash Out Tk 1,000.00 from 01711223344 successful. TrxID OUT9999999",
            })
            self.assertEqual(r_out2.status_code, 200)
            self.assertEqual(r_out2.json()["data"]["status"], "IGNORED")
            self.assertEqual(IncomingSmsPayment.objects.count(), 0)

            # 6. Unparseable incoming bKash SMS stored as UNPARSED with trx_id=None
            r_unparsed = self._post_sms_webhook({
                "sender_id": "bKash",
                "body": "You have received a surprise bonus message without valid ID.",
            })
            self.assertEqual(r_unparsed.status_code, 200)
            self.assertEqual(r_unparsed.json()["data"]["status"], "UNPARSED")
            rec = IncomingSmsPayment.objects.get(status="UNPARSED")
            self.assertIsNone(rec.trx_id)

    def test_bidirectional_auto_matching_and_amount_gateway_guards(self):
        from django.test import override_settings
        from apps.commerce.models import IncomingSmsPayment, Invoice, Order, Payment
        from apps.core_platform.models import AuditLog
        from apps.ebooks.models import BookEntitlement

        with override_settings(SMS_WEBHOOK_SECRET=self.WEBHOOK_SECRET, SMS_AUTO_VERIFY_ENABLED=True):
            # --- DIRECTION 1: Customer submits checkout FIRST, bKash SMS arrives SECOND ---
            CartService.clear_cart(self.student)
            CartService.add_item(self.student, str(self.book_500.id))
            r_checkout1 = self.client.post(
                "/api/v1/checkout/manual",
                data=json.dumps({
                    "payment_method": "manual_bkash",
                    "sender_phone": "01755000111",
                    "transaction_id": "BKX7788991",
                }),
                content_type="application/json",
                HTTP_IDEMPOTENCY_KEY=f"idemp_sms1_{uuid.uuid4().hex[:10]}",
                **self.student_headers,
            )
            self.assertEqual(r_checkout1.status_code, 200)
            c1 = r_checkout1.json()["data"]
            self.assertEqual(c1["order_status"], "PENDING")
            self.assertFalse(c1["auto_verified"])

            # Now SMS arrives with matching TrxID + amount + bKash provider
            r_sms1 = self._post_sms_webhook({
                "sender_id": "bKash",
                "receiver_number": "01711000801",
                "device_id": "android_pixel_01",
                "body": (
                    "You have received Tk 500.00 from 01755000111. Ref book. "
                    "Fee Tk 0.00. Balance Tk 2,500.00. TrxID BKX7788991 at 13/12/2026 20:15"
                ),
            })
            self.assertEqual(r_sms1.status_code, 200)
            s1 = r_sms1.json()["data"]
            self.assertEqual(s1["status"], "MATCHED")
            self.assertTrue(s1["matched"])
            self.assertEqual(s1["order_number"], c1["order_number"])

            order1 = Order.objects.get(id=c1["order_id"])
            pay1 = Payment.objects.get(payment_id=c1["payment_id"])
            inv1 = Invoice.objects.get(order=order1)
            self.assertEqual(order1.order_status, "COMPLETED")
            self.assertEqual(pay1.status, "SUCCESS")
            self.assertEqual(inv1.receipt_status, "ISSUED")
            self.assertTrue(BookEntitlement.objects.filter(user=self.student, ebook=self.book_500, status="ACTIVE").exists())
            self.assertTrue(AuditLog.objects.filter(action="PAYMENT_AUTO_VERIFIED_SMS", resource_id=str(pay1.id)).exists())

            # Duplicate webhook delivery must be idempotent
            r_sms1_dup = self._post_sms_webhook({
                "sender_id": "bKash",
                "body": "You have received Tk 500.00 from 01755000111. TrxID BKX7788991",
            })
            self.assertEqual(r_sms1_dup.status_code, 200)
            self.assertTrue(r_sms1_dup.json()["data"]["duplicate_sms"])
            self.assertEqual(r_sms1_dup.json()["data"]["status"], "MATCHED")

            # --- DIRECTION 2: Nagad SMS arrives FIRST (UNUSED), customer submits TrxID SECOND ---
            r_sms2 = self._post_sms_webhook({
                "sender_id": "NAGAD",
                "receiver_number": "01811000802",
                "body": "Money Received. Amount: Tk 300.00 Sender: 01855000222 Ref: N/A TxnID: NGD8899002 Balance: Tk 900.00",
            })
            self.assertEqual(r_sms2.status_code, 200)
            s2 = r_sms2.json()["data"]
            self.assertEqual(s2["status"], "UNUSED")
            self.assertFalse(s2["matched"])

            CartService.clear_cart(self.student)
            CartService.add_item(self.student, str(self.book_300.id))
            r_checkout2 = self.client.post(
                "/api/v1/checkout/manual",
                data=json.dumps({
                    "payment_method": "manual_nagad",
                    "sender_phone": "01855000222",
                    "transaction_id": "ngd8899002",
                }),
                content_type="application/json",
                HTTP_IDEMPOTENCY_KEY=f"idemp_sms2_{uuid.uuid4().hex[:10]}",
                **self.student_headers,
            )
            self.assertEqual(r_checkout2.status_code, 200)
            c2 = r_checkout2.json()["data"]
            self.assertTrue(c2["auto_verified"])
            self.assertEqual(c2["order_status"], "COMPLETED")
            self.assertEqual(c2["receipt_status"], "ISSUED")
            self.assertTrue(BookEntitlement.objects.filter(user=self.student, ebook=self.book_300, status="ACTIVE").exists())
            sms2_rec = IncomingSmsPayment.objects.get(trx_id="NGD8899002")
            self.assertEqual(sms2_rec.status, "MATCHED")

            # --- GUARD: Amount mismatch MUST NOT auto-approve ---
            r_sms_bad_amt = self._post_sms_webhook({
                "sender_id": "bKash",
                "body": "You have received Tk 200.00 from 01755000111. TrxID BKUNDERPAID1",
            })
            self.assertEqual(r_sms_bad_amt.status_code, 200)
            self.assertEqual(r_sms_bad_amt.json()["data"]["status"], "UNUSED")

            CartService.clear_cart(self.student)
            CartService.add_item(self.student, str(self.book_450.id))
            r_underpaid = self.client.post(
                "/api/v1/checkout/manual",
                data=json.dumps({
                    "payment_method": "manual_bkash",
                    "sender_phone": "01755000111",
                    "transaction_id": "BKUNDERPAID1",
                }),
                content_type="application/json",
                HTTP_IDEMPOTENCY_KEY=f"idemp_sms3_{uuid.uuid4().hex[:10]}",
                **self.student_headers,
            )
            self.assertEqual(r_underpaid.status_code, 200)
            u_data = r_underpaid.json()["data"]
            self.assertFalse(u_data["auto_verified"])
            self.assertEqual(u_data["order_status"], "PENDING")
            self.assertEqual(IncomingSmsPayment.objects.get(trx_id="BKUNDERPAID1").status, "UNUSED")
            self.assertFalse(BookEntitlement.objects.filter(user=self.student, ebook=self.book_450, status="ACTIVE").exists())

            # --- GUARD: Provider mismatch (bKash SMS vs manual_nagad checkout) MUST NOT auto-approve ---
            r_sms_wrong_gw = self._post_sms_webhook({
                "sender_id": "bKash",
                "body": "You have received Tk 450.00 from 01755000111. TrxID BKCROSSGW01",
            })
            self.assertEqual(r_sms_wrong_gw.status_code, 200)
            self.assertEqual(r_sms_wrong_gw.json()["data"]["status"], "UNUSED")

            CartService.clear_cart(self.student)
            CartService.add_item(self.student, str(self.book_450.id))
            r_cross_gw = self.client.post(
                "/api/v1/checkout/manual",
                data=json.dumps({
                    "payment_method": "manual_nagad",
                    "sender_phone": "01755000111",
                    "transaction_id": "BKCROSSGW01",
                }),
                content_type="application/json",
                HTTP_IDEMPOTENCY_KEY=f"idemp_sms4_{uuid.uuid4().hex[:10]}",
                **self.student_headers,
            )
            self.assertEqual(r_cross_gw.status_code, 200)
            self.assertFalse(r_cross_gw.json()["data"]["auto_verified"])
            self.assertEqual(r_cross_gw.json()["data"]["order_status"], "PENDING")
            self.assertEqual(IncomingSmsPayment.objects.get(trx_id="BKCROSSGW01").status, "UNUSED")

            # --- ADMIN ENDPOINTS & RBAC ---
            r_adm_forbidden = self.client.get("/api/v1/admin/sms-payments", **self.student_headers)
            self.assertEqual(r_adm_forbidden.status_code, 403)

            r_adm_list = self.client.get("/api/v1/admin/sms-payments?status=MATCHED", **self.admin_headers)
            self.assertEqual(r_adm_list.status_code, 200)
            self.assertEqual(len(r_adm_list.json()["data"]["records"]), 2)
            self.assertEqual(r_adm_list.json()["data"]["counts"]["matched"], 2)
            self.assertEqual(r_adm_list.json()["data"]["counts"]["unused"], 2)


class PartnerApplicationOnboardingTestCase(TestCase):
    def setUp(self):
        from apps.core_platform.tokens import sign_payload
        self.client = Client()
        self.admin_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "Super Admin"})
        self.admin = User.objects.create_user(
            email="partner_app_admin@porasuna.com",
            phone="+8801711889900",
            password="Password@2026",
            first_name="Admin",
            is_staff=True,
            is_superuser=True,
        )
        UserRole.objects.create(user=self.admin, role=self.admin_role)
        self.admin_tok = sign_payload({"sub": str(self.admin.id), "user_id": str(self.admin.id)}, token_type="ACCESS")
        self.admin_headers = {"HTTP_AUTHORIZATION": f"Bearer {self.admin_tok}"}

        self.teacher = User.objects.create_user(
            email="teacher_app@porasuna.com",
            phone="+8801711889901",
            password="Password@2026",
            first_name="Tanvir",
            last_name="Sir",
        )
        self.teacher_tok = sign_payload({"sub": str(self.teacher.id), "user_id": str(self.teacher.id)}, token_type="ACCESS")
        self.teacher_headers = {"HTTP_AUTHORIZATION": f"Bearer {self.teacher_tok}"}

        self.author_user = User.objects.create_user(
            email="author_app@porasuna.com",
            phone="+8801711889902",
            password="Password@2026",
            first_name="Anisul",
            last_name="Writer",
        )
        self.author_tok = sign_payload({"sub": str(self.author_user.id), "user_id": str(self.author_user.id)}, token_type="ACCESS")
        self.author_headers = {"HTTP_AUTHORIZATION": f"Bearer {self.author_tok}"}

    def test_teacher_and_author_application_and_admin_approval_lifecycle(self):
        from apps.commerce.models import PartnerApplication, ReferralPartner
        from apps.ebooks.models import EBookAuthor

        # 1. Non-admin blocked from admin partner applications endpoint
        r_forbid = self.client.get("/api/v1/admin/partner-applications", **self.teacher_headers)
        self.assertEqual(r_forbid.status_code, 403)

        # 2. Teacher submits application -> PENDING
        r_sub = self.client.post(
            "/api/v1/partner/apply",
            data=json.dumps({
                "applicant_type": "TEACHER",
                "full_name": "তানভীর স্যার",
                "organization_or_pen_name": "ঢাকা ফিজিক্স ক্লাব",
                "expertise_or_genre": "HSC পদার্থবিজ্ঞান",
                "bio_or_proposal": "৮ বছরের শিক্ষকতার অভিজ্ঞতা",
                "payout_method": "BKASH",
                "payout_account": "01711889901",
            }),
            content_type="application/json",
            **self.teacher_headers,
        )
        self.assertEqual(r_sub.status_code, 200)
        teacher_app_id = r_sub.json()["data"]["application"]["id"]
        self.assertEqual(r_sub.json()["data"]["application"]["status"], "PENDING")

        # 3. Teacher checks own status via /partner/apply/mine
        r_mine = self.client.get("/api/v1/partner/apply/mine", **self.teacher_headers)
        self.assertEqual(r_mine.status_code, 200)
        self.assertFalse(r_mine.json()["data"]["is_partner"])
        self.assertEqual(r_mine.json()["data"]["application"]["id"], teacher_app_id)

        # 4. Author submits application -> PENDING
        r_auth_sub = self.client.post(
            "/api/v1/partner/apply",
            data=json.dumps({
                "applicant_type": "AUTHOR",
                "full_name": "আনিসুল লেখক",
                "organization_or_pen_name": "আনিসুল প্রকাশনী",
                "expertise_or_genre": "HSC গণিত গাইড",
                "bio_or_proposal": "নতুন ডিজিটাল বই প্রকাশ করতে চাই",
                "payout_method": "NAGAD",
            }),
            content_type="application/json",
            **self.author_headers,
        )
        self.assertEqual(r_auth_sub.status_code, 200)
        author_app_id = r_auth_sub.json()["data"]["application"]["id"]

        # 5. Admin approves Author with create_author_profile=True
        r_approve = self.client.post(
            f"/api/v1/admin/partner-applications/{author_app_id}/review",
            data=json.dumps({
                "action": "APPROVE",
                "partner_code": "anisul_writer",
                "default_commission_rate": 15.0,
                "create_author_profile": True,
                "admin_notes": "স্বাগতম!",
            }),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_approve.status_code, 200)
        self.assertEqual(r_approve.json()["data"]["application"]["status"], "APPROVED")
        self.assertEqual(r_approve.json()["data"]["application"]["created_partner_code"], "anisul_writer")
        self.assertTrue(ReferralPartner.objects.filter(user=self.author_user, partner_code="anisul_writer", status="ACTIVE").exists())
        self.assertTrue(EBookAuthor.objects.filter(name="আনিসুল প্রকাশনী").exists())

        # Approved author now sees is_partner=True on /partner/overview
        r_ov = self.client.get("/api/v1/partner/overview", **self.author_headers)
        self.assertEqual(r_ov.status_code, 200)
        self.assertTrue(r_ov.json()["data"]["is_partner"])

        # 6. Admin rejects Teacher application with reason
        r_reject = self.client.post(
            f"/api/v1/admin/partner-applications/{teacher_app_id}/review",
            data=json.dumps({
                "action": "REJECT",
                "admin_notes": "দয়া করে পোর্টফোলিও লিংক যোগ করুন",
            }),
            content_type="application/json",
            **self.admin_headers,
        )
        self.assertEqual(r_reject.status_code, 200)
        self.assertEqual(r_reject.json()["data"]["application"]["status"], "REJECTED")
        self.assertEqual(PartnerApplication.objects.get(id=teacher_app_id).admin_notes, "দয়া করে পোর্টফোলিও লিংক যোগ করুন")


class Phase5MobileOrderEnrichmentTestCase(TestCase):
    """Verifies Phase 5 mobile order enrichment, idempotency, MFS, and balanced accounting."""

    def setUp(self):
        cache.clear()
        self.client = Client()
        self.customer_role, _ = Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "গ্রাহক"})
        self.admin_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "অ্যাডমিন"})

        self.customer = User.objects.create_user(
            email="mobile_buyer@porasuna.com",
            phone="+8801712999001",
            password="MobilePass@2026",
            first_name="Rafiq",
            last_name="Islam",
            is_active=True,
        )
        UserRole.objects.create(user=self.customer, role=self.customer_role)

        self.admin_user = User.objects.create_superuser(
            email="mobile_fin_admin@porasuna.com",
            password="AdminPass@2026",
            first_name="Fin",
            last_name="Admin",
        )
        UserRole.objects.create(user=self.admin_user, role=self.admin_role)

        self.mobile_fp = "a9" * 32
        self.customer_token = AuthService.login(
            identifier=self.customer.email,
            password="MobilePass@2026",
            fingerprint=self.mobile_fp,
            device_name="Pixel 8 Pro (Android 15)",
            device_type="ANDROID",
        )["access_token"]
        self.admin_token = AuthService.login(
            identifier=self.admin_user.email,
            password="AdminPass@2026",
            fingerprint="fp_admin_desktop_01",
        )["access_token"]

        self.category = EBookCategory.objects.create(name="Medical", slug="medical", is_active=True)
        self.author = EBookAuthor.objects.create(name="Dr. Sultana", slug="dr-sultana", is_active=True)
        self.ebook = EBook.objects.create(
            title="Medical Admission Question Bank",
            slug="med-qb-2026",
            category=self.category,
            author=self.author,
            regular_price=Decimal("500.00"),
            cover_image_url="/media/ebooks/covers/med_qb.png",
            total_pages=320,
            status="PUBLISHED",
        )

    def _auth_headers(self, token: str, *, include_idempotency: bool = False):
        headers = {
            "HTTP_AUTHORIZATION": f"Bearer {token}",
            "HTTP_X_DEVICE_FINGERPRINT": self.mobile_fp,
            "HTTP_X_DEVICE_NAME": "Pixel 8 Pro (Android 15)",
        }
        if include_idempotency:
            headers["HTTP_IDEMPOTENCY_KEY"] = str(uuid.uuid4())
        return headers

    def test_order_detail_enriched_with_payment_refunds_media_url_and_balanced_ledger(self):
        from apps.commerce.models import PaymentReceivingAccount, JournalLine
        from apps.core_platform.models import PlatformSetting

        PlatformSetting.objects.update_or_create(
            id="payment_gateways_config",
            defaults={
                "is_public": True,
                "value": {
                    "bkash_enabled": True,
                    "nagad_enabled": False,
                    "manual_enabled": True,
                    "manual_bkash_enabled": False,
                    "merchant_bkash_enabled": True,
                    "manual_nagad_enabled": False,
                    "merchant_nagad_enabled": False,
                },
            },
        )
        PaymentReceivingAccount.objects.create(
            method="BKASH",
            account_type="merchant",
            account_number="01811000222",
            label="PORASUNA bKash Merchant",
            is_active=True,
        )

        # 1. Submit Merchant bKash manual checkout from mobile client
        r_manual = self.client.post(
            "/api/v1/checkout/manual",
            data=json.dumps({
                "payment_method": "merchant_bkash",
                "sender_phone": "+8801712999001",
                "transaction_id": "txr99887766",
                "ebook_ids": [str(self.ebook.id)],
            }),
            content_type="application/json",
            **self._auth_headers(self.customer_token, include_idempotency=True),
        )
        self.assertEqual(r_manual.status_code, 200)
        order_id = r_manual.json()["data"]["order_id"]
        self.assertEqual(r_manual.json()["data"]["gateway"], "merchant_bkash")

        # Pending GET /orders/{id} returns enriched payment slot & normalized cover URL
        r_detail_pending = self.client.get(
            f"/api/v1/orders/{order_id}",
            **self._auth_headers(self.customer_token),
        )
        self.assertEqual(r_detail_pending.status_code, 200)
        detail = r_detail_pending.json()["data"]
        self.assertIsNotNone(detail["payment"])
        self.assertEqual(detail["payment"]["gateway"], "merchant_bkash")
        self.assertEqual(detail["payment"]["account_type"], "merchant")
        self.assertEqual(detail["payment"]["receiving_account_number"], "01811000222")
        self.assertEqual(detail["refunded_amount"], "0.00")
        self.assertEqual(detail["refunds"], [])
        self.assertIn("/media/ebooks/covers/med_qb.png", detail["items"][0]["cover_image_url"])

        # 2. Admin approves order -> unlocks BookEntitlement + Invoice + Balanced JournalEntry
        r_approve = self.client.post(
            f"/api/v1/admin/orders/{order_id}/approve",
            data=json.dumps({}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
            HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
        )
        self.assertEqual(r_approve.status_code, 200)
        self.assertTrue(
            BookEntitlement.objects.filter(
                user=self.customer, ebook=self.ebook, status="ACTIVE"
            ).exists()
        )

        # Verify double-entry accounting balance (SUM(debit) == SUM(credit))
        totals = JournalLine.objects.aggregate(
            total_debit=Sum("debit"),
            total_credit=Sum("credit"),
        )
        self.assertEqual(totals["total_debit"], totals["total_credit"])
        self.assertGreater(totals["total_debit"], Decimal("0.00"))

        # 3. Admin issues refund -> GET /orders/{id} exposes refunds[] and refunded_amount + backward-compat keys
        r_refund = self.client.post(
            f"/api/v1/admin/orders/{order_id}/refund",
            data=json.dumps({"reason": "Duplicate test order"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
            HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
        )
        self.assertEqual(r_refund.status_code, 200)

        r_detail_refunded = self.client.get(
            f"/api/v1/orders/{order_id}",
            **self._auth_headers(self.customer_token),
        )
        self.assertEqual(r_detail_refunded.status_code, 200)
        d_ref = r_detail_refunded.json()["data"]
        self.assertEqual(d_ref["order_status"], "REFUNDED")
        self.assertEqual(d_ref["refunded_amount"], "500.00")
        self.assertEqual(len(d_ref["refunds"]), 1)
        self.assertEqual(d_ref["refunds"][0]["reason"], "Duplicate test order")
        self.assertEqual(d_ref["transaction_id"], "TXR99887766")
        self.assertEqual(d_ref["payment_gateway"], "merchant_bkash")

        totals_after_refund = JournalLine.objects.aggregate(
            total_debit=Sum("debit"),
            total_credit=Sum("credit"),
        )
        self.assertEqual(totals_after_refund["total_debit"], totals_after_refund["total_credit"])

    def test_mobile_deep_link_referral_attribution_and_commission_record(self):
        from apps.commerce.models import (
            CommissionRecord,
            PaymentReceivingAccount,
            ReferralPartner,
        )
        from apps.core_platform.models import PlatformSetting
        from apps.users_auth.models import User

        PlatformSetting.objects.update_or_create(
            id="payment_gateways_config",
            defaults={
                "is_public": True,
                "value": {
                    "bkash_enabled": True,
                    "nagad_enabled": False,
                    "manual_enabled": True,
                    "manual_bkash_enabled": False,
                    "merchant_bkash_enabled": True,
                    "manual_nagad_enabled": False,
                    "merchant_nagad_enabled": False,
                },
            },
        )
        PaymentReceivingAccount.objects.create(
            method="BKASH",
            account_type="merchant",
            account_number="01811000222",
            label="PORASUNA bKash Merchant",
            is_active=True,
        )
        partner_user = User.objects.create_user(
            email="mob_partner@porasuna.com",
            password="StrongPassword123!",
            first_name="Rafiq",
            last_name="Mentor",
        )
        partner = ReferralPartner.objects.create(
            user=partner_user,
            partner_code="mobrafiq",
            display_name="Rafiq Mentor",
            partner_type="TEACHER",
            default_commission_type="PERCENT",
            default_commission_rate=Decimal("15.00"),
            commission_on_link_without_coupon=True,
            status="ACTIVE",
        )

        # 1. Mobile opens `/ref/mobrafiq` -> calls POST /referrals/track without browser cookies
        tr = self.client.post(
            "/api/v1/referrals/track",
            data=json.dumps({
                "partner_code": "MOBRAFIQ",
                "landing_path": f"/ebooks/{self.ebook.slug}",
            }),
            content_type="application/json",
        )
        self.assertEqual(tr.status_code, 200)
        visitor_token = tr.json()["data"]["visitor_token"]
        self.assertTrue(visitor_token)

        # 2. Customer signs in & calls POST /referrals/bind with body fields
        bind = self.client.post(
            "/api/v1/referrals/bind",
            data=json.dumps({
                "partner_code": "mobrafiq",
                "visitor_token": visitor_token,
            }),
            content_type="application/json",
            **self._auth_headers(self.customer_token),
        )
        self.assertEqual(bind.status_code, 200)
        self.assertTrue(bind.json()["data"]["attributed"])

        # 3. Mobile checks out passing ref_code + visitor_token + utm params
        r_manual = self.client.post(
            "/api/v1/checkout/manual",
            data=json.dumps({
                "payment_method": "merchant_bkash",
                "sender_phone": "01712999002",
                "transaction_id": "MOBREF1234",
                "ebook_ids": [str(self.ebook.id)],
                "ref_code": "mobrafiq",
                "visitor_token": visitor_token,
                "utm_source": "mobile_app_link",
                "utm_campaign": "hsc26",
            }),
            content_type="application/json",
            **self._auth_headers(self.customer_token, include_idempotency=True),
        )
        self.assertEqual(r_manual.status_code, 200)
        order_id = r_manual.json()["data"]["order_id"]

        # 4. Admin approves order -> attributes to ReferralPartner & creates CommissionRecord
        r_app = self.client.post(
            f"/api/v1/admin/orders/{order_id}/approve",
            data=json.dumps({}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
            HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
        )
        self.assertEqual(r_app.status_code, 200)
        comm = CommissionRecord.objects.get(order_id=order_id)
        self.assertEqual(comm.partner_id, partner.id)
        self.assertEqual(comm.commission_amount, Decimal("75.00"))


class ProductAndComboBuyersReportTestCase(TestCase):
    """Tests book-wise and combo-wise sales, revenue, unique buyers, buyer list & CSV export."""

    def setUp(self):
        from apps.ebooks.models import EBookAuthor, EBookCategory, EBookCombo

        self.admin_user = User.objects.create_superuser(
            email="buyers_admin@porasuna.com",
            password="AdminPassword123!",
            first_name="Admin",
            last_name="Finance",
        )
        self.admin_token = AuthService.login(
            identifier=self.admin_user.email,
            password="AdminPassword123!",
            fingerprint="fp_buyers_admin_01",
        )["access_token"]

        self.buyer1 = User.objects.create_user(
            email="reader1@porasuna.com",
            phone="01711111111",
            password="StrongPassword123!",
            first_name="Arif",
            last_name="Hasan",
        )
        self.buyer1_token = AuthService.login(
            identifier=self.buyer1.email,
            password="StrongPassword123!",
            fingerprint="fp_buyers_reader_01",
        )["access_token"]

        self.buyer2 = User.objects.create_user(
            email="reader2@porasuna.com",
            phone="01822222222",
            password="StrongPassword123!",
            first_name="Nadia",
            last_name="Islam",
        )

        self.category = EBookCategory.objects.create(name="SSC Math", slug="ssc-math-buyers")
        self.author = EBookAuthor.objects.create(name="Munna Sir", slug="munna-sir-buyers", is_active=True)
        self.book1 = EBook.objects.create(
            title="General Math CQ",
            slug="general-math-cq-buyers",
            category=self.category,
            author=self.author,
            regular_price=Decimal("500.00"),
            sale_price=Decimal("400.00"),
            total_pages=200,
            status="PUBLISHED",
        )
        self.book2 = EBook.objects.create(
            title="Higher Math MCQ",
            slug="higher-math-mcq-buyers",
            category=self.category,
            author=self.author,
            regular_price=Decimal("300.00"),
            sale_price=Decimal("250.00"),
            total_pages=150,
            status="PUBLISHED",
        )
        self.combo = EBookCombo.objects.create(
            title="SSC Full Math Combo",
            slug="ssc-full-math-combo-buyers",
            combo_price=Decimal("550.00"),
            is_active=True,
        )
        self.combo.ebooks.add(self.book1, self.book2)

        now = timezone.now()
        # Book 1 bought by buyer1 (completed, partial refund 50) & buyer2 (completed)
        o1 = Order.objects.create(
            order_number="ORD-BUY-B1-1",
            user=self.buyer1,
            order_status="COMPLETED",
            subtotal_amount=Decimal("500.00"),
            discount_amount=Decimal("100.00"),
            payable_amount=Decimal("400.00"),
            completed_at=now,
        )
        OrderItem.objects.create(order=o1, ebook=self.book1, unit_price=Decimal("500.00"), final_price=Decimal("400.00"))
        p1 = Payment.objects.create(
            order=o1, gateway="bkash", payment_id="PAY-BUY-1", transaction_id="TRXBUY001",
            amount=Decimal("400.00"), status="SUCCESS", verified_at=now,
        )
        Refund.objects.create(
            order=o1, payment=p1, amount=Decimal("50.00"), reason="Partial",
            status="COMPLETED", approved_by=self.admin_user,
        )

        o2 = Order.objects.create(
            order_number="ORD-BUY-B1-2",
            user=self.buyer2,
            order_status="COMPLETED",
            subtotal_amount=Decimal("500.00"),
            discount_amount=Decimal("100.00"),
            payable_amount=Decimal("400.00"),
            completed_at=now,
        )
        OrderItem.objects.create(order=o2, ebook=self.book1, unit_price=Decimal("500.00"), final_price=Decimal("400.00"))
        Payment.objects.create(
            order=o2, gateway="manual_nagad", payment_id="PAY-BUY-2", transaction_id="TRXBUY002",
            sender_phone="01822222222", amount=Decimal("400.00"), status="SUCCESS", verified_at=now,
        )

        # Book 1 refunded order by buyer2
        o3 = Order.objects.create(
            order_number="ORD-BUY-B1-REF",
            user=self.buyer2,
            order_status="REFUNDED",
            subtotal_amount=Decimal("500.00"),
            discount_amount=Decimal("0.00"),
            payable_amount=Decimal("500.00"),
            completed_at=now,
        )
        OrderItem.objects.create(order=o3, ebook=self.book1, unit_price=Decimal("500.00"), final_price=Decimal("500.00"))

        # Combo bought twice by buyer1 -> units_sold=2, unique_buyers=1
        oc1 = Order.objects.create(
            order_number="ORD-BUY-C1-1",
            user=self.buyer1,
            combo=self.combo,
            combo_title=self.combo.title,
            order_status="COMPLETED",
            subtotal_amount=Decimal("650.00"),
            discount_amount=Decimal("100.00"),
            payable_amount=Decimal("550.00"),
            completed_at=now,
        )
        Payment.objects.create(
            order=oc1, gateway="bkash", payment_id="PAY-COMBO-1", transaction_id="TRXCMB001",
            amount=Decimal("550.00"), status="SUCCESS", verified_at=now,
        )
        oc2 = Order.objects.create(
            order_number="ORD-BUY-C1-2",
            user=self.buyer1,
            combo=self.combo,
            combo_title=self.combo.title,
            order_status="COMPLETED",
            subtotal_amount=Decimal("650.00"),
            discount_amount=Decimal("150.00"),
            payable_amount=Decimal("500.00"),
            completed_at=now,
        )
        Payment.objects.create(
            order=oc2, gateway="manual_bkash", payment_id="PAY-COMBO-2", transaction_id="TRXCMB002",
            sender_phone="01711111111", amount=Decimal("500.00"), status="SUCCESS", verified_at=now,
        )

    def test_products_report_and_buyers_endpoint_books_and_combos(self):
        admin_hdr = {"HTTP_AUTHORIZATION": f"Bearer {self.admin_token}"}
        user_hdr = {"HTTP_AUTHORIZATION": f"Bearer {self.buyer1_token}"}

        # Non-admin blocked
        denied = self.client.get(
            f"/api/v1/admin/finance/products/buyers?mode=books&item_id={self.book1.id}",
            **user_hdr,
        )
        self.assertEqual(denied.status_code, 403)

        # Books report includes unique_buyers, partial refund & refunded order count
        res_books = self.client.get("/api/v1/admin/finance/products?mode=books&period=all", **admin_hdr)
        self.assertEqual(res_books.status_code, 200)
        b_data = res_books.json()["data"]
        self.assertEqual(b_data["mode_summary"]["unique_buyers"], 2)
        b_row = next(x for x in b_data["items"] if x["id"] == str(self.book1.id))
        self.assertEqual(b_row["units_sold"], 2)
        self.assertEqual(b_row["unique_buyers"], 2)
        self.assertEqual(Decimal(b_row["refunded_amount"]), Decimal("50.00"))
        self.assertEqual(b_row["refunded_orders_count"], 1)
        self.assertEqual(Decimal(b_row["net_revenue"]), Decimal("750.00"))

        # Book buyers list (default completed only)
        res_bb = self.client.get(
            f"/api/v1/admin/finance/products/buyers?mode=books&item_id={self.book1.id}",
            **admin_hdr,
        )
        self.assertEqual(res_bb.status_code, 200)
        bb = res_bb.json()["data"]
        self.assertEqual(bb["summary"]["completed_orders"], 2)
        self.assertEqual(bb["summary"]["unique_buyers"], 2)
        self.assertEqual(Decimal(bb["summary"]["net_revenue"]), Decimal("750.00"))
        emails = {r["email"] for r in bb["items"]}
        self.assertEqual(emails, {"reader1@porasuna.com", "reader2@porasuna.com"})

        # Include refunded shows 3 orders
        res_bb_all = self.client.get(
            f"/api/v1/admin/finance/products/buyers?mode=books&item_id={self.book1.id}&include_refunded=true",
            **admin_hdr,
        )
        self.assertEqual(res_bb_all.json()["data"]["summary"]["total_orders"], 3)
        self.assertEqual(res_bb_all.json()["data"]["summary"]["refunded_orders"], 1)

        # Search filter on buyers
        res_bb_q = self.client.get(
            f"/api/v1/admin/finance/products/buyers?mode=books&item_id={self.book1.id}&search=Nadia",
            **admin_hdr,
        )
        self.assertEqual(len(res_bb_q.json()["data"]["items"]), 1)
        self.assertEqual(res_bb_q.json()["data"]["items"][0]["phone"], "01822222222")

        # Combos report: 2 orders by same user -> unique_buyers == 1
        res_combos = self.client.get("/api/v1/admin/finance/products?mode=combos&period=all", **admin_hdr)
        self.assertEqual(res_combos.status_code, 200)
        c_data = res_combos.json()["data"]
        self.assertEqual(c_data["mode_summary"]["unique_buyers"], 1)
        c_row = next(x for x in c_data["items"] if x["id"] == str(self.combo.id))
        self.assertEqual(c_row["units_sold"], 2)
        self.assertEqual(c_row["unique_buyers"], 1)
        self.assertEqual(Decimal(c_row["net_revenue"]), Decimal("1050.00"))

        # Combo buyers list + CSV export
        res_cb = self.client.get(
            f"/api/v1/admin/finance/products/buyers?mode=combos&item_id={self.combo.id}",
            **admin_hdr,
        )
        self.assertEqual(res_cb.status_code, 200)
        cb = res_cb.json()["data"]
        self.assertEqual(cb["summary"]["completed_orders"], 2)
        self.assertEqual(cb["summary"]["unique_buyers"], 1)

        res_csv = self.client.get(
            f"/api/v1/admin/finance/products/buyers?mode=combos&item_id={self.combo.id}&export=csv",
            **admin_hdr,
        )
        self.assertEqual(res_csv.status_code, 200)
        self.assertIn("text/csv", res_csv["Content-Type"])
        csv_text = res_csv.content.decode("utf-8-sig")
        self.assertIn("reader1@porasuna.com", csv_text)
        self.assertIn("ORD-BUY-C1-1", csv_text)











