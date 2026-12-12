import {
  Flame,
  Sparkles,
  Zap,
  Star,
  Award,
  BookOpen,
  Stethoscope,
  Landmark,
  GraduationCap,
  FileText,
  Layers,
  Trophy,
  Target,
  type LucideIcon,
} from "lucide-react";

export type SlideBadgeIconKey = "flame" | "sparkles" | "zap" | "star" | "award" | "book";
export type GradeCardIconKey =
  | "stethoscope"
  | "landmark"
  | "graduation"
  | "file"
  | "book"
  | "layers"
  | "trophy"
  | "target"
  | "sparkles";

export interface SlideItem {
  id: string;
  name: string;
  badge_text: string;
  is_active: boolean;
  bg_color: string;
  radial_gradient: string;
  badge_border?: string;
  badge_icon?: SlideBadgeIconKey;
}

export interface GradeCardItem {
  id: string;
  title: string;
  sub: string;
  is_active: boolean;
  circle_center_text: string;
  query: string;
  icon_key?: GradeCardIconKey;
  circle_bg?: string;
  badge_class?: string;
}

export interface HeroCtaConfig {
  text: string;
  text_en: string;
  href: string;
  is_visible: boolean;
}

export interface HeroCmsPayload {
  autoplay_seconds: number;
  hero_title: string;
  hero_subtitle: string;
  hero_title_en?: string;
  hero_subtitle_en?: string;
  primary_cta?: HeroCtaConfig;
  secondary_cta?: HeroCtaConfig;
  slides: SlideItem[];
  grade_cards: GradeCardItem[];
}

export const SLIDE_ICON_MAP: Record<SlideBadgeIconKey, LucideIcon> = {
  flame: Flame,
  sparkles: Sparkles,
  zap: Zap,
  star: Star,
  award: Award,
  book: BookOpen,
};

export const GRADE_CARD_ICON_MAP: Record<GradeCardIconKey, LucideIcon> = {
  stethoscope: Stethoscope,
  landmark: Landmark,
  graduation: GraduationCap,
  file: FileText,
  book: BookOpen,
  layers: Layers,
  trophy: Trophy,
  target: Target,
  sparkles: Sparkles,
};

export const BADGE_STYLE_PRESETS = [
  {
    id: "crimson",
    label: "ক্রিমসন রেড",
    badge_border: "border-red-800/40 bg-red-950/50 text-red-300",
    dot: "bg-rose-500",
  },
  {
    id: "emerald",
    label: "এমারেল্ড গ্রিন",
    badge_border: "border-emerald-800/40 bg-emerald-950/50 text-emerald-300",
    dot: "bg-emerald-500",
  },
  {
    id: "indigo",
    label: "রয়্যাল ইন্ডিগো",
    badge_border: "border-indigo-800/40 bg-indigo-950/50 text-indigo-300",
    dot: "bg-indigo-500",
  },
  {
    id: "sky",
    label: "স্কাই ব্লু",
    badge_border: "border-sky-800/40 bg-sky-950/50 text-sky-300",
    dot: "bg-sky-500",
  },
  {
    id: "amber",
    label: "গোল্ডেন অ্যাম্বার",
    badge_border: "border-amber-700/40 bg-amber-950/50 text-amber-300",
    dot: "bg-amber-500",
  },
];

