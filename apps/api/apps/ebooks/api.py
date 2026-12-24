# -*- coding: utf-8 -*-
"""
apps/ebooks/api.py
Domain 2: E-Book Catalog, Dual Storage Upload & Secure Streaming Chunk Service.
Reconciled with PRD v1.0.0 §5.5, architecture.md v4.0.0 §4.3, and api-spec.md v3.0.0.
"""

import base64
import hmac
import hashlib
import io
import os
import re
import secrets
import uuid
from datetime import timedelta
from decimal import Decimal
from typing import Optional, List, Dict, Any, Tuple

from django.conf import settings
from django.db import models, transaction
from django.http import StreamingHttpResponse, FileResponse, HttpResponseForbidden, JsonResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.html import escape as html_escape
from django.utils.text import slugify
from ninja import Router, File, Form, Schema
from ninja.files import UploadedFile

from apps.core_platform.exceptions import PorasunaException, NotFoundException, ForbiddenException
from apps.core_platform.envelopes import build_success_envelope
from apps.core_platform.media import resolve_media_url as _resolve_cover_url
from apps.core_platform.tokens import sign_payload, verify_token
from apps.core_platform.storage.factory import get_storage_provider
from apps.ebooks.models import (
    EBookCategory, EBookAuthor, EBook, EBookFile,
    StorageConnection, BookEntitlement, ReadingProgress, EBookCombo,
    EBookBookmark, EBookStudyNote, DailyReadingActivity, UserReaderPreference,
)
from apps.users_auth.models import User
from apps.users_auth.api import get_auth_user, get_optional_auth_user, check_admin_permission, check_capability

MAX_EBOOK_UPLOAD_BYTES = 150 * 1024 * 1024
MAX_COVER_UPLOAD_BYTES = 5 * 1024 * 1024


def _read_uploaded_bounded(file: UploadedFile, max_bytes: int, too_large_code: str, too_large_message: str, too_large_status: int = 400) -> bytes:
    declared_size = getattr(file, "size", None)
    if declared_size is not None and int(declared_size) > max_bytes:
        raise PorasunaException(code=too_large_code, message=too_large_message, status=too_large_status)
    buf = io.BytesIO()
    total = 0
    for chunk in file.chunks():
        total += len(chunk)
        if total > max_bytes:
            raise PorasunaException(code=too_large_code, message=too_large_message, status=too_large_status)
        buf.write(chunk)
    return buf.getvalue()
from apps.ebooks.crypto_drm import (
    derive_session_cipher_key,
    build_encrypted_envelope,
)

router = Router(tags=["E-Books & Catalog"])


def get_authenticated_user(request) -> User:
    """
    Strictly authenticates user via get_auth_user, enforcing token signature,
    expiration, session revocation (user_ver), and Smart 2-Device Lock.
    Never falls back to unauthenticated admin/preview impersonation.
    """
    return get_auth_user(request)


# -----------------------------------------------------------------------------
# 1. Storefront & Catalog Endpoints
# -----------------------------------------------------------------------------

@router.get("/health")
def ebooks_health(request):
    return {"status": "ok", "app": "ebooks"}


@router.get("/categories")
def list_categories(request):
    cats = EBookCategory.objects.filter(is_active=True).order_by("display_order", "name")
    return {
        "success": True,
        "data": [
            {
                "id": str(c.id),
                "name": c.name,
                "slug": c.slug,
                "icon_url": _resolve_cover_url(c.icon_url) or "",
                "display_order": c.display_order,
            }
            for c in cats
        ]
    }


@router.get("/authors")
def list_authors(request):
    authors = EBookAuthor.objects.filter(is_active=True).order_by("name")
    return {
        "success": True,
        "data": [
            {
                "id": str(a.id),
                "name": a.name,
                "slug": a.slug,
                "bio": a.bio,
                "avatar_url": _resolve_cover_url(a.avatar_url) or "",
            }
            for a in authors
        ]
    }


@router.get("/ebooks", summary="List published e-books")
@router.get("/catalog/ebooks", summary="Alias for E-Book Catalog list")
def list_ebooks(request, category: str = None, author: str = None, search: str = None):
    qs = (
        EBook.objects.filter(status="PUBLISHED")
        .select_related("category", "author")
        .annotate(
            sales_count=models.Count(
                "entitlements",
                filter=models.Q(entitlements__status="ACTIVE"),
                distinct=True,
            )
        )
        .order_by("-published_at", "-created_at")
    )
    if category:
        qs = qs.filter(category__slug=category)
    if author:
        qs = qs.filter(author__slug=author)
    if search:
        qs = qs.filter(title__icontains=search)

    items = []
    for b in qs:
        cover_url = _resolve_cover_url(b.cover_image_url)

        items.append({
            "id": str(b.id),
            "title": b.title,
            "slug": b.slug,
            "category": {"id": str(b.category.id), "name": b.category.name, "slug": b.category.slug},
            "category_name": b.category.name,
            "category_slug": b.category.slug,
            "author": {"id": str(b.author.id), "name": b.author.name, "slug": b.author.slug},
            "author_name": b.author.name,
            "author_slug": b.author.slug,
            "regular_price": str(b.regular_price),
            "sale_price": str(b.sale_price) if b.sale_price else str(b.regular_price),
            "cover_image_url": cover_url,
            "total_pages": b.total_pages,
            "is_downloadable": b.is_downloadable,
            "storage_provider": b.storage_provider,
            "sales_count": int(getattr(b, "sales_count", 0) or 0),
            "published_at": b.published_at.isoformat() if b.published_at else b.created_at.isoformat(),
        })

    return {
        "success": True,
        "data": items
    }


def get_ebook_by_id_or_slug(ebook_id: str) -> EBook:
    book = None
    try:
        val = uuid.UUID(str(ebook_id))
        book = EBook.objects.filter(id=val).first()
    except (ValueError, AttributeError):
        pass
    if not book:
        book = EBook.objects.filter(slug=str(ebook_id)).first()
    if not book:
        raise NotFoundException(message="ই-বুকটি পাওয়া যায়নি।")
    return book


def _select_ebook_file(
    book: EBook,
    file_id: Optional[str] = None,
    is_sample: Optional[bool] = None,
) -> Optional[EBookFile]:
    """Selects a specific EBookFile by ID, explicit sample flag, or full-book priority."""
    if file_id:
        try:
            f_uuid = uuid.UUID(str(file_id))
            matched = book.files.filter(id=f_uuid).first()
            if matched:
                return matched
        except (ValueError, AttributeError):
            pass

    if is_sample is True:
        return book.files.filter(is_sample=True).order_by("-uploaded_at").first()
    if is_sample is False:
        return book.files.filter(is_sample=False).order_by("-uploaded_at").first()

    active_file = book.files.filter(is_sample=False).order_by("-uploaded_at").first()
    if not active_file:
        active_file = book.files.order_by("-uploaded_at").first()
    return active_file


_BN_TO_EN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def _parse_sample_pages_spec(spec: str) -> List[int]:
    """
    Parses a sample page specification like '1-5' or '1, 3, 5, 10-12' (supports Bengali digits).
    Returns sorted unique 1-based page numbers (max 200 pages).
    """
    cleaned = (spec or "").translate(_BN_TO_EN_DIGITS).strip()
    if not cleaned:
        return []

    pages_set = set()
    for raw_part in cleaned.split(","):
        part = raw_part.strip()
        if not part:
            continue
        if "-" in part:
            bounds = [b.strip() for b in part.split("-", 1)]
            if len(bounds) != 2 or not bounds[0].isdigit() or not bounds[1].isdigit():
                raise PorasunaException(
                    code="INVALID_SAMPLE_PAGES",
                    message=f"অবৈধ পৃষ্ঠা রেঞ্জ '{part}'। উদাহরণ: 1-5 অথবা 1, 3, 5, 10-12",
                    status=400,
                )
            start_p, end_p = int(bounds[0]), int(bounds[1])
            if start_p < 1 or end_p < start_p:
                raise PorasunaException(
                    code="INVALID_SAMPLE_PAGES",
                    message=f"অবৈধ পৃষ্ঠা রেঞ্জ '{part}'। শুরুর পৃষ্ঠা ১ বা তার বেশি এবং শেষের পৃষ্ঠার চেয়ে ছোট বা সমান হতে হবে।",
                    status=400,
                )
            if (end_p - start_p + 1) > 200 or len(pages_set) + (end_p - start_p + 1) > 200:
                raise PorasunaException(
                    code="INVALID_SAMPLE_PAGES",
                    message="নমুনা প্রিভিউতে সর্বোচ্চ ২০০টি পৃষ্ঠা নির্ধারণ করা যাবে।",
                    status=400,
                )
            for p in range(start_p, end_p + 1):
                pages_set.add(p)
        else:
            if not part.isdigit() or int(part) < 1:
                raise PorasunaException(
                    code="INVALID_SAMPLE_PAGES",
                    message=f"অবৈধ পৃষ্ঠা নম্বর '{part}'। উদাহরণ: 1-5 অথবা 1, 3, 5, 10-12",
                    status=400,
                )
            if len(pages_set) >= 200:
                raise PorasunaException(
                    code="INVALID_SAMPLE_PAGES",
                    message="নমুনা প্রিভিউতে সর্বোচ্চ ২০০টি পৃষ্ঠা নির্ধারণ করা যাবে।",
                    status=400,
                )
            pages_set.add(int(part))

    return sorted(pages_set)


def _extract_pdf_sample_bytes(pdf_bytes: bytes, page_numbers_1based: List[int]) -> bytes:
    """Extracts only the specified 1-based pages from a PDF into a new in-memory PDF."""
    import pypdf
    reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
    total = len(reader.pages)
    writer = pypdf.PdfWriter()
    added = 0
    for p in page_numbers_1based:
        if 1 <= p <= total:
            writer.add_page(reader.pages[p - 1])
            added += 1
    if added == 0 and total > 0:
        writer.add_page(reader.pages[0])
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


@router.get("/ebooks/{ebook_id}", summary="Get e-book details by ID or Slug")
@router.get("/catalog/ebooks/{ebook_id}", summary="Alias for Catalog E-Book details")
def get_ebook_details(request, ebook_id: str, file_id: Optional[str] = None, is_sample: Optional[bool] = None):
    book = get_ebook_by_id_or_slug(ebook_id)
    viewer = get_optional_auth_user(request)
    if book.status != "PUBLISHED" and not (viewer and is_admin_or_staff(viewer)):
        raise NotFoundException(message="ই-বুকটি পাওয়া যায়নি।")
    cover_url = _resolve_cover_url(book.cover_image_url)

    active_file = _select_ebook_file(book, file_id=file_id, is_sample=is_sample)
    if not active_file and is_sample is True:
        active_file = book.files.order_by("-uploaded_at").first()
    file_format = active_file.file_format if active_file else "html"

    parsed_sample_pages: List[int] = []
    if is_sample is True and book.sample_pages_spec:
        try:
            parsed_sample_pages = _parse_sample_pages_spec(book.sample_pages_spec)
        except Exception:
            parsed_sample_pages = []

    effective_is_sample = bool(active_file.is_sample) if active_file else bool(is_sample)
    if is_sample is True:
        effective_is_sample = True

    effective_total_pages = book.total_pages or 1
    if is_sample is True and (not active_file or not active_file.is_sample) and parsed_sample_pages:
        effective_total_pages = len(parsed_sample_pages)

    return {
        "success": True,
        "data": {
            "id": str(book.id),
            "title": book.title,
            "slug": book.slug,
            "file_format": file_format,
            "selected_file_id": str(active_file.id) if active_file else None,
            "is_sample": effective_is_sample,
            "sample_pages_spec": (book.sample_pages_spec or "") if (is_sample is True and (not active_file or not active_file.is_sample)) else (book.sample_pages_spec or ""),
            "category": {"id": str(book.category.id), "name": book.category.name, "slug": book.category.slug} if book.category else None,
            "category_name": book.category.name if book.category else "",
            "category_slug": book.category.slug if book.category else "",
            "author": {"id": str(book.author.id), "name": book.author.name, "slug": book.author.slug, "bio": book.author.bio} if book.author else None,
            "author_name": book.author.name if book.author else "",
            "author_slug": book.author.slug if book.author else "",
            "regular_price": str(book.regular_price),
            "sale_price": str(book.sale_price) if book.sale_price else str(book.regular_price),
            "description": book.description,
            "cover_image_url": cover_url,
            "total_pages": effective_total_pages,
            "is_downloadable": book.is_downloadable,
            "storage_provider": book.storage_provider,
            "status": book.status,
            "published_at": book.published_at.isoformat() if book.published_at else None,
        }
    }


# -----------------------------------------------------------------------------
# 2. Dual Storage Upload & Admin Endpoints (Step 5)
# -----------------------------------------------------------------------------

