# -*- coding: utf-8 -*-
"""
apps/users_auth/tests.py
End-to-End Verification Test Suite for PORASUNA Identity & Access Management (Phase 3):
- Test 1: Log in with Device A (succeeds, Slot 1).
- Test 2: Log in with Device B (succeeds, Slot 2).
- Test 3: Log in with Device C (fails with 409 Conflict, receives pending_login_token).
- Test 4: Swap Device A for Device C (Device A session revoked, Device C becomes active in Slot 1).
- Test 5: Verify Device A can no longer access protected endpoints (returns 401 Unauthorized).
- Test 6: Customer voluntarily disconnects one device (DELETE /api/v1/auth/devices/{id}).
- Test 7: Admin 1-click device reset (POST /api/v1/admin/users/{id}/reset-devices with audit log).
- Test 8: OTP rate limiting & 3-try lockout protection.
- Test 9: Argon2id password hashing and registration verification.
- Test 10: Refresh token flow and session revocation.
"""

import json
from django.test import TestCase, Client
from django.core.cache import cache
from apps.users_auth.models import (
    User, Role, UserRole, UserDevice, UserSession, SupportDeviceResetAudit, OTPVerification, GlobalAuthSetting
)
from apps.users_auth.services import AuthService, DeviceService, OTPService
from apps.core_platform.tokens import verify_token


