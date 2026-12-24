"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Search,
  X,
  Sparkles,
  ShieldCheck,
  Smartphone,
  ChevronRight,
  TrendingUp,
  Star,
  Users,
  CheckCircle2,
  BookMarked,
  Layers,
  ArrowRight,
  GraduationCap,
  Trophy,
  Target,
  FileText,
  Clock,
  Laptop,
  Flame,
  Award,
  Zap,
  Stethoscope,
  Landmark,
  PenTool,
  UserCheck,
  Headphones,
  Palette,
  WrapText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EBookCard, EBookItem, sortEBooks } from "@/components/catalog/ebook-card";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import { TestimonialsSection } from "@/components/home/TestimonialsSection";
import { apiClient } from "@/lib/api-client";
import { formatBDT, toBengaliNumerals, toEnglishStatValue } from "@/lib/utils";
import { useLanguage } from "@/lib/language-context";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import {
  SLIDE_ICON_MAP,
  GRADE_CARD_ICON_MAP,
  DEFAULT_PRIMARY_CTA,
  DEFAULT_SECONDARY_CTA,
  HeroCtaConfig,
  SlideBadgeIconKey,
  GradeCardIconKey,
  matchesEBookCategory,
  inferGradeCardDefaults,
  inferSlideIconKey,
} from "@/lib/hero-cms";

interface Category {
  id: string;
  name: string;
  slug: string;
}

const DEFAULT_CATEGORIES: Category[] = [
  { id: "1", name: "মেডিকেল ভর্তি প্রস্তুতি", slug: "medical-admission" },
  { id: "2", name: "বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি", slug: "varsity-admission" },
  { id: "3", name: "এইচএসসি (HSC)", slug: "hsc" },
  { id: "4", name: "এসএসসি (SSC)", slug: "ssc" },
  { id: "5", name: "বিজ্ঞান ও প্রযুক্তি", slug: "science-technology" },
  { id: "6", name: "ইসলামিক সাহিত্য ও জীবন", slug: "islamic-studies" },
  { id: "7", name: "সাহিত্য ও উপন্যাস", slug: "literature" },
  { id: "8", name: "ক্যারিয়ার ও বিসিএস", slug: "career-skills" },
];

const STAT_ICON_MAP: Record<string, React.ElementType> = {
  users: Users,
  book: BookOpen,
  shield: ShieldCheck,
  star: Star,
  grad: GraduationCap,
  trophy: Trophy,
  zap: Zap,
  trending: TrendingUp,
};

const HERO_SLIDES = [
  {
    id: "cosmic-crimson",
    name: "কসমিক ক্রিমসন",
    bgColor: "#07080D",
    radialGradient:
      "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(225, 29, 72, 0.38) 0%, rgba(185, 28, 28, 0.14) 45%, rgba(5, 150, 105, 0.06) 65%, rgba(7, 8, 13, 0.98) 85%)",
    badgeBorder: "border-red-800/40 bg-red-950/50 text-red-300",
    badgeIcon: Flame,
    badgeIconClass: "text-red-400",
  },
  {
    id: "emerald-scholar",
    name: "এমারেল্ড স্কলার",
    bgColor: "#04110B",
    radialGradient:
      "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(16, 185, 129, 0.35) 0%, rgba(5, 150, 105, 0.18) 45%, rgba(14, 116, 144, 0.08) 65%, rgba(4, 17, 11, 0.98) 85%)",
    badgeBorder: "border-emerald-800/40 bg-emerald-950/50 text-emerald-300",
    badgeIcon: Sparkles,
    badgeIconClass: "text-emerald-400",
  },
  {
    id: "royal-aurora",
    name: "রয়্যাল অরোরা",
    bgColor: "#090A1A",
    radialGradient:
      "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(99, 102, 241, 0.38) 0%, rgba(139, 92, 246, 0.20) 45%, rgba(6, 182, 212, 0.08) 65%, rgba(9, 10, 26, 0.98) 85%)",
    badgeBorder: "border-indigo-800/40 bg-indigo-950/50 text-indigo-300",
    badgeIcon: Zap,
    badgeIconClass: "text-indigo-400",
  },
];

