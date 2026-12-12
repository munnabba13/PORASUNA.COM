"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Receipt,
  Search,
  Printer,
  ChevronRight,
  CreditCard,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Plus,
  Trash2,
  X,
  AlertCircle,
  FileText,
  FileSpreadsheet,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import InvoicePreviewModal from "@/components/dashboard/orders/InvoicePreviewModal";
import { getBackendOrigin, formatBDTAmount, getGatewayStyle } from "@/components/dashboard/orders/types";

export default function OrdersInvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [accountTypeFilter, setAccountTypeFilter] = useState("all");
  const [receiptStatusFilter, setReceiptStatusFilter] = useState("ALL");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [previewOrderId, setPreviewOrderId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [options, setOptions] = useState<{ orders: any[] }>({ orders: [] });
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [newInvoice, setNewInvoice] = useState({
    order_id: "",
    custom_invoice_number: "",
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (dateFilter && dateFilter !== "ALL") q.set("date_filter", dateFilter);
      if (accountTypeFilter && accountTypeFilter !== "all") q.set("account_type", accountTypeFilter);
      if (receiptStatusFilter && receiptStatusFilter !== "ALL") q.set("receipt_status", receiptStatusFilter);

      const res: any = await apiClient.get(`/admin/invoices${q.toString() ? `?${q.toString()}` : ""}`);
      if (res?.success && res.data) {
        setInvoices(res.data);
      }
    } catch (err) {
      console.warn("Could not load /admin/invoices:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, dateFilter, accountTypeFilter, receiptStatusFilter]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const loadOptions = async () => {
    setOptionsLoading(true);
    try {
      const res: any = await apiClient.get("/admin/invoices/options");
      if (res?.success && res.data) {
        setOptions(res.data);
        if (res.data.orders?.length > 0 && !newInvoice.order_id) {
          const nonInvoiced = res.data.orders.find((o: any) => !o.has_invoice);
          setNewInvoice((prev) => ({
            ...prev,
            order_id: nonInvoiced ? nonInvoiced.id : res.data.orders[0].id,
          }));
        }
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

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInvoice.order_id) {
      alert("অনুগ্রহ করে একটি অর্ডার নির্বাচন করুন।");
      return;
    }

    setActionLoading("create_invoice");
    try {
      const payload: any = { order_id: newInvoice.order_id };
      if (newInvoice.custom_invoice_number.trim()) {
        payload.custom_invoice_number = newInvoice.custom_invoice_number.trim();
      }
      const res: any = await apiClient.post("/admin/invoices", payload);
      if (res?.success) {
        showToast(res.data?.message || "ইনভয়েস সফলভাবে তৈরি হয়েছে।");
        setShowAddModal(false);
        setNewInvoice({ order_id: "", custom_invoice_number: "" });
        loadInvoices();
      } else {
        alert(res?.error?.message || "ইনভয়েস তৈরিতে সমস্যা হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ইনভয়েস তৈরিতে ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteInvoice = async (invoiceId: string, invoiceNumber: string) => {
    if (!confirm(`আপনি কি নিশ্চিত যে ইনভয়েস "${invoiceNumber}" মুছে ফেলতে চান?`)) return;
    setActionLoading(`delete_${invoiceId}`);
    try {
      const res: any = await apiClient.delete(`/admin/invoices/${invoiceId}`);
      if (res?.success) {
        showToast(res.data?.message || `ইনভয়েস ${invoiceNumber} মুছে ফেলা হয়েছে।`);
        loadInvoices();
      } else {
        alert(res?.error?.message || "ইনভয়েস মুছতে ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ইনভয়েস মুছতে ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const selectedOrder = options.orders.find((o) => o.id === newInvoice.order_id);
  const totalAmount = invoices.reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0);

  const handleExportInvoicesCSV = () => {
    if (invoices.length === 0) return;
    const headers = [
      "ইনভয়েস নম্বর",
      "অর্ডার নম্বর",
      "গ্রাহকের নাম",
      "ইমেইল / ফোন",
      "গেটওয়ে",
      "মোট মূল্য (BDT)",
      "তারিখ",
    ];
    const rows = invoices.map((inv: any) => [
      inv.invoice_number,
      inv.order_number || "N/A",
      inv.customer_name || "Customer",
      inv.customer_email || inv.customer_phone || "N/A",
      inv.gateway || "-",
      inv.total_amount,
      inv.created_at,
    ]);
    exportToExcelCSV(`porasuna_invoices_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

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
            <span className="text-[#0b836c]">ইনভয়েসসমূহ</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="w-6 h-6 text-blue-600 shrink-0" />
            <span>গ্রাহক ইনভয়েসসমূহ (Invoices)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">সকল ক্রয়ের অফিশিয়াল রিসিট, প্রিন্ট ও পিডিএফ ডাউনলোড</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => loadInvoices()}
            className="p-2 border border-slate-200 text-slate-600 hover:text-blue-600 rounded-lg transition cursor-pointer"
            title="রিফ্রেশ"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleExportInvoicesCSV}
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
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-3.5 py-2 bg-[#0b836c] hover:bg-[#096b58] text-white font-semibold text-xs rounded-lg transition inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ইনভয়েস যোগ করুন</span>
          </button>

        </div>
      </div>

      <CommerceNavTabs />

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">মোট ইনভয়েস সংখ্যা</p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">{invoices.length} টি</p>
          </div>
          <Receipt className="w-8 h-8 text-blue-500 opacity-60 shrink-0" />
        </div>
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">মোট ইনভয়েস মূল্য</p>
            <p className="text-xl sm:text-2xl font-bold text-[#0b836c] mt-1">{formatBDTAmount(totalAmount)}</p>
          </div>
          <CreditCard className="w-8 h-8 text-emerald-500 opacity-60 shrink-0" />
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ইনভয়েস, অর্ডার বা গ্রাহক খুঁজুন..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={accountTypeFilter}
              onChange={(e) => setAccountTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-white"
            >
              <option value="all">সকল ধরন (Personal/Merchant)</option>
              <option value="personal">Personal</option>
              <option value="merchant">Merchant</option>
              <option value="gateway">Online Gateway</option>
            </select>

            <select
              value={receiptStatusFilter}
              onChange={(e) => setReceiptStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-white"
            >
              <option value="ALL">সকল রশিদ স্ট্যাটাস</option>
              <option value="ISSUED">ISSUED (Official)</option>
              <option value="PENDING_VERIFICATION">Pending Slip</option>
              <option value="REFUNDED">Refunded</option>
              <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
              {[
                { id: "ALL", label: "সব তারিখ" },
                { id: "today", label: "আজ" },
                { id: "last_7_days", label: "শেষ ৭ দিন" },
                { id: "this_month", label: "এ মাসে" },
                { id: "this_year", label: "এ বছরে" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDateFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    dateFilter === tab.id
                      ? "bg-blue-50 text-blue-700 font-bold border border-blue-200"
                      : "text-slate-600 hover:bg-slate-50 border border-transparent"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* MOBILE CARDS (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
          ) : invoices.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">কোনো ইনভয়েস পাওয়া যায়নি।</div>
          ) : (
            invoices.map((inv) => {
              const gw = getGatewayStyle(inv.gateway);
              return (
                <div key={inv.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-sm text-blue-600">{inv.invoice_number}</p>
                      <Link
                        href={`/dashboard/orders?search=${inv.order_number}`}
                        className="font-mono text-xs text-slate-700 hover:underline block"
                      >
                        অর্ডার: {inv.order_number}
                      </Link>
                      <p className="text-xs font-semibold text-slate-800 mt-0.5">{inv.customer_name}</p>
                      <p className="text-[11px] text-slate-400 font-mono truncate">
                        {inv.customer_email || inv.customer_phone || "-"}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono font-black text-base text-slate-900">
                        {formatBDTAmount(inv.total_amount)}
                      </p>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold border ${gw.cls}`}>
                        {gw.label}
                      </span>
                      {inv.account_type && (
                        <span className="inline-block ml-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-800">
                          {inv.account_type_label || (inv.account_type === "merchant" ? "Merchant" : "Personal")}
                        </span>
                      )}
                      {inv.receiving_account_number && (
                        <div className="font-mono text-[10px] font-semibold text-[#075E59] mt-0.5">
                          প্রাপক: {inv.receiving_account_number}
                        </div>
                      )}
                      {inv.receipt_status && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          {inv.receipt_status}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-mono text-slate-400">{inv.created_at}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewOrderId(inv.order_id)}
                        className="min-h-[36px] px-3 py-1.5 bg-[#0b836c] hover:bg-[#075e59] text-white rounded-lg font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>দেখুন / প্রিন্ট</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteInvoice(inv.id, inv.invoice_number)}
                        disabled={actionLoading === `delete_${inv.id}`}
                        className="min-h-[36px] p-2 text-rose-600 bg-rose-50 rounded-lg cursor-pointer"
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
                <th className="py-3 px-4">ইনভয়েস নম্বর</th>
                <th className="py-3 px-4">অর্ডার নম্বর</th>
                <th className="py-3 px-4">গ্রাহক</th>
                <th className="py-3 px-4">গেটওয়ে</th>
                <th className="py-3 px-4">সর্বমোট মূল্য</th>
                <th className="py-3 px-4">তৈরির তারিখ</th>
                <th className="py-3 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : invoices.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-400">কোনো ইনভয়েস রেকর্ড পাওয়া যায়নি।</td></tr>
              ) : (
                invoices.map((inv) => {
                  const gw = getGatewayStyle(inv.gateway);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-blue-600">{inv.invoice_number}</div>
                        {inv.receipt_status && (
                          <span
                            className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              inv.receipt_status === "ISSUED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : inv.receipt_status === "PENDING_VERIFICATION"
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {inv.receipt_status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                        <Link href={`/dashboard/orders?search=${inv.order_number}`} className="hover:underline">
                          {inv.order_number}
                        </Link>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-800 block">{inv.customer_name}</span>
                        <span className="text-[10px] text-slate-400">{inv.customer_email || inv.customer_phone || "-"}</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${gw.cls}`}>{gw.label}</span>
                          {inv.account_type && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-800">
                              {inv.account_type === "merchant" ? "Merchant" : inv.account_type === "personal" ? "Personal" : inv.account_type}
                            </span>
                          )}
                        </div>
                        {inv.receiving_account_number && (
                          <div className="font-mono text-[10px] font-bold text-[#075E59] mt-0.5">
                            প্রাপক: {inv.receiving_account_number}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold font-mono text-slate-900 text-sm">
                        {formatBDTAmount(inv.total_amount)}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">{inv.created_at}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewOrderId(inv.order_id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg font-semibold text-xs transition cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>দেখুন / প্রিন্ট</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteInvoice(inv.id, inv.invoice_number)}
                            disabled={actionLoading === `delete_${inv.id}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="ইনভয়েস মুছুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Invoice Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <FileText className="w-5 h-5 text-[#0b836c]" />
                <h3 className="text-base">নতুন গ্রাহক ইনভয়েস তৈরি করুন</h3>
              </div>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {optionsLoading ? (
              <div className="py-12 text-center text-xs text-slate-500">অর্ডার ও অপশন লোড হচ্ছে...</div>
            ) : (
              <form onSubmit={handleCreateInvoice} className="space-y-4 mt-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">অর্ডার বাছাই করুন *</label>
                  <select
                    value={newInvoice.order_id}
                    onChange={(e) => setNewInvoice({ ...newInvoice, order_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                    required
                  >
                    <option value="">-- অর্ডার নির্বাচন করুন --</option>
                    {options.orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_number} — {o.customer_name} (৳{o.payable_amount}) {o.has_invoice ? "[ইনভয়েস আছে]" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedOrder && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">গ্রাহক:</span>
                      <span className="font-semibold text-slate-800">{selectedOrder.customer_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">প্রদেয়:</span>
                      <span className="font-mono font-bold text-[#0b836c]">৳{selectedOrder.payable_amount}</span>
                    </div>
                    {selectedOrder.has_invoice && (
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-700 font-medium pt-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>এই অর্ডারে ইতিমধ্যে ইনভয়েস তৈরি আছে!</span>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">কাস্টম ইনভয়েস নম্বর (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    placeholder="খালি রাখলে স্বয়ংক্রিয় জেনারেট হবে"
                    value={newInvoice.custom_invoice_number}
                    onChange={(e) => setNewInvoice({ ...newInvoice, custom_invoice_number: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium text-xs rounded-lg cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading === "create_invoice"}
                    className="px-5 py-2 bg-[#0b836c] hover:bg-[#096b58] text-white font-semibold text-xs rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {actionLoading === "create_invoice" ? "তৈরি হচ্ছে..." : "ইনভয়েস তৈরি করুন"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <InvoicePreviewModal orderIdOrNumber={previewOrderId} onClose={() => setPreviewOrderId(null)} />
    </div>
  );
}
