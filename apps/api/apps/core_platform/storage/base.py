# -*- coding: utf-8 -*-
"""
apps/core_platform/storage/base.py
Abstract base class and contract for PORASUNA Dual Storage Engine.
"""

from abc import ABC, abstractmethod
from typing import Iterator, Dict, Any, BinaryIO

CHUNK_SIZE = 64 * 1024  # 64 KB chunks for secure byte streaming


class StorageProvider(ABC):
    """
    Abstract interface for e-book persistent storage providers.
    All storage engines (Server Local Storage, Google Drive API v3) must implement this interface.
    """

    @abstractmethod
    def upload_file(self, file_obj: BinaryIO, filename: str) -> Dict[str, Any]:
        """
        Uploads a file object to the storage backend.
        Returns a dict with:
            - storage_file_id: str (Drive file ID or server relative path)
            - size_bytes: int (exact size in bytes)
            - sha256: str (64-char hex digest)
        """
        pass

    @abstractmethod
    def download_stream(self, file_id: str) -> Iterator[bytes]:
        """
        Yields bytes of the requested file in 64KB chunks.
        Never loads entire file into memory at once.
        Raises FileNotFoundError if file is absent or inaccessible.
        """
        pass

    @abstractmethod
    def delete_file(self, file_id: str) -> bool:
        """
        Deletes or archives the target file from the backend storage.
        Returns True if successful, False otherwise.
        """
        pass

    @abstractmethod
    def check_health(self) -> Dict[str, Any]:
        """
        Tests connectivity, permissions and latency to the storage backend.
        Returns a dict with:
            - status: 'HEALTHY' | 'WARNING' | 'DOWN'
            - latency_ms: float
            - details: dict
        """
        pass
