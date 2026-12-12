# -*- coding: utf-8 -*-
import os
from .base import *

from django.core.exceptions import ImproperlyConfigured

DEBUG = False

_INSECURE_SECRET_DEFAULTS = {
    "",
    "porasuna-foundation-phase0-secret-key-change-in-production",
    "porasuna_secure_secret_default_2026",
    "change_this_to_a_cryptographically_secure_random_key_in_production",
}
if not os.getenv("TESTING") and (SECRET_KEY in _INSECURE_SECRET_DEFAULTS or len(str(SECRET_KEY)) < 32):
    raise ImproperlyConfigured("A strong non-default SECRET_KEY (>= 32 characters) must be configured in production.")

# Reverse proxy SSL header (Caddy handles TLS termination at the edge)
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

# Security settings for production behind reverse proxy (Caddy / Cloudflare)
# Internal container-to-container calls and healthchecks use HTTP
SECURE_SSL_REDIRECT = os.getenv('SECURE_SSL_REDIRECT', 'True').lower() in ('true', '1')
SECURE_REDIRECT_EXEMPT = [r'^api/v1/health/?$', r'^api/v1/ready/?$', r'^health/?$']
SESSION_COOKIE_SECURE = os.getenv('SESSION_COOKIE_SECURE', 'True').lower() in ('true', '1')
CSRF_COOKIE_SECURE = os.getenv('CSRF_COOKIE_SECURE', 'True').lower() in ('true', '1')
# SECURE_BROWSER_XSS_FILTER removed — deprecated no-op since Django 4.0;
# XSS protection is handled by Caddy's X-Content-Type-Options & CSP headers.
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'
SECURE_HSTS_SECONDS = int(os.getenv('SECURE_HSTS_SECONDS', '31536000'))
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True

# Ensure PostgreSQL and Redis are strictly required unless in local test
_IS_PRODUCTION = (os.getenv('DJANGO_ENV') or os.getenv('ENVIRONMENT') or '').strip().lower() == 'production'
if _IS_PRODUCTION and not os.getenv('TESTING'):
    assert not os.getenv('USE_SQLITE', 'False').lower() in ('true', '1'), "SQLite forbidden in production"
    if bool(globals().get('BKASH_SIMULATED', True)):
        raise ImproperlyConfigured("BKASH_SIMULATED must be False in production.")
    _sandbox_bkash_vals = {
        "sandbox_app_key_porasuna",
        "sandbox_app_secret_porasuna",
        "sandbox_username_porasuna",
        "sandbox_password_porasuna",
        "sandbox_app_key_demo",
        "sandbox_app_secret_demo",
        "sandbox_user",
        "sandbox_pass",
    }
    if any(
        str(globals().get(k, "")).strip() in _sandbox_bkash_vals
        for k in ("BKASH_APP_KEY", "BKASH_APP_SECRET", "BKASH_USERNAME", "BKASH_PASSWORD")
    ):
        raise ImproperlyConfigured("Sandbox bKash placeholder credentials are forbidden in production.")

