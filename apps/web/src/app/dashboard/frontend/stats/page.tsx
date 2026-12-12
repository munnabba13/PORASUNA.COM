"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  TrendingUp,
  ChevronRight,
  Save,
  ExternalLink,
  Plus,
  Trash2,
  Users,
  BookOpen,
  ShieldCheck,
  Star,
  GraduationCap,
  Trophy,
  Zap,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  RefreshCw,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useCmsSetting } from "@/hooks/useCmsSetting";
import { toBengaliNumerals } from "@/lib/utils";
import {
  CmsToastBanner,
  CmsConfirmModal,
  CmsLoadingSkeleton,
  CmsHistoryPanel,
  CmsStickySaveBar,
  CmsViewportPreview,
} from "@/components/dashboard/CmsSettingUi";

export type StatMetricKey = "total_users" | "published_ebooks" | "completed_orders" | "active_combos";

export interface StatItem {
  id: string;
  label: string;
  label_en?: string;
  value: string;
  value_en?: string;
  source?: "manual" | "auto";
  metric_key?: StatMetricKey;
  suffix?: string;
  suffix_en?: string;
  live_count?: number;
  icon?: string;
  is_active: boolean;
}

export type StatsThemeStyle = "cosmic" | "emerald" | "cards";

export interface StatsConfig {
  enabled: boolean;
  section_title?: string;
  section_title_en?: string;
  section_subtitle?: string;
  section_subtitle_en?: string;
  theme_style?: StatsThemeStyle;
  items: StatItem[];
}

interface LiveStatsMetrics {
  total_users: number;
  published_ebooks: number;
  completed_orders: number;
  active_combos: number;
}

const AVAILABLE_ICONS = [
  { id: "users", name: "ইউজার", icon: Users },
  { id: "book", name: "ই-বুক", icon: BookOpen },
  { id: "shield", name: "আপটাইম", icon: ShieldCheck },
  { id: "star", name: "স্টার রেটিং", icon: Star },
  { id: "grad", name: "শিক্ষার্থী", icon: GraduationCap },
  { id: "trophy", name: "অর্জন", icon: Trophy },
  { id: "zap", name: "ইনস্ট্যান্ট", icon: Zap },
  { id: "trending", name: "ট্রেন্ডিং", icon: TrendingUp },
];

const THEME_OPTIONS: { id: StatsThemeStyle; name: string; desc: string }[] = [
  {
    id: "cosmic",
    name: "কসমিক ডার্ক (Cosmic Dark)",
    desc: "ডিপ ডার্ক গ্রেডিয়েন্ট এবং মাল্টিকালার গ্লোয়িং অ্যাকসেন্ট",
  },
  {
    id: "emerald",
    name: "এমারেল্ড রয়্যাল (Emerald Royal)",
    desc: "গাঢ় এমারেল্ড ও টিল ব্যাকগ্রাউন্ডে প্রিমিয়াম গোল্ড ও গ্রিন নম্বর",
  },
  {
    id: "cards",
    name: "মডার্ন গ্লাস কার্ড (Modern Glass Cards)",
    desc: "স্বতন্ত্র ফ্রস্টেড গ্লাস কার্ড ও সফট হোভার এলিভেশন",
  },
];

const DEFAULT_STATS_CONFIG: StatsConfig = {
  enabled: true,
  section_title: "সংখ্যায় আমাদের অর্জন ও অগ্রগতি",
  section_title_en: "Our Impact & Achievements in Numbers",
  section_subtitle: "বাংলাদেশের অন্যতম শীর্ষ নির্ভরযোগ্য ডিজিটাল বই ও স্টাডি প্ল্যাটফর্ম",
  section_subtitle_en: "Bangladesh's most trusted digital e-book & study platform",
  theme_style: "cosmic",
  items: [
    {
      id: "students",
      label: "রেজিস্টার্ড শিক্ষার্থী",
      label_en: "Registered Students",
      value: "১০ লাখ+",
      value_en: "1M+",
      icon: "users",
      is_active: true,
    },
    {
      id: "resources",
      label: "ডিজিটাল বই ও রিসোর্স",
      label_en: "Digital Books & Resources",
      value: "৫,০০০+",
      value_en: "5,000+",
      icon: "book",
      is_active: true,
    },
    {
      id: "uptime",
      label: "সিস্টেম আপটাইম",
      label_en: "System Uptime",
      value: "৯৯.৯%",
      value_en: "99.9%",
      icon: "shield",
      is_active: true,
    },
    {
      id: "rating",
      label: "শিক্ষার্থী সন্তুষ্টি রেটিং",
      label_en: "Student Satisfaction",
      value: "৪.৯★",
      value_en: "4.9★",
      icon: "star",
      is_active: true,
    },
  ],
};