def _estimate_page_count(content: bytes, fmt: str, total_size: Optional[int] = None) -> int:
    """Estimates page count for PDF or HTML bytes consistently across upload & link flows."""
    if fmt == "pdf":
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(content))
            if len(reader.pages) > 0:
                return len(reader.pages)
        except Exception:
            pass
        pages = len(re.findall(rb'/Type\s*/Page(?!\w)', content))
        if pages == 0:
            count_match = re.search(rb'/Count\s+(\d+)', content)
            pages = int(count_match.group(1)) if count_match else 1
        return max(1, pages)

    headings = len(re.findall(rb'<h[1-3][^>]*>', content, re.IGNORECASE))
    effective_len = total_size if total_size is not None else len(content)
    return max(1, headings if headings > 1 else max(1, effective_len // 3000))


def _inspect_storage_stream_metadata(storage_provider: str, file_ref: str, fallback_fmt: str = "pdf") -> Dict[str, Any]:
    """Reads a storage provider stream to extract format, exact byte size, SHA-256, and page count."""
    provider = get_storage_provider(storage_provider)
    hasher = hashlib.sha256()
    size_bytes = 0
    head = b""
    buf = io.BytesIO()
    max_mem_bytes = 32 * 1024 * 1024

    for chunk in provider.download_stream(file_ref):
        if not chunk:
            continue
        if len(head) < 512:
            head += chunk[: 512 - len(head)]
        hasher.update(chunk)
        size_bytes += len(chunk)
        if buf.tell() < max_mem_bytes:
            buf.write(chunk[: max_mem_bytes - buf.tell()])

    fmt, _, _ = _detect_content_type_from_bytes(head, fallback_fmt)
    pages = _estimate_page_count(buf.getvalue(), fmt, total_size=size_bytes) if size_bytes > 0 else 1
    return {
        "file_format": fmt,
        "file_size_bytes": size_bytes,
        "sha256_hash": hasher.hexdigest(),
        "total_pages": pages,
    }


def _sync_local_cached_file_metadata(f: EBookFile) -> None:
    """Self-heals 0 B EBookFile records from already-cached local vault/Drive disk files (no network I/O)."""
    if (f.file_size_bytes or 0) > 0 or not f.file_path_or_id:
        return
    try:
        target_path = None
        if f.storage_provider == "server_local":
            local_prov = get_storage_provider("server_local")
            cand = local_prov._get_absolute_path(f.file_path_or_id)
            if not cand.exists() and "vault" in f.file_path_or_id:
                clean_rel = f.file_path_or_id.split("vault", 1)[-1].lstrip("/\\")
                cand = local_prov.base_dir / clean_rel
            if cand.exists() and cand.is_file():
                target_path = str(cand)
        else:
            clean_id = f.file_path_or_id.strip().split("?")[0].split("&")[0].rstrip("/")
            if "/file/d/" in clean_id:
                clean_id = clean_id.split("/file/d/")[-1].split("/")[0]
            elif "/" in clean_id:
                clean_id = clean_id.split("/")[-1]
            if clean_id.endswith((".pdf", ".html", ".htm")):
                clean_id = clean_id.rsplit(".", 1)[0]
            safe_name = os.path.basename(clean_id)
            if safe_name:
                base_storage = os.path.join(getattr(settings, "BASE_DIR", "."), "data", "ebook_storage")
                for sub in ("simulated_drive", "vault"):
                    root = os.path.realpath(os.path.join(base_storage, sub))
                    for ext in (".html", ".htm", ".pdf", ""):
                        cand = os.path.realpath(os.path.join(root, f"{safe_name}{ext}"))
                        if cand.startswith(root + os.sep) and os.path.isfile(cand):
                            target_path = cand
                            break
                    if target_path:
                        break

        if not target_path:
            return

        hasher = hashlib.sha256()
        size_bytes = 0
        head = b""
        buf = io.BytesIO()
        max_mem_bytes = 32 * 1024 * 1024
        with open(target_path, "rb") as fp:
            while True:
                chunk = fp.read(65536)
                if not chunk:
                    break
                if len(head) < 512:
                    head += chunk[: 512 - len(head)]
                hasher.update(chunk)
                size_bytes += len(chunk)
                if buf.tell() < max_mem_bytes:
                    buf.write(chunk[: max_mem_bytes - buf.tell()])

        if size_bytes > 0:
            fmt, _, _ = _detect_content_type_from_bytes(head, f.file_format)
            pages = _estimate_page_count(buf.getvalue(), fmt, total_size=size_bytes)
            EBookFile.objects.filter(id=f.id).update(
                file_size_bytes=size_bytes,
                sha256_hash=hasher.hexdigest(),
                file_format=fmt,
            )
            f.file_size_bytes = size_bytes
            f.sha256_hash = hasher.hexdigest()
            f.file_format = fmt
            if not f.is_sample and f.ebook and (f.ebook.total_pages or 0) <= 1 and pages > 1:
                EBook.objects.filter(id=f.ebook.id).update(total_pages=pages)
                f.ebook.total_pages = pages
    except Exception:
        pass


@router.post("/admin/ebooks/{ebook_id}/upload")
def upload_ebook_file(
    request,
    ebook_id: uuid.UUID,
    file: UploadedFile = File(...),
    storage_provider: str = Form("server_local"),
    is_sample: bool = Form(False),
):
    """
    Accepts multipart form-data upload for an e-book.
    Validates PDF/HTML format with bounded size, calculates SHA-256, extracts total pages,
    transfers to selected storage engine, creates/updates EBookFile record,
    and updates EBook total_pages and storage_provider.
    """
    check_capability(request, "ebooks.upload_and_delete")

    ebook = get_object_or_404(EBook, id=ebook_id)

    filename = file.name or "ebook.pdf"
    content = _read_uploaded_bounded(
        file,
        MAX_EBOOK_UPLOAD_BYTES,
        too_large_code="FILE_TOO_LARGE",
        too_large_message="ই-বুক ফাইলের আকার সর্বোচ্চ ১৫০ মেগাবাইট হতে পারবে।",
        too_large_status=422,
    )
    if len(content) == 0:
        raise PorasunaException(
            code="VALIDATION_ERROR",
            message="আপলোডকৃত ফাইলটি খালি।",
            status=422
        )

    # Validate actual PDF magic bytes or explicit HTML document
    head_l = content[:2048].lstrip().lower()
    is_pdf = content.lstrip().startswith(b"%PDF")
    is_html = filename.lower().endswith((".html", ".htm")) and (b"<html" in head_l or b"<!doctype html" in head_l)
    if not is_pdf and not is_html:
        raise PorasunaException(
            code="VALIDATION_ERROR",
            message="শুধুমাত্র বৈধ PDF অথবা HTML ফরম্যাটের বই আপলোড করা যাবে।",
            status=422
        )
    file_format = "html" if is_html else "pdf"

    # Extract total page count
    pages = _estimate_page_count(content, file_format)

    file.seek(0)
    provider_type = (storage_provider or "server_local").lower().strip()
    provider = get_storage_provider(provider_type)

    upload_result = provider.upload_file(file, filename)
    storage_file_id = upload_result["storage_file_id"]
    size_bytes = upload_result["size_bytes"]
    sha256 = upload_result["sha256"]

    existing_file = EBookFile.objects.filter(ebook=ebook, is_sample=is_sample).order_by("-uploaded_at").first()
    if existing_file:
        existing_file.storage_provider = provider_type
        existing_file.file_path_or_id = storage_file_id
        existing_file.file_format = file_format
        existing_file.file_size_bytes = size_bytes
        existing_file.sha256_hash = sha256
        existing_file.save()
        ebook_file = existing_file
    else:
        ebook_file = EBookFile.objects.create(
            ebook=ebook,
            is_sample=is_sample,
            storage_provider=provider_type,
            file_path_or_id=storage_file_id,
            file_format=file_format,
            file_size_bytes=size_bytes,
            sha256_hash=sha256,
        )

    if not is_sample:
        ebook.total_pages = pages
        ebook.storage_provider = provider_type
        ebook.save(update_fields=["total_pages", "storage_provider", "updated_at"])

    return JsonResponse({
        "success": True,
        "data": {
            "file_id": str(ebook_file.id),
            "storage_provider": provider_type,
            "storage_reference": storage_file_id,
            "file_size_bytes": size_bytes,
            "sha256_hash": sha256,
            "total_pages": pages,
            "is_sample": is_sample,
            "health_status": "VERIFIED"
        }
    }, status=201)


class AdminStorageConnectionSchema(Schema):
    id: str
    provider: str
    base_path_or_folder_id: str
    is_active: Optional[bool] = True
    credentials_json: Optional[Dict[str, Any]] = None


class AdminUpdateStorageConnectionSchema(Schema):
    provider: Optional[str] = None
    base_path_or_folder_id: Optional[str] = None
    is_active: Optional[bool] = None
    credentials_json: Optional[Dict[str, Any]] = None


@router.get("/admin/storage/connections")
def list_storage_connections(request):
    """
    Returns active storage connections, health status, and live usage metrics.
    """
    user = check_capability(request, ("ebooks.view_and_edit", "settings.system_configuration"))

    connections = StorageConnection.objects.all().order_by("id")
    data = []
    for conn in connections:
        files_qs = EBookFile.objects.filter(storage_provider=conn.provider)
        files_count = files_qs.count()
        books_count = EBook.objects.filter(storage_provider=conn.provider).count()
        total_size_bytes = sum((f.file_size_bytes or 0) for f in files_qs)
        data.append({
            "id": conn.id,
            "provider": conn.provider,
            "base_path_or_folder_id": conn.base_path_or_folder_id,
            "is_active": conn.is_active,
            "health_status": conn.health_status,
            "has_credentials": bool(conn.credentials_json),
            "files_count": files_count,
            "books_count": books_count,
            "total_size_bytes": total_size_bytes,
            "last_checked_at": conn.last_checked_at.isoformat() if conn.last_checked_at else None,
        })

    return {
        "success": True,
        "data": data
    }


@router.post("/admin/storage/connections", summary="Create or register a storage connection")
def create_storage_connection(request, payload: AdminStorageConnectionSchema):
    check_capability(request, ("ebooks.upload_and_delete", "settings.system_configuration"))
    conn_id = payload.id.strip()
    if not conn_id:
        raise PorasunaException(code="INVALID_ID", message="কানেকশন আইডি আবশ্যক।", status=400)
    if payload.provider not in ("google_drive", "server_local"):
        raise PorasunaException(code="INVALID_PROVIDER", message="সঠিক স্টোরেজ প্রোভাইডার নির্বাচন করুন।", status=400)
    if StorageConnection.objects.filter(id=conn_id).exists():
        raise PorasunaException(code="DUPLICATE_ID", message="এই আইডির স্টোরেজ কানেকশন ইতোমধ্যে রয়েছে।", status=400)

    conn = StorageConnection.objects.create(
        id=conn_id,
        provider=payload.provider,
        base_path_or_folder_id=payload.base_path_or_folder_id.strip(),
        is_active=True if payload.is_active is None else payload.is_active,
        credentials_json=payload.credentials_json,
        health_status="HEALTHY",
    )
    return build_success_envelope({
        "id": conn.id,
        "message": "নতুন স্টোরেজ কানেকশন সফলভাবে যুক্ত হয়েছে।"
    }, request=request)


@router.post("/admin/storage/connections/test")
def test_storage_connections(request):
    """
    Tests connectivity and latency for Google Drive and Server Storage adapters.
    Updates StorageConnection health status in database.
    """
    user = check_capability(request, ("ebooks.upload_and_delete", "settings.system_configuration"))

    results = {}
    now = timezone.now()

    # 1. Server Local Storage
    try:
        local_prov = get_storage_provider("server_local")
        local_health = local_prov.check_health()
        StorageConnection.objects.filter(provider="server_local").update(
            health_status=local_health.get("status", "HEALTHY"),
            last_checked_at=now
        )
        results["server_local"] = local_health
    except Exception as e:
        results["server_local"] = {"status": "DOWN", "error": str(e)}

    # 2. Google Drive Storage
    try:
        drive_prov = get_storage_provider("google_drive")
        drive_health = drive_prov.check_health()
        StorageConnection.objects.filter(provider="google_drive").update(
            health_status=drive_health.get("status", "HEALTHY"),
            last_checked_at=now
        )
        results["google_drive"] = drive_health
    except Exception as e:
        results["google_drive"] = {"status": "DOWN", "error": str(e)}

    return {
        "success": True,
        "data": results
    }


@router.patch("/admin/storage/connections/{conn_id}", summary="Update a storage connection")
def update_storage_connection(request, conn_id: str, payload: AdminUpdateStorageConnectionSchema):
    check_capability(request, ("ebooks.upload_and_delete", "settings.system_configuration"))
    conn = StorageConnection.objects.filter(id=conn_id).first()
    if not conn:
        raise NotFoundException(details={"message": "স্টোরেজ কানেকশন পাওয়া যায়নি।"})

    if payload.provider is not None and payload.provider in ("google_drive", "server_local"):
        conn.provider = payload.provider
    if payload.base_path_or_folder_id is not None:
        conn.base_path_or_folder_id = payload.base_path_or_folder_id.strip()
    if payload.is_active is not None:
        conn.is_active = payload.is_active
    if payload.credentials_json is not None:
        conn.credentials_json = payload.credentials_json

    conn.save()
    return build_success_envelope({
        "id": conn.id,
        "message": "স্টোরেজ কানেকশন আপডেট করা হয়েছে।"
    }, request=request)


@router.delete("/admin/storage/connections/{conn_id}", summary="Delete a storage connection")
def delete_storage_connection(request, conn_id: str):
    check_capability(request, ("ebooks.upload_and_delete", "settings.system_configuration"))
    conn = StorageConnection.objects.filter(id=conn_id).first()
    if not conn:
        raise NotFoundException(details={"message": "স্টোরেজ কানেকশন পাওয়া যায়নি।"})
    conn.delete()
    return build_success_envelope({"message": "স্টোরেজ কানেকশন মুছে ফেলা হয়েছে।"}, request=request)


# -----------------------------------------------------------------------------
# 3. Secure Reader Token & Streaming Chunk Service (Step 6)
# -----------------------------------------------------------------------------

def is_admin_or_staff(user: User) -> bool:
    """Checks whether the user has administrator or staff privileges to read any book."""
    if not user:
        return False
    if getattr(user, "is_staff", False) or getattr(user, "is_superuser", False):
        return True
    if hasattr(user, "user_roles") and user.user_roles.filter(
        role_id__in=["SUPER_ADMIN", "SUPERADMIN", "ADMIN", "SUPPORT", "SUPPORT_AGENT", "STAFF"]
    ).exists():
        return True
    if hasattr(user, "roles") and user.roles.filter(
        id__in=["SUPER_ADMIN", "SUPERADMIN", "ADMIN", "SUPPORT", "SUPPORT_AGENT", "STAFF"]
    ).exists():
        return True
    return False


def _resolve_reader_fingerprint(request) -> str:
    """
    Resolves the requester's device fingerprint consistently across token
    issuance and stream verification. Uses X-Device-Fingerprint / cookie when
    provided, or falls back to a server-bound User-Agent + IP SHA-256 digest
    instead of a global static string.
    """
    explicit_fp = (
        request.headers.get("X-Device-Fingerprint")
        or getattr(request, "device_fingerprint", None)
        or request.COOKIES.get("device_fingerprint")
        or ""
    ).strip()
    if explicit_fp:
        return explicit_fp

    ua = (request.META.get("HTTP_USER_AGENT") or "").strip()
    from apps.core_platform.network import get_trusted_client_ip
    ip = get_trusted_client_ip(request)
    digest = hashlib.sha256(f"{ua}|{ip}".encode("utf-8")).hexdigest()[:32]
    return f"srv:{digest}"


def _build_forensic_meta(
    user: User,
    active_file: EBookFile,
    active_entitlement: Optional[BookEntitlement] = None,
    is_admin_preview: bool = False,
) -> Tuple[str, Dict[str, Any]]:
    """Builds forensic buyer identity string and structured metadata for watermarks."""
    buyer_name = (user.get_full_name() or "").strip() or user.email or f"UID:{str(user.id)[:8]}"
    buyer_contact = (user.phone or user.email or "").strip()
    order_obj = active_entitlement.order if active_entitlement else None
    order_id = str(order_obj.id) if order_obj else None
    order_number = (getattr(order_obj, "order_number", None) or "").strip() or None

    parts = []
    if is_admin_preview:
        parts.append("ADMIN PREVIEW")
    if buyer_name:
        parts.append(buyer_name)
    if buyer_contact and buyer_contact != buyer_name:
        parts.append(buyer_contact)
    if order_number:
        parts.append(f"Order#{order_number}")
    elif is_admin_preview:
        parts.append(f"File#{str(active_file.id)[:8]}")

    watermark_text = "PORASUNA.COM SECURE DRM"
    try:
        from apps.core_platform.models import PlatformSetting
        eb_conf = PlatformSetting.objects.filter(id="frontend_ebooks_config").first()
        if eb_conf and isinstance(eb_conf.value, dict) and eb_conf.value.get("watermark_text"):
            watermark_text = str(eb_conf.value.get("watermark_text")).strip()
    except Exception:
        pass

    reader_identity = " • ".join(parts) if parts else f"UID:{str(user.id)[:8]}"
    meta = {
        "buyer_name": buyer_name,
        "buyer_contact": buyer_contact,
        "order_id": order_id,
        "order_number": order_number or (f"ADMIN-{str(active_file.id)[:8]}" if is_admin_preview else None),
        "file_id": str(active_file.id),
        "watermark_text": watermark_text,
        "issued_at": timezone.now().strftime("%Y-%m-%d %H:%M UTC"),
        "is_admin_preview": bool(is_admin_preview),
    }
    return reader_identity, meta


def _issue_reader_session_token(
    request,
    user: User,
    ebook: EBook,
    active_file: EBookFile,
    active_entitlement: Optional[BookEntitlement] = None,
    is_admin_preview: bool = False,
) -> Dict[str, Any]:
    """Issues a short-lived signed stream token plus per-session AES-256-GCM key."""
    can_download = bool(ebook.is_downloadable) or bool(
        active_entitlement and active_entitlement.is_download_allowed
    )
    if is_admin_preview:
        can_download = can_download or is_admin_or_staff(user)

    reader_identity, forensic_meta = _build_forensic_meta(
        user=user,
        active_file=active_file,
        active_entitlement=active_entitlement,
        is_admin_preview=is_admin_preview,
    )
    fingerprint = _resolve_reader_fingerprint(request)
    file_format = active_file.file_format

    ttl_seconds = 900
    jti = uuid.uuid4().hex
    k_nonce = secrets.token_hex(16)
    payload = {
        "jti": jti,
        "k_nonce": k_nonce,
        "user_id": str(user.id),
        "ebook_id": str(ebook.id),
        "file_id": str(active_file.id),
        "is_sample": bool(active_file.is_sample),
        "is_download_allowed": bool(can_download and not active_file.is_sample),
        "is_admin_preview": bool(is_admin_preview),
        "order_number": forensic_meta.get("order_number") or "",
        "device_fingerprint": fingerprint,
    }

    stream_token = sign_payload(payload, token_type="reader_stream", expires_in=ttl_seconds)
    session_key = derive_session_cipher_key(
        jti=jti,
        user_id=str(user.id),
        file_id=str(active_file.id),
        device_fingerprint=fingerprint,
        k_nonce=k_nonce,
    )
    expires_at = (timezone.now() + timedelta(seconds=ttl_seconds)).isoformat()

    return {
        "stream_token": stream_token,
        "cipher_key": base64.b64encode(session_key).decode("ascii"),
        "expires_at": expires_at,
        "stream_url": f"/api/v1/ebooks/{ebook.id}/read-stream?token={stream_token}",
        "cipher_stream_url": f"/api/v1/ebooks/{ebook.id}/cipher-stream?token={stream_token}",
        "file_format": file_format,
        "file_id": str(active_file.id),
        "is_sample": bool(active_file.is_sample),
        "is_downloadable": bool(can_download and not active_file.is_sample),
        "reader_identity": reader_identity,
        "forensic_meta": forensic_meta,
    }


@router.get("/ebooks/{ebook_id}/read-token")
def generate_read_token(request, ebook_id: str, file_id: Optional[str] = None, is_sample: Optional[bool] = None):
    """
    Generates a cryptographically signed HMAC-SHA256 reader token with 15-minute TTL.
    Strictly verifies customer BookEntitlement (or admin staff privileges).
    Binds device fingerprint, target file_id (sample vs full), and AES-256-GCM session key.
    """
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)

    is_admin = is_admin_or_staff(user)
    active_entitlement = BookEntitlement.objects.filter(
        user=user,
        ebook=ebook,
        status="ACTIVE"
    ).select_related("order").first()

    if not is_admin and not active_entitlement:
        raise PorasunaException(
            code="FORBIDDEN",
            message="আপনার এই বইটি পড়ার সক্রিয় অধিকার বা লাইব্রেরি লাইসেন্স নেই। অনুগ্রহ করে বইটি কিনুন।",
            status=403
        )

    active_file = _select_ebook_file(ebook, file_id=file_id, is_sample=is_sample)
    if not active_file:
        raise PorasunaException(
            code="STORAGE_FILE_NOT_FOUND",
            message="ই-বুকের নির্বাচিত ফাইলটি পাওয়া যায়নি।",
            status=404
        )

    return {
        "success": True,
        "data": _issue_reader_session_token(
            request=request,
            user=user,
            ebook=ebook,
            active_file=active_file,
            active_entitlement=active_entitlement,
            is_admin_preview=False,
        ),
    }


def _detect_content_type_from_bytes(head: bytes, fallback_format: str) -> tuple[str, str, str]:
    """
    Sniffs leading bytes so an HTML document mislabeled as 'pdf' (or vice versa)
    always receives the accurate Content-Type header. Returns (fmt, content_type, ext).
    """
    stripped = head.lstrip()
    if stripped.startswith(b"%PDF"):
        return "pdf", "application/pdf", "pdf"
    lower_head = stripped[:512].lower()
    if (
        lower_head.startswith((b"<!doctype html", b"<html", b"<head", b"<meta", b"<style", b"<body"))
        or b"<html" in lower_head
    ):
        return "html", "text/html; charset=utf-8", "html"
    fmt = "html" if fallback_format == "html" else "pdf"
    return (fmt, "text/html; charset=utf-8", "html") if fmt == "html" else (fmt, "application/pdf", "pdf")


def _sync_ebook_file_format(ebook_file: EBookFile, detected_fmt: str) -> None:
    """Self-heals EBookFile.file_format in DB if byte sniffing reveals a mismatch."""
    if ebook_file.file_format != detected_fmt:
        try:
            ebook_file.file_format = detected_fmt
            ebook_file.save(update_fields=["file_format"])
        except Exception:
            pass


def _parse_http_range(range_header: str, file_size: int) -> Optional[tuple[int, int]]:
    """Parses RFC 7233 single byte range specifiers (`bytes=start-end`, `bytes=start-`, `bytes=-suffix`)."""
    if not range_header or file_size <= 0:
        return None
    m = re.match(r"^\s*bytes=(\d*)-(\d*)\s*$", range_header)
    if not m:
        return None
    start_str, end_str = m.group(1), m.group(2)
    if not start_str and not end_str:
        return None
    if not start_str:
        suffix = int(end_str)
        if suffix <= 0:
            return (-1, -1)
        start = max(0, file_size - suffix)
        end = file_size - 1
    else:
        start = int(start_str)
        end = int(end_str) if end_str else file_size - 1
        end = min(end, file_size - 1)
    if start < 0 or start >= file_size or end < start:
        return (-1, -1)
    return (start, end)


def _iter_file_range(abs_path: str, start: int, end: int, chunk_size: int = 65536):
    """Yields 64KB byte slices strictly within `[start, end]` inclusive."""
    remaining = end - start + 1
    with open(abs_path, "rb") as f:
        f.seek(start)
        while remaining > 0:
            to_read = min(chunk_size, remaining)
            chunk = f.read(to_read)
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


def _build_range_http_response(
    request,
    abs_path: str,
    ebook_file: EBookFile,
    slug_name: str,
    cache_control: str,
    xframe_exempt: bool,
    as_attachment: bool,
):
    """Builds a true HTTP 206 Partial Content or 200 OK response with Content-Length & Accept-Ranges."""
    file_size = os.path.getsize(abs_path)
    with open(abs_path, "rb") as head_f:
        head = head_f.read(512)
    fmt, content_type, ext = _detect_content_type_from_bytes(head, ebook_file.file_format)
    _sync_ebook_file_format(ebook_file, fmt)
    disposition_type = "attachment" if as_attachment else "inline"

    range_header = ""
    if request is not None:
        range_header = request.headers.get("Range") or request.META.get("HTTP_RANGE", "")

    parsed_range = _parse_http_range(range_header, file_size)
    if parsed_range == (-1, -1):
        resp_416 = HttpResponse(status=416)
        resp_416["Content-Range"] = f"bytes */{file_size}"
        resp_416["Accept-Ranges"] = "bytes"
        return resp_416

    if parsed_range is not None and not as_attachment:
        start, end = parsed_range
        length = end - start + 1
        response = StreamingHttpResponse(
            _iter_file_range(abs_path, start, end),
            status=206,
            content_type=content_type,
        )
        response["Content-Range"] = f"bytes {start}-{end}/{file_size}"
        response["Content-Length"] = str(length)
    else:
        response = StreamingHttpResponse(
            _iter_file_range(abs_path, 0, max(0, file_size - 1)),
            status=200,
            content_type=content_type,
        )
        response["Content-Length"] = str(file_size)

    response["Content-Disposition"] = f'{disposition_type}; filename="{slug_name}.{ext}"'
    response["Cache-Control"] = cache_control
    response["Pragma"] = "no-cache"
    response["Expires"] = "0"
    response["Accept-Ranges"] = "bytes"
    if xframe_exempt:
        response.xframe_options_exempt = True
    return response


def _stream_ebook_file(
    request,
    ebook: EBook,
    ebook_file: EBookFile,
    filename_prefix: str = "",
    cache_control: str = "private, no-cache, no-store, must-revalidate",
    xframe_exempt: bool = False,
    as_attachment: bool = False,
):
    """
    Streams an EBookFile from local vault or cloud storage while sniffing actual leading bytes
    and supporting RFC 7233 HTTP 206 Partial Content byte-range requests across both storage engines.
    """
    slug_name = f"{filename_prefix}{ebook.slug}"
    disposition_type = "attachment" if as_attachment else "inline"

    if ebook_file.storage_provider == "server_local":
        try:
            local_prov = get_storage_provider("server_local")
            abs_path = local_prov._get_absolute_path(ebook_file.file_path_or_id)
            if not abs_path.exists() or not abs_path.is_file():
                if "vault" in ebook_file.file_path_or_id:
                    clean_rel = ebook_file.file_path_or_id.split("vault", 1)[-1].lstrip("/\\")
                    alt_path = local_prov.base_dir / clean_rel
                    if alt_path.exists() and alt_path.is_file():
                        abs_path = alt_path
            if abs_path.exists() and abs_path.is_file():
                return _build_range_http_response(
                    request, str(abs_path), ebook_file, slug_name, cache_control, xframe_exempt, as_attachment
                )
        except Exception:
            pass

    provider = get_storage_provider(ebook_file.storage_provider)
    if hasattr(provider, "get_local_cached_path"):
        try:
            cached_path = provider.get_local_cached_path(ebook_file.file_path_or_id)
            if cached_path and os.path.isfile(cached_path):
                return _build_range_http_response(
                    request, cached_path, ebook_file, slug_name, cache_control, xframe_exempt, as_attachment
                )
        except Exception:
            pass

    raw_gen = provider.download_stream(ebook_file.file_path_or_id)
    first_chunk = next(raw_gen)
    fmt, content_type, ext = _detect_content_type_from_bytes(first_chunk, ebook_file.file_format)
    _sync_ebook_file_format(ebook_file, fmt)

    import itertools
    stream_generator = itertools.chain([first_chunk], raw_gen)
    response = StreamingHttpResponse(stream_generator, content_type=content_type)
    response["Content-Disposition"] = f'{disposition_type}; filename="{slug_name}.{ext}"'
    response["Cache-Control"] = cache_control
    response["Pragma"] = "no-cache"
    response["Expires"] = "0"
    if xframe_exempt:
        response.xframe_options_exempt = True
    return response


def _read_ebook_file_bytes(ebook_file: EBookFile) -> Tuple[bytes, str, str, str]:
    """Reads an EBookFile's bytes from local vault, cache, or remote provider and sniffs format."""
    candidate_path = None
    if ebook_file.storage_provider == "server_local":
        try:
            local_prov = get_storage_provider("server_local")
            abs_path = local_prov._get_absolute_path(ebook_file.file_path_or_id)
            if not abs_path.exists() or not abs_path.is_file():
                if "vault" in ebook_file.file_path_or_id:
                    clean_rel = ebook_file.file_path_or_id.split("vault", 1)[-1].lstrip("/\\")
                    abs_path = local_prov._get_absolute_path(clean_rel)
            if abs_path.exists() and abs_path.is_file():
                candidate_path = str(abs_path)
        except Exception:
            candidate_path = None

    provider = get_storage_provider(ebook_file.storage_provider)
    if candidate_path is None and hasattr(provider, "get_local_cached_path"):
        try:
            cached = provider.get_local_cached_path(ebook_file.file_path_or_id)
            if cached and os.path.isfile(cached):
                candidate_path = cached
        except Exception:
            candidate_path = None

    if candidate_path is not None:
        with open(candidate_path, "rb") as f:
            raw_bytes = f.read()
    else:
        raw_bytes = b"".join(chunk for chunk in provider.download_stream(ebook_file.file_path_or_id) if chunk)

    fmt, content_type, ext = _detect_content_type_from_bytes(raw_bytes[:512], ebook_file.file_format)
    _sync_ebook_file_format(ebook_file, fmt)
    return raw_bytes, fmt, content_type, ext


def _verify_stream_request_token(request, ebook_id: str, token: str):
    """
    Validates signed stream token, e-book binding, device fingerprint, active user,
    and active entitlement. Returns (ebook, ebook_file, user, payload, request_fp) or HttpResponseForbidden.
    """
    if not token:
        return HttpResponseForbidden("Stream token is required.")

    ebook = get_ebook_by_id_or_slug(ebook_id)
    payload = verify_token(token, expected_type="reader_stream")
    if not payload:
        return HttpResponseForbidden("Invalid or expired stream token.")

    if payload.get("ebook_id") != str(ebook.id):
        return HttpResponseForbidden("Stream token does not match requested e-book.")

    token_fp = (payload.get("device_fingerprint") or "").strip()
    request_fp = _resolve_reader_fingerprint(request)
    if not token_fp or not request_fp or not hmac.compare_digest(token_fp, request_fp):
        return HttpResponseForbidden("Stream token device fingerprint mismatch.")

    user_id = payload.get("user_id")
    user = User.objects.filter(id=user_id, is_active=True).first()
    if not user:
        return HttpResponseForbidden("User associated with token not found or inactive.")

    if not is_admin_or_staff(user):
        has_entitlement = BookEntitlement.objects.filter(
            user=user,
            ebook=ebook,
            status="ACTIVE"
        ).exists()
        if not has_entitlement:
            return HttpResponseForbidden("Entitlement revoked or inactive.")

    token_file_id = payload.get("file_id")
    token_is_sample = payload.get("is_sample") if "is_sample" in payload else None
    ebook_file = _select_ebook_file(ebook, file_id=token_file_id, is_sample=token_is_sample)
    if not ebook_file:
        raise PorasunaException(
            code="STORAGE_FILE_NOT_FOUND",
            message="ই-বুকের কোনো ফাইল পাওয়া যায়নি।",
            status=404
        )

    return ebook, ebook_file, user, payload, request_fp


@router.get("/ebooks/{ebook_id}/read-stream")
def read_stream(request, ebook_id: str, token: str = None, download: bool = False):
    """
    Streams encrypted / private PDF or HTML bytes in chunks (with HTTP 206 Range support).
    When download=true is permitted, streams clean DRM-authorized copy without visible watermarks.
    """
    verified = _verify_stream_request_token(request, ebook_id, token)
    if isinstance(verified, HttpResponseForbidden):
        return verified
    ebook, ebook_file, user, payload, _request_fp = verified

    # Verify download permission if download=true requested
    active_entitlement = None
    if download:
        active_entitlement = BookEntitlement.objects.filter(
            user=user, ebook=ebook, status="ACTIVE"
        ).select_related("order").first()
        can_dl = bool(payload.get("is_download_allowed")) and (
            bool(payload.get("is_admin_preview") and is_admin_or_staff(user))
            or bool(ebook.is_downloadable)
            or bool(active_entitlement and active_entitlement.is_download_allowed)
        )
        if not can_dl:
            return HttpResponseForbidden("Download is not permitted for this e-book.")

    try:
        if download:
            resp = _stream_ebook_file(request, ebook, ebook_file, as_attachment=True)
            resp["X-Content-Type-Options"] = "nosniff"
            resp["X-Frame-Options"] = "DENY"
            return resp

        return _stream_ebook_file(request, ebook, ebook_file, as_attachment=False)
    except Exception as ex:
        # If the failed book is an HTML e-book, return a clean Bengali HTML error card
        if ebook_file.file_format == 'html':
            html_err = f"""<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="UTF-8">
<style>
body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 40px 20px; text-align: center; color: #334155; }}
.box {{ max-width: 620px; margin: 40px auto; padding: 32px; border-radius: 12px; background: #fff1f2; border: 1px solid #fecdd3; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1); }}
h2 {{ color: #e11d48; margin-top: 0; font-size: 22px; }}
p {{ line-height: 1.7; font-size: 15px; margin: 12px 0; text-align: left; }}
.highlight {{ background: #fef08a; padding: 2px 6px; border-radius: 4px; font-weight: 600; }}
</style>
</head>
<body>
<div class="box">
  <h2>⚠️ ই-বুক কন্টেন্ট লোড করা যায়নি</h2>
  <p><strong>বইয়ের শিরোনাম:</strong> {ebook.title}</p>
  <p>১. <strong>গুগল ড্রাইভ লিংক ব্যবহার করলে:</strong> গুগল ড্রাইভে ফাইলটির <span class="highlight">Share</span> সেটিংসে গিয়ে <em>'Anyone with the link' (Viewer)</em> দিন এবং ড্রাইভের সেটিংস আইকন ⚙️ থেকে <em>'Viewers and commenters can see the option to download, print, and copy'</em> অপশনটি চালু রাখুন।</p>
  <p>২. <strong>অথবা সরাসরি ফাইল আপলোড (সবচেয়ে সুবিধাজনক):</strong> অ্যাডমিন প্যানেল থেকে <em>'সরাসরি ফাইল আপলোড (PDF / HTML)'</em> অপশন ব্যবহার করে আপনার কম্পিউটার থেকে সরাসরি <code>.html</code> ফাইলটি আপলোড করুন। এতে কোনো গুগল ড্রাইভ লিংকের পারমিশন সমস্যার ঝামেলা থাকে না এবং ৯৮% সার্ভার স্টোরেজ বাঁচে।</p>
</div>
</body>
</html>"""
            response = HttpResponse(html_err.encode('utf-8'), content_type="text/html; charset=utf-8")
            response["Cache-Control"] = "private, no-cache, no-store, must-revalidate"
            return response

        return JsonResponse(
            {
                "success": False,
                "error": {
                    "code": "STORAGE_FILE_UNREACHABLE",
                    "message": "পিডিএফ মূল ফাইলটি লোড করা সম্ভব হয়নি। স্টোরেজ বা গুগল ড্রাইভ লিংক যাচাই করুন।",
                },
            },
            status=404,
        )


@router.get("/ebooks/{ebook_id}/cipher-stream", summary="AES-256-GCM encrypted in-memory & offline e-book stream")
def cipher_stream_endpoint(request, ebook_id: str, token: str = None):
    """
    Encrypts the target e-book payload using the ephemeral per-session 256-bit
    AES-GCM key bound to token JTI, file_id, and requester device fingerprint.
    Enables zero-blob-URL in-memory DOM mounting and encrypted PWA offline vaulting.
    """
    verified = _verify_stream_request_token(request, ebook_id, token)
    if isinstance(verified, HttpResponseForbidden):
        return verified
    ebook, ebook_file, user, payload, request_fp = verified

    jti = payload.get("jti")
    k_nonce = payload.get("k_nonce")
    if not jti or not k_nonce:
        return HttpResponseForbidden("Session cipher metadata missing in token.")

    try:
        raw_bytes, fmt, _ct, _ext = _read_ebook_file_bytes(ebook_file)
    except Exception as ex:
        return JsonResponse(
            {
                "success": False,
                "error": {"code": "STREAM_READ_FAILED", "message": f"ফাইলটি পড়া সম্ভব হয়নি: {str(ex)}"},
            },
            status=404,
        )

    session_key = derive_session_cipher_key(
        jti=str(jti),
        user_id=str(user.id),
        file_id=str(ebook_file.id),
        device_fingerprint=request_fp,
        k_nonce=str(k_nonce),
    )
    envelope = build_encrypted_envelope(
        key_bytes=session_key,
        plaintext=raw_bytes,
        ebook_id=str(ebook.id),
        file_id=str(ebook_file.id),
        device_fingerprint=request_fp,
    )
    envelope.update({
        "file_id": str(ebook_file.id),
        "file_format": fmt,
        "is_sample": bool(ebook_file.is_sample),
        "sha256_hash": ebook_file.sha256_hash or hashlib.sha256(raw_bytes).hexdigest(),
    })

    response = JsonResponse({"success": True, "data": envelope})
    response["Cache-Control"] = "private, no-cache, no-store, must-revalidate"
    response["Pragma"] = "no-cache"
    response["X-Content-Type-Options"] = "nosniff"
    response["X-Frame-Options"] = "DENY"
    return response


@router.get("/ebooks/{ebook_id}/sample-stream", summary="Free public sample stream for previewing an e-book")
def sample_stream_endpoint(request, ebook_id: str):
    """
    Public free sample stream for prospective buyers.
    Serves only PUBLISHED e-books' designated sample file (is_sample=True) or explicit sample_pages_spec slices.
    Never exposes the full paid book payload when no sample is configured.
    """
    ebook = get_ebook_by_id_or_slug(ebook_id)
    if ebook.status != "PUBLISHED":
        raise NotFoundException(message="ই-বুকটি পাওয়া যায়নি।")

    safe_title = html_escape(ebook.title)

    # 1. Look for explicit sample file first
    explicit_sample = EBookFile.objects.filter(ebook=ebook, is_sample=True).order_by("-uploaded_at").first()
    ebook_file = explicit_sample
    is_free_book = bool(getattr(ebook, "is_free", False) or (ebook.price is not None and Decimal(str(ebook.price)) <= Decimal("0.00")))

    # 2. Only consider main file if sample_pages_spec is configured for PDF extraction or the book is free
    if not ebook_file:
        main_file = EBookFile.objects.filter(ebook=ebook).order_by("-uploaded_at").first()
        if main_file and (is_free_book or (main_file.file_format == "pdf" and bool(ebook.sample_pages_spec))):
            ebook_file = main_file

    if not ebook_file:
        html_empty = f"""<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="UTF-8">
<style>
body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; text-align: center; padding: 60px 20px; color: #475569; background: #f8fafc; }}
.card {{ max-width: 500px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 40px 24px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }}
h2 {{ color: #0f172a; font-size: 20px; margin-bottom: 8px; }}
p {{ font-size: 14px; color: #64748b; line-height: 1.6; }}
.badge {{ display: inline-block; padding: 4px 12px; background: #ecfdf5; color: #047857; font-size: 12px; font-weight: bold; border-radius: 9999px; margin-bottom: 16px; border: 1px solid #a7f3d0; }}
</style>
</head>
<body>
<div class="card">
  <span class="badge">নমুনা প্রিভিউ</span>
  <h2>📖 কোনো নমুনা ফাইল যুক্ত করা হয়নি</h2>
  <p><strong>{safe_title}</strong> এর জন্য এখনো কোনো নমুনা প্রিভিউ যুক্ত করা হয়নি। সম্পূর্ণ বই পড়তে অনুগ্রহ করে ক্রয় করুন।</p>
</div>
</body>
</html>"""
        empty_res = HttpResponse(html_empty.encode('utf-8'), content_type="text/html; charset=utf-8")
        empty_res.xframe_options_exempt = True
        return empty_res

    try:
        # If falling back to main PDF on a paid book, require valid page slice extraction
        if not explicit_sample and not is_free_book:
            page_nums = _parse_sample_pages_spec(ebook.sample_pages_spec or "")
            if not page_nums or ebook_file.file_format != "pdf":
                raise PorasunaException(code="NO_SAMPLE_CONFIGURED", message="নমুনা পৃষ্ঠা কনফিগার করা নেই।", status=404)
            raw_bytes, fmt, _ct, _ext = _read_ebook_file_bytes(ebook_file)
            if fmt != "pdf" or not raw_bytes.lstrip().startswith(b"%PDF"):
                raise PorasunaException(code="INVALID_SAMPLE_PDF", message="অবৈধ PDF ফরম্যাট।", status=400)
            extracted_pdf = _extract_pdf_sample_bytes(raw_bytes, page_nums)
            res = HttpResponse(extracted_pdf, content_type="application/pdf")
            res["Content-Disposition"] = f'inline; filename="sample-{ebook.slug}.pdf"'
            res["Cache-Control"] = "private, no-cache, no-store, must-revalidate"
            res["Content-Length"] = str(len(extracted_pdf))
            res.xframe_options_exempt = True
            return res

        return _stream_ebook_file(
            request,
            ebook,
            ebook_file,
            filename_prefix="sample-",
            cache_control="private, no-cache, no-store, must-revalidate",
            xframe_exempt=True,
        )
    except Exception:
        html_err = f"""<!DOCTYPE html>
<html lang="bn">
<head><meta charset="UTF-8"><style>body{{font-family:sans-serif;text-align:center;padding:40px;color:#e11d48;background:#fff1f2;}}</style></head>
<body><h2>⚠️ নমুনা ফাইল লোড করা যায়নি</h2><p>ফাইলটি এই মুহূর্তে লোড করা সম্ভব হয়নি। অনুগ্রহ করে অ্যাডমিন প্যানেল থেকে ফাইলটি চেক করুন।</p></body>
</html>"""
        err_res = HttpResponse(html_err.encode('utf-8'), content_type="text/html; charset=utf-8")
        err_res.xframe_options_exempt = True
        return err_res


@router.get("/library", summary="Customer purchased e-book library")
@router.get("/ebooks/my-library", summary="Alias for My Library")
@router.get("/library/my-books", summary="Alias for Customer Library My-Books")
def get_library_endpoint(request):
    user = get_authenticated_user(request)
    entitlements = BookEntitlement.objects.filter(
        user=user,
        status="ACTIVE"
    ).select_related('ebook', 'ebook__author', 'ebook__category')

    progress_map = {
        p.ebook_id: p
        for p in ReadingProgress.objects.filter(user=user)
    }

    data = [
        {
            "id": str(ent.ebook.id),
            "ebook_id": str(ent.ebook.id),
            "title": ent.ebook.title,
            "slug": ent.ebook.slug,
            "cover_image_url": _resolve_cover_url(ent.ebook.cover_image_url),
            "author_name": ent.ebook.author.name if ent.ebook.author else "",
            "category_name": ent.ebook.category.name if ent.ebook.category else "",
            "total_pages": ent.ebook.total_pages or 1,
            "last_read_page": progress_map.get(ent.ebook.id).last_read_page if ent.ebook.id in progress_map else 1,
            "reading_percentage": str(progress_map.get(ent.ebook.id).reading_percentage) if ent.ebook.id in progress_map else "0.00",
            "is_download_allowed": ent.is_download_allowed,
            "granted_at": ent.granted_at.isoformat() if ent.granted_at else None
        }
        for ent in entitlements
    ]

    return {
        "success": True,
        "data": data
    }


class ReadingProgressInput(Schema):
    last_read_page: Optional[int] = None
    page_number: Optional[int] = None
    total_pages: Optional[int] = None
    scroll_offset_ratio: Optional[float] = 0.0
    reading_percentage: Optional[float] = None
    device_name: Optional[str] = None
    client_timestamp: Optional[str] = None


def _ensure_ebook_study_access(user: User, ebook: EBook) -> None:
    """Requires staff privilege, free book pricing (0.00), or an ACTIVE BookEntitlement."""
    if is_admin_or_staff(user):
        return
    effective_price = ebook.sale_price if ebook.sale_price is not None else ebook.regular_price
    if effective_price <= Decimal("0.00"):
        return
    has_entitlement = BookEntitlement.objects.filter(
        user=user,
        ebook=ebook,
        status="ACTIVE",
    ).exists()
    if not has_entitlement:
        raise ForbiddenException("এই ই-বুকটির অগ্রগতি ও স্টাডি টুলস ব্যবহারের জন্য সক্রিয় লাইসেন্স প্রয়োজন।")


@router.get("/ebooks/{ebook_id}/reading-progress", summary="Get current reading progress for e-book")
@router.get("/ebooks/{ebook_id}/progress", summary="Alias for Get Reading Progress")
def get_reading_progress_endpoint(request, ebook_id: str):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)

    progress = ReadingProgress.objects.filter(user=user, ebook=ebook).first()
    if not progress:
        return {
            "success": True,
            "data": {
                "ebook_id": str(ebook.id),
                "last_read_page": 1,
                "total_pages": ebook.total_pages or 1,
                "scroll_offset_ratio": 0.0,
                "reading_percentage": 0.0,
                "last_device_name": None,
                "last_synced_at": None
            }
        }

    return {
        "success": True,
        "data": {
            "ebook_id": str(ebook.id),
            "last_read_page": progress.last_read_page,
            "total_pages": progress.total_pages,
            "scroll_offset_ratio": float(progress.scroll_offset_ratio),
            "reading_percentage": float(progress.reading_percentage),
            "last_device_name": progress.last_device_name,
            "last_synced_at": progress.updated_at.isoformat()
        }
    }


