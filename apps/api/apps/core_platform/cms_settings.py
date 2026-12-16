# -*- coding: utf-8 -*-
"""
Centralized defaults, schema validators, and idempotent seeding for
Frontend Dynamization & CMS `PlatformSetting` keys.
"""
import re
from datetime import datetime
from typing import Any, Callable, Dict, List
from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.models import PlatformSetting

HEX_COLOR_RE = re.compile(r"^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")
VALID_GATEWAYS = ("bkash", "nagad", "manual")
VALID_CARD_STYLES = {"modern", "glass", "minimal", "academic"}
VALID_SORT_ORDERS = {"newest", "popular", "price_asc", "price_desc"}
VALID_ANNOUNCEMENT_SCOPES = {"sitewide", "homepage_only"}
VALID_ANNOUNCEMENT_ANIMATIONS = {"static", "marquee", "pulse"}
VALID_STATS_THEMES = {"cosmic", "emerald", "cards"}
VALID_STAT_METRICS = {"total_users", "published_ebooks", "completed_orders", "active_combos"}
VALID_TESTIMONIAL_THEMES = {"cards", "spotlight", "dark"}
BENGALI_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def to_bengali_digits(val: Any) -> str:
    return str(val).translate(BENGALI_DIGITS)


def _validate_optional_iso_datetime(raw: Any, field_label: str, code: str) -> str:
    s = str(raw or "").strip()
    if not s:
        return ""
    candidate = s[:-1] + "+00:00" if s.endswith("Z") else s
    try:
        datetime.fromisoformat(candidate)
    except ValueError:
        raise PorasunaException(
            message=f"{field_label} অবশ্যই সঠিক তারিখ ও সময় ফরম্যাটে হতে হবে।",
            code=code,
            status=400,
        )
    return s


def _validate_schedule_window(starts_at: str, ends_at: str) -> None:
    if not starts_at or not ends_at:
        return
    s_dt = datetime.fromisoformat(starts_at[:-1] + "+00:00" if starts_at.endswith("Z") else starts_at)
    e_dt = datetime.fromisoformat(ends_at[:-1] + "+00:00" if ends_at.endswith("Z") else ends_at)
    if s_dt > e_dt:
        raise PorasunaException(
            message="শিডিউলের শুরুর সময় অবশ্যই শেষের সময়ের আগে হতে হবে।",
            code="INVALID_SCHEDULE_WINDOW",
            status=400,
        )


def get_live_stats_metrics() -> Dict[str, int]:
    """Queries authoritative ORM counts used by live Stats Counters and CMS metrics panel."""
    from apps.ebooks.models import EBook, EBookCombo
    from apps.commerce.models import Order
    from apps.users_auth.models import User

    return {
        "total_users": User.objects.filter(is_active=True).count(),
        "published_ebooks": EBook.objects.filter(status="PUBLISHED").count(),
        "completed_orders": Order.objects.filter(order_status="COMPLETED").count(),
        "active_combos": EBookCombo.objects.filter(is_active=True).count(),
    }


def _is_safe_link_url(raw: Any) -> bool:
    """Allows relative routes, anchors, http(s), mailto, and tel links."""
    s = str(raw or "").strip()
    if not s:
        return True
    if s.startswith(("/", "#", "http://", "https://", "mailto:", "tel:")):
        return True
    return False


def _validate_hex_color(raw: Any, field_label: str, code: str) -> str:
    color = str(raw or "").strip()
    if not HEX_COLOR_RE.match(color):
        raise PorasunaException(
            message=f"{field_label} অবশ্যই সঠিক HEX কালার কোড (যেমন #0b836c) হতে হবে।",
            code=code,
            status=400,
        )
    return color


def _require_dict(value: Any, message: str, code: str) -> Dict[str, Any]:
    if not isinstance(value, dict):
        raise PorasunaException(message=message, code=code, status=400)
    return dict(value)


def validate_hero_slides_setting(value: Any) -> Dict[str, Any]:
    """Validates and normalizes `frontend_hero_slides` CMS configuration."""
    cleaned = _require_dict(value, "হিরো সেটিংস ফরম্যাট সঠিক নয়।", "INVALID_HERO_CONFIG")

    if "autoplay_seconds" in cleaned and cleaned["autoplay_seconds"] is not None:
        try:
            sec = int(cleaned["autoplay_seconds"])
        except (TypeError, ValueError):
            sec = 5
        cleaned["autoplay_seconds"] = max(1, min(60, sec))

    slides = cleaned.get("slides")
    if slides is not None:
        if not isinstance(slides, list):
            raise PorasunaException(
                message="স্লাইডের তালিকা অবশ্যই একটি অ্যারে হতে হবে।",
                code="INVALID_HERO_SLIDES",
                status=400,
            )
        for idx, slide in enumerate(slides):
            if not isinstance(slide, dict) or not str(slide.get("name", "")).strip():
                raise PorasunaException(
                    message=f"স্লাইড #{idx + 1}-এর নাম খালি রাখা যাবে না।",
                    code="INVALID_HERO_SLIDE_NAME",
                    status=400,
                )

    grade_cards = cleaned.get("grade_cards")
    if grade_cards is not None and not isinstance(grade_cards, list):
        raise PorasunaException(
            message="ক্যাটাগরি কার্ডের তালিকা অবশ্যই একটি অ্যারে হতে হবে।",
            code="INVALID_HERO_GRADE_CARDS",
            status=400,
        )
    return cleaned


