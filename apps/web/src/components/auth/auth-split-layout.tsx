"use client";

import React from "react";
import Link from "next/link";
import {
  BookOpen,
  Sparkles,
  GraduationCap,
  ShieldCheck,
  CheckCircle2,
  PenTool,
  ArrowRight,
  UserCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useLanguage } from "@/lib/language-context";

export type RegisterAccountRole = "STUDENT" | "TEACHER" | "AUTHOR";

interface AuthSplitLayoutProps {
  mode: "login" | "register";
  activeRole?: RegisterAccountRole;
  onSelectRole?: (role: RegisterAccountRole) => void;
  children: React.ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: BookOpen,
    en: "Digital E-Books & Smart Reader",
    bn: "ডিজিটাল ই-বুক ও স্মার্ট রিডার",
  },
  {
    icon: Sparkles,
    en: "Interactive Learning Resources",
    bn: "ইন্টারঅ্যাক্টিভ লার্নিং রিসোর্স",
  },
  {
    icon: GraduationCap,
    en: "Academic Courses & Exam Preparation",
    bn: "একাডেমিক ও ভর্তি পরীক্ষার প্রস্তুতি",
  },
  {
    icon: ShieldCheck,
    en: "Personalized Learning Experience",
    bn: "পার্সোনালাইজড স্মার্ট লার্নিং অভিজ্ঞতা",
  },
];