@router.post("/ebooks/{ebook_id}/reading-progress", summary="Save reading progress")
@router.post("/ebooks/{ebook_id}/progress", summary="Alias for Save Reading Progress")
def save_reading_progress_endpoint(request, ebook_id: str, payload: ReadingProgressInput):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)

    raw_page = payload.last_read_page or payload.page_number or 1
    total = max(1, payload.total_pages or ebook.total_pages or 1)
    page = max(1, min(raw_page, total))
    
    raw_ratio = float(payload.scroll_offset_ratio or 0.0)
    ratio = Decimal(str(round(min(1.0, max(0.0, raw_ratio)), 4)))

    if payload.reading_percentage is not None:
        raw_perc = float(payload.reading_percentage)
        percentage = Decimal(str(round(min(100.0, max(0.0, raw_perc)), 2)))
    else:
        percentage = Decimal(str(round((page / max(total, 1)) * 100, 2)))

    dev_name = str(payload.device_name or request.META.get('HTTP_X_DEVICE_NAME') or "Web Browser").strip()[:128] or "Web Browser"

    from datetime import timezone as dt_timezone
    from django.utils.dateparse import parse_datetime

    client_dt = None
    if payload.client_timestamp:
        parsed_dt = parse_datetime(str(payload.client_timestamp).strip())
        if parsed_dt is not None:
            if parsed_dt.tzinfo is None:
                parsed_dt = parsed_dt.replace(tzinfo=dt_timezone.utc)
            client_dt = parsed_dt

    existing_progress = ReadingProgress.objects.filter(user=user, ebook=ebook).first()
    if existing_progress and client_dt is not None and existing_progress.updated_at > client_dt:
        return {
            "success": True,
            "message": "Server progress is newer; stale offline update ignored.",
            "data": {
                "ebook_id": str(ebook.id),
                "last_read_page": existing_progress.last_read_page,
                "total_pages": existing_progress.total_pages,
                "scroll_offset_ratio": float(existing_progress.scroll_offset_ratio),
                "reading_percentage": float(existing_progress.reading_percentage),
                "last_device_name": existing_progress.last_device_name,
                "last_synced_at": existing_progress.updated_at.isoformat(),
                "stale_ignored": True,
            }
        }

    progress, created = ReadingProgress.objects.update_or_create(
        user=user,
        ebook=ebook,
        defaults={
            "last_read_page": page,
            "total_pages": total,
            "scroll_offset_ratio": ratio,
            "reading_percentage": percentage,
            "last_device_name": dev_name
        }
    )

    return {
        "success": True,
        "message": "Reading progress updated.",
        "data": {
            "ebook_id": str(ebook.id),
            "last_read_page": progress.last_read_page,
            "total_pages": progress.total_pages,
            "scroll_offset_ratio": float(progress.scroll_offset_ratio),
            "reading_percentage": float(progress.reading_percentage),
            "last_device_name": progress.last_device_name,
            "last_synced_at": progress.updated_at.isoformat(),
            "stale_ignored": False,
        }
    }


