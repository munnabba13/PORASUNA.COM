"use client";

import React from "react";
import Link from "next/link";
import {
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  RotateCcw,
  Search,
} from "lucide-react";
import { formatBDT } from "@/lib/utils";
import { useLanguage } from "@/lib/language-context";
import {
  FinanceEmptyState,
  FinanceLoadingSkeleton,
  FinancePaginationBar,
  FinancePrintFooter,
} from "@/components/finance/FinanceSharedUi";

export interface LedgerTransactionRow {
  line_id: string;
  journal_entry_id: string;
  transaction_date: string;
  created_at: string;
  voucher_number: string;
  transaction_id: string;
  order_number: string | null;
  source_type: string;
  source_id: string;
  period_key: string;
  account_code: string;
  account_name: string;
  related_account: string;
  description: string;
  memo: string;
  party_id: string | null;
  party_code: string | null;
  party_name: string | null;
  party_category: string | null;
  debit: string;
  credit: string;
  side: "DEBIT" | "CREDIT";
  running_balance: string;
  running_balance_signed: string;
  running_balance_side: "DR" | "CR";
  is_adjusting: boolean;
}

export interface LedgerStatementSummary {
  normal_balance: string;
  opening_balance: string;
  opening_balance_signed: string;
  opening_balance_side: "DR" | "CR";
  total_debit: string;
  total_credit: string;
  closing_balance: string;
  closing_balance_signed: string;
  closing_balance_side: "DR" | "CR";
  transaction_count: number;
  filtered_transaction_count: number;
  filtered_total_debit: string;
  filtered_total_credit: string;
}

export interface LedgerFilterState {
  datePreset: string;
  dateFrom: string;
  dateTo: string;
  transactionId: string;
  voucherNumber: string;
  sourceType: string;
  dcSide: string;
}

interface LedgerStatementViewProps {
  mode: "account" | "party";
  loading: boolean;
  summary: LedgerStatementSummary;
  transactions: LedgerTransactionRow[];
  pagination: { page: number; page_size: number; total: number; total_pages: number };
  filters: LedgerFilterState;
  onFilterChange: (patch: Partial<LedgerFilterState>) => void;
  onResetFilters: () => void;
  onPageChange: (nextPage: number) => void;
  onExportCsv: () => void;
  onExportXlsx: () => void;
  onExportPdf: () => void;
  onPrint: () => void;
  extraMetaBar?: React.ReactNode;
}

