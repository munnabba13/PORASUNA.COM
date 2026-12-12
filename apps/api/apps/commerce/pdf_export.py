# -*- coding: utf-8 -*-
"""
apps/commerce/pdf_export.py
Professional PDF statement generator (via ReportLab) for Individual Account Ledgers
and Party-wise Sub-Ledger Statements.
"""

import io
import re
from typing import Any, Dict, List

from django.http import HttpResponse
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


TEAL_HEX = "#075E59"
SLATE_BORDER = "#CBD5E1"
SLATE_LIGHT = "#F8FAFC"


def _ascii_safe(text: Any) -> str:
    """
    Sanitizes text for standard PDF Helvetica fonts (strips/normalizes unsupported non-Latin glyphs
    while retaining clean readable ASCII text, amounts, voucher codes, and punctuation).
    """
    raw = str(text or "")
    raw = raw.replace("৳", "BDT ").replace("—", "-").replace("–", "-")
    # Keep printable ASCII + common symbols; collapse consecutive whitespace
    cleaned = re.sub(r"[^\x20-\x7E]+", " ", raw)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned or "-"


def _render_statement_pdf(
    *,
    filename: str,
    title: str,
    subtitle: str,
    meta_pairs: List[tuple],
    summary: Dict[str, Any],
    transactions: List[Dict[str, Any]],
    col_mode: str = "account",
) -> HttpResponse:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
        title=title,
    )

    styles = getSampleStyleSheet()
    style_title = ParagraphStyle(
        "StatementTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=15,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=2,
    )
    style_sub = ParagraphStyle(
        "StatementSub",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        textColor=colors.HexColor("#475569"),
        spaceAfter=8,
    )
    style_cell = ParagraphStyle(
        "CellText",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=7.8,
        leading=9.6,
        textColor=colors.HexColor("#1E293B"),
    )
    style_cell_right = ParagraphStyle(
        "CellRight",
        parent=style_cell,
        alignment=2,
    )

    story: List[Any] = []
    story.append(Paragraph(_ascii_safe(f"PORASUNA.COM | {title}"), style_title))
    story.append(
        Paragraph(
            _ascii_safe(
                f"{subtitle} | Generated: {timezone.localtime(timezone.now()).strftime('%Y-%m-%d %H:%M')}"
            ),
            style_sub,
        )
    )

    # Metadata & KPI summary grid
    meta_rows = []
    for idx in range(0, len(meta_pairs), 2):
        left = meta_pairs[idx]
        right = meta_pairs[idx + 1] if idx + 1 < len(meta_pairs) else ("", "")
        meta_rows.append([
            Paragraph(f"<b>{_ascii_safe(left[0])}:</b> {_ascii_safe(left[1])}", style_cell),
            Paragraph(f"<b>{_ascii_safe(right[0])}:</b> {_ascii_safe(right[1])}" if right[0] else "", style_cell),
        ])
    if meta_rows:
        meta_tbl = Table(meta_rows, colWidths=[136 * mm, 136 * mm])
        meta_tbl.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(SLATE_LIGHT)),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor(SLATE_BORDER)),
                ("INNERGRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#E2E8F0")),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ])
        )
        story.append(meta_tbl)
        story.append(Spacer(1, 6))

    kpi_data = [
        ["Opening Balance", "Total Debit (DR)", "Total Credit (CR)", "Closing Balance", "Transactions"],
        [
            f"BDT {summary['opening_balance']} {summary['opening_balance_side']}",
            f"BDT {summary['total_debit']}",
            f"BDT {summary['total_credit']}",
            f"BDT {summary['closing_balance']} {summary['closing_balance_side']}",
            str(summary["transaction_count"]),
        ],
    ]
    kpi_tbl = Table(kpi_data, colWidths=[56 * mm, 54 * mm, 54 * mm, 58 * mm, 50 * mm])
    kpi_tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(TEAL_HEX)),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 8),
            ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 1), (-1, 1), 9),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor(TEAL_HEX)),
            ("INNERGRID", (0, 0), (-1, -1), 0.4, colors.HexColor(SLATE_BORDER)),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ])
    )
    story.append(kpi_tbl)
    story.append(Spacer(1, 8))

    # Chronological ledger table
    if col_mode == "party":
        headers = ["Date", "Voucher No", "Trx / Ref ID", "Account / Contra", "Narration", "Debit (DR)", "Credit (CR)", "Balance"]
        col_widths = [22 * mm, 32 * mm, 30 * mm, 46 * mm, 66 * mm, 24 * mm, 24 * mm, 28 * mm]
    else:
        headers = ["Date", "Voucher No", "Trx / Ref ID", "Related Account", "Narration", "Debit (DR)", "Credit (CR)", "Balance"]
        col_widths = [22 * mm, 32 * mm, 30 * mm, 46 * mm, 66 * mm, 24 * mm, 24 * mm, 28 * mm]

    table_rows: List[List[Any]] = [headers]
    # Opening Balance row
    table_rows.append([
        Paragraph("-", style_cell),
        Paragraph("OPENING", style_cell),
        Paragraph("-", style_cell),
        Paragraph("Brought Forward", style_cell),
        Paragraph("Opening Balance prior to selected period", style_cell),
        Paragraph("-", style_cell_right),
        Paragraph("-", style_cell_right),
        Paragraph(f"<b>{summary['opening_balance']} {summary['opening_balance_side']}</b>", style_cell_right),
    ])

    for tx in transactions:
        acc_col = (
            f"{tx['account_code']} {tx['account_name']} (vs {tx['related_account']})"
            if col_mode == "party"
            else tx["related_account"]
        )
        desc = tx.get("description") or "-"
        if tx.get("party_code") and col_mode == "account":
            desc = f"[{tx['party_code']} - {tx.get('party_name') or ''}] {desc}"
        table_rows.append([
            Paragraph(_ascii_safe(tx["transaction_date"]), style_cell),
            Paragraph(_ascii_safe(tx["voucher_number"]), style_cell),
            Paragraph(_ascii_safe(tx["transaction_id"]), style_cell),
            Paragraph(_ascii_safe(acc_col)[:110], style_cell),
            Paragraph(_ascii_safe(desc)[:150], style_cell),
            Paragraph(tx["debit"] if float(tx["debit"]) > 0 else "-", style_cell_right),
            Paragraph(tx["credit"] if float(tx["credit"]) > 0 else "-", style_cell_right),
            Paragraph(f"{tx['running_balance']} {tx['running_balance_side']}", style_cell_right),
        ])

    # Totals & Closing row
    table_rows.append([
        Paragraph("", style_cell),
        Paragraph("<b>TOTAL / CLOSING</b>", style_cell),
        Paragraph("", style_cell),
        Paragraph("", style_cell),
        Paragraph("Period Totals & Closing Balance", style_cell),
        Paragraph(f"<b>{summary['total_debit']}</b>", style_cell_right),
        Paragraph(f"<b>{summary['total_credit']}</b>", style_cell_right),
        Paragraph(f"<b>{summary['closing_balance']} {summary['closing_balance_side']}</b>", style_cell_right),
    ])

    ledger_tbl = Table(table_rows, colWidths=col_widths, repeatRows=1)
    ledger_tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#12141F")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 8),
            ("ALIGN", (5, 0), (-1, 0), "RIGHT"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -2), [colors.white, colors.HexColor(SLATE_LIGHT)]),
            ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#ECFDF5")),
            ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#F1F5F9")),
            ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#64748B")),
            ("INNERGRID", (0, 0), (-1, -1), 0.3, colors.HexColor(SLATE_BORDER)),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    story.append(ledger_tbl)

    doc.build(story)
    pdf_bytes = buf.getvalue()
    safe_filename = re.sub(r"[^A-Za-z0-9_.\-]", "_", str(filename or "statement.pdf"))
    if not safe_filename.lower().endswith(".pdf"):
        safe_filename = f"{safe_filename}.pdf"
    resp = HttpResponse(pdf_bytes, content_type="application/pdf")
    resp["Content-Disposition"] = f'attachment; filename="{safe_filename}"'
    resp["Cache-Control"] = "no-store"
    return resp