def validate_payment_gateways_setting(value: Any) -> Dict[str, Any]:
    """Validates and normalizes `payment_gateways_config` settings."""
    cleaned = _require_dict(value, "পেমেন্ট গেটওয়ে কনফিগ ফরম্যাট সঠিক নয়।", "INVALID_PAYMENT_CONFIG")

    for gw in VALID_GATEWAYS:
        key = f"{gw}_enabled"
        if key in cleaned:
            cleaned[key] = bool(cleaned[key])

    bkash_on = cleaned.get("bkash_enabled", True)
    nagad_on = cleaned.get("nagad_enabled", False)
    manual_on = cleaned.get("manual_enabled", True)
    cleaned["nagad_enabled"] = bool(nagad_on)

    if not (bkash_on or nagad_on or manual_on):
        raise PorasunaException(
            message="কমপক্ষে একটি পেমেন্ট মেথড (bKash, নগদ বা ম্যানুয়াল) সক্রিয় রাখতে হবে।",
            code="AT_LEAST_ONE_GATEWAY_REQUIRED",
            status=400,
        )

    default_method = str(cleaned.get("default_method", "bkash")).strip().lower()
    if default_method not in VALID_GATEWAYS:
        raise PorasunaException(
            message="ডিফল্ট পেমেন্ট গেটওয়ে অবশ্যই bkash, nagad অথবা manual হতে হবে।",
            code="INVALID_DEFAULT_GATEWAY",
            status=400,
        )

    if not cleaned.get(f"{default_method}_enabled", True):
        for fallback in VALID_GATEWAYS:
            if cleaned.get(f"{fallback}_enabled", True):
                default_method = fallback
                break
    cleaned["default_method"] = default_method

    manual_acc = str(cleaned.get("manual_account_number", "") or "").strip()
    bkash_acc = str(cleaned.get("bkash_account_number", "") or "").strip()
    merchant_bkash_acc = str(cleaned.get("merchant_bkash_account_number", "") or "").strip()
    nagad_acc = str(cleaned.get("nagad_account_number", "") or "").strip()
    merchant_nagad_acc = str(cleaned.get("merchant_nagad_account_number", "") or "").strip()

    if manual_acc and not any([bkash_acc, merchant_bkash_acc, nagad_acc, merchant_nagad_acc]):
        bkash_acc = manual_acc
        nagad_acc = manual_acc

    valid_account_types = {"personal", "merchant", "agent"}
    bkash_type = str(cleaned.get("bkash_account_type", "personal") or "personal").strip().lower()
    nagad_type = str(cleaned.get("nagad_account_type", "personal") or "personal").strip().lower()
    if bkash_type not in valid_account_types:
        bkash_type = "personal"
    if nagad_type not in valid_account_types:
        nagad_type = "personal"

    manual_bkash_on = bool(cleaned.get("manual_bkash_enabled", False))
    merchant_bkash_on = bool(cleaned.get("merchant_bkash_enabled", False))
    manual_nagad_on = bool(cleaned.get("manual_nagad_enabled", False))
    merchant_nagad_on = bool(cleaned.get("merchant_nagad_enabled", False))

    if bkash_type == "merchant" and bkash_acc and not merchant_bkash_acc:
        merchant_bkash_acc = bkash_acc
        bkash_acc = ""
        bkash_type = "personal"
        merchant_bkash_on = True
        manual_bkash_on = False
    if nagad_type == "merchant" and nagad_acc and not merchant_nagad_acc:
        merchant_nagad_acc = nagad_acc
        nagad_acc = ""
        nagad_type = "personal"
        merchant_nagad_on = True
        manual_nagad_on = False

    cleaned["manual_bkash_enabled"] = manual_bkash_on
    cleaned["merchant_bkash_enabled"] = merchant_bkash_on
    cleaned["manual_nagad_enabled"] = manual_nagad_on
    cleaned["merchant_nagad_enabled"] = merchant_nagad_on

    from apps.commerce.manual_payments import (
        OFFICIAL_SUPPORT_CONTACT_NUMBER,
        has_live_nagad_credentials,
        validate_receiving_account_number,
    )
    import os
    from django.conf import settings as django_settings

    is_prod_env = (os.environ.get("DJANGO_ENV") or os.environ.get("ENVIRONMENT") or "").strip().lower() == "production"
    if bool(cleaned.get("nagad_enabled", False)) and is_prod_env and not getattr(django_settings, "TESTING", False):
        if not has_live_nagad_credentials():
            raise PorasunaException(
                message="প্রোডাকশনে অনলাইন নগদ গেটওয়ে চালু করতে বৈধ Nagad API ক্রেডেনশিয়াল প্রয়োজন। ম্যানুয়াল/মার্চেন্ট নগদ ব্যবহার করতে পারেন।",
                code="NAGAD_CREDENTIALS_MISSING",
                status=400,
            )

    if bkash_acc:
        bkash_acc = validate_receiving_account_number(bkash_acc, "BKASH (Personal)")
    if merchant_bkash_acc:
        merchant_bkash_acc = validate_receiving_account_number(merchant_bkash_acc, "BKASH (Merchant)")
    if nagad_acc:
        nagad_acc = validate_receiving_account_number(nagad_acc, "NAGAD (Personal)")
    if merchant_nagad_acc:
        merchant_nagad_acc = validate_receiving_account_number(merchant_nagad_acc, "NAGAD (Merchant)")

    if bkash_acc and merchant_bkash_acc and bkash_acc == merchant_bkash_acc:
        raise PorasunaException(
            message="পার্সোনাল বিকাশ এবং বিকাশ মার্চেন্টের জন্য একই নম্বর ব্যবহার করা যাবে না।",
            code="CANNOT_MIX_PERSONAL_AND_MERCHANT_NUMBER",
            status=400,
        )
    if nagad_acc and merchant_nagad_acc and nagad_acc == merchant_nagad_acc:
        raise PorasunaException(
            message="পার্সোনাল নগদ এবং নগদ মার্চেন্টের জন্য একই নম্বর ব্যবহার করা যাবে না।",
            code="CANNOT_MIX_PERSONAL_AND_MERCHANT_NUMBER",
            status=400,
        )

    if manual_on and not (manual_bkash_on or merchant_bkash_on or manual_nagad_on or merchant_nagad_on):
        raise PorasunaException(
            message="ম্যানুয়াল / মার্চেন্ট পেমেন্ট চালু থাকলে অন্তত বিকাশ বা নগদের একটি অপশন চালু রাখতে হবে।",
            code="MANUAL_PROVIDER_REQUIRED",
            status=400,
        )

    if manual_on:
        if manual_bkash_on and not bkash_acc:
            raise PorasunaException(
                message="পার্সোনাল বিকাশ চালু থাকলে বিকাশ একাউন্ট নম্বর দেওয়া আবশ্যক।",
                code="MANUAL_ACCOUNT_NUMBER_REQUIRED",
                status=400,
            )
        if merchant_bkash_on and not merchant_bkash_acc:
            raise PorasunaException(
                message="বিকাশ মার্চেন্ট চালু থাকলে মার্চেন্ট নম্বর দেওয়া আবশ্যক।",
                code="MANUAL_ACCOUNT_NUMBER_REQUIRED",
                status=400,
            )
        if manual_nagad_on and not nagad_acc:
            raise PorasunaException(
                message="পার্সোনাল নগদ চালু থাকলে নগদ একাউন্ট নম্বর দেওয়া আবশ্যক।",
                code="MANUAL_ACCOUNT_NUMBER_REQUIRED",
                status=400,
            )
        if merchant_nagad_on and not merchant_nagad_acc:
            raise PorasunaException(
                message="নগদ মার্চেন্ট চালু থাকলে মার্চেন্ট নম্বর দেওয়া আবশ্যক।",
                code="MANUAL_ACCOUNT_NUMBER_REQUIRED",
                status=400,
            )

    cleaned["bkash_account_number"] = bkash_acc
    cleaned["merchant_bkash_account_number"] = merchant_bkash_acc
    cleaned["nagad_account_number"] = nagad_acc
    cleaned["merchant_nagad_account_number"] = merchant_nagad_acc
    cleaned["bkash_account_type"] = bkash_type
    cleaned["nagad_account_type"] = nagad_type
    cleaned["manual_account_number"] = manual_acc or bkash_acc or merchant_bkash_acc or nagad_acc or merchant_nagad_acc
    cleaned["support_contact_number"] = OFFICIAL_SUPPORT_CONTACT_NUMBER
    cleaned["helpline_number"] = OFFICIAL_SUPPORT_CONTACT_NUMBER
    if "manual_instructions" in cleaned and cleaned["manual_instructions"] is not None:
        cleaned["manual_instructions"] = str(cleaned["manual_instructions"]).strip()

    return cleaned


