# -*- coding: utf-8 -*-
"""
apps/core_platform/storage/server_storage.py
Private Server Storage Volume Adapter for PORASUNA Digital E-Book Marketplace.
Stores files under persistent volume with atomic write, secure 0600 permissions,
and chunked 64KB streaming.
"""

import os
import shutil
import time
import uuid
import hashlib
from datetime import datetime
from pathlib import Path
from typing import Iterator, Dict, Any, BinaryIO, Optional, Sequence
from django.conf import settings
from .base import StorageProvider, CHUNK_SIZE


class ServerStorageProvider(StorageProvider):
    """
    Server Local Volume Storage Engine.
    Keeps all e-book files outside public web server roots in a private vault directory.
    Uses date-partitioned UUID paths: vault/{year}/{month}/{uuid}.pdf
    """

    def __init__(self, base_path: str = None):
        if base_path:
            self.base_dir = Path(base_path)
        else:
            # Prefer env EBOOK_STORAGE_PATH or fallback to BASE_DIR / 'data' / 'ebook_storage' / 'vault'
            env_path = os.getenv("EBOOK_STORAGE_PATH")
            if env_path:
                self.base_dir = Path(env_path)
            else:
                self.base_dir = Path(getattr(settings, "BASE_DIR", ".")).resolve() / "data" / "ebook_storage" / "vault"

        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _get_absolute_path(self, relative_path: str) -> Path:
        clean_path = relative_path.lstrip("/\\")
        # Prevent directory traversal attacks using exact path containment
        base_resolved = self.base_dir.resolve()
        resolved = (self.base_dir / clean_path).resolve()
        if not resolved.is_relative_to(base_resolved):
            raise ValueError(f"Path traversal detected: {relative_path}")
        return resolved

    def upload_file(
        self,
        file_obj: BinaryIO,
        filename: str,
        allowed_extensions: Optional[Sequence[str]] = None,
    ) -> Dict[str, Any]:
        """
        Atomically saves file to private vault directory with SHA-256 calculation and 0600 permissions.
        Path format: {year}/{month}/{uuid}.{ext}
        """
        now = datetime.now()
        year_str = now.strftime("%Y")
        month_str = now.strftime("%m")
        file_uuid = uuid.uuid4().hex
        valid_exts = tuple(e.lower() for e in (allowed_extensions or (".pdf", ".epub", ".html", ".htm")))
        ext = valid_exts[0] if valid_exts else ".pdf"
        if "." in filename:
            cand_ext = "." + filename.rsplit(".", 1)[-1].lower()
            if cand_ext in valid_exts:
                ext = cand_ext

        rel_dir = Path(year_str) / month_str
        target_dir = self.base_dir / rel_dir
        target_dir.mkdir(parents=True, exist_ok=True)

        target_filename = f"{file_uuid}{ext}"
        final_rel_path = f"{year_str}/{month_str}/{target_filename}"
        final_abs_path = target_dir / target_filename
        temp_abs_path = target_dir / f".tmp_{file_uuid}{ext}"

        file_obj.seek(0)
        hasher = hashlib.sha256()
        size_bytes = 0

        # Atomic write to temp file
        with open(temp_abs_path, "wb") as f_out:
            while chunk := file_obj.read(CHUNK_SIZE):
                hasher.update(chunk)
                f_out.write(chunk)
                size_bytes += len(chunk)

        # Set secure 0600 file permissions on POSIX systems
        try:
            os.chmod(temp_abs_path, 0o600)
        except Exception:
            pass  # On Windows, os.chmod only handles readonly flag

        # Atomic rename
        shutil.move(str(temp_abs_path), str(final_abs_path))

        sha256 = hasher.hexdigest()

        return {
            "storage_file_id": final_rel_path,
            "size_bytes": size_bytes,
            "sha256": sha256,
        }

    def download_stream(self, file_id: str) -> Iterator[bytes]:
        """
        Streams file in 64KB chunks directly from disk.
        """
        abs_path = self._get_absolute_path(file_id)
        if not abs_path.exists() or not abs_path.is_file():
            # Check if file_id is stored with /data/ebook_storage/vault/ prefix (validated against base_dir)
            if "vault" in file_id:
                clean_rel = file_id.split("vault", 1)[-1].lstrip("/\\")
                alt_path = self._get_absolute_path(clean_rel)
                if alt_path.exists() and alt_path.is_file():
                    abs_path = alt_path
                else:
                    raise FileNotFoundError(f"Storage file not found: {file_id}")
            else:
                raise FileNotFoundError(f"Storage file not found: {file_id}")

        with open(abs_path, "rb") as f:
            while chunk := f.read(CHUNK_SIZE):
                yield chunk

    def read_file_bytes(self, file_id: str) -> bytes:
        abs_path = self._get_absolute_path(file_id)
        if not abs_path.exists() or not abs_path.is_file():
            raise FileNotFoundError(f"Storage file not found: {file_id}")
        with open(abs_path, "rb") as f:
            return f.read()

    def delete_file(self, file_id: str) -> bool:
        try:
            abs_path = self._get_absolute_path(file_id)
            if abs_path.exists() and abs_path.is_file():
                abs_path.unlink()
                return True
            return False
        except Exception:
            return False

    def check_health(self) -> Dict[str, Any]:
        start = time.time()
        try:
            # Check write and read permission with a small probe
            probe_file = self.base_dir / f".health_probe_{uuid.uuid4().hex}"
            with open(probe_file, "w") as f:
                f.write("probe")
            probe_file.unlink()

            # Disk usage info
            total, used, free = shutil.disk_usage(self.base_dir)
            latency_ms = round((time.time() - start) * 1000, 2)

            return {
                "status": "HEALTHY",
                "latency_ms": latency_ms,
                "details": {
                    "provider": "server_local",
                    "base_path": str(self.base_dir),
                    "total_gb": round(total / (1024**3), 2),
                    "free_gb": round(free / (1024**3), 2),
                }
            }
        except Exception as e:
            latency_ms = round((time.time() - start) * 1000, 2)
            return {
                "status": "DOWN",
                "latency_ms": latency_ms,
                "details": {
                    "provider": "server_local",
                    "error": str(e),
                }
            }
