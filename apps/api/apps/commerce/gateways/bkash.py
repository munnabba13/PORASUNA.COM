# -*- coding: utf-8 -*-
"""
apps/commerce/gateways/bkash.py
"""

from decimal import Decimal
from typing import Any, Dict, Optional

from apps.commerce.gateways.base import (
    GatewayCapabilities,
    GatewayExecutionResult,
    GatewayIntentResult,
    GatewayRefundResult,
    PaymentGatewayAdapter,
)
from apps.commerce.services import BKashPaymentGateway, OrderFulfillmentService


class BKashGatewayAdapter(PaymentGatewayAdapter):
    gateway_code = "bkash"
    display_name = "bKash Online Tokenized Checkout"
    capabilities = GatewayCapabilities(
        supports_online_redirect=True,
        supports_query=True,
        supports_refund=True,
        supports_webhook=True,
        is_manual=False,
        supported_currencies=("BDT",),
    )

    def is_configured(self) -> bool:
        import os

        if self.is_simulated_mode():
            return True
        return all(
            os.getenv(k, "").strip()
            for k in ("BKASH_APP_KEY", "BKASH_APP_SECRET", "BKASH_USERNAME", "BKASH_PASSWORD")
        )

    def is_simulated_mode(self) -> bool:
        return BKashPaymentGateway.is_simulated_mode()

    def create_intent(
        self,
        order,
        *,
        request=None,
        callback_url: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> GatewayIntentResult:
        res = BKashPaymentGateway.create_payment(order, request=request, callback_url=callback_url)
        return GatewayIntentResult(
            payment_id=res["payment_id"],
            gateway_code=self.gateway_code,
            status="INITIATED" if res.get("bkash_url") else "PENDING",
            redirect_url=res.get("bkash_url"),
            requires_manual_submission=False,
            raw_response=res,
        )

    def execute_and_verify(
        self,
        payment,
        *,
        callback_data: Optional[Dict[str, Any]] = None,
        verified_by=None,
    ) -> GatewayExecutionResult:
        res = BKashPaymentGateway.execute_payment(payment.payment_id)
        return GatewayExecutionResult(
            payment_id=payment.payment_id,
            transaction_id=res.get("transaction_id") or "",
            order_status=res.get("order_status") or "COMPLETED",
            verified=True,
            raw_response=res,
        )

    def query_status(self, payment) -> Dict[str, Any]:
        return BKashPaymentGateway.query_payment(payment.payment_id)

    def issue_refund(
        self,
        payment,
        amount: Decimal,
        reason: str,
        *,
        actor=None,
    ) -> GatewayRefundResult:
        res = OrderFulfillmentService.refund_order(
            order_id=str(payment.order_id),
            reason=reason,
            approved_by=actor,
            amount=amount,
        )
        return GatewayRefundResult(
            gateway_refund_id=res["gateway_refund_id"],
            amount=Decimal(str(res["amount"])),
            status=res["status"],
            raw_response=res,
        )
