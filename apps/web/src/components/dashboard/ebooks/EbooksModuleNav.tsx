"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Layers,
  FolderTree,
  Users,
  FileCode,
  KeyRound,
  Compass,
  HardDrive,
  Sparkles,
} from "lucide-react";

export interface EbooksModuleCounts {
  ebooks?: number;
  combos?: number;
  categories?: number;
  authors?: number;
  files?: number;
  entitlements?: number;
  progress?: number;
}

interface EbooksModuleNavProps {
  counts?: EbooksModuleCounts;
}

export default function EbooksModuleNav({ counts }: EbooksModuleNavProps) {
  const pathname = usePathname();

  const tabs = [
    {
      href: "/dashboard/ebooks",
      label: "ডিজিটাল ই-বুকসমূহ",
      icon: BookOpen,
      count: counts?.ebooks,
      exact: true,
    },
    {
      href: "/dashboard/ebooks/combos",
      label: "কম্বো ও বান্ডেল",
      icon: Layers,
      count: counts?.combos,
      badge: "অফার",
    },
    {
      href: "/dashboard/ebooks/categories",
      label: "ক্যাটাগরিগুলো",
      icon: FolderTree,
      count: counts?.categories,
    },
    {
      href: "/dashboard/ebooks/authors",
      label: "লেখকবৃন্দ",
      icon: Users,
      count: counts?.authors,
    },
    {
      href: "/dashboard/ebooks/files",
      label: "ফাইল রেফারেন্স",
      icon: FileCode,
      count: counts?.files,
    },
    {
      href: "/dashboard/ebooks/entitlements",
      label: "লাইব্রেরি অধিকার",
      icon: KeyRound,
      count: counts?.entitlements,
    },
    {
      href: "/dashboard/ebooks/progress",
      label: "রিডিং প্রগ্রেস",
      icon: Compass,
      count: counts?.progress,
    },
    {
      href: "/dashboard/ebooks/storage",
      label: "স্টোরেজ ড্রাইভ",
      icon: HardDrive,
    },
    {
      href: "/dashboard/ebooks/ai-assistant",
      label: "AI অ্যাসিস্ট্যান্ট",
      icon: Sparkles,
      badge: "Gemini",
    },
  ];

  return (
    <nav
      aria-label="ডিজিটাল ই-বুক ও স্টোরেজ মডিউল নেভিগেশন"
      className="bg-white rounded-xl border border-gray-100 p-2 shadow-sm flex items-center gap-1.5 overflow-x-auto snap-x text-xs font-semibold scrollbar-thin"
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
            className={`snap-start min-h-[38px] px-3 sm:px-3.5 py-2 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition shrink-0 ${
              isActive
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                {tab.count}
              </span>
            )}
            {tab.badge && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                  isActive
                    ? "bg-amber-300 text-slate-900"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {tab.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
