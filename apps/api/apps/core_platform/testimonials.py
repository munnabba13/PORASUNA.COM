# -*- coding: utf-8 -*-
"""
Public, Student Submission, and Admin Moderation APIs for Student Testimonials.
"""
import math
import uuid
from typing import Any, Dict, List, Optional
from django.db import models, transaction
from django.db.models import Avg
from django.http import JsonResponse
from django.utils import timezone
from ninja import Router, Schema

from apps.core_platform.cms_settings import FRONTEND_CMS_DEFAULTS
from apps.core_platform.envelopes import build_success_envelope
from apps.core_platform.exceptions import ForbiddenException, NotFoundException, PorasunaException
from apps.core_platform.models import AuditLog, PlatformSetting, StudentTestimonial
from apps.users_auth.api import _normalize_ip_address, check_capability, get_auth_user, get_client_ip

router = Router()

VALID_STATUSES = {"PENDING", "APPROVED", "REJECTED"}
VALID_AVATAR_COLORS = {"emerald", "blue", "purple", "amber", "rose", "teal"}
VALID_MODERATION_ACTIONS = {"APPROVE", "REJECT", "PENDING", "TOGGLE_ACTIVE", "TOGGLE_FEATURED"}


def get_testimonials_cms_config() -> Dict[str, Any]:
    """Returns `frontend_testimonials` config merged with defaults."""
    default_val = dict(FRONTEND_CMS_DEFAULTS["frontend_testimonials"]["value"])
    setting = PlatformSetting.objects.filter(id="frontend_testimonials").first()
    if setting and isinstance(setting.value, dict):
        return {**default_val, **setting.value}
    return default_val


def _parse_testimonial_uuid(raw_id: str) -> StudentTestimonial:
    try:
        uid = uuid.UUID(str(raw_id).strip())
    except (ValueError, TypeError):
        raise NotFoundException(details={"message": "প্রতিক্রিয়াটি পাওয়া যায়নি।"})
    obj = StudentTestimonial.objects.select_related("user", "moderated_by").filter(id=uid).first()
    if not obj:
        raise NotFoundException(details={"message": "প্রতিক্রিয়াটি পাওয়া যায়নি।"})
    return obj


def _normalize_rating(raw: Any) -> int:
    try:
        rating = int(raw)
    except (TypeError, ValueError):
        raise PorasunaException(
            message="রেটিং অবশ্যই ১ থেকে ৫-এর মধ্যে হতে হবে।",
            code="INVALID_RATING",
            status=400,
        )
    if not (1 <= rating <= 5):
        raise PorasunaException(
            message="রেটিং অবশ্যই ১ থেকে ৫-এর মধ্যে হতে হবে।",
            code="INVALID_RATING",
            status=400,
        )
    return rating


def _normalize_avatar_color(raw: Optional[str]) -> str:
    color = str(raw or "emerald").strip().lower()
    return color if color in VALID_AVATAR_COLORS else "emerald"


def _serialize_public_testimonial(item: StudentTestimonial) -> Dict[str, Any]:
    return {
        "id": str(item.id),
        "student_name": item.student_name,
        "student_name_en": item.student_name_en,
        "role_label": item.role_label,
        "role_label_en": item.role_label_en,
        "quote": item.quote,
        "quote_en": item.quote_en,
        "rating": item.rating,
        "avatar_color": item.avatar_color,
        "is_featured": item.is_featured,
        "display_order": item.display_order,
        "created_at_iso": item.created_at.isoformat(),
    }


