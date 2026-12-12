"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  TrendingUp,
  RefreshCw,
  ExternalLink,
  ShoppingCart,
  Eye,
  BookOpen,
  Users,
  Shield,
  ArrowUpRight,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";

// ============================================================================
// Custom Vector Illustration Graphics Matching User's Sample
// ============================================================================

function MonitorChartGraphic({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect x="6" y="10" width="68" height="46" rx="4" fill="#1E293B" stroke="#0F172A" strokeWidth="2.5" />
      <rect x="10" y="14" width="60" height="38" rx="2" fill="#0F172A" />
      <line x1="14" y1="46" x2="66" y2="46" stroke="#334155" strokeWidth="1.5" strokeDasharray="3 3" />
      <line x1="14" y1="34" x2="66" y2="34" stroke="#334155" strokeWidth="1.5" strokeDasharray="3 3" />
      <line x1="14" y1="22" x2="66" y2="22" stroke="#334155" strokeWidth="1.5" strokeDasharray="3 3" />
      <path
        d="M14 42 L26 36 L38 40 L48 24 L58 28 L66 18"
        stroke="#4ADE80"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M14 42 L26 36 L38 40 L48 24 L58 28 L66 18 L66 48 L14 48 Z" fill="#22C55E" fillOpacity="0.18" />
      <path d="M34 56 L30 68 L50 68 L46 56 Z" fill="#334155" stroke="#0F172A" strokeWidth="2" />
      <rect x="24" y="68" width="32" height="4" rx="2" fill="#475569" />
    </svg>
  );
}

