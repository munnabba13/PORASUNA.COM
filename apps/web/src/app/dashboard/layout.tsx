"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  clearAuthSession,
  getAccessToken,
  getRefreshToken,
  getStoredUserInfo,
  setStoredUserInfo,
} from "@/lib/auth-storage";
import {
  LayoutDashboard,
  Shield,
  BookOpen,
  ShoppingBag,
  TrendingUp,
  Server,
  KeyRound,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  Search,
  Menu,
  X,
  User,
  LogOut,
  Globe,
  Settings,
  Sun,
  Moon,
  Sparkles,
  Landmark,
  Palette,
  BarChart3,
  Wallet,
  Percent,
  Tag,
  ArrowDownRight,
  Users,
  Smartphone,
  Activity,
  CheckCircle2,
  RotateCcw,
  UserCheck,
  Layers,
  FolderTree,
  PenTool,
  FileText,
  Clock,
  HardDrive,
  Receipt,
  CreditCard,
  Ticket,
  SlidersHorizontal,
  HeartPulse,
  FileSearch,
  Scale,
  Send,
  Megaphone,
  PieChart,
  Layout,
  Bell,
  MessageSquareQuote,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useLanguage } from "@/lib/language-context";
import { BrandIcon, BrandLogo } from "@/components/brand/BrandLogo";

// ============================================================================
// EXACT SYSTEM CATALOG STRUCTURE (Direct from PORASUNA Backend)
// ============================================================================

interface CatalogSubItem {
  name: string;
  url: string;
  icon?: any;
  badge?: string;
  keywords?: string;
}

interface CatalogSection {
  id: string;
  title: string;
  englishTitle: string;
  icon: any;
  route: string;
  items: CatalogSubItem[];
}