class PorasunaAuthPhase3TestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()

        # Seed roles
        self.customer_role, _ = Role.objects.get_or_create(
            id="CUSTOMER",
            defaults={"name": "গ্রাহক (Customer)", "is_system_role": True}
        )
        self.admin_role, _ = Role.objects.get_or_create(
            id="SUPER_ADMIN",
            defaults={"name": "সুপার অ্যাডমিন", "is_system_role": True}
        )

        # Create standard customer
        self.customer_email = "student@porasuna.com"
        self.customer_phone = "+8801711000001"
        self.customer_password = "SecureCustomer@123"
        self.customer = User.objects.create_user(
            email=self.customer_email,
            phone=self.customer_phone,
            password=self.customer_password,
            first_name="Rahim",
            last_name="Uddin",
            is_active=True
        )
        UserRole.objects.create(user=self.customer, role=self.customer_role)

        # Create staff admin
        self.admin_email = "admin@porasuna.com"
        self.admin_password = "Admin@123456"
        self.admin_user = User.objects.create_superuser(
            email=self.admin_email,
            password=self.admin_password,
            first_name="Admin",
            last_name="Lead"
        )
        UserRole.objects.create(user=self.admin_user, role=self.admin_role)

    def test_smart_two_device_lock_and_swap_challenge_lifecycle(self):
        """
        Verification of configurable 2-device lock mode via GlobalAuthSetting
        (backend default is now 3 devices; admins can set 2/3/4/5 from policy).
        """
        from apps.users_auth.models import GlobalAuthSetting
        GlobalAuthSetting.set_setting(
            "device_reset_policy",
            {
                "allow_staff_reset": True,
                "require_otp_verification": False,
                "monthly_abuse_threshold": 3,
                "monthly_swap_limit": 2,
                "require_reason_min_length": 5,
                "max_devices_per_user": 2,
            },
        )
        fp_device_a = "fp_device_a_hash_11111111111111111111111111111111111111111111"
        fp_device_b = "fp_device_b_hash_22222222222222222222222222222222222222222222"
        fp_device_c = "fp_device_c_hash_33333333333333333333333333333333333333333333"

        # ---------------------------------------------------------------------
        # TEST 1: Log in with Device A (succeeds, Slot 1)
        # ---------------------------------------------------------------------
        resp_a = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.customer_email,
                "password": self.customer_password,
                "device_fingerprint": fp_device_a,
                "device_name": "Chrome on Windows 11",
                "device_type": "WEB"
            }),
            content_type="application/json"
        )
        self.assertEqual(resp_a.status_code, 200, f"Device A login failed: {resp_a.content}")
        data_a = resp_a.json()["data"]
        token_a = data_a["access_token"]
        self.assertEqual(data_a["registered_slot"], 1)

        # Verify DB has exactly 1 active device in slot 1
        active_devices = UserDevice.objects.filter(user=self.customer, is_active=True)
        self.assertEqual(active_devices.count(), 1)
        device_a = active_devices.first()
        self.assertEqual(device_a.slot_number, 1)
        self.assertEqual(device_a.device_fingerprint, fp_device_a)

        # ---------------------------------------------------------------------
        # TEST 2: Log in with Device B (succeeds, Slot 2)
        # ---------------------------------------------------------------------
        resp_b = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.customer_email,
                "password": self.customer_password,
                "device_fingerprint": fp_device_b,
                "device_name": "Safari on iPhone 15",
                "device_type": "IOS"
            }),
            content_type="application/json"
        )
        self.assertEqual(resp_b.status_code, 200, f"Device B login failed: {resp_b.content}")
        data_b = resp_b.json()["data"]
        token_b = data_b["access_token"]
        self.assertEqual(data_b["registered_slot"], 2)

        # Verify DB has exactly 2 active devices (slots 1 and 2)
        active_devices = UserDevice.objects.filter(user=self.customer, is_active=True).order_by('slot_number')
        self.assertEqual(active_devices.count(), 2)
        self.assertEqual(active_devices[0].slot_number, 1)
        self.assertEqual(active_devices[1].slot_number, 2)

        # ---------------------------------------------------------------------
        # TEST 3: Log in with Device C (fails with 409 Conflict, receives pending_login_token)
        # ---------------------------------------------------------------------
        resp_c = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.customer_email,
                "password": self.customer_password,
                "device_fingerprint": fp_device_c,
                "device_name": "Firefox on Ubuntu Desktop",
                "device_type": "WEB"
            }),
            content_type="application/json"
        )
        self.assertEqual(resp_c.status_code, 409, f"Device C expected 409 Conflict, got: {resp_c.status_code}")
        body_c = resp_c.json()

        # Check pending_login_token and active_devices present in response
        err_details = body_c.get("error", {}).get("details", {})
        pending_token = body_c.get("pending_login_token") or body_c.get("details", {}).get("pending_login_token") or err_details.get("pending_login_token")
        self.assertIsNotNone(pending_token, "409 Conflict must return pending_login_token")

        active_devs = body_c.get("active_devices") or body_c.get("details", {}).get("active_devices") or err_details.get("active_devices")
        self.assertEqual(len(active_devs), 2, "409 Conflict must list currently active devices")

        # Active count in DB remains strictly 2 (Device C was NOT registered)
        self.assertEqual(UserDevice.objects.filter(user=self.customer, is_active=True).count(), 2)

        # ---------------------------------------------------------------------
        # TEST 4: Swap Device A for Device C (Device A session revoked, Device C becomes active in Slot 1)
        # ---------------------------------------------------------------------
        # Customer chooses to replace Device A (active_devs[0])
        target_device_id = active_devs[0]["device_id"]

        resp_swap = self.client.post(
            "/api/v1/auth/device-challenge/swap",
            data=json.dumps({
                "pending_login_token": pending_token,
                "target_device_id": target_device_id,
                "device_fingerprint": fp_device_c,
                "device_name": "Firefox on Ubuntu Desktop"
            }),
            content_type="application/json"
        )
        self.assertEqual(resp_swap.status_code, 200, f"Swap failed: {resp_swap.content}")
        swap_data = resp_swap.json()["data"]
        token_c = swap_data["access_token"]
        self.assertEqual(swap_data["active_slot"], 1, "Device C must vacate and occupy Slot 1")

        # Verify DB state:
        # Device A is now inactive
        device_a.refresh_from_db()
        self.assertFalse(device_a.is_active, "Device A must be marked inactive")

        # Device C is now active in Slot 1
        device_c = UserDevice.objects.filter(user=self.customer, device_fingerprint=fp_device_c, is_active=True).first()
        self.assertIsNotNone(device_c, "Device C must be active in DB")
        self.assertEqual(device_c.slot_number, 1)

        # Total active devices count is still strictly 2 (Device C in Slot 1, Device B in Slot 2)
        self.assertEqual(UserDevice.objects.filter(user=self.customer, is_active=True).count(), 2)

        # ---------------------------------------------------------------------
        # TEST 5: Verify Device A can no longer access protected endpoints (returns 401 Unauthorized)
        # ---------------------------------------------------------------------
        # Device A attempts to access protected endpoint (/api/v1/auth/devices) using old token_a
        resp_protected_a = self.client.get(
            "/api/v1/auth/devices",
            HTTP_AUTHORIZATION=f"Bearer {token_a}"
        )
        self.assertEqual(
            resp_protected_a.status_code, 401,
            f"Device A must be rejected with 401 Unauthorized, got: {resp_protected_a.status_code}"
        )

        # Conversely, new Device C can successfully access protected endpoints
        resp_protected_c = self.client.get(
            "/api/v1/auth/devices",
            HTTP_AUTHORIZATION=f"Bearer {token_c}"
        )
        self.assertEqual(resp_protected_c.status_code, 200)
        c_payload = resp_protected_c.json()["data"]
        c_devices = c_payload.get("devices", []) if isinstance(c_payload, dict) else c_payload
        self.assertEqual(len(c_devices), 2)
        device_names = [d["device_name"] for d in c_devices]
        self.assertIn("Firefox on Ubuntu Desktop", device_names)
        self.assertIn("Safari on iPhone 15", device_names)

    def test_customer_voluntary_device_disconnection(self):
        """
        Test 6: Customer voluntarily disconnects one device (DELETE /api/v1/auth/devices/{id}).
        """
        # Register 2 devices
        res1 = AuthService.login(
            identifier=self.customer_email,
            password=self.customer_password,
            fingerprint="fp_vol_1",
            device_name="Laptop 1"
        )
        token1 = res1["access_token"]

        res2 = AuthService.login(
            identifier=self.customer_email,
            password=self.customer_password,
            fingerprint="fp_vol_2",
            device_name="Laptop 2"
        )

        self.assertEqual(UserDevice.objects.filter(user=self.customer, is_active=True).count(), 2)
        dev2 = UserDevice.objects.filter(user=self.customer, device_fingerprint="fp_vol_2").first()

        # Disconnect Laptop 2 using token1
        resp_del = self.client.delete(
            f"/api/v1/auth/devices/{dev2.id}",
            HTTP_AUTHORIZATION=f"Bearer {token1}"
        )
        self.assertEqual(resp_del.status_code, 200)

        # Verify only 1 device remains active
        self.assertEqual(UserDevice.objects.filter(user=self.customer, is_active=True).count(), 1)
        dev2.refresh_from_db()
        self.assertFalse(dev2.is_active)

    def test_admin_one_click_device_reset_with_audit(self):
        """
        Test 7: Admin 1-click device reset (POST /api/v1/admin/users/{id}/reset-devices).
        """
        # Register 2 devices for customer
        AuthService.login(identifier=self.customer_email, password=self.customer_password, fingerprint="fp_rst_1", device_name="Device 1")
        AuthService.login(identifier=self.customer_email, password=self.customer_password, fingerprint="fp_rst_2", device_name="Device 2")
        self.assertEqual(UserDevice.objects.filter(user=self.customer, is_active=True).count(), 2)

        # Admin login
        admin_res = AuthService.login(identifier=self.admin_email, password=self.admin_password, fingerprint="fp_admin", device_name="Admin Console")
        admin_token = admin_res["access_token"]

        # Call reset endpoint
        resp_rst = self.client.post(
            f"/api/v1/admin/users/{self.customer.id}/reset-devices",
            data=json.dumps({"reason": "Customer reported stolen hardware"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {admin_token}"
        )
        self.assertEqual(resp_rst.status_code, 200)
        rst_data = resp_rst.json()["data"]
        self.assertEqual(rst_data["cleared_devices"], 2)

        # DB verification: 0 active devices
        self.assertEqual(UserDevice.objects.filter(user=self.customer, is_active=True).count(), 0)

        # Audit record verification
        audit = SupportDeviceResetAudit.objects.filter(user=self.customer).first()
        self.assertIsNotNone(audit, "SupportDeviceResetAudit must be recorded")
        self.assertEqual(audit.agent, self.admin_user)
        self.assertEqual(audit.reason, "Customer reported stolen hardware")

    def test_otp_abuse_protection_and_rate_limiting(self):
        """
        Test 8: OTP sliding window rate limits (max 3/15 min) and 3-try lockout.
        """
        GlobalAuthSetting.set_setting("mobile_otp_enabled", True)
        phone = "+8801811223344"

        # Request 1
        res1 = OTPService.send_otp(phone=phone, purpose="LOGIN")
        self.assertIn("challenge_id", res1)
        self.assertEqual(res1["expires_in_seconds"], 180)
        self.assertEqual(res1["resend_available_in"], 60)

        # Immediate resend within 60s MUST be rejected with RateLimitExceededException
        with self.assertRaises(Exception):
            OTPService.send_otp(phone=phone, purpose="LOGIN")

        # Simulate waiting 60s cooldown between subsequent requests within 15-min window
        cache.delete(f"otp_cd:{phone}")
        res2 = OTPService.send_otp(phone=phone, purpose="LOGIN")
        self.assertIn("challenge_id", res2)

        cache.delete(f"otp_cd:{phone}")
        res3 = OTPService.send_otp(phone=phone, purpose="LOGIN")
        self.assertIn("challenge_id", res3)
        valid_code = res3["_dev_otp"]

        # Prior challenge must have been invalidated when res3 was issued
        with self.assertRaises(Exception):
            OTPService.verify_otp(challenge_id=res2["challenge_id"], code=res2["_dev_otp"])

        # Request 4: Exceeds rate limit (max 3 per 15 min) even after cooldown expires
        cache.delete(f"otp_cd:{phone}")
        with self.assertRaises(Exception):
            OTPService.send_otp(phone=phone, purpose="LOGIN")

        # Wrong code attempt 1
        with self.assertRaises(Exception):
            OTPService.verify_otp(challenge_id=res3["challenge_id"], code="000000")

        # Wrong code attempt 2
        with self.assertRaises(Exception):
            OTPService.verify_otp(challenge_id=res3["challenge_id"], code="111111")

        # Wrong code attempt 3: Lockout / Challenge Voided
        with self.assertRaises(Exception):
            OTPService.verify_otp(challenge_id=res3["challenge_id"], code="222222")

        # Even correct code fails once 3 attempts exceeded
        with self.assertRaises(Exception):
            OTPService.verify_otp(challenge_id=res3["challenge_id"], code=valid_code)

    def test_argon2id_password_hashing_and_registration(self):
        """
        Test 9: Verify Argon2id password hashing is applied on user creation & registration.
        """
        new_email = "new_customer@porasuna.com"
        new_pass = "StrongArgon2@2026"

        res = AuthService.register(
            first_name="Sakib",
            last_name="Al Hasan",
            email=new_email,
            password=new_pass
        )
        self.assertEqual(res["email"], new_email)
        self.assertTrue(res["otp_required"])
        self.assertNotIn("access_token", res)

        # Verify registration OTP -> activates account & mints tokens
        ver_res = OTPService.verify_otp(
            challenge_id=res["otp_challenge_id"],
            code=res["_dev_otp"],
            purpose="REGISTRATION",
        )
        self.assertIn("access_token", ver_res)

        # Check DB user password starts with argon2
        user = User.objects.get(email=new_email)
        self.assertTrue(user.email_verified)
        self.assertTrue(
            user.password.startswith("argon2"),
            f"Password must be hashed with Argon2id, got prefix: {user.password[:15]}"
        )

        # Verify authentication
        login_res = AuthService.login(
            identifier=new_email,
            password=new_pass,
            fingerprint="fp_sakib_web"
        )
        self.assertEqual(login_res["user"]["email"], new_email)

    def test_refresh_token_lifecycle(self):
        """
        Test 10: Refresh token issues new access tokens and revoked session prevents refresh.
        """
        login_res = AuthService.login(
            identifier=self.customer_email,
            password=self.customer_password,
            fingerprint="fp_refresh_test"
        )
        refresh_token = login_res["refresh_token"]

        # Refresh access token (rotates refresh_token)
        ref_res = AuthService.refresh_token(refresh_token)
        self.assertIn("access_token", ref_res)
        self.assertIn("refresh_token", ref_res)
        self.assertNotEqual(ref_res["refresh_token"], refresh_token)

        # Logout user
        AuthService.logout(user=self.customer, refresh_token_str=ref_res["refresh_token"])

        # Subsequent refresh attempt with either token must fail
        with self.assertRaises(Exception):
            AuthService.refresh_token(ref_res["refresh_token"])
        with self.assertRaises(Exception):
            AuthService.refresh_token(refresh_token)

    def test_groups_and_permissions_endpoints(self):
        """
        Test 11: Django Group and Permission endpoints (Create, List, Update, Delete).
        """
        from django.contrib.auth.models import Group, Permission
        self.client.force_login(self.admin_user)

        # 1. List available permissions
        res_perms = self.client.get('/api/v1/admin/groups/permissions')
        self.assertEqual(res_perms.status_code, 200)
        perms_data = res_perms.json().get('data', [])
        self.assertTrue(len(perms_data) > 0)
        first_perm_id = perms_data[0]['id']

        # 2. Create group
        res_create = self.client.post(
            '/api/v1/admin/groups',
            data=json.dumps({"name": "Test Group Alpha", "permission_ids": [first_perm_id]}),
            content_type='application/json'
        )
        self.assertEqual(res_create.status_code, 200)
        group_id = res_create.json()['data']['id']
        self.assertEqual(res_create.json()['data']['name'], "Test Group Alpha")

        # 3. List groups
        res_list = self.client.get('/api/v1/admin/groups')
        self.assertEqual(res_list.status_code, 200)
        groups = res_list.json().get('data', [])
        self.assertTrue(any(g['id'] == group_id for g in groups))

        # 4. Update group
        res_update = self.client.patch(
            f'/api/v1/admin/groups/{group_id}',
            data=json.dumps({"name": "Test Group Beta"}),
            content_type='application/json'
        )
        self.assertEqual(res_update.status_code, 200)
        self.assertEqual(res_update.json()['data']['name'], "Test Group Beta")

        # 5. Delete group
        res_del = self.client.delete(f'/api/v1/admin/groups/{group_id}')
        self.assertEqual(res_del.status_code, 200)
        self.assertFalse(Group.objects.filter(id=group_id).exists())


class PorasunaAdminSessionsTestCase(TestCase):
    def setUp(self):
        from datetime import datetime, timedelta, timezone
        cache.clear()
        self.client = Client()

        self.customer_role, _ = Role.objects.get_or_create(
            id="CUSTOMER",
            defaults={"name": "গ্রাহক (Customer)", "is_system_role": True}
        )
        self.admin = User.objects.create_superuser(
            email="session_admin@porasuna.com",
            password="AdminPass@2026!",
            first_name="Platform",
            last_name="Admin"
        )
        self.student = User.objects.create_user(
            email="session_student@porasuna.com",
            phone="+8801722334455",
            password="StudentPass@2026!",
            first_name="Karim",
            last_name="Hasan",
            is_active=True
        )
        UserRole.objects.create(user=self.student, role=self.customer_role)

        # Log in student twice on same device (duplicate) + once expired + once locked device
        self.login_1 = AuthService.login(
            identifier=self.student.email,
            password="StudentPass@2026!",
            fingerprint="fp_sess_android",
            device_name="Samsung A54",
            device_type="ANDROID",
            user_agent="PorasunaAndroid/2.1",
            ip_address="103.10.20.30"
        )
        self.login_2 = AuthService.login(
            identifier=self.student.email,
            password="StudentPass@2026!",
            fingerprint="fp_sess_android",
            device_name="Samsung A54",
            device_type="ANDROID",
            user_agent="PorasunaAndroid/2.1",
            ip_address="103.10.20.31"
        )
        self.device_android = UserDevice.objects.get(id=self.login_1["device_id"])

        # Backdate login_1 by 1 hour so deduplicate_device deterministically keeps login_2
        import hashlib
        now = datetime.now(timezone.utc)
        h1 = hashlib.sha256(self.login_1["refresh_token"].encode("utf-8")).hexdigest()
        UserSession.objects.filter(refresh_token_hash=h1).update(created_at=now - timedelta(hours=1))

        # Expired session
        self.expired_session = UserSession.objects.create(
            user=self.student,
            device=self.device_android,
            refresh_token_hash="hash_expired_abcdef1234567890abcdef1234567890abcdef1234567890abcd",
            ip_address="103.10.20.99",
            expires_at=now - timedelta(days=2),
            is_revoked=False,
        )

        # Locked device with active session
        self.locked_device = UserDevice.objects.create(
            user=self.student,
            device_fingerprint="fp_sess_locked_web",
            device_name="Old Firefox",
            device_type="WEB",
            user_agent="Mozilla/5.0 Firefox",
            ip_address="192.168.1.50",
            slot_number=2,
            is_active=False,
        )
        self.locked_dev_session = UserSession.objects.create(
            user=self.student,
            device=self.locked_device,
            refresh_token_hash="hash_locked_1234567890abcdef1234567890abcdef1234567890abcdef12",
            ip_address="192.168.1.50",
            expires_at=now + timedelta(days=15),
            is_revoked=False,
        )

    def test_sessions_search_filter_pagination_and_summary(self):
        self.client.force_login(self.admin)

        # 1. Default listing & counts
        res = self.client.get("/api/v1/admin/sessions?include_summary=true&page=1&page_size=2")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(len(body["data"]["sessions"]), 2)
        self.assertEqual(body["meta"]["pagination"]["total"], 4)
        self.assertEqual(body["meta"]["pagination"]["total_pages"], 2)

        counts = body["data"]["counts"]
        self.assertEqual(counts["total"], 4)
        self.assertEqual(counts["active"], 3)
        self.assertEqual(counts["expired"], 1)
        self.assertEqual(counts["orphaned_or_locked_device"], 1)
        self.assertEqual(counts["duplicate_device_sessions"], 1)
        self.assertEqual(len(body["data"]["user_summaries"]), 1)

        # 2. Search by refresh_token_hash (Django Admin parity)
        res_hash = self.client.get("/api/v1/admin/sessions?search=hash_expired_abcdef")
        self.assertEqual(res_hash.status_code, 200)
        self.assertEqual(len(res_hash.json()["data"]["sessions"]), 1)
        self.assertEqual(res_hash.json()["data"]["sessions"][0]["status"], "EXPIRED")

        # 3. Filter status=ACTIVE excludes expired
        res_active = self.client.get("/api/v1/admin/sessions?status=ACTIVE")
        self.assertEqual(res_active.status_code, 200)
        self.assertEqual(len(res_active.json()["data"]["sessions"]), 3)

        # 4. Filter status=LOCKED_DEVICE
        res_locked = self.client.get("/api/v1/admin/sessions?status=LOCKED_DEVICE")
        self.assertEqual(res_locked.status_code, 200)
        self.assertEqual(len(res_locked.json()["data"]["sessions"]), 1)
        self.assertEqual(res_locked.json()["data"]["sessions"][0]["id"], str(self.locked_dev_session.id))

    def test_session_revoke_invalidates_jwt_and_restore_extend_edit_delete(self):
        self.client.force_login(self.admin)
        token1 = self.login_1["access_token"]

        # Token 1 works initially
        res_ok = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {token1}")
        self.assertEqual(res_ok.status_code, 200)

        # Find session 1 by refresh token hash
        import hashlib
        h1 = hashlib.sha256(self.login_1["refresh_token"].encode("utf-8")).hexdigest()
        s1 = UserSession.objects.get(refresh_token_hash=h1)

        # Inspect detail endpoint
        res_det = self.client.get(f"/api/v1/admin/sessions/{s1.id}")
        self.assertEqual(res_det.status_code, 200)
        self.assertEqual(res_det.json()["data"]["session"]["user_agent"], "PorasunaAndroid/2.1")

        # Revoke session 1 -> token1 must immediately return 401
        res_rev = self.client.post(f"/api/v1/admin/sessions/{s1.id}/revoke")
        self.assertEqual(res_rev.status_code, 200)

        res_blocked = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {token1}")
        self.assertEqual(res_blocked.status_code, 401)

        # Restore session 1 -> token1 works again
        res_rest = self.client.post(f"/api/v1/admin/sessions/{s1.id}/restore")
        self.assertEqual(res_rest.status_code, 200)
        res_ok_again = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {token1}")
        self.assertEqual(res_ok_again.status_code, 200)

        # Patch & Extend session
        res_patch = self.client.patch(
            f"/api/v1/admin/sessions/{s1.id}",
            data=json.dumps({"ip_address": "10.20.30.40", "extend_days": 10}),
            content_type="application/json"
        )
        self.assertEqual(res_patch.status_code, 200)
        s1.refresh_from_db()
        self.assertEqual(s1.ip_address, "10.20.30.40")

        # Delete session
        res_del = self.client.delete(f"/api/v1/admin/sessions/{s1.id}")
        self.assertEqual(res_del.status_code, 200)
        self.assertFalse(UserSession.objects.filter(id=s1.id).exists())

    def test_session_cleanup_bulk_action_and_refresh_logout_endpoints(self):
        self.client.force_login(self.admin)

        # 1. Cleanup deduplicate_device
        res_dedup = self.client.post(
            "/api/v1/admin/sessions/cleanup",
            data=json.dumps({"mode": "deduplicate_device"}),
            content_type="application/json"
        )
        self.assertEqual(res_dedup.status_code, 200)
        self.assertEqual(res_dedup.json()["data"]["affected_count"], 1)

        # 2. Cleanup lock_orphaned
        res_lock = self.client.post(
            "/api/v1/admin/sessions/cleanup",
            data=json.dumps({"mode": "lock_orphaned"}),
            content_type="application/json"
        )
        self.assertEqual(res_lock.status_code, 200)
        self.assertEqual(res_lock.json()["data"]["affected_count"], 1)

        # 3. Auth refresh & logout HTTP endpoints work without TypeError
        token_client = Client()
        res_ref = token_client.post(
            "/api/v1/auth/refresh",
            data=json.dumps({"refresh_token": self.login_2["refresh_token"]}),
            content_type="application/json"
        )
        self.assertEqual(res_ref.status_code, 200)
        self.assertIn("access_token", res_ref.json()["data"])

        res_out = token_client.post(
            "/api/v1/auth/logout",
            data=json.dumps({"refresh_token": self.login_2["refresh_token"]}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.login_2['access_token']}"
        )
        self.assertEqual(res_out.status_code, 200)

        # Ensure Django session-based login is also cleared on /auth/logout
        sess_client = Client()
        sess_client.force_login(self.admin)
        self.assertEqual(sess_client.get("/api/v1/auth/me").status_code, 200)
        self.assertEqual(sess_client.post("/api/v1/auth/logout").status_code, 200)
        self.assertEqual(sess_client.get("/api/v1/auth/me").status_code, 401)

        # 4. Bulk extend_7d and delete
        res_bulk = self.client.post(
            "/api/v1/admin/sessions/bulk-action",
            data=json.dumps({
                "session_ids": [str(self.expired_session.id)],
                "action": "extend_7d"
            }),
            content_type="application/json"
        )
        self.assertEqual(res_bulk.status_code, 200)
        self.expired_session.refresh_from_db()
        self.assertFalse(self.expired_session.is_revoked)

        # 5. Cleanup expired_and_revoked
        res_purge = self.client.post(
            "/api/v1/admin/sessions/cleanup",
            data=json.dumps({"mode": "expired_and_revoked"}),
            content_type="application/json"
        )
        self.assertEqual(res_purge.status_code, 200)
        self.assertGreaterEqual(res_purge.json()["data"]["affected_count"], 3)

    def test_email_otp_priority_registration_and_social_login(self):
        from unittest.mock import patch, MagicMock, MagicMock
        from apps.users_auth.models import OTPVerification

        c = Client()
        # 1. Registration with email + BD phone sends Email-priority OTP challenge
        reg_resp = c.post(
            "/api/v1/auth/register",
            data=json.dumps({
                "full_name": "Tanvir Ahmed",
                "email": "tanvir_reg@example.com",
                "phone": "01711002233",
                "password": "StrongPassword@123",
            }),
            content_type="application/json",
        )
        self.assertEqual(reg_resp.status_code, 200)
        reg_data = reg_resp.json()["data"]
        self.assertIsNotNone(reg_data.get("otp_challenge_id"))
        self.assertNotIn("access_token", reg_data)
        otp_obj = OTPVerification.objects.get(id=reg_data["otp_challenge_id"])
        self.assertEqual(otp_obj.channel, "EMAIL")
        self.assertEqual(otp_obj.email, "tanvir_reg@example.com")
        self.assertIsNone(otp_obj.raw_code)

        reg_ver = c.post(
            "/api/v1/auth/otp/verify",
            data=json.dumps({"challenge_id": reg_data["otp_challenge_id"], "otp_code": reg_data["_dev_otp"]}),
            content_type="application/json",
        )
        self.assertEqual(reg_ver.status_code, 200)
        self.assertIn("access_token", reg_ver.json()["data"])

        # 1b. Duplicate email & duplicate phone return distinct field hints
        dup_email = c.post(
            "/api/v1/auth/register",
            data=json.dumps({
                "full_name": "Duplicate Email",
                "email": "tanvir_reg@example.com",
                "phone": "01711998877",
                "password": "StrongPassword@123",
            }),
            content_type="application/json",
        )
        self.assertEqual(dup_email.status_code, 400)
        self.assertEqual(dup_email.json()["error"]["code"], "IDENTIFIER_ALREADY_EXISTS")
        self.assertEqual(dup_email.json()["error"]["details"].get("field"), "email")

        dup_phone = c.post(
            "/api/v1/auth/register",
            data=json.dumps({
                "full_name": "Duplicate Phone",
                "email": "brand_new_email@example.com",
                "phone": "01711002233",
                "password": "StrongPassword@123",
            }),
            content_type="application/json",
        )
        self.assertEqual(dup_phone.status_code, 400)
        self.assertEqual(dup_phone.json()["error"]["code"], "IDENTIFIER_ALREADY_EXISTS")
        self.assertEqual(dup_phone.json()["error"]["details"].get("field"), "phone")

        # 2. Email OTP login request -> verify -> /auth/login complete flow
        cache.delete("otp_cd:tanvir_reg@example.com")
        otp_req = c.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"email": "tanvir_reg@example.com", "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(otp_req.status_code, 200)
        otp_req_data = otp_req.json()["data"]
        self.assertEqual(otp_req_data["channel"], "EMAIL")
        login_otp_obj = OTPVerification.objects.get(id=otp_req_data["challenge_id"])
        self.assertIsNone(login_otp_obj.raw_code)

        otp_ver = c.post(
            "/api/v1/auth/otp/verify",
            data=json.dumps({"challenge_id": otp_req_data["challenge_id"], "otp_code": otp_req_data["_dev_otp"]}),
            content_type="application/json",
        )
        self.assertEqual(otp_ver.status_code, 200)

        otp_login_resp = c.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": "tanvir_reg@example.com",
                "auth_type": "OTP",
                "otp_challenge_id": otp_req_data["challenge_id"],
                "otp_code": "verified",
            }),
            content_type="application/json",
        )
        self.assertEqual(otp_login_resp.status_code, 200)
        self.assertIn("access_token", otp_login_resp.json()["data"])

        # 2b. Master OTP ON/OFF, Test Mode & SMTP settings toggle
        self.client.force_login(self.admin)
        toggle_off = self.client.post(
            "/api/v1/admin/otp/settings",
            data=json.dumps({"otp_enabled": False, "otp_test_mode_enabled": False}),
            content_type="application/json",
        )
        self.assertEqual(toggle_off.status_code, 200)
        self.assertFalse(toggle_off.json()["data"]["otp_enabled"])

        status_resp = c.get("/api/v1/auth/otp/status")
        self.assertEqual(status_resp.status_code, 200)
        self.assertFalse(status_resp.json()["data"]["otp_enabled"])

        blocked_otp = c.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"email": "tanvir_reg@example.com", "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(blocked_otp.status_code, 400)

        # Turn OTP back ON & save SMTP config
        toggle_on = self.client.post(
            "/api/v1/admin/otp/settings",
            data=json.dumps({
                "otp_enabled": True,
                "smtp_host": "smtp.gmail.com",
                "smtp_port": 587,
                "smtp_user": "mailer@porasuna.com",
                "smtp_password": "app-password-secret",
            }),
            content_type="application/json",
        )
        self.assertEqual(toggle_on.status_code, 200)
        self.assertTrue(toggle_on.json()["data"]["otp_enabled"])
        self.assertTrue(toggle_on.json()["data"]["email_configured"])

    def test_forgot_and_reset_password_full_security_flow(self):
        from datetime import datetime, timedelta, timezone as dt_timezone
        from unittest.mock import patch, MagicMock
        from apps.users_auth.models import OTPVerification, UserSession

        c = Client()
        target_email = "reset_student_unique@example.com"
        reg_r = c.post(
            "/api/v1/auth/register",
            data=json.dumps({
                "full_name": "Reset Student",
                "email": target_email,
                "phone": "01799887766",
                "password": "OldPassword@123",
            }),
            content_type="application/json",
        )
        self.assertEqual(reg_r.status_code, 200)
        reg_d = reg_r.json()["data"]
        ver_r = c.post(
            "/api/v1/auth/otp/verify",
            data=json.dumps({"challenge_id": reg_d["otp_challenge_id"], "otp_code": reg_d["_dev_otp"]}),
            content_type="application/json",
        )
        self.assertEqual(ver_r.status_code, 200)
        reset_user = User.objects.get(email=target_email)

        # 1. Invalid email format rejected
        bad_em = c.post(
            "/api/v1/auth/forgot-password",
            data=json.dumps({"email": "not-an-email"}),
            content_type="application/json",
        )
        self.assertEqual(bad_em.status_code, 422)

        # 2. Non-existent email returns exact same generic 200 (enumeration protection)
        ghost_resp = c.post(
            "/api/v1/auth/forgot-password",
            data=json.dumps({"email": "nobody_here@example.com"}),
            content_type="application/json",
        )
        self.assertEqual(ghost_resp.status_code, 200)
        self.assertIn("If an account exists", ghost_resp.json()["data"]["message"])
        self.assertNotIn("_dev_otp", ghost_resp.json()["data"])

        # 3. Registered email issues 6-digit OTP without plain-text storage or response leak
        captured_codes = []
        def _capture_send(email, code, purpose="LOGIN", allow_simulated=False):
            captured_codes.append((email, code, purpose))
            return {"success": True, "channel": "EMAIL", "email": email, "provider": "smtp", "status": "SENT"}

        with patch("apps.users_auth.email.send_otp_email", side_effect=_capture_send):
            fp_resp = c.post(
                "/api/v1/auth/forgot-password",
                data=json.dumps({"email": target_email}),
                content_type="application/json",
            )
        self.assertEqual(fp_resp.status_code, 200)
        self.assertEqual(fp_resp.json()["data"]["expires_in_seconds"], 300)
        self.assertEqual(len(captured_codes), 1)
        otp_1 = captured_codes[0][1]
        self.assertRegex(otp_1, r"^\d{6}$")

        otp_rec_1 = OTPVerification.objects.filter(email=target_email, otp_purpose="PASSWORD_RESET").latest("created_at")
        self.assertIsNone(otp_rec_1.raw_code)

        # 4. Resend cooldown (60s) enforced, then resend invalidates previous OTP
        cd_resp = c.post(
            "/api/v1/auth/resend-reset-otp",
            data=json.dumps({"email": target_email}),
            content_type="application/json",
        )
        self.assertEqual(cd_resp.status_code, 429)

        cache.delete(f"pw_reset_cd:{target_email}")
        with patch("apps.users_auth.email.send_otp_email", side_effect=_capture_send):
            resend_resp = c.post(
                "/api/v1/auth/resend-reset-otp",
                data=json.dumps({"email": target_email}),
                content_type="application/json",
            )
        self.assertEqual(resend_resp.status_code, 200)
        otp_2 = captured_codes[-1][1]
        otp_rec_1.refresh_from_db()
        self.assertTrue(otp_rec_1.is_consumed)

        # 5. Old OTP fails; 5 wrong attempts void the challenge
        for _ in range(4):
            wrong_resp = c.post(
                "/api/v1/auth/verify-reset-otp",
                data=json.dumps({"email": target_email, "otp_code": "000000"}),
                content_type="application/json",
            )
            self.assertEqual(wrong_resp.status_code, 400)
        void_resp = c.post(
            "/api/v1/auth/verify-reset-otp",
            data=json.dumps({"email": target_email, "otp_code": "000000"}),
            content_type="application/json",
        )
        self.assertEqual(void_resp.status_code, 400)
        # Even correct otp_2 is now voided after 5 failed attempts (uniform 400 to avoid enumeration)
        locked_resp = c.post(
            "/api/v1/auth/verify-reset-otp",
            data=json.dumps({"email": target_email, "otp_code": otp_2}),
            content_type="application/json",
        )
        self.assertEqual(locked_resp.status_code, 400)

        # 6. Expired OTP rejected uniformly with 400
        cache.delete(f"pw_reset_cd:{target_email}")
        with patch("apps.users_auth.email.send_otp_email", side_effect=_capture_send):
            c.post(
                "/api/v1/auth/forgot-password",
                data=json.dumps({"email": target_email}),
                content_type="application/json",
            )
        otp_3 = captured_codes[-1][1]
        otp_rec_3 = OTPVerification.objects.filter(email=target_email, otp_purpose="PASSWORD_RESET", is_consumed=False).latest("created_at")
        otp_rec_3.expires_at = datetime.now(dt_timezone.utc) - timedelta(seconds=10)
        otp_rec_3.save(update_fields=["expires_at"])
        exp_resp = c.post(
            "/api/v1/auth/verify-reset-otp",
            data=json.dumps({"email": target_email, "otp_code": otp_3}),
            content_type="application/json",
        )
        self.assertEqual(exp_resp.status_code, 400)

        # 7. Valid OTP verify -> weak/mismatch password fails -> strong reset succeeds -> sessions revoked -> token non-reusable -> login with new password works
        cache.delete(f"pw_reset_cd:{target_email}")
        with patch("apps.users_auth.email.send_otp_email", side_effect=_capture_send):
            c.post(
                "/api/v1/auth/forgot-password",
                data=json.dumps({"email": target_email}),
                content_type="application/json",
            )
        otp_4 = captured_codes[-1][1]
        ver_ok = c.post(
            "/api/v1/auth/verify-reset-otp",
            data=json.dumps({"email": target_email, "otp_code": otp_4}),
            content_type="application/json",
        )
        self.assertEqual(ver_ok.status_code, 200)
        reset_token = ver_ok.json()["data"]["reset_token"]

        # OTP cannot be reused (uniform 400 response)
        reuse_otp = c.post(
            "/api/v1/auth/verify-reset-otp",
            data=json.dumps({"email": target_email, "otp_code": otp_4}),
            content_type="application/json",
        )
        self.assertEqual(reuse_otp.status_code, 400)

        weak_res = c.post(
            "/api/v1/auth/reset-password",
            data=json.dumps({
                "reset_token": reset_token,
                "new_password": "weak",
                "confirm_password": "weak",
            }),
            content_type="application/json",
        )
        self.assertEqual(weak_res.status_code, 422)

        reset_ok = c.post(
            "/api/v1/auth/reset-password",
            data=json.dumps({
                "reset_token": reset_token,
                "new_password": "NewStrong@Password1",
                "confirm_password": "NewStrong@Password1",
            }),
            content_type="application/json",
        )
        self.assertEqual(reset_ok.status_code, 200)
        self.assertFalse(UserSession.objects.filter(user=reset_user, is_revoked=False).exists())

        # Reset token cannot be reused
        reuse_tok = c.post(
            "/api/v1/auth/reset-password",
            data=json.dumps({
                "reset_token": reset_token,
                "new_password": "AnotherStrong@Password2",
                "confirm_password": "AnotherStrong@Password2",
            }),
            content_type="application/json",
        )
        self.assertEqual(reuse_tok.status_code, 401)

        # Login fails with old password, succeeds with new password
        old_login = c.post(
            "/api/v1/auth/login",
            data=json.dumps({"identifier": target_email, "password": "OldPassword@123"}),
            content_type="application/json",
        )
        self.assertEqual(old_login.status_code, 401)
        new_login = c.post(
            "/api/v1/auth/login",
            data=json.dumps({"identifier": target_email, "password": "NewStrong@Password1"}),
            content_type="application/json",
        )
        self.assertEqual(new_login.status_code, 200)

        # 3. Social config endpoint
        cfg_resp = c.get("/api/v1/auth/social/config")
        self.assertEqual(cfg_resp.status_code, 200)
        self.assertIn("google_enabled", cfg_resp.json()["data"])
        self.assertIn("facebook_enabled", cfg_resp.json()["data"])

        # 4. Social login (Google mocked)
        mock_resp = MagicMock()
        mock_resp.read.return_value = json.dumps({
            "email": "social_student@gmail.com",
            "email_verified": "true",
            "given_name": "Social",
            "family_name": "Student",
        }).encode("utf-8")
        mock_cm = MagicMock()
        mock_cm.__enter__.return_value = mock_resp

        with patch("urllib.request.urlopen", return_value=mock_cm):
            soc_resp = c.post(
                "/api/v1/auth/social/login",
                data=json.dumps({"provider": "google", "token": "mock_google_token"}),
                content_type="application/json",
            )
        self.assertEqual(soc_resp.status_code, 200)
        soc_data = soc_resp.json()["data"]
        self.assertIn("access_token", soc_data)
        self.assertEqual(soc_data["user"]["email"], "social_student@gmail.com")


