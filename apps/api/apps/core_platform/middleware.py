# -*- coding: utf-8 -*-
import json
import uuid
from django.conf import settings
from django.http import JsonResponse, HttpResponse
from django.utils.deprecation import MiddlewareMixin
from apps.core_platform.envelopes import build_error_envelope
from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.rate_limit import RateLimiter
from apps.core_platform.idempotency import IdempotencyManager
from apps.core_platform.network import get_trusted_client_ip

class SimpleCorsMiddleware(MiddlewareMixin):
    """
    Handles Cross-Origin Resource Sharing (CORS) headers for SPA / Next.js clients.
    Strictly enforces explicit CORS_ALLOWED_ORIGINS even when DEBUG=True.
    """
    _ALLOW_HEADERS = (
        "Content-Type, Authorization, X-Request-Id, Idempotency-Key, "
        "X-Device-Fingerprint, X-Device-Name, X-Turnstile-Token, X-Admin-Preview, Accept, Origin, X-Requested-With, Range"
    )

    @staticmethod
    def _is_origin_allowed(origin: str, allowed: list) -> bool:
        if not origin:
            return False
        if origin in allowed:
            return True
        if getattr(settings, "CORS_ALLOW_ALL_ORIGINS", False):
            return True
        return "*" in allowed

    def process_request(self, request):
        if request.method == "OPTIONS":
            response = HttpResponse()
            origin = request.headers.get("Origin")
            allowed = getattr(settings, "CORS_ALLOWED_ORIGINS", [])
            if self._is_origin_allowed(origin, allowed):
                if origin in allowed:
                    response["Access-Control-Allow-Origin"] = origin
                    response["Access-Control-Allow-Credentials"] = "true"
                else:
                    response["Access-Control-Allow-Origin"] = origin if getattr(settings, "CORS_ALLOW_CREDENTIALS", True) else "*"
                    if getattr(settings, "CORS_ALLOW_CREDENTIALS", True):
                        response["Access-Control-Allow-Credentials"] = "true"
                response["Vary"] = "Origin"
                response["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
                req_headers = request.headers.get("Access-Control-Request-Headers")
                response["Access-Control-Allow-Headers"] = req_headers or self._ALLOW_HEADERS
                response["Access-Control-Max-Age"] = "86400"
            return response

    def process_response(self, request, response):
        origin = request.headers.get("Origin")
        allowed = getattr(settings, "CORS_ALLOWED_ORIGINS", [])
        if self._is_origin_allowed(origin, allowed):
            if origin in allowed or getattr(settings, "CORS_ALLOW_CREDENTIALS", True):
                response["Access-Control-Allow-Origin"] = origin
                response["Access-Control-Allow-Credentials"] = "true"
            else:
                response["Access-Control-Allow-Origin"] = "*"
            response["Vary"] = "Origin"
            response["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
            req_headers = request.headers.get("Access-Control-Request-Headers")
            response["Access-Control-Allow-Headers"] = req_headers or self._ALLOW_HEADERS
            response["Access-Control-Expose-Headers"] = "Content-Range, Accept-Ranges, Content-Length, Content-Disposition"
        return response

class RequestIdMiddleware(MiddlewareMixin):
    """
    Assigns or preserves a unique X-Request-Id header for every request.
    """
    def process_request(self, request):
        req_id = request.headers.get("X-Request-Id")
        if not req_id:
            req_id = f"req_{uuid.uuid4().hex[:24]}"
        request.id = req_id

    def process_response(self, request, response):
        req_id = getattr(request, "id", None)
        if req_id:
            response["X-Request-Id"] = req_id
        return response


class DualAuthMiddleware(MiddlewareMixin):
    """
    Extracts authentication credentials from Cookie or Bearer header.
    """
    def process_request(self, request):
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            request.auth_token = auth_header[7:].strip()
            request.auth_type = "Bearer"
        else:
            cookie_token = request.COOKIES.get("porasuna_session") or request.COOKIES.get("access_token")
            if cookie_token:
                request.auth_token = cookie_token
                request.auth_type = "Cookie"
            else:
                request.auth_token = None
                request.auth_type = None

class DeviceFingerprintMiddleware(MiddlewareMixin):
    """
    Extracts and stores device fingerprint on request.
    """
    def process_request(self, request):
        fp = request.headers.get("X-Device-Fingerprint") or request.COOKIES.get("device_fingerprint")
        request.device_fingerprint = fp

class RateLimiterMiddleware(MiddlewareMixin):
    """
    Rate limits clients based on IP and tier.
    """
    limiter = RateLimiter()

    def process_request(self, request):
        if request.path_info.startswith(("/static/", "/media/", "/api/v1/health", "/api/v1/ready")):
            return None

        client_ip = get_trusted_client_ip(request)
        path_norm = request.path_info.rstrip("/")
        tier = "public"
        rl_subject = client_ip
        raw_auth_token = getattr(request, "auth_token", None)
        if raw_auth_token:
            from apps.core_platform.tokens import verify_token
            payload = verify_token(raw_auth_token, expected_type="access")
            if payload:
                tier = "student"
                sub = str(payload.get("sub") or "").strip()
                if sub:
                    # Scope authenticated limits by user ID to prevent Bangladesh mobile CGNAT collisions.
                    rl_subject = f"user:{sub}"
        elif getattr(request, "user", None) and getattr(request.user, "is_authenticated", False):
            tier = "student"
            rl_subject = f"user:{request.user.pk}"

        is_sensitive_endpoint = (
            path_norm == "/api/v1/coupons/apply"
            or path_norm.startswith("/api/v1/checkout")
            or path_norm.startswith("/api/v1/pay/req/")
            or (path_norm.startswith("/api/v1/admin/manual-payments/") and path_norm.endswith("/qr"))
            or (path_norm.startswith("/api/v1/admin/ebooks/") and "/upload" in path_norm)
        )
        if request.method == "POST" and path_norm == "/api/v1/coupons/apply":
            max_req, win_sec, rl_key = 15, 60, f"{rl_subject}:coupon_apply"
        elif request.method == "POST" and (path_norm.startswith("/api/v1/checkout") or path_norm.startswith("/api/v1/pay/req/")):
            max_req, win_sec, rl_key = 30, 60, f"{rl_subject}:checkout"
        else:
            limits = self.limiter.DEFAULT_TIERS.get(tier, (120, 60))
            max_req, win_sec, rl_key = limits[0], limits[1], f"{rl_subject}:{tier}"

        allowed, remaining, retry_after = self.limiter.is_allowed(
            rl_key,
            max_requests=max_req,
            window_seconds=win_sec,
            fail_closed=is_sensitive_endpoint,
        )

        if not allowed:
            if retry_after == -1:
                env = build_error_envelope(
                    code="SERVICE_UNAVAILABLE",
                    message="নিরাপত্তা যাচাই সাময়িকভাবে অনুপলব্ধ। অনুগ্রহ করে একটু পরে চেষ্টা করুন।",
                    request=request,
                )
                return JsonResponse(env, status=503)
            env = build_error_envelope(
                code="RATE_LIMIT_EXCEEDED",
                message="অনেক বেশি অনুরোধ করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
                details={"retry_after_seconds": retry_after},
                request=request
            )
            res = JsonResponse(env, status=429)
            res["Retry-After"] = str(retry_after)
            return res

        return None

class IdempotencyMiddleware(MiddlewareMixin):
    """
    Enforces idempotency on mutating operations (POST, PATCH, DELETE).
    """
    manager = IdempotencyManager()
    MUTATING_METHODS = ("POST", "PATCH", "DELETE")

    @staticmethod
    def _resolve_user_scope(request) -> str:
        user = getattr(request, "user", None)
        if user and getattr(user, "is_authenticated", False) and getattr(user, "id", None):
            return str(user.id)
        token = getattr(request, "auth_token", None)
        if token:
            try:
                from apps.core_platform.tokens import verify_token
                payload = verify_token(token)
                if payload and payload.get("sub"):
                    return str(payload["sub"])
            except Exception:
                pass
        return "anon"

    def process_request(self, request):
        if request.method not in self.MUTATING_METHODS:
            return None

        path_norm = request.path_info.rstrip("/")
        key = request.headers.get("Idempotency-Key")
        if not key:
            # Specific mutating financial routes requiring Idempotency-Key per api-spec.md §1.5
            requires_idempotency = (
                path_norm == "/api/v1/orders" or
                request.path_info.startswith("/api/v1/orders/checkout") or
                path_norm == "/api/v1/coupons/apply" or
                request.path_info.startswith("/api/v1/pay/req/") or
                (request.path_info.startswith("/api/v1/checkout") and not path_norm.endswith("/callback")) or
                request.path_info.startswith("/api/v1/payments/create-intent") or
                request.path_info.startswith("/api/v1/payments/manual-trx") or
                (request.path_info.startswith("/api/v1/orders/") and "/installments/" in request.path_info and path_norm.endswith("/pay")) or
                (request.path_info.startswith("/api/v1/exams/") and path_norm.endswith("/submit")) or
                request.path_info.startswith("/api/v1/finance/vouchers/") or
                request.path_info.startswith("/api/v1/finance/refunds/") or
                request.path_info.startswith("/api/v1/instructor/payouts/") or
                request.path_info.startswith("/api/v1/affiliates/payouts/") or
                request.path_info.startswith("/api/v1/affiliates/me/payouts/") or
                path_norm == "/api/v1/admin/refunds" or
                (request.path_info.startswith("/api/v1/admin/refunds/") and path_norm.endswith("/approve")) or
                (request.path_info.startswith("/api/v1/admin/orders/") and path_norm.endswith("/refund")) or
                path_norm == "/api/v1/admin/payouts/settle"
            )
            if requires_idempotency:
                env = build_error_envelope(
                    code="IDEMPOTENCY_KEY_REQUIRED",
                    message="আর্থিক ও স্পর্শকাতর মিউটেশনে Idempotency-Key হেডার আবশ্যক।",
                    request=request
                )
                return JsonResponse(env, status=400)
            return None

        user_scope = self._resolve_user_scope(request)

        status, cached = self.manager.check_key(key, request.path_info, request.method, request.body, user_scope=user_scope)
        if status == "UNAVAILABLE":
            env = build_error_envelope(
                code="IDEMPOTENCY_BACKEND_UNAVAILABLE",
                message="পেমেন্ট সুরক্ষা সেবা সাময়িকভাবে অনুপলব্ধ। কিছুক্ষণ পর আবার চেষ্টা করুন।",
                request=request
            )
            return JsonResponse(env, status=503)
        if status == "IN_PROGRESS":
            env = build_error_envelope(
                code="IDEMPOTENCY_IN_PROGRESS",
                message="একই Idempotency-Key বিশিষ্ট পূর্ববর্তী অনুরোধটি বর্তমানে প্রক্রিয়াকরণাধীন রয়েছে। অনুগ্রহ করে অপেক্ষা করুন।",
                request=request
            )
            return JsonResponse(env, status=409)

        if status == "CONFLICT":
            env = build_error_envelope(
                code="IDEMPOTENCY_CONFLICT",
                message="একই Idempotency-Key ভিন্ন পে-লোড সহ পাঠানো হয়েছে।",
                request=request
            )
            return JsonResponse(env, status=409)

        if status == "HIT" and cached:
            res = JsonResponse(cached["data"], status=cached["status_code"], safe=False)
            res["X-Cache"] = "HIT"
            res["Idempotent-Replay"] = "true"
            return res

        request._idempotency_key = key
        request._idempotency_user_scope = user_scope
        return None

    def process_response(self, request, response):
        if getattr(response, "streaming", False):
            return response

        key = getattr(request, "_idempotency_key", None)
        user_scope = getattr(request, "_idempotency_user_scope", "anon")
        if key:
            if 200 <= response.status_code < 300:
                try:
                    data = json.loads(response.content.decode("utf-8"))
                    self.manager.store_response(key, request.path_info, request.method, request.body, data, status_code=response.status_code, user_scope=user_scope)
                except Exception:
                    pass
            else:
                # Bug 31 fix: clear transient IN_PROGRESS lock so user can retry immediately upon 4xx/5xx error
                self.manager.clear_key(key, user_scope=user_scope)
        return response

    def process_exception(self, request, exception):
        # Bug 31 fix: clear transient IN_PROGRESS lock on unhandled view exception
        key = getattr(request, "_idempotency_key", None)
        user_scope = getattr(request, "_idempotency_user_scope", "anon")
        if key:
            self.manager.clear_key(key, user_scope=user_scope)
        return None


class ReferralCookieMiddleware(MiddlewareMixin):
    """
    30-Day Referral Cookie Tracking Middleware.
    Tracks ?ref=CODE query parameters, sets porasuna_ref cookie for 30 days,
    and attaches request.referral_code for downstream checkout consumption.
    """
    def process_request(self, request):
        ref_code = request.GET.get('ref')
        if ref_code:
            code_clean = ref_code.strip()
            request.referral_code = code_clean
            request._set_referral_cookie = code_clean
        else:
            cookie_ref = request.COOKIES.get('porasuna_ref')
            request.referral_code = cookie_ref.strip() if cookie_ref else None
            request._set_referral_cookie = None

    def process_response(self, request, response):
        ref_to_set = getattr(request, '_set_referral_cookie', None)
        if ref_to_set:
            from django.conf import settings as django_settings
            response.set_cookie(
                'porasuna_ref',
                ref_to_set,
                max_age=30 * 86400,  # 30 days
                httponly=True,
                samesite='Lax',
                secure=not getattr(django_settings, 'DEBUG', False),  # Bug B fix: Secure flag for HTTPS production
            )
        return response


class UTMAttributionMiddleware(MiddlewareMixin):
    """
    30-Day Referral & UTM Cookie Tracking Middleware (Phase 6).
    Captures utm_source, utm_medium, utm_campaign, utm_content from query params.
    Persists in signed cookie `porasuna_utm` with 30-day TTL (First-touch / Last-touch attribution policy).
    Attaches request.utm_data for downstream order attribution.
    """
    UTM_PARAMS = ("utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid")

    def process_request(self, request):
        from django.utils import timezone
        from django.core import signing

        now_iso = timezone.now().isoformat()
        existing_utm = {}
        cookie_val = request.COOKIES.get("porasuna_utm")
        if cookie_val:
            try:
                loaded = signing.loads(cookie_val, max_age=30 * 86400)
                if isinstance(loaded, dict):
                    existing_utm = loaded
            except Exception:
                # Reject tampered or unsigned UTM cookies instead of parsing raw JSON
                existing_utm = {}

        incoming = {}
        for param in self.UTM_PARAMS:
            val = request.GET.get(param)
            if val:
                incoming[param] = val.strip()

        # Handle Facebook Click ID (fbclid) and Google Click ID (gclid) auto-attribution
        if "fbclid" in incoming and "utm_source" not in incoming:
            incoming["utm_source"] = "facebook"
            if "utm_medium" not in incoming:
                incoming["utm_medium"] = "cpc"
        if "gclid" in incoming and "utm_source" not in incoming:
            incoming["utm_source"] = "google"
            if "utm_medium" not in incoming:
                incoming["utm_medium"] = "cpc"

        ref = request.GET.get("ref")
        if ref and "utm_source" not in incoming:
            incoming["utm_source"] = ref.strip()

        updated = False
        utm_data = dict(existing_utm)

        if incoming:
            updated = True
            incoming_record = {**incoming, "recorded_at": now_iso}
            # First-touch attribution
            if "first_touch" not in utm_data:
                utm_data["first_touch"] = incoming_record
            # Last-touch attribution
            utm_data["last_touch"] = incoming_record
            for k, v in incoming.items():
                utm_data[k] = v

        request.utm_data = utm_data
        request._set_utm_cookie = utm_data if updated else None

    def process_response(self, request, response):
        from django.core import signing

        utm_to_set = getattr(request, "_set_utm_cookie", None)
        if utm_to_set:
            try:
                signed_val = signing.dumps(utm_to_set)
            except Exception:
                signed_val = json.dumps(utm_to_set)

            response.set_cookie(
                "porasuna_utm",
                signed_val,
                max_age=30 * 86400,  # 30-day TTL
                httponly=False,       # Readable by client pixel if needed
                samesite="Lax",
                secure=not getattr(settings, "DEBUG", False),
            )
        return response

