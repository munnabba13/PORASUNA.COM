"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Globe,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Save,
  ExternalLink,
  PhoneCall,
  Shield,
  FileText,
  Plus,
  Trash2,
  Share2,
  Layers,
  History,
  RotateCcw,
  Sparkles,
  Check,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useLanguage } from "@/lib/language-context";
import { FooterView } from "@/components/layout/Footer";
import { useCmsSetting } from "@/hooks/useCmsSetting";
import {
  CmsToastBanner,
  CmsConfirmModal,
  CmsLoadingSkeleton,
  CmsHistoryPanel,
  CmsStickySaveBar,
  CmsViewportPreview,
} from "@/components/dashboard/CmsSettingUi";

export interface FooterLinkItem {
  id: string;
  title: string;
  title_en?: string;
  url: string;
}

export interface FooterConfig {
  // Brand & Overview
  brand_title: string;
  brand_title_en?: string;
  brand_description: string;
  brand_description_en?: string;
  app_title: string;
  app_title_en?: string;
  playstore_text: string;
  playstore_text_en?: string;
  playstore_url: string;
  web_reader_text: string;
  web_reader_text_en?: string;
  web_reader_url: string;

  // Contact & Support (User requested this)
  col4_title: string;
  col4_title_en?: string;
  helpline_phone: string;
  helpline_hours: string;
  helpline_hours_en?: string;
  support_email: string;
  office_address: string;
  office_address_en?: string;
  policy_link1_text: string;
  policy_link1_text_en?: string;
  policy_link1_url: string;
  policy_link2_text: string;
  policy_link2_text_en?: string;
  policy_link2_url: string;
  whatsapp_number: string;
  facebook_url: string;
  youtube_url: string;

  // Column 2: Classes & Academics
  col2_title: string;
  col2_title_en?: string;
  col2_links: FooterLinkItem[];

  // Column 3: Book Categories
  col3_title: string;
  col3_title_en?: string;
  col3_links: FooterLinkItem[];

  // Bottom Bar
  copyright_text: string;
  copyright_text_en?: string;
  badge1_text: string;
  badge1_text_en?: string;
  badge2_text: string;
  badge2_text_en?: string;
  badge3_text: string;
  badge3_text_en?: string;
}

interface CatalogCategoryItem {
  id: string;
  name: string;
  slug: string;
}

const QUICK_SITE_PAGES: { title: string; title_en: string; url: string }[] = [
  { title: "সকল ই-বুক ক্যাটালগ", title_en: "All E-Books", url: "/ebooks" },
  { title: "স্পেশাল কম্বো অফার", title_en: "Combo Bundles", url: "/#combos-section" },
  { title: "ক্লিন ওয়েব রিডার", title_en: "Clean Web Reader", url: "/reader" },
  { title: "আমার লাইব্রেরি", title_en: "My Library", url: "/library" },
  { title: "অর্ডার ও রিফান্ড ট্র্যাকিং", title_en: "Orders & Refunds", url: "/orders" },
  { title: "স্মার্ট ২-ডিভাইস পলিসি", title_en: "Smart 2-Device Policy", url: "/devices" },
];

const DEFAULT_COL2_LINKS: FooterLinkItem[] = [
  { id: "1", title: "এইচএসসি (HSC) প্রস্তুতি", title_en: "HSC Preparation", url: "/ebooks?category=class-6-12" },
  { id: "2", title: "এসএসসি (SSC) পরীক্ষা", title_en: "SSC Exam", url: "/ebooks?category=class-6-12" },
  { id: "3", title: "ক্লাস ৯-১০ গাইডবুক", title_en: "Class 9-10 Guidebooks", url: "/ebooks?category=class-6-12" },
  { id: "4", title: "ক্লাস ৬-৮ সহায়ক বই", title_en: "Class 6-8 Help Books", url: "/ebooks?category=class-6-12" },
  { id: "5", title: "বিশ্ববিদ্যালয় ভর্তি পরীক্ষা", title_en: "University Admission", url: "/ebooks?category=admission" },
];

