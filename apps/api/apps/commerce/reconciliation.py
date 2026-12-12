# -*- coding: utf-8 -*-
"""
apps/commerce/reconciliation.py
Automated MFS / Bank Settlement Statement CSV Importer & Reconciliation Engine.
Matches external CSV settlement lines against internal Payment transactions, flags
missing remote entries, unknown external TrxIDs, duplicate rows, amount mismatches,
and gateway fee variances.
"""

import csv
import hashlib
import io
import uuid
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, List, Optional, Tuple

from django.db import models, transaction
from django.utils import timezone

from apps.commerce.finance import get_finance_accounting_config
from apps.commerce.models import (
    Payment,
    SettlementBatch,
    SettlementStatementRow,
)
from apps.core_platform.exceptions import PorasunaException
from apps.core_platform.models import AuditLog
from apps.core_platform.network import get_trusted_client_ip


MAX_SETTLEMENT_CSV_BYTES = 5 * 1024 * 1024  # 5 MB

_TRX_ALIASES = ("transaction_id", "trx_id", "trxid", "reference", "trx_no", "txnid", "trx")
_RECV_ALIASES = ("receiving_account_number", "receiving_account", "receiving_number", "receiver", "wallet", "account_number")
_GROSS_ALIASES = ("gross_amount", "amount", "paid_amount", "credit", "gross")
_FEE_ALIASES = ("fee_amount", "fee", "charge", "gateway_fee", "commission")
_NET_ALIASES = ("net_amount", "net", "settled_amount", "settlement_amount")
_DATE_ALIASES = ("settled_at", "settlement_date", "date", "timestamp", "transaction_date")


def _norm_col(name: str) -> str:
    return (name or "").strip().lower().replace(" ", "_").replace("-", "_")


def _pick_col(headers: List[str], aliases: Tuple[str, ...]) -> Optional[str]:
    norm_map = {_norm_col(h): h for h in headers}
    for a in aliases:
        if a in norm_map:
            return norm_map[a]
    return None


def _parse_decimal(raw: Any, default: Decimal = Decimal("0.00")) -> Decimal:
    if raw is None:
        return default
    cleaned = str(raw).strip().replace(",", "").replace("৳", "").replace("BDT", "").strip()
    if not cleaned:
        return default
    try:
        return Decimal(cleaned).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        return default


def _parse_settled_dt(raw: Any) -> Optional[datetime]:
    val = str(raw or "").strip()
    if not val:
        return None
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d", "%d-%m-%Y %H:%M:%S", "%d/%m/%Y"):
        try:
            dt = datetime.strptime(val[:19], fmt)
            return timezone.make_aware(dt) if timezone.is_naive(dt) else dt
        except ValueError:
            continue
    try:
        dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
        return timezone.make_aware(dt) if timezone.is_naive(dt) else dt
    except ValueError:
        return None


