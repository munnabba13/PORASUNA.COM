"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Check,
  FileSpreadsheet,
  FolderTree,
  Layers,
  Mail,
  Phone,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import { FinanceConfigModal } from "@/components/finance/FinanceConfigModal";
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

type ProductMode = "books" | "combos" | "categories" | "authors";

interface ModeSummary {
  records_count: number;
  units_sold: number;
  unique_buyers: number;
  gross_amount: string;
  discount_amount: string;
  revenue: string;
  refunded_amount: string;
  refunded_orders_count: number;
  net_revenue: string;
  royalty_amount: string;
  platform_net_revenue: string;
}

interface BuyerRow {
  order_id: string;
  order_number: string;
  order_status: string;
  user_id: string;
  customer_name: string;
  email: string;
  phone: string;
  gross_amount: string;
  discount_amount: string;
  paid_amount: string;
  refunded_amount: string;
  net_amount: string;
  coupon_code: string;
  payment_gateway: string;
  gateway_label: string;
  transaction_id: string;
  sender_phone: string;
  is_combo_order: boolean;
  combo_title: string;
  purchased_at: string;
  purchased_at_display: string;
}

interface BuyerModalTarget {
  mode: "books" | "combos";
  id: string;
  title: string;
  subtitle?: string;
}

function parseInitialMode(raw: string | null): ProductMode {
  const m = (raw || "").trim().toLowerCase();
  if (m === "combos" || m === "categories" || m === "authors" || m === "books") {
    return m;
  }
  return "books";
}

