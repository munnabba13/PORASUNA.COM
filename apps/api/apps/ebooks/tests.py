# -*- coding: utf-8 -*-
"""
apps/ebooks/tests.py
Comprehensive Test Suite for Phase 2:
Dual Storage Engine (Server Storage & Google Drive) and Secure Streaming Chunk Service.
"""

import io
import os
import re
import uuid
import time
from decimal import Decimal
from datetime import timedelta
from django.test import TestCase, Client, override_settings
from django.core.cache import cache
from django.utils import timezone
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.users_auth.models import User, Role, UserRole
from apps.ebooks.models import (
    EBookCategory, EBookAuthor, EBook, EBookFile,
    StorageConnection, BookEntitlement, EBookCombo, ReadingProgress,
    EBookBookmark, EBookStudyNote, DailyReadingActivity,
)
from apps.commerce.models import Order
from apps.core_platform.storage import (
    ServerStorageProvider, GoogleDriveStorageProvider,
    get_storage_provider, reset_storage_singletons
)
from apps.core_platform.tokens import sign_payload


SAMPLE_PDF_BYTES = (
    b"%PDF-1.4\n"
    b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
    b"2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n"
    b"3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n"
    b"4 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n"
    b"xref\n0 5\n0000000000 65535 f \n"
    b"trailer\n<< /Root 1 0 R >>\n%%EOF"
)


class DualStorageEngineTestCase(TestCase):
    """Tests the Dual Storage Providers (Server Local & Google Drive)."""

    def setUp(self):
        cache.clear()
        reset_storage_singletons()

    def test_server_storage_upload_and_stream(self):
        provider = ServerStorageProvider()
        bio = io.BytesIO(SAMPLE_PDF_BYTES)
        result = provider.upload_file(bio, "test_book.pdf")

        self.assertIn("storage_file_id", result)
        self.assertEqual(result["size_bytes"], len(SAMPLE_PDF_BYTES))
        self.assertTrue(len(result["sha256"]) == 64)

        file_id = result["storage_file_id"]
        # Verify streaming
        chunks = list(provider.download_stream(file_id))
        downloaded_bytes = b"".join(chunks)
        self.assertEqual(downloaded_bytes, SAMPLE_PDF_BYTES)

        # Verify health check
        health = provider.check_health()
        self.assertEqual(health["status"], "HEALTHY")
        self.assertIn("latency_ms", health)

        # Verify deletion
        deleted = provider.delete_file(file_id)
        self.assertTrue(deleted)
        with self.assertRaises(FileNotFoundError):
            list(provider.download_stream(file_id))

    def test_server_storage_path_traversal_protection(self):
        provider = ServerStorageProvider()
        with self.assertRaises(ValueError):
            list(provider.download_stream("../../etc/passwd"))

    def test_google_drive_storage_upload_and_stream(self):
        provider = GoogleDriveStorageProvider()
        bio = io.BytesIO(SAMPLE_PDF_BYTES)
        result = provider.upload_file(bio, "sample_gdrive.pdf")

        self.assertIn("storage_file_id", result)
        self.assertEqual(result["size_bytes"], len(SAMPLE_PDF_BYTES))

        file_id = result["storage_file_id"]
        chunks = list(provider.download_stream(file_id))
        downloaded = b"".join(chunks)
        self.assertEqual(downloaded, SAMPLE_PDF_BYTES)

        health = provider.check_health()
        self.assertIn(health["status"], ["HEALTHY", "WARNING"])

    def test_storage_factory_singletons(self):
        prov1 = get_storage_provider("server_local")
        prov2 = get_storage_provider("server_storage")
        self.assertIs(prov1, prov2)

        gprov1 = get_storage_provider("google_drive")
        gprov2 = get_storage_provider("gdrive")
        self.assertIs(gprov1, gprov2)

        with self.assertRaises(ValueError):
            get_storage_provider("unsupported_cloud_xyz")