export function AuthSplitLayout({
  mode,
  activeRole = "STUDENT",
  onSelectRole,
  children,
}: AuthSplitLayoutProps) {
  const { language } = useLanguage();

  const renderRoleButton = (
    role: "TEACHER" | "AUTHOR",
    labelBn: string,
    labelEn: string,
    IconComp: React.ElementType
  ) => {
    const isActive = mode === "register" && activeRole === role;
    const baseCls = `flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-bold transition cursor-pointer border ${
      isActive
        ? "bg-emerald-400 text-slate-950 border-emerald-300 shadow-sm"
        : "bg-white/10 hover:bg-white/20 text-white border-white/15"
    }`;

    if (onSelectRole && mode === "register") {
      return (
        <button
          type="button"
          onClick={() => onSelectRole(isActive ? "STUDENT" : role)}
          className={baseCls}
        >
          <IconComp className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{language === "en" ? labelEn : labelBn}</span>
        </button>
      );
    }

    return (
      <Link href={`/register?type=${role}`} className={baseCls}>
        <IconComp className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{language === "en" ? labelEn : labelBn}</span>
      </Link>
    );
  };

  return (
    <section className="min-h-[calc(100vh-4.5rem)] w-full bg-[#F0FAF7] relative overflow-hidden flex items-center justify-center py-6 sm:py-10 px-3 sm:px-6 lg:px-8">
      {/* Subtle Ambient Mint & Teal Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#D9F5EB]/80 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-20 h-96 w-96 rounded-full bg-[#07866F]/10 blur-3xl"
      />

      <div className="relative z-10 w-full max-w-5xl rounded-[20px] bg-white shadow-[0_20px_60px_-15px_rgba(16,27,43,0.16)] border border-[#D9F5EB] overflow-hidden grid grid-cols-1 lg:grid-cols-12 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300">
        {/* Mobile Compact Welcome Header */}
        <div className="flex lg:hidden flex-col gap-3 bg-gradient-to-br from-[#101B2B] via-[#0E2433] to-[#075E59] px-5 py-5 text-white relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#07866F]/25 blur-2xl"
          />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <Link href="/" className="inline-flex">
              <BrandLogo variant="primary" surface="dark" size="sm" showTaglineOnMobile />
            </Link>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E11D48]/15 border border-[#E11D48]/40 px-2.5 py-1 text-[10px] font-bold text-rose-200 shrink-0">
              <Sparkles className="h-3 w-3 text-[#E11D48]" />
              <span>
                {language === "en"
                  ? mode === "register"
                    ? "New Journey"
                    : "Welcome"
                  : mode === "register"
                  ? "নতুন যাত্রা"
                  : "স্বাগতম"}
              </span>
            </span>
          </div>
          <div className="relative z-10">
            <h1 className="text-lg font-extrabold tracking-tight text-white">
              {language === "en" ? "Make Learning Joyful!" : "পড়া হোক আনন্দে!"}
            </h1>
            <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
              {language === "en"
                ? "Your smart digital reading & exam prep journey starts here."
                : "আপনার ডিজিটাল ই-বুক ও স্মার্ট পড়াশোনার যাত্রা শুরু হোক এখান থেকেই।"}
            </p>
          </div>

          {/* Mobile Teacher / Author Registration Quick Strip */}
          <div className="relative z-10 rounded-xl bg-white/[0.08] border border-emerald-400/25 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#D9F5EB]">
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
                {language === "en"
                  ? "Are you a Teacher or Author?"
                  : "আপনি কি শিক্ষক বা লেখক?"}
              </span>
              <Link
                href="/partner/apply"
                className="text-[10px] text-emerald-300 hover:underline shrink-0"
              >
                {language === "en" ? "Apply Portal →" : "আবেদন পোর্টাল →"}
              </Link>
            </div>
            <div className="flex items-center gap-2">
              {renderRoleButton("TEACHER", "শিক্ষক নিবন্ধন", "Teacher", GraduationCap)}
              {renderRoleButton("AUTHOR", "লেখক নিবন্ধন", "Author", PenTool)}
            </div>
          </div>
        </div>

        {/* Desktop & Tablet Left Branding Panel (Dark Navy -> Primary Teal) */}
        <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-gradient-to-br from-[#101B2B] via-[#0F2434] to-[#075E59] p-8 xl:p-9 text-white relative overflow-hidden">
          {/* Decorative Ambient Background Elements */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-[#07866F]/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-[#075E59]/35 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
              backgroundSize: "24px 24px",
            }}
          />

          {/* Top Logo & Pill */}
          <div className="relative z-10 space-y-6">
            <div className="flex items-center justify-between gap-2">
              <Link href="/" className="inline-flex focus:outline-none">
                <BrandLogo variant="primary" surface="dark" size="md" />
              </Link>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E11D48]/20 border border-[#E11D48]/40 px-2.5 py-1 text-[10px] font-bold text-rose-100">
                <span className="h-1.5 w-1.5 rounded-full bg-[#E11D48]" />
                <span>{language === "en" ? "Smart EdTech" : "স্মার্ট এডটেক"}</span>
              </span>
            </div>

            <div className="space-y-2.5">
              <h1 className="text-2xl xl:text-[28px] font-black tracking-tight text-white leading-tight">
                {language === "en" ? "Make Learning Joyful!" : "পড়া হোক আনন্দে!"}
              </h1>
              <p className="text-xs xl:text-[13px] text-slate-300 leading-relaxed">
                {language === "en"
                  ? "Your learning journey starts here. Explore digital books, interactive learning resources, and smart educational experiences with Porasuna.com."
                  : "আপনার শেখার নতুন যাত্রা শুরু হোক এখান থেকেই। পড়াশুনা.com-এর সাথে ডিজিটাল বই, ইন্টারঅ্যাক্টিভ লার্নিং রিসোর্স এবং স্মার্ট পড়াশোনার অভিজ্ঞতা উপভোগ করুন।"}
              </p>
            </div>

            {/* Red-marked area: Teacher & Author Registration Callout Card */}
            <div className="rounded-2xl bg-gradient-to-br from-emerald-500/15 via-white/[0.06] to-teal-500/10 border border-emerald-400/30 p-4 backdrop-blur-xs space-y-2.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[#D9F5EB] flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                    <span>
                      {language === "en"
                        ? "Register as Teacher or Author"
                        : "শিক্ষক বা লেখক হিসেবে নিবন্ধন করুন"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                    {language === "en"
                      ? "Publish e-books, share courses, or earn referral commissions as an instructor or author."
                      : "ই-বুক প্রকাশ, কোর্স শেয়ার বা রেফারেল পার্টনার হিসেবে যুক্ত হতে নিচের অপশন বেছে নিন।"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                {renderRoleButton("TEACHER", "শিক্ষক হিসেবে নিবন্ধন", "Teacher Sign Up", GraduationCap)}
                {renderRoleButton("AUTHOR", "লেখক হিসেবে নিবন্ধন", "Author Sign Up", PenTool)}
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[10px]">
                <span className="text-slate-300">
                  {language === "en" ? "Already have an account?" : "ইতিমধ্যে অ্যাকাউন্ট আছে?"}
                </span>
                <Link
                  href="/partner/apply"
                  className="inline-flex items-center gap-1 font-bold text-emerald-300 hover:text-emerald-200 transition"
                >
                  <span>
                    {language === "en" ? "Teacher / Author Portal" : "সরাসরি আবেদন করুন"}
                  </span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>

          {/* Center Custom EdTech Illustration Card */}
          <div className="relative z-10 my-6 rounded-2xl bg-white/[0.07] border border-white/10 p-4 backdrop-blur-xs">
            <div className="flex items-center gap-3.5">
              <div className="relative h-14 w-14 shrink-0 rounded-xl bg-gradient-to-br from-[#07866F] to-[#075E59] flex items-center justify-center shadow-lg shadow-black/25">
                <svg
                  viewBox="0 0 64 64"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-9 w-9"
                  aria-hidden="true"
                >
                  <path
                    d="M10 16C18 14 26 16.5 31 21V48C25.5 44 18 42 10 43.5V16Z"
                    fill="#FFFFFF"
                  />
                  <path
                    d="M54 16C46 14 38 16.5 33 21V48C38.5 44 46 42 54 43.5V16Z"
                    fill="#D9F5EB"
                  />
                  <circle cx="48" cy="14" r="5" fill="#E11D48" />
                  <path
                    d="M46 14L47.5 15.5L50.5 12.5"
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-bold text-[#D9F5EB]">
                  {language === "en"
                    ? "Class 6–12 & Admission Smart Library"
                    : "শ্রেণি ৬–১২ ও ভর্তি পরীক্ষার স্মার্ট লাইব্রেরি"}
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  {language === "en"
                    ? "Instant DRM-protected access across desktop & mobile."
                    : "একবার সংগ্রহেই মোবাইল ও কম্পিউটারে তাৎক্ষণিক পড়ার সুবিধা।"}
                </p>
              </div>
            </div>
          </div>

          {/* Feature Highlights List */}
          <div className="relative z-10 space-y-2.5">
            {HIGHLIGHTS.map((item) => {
              const IconComp = item.icon;
              return (
                <div
                  key={item.en}
                  className="flex items-center gap-3 rounded-xl bg-white/[0.04] border border-white/[0.07] px-3 py-2 transition-colors hover:bg-white/[0.08]"
                >
                  <div className="h-7 w-7 rounded-lg bg-[#07866F]/30 text-[#D9F5EB] flex items-center justify-center shrink-0">
                    <IconComp className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-white truncate">
                      {language === "en" ? item.en : item.bn}
                    </span>
                  </div>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Section: Clean White Authentication Form Card */}
        <div className="lg:col-span-7 bg-white flex flex-col justify-center p-5 sm:p-8 lg:p-10">
          <div className="w-full max-w-md mx-auto">{children}</div>
        </div>
      </div>
    </section>
  );
}
