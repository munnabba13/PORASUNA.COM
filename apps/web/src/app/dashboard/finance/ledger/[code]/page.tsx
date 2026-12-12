"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  FolderTree,
  GitBranch,
  RefreshCw,
  Scale,
  Users,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  downloadServerCSV,
  downloadServerPdf,
  downloadServerXlsx,
  triggerPrintReport,
} from "@/lib/export-utils";
import { useLanguage } from "@/lib/language-context";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import { FinanceStatusBanner } from "@/components/finance/FinanceSharedUi";
import { LedgerQuickSearch } from "@/components/finance/LedgerQuickSearch";
import {
  LedgerFilterState,
  LedgerStatementSummary,
  LedgerStatementView,
  LedgerTransactionRow,
} from "@/components/finance/LedgerStatementView";

interface AccountDetail {
  id: string;
  code: string;
  name: string;
  account_type: string;
  normal_balance: string;
  account_scope: "GL" | "CONTROL" | "SUB_LEDGER";
  party_category: string;
  description: string;
  is_system: boolean;
  is_active: boolean;
  include_children: boolean;
  parent: { id: string; code: string; name: string } | null;
  ancestors: { code: string; name: string; account_scope: string }[];
  children: { id: string; code: string; name: string; account_scope: string; party_category: string }[];
}

const DEFAULT_SUMMARY: LedgerStatementSummary = {
  normal_balance: "DEBIT",
  opening_balance: "0.00",
  opening_balance_signed: "0.00",
  opening_balance_side: "DR",
  total_debit: "0.00",
  total_credit: "0.00",
  closing_balance: "0.00",
  closing_balance_signed: "0.00",
  closing_balance_side: "DR",
  transaction_count: 0,
  filtered_transaction_count: 0,
  filtered_total_debit: "0.00",
  filtered_total_credit: "0.00",
};

const DEFAULT_FILTERS: LedgerFilterState = {
  datePreset: "all",
  dateFrom: "",
  dateTo: "",
  transactionId: "",
  voucherNumber: "",
  sourceType: "ALL",
  dcSide: "",
};

