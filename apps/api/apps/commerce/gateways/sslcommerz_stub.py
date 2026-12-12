# -*- coding: utf-8 -*-
"""
apps/commerce/gateways/sslcommerz_stub.py
Extensible multi-currency SSLCommerz/Card gateway adapter ready for pluggable activation
without modifying core checkout routing.
"""

import os
from typing import Any, Dict, Optional

from apps.commerce.gateways.base import (
    GatewayCapabilities,
    GatewayExecutionResult,
    GatewayIntentResult,
    PaymentGatewayAdapter,
)
from apps.core_platform.exceptions import PorasunaException


class SSLCommerzGatewayAdapter(PaymentGatewayAdapter):
    gateway_code = "sslcommerz"
    display_name = "SSLCommerz (Cards, NetBanking & Multi-Currency)"
    capabilities = GatewayCapabilities(
        supports_online_redirect=True,
        supports_query=True,
        supports_refund=True,
        supports_webhook=True,
        is_manual=False,
        supported_currencies=("BDT", "USD", "EUR", "GBP"),
    )

    def is_configured(self) -> bool:
        return bool(os.getenv("SSLCOMMERZ_STORE_ID", "").strip() and os.getenv("SSLCOMMERZ_STORE_PASSWD", "").strip())

    def create_intent(
        self,
        order,
        *,
        request=None,
        callback_url: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> GatewayIntentResult:
        if not self.is_configured():
            raise PorasunaException(
                code="GATEWAY_NOT_CONFIGURED",
                message="SSLCommerz গেটওয়ে ক্রেডেনশিয়াল কনফিগার করা হয়নি।",
                status=503,
            )
        raise PorasunaException(
            code="GATEWAY_LIVE_NOT_ENABLED",
            message="SSLCommerz লাইভ এন্ডপয়েন্ট সক্রিয় করতে মার্চেন্ট API URL সংযুক্ত করুন।",
            status=501,
        )

    def execute_and_verify(
        self,
        payment,
        *,
        callback_data: Optional[Dict[str, Any]] = None,
        verified_by=None,
    ) -> GatewayExecutionResult:
        raise PorasunaException(
            code="GATEWAY_NOT_CONFIGURED",
            message="SSLCommerz ভেরিফিকেশন গেটওয়ে সক্রিয় নয়।",
            status=503,
        )
