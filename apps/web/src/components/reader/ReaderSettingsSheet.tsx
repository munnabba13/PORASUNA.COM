"use client";

import React from "react";
import {
  X,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
  Moon,
  Sun,
  SunMedium,
  BookOpen,
  Download,
  Loader2,
  Home,
  Maximize2,
  Minimize2,
  ScrollText,
  BookOpenCheck,
  Columns2,
  Eye,
  Type,
  AlignJustify,
  RotateCcw,
  Search,
  Bookmark,
  Volume2,
  PenTool,
  Sparkles,
  Flame,
  Clock,
  ShieldCheck,
  Database,
  Trash2,
  Shield,
  WifiOff,
} from "lucide-react";
import { toBengaliNumerals } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { StudyStatsData } from "@/hooks/useStudyTools";
import {
  ReaderTheme,
  PageLayoutMode,
  FontFamilyOption,
  PageMarginOption,
} from "./reader-preferences";

interface ReaderSettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  formatLabel: "HTML" | "PDF";
  // Zoom
  scale: number;
  isFitWidth: boolean;
  minScale: number;
  maxScale: number;
  zoomStepLabel: string;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onResetZoom: () => void;
  onToggleFitWidth: () => void;
  // Theme, Brightness, Eye-Care Warmth
  theme: ReaderTheme;
  onChangeTheme: (t: ReaderTheme) => void;
  brightness: number;
  onChangeBrightness: (b: number) => void;
  warmth: number;
  onChangeWarmth: (w: number) => void;
  // PDF smart dark page invert
  pdfDarkInvert?: boolean;
  onTogglePdfDarkInvert?: () => void;
  // Layout Mode
  layoutMode: PageLayoutMode;
  onChangeLayoutMode: (m: PageLayoutMode) => void;
  // HTML Reflow & Typography (optional, HTML reader only)
  isHtml?: boolean;
  isReflowMode?: boolean;
  onToggleReflowMode?: () => void;
  fontSize?: number;
  onChangeFontSize?: (size: number) => void;
  lineHeight?: number;
  onChangeLineHeight?: (lh: number) => void;
  fontFamily?: FontFamilyOption;
  onChangeFontFamily?: (f: FontFamilyOption) => void;
  pageMargin?: PageMarginOption;
  onChangePageMargin?: (m: PageMarginOption) => void;
  onResetTypography?: () => void;
  // Auto-scroll, download & quick nav
  isReadingMode: boolean;
  onToggleReadingMode: () => void;
  canDownload: boolean;
  isSample: boolean;
  downloading: boolean;
  onDownload: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onJumpMasterToc: () => void;
  // Academic Study Tools
  onOpenSearch?: () => void;
  onOpenNotesHub?: () => void;
  isAiOpen?: boolean;
  onToggleAi?: () => void;
  isTtsOpen?: boolean;
  onToggleTts?: () => void;
  isPenActive?: boolean;
  onTogglePen?: () => void;
  crispVector?: boolean;
  onToggleCrispVector?: () => void;
  studyStats?: StudyStatsData;
  estimatedRemainingMinutes?: number;
  isSavedOffline?: boolean;
  savingOffline?: boolean;
  isOfflinePlayback?: boolean;
  offlineSizeBytes?: number;
  onToggleOfflineSave?: () => void;
}

