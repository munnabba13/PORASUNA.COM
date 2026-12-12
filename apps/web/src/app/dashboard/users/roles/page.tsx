"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import {
  ShieldCheck,
  Search,
  Plus,
  Users,
  CheckCircle2,
  Lock,
  ChevronRight,
  ChevronLeft,
  Trash2,
  RefreshCw,
  X,
  AlertTriangle,
  UserCheck,
  Shield,
  ExternalLink,
  FileSpreadsheet,
  Printer,
  Eye,
  SlidersHorizontal,
  Check,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { downloadServerCSV } from "@/lib/export-utils";
import {
  RoleOption,
  PaginationMeta,
  UserRoleAllocationItem,
  UserRoleAllocationCounts,
  UserRoleCandidate,
  getBackendOrigin,
  formatBengaliDate,
  formatBengaliRelativeTime,
  toBengaliDigits,
} from "@/components/dashboard/users/types";
import {
  UserRoleDetailDrawer,
  getRoleBadgeClasses,
} from "@/components/dashboard/users/UserRoleDetailDrawer";

function UserRolesPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const initialRoleFilter = searchParams.get("role") || "ALL";
  const initialSearch = searchParams.get("search") || "";
  const initialAssignedBy = searchParams.get("assigned_by") || "ALL";
  const initialUserStatus = searchParams.get("user_status") || "ALL";
  const initialAssignedAt = searchParams.get("date") || "all";
  const initialOrdering = searchParams.get("sort") || "-assigned_at";

  const [roleAssignments, setRoleAssignments] = useState<UserRoleAllocationItem[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [counts, setCounts] = useState<UserRoleAllocationCounts>({
    total_allocations: 0,
    filtered: 0,
    unique_users: 0,
    super_admin_count: 0,
    admin_staff_count: 0,
    customer_count: 0,
    custom_role_count: 0,
    system_assigned_count: 0,
  });
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });

  // Filters & UI state
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [appliedSearch, setAppliedSearch] = useState(initialSearch);
  const [selectedRoleFilter, setSelectedRoleFilter] = useState(initialRoleFilter);
  const [assignedByFilter, setAssignedByFilter] = useState(initialAssignedBy);
  const [userStatusFilter, setUserStatusFilter] = useState(initialUserStatus);
  const [assignedAtFilter, setAssignedAtFilter] = useState(initialAssignedAt);
  const [ordering, setOrdering] = useState(initialOrdering);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Selection & Drawer
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inspectId, setInspectId] = useState<string | null>(null);

  // Assign Modal State
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [candidateSearch, setCandidateSearch] = useState("");
  const [candidates, setCandidates] = useState<UserRoleCandidate[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Revoke Confirmation Modal State
  const [revokeTarget, setRevokeTarget] = useState<{
    mode: "single" | "bulk";
    id?: string;
    userLabel?: string;
    roleName?: string;
    roleId?: string;
    ids?: string[];
  } | null>(null);
  const [revoking, setRevoking] = useState(false);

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
    }, 320);
    return () => clearTimeout(t);
  }, [searchQuery, appliedSearch]);

  const fetchRolesCatalog = useCallback(async () => {
    try {
      const rolesRes: any = await apiClient.get("/admin/roles");
      if (rolesRes?.success && rolesRes.data) {
        const fetchedRoles: RoleOption[] = rolesRes.data.roles || [];
        setRoles(fetchedRoles);
        // Pre-select first role only if the assign modal has nothing selected yet.
        // NOTE: do NOT auto-set here — do it in handleOpenAssignModal to avoid re-fetch loop.
      }
    } catch {
      // ignore non-fatal
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchRolesCatalog();
  }, [fetchRolesCatalog]);

  const fetchAllocations = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (selectedRoleFilter !== "ALL") q.set("role_id", selectedRoleFilter);
      if (assignedByFilter !== "ALL") q.set("assigned_by_filter", assignedByFilter);
      if (userStatusFilter !== "ALL") q.set("user_status", userStatusFilter);
      if (assignedAtFilter !== "all") q.set("assigned_at_filter", assignedAtFilter);
      q.set("ordering", ordering);
      q.set("page", String(page));
      q.set("page_size", String(pageSize));

      const res: any = await apiClient.get(`/admin/user-roles?${q.toString()}`);
      if (res?.success && res.data) {
        setRoleAssignments(res.data.user_roles || []);
        if (res.data.counts) setCounts(res.data.counts);
        if (res.data.pagination) setPagination(res.data.pagination);
        setSelectedIds([]);
      }
    } catch (err: any) {
      showFeedback(err?.message || "রোল বরাদ্দ তালিকা লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, [
    appliedSearch,
    selectedRoleFilter,
    assignedByFilter,
    userStatusFilter,
    assignedAtFilter,
    ordering,
    page,
    pageSize,
    showFeedback,
  ]);

  useEffect(() => {
    fetchAllocations();
  }, [fetchAllocations]);

  // Sync active filters to URL query params for shareable/reload-safe state
  useEffect(() => {
    const q = new URLSearchParams();
    if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
    if (selectedRoleFilter !== "ALL") q.set("role", selectedRoleFilter);
    if (assignedByFilter !== "ALL") q.set("assigned_by", assignedByFilter);
    if (userStatusFilter !== "ALL") q.set("user_status", userStatusFilter);
    if (assignedAtFilter !== "all") q.set("date", assignedAtFilter);
    if (ordering !== "-assigned_at") q.set("sort", ordering);
    const qs = q.toString();
    const targetUrl = qs ? `${pathname}?${qs}` : pathname;
    router.replace(targetUrl, { scroll: false });
  }, [
    appliedSearch,
    selectedRoleFilter,
    assignedByFilter,
    userStatusFilter,
    assignedAtFilter,
    ordering,
    pathname,
    router,
  ]);

  const fetchCandidates = useCallback(async (searchVal: string, checkRoleId?: string) => {
    setCandidatesLoading(true);
    try {
      const q = new URLSearchParams();
      if (searchVal.trim()) q.set("search", searchVal.trim());
      if (checkRoleId) q.set("role_id", checkRoleId);
      const res: any = await apiClient.get(`/admin/user-roles/user-candidates?${q.toString()}`);
      if (res?.success && res.data) {
        setCandidates(res.data.candidates || []);
      }
    } catch {
      // ignore
    } finally {
      setCandidatesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAssignModalOpen) return;
    const t = setTimeout(() => {
      fetchCandidates(candidateSearch, selectedRoleIds.length === 1 ? selectedRoleIds[0] : undefined);
    }, 250);
    return () => clearTimeout(t);
  }, [isAssignModalOpen, candidateSearch, selectedRoleIds, fetchCandidates]);

  const handleOpenAssignModal = () => {
    setSelectedUserIds([]);
    setCandidateSearch("");
    // Pre-select first available role if nothing is selected yet
    if (roles.length > 0 && selectedRoleIds.length === 0) {
      setSelectedRoleIds([roles[0].id]);
    }
    setIsAssignModalOpen(true);
  };

  const toggleUserSelection = (uid: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleRoleSelection = (rid: string) => {
    setSelectedRoleIds((prev) =>
      prev.includes(rid) ? prev.filter((id) => id !== rid) : [...prev, rid]
    );
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUserIds.length === 0 || selectedRoleIds.length === 0) {
      showFeedback("অনুগ্রহ করে কমপক্ষে একজন ব্যবহারকারী ও একটি ভূমিকা নির্বাচন করুন।", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      const res: any = await apiClient.post("/admin/user-roles", {
        user_ids: selectedUserIds,
        role_ids: selectedRoleIds,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "রোল সফলভাবে বরাদ্দ করা হয়েছে।", "success");
        setIsAssignModalOpen(false);
        fetchAllocations();
      }
    } catch (err: any) {
      showFeedback(err?.message || "রোল বরাদ্দে ত্রুটি হয়েছে।", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      if (revokeTarget.mode === "single" && revokeTarget.id) {
        const res: any = await apiClient.delete(`/admin/user-roles/${revokeTarget.id}`);
        if (res?.success) {
          showFeedback(res.data?.message || "রোল সফলভাবে প্রত্যাহার করা হয়েছে।", "success");
          if (inspectId === revokeTarget.id) setInspectId(null);
          setRevokeTarget(null);
          fetchAllocations();
        }
      } else if (revokeTarget.mode === "bulk" && revokeTarget.ids?.length) {
        const res: any = await apiClient.post("/admin/user-roles/bulk-action", {
          action: "revoke",
          ids: revokeTarget.ids,
        });
        if (res?.success) {
          showFeedback(res.data?.message || "নির্বাচিত রোলসমূহ প্রত্যাহার করা হয়েছে।", "success");
          setRevokeTarget(null);
          setSelectedIds([]);
          fetchAllocations();
        }
      }
    } catch (err: any) {
      showFeedback(err?.message || "প্রত্যাহার ব্যর্থ হয়েছে।", "error");
    } finally {
      setRevoking(false);
    }
  };

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllOnPage = () => {
    if (roleAssignments.length === 0) return;
    const allIds = roleAssignments.map((r) => r.id);
    const allSelected = allIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : allIds);
  };

  const handleExportCSV = async () => {
    if (counts.filtered === 0 && roleAssignments.length === 0) {
      showFeedback("এক্সপোর্ট করার জন্য কোনো ডাটা নেই।", "error");
      return;
    }
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (selectedRoleFilter !== "ALL") q.set("role_id", selectedRoleFilter);
      if (assignedByFilter !== "ALL") q.set("assigned_by_filter", assignedByFilter);
      if (userStatusFilter !== "ALL") q.set("user_status", userStatusFilter);
      if (assignedAtFilter !== "all") q.set("assigned_at_filter", assignedAtFilter);
      q.set("ordering", ordering);
      await downloadServerCSV(
        `/admin/user-roles/export.csv?${q.toString()}`,
        "user_role_allocations.csv"
      );
      showFeedback("সম্পূর্ণ CSV ফাইল সফলভাবে ডাউনলোড হয়েছে।", "success");
    } catch (err: any) {
      showFeedback(err?.message || "CSV ডাউনলোড করতে সমস্যা হয়েছে।", "error");
    }
  };

  const resetAllFilters = () => {
    setSearchQuery("");
    setAppliedSearch("");
    setSelectedRoleFilter("ALL");
    setAssignedByFilter("ALL");
    setUserStatusFilter("ALL");
    setAssignedAtFilter("all");
    setOrdering("-assigned_at");
    setPage(1);
  };

  const activeAdvancedFilterCount =
    (assignedByFilter !== "ALL" ? 1 : 0) +
    (userStatusFilter !== "ALL" ? 1 : 0) +
    (assignedAtFilter !== "all" ? 1 : 0) +
    (ordering !== "-assigned_at" ? 1 : 0);

  const hasAnyFilter =
    Boolean(appliedSearch.trim()) ||
    selectedRoleFilter !== "ALL" ||
    activeAdvancedFilterCount > 0;

  return (
    <div className="p-3 sm:p-5 lg:p-7 space-y-4 sm:space-y-6 max-w-[1600px] mx-auto">
      {/* Toast Feedback */}
      {feedbackMsg && (
        <div
          className={`p-3.5 sm:p-4 rounded-xl border flex items-center justify-between gap-2 text-xs sm:text-sm transition-all shadow-sm ${
            feedbackMsg.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedbackMsg.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span className="font-medium break-words">{feedbackMsg.text}</span>
          </div>
          <button
            onClick={() => setFeedbackMsg(null)}
            className="text-gray-400 hover:text-gray-600 p-1 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-xl border border-gray-100 shadow-sm">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-gray-500 mb-1">
            <Link href="/dashboard" className="hover:text-[#0b836c]">
              কন্ট্রোল প্যানেল
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <Link href="/dashboard/users" className="hover:text-[#0b836c]">
              ইউজার ও ডিভাইস সিকিউরিটি
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-[#0b836c]">ইউজার রোল বরাদ্দসমূহ</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6 text-[#0b836c] shrink-0" />
            <span>ইউজার রোল বরাদ্দসমূহ (User Role Allocations)</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            শিক্ষার্থী, সাপোর্ট স্টাফ ও প্ল্যাটফর্ম অ্যাডমিনদের ভূমিকা, অধিকার বণ্টন ও নিরাপত্তা অডিট নিয়ন্ত্রণ।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <Link
            href="/dashboard/users/system-roles"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition"
          >
            <Shield className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">সিস্টেম ভূমিকাসমূহ</span>
            <span className="sm:hidden">রোলস</span>
          </Link>

          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition"
            title="CSV এক্সপোর্ট"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden sm:inline">CSV</span>
          </button>

          <button
            onClick={() => window.print()}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition"
            title="প্রিন্ট করুন"
          >
            <Printer className="w-3.5 h-3.5 text-gray-600" />
          </button>

          <button
            onClick={fetchAllocations}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
            <span className="hidden sm:inline">রিফ্রেশ</span>
          </button>

          <button
            onClick={handleOpenAssignModal}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন রোল বরাদ্দ</span>
          </button>
        </div>
      </div>

      {/* KPI Cards (Clickable Quick Filters) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setPage(1);
            setSelectedRoleFilter(selectedRoleFilter === "SUPER_ADMIN" ? "ALL" : "SUPER_ADMIN");
          }}
          className={`text-left bg-white p-3.5 sm:p-5 rounded-xl border shadow-sm flex items-center justify-between gap-2 transition hover:border-rose-300 ${
            selectedRoleFilter === "SUPER_ADMIN" ? "border-rose-400 ring-2 ring-rose-100" : "border-gray-100"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              সুপারএডমিন
            </p>
            <p className="text-xl sm:text-2xl font-bold text-rose-600 mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.super_admin_count)} জন
            </p>
            <span className="text-[10px] sm:text-xs text-rose-600 font-medium">
              পূর্ণ সিস্টেম কন্ট্রোল
            </span>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setPage(1);
            setSelectedRoleFilter(selectedRoleFilter === "STAFF_PANEL" ? "ALL" : "STAFF_PANEL");
          }}
          className={`text-left bg-white p-3.5 sm:p-5 rounded-xl border shadow-sm flex items-center justify-between gap-2 transition hover:border-indigo-300 ${
            selectedRoleFilter === "STAFF_PANEL" ? "border-indigo-400 ring-2 ring-indigo-100" : "border-gray-100"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              অ্যাডমিন ও সাপোর্ট
            </p>
            <p className="text-xl sm:text-2xl font-bold text-indigo-600 mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.admin_staff_count)} জন
            </p>
            <span className="text-[10px] sm:text-xs text-indigo-600 font-medium">
              প্ল্যাটফর্ম পরিচালনা
            </span>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setPage(1);
            setSelectedRoleFilter(selectedRoleFilter === "CUSTOMER" ? "ALL" : "CUSTOMER");
          }}
          className={`text-left bg-white p-3.5 sm:p-5 rounded-xl border shadow-sm flex items-center justify-between gap-2 transition hover:border-[#0b836c]/50 ${
            selectedRoleFilter === "CUSTOMER" ? "border-[#0b836c] ring-2 ring-[#0b836c]/15" : "border-gray-100"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              শিক্ষার্থী / গ্রাহক
            </p>
            <p className="text-xl sm:text-2xl font-bold text-[#0b836c] mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.customer_count)} জন
            </p>
            <span className="text-[10px] sm:text-xs text-[#0b836c] font-medium">
              বই পড়ার অধিকার
            </span>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-[#0b836c]/10 text-[#0b836c] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={resetAllFilters}
          className={`text-left bg-white p-3.5 sm:p-5 rounded-xl border shadow-sm flex items-center justify-between gap-2 transition hover:border-purple-300 ${
            selectedRoleFilter === "ALL" && !hasAnyFilter ? "border-purple-300 ring-1 ring-purple-100" : "border-gray-100"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              মোট রোল বরাদ্দ
            </p>
            <p className="text-xl sm:text-2xl font-bold text-gray-900 mt-0.5 sm:mt-1">
              {toBengaliDigits(counts.total_allocations)} টি
            </p>
            <span className="text-[10px] sm:text-xs text-gray-500 font-medium">
              স্বতন্ত্র ইউজার: {toBengaliDigits(counts.unique_users)} জন
            </span>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-sm space-y-3 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="flex items-center gap-2 w-full lg:w-96">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="নাম, ইমেইল, ফোন, রোল বা অ্যাডমিন দিয়ে খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className={`lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition shrink-0 ${
                mobileFiltersOpen || activeAdvancedFilterCount > 0
                  ? "bg-[#edf7f5] text-[#0b836c] border-[#bde6dc]"
                  : "bg-gray-50 text-gray-700 border-gray-200"
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              ফিল্টার
              {activeAdvancedFilterCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-[#0b836c] text-white">
                  {toBengaliDigits(activeAdvancedFilterCount)}
                </span>
              )}
            </button>
          </div>

          {/* Primary Role Select + Count */}
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5">
            <select
              value={selectedRoleFilter}
              onChange={(e) => {
                setPage(1);
                setSelectedRoleFilter(e.target.value);
              }}
              className="flex-1 sm:flex-none min-w-[180px] text-xs border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
            >
              <option value="ALL">সকল ভূমিকা (All Roles)</option>
              <option value="STAFF_PANEL">অ্যাডমিন ও সাপোর্ট প্যানেল</option>
              <option value="PRIVILEGED">সকল প্রিভিলেজড (নন-কাস্টমার)</option>
              <option value="CUSTOM">কাস্টম রোলসমূহ</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.id})
                </option>
              ))}
            </select>

            {hasAnyFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 transition"
              >
                ফিল্টার রিসেট
              </button>
            )}

            <span className="text-xs text-gray-500 whitespace-nowrap">
              ফলাফল: <strong className="text-gray-800">{toBengaliDigits(counts.filtered)}</strong> টি
            </span>
          </div>
        </div>

        {/* Extended Django-parity Filters */}
        <div
          className={`${
            mobileFiltersOpen ? "grid" : "hidden lg:grid"
          } grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-gray-100`}
        >
          <select
            value={assignedByFilter}
            onChange={(e) => {
              setPage(1);
              setAssignedByFilter(e.target.value);
            }}
            className="text-xs border border-gray-200 rounded-lg px-3 py-2 bg-gray-50/50 text-gray-700 font-medium focus:outline-none focus:border-[#0b836c]"
          >
            <option value="ALL">বরাদ্দ উৎস: সকল</option>
            <option value="SYSTEM">স্বয়ংক্রিয় (System)</option>
            <option value="ADMIN">অ্যাডমিন দ্বারা বরাদ্দ</option>
          </select>

          <select
            value={userStatusFilter}
            onChange={(e) => {
              setPage(1);
              setUserStatusFilter(e.target.value);
            }}
            className="text-xs border border-gray-200 rounded-lg px-3 py-2 bg-gray-50/50 text-gray-700 font-medium focus:outline-none focus:border-[#0b836c]"
          >
            <option value="ALL">ইউজার স্ট্যাটাস: সকল</option>
            <option value="ACTIVE">সক্রিয় ইউজার (Active)</option>
            <option value="INACTIVE">নিষ্ক্রিয় ইউজার (Inactive)</option>
            <option value="STAFF">স্টাফ এক্সেস (is_staff)</option>
          </select>

          <select
            value={assignedAtFilter}
            onChange={(e) => {
              setPage(1);
              setAssignedAtFilter(e.target.value);
            }}
            className="text-xs border border-gray-200 rounded-lg px-3 py-2 bg-gray-50/50 text-gray-700 font-medium focus:outline-none focus:border-[#0b836c]"
          >
            <option value="all">সময়কাল: সকল তারিখ</option>
            <option value="today">আজকের বরাদ্দ</option>
            <option value="7days">গত ৭ দিন</option>
            <option value="this_month">এই মাস</option>
            <option value="this_year">এই বছর</option>
          </select>

          <select
            value={ordering}
            onChange={(e) => {
              setPage(1);
              setOrdering(e.target.value);
            }}
            className="text-xs border border-gray-200 rounded-lg px-3 py-2 bg-gray-50/50 text-gray-700 font-medium focus:outline-none focus:border-[#0b836c]"
          >
            <option value="-assigned_at">সাজানো: সর্বশেষ বরাদ্দ</option>
            <option value="assigned_at">সাজানো: পুরনো বরাদ্দ</option>
            <option value="user__email">সাজানো: ইউজার ইমেইল (A-Z)</option>
            <option value="role__name">সাজানো: ভূমিকা নাম (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="print:hidden bg-[#074d3f] text-white px-4 py-3 rounded-xl shadow-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>{toBengaliDigits(selectedIds.length)} টি রোল বরাদ্দ নির্বাচিত হয়েছে</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-3 py-1.5 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={() => setRevokeTarget({ mode: "bulk", ids: selectedIds })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              নির্বাচিত রোল প্রত্যাহার করুন
            </button>
          </div>
        </div>
      )}

      {/* Table & Mobile Cards */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-gray-100">
          {loading ? (
            <div className="py-12 text-center text-gray-400 text-sm">
              <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
              রোল ডাটা লোড হচ্ছে...
            </div>
          ) : roleAssignments.length === 0 ? (
            <div className="py-12 text-center text-gray-400 text-sm px-4">
              <ShieldCheck className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              কোনো রোল বরাদ্দ পাওয়া যায়নি।
            </div>
          ) : (
            <>
              <div className="px-3.5 py-2.5 bg-gray-50/70 flex items-center justify-between text-xs text-gray-600">
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      roleAssignments.length > 0 &&
                      roleAssignments.every((r) => selectedIds.includes(r.id))
                    }
                    onChange={toggleSelectAllOnPage}
                    className="rounded border-gray-300 text-[#0b836c] focus:ring-[#0b836c]"
                  />
                  সবগুলো নির্বাচন করুন
                </label>
                <span>পৃষ্ঠা {toBengaliDigits(pagination.page)} / {toBengaliDigits(pagination.total_pages)}</span>
              </div>
              {roleAssignments.map((r) => {
                const isSelected = selectedIds.includes(r.id);
                return (
                  <div
                    key={r.id}
                    className={`p-3.5 space-y-2.5 text-xs transition ${
                      isSelected ? "bg-[#edf7f5]/40" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRowSelect(r.id)}
                          className="mt-1 rounded border-gray-300 text-[#0b836c] focus:ring-[#0b836c]"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                r.user_is_active ? "bg-emerald-500" : "bg-rose-400"
                              }`}
                            />
                            <p className="font-bold text-gray-900 truncate">{r.user_name}</p>
                            {r.user_total_roles > 1 && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-gray-100 text-gray-600 shrink-0">
                                {toBengaliDigits(r.user_total_roles)} রোল
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-gray-600 break-all">{r.user_email}</p>
                          {r.user_phone && r.user_phone !== "-" && (
                            <p className="text-[11px] text-gray-400 font-mono">{r.user_phone}</p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${getRoleBadgeClasses(
                          r.role_id
                        )}`}
                      >
                        {r.role_name || r.role_id}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 text-[11px] text-gray-500">
                      <div>
                        <p>
                          বরাদ্দকারী:{" "}
                          <strong className="text-gray-700">{r.assigned_by}</strong>
                        </p>
                        <p className="text-[10px] text-gray-400">
                          {r.assigned_at ? formatBengaliDate(r.assigned_at) : "স্বয়ংক্রিয়"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectId(r.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#0b836c] bg-[#edf7f5] hover:bg-[#daf1ec] border border-[#bde6dc] rounded-lg font-semibold transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          বিস্তারিত
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRevokeTarget({
                              mode: "single",
                              id: r.id,
                              userLabel: r.user_email !== "-" ? r.user_email : r.user_name,
                              roleName: r.role_name,
                              roleId: r.role_id,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg font-semibold transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          প্রত্যাহার
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Desktop Table */}
        <div className="overflow-x-auto hidden md:block">
          <table className="w-full text-left text-sm text-gray-600">
            <thead className="bg-gray-50/75 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="print:hidden pl-5 pr-2 py-4 w-10">
                  <input
                    type="checkbox"
                    checked={
                      roleAssignments.length > 0 &&
                      roleAssignments.every((r) => selectedIds.includes(r.id))
                    }
                    onChange={toggleSelectAllOnPage}
                    className="rounded border-gray-300 text-[#0b836c] focus:ring-[#0b836c]"
                  />
                </th>
                <th className="px-4 py-4">ব্যবহারকারী</th>
                <th className="px-4 py-4">বরাদ্দকৃত ভূমিকা (Role)</th>
                <th className="px-4 py-4">বরাদ্দকারী অ্যাডমিন</th>
                <th className="px-4 py-4">বরাদ্দের তারিখ</th>
                <th className="print:hidden px-6 py-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-400 text-sm">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
                    রোল ডাটা লোড হচ্ছে...
                  </td>
                </tr>
              ) : roleAssignments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-400 text-sm">
                    <ShieldCheck className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    কোনো রোল বরাদ্দ পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                roleAssignments.map((r) => {
                  const isSelected = selectedIds.includes(r.id);
                  return (
                    <tr
                      key={r.id}
                      className={`hover:bg-gray-50/70 transition ${
                        isSelected ? "bg-[#edf7f5]/35" : ""
                      }`}
                    >
                      <td className="print:hidden pl-5 pr-2 py-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRowSelect(r.id)}
                          className="rounded border-gray-300 text-[#0b836c] focus:ring-[#0b836c]"
                        />
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              r.user_is_active ? "bg-emerald-500" : "bg-rose-400"
                            }`}
                            title={r.user_is_active ? "সক্রিয় ইউজার" : "নিষ্ক্রিয় ইউজার"}
                          />
                          <p className="font-semibold text-gray-900">{r.user_name}</p>
                          {r.user_total_roles > 1 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-gray-100 text-gray-600">
                              +{toBengaliDigits(r.user_total_roles - 1)} আরও
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-600 mt-0.5">{r.user_email}</p>
                        {r.user_phone && r.user_phone !== "-" && (
                          <span className="text-xs text-gray-400 font-mono">{r.user_phone}</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${getRoleBadgeClasses(
                              r.role_id
                            )}`}
                          >
                            {r.role_name || r.role_id}
                          </span>
                          <span className="text-[11px] font-mono text-gray-400">
                            {r.role_id} • {toBengaliDigits(r.role_capabilities_count)} ক্ষমতা
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs">
                        {r.assigned_by === "System" ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 font-medium">
                            System
                          </span>
                        ) : (
                          <span className="font-medium text-gray-700">{r.assigned_by}</span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs text-gray-500 whitespace-nowrap">
                        <p className="font-medium text-gray-700">
                          {r.assigned_at ? formatBengaliDate(r.assigned_at) : "স্বয়ংক্রিয়"}
                        </p>
                        {r.assigned_at && (
                          <p className="text-[11px] text-gray-400">
                            {formatBengaliRelativeTime(r.assigned_at)}
                          </p>
                        )}
                      </td>
                      <td className="print:hidden px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectId(r.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0b836c] hover:bg-[#edf7f5] rounded-lg transition"
                            title="বিস্তারিত ও ভূমিকা পরিবর্তন"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            বিস্তারিত
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRevokeTarget({
                                mode: "single",
                                id: r.id,
                                userLabel: r.user_email !== "-" ? r.user_email : r.user_name,
                                roleName: r.role_name,
                                roleId: r.role_id,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition"
                            title="ভূমিকা প্রত্যাহার করুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            প্রত্যাহার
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

        {/* Pagination Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-gray-50/75 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-600 print:hidden">
          <div className="flex items-center gap-2">
            <span>প্রতি পৃষ্ঠায়:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPage(1);
                setPageSize(Number(e.target.value));
              }}
              className="border border-gray-200 rounded-md px-2 py-1 bg-white text-gray-700 font-medium"
            >
              <option value={25}>২৫</option>
              <option value={50}>৫০</option>
              <option value={100}>১০০</option>
            </select>
            <span className="text-gray-400">
              • মোট {toBengaliDigits(pagination.total)} টি বরাদ্দ
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              পূর্ববর্তী
            </button>
            <span className="px-2 font-semibold text-gray-800">
              পৃষ্ঠা {toBengaliDigits(pagination.page)} / {toBengaliDigits(pagination.total_pages)}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.total_pages || loading}
              onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold transition"
            >
              পরবর্তী
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Assign Role(s) Modal */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl border border-gray-100 max-h-[92dvh] flex flex-col">
            <div className="flex items-center justify-between pb-3.5 border-b border-gray-100 shrink-0">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-[#0b836c]" />
                  নতুন রোল বরাদ্দ করুন (একক বা একাধিক)
                </h2>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  এক বা একাধিক ব্যবহারকারী এবং ভূমিকা নির্বাচন করে রোল বরাদ্দ করুন।
                </p>
              </div>
              <button
                onClick={() => setIsAssignModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="mt-4 space-y-4 overflow-y-auto flex-1 pr-1">
              {/* Step 1: Live Search & Select Users */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-gray-700">
                    ১. ব্যবহারকারী নির্বাচন করুন * ({toBengaliDigits(selectedUserIds.length)} জন নির্বাচিত)
                  </label>
                  {selectedUserIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedUserIds([])}
                      className="text-[11px] text-rose-600 hover:underline font-medium"
                    >
                      মুছুন
                    </button>
                  )}
                </div>

                <div className="relative mb-2">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="নাম, ইমেইল বা ফোন দিয়ে ইউজার খুঁজুন..."
                    value={candidateSearch}
                    onChange={(e) => setCandidateSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>

                <div className="border border-gray-200 rounded-xl max-h-48 overflow-y-auto divide-y divide-gray-100 bg-gray-50/40">
                  {candidatesLoading ? (
                    <div className="py-6 text-center text-xs text-gray-400">
                      <RefreshCw className="w-4 h-4 animate-spin text-[#0b836c] mx-auto mb-1" />
                      ইউজার খোঁজা হচ্ছে...
                    </div>
                  ) : candidates.length === 0 ? (
                    <div className="py-6 text-center text-xs text-gray-400">
                      কোনো ব্যবহারকারী পাওয়া যায়নি।
                    </div>
                  ) : (
                    candidates.map((u) => {
                      const checked = selectedUserIds.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer hover:bg-gray-50 transition ${
                            checked ? "bg-[#edf7f5]/70" : ""
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleUserSelection(u.id)}
                              className="rounded border-gray-300 text-[#0b836c] focus:ring-[#0b836c]"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-gray-900 truncate">{u.name}</p>
                              <p className="text-[11px] text-gray-500 truncate">
                                {u.email} {u.phone !== "-" ? `• ${u.phone}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                            {u.roles.slice(0, 2).map((ur) => (
                              <span
                                key={ur.id}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${getRoleBadgeClasses(
                                  ur.id
                                )}`}
                              >
                                {ur.id}
                              </span>
                            ))}
                            {u.roles.length > 2 && (
                              <span className="text-[10px] text-gray-400 font-semibold">
                                +{u.roles.length - 2}
                              </span>
                            )}
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Step 2: Select Role(s) */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  ২. ভূমিকা (Role) নির্বাচন করুন * ({toBengaliDigits(selectedRoleIds.length)} টি নির্বাচিত)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {roles.map((r) => {
                    const checked = selectedRoleIds.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggleRoleSelection(r.id)}
                        className={`text-left p-2.5 rounded-xl border transition flex items-start justify-between gap-2 ${
                          checked
                            ? "border-[#0b836c] bg-[#edf7f5]/60 ring-1 ring-[#0b836c]"
                            : "border-gray-200 hover:border-gray-300 bg-white"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getRoleBadgeClasses(
                                r.id
                              )}`}
                            >
                              {r.id}
                            </span>
                            <span className="text-xs font-bold text-gray-900 truncate">
                              {r.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 mt-1 line-clamp-1">
                            {r.description || `${toBengaliDigits(r.capabilities_count || 0)} টি ক্ষমতা যুক্ত`}
                          </p>
                        </div>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 ${
                            checked
                              ? "bg-[#0b836c] text-white"
                              : "border border-gray-300 bg-white"
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmitting || selectedUserIds.length === 0 || selectedRoleIds.length === 0
                  }
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? "সংরক্ষণ হচ্ছে..." : "রোল বরাদ্দ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Revoke Confirmation Modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full p-5 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-gray-900">
                  {revokeTarget.mode === "bulk"
                    ? "একাধিক রোল বরাদ্দ প্রত্যাহার"
                    : "ভূমিকা প্রত্যাহার নিশ্চিত করুন"}
                </h3>
                <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                  {revokeTarget.mode === "bulk" ? (
                    <>
                      আপনি কি নিশ্চিত যে নির্বাচিত{" "}
                      <strong>{toBengaliDigits(revokeTarget.ids?.length || 0)} টি</strong> রোল বরাদ্দ
                      প্রত্যাহার করতে চান? (সুরক্ষিত ও সর্বশেষ সুপারঅ্যাডমিন রোল স্বয়ংক্রিয়ভাবে সুরক্ষিত থাকবে।)
                    </>
                  ) : (
                    <>
                      আপনি কি নিশ্চিত যে <strong>{revokeTarget.userLabel}</strong> এর{" "}
                      <strong>{revokeTarget.roleName}</strong> ভূমিকাটি প্রত্যাহার করতে চান?
                    </>
                  )}
                </p>
                {revokeTarget.mode === "single" &&
                  (revokeTarget.roleId === "SUPER_ADMIN" || revokeTarget.roleId === "ADMIN") && (
                    <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium">
                      সতর্কতা: এটি একটি উচ্চ-অধিকারপ্রাপ্ত প্রশাসনিক ভূমিকা। প্রত্যাহার করলে সংশ্লিষ্ট অ্যাডমিনের এক্সেস সীমিত হয়ে যাবে।
                    </div>
                  )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                disabled={revoking}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={confirmRevoke}
                disabled={revoking}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition disabled:opacity-50"
              >
                {revoking ? "প্রত্যাহার হচ্ছে..." : "হ্যাঁ, প্রত্যাহার করুন"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Inspection Drawer */}
      <UserRoleDetailDrawer
        allocationId={inspectId}
        roles={roles}
        onClose={() => setInspectId(null)}
        onChanged={fetchAllocations}
        onFeedback={showFeedback}
        onRequestRevoke={(id, userLabel, roleName, roleId) =>
          setRevokeTarget({ mode: "single", id, userLabel, roleName, roleId })
        }
      />
    </div>
  );
}

export default function UserRolesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-gray-500 text-sm">
          রোল বরাদ্দ তালিকা লোড হচ্ছে...
        </div>
      }
    >
      <UserRolesPageContent />
    </Suspense>
  );
}
