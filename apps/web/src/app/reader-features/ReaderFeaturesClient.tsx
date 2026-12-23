"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Download,
  Headphones,
  Lightbulb,
  List,
  MessageSquare,
  MoreVertical,
  NotebookPen,
  Palette,
  PenTool,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  UserCheck,
  Volume2,
  WifiOff,
  WrapText,
} from "lucide-react";
import { useLanguage } from "@/lib/language-context";

type ReaderThemeKey = "dark" | "light" | "sepia" | "ash" | "sage";
type StudyModeKey = "reading" | "teacher" | "dialogue" | "revision";

interface ThemeSpec {
  key: ReaderThemeKey;
  bn: string;
  en: string;
  bg: string;
  fg: string;
  muted: string;
  cardBg: string;
  border: string;
}

const READER_THEMES: ThemeSpec[] = [
  {
    key: "dark",
    bn: "ডার্ক",
    en: "Dark",
    bg: "#0F172A",
    fg: "#F1F5F9",
    muted: "#94A3B8",
    cardBg: "#1E293B",
    border: "#334155",
  },
  {
    key: "light",
    bn: "লাইট",
    en: "Light",
    bg: "#FFFFFF",
    fg: "#0F172A",
    muted: "#475569",
    cardBg: "#F8FAFC",
    border: "#E2E8F0",
  },
  {
    key: "sepia",
    bn: "সেপিয়া",
    en: "Sepia",
    bg: "#F4ECD8",
    fg: "#3B2F2F",
    muted: "#6B5849",
    cardBg: "#ECE1C6",
    border: "#D6C5A2",
  },
  {
    key: "ash",
    bn: "অ্যাশ",
    en: "Ash",
    bg: "#E5E7EB",
    fg: "#1F2937",
    muted: "#4B5563",
    cardBg: "#D1D5DB",
    border: "#9CA3AF",
  },
  {
    key: "sage",
    bn: "সেজ",
    en: "Sage",
    bg: "#DCECE2",
    fg: "#14352A",
    muted: "#2E5B4C",
    cardBg: "#CBE2D4",
    border: "#9EC5AE",
  },
];

function DarkIconReplica({
  children,
  accent,
}: {
  children: React.ReactNode;
  accent?: string;
}) {
  return (
    <div
      className={`w-11 h-11 rounded-xl bg-[#0F172A] border border-slate-700 shadow-[0_3px_0_0_#020617] flex items-center justify-center shrink-0 ${
        accent || "text-white"
      }`}
    >
      {children}
    </div>
  );
}

function DarkPillReplica({
  icon,
  label,
  active = false,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
}) {
  return (
    <div
      className={`min-w-[82px] px-2.5 py-2 rounded-full border shadow-[0_3px_0_0_#020617] flex items-center justify-center gap-1.5 shrink-0 text-[11px] font-extrabold whitespace-nowrap ${
        active
          ? "bg-[#0B836C] border-emerald-400 text-white"
          : "bg-[#0F172A] border-slate-700 text-white"
      }`}
    >
      <span className={active ? "text-white" : "text-emerald-400"}>{icon}</span>
      <span>{label}</span>
    </div>
  );
}

