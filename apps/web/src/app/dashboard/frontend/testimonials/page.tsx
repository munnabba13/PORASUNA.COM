"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  MessageSquareQuote,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useCmsSetting } from "@/hooks/useCmsSetting";
import { notifyPlatformSettingsUpdated } from "@/lib/platform-settings-context";
import {
  AVATAR_COLOR_OPTIONS,
  DEFAULT_TESTIMONIALS_CONFIG,
  StudentTestimonialItem,
  TestimonialAvatarColor,
  TestimonialStatus,
  TestimonialThemeStyle,
  TestimonialsCmsConfig,
  getAvatarBadgeClass,
  getTestimonialInitials,
} from "@/lib/testimonials-cms";
import {
  CmsConfirmModal,
  CmsHistoryPanel,
  CmsLoadingSkeleton,
  CmsStickySaveBar,
  CmsToastBanner,
  CmsViewportPreview,
} from "@/components/dashboard/CmsSettingUi";

interface TestimonialCounts {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  active: number;
  inactive: number;
}

interface TestimonialFormState {
  id?: string;
  student_name: string;
  student_name_en: string;
  role_label: string;
  role_label_en: string;
  quote: string;
  quote_en: string;
  rating: number;
  avatar_color: TestimonialAvatarColor;
  status: TestimonialStatus;
  is_active: boolean;
  is_featured: boolean;
  display_order: number;
  rejection_reason: string;
}

const EMPTY_FORM: TestimonialFormState = {
  student_name: "",
  student_name_en: "",
  role_label: "",
  role_label_en: "",
  quote: "",
  quote_en: "",
  rating: 5,
  avatar_color: "emerald",
  status: "APPROVED",
  is_active: true,
  is_featured: false,
  display_order: 0,
  rejection_reason: "",
};

const THEME_OPTIONS: { id: TestimonialThemeStyle; name: string; desc: string }[] = [
  {
    id: "cards",
    name: "ক্লিন হোয়াইট কার্ডস (Default)",
    desc: "সফট হোয়াইট কার্ড, বর্ডার ও স্টার রেটিং সহ প্রচলিত গ্রিড লেআউট",
  },
  {
    id: "spotlight",
    name: "এমারেল্ড স্পটলাইট",
    desc: "হালকা সবুজাভ গ্রেডিয়েন্ট ব্যাকগ্রাউন্ড ও ফিচার্ড হাইলাইট রিং",
  },
  {
    id: "dark",
    name: "কসমিক ডার্ক প্রিমিয়াম",
    desc: "গাঢ় স্লেট ব্যাকগ্রাউন্ডে গ্লোয়িং গ্লাস কার্ড — হাই কন্ট্রাস্ট প্রিমিয়াম লুক",
  },
];

