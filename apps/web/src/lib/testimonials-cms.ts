export type TestimonialThemeStyle = "cards" | "spotlight" | "dark";
export type TestimonialAvatarColor = "emerald" | "blue" | "purple" | "amber" | "rose" | "teal";
export type TestimonialStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface TestimonialsCmsConfig {
  enabled: boolean;
  tag: string;
  tag_en: string;
  title: string;
  title_en: string;
  subtitle: string;
  subtitle_en: string;
  theme_style: TestimonialThemeStyle;
  max_homepage_items: number;
  allow_student_submissions: boolean;
  auto_approve: boolean;
  require_purchase: boolean;
}

export interface StudentTestimonialItem {
  id: string;
  student_name: string;
  student_name_en?: string;
  role_label?: string;
  role_label_en?: string;
  quote: string;
  quote_en?: string;
  rating: number;
  avatar_color: TestimonialAvatarColor;
  status?: TestimonialStatus;
  is_active?: boolean;
  is_featured?: boolean;
  display_order?: number;
  is_student_submitted?: boolean;
  user_identifier?: string | null;
  moderated_by_name?: string | null;
  moderated_at?: string | null;
  rejection_reason?: string;
  created_at?: string;
  created_at_iso?: string;
}

export const DEFAULT_TESTIMONIALS_CONFIG: TestimonialsCmsConfig = {
  enabled: true,
  tag: "পাঠকদের প্রতিক্রিয়া",
  tag_en: "Reader Reviews",
  title: "শিক্ষার্থীরা পড়াশুনা.com নিয়ে কী বলছে?",
  title_en: "What Students Are Saying About Porasuna.com",
  subtitle: "সারা দেশের হাজারো শিক্ষার্থী ও অভিভাবকের বাস্তব অভিজ্ঞতা",
  subtitle_en: "Real reading experiences from students across Bangladesh",
  theme_style: "cards",
  max_homepage_items: 6,
  allow_student_submissions: true,
  auto_approve: false,
  require_purchase: false,
};

export const AVATAR_COLOR_OPTIONS: {
  id: TestimonialAvatarColor;
  label: string;
  badgeClass: string;
  dotClass: string;
}[] = [
  { id: "emerald", label: "এমারেল্ড", badgeClass: "bg-emerald-100 text-[#0b836c]", dotClass: "bg-emerald-500" },
  { id: "blue", label: "ব্লু", badgeClass: "bg-blue-100 text-blue-600", dotClass: "bg-blue-500" },
  { id: "purple", label: "পার্পল", badgeClass: "bg-purple-100 text-purple-600", dotClass: "bg-purple-500" },
  { id: "amber", label: "অ্যাম্বার", badgeClass: "bg-amber-100 text-amber-700", dotClass: "bg-amber-500" },
  { id: "rose", label: "রোজ", badgeClass: "bg-rose-100 text-rose-600", dotClass: "bg-rose-500" },
  { id: "teal", label: "টিল", badgeClass: "bg-teal-100 text-teal-700", dotClass: "bg-teal-500" },
];

export function getAvatarBadgeClass(color?: string): string {
  const found = AVATAR_COLOR_OPTIONS.find((c) => c.id === color);
  return found ? found.badgeClass : AVATAR_COLOR_OPTIONS[0].badgeClass;
}

export function getTestimonialInitials(name: string, lang: "bn" | "en"): string {
  const clean = (name || "").trim();
  if (!clean) return lang === "en" ? "ST" : "শি";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (lang === "en") {
    if (parts.length >= 2) {
      return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }
  // For Bengali, avoid splitting mid-grapheme clusters awkwardly; Array.from handles code points cleanly
  const chars = Array.from(clean.replace(/\s+/g, ""));
  return chars.slice(0, 2).join("");
}
