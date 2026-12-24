"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  Home,
  ListTree,
  Loader2,
  Maximize2,
  Minimize2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandIcon } from "@/components/brand/BrandLogo";
import { toBengaliNumerals } from "@/lib/utils";
import { ReaderAcademicToolbar } from "./ReaderHeaderExtras";

interface ReaderHeaderBarProps {
  title: string;
  formatLabel: "HTML" | "PDF";
  isSample?: boolean;
  isAdminPreview?: boolean;
  isHudVisible: boolean;
  currentPage: number;
  totalPages: number;
  onClose?: () => void;
  onBuyNow?: () => void;
  onOpenToc: () => void;
  onJumpMasterToc: () => void;
  // Academic toolbar props
  isSearchActive: boolean;
  onOpenSearch: () => void;
  bookmarksCount: number;
  notesCount: number;
  onOpenNotesHub: () => void;
  isAiOpen?: boolean;
  onToggleAi?: () => void;
  isTtsOpen: boolean;
  onToggleTts: () => void;
  isPenActive: boolean;
  onTogglePen: () => void;
  crispVector?: boolean;
  onToggleCrispVector?: () => void;
  isSavedOffline?: boolean;
  savingOffline?: boolean;
  isOfflinePlayback?: boolean;
  onToggleOfflineSave?: () => void;
  streakDays?: number;
  estimatedRemainingMinutes?: number;
  // Download & Fullscreen & Settings
  canDownload?: boolean;
  downloading?: boolean;
  onDownload?: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenMobileSettings: () => void;
  hasActiveMobileBadges?: boolean;
  readingPercentage: number;
}

