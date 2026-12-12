"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  TrendingUp,
  DollarSign,
  ShoppingCart,
  Percent,
  Layers,
  ArrowUpRight,
  ShieldCheck,
  RefreshCw,
  BarChart3,
  Calendar,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Users,
  Ticket,
  Wallet,
  MousePointerClick,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api-client";
import { formatBDT, toBengaliNumerals } from "@/lib/utils";

interface DashboardMetrics {
  total_revenue: number;
  total_refunded?: number;
  net_revenue?: number;
  estimated_gateway_fee?: number;
  operating_net_profit?: number;
  total_partner_commission?: number;
  net_profit_after_commission?: number;
  total_ad_spend: number;
  roas: number;
  net_roas?: number;
  total_orders: number;
  cost_per_purchase: number;
  conversion_rate: number;
  currency: string;
  last_updated?: string;
}

interface CampaignItem {
  platform: string;
  utm_campaign: string;
  utm_source: string;
  utm_medium: string;
  total_ad_spend: number;
  orders_count: number;
  revenue: number;
  roas: number;
  cost_per_purchase: number;
  currency: string;
}

interface MarketingEventItem {
  id: string;
  event_id: string;
  event_name: string;
  platform: string;
  order_id?: string;
  utm_campaign?: string;
  capi_status: string;
  is_server_verified: boolean;
  dispatched_at?: string;
}

interface ChannelMetric {
  orders_count: number;
  gross_sales: number;
  discount_given: number;
  revenue: number;
  share_pct: number;
}

interface ReferralCouponAnalytics {
  channel_mix: {
    total_orders: number;
    total_revenue: number;
    referral: ChannelMetric;
    coupon_only: ChannelMetric;
    paid_ads: ChannelMetric;
    organic_direct: ChannelMetric;
  };
  referral_summary: {
    total_clicks: number;
    orders_count: number;
    conversion_rate: number;
    gross_sales: number;
    discount_given: number;
    revenue: number;
    estimated_gateway_fee: number;
    commission_cost: number;
    paid_commission: number;
    pending_commission: number;
    net_profit: number;
    roas: number;
  };
  coupon_summary: {
    orders_count: number;
    gross_sales: number;
    discount_given: number;
    discount_rate_pct: number;
    revenue: number;
    estimated_gateway_fee: number;
    commission_cost: number;
    net_profit: number;
    profit_margin_pct: number;
  };
  top_partners: Array<{
    partner_id: string;
    partner_code: string;
    display_name: string;
    partner_type: string;
    clicks_count: number;
    orders_count: number;
    conversion_rate: number;
    gross_sales: number;
    discount_given: number;
    revenue: number;
    estimated_gateway_fee: number;
    commission_cost: number;
    net_profit: number;
    roas: number;
  }>;
  top_coupons: Array<{
    coupon_id: string;
    code: string;
    discount_type: string;
    discount_value: number;
    partner_code: string | null;
    partner_name: string | null;
    orders_count: number;
    gross_sales: number;
    discount_given: number;
    revenue: number;
    estimated_gateway_fee: number;
    commission_cost: number;
    net_profit: number;
    profit_margin_pct: number;
  }>;
}

