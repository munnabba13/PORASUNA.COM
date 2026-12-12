# -*- coding: utf-8 -*-
from ninja import NinjaAPI
from ninja.errors import ValidationError
from django.http import JsonResponse
from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.envelopes import build_error_envelope
from apps.core_platform.api import router as core_router
from apps.users_auth.api import router as auth_router
from apps.ebooks.api import router as ebooks_router
from apps.commerce.api import router as commerce_router
from apps.marketing.api import router as marketing_router

api = NinjaAPI(
    title="PORASUNA E-Book Marketplace API",
    version="1.0.0",
    description="Digital E-Book Marketplace & Secure DRM Reader Platform Gateway",
    docs_url="/docs",
    urls_namespace="api-v1"
)

@api.exception_handler(PorasunaException)
def on_porasuna_exception(request, exc: PorasunaException):
    env = build_error_envelope(
        code=exc.code,
        message=exc.message,
        details=exc.details,
        request=request
    )
    return JsonResponse(env, status=exc.status)

@api.exception_handler(ValidationError)
def on_validation_error(request, exc: ValidationError):
    env = build_error_envelope(
        code="VALIDATION_ERROR",
        message="প্রদত্ত তথ্যের বিন্যাস বা ফিল্ড ভ্যালিডেশন ব্যর্থ হয়েছে।",
        details={"errors": exc.errors},
        request=request
    )
    return JsonResponse(env, status=422)

@api.exception_handler(Exception)
def on_unhandled_exception(request, exc: Exception):
    import traceback
    from django.conf import settings
    traceback.print_exc()
    # CWE-209 Info Disclosure Fix: never leak internal exception details in production
    is_debug = getattr(settings, "DEBUG", False)
    env = build_error_envelope(
        code="INTERNAL_SERVER_ERROR",
        message="সার্ভারে অপ্রত্যাশিত ত্রুটি ঘটেছে। সেন্ট্রাল সেন্ট্রি অ্যালার্ট পাঠানো হয়েছে।",
        details={"error_str": str(exc)} if is_debug else {},
        request=request
    )
    return JsonResponse(env, status=500)

# Register Clean Domain Routers
api.add_router("", core_router, tags=["System Health & Testing"])
api.add_router("", auth_router, tags=["Authentication & Security"])
api.add_router("", ebooks_router, tags=["E-Books & Storefront"])
api.add_router("", commerce_router, tags=["Commerce, Orders & Payments"])
api.add_router("", marketing_router, tags=["Marketing Attribution & Tracking"])