def _serialize_admin_testimonial(item: StudentTestimonial) -> Dict[str, Any]:
    moderator_name = None
    if item.moderated_by:
        moderator_name = f"{item.moderated_by.first_name} {item.moderated_by.last_name or ''}".strip() or item.moderated_by.email
    user_identifier = None
    if item.user:
        user_identifier = item.user.email or item.user.phone or str(item.user.id)

    return {
        **_serialize_public_testimonial(item),
        "status": item.status,
        "is_active": item.is_active,
        "user_id": str(item.user_id) if item.user_id else None,
        "user_identifier": user_identifier,
        "is_student_submitted": bool(item.user_id),
        "moderated_by_name": moderator_name,
        "moderated_at": item.moderated_at.strftime("%b %d, %Y, %I:%M %p") if item.moderated_at else None,
        "rejection_reason": item.rejection_reason,
        "created_at": item.created_at.strftime("%b %d, %Y, %I:%M %p"),
        "updated_at": item.updated_at.strftime("%b %d, %Y, %I:%M %p"),
    }


def _record_audit(request, actor_user, action: str, resource_id: str, payload: Dict[str, Any]) -> None:
    AuditLog.objects.create(
        actor_user=actor_user,
        action=action,
        resource_type="StudentTestimonial",
        resource_id=str(resource_id),
        ip_address=_normalize_ip_address(get_client_ip(request)),
        user_agent=str(request.META.get("HTTP_USER_AGENT", ""))[:500],
        payload=payload,
    )


def _check_student_eligibility(user, cfg: Dict[str, Any]) -> tuple[bool, str]:
    if not cfg.get("allow_student_submissions", True):
        return False, "বর্তমানে শিক্ষার্থী রিভিউ সাবমিশন সাময়িকভাবে বন্ধ রয়েছে।"
    if cfg.get("require_purchase", False) and not (user.is_staff or user.is_superuser):
        from apps.ebooks.models import BookEntitlement

        has_book = BookEntitlement.objects.filter(user=user, status="ACTIVE").exists()
        if not has_book:
            return False, "রিভিউ দেওয়ার জন্য অন্তত একটি ই-বুক ক্রয় বা আনলক থাকতে হবে।"
    return True, ""


# -----------------------------------------------------------------------------
# Public & Student Endpoints
# -----------------------------------------------------------------------------

@router.get("/public/testimonials", tags=["Public Testimonials"], summary="Public approved homepage testimonials")
def public_list_testimonials(request):
    cfg = get_testimonials_cms_config()
    if not cfg.get("enabled", True):
        resp = JsonResponse(
            build_success_envelope(
                {
                    "config": cfg,
                    "items": [],
                    "stats": {"total_approved": 0, "average_rating": 0.0},
                },
                request=request,
            )
        )
        resp["Cache-Control"] = "no-cache, no-store, must-revalidate"
        return resp

    base_qs = StudentTestimonial.objects.filter(status="APPROVED", is_active=True)
    total_approved = base_qs.count()
    avg_val = base_qs.aggregate(avg=Avg("rating")).get("avg")
    avg_rating = round(float(avg_val), 1) if avg_val is not None else 0.0
    max_items = max(1, min(12, int(cfg.get("max_homepage_items", 6) or 6)))

    rows = base_qs.order_by("display_order", "-is_featured", "-created_at")[:max_items]
    resp = JsonResponse(
        build_success_envelope(
            {
                "config": cfg,
                "items": [_serialize_public_testimonial(row) for row in rows],
                "stats": {
                    "total_approved": total_approved,
                    "average_rating": avg_rating,
                },
            },
            request=request,
        )
    )
    resp["Cache-Control"] = "no-cache, no-store, must-revalidate"
    return resp


class StudentTestimonialSubmitInput(Schema):
    student_name: Optional[str] = None
    student_name_en: Optional[str] = ""
    role_label: Optional[str] = ""
    role_label_en: Optional[str] = ""
    quote: str
    quote_en: Optional[str] = ""
    rating: int = 5
    avatar_color: Optional[str] = "emerald"


@router.get("/testimonials/mine", tags=["Student Testimonials"], summary="Get logged-in student's own testimonial")
def get_my_testimonial(request):
    user = get_auth_user(request)
    cfg = get_testimonials_cms_config()
    can_submit, reason = _check_student_eligibility(user, cfg)
    existing = StudentTestimonial.objects.filter(user=user).order_by("-updated_at").first()
    return build_success_envelope(
        {
            "can_submit": can_submit,
            "eligibility_reason": reason,
            "auto_approve": bool(cfg.get("auto_approve", False)),
            "testimonial": _serialize_admin_testimonial(existing) if existing else None,
        },
        request=request,
    )