def validate_ebooks_config_setting(value: Any) -> Dict[str, Any]:
    """Validates and normalizes `frontend_ebooks_config` settings."""
    cleaned = _require_dict(value, "ই-বুক ডিসপ্লে কনফিগ ফরম্যাট সঠিক নয়।", "INVALID_EBOOKS_CONFIG")

    if "max_homepage_books" in cleaned and cleaned["max_homepage_books"] is not None:
        try:
            limit = int(cleaned["max_homepage_books"])
        except (TypeError, ValueError):
            limit = 12
        cleaned["max_homepage_books"] = max(4, min(48, limit))

    card_style = str(cleaned.get("card_style", "modern")).strip().lower()
    if card_style not in VALID_CARD_STYLES:
        raise PorasunaException(
            message="কার্ড স্টাইলটি অনুমোদিত নয়। অনুগ্রহ করে valid কার্ড ডিজাইন নির্বাচন করুন।",
            code="INVALID_CARD_STYLE",
            status=400,
        )
    cleaned["card_style"] = card_style

    default_sort = str(cleaned.get("default_sort", "newest")).strip().lower()
    if default_sort not in VALID_SORT_ORDERS:
        raise PorasunaException(
            message="সর্টিং অপশনটি অনুমোদিত নয়।",
            code="INVALID_SORT_ORDER",
            status=400,
        )
    cleaned["default_sort"] = default_sort

    for bool_key in (
        "show_discount_badge",
        "show_free_preview_badge",
        "show_author",
        "show_pages_badge",
        "show_catalog_sort",
    ):
        if bool_key in cleaned:
            cleaned[bool_key] = bool(cleaned[bool_key])
    for str_key in ("section_title", "section_title_en", "watermark_text"):
        if str_key in cleaned and cleaned[str_key] is not None:
            cleaned[str_key] = str(cleaned[str_key]).strip()

    return cleaned


def _validate_announcement_queue_item(item: Any, idx: int) -> Dict[str, Any]:
    if not isinstance(item, dict):
        raise PorasunaException(
            message=f"কিউ নোটিশ #{idx + 1} অবৈধ ফরম্যাটে আছে।",
            code="INVALID_ANNOUNCEMENT_QUEUE_ITEM",
            status=400,
        )
    norm = dict(item)
    norm["id"] = str(norm.get("id") or f"ann-{idx + 1}").strip()
    norm["is_active"] = bool(norm.get("is_active", True))
    norm["text"] = str(norm.get("text", "") or "").strip()
    if norm["is_active"] and not norm["text"]:
        raise PorasunaException(
            message=f"কিউ নোটিশ #{idx + 1} চালু থাকলে মেসেজ খালি রাখা যাবে না।",
            code="EMPTY_ANNOUNCEMENT_TEXT",
            status=400,
        )
    link_url = str(norm.get("link_url", "") or "").strip()
    if link_url and not _is_safe_link_url(link_url):
        raise PorasunaException(
            message=f"কিউ নোটিশ #{idx + 1}-এর লিংক URL অনুমোদিত ফরম্যাটে নয়।",
            code="INVALID_ANNOUNCEMENT_URL",
            status=400,
        )
    norm["link_url"] = link_url
    if norm.get("bg_color"):
        norm["bg_color"] = _validate_hex_color(norm["bg_color"], "কিউ ব্যাকগ্রাউন্ড কালার", "INVALID_BG_COLOR")
    if norm.get("text_color"):
        norm["text_color"] = _validate_hex_color(norm["text_color"], "কিউ টেক্সট কালার", "INVALID_TEXT_COLOR")
    norm["starts_at"] = _validate_optional_iso_datetime(norm.get("starts_at"), "নোটিশ শুরুর সময়", "INVALID_SCHEDULE_DATE")
    norm["ends_at"] = _validate_optional_iso_datetime(norm.get("ends_at"), "নোটিশ শেষের সময়", "INVALID_SCHEDULE_DATE")
    _validate_schedule_window(norm["starts_at"], norm["ends_at"])
    for str_key in ("text_en", "badge_text", "badge_text_en", "link_text", "link_text_en"):
        if str_key in norm and norm[str_key] is not None:
            norm[str_key] = str(norm[str_key]).strip()
    return norm