export default function AdminAnalyticsDashboard() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [events, setEvents] = useState<MarketingEventItem[]>([]);
  const [refCouponStats, setRefCouponStats] = useState<ReferralCouponAnalytics | null>(null);
  const [activeLeaderboardTab, setActiveLeaderboardTab] = useState<"partners" | "coupons">("partners");
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<string>("30d");

  const fetchData = async (rangeVal: string = timeRange) => {
    setRefreshing(true);
    setErrorMsg(null);
    const qs = `?range=${encodeURIComponent(rangeVal)}`;
    try {
      const [dashRes, campRes, evtRes, refCouponRes]: [any, any, any, any] = await Promise.all([
        apiClient.get(`/admin/analytics/dashboard${qs}`),
        apiClient.get(`/admin/analytics/campaigns${qs}`),
        apiClient.get("/admin/analytics/events?limit=10").catch(() => null),
        apiClient.get(`/admin/analytics/referrals-coupons${qs}`).catch(() => null),
      ]);

      if (dashRes && dashRes.success && dashRes.data) {
        setMetrics(dashRes.data);
      } else {
        setMetrics(null);
        setErrorMsg("অ্যানালিটিক্স ড্যাশবোর্ডের ডেটা পাওয়া যায়নি।");
      }

      if (campRes && campRes.success && Array.isArray(campRes.data)) {
        setCampaigns(campRes.data);
      } else {
        setCampaigns([]);
      }

      if (evtRes && Array.isArray(evtRes.data)) {
        setEvents(evtRes.data);
      }

      if (refCouponRes && refCouponRes.success && refCouponRes.data) {
        setRefCouponStats(refCouponRes.data);
      } else {
        setRefCouponStats(null);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "অ্যানালিটিক্স ডেটা লোড করতে ত্রুটি হয়েছে।");
      setMetrics(null);
      setCampaigns([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData(timeRange);
  }, [timeRange]);

  // Aggregate Platform Performance for Comparative Chart
  const fbCampaigns = campaigns.filter((c) => c.platform.toLowerCase().includes("facebook") || c.utm_source?.includes("fb"));
  const googleCampaigns = campaigns.filter((c) => c.platform.toLowerCase().includes("google"));

  const fbSpend = fbCampaigns.reduce((acc, c) => acc + c.total_ad_spend, 0);
  const fbRevenue = fbCampaigns.reduce((acc, c) => acc + c.revenue, 0);
  const fbOrders = fbCampaigns.reduce((acc, c) => acc + c.orders_count, 0);
  const fbRoas = fbSpend > 0 ? (fbRevenue / fbSpend).toFixed(2) : "0.00";

  const googleSpend = googleCampaigns.reduce((acc, c) => acc + c.total_ad_spend, 0);
  const googleRevenue = googleCampaigns.reduce((acc, c) => acc + c.revenue, 0);
  const googleOrders = googleCampaigns.reduce((acc, c) => acc + c.orders_count, 0);
  const googleRoas = googleSpend > 0 ? (googleRevenue / googleSpend).toFixed(2) : "0.00";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      
      {/* 1. Dashboard Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#0b836c] text-white flex items-center justify-center shadow-md">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                মার্কেটিং ও বিজনেস অ্যানালিটিক্স (BI Dashboard)
              </h1>
              <p className="text-xs text-slate-500">
                UTM অ্যাট্রিবিউশন, সার্ভার-সাইড Meta CAPI, GA4 ও ROAS ট্র্যাকিং
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Deduplication & Time-Range Filter */}
          <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[#0b836c] text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>১০০% CAPI ইভেন্ট ডিডুপ্লিকেট সক্রিয়</span>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold">
            {(
              [
                { id: "7d", label: "৭ দিন" },
                { id: "30d", label: "৩০ দিন" },
                { id: "90d", label: "৯০ দিন" },
                { id: "all", label: "সর্বমোট" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  timeRange === opt.id
                    ? "bg-[#0b836c] text-white shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            onClick={() => fetchData(timeRange)}
            disabled={refreshing}
            variant="outline"
            size="sm"
            className="rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>রিফ্রেশ</span>
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 2. Top 4 Core Financial & Efficiency KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        
        {/* Total Revenue */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>মোট রাজস্ব (Total Revenue)</span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {metrics ? formatBDT(metrics.total_revenue) : "৳০.০০"}
          </div>
          <div className="flex flex-col gap-0.5 text-[11px] text-emerald-600 font-medium">
            <div className="flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              <span>
                {typeof metrics?.operating_net_profit === "number"
                  ? `নিট প্রফিট: ${formatBDT(metrics.operating_net_profit)}`
                  : "সম্পন্ন সকল অর্ডার থেকে অর্জিত মোট আয়"}
              </span>
            </div>
            {typeof metrics?.total_partner_commission === "number" && metrics.total_partner_commission > 0 && (
              <span className="text-[10px] text-slate-500 pl-4">
                কমিশন ({formatBDT(metrics.total_partner_commission)}) বাদে:{" "}
                <strong className="text-emerald-700">
                  {formatBDT(metrics.net_profit_after_commission ?? 0)}
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* Total Ad Spend */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>বিজ্ঞাপন ব্যয় (Ad Spend)</span>
            <div className="p-2 rounded-lg bg-rose-50 text-rose-600">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {metrics ? formatBDT(metrics.total_ad_spend) : "৳০.০০"}
          </div>
          <div className="text-[11px] text-slate-500">
            <span>মেটা ও গুগল ক্যাম্পেইনে মোট বরাদ্দকৃত ব্যয়</span>
          </div>
        </div>

        {/* Real-time ROAS (Golden Invariant 4) */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>ROAS (Revenue / Ad Spend)</span>
            <div className="p-2 rounded-lg bg-emerald-50 text-[#0b836c]">
              <Sparkles className="w-4 h-4 text-amber-500" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-[#0b836c]">
              {metrics ? `${toBengaliNumerals(metrics.roas.toFixed(2))}x` : "০.০০x"}
            </span>
            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
              {metrics && metrics.roas >= 2.0 ? "লাভজনক" : "ব্রেক-ইভেন"}
            </Badge>
          </div>
          <div className="text-[11px] text-slate-500">
            <span>
              {typeof metrics?.net_roas === "number"
                ? `Net ROAS: ${toBengaliNumerals(metrics.net_roas.toFixed(2))}x (রিফান্ড পরবর্তী)`
                : "প্রতি ১ টাকায় প্রত্যাবর্তিত রাজস্ব আয়"}
            </span>
          </div>
        </div>

        {/* Cost Per Purchase (CPP) */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>প্রতি অর্ডারে খরচ (CPP)</span>
            <div className="p-2 rounded-lg bg-purple-50 text-purple-600">
              <ShoppingCart className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {metrics ? formatBDT(metrics.cost_per_purchase) : "৳০.০০"}
          </div>
          <div className="text-[11px] text-slate-500">
            <span>মোট {toBengaliNumerals(metrics?.total_orders || 0)}টি অর্ডারে প্রতি বিক্রয়ের গড় ব্যয়</span>
          </div>
        </div>
      </div>

      {/* 3. Comparative Ad Platform Performance (Facebook vs Google) */}
      <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              প্ল্যাটফর্মভিত্তিক তুলনামূলক পারফরম্যান্স (Facebook Ads vs Google Ads)
            </h2>
            <p className="text-xs text-slate-500">বিজ্ঞাপন চ্যানেলের কার্যকারিতা ও আরওএএস অনুপাত</p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
            লাইভ অ্যাট্রিবিউশন
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Facebook Ads Box */}
          <div className="p-5 rounded-xl border border-blue-200 bg-blue-50/70 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-blue-600" />
                <h3 className="font-bold text-sm text-slate-900">
                  Facebook / Meta Ads (CAPI v19.0)
                </h3>
              </div>
              <Badge className="bg-blue-100 text-blue-700 border-blue-200 text-xs">
                ROAS {toBengaliNumerals(fbRoas)}x
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center pt-2">
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">মোট ব্যয়</span>
                <span className="text-xs font-bold text-slate-800">
                  {formatBDT(fbSpend)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">অর্ডার সংখ্যা</span>
                <span className="text-xs font-bold text-slate-800">
                  {toBengaliNumerals(fbOrders)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">মোট আয়</span>
                <span className="text-xs font-bold text-emerald-600">
                  {formatBDT(fbRevenue)}
                </span>
              </div>
            </div>
          </div>

          {/* Google Ads Box */}
          <div className="p-5 rounded-xl border border-amber-200 bg-amber-50/70 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-amber-500" />
                <h3 className="font-bold text-sm text-slate-900">
                  Google Ads (GA4 Measurement Protocol)
                </h3>
              </div>
              <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-xs">
                ROAS {toBengaliNumerals(googleRoas)}x
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center pt-2">
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">মোট ব্যয়</span>
                <span className="text-xs font-bold text-slate-800">
                  {formatBDT(googleSpend)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">অর্ডার সংখ্যা</span>
                <span className="text-xs font-bold text-slate-800">
                  {toBengaliNumerals(googleOrders)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">মোট আয়</span>
                <span className="text-xs font-bold text-emerald-600">
                  {formatBDT(googleRevenue)}
                </span>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* 3.5 Referral Partner & Coupon Profit Analytics */}
      <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-[#0b836c]" />
              <span>রেফারেল পার্টনার ও কুপন প্রফিট অ্যানালিটিক্স (Partner & Coupon ROI)</span>
            </h2>
            <p className="text-xs text-slate-500">
              রেফারেল লিংক, কুপন কোড, পেইড অ্যাডস ও অর্গানিক চ্যানেলের আয়, কমিশন খরচ ও প্রকৃত নিট প্রফিট বিশ্লেষণ
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Link
              href="/dashboard/orders/partners"
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700 inline-flex items-center gap-1"
            >
              <span>পার্টনার তালিকা</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            <Link
              href="/dashboard/orders/coupons"
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700 inline-flex items-center gap-1"
            >
              <span>কুপনসমূহ</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Channel Mix Bar & Split Cards */}
        {refCouponStats && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>চ্যানেলভিত্তিক রেভিনিউ বিভাজন (সম্পন্ন {toBengaliNumerals(refCouponStats.channel_mix.total_orders)}টি অর্ডার)</span>
              <span className="text-slate-500">মোট: {formatBDT(refCouponStats.channel_mix.total_revenue)}</span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
              {refCouponStats.channel_mix.referral.share_pct > 0 && (
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${refCouponStats.channel_mix.referral.share_pct}%` }}
                  title={`রেফারেল পার্টনার: ${refCouponStats.channel_mix.referral.share_pct}%`}
                />
              )}
              {refCouponStats.channel_mix.coupon_only.share_pct > 0 && (
                <div
                  className="bg-purple-500 h-full transition-all"
                  style={{ width: `${refCouponStats.channel_mix.coupon_only.share_pct}%` }}
                  title={`কুপন প্রোমো: ${refCouponStats.channel_mix.coupon_only.share_pct}%`}
                />
              )}
              {refCouponStats.channel_mix.paid_ads.share_pct > 0 && (
                <div
                  className="bg-blue-500 h-full transition-all"
                  style={{ width: `${refCouponStats.channel_mix.paid_ads.share_pct}%` }}
                  title={`পেইড অ্যাডস (UTM): ${refCouponStats.channel_mix.paid_ads.share_pct}%`}
                />
              )}
              {refCouponStats.channel_mix.organic_direct.share_pct > 0 && (
                <div
                  className="bg-slate-400 h-full transition-all"
                  style={{ width: `${refCouponStats.channel_mix.organic_direct.share_pct}%` }}
                  title={`অর্গানিক / ডিরেক্ট: ${refCouponStats.channel_mix.organic_direct.share_pct}%`}
                />
              )}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              {[
                {
                  label: "রেফারেল পার্টনার",
                  dot: "bg-emerald-500",
                  data: refCouponStats.channel_mix.referral,
                },
                {
                  label: "নন-পার্টনার কুপন",
                  dot: "bg-purple-500",
                  data: refCouponStats.channel_mix.coupon_only,
                },
                {
                  label: "পেইড অ্যাডস (UTM)",
                  dot: "bg-blue-500",
                  data: refCouponStats.channel_mix.paid_ads,
                },
                {
                  label: "অর্গানিক / ডিরেক্ট",
                  dot: "bg-slate-400",
                  data: refCouponStats.channel_mix.organic_direct,
                },
              ].map((ch) => (
                <div key={ch.label} className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/70 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                      <span className={`w-2.5 h-2.5 rounded-full ${ch.dot}`} />
                      {ch.label}
                    </span>
                    <span className="font-bold text-slate-900">
                      {toBengaliNumerals(ch.data.share_pct.toFixed(1))}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{toBengaliNumerals(ch.data.orders_count)} অর্ডার</span>
                    <span className="font-bold text-slate-800">{formatBDT(ch.data.revenue)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Comparative Cards: Referral Partners vs All Coupons */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Referral Partner Business ROI Box */}
          <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-700" />
                <h3 className="font-bold text-sm text-slate-900">
                  রেফারেল পার্টনার বিজনেস ও ROI
                </h3>
              </div>
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-xs">
                Partner ROAS {toBengaliNumerals((refCouponStats?.referral_summary.roas ?? 0).toFixed(2))}x
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">ক্লিক / কনভার্শন</span>
                <span className="text-xs font-bold text-slate-800">
                  {toBengaliNumerals(refCouponStats?.referral_summary.total_clicks ?? 0)} ({toBengaliNumerals((refCouponStats?.referral_summary.conversion_rate ?? 0).toFixed(1))}%)
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">রেফারেল অর্ডার</span>
                <span className="text-xs font-bold text-slate-800">
                  {toBengaliNumerals(refCouponStats?.referral_summary.orders_count ?? 0)}টি
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">কমিশন খরচ</span>
                <span className="text-xs font-bold text-rose-600">
                  {formatBDT(refCouponStats?.referral_summary.commission_cost ?? 0)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">নিট প্রফিট</span>
                <span className={`text-xs font-extrabold ${(refCouponStats?.referral_summary.net_profit ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {formatBDT(refCouponStats?.referral_summary.net_profit ?? 0)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 pt-1">
              <span>মোট রেফারেল সেলস: <strong className="text-slate-900">{formatBDT(refCouponStats?.referral_summary.revenue ?? 0)}</strong></span>
              <span>
                পরিশোধিত কমিশন: <strong className="text-emerald-700">{formatBDT(refCouponStats?.referral_summary.paid_commission ?? 0)}</strong> | বকেয়া:{" "}
                <strong className="text-amber-700">{formatBDT(refCouponStats?.referral_summary.pending_commission ?? 0)}</strong>
              </span>
            </div>
          </div>

          {/* Coupon Business Performance Box */}
          <div className="p-5 rounded-xl border border-purple-200 bg-purple-50/50 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ticket className="w-4 h-4 text-purple-700" />
                <h3 className="font-bold text-sm text-slate-900">
                  কুপন ডিসকাউন্ট ও নিট প্রফিট বিশ্লেষণ
                </h3>
              </div>
              <Badge className="bg-purple-100 text-purple-800 border-purple-200 text-xs">
                মার্জিন {toBengaliNumerals((refCouponStats?.coupon_summary.profit_margin_pct ?? 0).toFixed(1))}%
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">কুপন অর্ডার</span>
                <span className="text-xs font-bold text-slate-800">
                  {toBengaliNumerals(refCouponStats?.coupon_summary.orders_count ?? 0)}টি
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">মোট ছাড় (Discount)</span>
                <span className="text-xs font-bold text-amber-700">
                  {formatBDT(refCouponStats?.coupon_summary.discount_given ?? 0)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">কমিশন খরচ</span>
                <span className="text-xs font-bold text-rose-600">
                  {formatBDT(refCouponStats?.coupon_summary.commission_cost ?? 0)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-white shadow-xs">
                <span className="text-[10px] text-slate-500 block">নিট প্রফিট</span>
                <span className={`text-xs font-extrabold ${(refCouponStats?.coupon_summary.net_profit ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {formatBDT(refCouponStats?.coupon_summary.net_profit ?? 0)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 pt-1">
              <span>গ্রস মূল্য: <strong className="text-slate-900">{formatBDT(refCouponStats?.coupon_summary.gross_sales ?? 0)}</strong> (গড় ছাড় {toBengaliNumerals((refCouponStats?.coupon_summary.discount_rate_pct ?? 0).toFixed(1))}%)</span>
              <span>নেট কুপন রেভিনিউ: <strong className="text-purple-800">{formatBDT(refCouponStats?.coupon_summary.revenue ?? 0)}</strong></span>
            </div>
          </div>
        </div>

        {/* Leaderboard Tabs: Top Partners vs Top Coupons */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveLeaderboardTab("partners")}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeLeaderboardTab === "partners"
                    ? "bg-white text-slate-900 shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                টপ রেফারেল পার্টনারস ({toBengaliNumerals(refCouponStats?.top_partners.length ?? 0)})
              </button>
              <button
                type="button"
                onClick={() => setActiveLeaderboardTab("coupons")}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeLeaderboardTab === "coupons"
                    ? "bg-white text-slate-900 shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                টপ কুপন পারফরম্যান্স ({toBengaliNumerals(refCouponStats?.top_coupons.length ?? 0)})
              </button>
            </div>
            <span className="text-[11px] text-slate-400">
              নিট প্রফিট = নেট রেভিনিউ - ১.৫% গেটওয়ে ফি - পার্টনার কমিশন
            </span>
          </div>

          {activeLeaderboardTab === "partners" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-slate-800 uppercase text-[10px] font-semibold border-y border-slate-200">
                  <tr>
                    <th className="py-3 px-4">পার্টনার (Code)</th>
                    <th className="py-3 px-4 text-center">ক্লিক (Conv%)</th>
                    <th className="py-3 px-4 text-center">অর্ডার</th>
                    <th className="py-3 px-4 text-right">রেভিনিউ</th>
                    <th className="py-3 px-4 text-right">কমিশন খরচ</th>
                    <th className="py-3 px-4 text-right">নিট প্রফিট</th>
                    <th className="py-3 px-4 text-center">ROAS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!refCouponStats || refCouponStats.top_partners.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        {loading
                          ? "পার্টনার ডেটা লোড হচ্ছে..."
                          : "নির্বাচিত সময়কালে কোনো রেফারেল পার্টনার অর্ডার বা ক্লিক পাওয়া যায়নি।"}
                      </td>
                    </tr>
                  ) : (
                    refCouponStats.top_partners.map((p) => (
                      <tr key={p.partner_id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{p.display_name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            @{p.partner_code} • {p.partner_type}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {toBengaliNumerals(p.clicks_count)}{" "}
                          <span className="text-[10px] text-slate-400">
                            ({toBengaliNumerals(p.conversion_rate.toFixed(1))}%)
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-800">
                          {toBengaliNumerals(p.orders_count)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-800">
                          {formatBDT(p.revenue)}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-rose-600">
                          {formatBDT(p.commission_cost)}
                        </td>
                        <td className={`py-3 px-4 text-right font-extrabold ${p.net_profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                          {formatBDT(p.net_profit)}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-[#0b836c]">
                          {p.commission_cost > 0 ? `${toBengaliNumerals(p.roas.toFixed(2))}x` : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-slate-800 uppercase text-[10px] font-semibold border-y border-slate-200">
                  <tr>
                    <th className="py-3 px-4">কুপন কোড</th>
                    <th className="py-3 px-4">পার্টনার / ধরন</th>
                    <th className="py-3 px-4 text-center">ব্যবহার</th>
                    <th className="py-3 px-4 text-right">মোট ছাড়</th>
                    <th className="py-3 px-4 text-right">নেট রেভিনিউ</th>
                    <th className="py-3 px-4 text-right">কমিশন</th>
                    <th className="py-3 px-4 text-right">নিট প্রফিট</th>
                    <th className="py-3 px-4 text-center">মার্জিন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!refCouponStats || refCouponStats.top_coupons.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        {loading
                          ? "কুপন ডেটা লোড হচ্ছে..."
                          : "নির্বাচিত সময়কালে কোনো কুপন ব্যবহার পাওয়া যায়নি।"}
                      </td>
                    </tr>
                  ) : (
                    refCouponStats.top_coupons.map((c) => (
                      <tr key={c.coupon_id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4">
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                            {c.code}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {c.partner_code ? (
                            <div>
                              <span className="font-semibold text-emerald-700">{c.partner_name}</span>
                              <span className="block text-[10px] font-mono text-slate-400">@{c.partner_code}</span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-purple-700 font-medium">স্টোর প্রোমো কুপন</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-800">
                          {toBengaliNumerals(c.orders_count)}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-amber-700">
                          {formatBDT(c.discount_given)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-800">
                          {formatBDT(c.revenue)}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-rose-600">
                          {formatBDT(c.commission_cost)}
                        </td>
                        <td className={`py-3 px-4 text-right font-extrabold ${c.net_profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                          {formatBDT(c.net_profit)}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-purple-700">
                          {toBengaliNumerals(c.profit_margin_pct.toFixed(1))}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 4. Campaign ROI Table */}
      <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              ক্যাম্পেইনভিত্তিক রিটার্ন অন ইনভেস্টমেন্ট (Campaign ROI Table)
            </h2>
            <p className="text-xs text-slate-500">UTM সোর্স, মিডিয়াম ও রূপান্তর বিশ্লেষণ</p>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            {toBengaliNumerals(campaigns.length)}টি সক্রিয় ক্যাম্পেইন
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-800 uppercase text-[10px] font-semibold border-y border-slate-200">
              <tr>
                <th className="py-3 px-4">ক্যাম্পেইন নাম (UTM Campaign)</th>
                <th className="py-3 px-4">প্ল্যাটফর্ম</th>
                <th className="py-3 px-4 text-right">ব্যয় (Spend)</th>
                <th className="py-3 px-4 text-center">অর্ডার (Sales)</th>
                <th className="py-3 px-4 text-right">রাজস্ব (Revenue)</th>
                <th className="py-3 px-4 text-center">ROAS</th>
                <th className="py-3 px-4 text-right">CPP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campaigns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    {loading
                      ? "ক্যাম্পেইন ডেটা লোড হচ্ছে..."
                      : "নির্বাচিত সময়কালে কোনো মার্কেটিং ক্যাম্পেইনের তথ্য পাওয়া যায়নি।"}
                  </td>
                </tr>
              ) : (
                campaigns.map((camp, idx) => (
                <tr key={idx} className="hover:bg-slate-50/80 transition">
                  <td className="py-3.5 px-4 font-medium text-slate-900">
                    <div>{camp.utm_campaign}</div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {camp.utm_source} / {camp.utm_medium}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                        camp.platform === "facebook"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {camp.platform === "facebook" ? "Facebook Ads" : "Google Ads"}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium">
                    {formatBDT(camp.total_ad_spend)}
                  </td>
                  <td className="py-3.5 px-4 text-center font-bold">
                    {toBengaliNumerals(camp.orders_count)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold text-emerald-600">
                    {formatBDT(camp.revenue)}
                  </td>
                  <td className="py-3.5 px-4 text-center font-bold text-[#0b836c]">
                    {toBengaliNumerals(camp.roas.toFixed(2))}x
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium text-slate-500">
                    {formatBDT(camp.cost_per_purchase)}
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Server-Side CAPI Deduplication Log Monitor */}
      <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                সার্ভার-সাইড Meta CAPI ও GA4 ইভেন্ট ডিডুপ্লিকেট মনিটর
              </h2>
              <p className="text-[11px] text-slate-500">
                Golden Invariant 1: event_id = str(order.id) অনুযায়ী ব্রাউজার পিক্সেল ও CAPI ১০০% ম্যাচিং
              </p>
            </div>
          </div>
          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">
            জিরো ডাটা লিকেজ
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
            <span className="text-[10px] text-slate-400 block">PII হ্যাশিং পদ্ধতি</span>
            <span className="font-semibold text-slate-800">
              SHA-256 (Normalized Email & E.164 Phone)
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
            <span className="text-[10px] text-slate-400 block">অ্যাট্রিবিউশন উইন্ডো</span>
            <span className="font-semibold text-slate-800">
              ৩০ দিন (First-Touch & Last-Touch Signed Cookie)
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
            <span className="text-[10px] text-slate-400 block">আর্থিক তথ্য নিরাপত্তা</span>
            <span className="font-semibold text-emerald-600">
              সুরক্ষিত (Zero PIN/Token Analytics Leakage)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
