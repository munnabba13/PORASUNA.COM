# -*- coding: utf-8 -*-
import json
import uuid
from django.test import TestCase, Client
from django.db import transaction
from apps.core_platform.envelopes import build_success_envelope, build_error_envelope
from apps.core_platform.exceptions import (
    PorasunaException,
    PORASUNA_ERROR_REGISTRY,
    IdempotencyKeyRequiredException,
    IdempotencyConflictException,
)
from apps.core_platform.outbox import TransactionalOutboxEvent, publish_outbox_event
from apps.core_platform.rate_limit import RateLimiter

class Phase0FoundationTestCase(TestCase):
    def setUp(self):
        self.client = Client()

    def test_01_health_liveness(self):
        """Verify GET /api/v1/health returns HTTP 200 with success envelope."""
        response = self.client.get("/api/v1/health")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["success"])
        self.assertEqual(data["data"]["status"], "UP")
        self.assertEqual(data["data"]["service"], "porasuna-api")
        self.assertIn("request_id", data["meta"])
        self.assertIn("timestamp", data["meta"])
        self.assertTrue(response.headers.get("X-Request-Id").startswith("req_"))
        print("\n[PROVE-IT 1] Health Liveness Probe: PASS (HTTP 200, status=UP)")

    def test_02_health_readiness(self):
        """Verify GET /api/v1/ready returns HTTP 200 and probes database."""
        response = self.client.get("/api/v1/ready")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["success"])
        self.assertEqual(data["data"]["status"], "READY")
        self.assertEqual(data["data"]["dependencies"]["database"], "UP")
        print("\n[PROVE-IT 2] Health Readiness Probe: PASS (HTTP 200, DB=UP)")

    def test_03_universal_success_envelope(self):
        """Verify standard success response envelope structure."""
        response = self.client.get("/api/v1/test/envelope?name=Tareq")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["success"])
        self.assertEqual(data["data"]["greeting"], "স্বাগতম, Tareq!")
        self.assertEqual(data["data"]["role"], "STUDENT")
        self.assertIn("meta", data)
        self.assertIn("request_id", data["meta"])
        print("\n[PROVE-IT 3] Universal Success Envelope: PASS (greeting validated, meta present)")

    def test_04_universal_error_envelope(self):
        """Verify standard error response envelope structure & HTTP status."""
        response = self.client.post("/api/v1/test/error?code=INVALID_CREDENTIALS")
        self.assertEqual(response.status_code, 401)
        data = response.json()
        self.assertFalse(data["success"])
        self.assertEqual(data["error"]["code"], "INVALID_CREDENTIALS")
        self.assertEqual(data["error"]["message"], "ভুল মোবাইল নম্বর বা পাসওয়ার্ড প্রদান করা হয়েছে।")
        self.assertIn("request_id", data["error"])
        self.assertIn("timestamp", data["error"])
        print("\n[PROVE-IT 4] Universal Error Envelope: PASS (code=INVALID_CREDENTIALS, status=401)")

    def test_05_all_61_error_codes_registry(self):
        """Verify all 61 error codes are present with valid HTTP status and Bengali messages."""
        self.assertGreaterEqual(len(PORASUNA_ERROR_REGISTRY), 61)
        for code, info in PORASUNA_ERROR_REGISTRY.items():
            self.assertIn("status", info, f"Missing status in error code {code}")
            self.assertIn("message", info, f"Missing message in error code {code}")
            self.assertIn(info["status"], [400, 401, 403, 404, 409, 410, 422, 423, 428, 429, 500, 503])
            # Verify message contains authentic Bengali unicode characters
            has_bengali = any('\u0980' <= char <= '\u09FF' for char in info["message"])
            self.assertTrue(has_bengali, f"Error code {code} message is not in Bengali: {info['message']}")
        print(f"\n[PROVE-IT 5] Error Codes Registry: PASS (Verified {len(PORASUNA_ERROR_REGISTRY)} codes with Bengali messages)")

    def test_06_request_id_middleware(self):
        """Verify request ID is preserved when passed by client, or generated when missing."""
        custom_id = "req_custom_client_trace_99999"
        response = self.client.get("/api/v1/health", HTTP_X_REQUEST_ID=custom_id)
        self.assertEqual(response.headers.get("X-Request-Id"), custom_id)
        data = response.json()
        self.assertEqual(data["meta"]["request_id"], custom_id)
        print("\n[PROVE-IT 6] Request ID Propagation: PASS (custom client ID echoed)")

    def test_07_idempotency_workflow(self):
        """
        Verify Idempotency-Key workflow:
        1. First request -> 200 OK & cache stored
        2. Replay with same key & same payload -> 200 OK & X-Cache: HIT
        3. Replay with same key & DIFFERENT payload -> 409 Conflict
        """
        idempotency_key = f"idem_{uuid.uuid4().hex}"
        payload_1 = {"action": "ENROLL", "course_id": "c_hsc_phys_01"}
        payload_2 = {"action": "ENROLL", "course_id": "c_buet_math_02"}

        # 1. First request
        res1 = self.client.post(
            "/api/v1/test/idempotent-mutation",
            data=json.dumps(payload_1),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=idempotency_key
        )
        self.assertEqual(res1.status_code, 200)
        data1 = res1.json()
        self.assertTrue(data1["success"])
        self.assertEqual(data1["data"]["received_payload"], payload_1)

        # 2. Replay request with exact same payload
        res2 = self.client.post(
            "/api/v1/test/idempotent-mutation",
            data=json.dumps(payload_1),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=idempotency_key
        )
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(res2.headers.get("X-Cache"), "HIT")
        self.assertEqual(res2.headers.get("Idempotent-Replay"), "true")
        data2 = res2.json()
        self.assertEqual(data2["data"]["received_payload"], payload_1)

        # 3. Request with same key but DIFFERENT payload (Must trigger 409 Conflict)
        res3 = self.client.post(
            "/api/v1/test/idempotent-mutation",
            data=json.dumps(payload_2),
            content_type="application/json",
            HTTP_IDEMPOTENCY_KEY=idempotency_key
        )
        self.assertEqual(res3.status_code, 409)
        data3 = res3.json()
        self.assertFalse(data3["success"])
        self.assertEqual(data3["error"]["code"], "IDEMPOTENCY_CONFLICT")
        print("\n[PROVE-IT 7] Idempotency Middleware: PASS (Cache Hit & 409 Conflict verified)")

    def test_08_idempotency_required_check(self):
        """Verify mutating orders route without Idempotency-Key returns 400."""
        res = self.client.post(
            "/api/v1/orders",
            data=json.dumps({"course_id": "c_1"}),
            content_type="application/json"
        )
        self.assertEqual(res.status_code, 400)
        data = res.json()
        self.assertEqual(data["error"]["code"], "IDEMPOTENCY_KEY_REQUIRED")
        print("\n[PROVE-IT 8] Idempotency Requirement: PASS (Missing key returns 400 IDEMPOTENCY_KEY_REQUIRED)")

    def test_09_transactional_outbox_event(self):
        """Verify transactional outbox event creation within an atomic transaction."""
        with transaction.atomic():
            event = publish_outbox_event(
                event_type="ORDER_CREATED",
                payload={"order_id": "ord_999", "amount": 3500.00}
            )
            self.assertEqual(event.status, "PENDING")
            self.assertEqual(event.event_type, "ORDER_CREATED")
        
        # Verify persistence
        db_event = TransactionalOutboxEvent.objects.get(id=event.id)
        self.assertEqual(db_event.payload["order_id"], "ord_999")
        print("\n[PROVE-IT 9] Transactional Outbox: PASS (Event created & persisted)")

    def test_10_rate_limiter_logic(self):
        """Verify sliding-window rate limiter logic."""
        limiter = RateLimiter(cache_alias="default")
        key = f"test_rate_limit_{uuid.uuid4().hex}"
        
        # Allow 5 requests
        for i in range(5):
            allowed, remaining, _ = limiter.is_allowed(key, max_requests=5, window_seconds=60)
            self.assertTrue(allowed)
        
        # 6th request must be blocked
        allowed, remaining, retry_after = limiter.is_allowed(key, max_requests=5, window_seconds=60)
        self.assertFalse(allowed)
        self.assertEqual(remaining, 0)
        self.assertGreater(retry_after, 0)
        print("\n[PROVE-IT 10] Rate Limiter Logic: PASS (6th request blocked with retry-after)")

    def test_11_core_platform_admin_api_endpoints(self):
        """Verify Domain 5 Admin API endpoints: Platform Settings, Audit Logs, and Outbox."""
        from apps.users_auth.models import User
        from apps.core_platform.tokens import sign_payload
        admin_user, _ = User.objects.get_or_create(
            phone="01999999999",
            defaults={"email": "admin@porasuna.com", "first_name": "Admin", "is_staff": True, "is_superuser": True}
        )
        admin_user.is_staff = True
        admin_user.is_superuser = True
        admin_user.save()
        token = sign_payload({"sub": str(admin_user.id), "user_id": str(admin_user.id)}, token_type="ACCESS")
        auth_hdr = {"HTTP_AUTHORIZATION": f"Bearer {token}"}

        # 1. Platform Settings
        res_set = self.client.get("/api/v1/admin/platform-settings", **auth_hdr)
        self.assertEqual(res_set.status_code, 200)

        res_create_set = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "test_feature_flag",
                "value": {"enabled": True},
                "description": "Test Feature Flag",
                "is_public": False
            }),
            content_type="application/json",
            **auth_hdr
        )
        self.assertEqual(res_create_set.status_code, 200)

        res_toggle = self.client.post("/api/v1/admin/platform-settings/test_feature_flag/toggle-public", **auth_hdr)
        self.assertEqual(res_toggle.status_code, 200)
        self.assertTrue(res_toggle.json()["data"]["is_public"])

        res_del_set = self.client.delete("/api/v1/admin/platform-settings/test_feature_flag", **auth_hdr)
        self.assertEqual(res_del_set.status_code, 200)

        # 2. Audit Logs
        res_audit = self.client.get("/api/v1/admin/audit-logs", **auth_hdr)
        self.assertEqual(res_audit.status_code, 200)

        res_audit_opt = self.client.get("/api/v1/admin/audit-logs/options", **auth_hdr)
        self.assertEqual(res_audit_opt.status_code, 200)

        # 3. Outbox Events
        res_outbox = self.client.get("/api/v1/admin/outbox-events", **auth_hdr)
        self.assertEqual(res_outbox.status_code, 200)

        res_create_ob = self.client.post(
            "/api/v1/admin/outbox-events",
            data=json.dumps({
                "event_type": "ORDER_PURCHASE_COMPLETED",
                "payload": {"order_number": "ORD-TEST-12345", "user_phone": "01700000001"}
            }),
            content_type="application/json",
            **auth_hdr
        )
        self.assertEqual(res_create_ob.status_code, 200)
        ob_id = res_create_ob.json()["data"]["id"]

        # Dispatch single event
        res_disp = self.client.post(f"/api/v1/admin/outbox-events/{ob_id}/dispatch", **auth_hdr)
        self.assertEqual(res_disp.status_code, 200)

        # Dispatch all batch
        res_disp_all = self.client.post("/api/v1/admin/outbox-events/dispatch-all", **auth_hdr)
        self.assertEqual(res_disp_all.status_code, 200)

        # Delete outbox event
        res_del_ob = self.client.delete(f"/api/v1/admin/outbox-events/{ob_id}", **auth_hdr)
        self.assertEqual(res_del_ob.status_code, 200)
        print("\n[PROVE-IT 11] Admin Domain 5 API Endpoints: PASS (Settings, Audit & Outbox)")

    def test_12_frontend_cms_validation_history_and_seed(self):
        """Verify all 6 Frontend CMS validators, AuditLog history snapshots, and idempotent seeding."""
        from apps.core_platform.models import PlatformSetting, AuditLog
        from apps.core_platform.cms_settings import FRONTEND_CMS_DEFAULTS, seed_frontend_cms_settings
        from apps.users_auth.models import User, Role, UserRole
        from apps.core_platform.tokens import sign_payload

        admin, _ = User.objects.get_or_create(
            phone="01999999998",
            defaults={
                "email": "cmsadmin@porasuna.com",
                "first_name": "CMS",
                "last_name": "Admin",
                "is_staff": True,
                "is_superuser": True,
            },
        )
        admin.is_staff = True
        admin.is_superuser = True
        admin.save()
        super_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "Super Admin"})
        UserRole.objects.get_or_create(user=admin, role=super_role)
        token = sign_payload({"sub": str(admin.id), "user_id": str(admin.id)}, token_type="ACCESS")
        auth_hdr = {"HTTP_AUTHORIZATION": f"Bearer {token}"}

        seed_frontend_cms_settings()
        for key in FRONTEND_CMS_DEFAULTS:
            self.assertTrue(PlatformSetting.objects.filter(id=key, is_public=True).exists())

        # Invalid payment config (all gateways disabled) -> 400
        bad_pay = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "payment_gateways_config",
                "value": {"bkash_enabled": False, "nagad_enabled": False, "manual_enabled": False},
                "is_public": True,
            }),
            content_type="application/json",
            **auth_hdr,
        )
        self.assertEqual(bad_pay.status_code, 400)
        self.assertEqual(bad_pay.json()["error"]["code"], "AT_LEAST_ONE_GATEWAY_REQUIRED")

        # Invalid announcement hex color -> 400
        bad_ann = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "frontend_announcements",
                "value": {"enabled": True, "text": "Hello", "bg_color": "red"},
                "is_public": True,
            }),
            content_type="application/json",
            **auth_hdr,
        )
        self.assertEqual(bad_ann.status_code, 400)

        # Valid save -> records AuditLog & appears in /history
        good_stats = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "frontend_stats_counters",
                "value": {
                    "enabled": True,
                    "theme_style": "emerald",
                    "items": [{"id": "s1", "label": "শিক্ষার্থী", "value": "১০ লাখ+", "is_active": True}],
                },
                "is_public": True,
            }),
            content_type="application/json",
            **auth_hdr,
        )
        self.assertEqual(good_stats.status_code, 200)
        self.assertTrue(AuditLog.objects.filter(resource_type="PlatformSetting", resource_id="frontend_stats_counters").exists())

        hist_res = self.client.get("/api/v1/admin/platform-settings/frontend_stats_counters/history", **auth_hdr)
        self.assertEqual(hist_res.status_code, 200)
        self.assertGreaterEqual(len(hist_res.json()["data"]), 1)

        # Re-seeding preserves existing admin changes
        seed_frontend_cms_settings()
        current = PlatformSetting.objects.get(id="frontend_stats_counters")
        self.assertEqual(current.value.get("theme_style"), "emerald")

        # Separate manual bKash / Nagad account validation & live metrics endpoint
        pay_ok = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "payment_gateways_config",
                "value": {
                    "bkash_enabled": True,
                    "nagad_enabled": True,
                    "manual_enabled": True,
                    "manual_bkash_enabled": True,
                    "manual_nagad_enabled": True,
                    "bkash_account_number": "01711000001",
                    "bkash_account_type": "merchant",
                    "nagad_account_number": "01811000002",
                    "nagad_account_type": "personal",
                    "default_method": "bkash",
                },
                "is_public": True,
            }),
            content_type="application/json",
            **auth_hdr,
        )
        self.assertEqual(pay_ok.status_code, 200)

        live_stats_res = self.client.get("/api/v1/admin/platform-settings/live-stats-metrics", **auth_hdr)
        self.assertEqual(live_stats_res.status_code, 200)
        self.assertIn("published_ebooks", live_stats_res.json()["data"])
        self.assertIn("total_users", live_stats_res.json()["data"])

        # BKashPaymentGateway honors DB bkash_live_enabled
        from apps.commerce.services import BKashPaymentGateway
        PlatformSetting.objects.update_or_create(
            id="bkash_live_enabled",
            defaults={"value": {"enabled": True}, "is_public": True},
        )
        self.assertFalse(BKashPaymentGateway.is_simulated_mode())
        PlatformSetting.objects.update_or_create(
            id="bkash_live_enabled",
            defaults={"value": {"enabled": False}, "is_public": True},
        )
        self.assertTrue(BKashPaymentGateway.is_simulated_mode())

        # Ebooks config display flags
        eb_res = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "frontend_ebooks_config",
                "value": {
                    "card_style": "glass",
                    "default_sort": "popular",
                    "show_discount_badge": True,
                    "show_free_preview_badge": True,
                    "show_author": False,
                    "show_pages_badge": False,
                    "show_catalog_sort": True,
                },
                "is_public": True,
            }),
            content_type="application/json",
            **auth_hdr,
        )
        self.assertEqual(eb_res.status_code, 200)

        # Announcements invalid schedule window -> 400, valid queue + window -> 200
        bad_sched = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "frontend_announcements",
                "value": {
                    "enabled": True,
                    "text": "Primary Notice",
                    "starts_at": "2026-12-10T10:00",
                    "ends_at": "2026-12-01T10:00",
                },
                "is_public": True,
            }),
            content_type="application/json",
            **auth_hdr,
        )
        self.assertEqual(bad_sched.status_code, 400)
        self.assertEqual(bad_sched.json()["error"]["code"], "INVALID_SCHEDULE_WINDOW")

        good_queue = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "frontend_announcements",
                "value": {
                    "enabled": True,
                    "text": "Primary Notice",
                    "starts_at": "2026-01-01T00:00",
                    "ends_at": "2026-12-31T23:59",
                    "rotation_seconds": 5,
                    "queue": [
                        {"id": "q1", "text": "Second Notice", "text_en": "Second", "is_active": True},
                    ],
                },
                "is_public": True,
            }),
            content_type="application/json",
            **auth_hdr,
        )
        self.assertEqual(good_queue.status_code, 200)

        # Stats auto-sync item resolves live ORM count in /public/settings
        auto_stats = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "frontend_stats_counters",
                "value": {
                    "enabled": True,
                    "theme_style": "cards",
                    "items": [
                        {
                            "id": "auto_users",
                            "label": "রেজিস্টার্ড শিক্ষার্থী",
                            "label_en": "Registered Students",
                            "source": "auto",
                            "metric_key": "total_users",
                            "suffix": "+",
                            "suffix_en": "+",
                            "value": "০+",
                            "is_active": True,
                        }
                    ],
                },
                "is_public": True,
            }),
            content_type="application/json",
            **auth_hdr,
        )
        self.assertEqual(auto_stats.status_code, 200)
        pub_res = self.client.get("/api/v1/public/settings")
        self.assertEqual(pub_res.status_code, 200)
        auto_item = pub_res.json()["data"]["frontend_stats_counters"]["items"][0]
        self.assertGreaterEqual(auto_item.get("live_count", 0), 1)

        # Export & import JSON bundle
        exp_res = self.client.get("/api/v1/admin/platform-settings/export-bundle", **auth_hdr)
        self.assertEqual(exp_res.status_code, 200)
        bundle = exp_res.json()["data"]["settings"]
        self.assertIn("frontend_ebooks_config", bundle)
        bundle["frontend_ebooks_config"]["show_author"] = True
        imp_res = self.client.post(
            "/api/v1/admin/platform-settings/import-bundle",
            data=json.dumps({"settings": bundle}),
            content_type="application/json",
            **auth_hdr,
        )
        self.assertEqual(imp_res.status_code, 200)
        self.assertIn("frontend_ebooks_config", imp_res.json()["data"]["imported_keys"])