function ProductSalesReportContent() {
  const searchParams = useSearchParams();
  const initialMode = parseInitialMode(searchParams.get("mode"));

  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [mode, setMode] = useState<ProductMode>(initialMode);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<any[]>([]);
  const [modeCounts, setModeCounts] = useState({ books: 0, combos: 0, categories: 0, authors: 0 });
  const [modeSummary, setModeSummary] = useState<ModeSummary | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });
  const [tableLoading, setTableLoading] = useState(false);

  const [editingAuthorId, setEditingAuthorId] = useState<string | null>(null);
  const [draftRoyalty, setDraftRoyalty] = useState<string>("30");
  const [showConfigModal, setShowConfigModal] = useState(false);

  // Buyer list modal state
  const [buyerTarget, setBuyerTarget] = useState<BuyerModalTarget | null>(null);
  const [buyerSearch, setBuyerSearch] = useState("");
  const [buyerAppliedSearch, setBuyerAppliedSearch] = useState("");
  const [buyerIncludeRefunded, setBuyerIncludeRefunded] = useState(false);
  const [buyerPage, setBuyerPage] = useState(1);
  const [buyerRows, setBuyerRows] = useState<BuyerRow[]>([]);
  const [buyerSummary, setBuyerSummary] = useState<any>(null);
  const [buyerProductMeta, setBuyerProductMeta] = useState<any>(null);
  const [buyerPagination, setBuyerPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });
  const [buyerLoading, setBuyerLoading] = useState(false);
  const [buyerError, setBuyerError] = useState<string | null>(null);

  useEffect(() => {
    const paramMode = parseInitialMode(searchParams.get("mode"));
    setMode(paramMode);
    setPage(1);
  }, [searchParams]);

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

  const { kpis, finance_config: financeConfig } = data;

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const t = setTimeout(() => {
      setBuyerAppliedSearch(buyerSearch.trim());
      setBuyerPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [buyerSearch]);

  const fetchPaginatedProducts = useCallback(async () => {
    setTableLoading(true);
    try {
      const q = buildFinanceFilterQuery(period, startDate, endDate, {
        mode,
        search: appliedSearch,
        page,
        page_size: 25,
      });
      const res: any = await apiClient.get(`/admin/finance/products?${q}`, { cache: "no-store" });
      if (res?.success && res.data) {
        setItems(res.data.items || []);
        if (res.data.counts) setModeCounts(res.data.counts);
        if (res.data.mode_summary) setModeSummary(res.data.mode_summary);
        if (res.data.pagination) setPagination(res.data.pagination);
      }
    } catch {
      if (mode === "books") setItems(data.top_books);
      else if (mode === "combos") setItems(data.combo_sales);
      else if (mode === "categories") setItems(data.category_sales);
      else setItems(data.author_royalties);
    } finally {
      setTableLoading(false);
    }
  }, [
    appliedSearch,
    data.author_royalties,
    data.category_sales,
    data.combo_sales,
    data.top_books,
    endDate,
    mode,
    page,
    period,
    startDate,
  ]);

  useEffect(() => {
    if (!loading) {
      fetchPaginatedProducts();
    }
  }, [loading, fetchPaginatedProducts]);

  const fetchBuyersList = useCallback(async () => {
    if (!buyerTarget) return;
    setBuyerLoading(true);
    setBuyerError(null);
    try {
      const q = buildFinanceFilterQuery(period, startDate, endDate, {
        mode: buyerTarget.mode,
        item_id: buyerTarget.id,
        search: buyerAppliedSearch,
        include_refunded: buyerIncludeRefunded ? "true" : "false",
        page: buyerPage,
        page_size: 25,
      });
      const res: any = await apiClient.get(`/admin/finance/products/buyers?${q}`, {
        cache: "no-store",
      });
      if (res?.success && res.data) {
        setBuyerRows(res.data.items || []);
        setBuyerSummary(res.data.summary || null);
        setBuyerProductMeta(res.data.product || null);
        if (res.data.pagination) setBuyerPagination(res.data.pagination);
      } else {
        setBuyerError(res?.error?.message || "ক্রেতা তালিকা লোড করা যায়নি।");
      }
    } catch (err: any) {
      setBuyerError(err?.message || "ক্রেতা তালিকা লোড করতে সমস্যা হয়েছে।");
    } finally {
      setBuyerLoading(false);
    }
  }, [buyerAppliedSearch, buyerIncludeRefunded, buyerPage, buyerTarget, endDate, period, startDate]);

  useEffect(() => {
    if (buyerTarget) {
      fetchBuyersList();
    }
  }, [buyerTarget, fetchBuyersList]);

  const openBuyersModal = (target: BuyerModalTarget) => {
    setBuyerTarget(target);
    setBuyerSearch("");
    setBuyerAppliedSearch("");
    setBuyerIncludeRefunded(false);
    setBuyerPage(1);
    setBuyerRows([]);
    setBuyerSummary(null);
    setBuyerProductMeta(null);
    setBuyerError(null);
  };

  const closeBuyersModal = () => {
    setBuyerTarget(null);
  };

  const handleSaveAuthorRoyalty = async (authorId: string) => {
    const rate = parseFloat(draftRoyalty);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      showToast("রয়্যালটি হার অবশ্যই ০% থেকে ১০০%-এর মধ্যে হতে হবে।", "error");
      return;
    }
    const nextOverrides = { ...(financeConfig.author_royalty_overrides || {}), [authorId]: rate };
    const ok = await saveFinanceConfig({ author_royalty_overrides: nextOverrides });
    if (ok) {
      setEditingAuthorId(null);
      await fetchPaginatedProducts();
    }
  };

  const handleExportCSV = () => {
    exportServerCSV("/admin/finance/products", pagination.total, `porasuna_products_${mode}_${period}.csv`, {
      mode,
      search: appliedSearch,
    });
  };

  const handleExportBuyersCSV = () => {
    if (!buyerTarget) return;
    exportServerCSV(
      "/admin/finance/products/buyers",
      buyerPagination.total,
      `porasuna_buyers_${buyerTarget.mode}_${buyerTarget.id.slice(0, 8)}_${period}.csv`,
      {
        mode: buyerTarget.mode,
        item_id: buyerTarget.id,
        search: buyerAppliedSearch,
        include_refunded: buyerIncludeRefunded ? "true" : "false",
      }
    );
  };

  const tabOptions: { id: ProductMode; label: string; count: number; icon: React.ReactNode }[] = [
    { id: "books", label: "ই-বুক সেলস ও ক্রেতা", count: modeCounts.books || data.top_books.length, icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: "combos", label: "কম্বো সেলস ও ক্রেতা", count: modeCounts.combos || data.combo_sales.length, icon: <Layers className="w-3.5 h-3.5" /> },
    { id: "categories", label: "ক্যাটাগরি", count: modeCounts.categories || data.category_sales.length, icon: <FolderTree className="w-3.5 h-3.5" /> },
    { id: "authors", label: "লেখক ও রয়্যালটি", count: modeCounts.authors || data.author_royalties.length, icon: <Users className="w-3.5 h-3.5" /> },
  ];

  const refundedAmtNum = (val?: string) => parseFloat(val || "0") || 0;

  return (
    <div className="pt-2 space-y-6">
      <FinanceReportHeader
        pageTitle="বই, কম্বো, ক্যাটাগরি ও লেখক রয়্যালটি রিপোর্ট"
        pageSubtitle="ই-বুক ও কম্বো বান্ডেল ভিত্তিক আলাদা সেলস, রেভিনিউ, ক্রেতা/পাঠক তালিকা এবং লেখক রয়্যালটি হিসাব"
        breadcrumbLabel="বই ও রয়্যালটি রিপোর্ট"
        printTitle="পড়াশুনা.com | বই, কম্বো, ক্যাটাগরি ও লেখক রয়্যালটি রিপোর্ট"
        printSubtitle="পণ্য, কম্বো, ক্যাটাগরি ও লেখকভিত্তিক বিক্রয়, ক্রেতা ও রয়্যালটি শেয়ার বিশ্লেষণ"
        period={period}
        startDate={startDate}
        endDate={endDate}
        onPeriodChange={setPeriod}
        onApplyCustomRange={applyCustomDateRange}
        onOpenConfig={() => setShowConfigModal(true)}
        onRefresh={async () => {
          await reload(true);
          await fetchPaginatedProducts();
        }}
        refreshing={refreshing}
        onExportCSV={handleExportCSV}
        exportTitle="বই, কম্বো, ক্যাটাগরি ও রয়্যালটি এক্সেল ডাউনলোড"
        kpis={kpis}
        printSummaryItems={[
          { label: "একক বই বিক্রি", value: formatBDT(kpis.single_sales_amount) },
          { label: "কম্বো বিক্রি", value: formatBDT(kpis.combo_sales_amount) },
          { label: "লেখক রয়্যালটি", value: formatBDT(kpis.total_author_royalties) },
          { label: "রয়্যালটি বাদে প্রফিট", value: formatBDT(kpis.net_after_royalties) },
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

        <div className="p-4 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center bg-slate-200/70 p-0.5 rounded-xl text-xs font-bold gap-0.5">
              {tabOptions.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setPage(1);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    mode === tab.id ? "bg-white text-emerald-700 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.icon}
                  <span>
                    {tab.label} ({tab.count})
                  </span>
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="বই, কম্বো, ক্যাটাগরি বা লেখক খুঁজুন..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-emerald-600"
              />
            </div>
          </div>

          <span className="text-xs text-slate-500 font-semibold">
            মোট {pagination.total}টি রেকর্ড • ডিফল্ট রয়্যালটি: {financeConfig.default_author_royalty_rate}%
          </span>
        </div>

        {/* Active Mode Summary Strip */}
        {modeSummary && (mode === "books" || mode === "combos") && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 p-4 bg-white border-b border-slate-100">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {mode === "books" ? "মোট বিক্রিত কপি" : "মোট বিক্রিত অর্ডার"}
              </div>
              <div className="text-base font-black text-blue-700 mt-0.5">
                {modeSummary.units_sold} {mode === "books" ? "কপি" : "টি"}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3">
              <div className="text-[10px] font-bold text-emerald-700 uppercase">
                ইউনিক ক্রেতা / পাঠক
              </div>
              <div className="text-base font-black text-emerald-800 mt-0.5">
                {modeSummary.unique_buyers} জন
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="text-[10px] font-bold text-slate-500 uppercase">গ্রস মূল্য</div>
              <div className="text-base font-black text-slate-800 mt-0.5">
                {formatBDT(modeSummary.gross_amount)}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3">
              <div className="text-[10px] font-bold text-amber-700 uppercase">মোট ছাড়</div>
              <div className="text-base font-black text-amber-700 mt-0.5">
                -{formatBDT(modeSummary.discount_amount)}
              </div>
            </div>
            <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 p-3">
              <div className="text-[10px] font-bold text-rose-700 uppercase">রিফান্ড</div>
              <div className="text-base font-black text-rose-700 mt-0.5">
                {formatBDT(modeSummary.refunded_amount)}
              </div>
              {modeSummary.refunded_orders_count > 0 && (
                <div className="text-[10px] text-rose-600 font-semibold">
                  পূর্ণ রিফান্ড অর্ডার: {modeSummary.refunded_orders_count}টি
                </div>
              )}
            </div>
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3">
              <div className="text-[10px] font-bold text-teal-800 uppercase">নিট রেভিনিউ</div>
              <div className="text-base font-black text-[#0b836c] mt-0.5">
                {formatBDT(modeSummary.net_revenue)}
              </div>
            </div>
          </div>
        )}

        {loading || tableLoading ? (
          <FinanceLoadingSkeleton rows={6} />
        ) : items.length === 0 ? (
          <FinanceEmptyState message="নির্বাচিত ফিল্টারে কোনো বিক্রয় রেকর্ড পাওয়া যায়নি।" />
        ) : mode === "books" ? (
          <>
            <div className="md:hidden divide-y divide-slate-100 no-print">
              {items.map((b, idx) => (
                <div key={b.id || idx} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-slate-900">
                      {(pagination.page - 1) * pagination.page_size + idx + 1}. {b.title}
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px] shrink-0">
                      {b.units_sold} কপি
                    </span>
                  </div>
                  <div className="text-slate-500">
                    {b.author_name} • {b.category_name}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                      ক্রেতা: {b.unique_buyers ?? b.units_sold} জন
                    </span>
                    <span className="text-amber-700">ছাড়: -{formatBDT(b.discount_amount)}</span>
                    {refundedAmtNum(b.refunded_amount) > 0 && (
                      <span className="text-rose-700">রিফান্ড: {formatBDT(b.refunded_amount)}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-purple-700 font-semibold">
                      রয়্যালটি ({b.royalty_rate}%): {formatBDT(b.royalty_amount)}
                    </span>
                    <span className="font-black text-emerald-700">
                      {formatBDT(b.net_revenue || b.revenue)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openBuyersModal({
                        mode: "books",
                        id: b.id,
                        title: b.title,
                        subtitle: `${b.author_name} • ${b.category_name}`,
                      })
                    }
                    className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0b836c] hover:bg-[#096e5b] text-white font-bold text-xs transition cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>ক্রেতা / পাঠক তালিকা দেখুন ({b.unique_buyers ?? b.units_sold} জন)</span>
                  </button>
                </div>
              ))}
            </div>

            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">ই-বুক ও ক্যাটাগরি</th>
                    <th className="py-3 px-4">লেখক</th>
                    <th className="py-3 px-4 text-center">কপি</th>
                    <th className="py-3 px-4 text-center">ক্রেতা / পাঠক</th>
                    <th className="py-3 px-4 text-right">গ্রস / ছাড়</th>
                    <th className="py-3 px-4 text-right">নিট বিক্রয়</th>
                    <th className="py-3 px-4 text-right">রয়্যালটি (%)</th>
                    <th className="py-3 px-4 text-right">প্ল্যাটফর্ম শেয়ার</th>
                    <th className="py-3 px-4 text-center no-print">ক্রেতা তালিকা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((b, idx) => (
                    <tr key={b.id || idx} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4 font-bold text-slate-400">
                        {(pagination.page - 1) * pagination.page_size + idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{b.title}</div>
                        <div className="text-[10px] text-slate-500">{b.category_name}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-medium">{b.author_name}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px]">
                          {b.units_sold} কপি
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">
                          {b.unique_buyers ?? b.units_sold} জন
                        </span>
                        {(b.refunded_orders_count || 0) > 0 && (
                          <div className="text-[10px] text-rose-600 font-semibold mt-0.5">
                            রিফান্ড: {b.refunded_orders_count}টি
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="text-slate-700 font-medium">{formatBDT(b.gross_amount)}</div>
                        <div className="text-[10px] text-amber-600">-{formatBDT(b.discount_amount)}</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="font-black text-emerald-700">
                          {formatBDT(b.net_revenue || b.revenue)}
                        </div>
                        {refundedAmtNum(b.refunded_amount) > 0 && (
                          <div className="text-[10px] text-rose-600 font-semibold">
                            রিফান্ড: -{formatBDT(b.refunded_amount)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right text-purple-700 font-semibold">
                        {formatBDT(b.royalty_amount)} ({b.royalty_rate}%)
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800">
                        {formatBDT(b.platform_net_revenue)}
                      </td>
                      <td className="py-3 px-4 text-center no-print">
                        <button
                          type="button"
                          onClick={() =>
                            openBuyersModal({
                              mode: "books",
                              id: b.id,
                              title: b.title,
                              subtitle: `${b.author_name} • ${b.category_name}`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#096e5b] text-white font-bold text-[11px] transition cursor-pointer whitespace-nowrap"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>তালিকা দেখুন</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : mode === "combos" ? (
          <>
            <div className="md:hidden divide-y divide-slate-100 no-print">
              {items.map((c, idx) => (
                <div key={c.id || idx} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-slate-900">
                      {(pagination.page - 1) * pagination.page_size + idx + 1}. {c.title}
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px] shrink-0">
                      {c.units_sold} অর্ডার
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                      ক্রেতা: {c.unique_buyers ?? c.units_sold} জন
                    </span>
                    <span className="text-amber-600">ছাড়: -{formatBDT(c.discount_amount)}</span>
                    {refundedAmtNum(c.refunded_amount) > 0 && (
                      <span className="text-rose-600">রিফান্ড: -{formatBDT(c.refunded_amount)}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-600">গ্রস: {formatBDT(c.gross_amount)}</span>
                    <span className="font-black text-emerald-700">
                      {formatBDT(c.net_revenue || c.revenue)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openBuyersModal({
                        mode: "combos",
                        id: c.id,
                        title: c.title,
                        subtitle: "কম্বো বান্ডেল অর্ডার ক্রেতা তালিকা",
                      })
                    }
                    className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0b836c] hover:bg-[#096e5b] text-white font-bold text-xs transition cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>ক্রেতা / পাঠক তালিকা দেখুন ({c.unique_buyers ?? c.units_sold} জন)</span>
                  </button>
                </div>
              ))}
            </div>

            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">কম্বো প্যাকেজ</th>
                    <th className="py-3 px-4 text-center">বিক্রিত অর্ডার</th>
                    <th className="py-3 px-4 text-center">ক্রেতা / পাঠক</th>
                    <th className="py-3 px-4 text-right">গ্রস মূল্য</th>
                    <th className="py-3 px-4 text-right">মোট ছাড়</th>
                    <th className="py-3 px-4 text-right">রিফান্ড</th>
                    <th className="py-3 px-4 text-right">নিট রেভিনিউ</th>
                    <th className="py-3 px-4 text-center no-print">ক্রেতা তালিকা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((c, idx) => (
                    <tr key={c.id || idx} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4 font-bold text-slate-400">
                        {(pagination.page - 1) * pagination.page_size + idx + 1}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800">{c.title}</td>
                      <td className="py-3 px-4 text-center font-semibold text-blue-700">{c.units_sold}টি</td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">
                          {c.unique_buyers ?? c.units_sold} জন
                        </span>
                        {(c.refunded_orders_count || 0) > 0 && (
                          <div className="text-[10px] text-rose-600 font-semibold mt-0.5">
                            রিফান্ড: {c.refunded_orders_count}টি
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-600">{formatBDT(c.gross_amount)}</td>
                      <td className="py-3 px-4 text-right text-amber-600">-{formatBDT(c.discount_amount)}</td>
                      <td className="py-3 px-4 text-right text-rose-600 font-semibold">
                        {refundedAmtNum(c.refunded_amount) > 0 ? `-${formatBDT(c.refunded_amount)}` : "৳০.০০"}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-emerald-700">
                        {formatBDT(c.net_revenue || c.revenue)}
                      </td>
                      <td className="py-3 px-4 text-center no-print">
                        <button
                          type="button"
                          onClick={() =>
                            openBuyersModal({
                              mode: "combos",
                              id: c.id,
                              title: c.title,
                              subtitle: "কম্বো বান্ডেল অর্ডার ক্রেতা তালিকা",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#096e5b] text-white font-bold text-[11px] transition cursor-pointer whitespace-nowrap"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>তালিকা দেখুন</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : mode === "categories" ? (
          <>
            <div className="md:hidden divide-y divide-slate-100 no-print">
              {items.map((c, idx) => (
                <div key={c.id || idx} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{c.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                      {c.share_percentage}% শেয়ার
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>{c.books_count}টি বই • {c.units_sold} কপি</span>
                    <span className="font-black text-emerald-700">{formatBDT(c.revenue)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">ক্যাটাগরির নাম</th>
                    <th className="py-3 px-4 text-center">বই সংখ্যা</th>
                    <th className="py-3 px-4 text-center">বিক্রিত কপি</th>
                    <th className="py-3 px-4 text-right">গ্রস মূল্য</th>
                    <th className="py-3 px-4 text-right">ছাড়</th>
                    <th className="py-3 px-4 text-right">নিট রেভিনিউ</th>
                    <th className="py-3 px-4 text-right">বিক্রয় শেয়ার</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((c, idx) => (
                    <tr key={c.id || idx} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4 font-bold text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-4 font-bold text-slate-900">{c.name}</td>
                      <td className="py-3 px-4 text-center text-slate-600">{c.books_count}টি</td>
                      <td className="py-3 px-4 text-center font-bold text-blue-700">{c.units_sold} কপি</td>
                      <td className="py-3 px-4 text-right text-slate-600">{formatBDT(c.gross_amount)}</td>
                      <td className="py-3 px-4 text-right text-amber-600">-{formatBDT(c.discount_amount)}</td>
                      <td className="py-3 px-4 text-right font-black text-emerald-700">{formatBDT(c.revenue)}</td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800">{c.share_percentage}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 no-print">
              {items.map((a) => (
                <div key={a.author_id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{a.author_name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold text-[10px]">
                      রয়্যালটি: {a.royalty_rate}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {a.books_count}টি বই • {a.units_sold} কপি • মোট বিক্রি {formatBDT(a.revenue)}
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <span className="font-black text-purple-700">প্রদেয়: {formatBDT(a.royalty_payable)}</span>
                    <span className="font-bold text-emerald-700">প্ল্যাটফর্ম: {formatBDT(a.platform_share)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">লেখকের নাম</th>
                    <th className="py-3 px-4 text-center">বই / কপি</th>
                    <th className="py-3 px-4 text-right">নিট বিক্রি (Net)</th>
                    <th className="py-3 px-4 text-center">রয়্যালটি হার (%)</th>
                    <th className="py-3 px-4 text-right">প্রদেয় রয়্যালটি</th>
                    <th className="py-3 px-4 text-right">প্ল্যাটফর্ম শেয়ার</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((a) => {
                    const isEditing = editingAuthorId === a.author_id;
                    return (
                      <tr key={a.author_id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4 font-bold text-slate-900">{a.author_name}</td>
                        <td className="py-3 px-4 text-center text-slate-600">
                          {a.books_count} বই • {a.units_sold} কপি
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">{formatBDT(a.revenue)}</td>
                        <td className="py-3 px-4 text-center">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1 no-print">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.5"
                                value={draftRoyalty}
                                onChange={(e) => setDraftRoyalty(e.target.value)}
                                className="w-16 px-2 py-1 rounded-lg border border-emerald-400 font-mono font-bold text-center"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveAuthorRoyalty(a.author_id)}
                                disabled={savingConfig}
                                className="p-1.5 rounded-lg bg-emerald-600 text-white cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAuthorId(a.author_id);
                                setDraftRoyalty(String(a.royalty_rate));
                              }}
                              className="px-2.5 py-0.5 rounded-full bg-purple-100 hover:bg-purple-200 text-purple-800 font-bold text-[11px] cursor-pointer"
                              title="এই লেখকের রয়্যালটি % পরিবর্তন করুন"
                            >
                              {a.royalty_rate}% ✎
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-purple-700">
                          {formatBDT(a.royalty_payable)}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-emerald-700">
                          {formatBDT(a.platform_share)}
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

      {/* Buyer / Reader List Modal */}
      {buyerTarget && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-[#edf7f5] via-white to-blue-50/50 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0b836c] text-white">
                    {buyerTarget.mode === "books" ? "ই-বুক ক্রেতা তালিকা" : "কম্বো ক্রেতা তালিকা"}
                  </span>
                  {buyerProductMeta?.books_count !== undefined && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      {buyerProductMeta.books_count}টি বই অন্তর্ভুক্ত
                    </span>
                  )}
                </div>
                <h3 className="text-sm sm:text-lg font-bold text-slate-900 break-words">
                  {buyerTarget.title}
                </h3>
                {buyerTarget.subtitle && (
                  <p className="text-xs text-slate-500 mt-0.5">{buyerTarget.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={closeBuyersModal}
                className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-500 transition shrink-0 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary Strip */}
            {buyerSummary && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 p-3 sm:p-4 bg-slate-50/70 border-b border-slate-200">
                <div className="bg-white rounded-xl border border-slate-200/80 p-2.5">
                  <div className="text-[10px] font-bold text-slate-500">মোট অর্ডার</div>
                  <div className="text-sm font-black text-blue-700">{buyerSummary.total_orders}টি</div>
                </div>
                <div className="bg-white rounded-xl border border-emerald-200 p-2.5">
                  <div className="text-[10px] font-bold text-emerald-700">ইউনিক ক্রেতা</div>
                  <div className="text-sm font-black text-emerald-800">{buyerSummary.unique_buyers} জন</div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200/80 p-2.5">
                  <div className="text-[10px] font-bold text-slate-500">গ্রস মূল্য</div>
                  <div className="text-sm font-black text-slate-800">{formatBDT(buyerSummary.gross_amount)}</div>
                </div>
                <div className="bg-white rounded-xl border border-amber-200 p-2.5">
                  <div className="text-[10px] font-bold text-amber-700">মোট ছাড়</div>
                  <div className="text-sm font-black text-amber-700">-{formatBDT(buyerSummary.discount_amount)}</div>
                </div>
                <div className="bg-white rounded-xl border border-rose-200 p-2.5">
                  <div className="text-[10px] font-bold text-rose-700">রিফান্ড</div>
                  <div className="text-sm font-black text-rose-700">{formatBDT(buyerSummary.refunded_amount)}</div>
                </div>
                <div className="bg-white rounded-xl border border-teal-200 p-2.5">
                  <div className="text-[10px] font-bold text-teal-800">নিট রেভিনিউ</div>
                  <div className="text-sm font-black text-[#0b836c]">{formatBDT(buyerSummary.net_revenue)}</div>
                </div>
              </div>
            )}

            {/* Modal Controls */}
            <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                <div className="relative flex-1 min-w-[180px] max-w-sm">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="নাম, ইমেইল, ফোন, অর্ডার নং বা TrxID খুঁজুন..."
                    value={buyerSearch}
                    onChange={(e) => setBuyerSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-emerald-600"
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={buyerIncludeRefunded}
                    onChange={(e) => {
                      setBuyerIncludeRefunded(e.target.checked);
                      setBuyerPage(1);
                    }}
                    className="accent-[#0b836c]"
                  />
                  <span>রিফান্ডকৃতসহ দেখুন</span>
                </label>
              </div>
              <button
                type="button"
                onClick={handleExportBuyersCSV}
                disabled={buyerLoading || buyerPagination.total === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>ক্রেতা তালিকা CSV</span>
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto">
              {buyerLoading ? (
                <FinanceLoadingSkeleton rows={5} />
              ) : buyerError ? (
                <div className="p-6 text-center text-xs text-rose-700 font-semibold">{buyerError}</div>
              ) : buyerRows.length === 0 ? (
                <FinanceEmptyState message="এই বই বা কম্বোর জন্য নির্বাচিত ফিল্টারে কোনো ক্রেতা পাওয়া যায়নি।" />
              ) : (
                <>
                  {/* Mobile cards */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {buyerRows.map((r, idx) => (
                      <div key={`${r.order_id}-${idx}`} className="p-4 space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900">{r.customer_name}</div>
                            <div className="text-[11px] font-mono text-slate-500">{r.order_number}</div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              r.order_status === "REFUNDED"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {r.order_status === "REFUNDED" ? "রিফান্ডকৃত" : "সম্পন্ন"}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                          {r.email && <span>{r.email}</span>}
                          {r.phone && <span>{r.phone}</span>}
                        </div>
                        {buyerTarget.mode === "books" && r.is_combo_order && (
                          <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                            কম্বো অর্ডার: {r.combo_title || "বান্ডেল"}
                          </span>
                        )}
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-slate-500">
                            {r.gateway_label} • {r.purchased_at_display}
                          </span>
                          <span className="font-black text-emerald-700">{formatBDT(r.net_amount)}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider z-10">
                        <tr>
                          <th className="py-3 px-4">#</th>
                          <th className="py-3 px-4">পাঠক / ক্রেতা</th>
                          <th className="py-3 px-4">যোগাযোগ (ইমেইল ও ফোন)</th>
                          <th className="py-3 px-4">অর্ডার ও স্ট্যাটাস</th>
                          <th className="py-3 px-4 text-right">পরিশোধিত / ছাড়</th>
                          <th className="py-3 px-4 text-right">রিফান্ড / নিট</th>
                          <th className="py-3 px-4">পেমেন্ট ও তারিখ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {buyerRows.map((r, idx) => (
                          <tr key={`${r.order_id}-${idx}`} className="hover:bg-slate-50 transition">
                            <td className="py-3 px-4 font-bold text-slate-400">
                              {(buyerPagination.page - 1) * buyerPagination.page_size + idx + 1}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900">{r.customer_name}</div>
                              {buyerTarget.mode === "books" && r.is_combo_order && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                                  কম্বো: {r.combo_title || "বান্ডেল"}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 space-y-0.5">
                              {r.email && (
                                <div className="flex items-center gap-1 text-slate-700">
                                  <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="break-all">{r.email}</span>
                                </div>
                              )}
                              {r.phone && (
                                <div className="flex items-center gap-1 text-slate-600">
                                  <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="font-mono">{r.phone}</span>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-mono font-bold text-slate-800">{r.order_number}</div>
                              <div className="flex items-center gap-1 mt-0.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    r.order_status === "REFUNDED"
                                      ? "bg-rose-100 text-rose-700"
                                      : "bg-emerald-100 text-emerald-800"
                                  }`}
                                >
                                  {r.order_status === "REFUNDED" ? "রিফান্ডকৃত" : "সম্পন্ন"}
                                </span>
                                {r.coupon_code && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                    {r.coupon_code}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="font-bold text-slate-900">{formatBDT(r.paid_amount)}</div>
                              {refundedAmtNum(r.discount_amount) > 0 && (
                                <div className="text-[10px] text-amber-600">
                                  ছাড়: -{formatBDT(r.discount_amount)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="font-black text-emerald-700">{formatBDT(r.net_amount)}</div>
                              {refundedAmtNum(r.refunded_amount) > 0 && (
                                <div className="text-[10px] text-rose-600 font-semibold">
                                  রিফান্ড: -{formatBDT(r.refunded_amount)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-700">{r.gateway_label}</div>
                              {r.transaction_id && (
                                <div className="text-[10px] font-mono text-slate-500">
                                  TrxID: {r.transaction_id}
                                </div>
                              )}
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {r.purchased_at_display}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="border-t border-slate-200 bg-slate-50/70">
              <FinancePaginationBar pagination={buyerPagination} onPageChange={setBuyerPage} />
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
      <FinancePrintFooter />
    </div>
  );
}

export default function ProductSalesReportPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          বই ও কম্বো সেলস রিপোর্ট লোড হচ্ছে...
        </div>
      }
    >
      <ProductSalesReportContent />
    </Suspense>
  );
}
