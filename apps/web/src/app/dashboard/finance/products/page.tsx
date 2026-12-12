"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, Check, FolderTree, Layers, Search, Users } from "lucide-react";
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

export default function ProductSalesReportPage() {
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [mode, setMode] = useState<ProductMode>("books");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<any[]>([]);
  const [modeCounts, setModeCounts] = useState({ books: 0, combos: 0, categories: 0, authors: 0 });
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

  const tabOptions: { id: ProductMode; label: string; count: number; icon: React.ReactNode }[] = [
    { id: "books", label: "ই-বুক", count: modeCounts.books || data.top_books.length, icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: "combos", label: "কম্বো বান্ডেল", count: modeCounts.combos || data.combo_sales.length, icon: <Layers className="w-3.5 h-3.5" /> },
    { id: "categories", label: "ক্যাটাগরি", count: modeCounts.categories || data.category_sales.length, icon: <FolderTree className="w-3.5 h-3.5" /> },
    { id: "authors", label: "লেখক ও রয়্যালটি", count: modeCounts.authors || data.author_royalties.length, icon: <Users className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="pt-2 space-y-6">
      <FinanceReportHeader
        pageTitle="বই, কম্বো, ক্যাটাগরি ও লেখক রয়্যালটি রিপোর্ট"
        pageSubtitle="ই-বুক ও কম্বো বান্ডেল সেলস, ক্যাটাগরি শেয়ার এবং লেখক-ভিত্তিক রয়্যালটি হিসাব ও সার্ভার-সাইড এক্সপোর্ট"
        breadcrumbLabel="বই ও রয়্যালটি রিপোর্ট"
        printTitle="পড়াশুনা.com | বই, কম্বো, ক্যাটাগরি ও লেখক রয়্যালটি রিপোর্ট"
        printSubtitle="পণ্য, ক্যাটাগরি ও লেখকভিত্তিক বিক্রয় এবং রয়্যালটি শেয়ার বিশ্লেষণ"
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
        exportTitle="বই, ক্যাটাগরি ও রয়্যালটি এক্সেল ডাউনলোড"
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

        {loading || tableLoading ? (
          <FinanceLoadingSkeleton rows={6} />
        ) : items.length === 0 ? (
          <FinanceEmptyState message="নির্বাচিত ফিল্টারে কোনো বিক্রয় রেকর্ড পাওয়া যায়নি।" />
        ) : mode === "books" ? (
          <>
            <div className="md:hidden divide-y divide-slate-100 no-print">
              {items.map((b, idx) => (
                <div key={b.id || idx} className="p-4 space-y-1.5 text-xs">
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
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-purple-700 font-semibold">
                      রয়্যালটি ({b.royalty_rate}%): {formatBDT(b.royalty_amount)}
                    </span>
                    <span className="font-black text-emerald-700">{formatBDT(b.revenue)}</span>
                  </div>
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
                    <th className="py-3 px-4 text-right">নিট বিক্রয়</th>
                    <th className="py-3 px-4 text-right">রয়্যালটি (%)</th>
                    <th className="py-3 px-4 text-right">প্ল্যাটফর্ম শেয়ার</th>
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
                      <td className="py-3 px-4 font-black text-emerald-700 text-right">
                        {formatBDT(b.revenue)}
                      </td>
                      <td className="py-3 px-4 text-right text-purple-700 font-semibold">
                        {formatBDT(b.royalty_amount)} ({b.royalty_rate}%)
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-800">
                        {formatBDT(b.platform_net_revenue)}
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
                <div key={c.id || idx} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-slate-900">
                      {(pagination.page - 1) * pagination.page_size + idx + 1}. {c.title}
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px] shrink-0">
                      {c.units_sold} অর্ডার
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-amber-600">ছাড়: -{formatBDT(c.discount_amount)}</span>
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
                    <th className="py-3 px-4">কম্বো প্যাকেজ</th>
                    <th className="py-3 px-4 text-center">বিক্রিত অর্ডার</th>
                    <th className="py-3 px-4 text-right">গ্রস মূল্য</th>
                    <th className="py-3 px-4 text-right">মোট ছাড়</th>
                    <th className="py-3 px-4 text-right">মোট রেভিনিউ</th>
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
                      <td className="py-3 px-4 text-right text-slate-600">{formatBDT(c.gross_amount)}</td>
                      <td className="py-3 px-4 text-right text-amber-600">-{formatBDT(c.discount_amount)}</td>
                      <td className="py-3 px-4 text-right font-black text-emerald-700">{formatBDT(c.revenue)}</td>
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