class CorePlatformAdminSectionTestCase(TestCase):
    def setUp(self):
        from apps.users_auth.models import User
        self.client = Client()
        self.admin = User.objects.create_user(
            email="core_admin@porasuna.com",
            password="Password123!",
            first_name="Core",
            last_name="Admin",
            is_staff=True,
            is_superuser=True,
        )
        self.client.force_login(self.admin)

    def test_platform_setting_toggle_and_delete_create_audit_logs(self):
        from apps.core_platform.models import AuditLog, PlatformSetting

        PlatformSetting.objects.create(
            id="test_feature_flag",
            value={"enabled": False},
            description="Test flag",
            is_public=False,
        )

        # Toggle public -> should create PLATFORM_SETTING_TOGGLE_PUBLIC audit log
        tog = self.client.post("/api/v1/admin/platform-settings/test_feature_flag/toggle-public")
        self.assertEqual(tog.status_code, 200)
        self.assertTrue(tog.json()["data"]["is_public"])
        self.assertTrue(
            AuditLog.objects.filter(
                action="PLATFORM_SETTING_TOGGLE_PUBLIC",
                resource_type="PlatformSetting",
                resource_id="test_feature_flag",
            ).exists()
        )

        # Summary endpoint
        sum_res = self.client.get("/api/v1/admin/platform-settings/summary")
        self.assertEqual(sum_res.status_code, 200)
        self.assertGreaterEqual(sum_res.json()["data"]["public"], 1)

        # Delete -> should create PLATFORM_SETTING_DELETE audit log
        del_res = self.client.delete("/api/v1/admin/platform-settings/test_feature_flag")
        self.assertEqual(del_res.status_code, 200)
        self.assertTrue(
            AuditLog.objects.filter(
                action="PLATFORM_SETTING_DELETE",
                resource_type="PlatformSetting",
                resource_id="test_feature_flag",
            ).exists()
        )

    def test_audit_logs_pagination_options_and_csv_export(self):
        from apps.core_platform.models import AuditLog

        for i in range(5):
            AuditLog.objects.create(
                actor_user=self.admin,
                action=f"TEST_ACTION_{i}",
                resource_type="TestRes",
                resource_id=str(i),
                ip_address="127.0.0.1",
                user_agent="pytest",
                payload={"idx": i},
            )

        opt = self.client.get("/api/v1/admin/audit-logs/options")
        self.assertEqual(opt.status_code, 200)
        self.assertGreaterEqual(opt.json()["data"]["counts"]["total"], 5)

        lst = self.client.get("/api/v1/admin/audit-logs?page=1&page_size=2")
        self.assertEqual(lst.status_code, 200)
        body = lst.json()
        self.assertEqual(len(body["data"]), 2)
        self.assertEqual(body["meta"]["pagination"]["page"], 1)
        self.assertGreaterEqual(body["meta"]["pagination"]["total_pages"], 3)

        csv_res = self.client.get("/api/v1/admin/audit-logs/export.csv")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("text/csv", csv_res["Content-Type"])
        self.assertIn("TEST_ACTION_0", csv_res.content.decode("utf-8"))

    def test_outbox_pagination_retry_failed_and_csv_export(self):
        ev = TransactionalOutboxEvent.objects.create(
            event_type="CAPI_PURCHASE_DISPATCH",
            payload={"order_number": "ORD-TEST-99"},
            status="FAILED",
            error_log="Simulated timeout",
            retry_count=5,
        )

        opt = self.client.get("/api/v1/admin/outbox-events/options")
        self.assertEqual(opt.status_code, 200)
        self.assertEqual(opt.json()["data"]["counts"]["failed"], 1)

        retry_res = self.client.post(f"/api/v1/admin/outbox-events/{ev.id}/retry")
        self.assertEqual(retry_res.status_code, 200)
        self.assertTrue(retry_res.json()["data"]["success"])
        ev.refresh_from_db()
        self.assertEqual(ev.status, "DISPATCHED")

        csv_res = self.client.get("/api/v1/admin/outbox-events/export.csv")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("CAPI_PURCHASE_DISPATCH", csv_res.content.decode("utf-8"))