export function ReaderSettingsSheet({
  isOpen,
  onClose,
  formatLabel,
  scale,
  isFitWidth,
  minScale,
  maxScale,
  zoomStepLabel,
  onZoomOut,
  onZoomIn,
  onResetZoom,
  onToggleFitWidth,
  theme,
  onChangeTheme,
  brightness,
  onChangeBrightness,
  warmth,
  onChangeWarmth,
  pdfDarkInvert,
  onTogglePdfDarkInvert,
  layoutMode,
  onChangeLayoutMode,
  isHtml = false,
  isReflowMode = false,
  onToggleReflowMode,
  fontSize = 100,
  onChangeFontSize,
  lineHeight = 1.6,
  onChangeLineHeight,
  fontFamily = "system",
  onChangeFontFamily,
  pageMargin = "normal",
  onChangePageMargin,
  onResetTypography,
  isReadingMode,
  onToggleReadingMode,
  canDownload,
  isSample,
  downloading,
  onDownload,
  isFullscreen,
  onToggleFullscreen,
  onJumpMasterToc,
  onOpenSearch,
  onOpenNotesHub,
  isAiOpen = false,
  onToggleAi,
  isTtsOpen = false,
  onToggleTts,
  isPenActive = false,
  onTogglePen,
  crispVector = false,
  onToggleCrispVector,
  studyStats,
  estimatedRemainingMinutes,
  isSavedOffline = false,
  savingOffline = false,
  isOfflinePlayback = false,
  offlineSizeBytes,
  onToggleOfflineSave,
}: ReaderSettingsSheetProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end animate-in fade-in duration-200">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative bg-slate-900 border-t border-slate-700 rounded-t-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl z-10 space-y-4 max-h-[88vh] overflow-y-auto text-slate-100 animate-in slide-in-from-bottom duration-250 max-w-xl w-full mx-auto">
        {/* Mobile Drag Handle Indicator */}
        <div className="w-10 h-1 rounded-full bg-slate-700 mx-auto -mt-1 mb-1 sm:hidden" />
        {/* Sheet Header */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
            <h3 className="font-semibold text-sm">রিডার ডিসপ্লে ও পড়ার সেটিংস</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. Reading Page Layout Mode (Scroll vs Flip vs Two-Page Spread) */}
        <div className="space-y-1.5">
          <label className="text-xs text-slate-400 font-medium">পৃষ্ঠা প্রদর্শন মোড</label>
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => onChangeLayoutMode("vertical")}
              className={`py-2 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                layoutMode === "vertical"
                  ? "bg-emerald-600/20 border-emerald-500 text-emerald-300 font-semibold"
                  : "bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>স্ক্রোল</span>
            </button>
            <button
              onClick={() => onChangeLayoutMode("flip")}
              className={`py-2 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                layoutMode === "flip"
                  ? "bg-emerald-600/20 border-emerald-500 text-emerald-300 font-semibold"
                  : "bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              <BookOpenCheck className="w-3.5 h-3.5" />
              <span>ফ্লিপ মোড</span>
            </button>
            <button
              onClick={() => onChangeLayoutMode("spread")}
              className={`py-2 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                layoutMode === "spread"
                  ? "bg-emerald-600/20 border-emerald-500 text-emerald-300 font-semibold"
                  : "bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>২ পেজ</span>
            </button>
          </div>
        </div>

        {/* 2. HTML Reflow & Typography Controls */}
        {isHtml && onToggleReflowMode && (
          <div className="space-y-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Type className="w-4 h-4 text-emerald-400" />
                <div>
                  <h4 className="text-xs font-semibold text-white">মোবাইল রিফ্লো ও টাইপোগ্রাফি</h4>
                  <p className="text-[10px] text-slate-400">ফিক্সড শীটের বাইরে স্ক্রিন-ফিট টেক্সট ও ফন্ট</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {onResetTypography && (
                  <button
                    onClick={onResetTypography}
                    title="ডিফল্ট টাইপোগ্রাফিতে ফিরে যান"
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <Button
                  size="sm"
                  variant={isReflowMode ? "default" : "outline"}
                  onClick={onToggleReflowMode}
                  className={`text-xs h-7 px-2.5 rounded-lg ${
                    isReflowMode
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-slate-800 border-slate-700 text-slate-300"
                  }`}
                >
                  {isReflowMode ? "রিফ্লো চালু" : "রিফ্লো"}
                </Button>
              </div>
            </div>

            {/* Font Size A- / A+ */}
            {onChangeFontSize && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">ফন্ট সাইজ</span>
                <div className="flex items-center gap-1.5 bg-slate-900 rounded-lg p-1 border border-slate-800">
                  <button
                    onClick={() => onChangeFontSize(Math.max(75, fontSize - 10))}
                    disabled={fontSize <= 75}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold disabled:opacity-30"
                  >
                    A-
                  </button>
                  <span className="text-xs font-mono px-2 text-emerald-400 font-semibold">
                    {fontSize}%
                  </span>
                  <button
                    onClick={() => onChangeFontSize(Math.min(160, fontSize + 10))}
                    disabled={fontSize >= 160}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold disabled:opacity-30"
                  >
                    A+
                  </button>
                </div>
              </div>
            )}

            {/* Line Height */}
            {onChangeLineHeight && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <AlignJustify className="w-3 h-3" /> লাইন স্পেসিং
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {[1.4, 1.6, 1.9, 2.2].map((lh) => (
                    <button
                      key={lh}
                      onClick={() => onChangeLineHeight(lh)}
                      className={`px-2 py-1 rounded text-[11px] font-mono border transition ${
                        Math.abs(lineHeight - lh) < 0.05
                          ? "bg-emerald-600/20 border-emerald-500 text-emerald-300 font-semibold"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                      }`}
                    >
                      {lh.toFixed(1)}x
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Bengali / English Font Family */}
            {onChangeFontFamily && (
              <div className="space-y-1">
                <span className="text-[11px] text-slate-400">ফন্ট স্টাইল</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "system", label: "মূল ফন্ট (ডিফল্ট)" },
                      { id: "hind-siliguri", label: "Hind Siliguri" },
                      { id: "solaiman-lipi", label: "SolaimanLipi" },
                      { id: "noto-serif-bengali", label: "Noto Serif বাংলা" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onChangeFontFamily(opt.id)}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium text-left truncate transition ${
                        fontFamily === opt.id
                          ? "bg-emerald-600/20 border-emerald-500 text-emerald-300"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Page Margin */}
            {onChangePageMargin && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">পৃষ্ঠার মার্জিন</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: "compact", label: "কম" },
                      { id: "normal", label: "স্বাভাবিক" },
                      { id: "wide", label: "প্রশস্ত" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => onChangePageMargin(m.id)}
                      className={`px-2.5 py-1 rounded text-[11px] border transition ${
                        pageMargin === m.id
                          ? "bg-emerald-600/20 border-emerald-500 text-emerald-300 font-semibold"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. Zoom Controls */}
        <div className="space-y-1.5">
          <label className="text-xs text-slate-400 font-medium">জুম ও স্কেলিং</label>
          <div className="grid grid-cols-4 gap-2">
            <button
              onClick={onZoomOut}
              disabled={scale <= minScale}
              className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center gap-1 text-xs font-medium disabled:opacity-30"
            >
              <ZoomOut className="w-3.5 h-3.5" />
              <span>{zoomStepLabel}</span>
            </button>
            <button
              onClick={onToggleFitWidth}
              className={`py-2 px-2 rounded-lg text-xs font-medium transition ${
                isFitWidth
                  ? "bg-emerald-600 text-white font-bold"
                  : "bg-slate-800 hover:bg-slate-700 text-slate-200"
              }`}
            >
              স্ক্রিন ফিট
            </button>
            <button
              onClick={onResetZoom}
              className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              onClick={onZoomIn}
              disabled={scale >= maxScale}
              className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center gap-1 text-xs font-medium disabled:opacity-30"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              <span>{zoomStepLabel.replace("-", "+")}</span>
            </button>
          </div>
        </div>

        {/* 4. Theme Selector */}
        <div className="space-y-1.5">
          <label className="text-xs text-slate-400 font-medium">রিডার থিম</label>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            <button
              onClick={() => onChangeTheme("dark")}
              className={`py-2 px-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                theme === "dark"
                  ? "bg-slate-800 border-sky-500 text-sky-400 shadow-sm"
                  : "bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              <Moon className="w-3 h-3 shrink-0" />
              <span>ডার্ক</span>
            </button>
            <button
              onClick={() => onChangeTheme("sepia")}
              className={`py-2 px-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                theme === "sepia"
                  ? "bg-amber-900/40 border-amber-500 text-amber-300 shadow-sm"
                  : "bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              <BookOpen className="w-3 h-3 shrink-0" />
              <span>সেপিয়া</span>
            </button>
            <button
              onClick={() => onChangeTheme("ash")}
              className={`py-2 px-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                theme === "ash"
                  ? "bg-slate-700/80 border-slate-300 text-slate-100 shadow-sm"
                  : "bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-[#CBD5E1] border border-slate-400 shrink-0" />
              <span>অ্যাশ</span>
            </button>
            <button
              onClick={() => onChangeTheme("sage")}
              className={`py-2 px-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                theme === "sage"
                  ? "bg-emerald-950/80 border-emerald-400 text-emerald-300 shadow-sm"
                  : "bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-[#C7DFCE] border border-emerald-500 shrink-0" />
              <span>আই-কেয়ার</span>
            </button>
            <button
              onClick={() => onChangeTheme("light")}
              className={`py-2 px-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                theme === "light"
                  ? "bg-slate-700 border-amber-400 text-amber-300 shadow-sm"
                  : "bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              <Sun className="w-3 h-3 shrink-0" />
              <span>লাইট</span>
            </button>
          </div>

          {/* PDF Dark Page Inversion Option */}
          {!isHtml && theme === "dark" && onTogglePdfDarkInvert && (
            <div className="flex items-center justify-between pt-1.5">
              <span className="text-[11px] text-slate-300">রাতের জন্য পেজ ডার্ক ইনভার্ট</span>
              <Button
                size="sm"
                variant="outline"
                onClick={onTogglePdfDarkInvert}
                className={`h-7 text-[11px] px-2.5 ${
                  pdfDarkInvert
                    ? "bg-sky-500/20 border-sky-500 text-sky-300"
                    : "bg-slate-800 border-slate-700 text-slate-400"
                }`}
              >
                {pdfDarkInvert ? "ডার্ক পেজ চালু" : "মূল সাদা পেজ"}
              </Button>
            </div>
          )}
        </div>

        {/* 5. Blue-Light Eye-Care Warmth Slider */}
        <div className="space-y-1.5 p-2.5 rounded-xl bg-amber-950/20 border border-amber-500/20">
          <div className="flex items-center justify-between">
            <label className="text-xs text-amber-200 font-medium flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              আই-কমফোর্ট ওয়ার্ম ফিল্টার (Blue Light Filter)
            </label>
            <span className="text-xs font-mono text-amber-300 font-semibold">
              {warmth === 0 ? "বন্ধ" : `${warmth}%`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={60}
            step={5}
            value={warmth}
            onChange={(e) => onChangeWarmth(parseInt(e.target.value, 10))}
            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400"
          />
        </div>

        {/* 6. Brightness Adjustment */}
        <div className="space-y-1.5">
          <label className="text-xs text-slate-400 font-medium">ডিসপ্লে ব্রাইটনেস</label>
          <div className="grid grid-cols-3 gap-2">
            {[100, 108, 118].map((bVal) => (
              <button
                key={bVal}
                onClick={() => onChangeBrightness(bVal)}
                className={`py-2 px-2 rounded-lg border text-xs font-mono font-medium flex items-center justify-center gap-1 transition ${
                  brightness === bVal
                    ? "bg-amber-500/20 border-amber-500 text-amber-300 font-bold"
                    : "bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200"
                }`}
              >
                <SunMedium className="w-3 h-3" />
                <span>{bVal}% {bVal === 100 ? "সাধারণ" : bVal === 108 ? "উজ্জ্বল" : "সর্বোচ্চ"}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 7. Academic Study Power Tools & Reading Analytics */}
        <div className="space-y-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-white">পড়াশোনা ও স্টাডি টুলস</h4>
            {(studyStats || estimatedRemainingMinutes !== undefined) && (
              <div className="flex items-center gap-2 text-[10px] font-mono">
                <span className="text-amber-300 flex items-center gap-0.5">
                  <Flame className="w-3 h-3" /> {toBengaliNumerals(studyStats?.streak_days || 0)}দিন
                </span>
                <span className="text-emerald-300 flex items-center gap-0.5">
                  <Clock className="w-3 h-3" />{" "}
                  {estimatedRemainingMinutes === 0
                    ? "সমাপ্ত"
                    : `~${toBengaliNumerals(estimatedRemainingMinutes ?? 0)} মি. বাকি`}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {onOpenSearch && (
              <button
                onClick={() => {
                  onClose();
                  onOpenSearch();
                }}
                className="py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5 font-medium"
              >
                <Search className="w-3.5 h-3.5 text-emerald-400" />
                <span>বইয়ে খুঁজুন</span>
              </button>
            )}
            {onOpenNotesHub && (
              <button
                onClick={() => {
                  onClose();
                  onOpenNotesHub();
                }}
                className="py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5 font-medium"
              >
                <Bookmark className="w-3.5 h-3.5 text-amber-400" />
                <span>বুকমার্ক ও ফ্ল্যাশকার্ড</span>
              </button>
            )}
            {onToggleAi && (
              <button
                onClick={() => {
                  onClose();
                  onToggleAi();
                }}
                className={`col-span-2 py-2 px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 font-semibold ${
                  isAiOpen
                    ? "bg-emerald-600/25 border-emerald-400 text-emerald-200"
                    : "bg-gradient-to-r from-emerald-600/15 to-teal-600/15 hover:from-emerald-600/25 hover:to-teal-600/25 border-emerald-500/40 text-emerald-300"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                <span>AI স্টাডি অ্যাসিস্ট্যান্ট</span>
              </button>
            )}
            {onToggleTts && (
              <button
                onClick={() => {
                  onClose();
                  onToggleTts();
                }}
                className={`py-2 px-2.5 rounded-lg border text-xs flex items-center gap-1.5 font-medium ${
                  isTtsOpen
                    ? "bg-emerald-600/20 border-emerald-500 text-emerald-300"
                    : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200"
                }`}
              >
                <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                <span>অডিও রিডার (TTS)</span>
              </button>
            )}
            {onTogglePen && (
              <button
                onClick={() => {
                  onClose();
                  onTogglePen();
                }}
                className={`py-2 px-2.5 rounded-lg border text-xs flex items-center gap-1.5 font-medium ${
                  isPenActive
                    ? "bg-rose-500/20 border-rose-500 text-rose-300"
                    : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200"
                }`}
              >
                <PenTool className="w-3.5 h-3.5 text-rose-400" />
                <span>রাফ স্কেচ পেন</span>
              </button>
            )}
          </div>

          {!isHtml && onToggleCrispVector && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" /> ক্রিস্প প্রিন্ট-গ্রেড রেন্ডারিং
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={onToggleCrispVector}
                className={`h-7 text-[11px] px-2.5 ${
                  crispVector
                    ? "bg-sky-500/20 border-sky-500 text-sky-300"
                    : "bg-slate-800 border-slate-700 text-slate-400"
                }`}
              >
                {crispVector ? "চালু" : "বন্ধ"}
              </Button>
            </div>
          )}
        </div>

        {/* 8. Reading Mode (Auto-Scroll) */}
        <div className="space-y-2 pt-1 border-t border-slate-800">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-medium text-slate-200">অটো-স্ক্রোল রিডিং মোড</h4>
              <p className="text-[11px] text-slate-400">স্ক্রিন না ছুঁয়ে ধীরে ধীরে স্ক্রোলিং</p>
            </div>
            <Button
              size="sm"
              variant={isReadingMode ? "default" : "outline"}
              onClick={onToggleReadingMode}
              className={`text-xs h-8 px-3 rounded-lg ${
                isReadingMode
                  ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                  : "bg-slate-800 border-slate-700 text-slate-300"
              }`}
            >
              {isReadingMode ? "বন্ধ করুন" : "চালু করুন"}
            </Button>
          </div>
        </div>

        {/* 8. Encrypted PWA Offline Vault */}
        {onToggleOfflineSave && (
          <div className="pt-2 border-t border-slate-800 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                  {isOfflinePlayback ? (
                    <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>অফলাইন ইন-অ্যাপ রিড (AES-GCM Vault)</span>
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {isSavedOffline
                    ? `প্রথম লোডে স্বয়ংক্রিয়ভাবে এনক্রিপ্টেড সেভ হয়েছে${
                        offlineSizeBytes
                          ? ` (${(offlineSizeBytes / (1024 * 1024)).toFixed(1)} MB)`
                          : ""
                      } — ইন্টারনেট ছাড়াই পড়া যাবে। চাইলে মুছে ফেলতে পারেন।`
                    : "বইটি অফলাইন কপি থেকে মুছে ফেলা হয়েছে। চাইলে আবার এনক্রিপ্টেড সেভ করতে পারেন।"}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={savingOffline}
              onClick={onToggleOfflineSave}
              className={`w-full text-xs h-9 flex items-center justify-center gap-1.5 font-semibold ${
                isSavedOffline
                  ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-300 hover:bg-rose-950/50 hover:border-rose-500/40 hover:text-rose-200"
                  : "bg-slate-800 border-slate-700 text-slate-200 hover:bg-emerald-600/20 hover:border-emerald-500/40 hover:text-emerald-200"
              }`}
            >
              {savingOffline ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isSavedOffline ? (
                <Trash2 className="w-3.5 h-3.5" />
              ) : (
                <Database className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>
                {savingOffline
                  ? "এনক্রিপ্ট ও সংরক্ষণ হচ্ছে..."
                  : isSavedOffline
                  ? "অফলাইনে সংরক্ষিত ✓ (মুছে ফেলুন)"
                  : "অফলাইনে পড়ার জন্য সেভ করুন"}
              </span>
            </Button>
          </div>
        )}

        {/* 9. Download & Quick Links */}
        {canDownload && !isSample && (
          <div className="pt-2 border-t border-slate-800">
            <Button
              variant="outline"
              size="sm"
              disabled={downloading}
              onClick={() => {
                onClose();
                onDownload();
              }}
              className="w-full text-xs h-9 bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 hover:text-white flex items-center justify-center gap-1.5 font-semibold"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{downloading ? "ডাউনলোড হচ্ছে..." : `বইটি ডাউনলোড করুন (${formatLabel})`}</span>
            </Button>
          </div>
        )}

        {/* Compact DRM Security Shield Info Pill */}
        <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/25 text-[11px] text-slate-300">
          <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-emerald-300">অ্যান্টি-ক্যাপচার DRM সক্রিয়:</strong>{" "}
            Snipping/PrintScreen, উইন্ডো ফোকাস পরিবর্তন, ৩-আঙুল স্ক্রিনশট এবং টেক্সট/ছবি কপি ব্রাউজার লেভেলে সুরক্ষিত।
          </p>
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onClose();
              onJumpMasterToc();
            }}
            className="flex-1 text-xs h-8 bg-slate-800 border-slate-700 text-slate-300 hover:text-white flex items-center justify-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5 text-blue-400" />
            <span>মাস্টার সূচিপত্র</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onClose();
              onToggleFullscreen();
            }}
            className="flex-1 text-xs h-8 bg-slate-800 border-slate-700 text-slate-300 hover:text-white flex items-center justify-center gap-1.5"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? "ছোট করুন" : "ফুলস্ক্রিন"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
