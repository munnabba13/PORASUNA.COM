"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Globe,
  Search,
  Laptop,
  Smartphone,
  Tablet,
  Shield,
  ShieldAlert,
  ChevronRight,
  ChevronLeft,
  LogOut,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  AlertTriangle,
  SlidersHorizontal,
  X,
  Copy,
  Check,
  FileSpreadsheet,
  Printer,
  ArrowUpDown,
  Users,
  Trash2,
  RotateCcw,
  Sparkles,
  CalendarPlus,
  ExternalLink,
  KeyRound,
  Eye,
  Radio,
  Wrench,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import {
  SessionItem,
  SessionCounts,
  SessionUserSummary,
  PaginationMeta,
  formatBengaliDate,
  formatBengaliRelativeTime,
  formatSessionRemaining,
  toBengaliDigits,
} from "@/components/dashboard/users/types";
import { SessionDetailDrawer } from "@/components/dashboard/users/SessionDetailDrawer";

interface ConfirmModalState {
  title: string;
  description: string;
  tone: "danger" | "warning" | "primary";
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

function getDeviceBadge(type: string) {
  if (type === "ANDROID") {
    return {
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
      Icon: Smartphone,
      label: "Android",
    };
  }
  if (type === "IOS") {
    return {
      cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
      Icon: Tablet,
      label: "iOS",
    };
  }
  if (type === "UNLINKED") {
    return {
      cls: "bg-slate-100 text-slate-600 border-slate-200",
      Icon: Globe,
      label: "Unlinked",
    };
  }
  return {
    cls: "bg-blue-50 text-blue-700 border-blue-200",
    Icon: Laptop,
    label: "Web",
  };
}

function getSessionProgressPct(createdAt?: string | null, expiresAt?: string | null): number {
  if (!createdAt || !expiresAt) return 0;
  const start = new Date(createdAt).getTime();
  const end = new Date(expiresAt).getTime();
  const now = Date.now();
  if (end <= start) return 0;
  return Math.max(0, Math.min(100, Math.round(((end - now) / (end - start)) * 100)));
}

function UserSessionsPageContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const initialUserId = searchParams.get("user_id") || "";

  const [viewMode, setViewMode] = useState<"sessions" | "users">("sessions");
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [userSummaries, setUserSummaries] = useState<SessionUserSummary[]>([]);
  const [counts, setCounts] = useState<SessionCounts>({
    filtered: 0,
    total: 0,
    active: 0,
    revoked: 0,
    expired: 0,
    expiring_soon: 0,
    unique_users_active: 0,
    unique_ips_active: 0,
    staff_active: 0,
    orphaned_or_locked_device: 0,
    duplicate_device_sessions: 0,
    multi_session_users: 0,
    by_device_type: { WEB: 0, ANDROID: 0, IOS: 0, UNLINKED: 0 },
    token_lifetime_days: 30,
  });
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [appliedSearch, setAppliedSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [deviceTypeFilter, setDeviceTypeFilter] = useState("ALL");
  const [userRoleFilter, setUserRoleFilter] = useState("ALL");
  const [createdDateFilter, setCreatedDateFilter] = useState("all");
  const [expiresFilter, setExpiresFilter] = useState("all");
  const [userIdFilter, setUserIdFilter] = useState(initialUserId);
  const [ordering, setOrdering] = useState("-created_at");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Drawers, Modals & Feedback
  const [inspectSessionId, setInspectSessionId] = useState<string | null>(null);
  const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
  const [cleanupRunning, setCleanupRunning] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmModalState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const showFeedback = useCallback((text: string, type: "success" | "error") => {
    setFeedbackMsg({ text, type });
    setTimeout(() => {
      setFeedbackMsg((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  // Debounce search typing automatically for smooth mobile UX
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchQuery !== appliedSearch) {
        setPage(1);
        setSelectedIds([]);
        setAppliedSearch(searchQuery);
      }
    }, 380);
    return () => clearTimeout(t);
  }, [searchQuery, appliedSearch]);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (statusFilter !== "ALL") q.set("status", statusFilter);
      if (deviceTypeFilter !== "ALL") q.set("device_type", deviceTypeFilter);
      if (userRoleFilter !== "ALL") q.set("user_role", userRoleFilter);
      if (createdDateFilter !== "all") q.set("created_at_filter", createdDateFilter);
      if (expiresFilter !== "all") q.set("expires_at_filter", expiresFilter);
      if (userIdFilter) q.set("user_id", userIdFilter);
      q.set("ordering", ordering);
      q.set("page", String(page));
      q.set("page_size", String(pageSize));
      q.set("include_summary", "true");

      const res: any = await apiClient.get(`/admin/sessions?${q.toString()}`);
      if (res?.success && res.data) {
        setSessions(res.data.sessions || []);
        if (res.data.counts) setCounts(res.data.counts);
        if (res.data.user_summaries) setUserSummaries(res.data.user_summaries);
        if (res.meta?.pagination) setPagination(res.meta.pagination);
      }
    } catch (err: any) {
      showFeedback(
        err?.message || "সেশন তালিকা লোড করতে সমস্যা হয়েছে।",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [
    appliedSearch,
    statusFilter,
    deviceTypeFilter,
    userRoleFilter,
    createdDateFilter,
    expiresFilter,
    userIdFilter,
    ordering,
    page,
    pageSize,
    showFeedback,
  ]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Optional 30s auto-refresh live monitor
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchSessions();
    }, 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchSessions]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSelectedIds([]);
    setAppliedSearch(searchQuery);
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setAppliedSearch("");
    setStatusFilter("ALL");
    setDeviceTypeFilter("ALL");
    setUserRoleFilter("ALL");
    setCreatedDateFilter("all");
    setExpiresFilter("all");
    setUserIdFilter("");
    setPage(1);
    setSelectedIds([]);
  };

  const activeFilterCount =
    (appliedSearch ? 1 : 0) +
    (statusFilter !== "ALL" ? 1 : 0) +
    (deviceTypeFilter !== "ALL" ? 1 : 0) +
    (userRoleFilter !== "ALL" ? 1 : 0) +
    (createdDateFilter !== "all" ? 1 : 0) +
    (expiresFilter !== "all" ? 1 : 0) +
    (userIdFilter ? 1 : 0);

