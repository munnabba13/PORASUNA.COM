# -*- coding: utf-8 -*-
"""
apps/commerce/accounting.py
Double-Entry General Ledger, Chart of Accounts, Financial Period Closing & Backfill Engine.
Enforces SUM(debit) == SUM(credit) for every posted journal entry, idempotent event keys,
and strict period-lock enforcement for CLOSED / LOCKED accounting periods.
"""

import calendar
import uuid
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, List, Optional

from django.db import models, transaction
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.commerce.models import (
    Account,
    AccountingParty,
    CommissionAdjustment,
    CommissionRecord,
    FinancialPeriod,
    JournalEntry,
    JournalLine,
    Order,
    PartnerPayout,
    Payment,
    ReferralPartner,
    Refund,
)
from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.models import AuditLog
from apps.core_platform.network import get_trusted_client_ip


DEFAULT_CHART_OF_ACCOUNTS: List[Dict[str, Any]] = [
    {"code": "1010", "name": "Cash & Bank — bKash Live Gateway", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "1015", "name": "Cash & MFS — Manual bKash Personal", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "1016", "name": "Cash & MFS — Manual bKash Merchant", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "1020", "name": "Cash & Bank — Nagad Live Gateway", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "1025", "name": "Cash & MFS — Manual Nagad Personal", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "1026", "name": "Cash & MFS — Manual Nagad Merchant", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "1030", "name": "Cash & Bank — Manual Admin / Clearing Cash", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "1090", "name": "Payment Gateway Clearing Receivable", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "1110", "name": "Student Control Account", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "CONTROL", "party_category": "STUDENT", "parent_code": None},
    {"code": "1111", "name": "Student Receivables", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "SUB_LEDGER", "party_category": "STUDENT", "parent_code": "1110"},
    {"code": "1112", "name": "Student Payments", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "SUB_LEDGER", "party_category": "STUDENT", "parent_code": "1110"},
    {"code": "1113", "name": "Student Refunds", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "SUB_LEDGER", "party_category": "STUDENT", "parent_code": "1110"},
    {"code": "1115", "name": "Customer Receivables", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "CONTROL", "party_category": "CUSTOMER", "parent_code": None},
    {"code": "1120", "name": "Other Receivables", "account_type": "ASSET", "normal_balance": "DEBIT", "account_scope": "CONTROL", "party_category": "OTHER", "parent_code": None},
    {"code": "2010", "name": "Partner Commission Payable", "account_type": "LIABILITY", "normal_balance": "CREDIT", "account_scope": "CONTROL", "party_category": "PARTNER", "parent_code": None},
    {"code": "2011", "name": "Partner Commission Accruals", "account_type": "LIABILITY", "normal_balance": "CREDIT", "account_scope": "SUB_LEDGER", "party_category": "PARTNER", "parent_code": "2010"},
    {"code": "2012", "name": "Partner Payments & Settlements", "account_type": "LIABILITY", "normal_balance": "CREDIT", "account_scope": "SUB_LEDGER", "party_category": "PARTNER", "parent_code": "2010"},
    {"code": "2013", "name": "Partner Adjustments & Clawbacks", "account_type": "LIABILITY", "normal_balance": "CREDIT", "account_scope": "SUB_LEDGER", "party_category": "PARTNER", "parent_code": "2010"},
    {"code": "2020", "name": "Customer Refund Payable", "account_type": "LIABILITY", "normal_balance": "CREDIT", "account_scope": "CONTROL", "party_category": "CUSTOMER", "parent_code": None},
    {"code": "2030", "name": "Output VAT / Tax Payable", "account_type": "LIABILITY", "normal_balance": "CREDIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "2050", "name": "Vendor Payables", "account_type": "LIABILITY", "normal_balance": "CREDIT", "account_scope": "CONTROL", "party_category": "VENDOR", "parent_code": None},
    {"code": "2060", "name": "Employee Payables", "account_type": "LIABILITY", "normal_balance": "CREDIT", "account_scope": "CONTROL", "party_category": "EMPLOYEE", "parent_code": None},
    {"code": "3010", "name": "Opening Balance Equity / Retained Control", "account_type": "EQUITY", "normal_balance": "CREDIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "4010", "name": "Digital E-Book & Combo Gross Sales", "account_type": "REVENUE", "normal_balance": "CREDIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "4020", "name": "Promotional Sales Discounts", "account_type": "REVENUE", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "4030", "name": "Sales Refunds & Allowances", "account_type": "REVENUE", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "5010", "name": "Payment Gateway Processing Fees", "account_type": "EXPENSE", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "5020", "name": "Partner / Affiliate Commission Expense", "account_type": "EXPENSE", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
    {"code": "5100", "name": "Reconciliation Variance / Write-off", "account_type": "EXPENSE", "normal_balance": "DEBIT", "account_scope": "GL", "party_category": "", "parent_code": None},
]

DEFAULT_CONTROL_ACCOUNT_BY_CATEGORY: Dict[str, str] = {
    "STUDENT": "1110",
    "PARTNER": "2010",
    "CUSTOMER": "1115",
    "VENDOR": "2050",
    "EMPLOYEE": "2060",
    "OTHER": "1120",
}


def ensure_default_chart_of_accounts() -> Dict[str, Account]:
    """Seeds system Chart of Accounts with hierarchy idempotently and returns a code->Account map."""
    existing = {a.code: a for a in Account.objects.select_related("parent").all()}
    for spec in DEFAULT_CHART_OF_ACCOUNTS:
        if spec["code"] not in existing:
            acc, _ = Account.objects.get_or_create(
                code=spec["code"],
                defaults={
                    "name": spec["name"],
                    "account_type": spec["account_type"],
                    "normal_balance": spec["normal_balance"],
                    "account_scope": spec.get("account_scope", "GL"),
                    "party_category": spec.get("party_category", ""),
                    "is_system": True,
                    "is_active": True,
                },
            )
            existing[acc.code] = acc

    # Second pass: attach missing parent references and default scopes/party categories on system accounts
    for spec in DEFAULT_CHART_OF_ACCOUNTS:
        acc = existing.get(spec["code"])
        if not acc:
            continue
        changed: List[str] = []
        target_parent = existing.get(spec["parent_code"]) if spec.get("parent_code") else None
        if target_parent and acc.parent_id is None and acc.id != target_parent.id:
            acc.parent = target_parent
            changed.append("parent")
        if spec.get("account_scope") and acc.account_scope != spec["account_scope"] and acc.is_system:
            acc.account_scope = spec["account_scope"]
            changed.append("account_scope")
        if spec.get("party_category") and not acc.party_category and acc.is_system:
            acc.party_category = spec["party_category"]
            changed.append("party_category")
        if changed:
            acc.save(update_fields=changed)
    return existing


def _next_party_code(prefix: str) -> str:
    existing_codes = set(
        AccountingParty.objects.filter(party_code__startswith=f"{prefix}-").values_list("party_code", flat=True)
    )
    seq = 1
    while f"{prefix}-{seq:05d}" in existing_codes:
        seq += 1
    return f"{prefix}-{seq:05d}"


def get_or_create_student_party(user) -> Optional[AccountingParty]:
    """Ensures an AccountingParty record exists for a purchasing User (Student)."""
    if not user or not getattr(user, "id", None):
        return None
    existing = AccountingParty.objects.select_related("control_account").filter(
        user=user,
        category__in=("STUDENT", "CUSTOMER"),
    ).order_by("created_at").first()
    if existing:
        return existing
    accounts = ensure_default_chart_of_accounts()
    ctrl = accounts.get("1110")
    display_name = ""
    if hasattr(user, "get_full_name"):
        display_name = (user.get_full_name() or "").strip()
    if not display_name:
        display_name = getattr(user, "email", None) or getattr(user, "phone", None) or f"Student {str(user.id)[:8]}"
    party_code = _next_party_code("STU")
    party, _ = AccountingParty.objects.get_or_create(
        party_code=party_code,
        defaults={
            "full_name": display_name[:200],
            "category": "STUDENT",
            "contact_number": (getattr(user, "phone", None) or "")[:30],
            "email": (getattr(user, "email", None) or "")[:254],
            "reference_number": f"USR-{str(user.id)[:8].upper()}",
            "status": "ACTIVE" if getattr(user, "is_active", True) else "INACTIVE",
            "control_account": ctrl,
            "user": user,
            "opening_balance_type": "DEBIT",
        },
    )
    return party


def get_or_create_partner_party(partner: Optional[ReferralPartner]) -> Optional[AccountingParty]:
    """Ensures an AccountingParty record exists for a ReferralPartner."""
    if not partner or not getattr(partner, "id", None):
        return None
    existing = AccountingParty.objects.select_related("control_account").filter(partner=partner).first()
    if existing:
        return existing
    accounts = ensure_default_chart_of_accounts()
    ctrl = accounts.get("2010")
    clean_code = f"PTR-{(partner.partner_code or str(partner.id)[:6]).strip().upper()}"[:32]
    if AccountingParty.objects.filter(party_code=clean_code).exists():
        clean_code = _next_party_code("PTR")
    email = ""
    if getattr(partner, "user", None) and getattr(partner.user, "email", None):
        email = partner.user.email
    party = AccountingParty.objects.create(
        party_code=clean_code,
        full_name=(partner.display_name or partner.partner_code or clean_code)[:200],
        category="PARTNER",
        contact_number=(partner.phone or "")[:30],
        email=email[:254],
        reference_number=(partner.partner_code or "")[:100],
        status="ACTIVE" if partner.status == "ACTIVE" else "INACTIVE",
        control_account=ctrl,
        user=partner.user,
        partner=partner,
        opening_balance_type="CREDIT",
    )
    return party


def _q2(val: Any) -> Decimal:
    try:
        return Decimal(str(val if val is not None else "0.00")).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError, TypeError):
        return Decimal("0.00")


def _resolve_cash_account_code(gateway: Optional[str], payment: Optional[Payment] = None) -> str:
    gw = (gateway or "").strip().lower()
    acct_type = ""
    if payment and getattr(payment, "receiving_account", None):
        acct_type = (payment.receiving_account.account_type or "").strip().lower()
    if gw == "bkash":
        return "1010"
    if gw == "merchant_bkash" or (gw == "manual_bkash" and acct_type == "merchant"):
        return "1016"
    if gw == "manual_bkash":
        return "1015"
    if gw == "nagad":
        return "1020"
    if gw == "merchant_nagad" or (gw == "manual_nagad" and acct_type == "merchant"):
        return "1026"
    if gw == "manual_nagad":
        return "1025"
    return "1030"


def _resolve_payout_cash_account_code(payment_method: Optional[str]) -> str:
    m = (payment_method or "").strip().upper()
    if "BKASH" in m:
        return "1010"
    if "NAGAD" in m:
        return "1020"
    return "1030"


def get_or_create_period_for_date(target_date: date) -> FinancialPeriod:
    """Gets or initializes the YYYY-MM FinancialPeriod row for a target local date."""
    period_key = target_date.strftime("%Y-%m")
    last_day = calendar.monthrange(target_date.year, target_date.month)[1]
    start_d = target_date.replace(day=1)
    end_d = target_date.replace(day=last_day)
    period, _ = FinancialPeriod.objects.get_or_create(
        period_key=period_key,
        defaults={
            "start_date": start_d,
            "end_date": end_d,
            "status": "OPEN",
        },
    )
    return period


def _parse_period_key(period_key: str) -> date:
    raw = (period_key or "").strip()
    try:
        dt = datetime.strptime(raw, "%Y-%m")
        return dt.date().replace(day=1)
    except ValueError:
        raise PorasunaException(
            code="INVALID_PERIOD_KEY",
            message="সময়কালের ফরম্যাট অবশ্যই YYYY-MM হতে হবে (যেমন: 2026-12)।",
            status=400,
        )


def post_journal_entry(
    *,
    entry_date: date,
    source_type: str,
    source_id: str,
    idempotency_key: str,
    description: str,
    lines: List[Dict[str, Any]],
    is_adjusting: bool = False,
    allow_closed_adjustment: bool = False,
    currency: str = "BDT",
    fx_rate_snapshot: Decimal = Decimal("1.000000"),
    order: Optional[Order] = None,
    payment: Optional[Payment] = None,
    refund: Optional[Refund] = None,
    payout: Optional[PartnerPayout] = None,
    posted_by=None,
) -> Optional[JournalEntry]:
    """
    Atomically validates, locks the target FinancialPeriod, verifies SUM(debit) == SUM(credit),
    and creates a balanced JournalEntry idempotently by idempotency_key.
    """
    normalized_lines: List[Dict[str, Any]] = []
    total_debit = Decimal("0.00")
    total_credit = Decimal("0.00")

    for line in lines:
        d = _q2(line.get("debit", "0.00"))
        c = _q2(line.get("credit", "0.00"))
        if d < Decimal("0.00") or c < Decimal("0.00"):
            raise PorasunaException(
                code="NEGATIVE_JOURNAL_AMOUNT",
                message="জার্নাল লাইনের পরিমাণ ঋণাত্মক হতে পারবে না।",
                status=400,
            )
        if d > Decimal("0.00") and c > Decimal("0.00"):
            raise PorasunaException(
                code="AMBIGUOUS_JOURNAL_LINE",
                message="একটি জার্নাল লাইনে একই সাথে ডেবিট ও ক্রেডিট থাকতে পারবে না।",
                status=400,
            )
        if d == Decimal("0.00") and c == Decimal("0.00"):
            continue
        code = str(line.get("account_code") or "").strip()
        if not code:
            raise PorasunaException(
                code="MISSING_ACCOUNT_CODE",
                message="প্রতিটি জার্নাল লাইনের জন্য অ্যাকাউন্ট কোড আবশ্যক।",
                status=400,
            )
        raw_party = line.get("party_id")
        party_val = str(raw_party).strip() if raw_party else None
        normalized_lines.append({
            "account_code": code,
            "debit": d,
            "credit": c,
            "memo": str(line.get("memo") or "")[:255],
            "party_id": party_val,
        })
        total_debit += d
        total_credit += c

    if not normalized_lines:
        return None

    if total_debit != total_credit or total_debit <= Decimal("0.00"):
        raise PorasunaException(
            code="UNBALANCED_JOURNAL_ENTRY",
            message=f"জার্নাল এন্ট্রি ব্যালেন্সড নয় (Total Debit={total_debit}, Total Credit={total_credit})।",
            status=400,
        )

    with transaction.atomic():
        existing = JournalEntry.objects.filter(idempotency_key=idempotency_key).first()
        if existing:
            return existing

        accounts_map = ensure_default_chart_of_accounts()
        party_ids = {nl["party_id"] for nl in normalized_lines if nl.get("party_id")}
        parties_map = (
            {str(p.id): p for p in AccountingParty.objects.filter(id__in=party_ids)}
            if party_ids
            else {}
        )
        period = get_or_create_period_for_date(entry_date)
        locked_period = FinancialPeriod.objects.select_for_update().get(id=period.id)

        if locked_period.status == "LOCKED":
            raise PorasunaException(
                code="PERIOD_LOCKED",
                message=f"আর্থিক সময়কাল {locked_period.period_key} লককৃত; কোনো জার্নাল পোস্ট করা যাবে না।",
                status=400,
            )
        if locked_period.status == "CLOSED" and not (is_adjusting and allow_closed_adjustment):
            raise PorasunaException(
                code="PERIOD_CLOSED",
                message=f"আর্থিক সময়কাল {locked_period.period_key} ক্লোজ করা হয়েছে; নতুন সাধারণ লেনদেন পোস্ট করা যাবে না।",
                status=400,
            )

        resolved_lines: List[JournalLine] = []
        entry_number = f"JE-{entry_date.strftime('%Y%m')}-{uuid.uuid4().hex[:8].upper()}"
        entry = JournalEntry.objects.create(
            entry_number=entry_number,
            entry_date=entry_date,
            period=locked_period,
            source_type=source_type[:40],
            source_id=str(source_id)[:100],
            idempotency_key=idempotency_key[:120],
            description=description,
            is_adjusting=is_adjusting,
            currency=(currency or "BDT")[:3].upper(),
            fx_rate_snapshot=Decimal(str(fx_rate_snapshot or "1.000000")),
            order=order,
            payment=payment,
            refund=refund,
            payout=payout,
            posted_by=posted_by,
        )

        for nl in normalized_lines:
            acc = accounts_map.get(nl["account_code"])
            if not acc or not acc.is_active:
                raise PorasunaException(
                    code="ACCOUNT_NOT_FOUND",
                    message=f"অ্যাকাউন্ট কোড '{nl['account_code']}' সক্রিয় পাওয়া যায়নি।",
                    status=400,
                )
            party_obj = None
            if nl.get("party_id"):
                party_obj = parties_map.get(nl["party_id"])
                if not party_obj:
                    raise PorasunaException(
                        code="PARTY_NOT_FOUND",
                        message=f"নির্বাচিত পার্টি ({nl['party_id']}) পাওয়া যায়নি।",
                        status=400,
                    )
            resolved_lines.append(
                JournalLine(
                    journal_entry=entry,
                    account=acc,
                    party=party_obj,
                    debit=nl["debit"],
                    credit=nl["credit"],
                    memo=nl["memo"],
                )
            )
        JournalLine.objects.bulk_create(resolved_lines)
        return entry


def post_order_settled_entry(
    order: Order,
    payment: Optional[Payment],
    actor=None,
    entry_date_override: Optional[date] = None,
) -> Optional[JournalEntry]:
    """Posts balanced double-entry revenue/discount/fee/cash recognition upon completed payment."""
    from apps.commerce.finance import _calculate_vat_metrics, get_finance_accounting_config

    if order.order_status not in ("COMPLETED", "REFUNDED"):
        return None

    cfg = get_finance_accounting_config()
    gw = payment.gateway if payment else "manual_admin"
    cash_account = _resolve_cash_account_code(gw, payment=payment)

    gross = _q2(order.subtotal_amount)
    discount = _q2(order.discount_amount)
    cash = _q2(payment.amount if payment else order.payable_amount)
    net_credit_pool = (cash + discount).quantize(Decimal("0.01"))
    if gross == Decimal("0.00") and net_credit_pool == Decimal("0.00"):
        return None

    default_rate = 1.50 if gw in ("bkash", "nagad") else 0.00
    fee_rate = Decimal(str(cfg["gateway_fee_rates"].get(gw, default_rate)))
    fee_amt = (cash * fee_rate / Decimal("100")).quantize(Decimal("0.01")) if cash > Decimal("0.00") else Decimal("0.00")
    net_cash = (cash - fee_amt).quantize(Decimal("0.01"))

    vat_amt = Decimal("0.00")
    if cfg["vat_mode"] == "inclusive" and cash > Decimal("0.00"):
        _, vat_amt = _calculate_vat_metrics(cash, cfg["vat_rate"], "inclusive")
        vat_amt = min(vat_amt, net_credit_pool)

    sales_credit = (net_credit_pool - vat_amt).quantize(Decimal("0.01"))
    student_party = get_or_create_student_party(order.user)
    student_party_id = str(student_party.id) if student_party else None

    lines: List[Dict[str, Any]] = []
    if net_cash > Decimal("0.00"):
        lines.append({
            "account_code": cash_account,
            "debit": net_cash,
            "credit": Decimal("0.00"),
            "memo": f"Order {order.order_number} collection ({gw})",
        })
    if fee_amt > Decimal("0.00"):
        lines.append({
            "account_code": "5010",
            "debit": fee_amt,
            "credit": Decimal("0.00"),
            "memo": f"Gateway fee {fee_rate}% ({gw})",
        })
    if discount > Decimal("0.00"):
        lines.append({
            "account_code": "4020",
            "debit": discount,
            "credit": Decimal("0.00"),
            "memo": f"Promotional discount on {order.order_number}",
        })
    if sales_credit > Decimal("0.00"):
        lines.append({
            "account_code": "4010",
            "debit": Decimal("0.00"),
            "credit": sales_credit,
            "memo": f"Gross digital sales revenue ({order.order_number})",
        })
    if vat_amt > Decimal("0.00"):
        lines.append({
            "account_code": "2030",
            "debit": Decimal("0.00"),
            "credit": vat_amt,
            "memo": f"Inclusive VAT payable ({cfg['vat_rate']}%)",
        })
    if cash > Decimal("0.00") and student_party_id:
        lines.append({
            "account_code": "1111",
            "debit": cash,
            "credit": Decimal("0.00"),
            "memo": f"Student order billed ({order.order_number})",
            "party_id": student_party_id,
        })
        lines.append({
            "account_code": "1112",
            "debit": Decimal("0.00"),
            "credit": cash,
            "memo": f"Student payment received via {gw}",
            "party_id": student_party_id,
        })

    eff_dt = entry_date_override or timezone.localdate(order.completed_at or (payment.verified_at if payment else None) or order.created_at or timezone.now())
    return post_journal_entry(
        entry_date=eff_dt,
        source_type="ORDER_SETTLED",
        source_id=str(order.id),
        idempotency_key=f"ORDER_SETTLED:{order.id}",
        description=f"Order settlement for {order.order_number} via {gw}",
        lines=lines,
        currency=order.currency,
        fx_rate_snapshot=getattr(order, "fx_rate_snapshot", Decimal("1.000000")),
        order=order,
        payment=payment,
        posted_by=actor,
    )


def post_refund_issued_entry(
    order: Order,
    payment: Optional[Payment],
    refund: Refund,
    actor=None,
    entry_date_override: Optional[date] = None,
) -> Optional[JournalEntry]:
    """Posts balanced contra-revenue, student sub-ledger refund lines & cash outflow upon COMPLETED refund."""
    amount = _q2(refund.amount)
    if amount <= Decimal("0.00"):
        return None
    gw = payment.gateway if payment else "manual_admin"
    cash_account = _resolve_cash_account_code(gw, payment=payment)
    student_party = get_or_create_student_party(order.user)
    student_party_id = str(student_party.id) if student_party else None
    eff_dt = entry_date_override or timezone.localdate(refund.created_at or timezone.now())
    refund_lines: List[Dict[str, Any]] = [
        {
            "account_code": "4030",
            "debit": amount,
            "credit": Decimal("0.00"),
            "memo": f"Sales refund {order.order_number}",
        },
    ]
    if student_party_id:
        refund_lines.append({
            "account_code": "1113",
            "debit": Decimal("0.00"),
            "credit": amount,
            "memo": f"Student refund credited ({order.order_number})",
            "party_id": student_party_id,
        })
        refund_lines.append({
            "account_code": "1113",
            "debit": amount,
            "credit": Decimal("0.00"),
            "memo": f"Student refund disbursed via {gw}",
            "party_id": student_party_id,
        })
    refund_lines.append({
        "account_code": cash_account,
        "debit": Decimal("0.00"),
        "credit": amount,
        "memo": f"Refund disbursement via {gw}",
    })
    return post_journal_entry(
        entry_date=eff_dt,
        source_type="REFUND_ISSUED",
        source_id=str(refund.id),
        idempotency_key=f"REFUND_ISSUED:{refund.id}",
        description=f"Customer refund {refund.gateway_refund_id or refund.id} for Order {order.order_number}",
        lines=refund_lines,
        currency=order.currency,
        fx_rate_snapshot=getattr(order, "fx_rate_snapshot", Decimal("1.000000")),
        order=order,
        payment=payment,
        refund=refund,
        posted_by=actor,
    )


def post_commission_approved_entry(
    comm_record: CommissionRecord,
    net_amount: Optional[Decimal] = None,
    actor=None,
    entry_date_override: Optional[date] = None,
) -> Optional[JournalEntry]:
    """Accrues commission expense & payable when a partner commission matures to APPROVED/PAYABLE/PAID."""
    amt = _q2(net_amount if net_amount is not None else comm_record.commission_amount)
    if amt <= Decimal("0.00"):
        return None
    partner_party = get_or_create_partner_party(comm_record.partner)
    partner_party_id = str(partner_party.id) if partner_party else None
    eff_dt = entry_date_override or timezone.localdate(comm_record.approved_at or comm_record.created_at or timezone.now())
    return post_journal_entry(
        entry_date=eff_dt,
        source_type="COMMISSION_APPROVED",
        source_id=str(comm_record.id),
        idempotency_key=f"COMMISSION_APPROVED:{comm_record.id}",
        description=f"Commission accrual for order {comm_record.order.order_number} -> {comm_record.partner.partner_code}",
        lines=[
            {
                "account_code": "5020",
                "debit": amt,
                "credit": Decimal("0.00"),
                "memo": f"Affiliate commission earned ({comm_record.partner.partner_code})",
            },
            {
                "account_code": "2011",
                "debit": Decimal("0.00"),
                "credit": amt,
                "memo": f"Commission payable ({comm_record.order.order_number})",
                "party_id": partner_party_id,
            },
        ],
        order=comm_record.order,
        posted_by=actor,
    )


def post_commission_clawback_entry(
    comm_record: CommissionRecord,
    adjustment: CommissionAdjustment,
    actor=None,
    entry_date_override: Optional[date] = None,
) -> Optional[JournalEntry]:
    """Reverses accrued commission payable & expense when an APPROVED/PAYABLE/PAID commission is clawed back."""
    if adjustment.previous_status not in ("APPROVED", "PAYABLE", "PAID"):
        return None
    if adjustment.amount_delta >= Decimal("0.00"):
        return None
    amt = abs(_q2(adjustment.amount_delta))
    partner_party = get_or_create_partner_party(comm_record.partner)
    partner_party_id = str(partner_party.id) if partner_party else None
    eff_dt = entry_date_override or timezone.localdate(adjustment.created_at or timezone.now())
    return post_journal_entry(
        entry_date=eff_dt,
        source_type="COMMISSION_CLAWBACK",
        source_id=str(adjustment.id),
        idempotency_key=f"COMMISSION_CLAWBACK:{adjustment.id}",
        description=f"Commission clawback ({adjustment.adjustment_type}) for {comm_record.partner.partner_code}",
        lines=[
            {
                "account_code": "2013",
                "debit": amt,
                "credit": Decimal("0.00"),
                "memo": f"Clawback reduction on {comm_record.order.order_number}",
                "party_id": partner_party_id,
            },
            {
                "account_code": "5020",
                "debit": Decimal("0.00"),
                "credit": amt,
                "memo": f"Commission expense reversal ({comm_record.order.order_number})",
            },
        ],
        order=comm_record.order,
        posted_by=actor,
    )


def post_partner_payout_entry(
    payout: PartnerPayout,
    actor=None,
    entry_date_override: Optional[date] = None,
) -> Optional[JournalEntry]:
    """Settles Partner Commission Payable against Cash/MFS upon payout completion."""
    amt = _q2(payout.total_amount)
    if amt <= Decimal("0.00") or payout.status != "PAID":
        return None
    cash_code = _resolve_payout_cash_account_code(payout.payment_method)
    partner_party = get_or_create_partner_party(payout.partner)
    partner_party_id = str(partner_party.id) if partner_party else None
    eff_dt = entry_date_override or timezone.localdate(payout.paid_at or payout.created_at or timezone.now())
    return post_journal_entry(
        entry_date=eff_dt,
        source_type="PARTNER_PAYOUT_PAID",
        source_id=str(payout.id),
        idempotency_key=f"PARTNER_PAYOUT_PAID:{payout.id}",
        description=f"Partner payout {payout.payout_reference} to {payout.partner.partner_code}",
        lines=[
            {
                "account_code": "2012",
                "debit": amt,
                "credit": Decimal("0.00"),
                "memo": f"Commission liability settled ({payout.payout_reference})",
                "party_id": partner_party_id,
            },
            {
                "account_code": cash_code,
                "debit": Decimal("0.00"),
                "credit": amt,
                "memo": f"Cash paid via {payout.payment_method}",
            },
        ],
        payout=payout,
        posted_by=actor,
    )


def compute_trial_balance(
    *,
    period_key: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Computes aggregated Trial Balance by Account over optional period or date bounds."""
    ensure_default_chart_of_accounts()
    line_qs = JournalLine.objects.select_related("account", "journal_entry", "journal_entry__period")
    if period_key:
        line_qs = line_qs.filter(journal_entry__period__period_key=period_key.strip())
    if start_date:
        try:
            sd = datetime.strptime(start_date.strip(), "%Y-%m-%d").date()
            line_qs = line_qs.filter(journal_entry__entry_date__gte=sd)
        except ValueError:
            pass
    if end_date:
        try:
            ed = datetime.strptime(end_date.strip(), "%Y-%m-%d").date()
            line_qs = line_qs.filter(journal_entry__entry_date__lte=ed)
        except ValueError:
            pass

    agg_map: Dict[str, Dict[str, Decimal]] = {}
    for row in line_qs.values("account__code").annotate(
        total_debit=Coalesce(models.Sum("debit"), Decimal("0.00")),
        total_credit=Coalesce(models.Sum("credit"), Decimal("0.00")),
    ):
        agg_map[row["account__code"]] = {
            "debit": _q2(row["total_debit"]),
            "credit": _q2(row["total_credit"]),
        }

    all_active = list(Account.objects.select_related("parent").filter(is_active=True).order_by("code"))
    children_by_parent: Dict[str, List[Account]] = {}
    for acc in all_active:
        if acc.parent_id:
            children_by_parent.setdefault(str(acc.parent_id), []).append(acc)

    def _subtree_codes(root_acc: Account) -> List[str]:
        visited = set()
        stack = [root_acc]
        codes: List[str] = []
        while stack:
            curr = stack.pop(0)
            if str(curr.id) in visited:
                continue
            visited.add(str(curr.id))
            codes.append(curr.code)
            stack.extend(children_by_parent.get(str(curr.id), []))
        return codes

    accounts_out: List[Dict[str, Any]] = []
    grand_debit = Decimal("0.00")
    grand_credit = Decimal("0.00")

    for acc in all_active:
        sums = agg_map.get(acc.code, {"debit": Decimal("0.00"), "credit": Decimal("0.00")})
        d = sums["debit"]
        c = sums["credit"]
        grand_debit += d
        grand_credit += c
        net = (d - c) if acc.normal_balance == "DEBIT" else (c - d)

        subtree = _subtree_codes(acc)
        sub_d = sum((agg_map.get(sc, {}).get("debit", Decimal("0.00")) for sc in subtree), Decimal("0.00"))
        sub_c = sum((agg_map.get(sc, {}).get("credit", Decimal("0.00")) for sc in subtree), Decimal("0.00"))
        sub_net = (sub_d - sub_c) if acc.normal_balance == "DEBIT" else (sub_c - sub_d)

        accounts_out.append({
            "id": str(acc.id),
            "code": acc.code,
            "name": acc.name,
            "account_type": acc.account_type,
            "normal_balance": acc.normal_balance,
            "account_scope": acc.account_scope,
            "party_category": acc.party_category or "",
            "parent_code": acc.parent.code if acc.parent else None,
            "parent_name": acc.parent.name if acc.parent else None,
            "children_count": len(children_by_parent.get(str(acc.id), [])),
            "total_debit": str(d),
            "total_credit": str(c),
            "net_balance": str(net.quantize(Decimal("0.01"))),
            "rolled_up_debit": str(sub_d.quantize(Decimal("0.01"))),
            "rolled_up_credit": str(sub_c.quantize(Decimal("0.01"))),
            "rolled_up_net_balance": str(sub_net.quantize(Decimal("0.01"))),
        })

    return {
        "period_key": period_key,
        "accounts": accounts_out,
        "grand_total_debit": str(grand_debit.quantize(Decimal("0.01"))),
        "grand_total_credit": str(grand_credit.quantize(Decimal("0.01"))),
        "is_balanced": grand_debit.quantize(Decimal("0.01")) == grand_credit.quantize(Decimal("0.01")),
    }


def list_financial_periods() -> List[Dict[str, Any]]:
    """Lists all known FinancialPeriods (ensuring current month exists) with entry counts."""
    get_or_create_period_for_date(timezone.localdate())
    periods = FinancialPeriod.objects.annotate(entries_count=models.Count("journal_entries")).order_by("-period_key")
    return [
        {
            "id": str(p.id),
            "period_key": p.period_key,
            "start_date": p.start_date.isoformat(),
            "end_date": p.end_date.isoformat(),
            "status": p.status,
            "entries_count": p.entries_count,
            "closing_snapshot": p.closing_snapshot or {},
            "notes": p.notes,
            "closed_at": p.closed_at.isoformat() if p.closed_at else None,
            "closed_by": (p.closed_by.email or p.closed_by.phone) if p.closed_by else None,
        }
        for p in periods
    ]


def close_financial_period(
    period_key: str,
    actor,
    target_status: str = "CLOSED",
    notes: str = "",
    request=None,
) -> Dict[str, Any]:
    """Closes or permanently locks a monthly FinancialPeriod after verifying Trial Balance parity."""
    clean_status = (target_status or "CLOSED").strip().upper()
    if clean_status not in ("CLOSED", "LOCKED"):
        raise PorasunaException(
            code="INVALID_PERIOD_STATUS",
            message="টার্গেট স্ট্যাটাস অবশ্যই CLOSED অথবা LOCKED হতে হবে।",
            status=400,
        )
    month_date = _parse_period_key(period_key)

    with transaction.atomic():
        period = get_or_create_period_for_date(month_date)
        locked = FinancialPeriod.objects.select_for_update().get(id=period.id)
        if locked.status == "LOCKED" and clean_status != "LOCKED":
            raise PorasunaException(
                code="PERIOD_IMMUTABLE_LOCKED",
                message="একবার LOCKED করা হলে সময়কাল ডাউনগ্রেড বা আনলক করা যাবে না।",
                status=400,
            )

        tb = compute_trial_balance(period_key=locked.period_key)
        if not tb["is_balanced"]:
            raise PorasunaException(
                code="UNBALANCED_PERIOD_TRIAL_BALANCE",
                message="ট্রায়াল ব্যালেন্সে অসঙ্গতি থাকায় সময়কাল ক্লোজ করা সম্ভব নয়।",
                status=400,
            )

        now = timezone.now()
        locked.status = clean_status
        locked.closed_at = locked.closed_at or now
        locked.closed_by = actor
        if notes:
            locked.notes = notes.strip()
        locked.closing_snapshot = {
            "grand_total_debit": tb["grand_total_debit"],
            "grand_total_credit": tb["grand_total_credit"],
            "is_balanced": tb["is_balanced"],
            "accounts": [a for a in tb["accounts"] if Decimal(a["total_debit"]) > 0 or Decimal(a["total_credit"]) > 0],
            "closed_at": now.isoformat(),
        }
        locked.save(update_fields=["status", "closed_at", "closed_by", "notes", "closing_snapshot", "updated_at"])

        if actor is not None:
            AuditLog.objects.create(
                actor_user=actor,
                action=f"FINANCIAL_PERIOD_{clean_status}",
                resource_type="FinancialPeriod",
                resource_id=str(locked.id),
                ip_address=get_trusted_client_ip(request) if request is not None else "127.0.0.1",
                user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") if request is not None else "System")[:500],
                payload={
                    "period_key": locked.period_key,
                    "status": clean_status,
                    "grand_total_debit": tb["grand_total_debit"],
                    "grand_total_credit": tb["grand_total_credit"],
                    "notes": locked.notes,
                },
            )

    return {
        "id": str(locked.id),
        "period_key": locked.period_key,
        "status": locked.status,
        "closing_snapshot": locked.closing_snapshot,
        "closed_at": locked.closed_at.isoformat() if locked.closed_at else None,
    }


def list_journal_entries(
    *,
    period_key: Optional[str] = None,
    source_type: Optional[str] = None,
    account_code: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
    export_all: bool = False,
) -> Dict[str, Any]:
    """Server-paginated general ledger journal listing with debit/credit line breakdown."""
    qs = JournalEntry.objects.select_related("period", "order", "posted_by").prefetch_related("lines__account", "lines__party")
    if period_key:
        qs = qs.filter(period__period_key=period_key.strip())
    if source_type and source_type.strip().upper() != "ALL":
        qs = qs.filter(source_type=source_type.strip().upper())
    if account_code:
        qs = qs.filter(lines__account__code=account_code.strip()).distinct()
    if search and search.strip():
        q = search.strip()
        qs = qs.filter(
            models.Q(entry_number__icontains=q)
            | models.Q(description__icontains=q)
            | models.Q(source_id__icontains=q)
            | models.Q(order__order_number__icontains=q)
        )

    total = qs.count()
    safe_page = max(1, int(page or 1))
    safe_size = max(1, total) if export_all else min(max(1, int(page_size or 25)), 100)
    total_pages = max(1, (total + safe_size - 1) // safe_size)
    if safe_page > total_pages:
        safe_page = total_pages
    offset = 0 if export_all else (safe_page - 1) * safe_size

    rows = []
    ordered_qs = qs.order_by("-entry_date", "-created_at")
    iterable = ordered_qs if export_all else ordered_qs[offset : offset + safe_size]
    for entry in iterable:
        lines_data = [
            {
                "account_code": ln.account.code,
                "account_name": ln.account.name,
                "debit": str(ln.debit),
                "credit": str(ln.credit),
                "memo": ln.memo,
                "party_id": str(ln.party_id) if ln.party_id else None,
                "party_code": ln.party.party_code if ln.party else None,
                "party_name": ln.party.full_name if ln.party else None,
            }
            for ln in entry.lines.all()
        ]
        rows.append({
            "id": str(entry.id),
            "entry_number": entry.entry_number,
            "entry_date": entry.entry_date.isoformat(),
            "period_key": entry.period.period_key,
            "period_status": entry.period.status,
            "source_type": entry.source_type,
            "source_id": entry.source_id,
            "order_number": entry.order.order_number if entry.order else None,
            "description": entry.description,
            "is_adjusting": entry.is_adjusting,
            "currency": entry.currency,
            "total_debit": str(sum((Decimal(x["debit"]) for x in lines_data), Decimal("0.00"))),
            "total_credit": str(sum((Decimal(x["credit"]) for x in lines_data), Decimal("0.00"))),
            "posted_by": (entry.posted_by.email or entry.posted_by.phone) if entry.posted_by else "System Ledger",
            "lines": lines_data,
        })

    return {
        "items": rows,
        "pagination": {
            "page": safe_page,
            "page_size": safe_size,
            "total": total,
            "total_pages": total_pages,
        },
    }


def backfill_historical_ledger(allow_closed_adjustment: bool = False) -> Dict[str, int]:
    """
    Idempotently backfills double-entry JournalEntries for all historical completed orders,
    completed refunds, approved/paid commissions, clawbacks, and partner payouts.
    Safe to run multiple times without creating duplicate entries.
    """
    ensure_default_chart_of_accounts()
    stats = {
        "orders_posted": 0,
        "refunds_posted": 0,
        "commissions_posted": 0,
        "clawbacks_posted": 0,
        "payouts_posted": 0,
        "skipped_closed": 0,
    }

    for order in Order.objects.filter(order_status__in=["COMPLETED", "REFUNDED"]).prefetch_related("payments__receiving_account").order_by("created_at"):
        if JournalEntry.objects.filter(idempotency_key=f"ORDER_SETTLED:{order.id}").exists():
            continue
        pay = next((p for p in order.payments.all() if p.status in ("SUCCESS", "REFUNDED")), order.payments.first())
        try:
            res = post_order_settled_entry(order, pay)
            if res:
                stats["orders_posted"] += 1
        except PorasunaException as err:
            if err.code in ("PERIOD_CLOSED", "PERIOD_LOCKED") and not allow_closed_adjustment:
                stats["skipped_closed"] += 1
            else:
                raise

    for refund in Refund.objects.filter(status="COMPLETED").select_related("order", "payment__receiving_account").order_by("created_at"):
        if JournalEntry.objects.filter(idempotency_key=f"REFUND_ISSUED:{refund.id}").exists():
            continue
        if not refund.order:
            continue
        try:
            res = post_refund_issued_entry(refund.order, refund.payment, refund)
            if res:
                stats["refunds_posted"] += 1
        except PorasunaException as err:
            if err.code in ("PERIOD_CLOSED", "PERIOD_LOCKED") and not allow_closed_adjustment:
                stats["skipped_closed"] += 1
            else:
                raise

    for rec in CommissionRecord.objects.filter(status__in=["APPROVED", "PAYABLE", "PAID"]).select_related("order", "partner").order_by("created_at"):
        if JournalEntry.objects.filter(idempotency_key=f"COMMISSION_APPROVED:{rec.id}").exists():
            continue
        try:
            res = post_commission_approved_entry(rec)
            if res:
                stats["commissions_posted"] += 1
        except PorasunaException as err:
            if err.code in ("PERIOD_CLOSED", "PERIOD_LOCKED") and not allow_closed_adjustment:
                stats["skipped_closed"] += 1
            else:
                raise

    for adj in CommissionAdjustment.objects.filter(
        adjustment_type__in=("REFUND_CLAWBACK", "CHARGEBACK_CLAWBACK"),
        previous_status__in=("APPROVED", "PAYABLE", "PAID"),
        amount_delta__lt=Decimal("0.00"),
    ).select_related("commission_record__order", "commission_record__partner").order_by("created_at"):
        if JournalEntry.objects.filter(idempotency_key=f"COMMISSION_CLAWBACK:{adj.id}").exists():
            continue
        try:
            res = post_commission_clawback_entry(adj.commission_record, adj)
            if res:
                stats["clawbacks_posted"] += 1
        except PorasunaException as err:
            if err.code in ("PERIOD_CLOSED", "PERIOD_LOCKED") and not allow_closed_adjustment:
                stats["skipped_closed"] += 1
            else:
                raise

    for payout in PartnerPayout.objects.filter(status="PAID").select_related("partner").order_by("created_at"):
        if JournalEntry.objects.filter(idempotency_key=f"PARTNER_PAYOUT_PAID:{payout.id}").exists():
            continue
        try:
            res = post_partner_payout_entry(payout)
            if res:
                stats["payouts_posted"] += 1
        except PorasunaException as err:
            if err.code in ("PERIOD_CLOSED", "PERIOD_LOCKED") and not allow_closed_adjustment:
                stats["skipped_closed"] += 1
            else:
                raise

    party_sync = sync_parties_and_backfill_links(allow_closed_adjustment=allow_closed_adjustment)
    stats.update(party_sync)
    return stats


def sync_parties_and_backfill_links(allow_closed_adjustment: bool = False) -> Dict[str, int]:
    """
    Idempotently creates AccountingParty profiles for Users with orders/payments & ReferralPartners,
    links untagged historical control-account JournalLines to their corresponding parties,
    and adds balanced Student Control sub-ledger memo entries for pre-existing orders/refunds lacking them.
    """
    ensure_default_chart_of_accounts()
    counters = {
        "parties_synced": 0,
        "lines_linked": 0,
        "subledger_entries_added": 0,
    }

    for order in Order.objects.select_related("user").filter(order_status__in=("COMPLETED", "REFUNDED")).order_by("created_at"):
        party = get_or_create_student_party(order.user)
        if not party:
            continue
        counters["parties_synced"] += 1

        je = JournalEntry.objects.filter(idempotency_key=f"ORDER_SETTLED:{order.id}").prefetch_related("lines__account").first()
        if not je:
            continue
        has_student_sub_lines = any(ln.account.code in ("1111", "1112", "1110") for ln in je.lines.all())
        if has_student_sub_lines:
            updated = JournalLine.objects.filter(
                journal_entry=je,
                account__code__in=("1110", "1111", "1112"),
                party__isnull=True,
            ).update(party=party)
            counters["lines_linked"] += updated
        else:
            backfill_key = f"SUBLEDGER_ORDER:{order.id}"
            if not JournalEntry.objects.filter(idempotency_key=backfill_key).exists():
                pay = order.payments.filter(status__in=("SUCCESS", "REFUNDED")).first() or order.payments.first()
                amt = _q2(pay.amount if pay else order.payable_amount)
                if amt > Decimal("0.00"):
                    try:
                        post_journal_entry(
                            entry_date=je.entry_date,
                            source_type="SUBLEDGER_BACKFILL",
                            source_id=str(order.id),
                            idempotency_key=backfill_key,
                            description=f"Student sub-ledger recognition for {order.order_number}",
                            lines=[
                                {"account_code": "1111", "debit": amt, "credit": Decimal("0.00"), "memo": f"Order {order.order_number} billed", "party_id": str(party.id)},
                                {"account_code": "1112", "debit": Decimal("0.00"), "credit": amt, "memo": f"Order {order.order_number} settled", "party_id": str(party.id)},
                            ],
                            is_adjusting=True,
                            allow_closed_adjustment=allow_closed_adjustment,
                            currency=order.currency,
                            order=order,
                            payment=pay,
                        )
                        counters["subledger_entries_added"] += 1
                    except PorasunaException as err:
                        if err.code not in ("PERIOD_CLOSED", "PERIOD_LOCKED"):
                            raise

    for refund in Refund.objects.filter(status="COMPLETED").select_related("order__user", "payment").order_by("created_at"):
        if not refund.order or not refund.order.user:
            continue
        party = get_or_create_student_party(refund.order.user)
        if not party:
            continue
        je = JournalEntry.objects.filter(idempotency_key=f"REFUND_ISSUED:{refund.id}").prefetch_related("lines__account").first()
        if not je:
            continue
        has_ref_sub = any(ln.account.code in ("1113", "1110") for ln in je.lines.all())
        if has_ref_sub:
            updated = JournalLine.objects.filter(
                journal_entry=je,
                account__code__in=("1113", "1110"),
                party__isnull=True,
            ).update(party=party)
            counters["lines_linked"] += updated
        else:
            backfill_key = f"SUBLEDGER_REFUND:{refund.id}"
            amt = _q2(refund.amount)
            if amt > Decimal("0.00") and not JournalEntry.objects.filter(idempotency_key=backfill_key).exists():
                try:
                    post_journal_entry(
                        entry_date=je.entry_date,
                        source_type="SUBLEDGER_BACKFILL",
                        source_id=str(refund.id),
                        idempotency_key=backfill_key,
                        description=f"Student refund sub-ledger entry for {refund.order.order_number}",
                        lines=[
                            {"account_code": "1113", "debit": Decimal("0.00"), "credit": amt, "memo": f"Refund credited ({refund.order.order_number})", "party_id": str(party.id)},
                            {"account_code": "1113", "debit": amt, "credit": Decimal("0.00"), "memo": f"Refund disbursed ({refund.order.order_number})", "party_id": str(party.id)},
                        ],
                        is_adjusting=True,
                        allow_closed_adjustment=allow_closed_adjustment,
                        currency=refund.order.currency,
                        order=refund.order,
                        payment=refund.payment,
                        refund=refund,
                    )
                    counters["subledger_entries_added"] += 1
                except PorasunaException as err:
                    if err.code not in ("PERIOD_CLOSED", "PERIOD_LOCKED"):
                        raise

    for partner in ReferralPartner.objects.select_related("user").all():
        get_or_create_partner_party(partner)

    for rec in CommissionRecord.objects.filter(status__in=("APPROVED", "PAYABLE", "PAID", "REVERSED", "REJECTED")).select_related("partner", "order"):
        partner_party = get_or_create_partner_party(rec.partner)
        if not partner_party:
            continue
        je = JournalEntry.objects.filter(idempotency_key=f"COMMISSION_APPROVED:{rec.id}").first()
        if je:
            counters["lines_linked"] += JournalLine.objects.filter(
                journal_entry=je,
                account__code__in=("2010", "2011", "2012", "2013"),
                party__isnull=True,
            ).update(party=partner_party)

    for adj in CommissionAdjustment.objects.select_related("commission_record__partner", "partner"):
        partner = adj.partner or (adj.commission_record.partner if adj.commission_record else None)
        partner_party = get_or_create_partner_party(partner)
        if not partner_party:
            continue
        je_qs = JournalEntry.objects.filter(
            source_id=str(adj.id),
            source_type__in=("COMMISSION_CLAWBACK", "COMMISSION_ADJUSTMENT"),
        )
        counters["lines_linked"] += JournalLine.objects.filter(
            journal_entry__in=je_qs,
            account__code__in=("2010", "2011", "2012", "2013"),
            party__isnull=True,
        ).update(party=partner_party)

    for payout in PartnerPayout.objects.filter(status="PAID").select_related("partner"):
        partner_party = get_or_create_partner_party(payout.partner)
        if not partner_party:
            continue
        je = JournalEntry.objects.filter(idempotency_key=f"PARTNER_PAYOUT_PAID:{payout.id}").first()
        if je:
            counters["lines_linked"] += JournalLine.objects.filter(
                journal_entry=je,
                account__code__in=("2010", "2011", "2012", "2013"),
                party__isnull=True,
            ).update(party=partner_party)

    return counters
