"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Search, Tag } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import {
  buildFinanceFilterQuery,
  FINANCE_PERIOD_OPTIONS,
  PaginationMeta,
  TopCoupon,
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

function getValidityBadge(status: string) {
  switch (status) {
    case "ACTIVE":
      return { label: "চলমান (ACTIVE)", cls: "bg-emerald-100 text-emerald-800 border-emerald-200" };
    case "UPCOMING":
      return { label: "আসন্ন (UPCOMING)", cls: "bg-amber-100 text-amber-800 border-amber-200" };
    case "EXPIRED":
      return { label: "মেয়াদোত্তীর্ণ (EXPIRED)", cls: "bg-rose-100 text-rose-800 border-rose-200" };
    default:
      return { label: "নিষ্ক্রিয় (INACTIVE)", cls: "bg-slate-200 text-slate-700 border-slate-300" };
  }
}

export default function CouponImpactReportPage() {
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
    reload,
    exportServerCSV,
  } = useFinanceSummary();

  const { top_coupons: usedCoupons, all_coupons: allCoupons, kpis } = data;
  const [viewMode, setViewMode] = useState<"used" | "all">("used");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<TopCoupon[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });
  const [tableLoading, setTableLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchPagedCoupons = useCallback(async () => {
    setTableLoading(true);
    try {
      const q = buildFinanceFilterQuery(period, startDate, endDate, {
        view: viewMode,
        search: appliedSearch,
        page,
        page_size: 25,
      });
      const res: any = await apiClient.get(`/admin/finance/coupons?${q}`, { cache: "no-store" });
      if (res?.success && res.data) {
        setItems(res.data.items || []);
        if (res.data.pagination) setPagination(res.data.pagination);
      }
    } catch {
      setItems(viewMode === "all" ? allCoupons : usedCoupons);
    } finally {
      setTableLoading(false);
    }
  }, [allCoupons, appliedSearch, endDate, page, period, startDate, usedCoupons, viewMode]);

  useEffect(() => {
    if (!loading) {
      fetchPagedCoupons();
    }
  }, [loading, fetchPagedCoupons]);

  const activeList = items.length > 0 || !loading ? items : viewMode === "all" ? allCoupons : usedCoupons;
  const activePeriodLabel =
    period === "custom" && startDate && endDate
      ? `${startDate} → ${endDate}`
      : FINANCE_PERIOD_OPTIONS.find((p) => p.id === period)?.label || "সর্বমোট";

  const handleExportCSV = () => {
    exportServerCSV(
      "/admin/finance/coupons",
      pagination.total,
      `porasuna_coupon_impact_${viewMode}_${period}.csv`,
      { view: viewMode, search: appliedSearch }
    );
  };

  return (
    <div className="pt-2 space-y-6">
      <FinanceReportHeader
        pageTitle="কুপন ব্যবহার, শর্ত ও ডিসকাউন্ট ROI অডিট"
        pageSubtitle="সকল কুপনের শর্ত, মেয়াদ, রিজার্ভেশন লক, সার্ভার-সাইড পেজিনেশন ও অর্জিত নিট আয়ের পূর্ণাঙ্গ নিরীক্ষা"
        breadcrumbLabel="কুপন অডিট রিপোর্ট"
        printTitle="পড়াশুনা.com | কুপন ডিসকাউন্ট ও ROI অডিট রিপোর্ট"
        printSubtitle="প্রোমোশনাল কুপন কনফিগ, ব্যবহারের সীমা এবং ছাড়ের বিপরীতে অর্জিত রাজস্ব নিরীক্ষা"
        period={period}
        startDate={startDate}
        endDate={endDate}
        onPeriodChange={setPeriod}
        onApplyCustomRange={applyCustomDateRange}
        onRefresh={async () => {
          await reload(true);
          await fetchPagedCoupons();
        }}
        refreshing={refreshing}
        onExportCSV={handleExportCSV}
        exportTitle="কুপন অডিট এক্সেল ফাইল ডাউনলোড"
        kpis={kpis}
        printSummaryItems={[
          { label: "ব্যবহৃত কুপন", value: `${usedCoupons.length}টি` },
          { label: "মোট কুপন কনফিগ", value: `${allCoupons.length}টি` },
          { label: "মোট ছাড়", value: `-${formatBDT(kpis.total_discounts)}` },
          { label: "মোট নিট রেভিনিউ", value: formatBDT(kpis.net_revenue) },
        ]}
      />

      <FinanceStatusBanner
        error={error}
        toast={toast}
        onRetry={() => reload(true)}
        onDismissToast={() => setToast(null)}
      />

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="no-print">
          <FinanceNavTabs period={period} startDate={startDate} endDate={endDate} />
        </div>

        <div className="p-4 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="no-print flex items-center bg-slate-200/70 p-0.5 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setViewMode("used");
                  setPage(1);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  viewMode === "used" ? "bg-white text-emerald-700 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>পিরিয়ডে ব্যবহৃত ({usedCoupons.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("all");
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  viewMode === "all" ? "bg-white text-emerald-700 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>সকল কুপন কনফিগ ({allCoupons.length})</span>
              </button>
            </div>

            <div className="no-print relative w-48 sm:w-56">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="কুপন কোড খুঁজুন..."
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-emerald-600"
              />
            </div>

            <span className="text-xs text-slate-500 font-medium">ফিল্টার: {activePeriodLabel}</span>
          </div>

          <Link
            href="/dashboard/orders/coupons"
            className="no-print text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
          >
            <span>কুপন ম্যানেজারে যান</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading || tableLoading ? (
          <FinanceLoadingSkeleton rows={5} />
        ) : activeList.length === 0 ? (
          <FinanceEmptyState message="নির্বাচিত ফিল্টারে কোনো কুপন রেকর্ড পাওয়া যায়নি।" />
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 no-print">
              {activeList.map((c) => {
                const badge = getValidityBadge(c.validity_status);
                return (
                  <div key={c.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-emerald-700 uppercase">{c.code}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      ছাড়:{" "}
                      <strong>
                        {c.discount_type === "PERCENTAGE"
                          ? `${c.discount_value}%`
                          : formatBDT(c.discount_value)}
                      </strong>
                      {c.max_discount_cap ? ` • ক্যাপ ${formatBDT(c.max_discount_cap)}` : ""} • সীমা:{" "}
                      {c.lifetime_used}/{c.usage_limit_total ?? "∞"} • লক: {c.active_reservations}
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                      <span className="text-amber-600 font-bold">
                        {c.times_used} বার • -{formatBDT(c.total_discount)}
                      </span>
                      <span className="text-emerald-700 font-black">
                        {formatBDT(c.attributed_revenue)} ({c.roi_ratio}x ROI)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">কুপন ও মেয়াদ</th>
                    <th className="py-3 px-4">ছাড় ও শর্ত (Cap / Min)</th>
                    <th className="py-3 px-4 text-center">লিমিট ও রিজার্ভেশন</th>
                    <th className="py-3 px-4 text-center">ব্যবহার (পিরিয়ড)</th>
                    <th className="py-3 px-4 text-right">মোট ছাড়</th>
                    <th className="py-3 px-4 text-right">অর্জিত আয় ও ROI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeList.map((c) => {
                    const badge = getValidityBadge(c.validity_status);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-emerald-700 uppercase">{c.code}</span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            মেয়াদ: {c.valid_from} → {c.valid_until}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <div className="font-semibold">
                            {c.discount_type === "PERCENTAGE"
                              ? `${c.discount_value}% ছাড়`
                              : `${formatBDT(c.discount_value)} ফিক্সড`}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            ন্যূনতম: {formatBDT(c.min_order_amount)} • ক্যাপ:{" "}
                            {c.max_discount_cap ? formatBDT(c.max_discount_cap) : "সীমাহীন"}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="font-bold text-slate-800">
                            {c.lifetime_used} / {c.usage_limit_total ?? "∞"}
                          </div>
                          <div className="text-[10px] text-amber-700 font-semibold">
                            সক্রিয় লক: {c.active_reservations}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center text-slate-700 font-semibold">{c.times_used} বার</td>
                        <td className="py-3 px-4 font-black text-amber-600 text-right">
                          -{formatBDT(c.total_discount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="font-black text-emerald-700">{formatBDT(c.attributed_revenue)}</div>
                          <div className="text-[10px] font-bold text-blue-600">{c.roi_ratio}x ROI</div>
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

      <FinancePrintFooter />
    </div>
  );
}
