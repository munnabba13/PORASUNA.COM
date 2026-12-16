"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  GraduationCap,
  Loader2,
  PenTool,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/lib/language-context";

type ApplicantType = "TEACHER" | "AUTHOR" | "INSTITUTION" | "YOUTUBER";

interface MyPartnerStatus {
  is_partner: boolean;
  partner?: {
    id: string;
    partner_code: string;
    partner_type: string;
    display_name: string;
  } | null;
  application?: {
    id: string;
    applicant_type: ApplicantType;
    full_name: string;
    phone: string;
    email: string;
    organization_or_pen_name: string;
    expertise_or_genre: string;
    bio_or_proposal: string;
    portfolio_url: string;
    payout_method: string;
    payout_account: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    admin_notes?: string;
    created_partner_code?: string | null;
    created_at: string;
  } | null;
}

export default function PartnerApplyPage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { language } = useLanguage();

  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [myStatus, setMyStatus] = useState<MyPartnerStatus | null>(null);
  const [justSubmitted, setJustSubmitted] = useState<boolean>(false);

  const [applicantType, setApplicantType] = useState<ApplicantType>("TEACHER");
  const [fullName, setFullName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [orgOrPen, setOrgOrPen] = useState<string>("");
  const [expertiseOrGenre, setExpertiseOrGenre] = useState<string>("");
  const [bioOrProposal, setBioOrProposal] = useState<string>("");
  const [portfolioUrl, setPortfolioUrl] = useState<string>("");
  const [payoutMethod, setPayoutMethod] = useState<"BKASH" | "NAGAD" | "BANK">("BKASH");
  const [payoutAccount, setPayoutAccount] = useState<string>("");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const t = (sp.get("type") || "").trim().toUpperCase();
      if (t === "TEACHER" || t === "AUTHOR" || t === "INSTITUTION" || t === "YOUTUBER") {
        setApplicantType(t);
      }
      if (sp.get("submitted") === "1") {
        setJustSubmitted(true);
      }
    }
  }, []);

  const loadMyStatus = useCallback(async () => {
    if (!isAuthenticated) {
      setStatusLoading(false);
      return;
    }
    setStatusLoading(true);
    try {
      const res: any = await apiClient.get("/partner/apply/mine", { cache: "no-store" });
      if (res?.success && res.data) {
        setMyStatus(res.data);
        const app = res.data.application;
        if (app) {
          setApplicantType(app.applicant_type || "TEACHER");
          setFullName(app.full_name || "");
          setPhone(app.phone || "");
          setEmail(app.email || "");
          setOrgOrPen(app.organization_or_pen_name || "");
          setExpertiseOrGenre(app.expertise_or_genre || "");
          setBioOrProposal(app.bio_or_proposal || "");
          setPortfolioUrl(app.portfolio_url || "");
          setPayoutMethod((app.payout_method as any) || "BKASH");
          setPayoutAccount(app.payout_account || "");
        } else if (user) {
          setFullName(`${user.first_name || ""} ${user.last_name || ""}`.trim());
          setPhone(user.phone || "");
          setEmail(user.email || "");
        }
      }
    } catch {
      // ignore
    } finally {
      setStatusLoading(false);
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    if (!authLoading) {
      loadMyStatus();
    }
  }, [authLoading, loadMyStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!fullName.trim()) {
      setFeedback({ msg: "অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।", type: "error" });
      return;
    }

    setSubmitting(true);
    try {
      const res: any = await apiClient.post("/partner/apply", {
        applicant_type: applicantType,
        full_name: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        organization_or_pen_name: orgOrPen.trim(),
        expertise_or_genre: expertiseOrGenre.trim(),
        bio_or_proposal: bioOrProposal.trim(),
        portfolio_url: portfolioUrl.trim(),
        payout_method: payoutMethod,
        payout_account: payoutAccount.trim(),
      });
      if (res?.success) {
        setFeedback({
          msg: res.data?.message || "আপনার আবেদন সফলভাবে জমা হয়েছে!",
          type: "success",
        });
        setJustSubmitted(true);
        await loadMyStatus();
      } else {
        setFeedback({
          msg: res?.error?.message || "আবেদন জমা দেওয়া যায়নি।",
          type: "error",
        });
      }
    } catch (err: any) {
      setFeedback({
        msg: err?.message || "সার্ভার ত্রুটি হয়েছে।",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F0FAF7] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Hero Banner */}
        <div className="rounded-3xl bg-gradient-to-br from-[#101B2B] via-[#0E2433] to-[#075E59] p-6 sm:p-10 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10 max-w-3xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 px-3 py-1 text-[11px] font-bold text-emerald-200">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {language === "en"
                  ? "Teachers, Authors & Educators Program"
                  : "শিক্ষক, লেখক ও কনটেন্ট পার্টনার প্রোগ্রাম"}
              </span>
            </span>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
              {language === "en"
                ? "Teach, Publish E-Books & Earn with Porasuna.com"
                : "পড়াশুনা.com-এ শিক্ষক বা লেখক হিসেবে যুক্ত হোন"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {language === "en"
                ? "Publish DRM-protected digital books, recommend study materials to your students, and track real-time royalties and payouts in your partner dashboard."
                : "আপনার ডিজিটাল বই নিরাপদ DRM প্রযুক্তিতে প্রকাশ করুন, শিক্ষার্থীদের মাঝে শেয়ার করুন এবং রিয়েল-টাইম রয়্যালটি ও রেফারেল কমিশন উপভোগ করুন।"}
            </p>
          </div>

          <div className="relative z-10 mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-4 space-y-1">
              <ShieldCheck className="w-5 h-5 text-emerald-300" />
              <div className="text-xs font-bold text-white">নিরাপদ DRM ও সুরক্ষা</div>
              <p className="text-[11px] text-slate-300">
                পাইরেসি-মুক্ত ২-ডিভাইস রিডার ও ওয়াটারমার্ক প্রোটেকশন
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-4 space-y-1">
              <Wallet className="w-5 h-5 text-amber-300" />
              <div className="text-xs font-bold text-white">সহজ রয়্যালটি ও পেআউট</div>
              <p className="text-[11px] text-slate-300">
                বিকাশ, নগদ বা ব্যাংকে নিয়মিত কমিশন ও সেলস রিপোর্ট
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-4 space-y-1">
              <Users className="w-5 h-5 text-cyan-300" />
              <div className="text-xs font-bold text-white">নিজস্ব পার্টনার ড্যাশবোর্ড</div>
              <p className="text-[11px] text-slate-300">
                কুপন কোড, রেফারেল লিংক ও প্রতিটি অর্ডারের লাইভ ট্র্যাকিং
              </p>
            </div>
          </div>
        </div>

        {/* Content Body */}
        {authLoading || statusLoading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3 shadow-sm">
            <Loader2 className="w-7 h-7 animate-spin text-[#0b836c]" />
            <p className="text-xs font-semibold text-slate-500">তথ্য লোড হচ্ছে...</p>
          </div>
        ) : !isAuthenticated ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm space-y-6">
            <div className="text-center max-w-xl mx-auto space-y-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                কীভাবে শিক্ষক বা লেখক হিসেবে নিবন্ধন করবেন?
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                নতুন অ্যাকাউন্ট খুলে সরাসরি শিক্ষক/লেখক হিসেবে নিবন্ধন করতে পারেন, অথবা আপনার বিদ্যমান অ্যাকাউন্টে লগইন করে আবেদন জমা দিতে পারেন।
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-6 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="h-10 w-10 rounded-xl bg-[#0b836c] text-white flex items-center justify-center">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-black text-slate-900">শিক্ষক / ইনস্ট্রাক্টর নিবন্ধন</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    কলেজ, বিশ্ববিদ্যালয় বা অনলাইন ব্যাচের শিক্ষকরা নিজেদের নোট, গাইড ও রেফারেল লিংকের মাধ্যমে শিক্ষার্থীদের যুক্ত করতে পারবেন।
                  </p>
                </div>
                <Link
                  href="/register?type=TEACHER"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold transition"
                >
                  <span>শিক্ষক হিসেবে নিবন্ধন করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="p-6 rounded-2xl border border-blue-200 bg-blue-50/50 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                    <PenTool className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-black text-slate-900">লেখক / প্রকাশক নিবন্ধন</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    বই, লেকচার শিট বা সাহিত্য ডিজিটাল ই-বুক আকারে প্রকাশ করে সারা দেশের পাঠকদের কাছে পৌঁছে দিন।
                  </p>
                </div>
                <Link
                  href="/register?type=AUTHOR"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
                >
                  <span>লেখক হিসেবে নিবন্ধন করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 text-center">
              <span className="text-xs text-slate-500">আগে থেকেই পড়াশুনা.com অ্যাকাউন্ট আছে? </span>
              <Link
                href="/login?redirect=/partner/apply"
                className="text-xs font-bold text-[#0b836c] hover:underline"
              >
                লগইন করে আবেদন ফর্ম পূরণ করুন →
              </Link>
            </div>
          </div>
        ) : myStatus?.is_partner && myStatus.partner ? (
          <div className="bg-white rounded-3xl border border-emerald-200 p-8 text-center shadow-sm space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h2 className="text-xl font-black text-slate-900">
              অভিনন্দন! আপনার পার্টনার অ্যাকাউন্ট সক্রিয় রয়েছে
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
              পার্টনার কোড: <strong className="font-mono text-[#0b836c]">@{myStatus.partner.partner_code}</strong> ({myStatus.partner.partner_type})। এখনই আপনার ড্যাশবোর্ড থেকে রেফারেল লিংক ও কমিশন হিসাব দেখতে পারবেন।
            </p>
            <Link
              href="/partner/dashboard"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold shadow-sm"
            >
              <span>পার্টনার ড্যাশবোর্ডে যান</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            {/* Existing Application Status Banner */}
            {myStatus?.application && (
              <div
                className={`rounded-2xl p-4 border flex items-start gap-3 ${
                  myStatus.application.status === "PENDING"
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : myStatus.application.status === "REJECTED"
                    ? "bg-rose-50 border-rose-200 text-rose-900"
                    : "bg-emerald-50 border-emerald-200 text-emerald-900"
                }`}
              >
                {myStatus.application.status === "PENDING" ? (
                  <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                ) : myStatus.application.status === "REJECTED" ? (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div className="text-xs space-y-1">
                  <div className="font-black">
                    {myStatus.application.status === "PENDING"
                      ? justSubmitted
                        ? "আপনার আবেদন সফলভাবে জমা হয়েছে — অ্যাডমিন যাচাই করছে!"
                        : "আপনার আবেদনটি পর্যালোচনার অপেক্ষায় রয়েছে (Pending)"
                      : myStatus.application.status === "REJECTED"
                      ? "পূর্বের আবেদনটি প্রত্যাখ্যাত হয়েছে — তথ্য আপডেট করে পুনরায় জমা দিতে পারেন"
                      : "আপনার আবেদন অনুমোদিত হয়েছে!"}
                  </div>
                  <p className="text-[11px] opacity-90">
                    ধরন: <strong>{myStatus.application.applicant_type}</strong> • জমা দেওয়ার সময়: {myStatus.application.created_at}
                  </p>
                  {myStatus.application.admin_notes && (
                    <p className="text-[11px] font-semibold">
                      অ্যাডমিন নোট: {myStatus.application.admin_notes}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                {myStatus?.application?.status === "PENDING"
                  ? "আবেদনের তথ্য আপডেট করুন (ঐচ্ছিক)"
                  : "শিক্ষক / লেখক / পার্টনার আবেদন ফর্ম"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                নিচের তথ্যগুলো পূরণ করে জমা দিলে আমাদের অ্যাডমিন টিম যাচাই করে আপনার পার্টনার অ্যাকাউন্ট সক্রিয় করবে
              </p>
            </div>

            {feedback && (
              <div
                className={`p-3.5 rounded-xl text-xs font-semibold border ${
                  feedback.type === "error"
                    ? "bg-rose-50 text-rose-700 border-rose-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}
              >
                {feedback.msg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Role Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  আপনি কোন ভূমিকায় যুক্ত হতে চান?
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      { id: "TEACHER", label: "শিক্ষক / ইনস্ট্রাক্টর", icon: GraduationCap },
                      { id: "AUTHOR", label: "লেখক / প্রকাশক", icon: PenTool },
                      { id: "INSTITUTION", label: "শিক্ষা প্রতিষ্ঠান", icon: Building2 },
                      { id: "YOUTUBER", label: "কনটেন্ট ক্রিয়েটর", icon: Award },
                    ] as const
                  ).map((opt) => {
                    const IconComp = opt.icon;
                    const active = applicantType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setApplicantType(opt.id)}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                          active
                            ? "border-[#0b836c] bg-emerald-50 text-[#075E59] ring-2 ring-[#0b836c]/20 font-bold"
                            : "border-slate-200 hover:border-slate-300 text-slate-700 font-semibold"
                        }`}
                      >
                        <IconComp className="w-4 h-4 shrink-0" />
                        <span className="text-xs">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">পূর্ণ নাম *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="আপনার নাম"
                    className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মোবাইল নম্বর</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ইমেইল</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {applicantType === "AUTHOR"
                      ? "লেখক নাম / প্রকাশনী (ঐচ্ছিক)"
                      : "প্রতিষ্ঠান / কোচিং / চ্যানেলের নাম"}
                  </label>
                  <input
                    type="text"
                    value={orgOrPen}
                    onChange={(e) => setOrgOrPen(e.target.value)}
                    placeholder={
                      applicantType === "AUTHOR"
                        ? "যেমন: আদর্শ প্রকাশনী বা কলম-নাম"
                        : "যেমন: ঢাকা কলেজ / ফিজিক্স ক্লাসরুম"
                    }
                    className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {applicantType === "AUTHOR"
                      ? "বইয়ের ধরন / ক্যাটাগরি"
                      : "পড়ানোর বিষয় ও শ্রেণি"}
                  </label>
                  <input
                    type="text"
                    value={expertiseOrGenre}
                    onChange={(e) => setExpertiseOrGenre(e.target.value)}
                    placeholder={
                      applicantType === "AUTHOR"
                        ? "যেমন: HSC বিজ্ঞান / মেডিকেল / সাহিত্য"
                        : "যেমন: উচ্চতর গণিত (HSC ও ভর্তি)"
                    }
                    className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {applicantType === "AUTHOR"
                    ? "প্রকাশিত বা প্রস্তাবিত বইয়ের বিবরণ ও আপনার পরিচিতি"
                    : "পাঠদানের অভিজ্ঞতা ও সংক্ষিপ্ত বিবরণ"}
                </label>
                <textarea
                  rows={3}
                  value={bioOrProposal}
                  onChange={(e) => setBioOrProposal(e.target.value)}
                  placeholder="আপনার অভিজ্ঞতা, প্রকাশিত বই বা শিক্ষার্থীদের নেটওয়ার্ক সম্পর্কে সংক্ষেপে লিখুন..."
                  className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    পোর্টফোলিও / ইউটিউব / ফেসবুক লিংক
                  </label>
                  <input
                    type="url"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    পেআউট মাধ্যম
                  </label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 bg-white"
                  >
                    <option value="BKASH">বিকাশ (bKash)</option>
                    <option value="NAGAD">নগদ (Nagad)</option>
                    <option value="BANK">ব্যাংক ট্রান্সফার</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    পেআউট অ্যাকাউন্ট / নম্বর (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={payoutAccount}
                    onChange={(e) => setPayoutAccount(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2.5 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <Link
                  href="/ebooks"
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  ই-বুক স্টোরে ফিরুন
                </Link>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <BookOpen className="w-4 h-4" />
                  )}
                  <span>
                    {submitting
                      ? "জমা হচ্ছে..."
                      : myStatus?.application?.status === "PENDING"
                      ? "আবেদন আপডেট করুন"
                      : "আবেদন জমা দিন"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
