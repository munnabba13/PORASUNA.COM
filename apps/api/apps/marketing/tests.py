# -*- coding: utf-8 -*-
"""
apps/marketing/tests.py
Comprehensive Phase 6 Verification Test Suite:
- SHA-256 PII Hashing & E.164 Phone Normalization (Golden Invariant 2)
- Meta Conversions API (CAPI v19.0) Zero Deduplication Leakage (Golden Invariant 1)
- 30-Day Referral & UTM Cookie Middleware (First/Last Touch)
- Admin BI Analytics Calculations (ROAS & Cost Per Purchase - Golden Invariant 4)
- Zero Credential Leakage (Golden Invariant 3)
"""

import hashlib
import json
import uuid
from decimal import Decimal
from django.test import TestCase, Client, RequestFactory
from django.utils import timezone
from django.core import signing

from apps.users_auth.models import User
from apps.ebooks.models import EBook, EBookCategory, EBookAuthor
from apps.commerce.models import Order, OrderItem
from apps.marketing.models import MarketingEvent, MarketingCampaign
from apps.marketing.services import (
    normalize_phone_e164,
    hash_pii,
    dispatch_meta_capi_purchase,
    dispatch_ga4_purchase,
    MarketingAnalyticsService,
)
from apps.core_platform.middleware import UTMAttributionMiddleware


class PIIHashingAndNormalizationTestCase(TestCase):
    """Verifies Golden Invariant 2: Hash customer PII (normalized email, phone in E.164 +880) with SHA-256."""

    def test_email_pii_hashing(self):
        email_raw = "  Student.Reader@Porasuna.COM  "
        expected_hash = hashlib.sha256("student.reader@porasuna.com".encode("utf-8")).hexdigest()
        hashed = hash_pii(email_raw)
        self.assertEqual(hashed, expected_hash)
        self.assertEqual(len(hashed), 64)

    def test_phone_e164_normalization_and_hashing(self):
        # 017 format -> +88017
        phone_raw = " 01712345678 "
        norm = normalize_phone_e164(phone_raw)
        self.assertEqual(norm, "+8801712345678")

        expected_hash = hashlib.sha256("+8801712345678".encode("utf-8")).hexdigest()
        hashed = hash_pii(phone_raw, is_phone=True)
        self.assertEqual(hashed, expected_hash)

        # 880 format -> +880
        phone_880 = "8801812345678"
        norm_880 = normalize_phone_e164(phone_880)
        self.assertEqual(norm_880, "+8801812345678")

        # +880 format remains +880
        phone_plus = "+8801912345678"
        self.assertEqual(normalize_phone_e164(phone_plus), "+8801912345678")


class MetaCapiAndGa4TestCase(TestCase):
    """Verifies Golden Invariant 1: 100% Event Deduplication via event_id = str(order.id)."""

    def setUp(self):
        self.user = User.objects.create_user(
            phone="+8801711223344",
            email="buyer@porasuna.com",
            password="SecurePass@123",
            first_name="Verified",
            last_name="Buyer",
            is_active=True
        )
        self.category = EBookCategory.objects.create(name="Science", slug="science")
        self.author = EBookAuthor.objects.create(name="Author Name", slug="author-name")
        self.ebook = EBook.objects.create(
            title="Quantum Physics",
            slug="quantum-physics",
            category=self.category,
            author=self.author,
            regular_price=Decimal("500.00"),
            sale_price=Decimal("400.00"),
            status="PUBLISHED"
        )
        self.order = Order.objects.create(
            user=self.user,
            order_number="ORD-MKT-001",
            subtotal_amount=Decimal("400.00"),
            payable_amount=Decimal("400.00"),
            order_status="COMPLETED",
            utm_source="facebook_ads",
            utm_campaign="winter_campaign_2026",
            completed_at=timezone.now()
        )
        OrderItem.objects.create(
            order=self.order,
            ebook=self.ebook,
            unit_price=Decimal("400.00"),
            final_price=Decimal("400.00")
        )

    def test_meta_capi_event_id_deduplication(self):
        # 1. Dispatch CAPI event
        result = dispatch_meta_capi_purchase(
            order=self.order,
            client_ip="103.205.71.12",
            user_agent="Mozilla/5.0 Test Browser",
            fbp="fb.1.1620000000000.123456789",
            fbc="fb.1.1620000000000.AbCdEfGhIj"
        )

        self.assertTrue(result["success"])
        # Crucial Golden Invariant 1: event_id equals str(order.id)
        self.assertEqual(result["event_id"], str(self.order.id))

        # 2. Check PII hashing in payload
        payload = result["payload"]
        user_data = payload["user_data"]
        expected_email_hash = hashlib.sha256("buyer@porasuna.com".encode("utf-8")).hexdigest()
        expected_phone_hash = hashlib.sha256("+8801711223344".encode("utf-8")).hexdigest()

        self.assertEqual(user_data["em"], [expected_email_hash])
        self.assertEqual(user_data["ph"], [expected_phone_hash])

        # 3. Check custom data
        custom_data = payload["custom_data"]
        self.assertEqual(custom_data["currency"], "BDT")
        self.assertEqual(custom_data["value"], 400.0)
        self.assertEqual(custom_data["contents"][0]["id"], str(self.ebook.id))

        # 4. Golden Invariant 3: Zero sensitive tokens or PINs
        payload_str = json.dumps(payload)
        self.assertNotIn("password", payload_str)
        self.assertNotIn("pin", payload_str)
        self.assertNotIn("secret", payload_str)

        # 5. Verify MarketingEvent record in database
        event_record = MarketingEvent.objects.get(event_id=str(self.order.id))
        self.assertEqual(event_record.platform, "meta_capi")
        self.assertEqual(event_record.capi_status, "SENT")
        self.assertTrue(event_record.is_server_verified)

    def test_ga4_measurement_protocol_dispatch(self):
        res = dispatch_ga4_purchase(self.order, client_id="test_client_999")
        self.assertTrue(res["success"])
        self.assertEqual(res["event_id"], f"ga4_{self.order.id}")
        self.assertEqual(res["payload"]["events"][0]["params"]["transaction_id"], str(self.order.id))


