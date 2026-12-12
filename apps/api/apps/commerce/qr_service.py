# -*- coding: utf-8 -*-
"""
apps/commerce/qr_service.py
Secure QR Code Poster Storage, Magic-Byte & Dimension Validation,
Lossless / High-Contrast Optimization, and Lifecycle Management.
Reuses ServerStorageProvider vault outside public web roots and enforces
strict per-channel isolation (Personal bKash, bKash Merchant, Personal Nagad, Nagad Merchant).
"""

import io
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image, ImageOps, UnidentifiedImageError
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.commerce.manual_payments import (
    ManualPaymentAccountService,
    resolve_gateway_slot,
)
from apps.commerce.models import PaymentQRCode
from apps.core_platform.exceptions import NotFoundException, PorasunaException
from apps.core_platform.models import AuditLog, PlatformSetting
from apps.core_platform.storage.server_storage import ServerStorageProvider


MAX_QR_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
MIN_QR_DIMENSION_PX = 120
MAX_QR_DIMENSION_PX = 1600
MAX_QR_PIXELS = 25_000_000

ALLOWED_QR_EXTENSIONS = (".png", ".jpg", ".jpeg", ".webp")
ALLOWED_PIL_FORMATS = {
    "PNG": (".png", "image/png"),
    "JPEG": (".jpg", "image/jpeg"),
    "WEBP": (".webp", "image/webp"),
}


def get_payment_qr_storage() -> ServerStorageProvider:
    env_path = os.getenv("PAYMENT_QR_STORAGE_PATH")
    if env_path:
        base_dir = env_path
    else:
        base_dir = str(Path(getattr(settings, "BASE_DIR", ".")).resolve() / "data" / "payment_qr_vault")
    return ServerStorageProvider(base_path=base_dir)


def _sanitize_original_filename(raw_name: str) -> str:
    base = os.path.basename(str(raw_name or "").strip())
    cleaned = re.sub(r"[^A-Za-z0-9._\-]+", "_", base).strip("._")
    return (cleaned or "payment_qr")[:200]