class PorasunaAdminOTPTestCase(TestCase):
    def setUp(self):
        from datetime import datetime, timedelta, timezone
        cache.clear()
        self.client = Client()

        self.admin = User.objects.create_superuser(
            email="otp_admin@porasuna.com",
            password="AdminPass@2026!",
            first_name="OTP",
            last_name="Admin"
        )
        self.student = User.objects.create_user(
            email="otp_student@porasuna.com",
            phone="+8801733445566",
            password="StudentPass@2026!",
            first_name="Nadia",
            last_name="Akter",
            is_active=True
        )

        # 1. Pending EMAIL OTP
        self.pending_res = OTPService.send_otp(
            email=self.student.email,
            purpose="LOGIN",
            ip_address="103.50.10.1"
        )
        self.pending_otp = OTPVerification.objects.get(id=self.pending_res["challenge_id"])

        # 2. Failed (3 wrong attempts) OTP -> MUST be classified FAILED, not VERIFIED!
        failed_res = OTPService.send_otp(
            email="failed_otp@porasuna.com",
            purpose="PASSWORD_RESET",
            ip_address="103.50.10.2"
        )
        for bad in ("000000", "111111", "222222"):
            with self.assertRaises(Exception):
                OTPService.verify_otp(challenge_id=failed_res["challenge_id"], code=bad)
        self.failed_otp = OTPVerification.objects.get(id=failed_res["challenge_id"])

        # 3. Verified OTP
        ver_res = OTPService.send_otp(
            email="verified_otp@porasuna.com",
            purpose="REGISTRATION",
            ip_address="103.50.10.3"
        )
        OTPService.verify_otp(challenge_id=ver_res["challenge_id"], code=ver_res["_dev_otp"])
        self.verified_otp = OTPVerification.objects.get(id=ver_res["challenge_id"])

        # 4. Expired BOTH OTP
        now = datetime.now(timezone.utc)
        self.expired_otp = OTPVerification.objects.create(
            email="both_otp@porasuna.com",
            phone="+8801899887766",
            channel="BOTH",
            raw_code="654321",
            otp_code_hash="hash_both_expired_999999999999999999999999999999999999999999999",
            otp_purpose="DEVICE_SWAP",
            attempts_count=0,
            expires_at=now - timedelta(minutes=10),
            is_consumed=False,
            ip_address="103.50.10.4",
        )

    def test_otp_logs_failed_classification_filters_search_and_pagination(self):
        self.client.force_login(self.admin)

        res = self.client.get("/api/v1/admin/otp/logs?page=1&page_size=2")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(len(body["data"]["logs"]), 2)
        self.assertEqual(body["meta"]["pagination"]["total"], 4)

        counts = body["data"]["counts"]
        self.assertEqual(counts["total"], 4)
        self.assertEqual(counts["pending"], 1)
        self.assertEqual(counts["verified"], 1)
        self.assertEqual(counts["failed"], 1)
        self.assertEqual(counts["expired"], 1)

        # Verify FAILED OTP is NOT counted or returned as VERIFIED
        res_failed = self.client.get("/api/v1/admin/otp/logs?status=FAILED")
        self.assertEqual(res_failed.status_code, 200)
        self.assertEqual(len(res_failed.json()["data"]["logs"]), 1)
        self.assertEqual(res_failed.json()["data"]["logs"][0]["id"], str(self.failed_otp.id))
        self.assertEqual(res_failed.json()["data"]["logs"][0]["status"], "FAILED")

        # Filter by purpose=DEVICE_SWAP and channel=BOTH
        res_both = self.client.get("/api/v1/admin/otp/logs?channel=BOTH&purpose=DEVICE_SWAP")
        self.assertEqual(res_both.status_code, 200)
        self.assertEqual(len(res_both.json()["data"]["logs"]), 1)

        # Search by raw_code
        res_code = self.client.get("/api/v1/admin/otp/logs?search=654321")
        self.assertEqual(res_code.status_code, 200)
        self.assertEqual(len(res_code.json()["data"]["logs"]), 1)

    def test_otp_settings_policy_rate_limit_clear_and_detail_actions(self):
        self.client.force_login(self.admin)

        # 1. Update policy settings
        res_set = self.client.post(
            "/api/v1/admin/otp/settings",
            data=json.dumps({
                "mobile_otp_enabled": True,
                "expiry_seconds": 240,
                "max_attempts": 4,
                "rate_limit_max": 5,
                "rate_limit_window_minutes": 10,
            }),
            content_type="application/json"
        )
        self.assertEqual(res_set.status_code, 200)
        self.assertTrue(res_set.json()["data"]["mobile_otp_enabled"])
        self.assertEqual(res_set.json()["data"]["expiry_seconds"], 240)
        self.assertEqual(res_set.json()["data"]["max_attempts"], 4)

        # 2. Detail inspector & edit
        res_det = self.client.get(f"/api/v1/admin/otp/{self.pending_otp.id}")
        self.assertEqual(res_det.status_code, 200)
        self.assertEqual(res_det.json()["data"]["matched_user"]["id"], str(self.student.id))

        res_patch = self.client.patch(
            f"/api/v1/admin/otp/{self.pending_otp.id}",
            data=json.dumps({"attempts_count": 1, "extend_minutes": 5}),
            content_type="application/json"
        )
        self.assertEqual(res_patch.status_code, 200)
        self.pending_otp.refresh_from_db()
        self.assertEqual(self.pending_otp.attempts_count, 1)

        # 3. Resend, Invalidate & Rate-limit clear
        res_resend = self.client.post(f"/api/v1/admin/otp/{self.pending_otp.id}/resend")
        self.assertEqual(res_resend.status_code, 200)
        self.assertIn("challenge_id", res_resend.json()["data"])

        res_inv = self.client.post(f"/api/v1/admin/otp/{self.pending_otp.id}/invalidate")
        self.assertEqual(res_inv.status_code, 200)

        res_clr = self.client.post(
            "/api/v1/admin/otp/rate-limit/clear",
            data=json.dumps({"identifier": self.student.email}),
            content_type="application/json"
        )
        self.assertEqual(res_clr.status_code, 200)

        # 4. Bulk action & cleanup
        res_bulk = self.client.post(
            "/api/v1/admin/otp/bulk-action",
            data=json.dumps({"otp_ids": [str(self.failed_otp.id)], "action": "reset_attempts"}),
            content_type="application/json"
        )
        self.assertEqual(res_bulk.status_code, 200)
        self.failed_otp.refresh_from_db()
        self.assertEqual(self.failed_otp.attempts_count, 0)

        res_clean = self.client.post(
            "/api/v1/admin/otp/cleanup",
            data=json.dumps({"mode": "expired_only"}),
            content_type="application/json"
        )
        self.assertEqual(res_clean.status_code, 200)
        self.assertGreaterEqual(res_clean.json()["data"]["affected_count"], 1)


class PorasunaAdminResetAuditTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()

        self.superadmin = User.objects.create_superuser(
            email="rst_super@porasuna.com",
            password="AdminPass@2026!",
            first_name="Super",
            last_name="Admin",
        )
        self.support_staff = User.objects.create_user(
            email="rst_staff@porasuna.com",
            phone="+8801755001122",
            password="StaffPass@2026!",
            first_name="Rafiq",
            last_name="Support",
            is_staff=True,
            is_active=True,
        )
        from apps.users_auth.models import StaffProfile
        StaffProfile.objects.create(
            user=self.support_staff,
            employee_code="EMP-RST-09",
            department="Student Care",
            designation="Support Specialist",
        )
        support_role, _ = Role.objects.get_or_create(
            id="SUPPORT",
            defaults={"name": "Support Staff", "is_system_role": True},
        )
        UserRole.objects.get_or_create(user=self.support_staff, role=support_role)

        self.student1 = User.objects.create_user(
            email="rst_student1@porasuna.com",
            phone="+8801811002233",
            password="StudentPass@2026!",
            first_name="Tasnim",
            last_name="Karim",
            is_active=True,
        )
        self.student2 = User.objects.create_user(
            email="rst_student2@porasuna.com",
            phone="+8801911003344",
            password="StudentPass@2026!",
            first_name="Sajid",
            last_name="Hasan",
            is_active=True,
        )

        # Register active devices & sessions for student1
        AuthService.login(
            identifier=self.student1.email,
            password="StudentPass@2026!",
            fingerprint="fp_rst_audit_1",
            device_name="Xiaomi Note 12",
            ip_address="103.60.10.1",
        )
        AuthService.login(
            identifier=self.student1.email,
            password="StudentPass@2026!",
            fingerprint="fp_rst_audit_2",
            device_name="Chrome Windows",
            ip_address="103.60.10.2",
        )

    def test_resets_truthful_otp_vs_bypass_filters_pagination_and_forensics(self):
        self.client.force_login(self.superadmin)

        # 1. Execute 2 STAFF_BYPASS resets for student1 (must store otp_verified_at=None)
        res1 = self.client.post(
            "/api/v1/admin/resets/execute",
            data=json.dumps({
                "user_id": str(self.student1.id),
                "reason": "Old phone lost in Dhaka transit",
                "verification_mode": "STAFF_BYPASS",
            }),
            content_type="application/json",
        )
        self.assertEqual(res1.status_code, 200)
        d1 = res1.json()["data"]
        self.assertEqual(d1["cleared_devices"], 2)
        self.assertIsNone(d1["otp_verified_at"])
        self.assertEqual(d1["reset"]["verification_mode"], "STAFF_BYPASS")

        res2 = self.client.post(
            "/api/v1/admin/resets/execute",
            data=json.dumps({
                "user_id": str(self.student1.id),
                "reason": "Secondary browser slot reset requested",
                "verification_mode": "STAFF_BYPASS",
            }),
            content_type="application/json",
        )
        self.assertEqual(res2.status_code, 200)

        # 2. Execute 1 real OTP-verified reset for student1 via live OTP challenge
        otp_payload = OTPService.send_otp(
            email=self.student1.email,
            purpose="DEVICE_SWAP",
            ip_address="103.60.10.5",
        )
        res3 = self.client.post(
            "/api/v1/admin/resets/execute",
            data=json.dumps({
                "user_id": str(self.student1.id),
                "reason": "Live OTP verified hardware migration",
                "verification_mode": "OTP_VERIFIED",
                "otp_challenge_id": otp_payload["challenge_id"],
                "otp_code": otp_payload["_dev_otp"],
            }),
            content_type="application/json",
        )
        self.assertEqual(res3.status_code, 200)
        d3 = res3.json()["data"]
        self.assertIsNotNone(d3["otp_verified_at"])
        self.assertEqual(d3["reset"]["verification_mode"], "OTP_VERIFIED")

        # 3. Execute 1 reset by support_staff for student2
        self.client.force_login(self.support_staff)
        res4 = self.client.post(
            "/api/v1/admin/resets/execute",
            data=json.dumps({
                "identifier": self.student2.email,
                "reason": "Support call phone repair reset",
                "verification_mode": "STAFF_BYPASS",
            }),
            content_type="application/json",
        )
        self.assertEqual(res4.status_code, 200)

        # 4. List with pagination & verify true totals + repeat suspect detection
        self.client.force_login(self.superadmin)
        list_res = self.client.get("/api/v1/admin/resets?page=1&page_size=2")
        self.assertEqual(list_res.status_code, 200)
        body = list_res.json()
        self.assertEqual(len(body["data"]["resets"]), 2)
        self.assertEqual(body["meta"]["pagination"]["total"], 4)
        self.assertEqual(body["data"]["counts"]["total"], 4)
        self.assertEqual(body["data"]["counts"]["otp_verified"], 1)
        self.assertEqual(body["data"]["counts"]["staff_bypass"], 3)
        self.assertEqual(body["data"]["counts"]["repeat_suspect_users"], 1)

        # Search by student first_name & support_staff phone
        by_name = self.client.get("/api/v1/admin/resets?search=Tasnim")
        self.assertEqual(by_name.status_code, 200)
        self.assertEqual(len(by_name.json()["data"]["resets"]), 3)

        by_staff_phone = self.client.get("/api/v1/admin/resets?search=8801755001122")
        self.assertEqual(by_staff_phone.status_code, 200)
        self.assertEqual(len(by_staff_phone.json()["data"]["resets"]), 1)

        # Repeat suspects only filter
        rep_res = self.client.get("/api/v1/admin/resets?repeat_only=true")
        self.assertEqual(rep_res.status_code, 200)
        self.assertEqual(len(rep_res.json()["data"]["resets"]), 3)

        # Forensic detail endpoint
        det_res = self.client.get(f"/api/v1/admin/resets/{res4.json()['data']['audit_id']}")
        self.assertEqual(det_res.status_code, 200)
        det_data = det_res.json()["data"]
        self.assertTrue(det_data["reset"]["immutability_verified"])
        self.assertEqual(det_data["agent"]["employee_code"], "EMP-RST-09")

    def test_resets_policy_rbac_enforcement_and_lookup_user(self):
        self.client.force_login(self.superadmin)

        lookup_res = self.client.get("/api/v1/admin/resets/lookup-user?search=Tasnim")
        self.assertEqual(lookup_res.status_code, 200)
        users_found = lookup_res.json()["data"]["users"]
        self.assertEqual(len(users_found), 1)
        self.assertEqual(users_found[0]["active_devices_count"], 2)

        # Tighten policy: Superadmin-only + OTP required + 10 char min reason
        pol_res = self.client.post(
            "/api/v1/admin/resets/policy",
            data=json.dumps({
                "allow_staff_reset": False,
                "require_otp_verification": True,
                "monthly_abuse_threshold": 4,
                "require_reason_min_length": 10,
                "max_devices_per_user": 2,
            }),
            content_type="application/json",
        )
        self.assertEqual(pol_res.status_code, 200)
        self.assertFalse(pol_res.json()["data"]["allow_staff_reset"])

        # Non-superuser staff MUST receive 403 Forbidden
        self.client.force_login(self.support_staff)
        staff_blocked = self.client.post(
            "/api/v1/admin/resets/execute",
            data=json.dumps({
                "user_id": str(self.student2.id),
                "reason": "Detailed valid support reason",
                "verification_mode": "OTP_VERIFIED",
            }),
            content_type="application/json",
        )
        self.assertEqual(staff_blocked.status_code, 403)

        # Re-enable staff reset, still requiring 10-char reason & OTP
        self.client.force_login(self.superadmin)
        self.client.post(
            "/api/v1/admin/resets/policy",
            data=json.dumps({"allow_staff_reset": True}),
            content_type="application/json",
        )

        self.client.force_login(self.support_staff)
        short_reason = self.client.post(
            "/api/v1/admin/resets/execute",
            data=json.dumps({
                "user_id": str(self.student2.id),
                "reason": "short",
                "verification_mode": "OTP_VERIFIED",
            }),
            content_type="application/json",
        )
        self.assertEqual(short_reason.status_code, 400)

        bypass_blocked = self.client.post(
            "/api/v1/admin/resets/execute",
            data=json.dumps({
                "user_id": str(self.student2.id),
                "reason": "Long enough bypass attempt",
                "verification_mode": "STAFF_BYPASS",
            }),
            content_type="application/json",
        )
        self.assertEqual(bypass_blocked.status_code, 400)


class PorasunaAdminStaffProfilesTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()
        from apps.users_auth.models import StaffProfile

        self.superadmin = User.objects.create_superuser(
            email="staff_super@porasuna.com",
            password="AdminPass@2026!",
            first_name="Main",
            last_name="Admin",
        )
        self.admin_sp = StaffProfile.objects.create(
            user=self.superadmin,
            employee_code="ADM-101",
            department="Platform Governance",
            designation="Super Administrator",
        )

        self.unprofiled_staff = User.objects.create_user(
            email="unprofiled@porasuna.com",
            password="StaffPass@2026!",
            first_name="Unprofiled",
            last_name="Officer",
            is_staff=True,
            is_active=True,
        )
        self.customer = User.objects.create_user(
            email="norm_cust@porasuna.com",
            password="CustPass@2026!",
            first_name="Normal",
            last_name="Student",
            is_active=True,
        )

    def test_staff_profiles_search_filters_unprofiled_and_onboarding(self):
        self.client.force_login(self.superadmin)

        res0 = self.client.get("/api/v1/admin/staff-profiles")
        self.assertEqual(res0.status_code, 200)
        d0 = res0.json()["data"]
        self.assertEqual(d0["counts"]["total"], 1)
        self.assertEqual(d0["counts"]["unprofiled_staff_count"], 1)

        # Direct create_new_user onboarding
        create_res = self.client.post(
            "/api/v1/admin/staff-profiles",
            data=json.dumps({
                "create_new_user": True,
                "first_name": "Tahmid",
                "last_name": "Rahman",
                "email": "tahmid@porasuna.com",
                "phone": "+8801744005566",
                "employee_code": "EMP-205",
                "department": "Academic Operations",
                "designation": "Curriculum Lead",
                "is_superuser": False,
            }),
            content_type="application/json",
        )
        self.assertEqual(create_res.status_code, 200)
        created_sp_id = create_res.json()["data"]["id"]

        # Search by first_name & department (previously broken!)
        by_name = self.client.get("/api/v1/admin/staff-profiles?search=Tahmid")
        self.assertEqual(by_name.status_code, 200)
        self.assertEqual(len(by_name.json()["data"]["staff"]), 1)
        self.assertEqual(by_name.json()["data"]["staff"][0]["id"], created_sp_id)

        by_dept = self.client.get("/api/v1/admin/staff-profiles?search=Academic")
        self.assertEqual(by_dept.status_code, 200)
        self.assertEqual(len(by_dept.json()["data"]["staff"]), 1)

        # Filtering by department must NOT shrink DB-wide departments_list or total
        filtered = self.client.get("/api/v1/admin/staff-profiles?department=Platform+Governance")
        self.assertEqual(filtered.status_code, 200)
        fd = filtered.json()["data"]
        self.assertEqual(len(fd["staff"]), 1)
        self.assertEqual(fd["counts"]["total"], 2)
        self.assertEqual(fd["counts"]["filtered"], 1)
        self.assertEqual(len(fd["departments_list"]), 2)

        # Candidates lookup search
        cand = self.client.get("/api/v1/admin/staff-profiles/candidates?search=tahmid")
        self.assertEqual(cand.status_code, 200)
        self.assertEqual(cand.json()["data"]["candidates"][0]["employee_code"], "EMP-205")

    def test_staff_detail_update_self_guard_bulk_and_demote_delete(self):
        self.client.force_login(self.superadmin)
        from apps.users_auth.models import StaffProfile

        # Link unprofiled_staff
        link_res = self.client.post(
            "/api/v1/admin/staff-profiles",
            data=json.dumps({
                "user_id": str(self.unprofiled_staff.id),
                "employee_code": "EMP-206",
                "department": "Learner Support Desk",
                "designation": "Support Executive",
            }),
            content_type="application/json",
        )
        self.assertEqual(link_res.status_code, 200)
        sp_id = link_res.json()["data"]["id"]

        # Detail inspector
        det_res = self.client.get(f"/api/v1/admin/staff-profiles/{sp_id}")
        self.assertEqual(det_res.status_code, 200)
        self.assertEqual(det_res.json()["data"]["profile"]["employee_code"], "EMP-206")

        # Update with SAME employee_code + new designation must succeed
        patch_res = self.client.patch(
            f"/api/v1/admin/staff-profiles/{sp_id}",
            data=json.dumps({
                "employee_code": "EMP-206",
                "designation": "Senior Support Lead",
                "is_active": True,
            }),
            content_type="application/json",
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["data"]["profile"]["designation"], "Senior Support Lead")

        # Self-delete guard & self-demote guard
        self_del = self.client.delete(f"/api/v1/admin/staff-profiles/{self.admin_sp.id}")
        self.assertEqual(self_del.status_code, 400)

        self_deact = self.client.patch(
            f"/api/v1/admin/staff-profiles/{self.admin_sp.id}",
            data=json.dumps({"is_active": False}),
            content_type="application/json",
        )
        self.assertEqual(self_deact.status_code, 400)

        # Bulk change_department
        bulk_dept = self.client.post(
            "/api/v1/admin/staff-profiles/bulk-action",
            data=json.dumps({
                "staff_ids": [sp_id],
                "action": "change_department",
                "department": "Content & Editorial",
            }),
            content_type="application/json",
        )
        self.assertEqual(bulk_dept.status_code, 200)
        self.assertEqual(StaffProfile.objects.get(id=sp_id).department, "Content & Editorial")

        # Delete with demote_user=true revokes is_staff
        del_res = self.client.delete(f"/api/v1/admin/staff-profiles/{sp_id}?demote_user=true")
        self.assertEqual(del_res.status_code, 200)
        self.unprofiled_staff.refresh_from_db()
        self.assertFalse(self.unprofiled_staff.is_staff)
        self.assertFalse(StaffProfile.objects.filter(id=sp_id).exists())


class PorasunaAdminGroupsPermissionsTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()
        self.superadmin = User.objects.create_superuser(
            email="grp_admin@porasuna.com",
            password="AdminPass@2026!",
            first_name="Group",
            last_name="Admin",
        )
        self.staff_user = User.objects.create_user(
            email="grp_member@porasuna.com",
            phone="+8801777889900",
            password="StaffPass@2026!",
            first_name="Rafi",
            last_name="Member",
            is_staff=True,
            is_active=True,
        )

    def test_groups_overview_case_insensitive_clone_members_and_bulk_delete(self):
        self.client.force_login(self.superadmin)
        from django.contrib.auth.models import Group

        # 1. Overview & Permission library endpoints
        ov_res = self.client.get("/api/v1/admin/groups/overview")
        self.assertEqual(ov_res.status_code, 200)
        ov = ov_res.json()["data"]
        self.assertGreater(ov["counts"]["total_permissions"], 0)
        self.assertGreater(len(ov["presets"]), 0)

        perm_res = self.client.get("/api/v1/admin/groups/permissions")
        self.assertEqual(perm_res.status_code, 200)
        perms = perm_res.json()["data"]
        self.assertIsInstance(perms, list)
        self.assertIn("action", perms[0])
        self.assertIn("group_count", perms[0])
        p_ids = [p["id"] for p in perms[:3]]

        # 2. Create & case-insensitive duplicate guard
        cr = self.client.post(
            "/api/v1/admin/groups",
            data=json.dumps({"name": "Support Desk", "permission_ids": p_ids}),
            content_type="application/json",
        )
        self.assertEqual(cr.status_code, 200)
        gid1 = cr.json()["data"]["id"]

        dup = self.client.post(
            "/api/v1/admin/groups",
            data=json.dumps({"name": "support desk", "permission_ids": p_ids}),
            content_type="application/json",
        )
        self.assertEqual(dup.status_code, 400)

        # 3. Clone group
        cl = self.client.post(
            f"/api/v1/admin/groups/{gid1}/clone",
            data=json.dumps({"name": "Support Desk Tier 2"}),
            content_type="application/json",
        )
        self.assertEqual(cl.status_code, 200)
        gid2 = cl.json()["data"]["id"]
        self.assertEqual(cl.json()["data"]["permission_count"], 3)

        # 4. Add same user to both groups -> overview must count unique_assigned_users == 1, memberships == 2
        for gid in (gid1, gid2):
            m_add = self.client.post(
                f"/api/v1/admin/groups/{gid}/members",
                data=json.dumps({"action": "add", "user_ids": [str(self.staff_user.id)]}),
                content_type="application/json",
            )
            self.assertEqual(m_add.status_code, 200)

        ov2 = self.client.get("/api/v1/admin/groups/overview").json()["data"]
        self.assertEqual(ov2["counts"]["unique_assigned_users"], 1)
        self.assertEqual(ov2["counts"]["total_memberships"], 2)

        # 5. Detail inspector & candidate lookup
        det = self.client.get(f"/api/v1/admin/groups/{gid1}")
        self.assertEqual(det.status_code, 200)
        self.assertEqual(len(det.json()["data"]["members"]), 1)
        self.assertGreaterEqual(len(det.json()["data"]["audit_logs"]), 1)

        cand = self.client.get(f"/api/v1/admin/groups/{gid1}/member-candidates?search=Rafi")
        self.assertEqual(cand.status_code, 200)
        self.assertTrue(cand.json()["data"]["candidates"][0]["is_member"])

        # 6. Remove member & bulk delete
        m_rem = self.client.post(
            f"/api/v1/admin/groups/{gid1}/members",
            data=json.dumps({"action": "remove", "user_ids": [str(self.staff_user.id)]}),
            content_type="application/json",
        )
        self.assertEqual(m_rem.status_code, 200)
        self.assertEqual(m_rem.json()["data"]["user_count"], 0)

        bulk = self.client.post(
            "/api/v1/admin/groups/bulk-delete",
            data=json.dumps({"group_ids": [gid1, gid2]}),
            content_type="application/json",
        )
        self.assertEqual(bulk.status_code, 200)
        self.assertEqual(bulk.json()["data"]["deleted_count"], 2)
        self.assertFalse(Group.objects.filter(id__in=[gid1, gid2]).exists())


class PorasunaAdminSystemRolesTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()
        self.superadmin = User.objects.create_superuser(
            email="sysrole_admin@porasuna.com",
            password="AdminPass@2026!",
            first_name="Role",
            last_name="Admin",
        )
        self.target_user = User.objects.create_user(
            email="sysrole_staff@porasuna.com",
            password="StaffPass@2026!",
            first_name="Farhan",
            last_name="Agent",
            is_staff=True,
            is_active=True,
        )
        self.core_role, _ = Role.objects.get_or_create(
            id="ADMIN",
            defaults={"name": "System Admin", "is_system_role": True},
        )

    def test_system_roles_capabilities_search_clone_members_and_protection(self):
        self.client.force_login(self.superadmin)

        # 1. Create custom role with dynamic capabilities
        cr = self.client.post(
            "/api/v1/admin/roles",
            data=json.dumps({
                "id": "CONTENT_EDITOR",
                "name": "কনটেন্ট এডিটর",
                "description": "Manages ebooks and files",
                "is_system_role": False,
                "capabilities": ["ebooks.view_and_edit", "ebooks.upload_and_delete"],
            }),
            content_type="application/json",
        )
        self.assertEqual(cr.status_code, 200)
        self.assertEqual(len(cr.json()["data"]["capabilities"]), 2)

        # 2. List with search, counts & capability catalog
        ls = self.client.get("/api/v1/admin/roles?search=ebooks")
        self.assertEqual(ls.status_code, 200)
        body = ls.json()["data"]
        self.assertEqual(len(body["roles"]), 1)
        self.assertEqual(body["roles"][0]["id"], "CONTENT_EDITOR")
        self.assertEqual(body["counts"]["total"], 2)
        self.assertGreater(len(body["capability_catalog"]), 5)

        # 3. Assign member & inspect detail
        add_m = self.client.post(
            "/api/v1/admin/roles/CONTENT_EDITOR/members",
            data=json.dumps({"action": "add", "user_ids": [str(self.target_user.id)]}),
            content_type="application/json",
        )
        self.assertEqual(add_m.status_code, 200)
        self.assertEqual(add_m.json()["data"]["users_count"], 1)

        det = self.client.get("/api/v1/admin/roles/CONTENT_EDITOR")
        self.assertEqual(det.status_code, 200)
        self.assertEqual(len(det.json()["data"]["members"]), 1)
        self.assertGreaterEqual(len(det.json()["data"]["audit_logs"]), 1)

        # 4. Clone role
        cl = self.client.post(
            "/api/v1/admin/roles/CONTENT_EDITOR/clone",
            data=json.dumps({"id": "CONTENT_REVIEWER", "name": "Content Reviewer"}),
            content_type="application/json",
        )
        self.assertEqual(cl.status_code, 200)
        self.assertEqual(len(cl.json()["data"]["capabilities"]), 2)

        # 5. Core system role protection
        core_del = self.client.delete("/api/v1/admin/roles/ADMIN")
        self.assertEqual(core_del.status_code, 400)

        core_unprotect = self.client.patch(
            "/api/v1/admin/roles/ADMIN",
            data=json.dumps({"is_system_role": False}),
            content_type="application/json",
        )
        self.assertEqual(core_unprotect.status_code, 400)

        # 6. Delete custom roles cleanly
        self.assertEqual(self.client.delete("/api/v1/admin/roles/CONTENT_EDITOR").status_code, 200)
        self.assertEqual(self.client.delete("/api/v1/admin/roles/CONTENT_REVIEWER").status_code, 200)


class UserRoleAllocationManagementTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()
        self.superadmin = User.objects.create_superuser(
            email="super@porasuna.com",
            password="Password123!",
            first_name="Super",
            last_name="Lead",
        )
        self.student = User.objects.create_user(
            email="reader@porasuna.com",
            phone="+8801711223344",
            password="Password123!",
            first_name="Tariq",
            last_name="Hasan",
            is_active=True,
        )
        self.role_super, _ = Role.objects.get_or_create(
            id="SUPER_ADMIN",
            defaults={"name": "Super Administrator", "is_system_role": True},
        )
        self.role_admin, _ = Role.objects.get_or_create(
            id="ADMIN",
            defaults={"name": "System Admin", "is_system_role": True},
        )
        self.role_customer, _ = Role.objects.get_or_create(
            id="CUSTOMER",
            defaults={"name": "Customer / Reader", "is_system_role": True},
        )
        self.ur_super = UserRole.objects.create(user=self.superadmin, role=self.role_super)
        self.ur_cust = UserRole.objects.create(user=self.student, role=self.role_customer)

    def test_user_role_list_search_kpi_assign_swap_detail_and_guardrails(self):
        self.client.force_login(self.superadmin)

        # 1. List with true DB-wide KPI counts & search by first_name
        res = self.client.get("/api/v1/admin/user-roles?search=Tariq")
        self.assertEqual(res.status_code, 200)
        body = res.json()["data"]
        self.assertEqual(len(body["user_roles"]), 1)
        self.assertEqual(body["user_roles"][0]["role_id"], "CUSTOMER")
        self.assertEqual(body["counts"]["super_admin_count"], 1)
        self.assertEqual(body["counts"]["customer_count"], 1)
        self.assertEqual(body["counts"]["total_allocations"], 2)
        self.assertEqual(body["counts"]["unique_users"], 2)

        # 2. Candidate search endpoint
        cand = self.client.get("/api/v1/admin/user-roles/user-candidates?search=Tariq&role_id=CUSTOMER")
        self.assertEqual(cand.status_code, 200)
        self.assertTrue(cand.json()["data"]["candidates"][0]["already_has_role"])

        # 3. Assign ADMIN role to student + duplicate check
        assign = self.client.post(
            "/api/v1/admin/user-roles",
            data=json.dumps({"user_ids": [str(self.student.id)], "role_ids": ["ADMIN"]}),
            content_type="application/json",
        )
        self.assertEqual(assign.status_code, 200)
        self.assertEqual(assign.json()["data"]["created_count"], 1)
        new_id = assign.json()["data"]["id"]

        # 4. Detail inspection
        det = self.client.get(f"/api/v1/admin/user-roles/{new_id}")
        self.assertEqual(det.status_code, 200)
        self.assertEqual(len(det.json()["data"]["user_all_roles"]), 2)
        self.assertGreaterEqual(len(det.json()["data"]["audit_logs"]), 1)

        # 5. Guardrail: cannot self-revoke SUPER_ADMIN or revoke last SUPER_ADMIN
        self_del = self.client.delete(f"/api/v1/admin/user-roles/{self.ur_super.id}")
        self.assertEqual(self_del.status_code, 400)

        # 6. Bulk revoke: protected ur_super skipped, new_id revoked
        bulk = self.client.post(
            "/api/v1/admin/user-roles/bulk-action",
            data=json.dumps({"action": "revoke", "ids": [str(self.ur_super.id), new_id]}),
            content_type="application/json",
        )
        self.assertEqual(bulk.status_code, 200)
        self.assertEqual(bulk.json()["data"]["revoked_count"], 1)
        self.assertEqual(bulk.json()["data"]["skipped_count"], 1)


class UserRoleRBACSecurityTestCase(TestCase):
    def setUp(self):
        self.client = Client()
        self.superadmin = User.objects.create_user(
            email="sec_super@porasuna.com",
            password="Password123!",
            first_name="Super",
            last_name="Admin",
            is_staff=True,
            is_superuser=True,
        )
        self.support_staff = User.objects.create_user(
            email="sec_support@porasuna.com",
            password="Password123!",
            first_name="Support",
            last_name="Staff",
            is_staff=True,
            is_superuser=False,
        )
        self.normal_user = User.objects.create_user(
            email="sec_user@porasuna.com",
            password="Password123!",
            first_name="Normal",
            last_name="User",
            is_staff=False,
            is_superuser=False,
        )
        self.role_super, _ = Role.objects.get_or_create(
            id="SUPER_ADMIN",
            defaults={"name": "Super Administrator", "is_system_role": True},
        )
        self.role_admin, _ = Role.objects.get_or_create(
            id="ADMIN",
            defaults={"name": "System Admin", "is_system_role": True},
        )
        self.role_support, _ = Role.objects.get_or_create(
            id="SUPPORT",
            defaults={"name": "Support Staff", "is_system_role": True},
        )
        self.role_customer, _ = Role.objects.get_or_create(
            id="CUSTOMER",
            defaults={"name": "Customer / Reader", "is_system_role": True},
        )
        UserRole.objects.create(user=self.superadmin, role=self.role_super)
        UserRole.objects.create(user=self.support_staff, role=self.role_support)

    def test_non_superuser_cannot_assign_super_admin_to_self_or_others(self):
        self.client.force_login(self.support_staff)
        res_self = self.client.post(
            "/api/v1/admin/user-roles",
            data=json.dumps({"user_ids": [str(self.support_staff.id)], "role_ids": ["SUPER_ADMIN"]}),
            content_type="application/json",
        )
        self.assertEqual(res_self.status_code, 403)

        res_other = self.client.post(
            "/api/v1/admin/user-roles",
            data=json.dumps({"user_ids": [str(self.normal_user.id)], "role_ids": ["SUPER_ADMIN"]}),
            content_type="application/json",
        )
        self.assertEqual(res_other.status_code, 403)

    def test_non_superuser_cannot_edit_super_admin_system_role(self):
        self.client.force_login(self.support_staff)
        res = self.client.patch(
            "/api/v1/admin/roles/SUPER_ADMIN",
            data=json.dumps({"name": "Hacked Super"}),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 403)

    def test_flag_sync_on_assign_patch_and_delete(self):
        self.client.force_login(self.superadmin)
        # 1. Assign ADMIN to normal_user -> is_staff becomes True
        res = self.client.post(
            "/api/v1/admin/user-roles",
            data=json.dumps({"user_ids": [str(self.normal_user.id)], "role_ids": ["ADMIN"]}),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 200)
        ur_id = res.json()["data"]["id"]
        self.normal_user.refresh_from_db()
        self.assertTrue(self.normal_user.is_staff)
        self.assertFalse(self.normal_user.is_superuser)

        # 2. PATCH to SUPER_ADMIN -> is_superuser becomes True
        patch_res = self.client.patch(
            f"/api/v1/admin/user-roles/{ur_id}",
            data=json.dumps({"role_id": "SUPER_ADMIN"}),
            content_type="application/json",
        )
        self.assertEqual(patch_res.status_code, 200)
        self.normal_user.refresh_from_db()
        self.assertTrue(self.normal_user.is_superuser)
        self.assertTrue(self.normal_user.is_staff)

        # 3. DELETE SUPER_ADMIN (superadmin still exists) -> is_superuser & is_staff cleared
        del_res = self.client.delete(f"/api/v1/admin/user-roles/{ur_id}")
        self.assertEqual(del_res.status_code, 200)
        self.normal_user.refresh_from_db()
        self.assertFalse(self.normal_user.is_superuser)
        self.assertFalse(self.normal_user.is_staff)

    def test_kpi_distinct_staff_user_count_and_csv_export(self):
        self.client.force_login(self.superadmin)
        # Give support_staff an additional ADMIN role -> 2 staff allocations, still 1 distinct staff user
        UserRole.objects.create(user=self.support_staff, role=self.role_admin)

        res = self.client.get("/api/v1/admin/user-roles")
        self.assertEqual(res.status_code, 200)
        counts = res.json()["data"]["counts"]
        self.assertEqual(counts["admin_staff_count"], 1)

        csv_res = self.client.get("/api/v1/admin/user-roles/export.csv")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("text/csv", csv_res["Content-Type"])
        content = csv_res.content.decode("utf-8")
        self.assertTrue(content.startswith("\ufeff"))
        self.assertIn("sec_support@porasuna.com", content)


