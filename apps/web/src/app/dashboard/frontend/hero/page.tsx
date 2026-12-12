"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Layers,
  ChevronRight,
  Plus,
  Trash2,
  CheckCircle2,
  Sparkles,
  Save,
  ExternalLink,
  Clock,
  Palette,
  LayoutGrid,
  ArrowUp,
  ArrowDown,
  Copy,
  Eye,
  Smartphone,
  Monitor,
  RotateCcw,
  History,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Wand2,
  Globe,
  MousePointerClick,
  ArrowRight,
  BookMarked,
  BookOpen,
  X,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notifyPlatformSettingsUpdated } from "@/lib/platform-settings-context";
import {
  SlideItem,
  GradeCardItem,
  HeroCtaConfig,
  SlideBadgeIconKey,
  GradeCardIconKey,
  SLIDE_ICON_MAP,
  GRADE_CARD_ICON_MAP,
  BADGE_STYLE_PRESETS,
  SLIDE_GRADIENT_PRESETS,
  CARD_THEME_PRESETS,
  DEFAULT_PRIMARY_CTA,
  DEFAULT_SECONDARY_CTA,
  buildRadialGradientFromHex,
  inferGradeCardDefaults,
  inferSlideIconKey,
} from "@/lib/hero-cms";

type EditorTab = "all" | "text" | "slides" | "cards" | "preview" | "history";

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
}

interface HistorySnapshot {
  id: string;
  action: string;
  actor_name: string;
  actor_email?: string | null;
  created_at: string;
  previous_value?: any;
  new_value?: any;
}

interface HeroSnapshotState {
  heroTitle: string;
  heroSubtitle: string;
  heroTitleEn: string;
  heroSubtitleEn: string;
  autoplaySeconds: number;
  primaryCta: HeroCtaConfig;
  secondaryCta: HeroCtaConfig;
  slides: SlideItem[];
  gradeCards: GradeCardItem[];
}

const DEFAULT_SNAPSHOT: HeroSnapshotState = {
  heroTitle: "পড়া হোক আনন্দে!",
  heroSubtitle: "অনলাইনে একাডেমিক ও ভর্তি প্রস্তুতির সবচেয়ে নির্ভরযোগ্য ডিজিটাল বইয়ের লাইব্রেরি",
  heroTitleEn: "Make Learning Joyful!",
  heroSubtitleEn: "The most trusted digital library for academic and admission preparation online",
  autoplaySeconds: 5,
  primaryCta: DEFAULT_PRIMARY_CTA,
  secondaryCta: DEFAULT_SECONDARY_CTA,
  slides: SLIDE_GRADIENT_PRESETS.slice(0, 3).map((p, idx) => ({
    id: p.id,
    name: p.label,
    badge_text:
      idx === 0
        ? "🔥 ট্রেন্ডিং লাইব্রেরি"
        : idx === 1
        ? "✨ সেরা রিসোর্স কালেকশন"
        : "⚡ ডিজিটাল রিডার অভিজ্ঞতা",
    is_active: true,
    bg_color: p.bg_color,
    radial_gradient: p.radial_gradient,
    badge_border: p.badge_border,
    badge_icon: p.badge_icon,
  })),
  gradeCards: [
    {
      id: "medical-27",
      title: "মেডিকেল ভর্তি",
      sub: "ভর্তি প্রস্তুতি ২৭",
      is_active: true,
      circle_center_text: "MED",
      query: "medical-admission",
      icon_key: "stethoscope",
      circle_bg: CARD_THEME_PRESETS[0].circle_bg,
      badge_class: CARD_THEME_PRESETS[0].badge_class,
    },
    {
      id: "varsity-27",
      title: "বিশ্ববিদ্যালয় ভর্তি",
      sub: "ভর্তি প্রস্তুতি ২৭",
      is_active: true,
      circle_center_text: "VARSITY",
      query: "varsity-admission",
      icon_key: "landmark",
      circle_bg: CARD_THEME_PRESETS[1].circle_bg,
      badge_class: CARD_THEME_PRESETS[1].badge_class,
    },
    {
      id: "hsc-28",
      title: "HSC ২৮",
      sub: "HSC ২৮ প্রস্তুতি",
      is_active: true,
      circle_center_text: "HSC",
      query: "hsc-28",
      icon_key: "graduation",
      circle_bg: CARD_THEME_PRESETS[2].circle_bg,
      badge_class: CARD_THEME_PRESETS[2].badge_class,
    },
    {
      id: "ssc-27",
      title: "দশম শ্রেণি",
      sub: "SSC ২৭ প্রস্তুতি",
      is_active: true,
      circle_center_text: "দশম",
      query: "class-10",
      icon_key: "file",
      circle_bg: CARD_THEME_PRESETS[3].circle_bg,
      badge_class: CARD_THEME_PRESETS[3].badge_class,
    },
  ],
};

