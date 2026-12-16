"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  MessageSquarePlus,
  Star,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/lib/language-context";
import { toBengaliNumerals } from "@/lib/utils";
import {
  AVATAR_COLOR_OPTIONS,
  DEFAULT_TESTIMONIALS_CONFIG,
  StudentTestimonialItem,
  TestimonialAvatarColor,
  TestimonialsCmsConfig,
  getAvatarBadgeClass,
  getTestimonialInitials,
} from "@/lib/testimonials-cms";

const FALLBACK_ITEMS: StudentTestimonialItem[] = [
  {
    id: "fallback-1",
    student_name: "তানভীর আহমেদ",
    student_name_en: "Tanvir Ahmed",
    role_label: "HSC ব্যাচ ২৬, ঢাকা কলেজ",
    role_label_en: "HSC Batch '26, Dhaka College",
    quote:
      "এইচএসসি পরীক্ষার সময় প্রচুর গাইড বই লাগে। পড়াশুনা.com-এ সাশ্রয়ী মূল্যে ডিজিটাল বই পেয়েছি। কোনো ওয়াটারমার্ক ছাড়া পড়ার অভিজ্ঞতা সত্যিই অনন্য!",
    quote_en:
      "During HSC exams we need so many guidebooks. On Porasuna.com I found affordable digital e-books with a clean watermark-free reading experience!",
    rating: 5,
    avatar_color: "emerald",
    is_featured: true,
  },
  {
    id: "fallback-2",
    student_name: "সাদিয়া আফরোজ",
    student_name_en: "Sadia Afroz",
    role_label: "মেডিকেল ভর্তি পরীক্ষার্থী",
    role_label_en: "Medical Admission Candidate",
    quote:
      "মোবাইল ও ল্যাপটপ — দুটি ডিভাইসে একই সাথে সিঙ্ক হয়ে কাজ করে। বাসে যেতে যেতে ফোনে পড়ি, বাসায় ফিরে ল্যাপটপেই ঠিক সেই পৃষ্ঠা থেকে পড়া শুরু করতে পারি।",
    quote_en:
      "Both mobile and laptop stay synced seamlessly. I read on my phone during my commute and continue right from the same page on my laptop at home.",
    rating: 5,
    avatar_color: "blue",
    is_featured: true,
  },
  {
    id: "fallback-3",
    student_name: "রাকিবুল হাসান",
    student_name_en: "Rakibul Hasan",
    role_label: "ঢাকা বিশ্ববিদ্যালয়",
    role_label_en: "University of Dhaka",
    quote:
      "বিকাশ দিয়ে কেনার সাথে সাথেই ১ সেকেন্ডে বই অ্যাক্টিভ হয়ে যায়। কোনো টেকনিক্যাল জটিলতা নেই। বাংলা সাহিত্যের সব দুর্লভ বই এখানে পেয়েছি।",
    quote_en:
      "Instant activation right after paying with bKash — zero technical hassle. I found rare Bangla literature editions all in one place.",
    rating: 5,
    avatar_color: "purple",
    is_featured: true,
  },
];

interface Props {
  cmsSetting?: Partial<TestimonialsCmsConfig> | null;
}

