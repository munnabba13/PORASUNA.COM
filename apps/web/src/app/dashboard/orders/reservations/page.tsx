"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Ticket,
  Clock,
  Search,
  RefreshCw,
  ExternalLink,
  ChevronRight,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Plus,
  X,
  Check,
  TimerReset,
  FileSpreadsheet,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import { getBackendOrigin } from "@/components/dashboard/orders/types";

export default function CouponReservationsPage() {
  const [reservations, setReservations] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [appliedSearch, setAppliedSearch] = useState<string>("");
  const [filterState, setFilterState] = useState<"ALL" | "ACTIVE" | "EXPIRED">("ALL");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [options, setOptions] = useState<{ coupons: any[]; users: any[] }>({ coupons: [], users: [] });
  const [newReservation, setNewReservation] = useState({
    coupon_id: "",
    coupon_code: "",
    user_id: "",
    user_email: "",
    duration_minutes: 15,
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadReservations = useCallback(async () => {
    setLoading(true);
    try {
      const q = appliedSearch.trim() ? `?search=${encodeURIComponent(appliedSearch.trim())}` : "";
      const res: any = await apiClient.get(`/admin/coupon-reservations${q}`);
      if (res?.success && res.data) {
        setReservations(res.data);
      }
    } catch (err) {
      console.error("Failed to load coupon reservations:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch]);

  useEffect(() => {
    loadReservations();
  }, [loadReservations]);

  const loadOptions = async () => {
    try {
      const res: any = await apiClient.get("/admin/coupon-reservations/options");
      if (res?.success && res.data) {
        setOptions(res.data);
        setNewReservation((prev) => ({
          ...prev,
          coupon_id: prev.coupon_id || res.data.coupons?.[0]?.id || "",
          user_id: prev.user_id || res.data.users?.[0]?.id || "",
        }));
      }
    } catch (err) {
      console.error("Failed to load options:", err);
    }
  };

  const handleOpenAddModal = () => {
    setShowAddModal(true);
    loadOptions();
  };

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReservation.coupon_id && !newReservation.coupon_code) {
      alert("অনুগ্রহ করে একটি কুপন নির্বাচন করুন।");
      return;
    }
    if (!newReservation.user_id && !newReservation.user_email) {
      alert("অনুগ্রহ করে একজন গ্রাহক নির্বাচন করুন।");
      return;
    }
    setActionLoading("create_reservation");
    try {
      const res: any = await apiClient.post("/admin/coupon-reservations", newReservation);
      if (res?.success) {
        showToast(`✅ ${res.data.message || "রিজার্ভেশন যুক্ত হয়েছে।"}`);
        setShowAddModal(false);
        await loadReservations();
      } else {
        alert(res?.error?.message || "রিজার্ভেশন তৈরি ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleClearExpired = async () => {
    if (!confirm("সকল মেয়াদোত্তীর্ণ কুপন স্লট মুছে ফেলতে চান?")) return;
    setActionLoading("clear_all");
    try {
      const res: any = await apiClient.post("/admin/coupon-reservations/clear-expired", {});
      if (res?.success) {
        showToast(`✅ ${res.data.message || "মেয়াদোত্তীর্ণ স্লট মুক্ত করা হয়েছে।"}`);
        await loadReservations();
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExtendReservation = async (id: string) => {
    setActionLoading(`ext_${id}`);
    try {
      const res: any = await apiClient.post(`/admin/coupon-reservations/${id}/extend`, { minutes: 15 });
      if (res?.success) {
        showToast(`⏱️ ${res.data.message}`);
        await loadReservations();
      }
    } catch (err: any) {
      alert(err?.message || "মেয়াদ বাড়ানো যায়নি।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleReleaseReservation = async (id: string, code: string) => {
    if (!confirm(`কুপন ${code} এর এই রিজার্ভেশন স্লটটি মুক্ত করে দিতে চান?`)) return;
    setActionLoading(id);
    try {
      const res: any = await apiClient.delete(`/admin/coupon-reservations/${id}`);
      if (res?.success) {
        showToast(`✅ কুপন ${code} এর স্লট মুক্ত করা হয়েছে।`);
        await loadReservations();
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportCSV = () => {
    if (reservations.length === 0) return;
    const headers = ["Coupon", "Customer", "Email", "Phone", "Reserved Until", "Status", "Remaining Min", "Created"];
    const rows = reservations.map((r) => [
      r.coupon_code,
      r.customer_name,
      r.user_email || "-",
      r.customer_phone || "-",
      r.reserved_until,
      r.is_expired ? "EXPIRED" : "ACTIVE",
      r.remaining_minutes,
      r.created_at,
    ]);
    exportToExcelCSV(`porasuna_coupon_reservations_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

  const filteredList = reservations.filter((r) => {
    if (filterState === "ACTIVE") return !r.is_expired;
    if (filterState === "EXPIRED") return r.is_expired;
    return true;
  });

  const activeCount = reservations.filter((r) => !r.is_expired).length;
  const expiredCount = reservations.filter((r) => r.is_expired).length;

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
            <span className="text-[#0b836c]">স্লট রিজার্ভেশন</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-6 h-6 text-purple-600 shrink-0" />
            <span>কুপন স্লট রিজার্ভেশন (Reservations)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">১৫ মিনিটের অস্থায়ী কুপন লক, মেয়াদ বৃদ্ধি ও মেয়াদোত্তীর্ণ স্লট মুক্তি</p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button type="button" onClick={() => loadReservations()} className="p-2 border border-slate-200 text-slate-600 hover:text-purple-600 rounded-lg cursor-pointer">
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
            onClick={handleClearExpired}
            disabled={actionLoading === "clear_all" || expiredCount === 0}
            className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs flex items-center gap-1.5 border border-rose-200 disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>মেয়াদোত্তীর্ণ মুক্ত ({expiredCount})</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-3.5 py-2 rounded-lg bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>রিজার্ভেশন যোগ</span>
          </button>

        </div>
      </div>

      <CommerceNavTabs />

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs">
          <p className="text-[11px] text-slate-500 font-semibold">মোট লক</p>
          <p className="text-lg sm:text-2xl font-bold text-slate-900 mt-1">{reservations.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-xs">
          <p className="text-[11px] text-emerald-700 font-semibold">সক্রিয় লক</p>
          <p className="text-lg sm:text-2xl font-bold text-emerald-700 mt-1">{activeCount}</p>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 p-4 shadow-xs">
          <p className="text-[11px] text-rose-600 font-semibold">মেয়াদোত্তীর্ণ</p>
          <p className="text-lg sm:text-2xl font-bold text-rose-700 mt-1">{expiredCount}</p>
        </div>
      </div>

      {/* Main Container */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="কুপন কোড, ফোন বা ইমেইল খুঁজুন..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="flex items-center bg-slate-100 rounded-xl p-1 text-xs font-semibold">
            {(["ALL", "ACTIVE", "EXPIRED"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterState(st)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  filterState === st ? "bg-white text-purple-600 shadow-xs font-bold" : "text-slate-500"
                }`}
              >
                {st === "ALL" ? "সকল" : st === "ACTIVE" ? "সক্রিয় লক" : "মেয়াদোত্তীর্ণ"}
              </button>
            ))}
          </div>
        </div>

        {/* MOBILE CARDS (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
          ) : filteredList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">কোনো কুপন রিজার্ভেশন পাওয়া যায়নি।</div>
          ) : (
            filteredList.map((r) => (
              <div key={r.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-xs">
                      {r.coupon_code}
                    </span>
                    <p className="text-xs font-bold text-slate-800 mt-1.5">{r.customer_name}</p>
                    <p className="text-[11px] text-slate-500 font-mono">{r.user_email || r.customer_phone || "-"}</p>
                  </div>
                  {r.is_expired ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                      মেয়াদোত্তীর্ণ
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      <Clock className="w-3 h-3 animate-pulse" />
                      {r.remaining_minutes} মি. বাকি
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono text-slate-500">মেয়াদ শেষ: {r.reserved_until}</div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={actionLoading === `ext_${r.id}`}
                    onClick={() => handleExtendReservation(r.id)}
                    className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <TimerReset className="w-3.5 h-3.5" /> +১৫ মি. বাড়ান
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading === r.id}
                    onClick={() => handleReleaseReservation(r.id, r.coupon_code)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> মুক্ত করুন
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* DESKTOP TABLE (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">কুপন কোড</th>
                <th className="py-3 px-4">গ্রাহক / ইউজার</th>
                <th className="py-3 px-4">লক মেয়াদ</th>
                <th className="py-3 px-4">অবস্থা</th>
                <th className="py-3 px-4">তৈরির তারিখ</th>
                <th className="py-3 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : filteredList.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400">কোনো রিজার্ভেশন পাওয়া যায়নি।</td></tr>
              ) : (
                filteredList.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                        {r.coupon_code}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">
                      <span>{r.customer_name}</span>
                      <span className="block text-[10px] text-slate-400 font-mono">{r.user_email || r.customer_phone || "-"}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{r.reserved_until}</td>
                    <td className="py-3 px-4">
                      {r.is_expired ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                          মেয়াদোত্তীর্ণ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <Clock className="w-3 h-3 animate-pulse" />
                          সক্রিয় ({r.remaining_minutes} মি.)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">{r.created_at}</td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={actionLoading === `ext_${r.id}`}
                        onClick={() => handleExtendReservation(r.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-md cursor-pointer"
                      >
                        <TimerReset className="w-3 h-3" /> +15m
                      </button>
                      <button
                        type="button"
                        disabled={actionLoading === r.id}
                        onClick={() => handleReleaseReservation(r.id, r.coupon_code)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Release
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Reservation Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Plus className="w-5 h-5 text-purple-600" />
                কুপন স্লট রিজার্ভেশন যোগ করুন
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateReservation} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">কুপন নির্বাচন *</label>
                <select
                  value={newReservation.coupon_id}
                  onChange={(e) => setNewReservation({ ...newReservation, coupon_id: e.target.value, coupon_code: "" })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono bg-white"
                >
                  {options.coupons.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} ({c.discount_type === "PERCENTAGE" ? `${c.discount_value}%` : `৳${c.discount_value}`})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">গ্রাহক নির্বাচন *</label>
                <select
                  value={newReservation.user_id}
                  onChange={(e) => setNewReservation({ ...newReservation, user_id: e.target.value, user_email: "" })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {options.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name ? `${u.name} (${u.email || u.phone})` : u.email || u.phone}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">লক সময়কাল (মিনিট)</label>
                <div className="flex flex-wrap items-center gap-2">
                  {[15, 30, 60, 120].map((mins) => (
                    <button
                      type="button"
                      key={mins}
                      onClick={() => setNewReservation({ ...newReservation, duration_minutes: mins })}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer border ${
                        newReservation.duration_minutes === mins
                          ? "bg-purple-50 border-purple-300 text-purple-700"
                          : "border-slate-200 text-slate-600"
                      }`}
                    >
                      {mins} মি.
                    </button>
                  ))}
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    value={newReservation.duration_minutes}
                    onChange={(e) =>
                      setNewReservation({ ...newReservation, duration_minutes: parseInt(e.target.value) || 15 })
                    }
                    className="w-20 px-2 py-1.5 border border-slate-200 rounded-lg font-mono text-center"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-lg cursor-pointer">
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "create_reservation"}
                  className="px-4 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{actionLoading === "create_reservation" ? "যুক্ত হচ্ছে..." : "নিশ্চিত করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
