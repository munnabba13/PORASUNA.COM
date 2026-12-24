"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileText,
  HelpCircle,
  Layers,
  ListChecks,
  Lock,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Volume2,
  Zap,
} from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { toBengaliNumerals } from "@/lib/utils";

type DemoChipId =
  | "explain_page"
  | "key_points"
  | "generate_mcq"
  | "generate_cq"
  | "vocab_meaning";

const DEMO_CHIPS: {
  id: DemoChipId;
  bnLabel: string;
  enLabel: string;
  bnAnswer: string;
  enAnswer: string;
  citations: number[];
  cached?: boolean;
}[] = [
  {
    id: "explain_page",
    bnLabel: "এই পেজ বুঝিয়ে দাও",
    enLabel: "Explain this page",
    bnAnswer:
      "নিউটনের দ্বিতীয় সূত্র (F = ma) বলে—কোনো বস্তুর ওপর প্রযুক্ত বল তার ভর ও ত্বরণের গুণফলের সমান। যেমন: একটি ফুটবলে বেশি জোরে কিক করলে তার ত্বরণ বেশি হয়।",
    enAnswer:
      "Newton's Second Law (F = ma) states that force equals mass multiplied by acceleration. Kicking a football harder produces greater acceleration.",
    citations: [12, 14],
    cached: true,
  },
  {
    id: "key_points",
    bnLabel: "মূল সূত্র ও পয়েন্ট",
    enLabel: "Key formulas & points",
    bnAnswer:
      "• বলের সূত্র: F = ma (একক: নিউটন, N)\n• ভরবেগ: p = mv\n• বলের মাত্রা: [MLT⁻²]\n• ভর ধ্রুবক থাকলে বল ∝ ত্বরণ",
    enAnswer:
      "• Force formula: F = ma (unit: Newton, N)\n• Momentum: p = mv\n• Dimension of force: [MLT⁻²]\n• At constant mass, F ∝ a",
    citations: [12, 15],
  },
  {
    id: "generate_mcq",
    bnLabel: "৩টি MCQ বানাও",
    enLabel: "Generate 3 MCQs",
    bnAnswer:
      "১. বলের এসআই একক কী? (ক) জুল (খ) নিউটন (গ) ওয়াট (ঘ) প্যাসকেল — সঠিক: (খ) নিউটন।\n২. 2 kg ভরের বস্তুতে 3 m/s² ত্বরণ সৃষ্টি করতে কত বল লাগবে? — সঠিক: 6 N।",
    enAnswer:
      "1. SI unit of force? (a) Joule (b) Newton (c) Watt (d) Pascal — Answer: (b) Newton.\n2. Force needed for 2 kg at 3 m/s²? — Answer: 6 N.",
    citations: [12],
    cached: true,
  },
  {
    id: "generate_cq",
    bnLabel: "CQ গাইডলাইন",
    enLabel: "CQ guideline",
    bnAnswer:
      "ক (জ্ঞান): নিউটনের দ্বিতীয় সূত্রটি লিখো।\nখ (অনুধাবন): ভর ও ত্বরণের সম্পর্ক ব্যাখ্যা করো।\nগ (প্রয়োগ): F = ma দিয়ে ত্বরণ বা বল নির্ণয় করো।\nঘ (উচ্চতর দক্ষতা): উদ্দীপকের দুটি গাড়ির গতির তুলনামূলক বিশ্লেষণ করো।",
    enAnswer:
      "a) State Newton's 2nd law.\nb) Explain mass-acceleration relationship.\nc) Calculate F or a using F = ma.\nd) Compare motion of two vehicles from the stem.",
    citations: [12, 18],
  },
  {
    id: "vocab_meaning",
    bnLabel: "কঠিন শব্দের অর্থ",
    enLabel: "Hard word meanings",
    bnAnswer:
      "• ত্বরণ (Acceleration): সময়ের সাথে বেগ পরিবর্তনের হার।\n• ভরবেগ (Momentum): ভর ও বেগের গুণফল।\n• জড়তা (Inertia): বস্তুর নিজ অবস্থা বজায় রাখার প্রবণতা।",
    enAnswer:
      "• Acceleration: Rate of change of velocity over time.\n• Momentum: Product of mass and velocity.\n• Inertia: Tendency of a body to resist changes in motion.",
    citations: [11, 12],
  },
];

