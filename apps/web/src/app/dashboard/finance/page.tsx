"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Landmark,
  TrendingUp,
  DollarSign,
  CreditCard,
  BookOpen,
  Tag,
  ArrowDownRight,
  CheckCircle2,
  BarChart3,
  Receipt,
  Wallet,
  Percent,
  Clock,
  ExternalLink,
  ChevronRight,
  Layers,
  Target,
  Check,
  RefreshCw,
  AlertTriangle,
  SlidersHorizontal,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import InvoicePreviewModal from "@/components/dashboard/orders/InvoicePreviewModal";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import { FinanceConfigModal } from "@/components/finance/FinanceConfigModal";
import { FinanceOrderAuditDrawer } from "@/components/finance/FinanceOrderAuditDrawer";
import {
  FINANCE_PERIOD_OPTIONS,
  GatewayTransactionRow,
  getPeriodRouteSuffix,
  useFinanceSummary,
} from "@/hooks/useFinanceSummary";
import {
  FinanceEmptyState,
  FinanceLoadingSkeleton,
  FinancePrintFooter,
  FinanceReportHeader,
  FinanceStatusBanner,
  KpiDeltaBadge,
} from "@/components/finance/FinanceSharedUi";

export default function FinancialReportsHubPage() {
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

  const {
    kpis,
    comparison,
    finance_config: financeConfig,
    gateways,
    pending_recovery_queue: recoveryQueue,
    top_books: topBooks,
    combo_sales: comboSales,
    category_sales: categorySales,
    author_royalties: authorRoyalties,
    top_coupons: topCoupons,
    recent_refunds: refunds,
    utm_campaigns: utmCampaigns,
    daily_trend: dailyTrend,
    trend_granularity: granularity,
  } = data;

  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);
  const [mobileShowAllTrend, setMobileShowAllTrend] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [drawerOrder, setDrawerOrder] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<string | null>(null);

  useEffect(() => {
    setSelectedDayDate(null);
    setMobileShowAllTrend(false);
  }, [period, startDate, endDate, dailyTrend.length]);

  const periodSuffix = getPeriodRouteSuffix(period, startDate, endDate);

  const handleExportCSV = () => {
    exportServerCSV("/admin/finance/statements", dailyTrend.length, `porasuna_financial_summary_${period}.csv`, {
      view: "trend",
    });
  };

  const handleQuickApprovePayment = async (tx: GatewayTransactionRow) => {
    setActionLoading(`app_${tx.id}`);
    try {
      const res: any = await apiClient.post(`/admin/payments/${encodeURIComponent(tx.payment_id)}/approve`, {});
      if (res?.success) {
        showToast(res.data?.message || `পেমেন্ট ${tx.payment_id} অনুমোদিত হয়েছে এবং বই সক্রিয় হয়েছে।`);
        await reload(true);
      } else {
        showToast("পেমেন্ট অনুমোদন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "পেমেন্ট অনুমোদন ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleQuickRecoverPayment = async (tx: GatewayTransactionRow, forceManual = false) => {
    setActionLoading(`rec_${tx.id}`);
    try {
      const res: any = await apiClient.post(`/admin/payments/${encodeURIComponent(tx.payment_id)}/recover`, {
        force_manual_approve: forceManual,
        reason: "KPI হাব অ্যাকশন সেন্টার থেকে রিকভারি",
      });
      if (res?.success && res.data?.recovered) {
        showToast(res.data?.message || `পেমেন্ট ${tx.payment_id} রিকভার হয়েছে।`);
        await reload(true);
      } else {
        showToast(res?.data?.message || "গেটওয়েতে পেমেন্ট সম্পন্ন পাওয়া যায়নি।", "info");
      }
    } catch (err: any) {
      showToast(err?.message || "পেমেন্ট রিকভারি ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const pendingItems = recoveryQueue.filter((t) => t.status === "PENDING");
  const handleBulkApprovePending = async () => {
    if (pendingItems.length === 0) {
      showToast("অনুমোদনের জন্য কোনো পেন্ডিং পেমেন্ট নেই।", "info");
      return;
    }
    setActionLoading("bulk_approve");
    try {
      const res: any = await apiClient.post("/admin/payments/bulk-action", {
        payment_ids: pendingItems.map((p) => p.id),
        action: "approve",
      });
      showToast(res?.data?.message || `${pendingItems.length}টি পেন্ডিং পেমেন্ট অনুমোদিত হয়েছে।`);
      await reload(true);
    } catch (err: any) {
      showToast(err?.message || "বাল্ক অনুমোদন ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const maxDaySales = Math.max(
    ...dailyTrend.flatMap((d) => [parseFloat(d.gross_sales) || 0, parseFloat(d.collected) || 0]),
    100
  );

  const selectedDay =
    (selectedDayDate ? dailyTrend.find((d) => d.date === selectedDayDate) : null) ||
    dailyTrend[dailyTrend.length - 1] ||
    null;
  const mobileTrend = mobileShowAllTrend ? dailyTrend : dailyTrend.slice(-7);

  const activePeriodLabel =
    period === "custom" && startDate && endDate
      ? `${startDate} → ${endDate}`
      : FINANCE_PERIOD_OPTIONS.find((p) => p.id === period)?.label || "সর্বমোট";

  return (
    <div className="pt-2 space-y-6">
      <FinanceReportHeader
        pageTitle="ফাইন্যান্স ও অ্যাকাউন্টিং রিপোর্ট হাব"
        pageSubtitle="কাস্টম ডেট রেঞ্জ, পূর্ববর্তী সময়কালের তুলনা (+/-%), কনফিগারেবল গেটওয়ে ফি, লেখক রয়্যালটি ও রিয়েল-টাইম পেন্ডিং রিকভারি"
        printTitle="পড়াশুনা.com | সেন্ট্রাল ফাইন্যান্সিয়াল রিপোর্ট হাব"
        printSubtitle="ডিজিটাল ই-বুক মার্কেটপ্লেস আয়, গেটওয়ে রিকনসিলিয়েশন, ট্যাক্স/ভ্যাট ও সামগ্রিক আর্থিক নিরীক্ষা"
        icon={
          <div className="p-2.5 rounded-xl bg-gradient-to-tr from-emerald-700 to-teal-600 text-white shadow-sm shadow-emerald-700/30 shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
        }
        period={period}
        startDate={startDate}
        endDate={endDate}
        onPeriodChange={setPeriod}
        onApplyCustomRange={applyCustomDateRange}
        onOpenConfig={() => setShowConfigModal(true)}
        onRefresh={() => reload(true)}
        refreshing={refreshing}
        onExportCSV={handleExportCSV}
        kpis={kpis}
      />

      <FinanceStatusBanner
        error={error}
        toast={toast}
        onRetry={() => reload(true)}
        onDismissToast={() => setToast(null)}
      />

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs">
          <FinanceLoadingSkeleton rows={6} />
        </div>
      ) : (
        <>
          {/* Primary Executive Financial KPI Cards with Previous Period Deltas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:border-emerald-300 transition">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span className="font-semibold">মোট গ্রস সেলস (Gross Sales)</span>
                <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 tracking-tight">
                {formatBDT(kpis.gross_sales)}
              </div>
              {comparison.enabled ? (
                <KpiDeltaBadge delta={comparison.deltas?.gross_sales} label={comparison.label} />
              ) : (
                <p className="text-[11px] text-slate-400 mt-1">নিষ্পত্তিকৃত অর্ডারের মোট মূল বিক্রয়মূল্য</p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:border-amber-300 transition">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span className="font-semibold">কুপন ও ছাড় (Discounts)</span>
                <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                  <Tag className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-amber-600 tracking-tight">
                -{formatBDT(kpis.total_discounts)}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                নিট সেলস: <strong className="text-slate-700">{formatBDT(kpis.net_sales)}</strong>
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:border-emerald-300 transition">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span className="font-semibold">সংগৃহীত ক্যাশ (Cash Inflow)</span>
                <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                  <CreditCard className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-emerald-700 tracking-tight">
                {formatBDT(kpis.total_collected)}
              </div>
              {comparison.enabled ? (
                <KpiDeltaBadge delta={comparison.deltas?.total_collected} label={comparison.label} />
              ) : (
                <p className="text-[11px] text-slate-400 mt-1">সকল পেমেন্ট চ্যানেলে প্রাপ্ত মোট অর্থ</p>
              )}
            </div>

            <div className="finance-hero-card bg-gradient-to-br from-slate-900 via-emerald-950 to-[#041d16] text-white rounded-2xl border border-emerald-900/60 p-4 shadow-sm print:bg-none print:bg-white print:text-slate-900 print:border-slate-300">
              <div className="flex items-center justify-between text-xs text-emerald-300 print:text-slate-600 mb-2">
                <span className="font-bold">প্রকৃত নিট রেভিনিউ (Net Revenue)</span>
                <div className="p-1.5 rounded-lg bg-white/10 text-emerald-300 print:bg-emerald-50 print:text-emerald-700">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-white print:text-emerald-800 tracking-tight">
                {formatBDT(kpis.net_revenue)}
              </div>
              <p className="text-[11px] text-emerald-400 print:text-slate-500 mt-1">
                রিফান্ড (-{formatBDT(kpis.total_refunded)}) কর্তনের পর
              </p>
              {comparison.enabled && comparison.deltas?.net_revenue && (
                <div className="text-[10px] font-bold mt-1 text-emerald-200 print:text-slate-600">
                  {comparison.label}:{" "}
                  {comparison.deltas.net_revenue.delta_pct > 0
                    ? `+${comparison.deltas.net_revenue.delta_pct}%`
                    : `${comparison.deltas.net_revenue.delta_pct}%`}
                </div>
              )}
            </div>
          </div>

          {/* Secondary Operational Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-slate-50 rounded-xl border border-slate-200/70 p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500 font-medium">সফল সম্পন্ন অর্ডার</div>
                <div className="text-sm font-black text-slate-900">{kpis.completed_orders_count}টি সম্পন্ন</div>
                {comparison.enabled && (
                  <KpiDeltaBadge delta={comparison.deltas?.completed_orders_count} />
                )}
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200/70 p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <Percent className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500 font-medium">গড় অর্ডার মূল্য (AOV)</div>
                <div className="text-sm font-black text-slate-900">{formatBDT(kpis.average_order_value)}</div>
                {comparison.enabled && (
                  <KpiDeltaBadge delta={comparison.deltas?.average_order_value} />
                )}
              </div>
            </div>

            <Link
              href={`/dashboard/finance/reconciliation${periodSuffix}`}
              className="bg-amber-50/70 rounded-xl border border-amber-200/80 p-3 flex items-center gap-3 hover:border-amber-400 transition"
            >
              <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-amber-900 font-semibold">
                  পেন্ডিং ({kpis.pending_orders_count} অর্ডার • {kpis.failed_payments_count} ব্যর্থ)
                </div>
                <div className="text-sm font-black text-amber-800">{formatBDT(kpis.pending_orders_amount)}</div>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setShowConfigModal(true)}
              className="text-left bg-slate-50 rounded-xl border border-slate-200/70 p-3 flex items-center gap-3 hover:border-purple-300 transition cursor-pointer"
            >
              <div className="w-9 h-9 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500 font-medium">
                  গেটওয়ে চার্জ (bKash {financeConfig.gateway_fee_rates?.bkash ?? 1.5}%) ও Ad Spend
                </div>
                <div className="text-sm font-black text-slate-900">
                  -{formatBDT(Number(kpis.estimated_gateway_fee) + Number(kpis.total_ad_spend) + Number(kpis.vat_amount))}
                </div>
              </div>
            </button>

            <Link
              href={`/dashboard/finance/refunds${periodSuffix}`}
              className="bg-slate-50 rounded-xl border border-slate-200/70 p-3 flex items-center gap-3 hover:border-rose-300 transition"
            >
              <div className="w-9 h-9 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <ArrowDownRight className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500 font-medium">
                  সম্পন্ন রিফান্ড ({kpis.refunded_orders_count} অর্ডার)
                </div>
                <div className="text-sm font-black text-rose-600">-{formatBDT(kpis.total_refunded)}</div>
                {comparison.enabled && (
                  <KpiDeltaBadge delta={comparison.deltas?.total_refunded} invertColors />
                )}
              </div>
            </Link>
          </div>

          {/* Real-Time Pending Cash Approval & Failed Payment Recovery Action Center */}
          {(recoveryQueue.length > 0 || kpis.pending_orders_count > 0 || kpis.failed_payments_count > 0) && (
            <div className="no-print bg-amber-50/70 rounded-2xl border border-amber-300/80 p-4 sm:p-5 space-y-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-100 text-amber-800 shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-black text-sm text-slate-900">
                      রিয়েল-টাইম পেন্ডিং ক্যাশ অনুমোদন ও ব্যর্থ পেমেন্ট রিকভারি
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      মোট পেন্ডিং অর্ডার: <strong>{kpis.pending_orders_count}টি</strong> ({formatBDT(kpis.pending_orders_amount)}) •
                      অপেক্ষমাণ পেমেন্ট: <strong>{kpis.pending_payments_count}টি</strong> •
                      ব্যর্থ (Failed): <strong>{kpis.failed_payments_count}টি</strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {pendingItems.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBulkApprovePending}
                      disabled={actionLoading === "bulk_approve"}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {actionLoading === "bulk_approve"
                          ? "অনুমোদন হচ্ছে..."
                          : `সব পেন্ডিং (${pendingItems.length}টি) অনুমোদন করুন`}
                      </span>
                    </button>
                  )}
                  <Link
                    href={`/dashboard/finance/reconciliation${periodSuffix}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-300 bg-white hover:bg-amber-50 text-amber-900 text-xs font-bold"
                  >
                    <span>রিকনসিলিয়েশন সেন্টার</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {recoveryQueue.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {recoveryQueue.slice(0, 6).map((tx) => (
                    <div
                      key={tx.id}
                      className="bg-white rounded-xl border border-amber-200/90 p-3 flex flex-col justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDrawerOrder(tx.order_number)}
                          className="font-mono font-bold text-emerald-700 hover:underline cursor-pointer"
                        >
                          {tx.order_number}
                        </button>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            tx.status === "FAILED"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {tx.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        <strong>{tx.gateway_name}</strong> • Trx:{" "}
                        <span className="font-mono">{tx.transaction_id}</span>
                        <br />
                        প্রেরক: <span className="font-mono">{tx.sender_phone}</span> •{" "}
                        <strong className="text-slate-900">{formatBDT(tx.amount)}</strong>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                        {tx.status === "PENDING" ? (
                          <button
                            type="button"
                            onClick={() => handleQuickApprovePayment(tx)}
                            disabled={actionLoading === `app_${tx.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" />
                            <span>অ্যাপ্রুভ</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleQuickRecoverPayment(tx, tx.gateway !== "bkash")}
                            disabled={actionLoading === `rec_${tx.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0b836c] hover:bg-[#075e59] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>{tx.gateway === "bkash" ? "যাচাই ও রিকভার" : "রিকভার করুন"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDrawerOrder(tx.order_number)}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          বিস্তারিত
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Full Operating Net Profit Waterfall + Single/Combo/Royalty Split */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                    <Target className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>সম্পূর্ণ লাভ-ক্ষতি ওয়াটারফল (Gross → Net Revenue → Fee → Ad Spend → Net Profit)</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    কনফিগারেবল গেটওয়ে ফি, ভ্যাট/ট্যাক্স ({financeConfig.vat_rate}%), Ad Spend ও লেখক রয়্যালটি সমন্বিত নিট মুনাফা
                  </p>
                </div>
                <div className="no-print flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowConfigModal(true)}
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>ফি/ভ্যাট কনফিগ</span>
                  </button>
                  <Link
                    href="/dashboard/marketing/analytics"
                    className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                  >
                    <span>BI ও ROAS ড্যাশবোর্ড</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* 6-step Waterfall Summary Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[10px] text-slate-500 font-semibold">১. গ্রস সেলস</div>
                  <div className="font-black text-slate-900 text-sm mt-0.5">{formatBDT(kpis.gross_sales)}</div>
                  <div className="text-[10px] text-amber-600 mt-0.5">-{formatBDT(kpis.total_discounts)} ছাড়</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[10px] text-slate-500 font-semibold">২. ক্যাশ ও নিট আয়</div>
                  <div className="font-black text-emerald-700 text-sm mt-0.5">{formatBDT(kpis.net_revenue)}</div>
                  <div className="text-[10px] text-rose-600 mt-0.5">-{formatBDT(kpis.total_refunded)} রিফান্ড</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70">
                  <div className="text-[10px] text-amber-800 font-semibold">৩. (-) গেটওয়ে ফি</div>
                  <div className="font-black text-amber-700 text-sm mt-0.5">
                    -{formatBDT(kpis.estimated_gateway_fee)}
                  </div>
                  <div className="text-[10px] text-amber-700/80 mt-0.5">
                    bKash {financeConfig.gateway_fee_rates?.bkash ?? 1.5}%
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/70">
                  <div className="text-[10px] text-rose-800 font-semibold">৪. (-) Ad Spend</div>
                  <div className="font-black text-rose-700 text-sm mt-0.5">
                    -{formatBDT(kpis.total_ad_spend)}
                  </div>
                  <div className="text-[10px] text-blue-700 font-bold mt-0.5">ROAS: {kpis.blended_roas}x</div>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/70">
                  <div className="text-[10px] text-indigo-800 font-semibold">৫. (-) ভ্যাট / ট্যাক্স</div>
                  <div className="font-black text-indigo-700 text-sm mt-0.5">
                    -{formatBDT(kpis.vat_amount)}
                  </div>
                  <div className="text-[10px] text-indigo-700/80 mt-0.5">
                    {financeConfig.vat_rate}% ({financeConfig.vat_mode === "exclusive" ? "অতিরিক্ত" : "অন্তর্ভুক্ত"})
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300">
                  <div className="text-[10px] text-emerald-900 font-bold">৬. অপারেটিং প্রফিট</div>
                  <div className="font-black text-emerald-800 text-sm mt-0.5">
                    {formatBDT(kpis.operating_net_profit)}
                  </div>
                  {comparison.enabled && (
                    <KpiDeltaBadge delta={comparison.deltas?.operating_net_profit} />
                  )}
                </div>
              </div>

              {utmCampaigns.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-bold text-slate-600 mb-2">
                    শীর্ষ UTM ক্যাম্পেইন অনুযায়ী Ad Spend বনাম নিট রেভিনিউ:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {utmCampaigns.slice(0, 4).map((c) => (
                      <div
                        key={`${c.platform}_${c.utm_campaign}`}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/60 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 truncate">{c.utm_campaign}</div>
                          <div className="text-[10px] text-slate-500">
                            ব্যয় {formatBDT(c.ad_spend)} • {c.orders_count} অর্ডার
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-black text-emerald-700">{formatBDT(c.net_revenue)}</div>
                          <div className="text-[10px] font-bold text-blue-600">{c.net_roas}x Net ROAS</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Single vs Combo Split + Author Royalties Summary */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>পণ্য ও রয়্যালটি বণ্টন</span>
                </h3>
                <Link
                  href={`/dashboard/finance/products${periodSuffix}`}
                  className="no-print text-xs font-bold text-emerald-600 hover:text-emerald-800"
                >
                  বিস্তারিত →
                </Link>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/70 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-blue-900">একক ই-বুক / কার্ট</div>
                    <div className="text-[11px] text-blue-700">{kpis.single_orders_count}টি অর্ডার</div>
                  </div>
                  <div className="text-base font-black text-blue-800">{formatBDT(kpis.single_sales_amount)}</div>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-emerald-900">কম্বো বান্ডেল অফার</div>
                    <div className="text-[11px] text-emerald-700">{kpis.combo_orders_count}টি অর্ডার</div>
                  </div>
                  <div className="text-base font-black text-emerald-800">{formatBDT(kpis.combo_sales_amount)}</div>
                </div>

                <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200/70 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-purple-900">প্রদেয় লেখক রয়্যালটি</div>
                    <div className="text-[11px] text-purple-700">
                      {authorRoyalties.length} জন লেখক • {categorySales.length} ক্যাটাগরি
                    </div>
                  </div>
                  <div className="text-base font-black text-purple-800">{formatBDT(kpis.total_author_royalties)}</div>
                </div>

                <div className="finance-hero-card px-3 py-2 rounded-xl bg-slate-900 text-white border border-slate-800 print:bg-none print:bg-white print:text-slate-900 print:border-slate-300 flex items-center justify-between">
                  <span className="text-[11px] font-semibold">রয়্যালটি বাদে নিট প্রফিট</span>
                  <span className="font-black text-sm">{formatBDT(kpis.net_after_royalties)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Dynamic Revenue Visualization Chart */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {granularity === "monthly"
                      ? "মাসিক রেভিনিউ ভিজ্যুয়ালাইজেশন ট্রেন্ড"
                      : "দৈনিক রেভিনিউ ভিজ্যুয়ালাইজেশন ট্রেন্ড"}{" "}
                    ({activePeriodLabel})
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  গ্রস সেলস ও নগদ প্রাপ্তির তুলনামূলক গ্রাফ (যেকোনো বারে ক্লিক/ট্যাপ করে বিস্তারিত দেখুন)
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600"></span> গ্রস সেলস
                </span>
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-teal-400"></span> সংগৃহীত নগদ
                </span>
              </div>
            </div>

            {dailyTrend.length === 0 ? (
              <FinanceEmptyState message="নির্বাচিত সময়সীমায় কোনো রেভিনিউ ট্রেন্ড পাওয়া যায়নি।" />
            ) : (
              <>
                {selectedDay && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2 text-xs">
                    <span className="font-bold text-slate-800">{selectedDay.display_date}</span>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-slate-600">
                        অর্ডার: <strong>{selectedDay.orders_count}টি</strong>
                      </span>
                      <span className="text-slate-700">
                        গ্রস: <strong>{formatBDT(selectedDay.gross_sales)}</strong>
                      </span>
                      <span className="text-emerald-700">
                        ক্যাশ: <strong>{formatBDT(selectedDay.collected)}</strong>
                      </span>
                      <span className="text-slate-900">
                        নিট: <strong>{formatBDT(selectedDay.net_revenue)}</strong>
                      </span>
                    </div>
                  </div>
                )}

                {dailyTrend.length > 7 && (
                  <div className="sm:hidden flex items-center justify-between gap-2 text-[11px] no-print">
                    <span className="text-slate-500 font-medium">
                      {mobileShowAllTrend ? `সকল ${dailyTrend.length}টি ধাপ` : "মোবাইল অটো-ফিট: সর্বশেষ ৭টি ধাপ"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileShowAllTrend((v) => !v)}
                      className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 font-bold cursor-pointer"
                    >
                      {mobileShowAllTrend ? "শেষ ৭ দিন দেখুন" : `সব ${dailyTrend.length}টি দেখুন`}
                    </button>
                  </div>
                )}

                {/* Mobile Auto-Fit 7-Bar Touch Chart (<640px) */}
                <div className="sm:hidden w-full overflow-x-auto no-scrollbar no-print">
                  <div className={mobileShowAllTrend && mobileTrend.length > 8 ? "min-w-[520px] px-1" : "w-full px-1"}>
                    <div className="flex items-end gap-1.5 h-32">
                      {mobileTrend.map((d) => {
                        const grossVal = parseFloat(d.gross_sales) || 0;
                        const colVal = parseFloat(d.collected) || 0;
                        const grossHeight = Math.max(6, Math.min(100, (grossVal / maxDaySales) * 100));
                        const colHeight = Math.max(4, Math.min(100, (colVal / maxDaySales) * 100));
                        const isSelected = selectedDay?.date === d.date;

                        return (
                          <button
                            key={d.date}
                            type="button"
                            onClick={() => setSelectedDayDate(d.date)}
                            className={`flex-1 flex flex-col items-center gap-0.5 group cursor-pointer rounded-lg p-0.5 transition ${
                              isSelected ? "bg-emerald-50 ring-1 ring-emerald-300" : ""
                            }`}
                          >
                            <div className="w-full flex items-end justify-center gap-0.5 h-28 relative">
                              <div
                                className={`w-2.5 rounded-t transition-all self-end ${
                                  grossVal > 0 ? "bg-emerald-600" : "bg-slate-200"
                                }`}
                                style={{ height: `${grossHeight}%` }}
                              />
                              <div
                                className={`w-2 rounded-t transition-all self-end ${
                                  colVal > 0 ? "bg-teal-400" : "bg-slate-100"
                                }`}
                                style={{ height: `${colHeight}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex gap-1.5 mt-1 border-t border-slate-100 pt-1">
                      {mobileTrend.map((d) => (
                        <div key={d.date} className="flex-1 text-center min-w-0">
                          <span className="text-[10px] text-slate-400 font-medium truncate block">
                            {d.display_date}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Desktop & Print Full Trend Chart (>=640px) */}
                <div className="hidden sm:block print:block w-full overflow-x-auto no-scrollbar">
                  <div className={dailyTrend.length > 8 ? "min-w-[540px] px-1" : "w-full px-1"}>
                    <div className="flex items-end gap-1.5 sm:gap-2 h-32">
                      {dailyTrend.map((d) => {
                        const grossVal = parseFloat(d.gross_sales) || 0;
                        const colVal = parseFloat(d.collected) || 0;
                        const grossHeight = Math.max(6, Math.min(100, (grossVal / maxDaySales) * 100));
                        const colHeight = Math.max(4, Math.min(100, (colVal / maxDaySales) * 100));
                        const isSelected = selectedDay?.date === d.date;

                        return (
                          <button
                            key={d.date}
                            type="button"
                            onClick={() => setSelectedDayDate(d.date)}
                            className={`flex-1 flex flex-col items-center gap-0.5 group cursor-pointer rounded-lg p-0.5 transition ${
                              isSelected ? "bg-emerald-50 ring-1 ring-emerald-300" : ""
                            }`}
                          >
                            <div className="w-full flex items-end justify-center gap-0.5 sm:gap-1 h-28 relative">
                              <div className="hidden group-hover:flex absolute bottom-full mb-1 z-20 flex-col items-center bg-slate-900 text-white text-[10px] rounded-lg px-2 py-1 shadow-lg whitespace-nowrap pointer-events-none">
                                <span className="font-bold">{d.display_date}</span>
                                <span>গ্রস: {formatBDT(d.gross_sales)}</span>
                                <span className="text-emerald-400">ক্যাশ: {formatBDT(d.collected)}</span>
                              </div>
                              <div
                                className={`w-2.5 sm:w-3.5 rounded-t transition-all self-end ${
                                  grossVal > 0 ? "bg-emerald-600 group-hover:bg-emerald-700" : "bg-slate-200"
                                }`}
                                style={{ height: `${grossHeight}%` }}
                              />
                              <div
                                className={`w-1.5 sm:w-2.5 rounded-t transition-all self-end ${
                                  colVal > 0 ? "bg-teal-400 group-hover:bg-teal-500" : "bg-slate-100"
                                }`}
                                style={{ height: `${colHeight}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex gap-1.5 sm:gap-2 mt-1 border-t border-slate-100 pt-1">
                      {dailyTrend.map((d) => (
                        <div key={d.date} className="flex-1 text-center min-w-0">
                          <span className="text-[10px] text-slate-400 font-medium truncate block">
                            {d.display_date}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Unified Report Container */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="no-print">
              <FinanceNavTabs period={period} startDate={startDate} endDate={endDate} />
            </div>

            <div className="p-5 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="rounded-xl border border-slate-200/80 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-sm text-slate-900 flex items-center gap-1.5">
                      <Wallet className="w-4 h-4 text-emerald-600" />
                      <span>গেটওয়ে চ্যানেল সারাংশ ও ফি ব্রেকডাউন</span>
                    </h3>
                    <Link
                      href={`/dashboard/finance/reconciliation${periodSuffix}`}
                      className="text-xs font-bold text-emerald-600 hover:text-emerald-800 flex items-center gap-0.5"
                    >
                      <span>পূর্ণ রিকনসিলিয়েশন</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {gateways.length === 0 ? (
                    <FinanceEmptyState message="গেটওয়ে ডাটা পাওয়া যায়নি।" />
                  ) : (
                    <div className="space-y-2.5">
                      {gateways.map((gw) => (
                        <div key={gw.gateway_key} className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1.5">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-bold text-slate-800">{gw.gateway_name}</span>
                            <span className="font-black text-emerald-700 shrink-0">
                              {formatBDT(gw.collected_amount)} ({gw.share_percentage}%)
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>ফি হার: {gw.fee_rate_pct}%</span>
                            <span>
                              চার্জ: -{formatBDT(gw.gateway_fee_amount)} • নিট: <strong>{formatBDT(gw.net_after_fee_amount)}</strong>
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="bg-emerald-600 h-full rounded-full"
                              style={{ width: `${Math.min(100, gw.share_percentage)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200/80 p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-sm text-slate-900 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-emerald-600" />
                      <span>শীর্ষ বিক্রিত বই ({topBooks.length}টি) ও কম্বো ({comboSales.length}টি)</span>
                    </h3>
                    <Link
                      href={`/dashboard/finance/products${periodSuffix}`}
                      className="text-xs font-bold text-emerald-600 hover:text-emerald-800 flex items-center gap-0.5"
                    >
                      <span>ক্যাটাগরি ও রয়্যালটি</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {topBooks.length === 0 && comboSales.length === 0 ? (
                    <FinanceEmptyState message="এই পিরিয়ডে কোনো বিক্রিত বই বা কম্বো নেই।" />
                  ) : (
                    <div className="space-y-2">
                      {topBooks.slice(0, 4).map((b, idx) => (
                        <div
                          key={b.id || idx}
                          className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-200/50"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 truncate">{b.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {b.author_name} • {b.category_name} • {b.units_sold} কপি
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-black text-emerald-700">{formatBDT(b.revenue)}</div>
                            <div className="text-[10px] text-purple-700">রয়্যালটি: {formatBDT(b.royalty_amount)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                    <Link
                      href={`/dashboard/finance/coupons${periodSuffix}`}
                      className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 hover:border-amber-400 transition"
                    >
                      <div className="text-[11px] text-amber-800 font-semibold">কুপন ব্যবহার ও ROI</div>
                      <div className="text-sm font-black text-amber-900 mt-0.5">{topCoupons.length}টি কুপন</div>
                    </Link>
                    <Link
                      href={`/dashboard/finance/refunds${periodSuffix}`}
                      className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80 hover:border-rose-400 transition"
                    >
                      <div className="text-[11px] text-rose-800 font-semibold">রিফান্ড রেকর্ড</div>
                      <div className="text-sm font-black text-rose-900 mt-0.5">
                        {refunds.length}টি ({kpis.pending_refunds_count} পেন্ডিং)
                      </div>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <FinancePrintFooter />

          <div className="no-print bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                আন্তর্জাতিক স্ট্যান্ডার্ড GAAP / IFRS নীতি অনুযায়ী গ্রস, ভ্যাট ও নিট আয়ের অডিট লগ ডিজাংগো ডাটাবেজে সম্পূর্ণ ট্রেসেবল।
              </span>
            </div>
            <Link
              href={`/dashboard/finance/revenue${periodSuffix}`}
              className="font-bold text-emerald-600 hover:text-emerald-800 flex items-center gap-1 transition shrink-0"
            >
              <span>মাসিক ক্লোজিং ও ভ্যাট স্টেটমেন্ট দেখুন</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </>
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
        onUpdated={() => reload(true)}
      />
      <InvoicePreviewModal orderIdOrNumber={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
    </div>
  );
}