# -----------------------------------------------------------------------------
# Academic Study Tools: Cloud Bookmarks, Highlights/Notes & Reading Analytics
# -----------------------------------------------------------------------------

class BookmarkCreateInput(Schema):
    page_number: int
    title: Optional[str] = None
    snippet: Optional[str] = ""
    color: Optional[str] = "emerald"


class StudyNoteCreateInput(Schema):
    page_number: int
    note_type: Optional[str] = "note"
    color: Optional[str] = "yellow"
    quote_text: Optional[str] = ""
    note_text: Optional[str] = ""


class StudyNoteUpdateInput(Schema):
    color: Optional[str] = None
    quote_text: Optional[str] = None
    note_text: Optional[str] = None
    is_mastered: Optional[bool] = None


class StudyHeartbeatInput(Schema):
    delta_seconds: int = 0
    pages_turned: int = 0


def _serialize_bookmark(b: EBookBookmark) -> Dict[str, Any]:
    return {
        "id": str(b.id),
        "ebook_id": str(b.ebook_id),
        "page_number": b.page_number,
        "title": b.title,
        "snippet": b.snippet,
        "color": b.color,
        "created_at": b.created_at.isoformat(),
    }


def _serialize_study_note(n: EBookStudyNote, include_book: bool = False) -> Dict[str, Any]:
    item: Dict[str, Any] = {
        "id": str(n.id),
        "ebook_id": str(n.ebook_id),
        "page_number": n.page_number,
        "note_type": n.note_type,
        "color": n.color,
        "quote_text": n.quote_text,
        "note_text": n.note_text,
        "is_mastered": bool(n.is_mastered),
        "created_at": n.created_at.isoformat(),
        "updated_at": n.updated_at.isoformat(),
    }
    if include_book and n.ebook_id and getattr(n, "ebook", None) is not None:
        item["ebook_title"] = n.ebook.title
        item["ebook_slug"] = n.ebook.slug
        item["ebook_cover_url"] = _resolve_cover_url(n.ebook.cover_image_url) or ""
        item["category_name"] = n.ebook.category.name if n.ebook.category_id and n.ebook.category else ""
    return item


def _compute_reading_stats(user: User) -> Dict[str, Any]:
    today = timezone.localdate()
    since_30 = today - timedelta(days=30)
    rows = list(
        DailyReadingActivity.objects.filter(
            user=user,
            activity_date__gte=since_30,
        ).order_by("-activity_date")
    )
    by_date = {r.activity_date: r for r in rows}
    today_row = by_date.get(today)
    today_seconds = today_row.seconds_spent if today_row else 0

    streak_days = 0
    cursor_day = today if (today_seconds > 0) else (today - timedelta(days=1))
    while True:
        row = by_date.get(cursor_day)
        if row and row.seconds_spent > 0:
            streak_days += 1
            cursor_day = cursor_day - timedelta(days=1)
        else:
            break

    total_seconds_30d = sum(r.seconds_spent for r in rows)
    total_pages_30d = sum(r.pages_turned for r in rows)
    if total_pages_30d >= 3 and total_seconds_30d > 0:
        avg_seconds_per_page = max(20, min(600, round(total_seconds_30d / total_pages_30d)))
    else:
        avg_seconds_per_page = 90  # Default ~1.5 min/page baseline

    return {
        "today_seconds": today_seconds,
        "streak_days": streak_days,
        "total_seconds_last_30d": total_seconds_30d,
        "total_pages_last_30d": total_pages_30d,
        "avg_seconds_per_page": avg_seconds_per_page,
    }


@router.get("/ebooks/{ebook_id}/bookmarks", summary="List user bookmarks for an e-book")
def list_bookmarks_endpoint(request, ebook_id: str):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)
    rows = EBookBookmark.objects.filter(user=user, ebook=ebook).order_by("page_number", "-created_at")
    return {
        "success": True,
        "data": [_serialize_bookmark(b) for b in rows],
    }


@router.post("/ebooks/{ebook_id}/bookmarks", summary="Create or update page bookmark")
def create_bookmark_endpoint(request, ebook_id: str, payload: BookmarkCreateInput):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)
    page_num = max(1, int(payload.page_number or 1))
    clean_title = (payload.title or "").strip()[:200] or f"পৃষ্ঠা {page_num}"
    clean_snippet = (payload.snippet or "").strip()[:500]
    clean_color = (payload.color or "emerald").strip()[:20]

    bookmark = EBookBookmark.objects.create(
        user=user,
        ebook=ebook,
        page_number=page_num,
        title=clean_title,
        snippet=clean_snippet,
        color=clean_color,
    )
    return {
        "success": True,
        "message": "বুকমার্ক সেভ করা হয়েছে।",
        "data": _serialize_bookmark(bookmark),
    }


@router.delete("/ebooks/{ebook_id}/bookmarks/{bookmark_id}", summary="Delete bookmark")
def delete_bookmark_endpoint(request, ebook_id: str, bookmark_id: str):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)
    try:
        parsed_id = uuid.UUID(str(bookmark_id))
    except (ValueError, AttributeError):
        raise NotFoundException("বুকমার্ক পাওয়া যায়নি।")
    deleted, _ = EBookBookmark.objects.filter(id=parsed_id, user=user, ebook=ebook).delete()
    if not deleted:
        raise NotFoundException("বুকমার্ক পাওয়া যায়নি।")
    return {"success": True, "message": "বুকমার্ক মুছে ফেলা হয়েছে।"}


@router.get("/study-notes", summary="List all saved study notes and flashcards across every book")
@router.get("/library/study-notes", summary="Alias for all saved study notes and flashcards")
def list_all_study_notes_endpoint(
    request,
    ebook_id: str = None,
    note_type: str = None,
    color: str = None,
    mastered: str = None,
    q: str = None,
    limit: int = 200,
):
    user = get_authenticated_user(request)
    base_qs = EBookStudyNote.objects.filter(user=user)

    # Accurate global summary across all books (unfiltered)
    agg = base_qs.aggregate(
        total_notes=models.Count("id"),
        total_highlights=models.Count("id", filter=models.Q(note_type="highlight")),
        total_sticky_notes=models.Count("id", filter=models.Q(note_type="note")),
        total_flashcards=models.Count("id", filter=models.Q(note_type="flashcard")),
        mastered_count=models.Count("id", filter=models.Q(is_mastered=True)),
        books_count=models.Count("ebook_id", distinct=True),
    )
    total_notes = agg["total_notes"] or 0
    mastered_count = agg["mastered_count"] or 0

    book_rows = (
        base_qs.values(
            "ebook_id",
            "ebook__title",
            "ebook__slug",
            "ebook__cover_image_url",
        )
        .annotate(
            notes_count=models.Count("id"),
            flashcards_count=models.Count("id", filter=models.Q(note_type="flashcard")),
        )
        .order_by("-notes_count", "ebook__title")
    )
    books_payload = [
        {
            "ebook_id": str(b["ebook_id"]),
            "title": b["ebook__title"] or "",
            "slug": b["ebook__slug"] or "",
            "cover_image_url": _resolve_cover_url(b["ebook__cover_image_url"]) or "",
            "notes_count": b["notes_count"] or 0,
            "flashcards_count": b["flashcards_count"] or 0,
        }
        for b in book_rows
    ]

    filtered_qs = base_qs.select_related("ebook", "ebook__category").order_by(
        "-updated_at", "-created_at"
    )
    if ebook_id and ebook_id.strip():
        raw_bid = ebook_id.strip()
        try:
            parsed_bid = uuid.UUID(raw_bid)
            filtered_qs = filtered_qs.filter(ebook_id=parsed_bid)
        except (ValueError, AttributeError):
            filtered_qs = filtered_qs.filter(ebook__slug=raw_bid)
    if note_type and note_type in {"highlight", "note", "flashcard"}:
        filtered_qs = filtered_qs.filter(note_type=note_type)
    if color and color in {"yellow", "emerald", "sky", "rose"}:
        filtered_qs = filtered_qs.filter(color=color)
    if mastered is not None and mastered.strip().lower() in {"true", "false"}:
        filtered_qs = filtered_qs.filter(is_mastered=(mastered.strip().lower() == "true"))
    if q and q.strip():
        term = q.strip()[:120]
        filtered_qs = filtered_qs.filter(
            models.Q(quote_text__icontains=term)
            | models.Q(note_text__icontains=term)
            | models.Q(ebook__title__icontains=term)
        )

    safe_limit = max(1, min(int(limit or 200), 500))
    items = [
        _serialize_study_note(n, include_book=True)
        for n in filtered_qs[:safe_limit]
    ]

    return {
        "success": True,
        "data": {
            "items": items,
            "books": books_payload,
            "summary": {
                "total_notes": total_notes,
                "total_highlights": agg["total_highlights"] or 0,
                "total_sticky_notes": agg["total_sticky_notes"] or 0,
                "total_flashcards": agg["total_flashcards"] or 0,
                "mastered_count": mastered_count,
                "unmastered_count": max(0, total_notes - mastered_count),
                "books_count": agg["books_count"] or 0,
            },
        },
    }


@router.get("/ebooks/{ebook_id}/study-notes", summary="List user highlights and sticky notes")
def list_study_notes_endpoint(request, ebook_id: str, color: str = None, note_type: str = None):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)
    qs = EBookStudyNote.objects.filter(user=user, ebook=ebook).order_by("page_number", "-created_at")
    if color and color in {"yellow", "emerald", "sky", "rose"}:
        qs = qs.filter(color=color)
    if note_type and note_type in {"highlight", "note", "flashcard"}:
        qs = qs.filter(note_type=note_type)
    return {
        "success": True,
        "data": [_serialize_study_note(n) for n in qs],
    }


@router.post("/ebooks/{ebook_id}/study-notes", summary="Create highlight or sticky note")
def create_study_note_endpoint(request, ebook_id: str, payload: StudyNoteCreateInput):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)
    page_num = max(1, int(payload.page_number or 1))
    n_type = payload.note_type if payload.note_type in {"highlight", "note", "flashcard"} else "note"
    n_color = payload.color if payload.color in {"yellow", "emerald", "sky", "rose"} else "yellow"
    quote = (payload.quote_text or "").strip()[:1500]
    note = (payload.note_text or "").strip()[:3000]

    if not quote and not note:
        raise PorasunaException(
            code="VALIDATION_ERROR",
            message="হাইলাইট বা নোটের টেক্সট প্রদান করুন।",
            status=400,
        )

    item = EBookStudyNote.objects.create(
        user=user,
        ebook=ebook,
        page_number=page_num,
        note_type=n_type,
        color=n_color,
        quote_text=quote,
        note_text=note,
    )
    return {
        "success": True,
        "message": "নোট ক্লাউডে সেভ হয়েছে।",
        "data": _serialize_study_note(item),
    }


@router.patch("/ebooks/{ebook_id}/study-notes/{note_id}", summary="Update highlight or sticky note")
def update_study_note_endpoint(request, ebook_id: str, note_id: str, payload: StudyNoteUpdateInput):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)
    try:
        parsed_id = uuid.UUID(str(note_id))
    except (ValueError, AttributeError):
        raise NotFoundException("নোটটি পাওয়া যায়নি।")
    item = EBookStudyNote.objects.filter(id=parsed_id, user=user, ebook=ebook).first()
    if not item:
        raise NotFoundException("নোটটি পাওয়া যায়নি।")

    if payload.color is not None and payload.color in {"yellow", "emerald", "sky", "rose"}:
        item.color = payload.color
    if payload.quote_text is not None:
        item.quote_text = payload.quote_text.strip()[:1500]
    if payload.note_text is not None:
        item.note_text = payload.note_text.strip()[:3000]
    if payload.is_mastered is not None:
        item.is_mastered = bool(payload.is_mastered)
    item.save()

    return {
        "success": True,
        "data": _serialize_study_note(item),
    }


@router.delete("/ebooks/{ebook_id}/study-notes/{note_id}", summary="Delete highlight or sticky note")
def delete_study_note_endpoint(request, ebook_id: str, note_id: str):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)
    try:
        parsed_id = uuid.UUID(str(note_id))
    except (ValueError, AttributeError):
        raise NotFoundException("নোটটি পাওয়া যায়নি।")
    deleted, _ = EBookStudyNote.objects.filter(id=parsed_id, user=user, ebook=ebook).delete()
    if not deleted:
        raise NotFoundException("নোটটি পাওয়া যায়নি।")
    return {"success": True, "message": "নোট মুছে ফেলা হয়েছে।"}


@router.get("/ebooks/{ebook_id}/study-stats", summary="Get user reading time, streak & pace stats")
def get_study_stats_endpoint(request, ebook_id: str):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)
    return {
        "success": True,
        "data": _compute_reading_stats(user),
    }


DEFAULT_READER_PREFERENCES: Dict[str, Any] = {
    "theme": "dark",
    "brightness": 100,
    "warmth": 0,
    "readingSpeed": 1.0,
    "ttsRate": 1.0,
    "layoutMode": "vertical",
    "pdfScale": 1.15,
    "pdfFitWidth": False,
    "htmlScale": 1.0,
    "htmlFitWidth": False,
    "fontSize": 100,
    "lineHeight": 1.6,
    "fontFamily": "system",
    "pageMargin": "normal",
    "isReflowMode": False,
    "pdfDarkInvert": True,
    "crispVector": False,
    "updatedAt": None,
}


class ReaderPreferencesSchema(Schema):
    theme: Optional[str] = None
    brightness: Optional[int] = None
    warmth: Optional[int] = None
    readingSpeed: Optional[float] = None
    ttsRate: Optional[float] = None
    layoutMode: Optional[str] = None
    pdfScale: Optional[float] = None
    pdfFitWidth: Optional[bool] = None
    htmlScale: Optional[float] = None
    htmlFitWidth: Optional[bool] = None
    fontSize: Optional[int] = None
    lineHeight: Optional[float] = None
    fontFamily: Optional[str] = None
    pageMargin: Optional[str] = None
    isReflowMode: Optional[bool] = None
    pdfDarkInvert: Optional[bool] = None
    crispVector: Optional[bool] = None
    updatedAt: Optional[int] = None


