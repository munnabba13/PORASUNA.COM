# -*- coding: utf-8 -*-
"""
apps/commerce/gateways/nagad.py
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
from apps.commerce.manual_payments import has_live_nagad_credentials
from apps.commerce.services import OrderFulfillmentService
from apps.core_platform.exceptions import PorasunaException


class NagadGatewayAdapter(PaymentGatewayAdapter):
    gateway_code = "nagad"
    display_name = "Nagad Online Merchant Checkout"
    capabilities = GatewayCapabilities(
        supports_online_redirect=True,
        supports_query=True,
        supports_refund=True,
        supports_webhook=True,
        is_manual=False,
        supported_currencies=("BDT",),
    )

    def is_configured(self) -> bool:
        return has_live_nagad_credentials()

    def is_simulated_mode(self) -> bool:
        import os

        return not has_live_nagad_credentials() and os.getenv("NAGAD_SIMULATED", "False").lower() in ("true", "1")

    def create_intent(
        self,
        order,
        *,
        request=None,
        callback_url: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> GatewayIntentResult:
        if not self.is_configured() and not self.is_simulated_mode():
            raise PorasunaException(
                code="NAGAD_GATEWAY_UNAVAILABLE",
                message="অনলাইন নগদ গেটওয়ে বর্তমানে কনফিগার করা নেই; অনুগ্রহ করে ম্যানুয়াল নগদ ব্যবহার করুন।",
                status=503,
            )
        from apps.commerce.models import Payment
        import uuid

        pid = f"NAG_{uuid.uuid4().hex[:10].upper()}"
        Payment.objects.create(
            order=order,
            gateway=self.gateway_code,
            payment_id=pid,
            amount=order.payable_amount,
            currency=order.currency,
            settlement_currency=order.currency,
            fx_rate_snapshot=order.fx_rate_snapshot,
            status="INITIATED",
        )
        return GatewayIntentResult(
            payment_id=pid,
            gateway_code=self.gateway_code,
            status="INITIATED",
            redirect_url=None,
            requires_manual_submission=False,
            raw_response={"simulated": self.is_simulated_mode()},
        )

    def execute_and_verify(
        self,
        payment,
        *,
        callback_data: Optional[Dict[str, Any]] = None,
        verified_by=None,
    ) -> GatewayExecutionResult:
        if not self.is_configured() and not self.is_simulated_mode():
            raise PorasunaException(
                code="NAGAD_GATEWAY_UNAVAILABLE",
                message="অনলাইন নগদ গেটওয়ে সক্রিয় নয়।",
                status=503,
            )
        trx = (callback_data or {}).get("trxID") or f"NAGTRX_{payment.payment_id}"
        res = OrderFulfillmentService.fulfill_order(payment, trx, callback_data or {}, verified_by=verified_by)
        return GatewayExecutionResult(
            payment_id=payment.payment_id,
            transaction_id=res["transaction_id"],
            order_status=res["order_status"],
            verified=True,
            raw_response=res,
        )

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