class EBookAPIEndpointsTestCase(TestCase):
    """Tests the E-Book Catalog, Upload, Connections, Read-Token, and Streaming APIs."""

    def setUp(self):
        cache.clear()
        reset_storage_singletons()
        self.client = Client()

        # Create Admin
        self.admin = User.objects.create_user(
            email="admin_storage@porasuna.com",
            phone="+8801799999991",
            password="AdminPassword@123",
            first_name="Storage",
            last_name="Admin",
            is_staff=True,
            is_superuser=True,
        )

        # Create Customer
        self.customer = User.objects.create_user(
            email="reader_customer@porasuna.com",
            phone="+8801799999992",
            password="CustomerPassword@123",
            first_name="Ebook",
            last_name="Reader",
            is_staff=False,
        )

        # Another unentitled customer
        self.unentitled_customer = User.objects.create_user(
            email="unentitled@porasuna.com",
            phone="+8801799999993",
            password="CustomerPassword@123",
            first_name="Unentitled",
            last_name="User",
            is_staff=False,
        )

        # Category & Author
        self.cat = EBookCategory.objects.create(name="সায়েন্স", slug="science-test")
        self.author = EBookAuthor.objects.create(name="লেখক টেস্ট", slug="author-test")

        # EBook
        self.ebook = EBook.objects.create(
            title="কম্পিউটার বিজ্ঞান পরিচিতি",
            slug="computer-science-intro",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("400.00"),
            sale_price=Decimal("320.00"),
            total_pages=150,
            status="PUBLISHED",
            storage_provider="server_local",
        )

        # Storage Connection
        self.storage_conn = StorageConnection.objects.create(
            id="test_server_local",
            provider="server_local",
            base_path_or_folder_id="/data/ebook_storage/vault",
            is_active=True,
            health_status="HEALTHY",
        )

        # Entitlement for customer
        self.order = Order.objects.create(
            order_number=f"ORD-{uuid.uuid4().hex[:12].upper()}",
            user=self.customer,
            subtotal_amount=Decimal("400.00"),
            discount_amount=Decimal("80.00"),
            payable_amount=Decimal("320.00"),
            order_status="COMPLETED",
        )
        self.entitlement = BookEntitlement.objects.create(
            user=self.customer,
            ebook=self.ebook,
            order=self.order,
            status="ACTIVE",
        )

        # Upload a real file for the ebook
        provider = ServerStorageProvider()
        bio = io.BytesIO(SAMPLE_PDF_BYTES)
        upload_res = provider.upload_file(bio, "cs_intro.pdf")
        self.ebook_file = EBookFile.objects.create(
            ebook=self.ebook,
            storage_provider="server_local",
            file_path_or_id=upload_res["storage_file_id"],
            file_size_bytes=upload_res["size_bytes"],
            sha256_hash=upload_res["sha256"],
            is_sample=False,
        )

    def test_storefront_catalog_endpoints(self):
        resp = self.client.get("/api/v1/categories")
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.json()["success"])

        resp = self.client.get("/api/v1/authors")
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.json()["success"])

        resp = self.client.get("/api/v1/ebooks")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertTrue(len(data) >= 1)

        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["data"]["title"], self.ebook.title)

    def test_admin_upload_pdf_server_storage(self):
        self.client.force_login(self.admin)
        uploaded = SimpleUploadedFile("physics.pdf", SAMPLE_PDF_BYTES, content_type="application/pdf")

        resp = self.client.post(
            f"/api/v1/admin/ebooks/{self.ebook.id}/upload",
            {"file": uploaded, "storage_provider": "server_local", "is_sample": False}
        )
        self.assertEqual(resp.status_code, 201)
        res_data = resp.json()
        self.assertTrue(res_data["success"])
        self.assertEqual(res_data["data"]["storage_provider"], "server_local")
        self.assertEqual(res_data["data"]["total_pages"], 2)

        # Verify DB update
        self.ebook.refresh_from_db()
        self.assertEqual(self.ebook.total_pages, 2)
        self.assertEqual(self.ebook.storage_provider, "server_local")

    def test_admin_upload_non_pdf_fails(self):
        self.client.force_login(self.admin)
        uploaded = SimpleUploadedFile("malicious.exe", b"MZ\x90\x00not a pdf", content_type="application/x-dosexec")

        resp = self.client.post(
            f"/api/v1/admin/ebooks/{self.ebook.id}/upload",
            {"file": uploaded, "storage_provider": "server_local"}
        )
        self.assertEqual(resp.status_code, 422)

    def test_upload_non_staff_forbidden(self):
        self.client.force_login(self.customer)
        uploaded = SimpleUploadedFile("book.pdf", SAMPLE_PDF_BYTES, content_type="application/pdf")
        resp = self.client.post(
            f"/api/v1/admin/ebooks/{self.ebook.id}/upload",
            {"file": uploaded}
        )
        self.assertEqual(resp.status_code, 403)

    def test_admin_storage_connections_and_test(self):
        self.client.force_login(self.admin)
        resp = self.client.get("/api/v1/admin/storage/connections")
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.json()["success"])

        resp = self.client.post("/api/v1/admin/storage/connections/test")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("server_local", resp.json()["data"])
        self.assertIn("google_drive", resp.json()["data"])

    def test_read_token_entitlement_required(self):
        # 1. Unauthenticated -> 401
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-token")
        self.assertEqual(resp.status_code, 401)

        # 2. Customer without entitlement -> 403 Forbidden
        self.client.force_login(self.unentitled_customer)
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-token")
        self.assertEqual(resp.status_code, 403)

        # 3. Entitled Customer -> 200 OK with 15-min token
        self.client.force_login(self.customer)
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-token")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertTrue(body["success"])
        token = body["data"]["stream_token"]
        self.assertTrue(len(token) > 20)
        self.assertIn("stream_url", body["data"])

    def test_read_stream_valid_token(self):
        # Generate valid token
        self.client.force_login(self.customer)
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-token")
        token = resp.json()["data"]["stream_token"]

        # Call read-stream
        stream_resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-stream?token={token}")
        self.assertEqual(stream_resp.status_code, 200)
        self.assertEqual(stream_resp["Content-Type"], "application/pdf")
        self.assertIn("inline", stream_resp["Content-Disposition"])
        self.assertIn("private", stream_resp["Cache-Control"])
        self.assertIn("no-store", stream_resp["Cache-Control"])

        # Collect streamed bytes
        streamed_content = b"".join(stream_resp.streaming_content)
        self.assertEqual(streamed_content, SAMPLE_PDF_BYTES)

    def test_read_stream_invalid_or_missing_token_returns_403(self):
        # 1. Missing token
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-stream")
        self.assertEqual(resp.status_code, 403)

        # 2. Tampered token
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-stream?token=invalid.tampered.token")
        self.assertEqual(resp.status_code, 403)

        # 3. Expired token (expires_in = -10)
        expired_payload = {
            "user_id": str(self.customer.id),
            "ebook_id": str(self.ebook.id),
            "device_fingerprint": "test_fp"
        }
        expired_token = sign_payload(expired_payload, token_type="reader_stream", expires_in=-10)
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-stream?token={expired_token}")
        self.assertEqual(resp.status_code, 403)

        # 4. Token for another ebook
        other_ebook_id = uuid.uuid4()
        mismatch_payload = {
            "user_id": str(self.customer.id),
            "ebook_id": str(other_ebook_id),
            "device_fingerprint": "test_fp"
        }
        mismatch_token = sign_payload(mismatch_payload, token_type="reader_stream", expires_in=900)
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-stream?token={mismatch_token}")
        self.assertEqual(resp.status_code, 403)

    def test_read_token_rejects_admin_preview_and_referer_bypass(self):
        # 1. Unauthenticated with admin_preview=true must be rejected (401)
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-token?admin_preview=true")
        self.assertEqual(resp.status_code, 401)

        # 2. Unauthenticated with X-Admin-Preview + /dashboard Referer must be rejected (401)
        resp = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token",
            HTTP_X_ADMIN_PREVIEW="true",
            HTTP_REFERER="http://localhost:3000/dashboard/ebooks/files",
        )
        self.assertEqual(resp.status_code, 401)

        # 3. Even when DEBUG=True, unauthenticated preview bypass must be rejected (401)
        with override_settings(DEBUG=True):
            resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-token?admin_preview=true")
            self.assertEqual(resp.status_code, 401)

        # 4. Access token passed in URL query parameter must be rejected (401)
        admin_jwt = sign_payload({"sub": str(self.admin.id), "ver": 0}, token_type="access", expires_in=900)
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-token?token={admin_jwt}")
        self.assertEqual(resp.status_code, 401)

        # 5. Unentitled customer sending admin_preview=true must remain forbidden (403)
        self.client.force_login(self.unentitled_customer)
        resp = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token?admin_preview=true",
            HTTP_X_ADMIN_PREVIEW="true",
        )
        self.assertEqual(resp.status_code, 403)

    def test_read_stream_enforces_device_fingerprint_binding(self):
        self.client.force_login(self.customer)
        fp_legit = "fp_legit_device_hash_1234567890"
        fp_stolen = "fp_attacker_device_hash_0987654321"

        token_resp = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token",
            HTTP_X_DEVICE_FINGERPRINT=fp_legit,
        )
        self.assertEqual(token_resp.status_code, 200)
        token = token_resp.json()["data"]["stream_token"]

        # 1. Missing X-Device-Fingerprint on replay -> 403 Forbidden
        resp_missing = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/read-stream?token={token}")
        self.assertEqual(resp_missing.status_code, 403)

        # 2. Mismatched X-Device-Fingerprint -> 403 Forbidden
        resp_mismatch = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-stream?token={token}",
            HTTP_X_DEVICE_FINGERPRINT=fp_stolen,
        )
        self.assertEqual(resp_mismatch.status_code, 403)

        # 3. Matching X-Device-Fingerprint -> 200 OK
        resp_valid = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-stream?token={token}",
            HTTP_X_DEVICE_FINGERPRINT=fp_legit,
        )
        self.assertEqual(resp_valid.status_code, 200)
        self.assertEqual(b"".join(resp_valid.streaming_content), SAMPLE_PDF_BYTES)

    def test_read_token_and_stream_distinguish_sample_vs_full_file(self):
        provider = ServerStorageProvider()
        sample_html = b"<!DOCTYPE html><html><body><h1>Sample Only Preview</h1></body></html>"
        up_sample = provider.upload_file(io.BytesIO(sample_html), "sample_only.html")
        sample_file = EBookFile.objects.create(
            ebook=self.ebook,
            storage_provider="server_local",
            file_path_or_id=up_sample["storage_file_id"],
            file_format="html",
            file_size_bytes=up_sample["size_bytes"],
            sha256_hash=up_sample["sha256"],
            is_sample=True,
        )

        # 1. Details endpoint reflects HTML format when sample file_id is requested
        detail_sample = self.client.get(f"/api/v1/ebooks/{self.ebook.id}?file_id={sample_file.id}")
        self.assertEqual(detail_sample.status_code, 200)
        self.assertEqual(detail_sample.json()["data"]["file_format"], "html")
        self.assertTrue(detail_sample.json()["data"]["is_sample"])

        # 2. Admin obtains stream token specifically for sample file_id
        self.client.force_login(self.admin)
        fp = "fp_admin_sample_test"
        tok_resp = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token?file_id={sample_file.id}",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        )
        self.assertEqual(tok_resp.status_code, 200)
        tok_data = tok_resp.json()["data"]
        self.assertEqual(tok_data["file_format"], "html")
        self.assertTrue(tok_data["is_sample"])
        self.assertEqual(tok_data["file_id"], str(sample_file.id))

        # 3. Streaming with that token delivers sample_html, NOT the PDF full book
        stream_resp = self.client.get(tok_data["stream_url"], HTTP_X_DEVICE_FINGERPRINT=fp)
        self.assertEqual(stream_resp.status_code, 200)
        self.assertIn("text/html", stream_resp["Content-Type"])
        self.assertEqual(b"".join(stream_resp.streaming_content), sample_html)

    def test_admin_link_file_computes_real_size_sha_and_pages(self):
        self.client.force_login(self.admin)
        gdrive = GoogleDriveStorageProvider()
        html_payload = b"<!DOCTYPE html><html><body><h1>Ch1</h1><h2>Ch2</h2><p>" + b"x" * 1500 + b"</p></body></html>"
        up_res = gdrive.upload_file(io.BytesIO(html_payload), "linked_book.html")

        link_resp = self.client.post(
            "/api/v1/admin/files/link",
            data={
                "ebook_id": str(self.ebook.id),
                "storage_provider": "google_drive",
                "file_path_or_id": up_res["storage_file_id"],
                "file_format": "auto",
                "is_sample": False,
            },
            content_type="application/json",
        )
        self.assertEqual(link_resp.status_code, 200)
        link_data = link_resp.json()["data"]
        self.assertEqual(link_data["file_format"], "html")
        self.assertEqual(link_data["file_size_bytes"], len(html_payload))
        self.assertEqual(link_data["sha256_hash"], up_res["sha256"])
        self.assertGreaterEqual(link_data["total_pages"], 2)

        # Simulate legacy 0 B record and confirm GET /admin/files self-heals size from cached disk
        EBookFile.objects.filter(id=link_data["id"]).update(file_size_bytes=0, sha256_hash="")
        list_resp = self.client.get("/api/v1/admin/files")
        self.assertEqual(list_resp.status_code, 200)
        matched = [f for f in list_resp.json()["data"]["files"] if f["id"] == link_data["id"]][0]
        self.assertEqual(matched["file_size_bytes"], len(html_payload))
        self.assertNotEqual(matched["file_size_formatted"], "0 B")

    def test_download_permission_and_reader_identity_watermark(self):
        self.client.force_login(self.customer)
        fp = "fp_dl_test"

        # 1. Book not downloadable & entitlement download disallowed -> download=true returns 403
        tok_resp = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        )
        self.assertEqual(tok_resp.status_code, 200)
        tdata = tok_resp.json()["data"]
        self.assertFalse(tdata["is_downloadable"])
        self.assertIn("Ebook Reader", tdata["reader_identity"])

        dl_denied = self.client.get(f"{tdata['stream_url']}&download=true", HTTP_X_DEVICE_FINGERPRINT=fp)
        self.assertEqual(dl_denied.status_code, 403)

        # 2. Grant per-entitlement download permission -> download=true succeeds with attachment
        self.entitlement.is_download_allowed = True
        self.entitlement.save(update_fields=["is_download_allowed"])
        tok_resp2 = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        )
        self.assertEqual(tok_resp2.status_code, 200)
        tdata2 = tok_resp2.json()["data"]
        self.assertTrue(tdata2["is_downloadable"])

        dl_ok = self.client.get(f"{tdata2['stream_url']}&download=true", HTTP_X_DEVICE_FINGERPRINT=fp)
        self.assertEqual(dl_ok.status_code, 200)
        self.assertIn("attachment", dl_ok["Content-Disposition"])
        self.assertEqual(b"".join(dl_ok.streaming_content), SAMPLE_PDF_BYTES)

    def test_read_stream_http_206_range_for_server_and_google_drive(self):
        self.client.force_login(self.customer)
        fp = "fp_range_test"

        # 1. Server local file byte-range 206 & 416
        tok_srv = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        ).json()["data"]["stream_url"]

        full_resp = self.client.get(tok_srv, HTTP_X_DEVICE_FINGERPRINT=fp)
        self.assertEqual(full_resp.status_code, 200)
        self.assertEqual(full_resp["Accept-Ranges"], "bytes")
        self.assertEqual(full_resp["Content-Length"], str(len(SAMPLE_PDF_BYTES)))
        b"".join(full_resp.streaming_content)

        part_resp = self.client.get(tok_srv, HTTP_X_DEVICE_FINGERPRINT=fp, HTTP_RANGE="bytes=0-8")
        self.assertEqual(part_resp.status_code, 206)
        self.assertEqual(part_resp["Content-Range"], f"bytes 0-8/{len(SAMPLE_PDF_BYTES)}")
        self.assertEqual(part_resp["Content-Length"], "9")
        self.assertEqual(b"".join(part_resp.streaming_content), SAMPLE_PDF_BYTES[0:9])

        invalid_range = self.client.get(tok_srv, HTTP_X_DEVICE_FINGERPRINT=fp, HTTP_RANGE="bytes=999999-")
        self.assertEqual(invalid_range.status_code, 416)

        # 2. Google Drive cached file byte-range 206
        gdrive = GoogleDriveStorageProvider()
        g_up = gdrive.upload_file(io.BytesIO(SAMPLE_PDF_BYTES), "drive_range.pdf")
        g_file = EBookFile.objects.create(
            ebook=self.ebook,
            storage_provider="google_drive",
            file_path_or_id=g_up["storage_file_id"],
            file_format="pdf",
            file_size_bytes=g_up["size_bytes"],
            sha256_hash=g_up["sha256"],
            is_sample=False,
        )
        tok_drv = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token?file_id={g_file.id}",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        ).json()["data"]["stream_url"]

        drv_part = self.client.get(tok_drv, HTTP_X_DEVICE_FINGERPRINT=fp, HTTP_RANGE="bytes=5-15")
        self.assertEqual(drv_part.status_code, 206)
        self.assertEqual(drv_part["Content-Range"], f"bytes 5-15/{len(SAMPLE_PDF_BYTES)}")
        self.assertEqual(b"".join(drv_part.streaming_content), SAMPLE_PDF_BYTES[5:16])


