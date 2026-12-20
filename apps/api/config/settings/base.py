# -*- coding: utf-8 -*-
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Load environment variables
load_dotenv(BASE_DIR.parent.parent / '.env')
load_dotenv(BASE_DIR / '.env')

SECRET_KEY = os.getenv('SECRET_KEY', 'porasuna-foundation-phase0-secret-key-change-in-production')
DEBUG = os.getenv('DJANGO_DEBUG', 'True').lower() in ('true', '1', 'yes')

ALLOWED_HOSTS = [h.strip() for h in os.getenv('ALLOWED_HOSTS', 'localhost,127.0.0.1,testserver,api.porasuna.com,porasuna.com').split(',') if h.strip()]
TRUSTED_PROXY_IPS = [
    ip.strip() for ip in os.getenv('TRUSTED_PROXY_IPS', '127.0.0.1,::1').split(',') if ip.strip()
]
TURNSTILE_SITE_KEY = os.getenv('TURNSTILE_SITE_KEY', '')
TURNSTILE_SECRET_KEY = os.getenv('TURNSTILE_SECRET_KEY', '')

# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Core & Modular Applications
    'apps.core_platform',
    'apps.users_auth',
    'apps.ebooks',
    'apps.commerce',
    'apps.marketing',
]

MIDDLEWARE = [
    'apps.core_platform.middleware.SimpleCorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'apps.core_platform.middleware.RequestIdMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'apps.core_platform.middleware.DualAuthMiddleware',
    'apps.core_platform.middleware.DeviceFingerprintMiddleware',
    'apps.core_platform.middleware.RateLimiterMiddleware',
    'apps.core_platform.middleware.IdempotencyMiddleware',
    'apps.core_platform.middleware.ReferralCookieMiddleware',
    'apps.core_platform.middleware.UTMAttributionMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'
ASGI_APPLICATION = 'config.asgi.application'

# Database Configuration (PostgreSQL 16 via PgBouncer Pool)
# CONN_MAX_AGE must strictly be 0 for PgBouncer transaction pooling mode
DB_ENGINE = os.getenv('DB_ENGINE', 'django.db.backends.postgresql')
DB_NAME = os.getenv('DB_NAME', 'porasuna_db')
DB_USER = os.getenv('DB_USER', 'porasuna_user')
DB_PASSWORD = os.getenv('DB_PASSWORD', 'porasuna_secure_pass')
DB_HOST = os.getenv('DB_HOST', '127.0.0.1')
DB_PORT = os.getenv('DB_PORT', '6432')

DATABASES = {
    'default': {
        'ENGINE': DB_ENGINE,
        'NAME': DB_NAME,
        'USER': DB_USER,
        'PASSWORD': DB_PASSWORD,
        'HOST': DB_HOST,
        'PORT': DB_PORT,
        'CONN_MAX_AGE': 0,  # Mandatory for PgBouncer transaction pooling
    }
}

# Password validation & Argon2id Hash
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator', 'OPTIONS': {'min_length': 8}},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

PASSWORD_HASHERS = [
    'django.contrib.auth.hashers.Argon2PasswordHasher',
    'django.contrib.auth.hashers.PBKDF2PasswordHasher',
]

# Custom User Model
AUTH_USER_MODEL = 'users_auth.User'

# Internationalization
LANGUAGE_CODE = 'bn-bd'
TIME_ZONE = 'Asia/Dhaka'
USE_I18N = True
USE_TZ = True

# Static files
STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Redis Cache
_REDIS_RAW_URL = os.getenv('REDIS_URL_CACHE', 'redis://127.0.0.1:6379/0')
_REDIS_PASSWORD = os.getenv('REDIS_PASSWORD', '').strip()
if _REDIS_PASSWORD and '@' not in _REDIS_RAW_URL and _REDIS_RAW_URL.startswith('redis://'):
    from urllib.parse import quote as _url_quote
    REDIS_URL_CACHE = _REDIS_RAW_URL.replace('redis://', f"redis://:{_url_quote(_REDIS_PASSWORD, safe='')}@", 1)
else:
    REDIS_URL_CACHE = _REDIS_RAW_URL

CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.redis.RedisCache',
        'LOCATION': REDIS_URL_CACHE,
    }
}

CORS_ALLOWED_ORIGINS = [
    origin.strip() for origin in os.getenv(
        'CORS_ALLOWED_ORIGINS',
        'http://localhost:3000,http://127.0.0.1:3000,https://porasuna.com'
    ).split(',') if origin.strip()
]
CORS_ALLOW_CREDENTIALS = True

