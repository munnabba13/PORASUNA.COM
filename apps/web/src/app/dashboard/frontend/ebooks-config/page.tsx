"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronRight,
  Save,
  ExternalLink,
  Sliders,
  LayoutGrid,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { EBookCard, EBookCardStyle, EBookItem } from "@/components/catalog/ebook-card";
import { useCmsSetting } from "@/hooks/useCmsSetting";
import {
  CmsToastBanner,
  CmsConfirmModal,
  CmsLoadingSkeleton,
  CmsHistoryPanel,
  CmsStickySaveBar,
  CmsViewportPreview,
} from "@/components/dashboard/CmsSettingUi";

interface EbooksConfig {
  section_title: string;
  section_title_en?: string;
  max_homepage_books: number;
  show_discount_badge: boolean;
  show_free_preview_badge: boolean;
  show_author: boolean;
  show_pages_badge: boolean;
  show_catalog_sort: boolean;
  watermark_text: string;
  default_sort: string;
  card_style: EBookCardStyle;
}

const DEFAULT_EBOOKS_CONFIG: EbooksConfig = {
  section_title: "জনপ্রিয় বই ও স্টাডি ম্যাটেরিয়ালস",
  section_title_en: "Popular Books & Study Materials",
  max_homepage_books: 12,
  show_discount_badge: true,
  show_free_preview_badge: true,
  show_author: true,
  show_pages_badge: true,
  show_catalog_sort: true,
  watermark_text: "PORASUNA.COM SECURE DRM",
  default_sort: "newest",
  card_style: "modern",
};

const SAMPLE_DISCOUNTED_BOOK: EBookItem = {
  id: "sample-preview-book",
  title: "উচ্চতর সাধারণ গণিত CQ স্পেশাল ফাইনাল প্রিপারেশন",
  slug: "math-cq-special-preparation",
  regular_price: 300,
  sale_price: 240,
  cover_image_url: "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80",
  author_name: "মুনিরুল ইসলাম (মুন্না স্যার)",
  category_name: "এসএসসি (SSC)",
  total_pages: 280,
  is_downloadable: true,
};

const SAMPLE_FREE_BOOK: EBookItem = {
  id: "sample-free-book",
  title: "এইচএসসি পদার্থবিজ্ঞান সূত্র ও কুইক রিভিশন নোট (ফ্রি)",
  slug: "hsc-physics-quick-notes",
  regular_price: 0,
  sale_price: 0,
  cover_image_url: "https://images.unsplash.com/photo-1532012197267-da84d127e765?w=600&auto=format&fit=crop&q=80",
  author_name: "পড়াশুনা একাডেমিক টিম",
  category_name: "এইচএসসি (HSC)",
  total_pages: 96,
  is_downloadable: false,
};

const CARD_STYLES: {
  id: EBookCardStyle;
  name: string;
  subtitle: string;
  badge: string;
  description: string;
}[] = [
  {
    id: "modern",
    name: "মডার্ন পোর্ট্রেট (Modern Portrait)",
    subtitle: "ক্লাসিক ও সবচেয়ে জনপ্রিয় লেআউট",
    badge: "ডিফল্ট",
    description: "৩:৪ অ্যাসপেক্ট রেশিও, স্মুথ কাভার জুম, পরিষ্কার মেটাডাটা ও ফুল-উইডথ কার্ট বাটন।",
  },
  {
    id: "glass",
    name: "গ্লাস এলিভেটেড (Glass & Elevated)",
    subtitle: "প্রিমিয়াম ফ্রস্টেড গ্লাস ও শ্যাডো",
    badge: "প্রিমিয়াম",
    description: "কাভারে দ্রুত নমুনা পড়ার হোভার বাটন, গ্রেডিয়েন্ট বর্ডার এবং সফট এলিভেশন শ্যাডো।",
  },
  {
    id: "minimal",
    name: "কম্প্যাক্ট মিনিমালিস্ট (Compact Minimalist)",
    subtitle: "স্লিম ও হাই-ডেনসিটি ক্যাটালগ",
    badge: "দ্রুতগতি",
    description: "৪:৫ কম্প্যাক্ট কাভার, স্লিম প্যাডিং ও ইনলাইন কুইক-অ্যাড বাটন। মোবাইল ব্রাউজিংয়ে সেরা।",
  },
  {
    id: "academic",
    name: "অ্যাকাডেমিক বুকশেলফ (Academic Bookshelf)",
    subtitle: "টেক্সটবুক ও গাইডবুকের জন্য সেরা",
    badge: "ইনস্টিটিউশনাল",
    description: "বুক-স্পাইন গ্রিন বর্ডার, মোট পৃষ্ঠা সংখ্যা ও ডিআরএম ভেরিফাইড ব্যাজ সহ ডুয়েল অ্যাকশন।",
  },
];