def validate_and_optimize_qr_image(raw_bytes: bytes, orig_filename: str) -> Tuple[bytes, str, str, int, int]:
    """
    Validates QR image magic bytes/format (PNG, JPG/JPEG, WEBP only) and dimensions,
    strips EXIF/metadata, and saves with lossless or ultra-sharp contrast preservation
    so QR modules remain crisp and reliably scannable.
    """
    if not raw_bytes:
        raise PorasunaException(
            code="EMPTY_FILE",
            message="খালি ফাইল আপলোড করা যাবে না। অনুগ্রহ করে একটি বৈধ QR কোড ছবি নির্বাচন করুন।",
            status=400,
        )
    if len(raw_bytes) > MAX_QR_UPLOAD_BYTES:
        raise PorasunaException(
            code="FILE_TOO_LARGE",
            message="QR কোড ছবির আকার সর্বোচ্চ ৫ মেগাবাইট (5 MB) হতে পারবে।",
            status=400,
        )

    ext = os.path.splitext((orig_filename or "").strip())[1].lower()
    if ext not in ALLOWED_QR_EXTENSIONS:
        raise PorasunaException(
            code="INVALID_IMAGE_FORMAT",
            message="শুধুমাত্র PNG, JPG/JPEG অথবা WEBP ফরম্যাটের QR কোড ছবি আপলোড করা যাবে।",
            status=400,
        )

    old_limit = Image.MAX_IMAGE_PIXELS
    try:
        Image.MAX_IMAGE_PIXELS = MAX_QR_PIXELS
        with Image.open(io.BytesIO(raw_bytes)) as verify_img:
            detected_format = (verify_img.format or "").upper()
            verify_img.verify()

        if detected_format not in ALLOWED_PIL_FORMATS:
            raise PorasunaException(
                code="INVALID_IMAGE_FORMAT",
                message="ছবির অভ্যন্তরীণ ফরম্যাট PNG, JPG অথবা WEBP নয়। অনুগ্রহ করে আসল ছবি আপলোড করুন।",
                status=400,
            )

        with Image.open(io.BytesIO(raw_bytes)) as src_img:
            img = ImageOps.exif_transpose(src_img)
            width, height = img.size
            if width < MIN_QR_DIMENSION_PX or height < MIN_QR_DIMENSION_PX:
                raise PorasunaException(
                    code="QR_IMAGE_TOO_SMALL",
                    message=(
                        f"QR কোড পরিষ্কারভাবে স্ক্যান করার জন্য ছবির প্রস্থ ও উচ্চতা কমপক্ষে "
                        f"{MIN_QR_DIMENSION_PX}×{MIN_QR_DIMENSION_PX} পিক্সেল হতে হবে।"
                    ),
                    status=400,
                )

            if max(width, height) > MAX_QR_DIMENSION_PX:
                img.thumbnail((MAX_QR_DIMENSION_PX, MAX_QR_DIMENSION_PX), Image.Resampling.LANCZOS)
                width, height = img.size

            out_buf = io.BytesIO()
            canonical_ext, mime_type = ALLOWED_PIL_FORMATS[detected_format]

            if detected_format == "JPEG":
                clean_img = Image.new("RGB", img.size, (255, 255, 255))
                if img.mode in ("RGBA", "LA") or ("transparency" in img.info):
                    rgba = img.convert("RGBA")
                    clean_img.paste(rgba, mask=rgba.split()[3])
                else:
                    clean_img.paste(img.convert("RGB"))
                # High quality & 4:4:4 subsampling=0 prevents blurry edges on black/white QR modules
                clean_img.save(out_buf, format="JPEG", quality=95, subsampling=0, optimize=True)
            elif detected_format == "WEBP":
                target_mode = "RGBA" if ("A" in img.getbands() or "transparency" in img.info) else "RGB"
                clean_img = img.convert(target_mode)
                clean_img = Image.frombytes(target_mode, clean_img.size, clean_img.tobytes())
                clean_img.save(out_buf, format="WEBP", lossless=True, quality=100, method=6)
            else:
                target_mode = "RGBA" if ("A" in img.getbands() or "transparency" in img.info) else "RGB"
                clean_img = img.convert(target_mode)
                clean_img = Image.frombytes(target_mode, clean_img.size, clean_img.tobytes())
                clean_img.save(out_buf, format="PNG", optimize=True)

            optimized_bytes = out_buf.getvalue()
            return optimized_bytes, canonical_ext, mime_type, width, height
    except PorasunaException:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as exc:
        raise PorasunaException(
            code="INVALID_IMAGE_FILE",
            message="আপলোডকৃত ফাইলটি বৈধ QR ইমেজ হিসেবে পাঠ করা যায়নি। অনুগ্রহ করে অক্ষত PNG, JPG বা WEBP ছবি দিন।",
            status=400,
            details={"reason": str(exc)[:180]},
        )
    finally:
        Image.MAX_IMAGE_PIXELS = old_limit