@router.post("/testimonials/submit", tags=["Student Testimonials"], summary="Logged-in student submits or updates a review")
def submit_my_testimonial(request, payload: StudentTestimonialSubmitInput):
    user = get_auth_user(request)
    cfg = get_testimonials_cms_config()
    can_submit, reason = _check_student_eligibility(user, cfg)
    if not can_submit:
        raise ForbiddenException(details={"code": "TESTIMONIAL_SUBMISSION_BLOCKED", "message": reason})

    quote = (payload.quote or "").strip()
    if len(quote) < 10 or len(quote) > 600:
        raise PorasunaException(
            message="আপনার মতামত কমপক্ষে ১০ এবং সর্বোচ্চ ৬০০ অক্ষরের মধ্যে হতে হবে।",
            code="INVALID_TESTIMONIAL_QUOTE",
            status=400,
        )

    student_name = (payload.student_name or "").strip() or user.get_full_name()
    if len(student_name) < 2:
        raise PorasunaException(
            message="অনুগ্রহ করে আপনার নাম লিখুন।",
            code="EMPTY_STUDENT_NAME",
            status=400,
        )

    rating = _normalize_rating(payload.rating)
    avatar_color = _normalize_avatar_color(payload.avatar_color)
    auto_approve = bool(cfg.get("auto_approve", False))
    target_status = "APPROVED" if auto_approve else "PENDING"

    with transaction.atomic():
        existing = StudentTestimonial.objects.filter(user=user).order_by("-updated_at").first()
        if existing:
            existing.student_name = student_name[:120]
            existing.student_name_en = (payload.student_name_en or "").strip()[:120]
            existing.role_label = (payload.role_label or "").strip()[:160]
            existing.role_label_en = (payload.role_label_en or "").strip()[:160]
            existing.quote = quote
            existing.quote_en = (payload.quote_en or "").strip()[:600]
            existing.rating = rating
            existing.avatar_color = avatar_color
            existing.status = target_status
            existing.is_active = True
            existing.rejection_reason = ""
            existing.moderated_by = None if not auto_approve else user
            existing.moderated_at = timezone.now() if auto_approve else None
            existing.save()
            obj = existing
            created = False
        else:
            obj = StudentTestimonial.objects.create(
                user=user,
                student_name=student_name[:120],
                student_name_en=(payload.student_name_en or "").strip()[:120],
                role_label=(payload.role_label or "").strip()[:160],
                role_label_en=(payload.role_label_en or "").strip()[:160],
                quote=quote,
                quote_en=(payload.quote_en or "").strip()[:600],
                rating=rating,
                avatar_color=avatar_color,
                status=target_status,
                is_active=True,
                display_order=10,
                moderated_by=user if auto_approve else None,
                moderated_at=timezone.now() if auto_approve else None,
            )
            created = True

        _record_audit(
            request,
            user,
            "TESTIMONIAL_SUBMIT",
            str(obj.id),
            {"created": created, "status": obj.status, "rating": obj.rating},
        )

    msg = (
        "আপনার প্রতিক্রিয়া সফলভাবে প্রকাশিত হয়েছে!"
        if auto_approve
        else "আপনার প্রতিক্রিয়া জমা হয়েছে! অ্যাডমিন অনুমোদনের পর এটি হোমপেজে দেখাবে।"
    )
    return build_success_envelope(
        {
            "message": msg,
            "testimonial": _serialize_admin_testimonial(obj),
        },
        request=request,
    )