def _sanitize_reader_preferences(existing: Optional[Dict[str, Any]], patch: Dict[str, Any]) -> Dict[str, Any]:
    merged = dict(DEFAULT_READER_PREFERENCES)
    if isinstance(existing, dict):
        for k, v in existing.items():
            if k in merged:
                merged[k] = v

    if patch.get("theme") in {"dark", "light", "sepia", "ash", "sage"}:
        merged["theme"] = patch["theme"]
    if patch.get("brightness") in {100, 108, 118}:
        merged["brightness"] = int(patch["brightness"])
    if patch.get("warmth") is not None:
        merged["warmth"] = max(0, min(60, int(patch["warmth"])))
    if patch.get("readingSpeed") is not None:
        merged["readingSpeed"] = round(max(0.1, min(2.5, float(patch["readingSpeed"]))), 1)
    if patch.get("ttsRate") is not None:
        merged["ttsRate"] = round(max(0.5, min(2.5, float(patch["ttsRate"]))), 2)
    if patch.get("layoutMode") in {"vertical", "flip", "spread"}:
        merged["layoutMode"] = patch["layoutMode"]
    if patch.get("pdfScale") is not None:
        merged["pdfScale"] = round(max(0.35, min(3.0, float(patch["pdfScale"]))), 2)
    if patch.get("pdfFitWidth") is not None:
        merged["pdfFitWidth"] = bool(patch["pdfFitWidth"])
    if patch.get("htmlScale") is not None:
        merged["htmlScale"] = round(max(0.25, min(2.5, float(patch["htmlScale"]))), 2)
    if patch.get("htmlFitWidth") is not None:
        merged["htmlFitWidth"] = bool(patch["htmlFitWidth"])
    if patch.get("fontSize") is not None:
        merged["fontSize"] = max(75, min(160, int(patch["fontSize"])))
    if patch.get("lineHeight") is not None:
        merged["lineHeight"] = round(max(1.2, min(2.4, float(patch["lineHeight"]))), 1)
    if patch.get("fontFamily") in {"system", "hind-siliguri", "solaiman-lipi", "noto-serif-bengali"}:
        merged["fontFamily"] = patch["fontFamily"]
    if patch.get("pageMargin") in {"compact", "normal", "wide"}:
        merged["pageMargin"] = patch["pageMargin"]
    if patch.get("isReflowMode") is not None:
        merged["isReflowMode"] = bool(patch["isReflowMode"])
    if patch.get("pdfDarkInvert") is not None:
        merged["pdfDarkInvert"] = bool(patch["pdfDarkInvert"])
    if patch.get("crispVector") is not None:
        merged["crispVector"] = bool(patch["crispVector"])

    merged["updatedAt"] = int(patch.get("updatedAt") or (timezone.now().timestamp() * 1000))
    return merged


@router.get("/reader/preferences", summary="Get saved reader preferences for authenticated user profile")
def get_reader_preferences_endpoint(request):
    user = get_authenticated_user(request)
    pref_obj = UserReaderPreference.objects.filter(user=user).first()
    data = dict(DEFAULT_READER_PREFERENCES)
    if pref_obj and isinstance(pref_obj.preferences, dict):
        for k, v in pref_obj.preferences.items():
            if k in data:
                data[k] = v
    return {
        "success": True,
        "data": data,
    }


@router.patch("/reader/preferences", summary="Update reader preferences in user profile")
@router.put("/reader/preferences", summary="Replace/merge reader preferences in user profile")
@router.post("/reader/preferences", summary="Update reader preferences in user profile (keepalive alias)")
def update_reader_preferences_endpoint(request, payload: ReaderPreferencesSchema):
    user = get_authenticated_user(request)
    patch = payload.dict(exclude_none=True)
    pref_obj, _ = UserReaderPreference.objects.get_or_create(
        user=user,
        defaults={"preferences": dict(DEFAULT_READER_PREFERENCES)},
    )
    sanitized = _sanitize_reader_preferences(pref_obj.preferences, patch)
    pref_obj.preferences = sanitized
    pref_obj.save(update_fields=["preferences", "updated_at"])
    return {
        "success": True,
        "message": "রিডার সেটিংস প্রোফাইলে সংরক্ষিত হয়েছে।",
        "data": sanitized,
    }


@router.post("/ebooks/{ebook_id}/study-heartbeat", summary="Record active study seconds & update daily streak")
def post_study_heartbeat_endpoint(request, ebook_id: str, payload: StudyHeartbeatInput):
    user = get_authenticated_user(request)
    ebook = get_ebook_by_id_or_slug(ebook_id)
    _ensure_ebook_study_access(user, ebook)
    safe_delta = max(0, min(300, int(payload.delta_seconds or 0)))
    safe_pages = max(0, min(100, int(payload.pages_turned or 0)))
    today = timezone.localdate()

    with transaction.atomic():
        activity, _ = DailyReadingActivity.objects.get_or_create(
            user=user,
            activity_date=today,
            defaults={"seconds_spent": 0, "pages_turned": 0, "last_ebook": ebook},
        )
        if safe_delta > 0 or safe_pages > 0:
            DailyReadingActivity.objects.filter(id=activity.id).update(
                seconds_spent=models.F("seconds_spent") + safe_delta,
                pages_turned=models.F("pages_turned") + safe_pages,
                last_ebook=ebook,
            )

    return {
        "success": True,
        "data": _compute_reading_stats(user),
    }


class EBookTtsInput(Schema):
    text: str
    is_sample: bool = False
    voice_gender: str = "female"


class EBookTtsModeInput(Schema):
    text: str
    mode: str = "teacher"
    is_sample: bool = False


def _authorize_tts_and_rate_limit(request, ebook_id: str, is_sample: bool):
    from django.core.cache import cache

    ebook = get_ebook_by_id_or_slug(ebook_id)

    if not is_sample:
        user = get_authenticated_user(request)
        effective_price = ebook.sale_price if ebook.sale_price is not None else ebook.regular_price
        if not is_admin_or_staff(user) and effective_price > Decimal("0.00"):
            has_entitlement = BookEntitlement.objects.filter(
                user=user,
                ebook=ebook,
                status="ACTIVE",
            ).exists()
            if not has_entitlement:
                raise PorasunaException(
                    code="FORBIDDEN",
                    message="এই বইয়ের অডিও রিডার ব্যবহার করার সক্রিয় লাইসেন্স নেই।",
                    status=403,
                )
        rate_key = f"tts_rl:u:{user.id}"
        max_per_min = 120
    else:
        if ebook.status != "PUBLISHED":
            user = get_authenticated_user(request)
            if not is_admin_or_staff(user):
                raise PorasunaException(
                    code="FORBIDDEN",
                    message="এই বইটির নমুনা অডিও উপলব্ধ নয়।",
                    status=403,
                )
        from apps.core_platform.network import get_trusted_client_ip
        ip_addr = get_trusted_client_ip(request, default="127.0.0.1")
        rate_key = f"tts_rl:ip:{ip_addr}"
        max_per_min = 60

    try:
        current_hits = cache.get(rate_key, 0)
        if current_hits >= max_per_min:
            raise PorasunaException(
                code="RATE_LIMITED",
                message="অডিও রিডারের অনুরোধ সীমা সাময়িকভাবে পূর্ণ হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।",
                status=429,
            )
        if cache.add(rate_key, 1, timeout=60) is False:
            try:
                cache.incr(rate_key)
            except Exception:
                cache.set(rate_key, current_hits + 1, timeout=60)
    except PorasunaException:
        raise
    except Exception:
        pass


@router.post("/ebooks/{ebook_id}/tts", summary="Synthesize pure Bangla + English audio for active reader text")
def synthesize_ebook_tts_endpoint(request, ebook_id: str, payload: EBookTtsInput):
    from apps.ebooks.tts_service import synthesize_bilingual_speech

    _authorize_tts_and_rate_limit(request, ebook_id, payload.is_sample)

    clean_text = (payload.text or "").strip()
    if not clean_text:
        raise PorasunaException(
            code="VALIDATION_ERROR",
            message="পড়ার মতো কোনো টেক্সট পাওয়া যায়নি।",
            status=422,
        )
    if len(clean_text) > 900:
        clean_text = clean_text[:900]

    try:
        audio_bytes, engine_name = synthesize_bilingual_speech(
            clean_text,
            voice_gender=payload.voice_gender,
        )
    except ValueError as ve:
        raise PorasunaException(
            code="VALIDATION_ERROR",
            message=str(ve),
            status=422,
        )
    except Exception:
        raise PorasunaException(
            code="TTS_UNAVAILABLE",
            message="অনলাইন HD অডিও ইঞ্জিন এই মুহূর্তে ব্যস্ত; লোকাল ভয়েস ব্যবহার করা হচ্ছে।",
            status=503,
        )

    resp = HttpResponse(audio_bytes, content_type="audio/mpeg")
    resp["X-TTS-Engine"] = engine_name
    resp["X-TTS-Voice-Gender"] = (
        "male" if (payload.voice_gender or "").strip().lower() == "male" else "female"
    )
    resp["Cache-Control"] = "private, max-age=3600"
    resp["X-Content-Type-Options"] = "nosniff"
    return resp


@router.post("/ebooks/{ebook_id}/tts/prepare-mode", summary="Prepare Hybrid AI / Smart Local Teacher, Dialogue, or Revision presentation")
def prepare_ebook_tts_mode_endpoint(request, ebook_id: str, payload: EBookTtsModeInput):
    from apps.ebooks.reader_modes_service import prepare_reader_mode_content

    _authorize_tts_and_rate_limit(request, ebook_id, payload.is_sample)

    clean_text = (payload.text or "").strip()
    if not clean_text:
        raise PorasunaException(
            code="VALIDATION_ERROR",
            message="বিশ্লেষণ করার মতো কোনো টেক্সট পাওয়া যায়নি।",
            status=422,
        )

    try:
        data = prepare_reader_mode_content(clean_text, payload.mode)
    except ValueError as ve:
        raise PorasunaException(
            code="VALIDATION_ERROR",
            message=str(ve),
            status=422,
        )
    return {
        "success": True,
        "data": data,
    }


class EBookAiConversationTurn(Schema):
    role: str
    text: str


class EBookAiAskInput(Schema):
    question: Optional[str] = ""
    action: Optional[str] = "custom"
    page_number: Optional[int] = 1
    page_context: Optional[str] = ""
    selected_text: Optional[str] = ""
    conversation: Optional[List[EBookAiConversationTurn]] = None
    is_sample: bool = False


def _authorize_ai_assistant(request, ebook_id: str, is_sample: bool):
    ebook = get_ebook_by_id_or_slug(ebook_id)

    if not is_sample:
        user = get_authenticated_user(request)
        _ensure_ebook_study_access(user, ebook)
        return ebook, f"u:{user.id}"

    if ebook.status != "PUBLISHED":
        user = get_authenticated_user(request)
        if not is_admin_or_staff(user):
            raise PorasunaException(
                code="FORBIDDEN",
                message="এই বইটির নমুনা AI অ্যাসিস্ট্যান্ট উপলব্ধ নয়।",
                status=403,
            )

    from apps.core_platform.network import get_trusted_client_ip

    ip_addr = get_trusted_client_ip(request, default="127.0.0.1")
    return ebook, f"ip:{ip_addr}"


@router.get("/ebooks/{ebook_id}/ai-quota", summary="Get in-reader Gemini AI assistant quota and status")
def get_ebook_ai_quota_endpoint(request, ebook_id: str, is_sample: bool = False):
    from apps.ebooks.ai_assistant_service import get_ai_quota_status

    ebook, subject = _authorize_ai_assistant(request, ebook_id, is_sample)
    return {
        "success": True,
        "data": get_ai_quota_status(subject=subject, is_sample=is_sample, ebook_id=str(ebook.id)),
    }


@router.post("/ebooks/{ebook_id}/ai-ask", summary="Ask the single-provider Google Gemini in-reader AI study assistant")
def ask_ebook_ai_endpoint(request, ebook_id: str, payload: EBookAiAskInput):
    from apps.ebooks.ai_assistant_service import ask_book_ai_assistant

    ebook, subject = _authorize_ai_assistant(request, ebook_id, payload.is_sample)
    data = ask_book_ai_assistant(
        ebook_id=str(ebook.id),
        ebook_title=ebook.title or "",
        subject=subject,
        is_sample=payload.is_sample,
        question=payload.question or "",
        action=payload.action or "custom",
        page_number=payload.page_number or 1,
        page_context=payload.page_context or "",
        selected_text=payload.selected_text or "",
        conversation=payload.conversation,
    )
    return {
        "success": True,
        "data": data,
    }


# =============================================================================
# ADMIN SCHEMAS (Domain 2: E-Books & Storage)
# =============================================================================

class AdminCreateCategorySchema(Schema):
    name: str
    slug: Optional[str] = None
    parent_id: Optional[str] = None
    icon_url: Optional[str] = None
    display_order: Optional[int] = 0
    is_active: bool = True


class AdminUpdateCategorySchema(Schema):
    name: Optional[str] = None
    slug: Optional[str] = None
    parent_id: Optional[str] = None
    icon_url: Optional[str] = None
    display_order: Optional[int] = None
    is_active: Optional[bool] = None


class AdminBulkCategorySchema(Schema):
    category_ids: List[str]
    action: str  # "activate", "deactivate", "delete"


class AdminCreateAuthorSchema(Schema):
    name: str
    slug: Optional[str] = None
    bio: Optional[str] = ""
    avatar_url: Optional[str] = ""
    is_active: bool = True


class AdminUpdateAuthorSchema(Schema):
    name: Optional[str] = None
    slug: Optional[str] = None
    bio: Optional[str] = None
    avatar_url: Optional[str] = None
    is_active: Optional[bool] = None


class AdminBulkAuthorSchema(Schema):
    author_ids: List[str]
    action: str  # "activate", "deactivate", "delete"


class AdminCreateEBookSchema(Schema):
    title: str
    slug: Optional[str] = None
    category_id: str
    author_id: str
    regular_price: float
    sale_price: Optional[float] = None
    cover_image_url: Optional[str] = None
    description: Optional[str] = ""
    is_downloadable: bool = False
    storage_provider: Optional[str] = "server_local"
    status: Optional[str] = "DRAFT"
    total_pages: Optional[int] = 0


class AdminUpdateEBookSchema(Schema):
    title: Optional[str] = None
    slug: Optional[str] = None
    category_id: Optional[str] = None
    author_id: Optional[str] = None
    regular_price: Optional[float] = None
    sale_price: Optional[float] = None
    cover_image_url: Optional[str] = None
    description: Optional[str] = None
    is_downloadable: Optional[bool] = None
    storage_provider: Optional[str] = None
    status: Optional[str] = None
    total_pages: Optional[int] = None
    clear_sale_price: Optional[bool] = False


class AdminBulkEBookSchema(Schema):
    ebook_ids: List[str]
    action: str  # "publish", "draft", "archive", "delete"


class AdminLinkFileSchema(Schema):
    ebook_id: str
    file_path_or_id: str
    storage_provider: Optional[str] = "google_drive"
    file_format: Optional[str] = "pdf"
    is_sample: Optional[bool] = False


class AdminGrantEntitlementSchema(Schema):
    user_id: str
    ebook_id: str
    is_download_allowed: Optional[bool] = False
    status: Optional[str] = "ACTIVE"


class AdminBulkEntitlementSchema(Schema):
    entitlement_ids: List[str]
    action: str  # "activate", "revoke", "delete"


# =============================================================================
# ADMIN ENDPOINTS: E-Book Categories
# =============================================================================

@router.get("/admin/categories", summary="List categories for admin with filters and counts")
def admin_list_categories_endpoint(
    request,
    search: Optional[str] = None,
    is_active: Optional[bool] = None
):
    check_capability(request, "ebooks.view_and_edit")
    qs = (
        EBookCategory.objects.select_related("parent")
        .annotate(ebooks_count_ann=models.Count("ebooks"))
        .all()
        .order_by("display_order", "name")
    )

    if search:
        search = search.strip()
        qs = qs.filter(models.Q(name__icontains=search) | models.Q(slug__icontains=search))
    if is_active is not None:
        qs = qs.filter(is_active=is_active)

    total_categories = EBookCategory.objects.count()
    active_categories = EBookCategory.objects.filter(is_active=True).count()

    data = []
    for c in qs:
        data.append({
            "id": str(c.id),
            "name": c.name,
            "slug": c.slug,
            "parent_id": str(c.parent.id) if c.parent else None,
            "parent_name": c.parent.name if c.parent else None,
            "icon_url": c.icon_url,
            "display_order": c.display_order,
            "is_active": c.is_active,
            "ebooks_count": c.ebooks_count_ann,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        })

    return build_success_envelope({
        "categories": data,
        "counts": {
            "total": total_categories,
            "active": active_categories,
            "inactive": total_categories - active_categories,
        }
    }, request=request)


@router.post("/admin/categories/bulk-action", summary="Bulk actions on categories")
def admin_bulk_categories_endpoint(request, payload: AdminBulkCategorySchema):
    check_capability(request, "ebooks.upload_and_delete" if payload.action == "delete" else "ebooks.view_and_edit")
    cats = EBookCategory.objects.filter(id__in=payload.category_ids)
    count = cats.count()

    if payload.action == "activate":
        cats.update(is_active=True)
        msg = f"{count} টি ক্যাটাগরি সফলভাবে সক্রিয় করা হয়েছে।"
    elif payload.action == "deactivate":
        cats.update(is_active=False)
        msg = f"{count} টি ক্যাটাগরি নিষ্ক্রিয় করা হয়েছে।"
    elif payload.action == "delete":
        if EBook.objects.filter(category__in=cats).exists():
            raise PorasunaException(
                code="CATEGORY_IN_USE",
                message="নির্বাচিত এক বা একাধিক ক্যাটাগরিতে ই-বুক যুক্ত রয়েছে, তাই মুছে ফেলা সম্ভব নয়।",
                status=400
            )
        cats.delete()
        msg = f"{count} টি ক্যাটাগরি মুছে ফেলা হয়েছে।"
    else:
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ অ্যাকশন নির্দেশ করা হয়েছে।", status=400)

    return build_success_envelope({"affected_count": count, "message": msg}, request=request)


@router.post("/admin/categories", summary="Create new e-book category")
def admin_create_category_endpoint(request, payload: AdminCreateCategorySchema):
    check_capability(request, "ebooks.view_and_edit")
    slug = (payload.slug or "").strip().lower()
    if not slug:
        slug = slugify(payload.name) or str(uuid.uuid4())[:8]

    # Ensure unique slug
    base_slug = slug
    idx = 1
    while EBookCategory.objects.filter(slug=slug).exists():
        slug = f"{base_slug}-{idx}"
        idx += 1

    parent = None
    if payload.parent_id:
        parent = EBookCategory.objects.filter(id=payload.parent_id).first()

    cat = EBookCategory.objects.create(
        name=payload.name.strip(),
        slug=slug,
        parent=parent,
        icon_url=payload.icon_url or "",
        display_order=payload.display_order or 0,
        is_active=payload.is_active,
    )

    return build_success_envelope({
        "id": str(cat.id),
        "name": cat.name,
        "slug": cat.slug,
        "message": "নতুন ক্যাটাগরি সফলভাবে তৈরি করা হয়েছে।"
    }, request=request)


@router.patch("/admin/categories/{category_id}", summary="Update e-book category")
def admin_update_category_endpoint(request, category_id: str, payload: AdminUpdateCategorySchema):
    check_capability(request, "ebooks.view_and_edit")
    cat = EBookCategory.objects.filter(id=category_id).first()
    if not cat:
        raise NotFoundException(details={"message": "ক্যাটাগরি পাওয়া যায়নি।"})

    if payload.name is not None:
        cat.name = payload.name.strip()
    if payload.slug is not None:
        new_slug = payload.slug.strip().lower()
        if new_slug and new_slug != cat.slug:
            if EBookCategory.objects.filter(slug=new_slug).exclude(id=cat.id).exists():
                raise PorasunaException(code="SLUG_EXISTS", message="এই স্ল্যাগ ইতিমধ্যে ব্যবহৃত হয়েছে।", status=400)
            cat.slug = new_slug
    if payload.parent_id is not None:
        cat.parent = EBookCategory.objects.filter(id=payload.parent_id).first() if payload.parent_id else None
    if payload.icon_url is not None:
        cat.icon_url = payload.icon_url
    if payload.display_order is not None:
        cat.display_order = payload.display_order
    if payload.is_active is not None:
        cat.is_active = payload.is_active

    cat.save()
    return build_success_envelope({"id": str(cat.id), "message": "ক্যাটাগরি সফলভাবে আপডেট করা হয়েছে।"}, request=request)