const SECURITY_LAYERS = [
  {
    bnTitle: "১. এনটাইটেলমেন্ট ও IP অ্যাক্সেস যাচাই",
    enTitle: "1. Entitlement & IP Access Check",
    bnDesc: "শুধু কেনা বই, ফ্রি বই বা স্টাফ পূর্ণ AI সুবিধা পায়; নমুনা প্রিভিউ কঠোর IP লিমিটে সীমাবদ্ধ।",
    enDesc: "Only entitled/free books get full AI; sample previews are strictly IP-limited.",
    pct: 100,
    color: "bg-emerald-500",
  },
  {
    bnTitle: "২. Anti-Dump ও Zero-Width ফিল্টার",
    enTitle: "2. Anti-Dump & Zero-Width Filter",
    bnDesc: "“পুরো বই কপি করে দাও” ধরনের প্রশ্ন ও লুকানো Unicode অক্ষর ব্যাকএন্ডেই ব্লক হয়।",
    enDesc: "Verbatim book-dump prompts and zero-width bypasses are blocked server-side.",
    pct: 94,
    color: "bg-teal-500",
  },
  {
    bnTitle: "৩. আলাদা systemInstruction ফিল্ড",
    enTitle: "3. Isolated systemInstruction Field",
    bnDesc: "শিক্ষার্থীর প্রশ্ন ও বইয়ের টেক্সট থেকে সিস্টেম নির্দেশ আলাদা থাকায় প্রম্পট ইনজেকশন কাজ করে না।",
    enDesc: "System prompts stay separate from user/book text to stop prompt injection.",
    pct: 90,
    color: "bg-sky-500",
  },
  {
    bnTitle: "৪. স্যাম্পল RAG আইসোলেশন",
    enTitle: "4. Sample RAG Isolation",
    bnDesc: "নমুনা প্রিভিউ থেকে পেইড বইয়ের অদেখা পৃষ্ঠায় Book-Wide RAG কখনোই অ্যাক্সেস দেয় না।",
    enDesc: "Sample previews can never probe locked paid pages via RAG retrieval.",
    pct: 100,
    color: "bg-indigo-500",
  },
  {
    bnTitle: "৫. select-none ও নো-কপি DRM শিল্ড",
    enTitle: "5. select-none & No-Copy DRM Shield",
    bnDesc: "উত্তর টেক্সট select-none থাকে; ডিফল্ট কপি বন্ধ, কিন্তু নোটে/ফ্ল্যাশকার্ডে সেভ ও TTS চালু।",
    enDesc: "Answers stay select-none with Copy off by default; Notes, Flashcards & TTS remain enabled.",
    pct: 96,
    color: "bg-purple-500",
  },
];