export function ReaderHeaderBar({
  title,
  formatLabel,
  isSample = false,
  isAdminPreview = false,
  isHudVisible,
  currentPage,
  totalPages,
  onClose,
  onBuyNow,
  onOpenToc,
  onJumpMasterToc,
  isSearchActive,
  onOpenSearch,
  bookmarksCount,
  notesCount,
  onOpenNotesHub,
  isAiOpen,
  onToggleAi,
  isTtsOpen,
  onToggleTts,
  isPenActive,
  onTogglePen,
  crispVector,
  onToggleCrispVector,
  isSavedOffline,
  savingOffline,
  isOfflinePlayback,
  onToggleOfflineSave,
  streakDays = 0,
  estimatedRemainingMinutes,
  canDownload = false,
  downloading = false,
  onDownload,
  isFullscreen,
  onToggleFullscreen,
  onOpenMobileSettings,
  hasActiveMobileBadges = false,
  readingPercentage,
}: ReaderHeaderBarProps) {
  const isHtml = formatLabel === "HTML";

  return (
    <div
      className={`fixed top-0 inset-x-0 z-30 transition-all duration-300 ease-out ${
        isHudVisible
          ? "translate-y-0 opacity-100"
          : "-translate-y-full opacity-0 pointer-events-none"
      }`}
    >
      <header className="w-full bg-slate-950/95 border-b border-slate-800/85 px-2 sm:px-4 pt-[max(0.45rem,env(safe-area-inset-top))] pb-2 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-3 text-slate-200 backdrop-blur-xl">
        {/* Left Side: Back Button, Title (with mobile micro-progress) & TOC Triggers */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          {onClose ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl shrink-0 px-2 sm:px-3 h-9"
              title="ফিরে যান"
            >
              <ArrowLeft className="w-4 h-4 sm:mr-1.5" />
              <span className="text-xs hidden sm:inline">ফিরে যান</span>
            </Button>
          ) : (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl shrink-0 px-2 sm:px-3 h-9"
              title="লাইব্রেরি"
            >
              <Link href="/library">
                <ArrowLeft className="w-4 h-4 sm:mr-1.5" />
                <span className="text-xs hidden sm:inline">লাইব্রেরি</span>
              </Link>
            </Button>
          )}

          <div className="h-4 w-px bg-slate-800 shrink-0 hidden sm:block" />

          {/* Book Title & Compact Mobile Status */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <BrandIcon
                sizeClassName="w-5 h-5 sm:w-6 sm:h-6"
                roundedClassName="rounded-md hidden sm:inline-flex"
              />
              <h2 className="text-xs sm:text-sm font-semibold truncate text-white">
                {title}
              </h2>
              {isSample && (
                <span className="text-[9px] sm:text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1.5 py-0.5 rounded font-semibold shrink-0 hidden sm:inline-flex">
                  নমুনা প্রিভিউ
                </span>
              )}
              <span className="text-[10px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded font-mono uppercase tracking-wider shrink-0 hidden xl:inline-flex">
                {formatLabel} ই-বুক
              </span>
              <span
                title={isAdminPreview ? "অ্যাডমিন/স্টাফ মোড (স্ক্রিনশট উন্মুক্ত)" : "অ্যান্টি-ক্যাপচার DRM সুরক্ষা সক্রিয়"}
                className={`items-center gap-1 text-[10px] border px-1.5 py-0.5 rounded shrink-0 ${
                  isAdminPreview
                    ? "hidden lg:inline-flex bg-purple-950/40 border-purple-800 text-purple-300 font-medium"
                    : "hidden 2xl:inline-flex bg-slate-900 border-slate-800 text-emerald-400"
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                <span>{isAdminPreview ? "স্টাফ প্রিভিউ" : "সুরক্ষিত"}</span>
              </span>
            </div>

            {/* Mobile-only clean metadata micro-row */}
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 sm:hidden leading-tight mt-0.5">
              <span className="font-mono text-emerald-400 font-semibold">
                {toBengaliNumerals(currentPage)}/{toBengaliNumerals(Math.max(1, totalPages))}
              </span>
              {isSample && (
                <span className="text-amber-300 font-medium">• নমুনা</span>
              )}
              {estimatedRemainingMinutes !== undefined && estimatedRemainingMinutes > 0 && (
                <span className="truncate text-slate-400">
                  • ~{toBengaliNumerals(estimatedRemainingMinutes)} মি.
                </span>
              )}
            </div>
          </div>

          {/* Table of Contents Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenToc}
            className="text-xs h-9 px-2 sm:px-3 bg-slate-900 border-slate-700 hover:bg-slate-800 text-emerald-400 hover:text-emerald-300 shrink-0 rounded-xl flex items-center gap-1"
            title="সূচিপত্র খুলুন"
          >
            <ListTree className="w-3.5 h-3.5" />
            <span className="hidden md:inline">সূচিপত্র</span>
          </Button>

          {/* Return to Master TOC Button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={onJumpMasterToc}
            className="text-xs h-8 px-2 text-slate-300 hover:text-white hover:bg-slate-800 shrink-0 rounded-lg hidden xl:flex items-center gap-1"
            title="মাস্টার সূচিপত্রে যান"
          >
            <Home className="w-3.5 h-3.5 text-blue-400" />
            <span>মাস্টার সূচি</span>
          </Button>
        </div>

        {/* Right Side Controls */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <ReaderAcademicToolbar
            isHtml={isHtml}
            isSearchActive={isSearchActive}
            onOpenSearch={onOpenSearch}
            bookmarksCount={bookmarksCount}
            notesCount={notesCount}
            onOpenNotesHub={onOpenNotesHub}
            isAiOpen={isAiOpen}
            onToggleAi={onToggleAi}
            isTtsOpen={isTtsOpen}
            onToggleTts={onToggleTts}
            isPenActive={isPenActive}
            onTogglePen={onTogglePen}
            crispVector={crispVector}
            onToggleCrispVector={onToggleCrispVector}
            isSavedOffline={isSavedOffline}
            savingOffline={savingOffline}
            isOfflinePlayback={isOfflinePlayback}
            onToggleOfflineSave={onToggleOfflineSave}
            streakDays={streakDays}
            estimatedRemainingMinutes={estimatedRemainingMinutes}
          />

          {isSample && onBuyNow && (
            <button
              type="button"
              onClick={onBuyNow}
              title="সম্পূর্ণ বইটি কিনুন"
              className="flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#0b836c] hover:bg-emerald-600 text-white text-xs font-bold transition shadow-sm shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">সম্পূর্ণ বইটি কিনুন</span>
              <span className="sm:hidden">কিনুন</span>
            </button>
          )}

          {canDownload && !isSample && onDownload && (
            <button
              onClick={onDownload}
              disabled={downloading}
              title="অফলাইনে পড়ার জন্য ডাউনলোড করুন"
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold transition disabled:opacity-50"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span className="hidden xl:inline">ডাউনলোড</span>
            </button>
          )}

          <button
            onClick={onToggleFullscreen}
            title={isFullscreen ? "ফুলস্ক্রিন বন্ধ করুন (ESC)" : "ফুলস্ক্রিন"}
            className="hidden sm:flex p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Mobile & Tablet All-Controls Settings Trigger */}
          <button
            onClick={onOpenMobileSettings}
            className="lg:hidden relative p-2 h-9 w-9 flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition active:scale-95"
            title="রিডার ডিসপ্লে, রিফ্লো ও পড়ার সেটিংস"
          >
            <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
            {hasActiveMobileBadges && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
            )}
          </button>
        </div>
      </header>

      {/* Top Mobile Thin Reading Progress Line */}
      <div className="w-full h-0.5 bg-slate-800/80 sm:hidden">
        <div
          className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(0, readingPercentage))}%` }}
        />
      </div>
    </div>
  );
}
