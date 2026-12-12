"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Receipt, Search, ShieldCheck } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import InvoicePreviewModal from "@/components/dashboard/orders/InvoicePreviewModal";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import { FinanceConfigModal } from "@/components/finance/FinanceConfigModal";
import { FinanceOrderAuditDrawer } from "@/components/finance/FinanceOrderAuditDrawer";
import {
  buildFinanceFilterQuery,
  FINANCE_PERIOD_OPTIONS,
  PaginationMeta,
  SettledOrderRow,
  useFinanceSummary,
} from "@/hooks/useFinanceSummary";
import {
  FinanceEmptyState,
  FinanceLoadingSkeleton,
  FinancePaginationBar,
  FinancePrintFooter,
  FinanceReportHeader,
  FinanceStatusBanner,
  KpiDeltaBadge,
} from "@/components/finance/FinanceSharedUi";

export default function RevenueStatementPage() {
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
    daily_trend: dailyTrend,
    settled_orders: summarySettledOrders,
    monthly_closing_statements: monthlyClosings,
    trend_granularity: granularity,
  } = data;

  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [invoicePage, setInvoicePage] = useState(1);
  const [pagedOrders, setPagedOrders] = useState<SettledOrderRow[]>([]);
  const [ordersPagination, setOrdersPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 20,
    total: 0,
    total_pages: 1,
  });
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [showConfigModal, setShowConfigModal] = useState(false);
  const [drawerOrder, setDrawerOrder] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(search.trim());
      setInvoicePage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchPaginatedInvoices = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const q = buildFinanceFilterQuery(period, startDate, endDate, {
        view: "invoices",
        search: appliedSearch,
        page: invoicePage,
        page_size: 20,
      });
      const res: any = await apiClient.get(`/admin/finance/statements?${q}`, { cache: "no-store" });
      if (res?.success && res.data) {
        setPagedOrders(res.data.items || []);
        if (res.data.pagination) setOrdersPagination(res.data.pagination);
      }
    } catch {
      setPagedOrders(summarySettledOrders);
    } finally {
      setOrdersLoading(false);
    }
  }, [appliedSearch, endDate, invoicePage, period, startDate, summarySettledOrders]);

  useEffect(() => {
    if (!loading) {
      fetchPaginatedInvoices();
    }
  }, [loading, fetchPaginatedInvoices]);

  const activePeriodLabel =
    period === "custom" && startDate && endDate
      ? `${startDate} → ${endDate}`
      : FINANCE_PERIOD_OPTIONS.find((p) => p.id === period)?.label || "সর্বমোট";

  const handleExportTrendCSV = () => {
    exportServerCSV("/admin/finance/statements", dailyTrend.length, `porasuna_revenue_statement_${period}.csv`, {
      view: "trend",
    });
  };

  const handleExportMonthlyClosingCSV = () => {
    exportServerCSV(
      "/admin/finance/statements",
      monthlyClosings.length,
      `porasuna_monthly_closing_vat_${period}.csv`,
      { view: "monthly_closing" }
    );
  };

  const handleExportInvoicesCSV = () => {
    exportServerCSV(
      "/admin/finance/statements",
      ordersPagination.total,
      `porasuna_settled_invoices_${period}.csv`,
      { view: "invoices", search: appliedSearch }
    );
  };

  const displayedOrders = pagedOrders.length > 0 || !loading ? pagedOrders : summarySettledOrders;

  return (
    <div className="pt-2 space-y-6">
      <FinanceReportHeader
        pageTitle="আয় বিবরণী, মাসিক ক্লোজিং ও ভ্যাট স্টেটমেন্ট"
        pageSubtitle="মোট বিক্রয়, ট্যাক্স/ভ্যাট সমন্বয়, ইনভয়েস অডিট রিকনসিলিয়েশন এবং ক্লিকেবল অর্ডার/ইনভয়েস ড্রয়ার"
        breadcrumbLabel="আয় বিবরণী ও ক্লোজিং"
        printTitle="পড়াশুনা.com | অফিশিয়াল আয় বিবরণী ও মাসিক ক্লোজিং"
        printSubtitle="ডিজিটাল ই-বুক মার্কেটপ্লেস রেভিনিউ, ভ্যাট/ট্যাক্স ও মাসভিত্তিক ইনভয়েস অডিট স্টেটমেন্ট"
        period={period}
        startDate={startDate}
        endDate={endDate}
        onPeriodChange={setPeriod}
        onApplyCustomRange={applyCustomDateRange}
        onOpenConfig={() => setShowConfigModal(true)}
        onRefresh={async () => {
          await reload(true);
          await fetchPaginatedInvoices();
        }}
        refreshing={refreshing}
        onExportCSV={handleExportTrendCSV}
        exportTitle="আয় বিবরণী এক্সেল ফাইল ডাউনলোড"
        kpis={kpis}
        printSummaryItems={[
          { label: "গ্রস রেভিনিউ", value: formatBDT(kpis.gross_sales) },
          { label: `ভ্যাট (${kpis.vat_rate}%)`, value: formatBDT(kpis.vat_amount) },
          { label: "নিট রেভিনিউ", value: formatBDT(kpis.net_revenue) },
          { label: "অপারেটিং প্রফিট", value: formatBDT(kpis.operating_net_profit) },
        ]}
      />

      <FinanceStatusBanner
        error={error}
        toast={toast}
        onRetry={() => reload(true)}
        onDismissToast={() => setToast(null)}
      />

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <FinanceLoadingSkeleton rows={6} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
              <div className="text-xs text-slate-500 font-semibold mb-1">মোট গ্রস রেভিনিউ</div>
              <div className="text-2xl font-black text-slate-900">{formatBDT(kpis.gross_sales)}</div>
              {comparison.enabled ? (
                <KpiDeltaBadge delta={comparison.deltas?.gross_sales} label={comparison.label} />
              ) : (
                <div className="text-[11px] text-slate-400 mt-1">নিষ্পত্তিকৃত অর্ডারের সামগ্রিক মূল্য</div>
              )}
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
              <div className="text-xs text-slate-500 font-semibold mb-1">মোট ছাড় ও ডিসকাউন্ট</div>
              <div className="text-2xl font-black text-amber-600">-{formatBDT(kpis.total_discounts)}</div>
              <div className="text-[11px] text-slate-400 mt-1">কুপন ও কম্বো বাবদ ছাড়</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
              <div className="text-xs text-slate-500 font-semibold mb-1">
                ট্যাক্স / ভ্যাট ({kpis.vat_rate}% {kpis.vat_mode === "exclusive" ? "অতিরিক্ত" : "অন্তর্ভুক্ত"})
              </div>
              <div className="text-2xl font-black text-indigo-700">{formatBDT(kpis.vat_amount)}</div>
              <div className="text-[11px] text-slate-400 mt-1">
                ট্যাক্সযোগ্য ভিত্তি: {formatBDT(kpis.taxable_sales)}
              </div>
            </div>
            <div className="finance-hero-card bg-gradient-to-tr from-emerald-900 to-slate-900 text-white rounded-2xl border border-emerald-900 p-5 shadow-sm print:bg-none print:bg-white print:text-slate-900 print:border-slate-300">
              <div className="text-xs text-emerald-300 print:text-slate-600 font-semibold mb-1">
                প্রকৃত নিট রেভিনিউ
              </div>
              <div className="text-2xl font-black text-white print:text-emerald-800">
                {formatBDT(kpis.net_revenue)}
              </div>
              <div className="text-[11px] text-emerald-400 print:text-slate-500 mt-1">
                অপারেটিং প্রফিট: {formatBDT(kpis.operating_net_profit)}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="no-print">
              <FinanceNavTabs period={period} startDate={startDate} endDate={endDate} />
            </div>

            {/* Section 1: Trend Table */}
            <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-black text-sm text-slate-900">
                {granularity === "monthly" ? "মাসভিত্তিক আয় বিবরণী তালিকা" : "তারিখভিত্তিক বিস্তারিত আয় বিবরণী তালিকা"}
              </h2>
              <span className="text-xs text-slate-500 font-medium">ফিল্টার: {activePeriodLabel}</span>
            </div>

            {dailyTrend.length === 0 ? (
              <FinanceEmptyState message="নির্বাচিত পিরিয়ডে কোনো আয় বিবরণী রেকর্ড পাওয়া যায়নি।" />
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-100 no-print">
                  {dailyTrend.map((row) => (
                    <div key={row.date} className="p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">{row.display_date}</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                          {row.orders_count}টি অর্ডার
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        <div className="text-slate-600">গ্রস: <strong>{formatBDT(row.gross_sales)}</strong></div>
                        <div className="text-amber-700 text-right">ছাড়: -{formatBDT(row.discount_amount)}</div>
                        <div className="text-emerald-700">আদায়: <strong>{formatBDT(row.collected)}</strong></div>
                        <div className="text-rose-600 text-right">রিফান্ড: -{formatBDT(row.refunded_amount)}</div>
                      </div>
                      <div className="pt-1 border-t border-slate-100 flex items-center justify-between font-black text-slate-900">
                        <span>নিট রেভিনিউ</span>
                        <span className="text-emerald-700">{formatBDT(row.net_revenue)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block print:block overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                        <th className="py-3 px-4">{granularity === "monthly" ? "মাস" : "তারিখ"}</th>
                        <th className="py-3 px-4">অর্ডার</th>
                        <th className="py-3 px-4">গ্রস সেলস</th>
                        <th className="py-3 px-4">ছাড়</th>
                        <th className="py-3 px-4">নিট সেলস</th>
                        <th className="py-3 px-4">আদায়কৃত নগদ</th>
                        <th className="py-3 px-4">রিফান্ড</th>
                        <th className="py-3 px-4 text-right">নিট রেভিনিউ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dailyTrend.map((row) => (
                        <tr key={row.date} className="hover:bg-slate-50 transition">
                          <td className="py-3 px-4 font-semibold text-slate-800">{row.display_date}</td>
                          <td className="py-3 px-4 text-slate-600">{row.orders_count}টি</td>
                          <td className="py-3 px-4 font-medium text-slate-700">{formatBDT(row.gross_sales)}</td>
                          <td className="py-3 px-4 font-medium text-amber-600">
                            {parseFloat(row.discount_amount) > 0 ? `-${formatBDT(row.discount_amount)}` : "৳০.০০"}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900">{formatBDT(row.net_sales)}</td>
                          <td className="py-3 px-4 font-bold text-slate-800">{formatBDT(row.collected)}</td>
                          <td className="py-3 px-4 font-medium text-rose-600">
                            {parseFloat(row.refunded_amount) > 0 ? `-${formatBDT(row.refunded_amount)}` : "৳০.০০"}
                          </td>
                          <td className="py-3 px-4 font-black text-emerald-700 text-right">
                            {formatBDT(row.net_revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* Section 2: Monthly Closing Statement & VAT/Invoice Audit Reconciliation */}
            <div className="border-t border-slate-200">
              <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-sm text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>মাসিক ক্লোজিং, ভ্যাট/ট্যাক্স ও ইনভয়েস অডিট স্টেটমেন্ট ({monthlyClosings.length} মাস)</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    প্রতি মাসের সম্পন্ন অর্ডারের বিপরীতে ইস্যুকৃত অফিশিয়াল ইনভয়েস, ভ্যাট, গেটওয়ে চার্জ এবং নিট মুনাফার অডিট
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportMonthlyClosingCSV}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>ক্লোজিং CSV ডাউনলোড</span>
                </button>
              </div>

              {monthlyClosings.length === 0 ? (
                <FinanceEmptyState message="মাসিক ক্লোজিং স্টেটমেন্টের কোনো তথ্য নেই।" />
              ) : (
                <>
                  <div className="md:hidden divide-y divide-slate-100 no-print">
                    {monthlyClosings.map((mc) => (
                      <div key={mc.month_key} className="p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-slate-900">{mc.month_label}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                              mc.reconciliation_status === "VERIFIED"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {mc.reconciliation_status === "VERIFIED" ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" /> VERIFIED
                              </>
                            ) : (
                              <>
                                <AlertTriangle className="w-3 h-3" /> {mc.missing_invoice_count} ইনভয়েস ঘাটতি
                              </>
                            )}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                          <div>নিট আয়: <strong>{formatBDT(mc.net_revenue)}</strong></div>
                          <div className="text-right">ভ্যাট ({mc.vat_rate}%): <strong>{formatBDT(mc.vat_amount)}</strong></div>
                          <div>ইনভয়েস: <strong>{mc.invoiced_orders_count}টি</strong></div>
                          <div className="text-right font-black text-emerald-700">
                            নিট প্রফিট: {formatBDT(mc.operating_net_profit)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block print:block overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                          <th className="py-3 px-4">মাস</th>
                          <th className="py-3 px-4">ইনভয়েস বনাম অর্ডার</th>
                          <th className="py-3 px-4 text-right">নিট রেভিনিউ</th>
                          <th className="py-3 px-4 text-right">ট্যাক্সযোগ্য বিক্রয়</th>
                          <th className="py-3 px-4 text-right">ভ্যাট / ট্যাক্স</th>
                          <th className="py-3 px-4 text-right">ফি + Ad Spend</th>
                          <th className="py-3 px-4 text-right">অপারেটিং প্রফিট</th>
                          <th className="py-3 px-4 text-center">অডিট স্ট্যাটাস</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {monthlyClosings.map((mc) => (
                          <tr key={mc.month_key} className="hover:bg-slate-50 transition">
                            <td className="py-3 px-4 font-bold text-slate-900">{mc.month_label}</td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-800">
                                {mc.invoiced_orders_count} / {mc.completed_orders_count + mc.refunded_orders_count} রিসিট
                              </div>
                              {mc.missing_invoice_count > 0 && (
                                <div className="text-[10px] text-amber-700 font-bold">
                                  {mc.missing_invoice_count}টি অর্ডারের ইনভয়েস নেই
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-slate-900">{formatBDT(mc.net_revenue)}</td>
                            <td className="py-3 px-4 text-right text-slate-600">{formatBDT(mc.taxable_sales)}</td>
                            <td className="py-3 px-4 text-right text-indigo-700 font-semibold">
                              {formatBDT(mc.vat_amount)} ({mc.vat_rate}%)
                            </td>
                            <td className="py-3 px-4 text-right text-rose-600">
                              -{formatBDT(Number(mc.gateway_fee_amount) + Number(mc.ad_spend))}
                            </td>
                            <td className="py-3 px-4 text-right font-black text-emerald-700">
                              {formatBDT(mc.operating_net_profit)}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  mc.reconciliation_status === "VERIFIED"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {mc.reconciliation_status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Section 3: Paginated Settled Orders & Official Tax Invoice Register with Clickable Drawer */}
            <div className="border-t border-slate-200">
              <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    অর্ডার ও অফিশিয়াল ট্যাক্স ইনভয়েস রেজিস্টার ({ordersPagination.total}টি)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    অর্ডার নম্বরে ক্লিক করে পূর্ণ অডিট ড্রয়ার খুলুন অথবা ইনভয়েস বাটনে ক্লিক করে রিসিট প্রিন্ট করুন
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 no-print">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="অর্ডার #, ইনভয়েস #, TrxID..."
                      className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-emerald-600"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportInvoicesCSV}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>রেজিস্টার CSV</span>
                  </button>
                </div>
              </div>

              {ordersLoading ? (
                <FinanceLoadingSkeleton rows={4} />
              ) : displayedOrders.length === 0 ? (
                <FinanceEmptyState message="কোনো নিষ্পত্তিকৃত অর্ডার বা ইনভয়েস পাওয়া যায়নি।" />
              ) : (
                <>
                  <div className="md:hidden divide-y divide-slate-100 no-print">
                    {displayedOrders.map((ord) => (
                      <div key={ord.id} className="p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setDrawerOrder(ord.order_number)}
                            className="font-mono font-bold text-emerald-700 hover:underline cursor-pointer"
                          >
                            {ord.order_number}
                          </button>
                          <span className="font-black text-slate-900">{formatBDT(ord.payable_amount)}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {ord.customer_name} • {ord.gateway_name}
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-slate-400">{ord.settled_at}</span>
                          {ord.invoice_number ? (
                            <button
                              type="button"
                              onClick={() => setInvoiceOrder(ord.order_number)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-[11px] cursor-pointer"
                            >
                              <Receipt className="w-3 h-3" />
                              <span>{ord.invoice_number}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDrawerOrder(ord.order_number)}
                              className="text-[11px] text-amber-700 font-bold underline cursor-pointer"
                            >
                              অর্ডার ড্রয়ার থেকে ইনভয়েস তৈরি করুন
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block print:block overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                          <th className="py-3 px-4">অর্ডার নম্বর (ড্রয়ার)</th>
                          <th className="py-3 px-4">গ্রাহক</th>
                          <th className="py-3 px-4">গেটওয়ে ও TrxID</th>
                          <th className="py-3 px-4 text-right">প্রদেয় অর্থ</th>
                          <th className="py-3 px-4 text-center">ট্যাক্স ইনভয়েস</th>
                          <th className="py-3 px-4 text-right">সময়</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {displayedOrders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-slate-50 transition">
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => setDrawerOrder(ord.order_number)}
                                className="font-mono font-bold text-emerald-700 hover:underline cursor-pointer"
                              >
                                {ord.order_number}
                              </button>
                              {ord.combo_title && (
                                <div className="text-[10px] text-slate-400">কম্বো: {ord.combo_title}</div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-800">{ord.customer_name}</div>
                              <div className="text-[11px] text-slate-500">{ord.customer_contact}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="text-slate-700 font-semibold">{ord.gateway_name}</div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {ord.transaction_id || "-"}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-black text-emerald-700">
                              {formatBDT(ord.payable_amount)}
                            </td>
                            <td className="py-3 px-4 text-center">
                              {ord.invoice_number ? (
                                <button
                                  type="button"
                                  onClick={() => setInvoiceOrder(ord.order_number)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-mono text-[11px] font-bold cursor-pointer"
                                >
                                  <Receipt className="w-3 h-3" />
                                  <span>{ord.invoice_number}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setDrawerOrder(ord.order_number)}
                                  className="text-[11px] text-amber-700 hover:underline font-semibold cursor-pointer"
                                >
                                  + তৈরি করুন
                                </button>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right text-slate-400 whitespace-nowrap">
                              {ord.settled_at}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <FinancePaginationBar pagination={ordersPagination} onPageChange={setInvoicePage} />
            </div>
          </div>

          <FinancePrintFooter />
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
        onUpdated={async () => {
          await reload(true);
          await fetchPaginatedInvoices();
        }}
      />
      <InvoicePreviewModal orderIdOrNumber={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
    </div>
  );
}