class OTPRoutingAndFallbackTestCase(TestCase):
    """
    Tests intelligent backend-controlled Email/SMS OTP routing, masking, and fallback logic.
    """

    def setUp(self):
        cache.clear()
        self.student = User.objects.create_user(
            email="student@gmail.com",
            phone="+8801911812665",
            password="StrongPassword@123",
            first_name="Student",
            last_name="User",
            is_active=True,
        )
        GlobalAuthSetting.set_setting("otp_enabled", True)
        GlobalAuthSetting.set_setting("email_otp_enabled", True)
        GlobalAuthSetting.set_setting("mobile_otp_enabled", True)
        GlobalAuthSetting.set_setting("otp_test_mode_enabled", False)

    def test_masking_helpers(self):
        self.assertEqual(OTPService.mask_email("student@gmail.com"), "s*****t@gmail.com")
        self.assertEqual(OTPService.mask_email("abc@gmail.com"), "a*c@gmail.com")
        self.assertEqual(OTPService.mask_email("ab@gmail.com"), "a*@gmail.com")
        masked_phone = OTPService.mask_phone("+8801911812665")
        self.assertIn("*****", masked_phone)
        self.assertTrue(masked_phone.endswith("665"))

    def test_scenario_a_both_enabled_respects_requested_channel(self):
        # Mobile number submitted -> must deliver via SMS (no silent switch to email)
        sms_resp = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"phone": "01911812665", "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(sms_resp.status_code, 200)
        sms_data = sms_resp.json()["data"]
        self.assertEqual(sms_data["delivery_channel"], "sms")
        self.assertEqual(sms_data["channel"], "SMS")
        self.assertFalse(sms_data["fallback_used"])
        self.assertTrue(sms_data["sms_dispatched"])
        self.assertFalse(sms_data["email_dispatched"])
        self.assertNotIn("email", sms_data)
        self.assertNotIn("phone", sms_data)
        self.assertIn("*****", sms_data["masked_destination"])

        # Email submitted -> must deliver via Email
        email_resp = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"email": "student@gmail.com", "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(email_resp.status_code, 200)
        email_data = email_resp.json()["data"]
        self.assertEqual(email_data["delivery_channel"], "email")
        self.assertEqual(email_data["channel"], "EMAIL")
        self.assertFalse(email_data["fallback_used"])
        self.assertTrue(email_data["email_dispatched"])
        self.assertFalse(email_data["sms_dispatched"])
        self.assertEqual(email_data["masked_destination"], "s*****t@gmail.com")
        self.assertNotIn("student@gmail.com", json.dumps(email_data))

    def test_scenario_b_mobile_disabled_email_enabled_controlled_fallback(self):
        GlobalAuthSetting.set_setting("mobile_otp_enabled", False)
        GlobalAuthSetting.set_setting("email_otp_enabled", True)

        resp = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"phone": "01911812665", "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["delivery_channel"], "email")
        self.assertEqual(data["channel"], "EMAIL")
        self.assertTrue(data["fallback_used"])
        self.assertTrue(data["email_dispatched"])
        self.assertFalse(data["sms_dispatched"])
        self.assertEqual(data["masked_destination"], "s*****t@gmail.com")
        self.assertIn("ইমেইলে", data["message"])
        self.assertNotIn("01911812665", json.dumps(data))

        # Unregistered phone with no email fallback must return clear 400 error
        no_user_resp = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"phone": "01799998888", "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(no_user_resp.status_code, 400)

    def test_scenario_c_email_disabled(self):
        GlobalAuthSetting.set_setting("email_otp_enabled", False)
        GlobalAuthSetting.set_setting("mobile_otp_enabled", True)

        # Registered user email falls back to SMS when SMS is enabled
        resp = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"email": "student@gmail.com", "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["delivery_channel"], "sms")
        self.assertTrue(data["fallback_used"])
        self.assertTrue(data["sms_dispatched"])
        self.assertFalse(data["email_dispatched"])

        # Unknown email without phone cannot use email -> 400 EMAIL_OTP_DISABLED
        unknown_resp = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"email": "unknown_user@gmail.com", "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(unknown_resp.status_code, 400)
        self.assertEqual(unknown_resp.json()["error"]["code"], "EMAIL_OTP_DISABLED")

        # Both disabled -> 400 OTP_CHANNELS_DISABLED
        GlobalAuthSetting.set_setting("mobile_otp_enabled", False)
        both_off_resp = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"email": "student@gmail.com", "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(both_off_resp.status_code, 400)
        self.assertEqual(both_off_resp.json()["error"]["code"], "OTP_CHANNELS_DISABLED")

    def test_sms_gateway_failure_performs_controlled_email_fallback(self):
        from unittest.mock import patch

        with patch(
            "apps.users_auth.sms.send_otp_sms",
            return_value={"success": False, "provider": "ssl_wireless", "error": "Gateway timeout"},
        ):
            resp = self.client.post(
                "/api/v1/auth/otp/request",
                data=json.dumps({"phone": "01911812665", "purpose": "LOGIN"}),
                content_type="application/json",
            )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["delivery_channel"], "email")
        self.assertTrue(data["fallback_used"])
        self.assertTrue(data["email_dispatched"])
        self.assertFalse(data["sms_dispatched"])
        self.assertEqual(data["masked_destination"], "s*****t@gmail.com")

        # If Email OTP is disabled and SMS fails -> must raise SMS_DELIVERY_FAILED
        GlobalAuthSetting.set_setting("email_otp_enabled", False)
        cache.delete("otp_cd:+8801911812665")
        with patch(
            "apps.users_auth.sms.send_otp_sms",
            return_value={"success": False, "provider": "ssl_wireless", "error": "Gateway timeout"},
        ):
            fail_resp = self.client.post(
                "/api/v1/auth/otp/request",
                data=json.dumps({"phone": "01911812665", "purpose": "LOGIN"}),
                content_type="application/json",
            )
        self.assertEqual(fail_resp.status_code, 400)
        self.assertEqual(fail_resp.json()["error"]["code"], "SMS_DELIVERY_FAILED")

    def test_otp_emails_include_brand_logo_cid_and_one_minute_expiry(self):
        from unittest.mock import patch, MagicMock
        from apps.users_auth.email import (
            BRAND_LOGO_CID,
            _load_brand_logo_bytes,
            render_otp_email_html,
            send_otp_email,
        )

        logo_bytes = _load_brand_logo_bytes()
        self.assertIsNotNone(logo_bytes)
        self.assertTrue(logo_bytes.startswith(b"\x89PNG"))

        login_html = render_otp_email_html("123456", purpose="LOGIN")
        self.assertIn(f"cid:{BRAND_LOGO_CID}", login_html)
        self.assertIn("১ মিনিট", login_html)
        self.assertNotIn("৩ মিনিট", login_html)

        reset_html = render_otp_email_html("654321", purpose="PASSWORD_RESET")
        self.assertIn(f"cid:{BRAND_LOGO_CID}", reset_html)
        self.assertIn("5 minutes", reset_html)

        mock_conn = MagicMock()
        with patch("apps.users_auth.email.get_effective_smtp_config", return_value={
            "host": "smtp.gmail.com",
            "port": 587,
            "username": "mailer@porasuna.com",
            "password": "secret",
            "use_tls": True,
            "from_email": "no-reply@porasuna.com",
            "has_smtp": True,
            "source": "admin_db",
        }), patch("django.core.mail.get_connection", return_value=mock_conn), patch("sys.argv", ["manage.py"]):
            res = send_otp_email("student@gmail.com", "294264", purpose="LOGIN")

        self.assertTrue(res["success"])
        self.assertEqual(mock_conn.send_messages.call_count, 1)
        sent_msg = mock_conn.send_messages.call_args[0][0][0]
        raw_mime = sent_msg.message().as_string()
        self.assertIn(f"Content-ID: <{BRAND_LOGO_CID}>", raw_mime)


class PhaseASecurityHardeningTestCase(TestCase):
    """
    Phase A Emergency Security Regression Suite:
    - Token type enforcement (rejects refresh, pending_login, pw_reset, reader_stream, otp_login as Bearer)
    - Durable User.token_version revocation across cache flushes
    - CSRF enforcement for cookie-authenticated session requests on Ninja API routes
    - Backend email format & strong password validation on registration & admin user creation
    - OAuth Google access_token / id_token audience and Facebook debug_token verification
    - OTP login single-use replay prevention, purpose isolation, and dual-identifier verification
    """

    def setUp(self):
        cache.clear()
        self.client = Client()
        self.user = User.objects.create_user(
            email="sec_user@porasuna.com",
            phone="+8801712345678",
            password="StrongUser@2026",
            first_name="Security",
            last_name="Tester",
            is_active=True,
        )
        self.email_only_user = User.objects.create_user(
            email="email_only@porasuna.com",
            password="StrongUser@2026",
            first_name="Email",
            last_name="Only",
            is_active=True,
        )
        self.admin = User.objects.create_superuser(
            email="sec_admin@porasuna.com",
            password="StrongAdmin@2026",
            first_name="Sec",
            last_name="Admin",
        )
        GlobalAuthSetting.set_setting("otp_enabled", True)
        GlobalAuthSetting.set_setting("email_otp_enabled", True)
        GlobalAuthSetting.set_setting("mobile_otp_enabled", True)
        GlobalAuthSetting.set_setting("otp_test_mode_enabled", True)

    def test_token_type_confusion_rejected_by_get_auth_user(self):
        from apps.core_platform.tokens import sign_payload

        login_res = AuthService.login(
            identifier=self.user.email,
            password="StrongUser@2026",
            fingerprint="fp_tok_1",
        )
        # Valid access token succeeds
        ok_resp = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {login_res['access_token']}")
        self.assertEqual(ok_resp.status_code, 200)

        # Refresh token rejected
        ref_resp = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {login_res['refresh_token']}")
        self.assertEqual(ref_resp.status_code, 401)

        # Hit 409 conflict (backend default is 3 devices) to obtain pending_login_token -> must be rejected on /auth/me
        AuthService.login(
            identifier=self.user.email,
            password="StrongUser@2026",
            fingerprint="fp_tok_2",
        )
        AuthService.login(
            identifier=self.user.email,
            password="StrongUser@2026",
            fingerprint="fp_tok_3",
        )
        resp_409 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": "StrongUser@2026",
                "device_fingerprint": "fp_tok_4",
            }),
            content_type="application/json",
        )
        self.assertEqual(resp_409.status_code, 409)
        pending_tok = resp_409.json()["error"]["details"]["pending_login_token"]
        pend_resp = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {pending_tok}")
        self.assertEqual(pend_resp.status_code, 401)

        # Non-access signed tokens (pw_reset, reader_stream, otp_login) rejected
        for tok_type in ("pw_reset", "reader_stream", "otp_login"):
            tok = sign_payload({"sub": str(self.user.id), "ver": 0}, token_type=tok_type, expires_in=300)
            r = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {tok}")
            self.assertEqual(r.status_code, 401, f"Token type {tok_type} must not authenticate /auth/me")

    def test_durable_token_version_survives_cache_clear(self):
        login_res = AuthService.login(
            identifier=self.user.email,
            password="StrongUser@2026",
            fingerprint="fp_durable_ver",
        )
        access_tok = login_res["access_token"]
        self.assertEqual(
            self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {access_tok}").status_code,
            200,
        )

        # Global logout (logout_all=True) increments durable token_version on DB User
        AuthService.logout(user=self.user, logout_all=True)
        self.user.refresh_from_db()
        self.assertGreaterEqual(self.user.token_version, 1)

        # Simulate Redis restart / cache eviction (cache.clear)
        cache.clear()
        revoked_resp = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {access_tok}")
        self.assertEqual(revoked_resp.status_code, 401)

    def test_cookie_session_csrf_enforcement_on_mutating_endpoints(self):
        csrf_client = Client(enforce_csrf_checks=True)
        csrf_client.force_login(self.admin)

        # GET allowed without CSRF token
        get_res = csrf_client.get("/api/v1/admin/otp/settings")
        self.assertEqual(get_res.status_code, 200)

        # Unsafe POST with cookie session and NO CSRF token must be rejected (403)
        bad_post = csrf_client.post(
            "/api/v1/admin/otp/settings",
            data=json.dumps({"otp_test_mode_enabled": True}),
            content_type="application/json",
        )
        self.assertEqual(bad_post.status_code, 403)

        # Fetch CSRF token via Django admin index page cookie, then send X-CSRFToken header
        admin_page = csrf_client.get("/admin/")
        self.assertEqual(admin_page.status_code, 200)
        csrf_token = csrf_client.cookies.get("csrftoken").value
        ok_post = csrf_client.post(
            "/api/v1/admin/otp/settings",
            data=json.dumps({"otp_test_mode_enabled": True}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(ok_post.status_code, 200)

        # Bearer token authentication remains usable without CSRF cookies
        admin_login = AuthService.login(
            identifier=self.admin.email,
            password="StrongAdmin@2026",
            fingerprint="fp_csrf_bearer",
        )
        bearer_post = csrf_client.post(
            "/api/v1/admin/otp/settings",
            data=json.dumps({"otp_test_mode_enabled": True}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {admin_login['access_token']}",
        )
        self.assertEqual(bearer_post.status_code, 200)

    def test_registration_rejects_weak_passwords_and_invalid_emails(self):
        for bad_email in ("notanemail", "bad@", "@example.com", "spaces in@example.com"):
            r = self.client.post(
                "/api/v1/auth/register",
                data=json.dumps({
                    "full_name": "Bad Email User",
                    "email": bad_email,
                    "password": "StrongPassword@123",
                }),
                content_type="application/json",
            )
            self.assertEqual(r.status_code, 422, f"Expected 422 for email {bad_email!r}, got {r.status_code}")
            self.assertEqual(r.json()["error"]["code"], "INVALID_EMAIL_FORMAT")

        for weak_pw in ("123", "short1A", "12345678", "password", "abcdefgh", "aaaaaaaa"):
            r = self.client.post(
                "/api/v1/auth/register",
                data=json.dumps({
                    "full_name": "Weak Pw User",
                    "email": "valid_reg_check@example.com",
                    "phone": "01711889900",
                    "password": weak_pw,
                }),
                content_type="application/json",
            )
            self.assertEqual(r.status_code, 422, f"Expected 422 for password {weak_pw!r}, got {r.status_code}")
            self.assertEqual(r.json()["error"]["code"], "WEAK_PASSWORD")

    def test_oauth_audience_and_facebook_debug_token_enforcement(self):
        from unittest.mock import patch, MagicMock
        from django.test import override_settings
        import urllib.error

        def _cm(payload):
            m = MagicMock()
            m.read.return_value = json.dumps(payload).encode("utf-8")
            cm = MagicMock()
            cm.__enter__.return_value = m
            return cm

        # 1. Google access_token fallback rejects wrong audience
        with override_settings(GOOGLE_OAUTH_CLIENT_ID="expected-google-client-id"):
            def _google_wrong_aud(req, timeout=8):
                url = req.full_url if hasattr(req, "full_url") else str(req)
                if "id_token=" in url:
                    raise urllib.error.HTTPError(url, 400, "Bad Request", {}, None)
                return _cm({
                    "aud": "attacker-other-google-app",
                    "email": self.user.email,
                    "email_verified": "true",
                })

            with patch("urllib.request.urlopen", side_effect=_google_wrong_aud):
                bad_g = self.client.post(
                    "/api/v1/auth/social/login",
                    data=json.dumps({"provider": "google", "token": "ya29.attacker_token"}),
                    content_type="application/json",
                )
            self.assertEqual(bad_g.status_code, 401)

            # Valid audience succeeds
            def _google_good_aud(req, timeout=8):
                url = req.full_url if hasattr(req, "full_url") else str(req)
                if "id_token=" in url:
                    raise urllib.error.HTTPError(url, 400, "Bad Request", {}, None)
                if "tokeninfo?access_token=" in url:
                    return _cm({
                        "aud": "expected-google-client-id",
                        "email": self.user.email,
                        "email_verified": "true",
                    })
                return _cm({
                    "email": self.user.email,
                    "email_verified": True,
                    "given_name": "Security",
                    "family_name": "Tester",
                })

            with patch("urllib.request.urlopen", side_effect=_google_good_aud):
                ok_g = self.client.post(
                    "/api/v1/auth/social/login",
                    data=json.dumps({"provider": "google", "token": "ya29.valid_token"}),
                    content_type="application/json",
                )
            self.assertEqual(ok_g.status_code, 200)

        # 2. Facebook debug_token rejects token from wrong app_id
        with override_settings(FACEBOOK_APP_ID="111222333", FACEBOOK_APP_SECRET="fb_app_secret"):
            with patch(
                "urllib.request.urlopen",
                return_value=_cm({"data": {"is_valid": True, "app_id": "999888777", "user_id": "123"}}),
            ):
                bad_fb = self.client.post(
                    "/api/v1/auth/social/login",
                    data=json.dumps({"provider": "facebook", "token": "EAAB_wrong_app"}),
                    content_type="application/json",
                )
            self.assertEqual(bad_fb.status_code, 401)

        # 3. Production fails closed if OAuth client credentials are unconfigured
        with override_settings(
            DEBUG=False,
            SETTINGS_MODULE="config.settings.prod",
            GOOGLE_OAUTH_CLIENT_ID="",
            FACEBOOK_APP_ID="",
            FACEBOOK_APP_SECRET="",
        ):
            with patch.dict(
                "os.environ",
                {
                    "GOOGLE_OAUTH_CLIENT_ID": "",
                    "NEXT_PUBLIC_GOOGLE_CLIENT_ID": "",
                    "FACEBOOK_APP_ID": "",
                    "NEXT_PUBLIC_FACEBOOK_APP_ID": "",
                    "FACEBOOK_APP_SECRET": "",
                },
                clear=False,
            ):
                unconf_g = self.client.post(
                    "/api/v1/auth/social/login",
                    data=json.dumps({"provider": "google", "token": "ya29.anything"}),
                    content_type="application/json",
                )
                self.assertEqual(unconf_g.status_code, 503)
                unconf_fb = self.client.post(
                    "/api/v1/auth/social/login",
                    data=json.dumps({"provider": "facebook", "token": "EAABanything"}),
                    content_type="application/json",
                )
                self.assertEqual(unconf_fb.status_code, 503)

    def test_otp_login_purpose_isolation_dual_lookup_and_replay_prevention(self):
        # 1. Cross-purpose REGISTRATION OTP must NEVER authenticate LOGIN
        reg_otp = OTPService.send_otp(email=self.email_only_user.email, purpose="REGISTRATION")
        cross_resp = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.email_only_user.email,
                "auth_type": "OTP",
                "otp_challenge_id": reg_otp["challenge_id"],
                "otp_code": reg_otp["_dev_otp"],
            }),
            content_type="application/json",
        )
        self.assertEqual(cross_resp.status_code, 428)

        cross_no_cid = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.email_only_user.email,
                "auth_type": "OTP",
                "otp_code": reg_otp["_dev_otp"],
            }),
            content_type="application/json",
        )
        self.assertEqual(cross_no_cid.status_code, 428)

        # 2. Direct Email OTP login works for users who ALSO have a phone number
        direct_otp = OTPService.send_otp(email=self.user.email, purpose="LOGIN")
        direct_login = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "auth_type": "OTP",
                "otp_code": direct_otp["_dev_otp"],
            }),
            content_type="application/json",
        )
        self.assertEqual(direct_login.status_code, 200)

        # 3. Verified LOGIN OTP (via /otp/verify -> login_grant_token) works ONCE and cannot replay even after cache.clear()
        cache.delete(f"otp_cd:{self.user.email}")
        otp_req = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"email": self.user.email, "purpose": "LOGIN"}),
            content_type="application/json",
        ).json()["data"]
        otp_rec = OTPVerification.objects.get(id=otp_req["challenge_id"])
        self.assertIsNone(otp_rec.raw_code)
        ver_resp = self.client.post(
            "/api/v1/auth/otp/verify",
            data=json.dumps({"challenge_id": otp_req["challenge_id"], "otp_code": otp_req["_dev_otp"]}),
            content_type="application/json",
        )
        self.assertEqual(ver_resp.status_code, 200)
        grant_token = ver_resp.json()["data"].get("login_grant_token")
        self.assertTrue(grant_token)

        # Wrong code against pre-consumed challenge rejected
        wrong_proof = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "auth_type": "OTP",
                "otp_challenge_id": otp_req["challenge_id"],
                "otp_code": "000000",
            }),
            content_type="application/json",
        )
        self.assertEqual(wrong_proof.status_code, 428)

        # First login with grant_token succeeds
        ok_login = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "auth_type": "OTP",
                "otp_challenge_id": otp_req["challenge_id"],
                "otp_code": grant_token,
            }),
            content_type="application/json",
        )
        self.assertEqual(ok_login.status_code, 200)

        # Replay attempt fails even after cache.clear()
        cache.clear()
        replay_resp = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "auth_type": "OTP",
                "otp_challenge_id": otp_req["challenge_id"],
                "otp_code": "verified",
            }),
            content_type="application/json",
        )
        self.assertEqual(replay_resp.status_code, 428)


