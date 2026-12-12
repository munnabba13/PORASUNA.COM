# -*- coding: utf-8 -*-
"""
apps/commerce/xlsx_export.py
Zero-dependency OpenXML (.xlsx) workbook builder for PORASUNA accounting and collection reports.
Supports multiple worksheets, Unicode/Bengali text, bold headers/totals, and numeric typing.
"""

import io
import zipfile
from decimal import Decimal
from typing import Any, Dict, List
from xml.sax.saxutils import escape

from django.http import HttpResponse


def _col_letter(idx_1based: int) -> str:
    res = ""
    n = idx_1based
    while n > 0:
        n, rem = divmod(n - 1, 26)
        res = chr(65 + rem) + res
    return res


def _is_numeric_cell(val: Any) -> bool:
    if isinstance(val, bool):
        return False
    if isinstance(val, (int, float, Decimal)):
        return True
    return False


def _sanitize_sheet_name(name: str, fallback: str = "Sheet") -> str:
    invalid = set(r'[]:*?/\\')
    cleaned = "".join(ch for ch in (name or fallback) if ch not in invalid).strip()
    return (cleaned or fallback)[:31]


def _render_worksheet_xml(
    title: str,
    subtitle: str,
    headers: List[str],
    rows: List[List[Any]],
    totals_row: List[Any] | None = None,
) -> str:
    xml_rows: List[str] = []
    row_idx = 1

    # Row 1: Report Title (style 1 = bold large)
    if title:
        xml_rows.append(
            f'<row r="{row_idx}"><c r="A{row_idx}" t="inlineStr" s="1"><is><t>{escape(str(title))}</t></is></c></row>'
        )
        row_idx += 1

    # Row 2: Subtitle / Active Filter Metadata
    if subtitle:
        xml_rows.append(
            f'<row r="{row_idx}"><c r="A{row_idx}" t="inlineStr" s="0"><is><t>{escape(str(subtitle))}</t></is></c></row>'
        )
        row_idx += 1

    if title or subtitle:
        row_idx += 1  # Spacer row

    # Header Row (style 2 = bold shaded)
    if headers:
        h_cells = []
        for col_i, h in enumerate(headers, start=1):
            ref = f"{_col_letter(col_i)}{row_idx}"
            h_cells.append(f'<c r="{ref}" t="inlineStr" s="2"><is><t>{escape(str(h))}</t></is></c>')
        xml_rows.append(f'<row r="{row_idx}">{"".join(h_cells)}</row>')
        row_idx += 1

    # Data Rows
    for r in rows:
        cells = []
        for col_i, val in enumerate(r, start=1):
            ref = f"{_col_letter(col_i)}{row_idx}"
            if val is None:
                cells.append(f'<c r="{ref}" t="inlineStr"><is><t></t></is></c>')
            elif _is_numeric_cell(val):
                cells.append(f'<c r="{ref}" t="n"><v>{val}</v></c>')
            else:
                cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{escape(str(val))}</t></is></c>')
        xml_rows.append(f'<row r="{row_idx}">{"".join(cells)}</row>')
        row_idx += 1

    # Totals Row (style 1 = bold)
    if totals_row:
        t_cells = []
        for col_i, val in enumerate(totals_row, start=1):
            ref = f"{_col_letter(col_i)}{row_idx}"
            if val is None:
                t_cells.append(f'<c r="{ref}" t="inlineStr" s="1"><is><t></t></is></c>')
            elif _is_numeric_cell(val):
                t_cells.append(f'<c r="{ref}" t="n" s="1"><v>{val}</v></c>')
            else:
                t_cells.append(f'<c r="{ref}" t="inlineStr" s="1"><is><t>{escape(str(val))}</t></is></c>')
        xml_rows.append(f'<row r="{row_idx}">{"".join(t_cells)}</row>')

    num_cols = max(len(headers), 1)
    cols_xml = "<cols>" + "".join(
        f'<col min="{i}" max="{i}" width="{26 if i <= 3 else 18}" customWidth="1"/>'
        for i in range(1, num_cols + 1)
    ) + "</cols>"

    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f"{cols_xml}"
        f'<sheetData>{"".join(xml_rows)}</sheetData>'
        "</worksheet>"
    )