@router.delete("/admin/categories/{category_id}", summary="Delete e-book category")
def admin_delete_category_endpoint(request, category_id: str):
    check_capability(request, "ebooks.upload_and_delete")
    cat = EBookCategory.objects.filter(id=category_id).first()
    if not cat:
        raise NotFoundException(details={"message": "ক্যাটাগরি পাওয়া যায়নি।"})

    if EBook.objects.filter(category=cat).exists():
        raise PorasunaException(
            code="CATEGORY_IN_USE",
            message="এই ক্যাটাগরিতে বই যুক্ত রয়েছে, তাই এটি মুছে ফেলা সম্ভব নয়।",
            status=400
        )

    cat.delete()
    return build_success_envelope({"message": "ক্যাটাগরি সফলভাবে মুছে ফেলা হয়েছে।"}, request=request)


# =============================================================================
# ADMIN ENDPOINTS: E-Book Authors
# =============================================================================

@router.get("/admin/authors", summary="List authors for admin with filters and counts")
def admin_list_authors_endpoint(
    request,
    search: Optional[str] = None,
    is_active: Optional[bool] = None
):
    check_capability(request, "ebooks.view_and_edit")
    qs = EBookAuthor.objects.all().order_by("name")

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(name__icontains=search) |
            models.Q(slug__icontains=search) |
            models.Q(bio__icontains=search)
        )
    if is_active is not None:
        qs = qs.filter(is_active=is_active)

    total_authors = EBookAuthor.objects.count()
    active_authors = EBookAuthor.objects.filter(is_active=True).count()

    data = []
    for a in qs:
        books_count = EBook.objects.filter(author=a).count()
        data.append({
            "id": str(a.id),
            "name": a.name,
            "slug": a.slug,
            "bio": a.bio or "",
            "avatar_url": _resolve_cover_url(a.avatar_url) or "",
            "is_active": a.is_active,
            "ebooks_count": books_count,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        })

    return build_success_envelope({
        "authors": data,
        "counts": {
            "total": total_authors,
            "active": active_authors,
        }
    }, request=request)


@router.post("/admin/authors", summary="Create new e-book author")
def admin_create_author_endpoint(request, payload: AdminCreateAuthorSchema):
    check_capability(request, "ebooks.view_and_edit")
    slug = (payload.slug or "").strip().lower()
    if not slug:
        slug = slugify(payload.name) or str(uuid.uuid4())[:8]

    base_slug = slug
    idx = 1
    while EBookAuthor.objects.filter(slug=slug).exists():
        slug = f"{base_slug}-{idx}"
        idx += 1

    author = EBookAuthor.objects.create(
        name=payload.name.strip(),
        slug=slug,
        bio=payload.bio or "",
        avatar_url=payload.avatar_url or "",
        is_active=payload.is_active,
    )
    return build_success_envelope({
        "id": str(author.id),
        "name": author.name,
        "slug": author.slug,
        "message": "নতুন লেখক প্রোফাইল সফলভাবে তৈরি হয়েছে।"
    }, request=request)


@router.patch("/admin/authors/{author_id}", summary="Update e-book author")
def admin_update_author_endpoint(request, author_id: str, payload: AdminUpdateAuthorSchema):
    check_capability(request, "ebooks.view_and_edit")
    author = EBookAuthor.objects.filter(id=author_id).first()
    if not author:
        raise NotFoundException(details={"message": "লেখক প্রোফাইল পাওয়া যায়নি।"})

    if payload.name is not None:
        author.name = payload.name.strip()
    if payload.slug is not None:
        new_slug = payload.slug.strip().lower()
        if new_slug and new_slug != author.slug:
            if EBookAuthor.objects.filter(slug=new_slug).exclude(id=author.id).exists():
                raise PorasunaException(code="SLUG_EXISTS", message="এই স্ল্যাগ ইতিমধ্যে ব্যবহৃত হয়েছে।", status=400)
            author.slug = new_slug
    if payload.bio is not None:
        author.bio = payload.bio
    if payload.avatar_url is not None:
        author.avatar_url = payload.avatar_url
    if payload.is_active is not None:
        author.is_active = payload.is_active

    author.save()
    return build_success_envelope({"id": str(author.id), "message": "লেখক প্রোফাইল আপডেট করা হয়েছে।"}, request=request)


@router.delete("/admin/authors/{author_id}", summary="Delete e-book author")
def admin_delete_author_endpoint(request, author_id: str):
    check_capability(request, "ebooks.upload_and_delete")
    author = EBookAuthor.objects.filter(id=author_id).first()
    if not author:
        raise NotFoundException(details={"message": "লেখক প্রোফাইল পাওয়া যায়নি।"})

    if EBook.objects.filter(author=author).exists():
        raise PorasunaException(
            code="AUTHOR_IN_USE",
            message="এই লেখকের বই যুক্ত রয়েছে, তাই প্রোফাইল মুছে ফেলা সম্ভব নয়।",
            status=400
        )

    author.delete()
    return build_success_envelope({"message": "লেখক প্রোফাইল সফলভাবে মুছে ফেলা হয়েছে।"}, request=request)


@router.post("/admin/authors/bulk-action", summary="Bulk actions on authors")
def admin_bulk_authors_endpoint(request, payload: AdminBulkAuthorSchema):
    check_capability(request, "ebooks.upload_and_delete" if payload.action == "delete" else "ebooks.view_and_edit")
    authors = EBookAuthor.objects.filter(id__in=payload.author_ids)
    count = authors.count()

    if payload.action == "activate":
        authors.update(is_active=True)
        msg = f"{count} জন লেখক সক্রিয় করা হয়েছে।"
    elif payload.action == "deactivate":
        authors.update(is_active=False)
        msg = f"{count} জন লেখক নিষ্ক্রিয় করা হয়েছে।"
    elif payload.action == "delete":
        if EBook.objects.filter(author__in=authors).exists():
            raise PorasunaException(
                code="AUTHOR_IN_USE",
                message="নির্বাচিত এক বা একাধিক লেখকের বই যুক্ত রয়েছে, তাই মুছে ফেলা সম্ভব নয়।",
                status=400
            )
        authors.delete()
        msg = f"{count} জন লেখকের প্রোফাইল মুছে ফেলা হয়েছে।"
    else:
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ অ্যাকশন নির্দেশ করা হয়েছে।", status=400)

    return build_success_envelope({"affected_count": count, "message": msg}, request=request)


# =============================================================================
# ADMIN ENDPOINTS: Digital E-Books
# =============================================================================

@router.get("/admin/ebooks", summary="List all e-books for admin with full filters")
def admin_list_ebooks_endpoint(
    request,
    search: Optional[str] = None,
    status: Optional[str] = None,
    category_id: Optional[str] = None,
    author_id: Optional[str] = None,
    storage_provider: Optional[str] = None,
    is_downloadable: Optional[bool] = None,
    file_format: Optional[str] = None,
):
    check_capability(request, "ebooks.view_and_edit")
    qs = EBook.objects.select_related("category", "author").prefetch_related("files").all().order_by("-created_at")

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(title__icontains=search) |
            models.Q(slug__icontains=search) |
            models.Q(author__name__icontains=search) |
            models.Q(category__name__icontains=search) |
            models.Q(description__icontains=search)
        )
    if status and status != "ALL":
        qs = qs.filter(status=status)
    if category_id and category_id != "ALL":
        qs = qs.filter(category__id=category_id)
    if author_id and author_id != "ALL":
        qs = qs.filter(author__id=author_id)
    if storage_provider and storage_provider != "ALL":
        qs = qs.filter(storage_provider=storage_provider)
    if is_downloadable is not None:
        qs = qs.filter(is_downloadable=is_downloadable)

    data = []
    for b in qs:
        # Determine primary file format and size
        all_files = list(b.files.all().order_by("-uploaded_at"))
        full_file = next((f for f in all_files if not f.is_sample), None)
        sample_file = next((f for f in all_files if f.is_sample), None)
        active_file = full_file or sample_file
        fmt = active_file.file_format if active_file else "pdf"
        size = active_file.file_size_bytes if active_file else 0

        if file_format and file_format != "ALL":
            if fmt.lower() != file_format.lower():
                continue

        entitlements_count = BookEntitlement.objects.filter(ebook=b).count()
        reading_progress_count = ReadingProgress.objects.filter(ebook=b).count()

        cover_url = _resolve_cover_url(b.cover_image_url)

        files_summary = [
            {
                "id": str(f.id),
                "storage_provider": f.storage_provider,
                "file_path_or_id": f.file_path_or_id,
                "file_format": f.file_format.upper(),
                "file_size_bytes": f.file_size_bytes or 0,
                "is_sample": f.is_sample,
                "uploaded_at": f.uploaded_at.isoformat() if f.uploaded_at else None,
            }
            for f in all_files
        ]

        data.append({
            "id": str(b.id),
            "title": b.title,
            "slug": b.slug,
            "category_id": str(b.category.id) if b.category else None,
            "category_name": b.category.name if b.category else "-",
            "author_id": str(b.author.id) if b.author else None,
            "author_name": b.author.name if b.author else "-",
            "regular_price": float(b.regular_price),
            "sale_price": float(b.sale_price) if b.sale_price is not None else None,
            "effective_price": float(b.sale_price) if (b.sale_price is not None and b.sale_price > 0) else float(b.regular_price),
            "cover_image_url": cover_url,
            "description": b.description or "",
            "total_pages": b.total_pages or 1,
            "is_downloadable": b.is_downloadable,
            "storage_provider": b.storage_provider,
            "status": b.status,
            "file_format": fmt,
            "file_size_bytes": size,
            "has_file": active_file is not None,
            "has_full_file": full_file is not None,
            "has_sample_file": sample_file is not None,
            "sample_pages_spec": b.sample_pages_spec or "",
            "files": files_summary,
            "entitlements_count": entitlements_count,
            "reading_progress_count": reading_progress_count,
            "published_at": b.published_at.isoformat() if b.published_at else None,
            "created_at": b.created_at.isoformat(),
        })

    counts = {
        "total": EBook.objects.count(),
        "published": EBook.objects.filter(status="PUBLISHED").count(),
        "draft": EBook.objects.filter(status="DRAFT").count(),
        "archived": EBook.objects.filter(status="ARCHIVED").count(),
        "combos": EBookCombo.objects.count(),
        "local_storage": EBook.objects.filter(storage_provider="server_local").count(),
        "google_drive": EBook.objects.filter(storage_provider="google_drive").count(),
    }

    return build_success_envelope({"ebooks": data, "counts": counts}, request=request)


@router.post("/admin/ebooks/upload-cover", summary="Upload cover image for ebook or combo from local computer")
def admin_upload_cover_image(request, file: UploadedFile = File(...)):
    check_capability(request, ("ebooks.upload_and_delete", "ebooks.view_and_edit"))

    raw_bytes = _read_uploaded_bounded(
        file,
        MAX_COVER_UPLOAD_BYTES,
        too_large_code="FILE_TOO_LARGE",
        too_large_message="কভার ছবির আকার সর্বোচ্চ ৫ মেগাবাইট (5 MB) হতে পারবে।",
        too_large_status=400,
    )
    if not raw_bytes:
        raise PorasunaException(
            code="EMPTY_FILE",
            message="খালি ফাইল আপলোড করা যাবে না।",
            status=400,
        )

    try:
        from PIL import Image, ImageOps
        with Image.open(io.BytesIO(raw_bytes)) as img_probe:
            img_probe.verify()
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            fmt = (img.format or "PNG").upper()
            fmt_map = {"JPEG": ("JPEG", ".jpg"), "PNG": ("PNG", ".png"), "WEBP": ("WEBP", ".webp"), "GIF": ("GIF", ".gif")}
            save_fmt, out_ext = fmt_map.get(fmt, ("PNG", ".png"))
            out_buf = io.BytesIO()
            if save_fmt == "JPEG" and img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            img.save(out_buf, format=save_fmt)
            clean_bytes = out_buf.getvalue()
    except Exception:
        raise PorasunaException(
            code="INVALID_IMAGE_FORMAT",
            message="অবৈধ ছবির ফরম্যাট বা ক্ষতিগ্রস্ত ফাইল। বৈধ JPG, PNG, WebP বা GIF ছবি আপলোড করুন।",
            status=400,
        )

    covers_dir = os.path.join(settings.MEDIA_ROOT, "covers")
    os.makedirs(covers_dir, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{out_ext}"
    dest_path = os.path.join(covers_dir, filename)
    with open(dest_path, "wb") as f:
        f.write(clean_bytes)

    media_url = getattr(settings, "MEDIA_URL", "/media/") or "/media/"
    if not media_url.startswith("/"):
        media_url = f"/{media_url}"
    if not media_url.endswith("/"):
        media_url = f"{media_url}/"

    return build_success_envelope({
        "url": f"{media_url}covers/{filename}",
        "message": "কভার ছবি সফলভাবে আপলোড হয়েছে।",
    }, request=request)


@router.post("/admin/ebooks/bulk-action", summary="Bulk actions on e-books")
def admin_bulk_ebooks_endpoint(request, payload: AdminBulkEBookSchema):
    check_capability(request, "ebooks.upload_and_delete" if payload.action == "delete" else "ebooks.view_and_edit")
    books = EBook.objects.filter(id__in=payload.ebook_ids)
    count = books.count()

    if payload.action == "publish":
        books.update(status="PUBLISHED", published_at=timezone.now())
        msg = f"{count} টি ই-বুক সফলভাবে প্রকাশিত হয়েছে।"
    elif payload.action == "draft":
        books.update(status="DRAFT")
        msg = f"{count} টি ই-বুক খসড়ায় (Draft) স্থানান্তর করা হয়েছে।"
    elif payload.action == "archive":
        books.update(status="ARCHIVED")
        msg = f"{count} টি ই-বুক আর্কাইভে রাখা হয়েছে।"
    elif payload.action == "delete":
        with transaction.atomic():
            from apps.commerce.models import OrderItem
            if OrderItem.objects.filter(ebook__in=books).exists():
                raise PorasunaException(
                    code="EBOOK_IN_ORDERS",
                    message="অর্ডার হিস্ট্রি থাকায় এক বা একাধিক ই-বুক স্থায়ীভাবে মুছে ফেলা যাবে না; অনুগ্রহ করে আর্কাইভ (Archived) করুন।",
                    status=409,
                )
            BookEntitlement.objects.filter(ebook__in=books).delete()
            books.delete()
        msg = f"{count} টি ই-বুক মুছে ফেলা হয়েছে।"
    else:
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ অ্যাকশন নির্দেশ করা হয়েছে।", status=400)

    return build_success_envelope({"affected_count": count, "message": msg}, request=request)


@router.post("/admin/ebooks", summary="Create new e-book")
def admin_create_ebook_endpoint(request, payload: AdminCreateEBookSchema):
    check_capability(request, "ebooks.view_and_edit")

    category = EBookCategory.objects.filter(id=payload.category_id).first()
    if not category:
        raise NotFoundException(details={"message": "ক্যাটাগরি পাওয়া যায়নি।"})

    author = EBookAuthor.objects.filter(id=payload.author_id).first()
    if not author:
        raise NotFoundException(details={"message": "লেখক পাওয়া যায়নি।"})

    slug = (payload.slug or "").strip().lower()
    if not slug:
        slug = slugify(payload.title) or str(uuid.uuid4())[:8]

    base_slug = slug
    idx = 1
    while EBook.objects.filter(slug=slug).exists():
        slug = f"{base_slug}-{idx}"
        idx += 1

    status = payload.status or "DRAFT"
    published_at = timezone.now() if status == "PUBLISHED" else None

    book = EBook.objects.create(
        title=payload.title.strip(),
        slug=slug,
        category=category,
        author=author,
        regular_price=Decimal(str(payload.regular_price)),
        sale_price=Decimal(str(payload.sale_price)) if payload.sale_price is not None else None,
        cover_image_url=payload.cover_image_url or "",
        description=payload.description or "",
        is_downloadable=payload.is_downloadable,
        storage_provider=payload.storage_provider or "server_local",
        status=status,
        published_at=published_at,
        total_pages=payload.total_pages or 0,
    )

    return build_success_envelope({
        "id": str(book.id),
        "title": book.title,
        "slug": book.slug,
        "message": "নতুন ই-বুক সফলভাবে তৈরি করা হয়েছে।"
    }, request=request)


@router.patch("/admin/ebooks/{ebook_id}", summary="Update e-book")
def admin_update_ebook_endpoint(request, ebook_id: str, payload: AdminUpdateEBookSchema):
    check_capability(request, "ebooks.view_and_edit")
    book = EBook.objects.filter(id=ebook_id).first()
    if not book:
        raise NotFoundException(details={"message": "ই-বুক পাওয়া যায়নি।"})

    if payload.title is not None:
        book.title = payload.title.strip()
    if payload.slug is not None:
        new_slug = payload.slug.strip().lower()
        if new_slug and new_slug != book.slug:
            if EBook.objects.filter(slug=new_slug).exclude(id=book.id).exists():
                raise PorasunaException(code="SLUG_EXISTS", message="এই স্ল্যাগ ইতিমধ্যে ব্যবহৃত হয়েছে।", status=400)
            book.slug = new_slug
    if payload.category_id is not None:
        cat = EBookCategory.objects.filter(id=payload.category_id).first()
        if cat:
            book.category = cat
    if payload.author_id is not None:
        auth = EBookAuthor.objects.filter(id=payload.author_id).first()
        if auth:
            book.author = auth
    if payload.regular_price is not None:
        book.regular_price = Decimal(str(payload.regular_price))
    if payload.clear_sale_price:
        book.sale_price = None
    elif payload.sale_price is not None:
        book.sale_price = Decimal(str(payload.sale_price))
    if payload.cover_image_url is not None:
        book.cover_image_url = payload.cover_image_url
    if payload.description is not None:
        book.description = payload.description
    if payload.is_downloadable is not None:
        book.is_downloadable = payload.is_downloadable
    if payload.storage_provider is not None:
        book.storage_provider = payload.storage_provider
    if payload.total_pages is not None:
        book.total_pages = payload.total_pages
    if payload.status is not None:
        book.status = payload.status
        if payload.status == "PUBLISHED" and not book.published_at:
            book.published_at = timezone.now()

    book.save()
    return build_success_envelope({"id": str(book.id), "message": "ই-বুকের তথ্য সফলভাবে আপডেট হয়েছে।"}, request=request)


@router.delete("/admin/ebooks/{ebook_id}", summary="Delete e-book")
def admin_delete_ebook_endpoint(request, ebook_id: str):
    check_capability(request, "ebooks.upload_and_delete")
    book = EBook.objects.filter(id=ebook_id).first()
    if not book:
        raise NotFoundException(details={"message": "ই-বুক পাওয়া যায়নি।"})
    with transaction.atomic():
        from apps.commerce.models import OrderItem
        if OrderItem.objects.filter(ebook=book).exists():
            raise PorasunaException(
                code="EBOOK_IN_ORDERS",
                message="এই ই-বুকের অর্ডার ইতিহাস রয়েছে; সরাসরি মুছে না ফেলে আর্কাইভ (Archived) করুন।",
                status=409,
            )
        BookEntitlement.objects.filter(ebook=book).delete()
        book.delete()
    return build_success_envelope({"message": "ই-বুকটি সফলভাবে মুছে ফেলা হয়েছে।"}, request=request)


@router.post("/admin/ebooks/{ebook_id}/duplicate", summary="Duplicate an e-book as draft")
def admin_duplicate_ebook_endpoint(request, ebook_id: str):
    check_capability(request, "ebooks.view_and_edit")
    orig = EBook.objects.filter(id=ebook_id).first()
    if not orig:
        raise NotFoundException(details={"message": "ই-বুক পাওয়া যায়নি।"})

    base_slug = f"{orig.slug}-copy"
    slug = base_slug
    idx = 1
    while EBook.objects.filter(slug=slug).exists():
        slug = f"{base_slug}-{idx}"
        idx += 1

    copy_book = EBook.objects.create(
        title=f"{orig.title} (কপি)",
        slug=slug,
        category=orig.category,
        author=orig.author,
        regular_price=orig.regular_price,
        sale_price=orig.sale_price,
        cover_image_url=orig.cover_image_url,
        description=orig.description,
        total_pages=orig.total_pages,
        is_downloadable=orig.is_downloadable,
        storage_provider=orig.storage_provider,
        status="DRAFT",
        published_at=None,
    )
    return build_success_envelope({
        "id": str(copy_book.id),
        "title": copy_book.title,
        "message": "ই-বুকটির একটি খসড়া (Draft) কপি তৈরি হয়েছে।"
    }, request=request)


# =============================================================================
# ADMIN ENDPOINTS: E-Book Files
# =============================================================================

@router.get("/admin/files", summary="List e-book file references")
def admin_list_files_endpoint(
    request,
    search: Optional[str] = None,
    storage_provider: Optional[str] = None,
    file_format: Optional[str] = None,
    is_sample: Optional[bool] = None,
):
    check_capability(request, "ebooks.view_and_edit")
    qs = EBookFile.objects.select_related("ebook").all().order_by("-uploaded_at")

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(ebook__title__icontains=search) |
            models.Q(file_path_or_id__icontains=search) |
            models.Q(sha256_hash__icontains=search)
        )
    if storage_provider and storage_provider != "ALL":
        qs = qs.filter(storage_provider=storage_provider)
    if file_format and file_format != "ALL":
        qs = qs.filter(file_format=file_format.lower())
    if is_sample is not None:
        qs = qs.filter(is_sample=is_sample)

    data = []
    sync_budget = 5
    for f in qs:
        if (f.file_size_bytes or 0) <= 0 and sync_budget > 0:
            _sync_local_cached_file_metadata(f)
            sync_budget -= 1
        # Format size in KB or MB
        size = f.file_size_bytes or 0
        if size >= 1048576:
            fmt_size = f"{size / 1048576:.1f} MB"
        elif size >= 1024:
            fmt_size = f"{size / 1024:.0f} KB"
        else:
            fmt_size = f"{size} B"

        data.append({
            "id": str(f.id),
            "ebook_id": str(f.ebook.id) if f.ebook else None,
            "ebook_title": f.ebook.title if f.ebook else "Unknown",
            "storage_provider": f.storage_provider,
            "file_path_or_id": f.file_path_or_id,
            "file_format": f.file_format.upper(),
            "file_size_bytes": size,
            "file_size_formatted": fmt_size,
            "sha256_hash": f.sha256_hash,
            "is_sample": f.is_sample,
            "uploaded_at": f.uploaded_at.isoformat() if f.uploaded_at else None,
        })

    counts = {
        "total": EBookFile.objects.count(),
        "pdf": EBookFile.objects.filter(file_format="pdf").count(),
        "html": EBookFile.objects.filter(file_format="html").count(),
    }

    return build_success_envelope({"files": data, "counts": counts}, request=request)