@router.delete("/testimonials/mine", tags=["Student Testimonials"], summary="Logged-in student deletes their own testimonial")
def delete_my_testimonial(request):
    user = get_auth_user(request)
    existing = StudentTestimonial.objects.filter(user=user).order_by("-updated_at").first()
    if not existing:
        raise NotFoundException(details={"message": "আপনার কোনো জমা দেওয়া প্রতিক্রিয়া পাওয়া যায়নি।"})

    tid = str(existing.id)
    with transaction.atomic():
        existing.delete()
        _record_audit(request, user, "TESTIMONIAL_SELF_DELETE", tid, {})
    return build_success_envelope({"message": "আপনার প্রতিক্রিয়া মুছে ফেলা হয়েছে।"}, request=request)


# -----------------------------------------------------------------------------
# Admin Moderation & Management Endpoints
# -----------------------------------------------------------------------------

class AdminTestimonialInput(Schema):
    student_name: str
    student_name_en: Optional[str] = ""
    role_label: Optional[str] = ""
    role_label_en: Optional[str] = ""
    quote: str
    quote_en: Optional[str] = ""
    rating: int = 5
    avatar_color: Optional[str] = "emerald"
    status: Optional[str] = "APPROVED"
    is_active: bool = True
    is_featured: bool = False
    display_order: int = 0
    rejection_reason: Optional[str] = ""


class AdminModerateTestimonialInput(Schema):
    action: str
    rejection_reason: Optional[str] = ""


class AdminReorderTestimonialsInput(Schema):
    ordered_ids: List[str]


@router.get("/admin/testimonials", tags=["Admin Testimonials"], summary="Admin list & filter all testimonials")
def admin_list_testimonials(
    request,
    status: Optional[str] = "ALL",
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 30,
):
    check_capability(request, "settings.system_configuration")
    qs = StudentTestimonial.objects.select_related("user", "moderated_by").all().order_by(
        "display_order", "-is_featured", "-created_at"
    )
    if status and status.upper() != "ALL":
        norm_status = status.upper()
        if norm_status in VALID_STATUSES:
            qs = qs.filter(status=norm_status)

    if search and search.strip():
        s = search.strip()
        qs = qs.filter(
            models.Q(student_name__icontains=s)
            | models.Q(student_name_en__icontains=s)
            | models.Q(role_label__icontains=s)
            | models.Q(quote__icontains=s)
            | models.Q(quote_en__icontains=s)
            | models.Q(user__email__icontains=s)
            | models.Q(user__phone__icontains=s)
        )

    total = qs.count()
    eff_size = max(1, min(100, page_size))
    eff_page = max(1, page)
    total_pages = max(1, math.ceil(total / eff_size)) if total > 0 else 1
    if eff_page > total_pages:
        eff_page = total_pages
    offset = (eff_page - 1) * eff_size
    rows = list(qs[offset : offset + eff_size])

    counts = {
        "total": StudentTestimonial.objects.count(),
        "pending": StudentTestimonial.objects.filter(status="PENDING").count(),
        "approved": StudentTestimonial.objects.filter(status="APPROVED").count(),
        "rejected": StudentTestimonial.objects.filter(status="REJECTED").count(),
        "active": StudentTestimonial.objects.filter(status="APPROVED", is_active=True).count(),
        "inactive": StudentTestimonial.objects.filter(is_active=False).count(),
    }

    return build_success_envelope(
        {
            "items": [_serialize_admin_testimonial(r) for r in rows],
            "counts": counts,
        },
        request=request,
        pagination={
            "page": eff_page,
            "page_size": eff_size,
            "total": total,
            "total_pages": total_pages,
        },
    )