function moveArrayItem<T>(arr: T[], fromIndex: number, toIndex: number): T[] {
  if (toIndex < 0 || toIndex >= arr.length) return arr;
  const copy = [...arr];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export default function HeroSliderManagementPage() {
  const [heroTitle, setHeroTitle] = useState(DEFAULT_SNAPSHOT.heroTitle);
  const [heroSubtitle, setHeroSubtitle] = useState(DEFAULT_SNAPSHOT.heroSubtitle);
  const [heroTitleEn, setHeroTitleEn] = useState(DEFAULT_SNAPSHOT.heroTitleEn);
  const [heroSubtitleEn, setHeroSubtitleEn] = useState(DEFAULT_SNAPSHOT.heroSubtitleEn);
  const [autoplaySeconds, setAutoplaySeconds] = useState(DEFAULT_SNAPSHOT.autoplaySeconds);
  const [primaryCta, setPrimaryCta] = useState<HeroCtaConfig>(DEFAULT_PRIMARY_CTA);
  const [secondaryCta, setSecondaryCta] = useState<HeroCtaConfig>(DEFAULT_SECONDARY_CTA);
  const [slides, setSlides] = useState<SlideItem[]>([]);
  const [gradeCards, setGradeCards] = useState<GradeCardItem[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [historyLogs, setHistoryLogs] = useState<HistorySnapshot[]>([]);

  const [savedSignature, setSavedSignature] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  // Mobile-friendly view & accordion state
  const [activeTab, setActiveTab] = useState<EditorTab>("all");
  const [expandedSlides, setExpandedSlides] = useState<Record<string, boolean>>({});
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [glowColors, setGlowColors] = useState<Record<string, string>>({});
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const showToast = useCallback((msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3800);
  }, []);

  const buildSnapshotPayload = useCallback(
    () => ({
      autoplay_seconds: Math.max(1, Math.min(60, Number(autoplaySeconds) || 5)),
      hero_title: heroTitle.trim(),
      hero_subtitle: heroSubtitle.trim(),
      hero_title_en: heroTitleEn.trim(),
      hero_subtitle_en: heroSubtitleEn.trim(),
      primary_cta: primaryCta,
      secondary_cta: secondaryCta,
      slides,
      grade_cards: gradeCards,
    }),
    [
      autoplaySeconds,
      heroTitle,
      heroSubtitle,
      heroTitleEn,
      heroSubtitleEn,
      primaryCta,
      secondaryCta,
      slides,
      gradeCards,
    ]
  );

  const currentSignature = useMemo(() => JSON.stringify(buildSnapshotPayload()), [buildSnapshotPayload]);
  const isDirty = Boolean(savedSignature) && currentSignature !== savedSignature;

  const applyConfigToState = useCallback((conf: any, markClean = false) => {
    const nextTitle = conf?.hero_title || DEFAULT_SNAPSHOT.heroTitle;
    const nextSub = conf?.hero_subtitle || DEFAULT_SNAPSHOT.heroSubtitle;
    const nextTitleEn = conf?.hero_title_en || DEFAULT_SNAPSHOT.heroTitleEn;
    const nextSubEn = conf?.hero_subtitle_en || DEFAULT_SNAPSHOT.heroSubtitleEn;
    const parsedSec = Number(conf?.autoplay_seconds);
    const nextSec = !isNaN(parsedSec) && parsedSec >= 1 ? Math.min(60, parsedSec) : 5;
    const nextPrimary: HeroCtaConfig = { ...DEFAULT_PRIMARY_CTA, ...(conf?.primary_cta || {}) };
    const nextSecondary: HeroCtaConfig = { ...DEFAULT_SECONDARY_CTA, ...(conf?.secondary_cta || {}) };
    const rawSlides: SlideItem[] = Array.isArray(conf?.slides) ? conf.slides : DEFAULT_SNAPSHOT.slides;
    const nextSlides: SlideItem[] = rawSlides.map((s, idx) => ({
      ...s,
      badge_icon: inferSlideIconKey(s, idx),
    }));
    const rawCards: GradeCardItem[] = Array.isArray(conf?.grade_cards)
      ? conf.grade_cards
      : DEFAULT_SNAPSHOT.gradeCards;
    const nextCards: GradeCardItem[] = rawCards.map((c, idx) => {
      const inferred = inferGradeCardDefaults(c, idx);
      return {
        ...c,
        icon_key: inferred.icon_key,
        circle_bg: inferred.circle_bg,
        badge_class: inferred.badge_class,
      };
    });

    setHeroTitle(nextTitle);
    setHeroSubtitle(nextSub);
    setHeroTitleEn(nextTitleEn);
    setHeroSubtitleEn(nextSubEn);
    setAutoplaySeconds(nextSec);
    setPrimaryCta(nextPrimary);
    setSecondaryCta(nextSecondary);
    setSlides(nextSlides);
    setGradeCards(nextCards);

    // Open the first slide by default on mobile so user immediately sees controls
    if (nextSlides.length > 0) {
      setExpandedSlides({ [nextSlides[0].id]: true });
    }

    if (markClean) {
      setSavedSignature(
        JSON.stringify({
          autoplay_seconds: nextSec,
          hero_title: nextTitle.trim(),
          hero_subtitle: nextSub.trim(),
          hero_title_en: nextTitleEn.trim(),
          hero_subtitle_en: nextSubEn.trim(),
          primary_cta: nextPrimary,
          secondary_cta: nextSecondary,
          slides: nextSlides,
          grade_cards: nextCards,
        })
      );
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const res: any = await apiClient.get("/admin/platform-settings/frontend_hero_slides/history", {
        cache: "no-store",
      });
      if (res?.success && Array.isArray(res.data)) {
        setHistoryLogs(res.data);
      }
    } catch {}
  }, []);

  const loadHeroConfig = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, catRes]: [any, any] = await Promise.all([
        apiClient.get("/public/settings", { cache: "no-store" }),
        apiClient.get("/categories", { cache: "no-store" }).catch(() => null),
      ]);

      if (settingsRes?.success && settingsRes?.data?.frontend_hero_slides) {
        applyConfigToState(settingsRes.data.frontend_hero_slides, true);
      } else {
        applyConfigToState({}, true);
      }

      const rawCats = Array.isArray(catRes?.data)
        ? catRes.data
        : Array.isArray(catRes)
        ? catRes
        : [];
      setCategories(rawCats);
      loadHistory();
    } catch (err) {
      console.warn("Could not load hero config:", err);
      showToast("হিরো কনফিগারেশন লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, [applyConfigToState, loadHistory, showToast]);

  useEffect(() => {
    loadHeroConfig();
  }, [loadHeroConfig]);

  // Autoplay live mini-preview
  const activePreviewSlides = useMemo(() => slides.filter((s) => s.is_active), [slides]);
  useEffect(() => {
    if (activePreviewSlides.length <= 1) {
      setPreviewSlideIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setPreviewSlideIdx((prev) => (prev + 1) % activePreviewSlides.length);
    }, Math.max(1, autoplaySeconds) * 1000);
    return () => clearInterval(timer);
  }, [activePreviewSlides.length, autoplaySeconds]);

  const handleSave = async () => {
    if (!heroTitle.trim()) {
      showToast("হিরো সেকশনের প্রধান শিরোনাম খালি রাখা যাবে না।", "error");
      return;
    }
    const invalidSlideIdx = slides.findIndex((s) => !s.name.trim());
    if (invalidSlideIdx >= 0) {
      showToast(`স্লাইড #${invalidSlideIdx + 1}-এর নাম লিখুন।`, "error");
      return;
    }

    setSaving(true);
    try {
      const payload = buildSnapshotPayload();
      const res: any = await apiClient.post("/admin/platform-settings", {
        id: "frontend_hero_slides",
        value: payload,
        description: "হিরো ব্যানার ও স্লাইডার কনফিগারেশন",
        is_public: true,
      });

      if (res?.success) {
        setSavedSignature(JSON.stringify(payload));
        notifyPlatformSettingsUpdated();
        showToast("✅ হিরো স্লাইডার কনফিগারেশন সফলভাবে সেভ ও অডিট-লগ করা হয়েছে!");
        loadHistory();
      } else {
        showToast(res?.error?.message || "সেভ ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "সার্ভার এরর হয়েছে।", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleResetToDefaults = () => {
    setConfirmModal({
      title: "ডিফল্ট কনফিগারেশনে ফিরবেন?",
      message:
        "এডিটরের বর্তমান লেখা ও কার্ডগুলো ডিফল্ট ডিজাইনে রিসেট হবে। 'পরিবর্তন সংরক্ষণ করুন' বাটনে ক্লিক করার আগ পর্যন্ত লাইভ ওয়েবসাইটে বদলাবে না।",
      onConfirm: () => {
        applyConfigToState(
          {
            hero_title: DEFAULT_SNAPSHOT.heroTitle,
            hero_subtitle: DEFAULT_SNAPSHOT.heroSubtitle,
            hero_title_en: DEFAULT_SNAPSHOT.heroTitleEn,
            hero_subtitle_en: DEFAULT_SNAPSHOT.heroSubtitleEn,
            autoplay_seconds: DEFAULT_SNAPSHOT.autoplaySeconds,
            primary_cta: DEFAULT_PRIMARY_CTA,
            secondary_cta: DEFAULT_SECONDARY_CTA,
            slides: DEFAULT_SNAPSHOT.slides,
            grade_cards: DEFAULT_SNAPSHOT.gradeCards,
          },
          false
        );
        setConfirmModal(null);
        showToast("ডিফল্ট টেমপ্লেট লোড করা হয়েছে। সেভ করতে 'সংরক্ষণ করুন' চাপুন।");
      },
    });
  };

  // Slide helpers
  const toggleSlideExpand = (id: string) => {
    setExpandedSlides((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSlideActive = (index: number) => {
    setSlides((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, is_active: !s.is_active } : s))
    );
  };

  const handleAddSlide = () => {
    const preset = SLIDE_GRADIENT_PRESETS[slides.length % SLIDE_GRADIENT_PRESETS.length];
    const newId = `slide-${Date.now()}`;
    const newSlide: SlideItem = {
      id: newId,
      name: `নতুন স্লাইড ${slides.length + 1}`,
      badge_text: "⚡ বিশেষ সংস্করণ",
      is_active: true,
      bg_color: preset.bg_color,
      radial_gradient: preset.radial_gradient,
      badge_border: preset.badge_border,
      badge_icon: preset.badge_icon,
    };
    setSlides((prev) => [...prev, newSlide]);
    setExpandedSlides((prev) => ({ ...prev, [newId]: true }));
  };

  const handleDuplicateSlide = (index: number) => {
    const src = slides[index];
    const copyId = `slide-${Date.now()}`;
    const copy: SlideItem = {
      ...src,
      id: copyId,
      name: `${src.name} (কপি)`,
    };
    setSlides((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
    setExpandedSlides((prev) => ({ ...prev, [copyId]: true }));
  };

  const handleDeleteSlide = (index: number) => {
    if (slides.length <= 1) {
      showToast("কমপক্ষে ১টি স্লাইড রাখতে হবে। চাইলে স্লাইডটি 'বন্ধ (Off)' করতে পারেন।", "error");
      return;
    }
    setConfirmModal({
      title: "স্লাইড মুছে ফেলবেন?",
      message: `আপনি কি "${slides[index].name}" স্লাইডটি স্থায়ীভাবে তালিকা থেকে সরাতে চান?`,
      onConfirm: () => {
        setSlides((prev) => prev.filter((_, idx) => idx !== index));
        setConfirmModal(null);
      },
    });
  };

  const updateSlideProp = (index: number, key: keyof SlideItem, val: any) => {
    setSlides((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, [key]: val } : s))
    );
  };

  const applySlidePreset = (index: number, presetId: string) => {
    const preset = SLIDE_GRADIENT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSlides((prev) =>
      prev.map((s, idx) =>
        idx === index
          ? {
              ...s,
              bg_color: preset.bg_color,
              radial_gradient: preset.radial_gradient,
              badge_border: preset.badge_border,
              badge_icon: preset.badge_icon,
            }
          : s
      )
    );
    setGlowColors((prev) => ({ ...prev, [slides[index].id]: preset.glow_color }));
  };

  // Grade card helpers
  const toggleCardExpand = (id: string) => {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleGradeCard = (index: number) => {
    setGradeCards((prev) =>
      prev.map((c, idx) => (idx === index ? { ...c, is_active: !c.is_active } : c))
    );
  };

  const handleAddGradeCard = () => {
    const themePreset = CARD_THEME_PRESETS[gradeCards.length % CARD_THEME_PRESETS.length];
    const newId = `card-${Date.now()}`;
    const newCard: GradeCardItem = {
      id: newId,
      title: `নতুন ক্যাটাগরি ${gradeCards.length + 1}`,
      sub: "বিশেষ প্রস্তুতি",
      is_active: true,
      circle_center_text: "নতুন",
      query: categories[0]?.slug || `category-${gradeCards.length + 1}`,
      icon_key: "book",
      circle_bg: themePreset.circle_bg,
      badge_class: themePreset.badge_class,
    };
    setGradeCards((prev) => [...prev, newCard]);
    setExpandedCards((prev) => ({ ...prev, [newId]: true }));
  };

  const handleDeleteGradeCard = (index: number) => {
    setConfirmModal({
      title: "ক্যাটাগরি কার্ড মুছে ফেলবেন?",
      message: `"${gradeCards[index].title}" কার্ডটি তালিকা থেকে মুছে যাবে।`,
      onConfirm: () => {
        setGradeCards((prev) => prev.filter((_, idx) => idx !== index));
        setConfirmModal(null);
      },
    });
  };

  const updateGradeCardProp = (index: number, key: keyof GradeCardItem, val: any) => {
    setGradeCards((prev) =>
      prev.map((c, idx) => (idx === index ? { ...c, [key]: val } : c))
    );
  };

  const applyCardThemePreset = (index: number, presetId: string) => {
    const p = CARD_THEME_PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    setGradeCards((prev) =>
      prev.map((c, idx) =>
        idx === index ? { ...c, circle_bg: p.circle_bg, badge_class: p.badge_class } : c
      )
    );
  };

  const activeSlideCount = slides.filter((s) => s.is_active).length;
  const activeCardCount = gradeCards.filter((c) => c.is_active).length;
  const currentPreviewSlide = activePreviewSlides[previewSlideIdx] || activePreviewSlides[0] || null;
  const currentPreviewIcon = currentPreviewSlide?.badge_icon
    ? SLIDE_ICON_MAP[currentPreviewSlide.badge_icon] || Sparkles
    : Sparkles;

  const showSection = (tab: EditorTab) => activeTab === "all" || activeTab === tab;

  return (
    <div className="space-y-5 pb-24 lg:pb-8">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:right-6 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 border text-xs font-bold animate-in fade-in slide-in-from-bottom-2 duration-200 ${
            toast.type === "error"
              ? "bg-rose-950 text-rose-100 border-rose-700"
              : "bg-slate-900 text-white border-emerald-500/40"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="flex-1">{toast.msg}</span>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Custom In-App Confirmation Modal (replaces native browser alert/confirm) */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-100 text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">{confirmModal.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{confirmModal.message}</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setConfirmModal(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                নিশ্চিত করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header & Breadcrumb */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mb-1.5">
            <Link href="/dashboard" className="hover:text-slate-800 transition">
              ড্যাশবোর্ড
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <Link href="/dashboard/frontend" className="hover:text-slate-800 transition">
              ফ্রন্টএন্ড ডায়নামাইজেশন
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="font-bold text-emerald-600">হিরো ব্যানার ও স্লাইডার</span>
          </div>
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                  হিরো ব্যানার ও স্লাইডার ম্যানেজার
                </h1>
                {isDirty && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                    অসংরক্ষিত পরিবর্তন
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                হোমপেজের ব্যাকগ্রাউন্ড স্লাইডার, গ্রেডিয়েন্ট থিম, দ্বিভাষিক টেক্সট এবং ক্যাটাগরি কার্ড নিয়ন্ত্রণ করুন
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleResetToDefaults}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-semibold text-xs transition cursor-pointer min-h-[38px]"
            title="ডিফল্ট কনফিগারেশন লোড করুন"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">ডিফল্ট</span>
          </button>
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition min-h-[38px]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>লাইভ সাইট</span>
          </Link>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-sm disabled:opacity-50 cursor-pointer min-h-[38px]"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "সেভ হচ্ছে..." : "পরিবর্তন সংরক্ষণ করুন"}</span>
          </button>
        </div>
      </div>

      {/* Quick Summary KPI Strip & Mobile-First Section Tabs */}
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-slate-500 block">সক্রিয় স্লাইড</span>
              <span className="text-base font-black text-slate-900">
                {activeSlideCount} / {slides.length}
              </span>
            </div>
            <Palette className="w-5 h-5 text-rose-500" />
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-slate-500 block">ক্যাটাগরি কার্ড</span>
              <span className="text-base font-black text-slate-900">
                {activeCardCount} / {gradeCards.length}
              </span>
            </div>
            <LayoutGrid className="w-5 h-5 text-indigo-500" />
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-slate-500 block">স্লাইড টাইমার</span>
              <span className="text-base font-black text-slate-900">{autoplaySeconds} সেকেন্ড</span>
            </div>
            <Clock className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-slate-500 block">পরিবর্তন হিস্ট্রি</span>
              <span className="text-base font-black text-slate-900">{historyLogs.length} টি লগ</span>
            </div>
            <History className="w-5 h-5 text-amber-500" />
          </div>
        </div>

        {/* Scrollable Pill Navigation Tabs (Great on Mobile + Desktop) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {[
            { id: "all" as EditorTab, label: "সব সেকশন", icon: Layers },
            { id: "preview" as EditorTab, label: "লাইভ প্রিভিউ", icon: Eye },
            { id: "text" as EditorTab, label: "টেক্সট ও বাটন", icon: Sparkles },
            { id: "slides" as EditorTab, label: `স্লাইডার (${slides.length})`, icon: Palette },
            { id: "cards" as EditorTab, label: `কার্ডস (${gradeCards.length})`, icon: LayoutGrid },
            { id: "history" as EditorTab, label: "ইতিহাস", icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                  active
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading ? (
        <div className="space-y-4">
          <div className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="h-60 rounded-2xl bg-slate-200/70 animate-pulse" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* 0. LIVE INTERACTIVE MINI HERO PREVIEW */}
          {showSection("preview") && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
                    <Eye className="w-4 h-4 text-emerald-600" />
                    <span>লাইভ হোমপেজ হিরো প্রিভিউ</span>
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    সেভ করার আগেই ডেস্কটপ ও মোবাইলে হিরো ব্যানার কেমন দেখাবে তা পরীক্ষা করুন
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    onClick={() => setPreviewDevice("desktop")}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      previewDevice === "desktop"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>ডেস্কটপ</span>
                  </button>
                  <button
                    onClick={() => setPreviewDevice("mobile")}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      previewDevice === "mobile"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>মোবাইল</span>
                  </button>
                </div>
              </div>

              <div className="flex justify-center bg-slate-100/80 rounded-xl p-2 sm:p-4 border border-slate-200/70">
                <div
                  className={`relative overflow-hidden rounded-2xl border border-slate-800 text-center transition-all duration-500 w-full ${
                    previewDevice === "mobile" ? "max-w-[360px] py-8 px-4" : "py-10 px-6"
                  }`}
                  style={{
                    backgroundColor: currentPreviewSlide?.bg_color || "#07080D",
                  }}
                >
                  {currentPreviewSlide?.radial_gradient && (
                    <div
                      className="absolute inset-0 pointer-events-none transition-all duration-700"
                      style={{ background: currentPreviewSlide.radial_gradient }}
                    />
                  )}
                  <div className="relative z-10 space-y-4">
                    {currentPreviewSlide ? (
                      <div
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold backdrop-blur-sm ${
                          currentPreviewSlide.badge_border || "border-emerald-800/40 bg-emerald-950/50 text-emerald-300"
                        }`}
                      >
                        {React.createElement(currentPreviewIcon, { className: "w-3.5 h-3.5" })}
                        <span>{currentPreviewSlide.badge_text || "ডিজিটাল ই-বুক"}</span>
                      </div>
                    ) : (
                      <div className="inline-block px-3 py-1 rounded-full bg-slate-800/70 text-slate-300 text-[10px]">
                        সব স্লাইড বন্ধ — কেবল ডার্ক ব্যাকগ্রাউন্ড প্রদর্শিত হচ্ছে
                      </div>
                    )}

                    <div>
                      <h3
                        className={`font-black text-white tracking-tight ${
                          previewDevice === "mobile" ? "text-2xl" : "text-3xl sm:text-4xl"
                        }`}
                      >
                        {heroTitle || "পড়া হোক আনন্দে!"}
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed">
                        {heroSubtitle}
                      </p>
                    </div>

                    {/* Preview Grade Cards */}
                    {gradeCards.filter((c) => c.is_active).length > 0 && (
                      <div
                        className={`grid gap-2.5 max-w-3xl mx-auto pt-2 ${
                          previewDevice === "mobile"
                            ? "grid-cols-2"
                            : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
                        }`}
                      >
                        {gradeCards
                          .filter((c) => c.is_active)
                          .slice(0, previewDevice === "mobile" ? 4 : 6)
                          .map((card, i) => {
                            const IconComp =
                              (card.icon_key && GRADE_CARD_ICON_MAP[card.icon_key]) || BookOpen;
                            const themeFallback = CARD_THEME_PRESETS[i % CARD_THEME_PRESETS.length];
                            return (
                              <div
                                key={card.id}
                                className="rounded-xl bg-[#12141F]/85 border border-slate-800 p-2.5 flex flex-col items-center justify-between gap-2"
                              >
                                <div
                                  className={`w-11 h-11 rounded-xl bg-gradient-to-tr ${
                                    card.circle_bg || themeFallback.circle_bg
                                  } p-0.5 flex items-center justify-center`}
                                >
                                  <div className="w-full h-full rounded-[10px] bg-[#0E101A] flex flex-col items-center justify-center text-white">
                                    <IconComp className="w-4 h-4" />
                                    <span className="text-[8px] font-black leading-none mt-0.5">
                                      {card.circle_center_text || "বই"}
                                    </span>
                                  </div>
                                </div>
                                <div className="text-[11px] font-bold text-white truncate max-w-full">
                                  {card.title}
                                </div>
                                <span
                                  className={`w-full text-[9px] font-bold py-0.5 px-1.5 rounded-full truncate ${
                                    card.badge_class || themeFallback.badge_class
                                  }`}
                                >
                                  {card.sub}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    )}

                    {/* CTA Buttons Preview */}
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                      {primaryCta.is_visible && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0b836c] text-white font-bold px-4 py-1.5 text-xs">
                          <span>{primaryCta.text}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      )}
                      {secondaryCta.is_visible && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 text-slate-200 border border-slate-700 font-semibold px-3.5 py-1.5 text-xs">
                          <BookMarked className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{secondaryCta.text}</span>
                        </span>
                      )}
                    </div>

                    {/* Preview Slide Dots */}
                    {activePreviewSlides.length > 1 && (
                      <div className="flex items-center justify-center gap-1.5 pt-1">
                        {activePreviewSlides.map((s, idx) => (
                          <button
                            key={s.id}
                            onClick={() => setPreviewSlideIdx(idx)}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              idx === previewSlideIdx ? "w-6 bg-white" : "w-1.5 bg-white/40"
                            }`}
                            title={s.name}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 1. HERO TEXT, BILINGUAL COPY, TIMER & CTA BUTTONS */}
          {showSection("text") && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>হিরো টেক্সট (বাংলা ও ইংরেজি), টাইমার ও CTA বাটন</span>
                </h2>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      প্রধান শিরোনাম (বাংলা) *
                    </label>
                    <input
                      type="text"
                      value={heroTitle}
                      onChange={(e) => setHeroTitle(e.target.value)}
                      placeholder="পড়া হোক আনন্দে!"
                      className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      <span>Hero Title (English)</span>
                    </label>
                    <input
                      type="text"
                      value={heroTitleEn}
                      onChange={(e) => setHeroTitleEn(e.target.value)}
                      placeholder="Make Learning Joyful!"
                      className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none min-h-[40px]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      সাবটাইটেল / বিবরণ (বাংলা)
                    </label>
                    <textarea
                      rows={2}
                      value={heroSubtitle}
                      onChange={(e) => setHeroSubtitle(e.target.value)}
                      placeholder="অনলাইনে একাডেমিক ও ভর্তি প্রস্তুতির সবচেয়ে নির্ভরযোগ্য ডিজিটাল বইয়ের লাইব্রেরি"
                      className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      <span>Hero Subtitle (English)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={heroSubtitleEn}
                      onChange={(e) => setHeroSubtitleEn(e.target.value)}
                      placeholder="The most trusted digital library..."
                      className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none resize-none"
                    />
                  </div>
                </div>

                {/* Rotation Timer Card */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/70 flex flex-col justify-between gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-600" />
                      <span>স্লাইড রোটেশন টাইমার</span>
                    </label>
                    <p className="text-[11px] text-slate-500 mb-3">
                      কত সেকেন্ড পর পর ব্যাকগ্রাউন্ড স্লাইড স্বয়ংক্রিয়ভাবে পরিবর্তিত হবে:
                    </p>
                    <div className="flex items-center gap-2 mb-2.5">
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={autoplaySeconds}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          setAutoplaySeconds(isNaN(val) ? 1 : Math.max(1, Math.min(60, val)));
                        }}
                        className="w-20 px-3 py-2 rounded-lg text-xs font-bold border border-slate-300 bg-white focus:border-emerald-500 focus:outline-none"
                      />
                      <span className="text-xs font-bold text-slate-600">সেকেন্ড</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[3, 5, 8, 12].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setAutoplaySeconds(sec)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                            autoplaySeconds === sec
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-[10px] text-emerald-700 font-semibold">
                    (ডিফল্ট: ৫ সেকেন্ড, সর্বনিম্ন: ১ সেকেন্ড, সর্বোচ্চ: ৬০ সেকেন্ড)
                  </div>
                </div>
              </div>

              {/* CTA Buttons Control */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <MousePointerClick className="w-3.5 h-3.5 text-indigo-600" />
                  <span>অ্যাকশন বাটন কাস্টমাইজেশন (CTA Buttons)</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    {
                      label: "প্রাইমারি বাটন (সবুজ পিল)",
                      state: primaryCta,
                      setter: setPrimaryCta,
                    },
                    {
                      label: "সেকেন্ডারি বাটন (আউটলাইন)",
                      state: secondaryCta,
                      setter: setSecondaryCta,
                    },
                  ].map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">{item.label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            item.setter((p) => ({ ...p, is_visible: !p.is_visible }))
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                            item.state.is_visible
                              ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                              : "bg-slate-200 text-slate-600 border-slate-300"
                          }`}
                        >
                          {item.state.is_visible ? "দৃশ্যমান" : "লুকানো"}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={item.state.text}
                          onChange={(e) => item.setter((p) => ({ ...p, text: e.target.value }))}
                          placeholder="বাংলা টেক্সট"
                          className="px-2.5 py-1.5 rounded-lg text-xs bg-white border border-slate-200 focus:border-emerald-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={item.state.text_en}
                          onChange={(e) => item.setter((p) => ({ ...p, text_en: e.target.value }))}
                          placeholder="English Text"
                          className="px-2.5 py-1.5 rounded-lg text-xs bg-white border border-slate-200 focus:border-emerald-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={item.state.href}
                          onChange={(e) => item.setter((p) => ({ ...p, href: e.target.value }))}
                          placeholder="/ebooks"
                          className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white border border-slate-200 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. BACKGROUND SLIDES LIST */}
          {showSection("slides") && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
                    <Palette className="w-4 h-4 text-rose-600" />
                    <span>ব্যাকগ্রাউন্ড স্লাইডার তালিকা ({slides.length}টি)</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    রেডিমেড প্রিসেট বা কালার পিকার দিয়ে গ্রেডিয়েন্ট, ব্যাজ স্টাইল এবং ক্রম পরিবর্তন করুন
                  </p>
                </div>
                <button
                  onClick={handleAddSlide}
                  className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer min-h-[38px]"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                  <span>নতুন স্লাইড যোগ করুন</span>
                </button>
              </div>

              <div className="space-y-3">
                {slides.map((slide, index) => {
                  const isOpen = expandedSlides[slide.id] ?? index === 0;
                  const glowVal = glowColors[slide.id] || "#10b981";
                  return (
                    <div
                      key={slide.id}
                      className={`rounded-xl border transition-all overflow-hidden ${
                        slide.is_active
                          ? "bg-slate-50/70 border-slate-200"
                          : "bg-slate-100/50 border-slate-200/60 opacity-70"
                      }`}
                    >
                      {/* Slide Card Header (Mobile Friendly) */}
                      <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-9 h-9 rounded-full border-2 border-white shadow-sm shrink-0"
                            style={{ background: slide.radial_gradient || slide.bg_color }}
                            title={slide.name}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-black text-slate-500">
                                #{index + 1}
                              </span>
                              <span className="font-bold text-xs text-slate-900 truncate">
                                {slide.name || "নামহীন স্লাইড"}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">
                              {slide.badge_text}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => setSlides((p) => moveArrayItem(p, index, index - 1))}
                              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              title="উপরে তুলুন"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={index === slides.length - 1}
                              onClick={() => setSlides((p) => moveArrayItem(p, index, index + 1))}
                              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              title="নিচে নামান"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateSlide(index)}
                              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title="স্লাইড কপি করুন"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleSlideActive(index)}
                              className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition cursor-pointer min-h-[34px] ${
                                slide.is_active
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                  : "bg-slate-200 text-slate-600 border border-slate-300"
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  slide.is_active ? "bg-emerald-600" : "bg-slate-400"
                                }`}
                              />
                              <span>{slide.is_active ? "সক্রিয়" : "বন্ধ"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteSlide(index)}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title="স্লাইড মুছে ফেলুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleSlideExpand(slide.id)}
                              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title={isOpen ? "সংকুচিত করুন" : "সম্পাদনা করুন"}
                            >
                              {isOpen ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Expanded Slide Editor */}
                      {isOpen && (
                        <div className="px-3.5 pb-4 pt-3 sm:px-4 border-t border-slate-200/70 space-y-4 bg-white/60">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                স্লাইডের নাম
                              </label>
                              <input
                                type="text"
                                value={slide.name}
                                onChange={(e) => updateSlideProp(index, "name", e.target.value)}
                                className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 focus:outline-none focus:border-emerald-500 min-h-[38px]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                ব্যাজ টেক্সট
                              </label>
                              <input
                                type="text"
                                value={slide.badge_text}
                                onChange={(e) =>
                                  updateSlideProp(index, "badge_text", e.target.value)
                                }
                                className="w-full px-3 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-700 focus:outline-none focus:border-emerald-500 min-h-[38px]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                ব্যাজ আইকন
                              </label>
                              <select
                                value={slide.badge_icon || "sparkles"}
                                onChange={(e) =>
                                  updateSlideProp(
                                    index,
                                    "badge_icon",
                                    e.target.value as SlideBadgeIconKey
                                  )
                                }
                                className="w-full px-3 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-700 focus:outline-none focus:border-emerald-500 min-h-[38px]"
                              >
                                <option value="flame">🔥 Flame (ট্রেন্ডিং)</option>
                                <option value="sparkles">✨ Sparkles (সেরা)</option>
                                <option value="zap">⚡ Zap (গতি)</option>
                                <option value="star">⭐ Star (জনপ্রিয়)</option>
                                <option value="award">🏆 Award (প্রিমিয়াম)</option>
                                <option value="book">📖 Book (লাইব্রেরি)</option>
                              </select>
                            </div>
                          </div>

                          {/* 1-Click Cosmic Presets & Badge Border Styles */}
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                            <div>
                              <span className="block text-[11px] font-bold text-slate-600 mb-1.5 flex items-center gap-1">
                                <Wand2 className="w-3.5 h-3.5 text-rose-500" />
                                <span>রেডিমেড গ্রেডিয়েন্ট প্রিসেট</span>
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {SLIDE_GRADIENT_PRESETS.map((preset) => (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => applySlidePreset(index, preset.id)}
                                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-400 text-[11px] font-semibold text-slate-700 cursor-pointer transition"
                                  >
                                    <span
                                      className="w-3.5 h-3.5 rounded-full border border-slate-300"
                                      style={{ background: preset.radial_gradient }}
                                    />
                                    <span>{preset.label}</span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div>
                              <span className="block text-[11px] font-bold text-slate-600 mb-1.5">
                                ব্যাজ বর্ডার ও কালার স্টাইল
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {BADGE_STYLE_PRESETS.map((bp) => {
                                  const selected = slide.badge_border === bp.badge_border;
                                  return (
                                    <button
                                      key={bp.id}
                                      type="button"
                                      onClick={() =>
                                        updateSlideProp(index, "badge_border", bp.badge_border)
                                      }
                                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                                        selected
                                          ? "bg-slate-900 text-white border-slate-900"
                                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                                      }`}
                                    >
                                      <span className={`w-2.5 h-2.5 rounded-full ${bp.dot}`} />
                                      <span>{bp.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          {/* Visual Color Pickers + Multi-line CSS Gradient */}
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-200/60">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                মূল ব্যাকগ্রাউন্ড (HEX)
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="color"
                                  value={
                                    slide.bg_color && slide.bg_color.startsWith("#")
                                      ? slide.bg_color
                                      : "#080b18"
                                  }
                                  onChange={(e) => {
                                    const nextBase = e.target.value;
                                    updateSlideProp(index, "bg_color", nextBase);
                                  }}
                                  className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white shrink-0"
                                />
                                <input
                                  type="text"
                                  value={slide.bg_color || "#080b18"}
                                  onChange={(e) =>
                                    updateSlideProp(index, "bg_color", e.target.value)
                                  }
                                  className="w-full px-2.5 py-2 rounded-lg text-xs font-mono bg-white border border-slate-200 text-slate-700 focus:outline-none"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                গ্লো অরা কালার জেনারেটর
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="color"
                                  value={glowVal}
                                  onChange={(e) => {
                                    const g = e.target.value;
                                    setGlowColors((p) => ({ ...p, [slide.id]: g }));
                                    updateSlideProp(
                                      index,
                                      "radial_gradient",
                                      buildRadialGradientFromHex(g, slide.bg_color || "#07080D")
                                    );
                                  }}
                                  className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white shrink-0"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSlideProp(
                                      index,
                                      "radial_gradient",
                                      buildRadialGradientFromHex(
                                        glowVal,
                                        slide.bg_color || "#07080D"
                                      )
                                    )
                                  }
                                  className="w-full px-2.5 py-2 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                                >
                                  গ্রেডিয়েন্ট তৈরি করুন
                                </button>
                              </div>
                            </div>

                            <div className="md:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                CSS Radial Gradient (মাল্টি-লাইন এডিটর)
                              </label>
                              <textarea
                                rows={2}
                                value={slide.radial_gradient}
                                onChange={(e) =>
                                  updateSlideProp(index, "radial_gradient", e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-mono bg-white border border-slate-200 text-slate-600 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. HERO QUICK GRADE CATEGORIES */}
          {showSection("cards") && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-indigo-600" />
                    <span>হিরো কুইক ক্যাটাগরি কার্ডস ({gradeCards.length}টি)</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    প্রতিটি কার্ডের শিরোনাম, আইকন, রঙের থিম, ক্যাটাগরি স্লাগ ও ক্রম নিয়ন্ত্রণ করুন
                  </p>
                </div>
                <button
                  onClick={handleAddGradeCard}
                  className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition cursor-pointer border border-indigo-200/60 min-h-[38px]"
                >
                  <Plus className="w-3.5 h-3.5 text-indigo-600" />
                  <span>নতুন কার্ড যোগ করুন</span>
                </button>
              </div>

              {gradeCards.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
                  <p className="text-xs text-slate-500 font-semibold mb-2">
                    কোনো ক্যাটাগরি কার্ড যোগ করা নেই
                  </p>
                  <button
                    onClick={handleAddGradeCard}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>প্রথম কার্ড যোগ করুন</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {gradeCards.map((card, idx) => {
                    const CardIcon =
                      (card.icon_key && GRADE_CARD_ICON_MAP[card.icon_key]) || BookOpen;
                    const themeFallback = CARD_THEME_PRESETS[idx % CARD_THEME_PRESETS.length];
                    const hasExpandToggle = expandedCards[card.id] ?? true;

                    return (
                      <div
                        key={card.id}
                        className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                          card.is_active
                            ? "bg-white border-slate-200 shadow-sm"
                            : "bg-slate-50/70 border-slate-200/60 opacity-65"
                        }`}
                      >
                        <div className="space-y-3">
                          {/* Top Bar: Preview Badge, Reorder & Actions */}
                          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${
                                  card.circle_bg || themeFallback.circle_bg
                                } p-0.5 shrink-0`}
                              >
                                <div className="w-full h-full rounded-[10px] bg-slate-950 text-white flex flex-col items-center justify-center">
                                  <CardIcon className="w-3.5 h-3.5" />
                                  <span className="text-[8px] font-black font-mono leading-none mt-0.5">
                                    {card.circle_center_text || "বই"}
                                  </span>
                                </div>
                              </div>
                              <div className="min-w-0">
                                <span className="text-[10px] font-bold text-slate-400">
                                  কার্ড #{idx + 1}
                                </span>
                                <div className="text-xs font-black text-slate-900 truncate">
                                  {card.title || "শিরোনামহীন"}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  setGradeCards((p) => moveArrayItem(p, idx, idx - 1))
                                }
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                                title="আগে নিন"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === gradeCards.length - 1}
                                onClick={() =>
                                  setGradeCards((p) => moveArrayItem(p, idx, idx + 1))
                                }
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                                title="পরে নিন"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleGradeCard(idx)}
                                className={`px-2 py-1 rounded-full text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                                  card.is_active
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                    : "bg-slate-200 text-slate-600 border border-slate-300"
                                }`}
                              >
                                <span>{card.is_active ? "সক্রিয়" : "বন্ধ"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteGradeCard(idx)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                title="কার্ড মুছে ফেলুন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleCardExpand(card.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 sm:hidden cursor-pointer"
                              >
                                {hasExpandToggle ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          {hasExpandToggle && (
                            <div className="space-y-2.5">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    আইকন ব্যাজ টেক্সট
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={8}
                                    value={card.circle_center_text}
                                    onChange={(e) =>
                                      updateGradeCardProp(
                                        idx,
                                        "circle_center_text",
                                        e.target.value
                                      )
                                    }
                                    placeholder="MED"
                                    className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold bg-slate-50 border border-slate-200 focus:outline-none focus:border-indigo-500"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    আইকন পছন্দ করুন
                                  </label>
                                  <select
                                    value={card.icon_key || "book"}
                                    onChange={(e) =>
                                      updateGradeCardProp(
                                        idx,
                                        "icon_key",
                                        e.target.value as GradeCardIconKey
                                      )
                                    }
                                    className="w-full px-2 py-1.5 rounded-lg text-xs bg-slate-50 border border-slate-200 focus:outline-none focus:border-indigo-500"
                                  >
                                    <option value="stethoscope">🩺 মেডিকেল</option>
                                    <option value="landmark">🏛️ বিশ্ববিদ্যালয়</option>
                                    <option value="graduation">🎓 HSC / গ্র্যাজুয়েশন</option>
                                    <option value="file">📄 প্রশ্ন / গাইড</option>
                                    <option value="book">📘 বই</option>
                                    <option value="layers">📚 শ্রেণি / বান্ডেল</option>
                                    <option value="trophy">🏆 সাফল্য</option>
                                    <option value="target">🎯 টার্গেট</option>
                                    <option value="sparkles">✨ বিশেষ</option>
                                  </select>
                                </div>
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  ক্যাটাগরি শিরোনাম (Title)
                                </label>
                                <input
                                  type="text"
                                  value={card.title}
                                  onChange={(e) => updateGradeCardProp(idx, "title", e.target.value)}
                                  placeholder="যেমন: মেডিকেল ভর্তি"
                                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-800 bg-white border border-slate-200 focus:border-indigo-500 focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  সাবটাইটেল / ব্যাজ টেক্সট (Subtitle)
                                </label>
                                <input
                                  type="text"
                                  value={card.sub}
                                  onChange={(e) => updateGradeCardProp(idx, "sub", e.target.value)}
                                  placeholder="যেমন: ভর্তি প্রস্তুতি ২৭"
                                  className="w-full px-2.5 py-1.5 rounded-lg text-xs text-slate-700 bg-white border border-slate-200 focus:border-indigo-500 focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  ক্যাটাগরি স্লাগ / লিংক (Slug বা সার্চ)
                                </label>
                                {categories.length > 0 && (
                                  <select
                                    value={
                                      categories.some((c) => c.slug === card.query)
                                        ? card.query
                                        : "__custom__"
                                    }
                                    onChange={(e) => {
                                      if (e.target.value !== "__custom__") {
                                        updateGradeCardProp(idx, "query", e.target.value);
                                      }
                                    }}
                                    className="w-full px-2 py-1.5 mb-1.5 rounded-lg text-xs bg-indigo-50/60 border border-indigo-200/80 text-slate-800 focus:outline-none focus:border-indigo-500"
                                  >
                                    <option value="__custom__">কাস্টম স্লাগ ব্যবহার করুন (নিচে লিখুন)</option>
                                    {categories.map((cat) => (
                                      <option key={cat.id} value={cat.slug}>
                                        {cat.name} ({cat.slug})
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <input
                                  type="text"
                                  value={card.query}
                                  onChange={(e) => updateGradeCardProp(idx, "query", e.target.value)}
                                  placeholder="medical-admission"
                                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:outline-none"
                                />
                              </div>

                              {/* Card Color Theme Swatches */}
                              <div>
                                <span className="block text-[10px] font-bold text-slate-600 mb-1">
                                  কার্ডের রঙের থিম
                                </span>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {CARD_THEME_PRESETS.map((tp) => {
                                    const activeTheme = card.circle_bg === tp.circle_bg;
                                    return (
                                      <button
                                        key={tp.id}
                                        type="button"
                                        onClick={() => applyCardThemePreset(idx, tp.id)}
                                        className={`h-6 px-2 rounded-full text-[10px] font-bold flex items-center gap-1 border cursor-pointer ${
                                          activeTheme
                                            ? "border-slate-900 bg-slate-900 text-white"
                                            : "border-slate-200 bg-white text-slate-600"
                                        }`}
                                      >
                                        <span className={`w-2.5 h-2.5 rounded-full ${tp.previewSwatch}`} />
                                        <span>{tp.label.split("/")[0]}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                          <span>#{idx + 1}</span>
                          <span className="truncate max-w-[190px]">
                            /ebooks?category={encodeURIComponent(card.query || "")}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. AUDIT HISTORY & 1-CLICK ROLLBACK */}
          {showSection("history") && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
                    <History className="w-4 h-4 text-amber-600" />
                    <span>পরিবর্তন ইতিহাস ও রোলব্যাক (Audit Snapshots)</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    ডিজাঙ্গো `AuditLog` থেকে প্রাপ্ত পূর্ববর্তী সংরক্ষিত সংস্করণসমূহ
                  </p>
                </div>
              </div>

              {historyLogs.length === 0 ? (
                <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                  এখনো কোনো সেভ করা অডিট হিস্ট্রি নেই। পরিবর্তন সংরক্ষণ করলে এখানে রেকর্ড জমা হবে।
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {historyLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-800">
                          {log.actor_name} {log.actor_email ? `(${log.actor_email})` : ""}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {log.action} • {log.created_at}
                        </div>
                      </div>
                      {log.new_value && (
                        <button
                          type="button"
                          onClick={() => {
                            applyConfigToState(log.new_value, false);
                            showToast(
                              "পূর্ববর্তী স্ন্যাপশট এডিটরে লোড হয়েছে। লাইভ করতে 'সংরক্ষণ করুন' চাপুন।"
                            );
                          }}
                          className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-[11px] cursor-pointer"
                        >
                          এই ভার্সন লোড করুন
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mobile Sticky Bottom Save Bar when Unsaved Changes Exist */}
      {isDirty && (
        <div className="fixed bottom-3 inset-x-3 z-40 lg:hidden bg-slate-900/95 backdrop-blur-md text-white px-3.5 py-2.5 rounded-2xl shadow-2xl border border-emerald-500/40 flex items-center justify-between gap-2 animate-in slide-in-from-bottom-4 duration-200">
          <div className="min-w-0">
            <span className="text-xs font-bold block truncate text-emerald-300">
              অসংরক্ষিত পরিবর্তন রয়েছে
            </span>
            <span className="text-[10px] text-slate-400 block">
              সেভ করলে লাইভ হোমপেজে সাথে সাথে আপডেট হবে
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={loadHeroConfig}
              className="px-2.5 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "..." : "সংরক্ষণ"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
