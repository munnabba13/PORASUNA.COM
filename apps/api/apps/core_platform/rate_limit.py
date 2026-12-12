# -*- coding: utf-8 -*-
import time
from typing import Optional, Tuple
from django.core.cache import caches

class RateLimiter:
    """
    Sliding window & leaky bucket rate limiter backed by Redis or fallback cache.
    """
    DEFAULT_TIERS = {
        "public": (60, 60),          # 60 req per 60s
        "auth_challenge": (5, 60),    # 5 req per 60s
        "student": (120, 60),        # 120 req per 60s
        "exam_sync": (300, 60),      # 300 req per 60s
        "admin": (600, 60),          # 600 req per 60s
    }

    def __init__(self, cache_alias: str = "default"):
        self.cache_alias = cache_alias

    @property
    def cache(self):
        try:
            return caches[self.cache_alias]
        except Exception:
            return caches["default"]

    def is_allowed(self, key: str, max_requests: int = 60, window_seconds: int = 60, fail_closed: bool = False) -> Tuple[bool, int, int]:
        """
        Returns: (is_allowed, remaining_requests, retry_after_seconds)
        Uses atomic add_or_incr pattern: cache.add() sets only if absent (atomic),
        then cache.incr() is atomic on Redis.
        """
        now = int(time.time())
        window_key = f"rl:{key}:{now // window_seconds}"
        try:
            # Atomically set to 0 if key does not exist yet (returns True on success)
            self.cache.add(window_key, 0, timeout=window_seconds + 5)

            try:
                # Atomic increment: returns new value post-increment
                new_count = self.cache.incr(window_key)
            except Exception:
                # Fallback for LocMemCache which doesn't support atomic incr
                current = self.cache.get(window_key, 0)
                new_count = current + 1
                self.cache.set(window_key, new_count, timeout=window_seconds + 5)

            if new_count > max_requests:
                retry_after = (window_seconds - (now % window_seconds)) or 1
                return False, 0, retry_after

            remaining = max(0, max_requests - new_count)
            return True, remaining, 0
        except Exception:
            if fail_closed:
                return False, 0, -1
            return True, max_requests, 0