def _validate_admin_testimonial_payload(payload: AdminTestimonialInput) -> Dict[str, Any]:
    student_name = (payload.student_name or "").strip()
    quote = (payload.quote or "").strip()
    if not student_name:
        raise PorasunaException(
            message="শিক্ষার্থীর নাম খালি রাখা যাবে না।",
            code="EMPTY_STUDENT_NAME",
            status=400,
        )
    if not quote:
        raise PorasunaException(
            message="প্রতিক্রিয়ার টেক্সট (বাংলা) খালি রাখা যাবে না।",
            code="EMPTY_TESTIMONIAL_QUOTE",
            status=400,
        )
    status = str(payload.status or "APPROVED").strip().upper()
    if status not in VALID_STATUSES:
        raise PorasunaException(
            message="স্ট্যাটাস অবশ্যই PENDING, APPROVED অথবা REJECTED হতে হবে।",
            code="INVALID_TESTIMONIAL_STATUS",
            status=400,
        )
    return {
        "student_name": student_name[:120],
        "student_name_en": (payload.student_name_en or "").strip()[:120],
        "role_label": (payload.role_label or "").strip()[:160],
        "role_label_en": (payload.role_label_en or "").strip()[:160],
        "quote": quote,
        "quote_en": (payload.quote_en or "").strip(),
        "rating": _normalize_rating(payload.rating),
        "avatar_color": _normalize_avatar_color(payload.avatar_color),
        "status": status,
        "is_active": bool(payload.is_active),
        "is_featured": bool(payload.is_featured),
        "display_order": int(payload.display_order or 0),
        "rejection_reason": (payload.rejection_reason or "").strip()[:255],
    }


@router.post("/admin/testimonials", tags=["Admin Testimonials"], summary="Admin create a testimonial")
def admin_create_testimonial(request, payload: AdminTestimonialInput):
    admin_user = check_capability(request, "settings.system_configuration")
    fields = _validate_admin_testimonial_payload(payload)
    with transaction.atomic():
        obj = StudentTestimonial.objects.create(
            **fields,
            moderated_by=admin_user,
            moderated_at=timezone.now(),
        )
        _record_audit(
            request,
            admin_user,
            "TESTIMONIAL_CREATE",
            str(obj.id),
            {"student_name": obj.student_name, "status": obj.status},
        )
    return build_success_envelope(
        {
            "message": "নতুন প্রতিক্রিয়া সফলভাবে যোগ করা হয়েছে।",
            "testimonial": _serialize_admin_testimonial(obj),
        },
        request=request,
    )


def _admin_update_testimonial_impl(request, testimonial_id: str, payload: AdminTestimonialInput):
    admin_user = check_capability(request, "settings.system_configuration")
    obj = _parse_testimonial_uuid(testimonial_id)
    fields = _validate_admin_testimonial_payload(payload)

    with transaction.atomic():
        prev_status = obj.status
        for k, v in fields.items():
            setattr(obj, k, v)
        if obj.status != prev_status or obj.status in ("APPROVED", "REJECTED"):
            obj.moderated_by = admin_user
            obj.moderated_at = timezone.now()
        if obj.status != "REJECTED":
            obj.rejection_reason = ""
        obj.save()

        _record_audit(
            request,
            admin_user,
            "TESTIMONIAL_UPDATE",
            str(obj.id),
            {"prev_status": prev_status, "new_status": obj.status, "is_active": obj.is_active},
        )
    return build_success_envelope(
        {
            "message": "প্রতিক্রিয়া সফলভাবে আপডেট করা হয়েছে।",
            "testimonial": _serialize_admin_testimonial(obj),
        },
        request=request,
    )


@router.put("/admin/testimonials/{testimonial_id}", tags=["Admin Testimonials"], summary="Admin update a testimonial")
def admin_update_testimonial_put(request, testimonial_id: str, payload: AdminTestimonialInput):
    return _admin_update_testimonial_impl(request, testimonial_id, payload)


@router.patch("/admin/testimonials/{testimonial_id}", tags=["Admin Testimonials"], summary="Admin update a testimonial (PATCH)")
def admin_update_testimonial_patch(request, testimonial_id: str, payload: AdminTestimonialInput):
    return _admin_update_testimonial_impl(request, testimonial_id, payload)


