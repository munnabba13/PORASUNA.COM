"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Edit3,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import { useLanguage } from "@/lib/language-context";
import { FinanceNavTabs } from "@/components/finance/FinanceNavTabs";
import {
  FinanceEmptyState,
  FinanceLoadingSkeleton,
  FinancePaginationBar,
  FinanceStatusBanner,
} from "@/components/finance/FinanceSharedUi";
import { LedgerQuickSearch } from "@/components/finance/LedgerQuickSearch";

interface PartyRow {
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
  opening_balance_type: "DEBIT" | "CREDIT";
  opening_balance_date: string | null;
  control_account_code: string | null;
  control_account_name: string | null;
  normal_balance: string;
  total_debit: string;
  total_credit: string;
  current_balance: string;
  current_balance_side: "DR" | "CR";
  transaction_count: number;
}

interface ControlReconciliationRow {
  control_account_code: string;
  control_account_name: string;
  party_category: string;
  party_count: number;
  gl_balance: string;
  gl_balance_side: string;
  subledger_balance: string;
  subledger_balance_side: string;
  unallocated_variance: string;
  is_reconciled: boolean;
}

interface CoaOption {
  code: string;
  name: string;
  account_scope?: string;
  party_category?: string;
}

const PARTY_CATEGORIES = [
  { id: "ALL", labelEn: "All Parties", labelBn: "সকল পার্টি" },
  { id: "STUDENT", labelEn: "Students", labelBn: "শিক্ষার্থী" },
  { id: "PARTNER", labelEn: "Partners", labelBn: "পার্টনার" },
  { id: "CUSTOMER", labelEn: "Customers", labelBn: "গ্রাহক" },
  { id: "VENDOR", labelEn: "Vendors / Suppliers", labelBn: "ভেন্ডর / সরবরাহকারী" },
  { id: "EMPLOYEE", labelEn: "Employees", labelBn: "কর্মচারী" },
  { id: "OTHER", labelEn: "Other Parties", labelBn: "অন্যান্য" },
];

