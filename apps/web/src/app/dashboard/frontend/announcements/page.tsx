"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  BellRing,
  ChevronRight,
  Save,
  CheckCircle2,
  ExternalLink,
  Palette,
  Phone,
  X,
  RotateCcw,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Clock,
  Layers,
} from "lucide-react";
import { useCmsSetting } from "@/hooks/useCmsSetting";
import {
  AnnouncementConfig,
  AnnouncementQueueItem,
  getActiveNotices,
  getScheduleStatus,
} from "@/lib/announcements";
import {
  CmsToastBanner,
  CmsConfirmModal,
  CmsLoadingSkeleton,
  CmsHistoryPanel,
  CmsStickySaveBar,
  CmsViewportPreview,
} from "@/components/dashboard/CmsSettingUi";

const COLOR_PRESETS = [
  { name: "এমারেল্ড গ্রিন", bg: "#0b836c", text: "#ffffff", border: "border-emerald-600" },
  { name: "কসমিক ক্রিমসন", bg: "#700B1A", text: "#ffffff", border: "border-red-900" },
  { name: "সানসেট অ্যাম্বার", bg: "#b45309", text: "#ffffff", border: "border-amber-700" },
  { name: "রয়্যাল ইন্ডিগো", bg: "#3730a3", text: "#ffffff", border: "border-indigo-800" },
  { name: "ক্লাসিক ডার্ক", bg: "#0f172a", text: "#ffffff", border: "border-slate-800" },
];

const BADGE_PRESETS = ["🔥 অফার", "📢 নোটিশ", "🎉 বিশেষ ছাড়", "⚡ নতুন আপডেট", "✨ লিমিটেড ডিল"];

const DEFAULT_ANNOUNCEMENT_CONFIG: AnnouncementConfig = {
  enabled: true,
  text: "🎉 নতুন শিক্ষাবর্ষের সকল ই-বুক এখন বিশেষ ছাড়ে পাওয়া যাচ্ছে! পড়াশোনা শুরু করুন এখনই।",
  text_en: "Special discount on all digital e-books for the new academic session! Start learning today.",
  link_url: "/ebooks",
  link_text: "সকল বই দেখুন",
  link_text_en: "Browse Books",
  bg_color: "#0b836c",
  text_color: "#ffffff",
  badge_text: "🔥 অফার",
  badge_text_en: "🔥 OFFER",
  phone_number: "01570263959",
  show_phone: true,
  display_scope: "sitewide",
  allow_dismiss: true,
  animation: "static",
  starts_at: "",
  ends_at: "",
  rotation_seconds: 6,
  queue: [],
};

