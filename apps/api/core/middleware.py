"""
Security & Device Verification Middleware for PORASUNA.
Guarantees per-request device validation independent of resource entitlement cache.
"""

import json
from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin

class DeviceSlotEnforcementMiddleware(MiddlewareMixin):
    """
    Validates that the incoming request's device fingerprint matches an active device slot.
    Excludes public auth routes, healthcheck, and documentation endpoints.
    """
    EXEMPT_PREFIXES = [
        '/api/v1/auth/login',
        '/api/v1/auth/register',
        '/api/v1/auth/device/replace',
        '/api/v1/auth/otp/',
        '/api/v1/health',
        '/api/docs',
        '/api/openapi.json',
        '/admin/',
        '/static/',
        '/media/'
    ]

    def process_request(self, request):
        path = request.path_info
        for prefix in self.EXEMPT_PREFIXES:
            if path.startswith(prefix):
                return None

        # Device verification runs for authenticated student sessions
        user = getattr(request, 'user', None)
        if user and user.is_authenticated and hasattr(user, 'role') and user.role == 'STUDENT':
            fingerprint = request.headers.get('X-Device-Fingerprint') or request.COOKIES.get('device_fingerprint')
            if not fingerprint:
                return JsonResponse({
                    "success": False,
                    "error": {
                        "code": "MISSING_DEVICE_FINGERPRINT",
                        "message": "ডিভাইস আইডেন্টিফায়ার সনাক্ত করা যায়নি।"
                    }
                }, status=400)

            # Lazy import to avoid circular dependency
            from apps.users_auth.models import UserDevice
            is_valid = UserDevice.objects.filter(
                user=user,
                device_fingerprint=fingerprint,
                is_active=True
            ).exists()

            if not is_valid:
                return JsonResponse({
                    "success": False,
                    "error": {
                        "code": "UNREGISTERED_DEVICE",
                        "message": "এই ডিভাইসটি আপনার অ্যাকাউন্টে নিবন্ধিত নয়।"
                    }
                }, status=403)

        return None

