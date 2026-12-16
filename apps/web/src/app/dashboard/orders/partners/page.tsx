"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  Plus,
  Search,
  Copy,
  Edit,
  Check,
  X,
  RefreshCw,
  ChevronRight,
  ExternalLink,
  Link2,
  MousePointerClick,
  ShoppingBag,
  Wallet,
  Clock,
  CheckCircle2,
  XCircle,
  GraduationCap,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import CommerceNavTabs from "@/components/dashboard/orders/CommerceNavTabs";
import { formatBDTAmount } from "@/components/dashboard/orders/types";

const PARTNER_TYPES = [
  { value: "TEACHER", label: "শিক্ষক / ইনস্ট্রাক্টর (Teacher)" },
  { value: "STUDENT", label: "শিক্ষার্থী / ইউজার (Student)" },
  { value: "AUTHOR", label: "লেখক (Author)" },
  { value: "YOUTUBER", label: "ইউটিউবার / ক্রিয়েটর (YouTuber)" },
  { value: "INSTITUTION", label: "শিক্ষা প্রতিষ্ঠান (Institution)" },
  { value: "AFFILIATE", label: "অ্যাফিলিয়েট মার্কেটার (Affiliate)" },
  { value: "ADMIN", label: "অ্যাডমিন (Admin)" },
  { value: "OTHER", label: "অন্যান্য (Other)" },
];

interface SuggestedUser {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  is_staff?: boolean;
}

const emptyPartnerForm = () => ({
  partner_code: "",
  display_name: "",
  partner_type: "TEACHER",
  user_id: "",
  user_identifier: "",
  clear_user: false,
  phone: "",
  email: "",
  organization_name: "",
  default_commission_type: "PERCENTAGE",
  default_commission_rate: "10",
  commission_on_link_without_coupon: true,
  payout_method: "BKASH",
  status: "ACTIVE",
  notes: "",
});

