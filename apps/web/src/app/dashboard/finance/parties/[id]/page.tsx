"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  Landmark,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  UserCheck,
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

interface PartyDetail {
  id: string;
  party_code: string;
  full_name: string;
  category: string;
  contact_number: string;
  email: string;
  address: string;
  reference_number: string;
  status: "ACTIVE" | "INACTIVE";
  opening_balance: string;
  opening_balance_type: string;
  opening_balance_date: string | null;
  control_account: {
    id: string;
    code: string;
    name: string;
    normal_balance: string;
  } | null;
  notes: string;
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

export default function IndividualPartyLedgerPage() {
  const params = useParams<{ id: string }>();
  const partyKey = decodeURIComponent(String(params?.id || ""));
  const { language } = useLanguage();
  const isEn = language === "en";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "error" | "info" } | null>(null);

  const [filters, setFilters] = useState<LedgerFilterState>(DEFAULT_FILTERS);
  const [page, setPage] = useState<number>(1);

  const [party, setParty] = useState<PartyDetail | null>(null);
  const [summary, setSummary] = useState<LedgerStatementSummary>(DEFAULT_SUMMARY);
  const [transactions, setTransactions] = useState<LedgerTransactionRow[]>([]);
  const [pagination, setPagination] = useState({ page: 1, page_size: 50, total: 0, total_pages: 1 });

  const buildQueryParams = useCallback(
    (extra?: Record<string, string>) => {
      const q = new URLSearchParams();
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
    [filters, page]
  );

  const loadPartyLedger = useCallback(async () => {
    if (!partyKey) return;
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryParams();
      const res: any = await apiClient.get(
        `/admin/finance/parties/${encodeURIComponent(partyKey)}/ledger?${qs}`,
        { cache: "no-store" }
      );
      if (res?.success && res.data) {
        setParty(res.data.party);
        setSummary(res.data.summary || DEFAULT_SUMMARY);
        setTransactions(res.data.transactions || []);
        if (res.data.pagination) setPagination(res.data.pagination);
      } else {
        setError(res?.error?.message || "পার্টি লেজার লোড করা যায়নি।");
      }
    } catch (err: any) {
      setError(err?.message || "পার্টি লেজার লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams, partyKey]);

  useEffect(() => {
    loadPartyLedger();
  }, [loadPartyLedger]);

  const handleFilterChange = (patch: Partial<LedgerFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const handleExport = async (kind: "csv" | "xlsx" | "pdf") => {
    const code = party?.party_code || partyKey;
    const qs = buildQueryParams({ export: kind });
    const endpoint = `/admin/finance/parties/${encodeURIComponent(partyKey)}/ledger?${qs}`;
    try {
      if (kind === "csv") {
        await downloadServerCSV(endpoint, `porasuna-party-ledger-${code}.csv`);
      } else if (kind === "xlsx") {
        await downloadServerXlsx(endpoint, `porasuna-party-ledger-${code}.xlsx`);
      } else {
        await downloadServerPdf(endpoint, `porasuna-party-ledger-${code}.pdf`);
      }
    } catch (err: any) {
      setToast({ message: err?.message || "এক্সপোর্ট ব্যর্থ হয়েছে।", type: "error" });
    }
  };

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
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href="/dashboard/finance/parties" className="hover:text-[#075E59]">
            {isEn ? "Party Sub-Ledgers" : "পার্টি সাব-লেজার"}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-mono font-bold text-[#075E59]">
            {party ? `${party.party_code} - ${party.full_name}` : partyKey}
          </span>
        </nav>

        <LedgerQuickSearch className="w-full md:w-80" />
      </div>

      {/* Party Profile Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#075E59] text-white flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-[#12141F] text-white font-mono text-xs font-bold">
                {party?.party_code || partyKey}
              </span>
              <h1 className="text-lg sm:text-xl font-black text-slate-900">
                {party?.full_name || (isEn ? "Party Sub-Ledger" : "পার্টি সাব-লেজার")}
              </h1>
              {party && (
                <>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#075E59] border border-emerald-200 text-[10px] font-bold">
                    {party.category}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      party.status === "ACTIVE" ? "bg-slate-100 text-slate-700" : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {party.status}
                  </span>
                </>
              )}
            </div>

            {party && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                {party.contact_number && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3 h-3 text-slate-400" />
                    {party.contact_number}
                  </span>
                )}
                {party.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3 h-3 text-slate-400" />
                    {party.email}
                  </span>
                )}
                {party.reference_number && (
                  <span className="font-mono text-[11px]">Ref: {party.reference_number}</span>
                )}
                {party.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-slate-400" />
                    {party.address}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {party?.control_account && (
            <Link
              href={`/dashboard/finance/ledger/${encodeURIComponent(party.control_account.code)}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-[#075E59] text-xs font-bold hover:bg-emerald-100"
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>
                {party.control_account.code} — {party.control_account.name}
              </span>
            </Link>
          )}
          <Link
            href="/dashboard/finance/parties"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isEn ? "All Parties" : "সকল পার্টি"}</span>
          </Link>
          <button
            type="button"
            onClick={loadPartyLedger}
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
        onRetry={loadPartyLedger}
        onDismissToast={() => setToast(null)}
      />

      <div className="no-print">
        <FinanceNavTabs />
      </div>

      <LedgerStatementView
        mode="party"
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
      />
    </div>
  );
}
