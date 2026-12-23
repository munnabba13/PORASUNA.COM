"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Phone, Mail, MapPin, ShieldCheck, Clock, GraduationCap, PenTool } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import { BrandLogo } from "@/components/brand/BrandLogo";

interface FooterLinkItem {
  id: string;
  title: string;
  title_en?: string;
  url: string;
}

const DEFAULT_COL2_LINKS: FooterLinkItem[] = [
  { id: "1", title: "এইচএসসি (HSC) প্রস্তুতি", title_en: "HSC Preparation", url: "/ebooks?category=class-6-12" },
  { id: "2", title: "এসএসসি (SSC) পরীক্ষা", title_en: "SSC Examination", url: "/ebooks?category=class-6-12" },
  { id: "3", title: "ক্লাস ৯-১০ গাইডবুক", title_en: "Class 9-10 Guidebooks", url: "/ebooks?category=class-6-12" },
  { id: "4", title: "ক্লাস ৬-৮ সহায়ক বই", title_en: "Class 6-8 Companion Books", url: "/ebooks?category=class-6-12" },
  { id: "5", title: "বিশ্ববিদ্যালয় ভর্তি পরীক্ষা", title_en: "University Admission Exam", url: "/ebooks?category=admission" },
];

const DEFAULT_COL3_LINKS: FooterLinkItem[] = [
  { id: "1", title: "বিজ্ঞান ও গণিত", title_en: "Science & Mathematics", url: "/ebooks?category=science" },
  { id: "2", title: "প্রোগ্রামিং ও আইটি", title_en: "Programming & IT", url: "/ebooks?category=programming" },
  { id: "3", title: "ইসলামি সাহিত্য ও আদর্শ", title_en: "Islamic Literature", url: "/ebooks?category=islamic" },
  { id: "4", title: "উপন্যাস ও গল্পগ্রন্থ", title_en: "Novels & Stories", url: "/ebooks?category=literature" },
  { id: "5", title: "বিসিএস ও ক্যারিয়ার গাইড", title_en: "BCS & Career Guide", url: "/ebooks?category=career" },
];