const SCHEDULE_BADGE_META = {
  always: { label: "সবসময় চালু", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  active: { label: "শিডিউল চলমান", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  upcoming: { label: "আসন্ন (Upcoming)", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  expired: { label: "মেয়াদ শেষ", cls: "bg-rose-50 text-rose-700 border-rose-200" },
};

export default function AnnouncementsConfigPage() {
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
  } = useCmsSetting<AnnouncementConfig>({
    settingId: "frontend_announcements",
    defaultValue: DEFAULT_ANNOUNCEMENT_CONFIG,
    description: "ওয়েবসাইট টপ ব্যানার নোটিশ ও অ্যানাউন্সমেন্ট কন্ট্রোল",
    normalizeLoaded: (raw, def) => ({
      ...def,
      ...(raw && typeof raw === "object" ? raw : {}),
      queue: Array.isArray(raw?.queue) ? raw.queue : [],
      rotation_seconds: Number(raw?.rotation_seconds || 6),
    }),
    validateBeforeSave: (val) => {
      const hasPrimaryText = Boolean(val.text?.trim());
      const hasActiveQueueText = Array.isArray(val.queue) && val.queue.some((q) => q.is_active && q.text?.trim());
      if (val.enabled && !hasPrimaryText && !hasActiveQueueText) {
        return "অ্যানাউন্সমেন্ট বার চালু থাকলে নোটিশ মেসেজ খালি রাখা যাবে না।";
      }
      if (val.starts_at && val.ends_at && new Date(val.starts_at) > new Date(val.ends_at)) {
        return "প্রাথমিক শিডিউলের শুরুর সময় শেষের সময়ের আগে হতে হবে।";
      }
      return null;
    },
  });

  const [previewLang, setPreviewLang] = useState<"bn" | "en">("bn");
  const [previewIndex, setPreviewIndex] = useState<number>(0);

  const handleSave = () => saveData();

  const queueItems = config.queue || [];
  const activeNotices = getActiveNotices(config);
  const currentPreview =
    activeNotices[previewIndex % Math.max(1, activeNotices.length)] || null;
  const primaryScheduleStatus = getScheduleStatus(config.starts_at, config.ends_at);

  const addQueueItem = () => {
    const newItem: AnnouncementQueueItem = {
      id: `q-${Date.now()}`,
      text: "📚 কম্বো প্যাকেজে অতিরিক্ত ২০% ছাড় পেতে PORASUNA20 কোড ব্যবহার করুন।",
      text_en: "Use promo code PORASUNA20 for an extra 20% off on Combo Packs.",
      badge_text: "✨ প্রোমো",
      badge_text_en: "✨ PROMO",
      link_text: "কম্বো দেখুন",
      link_text_en: "View Combos",
      link_url: "/#combos-section",
      bg_color: config.bg_color,
      text_color: config.text_color,
      is_active: true,
      starts_at: "",
      ends_at: "",
    };
    setConfig((prev) => ({ ...prev, queue: [...(prev.queue || []), newItem] }));
    showToast("নতুন নোটিশ কিউতে যোগ করা হয়েছে।", "success");
  };

  const updateQueueItem = (idx: number, patch: Partial<AnnouncementQueueItem>) => {
    setConfig((prev) => ({
      ...prev,
      queue: (prev.queue || []).map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const moveQueueItem = (idx: number, dir: "up" | "down") => {
    setConfig((prev) => {
      const list = [...(prev.queue || [])];
      const target = dir === "up" ? idx - 1 : idx + 1;
      if (target < 0 || target >= list.length) return prev;
      [list[idx], list[target]] = [list[target], list[idx]];
      return { ...prev, queue: list };
    });
  };

  const removeQueueItem = (idx: number) => {
    setConfig((prev) => ({
      ...prev,
      queue: (prev.queue || []).filter((_, i) => i !== idx),
    }));
  };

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
            <span className="font-bold text-emerald-600">অ্যানাউন্সমেন্ট ও নোটিশ বার</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                  অ্যানাউন্সমেন্ট ও টপ নোটিশ বার কন্ট্রোল
                </h1>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                    অসংরক্ষিত পরিবর্তন
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                ওয়েবসাইটের একদম শীর্ষে স্ক্রলিং নোটিশ বার, ছাড়ের অফার ও কল-টু-অ্যাকশন লিংক পরিচালনা করুন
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
            <span>ওয়েবসাইট প্রিভিউ</span>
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
        title="লাইভ প্রিভিউ (ওয়েবসাইটের শীর্ষ বিজ্ঞপ্তি বার)"
        subtitle={`ডিসপ্লে: ${config.display_scope === "sitewide" ? "সকল পেজে" : "হোমপেজে"} | অ্যানিমেশন: ${config.animation} | সক্রিয় কিউ: ${activeNotices.length}টি`}
        storefrontSurface="dark"
        rightExtra={
          <div className="flex items-center gap-2">
            {activeNotices.length > 1 && (
              <button
                type="button"
                onClick={() => setPreviewIndex((p) => (p + 1) % activeNotices.length)}
                className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold cursor-pointer"
              >
                পরবর্তী নোটিশ ({(previewIndex % activeNotices.length) + 1}/{activeNotices.length}) ›
              </button>
            )}
            <div className="flex items-center bg-slate-100 rounded-full p-0.5 text-[10px] font-bold border border-slate-200">
              <button
                type="button"
                onClick={() => setPreviewLang("bn")}
                className={`px-2 py-0.5 rounded-full cursor-pointer ${
                  previewLang === "bn" ? "bg-emerald-600 text-white" : "text-slate-600"
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => setPreviewLang("en")}
                className={`px-2 py-0.5 rounded-full cursor-pointer ${
                  previewLang === "en" ? "bg-emerald-600 text-white" : "text-slate-600"
                }`}
              >
                EN
              </button>
            </div>
          </div>
        }
      >
        {config.enabled && currentPreview ? (
          <div
            style={{ backgroundColor: currentPreview.bg_color, color: currentPreview.text_color }}
            className="py-2.5 px-3 sm:px-4 rounded-xl flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs font-semibold shadow-xs transition-colors overflow-hidden"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
              {(previewLang === "en" ? currentPreview.badge_text_en || currentPreview.badge_text : currentPreview.badge_text) && (
                <span className={`bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded text-[10px] uppercase shrink-0 shadow-xs ${config.animation === "pulse" ? "animate-pulse ring-2 ring-amber-300" : ""}`}>
                  {previewLang === "en" ? currentPreview.badge_text_en || currentPreview.badge_text : currentPreview.badge_text}
                </span>
              )}
              {config.animation === "marquee" ? (
                <div className="flex-1 min-w-0 overflow-hidden">
                  <span className="animate-porasuna-marquee" style={{ color: currentPreview.text_color }}>
                    {previewLang === "en" ? currentPreview.text_en || currentPreview.text : currentPreview.text}
                  </span>
                </div>
              ) : (
                <span className="truncate" style={{ color: currentPreview.text_color }}>
                  {previewLang === "en" ? currentPreview.text_en || currentPreview.text : currentPreview.text}
                </span>
              )}
              {(previewLang === "en" ? currentPreview.link_text_en || currentPreview.link_text : currentPreview.link_text) && (
                <span
                  style={{ color: currentPreview.text_color }}
                  className="underline shrink-0 text-[11px] font-bold hover:opacity-80 cursor-pointer"
                >
                  {previewLang === "en" ? currentPreview.link_text_en || currentPreview.link_text : currentPreview.link_text} →
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0 ml-auto">
              {config.show_phone && config.phone_number && (
                <div
                  style={{ color: currentPreview.text_color }}
                  className="flex items-center gap-1 font-bold text-[11px] opacity-90"
                >
                  <Phone className="w-3 h-3 text-amber-300 fill-amber-300 shrink-0" />
                  <span>{config.phone_number}</span>
                </div>
              )}
              {config.allow_dismiss && (
                <span
                  style={{ color: currentPreview.text_color }}
                  className="opacity-75 hover:opacity-100 p-0.5 cursor-pointer"
                  title="গ্রাহক চাইলে ক্লোজ করতে পারবে"
                >
                  <X className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="py-4 px-4 rounded-xl bg-slate-100 border border-dashed border-slate-300 text-slate-500 text-xs text-center font-semibold">
            {config.enabled
              ? "(নির্ধারিত শিডিউল অনুযায়ী এই মুহূর্তে কোনো সক্রিয় নোটিশ নেই)"
              : "(অ্যানাউন্সমেন্ট বার বর্তমানে বন্ধ রয়েছে — হোমপেজ বা কোনো পেজে প্রদর্শিত হবে না)"}
          </div>
        )}
      </CmsViewportPreview>

      {/* SECTION 2: General & Placement Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-5">
        {/* Active Toggle & Placement Scope */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4 border-b border-slate-100">
          {/* Active Switch */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-xs text-slate-900">বিজ্ঞপ্তি বার সক্রিয় রাখুন</h3>
              <p className="text-[11px] text-slate-500">ওয়েবসাইটে নোটিশ বারটি দৃশ্যমান থাকবে কি না</p>
            </div>
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                config.enabled
                  ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              {config.enabled ? "সক্রিয় (Active)" : "বন্ধ (Inactive)"}
            </button>
          </div>

          {/* Display Scope (Sitewide vs Homepage) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-xs text-slate-900">ডিসপ্লে পরিধি (Display Scope)</h3>
              <p className="text-[11px] text-slate-500">নোটিশটি কোন কোন পেজে প্রদর্শন করবেন</p>
            </div>
            <div className="flex gap-1.5 bg-white p-1 rounded-xl border border-slate-200 self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, display_scope: "sitewide" }))}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  config.display_scope === "sitewide"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                সকল পেজে
              </button>
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, display_scope: "homepage_only" }))}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  config.display_scope === "homepage_only"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                হোমপেজে
              </button>
            </div>
          </div>
        </div>

        {/* Message Text & Badge Selector */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  নোটিশ মেসেজ টেক্সট (বাংলা)
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] text-slate-400">কুইক ব্যাজ:</span>
                  {BADGE_PRESETS.map((badge) => (
                    <button
                      key={badge}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, badge_text: badge }))}
                      className="text-[10px] font-bold px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                    >
                      {badge}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                value={config.text}
                onChange={(e) => setConfig((prev) => ({ ...prev, text: e.target.value }))}
                placeholder="🎉 নতুন শিক্ষাবর্ষের সকল ই-বুক এখন বিশেষ ছাড়ে পাওয়া যাচ্ছে! পড়াশোনা শুরু করুন এখনই।"
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Announcement Text in English (EN Mode)
              </label>
              <textarea
                rows={2}
                value={config.text_en || ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, text_en: e.target.value }))}
                placeholder="Special discount on all digital e-books! Start learning today."
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ব্যাজ টেক্সট (বাংলা)
              </label>
              <input
                type="text"
                value={config.badge_text}
                onChange={(e) => setConfig((prev) => ({ ...prev, badge_text: e.target.value }))}
                placeholder="🔥 অফার"
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Badge Text (EN)
              </label>
              <input
                type="text"
                value={config.badge_text_en || ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, badge_text_en: e.target.value }))}
                placeholder="🔥 OFFER"
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                বাটন / লিংক টেক্সট (বাংলা)
              </label>
              <input
                type="text"
                value={config.link_text}
                onChange={(e) => setConfig((prev) => ({ ...prev, link_text: e.target.value }))}
                placeholder="সকল বই দেখুন"
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                CTA Text (EN)
              </label>
              <input
                type="text"
                value={config.link_text_en || ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, link_text_en: e.target.value }))}
                placeholder="Browse Books"
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                লিংক গন্তব্য URL
              </label>
              <input
                type="text"
                value={config.link_url}
                onChange={(e) => setConfig((prev) => ({ ...prev, link_url: e.target.value }))}
                placeholder="/ebooks"
                className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* SECTION 3: Colors & Theme Presets */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-purple-600" />
              <span>রঙের থিম ও কাস্টম কালার (Color Themes)</span>
            </h3>
            <span className="text-[10px] text-slate-400">প্রিসেট বাটনে ক্লিক করে এক ক্লিকে থিম পরিবর্তন করুন</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {COLOR_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    bg_color: preset.bg,
                    text_color: preset.text,
                  }))
                }
                style={{ backgroundColor: preset.bg, color: preset.text }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold shadow-2xs hover:opacity-90 transition cursor-pointer border ${preset.border} flex items-center gap-1.5`}
              >
                <span>{preset.name}</span>
                {config.bg_color.toLowerCase() === preset.bg.toLowerCase() && (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                কাস্টম ব্যাকগ্রাউন্ড কালার (HEX Code)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.bg_color}
                  onChange={(e) => setConfig((prev) => ({ ...prev, bg_color: e.target.value }))}
                  className="w-9 h-9 rounded-xl border border-slate-300 cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={config.bg_color}
                  onChange={(e) => setConfig((prev) => ({ ...prev, bg_color: e.target.value }))}
                  className="w-36 px-3 py-1.5 rounded-xl text-xs font-mono font-bold border border-slate-200"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                কাস্টম টেক্সট কালার (HEX Code)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.text_color}
                  onChange={(e) => setConfig((prev) => ({ ...prev, text_color: e.target.value }))}
                  className="w-9 h-9 rounded-xl border border-slate-300 cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={config.text_color}
                  onChange={(e) => setConfig((prev) => ({ ...prev, text_color: e.target.value }))}
                  className="w-36 px-3 py-1.5 rounded-xl text-xs font-mono font-bold border border-slate-200"
                />
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 4: Helpline & Dismissibility & Animation */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Phone Helpline */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-800">হেল্পলাইন কল প্রদর্শন</span>
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, show_phone: !prev.show_phone }))}
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${
                  config.show_phone ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                }`}
              >
                {config.show_phone ? "চালু (ON)" : "বন্ধ (OFF)"}
              </button>
            </div>
            <input
              type="text"
              value={config.phone_number}
              onChange={(e) => setConfig((prev) => ({ ...prev, phone_number: e.target.value }))}
              placeholder="01570263959"
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono border border-slate-200 bg-white"
            />
          </div>

          {/* Dismissible Toggle */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-800">ক্লোজ বাটন এলাউ (Dismiss `✕`)</span>
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, allow_dismiss: !prev.allow_dismiss }))}
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${
                  config.allow_dismiss ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                }`}
              >
                {config.allow_dismiss ? "চালু (ON)" : "বন্ধ (OFF)"}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              গ্রাহক নোটিশ বারটি পড়লে বা ক্লোজ আইকনে ক্লিক করলে সেশনের জন্য নোটিশটি হাইড হয়ে যাবে।
            </p>
          </div>

          {/* Animation Style */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
            <div>
              <span className="font-bold text-xs text-slate-800 block mb-1">অ্যানিমেশন ইফেক্ট</span>
              <select
                value={config.animation}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, animation: e.target.value as any }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 bg-white cursor-pointer"
              >
                <option value="static">স্থির (Static Standard)</option>
                <option value="pulse">পালসিং ব্যাজ (Pulsing Glow)</option>
                <option value="marquee">স্ক্রলিং নোটিশ (Ticker Marquee)</option>
              </select>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              নোটিশ বারে গ্রাহকের দৃষ্টি আকর্ষণ বাড়ানোর জন্য অ্যানিমেশন ব্যবহার করতে পারেন।
            </p>
          </div>
        </div>

        {/* SECTION 5: Scheduling Window (Primary Notice) */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span>সময়সূচি / শিডিউলিং (Primary Notice Schedule)</span>
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                SCHEDULE_BADGE_META[primaryScheduleStatus].cls
              }`}
            >
              {SCHEDULE_BADGE_META[primaryScheduleStatus].label}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                শুরুর তারিখ ও সময় (Starts At)
              </label>
              <input
                type="datetime-local"
                value={config.starts_at || ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, starts_at: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                শেষের তারিখ ও সময় (Ends At)
              </label>
              <input
                type="datetime-local"
                value={config.ends_at || ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, ends_at: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                কিউ রোটেশন সময় (সেকেন্ড)
              </label>
              <input
                type="number"
                min={3}
                max={30}
                value={config.rotation_seconds || 6}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    rotation_seconds: Math.max(3, Math.min(30, Number(e.target.value) || 6)),
                  }))
                }
                className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 6: Multiple Notices Queue */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-600" />
              <span>মাল্টিপল নোটিশ কিউ (Auto-Rotating Notice Queue)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              একাধিক ক্যাম্পেইন/অফার থাকলে কিউতে যুক্ত করুন; স্টোরফ্রন্ট হেডার নির্ধারিত সময় পর পর স্বয়ংক্রিয়ভাবে রোটেশন করবে
            </p>
          </div>
          <button
            type="button"
            onClick={addQueueItem}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>কিউতে নোটিশ যোগ করুন</span>
          </button>
        </div>

        {queueItems.length === 0 ? (
          <div className="p-5 text-center rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
            বর্তমানে কোনো অতিরিক্ত কিউ নোটিশ নেই। চাইলে উপরের বাটনে ক্লিক করে ২য় বা ৩য় নোটিশ যুক্ত করতে পারেন।
          </div>
        ) : (
          <div className="space-y-3">
            {queueItems.map((qItem, idx) => {
              const qStatus = getScheduleStatus(qItem.starts_at, qItem.ends_at);
              return (
                <div
                  key={qItem.id || idx}
                  className={`p-4 rounded-xl border space-y-3 ${
                    qItem.is_active ? "bg-slate-50/70 border-slate-200" : "bg-slate-100/60 border-slate-200 opacity-70"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-bold text-slate-500">
                        কিউ #{idx + 1}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${SCHEDULE_BADGE_META[qStatus].cls}`}
                      >
                        {SCHEDULE_BADGE_META[qStatus].label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveQueueItem(idx, "up")}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-blue-600 disabled:opacity-30 cursor-pointer"
                        title="উপরে নিন"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveQueueItem(idx, "down")}
                        disabled={idx === queueItems.length - 1}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-blue-600 disabled:opacity-30 cursor-pointer"
                        title="নিচে নিন"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateQueueItem(idx, { is_active: !qItem.is_active })}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                          qItem.is_active
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {qItem.is_active ? "চালু" : "বন্ধ"}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQueueItem(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="মুছে ফেলুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={qItem.text}
                      onChange={(e) => updateQueueItem(idx, { text: e.target.value })}
                      placeholder="নোটিশ মেসেজ (বাংলা)"
                      className="w-full px-3 py-2 rounded-lg text-xs border border-slate-200 bg-white"
                    />
                    <input
                      type="text"
                      value={qItem.text_en || ""}
                      onChange={(e) => updateQueueItem(idx, { text_en: e.target.value })}
                      placeholder="Notice Text (English)"
                      className="w-full px-3 py-2 rounded-lg text-xs border border-slate-200 bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    <input
                      type="text"
                      value={qItem.badge_text || ""}
                      onChange={(e) => updateQueueItem(idx, { badge_text: e.target.value })}
                      placeholder="ব্যাজ (যেমন ✨ প্রোমো)"
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 bg-white"
                    />
                    <input
                      type="text"
                      value={qItem.link_text || ""}
                      onChange={(e) => updateQueueItem(idx, { link_text: e.target.value })}
                      placeholder="CTA টেক্সট"
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 bg-white"
                    />
                    <input
                      type="text"
                      value={qItem.link_url || ""}
                      onChange={(e) => updateQueueItem(idx, { link_url: e.target.value })}
                      placeholder="/ebooks"
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono border border-slate-200 bg-white"
                    />
                    <input
                      type="datetime-local"
                      value={qItem.starts_at || ""}
                      onChange={(e) => updateQueueItem(idx, { starts_at: e.target.value })}
                      title="শুরুর সময়"
                      className="w-full px-2 py-1.5 rounded-lg text-[11px] border border-slate-200 bg-white"
                    />
                    <input
                      type="datetime-local"
                      value={qItem.ends_at || ""}
                      onChange={(e) => updateQueueItem(idx, { ends_at: e.target.value })}
                      title="শেষের সময়"
                      className="w-full px-2 py-1.5 rounded-lg text-[11px] border border-slate-200 bg-white"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