export default function FinancePartiesPage() {
  const { language } = useLanguage();
  const isEn = language === "en";

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "error" | "info" } | null>(null);

  const [category, setCategory] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [parties, setParties] = useState<PartyRow[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [pagination, setPagination] = useState({ page: 1, page_size: 50, total: 0, total_pages: 1 });
  const [reconciliation, setReconciliation] = useState<{
    all_reconciled: boolean;
    controls: ControlReconciliationRow[];
  }>({ all_reconciled: true, controls: [] });
  const [controlOptions, setControlOptions] = useState<CoaOption[]>([]);

  const [showModal, setShowModal] = useState(false);
  const [editingParty, setEditingParty] = useState<PartyRow | null>(null);
  const [formState, setFormState] = useState({
    party_code: "",
    full_name: "",
    category: "STUDENT",
    contact_number: "",
    email: "",
    address: "",
    reference_number: "",
    status: "ACTIVE",
    control_account_code: "1110",
    opening_balance: "0.00",
    opening_balance_type: "DEBIT",
    opening_balance_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const showToast = useCallback((message: string, type: "error" | "info" = "info") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = new URLSearchParams();
      if (category !== "ALL") q.set("category", category);
      if (statusFilter !== "ALL") q.set("status", statusFilter);
      if (search.trim()) q.set("search", search.trim());
      q.set("page", String(page));
      q.set("page_size", "50");

      const [partyRes, recRes, accRes]: any[] = await Promise.all([
        apiClient.get(`/admin/finance/parties?${q.toString()}`, { cache: "no-store" }),
        apiClient.get("/admin/finance/subledger-reconciliation", { cache: "no-store" }),
        apiClient.get("/admin/finance/accounts", { cache: "no-store" }),
      ]);

      if (partyRes?.success && partyRes.data) {
        setParties(partyRes.data.items || []);
        setCategoryCounts(partyRes.data.category_counts || {});
        if (partyRes.data.pagination) setPagination(partyRes.data.pagination);
      }
      if (recRes?.success && recRes.data) {
        setReconciliation(recRes.data);
      }
      if (accRes?.success && accRes.data) {
        const allAccs: CoaOption[] = accRes.data.accounts || [];
        setControlOptions(
          allAccs.filter((a) => a.account_scope === "CONTROL" || a.party_category)
        );
      }
    } catch (err: any) {
      setError(err?.message || "পার্টি সাব-লেজার লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }, [category, page, search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    const defaultCat = category !== "ALL" ? category : "VENDOR";
    const defaultCtrl =
      defaultCat === "STUDENT"
        ? "1110"
        : defaultCat === "PARTNER"
        ? "2010"
        : defaultCat === "CUSTOMER"
        ? "1115"
        : defaultCat === "VENDOR"
        ? "2050"
        : defaultCat === "EMPLOYEE"
        ? "2060"
        : "1120";
    const defaultBalType = ["PARTNER", "VENDOR", "EMPLOYEE"].includes(defaultCat) ? "CREDIT" : "DEBIT";
    setEditingParty(null);
    setFormState({
      party_code: "",
      full_name: "",
      category: defaultCat,
      contact_number: "",
      email: "",
      address: "",
      reference_number: "",
      status: "ACTIVE",
      control_account_code: defaultCtrl,
      opening_balance: "0.00",
      opening_balance_type: defaultBalType,
      opening_balance_date: new Date().toISOString().slice(0, 10),
      notes: "",
    });
    setShowModal(true);
  };

  const openEditModal = (p: PartyRow) => {
    setEditingParty(p);
    setFormState({
      party_code: p.party_code,
      full_name: p.full_name,
      category: p.category,
      contact_number: p.contact_number || "",
      email: p.email || "",
      address: p.address || "",
      reference_number: p.reference_number || "",
      status: p.status,
      control_account_code: p.control_account_code || "1110",
      opening_balance: p.opening_balance || "0.00",
      opening_balance_type: p.opening_balance_type || "DEBIT",
      opening_balance_date: p.opening_balance_date || new Date().toISOString().slice(0, 10),
      notes: "",
    });
    setShowModal(true);
  };

  const handleSaveParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.full_name.trim()) {
      showToast(isEn ? "Party name is required." : "পার্টির পূর্ণ নাম আবশ্যক।", "error");
      return;
    }
    setBusy(true);
    try {
      let res: any;
      if (editingParty) {
        res = await apiClient.patch(
          `/admin/finance/parties/${encodeURIComponent(editingParty.party_code)}`,
          {
            full_name: formState.full_name.trim(),
            category: formState.category,
            contact_number: formState.contact_number.trim(),
            email: formState.email.trim(),
            address: formState.address.trim(),
            reference_number: formState.reference_number.trim(),
            status: formState.status,
            control_account_code: formState.control_account_code,
            notes: formState.notes.trim(),
          }
        );
      } else {
        res = await apiClient.post("/admin/finance/parties", {
          party_code: formState.party_code.trim() || undefined,
          full_name: formState.full_name.trim(),
          category: formState.category,
          contact_number: formState.contact_number.trim(),
          email: formState.email.trim(),
          address: formState.address.trim(),
          reference_number: formState.reference_number.trim(),
          status: formState.status,
          control_account_code: formState.control_account_code,
          opening_balance: parseFloat(formState.opening_balance || "0") || 0,
          opening_balance_type: formState.opening_balance_type,
          opening_balance_date: formState.opening_balance_date,
          notes: formState.notes.trim(),
        });
      }
      if (res?.success) {
        showToast(
          editingParty
            ? isEn ? "Party profile updated." : "পার্টি প্রোফাইল আপডেট হয়েছে।"
            : isEn ? "Party sub-ledger created successfully." : "নতুন পার্টি সাব-লেজার তৈরি হয়েছে।"
        );
        setShowModal(false);
        await loadData();
      } else {
        showToast(res?.error?.message || "অপারেশন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "অপারেশন ব্যর্থ হয়েছে।", "error");
    } finally {
      setBusy(false);
    }
  };

  const totalCount = Object.values(categoryCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="pt-2 space-y-5">
      {/* Breadcrumb & Unified Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <nav className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Link href="/dashboard" className="hover:text-[#075E59]">
            {isEn ? "Dashboard" : "ড্যাশবোর্ড"}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href="/dashboard/finance/ledger" className="hover:text-[#075E59]">
            {isEn ? "Ledger & CoA" : "লেজার ও CoA"}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-bold text-[#075E59]">
            {isEn ? "Party Sub-Ledgers" : "পার্টি সাব-লেজার"}
          </span>
        </nav>
        <LedgerQuickSearch className="w-full md:w-80" />
      </div>

      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#075E59] text-white flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-slate-900">
              {isEn
                ? "Party-Wise Sub-Ledger Management"
                : "পার্টিভিত্তিক সাব-লেজার ব্যবস্থাপনা (Party Sub-Ledgers)"}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEn
                ? "Individual transaction ledgers for Students, Partners, Customers, Vendors & Employees reconciled with Control Accounts"
                : "শিক্ষার্থী, পার্টনার, গ্রাহক, ভেন্ডর ও কর্মচারীদের একক লেনদেনভিত্তিক সাব-লেজার ও কন্ট্রোল অ্যাকাউন্ট রিকনসিলিয়েশন"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#075E59] hover:bg-[#054a46] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isEn ? "New Party Profile" : "নতুন পার্টি যোগ করুন"}</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{isEn ? "Refresh" : "রিফ্রেশ"}</span>
          </button>
        </div>
      </div>

      <FinanceStatusBanner error={error} toast={toast} onRetry={loadData} onDismissToast={() => setToast(null)} />

      <div className="no-print">
        <FinanceNavTabs />
      </div>

      {/* GL Control Account Reconciliation Summary Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            {reconciliation.all_reconciled ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            )}
            <span>
              {reconciliation.all_reconciled
                ? isEn
                  ? "GL Control Accounts & Party Sub-Ledgers 100% Reconciled"
                  : "সকল কন্ট্রোল অ্যাকাউন্ট ও পার্টি সাব-লেজার ১০০% সামঞ্জস্যপূর্ণ"
                : isEn
                ? "Unallocated Control Account Variance Detected"
                : "কন্ট্রোল অ্যাকাউন্টে পার্টিবিহীন লেনদেন শনাক্ত হয়েছে"}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            {isEn ? "Double-Entry Parity Check" : "ডাবল-এন্ট্রি প্যারিটি যাচাই"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {reconciliation.controls.map((c) => (
            <Link
              key={c.control_account_code}
              href={`/dashboard/finance/ledger/${encodeURIComponent(c.control_account_code)}`}
              className="rounded-xl border border-slate-200 hover:border-[#075E59]/40 p-3 bg-slate-50/50 hover:bg-emerald-50/30 transition block text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#075E59]">{c.control_account_code}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    c.is_reconciled ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {c.is_reconciled ? "MATCH" : `VAR ${c.unallocated_variance}`}
                </span>
              </div>
              <div className="font-bold text-slate-800 mt-1 truncate">{c.control_account_name}</div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600 font-mono">
                <span>GL: {formatBDT(c.gl_balance)} {c.gl_balance_side}</span>
                <span>Sub: {formatBDT(c.subledger_balance)} ({c.party_count})</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Category Tabs, Search & Party Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="border-b border-slate-200 px-4 pt-3 flex flex-wrap gap-1.5 bg-slate-50/70">
          {PARTY_CATEGORIES.map((cat) => {
            const count = cat.id === "ALL" ? totalCount : categoryCounts[cat.id] || 0;
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  setPage(1);
                }}
                className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 cursor-pointer transition ${
                  active
                    ? "border-[#075E59] bg-white text-[#075E59]"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                {isEn ? cat.labelEn : cat.labelBn} ({count})
              </button>
            );
          })}
        </div>

        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                isEn
                  ? "Search by Party ID, Name, Phone or Email..."
                  : "পার্টি আইডি (STU/PTR), নাম, ফোন বা ইমেইল..."
              }
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
          >
            <option value="ALL">{isEn ? "All Statuses" : "সকল স্ট্যাটাস"}</option>
            <option value="ACTIVE">{isEn ? "Active Only" : "শুধু সক্রিয় (Active)"}</option>
            <option value="INACTIVE">{isEn ? "Inactive Only" : "শুধু নিষ্ক্রিয় (Inactive)"}</option>
          </select>
        </div>

        {loading ? (
          <FinanceLoadingSkeleton rows={6} />
        ) : parties.length === 0 ? (
          <FinanceEmptyState
            message={
              isEn
                ? "No party profiles found matching your search or category."
                : "নির্বাচিত ক্যাটাগরি বা অনুসন্ধানে কোনো পার্টি পাওয়া যায়নি।"
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[10px] uppercase">
                    <th className="py-3 px-4">{isEn ? "Party ID" : "পার্টি আইডি"}</th>
                    <th className="py-3 px-4">{isEn ? "Full Name & Contact" : "নাম ও যোগাযোগ"}</th>
                    <th className="py-3 px-4">{isEn ? "Category" : "ক্যাটাগরি"}</th>
                    <th className="py-3 px-4">{isEn ? "Control Account" : "কন্ট্রোল অ্যাকাউন্ট"}</th>
                    <th className="py-3 px-4 text-right">{isEn ? "Debit (DR)" : "ডেবিট (DR)"}</th>
                    <th className="py-3 px-4 text-right">{isEn ? "Credit (CR)" : "ক্রেডিট (CR)"}</th>
                    <th className="py-3 px-4 text-right">{isEn ? "Current Balance" : "বর্তমান ব্যালেন্স"}</th>
                    <th className="py-3 px-4 text-center">{isEn ? "Actions" : "অ্যাকশন"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parties.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/90 transition-colors">
                      <td className="py-3 px-4">
                        <Link
                          href={`/dashboard/finance/parties/${encodeURIComponent(p.party_code)}`}
                          className="font-mono font-bold text-[#075E59] hover:underline inline-flex items-center gap-1"
                        >
                          <span>{p.party_code}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        {p.reference_number && (
                          <div className="text-[10px] text-slate-400 font-mono">Ref: {p.reference_number}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <Link
                          href={`/dashboard/finance/parties/${encodeURIComponent(p.party_code)}`}
                          className="font-bold text-slate-900 hover:text-[#075E59]"
                        >
                          {p.full_name}
                        </Link>
                        <div className="text-[11px] text-slate-500">
                          {p.contact_number || "—"} {p.email ? `• ${p.email}` : ""}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#075E59] text-[10px] font-bold">
                          {p.category}
                        </span>
                        <span
                          className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            p.status === "ACTIVE" ? "bg-slate-100 text-slate-700" : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {p.control_account_code ? (
                          <Link
                            href={`/dashboard/finance/ledger/${encodeURIComponent(p.control_account_code)}`}
                            className="font-mono text-[11px] font-semibold text-slate-700 hover:text-[#075E59] hover:underline"
                          >
                            {p.control_account_code} — {p.control_account_name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-700">
                        {formatBDT(p.total_debit)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-rose-700">
                        {formatBDT(p.total_credit)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                        {formatBDT(p.current_balance)}{" "}
                        <span className="text-[10px] font-bold px-1 py-0.5 rounded bg-slate-100 text-slate-700">
                          {p.current_balance_side}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/dashboard/finance/parties/${encodeURIComponent(p.party_code)}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#075E59] text-white text-[11px] font-bold hover:bg-[#054a46]"
                          >
                            <UserCheck className="w-3 h-3" />
                            <span>{isEn ? "Ledger" : "লেজার"}</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            title={isEn ? "Edit Party Profile" : "তথ্য সম্পাদনা"}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination.total_pages > 1 && (
              <FinancePaginationBar pagination={pagination} onPageChange={setPage} />
            )}
          </>
        )}
      </div>

      {/* Create / Edit Party Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleSaveParty}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-black text-base text-slate-900">
                {editingParty
                  ? isEn ? `Edit Party (${editingParty.party_code})` : `পার্টি আপডেট (${editingParty.party_code})`
                  : isEn ? "Add New Sub-Ledger Party" : "নতুন পার্টি সাব-লেজার প্রোফাইল"}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-bold">{isEn ? "Party Category *" : "পার্টি ক্যাটাগরি *"}</span>
                <select
                  value={formState.category}
                  onChange={(e) => {
                    const cat = e.target.value;
                    const nextCtrl =
                      cat === "STUDENT"
                        ? "1110"
                        : cat === "PARTNER"
                        ? "2010"
                        : cat === "CUSTOMER"
                        ? "1115"
                        : cat === "VENDOR"
                        ? "2050"
                        : cat === "EMPLOYEE"
                        ? "2060"
                        : "1120";
                    const nextType = ["PARTNER", "VENDOR", "EMPLOYEE"].includes(cat) ? "CREDIT" : "DEBIT";
                    setFormState((s) => ({
                      ...s,
                      category: cat,
                      control_account_code: editingParty ? s.control_account_code : nextCtrl,
                      opening_balance_type: editingParty ? s.opening_balance_type : nextType,
                    }));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  {PARTY_CATEGORIES.filter((c) => c.id !== "ALL").map((c) => (
                    <option key={c.id} value={c.id}>
                      {isEn ? c.labelEn : c.labelBn} ({c.id})
                    </option>
                  ))}
                </select>
              </label>

              {!editingParty && (
                <label className="block space-y-1">
                  <span className="font-bold">{isEn ? "Party ID (Auto if blank)" : "পার্টি আইডি (খালি থাকলে অটো)"}</span>
                  <input
                    type="text"
                    value={formState.party_code}
                    onChange={(e) => setFormState((s) => ({ ...s, party_code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. VND-00010"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                  />
                </label>
              )}

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-bold">{isEn ? "Full Name *" : "পূর্ণ নাম *"}</span>
                <input
                  type="text"
                  required
                  value={formState.full_name}
                  onChange={(e) => setFormState((s) => ({ ...s, full_name: e.target.value }))}
                  placeholder={isEn ? "Enter full name or organization..." : "ব্যক্তি বা প্রতিষ্ঠানের পূর্ণ নাম..."}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold">{isEn ? "Contact Number" : "মোবাইল / যোগাযোগ নম্বর"}</span>
                <input
                  type="text"
                  value={formState.contact_number}
                  onChange={(e) => setFormState((s) => ({ ...s, contact_number: e.target.value }))}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold">{isEn ? "Email (Optional)" : "ইমেইল (ঐচ্ছিক)"}</span>
                <input
                  type="email"
                  value={formState.email}
                  onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
                  placeholder="party@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold">{isEn ? "Admission / Reg / Ref No." : "রেজিস্ট্রেশন / রেফারেন্স নম্বর"}</span>
                <input
                  type="text"
                  value={formState.reference_number}
                  onChange={(e) => setFormState((s) => ({ ...s, reference_number: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold">{isEn ? "Status" : "স্ট্যাটাস"}</span>
                <select
                  value={formState.status}
                  onChange={(e) => setFormState((s) => ({ ...s, status: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-bold">{isEn ? "GL Control Account *" : "সংশ্লিষ্ট কন্ট্রোল অ্যাকাউন্ট *"}</span>
                <select
                  value={formState.control_account_code}
                  onChange={(e) => setFormState((s) => ({ ...s, control_account_code: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  {controlOptions.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </label>

              {!editingParty && (
                <>
                  <label className="block space-y-1">
                    <span className="font-bold">{isEn ? "Opening Balance (BDT)" : "প্রারম্ভিক ব্যালেন্স (BDT)"}</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formState.opening_balance}
                      onChange={(e) => setFormState((s) => ({ ...s, opening_balance: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-bold">{isEn ? "Opening Side & Date" : "জের ধরন ও তারিখ"}</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={formState.opening_balance_type}
                        onChange={(e) => setFormState((s) => ({ ...s, opening_balance_type: e.target.value }))}
                        className="px-2 py-2 rounded-xl border border-slate-200 bg-white"
                      >
                        <option value="DEBIT">DEBIT</option>
                        <option value="CREDIT">CREDIT</option>
                      </select>
                      <input
                        type="date"
                        value={formState.opening_balance_date}
                        onChange={(e) => setFormState((s) => ({ ...s, opening_balance_date: e.target.value }))}
                        className="px-2 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                  </label>
                </>
              )}

              <label className="block space-y-1 sm:col-span-2">
                <span className="font-bold">{isEn ? "Address (Optional)" : "ঠিকানা (ঐচ্ছিক)"}</span>
                <textarea
                  rows={2}
                  value={formState.address}
                  onChange={(e) => setFormState((s) => ({ ...s, address: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer"
              >
                {isEn ? "Cancel" : "বাতিল"}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#075E59] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {busy
                  ? isEn ? "Saving..." : "সংরক্ষণ হচ্ছে..."
                  : editingParty
                  ? isEn ? "Save Changes" : "আপডেট করুন"
                  : isEn ? "Create Party" : "পার্টি তৈরি করুন"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
