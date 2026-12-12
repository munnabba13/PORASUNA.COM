"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  History,
  Search,
  Tag,
  ChevronRight,
  ArrowDownRight,
  ExternalLink,
  RefreshCw,
  Plus,
  Trash2,
  X,
  Check,
  CheckCircle2,
  FileSpreadsheet,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import { getBackendOrigin, formatBDTAmount } from "@/components/dashboard/orders/types";

export default function CouponUsagesPage() {
  const [usages, setUsages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [selectedCoupon, setSelectedCoupon] = useState("ALL");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [options, setOptions] = useState<{ coupons: any[]; orders: any[]; users: any[] }>({
    coupons: [],
    orders: [],
    users: [],
  });
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [newUsage, setNewUsage] = useState({
    coupon_id: "",
    coupon_code: "",
    order_id: "",
    user_id: "",
    discount_applied_amount: "0.00",
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadUsages = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (selectedCoupon && selectedCoupon !== "ALL") q.set("coupon", selectedCoupon);

      const res: any = await apiClient.get(`/admin/coupon-usages${q.toString() ? `?${q.toString()}` : ""}`);
      if (res?.success && res.data) {
        setUsages(res.data);
      }
    } catch (err) {
      console.warn("Could not load /admin/coupon-usages:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, selectedCoupon]);

  useEffect(() => {
    loadUsages();
  }, [loadUsages]);

  const loadOptions = async () => {
    setOptionsLoading(true);
    try {
      const res: any = await apiClient.get("/admin/coupon-usages/options");
      if (res?.success && res.data) {
        setOptions(res.data);
        const firstCoupon = res.data.coupons?.[0];
        const availableOrder = res.data.orders?.find((o: any) => !o.has_coupon_usage) || res.data.orders?.[0];
        setNewUsage((prev) => ({
          ...prev,
          coupon_id: prev.coupon_id || firstCoupon?.id || "",
          order_id: prev.order_id || availableOrder?.id || "",
          user_id: prev.user_id || availableOrder?.user_id || "",
          discount_applied_amount: availableOrder ? String(availableOrder.discount_amount || "0.00") : prev.discount_applied_amount,
        }));
      }
    } catch (err) {
      console.error("Failed to load options:", err);
    } finally {
      setOptionsLoading(false);
    }
  };

  const handleOpenAddModal = () => {
    setShowAddModal(true);
    loadOptions();
  };

  const handleOrderChange = (orderId: string) => {
    const ord = options.orders.find((o) => o.id === orderId);
    setNewUsage((prev) => ({
      ...prev,
      order_id: orderId,
      user_id: ord?.user_id || prev.user_id,
      discount_applied_amount: ord ? String(ord.discount_amount || "0.00") : prev.discount_applied_amount,
    }));
  };

  const handleCreateUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsage.coupon_id && !newUsage.coupon_code) {
      alert("অনুগ্রহ করে একটি কুপন নির্বাচন করুন।");
      return;
    }
    if (!newUsage.order_id) {
      alert("অনুগ্রহ করে একটি অর্ডার নির্বাচন করুন।");
      return;
    }
    setActionLoading("create_usage");
    try {
      const res: any = await apiClient.post("/admin/coupon-usages", {
        coupon_id: newUsage.coupon_id || undefined,
        coupon_code: newUsage.coupon_code || undefined,
        order_id: newUsage.order_id,
        user_id: newUsage.user_id || undefined,
        discount_applied_amount: parseFloat(newUsage.discount_applied_amount) || 0,
      });
      if (res?.success) {
        showToast(`✅ ${res.data.message || "কুপন ব্যবহার হিস্ট্রি সংরক্ষিত হয়েছে।"}`);
        setShowAddModal(false);
        await loadUsages();
      } else {
        alert(res?.error?.message || "ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteUsage = async (id: string, code: string) => {
    if (!confirm(`আপনি কি নিশ্চিত যে '${code}' কুপন ব্যবহারের এই রেকর্ডটি মুছে ফেলতে চান?`)) return;
    setActionLoading(id);
    try {
      const res: any = await apiClient.delete(`/admin/coupon-usages/${id}`);
      if (res?.success) {
        showToast(`✅ কুপন ${code} এর ব্যবহার রেকর্ড মুছে ফেলা হয়েছে।`);
        await loadUsages();
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportCSV = () => {
    if (usages.length === 0) return;
    const headers = ["Coupon Code", "Customer", "Email", "Phone", "Order #", "Discount Applied", "Used At"];
    const rows = usages.map((u) => [
      u.coupon_code,
      u.customer_name,
      u.user_email || "-",
      u.user_phone || "-",
      u.order_number,
      u.discount_applied,
      u.used_at,
    ]);
    exportToExcelCSV(`porasuna_coupon_usages_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

  const uniqueCoupons = Array.from(new Set(usages.map((u) => u.coupon_code)));
  const totalDiscount = usages.reduce((sum, u) => sum + Number(u.discount_applied || 0), 0);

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
            <span className="text-[#0b836c]">কুপন ব্যবহার হিস্ট্রি</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <History className="w-6 h-6 text-purple-600 shrink-0" />
            <span>কুপন ব্যবহার হিস্ট্রি (Coupon Usages)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">সফল অর্ডারে ব্যবহৃত কুপন কোড ও প্রাপ্ত ছাড়ের অডিট লগ</p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button type="button" onClick={() => loadUsages()} className="p-2 border border-slate-200 text-slate-600 hover:text-purple-600 rounded-lg cursor-pointer">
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
            onClick={handleOpenAddModal}
            className="px-3.5 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ব্যবহার রেকর্ড যোগ করুন</span>
          </button>

        </div>
      </div>

      <CommerceNavTabs />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">মোট কুপন রিডিম</p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">{usages.length} বার</p>
          </div>
          <Tag className="w-8 h-8 text-purple-500 opacity-60 shrink-0" />
        </div>
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">সর্বমোট ছাড় প্রদান</p>
            <p className="text-xl sm:text-2xl font-bold text-emerald-600 mt-1">{formatBDTAmount(totalDiscount)}</p>
          </div>
          <ArrowDownRight className="w-8 h-8 text-emerald-500 opacity-60 shrink-0" />
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="কুপন কোড, অর্ডার, ফোন বা ইমেইল খুঁজুন..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="flex items-center bg-slate-100 rounded-xl p-1 text-xs font-semibold overflow-x-auto">
            <button
              type="button"
              onClick={() => setSelectedCoupon("ALL")}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                selectedCoupon === "ALL" ? "bg-white text-purple-600 shadow-xs font-bold" : "text-slate-500"
              }`}
            >
              সকল কুপন
            </button>
            {uniqueCoupons.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setSelectedCoupon(code)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap font-mono ${
                  selectedCoupon === code ? "bg-white text-purple-600 shadow-xs font-bold" : "text-slate-500"
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        {/* MOBILE CARDS (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
          ) : usages.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">কোনো কুপন ব্যবহারের রেকর্ড পাওয়া যায়নি।</div>
          ) : (
            usages.map((u) => (
              <div key={u.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-xs">
                      {u.coupon_code}
                    </span>
                    <p className="text-xs font-bold text-slate-800 mt-1.5">{u.customer_name}</p>
                    <p className="text-[11px] text-slate-500 font-mono">{u.user_email || u.user_phone || "-"}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-black text-base text-emerald-700">-{formatBDTAmount(u.discount_applied)}</p>
                    <Link href={`/dashboard/orders?search=${u.order_number}`} className="text-[11px] font-mono text-blue-600 hover:underline">
                      {u.order_number}
                    </Link>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400 font-mono">
                  <span>{u.used_at}</span>
                  <button
                    type="button"
                    disabled={actionLoading === u.id}
                    onClick={() => handleDeleteUsage(u.id, u.coupon_code)}
                    className="px-2.5 py-1 bg-rose-50 text-rose-700 rounded-md font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> মুছুন
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* DESKTOP TABLE (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">কুপন কোড</th>
                <th className="py-3 px-4">গ্রাহক</th>
                <th className="py-3 px-4">অর্ডার রেফারেন্স</th>
                <th className="py-3 px-4">ছাড় প্রয়োগ</th>
                <th className="py-3 px-4">ব্যবহারের সময়</th>
                <th className="py-3 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : usages.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400">কোনো রেকর্ড পাওয়া যায়নি।</td></tr>
              ) : (
                usages.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                        {u.coupon_code}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">
                      <span>{u.customer_name}</span>
                      <span className="block text-[10px] text-slate-400 font-mono">{u.user_email || u.user_phone || "-"}</span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold">
                      <Link href={`/dashboard/orders?search=${u.order_number}`} className="hover:underline text-blue-600">
                        {u.order_number}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-bold font-mono text-emerald-600 text-sm">
                      {formatBDTAmount(u.discount_applied)}
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">{u.used_at}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={actionLoading === u.id}
                        onClick={() => handleDeleteUsage(u.id, u.coupon_code)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Usage Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Plus className="w-5 h-5 text-purple-600" />
                কুপন ব্যবহার হিস্ট্রি যোগ করুন
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {optionsLoading ? (
              <div className="py-10 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
            ) : (
              <form onSubmit={handleCreateUsage} className="space-y-4 mt-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">কুপন নির্বাচন *</label>
                  <select
                    value={newUsage.coupon_id}
                    onChange={(e) => setNewUsage({ ...newUsage, coupon_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono bg-white"
                    required
                  >
                    {options.coupons.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} ({c.discount_type === "PERCENTAGE" ? `${c.discount_value}%` : `৳${c.discount_value}`})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">সংশ্লিষ্ট অর্ডার *</label>
                  <select
                    value={newUsage.order_id}
                    onChange={(e) => handleOrderChange(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono bg-white"
                    required
                  >
                    {options.orders.map((o) => (
                      <option key={o.id} value={o.id} disabled={o.has_coupon_usage}>
                        {o.order_number} ({o.customer_name}) - ৳{o.discount_amount} {o.has_coupon_usage ? "[ইতিমধ্যে ব্যবহৃত]" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ছাড়কৃত অর্থ (৳) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newUsage.discount_applied_amount}
                    onChange={(e) => setNewUsage({ ...newUsage, discount_applied_amount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold text-emerald-600"
                    required
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-lg cursor-pointer">
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading === "create_usage"}
                    className="px-4 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{actionLoading === "create_usage" ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
