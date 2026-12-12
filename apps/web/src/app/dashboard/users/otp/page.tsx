"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  KeyRound,
  Search,
  CheckCircle2,
  Clock,
  XCircle,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  ShieldAlert,
  Send,
  Mail,
  Smartphone,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  AlertTriangle,
  Sparkles,
  SlidersHorizontal,
  X,
  FileSpreadsheet,
  Printer,
  ArrowUpDown,
  Users,
  Globe,
  Trash2,
  Ban,
  Unlock,
  Wrench,
  Radio,
  Settings,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import {
  OtpLogItem,
  OtpCounts,
  OtpGatewayInfo,
  PaginationMeta,
  formatBengaliDate,
  formatBengaliRelativeTime,
  toBengaliDigits,
} from "@/components/dashboard/users/types";
import { OtpDetailDrawer } from "@/components/dashboard/users/OtpDetailDrawer";

interface ConfirmModalState {
  title: string;
  description: string;
  tone: "danger" | "warning" | "primary";
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

const PURPOSE_LABELS: Record<string, string> = {
  LOGIN: "লগইন",
  REGISTRATION: "নিবন্ধন",
  PASSWORD_RESET: "পাসওয়ার্ড রিসেট",
  DEVICE_SWAP: "ডিভাইস সোয়াপ",
};

function UserOtpPageContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") || "";

