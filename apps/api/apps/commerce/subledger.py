# -*- coding: utf-8 -*-
"""
apps/commerce/subledger.py
Individual General Ledger Account Engine, Account Hierarchy CRUD,
Party Sub-Ledger Management, Date-Preset Filtering, Reconciliation & Unified Search.
Reuses JournalEntry / JournalLine from double-entry accounting without duplicating records.
"""

import uuid
from datetime import date, timedelta
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple

from django.db import models, transaction
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.commerce.accounting import (
    DEFAULT_CONTROL_ACCOUNT_BY_CATEGORY,
    _q2,
    ensure_default_chart_of_accounts,
    post_journal_entry,
)
from apps.commerce.finance import _parse_iso_date
from apps.commerce.models import (
    Account,
    AccountingParty,
    JournalEntry,
    JournalLine,
)
from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.models import AuditLog
from apps.core_platform.network import get_trusted_client_ip


VALID_PARTY_CATEGORIES = {"STUDENT", "PARTNER", "CUSTOMER", "VENDOR", "EMPLOYEE", "OTHER"}
VALID_PARTY_STATUSES = {"ACTIVE", "INACTIVE"}
VALID_ACCOUNT_TYPES = {"ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"}
VALID_NORMAL_BALANCES = {"DEBIT", "CREDIT"}
VALID_ACCOUNT_SCOPES = {"GL", "CONTROL", "SUB_LEDGER"}

CATEGORY_CODE_PREFIX: Dict[str, str] = {
    "STUDENT": "STU",
    "PARTNER": "PTR",
    "CUSTOMER": "CUS",
    "VENDOR": "VND",
    "EMPLOYEE": "EMP",
    "OTHER": "OTH",
}

DEFAULT_NORMAL_BY_TYPE: Dict[str, str] = {
    "ASSET": "DEBIT",
    "EXPENSE": "DEBIT",
    "LIABILITY": "CREDIT",
    "EQUITY": "CREDIT",
    "REVENUE": "CREDIT",
}


def resolve_ledger_date_range(
    date_preset: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
) -> Tuple[str, Optional[date], Optional[date]]:
    """
    Resolves preset (today, yesterday, this_week, this_month, previous_month, this_year, all, custom)
    or explicit ISO date bounds into (normalized_preset, start_date, end_date).
    """
    today = timezone.localdate()
    parsed_from = _parse_iso_date(date_from)
    parsed_to = _parse_iso_date(date_to)
    preset = (date_preset or "").strip().lower()

    if parsed_from or parsed_to or preset == "custom":
        s_d = parsed_from or parsed_to or today
        e_d = parsed_to or parsed_from or today
        if s_d > e_d:
            raise PorasunaException(
                code="INVALID_DATE_RANGE",
                message="শুরুর তারিখ শেষের তারিখের পর হতে পারবে না।",
                status=400,
            )
        return "custom", s_d, e_d

    if not preset or preset in ("all", "all_time"):
        return "all", None, None
    if preset == "today":
        return "today", today, today
    if preset == "yesterday":
        y = today - timedelta(days=1)
        return "yesterday", y, y
    if preset == "this_week":
        s_d = today - timedelta(days=today.weekday())
        return "this_week", s_d, today
    if preset == "this_month":
        return "this_month", today.replace(day=1), today
    if preset == "previous_month":
        first_this = today.replace(day=1)
        last_prev = first_this - timedelta(days=1)
        return "previous_month", last_prev.replace(day=1), last_prev
    if preset == "this_year":
        return "this_year", today.replace(month=1, day=1), today

    raise PorasunaException(
        code="INVALID_DATE_PRESET",
        message=f"অবৈধ ডেট ফিল্টার '{date_preset}'।",
        status=400,
    )


def _format_signed_balance(net: Decimal, normal_balance: str) -> Dict[str, str]:
    q_net = net.quantize(Decimal("0.01"))
    abs_val = abs(q_net).quantize(Decimal("0.01"))
    if q_net == Decimal("0.00"):
        side = "DR" if normal_balance == "DEBIT" else "CR"
    elif normal_balance == "DEBIT":
        side = "DR" if q_net > Decimal("0.00") else "CR"
    else:
        side = "CR" if q_net > Decimal("0.00") else "DR"
    return {
        "signed": str(q_net),
        "abs": str(abs_val),
        "side": side,
    }


def _account_descendant_ids(root: Account, include_children: bool = True) -> List[uuid.UUID]:
    if not include_children:
        return [root.id]
    all_rows = list(Account.objects.values("id", "parent_id"))
    children_map: Dict[Optional[uuid.UUID], List[uuid.UUID]] = {}
    for r in all_rows:
        children_map.setdefault(r["parent_id"], []).append(r["id"])
    collected: List[uuid.UUID] = []
    seen = set()
    queue = [root.id]
    while queue:
        cid = queue.pop(0)
        if cid in seen:
            continue
        seen.add(cid)
        collected.append(cid)
        queue.extend(children_map.get(cid, []))
    return collected


def _extract_entry_reference(entry: JournalEntry) -> str:
    if entry.payment_id and entry.payment:
        if entry.payment.transaction_id:
            return entry.payment.transaction_id
        if entry.payment.payment_id:
            return entry.payment.payment_id
    if entry.payout_id and entry.payout and entry.payout.payout_reference:
        return entry.payout.payout_reference
    if entry.refund_id and entry.refund:
        if entry.refund.gateway_refund_id:
            return entry.refund.gateway_refund_id
        return f"REF-{str(entry.refund.id)[:8].upper()}"
    if entry.order_id and entry.order and entry.order.order_number:
        return entry.order.order_number
    return entry.source_id or entry.entry_number


