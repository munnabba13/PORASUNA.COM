"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Ban, Check, ExternalLink, Receipt, Search } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import { getRefundStatusStyle } from "@/components/dashboard/orders/types";
import InvoicePreviewModal from "@/components/dashboard/orders/InvoicePreviewModal";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import { FinanceOrderAuditDrawer } from "@/components/finance/FinanceOrderAuditDrawer";
import {
  buildFinanceFilterQuery,
  FINANCE_PERIOD_OPTIONS,
  PaginationMeta,
  RefundRow,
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

export default function RefundsAuditReportPage() {
  const {
    period,
    startDate,
    endDate,
    setPeriod,
    applyCustomDateRange,
    data,
    loading,
    refreshing,
    error,
    toast,
    setToast,
    showToast,
    reload,
    exportServerCSV,
  } = useFinanceSummary();

  const { recent_refunds: summaryRefunds, kpis } = data;
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<RefundRow[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });
  const [tableLoading, setTableLoading] = useState(false);

  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ row: RefundRow; mode: "approve" | "reject" } | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<string | null>(null);
  const [drawerOrder, setDrawerOrder] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchPagedRefunds = useCallback(async () => {
    setTableLoading(true);
    try {
      const q = buildFinanceFilterQuery(period, startDate, endDate, {
        status: statusFilter,
        search: appliedSearch,
        page,
        page_size: 25,
      });
      const res: any = await apiClient.get(`/admin/finance/refunds?${q}`, { cache: "no-store" });
      if (res?.success && res.data) {
        setItems(res.data.items || []);
        if (res.data.pagination) setPagination(res.data.pagination);
      }
    } catch {
      setItems(summaryRefunds);
    } finally {
      setTableLoading(false);
    }
  }, [appliedSearch, endDate, page, period, startDate, statusFilter, summaryRefunds]);

  useEffect(() => {
    if (!loading) {
      fetchPagedRefunds();
    }
  }, [loading, fetchPagedRefunds]);

  const activePeriodLabel =
    period === "custom" && startDate && endDate
      ? `${startDate} → ${endDate}`
      : FINANCE_PERIOD_OPTIONS.find((p) => p.id === period)?.label || "সর্বমোট";

  const handleExportCSV = () => {
    exportServerCSV("/admin/finance/refunds", pagination.total, `porasuna_refunds_audit_${period}.csv`, {
      status: statusFilter,
      search: appliedSearch,
    });
  };

  const refreshBoth = async () => {
    await reload(true);
    await fetchPagedRefunds();
  };

  const handleExecutePendingAction = async () => {
    if (!confirmAction) return;
    const { row, mode } = confirmAction;
    setActionLoading(row.id);
    try {
      const res: any = await apiClient.post(`/admin/refunds/${encodeURIComponent(row.id)}/${mode}`, {});
      if (res?.success) {
        showToast(res.data?.message || (mode === "approve" ? "রিফান্ড অনুমোদিত হয়েছে।" : "রিফান্ড বাতিল হয়েছে।"));
        setConfirmAction(null);
        await refreshBoth();
      } else {
        showToast("রিফান্ড অপারেশন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "রিফান্ড আপডেট ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const displayedRefunds = items.length > 0 || !loading ? items : summaryRefunds;

  return (
    <div className="pt-2 space-y-6">
      <FinanceReportHeader
        pageTitle="রিফান্ড ও ক্ষতিপূরণ অডিট লগ"
        pageSubtitle="আংশিক/পূর্ণ রিফান্ড ধরন, অনুমোদন স্ট্যাটাস, সার্ভার-সাইড পেজিনেশন ও ক্লিকেবল অর্ডার অডিট ড্রয়ার"
        breadcrumbLabel="রিফান্ড অডিট লগ"
        printTitle="পড়াশুনা.com | রিফান্ড ও ক্ষতিপূরণ অডিট লগ"
        printSubtitle="গ্রাহকদের ফেরত দেওয়া অর্থ, আংশিক/পূর্ণ স্ট্যাটাস, কারণ এবং সংশ্লিষ্ট অর্ডারের নিরীক্ষা"
        period={period}
        startDate={startDate}
        endDate={endDate}
        onPeriodChange={setPeriod}
        onApplyCustomRange={applyCustomDateRange}
        onRefresh={refreshBoth}
        refreshing={refreshing}
        onExportCSV={handleExportCSV}
        exportTitle="রিফান্ড লগ এক্সেল ফাইল ডাউনলোড"
        kpis={kpis}
        printSummaryItems={[
          { label: "সম্পন্ন রিফান্ড", value: `-${formatBDT(kpis.total_refunded)}` },
          { label: "রিফান্ডকৃত অর্ডার", value: `${kpis.refunded_orders_count}টি` },
          { label: "পেন্ডিং রিফান্ড", value: `${kpis.pending_refunds_count}টি (${formatBDT(kpis.pending_refunds_amount)})` },
          { label: "চূড়ান্ত নিট রেভিনিউ", value: formatBDT(kpis.net_revenue) },
        ]}
      />

      <FinanceStatusBanner
        error={error}
        toast={toast}
        onRetry={refreshBoth}
        onDismissToast={() => setToast(null)}
      />

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="no-print">
          <FinanceNavTabs period={period} startDate={startDate} endDate={endDate} />
        </div>

        <div className="p-4 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-black text-sm text-slate-900">
              রিফান্ডের বিস্তারিত অডিট হিস্ট্রি ({pagination.total}টি)
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              মোট সম্পন্ন রিফান্ড: <strong className="text-rose-600">{formatBDT(kpis.total_refunded)}</strong>{" "}
              {kpis.pending_refunds_count > 0 && (
                <span>
                  • অপেক্ষমাণ পেন্ডিং: <strong>{kpis.pending_refunds_count}টি</strong> (
                  {formatBDT(kpis.pending_refunds_amount)} — নিট রেভিনিউ থেকে কর্তন করা হয়নি)
                </span>
              )}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="relative w-48">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="অর্ডার #, রিফান্ড ID..."
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-emerald-600"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="ALL">সকল স্ট্যাটাস</option>
              <option value="COMPLETED">সম্পন্ন (COMPLETED)</option>
              <option value="PENDING">পেন্ডিং (PENDING)</option>
              <option value="REJECTED">বাতিল (REJECTED)</option>
            </select>

            <span className="text-xs text-slate-500 font-medium hidden sm:inline">ফিল্টার: {activePeriodLabel}</span>
            <Link
              href="/dashboard/orders/refunds"
              className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
            >
              <span>রিফান্ড ম্যানেজার</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {loading || tableLoading ? (
          <FinanceLoadingSkeleton rows={5} />
        ) : displayedRefunds.length === 0 ? (
          <FinanceEmptyState message="নির্বাচিত পিরিয়ডে কোনো রিফান্ডের রেকর্ড নেই।" />
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 no-print">
              {displayedRefunds.map((r) => {
                const badge = getRefundStatusStyle(r.status);
                return (
                  <div key={r.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setDrawerOrder(r.order_number)}
                        className="font-mono font-bold text-emerald-700 hover:underline cursor-pointer"
                      >
                        {r.order_number}
                      </button>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-mono text-[11px]">
                        {r.gateway_refund_id} • {r.is_partial ? "আংশিক" : "সম্পূর্ণ"}
                      </span>
                      <span className="font-black text-rose-600">-{formatBDT(r.amount)}</span>
                    </div>
                    <div className="text-slate-600">{r.reason}</div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setInvoiceOrder(r.order_number)}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer"
                      >
                        ইনভয়েস
                      </button>
                      {r.status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ row: r, mode: "approve" })}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            অ্যাপ্রুভ
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ row: r, mode: "reject" })}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer"
                          >
                            বাতিল
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">অর্ডার (ড্রয়ার) ও ধরন</th>
                    <th className="py-3 px-4">রিফান্ড আইডি ও গেটওয়ে</th>
                    <th className="py-3 px-4">স্ট্যাটাস</th>
                    <th className="py-3 px-4">রিফান্ড পরিমাণ</th>
                    <th className="py-3 px-4">অনুমোদনকারী ও কারণ</th>
                    <th className="py-3 px-4 text-right">তারিখ ও অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedRefunds.map((r) => {
                    const badge = getRefundStatusStyle(r.status);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setDrawerOrder(r.order_number)}
                            className="font-mono font-bold text-emerald-700 hover:underline cursor-pointer"
                          >
                            {r.order_number}
                          </button>
                          <div className="mt-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                r.is_partial
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : "bg-slate-100 text-slate-700 border border-slate-200"
                              }`}
                            >
                              {r.is_partial ? `আংশিক • মূল ${formatBDT(r.order_payable)}` : "সম্পূর্ণ রিফান্ড"}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-[11px] font-semibold text-slate-800">
                            {r.gateway_refund_id}
                          </div>
                          <div className="text-[10px] text-slate-400">{r.gateway_name}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-black text-rose-600">-{formatBDT(r.amount)}</td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-[11px] font-semibold text-slate-700">{r.approved_by}</div>
                          <div className="text-slate-500 truncate" title={r.reason}>{r.reason}</div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="text-[11px] text-slate-400 whitespace-nowrap">{r.created_at}</div>
                          <div className="no-print flex items-center justify-end gap-1.5 mt-1">
                            <button
                              type="button"
                              onClick={() => setInvoiceOrder(r.order_number)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-bold cursor-pointer"
                            >
                              <Receipt className="w-3 h-3" />
                              <span>ইনভয়েস</span>
                            </button>
                            {r.status === "PENDING" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ row: r, mode: "approve" })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>অ্যাপ্রুভ</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ row: r, mode: "reject" })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold cursor-pointer"
                                >
                                  <Ban className="w-3 h-3" />
                                  <span>বাতিল</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <FinancePaginationBar pagination={pagination} onPageChange={setPage} />
      </div>

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="font-black text-base text-slate-900">
              {confirmAction.mode === "approve" ? "রিফান্ড অনুমোদন নিশ্চিত করুন" : "রিফান্ড বাতিল নিশ্চিত করুন"}
            </h3>
            <p className="text-xs text-slate-600">
              অর্ডার <strong className="font-mono">{confirmAction.row.order_number}</strong>-এর{" "}
              <strong>{formatBDT(confirmAction.row.amount)}</strong> (
              {confirmAction.row.is_partial ? "আংশিক রিফান্ড — বই অ্যাক্সেস সচল থাকবে" : "সম্পূর্ণ রিফান্ড — বই অ্যাক্সেস প্রত্যাহার হবে"}
              ){" "}
              {confirmAction.mode === "approve" ? "অনুমোদন করতে চান?" : "বাতিল (REJECT) করতে চান?"}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={handleExecutePendingAction}
                disabled={actionLoading === confirmAction.row.id}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-50 ${
                  confirmAction.mode === "approve"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {actionLoading === confirmAction.row.id
                  ? "প্রক্রিয়াধীন..."
                  : confirmAction.mode === "approve"
                  ? "অনুমোদন করুন"
                  : "বাতিল করুন"}
              </button>
            </div>
          </div>
        </div>
      )}

      <FinanceOrderAuditDrawer
        orderNumberOrId={drawerOrder}
        onClose={() => setDrawerOrder(null)}
        onOpenInvoice={(ord) => setInvoiceOrder(ord)}
        onNotify={(msg, t) => showToast(msg, t)}
        onUpdated={refreshBoth}
      />
      <InvoicePreviewModal orderIdOrNumber={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      <FinancePrintFooter />
    </div>
  );
}