def validate_announcements_setting(value: Any) -> Dict[str, Any]:
    """Validates and normalizes `frontend_announcements` settings including schedule & multi-notice queue."""
    cleaned = _require_dict(value, "অ্যানাউন্সমেন্ট সেটিংস ফরম্যাট সঠিক নয়।", "INVALID_ANNOUNCEMENT_CONFIG")

    enabled = bool(cleaned.get("enabled", True))
    cleaned["enabled"] = enabled

    raw_queue = cleaned.get("queue")
    validated_queue: List[Dict[str, Any]] = []
    if raw_queue is not None:
        if not isinstance(raw_queue, list):
            raise PorasunaException(
                message="অ্যানাউন্সমেন্ট কিউ অবশ্যই একটি অ্যারে হতে হবে।",
                code="INVALID_ANNOUNCEMENT_QUEUE",
                status=400,
            )
        validated_queue = [_validate_announcement_queue_item(it, idx) for idx, it in enumerate(raw_queue)]
    cleaned["queue"] = validated_queue

    text = str(cleaned.get("text", "") or "").strip()
    if not text and validated_queue:
        first_active = next((it for it in validated_queue if it.get("is_active") and it.get("text")), None)
        if first_active:
            text = first_active["text"]
    if enabled and not text and not any(it.get("is_active") and it.get("text") for it in validated_queue):
        raise PorasunaException(
            message="অ্যানাউন্সমেন্ট বার চালু থাকলে নোটিশ মেসেজ খালি রাখা যাবে না।",
            code="EMPTY_ANNOUNCEMENT_TEXT",
            status=400,
        )
    cleaned["text"] = text

    scope = str(cleaned.get("display_scope", "sitewide")).strip()
    if scope not in VALID_ANNOUNCEMENT_SCOPES:
        raise PorasunaException(
            message="ডিসপ্লে পরিধি অবশ্যই sitewide অথবা homepage_only হতে হবে।",
            code="INVALID_ANNOUNCEMENT_SCOPE",
            status=400,
        )
    cleaned["display_scope"] = scope

    anim = str(cleaned.get("animation", "static")).strip()
    if anim not in VALID_ANNOUNCEMENT_ANIMATIONS:
        raise PorasunaException(
            message="অ্যানিমেশন ধরন অবশ্যই static, marquee অথবা pulse হতে হবে।",
            code="INVALID_ANNOUNCEMENT_ANIMATION",
            status=400,
        )
    cleaned["animation"] = anim

    if "rotation_seconds" in cleaned and cleaned["rotation_seconds"] is not None:
        try:
            rot = int(cleaned["rotation_seconds"])
        except (TypeError, ValueError):
            rot = 6
        cleaned["rotation_seconds"] = max(3, min(30, rot))
    else:
        cleaned["rotation_seconds"] = 6

    cleaned["starts_at"] = _validate_optional_iso_datetime(cleaned.get("starts_at"), "শুরুর সময়", "INVALID_SCHEDULE_DATE")
    cleaned["ends_at"] = _validate_optional_iso_datetime(cleaned.get("ends_at"), "শেষের সময়", "INVALID_SCHEDULE_DATE")
    _validate_schedule_window(cleaned["starts_at"], cleaned["ends_at"])

    if "bg_color" in cleaned:
        cleaned["bg_color"] = _validate_hex_color(cleaned["bg_color"], "ব্যাকগ্রাউন্ড কালার", "INVALID_BG_COLOR")
    if "text_color" in cleaned:
        cleaned["text_color"] = _validate_hex_color(cleaned["text_color"], "টেক্সট কালার", "INVALID_TEXT_COLOR")

    link_url = str(cleaned.get("link_url", "") or "").strip()
    if link_url and not _is_safe_link_url(link_url):
        raise PorasunaException(
            message="নোটিশ লিংক URL-টি নিরাপদ ফরম্যাটে (/..., https://...) হতে হবে।",
            code="INVALID_ANNOUNCEMENT_URL",
            status=400,
        )
    cleaned["link_url"] = link_url

    for bool_key in ("show_phone", "allow_dismiss"):
        if bool_key in cleaned:
            cleaned[bool_key] = bool(cleaned[bool_key])
    for str_key in ("text_en", "badge_text", "badge_text_en", "link_text", "link_text_en", "phone_number"):
        if str_key in cleaned and cleaned[str_key] is not None:
            cleaned[str_key] = str(cleaned[str_key]).strip()

    return cleaned


def validate_stats_counters_setting(value: Any) -> Dict[str, Any]:
    """Validates and normalizes `frontend_stats_counters` settings (manual or auto ORM-synced items)."""
    cleaned = _require_dict(value, "কাউন্টার কনফিগ ফরম্যাট সঠিক নয়।", "INVALID_STATS_CONFIG")
    cleaned["enabled"] = bool(cleaned.get("enabled", True))
    for str_key in ("section_title", "section_title_en", "section_subtitle", "section_subtitle_en"):
        if str_key in cleaned and cleaned[str_key] is not None:
            cleaned[str_key] = str(cleaned[str_key]).strip()

    theme = str(cleaned.get("theme_style", "cosmic")).strip()
    if theme not in VALID_STATS_THEMES:
        raise PorasunaException(
            message="থিম স্টাইল অবশ্যই cosmic, emerald অথবা cards হতে হবে।",
            code="INVALID_STATS_THEME",
            status=400,
        )
    cleaned["theme_style"] = theme

    items = cleaned.get("items")
    if not isinstance(items, list) or len(items) == 0:
        raise PorasunaException(
            message="কমপক্ষে ১টি স্ট্যাটাস কাউন্টার আইটেম থাকা আবশ্যক।",
            code="EMPTY_STATS_ITEMS",
            status=400,
        )
    normalized_items = []
    for idx, item in enumerate(items):
        if not isinstance(item, dict) or not str(item.get("label", "")).strip():
            raise PorasunaException(
                message=f"কাউন্টার #{idx + 1}-এর লেবেল দেওয়া আবশ্যক।",
                code="INVALID_STAT_ITEM",
                status=400,
            )
        norm_item = dict(item)
        source = str(norm_item.get("source", "manual") or "manual").strip().lower()
        if source not in ("manual", "auto"):
            source = "manual"
        norm_item["source"] = source

        metric_key = str(norm_item.get("metric_key", "") or "").strip()
        if source == "auto":
            if metric_key not in VALID_STAT_METRICS:
                raise PorasunaException(
                    message=f"কাউন্টার #{idx + 1}-এর লাইভ মেট্রিক্স কী ({metric_key}) সঠিক নয়।",
                    code="INVALID_STAT_METRIC",
                    status=400,
                )
            norm_item["metric_key"] = metric_key
            suffix = str(norm_item.get("suffix") if norm_item.get("suffix") is not None else "+").strip()
            suffix_en = str(norm_item.get("suffix_en") if norm_item.get("suffix_en") is not None else suffix).strip()
            norm_item["suffix"] = suffix
            norm_item["suffix_en"] = suffix_en
            if not str(norm_item.get("value", "")).strip():
                norm_item["value"] = f"০{suffix}"
            if not str(norm_item.get("value_en", "")).strip():
                norm_item["value_en"] = f"0{suffix_en}"
        else:
            if not str(norm_item.get("value", "")).strip():
                raise PorasunaException(
                    message=f"কাউন্টার #{idx + 1}-এর মান এবং লেবেল উভয়ই দেওয়া আবশ্যক।",
                    code="INVALID_STAT_ITEM",
                    status=400,
                )

        norm_item["label"] = str(norm_item.get("label", "")).strip()
        norm_item["value"] = str(norm_item.get("value", "")).strip()
        if "label_en" in norm_item and norm_item["label_en"] is not None:
            norm_item["label_en"] = str(norm_item["label_en"]).strip()
        if "value_en" in norm_item and norm_item["value_en"] is not None:
            norm_item["value_en"] = str(norm_item["value_en"]).strip()
        normalized_items.append(norm_item)
    cleaned["items"] = normalized_items

    return cleaned