def render_account_ledger_pdf(ledger_data: Dict[str, Any]) -> HttpResponse:
    acc = ledger_data["account"]
    df = ledger_data["date_filter"]
    period_str = (
        f"{df['date_from']} to {df['date_to']}"
        if df.get("date_from") and df.get("date_to")
        else f"Preset: {df.get('preset', 'all').upper()}"
    )
    return _render_statement_pdf(
        filename=f"porasuna-account-ledger-{acc['code']}.pdf",
        title=f"Account Ledger Statement - {acc['code']} ({acc['name']})",
        subtitle=f"Account Type: {acc['account_type']} | Scope: {acc['account_scope']}",
        meta_pairs=[
            ("Account Code", acc["code"]),
            ("Account Name", acc["name"]),
            ("Account Type", f"{acc['account_type']} ({acc['normal_balance']} normal)"),
            ("Reporting Period", period_str),
        ],
        summary=ledger_data["summary"],
        transactions=ledger_data["transactions"],
        col_mode="account",
    )


def render_party_ledger_pdf(ledger_data: Dict[str, Any]) -> HttpResponse:
    p = ledger_data["party"]
    df = ledger_data["date_filter"]
    period_str = (
        f"{df['date_from']} to {df['date_to']}"
        if df.get("date_from") and df.get("date_to")
        else f"Preset: {df.get('preset', 'all').upper()}"
    )
    ctrl = p.get("control_account")
    ctrl_str = f"{ctrl['code']} - {ctrl['name']}" if ctrl else "-"
    return _render_statement_pdf(
        filename=f"porasuna-party-ledger-{p['party_code']}.pdf",
        title=f"Party Sub-Ledger Statement - {p['party_code']} ({p['full_name']})",
        subtitle=f"Party Category: {p['category']} | Control Account: {ctrl_str}",
        meta_pairs=[
            ("Party ID", p["party_code"]),
            ("Full Name", p["full_name"]),
            ("Category / Status", f"{p['category']} / {p['status']}"),
            ("Reporting Period", period_str),
            ("Contact / Email", f"{p.get('contact_number') or '-'} | {p.get('email') or '-'}"),
            ("Control Account", ctrl_str),
        ],
        summary=ledger_data["summary"],
        transactions=ledger_data["transactions"],
        col_mode="party",
    )