  const handleSort = (field: string) => {
    setPage(1);
    setOrdering((prev) => (prev === field ? `-${field}` : field));
  };

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1500);
    } catch {}
  };

  const exportSessionRows = (rowsSource: SessionItem[]) => {
    if (rowsSource.length === 0) {
      showFeedback("এক্সপোর্ট করার জন্য কোনো সেশন নেই।", "error");
      return;
    }
    const headers = [
      "সেশন আইডি",
      "ব্যবহারকারী",
      "ইমেইল",
      "ফোন",
      "ডিভাইস",
      "ডিভাইস টাইপ",
      "আইপি অ্যাড্রেস",
      "স্ট্যাটাস",
      "রিফ্রেশ টোকেন হ্যাশ",
      "লগইন সময়",
      "মেয়াদোত্তীর্ণ",
    ];
    const rows = rowsSource.map((s) => [
      s.id,
      s.user_name,
      s.user_email,
      s.user_phone,
      s.device_name,
      s.device_type,
      s.ip_address,
      s.is_revoked ? "Revoked" : s.is_expired ? "Expired" : "Active",
      s.refresh_token_hash || "-",
      formatBengaliDate(s.created_at),
      formatBengaliDate(s.expires_at),
    ]);
    exportToExcelCSV(
      `porasuna-sessions-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showFeedback(`${rowsSource.length} টি সেশনের তথ্য CSV ফাইলে ডাউনলোড হয়েছে।`, "success");
  };

  const runConfirmedAction = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  // Single Session Revoke
  const requestRevokeSingle = (s: SessionItem) => {
    setConfirmState({
      title: "সেশন রিভোক (ফোর্স লগআউট)",
      description: `'${s.user_name}' (${s.device_name} • ${s.ip_address}) এর এই সেশনটি তাৎক্ষণিকভাবে বাতিল করা হবে। ব্যবহারকারীকে পুনরায় লগইন করতে হবে।`,
      tone: "danger",
      confirmLabel: "রিভোক নিশ্চিত করুন",
      onConfirm: async () => {
        try {
          const res: any = await apiClient.post(`/admin/sessions/${s.id}/revoke`, {
            bump_user_ver: false,
          });
          if (res?.success) {
            showFeedback(res.data?.message || "সেশন সফলভাবে রিভোক করা হয়েছে।", "success");
            fetchSessions();
          } else {
            showFeedback(res?.error?.message || "রিভোক ব্যর্থ হয়েছে।", "error");
          }
        } catch (err: any) {
          showFeedback(err?.message || "রিভোক ব্যর্থ হয়েছে।", "error");
        }
      },
    });
  };

  // Single Session Restore
  const handleRestoreSingle = async (s: SessionItem) => {
    try {
      const res: any = await apiClient.post(`/admin/sessions/${s.id}/restore`);
      if (res?.success) {
        showFeedback(res.data?.message || "সেশনটি পুনরায় সক্রিয় হয়েছে।", "success");
        fetchSessions();
      } else {
        showFeedback(res?.error?.message || "পুনঃসক্রিয়করণ ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "পুনঃসক্রিয়করণ ব্যর্থ হয়েছে।", "error");
    }
  };

  // Single Session Delete
  const requestDeleteSingle = (s: SessionItem) => {
    setConfirmState({
      title: "সেশন রেকর্ড স্থায়ীভাবে মুছুন",
      description: `'${s.user_name}' (${s.device_name}) এর সেশন রেকর্ডটি ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলা হবে।`,
      tone: "danger",
      confirmLabel: "স্থায়ীভাবে ডিলিট করুন",
      onConfirm: async () => {
        try {
          const res: any = await apiClient.delete(`/admin/sessions/${s.id}`);
          if (res?.success) {
            showFeedback(res.data?.message || "সেশন রেকর্ড মুছে ফেলা হয়েছে।", "success");
            setSelectedIds((prev) => prev.filter((id) => id !== s.id));
            fetchSessions();
          } else {
            showFeedback(res?.error?.message || "ডিলিট ব্যর্থ হয়েছে।", "error");
          }
        } catch (err: any) {
          showFeedback(err?.message || "ডিলিট ব্যর্থ হয়েছে।", "error");
        }
      },
    });
  };

  // Force logout all sessions of a user
  const requestForceLogoutUser = (userId: string, userLabel: string, activeCnt: number) => {
    setConfirmState({
      title: "ইউজারের সকল সেশন ফোর্স লগআউট",
      description: `'${userLabel}' এর বর্তমানে ${activeCnt} টি সক্রিয় সেশন রয়েছে। সবগুলো সেশন ও JWT অ্যাক্সেস টোকেন তাৎক্ষণিকভাবে বাতিল করা হবে।`,
      tone: "danger",
      confirmLabel: "সব সেশন লগআউট করুন",
      onConfirm: async () => {
        try {
          const res: any = await apiClient.post(`/admin/users/${userId}/force-logout`);
          if (res?.success) {
            showFeedback(res.data?.message || "সব সেশন ফোর্স লগআউট হয়েছে।", "success");
            fetchSessions();
          } else {
            showFeedback(res?.error?.message || "ফোর্স লগআউট ব্যর্থ হয়েছে।", "error");
          }
        } catch (err: any) {
          showFeedback(err?.message || "ফোর্স লগআউট ব্যর্থ হয়েছে।", "error");
        }
      },
    });
  };

  // Session Hygiene / Cleanup
  const handleRunCleanup = async (mode: string) => {
    setCleanupRunning(mode);
    try {
      const res: any = await apiClient.post("/admin/sessions/cleanup", { mode });
      if (res?.success) {
        showFeedback(res.data?.message || "সেশন ক্লিনআপ সম্পন্ন হয়েছে।", "success");
        setCleanupModalOpen(false);
        setSelectedIds([]);
        fetchSessions();
      } else {
        showFeedback(res?.error?.message || "ক্লিনআপ ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "ক্লিনআপ ব্যর্থ হয়েছে।", "error");
    } finally {
      setCleanupRunning(null);
    }
  };

  // Bulk Selection & Actions
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(sessions.map((s) => s.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const executeBulkAction = async (actionName: string) => {
    if (!actionName || selectedIds.length === 0) return;
    if (actionName === "export_selected") {
      const selectedRows = sessions.filter((s) => selectedIds.includes(s.id));
      exportSessionRows(selectedRows);
      setBulkAction("");
      return;
    }

    const doRun = async () => {
      setIsBulkRunning(true);
      try {
        const res: any = await apiClient.post("/admin/sessions/bulk-action", {
          session_ids: selectedIds,
          action: actionName,
        });
        if (res?.success) {
          showFeedback(res.data?.message || "বাল্ক অ্যাকশন সম্পন্ন হয়েছে!", "success");
          setSelectedIds([]);
          setBulkAction("");
          fetchSessions();
        } else {
          showFeedback(res?.error?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
        }
      } catch (err: any) {
        showFeedback(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
      } finally {
        setIsBulkRunning(false);
      }
    };

    if (actionName === "delete" || actionName === "revoke_user_all" || actionName === "revoke") {
      const labelMap: Record<string, { title: string; desc: string; btn: string }> = {
        revoke: {
          title: `নির্বাচিত ${selectedIds.length} টি সেশন রিভোক`,
          desc: "নির্বাচিত সকল সেশন তাৎক্ষণিকভাবে লগআউট হয়ে যাবে।",
          btn: "রিভোক নিশ্চিত করুন",
        },
        revoke_user_all: {
          title: "সংশ্লিষ্ট ইউজারদের সব সেশন ফোর্স লগআউট",
          desc: `নির্বাচিত ${selectedIds.length} টি সেশনের মালিক ইউজারদের সব সক্রিয় সেশন ও JWT টোকেন বাতিল করা হবে।`,
          btn: "সব লগআউট করুন",
        },
        delete: {
          title: `নির্বাচিত ${selectedIds.length} টি সেশন ডিলিট`,
          desc: "এই সেশন রেকর্ডগুলো ডাটাবেজ থেকে স্থায়ীভাবে মুছে যাবে।",
          btn: "স্থায়ীভাবে ডিলিট করুন",
        },
      };
      const meta = labelMap[actionName];
      setConfirmState({
        title: meta.title,
        description: meta.desc,
        tone: "danger",
        confirmLabel: meta.btn,
        onConfirm: doRun,
      });
      return;
    }

    await doRun();
  };

  const currentYear = new Date().getFullYear();

  const filterSelects = (
    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto text-xs">
      <select
        value={deviceTypeFilter}
        onChange={(e) => {
          setDeviceTypeFilter(e.target.value);
          setPage(1);
          setSelectedIds([]);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="ALL">সকল ডিভাইস</option>
        <option value="WEB">ওয়েব (Web)</option>
        <option value="ANDROID">অ্যান্ড্রয়েড (Android)</option>
        <option value="IOS">আইওএস (iOS)</option>
        <option value="UNLINKED">আনলিংকড (Unlinked)</option>
      </select>

      <select
        value={userRoleFilter}
        onChange={(e) => {
          setUserRoleFilter(e.target.value);
          setPage(1);
          setSelectedIds([]);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="ALL">সকল ব্যবহারকারী</option>
        <option value="STAFF">অ্যাডমিন / স্টাফ</option>
        <option value="CUSTOMER">শিক্ষার্থী / গ্রাহক</option>
      </select>

      <select
        value={expiresFilter}
        onChange={(e) => {
          setExpiresFilter(e.target.value);
          setPage(1);
          setSelectedIds([]);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="all">মেয়াদ: সকল</option>
        <option value="valid">বৈধ সেশন</option>
        <option value="24h">২৪ ঘণ্টার মধ্যে শেষ</option>
        <option value="7days">৭ দিনের মধ্যে শেষ</option>
        <option value="expired">মেয়াদোত্তীর্ণ</option>
      </select>

      <select
        value={ordering}
        onChange={(e) => {
          setOrdering(e.target.value);
          setPage(1);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="-created_at">সর্বশেষ লগইন</option>
        <option value="created_at">পুরোনো লগইন</option>
        <option value="expires_at">শীঘ্রই মেয়াদ শেষ</option>
        <option value="-expires_at">দীর্ঘ মেয়াদ আগে</option>
        <option value="user__email">ইউজার (A-Z)</option>
        <option value="ip_address">আইপি অ্যাড্রেস</option>
      </select>

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={handleResetFilters}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-600 hover:bg-blue-50 transition"
        >
          রিসেট
        </button>
      )}
    </div>
  );

  return (
    <div className="p-3 sm:p-5 lg:p-7 space-y-4 sm:space-y-5 flex-1 min-w-0 pb-24 md:pb-8">
      {/* Toast Feedback */}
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

      {/* Header Banner (100% Migrated — Zero localhost Django links) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0b836c] via-emerald-500 to-indigo-600" />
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
            <span className="text-[#0b836c]">ইউজার সেশনসমূহ</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 flex items-center gap-2 leading-snug">
              <div className="p-2 rounded-xl bg-gradient-to-br from-[#0b836c] to-teal-700 text-white shadow-xs shrink-0">
                <Globe className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span>ইউজার সেশন ও লাইভ টোকেন কন্ট্রোল</span>
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              ● {toBengaliDigits(counts.active)} লাইভ
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2]">
              JWT {toBengaliDigits(counts.token_lifetime_days)} দিন
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-1">
            সক্রিয় JWT রিফ্রেশ টোকেন, আইপি ট্র্যাকিং, সেশন মেয়াদ সম্পাদনা, হাইজিন ক্লিনআপ ও রিমোট ফোর্স লগআউট অডিট।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0 print:hidden">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
              autoRefresh
                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                : "border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
            title="প্রতি ৩০ সেকেন্ডে অটো রিফ্রেশ"
          >
            <Radio className={`w-3.5 h-3.5 ${autoRefresh ? "animate-pulse" : ""}`} />
            <span className="hidden sm:inline">{autoRefresh ? "লাইভ মনিটর ON" : "লাইভ মনিটর"}</span>
          </button>

          <button
            type="button"
            onClick={fetchSessions}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
            title="রিফ্রেশ করুন"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? "animate-spin text-[#0b836c]" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={() => exportSessionRows(sessions)}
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
            <span className="hidden sm:inline">প্রিন্ট</span>
          </button>

          <button
            type="button"
            onClick={() => setCleanupModalOpen(true)}
            className="flex-1 sm:flex-none justify-center px-3.5 py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm shadow-[#0b836c]/30 transition"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>সেশন ক্লিনআপ</span>
          </button>
        </div>
      </div>

      {/* Security Anomaly & Duplicate Alert Banners */}
      {(counts.orphaned_or_locked_device > 0 || counts.duplicate_device_sessions > 0) && (
        <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 border border-amber-300 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-xs sm:text-sm text-amber-950">
                সেশন নিরাপত্তা ও হাইজিন সতর্কতা
              </h3>
              <p className="text-[11px] sm:text-xs text-amber-800 mt-0.5">
                {counts.orphaned_or_locked_device > 0 && (
                  <span>
                    লক করা ডিভাইসের সাথে{" "}
                    <strong>{toBengaliDigits(counts.orphaned_or_locked_device)} টি সক্রিয় সেশন</strong> যুক্ত আছে।{" "}
                  </span>
                )}
                {counts.duplicate_device_sessions > 0 && (
                  <span>
                    একই ডিভাইসে{" "}
                    <strong>{toBengaliDigits(counts.duplicate_device_sessions)} টি অতিরিক্ত ডুপ্লিকেট সেশন</strong> সক্রিয় রয়েছে।
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {counts.orphaned_or_locked_device > 0 && (
              <button
                type="button"
                onClick={() => handleRunCleanup("lock_orphaned")}
                disabled={cleanupRunning !== null}
                className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
              >
                লকড ডিভাইস সেশন রিভোক
              </button>
            )}
            {counts.duplicate_device_sessions > 0 && (
              <button
                type="button"
                onClick={() => handleRunCleanup("deduplicate_device")}
                disabled={cleanupRunning !== null}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>ডুপ্লিকেট ক্লিন করুন</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4 Vibrant Mobile-First KPI Cards (2x2 on phones, 4-col on lg) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 print:hidden">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("ALL");
            setPage(1);
          }}
          className="text-left bg-gradient-to-br from-[#0b836c] to-teal-700 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2 hover:brightness-105 transition"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-emerald-100 truncate">
              মোট ডাটাবেজ সেশন
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.total)} টি
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              Web:{toBengaliDigits(counts.by_device_type?.WEB ?? 0)} • And:{toBengaliDigits(counts.by_device_type?.ANDROID ?? 0)} • iOS:{toBengaliDigits(counts.by_device_type?.IOS ?? 0)}
            </span>
          </div>
          <Globe className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("ACTIVE");
            setPage(1);
          }}
          className="text-left bg-gradient-to-br from-emerald-600 to-green-700 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2 hover:brightness-105 transition"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-emerald-100 truncate">
              সক্রিয় সেশন (Active)
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.active)} টি
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              ● {toBengaliDigits(counts.unique_users_active)} ইউজার • {toBengaliDigits(counts.unique_ips_active)} আইপি
            </span>
          </div>
          <CheckCircle2 className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("REVOKED");
            setPage(1);
          }}
          className="text-left bg-gradient-to-br from-slate-700 to-slate-900 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2 hover:brightness-105 transition"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-300 truncate">
              রিভোকড ও মেয়াদ শেষ
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.revoked + counts.expired)} টি
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/15 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              রিভোক: {toBengaliDigits(counts.revoked)} • মেয়াদ শেষ: {toBengaliDigits(counts.expired)}
            </span>
          </div>
          <XCircle className="w-6 h-6 sm:w-9 sm:h-9 text-white/25 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (counts.orphaned_or_locked_device > 0) {
              setStatusFilter("LOCKED_DEVICE");
            } else if (counts.expiring_soon > 0) {
              setStatusFilter("EXPIRING_SOON");
            } else {
              setUserRoleFilter((prev) => (prev === "STAFF" ? "ALL" : "STAFF"));
            }
            setPage(1);
          }}
          className={`text-left bg-gradient-to-br rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2 hover:brightness-105 transition ${
            counts.orphaned_or_locked_device > 0
              ? "from-amber-500 to-rose-600"
              : "from-indigo-600 to-purple-700"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-white/85 truncate">
              স্টাফ সেশন ও সতর্কতা
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.staff_active)} স্টাফ
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              শীঘ্রই শেষ: {toBengaliDigits(counts.expiring_soon)} • কনফ্লিক্ট: {toBengaliDigits(counts.orphaned_or_locked_device)}
            </span>
          </div>
          <Shield className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </button>
      </div>

      {/* View Mode Switcher + Related Section Links */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-1.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-1 overflow-x-auto text-xs font-semibold">
          <button
            type="button"
            onClick={() => setViewMode("sessions")}
            className={`px-3.5 py-2 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
              viewMode === "sessions"
                ? "bg-[#0b836c] text-white shadow-xs font-bold"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>সেশন তালিকা ({toBengaliDigits(counts.filtered)})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("users")}
            className={`px-3.5 py-2 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
              viewMode === "users"
                ? "bg-[#0b836c] text-white shadow-xs font-bold"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>ইউজার ভিত্তিক ওভারভিউ ({toBengaliDigits(userSummaries.length)})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-1.5 pb-1 sm:pb-0 overflow-x-auto text-[11px] font-semibold">
          <Link
            href="/dashboard/users"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <Users className="w-3 h-3" />
            <span>সকল ইউজার</span>
          </Link>
          <Link
            href="/dashboard/users/devices"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <Smartphone className="w-3 h-3" />
            <span>নিবন্ধিত ডিভাইস</span>
          </Link>
          <Link
            href="/dashboard/users/otp"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <KeyRound className="w-3 h-3" />
            <span>ওটিপি লগ</span>
          </Link>
          <Link
            href="/dashboard/settings/audit"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <ShieldAlert className="w-3 h-3" />
            <span>অডিট লগ</span>
          </Link>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* VIEW 1: SESSIONS LIST WITH COMPLETE DJANGO ADMIN FILTERING            */}
      {/* ==================================================================== */}
      {viewMode === "sessions" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          {/* Search Bar & Desktop Filters / Mobile Filter Toggle */}
          <div className="p-3 sm:p-3.5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 print:hidden">
            <div className="flex items-center gap-2 w-full lg:w-[420px] min-w-0">
              <form
                onSubmit={handleSearchSubmit}
                className="flex-1 flex items-center gap-1.5 min-w-0"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="ইউজার, ফোন, আইপি, ডিভাইস বা টোকেন হ্যাশ..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 sm:py-1.5 text-sm sm:text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0b836c] bg-slate-50/50"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setAppliedSearch("");
                        setPage(1);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2 sm:py-1.5 bg-[#0b836c] hover:bg-[#086c59] text-white text-xs font-bold rounded-lg transition shrink-0 whitespace-nowrap"
                >
                  খুঁজুন
                </button>
              </form>

              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className={`md:hidden px-3 py-2 rounded-lg border text-xs font-bold flex items-center gap-1 shrink-0 transition ${
                  mobileFiltersOpen || activeFilterCount > 0
                    ? "bg-purple-600 text-white border-purple-600"
                    : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>ফিল্টার</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-white/25 text-[10px]">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            <div className="hidden md:flex">{filterSelects}</div>
          </div>

          {/* Mobile Collapsible Filters */}
          {mobileFiltersOpen && (
            <div className="md:hidden p-3 bg-slate-50/70 border-b border-slate-100 print:hidden">
              {filterSelects}
            </div>
          )}

          {/* Quick Status Pills (Touch-scrollable on phones) */}
          <div className="px-3 sm:px-4 py-2 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto text-[11px] font-semibold print:hidden">
            {[
              { key: "ALL", label: `সকল (${toBengaliDigits(counts.total)})` },
              { key: "ACTIVE", label: `● সক্রিয় (${toBengaliDigits(counts.active)})` },
              { key: "EXPIRING_SOON", label: `শীঘ্রই শেষ (${toBengaliDigits(counts.expiring_soon)})` },
              { key: "EXPIRED", label: `মেয়াদোত্তীর্ণ (${toBengaliDigits(counts.expired)})` },
              { key: "REVOKED", label: `রিভোকড (${toBengaliDigits(counts.revoked)})` },
              ...(counts.orphaned_or_locked_device > 0
                ? [{ key: "LOCKED_DEVICE", label: `⚠️ লকড ডিভাইস (${toBengaliDigits(counts.orphaned_or_locked_device)})` }]
                : []),
            ].map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => {
                  setStatusFilter(st.key);
                  setPage(1);
                  setSelectedIds([]);
                }}
                className={`px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 transition ${
                  statusFilter === st.key
                    ? "bg-[#0b836c] text-white border-[#0b836c] font-bold shadow-2xs"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Django Admin Date Hierarchy Chips (created_at) */}
          <div className="px-3 sm:px-4 py-2 border-b border-slate-100 bg-slate-50/30 flex items-center gap-1.5 sm:gap-2 text-xs text-slate-600 overflow-x-auto print:hidden">
            <span className="font-semibold text-slate-500 shrink-0 text-[11px]">
              লগইনের সময় (created_at):
            </span>
            {[
              { key: "all", label: "সকল" },
              { key: "today", label: "আজ" },
              { key: "7days", label: "শেষ ৭ দিন" },
              { key: "this_month", label: "এই মাস" },
              { key: "this_year", label: String(currentYear) },
            ].map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => {
                  setCreatedDateFilter(d.key);
                  setPage(1);
                  setSelectedIds([]);
                }}
                className={`px-2.5 py-1 sm:py-0.5 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition ${
                  createdDateFilter === d.key
                    ? "bg-[#edf7f5] text-[#0b836c] font-bold border border-[#a9ddd2]"
                    : "hover:bg-slate-100"
                }`}
              >
                {d.label}
              </button>
            ))}

            {userIdFilter && (
              <button
                type="button"
                onClick={() => {
                  setUserIdFilter("");
                  setPage(1);
                }}
                className="ml-auto px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold flex items-center gap-1 shrink-0"
              >
                <span>ইউজার ফিল্টার চালু</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Django Admin Bulk Action Bar */}
          <div className="p-3 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-slate-700 shrink-0">কাজ:</span>
                <select
                  value={bulkAction}
                  onChange={(e) => setBulkAction(e.target.value)}
                  className="w-full sm:w-72 min-w-0 max-w-full px-3 py-2 sm:py-1.5 border border-slate-300 rounded-lg text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
                >
                  <option value="">- বাল্ক অ্যাকশন নির্বাচন করুন -</option>
                  <option value="revoke">নির্বাচিত সেশন রিভোক করুন (Logout)</option>
                  <option value="restore">পুনরায় সক্রিয় করুন (Restore)</option>
                  <option value="extend_7d">মেয়াদ +৭ দিন বাড়ান</option>
                  <option value="extend_30d">মেয়াদ +৩০ দিন বাড়ান</option>
                  <option value="revoke_user_all">সংশ্লিষ্ট ইউজারের সব সেশন ফোর্স লগআউট</option>
                  <option value="export_selected">নির্বাচিত সেশন CSV এক্সপোর্ট</option>
                  <option value="delete">স্থায়ীভাবে ডিলিট করুন (Delete)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => executeBulkAction(bulkAction)}
                disabled={isBulkRunning || !bulkAction || selectedIds.length === 0}
                className={`w-full sm:w-auto px-4 py-2 sm:py-1.5 rounded-lg font-bold text-xs shadow-2xs transition ${
                  selectedIds.length > 0 && bulkAction
                    ? "bg-[#0b836c] hover:bg-[#086c59] text-white cursor-pointer"
                    : "bg-slate-200 text-slate-400 cursor-not-allowed"
                }`}
              >
                {isBulkRunning ? "চলছে..." : "Run"}
              </button>
            </div>

            <span className="text-[11px] text-slate-500 font-medium self-end sm:self-auto shrink-0">
              {toBengaliDigits(selectedIds.length)} / {toBengaliDigits(sessions.length)} নির্বাচিত
            </span>
          </div>

          {/* Mobile Touch Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100 print:hidden">
            {sessions.length > 0 && !loading && (
              <div className="px-3.5 py-2.5 bg-slate-50/70 flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sessions.length > 0 && selectedIds.length === sessions.length}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] w-4 h-4 cursor-pointer"
                  />
                  <span>সকল সেশন সিলেক্ট করুন</span>
                </label>
                <span className="text-[11px] text-slate-500 font-semibold">
                  {toBengaliDigits(sessions.length)} টি
                </span>
              </div>
            )}

            {loading ? (
              <div className="py-10 text-center text-slate-400 text-xs">
                <RefreshCw className="w-5 h-5 animate-spin text-[#0b836c] mx-auto mb-2" />
                সেশন ডাটা লোড হচ্ছে...
              </div>
            ) : sessions.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-xs px-4">
                নির্বাচিত ফিল্টারে কোনো সেশন পাওয়া যায়নি।
              </div>
            ) : (
              sessions.map((s) => {
                const isSelected = selectedIds.includes(s.id);
                const { cls, Icon: DevIcon } = getDeviceBadge(s.device_type);
                const pct = getSessionProgressPct(s.created_at, s.expires_at);
                const remainingLabel = formatSessionRemaining(
                  s.remaining_seconds,
                  s.is_revoked,
                  s.is_expired
                );

                return (
                  <div
                    key={s.id}
                    className={`p-3.5 space-y-2.5 text-xs ${
                      isSelected
                        ? "bg-[#edf7f5]/80"
                        : s.device_is_active === false && !s.is_revoked
                        ? "bg-amber-50/50"
                        : "bg-white"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelect(s.id)}
                        className="mt-1 rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] w-5 h-5 cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        {/* User + Status Row */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setInspectSessionId(s.id)}
                                className="font-bold text-sm text-slate-900 hover:text-[#0b836c] truncate text-left"
                              >
                                {s.user_name}
                              </button>
                              {(s.user_is_superuser || s.user_is_staff) && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
                                  {s.user_is_superuser ? "Admin" : "Staff"}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono text-blue-600 break-all">
                              {s.user_email}
                            </p>
                            {s.user_phone && s.user_phone !== "-" && (
                              <p className="text-[10px] font-mono text-slate-400">
                                {s.user_phone}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            {s.is_revoked ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <XCircle className="w-3 h-3 text-rose-600" />
                                রিভোকড
                              </span>
                            ) : s.is_expired ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                <Clock className="w-3 h-3 text-slate-500" />
                                মেয়াদ শেষ
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                সক্রিয়
                              </span>
                            )}
                            {s.device_is_active === false && !s.is_revoked && !s.is_expired && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                ⚠️ ডিভাইস লকড
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Device & IP Badges */}
                        <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[10px]">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-bold ${cls}`}
                          >
                            <DevIcon className="w-3 h-3" />
                            <span className="truncate max-w-[130px]">{s.device_name}</span>
                          </span>
                          {s.device_slot && (
                            <span className="px-1.5 py-0.5 rounded font-mono font-bold bg-slate-100 text-slate-700">
                              স্লট {s.device_slot}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyText(`ip-${s.id}`, s.ip_address)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 border border-slate-200 font-mono text-slate-600"
                          >
                            <span>{s.ip_address}</span>
                            {copiedId === `ip-${s.id}` ? (
                              <Check className="w-2.5 h-2.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-2.5 h-2.5 opacity-60" />
                            )}
                          </button>
                        </div>

                        {/* Token Hash Pill */}
                        {s.refresh_token_hash_short && (
                          <div className="flex items-center gap-1.5 mt-1.5 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200/70">
                            <KeyRound className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="font-mono text-[10px] text-slate-500 truncate flex-1">
                              Hash: {s.refresh_token_hash_short}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(`h-${s.id}`, s.refresh_token_hash || "")
                              }
                              className="p-0.5 text-slate-400 hover:text-slate-700"
                            >
                              {copiedId === `h-${s.id}` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        )}

                        {/* Lifetime Timeline */}
                        <div className="mt-2 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
                            <span>
                              লগইন: {formatBengaliDate(s.created_at)} ({formatBengaliRelativeTime(s.created_at)})
                            </span>
                            <span className="font-bold text-[#0b836c]">{remainingLabel}</span>
                          </div>
                          {!s.is_revoked && !s.is_expired && (
                            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  s.is_expiring_soon ? "bg-amber-500" : "bg-[#0b836c]"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Thumb-friendly Action Row */}
                        <div className="flex items-center gap-1.5 mt-2.5">
                          <button
                            type="button"
                            onClick={() => setInspectSessionId(s.id)}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 text-[11px] font-bold flex items-center justify-center gap-1 transition"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>বিস্তারিত</span>
                          </button>

                          {!s.is_revoked && !s.is_expired ? (
                            <button
                              type="button"
                              onClick={() => requestRevokeSingle(s)}
                              className="flex-1 py-2 px-2.5 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold flex items-center justify-center gap-1 transition"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>রিভোক</span>
                            </button>
                          ) : s.is_revoked && !s.is_expired ? (
                            <button
                              type="button"
                              onClick={() => handleRestoreSingle(s)}
                              className="flex-1 py-2 px-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1 transition"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>সক্রিয় করুন</span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => requestDeleteSingle(s)}
                            className="p-2 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 hover:bg-rose-50 hover:text-rose-600 transition"
                            title="সেশন ডিলিট"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Sortable Data Table (>= md & Print) */}
          <div className="overflow-x-auto hidden md:block print:block">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200/90 text-[11px] font-bold text-slate-700 select-none">
                <tr>
                  <th className="py-3 px-3 w-8 print:hidden">
                    <input
                      type="checkbox"
                      checked={sessions.length > 0 && selectedIds.length === sessions.length}
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] cursor-pointer"
                    />
                  </th>
                  <th
                    onClick={() => handleSort("user__email")}
                    className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                  >
                    <div className="flex items-center gap-1">
                      <span>ব্যবহারকারী (User)</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("device__device_name")}
                    className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                  >
                    <div className="flex items-center gap-1">
                      <span>ডিভাইস ও ব্রাউজার</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("ip_address")}
                    className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                  >
                    <div className="flex items-center gap-1">
                      <span>আইপি ও টোকেন হ্যাশ</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("is_revoked")}
                    className="py-3 px-3 text-center cursor-pointer hover:text-[#0b836c] transition"
                  >
                    স্ট্যাটাস
                  </th>
                  <th
                    onClick={() => handleSort("created_at")}
                    className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                  >
                    <div className="flex items-center gap-1">
                      <span>লগইন সময়</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("expires_at")}
                    className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                  >
                    <div className="flex items-center gap-1">
                      <span>মেয়াদোত্তীর্ণ (Expires)</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </div>
                  </th>
                  <th className="py-3 px-3 text-right print:hidden">অ্যাকশন</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin text-[#0b836c]" />
                        <span>সেশন ডাটা লোড হচ্ছে...</span>
                      </div>
                    </td>
                  </tr>
                ) : sessions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      নির্বাচিত ফিল্টারে কোনো সেশন পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => {
                    const isSelected = selectedIds.includes(s.id);
                    const { cls, Icon: DevIcon, label: devLabel } = getDeviceBadge(
                      s.device_type
                    );
                    const pct = getSessionProgressPct(s.created_at, s.expires_at);

                    return (
                      <tr
                        key={s.id}
                        className={`transition ${
                          isSelected
                            ? "bg-[#edf7f5]/70"
                            : s.device_is_active === false && !s.is_revoked
                            ? "bg-amber-50/40 hover:bg-amber-50/70"
                            : "hover:bg-slate-50/70"
                        }`}
                      >
                        <td className="py-3 px-3 print:hidden">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(s.id)}
                            className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] cursor-pointer"
                          />
                        </td>

                        {/* User */}
                        <td className="py-3 px-3">
                          <div className="flex flex-col">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setInspectSessionId(s.id)}
                                className="font-bold text-slate-900 hover:text-[#0b836c] text-left"
                              >
                                {s.user_name}
                              </button>
                              {(s.user_is_superuser || s.user_is_staff) && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
                                  {s.user_is_superuser ? "Superuser" : "Staff"}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-mono text-blue-600">
                              {s.user_email}
                            </span>
                            {s.user_phone && s.user_phone !== "-" && (
                              <span className="text-[10px] font-mono text-slate-400">
                                {s.user_phone}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Device */}
                        <td className="py-3 px-3">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${cls}`}
                              >
                                <DevIcon className="w-3 h-3" />
                                {devLabel}
                              </span>
                              <span className="font-semibold text-slate-800 truncate max-w-[165px]">
                                {s.device_name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                              {s.device_slot && (
                                <span className="font-mono font-semibold text-slate-600">
                                  স্লট {s.device_slot}
                                </span>
                              )}
                              {s.device_is_active === false && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-bold">
                                  ডিভাইস লকড
                                </span>
                              )}
                              {s.user_agent && s.user_agent !== s.device_name && (
                                <span className="truncate max-w-[140px]" title={s.user_agent}>
                                  • {s.user_agent}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* IP & Hash */}
                        <td className="py-3 px-3">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-[11px] font-semibold text-slate-700">
                                {s.ip_address}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(`ip-${s.id}`, s.ip_address)}
                                className="p-0.5 text-slate-400 hover:text-slate-700 print:hidden"
                                title="আইপি কপি করুন"
                              >
                                {copiedId === `ip-${s.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            {s.refresh_token_hash_short && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(`h-${s.id}`, s.refresh_token_hash || "")
                                }
                                className="text-[10px] font-mono text-slate-400 hover:text-slate-700 text-left flex items-center gap-1"
                                title={s.refresh_token_hash}
                              >
                                <span>{s.refresh_token_hash_short}</span>
                                {copiedId === `h-${s.id}` && (
                                  <Check className="w-2.5 h-2.5 text-emerald-600" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-3 text-center">
                          {s.is_revoked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <XCircle className="w-3 h-3 text-rose-600" />
                              রিভোকড
                            </span>
                          ) : s.is_expired ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              <Clock className="w-3 h-3 text-slate-500" />
                              মেয়াদ শেষ
                            </span>
                          ) : (
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                সক্রিয়
                              </span>
                              {s.is_expiring_soon && (
                                <span className="text-[9px] font-bold text-amber-700">
                                  শীঘ্রই শেষ
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Created At */}
                        <td className="py-3 px-3 text-[11px] whitespace-nowrap">
                          <p className="text-slate-700 font-medium">
                            {formatBengaliDate(s.created_at)}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {formatBengaliRelativeTime(s.created_at)}
                          </p>
                        </td>

                        {/* Expires At */}
                        <td className="py-3 px-3 text-[11px] whitespace-nowrap">
                          <p className="text-slate-700 font-medium">
                            {formatBengaliDate(s.expires_at)}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] font-semibold text-[#0b836c]">
                              {formatSessionRemaining(
                                s.remaining_seconds,
                                s.is_revoked,
                                s.is_expired
                              )}
                            </span>
                            {!s.is_revoked && !s.is_expired && (
                              <div className="w-12 h-1 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    s.is_expiring_soon ? "bg-amber-500" : "bg-[#0b836c]"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Action */}
                        <td className="py-3 px-3 text-right print:hidden">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setInspectSessionId(s.id)}
                              className="px-2 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 text-[11px] font-bold transition"
                              title="বিস্তারিত দেখুন ও এডিট করুন"
                            >
                              বিস্তারিত
                            </button>

                            {!s.is_revoked && !s.is_expired ? (
                              <button
                                type="button"
                                onClick={() => requestRevokeSingle(s)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition"
                                title="সেশন রিভোক (লগআউট) করুন"
                              >
                                <LogOut className="w-3 h-3" />
                                <span>রিভোক</span>
                              </button>
                            ) : s.is_revoked && !s.is_expired ? (
                              <button
                                type="button"
                                onClick={() => handleRestoreSingle(s)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition"
                                title="পুনরায় সক্রিয় করুন"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>সক্রিয়</span>
                              </button>
                            ) : null}

                            <button
                              type="button"
                              onClick={() => requestDeleteSingle(s)}
                              className="p-1.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition"
                              title="সেশন রেকর্ড ডিলিট করুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination & Footer Summary */}
          <div className="p-3.5 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700">
                {toBengaliDigits(sessions.length)} টি প্রদর্শিত (মোট ম্যাচিং:{" "}
                {toBengaliDigits(counts.filtered)})
              </span>
              <span className="text-[11px] text-slate-400">
                • ডেটাবেজ মোট: {toBengaliDigits(counts.total)} টি • টোকেন লাইফটাইম:{" "}
                {toBengaliDigits(counts.token_lifetime_days)} দিন
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 print:hidden">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2.5 py-1.5 sm:py-1 border border-slate-200 rounded-lg bg-white text-sm sm:text-[11px] font-semibold"
              >
                <option value={10}>১০ / পেজ</option>
                <option value={25}>২৫ / পেজ</option>
                <option value={50}>৫০ / পেজ</option>
                <option value={100}>১০০ / পেজ</option>
              </select>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-2 sm:p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-bold px-2">
                  পৃষ্ঠা {toBengaliDigits(pagination.page)} /{" "}
                  {toBengaliDigits(pagination.total_pages)}
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.total_pages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.total_pages, p + 1))
                  }
                  className="p-2 sm:p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW 2: BY-USER SESSION OVERVIEW                                     */}
      {/* ==================================================================== */}
      {viewMode === "users" && (
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin text-[#0b836c] mx-auto mb-2" />
              ইউজার ভিত্তিক সেশন সারসংক্ষেপ লোড হচ্ছে...
            </div>
          ) : userSummaries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              কোনো ইউজার সেশন পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {userSummaries.map((us) => (
                <div
                  key={us.user_id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs space-y-3 ${
                    us.has_locked_device_session
                      ? "border-amber-300 ring-1 ring-amber-200/70"
                      : "border-slate-200/90"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-sm text-slate-900 truncate">
                          {us.user_name}
                        </h3>
                        {(us.is_superuser || us.is_staff) && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
                            {us.is_superuser ? "Superuser" : "Staff"}
                          </span>
                        )}
                        {us.has_duplicate_device_session && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800">
                            ডুপ্লিকেট সেশন
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-blue-600 break-all">
                        {us.user_email}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {us.user_phone} • {toBengaliDigits(us.unique_ips.length)} টি আইপি • সর্বশেষ:{" "}
                        {formatBengaliRelativeTime(us.latest_login_at)}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                          us.active_count > 0
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {toBengaliDigits(us.active_count)} সক্রিয় / মোট{" "}
                        {toBengaliDigits(us.total_count)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        রিভোক: {toBengaliDigits(us.revoked_count)} • মেয়াদ শেষ:{" "}
                        {toBengaliDigits(us.expired_count)}
                      </span>
                    </div>
                  </div>

                  {/* Sessions inside User Card */}
                  <div className="space-y-2">
                    {us.sessions.slice(0, 5).map((ss) => {
                      const { cls, Icon: DevIcon } = getDeviceBadge(ss.device_type);
                      return (
                        <div
                          key={ss.id}
                          onClick={() => setInspectSessionId(ss.id)}
                          className="p-2.5 rounded-xl border border-slate-200 hover:border-[#0b836c] bg-slate-50/50 cursor-pointer flex items-center justify-between gap-2 text-xs transition"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`p-1.5 rounded-lg border shrink-0 ${cls}`}>
                              <DevIcon className="w-3.5 h-3.5" />
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 truncate">
                                {ss.device_name}
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono truncate">
                                {ss.ip_address} • {formatBengaliDate(ss.created_at)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              ss.is_revoked
                                ? "bg-rose-100 text-rose-700"
                                : ss.is_expired
                                ? "bg-slate-200 text-slate-600"
                                : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {ss.is_revoked
                              ? "রিভোকড"
                              : ss.is_expired
                              ? "মেয়াদ শেষ"
                              : "সক্রিয়"}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Per-User Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {us.active_count > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          requestForceLogoutUser(us.user_id, us.user_email, us.active_count)
                        }
                        className="flex-1 py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center justify-center gap-1 transition"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>সব ফোর্স লগআউট</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setUserIdFilter(us.user_id);
                        setViewMode("sessions");
                        setPage(1);
                      }}
                      className="flex-1 py-2 px-3 rounded-xl bg-[#edf7f5] hover:bg-[#d2ede7] text-[#0b836c] border border-[#a9ddd2] text-xs font-bold flex items-center justify-center gap-1 transition"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>সব সেশন দেখুন</span>
                    </button>
                    <Link
                      href={`/dashboard/users?search=${encodeURIComponent(us.user_email)}`}
                      className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition"
                    >
                      <span>প্রোফাইল</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* MOBILE FLOATING STICKY BULK ACTION BAR (< md when selected > 0)      */}
      {/* ==================================================================== */}
      {selectedIds.length > 0 && viewMode === "sessions" && (
        <div className="fixed bottom-3 left-3 right-3 z-40 md:hidden bg-slate-900 text-white rounded-2xl p-3 shadow-2xl border border-slate-700 flex items-center justify-between gap-2 print:hidden">
          <div className="min-w-0">
            <p className="text-xs font-bold">
              {toBengaliDigits(selectedIds.length)} টি সেশন নির্বাচিত
            </p>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-[10px] text-slate-300 underline"
            >
              নির্বাচন বাতিল
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isBulkRunning}
              onClick={() => executeBulkAction("extend_30d")}
              className="px-2.5 py-2 rounded-xl bg-[#0b836c] text-white text-[11px] font-bold flex items-center gap-1"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>+৩০ দিন</span>
            </button>
            <button
              type="button"
              disabled={isBulkRunning}
              onClick={() => executeBulkAction("revoke")}
              className="px-2.5 py-2 rounded-xl bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>রিভোক</span>
            </button>
            <button
              type="button"
              disabled={isBulkRunning}
              onClick={() => executeBulkAction("delete")}
              className="p-2 rounded-xl bg-slate-800 border border-slate-600 text-rose-300"
              title="ডিলিট"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SESSION INSPECTOR & EDIT DRAWER                                      */}
      {/* ==================================================================== */}
      <SessionDetailDrawer
        sessionId={inspectSessionId}
        onClose={() => setInspectSessionId(null)}
        onUpdated={(msg) => {
          showFeedback(msg, "success");
          fetchSessions();
        }}
      />

      {/* ==================================================================== */}
      {/* SESSION HYGIENE & CLEANUP MODAL                                      */}
      {/* ==================================================================== */}
      {cleanupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] overflow-y-auto">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#0b836c]" />
                <h3 className="font-bold text-sm text-slate-800">
                  সেশন হাইজিন ও ডাটাবেজ ক্লিনআপ
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCleanupModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3 text-xs">
              <button
                type="button"
                disabled={cleanupRunning !== null}
                onClick={() => handleRunCleanup("deduplicate_device")}
                className="w-full text-left p-3.5 rounded-xl border border-amber-200 bg-amber-50/60 hover:bg-amber-100/70 transition flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-amber-950">
                    ১. ডুপ্লিকেট ডিভাইস সেশন পরিষ্কার (Deduplicate)
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    একই ইউজার ও ডিভাইসের একাধিক লগইন থাকলে সর্বশেষ ১টি সক্রিয় রেখে বাকি{" "}
                    <strong>{toBengaliDigits(counts.duplicate_device_sessions)} টি</strong> ডুপ্লিকেট সেশন রিভোক করবে।
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold shrink-0">
                  {cleanupRunning === "deduplicate_device" ? "চলছে..." : "চালান"}
                </span>
              </button>

              <button
                type="button"
                disabled={cleanupRunning !== null}
                onClick={() => handleRunCleanup("lock_orphaned")}
                className="w-full text-left p-3.5 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100/70 transition flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-rose-950">
                    ২. লকড ডিভাইসের সক্রিয় সেশন রিভোক
                  </p>
                  <p className="text-[11px] text-rose-800 mt-0.5">
                    লক বা নিষ্ক্রিয় করা ডিভাইসের অধীনে থাকা{" "}
                    <strong>{toBengaliDigits(counts.orphaned_or_locked_device)} টি</strong> সক্রিয় সেশন বাতিল করবে।
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shrink-0">
                  {cleanupRunning === "lock_orphaned" ? "চলছে..." : "চালান"}
                </span>
              </button>

              <button
                type="button"
                disabled={cleanupRunning !== null}
                onClick={() => handleRunCleanup("expired_only")}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-slate-900">
                    ৩. মেয়াদোত্তীর্ণ সেশন মুছে ফেলুন (Expired)
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    মেয়াদ শেষ হয়ে যাওয়া{" "}
                    <strong>{toBengaliDigits(counts.expired)} টি</strong> সেশন ডাটাবেজ থেকে ডিলিট করবে।
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-white font-bold shrink-0">
                  {cleanupRunning === "expired_only" ? "চলছে..." : "মুছুন"}
                </span>
              </button>

              <button
                type="button"
                disabled={cleanupRunning !== null}
                onClick={() => handleRunCleanup("expired_and_revoked")}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50/50 transition flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-slate-900">
                    ৪. সকল রিভোকড ও মেয়াদোত্তীর্ণ সেশন ডিলিট (Purge)
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    সক্রিয় সেশনগুলো অক্ষত রেখে বাতিল ও মেয়াদোত্তীর্ণ{" "}
                    <strong>{toBengaliDigits(counts.revoked + counts.expired)} টি</strong> রেকর্ড পরিষ্কার করবে।
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-rose-700 text-white font-bold shrink-0">
                  {cleanupRunning === "expired_and_revoked" ? "চলছে..." : "Purge"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* IN-APP CONFIRMATION DIALOG (Mobile Bottom Sheet / Desktop Modal)     */}
      {/* ==================================================================== */}
      {confirmState && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className={`w-4 h-4 ${
                    confirmState.tone === "danger" ? "text-rose-600" : "text-amber-600"
                  }`}
                />
                <h3 className="font-bold text-sm text-slate-900">
                  {confirmState.title}
                </h3>
              </div>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                {confirmState.description}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={() => setConfirmState(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={runConfirmedAction}
                  className={`px-4 py-2 rounded-xl text-xs font-bold text-white shadow-xs flex items-center gap-1.5 transition ${
                    confirmState.tone === "danger"
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-[#0b836c] hover:bg-[#086c59]"
                  }`}
                >
                  {confirmBusy && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{confirmState.confirmLabel}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UserSessionsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-400">
          সেশন কন্ট্রোল প্যানেল লোড হচ্ছে...
        </div>
      }
    >
      <UserSessionsPageContent />
    </Suspense>
  );
}