function FeatureCard({
  preview,
  title,
  description,
  tip,
}: {
  preview: React.ReactNode;
  title: string;
  description: string;
  tip?: string;
}) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 hover:border-emerald-300 shadow-xs hover:shadow-md transition-all p-5 flex items-start gap-4">
      <div className="pt-0.5">{preview}</div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
          {title}
        </h3>
        <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
          {description}
        </p>
        {tip && (
          <div className="inline-flex items-start gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-100 text-[11px] font-semibold text-[#075E59] mt-1">
            <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0B836C]" />
            <span>{tip}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReaderFeaturesClient() {
  const { language } = useLanguage();
  const isBn = language !== "en";

  const [themeKey, setThemeKey] = useState<ReaderThemeKey>("dark");
  const [reflowOn, setReflowOn] = useState<boolean>(true);
  const [studyMode, setStudyMode] = useState<StudyModeKey>("teacher");
  const [voiceGender, setVoiceGender] = useState<"female" | "male">("female");
  const [flashcardOpen, setFlashcardOpen] = useState<boolean>(false);

  const activeTheme =
    READER_THEMES.find((item) => item.key === themeKey) || READER_THEMES[0];

  const studyModes: Array<{
    key: StudyModeKey;
    labelBn: string;
    labelEn: string;
    voiceBadgeBn: string;
    voiceBadgeEn: string;
  }> = [
    {
      key: "reading",
      labelBn: "সাধারণ অডিও",
      labelEn: "Normal Audio",
      voiceBadgeBn: voiceGender === "female" ? "HD নারী কণ্ঠ" : "HD পুরুষ কণ্ঠ",
      voiceBadgeEn: voiceGender === "female" ? "HD Female Voice" : "HD Male Voice",
    },
    {
      key: "teacher",
      labelBn: "টিচার মোড",
      labelEn: "Teacher Mode",
      voiceBadgeBn: "HD পুরুষ শিক্ষক",
      voiceBadgeEn: "HD Male Teacher",
    },
    {
      key: "dialogue",
      labelBn: "কথোপকথন",
      labelEn: "Dialogue Duet",
      voiceBadgeBn: "শিক্ষক ↔ শিক্ষার্থী ডুয়েট",
      voiceBadgeEn: "Teacher ↔ Student Duet",
    },
    {
      key: "revision",
      labelBn: "রিভিশন",
      labelEn: "Revision Cards",
      voiceBadgeBn: "HD নারী কুইক রিভিউ",
      voiceBadgeEn: "HD Female Quick Review",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#101B2B] via-[#0F2434] to-[#075E59] text-white border-b border-emerald-700/40">
        <div
          className="absolute inset-0 pointer-events-none opacity-60"
          style={{
            background:
              "radial-gradient(ellipse 65% 55% at 75% 18%, rgba(20, 184, 154, 0.28) 0%, transparent 65%), radial-gradient(ellipse 45% 40% at 15% 85%, rgba(225, 29, 72, 0.14) 0%, transparent 65%)",
          }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-emerald-300/30 backdrop-blur-sm text-emerald-200 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {isBn
                  ? "স্মার্ট ডিজিটাল HTML ও PDF রিডার"
                  : "Smart Digital HTML & PDF Reader"}
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.15]">
              {isBn ? (
                <>
                  সাধারণ PDF নয় —{" "}
                  <span className="text-emerald-300">
                    একটি পূর্ণাঙ্গ পড়াশোনার সহকারী
                  </span>
                </>
              ) : (
                <>
                  Not a Basic PDF —{" "}
                  <span className="text-emerald-300">
                    Your Complete Study Companion
                  </span>
                </>
              )}
            </h1>

            <p className="text-sm sm:text-base text-slate-200/95 leading-relaxed max-w-2xl">
              {isBn
                ? "প্রতিটি বাটনের কাজ, ৫টি চোখের-আরামদায়ক থিম, স্মার্ট রিফ্লো মোড, নারী ও পুরুষ HD অডিও, টিচার হোয়াইটবোর্ড লেকচার, কথোপকথন ডুয়েট এবং রিভিশন ফ্ল্যাশকার্ড — কেনার আগেই সব বৈশিষ্ট্য লাইভ দেখুন।"
                : "Explore every button, 5 eye-friendly themes, mobile-fit Reflow mode, male & female HD neural voices, Teacher Whiteboard explanations, Dialogue duets, and Revision Flashcards — try them live before you buy."}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/ebooks"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-b from-[#10a386] to-[#0b836c] border border-emerald-400/50 text-white text-sm font-extrabold shadow-[0_4px_0_0_#064e44] hover:-translate-y-0.5 transition-all"
              >
                <BookOpen className="w-4 h-4" />
                <span>
                  {isBn ? "ফ্রি নমুনা বইয়ে দেখুন" : "Try in Free Sample Book"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <Link
                href="/download-app"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/25 text-white text-sm font-bold backdrop-blur-sm transition"
              >
                <Download className="w-4 h-4 text-emerald-300" />
                <span>
                  {isBn ? "Android অ্যাপ ডাউনলোড" : "Download Android App"}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
        {/* SECTION 1: INTERACTIVE PLAYGROUND (5 Themes + Reflow + 4 Study Modes) */}
        <section className="space-y-6">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B836C]">
              {isBn ? "লাইভ ইন্টারঅ্যাক্টিভ ডেমো" : "LIVE INTERACTIVE DEMO"}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
              {isBn
                ? "৫টি থিম, রিফ্লো ও ৪টি অডিও স্টাডি মোড নিজেই যাচাই করুন"
                : "Test 5 Themes, Reflow & 4 Audio Study Modes"}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              {isBn
                ? "নিচের বাটনগুলোতে ক্লিক করে দেখুন পড়াশুনা অ্যাপ ও ওয়েব রিডারে প্রতিটি মোড ঠিক কীভাবে কাজ করে।"
                : "Tap the controls below to preview how themes, mobile Reflow, and study modes behave inside the reader."}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Theme + Reflow Preview */}
            <div className="lg:col-span-6 rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-[#0B836C]" />
                  <span>{isBn ? "থিম সিলেক্টর" : "Theme Selector"}</span>
                </span>

                <button
                  type="button"
                  onClick={() => setReflowOn((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                    reflowOn
                      ? "bg-[#0B836C] text-white border-[#075E59] shadow-[0_2px_0_0_#064e44]"
                      : "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200"
                  }`}
                >
                  <WrapText className="w-3.5 h-3.5" />
                  <span>
                    {reflowOn
                      ? isBn
                        ? "রিফ্লো: চালু"
                        : "Reflow: ON"
                      : isBn
                        ? "প্রিন্ট ফিট ভিউ"
                        : "Print Fit View"}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {READER_THEMES.map((item) => {
                  const selected = item.key === themeKey;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setThemeKey(item.key)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        selected
                          ? "bg-emerald-50 border-[#0B836C] text-[#075E59] ring-2 ring-emerald-500/20"
                          : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: item.bg }}
                      />
                      <span>{isBn ? item.bn : item.en}</span>
                    </button>
                  );
                })}
              </div>

              {/* Simulated Reader Viewport */}
              <div
                className="rounded-2xl p-4 sm:p-5 border transition-colors duration-200 min-h-[215px] flex flex-col justify-between gap-3 overflow-hidden"
                style={{
                  backgroundColor: activeTheme.bg,
                  color: activeTheme.fg,
                  borderColor: activeTheme.border,
                }}
              >
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span style={{ color: activeTheme.muted }}>
                    {isBn
                      ? "অধ্যায় ১ • বাস্তব সংখ্যা"
                      : "Chapter 1 • Real Numbers"}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-full border text-[10px]"
                    style={{
                      backgroundColor: activeTheme.cardBg,
                      borderColor: activeTheme.border,
                      color: activeTheme.fg,
                    }}
                  >
                    {reflowOn
                      ? isBn
                        ? "মোবাইল রিফ্লো (কোনো কাটা অংশ নেই)"
                        : "Mobile Reflow (Full Wrap)"
                      : isBn
                        ? "A4 প্রিন্ট ফিট ভিউ"
                        : "A4 Print Fit View"}
                  </span>
                </div>

                {reflowOn ? (
                  <div className="space-y-2.5 text-sm leading-relaxed">
                    <p className="font-extrabold">
                      {isBn
                        ? "প্রমাণ কর যে, √19 একটি অমূলদ সংখ্যা।"
                        : "Prove that √19 is an irrational number."}
                    </p>
                    <p className="text-xs sm:text-[13px]" style={{ color: activeTheme.muted }}>
                      {isBn
                        ? "ধাপ ১: বিরোধ পদ্ধতি ব্যবহার করে ধরে নিই √19 একটি মূলদ সংখ্যা। যেহেতু 4² = 16 এবং 5² = 25, তাই 4 < √19 < 5 — সুতরাং এটি কোনো পূর্ণসংখ্যা নয়।"
                        : "Step 1: Assume √19 is rational using proof by contradiction. Since 4² = 16 and 5² = 25, we have 4 < √19 < 5, so it cannot be an integer."}
                    </p>
                    <div
                      className="rounded-xl p-2.5 text-xs font-semibold border"
                      style={{
                        backgroundColor: activeTheme.cardBg,
                        borderColor: activeTheme.border,
                      }}
                    >
                      {isBn
                        ? "স্ক্রিনের প্রস্থ অনুযায়ী সব লেখা ও সমীকরণ সম্পূর্ণভাবে ফিট থাকে।"
                        : "Every line and equation wraps smoothly to fit your screen width."}
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto w-[72%] rounded-lg border p-3 text-[10px] leading-snug shadow-sm" style={{ backgroundColor: activeTheme.cardBg, borderColor: activeTheme.border }}>
                    <div className="font-bold border-b pb-1 mb-1.5" style={{ borderColor: activeTheme.border }}>
                      {isBn ? "A4 পেজ লেআউট (জুমযোগ্য)" : "A4 Page Layout (Zoomable)"}
                    </div>
                    <p className="font-semibold">
                      {isBn
                        ? "প্রমাণ কর যে, √19 একটি অমূলদ সংখ্যা।"
                        : "Prove that √19 is an irrational number."}
                    </p>
                    <p className="mt-1" style={{ color: activeTheme.muted }}>
                      {isBn
                        ? "বইয়ের আসল ছাপানো পাতার মতোই মার্জিন ও ডিজাইন অক্ষুণ্ণ থাকে। রোটেট করলে স্বয়ংক্রিয়ভাবে নতুন স্ক্রিনে ফিট হয়।"
                        : "Preserves original print margins and typography. Automatically re-fits smoothly on screen rotation."}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between text-[10px] pt-1 border-t" style={{ borderColor: activeTheme.border, color: activeTheme.muted }}>
                  <span>{isBn ? "থিম: " + activeTheme.bn : "Theme: " + activeTheme.en}</span>
                  <span>{isBn ? "পৃষ্ঠা ১২ / ২৪০" : "Page 12 / 240"}</span>
                </div>
              </div>
            </div>

            {/* Right: 4 Study / Audio Modes Demo */}
            <div className="lg:col-span-6 rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Headphones className="w-4 h-4 text-[#0B836C]" />
                  <span>
                    {isBn ? "৪টি অডিও ও AI স্টাডি মোড" : "4 Audio & AI Study Modes"}
                  </span>
                </span>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-[#075E59] border border-emerald-200">
                  {isBn
                    ? studyModes.find((m) => m.key === studyMode)?.voiceBadgeBn
                    : studyModes.find((m) => m.key === studyMode)?.voiceBadgeEn}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {studyModes.map((m) => {
                  const active = m.key === studyMode;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => {
                        setStudyMode(m.key);
                        setFlashcardOpen(false);
                      }}
                      className={`px-2.5 py-2 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                        active
                          ? "bg-[#0B836C] text-white border-[#075E59] shadow-[0_3px_0_0_#064e44]"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50/70"
                      }`}
                    >
                      {isBn ? m.labelBn : m.labelEn}
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Mode Preview Card */}
              <div className="rounded-2xl bg-[#0F172A] border border-slate-800 p-4 min-h-[215px] text-white flex flex-col justify-between">
                {studyMode === "reading" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-emerald-300 font-bold flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>
                          {isBn
                            ? "বাক্য ধরে পড়ে শোনানো"
                            : "Sentence-by-Sentence Playback"}
                        </span>
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setVoiceGender("female")}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                            voiceGender === "female"
                              ? "bg-rose-500 text-white"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {isBn ? "নারী" : "Female"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setVoiceGender("male")}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                            voiceGender === "male"
                              ? "bg-sky-500 text-white"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {isBn ? "পুরুষ" : "Male"}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-emerald-900/50 border border-emerald-500/40 font-semibold">
                        ▶ {isBn ? "ধরি, √19 একটি মূলদ সংখ্যা।" : "Suppose √19 is a rational number."}
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-800/80 text-slate-300">
                        {isBn
                          ? "তাহলে একে p/q আকারে লেখা যাবে, যেখানে p ও q সহমৌলিক।"
                          : "Then it can be written as p/q where p and q are coprime."}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {isBn
                        ? "যেকোনো লাইনে ট্যাপ করলেই সেই বাক্য থেকে শুরু হবে। শোনা অডিও স্বয়ংক্রিয়ভাবে এনক্রিপ্টেড ক্যাশে থাকে।"
                        : "Tap any sentence to jump playback. Heard clips cache encrypted for offline replay."}
                    </p>
                  </div>
                )}

                {studyMode === "teacher" && (
                  <div className="space-y-3 rounded-xl bg-[#073B33] border border-emerald-500/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-amber-300">
                        {isBn ? "বোর্ড ধাপ ১ • স্মার্ট হোয়াইটবোর্ড" : "Board Step 1 • Smart Whiteboard"}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 font-bold">
                        {isBn ? "পুরুষ শিক্ষক" : "Male Teacher"}
                      </span>
                    </div>
                    <div className="rounded-lg bg-amber-300/15 border border-amber-300/40 px-3 py-2 text-xs font-extrabold text-amber-200">
                      p² / q = 19q → {isBn ? "পূর্ণসংখ্যা ≠ ভগ্নাংশ!" : "Integer ≠ Fraction!"}
                    </div>
                    <ul className="text-xs text-emerald-50/90 space-y-1 list-disc list-inside">
                      <li>
                        {isBn
                          ? "বামপক্ষ একটি প্রকৃত ভগ্নাংশ, ডানপক্ষ পূর্ণসংখ্যা।"
                          : "Left-hand side is a fraction while right-hand side is an integer."}
                      </li>
                      <li>
                        {isBn
                          ? "তাই বিরোধ তৈরি হয় — √19 অবশ্যই অমূলদ।"
                          : "Contradiction reached — √19 must be irrational."}
                      </li>
                    </ul>
                  </div>
                )}

                {studyMode === "dialogue" && (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-start">
                      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-sky-900/70 border border-sky-500/40 px-3 py-2">
                        <div className="text-[10px] font-extrabold text-sky-300 mb-0.5">
                          {isBn ? "শিক্ষক (পুরুষ কণ্ঠ)" : "Teacher (Male Voice)"}
                        </div>
                        {isBn
                          ? "বলতো, p ও q সহমৌলিক হলে p²/q কি পূর্ণসংখ্যা হতে পারে?"
                          : "Tell me, if p and q are coprime, can p²/q be an integer?"}
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-rose-900/70 border border-rose-500/40 px-3 py-2">
                        <div className="text-[10px] font-extrabold text-rose-300 mb-0.5">
                          {isBn ? "শিক্ষার্থী (নারী কণ্ঠ)" : "Student (Female Voice)"}
                        </div>
                        {isBn
                          ? "না স্যার! কারণ q-এর কোনো সাধারণ উৎপাদক p-এর মধ্যে নেই।"
                          : "No sir! Because p and q share no common factor other than 1."}
                      </div>
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5 pt-1">
                      <MessageSquare className="w-3 h-3 text-emerald-400" />
                      <span>
                        {isBn
                          ? "স্বয়ংক্রিয়ভাবে শিক্ষক (পুরুষ) ও শিক্ষার্থী (নারী) কণ্ঠ পালাক্রমে বাজে।"
                          : "Automatically alternates male teacher and female student HD voices."}
                      </span>
                    </div>
                  </div>
                )}

                {studyMode === "revision" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-emerald-300">
                        {isBn ? "ফ্ল্যাশকার্ড ১ / ৩" : "Flashcard 1 / 3"}
                      </span>
                      <span className="text-slate-400">
                        {isBn ? "ট্যাপ করে উত্তর দেখুন" : "Tap to reveal answer"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFlashcardOpen((prev) => !prev)}
                      className="w-full text-left rounded-xl bg-slate-800 hover:bg-slate-750 border border-emerald-500/40 p-4 transition cursor-pointer space-y-2"
                    >
                      <div className="text-xs font-extrabold text-white">
                        {isBn
                          ? "প্রশ্ন: বিরোধ পদ্ধতি (Proof by Contradiction) কাকে বলে?"
                          : "Question: What is Proof by Contradiction?"}
                      </div>
                      {flashcardOpen ? (
                        <div className="text-xs text-emerald-200 border-t border-slate-700 pt-2">
                          {isBn
                            ? "উত্তর: যা প্রমাণ করতে হবে তার বিপরীত ধরে নিয়ে গাণিতিক অসংগতি দেখিয়ে মূল সত্য প্রমাণ করার কৌশল।"
                            : "Answer: Assume the opposite of what you want to prove, reach a logical contradiction, and conclude the statement must be true."}
                        </div>
                      ) : (
                        <div className="text-[11px] font-bold text-amber-300">
                          {isBn ? "▶ উত্তর দেখতে এখানে ট্যাপ করুন" : "▶ Tap here to reveal the answer"}
                        </div>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: BUTTON-BY-BUTTON VISUAL GUIDE */}
        <section className="space-y-8">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B836C]">
              {isBn ? "বাটন-ভিত্তিক ব্যবহারবিধি" : "BUTTON-BY-BUTTON GUIDE"}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
              {isBn
                ? "রিডারের প্রতিটি বাটনের পরিচিতি ও সহজ নির্দেশনা"
                : "Every Reader Button Explained Visually"}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              {isBn
                ? "পড়ার স্ক্রিনে একবার ট্যাপ করলে ওপরের ও নিচের ডার্ক-গ্লাস টুলবার লুকিয়ে ফুল-স্ক্রিন ভিউ হয়; আবার ট্যাপ করলে ফিরে আসে।"
                : "Tap once anywhere on the page to hide or show the dark-glass toolbars for distraction-free reading."}
            </p>
          </div>

          {/* Group A: Top Toolbar */}
          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
              {isBn ? "১. ওপরের টুলবার" : "1. Top Toolbar"}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FeatureCard
                preview={<DarkIconReplica><Search className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "বইয়ের ভেতরে অনুসন্ধান" : "In-Book Search"}
                description={
                  isBn
                    ? "যেকোনো অধ্যায়, টপিক, সূত্র বা প্রশ্ন লিখে মুহূর্তেই খুঁজে বের করুন এবং এক ট্যাপে সেই পৃষ্ঠায় চলে যান।"
                    : "Find any chapter, formula, or keyword instantly and jump straight to the matching page."
                }
              />
              <FeatureCard
                preview={<DarkIconReplica accent="text-amber-300"><PenTool className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "স্ক্র্যাচপ্যাড / রাফ খাতা" : "Scratchpad Canvas"}
                description={
                  isBn
                    ? "গণিত বা পদার্থবিজ্ঞানের হিসাব কষার জন্য পাতার ওপরই আঙুল দিয়ে লিখে বা দাগিয়ে অনুশীলন করুন।"
                    : "Work through math or physics problems directly on an overlay scratchpad without leaving the page."
                }
              />
              <FeatureCard
                preview={<DarkIconReplica accent="text-emerald-300"><SlidersHorizontal className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "পড়ার সেটিংস" : "Reading Preferences"}
                description={
                  isBn
                    ? "ফন্টের সাইজ, লাইন স্পেসিং, উজ্জ্বলতা ও থিম নিজের চোখের আরাম অনুযায়ী সাজিয়ে নিন।"
                    : "Tune font size, spacing, brightness, and color theme to match your eyes and environment."
                }
              />
              <FeatureCard
                preview={<DarkIconReplica><MoreVertical className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "আরও অপশন মেনু" : "More Options Menu"}
                description={
                  isBn
                    ? "রিডার গাইড, নোটস, অফলাইন ভল্ট সিঙ্ক ও বইয়ের বিস্তারিত তথ্য এক মেনুতেই পাবেন।"
                    : "Quickly open this reader guide, saved notes, offline vault status, and book details."
                }
              />
            </div>
          </div>

          {/* Group B: Bottom Floating Bar */}
          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
              {isBn ? "২. নিচের ফ্লোটিং বার" : "2. Bottom Floating Bar"}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FeatureCard
                preview={<DarkPillReplica icon={<WrapText className="w-3.5 h-3.5" />} label={isBn ? "রিফ্লো" : "Reflow"} active />}
                title={isBn ? "রিফ্লো মোড (মোবাইল ফিট)" : "Reflow Mode (Mobile Fit)"}
                description={
                  isBn
                    ? "HTML ও PDF পাতার সব লেখা ও সমীকরণকে মোবাইলের স্ক্রিন অনুযায়ী সুন্দরভাবে সাজিয়ে দেয় — কোনো অংশ ডানে বা বামে কেটে যায় না।"
                    : "Flattens fixed A4 page layouts so all text and equations fit smoothly across your phone width without clipping."
                }
                tip={isBn ? "ছোট স্ক্রিনে পড়ার সময় রিফ্লো চালু রাখুন।" : "Keep Reflow ON on small screens for effortless vertical reading."}
              />
              <FeatureCard
                preview={<DarkPillReplica icon={<Palette className="w-3.5 h-3.5" />} label={isBn ? "থিম" : "Theme"} />}
                title={isBn ? "৫টি চোখের-আরামদায়ক থিম" : "5 Eye-Comfort Themes"}
                description={
                  isBn
                    ? "ডার্ক, লাইট, সেপিয়া, অ্যাশ ও সেজ থিমের মধ্যে এক ট্যাপে পরিবর্তন করুন — রাতের পড়ায় চোখের চাপ কমে।"
                    : "Cycle smoothly between Dark, Light, Sepia, Ash, and Sage themes for day or night comfort."
                }
              />
              <FeatureCard
                preview={<DarkPillReplica icon={<Play className="w-3.5 h-3.5" />} label={isBn ? "অটো-স্ক্রল" : "Auto-Scroll"} />}
                title={isBn ? "অটো-স্ক্রল মোড" : "Hands-Free Auto-Scroll"}
                description={
                  isBn
                    ? "নিজের সুবিধামতো গতি ঠিক করে দিয়ে হাত না লাগিয়েই স্বাচ্ছন্দ্যে পড়া চালিয়ে যান।"
                    : "Set your preferred reading speed and scroll hands-free down long chapters."
                }
              />
              <FeatureCard
                preview={<DarkPillReplica icon={<Headphones className="w-3.5 h-3.5" />} label={isBn ? "অডিও" : "Audio"} active />}
                title={isBn ? "AI ও HD নিউরাল অডিও (নারী / পুরুষ)" : "HD Neural Audio & Study Modes"}
                description={
                  isBn
                    ? "সাধারণ পাঠ, টিচার হোয়াইটবোর্ড, শিক্ষক-শিক্ষার্থী কথোপকথন ডুয়েট এবং রিভিশন ফ্ল্যাশকার্ড মোডে আসল নারী ও পুরুষ কণ্ঠে শুনুন।"
                    : "Listen with natural male & female neural voices across Normal, Teacher Whiteboard, Dialogue Duet, and Revision modes."
                }
                tip={isBn ? "একবার শোনা অডিও এনক্রিপ্টেড ক্যাশে থাকে — অফলাইনেও চলে।" : "Played clips stay encrypted offline for instant replay."}
              />
            </div>
          </div>

          {/* Group C: Navigation, Study Tools & Security */}
          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
              {isBn ? "৩. নেভিগেশন, নোট ও সুরক্ষা" : "3. Navigation, Notes & Security"}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FeatureCard
                preview={<DarkIconReplica accent="text-emerald-300"><List className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "সূচিপত্র ও দ্রুত লিংক জাম্প" : "Master TOC & Anchor Jump"}
                description={
                  isBn
                    ? "HTML বইয়ের সূচিপত্রে ক্লিক করে সরাসরি যেকোনো অধ্যায়ে যান এবং ‘সূচিপত্রে ফিরে যান’ বাটনে এক ট্যাপে ফিরে আসুন।"
                    : "Tap any chapter link inside HTML books to jump directly, and use the pinned Return-to-TOC pill anytime."
                }
              />
              <FeatureCard
                preview={<DarkIconReplica accent="text-amber-300"><Bookmark className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "বুকমার্ক ও অগ্রগতি সিঙ্ক" : "Bookmarks & Progress Sync"}
                description={
                  isBn
                    ? "গুরুত্বপূর্ণ পাতা বুকমার্ক করুন। ওয়েব ও অ্যাপ — দুই জায়গাতেই আপনার সর্বশেষ পাতা স্বয়ংক্রিয়ভাবে সেভ থাকে।"
                    : "Bookmark key pages and pick up right where you left off across desktop and mobile."
                }
              />
              <FeatureCard
                preview={<DarkIconReplica accent="text-indigo-300"><NotebookPen className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "নোটস, হাইলাইট ও ফ্ল্যাশকার্ড" : "Notes, Highlights & Flashcards"}
                description={
                  isBn
                    ? "পড়ার সময় গুরুত্বপূর্ণ পয়েন্ট টুকে রাখুন এবং পরীক্ষার আগে দ্রুত রিভিশন দিন।"
                    : "Capture key takeaways and review them quickly right before exams."
                }
              />
              <FeatureCard
                preview={<DarkIconReplica accent="text-cyan-300"><RotateCcw className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "স্মুথ স্ক্রিন রোটেশন" : "Smooth Screen Rotation"}
                description={
                  isBn
                    ? "ফোন আড়াআড়ি (Landscape) বা খাড়া (Portrait) করলেই পাতা ও সমীকরণ মুহূর্তে নতুন মাপে সামঞ্জস্য হয়।"
                    : "Rotate smoothly between portrait and landscape while keeping your exact page anchored in view."
                }
              />
              <FeatureCard
                preview={<DarkIconReplica accent="text-teal-300"><WifiOff className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "এনক্রিপ্টেড অফলাইন ভল্ট" : "Encrypted Offline Vault"}
                description={
                  isBn
                    ? "অ্যাপে আপনার কেনা বই ও শোনা অডিও AES-256 এনক্রিপ্টেড অবস্থায় নিরাপদ থাকে — ইন্টারনেট না থাকলেও পড়তে পারবেন।"
                    : "Purchased books and cached audio remain AES-256 encrypted inside the app so you can study offline safely."
                }
              />
              <FeatureCard
                preview={<DarkIconReplica accent="text-emerald-400"><ShieldCheck className="w-5 h-5" /></DarkIconReplica>}
                title={isBn ? "ক্লিন DRM ও ডিভাইস সুরক্ষা" : "Clean DRM & Device Protection"}
                description={
                  isBn
                    ? "কোনো বিরক্তিকর ওয়াটারমার্ক ছাড়াই ডেস্কটপ ও Android অ্যাপে পরিষ্কারভাবে পড়ুন। ২টি ডিভাইসে অ্যাক্সেস সুরক্ষিত থাকে।"
                    : "Enjoy crisp, watermark-free reading on desktop browsers and the Android app with 2-device account sync."
                }
              />
            </div>
          </div>
        </section>

        {/* SECTION 3: PLATFORM GUIDE */}
        <section className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-[#0B836C] font-extrabold text-sm">
                <Smartphone className="w-4 h-4" />
                <span>{isBn ? "Android অ্যাপ (সুপারিশকৃত)" : "Android App (Recommended)"}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isBn
                  ? "ক্লিন ওয়াটারমার্ক-মুক্ত পাঠ, বিল্ট-ইন স্ক্রিনশট সুরক্ষা, এনক্রিপ্টেড অফলাইন ভল্ট এবং সব অডিও মোডের পূর্ণ অভিজ্ঞতা।"
                  : "Clean watermark-free reading, hardware screenshot protection, encrypted offline vault, and full neural audio modes."}
              </p>
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-blue-600 font-extrabold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>{isBn ? "ডেস্কটপ / ল্যাপটপ ব্রাউজার" : "Desktop / Laptop Browser"}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isBn
                  ? "বড় স্ক্রিনে ওয়াটারমার্ক-মুক্ত ক্লিন পড়া, দ্রুত নোট নেওয়া এবং পরীক্ষার আগে রিভিশনের জন্য দারুণ।"
                  : "Ideal for large-screen watermark-free reading, fast note-taking, and exam prep."}
              </p>
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-rose-600 font-extrabold text-sm">
                <UserCheck className="w-4 h-4" />
                <span>{isBn ? "ফ্রি নমুনা বইয়ে ট্রাই করুন" : "Test with Free Samples"}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isBn
                  ? "কেনার আগেই অ্যাপের ভেতরে ফ্রি নমুনা বই খুলে রিডারের সব ফিচার নিজে চালিয়ে যাচাই করতে পারবেন।"
                  : "Open any free sample inside the app to test every single reader feature before purchasing."}
              </p>
            </div>
          </div>
        </section>

        {/* BOTTOM CTA */}
        <section className="rounded-3xl bg-gradient-to-r from-[#101B2B] via-[#0F2434] to-[#075E59] text-white p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-emerald-600/40 shadow-lg">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-black">
              {isBn
                ? "এখনই শুরু করুন আপনার স্মার্ট পড়াশোনা"
                : "Start Studying Smarter Today"}
            </h2>
            <p className="text-xs sm:text-sm text-slate-200/90">
              {isBn
                ? "ফ্রি অ্যাকাউন্ট খুলুন, নমুনা বই পড়ে দেখুন অথবা সরাসরি Android অ্যাপ ডাউনলোড করুন।"
                : "Create a free account, explore sample e-books, or grab the latest Android app."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/ebooks"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0B836C] hover:bg-[#10a386] border border-emerald-400/50 text-white text-sm font-extrabold shadow-[0_3px_0_0_#064e44] transition"
            >
              <span>{isBn ? "সব বই দেখুন" : "Browse E-Books"}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-slate-900 hover:bg-emerald-50 text-sm font-extrabold transition"
            >
              <span>{isBn ? "ফ্রি রেজিস্ট্রেশন" : "Register Free"}</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
