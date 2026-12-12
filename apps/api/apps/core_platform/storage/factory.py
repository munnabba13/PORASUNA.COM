# -*- coding: utf-8 -*-
"""
apps/core_platform/storage/factory.py
Storage Provider Factory and Singleton Registry.
"""

from typing import Dict
from .base import StorageProvider
from .server_storage import ServerStorageProvider
from .google_drive import GoogleDriveStorageProvider

_STORAGE_SINGLETONS: Dict[str, StorageProvider] = {}


def get_storage_provider(provider_type: str = "server_local") -> StorageProvider:
    """
    Returns the singleton StorageProvider instance for the requested provider type.
    Supported types: 'server_local', 'google_drive'
    """
    normalized_type = (provider_type or "server_local").lower().strip()

    # Map aliases
    if normalized_type in ("server_local", "server_storage", "local"):
        key = "server_local"
    elif normalized_type in ("google_drive", "gdrive", "drive"):
        key = "google_drive"
    else:
        raise ValueError(f"Unsupported storage provider type: '{provider_type}'. Must be 'server_local' or 'google_drive'.")

    if key not in _STORAGE_SINGLETONS:
        if key == "server_local":
            _STORAGE_SINGLETONS[key] = ServerStorageProvider()
        elif key == "google_drive":
            _STORAGE_SINGLETONS[key] = GoogleDriveStorageProvider()

    return _STORAGE_SINGLETONS[key]


def reset_storage_singletons():
    """Utility for testing to reset cached singletons."""
    _STORAGE_SINGLETONS.clear()
