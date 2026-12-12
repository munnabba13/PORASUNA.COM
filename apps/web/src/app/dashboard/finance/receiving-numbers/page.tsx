"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Smartphone,
  FileSpreadsheet,
  Search,
  ExternalLink,
  CalendarRange,
  Eye,
  X,
  CheckCircle2,
  Clock,
  Ban,
  RotateCcw,
  History,
  Settings2,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import { downloadServerCSV, downloadServerXlsx } from "@/lib/export-utils";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import { FinanceOrderAuditDrawer } from "@/components/finance/FinanceOrderAuditDrawer";
import InvoicePreviewModal from "@/components/dashboard/orders/InvoicePreviewModal";
import { getPaymentStatusStyle } from "@/components/dashboard/orders/types";
import {
  buildFinanceFilterQuery,
  PaginationMeta,
  useFinanceSummary,
} from "@/hooks/useFinanceSummary";
import {
  FinanceEmptyState,
  FinanceLoadingSkeleton,
  FinancePaginationBar,
  FinancePrintFooter,
  FinanceReportHeader,
  FinanceStatusBanner,
} from "@/components/finance/FinanceSharedUi";

interface UsagePeriodItem {
  id: string;
  activated_at?: string | null;
  deactivated_at?: string | null;
  reason?: string;
}

interface ReceivingAccountSummaryRow {
  account_id: string | null;
  method: "BKASH" | "NAGAD";
  method_label: string;
  gateway_key: string;
  account_number: string;
  account_type: string;
  account_type_label?: string;
  label: string;
  is_active: boolean;
  activated_at?: string | null;
  deactivated_at?: string | null;
  usage_periods: UsagePeriodItem[];
  total_transactions: number;
  total_submitted_amount: string;
  approved_count: number;
  approved_collection: string;
  pending_count: number;
  pending_amount: string;
  rejected_count: number;
  rejected_amount: string;
  refunded_count: number;
  refunded_amount: string;
  net_collection: string;
  first_transaction_at?: string | null;
  last_transaction_at?: string | null;
}

interface DateBreakdownRow {
  bucket_key: string;
  label: string;
  transactions_count: number;
  bkash_approved: string;
  nagad_approved: string;
  personal_bkash_approved?: string;
  merchant_bkash_approved?: string;
  personal_nagad_approved?: string;
  merchant_nagad_approved?: string;
  approved_amount: string;
  pending_amount: string;
  rejected_amount: string;
  refunded_amount: string;
  net_collection: string;
}

interface ReceivingAccountsReportData {
  period: string;
  start_date?: string | null;
  end_date?: string | null;
  method: string;
  account_type?: string;
  status: string;
  granularity: "daily" | "weekly" | "monthly";
  summary: {
    total_personal_bkash_approved?: string;
    total_personal_bkash_net?: string;
    total_personal_bkash_accounts?: number;
    total_merchant_bkash_approved?: string;
    total_merchant_bkash_net?: string;
    total_merchant_bkash_accounts?: number;
    total_personal_nagad_approved?: string;
    total_personal_nagad_net?: string;
    total_personal_nagad_accounts?: number;
    total_merchant_nagad_approved?: string;
    total_merchant_nagad_net?: string;
    total_merchant_nagad_accounts?: number;
    total_bkash_approved: string;
    total_bkash_net: string;
    total_bkash_accounts: number;
    total_nagad_approved: string;
    total_nagad_net: string;
    total_nagad_accounts: number;
    combined_approved_collection: string;
    combined_net_collection: string;
    total_historical_accounts: number;
    active_accounts_count: number;
    total_transactions: number;
    total_submitted_amount: string;
    total_pending_amount: string;
    total_pending_count: number;
    total_rejected_amount: string;
    total_rejected_count: number;
    total_refunded_amount: string;
    total_refunded_count: number;
  };
  accounts: ReceivingAccountSummaryRow[];
  date_breakdown: DateBreakdownRow[];
}