class ReadingProgressTestCase(TestCase):
    """Phase 5: Reading Progress Auto-Sync and Multi-Device Persistence Tests."""

    def setUp(self):
        self.client = Client()
        self.customer = User.objects.create_user(
            phone="+8801755555555",
            email="reader@porasuna.com",
            password="SecurePassword@123",
            first_name="Reader",
            last_name="Customer",
            is_active=True
        )
        self.category = EBookCategory.objects.create(name="Fiction", slug="fiction")
        self.author = EBookAuthor.objects.create(name="Test Author", slug="test-author")
        self.ebook = EBook.objects.create(
            title="The Quantum Realm",
            slug="the-quantum-realm",
            category=self.category,
            author=self.author,
            regular_price=Decimal("400.00"),
            sale_price=Decimal("320.00"),
            total_pages=250,
            status="PUBLISHED"
        )
        self.order = Order.objects.create(
            user=self.customer,
            order_number="ORD-P5-TEST",
            subtotal_amount=Decimal("320.00"),
            payable_amount=Decimal("320.00"),
            order_status="COMPLETED"
        )
        BookEntitlement.objects.create(
            user=self.customer,
            ebook=self.ebook,
            order=self.order,
            status="ACTIVE"
        )

    def test_get_initial_progress_returns_defaults(self):
        self.client.force_login(self.customer)
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/reading-progress")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["last_read_page"], 1)
        self.assertEqual(data["total_pages"], 250)
        self.assertEqual(data["reading_percentage"], 0.0)

    def test_save_and_retrieve_reading_progress(self):
        self.client.force_login(self.customer)
        save_resp = self.client.post(
            f"/api/v1/ebooks/{self.ebook.id}/reading-progress",
            data={
                "last_read_page": 45,
                "total_pages": 250,
                "scroll_offset_ratio": 0.35,
                "reading_percentage": 18.0,
                "device_name": "Chrome (Windows)"
            },
            content_type="application/json"
        )
        self.assertEqual(save_resp.status_code, 200)
        save_data = save_resp.json()["data"]
        self.assertEqual(save_data["last_read_page"], 45)
        self.assertEqual(save_data["reading_percentage"], 18.0)
        self.assertEqual(save_data["last_device_name"], "Chrome (Windows)")

        # Verify cross-device sync via GET
        get_resp = self.client.get(f"/api/v1/ebooks/{self.ebook.slug}/reading-progress")
        self.assertEqual(get_resp.status_code, 200)
        get_data = get_resp.json()["data"]
        self.assertEqual(get_data["last_read_page"], 45)
        self.assertEqual(get_data["reading_percentage"], 18.0)

    def test_ebook_details_lookup_by_slug(self):
        resp = self.client.get(f"/api/v1/ebooks/{self.ebook.slug}")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["title"], "The Quantum Realm")
        self.assertEqual(data["slug"], "the-quantum-realm")
        self.assertEqual(data["total_pages"], 250)

    def test_library_endpoint_reflects_progress(self):
        self.client.force_login(self.customer)
        # Update progress to page 100
        self.client.post(
            f"/api/v1/ebooks/{self.ebook.id}/reading-progress",
            data={"last_read_page": 100, "total_pages": 250},
            content_type="application/json"
        )

        lib_resp = self.client.get("/api/v1/library")
        self.assertEqual(lib_resp.status_code, 200)
        items = lib_resp.json()["data"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["last_read_page"], 100)
        self.assertEqual(items[0]["total_pages"], 250)