@router.post("/admin/files/link", summary="Link an existing storage file or Drive ID to an e-book")
def admin_link_file_endpoint(request, payload: AdminLinkFileSchema):
    check_capability(request, "ebooks.upload_and_delete")
    ebook = EBook.objects.filter(id=payload.ebook_id).first()
    if not ebook:
        raise NotFoundException(details={"message": "ই-বুক পাওয়া যায়নি।"})

    storage_provider = payload.storage_provider or "google_drive"
    file_ref = payload.file_path_or_id.strip()
    requested_fmt = (payload.file_format or "auto").lower().strip()
    resolved_fmt = "html" if requested_fmt == "html" else "pdf"
    detected_size = 0
    detected_sha = ""
    detected_pages: Optional[int] = None

    # Inspect stream to auto-detect format, byte size, SHA-256 hash, and page count
    try:
        meta = _inspect_storage_stream_metadata(storage_provider, file_ref, fallback_fmt=resolved_fmt)
        if requested_fmt == "auto" or meta["file_size_bytes"] > 0:
            resolved_fmt = meta["file_format"]
        detected_size = meta["file_size_bytes"]
        detected_sha = meta["sha256_hash"]
        detected_pages = meta["total_pages"]
    except Exception:
        pass

    is_sample = bool(payload.is_sample)
    existing_file = EBookFile.objects.filter(ebook=ebook, is_sample=is_sample).order_by("-uploaded_at").first()
    if existing_file:
        existing_file.storage_provider = storage_provider
        existing_file.file_path_or_id = file_ref
        existing_file.file_format = resolved_fmt
        if detected_size > 0:
            existing_file.file_size_bytes = detected_size
        if detected_sha:
            existing_file.sha256_hash = detected_sha
        existing_file.save()
        ebook_file = existing_file
    else:
        ebook_file = EBookFile.objects.create(
            ebook=ebook,
            is_sample=is_sample,
            storage_provider=storage_provider,
            file_path_or_id=file_ref,
            file_format=resolved_fmt,
            file_size_bytes=detected_size,
            sha256_hash=detected_sha,
        )
    if not is_sample:
        ebook.storage_provider = storage_provider
        update_fields = ["storage_provider"]
        if detected_pages and detected_pages > 0:
            ebook.total_pages = detected_pages
            update_fields.append("total_pages")
        ebook.save(update_fields=update_fields)

    return build_success_envelope({
        "id": str(ebook_file.id),
        "file_format": resolved_fmt,
        "file_size_bytes": ebook_file.file_size_bytes,
        "sha256_hash": ebook_file.sha256_hash,
        "total_pages": detected_pages or ebook.total_pages,
        "message": "ই-বুকের ফাইল রেফারেন্স সফলভাবে সংযুক্ত করা হয়েছে।"
    }, request=request)


class AdminSamplePagesIn(Schema):
    sample_pages_spec: str = ""


@router.post("/admin/ebooks/{ebook_id}/sample-pages", summary="Configure alternative sample pages from main book")
def admin_update_sample_pages(request, ebook_id: str, payload: AdminSamplePagesIn):
    check_capability(request, "ebooks.view_and_edit")
    ebook = get_ebook_by_id_or_slug(ebook_id)
    raw_spec = (payload.sample_pages_spec or "").translate(_BN_TO_EN_DIGITS).strip()
    parsed = _parse_sample_pages_spec(raw_spec)
    ebook.sample_pages_spec = raw_spec
    ebook.save(update_fields=["sample_pages_spec", "updated_at"])
    return build_success_envelope({
        "ebook_id": str(ebook.id),
        "sample_pages_spec": ebook.sample_pages_spec,
        "parsed_pages": parsed,
        "message": (
            f"মূল বই থেকে {len(parsed)}টি পৃষ্ঠা নমুনা প্রিভিউ হিসেবে নির্ধারণ করা হয়েছে।"
            if parsed
            else "মূল বই থেকে নমুনা পৃষ্ঠা নির্ধারণ মুছে ফেলা হয়েছে।"
        ),
    }, request=request)


@router.get("/admin/ebooks/{ebook_id}/ai-index/status", summary="Get Book-Wide RAG indexing status")
def admin_get_ebook_ai_index_status(request, ebook_id: str):
    from apps.ebooks.rag_service import get_rag_index_status

    check_capability(request, "ebooks.view_and_edit")
    ebook = get_ebook_by_id_or_slug(ebook_id)
    return build_success_envelope(get_rag_index_status(str(ebook.id)), request=request)


@router.post("/admin/ebooks/{ebook_id}/ai-index", summary="Build or rebuild Book-Wide RAG chunk index for an e-book")
def admin_build_ebook_ai_index(request, ebook_id: str, generate_embeddings: bool = True):
    import json as _json
    from apps.ebooks.rag_service import index_ebook_for_rag

    check_capability(request, "ebooks.view_and_edit")
    ebook = get_ebook_by_id_or_slug(ebook_id)
    gen_emb = bool(generate_embeddings)
    if request.body:
        try:
            body_obj = _json.loads(request.body.decode("utf-8"))
            if isinstance(body_obj, dict) and "generate_embeddings" in body_obj:
                gen_emb = bool(body_obj["generate_embeddings"])
        except (ValueError, UnicodeDecodeError):
            pass
    status = index_ebook_for_rag(ebook, generate_embeddings=gen_emb)
    return build_success_envelope(status, request=request)


@router.get("/admin/ai-assistant/config", summary="Get live AI assistant configuration, stats, and per-book RAG status")
def admin_get_ai_assistant_config(request):
    from django.db.models import Count, Q, Sum
    from apps.ebooks.ai_assistant_service import get_public_safe_ai_config
    from apps.ebooks.models import EBookContentChunk, EBookAiCachedAnswer

    check_capability(request, "ebooks.view_and_edit")
    config_data = get_public_safe_ai_config()

    chunk_stats = (
        EBookContentChunk.objects.values("ebook_id")
        .annotate(
            chunks_count=Count("id"),
            pages_indexed=Count("page_number", distinct=True),
            embeddings_count=Count("id", filter=~Q(embedding_json=[])),
        )
    )
    stats_by_book = {str(r["ebook_id"]): r for r in chunk_stats}

    books_qs = EBook.objects.order_by("-created_at")[:100]
    books_list = []
    for b in books_qs:
        st = stats_by_book.get(str(b.id))
        main_file = EBookFile.objects.filter(ebook=b, is_sample=False).order_by("-uploaded_at").first()
        books_list.append({
            "id": str(b.id),
            "title": b.title,
            "status": b.status,
            "total_pages": b.total_pages or 0,
            "has_main_file": bool(main_file),
            "file_format": main_file.file_format if main_file else "",
            "indexed": bool(st and st["chunks_count"] > 0),
            "chunks_count": int(st["chunks_count"]) if st else 0,
            "pages_indexed": int(st["pages_indexed"]) if st else 0,
            "embeddings_count": int(st["embeddings_count"]) if st else 0,
        })

    cache_agg = EBookAiCachedAnswer.objects.aggregate(
        total_cached=Count("id"),
        total_hits=Sum("hit_count"),
    )

    return build_success_envelope({
        "config": config_data,
        "summary": {
            "total_books": EBook.objects.count(),
            "indexed_books": len(stats_by_book),
            "total_chunks": EBookContentChunk.objects.count(),
            "total_embeddings": EBookContentChunk.objects.exclude(embedding_json=[]).count(),
            "total_cached_answers": int(cache_agg.get("total_cached") or 0),
            "total_cache_hits": int(cache_agg.get("total_hits") or 0),
        },
        "books": books_list,
    }, request=request)


@router.post("/admin/ai-assistant/config", summary="Update live AI assistant controls in PlatformSetting")
def admin_update_ai_assistant_config(request):
    import json as _json
    from apps.core_platform.models import PlatformSetting, AuditLog
    from apps.ebooks.ai_assistant_service import (
        AI_CONFIG_SETTING_ID,
        get_public_safe_ai_config,
        invalidate_ai_runtime_config_cache,
        sanitize_ai_config_update,
    )

    admin_user = check_capability(request, "ebooks.view_and_edit")
    raw_body: Dict[str, Any] = {}
    if request.body:
        try:
            parsed = _json.loads(request.body.decode("utf-8"))
            if isinstance(parsed, dict):
                raw_body = parsed
        except (ValueError, UnicodeDecodeError):
            raise PorasunaException(
                code="VALIDATION_ERROR",
                message="অবৈধ JSON ডেটা পাঠানো হয়েছে।",
                status=400,
            )

    cleaned = sanitize_ai_config_update(raw_body)
    PlatformSetting.objects.update_or_create(
        id=AI_CONFIG_SETTING_ID,
        defaults={
            "value": cleaned,
            "description": "Live controls for Single-Provider Google Gemini In-Reader AI Study Assistant.",
            "is_public": False,
        },
    )
    invalidate_ai_runtime_config_cache()
    try:
        from apps.core_platform.network import get_trusted_client_ip

        AuditLog.objects.create(
            actor_user=admin_user if hasattr(admin_user, "id") else None,
            action="AI_ASSISTANT_CONFIG_UPDATED",
            resource_type="PlatformSetting",
            resource_id=AI_CONFIG_SETTING_ID,
            ip_address=get_trusted_client_ip(request, default="127.0.0.1"),
            user_agent=(request.META.get("HTTP_USER_AGENT") or "")[:300],
            payload={
                "enabled": cleaned["enabled"],
                "rag_enabled": cleaned["rag_enabled"],
                "daily_quota_per_user": cleaned["daily_quota_per_user"],
                "sample_daily_quota_per_ip": cleaned["sample_daily_quota_per_ip"],
                "allow_answer_copy": cleaned["allow_answer_copy"],
                "model": cleaned["model"],
            },
        )
    except Exception:
        pass

    return build_success_envelope({
        "config": get_public_safe_ai_config(),
        "message": "AI অ্যাসিস্ট্যান্ট কনফিগারেশন সফলভাবে সংরক্ষিত হয়েছে।",
    }, request=request)


@router.post("/admin/files/sync-metadata", summary="Sync byte size, SHA-256 and page counts for linked files")
def admin_sync_files_metadata_endpoint(request):
    check_capability(request, "ebooks.view_and_edit")
    files_qs = EBookFile.objects.select_related("ebook").all()
    updated_count = 0
    failed_count = 0
    for f in files_qs:
        if (f.file_size_bytes or 0) > 0 and f.sha256_hash:
            continue
        try:
            meta = _inspect_storage_stream_metadata(f.storage_provider, f.file_path_or_id, fallback_fmt=f.file_format)
            if meta["file_size_bytes"] > 0:
                f.file_size_bytes = meta["file_size_bytes"]
                f.sha256_hash = meta["sha256_hash"]
                f.file_format = meta["file_format"]
                f.save(update_fields=["file_size_bytes", "sha256_hash", "file_format"])
                if not f.is_sample and f.ebook and meta["total_pages"] > 0:
                    EBook.objects.filter(id=f.ebook.id).update(total_pages=meta["total_pages"])
                updated_count += 1
        except Exception:
            failed_count += 1

    return build_success_envelope({
        "updated_count": updated_count,
        "failed_count": failed_count,
        "message": f"{updated_count} টি ফাইলের সাইজ, SHA-256 ও পেজ সংখ্যা হালনাগাদ হয়েছে।"
    }, request=request)


class AdminBulkIdsSchema(Schema):
    ids: List[str]


@router.post("/admin/files/bulk-delete", summary="Bulk delete e-book file references")
def admin_bulk_delete_files_endpoint(request, payload: AdminBulkIdsSchema):
    check_capability(request, "ebooks.upload_and_delete")
    qs = EBookFile.objects.filter(id__in=payload.ids)
    count = qs.count()
    qs.delete()
    return build_success_envelope({
        "affected_count": count,
        "message": f"{count} টি ফাইল রেফারেন্স মুছে ফেলা হয়েছে।"
    }, request=request)


@router.get("/admin/files/{file_id}/preview-token", summary="Issue admin-scoped preview token for a specific file")
def admin_file_preview_token_endpoint(request, file_id: str):
    """
    Strictly permission-checked endpoint for admins/staff to preview an exact
    EBookFile (Sample vs Full) without bypassing standard JWT authentication.
    """
    user = check_capability(request, ("ebooks.upload_and_delete", "ebooks.view_and_edit"))
    ebook_file = EBookFile.objects.select_related("ebook").filter(id=file_id).first()
    if not ebook_file or not ebook_file.ebook:
        raise NotFoundException(details={"message": "ফাইল পাওয়া যায়নি।"})

    return build_success_envelope(
        _issue_reader_session_token(
            request=request,
            user=user,
            ebook=ebook_file.ebook,
            active_file=ebook_file,
            active_entitlement=None,
            is_admin_preview=True,
        ),
        request=request,
    )


@router.delete("/admin/files/{file_id}", summary="Delete e-book file reference")
def admin_delete_file_endpoint(request, file_id: str):
    check_capability(request, "ebooks.upload_and_delete")
    f = EBookFile.objects.filter(id=file_id).first()
    if not f:
        raise NotFoundException(details={"message": "ফাইল পাওয়া যায়নি।"})
    f.delete()
    return build_success_envelope({"message": "ফাইল রেফারেন্স মুছে ফেলা হয়েছে।"}, request=request)


# =============================================================================
# ADMIN ENDPOINTS: Book Entitlements
# =============================================================================

@router.get("/admin/entitlements", summary="List book entitlements for admin")
def admin_list_entitlements_endpoint(
    request,
    search: Optional[str] = None,
    status: Optional[str] = None,
    ebook_id: Optional[str] = None,
    is_download_allowed: Optional[bool] = None,
):
    check_capability(request, ("orders.view_order_details", "ebooks.view_and_edit"))
    qs = BookEntitlement.objects.select_related("user", "ebook", "order").all().order_by("-granted_at")

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(user__email__icontains=search) |
            models.Q(user__phone__icontains=search) |
            models.Q(ebook__title__icontains=search) |
            models.Q(order__order_number__icontains=search)
        )
    if status and status != "ALL":
        qs = qs.filter(status=status)
    if ebook_id and ebook_id != "ALL":
        qs = qs.filter(ebook__id=ebook_id)
    if is_download_allowed is not None:
        qs = qs.filter(is_download_allowed=is_download_allowed)

    total_entitlements = BookEntitlement.objects.count()
    active_entitlements = BookEntitlement.objects.filter(status="ACTIVE").count()

    data = []
    for ent in qs[:150]:
        data.append({
            "id": str(ent.id),
            "user_id": str(ent.user.id),
            "user_email": ent.user.email,
            "user_phone": ent.user.phone or "-",
            "user_name": ent.user.get_full_name() or "User",
            "ebook_id": str(ent.ebook.id),
            "ebook_title": ent.ebook.title,
            "order_number": ent.order.order_number if ent.order else "Manual / Admin",
            "is_download_allowed": ent.is_download_allowed,
            "status": ent.status,
            "granted_at": ent.granted_at.isoformat() if ent.granted_at else None,
            "revoked_at": ent.revoked_at.isoformat() if ent.revoked_at else None,
        })

    return build_success_envelope({
        "entitlements": data,
        "counts": {
            "total": total_entitlements,
            "active": active_entitlements,
            "revoked": total_entitlements - active_entitlements,
        }
    }, request=request)