export default function StatsCountersConfigPage() {
  const {
    data: config,
    setData: setConfig,
    loading,
    saving,
    isDirty,
    historyLogs,
    toast,
    showToast,
    clearToast,
    confirmModal,
    setConfirmModal,
    loadData,
    saveData,
    restoreSnapshot,
    resetToDefaults,
  } = useCmsSetting<StatsConfig>({
    settingId: "frontend_stats_counters",
    defaultValue: DEFAULT_STATS_CONFIG,
    description: "হোমপেজ সোশ্যাল প্রুফ ও স্ট্যাটাস কাউন্টার",
    normalizeLoaded: (raw, def) => ({
      ...def,
      ...(raw && typeof raw === "object" ? raw : {}),
      enabled: typeof raw?.enabled === "boolean" ? raw.enabled : def.enabled,
      theme_style: raw?.theme_style || def.theme_style,
      items: Array.isArray(raw?.items) && raw.items.length > 0 ? raw.items : def.items,
    }),
    validateBeforeSave: (val) => {
      if (!Array.isArray(val.items) || val.items.length === 0) {
        return "কমপক্ষে ১টি স্ট্যাটাস কাউন্টার থাকা আবশ্যক।";
      }
      const bad = val.items.findIndex(
        (it) => !it.label?.trim() || (it.source !== "auto" && !it.value?.trim())
      );
      if (bad >= 0) {
        return `কাউন্টার #${bad + 1}-এর মান এবং লেবেল উভয়ই লিখুন।`;
      }
      return null;
    },
  });

  const [previewLang, setPreviewLang] = useState<"bn" | "en">("bn");
  const [liveMetrics, setLiveMetrics] = useState<LiveStatsMetrics | null>(null);
  const [syncingLive, setSyncingLive] = useState<boolean>(false);

  const enabled = config.enabled;
  const sectionTitle = config.section_title ?? "";
  const sectionTitleEn = config.section_title_en ?? "";
  const sectionSubtitle = config.section_subtitle ?? "";
  const sectionSubtitleEn = config.section_subtitle_en ?? "";
  const themeStyle = config.theme_style || "cosmic";
  const items = config.items;

  const setEnabled = (v: boolean) => setConfig((prev) => ({ ...prev, enabled: v }));
  const setThemeStyle = (v: StatsThemeStyle) => setConfig((prev) => ({ ...prev, theme_style: v }));

  const handleSave = () => saveData();

  const toggleItemActive = (idx: number) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, is_active: !it.is_active } : it)),
    }));
  };

  const updateItem = (idx: number, key: keyof StatItem, val: any) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, [key]: val } : it)),
    }));
  };

  const updateItemPatch = (idx: number, patch: Partial<StatItem>) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const moveItem = (idx: number, dir: "up" | "down") => {
    setConfig((prev) => {
      const next = [...prev.items];
      const targetIdx = dir === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= next.length) return prev;
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      return { ...prev, items: next };
    });
  };

  const handleAddItem = () => {
    const newItem: StatItem = {
      id: `stat-${Date.now()}`,
      label: "নতুন অর্জন",
      label_en: "New Milestone",
      value: "১০০+",
      value_en: "100+",
      source: "manual",
      icon: "trophy",
      is_active: true,
    };
    setConfig((prev) => ({ ...prev, items: [...prev.items, newItem] }));
  };

  const handleDeleteItem = (idx: number) => {
    if (items.length <= 1) {
      showToast("কমপক্ষে ১টি কাউন্টার থাকতে হবে।", "error");
      return;
    }
    setConfig((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));
  };

  const fetchLiveDbMetrics = async (silent: boolean = false) => {
    if (!silent) setSyncingLive(true);
    try {
      const res: any = await apiClient.get("/admin/platform-settings/live-stats-metrics", {
        cache: "no-store",
      });
      if (res?.success && res.data) {
        setLiveMetrics(res.data);
        if (!silent) showToast("ডাটাবেজ থেকে রিয়েল-টাইম পরিসংখ্যান লোড হয়েছে!", "success");
      } else if (!silent) {
        showToast("লাইভ পরিসংখ্যান পাওয়া যায়নি।", "error");
      }
    } catch (err: any) {
      if (!silent) showToast(err?.message || "লাইভ মেট্রিক্স লোড ব্যর্থ হয়েছে।", "error");
    } finally {
      if (!silent) setSyncingLive(false);
    }
  };

  useEffect(() => {
    fetchLiveDbMetrics(true);
  }, []);

  const formatAutoValue = (item: StatItem, lang: "bn" | "en"): string => {
    const mKey = item.metric_key || "total_users";
    const count =
      liveMetrics && mKey in liveMetrics
        ? Number(liveMetrics[mKey])
        : typeof item.live_count === "number"
        ? item.live_count
        : 0;
    const formattedEn = count.toLocaleString("en-US");
    const suffix = lang === "en" ? item.suffix_en ?? item.suffix ?? "+" : item.suffix ?? "+";
    return lang === "en" ? `${formattedEn}${suffix}` : `${toBengaliNumerals(formattedEn)}${suffix}`;
  };

  const applyLiveMetricValue = (kind: "users" | "ebooks" | "orders" | "combos") => {
    if (!liveMetrics) return;
    const rawCount =
      kind === "users"
        ? liveMetrics.total_users
        : kind === "ebooks"
        ? liveMetrics.published_ebooks
        : kind === "orders"
        ? liveMetrics.completed_orders
        : liveMetrics.active_combos;
    const valEn = `${rawCount.toLocaleString("en-US")}+`;
    const valBn = `${toBengaliNumerals(rawCount.toLocaleString("en-IN"))}+`;

    setConfig((prev) => {
      const targetId =
        kind === "users" ? "students" : kind === "ebooks" ? "resources" : kind;
      const idx = prev.items.findIndex(
        (it) =>
          it.id === targetId ||
          (kind === "users" && it.icon === "users") ||
          (kind === "ebooks" && it.icon === "book")
      );
      if (idx >= 0) {
        return {
          ...prev,
          items: prev.items.map((it, i) =>
            i === idx ? { ...it, value: valBn, value_en: valEn } : it
          ),
        };
      }
      const labelMap = {
        users: { bn: "রেজিস্টার্ড শিক্ষার্থী", en: "Registered Students", icon: "users" },
        ebooks: { bn: "প্রকাশিত ই-বুক", en: "Published E-Books", icon: "book" },
        orders: { bn: "সম্পন্ন অর্ডার", en: "Completed Orders", icon: "trophy" },
        combos: { bn: "সক্রিয় কম্বো প্যাক", en: "Active Combo Packs", icon: "zap" },
      }[kind];
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            id: kind,
            label: labelMap.bn,
            label_en: labelMap.en,
            value: valBn,
            value_en: valEn,
            icon: labelMap.icon,
            is_active: true,
          },
        ],
      };
    });
    showToast("লাইভ ডাটাবেজ সংখ্যা এডিটরে বসানো হয়েছে।", "success");
  };

  // Helper to render icon component by id with exact color
  const renderIcon = (iconId: string | undefined, colorClass: string) => {
    const found = AVAILABLE_ICONS.find((ic) => ic.id === iconId) || AVAILABLE_ICONS[0];
    const Comp = found.icon;
    return <Comp className={`w-5 h-5 ${colorClass}`} />;
  };

  const activeItems = items.filter((it) => it.is_active);
  const previewTitle =
    previewLang === "en" ? sectionTitleEn || "Our Impact in Numbers" : sectionTitle;
  const previewSubtitle =
    previewLang === "en"
      ? sectionSubtitleEn || "Bangladesh's trusted digital e-book & study platform"
      : sectionSubtitle;

  return (
    <div className="space-y-6 pb-20 lg:pb-6">
      <CmsToastBanner toast={toast} onClose={clearToast} offsetBottom={isDirty} />
      <CmsConfirmModal modal={confirmModal} onClose={() => setConfirmModal(null)} />

      {/* Header & Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-slate-800 transition">
              ড্যাশবোর্ড
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <Link href="/dashboard/frontend" className="hover:text-slate-800 transition">
              ফ্রন্টএন্ড ডায়নামাইজেশন
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="font-bold text-emerald-600">কাউন্টার ও স্ট্যাটাস</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-100 text-purple-700 shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                  সোশ্যাল প্রুফ ও স্ট্যাটাস কাউন্টার
                </h1>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                    অসংরক্ষিত পরিবর্তন
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                হোমপেজের দ্বিভাষিক পরিসংখ্যান, রিঅর্ডার এবং ডিজাঙ্গো DB থেকে রিয়েল কাউন্ট সিঙ্ক পরিচালনা করুন
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetToDefaults}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ডিফল্ট</span>
          </button>
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>হোমপেজে দেখুন</span>
          </Link>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "সংরক্ষণ হচ্ছে..." : "পরিবর্তন সংরক্ষণ করুন"}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <CmsLoadingSkeleton />
      ) : (
        <>
          {/* SECTION 1: Live Interactive Viewport Preview */}
          <CmsViewportPreview
            title="লাইভ প্রিভিউ (হোমপেজ সোশ্যাল প্রুফ ব্যানার)"
            subtitle={`থিম: ${themeStyle} | সক্রিয়: ${activeItems.length}টি | Auto-Sync: ${activeItems.filter((i) => i.source === "auto").length}টি`}
            storefrontSurface="dark"
            rightExtra={
              <div className="flex items-center bg-slate-100 rounded-full p-0.5 text-[10px] font-bold border border-slate-200">
                <button
                  type="button"
                  onClick={() => setPreviewLang("bn")}
                  className={`px-2 py-0.5 rounded-full cursor-pointer ${
                    previewLang === "bn" ? "bg-[#0b836c] text-white" : "text-slate-600"
                  }`}
                >
                  বাংলা
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLang("en")}
                  className={`px-2 py-0.5 rounded-full cursor-pointer ${
                    previewLang === "en" ? "bg-[#0b836c] text-white" : "text-slate-600"
                  }`}
                >
                  EN
                </button>
              </div>
            }
          >
            {enabled ? (
              <div
                className={`p-6 sm:p-8 rounded-2xl transition-all duration-300 ${
                  themeStyle === "emerald"
                    ? "bg-gradient-to-r from-emerald-950 via-[#064e3b] to-teal-950 text-white"
                    : themeStyle === "cards"
                    ? "bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 text-white"
                    : "bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 text-white"
                }`}
              >
                {previewTitle && (
                  <div className="text-center max-w-xl mx-auto mb-6 space-y-1">
                    <h3 className="text-base sm:text-xl font-extrabold text-white">{previewTitle}</h3>
                    {previewSubtitle && (
                      <p className="text-xs text-slate-300">{previewSubtitle}</p>
                    )}
                  </div>
                )}

                <div
                  className={`grid gap-4 text-center ${
                    activeItems.length === 1
                      ? "grid-cols-1 max-w-xs mx-auto"
                      : activeItems.length === 2
                      ? "grid-cols-2 max-w-md mx-auto"
                      : activeItems.length === 3
                      ? "grid-cols-1 sm:grid-cols-3 max-w-2xl mx-auto"
                      : "grid-cols-2 sm:grid-cols-4"
                  }`}
                >
                  {activeItems.map((item, idx) => {
                    const colors = [
                      "text-emerald-400",
                      "text-amber-400",
                      "text-blue-400",
                      "text-rose-400",
                      "text-purple-400",
                      "text-cyan-400",
                    ];
                    const color = colors[idx % colors.length];
                    const dispVal =
                      item.source === "auto"
                        ? formatAutoValue(item, previewLang)
                        : previewLang === "en"
                        ? item.value_en?.trim() || item.value
                        : item.value;
                    const dispLabel =
                      previewLang === "en" ? item.label_en?.trim() || item.label : item.label;

                    return (
                      <div
                        key={item.id}
                        className={
                          themeStyle === "cards"
                            ? "p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs hover:border-emerald-500/40 transition-all flex flex-col items-center justify-center shadow-lg"
                            : "p-3 flex flex-col items-center justify-center"
                        }
                      >
                        <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center mb-3">
                          {renderIcon(item.icon, color)}
                        </div>
                        <div className={`text-2xl sm:text-3xl font-black ${color} mb-1`}>
                          {dispVal}
                        </div>
                        <p className="text-xs text-slate-300 font-semibold">{dispLabel}</p>
                        {item.source === "auto" && (
                          <span className="mt-1 px-2 py-0.5 rounded-full bg-purple-500/25 text-purple-200 text-[9px] font-bold">
                            Auto DB Sync
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="py-6 px-4 rounded-xl bg-slate-100 border border-dashed border-slate-300 text-slate-500 text-xs text-center font-semibold">
                (কাউন্টার সেকশন বর্তমানে বন্ধ রয়েছে — হোমপেজে কোনো পরিসংখ্যান প্রদর্শিত হবে না)
              </div>
            )}
          </CmsViewportPreview>

          {/* SECTION 2: General Controls & Bilingual Titles */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-black text-sm text-slate-900">কাউন্টার সেকশন সক্রিয় রাখুন</h3>
                <p className="text-xs text-slate-500">হোমপেজে এই পরিসংখ্যানগুলো দৃশ্যমান থাকবে কি না</p>
              </div>
              <button
                type="button"
                onClick={() => setEnabled(!enabled)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  enabled
                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {enabled ? "সক্রিয় (Active)" : "বন্ধ (Inactive)"}
              </button>
            </div>

            {/* Bilingual Title & Subtitle */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  সেকশন শিরোনাম (বাংলা)
                </label>
                <input
                  type="text"
                  value={sectionTitle}
                  onChange={(e) => setConfig((prev) => ({ ...prev, section_title: e.target.value }))}
                  placeholder="সংখ্যায় আমাদের অর্জন ও অগ্রগতি"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-purple-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Section Title (EN Mode)
                </label>
                <input
                  type="text"
                  value={sectionTitleEn}
                  onChange={(e) => setConfig((prev) => ({ ...prev, section_title_en: e.target.value }))}
                  placeholder="Our Impact & Achievements in Numbers"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-purple-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  সাব-শিরোনাম (বাংলা)
                </label>
                <input
                  type="text"
                  value={sectionSubtitle}
                  onChange={(e) => setConfig((prev) => ({ ...prev, section_subtitle: e.target.value }))}
                  placeholder="বাংলাদেশের অন্যতম শীর্ষ নির্ভরযোগ্য ডিজিটাল বই ও স্টাডি প্ল্যাটফর্ম"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-purple-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Section Subtitle (EN Mode)
                </label>
                <input
                  type="text"
                  value={sectionSubtitleEn}
                  onChange={(e) => setConfig((prev) => ({ ...prev, section_subtitle_en: e.target.value }))}
                  placeholder="Bangladesh's most trusted digital e-book & study platform"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-purple-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Live Django ORM Sync Panel */}
            <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-200/80 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black text-slate-900">
                    ডিজাঙ্গো ডাটাবেজ লাইভ মেট্রিক্স সিঙ্ক (Real ORM Counts)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    ডাটাবেজে থাকা প্রকৃত ইউজার, প্রকাশিত বই, সম্পন্ন অর্ডার ও কম্বো সংখ্যা এনে কাউন্টারে বসাতে পারেন
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fetchLiveDbMetrics(false)}
                  disabled={syncingLive}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingLive ? "animate-spin" : ""}`} />
                  <span>{syncingLive ? "লোড হচ্ছে..." : "লাইভ DB মেট্রিক্স দেখুন"}</span>
                </button>
              </div>

              {liveMetrics && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
                  {(
                    [
                      { key: "users", label: "সক্রিয় ইউজার", count: liveMetrics.total_users },
                      { key: "ebooks", label: "প্রকাশিত ই-বুক", count: liveMetrics.published_ebooks },
                      { key: "orders", label: "সম্পন্ন অর্ডার", count: liveMetrics.completed_orders },
                      { key: "combos", label: "সক্রিয় কম্বো", count: liveMetrics.active_combos },
                    ] as const
                  ).map((m) => (
                    <div
                      key={m.key}
                      className="p-2.5 rounded-xl bg-white border border-purple-200/70 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="text-[10px] text-slate-500 block">{m.label}</span>
                        <strong className="text-sm font-black text-purple-700">
                          {toBengaliNumerals(m.count)}
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => applyLiveMetricValue(m.key)}
                        className="px-2 py-1 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-800 text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        বসান
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SECTION 3: Visual Theme Selection */}
            <div className="pt-3 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-700 mb-2">
                ভিজ্যুয়াল থিম স্টাইল (Visual Theme)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {THEME_OPTIONS.map((theme) => {
                  const isSelected = themeStyle === theme.id;
                  return (
                    <div
                      key={theme.id}
                      onClick={() => setThemeStyle(theme.id)}
                      className={`p-3.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? "border-purple-500 bg-purple-50/50 ring-2 ring-purple-500/20"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-xs text-slate-900">{theme.name}</span>
                        <input
                          type="radio"
                          name="theme_style"
                          checked={isSelected}
                          onChange={() => setThemeStyle(theme.id)}
                          className="accent-purple-600 cursor-pointer"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">{theme.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* SECTION 4: Counter Items Editor */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">
                    কাউন্টার আইটেমসমূহ ({items.length}টি)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    প্রতিটি আইটেমে বাংলা/ইংরেজি মান, লেবেল, আইকন এবং ক্রম পরিবর্তন করুন
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>কাউন্টার যোগ করুন</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border flex flex-col justify-between transition-all duration-200 ${
                      item.is_active
                        ? "bg-slate-50/90 border-slate-200/90 shadow-2xs"
                        : "bg-slate-100/60 border-slate-200/60 opacity-60"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200/60 gap-1">
                        <span className="text-[10px] font-mono font-bold text-slate-400">#{idx + 1}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveItem(idx, "up")}
                            disabled={idx === 0}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 disabled:opacity-25 cursor-pointer"
                            title="আগে নিন"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem(idx, "down")}
                            disabled={idx === items.length - 1}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 disabled:opacity-25 cursor-pointer"
                            title="পরে নিন"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleItemActive(idx)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${
                              item.is_active
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {item.is_active ? "সক্রিয়" : "বন্ধ"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition cursor-pointer"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {/* Data Source Toggle: Manual vs Live DB Auto-Sync */}
                        <div>
                          <span className="block text-[10px] text-slate-500 font-bold mb-1">
                            ডাটা সোর্স (Manual vs Live DB)
                          </span>
                          <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-lg border border-slate-200">
                            <button
                              type="button"
                              onClick={() => updateItemPatch(idx, { source: "manual" })}
                              className={`py-1 rounded text-[10px] font-bold cursor-pointer transition ${
                                item.source !== "auto"
                                  ? "bg-slate-800 text-white"
                                  : "text-slate-500 hover:text-slate-900"
                              }`}
                            >
                              ম্যানুয়াল টেক্সট
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateItemPatch(idx, {
                                  source: "auto",
                                  metric_key: item.metric_key || "total_users",
                                  suffix: item.suffix ?? "+",
                                  suffix_en: item.suffix_en ?? "+",
                                })
                              }
                              className={`py-1 rounded text-[10px] font-bold cursor-pointer transition ${
                                item.source === "auto"
                                  ? "bg-purple-600 text-white"
                                  : "text-slate-500 hover:text-slate-900"
                              }`}
                            >
                              Auto (Live DB)
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] text-slate-500 font-bold mb-1">
                            আইকন নির্বাচন
                          </label>
                          <select
                            value={item.icon || "users"}
                            onChange={(e) => updateItem(idx, "icon", e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-800 bg-white border border-slate-200 focus:outline-none focus:border-purple-500 cursor-pointer"
                          >
                            {AVAILABLE_ICONS.map((ic) => (
                              <option key={ic.id} value={ic.id}>
                                {ic.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {item.source === "auto" ? (
                          <div className="p-2.5 rounded-xl bg-purple-50/50 border border-purple-200/80 space-y-2">
                            <div>
                              <label className="block text-[10px] text-slate-600 font-bold mb-1">
                                ডাটাবেজ মেট্রিক্স
                              </label>
                              <select
                                value={item.metric_key || "total_users"}
                                onChange={(e) =>
                                  updateItem(idx, "metric_key", e.target.value as StatMetricKey)
                                }
                                className="w-full px-2 py-1.5 rounded-lg text-xs font-semibold bg-white border border-purple-200"
                              >
                                <option value="total_users">সক্রিয় শিক্ষার্থী (total_users)</option>
                                <option value="published_ebooks">প্রকাশিত ই-বুক (published_ebooks)</option>
                                <option value="completed_orders">সম্পন্ন অর্ডার (completed_orders)</option>
                                <option value="active_combos">সক্রিয় কম্বো (active_combos)</option>
                              </select>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] text-slate-500 font-bold mb-1">
                                  Suffix (বাংলা)
                                </label>
                                <input
                                  type="text"
                                  value={item.suffix ?? "+"}
                                  onChange={(e) => updateItem(idx, "suffix", e.target.value)}
                                  className="w-full px-2 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 font-bold mb-1">
                                  Suffix (EN)
                                </label>
                                <input
                                  type="text"
                                  value={item.suffix_en ?? "+"}
                                  onChange={(e) => updateItem(idx, "suffix_en", e.target.value)}
                                  className="w-full px-2 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200"
                                />
                              </div>
                            </div>
                            <div className="text-[10px] font-mono text-purple-800 bg-white px-2 py-1 rounded border border-purple-200">
                              লাইভ: {formatAutoValue(item, "bn")} / {formatAutoValue(item, "en")}
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] text-slate-500 font-bold mb-1">
                                মান (বাংলা)
                              </label>
                              <input
                                type="text"
                                value={item.value}
                                onChange={(e) => updateItem(idx, "value", e.target.value)}
                                placeholder="১০ লাখ+"
                                className="w-full px-2 py-1.5 rounded-lg text-xs font-black text-slate-900 bg-white border border-slate-200 focus:outline-none focus:border-purple-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-500 font-bold mb-1">
                                Value (EN)
                              </label>
                              <input
                                type="text"
                                value={item.value_en || ""}
                                onChange={(e) => updateItem(idx, "value_en", e.target.value)}
                                placeholder="1M+"
                                className="w-full px-2 py-1.5 rounded-lg text-xs font-bold text-slate-900 bg-white border border-slate-200 focus:outline-none focus:border-purple-500"
                              />
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-[10px] text-slate-500 font-bold mb-1">
                            লেবেল / বিবরণ (বাংলা)
                          </label>
                          <input
                            type="text"
                            value={item.label}
                            onChange={(e) => updateItem(idx, "label", e.target.value)}
                            placeholder="রেজিস্টার্ড শিক্ষার্থী"
                            className="w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 focus:outline-none focus:border-purple-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] text-slate-500 font-bold mb-1">
                            Label (EN Mode)
                          </label>
                          <input
                            type="text"
                            value={item.label_en || ""}
                            onChange={(e) => updateItem(idx, "label_en", e.target.value)}
                            placeholder="Registered Students"
                            className="w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 focus:outline-none focus:border-purple-500"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <CmsHistoryPanel logs={historyLogs} onRestore={restoreSnapshot} />
        </>
      )}

      <CmsStickySaveBar
        isDirty={isDirty}
        saving={saving}
        onDiscard={loadData}
        onSave={handleSave}
      />
    </div>
  );
}