class AdminDomain2MigrationTestCase(TestCase):
    """Tests new and fixed Admin Domain 2 endpoints (Ebooks, Combos, Entitlements, Storage, Bulk)."""

    def setUp(self):
        self.client = Client()
        self.admin = User.objects.create_user(
            email="admin_d2@porasuna.com",
            phone="+8801788888881",
            password="AdminPassword@123",
            is_staff=True,
            is_superuser=True,
        )
        self.student = User.objects.create_user(
            email="student_d2@porasuna.com",
            phone="+8801788888882",
            password="StudentPassword@123",
            is_staff=False,
        )
        self.cat = EBookCategory.objects.create(name="গণিত", slug="math-d2")
        self.author = EBookAuthor.objects.create(name="অধ্যাপক ক", slug="prof-a")
        self.book = EBook.objects.create(
            title="হায়ার ম্যাথ",
            slug="higher-math-d2",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("300.00"),
            sale_price=Decimal("200.00"),
            status="DRAFT",
        )
        self.client.force_login(self.admin)

    def test_manual_entitlement_without_order_and_toggle_download(self):
        resp = self.client.post(
            "/api/v1/admin/entitlements",
            data={"user_id": str(self.student.id), "ebook_id": str(self.book.id), "is_download_allowed": False},
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 200)
        ent_id = resp.json()["data"]["id"]

        toggle_resp = self.client.post(f"/api/v1/admin/entitlements/{ent_id}/toggle-download")
        self.assertEqual(toggle_resp.status_code, 200)
        self.assertTrue(toggle_resp.json()["data"]["is_download_allowed"])

    def test_clear_sale_price_and_duplicate_ebook(self):
        patch_resp = self.client.patch(
            f"/api/v1/admin/ebooks/{self.book.id}",
            data={"clear_sale_price": True},
            content_type="application/json",
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.book.refresh_from_db()
        self.assertIsNone(self.book.sale_price)

        dup_resp = self.client.post(f"/api/v1/admin/ebooks/{self.book.id}/duplicate")
        self.assertEqual(dup_resp.status_code, 200)
        self.assertEqual(EBook.objects.count(), 2)

    def test_combo_preserves_draft_books_and_supports_duplicate_and_bulk(self):
        create_resp = self.client.post(
            "/api/v1/admin/combos",
            data={"title": "টেস্ট কম্বো", "ebook_ids": [str(self.book.id)], "combo_price": 150},
            content_type="application/json",
        )
        self.assertEqual(create_resp.status_code, 200)
        combo_data = create_resp.json()["data"]
        self.assertEqual(len(combo_data["books"]), 1)
        self.assertEqual(combo_data["books"][0]["status"], "DRAFT")

        dup_resp = self.client.post(f"/api/v1/admin/combos/{combo_data['id']}/duplicate")
        self.assertEqual(dup_resp.status_code, 200)
        dup_id = dup_resp.json()["data"]["id"]

        bulk_resp = self.client.post(
            "/api/v1/admin/combos/bulk-action",
            data={"combo_ids": [dup_id], "action": "delete"},
            content_type="application/json",
        )
        self.assertEqual(bulk_resp.status_code, 200)
        self.assertEqual(EBookCombo.objects.count(), 1)

    def test_storage_connection_crud(self):
        create_resp = self.client.post(
            "/api/v1/admin/storage/connections",
            data={"id": "local_2", "provider": "server_local", "base_path_or_folder_id": "/data/v2"},
            content_type="application/json",
        )
        self.assertEqual(create_resp.status_code, 200)

        patch_resp = self.client.patch(
            "/api/v1/admin/storage/connections/local_2",
            data={"is_active": False},
            content_type="application/json",
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertFalse(StorageConnection.objects.get(id="local_2").is_active)

        del_resp = self.client.delete("/api/v1/admin/storage/connections/local_2")
        self.assertEqual(del_resp.status_code, 200)

    def test_category_bulk_delete_guard_and_progress_bulk_reset(self):
        cat_del_resp = self.client.post(
            "/api/v1/admin/categories/bulk-action",
            data={"category_ids": [str(self.cat.id)], "action": "delete"},
            content_type="application/json",
        )
        self.assertEqual(cat_del_resp.status_code, 400)

        prog = ReadingProgress.objects.create(user=self.student, ebook=self.book, last_read_page=5, total_pages=10)
        reset_resp = self.client.post(
            "/api/v1/admin/progress/bulk-reset",
            data={"ids": [str(prog.id)]},
            content_type="application/json",
        )
        self.assertEqual(reset_resp.status_code, 200)
        self.assertEqual(ReadingProgress.objects.count(), 0)


class StudyToolsCloudSyncTestCase(TestCase):
    """Academic Power Features: Cloud Bookmarks, Highlights/Notes, Flashcards & Daily Streak."""

    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.client = Client()
        self.student = User.objects.create_user(
            phone="+8801777000111",
            email="scholar@porasuna.com",
            password="SecurePassword@123",
            first_name="Student",
            last_name="Scholar",
            is_active=True,
        )
        self.other = User.objects.create_user(
            phone="+8801777000222",
            email="other@porasuna.com",
            password="SecurePassword@123",
            is_active=True,
        )
        cat = EBookCategory.objects.create(name="Higher Math", slug="higher-math")
        auth = EBookAuthor.objects.create(name="Math Mentor", slug="math-mentor")
        self.ebook = EBook.objects.create(
            title="CQ Magic Higher Math",
            slug="cq-magic-higher-math",
            category=cat,
            author=auth,
            regular_price=Decimal("250.00"),
            total_pages=120,
            status="PUBLISHED",
        )
        BookEntitlement.objects.create(
            user=self.student,
            ebook=self.ebook,
            status="ACTIVE",
        )

    def test_cloud_bookmarks_crud_and_ownership_isolation(self):
        # Unentitled customer receives 403 on paid book study tools
        self.client.force_login(self.other)
        unentitled_bm = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/bookmarks")
        self.assertEqual(unentitled_bm.status_code, 403)
        unentitled_prog = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/reading-progress")
        self.assertEqual(unentitled_prog.status_code, 403)

        self.client.force_login(self.student)
        create_resp = self.client.post(
            f"/api/v1/ebooks/{self.ebook.id}/bookmarks",
            data={"page_number": 14, "title": "CQ ১২ শর্টকাট", "snippet": "ত্রিকোণমিতি সূত্র"},
            content_type="application/json",
        )
        self.assertEqual(create_resp.status_code, 200)
        bk_id = create_resp.json()["data"]["id"]

        list_resp = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/bookmarks")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(len(list_resp.json()["data"]), 1)
        self.assertEqual(list_resp.json()["data"][0]["page_number"], 14)

        # Grant entitlement to other user, then verify other user still cannot delete student's bookmark (404)
        BookEntitlement.objects.create(user=self.other, ebook=self.ebook, status="ACTIVE")
        self.client.force_login(self.other)
        other_del = self.client.delete(f"/api/v1/ebooks/{self.ebook.id}/bookmarks/{bk_id}")
        self.assertEqual(other_del.status_code, 404)

        self.client.force_login(self.student)
        del_resp = self.client.delete(f"/api/v1/ebooks/{self.ebook.id}/bookmarks/{bk_id}")
        self.assertEqual(del_resp.status_code, 200)
        self.assertEqual(EBookBookmark.objects.count(), 0)

    def test_study_notes_highlights_and_flashcard_mastery(self):
        self.client.force_login(self.student)
        note_resp = self.client.post(
            f"/api/v1/ebooks/{self.ebook.id}/study-notes",
            data={
                "page_number": 22,
                "note_type": "highlight",
                "color": "sky",
                "quote_text": "sin²θ + cos²θ = 1",
                "note_text": "সবচেয়ে গুরুত্বপূর্ণ অভেদ সূত্র",
            },
            content_type="application/json",
        )
        self.assertEqual(note_resp.status_code, 200)
        note_id = note_resp.json()["data"]["id"]

        filtered = self.client.get(f"/api/v1/ebooks/{self.ebook.id}/study-notes?color=sky")
        self.assertEqual(len(filtered.json()["data"]), 1)

        patch_resp = self.client.patch(
            f"/api/v1/ebooks/{self.ebook.id}/study-notes/{note_id}",
            data={"is_mastered": True, "note_text": "বোর্ড পরীক্ষায় বারবার আসে"},
            content_type="application/json",
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertTrue(patch_resp.json()["data"]["is_mastered"])

    def test_reading_heartbeat_and_consecutive_streak(self):
        yesterday = timezone.localdate() - timedelta(days=1)
        DailyReadingActivity.objects.create(
            user=self.student,
            activity_date=yesterday,
            seconds_spent=600,
            pages_turned=8,
            last_ebook=self.ebook,
        )
        self.client.force_login(self.student)
        hb_resp = self.client.post(
            f"/api/v1/ebooks/{self.ebook.id}/study-heartbeat",
            data={"delta_seconds": 60, "pages_turned": 2},
            content_type="application/json",
        )
        self.assertEqual(hb_resp.status_code, 200)
        stats = hb_resp.json()["data"]
        self.assertEqual(stats["today_seconds"], 60)
        self.assertEqual(stats["streak_days"], 2)


class EnterpriseDrmAndCipherStreamTestCase(TestCase):
    """Phase 3 Enterprise DRM: Admin File Preview, Order Watermarking & AES-256-GCM Cipher Stream."""

    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        reset_storage_singletons()
        self.client = Client()
        self.admin = User.objects.create_user(
            phone="+8801711112222",
            email="drm_admin@porasuna.com",
            password="AdminPassword@123",
            first_name="System",
            last_name="Admin",
            is_staff=True,
            is_superuser=True,
            is_active=True,
        )
        self.buyer = User.objects.create_user(
            phone="+8801722223333",
            email="drm_buyer@porasuna.com",
            password="BuyerPassword@123",
            first_name="Rafiq",
            last_name="Ahmed",
            is_active=True,
        )
        cat = EBookCategory.objects.create(name="Physics DRM", slug="physics-drm")
        auth = EBookAuthor.objects.create(name="Dr. Rahim", slug="dr-rahim")
        self.ebook = EBook.objects.create(
            title="পদার্থবিজ্ঞান DRM টেস্ট",
            slug="physics-drm-test",
            category=cat,
            author=auth,
            regular_price=Decimal("399.00"),
            is_downloadable=True,
            total_pages=10,
            status="PUBLISHED",
        )

        prov = ServerStorageProvider()
        self.html_bytes = b"<!DOCTYPE html><html><head><title>Book</title></head><body><h1>Chapter 1</h1><p>Full Text</p></body></html>"
        html_up = prov.upload_file(io.BytesIO(self.html_bytes), "full_book.html")
        self.full_html_file = EBookFile.objects.create(
            ebook=self.ebook,
            storage_provider="server_local",
            file_path_or_id=html_up["storage_file_id"],
            file_format="html",
            file_size_bytes=html_up["size_bytes"],
            sha256_hash=html_up["sha256"],
            is_sample=False,
        )

        self.sample_html_bytes = b"<!DOCTYPE html><html><body><h1>Sample Only</h1></body></html>"
        sample_up = prov.upload_file(io.BytesIO(self.sample_html_bytes), "sample_book.html")
        self.sample_html_file = EBookFile.objects.create(
            ebook=self.ebook,
            storage_provider="server_local",
            file_path_or_id=sample_up["storage_file_id"],
            file_format="html",
            file_size_bytes=sample_up["size_bytes"],
            sha256_hash=sample_up["sha256"],
            is_sample=True,
        )

        # Also create a genuine single-page ReportLab PDF to verify PDF forensic watermarking
        from reportlab.pdfgen import canvas as rl_canvas
        pdf_buf = io.BytesIO()
        c = rl_canvas.Canvas(pdf_buf)
        c.drawString(72, 720, "Porasuna Physics Chapter 1")
        c.showPage()
        c.save()
        self.real_pdf_bytes = pdf_buf.getvalue()
        pdf_up = prov.upload_file(io.BytesIO(self.real_pdf_bytes), "real_book.pdf")
        self.real_pdf_file = EBookFile.objects.create(
            ebook=self.ebook,
            storage_provider="server_local",
            file_path_or_id=pdf_up["storage_file_id"],
            file_format="pdf",
            file_size_bytes=pdf_up["size_bytes"],
            sha256_hash=pdf_up["sha256"],
            is_sample=False,
        )

        self.order = Order.objects.create(
            order_number="ORD-2026-DRM01",
            user=self.buyer,
            subtotal_amount=Decimal("399.00"),
            payable_amount=Decimal("399.00"),
            order_status="COMPLETED",
        )
        self.entitlement = BookEntitlement.objects.create(
            user=self.buyer,
            ebook=self.ebook,
            order=self.order,
            is_download_allowed=True,
            status="ACTIVE",
        )

    def test_admin_preview_token_security_and_file_isolation(self):
        # 1. Anonymous admin_preview=true bypass must remain strictly blocked (401)
        bypass_resp = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token?admin_preview=true",
            HTTP_X_ADMIN_PREVIEW="true",
        )
        self.assertEqual(bypass_resp.status_code, 401)

        # 2. Unauthenticated or non-admin call to dedicated admin preview route must be blocked
        anon_resp = self.client.get(f"/api/v1/admin/files/{self.sample_html_file.id}/preview-token")
        self.assertEqual(anon_resp.status_code, 401)

        self.client.force_login(self.buyer)
        student_resp = self.client.get(f"/api/v1/admin/files/{self.sample_html_file.id}/preview-token")
        self.assertEqual(student_resp.status_code, 403)

        # 3. Admin gets distinct sample vs full file tokens & streams
        self.client.force_login(self.admin)
        fp = "fp_admin_preview_01"
        sample_tok = self.client.get(
            f"/api/v1/admin/files/{self.sample_html_file.id}/preview-token",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        )
        self.assertEqual(sample_tok.status_code, 200)
        sdata = sample_tok.json()["data"]
        self.assertTrue(sdata["is_sample"])
        self.assertEqual(sdata["file_id"], str(self.sample_html_file.id))
        self.assertIn("ADMIN PREVIEW", sdata["reader_identity"])

        sample_stream = self.client.get(sdata["stream_url"], HTTP_X_DEVICE_FINGERPRINT=fp)
        self.assertEqual(sample_stream.status_code, 200)
        self.assertEqual(b"".join(sample_stream.streaming_content), self.sample_html_bytes)

        full_tok = self.client.get(
            f"/api/v1/admin/files/{self.full_html_file.id}/preview-token",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        )
        self.assertEqual(full_tok.status_code, 200)
        fdata = full_tok.json()["data"]
        self.assertFalse(fdata["is_sample"])
        self.assertEqual(fdata["file_id"], str(self.full_html_file.id))

        full_stream = self.client.get(fdata["stream_url"], HTTP_X_DEVICE_FINGERPRINT=fp)
        self.assertEqual(full_stream.status_code, 200)
        self.assertEqual(b"".join(full_stream.streaming_content), self.html_bytes)

    def test_order_forensic_metadata_and_aes_gcm_cipher_stream(self):
        import base64
        from apps.ebooks.crypto_drm import decrypt_aes_256_gcm

        self.client.force_login(self.buyer)
        fp = "fp_buyer_aes_01"
        tok_resp = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token?file_id={self.full_html_file.id}",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        )
        self.assertEqual(tok_resp.status_code, 200)
        data = tok_resp.json()["data"]
        self.assertIn("Order#ORD-2026-DRM01", data["reader_identity"])
        self.assertEqual(data["forensic_meta"]["order_number"], "ORD-2026-DRM01")
        self.assertTrue(data["cipher_key"])
        self.assertIn("/cipher-stream", data["cipher_stream_url"])

        # Mismatched fingerprint rejected by cipher-stream
        bad_fp_resp = self.client.get(data["cipher_stream_url"], HTTP_X_DEVICE_FINGERPRINT="wrong_fp")
        self.assertEqual(bad_fp_resp.status_code, 403)

        # Matching fingerprint receives AES-256-GCM ciphertext decryptable only with session cipher_key
        enc_resp = self.client.get(data["cipher_stream_url"], HTTP_X_DEVICE_FINGERPRINT=fp)
        self.assertEqual(enc_resp.status_code, 200)
        env = enc_resp.json()["data"]
        self.assertEqual(env["alg"], "AES-256-GCM")

        decrypted = decrypt_aes_256_gcm(
            key_bytes=base64.b64decode(data["cipher_key"]),
            nonce=base64.b64decode(env["iv_b64"]),
            ct_plus_tag=base64.b64decode(env["payload_b64"]),
            aad=base64.b64decode(env["aad_b64"]),
        )
        self.assertEqual(decrypted, self.html_bytes)

    def test_downloadable_html_and_pdf_clean_drm_without_watermark(self):
        from pypdf import PdfReader

        self.client.force_login(self.buyer)
        fp = "fp_clean_drm_dl_01"

        html_tok = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token?file_id={self.full_html_file.id}",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        ).json()["data"]["stream_url"]
        html_dl = self.client.get(f"{html_tok}&download=true", HTTP_X_DEVICE_FINGERPRINT=fp)
        self.assertEqual(html_dl.status_code, 200)
        self.assertIn("attachment", html_dl["Content-Disposition"])
        html_out = b"".join(html_dl.streaming_content)
        self.assertEqual(html_out, self.html_bytes)
        self.assertNotIn(b"PORASUNA FORENSIC LICENSE", html_out)
        self.assertNotIn(b"porasuna-forensic-footer", html_out)

        pdf_tok = self.client.get(
            f"/api/v1/ebooks/{self.ebook.id}/read-token?file_id={self.real_pdf_file.id}",
            HTTP_X_DEVICE_FINGERPRINT=fp,
        ).json()["data"]["stream_url"]
        pdf_dl = self.client.get(f"{pdf_tok}&download=true", HTTP_X_DEVICE_FINGERPRINT=fp)
        self.assertEqual(pdf_dl.status_code, 200)
        self.assertIn("attachment", pdf_dl["Content-Disposition"])
        pdf_out = b"".join(pdf_dl.streaming_content)
        self.assertEqual(pdf_out, self.real_pdf_bytes)
        parsed = PdfReader(io.BytesIO(pdf_out))
        self.assertIsNone(parsed.metadata.get("/PorasunaOrder") if parsed.metadata else None)


class ReaderPreferencesProfileSyncTestCase(TestCase):
    """Phase 4: Permanent user-profile reader preference sync & clamping."""

    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.client = Client()
        self.user = User.objects.create_user(
            phone="+8801755556666",
            email="prefs_user@porasuna.com",
            password="PrefsPassword@123",
            first_name="Nadia",
            last_name="Rahman",
            is_active=True,
        )

    def test_reader_preferences_require_auth_and_persist_to_profile(self):
        anon = self.client.get("/api/v1/reader/preferences")
        self.assertEqual(anon.status_code, 401)

        self.client.force_login(self.user)
        init_resp = self.client.get("/api/v1/reader/preferences")
        self.assertEqual(init_resp.status_code, 200)
        self.assertEqual(init_resp.json()["data"]["theme"], "dark")

        patch_resp = self.client.patch(
            "/api/v1/reader/preferences",
            data={
                "theme": "sepia",
                "pdfScale": 1.65,
                "pdfFitWidth": False,
                "htmlScale": 1.25,
                "readingSpeed": 0.4,
                "ttsRate": 1.5,
                "brightness": 108,
                "warmth": 25,
                "layoutMode": "spread",
                "fontSize": 120,
                "fontFamily": "hind-siliguri",
            },
            content_type="application/json",
        )
        self.assertEqual(patch_resp.status_code, 200)
        pdata = patch_resp.json()["data"]
        self.assertEqual(pdata["theme"], "sepia")
        self.assertEqual(pdata["pdfScale"], 1.65)
        self.assertFalse(pdata["pdfFitWidth"])
        self.assertEqual(pdata["htmlScale"], 1.25)
        self.assertEqual(pdata["readingSpeed"], 0.4)
        self.assertEqual(pdata["ttsRate"], 1.5)
        self.assertEqual(pdata["layoutMode"], "spread")
        self.assertEqual(pdata["fontFamily"], "hind-siliguri")

        # Verify GET /reader/preferences and /auth/me both reflect saved profile preferences
        get_resp = self.client.get("/api/v1/reader/preferences")
        self.assertEqual(get_resp.status_code, 200)
        self.assertEqual(get_resp.json()["data"]["theme"], "sepia")
        self.assertEqual(get_resp.json()["data"]["pdfScale"], 1.65)

        me_resp = self.client.get("/api/v1/auth/me")
        self.assertEqual(me_resp.status_code, 200)
        self.assertEqual(me_resp.json()["data"]["reader_preferences"]["readingSpeed"], 0.4)

        # Verify ash & sage themes persist cleanly without being dropped
        for extra_theme in ("ash", "sage"):
            t_resp = self.client.patch(
                "/api/v1/reader/preferences",
                data={"theme": extra_theme},
                content_type="application/json",
            )
            self.assertEqual(t_resp.status_code, 200)
            self.assertEqual(t_resp.json()["data"]["theme"], extra_theme)


class BilingualTtsEndpointTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(
            phone="+8801711002299",
            password="TtsUserPass@123",
            first_name="Rafiq",
            last_name="Ahmed",
            is_active=True,
        )
        self.cat = EBookCategory.objects.create(name="Math", slug="tts-math", is_active=True)
        self.author = EBookAuthor.objects.create(name="Munna", slug="tts-munna", is_active=True)
        self.ebook = EBook.objects.create(
            title="SSC Statistics",
            slug="ssc-statistics-tts",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("100.00"),
            sale_price=Decimal("80.00"),
            status="PUBLISHED",
        )

    def test_bilingual_segmentation_handles_bn_en_letters_and_times(self):
        from apps.ebooks.tts_service import segment_bilingual_text

        pure_bn = segment_bilingual_text("কোনো বিদ্যালয়ের 30 জন শিক্ষার্থী।")
        self.assertEqual(pure_bn, [("bn", "কোনো বিদ্যালয়ের ৩০ জন শিক্ষার্থী।")])

        pure_en = segment_bilingual_text("Exam starts at 10:30 AM.")
        self.assertEqual(pure_en, [("en", "Exam starts at 10:30 AM.")])

        mixed = segment_bilingual_text(
            "অজিভ রেখা (Ogive Curve) বা X-অক্ষ এবং সকাল 10:30 AM এ SSC পরীক্ষা।"
        )
        langs = [lang for lang, _ in mixed]
        texts = " | ".join(txt for _, txt in mixed)
        self.assertTrue(all(lang in {"bn", "en"} for lang in langs))
        self.assertIn(("en", "Ogive Curve"), mixed)
        self.assertIn(("en", "X"), mixed)
        self.assertIn(("en", "10:30 AM"), mixed)
        self.assertIn(("en", "SSC"), mixed)
        self.assertNotIn("X-অক্ষ", texts)

    def test_tts_endpoint_access_control_and_sample_playback(self):
        from unittest.mock import patch

        url = f"/api/v1/ebooks/{self.ebook.id}/tts"

        # 1. Anonymous user cannot request paid book TTS
        anon = self.client.post(
            url,
            data={"text": "পরীক্ষামূলক বাক্য", "is_sample": False},
            content_type="application/json",
        )
        self.assertEqual(anon.status_code, 401)

        # 2. Logged-in user without entitlement gets 403
        self.client.force_login(self.user)
        no_ent = self.client.post(
            url,
            data={"text": "পরীক্ষামূলক বাক্য", "is_sample": False},
            content_type="application/json",
        )
        self.assertEqual(no_ent.status_code, 403)

        # 3. With entitlement -> returns MP3 bytes
        BookEntitlement.objects.create(user=self.user, ebook=self.ebook, status="ACTIVE")
        fake_mp3 = b"\xff\xfb\x90\x00" + b"\x00" * 128
        with patch("apps.ebooks.tts_service.synthesize_bilingual_speech", return_value=(fake_mp3, "edge-neural")):
            ok_resp = self.client.post(
                url,
                data={"text": "অজিভ রেখা (Ogive Curve)", "is_sample": False},
                content_type="application/json",
            )
            self.assertEqual(ok_resp.status_code, 200)
            self.assertEqual(ok_resp["Content-Type"], "audio/mpeg")
            self.assertEqual(ok_resp["X-TTS-Engine"], "edge-neural")
            self.assertEqual(ok_resp.content, fake_mp3)

        # 4. Sample preview works anonymously for published books & rejects blank text
        self.client.logout()
        blank_resp = self.client.post(
            url,
            data={"text": "   ", "is_sample": True},
            content_type="application/json",
        )
        self.assertEqual(blank_resp.status_code, 422)

        with patch("apps.ebooks.tts_service.synthesize_bilingual_speech", return_value=(fake_mp3, "cloud-tts")):
            sample_resp = self.client.post(
                url,
                data={"text": "Sample text at 9:30 AM", "is_sample": True},
                content_type="application/json",
            )
            self.assertEqual(sample_resp.status_code, 200)
            self.assertEqual(sample_resp["X-TTS-Engine"], "cloud-tts")

    def test_tts_supports_male_and_female_voice_selection(self):
        from unittest.mock import patch
        from apps.ebooks import tts_service

        tts_service._TTS_CACHE.clear()
        calls = []

        def fake_edge(segments, voice_gender="female"):
            calls.append(voice_gender)
            return b"\xff\xfb\x90\x00" + (b"\x01" if voice_gender == "male" else b"\x02") * 128

        with patch("apps.ebooks.tts_service._synthesize_edge_tts_segments", side_effect=fake_edge):
            female_audio, _ = tts_service.synthesize_bilingual_speech("গণিত অনুশীলন", voice_gender="female")
            male_audio, _ = tts_service.synthesize_bilingual_speech("গণিত অনুশীলন", voice_gender="male")

        self.assertEqual(calls, ["female", "male"])
        self.assertNotEqual(female_audio, male_audio)

        url = f"/api/v1/ebooks/{self.ebook.id}/tts"
        fake_mp3 = b"\xff\xfb\x90\x00" + b"\x03" * 128
        with patch("apps.ebooks.tts_service.synthesize_bilingual_speech", return_value=(fake_mp3, "edge-neural")) as mocked:
            resp = self.client.post(
                url,
                data={"text": "পুরুষ কণ্ঠে পাঠ", "is_sample": True, "voice_gender": "male"},
                content_type="application/json",
            )
            self.assertEqual(resp.status_code, 200)
            mocked.assert_called_once_with("পুরুষ কণ্ঠে পাঠ", voice_gender="male")

    def test_hybrid_reader_modes_teacher_dialogue_and_revision(self):
        from apps.ebooks.reader_modes_service import prepare_reader_mode_content

        sample_text = (
            "কোনো শ্রেণির গণসংখ্যা নিবেশন সারণি দেওয়া হলো। "
            "ক. মধ্যক শ্রেণির নিম্নসীমা L নির্ণয় কর। "
            "খ. মধ্যক = L + ((n/2 - Fc) × h) / fm সূত্র ব্যবহার করে সমাধান কর।"
        )

        teacher_res = prepare_reader_mode_content(sample_text, "teacher")
        self.assertEqual(teacher_res["mode"], "teacher")
        self.assertEqual(teacher_res["engine"], "smart-local")
        self.assertGreaterEqual(len(teacher_res["steps"]), 2)
        self.assertTrue(all(s["speechText"] for s in teacher_res["steps"]))

        dialogue_res = prepare_reader_mode_content(sample_text, "dialogue")
        self.assertEqual(dialogue_res["mode"], "dialogue")
        speakers = {s["speaker"] for s in dialogue_res["steps"]}
        self.assertEqual(speakers, {"teacher", "student"})
        genders = {s["voiceGender"] for s in dialogue_res["steps"]}
        self.assertEqual(genders, {"male", "female"})

        revision_res = prepare_reader_mode_content(sample_text, "revision")
        self.assertEqual(revision_res["mode"], "revision")
        self.assertGreaterEqual(len(revision_res["steps"]), 1)

        url = f"/api/v1/ebooks/{self.ebook.id}/tts/prepare-mode"
        resp = self.client.post(
            url,
            data={"text": sample_text, "mode": "dialogue", "is_sample": True},
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()["data"]
        self.assertEqual(body["mode"], "dialogue")
        self.assertGreaterEqual(len(body["steps"]), 3)


class PhaseCSecurityHardeningEbooksTests(TestCase):
    """Phase C regression checks: sample PDF slice, draft visibility, & ordered ebook delete protection."""

    def setUp(self):
        cache.clear()
        reset_storage_singletons()
        self.client = Client()
        self.cat = EBookCategory.objects.create(name="SecCat", slug="sec-cat")
        self.author = EBookAuthor.objects.create(name="SecAuth", slug="sec-auth")
        self.admin = User.objects.create_superuser(
            email="ebook_sec_admin@porasuna.com",
            password="AdminPass@2026!",
            first_name="Admin",
        )
        self.draft_book = EBook.objects.create(
            title="Secret Draft Book",
            slug="secret-draft-book",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("300.00"),
            status="DRAFT",
        )
        self.pub_book = EBook.objects.create(
            title="Published Sample Book",
            slug="published-sample-book",
            category=self.cat,
            author=self.author,
            regular_price=Decimal("250.00"),
            status="PUBLISHED",
            sample_pages_spec="1",
            storage_provider="server_local",
        )
        import pypdf
        pdf_writer = pypdf.PdfWriter()
        pdf_writer.add_blank_page(width=200, height=200)
        pdf_writer.add_blank_page(width=200, height=200)
        pdf_buf = io.BytesIO()
        pdf_writer.write(pdf_buf)
        real_pdf_bytes = pdf_buf.getvalue()

        prov = get_storage_provider("server_local")
        up = prov.upload_file(io.BytesIO(real_pdf_bytes), "sample_slice_test.pdf")
        EBookFile.objects.create(
            ebook=self.pub_book,
            is_sample=False,
            storage_provider="server_local",
            file_path_or_id=up["storage_file_id"],
            file_format="pdf",
            file_size_bytes=up["size_bytes"],
            sha256_hash=up["sha256"],
        )

    def test_draft_book_hidden_publicly_sample_slice_streams_and_ordered_delete_blocked(self):
        import pypdf
        self.assertEqual(self.client.get(f"/api/v1/ebooks/{self.draft_book.id}").status_code, 404)
        self.client.force_login(self.admin)
        self.assertEqual(self.client.get(f"/api/v1/ebooks/{self.draft_book.id}").status_code, 200)

        self.client.logout()
        sample_resp = self.client.get(f"/api/v1/ebooks/{self.pub_book.id}/sample-stream")
        self.assertEqual(sample_resp.status_code, 200)
        self.assertTrue(sample_resp.content.lstrip().startswith(b"%PDF"))
        sliced_reader = pypdf.PdfReader(io.BytesIO(sample_resp.content))
        self.assertEqual(len(sliced_reader.pages), 1)

        from apps.commerce.models import OrderItem
        ord_obj = Order.objects.create(
            user=self.admin,
            order_number="ORD-SEC-DEL-1",
            subtotal_amount=Decimal("250.00"),
            payable_amount=Decimal("250.00"),
            order_status="COMPLETED",
        )
        OrderItem.objects.create(
            order=ord_obj,
            ebook=self.pub_book,
            unit_price=Decimal("250.00"),
            final_price=Decimal("250.00"),
        )
        self.client.force_login(self.admin)
        del_resp = self.client.delete(f"/api/v1/admin/ebooks/{self.pub_book.id}")
        self.assertEqual(del_resp.status_code, 409)
        self.assertTrue(EBook.objects.filter(id=self.pub_book.id).exists())

    def test_offline_progress_monotonic_timestamp_conflict_guard(self):
        BookEntitlement.objects.create(
            user=self.admin,
            ebook=self.pub_book,
            status="ACTIVE",
        )
        self.client.force_login(self.admin)
        fresh = self.client.post(
            f"/api/v1/ebooks/{self.pub_book.id}/progress",
            data={"last_read_page": 120, "total_pages": 250},
            content_type="application/json",
        )
        self.assertEqual(fresh.status_code, 200)
        self.assertFalse(fresh.json()["data"]["stale_ignored"])

        # Stale offline event from 1 hour earlier tries to overwrite with page 15 -> ignored!
        stale_ts = (timezone.now() - timedelta(hours=1)).isoformat()
        stale_res = self.client.post(
            f"/api/v1/ebooks/{self.pub_book.id}/progress",
            data={
                "last_read_page": 15,
                "total_pages": 250,
                "client_timestamp": stale_ts,
            },
            content_type="application/json",
        )
        self.assertEqual(stale_res.status_code, 200)
        stale_data = stale_res.json()["data"]
        self.assertTrue(stale_data["stale_ignored"])
        self.assertEqual(stale_data["last_read_page"], 120)

        # Newer offline event from 1 hour ahead updates cleanly!
        future_ts = (timezone.now() + timedelta(hours=1)).isoformat()
        newer_res = self.client.post(
            f"/api/v1/ebooks/{self.pub_book.id}/progress",
            data={
                "last_read_page": 185,
                "total_pages": 250,
                "client_timestamp": future_ts,
            },
            content_type="application/json",
        )
        self.assertEqual(newer_res.status_code, 200)
        newer_data = newer_res.json()["data"]
        self.assertFalse(newer_data["stale_ignored"])
        self.assertEqual(newer_data["last_read_page"], 185)







