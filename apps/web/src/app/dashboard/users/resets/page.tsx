"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  UserCheck,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  RotateCcw,
  RefreshCw,
  Smartphone,
  SlidersHorizontal,
  X,
  FileSpreadsheet,
  Printer,
  ArrowUpDown,
  Radio,
  BadgeAlert,
  Settings,
  Lock,
  Eye,
  KeyRound,
  Fingerprint,
  Send,
  AlertTriangle,
  Users,
  BarChart3,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import {
  ResetAuditItem,
  ResetCounts,
  ResetPolicy,
  ResetAgentOption,
  ResetRepeatUserSummary,
  ResetLookupUser,
  PaginationMeta,
  formatBengaliDate,
  formatBengaliRelativeTime,
  toBengaliDigits,
} from "@/components/dashboard/users/types";
import { ResetAuditDetailDrawer } from "@/components/dashboard/users/ResetAuditDetailDrawer";

const QUICK_REASON_TEMPLATES = [
  "শিক্ষার্থীর মোবাইল হারিয়ে গেছে / নষ্ট হওয়ায় নতুন ডিভাইস সেটআপ",
  "নতুন মোবাইলে অ্যাপ ব্যবহারের জন্য সাপোর্ট কর্তৃক স্লট খালি",
  "ব্রাউজার ক্যাশ / হার্ডওয়্যার ফিঙ্গারপ্রিন্ট ত্রুটির সমাধান",
  "একাধিক সন্দেহজনক লগইন প্রতিরোধে সিকিউরিটি ডিভাইস রিসেট",
];

function UserResetsPageContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const initialUserId = searchParams.get("user_id") || "";
  const initialAgentId = searchParams.get("agent_id") || "";

  const [activeTab, setActiveTab] = useState<"logs" | "insights">("logs");
  const [resets, setResets] = useState<ResetAuditItem[]>([]);
  const [counts, setCounts] = useState<ResetCounts>({
    filtered: 0,
    total: 0,
    otp_verified: 0,
    staff_bypass: 0,
    today: 0,
    last_7d: 0,
    last_30d: 0,
    unique_users: 0,
    unique_agents: 0,
    repeat_suspect_users: 0,
    repeat_threshold: 3,
    current_active_devices_total: 0,
    current_locked_devices_total: 0,
  });
  const [policy, setPolicy] = useState<ResetPolicy>({
    allow_staff_reset: true,
    require_otp_verification: false,
    monthly_abuse_threshold: 3,
    monthly_swap_limit: 2,
    require_reason_min_length: 5,
    max_devices_per_user: 3,
  });
  const [agentsList, setAgentsList] = useState<ResetAgentOption[]>([]);
  const [repeatUsers, setRepeatUsers] = useState<ResetRepeatUserSummary[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });

  // Filters & State
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [appliedSearch, setAppliedSearch] = useState(initialSearch);
  const [verificationFilter, setVerificationFilter] = useState("ALL");
  const [createdDateFilter, setCreatedDateFilter] = useState("all");
  const [agentFilter, setAgentFilter] = useState(initialAgentId || "ALL");
  const [agentFilterLabel, setAgentFilterLabel] = useState("");
  const [userIdFilter, setUserIdFilter] = useState(initialUserId);
  const [userFilterLabel, setUserFilterLabel] = useState("");
  const [repeatOnly, setRepeatOnly] = useState(false);
  const [ordering, setOrdering] = useState("-created_at");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);

  // Drawer & Modals
  const [inspectResetId, setInspectResetId] = useState<string | null>(null);

  // Execute Support Device Reset Modal State
  const [executeModalOpen, setExecuteModalOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupUsers, setLookupUsers] = useState<ResetLookupUser[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState<ResetLookupUser | null>(null);
  const [resetReason, setResetReason] = useState("");
  const [resetVerifyMode, setResetVerifyMode] = useState<"STAFF_BYPASS" | "OTP_VERIFIED">(
    "STAFF_BYPASS"
  );
  const [otpChallengeId, setOtpChallengeId] = useState("");
  const [otpCodeInput, setOtpCodeInput] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [executingReset, setExecutingReset] = useState(false);

  // Policy Config Modal State
  const [policyModalOpen, setPolicyModalOpen] = useState(
    () => searchParams.get("open_policy") === "1"
  );
  const [policyForm, setPolicyForm] = useState<ResetPolicy>({
    allow_staff_reset: true,
    require_otp_verification: false,
    monthly_abuse_threshold: 3,
    monthly_swap_limit: 2,
    require_reason_min_length: 5,
    max_devices_per_user: 3,
  });
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [feedbackMsg, setFeedbackMsg] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const showFeedback = useCallback((text: string, type: "success" | "error") => {
    setFeedbackMsg({ text, type });
    setTimeout(() => {
      setFeedbackMsg((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchQuery !== appliedSearch) {
        setPage(1);
        setAppliedSearch(searchQuery);
      }
    }, 360);
    return () => clearTimeout(t);
  }, [searchQuery, appliedSearch]);

  const fetchResets = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (verificationFilter !== "ALL") q.set("verification_mode", verificationFilter);
      if (createdDateFilter !== "all") q.set("created_at_filter", createdDateFilter);
      if (agentFilter && agentFilter !== "ALL") q.set("agent_id", agentFilter);
      if (userIdFilter) q.set("user_id", userIdFilter);
      if (repeatOnly) q.set("repeat_only", "true");
      q.set("ordering", ordering);
      q.set("include_insights", "true");
      q.set("page", String(page));
      q.set("page_size", String(pageSize));

      const res: any = await apiClient.get(`/admin/resets?${q.toString()}`);
      if (res?.success && res.data) {
        setResets(res.data.resets || []);
        if (res.data.counts) setCounts(res.data.counts);
        if (res.data.policy) {
          setPolicy(res.data.policy);
          setPolicyForm(res.data.policy);
          if (res.data.policy.require_otp_verification) {
            setResetVerifyMode("OTP_VERIFIED");
          }
        }
        if (res.data.agents_list) setAgentsList(res.data.agents_list);
        if (res.data.insights?.repeat_users) setRepeatUsers(res.data.insights.repeat_users);
        if (res.meta?.pagination) setPagination(res.meta.pagination);
      }
    } catch (err: any) {
      showFeedback(
        err?.message || "ডিভাইস রিসেট অডিট তালিকা লোড করতে সমস্যা হয়েছে।",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [
    appliedSearch,
    verificationFilter,
    createdDateFilter,
    agentFilter,
    userIdFilter,
    repeatOnly,
    ordering,
    page,
    pageSize,
    showFeedback,
  ]);

  useEffect(() => {
    fetchResets();
  }, [fetchResets]);

  // Auto-refresh live monitor (15s)
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchResets();
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchResets]);

  // Lookup students inside Execute Reset modal
  const fetchLookupUsers = useCallback(async (queryStr: string) => {
    setLookupLoading(true);
    try {
      const q = new URLSearchParams();
      if (queryStr.trim()) q.set("search", queryStr.trim());
      const res: any = await apiClient.get(
        `/admin/resets/lookup-user${q.toString() ? `?${q.toString()}` : ""}`
      );
      if (res?.success && res.data) {
        const list: ResetLookupUser[] = res.data.users || [];
        setLookupUsers(list);
        if (list.length === 1) {
          setSelectedUser(list[0]);
        }
      }
    } catch {
    } finally {
      setLookupLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!executeModalOpen) return;
    const t = setTimeout(() => {
      fetchLookupUsers(lookupQuery);
    }, 280);
    return () => clearTimeout(t);
  }, [executeModalOpen, lookupQuery, fetchLookupUsers]);

  const openResetModalWithUser = (presearchIdentifier?: string) => {
    setSelectedUser(null);
    setResetReason("");
    setOtpChallengeId("");
    setOtpCodeInput("");
    setDevOtpHint(null);
    setResetVerifyMode(policy.require_otp_verification ? "OTP_VERIFIED" : "STAFF_BYPASS");
    setLookupQuery(presearchIdentifier || "");
    setExecuteModalOpen(true);
  };

  const handleSendStudentOtp = async () => {
    if (!selectedUser) return;
    const recipient = selectedUser.email || selectedUser.phone;
    if (!recipient) {
      showFeedback("শিক্ষার্থীর ইমেইল বা ফোন নম্বর নেই।", "error");
      return;
    }
    setSendingOtp(true);
    try {
      const res: any = await apiClient.post("/admin/otp/send-test", {
        recipient,
        purpose: "DEVICE_SWAP",
        bypass_rate_limit: true,
      });
      if (res?.success && res.data) {
        setOtpChallengeId(res.data.challenge_id || "");
        setDevOtpHint(res.data.dev_otp || null);
        setResetVerifyMode("OTP_VERIFIED");
        showFeedback(
          `${recipient}-এ ডিভাইস রিসেট OTP পাঠানো হয়েছে।`,
          "success"
        );
      } else {
        showFeedback(res?.error?.message || "OTP পাঠাতে সমস্যা হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "OTP পাঠানো ব্যর্থ হয়েছে।", "error");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleExecuteResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) {
      showFeedback("অনুগ্রহ করে তালিকা থেকে একজন শিক্ষার্থী নির্বাচন করুন।", "error");
      return;
    }
    const cleanReason = resetReason.trim();
    if (cleanReason.length < policy.require_reason_min_length) {
      showFeedback(
        `অনুগ্রহ করে অন্তত ${toBengaliDigits(policy.require_reason_min_length)} অক্ষরের স্পষ্ট কারণ লিখুন।`,
        "error"
      );
      return;
    }
    setExecutingReset(true);
    try {
      const res: any = await apiClient.post("/admin/resets/execute", {
        user_id: selectedUser.id,
        reason: cleanReason,
        verification_mode: resetVerifyMode,
        otp_verified: resetVerifyMode === "OTP_VERIFIED",
        otp_challenge_id: otpChallengeId.trim() || undefined,
        otp_code: otpCodeInput.trim() || undefined,
      });
      if (res?.success) {
        showFeedback(
          res.data?.message || "ডিভাইস রিসেট ও অপরিবর্তনীয় অডিট রেকর্ড সম্পন্ন হয়েছে!",
          "success"
        );
        setExecuteModalOpen(false);
        setSelectedUser(null);
        setResetReason("");
        fetchResets();
      } else {
        showFeedback(res?.error?.message || "ডিভাইস রিসেট ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "ডিভাইস রিসেট ব্যর্থ হয়েছে।", "error");
    } finally {
      setExecutingReset(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const res: any = await apiClient.post("/admin/resets/policy", policyForm);
      if (res?.success && res.data) {
        const { message, ...savedPolicy } = res.data;
        setPolicy(savedPolicy);
        showFeedback(message || "রিসেট পলিসি আপডেট করা হয়েছে।", "success");
        setPolicyModalOpen(false);
        fetchResets();
      } else {
        showFeedback(res?.error?.message || "পলিসি আপডেট ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "পলিসি সংরক্ষণ করতে সমস্যা হয়েছে।", "error");
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setAppliedSearch("");
    setVerificationFilter("ALL");
    setCreatedDateFilter("all");
    setAgentFilter("ALL");
    setAgentFilterLabel("");
    setUserIdFilter("");
    setUserFilterLabel("");
    setRepeatOnly(false);
    setOrdering("-created_at");
    setPage(1);
  };

  const toggleColumnSort = (field: string) => {
    setPage(1);
    setOrdering((prev) => (prev === `-${field}` ? field : `-${field}`));
  };

  const handleExportCsv = () => {
    if (resets.length === 0) {
      showFeedback("এক্সপোর্ট করার জন্য কোনো অডিট রেকর্ড নেই।", "error");
      return;
    }
    const headers = [
      "Audit ID",
      "শিক্ষার্থীর নাম",
      "ইমেইল",
      "ফোন",
      "৩০ দিনে রিসেট সংখ্যা",
      "অনুমোদনকারী স্টাফ",
      "স্টাফ ইমেইল",
      "এমপ্লয়ি কোড",
      "রিসেটের কারণ",
      "ভেরিফিকেশন মোড",
      "IP Address",
      "Client User-Agent",
      "Integrity SHA-256",
      "রিসেটের সময়",
    ];
    const rows = resets.map((r) => [
      r.id,
      r.user_name,
      r.user_email,
      r.user_phone,
      r.user_reset_count_30d ?? 1,
      r.agent_name,
      r.agent_email,
      r.agent_employee_code || "-",
      r.reason,
      r.verification_mode === "OTP_VERIFIED" ? "OTP Verified" : "Staff Bypass",
      r.ip_address,
      r.user_agent_summary || r.user_agent || "-",
      r.integrity_digest || "-",
      formatBengaliDate(r.created_at),
    ]);
    exportToExcelCSV(
      `porasuna_device_resets_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showFeedback(`${resets.length} টি রিসেট অডিট CSV-তে ডাউনলোড হয়েছে।`, "success");
  };

  const activeFilterCount =
    (appliedSearch.trim() ? 1 : 0) +
    (verificationFilter !== "ALL" ? 1 : 0) +
    (createdDateFilter !== "all" ? 1 : 0) +
    (agentFilter !== "ALL" ? 1 : 0) +
    (userIdFilter ? 1 : 0) +
    (repeatOnly ? 1 : 0);

  return (
    <div className="p-3 sm:p-5 lg:p-7 space-y-4 sm:space-y-5 flex-1 min-w-0">
      {/* Feedback Toast */}
      {feedbackMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between shadow-md transition-all print:hidden ${
            feedbackMsg.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
              : "bg-rose-50 border-rose-300 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedbackMsg.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="break-words">{feedbackMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="p-1 hover:opacity-75 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0b836c] via-emerald-500 to-purple-600" />
        <div className="min-w-0 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-slate-500 mb-1">
            <Link href="/dashboard" className="hover:text-[#0b836c] transition">
              কন্ট্রোল প্যানেল
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <Link href="/dashboard/users" className="hover:text-[#0b836c] transition">
              ১. ইউজার ও ডিভাইস সিকিউরিটি
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-[#0b836c]">ডিভাইস রিসেট অডিট</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 flex items-center gap-2 leading-snug">
              <div className="p-2 rounded-xl bg-gradient-to-br from-[#0b836c] to-teal-700 text-white shadow-xs shrink-0">
                <ShieldAlert className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span>ডিভাইস রিসেট অডিট হিস্টোরিসমূহ (Device Reset Audits)</span>
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2]">
              Smart {toBengaliDigits(policy.max_devices_per_user)}-Device Lock
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-1">
            সাপোর্ট টিম কর্তৃক শিক্ষার্থীর লক করা ডিভাইস রিসেটের কারণ, OTP যাচাই, স্টাফ আইডি ও অপরিবর্তনীয় অডিট ট্রেইল।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0 print:hidden">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
              autoRefresh
                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${autoRefresh ? "animate-pulse" : ""}`} />
            <span>{autoRefresh ? "লাইভ (১৫স)" : "লাইভ"}</span>
          </button>

          <button
            type="button"
            onClick={fetchResets}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
            title="রিফ্রেশ"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs flex items-center gap-1.5 transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>প্রিন্ট</span>
          </button>

          <button
            type="button"
            onClick={() => setPolicyModalOpen(true)}
            className="px-3 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 font-semibold text-xs flex items-center gap-1.5 transition"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>পলিসি</span>
          </button>

          <button
            type="button"
            onClick={() => openResetModalWithUser()}
            className="w-full sm:w-auto justify-center px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm shadow-[#0b836c]/30 transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>+ সাপোর্ট রিসেট করুন</span>
          </button>
        </div>
      </div>

      {/* Live RBAC & Guardrail Status Banner */}
      <div className="bg-gradient-to-r from-[#edf7f5] via-white to-purple-50/60 border border-[#bde6dc] rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-[#0b836c]/10 text-[#0b836c] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0b836c] text-white">
                {policy.allow_staff_reset ? "RBAC: সুপারএডমিন + সাপোর্ট স্টাফ" : "RBAC: শুধুমাত্র সুপারএডমিন"}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                  policy.require_otp_verification
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {policy.require_otp_verification ? "🔒 OTP ভেরিফিকেশন বাধ্যতামূলক" : "⚡ স্টাফ বাইপাস অনুমোদিত"}
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                সক্রিয় ডিভাইস সীমা: {toBengaliDigits(policy.max_devices_per_user)}টি
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                <Lock className="w-2.5 h-2.5 inline mr-0.5" /> ১০০% অপরিবর্তনীয় (SHA-256 Guard)
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-600 mt-1">
              {counts.repeat_suspect_users > 0 ? (
                <>
                  ⚠️ সতর্কতা: গত ৩০ দিনে{" "}
                  <strong className="text-rose-700">
                    {toBengaliDigits(counts.repeat_suspect_users)} জন শিক্ষার্থী
                  </strong>{" "}
                  {toBengaliDigits(policy.monthly_abuse_threshold)}+ বার ডিভাইস রিসেট সীমা অতিক্রম করেছে।
                </>
              ) : (
                <>
                  ন্যূনতম {toBengaliDigits(policy.require_reason_min_length)} অক্ষরের অডিট কারণ এবং মাসে{" "}
                  {toBengaliDigits(policy.monthly_abuse_threshold)}+ বার রিসেট অ্যালার্ট গার্ড সক্রিয় আছে।
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          {counts.repeat_suspect_users > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveTab("logs");
                setRepeatOnly((v) => !v);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                repeatOnly
                  ? "bg-rose-600 text-white border-rose-600"
                  : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
              }`}
            >
              সন্দেহভাজন দেখুন ({toBengaliDigits(counts.repeat_suspect_users)})
            </button>
          )}
          <Link
            href="/dashboard/users/devices"
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#0b836c]" />
            <span>নিবন্ধিত ডিভাইসসমূহ</span>
          </Link>
        </div>
      </div>

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab("logs");
            handleResetFilters();
          }}
          className={`text-left bg-gradient-to-br from-emerald-600 to-teal-700 p-4 rounded-2xl text-white shadow-sm hover:shadow-md transition relative overflow-hidden group ${
            activeFilterCount === 0 && activeTab === "logs" ? "ring-2 ring-emerald-300 ring-offset-2" : ""
          }`}
        >
          <p className="text-[11px] font-semibold text-emerald-100 uppercase tracking-wider">
            মোট ডিভাইস রিসেট
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold mt-1">
            {toBengaliDigits(counts.total)} টি
          </p>
          <p className="text-[11px] text-emerald-100 mt-1">
            আজ {toBengaliDigits(counts.today)} • ৭ দিনে {toBengaliDigits(counts.last_7d)} টি
          </p>
          <ShieldAlert className="w-10 h-10 text-white/15 absolute right-3 bottom-3 group-hover:scale-110 transition" />
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("logs");
            setVerificationFilter((prev) =>
              prev === "OTP_VERIFIED"
                ? "STAFF_BYPASS"
                : prev === "STAFF_BYPASS"
                ? "ALL"
                : "OTP_VERIFIED"
            );
            setPage(1);
          }}
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-emerald-300 transition relative overflow-hidden ${
            verificationFilter !== "ALL"
              ? "border-emerald-500 ring-2 ring-emerald-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            OTP বনাম স্টাফ বাইপাস
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {toBengaliDigits(counts.otp_verified)}{" "}
            <span className="text-sm font-bold text-slate-400">
              / {toBengaliDigits(counts.staff_bypass)}
            </span>
          </p>
          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
            OTP ভেরিফাইড • বাইপাস
          </p>
          <KeyRound className="w-8 h-8 text-emerald-500/15 absolute right-3 bottom-3" />
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("logs");
            setRepeatOnly((v) => !v);
            setPage(1);
          }}
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-rose-300 transition relative overflow-hidden ${
            repeatOnly ? "border-rose-500 ring-2 ring-rose-100" : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            পুনরাবৃত্ত রিসেট অ্যালার্ট
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 mt-1">
            {toBengaliDigits(counts.repeat_suspect_users)} জন
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            ৩০ দিনে {toBengaliDigits(policy.monthly_abuse_threshold)}+ বার সীমা অতিক্রম
          </p>
          <BadgeAlert className="w-8 h-8 text-rose-500/20 absolute right-3 bottom-3" />
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveTab((prev) => (prev === "insights" ? "logs" : "insights"))
          }
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-purple-300 transition relative overflow-hidden ${
            activeTab === "insights"
              ? "border-purple-500 ring-2 ring-purple-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            স্টাফ ও স্লট স্থিতি
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-purple-700 mt-1">
            {toBengaliDigits(counts.unique_agents)} জন
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            অনুমোদনকারী • {toBengaliDigits(counts.current_active_devices_total)} সক্রিয় ডিভাইস
          </p>
          <UserCheck className="w-8 h-8 text-purple-500/20 absolute right-3 bottom-3" />
        </button>
      </div>

      {/* View Mode Switch Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200/90 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab("logs")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === "logs"
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>অডিট ট্রেইল লগ ({toBengaliDigits(counts.total)})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("insights")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === "insights"
                ? "bg-purple-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>অ্যাবিউজ ও এজেন্ট বিশ্লেষণ</span>
          </button>
        </div>

        {(userIdFilter || agentFilter !== "ALL") && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {userIdFilter && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                <span>শিক্ষার্থী ফিল্টার: {userFilterLabel || userIdFilter.slice(0, 8)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setUserIdFilter("");
                    setUserFilterLabel("");
                    setPage(1);
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
            {agentFilter !== "ALL" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 font-bold">
                <span>এজেন্ট ফিল্টার: {agentFilterLabel || agentFilter.slice(0, 8)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setAgentFilter("ALL");
                    setAgentFilterLabel("");
                    setPage(1);
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: AUDIT LOGS */}
      {activeTab === "logs" ? (
        <>
          {/* Filter & Search Bar */}
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setPage(1);
                  setAppliedSearch(searchQuery);
                }}
                className="relative flex-1 flex items-center gap-2"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="শিক্ষার্থীর নাম/ইমেইল/ফোন, স্টাফ, কারণ, IP বা Audit ID খুঁজুন..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-2.5 sm:py-2 text-sm sm:text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setAppliedSearch("");
                        setPage(1);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2.5 sm:py-2 bg-[#0b836c] hover:bg-[#086c59] text-white text-xs font-bold rounded-xl shrink-0"
                >
                  খুঁজুন
                </button>
              </form>

              <div className="flex items-center justify-between sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                  className="md:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-slate-50"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#0b836c]" />
                  <span>ফিল্টার</span>
                  {activeFilterCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#0b836c] text-white">
                      {toBengaliDigits(activeFilterCount)}
                    </span>
                  )}
                </button>

                <span className="text-[11px] sm:text-xs text-slate-500">
                  ফিল্টারকৃত: <strong className="text-slate-900">{toBengaliDigits(counts.filtered)}</strong> /{" "}
                  {toBengaliDigits(counts.total)} টি
                </span>
              </div>
            </div>

            {/* Collapsible Mobile / Desktop Filter Controls */}
            <div
              className={`${
                mobileFiltersOpen ? "flex" : "hidden md:flex"
              } flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100`}
            >
              {/* Verification Pills + Repeat Suspect Toggle */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { val: "ALL", label: "সকল" },
                  { val: "OTP_VERIFIED", label: "OTP ভেরিফাইড" },
                  { val: "STAFF_BYPASS", label: "স্টাফ বাইপাস" },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => {
                      setVerificationFilter(opt.val);
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold transition ${
                      verificationFilter === opt.val
                        ? "bg-[#0b836c] text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    setRepeatOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition ${
                    repeatOnly
                      ? "bg-rose-600 text-white shadow-xs"
                      : "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                  }`}
                >
                  <BadgeAlert className="w-3.5 h-3.5" />
                  <span>পুনরাবৃত্ত রিসেট</span>
                </button>
              </div>

              {/* Date Hierarchy, Agent Dropdown, Ordering & Reset */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={createdDateFilter}
                  onChange={(e) => {
                    setCreatedDateFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-slate-700 font-semibold"
                >
                  <option value="all">সময়: সব রেকর্ড</option>
                  <option value="today">আজকে</option>
                  <option value="7days">গত ৭ দিন</option>
                  <option value="this_month">এই মাস</option>
                  <option value="this_year">এই বছর</option>
                </select>

                <select
                  value={agentFilter}
                  onChange={(e) => {
                    const v = e.target.value;
                    setAgentFilter(v);
                    const found = agentsList.find((a) => a.id === v);
                    setAgentFilterLabel(found ? found.name : "");
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-slate-700 font-semibold max-w-[190px]"
                >
                  <option value="ALL">অফিসার: সকল স্টাফ</option>
                  {agentsList.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} ({ag.resets_count})
                    </option>
                  ))}
                </select>

                <select
                  value={ordering}
                  onChange={(e) => {
                    setOrdering(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-slate-700 font-semibold"
                >
                  <option value="-created_at">সর্ট: নতুন আগে</option>
                  <option value="created_at">সর্ট: পুরোনো আগে</option>
                  <option value="-otp_verified_at">OTP ভেরিফাইড আগে</option>
                  <option value="user__email">শিক্ষার্থী (A-Z)</option>
                  <option value="agent__email">স্টাফ (A-Z)</option>
                  <option value="ip_address">IP Address</option>
                </select>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 font-bold"
                  >
                    ফিল্টার রিসেট
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Audit Records List (Mobile Cards + Desktop Table) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            {/* Mobile Touch Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {loading ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
                  অডিট রেকর্ড লোড হচ্ছে...
                </div>
              ) : resets.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs px-4 space-y-2">
                  <ShieldAlert className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="font-semibold text-slate-600">
                    কোনো ডিভাইস রিসেট অডিট রেকর্ড পাওয়া যায়নি।
                  </p>
                  <button
                    type="button"
                    onClick={() => openResetModalWithUser()}
                    className="px-3 py-1.5 rounded-lg bg-[#0b836c] text-white font-bold text-xs"
                  >
                    প্রথম সাপোর্ট রিসেট সম্পন্ন করুন
                  </button>
                </div>
              ) : (
                resets.map((r) => {
                  const isOtp = r.verification_mode === "OTP_VERIFIED" || Boolean(r.otp_verified_at);
                  return (
                    <div key={r.id} className="p-3.5 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-slate-900 truncate">{r.user_name}</p>
                            {r.is_repeat_suspect && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                ⚠️ {toBengaliDigits(r.user_reset_count_30d || 0)}x /৩০দি
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 break-all">{r.user_email}</p>
                          {r.user_phone && r.user_phone !== "-" && (
                            <p className="text-[11px] text-slate-400 font-mono">{r.user_phone}</p>
                          )}
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {isOtp ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                              <CheckCircle2 className="w-3 h-3" /> OTP
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                              স্টাফ বাইপাস
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400">
                            {formatBengaliRelativeTime(r.created_at)}
                          </span>
                        </div>
                      </div>

                      <div className="bg-amber-50/75 border border-amber-200/75 rounded-xl px-3 py-2 text-amber-950 break-words">
                        {r.reason}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-600">
                        <span className="truncate">
                          অফিসার: <strong className="text-slate-900">{r.agent_name}</strong>
                          {r.agent_employee_code && (
                            <span className="ml-1 font-mono text-[10px] text-purple-700">
                              #{r.agent_employee_code}
                            </span>
                          )}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {r.ip_address || "127.0.0.1"} • {r.user_agent_summary || "Admin"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                          <Fingerprint className="w-3 h-3 text-[#0b836c]" />
                          {r.integrity_digest || "VERIFIED"}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectResetId(r.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#edf7f5] text-[#0b836c] border border-[#bde6dc] font-bold text-[11px] flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" /> বিস্তারিত
                          </button>
                          {r.user_id && (
                            <button
                              type="button"
                              onClick={() =>
                                openResetModalWithUser(r.user_email !== "-" ? r.user_email : r.user_phone)
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px] flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" /> রিসেট
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table (md+) */}
            <div className="overflow-x-auto hidden md:block">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleColumnSort("user__email")}
                        className="inline-flex items-center gap-1 hover:text-[#0b836c]"
                      >
                        <span>গ্রাহক / শিক্ষার্থী</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleColumnSort("agent__email")}
                        className="inline-flex items-center gap-1 hover:text-[#0b836c]"
                      >
                        <span>অনুমোদনকারী স্টাফ</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3.5">রিসেটের কারণ (Audit Justification)</th>
                    <th className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleColumnSort("ip_address")}
                        className="inline-flex items-center gap-1 hover:text-[#0b836c]"
                      >
                        <span>ভেরিফিকেশন ও টেলিমেট্রি</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleColumnSort("created_at")}
                        className="inline-flex items-center gap-1 hover:text-[#0b836c] ml-auto"
                      >
                        <span>রিসেটের সময়</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3.5 text-right print:hidden">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 text-sm">
                        <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
                        অডিট রেকর্ড লোড হচ্ছে...
                      </td>
                    </tr>
                  ) : resets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 text-sm">
                        <ShieldAlert className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p>কোনো ডিভাইস রিসেট অডিট রেকর্ড পাওয়া যায়নি।</p>
                      </td>
                    </tr>
                  ) : (
                    resets.map((r) => {
                      const isOtp =
                        r.verification_mode === "OTP_VERIFIED" || Boolean(r.otp_verified_at);
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/70 transition">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900">{r.user_name}</span>
                              {r.is_repeat_suspect && (
                                <span
                                  className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold"
                                  title="৩০ দিনে পুনরাবৃত্ত রিসেট সতর্কতা"
                                >
                                  ⚠️ {toBengaliDigits(r.user_reset_count_30d || 0)}x/৩০দি
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600">{r.user_email}</p>
                            <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                              <span className="font-mono">{r.user_phone}</span>
                              <span>•</span>
                              <span>
                                সক্রিয় ডিভাইস: {toBengaliDigits(r.user_active_devices_count ?? 0)}
                              </span>
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-800">{r.agent_name}</span>
                              {r.agent_employee_code && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 font-mono text-[10px]">
                                  #{r.agent_employee_code}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 font-mono block">
                              {r.agent_email}
                            </span>
                            {r.agent_designation && (
                              <span className="text-[10px] text-slate-400">
                                {r.agent_designation}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 max-w-xs">
                            <div className="bg-amber-50/75 border border-amber-200/75 rounded-lg px-2.5 py-1.5 text-amber-950 break-words">
                              {r.reason}
                            </div>
                            {r.integrity_digest && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 mt-1">
                                <Fingerprint className="w-3 h-3 text-[#0b836c]" />
                                SHA256:{r.integrity_digest}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            {isOtp ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" /> OTP ভেরিফাইড
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                স্টাফ বাইপাস
                              </span>
                            )}
                            <span className="font-mono text-[11px] text-slate-700 block mt-1">
                              {r.ip_address || "127.0.0.1"}
                            </span>
                            <span className="text-[10px] text-slate-400 block truncate max-w-[170px]">
                              {r.user_agent_summary || "Support Portal"}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <span className="font-semibold text-slate-800 block">
                              {formatBengaliDate(r.created_at)}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {formatBengaliRelativeTime(r.created_at)}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-right whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectResetId(r.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#edf7f5] hover:bg-[#d8f0ea] text-[#0b836c] border border-[#bde6dc] font-bold text-[11px] inline-flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" /> বিস্তারিত
                              </button>
                              <Link
                                href={`/dashboard/users/devices?search=${encodeURIComponent(
                                  r.user_email !== "-" ? r.user_email : r.user_phone
                                )}`}
                                className="px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                                title="ডিভাইস দেখুন"
                              >
                                <Smartphone className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            {pagination.total > 0 && (
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs print:hidden">
                <div className="flex items-center gap-2 text-slate-600">
                  <span>প্রতি পৃষ্ঠায়:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="px-2 py-1 rounded-lg border border-slate-200 bg-white font-semibold"
                  >
                    {[15, 25, 50, 100].map((n) => (
                      <option key={n} value={n}>
                        {toBengaliDigits(n)}
                      </option>
                    ))}
                  </select>
                  <span>
                    • মোট <strong>{toBengaliDigits(pagination.total)}</strong> টির মধ্যে পৃষ্ঠা{" "}
                    <strong>{toBengaliDigits(pagination.page)}</strong> /{" "}
                    {toBengaliDigits(pagination.total_pages)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> পূর্ববর্তী
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.total_pages}
                    onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 flex items-center gap-1"
                  >
                    পরবর্তী <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        /* TAB 2: ABUSE GUARDRAIL & AGENT INSIGHTS */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
          {/* Repeat-Reset Students Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <BadgeAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>৩০ দিনে পুনরাবৃত্ত রিসেটকৃত শিক্ষার্থী</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  মাসে {toBengaliDigits(policy.monthly_abuse_threshold)}+ বার রিসেট নেওয়া শিক্ষার্থীরা সন্দেহভাজন অ্যাকাউন্ট শেয়ারিং হিসেবে চিহ্নিত।
                </p>
              </div>
            </div>

            {repeatUsers.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                গত ৩০ দিনে কোনো রিসেট অ্যাক্টিভিটি নেই।
              </div>
            ) : (
              <div className="space-y-2.5">
                {repeatUsers.map((ru) => (
                  <div
                    key={ru.user_id}
                    className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      ru.is_repeat_suspect
                        ? "bg-rose-50/60 border-rose-200"
                        : "bg-slate-50/50 border-slate-200"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900 truncate">{ru.user_name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ru.is_repeat_suspect
                              ? "bg-rose-600 text-white"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          ৩০ দিনে {toBengaliDigits(ru.resets_30d)} বার
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 break-all">{ru.user_email}</p>
                      <p className="text-[10px] text-slate-400">
                        মোট রিসেট: {toBengaliDigits(ru.resets_total)} • সক্রিয় ডিভাইস:{" "}
                        {toBengaliDigits(ru.active_devices_count)} •{" "}
                        {formatBengaliRelativeTime(ru.latest_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setUserIdFilter(ru.user_id);
                          setUserFilterLabel(ru.user_name);
                          setPage(1);
                          setActiveTab("logs");
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-[11px]"
                      >
                        লগ দেখুন
                      </button>
                      <Link
                        href={`/dashboard/users/devices?search=${encodeURIComponent(ru.user_email)}`}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px]"
                      >
                        ডিভাইস
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Staff / Admin Activity Leaderboard */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-purple-600 shrink-0" />
                  <span>অনুমোদনকারী স্টাফ ও অ্যাডমিন লিডারবোর্ড</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  কোন স্টাফ অফিসার বা সুপারএডমিন কতটি ডিভাইস রিসেট অনুমোদন করেছেন তার হিসাব।
                </p>
              </div>
            </div>

            {agentsList.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                এখনও কোনো স্টাফ এজেন্টের রিসেট রেকর্ড নেই।
              </div>
            ) : (
              <div className="space-y-2.5">
                {agentsList.map((ag) => (
                  <div
                    key={ag.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900 truncate">{ag.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                          {ag.is_superuser ? "সুপারএডমিন" : "সাপোর্ট"}
                        </span>
                        {ag.employee_code && (
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
                            #{ag.employee_code}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {ag.email} {ag.designation ? `• ${ag.designation}` : ""}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        সর্বশেষ অ্যাকশন: {formatBengaliRelativeTime(ag.last_reset_at)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 font-bold">
                        {toBengaliDigits(ag.resets_count)} টি
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAgentFilter(ag.id);
                          setAgentFilterLabel(ag.name);
                          setPage(1);
                          setActiveTab("logs");
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-[11px]"
                      >
                        ফিল্টার
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Forensic Inspector Drawer */}
      <ResetAuditDetailDrawer
        resetId={inspectResetId}
        onClose={() => setInspectResetId(null)}
        onTriggerReReset={(uid, identifier) => openResetModalWithUser(identifier)}
        onFilterByUser={(uid, label) => {
          setUserIdFilter(uid);
          setUserFilterLabel(label);
          setPage(1);
          setActiveTab("logs");
        }}
        onFilterByAgent={(aid, label) => {
          setAgentFilter(aid);
          setAgentFilterLabel(label);
          setPage(1);
          setActiveTab("logs");
        }}
      />

      {/* Modal 1: Execute 1-Click Support Device Reset */}
      {executeModalOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-2xl w-full max-w-xl max-h-[92dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-r from-[#edf7f5] to-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#0b836c] text-white">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-slate-900">
                    নতুন সাপোর্ট ডিভাইস রিসেট (Audited Reset)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    শিক্ষার্থীর সকল সক্রিয় ডিভাইস আনবাইন্ড, JWT সেশন রিভোক ও অডিট লগ সংরক্ষণ।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExecuteModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleExecuteResetSubmit}
              className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs"
            >
              {/* Step 1: Lookup & Select Student */}
              <div className="space-y-2">
                <label className="font-bold text-slate-700 block">
                  ১. শিক্ষার্থী / ব্যবহারকারী খুঁজুন ও নির্বাচন করুন
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={lookupQuery}
                    onChange={(e) => setLookupQuery(e.target.value)}
                    placeholder="শিক্ষার্থীর নাম, ইমেইল বা ফোন নম্বর টাইপ করুন..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm sm:text-xs"
                  />
                </div>

                <div className="max-h-48 overflow-y-auto space-y-1.5 border border-slate-100 rounded-xl p-2 bg-slate-50/40">
                  {lookupLoading ? (
                    <div className="py-4 text-center text-slate-400">
                      শিক্ষার্থী খোঁজা হচ্ছে...
                    </div>
                  ) : lookupUsers.length === 0 ? (
                    <div className="py-4 text-center text-slate-400">
                      কোনো মিল পাওয়া যায়নি।
                    </div>
                  ) : (
                    lookupUsers.map((u) => {
                      const isSel = selectedUser?.id === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setSelectedUser(u)}
                          className={`w-full text-left p-2.5 rounded-xl border transition space-y-1 ${
                            isSel
                              ? "border-[#0b836c] bg-[#edf7f5] ring-2 ring-[#0b836c]/20"
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="font-bold text-slate-900">
                              {u.full_name}{" "}
                              {u.is_repeat_suspect && (
                                <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px]">
                                  ⚠️ {toBengaliDigits(u.resets_count_30d)}x রিসেট
                                </span>
                              )}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                              সক্রিয় ডিভাইস: {toBengaliDigits(u.active_devices_count)} • সেশন:{" "}
                              {toBengaliDigits(u.active_sessions_count)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 break-all">
                            {u.email || "-"} {u.phone ? `• ${u.phone}` : ""}
                          </p>
                          {u.devices.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {u.devices.map((d) => (
                                <span
                                  key={d.id}
                                  className={`px-1.5 py-0.5 rounded text-[10px] border ${
                                    d.is_active
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : "bg-slate-100 text-slate-500 border-slate-200"
                                  }`}
                                >
                                  স্লট {d.slot_number}: {d.device_name}
                                </span>
                              ))}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Step 2: Verification Method */}
              <div className="space-y-2">
                <label className="font-bold text-slate-700 block">
                  ২. ভেরিফিকেশন ও অনুমোদন পদ্ধতি
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={policy.require_otp_verification}
                    onClick={() => setResetVerifyMode("STAFF_BYPASS")}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      resetVerifyMode === "STAFF_BYPASS"
                        ? "border-amber-500 bg-amber-50 text-amber-950 font-bold"
                        : "border-slate-200 bg-white text-slate-600 disabled:opacity-40"
                    }`}
                  >
                    <span className="block">⚡ স্টাফ ডিরেক্ট বাইপাস</span>
                    <span className="text-[10px] font-normal text-slate-500">
                      সাপোর্ট কল/টিকিট যাচাইয়ে সরাসরি রিসেট
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResetVerifyMode("OTP_VERIFIED")}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      resetVerifyMode === "OTP_VERIFIED"
                        ? "border-[#0b836c] bg-[#edf7f5] text-[#0b836c] font-bold"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    <span className="block">🔐 OTP ভেরিফাইড রিসেট</span>
                    <span className="text-[10px] font-normal text-slate-500">
                      শিক্ষার্থীর OTP কোড যাচাইসহ রিসেট
                    </span>
                  </button>
                </div>

                {resetVerifyMode === "OTP_VERIFIED" && selectedUser && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700">
                        ঐচ্ছিক লাইভ OTP চ্যালেঞ্জ যাচাই:
                      </span>
                      <button
                        type="button"
                        disabled={sendingOtp}
                        onClick={handleSendStudentOtp}
                        className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                      >
                        <Send className="w-3 h-3" />
                        <span>{sendingOtp ? "পাঠানো হচ্ছে..." : "শিক্ষার্থীকে OTP পাঠান"}</span>
                      </button>
                    </div>
                    {devOtpHint && (
                      <p className="text-[11px] text-emerald-700 font-mono bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                        Dev Preview OTP Code: <strong>{devOtpHint}</strong>
                      </p>
                    )}
                    <input
                      type="text"
                      value={otpCodeInput}
                      onChange={(e) => setOtpCodeInput(e.target.value)}
                      placeholder="শিক্ষার্থীর প্রাপ্ত ৬ সংখ্যার OTP কোড (অথবা ম্যানুয়ালি যাচাইকৃত হলে ফাঁকা রাখুন)"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Step 3: Reason Justification & Templates */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700">
                    ৩. রিসেটের স্পষ্ট কারণ (অপরিবর্তনীয় অডিট নোট)
                  </label>
                  <span className="text-[10px] text-slate-400">
                    ন্যূনতম {toBengaliDigits(policy.require_reason_min_length)} অক্ষর
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REASON_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => setResetReason(tpl)}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-[#edf7f5] hover:text-[#0b836c] text-[10px] font-medium text-slate-700 transition text-left"
                    >
                      + {tpl}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  required
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  placeholder="রিসেটের বিস্তারিত কারণ লিখুন (যেমন: শিক্ষার্থীর পূর্বের ডিভাইসটি নষ্ট হয়েছে এবং টিকিট #৪১২ যাচাই করা হয়েছে)..."
                  className="w-full p-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setExecuteModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={executingReset || !selectedUser}
                  className="px-5 py-2.5 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{executingReset ? "রিসেট হচ্ছে..." : "নিশ্চিত ও রিসেট সম্পন্ন করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Reset RBAC & Anti-Abuse Policy Settings */}
      {policyModalOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 bg-purple-50/40 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 flex items-center gap-2">
                <Settings className="w-4 h-4 text-purple-600" />
                <span>ডিভাইস রিসেট RBAC ও অ্যাবিউজ পলিসি</span>
              </h3>
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePolicy} className="p-4 sm:p-5 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 block">
                      সর্বোচ্চ সক্রিয় ডিভাইস সীমা (ব্যাকএন্ড লক)
                    </span>
                    <span className="text-[11px] text-slate-600 block mt-0.5">
                      একজন পাঠক একসাথে কয়টি ব্রাউজার/অ্যাপ ডিভাইসে লগইন থাকতে পারবেন (১–৫)। ডিসপ্লেতে &ldquo;২ ডিভাইস&rdquo; লেখা থাকলেও ব্যাকএন্ড এই সীমা মেনে চলবে।
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#0b836c] text-white font-bold text-[10px] shrink-0">
                    {toBengaliDigits(policyForm.max_devices_per_user)} ডিভাইস
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() =>
                        setPolicyForm((p) => ({ ...p, max_devices_per_user: n }))
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        policyForm.max_devices_per_user === n
                          ? "bg-[#0b836c] text-white border-[#0b836c] shadow-2xs"
                          : "bg-white text-slate-700 border-slate-200 hover:border-emerald-400"
                      }`}
                    >
                      {toBengaliDigits(n)} ডিভাইস{n === 3 ? " (ডিফল্ট)" : ""}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={policyForm.max_devices_per_user}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(5, Number(e.target.value) || 1));
                      setPolicyForm((p) => ({ ...p, max_devices_per_user: v }));
                    }}
                    className="w-16 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-center"
                    aria-label="সর্বোচ্চ ডিভাইস সংখ্যা"
                  />
                </div>
              </div>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-800 block">
                    সাপোর্ট স্টাফদের রিসেট অনুমতি (RBAC)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    বন্ধ থাকলে শুধুমাত্র সুপারএডমিন ডিভাইস রিসেট করতে পারবেন।
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={policyForm.allow_staff_reset}
                  onChange={(e) =>
                    setPolicyForm((p) => ({ ...p, allow_staff_reset: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#0b836c] mt-0.5"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-800 block">
                    রিসেটের আগে OTP ভেরিফিকেশন বাধ্যতামূলক
                  </span>
                  <span className="text-[11px] text-slate-500">
                    চালু থাকলে স্টাফ বাইপাস বন্ধ হয়ে OTP যাচাই ছাড়া রিসেট ব্লক হবে।
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={policyForm.require_otp_verification}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      require_otp_verification: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#0b836c] mt-0.5"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    মাসিক সোয়াপ সীমা
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={policyForm.monthly_swap_limit ?? 2}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(20, Number(e.target.value) || 1));
                      setPolicyForm((p) => ({
                        ...p,
                        monthly_swap_limit: v,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    ৩০ দিনে অ্যাবিউজ সীমা
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={policyForm.monthly_abuse_threshold}
                    onChange={(e) =>
                      setPolicyForm((p) => ({
                        ...p,
                        monthly_abuse_threshold: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    কারণের ন্যূনতম অক্ষর
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={100}
                    value={policyForm.require_reason_min_length}
                    onChange={(e) =>
                      setPolicyForm((p) => ({
                        ...p,
                        require_reason_min_length: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPolicyModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold disabled:opacity-50"
                >
                  {savingPolicy ? "সংরক্ষণ হচ্ছে..." : "পলিসি সংরক্ষণ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UserResetsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-slate-500 text-sm">
          ডিভাইস রিসেট অডিট কনসোল লোড হচ্ছে...
        </div>
      }
    >
      <UserResetsPageContent />
    </Suspense>
  );
}