function formatDateTimeShort(iso?: string | null): string {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function ReceivingNumbersReportContent() {
  const searchParams = useSearchParams();
  const initialAccountId = searchParams.get("account_id");

  const {
    period,
    startDate,
    endDate,
    setPeriod,
    applyCustomDateRange,
    toast,
    setToast,
    showToast,
  } = useFinanceSummary();

  const [methodFilter, setMethodFilter] = useState<"all" | "bkash" | "nagad">("all");
  const [accountTypeFilter, setAccountTypeFilter] = useState<"all" | "personal" | "merchant">("all");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [granularity, setGranularity] = useState<"daily" | "weekly" | "monthly">("daily");
  const [numberFilter, setNumberFilter] = useState<string>("");
  const [searchInput, setSearchInput] = useState<string>("");
  const [appliedSearch, setAppliedSearch] = useState<string>("");

  const [report, setReport] = useState<ReceivingAccountsReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingXlsx, setExportingXlsx] = useState<boolean>(false);

  // Individual Receiving Number Drill-Down Modal State
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(initialAccountId);
  const [drillData, setDrillData] = useState<any | null>(null);
  const [drillLoading, setDrillLoading] = useState<boolean>(false);
  const [drillStatus, setDrillStatus] = useState<string>("ALL");
  const [drillSearch, setDrillSearch] = useState<string>("");
  const [appliedDrillSearch, setAppliedDrillSearch] = useState<string>("");
  const [drillPage, setDrillPage] = useState<number>(1);
  const [drillPagination, setDrillPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 20,
    total: 0,
    total_pages: 1,
  });

  // Order Audit Drawer & Invoice Modal
  const [drawerOrder, setDrawerOrder] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchInput.trim()), 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedDrillSearch(drillSearch.trim());
      setDrillPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [drillSearch]);

  const buildReportQuery = useCallback(
    (extra?: Record<string, string | number | undefined | null>) =>
      buildFinanceFilterQuery(period, startDate, endDate, {
        method: methodFilter,
        account_type: accountTypeFilter,
        receiving_number: numberFilter.trim() || undefined,
        status: statusFilter,
        search: appliedSearch || undefined,
        granularity,
        ...(extra || {}),
      }),
    [period, startDate, endDate, methodFilter, accountTypeFilter, numberFilter, statusFilter, appliedSearch, granularity]
  );

  const loadReport = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const q = buildReportQuery();
        const res: any = await apiClient.get(`/admin/finance/receiving-accounts?${q}`, { cache: "no-store" });
        if (res?.success && res.data) {
          setReport(res.data);
        }
      } catch (err: any) {
        setError(err?.message || "রিসিভিং নম্বর কালেকশন রিপোর্ট লোড করা যায়নি।");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildReportQuery]
  );

  useEffect(() => {
    loadReport(false);
  }, [loadReport]);

  const loadDrillDown = useCallback(async () => {
    if (!selectedAccountId) {
      setDrillData(null);
      return;
    }
    setDrillLoading(true);
    try {
      const q = buildFinanceFilterQuery(period, startDate, endDate, {
        status: drillStatus,
        search: appliedDrillSearch || undefined,
        page: drillPage,
        page_size: 20,
      });
      const res: any = await apiClient.get(
        `/admin/finance/receiving-accounts/${selectedAccountId}/transactions?${q}`,
        { cache: "no-store" }
      );
      if (res?.success && res.data) {
        setDrillData(res.data);
        if (res.data.pagination) {
          setDrillPagination(res.data.pagination);
        }
      }
    } catch (err: any) {
      showToast(err?.message || "নির্বাচিত নম্বরের লেনদেন লোড ব্যর্থ হয়েছে।", "error");
    } finally {
      setDrillLoading(false);
    }
  }, [selectedAccountId, period, startDate, endDate, drillStatus, appliedDrillSearch, drillPage, showToast]);

  useEffect(() => {
    loadDrillDown();
  }, [loadDrillDown]);

  const handleExportCSV = async () => {
    if (!report || (report.accounts.length === 0 && report.date_breakdown.length === 0)) {
      showToast("বর্তমান ফিল্টারে এক্সপোর্ট করার মতো কোনো ডাটা নেই।", "info");
      return;
    }
    try {
      const q = buildReportQuery({ export: "csv" });
      await downloadServerCSV(
        `/admin/finance/receiving-accounts?${q}`,
        `porasuna_receiving_numbers_${methodFilter}_${accountTypeFilter}_${period}.csv`
      );
    } catch (err: any) {
      showToast(err?.message || "CSV ডাউনলোড করা যায়নি।", "error");
    }
  };

  const handleExportXLSX = async () => {
    if (!report || (report.accounts.length === 0 && report.date_breakdown.length === 0)) {
      showToast("বর্তমান ফিল্টারে এক্সপোর্ট করার মতো কোনো ডাটা নেই।", "info");
      return;
    }
    setExportingXlsx(true);
    try {
      const q = buildReportQuery({ export: "xlsx" });
      await downloadServerXlsx(
        `/admin/finance/receiving-accounts?${q}`,
        `porasuna_receiving_numbers_${methodFilter}_${accountTypeFilter}_${period}.xlsx`
      );
    } catch (err: any) {
      showToast(err?.message || "Excel (.xlsx) ডাউনলোড করা যায়নি।", "error");
    } finally {
      setExportingXlsx(false);
    }
  };

  const handleDrillExport = async (fmt: "csv" | "xlsx") => {
    if (!selectedAccountId || !drillData?.items?.length) {
      showToast("ডাউনলোডের জন্য কোনো লেনদেন পাওয়া যায়নি।", "info");
      return;
    }
    const q = buildFinanceFilterQuery(period, startDate, endDate, {
      status: drillStatus,
      search: appliedDrillSearch || undefined,
      export: fmt,
    });
    const num = drillData?.account?.account_number || selectedAccountId;
    try {
      if (fmt === "xlsx") {
        await downloadServerXlsx(
          `/admin/finance/receiving-accounts/${selectedAccountId}/transactions?${q}`,
          `porasuna_account_${num}_${period}.xlsx`
        );
      } else {
        await downloadServerCSV(
          `/admin/finance/receiving-accounts/${selectedAccountId}/transactions?${q}`,
          `porasuna_account_${num}_${period}.csv`
        );
      }
    } catch (err: any) {
      showToast(err?.message || "রিপোর্ট ডাউনলোড ব্যর্থ হয়েছে।", "error");
    }
  };

  const summary = report?.summary;
  const accounts = report?.accounts || [];
  const dateBreakdown = report?.date_breakdown || [];
  const combinedApprovedFloat = parseFloat(summary?.combined_approved_collection || "0") || 0;

  return (
    <div className="space-y-6 pb-16">
      <FinanceReportHeader
        pageTitle="Payment Receiving Number-Wise Collection Report"
        pageSubtitle="ঐতিহাসিক ও বর্তমান প্রতিটি Personal & Merchant bKash ও Nagad রিসিভিং নম্বরভিত্তিক কালেকশন, পেন্ডিং, রিফান্ড ও তারিখভিত্তিক অডিট"
        breadcrumbLabel="রিসিভিং নম্বর কালেকশন"
        printTitle="পড়াশুনা.com — রিসিভিং নম্বরভিত্তিক কালেকশন রিপোর্ট"
        printSubtitle="Personal & Merchant bKash / Nagad Historical Account-Wise Collection Statement"
        icon={
          <div className="p-2.5 rounded-xl bg-teal-100 text-[#075E59] shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
        }
        period={period}
        startDate={startDate}
        endDate={endDate}
        onPeriodChange={setPeriod}
        onApplyCustomRange={applyCustomDateRange}
        onRefresh={() => loadReport(true)}
        refreshing={refreshing}
        onExportCSV={handleExportCSV}
        exportTitle="রিসিভিং নম্বর কালেকশন CSV ডাউনলোড"
        printSummaryItems={
          summary
            ? [
                { label: "বিকাশ অনুমোদিত", value: formatBDT(summary.total_bkash_approved) },
                { label: "নগদ অনুমোদিত", value: formatBDT(summary.total_nagad_approved) },
                { label: "মোট অনুমোদিত", value: formatBDT(summary.combined_approved_collection) },
                { label: "নিট কালেকশন", value: formatBDT(summary.combined_net_collection) },
              ]
            : undefined
        }
      />

      <FinanceStatusBanner
        error={error}
        toast={toast}
        onRetry={() => loadReport(true)}
        onDismissToast={() => setToast(null)}
      />

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="no-print">
          <FinanceNavTabs period={period} startDate={startDate} endDate={endDate} />
        </div>

        {loading ? (
          <FinanceLoadingSkeleton rows={6} />
        ) : (
          <div className="p-5 space-y-6">
            {/* Method & Account Type Filters + Excel .xlsx Export Bar */}
            <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl w-fit text-xs font-bold">
                  {(
                    [
                      { id: "all" as const, label: "সকল মেথড (Combined)" },
                      { id: "bkash" as const, label: "bKash Only" },
                      { id: "nagad" as const, label: "Nagad Only" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMethodFilter(m.id)}
                      className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                        methodFilter === m.id
                          ? "bg-white text-[#075E59] shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl w-fit text-xs font-bold">
                  {(
                    [
                      { id: "all" as const, label: "সকল ধরন" },
                      { id: "personal" as const, label: "Personal Only" },
                      { id: "merchant" as const, label: "Merchant Only" },
                    ] as const
                  ).map((at) => (
                    <button
                      key={at.id}
                      type="button"
                      onClick={() => setAccountTypeFilter(at.id)}
                      className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                        accountTypeFilter === at.id
                          ? "bg-slate-900 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {at.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingXlsx}
                  onClick={handleExportXLSX}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>{exportingXlsx ? "Excel তৈরি হচ্ছে..." : "Excel (.xlsx) ডাউনলোড"}</span>
                </button>
                <Link
                  href="/dashboard/frontend/payments"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  <Settings2 className="w-3.5 h-3.5 text-[#0b836c]" />
                  <span>নম্বর কনফিগারেশন</span>
                </Link>
              </div>
            </div>

            {/* Section 8A: Overall Collection KPI Cards */}
            {summary && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-2xl border border-pink-200 bg-pink-50/40 space-y-1">
                    <div className="text-[11px] font-bold text-[#E2136E]">
                      সম্মিলিত bKash কালেকশন
                    </div>
                    <div className="text-2xl font-black text-slate-900 font-mono">
                      {formatBDT(summary.total_bkash_approved)}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      নম্বর: <strong>{summary.total_bkash_accounts}টি</strong> • নিট:{" "}
                      <strong>{formatBDT(summary.total_bkash_net)}</strong>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-orange-200 bg-orange-50/40 space-y-1">
                    <div className="text-[11px] font-bold text-[#ED1C24]">
                      সম্মিলিত Nagad কালেকশন
                    </div>
                    <div className="text-2xl font-black text-slate-900 font-mono">
                      {formatBDT(summary.total_nagad_approved)}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      নম্বর: <strong>{summary.total_nagad_accounts}টি</strong> • নিট:{" "}
                      <strong>{formatBDT(summary.total_nagad_net)}</strong>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-1">
                    <div className="text-[11px] font-bold text-[#075E59]">
                      সর্বমোট অনুমোদিত (৪ মেথড)
                    </div>
                    <div className="text-2xl font-black text-emerald-700 font-mono">
                      {formatBDT(summary.combined_approved_collection)}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      ঐতিহাসিক নম্বর: <strong>{summary.total_historical_accounts}টি</strong> ({summary.active_accounts_count} সক্রিয়) •{" "}
                      {summary.total_transactions} লেনদেন
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-1">
                    <div className="text-[11px] font-bold text-slate-700">
                      প্রকৃত নিট কালেকশন (রিফান্ড বাদে)
                    </div>
                    <div className="text-2xl font-black text-slate-900 font-mono">
                      {formatBDT(summary.combined_net_collection)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      মোট সাবমিটকৃত: {formatBDT(summary.total_submitted_amount)}
                    </div>
                  </div>
                </div>

                {/* 4-Channel Personal vs Merchant Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl border border-pink-200/80 bg-white flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">Personal bKash (Send Money)</div>
                      <div className="font-mono font-black text-[#E2136E] text-sm">
                        {formatBDT(summary.total_personal_bkash_approved || "0.00")}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-pink-50 text-pink-800 text-[10px] font-bold">
                      {summary.total_personal_bkash_accounts || 0}টি
                    </span>
                  </div>

                  <div className="p-3 rounded-xl border border-fuchsia-200/80 bg-white flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">bKash Merchant (Make Payment)</div>
                      <div className="font-mono font-black text-fuchsia-700 text-sm">
                        {formatBDT(summary.total_merchant_bkash_approved || "0.00")}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-fuchsia-50 text-fuchsia-800 text-[10px] font-bold">
                      {summary.total_merchant_bkash_accounts || 0}টি
                    </span>
                  </div>

                  <div className="p-3 rounded-xl border border-orange-200/80 bg-white flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">Personal Nagad (Send Money)</div>
                      <div className="font-mono font-black text-[#ED1C24] text-sm">
                        {formatBDT(summary.total_personal_nagad_approved || "0.00")}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-800 text-[10px] font-bold">
                      {summary.total_personal_nagad_accounts || 0}টি
                    </span>
                  </div>

                  <div className="p-3 rounded-xl border border-amber-200/80 bg-white flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">Nagad Merchant (Make Payment)</div>
                      <div className="font-mono font-black text-amber-700 text-sm">
                        {formatBDT(summary.total_merchant_nagad_approved || "0.00")}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">
                      {summary.total_merchant_nagad_accounts || 0}টি
                    </span>
                  </div>
                </div>

                {/* Non-revenue Status Breakdown Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
                    <span className="font-bold text-amber-800 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>পেন্ডিং (অ-অনুমোদিত) ({summary.total_pending_count}টি)</span>
                    </span>
                    <strong className="font-mono text-amber-900">{formatBDT(summary.total_pending_amount)}</strong>
                  </div>
                  <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between">
                    <span className="font-bold text-rose-800 flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5" />
                      <span>বাতিল / Rejected ({summary.total_rejected_count}টি)</span>
                    </span>
                    <strong className="font-mono text-rose-900">{formatBDT(summary.total_rejected_amount)}</strong>
                  </div>
                  <div className="px-4 py-2.5 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between">
                    <span className="font-bold text-purple-800 flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>রিফান্ডকৃত ({summary.total_refunded_count}টি)</span>
                    </span>
                    <strong className="font-mono text-purple-900">{formatBDT(summary.total_refunded_amount)}</strong>
                  </div>
                </div>
              </div>
            )}

            {/* Filter Toolbar */}
            <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/80 border border-slate-200 rounded-xl p-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="নম্বর, TrxID, শিক্ষার্থী, অর্ডার # খুঁজুন..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <input
                  type="text"
                  value={numberFilter}
                  onChange={(e) => setNumberFilter(e.target.value)}
                  placeholder="নির্দিষ্ট রিসিভিং নম্বর (017...)"
                  className="w-44 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-emerald-600"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">সকল স্ট্যাটাস</option>
                  <option value="SUCCESS">অনুমোদিত (SUCCESS)</option>
                  <option value="PENDING">পেন্ডিং (PENDING)</option>
                  <option value="FAILED">বাতিল (FAILED)</option>
                  <option value="REFUNDED">রিফান্ড (REFUNDED)</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500 font-semibold flex items-center gap-1 mr-1">
                  <CalendarRange className="w-3.5 h-3.5" />
                  <span>গ্রুপিং:</span>
                </span>
                {(
                  [
                    { id: "daily" as const, label: "দৈনিক" },
                    { id: "weekly" as const, label: "সাপ্তাহিক" },
                    { id: "monthly" as const, label: "মাসিক" },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGranularity(g.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer transition ${
                      granularity === g.id
                        ? "bg-[#0b836c] text-white border-[#0b836c]"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Section 8B: Individual Historical & Active Receiving Number Table */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-[#0b836c]" />
                  <span>প্রতিটি রিসিভিং নম্বরভিত্তিক কালেকশন হিসাব ({accounts.length}টি নম্বর)</span>
                </h2>
                <span className="text-[11px] text-slate-500">
                  যেকোনো নম্বরের সব লেনদেন দেখতে বিস্তারিত বাটনে ক্লিক করুন
                </span>
              </div>

              {accounts.length === 0 ? (
                <FinanceEmptyState message="নির্বাচিত ফিল্টারে কোনো রিসিভিং নম্বর বা ম্যানুয়াল লেনদেন পাওয়া যায়নি।" />
              ) : (
                <>
                  {/* Mobile Cards */}
                  <div className="md:hidden divide-y divide-slate-100 no-print">
                    {accounts.map((acc) => {
                      const approvedFloat = parseFloat(acc.approved_collection || "0") || 0;
                      const sharePct =
                        combinedApprovedFloat > 0
                          ? Math.round((approvedFloat / combinedApprovedFloat) * 100)
                          : 0;
                      return (
                        <div key={`${acc.account_id || "leg"}-${acc.account_number}`} className="p-4 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-black text-white ${
                                    acc.method === "BKASH" ? "bg-[#E2136E]" : "bg-[#ED1C24]"
                                  }`}
                                >
                                  {acc.method}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    acc.account_type === "merchant"
                                      ? "bg-slate-900 text-white"
                                      : "bg-slate-200 text-slate-800"
                                  }`}
                                >
                                  {acc.account_type_label || (acc.account_type === "merchant" ? "Merchant" : "Personal")}
                                </span>
                                <span className="font-mono font-black text-sm text-slate-900">
                                  {acc.account_number}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    acc.is_active
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {acc.is_active ? "Active" : "Historical"}
                                </span>
                              </div>
                              {acc.label && <p className="text-[11px] text-slate-500 mt-0.5">{acc.label}</p>}
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-black text-emerald-700 text-base">
                                {formatBDT(acc.net_collection)}
                              </div>
                              <div className="text-[10px] text-slate-500">{acc.total_transactions} Tx ({sharePct}%)</div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl text-[11px]">
                            <div>অনুমোদিত: <strong className="text-emerald-700">{formatBDT(acc.approved_collection)}</strong></div>
                            <div>পেন্ডিং: <strong className="text-amber-700">{formatBDT(acc.pending_amount)}</strong></div>
                            <div>বাতিল: <strong className="text-rose-700">{formatBDT(acc.rejected_amount)}</strong></div>
                            <div>রিফান্ড: <strong className="text-purple-700">{formatBDT(acc.refunded_amount)}</strong></div>
                          </div>

                          {acc.account_id && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedAccountId(acc.account_id);
                                setDrillPage(1);
                                setDrillStatus("ALL");
                                setDrillSearch("");
                              }}
                              className="w-full py-2 rounded-xl bg-[#0b836c] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>লেনদেন বিস্তারিত দেখুন</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block print:block overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                          <th className="py-3 px-4">মেথড ও রিসিভিং নম্বর</th>
                          <th className="py-3 px-3">ব্যবহারের সময়কাল</th>
                          <th className="py-3 px-3 text-right">লেনদেন</th>
                          <th className="py-3 px-3 text-right">সাবমিটকৃত</th>
                          <th className="py-3 px-3 text-right text-emerald-700">অনুমোদিত কালেকশন</th>
                          <th className="py-3 px-3 text-right text-amber-700">পেন্ডিং</th>
                          <th className="py-3 px-3 text-right text-rose-700">বাতিল / রিফান্ড</th>
                          <th className="py-3 px-3 text-right text-slate-900">নিট কালেকশন</th>
                          <th className="py-3 px-3 text-right no-print">বিস্তারিত</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {accounts.map((acc) => {
                          const approvedFloat = parseFloat(acc.approved_collection || "0") || 0;
                          const sharePct =
                            combinedApprovedFloat > 0
                              ? Math.round((approvedFloat / combinedApprovedFloat) * 100)
                              : 0;
                          return (
                            <tr
                              key={`${acc.account_id || "leg"}-${acc.account_number}`}
                              className="hover:bg-slate-50/90 transition"
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-black text-white shrink-0 ${
                                      acc.method === "BKASH" ? "bg-[#E2136E]" : "bg-[#ED1C24]"
                                    }`}
                                  >
                                    {acc.method}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                                      acc.account_type === "merchant"
                                        ? "bg-slate-900 text-white"
                                        : "bg-slate-200 text-slate-800"
                                    }`}
                                  >
                                    {acc.account_type_label || (acc.account_type === "merchant" ? "Merchant" : "Personal")}
                                  </span>
                                  <span className="font-mono font-black text-slate-900 text-sm">
                                    {acc.account_number}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                      acc.is_active
                                        ? "bg-emerald-100 text-emerald-800"
                                        : "bg-slate-200 text-slate-700"
                                    }`}
                                  >
                                    {acc.is_active ? "Active" : "Historical"}
                                  </span>
                                </div>
                                {acc.label && (
                                  <div className="text-[11px] text-slate-500 mt-0.5">{acc.label}</div>
                                )}
                                <div className="mt-1.5 flex items-center gap-2">
                                  <div className="w-24 bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        acc.method === "BKASH" ? "bg-[#E2136E]" : "bg-[#ED1C24]"
                                      }`}
                                      style={{ width: `${Math.min(100, sharePct)}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] font-bold text-slate-500">{sharePct}% অংশ</span>
                                </div>
                              </td>

                              <td className="py-3 px-3 text-[11px] text-slate-600">
                                <div>চালু: {formatDateTimeShort(acc.activated_at)}</div>
                                {acc.deactivated_at && (
                                  <div>বন্ধ: {formatDateTimeShort(acc.deactivated_at)}</div>
                                )}
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  ১ম Tx: {formatDateTimeShort(acc.first_transaction_at)} • শেষ:{" "}
                                  {formatDateTimeShort(acc.last_transaction_at)}
                                </div>
                              </td>

                              <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                                {acc.total_transactions}
                              </td>

                              <td className="py-3 px-3 text-right font-mono text-slate-600">
                                {formatBDT(acc.total_submitted_amount)}
                              </td>

                              <td className="py-3 px-3 text-right font-mono font-black text-emerald-700">
                                <div>{formatBDT(acc.approved_collection)}</div>
                                <div className="text-[10px] font-medium text-slate-500">
                                  ({acc.approved_count}টি)
                                </div>
                              </td>

                              <td className="py-3 px-3 text-right font-mono text-amber-700">
                                <div>{formatBDT(acc.pending_amount)}</div>
                                <div className="text-[10px] text-slate-400">({acc.pending_count}টি)</div>
                              </td>

                              <td className="py-3 px-3 text-right font-mono text-[11px]">
                                <div className="text-rose-700">বাতিল: {formatBDT(acc.rejected_amount)}</div>
                                <div className="text-purple-700">রিফান্ড: {formatBDT(acc.refunded_amount)}</div>
                              </td>

                              <td className="py-3 px-3 text-right font-mono font-black text-slate-900 text-sm">
                                {formatBDT(acc.net_collection)}
                              </td>

                              <td className="py-3 px-3 text-right no-print">
                                {acc.account_id ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedAccountId(acc.account_id);
                                      setDrillPage(1);
                                      setDrillStatus("ALL");
                                      setDrillSearch("");
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#075E59] text-white font-bold text-[11px] cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>লেনদেন</span>
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-slate-400">Legacy</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Section 8C: Date-Wise Collection Summary Table */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-black text-slate-900">
                  তারিখভিত্তিক ম্যানুয়াল কালেকশন সারাংশ (
                  {granularity === "monthly" ? "মাসিক" : granularity === "weekly" ? "সাপ্তাহিক" : "দৈনিক"})
                </h2>
                <span className="text-[11px] text-slate-500">{dateBreakdown.length}টি পিরিয়ড</span>
              </div>

              {dateBreakdown.length === 0 ? (
                <FinanceEmptyState message="নির্বাচিত সময়ে কোনো তারিখভিত্তিক ম্যানুয়াল লেনদেন পাওয়া যায়নি।" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-4">তারিখ / পিরিয়ড</th>
                        <th className="py-2.5 px-3 text-right">লেনদেন</th>
                        <th className="py-2.5 px-3 text-right text-[#E2136E]">bKash অনুমোদিত</th>
                        <th className="py-2.5 px-3 text-right text-[#ED1C24]">Nagad অনুমোদিত</th>
                        <th className="py-2.5 px-3 text-right text-emerald-700">মোট অনুমোদিত</th>
                        <th className="py-2.5 px-3 text-right text-amber-700">পেন্ডিং</th>
                        <th className="py-2.5 px-3 text-right text-rose-700">বাতিল</th>
                        <th className="py-2.5 px-3 text-right text-purple-700">রিফান্ড</th>
                        <th className="py-2.5 px-4 text-right text-slate-900">নিট কালেকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {dateBreakdown.map((d) => (
                        <tr key={d.bucket_key} className="hover:bg-slate-50 transition">
                          <td className="py-2.5 px-4 font-sans font-bold text-slate-800">{d.label}</td>
                          <td className="py-2.5 px-3 text-right">{d.transactions_count}</td>
                          <td className="py-2.5 px-3 text-right text-[#E2136E]">{formatBDT(d.bkash_approved)}</td>
                          <td className="py-2.5 px-3 text-right text-[#ED1C24]">{formatBDT(d.nagad_approved)}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                            {formatBDT(d.approved_amount)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-amber-700">{formatBDT(d.pending_amount)}</td>
                          <td className="py-2.5 px-3 text-right text-rose-700">{formatBDT(d.rejected_amount)}</td>
                          <td className="py-2.5 px-3 text-right text-purple-700">{formatBDT(d.refunded_amount)}</td>
                          <td className="py-2.5 px-4 text-right font-black text-slate-900">
                            {formatBDT(d.net_collection)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <FinancePrintFooter />

      {/* Section 8D: Individual Receiving Number Transaction Details Modal */}
      {selectedAccountId && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-6xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  {drillData?.account && (
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black text-white ${
                        drillData.account.method === "BKASH" ? "bg-[#E2136E]" : "bg-[#ED1C24]"
                      }`}
                    >
                      {drillData.account.method_label}
                    </span>
                  )}
                  <h3 className="text-base sm:text-lg font-black text-slate-900 font-mono">
                    {drillData?.account?.account_number || "রিসিভিং নম্বর লেনদেন বিস্তারিত"}
                  </h3>
                  {drillData?.account && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        drillData.account.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {drillData.account.is_active ? "Active" : "Historical"}
                    </span>
                  )}
                </div>
                {drillData?.account && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    সক্রিয়: {formatDateTimeShort(drillData.account.activated_at)}
                    {drillData.account.deactivated_at
                      ? ` • বন্ধ: ${formatDateTimeShort(drillData.account.deactivated_at)}`
                      : ""}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDrillExport("xlsx")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDrillExport("csv")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
                >
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedAccountId(null)}
                  className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Totals + Filters */}
            <div className="p-4 border-b border-slate-100 space-y-3">
              {drillData?.totals && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="text-[10px] text-emerald-700 font-bold">অনুমোদিত</div>
                    <div className="font-mono font-black text-emerald-800">
                      {formatBDT(drillData.totals.approved_collection)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                    <div className="text-[10px] text-amber-700 font-bold">পেন্ডিং</div>
                    <div className="font-mono font-black text-amber-800">
                      {formatBDT(drillData.totals.pending_amount)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                    <div className="text-[10px] text-rose-700 font-bold">বাতিল</div>
                    <div className="font-mono font-black text-rose-800">
                      {formatBDT(drillData.totals.rejected_amount)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200">
                    <div className="text-[10px] text-purple-700 font-bold">রিফান্ড</div>
                    <div className="font-mono font-black text-purple-800">
                      {formatBDT(drillData.totals.refunded_amount)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-900 text-white">
                    <div className="text-[10px] text-slate-300 font-bold">নিট কালেকশন</div>
                    <div className="font-mono font-black">{formatBDT(drillData.totals.net_collection)}</div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={drillSearch}
                    onChange={(e) => setDrillSearch(e.target.value)}
                    placeholder="TrxID, প্রেরক, শিক্ষার্থী, অর্ডার বা প্যাকেজ খুঁজুন..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <select
                  value={drillStatus}
                  onChange={(e) => {
                    setDrillStatus(e.target.value);
                    setDrillPage(1);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">সকল স্ট্যাটাস</option>
                  <option value="SUCCESS">SUCCESS</option>
                  <option value="PENDING">PENDING</option>
                  <option value="FAILED">FAILED</option>
                  <option value="REFUNDED">REFUNDED</option>
                </select>
              </div>
            </div>

            {/* Modal Table Body */}
            <div className="flex-1 overflow-auto">
              {drillLoading ? (
                <FinanceLoadingSkeleton rows={5} />
              ) : !drillData?.items?.length ? (
                <FinanceEmptyState message="এই রিসিভিং নম্বরে নির্বাচিত ফিল্টারে কোনো লেনদেন পাওয়া যায়নি।" />
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4">TrxID ও রশিদ নম্বর</th>
                      <th className="py-2.5 px-3">শিক্ষার্থী (ID ও নাম)</th>
                      <th className="py-2.5 px-3">অর্ডার ও প্যাকেজ / ই-বুক</th>
                      <th className="py-2.5 px-3">রিসিভিং নম্বর ও ধরন</th>
                      <th className="py-2.5 px-3 text-right">পরিমাণ / নিট</th>
                      <th className="py-2.5 px-3">জমা ও অনুমোদনের সময়</th>
                      <th className="py-2.5 px-4">স্ট্যাটাস</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {drillData.items.map((tx: any) => {
                      const pst = getPaymentStatusStyle(tx.status);
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50 transition">
                          <td className="py-2.5 px-4 font-mono">
                            <div className="font-bold text-slate-900">{tx.transaction_id}</div>
                            {tx.receipt_number && (
                              <button
                                type="button"
                                onClick={() => setInvoiceOrder(tx.order_number)}
                                className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer block"
                              >
                                রশিদ: {tx.receipt_number}
                              </button>
                            )}
                            <div className="text-[11px] text-slate-500">প্রেরক: {tx.sender_phone}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-800">{tx.student_name}</div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {tx.student_contact} {tx.student_id ? `• ID: ${tx.student_id.slice(0, 8)}…` : ""}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => setDrawerOrder(tx.order_number)}
                              className="font-mono font-bold text-[#075E59] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>{tx.order_number}</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                            <div className="text-[11px] text-slate-600 max-w-xs truncate" title={tx.package_name}>
                              {tx.package_name}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-[#075E59]">
                            <div>{tx.receiving_account_number}</div>
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-sans text-[9px] font-bold">
                              {tx.account_type_label || (tx.account_type === "merchant" ? "Merchant" : "Personal")}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            <div className="font-black text-slate-900">{formatBDT(tx.amount)}</div>
                            {parseFloat(tx.refunded_amount || "0") > 0 && (
                              <div className="text-[10px] text-purple-700">
                                রিফান্ড: -{formatBDT(tx.refunded_amount)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-slate-600">
                            <div>জমা: {formatDateTimeShort(tx.submitted_at)}</div>
                            {tx.verified_at && (
                              <div className="text-emerald-700">
                                অনুমোদন: {formatDateTimeShort(tx.verified_at)}
                              </div>
                            )}
                            {tx.rejected_at && (
                              <div className="text-rose-700">
                                বাতিল: {formatDateTimeShort(tx.rejected_at)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${pst.cls}`}
                            >
                              {tx.status === "SUCCESS" && <CheckCircle2 className="w-3 h-3" />}
                              <span>{tx.status}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <FinancePaginationBar pagination={drillPagination} onPageChange={setDrillPage} />
          </div>
        </div>
      )}

      <FinanceOrderAuditDrawer
        orderNumberOrId={drawerOrder}
        onClose={() => setDrawerOrder(null)}
        onOpenInvoice={(ord) => setInvoiceOrder(ord)}
        onNotify={(msg, t) => showToast(msg, t)}
        onUpdated={async () => {
          await Promise.all([loadReport(true), loadDrillDown()]);
        }}
      />
      <InvoicePreviewModal orderIdOrNumber={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
    </div>
  );
}

export default function FinanceReceivingNumbersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">রিপোর্ট লোড হচ্ছে...</div>}>
      <ReceivingNumbersReportContent />
    </Suspense>
  );
}
