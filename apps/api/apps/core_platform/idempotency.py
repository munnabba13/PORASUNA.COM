# -*- coding: utf-8 -*-
import hashlib
import json
from typing import Any, Dict, Optional, Tuple
from django.core.cache import caches

class IdempotencyManager:
    """
    Manages Idempotency-Key caching and validation to prevent duplicate mutations.
    """
    def __init__(self, cache_alias: str = "default", ttl_seconds: int = 86400):
        self.cache_alias = cache_alias
        self.ttl_seconds = ttl_seconds

    @property
    def cache(self):
        try:
            return caches[self.cache_alias]
        except Exception:
            return caches["default"]

    def compute_payload_hash(self, path: str, method: str, body: bytes) -> str:
        h = hashlib.sha256()
        h.update(method.upper().encode("utf-8"))
        h.update(b":")
        h.update(path.encode("utf-8"))
        h.update(b":")
        h.update(body or b"")
        return h.hexdigest()

    def _get_cache_key(self, idempotency_key: str, user_scope: Optional[str] = "anon") -> str:
        clean_user = str(user_scope or "anon").strip()
        if len(clean_user) > 36:
            clean_user = hashlib.sha256(clean_user.encode("utf-8")).hexdigest()[:16]
        return f"idempotency:{clean_user}:{idempotency_key}"

    def check_key(self, idempotency_key: str, path: str, method: str, body: bytes, user_scope: Optional[str] = "anon") -> Tuple[str, Optional[Dict[str, Any]]]:
        """
        Returns status:
        - "NEW": Key not seen before; sets atomic transient IN_PROGRESS lock
        - "IN_PROGRESS": Concurrent request is currently executing with this key
        - "HIT": Exact match, return cached response
        - "CONFLICT": Same key, but different payload
        """
        cache_key = self._get_cache_key(idempotency_key, user_scope)
        try:
            record = self.cache.get(cache_key)
            current_hash = self.compute_payload_hash(path, method, body)

            if not record:
                # Atomically claim the key with a 60-second in-progress lock
                in_progress_record = {
                    "hash": current_hash,
                    "status": "IN_PROGRESS"
                }
                added = self.cache.add(cache_key, in_progress_record, timeout=60)
                if not added:
                    # Another concurrent thread just claimed it
                    return "IN_PROGRESS", None
                return "NEW", None

            if record.get("status") == "IN_PROGRESS":
                return "IN_PROGRESS", None

            if record.get("hash") != current_hash:
                return "CONFLICT", None

            return "HIT", record.get("response")
        except Exception:
            return "UNAVAILABLE", None

    def store_response(self, idempotency_key: str, path: str, method: str, body: bytes, response_data: Dict[str, Any], status_code: int = 200, user_scope: Optional[str] = "anon"):
        cache_key = self._get_cache_key(idempotency_key, user_scope)
        record = {
            "hash": self.compute_payload_hash(path, method, body),
            "status": "COMPLETED",
            "response": {
                "status_code": status_code,
                "data": response_data
            }
        }
        try:
            self.cache.set(cache_key, record, timeout=self.ttl_seconds)
        except Exception:
            pass

    def clear_key(self, idempotency_key: str, user_scope: Optional[str] = "anon"):
        """
        Clears transient IN_PROGRESS or failed idempotency lock from cache.
        Allows the client to retry immediately upon 4xx/5xx or unhandled exceptions.
        """
        cache_key = self._get_cache_key(idempotency_key, user_scope)
        try:
            record = self.cache.get(cache_key)
            # Only delete if status is IN_PROGRESS to preserve COMPLETED responses
            if record and record.get("status") == "IN_PROGRESS":
                self.cache.delete(cache_key)
        except Exception:
            try:
                self.cache.delete(cache_key)
            except Exception:
                pass