const DEFAULT_COL3_LINKS: FooterLinkItem[] = [
  { id: "1", title: "বিজ্ঞান ও গণিত", title_en: "Science & Math", url: "/ebooks?category=science" },
  { id: "2", title: "প্রোগ্রামিং ও আইটি", title_en: "Programming & IT", url: "/ebooks?category=programming" },
  { id: "3", title: "ইসলামি সাহিত্য ও আদর্শ", title_en: "Islamic Literature", url: "/ebooks?category=islamic" },
  { id: "4", title: "উপন্যাস ও গল্পগ্রন্থ", title_en: "Novels & Fiction", url: "/ebooks?category=literature" },
  { id: "5", title: "বিসিএস ও ক্যারিয়ার গাইড", title_en: "BCS & Career Guides", url: "/ebooks?category=career" },
];

const DEFAULT_CONFIG: FooterConfig = {
  brand_title: "পড়াশুনা.com",
  brand_title_en: "Porasuna.com",
  brand_description:
    "বাংলাদেশের সর্ববৃহৎ ডিজিটাল ই-বুক মার্কেটপ্লেস ও ক্লিন DRM রিডার প্ল্যাটফর্ম। স্কুল, কলেজ, বিশ্ববিদ্যালয় ও সাহিত্যপ্রেমীদের জন্য সাশ্রয়ী মূল্যে নির্ভেজাল পঠন অভিজ্ঞতা।",
  brand_description_en:
    "Bangladesh's largest digital e-book marketplace and clean DRM reader platform. Distraction-free reading for school, college, university, and literature lovers.",
  app_title: "মোবাইল অ্যাপ ও পিডব্লিউএ (PWA)",
  app_title_en: "Mobile App & PWA",
  playstore_text: "Google Play এ শীঘ্রই আসছে",
  playstore_text_en: "Coming soon on Google Play",
  playstore_url: "#",
  web_reader_text: "ক্লিন ওয়েব রিডার",
  web_reader_text_en: "Clean Web Reader",
  web_reader_url: "/reader",

  col4_title: "যোগাযোগ ও সহায়তা",
  col4_title_en: "Contact & Support",
  helpline_phone: "01570263959",
  helpline_hours: "সকাল ৯টা - রাত ১০টা (শনি-বৃহস্পতি)",
  helpline_hours_en: "9 AM - 10 PM (Sat - Thu)",
  support_email: "support@porasuna.com",
  office_address: "মিরপুর ডিওএইচএস, ঢাকা-১২১৬",
  office_address_en: "Mirpur DOHS, Dhaka-1216",
  policy_link1_text: "স্মার্ট ২-ডিভাইস পলিসি",
  policy_link1_text_en: "Smart 2-Device Policy",
  policy_link1_url: "/devices",
  policy_link2_text: "অর্ডার ও রিফান্ড নীতি",
  policy_link2_text_en: "Order & Refund Policy",
  policy_link2_url: "/orders",
  whatsapp_number: "+880 1570-263959",
  facebook_url: "https://facebook.com/porasuna",
  youtube_url: "https://youtube.com/@porasuna",

  col2_title: "শ্রেণি ও একাডেমি",
  col2_title_en: "Classes & Academics",
  col2_links: DEFAULT_COL2_LINKS,

  col3_title: "বই ক্যাটাগরি",
  col3_title_en: "Book Categories",
  col3_links: DEFAULT_COL3_LINKS,

  copyright_text: "© ২০২৬ পড়াশুনা.com — সর্বস্বত্ব সংরক্ষিত।",
  copyright_text_en: "© 2026 Porasuna.com — All rights reserved.",
  badge1_text: "ক্লিন DRM ওয়াটারমার্ক-মুক্ত রিডার ইঞ্জিন",
  badge1_text_en: "Clean Watermark-Free DRM Reader",
  badge2_text: "bKash গেটওয়ে ভেরিফাইড",
  badge2_text_en: "bKash Gateway Verified",
  badge3_text: "স্মার্ট ২-ডিভাইস সিঙ্ক",
  badge3_text_en: "Smart 2-Device Sync",
};

export default function FooterConfigPage() {
  const { tc } = useLanguage();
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
  } = useCmsSetting<FooterConfig>({
    settingId: "frontend_footer_config",
    defaultValue: DEFAULT_CONFIG,
    description: "ফুটার তথ্য, হেল্পলাইন, ঠিকানা ও কন্টাক্ট লিঙ্ক",
    normalizeLoaded: (saved, def) => {
      if (!saved || typeof saved !== "object") return def;
      return {
        ...def,
        ...saved,
        col2_links:
          Array.isArray(saved.col2_links) && saved.col2_links.length > 0
            ? saved.col2_links
            : DEFAULT_COL2_LINKS,
        col3_links:
          Array.isArray(saved.col3_links) && saved.col3_links.length > 0
            ? saved.col3_links
            : DEFAULT_COL3_LINKS,
      };
    },
    validateBeforeSave: (val) => {
      if (!val.brand_title?.trim()) return "ব্র্যান্ড শিরোনাম খালি রাখা যাবে না।";
      return null;
    },
  });
  const [activeTab, setActiveTab] = useState<"contact" | "brand" | "col2" | "col3" | "bottom" | "history">("contact");
  const [previewLang, setPreviewLang] = useState<"bn" | "en">("bn");
  const [categories, setCategories] = useState<CatalogCategoryItem[]>([]);

  useEffect(() => {
    let active = true;
    apiClient
      .get("/categories")
      .then((res: any) => {
        if (!active) return;
        const rows = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setCategories(rows.filter((c: any) => c && c.name && c.slug));
      })
      .catch(() => {
        /* fallback gracefully when categories fail to load */
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = () => saveData();

  // Link list helpers
  const handleColLinkChange = (
    colKey: "col2_links" | "col3_links",
    idx: number,
    field: "title" | "title_en" | "url",
    val: string
  ) => {
    setConfig((prev) => {
      const list = [...prev[colKey]];
      list[idx] = { ...list[idx], [field]: val };
      return { ...prev, [colKey]: list };
    });
  };

  const handleAddColLink = (colKey: "col2_links" | "col3_links") => {
    setConfig((prev) => ({
      ...prev,
      [colKey]: [
        ...prev[colKey],
        { id: String(Date.now()), title: "নতুন লিংক", title_en: "New Link", url: "/ebooks" },
      ],
    }));
  };

  const addPickedLink = (
    colKey: "col2_links" | "col3_links",
    item: { title: string; title_en?: string; url: string }
  ) => {
    setConfig((prev) => {
      const list = [...prev[colKey]];
      const existingIdx = list.findIndex(
        (l) => (l.url || "").trim().toLowerCase() === item.url.trim().toLowerCase()
      );
      if (existingIdx >= 0) {
        list[existingIdx] = {
          ...list[existingIdx],
          title: item.title,
          title_en: item.title_en || list[existingIdx].title_en || "",
        };
        return { ...prev, [colKey]: list };
      }
      return {
        ...prev,
        [colKey]: [
          ...list,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: item.title,
            title_en: item.title_en || "",
            url: item.url,
          },
        ],
      };
    });
  };

  const handleRemoveColLink = (colKey: "col2_links" | "col3_links", idx: number) => {
    setConfig((prev) => {
      const list = prev[colKey].filter((_, i) => i !== idx);
      return { ...prev, [colKey]: list };
    });
  };

  const moveLink = (col: "col2_links" | "col3_links", idx: number, dir: "up" | "down") => {
    setConfig((prev: any) => {
      const links = [...(prev[col] || [])];
      const targetIdx = dir === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= links.length) return prev;
      [links[idx], links[targetIdx]] = [links[targetIdx], links[idx]];
      return { ...prev, [col]: links };
    });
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
            <span className="font-bold text-emerald-600">ফুটার ও কন্টাক্ট ইনফো</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-slate-800 text-white shadow-sm shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                  ফুটার ও যোগাযোগ সহায়তা সেটিংস
                </h1>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                    অসংরক্ষিত পরিবর্তন
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                ফুটারের ৪টি কলাম (যোগাযোগ ও সহায়তা, ব্র্যান্ড পরিচিতি, শ্রেণি ও ক্যাটাগরি) এবং কপিরাইট তথ্য নিয়ন্ত্রণ করুন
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
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white font-bold text-xs transition shadow-xs disabled:opacity-50 cursor-pointer"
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

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200 no-scrollbar">
        <button
          onClick={() => setActiveTab("contact")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeTab === "contact"
              ? "bg-[#0b836c] text-white shadow-sm"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <PhoneCall className="w-3.5 h-3.5" />
          <span>১. যোগাযোগ ও সহায়তা</span>
        </button>

        <button
          onClick={() => setActiveTab("brand")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeTab === "brand"
              ? "bg-[#0b836c] text-white shadow-sm"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>২. ব্র্যান্ড পরিচিতি ও অ্যাপ</span>
        </button>

        <button
          onClick={() => setActiveTab("col2")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeTab === "col2"
              ? "bg-[#0b836c] text-white shadow-sm"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>৩. শ্রেণি ও একাডেমি কলাম</span>
        </button>

        <button
          onClick={() => setActiveTab("col3")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeTab === "col3"
              ? "bg-[#0b836c] text-white shadow-sm"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>৪. বই ক্যাটাগরি কলাম</span>
        </button>

        <button
          onClick={() => setActiveTab("bottom")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeTab === "bottom"
              ? "bg-[#0b836c] text-white shadow-sm"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          <span>৫. কপিরাইট ও ট্রাস্ট ব্যাজ</span>
        </button>

        <button
          onClick={() => setActiveTab("history")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeTab === "history"
              ? "bg-[#0b836c] text-white shadow-sm"
              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>৬. ইতিহাস ({historyLogs.length})</span>
        </button>
      </div>

      {/* Tab 1: যোগাযোগ ও সহায়তা (Contact & Support) */}
      {activeTab === "contact" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-[#0b836c]" />
              <span>যোগাযোগ ও সহায়তা কলামের সম্পূর্ণ সেটিংস</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ফুটারের ৪র্থ কলামের শিরোনাম (বাংলা ও EN), ফোন, ইমেইল, অফিস ঠিকানা, কাজের সময় এবং পলিসি লিংকসমূহ
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                কলামের প্রধান শিরোনাম (বাংলা)
              </label>
              <input
                type="text"
                value={config.col4_title}
                onChange={(e) => setConfig((prev) => ({ ...prev, col4_title: e.target.value }))}
                placeholder="যোগাযোগ ও সহায়তা"
                className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Column Title (English)
              </label>
              <input
                type="text"
                value={config.col4_title_en ?? ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, col4_title_en: e.target.value }))}
                placeholder="Contact & Support"
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                সাপোর্ট হেল্পলাইন ফোন নম্বর (Phone)
              </label>
              <input
                type="text"
                value={config.helpline_phone}
                onChange={(e) => setConfig((prev) => ({ ...prev, helpline_phone: e.target.value }))}
                placeholder="01570263959"
                className="w-full px-3 py-2 rounded-xl text-xs font-mono font-bold border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                সাপোর্ট ইমেইল এড্রেস (Email)
              </label>
              <input
                type="email"
                value={config.support_email}
                onChange={(e) => setConfig((prev) => ({ ...prev, support_email: e.target.value }))}
                placeholder="support@porasuna.com"
                className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                হেডকোয়ার্টার / অফিস ঠিকানা (বাংলা)
              </label>
              <input
                type="text"
                value={config.office_address}
                onChange={(e) => setConfig((prev) => ({ ...prev, office_address: e.target.value }))}
                placeholder="মিরপুর ডিওএইচএস, ঢাকা-১২১৬"
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Office Address (English)
              </label>
              <input
                type="text"
                value={config.office_address_en ?? ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, office_address_en: e.target.value }))}
                placeholder="Mirpur DOHS, Dhaka-1216"
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                হেল্পলাইন খোলার সময় / কাজের ঘণ্টা (বাংলা)
              </label>
              <input
                type="text"
                value={config.helpline_hours}
                onChange={(e) => setConfig((prev) => ({ ...prev, helpline_hours: e.target.value }))}
                placeholder="সকাল ৯টা - রাত ১০টা (শনি-বৃহস্পতি)"
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Support Hours (English)
              </label>
              <input
                type="text"
                value={config.helpline_hours_en ?? ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, helpline_hours_en: e.target.value }))}
                placeholder="9 AM - 10 PM (Sat - Thu)"
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                হোয়াটসঅ্যাপ নম্বর (WhatsApp)
              </label>
              <input
                type="text"
                value={config.whatsapp_number}
                onChange={(e) => setConfig((prev) => ({ ...prev, whatsapp_number: e.target.value }))}
                placeholder="+880 1570-263959"
                className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Policy Links */}
          <div className="pt-3 border-t border-slate-100">
            <h3 className="text-xs font-bold text-slate-800 mb-3 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-blue-500" />
              <span>পলিসি ও নীতিমালার লিংকসমূহ</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <span className="text-[11px] font-bold text-slate-600 block">পলিসি লিংক ১</span>
                <input
                  type="text"
                  value={config.policy_link1_text}
                  onChange={(e) => setConfig((prev) => ({ ...prev, policy_link1_text: e.target.value }))}
                  placeholder="স্মার্ট ২-ডিভাইস পলিসি"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white border border-slate-200"
                />
                <input
                  type="text"
                  value={config.policy_link1_text_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, policy_link1_text_en: e.target.value }))}
                  placeholder="Smart 2-Device Policy (English)"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white border border-slate-200"
                />
                <input
                  type="text"
                  value={config.policy_link1_url}
                  onChange={(e) => setConfig((prev) => ({ ...prev, policy_link1_url: e.target.value }))}
                  placeholder="/devices"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white border border-slate-200"
                />
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <span className="text-[11px] font-bold text-slate-600 block">পলিসি লিংক ২</span>
                <input
                  type="text"
                  value={config.policy_link2_text}
                  onChange={(e) => setConfig((prev) => ({ ...prev, policy_link2_text: e.target.value }))}
                  placeholder="অর্ডার ও রিফান্ড নীতি"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white border border-slate-200"
                />
                <input
                  type="text"
                  value={config.policy_link2_text_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, policy_link2_text_en: e.target.value }))}
                  placeholder="Order & Refund Policy (English)"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white border border-slate-200"
                />
                <input
                  type="text"
                  value={config.policy_link2_url}
                  onChange={(e) => setConfig((prev) => ({ ...prev, policy_link2_url: e.target.value }))}
                  placeholder="/orders"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white border border-slate-200"
                />
              </div>
            </div>
          </div>

          {/* Social Links */}
          <div className="pt-3 border-t border-slate-100">
            <h3 className="text-xs font-bold text-slate-800 mb-3 flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5 text-purple-500" />
              <span>সোশ্যাল মিডিয়া পেজ লিংক</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ফেসবুক পেজ বা গ্রুপ URL</label>
                <input
                  type="text"
                  value={config.facebook_url}
                  onChange={(e) => setConfig((prev) => ({ ...prev, facebook_url: e.target.value }))}
                  placeholder="https://facebook.com/porasuna"
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ইউটিউব চ্যানেল URL</label>
                <input
                  type="text"
                  value={config.youtube_url}
                  onChange={(e) => setConfig((prev) => ({ ...prev, youtube_url: e.target.value }))}
                  placeholder="https://youtube.com/@porasuna"
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-slate-200"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: ব্র্যান্ড পরিচিতি ও মোবাইল অ্যাপ */}
      {activeTab === "brand" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#0b836c]" />
              <span>১ম কলাম: ব্র্যান্ড পরিচিতি ও মোবাইল অ্যাপ</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ফুটারের প্রথম কলামের ডেসক্রিপশন (বাংলা ও EN), গুগল প্লেস্টোর ও ক্লিন ওয়েব রিডার অপশন
            </p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ব্র্যান্ড নাম / সাইট শিরোনাম (বাংলা)
                </label>
                <input
                  type="text"
                  value={config.brand_title}
                  onChange={(e) => setConfig((prev) => ({ ...prev, brand_title: e.target.value }))}
                  placeholder="পড়াশুনা.com"
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Brand Title (English)
                </label>
                <input
                  type="text"
                  value={config.brand_title_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, brand_title_en: e.target.value }))}
                  placeholder="Porasuna.com"
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ব্র্যান্ড বিবরণ / পরিচিতি (বাংলা)
                </label>
                <textarea
                  rows={3}
                  value={config.brand_description}
                  onChange={(e) => setConfig((prev) => ({ ...prev, brand_description: e.target.value }))}
                  placeholder="বাংলাদেশের সর্ববৃহৎ ডিজিটাল ই-বুক মার্কেটপ্লেস ও ক্লিন DRM রিডার প্ল্যাটফর্ম..."
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Brand Description (English)
                </label>
                <textarea
                  rows={3}
                  value={config.brand_description_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, brand_description_en: e.target.value }))}
                  placeholder="Bangladesh's largest digital e-book marketplace and clean DRM reader platform..."
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  অ্যাপ সেকশন শিরোনাম (বাংলা)
                </label>
                <input
                  type="text"
                  value={config.app_title}
                  onChange={(e) => setConfig((prev) => ({ ...prev, app_title: e.target.value }))}
                  placeholder="মোবাইল অ্যাপ ও পিডব্লিউএ (PWA)"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  App Section Title (English)
                </label>
                <input
                  type="text"
                  value={config.app_title_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, app_title_en: e.target.value }))}
                  placeholder="Mobile App & PWA"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  গুগল প্লে স্টোর টেক্সট (বাংলা)
                </label>
                <input
                  type="text"
                  value={config.playstore_text}
                  onChange={(e) => setConfig((prev) => ({ ...prev, playstore_text: e.target.value }))}
                  placeholder="Google Play এ শীঘ্রই আসছে"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Google Play Text (English)
                </label>
                <input
                  type="text"
                  value={config.playstore_text_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, playstore_text_en: e.target.value }))}
                  placeholder="Coming soon on Google Play"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ওয়েব রিডার বাটন টেক্সট (বাংলা)
                </label>
                <input
                  type="text"
                  value={config.web_reader_text}
                  onChange={(e) => setConfig((prev) => ({ ...prev, web_reader_text: e.target.value }))}
                  placeholder="ক্লিন ওয়েব রিডার"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Web Reader Button Text (English)
                </label>
                <input
                  type="text"
                  value={config.web_reader_text_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, web_reader_text_en: e.target.value }))}
                  placeholder="Clean Web Reader"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ওয়েব রিডার URL (Web Reader Link)
                </label>
                <input
                  type="text"
                  value={config.web_reader_url}
                  onChange={(e) => setConfig((prev) => ({ ...prev, web_reader_url: e.target.value }))}
                  placeholder="/reader"
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-slate-200"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tabs 3 & 4: শ্রেণি/একাডেমি কলাম ও বই ক্যাটাগরি কলাম */}
      {(activeTab === "col2" || activeTab === "col3") && (() => {
        const isCol2 = activeTab === "col2";
        const linksKey: "col2_links" | "col3_links" = isCol2 ? "col2_links" : "col3_links";
        const titleKey: "col2_title" | "col3_title" = isCol2 ? "col2_title" : "col3_title";
        const titleEnKey: "col2_title_en" | "col3_title_en" = isCol2 ? "col2_title_en" : "col3_title_en";
        const links = config[linksKey] || [];
        const existingUrls = new Set(links.map((l) => (l.url || "").trim().toLowerCase()));

        return (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
                  {isCol2 ? (
                    <Layers className="w-4 h-4 text-[#0b836c]" />
                  ) : (
                    <FileText className="w-4 h-4 text-[#0b836c]" />
                  )}
                  <span>
                    {isCol2
                      ? "২য় কলাম: শ্রেণি ও একাডেমি লিংকসমূহ"
                      : "৩য় কলাম: বই ক্যাটাগরি লিংকসমূহ"}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isCol2
                    ? "ফুটারের দ্বিতীয় কলামের শিরোনাম (বাংলা ও EN) ও নেভিগেশন লিংকসমূহ"
                    : "ফুটারের তৃতীয় কলামের শিরোনাম (বাংলা ও EN) ও বিষয়ভিত্তিক ক্যাটাগরি লিংকসমূহ"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAddColLink(linksKey)}
                className="flex items-center justify-center gap-1 text-xs font-bold px-3 py-2 rounded-xl bg-emerald-50 text-[#0b836c] hover:bg-emerald-100 transition cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>নতুন লিংক যোগ করুন</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  কলাম শিরোনাম (বাংলা)
                </label>
                <input
                  type="text"
                  value={config[titleKey]}
                  onChange={(e) => setConfig((prev) => ({ ...prev, [titleKey]: e.target.value }))}
                  placeholder={isCol2 ? "শ্রেণি ও একাডেমি" : "বই ক্যাটাগরি"}
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Column Title (English)
                </label>
                <input
                  type="text"
                  value={config[titleEnKey] ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, [titleEnKey]: e.target.value }))}
                  placeholder={isCol2 ? "Classes & Academics" : "Book Categories"}
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200"
                />
              </div>
            </div>

            {/* Category & Page Auto-Picker */}
            <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black text-emerald-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>ক্যাটাগরি ও পেজ থেকে দ্রুত যোগ করুন (Auto-Picker)</span>
                </span>
                <span className="text-[11px] text-emerald-700 font-medium">
                  ক্লিক করলেই ১ ক্লিকে লিংক যোগ বা আপডেট হবে
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const catUrl = `/ebooks?category=${cat.slug}`;
                  const exists = existingUrls.has(catUrl.toLowerCase());
                  const translatedEn = tc(cat.name) !== cat.name ? tc(cat.name) : "";
                  return (
                    <button
                      key={cat.id || cat.slug}
                      type="button"
                      onClick={() =>
                        addPickedLink(linksKey, {
                          title: cat.name,
                          title_en: translatedEn,
                          url: catUrl,
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                        exists
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:text-emerald-700"
                      }`}
                    >
                      {exists ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      <span>{cat.name}</span>
                    </button>
                  );
                })}
                {QUICK_SITE_PAGES.map((pg) => {
                  const exists = existingUrls.has(pg.url.toLowerCase());
                  return (
                    <button
                      key={pg.url}
                      type="button"
                      onClick={() => addPickedLink(linksKey, pg)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                        exists
                          ? "bg-slate-800 text-white border-slate-800"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400"
                      }`}
                    >
                      {exists ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      <span>{pg.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              {links.map((link, idx) => (
                <div
                  key={link.id || idx}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50/50"
                >
                  <div className="flex items-center justify-between sm:justify-start gap-2">
                    <span className="text-xs font-mono font-bold text-slate-400 w-7 shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1 sm:hidden">
                      <button
                        type="button"
                        onClick={() => moveLink(linksKey, idx, "up")}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-blue-600 disabled:opacity-30 transition cursor-pointer"
                        title="উপরে"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLink(linksKey, idx, "down")}
                        disabled={idx === links.length - 1}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-blue-600 disabled:opacity-30 transition cursor-pointer"
                        title="নিচে"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveColLink(linksKey, idx)}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                        title="মুছে ফেলুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 min-w-0">
                    <input
                      type="text"
                      value={link.title}
                      onChange={(e) => handleColLinkChange(linksKey, idx, "title", e.target.value)}
                      placeholder="লিংকের নাম (বাংলা)"
                      className="w-full px-3 py-2 sm:py-1.5 rounded-lg text-xs bg-white border border-slate-200 font-semibold"
                    />
                    <input
                      type="text"
                      value={link.title_en ?? ""}
                      onChange={(e) => handleColLinkChange(linksKey, idx, "title_en", e.target.value)}
                      placeholder="Link Title (English)"
                      className="w-full px-3 py-2 sm:py-1.5 rounded-lg text-xs bg-white border border-slate-200 font-medium text-slate-700"
                    />
                    <input
                      type="text"
                      value={link.url}
                      onChange={(e) => handleColLinkChange(linksKey, idx, "url", e.target.value)}
                      placeholder={isCol2 ? "/ebooks?category=class-6-12" : "/ebooks?category=science"}
                      className="w-full px-3 py-2 sm:py-1.5 rounded-lg text-xs font-mono bg-white border border-slate-200 text-slate-600"
                    />
                  </div>

                  <div className="hidden sm:flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveLink(linksKey, idx, "up")}
                      disabled={idx === 0}
                      className="p-1.5 rounded text-slate-400 hover:text-blue-500 disabled:opacity-25 transition cursor-pointer"
                      title="উপরে"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLink(linksKey, idx, "down")}
                      disabled={idx === links.length - 1}
                      className="p-1.5 rounded text-slate-400 hover:text-blue-500 disabled:opacity-25 transition cursor-pointer"
                      title="নিচে"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveColLink(linksKey, idx)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Tab 5: কপিরাইট ও ট্রাস্ট ব্যাজ */}
      {activeTab === "bottom" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0b836c]" />
              <span>ফুটার বটম বার: কপিরাইট ও ট্রাস্ট ব্যাজ</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              সর্বনিচের কালো বারে প্রদর্শিত কপিরাইট স্টেটমেন্ট এবং সিকিউরিটি ব্যাজসমূহ (বাংলা ও English)
            </p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  কপিরাইট টেক্সট (বাংলা)
                </label>
                <input
                  type="text"
                  value={config.copyright_text}
                  onChange={(e) => setConfig((prev) => ({ ...prev, copyright_text: e.target.value }))}
                  placeholder="© ২০২৬ পড়াশুনা.com — সর্বস্বত্ব সংরক্ষিত।"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Copyright Text (English)
                </label>
                <input
                  type="text"
                  value={config.copyright_text_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, copyright_text_en: e.target.value }))}
                  placeholder="© 2026 Porasuna.com — All rights reserved."
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="space-y-2 p-3 rounded-xl border border-slate-200 bg-slate-50/40">
                <label className="block text-xs font-bold text-slate-700">ট্রাস্ট ব্যাজ ১</label>
                <input
                  type="text"
                  value={config.badge1_text}
                  onChange={(e) => setConfig((prev) => ({ ...prev, badge1_text: e.target.value }))}
                  placeholder="ক্লিন DRM ওয়াটারমার্ক-মুক্ত রিডার ইঞ্জিন"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-slate-200"
                />
                <input
                  type="text"
                  value={config.badge1_text_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, badge1_text_en: e.target.value }))}
                  placeholder="Clean Watermark-Free DRM Reader"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-slate-200"
                />
              </div>

              <div className="space-y-2 p-3 rounded-xl border border-slate-200 bg-slate-50/40">
                <label className="block text-xs font-bold text-slate-700">ট্রাস্ট ব্যাজ ২</label>
                <input
                  type="text"
                  value={config.badge2_text}
                  onChange={(e) => setConfig((prev) => ({ ...prev, badge2_text: e.target.value }))}
                  placeholder="bKash গেটওয়ে ভেরিফাইড"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-slate-200"
                />
                <input
                  type="text"
                  value={config.badge2_text_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, badge2_text_en: e.target.value }))}
                  placeholder="bKash Gateway Verified"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-slate-200"
                />
              </div>

              <div className="space-y-2 p-3 rounded-xl border border-slate-200 bg-slate-50/40">
                <label className="block text-xs font-bold text-slate-700">ট্রাস্ট ব্যাজ ৩</label>
                <input
                  type="text"
                  value={config.badge3_text}
                  onChange={(e) => setConfig((prev) => ({ ...prev, badge3_text: e.target.value }))}
                  placeholder="স্মার্ট ২-ডিভাইস সিঙ্ক"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-slate-200"
                />
                <input
                  type="text"
                  value={config.badge3_text_en ?? ""}
                  onChange={(e) => setConfig((prev) => ({ ...prev, badge3_text_en: e.target.value }))}
                  placeholder="Smart 2-Device Sync"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white border border-slate-200"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: পরিবর্তন ইতিহাস ও রোলব্যাক */}
      {activeTab === "history" && (
        <CmsHistoryPanel logs={historyLogs} onRestore={restoreSnapshot} />
      )}

      {/* Live 1:1 Storefront Footer Preview (Desktop <-> Mobile 390px + BN/EN) */}
      <CmsViewportPreview
        title="লাইভ ফুটার প্রিভিউ (১:১ স্টোরফ্রন্ট)"
        subtitle="সেভ করার আগেই ডেস্কটপ ও ৩৯০px মোবাইলে বাংলা ও ইংরেজি ফুটার দেখে নিন"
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
        <FooterView
          footerConfig={config}
          language={previewLang}
          disableNavigation
          tc={tc}
          t={(k) => {
            const enFallback: Record<string, string> = {
              brand_title: "Porasuna",
              footer_desc: config.brand_description_en || config.brand_description,
              footer_app_title: config.app_title_en || config.app_title,
              footer_playstore: config.playstore_text_en || config.playstore_text,
              footer_web_reader: config.web_reader_text_en || config.web_reader_text,
              footer_col_academic: config.col2_title_en || config.col2_title,
              footer_col_categories: config.col3_title_en || config.col3_title,
              footer_col_contact: config.col4_title_en || config.col4_title,
              footer_address: config.office_address_en || config.office_address,
              footer_policy_device: config.policy_link1_text_en || config.policy_link1_text,
              footer_policy_refund: config.policy_link2_text_en || config.policy_link2_text,
              footer_copyright: config.copyright_text_en || config.copyright_text,
              footer_tag_drm: config.badge1_text_en || config.badge1_text,
              footer_tag_bkash: config.badge2_text_en || config.badge2_text,
              footer_tag_sync: config.badge3_text_en || config.badge3_text,
            };
            return previewLang === "en" ? enFallback[k] || k : k;
          }}
        />
      </CmsViewportPreview>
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
