"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  TrendingUp,
  Search,
  DollarSign,
  Target,
  BarChart3,
  ExternalLink,
  ChevronRight,
  Sparkles,
  Plus,
  Trash2,
  X,
  RefreshCw,
  CheckCircle2,
  Layers,
  Edit,
  Link2,
  FileSpreadsheet,
  Printer,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import MarketingNavTabs from "@/components/dashboard/marketing/MarketingNavTabs";
import UtmBuilderModal from "@/components/dashboard/marketing/UtmBuilderModal";
import {
  MarketingCampaignRecord,
  getBackendOrigin,
  formatBDTAmount,
  getMarketingPlatformStyle,
} from "@/components/dashboard/marketing/types";

const emptyCampaignForm = () => ({
  utm_campaign: "",
  platform: "facebook",
  utm_source: "facebook",
  utm_medium: "cpc",
  utm_content: "",
  daily_ad_spend: "",
  recorded_date: new Date().toISOString().split("T")[0],
});

export default function MarketingCampaignsPage() {
  const [campaigns, setCampaigns] = useState<MarketingCampaignRecord[]>([]);
  const [aggregated, setAggregated] = useState<any[]>([]);
  const [viewMode, setViewMode] = useState<"daily" | "aggregated">("daily");
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState(emptyCampaignForm);
  const [showUtmModal, setShowUtmModal] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (platformFilter !== "ALL") q.set("platform", platformFilter);
      if (dateFilter !== "ALL") q.set("date_filter", dateFilter);

      const [dailyRes, aggRes]: [any, any] = await Promise.all([
        apiClient.get(`/admin/marketing/campaigns?${q.toString()}`),
        apiClient.get("/admin/analytics/campaigns").catch(() => null),
      ]);
      if (dailyRes?.success && dailyRes.data) {
        setCampaigns(dailyRes.data);
        setSelectedIds([]);
      }
      if (aggRes?.success && Array.isArray(aggRes.data)) {
        setAggregated(aggRes.data);
      }
    } catch (err) {
      console.warn("Could not load campaigns:", err);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, platformFilter, dateFilter]);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  const openCreateModal = () => {
    setEditingId(null);
    setFormState(emptyCampaignForm());
    setShowModal(true);
  };

  const openEditModal = (c: MarketingCampaignRecord) => {
    setEditingId(c.id);
    setFormState({
      utm_campaign: c.utm_campaign,
      platform: c.platform,
      utm_source: c.utm_source,
      utm_medium: c.utm_medium,
      utm_content: c.utm_content || "",
      daily_ad_spend: String(c.daily_ad_spend ?? 0),
      recorded_date: c.recorded_date,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.utm_campaign.trim()) {
      alert("অনুগ্রহ করে ক্যাম্পেইনের নাম লিখুন।");
      return;
    }
    setActionLoading("save_campaign");
    try {
      const payload: any = {
        utm_campaign: formState.utm_campaign.trim(),
        platform: formState.platform,
        utm_source: formState.utm_source.trim() || formState.platform,
        utm_medium: formState.utm_medium.trim() || "cpc",
        utm_content: formState.utm_content.trim() || "",
        daily_ad_spend: formState.daily_ad_spend ? Number(formState.daily_ad_spend) : 0,
        recorded_date: formState.recorded_date,
      };
      const res: any = editingId
        ? await apiClient.patch(`/admin/marketing/campaigns/${editingId}`, payload)
        : await apiClient.post("/admin/marketing/campaigns", payload);

      if (res?.success) {
        showToast(`✅ ${res.message || "ক্যাম্পেইন সংরক্ষিত হয়েছে।"}`);
        setShowModal(false);
        await loadCampaigns();
      }
    } catch (err: any) {
      alert(err?.message || "ক্যাম্পেইন সংরক্ষণ ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteCampaign = async (campaignId: string, campaignName: string) => {
    if (!confirm(`আপনি কি নিশ্চিত যে ক্যাম্পেইন "${campaignName}" মুছে ফেলতে চান?`)) return;
    setActionLoading(`delete_${campaignId}`);
    try {
      const res: any = await apiClient.delete(`/admin/marketing/campaigns/${campaignId}`);
      if (res?.success) {
        showToast("✅ ক্যাম্পেইন মুছে ফেলা হয়েছে।");
        await loadCampaigns();
      }
    } catch (err: any) {
      alert(err?.message || "মুছতে ব্যর্থ হয়েছে।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`নির্বাচিত ${selectedIds.length}টি ক্যাম্পেইন রেকর্ড মুছে ফেলতে চান?`)) return;
    setActionLoading("bulk");
    try {
      const res: any = await apiClient.post("/admin/marketing/campaigns/bulk-action", {
        campaign_ids: selectedIds,
        action: "delete",
      });
      if (res?.success) {
        showToast(`✅ ${res.data?.processed_count || selectedIds.length}টি রেকর্ড মুছে ফেলা হয়েছে।`);
        await loadCampaigns();
      }
    } catch (err: any) {
      alert(err?.message || "বাল্ক মুছতে ব্যর্থ।");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportCSV = () => {
    if (campaigns.length === 0) return;
    const headers = ["Campaign", "Platform", "Source", "Medium", "Content", "Daily Spend", "Day Revenue", "Orders", "ROAS", "Date"];
    const rows = campaigns.map((c) => [
      c.utm_campaign,
      c.platform,
      c.utm_source,
      c.utm_medium,
      c.utm_content || "-",
      c.daily_ad_spend,
      c.revenue,
      c.orders_count,
      c.roas,
      c.recorded_date,
    ]);
    exportToExcelCSV(`porasuna_campaigns_${new Date().toISOString().split("T")[0]}`, headers, rows);
  };

  // Accurate totals without double-counting across daily rows (aggregated uses unique platform+utm_campaign)
  const totalSpend = campaigns.reduce((acc, c) => acc + Number(c.daily_ad_spend || 0), 0);
  const totalRevenue =
    aggregated.length > 0
      ? aggregated.reduce((acc, a) => acc + Number(a.revenue || 0), 0)
      : campaigns.reduce((acc, c) => acc + Number(c.revenue || 0), 0);
  const totalOrders =
    aggregated.length > 0
      ? aggregated.reduce((acc, a) => acc + Number(a.orders_count || 0), 0)
      : campaigns.reduce((acc, c) => acc + Number(c.orders_count || 0), 0);
  const avgRoas = totalSpend > 0 ? `${(totalRevenue / totalSpend).toFixed(2)}x` : "N/A";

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
            <Link href="/dashboard" className="hover:text-purple-600">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <Link href="/dashboard/marketing" className="hover:text-purple-600">মার্কেটিং ও মেটা CAPI</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-indigo-600">ক্যাম্পেইন পারফরম্যান্স</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-600 shrink-0" />
            <span>ক্যাম্পেইন ও বিজ্ঞাপন ব্যয় (Campaigns)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Meta ও Google Ads-এর দৈনিক বিজ্ঞাপন ব্যয়, UTM অ্যাট্রিবিউশন, প্রকৃত রাজস্ব ও ROAS বিশ্লেষণ
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={() => loadCampaigns()} className="p-2 border border-slate-200 text-slate-600 hover:text-indigo-600 rounded-lg cursor-pointer">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowUtmModal(true)}
            className="px-3 py-2 rounded-lg border border-purple-200 bg-purple-50 text-purple-800 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>UTM বিল্ডার</span>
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
            onClick={openCreateModal}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ক্যাম্পেইন যোগ করুন</span>
          </button>

        </div>
      </div>

      <MarketingNavTabs campaignsCount={campaigns.length} />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">মোট বিজ্ঞাপন ব্যয়</p>
          <p className="text-lg sm:text-2xl font-bold text-slate-900 mt-1 font-mono">{formatBDTAmount(totalSpend)}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-xs">
          <p className="text-[11px] font-semibold text-emerald-700">অ্যাট্রিবিউটেড রাজস্ব</p>
          <p className="text-lg sm:text-2xl font-bold text-emerald-600 mt-1 font-mono">{formatBDTAmount(totalRevenue)}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-xs">
          <p className="text-[11px] font-semibold text-blue-700">গড় ROAS</p>
          <p className="text-lg sm:text-2xl font-bold text-blue-600 mt-1">{avgRoas}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-xs">
          <p className="text-[11px] font-semibold text-purple-700">অ্যাট্রিবিউটেড অর্ডার</p>
          <p className="text-lg sm:text-2xl font-bold text-purple-600 mt-1">{totalOrders} টি</p>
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
                placeholder="ক্যাম্পেইন, সোর্স বা কনটেন্ট খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <div className="flex items-center bg-slate-100 rounded-xl p-1 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setViewMode("daily")}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    viewMode === "daily" ? "bg-white text-indigo-700 shadow-xs font-bold" : "text-slate-600"
                  }`}
                >
                  দৈনিক এন্ট্রি ({campaigns.length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("aggregated")}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    viewMode === "aggregated" ? "bg-white text-indigo-700 shadow-xs font-bold" : "text-slate-600"
                  }`}
                >
                  সামগ্রিক ক্যাম্পেইন ROI ({aggregated.length})
                </button>
              </div>
            </div>
          </div>

          {viewMode === "daily" && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
              <div className="flex items-center bg-slate-100 rounded-xl p-1 text-[11px] font-semibold overflow-x-auto">
                {[
                  { id: "ALL", label: "সব চ্যানেল" },
                  { id: "facebook", label: "Facebook / Meta" },
                  { id: "google", label: "Google Ads" },
                  { id: "direct", label: "Direct" },
                  { id: "other", label: "Other" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlatformFilter(p.id)}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                      platformFilter === p.id ? "bg-white text-indigo-700 shadow-xs font-bold" : "text-slate-600"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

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
          )}

          {viewMode === "daily" && selectedIds.length > 0 && (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs">
              <span className="font-bold text-rose-900">{selectedIds.length}টি ক্যাম্পেইন নির্বাচিত</span>
              <button
                type="button"
                disabled={actionLoading === "bulk"}
                onClick={handleBulkDelete}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
              >
                নির্বাচিতগুলো মুছুন
              </button>
            </div>
          )}
        </div>

        {/* AGGREGATED ROI VIEW */}
        {viewMode === "aggregated" ? (
          <div className="divide-y divide-slate-100">
            {aggregated.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">কোনো অ্যাগ্রিগেটেড ক্যাম্পেইন ডেটা নেই।</div>
            ) : (
              aggregated.map((ag, idx) => {
                const pl = getMarketingPlatformStyle(ag.platform);
                return (
                  <div key={ag.utm_campaign + idx} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-sm text-slate-900">{ag.utm_campaign}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${pl.cls}`}>{pl.label}</span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                        {ag.utm_source} / {ag.utm_medium}
                      </p>
                    </div>
                    <div className="grid grid-cols-4 gap-3 text-right text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 block">ব্যয়</span>
                        <strong className="font-mono">{formatBDTAmount(ag.total_ad_spend)}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">রাজস্ব</span>
                        <strong className="font-mono text-emerald-700">{formatBDTAmount(ag.revenue)}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">ROAS</span>
                        <strong className="font-mono text-blue-600">{ag.total_ad_spend > 0 ? `${ag.roas}x` : "N/A"}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">অর্ডার</span>
                        <strong className="font-mono">{ag.orders_count}টি</strong>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <>
            {/* MOBILE CARDS (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {loading ? (
                <div className="p-8 text-center text-xs text-slate-400">লোড হচ্ছে...</div>
              ) : campaigns.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">কোনো ক্যাম্পেইন পাওয়া যায়নি।</div>
              ) : (
                campaigns.map((c) => {
                  const pl = getMarketingPlatformStyle(c.platform);
                  return (
                    <div key={c.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(c.id)}
                            onChange={() =>
                              setSelectedIds((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))
                            }
                            className="mt-1 w-4 h-4 rounded"
                          />
                          <div className="min-w-0">
                            <p className="font-mono font-bold text-sm text-slate-900 break-all">{c.utm_campaign}</p>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${pl.cls}`}>{pl.label}</span>
                              <span className="text-[10px] font-mono text-slate-500">{c.recorded_date}</span>
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-xs px-2 py-1 rounded bg-blue-50 text-blue-700 shrink-0">
                          {c.daily_ad_spend > 0 ? `${c.roas}x` : "N/A"}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl">
                        <div>ব্যয়: <strong className="font-mono">{formatBDTAmount(c.daily_ad_spend)}</strong></div>
                        <div>রাজস্ব: <strong className="font-mono text-emerald-700">{formatBDTAmount(c.revenue)}</strong></div>
                        <div>অর্ডার: <strong className="font-mono">{c.orders_count}টি</strong></div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5" /> এডিট
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCampaign(c.id, c.utm_campaign)}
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
                        checked={campaigns.length > 0 && selectedIds.length === campaigns.length}
                        onChange={() => setSelectedIds(selectedIds.length === campaigns.length ? [] : campaigns.map((c) => c.id))}
                        className="w-4 h-4 rounded"
                      />
                    </th>
                    <th className="py-3 px-3">ক্যাম্পেইন ও কনটেন্ট</th>
                    <th className="py-3 px-3">চ্যানেল</th>
                    <th className="py-3 px-3">UTM সোর্স / মিডিয়াম</th>
                    <th className="py-3 px-3">দৈনিক ব্যয়</th>
                    <th className="py-3 px-3">ঐ দিনের রাজস্ব</th>
                    <th className="py-3 px-3">ROAS</th>
                    <th className="py-3 px-3">তারিখ</th>
                    <th className="py-3 px-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={9} className="py-8 text-center text-slate-400">লোড হচ্ছে...</td></tr>
                  ) : campaigns.length === 0 ? (
                    <tr><td colSpan={9} className="py-8 text-center text-slate-400">কোনো ক্যাম্পেইন রেকর্ড পাওয়া যায়নি।</td></tr>
                  ) : (
                    campaigns.map((c) => {
                      const pl = getMarketingPlatformStyle(c.platform);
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
                            <span className="font-bold font-mono text-slate-900 block">{c.utm_campaign}</span>
                            {c.utm_content && <span className="text-[10px] font-mono text-slate-400">Content: {c.utm_content}</span>}
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${pl.cls}`}>{pl.label}</span>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                            {c.utm_source} / {c.utm_medium}
                          </td>
                          <td className="py-3 px-3 font-bold font-mono text-slate-900">{formatBDTAmount(c.daily_ad_spend)}</td>
                          <td className="py-3 px-3 font-bold font-mono text-emerald-600">
                            {formatBDTAmount(c.revenue)}
                            <span className="block text-[10px] text-slate-400 font-normal">({c.orders_count}টি অর্ডার)</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-mono font-extrabold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                              {c.daily_ad_spend > 0 ? `${c.roas}x` : "N/A"}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">{c.recorded_date}</td>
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
                              onClick={() => handleDeleteCampaign(c.id, c.utm_campaign)}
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
          </>
        )}
      </div>

      {/* Add / Edit Campaign Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <Layers className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base">{editingId ? "ক্যাম্পেইন সম্পাদনা করুন" : "মার্কেটিং ক্যাম্পেইন ও ব্যয় যোগ করুন"}</h3>
              </div>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">ক্যাম্পেইনের নাম (UTM Campaign) *</label>
                <input
                  type="text"
                  placeholder="যেমন: ssc_math_cq_promo"
                  value={formState.utm_campaign}
                  onChange={(e) => setFormState({ ...formState, utm_campaign: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">প্ল্যাটফর্ম *</label>
                <select
                  value={formState.platform}
                  onChange={(e) => {
                    const plat = e.target.value;
                    setFormState({
                      ...formState,
                      platform: plat,
                      utm_source: plat === "facebook" ? "facebook" : plat === "google" ? "google" : plat,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  required
                >
                  <option value="facebook">Facebook / Meta Ads</option>
                  <option value="google">Google Ads</option>
                  <option value="direct">Direct / Organic</option>
                  <option value="other">Other Campaign</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">UTM Source</label>
                  <input
                    type="text"
                    value={formState.utm_source}
                    onChange={(e) => setFormState({ ...formState, utm_source: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">UTM Medium</label>
                  <input
                    type="text"
                    value={formState.utm_medium}
                    onChange={(e) => setFormState({ ...formState, utm_medium: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">UTM Content / Ad Creative (ঐচ্ছিক)</label>
                <input
                  type="text"
                  placeholder="video_ad_01"
                  value={formState.utm_content}
                  onChange={(e) => setFormState({ ...formState, utm_content: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">দৈনিক বিজ্ঞাপন ব্যয় (৳)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formState.daily_ad_spend}
                    onChange={(e) => setFormState({ ...formState, daily_ad_spend: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">তারিখ *</label>
                  <input
                    type="date"
                    value={formState.recorded_date}
                    onChange={(e) => setFormState({ ...formState, recorded_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg cursor-pointer">
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "save_campaign"}
                  className="px-5 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold rounded-lg cursor-pointer"
                >
                  {actionLoading === "save_campaign" ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <UtmBuilderModal open={showUtmModal} onClose={() => setShowUtmModal(false)} />
    </div>
  );
}
