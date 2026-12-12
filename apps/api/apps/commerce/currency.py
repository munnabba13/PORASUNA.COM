# -*- coding: utf-8 -*-
"""
apps/commerce/currency.py
Multi-Currency FX Snapshot & Base-BDT Normalization Readiness Service.
Ensures historical orders, payments, invoices, and journal entries lock an explicit
fx_rate_snapshot to base currency ('BDT') so financial reports never drift.
"""

from decimal import Decimal, InvalidOperation
from typing import Dict

from apps.core_platform.models import PlatformSetting


BASE_CURRENCY = "BDT"
CURRENCY_FX_SETTING_ID = "currency_fx_rates"

DEFAULT_FX_RATES_TO_BDT: Dict[str, str] = {
    "BDT": "1.000000",
    "USD": "120.000000",
    "EUR": "130.000000",
    "GBP": "152.000000",
    "INR": "1.420000",
}


def get_currency_fx_rates() -> Dict[str, Decimal]:
    """Loads configured FX-to-BDT conversion rates with safe defaults."""
    rates: Dict[str, Decimal] = {k: Decimal(v) for k, v in DEFAULT_FX_RATES_TO_BDT.items()}
    setting = PlatformSetting.objects.filter(id=CURRENCY_FX_SETTING_ID).first()
    if setting and isinstance(setting.value, dict):
        for code, raw_rate in setting.value.items():
            clean_code = str(code or "").strip().upper()[:3]
            if not clean_code:
                continue
            try:
                dec_rate = Decimal(str(raw_rate)).quantize(Decimal("0.000001"))
                if dec_rate > Decimal("0.000000"):
                    rates[clean_code] = dec_rate
            except (InvalidOperation, ValueError, TypeError):
                continue
    rates[BASE_CURRENCY] = Decimal("1.000000")
    return rates


def resolve_fx_snapshot(currency: str) -> Decimal:
    """Returns immutable FX rate converting 1 unit of `currency` into BDT base units."""
    clean = (currency or BASE_CURRENCY).strip().upper()[:3] or BASE_CURRENCY
    rates = get_currency_fx_rates()
    return rates.get(clean, Decimal("1.000000")).quantize(Decimal("0.000001"))


def convert_to_base_bdt(
    amount: Decimal | str | int | float,
    currency: str = BASE_CURRENCY,
    fx_rate_snapshot: Decimal | None = None,
) -> Decimal:
    """Converts `amount` in `currency` to base currency BDT rounded to 2 decimal places."""
    try:
        dec_amt = Decimal(str(amount or "0.00")).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError, TypeError):
        dec_amt = Decimal("0.00")
    rate = fx_rate_snapshot if fx_rate_snapshot is not None else resolve_fx_snapshot(currency)
    return (dec_amt * rate).quantize(Decimal("0.01"))
