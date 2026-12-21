"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Smartphone,
  Laptop,
  Tablet,
  Search,
  Lock,
  Unlock,
  ChevronRight,
  ChevronLeft,
  AlertTriangle,
  RefreshCw,
  Trash2,
  RotateCcw,
  CheckCircle2,
  SlidersHorizontal,
  X,
  Plus,
  Copy,
  Check,
  FileSpreadsheet,
  Printer,
  ArrowUpDown,
  ShieldAlert,
  Users,
  Edit3,
  Globe,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import {
  DeviceItem,
  DeviceCounts,
  DeviceUserSummary,
  PaginationMeta,
  formatBengaliDate,
} from "@/components/dashboard/users/types";
import { AddDeviceModal } from "@/components/dashboard/users/AddDeviceModal";
import { DeviceDetailDrawer } from "@/components/dashboard/users/DeviceDetailDrawer";

const PRESET_RESET_REASONS = [
  "শিক্ষার্থীর মোবাইল/পিসি পরিবর্তন করায় রিসেট",
  "OS / ব্রাউজার রিইনস্টল করার কারণে ফিঙ্গারপ্রিন্ট বদলেছে",
  "অ্যাকাউন্ট সিকিউরিটি সতর্কতা (সন্দেহজনক লগইন)",
];