export function TestimonialsSection({ cmsSetting }: Props) {
  const { language, t } = useLanguage();
  const { user, isAuthenticated } = useAuth();

  const [remoteConfig, setRemoteConfig] = useState<TestimonialsCmsConfig | null>(null);
  const [items, setItems] = useState<StudentTestimonialItem[]>([]);
  const [loadedOnce, setLoadedOnce] = useState<boolean>(false);
  const [fetchFailed, setFetchFailed] = useState<boolean>(false);

  // Logged-in student's own submission state
  const [myTestimonial, setMyTestimonial] = useState<StudentTestimonialItem | null>(null);
  const [canSubmit, setCanSubmit] = useState<boolean>(true);
  const [eligibilityReason, setEligibilityReason] = useState<string>("");
  const [autoApproveMode, setAutoApproveMode] = useState<boolean>(false);

  // Submission Modal state
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [studentName, setStudentName] = useState<string>("");
  const [roleLabel, setRoleLabel] = useState<string>("");
  const [quote, setQuote] = useState<string>("");
  const [rating, setRating] = useState<number>(5);
  const [avatarColor, setAvatarColor] = useState<TestimonialAvatarColor>("emerald");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deletingMine, setDeletingMine] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ msg: string; type: "success" | "error" } | null>(
    null
  );

  const effectiveConfig: TestimonialsCmsConfig = {
    ...DEFAULT_TESTIMONIALS_CONFIG,
    ...(remoteConfig || {}),
    ...(cmsSetting || {}),
  };

  const loadPublicTestimonials = useCallback(async () => {
    try {
      const res: any = await apiClient.get("/public/testimonials", { cache: "no-store" });
      if (res?.success && res.data) {
        if (res.data.config) {
          setRemoteConfig({ ...DEFAULT_TESTIMONIALS_CONFIG, ...res.data.config });
        }
        setItems(Array.isArray(res.data.items) ? res.data.items : []);
        setFetchFailed(false);
      }
    } catch {
      setFetchFailed(true);
    } finally {
      setLoadedOnce(true);
    }
  }, []);

  const loadMyTestimonial = useCallback(async () => {
    if (!isAuthenticated) {
      setMyTestimonial(null);
      return;
    }
    try {
      const res: any = await apiClient.get("/testimonials/mine", { cache: "no-store" });
      if (res?.success && res.data) {
        setCanSubmit(Boolean(res.data.can_submit));
        setEligibilityReason(res.data.eligibility_reason || "");
        setAutoApproveMode(Boolean(res.data.auto_approve));
        setMyTestimonial(res.data.testimonial || null);
      }
    } catch {
      // Non-fatal if user session expired
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadPublicTestimonials();
  }, [loadPublicTestimonials, cmsSetting]);

  useEffect(() => {
    loadMyTestimonial();
  }, [loadMyTestimonial, cmsSetting]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onSettingsUpdated = () => {
      loadPublicTestimonials();
      loadMyTestimonial();
    };
    window.addEventListener("platform-settings-updated", onSettingsUpdated);
    return () => window.removeEventListener("platform-settings-updated", onSettingsUpdated);
  }, [loadMyTestimonial, loadPublicTestimonials]);

  const openReviewModal = () => {
    setFeedback(null);
    if (myTestimonial) {
      setStudentName(myTestimonial.student_name || "");
      setRoleLabel(myTestimonial.role_label || "");
      setQuote(myTestimonial.quote || "");
      setRating(myTestimonial.rating || 5);
      setAvatarColor(myTestimonial.avatar_color || "emerald");
    } else {
      const fullName =
        `${user?.first_name || ""} ${user?.last_name || ""}`.trim() || "";
      setStudentName(fullName);
      setRoleLabel("");
      setQuote("");
      setRating(5);
      setAvatarColor("emerald");
    }
    setModalOpen(true);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (quote.trim().length < 10) {
      setFeedback({
        msg:
          language === "en"
            ? "Please write at least 10 characters in your review."
            : "আপনার মতামত কমপক্ষে ১০ অক্ষরের মধ্যে লিখুন।",
        type: "error",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res: any = await apiClient.post("/testimonials/submit", {
        student_name: studentName.trim(),
        role_label: roleLabel.trim(),
        quote: quote.trim(),
        rating,
        avatar_color: avatarColor,
      });
      if (res?.success && res.data) {
        setMyTestimonial(res.data.testimonial || null);
        setFeedback({
          msg: res.data.message || "আপনার প্রতিক্রিয়া সফলভাবে জমা হয়েছে!",
          type: "success",
        });
        await loadPublicTestimonials();
        setTimeout(() => {
          setModalOpen(false);
        }, 900);
      } else {
        setFeedback({
          msg: res?.error?.message || "সাবমিট করা যায়নি।",
          type: "error",
        });
      }
    } catch (err: any) {
      setFeedback({
        msg: err?.message || "মতামত জমা দিতে সমস্যা হয়েছে।",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMine = async () => {
    setDeletingMine(true);
    try {
      const res: any = await apiClient.delete("/testimonials/mine");
      if (res?.success) {
        setMyTestimonial(null);
        await loadPublicTestimonials();
      }
    } catch {
      // ignore
    } finally {
      setDeletingMine(false);
    }
  };

  // Master visibility check from Admin CMS
  if (!effectiveConfig.enabled) {
    return null;
  }

  const displayItems =
    items.length > 0 ? items : !loadedOnce || fetchFailed ? FALLBACK_ITEMS : [];

  const isDark = effectiveConfig.theme_style === "dark";
  const isSpotlight = effectiveConfig.theme_style === "spotlight";

  const dispTag =
    language === "en"
      ? effectiveConfig.tag_en?.trim() || t("testimonials_tag")
      : effectiveConfig.tag?.trim() || t("testimonials_tag");
  const dispTitle =
    language === "en"
      ? effectiveConfig.title_en?.trim() || t("testimonials_title")
      : effectiveConfig.title?.trim() || t("testimonials_title");
  const dispSubtitle =
    language === "en" ? effectiveConfig.subtitle_en?.trim() : effectiveConfig.subtitle?.trim();

  const wrapperClass = isDark
    ? "bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950 text-white border-t border-slate-800"
    : isSpotlight
    ? "bg-gradient-to-b from-emerald-50/60 via-white to-teal-50/40"
    : "";

  return (
    <section id="testimonials" className={`py-14 sm:py-20 ${wrapperClass}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
          {dispTag && (
            <span
              className={`text-xs font-bold uppercase tracking-wider block mb-1 ${
                isDark ? "text-emerald-400" : "text-[#0b836c]"
              }`}
            >
              {dispTag}
            </span>
          )}
          <h2
            className={`text-2xl sm:text-3xl font-extrabold ${
              isDark ? "text-white" : "text-slate-900"
            }`}
          >
            {dispTitle}
          </h2>
          {dispSubtitle && (
            <p className={`text-xs sm:text-sm mt-2 ${isDark ? "text-slate-300" : "text-slate-500"}`}>
              {dispSubtitle}
            </p>
          )}
        </div>

        {displayItems.length > 0 && (
          <div
            className={`grid grid-cols-1 gap-6 ${
              displayItems.length === 1
                ? "md:grid-cols-1 max-w-md mx-auto"
                : displayItems.length === 2
                ? "md:grid-cols-2 max-w-4xl mx-auto"
                : "md:grid-cols-3"
            }`}
          >
            {displayItems.map((item) => {
              const name =
                language === "en"
                  ? item.student_name_en?.trim() || item.student_name
                  : item.student_name;
              const role =
                language === "en"
                  ? item.role_label_en?.trim() || item.role_label
                  : item.role_label;
              const body =
                language === "en" ? item.quote_en?.trim() || item.quote : item.quote;

              const cardClass = isDark
                ? "p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs flex flex-col justify-between"
                : isSpotlight && item.is_featured
                ? "p-6 rounded-2xl bg-white border-2 border-emerald-200 shadow-md flex flex-col justify-between"
                : "p-6 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between";

              return (
                <div key={item.id} className={cardClass}>
                  <div className="space-y-3">
                    <div className="flex text-amber-400">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`h-4 w-4 ${
                            i < (item.rating || 5)
                              ? "fill-amber-400 text-amber-400"
                              : isDark
                              ? "text-slate-600"
                              : "text-slate-200"
                          }`}
                        />
                      ))}
                    </div>
                    <p
                      className={`text-xs sm:text-sm italic leading-relaxed ${
                        isDark ? "text-slate-200" : "text-slate-600"
                      }`}
                    >
                      “{body}”
                    </p>
                  </div>
                  <div
                    className={`mt-6 pt-4 border-t flex items-center gap-3 ${
                      isDark ? "border-white/10" : "border-slate-100"
                    }`}
                  >
                    <div
                      className={`h-9 w-9 rounded-full font-bold flex items-center justify-center text-xs shrink-0 ${getAvatarBadgeClass(
                        item.avatar_color
                      )}`}
                    >
                      {getTestimonialInitials(name, language === "en" ? "en" : "bn")}
                    </div>
                    <div className="min-w-0">
                      <h4
                        className={`text-xs font-bold truncate ${
                          isDark ? "text-white" : "text-slate-900"
                        }`}
                      >
                        {name}
                      </h4>
                      {role && (
                        <p
                          className={`text-[11px] truncate ${
                            isDark ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          {role}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Logged-in Student Review Submission Bar */}
        {effectiveConfig.allow_student_submissions && (
          <div className="mt-10 flex flex-col items-center gap-3 text-center">
            {isAuthenticated ? (
              <>
                {myTestimonial && (
                  <div
                    className={`inline-flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs ${
                      isDark
                        ? "bg-white/5 border-white/15 text-slate-200"
                        : "bg-white border-slate-200 text-slate-700 shadow-2xs"
                    }`}
                  >
                    {myTestimonial.status === "APPROVED" ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {language === "en"
                          ? "Your review is published"
                          : "আপনার প্রতিক্রিয়া প্রকাশিত হয়েছে"}
                      </span>
                    ) : myTestimonial.status === "PENDING" ? (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                        <Clock className="w-3.5 h-3.5" />
                        {language === "en"
                          ? "Pending admin approval"
                          : "অ্যাডমিন অনুমোদনের অপেক্ষায়"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                        <XCircle className="w-3.5 h-3.5" />
                        {language === "en"
                          ? "Review declined"
                          : "প্রতিক্রিয়া প্রত্যাখ্যাত"}
                        {myTestimonial.rejection_reason
                          ? ` (${myTestimonial.rejection_reason})`
                          : ""}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={openReviewModal}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#0b836c] font-bold text-[11px] cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{language === "en" ? "Edit" : "এডিট"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingMine}
                      onClick={handleDeleteMine}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{language === "en" ? "Delete" : "মুছুন"}</span>
                    </button>
                  </div>
                )}

                {!myTestimonial && (
                  canSubmit ? (
                    <button
                      type="button"
                      onClick={openReviewModal}
                      className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold transition shadow-xs cursor-pointer ${
                        isDark
                          ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                          : "bg-[#0b836c] hover:bg-[#075E59] text-white"
                      }`}
                    >
                      <MessageSquarePlus className="w-4 h-4" />
                      <span>
                        {language === "en"
                          ? "Share Your Experience"
                          : "আপনার প্রতিক্রিয়া জানান"}
                      </span>
                    </button>
                  ) : eligibilityReason ? (
                    <p
                      className={`text-xs ${
                        isDark ? "text-slate-400" : "text-slate-500"
                      }`}
                    >
                      {eligibilityReason}
                    </p>
                  ) : null
                )}
              </>
            ) : (
              <Link
                href="/login?next=/"
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold border transition ${
                  isDark
                    ? "border-white/20 bg-white/10 hover:bg-white/15 text-white"
                    : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs"
                }`}
              >
                <MessageSquarePlus className="w-4 h-4 text-[#0b836c]" />
                <span>
                  {language === "en"
                    ? "Log in to share your review"
                    : "মতামত দিতে লগইন করুন"}
                </span>
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Student Review Submission Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => !submitting && setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  {language === "en"
                    ? "Share Your Reading Experience"
                    : "পড়াশুনা.com সম্পর্কে আপনার মতামত দিন"}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {autoApproveMode
                    ? language === "en"
                      ? "Your review will appear right away after submitting."
                      : "জমা দেওয়ার সাথে সাথেই আপনার প্রতিক্রিয়া হোমপেজে প্রকাশিত হবে।"
                    : language === "en"
                    ? "Your review will be published after admin approval."
                    : "অ্যাডমিন অনুমোদনের পর আপনার প্রতিক্রিয়া হোমপেজে দেখাবে।"}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  feedback.type === "error"
                    ? "bg-rose-50 text-rose-700 border-rose-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}
              >
                {feedback.msg}
              </div>
            )}

            <form onSubmit={handleSubmitReview} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === "en" ? "Your Rating" : "আপনার রেটিং"}
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      onClick={() => setRating(starVal)}
                      className="p-1 cursor-pointer hover:scale-110 transition-transform"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          starVal <= rating
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-300"
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-bold text-slate-500 ml-1">
                    ({language === "en" ? rating : toBengaliNumerals(rating)}/
                    {language === "en" ? "5" : "৫"})
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === "en" ? "Your Name *" : "আপনার নাম *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder={language === "en" ? "Your full name" : "আপনার পূর্ণ নাম"}
                    className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {language === "en"
                      ? "Class / Institution (Optional)"
                      : "শ্রেণি / প্রতিষ্ঠান (ঐচ্ছিক)"}
                  </label>
                  <input
                    type="text"
                    value={roleLabel}
                    onChange={(e) => setRoleLabel(e.target.value)}
                    placeholder={
                      language === "en"
                        ? "e.g., HSC Batch '26, Dhaka College"
                        : "যেমন: HSC ব্যাচ ২৬, ঢাকা কলেজ"
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {language === "en" ? "Avatar Color" : "প্রোফাইল ব্যাজ রঙ"}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {AVATAR_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setAvatarColor(c.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer ${
                        avatarColor === c.id
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700"
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${c.dotClass}`} />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    {language === "en" ? "Your Review *" : "আপনার মতামত *"}
                  </label>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {quote.trim().length}/600
                  </span>
                </div>
                <textarea
                  rows={4}
                  required
                  maxLength={600}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  placeholder={
                    language === "en"
                      ? "Share how Porasuna.com helped your studies..."
                      : "পড়াশুনা.com ব্যবহারের অভিজ্ঞতা শেয়ার করুন..."
                  }
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-[#0b836c] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  {language === "en" ? "Cancel" : "বাতিল"}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#0b836c] hover:bg-[#075E59] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {submitting
                      ? language === "en"
                        ? "Submitting..."
                        : "জমা হচ্ছে..."
                      : myTestimonial
                      ? language === "en"
                        ? "Update Review"
                        : "আপডেট করুন"
                      : language === "en"
                      ? "Submit Review"
                      : "প্রতিক্রিয়া জমা দিন"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