class Phase3OutboxHealthAndWorkersTests(TestCase):
    """Verifies transactional outbox backoff retry, stale lock sweep, refund notifications, health & ARQ workers."""

    def test_outbox_recoverable_failure_resets_to_pending_with_backoff_and_reclaims_stale_locks(self):
        from datetime import timedelta
        from unittest.mock import patch
        from django.core import mail
        from django.utils import timezone
        from apps.core_platform.outbox import (
            process_pending_outbox_events,
            process_single_outbox_event,
            recover_stale_processing_outbox_events,
        )

        # 1. Recoverable error during dispatch resets status to PENDING + schedules next_retry_at (never wedged PROCESSING)
        ev = TransactionalOutboxEvent.objects.create(
            event_type="ORDER_REFUND_COMPLETED",
            payload={
                "order_id": "00000000-0000-0000-0000-000000000001",
                "order_number": "ORD-OUT-1",
                "user_email": "buyer@porasuna.com",
                "amount": "150.00",
                "reason": "Test retry",
                "gateway_refund_id": "REF_FAIL",
            },
            status="PROCESSING",
        )
        with patch(
            "apps.users_auth.email.send_refund_confirmation_email",
            return_value={"success": False, "error": "SMTP temporary timeout"},
        ):
            ok = process_single_outbox_event(ev)
        self.assertFalse(ok)
        ev.refresh_from_db()
        self.assertEqual(ev.status, "PENDING")
        self.assertEqual(ev.retry_count, 1)
        self.assertIsNotNone(ev.next_retry_at)
        self.assertGreater(ev.next_retry_at, timezone.now())

        # Event with future next_retry_at is NOT picked prematurely
        pick_early = process_pending_outbox_events()
        self.assertEqual(pick_early["total_picked"], 0)

        # 2. Stale PROCESSING lock older than 5 minutes is reclaimed back to PENDING
        stale_ev = TransactionalOutboxEvent.objects.create(
            event_type="CAPI_PURCHASE_DISPATCH",
            payload={"order_number": "ORD-STALE-1"},
            status="PROCESSING",
        )
        TransactionalOutboxEvent.objects.filter(id=stale_ev.id).update(
            updated_at=timezone.now() - timedelta(minutes=10)
        )
        reclaimed = recover_stale_processing_outbox_events(stale_minutes=5)
        self.assertGreaterEqual(reclaimed, 1)
        stale_ev.refresh_from_db()
        self.assertEqual(stale_ev.status, "PENDING")

        # 3. ORDER_REFUND_COMPLETED actually delivers refund confirmation email
        mail.outbox.clear()
        ref_ev = TransactionalOutboxEvent.objects.create(
            event_type="ORDER_REFUND_COMPLETED",
            payload={
                "order_id": "00000000-0000-0000-0000-000000000001",
                "order_number": "ORD-REF-1",
                "user_email": "refundee@porasuna.com",
                "amount": "250.00",
                "reason": "Duplicate purchase",
                "gateway_refund_id": "REF_999",
                "is_partial": False,
            },
            status="PENDING",
        )
        self.assertTrue(process_single_outbox_event(ref_ev))
        ref_ev.refresh_from_db()
        self.assertEqual(ref_ev.status, "DISPATCHED")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("ORD-REF-1", mail.outbox[0].subject)

    def test_health_readiness_handles_missing_exam_cache_and_arq_workers_safe(self):
        import asyncio
        from unittest.mock import AsyncMock, MagicMock, patch
        from apps.core_platform.health import check_readiness
        from workers.high_priority import enqueue_arq_task
        from workers.bulk_evaluation import BulkWorkerSettings

        readiness = check_readiness()
        self.assertNotIn("DEGRADED", str(readiness["dependencies"]["redis_exam"]))
        self.assertIn("UP", str(readiness["dependencies"]["redis_exam"]))
        self.assertEqual(BulkWorkerSettings.queue_name, "bulk_evaluation")

        # Enqueue inside active asyncio loop does not crash with RuntimeError
        fake_pool = MagicMock()
        fake_pool.enqueue_job = AsyncMock(return_value=None)
        fake_pool.close = AsyncMock(return_value=None)

        async def _call_inside_loop():
            with patch.dict("os.environ", {"USE_ASYNC_ARQ_WORKER": "True"}), \
                 patch("workers.high_priority.WorkerSettings.redis_settings", object()), \
                 patch("workers.high_priority.create_pool", AsyncMock(return_value=fake_pool)):
                return enqueue_arq_task("process_outbox_task", batch_size=10)

        self.assertTrue(asyncio.run(_call_inside_loop()))


