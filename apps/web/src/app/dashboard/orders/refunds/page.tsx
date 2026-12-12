"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  RotateCcw,
  Search,
  CheckCircle2,
  ChevronRight,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Plus,
  Trash2,
  X,
  Check,
  Ban,
  FileSpreadsheet,
  Printer,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import { getBackendOrigin, formatBDTAmount, getRefundStatusStyle } from "@/components/dashboard/orders/types";

export default function RefundsPage() {
  const [refunds, setRefunds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [options, setOptions] = useState<{ orders: any[] }>({ orders: [] });
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [newRefund, setNewRefund] = useState({
    order_id: "",
    payment_id: "",
    amount: "",
    reason: "গ্রাহকের অনুরোধে রিফান্ড প্রদান",
    status: "COMPLETED",
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadRefunds = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (statusFilter && statusFilter !== "ALL") q.set("status", statusFilter);

      const res: any = await apiClient.get(`/admin/refunds${q.toString() ? `?${q.toString()}` : ""}`);
      if (res?.success && res.data) {
        setRefunds(res.data);
      }
    } catch (err) {
      console.warn("Could not load /admin/refunds:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, statusFilter]);

  useEffect(() => {
    loadRefunds();
  }, [loadRefunds]);

  const loadOptions = async () => {
    setOptionsLoading(true);
    try {
      const res: any = await apiClient.get("/admin/refunds/options");
      if (res?.success && res.data) {
        setOptions(res.data);
        const firstOrd = res.data.orders?.[0];
        if (firstOrd) {
          setNewRefund((prev) => ({
            ...prev,
            order_id: prev.order_id || firstOrd.id,
            payment_id: prev.payment_id || firstOrd.payment_id || "",
            amount: prev.amount || String(firstOrd.payable_amount || "0"),
          }));
        }
      }
    } catch (err) {
      console.error("Failed to load refund options:", err);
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
    setNewRefund((prev) => ({
      ...prev,
      order_id: orderId,
      payment_id: ord?.payment_id || "",
      amount: ord ? String(ord.payable_amount || "0") : prev.amount,
    }));
  };

  const handleCreateRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRefund.order_id) {
      alert("অনুগ্রহ করে একটি অর্ডার নির্বাচন করুন।");
      return;
    }
    setActionLoading("create_refund");
    try {
      const res: any = await apiClient.post("/admin/refunds", {
        order_id: newRefund.order_id,
        payment_id: newRefund.payment_id || undefined,
        amount: newRefund.amount ? parseFloat(newRefund.amount) : undefined,
        reason: newRefund.reason,
        status: newRefund.status,
      });
      if (res?.success) {
        showToast(`✅ ${res.data.message || "পেমেন্ট রিফান্ড সংরক্ষিত হয়েছে।"}`);
        setShowAddModal(false);
        await loadRefunds();
      } else {
        alert(res?.error?.message || "রিফান্ড তৈরি ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleApproveRefund = async (id: string) => {
    if (!confirm("রিফান্ডটি অনুমোদন করতে চান? এতে অর্ডারটি REFUNDED হবে এবং শিক্ষার্থীর বই অ্যাক্সেস বাতিল হবে।")) return;
    setActionLoading(id);
    try {
      const res: any = await apiClient.post(`/admin/refunds/${id}/approve`, {});
      if (res?.success) {
        showToast(`✅ ${res.data.message}`);
        await loadRefunds();
      } else {
        alert(res?.error?.message || "রিফান্ড অনুমোদন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectRefund = async (id: string) => {
    if (!confirm("এই পেন্ডিং রিফান্ড অনুরোধটি বাতিল (Reject) করতে চান?")) return;
    setActionLoading(id);
    try {
      const res: any = await apiClient.post(`/admin/refunds/${id}/reject`, {});
      if (res?.success) {
        showToast(`❌ ${res.data.message}`);
        await loadRefunds();
      } else {
        alert(res?.error?.message || "রিফান্ড বাতিল ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteRefund = async (id: string, refId: string) => {
    if (!confirm(`আপনি কি নিশ্চিত যে রিফান্ড '${refId}' রেকর্ডটি মুছে ফেলতে চান?`)) return;
    setActionLoading(id);
    try {
      const res: any = await apiClient.delete(`/admin/refunds/${id}`);
      if (res?.success) {
        showToast(`✅ রিফান্ড ${refId} মুছে ফেলা হয়েছে।`);
        await loadRefunds();
      } else {
        alert(res?.error?.message || "রিফান্ড মুছে ফেলা যায়নি।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportCSV = () => {
    if (refunds.length === 0) return;
    const headers = ["Refund ID", "Order #", "Customer", "Amount", "Reason", "Approved By", "Status", "Date"];
    const rows = refunds.map((r) => [
      r.gateway_refund_id,
      r.order_number,
      r.customer_name || "-",
      r.amount,
      r.reason,
      r.approved_by,
      r.status,
      r.created_at,
    ]);
    exportToExcelCSV(`porasuna_refunds_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

  const completedRefundSum = refunds
    .filter((r) => r.status === "COMPLETED")
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const pendingCount = refunds.filter((r) => r.status === "PENDING").length;

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 flex-1 min-w-0">
      {toastMessage && (
        <div className="fixed bottom-5 right-5 left-5 sm:left-auto z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <Link href="/dashboard/orders" className="hover:text-[#0b836c]">ই-কমার্স ও পেমেন্ট</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-[#0b836c]">পেমেন্ট রিফান্ড</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <RotateCcw className="w-6 h-6 text-rose-600 shrink-0" />
            <span>পেমেন্ট রিফান্ডসমূহ (Refunds)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">রিফান্ড অনুমোদন/বাতিল ও স্বয়ংক্রিয়ভাবে শিক্ষার্থীর বই অ্যাক্সেস প্রত্যাহার</p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button type="button" onClick={() => loadRefunds()} className="p-2 border border-slate-200 text-slate-600 hover:text-rose-600 rounded-lg cursor-pointer">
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
            onClick={() => window.print()}
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white font-semibold text-xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>প্রিন্ট</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>রিফান্ড যোগ করুন</span>
          </button>

        </div>
      </div>

      <CommerceNavTabs />

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">মোট কেস</p>
          <p className="text-lg sm:text-2xl font-bold text-slate-900 mt-1">{refunds.length} টি</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-xs">
          <p className="text-[11px] font-semibold text-rose-600">সম্পন্ন রিফান্ড</p>
          <p className="text-lg sm:text-2xl font-bold text-rose-600 mt-1 font-mono">{formatBDTAmount(completedRefundSum)}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-xs">
          <p className="text-[11px] font-semibold text-amber-700">পেন্ডিং অনুরোধ</p>
          <p className="text-lg sm:text-2xl font-bold text-amber-600 mt-1">{pendingCount} টি</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="no-print p-3 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="অর্ডার #, রিফান্ড ID, গ্রাহক বা কারণ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="flex items-center bg-slate-100 rounded-xl p-1 text-xs font-semibold overflow-x-auto">
            {[
              { id: "ALL", label: "সকল" },
              { id: "COMPLETED", label: "সম্পন্ন" },
              { id: "PENDING", label: "পেন্ডিং" },
              { id: "REJECTED", label: "বাতিল (Rejected)" },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                  statusFilter === st.id ? "bg-white text-rose-600 shadow-xs font-bold" : "text-slate-500"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* MOBILE CARDS (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
          ) : refunds.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">কোনো রিফান্ড রেকর্ড পাওয়া যায়নি।</div>
          ) : (
            refunds.map((r) => {
              const rst = getRefundStatusStyle(r.status);
              const isPending = r.status === "PENDING";
              return (
                <div key={r.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link href={`/dashboard/orders?search=${r.order_number}`} className="font-mono font-bold text-sm text-blue-600 hover:underline">
                        {r.order_number}
                      </Link>
                      <p className="text-[11px] font-mono text-slate-600">{r.gateway_refund_id}</p>
                      <p className="text-xs font-semibold text-slate-800 mt-0.5">{r.customer_name}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-black text-base text-rose-600">{formatBDTAmount(r.amount)}</p>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${rst.cls}`}>
                        {r.status}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded-lg">{r.reason}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400 font-mono">{r.created_at}</span>
                    <div className="flex items-center gap-2">
                      {isPending && (
                        <>
                          <button
                            type="button"
                            disabled={actionLoading === r.id}
                            onClick={() => handleApproveRefund(r.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> অনুমোদন
                          </button>
                          <button
                            type="button"
                            disabled={actionLoading === r.id}
                            onClick={() => handleRejectRefund(r.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" /> বাতিল
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={actionLoading === r.id}
                        onClick={() => handleDeleteRefund(r.id, r.gateway_refund_id)}
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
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
                <th className="py-3 px-4">অর্ডার ও গ্রাহক</th>
                <th className="py-3 px-4">রিফান্ড আইডি</th>
                <th className="py-3 px-4">পরিমাণ</th>
                <th className="py-3 px-4">কারণ</th>
                <th className="py-3 px-4">অনুমোদনকারী</th>
                <th className="py-3 px-4">স্ট্যাটাস</th>
                <th className="py-3 px-4">তারিখ</th>
                <th className="py-3 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={8} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : refunds.length === 0 ? (
                <tr><td colSpan={8} className="py-8 text-center text-slate-400">কোনো রিফান্ড রেকর্ড পাওয়া যায়নি।</td></tr>
              ) : (
                refunds.map((r) => {
                  const rst = getRefundStatusStyle(r.status);
                  const isPending = r.status === "PENDING";
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4">
                        <Link href={`/dashboard/orders?search=${r.order_number}`} className="font-mono font-bold text-blue-600 hover:underline block">
                          {r.order_number}
                        </Link>
                        <span className="text-[11px] font-semibold text-slate-800">{r.customer_name}</span>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700">{r.gateway_refund_id}</td>
                      <td className="py-3 px-4 font-bold font-mono text-rose-600 text-sm">{formatBDTAmount(r.amount)}</td>
                      <td className="py-3 px-4 text-slate-700 max-w-xs truncate" title={r.reason}>{r.reason}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{r.approved_by}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${rst.cls}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">{r.created_at}</td>
                      <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                        {isPending && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoading === r.id}
                              onClick={() => handleApproveRefund(r.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-1 rounded-md cursor-pointer"
                            >
                              <Check className="w-3 h-3" /> Approve
                            </button>
                            <button
                              type="button"
                              disabled={actionLoading === r.id}
                              onClick={() => handleRejectRefund(r.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-md cursor-pointer"
                            >
                              <Ban className="w-3 h-3" /> Reject
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={actionLoading === r.id}
                          onClick={() => handleDeleteRefund(r.id, r.gateway_refund_id)}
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

      {/* Add Refund Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-rose-600" />
                পেমেন্ট রিফান্ড যোগ করুন
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {optionsLoading ? (
              <div className="py-10 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
            ) : (
              <form onSubmit={handleCreateRefund} className="space-y-4 mt-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">রিফান্ডযোগ্য অর্ডার *</label>
                  <select
                    value={newRefund.order_id}
                    onChange={(e) => handleOrderChange(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono bg-white"
                    required
                  >
                    {options.orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_number} ({o.customer_name}) - ৳{o.payable_amount} [{o.order_status}]
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">রিফান্ডের পরিমাণ (৳) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newRefund.amount}
                    onChange={(e) => setNewRefund({ ...newRefund, amount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold text-rose-600"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">রিফান্ডের কারণ *</label>
                  <textarea
                    rows={2}
                    value={newRefund.reason}
                    onChange={(e) => setNewRefund({ ...newRefund, reason: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">রিফান্ড স্ট্যাটাস</label>
                  <select
                    value={newRefund.status}
                    onChange={(e) => setNewRefund({ ...newRefund, status: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="COMPLETED">সম্পন্ন (COMPLETED) - তাৎক্ষণিক অ্যাক্সেস বাতিল</option>
                    <option value="PENDING">পেন্ডিং (PENDING) - যাচাইকরণ অপেক্ষমাণ</option>
                    <option value="REJECTED">বাতিল (REJECTED)</option>
                  </select>
                </div>

                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-2 text-[11px] text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p>
                    <strong>সতর্কতা:</strong> স্ট্যাটাস COMPLETED রাখলে অর্ডার &ldquo;REFUNDED&rdquo; হবে এবং শিক্ষার্থীর বই অ্যাক্সেস স্বয়ংক্রিয়ভাবে বাতিল হবে।
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-lg cursor-pointer">
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading === "create_refund"}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{actionLoading === "create_refund" ? "প্রসেস হচ্ছে..." : "রিফান্ড নিশ্চিত করুন"}</span>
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
