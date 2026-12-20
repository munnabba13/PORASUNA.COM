"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ShoppingBag,
  CreditCard,
  Ticket,
  RotateCcw,
  Search,
  ExternalLink,
  Plus,
  Eye,
  CheckCircle2,
  Clock,
  Printer,
  RefreshCw,
  Ban,
  Check,
  FileText,
  FileSpreadsheet,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Layers,
  AlertTriangle,
  Copy,
} from "lucide-react";
import { exportToExcelCSV } from "@/lib/export-utils";
import { apiClient } from "@/lib/api-client";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import OrderDetailDrawer from "@/components/dashboard/orders/OrderDetailDrawer";
import InvoicePreviewModal from "@/components/dashboard/orders/InvoicePreviewModal";
import ManualOrderModal from "@/components/dashboard/orders/ManualOrderModal";
import {
  OrderRecord,
  CommerceCounts,
  getBackendOrigin,
  formatBDTAmount,
  getOrderStatusStyle,
  getGatewayStyle,
} from "@/components/dashboard/orders/types";

function OrdersCommerceDashboardContent() {
  const searchParams = useSearchParams();
  const [searchQuery, setSearchQuery] = useState<string>(searchParams.get("search") || "");
  const [appliedSearch, setAppliedSearch] = useState<string>(searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get("status") || "ALL");
  const [gatewayFilter, setGatewayFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("ALL");
  const [comboFilter, setComboFilter] = useState<string>("ALL");
  const [showFilters, setShowFilters] = useState<boolean>(false);

  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalFiltered, setTotalFiltered] = useState<number>(0);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [counts, setCounts] = useState<CommerceCounts>({
    total_orders: 0,
    completed_orders: 0,
    pending_orders: 0,
    refunded_orders: 0,
    total_revenue: 0,
    pending_amount: 0,
    active_coupons_count: 0,
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [detailOrder, setDetailOrder] = useState<OrderRecord | null>(null);
  const [invoiceOrderId, setInvoiceOrderId] = useState<string | null>(null);
  const [showManualOrderModal, setShowManualOrderModal] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const s = searchParams.get("search");
    if (s !== null) {
      setSearchQuery(s);
      setAppliedSearch(s);
    }
    const st = searchParams.get("status");
    if (st) setStatusFilter(st);
  }, [searchParams]);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(searchQuery);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadOrdersData = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (statusFilter && statusFilter !== "ALL") q.set("status", statusFilter);
      if (gatewayFilter && gatewayFilter !== "all") q.set("gateway", gatewayFilter);
      if (dateFilter && dateFilter !== "ALL") q.set("date_filter", dateFilter);
      if (comboFilter && comboFilter !== "ALL") q.set("has_combo", comboFilter);
      q.set("page", String(page));
      q.set("page_size", "25");

      const res: any = await apiClient.get(`/admin/orders?${q.toString()}`);
      if (res && res.success && res.data) {
        const list: OrderRecord[] = res.data.orders || [];
        setOrders(list);
        if (res.data.counts) setCounts(res.data.counts);
        if (res.data.pagination) {
          setTotalPages(res.data.pagination.total_pages || 1);
          setTotalFiltered(res.data.pagination.total || list.length);
        } else {
          setTotalFiltered(list.length);
        }
        setDetailOrder((curr) => (curr ? list.find((o) => o.id === curr.id) || null : null));
        setSelectedIds([]);
      }
    } catch (err) {
      console.warn("Could not load /admin/orders:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, statusFilter, gatewayFilter, dateFilter, comboFilter, page]);

  useEffect(() => {
    loadOrdersData();
  }, [loadOrdersData]);

  const handleExportOrdersCSV = () => {
    if (orders.length === 0) return;
    const headers = [
      "অর্ডার নম্বর (Order Number)",
      "গ্রাহকের নাম (Customer Name)",
      "ইমেইল (Email)",
      "ফোন (Phone)",
      "কম্বো / বই সংখ্যা",
      "মূল মূল্য (Subtotal BDT)",
      "ডিসকাউন্ট (Discount BDT)",
      "পরিশোধিত (Payable BDT)",
      "পেমেন্ট মাধ্যম (Gateway)",
      "TrxID",
      "অর্ডার স্ট্যাটাস",
      "তারিখ",
    ];
    const rows = orders.map((o) => [
      o.order_number,
      o.customer_name || "Customer",
      o.user_email || "N/A",
      o.customer_phone || "N/A",
      o.combo_title || `${o.items_count}টি বই`,
      o.subtotal_amount,
      o.discount_amount,
      o.payable_amount,
      o.gateway,
      o.transaction_id || "-",
      o.order_status,
      o.created_at,
    ]);
    exportToExcelCSV(`porasuna_orders_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

  const handleApproveOrder = async (orderId: string, orderNumber: string) => {
    if (!confirm(`অর্ডার ${orderNumber} অনুমোদন করতে চান? এটি শিক্ষার্থীর অ্যাকাউন্টে বই সক্রিয় করবে।`)) return;
    setActionLoading(orderId);
    try {
      const res: any = await apiClient.post(`/admin/orders/${orderId}/approve`, {});
      if (res?.success) {
        showToast(`✅ অর্ডার ${orderNumber} অনুমোদিত হয়েছে এবং বই সক্রিয় হয়েছে!`);
        await loadOrdersData();
      } else {
        alert(res?.error?.message || "অনুমোদন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelOrder = async (orderId: string, orderNumber: string) => {
    const reason = prompt(`অর্ডার ${orderNumber} বাতিল (Cancel) করার সুনির্দিষ্ট কারণ লিখুন:`);
    if (reason === null) return;
    if (!reason.trim()) {
      alert("বাতিলের সুনির্দিষ্ট কারণ লেখা আবশ্যক।");
      return;
    }
    setActionLoading(orderId);
    try {
      const res: any = await apiClient.post(`/admin/orders/${orderId}/cancel`, { reason: reason.trim() });
      if (res?.success) {
        showToast(`❌ অর্ডার ${orderNumber} বাতিল করা হয়েছে।`);
        await loadOrdersData();
      } else {
        alert(res?.error?.message || "বাতিলকরণ ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRefundOrder = async (orderId: string, orderNumber: string) => {
    const reason = prompt(`অর্ডার ${orderNumber} রিফান্ড করার কারণ লিখুন:`, "অ্যাডমিন প্যানেল থেকে রিফান্ড");
    if (!reason) return;
    setActionLoading(orderId);
    try {
      const res: any = await apiClient.post(`/admin/orders/${orderId}/refund`, { reason });
      if (res?.success) {
        showToast(`🔄 অর্ডার ${orderNumber} রিফান্ড করা হয়েছে ও বই অ্যাক্সেস বাতিল হয়েছে।`);
        await loadOrdersData();
      } else {
        alert(res?.error?.message || "রিফান্ড ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে");
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, newStatus: string) => {
    setActionLoading(orderId);
    try {
      const res: any = await apiClient.patch(`/admin/orders/${orderId}`, { order_status: newStatus });
      if (res?.success) {
        showToast(res.data?.message || "স্ট্যাটাস আপডেট হয়েছে।");
        await loadOrdersData();
      } else {
        alert(res?.error?.message || "স্ট্যাটাস আপডেট ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "স্ট্যাটাস আপডেট ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleGenerateInvoice = async (orderId: string, orderNumber: string) => {
    setActionLoading(`inv_${orderId}`);
    try {
      const res: any = await apiClient.post("/admin/invoices", { order_id: orderId });
      if (res?.success) {
        showToast(`📄 অর্ডার ${orderNumber} এর ইনভয়েস তৈরি হয়েছে!`);
        await loadOrdersData();
      } else {
        alert(res?.error?.message || "ইনভয়েস তৈরিতে ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ইনভয়েস তৈরিতে ত্রুটি।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleBulkAction = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    let reason: string | undefined;
    if (bulkAction === "refund" || bulkAction === "cancel") {
      const label = bulkAction === "refund" ? "রিফান্ডের" : "বাতিলের";
      const r = prompt(`নির্বাচিত ${selectedIds.length}টি অর্ডার ${label} সুনির্দিষ্ট কারণ লিখুন:`);
      if (!r || !r.trim()) {
        alert("কারণ উল্লেখ করা আবশ্যক।");
        return;
      }
      reason = r.trim();
    } else if (!confirm(`নির্বাচিত ${selectedIds.length}টি অর্ডারে '${bulkAction}' প্রয়োগ করতে চান?`)) {
      return;
    }
    setActionLoading("bulk");
    try {
      const res: any = await apiClient.post("/admin/orders/bulk-action", {
        order_ids: selectedIds,
        action: bulkAction,
        reason,
      });
      if (res?.success) {
        const errs: string[] = Array.isArray(res.data?.errors) ? res.data.errors : [];
        if (errs.length > 0) {
          alert(`${res.data?.message || "কিছু অর্ডার সম্পন্ন হয়নি:"}\n\n${errs.join("\n")}`);
        } else {
          showToast(res.data?.message || "বাল্ক অ্যাকশন সম্পন্ন হয়েছে।");
        }
        setBulkAction("");
        setSelectedIds([]);
        await loadOrdersData();
      } else {
        alert(res?.error?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === orders.length) setSelectedIds([]);
    else setSelectedIds(orders.map((o) => o.id));
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const copyText = (txt: string) => {
    navigator.clipboard.writeText(txt);
    showToast(`কপি হয়েছে: ${txt}`);
  };

  const backendOrigin = getBackendOrigin();

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 flex-1 min-w-0">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 left-5 sm:left-auto z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="no-print bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-[#0b836c] border border-emerald-200 shrink-0">
            <ShoppingBag className="w-6 h-6 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">৩. ই-কমার্স ও পেমেন্ট</h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              গ্রাহক অর্ডার, ইনভয়েস, বিকাশ/নগদ পেমেন্ট যাচাই, ডিসকাউন্ট কুপন ও রিফান্ড কন্ট্রোল হাব
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadOrdersData()}
            className="p-2 border border-slate-200 text-slate-600 hover:text-[#0b836c] hover:bg-slate-50 rounded-lg transition cursor-pointer"
            title="রিফ্রেশ করুন"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowManualOrderModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b836c] hover:bg-[#096b58] text-white font-semibold text-xs shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন ম্যানুয়াল অর্ডার</span>
          </button>
          <button
            type="button"
            onClick={handleExportOrdersCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs transition cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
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

      {/* Unified 8-Route Commerce Navigation */}
      <CommerceNavTabs counts={counts} />

      {/* Pending Verification Alert Strip (Mobile & Desktop quick action) */}
      {(counts.pending_orders ?? 0) > 0 && statusFilter !== "PENDING" && (
        <div className="no-print rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>{counts.pending_orders}টি পেন্ডিং অর্ডার</strong> (মোট {formatBDTAmount(counts.pending_amount)}) যাচাই ও অনুমোদনের অপেক্ষায় রয়েছে।
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStatusFilter("PENDING");
                setPage(1);
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer"
            >
              পেন্ডিং অর্ডার দেখুন
            </button>
            <Link
              href="/dashboard/orders/payments?status=PENDING"
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 font-bold text-[11px] hover:bg-amber-100/50"
            >
              পেমেন্ট যাচাই →
            </Link>
          </div>
        </div>
      )}

      {/* 4 KPI Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-xl p-4 text-white shadow-sm flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-blue-100">মোট বিক্রয় রেভিনিউ</p>
            <p className="text-xl sm:text-2xl font-extrabold mt-1 truncate">
              {formatBDTAmount(counts.total_revenue ?? 0)}
            </p>
            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded text-white mt-1 inline-block">
              bKash / নগদ / ম্যানুয়াল
            </span>
          </div>
          <CreditCard className="w-8 h-8 sm:w-10 sm:h-10 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-xl p-4 text-white shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] sm:text-xs font-semibold text-emerald-100">সম্পন্ন অর্ডার</p>
            <p className="text-xl sm:text-2xl font-extrabold mt-1">{counts.completed_orders ?? 0}</p>
            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded text-white mt-1 inline-block">
              অটো-ডেলিভার্ড
            </span>
          </div>
          <CheckCircle2 className="w-8 h-8 sm:w-10 sm:h-10 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl p-4 text-white shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] sm:text-xs font-semibold text-amber-100">পেন্ডিং অর্ডার</p>
            <p className="text-xl sm:text-2xl font-extrabold mt-1">{counts.pending_orders ?? 0}</p>
            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded text-white mt-1 inline-block">
              {formatBDTAmount(counts.pending_amount ?? 0)}
            </span>
          </div>
          <Clock className="w-8 h-8 sm:w-10 sm:h-10 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-purple-600 to-violet-700 rounded-xl p-4 text-white shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] sm:text-xs font-semibold text-purple-100">সক্রিয় কুপন</p>
            <p className="text-xl sm:text-2xl font-extrabold mt-1">
              {counts.active_coupons_count ?? 0} Active
            </p>
            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded text-white mt-1 inline-block">
              রিফান্ড: {counts.refunded_orders ?? 0}টি
            </span>
          </div>
          <Ticket className="w-8 h-8 sm:w-10 sm:h-10 text-white/30 shrink-0" />
        </div>
      </div>

      {/* Main Orders Container */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Filter Toolbar */}
        <div className="no-print p-3 sm:p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="অর্ডার #, গ্রাহক, ফোন, TrxID বা কম্বো খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#0b836c]"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setShowFilters(!showFilters)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  showFilters || gatewayFilter !== "all" || dateFilter !== "ALL" || comboFilter !== "ALL"
                    ? "bg-emerald-50 border-emerald-300 text-[#0b836c]"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>ফিল্টার</span>
              </button>

              {/* Status Pills */}
              <div className="flex items-center bg-slate-100 rounded-xl p-1 text-[11px] font-semibold overflow-x-auto">
                {[
                  { id: "ALL", label: "সকল" },
                  { id: "COMPLETED", label: "সম্পন্ন" },
                  { id: "PENDING", label: "পেন্ডিং" },
                  { id: "PROCESSING", label: "প্রক্রিয়াধীন" },
                  { id: "CANCELLED", label: "বাতিল" },
                  { id: "FAILED", label: "ব্যর্থ" },
                  { id: "REFUNDED", label: "রিফান্ড" },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st.id);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer ${
                      statusFilter === st.id ? "bg-white text-[#0b836c] shadow-xs font-bold" : "text-slate-500"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Advanced Filter Row (Gateway, Date Hierarchy, Combo) */}
          {showFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 text-xs">
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">পেমেন্ট গেটওয়ে</label>
                <select
                  value={gatewayFilter}
                  onChange={(e) => {
                    setGatewayFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs"
                >
                  <option value="all">সকল গেটওয়ে</option>
                  <option value="bkash">bKash (Online)</option>
                  <option value="manual_bkash">Personal bKash (Send Money)</option>
                  <option value="merchant_bkash">bKash Merchant (Make Payment)</option>
                  <option value="nagad">Nagad (Online)</option>
                  <option value="manual_nagad">Personal Nagad (Send Money)</option>
                  <option value="merchant_nagad">Nagad Merchant (Make Payment)</option>
                  <option value="manual_admin">Manual Admin</option>
                  <option value="promo_free">Promo Free</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">সময়সীমা (Date Hierarchy)</label>
                <select
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs"
                >
                  <option value="ALL">যে কোনো তারিখ</option>
                  <option value="today">আজকের অর্ডার</option>
                  <option value="last_7_days">গত ৭ দিন</option>
                  <option value="this_month">চলতি মাস</option>
                  <option value="this_year">চলতি বছর</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">অর্ডারের ধরন</label>
                <select
                  value={comboFilter}
                  onChange={(e) => {
                    setComboFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs"
                >
                  <option value="ALL">সকল অর্ডার</option>
                  <option value="yes">শুধু কম্বো / বান্ডেল</option>
                  <option value="no">একক / সাধারণ ই-বুক</option>
                </select>
              </div>
            </div>
          )}

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
              <span className="font-bold text-emerald-900">
                {selectedIds.length}টি অর্ডার নির্বাচিত
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={bulkAction}
                  onChange={(e) => setBulkAction(e.target.value)}
                  className="px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white text-xs font-semibold"
                >
                  <option value="">-- বাল্ক অ্যাকশন বেছে নিন --</option>
                  <option value="approve">✅ অনুমোদন ও বই আনলক</option>
                  <option value="cancel">❌ পেন্ডিং অর্ডার বাতিল</option>
                  <option value="refund">🔄 রিফান্ড ও অ্যাক্সেস প্রত্যাহার</option>
                </select>
                <button
                  type="button"
                  disabled={!bulkAction || actionLoading === "bulk"}
                  onClick={handleBulkAction}
                  className="px-3 py-1.5 rounded-lg bg-[#0b836c] text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  প্রয়োগ করুন
                </button>
              </div>
            </div>
          )}
        </div>

        {/* MOBILE CARD VIEW (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">অর্ডার লোড হচ্ছে...</div>
          ) : orders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">কোনো অর্ডার পাওয়া যায়নি।</div>
          ) : (
            orders.map((ord) => {
              const st = getOrderStatusStyle(ord.order_status);
              const gw = getGatewayStyle(ord.gateway_key || ord.gateway);
              const isPending = ord.order_status === "PENDING";
              const isCompleted = ord.order_status === "COMPLETED";

              return (
                <div key={ord.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(ord.id)}
                        onChange={() => toggleSelect(ord.id)}
                        className="mt-1 w-4 h-4 rounded"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setDetailOrder(ord)}
                            className="font-mono font-extrabold text-sm text-blue-600 hover:underline text-left cursor-pointer"
                          >
                            {ord.order_number}
                          </button>
                          {ord.combo_title && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold inline-flex items-center gap-0.5">
                              <Layers className="w-2.5 h-2.5" /> কম্বো
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-800 mt-0.5">{ord.customer_name}</p>
                        <p className="text-[11px] text-slate-500 font-mono truncate">
                          {ord.customer_phone || ord.user_email || "-"}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base font-black font-mono text-slate-900">
                        {formatBDTAmount(ord.payable_amount)}
                      </p>
                      <span className={`mt-1 inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.cls}`}>
                        {st.label.split(" ")[0]}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${gw.cls}`}>{gw.label}</span>
                      {ord.transaction_id && (
                        <button
                          type="button"
                          onClick={() => copyText(ord.transaction_id!)}
                          className="font-mono text-slate-700 bg-white px-1.5 py-0.5 rounded border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>{ord.transaction_id}</span>
                          <Copy className="w-2.5 h-2.5" />
                        </button>
                      )}
                      {ord.sender_phone && <span className="font-mono text-slate-500">({ord.sender_phone})</span>}
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">{ord.created_at}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailOrder(ord)}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>বিস্তারিত</span>
                    </button>

                    {ord.invoice_number && (
                      <button
                        type="button"
                        onClick={() => setInvoiceOrderId(ord.id)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-600" />
                        <span>ইনভয়েস</span>
                      </button>
                    )}

                    {isPending && (
                      <>
                        <button
                          type="button"
                          disabled={actionLoading === ord.id}
                          onClick={() => handleApproveOrder(ord.id, ord.order_number)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>অনুমোদন</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionLoading === ord.id}
                          onClick={() => handleCancelOrder(ord.id, ord.order_number)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}

                    {isCompleted && (
                      <button
                        type="button"
                        disabled={actionLoading === ord.id}
                        onClick={() => handleRefundOrder(ord.id, ord.order_number)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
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

        {/* DESKTOP TABLE VIEW (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={orders.length > 0 && selectedIds.length === orders.length}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded"
                  />
                </th>
                <th className="py-3 px-3">অর্ডার নম্বর</th>
                <th className="py-3 px-3">গ্রাহক</th>
                <th className="py-3 px-3">স্ট্যাটাস</th>
                <th className="py-3 px-3">প্রদেয় মূল্য</th>
                <th className="py-3 px-3">পেমেন্ট মাধ্যম</th>
                <th className="py-3 px-3">ইনভয়েস</th>
                <th className="py-3 px-3">তারিখ</th>
                <th className="py-3 px-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td>
                </tr>
              )}
              {!loading && orders.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">কোনো অর্ডার পাওয়া যায়নি।</td>
                </tr>
              )}
              {!loading &&
                orders.map((ord) => {
                  const st = getOrderStatusStyle(ord.order_status);
                  const gw = getGatewayStyle(ord.gateway_key || ord.gateway);
                  const isCompleted = ord.order_status === "COMPLETED";
                  const isPending = ord.order_status === "PENDING";

                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(ord.id)}
                          onChange={() => toggleSelect(ord.id)}
                          className="w-4 h-4 rounded"
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => setDetailOrder(ord)}
                          className="font-mono font-bold text-blue-600 hover:underline text-left cursor-pointer"
                        >
                          {ord.order_number}
                        </button>
                        <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                          <span className="text-[10px] text-slate-400">{ord.items_count}টি বই</span>
                          {ord.combo_title && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                              কম্বো
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-medium text-slate-800">
                        <span className="block font-semibold">{ord.customer_name}</span>
                        <span className="block text-[10px] text-slate-400 font-mono">{ord.user_email || "-"}</span>
                        {ord.customer_phone && (
                          <span className="block text-[10px] text-slate-500 font-mono">{ord.customer_phone}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${st.cls}`}>
                          {ord.order_status}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-bold text-slate-900 font-mono text-sm">
                        {formatBDTAmount(ord.payable_amount)}
                        {ord.discount_amount > 0 && (
                          <span className="block text-[10px] text-emerald-600 font-normal">
                            ছাড়: -৳{ord.discount_amount.toFixed(0)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-[11px]">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${gw.cls}`}>
                          {gw.label}
                        </span>
                        {ord.transaction_id && (
                          <span className="block text-[10px] text-slate-600 mt-0.5">{ord.transaction_id}</span>
                        )}
                        {ord.sender_phone && (
                          <span className="block text-[10px] text-slate-400">Tel: {ord.sender_phone}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-[11px]">
                        {ord.invoice_number ? (
                          <button
                            type="button"
                            onClick={() => setInvoiceOrderId(ord.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold transition text-[10px] cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            <span>{ord.invoice_number}</span>
                          </button>
                        ) : (
                          <span className="text-slate-400 italic">অপ্রস্তুত</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-slate-500 font-mono text-[11px]">
                        <div>{ord.created_at}</div>
                        {ord.completed_at && (
                          <div className="text-[10px] text-emerald-600">✓ {ord.completed_at}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailOrder(ord)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded-md transition cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>View</span>
                        </button>
                        {isPending && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoading === ord.id}
                              onClick={() => handleApproveOrder(ord.id, ord.order_number)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-1 rounded-md transition cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionLoading === ord.id}
                              onClick={() => handleCancelOrder(ord.id, ord.order_number)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2 py-1 rounded-md transition cursor-pointer"
                            >
                              <Ban className="w-3 h-3" />
                            </button>
                          </>
                        )}
                        {isCompleted && (
                          <button
                            type="button"
                            disabled={actionLoading === ord.id}
                            onClick={() => handleRefundOrder(ord.id, ord.order_number)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded-md transition cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Refund</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="no-print px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            মোট <strong>{totalFiltered}</strong>টি অর্ডার (পৃষ্ঠা {page} / {totalPages})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>পূর্ববর্তী</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>পরবর্তী</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Drawers & Modals */}
      <OrderDetailDrawer
        order={detailOrder}
        actionLoading={actionLoading}
        onClose={() => setDetailOrder(null)}
        onApprove={handleApproveOrder}
        onCancel={handleCancelOrder}
        onRefund={handleRefundOrder}
        onGenerateInvoice={handleGenerateInvoice}
        onOpenInvoice={(id) => setInvoiceOrderId(id)}
        onUpdateStatus={handleUpdateOrderStatus}
      />

      <InvoicePreviewModal
        orderIdOrNumber={invoiceOrderId}
        onClose={() => setInvoiceOrderId(null)}
      />

      <ManualOrderModal
        open={showManualOrderModal}
        onClose={() => setShowManualOrderModal(false)}
        onCreated={(msg) => {
          showToast(`✅ ${msg}`);
          loadOrdersData();
        }}
      />
    </div>
  );
}

export default function OrdersCommerceDashboard() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500 text-xs">লোডিং অর্ডার্স ড্যাশবোর্ড...</div>}>
      <OrdersCommerceDashboardContent />
    </Suspense>
  );
}