export default function EbooksDisplayConfigPage() {
  const {
    data: config,
    setData: setConfig,
    loading,
    saving,
    isDirty,
    historyLogs,
    toast,
    clearToast,
    confirmModal,
    setConfirmModal,
    loadData,
    saveData,
    restoreSnapshot,
    resetToDefaults,
  } = useCmsSetting<EbooksConfig>({
    settingId: "frontend_ebooks_config",
    defaultValue: DEFAULT_EBOOKS_CONFIG,
    description: "হোমপেজ ও ই-বুক ক্যাটালগ ডিসপ্লে রুলস এবং কার্ড স্টাইল",
    normalizeLoaded: (raw, def) => ({
      ...def,
      ...(raw && typeof raw === "object" ? raw : {}),
      card_style: raw?.card_style || "modern",
      show_author: raw?.show_author !== undefined ? Boolean(raw.show_author) : true,
      show_pages_badge: raw?.show_pages_badge !== undefined ? Boolean(raw.show_pages_badge) : true,
      show_catalog_sort: raw?.show_catalog_sort !== undefined ? Boolean(raw.show_catalog_sort) : true,
    }),
  });

  const [previewBookMode, setPreviewBookMode] = useState<"discounted" | "free">("discounted");
  const handleSave = () => saveData();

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
            <span className="font-bold text-emerald-600">ই-বুক ক্যাটালগ ডিসপ্লে</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                  ই-বুক ক্যাটালগ ও স্টোরফ্রন্ট ডিসপ্লে সেটিংস
                </h1>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                    অসংরক্ষিত পরিবর্তন
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                হোমপেজে প্রদর্শিত বইয়ের সংখ্যা, টাইটেল, কার্ডের ডিজাইন ভ্যারিয়েন্ট, ব্যাজ এবং রিডার ওয়াটারমার্ক নিয়মাবলী নিয়ন্ত্রণ করুন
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
            href="/ebooks"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>ক্যাটালগ দেখুন</span>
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

      {/* SECTION 1: E-Book Card Design Options (মাল্টিপল ডিজাইন অপশন) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-emerald-600" />
            <h2 className="font-black text-sm text-slate-900">
              ই-বুক কার্ড ডিজাইন অপশন (Card Design Variants)
            </h2>
          </div>
          <span className="text-[11px] text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full font-medium">
            যেকোনো একটি ডিজাইন সিলেক্ট করলে পুরো স্টোরফ্রন্টে সেটি সক্রিয় হবে
          </span>
        </div>

        {/* 4 Card Design Option Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {CARD_STYLES.map((style) => {
            const isSelected = config.card_style === style.id;
            return (
              <div
                key={style.id}
                onClick={() => setConfig((prev) => ({ ...prev, card_style: style.id }))}
                className={`p-4 rounded-xl border transition-all duration-200 cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? "border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                        isSelected
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {style.badge}
                    </span>
                    <input
                      type="radio"
                      name="card_style"
                      checked={isSelected}
                      onChange={() => setConfig((prev) => ({ ...prev, card_style: style.id }))}
                      className="accent-emerald-600 cursor-pointer w-4 h-4"
                    />
                  </div>

                  <h3 className="font-bold text-xs text-slate-900">{style.name}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 font-medium">{style.subtitle}</p>
                  <p className="text-[10px] text-slate-600 mt-2 leading-relaxed">
                    {style.description}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className={`font-semibold ${isSelected ? "text-emerald-700" : "text-slate-400"}`}>
                    {isSelected ? "✓ বর্তমানে সক্রিয়" : "নির্বাচন করতে ক্লিক করুন"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Visual Preview of Selected Card with Viewport & Free/Discount Switcher */}
        <CmsViewportPreview
          title={`নির্বাচিত কার্ডের লাইভ প্রিভিউ (${config.card_style} Style)`}
          subtitle={`ডিসকাউন্ট: ${config.show_discount_badge ? "চালু" : "বন্ধ"} | ফ্রি ব্যাজ: ${config.show_free_preview_badge ? "চালু" : "বন্ধ"} | লেখক: ${config.show_author ? "দৃশ্যমান" : "লুকানো"} | পৃষ্ঠা: ${config.show_pages_badge ? "দৃশ্যমান" : "লুকানো"}`}
          storefrontSurface="light"
          rightExtra={
            <div className="flex items-center bg-slate-100 rounded-full p-0.5 text-[11px] font-bold border border-slate-200">
              <button
                type="button"
                onClick={() => setPreviewBookMode("discounted")}
                className={`px-2.5 py-1 rounded-full transition cursor-pointer ${
                  previewBookMode === "discounted"
                    ? "bg-rose-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                ডিসকাউন্ট বই
              </button>
              <button
                type="button"
                onClick={() => setPreviewBookMode("free")}
                className={`px-2.5 py-1 rounded-full transition cursor-pointer ${
                  previewBookMode === "free"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                ফ্রি বই
              </button>
            </div>
          }
        >
          <div className="p-4 sm:p-6 bg-slate-50/80 border border-slate-200/80 rounded-xl flex justify-center">
            <div className="w-full max-w-[260px]">
              <EBookCard
                ebook={previewBookMode === "free" ? SAMPLE_FREE_BOOK : SAMPLE_DISCOUNTED_BOOK}
                cardStyle={config.card_style}
                showDiscountBadge={config.show_discount_badge}
                showFreePreviewBadge={config.show_free_preview_badge}
                showAuthor={config.show_author}
                showPagesBadge={config.show_pages_badge}
              />
            </div>
          </div>
        </CmsViewportPreview>
      </div>

      {/* SECTION 2: Storefront Display Rules & Limits */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-5">
        <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-emerald-600" />
          <span>স্টোরফ্রন্ট ডিসপ্লে রুলস ও লিমিট</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              হোমপেজ বুক সেকশন শিরোনাম (বাংলা)
            </label>
            <input
              type="text"
              value={config.section_title}
              onChange={(e) => setConfig((prev) => ({ ...prev, section_title: e.target.value }))}
              placeholder="জনপ্রিয় বই ও স্টাডি ম্যাটেরিয়ালস"
              className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              বাংলা মোডে হোমপেজের বুক ক্যাটালগ সেকশনের উপরে প্রদর্শিত হয়।
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Section Title in English (EN Mode)
            </label>
            <input
              type="text"
              value={config.section_title_en || ""}
              onChange={(e) => setConfig((prev) => ({ ...prev, section_title_en: e.target.value }))}
              placeholder="Popular Books & Study Materials"
              className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              সাইট ইংরেজি মোডে সুইচ করলে এই শিরোনামটি দেখানো হবে।
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              হোমপেজে সর্বোচ্চ প্রদর্শিত বইয়ের সংখ্যা (Book Limit)
            </label>
            <input
              type="number"
              min={4}
              max={48}
              value={config.max_homepage_books}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, max_homepage_books: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 focus:border-emerald-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              হোমপেজে কয়টি বই শো করবে (বাকি বই দেখতে ব্যবহারকারী ক্যাটালগে যাবে)।
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ডিফল্ট বই সাজানোর ক্রম (Default Sort Order)
            </label>
            <select
              value={config.default_sort}
              onChange={(e) => setConfig((prev) => ({ ...prev, default_sort: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none bg-white cursor-pointer"
            >
              <option value="newest">সর্বশেষ প্রকাশিত বই (Newest First)</option>
              <option value="popular">সর্বাধিক বিক্রিত ও জনপ্রিয় (Sales + Discount)</option>
              <option value="price_asc">মূল্য: কম থেকে বেশি (Price Low to High)</option>
              <option value="price_desc">মূল্য: বেশি থেকে কম (Price High to Low)</option>
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              স্টোরফ্রন্ট লোড হলে বইগুলো কোন ক্রমে অটোমেটিক সাজানো থাকবে।
            </p>
          </div>

          {/* Clean DRM Mode Status + Forensic Metadata */}
          <div className="md:col-span-2 p-4 rounded-xl bg-emerald-50/40 border border-emerald-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-emerald-600 text-white">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-900">
                    Clean DRM Mode — Active (ভিজ্যুয়াল ওয়াটারমার্ক-মুক্ত রিডার)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    পড়ার অভিজ্ঞতা নির্ভেজাল রাখতে ওয়েব রিডারে কোনো ভিজ্যুয়াল ওয়াটারমার্ক প্রদর্শিত হয় না; AES-GCM স্ট্রিমিং ও ডাউনলোড ফরেনসিক সুরক্ষিত।
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-black shrink-0">
                Active & Verified
              </span>
            </div>

            <div className="pt-2 border-t border-emerald-200/70">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                ফরেনসিক ডাউনলোড স্ট্যাম্প লেবেল (শুধুমাত্র ডাউনলোডযোগ্য HTML/PDF মেটাডেটার জন্য)
              </label>
              <input
                type="text"
                value={config.watermark_text}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, watermark_text: e.target.value }))
                }
                placeholder="PORASUNA.COM SECURE DRM"
                className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-slate-200 bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Badges & Card Elements Toggles */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(
            [
              {
                key: "show_discount_badge",
                title: "ডিসকাউন্ট পার্সেন্টেজ ব্যাজ (% OFF)",
                desc: "বইয়ের মূল্যের পাশে লাল ছাড়ের শতকরা হার প্রদর্শন করুন",
              },
              {
                key: "show_free_preview_badge",
                title: "'ফ্রি পড়ুন' ব্যাজ",
                desc: "বিনা মূল্যের বা ফ্রি প্রিভিউ বইগুলোর জন্য সবুজ ব্যাজ দেখান",
              },
              {
                key: "show_author",
                title: "কার্ডে লেখকের নাম দেখান",
                desc: "প্রতিটি কার্ডে লেখকের নাম দৃশ্যমান রাখুন অথবা হাইড করুন",
              },
              {
                key: "show_pages_badge",
                title: "পৃষ্ঠা সংখ্যা ব্যাজ দেখান",
                desc: "বইয়ের মোট পৃষ্ঠা সংখ্যা (যেমন ২৮০ পৃ.) কার্ডে দেখান",
              },
              {
                key: "show_catalog_sort",
                title: "ক্যাটালগে সর্টিং অপশন দেখান",
                desc: "/ebooks পেজে গ্রাহকের জন্য Sort ড্রপডাউন চালু/বন্ধ করুন",
              },
            ] as const
          ).map((toggle) => {
            const active = Boolean(config[toggle.key]);
            return (
              <div
                key={toggle.key}
                className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="font-bold text-xs text-slate-800 block">
                    {toggle.title}
                  </span>
                  <span className="text-[11px] text-slate-500 leading-snug block mt-0.5">
                    {toggle.desc}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, [toggle.key]: !prev[toggle.key] }))
                  }
                  className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                    active
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {active ? "চালু (ON)" : "বন্ধ (OFF)"}
                </button>
              </div>
            );
          })}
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