export default function AdminReferralPartnersPage() {
  const [partners, setPartners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [showModal, setShowModal] = useState(false);
  const [editingPartner, setEditingPartner] = useState<any | null>(null);
  const [formState, setFormState] = useState(emptyPartnerForm);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [userSuggestions, setUserSuggestions] = useState<SuggestedUser[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [activeSuggestField, setActiveSuggestField] = useState<"name" | "user" | null>(null);

  // Teacher / Author Partner Applications state
  const [activeViewTab, setActiveViewTab] = useState<"PARTNERS" | "APPLICATIONS">("PARTNERS");
  const [applications, setApplications] = useState<any[]>([]);
  const [appCounts, setAppCounts] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [appStatusFilter, setAppStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("PENDING");
  const [appsLoading, setAppsLoading] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<any | null>(null);
  const [reviewAction, setReviewAction] = useState<"APPROVE" | "REJECT">("APPROVE");
  const [reviewPartnerCode, setReviewPartnerCode] = useState("");
  const [reviewCommissionRate, setReviewCommissionRate] = useState("10");
  const [reviewCreateAuthor, setReviewCreateAuthor] = useState(true);
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewSaving, setReviewSaving] = useState(false);

  useEffect(() => {
    if (!showModal || !activeSuggestField) {
      setUserSuggestions([]);
      return;
    }
    const q = (
      activeSuggestField === "name" ? formState.display_name : formState.user_identifier
    ).trim();
    if (q.length < 2) {
      setUserSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const res = await apiClient.get<SuggestedUser[]>(
          `/admin/partners/user-suggestions?q=${encodeURIComponent(q)}`
        );
        if (!cancelled) {
          setUserSuggestions(Array.isArray(res?.data) ? res.data : []);
        }
      } catch {
        if (!cancelled) {
          setUserSuggestions([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingSuggestions(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showModal, activeSuggestField, formState.display_name, formState.user_identifier]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadPartners = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (searchQuery.trim()) q.set("search", searchQuery.trim());
      if (typeFilter !== "ALL") q.set("partner_type", typeFilter);
      if (statusFilter !== "ALL") q.set("status", statusFilter);
      const res: any = await apiClient.get(`/admin/partners${q.toString() ? `?${q.toString()}` : ""}`);
      if (res?.success && Array.isArray(res.data)) {
        setPartners(res.data);
      }
    } catch (err) {
      console.warn("Failed to load partners:", err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, typeFilter, statusFilter]);

  const loadApplications = useCallback(async () => {
    setAppsLoading(true);
    try {
      const q = new URLSearchParams();
      q.set("status", appStatusFilter);
      const res: any = await apiClient.get(`/admin/partner-applications?${q.toString()}`, {
        cache: "no-store",
      });
      if (res?.success && res.data) {
        setApplications(Array.isArray(res.data.items) ? res.data.items : []);
        if (res.data.counts) setAppCounts(res.data.counts);
      }
    } catch (err) {
      console.warn("Failed to load partner applications:", err);
    } finally {
      setAppsLoading(false);
    }
  }, [appStatusFilter]);

  useEffect(() => {
    loadPartners();
  }, [loadPartners]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const openReviewModal = (app: any, action: "APPROVE" | "REJECT") => {
    setReviewTarget(app);
    setReviewAction(action);
    const seed = (app.email?.split("@")[0] || app.full_name || "partner")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 18);
    setReviewPartnerCode(seed || "partner");
    setReviewCommissionRate("10");
    setReviewCreateAuthor(app.applicant_type === "AUTHOR");
    setReviewNotes("");
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewSaving(true);
    try {
      const res: any = await apiClient.post(
        `/admin/partner-applications/${reviewTarget.id}/review`,
        {
          action: reviewAction,
          partner_code: reviewPartnerCode.trim() || undefined,
          default_commission_rate: parseFloat(reviewCommissionRate || "10") || 10,
          create_author_profile: reviewAction === "APPROVE" && reviewCreateAuthor,
          admin_notes: reviewNotes.trim(),
        }
      );
      if (res?.success) {
        showToast(res.data?.message || "আবেদন রিভিউ সম্পন্ন হয়েছে।");
        setReviewTarget(null);
        await Promise.all([loadApplications(), loadPartners()]);
      } else {
        alert(res?.error?.message || "অপারেশন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "সার্ভার এরর হয়েছে।");
    } finally {
      setReviewSaving(false);
    }
  };

  const openCreate = () => {
    setEditingPartner(null);
    setFormState(emptyPartnerForm());
    setUserSuggestions([]);
    setActiveSuggestField(null);
    setShowModal(true);
  };

  const openEdit = (p: any) => {
    setEditingPartner(p);
    setFormState({
      partner_code: p.partner_code || "",
      display_name: p.display_name || "",
      partner_type: p.partner_type || "TEACHER",
      user_id: p.user_id || "",
      user_identifier: p.user_email || p.user_phone || "",
      clear_user: false,
      phone: p.phone || "",
      email: p.email || "",
      organization_name: p.organization_name || "",
      default_commission_type: p.default_commission_type || "PERCENTAGE",
      default_commission_rate: String(p.default_commission_rate ?? 10),
      commission_on_link_without_coupon: p.commission_on_link_without_coupon !== false,
      payout_method: p.payout_method || "BKASH",
      status: p.status || "ACTIVE",
      notes: p.notes || "",
    });
    setUserSuggestions([]);
    setActiveSuggestField(null);
    setShowModal(true);
  };

  const handleSelectSuggestedUser = (u: SuggestedUser) => {
    const baseName = u.full_name || u.email?.split("@")[0] || u.phone || "";
    const autoSlug = baseName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 18);

    setFormState((prev) => ({
      ...prev,
      display_name: u.full_name || prev.display_name || u.email || u.phone,
      partner_code: prev.partner_code.trim() ? prev.partner_code : autoSlug,
      user_id: u.id,
      user_identifier: u.email || u.phone || u.id,
      clear_user: false,
      phone: u.phone || prev.phone,
      email: u.email || prev.email,
    }));
    setUserSuggestions([]);
    setActiveSuggestField(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.partner_code.trim() || !formState.display_name.trim()) {
      alert("পার্টনার কোড এবং নাম আবশ্যক।");
      return;
    }
    setSaving(true);
    try {
      const payload: any = {
        partner_code: formState.partner_code.trim().toLowerCase(),
        display_name: formState.display_name.trim(),
        partner_type: formState.partner_type,
        user_id: formState.user_id || null,
        user_identifier: formState.user_identifier.trim() || null,
        clear_user: Boolean(formState.clear_user),
        phone: formState.phone.trim(),
        email: formState.email.trim(),
        organization_name: formState.organization_name.trim(),
        default_commission_type: formState.default_commission_type,
        default_commission_rate: parseFloat(formState.default_commission_rate || "0"),
        commission_on_link_without_coupon: formState.commission_on_link_without_coupon,
        payout_method: formState.payout_method,
        status: formState.status,
        notes: formState.notes.trim(),
      };
      const res: any = editingPartner
        ? await apiClient.patch(`/admin/partners/${editingPartner.id}`, payload)
        : await apiClient.post("/admin/partners", payload);

      if (res?.success) {
        showToast(res.data?.message || "পার্টনার সংরক্ষিত হয়েছে।");
        setShowModal(false);
        await loadPartners();
      } else {
        alert(res?.message || "সংরক্ষণ ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "ত্রুটি হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyRefLink = (code: string, id: string) => {
    const url = `${window.location.origin}/ref/${code}`;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const totals = partners.reduce(
    (acc, p) => ({
      clicks: acc.clicks + (p.clicks_count || 0),
      sales: acc.sales + (p.total_sales || 0),
      pending: acc.pending + (p.pending_commission || 0),
      paid: acc.paid + (p.paid_commission || 0),
    }),
    { clicks: 0, sales: 0, pending: 0, paid: 0 }
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3 h-3" />
            <Link href="/dashboard/orders" className="hover:text-[#0b836c]">ই-কমার্স ও পেমেন্ট</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-slate-700 font-semibold">রেফারেল পার্টনার</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-[#0b836c]" />
            <span>রেফারেল পার্টনার ও প্রমোটার ব্যবস্থাপনা</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            নিবন্ধিত শিক্ষক, শিক্ষার্থী, লেখক অথবা এক্সটার্নাল ইউটিউবার ও প্রতিষ্ঠানের পার্টনার প্রোফাইল ও রেফারেল লিংক পরিচালনা করুন
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadPartners}
            className="p-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="flex items-center gap-1.5 bg-[#0b836c] hover:bg-[#075e59] text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন পার্টনার যোগ করুন</span>
          </button>
        </div>
      </div>

      <CommerceNavTabs />

      {/* View Switcher: Active Partners vs Teacher/Author Applications */}
      <div className="flex flex-wrap items-center gap-2 bg-white rounded-xl border border-slate-200 p-2">
        <button
          type="button"
          onClick={() => setActiveViewTab("PARTNERS")}
          className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeViewTab === "PARTNERS"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>সক্রিয় পার্টনার তালিকা ({partners.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveViewTab("APPLICATIONS")}
          className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
            activeViewTab === "APPLICATIONS"
              ? "bg-[#0b836c] text-white shadow-xs"
              : "text-slate-700 hover:bg-emerald-50"
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5" />
          <span>শিক্ষক ও লেখক আবেদনসমূহ</span>
          {appCounts.pending > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeViewTab === "APPLICATIONS"
                  ? "bg-white text-[#0b836c]"
                  : "bg-amber-100 text-amber-800 border border-amber-300"
              }`}
            >
              {appCounts.pending} পেন্ডিং
            </span>
          )}
        </button>
      </div>

      {activeViewTab === "APPLICATIONS" ? (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "PENDING", label: "অপেক্ষমান", count: appCounts.pending },
                  { id: "APPROVED", label: "অনুমোদিত", count: appCounts.approved },
                  { id: "REJECTED", label: "প্রত্যাখ্যাত", count: appCounts.rejected },
                  { id: "ALL", label: "সবগুলো", count: appCounts.total },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAppStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer flex items-center gap-1.5 ${
                    appStatusFilter === tab.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[10px] opacity-80">({tab.count})</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadApplications}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${appsLoading ? "animate-spin" : ""}`} />
              <span>রিফ্রেশ</span>
            </button>
          </div>

          {appsLoading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              আবেদন তালিকা লোড হচ্ছে...
            </div>
          ) : applications.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
              এই ফিল্টারে কোনো শিক্ষক বা লেখকের আবেদন নেই।
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {applications.map((app) => (
                <div
                  key={app.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-black text-slate-900">{app.full_name}</h3>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            {app.applicant_type}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              app.status === "APPROVED"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : app.status === "PENDING"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-rose-50 text-rose-700 border-rose-200"
                            }`}
                          >
                            {app.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          {app.phone || "—"} • {app.email || "—"}
                        </p>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{app.created_at}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                        <span className="text-[10px] text-slate-400 block font-semibold">প্রতিষ্ঠান / কলম-নাম</span>
                        <span className="font-bold text-slate-800">{app.organization_or_pen_name || "উল্লেখ নেই"}</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                        <span className="text-[10px] text-slate-400 block font-semibold">বিষয় / ক্যাটাগরি</span>
                        <span className="font-bold text-slate-800">{app.expertise_or_genre || "উল্লেখ নেই"}</span>
                      </div>
                    </div>

                    {app.bio_or_proposal && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                        {app.bio_or_proposal}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span>পেআউট: <strong className="text-slate-700">{app.payout_method}</strong> {app.payout_account ? `(${app.payout_account})` : ""}</span>
                      {app.portfolio_url && (
                        <a
                          href={app.portfolio_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0b836c] font-bold hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" /> পোর্টফোলিও
                        </a>
                      )}
                      {app.created_partner_code && (
                        <span className="font-mono text-emerald-700 font-bold">
                          Partner: @{app.created_partner_code}
                        </span>
                      )}
                    </div>
                  </div>

                  {app.status === "PENDING" && (
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openReviewModal(app, "REJECT")}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> প্রত্যাখ্যান
                      </button>
                      <button
                        type="button"
                        onClick={() => openReviewModal(app, "APPROVE")}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> অনুমোদন ও পার্টনার তৈরি
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#0b836c]" /> মোট পার্টনার
          </p>
          <p className="text-xl font-black text-slate-900 mt-1">{partners.length} জন</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <MousePointerClick className="w-3.5 h-3.5 text-blue-600" /> মোট রেফারেল ক্লিক
          </p>
          <p className="text-xl font-black text-blue-700 mt-1">{totals.clicks}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" /> রেফারেল বিক্রয়
          </p>
          <p className="text-xl font-black text-emerald-700 mt-1 font-mono">{formatBDTAmount(totals.sales)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-amber-600" /> পেন্ডিং / পেইড কমিশন
          </p>
          <p className="text-sm font-black text-slate-900 mt-1 font-mono">
            {formatBDTAmount(totals.pending)} / <span className="text-emerald-700">{formatBDTAmount(totals.paid)}</span>
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="পার্টনারের নাম, কোড, ফোন বা প্রতিষ্ঠান দিয়ে খুঁজুন..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-2 bg-white font-semibold text-slate-700"
          >
            <option value="ALL">সকল ধরন</option>
            {PARTNER_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-2 bg-white font-semibold text-slate-700"
          >
            <option value="ALL">সকল স্ট্যাটাস</option>
            <option value="ACTIVE">সক্রিয় (Active)</option>
            <option value="SUSPENDED">স্থগিত (Suspended)</option>
            <option value="INACTIVE">নিষ্ক্রিয় (Inactive)</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">পার্টনার ও ধরন</th>
                <th className="py-3 px-4">রেফারেল লিংক</th>
                <th className="py-3 px-4">ডিফল্ট কমিশন</th>
                <th className="py-3 px-4">ক্লিক / ক্রেতা / অর্ডার</th>
                <th className="py-3 px-4">মোট বিক্রয় ও কমিশন</th>
                <th className="py-3 px-4">স্ট্যাটাস</th>
                <th className="py-3 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="py-10 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : partners.length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-slate-400">কোনো রেফারেল পার্টনার পাওয়া যায়নি।</td></tr>
              ) : (
                partners.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{p.display_name}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 font-semibold">{p.partner_type}</span>
                        {p.is_registered_user ? (
                          <span className="text-emerald-700 font-semibold">Registered</span>
                        ) : (
                          <span className="text-amber-700 font-semibold">External</span>
                        )}
                      </div>
                      {(p.phone || p.email) && (
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">{p.phone || p.email}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <code className="text-[11px] font-mono bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded">
                          /ref/{p.partner_code}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopyRefLink(p.partner_code, p.id)}
                          className="p-1 text-slate-400 hover:text-emerald-700 cursor-pointer"
                          title="লিংক কপি করুন"
                        >
                          {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <div className="font-bold text-slate-800">
                        {p.default_commission_type === "PERCENTAGE" ? `${p.default_commission_rate}%` : `৳${p.default_commission_rate}`}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {p.commission_on_link_without_coupon ? "কুপন ছাড়াও কমিশন প্রযোজ্য" : "শুধু কুপনে কমিশন"}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      <div>ক্লিক: <strong>{p.clicks_count}</strong> • ইউজার: <strong>{p.attributed_users_count}</strong></div>
                      <div className="text-slate-400">কুপন: {p.coupons_count} • অর্ডার: {p.completed_orders_count}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      <div className="font-bold text-slate-900">সেলস: {formatBDTAmount(p.total_sales)}</div>
                      <div className="text-amber-700">পেন্ডিং: {formatBDTAmount(p.pending_commission)}</div>
                      <div className="text-emerald-700">অনুমোদিত: {formatBDTAmount(p.approved_commission)} • পেইড: {formatBDTAmount(p.paid_commission)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.status === "ACTIVE"
                          ? "bg-emerald-100 text-emerald-800"
                          : p.status === "SUSPENDED"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-600"
                      }`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[11px] cursor-pointer"
                      >
                        <Edit className="w-3 h-3" /> এডিট
                      </button>
                      <Link
                        href={`/dashboard/orders/commissions?partner_id=${p.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold text-[11px]"
                      >
                        <ExternalLink className="w-3 h-3" /> লেজার
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Review Partner Application Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                {reviewAction === "APPROVE"
                  ? `${reviewTarget.full_name}-এর আবেদন অনুমোদন`
                  : `${reviewTarget.full_name}-এর আবেদন প্রত্যাখ্যান`}
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={submitReview} className="space-y-3 text-xs">
              {reviewAction === "APPROVE" && (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      পার্টনার কোড (রেফারেল লিংক /ref/...)
                    </label>
                    <input
                      type="text"
                      value={reviewPartnerCode}
                      onChange={(e) => setReviewPartnerCode(e.target.value)}
                      placeholder="e.g. tanvir_sir"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ডিফল্ট কমিশন হার (%)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="80"
                      value={reviewCommissionRate}
                      onChange={(e) => setReviewCommissionRate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                  {reviewTarget.applicant_type === "AUTHOR" && (
                    <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={reviewCreateAuthor}
                        onChange={(e) => setReviewCreateAuthor(e.target.checked)}
                        className="accent-[#0b836c]"
                      />
                      <span>ই-বুক লেখক প্রোফাইল (EBookAuthor) স্বয়ংক্রিয়ভাবে তৈরি করুন</span>
                    </label>
                  )}
                </>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  অ্যাডমিন নোট {reviewAction === "REJECT" ? "(আবেদনকারী দেখতে পাবে)" : "(ঐচ্ছিক)"}
                </label>
                <textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="মন্তব্য লিখুন..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={reviewSaving}
                  className={`px-4 py-2 rounded-lg text-white font-bold cursor-pointer ${
                    reviewAction === "APPROVE"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {reviewSaving
                    ? "প্রসেস হচ্ছে..."
                    : reviewAction === "APPROVE"
                    ? "অনুমোদন নিশ্চিত করুন"
                    : "প্রত্যাখ্যান নিশ্চিত করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Partner Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-slate-100 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Link2 className="w-5 h-5 text-[#0b836c]" />
                <span>{editingPartner ? "পার্টনার তথ্য সম্পাদনা" : "নতুন রেফারেল পার্টনার যোগ করুন"}</span>
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 mt-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <label className="block font-semibold text-slate-700 mb-1">পার্টনারের নাম *</label>
                  <input
                    type="text"
                    placeholder="নাম, ইমেইল বা User ID লিখুন (সাজেশন আসবে)"
                    value={formState.display_name}
                    onFocus={() => setActiveSuggestField("name")}
                    onBlur={() => setTimeout(() => setActiveSuggestField((cur) => (cur === "name" ? null : cur)), 180)}
                    onChange={(e) => {
                      setFormState({ ...formState, display_name: e.target.value });
                      setActiveSuggestField("name");
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    required
                  />
                  {activeSuggestField === "name" && (loadingSuggestions || userSuggestions.length > 0) && (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-y-auto">
                      {loadingSuggestions && (
                        <div className="px-3 py-2 text-xs text-slate-500">ইউজার খোঁজা হচ্ছে...</div>
                      )}
                      {!loadingSuggestions && userSuggestions.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSuggestedUser(u);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-emerald-50 border-b border-slate-100 last:border-b-0 flex flex-col gap-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 text-xs">{u.full_name || "Unnamed User"}</span>
                            {u.is_staff && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">Staff</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {[u.email, u.phone].filter(Boolean).join(" • ")}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono truncate">ID: {u.id}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">পার্টনার কোড (Ref Slug) *</label>
                  <input
                    type="text"
                    placeholder="যেমন: teacher01"
                    value={formState.partner_code}
                    onChange={(e) => setFormState({ ...formState, partner_code: e.target.value.toLowerCase().replace(/\s+/g, "") })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">পার্টনারের ধরন</label>
                  <select
                    value={formState.partner_type}
                    onChange={(e) => setFormState({ ...formState, partner_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    {PARTNER_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="relative">
                  <label className="block font-semibold text-slate-700 mb-1">নিবন্ধিত ইউজার লিংক (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    placeholder="User ID, Email, Phone বা নাম (খালি রাখলে External)"
                    value={formState.user_identifier}
                    onFocus={() => setActiveSuggestField("user")}
                    onBlur={() => setTimeout(() => setActiveSuggestField((cur) => (cur === "user" ? null : cur)), 180)}
                    onChange={(e) => {
                      setFormState({
                        ...formState,
                        user_identifier: e.target.value,
                        user_id: "",
                        clear_user: !e.target.value.trim(),
                      });
                      setActiveSuggestField("user");
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                  {formState.user_id && (
                    <div className="mt-1 flex items-center justify-between text-[11px] text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                      <span className="truncate font-mono">সংযুক্ত User ID: {formState.user_id}</span>
                      <button
                        type="button"
                        onClick={() => setFormState({ ...formState, user_id: "", user_identifier: "", clear_user: true })}
                        className="ml-2 text-rose-600 hover:underline shrink-0 font-sans"
                      >
                        আনলিংক
                      </button>
                    </div>
                  )}
                  {activeSuggestField === "user" && (loadingSuggestions || userSuggestions.length > 0) && (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-y-auto">
                      {loadingSuggestions && (
                        <div className="px-3 py-2 text-xs text-slate-500">ইউজার খোঁজা হচ্ছে...</div>
                      )}
                      {!loadingSuggestions && userSuggestions.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSuggestedUser(u);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-emerald-50 border-b border-slate-100 last:border-b-0 flex flex-col gap-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 text-xs">{u.full_name || "Unnamed User"}</span>
                            {u.is_staff && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">Staff</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {[u.email, u.phone].filter(Boolean).join(" • ")}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono truncate">ID: {u.id}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ফোন</label>
                  <input
                    type="text"
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ইমেইল</label>
                  <input
                    type="email"
                    value={formState.email}
                    onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">প্রতিষ্ঠান / চ্যানেল</label>
                  <input
                    type="text"
                    value={formState.organization_name}
                    onChange={(e) => setFormState({ ...formState, organization_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ডিফল্ট কমিশন ধরন</label>
                  <select
                    value={formState.default_commission_type}
                    onChange={(e) => setFormState({ ...formState, default_commission_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="PERCENTAGE">শতাংশ (%)</option>
                    <option value="FIXED_AMOUNT">নির্দিষ্ট (৳)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ডিফল্ট কমিশন রেট</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formState.default_commission_rate}
                    onChange={(e) => setFormState({ ...formState, default_commission_rate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">পেআউট মাধ্যম</label>
                  <select
                    value={formState.payout_method}
                    onChange={(e) => setFormState({ ...formState, payout_method: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="BKASH">bKash</option>
                    <option value="NAGAD">Nagad</option>
                    <option value="BANK">Bank Transfer</option>
                    <option value="OTHER">অন্যান্য</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={formState.commission_on_link_without_coupon}
                    onChange={(e) => setFormState({ ...formState, commission_on_link_without_coupon: e.target.checked })}
                    className="w-4 h-4 rounded text-[#0b836c]"
                  />
                  <span>কুপন ছাড়া শুধু রেফারেল লিংকেও কমিশন প্রযোজ্য</span>
                </label>
                <div>
                  <select
                    value={formState.status}
                    onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="ACTIVE">সক্রিয় (ACTIVE)</option>
                    <option value="SUSPENDED">স্থগিত (SUSPENDED)</option>
                    <option value="INACTIVE">নিষ্ক্রিয় (INACTIVE)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-lg cursor-pointer">
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
