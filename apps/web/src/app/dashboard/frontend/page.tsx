"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Sparkles,
  Layers,
  CreditCard,
  BookOpen,
  BellRing,
  TrendingUp,
  Globe,
  ExternalLink,
  ChevronRight,
  CheckCircle2,
  ToggleRight,
  Settings,
  Eye,
  ArrowRight,
  Sliders,
  ShieldCheck,
  RefreshCw,
  ShoppingCart,
  BookMarked,
  Check,
  Clock,
  PhoneCall,
  Zap,
  Download,
  Upload,
  MessageSquareQuote,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notifyPlatformSettingsUpdated } from "@/lib/platform-settings-context";
import { CmsConfirmModal, CmsToastBanner } from "@/components/dashboard/CmsSettingUi";
import type { CmsConfirmState } from "@/hooks/useCmsSetting";

interface AdminSettingMeta {
  id: string;
  updated_at?: string;
  last_actor_name?: string | null;
  last_action?: string | null;
}

export default function FrontendDynamizationHubPage() {
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [metaMap, setMetaMap] = useState<Record<string, AdminSettingMeta>>({});
  const [testimonialCounts, setTestimonialCounts] = useState<{ total: number; pending: number; active: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [hubToast, setHubToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [confirmModal, setConfirmModal] = useState<CmsConfirmState | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const showHubToast = useCallback((msg: string, type: "success" | "error" = "success") => {
    setHubToast({ msg, type });
    setTimeout(() => setHubToast(null), 4000);
  }, []);

  const loadSettings = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const [pubRes, adminRes, testRes]: [any, any, any] = await Promise.all([
        apiClient.get("/public/settings", { cache: "no-store" }),
        apiClient.get("/admin/platform-settings", { cache: "no-store" }).catch(() => null),
        apiClient.get("/admin/testimonials?page_size=1", { cache: "no-store" }).catch(() => null),
      ]);
      if (testRes?.success && testRes.data?.counts) {
        setTestimonialCounts(testRes.data.counts);
      }
      if (pubRes && pubRes.success && pubRes.data) {
        setSettings(pubRes.data);
        const now = new Date();
        setLastRefreshed(
          `${now.getHours().toString().padStart(2, "0")}:${now
            .getMinutes()
            .toString()
            .padStart(2, "0")}:${now.getSeconds().toString().padStart(2, "0")}`
        );
      }
      if (adminRes?.success && Array.isArray(adminRes.data)) {
        const nextMeta: Record<string, AdminSettingMeta> = {};
        for (const row of adminRes.data) {
          if (row?.id) nextMeta[row.id] = row;
        }
        setMetaMap(nextMeta);
      }
    } catch (err) {
      console.warn("Could not load public settings:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleExportBundle = async () => {
    setExporting(true);
    try {
      const res: any = await apiClient.get("/admin/platform-settings/export-bundle", {
        cache: "no-store",
      });
      if (!res?.success || !res?.data) {
        showHubToast("ব্যাকআপ JSON ডাউনলোড ব্যর্থ হয়েছে।", "error");
        return;
      }
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `porasuna-cms-backup-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showHubToast("সম্পূর্ণ ফ্রন্টএন্ড CMS ব্যাকআপ JSON ডাউনলোড হয়েছে!", "success");
    } catch (err: any) {
      showHubToast(err?.message || "ব্যাকআপ এক্সপোর্ট ব্যর্থ হয়েছে।", "error");
    } finally {
      setExporting(false);
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const settingsObj =
        parsed?.settings && typeof parsed.settings === "object" && !Array.isArray(parsed.settings)
          ? parsed.settings
          : parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : null;

      if (!settingsObj || Object.keys(settingsObj).length === 0) {
        showHubToast("ফাইলে কোনো বৈধ CMS সেটিংস পাওয়া যায়নি।", "error");
        return;
      }

      const keyCount = Object.keys(settingsObj).length;
      setConfirmModal({
        title: "JSON ব্যাকআপ রিস্টোর করবেন?",
        message: `এই ফাইলে থাকা ${keyCount}টি ফ্রন্টএন্ড CMS কনফিগারেশন ডাটাবেজে ইমপোর্ট ও লাইভ করা হবে (AuditLog রেকর্ডসহ)।`,
        confirmLabel: "ইমপোর্ট ও লাইভ করুন",
        onConfirm: async () => {
          setConfirmModal(null);
          setImporting(true);
          try {
            const res: any = await apiClient.post("/admin/platform-settings/import-bundle", {
              settings: settingsObj,
            });
            if (res?.success) {
              notifyPlatformSettingsUpdated();
              await loadSettings(true);
              showHubToast(res.data?.message || "CMS ব্যাকআপ সফলভাবে রিস্টোর হয়েছে!", "success");
            } else {
              showHubToast(res?.error?.message || "ইমপোর্ট ব্যর্থ হয়েছে।", "error");
            }
          } catch (err: any) {
            showHubToast(err?.message || "ইমপোর্ট করার সময় ত্রুটি হয়েছে।", "error");
          } finally {
            setImporting(false);
          }
        },
      });
    } catch {
      showHubToast("ভুল JSON ফাইল ফরম্যাট। বৈধ ব্যাকআপ ফাইল নির্বাচন করুন।", "error");
    }
  };

  const heroConfig = settings["frontend_hero_slides"] || {};
  const paymentsConfig = settings["payment_gateways_config"] || {};
  const bkashLiveConfig = settings["bkash_live_enabled"] || {};
  const ebooksConfig = settings["frontend_ebooks_config"] || {};
  const noticeConfig = settings["frontend_announcements"] || {};
  const statsConfig = settings["frontend_stats_counters"] || {};
  const testimonialsConfig = settings["frontend_testimonials"] || {};
  const footerConfig = settings["frontend_footer_config"] || {};

  // Compute active counters count
  const activeCountersCount =
    statsConfig.items && Array.isArray(statsConfig.items)
      ? statsConfig.items.filter((it: any) => it.is_active !== false).length
      : 4;

  // Active payment gateways
  const activeGateways = [
    paymentsConfig.bkash_enabled !== false
      ? bkashLiveConfig.enabled === true
        ? "bKash (Live)"
        : "bKash (Sandbox)"
      : null,
    paymentsConfig.nagad_enabled !== false ? "Nagad (Sim)" : null,
    paymentsConfig.manual_enabled !== false ? "Manual" : null,
  ].filter(Boolean);

  // Card style label (matches ebooks-config & EBookCard variants)
  const cardStyleMap: Record<string, string> = {
    modern: "মডার্ন পোর্ট্রেট",
    glass: "গ্লাস এলিভেটেড",
    minimal: "কম্প্যাক্ট মিনিমালিস্ট",
    academic: "অ্যাকাডেমিক বুকশেলফ",
  };
  const activeCardStyle = cardStyleMap[ebooksConfig.card_style] || "মডার্ন পোর্ট্রেট";

  const modules = [
    {
      id: "hero",
      settingKey: "frontend_hero_slides",
      title: "হিরো ব্যানার ও স্লাইডার",
      subtitle:
        "হোমপেজের মূল ব্যাকগ্রাউন্ড কালার স্লাইডার, অ্যানিমেশন টাইমার ও কোর্স ক্যাটাগরি কার্ড নিয়ন্ত্রণ",
      url: "/dashboard/frontend/hero",
      icon: Layers,
      color: "from-rose-500 to-pink-600",
      activeText: `${heroConfig.slides?.filter((s: any) => s.is_active)?.length ?? 3}টি সক্রিয় স্লাইড (${heroConfig.autoplay_seconds || 5} সে. রোটেশন)`,
      badge: "ভিজ্যুয়াল হিরো",
      isLive: true,
    },
    {
      id: "payments",
      settingKey: "payment_gateways_config",
      title: "পেমেন্ট গেটওয়ে কন্ট্রোল",
      subtitle:
        "বিকাশ (Live/Sandbox), নগদ এবং ম্যানুয়াল বিকাশ/নগদ পার্সোনাল নম্বর ও নির্দেশনা পরিবর্তন",
      url: "/dashboard/frontend/payments",
      icon: CreditCard,
      color: "from-blue-600 to-cyan-600",
      activeText: activeGateways.length > 0 ? activeGateways.join(" • ") : "সব গেটওয়ে বন্ধ",
      badge: "পেমেন্ট সিস্টেম",
      isLive: activeGateways.length > 0,
    },
    {
      id: "ebooks",
      settingKey: "frontend_ebooks_config",
      title: "ই-বুক ক্যাটালগ ডিসপ্লে",
      subtitle:
        "হোমপেজে প্রদর্শিত বইয়ের সংখ্যা, ডিসকাউন্ট ব্যাজ, একাধিক কার্ড ডিজাইন স্টাইল ও DRM ওয়াটারমার্ক",
      url: "/dashboard/frontend/ebooks-config",
      icon: BookOpen,
      color: "from-emerald-600 to-teal-600",
      activeText: `লিমিট: ${ebooksConfig.max_homepage_books || 12}টি বই | ${activeCardStyle}`,
      badge: "ক্যাটালগ",
      isLive: true,
    },
    {
      id: "announcements",
      settingKey: "frontend_announcements",
      title: "অ্যানাউন্সমেন্ট ও নোটিশ বার",
      subtitle:
        "ওয়েবসাইটের শীর্ষে রঙিন নোটিশ বার, ছাড়ের অফার, বাটন লিংক, ডিসমিস অপশন ও সাপোর্ট হটলাইন",
      url: "/dashboard/frontend/announcements",
      icon: BellRing,
      color: "from-amber-500 to-orange-600",
      activeText:
        noticeConfig.enabled !== false
          ? `সক্রিয় (${noticeConfig.display_scope === "homepage_only" ? "হোমপেজে" : "পুরো সাইটে"})`
          : "নিষ্ক্রিয় (Off)",
      badge: "নোটিশ বার",
      isLive: noticeConfig.enabled !== false,
    },
    {
      id: "stats",
      settingKey: "frontend_stats_counters",
      title: "কাউন্টার ও স্ট্যাটাস (সোশ্যাল প্রুফ)",
      subtitle:
        "শিক্ষার্থী সংখ্যা, বইয়ের সংখ্যা, আপটাইম ও রেটিং এডিটর সাথে ৩টি প্রিমিয়াম থিম ও লাইভ প্রিভিউ",
      url: "/dashboard/frontend/stats",
      icon: TrendingUp,
      color: "from-purple-600 to-indigo-600",
      activeText:
        statsConfig.enabled !== false
          ? `${activeCountersCount}টি লাইভ কাউন্টার (${statsConfig.theme_style === "emerald" ? "এমারেল্ড" : statsConfig.theme_style === "cards" ? "কার্ডস" : "কসমিক"})`
          : "নিষ্ক্রিয় (Off)",
      badge: "সোশ্যাল প্রুফ",
      isLive: statsConfig.enabled !== false,
    },
    {
      id: "testimonials",
      settingKey: "frontend_testimonials",
      title: "পাঠকদের প্রতিক্রিয়া (Testimonials)",
      subtitle:
        "হোমপেজ রিভিউ সেকশন চালু/বন্ধ, শিক্ষার্থী সাবমিশন, অ্যাডমিন অনুমোদন (Moderation) ও কার্ড এডিট",
      url: "/dashboard/frontend/testimonials",
      icon: MessageSquareQuote,
      color: "from-teal-600 to-emerald-600",
      activeText:
        testimonialsConfig.enabled !== false
          ? testimonialCounts
            ? `${testimonialCounts.active}টি লাইভ${testimonialCounts.pending > 0 ? ` • ${testimonialCounts.pending}টি পেন্ডিং` : ""}`
            : "সেকশন চালু (Active)"
          : "নিষ্ক্রিয় (Off)",
      badge: "রিভিউ ও মডারেশন",
      isLive: testimonialsConfig.enabled !== false,
    },
    {
      id: "footer",
      settingKey: "frontend_footer_config",
      title: "ফুটার, হেল্পলাইন ও সোশ্যাল",
      subtitle:
        "সাপোর্ট ফোন নম্বর, অফিস ঠিকানা, ইমেইল, একাডেমি ও ক্যাটাগরি লিংক, সোশ্যাল মিডিয়া ও কপিরাইট টেক্সট",
      url: "/dashboard/frontend/footer",
      icon: Globe,
      color: "from-slate-700 to-slate-900",
      activeText: footerConfig.helpline_phone || "+880 1570-263959",
      badge: "ব্র্যান্ডিং",
      isLive: true,
    },
  ];

  return (
    <div className="space-y-6">
      <CmsToastBanner toast={hubToast} onClose={() => setHubToast(null)} />
      <CmsConfirmModal modal={confirmModal} onClose={() => setConfirmModal(null)} />
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFileChange}
        className="hidden"
      />

      {/* Breadcrumb & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link href="/dashboard" className="hover:text-slate-800 transition">
              ড্যাশবোর্ড
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="font-bold text-emerald-600">ফ্রন্টএন্ড ডায়নামাইজেশন</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-sm shadow-emerald-600/30 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">
                ফ্রন্টএন্ড ডায়নামাইজেশন ও CMS হাব
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                কোড স্পর্শ না করেই হোমপেজ, ব্যানার, স্লাইডার, পেমেন্ট গেটওয়ে এবং ই-বুক ডিসপ্লে রুলস নিয়ন্ত্রণ করুন
              </p>
            </div>
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={handleExportBundle}
            disabled={exporting}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs cursor-pointer disabled:opacity-50"
            title="পুরো সাইটের ফ্রন্টএন্ড কনফিগ JSON হিসেবে ব্যাকআপ নিন"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>{exporting ? "এক্সপোর্ট..." : "JSON এক্সপোর্ট"}</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            disabled={importing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs cursor-pointer disabled:opacity-50"
            title="JSON ব্যাকআপ ফাইল থেকে সব CMS সেটিংস রিস্টোর করুন"
          >
            <Upload className="w-3.5 h-3.5 text-amber-600" />
            <span>{importing ? "ইমপোর্ট..." : "JSON ইমপোর্ট"}</span>
          </button>

          <button
            onClick={() => loadSettings(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs cursor-pointer disabled:opacity-50"
            title="কনফিগারেশন রিলোড করুন"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-emerald-600" : ""}`} />
            <span>{refreshing ? "রিফ্রেশ হচ্ছে..." : "রিফ্রেশ"}</span>
            {lastRefreshed && (
              <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">({lastRefreshed})</span>
            )}
          </button>

          <Link
            href="/cart"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs"
            title="চেকআউট কার্ট টেস্ট করুন"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline">কার্ট টেস্ট</span>
          </Link>

          <Link
            href="/reader"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs"
            title="ওয়েব রিডার টেস্ট করুন"
          >
            <BookMarked className="w-3.5 h-3.5 text-purple-600" />
            <span className="hidden sm:inline">রিডার টেস্ট</span>
          </Link>

          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0b836c] hover:bg-[#086352] text-white text-xs font-bold transition shadow-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>ওয়েবসাইটে লাইভ দেখুন</span>
          </Link>
        </div>
      </div>

      {/* Info Hero Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-[#071318] text-white p-6 rounded-2xl shadow-sm border border-emerald-900/50 relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-md text-[10px] font-black tracking-wider uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              ১০০% ডায়নামিক আর্কিটেকচার
            </span>
            <span className="flex items-center gap-1 text-[11px] text-emerald-300 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              লাইভ সিঙ্কড
            </span>
          </div>

          <h2 className="text-lg font-black tracking-tight mt-2.5">
            পড়াশুনা.com ফ্রন্টএন্ড কন্ট্রোল প্যানেল
          </h2>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            এখানে করা প্রতিটি পরিবর্তন তৎক্ষণাৎ ডিজাংগোর{" "}
            <code className="text-emerald-400 font-mono text-[11px]">PlatformSetting</code> মডেলে সংরক্ষিত হয় এবং হোমপেজ, ব্যানার, নেভবার, চেকআউট কার্ট ও রিডারে লাইভ আপডেট প্রতিফলিত হয়।
          </p>
        </div>

        {/* Status Chips Row */}
        <div className="relative z-10 mt-5 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 flex flex-col">
            <span className="text-[10px] text-slate-400 font-medium">হিরো ব্যানার</span>
            <span className="text-emerald-400 font-bold mt-0.5 truncate">
              {heroConfig.slides?.filter((s: any) => s.is_active)?.length ?? 3} স্লাইড চালু
            </span>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 flex flex-col">
            <span className="text-[10px] text-slate-400 font-medium">পেমেন্ট গেটওয়ে</span>
            <span className="text-emerald-400 font-bold mt-0.5 truncate">
              {activeGateways.length}টি মেথড সক্রিয়
            </span>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 flex flex-col">
            <span className="text-[10px] text-slate-400 font-medium">ই-বুক কার্ড</span>
            <span className="text-emerald-400 font-bold mt-0.5 truncate">
              {activeCardStyle}
            </span>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 flex flex-col">
            <span className="text-[10px] text-slate-400 font-medium">নোটিশ বার</span>
            <span className={`font-bold mt-0.5 truncate ${noticeConfig.enabled !== false ? "text-emerald-400" : "text-amber-400"}`}>
              {noticeConfig.enabled !== false ? "চালু (Active)" : "বন্ধ (Off)"}
            </span>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 flex flex-col">
            <span className="text-[10px] text-slate-400 font-medium">সোশ্যাল প্রুফ</span>
            <span className="text-emerald-400 font-bold mt-0.5 truncate">
              {activeCountersCount}টি কাউন্টার
            </span>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 flex flex-col">
            <span className="text-[10px] text-slate-400 font-medium">প্রতিক্রিয়া</span>
            <span className={`font-bold mt-0.5 truncate ${testimonialsConfig.enabled !== false ? "text-emerald-400" : "text-amber-400"}`}>
              {testimonialsConfig.enabled !== false
                ? testimonialCounts
                  ? `${testimonialCounts.active}টি সক্রিয়`
                  : "চালু (Active)"
                : "বন্ধ (Off)"}
            </span>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 flex flex-col">
            <span className="text-[10px] text-slate-400 font-medium">সাপোর্ট ফোন</span>
            <span className="text-emerald-400 font-bold mt-0.5 truncate">
              {footerConfig.helpline_phone || "01570-263959"}
            </span>
          </div>
        </div>

        <div className="absolute right-6 -bottom-6 opacity-15 pointer-events-none hidden sm:block">
          <Sparkles className="w-48 h-48 text-emerald-400" />
        </div>
      </div>

      {/* Grid of Dynamization Sub-modules */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {modules.map((m) => {
          const IconComp = m.icon;
          const meta = metaMap[m.settingKey];
          const isSavedInDb = Boolean(settings[m.settingKey] || meta);
          return (
            <Link
              key={m.id}
              href={m.url}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-emerald-400 transition-all duration-200 group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div
                    className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${m.color} text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}
                  >
                    <IconComp className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        isSavedInDb
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSavedInDb ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                      ></span>
                      {m.badge}
                    </span>
                  </div>
                </div>

                <h3 className="font-black text-sm text-slate-900 group-hover:text-emerald-700 transition">
                  {m.title}
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed line-clamp-2">
                  {m.subtitle}
                </p>

                <div className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                  <Clock className="w-3 h-3 shrink-0 text-slate-400" />
                  <span className="truncate">
                    {meta?.updated_at
                      ? `${meta.updated_at}${meta.last_actor_name ? ` • ${meta.last_actor_name}` : ""}`
                      : loading
                      ? "স্ট্যাটাস লোড হচ্ছে..."
                      : isSavedInDb
                      ? "DB-তে সক্রিয় (অডিট লগ নেই)"
                      : "ডিফল্ট প্রিভিউ (সেভ করা হয়নি)"}
                  </span>
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md truncate max-w-[200px]">
                  {m.activeText}
                </span>
                <span className="text-xs font-bold text-slate-600 group-hover:text-emerald-600 flex items-center gap-1 transition shrink-0 ml-2">
                  <span>ম্যানেজ করুন</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