class UTMAttributionMiddlewareTestCase(TestCase):
    """Verifies 30-Day Referral & UTM Cookie Middleware."""

    def setUp(self):
        self.factory = RequestFactory()
        self.middleware = UTMAttributionMiddleware(get_response=lambda r: None)

    def test_utm_cookie_capture_and_persistence(self):
        request = self.factory.get("/ebooks?utm_source=facebook&utm_medium=cpc&utm_campaign=admission_2026")
        self.middleware.process_request(request)

        # Verify request.utm_data
        self.assertIn("utm_data", dir(request))
        self.assertEqual(request.utm_data["utm_source"], "facebook")
        self.assertEqual(request.utm_data["utm_campaign"], "admission_2026")
        self.assertEqual(request.utm_data["first_touch"]["utm_campaign"], "admission_2026")
        self.assertEqual(request.utm_data["last_touch"]["utm_campaign"], "admission_2026")

        # Verify response cookie
        from django.http import HttpResponse
        response = HttpResponse("OK")
        self.middleware.process_response(request, response)

        self.assertIn("porasuna_utm", response.cookies)
        cookie = response.cookies["porasuna_utm"]
        self.assertEqual(cookie["max-age"], 30 * 86400)

        # Verify unsigned content matches
        unsigned = signing.loads(cookie.value)
        self.assertEqual(unsigned["utm_source"], "facebook")
        self.assertEqual(unsigned["utm_campaign"], "admission_2026")