def import_settlement_csv(
    *,
    gateway: str,
    statement_date_str: str,
    raw_content: bytes | str,
    filename: str,
    actor,
    request=None,
    fee_tolerance: Decimal = Decimal("1.00"),
) -> Dict[str, Any]:
    """
    Parses a gateway settlement CSV statement, stores an immutable SettlementBatch,
    matches statement rows against internal Payment records, and flags MISSING_REMOTE,
    UNMATCHED_EXTERNAL, AMOUNT_MISMATCH, FEE_VARIANCE, and DUPLICATE_ROW discrepancies.
    """
    gw = (gateway or "").strip().lower()
    if not gw:
        raise PorasunaException(code="INVALID_GATEWAY", message="গেটওয়ে নির্বাচন করা আবশ্যক।", status=400)

    try:
        statement_dt = datetime.strptime((statement_date_str or "").strip(), "%Y-%m-%d").date()
    except ValueError:
        raise PorasunaException(
            code="INVALID_STATEMENT_DATE",
            message="স্টেটমেন্টের তারিখ YYYY-MM-DD ফরম্যাটে হতে হবে।",
            status=400,
        )

    if isinstance(raw_content, str):
        raw_bytes = raw_content.encode("utf-8")
    else:
        raw_bytes = bytes(raw_content or b"")

    if not raw_bytes or len(raw_bytes) > MAX_SETTLEMENT_CSV_BYTES:
        raise PorasunaException(
            code="INVALID_CSV_FILE",
            message="CSV ফাইল খালি হতে পারবে না এবং সর্বোচ্চ ৫ মেগাবাইটের মধ্যে হতে হবে।",
            status=400,
        )

    file_sha256 = hashlib.sha256(raw_bytes).hexdigest()
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    headers = list(reader.fieldnames or [])
    trx_col = _pick_col(headers, _TRX_ALIASES)
    gross_col = _pick_col(headers, _GROSS_ALIASES)
    if not trx_col or not gross_col:
        raise PorasunaException(
            code="INVALID_CSV_COLUMNS",
            message="CSV ফাইলে অবশ্যই 'transaction_id' (বা 'trx_id') এবং 'gross_amount' (বা 'amount') কলাম থাকতে হবে।",
            status=400,
        )

    recv_col = _pick_col(headers, _RECV_ALIASES)
    fee_col = _pick_col(headers, _FEE_ALIASES)
    net_col = _pick_col(headers, _NET_ALIASES)
    date_col = _pick_col(headers, _DATE_ALIASES)

    parsed_rows = list(reader)
    if not parsed_rows:
        raise PorasunaException(
            code="EMPTY_SETTLEMENT_CSV",
            message="CSV ফাইলে কোনো লেনদেনের সারি পাওয়া যায়নি।",
            status=400,
        )

    cfg = get_finance_accounting_config()
    default_fee_rate = Decimal(str(cfg["gateway_fee_rates"].get(gw, 1.50 if gw in ("bkash", "nagad") else 0.00)))
    tol = Decimal(str(fee_tolerance)).quantize(Decimal("0.01"))

    with transaction.atomic():
        batch_ref = f"SETTLE-{gw.upper()}-{statement_dt.strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
        batch = SettlementBatch.objects.create(
            batch_reference=batch_ref,
            gateway=gw,
            statement_date=statement_dt,
            filename=(filename or "settlement.csv")[:255],
            file_sha256=file_sha256,
            uploaded_by=actor,
            status="PROCESSING",
        )

        # Prefetch candidate Payments by TrxID in CSV + internal settled payments on that statement_date for this gateway
        csv_trx_ids = [str(r.get(trx_col) or "").strip() for r in parsed_rows if str(r.get(trx_col) or "").strip()]
        payments_by_trx: Dict[str, Payment] = {}
        for p in Payment.objects.filter(transaction_id__in=csv_trx_ids).select_related("order", "receiving_account"):
            if p.transaction_id:
                payments_by_trx[p.transaction_id.strip().upper()] = p

        seen_trx_upper: set = set()
        matched_payment_ids: set = set()
        rows_to_create: List[SettlementStatementRow] = []

        matched_count = 0
        discrepancy_count = 0
        total_gross = Decimal("0.00")
        total_fee = Decimal("0.00")
        total_net = Decimal("0.00")

        for idx, raw_row in enumerate(parsed_rows, start=1):
            trx_val = str(raw_row.get(trx_col) or "").strip()
            recv_val = str(raw_row.get(recv_col) or "").strip() if recv_col else ""
            gross_val = _parse_decimal(raw_row.get(gross_col))
            fee_val = _parse_decimal(raw_row.get(fee_col)) if fee_col else Decimal("0.00")
            if net_col and str(raw_row.get(net_col) or "").strip():
                net_val = _parse_decimal(raw_row.get(net_col))
            else:
                net_val = (gross_val - fee_val).quantize(Decimal("0.01"))
            settled_dt = _parse_settled_dt(raw_row.get(date_col)) if date_col else None

            total_gross += gross_val
            total_fee += fee_val
            total_net += net_val

            trx_key = trx_val.upper()
            match_obj: Optional[Payment] = None
            status_val = "MATCHED"
            note = ""

            if not trx_val:
                status_val = "UNMATCHED_EXTERNAL"
                note = "স্টেটমেন্টের এই সারিতে Transaction ID অনুপস্থিত।"
            elif trx_key in seen_trx_upper:
                status_val = "DUPLICATE_ROW"
                note = f"এই CSV ফাইলে {trx_val} একাধিকবার এসেছে।"
            else:
                seen_trx_upper.add(trx_key)
                match_obj = payments_by_trx.get(trx_key)
                if not match_obj:
                    status_val = "UNMATCHED_EXTERNAL"
                    note = f"PORASUNA সিস্টেমে {trx_val} পাওয়া যায়নি।"
                elif match_obj.status not in ("SUCCESS", "REFUNDED"):
                    status_val = "UNMATCHED_EXTERNAL"
                    note = f"অভ্যন্তরীণ পেমেন্ট {match_obj.payment_id} এখনো {match_obj.status} অবস্থায় আছে।"
                elif match_obj.amount != gross_val:
                    status_val = "AMOUNT_MISMATCH"
                    note = f"সিস্টেম পরিমাণ ৳{match_obj.amount} বনাম স্টেটমেন্ট ৳{gross_val}।"
                else:
                    expected_fee = (match_obj.amount * default_fee_rate / Decimal("100")).quantize(Decimal("0.01"))
                    if abs(fee_val - expected_fee) > tol:
                        status_val = "FEE_VARIANCE"
                        note = f"প্রত্যাশিত ফি ৳{expected_fee} বনাম স্টেটমেন্ট ফি ৳{fee_val}।"
                    else:
                        status_val = "MATCHED"
                        matched_payment_ids.add(match_obj.id)

            if status_val == "MATCHED":
                matched_count += 1
            else:
                discrepancy_count += 1

            rows_to_create.append(
                SettlementStatementRow(
                    batch=batch,
                    row_number=idx,
                    transaction_id=trx_val[:120],
                    receiving_account_number=recv_val[:30],
                    gross_amount=gross_val,
                    fee_amount=fee_val,
                    net_amount=net_val,
                    settled_at=settled_dt,
                    matched_payment=match_obj,
                    match_status=status_val,
                    discrepancy_notes=note,
                )
            )

        # Identify internal SUCCESS payments for this gateway on statement_date missing from CSV
        internal_day_payments = Payment.objects.filter(
            gateway=gw,
            status="SUCCESS",
        ).filter(
            models.Q(verified_at__date=statement_dt)
            | (models.Q(verified_at__isnull=True) & models.Q(created_at__date=statement_dt))
        )
        next_row_num = len(parsed_rows) + 1
        for internal_pay in internal_day_payments:
            if internal_pay.id in matched_payment_ids:
                continue
            if internal_pay.transaction_id and internal_pay.transaction_id.strip().upper() in seen_trx_upper:
                continue
            discrepancy_count += 1
            rows_to_create.append(
                SettlementStatementRow(
                    batch=batch,
                    row_number=next_row_num,
                    transaction_id=(internal_pay.transaction_id or internal_pay.payment_id)[:120],
                    receiving_account_number=(internal_pay.receiving_account_number or "")[:30],
                    gross_amount=internal_pay.amount,
                    fee_amount=Decimal("0.00"),
                    net_amount=internal_pay.amount,
                    matched_payment=internal_pay,
                    match_status="MISSING_REMOTE",
                    discrepancy_notes=f"সিস্টেমে সফল ({internal_pay.payment_id}), কিন্তু আপলোডকৃত স্টেটমেন্টে অনুপস্থিত।",
                )
            )
            next_row_num += 1

        SettlementStatementRow.objects.bulk_create(rows_to_create)

        batch.total_rows = len(rows_to_create)
        batch.matched_count = matched_count
        batch.discrepancy_count = discrepancy_count
        batch.total_gross_amount = total_gross.quantize(Decimal("0.01"))
        batch.total_fee_amount = total_fee.quantize(Decimal("0.01"))
        batch.total_net_amount = total_net.quantize(Decimal("0.01"))
        batch.status = "RECONCILED" if discrepancy_count == 0 else "DISCREPANCIES"
        batch.save()

        if actor is not None:
            AuditLog.objects.create(
                actor_user=actor,
                action="SETTLEMENT_BATCH_IMPORTED",
                resource_type="SettlementBatch",
                resource_id=str(batch.id),
                ip_address=get_trusted_client_ip(request) if request is not None else "127.0.0.1",
                user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") if request is not None else "System")[:500],
                payload={
                    "batch_reference": batch.batch_reference,
                    "gateway": gw,
                    "statement_date": statement_dt.isoformat(),
                    "total_rows": batch.total_rows,
                    "matched_count": batch.matched_count,
                    "discrepancy_count": batch.discrepancy_count,
                },
            )

    return get_settlement_batch_detail(str(batch.id))


