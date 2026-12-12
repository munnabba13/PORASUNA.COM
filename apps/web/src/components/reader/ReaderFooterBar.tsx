"use client";

import React, { useState, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Maximize2,
  Minimize2,
  LayoutGrid,
  Moon,
  Sun,
  BookOpen,
  Type,
  Volume2,
  Play,
  Pause,
  Expand,
  Shrink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toBengaliNumerals } from "@/lib/utils";
import { PageLayoutMode, ReaderTheme } from "./reader-preferences";

interface ReaderFooterBarProps {
  currentPage: number;
  totalPages: number;
  readingPercentage: number;
  isSyncing: boolean;
  loadingDoc: boolean;
  isFullscreen: boolean;
  isHudVisible: boolean;
  layoutMode: PageLayoutMode;
  watermarkText?: string;
  pageSnippets?: string[];
  onNavigatePage: (page: number) => void;
  onStepPage: (delta: -1 | 1) => void;
  onOpenThumbnails: () => void;
  onJumpToToc: () => void;
  onToggleFullscreen: () => void;
  // Mobile Quick Action props
  isHtml?: boolean;
  theme?: ReaderTheme;
  onCycleTheme?: () => void;
  isReflowMode?: boolean;
  onToggleReflowMode?: () => void;
  isFitWidth?: boolean;
  onToggleFitWidth?: () => void;
  isTtsOpen?: boolean;
  onToggleTts?: () => void;
  isReadingMode?: boolean;
  isReadingPlaying?: boolean;
  onToggleReadingMode?: () => void;
  onOpenSettings?: () => void;
  leftControls?: React.ReactNode;
  rightControls?: React.ReactNode;
}