class StudentTestimonialsTestCase(TestCase):
    def setUp(self):
        from apps.users_auth.models import User, Role, UserRole
        from apps.core_platform.tokens import sign_payload

        self.client = Client()
        self.admin = User.objects.create_user(
            email="testi_admin@porasuna.com",
            password="Password123!",
            first_name="Testi",
            last_name="Admin",
            is_staff=True,
            is_superuser=True,
        )
        super_role, _ = Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "Super Admin"})
        UserRole.objects.get_or_create(user=self.admin, role=super_role)
        admin_tok = sign_payload({"sub": str(self.admin.id), "user_id": str(self.admin.id)}, token_type="ACCESS")
        self.admin_hdr = {"HTTP_AUTHORIZATION": f"Bearer {admin_tok}"}

        self.student = User.objects.create_user(
            email="student_reviewer@porasuna.com",
            password="Password123!",
            first_name="রাহিম",
            last_name="উদ্দিন",
            is_staff=False,
            is_superuser=False,
        )
        student_tok = sign_payload({"sub": str(self.student.id), "user_id": str(self.student.id)}, token_type="ACCESS")
        self.student_hdr = {"HTTP_AUTHORIZATION": f"Bearer {student_tok}"}

    def test_testimonials_cms_student_submission_and_admin_moderation_lifecycle(self):
        from apps.core_platform.models import AuditLog, PlatformSetting, StudentTestimonial
        from apps.core_platform.cms_settings import seed_frontend_cms_settings

        seed_frontend_cms_settings()
        self.assertTrue(PlatformSetting.objects.filter(id="frontend_testimonials", is_public=True).exists())
        self.assertEqual(StudentTestimonial.objects.filter(status="APPROVED", is_active=True).count(), 3)

        # 1. Student cannot access admin endpoint
        forbidden_res = self.client.get("/api/v1/admin/testimonials", **self.student_hdr)
        self.assertEqual(forbidden_res.status_code, 403)

        # 2. Invalid CMS config rejected
        bad_cms = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "frontend_testimonials",
                "value": {"enabled": True, "title": "", "theme_style": "cards"},
                "is_public": True,
            }),
            content_type="application/json",
            **self.admin_hdr,
        )
        self.assertEqual(bad_cms.status_code, 400)
        self.assertEqual(bad_cms.json()["error"]["code"], "EMPTY_TESTIMONIALS_TITLE")

        # 3. Student submits review -> PENDING by default, hidden from /public/testimonials until approved
        sub_res = self.client.post(
            "/api/v1/testimonials/submit",
            data=json.dumps({
                "student_name": "রাহিম উদ্দিন",
                "role_label": "BUET ভর্তি পরীক্ষার্থী",
                "quote": "পড়াশুনা.com-এ প্রতিটি বই খুব পরিষ্কার এবং পড়া অনেক সহজ হয়েছে।",
                "rating": 5,
                "avatar_color": "teal",
            }),
            content_type="application/json",
            **self.student_hdr,
        )
        self.assertEqual(sub_res.status_code, 200)
        created_id = sub_res.json()["data"]["testimonial"]["id"]
        self.assertEqual(sub_res.json()["data"]["testimonial"]["status"], "PENDING")

        pub_before = self.client.get("/api/v1/public/testimonials")
        self.assertEqual(pub_before.status_code, 200)
        pub_ids_before = [it["id"] for it in pub_before.json()["data"]["items"]]
        self.assertNotIn(created_id, pub_ids_before)

        # 4. Admin approves review -> appears on /public/testimonials
        mod_res = self.client.post(
            f"/api/v1/admin/testimonials/{created_id}/moderate",
            data=json.dumps({"action": "APPROVE"}),
            content_type="application/json",
            **self.admin_hdr,
        )
        self.assertEqual(mod_res.status_code, 200)
        self.assertEqual(mod_res.json()["data"]["testimonial"]["status"], "APPROVED")
        self.assertTrue(AuditLog.objects.filter(resource_type="StudentTestimonial", resource_id=created_id).exists())

        pub_after = self.client.get("/api/v1/public/testimonials")
        pub_ids_after = [it["id"] for it in pub_after.json()["data"]["items"]]
        self.assertIn(created_id, pub_ids_after)

        # 5. Admin edits testimonial content (PUT and PATCH)
        edit_res = self.client.put(
            f"/api/v1/admin/testimonials/{created_id}",
            data=json.dumps({
                "student_name": "রাহিম উদ্দিন (আপডেটেড)",
                "role_label": "BUET ২০২৬",
                "quote": "আপডেট করা অভিজ্ঞতা: চমৎকার স্মার্ট রিডার।",
                "rating": 4,
                "avatar_color": "blue",
                "status": "APPROVED",
                "is_active": True,
                "is_featured": True,
                "display_order": 0,
            }),
            content_type="application/json",
            **self.admin_hdr,
        )
        self.assertEqual(edit_res.status_code, 200)
        self.assertEqual(edit_res.json()["data"]["testimonial"]["rating"], 4)

        patch_res = self.client.patch(
            f"/api/v1/admin/testimonials/{created_id}",
            data=json.dumps({
                "student_name": "রাহিম উদ্দিন (আপডেটেড)",
                "role_label": "BUET ২০২৬",
                "quote": "আপডেট করা অভিজ্ঞতা: চমৎকার স্মার্ট রিডার।",
                "rating": 5,
                "avatar_color": "emerald",
                "status": "APPROVED",
                "is_active": True,
                "is_featured": True,
                "display_order": 0,
            }),
            content_type="application/json",
            **self.admin_hdr,
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["data"]["testimonial"]["rating"], 5)

        # 6. Admin hides single testimonial (TOGGLE_ACTIVE) -> excluded from public feed
        hide_res = self.client.post(
            f"/api/v1/admin/testimonials/{created_id}/moderate",
            data=json.dumps({"action": "TOGGLE_ACTIVE"}),
            content_type="application/json",
            **self.admin_hdr,
        )
        self.assertEqual(hide_res.status_code, 200)
        self.assertFalse(hide_res.json()["data"]["testimonial"]["is_active"])
        pub_hidden = self.client.get("/api/v1/public/testimonials")
        self.assertNotIn(created_id, [it["id"] for it in pub_hidden.json()["data"]["items"]])

        # 7. Admin turns off entire section (`enabled: False`) -> /public/testimonials returns empty items + enabled=False
        off_res = self.client.post(
            "/api/v1/admin/platform-settings",
            data=json.dumps({
                "id": "frontend_testimonials",
                "value": {
                    "enabled": False,
                    "title": "শিক্ষার্থীরা পড়াশুনা.com নিয়ে কী বলছে?",
                    "theme_style": "dark",
                    "max_homepage_items": 6,
                    "allow_student_submissions": False,
                    "auto_approve": False,
                    "require_purchase": True,
                },
                "is_public": True,
            }),
            content_type="application/json",
            **self.admin_hdr,
        )
        self.assertEqual(off_res.status_code, 200)
        pub_off = self.client.get("/api/v1/public/testimonials")
        self.assertFalse(pub_off.json()["data"]["config"]["enabled"])
        self.assertEqual(pub_off.json()["data"]["items"], [])

        # 8. Blocked student submission when allow_student_submissions=False
        blocked_res = self.client.post(
            "/api/v1/testimonials/submit",
            data=json.dumps({"quote": "চেষ্টা করছি কিন্তু বন্ধ থাকার কথা।", "rating": 5}),
            content_type="application/json",
            **self.student_hdr,
        )
        self.assertEqual(blocked_res.status_code, 403)

        # 9. Admin deletes testimonial
        del_res = self.client.delete(f"/api/v1/admin/testimonials/{created_id}", **self.admin_hdr)
        self.assertEqual(del_res.status_code, 200)
        self.assertFalse(StudentTestimonial.objects.filter(id=created_id).exists())


