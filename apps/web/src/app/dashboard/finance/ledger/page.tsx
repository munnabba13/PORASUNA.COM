"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseZap,
  Edit3,
  ExternalLink,
  FolderTree,
  GitBranch,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import { downloadServerCSV } from "@/lib/export-utils";
import { useLanguage } from "@/lib/language-context";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import {
  FinanceEmptyState,
  FinanceLoadingSkeleton,
  FinancePaginationBar,
  FinancePrintFooter,
  FinanceStatusBanner,
} from "@/components/finance/FinanceSharedUi";
import { LedgerQuickSearch } from "@/components/finance/LedgerQuickSearch";

interface AccountBalanceRow {
  id?: string;
  code: string;
  name: string;
  account_type: string;
  normal_balance: string;
  account_scope?: "GL" | "CONTROL" | "SUB_LEDGER";
  party_category?: string;
  parent_code?: string | null;
  parent_name?: string | null;
  children_count?: number;
  total_debit: string;
  total_credit: string;
  net_balance: string;
  rolled_up_debit?: string;
  rolled_up_credit?: string;
  rolled_up_net_balance?: string;
}

interface PeriodRow {
  id: string;
  period_key: string;
  start_date: string;
  end_date: string;
  status: "OPEN" | "CLOSED" | "LOCKED";
  entries_count: number;
  notes: string;
  closed_at: string | null;
  closed_by: string | null;
}

interface JournalEntryRow {
  id: string;
  entry_number: string;
  entry_date: string;
  period_key: string;
  period_status: string;
  source_type: string;
  source_id: string;
  order_number: string | null;
  description: string;
  is_adjusting: boolean;
  total_debit: string;
  total_credit: string;
  posted_by: string;
  lines: {
    account_code: string;
    account_name: string;
    debit: string;
    credit: string;
    memo: string;
    party_id?: string | null;
    party_code?: string | null;
    party_name?: string | null;
  }[];
}

interface PartyOptionRow {
  id: string;
  party_code: string;
  full_name: string;
  category: string;
}

interface ControlReconciliationRow {
  control_account_code: string;
  control_account_name: string;
  account_type: string;
  party_category: string;
  child_account_codes: string[];
  party_count: number;
  gl_debit: string;
  gl_credit: string;
  gl_balance: string;
  gl_balance_side: string;
  subledger_debit: string;
  subledger_credit: string;
  subledger_balance: string;
  subledger_balance_side: string;
  unallocated_variance: string;
  is_reconciled: boolean;
}