def list_settlement_batches(*, gateway: Optional[str] = None, page: int = 1, page_size: int = 20) -> Dict[str, Any]:
    qs = SettlementBatch.objects.select_related("uploaded_by").all()
    if gateway and gateway.strip().lower() != "all":
        qs = qs.filter(gateway=gateway.strip().lower())
    total = qs.count()
    safe_page = max(1, int(page or 1))
    safe_size = min(max(1, int(page_size or 20)), 100)
    total_pages = max(1, (total + safe_size - 1) // safe_size)
    if safe_page > total_pages:
        safe_page = total_pages
    offset = (safe_page - 1) * safe_size

    items = [
        {
            "id": str(b.id),
            "batch_reference": b.batch_reference,
            "gateway": b.gateway,
            "statement_date": b.statement_date.isoformat(),
            "filename": b.filename,
            "total_rows": b.total_rows,
            "matched_count": b.matched_count,
            "discrepancy_count": b.discrepancy_count,
            "total_gross_amount": str(b.total_gross_amount),
            "total_fee_amount": str(b.total_fee_amount),
            "total_net_amount": str(b.total_net_amount),
            "status": b.status,
            "uploaded_by": (b.uploaded_by.email or b.uploaded_by.phone) if b.uploaded_by else "Admin",
            "created_at": b.created_at.isoformat(),
        }
        for b in qs.order_by("-created_at")[offset : offset + safe_size]
    ]
    return {
        "items": items,
        "pagination": {
            "page": safe_page,
            "page_size": safe_size,
            "total": total,
            "total_pages": total_pages,
        },
    }


def get_settlement_batch_detail(batch_id: str) -> Dict[str, Any]:
    batch = SettlementBatch.objects.select_related("uploaded_by").filter(id=batch_id).first()
    if not batch:
        raise PorasunaException(code="BATCH_NOT_FOUND", message="সেটেলমেন্ট ব্যাচ পাওয়া যায়নি।", status=404)

    rows = [
        {
            "id": str(r.id),
            "row_number": r.row_number,
            "transaction_id": r.transaction_id,
            "receiving_account_number": r.receiving_account_number,
            "gross_amount": str(r.gross_amount),
            "fee_amount": str(r.fee_amount),
            "net_amount": str(r.net_amount),
            "settled_at": r.settled_at.isoformat() if r.settled_at else None,
            "match_status": r.match_status,
            "discrepancy_notes": r.discrepancy_notes,
            "matched_payment_id": r.matched_payment.payment_id if r.matched_payment else None,
            "matched_order_number": r.matched_payment.order.order_number if (r.matched_payment and r.matched_payment.order) else None,
            "resolved_at": r.resolved_at.isoformat() if r.resolved_at else None,
            "resolved_by": (r.resolved_by.email or r.resolved_by.phone) if r.resolved_by else None,
        }
        for r in batch.rows.select_related("matched_payment__order", "resolved_by").order_by("row_number")
    ]
    return {
        "batch": {
            "id": str(batch.id),
            "batch_reference": batch.batch_reference,
            "gateway": batch.gateway,
            "statement_date": batch.statement_date.isoformat(),
            "filename": batch.filename,
            "total_rows": batch.total_rows,
            "matched_count": batch.matched_count,
            "discrepancy_count": batch.discrepancy_count,
            "total_gross_amount": str(batch.total_gross_amount),
            "total_fee_amount": str(batch.total_fee_amount),
            "total_net_amount": str(batch.total_net_amount),
            "status": batch.status,
            "created_at": batch.created_at.isoformat(),
        },
        "rows": rows,
    }


def resolve_settlement_row(row_id: str, actor, notes: str = "", request=None) -> Dict[str, Any]:
    with transaction.atomic():
        row = SettlementStatementRow.objects.select_for_update().select_related("batch").filter(id=row_id).first()
        if not row:
            raise PorasunaException(code="ROW_NOT_FOUND", message="সেটেলমেন্ট সারি পাওয়া যায়নি।", status=404)
        now = timezone.now()
        row.resolved_at = now
        row.resolved_by = actor
        if notes.strip():
            row.discrepancy_notes = f"{row.discrepancy_notes} | সমাধান: {notes.strip()}".strip(" |")
        row.save(update_fields=["resolved_at", "resolved_by", "discrepancy_notes"])

        unresolved_cnt = row.batch.rows.exclude(match_status="MATCHED").filter(resolved_at__isnull=True).count()
        if unresolved_cnt == 0 and row.batch.status != "RECONCILED":
            row.batch.status = "RECONCILED"
            row.batch.save(update_fields=["status"])

        if actor is not None:
            AuditLog.objects.create(
                actor_user=actor,
                action="SETTLEMENT_ROW_RESOLVED",
                resource_type="SettlementStatementRow",
                resource_id=str(row.id),
                ip_address=get_trusted_client_ip(request) if request is not None else "127.0.0.1",
                user_agent=(request.META.get("HTTP_USER_AGENT", "Admin Dashboard") if request is not None else "System")[:500],
                payload={
                    "batch_reference": row.batch.batch_reference,
                    "transaction_id": row.transaction_id,
                    "notes": notes.strip(),
                },
            )
    return {"id": str(row.id), "resolved_at": row.resolved_at.isoformat(), "batch_status": row.batch.status}
