"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Tag,
  Search,
  Plus,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Copy,
  Trash2,
  ExternalLink,
  RefreshCw,
  X,
  Ticket,
  Check,
  Edit,
  History,
  FileSpreadsheet,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import { getBackendOrigin, formatBDTAmount } from "@/components/dashboard/orders/types";

const emptyCouponForm = () => {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const toLocalInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  return {
    code: "",
    partner_id: "",
    discount_type: "PERCENTAGE",
    discount_value: "",
    min_order_amount: "0.00",
    max_discount_cap: "",
    commission_type: "PERCENTAGE",
    commission_rate: "0",
    commission_basis: "DISCOUNTED_PRICE",
    commission_enabled: true,
    allow_self_referral: false,
    applicable_ebook_ids: [] as string[],
    applicable_combo_ids: [] as string[],
    applicable_category_ids: [] as string[],
    usage_limit_total: "",
    usage_limit_per_user: "1",
    valid_from: toLocalInput(now),
    valid_until: toLocalInput(nextMonth),
    is_active: true,
  };
};

export default function OrdersCouponsPage() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [discountTypeFilter, setDiscountTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState(emptyCouponForm);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [usageModalCoupon, setUsageModalCoupon] = useState<{ code: string; usages: any[] } | null>(null);
  const [couponOptions, setCouponOptions] = useState<{
    partners: any[];
    ebooks: any[];
    combos: any[];
    categories: any[];
  }>({ partners: [], ebooks: [], combos: [], categories: [] });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (discountTypeFilter !== "ALL") q.set("discount_type", discountTypeFilter);
      if (statusFilter !== "ALL") q.set("status", statusFilter);

      const res: any = await apiClient.get(`/admin/coupons${q.toString() ? `?${q.toString()}` : ""}`);
      if (res?.success && res.data) {
        setCoupons(res.data);
        setSelectedIds([]);
      }
    } catch (err) {
      console.warn("Could not load /admin/coupons:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, discountTypeFilter, statusFilter]);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  useEffect(() => {
    apiClient
      .get("/admin/coupons/options")
      .then((res: any) => {
        if (res?.success && res.data) {
          setCouponOptions({
            partners: res.data.partners || [],
            ebooks: res.data.ebooks || [],
            combos: res.data.combos || [],
            categories: res.data.categories || [],
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setFormState(emptyCouponForm());
    setShowModal(true);
  };

  const openEditModal = (c: any) => {
    const toLocal = (iso?: string) => {
      if (!iso) return "";
      const d = new Date(iso);
      if (isNaN(d.getTime())) return "";
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    setEditingId(c.id);
    setFormState({
      code: c.code,
      partner_id: c.partner_id || "",
      discount_type: c.discount_type,
      discount_value: String(c.discount_value),
      min_order_amount: String(c.min_order_amount ?? 0),
      max_discount_cap: c.max_discount_cap ? String(c.max_discount_cap) : "",
      commission_type: c.commission_type || "PERCENTAGE",
      commission_rate: String(c.commission_rate ?? 0),
      commission_basis: c.commission_basis || "DISCOUNTED_PRICE",
      commission_enabled: c.commission_enabled !== false,
      allow_self_referral: Boolean(c.allow_self_referral),
      applicable_ebook_ids: c.applicable_ebook_ids || [],
      applicable_combo_ids: c.applicable_combo_ids || [],
      applicable_category_ids: c.applicable_category_ids || [],
      usage_limit_total: c.usage_limit_total ? String(c.usage_limit_total) : "",
      usage_limit_per_user: String(c.usage_limit_per_user ?? 1),
      valid_from: toLocal(c.valid_from_iso) || `${c.valid_from}T00:00`,
      valid_until: toLocal(c.valid_until_iso) || `${c.valid_until}T23:59`,
      is_active: Boolean(c.is_active),
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.code.trim() || !formState.discount_value) {
      alert("কুপন কোড এবং ছাড়ের পরিমাণ আবশ্যক।");
      return;
    }
    setActionLoading("save");
    try {
      const payload: any = {
        code: formState.code.trim().toUpperCase(),
        partner_id: formState.partner_id || null,
        clear_partner: !formState.partner_id,
        discount_type: formState.discount_type,
        discount_value: parseFloat(formState.discount_value),
        min_order_amount: parseFloat(formState.min_order_amount || "0"),
        max_discount_cap: formState.max_discount_cap ? parseFloat(formState.max_discount_cap) : null,
        clear_max_discount_cap: !formState.max_discount_cap,
        commission_type: formState.commission_type,
        commission_rate: parseFloat(formState.commission_rate || "0"),
        commission_basis: formState.commission_basis,
        commission_enabled: formState.commission_enabled,
        allow_self_referral: formState.allow_self_referral,
        applicable_ebook_ids: formState.applicable_ebook_ids,
        applicable_combo_ids: formState.applicable_combo_ids,
        applicable_category_ids: formState.applicable_category_ids,
        usage_limit_total: formState.usage_limit_total ? parseInt(formState.usage_limit_total) : null,
        clear_usage_limit_total: !formState.usage_limit_total,
        usage_limit_per_user: formState.usage_limit_per_user ? parseInt(formState.usage_limit_per_user) : 1,
        valid_from: formState.valid_from ? new Date(formState.valid_from).toISOString() : null,
        valid_until: formState.valid_until ? new Date(formState.valid_until).toISOString() : null,
        is_active: formState.is_active,
      };

      const res: any = editingId
        ? await apiClient.patch(`/admin/coupons/${editingId}`, payload)
        : await apiClient.post("/admin/coupons", payload);

      if (res?.success) {
        showToast(`✅ ${res.data?.message || "কুপন সংরক্ষিত হয়েছে!"}`);
        setShowModal(false);
        await loadCoupons();
      } else {
        alert(res?.error?.message || "কুপন সংরক্ষণ ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggle = async (id: string) => {
    setActionLoading(id);
    try {
      const res: any = await apiClient.post(`/admin/coupons/${id}/toggle`, {});
      if (res?.success) {
        showToast(`✅ ${res.data.message || "কুপন স্ট্যাটাস পরিবর্তন হয়েছে।"}`);
        await loadCoupons();
      }
    } catch (err: any) {
      alert(err?.message || "কুপন পরিবর্তন ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string, code: string) => {
    if (!confirm(`কুপন ${code} মুছে ফেলতে চান?`)) return;
    setActionLoading(id);
    try {
      const res: any = await apiClient.delete(`/admin/coupons/${id}`);
      if (res?.success) {
        showToast(`✅ কুপন ${code} মুছে ফেলা হয়েছে।`);
        await loadCoupons();
      }
    } catch (err: any) {
      alert(err?.message || "মুছে ফেলা ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleViewUsages = async (c: any) => {
    setActionLoading(`u_${c.id}`);
    try {
      const res: any = await apiClient.get(`/admin/coupons/${c.id}/usages`);
      if (res?.success && res.data) {
        setUsageModalCoupon({ code: c.code, usages: res.data.usages || [] });
      }
    } catch (err: any) {
      alert(err?.message || "ব্যবহার ইতিহাস লোড হয়নি।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleBulkAction = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    if (!confirm(`নির্বাচিত ${selectedIds.length}টি কুপনে '${bulkAction}' প্রয়োগ করতে চান?`)) return;
    setActionLoading("bulk");
    try {
      const res: any = await apiClient.post("/admin/coupons/bulk-action", {
        coupon_ids: selectedIds,
        action: bulkAction,
      });
      if (res?.success) {
        showToast(res.data?.message || "সম্পন্ন হয়েছে।");
        setBulkAction("");
        await loadCoupons();
      }
    } catch (err: any) {
      alert(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportCSV = () => {
    if (coupons.length === 0) return;
    const headers = ["Code", "Type", "Value", "Min Order", "Max Cap", "Used", "Total Limit", "Valid From", "Valid Until", "Active"];
    const rows = coupons.map((c) => [
      c.code,
      c.discount_type,
      c.discount_value,
      c.min_order_amount,
      c.max_discount_cap || "Unlimited",
      c.current_usages,
      c.usage_limit_total || "Unlimited",
      c.valid_from,
      c.valid_until,
      c.is_active ? "YES" : "NO",
    ]);
    exportToExcelCSV(`porasuna_coupons_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

  const getValidityBadge = (c: any) => {
    if (!c.is_active) return { label: "নিষ্ক্রিয়", cls: "bg-slate-100 text-slate-600 border-slate-200" };
    if (c.is_upcoming) return { label: "আসন্ন (Upcoming)", cls: "bg-amber-100 text-amber-800 border-amber-300" };
    if (c.is_expired) return { label: "মেয়াদোত্তীর্ণ", cls: "bg-rose-100 text-rose-700 border-rose-200" };
    return { label: "চলমান (Active)", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" };
  };

  const activeCount = coupons.filter((c) => c.is_active && !c.is_expired && !c.is_upcoming).length;
  const totalUsages = coupons.reduce((sum, c) => sum + Number(c.current_usages || 0), 0);

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 flex-1 min-w-0">
      {toastMessage && (
        <div className="fixed bottom-5 right-5 left-5 sm:left-auto z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <Link href="/dashboard/orders" className="hover:text-[#0b836c]">ই-কমার্স ও পেমেন্ট</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-[#0b836c]">ডিসকাউন্ট কুপন</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Tag className="w-6 h-6 text-purple-600 shrink-0" />
            <span>ডিসকাউন্ট কুপনসমূহ (Coupons)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">শতকরা ও নির্দিষ্ট ছাড়, মেয়াদকাল, প্রতি-ইউজার সীমা ও ব্যবহার ইতিহাস</p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button type="button" onClick={() => loadCoupons()} className="p-2 border border-slate-200 text-slate-600 hover:text-purple-600 rounded-lg cursor-pointer">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold text-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>এক্সেল</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-3.5 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন কুপন</span>
          </button>

        </div>
      </div>

      <CommerceNavTabs />

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">মোট কুপন</p>
          <p className="text-lg sm:text-2xl font-bold text-slate-900 mt-1">{coupons.length} টি</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-xs">
          <p className="text-[11px] font-semibold text-emerald-700">সক্রিয় চলমান</p>
          <p className="text-lg sm:text-2xl font-bold text-emerald-600 mt-1">{activeCount} টি</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-xs">
          <p className="text-[11px] font-semibold text-purple-700">মোট রিডিম</p>
          <p className="text-lg sm:text-2xl font-bold text-purple-600 mt-1">{totalUsages} বার</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
            <div className="relative flex-1 lg:max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="কুপন কোড খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs uppercase font-mono focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={discountTypeFilter}
                onChange={(e) => setDiscountTypeFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
              >
                <option value="ALL">সকল ধরন</option>
                <option value="PERCENTAGE">শতকরা (%)</option>
                <option value="FIXED_AMOUNT">নির্দিষ্ট (৳)</option>
              </select>

              <div className="flex items-center bg-slate-100 rounded-xl p-1 text-[11px] font-semibold overflow-x-auto">
                {[
                  { label: "সকল", val: "ALL" },
                  { label: "চলমান", val: "ACTIVE" },
                  { label: "আসন্ন", val: "UPCOMING" },
                  { label: "মেয়াদোত্তীর্ণ", val: "EXPIRED" },
                  { label: "নিষ্ক্রিয়", val: "INACTIVE" },
                ].map((f) => (
                  <button
                    key={f.val}
                    type="button"
                    onClick={() => setStatusFilter(f.val)}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                      statusFilter === f.val ? "bg-white text-purple-700 shadow-xs font-bold" : "text-slate-600"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-purple-50 border border-purple-200 text-xs">
              <span className="font-bold text-purple-900">{selectedIds.length}টি কুপন নির্বাচিত</span>
              <div className="flex items-center gap-2">
                <select
                  value={bulkAction}
                  onChange={(e) => setBulkAction(e.target.value)}
                  className="px-2.5 py-1.5 border border-purple-300 rounded-lg bg-white text-xs font-semibold"
                >
                  <option value="">-- বাল্ক অ্যাকশন --</option>
                  <option value="activate">✅ সক্রিয় করুন</option>
                  <option value="deactivate">⏸️ নিষ্ক্রিয় করুন</option>
                  <option value="delete">🗑️ মুছে ফেলুন</option>
                </select>
                <button
                  type="button"
                  disabled={!bulkAction || actionLoading === "bulk"}
                  onClick={handleBulkAction}
                  className="px-3 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#075e59] text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  প্রয়োগ করুন
                </button>
              </div>
            </div>
          )}
        </div>

        {/* MOBILE CARDS (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
          ) : coupons.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">কোনো কুপন পাওয়া যায়নি।</div>
          ) : (
            coupons.map((c) => {
              const vb = getValidityBadge(c);
              return (
                <div key={c.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(c.id)}
                        onChange={() =>
                          setSelectedIds((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))
                        }
                        className="mt-1 w-4 h-4 rounded"
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-blue-600 text-sm px-2 py-0.5 rounded bg-blue-50 border border-blue-200">
                            {c.code}
                          </span>
                          <button type="button" onClick={() => handleCopyCode(c.code)} className="text-slate-400 p-1 cursor-pointer">
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {copiedCode === c.code && <span className="text-[10px] text-emerald-600 font-bold">কপি!</span>}
                        </div>
                        <p className="text-xs font-bold text-purple-700 mt-1">
                          {c.discount_type === "PERCENTAGE" ? `${c.discount_value}% ছাড়` : `৳${c.discount_value} ছাড়`}
                          {c.max_discount_cap ? ` (সর্বোচ্চ ৳${c.max_discount_cap})` : ""}
                        </p>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${vb.cls}`}>{vb.label}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl">
                    <div>সর্বনিম্ন: <strong className="font-mono">৳{c.min_order_amount}</strong></div>
                    <div>ব্যবহার: <strong className="font-mono">{c.current_usages}/{c.usage_limit_total || "∞"}</strong></div>
                    <div className="col-span-2 font-mono text-[10px] text-slate-500">
                      মেয়াদ: {c.valid_from} → {c.valid_until}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => openEditModal(c)} className="min-h-[36px] px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg font-bold text-xs inline-flex items-center gap-1 cursor-pointer">
                      <Edit className="w-3.5 h-3.5" /> এডিট
                    </button>
                    <button type="button" onClick={() => handleViewUsages(c)} className="min-h-[36px] px-3 py-1.5 bg-purple-50 text-purple-700 rounded-lg font-bold text-xs inline-flex items-center gap-1 cursor-pointer">
                      <History className="w-3.5 h-3.5" /> হিস্ট্রি
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggle(c.id)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg font-bold text-xs cursor-pointer ${
                        c.is_active ? "bg-slate-100 text-slate-700" : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {c.is_active ? "নিষ্ক্রিয়" : "সক্রিয়"}
                    </button>
                    <button type="button" onClick={() => handleDelete(c.id, c.code)} className="min-h-[36px] p-2 bg-rose-50 text-rose-700 rounded-lg cursor-pointer ml-auto">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* DESKTOP TABLE (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={coupons.length > 0 && selectedIds.length === coupons.length}
                    onChange={() => setSelectedIds(selectedIds.length === coupons.length ? [] : coupons.map((c) => c.id))}
                    className="w-4 h-4 rounded"
                  />
                </th>
                <th className="py-3 px-3">কুপন কোড</th>
                <th className="py-3 px-3">পার্টনার (Owner)</th>
                <th className="py-3 px-3">ছাড়</th>
                <th className="py-3 px-3">কমিশন (Rate / Sales)</th>
                <th className="py-3 px-3">ব্যবহার</th>
                <th className="py-3 px-3">মেয়াদকাল</th>
                <th className="py-3 px-3">স্ট্যাটাস</th>
                <th className="py-3 px-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : coupons.length === 0 ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">কোনো কুপন পাওয়া যায়নি।</td></tr>
              ) : (
                coupons.map((c) => {
                  const vb = getValidityBadge(c);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(c.id)}
                          onChange={() =>
                            setSelectedIds((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))
                          }
                          className="w-4 h-4 rounded"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-blue-600 text-sm px-2 py-0.5 rounded bg-blue-50 border border-blue-200">
                            {c.code}
                          </span>
                          <button type="button" onClick={() => handleCopyCode(c.code)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {copiedCode === c.code && <span className="text-[10px] text-emerald-600 font-bold">✓</span>}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {c.partner ? (
                          <div>
                            <div className="font-bold text-slate-800">{c.partner.display_name}</div>
                            <div className="text-[10px] font-mono text-emerald-700">
                              @{c.partner.partner_code} ({c.partner.partner_type})
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">General / Admin</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
                          {c.discount_type === "PERCENTAGE" ? `${c.discount_value}% ছাড়` : `৳${c.discount_value} ছাড়`}
                        </span>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          ন্যূনতম ৳{Number(c.min_order_amount || 0).toFixed(0)} {c.max_discount_cap ? `• ক্যাপ ৳${c.max_discount_cap}` : ""}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        {c.partner && c.commission_enabled ? (
                          <div>
                            <div className="font-bold text-emerald-700">
                              {c.commission_type === "PERCENTAGE" ? `${c.commission_rate}%` : `৳${c.commission_rate}`} ({c.commission_basis === "DISCOUNTED_PRICE" ? "বিক্রয়মূল্য" : c.commission_basis})
                            </div>
                            <div className="text-slate-500">
                              সেলস: ৳{Number(c.total_referral_sales || 0).toFixed(0)} • কমিশন: ৳{Number(c.total_commission_generated || 0).toFixed(0)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">কমিশন নেই</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <button
                          type="button"
                          onClick={() => handleViewUsages(c)}
                          className="px-2 py-0.5 rounded bg-slate-100 hover:bg-purple-100 text-slate-700 hover:text-purple-800 font-bold text-[11px] cursor-pointer"
                        >
                          {c.current_usages || 0} / {c.usage_limit_total || "অসীম"} বার
                        </button>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                        {c.valid_from} → {c.valid_until}
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleToggle(c.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${vb.cls}`}
                          title="টগল করতে ক্লিক করুন"
                        >
                          {vb.label}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded-md cursor-pointer"
                        >
                          <Edit className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c.id, c.code)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2 py-1 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Coupon Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-100 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Ticket className="w-5 h-5 text-purple-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {editingId ? "ডিসকাউন্ট কুপন সম্পাদনা করুন" : "নতুন ডিসকাউন্ট কুপন যোগ করুন"}
                </h3>
              </div>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 mt-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">কুপন কোড *</label>
                  <input
                    type="text"
                    placeholder="যেমন: TEACHER10"
                    value={formState.code}
                    onChange={(e) => setFormState({ ...formState, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold uppercase"
                    required
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-700">কুপন মালিক / পার্টনার</label>
                    <Link href="/dashboard/orders/partners" className="text-[11px] font-bold text-[#0b836c] hover:underline">
                      + নতুন পার্টনার
                    </Link>
                  </div>
                  <select
                    value={formState.partner_id}
                    onChange={(e) => {
                      const pid = e.target.value;
                      const p = couponOptions.partners.find((x) => x.id === pid);
                      setFormState({
                        ...formState,
                        partner_id: pid,
                        commission_type: p ? p.default_commission_type : formState.commission_type,
                        commission_rate: p && Number(formState.commission_rate || 0) === 0 ? String(p.default_commission_rate) : formState.commission_rate,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="">- সাধারণ কুপন (পার্টনার ছাড়া) -</option>
                    {couponOptions.partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.display_name} (@{p.partner_code} • {p.partner_type})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ছাড়ের ধরন</label>
                  <select
                    value={formState.discount_type}
                    onChange={(e) => setFormState({ ...formState, discount_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="PERCENTAGE">শতকরা (%)</option>
                    <option value="FIXED_AMOUNT">নির্দিষ্ট (৳)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ছাড়ের পরিমাণ *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formState.discount_value}
                    onChange={(e) => setFormState({ ...formState, discount_value: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">সর্বনিম্ন অর্ডার (৳)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formState.min_order_amount}
                    onChange={(e) => setFormState({ ...formState, min_order_amount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">সর্বোচ্চ ক্যাপ (৳)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="সীমাহীন"
                    value={formState.max_discount_cap}
                    onChange={(e) => setFormState({ ...formState, max_discount_cap: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">সর্বমোট সীমা (বার)</label>
                  <input
                    type="number"
                    placeholder="অসীম"
                    value={formState.usage_limit_total}
                    onChange={(e) => setFormState({ ...formState, usage_limit_total: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">প্রতি গ্রাহক সীমা</label>
                  <input
                    type="number"
                    min="1"
                    value={formState.usage_limit_per_user}
                    onChange={(e) => setFormState({ ...formState, usage_limit_per_user: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Validity Dates (Now properly rendered!) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">শুরুর সময় (Valid From)</label>
                  <input
                    type="datetime-local"
                    value={formState.valid_from}
                    onChange={(e) => setFormState({ ...formState, valid_from: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">শেষ সময় (Valid Until)</label>
                  <input
                    type="datetime-local"
                    value={formState.valid_until}
                    onChange={(e) => setFormState({ ...formState, valid_until: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={formState.is_active}
                  onChange={(e) => setFormState({ ...formState, is_active: e.target.checked })}
                  className="w-4 h-4 rounded text-purple-600"
                />
                <span>কুপনটি সক্রিয় (Active) রাখুন</span>
              </label>

              {/* Sales Commission Settings */}
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-900">পার্টনার কমিশন সেটিংস</span>
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-emerald-800">
                    <input
                      type="checkbox"
                      checked={formState.commission_enabled}
                      onChange={(e) => setFormState({ ...formState, commission_enabled: e.target.checked })}
                      className="w-3.5 h-3.5 rounded text-[#0b836c]"
                    />
                    <span>কমিশন চালু</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">কমিশন ধরন</label>
                    <select
                      value={formState.commission_type}
                      onChange={(e) => setFormState({ ...formState, commission_type: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                    >
                      <option value="PERCENTAGE">শতাংশ (%)</option>
                      <option value="FIXED_AMOUNT">নির্দিষ্ট (৳)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">কমিশন রেট</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formState.commission_rate}
                      onChange={(e) => setFormState({ ...formState, commission_rate: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">গণনার ভিত্তি</label>
                    <select
                      value={formState.commission_basis}
                      onChange={(e) => setFormState({ ...formState, commission_basis: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                    >
                      <option value="DISCOUNTED_PRICE">বিক্রয়মূল্য (ডিফল্ট)</option>
                      <option value="PRODUCT_PRICE">মূল মূল্য (Subtotal)</option>
                      <option value="NET_REVENUE">নিট আয় (Net)</option>
                    </select>
                  </div>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={formState.allow_self_referral}
                    onChange={(e) => setFormState({ ...formState, allow_self_referral: e.target.checked })}
                    className="w-3.5 h-3.5 rounded text-[#0b836c]"
                  />
                  <span>Self-Referral অনুমতি দিন (সুপারিশকৃত নয় — ডিফল্ট বন্ধ)</span>
                </label>
              </div>

              {/* Applicable Products Scope (Optional) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <p className="font-bold text-slate-800">
                  প্রযোজ্য পণ্য সীমাবদ্ধতা (ঐচ্ছিক — খালি রাখলে সব বই/কম্বোতে প্রযোজ্য)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">ই-বুকসমূহ ({formState.applicable_ebook_ids.length}টি)</label>
                    <div className="max-h-28 overflow-y-auto bg-white border border-slate-200 rounded-lg p-2 space-y-1">
                      {couponOptions.ebooks.map((b) => (
                        <label key={b.id} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formState.applicable_ebook_ids.includes(b.id)}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...formState.applicable_ebook_ids, b.id]
                                : formState.applicable_ebook_ids.filter((x) => x !== b.id);
                              setFormState({ ...formState, applicable_ebook_ids: next });
                            }}
                          />
                          <span className="truncate">{b.title}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">কম্বো ও ক্যাটাগরি ({formState.applicable_combo_ids.length + formState.applicable_category_ids.length}টি)</label>
                    <div className="max-h-28 overflow-y-auto bg-white border border-slate-200 rounded-lg p-2 space-y-1">
                      {couponOptions.combos.map((cb) => (
                        <label key={cb.id} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formState.applicable_combo_ids.includes(cb.id)}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...formState.applicable_combo_ids, cb.id]
                                : formState.applicable_combo_ids.filter((x) => x !== cb.id);
                              setFormState({ ...formState, applicable_combo_ids: next });
                            }}
                          />
                          <span className="truncate text-emerald-700 font-semibold">[কম্বো] {cb.title}</span>
                        </label>
                      ))}
                      {couponOptions.categories.map((ct) => (
                        <label key={ct.id} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formState.applicable_category_ids.includes(ct.id)}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...formState.applicable_category_ids, ct.id]
                                : formState.applicable_category_ids.filter((x) => x !== ct.id);
                              setFormState({ ...formState, applicable_category_ids: next });
                            }}
                          />
                          <span className="truncate text-purple-700">[ক্যাটাগরি] {ct.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-lg cursor-pointer">
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "save"}
                  className="px-4 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{actionLoading === "save" ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Coupon Usage Inline Modal */}
      {usageModalCoupon && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">
                কুপন <span className="font-mono text-purple-700">{usageModalCoupon.code}</span> ব্যবহার হিস্ট্রি ({usageModalCoupon.usages.length})
              </h3>
              <button type="button" onClick={() => setUsageModalCoupon(null)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 divide-y divide-slate-100 text-xs">
              {usageModalCoupon.usages.length === 0 ? (
                <div className="py-8 text-center text-slate-400">এখনও কেউ এই কুপন ব্যবহার করেনি।</div>
              ) : (
                usageModalCoupon.usages.map((u) => (
                  <div key={u.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-800">{u.customer_name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{u.user_email || u.user_phone}</p>
                      <Link href={`/dashboard/orders?search=${u.order_number}`} className="text-[11px] font-mono text-blue-600 hover:underline">
                        {u.order_number}
                      </Link>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold text-emerald-700">-{formatBDTAmount(u.discount_applied)}</p>
                      <p className="text-[10px] text-slate-400 font-mono">{u.used_at}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