class AdminAnalyticsDashboardTestCase(TestCase):
    """Verifies Golden Invariant 4: Admin BI calculates real-time ROAS = (Revenue / Ad Spend)."""

    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(
            phone="+8801700000001",
            email="analytics_user@porasuna.com",
            password="SecurePass@123",
            first_name="Analytics",
            last_name="Tester",
            is_active=True
        )
        self.admin_user = User.objects.create_superuser(
            phone="+8801700000099",
            email="analytics_admin@porasuna.com",
            password="AdminPass@123",
            first_name="Platform",
            last_name="Admin",
        )

        # Seed Marketing Campaigns (Ad Spend)
        MarketingCampaign.objects.create(
            platform="facebook",
            utm_source="fb_ads",
            utm_medium="cpc",
            utm_campaign="spring_sale_2026",
            daily_ad_spend=Decimal("5000.00"),
            recorded_date=timezone.now().date()
        )
        MarketingCampaign.objects.create(
            platform="google",
            utm_source="google_ads",
            utm_medium="search",
            utm_campaign="spring_sale_2026",
            daily_ad_spend=Decimal("3000.00"),
            recorded_date=timezone.now().date()
        )

        # Seed Completed Orders (Revenue)
        Order.objects.create(
            user=self.user,
            order_number="ORD-REV-001",
            subtotal_amount=Decimal("12000.00"),
            payable_amount=Decimal("12000.00"),
            order_status="COMPLETED",
            utm_campaign="spring_sale_2026"
        )
        Order.objects.create(
            user=self.user,
            order_number="ORD-REV-002",
            subtotal_amount=Decimal("12000.00"),
            payable_amount=Decimal("12000.00"),
            order_status="COMPLETED",
            utm_campaign="spring_sale_2026"
        )

    def test_dashboard_metrics_calculation(self):
        metrics = MarketingAnalyticsService.get_dashboard_metrics()
        # Revenue = 12,000 + 12,000 = 24,000
        # Ad Spend = 5,000 + 3,000 = 8,000
        # ROAS = 24,000 / 8,000 = 3.00
        # Orders = 2
        # CPP = 8,000 / 2 = 4,000.00
        self.assertEqual(metrics["total_revenue"], 24000.0)
        self.assertEqual(metrics["total_ad_spend"], 8000.0)
        self.assertEqual(metrics["roas"], 3.0)
        self.assertEqual(metrics["total_orders"], 2)
        self.assertEqual(metrics["cost_per_purchase"], 4000.0)

    def test_admin_stats_and_analytics_rbac_enforced(self):
        # 1. Anonymous caller blocked with 401
        self.assertEqual(self.client.get("/api/v1/admin/dashboard/stats").status_code, 401)
        self.assertEqual(self.client.get("/api/v1/admin/analytics/dashboard").status_code, 401)

        # 2. Regular student caller blocked with 403
        self.client.force_login(self.user)
        self.assertEqual(self.client.get("/api/v1/admin/dashboard/stats").status_code, 403)
        self.assertEqual(self.client.get("/api/v1/admin/analytics/dashboard").status_code, 403)

        # 3. Admin caller allowed with genuine counts (no synthetic 957/1510 fallbacks)
        self.client.force_login(self.admin_user)
        resp = self.client.get("/api/v1/admin/dashboard/stats")
        self.assertEqual(resp.status_code, 200)
        stats = resp.json()["data"]
        self.assertEqual(stats["total_students"], 1)
        self.assertEqual(stats["total_amount"], 24000.0)

    def test_api_analytics_dashboard_endpoint(self):
        self.client.force_login(self.admin_user)
        resp = self.client.get("/api/v1/admin/analytics/dashboard?range=30d")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["roas"], 3.0)
        self.assertEqual(data["total_revenue"], 24000.0)

    def test_api_analytics_campaigns_endpoint(self):
        self.client.force_login(self.admin_user)
        resp = self.client.get("/api/v1/admin/analytics/campaigns?range=30d")
        self.assertEqual(resp.status_code, 200)
        campaigns = resp.json()["data"]
        self.assertTrue(len(campaigns) >= 2)
        # Check ROAS on attributed campaign
        for camp in campaigns:
            if camp["utm_campaign"] == "spring_sale_2026":
                self.assertTrue(camp["roas"] > 0)

    def test_api_analytics_referrals_coupons_endpoint(self):
        from datetime import timedelta
        from apps.commerce.models import (
            ReferralPartner,
            ReferralClick,
            Coupon,
            CouponUsage,
            CommissionRecord,
        )

        # Anonymous blocked 401, student blocked 403
        self.assertEqual(self.client.get("/api/v1/admin/analytics/referrals-coupons").status_code, 401)
        self.client.force_login(self.user)
        self.assertEqual(self.client.get("/api/v1/admin/analytics/referrals-coupons").status_code, 403)

        partner = ReferralPartner.objects.create(
            partner_code="munnasir",
            display_name="Munna Sir",
            partner_type="TEACHER",
            default_commission_type="PERCENTAGE",
            default_commission_rate=Decimal("10.00"),
        )
        ReferralClick.objects.create(partner=partner, visitor_token="vis_test_1")

        partner_coupon = Coupon.objects.create(
            code="MUNNA10",
            partner=partner,
            discount_type="PERCENTAGE",
            discount_value=Decimal("10.00"),
            commission_type="PERCENTAGE",
            commission_rate=Decimal("10.00"),
            valid_from=timezone.now() - timedelta(days=1),
            valid_until=timezone.now() + timedelta(days=30),
        )
        promo_coupon = Coupon.objects.create(
            code="PROMO20",
            discount_type="FIXED_AMOUNT",
            discount_value=Decimal("200.00"),
            valid_from=timezone.now() - timedelta(days=1),
            valid_until=timezone.now() + timedelta(days=30),
        )

        # Partner + Coupon order (subtotal 1000, discount 100, payable 900, commission 90)
        ref_order = Order.objects.create(
            user=self.user,
            order_number="ORD-REF-001",
            subtotal_amount=Decimal("1000.00"),
            discount_amount=Decimal("100.00"),
            payable_amount=Decimal("900.00"),
            order_status="COMPLETED",
            referral_partner=partner,
            attribution_source="COUPON",
        )
        CouponUsage.objects.create(
            coupon=partner_coupon,
            user=self.user,
            order=ref_order,
            discount_applied_amount=Decimal("100.00"),
        )
        CommissionRecord.objects.create(
            order=ref_order,
            partner=partner,
            coupon=partner_coupon,
            attribution_source="COUPON",
            order_subtotal=Decimal("1000.00"),
            discount_amount=Decimal("100.00"),
            net_payable_amount=Decimal("900.00"),
            commission_type="PERCENTAGE",
            commission_rate=Decimal("10.00"),
            commission_amount=Decimal("90.00"),
            status="APPROVED",
        )

        # Store coupon-only order (subtotal 1000, discount 200, payable 800, no commission)
        promo_order = Order.objects.create(
            user=self.user,
            order_number="ORD-PROMO-001",
            subtotal_amount=Decimal("1000.00"),
            discount_amount=Decimal("200.00"),
            payable_amount=Decimal("800.00"),
            order_status="COMPLETED",
        )
        CouponUsage.objects.create(
            coupon=promo_coupon,
            user=self.user,
            order=promo_order,
            discount_applied_amount=Decimal("200.00"),
        )

        self.client.force_login(self.admin_user)
        resp = self.client.get("/api/v1/admin/analytics/referrals-coupons?range=30d")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]

        # Channel mix total revenue = 24000 + 900 + 800 = 25700
        self.assertEqual(data["channel_mix"]["total_orders"], 4)
        self.assertEqual(data["channel_mix"]["total_revenue"], 25700.0)
        self.assertEqual(data["channel_mix"]["referral"]["orders_count"], 1)
        self.assertEqual(data["channel_mix"]["coupon_only"]["orders_count"], 1)
        self.assertEqual(data["channel_mix"]["paid_ads"]["orders_count"], 2)

        # Referral summary: rev=900, fee=13.50, comm=90 -> net_profit=796.50, ROAS=10.0
        self.assertEqual(data["referral_summary"]["total_clicks"], 1)
        self.assertEqual(data["referral_summary"]["commission_cost"], 90.0)
        self.assertEqual(data["referral_summary"]["net_profit"], 796.5)
        self.assertEqual(data["referral_summary"]["roas"], 10.0)

        # Coupon summary: orders=2, rev=1700, disc=300, fee=25.50, comm=90 -> net_profit=1584.50
        self.assertEqual(data["coupon_summary"]["orders_count"], 2)
        self.assertEqual(data["coupon_summary"]["discount_given"], 300.0)
        self.assertEqual(data["coupon_summary"]["net_profit"], 1584.5)

        self.assertEqual(len(data["top_partners"]), 1)
        self.assertEqual(data["top_partners"][0]["partner_code"], "munnasir")
        self.assertEqual(len(data["top_coupons"]), 2)

        # Dashboard summary also includes partner commission
        dash_metrics = MarketingAnalyticsService.get_dashboard_metrics(days=30)
        self.assertEqual(dash_metrics["total_partner_commission"], 90.0)

    def test_marketing_events_and_campaigns_crud_api(self):
        self.client.force_login(self.admin_user)
        # 1. GET /api/v1/admin/marketing/events
        resp_ev = self.client.get("/api/v1/admin/marketing/events")
        self.assertEqual(resp_ev.status_code, 200)

        # 2. Options
        resp_opt = self.client.get("/api/v1/admin/marketing/events/options")
        self.assertEqual(resp_opt.status_code, 200)
        self.assertIn("platforms", resp_opt.json()["data"])

        # 3. Create Event
        resp_create = self.client.post(
            "/api/v1/admin/marketing/events",
            data=json.dumps({
                "event_name": "Purchase",
                "platform": "meta_capi",
                "capi_status": "SENT",
                "is_server_verified": True,
            }),
            content_type="application/json"
        )
        self.assertEqual(resp_create.status_code, 200)
        created_ev_id = resp_create.json()["data"]["id"]

        # 4. Delete Event
        resp_del = self.client.delete(f"/api/v1/admin/marketing/events/{created_ev_id}")
        self.assertEqual(resp_del.status_code, 200)

        # 5. Marketing Campaigns
        resp_camp = self.client.get("/api/v1/admin/marketing/campaigns")
        self.assertEqual(resp_camp.status_code, 200)

        # 6. Create Campaign
        resp_create_camp = self.client.post(
            "/api/v1/admin/marketing/campaigns",
            data=json.dumps({
                "utm_campaign": "test_promo_2026",
                "platform": "facebook",
                "daily_ad_spend": "1500.00",
            }),
            content_type="application/json"
        )
        self.assertEqual(resp_create_camp.status_code, 200)
        created_camp_id = resp_create_camp.json()["data"]["id"]

        # 7. Delete Campaign
        resp_del_camp = self.client.delete(f"/api/v1/admin/marketing/campaigns/{created_camp_id}")
        self.assertEqual(resp_del_camp.status_code, 200)

    def test_roas_zero_spend_and_enhanced_marketing_endpoints(self):
        self.client.force_login(self.admin_user)
        # 1. Verify ROAS is 0.0 (not revenue) when ad_spend is 0
        MarketingCampaign.objects.all().delete()
        metrics_zero = MarketingAnalyticsService.get_dashboard_metrics()
        self.assertEqual(metrics_zero["total_ad_spend"], 0.0)
        self.assertEqual(metrics_zero["roas"], 0.0)

        # 2. Event PATCH, retry, test-dispatch, bulk-action, pixel-sync
        ev = MarketingEvent.objects.create(
            event_id="evt_retry_test_001",
            event_name="Purchase",
            platform="meta_capi",
            capi_status="FAILED",
        )
        res_patch = self.client.patch(
            f"/api/v1/admin/marketing/events/{ev.id}",
            data=json.dumps({"utm_source": "facebook", "utm_campaign": "spring_sale_2026"}),
            content_type="application/json",
        )
        self.assertEqual(res_patch.status_code, 200)

        res_retry = self.client.post(f"/api/v1/admin/marketing/events/{ev.id}/retry")
        self.assertEqual(res_retry.status_code, 200)
        ev.refresh_from_db()
        self.assertEqual(ev.capi_status, "SENT")

        res_sync = self.client.post(
            "/api/v1/marketing/events/pixel-sync",
            data=json.dumps({"event_name": "Purchase", "event_id": "evt_retry_test_001", "fbp": "fb.1.123"}),
            content_type="application/json",
        )
        self.assertEqual(res_sync.status_code, 200)
        self.assertTrue(res_sync.json()["data"]["linked_server_event"])

        res_test = self.client.post(
            "/api/v1/admin/marketing/events/test-dispatch",
            data=json.dumps({"platform": "meta_capi", "event_name": "Purchase", "amount": 450}),
            content_type="application/json",
        )
        self.assertEqual(res_test.status_code, 200)
        self.assertTrue(res_test.json()["data"]["pii_sanitized"])

        res_bulk_ev = self.client.post(
            "/api/v1/admin/marketing/events/bulk-action",
            data=json.dumps({"event_ids": [str(ev.id)], "action": "delete"}),
            content_type="application/json",
        )
        self.assertEqual(res_bulk_ev.status_code, 200)

        # 3. Campaign PATCH + bulk delete
        camp = MarketingCampaign.objects.create(
            utm_campaign="edit_camp_2026",
            platform="facebook",
            utm_source="facebook",
            utm_medium="cpc",
            daily_ad_spend=Decimal("500.00"),
            recorded_date=timezone.now().date(),
        )
        res_camp_patch = self.client.patch(
            f"/api/v1/admin/marketing/campaigns/{camp.id}",
            data=json.dumps({"daily_ad_spend": "750.00", "utm_content": "carousel_v2"}),
            content_type="application/json",
        )
        self.assertEqual(res_camp_patch.status_code, 200)
        camp.refresh_from_db()
        self.assertEqual(camp.daily_ad_spend, Decimal("750.00"))
        self.assertEqual(camp.utm_content, "carousel_v2")

        res_camp_bulk = self.client.post(
            "/api/v1/admin/marketing/campaigns/bulk-action",
            data=json.dumps({"campaign_ids": [str(camp.id)], "action": "delete"}),
            content_type="application/json",
        )
        self.assertEqual(res_camp_bulk.status_code, 200)
