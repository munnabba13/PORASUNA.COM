"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import {
  TrendingUp,
  Target,
  CheckCircle2,
  ExternalLink,
  DollarSign,
  Percent,
  Search,
  RefreshCw,
  Sparkles,
  Plus,
  Trash2,
  X,
  ShieldCheck,
  ChevronRight,
  Eye,
  Link2,
  FileSpreadsheet,
  Printer,
  Copy,
  Radio,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import MarketingNavTabs from "@/components/dashboard/marketing/MarketingNavTabs";
import EventPayloadDrawer from "@/components/dashboard/marketing/EventPayloadDrawer";
import UtmBuilderModal from "@/components/dashboard/marketing/UtmBuilderModal";
import {
  MarketingMetrics,
  MarketingEventRecord,
  getBackendOrigin,
  formatBDTAmount,
  getCapiStatusStyle,
  getMarketingPlatformStyle,
} from "@/components/dashboard/marketing/types";

function MarketingDashboardContent() {
  const [metrics, setMetrics] = useState<MarketingMetrics>({
    total_revenue: 0,
    total_ad_spend: 0,
    roas: 0,
    total_orders: 0,
    attributed_revenue: 0,
    attributed_orders: 0,
    cost_per_purchase: 0,
    conversion_rate: 0,
    capi_delivery_rate: 0,
    total_events: 0,
    sent_events: 0,
    failed_events: 0,
    campaigns_count: 0,
  });

  const [events, setEvents] = useState<MarketingEventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [capiStatusFilter, setCapiStatusFilter] = useState("ALL");
  const [platformFilter, setPlatformFilter] = useState("ALL");
  const [eventNameFilter, setEventNameFilter] = useState("ALL");
  const [verifiedFilter, setVerifiedFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [detailEvent, setDetailEvent] = useState<MarketingEventRecord | null>(null);
  const [showUtmModal, setShowUtmModal] = useState(false);

  // Add Event Modal
  const [showAddEventModal, setShowAddEventModal] = useState(false);
  const [eventOptions, setEventOptions] = useState<{
    orders: any[];
    users: any[];
  }>({ orders: [], users: [] });
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [newEvent, setNewEvent] = useState({
    event_name: "Purchase",
    platform: "meta_capi",
    order_id: "",
    user_id: "",
    event_id: "",
    utm_source: "",
    utm_campaign: "",
    capi_status: "SENT",
    is_server_verified: true,
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadDashboardData = useCallback(async () => {
    try {
      const res: any = await apiClient.get("/admin/analytics/dashboard");
      if (res?.data) setMetrics(res.data);
    } catch (e) {
      console.warn("Marketing dashboard load:", e);
    }
  }, []);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (capiStatusFilter !== "ALL") q.set("capi_status", capiStatusFilter);
      if (platformFilter !== "ALL") q.set("platform", platformFilter);
      if (eventNameFilter !== "ALL") q.set("event_name", eventNameFilter);
      if (verifiedFilter !== "ALL") q.set("is_server_verified", verifiedFilter);
      if (dateFilter !== "ALL") q.set("date_filter", dateFilter);

      const res: any = await apiClient.get(`/admin/marketing/events?${q.toString()}`);
      if (res?.success && res.data) {
        setEvents(res.data);
        setSelectedIds([]);
        setDetailEvent((curr) => (curr ? res.data.find((e: any) => e.id === curr.id) || null : null));
      }
    } catch (err) {
      console.warn("Could not load /admin/marketing/events:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, capiStatusFilter, platformFilter, eventNameFilter, verifiedFilter, dateFilter]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const loadEventOptions = async () => {
    setOptionsLoading(true);
    try {
      const res: any = await apiClient.get("/admin/marketing/events/options");
      if (res?.success && res.data) {
        setEventOptions({ orders: res.data.orders || [], users: res.data.users || [] });
        const firstOrd = res.data.orders?.[0];
        if (firstOrd && !newEvent.order_id) {
          setNewEvent((prev) => ({
            ...prev,
            order_id: firstOrd.id,
            user_id: firstOrd.user_id || "",
            utm_source: firstOrd.utm_source || "",
            utm_campaign: firstOrd.utm_campaign || "",
          }));
        }
      }
    } catch (err) {
      console.error("Failed to load options:", err);
    } finally {
      setOptionsLoading(false);
    }
  };

  const handleOpenAddEventModal = () => {
    setShowAddEventModal(true);
    loadEventOptions();
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading("create_event");
    try {
      const payload: any = {
        event_name: newEvent.event_name,
        platform: newEvent.platform,
        capi_status: newEvent.capi_status,
        is_server_verified: newEvent.is_server_verified,
      };
      if (newEvent.order_id) payload.order_id = newEvent.order_id;
      if (newEvent.user_id) payload.user_id = newEvent.user_id;
      if (newEvent.event_id.trim()) payload.event_id = newEvent.event_id.trim();
      if (newEvent.utm_source.trim()) payload.utm_source = newEvent.utm_source.trim();
      if (newEvent.utm_campaign.trim()) payload.utm_campaign = newEvent.utm_campaign.trim();

      const res: any = await apiClient.post("/admin/marketing/events", payload);
      if (res?.success) {
        showToast("✅ মার্কেটিং ইভেন্ট সফলভাবে তৈরি হয়েছে।");
        setShowAddEventModal(false);
        setNewEvent({
          event_name: "Purchase",
          platform: "meta_capi",
          order_id: "",
          user_id: "",
          event_id: "",
          utm_source: "",
          utm_campaign: "",
          capi_status: "SENT",
          is_server_verified: true,
        });
        loadEvents();
        loadDashboardData();
      }
    } catch (err: any) {
      alert(err?.message || "ইভেন্ট তৈরিতে ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRetryEvent = async (eventId: string) => {
    setActionLoading(`retry_${eventId}`);
    try {
      const res: any = await apiClient.post(`/admin/marketing/events/${eventId}/retry`, {});
      if (res?.success) {
        showToast(`✅ ${res.data?.message || "ইভেন্ট পুনরায় প্রেরণ হয়েছে!"}`);
        await loadEvents();
        await loadDashboardData();
      }
    } catch (err: any) {
      alert(err?.message || "পুনঃপ্রেরণ ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateEventStatus = async (eventId: string, status: string) => {
    setActionLoading(eventId);
    try {
      const res: any = await apiClient.patch(`/admin/marketing/events/${eventId}`, { capi_status: status });
      if (res?.success) {
        showToast("✅ ইভেন্ট স্ট্যাটাস আপডেট হয়েছে।");
        await loadEvents();
        await loadDashboardData();
      }
    } catch (err: any) {
      alert(err?.message || "আপডেট ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteEvent = async (eventId: string, eventName: string, eventIdStr: string) => {
    if (!confirm(`আপনি কি নিশ্চিত যে ইভেন্ট "${eventName}" (${eventIdStr}) মুছে ফেলতে চান?`)) return;
    setActionLoading(`delete_${eventId}`);
    try {
      const res: any = await apiClient.delete(`/admin/marketing/events/${eventId}`);
      if (res?.success) {
        showToast("✅ মার্কেটিং ইভেন্ট মুছে ফেলা হয়েছে।");
        setDetailEvent(null);
        await loadEvents();
        await loadDashboardData();
      }
    } catch (err: any) {
      alert(err?.message || "মুছতে ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleBulkAction = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    if (!confirm(`নির্বাচিত ${selectedIds.length}টি ইভেন্টে '${bulkAction}' করতে চান?`)) return;
    setActionLoading("bulk");
    try {
      const res: any = await apiClient.post("/admin/marketing/events/bulk-action", {
        event_ids: selectedIds,
        action: bulkAction,
      });
      if (res?.success) {
        showToast(`✅ ${res.data?.processed_count || selectedIds.length}টি ইভেন্টে অ্যাকশন সম্পন্ন হয়েছে।`);
        setBulkAction("");
        await loadEvents();
        await loadDashboardData();
      }
    } catch (err: any) {
      alert(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportCSV = () => {
    if (events.length === 0) return;
    const headers = ["Event Name", "Platform", "Event ID", "Order #", "Amount", "UTM Source", "UTM Campaign", "Status", "Server Verified", "Dispatched"];
    const rows = events.map((e) => [
      e.event_name,
      e.platform,
      e.event_id,
      e.order_number || "-",
      e.order_amount ?? "-",
      e.utm_source || "-",
      e.utm_campaign || "-",
      e.capi_status,
      e.is_server_verified ? "YES" : "NO",
      e.dispatched_at || e.created_at,
    ]);
    exportToExcelCSV(`porasuna_marketing_events_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

  const copyText = (txt: string) => {
    navigator.clipboard.writeText(txt);
    showToast(`কপি হয়েছে: ${txt}`);
  };

  const roasDisplay = metrics.total_ad_spend > 0 ? `${metrics.roas}x` : "N/A";

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 flex-1 min-w-0">
      {toastMessage && (
        <div className="fixed bottom-5 right-5 left-5 sm:left-auto z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="no-print bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-purple-600">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-purple-600">মার্কেটিং ও মেটা CAPI</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-purple-600 shrink-0" />
            <span>৪. মার্কেটিং ও মেটা CAPI</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            সার্ভার-সাইড Meta Conversions API (CAPI), GA4 ও রিয়েল-টাইম ROAS অ্যাট্রিবিউশন হাব
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              loadDashboardData();
              loadEvents();
            }}
            className="p-2 border border-slate-200 text-slate-600 hover:text-purple-600 rounded-lg cursor-pointer"
            title="রিফ্রেশ"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowUtmModal(true)}
            className="px-3 py-2 rounded-lg border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>UTM ও CAPI টেস্ট</span>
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
            onClick={handleOpenAddEventModal}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ইভেন্ট যোগ করুন</span>
          </button>

        </div>
      </div>

      {/* Unified Tabs */}
      <MarketingNavTabs
        eventsCount={metrics.total_events ?? events.length}
        campaignsCount={metrics.campaigns_count}
        failedEventsCount={metrics.failed_events}
      />

      {/* Integration Status Banner */}
      <div className="no-print bg-white rounded-xl border border-slate-200/90 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
            <ShieldCheck className="w-3.5 h-3.5" />
            Deduplication Active (event_id = order.id)
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
            <Radio className="w-3.5 h-3.5 text-blue-600" />
            Meta CAPI: {metrics.integration_status?.meta_capi_mode || "SANDBOX"}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
            <Radio className="w-3.5 h-3.5 text-amber-600" />
            GA4 MP: {metrics.integration_status?.ga4_mode || "SANDBOX"}
          </span>
        </div>
        <span className="text-[11px] text-slate-500">
          মোট সম্পন্ন অর্ডার: <strong>{metrics.total_orders}টি</strong> ({formatBDTAmount(metrics.total_revenue)})
        </span>
      </div>

      {/* 4 Colorful KPI Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-gradient-to-br from-purple-600 to-indigo-700 rounded-xl p-4 text-white shadow-sm flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-purple-100">মার্কেটিং ROAS</p>
            <p className="text-xl sm:text-3xl font-extrabold mt-1">{roasDisplay}</p>
            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded text-white mt-1 inline-block">
              {metrics.total_ad_spend > 0 ? "Revenue / Ad Spend" : "ব্যয় এন্ট্রি করা হয়নি"}
            </span>
          </div>
          <Sparkles className="w-8 h-8 sm:w-10 sm:h-10 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-pink-600 to-rose-700 rounded-xl p-4 text-white shadow-sm flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-pink-100">বিজ্ঞাপন ব্যয় (Ad Spend)</p>
            <p className="text-xl sm:text-3xl font-extrabold mt-1 truncate">
              {formatBDTAmount(metrics.total_ad_spend)}
            </p>
            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded text-white mt-1 inline-block">
              Facebook + Google
            </span>
          </div>
          <Target className="w-8 h-8 sm:w-10 sm:h-10 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-xl p-4 text-white shadow-sm flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-emerald-100">কস্ট পার পারচেজ (CPP)</p>
            <p className="text-xl sm:text-3xl font-extrabold mt-1">
              {metrics.total_ad_spend > 0 ? formatBDTAmount(metrics.cost_per_purchase) : "N/A"}
            </p>
            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded text-white mt-1 inline-block">
              মোট অর্ডার: {metrics.total_orders}টি
            </span>
          </div>
          <DollarSign className="w-8 h-8 sm:w-10 sm:h-10 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-blue-600 to-cyan-700 rounded-xl p-4 text-white shadow-sm flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-blue-100">CAPI ডেলিভারি রেট</p>
            <p className="text-xl sm:text-3xl font-extrabold mt-1">
              {metrics.capi_delivery_rate ?? metrics.conversion_rate}%
            </p>
            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded text-white mt-1 inline-block">
              {metrics.sent_events ?? 0} / {metrics.total_events ?? events.length} ইভেন্ট প্রেরিত
            </span>
          </div>
          <Percent className="w-8 h-8 sm:w-10 sm:h-10 text-white/30 shrink-0" />
        </div>
      </div>

      {/* Events List Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="no-print p-3 sm:p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
            <div className="relative flex-1 lg:max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="ইভেন্ট ID, অর্ডার #, UTM বা গ্রাহক খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={eventNameFilter}
                onChange={(e) => setEventNameFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
              >
                <option value="ALL">সকল ইভেন্ট</option>
                <option value="Purchase">Purchase</option>
                <option value="InitiateCheckout">InitiateCheckout</option>
                <option value="ViewContent">ViewContent</option>
                <option value="AddToCart">AddToCart</option>
              </select>

              <select
                value={verifiedFilter}
                onChange={(e) => setVerifiedFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
              >
                <option value="ALL">ভেরিফিকেশন: সব</option>
                <option value="true">সার্ভার ভেরিফাইড</option>
                <option value="false">অভেরিফাইড</option>
              </select>

              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
              >
                <option value="ALL">সব তারিখ</option>
                <option value="today">আজ</option>
                <option value="last_7_days">শেষ ৭ দিন</option>
                <option value="this_month">এ মাসে</option>
                <option value="this_year">এ বছরে</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-center bg-slate-100 rounded-xl p-1 text-[11px] font-semibold overflow-x-auto">
              {[
                { id: "ALL", label: "সকল" },
                { id: "SENT", label: "প্রেরিত (Sent)" },
                { id: "PENDING", label: "পেন্ডিং" },
                { id: "FAILED", label: "ব্যর্থ (Failed)" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setCapiStatusFilter(s.id)}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    capiStatusFilter === s.id ? "bg-white text-purple-700 shadow-xs font-bold" : "text-slate-600"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex items-center bg-slate-100 rounded-xl p-1 text-[11px] font-semibold overflow-x-auto">
              {[
                { id: "ALL", label: "সব প্ল্যাটফর্ম" },
                { id: "meta_capi", label: "Meta CAPI" },
                { id: "ga4", label: "Google GA4" },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlatformFilter(p.id)}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    platformFilter === p.id ? "bg-white text-blue-700 shadow-xs font-bold" : "text-slate-600"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-purple-50 border border-purple-200 text-xs">
              <span className="font-bold text-purple-900">{selectedIds.length}টি ইভেন্ট নির্বাচিত</span>
              <div className="flex items-center gap-2">
                <select
                  value={bulkAction}
                  onChange={(e) => setBulkAction(e.target.value)}
                  className="px-2.5 py-1.5 border border-purple-300 rounded-lg bg-white text-xs font-semibold"
                >
                  <option value="">-- বাল্ক অ্যাকশন --</option>
                  <option value="retry">🔄 পুনরায় প্রেরণ (Retry)</option>
                  <option value="mark_sent">✅ SENT চিহ্নিত করুন</option>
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
          ) : events.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">কোনো ইভেন্ট পাওয়া যায়নি।</div>
          ) : (
            events.map((evt) => {
              const st = getCapiStatusStyle(evt.capi_status);
              const pl = getMarketingPlatformStyle(evt.platform);
              return (
                <div key={evt.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(evt.id)}
                        onChange={() =>
                          setSelectedIds((prev) => (prev.includes(evt.id) ? prev.filter((x) => x !== evt.id) : [...prev, evt.id]))
                        }
                        className="mt-1 w-4 h-4 rounded"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-purple-700">{evt.event_name}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${pl.cls}`}>{pl.label}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(evt.event_id)}
                          className="text-[11px] font-mono text-slate-500 mt-0.5 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span className="truncate max-w-[180px]">{evt.event_id}</span>
                          <Copy className="w-2.5 h-2.5" />
                        </button>
                        {evt.order_number && (
                          <Link href={`/dashboard/orders?search=${evt.order_number}`} className="block text-[11px] font-mono font-bold text-blue-600 mt-0.5">
                            {evt.order_number} {evt.order_amount ? `(${formatBDTAmount(evt.order_amount)})` : ""}
                          </Link>
                        )}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${st.cls}`}>
                      {evt.capi_status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl">
                    <span className="font-semibold text-slate-700">{evt.user_name}</span>
                    {(evt.utm_source || evt.utm_campaign) && (
                      <span className="font-mono text-[10px] text-purple-700">
                        {evt.utm_source || "-"} / {evt.utm_campaign || "-"}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailEvent(evt)}
                      className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> পেলোড JSON
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading === `retry_${evt.id}`}
                      onClick={() => handleRetryEvent(evt.id)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(evt.id, evt.event_name, evt.event_id)}
                      className="min-h-[36px] p-2 rounded-lg bg-rose-50 text-rose-700 cursor-pointer"
                    >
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
                    checked={events.length > 0 && selectedIds.length === events.length}
                    onChange={() => setSelectedIds(selectedIds.length === events.length ? [] : events.map((e) => e.id))}
                    className="w-4 h-4 rounded"
                  />
                </th>
                <th className="py-3 px-3">ইভেন্ট ও প্ল্যাটফর্ম</th>
                <th className="py-3 px-3">ইভেন্ট আইডি</th>
                <th className="py-3 px-3">অর্ডার ও গ্রাহক</th>
                <th className="py-3 px-3">UTM অ্যাট্রিবিউশন</th>
                <th className="py-3 px-3 text-center">ভেরিফাইড</th>
                <th className="py-3 px-3">CAPI স্ট্যাটাস</th>
                <th className="py-3 px-3">সময়</th>
                <th className="py-3 px-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : events.length === 0 ? (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">কোনো ইভেন্ট পাওয়া যায়নি।</td></tr>
              ) : (
                events.map((evt) => {
                  const st = getCapiStatusStyle(evt.capi_status);
                  const pl = getMarketingPlatformStyle(evt.platform);
                  return (
                    <tr key={evt.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(evt.id)}
                          onChange={() =>
                            setSelectedIds((prev) => (prev.includes(evt.id) ? prev.filter((x) => x !== evt.id) : [...prev, evt.id]))
                          }
                          className="w-4 h-4 rounded"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-purple-700 block">{evt.event_name}</span>
                        <span className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold border ${pl.cls}`}>
                          {pl.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] max-w-[160px] truncate" title={evt.event_id}>
                        <button type="button" onClick={() => setDetailEvent(evt)} className="hover:text-purple-700 hover:underline cursor-pointer">
                          {evt.event_id}
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        {evt.order_number ? (
                          <Link href={`/dashboard/orders?search=${evt.order_number}`} className="font-mono font-semibold text-blue-600 hover:underline block">
                            {evt.order_number} {evt.order_amount ? `(৳${evt.order_amount})` : ""}
                          </Link>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                        <span className="text-[11px] font-medium text-slate-800 block">{evt.user_name}</span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                        {evt.utm_source || evt.utm_campaign ? (
                          <span>{evt.utm_source || "-"} / {evt.utm_campaign || "-"}</span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {evt.is_server_verified ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 mx-auto" />
                        ) : (
                          <span className="text-slate-400">না</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.cls}`}>{evt.capi_status}</span>
                      </td>
                      <td className="py-3 px-3 text-slate-500 font-mono text-[10px]">
                        {evt.dispatched_at || evt.created_at}
                      </td>
                      <td className="py-3 px-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailEvent(evt)}
                          className="p-1.5 rounded-md bg-purple-50 text-purple-700 hover:bg-purple-100 cursor-pointer"
                          title="JSON পেলোড দেখুন"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={actionLoading === `retry_${evt.id}`}
                          onClick={() => handleRetryEvent(evt.id)}
                          className="p-1.5 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                          title="পুনরায় প্রেরণ"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${actionLoading === `retry_${evt.id}` ? "animate-spin" : ""}`} />
                        </button>
                        <button
                          type="button"
                          disabled={actionLoading === `delete_${evt.id}`}
                          onClick={() => handleDeleteEvent(evt.id, evt.event_name, evt.event_id)}
                          className="p-1.5 rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                          title="মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Add Event Modal */}
      {showAddEventModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <Target className="w-5 h-5 text-purple-600" />
                <h3 className="text-base">মার্কেটিং ইভেন্ট তৈরি করুন</h3>
              </div>
              <button type="button" onClick={() => setShowAddEventModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {optionsLoading ? (
              <div className="py-10 text-center text-xs text-slate-400">অপশন লোড হচ্ছে...</div>
            ) : (
              <form onSubmit={handleCreateEvent} className="space-y-3.5 mt-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ইভেন্টের নাম *</label>
                    <select
                      value={newEvent.event_name}
                      onChange={(e) => setNewEvent({ ...newEvent, event_name: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                      required
                    >
                      <option value="Purchase">Purchase</option>
                      <option value="InitiateCheckout">InitiateCheckout</option>
                      <option value="ViewContent">ViewContent</option>
                      <option value="AddToCart">AddToCart</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">প্ল্যাটফর্ম *</label>
                    <select
                      value={newEvent.platform}
                      onChange={(e) => setNewEvent({ ...newEvent, platform: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                      required
                    >
                      <option value="meta_capi">Meta CAPI</option>
                      <option value="ga4">Google GA4</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">অর্ডার রেফারেন্স</label>
                  <select
                    value={newEvent.order_id}
                    onChange={(e) => {
                      const ord = eventOptions.orders.find((o) => o.id === e.target.value);
                      setNewEvent({
                        ...newEvent,
                        order_id: e.target.value,
                        user_id: ord?.user_id || newEvent.user_id,
                        utm_source: ord?.utm_source || newEvent.utm_source,
                        utm_campaign: ord?.utm_campaign || newEvent.utm_campaign,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- কোনো অর্ডার নয় --</option>
                    {eventOptions.orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_number} — {o.customer_name} (৳{o.payable_amount})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">UTM Source</label>
                    <input
                      type="text"
                      placeholder="facebook"
                      value={newEvent.utm_source}
                      onChange={(e) => setNewEvent({ ...newEvent, utm_source: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">UTM Campaign</label>
                    <input
                      type="text"
                      placeholder="eid_offer"
                      value={newEvent.utm_campaign}
                      onChange={(e) => setNewEvent({ ...newEvent, utm_campaign: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">কাস্টম ইভেন্ট আইডি (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    placeholder="খালি রাখলে স্বয়ংক্রিয় তৈরি হবে"
                    value={newEvent.event_id}
                    onChange={(e) => setNewEvent({ ...newEvent, event_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CAPI স্ট্যাটাস</label>
                  <select
                    value={newEvent.capi_status}
                    onChange={(e) => setNewEvent({ ...newEvent, capi_status: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="SENT">SENT (প্রেরিত)</option>
                    <option value="PENDING">PENDING (অপেক্ষমাণ)</option>
                    <option value="FAILED">FAILED (ব্যর্থ)</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowAddEventModal(false)} className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg cursor-pointer">
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading === "create_event"}
                    className="px-5 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold rounded-lg cursor-pointer"
                  >
                    {actionLoading === "create_event" ? "তৈরি হচ্ছে..." : "সংরক্ষণ করুন"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <EventPayloadDrawer
        event={detailEvent}
        actionLoading={actionLoading}
        onClose={() => setDetailEvent(null)}
        onRetry={handleRetryEvent}
        onUpdateStatus={handleUpdateEventStatus}
        onDelete={handleDeleteEvent}
        onCopy={copyText}
      />

      <UtmBuilderModal open={showUtmModal} onClose={() => setShowUtmModal(false)} />
    </div>
  );
}

export default function MarketingDashboard() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500 text-xs">লোডিং মার্কেটিং ড্যাশবোর্ড...</div>}>
      <MarketingDashboardContent />
    </Suspense>
  );
}