def resolve_dynamic_stats_counters(raw_value: Any) -> Any:
    """Hydrates `source='auto'` stat items with real-time Django ORM counts for `/public/settings`."""
    if not isinstance(raw_value, dict):
        return raw_value
    items = raw_value.get("items")
    if not isinstance(items, list) or not any(isinstance(it, dict) and it.get("source") == "auto" for it in items):
        return raw_value

    metrics = get_live_stats_metrics()
    hydrated_items: List[Dict[str, Any]] = []
    for it in items:
        if not isinstance(it, dict):
            hydrated_items.append(it)
            continue
        copy_it = dict(it)
        if copy_it.get("source") == "auto" and copy_it.get("metric_key") in metrics:
            count = int(metrics[copy_it["metric_key"]])
            suffix = str(copy_it.get("suffix") if copy_it.get("suffix") is not None else "+")
            suffix_en = str(copy_it.get("suffix_en") if copy_it.get("suffix_en") is not None else suffix)
            formatted_en = f"{count:,}"
            copy_it["live_count"] = count
            copy_it["value_en"] = f"{formatted_en}{suffix_en}"
            copy_it["value"] = f"{to_bengali_digits(formatted_en)}{suffix}"
        hydrated_items.append(copy_it)

    return {**raw_value, "items": hydrated_items}


def _validate_footer_links(links: Any, col_label: str) -> List[Dict[str, Any]]:
    if not isinstance(links, list):
        raise PorasunaException(
            message=f"{col_label} লিংক তালিকা অবশ্যই একটি অ্যারে হতে হবে।",
            code="INVALID_FOOTER_LINKS",
            status=400,
        )
    validated: List[Dict[str, Any]] = []
    for idx, link in enumerate(links):
        if not isinstance(link, dict):
            raise PorasunaException(
                message=f"{col_label} লিংক #{idx + 1} অবৈধ।",
                code="INVALID_FOOTER_LINK_ITEM",
                status=400,
            )
        title = str(link.get("title", "") or "").strip()
        url = str(link.get("url", "") or "").strip()
        if not title:
            raise PorasunaException(
                message=f"{col_label} লিংক #{idx + 1}-এর শিরোনাম খালি রাখা যাবে না।",
                code="EMPTY_FOOTER_LINK_TITLE",
                status=400,
            )
        if not _is_safe_link_url(url):
            raise PorasunaException(
                message=f"{col_label} লিংক #{idx + 1}-এর URL ফরম্যাট সঠিক নয়।",
                code="INVALID_FOOTER_LINK_URL",
                status=400,
            )
        norm_link = {**link, "title": title, "url": url or "/ebooks"}
        if "title_en" in norm_link and norm_link["title_en"] is not None:
            norm_link["title_en"] = str(norm_link["title_en"]).strip()
        validated.append(norm_link)
    return validated


def validate_footer_config_setting(value: Any) -> Dict[str, Any]:
    """Validates and normalizes `frontend_footer_config` settings."""
    cleaned = _require_dict(value, "ফুটার কনফিগ ফরম্যাট সঠিক নয়।", "INVALID_FOOTER_CONFIG")

    brand_title = str(cleaned.get("brand_title", "") or "").strip()
    if not brand_title:
        raise PorasunaException(
            message="ব্র্যান্ড শিরোনাম খালি রাখা যাবে না।",
            code="EMPTY_FOOTER_BRAND_TITLE",
            status=400,
        )
    cleaned["brand_title"] = brand_title

    email = str(cleaned.get("support_email", "") or "").strip()
    if email and "@" not in email:
        raise PorasunaException(
            message="সাপোর্ট ইমেইল এড্রেসটি সঠিক নয়।",
            code="INVALID_FOOTER_EMAIL",
            status=400,
        )
    cleaned["support_email"] = email

    for url_key in ("playstore_url", "web_reader_url", "policy_link1_url", "policy_link2_url", "facebook_url", "youtube_url"):
        raw_url = str(cleaned.get(url_key, "") or "").strip()
        if raw_url and not _is_safe_link_url(raw_url):
            raise PorasunaException(
                message=f"ফুটারের লিংক ({url_key}) অনুমোদিত ফরম্যাটে নয়।",
                code="INVALID_FOOTER_URL",
                status=400,
            )
        if url_key in cleaned:
            cleaned[url_key] = raw_url

    for str_key in (
        "brand_title_en",
        "brand_description",
        "brand_description_en",
        "app_title",
        "app_title_en",
        "playstore_text",
        "playstore_text_en",
        "web_reader_text",
        "web_reader_text_en",
        "col2_title",
        "col2_title_en",
        "col3_title",
        "col3_title_en",
        "col4_title",
        "col4_title_en",
        "helpline_hours",
        "helpline_hours_en",
        "office_address",
        "office_address_en",
        "policy_link1_text",
        "policy_link1_text_en",
        "policy_link2_text",
        "policy_link2_text_en",
        "copyright_text",
        "copyright_text_en",
        "badge1_text",
        "badge1_text_en",
        "badge2_text",
        "badge2_text_en",
        "badge3_text",
        "badge3_text_en",
        "whatsapp_number",
        "helpline_phone",
    ):
        if str_key in cleaned and cleaned[str_key] is not None:
            cleaned[str_key] = str(cleaned[str_key]).strip()

    if "col2_links" in cleaned:
        cleaned["col2_links"] = _validate_footer_links(cleaned["col2_links"], "শ্রেণি ও একাডেমি কলাম")
    if "col3_links" in cleaned:
        cleaned["col3_links"] = _validate_footer_links(cleaned["col3_links"], "বই ক্যাটাগরি কলাম")

    return cleaned


