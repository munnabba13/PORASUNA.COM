"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Percent,
  Search,
  RefreshCw,
  ChevronRight,
  FileSpreadsheet,
  CheckCircle2,
  XCircle,
  SlidersHorizontal,
  Wallet,
  X,
  Check,
  History,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import { formatBDTAmount } from "@/components/dashboard/orders/types";

export default function AdminCommissionsPage() {
  const [activeTab, setActiveTab] = useState<"LEDGER" | "REPORTS" | "PAYOUTS">("LEDGER");
  const [reportSubTab, setReportSubTab] = useState<"partner_wise" | "coupon_wise" | "product_wise" | "date_wise">("partner_wise");

  const [summary, setSummary] = useState<any>({});
  const [commissions, setCommissions] = useState<any[]>([]);
  const [reports, setReports] = useState<any>({});
  const [payouts, setPayouts] = useState<any[]>([]);
  const [partners, setPartners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [partnerFilter, setPartnerFilter] = useState("ALL");

  // Adjustment / Approval Modal
  const [adjustModalRec, setAdjustModalRec] = useState<any | null>(null);
  const [adjustType, setAdjustType] = useState("STATUS_CHANGE");
  const [adjustStatus, setAdjustStatus] = useState("APPROVED");
  const [adjustDelta, setAdjustDelta] = useState("0");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustSaving, setAdjustSaving] = useState(false);

  // Payout Settle Modal
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [payoutPartnerId, setPayoutPartnerId] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("BKASH");
  const [payoutAccount, setPayoutAccount] = useState("");
  const [payoutTrxRef, setPayoutTrxRef] = useState("");
  const [payoutNotes, setPayoutNotes] = useState("");
  const [payoutSaving, setPayoutSaving] = useState(false);

  const [historyModalRec, setHistoryModalRec] = useState<any | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (searchQuery.trim()) q.set("search", searchQuery.trim());
      if (statusFilter !== "ALL") q.set("status", statusFilter);
      if (partnerFilter !== "ALL") q.set("partner_id", partnerFilter);

      const [commRes, repRes, payRes, partRes]: any[] = await Promise.all([
        apiClient.get(`/admin/commissions${q.toString() ? `?${q.toString()}` : ""}`),
        apiClient.get(`/admin/reports/commissions${partnerFilter !== "ALL" ? `?partner_id=${partnerFilter}` : ""}`),
        apiClient.get(`/admin/payouts${partnerFilter !== "ALL" ? `?partner_id=${partnerFilter}` : ""}`),
        apiClient.get("/admin/partners"),
      ]);

      if (commRes?.success && commRes.data) {
        setSummary(commRes.data.summary || {});
        setCommissions(commRes.data.commissions || []);
      }
      if (repRes?.success && repRes.data) {
        setReports(repRes.data);
      }
      if (payRes?.success && Array.isArray(payRes.data)) {
        setPayouts(payRes.data);
      }
      if (partRes?.success && Array.isArray(partRes.data)) {
        setPartners(partRes.data);
      }
    } catch (err) {
      console.warn("Failed loading commission data:", err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, partnerFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openAdjustModal = (rec: any, presetStatus?: string) => {
    setAdjustModalRec(rec);
    setAdjustType("STATUS_CHANGE");
    setAdjustStatus(presetStatus || rec.status);
    setAdjustDelta("0");
    setAdjustReason("");
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModalRec || !adjustReason.trim()) {
      alert("কারণ (Reason) উল্লেখ করা আবশ্যক।");
      return;
    }
    setAdjustSaving(true);
    try {
      const res: any = await apiClient.post(`/admin/commissions/${adjustModalRec.id}/adjust`, {
        adjustment_type: adjustType,
        amount_delta: parseFloat(adjustDelta || "0"),
        new_status: adjustStatus,
        reason: adjustReason.trim(),
      });
      if (res?.success) {
        showToast(res.data?.message || "কমিশন আপডেট হয়েছে।");
        setAdjustModalRec(null);
        await loadAll();
      } else {
        alert(res?.message || "আপডেট ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে।");
    } finally {
      setAdjustSaving(false);
    }
  };

  const handleSettlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutPartnerId) {
      alert("পার্টনার নির্বাচন করুন।");
      return;
    }
    setPayoutSaving(true);
    try {
      const res: any = await apiClient.post("/admin/payouts/settle", {
        partner_id: payoutPartnerId,
        payment_method: payoutMethod,
        account_number: payoutAccount.trim(),
        transaction_reference: payoutTrxRef.trim(),
        notes: payoutNotes.trim(),
      });
      if (res?.success) {
        showToast(res.data?.message || "পেআউট সম্পন্ন হয়েছে।");
        setShowPayoutModal(false);
        setPayoutTrxRef("");
        setPayoutNotes("");
        await loadAll();
      } else {
        alert(res?.message || "পেআউট ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "পেআউট করতে সমস্যা হয়েছে।");
    } finally {
      setPayoutSaving(false);
    }
  };

  const handleExportCsv = async (type: string) => {
    try {
      const q = new URLSearchParams({ report_type: type });
      if (partnerFilter !== "ALL") q.set("partner_id", partnerFilter);
      const { blob } = await apiClient.getBinary(`/admin/reports/commissions/export?${q.toString()}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `porasuna-${type}-report.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err?.message || "CSV ডাউনলোড করতে সমস্যা হয়েছে।");
    }
  };

  const statusBadge = (st: string) => {
    const map: Record<string, string> = {
      PENDING: "bg-amber-100 text-amber-800 border-amber-200",
      APPROVED: "bg-blue-100 text-blue-800 border-blue-200",
      PAYABLE: "bg-indigo-100 text-indigo-800 border-indigo-200",
      PAID: "bg-emerald-100 text-emerald-800 border-emerald-200",
      REVERSED: "bg-rose-100 text-rose-800 border-rose-200",
      REJECTED: "bg-slate-100 text-slate-600 border-slate-200",
    };
    return map[st] || "bg-slate-100 text-slate-600";
  };

  const activeReportRows: any[] = reports[reportSubTab] || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3 h-3" />
            <Link href="/dashboard/orders" className="hover:text-[#0b836c]">ই-কমার্স ও পেমেন্ট</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-slate-700 font-semibold">কমিশন ও পেআউট</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Percent className="w-6 h-6 text-[#0b836c]" />
            <span>সেলস কমিশন, রিপোর্ট ও পেআউট লেজার</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ৭ দিনের কুলিং-অফ পিরিয়ড, পার্টনারভিত্তিক কমিশন অনুমোদন, অডিট লগ অ্যাডজাস্টমেন্ট ও CSV রিপোর্ট এক্সপোর্ট
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="p-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv(activeTab === "REPORTS" ? reportSubTab : "commissions")}
            className="flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>CSV এক্সপোর্ট</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPayoutModal(true)}
            className="flex items-center gap-1.5 bg-[#0b836c] hover:bg-[#075e59] text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Wallet className="w-4 h-4" />
            <span>পেআউট সেটেল করুন</span>
          </button>
        </div>
      </div>

      <CommerceNavTabs />

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <p className="text-[11px] font-semibold text-slate-500">কুপন (সক্রিয় / মেয়াদোত্তীর্ণ)</p>
          <p className="text-lg font-black text-slate-900 mt-1">
            {summary.total_coupons || 0}টি{" "}
            <span className="text-xs font-semibold text-emerald-700">({summary.active_coupons || 0} সক্রিয়)</span>
          </p>
          <p className="text-[10px] text-slate-400">ব্যবহার: {summary.total_coupon_usage || 0} বার • ছাড়: {formatBDTAmount(summary.total_discount_given || 0)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <p className="text-[11px] font-semibold text-slate-500">রেফারেল মোট বিক্রয়</p>
          <p className="text-lg font-black text-slate-900 mt-1 font-mono">{formatBDTAmount(summary.total_referral_sales || 0)}</p>
          <p className="text-[10px] text-slate-400">মোট কমিশন: {formatBDTAmount(summary.total_commission_generated || 0)}</p>
        </div>
        <div className="bg-white rounded-xl border border-amber-200 bg-amber-50/30 p-3.5">
          <p className="text-[11px] font-semibold text-amber-800">পেন্ডিং (৭ দিন কুলিং-অফ)</p>
          <p className="text-lg font-black text-amber-700 mt-1 font-mono">{formatBDTAmount(summary.pending_commission || 0)}</p>
        </div>
        <div className="bg-white rounded-xl border border-blue-200 bg-blue-50/30 p-3.5">
          <p className="text-[11px] font-semibold text-blue-800">অনুমোদিত / পরিশোধযোগ্য</p>
          <p className="text-lg font-black text-blue-700 mt-1 font-mono">{formatBDTAmount(summary.approved_commission || 0)}</p>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/30 p-3.5">
          <p className="text-[11px] font-semibold text-emerald-800">মোট পরিশোধিত (Paid)</p>
          <p className="text-lg font-black text-emerald-700 mt-1 font-mono">{formatBDTAmount(summary.paid_commission || 0)}</p>
          <p className="text-[10px] text-rose-600 font-mono">রিভার্সড: {formatBDTAmount(summary.reversed_commission || 0)}</p>
        </div>
      </div>

      {/* Main View Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 p-3">
        <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab("LEDGER")}
            className={`px-3.5 py-1.5 rounded-md cursor-pointer transition ${activeTab === "LEDGER" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"}`}
          >
            কমিশন লেজার ({commissions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("REPORTS")}
            className={`px-3.5 py-1.5 rounded-md cursor-pointer transition ${activeTab === "REPORTS" ? "bg-white text-[#0b836c] shadow-xs" : "text-slate-600"}`}
          >
            বিস্তারিত রিপোর্ট
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("PAYOUTS")}
            className={`px-3.5 py-1.5 rounded-md cursor-pointer transition ${activeTab === "PAYOUTS" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"}`}
          >
            পেআউট হিস্ট্রি ({payouts.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="অর্ডার, কুপন বা পার্টনার..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={partnerFilter}
            onChange={(e) => setPartnerFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-semibold"
          >
            <option value="ALL">সকল পার্টনার</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>{p.display_name} (@{p.partner_code})</option>
            ))}
          </select>
          {activeTab === "LEDGER" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-semibold"
            >
              <option value="ALL">সকল স্ট্যাটাস</option>
              <option value="PENDING">PENDING</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PAYABLE">PAYABLE</option>
              <option value="PAID">PAID</option>
              <option value="REVERSED">REVERSED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          )}
        </div>
      </div>

      {/* TAB 1: LEDGER */}
      {activeTab === "LEDGER" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="py-3 px-4">অর্ডার ও তারিখ</th>
                  <th className="py-3 px-4">পার্টনার ও সোর্স</th>
                  <th className="py-3 px-4">বিক্রয় ও ছাড়</th>
                  <th className="py-3 px-4">কমিশন হিসাব</th>
                  <th className="py-3 px-4">স্ট্যাটাস</th>
                  <th className="py-3 px-4 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">লোড হচ্ছে...</td></tr>
                ) : commissions.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">কোনো কমিশন রেকর্ড পাওয়া যায়নি।</td></tr>
                ) : (
                  commissions.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4">
                        <Link href={`/dashboard/orders?search=${r.order_number}`} className="font-mono font-bold text-blue-600 hover:underline">
                          {r.order_number}
                        </Link>
                        <div className="text-[11px] text-slate-500">{r.customer_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{new Date(r.created_at).toLocaleString()}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{r.partner_name}</div>
                        <div className="text-[11px] font-mono text-emerald-700">
                          @{r.partner_code} • {r.coupon_code ? `কুপন: ${r.coupon_code}` : r.attribution_source}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        <div>মূল: {formatBDTAmount(r.order_subtotal)}</div>
                        <div className="text-rose-600">ছাড়: -{formatBDTAmount(r.discount_amount)}</div>
                        <div className="font-bold text-slate-900">বিক্রয়: {formatBDTAmount(r.net_payable_amount)}</div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <div className="text-sm font-black text-emerald-700">{formatBDTAmount(r.commission_amount)}</div>
                        <div className="text-[10px] text-slate-400">
                          {r.commission_type === "PERCENTAGE" ? `${r.commission_rate}%` : `৳${r.commission_rate}`} ({r.calculation_basis})
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge(r.status)}`}>
                          {r.status}
                        </span>
                        {r.payout_reference && (
                          <div className="text-[10px] font-mono text-emerald-700 mt-1">{r.payout_reference}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                        {r.status === "PENDING" && (
                          <button
                            type="button"
                            onClick={() => openAdjustModal(r, "APPROVED")}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold text-[11px] cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" /> অনুমোদন
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openAdjustModal(r)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[11px] cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3 h-3" /> অ্যাডজাস্ট
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryModalRec(r)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 font-semibold text-[11px] cursor-pointer"
                        >
                          <History className="w-3 h-3" /> ({r.adjustments?.length || 0})
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: REPORTS */}
      {activeTab === "REPORTS" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1 text-xs font-bold">
              {[
                { key: "partner_wise", label: "পার্টনারভিত্তিক" },
                { key: "coupon_wise", label: "কুপনভিত্তিক" },
                { key: "product_wise", label: "বইভিত্তিক" },
                { key: "date_wise", label: "তারিখভিত্তিক" },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setReportSubTab(t.key as any)}
                  className={`px-3 py-1.5 rounded-md cursor-pointer ${reportSubTab === t.key ? "bg-[#0b836c] text-white" : "text-slate-600"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => handleExportCsv(reportSubTab)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> এই রিপোর্ট CSV ডাউনলোড
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            {activeReportRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">এই রিপোর্টে কোনো ডেটা নেই।</div>
            ) : (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    {Object.keys(activeReportRows[0]).map((col) => (
                      <th key={col} className="py-3 px-4">{col.replace(/_/g, " ")}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {activeReportRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      {Object.keys(activeReportRows[0]).map((col) => (
                        <td key={col} className="py-2.5 px-4">{String(row[col] ?? "-")}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PAYOUTS */}
      {activeTab === "PAYOUTS" && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">Payout Ref</th>
                <th className="py-3 px-4">পার্টনার</th>
                <th className="py-3 px-4">মোট টাকা</th>
                <th className="py-3 px-4">মাধ্যম ও একাউন্ট</th>
                <th className="py-3 px-4">Trx Reference</th>
                <th className="py-3 px-4">তারিখ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payouts.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400">এখনো কোনো পেআউট সম্পন্ন হয়নি।</td></tr>
              ) : (
                payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.payout_reference}</td>
                    <td className="py-3 px-4">{p.partner_name} (@{p.partner_code})</td>
                    <td className="py-3 px-4 font-mono font-black text-emerald-700">{formatBDTAmount(p.total_amount)}</td>
                    <td className="py-3 px-4 font-mono">{p.payment_method} • {p.account_number || "-"}</td>
                    <td className="py-3 px-4 font-mono">{p.transaction_reference || "-"}</td>
                    <td className="py-3 px-4 font-mono text-[11px]">{p.paid_at ? new Date(p.paid_at).toLocaleString() : "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Adjust / Approve Modal */}
      {adjustModalRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">কমিশন অনুমোদন ও লেজার অ্যাডজাস্টমেন্ট</h3>
              <button type="button" onClick={() => setAdjustModalRec(null)} className="p-1 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSaveAdjustment} className="space-y-3 mt-4 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px]">
                অর্ডার: <strong>{adjustModalRec.order_number}</strong> • পার্টনার: <strong>@{adjustModalRec.partner_code}</strong> • বর্তমান: <strong>{formatBDTAmount(adjustModalRec.commission_amount)}</strong> ({adjustModalRec.status})
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">অ্যাডজাস্টমেন্ট ধরন</label>
                  <select value={adjustType} onChange={(e) => setAdjustType(e.target.value)} className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white">
                    <option value="STATUS_CHANGE">স্ট্যাটাস পরিবর্তন</option>
                    <option value="MANUAL_BONUS">ম্যানুয়াল বোনাস (+)</option>
                    <option value="MANUAL_DEDUCTION">ম্যানুয়াল কর্তন (-)</option>
                    <option value="REFUND_CLAWBACK">রিফান্ড সমন্বয়</option>
                    <option value="CHARGEBACK_CLAWBACK">চার্জব্যাক সমন্বয়</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">নতুন স্ট্যাটাস</label>
                  <select value={adjustStatus} onChange={(e) => setAdjustStatus(e.target.value)} className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-bold">
                    <option value="PENDING">PENDING</option>
                    <option value="APPROVED">APPROVED</option>
                    <option value="PAYABLE">PAYABLE</option>
                    <option value="REJECTED">REJECTED</option>
                    <option value="REVERSED">REVERSED</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">পরিমাণ পরিবর্তন (৳ Delta, প্রয়োজনে)</label>
                <input type="number" step="0.01" value={adjustDelta} onChange={(e) => setAdjustDelta(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">কারণ (Audit Log Reason) *</label>
                <textarea rows={2} value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} required placeholder="পরিবর্তনের কারণ লিখুন..." className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAdjustModalRec(null)} className="px-4 py-2 border border-slate-200 rounded-lg font-semibold">বাতিল</button>
                <button type="submit" disabled={adjustSaving} className="px-4 py-2 bg-[#0b836c] text-white rounded-lg font-semibold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> {adjustSaving ? "সংরক্ষণ হচ্ছে..." : "নিশ্চিত করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settle Payout Modal */}
      {showPayoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">পার্টনার কমিশন পেআউট সেটেল করুন</h3>
              <button type="button" onClick={() => setShowPayoutModal(false)} className="p-1 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSettlePayout} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">পার্টনার নির্বাচন করুন *</label>
                <select value={payoutPartnerId} onChange={(e) => setPayoutPartnerId(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold">
                  <option value="">- পার্টনার বাছাই করুন -</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name} (@{p.partner_code}) — Approved: ৳{p.approved_commission}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">পেমেন্ট মাধ্যম</label>
                  <select value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value)} className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white">
                    <option value="BKASH">bKash</option>
                    <option value="NAGAD">Nagad</option>
                    <option value="BANK">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">একাউন্ট নম্বর</label>
                  <input type="text" value={payoutAccount} onChange={(e) => setPayoutAccount(e.target.value)} placeholder="01XXXXXXXXX" className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">ট্রানজ্যাকশন রেফারেন্স (TrxID)</label>
                <input type="text" value={payoutTrxRef} onChange={(e) => setPayoutTrxRef(e.target.value)} placeholder="উদাঃ TXN998877" className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">নোট (ঐচ্ছিক)</label>
                <input type="text" value={payoutNotes} onChange={(e) => setPayoutNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowPayoutModal(false)} className="px-4 py-2 border border-slate-200 rounded-lg font-semibold">বাতিল</button>
                <button type="submit" disabled={payoutSaving} className="px-4 py-2 bg-[#0b836c] text-white rounded-lg font-semibold flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5" /> {payoutSaving ? "প্রসেসিং..." : "পেআউট সম্পন্ন করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjustment History Modal */}
      {historyModalRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-slate-100 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">লেজার ও অডিট হিস্ট্রি ({historyModalRec.order_number})</h3>
              <button type="button" onClick={() => setHistoryModalRec(null)} className="p-1 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {(historyModalRec.adjustments || []).map((a: any) => (
                <div key={a.id} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-slate-800">{a.adjustment_type} ({a.previous_status || "NEW"} → {a.new_status})</span>
                    <span className={`font-mono ${a.amount_delta < 0 ? "text-rose-600" : "text-emerald-700"}`}>
                      {a.amount_delta >= 0 ? "+" : ""}{formatBDTAmount(a.amount_delta)}
                    </span>
                  </div>
                  <p className="text-slate-600">{a.reason}</p>
                  <p className="text-[10px] text-slate-400 font-mono">By: {a.actor} • {new Date(a.created_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