class PhaseBRegistrationAndOTPHardeningTestCase(TestCase):
    """
    Phase B Registration & OTP Hardening Regression Suite:
    - Deferred OTP-gated registration (no pre-verification JWTs, no DB user on SMTP failure, email_verified/phone_verified updated)
    - IntegrityError race guard returning 400 IDENTIFIER_ALREADY_EXISTS instead of 500
    - Cryptographic RNG, raw_code=None storage, no OTP in email subjects, 60s backend resend cooldown,
      previous-OTP invalidation, select_for_update single-use verify lock, and admin rate-limit clear
    - SMS provider fail-closed when unconfigured (no silent simulated success) + dynamic expiry copy
    """

    def setUp(self):
        cache.clear()
        self.client = Client()
        self.admin = User.objects.create_superuser(
            email="phaseb_admin@porasuna.com",
            password="StrongAdmin@2026!",
            first_name="PhaseB",
            last_name="Admin",
        )
        GlobalAuthSetting.set_setting("otp_enabled", True)
        GlobalAuthSetting.set_setting("email_otp_enabled", True)
        GlobalAuthSetting.set_setting("mobile_otp_enabled", True)
        GlobalAuthSetting.set_setting("otp_test_mode_enabled", True)

    def test_registration_gated_by_otp_and_rolls_back_on_smtp_failure(self):
        from unittest.mock import patch

        target_email = "gated_student@example.com"
        target_phone = "01711220033"

        # 1. Simulate SMTP failure during Live Mode registration -> fails 400 and leaves ZERO user rows
        GlobalAuthSetting.set_setting("otp_test_mode_enabled", False)
        with patch("sys.argv", ["manage.py"]), patch(
            "apps.users_auth.email.send_otp_email",
            return_value={"success": False, "provider": "smtp", "error": "SMTP connection refused"},
        ):
            fail_resp = self.client.post(
                "/api/v1/auth/register",
                data=json.dumps({
                    "full_name": "Gated Student",
                    "email": target_email,
                    "phone": target_phone,
                    "password": "StrongPassword@123",
                    "device_fingerprint": "fp_gated_1",
                }),
                content_type="application/json",
            )
        self.assertEqual(fail_resp.status_code, 400)
        self.assertEqual(fail_resp.json()["error"]["code"], "EMAIL_DELIVERY_FAILED")
        self.assertFalse(User.objects.filter(email=target_email).exists())

        # 2. Retry succeeds now that OTP dispatch works, WITHOUT issuing live JWTs before verification
        GlobalAuthSetting.set_setting("otp_test_mode_enabled", True)
        ok_reg = self.client.post(
            "/api/v1/auth/register",
            data=json.dumps({
                "full_name": "Gated Student",
                "email": target_email,
                "phone": target_phone,
                "password": "StrongPassword@123",
                "device_fingerprint": "fp_gated_1",
            }),
            content_type="application/json",
        )
        self.assertEqual(ok_reg.status_code, 200)
        reg_data = ok_reg.json()["data"]
        self.assertTrue(reg_data["otp_required"])
        self.assertTrue(reg_data["pending_registration"])
        self.assertNotIn("access_token", reg_data)
        self.assertNotIn("refresh_token", reg_data)
        self.assertFalse(User.objects.filter(email=target_email).exists())

        # Cannot log in prior to verifying registration OTP
        pre_login = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": target_email,
                "password": "StrongPassword@123",
                "device_fingerprint": "fp_gated_1",
            }),
            content_type="application/json",
        )
        self.assertEqual(pre_login.status_code, 401)

        # Resend OTP after clearing cooldown -> invalidates prior challenge and preserves pending payload
        cache.delete(f"otp_cd:{target_email}")
        resend = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({
                "email": target_email,
                "phone": target_phone,
                "purpose": "REGISTRATION",
                "force_channel": "EMAIL",
            }),
            content_type="application/json",
        )
        self.assertEqual(resend.status_code, 200)
        resend_data = resend.json()["data"]
        self.assertNotEqual(resend_data["challenge_id"], reg_data["otp_challenge_id"])

        # Old challenge invalidated
        old_ver = self.client.post(
            "/api/v1/auth/otp/verify",
            data=json.dumps({
                "challenge_id": reg_data["otp_challenge_id"],
                "otp_code": reg_data["_dev_otp"],
            }),
            content_type="application/json",
        )
        self.assertEqual(old_ver.status_code, 428)

        # Verify resent challenge -> creates User with email_verified=True and mints JWTs
        ver = self.client.post(
            "/api/v1/auth/otp/verify",
            data=json.dumps({
                "challenge_id": resend_data["challenge_id"],
                "otp_code": resend_data["_dev_otp"],
            }),
            content_type="application/json",
        )
        self.assertEqual(ver.status_code, 200)
        ver_data = ver.json()["data"]
        self.assertIn("access_token", ver_data)
        self.assertIn("refresh_token", ver_data)
        self.assertTrue(ver_data["user"]["email_verified"])
        self.assertFalse(ver_data["user"]["phone_verified"])

        created = User.objects.get(email=target_email)
        self.assertTrue(created.is_active)
        self.assertTrue(created.email_verified)
        self.assertFalse(created.phone_verified)
        self.assertTrue(created.password.startswith("argon2"))

        # Second verify attempt on consumed REGISTRATION challenge rejected cleanly
        replay = self.client.post(
            "/api/v1/auth/otp/verify",
            data=json.dumps({
                "challenge_id": resend_data["challenge_id"],
                "otp_code": resend_data["_dev_otp"],
            }),
            content_type="application/json",
        )
        self.assertEqual(replay.status_code, 428)

    def test_concurrent_registration_integrity_error_returns_clean_400(self):
        from unittest.mock import patch
        from django.db import IntegrityError

        existing = User.objects.create_user(
            email="race_victim@example.com",
            phone="+8801744556677",
            password="StrongPassword@123",
            first_name="First",
            is_active=True,
        )
        # Simulate race condition where .exists() missed right before IntegrityError on INSERT
        with patch.object(User.objects, "create_user", side_effect=IntegrityError("UNIQUE constraint failed: users.email")):
            with self.assertRaises(Exception) as ctx:
                AuthService._create_customer_account_and_session(
                    first_name="Racer",
                    email=existing.email,
                    phone="+8801700000001",
                    raw_password="StrongPassword@123",
                )
        self.assertEqual(getattr(ctx.exception, "code", None), "IDENTIFIER_ALREADY_EXISTS")
        self.assertEqual(getattr(ctx.exception, "status", None), 400)

    def test_otp_no_raw_code_no_subject_otp_cooldown_and_dynamic_expiry(self):
        from unittest.mock import patch, MagicMock
        from apps.users_auth.models import OTPVerification

        email = "subject_check@porasuna.com"
        User.objects.create_user(email=email, password="StrongPassword@123", first_name="Subj", is_active=True)

        # Ensure email subject excludes OTP and body uses configured 3-minute policy expiry (180s)
        mock_conn = MagicMock()
        with patch("apps.users_auth.email.get_effective_smtp_config", return_value={
            "host": "smtp.gmail.com",
            "port": 587,
            "username": "mailer@porasuna.com",
            "password": "secret",
            "use_tls": True,
            "from_email": "no-reply@porasuna.com",
            "has_smtp": True,
            "source": "admin_db",
        }), patch("django.core.mail.get_connection", return_value=mock_conn), patch("sys.argv", ["manage.py"]):
            send_res = OTPService.send_otp(email=email, purpose="LOGIN", ip_address="10.0.0.5")

        dev_code = send_res["_dev_otp"]
        self.assertEqual(mock_conn.send_messages.call_count, 1)
        sent_msg = mock_conn.send_messages.call_args[0][0][0]
        self.assertNotIn(dev_code, sent_msg.subject)
        self.assertIn("৩ মিনিট", sent_msg.body)
        self.assertTrue(sent_msg.alternatives)
        self.assertIn("৩ মিনিট", sent_msg.alternatives[0][0])
        raw_mime = sent_msg.message().as_string()
        self.assertIn("porasuna-brand-logo", raw_mime)

        # DB row and cache metadata must NOT store plaintext OTP
        otp_rec = OTPVerification.objects.get(id=send_res["challenge_id"])
        self.assertIsNone(otp_rec.raw_code)
        cached = cache.get(f"otp_val:{otp_rec.id}")
        self.assertIsNotNone(cached)
        self.assertNotIn("code", cached)

        # Immediate resend blocked with 429 cooldown
        cd_resp = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"email": email, "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(cd_resp.status_code, 429)

        # Admin clear rate-limit clears BOTH RateLimiter sliding window & 60s cooldown
        self.client.force_login(self.admin)
        clr = self.client.post(
            "/api/v1/admin/otp/rate-limit/clear",
            data=json.dumps({"identifier": email}),
            content_type="application/json",
        )
        self.assertEqual(clr.status_code, 200)
        self.client.logout()

        # Immediate resend succeeds now after admin clear
        after_clr = self.client.post(
            "/api/v1/auth/otp/request",
            data=json.dumps({"email": email, "purpose": "LOGIN"}),
            content_type="application/json",
        )
        self.assertEqual(after_clr.status_code, 200)

    def test_sms_providers_fail_closed_when_unconfigured_and_format_expiry(self):
        from unittest.mock import patch
        from django.test import override_settings
        from apps.users_auth.sms import GreenwebSMSProvider, SSLWirelessSMSProvider, get_sms_provider, send_otp_sms

        with override_settings(
            DEBUG=False,
            TESTING=False,
            SMS_PROVIDER="greenweb",
            GREENWEB_SMS_TOKEN="",
            SSL_SMS_API_TOKEN="",
            SSL_SMS_SID="",
        ), patch.dict(
            "os.environ",
            {"GREENWEB_SMS_TOKEN": "", "SSL_SMS_API_TOKEN": "", "SSL_SMS_SID": ""},
            clear=False,
        ), patch("sys.argv", ["manage.py"]):
            gw = GreenwebSMSProvider().send_sms("+8801711112222", "test")
            ssl_res = SSLWirelessSMSProvider().send_sms("+8801711112222", "test")
            self.assertFalse(gw["success"])
            self.assertEqual(gw["status"], "SMS_NOT_CONFIGURED")
            self.assertFalse(ssl_res["success"])
            self.assertEqual(ssl_res["status"], "SMS_NOT_CONFIGURED")
            self.assertIsInstance(get_sms_provider(), GreenwebSMSProvider)

        # Check dynamic SMS Bengali expiry text
        with patch("apps.users_auth.sms.ConsoleSMSProvider.send_sms") as mock_send:
            mock_send.return_value = {"success": True, "provider": "console"}
            send_otp_sms("+8801711112222", "123456", purpose="LOGIN", expiry_seconds=180)
            sent_text = mock_send.call_args[0][1]
            self.assertIn("৩ মিনিট", sent_text)


class PhaseCSecurityHardeningTestCase(TestCase):
    """
    Phase C Brute-Force, Session Rotation, Device Lock & Enumeration Hardening Suite:
    - Trusted-proxy X-Forwarded-For extraction (ignores spoofed headers from untrusted peers)
    - Elimination of static fp_default_fallback_hash collision/bypass
    - Backend failed-login tracking, Cloudflare Turnstile enforcement (3+ fails), and 5-attempt lockout
    - Refresh token rotation + reuse detection + device-scoped durable logout
    - Dynamic max_devices_per_user policy & monthly device swap limit (403 DEVICE_SWAP_MONTHLY_LIMIT)
    - Password-reset uniform status/messages (eliminating 400/428 and SMTP failure enumeration oracles)
    """

    def setUp(self):
        cache.clear()
        self.client = Client()
        self.user = User.objects.create_user(
            email="phasec_user@porasuna.com",
            phone="+8801712340000",
            password="StrongPhaseC@2026!",
            first_name="PhaseC",
            last_name="Student",
            is_active=True,
            email_verified=True,
        )
        self.admin = User.objects.create_superuser(
            email="phasec_admin@porasuna.com",
            password="StrongAdminC@2026!",
            first_name="PhaseC",
            last_name="Admin",
        )
        GlobalAuthSetting.set_setting("otp_enabled", True)
        GlobalAuthSetting.set_setting("email_otp_enabled", True)
        GlobalAuthSetting.set_setting("mobile_otp_enabled", True)
        GlobalAuthSetting.set_setting("otp_test_mode_enabled", True)

    def test_trusted_proxy_ip_extraction_and_static_fingerprint_rejected(self):
        from django.test import RequestFactory
        from apps.core_platform.network import get_trusted_client_ip
        from apps.users_auth.api import get_client_fingerprint

        rf = RequestFactory()
        # 1. Untrusted peer cannot spoof IP via X-Forwarded-For
        untrusted_req = rf.get(
            "/api/v1/health",
            REMOTE_ADDR="203.0.113.50",
            HTTP_X_FORWARDED_FOR="8.8.8.8",
        )
        self.assertEqual(get_trusted_client_ip(untrusted_req), "203.0.113.50")

        # 2. Trusted proxy (127.0.0.1) walks right-to-left skipping trusted proxies and spoofed left hops
        trusted_req = rf.get(
            "/api/v1/health",
            REMOTE_ADDR="127.0.0.1",
            HTTP_X_FORWARDED_FOR="8.8.8.8, 198.51.100.42",
        )
        self.assertEqual(get_trusted_client_ip(trusted_req), "198.51.100.42")

        # 3. Missing fingerprint generates unique per-client server hash (never static fp_default_fallback_hash)
        req1 = rf.get("/api/v1/auth/me", REMOTE_ADDR="198.51.100.1", HTTP_USER_AGENT="BrowserA")
        req2 = rf.get("/api/v1/auth/me", REMOTE_ADDR="198.51.100.2", HTTP_USER_AGENT="BrowserB")
        fp1 = get_client_fingerprint(req1)
        fp2 = get_client_fingerprint(req2)
        self.assertTrue(fp1.startswith("srv:"))
        self.assertTrue(fp2.startswith("srv:"))
        self.assertNotEqual(fp1, fp2)
        self.assertNotEqual(fp1, "fp_default_fallback_hash")

        # 4. Submitting literal static 'fp_default_fallback_hash' on /auth/login is rejected (422)
        bad_fp_resp = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": "StrongPhaseC@2026!",
                "device_fingerprint": "fp_default_fallback_hash",
            }),
            content_type="application/json",
        )
        self.assertEqual(bad_fp_resp.status_code, 422)

    def test_failed_login_turnstile_and_account_ip_lockout(self):
        from unittest.mock import patch, MagicMock
        from django.test import override_settings

        with override_settings(TURNSTILE_SECRET_KEY="ts-test-secret", TURNSTILE_SITE_KEY="ts-site-key"):
            # Attempts 1..3 fail with 401
            for _ in range(3):
                r = self.client.post(
                    "/api/v1/auth/login",
                    data=json.dumps({
                        "identifier": self.user.email,
                        "password": "WrongPassword!1",
                        "device_fingerprint": "fp_bf_1",
                    }),
                    content_type="application/json",
                )
                self.assertEqual(r.status_code, 401)

            # Attempt 4 without Turnstile token -> 428 CAPTCHA_REQUIRED
            need_captcha = self.client.post(
                "/api/v1/auth/login",
                data=json.dumps({
                    "identifier": self.user.email,
                    "password": "StrongPhaseC@2026!",
                    "device_fingerprint": "fp_bf_1",
                }),
                content_type="application/json",
            )
            self.assertEqual(need_captcha.status_code, 428)
            self.assertEqual(need_captcha.json()["error"]["code"], "CAPTCHA_REQUIRED")

            # Attempt 4 with valid Turnstile token + wrong password -> increments to 4
            mock_resp = MagicMock()
            mock_resp.read.return_value = json.dumps({"success": True}).encode("utf-8")
            mock_cm = MagicMock()
            mock_cm.__enter__.return_value = mock_resp

            with patch("urllib.request.urlopen", return_value=mock_cm):
                r4 = self.client.post(
                    "/api/v1/auth/login",
                    data=json.dumps({
                        "identifier": self.user.email,
                        "password": "WrongPassword!2",
                        "device_fingerprint": "fp_bf_1",
                        "turnstile_token": "valid-ts-token",
                    }),
                    content_type="application/json",
                )
                self.assertEqual(r4.status_code, 401)

                r5 = self.client.post(
                    "/api/v1/auth/login",
                    data=json.dumps({
                        "identifier": self.user.email,
                        "password": "WrongPassword!3",
                        "device_fingerprint": "fp_bf_1",
                        "turnstile_token": "valid-ts-token",
                    }),
                    content_type="application/json",
                )
                self.assertEqual(r5.status_code, 401)

            # Attempt 6 hits 5-failure temporary lockout (429 IP_BLOCKED) even with right password
            blocked = self.client.post(
                "/api/v1/auth/login",
                data=json.dumps({
                    "identifier": self.user.email,
                    "password": "StrongPhaseC@2026!",
                    "device_fingerprint": "fp_bf_1",
                    "turnstile_token": "valid-ts-token",
                }),
                content_type="application/json",
            )
            self.assertEqual(blocked.status_code, 429)
            self.assertEqual(blocked.json()["error"]["code"], "IP_BLOCKED")

    def test_refresh_token_rotation_reuse_detection_and_scoped_logout(self):
        # Log in on 2 separate devices
        d1 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": "StrongPhaseC@2026!",
                "device_fingerprint": "fp_rot_dev1",
                "device_name": "Device 1",
            }),
            content_type="application/json",
        ).json()["data"]
        d2 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": "StrongPhaseC@2026!",
                "device_fingerprint": "fp_rot_dev2",
                "device_name": "Device 2",
            }),
            content_type="application/json",
        ).json()["data"]

        # 1. Rotate refresh token for Device 1
        rot = self.client.post(
            "/api/v1/auth/refresh",
            data=json.dumps({"refresh_token": d1["refresh_token"]}),
            content_type="application/json",
        )
        self.assertEqual(rot.status_code, 200)
        rot_data = rot.json()["data"]
        self.assertNotEqual(rot_data["refresh_token"], d1["refresh_token"])

        # 2. Replay old refresh token -> triggers reuse detection, revokes Device 1 session, leaves Device 2 intact
        replay = self.client.post(
            "/api/v1/auth/refresh",
            data=json.dumps({"refresh_token": d1["refresh_token"]}),
            content_type="application/json",
        )
        self.assertEqual(replay.status_code, 401)
        revoked_rot = self.client.post(
            "/api/v1/auth/refresh",
            data=json.dumps({"refresh_token": rot_data["refresh_token"]}),
            content_type="application/json",
        )
        self.assertEqual(revoked_rot.status_code, 401)
        self.assertEqual(
            self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {rot_data['access_token']}").status_code,
            401,
        )
        self.assertEqual(
            self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {d2['access_token']}").status_code,
            200,
        )

        # 3. Single-device logout on Device 1 (new session) keeps Device 2 alive even after cache.clear()
        d1_new = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": "StrongPhaseC@2026!",
                "device_fingerprint": "fp_rot_dev1",
            }),
            content_type="application/json",
        ).json()["data"]
        lo = self.client.post(
            "/api/v1/auth/logout",
            data=json.dumps({"refresh_token": d1_new["refresh_token"]}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {d1_new['access_token']}",
        )
        self.assertEqual(lo.status_code, 200)

        cache.clear()
        self.assertEqual(
            self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {d1_new['access_token']}").status_code,
            401,
        )
        self.assertEqual(
            self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {d2['access_token']}").status_code,
            200,
        )

    def test_dynamic_max_devices_policy_and_monthly_swap_limit(self):
        GlobalAuthSetting.set_setting(
            "device_reset_policy",
            {
                "allow_staff_reset": True,
                "require_otp_verification": False,
                "monthly_abuse_threshold": 3,
                "monthly_swap_limit": 2,
                "require_reason_min_length": 5,
                "max_devices_per_user": 1,
            },
        )

        # Device A allowed in Slot 1
        d1 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": "StrongPhaseC@2026!",
                "device_fingerprint": "fp_dyn_1",
                "device_name": "Dyn Device 1",
            }),
            content_type="application/json",
        )
        self.assertEqual(d1.status_code, 200)

        # Device B hits dynamic max_devices=1 (409)
        d2 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": "StrongPhaseC@2026!",
                "device_fingerprint": "fp_dyn_2",
                "device_name": "Dyn Device 2",
            }),
            content_type="application/json",
        )
        self.assertEqual(d2.status_code, 409)
        details2 = d2.json()["error"]["details"]
        self.assertEqual(details2["max_devices"], 1)
        self.assertEqual(details2["monthly_swaps_used"], 0)
        self.assertEqual(details2["monthly_swaps_max"], 2)

        # Swap 1 succeeds
        sw1 = self.client.post(
            "/api/v1/auth/device-challenge/swap",
            data=json.dumps({
                "pending_login_token": details2["pending_login_token"],
                "device_id_to_replace": details2["active_devices"][0]["device_id"],
                "device_fingerprint": "fp_dyn_2",
            }),
            content_type="application/json",
        )
        self.assertEqual(sw1.status_code, 200)
        self.assertEqual(sw1.json()["data"]["monthly_swaps_used"], 1)

        # Swap 2 succeeds
        d3 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": "StrongPhaseC@2026!",
                "device_fingerprint": "fp_dyn_3",
            }),
            content_type="application/json",
        ).json()["error"]["details"]
        sw2 = self.client.post(
            "/api/v1/auth/device-challenge/swap",
            data=json.dumps({
                "pending_login_token": d3["pending_login_token"],
                "device_id_to_replace": d3["active_devices"][0]["device_id"],
                "device_fingerprint": "fp_dyn_3",
            }),
            content_type="application/json",
        )
        self.assertEqual(sw2.status_code, 200)
        self.assertEqual(sw2.json()["data"]["monthly_swaps_used"], 2)

        # Swap 3 blocked by monthly swap limit (403 DEVICE_SWAP_MONTHLY_LIMIT)
        d4 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": "StrongPhaseC@2026!",
                "device_fingerprint": "fp_dyn_4",
            }),
            content_type="application/json",
        ).json()["error"]["details"]
        sw3 = self.client.post(
            "/api/v1/auth/device-challenge/swap",
            data=json.dumps({
                "pending_login_token": d4["pending_login_token"],
                "device_id_to_replace": d4["active_devices"][0]["device_id"],
                "device_fingerprint": "fp_dyn_4",
            }),
            content_type="application/json",
        )
        self.assertEqual(sw3.status_code, 403)
        self.assertEqual(sw3.json()["error"]["code"], "DEVICE_SWAP_MONTHLY_LIMIT")

    def test_password_reset_enumeration_oracles_closed(self):
        from unittest.mock import patch

        GlobalAuthSetting.set_setting("otp_test_mode_enabled", False)

        # 1. Live Mode SMTP failure on existing account still returns uniform 200 (no oracle)
        with patch("sys.argv", ["manage.py"]), patch(
            "apps.users_auth.email.send_otp_email",
            return_value={"success": False, "provider": "smtp", "error": "SMTP error"},
        ):
            real_fp = self.client.post(
                "/api/v1/auth/forgot-password",
                data=json.dumps({"email": self.user.email}),
                content_type="application/json",
            )
            ghost_fp = self.client.post(
                "/api/v1/auth/forgot-password",
                data=json.dumps({"email": "nonexistent_phasec@example.com"}),
                content_type="application/json",
            )
        self.assertEqual(real_fp.status_code, 200)
        self.assertEqual(ghost_fp.status_code, 200)
        self.assertEqual(real_fp.json()["data"]["message"], ghost_fp.json()["data"]["message"])

        # 2. Immediate second /forgot-password enforces 60s cooldown (429) for BOTH real and ghost emails
        real_cd = self.client.post(
            "/api/v1/auth/forgot-password",
            data=json.dumps({"email": self.user.email}),
            content_type="application/json",
        )
        ghost_cd = self.client.post(
            "/api/v1/auth/forgot-password",
            data=json.dumps({"email": "nonexistent_phasec@example.com"}),
            content_type="application/json",
        )
        self.assertEqual(real_cd.status_code, 429)
        self.assertEqual(ghost_cd.status_code, 429)

        # 3. /verify-reset-otp returns identical 400 status & message across missing/invalid/nonexistent challenges
        cache.delete(f"pw_reset_cd:{self.user.email}")
        with patch("apps.users_auth.email.send_otp_email", return_value={"success": True}):
            self.client.post(
                "/api/v1/auth/forgot-password",
                data=json.dumps({"email": self.user.email}),
                content_type="application/json",
            )
        v_real = self.client.post(
            "/api/v1/auth/verify-reset-otp",
            data=json.dumps({"email": self.user.email, "otp_code": "000000"}),
            content_type="application/json",
        )
        v_ghost = self.client.post(
            "/api/v1/auth/verify-reset-otp",
            data=json.dumps({"email": "nonexistent_phasec@example.com", "otp_code": "000000"}),
            content_type="application/json",
        )
        self.assertEqual(v_real.status_code, 400)
        self.assertEqual(v_ghost.status_code, 400)
        self.assertEqual(v_real.json()["error"]["code"], v_ghost.json()["error"]["code"])
        self.assertEqual(v_real.json()["error"]["message"], v_ghost.json()["error"]["message"])