export default function HomePage() {
  const { language, t, tc } = useLanguage();
  const [ebooks, setEbooks] = useState<EBookItem[]>([]);
  const [combos, setCombos] = useState<any[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("" );
  const [loading, setLoading] = useState<boolean>(true);
  const [currentSlide, setCurrentSlide] = useState<number>(0);

  // Dynamic Frontend CMS States (synced from shared PlatformSettingsProvider)
  const { settings: platformSettings, loaded: settingsLoaded } = usePlatformSettings();
  const [heroTitle, setHeroTitle] = useState<string>("পড়া হোক আনন্দে!");
  const [heroSubtitle, setHeroSubtitle] = useState<string>(
    "এক জায়গায় স্কুল, কলেজ ও বিশ্ববিদ্যালয়ের সম্পূর্ণ ডিজিটাল ই-বুক ও একাডেমিক প্রস্তুতি!"
  );
  const [heroTitleEn, setHeroTitleEn] = useState<string>("");
  const [heroSubtitleEn, setHeroSubtitleEn] = useState<string>("");
  const [primaryCta, setPrimaryCta] = useState<HeroCtaConfig>(DEFAULT_PRIMARY_CTA);
  const [secondaryCta, setSecondaryCta] = useState<HeroCtaConfig>(DEFAULT_SECONDARY_CTA);
  const [activeSlides, setActiveSlides] = useState<any[]>(HERO_SLIDES);
  const [activeGradeCards, setActiveGradeCards] = useState<any[]>([]);
  const [autoplaySeconds, setAutoplaySeconds] = useState<number>(5);
  const [statsData, setStatsData] = useState<any>(null);
  const [ebooksConfig, setEbooksConfig] = useState<any>(null);
  const [testimonialsConfig, setTestimonialsConfig] = useState<any>(null);

  // Auto-play background color slides
  useEffect(() => {
    if (activeSlides.length <= 1) return;
    const intervalMs = Math.max(1, autoplaySeconds) * 1000;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % activeSlides.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [activeSlides.length, autoplaySeconds]);

  // Ensure currentSlide is within bounds if active slides change
  useEffect(() => {
    if (currentSlide >= activeSlides.length && activeSlides.length > 0) {
      setCurrentSlide(0);
    }
  }, [activeSlides.length, currentSlide]);

  // 10MS Hero Grade Categories
  const gradeCards = [
    {
      id: "medical-27",
      title: "মেডিকেল ভর্তি",
      sub: "ভর্তি প্রস্তুতি ২৭",
      badgeClass: "bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-rose-900/40",
      icon: Stethoscope,
      circleBg: "from-rose-500 via-red-600 to-pink-500",
      circleCenterText: "MED",
      query: "medical-admission",
    },
    {
      id: "varsity-27",
      title: "বিশ্ববিদ্যালয় ভর্তি",
      sub: "ভর্তি প্রস্তুতি ২৭",
      badgeClass: "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-blue-900/40",
      icon: Landmark,
      circleBg: "from-blue-600 via-indigo-600 to-cyan-500",
      circleCenterText: "VARSITY",
      query: "varsity-admission",
    },
    {
      id: "hsc-28",
      title: "HSC ২৮",
      sub: "HSC ২৮ প্রস্তুতি",
      badgeClass: "bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-purple-900/30",
      icon: GraduationCap,
      circleBg: "from-blue-500 via-indigo-600 to-purple-600",
      circleCenterText: "HSC",
      query: "hsc-28",
    },
    {
      id: "ssc-27",
      title: "দশম শ্রেণি",
      sub: "SSC ২৭ প্রস্তুতি",
      badgeClass: "bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-orange-900/30",
      icon: FileText,
      circleBg: "from-amber-500 via-orange-600 to-red-500",
      circleCenterText: "দশম",
      query: "class-10",
    },
    {
      id: "class-9",
      title: "৯ম শ্রেণি",
      sub: "৯ম শ্রেণি প্রস্তুতি",
      badgeClass: "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-emerald-900/30",
      icon: BookOpen,
      circleBg: "from-emerald-500 to-teal-700",
      circleCenterText: "৯ম",
      query: "class-9",
    },
    {
      id: "class-5-8",
      title: "৫ম থেকে ৮ম শ্রেণি",
      sub: "ফাউন্ডেশন প্রস্তুতি",
      badgeClass: "bg-gradient-to-r from-teal-600 to-emerald-700 text-white shadow-teal-900/30",
      icon: Layers,
      circleBg: "from-green-500 to-emerald-700",
      circleCenterText: "৫ম-৮ম",
      query: "class-5-8",
    },
  ];

  // Load books, categories, and combos (CMS settings come from shared PlatformSettingsProvider)
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [booksRes, catRes, combosRes]: [any, any, any] = await Promise.all([
          apiClient.get("/ebooks", { cache: "no-store" }).catch(() => ({ data: [] })),
          apiClient.get("/categories", { cache: "no-store" }).catch(() => ({ data: [] })),
          apiClient.get("/combos", { cache: "no-store" }).catch(() => ({ data: [] })),
        ]);

        if (combosRes?.success && Array.isArray(combosRes.data)) {
          setCombos(combosRes.data);
        }

        const rawBooks = Array.isArray(booksRes?.data)
          ? booksRes.data
          : Array.isArray(booksRes)
          ? booksRes
          : [];
        const mappedBooks = rawBooks.map((b: any) => ({
          ...b,
          category_name: b.category_name || b.category?.name || "",
          category_slug: b.category_slug || b.category?.slug || "",
          author_name: b.author_name || b.author?.name || "",
          author_slug: b.author_slug || b.author?.slug || "",
        }));
        setEbooks(mappedBooks);

        if (catRes && catRes.data && Array.isArray(catRes.data) && catRes.data.length > 0) {
          const existingSlugs = new Set(catRes.data.map((c: any) => c.slug));
          const merged = [...catRes.data, ...DEFAULT_CATEGORIES.filter((d) => !existingSlugs.has(d.slug))];
          setCategories(merged);
        }
      } catch (err) {
        console.warn("Failed loading storefront catalog:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // Reactive sync with shared PlatformSettingsProvider
  useEffect(() => {
    if (!settingsLoaded) return;
    const data = platformSettings || {};

    if (data.frontend_hero_slides) {
      const h = data.frontend_hero_slides;
      if (h.hero_title) setHeroTitle(h.hero_title);
      if (h.hero_subtitle) setHeroSubtitle(h.hero_subtitle);
      if (typeof h.hero_title_en === "string") setHeroTitleEn(h.hero_title_en);
      if (typeof h.hero_subtitle_en === "string") setHeroSubtitleEn(h.hero_subtitle_en);
      if (h.primary_cta && typeof h.primary_cta === "object") {
        setPrimaryCta({ ...DEFAULT_PRIMARY_CTA, ...h.primary_cta });
      }
      if (h.secondary_cta && typeof h.secondary_cta === "object") {
        setSecondaryCta({ ...DEFAULT_SECONDARY_CTA, ...h.secondary_cta });
      }
      if (h.autoplay_seconds !== undefined && h.autoplay_seconds !== null) {
        const sec = Number(h.autoplay_seconds);
        if (!isNaN(sec) && sec > 0) {
          setAutoplaySeconds(sec);
        }
      }

      if (Array.isArray(h.slides)) {
        const activeOnes = h.slides.filter((s: any) => s.is_active);
        if (activeOnes.length > 0) {
          const ICONS = [Flame, Sparkles, Zap];
          const ICON_CLASSES = ["text-red-400", "text-emerald-400", "text-indigo-400"];
          const mapped = activeOnes.map((s: any, idx: number) => {
            const iconKey = inferSlideIconKey(s, idx);
            const resolvedIcon =
              SLIDE_ICON_MAP[iconKey] || ICONS[idx % ICONS.length];
            return {
              id: s.id || `slide-${idx}`,
              name: s.name,
              bgColor: s.bg_color || "#07080D",
              radialGradient: s.radial_gradient,
              badgeBorder: s.badge_border || "border-red-800/40 bg-red-950/50 text-red-300",
              badgeText: s.badge_text,
              badgeIcon: resolvedIcon,
              badgeIconClass: ICON_CLASSES[idx % ICON_CLASSES.length],
            };
          });
          setActiveSlides(mapped);
        } else {
          setActiveSlides([]);
        }
      }

      if (Array.isArray(h.grade_cards)) {
        const activeCards = h.grade_cards.filter((c: any) => c.is_active);
        if (activeCards.length > 0) {
          const mappedCards = activeCards.map((c: any, i: number) => {
            const orig =
              gradeCards.find((g) => g.id === c.id) ||
              gradeCards[i % gradeCards.length] ||
              gradeCards[0];
            const inferred = inferGradeCardDefaults(c, i);
            const resolvedCardIcon =
              GRADE_CARD_ICON_MAP[inferred.icon_key] || orig?.icon || BookOpen;
            return {
              ...orig,
              id: c.id,
              title: c.title || orig?.title || "",
              sub: c.sub || orig?.sub || "",
              circleCenterText: c.circle_center_text || orig?.circleCenterText || c.title?.slice(0, 4) || "বই",
              query: c.query || orig?.query || "",
              circleBg: inferred.circle_bg || orig?.circleBg || "from-emerald-500 to-teal-700",
              badgeClass: inferred.badge_class || orig?.badgeClass || "bg-emerald-600 text-white",
              icon: resolvedCardIcon,
            };
          });
          setActiveGradeCards(mappedCards);
        } else {
          setActiveGradeCards([]);
        }
      } else {
        setActiveGradeCards(gradeCards);
      }
    } else {
      setActiveGradeCards(gradeCards);
    }

    if (data.frontend_stats_counters) {
      setStatsData(data.frontend_stats_counters);
    }

    if (data.frontend_ebooks_config) {
      setEbooksConfig(data.frontend_ebooks_config);
    }

    if (data.frontend_testimonials) {
      setTestimonialsConfig(data.frontend_testimonials);
    }
  }, [platformSettings, settingsLoaded]);

  const filteredBooks = sortEBooks(
    ebooks.filter((b) => {
      const matchesCat = matchesEBookCategory(b, selectedCategory);

      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        b.title.toLowerCase().includes(query) ||
        (b.author_name && b.author_name.toLowerCase().includes(query)) ||
        (b.category_name && b.category_name.toLowerCase().includes(query));

      return matchesCat && matchesSearch;
    }),
    ebooksConfig?.default_sort || "newest"
  );

  return (
    <div className="w-full bg-slate-50 min-h-screen">
      {/* =========================================================================
          1. 10MS SIGNATURE COSMIC HERO SECTION (Dynamic 3-Color Background Slider)
          ========================================================================= */}
      <section
        className="relative overflow-hidden pt-12 pb-16 sm:pt-20 sm:pb-24 border-b border-slate-900 transition-colors duration-1000"
        style={{ backgroundColor: activeSlides[currentSlide]?.bgColor || "#07080D" }}
      >
        {/* Render smooth crossfade background layers from activeSlides */}
        {activeSlides.map((slide, idx) => (
          <div
            key={slide.id || idx}
            className={`absolute inset-0 transition-opacity ease-in-out pointer-events-none ${
              idx === currentSlide ? "opacity-100" : "opacity-0"
            }`}
            style={{
              backgroundColor: slide.bgColor,
              transitionDuration: `${Math.min(1000, Math.floor(Math.max(1, autoplaySeconds) * 400))}ms`,
            }}
          >
            {/* Radial Tuned Cosmic Aura */}
            <div
              className="absolute inset-0"
              style={{ background: slide.radialGradient }}
            />
            {/* Subtle Star Dust Overlay */}
            <div className="absolute inset-0 bg-[radial-gradient(#ffffff0a_1px,transparent_1px)] [background-size:24px_24px]" />
          </div>
        ))}

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Main Headline Badge with dynamic subtle accent matching the active slide */}
          {activeSlides[currentSlide] && (
            <div
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold mb-4 backdrop-blur-sm transition-all duration-700 ${activeSlides[currentSlide].badgeBorder}`}
            >
              {activeSlides[currentSlide].badgeIcon &&
                React.createElement(activeSlides[currentSlide].badgeIcon, {
                  className: `h-3.5 w-3.5 transition-colors duration-700 ${activeSlides[currentSlide].badgeIconClass}`,
                })}
              <span>
                {activeSlides[currentSlide].badgeText || "ডিজিটাল ই-বুক ও স্মার্ট রিডিং প্ল্যাটফর্ম"}
              </span>
            </div>
          )}

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight drop-shadow-md">
            {language === "en"
              ? heroTitleEn.trim() || t("hero_title")
              : heroTitle || t("hero_title")}
          </h1>
          <p className="mt-3 text-sm sm:text-lg text-slate-300 max-w-2xl mx-auto font-normal leading-relaxed">
            {language === "en"
              ? heroSubtitleEn.trim() || t("hero_subtitle")
              : heroSubtitle || t("hero_subtitle")}
          </p>

          {/* Category Cards Row (Always Centered) */}
          {activeGradeCards.length > 0 && (
            <div className="mt-10 sm:mt-12 flex flex-wrap items-stretch justify-center gap-3 sm:gap-4 max-w-5xl mx-auto px-4">
              {activeGradeCards.map((card) => {
                const IconComp = card.icon || BookOpen;
                return (
                  <Link
                    key={card.id}
                    href={`/ebooks?category=${encodeURIComponent(card.query || "")}`}
                    className="group relative flex flex-col items-center justify-between rounded-2xl bg-[#12141F]/80 hover:bg-[#1A1D2D] border border-slate-800/80 hover:border-slate-700 p-4 transition-all duration-300 hover:scale-[1.03] hover:shadow-xl hover:shadow-black/40 backdrop-blur-sm w-[calc(50%-0.5rem)] sm:w-44 md:w-48 flex-grow-0"
                  >
                    {/* Top Circle Icon with Gradient */}
                    <div className="flex flex-col items-center">
                      <div
                        className={`h-16 w-16 sm:h-18 sm:w-18 rounded-2xl bg-gradient-to-tr ${card.circleBg || "from-emerald-500 to-teal-700"} p-0.5 shadow-lg flex items-center justify-center mb-3 group-hover:rotate-3 transition-transform`}
                      >
                        <div className="h-full w-full rounded-[14px] bg-[#0E101A] flex flex-col items-center justify-center p-2 text-center">
                          <IconComp className="h-6 w-6 text-white mb-0.5" />
                          <span className="text-[10px] font-black text-white tracking-wider">
                            {tc((card as any).circleCenterText || card.title?.split(" ")[0])}
                          </span>
                        </div>
                      </div>

                      <h3 className="font-bold text-white text-sm sm:text-base group-hover:text-emerald-400 transition text-center">
                        {tc(card.title)}
                      </h3>
                    </div>

                    {/* Bottom Badge */}
                    <div className="mt-3 w-full">
                      <span
                        className={`block w-full text-center text-[10px] font-bold py-1 px-1.5 rounded-full shadow-sm transition-transform group-hover:scale-105 ${
                          card.badgeClass || "bg-emerald-600 text-white"
                        }`}
                      >
                        {tc(card.sub)}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Primary Action Button (10MS Green Pill Button) */}
          {(primaryCta.is_visible || secondaryCta.is_visible) && (
            <div className="mt-10 sm:mt-12 flex flex-col sm:flex-row items-center justify-center gap-4">
              {primaryCta.is_visible && (
                <Link
                  href={primaryCta.href || "/ebooks"}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0b836c] hover:bg-[#075E59] text-white font-bold px-8 py-3 text-sm sm:text-base shadow-xl shadow-emerald-950/40 hover:shadow-emerald-900/60 transition-all duration-200 hover:scale-105"
                >
                  <span>
                    {language === "en"
                      ? primaryCta.text_en.trim() || t("hero_btn_explore")
                      : primaryCta.text.trim() || t("hero_btn_explore")}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}

              {secondaryCta.is_visible && (
                <Link
                  href={secondaryCta.href || "/library"}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-900/80 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 font-semibold px-6 py-3 text-sm transition"
                >
                  <BookMarked className="h-4 w-4 text-emerald-400" />
                  <span>
                    {language === "en"
                      ? secondaryCta.text_en.trim() || t("hero_btn_library")
                      : secondaryCta.text.trim() || t("hero_btn_library")}
                  </span>
                </Link>
              )}
            </div>
          )}

          {/* Slide Indicator Navigation Dots */}
          {activeSlides.length > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              {activeSlides.map((slide, idx) => (
                <button
                  key={slide.id || idx}
                  type="button"
                  onClick={() => setCurrentSlide(idx)}
                  aria-label={language === "en" ? `Slide ${idx + 1}: ${slide.name}` : `স্লাইড ${idx + 1}: ${slide.name}`}
                  title={slide.name}
                  className={`transition-all duration-300 rounded-full h-2 cursor-pointer ${
                    idx === currentSlide
                      ? "w-8 bg-white shadow-md shadow-white/40"
                      : "w-2 bg-white/30 hover:bg-white/60"
                  }`}
                />
              ))}
            </div>
          )}

        </div>
      </section>

      {/* =========================================================================
          COMBO & BUNDLE OFFERS SHOWCASE (বিশেষ অফার প্যাকেজ - Light & Fresh Theme)
          ========================================================================= */}
      {combos.length > 0 && (
        <section className="bg-gradient-to-b from-emerald-50/70 via-teal-50/30 to-white text-slate-900 py-12 sm:py-16 px-4 sm:px-6 lg:px-8 border-y border-emerald-100 relative overflow-hidden">
          {/* Ambient subtle light glow orbs */}
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-emerald-200/30 rounded-full blur-3xl pointer-events-none -translate-y-1/2" />
          <div className="absolute bottom-0 left-10 w-80 h-80 bg-teal-100/40 rounded-full blur-3xl pointer-events-none translate-y-1/3" />

          <div className="max-w-7xl mx-auto space-y-8 relative z-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100/80 text-[#0b836c] text-xs font-bold border border-emerald-200/80 mb-2 shadow-xs">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  <span>{language === "en" ? "Special Bundle Offers" : "বিশেষ বান্ডেল অফার"}</span>
                </div>
                <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
                  {language === "en" ? (
                    <>
                      Combo Book Packs — <span className="text-[#0b836c]">Multiple Books in One Savings Bundle</span>
                    </>
                  ) : (
                    <>
                      কম্বো বুক প্যাক — <span className="text-[#0b836c]">একাধিক বই এক অর্ডারে সাশ্রয়ী মূল্যে</span>
                    </>
                  )}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-xl">
                  {language === "en"
                    ? "Save more with curated combo bundles instead of buying individually. Unlock all included books in one click."
                    : "এককভাবে কেনার চেয়ে কম্বো প্যাকে কিনলে পাবেন বিশেষ ছাড়। এক ক্লিকেই সব বই আনলক হবে আপনার লাইব্রেরিতে।"}
                </p>
              </div>

              <Link
                href="/combos"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-xs font-bold transition border border-slate-200 hover:border-emerald-300 shadow-sm self-start md:self-auto shrink-0"
              >
                <span>
                  {language === "en"
                    ? `All Combo Offers (${combos.length})`
                    : `সকল কম্বো অফার (${toBengaliNumerals(combos.length)})`}
                </span>
                <ArrowRight className="w-4 h-4 text-emerald-600" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {combos.slice(0, 3).map((combo: any) => (
                <Link
                  key={combo.id}
                  href={`/combos/${combo.slug}`}
                  className="bg-white hover:bg-white border border-emerald-100 hover:border-emerald-300 rounded-3xl transition-all duration-300 shadow-sm hover:shadow-xl hover:-translate-y-1 flex flex-col justify-between group relative overflow-hidden"
                >
                  {/* Combo Package Banner */}
                  <div className="relative w-full aspect-[4/3] bg-gradient-to-br from-slate-900 via-[#032e26] to-[#0b836c] overflow-hidden shrink-0">
                    <SafeCoverImage
                      src={combo.cover_image_url}
                      alt={combo.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      fallback={
                        <div className="w-full h-full flex flex-col items-center justify-center text-white/90 gap-2 p-4 bg-gradient-to-br from-slate-900 via-[#032e26] to-[#0b836c]">
                          <Layers className="w-10 h-10 text-emerald-300" />
                          <span className="text-xs font-bold text-emerald-200 text-center line-clamp-2">
                            {combo.title}
                          </span>
                        </div>
                      }
                    />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                      {combo.badge_text && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 shadow-sm">
                          {combo.badge_text}
                        </span>
                      )}
                      {combo.discount_percentage > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white shadow-sm ml-auto">
                          {language === "en"
                            ? `${combo.discount_percentage}% OFF`
                            : `${toBengaliNumerals(combo.discount_percentage)}% ছাড়`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <h3 className="font-black text-base text-slate-900 group-hover:text-[#0b836c] transition line-clamp-2">
                        {combo.title}
                      </h3>

                      {combo.tagline && (
                        <p className="text-xs text-slate-500 line-clamp-2">
                          {combo.tagline}
                        </p>
                      )}

                      {/* Book thumbnails list */}
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <BookOpen className="w-3.5 h-3.5 text-[#0b836c] shrink-0" />
                        <span className="text-[11px] text-slate-600 font-medium">
                          {language === "en"
                            ? `${combo.books_count} e-books included`
                            : `${toBengaliNumerals(combo.books_count)}টি ই-বুক অন্তর্ভুক্ত`}
                        </span>
                      </div>
                    </div>

                    <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-xl font-black text-[#0b836c]">
                            {formatBDT(combo.combo_price)}
                          </span>
                          {parseFloat(combo.regular_price) > parseFloat(combo.combo_price) && (
                            <span className="text-xs text-slate-400 line-through">
                              {formatBDT(combo.regular_price)}
                            </span>
                          )}
                        </div>
                        {parseFloat(combo.savings_amount) > 0 && (
                          <span className="text-[10px] text-emerald-600 font-bold block">
                            {language === "en"
                              ? `You Save: ${formatBDT(combo.savings_amount)}`
                              : `সাশ্রয়: ${formatBDT(combo.savings_amount)}`}
                          </span>
                        )}
                      </div>

                      <span className="p-2 rounded-xl bg-emerald-50 group-hover:bg-[#0b836c] text-[#0b836c] group-hover:text-white border border-emerald-200 group-hover:border-transparent transition shadow-xs">
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* =========================================================================
          2. FEATURED E-BOOKS & MARKETPLACE SECTION (10MS Clean Grid)
          ========================================================================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0b836c] mb-1">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t("catalog_badge")}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {language === "en"
                ? ebooksConfig?.section_title_en?.trim() || t("catalog_title")
                : ebooksConfig?.section_title || t("catalog_title")}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {t("catalog_sub")}
            </p>
          </div>

          {/* Search Box in User's Green Marked Position */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full md:w-auto">
            <div className="relative w-full sm:w-64 md:w-72 lg:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder={t("search_placeholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchQuery.trim()) {
                    window.location.href = `/ebooks?search=${encodeURIComponent(searchQuery.trim())}`;
                  }
                }}
                className="w-full pl-9 pr-8 py-2.5 bg-white text-xs sm:text-sm text-slate-900 rounded-full border border-slate-300 focus:border-[#0b836c] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none shadow-sm transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="মুছে ফেলুন"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Link
              href="/ebooks"
              className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold text-[#0b836c] hover:text-[#15803d] transition px-3 py-2 rounded-full hover:bg-emerald-50 flex-shrink-0"
            >
              <span>{t("view_all_books")}</span>
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Book Categories Section Header (Requested in Image 3) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 bg-gradient-to-r from-emerald-50 via-slate-50 to-emerald-50 border border-emerald-100 rounded-2xl p-3 sm:px-4 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0b836c] text-white text-xs font-black shadow-sm">
              <Layers className="h-3.5 w-3.5" />
              <span>{t("categories")}</span>
            </span>
            <span className="text-xs sm:text-sm text-slate-700 font-bold">
              {t("select_subject")}
            </span>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            {language === "en" ? `${filteredBooks.length} ${t("total_books_found")}` : `মোট ${toBengaliNumerals(filteredBooks.length)}${t("total_books_found")}`}
          </span>
        </div>

        {/* Category Pills (10MS Style Tabs with Icons) */}
        <div className="flex items-center gap-2.5 overflow-x-auto pb-4 no-scrollbar mb-8">
          <button
            onClick={() => setSelectedCategory("all")}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all duration-200 flex items-center gap-1.5 flex-shrink-0 cursor-pointer ${
              selectedCategory === "all"
                ? "bg-[#0b836c] text-white shadow-md shadow-emerald-600/30 ring-2 ring-emerald-500/30"
                : "bg-white text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{t("all_books")}</span>
          </button>

          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition-all duration-200 flex items-center gap-1.5 flex-shrink-0 cursor-pointer ${
                selectedCategory === cat.slug
                  ? "bg-[#0b836c] text-white shadow-md shadow-emerald-600/30 ring-2 ring-emerald-500/30"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span>{tc(cat.name)}</span>
            </button>
          ))}
        </div>

        {/* E-Books Grid */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-72 sm:h-80 rounded-2xl bg-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : filteredBooks.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
            {filteredBooks.slice(0, ebooksConfig?.max_homepage_books || 12).map((book) => (
              <EBookCard
                key={book.id}
                ebook={book}
                cardStyle={ebooksConfig?.card_style || "modern"}
                showDiscountBadge={ebooksConfig?.show_discount_badge !== false}
                showFreePreviewBadge={ebooksConfig?.show_free_preview_badge !== false}
                showAuthor={ebooksConfig?.show_author !== false}
                showPagesBadge={ebooksConfig?.show_pages_badge !== false}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 p-8">
            <BookOpen className="h-12 w-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">
              {t("no_books_found")}
            </h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              {t("no_books_sub")}
            </p>
            <Button
              onClick={() => setSelectedCategory("all")}
              variant="outline"
              className="text-xs"
            >
              {t("view_all")}
            </Button>
          </div>
        )}
      </section>


      {/* =========================================================================
          3. WHY PORASUNA.COM IS BEST (10MS Value Proposition Grid)
          ========================================================================= */}
      <section className="bg-white py-14 sm:py-20 border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold text-[#0b836c] uppercase tracking-wider block mb-1">
              {t("features_tag")}
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
              {t("features_title")}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-500">
              {t("features_sub")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

            {/* Priority 1 (Featured Full-Width Clickable Card): AI Assistant Features & Usage Guide */}
            <Link
              href="/ai-assistant-features"
              className="group md:col-span-2 lg:col-span-3 relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#071525] via-[#0B2335] to-[#06574E] p-6 border border-sky-400/40 shadow-md hover:shadow-xl hover:border-sky-300 hover:-translate-y-0.5 transition-all duration-200 flex flex-col gap-5"
            >
              <div
                className="absolute inset-0 pointer-events-none opacity-65"
                style={{
                  background:
                    "radial-gradient(ellipse 60% 60% at 88% 20%, rgba(56, 189, 248, 0.28) 0%, transparent 65%), radial-gradient(ellipse 50% 50% at 10% 90%, rgba(16, 185, 129, 0.22) 0%, transparent 60%)",
                }}
              />
              <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-3 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="h-12 w-12 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300 flex items-center justify-center">
                      <Sparkles className="h-6 w-6 stroke-[2.5]" />
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-sky-300/35 text-sky-200 text-[11px] font-bold">
                      <Zap className="h-3.5 w-3.5 text-amber-300" />
                      <span>
                        {language === "en" ? "Graphs & Live Demo" : "গ্রাফ ও লাইভ ডেমো"}
                      </span>
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg sm:text-xl font-black text-white group-hover:text-sky-200 transition-colors">
                      {language === "en"
                        ? "AI Assistant Features & Usage Guide"
                        : "এআই অ্যাসিস্ট্যান্ট এর বৈশিষ্ট্য ও ব্যবহারবিধি"}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-[13px] text-slate-200/90 leading-relaxed">
                      {language === "en"
                        ? "Understand every feature with visual graphs — Google Gemini Bangla explanations, 5 quick chips (MCQ/CQ/Formulas), Book-Wide RAG clickable page citations, live daily quota countdown & 5-layer DRM security."
                        : "গ্রাফ ও লাইভ ডেমোর মাধ্যমে জানুন — Google Gemini সহজ বাংলা ব্যাখ্যা, ৫টি কুইক চিপ (সূত্র, ৩টি MCQ, CQ, শব্দার্থ), পুরো বই RAG ক্লিকেবল সাইটেশন, লাইভ কোটা কাউন্টডাউন ও ৫-স্তরের DRM নিরাপত্তা।"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F172A]/90 border border-sky-500/40 text-[11px] font-bold text-sky-200">
                      <Sparkles className="h-3 w-3 text-emerald-400" />
                      <span>{language === "en" ? "5 Quick Chips" : "৫টি কুইক চিপ"}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B836C] border border-emerald-400/70 text-[11px] font-bold text-white">
                      <BookOpen className="h-3 w-3" />
                      <span>{language === "en" ? "Book-Wide RAG" : "পুরো বই RAG সাইটেশন"}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F172A]/90 border border-slate-600/80 text-[11px] font-bold text-amber-200">
                      <Clock className="h-3 w-3 text-amber-300" />
                      <span>{language === "en" ? "Quota Countdown" : "লাইভ কোটা ও কাউন্টডাউন"}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F172A]/90 border border-slate-600/80 text-[11px] font-bold text-emerald-200">
                      <ShieldCheck className="h-3 w-3 text-emerald-300" />
                      <span>{language === "en" ? "5-Layer DRM" : "৫-স্তরের DRM"}</span>
                    </span>
                  </div>
                </div>

                {/* Mini Visual Flow Graph Replica */}
                <div className="lg:w-[340px] shrink-0 rounded-xl bg-slate-950/75 border border-white/10 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-300">
                    <span>{language === "en" ? "Mini Flow Graph" : "কাজের প্রবাহ গ্রাফ"}</span>
                    <span className="text-emerald-300 font-mono">Gemini 3.5</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold">
                    <div className="rounded-lg bg-slate-800/90 border border-slate-700 py-2 px-1 text-slate-100">
                      {language === "en" ? "Ask" : "প্রশ্ন"}
                    </div>
                    <div className="rounded-lg bg-sky-900/70 border border-sky-500/40 py-2 px-1 text-sky-200">
                      RAG
                    </div>
                    <div className="rounded-lg bg-emerald-900/70 border border-emerald-500/40 py-2 px-1 text-emerald-200">
                      AI
                    </div>
                    <div className="rounded-lg bg-teal-700/80 border border-emerald-300/40 py-2 px-1 text-white">
                      {language === "en" ? "Cite" : "সাইট"}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                      <span>Cosine 65%</span>
                      <span>Keyword 35%</span>
                    </div>
                    <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-800">
                      <div className="bg-sky-400" style={{ width: "65%" }} />
                      <div className="bg-emerald-400" style={{ width: "35%" }} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative flex items-center justify-between pt-2 border-t border-white/10">
                <span className="text-[11px] text-sky-200/85 font-semibold">
                  {language === "en"
                    ? "Includes architecture flow, RAG score & quota simulator"
                    : "আর্কিটেকচার ফ্লো, RAG গ্রাফ, কোটা সিমুলেটর ও লাইভ ডেমো দেখুন"}
                </span>
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 group-hover:bg-sky-500 border border-sky-300/50 text-white text-xs font-extrabold shadow-[0_3px_0_0_#0c4a6e] transition-all whitespace-nowrap shrink-0">
                  <span>
                    {language === "en" ? "View Graphs & Guide" : "বিস্তারিত ও গ্রাফ দেখুন"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </Link>

            {/* Priority 2 (Featured Clickable Card): Smart Reader Features & Usage Guide */}
            <Link
              href="/reader-features"
              className="group md:col-span-2 lg:col-span-2 relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#101B2B] via-[#0F2434] to-[#075E59] p-6 border border-emerald-500/40 shadow-md hover:shadow-xl hover:border-emerald-400 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-5"
            >
              <div
                className="absolute inset-0 pointer-events-none opacity-60"
                style={{
                  background:
                    "radial-gradient(ellipse 65% 60% at 92% 18%, rgba(20, 184, 154, 0.30) 0%, transparent 65%)",
                }}
              />
              <div className="relative space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="h-12 w-12 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
                    <Headphones className="h-6 w-6 stroke-[2.5]" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-emerald-300/30 text-emerald-200 text-[11px] font-bold">
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    <span>
                      {language === "en" ? "Interactive Guide" : "লাইভ ডেমো ও নির্দেশনা"}
                    </span>
                  </span>
                </div>

                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white group-hover:text-emerald-200 transition-colors">
                    {language === "en"
                      ? "Smart Reader Features & Usage Guide"
                      : "স্মার্ট রিডারের বৈশিষ্ট্য ও ব্যবহারবিধি"}
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-[13px] text-slate-200/90 leading-relaxed max-w-xl">
                    {language === "en"
                      ? "Tap here to explore every reader button step-by-step — 5 eye-comfort themes, mobile Reflow, male & female HD audio, Teacher Whiteboard, Dialogue Duet, Revision Flashcards & Encrypted Offline Vault."
                      : "এখানে ক্লিক করে রিডারের প্রতিটি বাটনের কাজ ধাপে ধাপে জানুন — ৫টি চোখের-আরামদায়ক থিম, মোবাইল রিফ্লো, নারী ও পুরুষ HD অডিও, টিচার হোয়াইটবোর্ড, কথোপকথন ডুয়েট, রিভিশন ফ্ল্যাশকার্ড ও অফলাইন ভল্ট।"}
                  </p>
                </div>

                {/* Mini dark-glass reader button replicas */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F172A]/90 border border-slate-600/80 text-[11px] font-bold text-white shadow-[0_2px_0_0_#020617]">
                    <WrapText className="h-3 w-3 text-emerald-400" />
                    <span>{language === "en" ? "Reflow" : "রিফ্লো"}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F172A]/90 border border-slate-600/80 text-[11px] font-bold text-white shadow-[0_2px_0_0_#020617]">
                    <Palette className="h-3 w-3 text-emerald-400" />
                    <span>{language === "en" ? "5 Themes" : "৫টি থিম"}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B836C] border border-emerald-400/70 text-[11px] font-bold text-white shadow-[0_2px_0_0_#064e44]">
                    <Headphones className="h-3 w-3 text-white" />
                    <span>{language === "en" ? "Male & Female HD Audio" : "নারী ও পুরুষ HD অডিও"}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F172A]/90 border border-slate-600/80 text-[11px] font-bold text-white shadow-[0_2px_0_0_#020617]">
                    <BookOpen className="h-3 w-3 text-emerald-400" />
                    <span>{language === "en" ? "TOC & Notes" : "সূচিপত্র ও নোট"}</span>
                  </span>
                </div>
              </div>

              <div className="relative flex items-center justify-between pt-2 border-t border-white/10">
                <span className="text-[11px] text-emerald-200/80 font-semibold">
                  {language === "en"
                    ? "Try live demos before purchasing"
                    : "কেনার আগেই প্রতিটি ফিচারের লাইভ ডেমো দেখুন"}
                </span>
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B836C] group-hover:bg-[#10a386] border border-emerald-400/50 text-white text-xs font-extrabold shadow-[0_3px_0_0_#064e44] transition-all whitespace-nowrap shrink-0">
                  <span>
                    {language === "en" ? "View Full Guide" : "সম্পূর্ণ বৈশিষ্ট্য দেখুন"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </Link>

            {/* Feature 3: Clean In-Platform DRM (Emerald Jewel Card) */}
            <div className="group relative overflow-hidden p-6 rounded-2xl bg-gradient-to-br from-[#071F1B] via-[#0B2D28] to-[#065F52] border border-emerald-400/35 shadow-md hover:shadow-xl hover:border-emerald-300/70 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div
                className="absolute inset-0 pointer-events-none opacity-65"
                style={{
                  background:
                    "radial-gradient(ellipse 65% 55% at 92% 14%, rgba(52, 211, 153, 0.28) 0%, transparent 65%)",
                }}
              />
              <div className="relative space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-12 w-12 rounded-xl bg-emerald-400/20 border border-emerald-300/40 text-emerald-300 flex items-center justify-center shadow-inner">
                    <ShieldCheck className="h-6 w-6 stroke-[2.5]" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 border border-emerald-300/30 text-emerald-200 text-[10px] font-bold">
                    {language === "en" ? "Watermark-Free" : "ওয়াটারমার্ক-মুক্ত"}
                  </span>
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white group-hover:text-emerald-200 transition-colors">
                    {t("features_drm_title")}
                  </h3>
                  <p className="mt-1.5 text-xs text-emerald-50/80 leading-relaxed">
                    {t("features_drm_desc")}
                  </p>
                </div>
              </div>
              <div className="relative flex flex-wrap items-center gap-1.5 pt-3 border-t border-white/10">
                <span className="px-2 py-0.5 rounded-full bg-slate-950/55 border border-emerald-400/30 text-[10px] font-bold text-emerald-200">
                  {language === "en" ? "HD Canvas" : "HD ক্যানভাস"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-950/55 border border-emerald-400/30 text-[10px] font-bold text-emerald-200">
                  AES-256
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-950/55 border border-emerald-400/30 text-[10px] font-bold text-emerald-200">
                  {language === "en" ? "Anti-Capture" : "অ্যান্টি-ক্যাপচার"}
                </span>
              </div>
            </div>

            {/* Feature 4: Smart 2-Device Sync (Royal Blue Jewel Card) */}
            <div className="group relative overflow-hidden p-6 rounded-2xl bg-gradient-to-br from-[#0B1730] via-[#10254D] to-[#1E40AF] border border-sky-400/35 shadow-md hover:shadow-xl hover:border-sky-300/70 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div
                className="absolute inset-0 pointer-events-none opacity-65"
                style={{
                  background:
                    "radial-gradient(ellipse 65% 55% at 92% 14%, rgba(56, 189, 248, 0.30) 0%, transparent 65%)",
                }}
              />
              <div className="relative space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-12 w-12 rounded-xl bg-sky-400/20 border border-sky-300/40 text-sky-200 flex items-center justify-center shadow-inner">
                    <Smartphone className="h-6 w-6 stroke-[2.5]" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 border border-sky-300/30 text-sky-200 text-[10px] font-bold">
                    {language === "en" ? "Cloud Sync" : "রিয়েলটাইম সিঙ্ক"}
                  </span>
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white group-hover:text-sky-200 transition-colors">
                    {t("features_sync_title")}
                  </h3>
                  <p className="mt-1.5 text-xs text-sky-50/80 leading-relaxed">
                    {t("features_sync_desc")}
                  </p>
                </div>
              </div>
              <div className="relative flex flex-wrap items-center gap-1.5 pt-3 border-t border-white/10">
                <span className="px-2 py-0.5 rounded-full bg-slate-950/55 border border-sky-400/30 text-[10px] font-bold text-sky-200">
                  {language === "en" ? "Mobile" : "মোবাইল"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-950/55 border border-sky-400/30 text-[10px] font-bold text-sky-200">
                  {language === "en" ? "Laptop" : "ল্যাপটপ"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-950/55 border border-sky-400/30 text-[10px] font-bold text-sky-200">
                  {language === "en" ? "Offline Vault" : "অফলাইন ভল্ট"}
                </span>
              </div>
            </div>

            {/* Feature 5: Instant bKash Unlock (Magenta/Rose Jewel Card) */}
            <div className="group relative overflow-hidden p-6 rounded-2xl bg-gradient-to-br from-[#240B1A] via-[#3B1028] to-[#9D174D] border border-pink-400/40 shadow-md hover:shadow-xl hover:border-pink-300/75 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div
                className="absolute inset-0 pointer-events-none opacity-65"
                style={{
                  background:
                    "radial-gradient(ellipse 65% 55% at 92% 14%, rgba(244, 114, 182, 0.30) 0%, transparent 65%)",
                }}
              />
              <div className="relative space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-12 w-12 rounded-xl bg-pink-400/20 border border-pink-300/40 text-pink-200 flex items-center justify-center shadow-inner">
                    <Zap className="h-6 w-6 stroke-[2.5]" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 border border-pink-300/30 text-pink-100 text-[10px] font-bold">
                    {language === "en" ? "Auto Verify" : "তাৎক্ষণিক আনলক"}
                  </span>
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white group-hover:text-pink-200 transition-colors">
                    {t("features_bkash_title")}
                  </h3>
                  <p className="mt-1.5 text-xs text-pink-50/85 leading-relaxed">
                    {t("features_bkash_desc")}
                  </p>
                </div>
              </div>
              <div className="relative flex flex-wrap items-center gap-1.5 pt-3 border-t border-white/10">
                <span className="px-2 py-0.5 rounded-full bg-[#E2136E]/80 border border-pink-300/40 text-[10px] font-bold text-white">
                  bKash
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-950/55 border border-pink-300/35 text-[10px] font-bold text-pink-100">
                  Nagad
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-950/55 border border-pink-300/35 text-[10px] font-bold text-pink-100">
                  {language === "en" ? "Zero Wait" : "কোনো অপেক্ষা নয়"}
                </span>
              </div>
            </div>

            {/* Feature 6: Reading Progress Tracker (Warm Amber Jewel Card) */}
            <div className="group relative overflow-hidden p-6 rounded-2xl bg-gradient-to-br from-[#1F1507] via-[#33210B] to-[#92400E] border border-amber-400/40 shadow-md hover:shadow-xl hover:border-amber-300/75 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div
                className="absolute inset-0 pointer-events-none opacity-65"
                style={{
                  background:
                    "radial-gradient(ellipse 65% 55% at 92% 14%, rgba(251, 191, 36, 0.28) 0%, transparent 65%)",
                }}
              />
              <div className="relative space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-12 w-12 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-200 flex items-center justify-center shadow-inner">
                    <Clock className="h-6 w-6 stroke-[2.5]" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 border border-amber-300/30 text-amber-100 text-[10px] font-bold">
                    {language === "en" ? "Live Tracker" : "ক্লাউড ট্র্যাকার"}
                  </span>
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white group-hover:text-amber-200 transition-colors">
                    {t("features_progress_title")}
                  </h3>
                  <p className="mt-1.5 text-xs text-amber-50/85 leading-relaxed">
                    {t("features_progress_desc")}
                  </p>
                </div>
              </div>
              <div className="relative space-y-1.5 pt-3 border-t border-white/10">
                <div className="flex items-center justify-between text-[10px] font-bold text-amber-200">
                  <span>{language === "en" ? "Page 42 · Streak 7d" : "পৃষ্ঠা ৪২ • ৭ দিন স্ট্রিক"}</span>
                  <span className="font-mono text-amber-100">68%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-950/60 overflow-hidden border border-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300"
                    style={{ width: "68%" }}
                  />
                </div>
              </div>
            </div>

          </div>

        </div>
      </section>


      {/* =========================================================================
          4. BY THE NUMBERS / IMPACT STATS (Dynamic or 10MS Style Dark Stat Banner)
          ========================================================================= */}
      {statsData?.enabled !== false && (
        <section
          className={`relative text-white py-12 sm:py-16 ${
            statsData?.theme_style === "emerald"
              ? "bg-gradient-to-r from-emerald-950 via-[#064e3b] to-emerald-950 border-y border-emerald-500/20"
              : statsData?.theme_style === "cards"
              ? "bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 border-y border-slate-800"
              : "bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 border-y border-slate-800"
          }`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {(() => {
              const displaySectionTitle =
                language === "en"
                  ? statsData?.section_title_en?.trim() ||
                    (statsData?.section_title
                      ? tc(statsData.section_title) !== statsData.section_title
                        ? tc(statsData.section_title)
                        : "Our Platform in Numbers"
                      : "")
                  : statsData?.section_title;
              const displaySectionSubtitle =
                language === "en"
                  ? statsData?.section_subtitle_en?.trim() ||
                    (statsData?.section_subtitle
                      ? tc(statsData.section_subtitle) !== statsData.section_subtitle
                        ? tc(statsData.section_subtitle)
                        : "Trusted digital reading experience for students across Bangladesh"
                      : "")
                  : statsData?.section_subtitle;

              return (displaySectionTitle || displaySectionSubtitle) ? (
                <div className="text-center max-w-2xl mx-auto mb-10">
                  {displaySectionTitle && (
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                      {displaySectionTitle}
                    </h2>
                  )}
                  {displaySectionSubtitle && (
                    <p className="mt-2 text-sm text-slate-300 font-medium">
                      {displaySectionSubtitle}
                    </p>
                  )}
                </div>
              ) : null;
            })()}

            {(() => {
              const items =
                statsData && Array.isArray(statsData.items)
                  ? statsData.items.filter((it: any) => it.is_active !== false)
                  : [
                      { id: "1", value: "১০ লক্ষ+", value_en: "10 Lakh+", label: t("stat_active_readers"), label_en: t("stat_active_readers"), icon: "users" },
                      { id: "2", value: "৫,০০০+", value_en: "5,000+", label: t("stat_ebook_catalog"), label_en: t("stat_ebook_catalog"), icon: "book" },
                      { id: "3", value: "৯৯.৯%", value_en: "99.9%", label: t("stat_uptime"), label_en: t("stat_uptime"), icon: "shield" },
                      { id: "4", value: "৪.৯ ★", value_en: "4.9 ★", label: t("stat_rating"), label_en: t("stat_rating"), icon: "star" },
                    ];

              const gridClass =
                items.length === 1
                  ? "grid grid-cols-1 max-w-sm mx-auto"
                  : items.length === 2
                  ? "grid grid-cols-2 max-w-lg mx-auto gap-6"
                  : items.length === 3
                  ? "grid grid-cols-1 sm:grid-cols-3 max-w-4xl mx-auto gap-6"
                  : items.length === 4
                  ? "grid grid-cols-2 md:grid-cols-4 max-w-6xl mx-auto gap-6"
                  : "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 max-w-7xl mx-auto gap-6";

              const isCardTheme = statsData?.theme_style === "cards";
              const colors = [
                "text-emerald-400",
                "text-amber-400",
                "text-blue-400",
                "text-rose-400",
                "text-purple-400",
                "text-cyan-400",
              ];

              return (
                <div className={`${gridClass} text-center`}>
                  {items.map((it: any, i: number) => {
                    const IconComp = it.icon && STAT_ICON_MAP[it.icon] ? STAT_ICON_MAP[it.icon] : null;
                    const displayValue =
                      language === "en"
                        ? it.value_en?.trim() || toEnglishStatValue(it.value)
                        : it.value;
                    const displayLabel =
                      language === "en"
                        ? it.label_en?.trim() || tc(it.label)
                        : it.label;

                    return (
                      <div
                        key={it.id || i}
                        className={
                          isCardTheme
                            ? "bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-sm hover:border-emerald-500/40 transition-all shadow-lg flex flex-col items-center justify-center"
                            : "p-4 flex flex-col items-center justify-center"
                        }
                      >
                        {IconComp && (
                          <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center mb-3">
                            <IconComp className={`w-5 h-5 ${colors[i % colors.length]}`} />
                          </div>
                        )}
                        <div
                          className={`text-3xl sm:text-4xl lg:text-5xl font-black ${
                            colors[i % colors.length]
                          } mb-1 tracking-tight`}
                        >
                          {displayValue}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-300 font-semibold">{displayLabel}</p>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </section>
      )}


      {/* =========================================================================
          5. STUDENT TESTIMONIALS (Dynamic CMS + Admin Moderated Reviews)
          ========================================================================= */}
      <TestimonialsSection cmsSetting={testimonialsConfig} />


      {/* =========================================================================
          5.5 TEACHER & AUTHOR RECRUITMENT BANNER
          ========================================================================= */}
      <section className="py-10 sm:py-12 bg-gradient-to-r from-[#F0FAF7] via-white to-emerald-50/70 border-t border-emerald-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-white border border-emerald-200/80 shadow-sm p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#075E59] text-[11px] font-bold">
                <UserCheck className="h-3.5 w-3.5" />
                <span>
                  {language === "en"
                    ? "For Teachers, Authors & Publishers"
                    : "শিক্ষক, লেখক ও প্রকাশকদের জন্য"}
                </span>
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                {language === "en"
                  ? "Teach or Publish E-Books on Porasuna.com"
                  : "আপনি কি একজন শিক্ষক বা লেখক? পড়াশুনা.com-এ যুক্ত হোন"}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {language === "en"
                  ? "Publish DRM-protected digital books, share your study guides with thousands of students, and earn transparent royalties & referral commissions."
                  : "আপনার লেখা বই, লেকচার নোট বা গাইড নিরাপদ DRM সুরক্ষায় প্রকাশ করুন এবং শিক্ষার্থীদের মাঝে ছড়িয়ে দিয়ে নিয়মিত রয়্যালটি ও পার্টনার কমিশন উপার্জন করুন।"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/register?type=TEACHER"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b836c] hover:bg-[#075E59] text-white text-xs font-bold shadow-xs transition"
              >
                <GraduationCap className="h-4 w-4" />
                <span>
                  {language === "en" ? "Register as Teacher" : "শিক্ষক হিসেবে নিবন্ধন"}
                </span>
              </Link>
              <Link
                href="/register?type=AUTHOR"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition"
              >
                <PenTool className="h-4 w-4" />
                <span>
                  {language === "en" ? "Register as Author" : "লেখক হিসেবে নিবন্ধন"}
                </span>
              </Link>
              <Link
                href="/partner/apply"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition"
              >
                <span>{language === "en" ? "Apply Portal" : "আবেদন পোর্টাল"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>


      {/* =========================================================================
          6. BOTTOM CALL TO ACTION BANNER (10MS Styled)
          ========================================================================= */}
      <section className="bg-gradient-to-tr from-[#0F172A] via-[#1E293B] to-[#0F172A] text-white py-14 sm:py-16 text-center border-t border-slate-800">
        <div className="max-w-4xl mx-auto px-4">
          <h2 className="text-2xl sm:text-4xl font-extrabold mb-3">
            {t("cta_title")}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto mb-8">
            {t("cta_sub")}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/register"
              className="w-full sm:w-auto px-8 py-3 rounded-full bg-[#0b836c] hover:bg-[#075E59] text-white font-bold text-sm shadow-xl shadow-emerald-950/40 hover:scale-105 transition"
            >
              {t("cta_register")}
            </Link>
            <Link
              href="/ebooks"
              className="w-full sm:w-auto px-8 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-sm border border-white/20 transition"
            >
              {t("cta_catalog")}
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}
