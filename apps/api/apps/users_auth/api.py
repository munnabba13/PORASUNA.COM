"""
Authentication & Authorization API endpoints for PORASUNA.
Supports Universal Email OR Phone login, 2-device check, and Parent OTP login.
"""

from ninja import Router, Schema
from pydantic import Field
from typing import Optional, List

router = Router()

class LoginRequest(Schema):
    identifier: str = Field(..., description="Email address or E.164 phone number (+880...)")
    password: str = Field(..., min_length=8)
    device_fingerprint: str = Field(..., description="Unique browser/device hardware hash")
    device_name: Optional[str] = "Chrome on Windows"

class DeviceSwapRequest(Schema):
    pending_login_token: str
    target_device_id: str

class ParentLoginRequest(Schema):
    identifier: str = Field(..., description="Parent email or mobile phone")
    otp_code: Optional[str] = None

@router.post("/login", summary="Universal Email/Phone Login with 2-Device Verification")
def login(request, payload: LoginRequest):
    # Implemented in Phase 2
    return {
        "success": True,
        "message": "Auth endpoint ready for Phase 2 implementation",
        "identifier": payload.identifier
    }

@router.post("/device/replace", summary="Replace registered device slot when limit (2) is reached")
def replace_device(request, payload: DeviceSwapRequest):
    return {
        "success": True,
        "message": "Device replace endpoint ready"
    }