  const [logs, setLogs] = useState<OtpLogItem[]>([]);
  const [counts, setCounts] = useState<OtpCounts>({
    filtered: 0,
    total: 0,
    verified: 0,
    pending: 0,
    expired: 0,
    failed: 0,
    by_channel: { EMAIL: 0, SMS: 0, BOTH: 0 },
    by_purpose: { LOGIN: 0, REGISTRATION: 0, PASSWORD_RESET: 0, DEVICE_SWAP: 0 },
    rate_limit_policy: "সর্বোচ্চ ৩ বার",
    expiry_seconds: 180,
    max_attempts: 3,
    rate_limit_max: 3,
    rate_limit_window_minutes: 15,
  });
  const [gateway, setGateway] = useState<OtpGatewayInfo>({
    email_provider: "console_simulated",
    email_configured: false,
    sms_provider: "console",
    sms_configured: false,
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
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [purposeFilter, setPurposeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [createdDateFilter, setCreatedDateFilter] = useState("all");
  const [ordering, setOrdering] = useState("-created_at");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);

  // OTP Control Toggles & SMTP Policy State
  const [otpEnabled, setOtpEnabled] = useState(true);
  const [emailOtpEnabled, setEmailOtpEnabled] = useState(true);
  const [mobileOtpEnabled, setMobileOtpEnabled] = useState(false);
  const [otpTestModeEnabled, setOtpTestModeEnabled] = useState(false);
  const [googleLoginEnabled, setGoogleLoginEnabled] = useState(true);
  const [facebookLoginEnabled, setFacebookLoginEnabled] = useState(true);
  const [toggleLoadingKey, setToggleLoadingKey] = useState<string | null>(null);
  const [smtpModalOpen, setSmtpModalOpen] = useState(false);
  const [smtpForm, setSmtpForm] = useState({
    smtp_host: "smtp.gmail.com",
    smtp_port: "587",
    smtp_user: "",
    smtp_password: "",
    smtp_from_email: "",
    smtp_use_tls: true,
  });
  const [savingSmtp, setSavingSmtp] = useState(false);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Reveal / Copy
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals & Drawers
  const [inspectOtpId, setInspectOtpId] = useState<string | null>(null);
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [testRecipient, setTestRecipient] = useState("");
  const [testPurpose, setTestPurpose] = useState("LOGIN");
  const [testForceChannel, setTestForceChannel] = useState("");
  const [testBypassRate, setTestBypassRate] = useState(true);
  const [testSending, setTestSending] = useState(false);

  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [policyForm, setPolicyForm] = useState({
    expiry_seconds: 180,
    max_attempts: 3,
    rate_limit_max: 3,
    rate_limit_window_minutes: 15,
  });
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [rateUnblockModalOpen, setRateUnblockModalOpen] = useState(false);
  const [unblockIdentifier, setUnblockIdentifier] = useState("");
  const [unblockSaving, setUnblockSaving] = useState(false);

  const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
  const [cleanupRunning, setCleanupRunning] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<ConfirmModalState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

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

  const fetchOtpData = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (channelFilter !== "ALL") q.set("channel", channelFilter);
      if (purposeFilter !== "ALL") q.set("purpose", purposeFilter);
      if (statusFilter !== "ALL") q.set("status", statusFilter);
      if (createdDateFilter !== "all") q.set("created_at_filter", createdDateFilter);
      q.set("ordering", ordering);
      q.set("page", String(page));
      q.set("page_size", String(pageSize));

      const res: any = await apiClient.get(`/admin/otp/logs?${q.toString()}`);
      if (res?.success && res.data) {
        setLogs(res.data.logs || []);
        if (res.data.counts) {
          setCounts(res.data.counts);
          setPolicyForm({
            expiry_seconds: res.data.counts.expiry_seconds ?? 180,
            max_attempts: res.data.counts.max_attempts ?? 3,
            rate_limit_max: res.data.counts.rate_limit_max ?? 3,
            rate_limit_window_minutes: res.data.counts.rate_limit_window_minutes ?? 15,
          });
        }
        if (typeof res.data.otp_enabled === "boolean") {
          setOtpEnabled(res.data.otp_enabled);
        }
        if (typeof res.data.email_otp_enabled === "boolean") {
          setEmailOtpEnabled(res.data.email_otp_enabled);
        }
        if (typeof res.data.mobile_otp_enabled === "boolean") {
          setMobileOtpEnabled(res.data.mobile_otp_enabled);
        }
        if (typeof res.data.otp_test_mode_enabled === "boolean") {
          setOtpTestModeEnabled(res.data.otp_test_mode_enabled);
        }
        if (typeof res.data.google_login_enabled === "boolean") {
          setGoogleLoginEnabled(res.data.google_login_enabled);
        }
        if (typeof res.data.facebook_login_enabled === "boolean") {
          setFacebookLoginEnabled(res.data.facebook_login_enabled);
        }
        if (res.data.gateway) {
          setGateway(res.data.gateway);
          setSmtpForm((prev) => ({
            ...prev,
            smtp_host: res.data.gateway.smtp_host || prev.smtp_host || "smtp.gmail.com",
            smtp_port: String(res.data.gateway.smtp_port || prev.smtp_port || "587"),
            smtp_user: res.data.gateway.smtp_user || prev.smtp_user,
            smtp_from_email: res.data.gateway.smtp_from_email || prev.smtp_from_email,
            smtp_use_tls:
              typeof res.data.gateway.smtp_use_tls === "boolean"
                ? res.data.gateway.smtp_use_tls
                : prev.smtp_use_tls,
          }));
        }
        if (res.meta?.pagination) setPagination(res.meta.pagination);
      }
    } catch (err: any) {
      showFeedback(err?.message || "ওটিপি লগ লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, [
    appliedSearch,
    channelFilter,
    purposeFilter,
    statusFilter,
    createdDateFilter,
    ordering,
    page,
    pageSize,
    showFeedback,
  ]);

  useEffect(() => {
    fetchOtpData();
  }, [fetchOtpData]);

  // Optional 15s live monitor for support oversight
  useEffect(() => {
    if (!autoRefresh) return;
    const t = setInterval(() => {
      fetchOtpData();
    }, 15000);
    return () => clearInterval(t);
  }, [autoRefresh, fetchOtpData]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSelectedIds([]);
    setAppliedSearch(searchQuery);
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setAppliedSearch("");
    setChannelFilter("ALL");
    setPurposeFilter("ALL");
    setStatusFilter("ALL");
    setCreatedDateFilter("all");
    setPage(1);
    setSelectedIds([]);
  };

  const activeFilterCount =
    (appliedSearch ? 1 : 0) +
    (channelFilter !== "ALL" ? 1 : 0) +
    (purposeFilter !== "ALL" ? 1 : 0) +
    (statusFilter !== "ALL" ? 1 : 0) +
    (createdDateFilter !== "all" ? 1 : 0);

  const handleSort = (field: string) => {
    setPage(1);
    setOrdering((prev) => (prev === field ? `-${field}` : field));
  };

  // Generic OTP System Toggle Handler
  const handleToggleOtpSetting = async (
    key:
      | "otp_enabled"
      | "email_otp_enabled"
      | "mobile_otp_enabled"
      | "otp_test_mode_enabled"
      | "google_login_enabled"
      | "facebook_login_enabled",
    nextState: boolean
  ) => {
    setToggleLoadingKey(key);
    try {
      const res: any = await apiClient.post("/admin/otp/settings", {
        [key]: nextState,
      });
      if (res?.success) {
        if (key === "otp_enabled") setOtpEnabled(nextState);
        if (key === "email_otp_enabled") setEmailOtpEnabled(nextState);
        if (key === "mobile_otp_enabled") setMobileOtpEnabled(nextState);
        if (key === "otp_test_mode_enabled") setOtpTestModeEnabled(nextState);
        if (key === "google_login_enabled") setGoogleLoginEnabled(nextState);
        if (key === "facebook_login_enabled") setFacebookLoginEnabled(nextState);
        showFeedback(res.data?.message || "ওটিপি সেটিংস সফলভাবে আপডেট করা হয়েছে!", "success");
      } else {
        showFeedback(res?.error?.message || "সেটিংস পরিবর্তন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "ওটিপি সেটিংস পরিবর্তন ব্যর্থ হয়েছে।", "error");
    } finally {
      setToggleLoadingKey(null);
    }
  };

  // Save Live SMTP Settings
  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSmtp(true);
    try {
      const res: any = await apiClient.post("/admin/otp/settings", {
        smtp_host: smtpForm.smtp_host.trim(),
        smtp_port: Number(smtpForm.smtp_port || 587),
        smtp_user: smtpForm.smtp_user.trim(),
        ...(smtpForm.smtp_password.trim() ? { smtp_password: smtpForm.smtp_password.trim() } : {}),
        smtp_from_email: (smtpForm.smtp_from_email || smtpForm.smtp_user).trim(),
        smtp_use_tls: smtpForm.smtp_use_tls,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "লাইভ SMTP সেটিংস সেভ হয়েছে।", "success");
        setSmtpModalOpen(false);
        setSmtpForm((prev) => ({ ...prev, smtp_password: "" }));
        fetchOtpData();
      } else {
        showFeedback(res?.error?.message || "SMTP সেটিংস সেভ করা যায়নি।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "SMTP সেটিংস সেভ করতে সমস্যা হয়েছে।", "error");
    } finally {
      setSavingSmtp(false);
    }
  };

  // Save Dynamic OTP Policy Settings
  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const res: any = await apiClient.post("/admin/otp/settings", {
        expiry_seconds: Number(policyForm.expiry_seconds),
        max_attempts: Number(policyForm.max_attempts),
        rate_limit_max: Number(policyForm.rate_limit_max),
        rate_limit_window_minutes: Number(policyForm.rate_limit_window_minutes),
      });
      if (res?.success) {
        showFeedback(res.data?.message || "ওটিপি পলিসি আপডেট হয়েছে।", "success");
        setPolicyModalOpen(false);
        fetchOtpData();
      } else {
        showFeedback(res?.error?.message || "পলিসি আপডেট ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "পলিসি আপডেট ব্যর্থ হয়েছে।", "error");
    } finally {
      setSavingPolicy(false);
    }
  };

  // Send Test OTP
  const handleSendTestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testRecipient.trim()) return;
    setTestSending(true);
    try {
      const res: any = await apiClient.post("/admin/otp/send-test", {
        recipient: testRecipient.trim(),
        purpose: testPurpose,
        bypass_rate_limit: testBypassRate,
        force_channel: testForceChannel || undefined,
      });
      if (res?.success) {
        const ch = res.data?.channel || "EMAIL";
        const devCode = res.data?._dev_otp ? ` • কোড: ${res.data._dev_otp}` : "";
        showFeedback(`টেস্ট ওটিপি (${ch}) সফলভাবে প্রেরিত হয়েছে!${devCode}`, "success");
        setIsTestModalOpen(false);
        setTestRecipient("");
        fetchOtpData();
      } else {
        showFeedback(res?.error?.message || "টেস্ট ওটিপি প্রেরণ ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "টেস্ট ওটিপি প্রেরণ ব্যর্থ হয়েছে।", "error");
    } finally {
      setTestSending(false);
    }
  };

  // Clear Rate Limit
  const handleClearRateLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unblockIdentifier.trim()) return;
    setUnblockSaving(true);
    try {
      const res: any = await apiClient.post("/admin/otp/rate-limit/clear", {
        identifier: unblockIdentifier.trim(),
      });
      if (res?.success) {
        showFeedback(res.data?.message || "রেট-লিমিট রিসেট হয়েছে।", "success");
        setRateUnblockModalOpen(false);
        setUnblockIdentifier("");
      } else {
        showFeedback(res?.error?.message || "রেট-লিমিট রিসেট ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "রেট-লিমিট রিসেট ব্যর্থ হয়েছে।", "error");
    } finally {
      setUnblockSaving(false);
    }
  };

  // Cleanup OTP logs
  const handleRunCleanup = async (mode: string) => {
    setCleanupRunning(mode);
    try {
      const res: any = await apiClient.post("/admin/otp/cleanup", { mode });
      if (res?.success) {
        showFeedback(res.data?.message || "ওটিপি ক্লিনআপ সম্পন্ন হয়েছে।", "success");
        setCleanupModalOpen(false);
        setSelectedIds([]);
        fetchOtpData();
      } else {
        showFeedback(res?.error?.message || "ক্লিনআপ ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "ক্লিনআপ ব্যর্থ হয়েছে।", "error");
    } finally {
      setCleanupRunning(null);
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyText = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1600);
    } catch {}
  };

  const exportOtpRows = (rowsSource: OtpLogItem[]) => {
    if (rowsSource.length === 0) {
      showFeedback("এক্সপোর্ট করার জন্য কোনো ওটিপি রেকর্ড নেই।", "error");
      return;
    }
    const headers = [
      "চ্যালেঞ্জ আইডি",
      "প্রাপক",
      "ইমেইল",
      "মোবাইল",
      "চ্যানেল",
      "উদ্দেশ্য",
      "প্রচেষ্টা",
      "স্ট্যাটাস",
      "আইপি অ্যাড্রেস",
      "প্রেরণের সময়",
      "মেয়াদোত্তীর্ণ",
    ];
    const rows = rowsSource.map((l) => [
      l.id,
      l.recipient,
      l.email || "-",
      l.phone || "-",
      l.channel,
      l.purpose,
      `${l.attempts}/${l.max_attempts || counts.max_attempts}`,
      l.status,
      l.ip_address,
      formatBengaliDate(l.created_at),
      formatBengaliDate(l.expires_at),
    ]);
    exportToExcelCSV(
      `porasuna-otp-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showFeedback(`${rowsSource.length} টি ওটিপি রেকর্ড CSV ফাইলে ডাউনলোড হয়েছে।`, "success");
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

  const handleInvalidateSingle = (log: OtpLogItem) => {
    setConfirmState({
      title: "ওটিপি চ্যালেঞ্জ বাতিল করুন",
      description: `'${log.recipient}'-এর চলমান পেন্ডিং ওটিপিটি তাৎক্ষণিকভাবে মেয়াদোত্তীর্ণ ও বাতিল করা হবে।`,
      tone: "warning",
      confirmLabel: "বাতিল নিশ্চিত করুন",
      onConfirm: async () => {
        try {
          const res: any = await apiClient.post(`/admin/otp/${log.id}/invalidate`);
          if (res?.success) {
            showFeedback(res.data?.message || "ওটিপি বাতিল করা হয়েছে।", "success");
            fetchOtpData();
          }
        } catch (err: any) {
          showFeedback(err?.message || "বাতিল ব্যর্থ হয়েছে।", "error");
        }
      },
    });
  };

  const handleDeleteSingle = (log: OtpLogItem) => {
    setConfirmState({
      title: "ওটিপি রেকর্ড স্থায়ীভাবে ডিলিট করুন",
      description: `'${log.recipient}' (${log.purpose}) চ্যালেঞ্জ রেকর্ডটি ডাটাবেজ থেকে স্থায়ীভাবে মুছে যাবে।`,
      tone: "danger",
      confirmLabel: "স্থায়ীভাবে ডিলিট করুন",
      onConfirm: async () => {
        try {
          const res: any = await apiClient.delete(`/admin/otp/${log.id}`);
          if (res?.success) {
            showFeedback(res.data?.message || "ওটিপি রেকর্ড মুছে ফেলা হয়েছে।", "success");
            setSelectedIds((prev) => prev.filter((id) => id !== log.id));
            fetchOtpData();
          }
        } catch (err: any) {
          showFeedback(err?.message || "ডিলিট ব্যর্থ হয়েছে।", "error");
        }
      },
    });
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(logs.map((l) => l.id));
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
      exportOtpRows(logs.filter((l) => selectedIds.includes(l.id)));
      setBulkAction("");
      return;
    }

    const doRun = async () => {
      setIsBulkRunning(true);
      try {
        const res: any = await apiClient.post("/admin/otp/bulk-action", {
          otp_ids: selectedIds,
          action: actionName,
        });
        if (res?.success) {
          showFeedback(res.data?.message || "বাল্ক অ্যাকশন সম্পন্ন হয়েছে।", "success");
          setSelectedIds([]);
          setBulkAction("");
          fetchOtpData();
        } else {
          showFeedback(res?.error?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
        }
      } catch (err: any) {
        showFeedback(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
      } finally {
        setIsBulkRunning(false);
      }
    };

    if (actionName === "delete" || actionName === "invalidate") {
      setConfirmState({
        title:
          actionName === "delete"
            ? `নির্বাচিত ${selectedIds.length} টি ওটিপি রেকর্ড ডিলিট`
            : `নির্বাচিত ${selectedIds.length} টি পেন্ডিং ওটিপি বাতিল`,
        description:
          actionName === "delete"
            ? "নির্বাচিত ওটিপি চ্যালেঞ্জগুলো ডাটাবেজ থেকে স্থায়ীভাবে মুছে যাবে।"
            : "নির্বাচিত চলমান ওটিপি কোডগুলো তাৎক্ষণিকভাবে অকার্যকর করা হবে।",
        tone: actionName === "delete" ? "danger" : "warning",
        confirmLabel: actionName === "delete" ? "ডিলিট নিশ্চিত করুন" : "বাতিল নিশ্চিত করুন",
        onConfirm: doRun,
      });
      return;
    }

    await doRun();
  };

  const successRatePct =
    counts.total > 0 ? Math.round((counts.verified / counts.total) * 100) : 0;
  const currentYear = new Date().getFullYear();

  const filterSelects = (
    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto text-xs">
      <select
        value={purposeFilter}
        onChange={(e) => {
          setPurposeFilter(e.target.value);
          setPage(1);
          setSelectedIds([]);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="ALL">সকল উদ্দেশ্য</option>
        <option value="LOGIN">লগইন (LOGIN)</option>
        <option value="REGISTRATION">নিবন্ধন (REGISTRATION)</option>
        <option value="PASSWORD_RESET">পাসওয়ার্ড রিসেট</option>
        <option value="DEVICE_SWAP">ডিভাইস সোয়াপ</option>
      </select>

      <select
        value={statusFilter}
        onChange={(e) => {
          setStatusFilter(e.target.value);
          setPage(1);
          setSelectedIds([]);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="ALL">সকল স্ট্যাটাস</option>
        <option value="PENDING">পেন্ডিং (Active)</option>
        <option value="VERIFIED">ভেরিফাইড (Verified)</option>
        <option value="FAILED">ব্যর্থ / লকড (Failed)</option>
        <option value="EXPIRED">মেয়াদোত্তীর্ণ (Expired)</option>
      </select>

      <select
        value={ordering}
        onChange={(e) => {
          setOrdering(e.target.value);
          setPage(1);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="-created_at">সর্বশেষ প্রেরিত</option>
        <option value="created_at">পুরোনো প্রেরিত</option>
        <option value="-attempts_count">বেশি ভুল প্রচেষ্টা</option>
        <option value="expires_at">শীঘ্রই মেয়াদ শেষ</option>
        <option value="otp_purpose">উদ্দেশ্য (A-Z)</option>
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

  const renderStatusBadge = (log: OtpLogItem) => {
    if (log.status === "VERIFIED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-full border border-emerald-200 shrink-0">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
          ভেরিফাইড
        </span>
      );
    }
    if (log.status === "PENDING") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-50 text-amber-800 text-[10px] font-bold rounded-full border border-amber-200 shrink-0">
          <Clock className="w-3 h-3 text-amber-600" />
          পেন্ডিং ({toBengaliDigits(log.remaining_seconds || 0)}সে.)
        </span>
      );
    }
    if (log.status === "FAILED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-rose-50 text-rose-700 text-[10px] font-bold rounded-full border border-rose-200 shrink-0">
          <XCircle className="w-3 h-3 text-rose-600" />
          ব্যর্থ / লকড
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-full border border-slate-200 shrink-0">
        <Clock className="w-3 h-3 text-slate-400" />
        মেয়াদোত্তীর্ণ
      </span>
    );
  };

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

      {/* Header Banner (100% Migrated Design) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0b836c] via-purple-500 to-indigo-600" />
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
            <span className="text-[#0b836c]">ওটিপি ভেরিফিকেশন</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 flex items-center gap-2 leading-snug">
              <div className="p-2 rounded-xl bg-gradient-to-br from-[#0b836c] to-purple-700 text-white shadow-xs shrink-0">
                <KeyRound className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span>ওটিপি ভেরিফিকেশন ও চ্যানেল কন্ট্রোল</span>
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2]">
              TTL {toBengaliDigits(counts.expiry_seconds)}সে. • Max {toBengaliDigits(counts.max_attempts)} ট্রাই
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-1">
            ইমেইল প্রায়োরিটি ওটিপি ইঞ্জিন, মোবাইল ভেরিফিকেশন কন্ট্রোল, রেট-লিমিট আনব্লক ও চ্যালেঞ্জ ইন্সপেক্টর।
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
            title="প্রতি ১৫ সেকেন্ডে অটো রিফ্রেশ"
          >
            <Radio className={`w-3.5 h-3.5 ${autoRefresh ? "animate-pulse" : ""}`} />
            <span className="hidden sm:inline">{autoRefresh ? "লাইভ ON" : "লাইভ"}</span>
          </button>

          <button
            type="button"
            onClick={fetchOtpData}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
            title="রিফ্রেশ করুন"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setPolicyModalOpen(true)}
            className="px-2.5 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs flex items-center gap-1.5 transition"
            title="ওটিপি পলিসি সেটিংস"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">পলিসি</span>
          </button>

          <button
            type="button"
            onClick={() => setRateUnblockModalOpen(true)}
            className="px-2.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs flex items-center gap-1.5 transition"
            title="রেট-লিমিট আনব্লক"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">আনব্লক</span>
          </button>

          <button
            type="button"
            onClick={() => setCleanupModalOpen(true)}
            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition"
            title="ওটিপি ক্লিনআপ"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">ক্লিনআপ</span>
          </button>

          <button
            type="button"
            onClick={() => exportOtpRows(logs)}
            className="px-2.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs flex items-center gap-1 transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center gap-1 transition"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsTestModalOpen(true)}
            className="flex-1 sm:flex-none justify-center px-3.5 py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm shadow-[#0b836c]/30 transition"
          >
            <Send className="w-3.5 h-3.5" />
            <span>+ টেস্ট ওটিপি</span>
          </button>
        </div>
      </div>

      {/* Email-Priority, Master ON/OFF & Live SMTP Control Panel */}
      <div className="bg-gradient-to-r from-[#edf7f5] via-teal-50 to-emerald-50 border border-[#a9ddd2] rounded-2xl p-3.5 sm:p-5 shadow-xs print:hidden space-y-4">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold text-white uppercase tracking-wider flex items-center gap-1 shadow-xs ${otpEnabled ? "bg-[#0b836c]" : "bg-rose-600"}`}>
                <Sparkles className="w-3 h-3 shrink-0" />
                {otpEnabled ? "ওটিপি সিস্টেম চালু (OTP ON)" : "ওটিপি সিস্টেম বন্ধ (OTP OFF)"}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${otpTestModeEnabled ? "bg-amber-50 text-amber-800 border-amber-300" : "bg-emerald-600 text-white border-emerald-600"}`}>
                {otpTestModeEnabled ? "মোড: টেস্ট (Test Mode)" : "মোড: লাইভ ফাংশনাল (Live)"}
              </span>
              <button
                type="button"
                onClick={() => setSmtpModalOpen(true)}
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer transition ${
                  gateway.email_configured
                    ? "bg-white/90 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                    : "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100"
                }`}
              >
                Email: {gateway.email_configured ? `SMTP Live (${gateway.smtp_host})` : "SMTP সেটআপ নেই — ক্লিক করুন"}
              </button>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/80 text-slate-700 border border-[#a9ddd2]">
                SMS: {gateway.sms_provider.toUpperCase()} {gateway.sms_configured ? "(Live)" : "(Simulated)"}
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-bold text-slate-800">
              {otpEnabled
                ? "ইমেইল প্রায়োরিটি ভিত্তিক লাইভ ওটিপি কন্ট্রোল ও সিকিউরিটি প্যানেল"
                : "সতর্কতা: ওটিপি ভেরিফিকেশন বর্তমানে সাময়িকভাবে বন্ধ (OFF) রাখা হয়েছে"}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-600 font-medium">
              রেট-লিমিট: {toBengaliDigits(counts.rate_limit_window_minutes)} মিনিটে সর্বোচ্চ{" "}
              {toBengaliDigits(counts.rate_limit_max)} বার • ভুল প্রচেষ্টা সীমা:{" "}
              {toBengaliDigits(counts.max_attempts)} বার • মেয়াদ:{" "}
              {toBengaliDigits(counts.expiry_seconds)} সেকেন্ড
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSmtpModalOpen(true)}
            className="px-3.5 py-2 rounded-xl border border-[#0b836c]/40 bg-white hover:bg-emerald-50 text-[#0b836c] text-xs font-bold flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer"
          >
            <Mail className="w-4 h-4" />
            <span>{gateway.email_configured ? "SMTP পরিবর্তন করুন" : "লাইভ SMTP সেটআপ করুন"}</span>
          </button>
        </div>

        {/* 4 ON/OFF Toggle Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* 1. Master OTP System ON/OFF */}
          <div className="bg-white/95 border border-[#76c6b7] rounded-xl p-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`p-2 rounded-lg shrink-0 ${otpEnabled ? "bg-[#edf7f5] text-[#0b836c]" : "bg-rose-50 text-rose-500"}`}>
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 truncate">ওটিপি সিস্টেম (Master)</p>
                <p className="text-[10px] font-bold">
                  {otpEnabled ? <span className="text-[#0b836c]">● চালু (ON)</span> : <span className="text-rose-600">○ বন্ধ (OFF)</span>}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleToggleOtpSetting("otp_enabled", !otpEnabled)}
              disabled={toggleLoadingKey !== null}
              aria-label="ওটিপি সিস্টেম অন/অফ করুন"
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer ${otpEnabled ? "bg-[#0b836c]" : "bg-rose-400"}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs ${otpEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>

          {/* 2. Email OTP ON/OFF */}
          <div className="bg-white/95 border border-[#76c6b7] rounded-xl p-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`p-2 rounded-lg shrink-0 ${emailOtpEnabled ? "bg-[#edf7f5] text-[#0b836c]" : "bg-slate-100 text-slate-400"}`}>
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 truncate">ইমেইল ওটিপি (Priority)</p>
                <p className="text-[10px] font-bold">
                  {emailOtpEnabled ? <span className="text-[#0b836c]">● চালু (ON)</span> : <span className="text-slate-400">○ বন্ধ (OFF)</span>}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleToggleOtpSetting("email_otp_enabled", !emailOtpEnabled)}
              disabled={toggleLoadingKey !== null}
              aria-label="ইমেইল ওটিপি অন/অফ করুন"
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer ${emailOtpEnabled ? "bg-[#0b836c]" : "bg-slate-300"}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs ${emailOtpEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>

          {/* 3. Mobile SMS OTP ON/OFF */}
          <div className="bg-white/95 border border-[#76c6b7] rounded-xl p-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`p-2 rounded-lg shrink-0 ${mobileOtpEnabled ? "bg-[#edf7f5] text-[#0b836c]" : "bg-slate-100 text-slate-400"}`}>
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 truncate">মোবাইল SMS ওটিপি</p>
                <p className="text-[10px] font-bold">
                  {mobileOtpEnabled ? <span className="text-[#0b836c]">● চালু (ON)</span> : <span className="text-slate-400">○ বন্ধ (OFF)</span>}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleToggleOtpSetting("mobile_otp_enabled", !mobileOtpEnabled)}
              disabled={toggleLoadingKey !== null}
              aria-label="মোবাইল SMS OTP অন/অফ করুন"
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer ${mobileOtpEnabled ? "bg-[#0b836c]" : "bg-slate-300"}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs ${mobileOtpEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>

          {/* 4. Live Function Mode vs Test Mode */}
          <div className="bg-white/95 border border-[#76c6b7] rounded-xl p-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`p-2 rounded-lg shrink-0 ${!otpTestModeEnabled ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-600"}`}>
                <Radio className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 truncate">টেস্ট মোড (Debug OTP)</p>
                <p className="text-[10px] font-bold">
                  {otpTestModeEnabled ? <span className="text-amber-600">● টেস্ট মোড (ON)</span> : <span className="text-emerald-700">○ লাইভ মোড (OFF)</span>}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleToggleOtpSetting("otp_test_mode_enabled", !otpTestModeEnabled)}
              disabled={toggleLoadingKey !== null}
              aria-label="টেস্ট মোড অন/অফ করুন"
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer ${otpTestModeEnabled ? "bg-amber-500" : "bg-emerald-600"}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs ${otpTestModeEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>
        </div>

        {/* Social OAuth ON/OFF Controls (Facebook & Google) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="bg-white/95 border border-blue-200 rounded-xl p-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`p-2 rounded-lg shrink-0 ${facebookLoginEnabled ? "bg-blue-50 text-[#1877F2]" : "bg-slate-100 text-slate-400"}`}>
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 truncate">Facebook দিয়ে লগইন</p>
                <p className="text-[10px] font-bold">
                  {facebookLoginEnabled ? <span className="text-[#1877F2]">● চালু (ON)</span> : <span className="text-slate-400">○ বন্ধ (OFF)</span>}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleToggleOtpSetting("facebook_login_enabled", !facebookLoginEnabled)}
              disabled={toggleLoadingKey !== null}
              aria-label="Facebook লগইন অন/অফ করুন"
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer ${facebookLoginEnabled ? "bg-[#1877F2]" : "bg-slate-300"}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs ${facebookLoginEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>

          <div className="bg-white/95 border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`p-2 rounded-lg shrink-0 ${googleLoginEnabled ? "bg-emerald-50 text-[#0b836c]" : "bg-slate-100 text-slate-400"}`}>
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 truncate">Google দিয়ে লগইন</p>
                <p className="text-[10px] font-bold">
                  {googleLoginEnabled ? <span className="text-[#0b836c]">● চালু (ON)</span> : <span className="text-slate-400">○ বন্ধ (OFF)</span>}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleToggleOtpSetting("google_login_enabled", !googleLoginEnabled)}
              disabled={toggleLoadingKey !== null}
              aria-label="Google লগইন অন/অফ করুন"
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer ${googleLoginEnabled ? "bg-[#0b836c]" : "bg-slate-300"}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs ${googleLoginEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>
        </div>
      </div>

      {/* 4 Vibrant Mobile-First KPI Cards (Clickable quick filters) */}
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
              মোট প্রেরিত ওটিপি
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.total)} টি
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              Email:{toBengaliDigits(counts.by_channel?.EMAIL ?? 0)} • SMS:{toBengaliDigits(counts.by_channel?.SMS ?? 0)} • Both:{toBengaliDigits(counts.by_channel?.BOTH ?? 0)}
            </span>
          </div>
          <Mail className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("VERIFIED");
            setPage(1);
          }}
          className="text-left bg-gradient-to-br from-emerald-600 to-green-700 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2 hover:brightness-105 transition"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-emerald-100 truncate">
              সফল ভেরিফিকেশন
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.verified)} টি
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              সাফল্যের হার: {toBengaliDigits(successRatePct)}%
            </span>
          </div>
          <CheckCircle2 className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter(counts.pending > 0 ? "PENDING" : "EXPIRED");
            setPage(1);
          }}
          className="text-left bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2 hover:brightness-105 transition"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-amber-100 truncate">
              পেন্ডিং ও মেয়াদ শেষ
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.pending)} পেন্ডিং
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              মেয়াদোত্তীর্ণ: {toBengaliDigits(counts.expired)} টি
            </span>
          </div>
          <Clock className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("FAILED");
            setPage(1);
          }}
          className="text-left bg-gradient-to-br from-purple-600 to-rose-600 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2 hover:brightness-105 transition"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-purple-100 truncate">
              ব্যর্থ / ব্রুট-ফোর্স ব্লকড
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.failed)} টি
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              {counts.rate_limit_policy} ({toBengaliDigits(counts.rate_limit_window_minutes)} মি.)
            </span>
          </div>
          <ShieldCheck className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </button>
      </div>

      {/* Quick Cross-Navigation Strip */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-2 shadow-xs flex items-center justify-between gap-2 overflow-x-auto text-[11px] font-semibold print:hidden">
        <div className="flex items-center gap-1.5">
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
            href="/dashboard/users/sessions"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <Globe className="w-3 h-3" />
            <span>ইউজার সেশন</span>
          </Link>
          <Link
            href="/dashboard/settings/audit"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <ShieldAlert className="w-3 h-3" />
            <span>অডিট লগ</span>
          </Link>
        </div>
        <span className="text-[10px] text-slate-400 whitespace-nowrap hidden sm:inline">
          লগইন: {toBengaliDigits(counts.by_purpose?.LOGIN ?? 0)} • নিবন্ধন:{" "}
          {toBengaliDigits(counts.by_purpose?.REGISTRATION ?? 0)} • পাস. রিসেট:{" "}
          {toBengaliDigits(counts.by_purpose?.PASSWORD_RESET ?? 0)} • সোয়াপ:{" "}
          {toBengaliDigits(counts.by_purpose?.DEVICE_SWAP ?? 0)}
        </span>
      </div>

      {/* Main Table & Mobile Cards Container */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Search Bar & Desktop Filters / Mobile Filter Toggle */}
        <div className="p-3 sm:p-3.5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 print:hidden">
          <div className="flex items-center gap-2 w-full lg:w-[400px] min-w-0">
            <form
              onSubmit={handleSearchSubmit}
              className="flex-1 flex items-center gap-1.5 min-w-0"
            >
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="ইমেইল, ফোন, আইপি, ওটিপি কোড বা হ্যাশ..."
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

        {/* Mobile Collapsible Filter Panel */}
        {mobileFiltersOpen && (
          <div className="md:hidden p-3 bg-slate-50/70 border-b border-slate-100 print:hidden">
            {filterSelects}
          </div>
        )}

        {/* Channel Pills (Including BOTH) */}
        <div className="px-3 sm:px-4 py-2 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto text-[11px] font-semibold print:hidden">
          <span className="text-slate-500 font-bold shrink-0 mr-1">চ্যানেল:</span>
          {[
            { key: "ALL", label: "সকল" },
            { key: "EMAIL", label: `ইমেইল (${toBengaliDigits(counts.by_channel?.EMAIL ?? 0)})` },
            { key: "SMS", label: `SMS (${toBengaliDigits(counts.by_channel?.SMS ?? 0)})` },
            { key: "BOTH", label: `উভয় (${toBengaliDigits(counts.by_channel?.BOTH ?? 0)})` },
          ].map((ch) => (
            <button
              key={ch.key}
              type="button"
              onClick={() => {
                setChannelFilter(ch.key);
                setPage(1);
                setSelectedIds([]);
              }}
              className={`px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 transition ${
                channelFilter === ch.key
                  ? "bg-[#0b836c] text-white border-[#0b836c] font-bold shadow-2xs"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {ch.label}
            </button>
          ))}
        </div>

        {/* Django Admin Date Hierarchy Chips (created_at) */}
        <div className="px-3 sm:px-4 py-2 border-b border-slate-100 bg-slate-50/30 flex items-center gap-1.5 sm:gap-2 text-xs text-slate-600 overflow-x-auto print:hidden">
          <span className="font-semibold text-slate-500 shrink-0 text-[11px]">
            প্রেরণের তারিখ (created_at):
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
                <option value="invalidate">পেন্ডিং ওটিপি বাতিল করুন (Expire)</option>
                <option value="reset_attempts">ভুল প্রচেষ্টা কাউন্টার রিসেট (0/3)</option>
                <option value="export_selected">নির্বাচিত রেকর্ড CSV এক্সপোর্ট</option>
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
            {toBengaliDigits(selectedIds.length)} / {toBengaliDigits(logs.length)} নির্বাচিত
          </span>
        </div>

        {/* Mobile Touch Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100 print:hidden">
          {logs.length > 0 && !loading && (
            <div className="px-3.5 py-2.5 bg-slate-50/70 flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={logs.length > 0 && selectedIds.length === logs.length}
                  onChange={handleSelectAll}
                  className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] w-4 h-4 cursor-pointer"
                />
                <span>সকল ওটিপি সিলেক্ট করুন</span>
              </label>
              <span className="text-[11px] text-slate-500 font-semibold">
                {toBengaliDigits(logs.length)} টি
              </span>
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-slate-400 text-xs">
              <RefreshCw className="w-5 h-5 animate-spin text-[#0b836c] mx-auto mb-2" />
              ওটিপি ডাটা লোড হচ্ছে...
            </div>
          ) : logs.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs px-4">
              নির্বাচিত ফিল্টারে কোনো ওটিপি চ্যালেঞ্জ পাওয়া যায়নি।
            </div>
          ) : (
            logs.map((log) => {
              const isSelected = selectedIds.includes(log.id);
              const isRevealed = Boolean(revealedIds[log.id]);
              const displayCode = isRevealed ? log.code : log.code_masked;
              const maxAtt = log.max_attempts || counts.max_attempts || 3;

              return (
                <div
                  key={log.id}
                  className={`p-3.5 space-y-2.5 text-xs ${
                    isSelected
                      ? "bg-[#edf7f5]/80"
                      : log.status === "FAILED"
                      ? "bg-rose-50/30"
                      : "bg-white"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleSelect(log.id)}
                      className="mt-1 rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] w-5 h-5 cursor-pointer shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {log.email && (
                            <p className="font-mono font-bold text-slate-900 break-all flex items-center gap-1">
                              <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>{log.email}</span>
                            </p>
                          )}
                          {log.phone && (
                            <p className="font-mono font-semibold text-slate-700 break-all flex items-center gap-1 mt-0.5">
                              <Smartphone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <span>{log.phone}</span>
                            </p>
                          )}
                        </div>
                        {renderStatusBadge(log)}
                      </div>

                      {/* Code Box */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200/70 mt-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-extrabold tracking-wider px-2 py-0.5 bg-white rounded text-slate-800 border border-slate-200">
                            {displayCode}
                          </span>
                          {log.has_raw_code !== false && (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleReveal(log.id)}
                                className="p-1.5 rounded bg-white border border-slate-200 text-slate-500 hover:text-slate-800"
                                title={isRevealed ? "কোড লুকান" : "কোড দেখুন"}
                              >
                                {isRevealed ? (
                                  <EyeOff className="w-3.5 h-3.5 text-rose-500" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5 text-purple-600" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyText(`code-${log.id}`, log.code)}
                                className="p-1.5 rounded bg-white border border-slate-200 text-slate-500 hover:text-slate-800"
                                title="ওটিপি কোড কপি করুন"
                              >
                                {copiedId === `code-${log.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600">
                          প্রচেষ্টা: {toBengaliDigits(log.attempts)}/{toBengaliDigits(maxAtt)}
                        </span>
                      </div>

                      {/* Metadata Row */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 mt-2">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                          {log.channel}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-bold">
                          {PURPOSE_LABELS[log.purpose] || log.purpose}
                        </span>
                        <span className="font-mono">{log.ip_address}</span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400 mt-1.5">
                        <span>
                          প্রেরণ: {formatBengaliDate(log.created_at)} ({formatBengaliRelativeTime(log.created_at)})
                        </span>
                        <span>মেয়াদ: {formatBengaliDate(log.expires_at)}</span>
                      </div>

                      {/* Mobile Actions */}
                      <div className="flex items-center gap-1.5 mt-2.5">
                        <button
                          type="button"
                          onClick={() => setInspectOtpId(log.id)}
                          className="flex-1 py-2 px-2.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 text-[11px] font-bold flex items-center justify-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>বিস্তারিত</span>
                        </button>
                        {log.status === "PENDING" && (
                          <button
                            type="button"
                            onClick={() => handleInvalidateSingle(log)}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold flex items-center justify-center gap-1"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>বাতিল</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteSingle(log)}
                          className="p-2 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 hover:bg-rose-50 hover:text-rose-600"
                          title="ডিলিট"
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
                    checked={logs.length > 0 && selectedIds.length === logs.length}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3">গ্রাহক প্রাপক (ইমেইল / মোবাইল)</th>
                <th className="py-3 px-3">চ্যানেল</th>
                <th
                  onClick={() => handleSort("otp_purpose")}
                  className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                >
                  <div className="flex items-center gap-1">
                    <span>উদ্দেশ্য</span>
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </div>
                </th>
                <th className="py-3 px-3">ওটিপি কোড</th>
                <th
                  onClick={() => handleSort("attempts_count")}
                  className="py-3 px-3 text-center cursor-pointer hover:text-[#0b836c] transition"
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>প্রচেষ্টা</span>
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("ip_address")}
                  className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                >
                  আইপি অ্যাড্রেস
                </th>
                <th
                  onClick={() => handleSort("created_at")}
                  className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                >
                  <div className="flex items-center gap-1">
                    <span>সময় ও মেয়াদ</span>
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("is_consumed")}
                  className="py-3 px-3 text-center cursor-pointer hover:text-[#0b836c] transition"
                >
                  স্ট্যাটাস
                </th>
                <th className="py-3 px-3 text-right print:hidden">অ্যাকশন</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-[#0b836c]" />
                      <span>ওটিপি ডাটা লোড হচ্ছে...</span>
                    </div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    নির্বাচিত ফিল্টারে কোনো ওটিপি চ্যালেঞ্জ পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const isSelected = selectedIds.includes(log.id);
                  const isRevealed = Boolean(revealedIds[log.id]);
                  const displayCode = isRevealed ? log.code : log.code_masked;
                  const maxAtt = log.max_attempts || counts.max_attempts || 3;

                  return (
                    <tr
                      key={log.id}
                      className={`transition ${
                        isSelected
                          ? "bg-[#edf7f5]/70"
                          : log.status === "FAILED"
                          ? "bg-rose-50/30 hover:bg-rose-50/60"
                          : "hover:bg-slate-50/70"
                      }`}
                    >
                      <td className="py-3 px-3 print:hidden">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(log.id)}
                          className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] cursor-pointer"
                        />
                      </td>

                      {/* Recipient (Both Email & Phone if available) */}
                      <td className="py-3 px-3 font-mono text-slate-900">
                        <div className="flex flex-col gap-0.5">
                          {log.email && (
                            <button
                              type="button"
                              onClick={() => setInspectOtpId(log.id)}
                              className="flex items-center gap-1.5 font-semibold hover:text-[#0b836c] text-left"
                            >
                              <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="truncate max-w-[190px]">{log.email}</span>
                            </button>
                          )}
                          {log.phone && (
                            <span className="flex items-center gap-1.5 text-[11px] text-slate-600">
                              <Smartphone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <span>{log.phone}</span>
                            </span>
                          )}
                          {!log.email && !log.phone && <span>{log.recipient}</span>}
                        </div>
                      </td>

                      {/* Channel */}
                      <td className="py-3 px-3">
                        {log.channel === "EMAIL" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2]">
                            <Mail className="w-2.5 h-2.5" />
                            Email
                          </span>
                        ) : log.channel === "BOTH" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            উভয় (Both)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            <Smartphone className="w-2.5 h-2.5" />
                            SMS
                          </span>
                        )}
                      </td>

                      {/* Purpose */}
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700">
                          {PURPOSE_LABELS[log.purpose] || log.purpose}
                        </span>
                      </td>

                      {/* OTP Code */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-xs font-extrabold tracking-wider px-2 py-1 bg-slate-100 rounded text-slate-800 border border-slate-200/70">
                            {displayCode}
                          </span>
                          {log.has_raw_code !== false && (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleReveal(log.id)}
                                className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition print:hidden"
                                title={isRevealed ? "কোড লুকান" : "কোড দেখুন"}
                              >
                                {isRevealed ? (
                                  <EyeOff className="w-3.5 h-3.5 text-rose-500" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5 text-purple-600" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyText(`code-${log.id}`, log.code)}
                                className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition print:hidden"
                                title="কোড কপি করুন"
                              >
                                {copiedId === `code-${log.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Attempts */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                            log.attempts >= maxAtt
                              ? "bg-rose-100 text-rose-700"
                              : log.attempts > 0
                              ? "bg-amber-100 text-amber-800"
                              : "text-slate-600"
                          }`}
                        >
                          {toBengaliDigits(log.attempts)}/{toBengaliDigits(maxAtt)}
                        </span>
                      </td>

                      {/* IP */}
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                        <div className="flex items-center gap-1">
                          <span>{log.ip_address}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(`ip-${log.id}`, log.ip_address)}
                            className="p-0.5 text-slate-400 hover:text-slate-700 print:hidden"
                            title="IP কপি করুন"
                          >
                            {copiedId === `ip-${log.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Sent & Expires Time */}
                      <td className="py-3 px-3 text-[11px] whitespace-nowrap">
                        <p className="text-slate-700 font-medium">
                          {formatBengaliDate(log.created_at)}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          মেয়াদ: {formatBengaliDate(log.expires_at)}
                        </p>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 text-center">
                        {renderStatusBadge(log)}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-right print:hidden">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setInspectOtpId(log.id)}
                            className="px-2 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 text-[11px] font-bold transition"
                          >
                            বিস্তারিত
                          </button>
                          {log.status === "PENDING" && (
                            <button
                              type="button"
                              onClick={() => handleInvalidateSingle(log)}
                              className="p-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition"
                              title="ওটিপি বাতিল করুন"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteSingle(log)}
                            className="p-1.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition"
                            title="রেকর্ড ডিলিট"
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
              {toBengaliDigits(logs.length)} টি প্রদর্শিত (মোট ম্যাচিং:{" "}
              {toBengaliDigits(counts.filtered)})
            </span>
            <span className="text-[11px] text-slate-400">
              • ডাটাবেজ মোট: {toBengaliDigits(counts.total)} টি • লাইফটাইম:{" "}
              {toBengaliDigits(counts.expiry_seconds)} সেকেন্ড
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

      {/* MOBILE FLOATING STICKY BULK ACTION BAR */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-3 left-3 right-3 z-40 md:hidden bg-slate-900 text-white rounded-2xl p-3 shadow-2xl border border-slate-700 flex items-center justify-between gap-2 print:hidden">
          <div className="min-w-0">
            <p className="text-xs font-bold">
              {toBengaliDigits(selectedIds.length)} টি ওটিপি নির্বাচিত
            </p>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-[10px] text-slate-300 underline"
            >
              বাতিল করুন
            </button>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isBulkRunning}
              onClick={() => executeBulkAction("invalidate")}
              className="px-2.5 py-2 rounded-xl bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>বাতিল</span>
            </button>
            <button
              type="button"
              disabled={isBulkRunning}
              onClick={() => executeBulkAction("delete")}
              className="px-2.5 py-2 rounded-xl bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ডিলিট</span>
            </button>
          </div>
        </div>
      )}

      {/* OTP DETAIL INSPECTOR DRAWER */}
      <OtpDetailDrawer
        otpId={inspectOtpId}
        onClose={() => setInspectOtpId(null)}
        onUpdated={(msg) => {
          showFeedback(msg, "success");
          fetchOtpData();
        }}
      />

      {/* TEST OTP DISPATCH MODAL */}
      {isTestModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[92dvh] overflow-y-auto">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-[#0b836c]" />
                <h3 className="font-bold text-sm text-slate-800">টেস্ট ওটিপি প্রেরণ করুন</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTestModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendTestOtp} className="p-4 sm:p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  প্রাপকের ইমেইল অথবা মোবাইল নম্বর *
                </label>
                <input
                  type="text"
                  required
                  placeholder="user@example.com অথবা 017XXXXXXXX"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm sm:text-xs focus:outline-none focus:border-[#0b836c] bg-slate-50/50"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  ইমেইল দিলে Email গেটওয়ে এবং মোবাইল নম্বর দিলে (SMS চালু থাকলে) SMS গেটওয়েতে যাবে।
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">উদ্দেশ্য (Purpose)</label>
                  <select
                    value={testPurpose}
                    onChange={(e) => setTestPurpose(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm sm:text-xs bg-white"
                  >
                    <option value="LOGIN">লগইন (LOGIN)</option>
                    <option value="REGISTRATION">নিবন্ধন (REGISTRATION)</option>
                    <option value="PASSWORD_RESET">পাসওয়ার্ড রিসেট</option>
                    <option value="DEVICE_SWAP">ডিভাইস সোয়াপ</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">চ্যানেল ওভাররাইড</label>
                  <select
                    value={testForceChannel}
                    onChange={(e) => setTestForceChannel(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm sm:text-xs bg-white"
                  >
                    <option value="">অটো (স্মার্ট রাউটিং)</option>
                    <option value="EMAIL">শুধু EMAIL</option>
                    <option value="SMS">শুধু SMS</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={testBypassRate}
                  onChange={(e) => setTestBypassRate(e.target.checked)}
                  className="rounded border-slate-300 text-[#0b836c] w-4 h-4"
                />
                <span className="font-semibold text-slate-700">
                  অ্যাডমিন টেস্টের জন্য রেট-লিমিট বাইপাস করুন
                </span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsTestModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={testSending}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0b836c] hover:bg-[#086c59] text-white shadow-xs flex items-center gap-1.5"
                >
                  {testSending ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>প্রেরণ হচ্ছে...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>ওটিপি পাঠান</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* OTP SECURITY POLICY MODAL */}
      {policyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] overflow-y-auto">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm text-slate-800">ওটিপি সিকিউরিটি পলিসি কনফিগারেশন</h3>
              </div>
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePolicy} className="p-4 sm:p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    মেয়াদ (সেকেন্ড: ৬০-৯০০)
                  </label>
                  <input
                    type="number"
                    min={60}
                    max={900}
                    value={policyForm.expiry_seconds}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, expiry_seconds: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm sm:text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    সর্বোচ্চ ভুল প্রচেষ্টা (১-১০)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={policyForm.max_attempts}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, max_attempts: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm sm:text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    রেট-লিমিট অনুরোধ (১-২০)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={policyForm.rate_limit_max}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, rate_limit_max: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm sm:text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    রেট-লিমিট উইন্ডো (মিনিট)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={policyForm.rate_limit_window_minutes}
                    onChange={(e) =>
                      setPolicyForm({
                        ...policyForm,
                        rate_limit_window_minutes: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm sm:text-xs font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPolicyModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0b836c] hover:bg-[#086c59] text-white shadow-xs"
                >
                  {savingPolicy ? "সংরক্ষণ হচ্ছে..." : "পলিসি সংরক্ষণ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RATE LIMIT UNBLOCK MODAL */}
      {rateUnblockModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Unlock className="w-4 h-4 text-amber-600" />
                <h3 className="font-bold text-sm text-slate-800">OTP রেট-লিমিট আনব্লক করুন</h3>
              </div>
              <button
                type="button"
                onClick={() => setRateUnblockModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleClearRateLimit} className="p-4 sm:p-5 space-y-4 text-xs">
              <p className="text-slate-600">
                কোনো শিক্ষার্থী/গ্রাহক ১৫ মিনিটে ৩ বারের বেশি ওটিপি অনুরোধ করে ব্লক হয়ে গেলে এখান থেকে আনব্লক করুন।
              </p>
              <input
                type="text"
                required
                placeholder="ইমেইল বা ফোন নম্বর (যেমন: 017XXXXXXXX)"
                value={unblockIdentifier}
                onChange={(e) => setUnblockIdentifier(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm sm:text-xs bg-slate-50/50"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRateUnblockModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={unblockSaving}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {unblockSaving ? "আনব্লক হচ্ছে..." : "রেট-লিমিট রিসেট করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CLEANUP MODAL */}
      {cleanupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] overflow-y-auto">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#0b836c]" />
                <h3 className="font-bold text-sm text-slate-800">ওটিপি লগ ক্লিনআপ ও মেইনটেন্যান্স</h3>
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
                onClick={() => handleRunCleanup("expired_only")}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-slate-900">১. মেয়াদোত্তীর্ণ ওটিপি ডিলিট (Expired)</p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    মেয়াদ শেষ হয়ে যাওয়া <strong>{toBengaliDigits(counts.expired)} টি</strong> ওটিপি মুছুন।
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-white font-bold shrink-0">
                  {cleanupRunning === "expired_only" ? "চলছে..." : "মুছুন"}
                </span>
              </button>

              <button
                type="button"
                disabled={cleanupRunning !== null}
                onClick={() => handleRunCleanup("expired_and_failed")}
                className="w-full text-left p-3.5 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100/70 transition flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-rose-950">২. মেয়াদোত্তীর্ণ ও ব্যর্থ সব লগ ডিলিট</p>
                  <p className="text-[11px] text-rose-800 mt-0.5">
                    মোট <strong>{toBengaliDigits(counts.expired + counts.failed)} টি</strong> মৃত ও ব্যর্থ রেকর্ড পরিষ্কার করবে।
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shrink-0">
                  {cleanupRunning === "expired_and_failed" ? "চলছে..." : "পরিষ্কার"}
                </span>
              </button>

              <button
                type="button"
                disabled={cleanupRunning !== null}
                onClick={() => handleRunCleanup("void_all_pending")}
                className="w-full text-left p-3.5 rounded-xl border border-amber-200 bg-amber-50/60 hover:bg-amber-100/70 transition flex items-start justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-amber-950">৩. চলমান সকল পেন্ডিং ওটিপি বাতিল (Emergency Void)</p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    বর্তমান <strong>{toBengaliDigits(counts.pending)} টি</strong> সক্রিয় ওটিপি কোড তাৎক্ষণিক অকার্যকর করবে।
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold shrink-0">
                  {cleanupRunning === "void_all_pending" ? "চলছে..." : "Void"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SMTP CONFIGURATION MODAL */}
      {smtpModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-[#edf7f5]">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#0b836c]" />
                <h3 className="font-bold text-sm text-slate-900">লাইভ ইমেইল SMTP কনফিগারেশন</h3>
              </div>
              <button type="button" onClick={() => setSmtpModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSmtp} className="p-4 sm:p-5 space-y-3.5 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                Gmail ব্যবহার করলে Host: <code className="font-mono font-bold">smtp.gmail.com</code>, Port: <code className="font-mono font-bold">587</code> এবং Google Account থেকে তৈরি <strong>১৬ ডিজিটের App Password</strong> দিন।
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">SMTP Host *</label>
                  <input
                    type="text"
                    value={smtpForm.smtp_host}
                    onChange={(e) => setSmtpForm({ ...smtpForm, smtp_host: e.target.value })}
                    placeholder="smtp.gmail.com"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Port *</label>
                  <input
                    type="number"
                    value={smtpForm.smtp_port}
                    onChange={(e) => setSmtpForm({ ...smtpForm, smtp_port: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">SMTP Username / Gmail *</label>
                <input
                  type="email"
                  value={smtpForm.smtp_user}
                  onChange={(e) => setSmtpForm({ ...smtpForm, smtp_user: e.target.value })}
                  placeholder="your-email@gmail.com"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  SMTP / App Password {gateway.has_smtp_password ? "(পরিবর্তন করতে চাইলে লিখুন)" : "*"}
                </label>
                <input
                  type="password"
                  value={smtpForm.smtp_password}
                  onChange={(e) => setSmtpForm({ ...smtpForm, smtp_password: e.target.value })}
                  placeholder={gateway.has_smtp_password ? "•••••••••••••••• (সংরক্ষিত আছে)" : "16-char Gmail App Password"}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  required={!gateway.has_smtp_password}
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">From Email (ঐচ্ছিক)</label>
                <input
                  type="email"
                  value={smtpForm.smtp_from_email}
                  onChange={(e) => setSmtpForm({ ...smtpForm, smtp_from_email: e.target.value })}
                  placeholder="পড়াশুনা <no-reply@porasuna.com>"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={smtpForm.smtp_use_tls}
                  onChange={(e) => setSmtpForm({ ...smtpForm, smtp_use_tls: e.target.checked })}
                  className="rounded border-slate-300 text-[#0b836c]"
                />
                <span>Use TLS (Port 587-এর জন্য চালু রাখুন)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSmtpModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingSmtp}
                  className="px-4 py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold flex items-center gap-1.5"
                >
                  {savingSmtp && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IN-APP CONFIRMATION DIALOG */}
      {confirmState && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className={`w-4 h-4 ${
                    confirmState.tone === "danger" ? "text-rose-600" : "text-amber-600"
                  }`}
                />
                <h3 className="font-bold text-sm text-slate-900">{confirmState.title}</h3>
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
              <p className="text-xs text-slate-600 leading-relaxed">{confirmState.description}</p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={() => setConfirmState(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={runConfirmedAction}
                  className={`px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 ${
                    confirmState.tone === "danger"
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-amber-600 hover:bg-amber-700"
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

export default function UserOtpPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-400">
          ওটিপি ভেরিফিকেশন কন্ট্রোল প্যানেল লোড হচ্ছে...
        </div>
      }
    >
      <UserOtpPageContent />
    </Suspense>
  );
}
