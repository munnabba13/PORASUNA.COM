# -*- coding: utf-8 -*-
"""
core_platform/tokens.py
Lightweight, secure cryptographic token management for PORASUNA:
- Access Tokens (Bearer)
- Refresh Tokens
- Single-use Pending Login Tokens (Device Swap Guard)
- Parent Portal Tokens (X-Parent-Token)
- Step-Up Authentication Tokens
- HMAC-Signed CMS Preview Tokens
"""

import os
import sys
import hmac
import hashlib
import time
import base64
import json
import uuid
from django.conf import settings

_INSECURE_SECRET_KEYS = {
    "",
    "porasuna-foundation-phase0-secret-key-change-in-production",
    "porasuna_secure_secret_default_2026",
    "change_this_to_a_cryptographically_secure_random_key_in_production",
}


def _get_secret_key() -> str:
    """Lazily read SECRET_KEY at call-time so the module can be imported before
    Django's settings are fully configured (e.g. during migrations/tests)."""
    key = getattr(settings, 'SECRET_KEY', '') or ''
    is_test_run = "test" in sys.argv or "pytest" in sys.modules or bool(os.getenv("TESTING"))
    if not getattr(settings, 'DEBUG', False) and not is_test_run and (key in _INSECURE_SECRET_KEYS or len(str(key)) < 32):
        raise RuntimeError("SECRET_KEY must be explicitly configured with a secure value (>= 32 characters) when DEBUG=False.")
    return key or 'porasuna_secure_secret_default_2026'


def _base64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode('utf-8').rstrip('=')


def _base64url_decode(s: str) -> bytes:
    padding = '=' * (4 - (len(s) % 4))
    return base64.urlsafe_b64decode(s + padding)


def sign_payload(payload: dict, token_type: str, expires_in: int = 900) -> str:
    """Creates a time-bound cryptographically signed token."""
    now = int(time.time())
    payload = dict(payload)
    if "jti" not in payload:
        payload["jti"] = uuid.uuid4().hex
    payload["typ"] = token_type
    payload["iat"] = now
    payload["exp"] = now + expires_in

    header = {"alg": "HS256", "typ": "JWT"}
    h_bytes = _base64url_encode(json.dumps(header).encode('utf-8'))
    p_bytes = _base64url_encode(json.dumps(payload).encode('utf-8'))
    signing_input = f"{h_bytes}.{p_bytes}"
    sig = hmac.new(_get_secret_key().encode('utf-8'), signing_input.encode('utf-8'), hashlib.sha256).digest()
    s_bytes = _base64url_encode(sig)
    return f"{signing_input}.{s_bytes}"


def verify_token(token: str, expected_type: str = None) -> dict:
    """Verifies HMAC signature and expiration of token."""
    if not token or token.count('.') != 2:
        return None
    try:
        h_bytes, p_bytes, s_bytes = token.split('.')
        signing_input = f"{h_bytes}.{p_bytes}"
        expected_sig = hmac.new(_get_secret_key().encode('utf-8'), signing_input.encode('utf-8'), hashlib.sha256).digest()
        actual_sig = _base64url_decode(s_bytes)

        if not hmac.compare_digest(expected_sig, actual_sig):
            return None

        payload = json.loads(_base64url_decode(p_bytes).decode('utf-8'))
        now = int(time.time())
        if payload.get("exp") and payload["exp"] < now:
            return None

        if expected_type and str(payload.get("typ") or "").lower() != expected_type.lower():
            return None

        return payload
    except Exception:
        return None


def generate_totp_secret() -> str:
    """Generates a random Base32 secret for RFC 6238 TOTP."""
    import secrets
    alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
    return "".join(secrets.choice(alphabet) for _ in range(16))


def generate_current_totp_code(secret: str) -> str:
    """Generates the current 6-digit RFC 6238 TOTP code for a given secret (used in tests/simulations)."""
    import base64
    secret_bytes = base64.b32decode(secret.upper() + "=" * ((8 - len(secret) % 8) % 8))
    current_step = int(time.time()) // 30
    counter_bytes = current_step.to_bytes(8, byteorder='big')
    hmac_hash = hmac.new(secret_bytes, counter_bytes, hashlib.sha1).digest()
    offset = hmac_hash[-1] & 0x0F
    truncated_hash = hmac_hash[offset:offset + 4]
    code_int = int.from_bytes(truncated_hash, byteorder='big') & 0x7FFFFFFF
    return f"{code_int % 1000000:06d}"


def verify_totp_code(secret: str, code: str, window: int = 1) -> bool:
    """Verifies a 6-digit TOTP code against an RFC 6238 secret."""
    if not secret or not code or len(code) != 6 or not code.isdigit():
        return False
    try:
        # Decode base32
        import base64
        secret_bytes = base64.b32decode(secret.upper() + "=" * ((8 - len(secret) % 8) % 8))
        current_step = int(time.time()) // 30

        for step_offset in range(-window, window + 1):
            counter = current_step + step_offset
            counter_bytes = counter.to_bytes(8, byteorder='big')
            hmac_hash = hmac.new(secret_bytes, counter_bytes, hashlib.sha1).digest()
            offset = hmac_hash[-1] & 0x0F
            truncated_hash = hmac_hash[offset:offset + 4]
            code_int = int.from_bytes(truncated_hash, byteorder='big') & 0x7FFFFFFF
            calc_code = f"{code_int % 1000000:06d}"
            if hmac.compare_digest(calc_code, code):
                return True
        return False
    except Exception:
        return False

