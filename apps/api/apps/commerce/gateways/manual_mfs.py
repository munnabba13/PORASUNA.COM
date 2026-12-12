# -*- coding: utf-8 -*-
"""
apps/commerce/gateways/manual_mfs.py
Shared parameterized adapter for Personal & Merchant bKash / Nagad MFS channels.
"""

from decimal import Decimal
import uuid
from typing import Any, Dict, Optional

from django.utils import timezone

from apps.commerce.gateways.base import (
    GatewayCapabilities,
    GatewayExecutionResult,
    GatewayIntentResult,
    GatewayRefundResult,
    PaymentGatewayAdapter,
)
from apps.commerce.manual_payments import ManualPaymentAccountService, resolve_gateway_slot
from apps.commerce.models import Payment
from apps.commerce.services import OrderFulfillmentService
from apps.core_platform.exceptions import PorasunaException


class ManualMfsGatewayAdapter(PaymentGatewayAdapter):
    capabilities = GatewayCapabilities(
        supports_online_redirect=False,
        supports_query=False,
        supports_refund=True,
        supports_webhook=False,
        is_manual=True,
        supported_currencies=("BDT",),
    )

    def __init__(self, gateway_code: str, display_name: str):
        self.gateway_code = gateway_code
        self.display_name = display_name
        self._method, self._account_type, _, self._flag_key = resolve_gateway_slot(gateway_code)

    def is_configured(self) -> bool:
        acc, _ = ManualPaymentAccountService.get_active_account_and_period(
            self._method,
            account_type=self._account_type,
        )
        return acc is not None

    def create_intent(
        self,
        order,
        *,
        request=None,
        callback_url: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> GatewayIntentResult:
        meta = metadata or {}
        acc, period = ManualPaymentAccountService.get_active_account_and_period(
            self._method,
            account_type=self._account_type,
        )
        if not acc:
            raise PorasunaException(
                code="MANUAL_ACCOUNT_NOT_CONFIGURED",
                message=f"{self.display_name} রিসিভিং নম্বর কনফিগার করা নেই।",
                status=400,
            )
        trx_id = (meta.get("transaction_id") or "").strip().upper()
        sender_phone = (meta.get("sender_phone") or "").strip()
        pid = f"MAN_{uuid.uuid4().hex[:10].upper()}"
        Payment.objects.create(
            order=order,
            gateway=self.gateway_code,
            payment_id=pid,
            transaction_id=trx_id or None,
            amount=order.payable_amount,
            currency=order.currency,
            settlement_currency=order.currency,
            fx_rate_snapshot=order.fx_rate_snapshot,
            status="PENDING",
            receiving_account=acc,
            receiving_account_period=period,
            receiving_account_number=acc.account_number,
            sender_phone=sender_phone or None,
            submitted_at=timezone.now(),
        )
        return GatewayIntentResult(
            payment_id=pid,
            gateway_code=self.gateway_code,
            status="PENDING",
            redirect_url=None,
            requires_manual_submission=True,
            receiving_account_number=acc.account_number,
        )

    def execute_and_verify(
        self,
        payment,
        *,
        callback_data: Optional[Dict[str, Any]] = None,
        verified_by=None,
    ) -> GatewayExecutionResult:
        trx = (callback_data or {}).get("transaction_id") or payment.transaction_id or payment.payment_id
        res = OrderFulfillmentService.fulfill_order(
            payment,
            trx,
            callback_data or {"verified_mode": "adapter"},
            verified_by=verified_by,
        )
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
