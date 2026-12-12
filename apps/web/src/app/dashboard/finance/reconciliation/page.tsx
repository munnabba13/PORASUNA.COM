"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Check,
  CheckCircle2,
  Code2,
  ExternalLink,
  Radio,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import { getGatewayStyle, getPaymentStatusStyle } from "@/components/dashboard/orders/types";
import InvoicePreviewModal from "@/components/dashboard/orders/InvoicePreviewModal";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import { FinanceConfigModal } from "@/components/finance/FinanceConfigModal";
import { FinanceOrderAuditDrawer } from "@/components/finance/FinanceOrderAuditDrawer";
import { SettlementCsvReconciliationCard } from "@/components/finance/SettlementCsvReconciliationCard";
import {
  buildFinanceFilterQuery,
  GatewayTransactionRow,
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

export default function GatewayReconciliationPage() {
  const {
    period,
    startDate,
    endDate,
    setPeriod,
    applyCustomDateRange,
    data,
    loading,
    refreshing,
    savingConfig,
    error,
    toast,
    setToast,
    showToast,
    reload,
    saveFinanceConfig,
    exportServerCSV,
  } = useFinanceSummary();

  const { gateways, gateway_transactions: summaryTx, finance_config: financeConfig, kpis } = data;
  const [gatewayFilter, setGatewayFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [appliedSearch, setAppliedSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [txRows, setTxRows] = useState<GatewayTransactionRow[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });
  const [tableLoading, setTableLoading] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [confirmRejectTx, setConfirmRejectTx] = useState<GatewayTransactionRow | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("");
  const [recoverTx, setRecoverTx] = useState<GatewayTransactionRow | null>(null);
  const [recoverTrxId, setRecoverTrxId] = useState<string>("");
  const [inspectTx, setInspectTx] = useState<GatewayTransactionRow | null>(null);
  const [liveQueryData, setLiveQueryData] = useState<any | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<string | null>(null);
  const [drawerOrder, setDrawerOrder] = useState<string | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchPagedGateways = useCallback(async () => {
    setTableLoading(true);
    try {
      const q = buildFinanceFilterQuery(period, startDate, endDate, {
        gateway: gatewayFilter,
        status: statusFilter,
        search: appliedSearch,
        page,
        page_size: 25,
      });
      const res: any = await apiClient.get(`/admin/finance/gateways?${q}`, { cache: "no-store" });
      if (res?.success && res.data) {
        setTxRows(res.data.items || []);
        if (res.data.pagination) setPagination(res.data.pagination);
        setSelectedIds([]);
      }
    } catch {
      setTxRows(summaryTx);
    } finally {
      setTableLoading(false);
    }
  }, [appliedSearch, endDate, gatewayFilter, page, period, startDate, statusFilter, summaryTx]);

  useEffect(() => {
    if (!loading) {
      fetchPagedGateways();
    }
  }, [loading, fetchPagedGateways]);

  const refreshBoth = async () => {
    await reload(true);
    await fetchPagedGateways();
  };

  const handleExportCSV = () => {
    exportServerCSV("/admin/finance/gateways", pagination.total, `porasuna_gateway_transactions_${period}.csv`, {
      gateway: gatewayFilter,
      status: statusFilter,
      search: appliedSearch,
    });
  };

  const handleLiveQuery = async (tx: GatewayTransactionRow) => {
    setActionLoading(`q_${tx.id}`);
    setLiveQueryData(null);
    try {
      const res: any = await apiClient.post(`/admin/payments/${encodeURIComponent(tx.payment_id)}/query-gateway`, {});
      if (res?.success) {
        setInspectTx(tx);
        setLiveQueryData(res.data?.gateway_response || res.data);
      } else {
        showToast("গেটওয়ে স্ট্যাটাস যাচাই করা যায়নি।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "লাইভ গেটওয়ে কোয়েরি ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleApproveTx = async (tx: GatewayTransactionRow) => {
    setActionLoading(`app_${tx.id}`);
    try {
      const res: any = await apiClient.post(`/admin/payments/${encodeURIComponent(tx.payment_id)}/approve`, {});
      if (res?.success) {
        showToast(`পেমেন্ট ${tx.payment_id} অনুমোদিত হয়েছে এবং বই সক্রিয় হয়েছে।`);
        await refreshBoth();
      } else {
        showToast("পেমেন্ট অনুমোদন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "পেমেন্ট অনুমোদন ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleBulkApproveSelected = async () => {
    if (selectedIds.length === 0) return;
    setActionLoading("bulk_app");
    try {
      const res: any = await apiClient.post("/admin/payments/bulk-action", {
        payment_ids: selectedIds,
        action: "approve",
      });
      if (res?.success) {
        showToast(res?.data?.message || `${selectedIds.length}টি পেমেন্ট অনুমোদিত হয়েছে।`);
        await refreshBoth();
      } else {
        showToast(res?.error?.message || "বাল্ক অনুমোদন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "বাল্ক অনুমোদন ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!confirmRejectTx) return;
    const cleanReason = rejectReason.trim();
    if (!cleanReason) {
      showToast("পেমেন্ট বাতিল (Reject) করার সুনির্দিষ্ট কারণ লিখুন।", "error");
      return;
    }
    setActionLoading(`rej_${confirmRejectTx.id}`);
    try {
      const res: any = await apiClient.post(`/admin/payments/${encodeURIComponent(confirmRejectTx.payment_id)}/reject`, {
        reason: cleanReason,
      });
      if (res?.success) {
        showToast(`পেমেন্ট ${confirmRejectTx.payment_id} বাতিল করা হয়েছে।`);
        setConfirmRejectTx(null);
        setRejectReason("");
        await refreshBoth();
      } else {
        showToast(res?.error?.message || "পেমেন্ট বাতিল ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "পেমেন্ট বাতিল ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRecoverSubmit = async (forceManual: boolean) => {
    if (!recoverTx) return;
    setActionLoading(`rec_${recoverTx.id}`);
    try {
      const res: any = await apiClient.post(`/admin/payments/${encodeURIComponent(recoverTx.payment_id)}/recover`, {
        transaction_id: recoverTrxId.trim() || undefined,
        force_manual_approve: forceManual,
        reason: "রিকনসিলিয়েশন পেজ থেকে পেমেন্ট রিকভারি",
      });
      if (res?.success && res.data?.recovered) {
        showToast(res.data?.message || `পেমেন্ট ${recoverTx.payment_id} রিকভার হয়েছে।`);
        setRecoverTx(null);
        await refreshBoth();
      } else {
        showToast(res?.data?.message || "গেটওয়েতে পেমেন্ট সম্পন্ন পাওয়া যায়নি।", "info");
      }
    } catch (err: any) {
      showToast(err?.message || "পেমেন্ট রিকভারি ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const displayedTx = txRows.length > 0 || !loading ? txRows : summaryTx;
  const selectablePendingIds = displayedTx.filter((t) => t.status === "PENDING").map((t) => t.id);
  const reconciledGatewaySum = gateways.reduce((acc, g) => acc + (parseFloat(g.collected_amount) || 0), 0);

  return (
    <div className="pt-2 space-y-6">
      <FinanceReportHeader
        pageTitle="গেটওয়ে রিকনসিলিয়েশন, কনফিগারেবল ফি ও রিকভারি"
        pageSubtitle="চ্যানেলভিত্তিক আদায়, গেটওয়ে ফি রেট, বাল্ক পেন্ডিং অনুমোদন এবং ব্যর্থ পেমেন্ট রিকভারি"
        breadcrumbLabel="গেটওয়ে রিকনসিলিয়েশন"
        printTitle="পড়াশুনা.com | গেটওয়ে রিকনসিলিয়েশন অডিট"
        printSubtitle="সকল ডিজিটাল ও ম্যানুয়াল পেমেন্ট চ্যানেল ভিত্তিক ক্যাশ আদায়, ফি কর্তন ও ট্রানজ্যাকশন অডিট"
        period={period}
        startDate={startDate}
        endDate={endDate}
        onPeriodChange={setPeriod}
        onApplyCustomRange={applyCustomDateRange}
        onOpenConfig={() => setShowConfigModal(true)}
        onRefresh={refreshBoth}
        refreshing={refreshing}
        onExportCSV={handleExportCSV}
        exportTitle="গেটওয়ে ট্রানজ্যাকশন এক্সেল / CSV ডাউনলোড"
        kpis={kpis}
        printSummaryItems={[
          { label: "মোট সংগৃহীত", value: formatBDT(kpis.total_collected) },
          { label: "গেটওয়ে চার্জ", value: `-${formatBDT(kpis.estimated_gateway_fee)}` },
          { label: "পেন্ডিং পেমেন্ট", value: `${kpis.pending_payments_count}টি (${formatBDT(kpis.pending_payments_amount)})` },
          { label: "ব্যর্থ (Recovery)", value: `${kpis.failed_payments_count}টি` },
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

        {loading ? (
          <FinanceLoadingSkeleton rows={6} />
        ) : (
          <div className="p-5 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-emerald-900 font-semibold">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    রিকনসিলিয়েশন মিল: <strong>{formatBDT(reconciledGatewaySum)}</strong> (সংগৃহীত:{" "}
                    <strong>{formatBDT(kpis.total_collected)}</strong>)
                  </span>
                </span>
                <span className="text-amber-800">
                  মোট গেটওয়ে ফি: <strong>-{formatBDT(kpis.estimated_gateway_fee)}</strong>
                </span>
              </div>
              <div className="no-print flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(true)}
                  className="font-bold text-slate-700 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>ফি রেট পরিবর্তন</span>
                </button>
                <Link
                  href="/dashboard/finance/receiving-numbers"
                  className="font-bold text-[#075E59] hover:text-emerald-900 flex items-center gap-1"
                >
                  <span>রিসিভিং নম্বর কালেকশন রিপোর্ট</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/dashboard/orders/payments"
                  className="font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
                >
                  <span>সম্পূর্ণ পেমেন্ট ম্যানেজার</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {gateways.length === 0 ? (
              <FinanceEmptyState message="কোনো গেটওয়ে লেনদেনের তথ্য পাওয়া যায়নি।" />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {gateways.map((gw) => {
                  const isActiveGw = gatewayFilter === gw.gateway_key;
                  return (
                    <button
                      key={gw.gateway_key}
                      type="button"
                      onClick={() => {
                        setGatewayFilter(isActiveGw ? "all" : gw.gateway_key);
                        setPage(1);
                      }}
                      className={`text-left rounded-2xl border p-5 shadow-2xs space-y-3 transition cursor-pointer ${
                        isActiveGw
                          ? "bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20"
                          : "bg-slate-50/60 border-slate-200 hover:border-emerald-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-sm text-slate-900">{gw.gateway_name}</span>
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                          {gw.share_percentage}% শেয়ার
                        </span>
                      </div>

                      <div>
                        <div className="text-xs text-slate-500 font-medium">মোট সংগৃহীত (Gross Collected)</div>
                        <div className="text-2xl font-black text-emerald-700 mt-0.5">
                          {formatBDT(gw.collected_amount)}
                        </div>
                        <div className="text-[11px] text-slate-600 font-medium mt-1">
                          ফি হার ({gw.fee_rate_pct}%):{" "}
                          <span className="text-amber-700 font-bold">-{formatBDT(gw.gateway_fee_amount)}</span> • ফি বাদে:{" "}
                          <strong className="text-slate-900">{formatBDT(gw.net_after_fee_amount)}</strong>
                        </div>
                        {parseFloat(gw.refunded_amount) > 0 && (
                          <div className="text-[11px] text-rose-600 font-semibold mt-0.5">
                            রিফান্ড: -{formatBDT(gw.refunded_amount)}
                          </div>
                        )}
                      </div>

                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-600 h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, gw.share_percentage)}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-200/80 text-center text-xs">
                        <div>
                          <div className="font-bold text-emerald-600 text-sm">{gw.success_count}</div>
                          <div className="text-[10px] text-slate-500">সফল</div>
                        </div>
                        <div>
                          <div className="font-bold text-purple-600 text-sm">{gw.refunded_count}</div>
                          <div className="text-[10px] text-slate-500">রিফান্ড</div>
                        </div>
                        <div>
                          <div className="font-bold text-rose-600 text-sm">{gw.failed_count}</div>
                          <div className="text-[10px] text-slate-500">ব্যর্থ</div>
                        </div>
                        <div>
                          <div className="font-bold text-amber-600 text-sm">{gw.pending_count}</div>
                          <div className="text-[10px] text-slate-500">পেন্ডিং</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Paginated PaymentAdmin Drill-down Transaction Ledger */}
            <SettlementCsvReconciliationCard onNotify={showToast} />

            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    চ্যানেলভিত্তিক ট্রানজ্যাকশন ড্রিল-ডাউন ({pagination.total}টি)
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] font-bold">
                    {[
                      { id: "ALL", label: "সব স্ট্যাটাস" },
                      { id: "PENDING", label: `পেন্ডিং (${kpis.pending_payments_count})` },
                      { id: "FAILED", label: `ব্যর্থ রিকভারি (${kpis.failed_payments_count})` },
                      { id: "SUCCESS", label: "সফল" },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setStatusFilter(st.id);
                          setPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg border cursor-pointer transition ${
                          statusFilter === st.id
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBulkApproveSelected}
                      disabled={actionLoading === "bulk_app"}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>নির্বাচিত {selectedIds.length}টি অনুমোদন করুন</span>
                    </button>
                  )}

                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="TrxID, অর্ডার # বা নম্বর..."
                      className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-emerald-600"
                    />
                  </div>

                  <select
                    value={gatewayFilter}
                    onChange={(e) => {
                      setGatewayFilter(e.target.value);
                      setPage(1);
                    }}
                    className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
                  >
                    <option value="all">সকল চ্যানেল</option>
                    {gateways.map((g) => (
                      <option key={g.gateway_key} value={g.gateway_key}>
                        {g.gateway_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {tableLoading ? (
                <FinanceLoadingSkeleton rows={5} />
              ) : displayedTx.length === 0 ? (
                <FinanceEmptyState message="নির্বাচিত চ্যানেল বা ফিল্টারে কোনো ট্রানজ্যাকশন পাওয়া যায়নি।" />
              ) : (
                <>
                  <div className="md:hidden divide-y divide-slate-100 no-print">
                    {displayedTx.map((tx) => {
                      const stBadge = getPaymentStatusStyle(tx.status);
                      const gwBadge = getGatewayStyle(tx.gateway);
                      return (
                        <div key={tx.id} className="p-4 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${gwBadge.cls}`}>
                                {gwBadge.label}
                              </span>
                              {tx.account_type && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                                  {tx.account_type === "merchant" ? "Merchant" : "Personal"}
                                </span>
                              )}
                            </div>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${stBadge.cls}`}>
                              {stBadge.label}
                            </span>
                          </div>
                          <div className="flex items-center justify-between font-bold">
                            <button
                              type="button"
                              onClick={() => setDrawerOrder(tx.order_number)}
                              className="font-mono text-emerald-700 hover:underline cursor-pointer"
                            >
                              {tx.order_number}
                            </button>
                            <span className="text-emerald-700 font-black">{formatBDT(tx.amount)}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            TrxID: {tx.transaction_id} • প্রেরক: {tx.sender_phone}
                            {tx.receiving_account_number && tx.receiving_account_number !== "-" && (
                              <> • রিসিভ: {tx.receiving_account_number}</>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {tx.gateway === "bkash" && (
                              <button
                                type="button"
                                onClick={() => handleLiveQuery(tx)}
                                disabled={actionLoading === `q_${tx.id}`}
                                className="px-2.5 py-1 rounded-lg bg-pink-50 text-pink-700 border border-pink-200 text-[11px] font-bold cursor-pointer"
                              >
                                লাইভ যাচাই
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setLiveQueryData(null);
                                setInspectTx(tx);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              JSON
                            </button>
                            <button
                              type="button"
                              onClick={() => setInvoiceOrder(tx.order_number)}
                              className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer"
                            >
                              ইনভয়েস
                            </button>
                            {tx.status === "PENDING" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleApproveTx(tx)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  অ্যাপ্রুভ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRejectTx(tx)}
                                  className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer"
                                >
                                  বাতিল
                                </button>
                              </>
                            )}
                            {tx.status === "FAILED" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRecoverTrxId(tx.transaction_id === "-" ? "" : tx.transaction_id);
                                  setRecoverTx(tx);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#0b836c] hover:bg-[#075e59] text-white text-[11px] font-bold cursor-pointer"
                              >
                                রিকভার
                              </button>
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
                          <th className="py-3 px-3 no-print">
                            <input
                              type="checkbox"
                              checked={
                                selectablePendingIds.length > 0 &&
                                selectablePendingIds.every((id) => selectedIds.includes(id))
                              }
                              onChange={(e) =>
                                setSelectedIds(e.target.checked ? selectablePendingIds : [])
                              }
                              aria-label="পেন্ডিং পেমেন্ট সব নির্বাচন"
                            />
                          </th>
                          <th className="py-3 px-4">Payment / TrxID</th>
                          <th className="py-3 px-4">অর্ডার ও গ্রাহক</th>
                          <th className="py-3 px-4">গেটওয়ে ও প্রেরক</th>
                          <th className="py-3 px-4">পরিমাণ</th>
                          <th className="py-3 px-4">স্ট্যাটাস</th>
                          <th className="py-3 px-4 text-right no-print">রিকনসিলিয়েশন অ্যাকশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {displayedTx.map((tx) => {
                          const stBadge = getPaymentStatusStyle(tx.status);
                          const gwBadge = getGatewayStyle(tx.gateway);
                          return (
                            <tr key={tx.id} className="hover:bg-slate-50 transition">
                              <td className="py-3 px-3 no-print">
                                {tx.status === "PENDING" && (
                                  <input
                                    type="checkbox"
                                    checked={selectedIds.includes(tx.id)}
                                    onChange={() =>
                                      setSelectedIds((prev) =>
                                        prev.includes(tx.id) ? prev.filter((x) => x !== tx.id) : [...prev, tx.id]
                                      )
                                    }
                                    aria-label={`নির্বাচন ${tx.payment_id}`}
                                  />
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-mono font-bold text-slate-800">{tx.payment_id}</div>
                                <div className="font-mono text-[11px] text-slate-500">
                                  Trx: {tx.transaction_id}
                                </div>
                                {tx.receipt_number && (
                                  <div className="font-mono text-[10px] font-bold text-blue-600 mt-0.5">
                                    রশিদ: {tx.receipt_number}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  onClick={() => setDrawerOrder(tx.order_number)}
                                  className="font-mono font-bold text-emerald-700 hover:underline cursor-pointer"
                                >
                                  {tx.order_number}
                                </button>
                                <div className="text-[11px] text-slate-500">
                                  {tx.customer_name} • {tx.customer_contact}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${gwBadge.cls}`}>
                                    {gwBadge.label}
                                  </span>
                                  {tx.account_type && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                                      {tx.account_type === "merchant" ? "Merchant" : "Personal"}
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500 mt-1">
                                  প্রেরক: {tx.sender_phone}
                                </div>
                                {tx.receiving_account_number && tx.receiving_account_number !== "-" && (
                                  <div className="font-mono text-[10px] font-bold text-[#075E59] mt-0.5">
                                    রিসিভিং: {tx.receiving_account_number}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 font-black text-slate-900">
                                {formatBDT(tx.amount)}
                              </td>
                              <td className="py-3 px-4">
                                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${stBadge.cls}`}>
                                  {stBadge.label}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right no-print">
                                <div className="flex items-center justify-end gap-1.5">
                                  {tx.gateway === "bkash" && (
                                    <button
                                      type="button"
                                      onClick={() => handleLiveQuery(tx)}
                                      disabled={actionLoading === `q_${tx.id}`}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                      title="bKash লাইভ স্ট্যাটাস যাচাই"
                                    >
                                      <Radio className="w-3 h-3" />
                                      <span>{actionLoading === `q_${tx.id}` ? "..." : "লাইভ যাচাই"}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLiveQueryData(null);
                                      setInspectTx(tx);
                                    }}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                                    title="Raw Gateway JSON দেখুন"
                                  >
                                    <Code2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setInvoiceOrder(tx.order_number)}
                                    className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                                    title="অফিশিয়াল ইনভয়েস দেখুন"
                                  >
                                    <Receipt className="w-3.5 h-3.5" />
                                  </button>
                                  {tx.status === "PENDING" && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleApproveTx(tx)}
                                        disabled={actionLoading === `app_${tx.id}`}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                      >
                                        <Check className="w-3 h-3" />
                                        <span>অ্যাপ্রুভ</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmRejectTx(tx)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                                      >
                                        <Ban className="w-3 h-3" />
                                        <span>বাতিল</span>
                                      </button>
                                    </>
                                  )}
                                  {tx.status === "FAILED" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRecoverTrxId(tx.transaction_id === "-" ? "" : tx.transaction_id);
                                        setRecoverTx(tx);
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0b836c] hover:bg-[#075e59] text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      <RefreshCw className="w-3 h-3" />
                                      <span>রিকভার</span>
                                    </button>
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
          </div>
        )}
      </div>

      {/* Inspect Gateway Raw JSON & Live Query Result Modal */}
      {inspectTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-sm text-slate-900">
                  গেটওয়ে পেলোড ও লাইভ ভেরিফিকেশন — {inspectTx.payment_id}
                </h3>
                <p className="text-[11px] text-slate-500">
                  অর্ডার: {inspectTx.order_number} • TrxID: {inspectTx.transaction_id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectTx(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {liveQueryData && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-emerald-700">লাইভ bKash গেটওয়ে কোয়েরি রেসপন্স:</div>
                <pre className="bg-slate-900 text-emerald-300 p-3 rounded-xl text-[11px] overflow-x-auto font-mono">
                  {JSON.stringify(liveQueryData, null, 2)}
                </pre>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-700">সংরক্ষিত Raw Gateway Response:</div>
              <pre className="bg-slate-900 text-sky-300 p-3 rounded-xl text-[11px] overflow-x-auto font-mono">
                {JSON.stringify(inspectTx.raw_gateway_response || {}, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Failed Payment Recovery Modal */}
      {recoverTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-slate-900">ব্যর্থ পেমেন্ট রিকভারি — {recoverTx.payment_id}</h3>
              <button
                type="button"
                onClick={() => setRecoverTx(null)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600">
              অর্ডার <strong className="font-mono">{recoverTx.order_number}</strong> ({formatBDT(recoverTx.amount)})।
              গ্রাহক টাকা পরিশোধ করে থাকলে TrxID দিয়ে ম্যানুয়াল রিকভার করুন অথবা bKash-এ লাইভ যাচাই চালান।
            </p>
            <label className="block space-y-1">
              <span className="font-bold text-slate-700 block">TrxID (ঐচ্ছিক / ভেরিফাইড ট্রানজ্যাকশন আইডি)</span>
              <input
                type="text"
                value={recoverTrxId}
                onChange={(e) => setRecoverTrxId(e.target.value)}
                placeholder="যেমন: BKX91827364"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 font-mono text-slate-900"
              />
            </label>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRecoverTx(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer"
              >
                ফিরে যান
              </button>
              {recoverTx.gateway === "bkash" && (
                <button
                  type="button"
                  onClick={() => handleRecoverSubmit(false)}
                  disabled={actionLoading === `rec_${recoverTx.id}`}
                  className="px-3.5 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  bKash লাইভ যাচাই
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRecoverSubmit(true)}
                disabled={actionLoading === `rec_${recoverTx.id}`}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                ভেরিফাইড ম্যানুয়াল রিকভার ও আনলক
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-app Reject Confirmation Modal */}
      {confirmRejectTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="font-black text-base text-slate-900">পেমেন্ট বাতিল নিশ্চিত করুন</h3>
            <p className="text-xs text-slate-600">
              আপনি কি নিশ্চিতভাবে পেমেন্ট{" "}
              <strong className="font-mono">{confirmRejectTx.payment_id}</strong> ({formatBDT(confirmRejectTx.amount)}) বাতিল করতে চান?
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">বাতিলের সুনির্দিষ্ট কারণ *</label>
              <textarea
                rows={2}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="যেমন: প্রেরিত TrxID পাওয়া যায়নি / পরিমাণ কম ছিল..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/30"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmRejectTx(null);
                  setRejectReason("");
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={!rejectReason.trim() || actionLoading === `rej_${confirmRejectTx.id}`}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {actionLoading === `rej_${confirmRejectTx.id}` ? "বাতিল হচ্ছে..." : "নিশ্চিত বাতিল করুন"}
              </button>
            </div>
          </div>
        </div>
      )}

      <FinanceConfigModal
        open={showConfigModal}
        config={financeConfig}
        saving={savingConfig}
        onClose={() => setShowConfigModal(false)}
        onSave={saveFinanceConfig}
      />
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