def validate_bkash_live_setting(value: Any) -> Dict[str, Any]:
    """Validates `bkash_live_enabled` and prevents enabling live mode in prod without real credentials."""
    import os
    from django.conf import settings

    cleaned = _require_dict(value, "bkash_live_enabled ফরম্যাট সঠিক নয়।", "INVALID_BKASH_LIVE_CONFIG")
    if "enabled" not in cleaned or not isinstance(cleaned.get("enabled"), bool):
        raise PorasunaException(
            message="bkash_live_enabled এ 'enabled' বুলিয়ান মান থাকতে হবে।",
            code="INVALID_BKASH_LIVE_CONFIG",
            status=400,
        )
    enabled = bool(cleaned["enabled"])
    is_prod_env = (os.environ.get("DJANGO_ENV") or os.environ.get("ENVIRONMENT") or "").strip().lower() == "production"
    if enabled and is_prod_env and not getattr(settings, "TESTING", False):
        app_key = str(getattr(settings, "BKASH_APP_KEY", "") or "")
        app_sec = str(getattr(settings, "BKASH_APP_SECRET", "") or "")
        placeholders = {"", "sandbox_app_key", "sandbox_secret", "change-me", "placeholder"}
        if app_key.strip().lower() in placeholders or app_sec.strip().lower() in placeholders:
            raise PorasunaException(
                message="প্রোডাকশনে bKash Live চালু করতে বৈধ BKASH_APP_KEY এবং BKASH_APP_SECRET সেট করতে হবে।",
                code="BKASH_CREDENTIALS_MISSING",
                status=400,
            )
    return {"enabled": enabled}


def validate_testimonials_setting(value: Any) -> Dict[str, Any]:
    """Validates and normalizes `frontend_testimonials` CMS section configuration."""
    cleaned = _require_dict(value, "প্রতিক্রিয়া সেকশন কনফিগ ফরম্যাট সঠিক নয়।", "INVALID_TESTIMONIALS_CONFIG")
    cleaned["enabled"] = bool(cleaned.get("enabled", True))
    cleaned["allow_student_submissions"] = bool(cleaned.get("allow_student_submissions", True))
    cleaned["auto_approve"] = bool(cleaned.get("auto_approve", False))
    cleaned["require_purchase"] = bool(cleaned.get("require_purchase", False))

    title = str(cleaned.get("title", "") or "").strip()
    if not title:
        raise PorasunaException(
            message="প্রতিক্রিয়া সেকশনের মূল শিরোনাম (বাংলা) খালি রাখা যাবে না।",
            code="EMPTY_TESTIMONIALS_TITLE",
            status=400,
        )
    cleaned["title"] = title

    for str_key in ("tag", "tag_en", "title_en", "subtitle", "subtitle_en"):
        if str_key in cleaned and cleaned[str_key] is not None:
            cleaned[str_key] = str(cleaned[str_key]).strip()
        elif str_key not in cleaned:
            cleaned[str_key] = ""

    theme = str(cleaned.get("theme_style", "cards") or "cards").strip()
    if theme not in VALID_TESTIMONIAL_THEMES:
        raise PorasunaException(
            message="থিম স্টাইল অবশ্যই cards, spotlight অথবা dark হতে হবে।",
            code="INVALID_TESTIMONIALS_THEME",
            status=400,
        )
    cleaned["theme_style"] = theme

    raw_max = cleaned.get("max_homepage_items", 6)
    try:
        max_items = int(raw_max)
    except (TypeError, ValueError):
        raise PorasunaException(
            message="হোমপেজে প্রদর্শিত প্রতিক্রিয়ার সংখ্যা অবশ্যই একটি পূর্ণসংখ্যা হতে হবে।",
            code="INVALID_TESTIMONIALS_LIMIT",
            status=400,
        )
    if not (1 <= max_items <= 12):
        raise PorasunaException(
            message="হোমপেজে প্রদর্শিত প্রতিক্রিয়ার সংখ্যা ১ থেকে ১২-এর মধ্যে হতে হবে।",
            code="INVALID_TESTIMONIALS_LIMIT",
            status=400,
        )
    cleaned["max_homepage_items"] = max_items
    return cleaned


SETTING_VALIDATORS: Dict[str, Callable[[Any], Dict[str, Any]]] = {
    "frontend_hero_slides": validate_hero_slides_setting,
    "payment_gateways_config": validate_payment_gateways_setting,
    "frontend_ebooks_config": validate_ebooks_config_setting,
    "frontend_announcements": validate_announcements_setting,
    "frontend_stats_counters": validate_stats_counters_setting,
    "frontend_footer_config": validate_footer_config_setting,
    "frontend_testimonials": validate_testimonials_setting,
    "bkash_live_enabled": validate_bkash_live_setting,
}


def validate_platform_setting_value(setting_id: str, value: Any) -> Any:
    """Runs the registered validator for known CMS keys, passing unknown keys through."""
    validator = SETTING_VALIDATORS.get(setting_id)
    return validator(value) if validator else value