export const SLIDE_GRADIENT_PRESETS = [
  {
    id: "cosmic-crimson",
    label: "কসমিক ক্রিমসন",
    bg_color: "#07080D",
    glow_color: "#e11d48",
    radial_gradient:
      "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(225, 29, 72, 0.38) 0%, rgba(185, 28, 28, 0.14) 45%, rgba(5, 150, 105, 0.06) 65%, rgba(7, 8, 13, 0.98) 85%)",
    badge_border: "border-red-800/40 bg-red-950/50 text-red-300",
    badge_icon: "flame" as SlideBadgeIconKey,
  },
  {
    id: "emerald-scholar",
    label: "এমারেল্ড স্কলার",
    bg_color: "#04110B",
    glow_color: "#10b981",
    radial_gradient:
      "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(16, 185, 129, 0.35) 0%, rgba(5, 150, 105, 0.18) 45%, rgba(14, 116, 144, 0.08) 65%, rgba(4, 17, 11, 0.98) 85%)",
    badge_border: "border-emerald-800/40 bg-emerald-950/50 text-emerald-300",
    badge_icon: "sparkles" as SlideBadgeIconKey,
  },
  {
    id: "royal-aurora",
    label: "রয়্যাল অরোরা",
    bg_color: "#090A1A",
    glow_color: "#6366f1",
    radial_gradient:
      "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(99, 102, 241, 0.38) 0%, rgba(139, 92, 246, 0.20) 45%, rgba(6, 182, 212, 0.08) 65%, rgba(9, 10, 26, 0.98) 85%)",
    badge_border: "border-indigo-800/40 bg-indigo-950/50 text-indigo-300",
    badge_icon: "zap" as SlideBadgeIconKey,
  },
  {
    id: "ocean-cyan",
    label: "ওশান সায়ান",
    bg_color: "#06101C",
    glow_color: "#0ea5e9",
    radial_gradient:
      "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(14, 165, 233, 0.36) 0%, rgba(2, 132, 199, 0.16) 45%, rgba(6, 182, 212, 0.07) 65%, rgba(6, 16, 28, 0.98) 85%)",
    badge_border: "border-sky-800/40 bg-sky-950/50 text-sky-300",
    badge_icon: "star" as SlideBadgeIconKey,
  },
  {
    id: "sunset-amber",
    label: "সানসেট অ্যাম্বার",
    bg_color: "#120A05",
    glow_color: "#f59e0b",
    radial_gradient:
      "radial-gradient(ellipse 75% 55% at 50% 25%, rgba(245, 158, 11, 0.34) 0%, rgba(217, 119, 6, 0.16) 45%, rgba(225, 29, 72, 0.07) 65%, rgba(18, 10, 5, 0.98) 85%)",
    badge_border: "border-amber-700/40 bg-amber-950/50 text-amber-300",
    badge_icon: "award" as SlideBadgeIconKey,
  },
];

export const CARD_THEME_PRESETS = [
  {
    id: "rose",
    label: "রোস/মেডিকেল",
    circle_bg: "from-rose-500 via-red-600 to-pink-500",
    badge_class: "bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-rose-900/40",
    previewSwatch: "bg-gradient-to-r from-rose-500 to-pink-500",
  },
  {
    id: "blue",
    label: "ব্লু/ভার্সিটি",
    circle_bg: "from-blue-600 via-indigo-600 to-cyan-500",
    badge_class: "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-blue-900/40",
    previewSwatch: "bg-gradient-to-r from-blue-600 to-cyan-500",
  },
  {
    id: "purple",
    label: "পার্পল/HSC",
    circle_bg: "from-blue-500 via-indigo-600 to-purple-600",
    badge_class: "bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-purple-900/30",
    previewSwatch: "bg-gradient-to-r from-indigo-600 to-purple-600",
  },
  {
    id: "amber",
    label: "অ্যাম্বার/SSC",
    circle_bg: "from-amber-500 via-orange-600 to-red-500",
    badge_class: "bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-orange-900/30",
    previewSwatch: "bg-gradient-to-r from-amber-500 to-orange-600",
  },
  {
    id: "emerald",
    label: "এমারেল্ড/ক্লাস",
    circle_bg: "from-emerald-500 to-teal-700",
    badge_class: "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-emerald-900/30",
    previewSwatch: "bg-gradient-to-r from-emerald-500 to-teal-600",
  },
];

export const DEFAULT_PRIMARY_CTA: HeroCtaConfig = {
  text: "ই-বুক সমূহ দেখুন",
  text_en: "Explore E-Books",
  href: "/ebooks",
  is_visible: true,
};

export const DEFAULT_SECONDARY_CTA: HeroCtaConfig = {
  text: "আমার লাইব্রেরি",
  text_en: "My Library",
  href: "/library",
  is_visible: true,
};

/**
 * Infers missing `icon_key`, `circle_bg`, and `badge_class` for legacy DB grade_cards
 * saved before icon_key persistence was introduced.
 */