@router.post("/admin/entitlements/bulk-action", summary="Bulk actions on entitlements")
def admin_bulk_entitlements_endpoint(request, payload: AdminBulkEntitlementSchema):
    check_capability(request, ("orders.manage_all", "ebooks.upload_and_delete"))
    ents = BookEntitlement.objects.filter(id__in=payload.entitlement_ids)
    count = ents.count()

    if payload.action == "activate":
        ents.update(status="ACTIVE", revoked_at=None)
        msg = f"{count} টি লাইব্রেরি অধিকার সক্রিয় করা হয়েছে।"
    elif payload.action == "revoke":
        ents.update(status="REVOKED", revoked_at=timezone.now())
        msg = f"{count} টি লাইব্রেরি অধিকার প্রত্যাহার (বাতিল) করা হয়েছে।"
    elif payload.action == "allow_download":
        ents.update(is_download_allowed=True)
        msg = f"{count} টি রেকর্ডে অফলাইন ডাউনলোড অনুমতি দেওয়া হয়েছে।"
    elif payload.action == "deny_download":
        ents.update(is_download_allowed=False)
        msg = f"{count} টি রেকর্ডে অফলাইন ডাউনলোড বন্ধ করা হয়েছে।"
    elif payload.action == "delete":
        ents.delete()
        msg = f"{count} টি রেকর্ড মুছে ফেলা হয়েছে।"
    else:
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ অ্যাকশন নির্দেশ করা হয়েছে।", status=400)

    return build_success_envelope({"affected_count": count, "message": msg}, request=request)


@router.post("/admin/entitlements", summary="Grant book entitlement to user")
def admin_grant_entitlement_endpoint(request, payload: AdminGrantEntitlementSchema):
    check_capability(request, ("orders.manage_all", "ebooks.upload_and_delete"))
    user = User.objects.filter(id=payload.user_id).first()
    if not user:
        raise NotFoundException(details={"message": "ব্যবহারকারী পাওয়া যায়নি।"})

    ebook = EBook.objects.filter(id=payload.ebook_id).first()
    if not ebook:
        raise NotFoundException(details={"message": "ই-বুক পাওয়া যায়নি।"})

    ent, created = BookEntitlement.objects.update_or_create(
        user=user,
        ebook=ebook,
        defaults={
            "is_download_allowed": payload.is_download_allowed or False,
            "status": payload.status or "ACTIVE",
            "revoked_at": None if (payload.status or "ACTIVE") == "ACTIVE" else timezone.now(),
        }
    )

    return build_success_envelope({
        "id": str(ent.id),
        "message": f"'{user.email}' কে '{ebook.title}' পড়ার অধিকার সফলভাবে প্রদান করা হয়েছে।"
    }, request=request)


@router.post("/admin/entitlements/{entitlement_id}/toggle-status", summary="Toggle entitlement status")
def admin_toggle_entitlement_status_endpoint(request, entitlement_id: str):
    check_capability(request, ("orders.manage_all", "ebooks.upload_and_delete"))
    ent = BookEntitlement.objects.filter(id=entitlement_id).first()
    if not ent:
        raise NotFoundException(details={"message": "লাইব্রেরি অধিকার পাওয়া যায়নি।"})

    if ent.status == "ACTIVE":
        ent.status = "REVOKED"
        ent.revoked_at = timezone.now()
        msg = "বইটির অধিকার বাতিল করা হয়েছে।"
    else:
        ent.status = "ACTIVE"
        ent.revoked_at = None
        msg = "বইটির অধিকার সক্রিয় করা হয়েছে।"

    ent.save()
    return build_success_envelope({"id": str(ent.id), "status": ent.status, "message": msg}, request=request)


@router.post("/admin/entitlements/{entitlement_id}/toggle-download", summary="Toggle download permission on entitlement")
def admin_toggle_entitlement_download_endpoint(request, entitlement_id: str):
    check_capability(request, ("orders.manage_all", "ebooks.upload_and_delete"))
    ent = BookEntitlement.objects.filter(id=entitlement_id).first()
    if not ent:
        raise NotFoundException(details={"message": "লাইব্রেরি অধিকার পাওয়া যায়নি।"})

    ent.is_download_allowed = not ent.is_download_allowed
    ent.save(update_fields=["is_download_allowed"])
    msg = (
        "অফলাইন PDF ডাউনলোড অনুমতি চালু করা হয়েছে।"
        if ent.is_download_allowed
        else "অফলাইন PDF ডাউনলোড বন্ধ করে শুধুমাত্র রিডার করা হয়েছে।"
    )
    return build_success_envelope({
        "id": str(ent.id),
        "is_download_allowed": ent.is_download_allowed,
        "message": msg,
    }, request=request)


@router.delete("/admin/entitlements/{entitlement_id}", summary="Delete entitlement record")
def admin_delete_entitlement_endpoint(request, entitlement_id: str):
    check_capability(request, ("orders.manage_all", "ebooks.upload_and_delete"))
    ent = BookEntitlement.objects.filter(id=entitlement_id).first()
    if not ent:
        raise NotFoundException(details={"message": "লাইব্রেরি অধিকার পাওয়া যায়নি।"})
    ent.delete()
    return build_success_envelope({"message": "লাইব্রেরি অধিকার রেকর্ড মুছে ফেলা হয়েছে।"}, request=request)


# =============================================================================
# ADMIN ENDPOINTS: Reading Progress Records
# =============================================================================

@router.get("/admin/progress", summary="List reading progress records for admin")
def admin_list_progress_endpoint(
    request,
    search: Optional[str] = None,
    ebook_id: Optional[str] = None,
    completion: Optional[str] = None,
):
    check_capability(request, "ebooks.view_and_edit")
    qs = ReadingProgress.objects.select_related("user", "ebook").all().order_by("-updated_at")

    if search:
        search = search.strip()
        qs = qs.filter(
            models.Q(user__email__icontains=search) |
            models.Q(user__phone__icontains=search) |
            models.Q(ebook__title__icontains=search) |
            models.Q(last_device_name__icontains=search)
        )
    if ebook_id and ebook_id != "ALL":
        qs = qs.filter(ebook__id=ebook_id)
    if completion == "completed":
        qs = qs.filter(reading_percentage__gte=90)
    elif completion == "in_progress":
        qs = qs.filter(reading_percentage__gt=0, reading_percentage__lt=90)
    elif completion == "started":
        qs = qs.filter(reading_percentage__lte=10)

    data = []
    for p in qs[:150]:
        data.append({
            "id": str(p.id),
            "user_id": str(p.user.id),
            "user_email": p.user.email,
            "user_phone": p.user.phone or "-",
            "user_name": p.user.get_full_name() or "User",
            "ebook_id": str(p.ebook.id),
            "ebook_title": p.ebook.title,
            "last_read_page": p.last_read_page,
            "total_pages": p.total_pages,
            "scroll_offset_ratio": float(p.scroll_offset_ratio),
            "reading_percentage": float(p.reading_percentage),
            "last_device_name": p.last_device_name or "Web Browser",
            "updated_at": p.updated_at.isoformat() if p.updated_at else None,
        })

    return build_success_envelope({"records": data, "total_count": qs.count()}, request=request)


@router.post("/admin/progress/bulk-reset", summary="Bulk reset reading progress records")
def admin_bulk_reset_progress_endpoint(request, payload: AdminBulkIdsSchema):
    check_capability(request, "ebooks.view_and_edit")
    qs = ReadingProgress.objects.filter(id__in=payload.ids)
    count = qs.count()
    qs.delete()
    return build_success_envelope({
        "affected_count": count,
        "message": f"{count} টি রিডিং প্রগ্রেস রেকর্ড রিসেট করা হয়েছে।"
    }, request=request)


@router.delete("/admin/progress/{progress_id}", summary="Reset or delete reading progress")
def admin_delete_progress_endpoint(request, progress_id: str):
    check_capability(request, "ebooks.view_and_edit")
    p = ReadingProgress.objects.filter(id=progress_id).first()
    if not p:
        raise NotFoundException(details={"message": "প্রগ্রেস রেকর্ড পাওয়া যায়নি।"})
    p.delete()
    return build_success_envelope({"message": "রিডিং প্রগ্রেস রেকর্ড রিসেট করা হয়েছে।"}, request=request)


# =============================================================================
# COMBO & BUNDLE OFFERS (কম্বো ও বান্ডেল বুক সেলস সিস্টেম)
# =============================================================================

class AdminCreateComboSchema(Schema):
    title: str
    slug: Optional[str] = None
    tagline: Optional[str] = None
    description: Optional[str] = None
    cover_image_url: Optional[str] = None
    ebook_ids: List[str]
    regular_price: Optional[Decimal] = None
    combo_price: Decimal
    badge_text: Optional[str] = "স্পেশাল কম্বো অফার"
    is_active: Optional[bool] = True
    display_order: Optional[int] = 0


class AdminUpdateComboSchema(Schema):
    title: Optional[str] = None
    slug: Optional[str] = None
    tagline: Optional[str] = None
    description: Optional[str] = None
    cover_image_url: Optional[str] = None
    ebook_ids: Optional[List[str]] = None
    regular_price: Optional[Decimal] = None
    combo_price: Optional[Decimal] = None
    badge_text: Optional[str] = None
    is_active: Optional[bool] = None
    display_order: Optional[int] = None


class AdminBulkComboSchema(Schema):
    combo_ids: List[str]
    action: str  # "activate", "deactivate", "delete"


def serialize_combo(c: EBookCombo, include_books: bool = True, include_unpublished: bool = False) -> dict:
    books_data = []
    if include_books:
        books_qs = c.ebooks.all() if include_unpublished else c.ebooks.filter(status='PUBLISHED')
        for b in books_qs.select_related('author', 'category'):
            cover_url = _resolve_cover_url(b.cover_image_url)
            books_data.append({
                "id": str(b.id),
                "title": b.title,
                "slug": b.slug,
                "status": b.status,
                "author_name": b.author.name if b.author else "",
                "category_name": b.category.name if b.category else "",
                "regular_price": str(b.regular_price),
                "sale_price": str(b.sale_price) if b.sale_price else str(b.regular_price),
                "cover_image_url": cover_url,
                "total_pages": b.total_pages,
            })
    return {
        "id": str(c.id),
        "title": c.title,
        "slug": c.slug,
        "tagline": c.tagline or "",
        "description": c.description or "",
        "cover_image_url": _resolve_cover_url(c.cover_image_url) or "",
        "regular_price": str(c.regular_price),
        "combo_price": str(c.combo_price),
        "savings_amount": str(c.savings_amount),
        "discount_percentage": c.discount_percentage,
        "badge_text": c.badge_text,
        "is_active": c.is_active,
        "display_order": c.display_order,
        "books_count": c.ebooks.count(),
        "books": books_data,
        "created_at": c.created_at.strftime('%Y-%m-%d %H:%M:%S') if c.created_at else "",
    }


@router.get("/combos", summary="Public active combo offers list")
def list_public_combos(request):
    """
    Returns published active e-book combo bundle offers for storefront display.
    """
    combos = EBookCombo.objects.filter(is_active=True).prefetch_related('ebooks').order_by('display_order', '-created_at')
    return build_success_envelope([serialize_combo(c, include_books=True) for c in combos], request=request)


@router.get("/combos/{combo_id_or_slug}", summary="Public combo offer detail")
def get_public_combo_detail(request, combo_id_or_slug: str):
    """
    Returns full details of an active combo offer including all included e-books.
    """
    c = None
    try:
        val = uuid.UUID(str(combo_id_or_slug))
        c = EBookCombo.objects.filter(id=val, is_active=True).prefetch_related('ebooks').first()
    except (ValueError, AttributeError):
        pass
    if not c:
        c = EBookCombo.objects.filter(slug=str(combo_id_or_slug), is_active=True).prefetch_related('ebooks').first()
    if not c:
        raise NotFoundException(message="কম্বো অফারটি পাওয়া যায়নি বা বর্তমানে সক্রিয় নেই।")

    return build_success_envelope(serialize_combo(c, include_books=True), request=request)


@router.get("/admin/combos", summary="Admin list of combo offers with search")
def admin_list_combos_endpoint(request, search: Optional[str] = None, is_active: Optional[bool] = None):
    check_capability(request, "ebooks.view_and_edit")
    qs = EBookCombo.objects.prefetch_related('ebooks').order_by('display_order', '-created_at')
    if search:
        qs = qs.filter(title__icontains=search)
    if is_active is not None:
        qs = qs.filter(is_active=is_active)

    items = [serialize_combo(c, include_books=True, include_unpublished=True) for c in qs]
    return build_success_envelope({
        "combos": items,
        "total_count": qs.count()
    }, request=request)


@router.post("/admin/combos", summary="Admin create new combo offer")
def admin_create_combo_endpoint(request, payload: AdminCreateComboSchema):
    check_capability(request, "ebooks.view_and_edit")

    title = payload.title.strip()
    if not title:
        raise PorasunaException(code="INVALID_TITLE", message="কম্বো শিরোনাম আবশ্যক।", status=400)

    slug = (payload.slug or "").strip()
    if not slug:
        base_slug = slugify(title) or f"combo-{uuid.uuid4().hex[:6]}"
        slug = base_slug
        count = 1
        while EBookCombo.objects.filter(slug=slug).exists():
            slug = f"{base_slug}-{count}"
            count += 1
    elif EBookCombo.objects.filter(slug=slug).exists():
        raise PorasunaException(code="DUPLICATE_SLUG", message="এই স্ল্যাগের কম্বো ইতোমধ্যে বিদ্যমান।", status=400)

    ebooks = list(EBook.objects.filter(id__in=payload.ebook_ids))
    if not ebooks:
        raise PorasunaException(code="NO_EBOOKS", message="কম্বোতে অন্তর্ভুক্ত করার জন্য অন্তত একটি বই নির্বাচন করুন।", status=400)

    # Calculate regular price if not provided
    calculated_reg_price = sum((e.price for e in ebooks), Decimal("0.00"))
    reg_price = payload.regular_price if (payload.regular_price is not None and payload.regular_price > Decimal("0.00")) else calculated_reg_price

    combo = EBookCombo.objects.create(
        title=title,
        slug=slug,
        tagline=payload.tagline or "",
        description=payload.description or "",
        cover_image_url=payload.cover_image_url or (ebooks[0].cover_image_url if ebooks else ""),
        regular_price=reg_price,
        combo_price=payload.combo_price,
        badge_text=payload.badge_text or "স্পেশাল কম্বো অফার",
        is_active=payload.is_active if payload.is_active is not None else True,
        display_order=payload.display_order or 0
    )
    combo.ebooks.set(ebooks)

    return build_success_envelope(serialize_combo(combo, include_books=True, include_unpublished=True), request=request)


@router.post("/admin/combos/bulk-action", summary="Bulk actions on combos")
def admin_bulk_combos_endpoint(request, payload: AdminBulkComboSchema):
    check_capability(request, "ebooks.upload_and_delete" if payload.action == "delete" else "ebooks.view_and_edit")
    combos = EBookCombo.objects.filter(id__in=payload.combo_ids)
    count = combos.count()

    if payload.action == "activate":
        combos.update(is_active=True)
        msg = f"{count} টি কম্বো অফার সক্রিয় করা হয়েছে।"
    elif payload.action == "deactivate":
        combos.update(is_active=False)
        msg = f"{count} টি কম্বো অফার নিষ্ক্রিয় করা হয়েছে।"
    elif payload.action == "delete":
        combos.delete()
        msg = f"{count} টি কম্বো অফার মুছে ফেলা হয়েছে।"
    else:
        raise PorasunaException(code="INVALID_ACTION", message="অবৈধ অ্যাকশন নির্দেশ করা হয়েছে।", status=400)

    return build_success_envelope({"affected_count": count, "message": msg}, request=request)


@router.patch("/admin/combos/{combo_id}", summary="Admin update combo offer")
def admin_update_combo_endpoint(request, combo_id: str, payload: AdminUpdateComboSchema):
    check_capability(request, "ebooks.view_and_edit")

    combo = EBookCombo.objects.filter(id=combo_id).first()
    if not combo:
        raise NotFoundException(message="কম্বো পাওয়া যায়নি।")

    if payload.title is not None:
        combo.title = payload.title.strip()
    if payload.slug is not None:
        slug = payload.slug.strip()
        if slug:
            if EBookCombo.objects.filter(slug=slug).exclude(id=combo.id).exists():
                raise PorasunaException(code="DUPLICATE_SLUG", message="এই স্ল্যাগটি ইতোমধ্যে ব্যবহৃত।", status=400)
            combo.slug = slug
    if payload.tagline is not None:
        combo.tagline = payload.tagline.strip()
    if payload.description is not None:
        combo.description = payload.description.strip()
    if payload.cover_image_url is not None:
        combo.cover_image_url = payload.cover_image_url.strip()
    if payload.combo_price is not None:
        combo.combo_price = payload.combo_price
    if payload.regular_price is not None:
        combo.regular_price = payload.regular_price
    if payload.badge_text is not None:
        combo.badge_text = payload.badge_text.strip()
    if payload.is_active is not None:
        combo.is_active = payload.is_active
    if payload.display_order is not None:
        combo.display_order = payload.display_order

    if payload.ebook_ids is not None:
        ebooks = list(EBook.objects.filter(id__in=payload.ebook_ids))
        if not ebooks:
            raise PorasunaException(code="NO_EBOOKS", message="কম্বোতে অন্তর্ভুক্ত করার জন্য অন্তত একটি বই নির্বাচন করুন।", status=400)
        combo.ebooks.set(ebooks)
        if payload.regular_price is None:
            combo.regular_price = sum((e.price for e in ebooks), Decimal("0.00"))

    combo.save()
    return build_success_envelope(serialize_combo(combo, include_books=True, include_unpublished=True), request=request)


@router.post("/admin/combos/{combo_id}/duplicate", summary="Duplicate combo offer")
def admin_duplicate_combo_endpoint(request, combo_id: str):
    check_capability(request, "ebooks.view_and_edit")
    orig = EBookCombo.objects.prefetch_related('ebooks').filter(id=combo_id).first()
    if not orig:
        raise NotFoundException(message="কম্বো পাওয়া যায়নি।")

    base_slug = f"{orig.slug}-copy"
    slug = base_slug
    idx = 1
    while EBookCombo.objects.filter(slug=slug).exists():
        slug = f"{base_slug}-{idx}"
        idx += 1

    copy_combo = EBookCombo.objects.create(
        title=f"{orig.title} (কপি)",
        slug=slug,
        tagline=orig.tagline,
        description=orig.description,
        cover_image_url=orig.cover_image_url,
        regular_price=orig.regular_price,
        combo_price=orig.combo_price,
        badge_text=orig.badge_text,
        is_active=False,
        display_order=orig.display_order + 1,
    )
    copy_combo.ebooks.set(orig.ebooks.all())
    return build_success_envelope(serialize_combo(copy_combo, include_books=True, include_unpublished=True), request=request)


@router.delete("/admin/combos/{combo_id}", summary="Admin delete combo offer")
def admin_delete_combo_endpoint(request, combo_id: str):
    check_capability(request, "ebooks.upload_and_delete")
    combo = EBookCombo.objects.filter(id=combo_id).first()
    if not combo:
        raise NotFoundException(message="কম্বো পাওয়া যায়নি।")
    combo.delete()
    return build_success_envelope({"message": "কম্বো অফার সফলভাবে ডিলিট করা হয়েছে।"}, request=request)