export default function TestimonialsManagementPage() {
  const {
    data: config,
    setData: setConfig,
    loading,
    saving,
    isDirty,
    historyLogs,
    toast,
    showToast,
    clearToast,
    confirmModal,
    setConfirmModal,
    loadData,
    saveData,
    restoreSnapshot,
    resetToDefaults,
  } = useCmsSetting<TestimonialsCmsConfig>({
    settingId: "frontend_testimonials",
    defaultValue: DEFAULT_TESTIMONIALS_CONFIG,
    description: "পাঠকদের প্রতিক্রিয়া (Student Testimonials) সেকশন ও মডারেশন নীতি",
    normalizeLoaded: (raw, def) => ({
      ...def,
      ...(raw && typeof raw === "object" ? raw : {}),
      enabled: typeof raw?.enabled === "boolean" ? raw.enabled : def.enabled,
      allow_student_submissions:
        typeof raw?.allow_student_submissions === "boolean"
          ? raw.allow_student_submissions
          : def.allow_student_submissions,
      auto_approve:
        typeof raw?.auto_approve === "boolean" ? raw.auto_approve : def.auto_approve,
      require_purchase:
        typeof raw?.require_purchase === "boolean"
          ? raw.require_purchase
          : def.require_purchase,
      theme_style: raw?.theme_style || def.theme_style,
      max_homepage_items: Number(raw?.max_homepage_items) || def.max_homepage_items,
    }),
    validateBeforeSave: (val) => {
      if (!val.title?.trim()) {
        return "প্রতিক্রিয়া সেকশনের মূল শিরোনাম (বাংলা) লিখুন।";
      }
      if (!val.max_homepage_items || val.max_homepage_items < 1 || val.max_homepage_items > 12) {
        return "হোমপেজে প্রদর্শিত কার্ড সংখ্যা ১ থেকে ১২-এর মধ্যে হতে হবে।";
      }
      return null;
    },
  });

  const [previewLang, setPreviewLang] = useState<"bn" | "en">("bn");
  const [items, setItems] = useState<StudentTestimonialItem[]>([]);
  const [counts, setCounts] = useState<TestimonialCounts>({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    active: 0,
    inactive: 0,
  });
  const [listLoading, setListLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<"ALL" | TestimonialStatus>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add / Edit Modal
  const [formModalOpen, setFormModalOpen] = useState<boolean>(false);
  const [formState, setFormState] = useState<TestimonialFormState>(EMPTY_FORM);
  const [formSaving, setFormSaving] = useState<boolean>(false);

  // Reject Modal
  const [rejectTarget, setRejectTarget] = useState<StudentTestimonialItem | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("");

  const fetchTestimonials = useCallback(async () => {
    setListLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("status", statusFilter);
      params.set("page_size", "100");
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      const res: any = await apiClient.get(`/admin/testimonials?${params.toString()}`, {
        cache: "no-store",
      });
      if (res?.success && res.data) {
        setItems(Array.isArray(res.data.items) ? res.data.items : []);
        if (res.data.counts) {
          setCounts(res.data.counts);
        }
      }
    } catch (err: any) {
      showToast(err?.message || "প্রতিক্রিয়া তালিকা লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setListLoading(false);
    }
  }, [searchQuery, showToast, statusFilter]);

  useEffect(() => {
    fetchTestimonials();
  }, [fetchTestimonials]);

  const approvedActivePreview = useMemo(() => {
    return items
      .filter((it) => it.status === "APPROVED" && it.is_active !== false)
      .slice(0, config.max_homepage_items || 6);
  }, [config.max_homepage_items, items]);

  const handleQuickSectionToggle = async () => {
    const nextVal = { ...config, enabled: !config.enabled };
    setConfig(nextVal);
    await saveData(nextVal);
  };

  const handleModerate = async (
    item: StudentTestimonialItem,
    action: "APPROVE" | "REJECT" | "PENDING" | "TOGGLE_ACTIVE" | "TOGGLE_FEATURED",
    reason = ""
  ) => {
    setBusyId(item.id);
    try {
      const res: any = await apiClient.post(`/admin/testimonials/${item.id}/moderate`, {
        action,
        rejection_reason: reason,
      });
      if (res?.success) {
        showToast(res.data?.message || "আপডেট সম্পন্ন হয়েছে।", "success");
        notifyPlatformSettingsUpdated();
        await fetchTestimonials();
      } else {
        showToast(res?.error?.message || "অপারেশন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "সার্ভার ত্রুটি হয়েছে।", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = (item: StudentTestimonialItem) => {
    setConfirmModal({
      title: "প্রতিক্রিয়াটি স্থায়ীভাবে মুছে ফেলবেন?",
      message: `“${item.student_name}”-এর প্রতিক্রিয়াটি ডাটাবেজ থেকে সম্পূর্ণ মুছে যাবে। আপনি চাইলে ডিলিট না করে শুধু ‘হাইড’ করেও রাখতে পারেন।`,
      confirmLabel: "স্থায়ীভাবে মুছুন",
      onConfirm: async () => {
        const res: any = await apiClient.delete(`/admin/testimonials/${item.id}`);
        if (!res?.success) {
          throw new Error(res?.error?.message || "মুছে ফেলা যায়নি।");
        }
        showToast("প্রতিক্রিয়াটি মুছে ফেলা হয়েছে।", "success");
        notifyPlatformSettingsUpdated();
        await fetchTestimonials();
      },
    });
  };

  const handleMove = async (idx: number, dir: "up" | "down") => {
    const targetIdx = dir === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const reordered = [...items];
    [reordered[idx], reordered[targetIdx]] = [reordered[targetIdx], reordered[idx]];
    setItems(reordered);
    try {
      await apiClient.post("/admin/testimonials/reorder", {
        ordered_ids: reordered.map((it) => it.id),
      });
      showToast("প্রদর্শনের ক্রম সংরক্ষণ করা হয়েছে।", "success");
      notifyPlatformSettingsUpdated();
    } catch (err: any) {
      showToast(err?.message || "ক্রম সংরক্ষণ ব্যর্থ হয়েছে।", "error");
      await fetchTestimonials();
    }
  };

  const openCreateModal = () => {
    setFormState({
      ...EMPTY_FORM,
      display_order: items.length + 1,
    });
    setFormModalOpen(true);
  };

  const openEditModal = (item: StudentTestimonialItem) => {
    setFormState({
      id: item.id,
      student_name: item.student_name || "",
      student_name_en: item.student_name_en || "",
      role_label: item.role_label || "",
      role_label_en: item.role_label_en || "",
      quote: item.quote || "",
      quote_en: item.quote_en || "",
      rating: item.rating || 5,
      avatar_color: item.avatar_color || "emerald",
      status: item.status || "APPROVED",
      is_active: item.is_active !== false,
      is_featured: Boolean(item.is_featured),
      display_order: item.display_order ?? 0,
      rejection_reason: item.rejection_reason || "",
    });
    setFormModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.student_name.trim()) {
      showToast("শিক্ষার্থীর নাম লিখুন।", "error");
      return;
    }
    if (!formState.quote.trim()) {
      showToast("প্রতিক্রিয়ার টেক্সট লিখুন।", "error");
      return;
    }

    setFormSaving(true);
    try {
      const payload = {
        student_name: formState.student_name.trim(),
        student_name_en: formState.student_name_en.trim(),
        role_label: formState.role_label.trim(),
        role_label_en: formState.role_label_en.trim(),
        quote: formState.quote.trim(),
        quote_en: formState.quote_en.trim(),
        rating: formState.rating,
        avatar_color: formState.avatar_color,
        status: formState.status,
        is_active: formState.is_active,
        is_featured: formState.is_featured,
        display_order: Number(formState.display_order) || 0,
        rejection_reason: formState.rejection_reason.trim(),
      };
      const res: any = formState.id
        ? await apiClient.patch(`/admin/testimonials/${formState.id}`, payload)
        : await apiClient.post("/admin/testimonials", payload);

      if (res?.success) {
        showToast(res.data?.message || "প্রতিক্রিয়া সংরক্ষণ করা হয়েছে।", "success");
        setFormModalOpen(false);
        notifyPlatformSettingsUpdated();
        await fetchTestimonials();
      } else {
        showToast(res?.error?.message || "সংরক্ষণ ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "সার্ভার এরর হয়েছে।", "error");
    } finally {
      setFormSaving(false);
    }
  };

  const submitRejectModal = async () => {
    if (!rejectTarget) return;
    await handleModerate(rejectTarget, "REJECT", rejectReason.trim());
    setRejectTarget(null);
    setRejectReason("");
  };

  const previewTag = previewLang === "en" ? config.tag_en || config.tag : config.tag;
  const previewTitle = previewLang === "en" ? config.title_en || config.title : config.title;
  const previewSubtitle =
    previewLang === "en" ? config.subtitle_en || config.subtitle : config.subtitle;

  return (
    <div className="space-y-6 pb-20 lg:pb-6">
      <CmsToastBanner toast={toast} onClose={clearToast} offsetBottom={isDirty} />
      <CmsConfirmModal modal={confirmModal} onClose={() => setConfirmModal(null)} />

      {/* Header & Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-slate-800 transition">
              ড্যাশবোর্ড
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <Link href="/dashboard/frontend" className="hover:text-slate-800 transition">
              ফ্রন্টএন্ড ডায়নামাইজেশন
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="font-bold text-emerald-600">পাঠকদের প্রতিক্রিয়া</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-100 text-teal-700 shrink-0">
              <MessageSquareQuote className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                  পাঠকদের প্রতিক্রিয়া ও রিভিউ মডারেশন
                </h1>
                {counts.pending > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                    {counts.pending}টি অনুমোদনের অপেক্ষায়
                  </span>
                )}
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                    অসংরক্ষিত সেকশন সেটিংস
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                হোমপেজের রিভিউ সেকশন চালু/বন্ধ, শিক্ষার্থী সাবমিশন পলিসি এবং প্রতিটি রিভিউ অনুমোদন বা মডিফাই করুন
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetToDefaults}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ডিফল্ট</span>
          </button>
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>হোমপেজে দেখুন</span>
          </Link>
          <button
            type="button"
            onClick={() => saveData()}
            disabled={saving || loading}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "সংরক্ষণ হচ্ছে..." : "সেকশন সেটিংস সংরক্ষণ"}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <CmsLoadingSkeleton />
      ) : (
        <>
          {/* SECTION 1: Live Homepage Preview */}
          <CmsViewportPreview
            title="লাইভ প্রিভিউ (হোমপেজ প্রতিক্রিয়া সেকশন)"
            subtitle={`অবস্থা: ${config.enabled ? "চালু" : "বন্ধ"} | থিম: ${config.theme_style} | প্রদর্শিত: ${approvedActivePreview.length}টি`}
            storefrontSurface={config.theme_style === "dark" ? "dark" : "light"}
            rightExtra={
              <div className="flex items-center bg-slate-100 rounded-full p-0.5 text-[10px] font-bold border border-slate-200">
                <button
                  type="button"
                  onClick={() => setPreviewLang("bn")}
                  className={`px-2 py-0.5 rounded-full cursor-pointer ${
                    previewLang === "bn" ? "bg-[#0b836c] text-white" : "text-slate-600"
                  }`}
                >
                  বাংলা
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLang("en")}
                  className={`px-2 py-0.5 rounded-full cursor-pointer ${
                    previewLang === "en" ? "bg-[#0b836c] text-white" : "text-slate-600"
                  }`}
                >
                  EN
                </button>
              </div>
            }
          >
            {config.enabled ? (
              <div
                className={`p-6 rounded-2xl transition-all ${
                  config.theme_style === "dark"
                    ? "bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950 text-white"
                    : config.theme_style === "spotlight"
                    ? "bg-gradient-to-b from-emerald-50/70 via-white to-teal-50/50 border border-emerald-100"
                    : "bg-slate-50/60"
                }`}
              >
                <div className="text-center max-w-2xl mx-auto mb-6">
                  {previewTag && (
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider block mb-1 ${
                        config.theme_style === "dark" ? "text-emerald-400" : "text-[#0b836c]"
                      }`}
                    >
                      {previewTag}
                    </span>
                  )}
                  <h3
                    className={`text-lg sm:text-2xl font-extrabold ${
                      config.theme_style === "dark" ? "text-white" : "text-slate-900"
                    }`}
                  >
                    {previewTitle}
                  </h3>
                  {previewSubtitle && (
                    <p
                      className={`text-xs mt-1 ${
                        config.theme_style === "dark" ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
                      {previewSubtitle}
                    </p>
                  )}
                </div>

                {approvedActivePreview.length === 0 ? (
                  <div className="py-6 px-4 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                    এখনো কোনো অনুমোদিত ও সক্রিয় প্রতিক্রিয়া নেই। নিচের তালিকা থেকে অনুমোদন করুন বা নতুন যোগ করুন।
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {approvedActivePreview.slice(0, 3).map((item) => {
                      const dispName =
                        previewLang === "en"
                          ? item.student_name_en?.trim() || item.student_name
                          : item.student_name;
                      const dispRole =
                        previewLang === "en"
                          ? item.role_label_en?.trim() || item.role_label
                          : item.role_label;
                      const dispQuote =
                        previewLang === "en"
                          ? item.quote_en?.trim() || item.quote
                          : item.quote;
                      return (
                        <div
                          key={item.id}
                          className={`p-5 rounded-2xl flex flex-col justify-between ${
                            config.theme_style === "dark"
                              ? "bg-white/5 border border-white/10 text-slate-200"
                              : config.theme_style === "spotlight" && item.is_featured
                              ? "bg-white border-2 border-emerald-300 shadow-md"
                              : "bg-white border border-slate-200 shadow-xs"
                          }`}
                        >
                          <div className="space-y-2.5">
                            <div className="flex text-amber-400">
                              {[...Array(5)].map((_, idx) => (
                                <Star
                                  key={idx}
                                  className={`h-3.5 w-3.5 ${
                                    idx < item.rating ? "fill-amber-400 text-amber-400" : "text-slate-300"
                                  }`}
                                />
                              ))}
                            </div>
                            <p
                              className={`text-xs italic leading-relaxed line-clamp-4 ${
                                config.theme_style === "dark" ? "text-slate-300" : "text-slate-600"
                              }`}
                            >
                              “{dispQuote}”
                            </p>
                          </div>
                          <div
                            className={`mt-4 pt-3 border-t flex items-center gap-2.5 ${
                              config.theme_style === "dark" ? "border-white/10" : "border-slate-100"
                            }`}
                          >
                            <div
                              className={`h-8 w-8 rounded-full font-bold flex items-center justify-center text-[11px] shrink-0 ${getAvatarBadgeClass(
                                item.avatar_color
                              )}`}
                            >
                              {getTestimonialInitials(dispName, previewLang)}
                            </div>
                            <div className="min-w-0">
                              <h4
                                className={`text-xs font-bold truncate ${
                                  config.theme_style === "dark" ? "text-white" : "text-slate-900"
                                }`}
                              >
                                {dispName}
                              </h4>
                              {dispRole && (
                                <p
                                  className={`text-[10px] truncate ${
                                    config.theme_style === "dark" ? "text-slate-400" : "text-slate-500"
                                  }`}
                                >
                                  {dispRole}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-6 px-4 rounded-xl bg-slate-100 border border-dashed border-slate-300 text-slate-600 text-xs text-center font-semibold">
                (পাঠকদের প্রতিক্রিয়া সেকশন বর্তমানে বন্ধ রয়েছে — হোমপেজে এই সেকশনটি দেখানো হবে না)
              </div>
            )}
          </CmsViewportPreview>

          {/* SECTION 2: Master Toggle, Submission Rules & Bilingual Headings */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="font-black text-sm text-slate-900">
                  হোমপেজে প্রতিক্রিয়া সেকশন চালু / বন্ধ করুন
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  বন্ধ করলে হোমপেজ থেকে পুরো “পাঠকদের প্রতিক্রিয়া” অংশটি হাইড হয়ে যাবে
                </p>
              </div>
              <button
                type="button"
                onClick={handleQuickSectionToggle}
                disabled={saving}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  config.enabled
                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                    : "bg-rose-100 text-rose-800 border border-rose-300"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    config.enabled ? "bg-emerald-500" : "bg-rose-500"
                  }`}
                />
                <span>{config.enabled ? "চালু আছে (Active) — বন্ধ করুন" : "বন্ধ আছে (Off) — চালু করুন"}</span>
              </button>
            </div>

            {/* Moderation & Student Submission Policy */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>শিক্ষার্থী রিভিউ সাবমিশন</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    লগইন করা শিক্ষার্থীরা হোমপেজ থেকে নিজের মতামত জমা দিতে পারবে
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((p) => ({
                      ...p,
                      allow_student_submissions: !p.allow_student_submissions,
                    }))
                  }
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 cursor-pointer ${
                    config.allow_student_submissions
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {config.allow_student_submissions ? "চালু" : "বন্ধ"}
                </button>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                    <span>অ্যাডমিন অনুমোদন (Moderation)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    {config.auto_approve
                      ? "সাবমিট করলেই সাথে সাথে প্রকাশ পাবে (Auto)"
                      : "অ্যাডমিন অ্যাপ্রুভ করার পর হোমপেজে দেখাবে"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, auto_approve: !p.auto_approve }))}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 cursor-pointer ${
                    !config.auto_approve
                      ? "bg-blue-600 text-white"
                      : "bg-amber-100 text-amber-800 border border-amber-300"
                  }`}
                >
                  {config.auto_approve ? "Auto-Approve" : "Manual Review"}
                </button>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-purple-600" />
                    <span>শুধু ভেরিফায়েড ক্রেতা</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    চালু থাকলে কেবল অন্তত ১টি বই কেনা শিক্ষার্থীরাই রিভিউ দিতে পারবে
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, require_purchase: !p.require_purchase }))}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 cursor-pointer ${
                    config.require_purchase
                      ? "bg-purple-600 text-white"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {config.require_purchase ? "বাধ্যতামূলক" : "সবার জন্য"}
                </button>
              </div>
            </div>

            {/* Bilingual Titles & Limit */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ছোট ট্যাগ (বাংলা)</label>
                <input
                  type="text"
                  value={config.tag}
                  onChange={(e) => setConfig((p) => ({ ...p, tag: e.target.value }))}
                  placeholder="পাঠকদের প্রতিক্রিয়া"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tag (EN Mode)</label>
                <input
                  type="text"
                  value={config.tag_en}
                  onChange={(e) => setConfig((p) => ({ ...p, tag_en: e.target.value }))}
                  placeholder="Reader Reviews"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  হোমপেজে সর্বোচ্চ কয়টি দেখাবে? (১-১২)
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={config.max_homepage_items}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      max_homepage_items: Math.max(1, Math.min(12, Number(e.target.value) || 6)),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  মূল শিরোনাম (বাংলা) *
                </label>
                <input
                  type="text"
                  value={config.title}
                  onChange={(e) => setConfig((p) => ({ ...p, title: e.target.value }))}
                  placeholder="শিক্ষার্থীরা পড়াশুনা.com নিয়ে কী বলছে?"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Main Title (EN Mode)
                </label>
                <input
                  type="text"
                  value={config.title_en}
                  onChange={(e) => setConfig((p) => ({ ...p, title_en: e.target.value }))}
                  placeholder="What Students Are Saying About Porasuna.com"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  সাব-শিরোনাম (বাংলা)
                </label>
                <input
                  type="text"
                  value={config.subtitle}
                  onChange={(e) => setConfig((p) => ({ ...p, subtitle: e.target.value }))}
                  placeholder="সারা দেশের হাজারো শিক্ষার্থীর বাস্তব অভিজ্ঞতা"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Theme Style */}
            <div className="pt-3 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-700 mb-2">
                সেকশন ভিজ্যুয়াল থিম
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {THEME_OPTIONS.map((theme) => {
                  const selected = config.theme_style === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setConfig((p) => ({ ...p, theme_style: theme.id }))}
                      className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                        selected
                          ? "border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-xs text-slate-900">{theme.name}</span>
                        <span
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            selected ? "border-emerald-600 bg-emerald-600" : "border-slate-300"
                          }`}
                        >
                          {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">{theme.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* SECTION 3: Database Reviews & Moderation Queue */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="font-black text-sm text-slate-900">
                  শিক্ষার্থী ও পাঠকদের প্রতিক্রিয়া তালিকা ({counts.total}টি)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  নতুন রিভিউ যোগ করুন, শিক্ষার্থীদের পাঠানো রিভিউ অনুমোদন/প্রত্যাখ্যান করুন বা যেকোনো কার্ড এডিট ও হাইড করুন
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateModal}
                className="self-start md:self-auto px-3.5 py-2 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold flex items-center gap-1.5 transition shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>নতুন প্রতিক্রিয়া যোগ করুন</span>
              </button>
            </div>

            {/* Filter Tabs & Search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "ALL", label: "সবগুলো", count: counts.total },
                    { id: "PENDING", label: "অপেক্ষমান", count: counts.pending },
                    { id: "APPROVED", label: "অনুমোদিত", count: counts.approved },
                    { id: "REJECTED", label: "প্রত্যাখ্যাত", count: counts.rejected },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                      statusFilter === tab.id
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        statusFilter === tab.id
                          ? "bg-white/20 text-white"
                          : tab.id === "PENDING" && tab.count > 0
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="নাম, মন্তব্য বা ইমেইল খুঁজুন..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Cards Grid / List */}
            {listLoading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                <span>প্রতিক্রিয়া তালিকা লোড হচ্ছে...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                এই ফিল্টারে কোনো প্রতিক্রিয়া পাওয়া যায়নি।
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {items.map((item, idx) => {
                  const isBusy = busyId === item.id;
                  const statusBadge =
                    item.status === "APPROVED"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : item.status === "PENDING"
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-rose-50 text-rose-700 border-rose-200";
                  const statusText =
                    item.status === "APPROVED"
                      ? "অনুমোদিত"
                      : item.status === "PENDING"
                      ? "অপেক্ষমান"
                      : "প্রত্যাখ্যাত";

                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-3 ${
                        item.is_active === false
                          ? "bg-slate-100/70 border-slate-200 opacity-75"
                          : "bg-slate-50/50 border-slate-200/90"
                      }`}
                    >
                      <div className="space-y-3">
                        {/* Top Meta Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-mono font-bold text-slate-400">
                              #{idx + 1}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge}`}
                            >
                              {statusText}
                            </span>
                            {item.is_active === false && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                                হাইড করা
                              </span>
                            )}
                            {item.is_featured && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700 border border-purple-200">
                                ফিচার্ড
                              </span>
                            )}
                            {item.is_student_submitted && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                শিক্ষার্থী সাবমিট
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {statusFilter === "ALL" && !searchQuery.trim() && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0 || isBusy}
                                  onClick={() => handleMove(idx, "up")}
                                  className="p-1 rounded hover:bg-white text-slate-500 disabled:opacity-25 cursor-pointer"
                                  title="আগে নিন"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === items.length - 1 || isBusy}
                                  onClick={() => handleMove(idx, "down")}
                                  className="p-1 rounded hover:bg-white text-slate-500 disabled:opacity-25 cursor-pointer"
                                  title="পরে নিন"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openEditModal(item)}
                              className="p-1 rounded hover:bg-white text-slate-600 hover:text-emerald-700 cursor-pointer"
                              title="এডিট / মডিফাই করুন"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(item)}
                              className="p-1 rounded hover:bg-white text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="মুছে ফেলুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Author & Rating */}
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`h-9 w-9 rounded-full font-bold flex items-center justify-center text-xs shrink-0 ${getAvatarBadgeClass(
                                item.avatar_color
                              )}`}
                            >
                              {getTestimonialInitials(item.student_name, "bn")}
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-slate-900 truncate">
                                {item.student_name}
                                {item.student_name_en ? (
                                  <span className="text-slate-400 font-normal ml-1">
                                    ({item.student_name_en})
                                  </span>
                                ) : null}
                              </h4>
                              <p className="text-[11px] text-slate-500 truncate">
                                {item.role_label || "শিক্ষার্থী"}
                                {item.user_identifier ? ` • ${item.user_identifier}` : ""}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 text-amber-400 shrink-0">
                            {[...Array(5)].map((_, sIdx) => (
                              <Star
                                key={sIdx}
                                className={`w-3.5 h-3.5 ${
                                  sIdx < item.rating ? "fill-amber-400 text-amber-400" : "text-slate-300"
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        {/* Quote */}
                        <div className="bg-white rounded-xl p-3 border border-slate-200/80 space-y-1.5">
                          <p className="text-xs text-slate-700 leading-relaxed italic">
                            “{item.quote}”
                          </p>
                          {item.quote_en && (
                            <p className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-100 pt-1.5">
                              EN: “{item.quote_en}”
                            </p>
                          )}
                        </div>

                        {item.status === "REJECTED" && item.rejection_reason && (
                          <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                            প্রত্যাখ্যানের কারণ: {item.rejection_reason}
                          </div>
                        )}
                      </div>

                      {/* Bottom Action Controls */}
                      <div className="pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{item.created_at}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.status !== "APPROVED" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleModerate(item, "APPROVE")}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" />
                              <span>অনুমোদন</span>
                            </button>
                          )}

                          {item.status !== "REJECTED" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectTarget(item);
                                setRejectReason(item.rejection_reason || "");
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>প্রত্যাখ্যান</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleModerate(item, "TOGGLE_ACTIVE")}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border cursor-pointer disabled:opacity-50 ${
                              item.is_active !== false
                                ? "bg-white hover:bg-slate-100 text-slate-700 border-slate-200"
                                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                            }`}
                          >
                            {item.is_active !== false ? (
                              <>
                                <EyeOff className="w-3 h-3" />
                                <span>হাইড</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3 h-3" />
                                <span>শো করুন</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleModerate(item, "TOGGLE_FEATURED")}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                              item.is_featured
                                ? "bg-purple-100 text-purple-800 border-purple-300"
                                : "bg-white hover:bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                            title="ফিচার্ড টগল"
                          >
                            ★
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <CmsHistoryPanel logs={historyLogs} onRestore={restoreSnapshot} />
        </>
      )}

      <CmsStickySaveBar
        isDirty={isDirty}
        saving={saving}
        onDiscard={loadData}
        onSave={() => saveData()}
      />

      {/* Add / Edit Testimonial Modal */}
      {formModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => !formSaving && setFormModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                {formState.id ? "প্রতিক্রিয়া সম্পাদনা করুন" : "নতুন প্রতিক্রিয়া যোগ করুন"}
              </h3>
              <button
                type="button"
                disabled={formSaving}
                onClick={() => setFormModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    শিক্ষার্থীর নাম (বাংলা) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.student_name}
                    onChange={(e) => setFormState((p) => ({ ...p, student_name: e.target.value }))}
                    placeholder="তানভীর আহমেদ"
                    className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Student Name (EN)
                  </label>
                  <input
                    type="text"
                    value={formState.student_name_en}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, student_name_en: e.target.value }))
                    }
                    placeholder="Tanvir Ahmed"
                    className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    পরিচয় / প্রতিষ্ঠান (বাংলা)
                  </label>
                  <input
                    type="text"
                    value={formState.role_label}
                    onChange={(e) => setFormState((p) => ({ ...p, role_label: e.target.value }))}
                    placeholder="HSC ব্যাচ ২৬, ঢাকা কলেজ"
                    className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Role / Institution (EN)
                  </label>
                  <input
                    type="text"
                    value={formState.role_label_en}
                    onChange={(e) => setFormState((p) => ({ ...p, role_label_en: e.target.value }))}
                    placeholder="HSC Batch '26, Dhaka College"
                    className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  প্রতিক্রিয়া / রিভিউ (বাংলা) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={formState.quote}
                  onChange={(e) => setFormState((p) => ({ ...p, quote: e.target.value }))}
                  placeholder="শিক্ষার্থীর অভিজ্ঞতা লিখুন..."
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Quote / Review (EN Mode — ঐচ্ছিক)
                </label>
                <textarea
                  rows={2}
                  value={formState.quote_en}
                  onChange={(e) => setFormState((p) => ({ ...p, quote_en: e.target.value }))}
                  placeholder="English translation (optional)..."
                  className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">রেটিং (১-৫)</label>
                  <div className="flex items-center gap-1 py-1.5">
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        onClick={() => setFormState((p) => ({ ...p, rating: starVal }))}
                        className="p-1 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            starVal <= formState.rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-slate-300"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">অব্যাটার কালার</label>
                  <select
                    value={formState.avatar_color}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        avatar_color: e.target.value as TestimonialAvatarColor,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 bg-white"
                  >
                    {AVATAR_COLOR_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">স্ট্যাটাস</label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        status: e.target.value as TestimonialStatus,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 bg-white"
                  >
                    <option value="APPROVED">অনুমোদিত (Approved)</option>
                    <option value="PENDING">অপেক্ষমান (Pending)</option>
                    <option value="REJECTED">প্রত্যাখ্যাত (Rejected)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.is_active}
                    onChange={(e) => setFormState((p) => ({ ...p, is_active: e.target.checked }))}
                    className="accent-emerald-600"
                  />
                  <span>সক্রিয় (হোমপেজে দেখাবে)</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.is_featured}
                    onChange={(e) => setFormState((p) => ({ ...p, is_featured: e.target.checked }))}
                    className="accent-purple-600"
                  />
                  <span>ফিচার্ড (অগ্রাধিকার পাবে)</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={formSaving}
                  onClick={() => setFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {formSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{formSaving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setRejectTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-black text-slate-900">
              “{rejectTarget.student_name}”-এর প্রতিক্রিয়া প্রত্যাখ্যান করবেন?
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                প্রত্যাখ্যানের কারণ (ঐচ্ছিক — শিক্ষার্থী দেখতে পাবে)
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="যেমন: অপ্রাসঙ্গিক বা অসম্পূর্ণ তথ্য..."
                className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:border-rose-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={submitRejectModal}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                প্রত্যাখ্যান নিশ্চিত করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