export function LedgerStatementView({
  mode,
  loading,
  summary,
  transactions,
  pagination,
  filters,
  onFilterChange,
  onResetFilters,
  onPageChange,
  onExportCsv,
  onExportXlsx,
  onExportPdf,
  onPrint,
  extraMetaBar,
}: LedgerStatementViewProps) {
  const { language } = useLanguage();
  const isEn = language === "en";

  const presets = [
    { id: "all", labelEn: "All Time", labelBn: "সকল সময়" },
    { id: "today", labelEn: "Today", labelBn: "আজ" },
    { id: "yesterday", labelEn: "Yesterday", labelBn: "গতকাল" },
    { id: "this_week", labelEn: "This Week", labelBn: "এই সপ্তাহ" },
    { id: "this_month", labelEn: "This Month", labelBn: "এই মাস" },
    { id: "previous_month", labelEn: "Previous Month", labelBn: "গত মাস" },
    { id: "this_year", labelEn: "This Year", labelBn: "এই বছর" },
    { id: "custom", labelEn: "Custom Range", labelBn: "কাস্টম তারিখ" },
  ];

  const sourceTypes = [
    { id: "ALL", labelEn: "All Types", labelBn: "সকল ধরন" },
    { id: "ORDER_SETTLED", labelEn: "Order Settled", labelBn: "অর্ডার কালেকশন" },
    { id: "REFUND_ISSUED", labelEn: "Refund Issued", labelBn: "রিফান্ড" },
    { id: "COMMISSION_APPROVED", labelEn: "Commission Accrued", labelBn: "কমিশন অনুমোদন" },
    { id: "COMMISSION_CLAWBACK", labelEn: "Commission Clawback", labelBn: "কমিশন ক্লব্যাক" },
    { id: "COMMISSION_ADJUSTMENT", labelEn: "Commission Adj.", labelBn: "কমিশন সমন্বয়" },
    { id: "PARTNER_PAYOUT_PAID", labelEn: "Partner Payout", labelBn: "পার্টনার পেআউট" },
    { id: "PARTY_OPENING", labelEn: "Opening Balance", labelBn: "প্রারম্ভিক ব্যালেন্স" },
    { id: "ADJUSTMENT", labelEn: "Manual Adjustment", labelBn: "ম্যানুয়াল সমন্বয়" },
    { id: "SUBLEDGER_BACKFILL", labelEn: "Sub-Ledger Sync", labelBn: "সাব-লেজার সিঙ্ক" },
  ];

  const hasSecondaryFilter =
    Boolean(filters.transactionId.trim()) ||
    Boolean(filters.voucherNumber.trim()) ||
    (filters.sourceType && filters.sourceType !== "ALL") ||
    Boolean(filters.dcSide);

  return (
    <div className="space-y-4">
      {/* Header Balance Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">
            {isEn ? "Opening Balance" : "প্রারম্ভিক ব্যালেন্স"}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5 font-mono font-black text-base sm:text-lg text-slate-900">
            <span>{formatBDT(summary.opening_balance)}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
              {summary.opening_balance_side}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">
            {isEn ? "Total Debit (DR)" : "মোট ডেবিট (DR)"}
          </div>
          <div className="mt-1 font-mono font-black text-base sm:text-lg text-emerald-700">
            {formatBDT(summary.total_debit)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">
            {isEn ? "Total Credit (CR)" : "মোট ক্রেডিট (CR)"}
          </div>
          <div className="mt-1 font-mono font-black text-base sm:text-lg text-rose-700">
            {formatBDT(summary.total_credit)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#075E59]/30 bg-emerald-50/30 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-[#075E59]">
            {isEn ? "Closing Balance" : "সমাপনী ব্যালেন্স"}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5 font-mono font-black text-base sm:text-lg text-[#075E59]">
            <span>{formatBDT(summary.closing_balance)}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#075E59] text-white font-bold">
              {summary.closing_balance_side}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs col-span-2 sm:col-span-1">
          <div className="text-[11px] font-bold text-slate-500">
            {isEn ? "Transactions" : "মোট লেনদেন সংখ্যা"}
          </div>
          <div className="mt-1 font-mono font-black text-base sm:text-lg text-slate-900">
            {summary.transaction_count}
            {hasSecondaryFilter && (
              <span className="ml-1.5 text-xs font-semibold text-slate-500">
                ({isEn ? `${summary.filtered_transaction_count} shown` : `${summary.filtered_transaction_count}টি ফিল্টার্ড`})
              </span>
            )}
          </div>
        </div>
      </div>

      {extraMetaBar}

      {/* Filter & Export Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#075E59] mr-1" />
            {presets.map((p) => {
              const active = filters.datePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      datePreset: p.id,
                      ...(p.id !== "custom" ? { dateFrom: "", dateTo: "" } : {}),
                    })
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    active
                      ? "bg-[#075E59] text-white shadow-2xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {isEn ? p.labelEn : p.labelBn}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onPrint}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isEn ? "Print" : "প্রিন্ট"}</span>
            </button>
            <button
              type="button"
              onClick={onExportPdf}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E11D48] hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={onExportXlsx}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#075E59] hover:bg-[#054a46] text-white text-[11px] font-bold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Custom Date Range + Granular Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500">
              {isEn ? "From Date" : "শুরুর তারিখ"}
            </label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => onFilterChange({ datePreset: "custom", dateFrom: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500">
              {isEn ? "To Date" : "শেষের তারিখ"}
            </label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => onFilterChange({ datePreset: "custom", dateTo: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500">
              {isEn ? "Trx ID / Order / Narration" : "TrxID / অর্ডার / বিবরণ"}
            </label>
            <div className="relative">
              <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filters.transactionId}
                onChange={(e) => onFilterChange({ transactionId: e.target.value })}
                placeholder={isEn ? "Search TrxID..." : "TrxID বা বিবরণ..."}
                className="w-full pl-7 pr-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500">
              {isEn ? "Voucher Number" : "ভাউচার নম্বর"}
            </label>
            <input
              type="text"
              value={filters.voucherNumber}
              onChange={(e) => onFilterChange({ voucherNumber: e.target.value })}
              placeholder="JE-2026..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500">
              {isEn ? "Transaction Type" : "লেনদেনের ধরন"}
            </label>
            <select
              value={filters.sourceType}
              onChange={(e) => onFilterChange({ sourceType: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
            >
              {sourceTypes.map((st) => (
                <option key={st.id} value={st.id}>
                  {isEn ? st.labelEn : st.labelBn}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500">
              {isEn ? "Debit / Credit Side" : "ডেবিট / ক্রেডিট"}
            </label>
            <div className="flex gap-1.5">
              <select
                value={filters.dcSide}
                onChange={(e) => onFilterChange({ dcSide: e.target.value })}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
              >
                <option value="">{isEn ? "All (DR & CR)" : "উভয় (DR ও CR)"}</option>
                <option value="DEBIT">{isEn ? "Debit (DR) Only" : "শুধু ডেবিট (DR)"}</option>
                <option value="CREDIT">{isEn ? "Credit (CR) Only" : "শুধু ক্রেডিট (CR)"}</option>
              </select>
              <button
                type="button"
                onClick={onResetFilters}
                title={isEn ? "Reset filters" : "ফিল্টার রিসেট করুন"}
                className="px-2 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Chronological Ledger Statement Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        {loading ? (
          <FinanceLoadingSkeleton rows={7} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[900px]">
                <thead>
                  <tr className="bg-[#12141F] text-white text-[10px] font-bold uppercase tracking-wider">
                    <th className="py-3 px-3.5">{isEn ? "Date" : "তারিখ"}</th>
                    <th className="py-3 px-3.5">{isEn ? "Voucher No." : "ভাউচার নম্বর"}</th>
                    <th className="py-3 px-3.5">{isEn ? "Trx ID / Ref" : "TrxID / রেফারেন্স"}</th>
                    <th className="py-3 px-3.5">{isEn ? "Description / Narration" : "বিবরণ / ন্যারেশন"}</th>
                    <th className="py-3 px-3.5">
                      {mode === "party"
                        ? isEn ? "Account & Contra" : "অ্যাকাউন্ট ও প্রতি-হিসাব"
                        : isEn ? "Related Account / Party" : "সম্পর্কিত অ্যাকাউন্ট / পার্টি"}
                    </th>
                    <th className="py-3 px-3.5 text-right">{isEn ? "Debit (DR)" : "ডেবিট (DR)"}</th>
                    <th className="py-3 px-3.5 text-right">{isEn ? "Credit (CR)" : "ক্রেডিট (CR)"}</th>
                    <th className="py-3 px-3.5 text-right">{isEn ? "Running Balance" : "চলমান ব্যালেন্স"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {/* Opening Balance Row */}
                  <tr className="bg-emerald-50/70 font-semibold text-slate-800 border-b border-emerald-200/70">
                    <td className="py-2.5 px-3.5 font-mono text-[11px]">—</td>
                    <td className="py-2.5 px-3.5 font-mono text-[11px] font-bold text-[#075E59]">OPENING</td>
                    <td className="py-2.5 px-3.5 text-slate-500">—</td>
                    <td className="py-2.5 px-3.5" colSpan={2}>
                      {isEn
                        ? "Opening Balance brought forward (B/F)"
                        : "প্রারম্ভিক ব্যালেন্স (পূর্ববর্তী সময়কালের জের)"}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono">—</td>
                    <td className="py-2.5 px-3.5 text-right font-mono">—</td>
                    <td className="py-2.5 px-3.5 text-right font-mono font-black text-[#075E59] whitespace-nowrap">
                      {formatBDT(summary.opening_balance)}{" "}
                      <span className="text-[10px] font-bold px-1 py-0.5 rounded bg-[#075E59]/10">
                        {summary.opening_balance_side}
                      </span>
                    </td>
                  </tr>

                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={8}>
                        <FinanceEmptyState
                          message={
                            isEn
                              ? "No ledger transactions recorded in this date range / filter."
                              : "নির্বাচিত সময়সীমা বা ফিল্টারে কোনো লেজার লেনদেন পাওয়া যায়নি।"
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    transactions.map((tx) => {
                      const dNum = parseFloat(tx.debit);
                      const cNum = parseFloat(tx.credit);
                      return (
                        <tr key={tx.line_id} className="hover:bg-slate-50/90 transition-colors">
                          <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {tx.transaction_date}
                          </td>
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <span className="font-mono font-bold text-slate-800">{tx.voucher_number}</span>
                            <div className="text-[10px] text-slate-400">{tx.source_type}</div>
                          </td>
                          <td className="py-2.5 px-3.5 font-mono text-[11px] font-semibold text-[#0b836c] whitespace-nowrap">
                            {tx.transaction_id}
                          </td>
                          <td className="py-2.5 px-3.5 max-w-[260px]">
                            <div className="font-semibold text-slate-800 leading-snug">{tx.description}</div>
                          </td>
                          <td className="py-2.5 px-3.5 max-w-[240px]">
                            {mode === "party" && (
                              <Link
                                href={`/dashboard/finance/ledger/${encodeURIComponent(tx.account_code)}`}
                                className="inline-flex items-center gap-1 font-mono font-bold text-[11px] text-[#075E59] hover:underline"
                              >
                                <span>{tx.account_code}</span>
                                <span className="font-sans font-semibold">- {tx.account_name}</span>
                              </Link>
                            )}
                            <div className="text-[11px] text-slate-600 truncate" title={tx.related_account}>
                              {mode === "party" ? `vs ${tx.related_account}` : tx.related_account}
                            </div>
                            {mode === "account" && tx.party_code && (
                              <Link
                                href={`/dashboard/finance/parties/${encodeURIComponent(tx.party_code)}`}
                                className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-[#075E59] text-[10px] font-bold hover:bg-emerald-100"
                              >
                                {tx.party_code} — {tx.party_name}
                              </Link>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-emerald-700 whitespace-nowrap">
                            {dNum > 0 ? formatBDT(tx.debit) : "—"}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-rose-700 whitespace-nowrap">
                            {cNum > 0 ? formatBDT(tx.credit) : "—"}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                            {formatBDT(tx.running_balance)}{" "}
                            <span
                              className={`text-[10px] font-bold px-1 py-0.5 rounded ${
                                tx.running_balance_side === "DR"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              {tx.running_balance_side}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}

                  {/* Closing Balance Row */}
                  <tr className="bg-slate-100/90 font-bold text-slate-900 border-t-2 border-slate-300">
                    <td className="py-3 px-3.5 font-mono text-[11px]">—</td>
                    <td className="py-3 px-3.5 font-mono text-[11px] text-[#075E59]">CLOSING</td>
                    <td className="py-3 px-3.5">—</td>
                    <td className="py-3 px-3.5" colSpan={2}>
                      {hasSecondaryFilter
                        ? isEn
                          ? `Filtered Totals (Period Closing Balance: ${formatBDT(summary.closing_balance)} ${summary.closing_balance_side})`
                          : `ফিল্টারকৃত যোগফল (সমাপনী ব্যালেন্স: ${formatBDT(summary.closing_balance)} ${summary.closing_balance_side})`
                        : isEn
                        ? "Period Total & Closing Balance carried forward (C/F)"
                        : "সময়কালের মোট যোগফল ও সমাপনী জের"}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono text-emerald-800 whitespace-nowrap">
                      {formatBDT(hasSecondaryFilter ? summary.filtered_total_debit : summary.total_debit)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono text-rose-800 whitespace-nowrap">
                      {formatBDT(hasSecondaryFilter ? summary.filtered_total_credit : summary.total_credit)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono font-black text-[#075E59] whitespace-nowrap">
                      {formatBDT(summary.closing_balance)}{" "}
                      <span className="text-[10px] px-1 py-0.5 rounded bg-[#075E59] text-white">
                        {summary.closing_balance_side}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {pagination.total_pages > 1 && (
              <FinancePaginationBar pagination={pagination} onPageChange={onPageChange} />
            )}
          </>
        )}
      </div>

      <FinancePrintFooter />
    </div>
  );
}
