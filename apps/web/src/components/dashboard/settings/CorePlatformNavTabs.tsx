"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sliders, Activity, ShieldCheck, Layers, Smartphone } from "lucide-react";

const CORE_PLATFORM_TABS = [
  {
    href: "/dashboard/settings",
    label: "প্ল্যাটফর্ম সেটিংস",
    icon: Sliders,
    activeClass: "bg-[#0b836c] text-white shadow-xs",
  },
  {
    href: "/dashboard/settings/health",
    label: "সিস্টেম ও সার্ভার হেলথ",
    icon: Activity,
    activeClass: "bg-[#0b836c] text-white shadow-xs",
  },
  {
    href: "/dashboard/settings/audit",
    label: "সিকিউরিটি ও অডিট লগ",
    icon: ShieldCheck,
    activeClass: "bg-[#0b836c] text-white shadow-xs",
  },
  {
    href: "/dashboard/settings/outbox",
    label: "আউটবক্স ইভেন্টস",
    icon: Layers,
    activeClass: "bg-[#0b836c] text-white shadow-xs",
  },
  {
    href: "/dashboard/settings/app-downloads",
    label: "অ্যাপ ডাউনলোড ও PWA",
    icon: Smartphone,
    activeClass: "bg-[#0b836c] text-white shadow-xs",
  },
];

export function CorePlatformNavTabs() {
  const pathname = usePathname();

  return (
    <div className="print:hidden bg-white rounded-xl border border-gray-100 p-1.5 shadow-sm flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full text-xs font-semibold">
      {CORE_PLATFORM_TABS.map((tab) => {
        const isActive =
          tab.href === "/dashboard/settings"
            ? pathname === "/dashboard/settings"
            : pathname.startsWith(tab.href);
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`px-3.5 py-2 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 shrink-0 ${
              isActive
                ? tab.activeClass
                : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
