"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  Search,
  Phone,
  ShoppingBag,
  Menu,
  X,
  ChevronDown,
  Smartphone,
  User,
  LogOut,
  Sparkles,
  BookMarked,
  ArrowRight,
  GraduationCap,
  Headphones,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/lib/language-context";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import {
  AnnouncementConfig,
  getActiveNotices,
  getAnnouncementDismissKey,
} from "@/lib/announcements";
import { NavMoreMenu } from "./NavMoreMenu";
import {
  AdaptiveNavDensity,
  AdaptiveNavItemConfig,
  NAV_DENSITIES,
  NAV_DENSITY_STYLES,
  useAdaptiveNavbar,
} from "./useAdaptiveNavbar";

interface UserProfile {
  id?: string;
  email?: string;
  phone?: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  roles?: string[];
  is_staff?: boolean;
}

function HeaderCategorySync({ onCategoryChange }: { onCategoryChange: (cat: string) => void }) {
  const searchParams = useSearchParams();
  const cat = (searchParams.get("category") || "").trim().toLowerCase();

  useEffect(() => {
    onCategoryChange(cat);
  }, [cat, onCategoryChange]);

  return null;
}

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const [currentCategory, setCurrentCategory] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const { user, cartCount, logout } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  const [langToast, setLangToast] = useState<string | null>(null);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const profileDropdownRef = useRef<HTMLDivElement>(null);

  // Dynamic Announcement State from shared platform settings (supports schedule + queue)
  const { settings } = usePlatformSettings();
  const announcement = (settings?.frontend_announcements as AnnouncementConfig) || null;
  const effectiveAnnouncement: AnnouncementConfig = announcement || {
    enabled: true,
    text: t("announcement_text"),
    badge_text: t("announcement_offer"),
    link_text: t("announcement_cta"),
    link_url: "/ebooks",
    bg_color: "#700B1A",
    text_color: "#ffffff",
    phone_number: "01570263959",
    show_phone: true,
    display_scope: "sitewide",
    allow_dismiss: true,
    animation: "static",
    rotation_seconds: 6,
    queue: [],
  };
  const activeNotices = getActiveNotices(effectiveAnnouncement);
  const announcementSignature = getAnnouncementDismissKey(activeNotices);
  const [noticeIdx, setNoticeIdx] = useState(0);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    setNoticeIdx(0);
  }, [activeNotices.length]);

  useEffect(() => {
    if (activeNotices.length <= 1) return;
    const ms = Math.max(3, Number(effectiveAnnouncement.rotation_seconds || 6)) * 1000;
    const timer = setInterval(() => {
      setNoticeIdx((prev) => (prev + 1) % activeNotices.length);
    }, ms);
    return () => clearInterval(timer);
  }, [activeNotices.length, effectiveAnnouncement.rotation_seconds]);

  useEffect(() => {
    if (typeof window === "undefined" || activeNotices.length === 0) return;
    try {
      setIsDismissed(sessionStorage.getItem(announcementSignature) === "true");
    } catch {
      setIsDismissed(false);
    }
  }, [activeNotices.length, announcementSignature]);

  const shouldRenderBanner = (() => {
    if (isDismissed || activeNotices.length === 0) return false;
    if (effectiveAnnouncement.display_scope === "homepage_only" && pathname !== "/") {
      return false;
    }
    return true;
  })();

  const handleLanguageSwitch = (targetLang?: "bn" | "en") => {
    toggleLanguage(targetLang);
    const nextLang = targetLang || (language === "bn" ? "en" : "bn");
    setLangToast(
      nextLang === "en" ? t("lang_switched_en") : t("lang_switched_bn")
    );
    setTimeout(() => setLangToast(null), 2500);
  };

  // Close profile dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/ebooks?search=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      router.push("/ebooks");
    }
  };

  const handleLogout = async () => {
    setProfileDropdownOpen(false);
    setMobileMenuOpen(false);
    await logout("/login");
  };

  // Do not render public header on admin dashboard or clean reading canvas
  const isHiddenHeaderRoute = Boolean(
    pathname?.startsWith("/dashboard") ||
      pathname?.startsWith("/reader") ||
      pathname?.startsWith("/read")
  );

  // Active route & query detection for tactile 3D nav highlighting
  const normalizedCategory = currentCategory.trim().toLowerCase();
  const isEbooksIndex = pathname === "/ebooks";
  const isClassActive =
    isEbooksIndex &&
    Boolean(normalizedCategory) &&
    (normalizedCategory === "class-6-12" ||
      normalizedCategory === "ssc" ||
      normalizedCategory === "hsc" ||
      normalizedCategory.startsWith("class-") ||
      normalizedCategory === "academic");
  const isAdmissionActive =
    isEbooksIndex &&
    Boolean(normalizedCategory) &&
    (normalizedCategory.includes("admission") ||
      normalizedCategory.includes("varsity") ||
      normalizedCategory.includes("medical"));
  const isStoreActive =
    (isEbooksIndex && !isClassActive && !isAdmissionActive) ||
    Boolean(pathname?.startsWith("/ebooks/")) ||
    Boolean(pathname?.startsWith("/books/"));
  const isCombosActive = Boolean(pathname === "/combos" || pathname?.startsWith("/combos/"));
  const isLibraryActive = Boolean(pathname === "/library" || pathname?.startsWith("/library/"));
  const isDevicesActive = Boolean(pathname === "/devices" || pathname?.startsWith("/devices/"));
  const isReaderFeaturesActive = Boolean(
    pathname === "/reader-features" || pathname?.startsWith("/reader-features/")
  );
  const isOrdersActive = Boolean(pathname === "/orders" || pathname?.startsWith("/orders/"));
  const isCartActive = Boolean(pathname === "/cart" || pathname?.startsWith("/cart/"));
  const isAuthPage = Boolean(
    pathname === "/login" ||
      pathname?.startsWith("/login/") ||
      pathname === "/register" ||
      pathname?.startsWith("/register/") ||
      pathname === "/forgot-password" ||
      pathname?.startsWith("/forgot-password/") ||
      pathname === "/reset-password" ||
      pathname?.startsWith("/reset-password/") ||
      pathname === "/verify-reset-otp" ||
      pathname?.startsWith("/verify-reset-otp/")
  );
  const showAuthenticatedUser = Boolean(user && !isAuthPage);

  interface HeaderNavItem extends AdaptiveNavItemConfig {
    menuIcon?: React.ReactNode;
  }

  const navItems: HeaderNavItem[] = [
    {
      id: "class-6-12",
      href: "/ebooks?category=class-6-12",
      label: t("nav_class_6_12"),
      hasChevron: true,
      active: isClassActive,
      priority: 5,
    },
    {
      id: "admission",
      href: "/ebooks?category=admission",
      label: t("nav_admission"),
      hasChevron: true,
      active: isAdmissionActive,
      priority: 3,
    },
    {
      id: "store",
      href: "/ebooks",
      label: t("nav_ebook_store"),
      active: isStoreActive,
      priority: 6,
    },
    {
      id: "combos",
      href: "/combos",
      label: language === "en" ? "Combos" : "কম্বো অফার",
      mobileLabel: language === "en" ? "Combo Packs" : "কম্বো অফার প্যাকেজ",
      mobileBadge: language === "en" ? "Offer" : "ছাড়",
      icon: (
        <Sparkles
          className={`h-3.5 w-3.5 shrink-0 ${
            isCombosActive ? "text-amber-300" : "text-amber-500"
          }`}
        />
      ),
      menuIcon: <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />,
      active: isCombosActive,
      variant: "combos",
      priority: showAuthenticatedUser ? 2 : 4,
    },
    {
      id: "library",
      href: "/library",
      label: t("nav_my_library"),
      icon: (
        <BookMarked
          className={`h-4 w-4 shrink-0 ${
            isLibraryActive ? "text-white" : "text-emerald-600"
          }`}
        />
      ),
      menuIcon: <BookMarked className="h-4 w-4 shrink-0 text-emerald-600" />,
      active: isLibraryActive,
      priority: showAuthenticatedUser ? 4 : 2,
    },
    {
      id: "devices",
      href: "/devices",
      label: t("nav_device_lock"),
      icon: (
        <Smartphone
          className={`h-4 w-4 shrink-0 ${
            isDevicesActive ? "text-white" : "text-blue-600"
          }`}
        />
      ),
      menuIcon: <Smartphone className="h-4 w-4 shrink-0 text-blue-600" />,
      active: isDevicesActive,
      priority: 1,
    },
    {
      id: "reader-features",
      href: "/reader-features",
      label: language === "en" ? "Reader Features" : "রিডারের বৈশিষ্ট্য",
      icon: (
        <Headphones
          className={`h-4 w-4 shrink-0 ${
            isReaderFeaturesActive ? "text-white" : "text-[#0b836c]"
          }`}
        />
      ),
      menuIcon: <Headphones className="h-4 w-4 shrink-0 text-[#0b836c]" />,
      active: isReaderFeaturesActive,
      priority: 0,
    },
  ];

  const userDisplayKey = showAuthenticatedUser && user
    ? `${user.full_name || ""}|${user.first_name || ""}|${user.email || ""}|${user.roles?.join(",") || ""}|${cartCount}`
    : "guest";

  const {
    rowRef,
    logoRef,
    actionsBaseRef,
    actionsPhoneSpanRef,
    phoneMeasureRef,
    setMeasureItemRef,
    setMeasureMoreRef,
    layout,
  } = useAdaptiveNavbar({
    items: navItems,
    recalcKey: `${language}|${pathname}|${currentCategory}|${userDisplayKey}`,
    hidden: isHiddenHeaderRoute,
  });

  useEffect(() => {
    if (!layout.useHamburgerFallback && mobileMenuOpen) {
      setMobileMenuOpen(false);
    }
  }, [layout.useHamburgerFallback, mobileMenuOpen]);

  if (isHiddenHeaderRoute) {
    return null;
  }

  const currentNotice = activeNotices[noticeIdx % Math.max(1, activeNotices.length)] || null;

  const resolvedNoticeText = (() => {
    if (!currentNotice) return t("announcement_text");
    if (language === "en") {
      if (currentNotice.text_en?.trim()) return currentNotice.text_en.trim();
      if (currentNotice.text?.trim() && !/[\u0980-\u09FF]/.test(currentNotice.text)) {
        return currentNotice.text.trim();
      }
      return t("announcement_text");
    }
    return currentNotice.text || t("announcement_text");
  })();

  const resolvedBadgeText = (() => {
    if (!currentNotice) return "";
    if (language === "en") {
      if (currentNotice.badge_text_en?.trim()) return currentNotice.badge_text_en.trim();
      if (currentNotice.badge_text?.trim() && !/[\u0980-\u09FF]/.test(currentNotice.badge_text)) {
        return currentNotice.badge_text.trim();
      }
      return currentNotice.badge_text ? t("announcement_offer") : "";
    }
    return currentNotice.badge_text || "";
  })();

  const resolvedCtaText = (() => {
    if (!currentNotice) return t("announcement_cta");
    if (language === "en") {
      if (currentNotice.link_text_en?.trim()) return currentNotice.link_text_en.trim();
      if (currentNotice.link_text?.trim() && !/[\u0980-\u09FF]/.test(currentNotice.link_text)) {
        return currentNotice.link_text.trim();
      }
      return t("announcement_cta");
    }
    return currentNotice.link_text || t("announcement_cta");
  })();

  const bannerBgColor = currentNotice?.bg_color || effectiveAnnouncement.bg_color || "#700B1A";
  const bannerTextColor = currentNotice?.text_color || effectiveAnnouncement.text_color || "#ffffff";
  const bannerLinkUrl = currentNotice?.link_url || effectiveAnnouncement.link_url || "/ebooks";

  const activeDensityStyle = NAV_DENSITY_STYLES[layout.density];
  const visibleIdSet = new Set(layout.visibleIds);
  const overflowIdSet = new Set(layout.overflowIds);
  const visibleNavItems = navItems.filter((item) => visibleIdSet.has(item.id));
  const overflowNavItems = navItems
    .filter((item) => overflowIdSet.has(item.id))
    .map((item) => ({
      ...item,
      icon: item.menuIcon ?? item.icon,
    }));

  const showDesktopNav =
    !layout.hasMeasured || (!layout.useHamburgerFallback && visibleNavItems.length > 0);
  const showHamburger = layout.hasMeasured && layout.useHamburgerFallback;

  const desktopNavClass = (
    active: boolean,
    variant: "default" | "combos" = "default",
    density: AdaptiveNavDensity = layout.density
  ) => {
    const spacing = NAV_DENSITY_STYLES[density].itemClass;
    if (active) {
      return `flex items-center ${spacing} rounded-xl bg-gradient-to-b from-[#10a386] to-[#0b836c] text-white font-bold border border-[#075e59] shadow-[0_3px_0_0_#064e44,0_8px_16px_-4px_rgba(11,131,108,0.45)] -translate-y-0.5 transition-all duration-200 whitespace-nowrap shrink-0`;
    }
    if (variant === "combos") {
      return `flex items-center ${spacing} rounded-xl bg-emerald-50 text-[#0b836c] font-bold border border-emerald-200/80 hover:bg-emerald-100 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200 whitespace-nowrap shrink-0`;
    }
    return `flex items-center ${spacing} rounded-xl border border-transparent text-slate-700 font-semibold hover:bg-emerald-50/80 hover:text-[#0b836c] hover:border-emerald-200/60 transition-all duration-200 whitespace-nowrap shrink-0`;
  };

  const mobileNavClass = (active: boolean, variant: "default" | "combos" = "default") => {
    if (active) {
      return "px-3.5 py-2.5 rounded-xl bg-gradient-to-b from-[#10a386] to-[#0b836c] text-white font-bold border border-[#075e59] shadow-[0_3px_0_0_#064e44,0_6px_14px_-3px_rgba(11,131,108,0.38)] flex items-center justify-between transition-all duration-200";
    }
    if (variant === "combos") {
      return "px-3.5 py-2.5 rounded-xl bg-emerald-50/80 text-[#0b836c] font-bold border border-emerald-200/70 hover:bg-emerald-100 flex items-center justify-between transition-all duration-200";
    }
    return "px-3.5 py-2.5 rounded-xl text-slate-800 hover:bg-emerald-50/70 hover:text-[#0b836c] flex items-center justify-between transition-all duration-200";
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-white shadow-sm border-b border-slate-100">
      <Suspense fallback={null}>
        <HeaderCategorySync onCategoryChange={setCurrentCategory} />
      </Suspense>
      {/* 1. Dynamic Top Announcement Ribbon */}
      {shouldRenderBanner && (
        <div
          style={{
            backgroundColor: bannerBgColor,
            color: bannerTextColor,
          }}
          className="relative text-xs py-2 select-none shadow-sm transition-colors duration-200"
        >
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 w-full flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5">
            <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap sm:flex-nowrap">
              {resolvedBadgeText && (
                <span
                  className={`bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded text-[11px] uppercase tracking-wider flex items-center gap-1 shadow-sm shrink-0 ${
                    effectiveAnnouncement.animation === "pulse" ? "animate-pulse ring-2 ring-amber-300" : ""
                  }`}
                >
                  <Sparkles className="h-3 w-3 text-slate-950 fill-slate-950" />
                  <span>{resolvedBadgeText}</span>
                </span>
              )}

              {effectiveAnnouncement.animation === "marquee" ? (
                <div className="flex-1 min-w-0 overflow-hidden">
                  <span
                    className="font-semibold animate-porasuna-marquee"
                    style={{ color: bannerTextColor }}
                  >
                    {resolvedNoticeText}
                  </span>
                </div>
              ) : (
                <span className="font-semibold" style={{ color: bannerTextColor }}>
                  {resolvedNoticeText}
                </span>
              )}

              {resolvedCtaText && (
                <Link
                  href={bannerLinkUrl}
                  className="inline-flex items-center gap-1 bg-white/20 hover:bg-white/30 font-bold px-2.5 py-0.5 rounded text-[11px] transition shrink-0 shadow-2xs backdrop-blur-xs border border-white/30"
                  style={{ color: bannerTextColor }}
                >
                  <span>{resolvedCtaText}</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              )}

              {activeNotices.length > 1 && (
                <button
                  type="button"
                  onClick={() => setNoticeIdx((prev) => (prev + 1) % activeNotices.length)}
                  className="px-1.5 py-0.5 rounded bg-black/20 hover:bg-black/35 text-[10px] font-mono font-bold shrink-0 cursor-pointer"
                  style={{ color: bannerTextColor }}
                  title="পরবর্তী নোটিশ"
                >
                  {(noticeIdx % activeNotices.length) + 1}/{activeNotices.length} ›
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 sm:gap-4 shrink-0 ml-auto">
              {effectiveAnnouncement.show_phone !== false && (effectiveAnnouncement.phone_number || "01570263959") && (
                <a
                  href={`tel:${(effectiveAnnouncement.phone_number || "01570263959").replace(/\s+/g, "")}`}
                  className="flex items-center gap-1 font-bold hover:opacity-80 transition text-[11px] sm:text-xs"
                  style={{ color: bannerTextColor }}
                >
                  <Phone className="h-3.5 w-3.5 text-amber-300 fill-amber-300 shrink-0" />
                  <span className="hidden sm:inline">{t("call_us")}</span>
                  <span>{effectiveAnnouncement.phone_number || "01570263959"}</span>
                </a>
              )}
              {effectiveAnnouncement.allow_dismiss !== false && (
                <button
                  type="button"
                  onClick={() => {
                    setIsDismissed(true);
                    if (typeof window !== "undefined") {
                      try {
                        sessionStorage.setItem(announcementSignature, "true");
                      } catch {}
                    }
                  }}
                  style={{ color: bannerTextColor }}
                  className="opacity-75 hover:opacity-100 transition p-0.5 cursor-pointer"
                  aria-label="Close Announcement"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Main Adaptive 10MS Navbar (Always Bounded Within max-w-7xl) */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 w-full relative">
        {/* Hidden offscreen measurer matching exact navbar font metrics across all density tiers */}
        <div
          aria-hidden="true"
          data-testid="adaptive-nav-measurer"
          className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden select-none"
        >
          {NAV_DENSITIES.map((density) => (
            <div
              key={density}
              className="inline-flex items-center whitespace-nowrap w-max"
            >
              {navItems.map((item) => (
                <span
                  key={item.id}
                  ref={setMeasureItemRef(density, item.id)}
                  className={desktopNavClass(
                    Boolean(item.active),
                    item.variant,
                    density
                  )}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.hasChevron && (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  )}
                </span>
              ))}
              <span
                ref={setMeasureMoreRef(density)}
                className={`flex items-center rounded-xl font-bold border border-slate-200 whitespace-nowrap ${NAV_DENSITY_STYLES[density].itemClass}`}
              >
                <span>{language === "en" ? "More" : "আরও"}</span>
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold">
                  6
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              </span>
            </div>
          ))}
          <span
            ref={phoneMeasureRef}
            className="inline-flex items-center pl-1.5 text-xs font-bold whitespace-nowrap"
          >
            01570263959
          </span>
        </div>

        <div
          ref={rowRef}
          className={`flex items-center justify-between h-16 sm:h-20 min-w-0 w-full ${activeDensityStyle.rowGapClass}`}
        >
          {/* Brand Logo: Primary Lockup (পড়াশুনা.com / Porasuna.com + Tagline) */}
          <Link ref={logoRef} href="/" className="flex items-center shrink-0">
            <BrandLogo variant="primary" surface="light" size="md" />
          </Link>

          {/* Adaptive Navigation Bar (Desktop & Tablet when >= 1 link + More fits) */}
          {showDesktopNav && (
            <nav
              aria-label="Primary Navigation"
              data-testid="desktop-primary-nav"
              data-density={layout.density}
              className={`hidden md:flex items-center justify-center text-slate-700 whitespace-nowrap transition-all duration-150 ${
                layout.hasMeasured
                  ? `shrink-0 ${activeDensityStyle.navGapClass}`
                  : "flex-1 min-w-0 overflow-hidden gap-1"
              }`}
            >
              {visibleNavItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={desktopNavClass(Boolean(item.active), item.variant)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.hasChevron && (
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 ${
                        item.active ? "text-white" : "text-slate-400"
                      }`}
                    />
                  )}
                </Link>
              ))}

              {layout.hasMeasured && overflowNavItems.length > 0 && (
                <NavMoreMenu
                  items={overflowNavItems}
                  label={language === "en" ? "More" : "আরও"}
                  menuHeading={
                    language === "en" ? "More Navigation" : "অন্যান্য মেনু"
                  }
                  density={layout.density}
                />
              )}
            </nav>
          )}

          {/* Right Action Controls: Always Measured Without Overflowing Container */}
          <div className="flex items-center gap-0.5 min-[390px]:gap-1 sm:gap-2 shrink-0">
            <div
              ref={actionsBaseRef}
              data-testid="header-actions"
              className="flex items-center gap-0.5 min-[390px]:gap-1 sm:gap-2 lg:gap-2.5 shrink-0"
            >
              {/* Language Switcher Pill */}
              <button
                type="button"
                onClick={() => handleLanguageSwitch()}
                className="flex items-center bg-slate-100 hover:bg-slate-200 rounded-full p-0.5 text-[10px] sm:text-[11px] font-bold border border-slate-200 transition-all cursor-pointer select-none shrink-0"
                title="ভাষা পরিবর্তন করুন / Switch Language (বাং / EN)"
              >
                <span
                  className={`px-1.5 sm:px-2 py-0.5 rounded-full transition-all duration-200 ${
                    language === "bn"
                      ? "bg-[#0b836c] text-white shadow-sm font-black"
                      : "text-slate-600 hover:text-slate-900 font-semibold"
                  }`}
                >
                  বাং
                </span>
                <span
                  className={`px-1.5 sm:px-2 py-0.5 rounded-full transition-all duration-200 ${
                    language === "en"
                      ? "bg-[#0b836c] text-white shadow-sm font-black"
                      : "text-slate-600 hover:text-slate-900 font-semibold"
                  }`}
                >
                  EN
                </span>
              </button>

              {/* Helpline Link (Compact Icon by default; shows number dynamically when width permits) */}
              <a
                href="tel:01570263959"
                aria-label={`${t("nav_support")}: 01570263959`}
                className="hidden md:flex items-center text-xs font-bold text-slate-700 hover:text-[#0b836c] transition shrink-0"
                title={`${t("nav_support")} — 01570263959`}
              >
                <div className="h-7 w-7 rounded-full bg-emerald-50 flex items-center justify-center text-[#0b836c] shrink-0">
                  <Phone className="h-3.5 w-3.5 fill-[#0b836c]" />
                </div>
                {layout.showHelplineText && (
                  <span
                    ref={actionsPhoneSpanRef}
                    data-testid="header-helpline-text"
                    className="pl-1.5 whitespace-nowrap"
                  >
                    01570263959
                  </span>
                )}
              </a>

              {/* Cart Icon */}
              <Link
                href="/cart"
                aria-current={isCartActive ? "page" : undefined}
                aria-label={t("nav_cart")}
                className={`relative p-1.5 sm:p-2 rounded-xl transition-all duration-200 shrink-0 ${
                  isCartActive
                    ? "bg-gradient-to-b from-[#10a386] to-[#0b836c] text-white border border-[#075e59] shadow-[0_3px_0_0_#064e44,0_6px_12px_-3px_rgba(11,131,108,0.4)] -translate-y-0.5"
                    : "text-slate-700 hover:text-[#0b836c] hover:bg-emerald-50/70"
                }`}
                title={t("nav_cart")}
              >
                <ShoppingBag className="h-5 w-5 sm:h-6 sm:w-6" />
                {showAuthenticatedUser && cartCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 h-4 w-4 sm:h-4.5 sm:w-4.5 bg-[#E2136E] text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow">
                    {cartCount}
                  </span>
                )}
              </Link>

              {/* Auth Button: Login vs User Profile (hidden on auth pages so login/register never displays an active profile pill) */}
              {showAuthenticatedUser && user ? (
                <div className="relative shrink-0" ref={profileDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                    aria-expanded={profileDropdownOpen}
                    aria-haspopup="menu"
                    className="flex items-center gap-1 sm:gap-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/90 py-1 px-1.5 sm:py-1.5 sm:px-3 rounded-full transition shadow-sm cursor-pointer"
                  >
                    {/* Student / Admin Avatar */}
                    <div className="h-7 w-7 rounded-full bg-gradient-to-tr from-[#0b836c] to-emerald-500 text-white font-black text-xs flex items-center justify-center shadow-sm shrink-0">
                      {user.first_name
                        ? user.first_name[0].toUpperCase()
                        : user.email
                        ? user.email[0].toUpperCase()
                        : "শ"}
                    </div>

                    <div className="text-left hidden sm:block min-w-0">
                      <div className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[92px] lg:max-w-[116px]">
                        {user.full_name || user.first_name || user.email || t("student")}
                      </div>
                      <div className="text-[10px] text-emerald-700 font-semibold leading-none truncate max-w-[92px] lg:max-w-[116px]">
                        {user.roles?.includes("ADMIN") ? t("admin") : t("student_account")}
                      </div>
                    </div>

                    <ChevronDown
                      className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 hidden min-[380px]:block shrink-0 ${
                        profileDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {/* Profile Dropdown Menu */}
                  {profileDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border border-slate-200 shadow-2xl py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                        <div className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                          {user.full_name || user.first_name || t("student")}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {user.email || user.phone || ""}
                        </div>
                        <span className="inline-block mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-[#0b836c]">
                          {user.roles?.includes("ADMIN") ? t("admin") : t("student_account")}
                        </span>
                      </div>

                      <div className="py-1">
                        {(user.roles?.includes("ADMIN") || user.is_staff) && (
                          <Link
                            href="/dashboard"
                            onClick={() => setProfileDropdownOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-xs font-bold text-[#0b836c] bg-emerald-50/70 hover:bg-emerald-100 transition"
                          >
                            <Sparkles className="h-4 w-4 text-[#0b836c]" />
                            <span>অ্যাডমিন ড্যাশবোর্ড</span>
                          </Link>
                        )}
                        <Link
                          href="/library"
                          onClick={() => setProfileDropdownOpen(false)}
                          className={`flex items-center gap-2.5 px-4 py-2 text-xs transition ${
                            isLibraryActive
                              ? "bg-emerald-50 text-[#0b836c] font-bold border-l-2 border-[#0b836c]"
                              : "font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#0b836c]"
                          }`}
                        >
                          <BookMarked className="h-4 w-4 text-emerald-600" />
                          <span>{t("nav_my_library")}</span>
                        </Link>
                        <Link
                          href="/orders"
                          onClick={() => setProfileDropdownOpen(false)}
                          className={`flex items-center gap-2.5 px-4 py-2 text-xs transition ${
                            isOrdersActive
                              ? "bg-emerald-50 text-[#0b836c] font-bold border-l-2 border-[#0b836c]"
                              : "font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#0b836c]"
                          }`}
                        >
                          <ShoppingBag className="h-4 w-4 text-purple-600" />
                          <span>{t("nav_orders")}</span>
                        </Link>
                        <Link
                          href="/devices"
                          onClick={() => setProfileDropdownOpen(false)}
                          className={`flex items-center gap-2.5 px-4 py-2 text-xs transition ${
                            isDevicesActive
                              ? "bg-emerald-50 text-[#0b836c] font-bold border-l-2 border-[#0b836c]"
                              : "font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#0b836c]"
                          }`}
                        >
                          <Smartphone className="h-4 w-4 text-blue-600" />
                          <span>{t("nav_devices")}</span>
                        </Link>
                        <Link
                          href="/download-app"
                          onClick={() => setProfileDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#0b836c] transition"
                        >
                          <Smartphone className="h-4 w-4 text-emerald-600" />
                          <span>{language === "en" ? "Download App (APK / iOS)" : "অ্যাপ ডাউনলোড (APK / iOS)"}</span>
                        </Link>
                        <Link
                          href="/partner/dashboard"
                          onClick={() => setProfileDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#0b836c] transition"
                        >
                          <Sparkles className="h-4 w-4 text-amber-500" />
                          <span>{language === "en" ? "Partner Dashboard" : "পার্টনার ড্যাশবোর্ড"}</span>
                        </Link>
                        <Link
                          href="/partner/apply"
                          onClick={() => setProfileDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#0b836c] transition"
                        >
                          <GraduationCap className="h-4 w-4 text-teal-600" />
                          <span>{language === "en" ? "Teacher / Author Apply" : "শিক্ষক / লেখক আবেদন"}</span>
                        </Link>
                      </div>

                      <div className="border-t border-slate-100 pt-1">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition text-left cursor-pointer"
                        >
                          <LogOut className="h-4 w-4 text-rose-500" />
                          <span>{t("nav_logout_full")}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  href="/login"
                  className="whitespace-nowrap flex-shrink-0 inline-flex items-center justify-center bg-[#0b836c] hover:bg-[#075E59] active:scale-95 text-white font-bold text-[11px] sm:text-sm px-2 min-[390px]:px-2.5 sm:px-5 py-1 min-[390px]:py-1.5 sm:py-2 rounded-xl shadow-md shadow-emerald-700/20 hover:shadow-lg transition-all duration-200 min-w-0 sm:min-w-[84px] text-center"
                >
                  {t("nav_login")}
                </Link>
              )}
            </div>

            {/* Hamburger Trigger (Mobile & Any Narrow Fallback Mode) */}
            {(showHamburger || !layout.hasMeasured) && (
              <button
                type="button"
                data-testid="mobile-menu-toggle"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-expanded={mobileMenuOpen}
                aria-label="Toggle Navigation"
                className={`${
                  layout.hasMeasured ? "inline-flex" : "md:hidden inline-flex"
                } p-1 min-[390px]:p-1.5 sm:p-2 text-slate-700 hover:text-[#0b836c] transition shrink-0 cursor-pointer`}
              >
                {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile / Narrow Fallback Drawer Menu */}
      {mobileMenuOpen && (
        <div
          data-testid="mobile-nav-drawer"
          className="border-t border-slate-100 bg-white px-4 pt-3 pb-6 space-y-4 shadow-xl max-h-[calc(100dvh-5rem)] overflow-y-auto animate-in slide-in-from-top-2 duration-200"
        >
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder={t("search_placeholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 text-sm text-slate-900 rounded-full border border-slate-200 focus:outline-none focus:border-[#0b836c]"
            />
          </form>

          <div className="flex flex-col space-y-2 text-sm font-semibold text-slate-800">
            <Link
              href="/ebooks?category=class-6-12"
              aria-current={isClassActive ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(isClassActive)}
            >
              <span>{t("nav_class_6_12")}</span>
              {isClassActive && <span className="h-2 w-2 rounded-full bg-white shadow-sm" />}
            </Link>
            <Link
              href="/ebooks?category=admission"
              aria-current={isAdmissionActive ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(isAdmissionActive)}
            >
              <span>{t("nav_admission")}</span>
              {isAdmissionActive && <span className="h-2 w-2 rounded-full bg-white shadow-sm" />}
            </Link>
            <Link
              href="/ebooks"
              aria-current={isStoreActive ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(isStoreActive)}
            >
              <span>{t("nav_ebook_store")}</span>
              {isStoreActive && <span className="h-2 w-2 rounded-full bg-white shadow-sm" />}
            </Link>
            <Link
              href="/combos"
              aria-current={isCombosActive ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(isCombosActive, "combos")}
            >
              <div className="flex items-center gap-2">
                <Sparkles className={`h-4 w-4 ${isCombosActive ? "text-amber-300" : "text-amber-500"}`} />
                <span>{language === "en" ? "Combo Packs" : "কম্বো অফার প্যাকেজ"}</span>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  isCombosActive ? "bg-white/20 text-white" : "bg-[#0b836c] text-white"
                }`}
              >
                {language === "en" ? "Offer" : "ছাড়"}
              </span>
            </Link>
            <Link
              href="/library"
              aria-current={isLibraryActive ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(isLibraryActive)}
            >
              <div className="flex items-center gap-2">
                <BookMarked className={`h-4 w-4 ${isLibraryActive ? "text-white" : "text-emerald-600"}`} />
                <span>{t("nav_my_library")}</span>
              </div>
              {isLibraryActive && <span className="h-2 w-2 rounded-full bg-white shadow-sm" />}
            </Link>
            <Link
              href="/devices"
              aria-current={isDevicesActive ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(isDevicesActive)}
            >
              <div className="flex items-center gap-2">
                <Smartphone className={`h-4 w-4 ${isDevicesActive ? "text-white" : "text-blue-600"}`} />
                <span>{t("nav_device_lock")}</span>
              </div>
              {isDevicesActive && <span className="h-2 w-2 rounded-full bg-white shadow-sm" />}
            </Link>
            <Link
              href="/orders"
              aria-current={isOrdersActive ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(isOrdersActive)}
            >
              <span>{t("nav_orders")}</span>
              {isOrdersActive && <span className="h-2 w-2 rounded-full bg-white shadow-sm" />}
            </Link>
            <Link
              href="/reader-features"
              aria-current={isReaderFeaturesActive ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(isReaderFeaturesActive)}
            >
              <div className="flex items-center gap-2">
                <Headphones className={`h-4 w-4 ${isReaderFeaturesActive ? "text-white" : "text-[#0b836c]"}`} />
                <span>
                  {language === "en" ? "Reader Features & Guide" : "রিডারের বৈশিষ্ট্য ও গাইড"}
                </span>
              </div>
              {isReaderFeaturesActive && <span className="h-2 w-2 rounded-full bg-white shadow-sm" />}
            </Link>
            <Link
              href="/download-app"
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(Boolean(pathname?.startsWith("/download-app")))}
            >
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-emerald-600" />
                <span>
                  {language === "en"
                    ? "Download App (Android & iOS)"
                    : "অ্যাপ ডাউনলোড (Android ও iOS)"}
                </span>
              </div>
            </Link>
            <Link
              href="/partner/apply"
              onClick={() => setMobileMenuOpen(false)}
              className={mobileNavClass(Boolean(pathname?.startsWith("/partner/apply")))}
            >
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-teal-600" />
                <span>
                  {language === "en"
                    ? "Teacher / Author Registration"
                    : "শিক্ষক / লেখক হিসেবে নিবন্ধন"}
                </span>
              </div>
            </Link>
          </div>

          {/* User Auth Section in Mobile Menu */}
          <div className="pt-2 border-t border-slate-100">
            {showAuthenticatedUser && user ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50/80 border border-emerald-200/80">
                  <div className="h-10 w-10 rounded-full bg-[#0b836c] text-white font-black text-sm flex items-center justify-center shadow-sm">
                    {user.first_name ? user.first_name[0].toUpperCase() : (user.email ? user.email[0].toUpperCase() : "শ")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {user.full_name || user.first_name || user.email || t("student")}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {user.email || user.phone || t("student_account")}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-sm font-bold transition cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t("nav_logout_full")}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0b836c] hover:bg-[#075E59] text-white text-sm font-bold shadow-md transition"
                >
                  <span>{t("nav_login")}</span>
                </Link>
                <Link
                  href="/register?type=TEACHER"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[#075E59] text-xs font-bold transition text-center"
                >
                  <GraduationCap className="h-4 w-4 shrink-0" />
                  <span>{language === "en" ? "Teacher / Author" : "শিক্ষক / লেখক"}</span>
                </Link>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <a
              href="tel:01570263959"
              className="flex items-center gap-2 text-xs font-bold text-slate-700"
            >
              <Phone className="h-4 w-4 text-[#0b836c]" />
              <span>{t("call_us")} 01570263959</span>
            </a>
            <button
              type="button"
              onClick={() => handleLanguageSwitch()}
              className="flex items-center bg-slate-100 hover:bg-slate-200 rounded-full p-0.5 text-xs font-bold border border-slate-200 transition cursor-pointer"
            >
              <span
                className={`px-2.5 py-0.5 rounded-full transition-all duration-200 ${
                  language === "bn" ? "bg-[#0b836c] text-white shadow-sm font-black" : "text-slate-500"
                }`}
              >
                বাং
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full transition-all duration-200 ${
                  language === "en" ? "bg-[#0b836c] text-white shadow-sm font-black" : "text-slate-500"
                }`}
              >
                EN
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Floating Language Notification Toast */}
      {langToast && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 bg-slate-900/95 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200 backdrop-blur-md">
          <Sparkles className="h-4 w-4 text-emerald-400 animate-spin" />
          <span>{langToast}</span>
        </div>
      )}
    </header>
  );
}