FRONTEND_CMS_DEFAULTS: Dict[str, Dict[str, Any]] = {
    "frontend_hero_slides": {
        "description": "হিরো ব্যানার ও স্লাইডার কনফিগারেশন",
        "is_public": True,
        "value": {
            "autoplay_seconds": 5,
            "hero_title": "পড়া হোক আনন্দে!",
            "hero_subtitle": "অনলাইনে একাডেমিক ও ভর্তি প্রস্তুতির সবচেয়ে নির্ভরযোগ্য ডিজিটাল বইয়ের লাইব্রেরি",
            "hero_title_en": "Make Learning Joyful!",
            "hero_subtitle_en": "The most trusted digital library for academic and admission preparation online",
            "primary_cta": {
                "text": "ই-বুক সমূহ দেখুন",
                "text_en": "Explore E-Books",
                "href": "/ebooks",
                "is_visible": True,
            },
            "secondary_cta": {
                "text": "আমার লাইব্রেরি",
                "text_en": "My Library",
                "href": "/library",
                "is_visible": True,
            },
            "slides": [
                {
                    "id": "cosmic-crimson",
                    "name": "কসমিক ক্রিমসন",
                    "badge_text": "🔥 ট্রেন্ডিং লাইব্রেরি",
                    "badge_icon": "flame",
                    "is_active": True,
                    "bg_color": "#07080D",
                    "radial_gradient": "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(225, 29, 72, 0.38) 0%, rgba(185, 28, 28, 0.14) 45%, rgba(5, 150, 105, 0.06) 65%, rgba(7, 8, 13, 0.98) 85%)",
                    "badge_border": "border-red-800/40 bg-red-950/50 text-red-300",
                },
                {
                    "id": "emerald-scholar",
                    "name": "এমারেল্ড স্কলার",
                    "badge_text": "✨ সেরা রিসোর্স কালেকশন",
                    "badge_icon": "sparkles",
                    "is_active": True,
                    "bg_color": "#04110D",
                    "radial_gradient": "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(16, 185, 129, 0.36) 0%, rgba(20, 184, 166, 0.16) 45%, rgba(245, 158, 11, 0.06) 65%, rgba(4, 17, 13, 0.98) 85%)",
                    "badge_border": "border-emerald-800/40 bg-emerald-950/50 text-emerald-300",
                },
                {
                    "id": "royal-aurora",
                    "name": "রয়্যাল অরোরা",
                    "badge_text": "⚡ ডিজিটাল রিডার অভিজ্ঞতা",
                    "badge_icon": "zap",
                    "is_active": True,
                    "bg_color": "#090A1A",
                    "radial_gradient": "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(99, 102, 241, 0.38) 0%, rgba(139, 92, 246, 0.20) 45%, rgba(6, 182, 212, 0.08) 65%, rgba(9, 10, 26, 0.98) 85%)",
                    "badge_border": "border-indigo-800/40 bg-indigo-950/50 text-indigo-300",
                },
            ],
            "grade_cards": [
                {"id": "medical-27", "title": "মেডিকেল ভর্তি", "sub": "ভর্তি প্রস্তুতি ২৭", "is_active": True, "circle_center_text": "MED", "query": "medical-admission", "icon_key": "stethoscope"},
                {"id": "varsity-27", "title": "বিশ্ববিদ্যালয় ভর্তি", "sub": "ভর্তি প্রস্তুতি ২৭", "is_active": True, "circle_center_text": "VARSITY", "query": "varsity-admission", "icon_key": "landmark"},
                {"id": "hsc-28", "title": "HSC ২৮", "sub": "HSC ২৮ প্রস্তুতি", "is_active": True, "circle_center_text": "HSC", "query": "hsc-28", "icon_key": "graduation"},
                {"id": "ssc-27", "title": "দশম শ্রেণি", "sub": "SSC ২৭ প্রস্তুতি", "is_active": True, "circle_center_text": "দশম", "query": "class-10", "icon_key": "file"},
            ],
        },
    },
    "payment_gateways_config": {
        "description": "পেমেন্ট গেটওয়ে সক্রিয়/নিষ্ক্রিয় ও পার্সোনাল/মার্চেন্ট নম্বর সেটিংস",
        "is_public": True,
        "value": {
            "bkash_enabled": True,
            "nagad_enabled": False,
            "manual_enabled": False,
            "manual_bkash_enabled": False,
            "merchant_bkash_enabled": False,
            "manual_nagad_enabled": False,
            "merchant_nagad_enabled": False,
            "manual_account_number": "",
            "bkash_account_number": "",
            "bkash_account_type": "personal",
            "merchant_bkash_account_number": "",
            "nagad_account_number": "",
            "nagad_account_type": "personal",
            "merchant_nagad_account_number": "",
            "default_method": "bkash",
            "support_contact_number": "01570263959",
            "helpline_number": "01570263959",
        },
    },
    "frontend_ebooks_config": {
        "description": "হোমপেজ ও ই-বুক ক্যাটালগ ডিসপ্লে রুলস এবং কার্ড স্টাইল",
        "is_public": True,
        "value": {
            "section_title": "জনপ্রিয় বই ও স্টাডি ম্যাটেরিয়ালস",
            "section_title_en": "Popular Books & Study Materials",
            "max_homepage_books": 12,
            "show_discount_badge": True,
            "show_free_preview_badge": True,
            "show_author": True,
            "show_pages_badge": True,
            "show_catalog_sort": True,
            "watermark_text": "PORASUNA.COM SECURE DRM",
            "default_sort": "newest",
            "card_style": "modern",
        },
    },
    "frontend_announcements": {
        "description": "হোমপেজ টপ ব্যানার নোটিশ ও অ্যানাউন্সমেন্ট",
        "is_public": True,
        "value": {
            "enabled": True,
            "text": "🎉 নতুন শিক্ষাবর্ষের সকল ই-বুক এখন বিশেষ ছাড়ে পাওয়া যাচ্ছে! পড়াশোনা শুরু করুন এখনই।",
            "text_en": "Special discount on all digital e-books for the new academic session! Start learning today.",
            "link_url": "/ebooks",
            "link_text": "সকল বই দেখুন",
            "link_text_en": "Browse Books",
            "bg_color": "#0b836c",
            "text_color": "#ffffff",
            "badge_text": "🔥 অফার",
            "badge_text_en": "🔥 OFFER",
            "phone_number": "01570263959",
            "show_phone": True,
            "display_scope": "sitewide",
            "allow_dismiss": True,
            "animation": "static",
            "starts_at": "",
            "ends_at": "",
            "rotation_seconds": 6,
            "queue": [],
        },
    },
    "frontend_stats_counters": {
        "description": "হোমপেজ সোশ্যাল প্রুফ ও স্ট্যাটাস কাউন্টার",
        "is_public": True,
        "value": {
            "enabled": True,
            "section_title": "সংখ্যায় আমাদের অর্জন ও অগ্রগতি",
            "section_title_en": "Our Impact & Achievements in Numbers",
            "section_subtitle": "বাংলাদেশের অন্যতম শীর্ষ নির্ভরযোগ্য ডিজিটাল বই ও স্টাডি প্ল্যাটফর্ম",
            "section_subtitle_en": "Bangladesh's most trusted digital e-book & study platform",
            "theme_style": "cosmic",
            "items": [
                {"id": "students", "label": "রেজিস্টার্ড শিক্ষার্থী", "label_en": "Registered Students", "value": "১০ লাখ+", "value_en": "1M+", "icon": "users", "is_active": True},
                {"id": "resources", "label": "ডিজিটাল বই ও রিসোর্স", "label_en": "Digital Books & Resources", "value": "৫,০০০+", "value_en": "5,000+", "icon": "book", "is_active": True},
                {"id": "uptime", "label": "সিস্টেম আপটাইম", "label_en": "System Uptime", "value": "৯৯.৯%", "value_en": "99.9%", "icon": "shield", "is_active": True},
                {"id": "rating", "label": "শিক্ষার্থী সন্তুষ্টি রেটিং", "label_en": "Student Satisfaction", "value": "৪.৯★", "value_en": "4.9★", "icon": "star", "is_active": True},
            ],
        },
    },
    "frontend_footer_config": {
        "description": "ফুটার তথ্য, হেল্পলাইন, ঠিকানা ও কন্টাক্ট লিঙ্ক",
        "is_public": True,
        "value": {
            "brand_title": "পড়াশুনা.com",
            "brand_title_en": "Porasuna",
            "brand_description": "বাংলাদেশের সর্ববৃহৎ ডিজিটাল ই-বুক মার্কেটপ্লেস ও ক্লিন DRM রিডার প্ল্যাটফর্ম। স্কুল, কলেজ, বিশ্ববিদ্যালয় ও সাহিত্যপ্রেমীদের জন্য সাশ্রয়ী মূল্যে নির্ভেজাল পঠন অভিজ্ঞতা।",
            "brand_description_en": "Bangladesh's leading digital e-book marketplace & clean DRM reader platform. Seamless reading experience for school, college, and university students.",
            "app_title": "মোবাইল অ্যাপ ও পিডব্লিউএ (PWA)",
            "app_title_en": "Mobile App & PWA",
            "playstore_text": "Google Play এ শীঘ্রই আসছে",
            "playstore_text_en": "Coming soon on Google Play",
            "playstore_url": "#",
            "web_reader_text": "ক্লিন ওয়েব রিডার",
            "web_reader_text_en": "Clean Web Reader",
            "web_reader_url": "/reader",
            "col4_title": "যোগাযোগ ও সহায়তা",
            "col4_title_en": "Contact & Support",
            "helpline_phone": "+880 1570-263959",
            "helpline_hours": "সকাল ৯টা - রাত ১০টা (শনি-বৃহস্পতি)",
            "helpline_hours_en": "9 AM - 10 PM (Sat-Thu)",
            "support_email": "support@porasuna.com",
            "office_address": "দক্ষিন কাফরুল, ঢাকা ক্যান্টনমেন্ট, ঢাকা-১২০৬",
            "office_address_en": "South Kafrul, Dhaka Cantonment, Dhaka-1206",
            "policy_link1_text": "স্মার্ট ২-ডিভাইস পলিসি",
            "policy_link1_text_en": "Smart 2-Device Policy",
            "policy_link1_url": "/devices",
            "policy_link2_text": "অর্ডার ও রিফান্ড নীতি",
            "policy_link2_text_en": "Order & Refund Policy",
            "policy_link2_url": "/orders",
            "whatsapp_number": "+880 1570-263959",
            "facebook_url": "https://facebook.com/porasuna",
            "youtube_url": "https://youtube.com/@porasuna",
            "col2_title": "শ্রেণি ও একাডেমি",
            "col2_title_en": "Classes & Academics",
            "col2_links": [
                {"id": "1", "title": "এইচএসসি (HSC) প্রস্তুতি", "title_en": "HSC Preparation", "url": "/ebooks?category=class-6-12"},
                {"id": "2", "title": "এসএসসি (SSC) পরীক্ষা", "title_en": "SSC Examination", "url": "/ebooks?category=class-6-12"},
                {"id": "3", "title": "ক্লাস ৯-১০ গাইডবুক", "title_en": "Class 9-10 Guidebooks", "url": "/ebooks?category=class-6-12"},
                {"id": "4", "title": "ক্লাস ৬-৮ সহায়ক বই", "title_en": "Class 6-8 Companion Books", "url": "/ebooks?category=class-6-12"},
                {"id": "5", "title": "বিশ্ববিদ্যালয় ভর্তি পরীক্ষা", "title_en": "University Admission Exam", "url": "/ebooks?category=admission"},
            ],
            "col3_title": "বই ক্যাটাগরি",
            "col3_title_en": "Book Categories",
            "col3_links": [
                {"id": "1", "title": "বিজ্ঞান ও গণিত", "title_en": "Science & Mathematics", "url": "/ebooks?category=science"},
                {"id": "2", "title": "প্রোগ্রামিং ও আইটি", "title_en": "Programming & IT", "url": "/ebooks?category=programming"},
                {"id": "3", "title": "ইসলামি সাহিত্য ও আদর্শ", "title_en": "Islamic Literature", "url": "/ebooks?category=islamic"},
                {"id": "4", "title": "উপন্যাস ও গল্পগ্রন্থ", "title_en": "Novels & Stories", "url": "/ebooks?category=literature"},
                {"id": "5", "title": "বিসিএস ও ক্যারিয়ার গাইড", "title_en": "BCS & Career Guide", "url": "/ebooks?category=career"},
            ],
            "copyright_text": "© ২০২৬ পড়াশুনা.com — সর্বস্বত্ব সংরক্ষিত।",
            "copyright_text_en": "© 2026 Porasuna.com — All rights reserved.",
            "badge1_text": "ক্লিন DRM ওয়াটারমার্ক-মুক্ত রিডার ইঞ্জিন",
            "badge1_text_en": "Clean DRM Watermark-Free Reader",
            "badge2_text": "bKash গেটওয়ে ভেরিফাইড",
            "badge2_text_en": "Verified bKash Gateway",
            "badge3_text": "স্মার্ট ২-ডিভাইস সিঙ্ক",
            "badge3_text_en": "Smart 2-Device Cloud Sync",
        },
    },
    "frontend_testimonials": {
        "description": "পাঠকদের প্রতিক্রিয়া (Student Testimonials) সেকশন ও মডারেশন নীতি",
        "is_public": True,
        "value": {
            "enabled": True,
            "tag": "পাঠকদের প্রতিক্রিয়া",
            "tag_en": "Reader Reviews",
            "title": "শিক্ষার্থীরা পড়াশুনা.com নিয়ে কী বলছে?",
            "title_en": "What Students Are Saying About Porasuna.com",
            "subtitle": "সারা দেশের হাজারো শিক্ষার্থী ও অভিভাবকের বাস্তব অভিজ্ঞতা",
            "subtitle_en": "Real reading experiences from students across Bangladesh",
            "theme_style": "cards",
            "max_homepage_items": 6,
            "allow_student_submissions": True,
            "auto_approve": False,
            "require_purchase": False,
        },
    },
}


CMS_EXPORT_KEYS: List[str] = list(FRONTEND_CMS_DEFAULTS.keys()) + ["bkash_live_enabled"]


def seed_frontend_cms_settings() -> None:
    """Seeds default Frontend CMS PlatformSetting entries only when absent."""
    for setting_id, spec in FRONTEND_CMS_DEFAULTS.items():
        PlatformSetting.objects.get_or_create(
            id=setting_id,
            defaults={
                "value": spec["value"],
                "description": spec["description"],
                "is_public": spec["is_public"],
            },
        )
