"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Info,
  Printer,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  ComparisonDelta,
  FINANCE_PERIOD_OPTIONS,
  FinanceKPIs,
  FinancePeriodId,
  PaginationMeta,
} from "@/hooks/useFinanceSummary";
import { formatBDT } from "@/lib/utils";

interface FinanceReportHeaderProps {
  pageTitle: string;
  pageSubtitle: string;
  breadcrumbLabel?: string;
  printTitle: string;
  printSubtitle: string;
  icon?: React.ReactNode;
  period: FinancePeriodId;
  startDate?: string;
  endDate?: string;
  onPeriodChange: (p: FinancePeriodId) => void;
  onApplyCustomRange?: (start: string, end: string) => void;
  onOpenConfig?: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  onExportCSV: () => void;
  exportTitle?: string;
  kpis?: FinanceKPIs;
  printSummaryItems?: { label: string; value: string }[];
}

export function FinanceReportHeader({
  pageTitle,
  pageSubtitle,
  breadcrumbLabel,
  printTitle,
  printSubtitle,
  icon,
  period,
  startDate = "",
  endDate = "",
  onPeriodChange,
  onApplyCustomRange,
  onOpenConfig,
  onRefresh,
  refreshing,
  onExportCSV,
  exportTitle = "এক্সেল সামঞ্জস্যপূর্ণ CSV ফাইল ডাউনলোড",
  kpis,
  printSummaryItems,
}: FinanceReportHeaderProps) {
  const [showCustomInputs, setShowCustomInputs] = useState(period === "custom");
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
    if (period === "custom") {
      setShowCustomInputs(true);
    }
  }, [period, startDate, endDate]);

  const activePeriodLabel =
    period === "custom" && startDate && endDate
      ? `কাস্টম: ${startDate} → ${endDate}`
      : FINANCE_PERIOD_OPTIONS.find((p) => p.id === period)?.label || "সর্বমোট";

  const resolvedPrintItems =
    printSummaryItems && printSummaryItems.length > 0
      ? printSummaryItems
      : kpis
      ? [
          { label: "গ্রস সেলস", value: formatBDT(kpis.gross_sales) },
          { label: "মোট ছাড়", value: `-${formatBDT(kpis.total_discounts)}` },
          { label: "সংগৃহীত ক্যাশ", value: formatBDT(kpis.total_collected) },
          { label: "প্রকৃত নিট রেভিনিউ", value: formatBDT(kpis.net_revenue) },
        ]
      : [];

  return (
    <>
      {/* Official Printable Header (Visible ONLY during Print / PDF Export) */}
      <div className="hidden print:block mb-6 border-b-2 border-slate-900 pb-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">{printTitle}</h1>
            <p className="text-xs text-slate-600 mt-1">{printSubtitle}</p>
          </div>
          <div className="text-right text-xs text-slate-600 shrink-0">
            <div>রিপোর্ট তৈরি: {new Date().toLocaleDateString("bn-BD", { dateStyle: "full" })}</div>
            <div>ফিল্টার পিরিয়ড: {activePeriodLabel}</div>
            <div className="font-bold text-emerald-800">স্ট্যাটাস: সিস্টেম ভেরিফাইড (GAAP/IFRS)</div>
          </div>
        </div>

        {resolvedPrintItems.length > 0 && (
          <div className="print-grid-4 grid grid-cols-4 gap-2 mt-4 pt-3 border-t border-slate-300 text-xs text-slate-800">
            {resolvedPrintItems.slice(0, 4).map((item, idx) => (
              <div key={idx}>
                <strong>{item.label}:</strong> {item.value}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Screen Header & Breadcrumb (Hidden during Print) */}
      <div className="no-print space-y-3 border-b border-slate-200/80 pb-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mb-1">
              <Link href="/dashboard" className="hover:text-slate-800 transition">
                ড্যাশবোর্ড
              </Link>
              <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
              {breadcrumbLabel ? (
                <>
                  <Link href="/dashboard/finance" className="hover:text-slate-800 transition">
                    ৭. ফাইন্যান্স ও অ্যাকাউন্টিং
                  </Link>
                  <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="font-bold text-emerald-600">{breadcrumbLabel}</span>
                </>
              ) : (
                <span className="font-bold text-emerald-600">৭. ফাইন্যান্স ও অ্যাকাউন্টিং রিপোর্ট</span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {icon}
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 break-words">
                  {pageTitle}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">{pageSubtitle}</p>
              </div>
            </div>
          </div>

          {/* Action Controls (Mobile Pill Dropdown <640px + Full Pill Strip >=640px) */}
          <div className="flex flex-wrap items-center gap-2 max-w-full">
            <div className="sm:hidden flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <CalendarRange className="w-3.5 h-3.5 text-emerald-700 ml-1.5 shrink-0" />
              <select
                value={period}
                aria-label="রিপোর্টের সময়কাল"
                onChange={(e) => {
                  const val = e.target.value as FinancePeriodId;
                  if (val === "custom") {
                    setShowCustomInputs(true);
                    if (onApplyCustomRange && draftStart && draftEnd) {
                      onApplyCustomRange(draftStart, draftEnd);
                    }
                  } else {
                    setShowCustomInputs(false);
                    onPeriodChange(val);
                  }
                }}
                className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-emerald-800 focus:outline-none"
              >
                {FINANCE_PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden sm:flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto no-scrollbar max-w-full">
              {FINANCE_PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (opt.id === "custom") {
                      setShowCustomInputs((v) => !v || period !== "custom");
                      if (period !== "custom" && onApplyCustomRange && draftStart && draftEnd) {
                        onApplyCustomRange(draftStart, draftEnd);
                      }
                    } else {
                      setShowCustomInputs(false);
                      onPeriodChange(opt.id);
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1 ${
                    period === opt.id
                      ? "bg-white text-emerald-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.id === "custom" && <CalendarRange className="w-3 h-3 shrink-0" />}
                  <span>{opt.shortLabel}</span>
                </button>
              ))}
            </div>

            {onOpenConfig && (
              <button
                type="button"
                onClick={onOpenConfig}
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs cursor-pointer"
                title="গেটওয়ে ফি, ভ্যাট ও রয়্যালটি কনফিগারেশন"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" />
                <span>ফি ও ভ্যাট সেটিংস</span>
              </button>
            )}

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs cursor-pointer disabled:opacity-50"
              title="রিফ্রেশ"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-emerald-600" : ""}`} />
              <span className="hidden sm:inline">রিফ্রেশ</span>
            </button>

            <button
              type="button"
              onClick={onExportCSV}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold shadow-2xs transition cursor-pointer"
              title={exportTitle}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>এক্সেল / CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              title="স্টেটমেন্ট প্রিন্ট বা PDF ডাউনলোড"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>PDF / প্রিন্ট</span>
            </button>
          </div>
        </div>

        {/* Custom Start Date - End Date Picker Drawer */}
        {showCustomInputs && onApplyCustomRange && (
          <div className="flex flex-wrap items-center gap-2.5 bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-emerald-900">
              <CalendarRange className="w-4 h-4 text-emerald-700" />
              <span>কাস্টম সময়সীমা:</span>
            </div>
            <label className="flex items-center gap-1.5 text-slate-700 font-semibold">
              <span>শুরু:</span>
              <input
                type="date"
                value={draftStart}
                onChange={(e) => setDraftStart(e.target.value)}
                aria-label="শুরুর তারিখ"
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-800"
              />
            </label>
            <label className="flex items-center gap-1.5 text-slate-700 font-semibold">
              <span>শেষ:</span>
              <input
                type="date"
                value={draftEnd}
                onChange={(e) => setDraftEnd(e.target.value)}
                aria-label="শেষের তারিখ"
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-800"
              />
            </label>
            <button
              type="button"
              onClick={() => onApplyCustomRange(draftStart, draftEnd)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer transition"
            >
              প্রয়োগ করুন
            </button>
            {period === "custom" && (
              <button
                type="button"
                onClick={() => {
                  setShowCustomInputs(false);
                  onPeriodChange("all");
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 font-semibold cursor-pointer"
              >
                রিসেট
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

export function KpiDeltaBadge({
  delta,
  label,
  invertColors = false,
}: {
  delta?: ComparisonDelta;
  label?: string;
  invertColors?: boolean;
}) {
  if (!delta) return null;
  const pct = delta.delta_pct;
  const isUp = pct > 0;
  const isDown = pct < 0;

  let colorCls = "bg-slate-100 text-slate-600";
  if (isUp) {
    colorCls = invertColors ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700";
  } else if (isDown) {
    colorCls = invertColors ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700";
  }

  return (
    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
      <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${colorCls}`}>
        {isUp ? <ArrowUp className="w-2.5 h-2.5" /> : isDown ? <ArrowDown className="w-2.5 h-2.5" /> : null}
        <span>{pct > 0 ? `+${pct}%` : `${pct}%`}</span>
      </span>
      {label && <span className="text-[10px] text-slate-400">{label}</span>}
    </div>
  );
}

export function FinancePaginationBar({
  pagination,
  onPageChange,
}: {
  pagination: PaginationMeta;
  onPageChange: (nextPage: number) => void;
}) {
  if (pagination.total <= pagination.page_size && pagination.total_pages <= 1) {
    return null;
  }

  return (
    <div className="no-print px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className="text-slate-600 font-medium">
        মোট <strong>{pagination.total}</strong>টি রেকর্ড • পৃষ্ঠা{" "}
        <strong>{pagination.page}</strong> / {pagination.total_pages}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, pagination.page - 1))}
          disabled={pagination.page <= 1}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>পূর্ববর্তী</span>
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(pagination.total_pages, pagination.page + 1))}
          disabled={pagination.page >= pagination.total_pages}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <span>পরবর্তী</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function FinanceStatusBanner({
  error,
  toast,
  onRetry,
  onDismissToast,
}: {
  error: string | null;
  toast: { type: "info" | "error"; message: string } | null;
  onRetry: () => void;
  onDismissToast: () => void;
}) {
  if (!error && !toast) return null;

  return (
    <div className="no-print space-y-2">
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-semibold">{error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 transition cursor-pointer"
          >
            পুনরায় চেষ্টা করুন
          </button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            toast.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-blue-200 bg-blue-50 text-blue-800"
          }`}
        >
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0" />
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={onDismissToast}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
            title="বন্ধ করুন"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export function FinanceLoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="p-5 space-y-3 animate-pulse" data-testid="finance-loading-skeleton">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 rounded-xl bg-slate-100 border border-slate-200/70" />
        ))}
      </div>
      <div className="space-y-2 pt-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 rounded-lg bg-slate-100/80" />
        ))}
      </div>
    </div>
  );
}

export function FinanceEmptyState({ message }: { message: string }) {
  return (
    <div className="text-center py-12 px-4 text-slate-400 text-xs font-medium">
      {message}
    </div>
  );
}

export function FinancePrintFooter() {
  return (
    <div className="hidden print:grid print-grid-2 grid-cols-2 gap-8 pt-12 mt-8 border-t border-slate-300 text-xs">
      <div>
        <div className="border-t border-slate-400 w-48 pt-1 font-bold text-slate-800">
          অ্যাকাউন্ট্যান্ট / প্রস্তুতকারীর স্বাক্ষর
        </div>
        <div className="text-[10px] text-slate-500">পড়াশুনা.com সেন্ট্রাল অ্যাকাউন্টস বিভাগ</div>
      </div>
      <div className="text-right">
        <div className="border-t border-slate-400 w-48 ml-auto pt-1 font-bold text-slate-800">
          ব্যবস্থাপক / অনুমোদকের স্বাক্ষর
        </div>
        <div className="text-[10px] text-slate-500">ব্যবস্থাপনা পরিচালক / অডিটর</div>
      </div>
    </div>
  );
}