function CalendarClockGraphic({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect x="8" y="10" width="50" height="52" rx="5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2.5" />
      <rect x="8" y="10" width="50" height="15" rx="5" fill="#1E293B" />
      <circle cx="18" cy="34" r="2.5" fill="#64748B" />
      <circle cx="28" cy="34" r="2.5" fill="#64748B" />
      <circle cx="38" cy="34" r="2.5" fill="#64748B" />
      <circle cx="48" cy="34" r="2.5" fill="#64748B" />
      <circle cx="18" cy="44" r="2.5" fill="#64748B" />
      <circle cx="28" cy="44" r="2.5" fill="#64748B" />
      <circle cx="38" cy="44" r="2.5" fill="#64748B" />
      <circle cx="18" cy="54" r="2.5" fill="#64748B" />
      <circle cx="28" cy="54" r="2.5" fill="#64748B" />
      <circle cx="56" cy="54" r="18" fill="#F59E0B" stroke="#1E293B" strokeWidth="2.5" />
      <circle cx="56" cy="54" r="14" fill="#FFFFFF" />
      <line x1="56" y1="54" x2="56" y2="44" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="56" y1="54" x2="64" y2="54" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function RisingCoinsGraphic({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect x="8" y="38" width="10" height="28" rx="2" fill="#E11D48" stroke="#1E293B" strokeWidth="2" />
      <rect x="22" y="28" width="10" height="38" rx="2" fill="#F43F5E" stroke="#1E293B" strokeWidth="2" />
      <rect x="36" y="18" width="10" height="48" rx="2" fill="#FB7185" stroke="#1E293B" strokeWidth="2" />
      <path d="M8 32 L22 22 L36 12 L50 4" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 2" />
      <polygon points="46,2 54,2 54,10" fill="#FFFFFF" />
      <ellipse cx="60" cy="58" rx="14" ry="5" fill="#FBBF24" stroke="#1E293B" strokeWidth="2" />
      <ellipse cx="60" cy="48" rx="14" ry="5" fill="#FCD34D" stroke="#1E293B" strokeWidth="2" />
      <ellipse cx="60" cy="38" rx="14" ry="5" fill="#FEF08A" stroke="#1E293B" strokeWidth="2" />
    </svg>
  );
}

function CandlestickMonitorGraphic({ className = "w-16 h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect x="6" y="10" width="68" height="48" rx="5" fill="#0F766E" stroke="#042F2E" strokeWidth="2.5" />
      <rect x="10" y="14" width="60" height="40" rx="3" fill="#134E4A" />
      <line x1="22" y1="20" x2="22" y2="46" stroke="#2DD4BF" strokeWidth="2" />
      <rect x="18" y="24" width="8" height="16" rx="1" fill="#2DD4BF" stroke="#042F2E" strokeWidth="1.5" />
      <line x1="38" y1="18" x2="38" y2="48" stroke="#F43F5E" strokeWidth="2" />
      <rect x="34" y="28" width="8" height="14" rx="1" fill="#F43F5E" stroke="#042F2E" strokeWidth="1.5" />
      <line x1="54" y1="16" x2="54" y2="44" stroke="#2DD4BF" strokeWidth="2" />
      <rect x="50" y="20" width="8" height="18" rx="1" fill="#2DD4BF" stroke="#042F2E" strokeWidth="1.5" />
      <path d="M34 58 L30 70 L50 70 L46 58 Z" fill="#042F2E" />
      <rect x="22" y="70" width="36" height="4" rx="2" fill="#0F766E" />
    </svg>
  );
}

export default function DashboardOverviewPage() {
  const [stats, setStats] = useState({
    today_orders: 0,
    week_orders: 0,
    month_orders: 0,
    pending_orders: 0,
    total_students: 0,
    total_instructors: 0,
    total_free_courses: 0,
    paid_courses: 0,
    total_amount: 0,
    currency: "BDT",
    recent_orders: [] as any[],
    chart_days: [] as any[],
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadStats = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res: any = await apiClient.get("/admin/dashboard/stats");
      if (res && res.success && res.data) {
        setStats((prev) => ({
          ...prev,
          ...res.data,
        }));
      } else {
        setLoadError("ড্যাশবোর্ডের লাইভ পরিসংখ্যান লোড করা যায়নি।");
      }
    } catch (err: any) {
      setLoadError(err?.message || "সার্ভার থেকে ড্যাশবোর্ড ডেটা আনতে ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  return (
    <main className="p-4 sm:p-6 lg:p-8 space-y-6 flex-1">
      {/* Header Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 text-[#0b836c] border border-emerald-200">
            <TrendingUp className="w-6 h-6 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">প্ল্যাটফর্ম ওভারভিউ ও স্ট্যাটিসটিক্স</h1>
            <p className="text-xs text-slate-500 font-medium">রিয়েল-টাইম প্ল্যাটফর্ম পরিসংখ্যান ও বিজনেস ড্যাশবোর্ড ওভারভিউ</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadStats}
            disabled={loading}
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer disabled:opacity-50"
            title="Refresh metrics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadStats}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 transition shrink-0 cursor-pointer"
          >
            পুনরায় চেষ্টা করুন
          </button>
        </div>
      )}

      {/* ================================================================== */}
      {/* 3x3 GRID OF 9 HIGH-CONTRAST PORASUNA STAT CARDS                    */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
        {/* 1. Today Order */}
        <Link
          href="/dashboard/orders"
          className="bg-gradient-to-br from-[#065f46] to-[#047857] border border-emerald-400/20 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200 flex items-center justify-between text-white group cursor-pointer"
        >
          <div className="w-1/2 flex items-center justify-center">
            <MonitorChartGraphic className="w-20 h-20 drop-shadow-sm group-hover:scale-105 transition-transform" />
          </div>
          <div className="w-1/2 text-center">
            <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${loading ? "opacity-60 animate-pulse" : ""}`}>
              {stats.today_orders}
            </div>
            <div className="text-xs sm:text-sm font-semibold opacity-95 mt-1">Today Order</div>
          </div>
        </Link>

        {/* 2. This Week Order */}
        <Link
          href="/dashboard/orders"
          className="bg-gradient-to-br from-[#b45309] to-[#d97706] border border-amber-300/20 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200 flex items-center justify-between text-white group cursor-pointer"
        >
          <div className="w-1/2 flex items-center justify-center">
            <CalendarClockGraphic className="w-20 h-20 drop-shadow-sm group-hover:scale-105 transition-transform" />
          </div>
          <div className="w-1/2 text-center">
            <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${loading ? "opacity-60 animate-pulse" : ""}`}>
              {stats.week_orders}
            </div>
            <div className="text-xs sm:text-sm font-semibold opacity-95 mt-1">This Week Order</div>
          </div>
        </Link>

        {/* 3. This Month Order */}
        <Link
          href="/dashboard/orders"
          className="bg-gradient-to-br from-[#c2410c] to-[#ea580c] border border-orange-300/20 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200 flex items-center justify-between text-white group cursor-pointer"
        >
          <div className="w-1/2 flex items-center justify-center">
            <CalendarClockGraphic className="w-20 h-20 drop-shadow-sm group-hover:scale-105 transition-transform" />
          </div>
          <div className="w-1/2 text-center">
            <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${loading ? "opacity-60 animate-pulse" : ""}`}>
              {stats.month_orders}
            </div>
            <div className="text-xs sm:text-sm font-semibold opacity-95 mt-1">This Month Order</div>
          </div>
        </Link>

        {/* 4. Pending Orders */}
        <Link
          href="/dashboard/orders?status=PENDING"
          className="bg-gradient-to-br from-[#be123c] to-[#e11d48] border border-rose-300/20 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200 flex items-center justify-between text-white group cursor-pointer"
        >
          <div className="w-1/2 flex items-center justify-center">
            <RisingCoinsGraphic className="w-20 h-20 drop-shadow-sm group-hover:scale-105 transition-transform" />
          </div>
          <div className="w-1/2 text-center">
            <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${loading ? "opacity-60 animate-pulse" : ""}`}>
              {stats.pending_orders}
            </div>
            <div className="text-xs sm:text-sm font-semibold opacity-95 mt-1">Pending</div>
          </div>
        </Link>

        {/* 5. Total Student (Brand Teal) */}
        <Link
          href="/dashboard/users"
          className="bg-gradient-to-br from-[#075e59] to-[#0b836c] border border-emerald-300/20 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200 flex items-center justify-between text-white group cursor-pointer"
        >
          <div className="w-1/2 flex items-center justify-center">
            <CandlestickMonitorGraphic className="w-20 h-20 drop-shadow-sm group-hover:scale-105 transition-transform" />
          </div>
          <div className="w-1/2 text-center">
            <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${loading ? "opacity-60 animate-pulse" : ""}`}>
              {stats.total_students}
            </div>
            <div className="text-xs sm:text-sm font-semibold opacity-95 mt-1">Total Student</div>
          </div>
        </Link>

        {/* 6. Total Instructor */}
        <Link
          href="/dashboard/ebooks/authors"
          className="bg-gradient-to-br from-[#5b21b6] to-[#7c3aed] border border-violet-300/20 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200 flex items-center justify-between text-white group cursor-pointer"
        >
          <div className="w-1/2 flex items-center justify-center">
            <CalendarClockGraphic className="w-20 h-20 drop-shadow-sm group-hover:scale-105 transition-transform" />
          </div>
          <div className="w-1/2 text-center">
            <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${loading ? "opacity-60 animate-pulse" : ""}`}>
              {stats.total_instructors}
            </div>
            <div className="text-xs sm:text-sm font-semibold opacity-95 mt-1">Total Instructor</div>
          </div>
        </Link>

        {/* 7. Total Free E-Book */}
        <Link
          href="/dashboard/ebooks"
          className="bg-gradient-to-br from-[#0f766e] to-[#0d9488] border border-teal-300/20 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200 flex items-center justify-between text-white group cursor-pointer"
        >
          <div className="w-1/2 flex items-center justify-center">
            <CalendarClockGraphic className="w-20 h-20 drop-shadow-sm group-hover:scale-105 transition-transform" />
          </div>
          <div className="w-1/2 text-center">
            <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${loading ? "opacity-60 animate-pulse" : ""}`}>
              {stats.total_free_courses}
            </div>
            <div className="text-xs sm:text-sm font-semibold opacity-95 mt-1">Total Free E-Book</div>
          </div>
        </Link>

        {/* 8. Paid E-Book */}
        <Link
          href="/dashboard/ebooks"
          className="bg-gradient-to-br from-[#1e3a8a] to-[#1d4ed8] border border-blue-300/20 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200 flex items-center justify-between text-white group cursor-pointer"
        >
          <div className="w-1/2 flex items-center justify-center">
            <CalendarClockGraphic className="w-20 h-20 drop-shadow-sm group-hover:scale-105 transition-transform" />
          </div>
          <div className="w-1/2 text-center">
            <div className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${loading ? "opacity-60 animate-pulse" : ""}`}>
              {stats.paid_courses}
            </div>
            <div className="text-xs sm:text-sm font-semibold opacity-95 mt-1">Paid E-Book</div>
          </div>
        </Link>

        {/* 9. Total Amount */}
        <Link
          href="/dashboard/finance"
          className="bg-gradient-to-br from-[#0f172a] to-[#065f46] border border-emerald-400/25 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200 flex items-center justify-between text-white group cursor-pointer"
        >
          <div className="w-1/2 flex items-center justify-center">
            <CandlestickMonitorGraphic className="w-20 h-20 drop-shadow-sm group-hover:scale-105 transition-transform" />
          </div>
          <div className="w-1/2 text-center">
            <div className={`text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight ${loading ? "opacity-60 animate-pulse" : ""}`}>
              ৳{stats.total_amount.toLocaleString()}
            </div>
            <div className="text-xs sm:text-sm font-semibold opacity-95 mt-1">Total Amount</div>
          </div>
        </Link>
      </div>

      {/* ================================================================== */}
      {/* QUICK CATALOG JUMP CARDS (ALL 7 PORASUNA CONTROL PANEL SECTIONS)   */}
      {/* ================================================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <Link
          href="/dashboard/users"
          className="p-3 bg-white rounded-xl border border-slate-200 hover:border-[#0b836c] hover:shadow-sm transition flex flex-col items-center text-center group"
        >
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-[#0b836c] flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
            <Shield className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold text-slate-800">ইউজার ও সিকিউরিটি</span>
          <span className="text-[10px] text-slate-400">৯টি মডিউল</span>
        </Link>

        <Link
          href="/dashboard/ebooks"
          className="p-3 bg-white rounded-xl border border-slate-200 hover:border-[#0b836c] hover:shadow-sm transition flex flex-col items-center text-center group"
        >
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-[#0b836c] flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold text-slate-800">ই-বুক ও স্টোরেজ</span>
          <span className="text-[10px] text-slate-400">৮টি মডিউল</span>
        </Link>

        <Link
          href="/dashboard/orders"
          className="p-3 bg-white rounded-xl border border-slate-200 hover:border-[#0b836c] hover:shadow-sm transition flex flex-col items-center text-center group"
        >
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
            <ShoppingCart className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold text-slate-800">ই-কমার্স ও পেমেন্ট</span>
          <span className="text-[10px] text-slate-400">৮টি মডিউল</span>
        </Link>

        <Link
          href="/dashboard/marketing"
          className="p-3 bg-white rounded-xl border border-slate-200 hover:border-[#0b836c] hover:shadow-sm transition flex flex-col items-center text-center group"
        >
          <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
            <TrendingUp className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold text-slate-800">মার্কেটিং ও CAPI</span>
          <span className="text-[10px] text-slate-400">৩টি মডিউল</span>
        </Link>

        <Link
          href="/dashboard/settings"
          className="p-3 bg-white rounded-xl border border-slate-200 hover:border-[#0b836c] hover:shadow-sm transition flex flex-col items-center text-center group"
        >
          <div className="w-9 h-9 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
            <HardDrive className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold text-slate-800">কোর প্ল্যাটফর্ম ও লগ</span>
          <span className="text-[10px] text-slate-400">৪টি মডিউল</span>
        </Link>

        <Link
          href="/dashboard/frontend"
          className="p-3 bg-white rounded-xl border border-slate-200 hover:border-[#0b836c] hover:shadow-sm transition flex flex-col items-center text-center group"
        >
          <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
            <Users className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold text-slate-800">ফ্রন্টএন্ড CMS</span>
          <span className="text-[10px] text-slate-400">৭টি মডিউল</span>
        </Link>

        <Link
          href="/dashboard/finance"
          className="p-3 bg-white rounded-xl border border-slate-200 hover:border-[#0b836c] hover:shadow-sm transition flex flex-col items-center text-center group"
        >
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-[#0b836c] flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
            <TrendingUp className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold text-slate-800">ফাইন্যান্স ও অ্যাকাউন্ট</span>
          <span className="text-[10px] text-slate-400">৬টি মডিউল</span>
        </Link>
      </div>

      {/* ================================================================== */}
      {/* RECENT ORDERS TABLE                                                */}
      {/* ================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-[#0b836c]" />
            <h3 className="font-bold text-sm text-slate-800">সাম্প্রতিক গ্রাহক অর্ডারসমূহ</h3>
          </div>
          <Link
            href="/dashboard/orders"
            className="text-xs text-[#0b836c] hover:text-[#075e59] font-semibold flex items-center gap-1"
          >
            <span>সকল অর্ডার দেখুন</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-200/70 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">Order Number</th>
                <th className="py-3 px-4">User / Customer</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stats.recent_orders && stats.recent_orders.length > 0 ? (
                stats.recent_orders.map((ord: any) => (
                  <tr key={ord.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 font-mono font-semibold text-[#0b836c]">
                      {ord.order_number}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {ord.user_email}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          ord.order_status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : ord.order_status === "PENDING"
                            ? "bg-amber-100 text-amber-800 border border-amber-300"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ord.order_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 font-mono">
                      ৳{ord.payable_amount?.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                      {ord.created_at}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/dashboard/orders?search=${ord.order_number}`}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-[#0b836c] bg-slate-100 hover:bg-emerald-50 px-2 py-1 rounded transition"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View</span>
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    {loading ? "অর্ডার তালিকা লোড হচ্ছে..." : "এখনও কোনো অর্ডার রেকর্ড করা হয়নি।"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

function HardDrive({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <line x1="22" y1="12" x2="2" y2="12"></line>
      <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>
      <line x1="6" y1="16" x2="6.01" y2="16"></line>
      <line x1="10" y1="16" x2="10.01" y2="16"></line>
    </svg>
  );
}
