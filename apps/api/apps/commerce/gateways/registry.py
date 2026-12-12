# -*- coding: utf-8 -*-
"""
apps/commerce/gateways/registry.py
Pluggable Payment Gateway Registry resolving gateway adapters dynamically by gateway code.
"""

from typing import Dict, List, Optional

from apps.commerce.gateways.base import PaymentGatewayAdapter
from apps.commerce.gateways.bkash import BKashGatewayAdapter
from apps.commerce.gateways.manual_mfs import ManualMfsGatewayAdapter
from apps.commerce.gateways.nagad import NagadGatewayAdapter
from apps.commerce.gateways.sslcommerz_stub import SSLCommerzGatewayAdapter
from apps.core_platform.exceptions import PorasunaException


class GatewayRegistry:
    """Thread-safe in-process registry for pluggable payment gateway adapters."""

    def __init__(self):
        self._adapters: Dict[str, PaymentGatewayAdapter] = {}

    def register(self, adapter: PaymentGatewayAdapter) -> None:
        code = (adapter.gateway_code or "").strip().lower()
        if not code:
            raise ValueError("Gateway adapter must define gateway_code.")
        self._adapters[code] = adapter

    def get(self, gateway_code: str) -> Optional[PaymentGatewayAdapter]:
        return self._adapters.get((gateway_code or "").strip().lower())

    def get_or_raise(self, gateway_code: str) -> PaymentGatewayAdapter:
        adapter = self.get(gateway_code)
        if not adapter:
            raise PorasunaException(
                code="UNSUPPORTED_GATEWAY",
                message=f"পেমেন্ট গেটওয়ে '{gateway_code}' সিস্টেমে নিবন্ধিত নয়।",
                status=400,
            )
        return adapter

    def list_adapters(self) -> List[PaymentGatewayAdapter]:
        return list(self._adapters.values())

    def describe_all(self) -> List[Dict]:
        return [adapter.describe() for adapter in self._adapters.values()]


gateway_registry = GatewayRegistry()
gateway_registry.register(BKashGatewayAdapter())
gateway_registry.register(NagadGatewayAdapter())
gateway_registry.register(ManualMfsGatewayAdapter("manual_bkash", "Personal bKash (Send Money)"))
gateway_registry.register(ManualMfsGatewayAdapter("merchant_bkash", "bKash Merchant (Make Payment)"))
gateway_registry.register(ManualMfsGatewayAdapter("manual_nagad", "Personal Nagad (Send Money)"))
gateway_registry.register(ManualMfsGatewayAdapter("merchant_nagad", "Nagad Merchant (Make Payment)"))
gateway_registry.register(SSLCommerzGatewayAdapter())