def _extract_counter_accounts(line: JournalLine) -> Tuple[str, List[Dict[str, str]]]:
    other_lines = [ln for ln in line.journal_entry.lines.all() if ln.id != line.id]
    # Prefer opposite-side legs for clear "cash vs revenue / payable vs cash" display
    if line.debit > Decimal("0.00"):
        opposite = [ln for ln in other_lines if ln.credit > Decimal("0.00")]
    else:
        opposite = [ln for ln in other_lines if ln.debit > Decimal("0.00")]
    chosen = opposite or other_lines
    formatted_items: List[Dict[str, str]] = []
    label_parts: List[str] = []
    for ol in chosen:
        side = "CR" if ol.credit > Decimal("0.00") else "DR"
        amt = ol.credit if ol.credit > Decimal("0.00") else ol.debit
        formatted_items.append({
            "account_code": ol.account.code,
            "account_name": ol.account.name,
            "side": side,
            "amount": str(_q2(amt)),
            "party_code": ol.party.party_code if ol.party else "",
            "party_name": ol.party.full_name if ol.party else "",
        })
        label_parts.append(f"{ol.account.code} {ol.account.name} ({side})")
    return ", ".join(label_parts) if label_parts else "-", formatted_items


def _build_ledger_rows_and_summary(
    *,
    base_qs,
    normal_balance: str,
    date_preset: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    transaction_id: Optional[str] = None,
    voucher_number: Optional[str] = None,
    source_type: Optional[str] = None,
    dc_side: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
    export_all: bool = False,
) -> Dict[str, Any]:
    """
    Core chronological double-entry ledger builder shared between Account Ledger & Party Sub-Ledger.
    Computes accurate date-window Opening Balance, true per-row Running Balance, Totals & Pagination.
    """
    resolved_preset, start_d, end_d = resolve_ledger_date_range(date_preset, date_from, date_to)

    # 1. Exact historical Opening Balance strictly prior to start_d
    opening_net = Decimal("0.00")
    if start_d is not None:
        pre_agg = base_qs.filter(journal_entry__entry_date__lt=start_d).aggregate(
            pre_debit=Coalesce(models.Sum("debit"), Decimal("0.00")),
            pre_credit=Coalesce(models.Sum("credit"), Decimal("0.00")),
        )
        pre_d = _q2(pre_agg["pre_debit"])
        pre_c = _q2(pre_agg["pre_credit"])
        opening_net = (pre_d - pre_c) if normal_balance == "DEBIT" else (pre_c - pre_d)

    # 2. Fetch all lines inside date range in strict chronological order
    period_qs = base_qs
    if start_d is not None:
        period_qs = period_qs.filter(journal_entry__entry_date__gte=start_d)
    if end_d is not None:
        period_qs = period_qs.filter(journal_entry__entry_date__lte=end_d)

    period_lines = list(
        period_qs.select_related(
            "account",
            "party",
            "journal_entry",
            "journal_entry__period",
            "journal_entry__order",
            "journal_entry__payment",
            "journal_entry__refund",
            "journal_entry__payout",
            "journal_entry__posted_by",
        )
        .prefetch_related("journal_entry__lines__account", "journal_entry__lines__party")
        .order_by("journal_entry__entry_date", "journal_entry__created_at", "id")
    )

    running_net = opening_net
    period_total_debit = Decimal("0.00")
    period_total_credit = Decimal("0.00")
    chronological_rows: List[Dict[str, Any]] = []

    for ln in period_lines:
        d = _q2(ln.debit)
        c = _q2(ln.credit)
        period_total_debit += d
        period_total_credit += c
        running_net += (d - c) if normal_balance == "DEBIT" else (c - d)
        bal_info = _format_signed_balance(running_net, normal_balance)

        je = ln.journal_entry
        ref_id = _extract_entry_reference(je)
        rel_summary, rel_items = _extract_counter_accounts(ln)
        narration = je.description or ""
        if ln.memo and ln.memo.strip() and ln.memo.strip() not in narration:
            narration = f"{narration} — {ln.memo.strip()}" if narration else ln.memo.strip()

        chronological_rows.append({
            "line_id": str(ln.id),
            "journal_entry_id": str(je.id),
            "transaction_date": je.entry_date.isoformat(),
            "created_at": je.created_at.isoformat(),
            "voucher_number": je.entry_number,
            "transaction_id": ref_id,
            "order_number": je.order.order_number if je.order else None,
            "source_type": je.source_type,
            "source_id": je.source_id,
            "period_key": je.period.period_key,
            "account_code": ln.account.code,
            "account_name": ln.account.name,
            "related_account": rel_summary,
            "related_accounts": rel_items,
            "description": narration,
            "memo": ln.memo,
            "party_id": str(ln.party_id) if ln.party_id else None,
            "party_code": ln.party.party_code if ln.party else None,
            "party_name": ln.party.full_name if ln.party else None,
            "party_category": ln.party.category if ln.party else None,
            "debit": str(d),
            "credit": str(c),
            "side": "DEBIT" if d > Decimal("0.00") else "CREDIT",
            "running_balance": bal_info["abs"],
            "running_balance_signed": bal_info["signed"],
            "running_balance_side": bal_info["side"],
            "is_adjusting": je.is_adjusting,
        })

    closing_net = running_net

    # 3. Apply secondary narrowing filters while keeping each row's true chronological running_balance
    trx_q = (transaction_id or "").strip().lower()
    voucher_q = (voucher_number or "").strip().lower()
    src_q = (source_type or "").strip().upper()
    side_q = (dc_side or "").strip().upper()

    filtered = chronological_rows
    has_secondary_filter = False
    if trx_q:
        has_secondary_filter = True
        filtered = [
            r for r in filtered
            if trx_q in (r["transaction_id"] or "").lower()
            or trx_q in (r["order_number"] or "").lower()
            or trx_q in (r["source_id"] or "").lower()
            or trx_q in (r["description"] or "").lower()
        ]
    if voucher_q:
        has_secondary_filter = True
        filtered = [r for r in filtered if voucher_q in (r["voucher_number"] or "").lower()]
    if src_q and src_q != "ALL":
        has_secondary_filter = True
        filtered = [r for r in filtered if r["source_type"] == src_q]
    if side_q in ("DEBIT", "CREDIT", "DR", "CR"):
        has_secondary_filter = True
        target_side = "DEBIT" if side_q in ("DEBIT", "DR") else "CREDIT"
        filtered = [r for r in filtered if r["side"] == target_side]

    filtered_debit = sum((_q2(r["debit"]) for r in filtered), Decimal("0.00"))
    filtered_credit = sum((_q2(r["credit"]) for r in filtered), Decimal("0.00"))

    # 4. Paginate cleanly
    total_filtered = len(filtered)
    safe_page = max(1, int(page or 1))
    safe_size = max(1, total_filtered) if export_all else min(max(1, int(page_size or 50)), 200)
    total_pages = max(1, (total_filtered + safe_size - 1) // safe_size)
    if safe_page > total_pages:
        safe_page = total_pages
    offset = 0 if export_all else (safe_page - 1) * safe_size
    page_rows = filtered if export_all else filtered[offset : offset + safe_size]

    open_info = _format_signed_balance(opening_net, normal_balance)
    close_info = _format_signed_balance(closing_net, normal_balance)

    return {
        "date_filter": {
            "preset": resolved_preset,
            "date_from": start_d.isoformat() if start_d else None,
            "date_to": end_d.isoformat() if end_d else None,
            "has_secondary_filter": has_secondary_filter,
        },
        "summary": {
            "normal_balance": normal_balance,
            "opening_balance": open_info["abs"],
            "opening_balance_signed": open_info["signed"],
            "opening_balance_side": open_info["side"],
            "total_debit": str(period_total_debit.quantize(Decimal("0.01"))),
            "total_credit": str(period_total_credit.quantize(Decimal("0.01"))),
            "closing_balance": close_info["abs"],
            "closing_balance_signed": close_info["signed"],
            "closing_balance_side": close_info["side"],
            "transaction_count": len(chronological_rows),
            "filtered_transaction_count": total_filtered,
            "filtered_total_debit": str(filtered_debit.quantize(Decimal("0.01"))),
            "filtered_total_credit": str(filtered_credit.quantize(Decimal("0.01"))),
        },
        "transactions": page_rows,
        "pagination": {
            "page": safe_page,
            "page_size": safe_size,
            "total": total_filtered,
            "total_pages": total_pages,
        },
    }


def get_account_ledger(
    account_code_or_id: str,
    *,
    include_children: bool = True,
    date_preset: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    transaction_id: Optional[str] = None,
    voucher_number: Optional[str] = None,
    source_type: Optional[str] = None,
    dc_side: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
    export_all: bool = False,
) -> Dict[str, Any]:
    """Returns full individual GL or Child/Control account statement with opening/running/closing balances."""
    ensure_default_chart_of_accounts()
    key = (account_code_or_id or "").strip()
    account = Account.objects.select_related("parent").filter(code=key).first()
    if not account:
        try:
            uid = uuid.UUID(key)
            account = Account.objects.select_related("parent").filter(id=uid).first()
        except ValueError:
            account = None
    if not account:
        raise PorasunaException(
            code="ACCOUNT_NOT_FOUND",
            message=f"অ্যাকাউন্ট '{key}' পাওয়া যায়নি।",
            status=404,
        )

    child_accounts = list(Account.objects.filter(parent=account, is_active=True).order_by("code"))
    target_ids = _account_descendant_ids(account, include_children=include_children)
    base_qs = JournalLine.objects.filter(account_id__in=target_ids)

    payload = _build_ledger_rows_and_summary(
        base_qs=base_qs,
        normal_balance=account.normal_balance,
        date_preset=date_preset,
        date_from=date_from,
        date_to=date_to,
        transaction_id=transaction_id,
        voucher_number=voucher_number,
        source_type=source_type,
        dc_side=dc_side,
        page=page,
        page_size=page_size,
        export_all=export_all,
    )

    breadcrumbs = []
    curr = account.parent
    visited = {account.id}
    while curr and curr.id not in visited:
        visited.add(curr.id)
        breadcrumbs.insert(0, {"code": curr.code, "name": curr.name, "account_scope": curr.account_scope})
        curr = curr.parent

    payload["account"] = {
        "id": str(account.id),
        "code": account.code,
        "name": account.name,
        "account_type": account.account_type,
        "normal_balance": account.normal_balance,
        "account_scope": account.account_scope,
        "party_category": account.party_category or "",
        "description": account.description,
        "is_system": account.is_system,
        "is_active": account.is_active,
        "include_children": include_children,
        "parent": (
            {"id": str(account.parent.id), "code": account.parent.code, "name": account.parent.name}
            if account.parent
            else None
        ),
        "ancestors": breadcrumbs,
        "children": [
            {
                "id": str(ch.id),
                "code": ch.code,
                "name": ch.name,
                "account_scope": ch.account_scope,
                "party_category": ch.party_category or "",
            }
            for ch in child_accounts
        ],
    }
    return payload


def create_chart_account(
    *,
    code: str,
    name: str,
    account_type: str,
    normal_balance: Optional[str] = None,
    account_scope: str = "GL",
    party_category: str = "",
    parent_code: Optional[str] = None,
    description: str = "",
    actor=None,
    request=None,
) -> Dict[str, Any]:
    """Creates a new custom GL, Control, or Child Sub-Ledger account cleanly inside CoA hierarchy."""
    ensure_default_chart_of_accounts()
    clean_code = (code or "").strip().upper()
    clean_name = (name or "").strip()
    clean_type = (account_type or "").strip().upper()
    clean_scope = (account_scope or "GL").strip().upper()
    clean_cat = (party_category or "").strip().upper()

    if not clean_code or len(clean_code) > 20:
        raise PorasunaException(code="INVALID_ACCOUNT_CODE", message="বৈধ অ্যাকাউন্ট কোড (সর্বোচ্চ ২০ অক্ষর) দিন।", status=400)
    if not clean_name:
        raise PorasunaException(code="INVALID_ACCOUNT_NAME", message="অ্যাকাউন্টের নাম আবশ্যক।", status=400)
    if clean_type not in VALID_ACCOUNT_TYPES:
        raise PorasunaException(code="INVALID_ACCOUNT_TYPE", message="অবৈধ অ্যাকাউন্ট ধরন।", status=400)
    if clean_scope not in VALID_ACCOUNT_SCOPES:
        raise PorasunaException(code="INVALID_ACCOUNT_SCOPE", message="অবৈধ অ্যাকাউন্ট স্কোপ।", status=400)
    if clean_cat and clean_cat not in VALID_PARTY_CATEGORIES:
        raise PorasunaException(code="INVALID_PARTY_CATEGORY", message="অবৈধ পার্টি ক্যাটাগরি।", status=400)

    clean_normal = (normal_balance or DEFAULT_NORMAL_BY_TYPE[clean_type]).strip().upper()
    if clean_normal not in VALID_NORMAL_BALANCES:
        raise PorasunaException(code="INVALID_NORMAL_BALANCE", message="Normal balance অবশ্যই DEBIT অথবা CREDIT হতে হবে।", status=400)

    if Account.objects.filter(code=clean_code).exists():
        raise PorasunaException(code="ACCOUNT_CODE_EXISTS", message=f"অ্যাকাউন্ট কোড '{clean_code}' ইতোমধ্যে বিদ্যমান।", status=400)

    parent_obj = None
    if parent_code and parent_code.strip():
        parent_obj = Account.objects.filter(code=parent_code.strip()).first()
        if not parent_obj:
            raise PorasunaException(code="PARENT_ACCOUNT_NOT_FOUND", message=f"প্যারেন্ট অ্যাকাউন্ট '{parent_code}' পাওয়া যায়নি।", status=404)
        if not clean_cat and parent_obj.party_category:
            clean_cat = parent_obj.party_category

    with transaction.atomic():
        acc = Account.objects.create(
            code=clean_code,
            name=clean_name[:150],
            account_type=clean_type,
            normal_balance=clean_normal,
            account_scope=clean_scope,
            party_category=clean_cat,
            parent=parent_obj,
            description=(description or "").strip(),
            is_system=False,
            is_active=True,
        )
        if actor is not None:
            AuditLog.objects.create(
                actor_user=actor,
                action="CHART_ACCOUNT_CREATE",
                resource_type="Account",
                resource_id=str(acc.id),
                ip_address=get_trusted_client_ip(request) if request else "127.0.0.1",
                user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") if request else "System")[:500],
                payload={
                    "code": acc.code,
                    "name": acc.name,
                    "account_type": acc.account_type,
                    "account_scope": acc.account_scope,
                    "party_category": acc.party_category,
                    "parent_code": parent_obj.code if parent_obj else None,
                },
            )

    return _serialize_account(acc)


def update_chart_account(
    code: str,
    *,
    name: Optional[str] = None,
    parent_code: Optional[str] = None,
    clear_parent: bool = False,
    account_scope: Optional[str] = None,
    party_category: Optional[str] = None,
    description: Optional[str] = None,
    is_active: Optional[bool] = None,
    actor=None,
    request=None,
) -> Dict[str, Any]:
    """Updates an Account's name, parent hierarchy (cycle-checked), scope, party category or active flag."""
    ensure_default_chart_of_accounts()
    acc = Account.objects.select_related("parent").filter(code=(code or "").strip()).first()
    if not acc:
        raise PorasunaException(code="ACCOUNT_NOT_FOUND", message=f"অ্যাকাউন্ট '{code}' পাওয়া যায়নি।", status=404)

    changed: List[str] = []
    if name is not None:
        clean_name = name.strip()
        if not clean_name:
            raise PorasunaException(code="INVALID_ACCOUNT_NAME", message="অ্যাকাউন্টের নাম খালি রাখা যাবে না।", status=400)
        acc.name = clean_name[:150]
        changed.append("name")

    if account_scope is not None:
        sc = account_scope.strip().upper()
        if sc not in VALID_ACCOUNT_SCOPES:
            raise PorasunaException(code="INVALID_ACCOUNT_SCOPE", message="অবৈধ অ্যাকাউন্ট স্কোপ।", status=400)
        acc.account_scope = sc
        changed.append("account_scope")

    if party_category is not None:
        cat = party_category.strip().upper()
        if cat and cat not in VALID_PARTY_CATEGORIES:
            raise PorasunaException(code="INVALID_PARTY_CATEGORY", message="অবৈধ পার্টি ক্যাটাগরি।", status=400)
        acc.party_category = cat
        changed.append("party_category")

    if description is not None:
        acc.description = description.strip()
        changed.append("description")

    if is_active is not None:
        if acc.is_system and not is_active:
            raise PorasunaException(code="SYSTEM_ACCOUNT_IMMUTABLE", message="সিস্টেম অ্যাকাউন্ট নিষ্ক্রিয় করা যাবে না।", status=400)
        acc.is_active = bool(is_active)
        changed.append("is_active")

    if clear_parent:
        acc.parent = None
        changed.append("parent")
    elif parent_code is not None and parent_code.strip():
        parent_obj = Account.objects.select_related("parent").filter(code=parent_code.strip()).first()
        if not parent_obj:
            raise PorasunaException(code="PARENT_ACCOUNT_NOT_FOUND", message=f"প্যারেন্ট অ্যাকাউন্ট '{parent_code}' পাওয়া যায়নি।", status=404)
        # Prevent self-reference or cycles in parent hierarchy
        cursor = parent_obj
        seen = {acc.id}
        while cursor:
            if cursor.id in seen:
                raise PorasunaException(
                    code="CIRCULAR_ACCOUNT_HIERARCHY",
                    message="সার্কুলার প্যারেন্ট-চাইল্ড সম্পর্ক অনুমোদিত নয়।",
                    status=400,
                )
            seen.add(cursor.id)
            cursor = cursor.parent
        acc.parent = parent_obj
        changed.append("parent")

    if changed:
        acc.save(update_fields=changed)
        if actor is not None:
            AuditLog.objects.create(
                actor_user=actor,
                action="CHART_ACCOUNT_UPDATE",
                resource_type="Account",
                resource_id=str(acc.id),
                ip_address=get_trusted_client_ip(request) if request else "127.0.0.1",
                user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") if request else "System")[:500],
                payload={"code": acc.code, "updated_fields": changed},
            )

    return _serialize_account(acc)


def _serialize_account(acc: Account) -> Dict[str, Any]:
    return {
        "id": str(acc.id),
        "code": acc.code,
        "name": acc.name,
        "account_type": acc.account_type,
        "normal_balance": acc.normal_balance,
        "account_scope": acc.account_scope,
        "party_category": acc.party_category or "",
        "parent_code": acc.parent.code if acc.parent else None,
        "parent_name": acc.parent.name if acc.parent else None,
        "description": acc.description,
        "is_system": acc.is_system,
        "is_active": acc.is_active,
    }


def _next_category_party_code(category: str) -> str:
    prefix = CATEGORY_CODE_PREFIX.get(category, "PTY")
    existing_codes = set(
        AccountingParty.objects.filter(party_code__startswith=f"{prefix}-").values_list("party_code", flat=True)
    )
    seq = 1
    while f"{prefix}-{seq:05d}" in existing_codes:
        seq += 1
    return f"{prefix}-{seq:05d}"


def list_parties(
    *,
    category: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    control_account_code: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
    export_all: bool = False,
) -> Dict[str, Any]:
    """Lists party sub-ledger profiles with live computed Debit, Credit & Current Balance from JournalLines."""
    ensure_default_chart_of_accounts()
    qs = AccountingParty.objects.select_related("control_account", "user", "partner").all()

    cat_q = (category or "").strip().upper()
    if cat_q and cat_q != "ALL":
        qs = qs.filter(category=cat_q)
    st_q = (status or "").strip().upper()
    if st_q and st_q != "ALL":
        qs = qs.filter(status=st_q)
    if control_account_code and control_account_code.strip():
        qs = qs.filter(control_account__code=control_account_code.strip())
    if search and search.strip():
        q = search.strip()
        qs = qs.filter(
            models.Q(party_code__icontains=q)
            | models.Q(full_name__icontains=q)
            | models.Q(contact_number__icontains=q)
            | models.Q(email__icontains=q)
            | models.Q(reference_number__icontains=q)
        )

    qs = qs.order_by("category", "party_code")
    total = qs.count()
    safe_page = max(1, int(page or 1))
    safe_size = max(1, total) if export_all else min(max(1, int(page_size or 50)), 200)
    total_pages = max(1, (total + safe_size - 1) // safe_size)
    if safe_page > total_pages:
        safe_page = total_pages
    offset = 0 if export_all else (safe_page - 1) * safe_size

    parties = list(qs if export_all else qs[offset : offset + safe_size])
    party_ids = [p.id for p in parties]

    agg_map: Dict[uuid.UUID, Dict[str, Any]] = {}
    if party_ids:
        for row in (
            JournalLine.objects.filter(party_id__in=party_ids)
            .values("party_id")
            .annotate(
                total_debit=Coalesce(models.Sum("debit"), Decimal("0.00")),
                total_credit=Coalesce(models.Sum("credit"), Decimal("0.00")),
                tx_count=models.Count("id"),
            )
        ):
            agg_map[row["party_id"]] = {
                "debit": _q2(row["total_debit"]),
                "credit": _q2(row["total_credit"]),
                "tx_count": int(row["tx_count"] or 0),
            }

    category_counts = {
        row["category"]: row["count"]
        for row in AccountingParty.objects.values("category").annotate(count=models.Count("id"))
    }

    items: List[Dict[str, Any]] = []
    for p in parties:
        stats = agg_map.get(p.id, {"debit": Decimal("0.00"), "credit": Decimal("0.00"), "tx_count": 0})
        normal = p.control_account.normal_balance if p.control_account else (
            "CREDIT" if p.category in ("PARTNER", "VENDOR", "EMPLOYEE") else "DEBIT"
        )
        net = (stats["debit"] - stats["credit"]) if normal == "DEBIT" else (stats["credit"] - stats["debit"])
        bal_info = _format_signed_balance(net, normal)
        items.append({
            "id": str(p.id),
            "party_code": p.party_code,
            "full_name": p.full_name,
            "category": p.category,
            "contact_number": p.contact_number,
            "email": p.email,
            "address": p.address,
            "reference_number": p.reference_number,
            "status": p.status,
            "opening_balance": str(_q2(p.opening_balance)),
            "opening_balance_type": p.opening_balance_type,
            "opening_balance_date": p.opening_balance_date.isoformat() if p.opening_balance_date else None,
            "control_account_code": p.control_account.code if p.control_account else None,
            "control_account_name": p.control_account.name if p.control_account else None,
            "normal_balance": normal,
            "total_debit": str(stats["debit"]),
            "total_credit": str(stats["credit"]),
            "current_balance": bal_info["abs"],
            "current_balance_signed": bal_info["signed"],
            "current_balance_side": bal_info["side"],
            "transaction_count": stats["tx_count"],
            "user_id": str(p.user_id) if p.user_id else None,
            "partner_id": str(p.partner_id) if p.partner_id else None,
            "created_at": p.created_at.isoformat(),
        })

    return {
        "items": items,
        "category_counts": category_counts,
        "pagination": {
            "page": safe_page,
            "page_size": safe_size,
            "total": total,
            "total_pages": total_pages,
        },
    }


def create_party(
    *,
    full_name: str,
    category: str,
    party_code: Optional[str] = None,
    contact_number: str = "",
    email: str = "",
    address: str = "",
    reference_number: str = "",
    status: str = "ACTIVE",
    control_account_code: Optional[str] = None,
    opening_balance: Decimal = Decimal("0.00"),
    opening_balance_type: Optional[str] = None,
    opening_balance_date: Optional[str] = None,
    notes: str = "",
    actor=None,
    request=None,
) -> Dict[str, Any]:
    """Creates a Party profile and posts an optional balanced Opening Balance journal entry."""
    accounts = ensure_default_chart_of_accounts()
    clean_name = (full_name or "").strip()
    clean_cat = (category or "").strip().upper()
    clean_status = (status or "ACTIVE").strip().upper()

    if not clean_name:
        raise PorasunaException(code="PARTY_NAME_REQUIRED", message="পার্টির পূর্ণ নাম আবশ্যক।", status=400)
    if clean_cat not in VALID_PARTY_CATEGORIES:
        raise PorasunaException(code="INVALID_PARTY_CATEGORY", message="অবৈধ পার্টি ক্যাটাগরি।", status=400)
    if clean_status not in VALID_PARTY_STATUSES:
        raise PorasunaException(code="INVALID_PARTY_STATUS", message="স্ট্যাটাস অবশ্যই ACTIVE অথবা INACTIVE হতে হবে।", status=400)

    clean_code = (party_code or "").strip().upper() or _next_category_party_code(clean_cat)
    if AccountingParty.objects.filter(party_code=clean_code).exists():
        raise PorasunaException(code="PARTY_CODE_EXISTS", message=f"পার্টি আইডি '{clean_code}' ইতোমধ্যে বিদ্যমান।", status=400)

    target_ctrl_code = (control_account_code or "").strip() or DEFAULT_CONTROL_ACCOUNT_BY_CATEGORY.get(clean_cat, "1120")
    ctrl_acc = Account.objects.filter(code=target_ctrl_code, is_active=True).first() or accounts.get(target_ctrl_code)
    if not ctrl_acc:
        raise PorasunaException(
            code="CONTROL_ACCOUNT_NOT_FOUND",
            message=f"কন্ট্রোল অ্যাকাউন্ট '{target_ctrl_code}' পাওয়া যায়নি।",
            status=400,
        )

    op_bal = _q2(opening_balance)
    if op_bal < Decimal("0.00"):
        raise PorasunaException(code="NEGATIVE_OPENING_BALANCE", message="প্রারম্ভিক ব্যালেন্স ঋণাত্মক হতে পারবে না।", status=400)
    op_type = (opening_balance_type or ctrl_acc.normal_balance).strip().upper()
    if op_type not in VALID_NORMAL_BALANCES:
        op_type = ctrl_acc.normal_balance
    op_date = _parse_iso_date(opening_balance_date) or timezone.localdate()

    with transaction.atomic():
        party = AccountingParty.objects.create(
            party_code=clean_code[:32],
            full_name=clean_name[:200],
            category=clean_cat,
            contact_number=(contact_number or "").strip()[:30],
            email=(email or "").strip()[:254],
            address=(address or "").strip(),
            reference_number=(reference_number or "").strip()[:100],
            status=clean_status,
            opening_balance=op_bal,
            opening_balance_type=op_type,
            opening_balance_date=op_date if op_bal > Decimal("0.00") else None,
            control_account=ctrl_acc,
            notes=(notes or "").strip(),
            created_by=actor,
        )

        if op_bal > Decimal("0.00"):
            if op_type == "DEBIT":
                lines = [
                    {
                        "account_code": ctrl_acc.code,
                        "debit": op_bal,
                        "credit": Decimal("0.00"),
                        "memo": f"Opening balance DR ({party.party_code})",
                        "party_id": str(party.id),
                    },
                    {
                        "account_code": "3010",
                        "debit": Decimal("0.00"),
                        "credit": op_bal,
                        "memo": f"Opening balance equity offset ({party.party_code})",
                    },
                ]
            else:
                lines = [
                    {
                        "account_code": "3010",
                        "debit": op_bal,
                        "credit": Decimal("0.00"),
                        "memo": f"Opening balance equity offset ({party.party_code})",
                    },
                    {
                        "account_code": ctrl_acc.code,
                        "debit": Decimal("0.00"),
                        "credit": op_bal,
                        "memo": f"Opening balance CR ({party.party_code})",
                        "party_id": str(party.id),
                    },
                ]
            post_journal_entry(
                entry_date=op_date,
                source_type="PARTY_OPENING",
                source_id=str(party.id),
                idempotency_key=f"PARTY_OPENING:{party.id}",
                description=f"Opening balance for {party.category} {party.party_code} ({party.full_name})",
                lines=lines,
                is_adjusting=True,
                allow_closed_adjustment=True,
                posted_by=actor,
            )

        if actor is not None:
            AuditLog.objects.create(
                actor_user=actor,
                action="ACCOUNTING_PARTY_CREATE",
                resource_type="AccountingParty",
                resource_id=str(party.id),
                ip_address=get_trusted_client_ip(request) if request else "127.0.0.1",
                user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") if request else "System")[:500],
                payload={
                    "party_code": party.party_code,
                    "full_name": party.full_name,
                    "category": party.category,
                    "control_account_code": ctrl_acc.code,
                    "opening_balance": str(op_bal),
                    "opening_balance_type": op_type,
                },
            )

    return list_parties(search=party.party_code, page=1, page_size=1)["items"][0]


def update_party(
    party_id_or_code: str,
    *,
    full_name: Optional[str] = None,
    category: Optional[str] = None,
    contact_number: Optional[str] = None,
    email: Optional[str] = None,
    address: Optional[str] = None,
    reference_number: Optional[str] = None,
    status: Optional[str] = None,
    notes: Optional[str] = None,
    control_account_code: Optional[str] = None,
    actor=None,
    request=None,
) -> Dict[str, Any]:
    """Updates an AccountingParty profile without altering historical JournalEntries."""
    party = _resolve_party_or_404(party_id_or_code)
    changed: List[str] = []

    if full_name is not None:
        clean_name = full_name.strip()
        if not clean_name:
            raise PorasunaException(code="PARTY_NAME_REQUIRED", message="পার্টির পূর্ণ নাম খালি রাখা যাবে না।", status=400)
        party.full_name = clean_name[:200]
        changed.append("full_name")

    if category is not None:
        cat = category.strip().upper()
        if cat not in VALID_PARTY_CATEGORIES:
            raise PorasunaException(code="INVALID_PARTY_CATEGORY", message="অবৈধ পার্টি ক্যাটাগরি।", status=400)
        party.category = cat
        changed.append("category")

    if contact_number is not None:
        party.contact_number = contact_number.strip()[:30]
        changed.append("contact_number")

    if email is not None:
        party.email = email.strip()[:254]
        changed.append("email")

    if address is not None:
        party.address = address.strip()
        changed.append("address")

    if reference_number is not None:
        party.reference_number = reference_number.strip()[:100]
        changed.append("reference_number")

    if status is not None:
        st = status.strip().upper()
        if st not in VALID_PARTY_STATUSES:
            raise PorasunaException(code="INVALID_PARTY_STATUS", message="স্ট্যাটাস অবশ্যই ACTIVE অথবা INACTIVE হতে হবে।", status=400)
        party.status = st
        changed.append("status")

    if notes is not None:
        party.notes = notes.strip()
        changed.append("notes")

    if control_account_code is not None and control_account_code.strip():
        ctrl = Account.objects.filter(code=control_account_code.strip(), is_active=True).first()
        if not ctrl:
            raise PorasunaException(
                code="CONTROL_ACCOUNT_NOT_FOUND",
                message=f"কন্ট্রোল অ্যাকাউন্ট '{control_account_code}' পাওয়া যায়নি।",
                status=400,
            )
        party.control_account = ctrl
        changed.append("control_account")

    if changed:
        party.save(update_fields=changed + ["updated_at"])
        if actor is not None:
            AuditLog.objects.create(
                actor_user=actor,
                action="ACCOUNTING_PARTY_UPDATE",
                resource_type="AccountingParty",
                resource_id=str(party.id),
                ip_address=get_trusted_client_ip(request) if request else "127.0.0.1",
                user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") if request else "System")[:500],
                payload={"party_code": party.party_code, "updated_fields": changed},
            )

    return list_parties(search=party.party_code, page=1, page_size=1)["items"][0]


def _resolve_party_or_404(party_id_or_code: str) -> AccountingParty:
    key = (party_id_or_code or "").strip()
    party = AccountingParty.objects.select_related("control_account", "user", "partner").filter(party_code__iexact=key).first()
    if not party:
        try:
            uid = uuid.UUID(key)
            party = AccountingParty.objects.select_related("control_account", "user", "partner").filter(id=uid).first()
        except ValueError:
            party = None
    if not party:
        raise PorasunaException(
            code="PARTY_NOT_FOUND",
            message=f"পার্টি '{key}' পাওয়া যায়নি।",
            status=404,
        )
    return party


def get_party_ledger(
    party_id_or_code: str,
    *,
    date_preset: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    transaction_id: Optional[str] = None,
    voucher_number: Optional[str] = None,
    source_type: Optional[str] = None,
    dc_side: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
    export_all: bool = False,
) -> Dict[str, Any]:
    """Returns chronological transaction-by-transaction Sub-Ledger statement for an individual Party."""
    ensure_default_chart_of_accounts()
    party = _resolve_party_or_404(party_id_or_code)
    normal_balance = party.control_account.normal_balance if party.control_account else (
        "CREDIT" if party.category in ("PARTNER", "VENDOR", "EMPLOYEE") else "DEBIT"
    )
    base_qs = JournalLine.objects.filter(party=party)

    payload = _build_ledger_rows_and_summary(
        base_qs=base_qs,
        normal_balance=normal_balance,
        date_preset=date_preset,
        date_from=date_from,
        date_to=date_to,
        transaction_id=transaction_id,
        voucher_number=voucher_number,
        source_type=source_type,
        dc_side=dc_side,
        page=page,
        page_size=page_size,
        export_all=export_all,
    )

    payload["party"] = {
        "id": str(party.id),
        "party_code": party.party_code,
        "full_name": party.full_name,
        "category": party.category,
        "contact_number": party.contact_number,
        "email": party.email,
        "address": party.address,
        "reference_number": party.reference_number,
        "status": party.status,
        "opening_balance": str(_q2(party.opening_balance)),
        "opening_balance_type": party.opening_balance_type,
        "opening_balance_date": party.opening_balance_date.isoformat() if party.opening_balance_date else None,
        "control_account": (
            {
                "id": str(party.control_account.id),
                "code": party.control_account.code,
                "name": party.control_account.name,
                "normal_balance": party.control_account.normal_balance,
            }
            if party.control_account
            else None
        ),
        "notes": party.notes,
        "created_at": party.created_at.isoformat(),
    }
    return payload


def get_subledger_reconciliation() -> Dict[str, Any]:
    """
    Reconciles every Control Account Tree balance in the General Ledger
    against the sum of its individual Party Sub-Ledger balances.
    """
    ensure_default_chart_of_accounts()
    control_accounts = list(
        Account.objects.filter(is_active=True, account_scope="CONTROL").order_by("code")
    )
    rows: List[Dict[str, Any]] = []
    all_reconciled = True

    for ctrl in control_accounts:
        subtree_ids = _account_descendant_ids(ctrl, include_children=True)
        gl_agg = JournalLine.objects.filter(account_id__in=subtree_ids).aggregate(
            d=Coalesce(models.Sum("debit"), Decimal("0.00")),
            c=Coalesce(models.Sum("credit"), Decimal("0.00")),
        )
        sub_agg = JournalLine.objects.filter(account_id__in=subtree_ids, party__isnull=False).aggregate(
            d=Coalesce(models.Sum("debit"), Decimal("0.00")),
            c=Coalesce(models.Sum("credit"), Decimal("0.00")),
        )
        gl_d, gl_c = _q2(gl_agg["d"]), _q2(gl_agg["c"])
        sub_d, sub_c = _q2(sub_agg["d"]), _q2(sub_agg["c"])
        gl_net = (gl_d - gl_c) if ctrl.normal_balance == "DEBIT" else (gl_c - gl_d)
        sub_net = (sub_d - sub_c) if ctrl.normal_balance == "DEBIT" else (sub_c - sub_d)
        variance = (gl_net - sub_net).quantize(Decimal("0.01"))
        reconciled = variance == Decimal("0.00")
        if not reconciled:
            all_reconciled = False

        party_count = AccountingParty.objects.filter(control_account=ctrl).count()
        child_codes = list(
            Account.objects.filter(id__in=subtree_ids).exclude(id=ctrl.id).order_by("code").values_list("code", flat=True)
        )
        gl_info = _format_signed_balance(gl_net, ctrl.normal_balance)
        sub_info = _format_signed_balance(sub_net, ctrl.normal_balance)

        rows.append({
            "control_account_code": ctrl.code,
            "control_account_name": ctrl.name,
            "account_type": ctrl.account_type,
            "normal_balance": ctrl.normal_balance,
            "party_category": ctrl.party_category or "",
            "child_account_codes": child_codes,
            "party_count": party_count,
            "gl_debit": str(gl_d),
            "gl_credit": str(gl_c),
            "gl_balance": gl_info["abs"],
            "gl_balance_signed": gl_info["signed"],
            "gl_balance_side": gl_info["side"],
            "subledger_debit": str(sub_d),
            "subledger_credit": str(sub_c),
            "subledger_balance": sub_info["abs"],
            "subledger_balance_signed": sub_info["signed"],
            "subledger_balance_side": sub_info["side"],
            "unallocated_variance": str(variance),
            "is_reconciled": reconciled,
        })

    return {
        "all_reconciled": all_reconciled,
        "controls": rows,
    }


def search_accounts_and_parties(query: str, limit: int = 12) -> Dict[str, Any]:
    """Unified quick search across Chart of Accounts (code/name) and Party Sub-Ledgers (ID/name/phone)."""
    ensure_default_chart_of_accounts()
    q = (query or "").strip()
    safe_limit = min(max(1, int(limit or 12)), 30)
    if not q:
        return {"accounts": [], "parties": []}

    accounts = list(
        Account.objects.filter(is_active=True)
        .filter(models.Q(code__icontains=q) | models.Q(name__icontains=q))
        .select_related("parent")
        .order_by("code")[:safe_limit]
    )
    parties = list(
        AccountingParty.objects.select_related("control_account")
        .filter(
            models.Q(party_code__icontains=q)
            | models.Q(full_name__icontains=q)
            | models.Q(contact_number__icontains=q)
            | models.Q(reference_number__icontains=q)
        )
        .order_by("party_code")[:safe_limit]
    )
    return {
        "accounts": [_serialize_account(a) for a in accounts],
        "parties": [
            {
                "id": str(p.id),
                "party_code": p.party_code,
                "full_name": p.full_name,
                "category": p.category,
                "status": p.status,
                "contact_number": p.contact_number,
                "control_account_code": p.control_account.code if p.control_account else None,
            }
            for p in parties
        ],
    }
