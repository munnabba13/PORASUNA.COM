# -*- coding: utf-8 -*-
"""
Dedicated Django test settings referenced by CI/CD (.github/workflows/ci.yml)
and local automated test runners.
"""
import os
from .base import *

DEBUG = False
TESTING = True

SECRET_KEY = os.getenv(
    "SECRET_KEY",
    "porasuna-ci-test-secret-key-minimum-50-characters-for-tests-2026",
)

# Deterministic local SQLite database during automated tests unless overridden
if os.getenv("USE_SQLITE", "True").lower() in ("true", "1") or os.getenv("DB_ENGINE", "").endswith("sqlite3"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

# Deterministic in-memory cache so CI does not require a live Redis daemon
if os.getenv("USE_LOCMEM_CACHE", "True").lower() in ("true", "1"):
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "porasuna-test-cache",
        },
        "exam": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "porasuna-test-exam",
        },
    }

EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
SMS_PROVIDER = "console"
SECURE_SSL_REDIRECT = False
