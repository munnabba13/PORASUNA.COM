# -*- coding: utf-8 -*-
"""
Push Device Token registration & User Notifications inbox APIs + Outbox dispatcher.
Zero separate user auth or duplicate state: binds directly to UserDevice fingerprints
and TransactionalOutboxEvent lifecycle events.
"""
import json
import logging
import os
import urllib.error
import urllib.request
import uuid
from typing import Any, Dict, List, Optional

from django.conf import settings
from django.utils import timezone
from ninja import Router, Schema

from apps.core_platform.envelopes import build_success_envelope
from apps.core_platform.exceptions import NotFoundException, PorasunaException
from apps.core_platform.models import PushDeviceToken, UserNotification
from apps.users_auth.api import get_auth_user
from apps.users_auth.routers.shared import get_client_device_name, get_client_fingerprint

logger = logging.getLogger(__name__)

router = Router()

VALID_PLATFORMS = {"ANDROID", "IOS", "WEB"}
_SENTINEL_FP = "fp_default_fallback_hash"


class PushTokenRegisterInput(Schema):
    fcm_token: str
    platform: str = "ANDROID"
    device_name: Optional[str] = None
    device_fingerprint: Optional[str] = None


def _resolve_device_fingerprint(request, fallback: Optional[str] = None) -> str:
    raw = (
        request.META.get("HTTP_X_DEVICE_FINGERPRINT")
        or request.headers.get("X-Device-Fingerprint")
        or (fallback or "")
    ).strip()
    if not raw or raw == _SENTINEL_FP or len(raw) < 16:
        raise PorasunaException(
            code="DEVICE_FINGERPRINT_REQUIRED",
            message="সঠিক ডিভাইস ফিঙ্গারপ্রিন্ট (X-Device-Fingerprint) প্রয়োজন।",
            status=400,
        )
    return raw[:64]


def _serialize_notification(item: UserNotification) -> Dict[str, Any]:
    return {
        "id": str(item.id),
        "category": item.category,
        "title": item.title,
        "body": item.body,
        "deep_link": item.deep_link,
        "metadata": item.metadata if isinstance(item.metadata, dict) else {},
        "is_read": bool(item.is_read),
        "read_at": item.read_at.isoformat() if item.read_at else None,
        "created_at": item.created_at.isoformat() if item.created_at else None,
    }


def deactivate_push_tokens_for_user(
    user,
    *,
    device_fingerprint: Optional[str] = None,
    all_devices: bool = False,
) -> int:
    """Deactivates active PushDeviceToken rows upon logout, swap, or disconnect."""
    if not user:
        return 0
    qs = PushDeviceToken.objects.filter(user=user, is_active=True)
    if all_devices:
        return qs.update(is_active=False, updated_at=timezone.now())
    clean_fp = (device_fingerprint or "").strip()[:64]
    if not clean_fp:
        return 0
    return qs.filter(device_fingerprint=clean_fp).update(
        is_active=False,
        updated_at=timezone.now(),
    )


def _get_fcm_v1_credentials():
    """
    Loads Firebase service-account credentials for FCM HTTP v1 API from:
    - settings.FCM_SERVICE_ACCOUNT_JSON / env FCM_SERVICE_ACCOUNT_JSON (inline JSON)
    - settings.FCM_SERVICE_ACCOUNT_PATH / env FCM_SERVICE_ACCOUNT_PATH (file path)
    Returns (access_token, project_id) or (None, None) when unconfigured.
    """
    raw_json = (
        getattr(settings, "FCM_SERVICE_ACCOUNT_JSON", "")
        or os.environ.get("FCM_SERVICE_ACCOUNT_JSON", "")
    ).strip()
    cred_path = (
        getattr(settings, "FCM_SERVICE_ACCOUNT_PATH", "")
        or os.environ.get("FCM_SERVICE_ACCOUNT_PATH", "")
    ).strip()
    explicit_project_id = (
        getattr(settings, "FCM_PROJECT_ID", "")
        or os.environ.get("FCM_PROJECT_ID", "")
    ).strip()
    if not raw_json and not cred_path:
        return None, None

    try:
        from google.auth.transport.requests import Request as GoogleAuthRequest
        from google.oauth2 import service_account

        scopes = ["https://www.googleapis.com/auth/firebase.messaging"]
        if raw_json:
            info = json.loads(raw_json)
            creds = service_account.Credentials.from_service_account_info(info, scopes=scopes)
            project_id = explicit_project_id or str(info.get("project_id") or "").strip()
        else:
            creds = service_account.Credentials.from_service_account_file(cred_path, scopes=scopes)
            project_id = explicit_project_id or str(getattr(creds, "project_id", "") or "").strip()
        if not project_id:
            return None, None
        creds.refresh(GoogleAuthRequest())
        return creds.token, project_id
    except Exception as exc:
        logger.warning("FCM HTTP v1 credential initialization failed: %s", exc)
        return None, None


