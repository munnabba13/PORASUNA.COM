"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Wallet,
  BookOpen,
  Tag,
  ArrowDownRight,
  TrendingUp,
  Smartphone,
  Scale,
  Users,
} from "lucide-react";
import { FinancePeriodId, getPeriodRouteSuffix } from "@/hooks/useFinanceSummary";

export function FinanceNavTabs({
  period,
  startDate,
  endDate,
}: {
  period?: FinancePeriodId | string;
  startDate?: string;
  endDate?: string;
}) {
  const pathname = usePathname();
  const suffix = getPeriodRouteSuffix((period as FinancePeriodId) || "all", startDate, endDate);

  const tabs = [
    {
      name: "আর্থিক ওভারভিউ (KPI Hub)",
      url: "/dashboard/finance",
      icon: TrendingUp,
      exact: true,
    },
    {
      name: "আয় বিবরণী ও ক্লোজিং (Statements)",
      url: "/dashboard/finance/revenue",
      icon: BarChart3,
      exact: false,
    },
    {
      name: "ডাবল-এন্ট্রি লেজার (Ledger & CoA)",
      url: "/dashboard/finance/ledger",
      icon: Scale,
      exact: false,
    },
    {
      name: "পার্টি সাব-লেজার (Party Ledgers)",
      url: "/dashboard/finance/parties",
      icon: Users,
      exact: false,
    },
    {
      name: "গেটওয়ে রিকনসিলিয়েশন (Gateways)",
      url: "/dashboard/finance/reconciliation",
      icon: Wallet,
      exact: false,
    },
    {
      name: "রিসিভিং নম্বর কালেকশন (Receiving Numbers)",
      url: "/dashboard/finance/receiving-numbers",
      icon: Smartphone,
      exact: false,
    },
    {
      name: "বই, ক্যাটাগরি ও রয়্যালটি (Products)",
      url: "/dashboard/finance/products",
      icon: BookOpen,
      exact: false,
    },
    {
      name: "কুপন অডিট (Coupon Impact)",
      url: "/dashboard/finance/coupons",
      icon: Tag,
      exact: false,
    },
    {
      name: "রিফান্ড অডিট (Refunds Audit)",
      url: "/dashboard/finance/refunds",
      icon: ArrowDownRight,
      exact: false,
    },
  ];

  return (
    <nav
      aria-label="ফাইন্যান্স ও অ্যাকাউন্টিং মডিউল নেভিগেশন"
      className="no-print bg-white rounded-xl border border-slate-200/90 p-2 shadow-xs flex items-center gap-1.5 overflow-x-auto snap-x text-xs font-semibold scrollbar-thin"
    >
      {tabs.map((t) => {
        const Icon = t.icon;
        const isActive = t.exact ? pathname === t.url : pathname?.startsWith(t.url);
        return (
          <Link
            key={t.url}
            href={`${t.url}${suffix}`}
            className={`snap-start min-h-[38px] px-3 sm:px-3.5 py-2 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition shrink-0 ${
              isActive
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{t.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}
