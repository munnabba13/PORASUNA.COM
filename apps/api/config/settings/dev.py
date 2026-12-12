# -*- coding: utf-8 -*-
from .base import *

DEBUG = True

# In dev, allow SQLite fallback if PostgreSQL is not running or requested via USE_SQLITE
if os.getenv('USE_SQLITE', 'True').lower() in ('true', '1') or os.getenv('DB_ENGINE', '').endswith('sqlite3'):
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }

# In dev, allow LocMemCache fallback if Redis server is not running
if os.getenv('USE_LOCMEM_CACHE', 'True').lower() in ('true', '1'):
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'porasuna-dev-cache',
        },
        'exam': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'porasuna-dev-exam',
        }
    }
