"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CreditCard,
  Search,
  CheckCircle2,
  Clock,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Check,
  Ban,
  RotateCcw,
  FileSpreadsheet,
  Printer,
  Code2,
  X,
  Copy,
  Radio,
  Smartphone,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import {
  getBackendOrigin,
  formatBDTAmount,
  getGatewayStyle,
  getPaymentStatusStyle,
} from "@/components/dashboard/orders/types";

function OrdersPaymentsContent() {
  const searchParams = useSearchParams();
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("search") || "");
  const [appliedSearch, setAppliedSearch] = useState(searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "ALL");
  const [gatewayFilter, setGatewayFilter] = useState(searchParams.get("gateway") || "all");
  const [accountTypeFilter, setAccountTypeFilter] = useState(searchParams.get("account_type") || "all");
  const [receivingNumberFilter, setReceivingNumberFilter] = useState(searchParams.get("receiving_number") || "");
  const [dateFilter, setDateFilter] = useState("ALL");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [inspectPayment, setInspectPayment] = useState<any | null>(null);
  const [liveQueryResult, setLiveQueryResult] = useState<any | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (statusFilter && statusFilter !== "ALL") q.set("status", statusFilter);
      if (gatewayFilter && gatewayFilter !== "all") q.set("gateway", gatewayFilter);
      if (accountTypeFilter && accountTypeFilter !== "all") q.set("account_type", accountTypeFilter);
      if (receivingNumberFilter.trim()) q.set("receiving_number", receivingNumberFilter.trim());
      if (dateFilter && dateFilter !== "ALL") q.set("date_filter", dateFilter);

      const res: any = await apiClient.get(`/admin/payments${q.toString() ? `?${q.toString()}` : ""}`);
      if (res?.success && res.data) {
        setPayments(res.data);
        setSelectedIds([]);
      }
    } catch (err) {
      console.warn("Could not load /admin/payments:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, statusFilter, gatewayFilter, accountTypeFilter, receivingNumberFilter, dateFilter]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleApprove = async (id: string) => {
    setActionLoading(id);
    try {
      const res: any = await apiClient.post(`/admin/payments/${id}/approve`, {});
      if (res?.success) {
        showToast("✅ পেমেন্ট অনুমোদিত হয়েছে এবং বই সক্রিয় হয়েছে!");
        await loadPayments();
      } else {
        alert(res?.error?.message || "পেমেন্ট অনুমোদন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "পেমেন্ট অনুমোদন ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt("পেমেন্ট বাতিল (Reject) করার সুনির্দিষ্ট কারণ লিখুন (আবশ্যক):");
    if (reason === null) return;
    if (!reason.trim()) {
      alert("বাতিল করার সুনির্দিষ্ট কারণ উল্লেখ করা আবশ্যক।");
      return;
    }
    setActionLoading(id);
    try {
      const res: any = await apiClient.post(`/admin/payments/${id}/reject`, {
        reason: reason.trim(),
      });
      if (res?.success) {
        showToast("❌ পেমেন্ট বাতিল করা হয়েছে।");
        await loadPayments();
      } else {
        alert(res?.error?.message || "পেমেন্ট বাতিল ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "পেমেন্ট বাতিল ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRefundOrder = async (orderId: string, paymentId: string) => {
    const reason = prompt("পেমেন্ট রিফান্ড করার কারণ লিখুন:", "পেমেন্ট সেকশন থেকে অ্যাডমিন রিফান্ড");
    if (!reason) return;
    setActionLoading(paymentId);
    try {
      const res: any = await apiClient.post(`/admin/orders/${orderId}/refund`, { reason });
      if (res?.success) {
        showToast("🔄 রিফান্ড সম্পন্ন হয়েছে এবং বই অ্যাক্সেস বাতিল হয়েছে।");
        await loadPayments();
      } else {
        alert(res?.error?.message || "রিফান্ড ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "রিফান্ড ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleLiveQuery = async (payment: any) => {
    setActionLoading(`q_${payment.id}`);
    setLiveQueryResult(null);
    try {
      const res: any = await apiClient.post(`/admin/payments/${payment.payment_id}/query-gateway`, {});
      if (res?.success) {
        setInspectPayment(payment);
        setLiveQueryResult(res.data?.gateway_response || res.data);
      }
    } catch (err: any) {
      alert(err?.message || "গেটওয়ে স্ট্যাটাস যাচাই ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleBulkAction = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    let reason: string | undefined;
    if (bulkAction === "refund" || bulkAction === "reject") {
      const label = bulkAction === "refund" ? "বাল্ক রিফান্ডের" : "বাল্ক বাতিলের (Reject)";
      const r = prompt(`${label} সুনির্দিষ্ট কারণ লিখুন (আবশ্যক):`);
      if (!r || !r.trim()) {
        alert("কারণ উল্লেখ করা আবশ্যক।");
        return;
      }
      reason = r.trim();
    } else if (!confirm(`নির্বাচিত ${selectedIds.length}টি পেমেন্টে '${bulkAction}' করতে চান?`)) {
      return;
    }
    setActionLoading("bulk");
    try {
      const res: any = await apiClient.post("/admin/payments/bulk-action", {
        payment_ids: selectedIds,
        action: bulkAction,
        reason,
      });
      if (res?.success) {
        showToast(res.data?.message || "বাল্ক অ্যাকশন সম্পন্ন হয়েছে।");
        setBulkAction("");
        await loadPayments();
      }
    } catch (err: any) {
      alert(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportPaymentsCSV = () => {
    if (payments.length === 0) return;
    const headers = [
      "Payment ID",
      "Receipt Number",
      "TrxID",
      "Order #",
      "Customer",
      "Sender Phone",
      "Receiving Number",
      "Account Type",
      "Gateway",
      "Amount",
      "Status",
      "Submitted At",
      "Verified At",
      "Verified By",
      "Created",
    ];
    const rows = payments.map((p: any) => [
      p.payment_id,
      p.receipt_number || "-",
      p.transaction_id || "N/A",
      p.order_number || "N/A",
      p.customer_name || "-",
      p.sender_phone || "-",
      p.receiving_account_number || "-",
      p.account_type === "merchant" ? "Merchant" : p.account_type === "personal" ? "Personal" : p.account_type || "-",
      p.gateway,
      p.amount,
      p.status,
      p.submitted_at || "-",
      p.verified_at || "-",
      p.verified_by_name || "-",
      p.created_at,
    ]);
    exportToExcelCSV(`porasuna_payments_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

  const totalCollected = payments.filter((p) => p.status === "SUCCESS").reduce((s, p) => s + Number(p.amount || 0), 0);
  const pendingList = payments.filter((p) => p.status === "PENDING");
  const pendingSum = pendingList.reduce((s, p) => s + Number(p.amount || 0), 0);
  const failedCount = payments.filter((p) => p.status === "FAILED").length;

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
            <span className="text-[#0b836c]">পেমেন্ট ট্রানজ্যাকশন</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-pink-600 shrink-0" />
            <span>পেমেন্ট ট্রানজ্যাকশনসমূহ (bKash & Gateways)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">বিকাশ, নগদ ও ম্যানুয়াল সেন্ড মানি যাচাই, লাইভ গেটওয়ে কোয়েরি ও রিফান্ড</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/finance/receiving-numbers"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-[#075E59] font-semibold text-xs transition"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>নম্বরভিত্তিক কালেকশন</span>
          </Link>
          <button
            type="button"
            onClick={() => loadPayments()}
            className="p-2 border border-slate-200 text-slate-600 hover:text-blue-600 rounded-lg transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleExportPaymentsCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs transition cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>এক্সেল</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>প্রিন্ট</span>
          </button>

        </div>
      </div>

      <CommerceNavTabs />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">সফল আদায় (Success)</p>
          <p className="text-lg sm:text-2xl font-black text-emerald-700 mt-1 font-mono">{formatBDTAmount(totalCollected)}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-xs">
          <p className="text-[11px] font-semibold text-amber-700">পেন্ডিং যাচাই ({pendingList.length}টি)</p>
          <p className="text-lg sm:text-2xl font-black text-amber-600 mt-1 font-mono">{formatBDTAmount(pendingSum)}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">মোট রেকর্ড</p>
          <p className="text-lg sm:text-2xl font-black text-slate-900 mt-1">{payments.length} টি</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-xs">
          <p className="text-[11px] font-semibold text-rose-600">ব্যর্থ (Failed)</p>
          <p className="text-lg sm:text-2xl font-black text-rose-700 mt-1">{failedCount} টি</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="no-print p-3 sm:p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
            <div className="relative flex-1 lg:max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="পেমেন্ট ID, TrxID, অর্ডার # বা মোবাইল খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-pink-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="রিসিভিং নম্বর ফিল্টার..."
                value={receivingNumberFilter}
                onChange={(e) => setReceivingNumberFilter(e.target.value)}
                className="w-40 px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-mono bg-white focus:outline-none focus:border-emerald-500"
              />

              <select
                value={gatewayFilter}
                onChange={(e) => setGatewayFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
              >
                <option value="all">সকল গেটওয়ে</option>
                <option value="bkash">bKash (অনলাইন)</option>
                <option value="manual_bkash">Personal bKash</option>
                <option value="merchant_bkash">bKash Merchant</option>
                <option value="nagad">Nagad (অনলাইন)</option>
                <option value="manual_nagad">Personal Nagad</option>
                <option value="merchant_nagad">Nagad Merchant</option>
                <option value="manual_admin">Manual Admin</option>
                <option value="promo_free">Promo Free</option>
              </select>

              <select
                value={accountTypeFilter}
                onChange={(e) => setAccountTypeFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
              >
                <option value="all">সকল ধরন</option>
                <option value="personal">Personal</option>
                <option value="merchant">Merchant</option>
              </select>

              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
              >
                <option value="ALL">সব তারিখ</option>
                <option value="today">আজ</option>
                <option value="last_7_days">গত ৭ দিন</option>
                <option value="this_month">এ মাসে</option>
              </select>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold overflow-x-auto">
                {["ALL", "SUCCESS", "PENDING", "FAILED", "REFUNDED"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                      statusFilter === st ? "bg-white text-pink-600 shadow-xs font-bold" : "text-slate-600"
                    }`}
                  >
                    {st === "ALL" ? "সকল" : st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-pink-50 border border-pink-200 text-xs">
              <span className="font-bold text-pink-900">{selectedIds.length}টি পেমেন্ট নির্বাচিত</span>
              <div className="flex items-center gap-2">
                <select
                  value={bulkAction}
                  onChange={(e) => setBulkAction(e.target.value)}
                  className="px-2.5 py-1.5 border border-pink-300 rounded-lg bg-white text-xs font-semibold"
                >
                  <option value="">-- বাল্ক অ্যাকশন --</option>
                  <option value="approve">✅ অনুমোদন ও বই আনলক</option>
                  <option value="reject">❌ বাতিল (Reject)</option>
                  <option value="refund">🔄 রিফান্ড (Refund & Revoke)</option>
                </select>
                <button
                  type="button"
                  disabled={!bulkAction || actionLoading === "bulk"}
                  onClick={handleBulkAction}
                  className="px-3 py-1.5 rounded-lg bg-pink-600 text-white font-bold disabled:opacity-50 cursor-pointer"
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
          ) : payments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">কোনো পেমেন্ট পাওয়া যায়নি।</div>
          ) : (
            payments.map((p) => {
              const pst = getPaymentStatusStyle(p.status);
              const gws = getGatewayStyle(p.gateway);
              const isPending = p.status === "PENDING";
              const isSuccess = p.status === "SUCCESS";

              return (
                <div key={p.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                          )
                        }
                        className="mt-1 w-4 h-4 rounded"
                      />
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-xs text-slate-900 truncate">{p.payment_id}</p>
                        <Link href={`/dashboard/orders?search=${p.order_number}`} className="font-mono text-xs text-blue-600 font-semibold">
                          {p.order_number}
                        </Link>
                        <p className="text-xs font-semibold text-slate-800 mt-0.5">{p.customer_name}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono font-black text-base text-slate-900">{formatBDTAmount(p.amount)}</p>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${pst.cls}`}>
                        {p.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${gws.cls}`}>{gws.label}</span>
                    {p.account_type && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                        {p.account_type === "merchant" ? "Merchant" : "Personal"}
                      </span>
                    )}
                    {p.receipt_number && (
                      <span className="font-mono text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded">
                        {p.receipt_number}
                      </span>
                    )}
                    {p.transaction_id && p.transaction_id !== "-" && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(p.transaction_id);
                          showToast(`TrxID কপি হয়েছে: ${p.transaction_id}`);
                        }}
                        className="font-mono bg-white px-2 py-0.5 rounded border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>TrxID: {p.transaction_id}</span>
                        <Copy className="w-2.5 h-2.5" />
                      </button>
                    )}
                    {p.sender_phone && p.sender_phone !== "-" && (
                      <span className="font-mono text-slate-700">প্রেরক: {p.sender_phone}</span>
                    )}
                    {p.receiving_account_number && p.receiving_account_number !== "-" && (
                      <span className="font-mono bg-emerald-50 text-[#075E59] border border-emerald-200 px-2 py-0.5 rounded font-bold">
                        রিসিভিং: {p.receiving_account_number}
                      </span>
                    )}
                    {p.rejection_reason && (
                      <span className="text-[10px] text-rose-700 font-semibold">
                        কারণ: {p.rejection_reason}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setInspectPayment(p);
                        setLiveQueryResult(null);
                      }}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>JSON</span>
                    </button>
                    {p.gateway === "bkash" && (
                      <button
                        type="button"
                        disabled={actionLoading === `q_${p.id}`}
                        onClick={() => handleLiveQuery(p)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-pink-50 text-pink-700 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>Live Check</span>
                      </button>
                    )}
                    {isPending && (
                      <>
                        <button
                          type="button"
                          disabled={actionLoading === p.id}
                          onClick={() => handleApprove(p.id)}
                          className="flex-1 min-h-[36px] px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>অনুমোদন</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionLoading === p.id}
                          onClick={() => handleReject(p.id)}
                          className="min-h-[36px] px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {isSuccess && (
                      <button
                        type="button"
                        disabled={actionLoading === p.id}
                        onClick={() => handleRefundOrder(p.order_id, p.id)}
                        className="min-h-[36px] px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>রিফান্ড</span>
                      </button>
                    )}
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
                    checked={payments.length > 0 && selectedIds.length === payments.length}
                    onChange={() =>
                      setSelectedIds(selectedIds.length === payments.length ? [] : payments.map((p) => p.id))
                    }
                    className="w-4 h-4 rounded"
                  />
                </th>
                <th className="py-3 px-3">পেমেন্ট আইডি</th>
                <th className="py-3 px-3">অর্ডার ও গ্রাহক</th>
                <th className="py-3 px-3">গেটওয়ে / রিসিভিং নম্বর</th>
                <th className="py-3 px-3">TrxID / প্রেরক</th>
                <th className="py-3 px-3">পরিমাণ</th>
                <th className="py-3 px-3">স্ট্যাটাস</th>
                <th className="py-3 px-3">তারিখ / ভেরিফাইড</th>
                <th className="py-3 px-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : payments.length === 0 ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">কোনো পেমেন্ট পাওয়া যায়নি।</td></tr>
              ) : (
                payments.map((p) => {
                  const pst = getPaymentStatusStyle(p.status);
                  const gws = getGatewayStyle(p.gateway);
                  const isSuccess = p.status === "SUCCESS";
                  const isPending = p.status === "PENDING";

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                            )
                          }
                          className="w-4 h-4 rounded"
                        />
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900 text-[11px]">
                        <div>{p.payment_id}</div>
                        {p.receipt_number && (
                          <div className="text-[10px] font-semibold text-blue-600 mt-0.5">{p.receipt_number}</div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <Link href={`/dashboard/orders?search=${p.order_number}`} className="font-mono font-bold text-blue-600 hover:underline block">
                          {p.order_number}
                        </Link>
                        <span className="font-semibold text-slate-800 block">{p.customer_name}</span>
                        <span className="text-[10px] text-slate-400">{p.customer_email || p.customer_phone}</span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${gws.cls}`}>{gws.label}</span>
                          {p.account_type && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                              {p.account_type === "merchant" ? "Merchant" : "Personal"}
                            </span>
                          )}
                        </div>
                        {p.receiving_account_number && p.receiving_account_number !== "-" && (
                          <div className="mt-1 font-mono text-[10px] font-bold text-[#075E59] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded inline-block">
                            রিসিভ: {p.receiving_account_number}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <span className="font-bold text-slate-800 block">{p.transaction_id || "-"}</span>
                        {p.sender_phone && p.sender_phone !== "-" && (
                          <span className="text-[10px] text-slate-500">Tel: {p.sender_phone}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-bold font-mono text-slate-900 text-sm">
                        {formatBDTAmount(p.amount)}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${pst.cls}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[10px] text-slate-500">
                        <div>জমা: {p.submitted_at || p.created_at}</div>
                        {p.verified_at && (
                          <div className="text-emerald-600">
                            ✓ {p.verified_at}
                            {p.verified_by_name ? ` (${p.verified_by_name})` : ""}
                          </div>
                        )}
                        {p.rejected_at && (
                          <div className="text-rose-600" title={p.rejection_reason || ""}>
                            ✕ {p.rejected_at}
                            {p.rejection_reason ? ` — ${p.rejection_reason}` : ""}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectPayment(p);
                            setLiveQueryResult(null);
                          }}
                          className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          title="Raw Gateway JSON দেখুন"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                        </button>
                        {p.gateway === "bkash" && (
                          <button
                            type="button"
                            disabled={actionLoading === `q_${p.id}`}
                            onClick={() => handleLiveQuery(p)}
                            className="p-1.5 rounded bg-pink-50 hover:bg-pink-100 text-pink-700 cursor-pointer"
                            title="bKash লাইভ স্ট্যাটাস কোয়েরি"
                          >
                            <Radio className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isPending && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoading === p.id}
                              onClick={() => handleApprove(p.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded text-xs font-semibold cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionLoading === p.id}
                              onClick={() => handleReject(p.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded text-xs font-semibold cursor-pointer"
                            >
                              <Ban className="w-3 h-3" />
                            </button>
                          </>
                        )}
                        {isSuccess && (
                          <button
                            type="button"
                            disabled={actionLoading === p.id}
                            onClick={() => handleRefundOrder(p.order_id, p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-50 text-purple-700 hover:bg-purple-100 rounded text-xs font-semibold cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Refund</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Raw Gateway Response & Live Query Inspector Modal */}
      {inspectPayment && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">গেটওয়ে রেসপন্স (Raw JSON)</h3>
                <p className="text-[11px] font-mono text-slate-500">{inspectPayment.payment_id}</p>
              </div>
              <button type="button" onClick={() => setInspectPayment(null)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <p className="font-bold text-slate-700 mb-1">সংরক্ষিত গেটওয়ে ডেটা:</p>
                <pre className="bg-slate-900 text-sky-300 p-3 rounded-xl font-mono text-[11px] overflow-x-auto max-h-60">
                  {JSON.stringify(inspectPayment.raw_gateway_response || {}, null, 2)}
                </pre>
              </div>
              {liveQueryResult && (
                <div>
                  <p className="font-bold text-pink-700 mb-1">লাইভ গেটওয়ে স্ট্যাটাস রেসপন্স:</p>
                  <pre className="bg-slate-950 text-emerald-300 p-3 rounded-xl font-mono text-[11px] overflow-x-auto max-h-48">
                    {JSON.stringify(liveQueryResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrdersPaymentsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500 text-xs">লোডিং পেমেন্ট...</div>}>
      <OrdersPaymentsContent />
    </Suspense>
  );
}