class MobileCorsHeadersTestCase(TestCase):
    """Phase 1 Mobile Readiness: Verify CORS allows X-Device-Name alongside X-Device-Fingerprint."""

    def test_cors_preflight_allows_device_name_header(self):
        res = self.client.options(
            "/api/v1/auth/login",
            HTTP_ORIGIN="http://localhost:3000",
        )
        self.assertEqual(res.status_code, 200)
        allow_headers = res.headers.get("Access-Control-Allow-Headers", "")
        self.assertIn("X-Device-Fingerprint", allow_headers)
        self.assertIn("X-Device-Name", allow_headers)
        self.assertIn("Idempotency-Key", allow_headers)


class Phase6PushAndNotificationsTestCase(TestCase):
    """Phase 6: PushDeviceToken lifecycle, Outbox -> UserNotification inbox, and swap/logout deactivation."""

    def setUp(self):
        from apps.users_auth.models import User, UserDevice
        from apps.core_platform.tokens import sign_payload

        self.client = Client()
        self.user = User.objects.create_user(
            email="phase6_notif@porasuna.com",
            password="StrongPassword123!",
            first_name="Nabila",
            last_name="Rahman",
            email_verified=True,
        )
        self.fp1 = "a" * 64
        self.fp2 = "b" * 64
        self.fp3 = "c" * 64
        self.access_token = sign_payload(
            {"sub": str(self.user.id), "user_id": str(self.user.id)},
            token_type="ACCESS",
        )
        # Pre-seed 1 active device to inspect swap later too
        self.dev1 = UserDevice.objects.create(
            user=self.user,
            device_fingerprint=self.fp1,
            device_name="Android Pixel",
            device_type="ANDROID",
            user_agent="PorasunaMobile/1.0",
            ip_address="127.0.0.1",
            slot_number=1,
            is_active=True,
        )

    def test_push_token_registration_outbox_notifications_and_deactivation(self):
        from apps.core_platform.models import PushDeviceToken, UserNotification
        from apps.core_platform.outbox import process_single_outbox_event

        # 1. Sentinel fingerprint blocked
        bad_res = self.client.post(
            "/api/v1/notifications/push-tokens",
            data=json.dumps({"fcm_token": "fcm_valid_token_123456", "platform": "ANDROID"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token}",
            HTTP_X_DEVICE_FINGERPRINT="fp_default_fallback_hash",
        )
        self.assertEqual(bad_res.status_code, 400)
        self.assertEqual(bad_res.json()["error"]["code"], "DEVICE_FINGERPRINT_REQUIRED")

        # 2. Register push token for device 1
        reg_res = self.client.post(
            "/api/v1/notifications/push-tokens",
            data=json.dumps({
                "fcm_token": "fcm_android_token_abcdefghij",
                "platform": "ANDROID",
                "device_name": "Pixel 8",
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token}",
            HTTP_X_DEVICE_FINGERPRINT=self.fp1,
        )
        self.assertEqual(reg_res.status_code, 200)
        self.assertTrue(reg_res.json()["data"]["is_active"])
        self.assertTrue(
            PushDeviceToken.objects.filter(
                user=self.user, device_fingerprint=self.fp1, is_active=True
            ).exists()
        )

        # 3. Publish & process ORDER_PURCHASE_COMPLETED + USER_DEVICE_SWAPPED outbox events
        order_evt = publish_outbox_event(
            "ORDER_PURCHASE_COMPLETED",
            {
                "order_id": str(uuid.uuid4()),
                "order_number": "ORD-P6-101",
                "user_id": str(self.user.id),
                "payable_amount": "240.00",
                "books_unlocked": [{"ebook_id": "e1"}],
            },
        )
        self.assertTrue(process_single_outbox_event(order_evt))
        # Re-processing same event must remain idempotent
        self.assertTrue(process_single_outbox_event(order_evt))

        swap_evt = publish_outbox_event(
            "USER_DEVICE_SWAPPED",
            {
                "user_id": str(self.user.id),
                "new_device_name": "Galaxy S24",
            },
        )
        self.assertTrue(process_single_outbox_event(swap_evt))

        # 4. Notifications inbox returns both items with unread_count=2
        list_res = self.client.get(
            "/api/v1/notifications",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token}",
        )
        self.assertEqual(list_res.status_code, 200)
        data = list_res.json()["data"]
        self.assertEqual(data["unread_count"], 2)
        self.assertEqual(len(data["items"]), 2)
        first_id = data["items"][0]["id"]

        # 5. Mark single read -> unread_count becomes 1
        read_one = self.client.post(
            f"/api/v1/notifications/{first_id}/read",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token}",
        )
        self.assertEqual(read_one.status_code, 200)
        self.assertTrue(read_one.json()["data"]["is_read"])

        unread_check = self.client.get(
            "/api/v1/notifications?unread_only=true",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token}",
        )
        self.assertEqual(unread_check.json()["data"]["unread_count"], 1)
        self.assertEqual(len(unread_check.json()["data"]["items"]), 1)

        # 6. Mark all read -> unread_count=0
        read_all = self.client.post(
            "/api/v1/notifications/read-all",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token}",
        )
        self.assertEqual(read_all.status_code, 200)
        self.assertEqual(read_all.json()["data"]["unread_count"], 0)
        self.assertEqual(UserNotification.objects.filter(user=self.user, is_read=False).count(), 0)

        # 7. Deactivate push token for fp1 via DELETE /notifications/push-tokens
        del_res = self.client.delete(
            "/api/v1/notifications/push-tokens",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token}",
            HTTP_X_DEVICE_FINGERPRINT=self.fp1,
        )
        self.assertEqual(del_res.status_code, 200)
        self.assertEqual(del_res.json()["data"]["deactivated"], 1)
        self.assertFalse(
            PushDeviceToken.objects.filter(
                user=self.user, device_fingerprint=self.fp1, is_active=True
            ).exists()
        )

    def test_device_swap_and_logout_automatically_deactivate_push_tokens(self):
        from apps.core_platform.models import PushDeviceToken, TransactionalOutboxEvent
        from apps.users_auth.models import UserDevice

        # Log in with Device 1 (Android) & register push token
        r1 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": "phase6_notif@porasuna.com",
                "password": "StrongPassword123!",
                "device_fingerprint": self.fp1,
                "device_type": "ANDROID",
            }),
            content_type="application/json",
            HTTP_X_DEVICE_NAME="Android Slot 1",
        )
        self.assertEqual(r1.status_code, 200)
        tok1 = r1.json()["data"]["access_token"]
        dev1_id = r1.json()["data"]["device_id"]
        self.client.post(
            "/api/v1/notifications/push-tokens",
            data=json.dumps({"fcm_token": "fcm_slot1_token_12345678", "platform": "ANDROID"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok1}",
            HTTP_X_DEVICE_FINGERPRINT=self.fp1,
        )

        # Log in with Device 2 (iOS) & register push token
        r2 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": "phase6_notif@porasuna.com",
                "password": "StrongPassword123!",
                "device_fingerprint": self.fp2,
                "device_type": "IOS",
            }),
            content_type="application/json",
            HTTP_X_DEVICE_NAME="iOS Slot 2",
        )
        self.assertEqual(r2.status_code, 200)
        tok2 = r2.json()["data"]["access_token"]
        rt2 = r2.json()["data"]["refresh_token"]
        self.client.post(
            "/api/v1/notifications/push-tokens",
            data=json.dumps({"fcm_token": "fcm_slot2_token_12345678", "platform": "IOS"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok2}",
            HTTP_X_DEVICE_FINGERPRINT=self.fp2,
        )

        # Login with Device 3 triggers 409; swapping out Device 1 deactivates slot 1's push token
        r3 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": "phase6_notif@porasuna.com",
                "password": "StrongPassword123!",
                "device_fingerprint": self.fp3,
                "device_type": "ANDROID",
            }),
            content_type="application/json",
            HTTP_X_DEVICE_NAME="Android Slot 3",
        )
        self.assertEqual(r3.status_code, 409)
        pending = r3.json()["error"]["details"]["pending_login_token"]

        swap = self.client.post(
            "/api/v1/auth/device-challenge/swap",
            data=json.dumps({
                "pending_login_token": pending,
                "device_id_to_replace": dev1_id,
                "device_fingerprint": self.fp3,
                "device_name": "Android Slot 3",
                "device_type": "ANDROID",
            }),
            content_type="application/json",
        )
        self.assertEqual(swap.status_code, 200)
        self.assertFalse(
            PushDeviceToken.objects.filter(
                user=self.user, device_fingerprint=self.fp1, is_active=True
            ).exists()
        )
        self.assertTrue(
            TransactionalOutboxEvent.objects.filter(
                event_type="USER_DEVICE_SWAPPED",
            ).exists()
        )
        self.assertTrue(
            PushDeviceToken.objects.filter(
                user=self.user, device_fingerprint=self.fp2, is_active=True
            ).exists()
        )

        # Logging out Device 2 deactivates fp2's push token cleanly
        out = self.client.post(
            "/api/v1/auth/logout",
            data=json.dumps({"refresh_token": rt2}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {tok2}",
        )
        self.assertEqual(out.status_code, 200)
        self.assertFalse(
            PushDeviceToken.objects.filter(
                user=self.user, device_fingerprint=self.fp2, is_active=True
            ).exists()
        )


class AppDistributionTestCase(TestCase):
    """Comprehensive security, validation, release-switch & download tests for APK + PWA distribution."""

    def setUp(self):
        import tempfile
        from django.test import override_settings
        from apps.users_auth.models import Role, User, UserRole

        self.tmpdir = tempfile.TemporaryDirectory()
        self._override = override_settings(APP_RELEASES_STORAGE_PATH=self.tmpdir.name)
        self._override.enable()
        self.client = Client()

        admin_role, _ = Role.objects.get_or_create(
            id="SUPER_ADMIN", defaults={"name": "Super Admin", "is_system_role": True}
        )
        self.admin = User.objects.create_user(
            email="apk_admin@porasuna.com",
            first_name="Apk",
            last_name="Admin",
            password="StrongPassword123!",
            is_staff=True,
            is_superuser=True,
        )
        UserRole.objects.create(user=self.admin, role=admin_role)

        self.student = User.objects.create_user(
            email="apk_student@porasuna.com",
            first_name="Apk",
            last_name="Student",
            password="StrongPassword123!",
        )

        self.admin_token = self._login("apk_admin@porasuna.com", "1" * 64)
        self.student_token = self._login("apk_student@porasuna.com", "2" * 64)

    def tearDown(self):
        self._override.disable()
        self.tmpdir.cleanup()

    def _login(self, email: str, fp: str) -> str:
        res = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": email,
                "password": "StrongPassword123!",
                "device_fingerprint": fp,
                "device_type": "WEB",
            }),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()["data"]["access_token"]

    @staticmethod
    def _make_zip_bytes(entries: dict[str, bytes]) -> bytes:
        import io
        import zipfile

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for name, content in entries.items():
                zf.writestr(name, content)
        return buf.getvalue()

    def test_upload_validation_rbac_lifecycle_range_download_and_events(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.core_platform.models import AppDownloadEvent, AppRelease

        # 1. Public discovery works without auth
        pub0 = self.client.get("/api/v1/public/app-distribution")
        self.assertEqual(pub0.status_code, 200)
        self.assertIsNone(pub0.json()["data"]["android_release"])
        self.assertTrue(pub0.json()["data"]["pwa_config"]["enabled"])

        # 2. Unauthorized & non-admin upload rejected
        valid_apk_v1 = self._make_zip_bytes({
            "AndroidManifest.xml": b"\x03\x00\x08\x00manifest",
            "classes.dex": b"dex\n035\x00dummycode" * 40,
        })
        unauth = self.client.post(
            "/api/v1/admin/app-releases",
            data={
                "file": SimpleUploadedFile("p.apk", valid_apk_v1, content_type="application/vnd.android.package-archive"),
                "version_name": "1.0.0",
                "version_code": "1",
            },
        )
        self.assertEqual(unauth.status_code, 401)

        non_admin = self.client.post(
            "/api/v1/admin/app-releases",
            data={
                "file": SimpleUploadedFile("p.apk", valid_apk_v1, content_type="application/vnd.android.package-archive"),
                "version_name": "1.0.0",
                "version_code": "1",
            },
            HTTP_AUTHORIZATION=f"Bearer {self.student_token}",
        )
        self.assertEqual(non_admin.status_code, 403)

        # 3. Spoofed / dangerous uploads rejected
        bad_cases = [
            ("malware.exe", valid_apk_v1, "application/octet-stream", "INVALID_APK_EXTENSION"),
            ("fake.apk", b"%PDF-1.4 fake pdf content", "application/vnd.android.package-archive", "INVALID_APK_SIGNATURE"),
            ("nomanifest.apk", self._make_zip_bytes({"classes.dex": b"dex"}), "application/zip", "MISSING_ANDROID_MANIFEST"),
            ("nocode.apk", self._make_zip_bytes({"AndroidManifest.xml": b"xml"}), "application/zip", "INVALID_APK_PAYLOAD"),
            ("traversal.apk", self._make_zip_bytes({"../evil.sh": b"rm", "AndroidManifest.xml": b"xml", "classes.dex": b"dex"}), "application/zip", "UNSAFE_APK_ENTRY"),
        ]
        for fname, content, mime, expected_code in bad_cases:
            bad = self.client.post(
                "/api/v1/admin/app-releases",
                data={
                    "file": SimpleUploadedFile(fname, content, content_type=mime),
                    "version_name": "1.0.0",
                    "version_code": "1",
                },
                HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
            )
            self.assertEqual(bad.status_code, 400, f"Expected 400 for {fname}: {bad.content}")
            self.assertEqual(bad.json()["error"]["code"], expected_code)

        # 4. Upload valid v1.0.0 active
        up1 = self.client.post(
            "/api/v1/admin/app-releases",
            data={
                "file": SimpleUploadedFile("porasuna-1.0.0.apk", valid_apk_v1, content_type="application/vnd.android.package-archive"),
                "version_name": "1.0.0",
                "version_code": "1",
                "release_notes": "প্রথম রিলিজ",
                "activate_now": "true",
            },
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
        )
        self.assertEqual(up1.status_code, 200, up1.content)
        rel1_id = up1.json()["data"]["release"]["id"]
        rel1_sha = up1.json()["data"]["release"]["sha256_checksum"]
        self.assertEqual(len(rel1_sha), 64)

        # 5. Download endpoint serves exact APK bytes, MIME type & security headers
        dl = self.client.get("/api/v1/public/app-distribution/android/download")
        self.assertEqual(dl.status_code, 200)
        self.assertEqual(dl["Content-Type"], "application/vnd.android.package-archive")
        self.assertEqual(dl["X-Content-Type-Options"], "nosniff")
        self.assertEqual(dl["X-SHA256-Checksum"], rel1_sha)
        self.assertIn('filename="porasuna-v1.0.0.apk"', dl["Content-Disposition"])
        body_bytes = b"".join(dl.streaming_content)
        self.assertEqual(body_bytes, valid_apk_v1)

        # Range download returns 206 partial bytes
        rng = self.client.get(
            "/api/v1/public/app-distribution/android/download",
            HTTP_RANGE="bytes=0-15",
        )
        self.assertEqual(rng.status_code, 206)
        self.assertEqual(len(b"".join(rng.streaming_content)), 16)
        self.assertEqual(AppRelease.objects.get(id=rel1_id).download_count, 2)

        # 6. Upload v1.1.0 auto-deactivates v1.0.0 (single active invariant)
        valid_apk_v2 = self._make_zip_bytes({
            "AndroidManifest.xml": b"\x03\x00\x08\x00manifest_v2",
            "lib/arm64-v8a/libapp.so": b"ELF_DUMMY",
        })
        up2 = self.client.post(
            "/api/v1/admin/app-releases",
            data={
                "file": SimpleUploadedFile("porasuna-1.1.0.apk", valid_apk_v2, content_type="application/vnd.android.package-archive"),
                "version_name": "1.1.0",
                "version_code": "2",
                "activate_now": "true",
            },
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
        )
        self.assertEqual(up2.status_code, 200, up2.content)
        rel2_id = up2.json()["data"]["release"]["id"]
        self.assertFalse(AppRelease.objects.get(id=rel1_id).is_active)
        self.assertTrue(AppRelease.objects.get(id=rel2_id).is_active)

        # Deleting active release blocked
        del_active = self.client.delete(
            f"/api/v1/admin/app-releases/{rel2_id}",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
        )
        self.assertEqual(del_active.status_code, 400)

        # Restore v1.0.0 and delete inactive v1.1.0
        restore = self.client.post(
            f"/api/v1/admin/app-releases/{rel1_id}/activate",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
        )
        self.assertEqual(restore.status_code, 200)
        self.assertTrue(AppRelease.objects.get(id=rel1_id).is_active)
        self.assertFalse(AppRelease.objects.get(id=rel2_id).is_active)

        del_old = self.client.delete(
            f"/api/v1/admin/app-releases/{rel2_id}",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
        )
        self.assertEqual(del_old.status_code, 200)
        self.assertFalse(AppRelease.objects.filter(id=rel2_id).exists())

        # 7. Public event allowlist & spoofing block
        spoof = self.client.post(
            "/api/v1/public/app-distribution/events",
            data=json.dumps({"event_type": "APK_DOWNLOAD_STARTED"}),
            content_type="application/json",
        )
        self.assertEqual(spoof.status_code, 400)

        ok_ev = self.client.post(
            "/api/v1/public/app-distribution/events",
            data=json.dumps({"event_type": "PWA_GUIDE_VIEW", "platform": "IOS"}),
            content_type="application/json",
        )
        self.assertEqual(ok_ev.status_code, 200)
        self.assertTrue(AppDownloadEvent.objects.filter(event_type="PWA_GUIDE_VIEW", platform="IOS").exists())

        # 8. Admin PWA config validation & save
        bad_color = self.client.put(
            "/api/v1/admin/pwa-config",
            data=json.dumps({"theme_color": "not-a-hex"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
        )
        self.assertEqual(bad_color.status_code, 400)

        ok_cfg = self.client.put(
            "/api/v1/admin/pwa-config",
            data=json.dumps({"theme_color": "#0B836C", "show_ios_guide": True}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.admin_token}",
        )
        self.assertEqual(ok_cfg.status_code, 200)
        self.assertEqual(ok_cfg.json()["data"]["pwa_config"]["theme_color"], "#0B836C")








