"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Users,
  Search,
  Plus,
  Mail,
  Phone,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Lock,
  RefreshCw,
  X,
  AlertTriangle,
  Trash2,
  Briefcase,
  SlidersHorizontal,
  FileSpreadsheet,
  Printer,
  Copy,
  Check,
  Edit3,
  RotateCcw,
  UserPlus,
  Building2,
  LayoutGrid,
  Table as TableIcon,
  ShieldAlert,
  ArrowUpDown,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import {
  StaffProfileItem,
  StaffCounts,
  StaffDepartmentSummary,
  StaffCandidateUser,
  PaginationMeta,
  formatBengaliDate,
  formatBengaliRelativeTime,
  toBengaliDigits,
} from "@/components/dashboard/users/types";
import { StaffDetailDrawer } from "@/components/dashboard/users/StaffDetailDrawer";

const PRESET_DEPARTMENTS = [
  "Platform Governance",
  "Learner Support Desk",
  "Content & Editorial",
  "Academic Operations",
  "Tech & Engineering",
  "Finance & Compliance",
];

const PRESET_DESIGNATIONS = [
  "Support Executive",
  "Senior Support Lead",
  "E-Book Content Editor",
  "Academic Coordinator",
  "Operations Manager",
  "Super Administrator",
];

function StaffProfilesPageContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const initialDept = searchParams.get("department") || "ALL";

  const [viewMode, setViewMode] = useState<"cards" | "table" | "departments">("cards");
  const [staff, setStaff] = useState<StaffProfileItem[]>([]);
  const [counts, setCounts] = useState<StaffCounts>({
    filtered: 0,
    total: 0,
    superusers: 0,
    staff_only: 0,
    active_staff: 0,
    inactive_staff: 0,
    departments_count: 0,
    unprofiled_staff_count: 0,
  });
  const [departmentsList, setDepartmentsList] = useState<StaffDepartmentSummary[]>([]);
  const [unprofiledUsers, setUnprofiledUsers] = useState<
    Array<{ id: string; name: string; email: string; phone: string; is_superuser: boolean }>
  >([]);
  const [rolesOptions, setRolesOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [groupsOptions, setGroupsOptions] = useState<Array<{ id: number; name: string }>>([]);
  const [nextEmployeeCode, setNextEmployeeCode] = useState("EMP-101");
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });

  // Filters
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [appliedSearch, setAppliedSearch] = useState(initialSearch);
  const [departmentFilter, setDepartmentFilter] = useState(initialDept);
  const [privilegeFilter, setPrivilegeFilter] = useState("ALL");
  const [createdDateFilter, setCreatedDateFilter] = useState("all");
  const [ordering, setOrdering] = useState("-created_at");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [bulkDeptModalOpen, setBulkDeptModalOpen] = useState(false);
  const [bulkDeptName, setBulkDeptName] = useState("Learner Support Desk");
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Drawers & Modals
  const [inspectProfileId, setInspectProfileId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffProfileItem | null>(null);
  const [deleteDemoteUser, setDeleteDemoteUser] = useState(true);
  const [deleting, setDeleting] = useState(false);

  // Onboarding Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [onboardingMode, setOnboardingMode] = useState<"existing" | "new_user">("existing");
  const [candidateSearch, setCandidateSearch] = useState("");
  const [candidates, setCandidates] = useState<StaffCandidateUser[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [modalUserId, setModalUserId] = useState("");

  // New User Form Fields
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newIsSuperuser, setNewIsSuperuser] = useState(false);

  // Shared StaffProfile Fields
  const [modalEmpCode, setModalEmpCode] = useState("");
  const [modalDepartment, setModalDepartment] = useState("Learner Support Desk");
  const [modalDesignation, setModalDesignation] = useState("Support Executive");
  const [modalRoleIds, setModalRoleIds] = useState<string[]>([]);
  const [modalGroupIds, setModalGroupIds] = useState<number[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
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

  // Debounced Search
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchQuery !== appliedSearch) {
        setPage(1);
        setSelectedIds([]);
        setAppliedSearch(searchQuery);
      }
    }, 360);
    return () => clearTimeout(t);
  }, [searchQuery, appliedSearch]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (departmentFilter !== "ALL") q.set("department", departmentFilter);
      if (privilegeFilter !== "ALL") q.set("privilege", privilegeFilter);
      if (createdDateFilter !== "all") q.set("created_at_filter", createdDateFilter);
      q.set("ordering", ordering);
      q.set("page", String(page));
      q.set("page_size", String(pageSize));

      const res: any = await apiClient.get(`/admin/staff-profiles?${q.toString()}`);
      if (res?.success && res.data) {
        setStaff(res.data.staff || []);
        if (res.data.counts) setCounts(res.data.counts);
        if (res.data.departments_list) setDepartmentsList(res.data.departments_list);
        if (res.data.unprofiled_staff_users) setUnprofiledUsers(res.data.unprofiled_staff_users);
        if (res.data.roles_options) setRolesOptions(res.data.roles_options);
        if (res.data.groups_options) setGroupsOptions(res.data.groups_options);
        if (res.data.next_employee_code) setNextEmployeeCode(res.data.next_employee_code);
        if (res.meta?.pagination) setPagination(res.meta.pagination);
      }
    } catch (err: any) {
      showFeedback(
        err?.message || "স্টাফ প্রোফাইল তালিকা লোড করতে সমস্যা হয়েছে।",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [
    appliedSearch,
    departmentFilter,
    privilegeFilter,
    createdDateFilter,
    ordering,
    page,
    pageSize,
    showFeedback,
  ]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Search candidates inside Onboarding modal
  const fetchCandidates = useCallback(async (queryStr: string) => {
    setCandidatesLoading(true);
    try {
      const q = new URLSearchParams();
      if (queryStr.trim()) q.set("search", queryStr.trim());
      const res: any = await apiClient.get(
        `/admin/staff-profiles/candidates${q.toString() ? `?${q.toString()}` : ""}`
      );
      if (res?.success && res.data) {
        const list: StaffCandidateUser[] = res.data.candidates || [];
        setCandidates(list);
      }
    } catch {
    } finally {
      setCandidatesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isModalOpen || onboardingMode !== "existing") return;
    const t = setTimeout(() => {
      fetchCandidates(candidateSearch);
    }, 260);
    return () => clearTimeout(t);
  }, [isModalOpen, onboardingMode, candidateSearch, fetchCandidates]);

  const openAddModal = (preselectUserId?: string, presearchEmail?: string) => {
    setOnboardingMode(preselectUserId ? "existing" : "existing");
    setModalUserId(preselectUserId || "");
    setCandidateSearch(presearchEmail || "");
    setModalEmpCode(nextEmployeeCode);
    setModalDepartment("Learner Support Desk");
    setModalDesignation("Support Executive");
    setNewFirstName("");
    setNewLastName("");
    setNewEmail("");
    setNewPhone("");
    setNewPassword("");
    setNewIsSuperuser(false);
    setModalRoleIds([]);
    setModalGroupIds([]);
    setIsModalOpen(true);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (onboardingMode === "existing" && !modalUserId) {
      showFeedback("অনুগ্রহ করে তালিকা থেকে একজন ব্যবহারকারী নির্বাচন করুন।", "error");
      return;
    }
    if (onboardingMode === "new_user" && !newEmail.trim() && !newPhone.trim()) {
      showFeedback("নতুন স্টাফের জন্য ইমেইল অথবা ফোন নম্বর আবশ্যক।", "error");
      return;
    }
    if (!modalEmpCode.trim() || !modalDepartment.trim() || !modalDesignation.trim()) {
      showFeedback("এমপ্লয়ি কোড, বিভাগ ও পদবি আবশ্যক।", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload =
        onboardingMode === "new_user"
          ? {
              create_new_user: true,
              first_name: newFirstName.trim() || "Staff",
              last_name: newLastName.trim(),
              email: newEmail.trim() || undefined,
              phone: newPhone.trim() || undefined,
              password: newPassword.trim() || undefined,
              is_superuser: newIsSuperuser,
              employee_code: modalEmpCode.trim(),
              department: modalDepartment.trim(),
              designation: modalDesignation.trim(),
              role_ids: modalRoleIds,
              group_ids: modalGroupIds,
            }
          : {
              user_id: modalUserId,
              is_superuser: newIsSuperuser,
              employee_code: modalEmpCode.trim(),
              department: modalDepartment.trim(),
              designation: modalDesignation.trim(),
              role_ids: modalRoleIds.length > 0 ? modalRoleIds : undefined,
              group_ids: modalGroupIds.length > 0 ? modalGroupIds : undefined,
            };

      const res: any = await apiClient.post("/admin/staff-profiles", payload);
      if (res?.success) {
        showFeedback(res.data?.message || "স্টাফ প্রোফাইল সংরক্ষণ সম্পন্ন হয়েছে।", "success");
        setIsModalOpen(false);
        fetchData();
      } else {
        showFeedback(res?.error?.message || "স্টাফ প্রোফাইল তৈরি ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "স্টাফ প্রোফাইল তৈরিতে ত্রুটি হয়েছে।", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res: any = await apiClient.delete(
        `/admin/staff-profiles/${deleteTarget.id}?demote_user=${deleteDemoteUser ? "true" : "false"}`
      );
      if (res?.success) {
        showFeedback(res.data?.message || "স্টাফ প্রোফাইল মুছে ফেলা হয়েছে।", "success");
        setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
        setDeleteTarget(null);
        fetchData();
      } else {
        showFeedback(res?.error?.message || "মুছে ফেলা ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "মুছে ফেলা ব্যর্থ হয়েছে।", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkSubmit = async (actionOverride?: string, deptOverride?: string) => {
    const act = actionOverride || bulkAction;
    if (!act || selectedIds.length === 0) return;

    if (act === "change_department" && !deptOverride) {
      setBulkDeptModalOpen(true);
      return;
    }

    setIsBulkRunning(true);
    try {
      const res: any = await apiClient.post("/admin/staff-profiles/bulk-action", {
        staff_ids: selectedIds,
        action: act,
        department: deptOverride || undefined,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "বাল্ক অ্যাকশন সম্পন্ন হয়েছে!", "success");
        setSelectedIds([]);
        setBulkAction("");
        setBulkDeptModalOpen(false);
        fetchData();
      } else {
        showFeedback(res?.error?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
    } finally {
      setIsBulkRunning(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setAppliedSearch("");
    setDepartmentFilter("ALL");
    setPrivilegeFilter("ALL");
    setCreatedDateFilter("all");
    setOrdering("-created_at");
    setPage(1);
    setSelectedIds([]);
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(staff.map((s) => s.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleCopy = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {}
  };

  const handleExportCsv = () => {
    if (staff.length === 0) {
      showFeedback("এক্সপোর্ট করার জন্য কোনো স্টাফ রেকর্ড নেই।", "error");
      return;
    }
    const headers = [
      "Employee Code",
      "নাম",
      "ইমেইল",
      "ফোন",
      "ডিপার্টমেন্ট",
      "পদবি",
      "সুপারইউজার",
      "অ্যাকাউন্ট সক্রিয়",
      "রোলসমূহ",
      "ডিভাইস রিসেট সম্পাদন",
      "সক্রিয় সেশন",
      "যোগদান সময়",
    ];
    const rows = staff.map((s) => [
      s.employee_code,
      s.name,
      s.email,
      s.phone,
      s.department,
      s.designation,
      s.is_superuser ? "হ্যাঁ" : "না",
      s.is_active === false ? "নিষ্ক্রিয়" : "সক্রিয়",
      (s.roles || []).map((r) => r.name).join(" | ") || "-",
      s.resets_performed_count ?? 0,
      s.active_sessions_count ?? 0,
      formatBengaliDate(s.created_at),
    ]);
    exportToExcelCSV(
      `porasuna_staff_directory_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showFeedback(`${staff.length} জন স্টাফের ডিরেক্টরি CSV ডাউনলোড হয়েছে।`, "success");
  };

  const toggleSortColumn = (field: string) => {
    setPage(1);
    setOrdering((prev) => (prev === `-${field}` ? field : `-${field}`));
  };

  const activeFilterCount =
    (appliedSearch.trim() ? 1 : 0) +
    (departmentFilter !== "ALL" ? 1 : 0) +
    (privilegeFilter !== "ALL" ? 1 : 0) +
    (createdDateFilter !== "all" ? 1 : 0);

  return (
    <div className="p-3 sm:p-5 lg:p-7 space-y-4 sm:space-y-5 flex-1 min-w-0 pb-24 sm:pb-7">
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
            <span className="text-[#0b836c]">স্টাফ প্রোফাইলসমূহ</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 flex items-center gap-2 leading-snug">
              <div className="p-2 rounded-xl bg-gradient-to-br from-[#0b836c] to-teal-700 text-white shadow-xs shrink-0">
                <Users className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span>স্টাফ প্রোফাইল ও টিম ম্যানেজমেন্ট (Staff Profiles)</span>
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2]">
              Team & RBAC Directory
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-1">
            পড়াশুনা প্ল্যাটফর্ম পরিচালনাকারী অ্যাডমিন, সাপোর্ট ও একাডেমিক কর্মকর্তাদের পদবি, বিভাগ ও অ্যাক্সেস প্রোফাইল নিয়ন্ত্রণ।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0 print:hidden">
          <button
            type="button"
            onClick={fetchData}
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
            onClick={() => openAddModal()}
            className="w-full sm:w-auto justify-center px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm shadow-[#0b836c]/30 transition"
          >
            <Plus className="w-4 h-4" />
            <span>+ নতুন স্টাফ যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* Unprofiled Staff Detection Alert */}
      {counts.unprofiled_staff_count > 0 && (
        <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-xs sm:text-sm text-amber-950">
                ⚠️ {toBengaliDigits(counts.unprofiled_staff_count)} জন স্টাফ/অ্যাডমিন ইউজারের অফিশিয়াল স্টাফ প্রোফাইল নেই!
              </h3>
              <p className="text-[11px] sm:text-xs text-amber-800 mt-0.5">
                এমপ্লয়ি কোড ও ডিপার্টমেন্ট না থাকায় অডিট ট্রেইলে তাদের পরিচিতি অসম্পূর্ণ থাকতে পারে।
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 shrink-0">
            {unprofiledUsers.slice(0, 3).map((uu) => (
              <button
                key={uu.id}
                type="button"
                onClick={() => openAddModal(uu.id, uu.email || uu.phone)}
                className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition"
              >
                + {uu.name}-এর প্রোফাইল দিন
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4 Clickable Gradient KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={handleResetFilters}
          className={`text-left bg-gradient-to-br from-emerald-600 to-teal-700 p-4 rounded-2xl text-white shadow-sm hover:shadow-md transition relative overflow-hidden group ${
            activeFilterCount === 0 ? "ring-2 ring-emerald-300 ring-offset-2" : ""
          }`}
        >
          <p className="text-[11px] font-semibold text-emerald-100 uppercase tracking-wider">
            মোট স্টাফ প্রোফাইল
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold mt-1">
            {toBengaliDigits(counts.total)} জন
          </p>
          <p className="text-[11px] text-emerald-100 mt-1">
            {toBengaliDigits(counts.active_staff)} সক্রিয় কর্মকর্তা
          </p>
          <Users className="w-10 h-10 text-white/15 absolute right-3 bottom-3 group-hover:scale-110 transition" />
        </button>

        <button
          type="button"
          onClick={() => {
            setPrivilegeFilter((prev) =>
              prev === "SUPERUSER" ? "STAFF_ONLY" : prev === "STAFF_ONLY" ? "ALL" : "SUPERUSER"
            );
            setPage(1);
          }}
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-rose-300 transition relative overflow-hidden ${
            privilegeFilter === "SUPERUSER" || privilegeFilter === "STAFF_ONLY"
              ? "border-rose-500 ring-2 ring-rose-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            সুপারইউজার এক্সেস
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 mt-1">
            {toBengaliDigits(counts.superusers)}{" "}
            <span className="text-sm font-bold text-slate-400">
              / {toBengaliDigits(counts.staff_only)} স্টাফ
            </span>
          </p>
          <p className="text-[11px] text-rose-700 font-semibold mt-1">
            সুপারইউজার • স্টাফ ফিল্টার
          </p>
          <Lock className="w-8 h-8 text-rose-500/20 absolute right-3 bottom-3" />
        </button>

        <button
          type="button"
          onClick={() =>
            setViewMode((prev) => (prev === "departments" ? "cards" : "departments"))
          }
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-indigo-300 transition relative overflow-hidden ${
            viewMode === "departments"
              ? "border-indigo-500 ring-2 ring-indigo-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            সক্রিয় ডিপার্টমেন্ট
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-indigo-600 mt-1">
            {toBengaliDigits(counts.departments_count)} টি
          </p>
          <p className="text-[11px] text-slate-500 mt-1">টিম অপারেশনাল ইউনিট</p>
          <Briefcase className="w-8 h-8 text-indigo-500/20 absolute right-3 bottom-3" />
        </button>

        <button
          type="button"
          onClick={() => {
            setPrivilegeFilter((prev) => (prev === "INACTIVE" ? "ALL" : "INACTIVE"));
            setPage(1);
          }}
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-amber-300 transition relative overflow-hidden ${
            privilegeFilter === "INACTIVE"
              ? "border-amber-500 ring-2 ring-amber-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            সাসপেন্ড ও পেন্ডিং
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-1">
            {toBengaliDigits(counts.inactive_staff)}{" "}
            <span className="text-sm font-bold text-slate-400">
              • {toBengaliDigits(counts.unprofiled_staff_count)} বাকি
            </span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">নিষ্ক্রিয় • প্রোফাইলবিহীন</p>
          <UserPlus className="w-8 h-8 text-amber-500/20 absolute right-3 bottom-3" />
        </button>
      </div>

      {/* View Mode Switcher & Selected Info */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200/90 shadow-xs">
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              viewMode === "cards"
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>ডিরেক্টরি কার্ড ({toBengaliDigits(counts.total)})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              viewMode === "table"
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" />
            <span>টেবিল ও বাল্ক অ্যাকশন</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("departments")}
            className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              viewMode === "departments"
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>বিভাগসমূহ ({toBengaliDigits(counts.departments_count)})</span>
          </button>
        </div>

        {/* Desktop Bulk Action Bar when items selected */}
        {selectedIds.length > 0 && viewMode !== "departments" && (
          <div className="hidden md:flex items-center gap-2 bg-[#edf7f5] border border-[#bde6dc] px-3 py-1.5 rounded-xl text-xs">
            <span className="font-bold text-[#0b836c]">
              {toBengaliDigits(selectedIds.length)} জন নির্বাচিত
            </span>
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold"
            >
              <option value="">বাল্ক অ্যাকশন বাছুন...</option>
              <option value="change_department">ডিপার্টমেন্ট পরিবর্তন</option>
              <option value="activate">অ্যাকাউন্ট সক্রিয় করুন</option>
              <option value="deactivate">সাসপেন্ড ও লগআউট</option>
              <option value="revoke_sessions">সকল সেশন রিভোক</option>
              <option value="delete_profiles">শুধু স্টাফ প্রোফাইল মুছুন</option>
              <option value="delete_and_demote">প্রোফাইল + স্টাফ এক্সেস প্রত্যাহার</option>
            </select>
            <button
              type="button"
              disabled={!bulkAction || isBulkRunning}
              onClick={() => handleBulkSubmit()}
              className="px-3 py-1.5 rounded-lg bg-[#0b836c] text-white font-bold disabled:opacity-50"
            >
              প্রয়োগ
            </button>
          </div>
        )}
      </div>

      {viewMode !== "departments" ? (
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
                    placeholder="নাম, ইমেইল, ফোন, বিভাগ, পদবি বা এমপ্লয়ি কোড দিয়ে খুঁজুন..."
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
                  সার্চ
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
                  প্রদর্শিত: <strong className="text-slate-900">{toBengaliDigits(counts.filtered)}</strong> /{" "}
                  {toBengaliDigits(counts.total)} জন
                </span>
              </div>
            </div>

            {/* Collapsible Mobile / Desktop Filters */}
            <div
              className={`${
                mobileFiltersOpen ? "flex" : "hidden md:flex"
              } flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100`}
            >
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { val: "ALL", label: "সকল" },
                  { val: "SUPERUSER", label: "সুপারইউজার" },
                  { val: "STAFF_ONLY", label: "সাপোর্ট / স্টাফ" },
                  { val: "INACTIVE", label: "সাসপেন্ডেড" },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => {
                      setPrivilegeFilter(opt.val);
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold transition ${
                      privilegeFilter === opt.val
                        ? "bg-[#0b836c] text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-slate-700 font-semibold max-w-[210px]"
                >
                  <option value="ALL">সকল বিভাগ (All Departments)</option>
                  {departmentsList.map((d) => (
                    <option key={d.department} value={d.department}>
                      {d.department} ({d.count})
                    </option>
                  ))}
                </select>

                <select
                  value={createdDateFilter}
                  onChange={(e) => {
                    setCreatedDateFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-slate-700 font-semibold"
                >
                  <option value="all">যোগদান: সব সময়</option>
                  <option value="today">আজকে</option>
                  <option value="7days">গত ৭ দিন</option>
                  <option value="this_month">এই মাস</option>
                  <option value="this_year">এই বছর</option>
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
                  <option value="employee_code">কোড (A-Z)</option>
                  <option value="department">বিভাগ (A-Z)</option>
                  <option value="user__first_name">নাম (A-Z)</option>
                </select>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 font-bold"
                  >
                    রিসেট
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* VIEW 1: MOBILE-FIRST DIRECTORY CARDS */}
          {viewMode === "cards" ? (
            loading ? (
              <div className="p-12 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200/90">
                <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
                স্টাফ ডিরেক্টরি লোড হচ্ছে...
              </div>
            ) : staff.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200/90 space-y-2">
                <Users className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="font-semibold text-slate-600">কোনো স্টাফ সদস্য পাওয়া যায়নি।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {staff.map((s) => {
                  const initials = (s.name || "S")
                    .split(" ")
                    .slice(0, 2)
                    .map((w) => w[0] || "")
                    .join("")
                    .toUpperCase();
                  const isSelected = selectedIds.includes(s.id);
                  return (
                    <div
                      key={s.id}
                      className={`bg-white rounded-2xl border shadow-xs hover:shadow-md transition overflow-hidden flex flex-col justify-between ${
                        isSelected
                          ? "border-[#0b836c] ring-2 ring-[#0b836c]/20"
                          : "border-slate-200/90"
                      }`}
                    >
                      <div
                        className={`h-1 w-full ${
                          s.is_superuser
                            ? "bg-gradient-to-r from-rose-500 to-purple-600"
                            : "bg-gradient-to-r from-[#0b836c] to-teal-500"
                        }`}
                      />
                      <div className="p-4 sm:p-5 space-y-3.5 flex-1">
                        {/* Card Top: Avatar + Name + Badges */}
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-3 min-w-0">
                            <div
                              className={`w-11 h-11 rounded-2xl text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs ${
                                s.is_superuser
                                  ? "bg-gradient-to-br from-rose-600 to-purple-700"
                                  : "bg-gradient-to-br from-[#0b836c] to-teal-700"
                              }`}
                            >
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                                {s.name}
                              </h3>
                              <p className="text-xs font-medium text-slate-500 truncate">
                                {s.designation}
                              </p>
                              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                <span className="px-2 py-0.5 text-[10px] font-bold bg-[#edf7f5] text-[#0b836c] rounded-md border border-[#bde6dc]">
                                  {s.department}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(s.employee_code, s.id)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                                  title="কোড কপি করুন"
                                >
                                  <span>{s.employee_code}</span>
                                  {copiedId === s.id ? (
                                    <Check className="w-2.5 h-2.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-2.5 h-2.5 text-slate-400" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelect(s.id)}
                              className="w-4 h-4 accent-[#0b836c] rounded cursor-pointer"
                            />
                            {s.is_superuser ? (
                              <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold rounded-full">
                                সুপারইউজার
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold rounded-full">
                                সাপোর্ট / স্টাফ
                              </span>
                            )}
                            {s.is_active === false && (
                              <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-full">
                                সাসপেন্ডেড
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Roles & Groups */}
                        {((s.roles && s.roles.length > 0) ||
                          (s.groups && s.groups.length > 0)) && (
                          <div className="flex flex-wrap gap-1">
                            {(s.roles || []).map((r) => (
                              <span
                                key={r.id}
                                className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold"
                              >
                                {r.name}
                              </span>
                            ))}
                            {(s.groups || []).map((g) => (
                              <span
                                key={g.id}
                                className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold"
                              >
                                {g.name}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Contact & Telemetry */}
                        <div className="space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="break-all text-[11px]">{s.email}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="flex items-center gap-2 font-mono text-slate-500">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {s.phone}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              রিসেট: <strong>{toBengaliDigits(s.resets_performed_count ?? 0)}</strong> • সেশন:{" "}
                              <strong>{toBengaliDigits(s.active_sessions_count ?? 0)}</strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Card Footer Actions */}
                      <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectProfileId(s.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-[11px] inline-flex items-center gap-1 transition"
                          >
                            <Edit3 className="w-3 h-3" /> এডিট ও বিস্তারিত
                          </button>
                          <Link
                            href={`/dashboard/users/resets?agent_id=${s.user_id}`}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] inline-flex items-center gap-1"
                            title="এই স্টাফের ডিভাইস রিসেট অডিট দেখুন"
                          >
                            <RotateCcw className="w-3 h-3" /> অডিট
                          </Link>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setDeleteDemoteUser(true);
                            setDeleteTarget(s);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2 py-1.5 rounded-lg transition"
                          title="স্টাফ প্রোফাইল অপসারণ"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> মুছুন
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* VIEW 2: TABLE & BULK ACTIONS */
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="md:hidden divide-y divide-slate-100">
                {staff.map((s) => (
                  <div key={s.id} className="p-3.5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(s.id)}
                          onChange={() => handleToggleSelect(s.id)}
                          className="w-4 h-4 mt-0.5 accent-[#0b836c]"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{s.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {s.employee_code} • {s.department} • {s.designation}
                          </p>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => setInspectProfileId(s.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#edf7f5] text-[#0b836c] font-bold text-[11px] shrink-0"
                      >
                        এডিট
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto hidden md:block">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                    <tr>
                      <th className="px-4 py-3.5 w-10">
                        <input
                          type="checkbox"
                          checked={staff.length > 0 && selectedIds.length === staff.length}
                          onChange={handleSelectAll}
                          className="w-4 h-4 accent-[#0b836c]"
                        />
                      </th>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => toggleSortColumn("user__first_name")}
                          className="inline-flex items-center gap-1 hover:text-[#0b836c]"
                        >
                          <span>কর্মকর্তা</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => toggleSortColumn("employee_code")}
                          className="inline-flex items-center gap-1 hover:text-[#0b836c]"
                        >
                          <span>কোড</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => toggleSortColumn("department")}
                          className="inline-flex items-center gap-1 hover:text-[#0b836c]"
                        >
                          <span>বিভাগ ও পদবি</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">রোল / মর্যাদা</th>
                      <th className="px-4 py-3.5">টেলিমেট্রি</th>
                      <th className="px-4 py-3.5 text-right print:hidden">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {staff.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            onChange={() => handleToggleSelect(s.id)}
                            className="w-4 h-4 accent-[#0b836c]"
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-bold text-slate-900">{s.name}</p>
                          <p className="text-[11px] text-slate-500">{s.email}</p>
                          <span className="text-[10px] font-mono text-slate-400">{s.phone}</span>
                        </td>
                        <td className="px-4 py-3.5 font-mono font-bold text-slate-800">
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                            {s.employee_code}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-bold text-[#0b836c] block">{s.department}</span>
                          <span className="text-[11px] text-slate-500">{s.designation}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {s.is_superuser && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                সুপারইউজার
                              </span>
                            )}
                            {s.is_active === false && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                সাসপেন্ডেড
                              </span>
                            )}
                            {(s.roles || []).map((r) => (
                              <span
                                key={r.id}
                                className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold"
                              >
                                {r.name}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[11px] text-slate-500">
                          <span>রিসেট: {toBengaliDigits(s.resets_performed_count ?? 0)}</span>
                          <span className="mx-1">•</span>
                          <span>সেশন: {toBengaliDigits(s.active_sessions_count ?? 0)}</span>
                          <span className="block text-[10px] text-slate-400">
                            {s.last_login ? formatBengaliRelativeTime(s.last_login) : "-"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectProfileId(s.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#edf7f5] text-[#0b836c] border border-[#bde6dc] font-bold text-[11px]"
                            >
                              এডিট
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteDemoteUser(true);
                                setDeleteTarget(s);
                              }}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Pagination */}
          {pagination.total > 0 && (
            <div className="bg-white px-4 py-3 rounded-2xl border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs print:hidden">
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
                  • মোট <strong>{toBengaliDigits(pagination.total)}</strong> জনের মধ্যে পৃষ্ঠা{" "}
                  <strong>{toBengaliDigits(pagination.page)}</strong> /{" "}
                  {toBengaliDigits(pagination.total_pages)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold disabled:opacity-40 flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> পূর্ববর্তী
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.total_pages}
                  onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold disabled:opacity-40 flex items-center gap-1"
                >
                  পরবর্তী <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        /* VIEW 3: DEPARTMENT BREAKDOWN */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {departmentsList.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              কোনো ডিপার্টমেন্ট তথ্য নেই।
            </div>
          ) : (
            departmentsList.map((dept) => (
              <div
                key={dept.department}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                      {dept.department}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      মোট {toBengaliDigits(dept.count)} জন সদস্য •{" "}
                      {toBengaliDigits(dept.active)} জন সক্রিয়
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold text-[10px]">
                    সুপারইউজার: {toBengaliDigits(dept.superusers)} জন
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDepartmentFilter(dept.department);
                      setPage(1);
                      setViewMode("cards");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#075e59] text-white font-bold text-[11px] cursor-pointer"
                  >
                    সদস্য দেখুন →
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Mobile Floating Sticky Bulk Bar */}
      {selectedIds.length > 0 && viewMode !== "departments" && (
        <div className="md:hidden fixed bottom-3 left-3 right-3 z-40 bg-slate-900 text-white rounded-2xl p-3 shadow-2xl border border-slate-700 flex items-center justify-between gap-2 print:hidden">
          <span className="text-xs font-bold shrink-0">
            {toBengaliDigits(selectedIds.length)} জন নির্বাচিত
          </span>
          <div className="flex items-center gap-1.5 flex-1 justify-end min-w-0">
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              className="px-2 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-xs font-semibold max-w-[160px]"
            >
              <option value="">অ্যাকশন...</option>
              <option value="change_department">বিভাগ বদল</option>
              <option value="activate">সক্রিয়</option>
              <option value="deactivate">সাসপেন্ড</option>
              <option value="revoke_sessions">সেশন রিভোক</option>
              <option value="delete_profiles">প্রোফাইল ডিলিট</option>
            </select>
            <button
              type="button"
              disabled={!bulkAction || isBulkRunning}
              onClick={() => handleBulkSubmit()}
              className="px-3 py-1.5 rounded-lg bg-[#0b836c] text-white text-xs font-bold disabled:opacity-40"
            >
              চলুন
            </button>
          </div>
        </div>
      )}

      {/* Inspector & Edit Drawer */}
      <StaffDetailDrawer
        profileId={inspectProfileId}
        onClose={() => setInspectProfileId(null)}
        onUpdated={(msg) => {
          showFeedback(msg, "success");
          fetchData();
        }}
        onDeleted={(msg) => {
          showFeedback(msg, "success");
          fetchData();
        }}
      />

      {/* Dual-Mode Add / Onboard Staff Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-xl w-full max-h-[92dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-r from-[#edf7f5] to-white flex items-center justify-between">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-[#0b836c]" />
                  <span>নতুন স্টাফ অনবোর্ডিং / প্রোফাইল</span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  বিদ্যমান ইউজারকে প্রোফাইল দিন অথবা সরাসরি নতুন স্টাফ অ্যাকাউন্ট তৈরি করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateStaff}
              className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs"
            >
              {/* Mode Switch */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setOnboardingMode("existing")}
                  className={`py-2 rounded-lg font-bold transition ${
                    onboardingMode === "existing"
                      ? "bg-white text-[#0b836c] shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  বিদ্যমান ইউজার বাছাই
                </button>
                <button
                  type="button"
                  onClick={() => setOnboardingMode("new_user")}
                  className={`py-2 rounded-lg font-bold transition ${
                    onboardingMode === "new_user"
                      ? "bg-white text-[#0b836c] shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  সরাসরি নতুন স্টাফ অ্যাকাউন্ট
                </button>
              </div>

              {onboardingMode === "existing" ? (
                <div className="space-y-2">
                  <label className="font-bold text-slate-700 block">
                    ১. ব্যবহারকারী খুঁজুন ও নির্বাচন করুন *
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={candidateSearch}
                      onChange={(e) => setCandidateSearch(e.target.value)}
                      placeholder="নাম, ইমেইল বা ফোন দিয়ে খুঁজুন..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/50"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 border border-slate-100 rounded-xl p-2 bg-slate-50/40">
                    {candidatesLoading ? (
                      <div className="py-4 text-center text-slate-400">খোঁজা হচ্ছে...</div>
                    ) : candidates.length === 0 ? (
                      <div className="py-4 text-center text-slate-400">কোনো ইউজার মেলেনি।</div>
                    ) : (
                      candidates.map((c) => {
                        const isSel = modalUserId === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setModalUserId(c.id)}
                            className={`w-full text-left p-2.5 rounded-xl border transition ${
                              isSel
                                ? "border-[#0b836c] bg-[#edf7f5] ring-2 ring-[#0b836c]/20"
                                : "border-slate-200 bg-white hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span className="font-bold text-slate-900">{c.name}</span>
                              <div className="flex items-center gap-1">
                                {c.has_staff_profile && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                    {c.employee_code}
                                  </span>
                                )}
                                {c.is_staff && !c.has_staff_profile && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    প্রোফাইল নেই
                                  </span>
                                )}
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-500 break-all">
                              {c.email || "-"} {c.phone ? `• ${c.phone}` : ""}
                            </p>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/60 p-3 rounded-xl border border-slate-200">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">প্রথম নাম *</label>
                    <input
                      type="text"
                      required
                      value={newFirstName}
                      onChange={(e) => setNewFirstName(e.target.value)}
                      placeholder="যেমন: নাদিয়া"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">শেষ নাম</label>
                    <input
                      type="text"
                      value={newLastName}
                      onChange={(e) => setNewLastName(e.target.value)}
                      placeholder="যেমন: রহমান"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">ইমেইল *</label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="staff@porasuna.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">ফোন</label>
                    <input
                      type="text"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="+88017..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-slate-700 block mb-1">পাসওয়ার্ড</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="খালি রাখলে ডিফল্ট শক্তিশালী পাসওয়ার্ড সেট হবে"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>
              )}

              {/* Shared Employee Code & Department */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    এমপ্লয়ি কোড *
                  </label>
                  <input
                    type="text"
                    required
                    value={modalEmpCode}
                    onChange={(e) => setModalEmpCode(e.target.value)}
                    placeholder={nextEmployeeCode}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
                  />
                </div>
                <label className="flex items-center justify-between p-2.5 rounded-xl border border-rose-200 bg-rose-50/50 cursor-pointer self-end">
                  <div>
                    <span className="font-bold text-rose-800 block">সুপারইউজার এক্সেস</span>
                    <span className="text-[10px] text-rose-600">পূর্ণ সিস্টেম ক্ষমতা</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={newIsSuperuser}
                    onChange={(e) => setNewIsSuperuser(e.target.checked)}
                    className="w-4 h-4 accent-rose-600"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">বিভাগ (Department) *</label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_DEPARTMENTS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setModalDepartment(d)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                        modalDepartment === d
                          ? "bg-[#0b836c] text-white border-[#0b836c]"
                          : "bg-slate-50 text-slate-600 border-slate-200"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={modalDepartment}
                  onChange={(e) => setModalDepartment(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">পদবি (Designation) *</label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_DESIGNATIONS.map((dg) => (
                    <button
                      key={dg}
                      type="button"
                      onClick={() => setModalDesignation(dg)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                        modalDesignation === dg
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-slate-50 text-slate-600 border-slate-200"
                      }`}
                    >
                      {dg}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={modalDesignation}
                  onChange={(e) => setModalDesignation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              {rolesOptions.length > 0 && (
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">ঐচ্ছিক সিস্টেম রোল</label>
                  <div className="flex flex-wrap gap-1.5">
                    {rolesOptions.map((r) => {
                      const active = modalRoleIds.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() =>
                            setModalRoleIds((prev) =>
                              prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                            active
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-white text-slate-600 border-slate-200"
                          }`}
                        >
                          {r.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {groupsOptions.length > 0 && (
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">ঐচ্ছিক পারমিশন গ্রুপ</label>
                  <div className="flex flex-wrap gap-1.5">
                    {groupsOptions.map((g) => {
                      const active = modalGroupIds.includes(g.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() =>
                            setModalGroupIds((prev) =>
                              prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev, g.id]
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                            active
                              ? "bg-purple-600 text-white border-purple-600"
                              : "bg-white text-slate-600 border-slate-200"
                          }`}
                        >
                          {g.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold disabled:opacity-50"
                >
                  {isSubmitting ? "সংরক্ষণ হচ্ছে..." : "স্টাফ সংরক্ষণ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Safe In-App Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  &apos;{deleteTarget.name}&apos;-এর স্টাফ প্রোফাইল অপসারণ
                </h3>
                <p className="text-slate-500 mt-1">
                  এমপ্লয়ি কোড: <strong className="font-mono">{deleteTarget.employee_code}</strong> •{" "}
                  {deleteTarget.department}
                </p>
              </div>
            </div>

            <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-rose-200 bg-rose-50/60 cursor-pointer">
              <div>
                <span className="font-bold text-rose-900 block">
                  একসাথে স্টাফ অ্যাডমিন এক্সেস (is_staff) প্রত্যাহার করুন
                </span>
                <span className="text-[11px] text-rose-700">
                  চালু থাকলে ইউজারটির সকল অ্যাডমিন সেশন বাতিল হবে এবং তিনি আর কন্ট্রোল প্যানেলে ঢুকতে পারবেন না।
                </span>
              </div>
              <input
                type="checkbox"
                checked={deleteDemoteUser}
                onChange={(e) => setDeleteDemoteUser(e.target.checked)}
                className="w-4 h-4 accent-rose-600 mt-0.5"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-50"
              >
                {deleting ? "অপসারণ হচ্ছে..." : "নিশ্চিত অপসারণ"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Change Department Modal */}
      {bulkDeptModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <h3 className="font-bold text-sm text-slate-900">
              নির্বাচিত {toBengaliDigits(selectedIds.length)} জন স্টাফের ডিপার্টমেন্ট পরিবর্তন
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_DEPARTMENTS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setBulkDeptName(d)}
                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold ${
                    bulkDeptName === d
                      ? "bg-[#0b836c] text-white border-[#0b836c]"
                      : "bg-slate-50 text-slate-600 border-slate-200"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={bulkDeptName}
              onChange={(e) => setBulkDeptName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkDeptModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={isBulkRunning || !bulkDeptName.trim()}
                onClick={() => handleBulkSubmit("change_department", bulkDeptName.trim())}
                className="px-4 py-2 rounded-xl bg-[#0b836c] text-white font-bold"
              >
                {isBulkRunning ? "আপডেট হচ্ছে..." : "পরিবর্তন করুন"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StaffProfilesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-slate-500 text-sm">
          স্টাফ প্রোফাইল কনসোল লোড হচ্ছে...
        </div>
      }
    >
      <StaffProfilesPageContent />
    </Suspense>
  );
}
