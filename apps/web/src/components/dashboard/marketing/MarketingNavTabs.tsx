"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Target, Megaphone, BarChart3 } from "lucide-react";

interface MarketingNavTabsProps {
  eventsCount?: number;
  campaignsCount?: number;
  failedEventsCount?: number;
}

export default function MarketingNavTabs({
  eventsCount,
  campaignsCount,
  failedEventsCount,
}: MarketingNavTabsProps) {
  const pathname = usePathname();

  const tabs = [
    {
      href: "/dashboard/marketing",
      label: "CAPI ও GA4 ইভেন্টস",
      icon: Target,
      count: eventsCount,
      alertCount: failedEventsCount,
      exact: true,
    },
    {
      href: "/dashboard/marketing/campaigns",
      label: "ক্যাম্পেইন ও বিজ্ঞাপন ব্যয়",
      icon: Megaphone,
      count: campaignsCount,
      exact: false,
    },
    {
      href: "/dashboard/marketing/analytics",
      label: "ফুল BI অ্যানালিটিক্স",
      icon: BarChart3,
      exact: false,
    },
  ];

  return (
    <nav
      aria-label="মার্কেটিং ও মেটা CAPI নেভিগেশন"
      className="no-print bg-white rounded-xl border border-slate-200/90 p-2 shadow-xs flex items-center gap-1.5 overflow-x-auto snap-x text-xs font-semibold scrollbar-thin"
    >
      {tabs.map((tab) => {
        const isActive = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname?.startsWith(`${tab.href}/`);
        const Icon = tab.icon;

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`snap-start min-h-[40px] px-3 sm:px-4 py-2 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition shrink-0 ${
              isActive
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {tab.count}
              </span>
            )}
            {typeof tab.alertCount === "number" && tab.alertCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive ? "bg-rose-300 text-slate-950" : "bg-rose-100 text-rose-700"
                }`}
                title="ব্যর্থ ইভেন্ট"
              >
                {tab.alertCount} ব্যর্থ
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
