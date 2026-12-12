# -*- coding: utf-8 -*-
"""
workers/high_priority.py
ARQ Background Worker Settings & Tasks for PORASUNA:
1. process_outbox_task: Polls and dispatches pending Transactional Outbox events.
2. send_otp_email_task / send_otp_sms_task: Async OTP delivery tasks.
3. send_security_notification_task: Async password/device security notifications.
4. cleanup_expired_auth_records_task: Scheduled pruning of expired/revoked sessions & OTPs.
"""

import os
import asyncio
import logging
from typing import Dict, Any, Optional

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.prod")
try:
    import django
    from django.apps import apps as _django_apps
    if not _django_apps.ready:
        django.setup()
except Exception:
    pass

logger = logging.getLogger(__name__)

try:
    from arq import cron, create_pool
    from arq.connections import RedisSettings
except ImportError:  # Lightweight test/runtime environments without arq installed
    cron = None
    create_pool = None
    RedisSettings = None


def _build_redis_settings():
    if RedisSettings is None:
        return None
    redis_url = (
        os.getenv("REDIS_URL_QUEUE")
        or os.getenv("REDIS_URL")
        or os.getenv("REDIS_URL_CACHE")
        or ""
    ).strip()
    if redis_url:
        try:
            return RedisSettings.from_dsn(redis_url)
        except Exception:
            pass
    host = os.getenv("REDIS_HOST", "").strip()
    if host:
        return RedisSettings(
            host=host,
            port=int(os.getenv("REDIS_PORT", "6379")),
            database=int(os.getenv("REDIS_QUEUE_DB", "1")),
            password=os.getenv("REDIS_PASSWORD") or None,
        )
    return None


async def process_outbox_task(ctx, batch_size: int = 50) -> Dict[str, Any]:
    """
    ARQ task executing transactional outbox events dispatch.
    """
    from apps.core_platform.outbox import process_pending_outbox_events
    return await asyncio.to_thread(process_pending_outbox_events, batch_size=batch_size)


async def send_otp_email_task(
    ctx,
    to_email: str,
    code: str,
    purpose: str = "LOGIN",
    expiry_seconds: Optional[int] = None,
    allow_simulated: bool = False,
) -> Dict[str, Any]:
    """ARQ async task to render and send OTP verification email."""
    from apps.users_auth.email import send_otp_email
    return await asyncio.to_thread(
        send_otp_email,
        to_email,
        code,
        purpose=purpose,
        expiry_seconds=expiry_seconds,
        allow_simulated=allow_simulated,
    )


async def send_otp_sms_task(
    ctx,
    phone: str,
    code: str,
    purpose: str = "লগইন",
    expiry_seconds: Optional[int] = None,
) -> Dict[str, Any]:
    """ARQ async task to dispatch OTP SMS via active gateway."""
    from apps.users_auth.sms import send_otp_sms
    return await asyncio.to_thread(
        send_otp_sms,
        phone,
        code,
        purpose=purpose,
        expiry_seconds=expiry_seconds,
    )


async def send_security_notification_task(
    ctx,
    to_email: str,
    user_name: str = "",
) -> Dict[str, Any]:
    """ARQ async task sending password-change / account-security alert email."""
    from apps.users_auth.email import send_password_changed_notification_email
    return await asyncio.to_thread(
        send_password_changed_notification_email,
        to_email,
        user_name=user_name,
    )


async def cleanup_expired_auth_records_task(ctx) -> Dict[str, int]:
    """ARQ scheduled task pruning stale expired/consumed OTPs and expired sessions."""
    from apps.users_auth.services import cleanup_expired_auth_records
    return await asyncio.to_thread(cleanup_expired_auth_records)


async def mature_pending_commissions_task(ctx) -> int:
    """ARQ scheduled task maturing eligible 7-day cooling-off commissions into APPROVED ledger entries."""
    from apps.commerce.commission_services import CommissionService
    return await asyncio.to_thread(CommissionService.mature_pending_commissions)


async def sample_high_priority_task(ctx, user_id: str, message: str):
    logger.info(f"[HIGH_PRIORITY] Processing notification for user {user_id}: {message}")
    return {"status": "DELIVERED", "user_id": user_id}


def enqueue_arq_task(task_name: str, *args, **kwargs) -> bool:
    """
    Best-effort enqueue onto Redis ARQ worker queue when ARQ + REDIS_URL_QUEUE are configured.
    Safe from both sync WSGI handlers and async ASGI event loops.
    Returns True if enqueued asynchronously, False if caller should run synchronously.
    """
    redis_cfg = WorkerSettings.redis_settings
    use_async = os.getenv("USE_ASYNC_ARQ_WORKER", "False").lower() in ("true", "1", "yes")
    if not use_async or create_pool is None or redis_cfg is None:
        return False

    async def _enqueue():
        pool = await create_pool(redis_cfg)
        try:
            await pool.enqueue_job(task_name, *args, _queue_name=WorkerSettings.queue_name, **kwargs)
        finally:
            await pool.close()

    try:
        try:
            asyncio.get_running_loop()
            in_running_loop = True
        except RuntimeError:
            in_running_loop = False

        if in_running_loop:
            from concurrent.futures import ThreadPoolExecutor

            with ThreadPoolExecutor(max_workers=1) as pool_exec:
                pool_exec.submit(lambda: asyncio.run(_enqueue())).result(timeout=10)
        else:
            asyncio.run(_enqueue())
        return True
    except Exception as err:
        logger.warning(f"ARQ enqueue skipped for {task_name} (falling back to sync): {err}")
        return False


class WorkerSettings:
    functions = [
        sample_high_priority_task,
        process_outbox_task,
        send_otp_email_task,
        send_otp_sms_task,
        send_security_notification_task,
        cleanup_expired_auth_records_task,
        mature_pending_commissions_task,
    ]
    cron_jobs = (
        [
            cron(process_outbox_task, minute={0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55}),
            cron(cleanup_expired_auth_records_task, hour={0, 6, 12, 18}, minute=15),
            cron(mature_pending_commissions_task, hour={2, 14}, minute=30),
        ]
        if cron is not None
        else []
    )
    redis_settings = _build_redis_settings()
    queue_name = "high_priority"
    max_jobs = 10
    job_timeout = 60
