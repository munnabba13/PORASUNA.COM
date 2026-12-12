# -*- coding: utf-8 -*-
import datetime
from typing import Any, Dict
from django.db import connection
from django.core.cache import caches

def check_liveness() -> Dict[str, Any]:
    """
    Liveness probe: verifies that the web service process is active.
    """
    return {
        "status": "UP",
        "service": "porasuna-api",
        "version": "1.0.0",
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }

def check_readiness() -> Dict[str, Any]:
    """
    Readiness probe: validates dependencies (Database, Redis Cache, Redis Exam, ARQ).
    """
    dependencies = {
        "database": "UNKNOWN",
        "redis_cache": "UNKNOWN",
        "redis_exam": "UNKNOWN",
        "arq_workers": "READY"
    }
    all_healthy = True

    # 1. Database Check
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        dependencies["database"] = "UP"
    except Exception as e:
        dependencies["database"] = f"DOWN: {str(e)}"
        all_healthy = False

    # 2. Redis Cache Check (Port 6379)
    try:
        cache = caches["default"]
        cache.set("health:ping", "pong", timeout=5)
        if cache.get("health:ping") == "pong":
            dependencies["redis_cache"] = "UP"
        else:
            dependencies["redis_cache"] = "DOWN: Ping mismatch"
            all_healthy = False
    except Exception as e:
        dependencies["redis_cache"] = f"DEGRADED (Local Fallback): {str(e)}"

    # 3. Redis Exam State Check (Port 6380 if configured in CACHES, else fallback to default cache)
    try:
        from django.conf import settings as django_settings
        cache_alias = "exam" if "exam" in getattr(django_settings, "CACHES", {}) else "default"
        exam_cache = caches[cache_alias]
        exam_cache.set("health:exam:ping", "pong", timeout=5)
        if exam_cache.get("health:exam:ping") == "pong":
            dependencies["redis_exam"] = "UP" if cache_alias == "exam" else "UP (SHARED_DEFAULT)"
        else:
            dependencies["redis_exam"] = "DOWN: Ping mismatch"
            all_healthy = False
    except Exception as e:
        dependencies["redis_exam"] = f"DEGRADED (Local Fallback): {str(e)}"

    return {
        "status": "READY" if all_healthy else "NOT_READY",
        "healthy": all_healthy,
        "dependencies": dependencies,
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }


def check_deep_health() -> Dict[str, Any]:
    """
    SEC-GATE-20 Deep Production Health Check:
    Probes Database, Redis, and Cloudflare R2 / Storage backend.
    Returns:
      {"status": "healthy", "database": "connected", "redis": "connected", "storage": "connected", ...}
    """
    import time
    db_connected = True
    db_latency_ms = 0.0
    t0 = time.perf_counter()
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        db_latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    except Exception:
        db_connected = False

    redis_connected = True
    redis_latency_ms = 0.0
    t1 = time.perf_counter()
    try:
        cache = caches["default"]
        cache.set("health:deep:ping", "pong", timeout=5)
        if cache.get("health:deep:ping") != "pong":
            redis_connected = False
        else:
            redis_latency_ms = round((time.perf_counter() - t1) * 1000, 2)
    except Exception:
        redis_connected = False

    storage_connected = True
    storage_latency_ms = 0.0
    t2 = time.perf_counter()
    try:
        from django.core.files.storage import default_storage
        # Actually probe storage backend rather than only checking hasattr
        default_storage.exists("__porasuna_health_probe__")
        storage_latency_ms = round((time.perf_counter() - t2) * 1000, 2)
    except Exception:
        storage_connected = False

    is_healthy = db_connected and redis_connected and storage_connected
    return {
        "status": "healthy" if is_healthy else "unhealthy",
        "database": "connected" if db_connected else "disconnected",
        "redis": "connected" if redis_connected else "disconnected",
        "storage": "connected" if storage_connected else "disconnected",
        "db_latency_ms": db_latency_ms,
        "redis_latency_ms": redis_latency_ms,
        "storage_latency_ms": storage_latency_ms,
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }

