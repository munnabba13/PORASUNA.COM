# -*- coding: utf-8 -*-
"""
workers/bulk_evaluation.py
ARQ Worker Settings referenced by docker-compose.prod.yml (`pdf-worker` / bulk_evaluation queue)
so scheduled ledger backfills, settlement reconciliation, and batch PDF/reporting jobs run cleanly.
"""

import os
import asyncio
from typing import Any, Dict

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.prod")
try:
    import django
    from django.apps import apps as _django_apps
    if not _django_apps.ready:
        django.setup()
except Exception:
    pass

from workers.high_priority import _build_redis_settings


async def backfill_ledger_task(ctx, allow_closed_adjustment: bool = False) -> Dict[str, Any]:
    from apps.commerce.accounting import backfill_historical_ledger
    return await asyncio.to_thread(
        backfill_historical_ledger,
        allow_closed_adjustment=allow_closed_adjustment,
    )


async def reconcile_pending_payments_task(ctx, min_age_minutes: int = 10) -> Dict[str, Any]:
    from datetime import timedelta
    from django.utils import timezone
    from apps.commerce.models import Payment
    from apps.commerce.services import BKashPaymentGateway, OrderFulfillmentService

    cutoff = timezone.now() - timedelta(minutes=max(1, int(min_age_minutes)))
    stale = Payment.objects.filter(
        gateway="bkash",
        status__in=["INITIATED", "PENDING"],
        created_at__lte=cutoff,
        payment_id__isnull=False,
    )[:50]
    recovered = 0
    for pay in stale:
        try:
            gw_res = BKashPaymentGateway.query_payment(pay.payment_id)
            if str(gw_res.get("transactionStatus", "")).lower() == "completed" and gw_res.get("trxID"):
                OrderFulfillmentService.fulfill_order(pay, gw_res["trxID"], gw_res, allow_recovery=True)
                recovered += 1
        except Exception:
            continue
    return {"checked": len(list(stale)), "recovered": recovered}


class BulkWorkerSettings:
    functions = [
        backfill_ledger_task,
        reconcile_pending_payments_task,
    ]
    redis_settings = _build_redis_settings()
    queue_name = "bulk_evaluation"
    max_jobs = 4
    job_timeout = 300
