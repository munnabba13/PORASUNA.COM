# -*- coding: utf-8 -*-
"""
apps/commerce/gateways/base.py
Abstract PaymentGatewayAdapter contract & normalized result value objects.
"""

from abc import ABC, abstractmethod
from dataclasses import asdict, dataclass, field
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple


@dataclass(frozen=True)
class GatewayCapabilities:
    supports_online_redirect: bool = False
    supports_query: bool = False
    supports_refund: bool = False
    supports_webhook: bool = False
    is_manual: bool = False
    supported_currencies: Tuple[str, ...] = ("BDT",)


@dataclass
class GatewayIntentResult:
    payment_id: str
    gateway_code: str
    status: str
    redirect_url: Optional[str] = None
    requires_manual_submission: bool = False
    receiving_account_number: Optional[str] = None
    raw_response: Dict[str, Any] = field(default_factory=dict)


@dataclass
class GatewayExecutionResult:
    payment_id: str
    transaction_id: str
    order_status: str
    verified: bool = True
    raw_response: Dict[str, Any] = field(default_factory=dict)


@dataclass
class GatewayRefundResult:
    gateway_refund_id: str
    amount: Decimal
    status: str = "COMPLETED"
    raw_response: Dict[str, Any] = field(default_factory=dict)


class PaymentGatewayAdapter(ABC):
    """Unified adapter contract for existing and future payment gateways."""

    gateway_code: str = ""
    display_name: str = ""
    capabilities: GatewayCapabilities = GatewayCapabilities()

    def is_configured(self) -> bool:
        return True

    def is_simulated_mode(self) -> bool:
        return False

    def describe(self) -> Dict[str, Any]:
        return {
            "gateway_code": self.gateway_code,
            "display_name": self.display_name,
            "configured": self.is_configured(),
            "simulated_mode": self.is_simulated_mode(),
            "capabilities": asdict(self.capabilities),
        }

    @abstractmethod
    def create_intent(
        self,
        order,
        *,
        request=None,
        callback_url: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> GatewayIntentResult:
        raise NotImplementedError

    def verify_callback(self, request, payload: Dict[str, Any]) -> bool:
        return True

    @abstractmethod
    def execute_and_verify(
        self,
        payment,
        *,
        callback_data: Optional[Dict[str, Any]] = None,
        verified_by=None,
    ) -> GatewayExecutionResult:
        raise NotImplementedError

    def query_status(self, payment) -> Dict[str, Any]:
        return {
            "gateway_code": self.gateway_code,
            "payment_id": payment.payment_id,
            "transaction_id": payment.transaction_id,
            "status": payment.status,
        }

    def issue_refund(
        self,
        payment,
        amount: Decimal,
        reason: str,
        *,
        actor=None,
    ) -> GatewayRefundResult:
        raise NotImplementedError(f"{self.gateway_code} does not implement online refunds directly.")

    def parse_settlement_report(self, raw_bytes: bytes) -> List[Dict[str, Any]]:
        """Default normalized CSV settlement parser reusable by all gateways."""
        import csv
        import io
        from apps.commerce.reconciliation import _GROSS_ALIASES, _TRX_ALIASES, _pick_col

        text = (raw_bytes or b"").decode("utf-8-sig", errors="replace")
        reader = csv.DictReader(io.StringIO(text))
        headers = list(reader.fieldnames or [])
        trx_col = _pick_col(headers, _TRX_ALIASES)
        amt_col = _pick_col(headers, _GROSS_ALIASES)
        if not trx_col or not amt_col:
            return []
        return [
            {
                "transaction_id": str(r.get(trx_col) or "").strip(),
                "gross_amount": str(r.get(amt_col) or "0.00").strip(),
                "raw": dict(r),
            }
            for r in reader
        ]