class PaymentQrService:
    """Manages active & historical payment QR posters without exposing private storage paths."""

    @staticmethod
    def build_public_url(qr: PaymentQRCode) -> str:
        ver = (qr.sha256_hash or str(qr.id).replace("-", ""))[:10]
        return f"/api/v1/public/payment-qr/{qr.id}?v={ver}"

    @staticmethod
    def build_admin_preview_url(qr: PaymentQRCode) -> str:
        ver = (qr.sha256_hash or str(qr.id).replace("-", ""))[:10]
        return f"/admin/manual-payments/qr/{qr.id}/image?v={ver}"

    @staticmethod
    def _actor_name(user) -> Optional[str]:
        if not user:
            return None
        full = f"{getattr(user, 'first_name', '') or ''} {getattr(user, 'last_name', '') or ''}".strip()
        return full or getattr(user, "email", None) or getattr(user, "phone", None)

    @staticmethod
    def serialize_qr(qr: PaymentQRCode) -> Dict[str, Any]:
        is_publicly_visible = bool(qr.is_active and qr.is_enabled and qr.storage_key)
        return {
            "id": str(qr.id),
            "method": qr.method,
            "account_type": qr.account_type,
            "gateway_key": qr.gateway_key,
            "channel_label": ManualPaymentAccountService._method_display_label(qr.method, qr.account_type),
            "receiving_account_id": str(qr.receiving_account_id) if qr.receiving_account_id else None,
            "receiving_account_number": qr.receiving_account_number_snapshot or "",
            "title": qr.title or "",
            "original_filename": qr.original_filename or "",
            "mime_type": qr.mime_type,
            "file_size_bytes": qr.file_size_bytes,
            "width": qr.width,
            "height": qr.height,
            "sha256_hash": qr.sha256_hash,
            "is_active": qr.is_active,
            "is_enabled": qr.is_enabled,
            "public_url": PaymentQrService.build_public_url(qr) if is_publicly_visible else None,
            "admin_preview_endpoint": PaymentQrService.build_admin_preview_url(qr) if qr.storage_key else None,
            "replaced_by_id": str(qr.replaced_by_id) if qr.replaced_by_id else None,
            "deactivated_at": qr.deactivated_at.isoformat() if qr.deactivated_at else None,
            "uploaded_by_name": PaymentQrService._actor_name(qr.uploaded_by),
            "updated_by_name": PaymentQrService._actor_name(qr.updated_by),
            "created_at": qr.created_at.isoformat() if qr.created_at else None,
            "updated_at": qr.updated_at.isoformat() if qr.updated_at else None,
        }

    @staticmethod
    def get_active_qr_for_slot(method: str, account_type: str) -> Optional[PaymentQRCode]:
        return (
            PaymentQRCode.objects.select_related("receiving_account", "uploaded_by", "updated_by")
            .filter(method=method, account_type=account_type, is_active=True)
            .first()
        )

    @staticmethod
    def upload_or_replace_qr(
        *,
        raw_bytes: bytes,
        orig_filename: str,
        payment_method: str,
        admin_user,
        title: str = "",
        is_enabled: bool = True,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Admin Dashboard",
    ) -> PaymentQRCode:
        clean_method, clean_type, gateway_key, _flag = resolve_gateway_slot(payment_method)
        optimized_bytes, ext, mime_type, width, height = validate_and_optimize_qr_image(
            raw_bytes, orig_filename
        )
        safe_name = _sanitize_original_filename(orig_filename)
        clean_title = str(title or "").strip()[:120]

        storage = get_payment_qr_storage()
        buf = io.BytesIO(optimized_bytes)
        stored = storage.upload_file(buf, f"qr{ext}", allowed_extensions=ALLOWED_QR_EXTENSIONS)
        storage_key = stored["storage_file_id"]
        now = timezone.now()

        try:
            with transaction.atomic():
                active_acc = ManualPaymentAccountService.get_active_account(clean_method, account_type=clean_type)
                if not active_acc:
                    slot_title = ManualPaymentAccountService._method_display_label(clean_method, clean_type)
                    raise PorasunaException(
                        code="MANUAL_ACCOUNT_NOT_CONFIGURED",
                        message=f"'{slot_title}' এর জন্য আগে একটি সক্রিয় রিসিভিং নম্বর সেট করুন, তারপর QR আপলোড করুন।",
                        status=400,
                    )
                prev_qr = (
                    PaymentQRCode.objects.select_for_update()
                    .filter(method=clean_method, account_type=clean_type, is_active=True)
                    .first()
                )
                prev_id = str(prev_qr.id) if prev_qr else None
                if prev_qr:
                    prev_qr.is_active = False
                    prev_qr.deactivated_at = now
                    prev_qr.updated_by = admin_user
                    prev_qr.save(update_fields=["is_active", "deactivated_at", "updated_by", "updated_at"])

                new_qr = PaymentQRCode.objects.create(
                    method=clean_method,
                    account_type=clean_type,
                    gateway_key=gateway_key,
                    receiving_account=active_acc,
                    receiving_account_number_snapshot=active_acc.account_number if active_acc else "",
                    title=clean_title or ManualPaymentAccountService._method_display_label(clean_method, clean_type),
                    storage_key=storage_key,
                    original_filename=safe_name,
                    mime_type=mime_type,
                    file_size_bytes=stored["size_bytes"],
                    width=width,
                    height=height,
                    sha256_hash=stored["sha256"],
                    is_active=True,
                    is_enabled=bool(is_enabled),
                    uploaded_by=admin_user,
                    updated_by=admin_user,
                )

                if prev_qr:
                    prev_qr.replaced_by = new_qr
                    prev_qr.save(update_fields=["replaced_by", "updated_at"])

                AuditLog.objects.create(
                    actor_user=admin_user,
                    action="PAYMENT_QR_REPLACED" if prev_id else "PAYMENT_QR_UPLOADED",
                    resource_type="PaymentQRCode",
                    resource_id=str(new_qr.id),
                    ip_address=ip_address or "127.0.0.1",
                    user_agent=(user_agent or "Admin Dashboard")[:500],
                    payload={
                        "gateway_key": gateway_key,
                        "method": clean_method,
                        "account_type": clean_type,
                        "receiving_account_number": new_qr.receiving_account_number_snapshot,
                        "previous_qr_id": prev_id,
                        "dimensions": f"{width}x{height}",
                        "mime_type": mime_type,
                        "is_enabled": new_qr.is_enabled,
                    },
                )
                return new_qr
        except Exception:
            storage.delete_file(storage_key)
            raise

    @staticmethod
    def update_qr(
        qr_id: str,
        *,
        is_enabled: Optional[bool] = None,
        title: Optional[str] = None,
        admin_user=None,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Admin Dashboard",
    ) -> PaymentQRCode:
        with transaction.atomic():
            qr = PaymentQRCode.objects.select_for_update().filter(id=qr_id).first()
            if not qr:
                raise NotFoundException(details={"message": "QR কোড রেকর্ড পাওয়া যায়নি।"})

            upd = ["updated_at"]
            changes: Dict[str, Any] = {"gateway_key": qr.gateway_key}
            if is_enabled is not None:
                qr.is_enabled = bool(is_enabled)
                upd.append("is_enabled")
                changes["is_enabled"] = qr.is_enabled
            if title is not None:
                qr.title = str(title).strip()[:120]
                upd.append("title")
                changes["title"] = qr.title
            if admin_user is not None:
                qr.updated_by = admin_user
                upd.append("updated_by")
            qr.save(update_fields=upd)

            AuditLog.objects.create(
                actor_user=admin_user,
                action="PAYMENT_QR_TOGGLED" if is_enabled is not None else "PAYMENT_QR_UPDATED",
                resource_type="PaymentQRCode",
                resource_id=str(qr.id),
                ip_address=ip_address or "127.0.0.1",
                user_agent=(user_agent or "Admin Dashboard")[:500],
                payload=changes,
            )
            return qr

    @staticmethod
    def delete_qr(
        qr_id: str,
        *,
        admin_user=None,
        ip_address: str = "127.0.0.1",
        user_agent: str = "Admin Dashboard",
    ) -> Dict[str, Any]:
        storage = get_payment_qr_storage()
        with transaction.atomic():
            qr = PaymentQRCode.objects.select_for_update().filter(id=qr_id).first()
            if not qr:
                raise NotFoundException(details={"message": "QR কোড রেকর্ড পাওয়া যায়নি।"})

            now = timezone.now()
            file_removed = False
            storage_key = qr.storage_key

            # Deactivate & disable cleanly; only purge physical bytes if no payment transaction references this QR
            qr.is_active = False
            qr.is_enabled = False
            qr.deactivated_at = qr.deactivated_at or now
            if admin_user is not None:
                qr.updated_by = admin_user

            if storage_key and not qr.payments.exists():
                file_removed = storage.delete_file(storage_key)
                qr.storage_key = ""

            qr.save(update_fields=["is_active", "is_enabled", "deactivated_at", "updated_by", "storage_key", "updated_at"])

            AuditLog.objects.create(
                actor_user=admin_user,
                action="PAYMENT_QR_DELETED",
                resource_type="PaymentQRCode",
                resource_id=str(qr.id),
                ip_address=ip_address or "127.0.0.1",
                user_agent=(user_agent or "Admin Dashboard")[:500],
                payload={
                    "gateway_key": qr.gateway_key,
                    "method": qr.method,
                    "account_type": qr.account_type,
                    "receiving_account_number": qr.receiving_account_number_snapshot,
                    "file_removed": file_removed,
                },
            )
            return {"deleted_id": str(qr.id), "gateway_key": qr.gateway_key, "file_removed": file_removed}

    @staticmethod
    def list_qr_management_data(gateway_key: Optional[str] = None) -> Dict[str, Any]:
        qs = PaymentQRCode.objects.select_related(
            "receiving_account",
            "uploaded_by",
            "updated_by",
            "replaced_by",
        ).order_by("-created_at")
        if gateway_key and gateway_key.strip() and gateway_key.strip().lower() != "all":
            qs = qs.filter(gateway_key=gateway_key.strip().lower())

        items = list(qs[:100])
        active_qs = PaymentQRCode.objects.select_related(
            "receiving_account",
            "uploaded_by",
            "updated_by",
            "replaced_by",
        ).filter(is_active=True)
        if gateway_key and gateway_key.strip() and gateway_key.strip().lower() != "all":
            active_qs = active_qs.filter(gateway_key=gateway_key.strip().lower())

        active_by_slot: Dict[str, Optional[Dict[str, Any]]] = {
            "manual_bkash": None,
            "merchant_bkash": None,
            "manual_nagad": None,
            "merchant_nagad": None,
        }
        for qr in active_qs:
            if qr.gateway_key in active_by_slot:
                active_by_slot[qr.gateway_key] = PaymentQrService.serialize_qr(qr)

        return {
            "active_qrs": active_by_slot,
            "history": [PaymentQrService.serialize_qr(q) for q in items],
        }

    @staticmethod
    def get_public_qr_bytes(qr_id: str) -> Tuple[PaymentQRCode, bytes]:
        """Strictly serves ONLY active, enabled QR images for enabled payment channels."""
        qr = PaymentQRCode.objects.filter(id=qr_id, is_active=True, is_enabled=True).first()
        if not qr or not qr.storage_key:
            raise NotFoundException(details={"message": "সক্রিয় QR কোড পাওয়া যায়নি।"})

        # Check platform payment channel enablement strictly server-side
        ps = PlatformSetting.objects.filter(id="payment_gateways_config").first()
        pg_val = ps.value if (ps and isinstance(ps.value, dict)) else {}
        enriched = ManualPaymentAccountService.enrich_public_payment_config(pg_val)
        slot_flag_map = {
            "manual_bkash": "manual_bkash_enabled",
            "merchant_bkash": "merchant_bkash_enabled",
            "manual_nagad": "manual_nagad_enabled",
            "merchant_nagad": "merchant_nagad_enabled",
        }
        flag_key = slot_flag_map.get(qr.gateway_key)
        if not enriched.get("manual_enabled") or (flag_key and not enriched.get(flag_key)):
            raise NotFoundException(details={"message": "এই পেমেন্ট মেথড বা QR কোড বর্তমানে নিষ্ক্রিয় রয়েছে।"})

        active_acc = ManualPaymentAccountService.get_active_account(qr.method, account_type=qr.account_type)
        if not active_acc or (qr.receiving_account_id is not None and qr.receiving_account_id != active_acc.id):
            raise NotFoundException(details={"message": "বর্তমান সক্রিয় রিসিভিং নম্বরের সাথে এই QR কোড মিলছে না।"})

        storage = get_payment_qr_storage()
        try:
            raw = storage.read_file_bytes(qr.storage_key)
        except FileNotFoundError:
            raise NotFoundException(details={"message": "QR কোড ফাইলটি স্টোরেজে পাওয়া যায়নি।"})
        return qr, raw

    @staticmethod
    def get_admin_qr_bytes(qr_id: str) -> Tuple[PaymentQRCode, bytes]:
        qr = PaymentQRCode.objects.filter(id=qr_id).first()
        if not qr or not qr.storage_key:
            raise NotFoundException(details={"message": "QR কোড ফাইল পাওয়া যায়নি।"})
        storage = get_payment_qr_storage()
        try:
            raw = storage.read_file_bytes(qr.storage_key)
        except FileNotFoundError:
            raise NotFoundException(details={"message": "QR কোড ফাইলটি স্টোরেজে পাওয়া যায়নি।"})
        return qr, raw
