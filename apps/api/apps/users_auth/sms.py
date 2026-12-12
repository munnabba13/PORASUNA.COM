# -*- coding: utf-8 -*-
"""
apps/users_auth/sms.py
Pluggable SMS Gateway Engine for PORASUNA Digital E-Book Marketplace.
Supports:
1. Console / Mock Provider (local dev, test suite)
2. SSL Wireless BD (Push SMS API v3)
3. Greenweb BD (REST API)
"""

import os
import sys
import uuid
import json
import logging
import urllib.request
import urllib.parse
from abc import ABC, abstractmethod
from typing import Dict, Any, Optional
from django.conf import settings

logger = logging.getLogger(__name__)


class BaseSMSProvider(ABC):
    @abstractmethod
    def send_sms(self, phone: str, message: str) -> Dict[str, Any]:
        """
        Sends SMS to recipient phone number (+8801XXXXXXXXX).
        Returns dict with status, provider, and response details.
        """
        pass


class ConsoleSMSProvider(BaseSMSProvider):
    """
    Mock/Console SMS provider for local testing and automated CI runs.
    Logs SMS text and returns success without incurring gateway costs.
    """
    def send_sms(self, phone: str, message: str) -> Dict[str, Any]:
        logger.info(f"[SMS CONSOLE] To: {phone} | Message: {message}")
        return {
            "success": True,
            "provider": "console",
            "phone": phone,
            "message": message,
            "status": "SENT_SIMULATED",
        }


class SSLWirelessSMSProvider(BaseSMSProvider):
    """
    SSL Wireless Bangladesh Enterprise Push SMS Gateway (API v3).
    API Endpoint: https://smsplus.sslwireless.com/api/v3/send-sms
    """
    API_URL = "https://smsplus.sslwireless.com/api/v3/send-sms"

    def __init__(self):
        self.api_token = getattr(settings, "SSL_SMS_API_TOKEN", os.getenv("SSL_SMS_API_TOKEN", ""))
        self.sid = getattr(settings, "SSL_SMS_SID", os.getenv("SSL_SMS_SID", ""))
        self.domain = getattr(settings, "SSL_SMS_DOMAIN", os.getenv("SSL_SMS_DOMAIN", "https://smsplus.sslwireless.com"))

    def send_sms(self, phone: str, message: str) -> Dict[str, Any]:
        if not self.api_token or not self.sid:
            logger.error("SSL Wireless credentials missing; failing closed so fallback/error handling triggers.")
            return {
                "success": False,
                "provider": "ssl_wireless",
                "phone": phone,
                "status": "SMS_NOT_CONFIGURED",
                "error": "SSL Wireless SMS গেটওয়ে ক্রেডেনশিয়াল কনফিগার করা নেই।",
            }

        # Normalize phone: 8801XXXXXXXXX without +
        clean_msisdn = phone.replace("+", "").strip()

        payload = {
            "api_token": self.api_token,
            "sid": self.sid,
            "msisdn": clean_msisdn,
            "sms": message,
            "csms_id": f"porasuna_{uuid.uuid4().hex[:16]}"
        }

        try:
            req_data = json.dumps(payload).encode("utf-8")
            req = urllib.request.Request(
                self.API_URL,
                data=req_data,
                headers={"Content-Type": "application/json", "Accept": "application/json"},
                method="POST"
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                resp_json = json.loads(resp.read().decode("utf-8"))
                status = resp_json.get("status", "").upper()
                return {
                    "success": status == "SUCCESS",
                    "provider": "ssl_wireless",
                    "phone": phone,
                    "response": resp_json,
                }
        except Exception as err:
            logger.error(f"SSL Wireless SMS dispatch failed: {err}")
            return {
                "success": False,
                "provider": "ssl_wireless",
                "phone": phone,
                "error": str(err),
            }


class GreenwebSMSProvider(BaseSMSProvider):
    """
    Greenweb BD SMS Gateway.
    API Endpoint: https://api.greenweb.com.bd/api.php
    """
    API_URL = "https://api.greenweb.com.bd/api.php"

    def __init__(self):
        self.token = getattr(settings, "GREENWEB_SMS_TOKEN", os.getenv("GREENWEB_SMS_TOKEN", ""))

    def send_sms(self, phone: str, message: str) -> Dict[str, Any]:
        if not self.token:
            logger.error("Greenweb SMS token missing; failing closed so fallback/error handling triggers.")
            return {
                "success": False,
                "provider": "greenweb",
                "phone": phone,
                "status": "SMS_NOT_CONFIGURED",
                "error": "Greenweb SMS গেটওয়ে টোকেন কনফিগার করা নেই।",
            }

        clean_to = phone.replace("+", "").strip()
        data = urllib.parse.urlencode({
            "token": self.token,
            "to": clean_to,
            "message": message,
            "json": ""
        }).encode("utf-8")

        try:
            req = urllib.request.Request(self.API_URL, data=data, method="POST")
            with urllib.request.urlopen(req, timeout=10) as resp:
                raw = resp.read().decode("utf-8")
                try:
                    resp_json = json.loads(raw)
                    success = "Ok" in str(resp_json) or "SUCCESS" in str(resp_json).upper()
                except Exception:
                    resp_json = {"raw": raw}
                    success = "Ok" in raw
                return {
                    "success": success,
                    "provider": "greenweb",
                    "phone": phone,
                    "response": resp_json,
                }
        except Exception as err:
            logger.error(f"Greenweb SMS dispatch failed: {err}")
            return {
                "success": False,
                "provider": "greenweb",
                "phone": phone,
                "error": str(err),
            }


def get_sms_provider() -> BaseSMSProvider:
    """
    Factory function returning the active SMS Provider based on environment configuration.
    Strictly forces ConsoleSMSProvider during automated tests to avoid network calls.
    """
    is_test = (
        "test" in sys.argv
        or getattr(settings, "TESTING", False)
        or getattr(settings, "DEBUG", False)
    )
    if is_test:
        return ConsoleSMSProvider()

    provider_name = getattr(settings, "SMS_PROVIDER", os.getenv("SMS_PROVIDER", "console")).lower().strip()
    if provider_name == "ssl_wireless":
        return SSLWirelessSMSProvider()
    elif provider_name == "greenweb":
        return GreenwebSMSProvider()
    return ConsoleSMSProvider()


_BENGALI_SMS_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def send_otp_sms(
    phone: str,
    code: str,
    purpose: str = "লগইন",
    expiry_seconds: Optional[int] = None,
) -> Dict[str, Any]:
    """
    High-level helper to format and send OTP SMS in Bengali.
    """
    expiry_mins = max(1, (int(expiry_seconds) + 59) // 60) if expiry_seconds is not None else 3
    bn_mins = str(expiry_mins).translate(_BENGALI_SMS_DIGITS)
    message = f"পড়াশুনা.com (Porasuna.com): আপনার {purpose} ভেরিফিকেশন ওটিপি কোড হলো {code}। কোডটি {bn_mins} মিনিট কার্যকর থাকবে। কারো সাথে শেয়ার করবেন না।"
    provider = get_sms_provider()
    return provider.send_sms(phone, message)