export function AiAssistantFeaturesClient() {
  const { language } = useLanguage();
  const isEn = language === "en";
  const [selectedChip, setSelectedChip] = useState<DemoChipId>("explain_page");
  const [simUsed, setSimUsed] = useState<number>(6);
  const dailyLimit = 15;
  const simRemaining = Math.max(0, dailyLimit - simUsed);
  const simPct = Math.round((simUsed / dailyLimit) * 100);
  const activeDemo = DEMO_CHIPS.find((c) => c.id === selectedChip) || DEMO_CHIPS[0];

  const num = (n: number) => (isEn ? String(n) : toBengaliNumerals(n));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* HERO */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#071525] via-[#0B2335] to-[#06574E] text-white py-14 sm:py-20 border-b border-emerald-500/30">
        <div
          className="absolute inset-0 pointer-events-none opacity-60"
          style={{
            background:
              "radial-gradient(ellipse 65% 55% at 85% 20%, rgba(56, 189, 248, 0.25) 0%, transparent 65%), radial-gradient(ellipse 50% 50% at 15% 80%, rgba(16, 185, 129, 0.22) 0%, transparent 60%)",
          }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>{isEn ? "Google Gemini Powered" : "Google Gemini চালিত স্মার্ট টিউটর"}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/35 text-sky-200 text-xs font-semibold">
              <Database className="h-3.5 w-3.5" />
              <span>Book-Wide RAG</span>
            </span>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-slate-200 text-xs font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              <span>{isEn ? "100% DRM Protected" : "১০০% DRM সুরক্ষিত"}</span>
            </span>
          </div>

          <div className="max-w-3xl">
            <h1 className="text-3xl sm:text-5xl font-black leading-tight tracking-tight">
              {isEn
                ? "AI Study Assistant Features & Visual Guide"
                : "এআই অ্যাসিস্ট্যান্ট এর বৈশিষ্ট্য ও ব্যবহারবিধি"}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-200/90 leading-relaxed">
              {isEn
                ? "Explore how our in-reader AI tutor works with visual architecture graphs, Book-Wide RAG scoring charts, daily quota simulator, security layers, and interactive Bengali/English demos."
                : "পড়তে পড়তেই বইয়ের যেকোনো পৃষ্ঠা বা অধ্যায় নিয়ে প্রশ্ন করুন, সহজ বাংলা ব্যাখ্যা, সূত্র, MCQ ও CQ গাইডলাইন নিন। নিচের গ্রাফ ও লাইভ ডেমো দেখে পুরো সিস্টেমটি ধাপে ধাপে বুঝে নিন।"}
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/reader-features"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs sm:text-sm font-bold transition"
            >
              <BookOpen className="h-4 w-4 text-emerald-300" />
              <span>{isEn ? "Smart Reader Guide" : "স্মার্ট রিডার গাইড"}</span>
            </Link>
            <Link
              href="/ebooks"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B836C] hover:bg-emerald-600 border border-emerald-400/50 text-white text-xs sm:text-sm font-extrabold shadow-lg transition"
            >
              <span>{isEn ? "Browse E-Books" : "ই-বুক লাইব্রেরি দেখুন"}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
        {/* 1. END-TO-END FLOW GRAPH */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
          <div>
            <span className="text-xs font-bold text-[#0B836C] uppercase tracking-wider">
              {isEn ? "Graph 1 · Architecture Flow" : "গ্রাফ ১ · কাজের প্রক্রিয়া"}
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
              {isEn
                ? "How One Question Flows Through PORASUNA AI"
                : "আপনার একটি প্রশ্ন যেভাবে উত্তর হয়ে ফিরে আসে"}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-stretch">
            {[
              {
                step: "১",
                icon: HelpCircle,
                title: isEn ? "Student Question" : "শিক্ষার্থীর প্রশ্ন",
                desc: isEn ? "Quick chip or custom question (≤600 chars)" : "কুইক চিপ বা নিজের প্রশ্ন (≤৬০০ অক্ষর)",
                cls: "from-slate-900 to-slate-800 border-slate-700 text-white",
                iconCls: "text-emerald-300",
              },
              {
                step: "২",
                icon: ShieldCheck,
                title: isEn ? "Security Guard" : "সিকিউরিটি যাচাই",
                desc: isEn ? "License + Anti-Dump + Rate Limit check" : "লাইসেন্স, Anti-Dump ও RPM চেক",
                cls: "from-emerald-950 to-emerald-900 border-emerald-700 text-white",
                iconCls: "text-emerald-300",
              },
              {
                step: "৩",
                icon: Zap,
                title: isEn ? "Redis Cache / RAG" : "ক্যাশ / RAG সার্চ",
                desc: isEn ? "Cache hit = ~10ms (0 quota). Miss = Book-Wide RAG." : "ক্যাশে থাকলে ~১০ms (০ কোটা), নইলে পুরো বই RAG।",
                cls: "from-sky-950 to-sky-900 border-sky-700 text-white",
                iconCls: "text-sky-300",
              },
              {
                step: "৪",
                icon: Cpu,
                title: isEn ? "Gemini Engine" : "Gemini বিশ্লেষণ",
                desc: isEn ? "gemini-3.5-flash-lite with isolated systemInstruction" : "আলাদা systemInstruction সহ সহজ বাংলা ব্যাখ্যা",
                cls: "from-indigo-950 to-indigo-900 border-indigo-700 text-white",
                iconCls: "text-indigo-300",
              },
              {
                step: "৫",
                icon: CheckCircle2,
                title: isEn ? "Answer & Actions" : "উত্তর ও সাইটেশন",
                desc: isEn ? "Clickable page chips + Note + Flashcard + TTS" : "ক্লিকেবল পৃষ্ঠা চিপ + নোট + ফ্ল্যাশকার্ড + অডিও",
                cls: "from-teal-950 to-[#0B836C] border-emerald-500 text-white",
                iconCls: "text-amber-300",
              },
            ].map((node, idx) => {
              const Icon = node.icon;
              return (
                <div key={node.step} className="relative flex flex-col">
                  <div
                    className={`flex-1 rounded-2xl bg-gradient-to-br border p-4 flex flex-col gap-2 shadow-sm ${node.cls}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/15">
                        {isEn ? `Step ${idx + 1}` : `ধাপ ${node.step}`}
                      </span>
                      <Icon className={`h-5 w-5 ${node.iconCls}`} />
                    </div>
                    <h3 className="text-sm font-extrabold">{node.title}</h3>
                    <p className="text-[11px] text-slate-200/85 leading-relaxed">{node.desc}</p>
                  </div>
                  {idx < 4 && (
                    <ArrowRight className="hidden md:block absolute -right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-600 bg-white rounded-full p-0.5 shadow z-10" />
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. TWO-COLUMN GRAPHS: BOOK-WIDE RAG SCORING + LIVE QUOTA SIMULATOR */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Graph 2: Hybrid RAG Scoring Bar Chart */}
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <span className="text-xs font-bold text-sky-700 uppercase tracking-wider">
                {isEn ? "Graph 2 · Book-Wide RAG Scoring" : "গ্রাফ ২ · পুরো বই RAG স্কোরিং"}
              </span>
              <h2 className="text-xl font-black text-slate-900 mt-1">
                {isEn
                  ? "Hybrid Retrieval Accuracy Breakdown"
                  : "সঠিক পৃষ্ঠা খুঁজে বের করার হাইব্রিড সূত্র"}
              </h2>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                {isEn
                  ? "Instead of relying on one search signal, Book-Wide RAG blends semantic embeddings with exact Bengali/English formula & keyword matching."
                  : "শুধু শব্দ মিলিয়ে নয়—অর্থগত ভেক্টর (Cosine) এবং বাংলা/ইংরেজি কীওয়ার্ড মিলিয়ে সবচেয়ে প্রাসঙ্গিক ৫টি পৃষ্ঠাংশ বের করা হয়।"}
              </p>
            </div>

            {/* Stacked Horizontal Bar */}
            <div className="space-y-4">
              <div className="h-10 w-full rounded-xl overflow-hidden flex border border-slate-200 shadow-inner">
                <div
                  className="bg-gradient-to-r from-sky-600 to-sky-500 flex items-center justify-center text-white text-xs font-extrabold"
                  style={{ width: "65%" }}
                >
                  {num(65)}% Cosine
                </div>
                <div
                  className="bg-gradient-to-r from-emerald-600 to-teal-500 flex items-center justify-center text-white text-xs font-extrabold"
                  style={{ width: "35%" }}
                >
                  {num(35)}% Keyword
                </div>
              </div>

              <div className="space-y-3">
                {[
                  {
                    label: isEn ? "Semantic Vector (Cosine Similarity)" : "অর্থগত মিল (Cosine Similarity)",
                    value: 65,
                    desc: isEn ? "Finds concepts even when worded differently" : "ভিন্ন ভাষায় বা ঘুরিয়ে প্রশ্ন করলেও আসল ধারণা খুঁজে পায়",
                    bar: "bg-sky-500",
                  },
                  {
                    label: isEn ? "Exact Keyword & Chapter Match" : "হুবহু কীওয়ার্ড, সূত্র ও অধ্যায় ম্যাচ",
                    value: 35,
                    desc: isEn ? "Catches exact formulas (F = ma), CQ/MCQ labels" : "F = ma, সংজ্ঞা বা অধ্যায়ের নাম নিখুঁতভাবে ধরে",
                    bar: "bg-emerald-500",
                  },
                  {
                    label: isEn ? "Current Page Proximity Boost" : "বর্তমান পৃষ্ঠার নৈকট্য বুস্ট (অতিরিক্ত)",
                    value: 8,
                    desc: isEn ? "Subtle bonus (+0.08) for the page you are reading" : "আপনি যে পৃষ্ঠা পড়ছেন তার আশপাশের অংশকে হালকা অগ্রাধিকার দেয়",
                    bar: "bg-amber-500",
                  },
                ].map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span>{item.label}</span>
                      <span className="font-mono text-slate-600">{num(item.value)}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.bar}`}
                        style={{ width: `${Math.min(100, item.value)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-[11px] text-sky-900">
              {isEn
                ? "When Gemini embeddings aren't configured yet, bilingual keyword scoring automatically works as a reliable fallback."
                : "নোট: এম্বেডিং কি যুক্ত না থাকলেও বাংলা+ইংরেজি কীওয়ার্ড সার্চ ১০০% স্বয়ংক্রিয়ভাবে কাজ করে।"}
            </div>
          </section>

          {/* Graph 3: Interactive Daily Quota & Reset Simulator */}
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div>
              <span className="text-xs font-bold text-amber-700 uppercase tracking-wider">
                {isEn ? "Graph 3 · Daily Quota & Countdown" : "গ্রাফ ৩ · দৈনিক কোটা ও রিসেট সিমুলেটর"}
              </span>
              <h2 className="text-xl font-black text-slate-900 mt-1">
                {isEn
                  ? "See Used, Remaining & Reset Window"
                  : "মোট লিমিট, ব্যবহৃত ও বাকি প্রশ্ন কীভাবে দেখাবে"}
              </h2>
            </div>

            {/* Interactive SVG Donut + Stats */}
            <div className="flex flex-col sm:flex-row items-center gap-6 bg-slate-950 text-white rounded-2xl p-5 border border-slate-800">
              <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="10"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke={simRemaining === 0 ? "#f59e0b" : "#10b981"}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 42}`}
                    strokeDashoffset={`${2 * Math.PI * 42 * (1 - simPct / 100)}`}
                    className="transition-all duration-300"
                  />
                </svg>
                <div className="absolute text-center">
                  <p className="text-2xl font-black">{num(simRemaining)}</p>
                  <p className="text-[10px] text-slate-400">
                    {isEn ? "remaining" : "বাকি"}
                  </p>
                </div>
              </div>

              <div className="flex-1 w-full space-y-3">
                <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200">
                    {isEn ? `Limit: ${dailyLimit}` : `মোট: ${num(dailyLimit)}`}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300">
                    {isEn ? `Used: ${simUsed}` : `করেছেন: ${num(simUsed)}`}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg ${
                      simRemaining <= 2
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-sky-500/20 text-sky-300"
                    }`}
                  >
                    {isEn ? `Left: ${simRemaining}` : `বাকি: ${num(simRemaining)}`}
                  </span>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-400">
                    {isEn
                      ? "Slide to test quota status:"
                      : "স্লাইড করে লাইভ কোটা অবস্থা দেখুন:"}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={dailyLimit}
                    value={simUsed}
                    onChange={(e) => setSimUsed(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </label>
                <div className="text-[11px] flex items-start gap-1.5 text-amber-200">
                  <Clock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    {simRemaining === 0
                      ? isEn
                        ? "Limit reached! Live countdown shows exact reset time (e.g. 5h 20m · ~2:00 PM BDT). Cached answers still work!"
                        : "লিমিট শেষ! রিডারে লাইভ কাউন্টডাউন দেখাবে (যেমন: ঠিক ৫ ঘণ্টা ২০ মিনিট পর • দুপুর ২:০০ থেকে)। ক্যাশড উত্তর তবুও দেখা যাবে!"
                      : isEn
                      ? "Cache hits & failed API calls never consume your daily quota."
                      : "ক্যাশড উত্তর এবং সার্ভার এরর হলে আপনার দৈনিক কোটা কখনোই কাটা হয় না।"}
                  </span>
                </div>
              </div>
            </div>

            {/* Quota Tier Comparison Bar Chart */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-700">
                {isEn ? "Access Comparison" : "দৈনিক ব্যবহারের তুলনামূলক গ্রাফ"}
              </p>
              {[
                { label: isEn ? "Cached Quick Answers" : "ক্যাশড দ্রুত উত্তর", val: isEn ? "Unlimited" : "সীমাহীন (০ কোটা)", pct: 100, color: "bg-emerald-500" },
                { label: isEn ? "Entitled / Free Book User" : "লগইন শিক্ষার্থী (সম্পূর্ণ বই)", val: isEn ? "15 / day" : "১৫টি / দিন*", pct: 60, color: "bg-sky-500" },
                { label: isEn ? "Sample Preview (per IP)" : "নমুনা প্রিভিউ (IP প্রতি)", val: isEn ? "5 / day" : "৫টি / দিন*", pct: 22, color: "bg-amber-500" },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700">
                    <span>{row.label}</span>
                    <span className="font-mono text-slate-500">{row.val}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${row.color}`} style={{ width: `${row.pct}%` }} />
                  </div>
                </div>
              ))}
              <p className="text-[10px] text-slate-400">
                {isEn
                  ? "*Limits are dynamically configurable by admins from the dashboard."
                  : "*অ্যাডমিন ড্যাশবোর্ড থেকে যেকোনো সময় এই সীমা ও বাংলা বার্তা পরিবর্তন করা যায়।"}
              </p>
            </div>
          </section>
        </div>

        {/* 3. INTERACTIVE 5 QUICK ACTION CHIPS DEMO */}
        <section className="bg-slate-950 text-white rounded-3xl border border-slate-800 shadow-lg p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                {isEn ? "Interactive Demo" : "ইন্টারেক্টিভ লাইভ প্রিভিউ"}
              </span>
              <h2 className="text-xl sm:text-2xl font-black mt-1">
                {isEn ? "Try the 5 One-Click Quick Chips" : "এক ক্লিকেই ৫টি দ্রুত অ্যাকশন বাটন"}
              </h2>
            </div>
            <span className="text-[11px] text-slate-400">
              {isEn ? "Click any chip below to preview response" : "যেকোনো বাটনে ক্লিক করে উদাহরণ উত্তর দেখুন"}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {DEMO_CHIPS.map((chip) => {
              const active = chip.id === selectedChip;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setSelectedChip(chip.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold transition ${
                    active
                      ? "bg-[#0B836C] border-emerald-400 text-white shadow-md"
                      : "bg-slate-900 border-slate-700 text-slate-300 hover:border-emerald-500/60 hover:text-white"
                  }`}
                >
                  {chip.id === "explain_page" && <Sparkles className="h-3.5 w-3.5" />}
                  {chip.id === "key_points" && <ListChecks className="h-3.5 w-3.5" />}
                  {chip.id === "generate_mcq" && <HelpCircle className="h-3.5 w-3.5" />}
                  {chip.id === "generate_cq" && <FileText className="h-3.5 w-3.5" />}
                  {chip.id === "vocab_meaning" && <BookOpen className="h-3.5 w-3.5" />}
                  <span>{isEn ? chip.enLabel : chip.bnLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                {isEn ? "Sample Answer · Physics Page 12" : "নমুনা উত্তর · পদার্থবিজ্ঞান পৃষ্ঠা ১২"}
              </span>
              {activeDemo.cached && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold">
                  <Zap className="h-3 w-3" /> {isEn ? "Instant Cache" : "তাৎক্ষণিক ক্যাশ"}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-100 whitespace-pre-line leading-relaxed select-none">
              {isEn ? activeDemo.enAnswer : activeDemo.bnAnswer}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
              <span className="text-[11px] text-slate-400">
                {isEn ? "Citations:" : "তথ্যসূত্র:"}
              </span>
              {activeDemo.citations.map((p) => (
                <span
                  key={p}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/40 text-sky-300 text-[11px] font-bold"
                >
                  <BookOpen className="h-3 w-3" />
                  <span>{isEn ? `Page ${p}` : `পৃষ্ঠা ${num(p)}`}</span>
                </span>
              ))}
              <div className="flex items-center gap-1.5 ml-auto text-[10px] text-slate-400">
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-sky-200">
                  <StickyNote className="h-3 w-3" /> {isEn ? "Save Note" : "নোটে সেভ"}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-emerald-200">
                  <Layers className="h-3 w-3" /> {isEn ? "Flashcard" : "ফ্ল্যাশকার্ড"}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-amber-200">
                  <Volume2 className="h-3 w-3" /> {isEn ? "Listen" : "শুনুন"}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 4. SECURITY LAYERS GRAPH + STEP-BY-STEP GUIDE */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Graph 4: 5-Layer DRM Shield */}
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
            <div>
              <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
                {isEn ? "Graph 4 · DRM & Copyright Shield" : "গ্রাফ ৪ · ৫-স্তরের DRM সুরক্ষা"}
              </span>
              <h2 className="text-xl font-black text-slate-900 mt-1 flex items-center gap-2">
                <Lock className="h-5 w-5 text-[#0B836C]" />
                <span>{isEn ? "Why Book Security Stays 100% Intact" : "বইয়ের নিরাপত্তা কীভাবে অক্ষুণ্ণ থাকে"}</span>
              </h2>
            </div>

            <div className="space-y-3.5">
              {SECURITY_LAYERS.map((layer) => (
                <div key={layer.bnTitle} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>{isEn ? layer.enTitle : layer.bnTitle}</span>
                    <span className="text-emerald-700 font-mono">✓</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${layer.color}`} style={{ width: `${layer.pct}%` }} />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {isEn ? layer.enDesc : layer.bnDesc}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Step-by-Step Guide (Web + Mobile) */}
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
            <div>
              <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
                {isEn ? "Quick Usage Guide" : "সহজ ব্যবহারবিধি"}
              </span>
              <h2 className="text-xl font-black text-slate-900 mt-1">
                {isEn ? "4 Steps on Web & Mobile App" : "ওয়েবসাইট ও মোবাইল অ্যাপে ব্যবহারের ৪ ধাপ"}
              </h2>
            </div>

            <ol className="space-y-3">
              {[
                {
                  n: "১",
                  t: isEn ? "Open Any E-Book in the Reader" : "যেকোনো ই-বুক রিডারে খুলুন",
                  d: isEn ? "Works on both HTML and PDF books in web and Flutter app." : "ওয়েবসাইট ও মোবাইল অ্যাপ—HTML ও PDF উভয় বইতেই চলে।",
                },
                {
                  n: "২",
                  t: isEn ? "Tap the AI Button" : "AI বাটনে ক্লিক / ট্যাপ করুন",
                  d: isEn ? "Top toolbar “AI” button on web; first emerald “AI” pill in the mobile bottom bar." : "ওয়েবে উপরের টুলবারের “AI” বাটনে, আর মোবাইল অ্যাপে নিচের প্রথম “AI” পিলে।",
                },
                {
                  n: "৩",
                  t: isEn ? "Pick a Chip or Ask Your Own Question" : "কুইক চিপ চাপুন বা প্রশ্ন লিখুন",
                  d: isEn ? "Choose Explain, Formulas, 3 MCQs, CQ Guideline, Vocab, or type in Bangla/English." : "ব্যাখ্যা, সূত্র, ৩টি MCQ, CQ, শব্দার্থ বাচুন অথবা বাংলা/ইংরেজিতে নিজের প্রশ্ন লিখুন।",
                },
                {
                  n: "৪",
                  t: isEn ? "Jump to Citations & Save for Revision" : "সাইটেশনে জাম্প ও রিভিশনের জন্য সেভ",
                  d: isEn ? "Tap page chips to jump right there, save as Note/Flashcard, or listen via audio." : "পৃষ্ঠা চিপে ক্লিক করে সরাসরি ওই পৃষ্ঠায় যান, নোট/ফ্ল্যাশকার্ডে সেভ করুন বা অডিও শুনুন।",
                },
              ].map((s) => (
                <li
                  key={s.n}
                  className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200"
                >
                  <span className="h-7 w-7 rounded-full bg-[#0B836C] text-white text-xs font-black flex items-center justify-center shrink-0">
                    {isEn ? s.n.replace("১", "1").replace("২", "2").replace("৩", "3").replace("৪", "4") : s.n}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{s.t}</h3>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{s.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