class PhaseDPolishAndArchitectureTestCase(TestCase):
    """
    Comprehensive Phase D Verification Suite:
    1. Tightened SimpleCorsMiddleware (no wildcard origin reflection under DEBUG=True) & secure UTM cookie
    2. Lower('email') unique constraint & curriculum/grade persistence
    3. Remember Me TTL (24h when unchecked vs 30d when checked) preserved across token refresh
    4. Active sessions listing (/auth/sessions), revoke single session, and /auth/logout-others
    5. Authenticated /auth/change-password + password-changed email notification + token revocation
    6. Phone-based password recovery + security notification email on /auth/reset-password
    7. Opt-in Staff 2FA TOTP (/auth/2fa/setup, /enable, login gate 428, /disable)
    8. ARQ cleanup_expired_auth_records() & optimized admin_list_users_endpoint
    """

    def setUp(self):
        self.client = Client()
        cache.clear()
        self.password = "PhaseDStrong@2026!"
        self.user = User.objects.create_user(
            email="phased_student@porasuna.com",
            phone="+8801711223344",
            password=self.password,
            first_name="PhaseD",
            last_name="Student",
            email_verified=True,
            phone_verified=True,
            is_active=True,
        )
        cust_role, _ = Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "গ্রাহক (Customer)"})
        UserRole.objects.get_or_create(user=self.user, role=cust_role)

    def tearDown(self):
        cache.clear()

    def test_01_cors_tightened_under_debug_and_utm_cookie_secure_flag(self):
        from django.test import override_settings

        # Arbitrary evil origin is rejected even when DEBUG=True
        with override_settings(DEBUG=True, CORS_ALLOWED_ORIGINS=["http://localhost:3000"]):
            evil_res = self.client.get(
                "/api/v1/auth/otp/status",
                HTTP_ORIGIN="https://evil-attacker.example",
            )
            self.assertNotIn("Access-Control-Allow-Origin", evil_res.headers)

            ok_res = self.client.options(
                "/api/v1/auth/login",
                HTTP_ORIGIN="http://localhost:3000",
                HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            )
            self.assertEqual(ok_res.headers.get("Access-Control-Allow-Origin"), "http://localhost:3000")
            self.assertEqual(ok_res.headers.get("Vary"), "Origin")

        # UTMAttributionMiddleware sets Secure flag on porasuna_utm when DEBUG=False
        with override_settings(DEBUG=False):
            utm_res = self.client.get("/api/v1/auth/otp/status?utm_source=meta_ad&utm_campaign=hsc26")
            self.assertIn("porasuna_utm", utm_res.cookies)
            self.assertTrue(bool(utm_res.cookies["porasuna_utm"]["secure"]))

    def test_02_case_insensitive_email_constraint_and_curriculum_persistence(self):
        from django.db import IntegrityError, transaction

        # Direct ORM creation with uppercase duplicate of existing email triggers IntegrityError
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                User.objects.create(
                    email="PHASED_STUDENT@PORASUNA.COM",
                    first_name="Dup",
                    password="hash",
                )

        # Registration with OTP disabled persists curriculum_type & grade_level
        GlobalAuthSetting.set_setting("otp_enabled", {"enabled": False})
        reg_res = self.client.post(
            "/api/v1/auth/register",
            data=json.dumps({
                "full_name": "Nusrat Jahan",
                "email": "Nusrat_HSC@Example.com",
                "phone": "01811223344",
                "password": "StrongPass@2026!",
                "curriculum_type": "ENGLISH_VERSION",
                "grade_level": "SSC",
                "device_fingerprint": "fp_reg_curriculum_1",
            }),
            content_type="application/json",
        )
        self.assertEqual(reg_res.status_code, 200)
        created = User.objects.get(email="nusrat_hsc@example.com")
        self.assertEqual(created.curriculum_type, "ENGLISH_VERSION")
        self.assertEqual(created.grade_level, "SSC")

    def test_03_remember_me_session_ttl_and_refresh_preservation(self):
        from datetime import datetime, timezone

        # 1. Login with remember_me=False -> ~24 hour UserSession + refresh token preserves ~24h TTL
        ephemeral = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": self.password,
                "remember_me": False,
                "device_fingerprint": "fp_ephemeral_01",
            }),
            content_type="application/json",
        )
        self.assertEqual(ephemeral.status_code, 200)
        e_data = ephemeral.json()["data"]
        self.assertFalse(e_data["remember_me"])

        sess_1 = UserSession.objects.filter(user=self.user).latest("created_at")
        remaining_days = (sess_1.expires_at - sess_1.created_at).total_seconds() / 86400.0
        self.assertLess(remaining_days, 1.5)
        self.assertGreater(remaining_days, 0.9)

        # Refresh should NOT extend an un-remembered session to 30 days
        ref_res = self.client.post(
            "/api/v1/auth/refresh",
            data=json.dumps({"refresh_token": e_data["refresh_token"]}),
            content_type="application/json",
        )
        self.assertEqual(ref_res.status_code, 200)
        sess_1.refresh_from_db()
        refreshed_span = (sess_1.expires_at - datetime.now(timezone.utc)).total_seconds() / 86400.0
        self.assertLess(refreshed_span, 1.5)

        # 2. Login with remember_me=True -> ~30 day UserSession
        persistent = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": self.password,
                "remember_me": True,
                "device_fingerprint": "fp_persistent_02",
            }),
            content_type="application/json",
        )
        self.assertEqual(persistent.status_code, 200)
        sess_2 = UserSession.objects.filter(user=self.user).latest("created_at")
        persistent_days = (sess_2.expires_at - sess_2.created_at).total_seconds() / 86400.0
        self.assertGreater(persistent_days, 28.0)

    def test_04_sessions_list_logout_others_and_change_password_notification(self):
        from django.core import mail

        l1 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": self.password,
                "device_fingerprint": "fp_sess_dev_1",
                "device_name": "Chrome Desktop",
            }),
            content_type="application/json",
        ).json()["data"]
        l2 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.user.email,
                "password": self.password,
                "device_fingerprint": "fp_sess_dev_2",
                "device_name": "Safari Mobile",
            }),
            content_type="application/json",
        ).json()["data"]

        # GET /auth/sessions marks current session
        s_list = self.client.get(
            "/api/v1/auth/sessions",
            HTTP_AUTHORIZATION=f"Bearer {l1['access_token']}",
        )
        self.assertEqual(s_list.status_code, 200)
        sessions = s_list.json()["data"]["sessions"]
        self.assertEqual(len(sessions), 2)
        self.assertEqual(sum(1 for s in sessions if s["is_current"]), 1)

        # Wrong current password rejected on /auth/change-password
        bad_cp = self.client.post(
            "/api/v1/auth/change-password",
            data=json.dumps({
                "current_password": "WrongPassword@1",
                "new_password": "NewStrongPass@2026!",
                "confirm_password": "NewStrongPass@2026!",
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {l1['access_token']}",
        )
        self.assertEqual(bad_cp.status_code, 400)

        # Valid change-password sends security email, revokes other session (l2), rotates token_version, keeps l1 fresh
        mail.outbox.clear()
        good_cp = self.client.post(
            "/api/v1/auth/change-password",
            data=json.dumps({
                "current_password": self.password,
                "new_password": "NewStrongPass@2026!",
                "confirm_password": "NewStrongPass@2026!",
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {l1['access_token']}",
        )
        self.assertEqual(good_cp.status_code, 200)
        cp_data = good_cp.json()["data"]
        self.assertEqual(cp_data["revoked_other_sessions"], 1)
        self.assertTrue(bool(cp_data.get("access_token")))
        self.assertGreaterEqual(len(mail.outbox), 1)
        self.assertIn(self.user.email, mail.outbox[-1].to)

        # Old token on device 2 must fail 401 now
        l2_me = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {l2['access_token']}")
        self.assertEqual(l2_me.status_code, 401)

        # Fresh token from change-password works seamlessly
        l1_new_me = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {cp_data['access_token']}")
        self.assertEqual(l1_new_me.status_code, 200)

    def test_05_phone_password_recovery_and_reset_notification_email(self):
        from django.core import mail
        from unittest.mock import patch

        GlobalAuthSetting.set_setting("otp_enabled", {"enabled": True})
        GlobalAuthSetting.set_setting("email_otp_enabled", {"enabled": True})
        GlobalAuthSetting.set_setting("mobile_otp_enabled", {"enabled": True})

        sms_codes = []
        def _cap_sms(phone, code, purpose="", expiry_seconds=None):
            sms_codes.append((phone, code))
            return {"success": True, "provider": "console", "phone": phone}

        with patch("apps.users_auth.sms.send_otp_sms", side_effect=_cap_sms):
            fp = self.client.post(
                "/api/v1/auth/forgot-password",
                data=json.dumps({"identifier": "01711223344"}),
                content_type="application/json",
            )
        self.assertEqual(fp.status_code, 200)
        self.assertIn("If an account exists", fp.json()["data"]["message"])
        self.assertEqual(len(sms_codes), 1)

        vr = self.client.post(
            "/api/v1/auth/verify-reset-otp",
            data=json.dumps({"identifier": "01711223344", "otp_code": sms_codes[0][1]}),
            content_type="application/json",
        )
        self.assertEqual(vr.status_code, 200)
        reset_tok = vr.json()["data"]["reset_token"]

        mail.outbox.clear()
        rp = self.client.post(
            "/api/v1/auth/reset-password",
            data=json.dumps({
                "reset_token": reset_tok,
                "new_password": "RecoveredPass@2026!",
                "confirm_password": "RecoveredPass@2026!",
            }),
            content_type="application/json",
        )
        self.assertEqual(rp.status_code, 200)
        self.assertGreaterEqual(len(mail.outbox), 1)
        self.assertIn(self.user.email, mail.outbox[-1].to)

    def test_06_staff_totp_2fa_enrollment_and_login_enforcement(self):
        from apps.core_platform.tokens import generate_current_totp_code

        staff = User.objects.create_user(
            email="sec_staff_2fa@porasuna.com",
            phone="+8801911223344",
            password="StaffPass@2026!",
            first_name="Staff",
            is_staff=True,
            is_active=True,
        )
        login_init = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": staff.email,
                "password": "StaffPass@2026!",
                "device_fingerprint": "fp_staff_2fa",
            }),
            content_type="application/json",
        ).json()["data"]

        setup_res = self.client.post(
            "/api/v1/auth/2fa/setup",
            data=json.dumps({}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {login_init['access_token']}",
        )
        self.assertEqual(setup_res.status_code, 200)
        secret = setup_res.json()["data"]["secret"]
        self.assertIn("otpauth://totp/", setup_res.json()["data"]["otpauth_uri"])

        live_code = generate_current_totp_code(secret)
        en_res = self.client.post(
            "/api/v1/auth/2fa/enable",
            data=json.dumps({"code": live_code}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {login_init['access_token']}",
        )
        self.assertEqual(en_res.status_code, 200)

        # Login without TOTP code must require 428 TOTP_REQUIRED
        gate = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": staff.email,
                "password": "StaffPass@2026!",
                "device_fingerprint": "fp_staff_2fa",
            }),
            content_type="application/json",
        )
        self.assertEqual(gate.status_code, 428)
        self.assertEqual(gate.json()["error"]["code"], "TOTP_REQUIRED")

        # Login with valid 6-digit TOTP succeeds
        ok_totp = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": staff.email,
                "password": "StaffPass@2026!",
                "totp_code": generate_current_totp_code(secret),
                "device_fingerprint": "fp_staff_2fa",
            }),
            content_type="application/json",
        )
        self.assertEqual(ok_totp.status_code, 200)

    def test_07_arq_cleanup_pruning_and_admin_user_list_performance(self):
        import uuid
        from datetime import datetime, timezone, timedelta
        from apps.core_platform.tokens import sign_payload
        from apps.users_auth.services import cleanup_expired_auth_records

        now = datetime.now(timezone.utc)
        old_ts = now - timedelta(days=15)

        stale_sess = UserSession.objects.create(
            user=self.user,
            refresh_token_hash="stale_" + uuid.uuid4().hex[:32],
            ip_address="127.0.0.1",
            expires_at=old_ts,
            is_revoked=True,
        )
        active_sess = UserSession.objects.create(
            user=self.user,
            refresh_token_hash="live_" + uuid.uuid4().hex[:32],
            ip_address="127.0.0.1",
            expires_at=now + timedelta(days=10),
            is_revoked=False,
        )
        stale_otp = OTPVerification.objects.create(
            email="old@example.com",
            otp_code_hash="0" * 64,
            otp_purpose="LOGIN",
            expires_at=old_ts,
            is_consumed=True,
            ip_address="127.0.0.1",
        )
        OTPVerification.objects.filter(id=stale_otp.id).update(created_at=old_ts)
        UserSession.objects.filter(id=stale_sess.id).update(created_at=old_ts)

        prune = cleanup_expired_auth_records()
        self.assertGreaterEqual(prune["deleted_sessions"], 1)
        self.assertGreaterEqual(prune["deleted_otps"], 1)
        self.assertTrue(UserSession.objects.filter(id=active_sess.id).exists())

        # Admin list users endpoint works cleanly with aggregated counts
        admin = User.objects.create_superuser(
            email="super_admin_phased@porasuna.com",
            password="AdminPass@2026!",
            first_name="Admin",
        )
        admin_tok = sign_payload({"sub": str(admin.id), "roles": ["SUPERADMIN"], "ver": 0}, "access", expires_in=300)
        res = self.client.get(
            "/api/v1/admin/users?page_size=20",
            HTTP_AUTHORIZATION=f"Bearer {admin_tok}",
        )
        self.assertEqual(res.status_code, 200)
        payload = res.json()["data"]
        self.assertGreaterEqual(len(payload["users"]), 2)
        self.assertIn("active_sessions_count", payload["users"][0])
        self.assertIn("devices_count", payload["users"][0])