export default function FinanceLedgerPage() {
  const { language } = useLanguage();
  const isEn = language === "en";

  const [activeTab, setActiveTab] = useState<
    "trial-balance" | "reconciliation" | "journal" | "periods" | "risk-gateways"
  >("trial-balance");
  const [coaTreeMode, setCoaTreeMode] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "error" | "info" } | null>(null);

  const [periodFilter, setPeriodFilter] = useState<string>("");
  const [coaSearch, setCoaSearch] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  const [trialBalance, setTrialBalance] = useState<{
    accounts: AccountBalanceRow[];
    grand_total_debit: string;
    grand_total_credit: string;
    is_balanced: boolean;
  }>({
    accounts: [],
    grand_total_debit: "0.00",
    grand_total_credit: "0.00",
    is_balanced: true,
  });
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [journals, setJournals] = useState<JournalEntryRow[]>([]);
  const [journalPagination, setJournalPagination] = useState({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });
  const [subReconciliation, setSubReconciliation] = useState<{
    all_reconciled: boolean;
    controls: ControlReconciliationRow[];
  }>({ all_reconciled: true, controls: [] });
  const [partyOptions, setPartyOptions] = useState<PartyOptionRow[]>([]);
  const [riskAlerts, setRiskAlerts] = useState<any[]>([]);
  const [gatewayCaps, setGatewayCaps] = useState<any[]>([]);
  const [fxRates, setFxRates] = useState<Record<string, string>>({ BDT: "1.000000" });

  const [closeModalPeriod, setCloseModalPeriod] = useState<PeriodRow | null>(null);
  const [closeTargetStatus, setCloseTargetStatus] = useState<"CLOSED" | "LOCKED">("CLOSED");
  const [closeNotes, setCloseNotes] = useState("");

  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjDate, setAdjDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [adjDesc, setAdjDesc] = useState("");
  const [adjDebitAcc, setAdjDebitAcc] = useState("5100");
  const [adjDebitParty, setAdjDebitParty] = useState("");
  const [adjCreditAcc, setAdjCreditAcc] = useState("1030");
  const [adjCreditParty, setAdjCreditParty] = useState("");
  const [adjAmount, setAdjAmount] = useState("");

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountBalanceRow | null>(null);
  const [accForm, setAccForm] = useState({
    code: "",
    name: "",
    account_type: "LIABILITY",
    normal_balance: "CREDIT",
    account_scope: "SUB_LEDGER",
    party_category: "",
    parent_code: "",
    description: "",
  });

  const showToast = useCallback((message: string, type: "error" | "info" = "info") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const loadLedgerData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tbParams = periodFilter ? `?period_key=${encodeURIComponent(periodFilter)}` : "";
      const jParams = new URLSearchParams();
      if (periodFilter) jParams.set("period_key", periodFilter);
      if (sourceFilter && sourceFilter !== "ALL") jParams.set("source_type", sourceFilter);
      if (search.trim()) jParams.set("search", search.trim());
      jParams.set("page", String(page));
      jParams.set("page_size", "25");

      const [tbRes, pRes, jRes, recRes, partyRes, rRes, gRes, fxRes]: any[] = await Promise.all([
        apiClient.get(`/admin/finance/trial-balance${tbParams}`, { cache: "no-store" }),
        apiClient.get("/admin/finance/periods", { cache: "no-store" }),
        apiClient.get(`/admin/finance/journal?${jParams.toString()}`, { cache: "no-store" }),
        apiClient.get("/admin/finance/subledger-reconciliation", { cache: "no-store" }).catch(() => null),
        apiClient.get("/admin/finance/parties?page_size=200", { cache: "no-store" }).catch(() => null),
        apiClient.get("/admin/finance/risk-alerts?page_size=25", { cache: "no-store" }).catch(() => null),
        apiClient.get("/admin/gateways/capabilities", { cache: "no-store" }).catch(() => null),
        apiClient.get("/admin/finance/currency-rates", { cache: "no-store" }).catch(() => null),
      ]);

      if (tbRes?.success && tbRes.data) setTrialBalance(tbRes.data);
      if (pRes?.success && pRes.data) setPeriods(pRes.data.periods || []);
      if (jRes?.success && jRes.data) {
        setJournals(jRes.data.items || []);
        if (jRes.data.pagination) setJournalPagination(jRes.data.pagination);
      }
      if (recRes?.success && recRes.data) setSubReconciliation(recRes.data);
      if (partyRes?.success && partyRes.data) setPartyOptions(partyRes.data.items || []);
      if (rRes?.success && rRes.data) setRiskAlerts(rRes.data.items || []);
      if (gRes?.success && gRes.data) setGatewayCaps(gRes.data.gateways || []);
      if (fxRes?.success && fxRes.data) setFxRates(fxRes.data.rates || { BDT: "1.000000" });
    } catch (err: any) {
      setError(err?.message || "ডাবল-এন্ট্রি জেনারেল লেজার লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [page, periodFilter, search, sourceFilter]);

  useEffect(() => {
    loadLedgerData();
  }, [loadLedgerData]);

  // Hierarchical / Filtered Trial Balance ordering
  const displayedAccounts = useMemo(() => {
    const q = coaSearch.trim().toLowerCase();
    const list = trialBalance.accounts || [];
    if (q) {
      return list
        .filter(
          (a) =>
            a.code.toLowerCase().includes(q) ||
            a.name.toLowerCase().includes(q) ||
            (a.party_category || "").toLowerCase().includes(q)
        )
        .map((a) => ({ account: a, depth: 0 }));
    }
    if (!coaTreeMode) {
      return list.map((a) => ({ account: a, depth: 0 }));
    }
    const byParent: Record<string, AccountBalanceRow[]> = {};
    const codeSet = new Set(list.map((a) => a.code));
    const roots: AccountBalanceRow[] = [];
    for (const acc of list) {
      if (acc.parent_code && codeSet.has(acc.parent_code)) {
        if (!byParent[acc.parent_code]) byParent[acc.parent_code] = [];
        byParent[acc.parent_code].push(acc);
      } else {
        roots.push(acc);
      }
    }
    const ordered: { account: AccountBalanceRow; depth: number }[] = [];
    const seen = new Set<string>();
    const visit = (acc: AccountBalanceRow, depth: number) => {
      if (seen.has(acc.code)) return;
      seen.add(acc.code);
      ordered.push({ account: acc, depth });
      const children = byParent[acc.code] || [];
      for (const child of children) {
        visit(child, depth + 1);
      }
    };
    for (const r of roots) visit(r, 0);
    return ordered;
  }, [coaSearch, coaTreeMode, trialBalance.accounts]);

  const selectedDebitAccObj = useMemo(
    () => trialBalance.accounts.find((a) => a.code === adjDebitAcc),
    [adjDebitAcc, trialBalance.accounts]
  );
  const selectedCreditAccObj = useMemo(
    () => trialBalance.accounts.find((a) => a.code === adjCreditAcc),
    [adjCreditAcc, trialBalance.accounts]
  );

  const debitNeedsParty = Boolean(
    selectedDebitAccObj &&
      (selectedDebitAccObj.account_scope === "CONTROL" || selectedDebitAccObj.account_scope === "SUB_LEDGER") &&
      selectedDebitAccObj.party_category
  );
  const creditNeedsParty = Boolean(
    selectedCreditAccObj &&
      (selectedCreditAccObj.account_scope === "CONTROL" || selectedCreditAccObj.account_scope === "SUB_LEDGER") &&
      selectedCreditAccObj.party_category
  );

  const handleBackfill = async () => {
    setBusyAction("backfill");
    try {
      const res: any = await apiClient.post("/admin/finance/ledger/backfill", {});
      if (res?.success && res.data) {
        const d = res.data;
        showToast(
          isEn
            ? `Backfill complete: Orders ${d.orders_posted}, Refunds ${d.refunds_posted}, Parties synced ${d.parties_synced || 0}, Sub-ledger entries ${d.subledger_entries_added || 0}.`
            : `ব্যাকফিল সম্পন্ন: অর্ডার ${d.orders_posted}, রিফান্ড ${d.refunds_posted}, পার্টি সিঙ্ক ${d.parties_synced || 0}টি।`
        );
        await loadLedgerData();
      } else {
        showToast("লেজার ব্যাকফিল ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "লেজার ব্যাকফিল ব্যর্থ হয়েছে।", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleClosePeriodSubmit = async () => {
    if (!closeModalPeriod) return;
    setBusyAction(`close_${closeModalPeriod.period_key}`);
    try {
      const res: any = await apiClient.post(
        `/admin/finance/periods/${encodeURIComponent(closeModalPeriod.period_key)}/close`,
        { target_status: closeTargetStatus, notes: closeNotes }
      );
      if (res?.success) {
        showToast(`পিরিয়ড ${closeModalPeriod.period_key} সফলভাবে ${closeTargetStatus} করা হয়েছে।`);
        setCloseModalPeriod(null);
        setCloseNotes("");
        await loadLedgerData();
      } else {
        showToast(res?.error?.message || "পিরিয়ড ক্লোজ ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "পিরিয়ড ক্লোজ ব্যর্থ হয়েছে।", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(adjAmount);
    if (!amt || amt <= 0 || !adjDesc.trim()) {
      showToast("সঠিক পরিমাণ এবং সমন্বয়ের বিবরণ লিখুন।", "error");
      return;
    }
    if (debitNeedsParty && !adjDebitParty) {
      showToast("ডেবিট কন্ট্রোল/সাব-লেজার অ্যাকাউন্টের জন্য পার্টি নির্বাচন করুন।", "error");
      return;
    }
    if (creditNeedsParty && !adjCreditParty) {
      showToast("ক্রেডিট কন্ট্রোল/সাব-লেজার অ্যাকাউন্টের জন্য পার্টি নির্বাচন করুন।", "error");
      return;
    }
    setBusyAction("adjust");
    try {
      const res: any = await apiClient.post("/admin/finance/journal/adjust", {
        entry_date: adjDate,
        description: adjDesc.trim(),
        allow_closed_adjustment: true,
        lines: [
          {
            account_code: adjDebitAcc,
            debit: amt,
            credit: 0,
            memo: adjDesc.trim(),
            party_id: adjDebitParty || null,
          },
          {
            account_code: adjCreditAcc,
            debit: 0,
            credit: amt,
            memo: adjDesc.trim(),
            party_id: adjCreditParty || null,
          },
        ],
      });
      if (res?.success) {
        showToast(`অ্যাডজাস্টিং জার্নাল ${res.data?.entry_number || ""} পোস্ট করা হয়েছে।`);
        setShowAdjustModal(false);
        setAdjDesc("");
        setAdjAmount("");
        setAdjDebitParty("");
        setAdjCreditParty("");
        await loadLedgerData();
      } else {
        showToast(res?.error?.message || "জার্নাল পোস্ট করা যায়নি।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "জার্নাল পোস্ট করা যায়নি।", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const openCreateAccountModal = () => {
    setEditingAccount(null);
    setAccForm({
      code: "",
      name: "",
      account_type: "LIABILITY",
      normal_balance: "CREDIT",
      account_scope: "SUB_LEDGER",
      party_category: "",
      parent_code: "",
      description: "",
    });
    setShowAccountModal(true);
  };

  const openEditAccountModal = (acc: AccountBalanceRow) => {
    setEditingAccount(acc);
    setAccForm({
      code: acc.code,
      name: acc.name,
      account_type: acc.account_type,
      normal_balance: acc.normal_balance,
      account_scope: acc.account_scope || "GL",
      party_category: acc.party_category || "",
      parent_code: acc.parent_code || "",
      description: "",
    });
    setShowAccountModal(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accForm.name.trim() || (!editingAccount && !accForm.code.trim())) {
      showToast("অ্যাকাউন্ট কোড এবং নাম আবশ্যক।", "error");
      return;
    }
    setBusyAction("save_account");
    try {
      let res: any;
      if (editingAccount) {
        res = await apiClient.patch(`/admin/finance/accounts/${encodeURIComponent(editingAccount.code)}`, {
          name: accForm.name.trim(),
          parent_code: accForm.parent_code || null,
          clear_parent: !accForm.parent_code,
          account_scope: accForm.account_scope,
          party_category: accForm.party_category,
          description: accForm.description.trim(),
        });
      } else {
        res = await apiClient.post("/admin/finance/accounts", {
          code: accForm.code.trim(),
          name: accForm.name.trim(),
          account_type: accForm.account_type,
          normal_balance: accForm.normal_balance,
          account_scope: accForm.account_scope,
          party_category: accForm.party_category,
          parent_code: accForm.parent_code || null,
          description: accForm.description.trim(),
        });
      }
      if (res?.success) {
        showToast(editingAccount ? "অ্যাকাউন্ট আপডেট হয়েছে।" : "নতুন অ্যাকাউন্ট তৈরি হয়েছে।");
        setShowAccountModal(false);
        await loadLedgerData();
      } else {
        showToast(res?.error?.message || "অ্যাকাউন্ট সংরক্ষণ ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "অ্যাকাউন্ট সংরক্ষণ ব্যর্থ হয়েছে।", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportJournalCsv = async () => {
    const q = new URLSearchParams({ export: "csv" });
    if (periodFilter) q.set("period_key", periodFilter);
    if (sourceFilter && sourceFilter !== "ALL") q.set("source_type", sourceFilter);
    if (search.trim()) q.set("search", search.trim());
    try {
      await downloadServerCSV(`/admin/finance/journal?${q.toString()}`, `porasuna_ledger_${periodFilter || "all"}.csv`);
    } catch (err: any) {
      showToast(err?.message || "CSV এক্সপোর্ট ব্যর্থ হয়েছে।", "error");
    }
  };

  return (
    <div className="pt-2 space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#075E59] text-white flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-slate-900">
              {isEn
                ? "Double-Entry General Ledger, Chart of Accounts & Sub-Ledgers"
                : "ডাবল-এন্ট্রি জেনারেল লেজার, চার্ট অফ অ্যাকাউন্টস ও সাব-লেজার"}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEn
                ? "Click any account or party for transaction-level ledgers, hierarchy management, and GL control reconciliation"
                : "যেকোনো অ্যাকাউন্ট বা পার্টিতে ক্লিক করে একক লেনদেন লেজার, প্যারেন্ট-চাইল্ড বিন্যাস এবং পিরিয়ড ক্লোজিং দেখুন"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <LedgerQuickSearch className="w-full sm:w-64" />

          <select
            value={periodFilter}
            onChange={(e) => {
              setPeriodFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white"
          >
            <option value="">{isEn ? "All Time" : "সকল পিরিয়ড (All Time)"}</option>
            {periods.map((p) => (
              <option key={p.period_key} value={p.period_key}>
                {p.period_key} ({p.status})
              </option>
            ))}
          </select>

          <Link
            href="/dashboard/finance/parties"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#075E59]/30 bg-emerald-50 text-[#075E59] hover:bg-emerald-100 text-xs font-bold"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{isEn ? "Party Sub-Ledgers" : "পার্টি সাব-লেজার"}</span>
          </Link>

          <button
            type="button"
            onClick={() => setShowAdjustModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isEn ? "Adjusting Entry" : "অ্যাডজাস্টিং এন্ট্রি"}</span>
          </button>

          <button
            type="button"
            onClick={handleBackfill}
            disabled={busyAction === "backfill"}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#075E59] hover:bg-[#054a46] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <DatabaseZap className="w-3.5 h-3.5" />
            <span>
              {busyAction === "backfill"
                ? isEn ? "Backfilling..." : "ব্যাকফিল চলছে..."
                : isEn ? "Sync & Backfill" : "ইতিহাস ব্যাকফিল"}
            </span>
          </button>

          <button
            type="button"
            onClick={loadLedgerData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{isEn ? "Refresh" : "রিফ্রেশ"}</span>
          </button>
        </div>
      </div>

      <FinanceStatusBanner error={error} toast={toast} onRetry={loadLedgerData} onDismissToast={() => setToast(null)} />

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="no-print">
          <FinanceNavTabs />
        </div>

        <div className="border-b border-slate-200 px-5 pt-3 flex flex-wrap gap-2 bg-slate-50/70">
          {[
            {
              id: "trial-balance",
              label: isEn
                ? "Trial Balance & Chart of Accounts"
                : "ট্রায়াল ব্যালেন্স ও চার্ট অফ অ্যাকাউন্টস",
            },
            {
              id: "reconciliation",
              label: isEn
                ? `Control Reconciliation (${subReconciliation.controls.length})`
                : `কন্ট্রোল ও পার্টি রিকনসিলিয়েশন (${subReconciliation.controls.length})`,
            },
            {
              id: "journal",
              label: isEn ? `Journal Ledger (${journalPagination.total})` : `জার্নাল লেজার (${journalPagination.total})`,
            },
            {
              id: "periods",
              label: isEn ? `Period Closing (${periods.length})` : `ফাইন্যান্সিয়াল পিরিয়ড ক্লোজিং (${periods.length})`,
            },
            {
              id: "risk-gateways",
              label: isEn ? `Risk, Gateways & FX (${riskAlerts.length})` : `ফ্রড রিস্ক, গেটওয়ে ও FX (${riskAlerts.length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-2 text-xs font-bold rounded-t-xl border-b-2 cursor-pointer transition ${
                activeTab === tab.id
                  ? "border-[#075E59] bg-white text-[#075E59]"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <FinanceLoadingSkeleton rows={6} />
        ) : (
          <div className="p-5 space-y-5">
            {activeTab === "trial-balance" && (
              <>
                <div
                  className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                    trialBalance.is_balanced
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-rose-50 border-rose-200 text-rose-900"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    {trialBalance.is_balanced ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                    )}
                    <span>
                      {trialBalance.is_balanced
                        ? isEn
                          ? "Trial Balance Fully Balanced (Total Debit == Total Credit)"
                          : "ট্রায়াল ব্যালেন্স সম্পূর্ণ ভারসাম্যপূর্ণ (Total Debit == Total Credit)"
                        : isEn
                        ? "Warning: Trial Balance Debit-Credit mismatch detected!"
                        : "সতর্কতা: ট্রায়াল ব্যালেন্সে ডেবিট-ক্রেডিট অমিল রয়েছে!"}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono font-black">
                    <span>{isEn ? "Total Debit:" : "মোট ডেবিট:"} {formatBDT(trialBalance.grand_total_debit)}</span>
                    <span>{isEn ? "Total Credit:" : "মোট ক্রেডিট:"} {formatBDT(trialBalance.grand_total_credit)}</span>
                  </div>
                </div>

                {/* CoA Search + Tree Toggle + Add Child Account */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 no-print">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-64">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={coaSearch}
                        onChange={(e) => setCoaSearch(e.target.value)}
                        placeholder={isEn ? "Filter CoA by code or name..." : "কোড বা অ্যাকাউন্ট নাম খুঁজুন..."}
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setCoaTreeMode((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        coaTreeMode
                          ? "border-[#075E59] bg-emerald-50 text-[#075E59]"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      <FolderTree className="w-3.5 h-3.5" />
                      <span>{coaTreeMode ? (isEn ? "Hierarchy View" : "হায়ারার্কি ভিউ") : (isEn ? "Flat View" : "ফ্ল্যাট ভিউ")}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={openCreateAccountModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#075E59] hover:bg-[#054a46] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? "Add Account / Child" : "নতুন / চাইল্ড অ্যাকাউন্ট"}</span>
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs border-collapse min-w-[780px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[10px] uppercase">
                        <th className="py-3 px-4">{isEn ? "Code" : "কোড"}</th>
                        <th className="py-3 px-4">{isEn ? "Account Name & Classification" : "অ্যাকাউন্ট নাম ও শ্রেণিবিন্যাস"}</th>
                        <th className="py-3 px-4">{isEn ? "Type / Scope" : "ধরন / স্কোপ"}</th>
                        <th className="py-3 px-4 text-right">{isEn ? "Debit (Dr)" : "ডেবিট (Dr)"}</th>
                        <th className="py-3 px-4 text-right">{isEn ? "Credit (Cr)" : "ক্রেডিট (Cr)"}</th>
                        <th className="py-3 px-4 text-right">{isEn ? "Net Balance" : "নিট ব্যালেন্স"}</th>
                        <th className="py-3 px-3 text-center no-print">{isEn ? "Manage" : "পরিচালনা"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedAccounts.map(({ account: acc, depth }) => {
                        const hasChildren = (acc.children_count || 0) > 0;
                        const scopeColor =
                          acc.account_scope === "CONTROL"
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : acc.account_scope === "SUB_LEDGER"
                            ? "bg-emerald-50 text-[#075E59] border border-emerald-200"
                            : "bg-slate-100 text-slate-600";
                        return (
                          <tr key={acc.code} className="hover:bg-emerald-50/30 transition-colors group">
                            <td className="py-2.5 px-4 font-mono font-bold text-[#075E59]">
                              <Link
                                href={`/dashboard/finance/ledger/${encodeURIComponent(acc.code)}`}
                                className="inline-flex items-center gap-1 hover:underline"
                              >
                                <span>{acc.code}</span>
                                <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                              </Link>
                            </td>
                            <td className="py-2.5 px-4">
                              <div
                                className="flex items-center gap-1.5"
                                style={{ paddingLeft: `${depth * 20}px` }}
                              >
                                {depth > 0 && <GitBranch className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                                <Link
                                  href={`/dashboard/finance/ledger/${encodeURIComponent(acc.code)}`}
                                  className="font-semibold text-slate-800 hover:text-[#075E59] hover:underline"
                                >
                                  {acc.name}
                                </Link>
                                {acc.party_category && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold">
                                    {acc.party_category}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 mr-1">
                                {acc.account_type}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${scopeColor}`}>
                                {acc.account_scope || "GL"}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono">{formatBDT(acc.total_debit)}</td>
                            <td className="py-2.5 px-4 text-right font-mono">{formatBDT(acc.total_credit)}</td>
                            <td className="py-2.5 px-4 text-right font-mono font-black text-slate-900">
                              <div>{formatBDT(acc.net_balance)}</div>
                              {hasChildren && acc.rolled_up_net_balance !== acc.net_balance && (
                                <div className="text-[10px] font-semibold text-[#075E59]">
                                  {isEn ? "Tree:" : "মোট গ্রুপ:"} {formatBDT(acc.rolled_up_net_balance || "0.00")}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center no-print">
                              <button
                                type="button"
                                onClick={() => openEditAccountModal(acc)}
                                title={isEn ? "Edit Account / Hierarchy" : "অ্যাকাউন্ট / প্যারেন্ট সম্পাদনা"}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {activeTab === "reconciliation" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div
                    className={`rounded-xl border px-4 py-3 flex items-center gap-2 text-xs font-bold ${
                      subReconciliation.all_reconciled
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : "bg-amber-50 border-amber-200 text-amber-900"
                    }`}
                  >
                    {subReconciliation.all_reconciled ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                    )}
                    <span>
                      {subReconciliation.all_reconciled
                        ? isEn
                          ? "Every Control Account reconciles with its individual Party Sub-Ledgers (0.00 variance)."
                          : "সকল কন্ট্রোল অ্যাকাউন্ট পার্টি সাব-লেজারের সাথে ১০০% মিলে আছে।"
                        : isEn
                        ? "Control vs Party Sub-Ledger variance detected."
                        : "কন্ট্রোল অ্যাকাউন্ট বনাম পার্টি সাব-লেজার পার্থক্য শনাক্ত হয়েছে।"}
                    </span>
                  </div>

                  <Link
                    href="/dashboard/finance/parties"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#075E59] hover:bg-[#054a46] text-white text-xs font-bold"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{isEn ? "Open Party Sub-Ledgers" : "পার্টি সাব-লেজার ডিরেক্টরি খুলুন"}</span>
                  </Link>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs border-collapse min-w-[780px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[10px] uppercase">
                        <th className="py-3 px-4">{isEn ? "Control Account" : "কন্ট্রোল অ্যাকাউন্ট"}</th>
                        <th className="py-3 px-4">{isEn ? "Party Category" : "পার্টি ক্যাটাগরি"}</th>
                        <th className="py-3 px-4 text-right">{isEn ? "Parties" : "পার্টি সংখ্যা"}</th>
                        <th className="py-3 px-4 text-right">{isEn ? "GL Control Balance" : "GL কন্ট্রোল ব্যালেন্স"}</th>
                        <th className="py-3 px-4 text-right">{isEn ? "Party Sub-Ledger Sum" : "পার্টি সাব-লেজার যোগফল"}</th>
                        <th className="py-3 px-4 text-right">{isEn ? "Variance" : "অমিল / পার্থক্য"}</th>
                        <th className="py-3 px-4 text-center">{isEn ? "Status" : "স্ট্যাটাস"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {subReconciliation.controls.map((c) => (
                        <tr key={c.control_account_code} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <Link
                              href={`/dashboard/finance/ledger/${encodeURIComponent(c.control_account_code)}`}
                              className="font-mono font-bold text-[#075E59] hover:underline"
                            >
                              {c.control_account_code} — {c.control_account_name}
                            </Link>
                            {c.child_account_codes.length > 0 && (
                              <div className="text-[10px] text-slate-400 font-mono">
                                Children: {c.child_account_codes.join(", ")}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <Link
                              href={`/dashboard/finance/parties?category=${encodeURIComponent(c.party_category || "ALL")}`}
                              className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#075E59] text-[10px] font-bold hover:bg-emerald-100"
                            >
                              {c.party_category || "GENERAL"}
                            </Link>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold">{c.party_count}</td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                            {formatBDT(c.gl_balance)} <span className="text-[10px]">{c.gl_balance_side}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-[#075E59]">
                            {formatBDT(c.subledger_balance)} <span className="text-[10px]">{c.subledger_balance_side}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold">
                            {formatBDT(c.unallocated_variance)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                c.is_reconciled
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {c.is_reconciled ? "RECONCILED" : "VARIANCE"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === "journal" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => {
                          setSearch(e.target.value);
                          setPage(1);
                        }}
                        placeholder="জার্নাল নং বা অর্ডার নম্বর..."
                        className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <select
                      value={sourceFilter}
                      onChange={(e) => {
                        setSourceFilter(e.target.value);
                        setPage(1);
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="ALL">সকল উৎস</option>
                      <option value="ORDER_SETTLED">অর্ডার সেটেলমেন্ট</option>
                      <option value="REFUND_ISSUED">রিফান্ড</option>
                      <option value="COMMISSION_APPROVED">কমিশন অ্যাক্রুয়াল</option>
                      <option value="COMMISSION_CLAWBACK">কমিশন ক্ল-ব্যাক</option>
                      <option value="PARTNER_PAYOUT_PAID">পার্টনার পেআউট</option>
                      <option value="PARTY_OPENING">পার্টি প্রারম্ভিক ব্যালেন্স</option>
                      <option value="ADJUSTMENT">ম্যানুয়াল অ্যাডজাস্টমেন্ট</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportJournalCsv}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    CSV এক্সপোর্ট
                  </button>
                </div>

                {journals.length === 0 ? (
                  <FinanceEmptyState message="কোনো জার্নাল এন্ট্রি পাওয়া যায়নি।" />
                ) : (
                  <div className="space-y-3">
                    {journals.map((je) => (
                      <div key={je.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-black text-slate-900">{je.entry_number}</span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                              {je.source_type}
                            </span>
                            {je.is_adjusting && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                                ADJUSTING
                              </span>
                            )}
                            <span className="text-slate-500">{je.entry_date} • পিরিয়ড {je.period_key}</span>
                          </div>
                          <div className="font-mono font-bold text-emerald-700">
                            Dr {formatBDT(je.total_debit)} = Cr {formatBDT(je.total_credit)}
                          </div>
                        </div>
                        <p className="text-xs text-slate-700">{je.description}</p>
                        <div className="bg-slate-50 rounded-lg p-2.5 space-y-1 text-[11px] font-mono">
                          {je.lines.map((ln, idx) => (
                            <div key={idx} className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/dashboard/finance/ledger/${encodeURIComponent(ln.account_code)}`}
                                  className="text-slate-800 hover:text-[#075E59] hover:underline"
                                >
                                  {ln.account_code} — {ln.account_name}
                                </Link>
                                {ln.party_code && (
                                  <Link
                                    href={`/dashboard/finance/parties/${encodeURIComponent(ln.party_code)}`}
                                    className="px-1.5 py-0.5 rounded bg-emerald-50 text-[#075E59] font-sans font-bold text-[10px] hover:bg-emerald-100"
                                  >
                                    {ln.party_code} ({ln.party_name})
                                  </Link>
                                )}
                              </div>
                              <span className="shrink-0">
                                {parseFloat(ln.debit) > 0
                                  ? `Dr ${formatBDT(ln.debit)}`
                                  : `Cr ${formatBDT(ln.credit)}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <FinancePaginationBar pagination={journalPagination} onPageChange={setPage} />
              </div>
            )}

            {activeTab === "periods" && (
              <div className="space-y-3">
                {periods.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-sm text-slate-900">{p.period_key}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            p.status === "OPEN"
                              ? "bg-emerald-100 text-emerald-800"
                              : p.status === "CLOSED"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <div className="text-slate-500 mt-1">
                        {p.start_date} থেকে {p.end_date} • মোট জার্নাল এন্ট্রি: {p.entries_count}টি
                      </div>
                    </div>

                    {p.status !== "LOCKED" && (
                      <div className="flex items-center gap-2">
                        {p.status === "OPEN" && (
                          <button
                            type="button"
                            onClick={() => {
                              setCloseModalPeriod(p);
                              setCloseTargetStatus("CLOSED");
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Close Period</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCloseModalPeriod(p);
                            setCloseTargetStatus("LOCKED");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Lock Forever</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeTab === "risk-gateways" && (
              <div className="space-y-6 text-xs">
                <div className="space-y-2">
                  <h3 className="font-black text-sm text-slate-900">প্লাগেবল পেমেন্ট গেটওয়ে রেজিস্ট্রি ও সক্ষমতা</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {gatewayCaps.map((gw: any) => (
                      <div key={gw.gateway_code} className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">{gw.display_name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              gw.configured ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {gw.configured ? "CONFIGURED" : "UNCONFIGURED"}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          code: {gw.gateway_code} • currencies: {(gw.capabilities?.supported_currencies || []).join(", ")}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="font-black text-sm text-slate-900">মাল্টি-কারেন্সি FX রেট (Base: BDT)</h3>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(fxRates).map(([cur, rate]) => (
                      <div key={cur} className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold">
                        1 {cur} = {rate} BDT
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="font-black text-sm text-slate-900">অটোমেটেড ফ্রড ও ভেলোসিটি অ্যালার্ট কিউ</h3>
                  {riskAlerts.length === 0 ? (
                    <FinanceEmptyState message="কোনো সন্দেহজনক ফ্রড বা ভেলোসিটি অ্যালার্ট পাওয়া যায়নি।" />
                  ) : (
                    <div className="space-y-2">
                      {riskAlerts.map((a: any) => (
                        <div key={a.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-black text-slate-900">{a.alert_type}</span>
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                                {a.severity} (Score: {a.risk_score})
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                                {a.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              User: {a.user_email || "-"} • IP: {a.ip_address || "-"}
                            </div>
                          </div>
                          {a.status === "OPEN" || a.status === "BLOCKED" ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiClient.post(`/admin/finance/risk-alerts/${a.id}/review`, {
                                    status_target: "REVIEWED_SAFE",
                                    notes: "Reviewed by admin",
                                  });
                                  await loadLedgerData();
                                }}
                                className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                              >
                                Safe চিহ্নিত করুন
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiClient.post(`/admin/finance/risk-alerts/${a.id}/review`, {
                                    status_target: "CONFIRMED_FRAUD",
                                    notes: "Confirmed fraud",
                                  });
                                  await loadLedgerData();
                                }}
                                className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                              >
                                Fraud নিশ্চিত করুন
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Period Close Modal */}
      {closeModalPeriod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4 text-xs">
            <h3 className="font-black text-base text-slate-900">
              পিরিয়ড {closeModalPeriod.period_key} → {closeTargetStatus}
            </h3>
            <p className="text-slate-600">
              {closeTargetStatus === "LOCKED"
                ? "লক করার পর এই মাসে কোনো ধরনের নতুন জার্নাল বা অ্যাডজাস্টমেন্ট এন্ট্রি করা যাবে না।"
                : "ক্লোজ করার পর সাধারণ লেনদেন বন্ধ থাকবে; শুধুমাত্র অ্যাডমিন অ্যাডজাস্টিং এন্ট্রি অনুমোদিত থাকবে।"}
            </p>
            <textarea
              rows={2}
              value={closeNotes}
              onChange={(e) => setCloseNotes(e.target.value)}
              placeholder="পিরিয়ড ক্লোজিং মন্তব্য (ঐচ্ছিক)..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseModalPeriod(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleClosePeriodSubmit}
                disabled={busyAction === `close_${closeModalPeriod.period_key}`}
                className="px-4 py-2 rounded-xl bg-[#075E59] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                নিশ্চিত করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adjusting Journal Entry Modal (with optional/required Party selector) */}
      {showAdjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateAdjustment}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-slate-900">নতুন অ্যাডজাস্টিং জার্নাল এন্ট্রি</h3>
              <button type="button" onClick={() => setShowAdjustModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="font-bold">তারিখ *</span>
              <input
                type="date"
                value={adjDate}
                onChange={(e) => setAdjDate(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="block space-y-1">
                  <span className="font-bold">ডেবিট অ্যাকাউন্ট</span>
                  <select
                    value={adjDebitAcc}
                    onChange={(e) => {
                      setAdjDebitAcc(e.target.value);
                      setAdjDebitParty("");
                    }}
                    className="w-full px-2 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    {trialBalance.accounts.map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.code} - {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                <select
                  value={adjDebitParty}
                  onChange={(e) => setAdjDebitParty(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px]"
                >
                  <option value="">
                    {debitNeedsParty ? "* পার্টি নির্বাচন আবশ্যক..." : "ঐচ্ছিক: পার্টি (যদি প্রযোজ্য হয়)"}
                  </option>
                  {partyOptions
                    .filter(
                      (p) =>
                        !selectedDebitAccObj?.party_category || p.category === selectedDebitAccObj.party_category
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.party_code} - {p.full_name} ({p.category})
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block space-y-1">
                  <span className="font-bold">ক্রেডিট অ্যাকাউন্ট</span>
                  <select
                    value={adjCreditAcc}
                    onChange={(e) => {
                      setAdjCreditAcc(e.target.value);
                      setAdjCreditParty("");
                    }}
                    className="w-full px-2 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    {trialBalance.accounts.map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.code} - {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                <select
                  value={adjCreditParty}
                  onChange={(e) => setAdjCreditParty(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px]"
                >
                  <option value="">
                    {creditNeedsParty ? "* পার্টি নির্বাচন আবশ্যক..." : "ঐচ্ছিক: পার্টি (যদি প্রযোজ্য হয়)"}
                  </option>
                  {partyOptions
                    .filter(
                      (p) =>
                        !selectedCreditAccObj?.party_category || p.category === selectedCreditAccObj.party_category
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.party_code} - {p.full_name} ({p.category})
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <label className="block space-y-1">
              <span className="font-bold">পরিমাণ (BDT) *</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">বিবরণ *</span>
              <textarea
                rows={2}
                value={adjDesc}
                onChange={(e) => setAdjDesc(e.target.value)}
                required
                placeholder="সমন্বয়ের কারণ..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdjustModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={busyAction === "adjust"}
                className="px-4 py-2 rounded-xl bg-[#075E59] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {busyAction === "adjust" ? "পোস্ট হচ্ছে..." : "পোস্ট করুন"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Chart of Accounts / Child Account Modal */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleSaveAccount}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="font-black text-base text-slate-900">
                {editingAccount
                  ? `অ্যাকাউন্ট সম্পাদনা (${editingAccount.code})`
                  : "নতুন অ্যাকাউন্ট / চাইল্ড অ্যাকাউন্ট তৈরি"}
              </h3>
              <button type="button" onClick={() => setShowAccountModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingAccount && (
              <label className="block space-y-1">
                <span className="font-bold">অ্যাকাউন্ট কোড *</span>
                <input
                  type="text"
                  required
                  value={accForm.code}
                  onChange={(e) => setAccForm((s) => ({ ...s, code: e.target.value.toUpperCase() }))}
                  placeholder="যেমন: 2051"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="font-bold">অ্যাকাউন্ট নাম *</span>
              <input
                type="text"
                required
                value={accForm.name}
                onChange={(e) => setAccForm((s) => ({ ...s, name: e.target.value }))}
                placeholder="যেমন: Courier & Logistics Payables"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>

            {!editingAccount && (
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="font-bold">ধরন</span>
                  <select
                    value={accForm.account_type}
                    onChange={(e) => {
                      const t = e.target.value;
                      setAccForm((s) => ({
                        ...s,
                        account_type: t,
                        normal_balance: t === "ASSET" || t === "EXPENSE" ? "DEBIT" : "CREDIT",
                      }));
                    }}
                    className="w-full px-2 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="ASSET">ASSET</option>
                    <option value="LIABILITY">LIABILITY</option>
                    <option value="EQUITY">EQUITY</option>
                    <option value="REVENUE">REVENUE</option>
                    <option value="EXPENSE">EXPENSE</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-bold">নর্মাল ব্যালেন্স</span>
                  <select
                    value={accForm.normal_balance}
                    onChange={(e) => setAccForm((s) => ({ ...s, normal_balance: e.target.value }))}
                    className="w-full px-2 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="DEBIT">DEBIT</option>
                    <option value="CREDIT">CREDIT</option>
                  </select>
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-bold">অ্যাকাউন্ট স্কোপ</span>
                <select
                  value={accForm.account_scope}
                  onChange={(e) => setAccForm((s) => ({ ...s, account_scope: e.target.value }))}
                  className="w-full px-2 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="GL">GL (General Ledger)</option>
                  <option value="CONTROL">CONTROL (Control Account)</option>
                  <option value="SUB_LEDGER">SUB_LEDGER (Child Account)</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-bold">পার্টি ক্যাটাগরি</span>
                <select
                  value={accForm.party_category}
                  onChange={(e) => setAccForm((s) => ({ ...s, party_category: e.target.value }))}
                  className="w-full px-2 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="">None</option>
                  <option value="STUDENT">STUDENT</option>
                  <option value="PARTNER">PARTNER</option>
                  <option value="CUSTOMER">CUSTOMER</option>
                  <option value="VENDOR">VENDOR</option>
                  <option value="EMPLOYEE">EMPLOYEE</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-bold">প্যারেন্ট অ্যাকাউন্ট (ঐচ্ছিক)</span>
              <select
                value={accForm.parent_code}
                onChange={(e) => setAccForm((s) => ({ ...s, parent_code: e.target.value }))}
                className="w-full px-2 py-2 rounded-xl border border-slate-200 bg-white"
              >
                <option value="">শীর্ষ পর্যায়ের অ্যাকাউন্ট (No Parent)</option>
                {trialBalance.accounts
                  .filter((a) => !editingAccount || a.code !== editingAccount.code)
                  .map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} - {a.name} ({a.account_scope || "GL"})
                    </option>
                  ))}
              </select>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={busyAction === "save_account"}
                className="px-4 py-2 rounded-xl bg-[#075E59] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {busyAction === "save_account" ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
              </button>
            </div>
          </form>
        </div>
      )}

      <FinancePrintFooter />
    </div>
  );
}