export default function UserDevicesPage() {
  const [viewMode, setViewMode] = useState<"devices" | "users">("devices");
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [userSummaries, setUserSummaries] = useState<DeviceUserSummary[]>([]);
  const [counts, setCounts] = useState<DeviceCounts>({
    filtered: 0,
    total: 0,
    active: 0,
    locked: 0,
    active_sessions: 0,
    users_with_devices: 0,
    users_at_limit: 0,
    conflict_users: 0,
    conflict_devices: 0,
    max_devices_per_user: 3,
    by_type: { WEB: 0, ANDROID: 0, IOS: 0 },
  });
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [slotFilter, setSlotFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [conflictOnly, setConflictOnly] = useState(false);
  const [dateFilter, setDateFilter] = useState("ALL");
  const [ordering, setOrdering] = useState("-last_active_at");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Selection & bulk actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Modals & Drawers
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<{
    user_id: string;
    user_email: string;
    user_name?: string;
    active_count?: number;
  } | null>(null);
  const [resetReason, setResetReason] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [isResolvingConflicts, setIsResolvingConflicts] = useState(false);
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

  const fetchDevices = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (activeFilter === "ACTIVE") q.set("is_active", "true");
      if (activeFilter === "LOCKED") q.set("is_active", "false");
      if (slotFilter !== "ALL") q.set("slot_number", slotFilter);
      if (typeFilter !== "ALL") q.set("device_type", typeFilter);
      if (conflictOnly) q.set("conflict_only", "true");
      if (dateFilter !== "ALL") q.set("last_active_filter", dateFilter);
      q.set("ordering", ordering);
      q.set("page", String(page));
      q.set("page_size", String(pageSize));
      q.set("include_summary", "true");

      const res: any = await apiClient.get(`/admin/devices?${q.toString()}`);
      if (res?.success && res.data) {
        setDevices(res.data.devices || []);
        if (res.data.counts) setCounts(res.data.counts);
        if (res.data.user_summaries) setUserSummaries(res.data.user_summaries);
        if (res.meta?.pagination) setPagination(res.meta.pagination);
      }
    } catch (err: any) {
      showFeedback(
        err?.message || "ডিভাইস তালিকা লোড করতে সমস্যা হয়েছে।",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [
    appliedSearch,
    activeFilter,
    slotFilter,
    typeFilter,
    conflictOnly,
    dateFilter,
    ordering,
    page,
    pageSize,
    showFeedback,
  ]);

  useEffect(() => {
    fetchDevices();
  }, [fetchDevices]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSelectedIds([]);
    setAppliedSearch(searchQuery);
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setAppliedSearch("");
    setActiveFilter("ALL");
    setSlotFilter("ALL");
    setTypeFilter("ALL");
    setConflictOnly(false);
    setDateFilter("ALL");
    setPage(1);
    setSelectedIds([]);
  };

  const activeFilterCount =
    (appliedSearch ? 1 : 0) +
    (activeFilter !== "ALL" ? 1 : 0) +
    (slotFilter !== "ALL" ? 1 : 0) +
    (typeFilter !== "ALL" ? 1 : 0) +
    (conflictOnly ? 1 : 0) +
    (dateFilter !== "ALL" ? 1 : 0);

  const handleSort = (field: string) => {
    setPage(1);
    setOrdering((prev) => (prev === field ? `-${field}` : field));
  };

  const handleCopyFingerprint = async (id: string, fp: string) => {
    try {
      await navigator.clipboard.writeText(fp);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {}
  };

  const exportDevicesRows = (rowsSource: DeviceItem[]) => {
    if (rowsSource.length === 0) {
      showFeedback("এক্সপোর্ট করার জন্য কোনো ডিভাইস নেই।", "error");
      return;
    }
    const headers = [
      "ডিভাইস আইডি",
      "ব্যবহারকারী",
      "ইমেইল",
      "ফোন",
      "ডিভাইসের নাম",
      "টাইপ",
      "স্লট",
      "সক্রিয় অবস্থা",
      "ফিঙ্গারপ্রিন্ট",
      "আইপি অ্যাড্রেস",
      "সক্রিয় সেশন",
      "নিবন্ধনের তারিখ",
      "সর্বশেষ সক্রিয়",
    ];
    const rows = rowsSource.map((d) => [
      d.id,
      d.user_name,
      d.user_email,
      d.user_phone,
      d.device_name,
      d.device_type,
      `Slot ${d.slot_number}`,
      d.is_active ? "Active" : "Locked",
      d.device_fingerprint,
      d.ip_address,
      d.active_sessions_count ?? 0,
      formatBengaliDate(d.registered_at),
      formatBengaliDate(d.last_active_at),
    ]);
    exportToExcelCSV(
      `porasuna-devices-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showFeedback(`${rowsSource.length} টি ডিভাইসের তথ্য CSV ফাইলে ডাউনলোড হয়েছে।`, "success");
  };

  // Toggle active lock state
  const handleToggleActive = async (deviceId: string) => {
    try {
      const res: any = await apiClient.post(`/admin/devices/${deviceId}/toggle-active`);
      if (res?.success) {
        showFeedback(res.data?.message || "ডিভাইস স্ট্যাটাস আপডেট হয়েছে।", "success");
        fetchDevices();
      } else {
        showFeedback(res?.error?.message || "অপারেশন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "অপারেশন ব্যর্থ হয়েছে।", "error");
    }
  };

  // Disconnect / Delete device
  const handleDeleteDevice = async (deviceId: string, deviceName?: string) => {
    if (
      !confirm(
        `আপনি কি নিশ্চিত যে '${deviceName || "এই ডিভাইস"}' সিস্টেম থেকে বিচ্ছিন্ন (মুছে ফেলতে) চান?`
      )
    ) {
      return;
    }
    try {
      const res: any = await apiClient.delete(`/admin/devices/${deviceId}`);
      if (res?.success) {
        showFeedback(
          res.data?.message || "ডিভাইসটি সফলভাবে বিচ্ছিন্ন করা হয়েছে।",
          "success"
        );
        setSelectedIds((prev) => prev.filter((id) => id !== deviceId));
        fetchDevices();
      }
    } catch (err: any) {
      showFeedback(err?.message || "ডিলিট ব্যর্থ হয়েছে।", "error");
    }
  };

  // Auto-resolve slot & 2-device limit conflicts
  const handleResolveConflicts = async (userId?: string) => {
    const confirmMsg = userId
      ? "এই ইউজারের অতিরিক্ত সক্রিয় ডিভাইস লক করে স্লট ১ ও ২ স্বয়ংক্রিয়ভাবে ঠিক করা হবে। নিশ্চিত?"
      : `${counts.conflict_users} জন ইউজারের অতিরিক্ত ডিভাইস ও ডুপ্লিকেট স্লট কনফ্লিক্ট স্বয়ংক্রিয়ভাবে সমাধান করা হবে (সর্বশেষ সক্রিয় ২টি ডিভাইস রেখে বাকিগুলো লক ও অডিট লগ হবে)। নিশ্চিত?`;
    if (!confirm(confirmMsg)) return;

    setIsResolvingConflicts(true);
    try {
      const res: any = await apiClient.post("/admin/devices/resolve-conflicts", {
        user_id: userId || undefined,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "কনফ্লিক্ট সমাধান সম্পন্ন হয়েছে!", "success");
        fetchDevices();
      } else {
        showFeedback(res?.error?.message || "কনফ্লিক্ট সমাধান ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "কনফ্লিক্ট সমাধান ব্যর্থ হয়েছে।", "error");
    } finally {
      setIsResolvingConflicts(false);
    }
  };

  // Confirm user-wide device reset with audit reason
  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setIsResetting(true);
    try {
      const res: any = await apiClient.post(
        `/admin/users/${resetTarget.user_id}/reset-devices`,
        { reason: resetReason.trim() || "Customer Support Device Reset" }
      );
      if (res?.success) {
        showFeedback(
          `${resetTarget.user_email}-এর সকল ডিভাইস রিসেট ও অডিট লগ সম্পন্ন হয়েছে!`,
          "success"
        );
        setResetTarget(null);
        setResetReason("");
        fetchDevices();
      } else {
        showFeedback(res?.error?.message || "রিসেট ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "রিসেট ব্যর্থ হয়েছে।", "error");
    } finally {
      setIsResetting(false);
    }
  };

  // Bulk selection & actions
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(devices.map((d) => d.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleRunBulkAction = async () => {
    if (!bulkAction || selectedIds.length === 0) return;

    if (bulkAction === "export_selected") {
      const selectedRows = devices.filter((d) => selectedIds.includes(d.id));
      exportDevicesRows(selectedRows);
      setBulkAction("");
      return;
    }

    if (bulkAction === "delete") {
      if (
        !confirm(
          `আপনি কি নিশ্চিত যে নির্বাচিত ${selectedIds.length} টি ডিভাইস স্থায়ীভাবে মুছে ফেলতে চান?`
        )
      ) {
        return;
      }
    }

    let reasonText: string | undefined;
    if (bulkAction === "reset_with_audit") {
      const entered = prompt(
        "নির্বাচিত ইউজারদের ডিভাইস রিসেটের কারণ লিখুন (Audit Log):",
        "Bulk Support Device Reset"
      );
      if (entered === null) return;
      reasonText = entered.trim() || "Bulk Support Device Reset";
    }

    setIsBulkRunning(true);
    try {
      const res: any = await apiClient.post("/admin/devices/bulk-action", {
        device_ids: selectedIds,
        action: bulkAction,
        reason: reasonText,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "বাল্ক অ্যাকশন সফল হয়েছে!", "success");
        setSelectedIds([]);
        setBulkAction("");
        fetchDevices();
      } else {
        showFeedback(res?.error?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
    } finally {
      setIsBulkRunning(false);
    }
  };

  const getDeviceTypeBadge = (type: string) => {
    if (type === "ANDROID") {
      return {
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
        Icon: Smartphone,
      };
    }
    if (type === "IOS") {
      return {
        cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
        Icon: Tablet,
      };
    }
    return {
      cls: "bg-blue-50 text-blue-700 border-blue-200",
      Icon: Laptop,
    };
  };

  const currentYear = new Date().getFullYear();

  const filterSelects = (
    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto text-xs">
      <select
        value={activeFilter}
        onChange={(e) => {
          setActiveFilter(e.target.value);
          setPage(1);
          setSelectedIds([]);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="ALL">সকল স্ট্যাটাস</option>
        <option value="ACTIVE">সক্রিয় (Active)</option>
        <option value="LOCKED">লকড (Locked)</option>
      </select>

      <select
        value={slotFilter}
        onChange={(e) => {
          setSlotFilter(e.target.value);
          setPage(1);
          setSelectedIds([]);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="ALL">সকল স্লট</option>
        <option value="1">স্লট ১ (Slot 1)</option>
        <option value="2">স্লট ২ (Slot 2)</option>
      </select>

      <select
        value={typeFilter}
        onChange={(e) => {
          setTypeFilter(e.target.value);
          setPage(1);
          setSelectedIds([]);
        }}
        className="flex-1 sm:flex-none min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
      >
        <option value="ALL">সকল ডিভাইস</option>
        <option value="WEB">ওয়েব (Web)</option>
        <option value="ANDROID">অ্যান্ড্রয়েড (Android)</option>
        <option value="IOS">আইওএস (iOS)</option>
      </select>

      <button
        type="button"
        onClick={() => {
          setConflictOnly((v) => !v);
          setPage(1);
          setSelectedIds([]);
        }}
        className={`px-3 py-2 sm:py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition ${
          conflictOnly
            ? "bg-amber-500 text-white border-amber-500 shadow-2xs"
            : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
        }`}
      >
        <ShieldAlert className="w-3.5 h-3.5" />
        <span>কনফ্লিক্ট ({counts.conflict_users})</span>
      </button>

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
    <div className="p-3 sm:p-5 lg:p-7 space-y-4 sm:space-y-5 flex-1 min-w-0">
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
            onClick={() => setFeedbackMsg(null)}
            className="p-1 hover:opacity-75 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner (Clean Migrated Design without localhost Django Admin link) */}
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
            <span className="text-[#0b836c]">নিবন্ধিত ডিভাইসসমূহ</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 flex items-center gap-2 leading-snug">
              <div className="p-2 rounded-xl bg-gradient-to-br from-[#0b836c] to-teal-700 text-white shadow-xs shrink-0">
                <Smartphone className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span>নিবন্ধিত ডিভাইস ও স্মার্ট DRM কন্ট্রোল</span>
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2]">
              Smart {counts.max_devices_per_user}-Device Lock
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-1">
            হার্ডওয়্যার ফিঙ্গারপ্রিন্ট, স্লট বরাদ্দ, লাইভ সেশন ও ১-ক্লিক সাপোর্ট ডিভাইস রিসেট পরিচালনা করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0 print:hidden">
          <button
            type="button"
            onClick={fetchDevices}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
            title="রিফ্রেশ করুন"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? "animate-spin text-[#0b836c]" : ""}`}
            />
          </button>

          <Link
            href="/dashboard/users/resets?open_policy=1"
            className="px-3 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 font-semibold text-xs flex items-center gap-1.5 transition"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>ডিভাইস সীমা সেটিংস</span>
          </Link>

          <button
            type="button"
            onClick={() => exportDevicesRows(devices)}
            className="px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs flex items-center gap-1.5 transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>ডিভাইস CSV</span>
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
            onClick={() => setIsAddModalOpen(true)}
            className="w-full sm:w-auto justify-center px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm shadow-[#0b836c]/30 transition"
          >
            <Plus className="w-4 h-4" />
            <span>+ ডিভাইস যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* Live Conflict Detection & 1-Click Auto-Fix Banner */}
      {counts.conflict_users > 0 && (
        <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 border border-amber-300 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-xs sm:text-sm text-amber-950">
                ⚠️ স্মার্ট ২-ডিভাইস সীমা / স্লট কনফ্লিক্ট শনাক্ত হয়েছে!
              </h3>
              <p className="text-[11px] sm:text-xs text-amber-800 mt-0.5">
                বর্তমানে <strong>{counts.conflict_users} জন ইউজারের</strong> অধীনে{" "}
                <strong>{counts.conflict_devices} টি সক্রিয় ডিভাইস</strong> ২-ডিভাইস সীমা বা একই স্লট নম্বরের নিয়ম লঙ্ঘন করছে।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setViewMode("devices");
                setConflictOnly(true);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-white hover:bg-amber-100/70 text-amber-900 border border-amber-300 text-xs font-bold transition"
            >
              কনফ্লিক্ট দেখুন
            </button>
            <button
              type="button"
              disabled={isResolvingConflicts}
              onClick={() => handleResolveConflicts()}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {isResolvingConflicts
                  ? "সমাধান হচ্ছে..."
                  : "১-ক্লিক অটো-ফিক্স করুন"}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 4 Vibrant Mobile-First KPI Cards (2x2 on phones, 4-col on lg) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 print:hidden">
        <div className="bg-gradient-to-br from-[#0b836c] to-teal-700 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-emerald-100 truncate">
              মোট নিবন্ধিত ডিভাইস
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {counts.total} টি
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              Web:{counts.by_type?.WEB ?? 0} • And:{counts.by_type?.ANDROID ?? 0} • iOS:{counts.by_type?.IOS ?? 0}
            </span>
          </div>
          <Smartphone className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-emerald-600 to-green-700 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-emerald-100 truncate">
              সক্রিয় ডিভাইস (Active)
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {counts.active} টি
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              ● {counts.active_sessions} লাইভ সেশন যুক্ত
            </span>
          </div>
          <CheckCircle2 className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-slate-700 to-slate-900 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-300 truncate">
              লকড / বিচ্ছিন্ন ডিভাইস
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {counts.locked} টি
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/15 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              লক করলে সেশন রিভোক হয়
            </span>
          </div>
          <Lock className="w-6 h-6 sm:w-9 sm:h-9 text-white/25 shrink-0" />
        </div>

        <div
          className={`bg-gradient-to-br rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2 ${
            counts.conflict_users > 0
              ? "from-amber-500 to-rose-600"
              : "from-indigo-600 to-purple-700"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-white/85 truncate">
              ইউজার সীমা ও কনফ্লিক্ট
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {counts.users_at_limit} / {counts.users_with_devices}
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 inline-block font-medium truncate max-w-full">
              {counts.conflict_users > 0
                ? `⚠️ ${counts.conflict_users} জন কনফ্লিক্ট`
                : "সকল স্লট সুরক্ষিত (≤2)"}
            </span>
          </div>
          <ShieldAlert className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </div>
      </div>

      {/* View Mode Switcher + Related Section Links */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-1.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-1 overflow-x-auto text-xs font-semibold">
          <button
            type="button"
            onClick={() => setViewMode("devices")}
            className={`px-3.5 py-2 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
              viewMode === "devices"
                ? "bg-[#0b836c] text-white shadow-xs font-bold"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>ডিভাইস তালিকা ({counts.filtered})</span>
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
            <span>ইউজার অনুযায়ী সারসংক্ষেপ ({counts.users_with_devices})</span>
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
            href="/dashboard/users/sessions"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <Globe className="w-3 h-3" />
            <span>সক্রিয় সেশন</span>
          </Link>
          <Link
            href="/dashboard/users/resets"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <RotateCcw className="w-3 h-3" />
            <span>রিসেট অডিট</span>
          </Link>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* VIEW 1: DEVICES LIST & COMPLETE DJANGO ADMIN FILTERING               */}
      {/* ==================================================================== */}
      {viewMode === "devices" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          {/* Search Bar & Desktop Filter Row / Mobile Filter Button */}
          <div className="p-3 sm:p-3.5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 print:hidden">
            <div className="flex items-center gap-2 w-full lg:w-96 min-w-0">
              <form
                onSubmit={handleSearchSubmit}
                className="flex-1 flex items-center gap-1.5 min-w-0"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="ইউজার, নাম, ডিভাইস, ফিঙ্গারপ্রিন্ট বা আইপি..."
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

          {/* Django Admin Date Hierarchy Chips (last_active_at) */}
          <div className="px-3 sm:px-4 py-2 border-b border-slate-100 bg-slate-50/30 flex items-center gap-1.5 sm:gap-2 text-xs text-slate-600 overflow-x-auto print:hidden">
            <span className="font-semibold text-slate-500 shrink-0 text-[11px]">
              সর্বশেষ সক্রিয় (last_active_at):
            </span>
            {[
              { key: "ALL", label: "সকল" },
              { key: "today", label: "আজ" },
              { key: "7days", label: "শেষ ৭ দিন" },
              { key: "this_month", label: "এই মাস" },
              { key: "this_year", label: String(currentYear) },
            ].map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => {
                  setDateFilter(d.key);
                  setPage(1);
                  setSelectedIds([]);
                }}
                className={`px-2.5 py-1 sm:py-0.5 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition ${
                  dateFilter === d.key
                    ? "bg-[#edf7f5] text-[#0b836c] font-bold border border-[#a9ddd2]"
                    : "hover:bg-slate-100"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          {/* Compact Bulk Action Bar (Fixed Gap on Desktop + Full Width on Mobile) */}
          <div className="p-3 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-slate-700 shrink-0">কাজ:</span>
                <select
                  value={bulkAction}
                  onChange={(e) => setBulkAction(e.target.value)}
                  className="w-full sm:w-72 min-w-0 max-w-full px-3 py-2 sm:py-1.5 border border-slate-300 rounded-lg text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-[#0b836c]"
                >
                  <option value="">- Select an action -</option>
                  <option value="unlock">নির্বাচিত ডিভাইস আনলক করুন (Unlock)</option>
                  <option value="lock">নির্বাচিত ডিভাইস লক ও সেশন রিভোক (Lock)</option>
                  <option value="revoke_sessions">সক্রিয় সেশন ফোর্স রিভোক করুন</option>
                  <option value="reset_with_audit">সংশ্লিষ্ট ইউজারের সব ডিভাইস রিসেট (Audit)</option>
                  <option value="export_selected">নির্বাচিত ডিভাইস CSV এক্সপোর্ট</option>
                  <option value="delete">স্থায়ীভাবে বিচ্ছিন্ন করুন (Delete)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleRunBulkAction}
                disabled={isBulkRunning || !bulkAction || selectedIds.length === 0}
                className={`w-full sm:w-auto px-4 py-2 sm:py-1.5 rounded-lg font-bold text-xs shadow-2xs transition ${
                  selectedIds.length > 0 && bulkAction
                    ? "bg-[#0b836c] hover:bg-[#086c59] text-white cursor-pointer"
                    : "bg-slate-200 text-slate-400 cursor-not-allowed"
                }`}
              >
                {isBulkRunning ? "Running..." : "Run"}
              </button>
            </div>

            <span className="text-[11px] text-slate-500 font-medium self-end sm:self-auto shrink-0">
              {selectedIds.length} of {devices.length} selected
            </span>
          </div>

          {/* Mobile Touch Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100 print:hidden">
            {devices.length > 0 && !loading && (
              <div className="px-3.5 py-2.5 bg-slate-50/70 flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={devices.length > 0 && selectedIds.length === devices.length}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] w-4 h-4 cursor-pointer"
                  />
                  <span>সকল ডিভাইস সিলেক্ট করুন</span>
                </label>
                <span className="text-[11px] text-slate-500">{devices.length} টি</span>
              </div>
            )}

            {loading ? (
              <div className="py-10 text-center text-slate-400 text-xs">
                <RefreshCw className="w-5 h-5 animate-spin text-[#0b836c] mx-auto mb-2" />
                ডিভাইস ডাটা লোড হচ্ছে...
              </div>
            ) : devices.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-xs px-4">
                নির্বাচিত ফিল্টারে কোনো নিবন্ধিত ডিভাইস পাওয়া যায়নি।
              </div>
            ) : (
              devices.map((d) => {
                const isSelected = selectedIds.includes(d.id);
                const { cls, Icon: DevIcon } = getDeviceTypeBadge(d.device_type);
                return (
                  <div
                    key={d.id}
                    className={`p-3.5 space-y-2.5 text-xs ${
                      isSelected ? "bg-[#edf7f5]/70" : "bg-white"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelect(d.id)}
                        className="mt-1 rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] w-4 h-4 cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setEditingDeviceId(d.id)}
                              className="font-bold text-sm text-slate-900 hover:text-[#0b836c] truncate block max-w-full text-left"
                            >
                              {d.device_name}
                            </button>
                            <p className="text-[11px] font-semibold text-slate-700 truncate">
                              {d.user_name}
                            </p>
                            <p className="text-[11px] font-mono text-blue-600 break-all">
                              {d.user_email}
                            </p>
                          </div>
                          {d.is_active ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              সক্রিয়
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                              <Lock className="w-3 h-3 text-rose-600" />
                              লকড
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[10px]">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-bold ${cls}`}
                          >
                            <DevIcon className="w-3 h-3" />
                            {d.device_type}
                          </span>
                          <span className="px-2 py-0.5 rounded font-mono font-bold bg-slate-100 text-slate-700">
                            স্লট {d.slot_number}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold border ${
                              d.user_is_exempt
                                ? "bg-purple-50 text-purple-800 border-purple-200"
                                : d.has_conflict
                                ? "bg-amber-50 text-amber-800 border-amber-300"
                                : "bg-blue-50 text-blue-700 border-blue-200"
                            }`}
                          >
                            {d.user_is_exempt
                              ? `👑 সীমাহীন (${d.user_active_devices_count ?? 1} সক্রিয়)`
                              : `${d.has_conflict ? "⚠️ " : ""}${
                                  d.user_active_devices_count ?? 1
                                }/${counts.max_devices_per_user} ডিভাইস`}
                          </span>
                          {(d.active_sessions_count ?? 0) > 0 && (
                            <span className="px-2 py-0.5 rounded font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              ● {d.active_sessions_count} সেশন
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 mt-2 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200/70">
                          <span className="font-mono text-[10px] text-slate-600 truncate flex-1">
                            {d.device_fingerprint}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyFingerprint(d.id, d.device_fingerprint)
                            }
                            className="p-1 text-slate-500 hover:text-slate-800 shrink-0"
                            title="ফিঙ্গারপ্রিন্ট কপি"
                          >
                            {copiedId === d.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400 mt-1.5">
                          <span className="font-mono">IP: {d.ip_address}</span>
                          <span>সক্রিয়: {formatBengaliDate(d.last_active_at)}</span>
                        </div>

                        <div className="flex items-center gap-1.5 mt-2.5">
                          <button
                            type="button"
                            onClick={() => setEditingDeviceId(d.id)}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 text-[11px] font-bold flex items-center justify-center gap-1 transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>বিস্তারিত</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(d.id)}
                            className={`flex-1 py-2 px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                              d.is_active
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            }`}
                          >
                            {d.is_active ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                            <span>{d.is_active ? "লক" : "আনলক"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setResetTarget({
                                user_id: d.user_id,
                                user_email: d.user_email,
                                user_name: d.user_name,
                                active_count: d.user_active_devices_count,
                              })
                            }
                            className="p-2 rounded-xl bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2] transition"
                            title="ইউজার ডিভাইস রিসেট"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDevice(d.id, d.device_name)}
                            className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 transition"
                            title="ডিভাইস ডিলিট"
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
                      checked={devices.length > 0 && selectedIds.length === devices.length}
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] cursor-pointer"
                    />
                  </th>
                  <th
                    onClick={() => handleSort("user__email")}
                    className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                  >
                    <div className="flex items-center gap-1">
                      <span>ব্যবহারকারী ও সীমা</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("device_name")}
                    className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                  >
                    <div className="flex items-center gap-1">
                      <span>ডিভাইস ও ফিঙ্গারপ্রিন্ট</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </div>
                  </th>
                  <th className="py-3 px-3">টাইপ</th>
                  <th
                    onClick={() => handleSort("slot_number")}
                    className="py-3 px-3 text-center cursor-pointer hover:text-[#0b836c] transition"
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>স্লট</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("is_active")}
                    className="py-3 px-3 text-center cursor-pointer hover:text-[#0b836c] transition"
                  >
                    স্ট্যাটাস
                  </th>
                  <th className="py-3 px-3">আইপি ও সেশন</th>
                  <th
                    onClick={() => handleSort("last_active_at")}
                    className="py-3 px-3 cursor-pointer hover:text-[#0b836c] transition"
                  >
                    <div className="flex items-center gap-1">
                      <span>সর্বশেষ সক্রিয়</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </div>
                  </th>
                  <th className="py-3 px-3 text-right print:hidden">অ্যাকশন</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin text-[#0b836c]" />
                        <span>ডিভাইস ডাটা লোড হচ্ছে...</span>
                      </div>
                    </td>
                  </tr>
                ) : devices.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      নির্বাচিত ফিল্টারে কোনো নিবন্ধিত ডিভাইস পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  devices.map((d) => {
                    const isSelected = selectedIds.includes(d.id);
                    const { cls, Icon: DevIcon } = getDeviceTypeBadge(d.device_type);
                    return (
                      <tr
                        key={d.id}
                        className={`transition ${
                          isSelected
                            ? "bg-[#edf7f5]/70"
                            : d.has_conflict
                            ? "bg-amber-50/40 hover:bg-amber-50/70"
                            : "hover:bg-slate-50/70"
                        }`}
                      >
                        <td className="py-3 px-3 print:hidden">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(d.id)}
                            className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] cursor-pointer"
                          />
                        </td>

                        {/* User & Slot Count */}
                        <td className="py-3 px-3">
                          <div className="flex flex-col">
                            <span className="font-bold text-slate-900">
                              {d.user_name}
                            </span>
                            <span className="text-[11px] font-mono text-blue-600">
                              {d.user_email}
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {d.user_phone && d.user_phone !== "-" && (
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {d.user_phone}
                                </span>
                              )}
                              <span
                                className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                                  d.user_is_exempt
                                    ? "bg-purple-50 text-purple-800 border-purple-200"
                                    : d.has_conflict
                                    ? "bg-amber-100 text-amber-800 border-amber-300"
                                    : "bg-slate-100 text-slate-600 border-slate-200"
                                }`}
                              >
                                {d.user_is_exempt
                                  ? `👑 সীমাহীন (${d.user_active_devices_count ?? 1}টি)`
                                  : `${d.has_conflict ? "⚠️ " : ""}${
                                      d.user_active_devices_count ?? 1
                                    }/${counts.max_devices_per_user} সক্রিয়`}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Device Name & Copyable Fingerprint */}
                        <td className="py-3 px-3">
                          <div className="flex flex-col">
                            <button
                              type="button"
                              onClick={() => setEditingDeviceId(d.id)}
                              className="font-bold text-slate-800 hover:text-[#0b836c] text-left truncate max-w-[190px]"
                            >
                              {d.device_name}
                            </button>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span
                                className="text-[10px] font-mono text-slate-500 truncate max-w-[140px]"
                                title={d.device_fingerprint}
                              >
                                {d.device_fingerprint}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyFingerprint(d.id, d.device_fingerprint)
                                }
                                className="p-0.5 text-slate-400 hover:text-slate-700 print:hidden"
                                title="ফিঙ্গারপ্রিন্ট কপি করুন"
                              >
                                {copiedId === d.id ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          </div>
                        </td>

                        {/* Device Type */}
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${cls}`}
                          >
                            <DevIcon className="w-3 h-3" />
                            {d.device_type}
                          </span>
                        </td>

                        {/* Slot Number */}
                        <td className="py-3 px-3 text-center">
                          <span className="px-2 py-0.5 rounded font-mono font-bold text-[11px] bg-slate-100 text-slate-700">
                            স্লট {d.slot_number}
                          </span>
                        </td>

                        {/* Is Active */}
                        <td className="py-3 px-3 text-center">
                          {d.is_active ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              সক্রিয়
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <Lock className="w-3 h-3 text-rose-600" />
                              লকড
                            </span>
                          )}
                        </td>

                        {/* IP & Live Sessions */}
                        <td className="py-3 px-3">
                          <p className="font-mono text-[11px] text-slate-700">
                            {d.ip_address}
                          </p>
                          {(d.active_sessions_count ?? 0) > 0 ? (
                            <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              ● {d.active_sessions_count} সক্রিয় সেশন
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400">
                              ০ সেশন
                            </span>
                          )}
                        </td>

                        {/* Last Active & Registered */}
                        <td className="py-3 px-3 text-[11px] whitespace-nowrap">
                          <p className="text-slate-700 font-medium">
                            {formatBengaliDate(d.last_active_at)}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            যুক্ত: {formatBengaliDate(d.registered_at)}
                          </p>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-3 text-right print:hidden">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingDeviceId(d.id)}
                              className="px-2 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 text-[11px] font-bold transition"
                              title="বিস্তারিত দেখুন ও এডিট করুন"
                            >
                              এডিট
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(d.id)}
                              className={`p-1.5 rounded-lg border transition ${
                                d.is_active
                                  ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                              }`}
                              title={d.is_active ? "ডিভাইস লক করুন" : "ডিভাইস আনলক করুন"}
                            >
                              {d.is_active ? (
                                <Lock className="w-3.5 h-3.5" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setResetTarget({
                                  user_id: d.user_id,
                                  user_email: d.user_email,
                                  user_name: d.user_name,
                                  active_count: d.user_active_devices_count,
                                })
                              }
                              className="p-1.5 rounded-lg bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2] hover:bg-[#d2ede7] transition"
                              title="ইউজারের সব ডিভাইস রিসেট (Audit)"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDevice(d.id, d.device_name)}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 transition"
                              title="ডিভাইস বিচ্ছিন্ন করুন"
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
                {devices.length} টি প্রদর্শিত (মোট ম্যাচিং: {counts.filtered})
              </span>
              <span className="text-[11px] text-slate-400">
                ডেটাবেজ মোট: {counts.total} টি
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
                  পৃষ্ঠা {pagination.page} / {pagination.total_pages}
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
      {/* VIEW 2: BY-USER DRM SLOT SUMMARY                                     */}
      {/* ==================================================================== */}
      {viewMode === "users" && (
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin text-[#0b836c] mx-auto mb-2" />
              ইউজার ডিভাইস সারসংক্ষেপ লোড হচ্ছে...
            </div>
          ) : userSummaries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              কোনো নিবন্ধিত ডিভাইসধারী ইউজার পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {userSummaries.map((us) => (
                <div
                  key={us.user_id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs space-y-3 ${
                    us.has_conflict
                      ? "border-amber-300 ring-1 ring-amber-200/70"
                      : "border-slate-200/90"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-sm text-slate-900 truncate">
                          {us.user_name}
                        </h3>
                        {us.is_staff && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
                            Staff
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-blue-600 break-all">
                        {us.user_email}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {us.user_phone} • {us.active_sessions_count} সক্রিয় সেশন • {us.resets_count} রিসেট অডিট
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                          us.is_exempt
                            ? "bg-purple-50 text-purple-800 border-purple-200"
                            : us.has_conflict
                            ? "bg-amber-100 text-amber-800 border-amber-300"
                            : us.active_count >= counts.max_devices_per_user
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {us.is_exempt
                          ? `👑 সীমাহীন (${us.active_count} সক্রিয় / মোট ${us.total_count})`
                          : `${us.has_conflict ? "⚠️ কনফ্লিক্ট: " : ""}${
                              us.active_count
                            }/${counts.max_devices_per_user} সক্রিয় (মোট ${us.total_count})`}
                      </span>
                    </div>
                  </div>

                  {/* Devices inside User Card */}
                  <div className="space-y-2">
                    {us.devices.map((ud) => {
                      const { cls, Icon: DevIcon } = getDeviceTypeBadge(ud.device_type);
                      return (
                        <div
                          key={ud.id}
                          onClick={() => setEditingDeviceId(ud.id)}
                          className="p-2.5 rounded-xl border border-slate-200 hover:border-[#0b836c] bg-slate-50/50 cursor-pointer flex items-center justify-between gap-2 text-xs transition"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`p-1.5 rounded-lg border shrink-0 ${cls}`}
                            >
                              <DevIcon className="w-3.5 h-3.5" />
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 truncate">
                                {ud.device_name}
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono">
                                স্লট {ud.slot_number} • {ud.ip_address} •{" "}
                                {formatBengaliDate(ud.last_active_at)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              ud.is_active
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {ud.is_active ? "Active" : "Locked"}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Per-user quick actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {us.has_conflict && (
                      <button
                        type="button"
                        disabled={isResolvingConflicts}
                        onClick={() => handleResolveConflicts(us.user_id)}
                        className="flex-1 py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1 transition"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>স্লট ফিক্স করুন</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setResetTarget({
                          user_id: us.user_id,
                          user_email: us.user_email,
                          user_name: us.user_name,
                          active_count: us.active_count,
                        })
                      }
                      className="flex-1 py-2 px-3 rounded-xl bg-[#edf7f5] hover:bg-[#d2ede7] text-[#0b836c] border border-[#a9ddd2] text-xs font-bold flex items-center justify-center gap-1 transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>সব রিসেট (Audit)</span>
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
      {/* ADD DEVICE MODAL                                                     */}
      {/* ==================================================================== */}
      <AddDeviceModal
        open={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={(msg) => {
          setIsAddModalOpen(false);
          showFeedback(msg, "success");
          fetchDevices();
        }}
      />

      {/* ==================================================================== */}
      {/* DEVICE INSPECTOR & EDIT DRAWER                                       */}
      {/* ==================================================================== */}
      <DeviceDetailDrawer
        deviceId={editingDeviceId}
        onClose={() => setEditingDeviceId(null)}
        onUpdated={(msg) => {
          showFeedback(msg, "success");
          fetchDevices();
        }}
      />

      {/* ==================================================================== */}
      {/* 1-CLICK USER DEVICE RESET MODAL WITH QUICK REASON CHIPS              */}
      {/* ==================================================================== */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[92dvh] overflow-y-auto">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-[#0b836c]" />
                <h3 className="font-bold text-sm text-slate-800">
                  ইউজারের সকল ডিভাইস রিসেট (Support Audit)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReset} className="p-4 sm:p-5 space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1">
                <p className="font-bold">⚠️ ইউজার-ভিত্তিক পূর্ণ ডিভাইস রিসেট:</p>
                <p>
                  ব্যবহারকারী <strong>{resetTarget.user_email}</strong> এর বর্তমানে{" "}
                  <strong>{resetTarget.active_count ?? 1} টি সক্রিয় ডিভাইস</strong>{" "}
                  ও সব সক্রিয় JWT সেশন লক/রিভোক করা হবে এবং সাপোর্ট অডিট রেকর্ডে সংরক্ষিত থাকবে।
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-slate-500">
                  দ্রুত কারণ নির্বাচন (১-ট্যাপ):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_RESET_REASONS.map((txt) => (
                    <button
                      key={txt}
                      type="button"
                      onClick={() => setResetReason(txt)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium text-left transition ${
                        resetReason === txt
                          ? "bg-[#edf7f5] text-[#0b836c] border-[#0b836c] font-bold"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {txt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  রিসেট করার কারণ (Audit Log Reason) *
                </label>
                <textarea
                  required
                  rows={3}
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  placeholder="কারণ লিখুন (যেমন: শিক্ষার্থীর ডিভাইস পরিবর্তনের অনুরোধ, টিকিট #402)"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm sm:text-xs focus:outline-none focus:border-[#0b836c] bg-slate-50/50"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isResetting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0b836c] hover:bg-[#086c59] text-white shadow-xs transition flex items-center gap-1.5"
                >
                  {isResetting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>রিসেট হচ্ছে...</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>রিসেট নিশ্চিত করুন</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