export default function IndividualAccountLedgerPage() {
  const params = useParams<{ code: string }>();
  const accountCode = decodeURIComponent(String(params?.code || ""));
  const { language } = useLanguage();
  const isEn = language === "en";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "error" | "info" } | null>(null);

  const [includeChildren, setIncludeChildren] = useState<boolean>(true);
  const [filters, setFilters] = useState<LedgerFilterState>(DEFAULT_FILTERS);
  const [page, setPage] = useState<number>(1);

  const [account, setAccount] = useState<AccountDetail | null>(null);
  const [summary, setSummary] = useState<LedgerStatementSummary>(DEFAULT_SUMMARY);
  const [transactions, setTransactions] = useState<LedgerTransactionRow[]>([]);
  const [pagination, setPagination] = useState({ page: 1, page_size: 50, total: 0, total_pages: 1 });

  const buildQueryParams = useCallback(
    (extra?: Record<string, string>) => {
      const q = new URLSearchParams();
      q.set("include_children", includeChildren ? "true" : "false");
      if (filters.datePreset) q.set("date_preset", filters.datePreset);
      if (filters.datePreset === "custom") {
        if (filters.dateFrom) q.set("date_from", filters.dateFrom);
        if (filters.dateTo) q.set("date_to", filters.dateTo);
      }
      if (filters.transactionId.trim()) q.set("transaction_id", filters.transactionId.trim());
      if (filters.voucherNumber.trim()) q.set("voucher_number", filters.voucherNumber.trim());
      if (filters.sourceType && filters.sourceType !== "ALL") q.set("source_type", filters.sourceType);
      if (filters.dcSide) q.set("dc_side", filters.dcSide);
      q.set("page", String(page));
      q.set("page_size", "50");
      if (extra) {
        Object.entries(extra).forEach(([k, v]) => q.set(k, v));
      }
      return q.toString();
    },
    [filters, includeChildren, page]
  );

  const loadAccountLedger = useCallback(async () => {
    if (!accountCode) return;
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryParams();
      const res: any = await apiClient.get(
        `/admin/finance/accounts/${encodeURIComponent(accountCode)}/ledger?${qs}`,
        { cache: "no-store" }
      );
      if (res?.success && res.data) {
        setAccount(res.data.account);
        setSummary(res.data.summary || DEFAULT_SUMMARY);
        setTransactions(res.data.transactions || []);
        if (res.data.pagination) setPagination(res.data.pagination);
      } else {
        setError(res?.error?.message || "অ্যাকাউন্ট লেজার লোড করা যায়নি।");
      }
    } catch (err: any) {
      setError(err?.message || "অ্যাকাউন্ট লেজার লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [accountCode, buildQueryParams]);

  useEffect(() => {
    loadAccountLedger();
  }, [loadAccountLedger]);

  const handleFilterChange = (patch: Partial<LedgerFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const handleExport = async (kind: "csv" | "xlsx" | "pdf") => {
    const qs = buildQueryParams({ export: kind });
    const endpoint = `/admin/finance/accounts/${encodeURIComponent(accountCode)}/ledger?${qs}`;
    try {
      if (kind === "csv") {
        await downloadServerCSV(endpoint, `porasuna-account-ledger-${accountCode}.csv`);
      } else if (kind === "xlsx") {
        await downloadServerXlsx(endpoint, `porasuna-account-ledger-${accountCode}.xlsx`);
      } else {
        await downloadServerPdf(endpoint, `porasuna-account-ledger-${accountCode}.pdf`);
      }
    } catch (err: any) {
      setToast({ message: err?.message || "এক্সপোর্ট সম্পন্ন করা যায়নি।", type: "error" });
    }
  };

  const scopeBadgeColor =
    account?.account_scope === "CONTROL"
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : account?.account_scope === "SUB_LEDGER"
      ? "bg-emerald-50 text-[#075E59] border-emerald-200"
      : "bg-slate-100 text-slate-700 border-slate-200";

  return (
    <div className="pt-2 space-y-5">
      {/* Breadcrumb + Quick Jump Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Link href="/dashboard" className="hover:text-[#075E59]">
            {isEn ? "Dashboard" : "ড্যাশবোর্ড"}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href="/dashboard/finance/ledger" className="hover:text-[#075E59]">
            {isEn ? "Ledger & CoA" : "লেজার ও CoA"}
          </Link>
          {account?.ancestors?.map((anc) => (
            <React.Fragment key={anc.code}>
              <ChevronRight className="w-3.5 h-3.5" />
              <Link
                href={`/dashboard/finance/ledger/${encodeURIComponent(anc.code)}`}
                className="hover:text-[#075E59] font-mono"
              >
                {anc.code} ({anc.name})
              </Link>
            </React.Fragment>
          ))}
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-mono font-bold text-[#075E59]">
            {account ? `${account.code} - ${account.name}` : accountCode}
          </span>
        </nav>

        <LedgerQuickSearch className="w-full md:w-80" />
      </div>

      {/* Account Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#075E59] text-white flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-[#12141F] text-white font-mono text-xs font-bold">
                {account?.code || accountCode}
              </span>
              <h1 className="text-lg sm:text-xl font-black text-slate-900">
                {account?.name || (isEn ? "Account Ledger" : "অ্যাকাউন্ট লেজার")}
              </h1>
              {account && (
                <>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                    {account.account_type}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${scopeBadgeColor}`}>
                    {account.account_scope}
                  </span>
                  {account.party_category && (
                    <Link
                      href={`/dashboard/finance/parties?category=${encodeURIComponent(account.party_category)}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-[#075E59] border border-emerald-200 text-[10px] font-bold hover:bg-emerald-100"
                    >
                      <Users className="w-3 h-3" />
                      <span>{account.party_category}</span>
                    </Link>
                  )}
                </>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {isEn
                ? `Normal Balance: ${account?.normal_balance || "DEBIT"} • Individual transaction statement with chronological running balance`
                : `স্বাভাবিক ধরন: ${account?.normal_balance || "DEBIT"} • তারিখভিত্তিক ও চলমান ব্যালেন্সসহ একক অ্যাকাউন্ট লেজার বিবরণী`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {account && account.children.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setIncludeChildren((v) => !v);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                includeChildren
                  ? "border-[#075E59] bg-emerald-50 text-[#075E59]"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>
                {includeChildren
                  ? isEn ? `Including ${account.children.length} Sub-Accounts` : `${account.children.length}টি চাইল্ড অ্যাকাউন্টসহ`
                  : isEn ? "Direct Account Only" : "শুধুমাত্র মূল অ্যাকাউন্ট"}
              </span>
            </button>
          )}

          <Link
            href="/dashboard/finance/ledger"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isEn ? "Back to CoA" : "চার্ট অফ অ্যাকাউন্টসে ফিরুন"}</span>
          </Link>

          <button
            type="button"
            onClick={loadAccountLedger}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{isEn ? "Refresh" : "রিফ্রেশ"}</span>
          </button>
        </div>
      </div>

      <FinanceStatusBanner
        error={error}
        toast={toast}
        onRetry={loadAccountLedger}
        onDismissToast={() => setToast(null)}
      />

      <div className="no-print">
        <FinanceNavTabs />
      </div>

      <LedgerStatementView
        mode="account"
        loading={loading}
        summary={summary}
        transactions={transactions}
        pagination={pagination}
        filters={filters}
        onFilterChange={handleFilterChange}
        onResetFilters={() => {
          setFilters(DEFAULT_FILTERS);
          setPage(1);
        }}
        onPageChange={(p) => setPage(p)}
        onExportCsv={() => handleExport("csv")}
        onExportXlsx={() => handleExport("xlsx")}
        onExportPdf={() => handleExport("pdf")}
        onPrint={triggerPrintReport}
        extraMetaBar={
          account && (account.parent || account.children.length > 0) ? (
            <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-wrap items-center gap-3 text-xs no-print">
              {account.parent && (
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 font-semibold">
                    {isEn ? "Parent Account:" : "প্যারেন্ট অ্যাকাউন্ট:"}
                  </span>
                  <Link
                    href={`/dashboard/finance/ledger/${encodeURIComponent(account.parent.code)}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-800 hover:text-[#075E59] font-bold"
                  >
                    <GitBranch className="w-3 h-3" />
                    <span className="font-mono">{account.parent.code}</span>
                    <span>- {account.parent.name}</span>
                  </Link>
                </div>
              )}
              {account.children.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-500 font-semibold">
                    {isEn ? "Child Accounts:" : "সাব / চাইল্ড অ্যাকাউন্ট:"}
                  </span>
                  {account.children.map((ch) => (
                    <Link
                      key={ch.code}
                      href={`/dashboard/finance/ledger/${encodeURIComponent(ch.code)}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#075E59] font-bold border border-emerald-200/70"
                    >
                      <span className="font-mono">{ch.code}</span>
                      <span>- {ch.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ) : null
        }
      />
    </div>
  );
}