export function ReaderFooterBar({
  currentPage,
  totalPages,
  readingPercentage,
  isSyncing,
  loadingDoc,
  isFullscreen,
  isHudVisible,
  layoutMode,
  pageSnippets,
  onNavigatePage,
  onStepPage,
  onOpenThumbnails,
  onJumpToToc,
  onToggleFullscreen,
  isHtml = false,
  theme = "dark",
  onCycleTheme,
  isReflowMode = false,
  onToggleReflowMode,
  isFitWidth = false,
  onToggleFitWidth,
  isTtsOpen = false,
  onToggleTts,
  isReadingMode = false,
  isReadingPlaying = false,
  onToggleReadingMode,
  onOpenSettings,
  leftControls,
  rightControls,
}: ReaderFooterBarProps) {
  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const [pageDraft, setPageDraft] = useState<string>(String(currentPage));

  const activeScrub = scrubValue ?? currentPage;
  const safeTotal = Math.max(1, totalPages);
  const progressWidth = Math.min(100, Math.max(0, (activeScrub / safeTotal) * 100));

  useEffect(() => {
    setScrubValue(null);
    setPageDraft(String(currentPage));
  }, [currentPage]);

  const commitScrub = (val: number) => {
    setScrubValue(null);
    if (val >= 1 && val <= safeTotal && val !== currentPage) {
      onNavigatePage(val);
    }
  };

  const commitDraftPage = () => {
    const parsed = parseInt(pageDraft.trim(), 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= safeTotal) {
      if (parsed !== currentPage) {
        onNavigatePage(parsed);
      }
    } else {
      setPageDraft(String(currentPage));
    }
  };

  const scrubPreviewSnippet =
    scrubValue !== null && pageSnippets && pageSnippets[scrubValue - 1]
      ? pageSnippets[scrubValue - 1]
      : null;

  const ThemeIcon = theme === "dark" ? Moon : theme === "sepia" ? BookOpen : Sun;
  const themeLabel =
    theme === "dark"
      ? "ডার্ক"
      : theme === "sepia"
      ? "সেপিয়া"
      : theme === "ash"
      ? "অ্যাশ"
      : theme === "sage"
      ? "আই-কেয়ার"
      : "লাইট";

  return (
    <footer
      className={`fixed bottom-0 inset-x-0 w-full bg-slate-950/95 border-t border-slate-800/85 px-2 sm:px-4 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-slate-300 z-30 backdrop-blur-xl transition-all duration-300 ease-out ${
        isHudVisible
          ? "translate-y-0 opacity-100"
          : "translate-y-full opacity-0 pointer-events-none"
      }`}
    >
      {/* Floating Scrubber Bubble Tooltip while Dragging */}
      {scrubValue !== null && (
        <div className="fixed bottom-28 sm:bottom-20 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl bg-slate-900/95 border border-emerald-500/40 shadow-2xl backdrop-blur-md flex flex-col items-center gap-0.5 pointer-events-none animate-in fade-in duration-100">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <span className="text-emerald-400 font-mono">
              পৃষ্ঠা {toBengaliNumerals(scrubValue)} / {toBengaliNumerals(safeTotal)}
            </span>
            <span className="text-[11px] text-slate-400 font-mono">
              ({Math.round((scrubValue / safeTotal) * 100)}%)
            </span>
          </div>
          {scrubPreviewSnippet && (
            <span className="text-[11px] text-slate-300 max-w-[240px] truncate">
              {scrubPreviewSnippet}
            </span>
          )}
        </div>
      )}

      {/* Mobile-Only Ergonomic Quick Pill Bar (One-Tap Reflow / Theme / TTS / Auto-Scroll / Settings) */}
      <div className="flex sm:hidden items-center justify-between gap-1.5 pb-1.5 mb-1 border-b border-slate-800/70 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 shrink-0">
          {isHtml && onToggleReflowMode ? (
            <button
              type="button"
              onClick={onToggleReflowMode}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition active:scale-95 ${
                isReflowMode
                  ? "bg-emerald-600/25 border-emerald-500/60 text-emerald-300"
                  : "bg-slate-900 border-slate-800 text-slate-300"
              }`}
              title="মোবাইল রিফ্লো পড়া"
            >
              <Type className="w-3 h-3" />
              <span>{isReflowMode ? "রিফ্লো ✓" : "রিফ্লো"}</span>
            </button>
          ) : onToggleFitWidth ? (
            <button
              type="button"
              onClick={onToggleFitWidth}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition active:scale-95 ${
                isFitWidth
                  ? "bg-emerald-600/25 border-emerald-500/60 text-emerald-300"
                  : "bg-slate-900 border-slate-800 text-slate-300"
              }`}
              title="স্ক্রিন ফিট"
            >
              {isFitWidth ? <Shrink className="w-3 h-3" /> : <Expand className="w-3 h-3" />}
              <span>ফিট</span>
            </button>
          ) : null}

          {onCycleTheme && (
            <button
              type="button"
              onClick={onCycleTheme}
              className="h-7 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-[11px] font-medium flex items-center gap-1 transition active:scale-95"
              title="রিডার থিম পরিবর্তন (ডার্ক / সেপিয়া / অ্যাশ / আই-কেয়ার / লাইট)"
            >
              <ThemeIcon
                className={`w-3 h-3 ${
                  theme === "dark"
                    ? "text-sky-400"
                    : theme === "sepia"
                    ? "text-amber-300"
                    : theme === "ash"
                    ? "text-slate-300"
                    : theme === "sage"
                    ? "text-emerald-400"
                    : "text-amber-400"
                }`}
              />
              <span>{themeLabel}</span>
            </button>
          )}

          {onToggleTts && (
            <button
              type="button"
              onClick={onToggleTts}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition active:scale-95 ${
                isTtsOpen
                  ? "bg-emerald-600/25 border-emerald-500/60 text-emerald-300"
                  : "bg-slate-900 border-slate-800 text-slate-300"
              }`}
              title="অডিও রিডার (TTS)"
            >
              <Volume2 className="w-3 h-3" />
              <span>অডিও</span>
            </button>
          )}

          {onToggleReadingMode && (
            <button
              type="button"
              onClick={onToggleReadingMode}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition active:scale-95 ${
                isReadingMode
                  ? "bg-indigo-600/30 border-indigo-500/60 text-indigo-300"
                  : "bg-slate-900 border-slate-800 text-slate-300"
              }`}
              title="অটো-স্ক্রোল"
            >
              {isReadingMode && isReadingPlaying ? (
                <Pause className="w-3 h-3 fill-current" />
              ) : (
                <Play className="w-3 h-3 fill-current" />
              )}
              <span>অটো</span>
            </button>
          )}
        </div>

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="h-7 px-2 rounded-lg bg-slate-900 border border-slate-800 text-emerald-400 text-[10px] font-medium shrink-0 active:scale-95"
          >
            আরও
          </button>
        )}
      </div>

      {/* Interactive Page-Scale Scrubber Track */}
      <div className="flex items-center gap-2 mb-1.5 px-1">
        <span className="text-[10px] font-mono text-slate-500 shrink-0">১</span>
        <div className="relative flex-1 flex items-center h-5 sm:h-4">
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-75"
              style={{ width: `${progressWidth}%` }}
            />
          </div>
          <input
            type="range"
            min={1}
            max={safeTotal}
            step={1}
            disabled={loadingDoc || safeTotal <= 1}
            value={activeScrub}
            onChange={(e) => setScrubValue(parseInt(e.target.value, 10))}
            onMouseUp={(e) => commitScrub(parseInt((e.target as HTMLInputElement).value, 10))}
            onTouchEnd={(e) => commitScrub(parseInt((e.target as HTMLInputElement).value, 10))}
            onKeyUp={(e) => commitScrub(parseInt((e.target as HTMLInputElement).value, 10))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
            aria-label="পৃষ্ঠা স্ক্রাবার"
            title="ডানে-বামে টেনে দ্রুত যেকোনো পৃষ্ঠায় যান"
          />
          <div
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-slate-950 shadow-md shadow-emerald-500/40 transition-all duration-75"
            style={{ left: `${progressWidth}%` }}
          />
        </div>
        <span className="text-[10px] font-mono text-slate-500 shrink-0">
          {toBengaliNumerals(safeTotal)}
        </span>
      </div>

      {/* Bottom Action & Page Jumping Row */}
      <div className="flex items-center justify-between gap-2">
        {/* Progress % & Layout Label */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/90 border border-slate-800/80 text-xs text-slate-400">
            <span className="font-bold text-emerald-400 font-mono text-xs sm:text-sm">
              {toBengaliNumerals(readingPercentage)}%
            </span>
            <span className="hidden sm:inline text-[11px]">পড়া হয়েছে</span>
          </div>

          {layoutMode !== "vertical" && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hidden md:inline">
              {layoutMode === "spread" ? "২ পেজ মোড" : "ফ্লিপ মোড"}
            </span>
          )}

          {isSyncing && (
            <span className="text-[10px] text-slate-500 animate-pulse hidden lg:inline">
              সেভ হচ্ছে...
            </span>
          )}

          {leftControls && (
            <div className="hidden lg:flex items-center gap-1.5 ml-1">
              {leftControls}
            </div>
          )}
        </div>

        {/* Page Jumping Controls - Touch Optimized */}
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => onStepPage(-1)}
            disabled={currentPage <= 1 || loadingDoc}
            className="h-9 sm:h-8 px-2.5 sm:px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-white transition flex items-center gap-1 text-xs active:scale-95 touch-manipulation"
            title="পূর্ববর্তী পৃষ্ঠা"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">আগে</span>
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitDraftPage();
            }}
            className="flex items-center gap-1 text-xs font-medium bg-slate-900 border border-slate-800 px-1.5 sm:px-2 py-0.5 rounded-lg"
          >
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={pageDraft}
              onChange={(e) => setPageDraft(e.target.value.replace(/[^0-9]/g, ""))}
              onBlur={commitDraftPage}
              className="w-9 sm:w-11 text-center bg-slate-800 border border-slate-700 rounded py-0.5 text-white text-xs font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              aria-label="পৃষ্ঠা নম্বর"
            />
            <span className="text-slate-400 font-mono text-[11px] sm:text-xs">/ {safeTotal}</span>
          </form>

          <button
            type="button"
            onClick={() => onStepPage(1)}
            disabled={currentPage >= safeTotal || loadingDoc}
            className="h-9 sm:h-8 px-2.5 sm:px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-white transition flex items-center gap-1 text-xs active:scale-95 touch-manipulation"
            title="পরবর্তী পৃষ্ঠা"
          >
            <span className="hidden sm:inline">পরে</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Display, Thumbnails & Mobile Fullscreen */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {rightControls && (
            <div className="hidden sm:flex items-center gap-1.5">
              {rightControls}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenThumbnails}
            className="h-9 sm:h-8 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-emerald-400 transition flex items-center gap-1 text-xs active:scale-95"
            title="পৃষ্ঠা থাম্বনেইল গ্রিড"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden md:inline">পৃষ্ঠা গ্রিড</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="h-9 w-9 flex items-center justify-center rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 sm:hidden transition active:scale-95"
            title="ফুলস্ক্রিন"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <Button
            variant="ghost"
            size="sm"
            onClick={onJumpToToc}
            className="text-xs h-7 px-2 text-slate-400 hover:text-white hidden 2xl:flex items-center gap-1"
            title="সূচিপত্রে ফিরে যান"
          >
            <Bookmark className="w-3.5 h-3.5 text-emerald-400" />
            <span>সূচিপত্র</span>
          </Button>
        </div>
      </div>
    </footer>
  );
}