CSRF_TRUSTED_ORIGINS = [
    origin.strip() for origin in os.getenv(
        'CSRF_TRUSTED_ORIGINS',
        'http://localhost:3000,http://127.0.0.1:3000,https://porasuna.com,https://www.porasuna.com'
    ).split(',') if origin.strip()
]

# bKash Tokenized Checkout v1.2.0 Gateway Configuration
_IS_PROD_ENV = (os.getenv('DJANGO_ENV') or os.getenv('ENVIRONMENT') or '').strip().lower() == 'production'
BKASH_APP_KEY = os.getenv('BKASH_APP_KEY', 'sandbox_app_key_porasuna')
BKASH_APP_SECRET = os.getenv('BKASH_APP_SECRET', 'sandbox_app_secret_porasuna')
BKASH_USERNAME = os.getenv('BKASH_USERNAME', 'sandbox_username_porasuna')
BKASH_PASSWORD = os.getenv('BKASH_PASSWORD', 'sandbox_password_porasuna')
BKASH_BASE_URL = os.getenv('BKASH_BASE_URL', 'https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout')
BKASH_CALLBACK_URL = os.getenv('BKASH_CALLBACK_URL', 'http://localhost:3000/pay/callback')
BKASH_WEBHOOK_SECRET = os.getenv('BKASH_WEBHOOK_SECRET', '')
BKASH_SIMULATED = os.getenv('BKASH_SIMULATED', 'False' if _IS_PROD_ENV else 'True').lower() in ('true', '1', 'yes')
PAYMENT_CALLBACK_ALLOWED_ORIGINS = [
    origin.strip() for origin in os.getenv(
        'PAYMENT_CALLBACK_ALLOWED_ORIGINS',
        'http://localhost:3000,http://127.0.0.1:3000,https://porasuna.com,https://www.porasuna.com'
    ).split(',') if origin.strip()
]

# Meta CAPI & Google Analytics 4 Settings
META_PIXEL_ID = os.getenv('META_PIXEL_ID', '123456789012345')
META_CAPI_ACCESS_TOKEN = os.getenv('META_ACCESS_TOKEN', os.getenv('META_CAPI_ACCESS_TOKEN', 'mock_meta_capi_token'))
GA4_MEASUREMENT_ID = os.getenv('GA4_MEASUREMENT_ID', 'G-MOCK12345')
GA4_API_SECRET = os.getenv('GA4_API_SECRET', 'mock_api_secret')

# SMS Gateway Provider (SSL Wireless / Greenweb BD)
SMS_PROVIDER = os.getenv('SMS_PROVIDER', 'console')
SSL_SMS_API_TOKEN = os.getenv('SSL_SMS_API_TOKEN', '')
SSL_SMS_SID = os.getenv('SSL_SMS_SID', '')
SSL_SMS_DOMAIN = os.getenv('SSL_SMS_DOMAIN', 'https://smsplus.sslwireless.com')
GREENWEB_SMS_TOKEN = os.getenv('GREENWEB_SMS_TOKEN', '')

# Android SMS Listener Webhook (Auto-Verify Manual bKash / Nagad Payments)
SMS_WEBHOOK_SECRET = os.getenv('SMS_WEBHOOK_SECRET', '')
SMS_AUTO_VERIFY_ENABLED = os.getenv('SMS_AUTO_VERIFY_ENABLED', 'True').lower() in ('true', '1', 'yes')
SMS_MATCH_REQUIRE_SENDER_PHONE = os.getenv('SMS_MATCH_REQUIRE_SENDER_PHONE', 'False').lower() in ('true', '1', 'yes')

# Email / SMTP Configuration for Live OTP Delivery
EMAIL_HOST = os.getenv('EMAIL_HOST', '')
EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '')
EMAIL_USE_TLS = os.getenv('EMAIL_USE_TLS', 'True').lower() in ('true', '1', 'yes')
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL', EMAIL_HOST_USER or 'no-reply@porasuna.com')
if EMAIL_HOST and EMAIL_HOST != 'localhost':
    EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
else:
    EMAIL_BACKEND = os.getenv('EMAIL_BACKEND', 'django.core.mail.backends.console.EmailBackend')

# App Distribution (Direct Android APK Storage & iOS PWA Config)
APP_APK_MAX_UPLOAD_MB = max(10, min(500, int(os.getenv('APP_APK_MAX_UPLOAD_MB', '200'))))
APP_RELEASES_STORAGE_PATH = os.getenv(
    'APP_RELEASES_STORAGE_PATH',
    str(BASE_DIR / 'data' / 'app_releases'),
)