def build_xlsx_bytes(sheets: List[Dict[str, Any]]) -> bytes:
    """
    Generates an OpenXML (.xlsx) workbook byte buffer from a list of sheet descriptors:
    {"name": str, "title": str, "subtitle": str, "headers": [...], "rows": [[...]], "totals_row": [...] | None}
    """
    if not sheets:
        sheets = [{"name": "Report", "title": "Report", "subtitle": "", "headers": [], "rows": []}]

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        content_types_overrides = [
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
        ]
        wb_sheets_xml = []
        wb_rels_xml = [
            '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        ]

        for idx, sh in enumerate(sheets, start=1):
            sname = _sanitize_sheet_name(sh.get("name", f"Sheet{idx}"), f"Sheet{idx}")
            part_path = f"xl/worksheets/sheet{idx}.xml"
            content_types_overrides.append(
                f'<Override PartName="/{part_path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            )
            wb_sheets_xml.append(f'<sheet name="{escape(sname)}" sheetId="{idx}" r:id="rIdSheet{idx}"/>')
            wb_rels_xml.append(
                f'<Relationship Id="rIdSheet{idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{idx}.xml"/>'
            )
            ws_xml = _render_worksheet_xml(
                title=str(sh.get("title") or ""),
                subtitle=str(sh.get("subtitle") or ""),
                headers=sh.get("headers") or [],
                rows=sh.get("rows") or [],
                totals_row=sh.get("totals_row"),
            )
            zf.writestr(part_path, ws_xml.encode("utf-8"))

        zf.writestr(
            "[Content_Types].xml",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                '<Default Extension="xml" ContentType="application/xml"/>'
                f'{"".join(content_types_overrides)}'
                "</Types>"
            ).encode("utf-8"),
        )
        zf.writestr(
            "_rels/.rels",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
                "</Relationships>"
            ).encode("utf-8"),
        )
        zf.writestr(
            "xl/workbook.xml",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                f'<sheets>{"".join(wb_sheets_xml)}</sheets>'
                "</workbook>"
            ).encode("utf-8"),
        )
        zf.writestr(
            "xl/_rels/workbook.xml.rels",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                f'{"".join(wb_rels_xml)}'
                "</Relationships>"
            ).encode("utf-8"),
        )
        zf.writestr(
            "xl/styles.xml",
            (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                '<fonts count="2">'
                '<font><sz val="11"/><name val="Calibri"/></font>'
                '<font><b/><sz val="11"/><name val="Calibri"/></font>'
                "</fonts>"
                '<fills count="3">'
                '<fill><patternFill patternType="none"/></fill>'
                '<fill><patternFill patternType="gray125"/></fill>'
                '<fill><patternFill patternType="solid"><fgColor rgb="FFE6F4F1"/></patternFill></fill>'
                "</fills>"
                '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
                '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
                '<cellXfs count="3">'
                '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
                '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
                '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
                "</cellXfs>"
                "</styleSheet>"
            ).encode("utf-8"),
        )

    return buf.getvalue()


def render_xlsx_response(filename: str, sheets: List[Dict[str, Any]]) -> HttpResponse:
    """Returns an HttpResponse carrying an Excel .xlsx attachment."""
    safe_name = "".join(ch if (ch.isalnum() or ch in ("_", "-", ".")) else "_" for ch in filename)
    if not safe_name.endswith(".xlsx"):
        safe_name = f"{safe_name}.xlsx"

    xlsx_bytes = build_xlsx_bytes(sheets)
    resp = HttpResponse(
        xlsx_bytes,
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    resp["Content-Disposition"] = f'attachment; filename="{safe_name}"'
    resp["Cache-Control"] = "no-store"
    return resp