export function FooterView({
  footerConfig,
  language,
  t,
  tc,
  disableNavigation = false,
}: {
  footerConfig: any;
  language: "bn" | "en";
  t: (key: string) => string;
  tc: (val: string) => string;
  disableNavigation?: boolean;
}) {
  const stopNav = (e: React.MouseEvent) => {
    if (disableNavigation) e.preventDefault();
  };

  /**
   * Resolves a bilingual footer string cleanly:
   * In English mode prefers `<field>_en`, else glossary match via `tc`, else non-Bengali value, else translated fallback `t(key)`.
   */
  const pickText = (bnVal: any, enVal: any, translationKey?: string): string => {
    const bn = typeof bnVal === "string" ? bnVal.trim() : "";
    const en = typeof enVal === "string" ? enVal.trim() : "";
    if (language === "en") {
      if (en) return en;
      if (bn) {
        const glossed = tc(bn);
        if (glossed !== bn && !/[\u0980-\u09FF]/.test(glossed)) return glossed;
        if (!/[\u0980-\u09FF]/.test(bn)) return bn;
      }
      return translationKey ? t(translationKey) : bn;
    }
    return bn || (translationKey ? t(translationKey) : "");
  };

  const col2Links: FooterLinkItem[] =
    Array.isArray(footerConfig?.col2_links) && footerConfig.col2_links.length > 0
      ? footerConfig.col2_links
      : DEFAULT_COL2_LINKS;

  const col3Links: FooterLinkItem[] =
    Array.isArray(footerConfig?.col3_links) && footerConfig.col3_links.length > 0
      ? footerConfig.col3_links
      : DEFAULT_COL3_LINKS;

  const phone = footerConfig?.helpline_phone || "01570263959";
  const email = footerConfig?.support_email || "support@porasuna.com";
  const address = pickText(footerConfig?.office_address, footerConfig?.office_address_en, "footer_address");
  const helplineHours = pickText(footerConfig?.helpline_hours, footerConfig?.helpline_hours_en);
  const rawBrandTitle =
    language === "en"
      ? footerConfig?.brand_title_en?.trim() || t("brand_title")
      : footerConfig?.brand_title || t("brand_title");
  const cleanBrandBase = String(rawBrandTitle).replace(/\.(book|com)$/i, "");

  return (
    <footer className="bg-slate-900 text-slate-300 text-xs border-t border-slate-800">
      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-8">
          {/* Col 1: Brand Info & App Download */}
          <div className="lg:col-span-2 space-y-4">
            <Link href="/" onClick={stopNav} className="inline-flex items-center">
              <BrandLogo
                variant="compact"
                surface="dark"
                size="md"
                title={cleanBrandBase}
              />
            </Link>

            <p className="text-slate-400 text-xs leading-relaxed max-w-sm">
              {pickText(footerConfig?.brand_description, footerConfig?.brand_description_en, "footer_desc")}
            </p>

            <div className="pt-2">
              <span className="text-xs font-bold text-white block mb-2">
                {pickText(footerConfig?.app_title, footerConfig?.app_title_en, "footer_app_title")}
              </span>
              <div className="flex items-center gap-3 flex-wrap">
                <Link
                  href="/download-app"
                  onClick={stopNav}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 border border-emerald-500/40 text-[11px] font-bold text-white flex items-center gap-2 transition"
                >
                  <span>📱</span>
                  <span>
                    {language === "en"
                      ? "Download App (Android & iOS)"
                      : "অ্যাপ ডাউনলোড (Android ও iOS)"}
                  </span>
                </Link>
                {footerConfig?.playstore_url && footerConfig.playstore_url !== "#" ? (
                  <a
                    href={footerConfig.playstore_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={stopNav}
                    className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-300 flex items-center gap-2 cursor-pointer hover:bg-slate-700 transition"
                  >
                    <span className="text-emerald-400 font-bold">Google Play</span>{" "}
                    {pickText(footerConfig?.playstore_text, footerConfig?.playstore_text_en, "footer_playstore")}
                  </a>
                ) : (
                  <span
                    aria-disabled="true"
                    className="px-4 py-2 rounded-xl bg-slate-800/50 border border-slate-700/50 text-[11px] font-semibold text-slate-500 flex items-center gap-2 cursor-not-allowed opacity-70"
                  >
                    <span className="text-emerald-600 font-bold">Google Play</span>{" "}
                    {pickText(footerConfig?.playstore_text, footerConfig?.playstore_text_en, "footer_playstore")}
                  </span>
                )}
                <Link
                  href={footerConfig?.web_reader_url || "/reader"}
                  onClick={stopNav}
                  className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-300 flex items-center gap-2 hover:bg-slate-700 transition"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
                  <span>{pickText(footerConfig?.web_reader_text, footerConfig?.web_reader_text_en, "footer_web_reader")}</span>
                </Link>
                <Link
                  href="/reader-features"
                  onClick={stopNav}
                  className="px-4 py-2 rounded-xl bg-slate-800 border border-emerald-700/50 text-[11px] font-semibold text-emerald-300 flex items-center gap-2 hover:bg-emerald-950/70 transition"
                >
                  <span>✨</span>
                  <span>
                    {language === "en" ? "Reader Features" : "রিডারের বৈশিষ্ট্য"}
                  </span>
                </Link>
              </div>
            </div>

            <div className="pt-2">
              <span className="text-xs font-bold text-white block mb-2">
                {language === "en" ? "Educators & Authors" : "শিক্ষক, লেখক ও পার্টনার"}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <Link
                  href="/register?type=TEACHER"
                  onClick={stopNav}
                  className="px-3 py-1.5 rounded-lg bg-emerald-950/70 border border-emerald-700/50 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-900/70 flex items-center gap-1.5 transition"
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>{language === "en" ? "Teacher Sign Up" : "শিক্ষক হিসেবে নিবন্ধন"}</span>
                </Link>
                <Link
                  href="/register?type=AUTHOR"
                  onClick={stopNav}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 flex items-center gap-1.5 transition"
                >
                  <PenTool className="h-3.5 w-3.5 text-amber-400" />
                  <span>{language === "en" ? "Author Sign Up" : "লেখক হিসেবে নিবন্ধন"}</span>
                </Link>
                <Link
                  href="/partner/apply"
                  onClick={stopNav}
                  className="px-3 py-1.5 rounded-lg bg-slate-800/70 border border-slate-700 text-[11px] font-semibold text-slate-300 hover:text-emerald-300 transition"
                >
                  {language === "en" ? "Partner Portal" : "পার্টনার আবেদন"}
                </Link>
              </div>
            </div>
          </div>

          {/* Col 2: শ্রেণি ও একাডেমি */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">
              {pickText(footerConfig?.col2_title, footerConfig?.col2_title_en, "footer_col_academic")}
            </h4>
            <ul className="space-y-2 text-slate-400">
              {col2Links.map((item, idx) => (
                <li key={item.id || idx}>
                  <Link href={item.url} onClick={stopNav} className="hover:text-emerald-400 transition">
                    {language === "en" ? item.title_en?.trim() || tc(item.title) : item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: বই ক্যাটাগরি */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">
              {pickText(footerConfig?.col3_title, footerConfig?.col3_title_en, "footer_col_categories")}
            </h4>
            <ul className="space-y-2 text-slate-400">
              {col3Links.map((item, idx) => (
                <li key={item.id || idx}>
                  <Link href={item.url} onClick={stopNav} className="hover:text-emerald-400 transition">
                    {language === "en" ? item.title_en?.trim() || tc(item.title) : item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 4: যোগাযোগ ও সহায়তা */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">
              {pickText(footerConfig?.col4_title, footerConfig?.col4_title_en, "footer_col_contact")}
            </h4>
            <div className="space-y-2 text-slate-400">
              <a
                href={`tel:${phone.replace(/\s+/g, "")}`}
                onClick={stopNav}
                className="flex items-center gap-2 hover:text-emerald-400 transition"
              >
                <Phone className="h-4 w-4 text-emerald-400 flex-shrink-0" />
                <span className="font-semibold text-slate-200">{phone}</span>
              </a>

              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-emerald-400 flex-shrink-0" />
                <a href={`mailto:${email}`} onClick={stopNav} className="hover:text-emerald-400 transition truncate">
                  {email}
                </a>
              </div>

              <div className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                <span className="leading-snug">{address}</span>
              </div>

              {helplineHours && (
                <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-0.5">
                  <Clock className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                  <span>{helplineHours}</span>
                </div>
              )}

              {/* Social Links */}
              {(footerConfig?.whatsapp_number || footerConfig?.facebook_url || footerConfig?.youtube_url) && (
                <div className="flex items-center gap-3 pt-3 flex-wrap">
                  {footerConfig?.whatsapp_number && (
                    <a
                      href={"https://wa.me/" + String(footerConfig.whatsapp_number).replace(/\D/g, "")}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={stopNav}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-emerald-400 transition"
                    >
                      <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                      <span>WhatsApp</span>
                    </a>
                  )}
                  {footerConfig?.facebook_url && (
                    <a
                      href={footerConfig.facebook_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={stopNav}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-blue-400 transition"
                    >
                      <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                      <span>Facebook</span>
                    </a>
                  )}
                  {footerConfig?.youtube_url && (
                    <a
                      href={footerConfig.youtube_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={stopNav}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-red-400 transition"
                    >
                      <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M23.495 6.205a3.007 3.007 0 00-2.088-2.088c-1.87-.501-9.396-.501-9.396-.501s-7.507-.01-9.396.501A3.007 3.007 0 00.527 6.205a31.247 31.247 0 00-.522 5.805 31.247 31.247 0 00.522 5.783 3.007 3.007 0 002.088 2.088c1.868.502 9.396.502 9.396.502s7.506 0 9.396-.502a3.007 3.007 0 002.088-2.088 31.247 31.247 0 00.5-5.783 31.247 31.247 0 00-.5-5.805zM9.609 15.601V8.408l6.264 3.602z"/></svg>
                      <span>YouTube</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 text-slate-400 space-y-1">
              <div>
                <Link href={footerConfig?.policy_link1_url || "/devices"} onClick={stopNav} className="hover:text-emerald-400 transition">
                  {pickText(footerConfig?.policy_link1_text, footerConfig?.policy_link1_text_en, "footer_policy_device")}
                </Link>
              </div>
              <div>
                <Link href={footerConfig?.policy_link2_url || "/orders"} onClick={stopNav} className="hover:text-emerald-400 transition">
                  {pickText(footerConfig?.policy_link2_text, footerConfig?.policy_link2_text_en, "footer_policy_refund")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-slate-800 bg-slate-950/80 py-6 text-center text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>{pickText(footerConfig?.copyright_text, footerConfig?.copyright_text_en, "footer_copyright")}</p>
          <div className="flex items-center gap-4 text-[11px] flex-wrap justify-center">
            <span>{pickText(footerConfig?.badge1_text, footerConfig?.badge1_text_en, "footer_tag_drm")}</span>
            <span>•</span>
            <span>{pickText(footerConfig?.badge2_text, footerConfig?.badge2_text_en, "footer_tag_bkash")}</span>
            <span>•</span>
            <span>{pickText(footerConfig?.badge3_text, footerConfig?.badge3_text_en, "footer_tag_sync")}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function Footer() {
  const pathname = usePathname();
  const { language, t, tc } = useLanguage();
  const { settings } = usePlatformSettings();
  const footerConfig = settings?.frontend_footer_config || null;

  // Hide customer footer in dashboard and reader views
  if (
    pathname?.startsWith("/dashboard") ||
    pathname?.startsWith("/reader") ||
    pathname?.startsWith("/read")
  ) {
    return null;
  }

  return <FooterView footerConfig={footerConfig} language={language} t={t} tc={tc} />;
}
