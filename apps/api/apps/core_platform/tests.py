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





