"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ScrollText,
  BookOpenCheck,
  Columns2,
  SunMedium,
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
  ShieldCheck,
  WifiOff,
  Loader2,
  Database,
} from "lucide-react";
import { toBengaliNumerals } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  PageLayoutMode,
  ReaderTheme,
  FontFamilyOption,
  PageMarginOption,
} from "./reader-preferences";

export function ReaderLayoutToggle({
  layoutMode,
  onChangeLayoutMode,
}: {
  layoutMode: PageLayoutMode;
  onChangeLayoutMode: (m: PageLayoutMode) => void;
}) {
  return (
    <div className="hidden lg:flex items-center bg-slate-900 rounded-lg p-0.5 border border-slate-800">
      <button
        onClick={() => onChangeLayoutMode("vertical")}
        title="কন্টিনিউয়াস ভার্টিক্যাল স্ক্রোল"
        className={`p-1.5 rounded-md transition flex items-center gap-1 text-[11px] ${
          layoutMode === "vertical"
            ? "bg-emerald-600/25 text-emerald-300 font-semibold"
            : "text-slate-400 hover:text-slate-200"
        }`}
      >
        <ScrollText className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => onChangeLayoutMode("flip")}
        title="সিঙ্গেল পেজ ফ্লিপ (ডান-বাম সোয়াইপ)"
        className={`p-1.5 rounded-md transition flex items-center gap-1 text-[11px] ${
          layoutMode === "flip"
            ? "bg-emerald-600/25 text-emerald-300 font-semibold"
            : "text-slate-400 hover:text-slate-200"
        }`}
      >
        <BookOpenCheck className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => onChangeLayoutMode("spread")}
        title="পাশাপাশি ২ পেজ (Book Spread)"
        className={`p-1.5 rounded-md transition flex items-center gap-1 text-[11px] ${
          layoutMode === "spread"
            ? "bg-emerald-600/25 text-emerald-300 font-semibold"
            : "text-slate-400 hover:text-slate-200"
        }`}
      >
        <Columns2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function ReaderEyeCarePopover({
  theme,
  brightness,
  onChangeBrightness,
  warmth,
  onChangeWarmth,
  isHtml = false,
  pdfDarkInvert,
  onTogglePdfDarkInvert,
  placement = "top",
}: {
  theme: ReaderTheme;
  brightness: number;
  onChangeBrightness: (b: number) => void;
  warmth: number;
  onChangeWarmth: (w: number) => void;
  isHtml?: boolean;
  pdfDarkInvert?: boolean;
  onTogglePdfDarkInvert?: () => void;
  placement?: "top" | "bottom";
}) {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  return (
    <div ref={popRef} className="relative hidden sm:block">
      <button
        onClick={() => setOpen((o) => !o)}
        title={`আই-কেয়ার ও ব্রাইটনেস (${brightness}% / ওয়ার্ম ${warmth}%)`}
        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
          warmth > 0 || brightness > 100
            ? "bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25"
            : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white"
        }`}
      >
        <SunMedium className={`w-3.5 h-3.5 ${warmth > 0 || brightness > 100 ? "text-amber-400" : "text-slate-400"}`} />
        <span className="font-mono text-[11px] font-semibold">{brightness}%</span>
        {warmth > 0 && (
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
        )}
      </button>

      {open && (
        <div
          className={`absolute right-0 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3.5 z-50 space-y-3 text-slate-100 animate-in fade-in duration-150 ${
            placement === "bottom"
              ? "bottom-10 slide-in-from-bottom-2"
              : "top-10 slide-in-from-top-2"
          }`}
        >
          {/* Blue-light warmth slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-200 font-medium flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-amber-400" />
                ওয়ার্ম আই-কেয়ার ফিল্টার
              </span>
              <span className="font-mono text-amber-300 font-semibold">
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

          {/* Brightness presets */}
          <div className="space-y-1.5">
            <span className="text-[11px] text-slate-400 font-medium block">ডিসপ্লে ব্রাইটনেস</span>
            <div className="grid grid-cols-3 gap-1.5">
              {[100, 108, 118].map((bVal) => (
                <button
                  key={bVal}
                  onClick={() => onChangeBrightness(bVal)}
                  className={`py-1.5 px-1.5 rounded-lg border text-[11px] font-mono transition ${
                    brightness === bVal
                      ? "bg-amber-500/20 border-amber-500 text-amber-300 font-bold"
                      : "bg-slate-800/70 border-slate-700 text-slate-400 hover:text-white"
                  }`}
                >
                  {bVal}%
                </button>
              ))}
            </div>
          </div>

          {/* PDF dark inversion */}
          {!isHtml && theme === "dark" && onTogglePdfDarkInvert && (
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-300">PDF ডার্ক পেজ ইনভার্ট</span>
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
                {pdfDarkInvert ? "চালু" : "বন্ধ"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function HtmlTypographyPopover({
  isReflowMode,
  onToggleReflowMode,
  fontSize,
  onChangeFontSize,
  lineHeight,
  onChangeLineHeight,
  fontFamily,
  onChangeFontFamily,
  pageMargin,
  onChangePageMargin,
  onReset,
  placement = "top",
}: {
  isReflowMode: boolean;
  onToggleReflowMode: () => void;
  fontSize: number;
  onChangeFontSize: (s: number) => void;
  lineHeight: number;
  onChangeLineHeight: (lh: number) => void;
  fontFamily: FontFamilyOption;
  onChangeFontFamily: (f: FontFamilyOption) => void;
  pageMargin: PageMarginOption;
  onChangePageMargin: (m: PageMarginOption) => void;
  onReset: () => void;
  placement?: "top" | "bottom";
}) {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  return (
    <div ref={popRef} className="relative hidden md:block">
      <button
        onClick={() => setOpen((o) => !o)}
        title="রিফ্লো ও টাইপোগ্রাফি কন্ট্রোল (ফন্ট, সাইজ, লাইন-স্পেসিং, মার্জিন)"
        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
          isReflowMode
            ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-300"
            : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white"
        }`}
      >
        <Type className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">রিফ্লো ও ফন্ট</span>
      </button>

      {open && (
        <div
          className={`absolute w-80 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-4 z-50 space-y-3.5 text-slate-100 animate-in fade-in duration-150 ${
            placement === "bottom"
              ? "left-0 bottom-10 slide-in-from-bottom-2"
              : "right-0 top-10 slide-in-from-top-2"
          }`}
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div>
              <h4 className="text-xs font-bold text-white">HTML রিফ্লো ও টাইপোগ্রাফি</h4>
              <p className="text-[10px] text-slate-400">ফ্লুইড স্ক্রিন-ফিট পড়া ও ফন্ট কাস্টমাইজ</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={onReset}
                title="ডিফল্ট সেটিংস"
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <Button
                size="sm"
                variant={isReflowMode ? "default" : "outline"}
                onClick={onToggleReflowMode}
                className={`h-7 text-xs px-2.5 ${
                  isReflowMode
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-slate-800 border-slate-700 text-slate-300"
                }`}
              >
                {isReflowMode ? "রিফ্লো চালু" : "রিফ্লো"}
              </Button>
            </div>
          </div>

          {/* Font size A- / A+ */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-300">ফন্ট সাইজ</span>
            <div className="flex items-center gap-1 bg-slate-950 rounded-lg p-1 border border-slate-800">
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

          {/* Line height */}
          <div className="space-y-1.5">
            <span className="text-xs text-slate-300 flex items-center gap-1">
              <AlignJustify className="w-3.5 h-3.5 text-slate-400" /> লাইন স্পেসিং
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {[1.4, 1.6, 1.9, 2.2].map((lh) => (
                <button
                  key={lh}
                  onClick={() => onChangeLineHeight(lh)}
                  className={`py-1 rounded-lg text-xs font-mono border transition ${
                    Math.abs(lineHeight - lh) < 0.05
                      ? "bg-emerald-600/20 border-emerald-500 text-emerald-300 font-semibold"
                      : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
                  }`}
                >
                  {lh.toFixed(1)}x
                </button>
              ))}
            </div>
          </div>

          {/* Font family */}
          <div className="space-y-1.5">
            <span className="text-xs text-slate-300">বাংলা / ইংরেজি ফন্ট স্টাইল</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: "system", label: "মূল ফন্ট" },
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
                      : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Page margin */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-300">পৃষ্ঠার মার্জিন</span>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "compact", label: "কম" },
                  { id: "normal", label: "মাঝারি" },
                  { id: "wide", label: "বেশি" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => onChangePageMargin(m.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] border transition ${
                    pageMargin === m.id
                      ? "bg-emerald-600/20 border-emerald-500 text-emerald-300 font-semibold"
                      : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReaderAcademicToolbar({
  isHtml = false,
  isSearchActive = false,
  onOpenSearch,
  bookmarksCount = 0,
  notesCount = 0,
  onOpenNotesHub,
  isAiOpen = false,
  onToggleAi,
  isTtsOpen = false,
  onToggleTts,
  isPenActive = false,
  onTogglePen,
  crispVector = false,
  onToggleCrispVector,
  isSavedOffline = false,
  savingOffline = false,
  isOfflinePlayback = false,
  onToggleOfflineSave,
  streakDays = 0,
  estimatedRemainingMinutes,
}: {
  isHtml?: boolean;
  isSearchActive?: boolean;
  onOpenSearch: () => void;
  bookmarksCount?: number;
  notesCount?: number;
  onOpenNotesHub: () => void;
  isAiOpen?: boolean;
  onToggleAi?: () => void;
  isTtsOpen?: boolean;
  onToggleTts: () => void;
  isPenActive?: boolean;
  onTogglePen: () => void;
  crispVector?: boolean;
  onToggleCrispVector?: () => void;
  isSavedOffline?: boolean;
  savingOffline?: boolean;
  isOfflinePlayback?: boolean;
  onToggleOfflineSave?: () => void;
  streakDays?: number;
  estimatedRemainingMinutes?: number;
}) {
  const totalStudyItems = bookmarksCount + notesCount;

  return (
    <div className="flex items-center gap-1">
      {/* In-Book Search */}
      <button
        onClick={onOpenSearch}
        title="বইয়ের ভেতর খুঁজুন (Search Inside Book)"
        className={`p-1.5 sm:px-2 sm:py-1.5 rounded-lg border text-xs transition flex items-center gap-1 ${
          isSearchActive
            ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
            : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white"
        }`}
      >
        <Search className="w-3.5 h-3.5" />
      </button>

      {/* Bookmarks, Notes & Flashcards Hub */}
      <button
        onClick={onOpenNotesHub}
        title="বুকমার্ক, হাইলাইট, নোট ও ফ্ল্যাশকার্ড"
        className="relative p-1.5 sm:px-2 sm:py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-emerald-300 transition flex items-center gap-1"
      >
        <Bookmark className={`w-3.5 h-3.5 ${totalStudyItems > 0 ? "text-emerald-400" : ""}`} />
        {totalStudyItems > 0 && (
          <span className="text-[10px] font-mono bg-emerald-600/30 text-emerald-300 px-1 rounded hidden md:inline">
            {toBengaliNumerals(totalStudyItems)}
          </span>
        )}
      </button>

      {/* In-Reader Gemini AI Study Assistant */}
      {onToggleAi && (
        <button
          onClick={onToggleAi}
          title="AI স্টাডি অ্যাসিস্ট্যান্ট"
          aria-label="AI স্টাডি অ্যাসিস্ট্যান্ট"
          className={`p-1.5 sm:px-2 sm:py-1.5 rounded-lg border text-xs transition flex items-center gap-1 ${
            isAiOpen
              ? "bg-emerald-600/30 border-emerald-400 text-emerald-200 shadow-sm"
              : "bg-gradient-to-r from-emerald-600/15 to-teal-600/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-600/25 hover:text-white"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline text-[11px] font-semibold">AI</span>
        </button>
      )}

      {/* Audio TTS */}
      <button
        onClick={onToggleTts}
        title="অডিও রিডার / TTS (শুনুন)"
        className={`hidden md:flex p-1.5 rounded-lg border transition ${
          isTtsOpen
            ? "bg-emerald-600/25 border-emerald-500 text-emerald-300"
            : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white"
        }`}
      >
        <Volume2 className="w-3.5 h-3.5" />
      </button>

      {/* Rough Sketch Pen */}
      <button
        onClick={onTogglePen}
        title="রাফ ড্রয়িং পেন (অংক/CQ দাগানোর জন্য)"
        className={`hidden md:flex p-1.5 rounded-lg border transition ${
          isPenActive
            ? "bg-rose-500/20 border-rose-500 text-rose-300"
            : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white"
        }`}
      >
        <PenTool className="w-3.5 h-3.5" />
      </button>

      {/* PDF Print-Grade Crisp Vector */}
      {!isHtml && onToggleCrispVector && (
        <button
          onClick={onToggleCrispVector}
          title={crispVector ? "ক্রিস্প হাই-ডিপিআই চালু" : "ক্রিস্প ভেক্টর রেন্ডারিং চালু করুন"}
          className={`hidden xl:flex p-1.5 rounded-lg border transition ${
            crispVector
              ? "bg-sky-500/20 border-sky-500 text-sky-300"
              : "bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Encrypted Offline Vault Save / Status */}
      {onToggleOfflineSave && (
        <button
          onClick={onToggleOfflineSave}
          disabled={savingOffline}
          title={
            savingOffline
              ? "অফলাইনে অটো-সেভ হচ্ছে..."
              : isOfflinePlayback
              ? "অফলাইন এনক্রিপ্টেড ভল্ট থেকে পড়া হচ্ছে (মুছতে ক্লিক করুন)"
              : isSavedOffline
              ? "প্রথম লোডেই অফলাইনে অটো-সেভ হয়েছে (মুছতে ক্লিক করুন)"
              : "ইন্টারনেট ছাড়া পড়তে অফলাইনে সংরক্ষণ করুন"
          }
          className={`hidden sm:flex p-1.5 sm:px-2 sm:py-1.5 rounded-lg border text-xs transition items-center gap-1 ${
            isOfflinePlayback
              ? "bg-amber-500/20 border-amber-500/60 text-amber-300"
              : isSavedOffline
              ? "bg-emerald-600/20 border-emerald-500/60 text-emerald-300"
              : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          {savingOffline ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isOfflinePlayback ? (
            <WifiOff className="w-3.5 h-3.5" />
          ) : isSavedOffline ? (
            <ShieldCheck className="w-3.5 h-3.5" />
          ) : (
            <Database className="w-3.5 h-3.5" />
          )}
          <span className="hidden 2xl:inline text-[11px] font-medium">
            {isOfflinePlayback ? "অফলাইন" : isSavedOffline ? "সেভড" : "অফলাইন"}
          </span>
        </button>
      )}

      {/* Compact Streak / Remaining Study Time Chip */}
      {(streakDays > 0 || (estimatedRemainingMinutes !== undefined && estimatedRemainingMinutes > 0)) && (
        <div
          title="আজকের পড়ার স্ট্রিক ও আনুমানিক বাকি সময়"
          className="hidden 2xl:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-300"
        >
          {streakDays > 0 && (
            <span className="flex items-center gap-0.5 text-amber-300">
              <Flame className="w-3 h-3" /> {toBengaliNumerals(streakDays)}দিন
            </span>
          )}
          {estimatedRemainingMinutes !== undefined && estimatedRemainingMinutes > 0 && (
            <span className="text-emerald-300">~{toBengaliNumerals(estimatedRemainingMinutes)} মি. বাকি</span>
          )}
        </div>
      )}
    </div>
  );
}