@router.post("/admin/testimonials/{testimonial_id}/moderate", tags=["Admin Testimonials"], summary="Admin approve, reject, or toggle visibility")
def admin_moderate_testimonial(request, testimonial_id: str, payload: AdminModerateTestimonialInput):
    admin_user = check_capability(request, "settings.system_configuration")
    obj = _parse_testimonial_uuid(testimonial_id)
    action = str(payload.action or "").strip().upper()
    if action not in VALID_MODERATION_ACTIONS:
        raise PorasunaException(
            message="অবৈধ মডারেশন অ্যাকশন।",
            code="INVALID_MODERATION_ACTION",
            status=400,
        )

    with transaction.atomic():
        if action == "APPROVE":
            obj.status = "APPROVED"
            obj.is_active = True
            obj.rejection_reason = ""
            obj.moderated_by = admin_user
            obj.moderated_at = timezone.now()
            msg = "প্রতিক্রিয়া অনুমোদন করা হয়েছে এবং হোমপেজে প্রদর্শনের জন্য প্রস্তুত।"
        elif action == "REJECT":
            obj.status = "REJECTED"
            obj.rejection_reason = (payload.rejection_reason or "").strip()[:255]
            obj.moderated_by = admin_user
            obj.moderated_at = timezone.now()
            msg = "প্রতিক্রিয়া প্রত্যাখ্যান করা হয়েছে।"
        elif action == "PENDING":
            obj.status = "PENDING"
            obj.moderated_by = admin_user
            obj.moderated_at = timezone.now()
            msg = "প্রতিক্রিয়া অপেক্ষমান তালিকায় পাঠানো হয়েছে।"
        elif action == "TOGGLE_ACTIVE":
            obj.is_active = not obj.is_active
            msg = "প্রতিক্রিয়া এখন সক্রিয় (দৃশ্যমান)।" if obj.is_active else "প্রতিক্রিয়া সাময়িকভাবে হাইড করা হয়েছে।"
        else:
            obj.is_featured = not obj.is_featured
            msg = "ফিচার্ড হিসেবে চিহ্নিত করা হয়েছে।" if obj.is_featured else "ফিচার্ড তালিকা থেকে সরানো হয়েছে।"

        obj.save()
        _record_audit(
            request,
            admin_user,
            "TESTIMONIAL_MODERATE",
            str(obj.id),
            {"action": action, "status": obj.status, "is_active": obj.is_active, "is_featured": obj.is_featured},
        )

    return build_success_envelope(
        {
            "message": msg,
            "testimonial": _serialize_admin_testimonial(obj),
        },
        request=request,
    )


@router.post("/admin/testimonials/reorder", tags=["Admin Testimonials"], summary="Admin reorder testimonials")
def admin_reorder_testimonials(request, payload: AdminReorderTestimonialsInput):
    admin_user = check_capability(request, "settings.system_configuration")
    valid_uuids: List[uuid.UUID] = []
    for raw_id in payload.ordered_ids or []:
        try:
            valid_uuids.append(uuid.UUID(str(raw_id).strip()))
        except (ValueError, TypeError):
            continue

    with transaction.atomic():
        for idx, tid in enumerate(valid_uuids, start=1):
            StudentTestimonial.objects.filter(id=tid).update(display_order=idx)
        _record_audit(
            request,
            admin_user,
            "TESTIMONIAL_REORDER",
            "batch",
            {"count": len(valid_uuids)},
        )
    return build_success_envelope(
        {"message": "প্রতিক্রিয়ার ক্রম সফলভাবে সংরক্ষণ করা হয়েছে।"},
        request=request,
    )


@router.delete("/admin/testimonials/{testimonial_id}", tags=["Admin Testimonials"], summary="Admin delete a testimonial")
def admin_delete_testimonial(request, testimonial_id: str):
    admin_user = check_capability(request, "settings.system_configuration")
    obj = _parse_testimonial_uuid(testimonial_id)
    tid = str(obj.id)
    snapshot = {"student_name": obj.student_name, "status": obj.status}
    with transaction.atomic():
        obj.delete()
        _record_audit(request, admin_user, "TESTIMONIAL_DELETE", tid, snapshot)
    return build_success_envelope(
        {"message": "প্রতিক্রিয়াটি স্থায়ীভাবে মুছে ফেলা হয়েছে।"},
        request=request,
    )