def _send_fcm_v1_push(
    tokens: List[PushDeviceToken],
    *,
    access_token: str,
    project_id: str,
    title: str,
    body: str,
    deep_link: str,
    category: str,
    notification_id: str,
) -> None:
    endpoint = f"https://fcm.googleapis.com/v1/projects/{project_id}/messages:send"
    for token_row in tokens:
        payload = json.dumps({
            "message": {
                "token": token_row.fcm_token,
                "notification": {"title": title[:200], "body": body[:500]},
                "data": {
                    "notification_id": notification_id,
                    "category": category,
                    "deep_link": deep_link,
                },
            }
        }).encode("utf-8")
        req = urllib.request.Request(
            endpoint,
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {access_token}",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                resp.read()
        except urllib.error.HTTPError as exc:
            err_body = ""
            try:
                err_body = exc.read().decode("utf-8", errors="ignore")
            except Exception:
                pass
            if exc.code in {404} or "UNREGISTERED" in err_body or "INVALID_ARGUMENT" in err_body:
                if "UNREGISTERED" in err_body or exc.code == 404:
                    PushDeviceToken.objects.filter(id=token_row.id).update(
                        is_active=False,
                        updated_at=timezone.now(),
                    )
            logger.debug("FCM v1 dispatch failed for token %s (%s): %s", token_row.id, exc.code, err_body)
        except Exception as exc:
            logger.debug("FCM v1 dispatch skipped/failed for token %s: %s", token_row.id, exc)


def _send_fcm_push_best_effort(
    tokens: List[PushDeviceToken],
    *,
    title: str,
    body: str,
    deep_link: str,
    category: str,
    notification_id: str,
) -> None:
    """
    Dispatches push notification via FCM HTTP v1 API when service-account credentials
    are configured. Falls back to legacy FCM HTTP endpoint only when FCM_SERVER_KEY is
    explicitly supplied (deprecated by Google in June 2024).
    """
    if not tokens:
        return

    access_token, project_id = _get_fcm_v1_credentials()
    if access_token and project_id:
        _send_fcm_v1_push(
            tokens,
            access_token=access_token,
            project_id=project_id,
            title=title,
            body=body,
            deep_link=deep_link,
            category=category,
            notification_id=notification_id,
        )
        return

    server_key = (
        getattr(settings, "FCM_SERVER_KEY", "") or os.environ.get("FCM_SERVER_KEY", "")
    ).strip()
    if not server_key:
        return

    logger.warning(
        "FCM_SERVER_KEY uses retired Legacy FCM API (/fcm/send). "
        "Configure FCM_SERVICE_ACCOUNT_JSON or FCM_SERVICE_ACCOUNT_PATH for FCM HTTP v1."
    )
    endpoint = (
        getattr(settings, "FCM_LEGACY_ENDPOINT", "")
        or os.environ.get("FCM_LEGACY_ENDPOINT", "https://fcm.googleapis.com/fcm/send")
    ).strip()
    if not endpoint.startswith("https://"):
        return

    for token_row in tokens:
        payload = json.dumps({
            "to": token_row.fcm_token,
            "notification": {"title": title[:200], "body": body[:500]},
            "data": {
                "notification_id": notification_id,
                "category": category,
                "deep_link": deep_link,
            },
        }).encode("utf-8")
        req = urllib.request.Request(
            endpoint,
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"key={server_key}",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                raw_resp = json.loads(resp.read().decode("utf-8") or "{}")
                results = raw_resp.get("results") or []
                if isinstance(results, list) and results:
                    err = str(results[0].get("error") or "")
                    if err in {"NotRegistered", "InvalidRegistration", "MismatchSenderId"}:
                        PushDeviceToken.objects.filter(id=token_row.id).update(
                            is_active=False,
                            updated_at=timezone.now(),
                        )
        except Exception as exc:
            logger.debug("FCM dispatch skipped/failed for token %s: %s", token_row.id, exc)


def dispatch_push_and_record_notification(
    *,
    user_id: Optional[str],
    category: str,
    title: str,
    body: str,
    deep_link: str = "",
    outbox_event_id: Optional[Any] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> Optional[UserNotification]:
    """
    Creates an idempotent UserNotification inbox item and dispatches push tokens
    for the target user when active tokens and FCM credentials are available.
    """
    if not user_id:
        return None
    try:
        uid = uuid.UUID(str(user_id).strip())
    except (ValueError, TypeError):
        return None

    clean_title = (title or "PORASUNA Notification").strip()[:200]
    clean_body = (body or "").strip()[:2000]
    clean_link = (deep_link or "").strip()[:300]
    meta_dict = metadata if isinstance(metadata, dict) else {}

    if outbox_event_id is not None:
        notif, created = UserNotification.objects.get_or_create(
            user_id=uid,
            outbox_event_id=outbox_event_id,
            defaults={
                "category": category,
                "title": clean_title,
                "body": clean_body,
                "deep_link": clean_link,
                "metadata": meta_dict,
            },
        )
    else:
        notif = UserNotification.objects.create(
            user_id=uid,
            category=category,
            title=clean_title,
            body=clean_body,
            deep_link=clean_link,
            metadata=meta_dict,
        )
        created = True

    if created:
        active_tokens = list(PushDeviceToken.objects.filter(user_id=uid, is_active=True)[:10])
        _send_fcm_push_best_effort(
            active_tokens,
            title=clean_title,
            body=clean_body,
            deep_link=clean_link,
            category=category,
            notification_id=str(notif.id),
        )
    return notif


@router.post("/notifications/push-tokens", tags=["Notifications"], summary="Register or refresh push token for active device")
def register_push_token_endpoint(request, payload: PushTokenRegisterInput):
    user = get_auth_user(request)
    fp = _resolve_device_fingerprint(request, payload.device_fingerprint)
    token_val = (payload.fcm_token or "").strip()
    if len(token_val) < 12 or len(token_val) > 512:
        raise PorasunaException(
            code="INVALID_PUSH_TOKEN",
            message="সঠিক পুশ নোটিফিকেশন টোকেন প্রদান করুন।",
            status=400,
        )

    platform = (payload.platform or "ANDROID").strip().upper()
    if platform not in VALID_PLATFORMS:
        platform = "ANDROID"
    dev_name = (payload.device_name or get_client_device_name(request) or "Mobile Device").strip()[:128]

    row, _ = PushDeviceToken.objects.update_or_create(
        user=user,
        device_fingerprint=fp,
        defaults={
            "fcm_token": token_val,
            "platform": platform,
            "device_name": dev_name,
            "is_active": True,
        },
    )
    return build_success_envelope(
        {
            "id": str(row.id),
            "platform": row.platform,
            "device_fingerprint": row.device_fingerprint,
            "is_active": row.is_active,
        },
        request=request,
    )


@router.delete("/notifications/push-tokens", tags=["Notifications"], summary="Deactivate push token for current device")
def deactivate_push_token_endpoint(request, all: bool = False):
    user = get_auth_user(request)
    if all:
        count = deactivate_push_tokens_for_user(user, all_devices=True)
    else:
        fp = _resolve_device_fingerprint(request)
        count = deactivate_push_tokens_for_user(user, device_fingerprint=fp)
    return build_success_envelope({"deactivated": count}, request=request)


@router.get("/notifications", tags=["Notifications"], summary="List authenticated user notifications inbox")
def list_user_notifications_endpoint(
    request,
    unread_only: bool = False,
    page: int = 1,
    page_size: int = 30,
):
    user = get_auth_user(request)
    safe_page = max(1, int(page or 1))
    safe_size = max(1, min(100, int(page_size or 30)))
    base_qs = UserNotification.objects.filter(user=user).order_by("-created_at")
    unread_count = base_qs.filter(is_read=False).count()
    filtered = base_qs.filter(is_read=False) if unread_only else base_qs
    total = filtered.count()
    offset = (safe_page - 1) * safe_size
    rows = list(filtered[offset : offset + safe_size])

    return build_success_envelope(
        {
            "unread_count": unread_count,
            "items": [_serialize_notification(n) for n in rows],
            "pagination": {
                "page": safe_page,
                "page_size": safe_size,
                "total": total,
            },
        },
        request=request,
    )


@router.post("/notifications/read-all", tags=["Notifications"], summary="Mark all user notifications as read")
def mark_all_notifications_read_endpoint(request):
    user = get_auth_user(request)
    now = timezone.now()
    updated = UserNotification.objects.filter(user=user, is_read=False).update(
        is_read=True,
        read_at=now,
    )
    return build_success_envelope({"marked_read": updated, "unread_count": 0}, request=request)


@router.post("/notifications/{notification_id}/read", tags=["Notifications"], summary="Mark a notification as read")
def mark_notification_read_endpoint(request, notification_id: str):
    user = get_auth_user(request)
    try:
        nid = uuid.UUID(str(notification_id).strip())
    except (ValueError, TypeError):
        raise NotFoundException(details={"message": "নোটিফিকেশনটি পাওয়া যায়নি।"})

    notif = UserNotification.objects.filter(id=nid, user=user).first()
    if not notif:
        raise NotFoundException(details={"message": "নোটিফিকেশনটি পাওয়া যায়নি।"})

    if not notif.is_read:
        notif.is_read = True
        notif.read_at = timezone.now()
        notif.save(update_fields=["is_read", "read_at"])

    return build_success_envelope(_serialize_notification(notif), request=request)