const PORASUNA_CATALOG_SECTIONS: CatalogSection[] = [
  {
    id: "users_auth",
    title: "১. ইউজার ও সিকিউরিটি অ্যাক্সেস",
    englishTitle: "User & Access Security",
    icon: Shield,
    route: "/dashboard/users",
    items: [
      { name: "ব্যবহারকারীগণ (Users)", url: "/dashboard/users", icon: Users },
      { name: "নিবন্ধিত ডিভাইসসমূহ (User Devices)", url: "/dashboard/users/devices", icon: Smartphone },
      { name: "ইউজার সেশনসমূহ (User Sessions)", url: "/dashboard/users/sessions", icon: Activity },
      { name: "ওটিপি ভেরিফিকেশন (OTP Verifications)", url: "/dashboard/users/otp", icon: KeyRound },
      { name: "ডিভাইস রিসেট অডিট (Device Reset Audits)", url: "/dashboard/users/resets", icon: RotateCcw },
      { name: "স্টাফ প্রোফাইলসমূহ (Staff Profiles)", url: "/dashboard/users/staff", icon: UserCheck },
      { name: "দল ও পারমিশনসমূহ (Groups)", url: "/dashboard/users/groups", icon: Users },
      { name: "সিস্টেম ভূমিকাসমূহ (System Roles)", url: "/dashboard/users/system-roles", icon: Shield },
      { name: "ইউজার রোল বরাদ্দসমূহ (User Roles)", url: "/dashboard/users/roles", icon: CheckCircle2 },
    ],
  },
  {
    id: "ebooks",
    title: "২. ডিজিটাল ই-বুক ও স্টোরেজ",
    englishTitle: "E-Books & Storage",
    icon: BookOpen,
    route: "/dashboard/ebooks",
    items: [
      { name: "ডিজিটাল ই-বুকসমূহ (E-Books)", url: "/dashboard/ebooks", icon: BookOpen },
      { name: "কম্বো ও বান্ডেল অফার", url: "/dashboard/ebooks/combos", icon: Layers, badge: "নতুন" },
      { name: "ক্যাটাগরিগুলো (Categories)", url: "/dashboard/ebooks/categories", icon: FolderTree },
      { name: "লেখকবৃন্দ (Authors)", url: "/dashboard/ebooks/authors", icon: PenTool },
      { name: "ফাইল রেফারেন্স (Files)", url: "/dashboard/ebooks/files", icon: FileText },
      { name: "লাইব্রেরি অধিকার (Entitlements)", url: "/dashboard/ebooks/entitlements", icon: CheckCircle2 },
      { name: "রিডিং প্রগ্রেস (Progress)", url: "/dashboard/ebooks/progress", icon: Clock },
      { name: "স্টোরেজ অ্যাডাপ্টার (Storage)", url: "/dashboard/ebooks/storage", icon: HardDrive },
    ],
  },
  {
    id: "commerce",
    title: "৩. ই-কমার্স ও পেমেন্ট",
    englishTitle: "Commerce & bKash",
    icon: ShoppingBag,
    route: "/dashboard/orders",
    items: [
      { name: "গ্রাহক অর্ডারসমূহ (Orders)", url: "/dashboard/orders", icon: ShoppingBag, keywords: "Customer Orders" },
      { name: "গ্রাহক ইনভয়েসসমূহ (Invoices)", url: "/dashboard/orders/invoices", icon: Receipt, keywords: "Customer Invoices" },
      { name: "পেমেন্ট ট্রানজ্যাকশন (Payments)", url: "/dashboard/orders/payments", icon: CreditCard, keywords: "Payment Transactions bKash Nagad" },
      { name: "ডিসকাউন্ট কুপনসমূহ (Coupons)", url: "/dashboard/orders/coupons", icon: Tag, keywords: "Discount Coupons" },
      { name: "রেফারেল পার্টনার (Partners)", url: "/dashboard/orders/partners", icon: Users, keywords: "Referral Partners Affiliates Teachers" },
      { name: "কমিশন ও পেআউট (Commissions)", url: "/dashboard/orders/commissions", icon: Percent, keywords: "Sales Commission Payout Reports" },
      { name: "কুপন ব্যবহার হিস্ট্রি (Usages)", url: "/dashboard/orders/coupon-usages", icon: Ticket, keywords: "Coupon Usages" },
      { name: "কুপন রিজার্ভেশন (Locks)", url: "/dashboard/orders/reservations", icon: Clock, keywords: "Coupon Reservations Slot" },
      { name: "অর্ডার আইটেমসমূহ (Items)", url: "/dashboard/orders/order-items", icon: FileText, keywords: "Order Items" },
      { name: "পেমেন্ট রিফান্ডসমূহ (Refunds)", url: "/dashboard/orders/refunds", icon: RotateCcw, keywords: "Payment Refunds" },
    ],
  },
  {
    id: "marketing",
    title: "৪. মার্কেটিং ও মেটা CAPI",
    englishTitle: "Marketing Attribution",
    icon: TrendingUp,
    route: "/dashboard/marketing",
    items: [
      { name: "অ্যাট্রিবিউশন ইভেন্টস (CAPI)", url: "/dashboard/marketing", icon: Activity, keywords: "মার্কেটিং অ্যাট্রিবিউশন ইভেন্টস Marketing Attribution Events Meta CAPI GA4" },
      { name: "ক্যাম্পেইন ও ব্যয় (Campaigns)", url: "/dashboard/marketing/campaigns", icon: Megaphone, keywords: "ক্যাম্পেইন ও ব্যয়সমূহ Marketing Campaigns Ad Spend ROAS" },
      { name: "বিজনেস অ্যানালিটিক্স ও ROAS (BI)", url: "/dashboard/marketing/analytics", icon: PieChart, keywords: "BI Analytics Dashboard Revenue ROAS CPP Meta CAPI GA4" },
    ],
  },
  {
    id: "core_platform",
    title: "৫. কোর প্ল্যাটফর্ম ও অডিট লগ",
    englishTitle: "Core Platform & Logs",
    icon: Server,
    route: "/dashboard/settings",
    items: [
      { name: "প্ল্যাটফর্ম সেটিংস (Platform Settings)", url: "/dashboard/settings", icon: SlidersHorizontal },
      { name: "সিস্টেম ও সার্ভার হেলথ (System Health)", url: "/dashboard/settings/health", icon: HeartPulse },
      { name: "সিকিউরিটি ও অডিট লগ (Audit Logs)", url: "/dashboard/settings/audit", icon: FileSearch },
      { name: "আউটবক্স ট্রানজ্যাকশন ইভেন্টস (Outbox)", url: "/dashboard/settings/outbox", icon: Send },
      { name: "অ্যাপ ডাউনলোড ও PWA (APK / iOS)", url: "/dashboard/settings/app-downloads", icon: Smartphone, badge: "নতুন" },
    ],
  },
  {
    id: "frontend_dynamization",
    title: "৬. ফ্রন্টএন্ড ডায়নামাইজেশন",
    englishTitle: "Frontend Dynamization & CMS",
    icon: Sparkles,
    route: "/dashboard/frontend",
    items: [
      { name: "ফ্রন্টএন্ড ওভারভিউ (CMS Overview)", url: "/dashboard/frontend", icon: Layout },
      { name: "হিরো ব্যানার ও স্লাইডার (Hero Sliders)", url: "/dashboard/frontend/hero", icon: Sparkles },
      { name: "পেমেন্ট গেটওয়ে কন্ট্রোল (Payment Gateways)", url: "/dashboard/frontend/payments", icon: CreditCard },
      { name: "ই-বুক ক্যাটালগ ডিসপ্লে (E-Books Display)", url: "/dashboard/frontend/ebooks-config", icon: BookOpen },
      { name: "অ্যানাউন্সমেন্ট ও নোটিশ (Announcements)", url: "/dashboard/frontend/announcements", icon: Bell },
      { name: "কাউন্টার ও স্ট্যাটাস (Stats Counters)", url: "/dashboard/frontend/stats", icon: BarChart3 },
      { name: "পাঠকদের প্রতিক্রিয়া (Testimonials)", url: "/dashboard/frontend/testimonials", icon: MessageSquareQuote },
      { name: "ফুটার ও কন্টাক্ট ইনফো (Footer & Branding)", url: "/dashboard/frontend/footer", icon: Globe },
    ],
  },
  {
    id: "finance_accounts",
    title: "৭. ফাইন্যান্স ও অ্যাকাউন্টিং রিপোর্ট",
    englishTitle: "Finance & Accounts Reports",
    icon: Landmark,
    route: "/dashboard/finance",
    items: [
      { name: "আর্থিক ওভারভিউ (KPI Hub)", url: "/dashboard/finance", icon: TrendingUp },
      { name: "আয় বিবরণী (Revenue Statement)", url: "/dashboard/finance/revenue", icon: BarChart3 },
      { name: "ডাবল-এন্ট্রি লেজার (Ledger & CoA)", url: "/dashboard/finance/ledger", icon: Scale },
      { name: "পার্টি সাব-লেজার (Party Ledgers)", url: "/dashboard/finance/parties", icon: Users },
      { name: "গেটওয়ে রিকনসিলিয়েশন (Gateways)", url: "/dashboard/finance/reconciliation", icon: Wallet },
      { name: "রিসিভিং নম্বর কালেকশন (Receiving Numbers)", url: "/dashboard/finance/receiving-numbers", icon: Smartphone },
      { name: "বইভিত্তিক সেলস (Product Sales)", url: "/dashboard/finance/products", icon: BookOpen },
      { name: "কুপন অডিট (Coupon Impact)", url: "/dashboard/finance/coupons", icon: Tag },
      { name: "রিফান্ড অডিট (Refunds Audit)", url: "/dashboard/finance/refunds", icon: ArrowDownRight },
    ],
  },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { language, toggleLanguage } = useLanguage();
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [searchFilter, setSearchFilter] = useState<string>("");
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    PORASUNA_CATALOG_SECTIONS.forEach((sec) => {
      init[sec.id] = Boolean(pathname?.startsWith(sec.route));
    });
    return init;
  });
  const prevPathRef = useRef<string>(pathname);

  // When navigating to a new catalog section, open it initially and close mobile drawer
  useEffect(() => {
    if (pathname && pathname !== prevPathRef.current) {
      prevPathRef.current = pathname;
      setMobileMenuOpen(false);
      const matched = PORASUNA_CATALOG_SECTIONS.find((sec) => pathname.startsWith(sec.route));
      if (matched) {
        setOpenSections((prev) => ({
          ...prev,
          [matched.id]: true,
        }));
      }
    }
  }, [pathname]);
  const [theme, setTheme] = useState<"light" | "dark" | "navy">("light");
  const [sidebarColor, setSidebarColor] = useState<"white" | "emerald" | "violet">("white");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("dashboard_theme") as "light" | "dark" | "navy";
      if (saved && ["light", "dark", "navy"].includes(saved)) {
        setTheme(saved);
      }
      const savedSidebar = localStorage.getItem("dashboard_sidebar_color") as "white" | "emerald" | "violet";
      if (savedSidebar && ["white", "emerald", "violet"].includes(savedSidebar)) {
        setSidebarColor(savedSidebar);
      } else {
        // Default to white clean theme
        setSidebarColor("white");
      }
    }
  }, []);

  const handleThemeChange = (newTheme: "light" | "dark" | "navy") => {
    setTheme(newTheme);
    if (typeof window !== "undefined") {
      localStorage.setItem("dashboard_theme", newTheme);
    }
  };

  const handleSidebarColorChange = (newColor: "white" | "emerald" | "violet") => {
    setSidebarColor(newColor);
    if (typeof window !== "undefined") {
      localStorage.setItem("dashboard_sidebar_color", newColor);
    }
  };

  // Sidebar & Navbar color palette tokens (High Contrast, Clean White & Aesthetic)
  const sb = sidebarColor === "white"
    ? {
        // Mode 1 (Default): Clean Pure White / Light (Matches main background & cards with 3D Depth)
        aside: "bg-white/95 backdrop-blur-md text-slate-800 border-r border-slate-200/90 shadow-[4px_0_24px_rgba(0,0,0,0.03)]",
        brandBar: "border-slate-200/80 bg-white/80 backdrop-blur-sm",
        searchBar: "border-slate-100 bg-slate-50/70",
        searchInput: "bg-white border border-slate-200/90 text-slate-800 placeholder-slate-400 focus:border-[#0b836c] focus:ring-2 focus:ring-[#0b836c]/20 shadow-xs",
        collapseBtn: "border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 shadow-xs hover:shadow-sm active:translate-y-0.5 transition-all",
        navActive: "bg-gradient-to-r from-[#0b836c] to-[#0e9f84] text-white font-bold shadow-[0_4px_14px_rgba(11,131,108,0.35)] -translate-y-0.5",
        navHover: "text-slate-700 hover:bg-slate-100/90 hover:text-slate-950 hover:shadow-xs hover:-translate-y-0.5 active:translate-y-0",
        sectionActive: "bg-gradient-to-b from-white to-emerald-50/40 border-emerald-300/80 shadow-[0_6px_20px_rgba(11,131,108,0.08)] ring-1 ring-emerald-400/20",
        sectionInactive: "bg-white border-slate-200/80 shadow-xs hover:shadow-[0_6px_18px_rgba(0,0,0,0.06)] hover:border-emerald-300/60 hover:-translate-y-0.5 active:translate-y-0",
        sectionIconActive: "bg-gradient-to-tr from-[#0b836c] to-[#12a88c] text-white font-bold shadow-[0_3px_10px_rgba(11,131,108,0.4)] scale-105",
        sectionIconInactive: "bg-slate-100/90 text-slate-600 shadow-2xs group-hover:bg-emerald-50 group-hover:text-[#0b836c]",
        sectionTextActive: "text-[#0b836c] font-black tracking-tight",
        sectionTextInactive: "text-slate-700 font-semibold hover:text-slate-950",
        chevronActive: "rotate-0 text-[#0b836c] scale-110",
        submenuArea: "border-slate-100/90 bg-gradient-to-b from-slate-50/60 to-emerald-50/20 shadow-inner",
        subitemActive: "bg-white text-[#065f46] font-bold shadow-[0_3px_12px_rgba(11,131,108,0.18)] border border-emerald-300 -translate-y-0.5 ring-1 ring-emerald-400/20",
        subitemHover: "text-slate-600 hover:text-slate-950 hover:bg-white/90 hover:shadow-xs hover:-translate-y-0.5 active:translate-y-0",
        subitemArrowActive: "opacity-100 text-[#0b836c] font-black translate-x-1",
        subitemArrow: "opacity-0 group-hover:opacity-100 text-slate-400 group-hover:translate-x-0.5",
        footer: "border-slate-200/80 bg-slate-50/80 text-slate-500",
        navbar: "bg-white/95 backdrop-blur-md border-b border-slate-200/90 text-slate-900 shadow-[0_4px_20px_rgba(0,0,0,0.02)]",
        navBtn: "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700",
        visitLink: "bg-emerald-50 text-[#0b836c] hover:bg-emerald-100/80 border border-emerald-200 font-bold",
        themeBar: "bg-slate-50 border-slate-200",
        djAdmin: "bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 font-bold shadow-xs",
        clock: "bg-slate-50 border-slate-200 text-[#0b836c] font-black",
        clockDot: "bg-[#0b836c]",
        profileBtn: "bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-800 shadow-xs font-bold",
        profileDropdown: "bg-white border-slate-200 text-slate-800 shadow-2xl",
        profileDropdownHeader: "border-slate-100 bg-slate-50",
        logoText: "text-slate-900 font-black",
        titleText: "text-slate-700 font-bold",
        titleDivider: "text-slate-300",
        accentColor: "text-[#0b836c] font-black",
        badgePillBg: "bg-slate-100/80 border-slate-200 text-slate-700",
        badgePillActive: "bg-[#0b836c] text-white shadow-xs font-black",
        badgePillInactive: "text-slate-600 hover:text-slate-900 font-semibold",
        themeBtnActive: "bg-[#0b836c] text-white shadow-xs",
        themeBtnInactive: "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60",
        avatarStatusText: "text-[#0b836c] font-semibold",
        profileArrow: "text-slate-500",
      }
    : sidebarColor === "violet"
    ? {
        // Mode 3: Royal Obsidian / Deep Violet (3D Holographic Neon Depth)
        aside: "bg-gradient-to-b from-[#0f0728] via-[#1a0c43] to-[#0f0728] text-slate-100 border-r border-[#3b1d82] shadow-[8px_0_32px_rgba(26,12,67,0.5)]",
        brandBar: "border-[#3b1d82] bg-[#0a041c]/90 backdrop-blur-sm",
        searchBar: "border-[#3b1d82]/80 bg-[#0a041c]/80",
        searchInput: "bg-[#070214] border border-[#4d25a8] text-violet-50 placeholder-violet-400/50 focus:border-violet-300 focus:ring-2 focus:ring-violet-400/30 shadow-inner",
        collapseBtn: "border-[#4d25a8] bg-[#24115b] text-violet-100 hover:bg-[#32177d] shadow-[0_2px_8px_rgba(77,37,168,0.3)] hover:shadow-[0_4px_12px_rgba(77,37,168,0.5)] active:translate-y-0.5 transition-all",
        navActive: "bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 text-white font-black shadow-[0_4px_16px_rgba(168,85,247,0.45)] -translate-y-0.5 border border-fuchsia-400/40",
        navHover: "text-violet-100 hover:bg-[#24115b] hover:text-white hover:shadow-[0_4px_12px_rgba(0,0,0,0.3)] hover:-translate-y-0.5 active:translate-y-0",
        sectionActive: "bg-gradient-to-b from-[#24115b] to-[#1a0c43] border-violet-400/80 shadow-[0_8px_24px_rgba(36,17,91,0.6)] ring-1 ring-violet-300/30",
        sectionInactive: "bg-gradient-to-b from-[#150938] to-[#10062c] border-[#2f176b] shadow-[0_3px_10px_rgba(0,0,0,0.3)] hover:border-violet-400/60 hover:shadow-[0_6px_20px_rgba(168,85,247,0.2)] hover:-translate-y-0.5 active:translate-y-0",
        sectionIconActive: "bg-gradient-to-tr from-violet-400 to-fuchsia-400 text-slate-950 font-bold shadow-[0_3px_12px_rgba(232,121,249,0.5)] scale-105",
        sectionIconInactive: "bg-[#27135e] text-violet-300 shadow-inner group-hover:bg-[#341a7d] group-hover:text-fuchsia-300",
        sectionTextActive: "text-white font-black tracking-tight",
        sectionTextInactive: "text-violet-100 font-semibold hover:text-white",
        chevronActive: "rotate-0 text-fuchsia-300 scale-110",
        submenuArea: "border-[#3b1d82] bg-gradient-to-b from-[#0a041c] to-[#070214] shadow-inner",
        subitemActive: "bg-gradient-to-r from-[#32177d] to-[#3f199e] text-fuchsia-200 font-bold shadow-[0_4px_14px_rgba(168,85,247,0.3)] border border-fuchsia-400/60 -translate-y-0.5 ring-1 ring-fuchsia-400/30",
        subitemHover: "text-violet-100 hover:text-white hover:bg-[#24115b]/90 hover:shadow-xs hover:-translate-y-0.5 active:translate-y-0",
        subitemArrowActive: "opacity-100 text-fuchsia-300 font-black translate-x-1",
        subitemArrow: "opacity-0 group-hover:opacity-100 text-violet-400 group-hover:translate-x-0.5",
        footer: "border-[#3b1d82] bg-[#0a041c] text-violet-300/70",
        navbar: "bg-gradient-to-r from-[#0f0728] via-[#1a0c43] to-[#0f0728] border-b border-[#3b1d82] text-white shadow-[0_4px_24px_rgba(15,7,40,0.6)]",
        navBtn: "border-[#4d25a8] bg-[#24115b] hover:bg-[#32177d] text-white shadow-xs",
        visitLink: "bg-[#24115b] text-violet-200 hover:bg-[#32177d] border border-violet-400/40 shadow-xs font-bold",
        themeBar: "bg-[#0a041c] border-[#3b1d82]",
        djAdmin: "bg-[#24115b] hover:bg-[#32177d] text-white border-[#4d25a8] font-bold shadow-xs",
        clock: "bg-[#070214] border-[#4d25a8] text-violet-300 font-black shadow-inner",
        clockDot: "bg-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.8)]",
        profileBtn: "bg-[#24115b] border-[#4d25a8] hover:bg-[#32177d] text-white shadow-[0_2px_8px_rgba(36,17,91,0.4)] font-bold",
        profileDropdown: "bg-[#130833] border-[#3b1d82] text-slate-100 shadow-2xl",
        profileDropdownHeader: "border-[#3b1d82] bg-[#070214]",
        logoText: "text-white font-black",
        titleText: "text-white/90 font-bold",
        titleDivider: "text-white/40",
        accentColor: "text-fuchsia-300 font-black",
        badgePillBg: "bg-black/25 border-white/10 text-white",
        badgePillActive: "bg-violet-400 text-slate-950 shadow-xs font-black",
        badgePillInactive: "text-violet-100/70 hover:text-white font-semibold",
        themeBtnActive: "bg-white text-slate-900 shadow-xs",
        themeBtnInactive: "text-white/75 hover:text-white hover:bg-white/10",
        avatarStatusText: "text-emerald-300 font-semibold",
        profileArrow: "text-white/70",
      }
    : {
        // Mode 2: Emerald Prestige / Deep Pine Teal (3D Gemstone Depth)
        aside: "bg-gradient-to-b from-[#022c22] via-[#043e33] to-[#022c22] text-slate-100 border-r border-[#0d6154] shadow-[8px_0_32px_rgba(2,44,34,0.5)]",
        brandBar: "border-[#0d6154] bg-[#011f18]/90 backdrop-blur-sm",
        searchBar: "border-[#0d6154]/80 bg-[#011f18]/80",
        searchInput: "bg-[#011410] border border-[#117666] text-emerald-50 placeholder-emerald-400/50 focus:border-emerald-300 focus:ring-2 focus:ring-emerald-400/30 shadow-inner",
        collapseBtn: "border-[#117666] bg-[#064e41] text-emerald-100 hover:bg-[#0a6656] shadow-[0_2px_8px_rgba(6,78,65,0.4)] hover:shadow-[0_4px_12px_rgba(6,78,65,0.6)] active:translate-y-0.5 transition-all",
        navActive: "bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 font-black shadow-[0_4px_16px_rgba(16,185,129,0.45)] -translate-y-0.5 border border-emerald-300/40",
        navHover: "text-emerald-100 hover:bg-[#064e41] hover:text-white hover:shadow-[0_4px_12px_rgba(0,0,0,0.3)] hover:-translate-y-0.5 active:translate-y-0",
        sectionActive: "bg-gradient-to-b from-[#064e41] to-[#043b31] border-emerald-400/80 shadow-[0_8px_24px_rgba(6,78,65,0.6)] ring-1 ring-emerald-300/30",
        sectionInactive: "bg-gradient-to-b from-[#033328] to-[#02271f] border-[#0a4d41] shadow-[0_3px_10px_rgba(0,0,0,0.3)] hover:border-emerald-400/60 hover:shadow-[0_6px_20px_rgba(16,185,129,0.2)] hover:-translate-y-0.5 active:translate-y-0",
        sectionIconActive: "bg-gradient-to-tr from-emerald-400 to-teal-300 text-slate-950 font-bold shadow-[0_3px_12px_rgba(52,211,153,0.5)] scale-105",
        sectionIconInactive: "bg-[#084238] text-emerald-300 shadow-inner group-hover:bg-[#0b5447] group-hover:text-teal-200",
        sectionTextActive: "text-white font-black tracking-tight",
        sectionTextInactive: "text-emerald-100 font-semibold hover:text-white",
        chevronActive: "rotate-0 text-emerald-300 scale-110",
        submenuArea: "border-[#0d6154] bg-gradient-to-b from-[#011f18] to-[#011410] shadow-inner",
        subitemActive: "bg-gradient-to-r from-[#0a5749] to-[#0e6f5d] text-emerald-100 font-bold shadow-[0_4px_14px_rgba(16,185,129,0.3)] border border-emerald-300/60 -translate-y-0.5 ring-1 ring-emerald-300/30",
        subitemHover: "text-emerald-100 hover:text-white hover:bg-[#064e41]/90 hover:shadow-xs hover:-translate-y-0.5 active:translate-y-0",
        subitemArrowActive: "opacity-100 text-emerald-300 font-black translate-x-1",
        subitemArrow: "opacity-0 group-hover:opacity-100 text-emerald-400 group-hover:translate-x-0.5",
        footer: "border-[#0d6154] bg-[#011f18] text-emerald-300/70",
        navbar: "bg-gradient-to-r from-[#022c22] via-[#043e33] to-[#022c22] border-b border-[#0d6154] text-white shadow-[0_4px_24px_rgba(2,44,34,0.6)]",
        navBtn: "border-[#117666] bg-[#064e41] hover:bg-[#0a6656] text-white shadow-xs",
        visitLink: "bg-[#064e41] text-emerald-200 hover:bg-[#0a6656] border border-emerald-400/40 shadow-xs font-bold",
        themeBar: "bg-[#011f18] border-[#0d6154]",
        djAdmin: "bg-[#064e41] hover:bg-[#0a6656] text-white border-[#117666] font-bold shadow-xs",
        clock: "bg-[#011410] border-[#117666] text-emerald-300 font-black shadow-inner",
        clockDot: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]",
        profileBtn: "bg-[#064e41] border-[#117666] hover:bg-[#0a6656] text-white shadow-[0_2px_8px_rgba(6,78,65,0.4)] font-bold",
        profileDropdown: "bg-[#02271f] border-[#0d6154] text-slate-100 shadow-2xl",
        profileDropdownHeader: "border-[#0d6154] bg-[#011410]",
        logoText: "text-white font-black",
        titleText: "text-white/90 font-bold",
        titleDivider: "text-white/40",
        accentColor: "text-emerald-300 font-black",
        badgePillBg: "bg-black/25 border-white/10 text-white",
        badgePillActive: "bg-emerald-400 text-slate-950 shadow-xs font-black",
        badgePillInactive: "text-emerald-100/70 hover:text-white font-semibold",
        themeBtnActive: "bg-white text-slate-900 shadow-xs",
        themeBtnInactive: "text-white/75 hover:text-white hover:bg-white/10",
        avatarStatusText: "text-emerald-300 font-semibold",
        profileArrow: "text-white/70",
      };

  const [currentTime, setCurrentTime] = useState<string>("00 : 00 : 00");
  const [user, setUser] = useState<{
    full_name?: string;
    email?: string;
    roles?: string[];
    is_staff?: boolean;
  } | null>(null);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState<boolean>(false);
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const isLoggingOutRef = useRef<boolean>(false);

  useEffect(() => {
    let active = true;
    const checkUserAuth = async () => {
      if (typeof window === "undefined" || isLoggingOutRef.current) return;
      try {
        const token = getAccessToken();
        if (!token) {
          clearAuthSession();
          if (active) {
            setUser(null);
            const target = pathname && pathname.startsWith("/dashboard") ? pathname : "/dashboard";
            router.replace(`/login?redirect=${encodeURIComponent(target)}`);
          }
          return;
        }

        const cachedUser = getStoredUserInfo();
        if (cachedUser) {
          setUser(cachedUser);
        }
        const res: any = await apiClient.get("/auth/me").catch(() => null);
        if (!active || isLoggingOutRef.current || !getAccessToken()) return;
        if (res?.success && res.data && (res.data.is_staff || res.data.is_superuser)) {
          setUser(res.data);
          setStoredUserInfo(res.data);
        } else {
          clearAuthSession();
          setUser(null);
          const target = pathname && pathname.startsWith("/dashboard") ? pathname : "/dashboard";
          router.replace(`/login?redirect=${encodeURIComponent(target)}`);
        }
      } catch {
        if (active && !isLoggingOutRef.current) {
          setUser(null);
          const target = pathname && pathname.startsWith("/dashboard") ? pathname : "/dashboard";
          router.replace(`/login?redirect=${encodeURIComponent(target)}`);
        }
      }
    };
    checkUserAuth();
    const handleAuthChange = () => checkUserAuth();
    const handleStorageChange = (e: StorageEvent) => {
      if (
        e.key !== null &&
        e.key !== "access_token" &&
        e.key !== "refresh_token" &&
        e.key !== "user_info"
      ) {
        return;
      }
      checkUserAuth();
    };
    window.addEventListener("authchange", handleAuthChange);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      active = false;
      window.removeEventListener("authchange", handleAuthChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [pathname, router]);

  // Close profile dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target as Node)) {
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    isLoggingOutRef.current = true;
    setUser(null);
    setProfileDropdownOpen(false);

    if (typeof window !== "undefined") {
      const accessToken = getAccessToken();
      const refreshToken = getRefreshToken();

      clearAuthSession();

      try {
        await apiClient
          .post(
            "/auth/logout",
            refreshToken ? { refresh_token: refreshToken } : {},
            accessToken ? { token: accessToken } : undefined
          )
          .catch(() => {});
      } catch {}
    }

    router.replace("/login");
  };

  // Live Digital Clock (HH : MM : SS)
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const h = String(now.getHours()).padStart(2, "0");
      const m = String(now.getMinutes()).padStart(2, "0");
      const s = String(now.getSeconds()).padStart(2, "0");
      setCurrentTime(`${h} : ${m} : ${s}`);
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // Filtered catalog sections
  const filteredSections = useMemo(() => {
    if (!searchFilter.trim()) return PORASUNA_CATALOG_SECTIONS;
    const q = searchFilter.toLowerCase();
    return PORASUNA_CATALOG_SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items.filter(
        (it) =>
          it.name.toLowerCase().includes(q) ||
          Boolean(it.keywords && it.keywords.toLowerCase().includes(q))
      ),
    })).filter(
      (sec) =>
        sec.title.toLowerCase().includes(q) ||
        sec.englishTitle.toLowerCase().includes(q) ||
        sec.items.length > 0
    );
  }, [searchFilter]);

  const sidebarColorOptions = [
    {
      id: "white" as const,
      icon: "⚪",
      label: language === "en" ? "White" : "হোয়াইট",
      title: "হোয়াইট / লাইট মোড (Clean White & Slate)",
      activeClass: "bg-[#0b836c] text-white shadow-xs",
    },
    {
      id: "emerald" as const,
      icon: "🌿",
      label: language === "en" ? "Emerald" : "পান্না",
      title: "পান্না মোড (Emerald Prestige)",
      activeClass: "bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950 shadow-xs ring-1 ring-emerald-300/50",
    },
    {
      id: "violet" as const,
      icon: "🔮",
      label: language === "en" ? "Violet" : "ভায়োলেট",
      title: "ভায়োলেট মোড (Royal Obsidian)",
      activeClass: "bg-gradient-to-r from-violet-400 to-fuchsia-400 text-slate-950 shadow-xs ring-1 ring-violet-300/50",
    },
  ];

  const themeOptions = [
    { id: "light" as const, icon: Sun, title: "লাইট থিম (Light)" },
    { id: "dark" as const, icon: Moon, title: "ডার্ক থিম (Dark)" },
    { id: "navy" as const, icon: Palette, title: "নেভি থিম (Navy)" },
  ];

  const renderSidebarColorButtons = (compact = false) =>
    sidebarColorOptions.map((opt) => (
      <button
        key={opt.id}
        type="button"
        onClick={() => handleSidebarColorChange(opt.id)}
        title={opt.title}
        aria-label={opt.title}
        className={`flex items-center gap-1 sm:gap-1.5 ${
          compact ? "px-2 py-1 rounded-md text-xs" : "px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold"
        } transition cursor-pointer ${
          sidebarColor === opt.id ? opt.activeClass : sb.badgePillInactive
        }`}
      >
        <span>{opt.icon}</span>
        {!compact && <span className="text-[11px] font-extrabold hidden sm:inline">{opt.label}</span>}
      </button>
    ));

  const renderThemeButtons = (compact = false) =>
    themeOptions.map((opt) => {
      const TIcon = opt.icon;
      return (
        <button
          key={opt.id}
          type="button"
          onClick={() => handleThemeChange(opt.id)}
          title={opt.title}
          aria-label={opt.title}
          className={`p-1.5 ${compact ? "rounded-md" : "rounded-lg"} transition cursor-pointer ${
            theme === opt.id ? sb.themeBtnActive : sb.themeBtnInactive
          }`}
        >
          <TIcon className="w-3.5 h-3.5" />
        </button>
      );
    });

  return (
    <div
      data-dashboard-theme={theme}
      className={`min-h-screen flex flex-row font-sans antialiased selection:bg-emerald-500 selection:text-white transition-colors duration-200 ${
        theme === "dark"
          ? "bg-[#0b0f19] text-slate-100"
          : theme === "navy"
          ? "bg-[#070d1e] text-slate-100"
          : "bg-[#f8fafc] text-slate-800"
      }`}
    >
      {/* Global CSS Theme overrides for child pages & cards (screen-only so print remains clean white; excludes sidebar, header & storefront preview) */}
      <style jsx global>{`
        @media screen {
          [data-dashboard-theme="dark"] {
            --dash-surface: #141c2e;
            --dash-surface-muted: #0b101c;
            --dash-surface-hover: #1b263d;
            --dash-border: #243047;
            --dash-input-bg: #0d1424;
            --dash-input-border: #27354d;
            --dash-text: #f1f5f9;
            --dash-text-muted: #cbd5e1;
            --dash-text-dim: #94a3b8;
            --dash-muted-pill: #1e293b;
            --dash-tint: rgba(11, 131, 108, 0.14);
            --dash-hero-bg: linear-gradient(135deg, #063026 0%, #0d1b2a 60%, #09121e 100%);
            --dash-hero-border: rgba(16, 185, 129, 0.55);
            --dash-hero-shadow: 0 0 0 1px rgba(16, 185, 129, 0.25), 0 10px 24px -10px rgba(6, 78, 59, 0.45);
          }

          [data-dashboard-theme="navy"] {
            --dash-surface: #0d1b38;
            --dash-surface-muted: #070e24;
            --dash-surface-hover: #13244a;
            --dash-border: #1d2f58;
            --dash-input-bg: #09132e;
            --dash-input-border: #223868;
            --dash-text: #f0f6fc;
            --dash-text-muted: #cbd5e1;
            --dash-text-dim: #94a9d4;
            --dash-muted-pill: #162447;
            --dash-tint: rgba(11, 131, 108, 0.18);
            --dash-hero-bg: linear-gradient(135deg, #06352e 0%, #0b1c3c 60%, #08122b 100%);
            --dash-hero-border: rgba(52, 211, 153, 0.5);
            --dash-hero-shadow: 0 0 0 1px rgba(52, 211, 153, 0.25), 0 10px 24px -10px rgba(16, 185, 129, 0.35);
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-white,
            .bg-white\/95,
            .bg-white\/90,
            .bg-white\/80,
            .bg-white\/60
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: var(--dash-surface) !important;
            color: var(--dash-text) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .border-slate-100,
            .border-slate-200,
            .border-slate-200\/50,
            .border-slate-200\/60,
            .border-slate-200\/70,
            .border-slate-200\/80,
            .border-slate-200\/90,
            .border-slate-300,
            .border-gray-100,
            .border-gray-200,
            .border-gray-300
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            border-color: var(--dash-border) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .divide-slate-100,
            .divide-slate-200,
            .divide-gray-100,
            .divide-gray-200
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) > :not([hidden]) ~ :not([hidden]) {
            border-color: var(--dash-border) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-slate-800,
            .text-slate-900,
            .text-gray-800,
            .text-gray-900
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: var(--dash-text) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-slate-600,
            .text-slate-700,
            .text-gray-600,
            .text-gray-700
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: var(--dash-text-muted) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-slate-400,
            .text-slate-500,
            .text-gray-400,
            .text-gray-500
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: var(--dash-text-dim) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-slate-50,
            .bg-slate-50\/30,
            .bg-slate-50\/40,
            .bg-slate-50\/50,
            .bg-slate-50\/60,
            .bg-slate-50\/70,
            .bg-slate-50\/80,
            .bg-slate-50\/90,
            .bg-slate-100,
            .bg-slate-100\/50,
            .bg-slate-100\/60,
            .bg-slate-100\/70,
            .bg-slate-100\/80,
            .bg-gray-50,
            .bg-gray-50\/40,
            .bg-gray-50\/50,
            .bg-gray-50\/70,
            .bg-gray-50\/75,
            .bg-gray-50\/80,
            .bg-gray-100
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: var(--dash-surface-muted) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-slate-200,
            .bg-slate-200\/70,
            .bg-gray-200,
            .bg-gray-200\/60
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: var(--dash-muted-pill) !important;
            color: var(--dash-text-muted) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .from-slate-50,
            .from-gray-50,
            .from-\[\#edf7f5\],
            .from-indigo-50\/70
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            --tw-gradient-from: var(--dash-surface) var(--tw-gradient-from-position) !important;
            --tw-gradient-to: var(--dash-surface-muted) var(--tw-gradient-to-position) !important;
            --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .to-white,
            .via-white,
            .to-\[\#edf7f5\],
            .to-emerald-50,
            .to-emerald-50\/40,
            .to-purple-50\/40,
            .to-indigo-50\/50
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            --tw-gradient-to: var(--dash-surface-muted) var(--tw-gradient-to-position) !important;
            --tw-gradient-via: var(--dash-surface) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-emerald-50,
            .bg-emerald-50\/40,
            .bg-emerald-50\/70,
            .bg-emerald-100
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: rgba(16, 185, 129, 0.14) !important;
            border-color: rgba(16, 185, 129, 0.35) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-purple-50,
            .bg-purple-50\/50,
            .bg-purple-50\/70,
            .bg-purple-100
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: rgba(168, 85, 247, 0.14) !important;
            border-color: rgba(168, 85, 247, 0.35) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-indigo-50,
            .bg-indigo-50\/70
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: rgba(99, 102, 241, 0.14) !important;
            border-color: rgba(99, 102, 241, 0.35) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-pink-50,
            .bg-pink-50\/40,
            .bg-pink-50\/70,
            .bg-rose-50,
            .bg-rose-50\/70,
            .bg-rose-100
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: rgba(236, 72, 153, 0.14) !important;
            border-color: rgba(236, 72, 153, 0.35) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-orange-50\/40,
            .bg-amber-50,
            .bg-amber-50\/70,
            .bg-amber-50\/80,
            .bg-amber-100
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: rgba(245, 158, 11, 0.14) !important;
            border-color: rgba(245, 158, 11, 0.35) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-blue-50,
            .bg-blue-50\/30,
            .bg-blue-50\/70,
            .bg-blue-100
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: rgba(59, 130, 246, 0.14) !important;
            border-color: rgba(59, 130, 246, 0.35) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) .bg-cyan-50:not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: rgba(6, 182, 212, 0.14) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .bg-\[\#edf7f5\],
            .bg-\[\#edf7f5\]\/35,
            .bg-\[\#edf7f5\]\/40,
            .bg-\[\#edf7f5\]\/60,
            .bg-\[\#edf7f5\]\/70
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: var(--dash-tint) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-emerald-900,
            .text-emerald-800,
            .text-emerald-700,
            .text-emerald-600
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: #6ee7b7 !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-purple-900,
            .text-purple-800,
            .text-purple-700,
            .text-purple-600
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: #d8b4fe !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-indigo-800,
            .text-indigo-700,
            .text-indigo-600
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: #a5b4fc !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-rose-900,
            .text-rose-800,
            .text-rose-700,
            .text-rose-600
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: #fda4af !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-amber-900,
            .text-amber-800,
            .text-amber-700,
            .text-amber-600
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: #fcd34d !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-pink-800,
            .text-pink-700,
            .text-orange-800
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: #fdba74 !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .text-blue-900,
            .text-blue-800,
            .text-blue-700,
            .text-blue-600
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            color: #93c5fd !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            .hover\:bg-slate-50,
            .hover\:bg-slate-50\/80,
            .hover\:bg-slate-100,
            .hover\:bg-gray-50,
            .hover\:bg-gray-50\/70,
            .hover\:bg-gray-50\/80,
            .hover\:bg-gray-100
          ):hover:not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: var(--dash-surface-hover) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) .finance-hero-card:not(.cms-storefront-light *) {
            background-image: var(--dash-hero-bg) !important;
            border-color: var(--dash-hero-border) !important;
            box-shadow: var(--dash-hero-shadow) !important;
          }

          :is([data-dashboard-theme="dark"], [data-dashboard-theme="navy"]) :is(
            input,
            select,
            textarea
          ):not(.dashboard-sidebar *):not(.dashboard-header *):not(.cms-storefront-light):not(.cms-storefront-light *) {
            background-color: var(--dash-input-bg) !important;
            color: var(--dash-text) !important;
            border-color: var(--dash-input-border) !important;
          }
        }
      `}</style>

      {/* ==================================================================== */}
      {/* 1. LEFT SIDEBAR: EXACT PORASUNA CATALOGS & DYNAMIC THEMED DESIGN     */}
      {/* ==================================================================== */}
      <aside
        className={`dashboard-sidebar transition-all duration-300 shrink-0 flex-col justify-between z-40 h-screen shadow-xs ${sb.aside} ${
          mobileMenuOpen
            ? "fixed inset-y-0 left-0 w-72 max-w-[85vw] flex shadow-2xl"
            : `hidden md:flex md:sticky md:top-0 ${sidebarCollapsed ? "w-20" : "w-64 xl:w-72"}`
        }`}
      >
        <div className="flex flex-col h-full overflow-hidden">
          {/* Brand Header */}
          <div
            className={`h-16 flex items-center justify-between px-4 border-b shrink-0 transition-colors ${sb.brandBar}`}
          >
            {!sidebarCollapsed ? (
              <Link href="/dashboard" className="flex items-center group">
                <BrandLogo
                  variant="compact"
                  surface={sidebarColor === "white" ? "light" : "dark"}
                  size="sm"
                  title={language === "en" ? "Porasuna" : "পড়াশুনা"}
                />
              </Link>
            ) : (
              <BrandIcon
                sizeClassName="h-8 w-8"
                roundedClassName="rounded-lg"
                className="mx-auto"
              />
            )}

            <button
              onClick={() => {
                if (mobileMenuOpen) setMobileMenuOpen(false);
                else setSidebarCollapsed(!sidebarCollapsed);
              }}
              className={`p-1.5 rounded-lg border transition ${sb.collapseBtn}`}
              title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" />
              ) : sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Quick Search Box in Sidebar */}
          {!sidebarCollapsed && (
            <div
              className={`p-3 border-b shrink-0 transition-colors ${sb.searchBar}`}
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={language === "en" ? "Filter modules..." : "মডিউল খুঁজুন..."}
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className={`w-full pl-8 pr-3 py-1.5 rounded-lg text-xs transition shadow-2xs focus:outline-none focus:ring-1 ${sb.searchInput}`}
                />
              </div>
            </div>
          )}

          {/* Navigation Scrollable Area */}
          <nav className="p-3 space-y-1.5 overflow-y-auto flex-1 text-xs font-medium custom-scrollbar">
            {/* Main Overview Dashboard Link with 3D Effect */}
            <Link
              href="/dashboard"
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-semibold transition-all duration-200 mb-3 cursor-pointer ${
                pathname === "/dashboard"
                  ? sb.navActive
                  : sb.navHover
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110" />
              {!sidebarCollapsed && <span>{language === "en" ? "Dashboard Overview" : "ড্যাশবোর্ড ওভারভিউ"}</span>}
            </Link>

            {/* Our Exact 7 System Catalogs with 3D Animated Drawers & Submenus */}
            {filteredSections.map((sec) => {
              const IconComp = sec.icon;
              const isSectionActive = pathname?.startsWith(sec.route);
              const isOpen = Boolean(searchFilter.trim()) || Boolean(openSections[sec.id]);

              return (
                <div
                  key={sec.id}
                  className={`rounded-2xl border transition-all duration-300 ${
                    isSectionActive
                      ? sb.sectionActive
                      : sb.sectionInactive
                  } overflow-hidden group`}
                >
                  {/* Category Header (3D Floating Drawer Header) */}
                  <div
                    onClick={() => toggleSection(sec.id)}
                    className="flex items-center justify-between px-3.5 py-3 cursor-pointer transition select-none"
                    title={sec.title}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`p-2 rounded-xl shrink-0 transition-all duration-200 ${
                          isSectionActive
                            ? sb.sectionIconActive
                            : sb.sectionIconInactive
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                      </div>
                      {!sidebarCollapsed && (
                        <span
                          className={`leading-snug text-[12.5px] transition-colors ${
                            isSectionActive
                              ? sb.sectionTextActive
                              : sb.sectionTextInactive
                          }`}
                        >
                          {language === "en" ? sec.englishTitle : sec.title}
                        </span>
                      )}
                    </div>
                    {!sidebarCollapsed && (
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-300 ${
                          isOpen
                            ? sb.chevronActive
                            : "-rotate-90 text-slate-400 group-hover:text-slate-600"
                        }`}
                      />
                    )}
                  </div>

                  {/* Submenu Items (3D Card Stack with Smooth Elevation) */}
                  {!sidebarCollapsed && isOpen && (
                    <div
                      className={`px-2.5 py-2 space-y-1 border-t transition-all duration-300 ${sb.submenuArea}`}
                    >
                      {sec.items.map((it, idx) => {
                        const isSubActive = pathname === it.url;
                        const SubIcon = it.icon;
                        return (
                          <Link
                            key={idx}
                            href={it.url}
                            onClick={() => setMobileMenuOpen(false)}
                            title={it.name}
                            className={`relative flex items-center justify-between py-2 px-2.5 rounded-xl text-[11.5px] transition-all duration-200 group min-h-[40px] gap-2 cursor-pointer ${
                              isSubActive
                                ? `${sb.subitemActive} border-l-3 ${
                                    sidebarColor === "violet" ? "border-l-fuchsia-400" : "border-l-[#0b836c]"
                                  }`
                                : `${sb.subitemHover} border-l-3 border-l-transparent`
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 transition-all duration-200 ${
                                  isSubActive
                                    ? sidebarColor === "violet"
                                      ? "bg-fuchsia-400 scale-125 shadow-[0_0_8px_rgba(232,121,249,0.8)]"
                                      : "bg-[#0b836c] scale-125 shadow-[0_0_8px_rgba(11,131,108,0.7)]"
                                    : "bg-slate-300 group-hover:bg-slate-400 group-hover:scale-110"
                                }`}
                              />
                              {SubIcon && (
                                <SubIcon
                                  className={`w-3.5 h-3.5 shrink-0 transition-all duration-200 ${
                                    isSubActive
                                      ? sidebarColor === "violet"
                                        ? "opacity-100 scale-110 text-fuchsia-300"
                                        : sidebarColor === "emerald"
                                        ? "opacity-100 scale-110 text-emerald-200"
                                        : "opacity-100 scale-110 text-[#0b836c]"
                                      : "opacity-65 group-hover:opacity-100 group-hover:scale-110"
                                  }`}
                                />
                              )}
                              <span className="leading-snug break-words min-w-0 flex-1 font-medium">
                                {language === "en"
                                  ? it.name.match(/\(([^)]+)\)/)?.[1] || it.name
                                  : it.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 ml-1">
                              {it.badge && (
                                <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-[9px] font-black leading-none shadow-xs">
                                  {it.badge}
                                </span>
                              )}
                              <span
                                className={`transition-all duration-200 text-[11px] ${
                                  isSubActive
                                    ? sb.subitemArrowActive
                                    : sb.subitemArrow
                                }`}
                              >
                                →
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Sidebar Footer Info */}
          <div
            className={`p-3 border-t text-[11px] text-center shrink-0 transition-colors ${sb.footer}`}
          >
            {!sidebarCollapsed && <p>© 2026 JOS • Porasuna.com</p>}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-30 md:hidden transition-opacity"
        />
      )}

      {/* ==================================================================== */}
      {/* 2. MAIN CONTENT AREA & TOP NAVBAR                                    */}
      {/* ==================================================================== */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto min-h-screen">
        {/* Top Navbar Header */}
        <header
          className={`dashboard-header h-16 border-b px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-30 shadow-xs transition-colors duration-200 ${sb.navbar}`}
        >
          {/* Left: Mobile Drawer Trigger, Desktop Sidebar Toggle & Brand Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            {/* Mobile menu button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className={`p-2 rounded-lg border md:hidden transition shrink-0 ${sb.navBtn}`}
              title="Open Navigation"
              aria-label="Open Navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Desktop sidebar toggle button */}
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className={`p-2 rounded-full border hidden md:flex items-center justify-center transition shrink-0 ${sb.navBtn}`}
              title="Toggle Sidebar"
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>

            {/* Brand Logo & Title (পড়াশুনা.com / Porasuna.com) */}
            <div className="flex items-center gap-2 min-w-0">
              <Link href="/" className="flex items-center shrink-0" title={language === "en" ? "Visit Website" : "ওয়েবসাইটে যান"}>
                <BrandLogo
                  variant="compact"
                  surface={sidebarColor === "white" ? "light" : "dark"}
                  size="sm"
                  hideWordmarkOnMobile
                  title={language === "en" ? "Porasuna" : "পড়াশুনা"}
                />
              </Link>
              <span className={`hidden sm:inline ${sb.titleDivider}`}>|</span>
              <span
                className={`hidden sm:inline text-xs font-bold truncate tracking-wide ${sb.titleText}`}
              >
                {language === "en" ? "Control Panel" : "কন্ট্রোল প্যানেল"}
              </span>
            </div>

            {/* Quick Visit Storefront Link */}
            <Link
              href="/"
              target="_blank"
              className={`hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition shrink-0 ${sb.visitLink}`}
              title={language === "en" ? "Preview Website" : "ওয়েবসাইট প্রিভিউ দেখুন"}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{language === "en" ? "Visit Website" : "ওয়েবসাইটে যান"}</span>
            </Link>
          </div>

          {/* Right: Language Toggle, Drawer Color Modes, Theme Switchers, Live Clock, Admin Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Language Switcher Pill (Bangla / English) */}
            <button
              type="button"
              onClick={() => toggleLanguage()}
              className={`flex items-center p-0.5 sm:p-1 rounded-xl border gap-0.5 shadow-2xs transition backdrop-blur-md cursor-pointer select-none ${sb.badgePillBg}`}
              title="ভাষা পরিবর্তন করুন / Switch Language (বাং / EN)"
              aria-label="Switch Language"
            >
              <span
                className={`px-1.5 sm:px-2 py-1 rounded-lg text-[10px] sm:text-[11px] transition-all duration-200 leading-none ${
                  language === "bn"
                    ? sb.badgePillActive
                    : sb.badgePillInactive
                }`}
              >
                বাং
              </span>
              <span
                className={`px-1.5 sm:px-2 py-1 rounded-lg text-[10px] sm:text-[11px] transition-all duration-200 leading-none ${
                  language === "en"
                    ? sb.badgePillActive
                    : sb.badgePillInactive
                }`}
              >
                EN
              </span>
            </button>

            {/* 3 DISTINCT DRAWER / NAVBAR COLOR MODES: White Clean, Emerald & Violet */}
            <div className={`hidden md:flex items-center p-1 rounded-xl border gap-1 shadow-2xs transition backdrop-blur-md ${sb.badgePillBg}`}>
              {renderSidebarColorButtons()}
            </div>

            {/* Dashboard Theme Toggle: Light / Dark / Navy */}
            <div className={`hidden md:flex items-center p-1 rounded-xl border gap-0.5 shadow-2xs backdrop-blur-md ${sb.badgePillBg}`}>
              {renderThemeButtons()}
            </div>

            {/* Live Digital Clock (Harmonious Theme & High Contrast) */}
            <div
              className={`hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl border font-mono text-xs font-black tracking-widest shadow-2xs select-none transition-colors ${sb.clock}`}
            >
              <span className={`w-2 h-2 rounded-full animate-pulse ${sb.clockDot}`}></span>
              <span>{currentTime}</span>
            </div>

            {/* Admin Profile Pill & Dropdown */}
            <div className="relative" ref={profileDropdownRef}>
              <button
                onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                className={`flex items-center gap-2 p-1 sm:px-2.5 sm:py-1.5 rounded-xl border transition shadow-2xs cursor-pointer ${sb.profileBtn}`}
              >
                {/* Avatar with Active Green Dot */}
                <div className="relative shrink-0">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs shadow-xs border-2 border-white ring-1 ring-purple-300">
                    {user?.full_name ? user.full_name.charAt(0).toUpperCase() : "A"}
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full"></span>
                </div>

                {/* Profile Details (User Name & Active Status) */}
                <div className="text-left hidden md:block">
                  <div className="text-[12px] font-bold leading-tight">
                    {user?.full_name || "Platform Admin"}
                  </div>
                  <div className={`flex items-center gap-1 text-[10px] ${sb.avatarStatusText}`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span>{language === "en" ? "Active" : "অ্যাক্টিভ"}</span>
                  </div>
                </div>

                <ChevronDown className={`w-3.5 h-3.5 hidden sm:block ${sb.profileArrow}`} />
              </button>

              {/* Profile Dropdown Menu */}
              {profileDropdownOpen && (
                <div
                  className={`absolute right-0 mt-2 w-64 rounded-xl shadow-xl border py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150 ${sb.profileDropdown}`}
                >
                  {/* Dropdown Header: পড়াশুনা.com অ্যাডমিন ড্যাশবোর্ড */}
                  <div className={`px-4 py-3 border-b ${sb.profileDropdownHeader}`}>
                    <div className={`flex items-center gap-1.5 text-[11px] font-bold mb-1 ${sidebarColor === "white" ? "text-[#075E59]" : "text-emerald-300"}`}>
                      <BrandIcon sizeClassName="w-4 h-4" roundedClassName="rounded" />
                      <span>{language === "en" ? "Porasuna.com Admin Dashboard" : "পড়াশুনা.com অ্যাডমিন ড্যাশবোর্ড"}</span>
                    </div>
                    <p className={`text-xs font-bold truncate ${sidebarColor === "white" ? "text-slate-900" : "text-white"}`}>
                      {user?.full_name || "Platform Admin"}
                    </p>
                    <p className={`text-[11px] truncate ${sidebarColor === "white" ? "text-slate-500" : "text-slate-300 opacity-80"}`}>
                      {user?.email || "admin@porasuna.com"}
                    </p>
                    <div className={`mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${sidebarColor === "white" ? "bg-emerald-50 text-[#075E59] border border-emerald-200" : "bg-emerald-500/20 text-emerald-300"}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                      <span>{language === "en" ? "Super Admin • Active" : "সুপার অ্যাডমিন • অ্যাক্টিভ"}</span>
                    </div>
                  </div>

                  {/* Mobile-only Appearance & Drawer Controls (kept out of crowded mobile top bar) */}
                  <div
                    className={`md:hidden px-4 py-2.5 border-b space-y-2 ${
                      theme === "dark" || theme === "navy" ? "border-slate-700/80" : "border-slate-100"
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider opacity-60">
                      {language === "en" ? "Appearance" : "থিম ও কালার"}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className={`flex items-center p-0.5 rounded-lg border gap-0.5 ${sb.badgePillBg}`}>
                        {renderSidebarColorButtons(true)}
                      </div>
                      <div className={`flex items-center p-0.5 rounded-lg border gap-0.5 ${sb.badgePillBg}`}>
                        {renderThemeButtons(true)}
                      </div>
                    </div>
                  </div>

                  {/* Menu Links */}
                  <div className="py-1 text-xs">
                    <Link
                      href="/"
                      target="_blank"
                      onClick={() => setProfileDropdownOpen(false)}
                      className={`flex items-center gap-2.5 px-4 py-2 transition ${
                        theme === "dark" || theme === "navy"
                          ? "hover:bg-white/10 text-slate-200"
                          : "hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <Globe className="w-4 h-4 opacity-70" />
                      <span>{language === "en" ? "Visit Storefront" : "পড়াশুনা স্টোরফ্রন্টে যান"}</span>
                    </Link>


                    <Link
                      href="/dashboard/users/sessions"
                      onClick={() => setProfileDropdownOpen(false)}
                      className={`flex items-center gap-2.5 px-4 py-2 transition ${
                        theme === "dark" || theme === "navy"
                          ? "hover:bg-white/10 text-slate-200"
                          : "hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <Settings className="w-4 h-4 opacity-70" />
                      <span>{language === "en" ? "Sessions & Security" : "সেশন ও সিকিউরিটি সেটিংস"}</span>
                    </Link>
                  </div>

                  {/* Logout Button */}
                  <div
                    className={`pt-1 mt-1 border-t ${
                      theme === "dark" || theme === "navy" ? "border-slate-700/80" : "border-slate-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 transition text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{language === "en" ? "Sign Out" : "লগআউট করুন"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Dynamic Nested Content */}
        <div className="dashboard-content-area flex-1 flex flex-col">{children}</div>

        {/* Global Dashboard Footer */}
        <footer
          className={`py-4 border-t text-center text-xs transition-colors duration-200 ${
            theme === "dark"
              ? "bg-[#111827] border-slate-800 text-slate-400"
              : theme === "navy"
              ? "bg-[#0c152e] border-[#1a264a] text-slate-400"
              : "bg-white border-slate-200 text-slate-500"
          }`}
        >
          Copyright © 2026 <span className="font-semibold text-[#0b836c]">JOS</span>. All rights reserved.
        </footer>
      </div>
    </div>
  );
}