class PhaseCSecurityAuditHardeningTests(TestCase):
    """Phase C regression checks: superuser escalation guards, RBAC capabilities, & user_ver cache key."""

    def setUp(self):
        cache.clear()
        self.client = Client()
        Role.objects.get_or_create(id="SUPER_ADMIN", defaults={"name": "Super Admin", "is_system_role": True})
        Role.objects.get_or_create(id="ADMIN", defaults={"name": "Admin", "is_system_role": True})
        Role.objects.get_or_create(id="SUPPORT", defaults={"name": "Support", "is_system_role": True})

        self.superadmin = User.objects.create_superuser(
            email="sec_audit_super@porasuna.com",
            phone="+8801711110001",
            password="SuperPass@2026!",
            first_name="Super",
        )
        UserRole.objects.create(user=self.superadmin, role_id="SUPER_ADMIN")

        self.admin = User.objects.create_user(
            email="sec_audit_admin@porasuna.com",
            phone="+8801711110002",
            password="AdminPass@2026!",
            first_name="Admin",
            is_staff=True,
        )
        UserRole.objects.create(user=self.admin, role_id="ADMIN")

        self.support = User.objects.create_user(
            email="sec_audit_support@porasuna.com",
            phone="+8801711110003",
            password="SuppPass@2026!",
            first_name="Support",
            is_staff=True,
        )
        UserRole.objects.create(user=self.support, role_id="SUPPORT")

        self.student = User.objects.create_user(
            email="sec_audit_student@porasuna.com",
            phone="+8801711110004",
            password="StudentPass@2026!",
            first_name="Student",
        )

    def test_privilege_escalation_blocks_non_superuser_mutations_and_role_cloning(self):
        # 1. ADMIN cannot patch superuser password/email/groups or clone SUPER_ADMIN
        self.client.force_login(self.admin)
        res_patch_super = self.client.patch(
            f"/api/v1/admin/users/{self.superadmin.id}",
            data=json.dumps({"password": "Hijacked@2026!", "email": "pwned@porasuna.com"}),
            content_type="application/json",
        )
        self.assertEqual(res_patch_super.status_code, 403)
        self.superadmin.refresh_from_db()
        self.assertTrue(self.superadmin.check_password("SuperPass@2026!"))

        res_create_perm = self.client.post(
            "/api/v1/admin/users",
            data=json.dumps({"email": "new@porasuna.com", "password": "UserPass@2026!", "user_permission_ids": [1]}),
            content_type="application/json",
        )
        self.assertEqual(res_create_perm.status_code, 403)

        # ADMIN does not hold roles.assign_and_manage -> blocked from role cloning
        res_clone = self.client.post(
            "/api/v1/admin/roles/SUPER_ADMIN/clone",
            data=json.dumps({"id": "SHADOW_SUPER", "name": "Shadow Super"}),
            content_type="application/json",
        )
        self.assertEqual(res_clone.status_code, 403)

        # 2. SUPPORT cannot access OTP logs, system OTP settings, or role management
        self.client.force_login(self.support)
        self.assertEqual(self.client.get("/api/v1/admin/otp/logs").status_code, 403)
        self.assertEqual(
            self.client.post(
                "/api/v1/admin/otp/settings",
                data=json.dumps({"otp_enabled": False}),
                content_type="application/json",
            ).status_code,
            403,
        )
        self.assertEqual(self.client.delete(f"/api/v1/admin/users/{self.student.id}").status_code, 403)

    def test_change_password_invalidates_cached_user_ver_immediately(self):
        login_res = AuthService.login(
            identifier=self.student.email,
            password="StudentPass@2026!",
            fingerprint="fp_audit_pw_change",
        )
        old_access = login_res["access_token"]
        # Prime user_ver cache and hit /auth/me
        me_before = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {old_access}")
        self.assertEqual(me_before.status_code, 200)

        # Change password -> user_ver cache key updated -> old_access immediately rejected
        AuthService.change_password(
            user=self.student,
            current_password="StudentPass@2026!",
            new_password="NewStudentPass@2026!",
            confirm_password="NewStudentPass@2026!",
        )
        me_after = self.client.get("/api/v1/auth/me", HTTP_AUTHORIZATION=f"Bearer {old_access}")
        self.assertEqual(me_after.status_code, 401)


class MobileDeviceNameHeaderReadinessTestCase(TestCase):
    """Phase 1 Mobile Readiness: Verify X-Device-Name header handling & Web fallback compatibility."""

    def setUp(self):
        cache.clear()
        self.client = Client()
        Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "Customer", "is_system_role": True})
        self.student = User.objects.create_user(
            email="mobile_dev_hdr@porasuna.com",
            phone="+8801711110099",
            password="MobilePass@2026!",
            first_name="Mobile",
        )
        UserRole.objects.create(user=self.student, role_id="CUSTOMER")

    def test_login_honors_x_device_name_header_and_preserves_web_fallback(self):
        fp_mobile = "fp_mobile_hdr_" + ("a" * 50)
        res_mobile = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.student.email,
                "password": "MobilePass@2026!",
                "device_fingerprint": fp_mobile,
                "device_type": "ANDROID",
            }),
            content_type="application/json",
            HTTP_X_DEVICE_NAME="Pixel 8 Pro (Android 15)",
            HTTP_USER_AGENT="Dart/3.6 (dart:io)",
        )
        self.assertEqual(res_mobile.status_code, 200, res_mobile.content)
        dev_mobile = UserDevice.objects.get(user=self.student, device_fingerprint=fp_mobile)
        self.assertEqual(dev_mobile.device_name, "Pixel 8 Pro (Android 15)")
        self.assertEqual(dev_mobile.device_type, "ANDROID")

        # Web fallback without X-Device-Name or body device_name preserves Desktop/Mobile Browser detection
        fp_web = "fp_web_fallback_" + ("b" * 48)
        res_web = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": self.student.email,
                "password": "MobilePass@2026!",
                "device_fingerprint": fp_web,
                "device_type": "WEB",
            }),
            content_type="application/json",
            HTTP_USER_AGENT="Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        )
        self.assertEqual(res_web.status_code, 200, res_web.content)
        dev_web = UserDevice.objects.get(user=self.student, device_fingerprint=fp_web)
        self.assertEqual(dev_web.device_name, "Web Browser (Desktop)")

    def test_get_client_device_name_clamps_to_128_chars_and_handles_blank(self):
        from types import SimpleNamespace
        from apps.users_auth.routers.shared import get_client_device_name

        long_name = "X" * 200
        req_long = SimpleNamespace(
            headers={"X-Device-Name": f"  {long_name}  "},
            META={"HTTP_USER_AGENT": "Dart/3.6"},
        )
        resolved = get_client_device_name(req_long)
        self.assertEqual(len(resolved), 128)

        req_blank = SimpleNamespace(
            headers={"X-Device-Name": "   "},
            META={"HTTP_USER_AGENT": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)"},
        )
        self.assertEqual(get_client_device_name(req_blank), "Mobile Browser")


class Phase2MobileAuthEnhancementsTestCase(TestCase):
    def setUp(self):
        self.client = Client()
        Role.objects.get_or_create(id="CUSTOMER", defaults={"name": "Customer"})
        self.student = User.objects.create_user(
            email="phase2_student@porasuna.com",
            phone="+8801711223344",
            password="StrongPassword123!",
            first_name="Rafiq",
            last_name="Ahmed",
        )
        UserRole.objects.get_or_create(user=self.student, role_id="CUSTOMER")

    def test_patch_me_updates_profile_creates_audit_log_and_validates(self):
        fp = "c" * 64
        login_res = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": "phase2_student@porasuna.com",
                "password": "StrongPassword123!",
                "device_fingerprint": fp,
                "device_type": "ANDROID",
            }),
            content_type="application/json",
            HTTP_X_DEVICE_NAME="OnePlus 12 (Android 15)",
        )
        self.assertEqual(login_res.status_code, 200)
        access_tok = login_res.json()["data"]["access_token"]

        # Empty first_name rejected with 422
        bad_res = self.client.patch(
            "/api/v1/auth/me",
            data=json.dumps({"first_name": "   "}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {access_tok}",
        )
        self.assertEqual(bad_res.status_code, 422)

        # Valid update persists fields & records AuditLog
        ok_res = self.client.patch(
            "/api/v1/auth/me",
            data=json.dumps({
                "first_name": "  Tanvir ",
                "last_name": " Hasan ",
                "curriculum_type": "english_version",
                "grade_level": "admission",
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {access_tok}",
        )
        self.assertEqual(ok_res.status_code, 200, ok_res.content)
        data = ok_res.json()["data"]
        self.assertEqual(data["first_name"], "Tanvir")
        self.assertEqual(data["last_name"], "Hasan")
        self.assertEqual(data["curriculum_type"], "ENGLISH_VERSION")
        self.assertEqual(data["grade_level"], "ADMISSION")

        from apps.core_platform.models import AuditLog
        self.assertTrue(
            AuditLog.objects.filter(
                actor_user=self.student,
                action="PROFILE_UPDATE",
                resource_id=str(self.student.id),
            ).exists()
        )

    def test_cross_platform_web_plus_mobile_device_lock_and_swap_with_device_type(self):
        fp_web = "1" * 64
        fp_android = "2" * 64
        fp_desktop = "4" * 64
        fp_ios = "3" * 64

        res_web = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": "phase2_student@porasuna.com",
                "password": "StrongPassword123!",
                "device_fingerprint": fp_web,
                "device_type": "WEB",
            }),
            content_type="application/json",
        )
        self.assertEqual(res_web.status_code, 200)
        web_access = res_web.json()["data"]["access_token"]
        web_dev_id = res_web.json()["data"]["device_id"]

        res_android = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": "phase2_student@porasuna.com",
                "password": "StrongPassword123!",
                "device_fingerprint": fp_android,
                "device_type": "ANDROID",
            }),
            content_type="application/json",
            HTTP_X_DEVICE_NAME="Pixel 8 (Android 15)",
        )
        self.assertEqual(res_android.status_code, 200)
        android_dev_id = res_android.json()["data"]["device_id"]

        # 3rd login succeeds under the new backend default 3-device lock
        res_desktop = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": "phase2_student@porasuna.com",
                "password": "StrongPassword123!",
                "device_fingerprint": fp_desktop,
                "device_type": "WEB",
            }),
            content_type="application/json",
            HTTP_X_DEVICE_NAME="Chrome on Laptop",
        )
        self.assertEqual(res_desktop.status_code, 200)

        # Verify distinct slots & device types in DB
        self.assertEqual(UserDevice.objects.get(id=web_dev_id).device_type, "WEB")
        self.assertEqual(UserDevice.objects.get(id=android_dev_id).device_type, "ANDROID")

        # 4th login (iOS) triggers 409 DEVICE_LIMIT_EXCEEDED with max_devices=3
        res_ios_409 = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": "phase2_student@porasuna.com",
                "password": "StrongPassword123!",
                "device_fingerprint": fp_ios,
                "device_type": "IOS",
            }),
            content_type="application/json",
            HTTP_X_DEVICE_NAME="iPhone 15 (iOS 18)",
        )
        self.assertEqual(res_ios_409.status_code, 409)
        body_409 = res_ios_409.json()
        self.assertEqual(body_409["error"]["code"], "DEVICE_LIMIT_EXCEEDED")
        self.assertEqual(body_409["error"]["details"]["max_devices"], 3)
        pending_token = body_409["error"]["details"]["pending_login_token"]

        # Swap out Web slot cleanly with explicit device_type="IOS"
        swap_res = self.client.post(
            "/api/v1/auth/device-challenge/swap",
            data=json.dumps({
                "pending_login_token": pending_token,
                "device_id_to_replace": web_dev_id,
                "device_fingerprint": fp_ios,
                "device_name": "iPhone 15 (iOS 18)",
                "device_type": "IOS",
            }),
            content_type="application/json",
        )
        self.assertEqual(swap_res.status_code, 200, swap_res.content)
        swap_data = swap_res.json()["data"]
        self.assertEqual(swap_data["active_slot"], 1)
        new_ios_dev = UserDevice.objects.get(id=swap_data["new_device_id"])
        self.assertEqual(new_ios_dev.device_type, "IOS")
        self.assertEqual(new_ios_dev.device_name, "iPhone 15 (iOS 18)")

        # Old evicted Web token can no longer access /auth/me
        me_evicted = self.client.get(
            "/api/v1/auth/me",
            HTTP_AUTHORIZATION=f"Bearer {web_access}",
        )
        self.assertEqual(me_evicted.status_code, 401)

    def test_google_multi_client_id_allowlist_and_social_config(self):
        from unittest.mock import patch
        from django.test import override_settings

        class _FakeResp:
            def __init__(self, payload: dict):
                self._raw = json.dumps(payload).encode("utf-8")

            def read(self):
                return self._raw

            def __enter__(self):
                return self

            def __exit__(self, exc_type, exc, tb):
                return False

        multi_ids = "web-id.apps.googleusercontent.com, ios-id.apps.googleusercontent.com , android-id.apps.googleusercontent.com"
        with override_settings(GOOGLE_OAUTH_CLIENT_ID=multi_ids):
            cfg_res = self.client.get("/api/v1/auth/social/config")
            self.assertEqual(cfg_res.status_code, 200)
            cfg = cfg_res.json()["data"]
            self.assertEqual(cfg["google_client_id"], "web-id.apps.googleusercontent.com")
            self.assertEqual(
                cfg["google_client_ids"],
                [
                    "web-id.apps.googleusercontent.com",
                    "ios-id.apps.googleusercontent.com",
                    "android-id.apps.googleusercontent.com",
                ],
            )

            # Accept iOS client ID from allowlist
            with patch(
                "urllib.request.urlopen",
                return_value=_FakeResp({
                    "aud": "ios-id.apps.googleusercontent.com",
                    "email": "phase2_student@porasuna.com",
                    "email_verified": "true",
                    "given_name": "Rafiq",
                    "family_name": "Ahmed",
                }),
            ):
                ok_social = self.client.post(
                    "/api/v1/auth/social/login",
                    data=json.dumps({
                        "provider": "google",
                        "token": "fake_ios_id_token",
                        "device_fingerprint": "4" * 64,
                        "device_type": "IOS",
                    }),
                    content_type="application/json",
                )
                self.assertEqual(ok_social.status_code, 200, ok_social.content)

            # Reject unknown client ID
            with patch(
                "urllib.request.urlopen",
                return_value=_FakeResp({
                    "aud": "evil-client.apps.googleusercontent.com",
                    "email": "phase2_student@porasuna.com",
                    "email_verified": "true",
                }),
            ):
                bad_social = self.client.post(
                    "/api/v1/auth/social/login",
                    data=json.dumps({
                        "provider": "google",
                        "token": "evil_token",
                        "device_fingerprint": "4" * 64,
                        "device_type": "IOS",
                    }),
                    content_type="application/json",
                )
                self.assertEqual(bad_social.status_code, 401)


class P0AuditRegressionTestCase(TestCase):
    """Regression tests covering P0 mobile/web parity audit fixes."""

    def setUp(self):
        self.client = Client()
        self.fp = "a" * 64
        self.student = User.objects.create_user(
            email="delete_me@porasuna.com",
            phone="+8801711223399",
            first_name="Delete",
            last_name="Student",
            password="StrongPassword123!",
        )
        self.staff = User.objects.create_user(
            email="staff_keep@porasuna.com",
            first_name="Staff",
            password="StrongPassword123!",
            is_staff=True,
        )

    def _login(self, email: str) -> str:
        res = self.client.post(
            "/api/v1/auth/login",
            data=json.dumps({
                "identifier": email,
                "password": "StrongPassword123!",
                "device_fingerprint": self.fp,
                "device_type": "ANDROID",
            }),
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()["data"]["access_token"]

    def test_delete_own_account_lifecycle(self):
        from apps.core_platform.models import PushDeviceToken

        student_tok = self._login("delete_me@porasuna.com")
        staff_tok = self._login("staff_keep@porasuna.com")

        # Register push token for student
        self.client.post(
            "/api/v1/notifications/push-tokens",
            data=json.dumps({
                "fcm_token": "fcm_delete_test_token_123456",
                "platform": "ANDROID",
            }),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {student_tok}",
            HTTP_X_DEVICE_FINGERPRINT=self.fp,
        )

        # Missing fingerprint on DELETE /notifications/push-tokens must fail 400
        bad_del_push = self.client.delete(
            "/api/v1/notifications/push-tokens",
            HTTP_AUTHORIZATION=f"Bearer {student_tok}",
        )
        self.assertEqual(bad_del_push.status_code, 400)
        self.assertEqual(bad_del_push.json()["error"]["code"], "DEVICE_FINGERPRINT_REQUIRED")

        # Staff account self-deletion blocked
        staff_res = self.client.delete(
            "/api/v1/auth/me",
            data=json.dumps({"password": "StrongPassword123!"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {staff_tok}",
        )
        self.assertEqual(staff_res.status_code, 403)

        # Wrong password rejected
        bad_pw_res = self.client.delete(
            "/api/v1/auth/me",
            data=json.dumps({"password": "WrongPassword999!"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {student_tok}",
        )
        self.assertEqual(bad_pw_res.status_code, 401)

        # Valid deletion anonymizes PII & revokes session/device/push tokens
        ok_res = self.client.delete(
            "/api/v1/auth/me",
            data=json.dumps({"password": "StrongPassword123!", "reason": "testing"}),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {student_tok}",
        )
        self.assertEqual(ok_res.status_code, 200, ok_res.content)
        self.assertTrue(ok_res.json()["data"]["deleted"])

        self.student.refresh_from_db()
        self.assertFalse(self.student.is_active)
        self.assertIsNone(self.student.email)
        self.assertIsNone(self.student.phone)
        self.assertEqual(self.student.first_name, "Deleted")
        self.assertFalse(PushDeviceToken.objects.filter(user=self.student, is_active=True).exists())
        self.assertFalse(UserDevice.objects.filter(user=self.student, is_active=True).exists())

        # Former JWT is immediately invalid
        me_after = self.client.get(
            "/api/v1/auth/me",
            HTTP_AUTHORIZATION=f"Bearer {student_tok}",
        )
        self.assertEqual(me_after.status_code, 401)

    def test_bkash_create_payment_strips_orm_instance(self):
        from decimal import Decimal
        from unittest.mock import patch
        from apps.commerce.models import Order

        tok = self._login("delete_me@porasuna.com")
        order = Order.objects.create(
            user=self.student,
            order_number="ORD-BK-TEST-99",
            subtotal_amount=Decimal("200.00"),
            discount_amount=Decimal("0.00"),
            payable_amount=Decimal("200.00"),
            order_status="PENDING",
        )
        fake_res = {
            "payment": object(),
            "payment_id": "BK_TEST_999",
            "bkash_redirect_url": "https://tokenized.pay.bka.sh/v1/checkout/BK_TEST_999",
            "order_number": order.order_number,
            "payable_amount": "200.00",
        }
        with patch("apps.commerce.api.is_payment_gateway_enabled", return_value=True), \
             patch("apps.commerce.api.BKashPaymentGateway.create_payment", return_value=fake_res):
            res = self.client.post(
                "/api/v1/checkout/bkash/create-payment",
                data=json.dumps({"order_id": str(order.id)}),
                content_type="application/json",
                HTTP_AUTHORIZATION=f"Bearer {tok}",
                HTTP_IDEMPOTENCY_KEY="bk-regression-key-1",
            )
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()["data"]
        self.assertNotIn("payment", data)
        self.assertEqual(data["payment_id"], "BK_TEST_999")
        self.assertEqual(data["order_id"], str(order.id))