export function inferGradeCardDefaults(
  card: Partial<GradeCardItem>,
  index: number = 0
): {
  icon_key: GradeCardIconKey;
  circle_bg: string;
  badge_class: string;
} {
  const id = String(card.id || "").toLowerCase();
  const hay = `${id} ${card.query || ""} ${card.title || ""} ${card.sub || ""}`.toLowerCase();

  let fallbackIcon: GradeCardIconKey = "book";
  let themeIdx = index % CARD_THEME_PRESETS.length;

  if (id === "medical-27" || /(medical|মেডিকেল)/.test(hay)) {
    fallbackIcon = "stethoscope";
    themeIdx = 0;
  } else if (id === "varsity-27" || /(varsity|বিশ্ববিদ্যাল)/.test(hay)) {
    fallbackIcon = "landmark";
    themeIdx = 1;
  } else if (id === "hsc-28" || /(hsc|এইচএসসি)/.test(hay)) {
    fallbackIcon = "graduation";
    themeIdx = 2;
  } else if (id === "ssc-27" || /(ssc|দশম|class.?10)/.test(hay)) {
    fallbackIcon = "file";
    themeIdx = 3;
  } else if (id === "class-9" || /(নবম|৯ম|class.?9)/.test(hay)) {
    fallbackIcon = "book";
    themeIdx = 4;
  } else if (/(class.?[5678]|৬ষ্ঠ|৭ম|৮ম|৫ম|৬৭৮|ফাউন্ডেশন)/.test(hay)) {
    fallbackIcon = "layers";
    themeIdx = 4;
  }

  const preset = CARD_THEME_PRESETS[themeIdx] || CARD_THEME_PRESETS[0];
  return {
    icon_key: (card.icon_key && GRADE_CARD_ICON_MAP[card.icon_key] ? card.icon_key : fallbackIcon),
    circle_bg: card.circle_bg || preset.circle_bg,
    badge_class: card.badge_class || preset.badge_class,
  };
}

/**
 * Infers missing `badge_icon` for legacy hero slides.
 */
export function inferSlideIconKey(
  slide: Partial<SlideItem>,
  index: number = 0
): SlideBadgeIconKey {
  if (slide.badge_icon && SLIDE_ICON_MAP[slide.badge_icon]) {
    return slide.badge_icon;
  }
  const order: SlideBadgeIconKey[] = ["flame", "sparkles", "zap", "star", "award", "book"];
  return order[index % order.length];
}

export function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace("#", "").trim();
  const full =
    normalized.length === 3
      ? normalized
          .split("")
          .map((c) => c + c)
          .join("")
      : normalized;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(16, 185, 129, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function buildRadialGradientFromHex(glowHex: string, baseHex: string): string {
  return `radial-gradient(ellipse 75% 55% at 50% 25%, ${hexToRgba(glowHex, 0.38)} 0%, ${hexToRgba(
    glowHex,
    0.16
  )} 45%, ${hexToRgba(baseHex, 0.98)} 85%)`;
}

/**
 * Unified category filter matcher shared across homepage & `/ebooks` catalog.
 * Strictly matches against the book's assigned category (`category_slug` / `category_name`)
 * and class-level aliases (e.g. class-9/10 -> ssc), never bleeding via book title keywords.
 */
export function matchesEBookCategory(book: any, rawCategory: string): boolean {
  const cat = (rawCategory || "all").trim().toLowerCase();
  if (!cat || cat === "all") return true;

  const catName = String(book?.category_name || book?.category?.name || "").trim().toLowerCase();
  const catSlug = String(book?.category_slug || book?.category?.slug || "").trim().toLowerCase();
  if (!catSlug && !catName) return false;

  if (catSlug === cat || catName === cat) {
    return true;
  }

  const catHaystack = `${catName} ${catSlug}`;
  if (cat.includes("medical") && /(মেডিকেল|medical)/.test(catHaystack)) {
    return true;
  }
  if (cat.includes("varsity") && /(বিশ্ববিদ্যালয়|বিশ্ববিদ্যালয়|varsity)/.test(catHaystack)) {
    return true;
  }
  if ((cat.includes("hsc") || cat.includes("class-11") || cat.includes("class-12")) && /(এইচএসসি|hsc|একাদশ|দ্বাদশ)/.test(catHaystack)) {
    return true;
  }
  if ((cat.includes("ssc") || cat.includes("class-9") || cat.includes("class-10") || cat === "9" || cat === "10") && /(এসএসসি|ssc|নবম|৯ম|দশম)/.test(catHaystack)) {
    return true;
  }
  if (
    (cat.includes("class-5") || cat.includes("class-6") || cat.includes("class-7") || cat.includes("class-8")) &&
    /(৬ষ্ঠ|৭ম|৮ম|৫ম|ফাউন্ডেশন|foundation|class.?[5678])/.test(catHaystack)
  ) {
    return true;
  }

  return false;
}
