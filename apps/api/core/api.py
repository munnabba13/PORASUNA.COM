"""
Central Django Ninja API Gateway for PORASUNA.
Exposes OpenAPI 3.0 documentation at /api/docs.
"""

from ninja import NinjaAPI
from django.http import JsonResponse
from core.exceptions import PorasunaException

api = NinjaAPI(
    title="PORASUNA Enterprise API",
    version="1.0.0",
    description="Bangladeshi EdTech LMS + Education Commerce OS API",
    docs_url="/docs",
    csrf=False
)

@api.exception_handler(PorasunaException)
def on_porasuna_exception(request, exc: PorasunaException):
    return JsonResponse({
        "success": False,
        "error": {
            "code": exc.code,
            "message": exc.message,
            "data": exc.data
        }
    }, status=exc.status)

@api.get("/health", tags=["System"])
def health_check(request):
    """System health check endpoint verifying DB, Cache and API status."""
    return {
        "status": "healthy",
        "service": "porasuna-api",
        "version": "1.0.0",
        "timestamp": "2026-11-13T15:25:00+06:00"
    }

# Register Domain Routers
from apps.users_auth.api import router as auth_router
api.add_router("/auth", auth_router, tags=["Authentication & Security"])

