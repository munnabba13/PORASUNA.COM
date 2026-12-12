/**
 * Utility functions for exporting data to Microsoft Excel (CSV with UTF-8 BOM),
 * downloading server-generated CSV streams with auth headers, and triggering print/PDF.
 */

import { apiClient } from "@/lib/api-client";

export function downloadBlobFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const hasKnownExt = /\.(csv|xlsx|pdf)$/i.test(filename);
  const cleanFilename = hasKnownExt ? filename : `${filename}.csv`;
  link.setAttribute("href", url);
  link.setAttribute("download", cleanFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToExcelCSV(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  // \uFEFF is UTF-8 Byte Order Mark (BOM) ensuring Excel displays Bengali characters without corruption
  const BOM = "\uFEFF";

  const escapeCell = (cell: any): string => {
    if (cell === null || cell === undefined) return '""';
    const str = String(cell).replace(/"/g, '""');
    return `"${str}"`;
  };

  const headerLine = headers.map(escapeCell).join(",");
  const rowLines = rows.map((row) => row.map(escapeCell).join(","));
  const csvContent = BOM + [headerLine, ...rowLines].join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  downloadBlobFile(blob, filename);
}

export async function downloadServerCSV(
  endpoint: string,
  fallbackFilename: string
): Promise<void> {
  return downloadServerFile(endpoint, fallbackFilename);
}

export async function downloadServerFile(
  endpoint: string,
  fallbackFilename: string
): Promise<void> {
  const { blob, headers } = await apiClient.getBinary(endpoint);
  let filename = fallbackFilename;
  const disp = headers.get("Content-Disposition") || "";
  const match = disp.match(/filename="?([^";]+)"?/i);
  if (match && match[1]) {
    filename = match[1];
  }
  downloadBlobFile(blob, filename);
}

export async function downloadServerXlsx(
  endpoint: string,
  fallbackFilename: string
): Promise<void> {
  const cleanFallback = fallbackFilename.endsWith(".xlsx")
    ? fallbackFilename
    : `${fallbackFilename}.xlsx`;
  return downloadServerFile(endpoint, cleanFallback);
}

export async function downloadServerPdf(
  endpoint: string,
  fallbackFilename: string
): Promise<void> {
  const cleanFallback = fallbackFilename.endsWith(".pdf")
    ? fallbackFilename
    : `${fallbackFilename}.pdf`;
  return downloadServerFile(endpoint, cleanFallback);
}

export function triggerPrintReport(): void {
  window.print();
}
