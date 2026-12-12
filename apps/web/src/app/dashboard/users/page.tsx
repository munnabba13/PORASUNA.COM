"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Shield,
  Users,
  Smartphone,
  Key,
  FileCheck,
  UserCheck,
  Search,
  ExternalLink,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  X,
  ArrowUpDown,
  UserPlus,
  RefreshCw,
  SlidersHorizontal,
  FileSpreadsheet,
  Printer,
  MailCheck,
  PhoneCall,
  LogOut,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  ShieldAlert,
  BookOpen,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import {
  UserItem,
  UserCounts,
  PaginationMeta,
  RoleOption,
  GroupOption,
  formatBengaliDate,
  getBackendOrigin,
} from "@/components/dashboard/users/types";
import { AddUserModal } from "@/components/dashboard/users/AddUserModal";
import { UserDetailDrawer } from "@/components/dashboard/users/UserDetailDrawer";
import {
  DevicesTab,
  RolesGroupsTab,
  StaffTab,
  SecurityAuditTab,
} from "@/components/dashboard/users/SecuritySubTabs";

function UsersSecurityDashboardContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") || "users";
  const [activeTab, setActiveTab] = useState<string>(initialTab);

  // Core Data States
  const [users, setUsers] = useState<UserItem[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [counts, setCounts] = useState<UserCounts>({
    filtered: 0,
    total: 0,
    active: 0,
    inactive: 0,
    staff: 0,
    superuser: 0,
    email_verified: 0,
    phone_verified: 0,
    devices: 0,
    sessions: 0,
    staff_profiles: 0,
    roles: 0,
    groups: 0,
    resets: 0,
    otp_pending: 0,
    max_devices_per_user: 2,
  });
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  // Filters matching Django UserAdmin + Role/Group filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [appliedSearch, setAppliedSearch] = useState<string>("");
  const [activeFilter, setActiveFilter] = useState<"all" | "yes" | "no">("all");
  const [staffFilter, setStaffFilter] = useState<"all" | "yes" | "no">("all");
  const [superuserFilter, setSuperuserFilter] = useState<"all" | "yes" | "no">("all");
  const [emailVerifiedFilter, setEmailVerifiedFilter] = useState<"all" | "yes" | "no">("all");
  const [phoneVerifiedFilter, setPhoneVerifiedFilter] = useState<"all" | "yes" | "no">("all");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [groupFilter, setGroupFilter] = useState<string>("ALL");
  const [dateFilter, setDateFilter] = useState<
    "all" | "today" | "7days" | "this_month" | "this_year"
  >("all");

  // Sorting & Pagination
  const [sortField, setSortField] = useState<string>("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<string>("");
  const [bulkTargetRole, setBulkTargetRole] = useState<string>("");
  const [bulkTargetGroup, setBulkTargetGroup] = useState<string>("");
  const [isBulkRunning, setIsBulkRunning] = useState<boolean>(false);

  // Modals & Drawers
  const [isAddUserOpen, setIsAddUserOpen] = useState<boolean>(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);

  const showFeedback = useCallback(
    (text: string, type: "success" | "error") => {
      setFeedbackMsg({ text, type });
      setTimeout(() => {
        setFeedbackMsg((prev) => (prev?.text === text ? null : prev));
      }, 4500);
    },
    []
  );

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab) setActiveTab(tab);
  }, [searchParams]);

  // Fetch Roles & Groups metadata for filters, modals, and Tab 3
  const loadRbacMetadata = useCallback(async () => {
    try {
      const [rolesRes, groupsRes]: any[] = await Promise.all([
        apiClient.get("/admin/roles").catch(() => null),
        apiClient.get("/admin/groups").catch(() => null),
      ]);
      if (rolesRes?.success && rolesRes.data?.roles) {
        setRoles(rolesRes.data.roles);
      }
      if (groupsRes?.success && Array.isArray(groupsRes.data)) {
        setGroups(groupsRes.data);
      }
    } catch {}
  }, []);

  // Load Users with filters, sorting & pagination
  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      if (activeFilter !== "all")
        params.set("is_active", activeFilter === "yes" ? "true" : "false");
      if (staffFilter !== "all")
        params.set("is_staff", staffFilter === "yes" ? "true" : "false");
      if (superuserFilter !== "all")
        params.set("is_superuser", superuserFilter === "yes" ? "true" : "false");
      if (emailVerifiedFilter !== "all")
        params.set(
          "email_verified",
          emailVerifiedFilter === "yes" ? "true" : "false"
        );
      if (phoneVerifiedFilter !== "all")
        params.set(
          "phone_verified",
          phoneVerifiedFilter === "yes" ? "true" : "false"
        );
      if (roleFilter !== "ALL") params.set("role_id", roleFilter);
      if (groupFilter !== "ALL") params.set("group_id", groupFilter);
      if (dateFilter !== "all") params.set("created_at_filter", dateFilter);
      if (sortField)
        params.set("ordering", sortOrder === "asc" ? sortField : `-${sortField}`);
      params.set("page", String(page));
      params.set("page_size", String(pageSize));

      const res: any = await apiClient.get(`/admin/users?${params.toString()}`);
      if (res?.success && res.data) {
        setUsers(res.data.users || []);
        if (res.data.counts) {
          setCounts(res.data.counts);
        }
        if (res.meta?.pagination) {
          setPagination(res.meta.pagination);
        }
      }
    } catch (err: any) {
      showFeedback(
        err?.message || "ব্যবহারকারীর তালিকা লোড করতে সমস্যা হয়েছে।",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [
    appliedSearch,
    activeFilter,
    staffFilter,
    superuserFilter,
    emailVerifiedFilter,
    phoneVerifiedFilter,
    roleFilter,
    groupFilter,
    dateFilter,
    sortField,
    sortOrder,
    page,
    pageSize,
    showFeedback,
  ]);

  useEffect(() => {
    loadRbacMetadata();
  }, [loadRbacMetadata]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const refreshAll = useCallback(() => {
    loadUsers();
    loadRbacMetadata();
  }, [loadUsers, loadRbacMetadata]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchQuery);
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setAppliedSearch("");
    setActiveFilter("all");
    setStaffFilter("all");
    setSuperuserFilter("all");
    setEmailVerifiedFilter("all");
    setPhoneVerifiedFilter("all");
    setRoleFilter("ALL");
    setGroupFilter("ALL");
    setDateFilter("all");
    setPage(1);
    setSelectedIds([]);
  };

  const activeFilterCount =
    (appliedSearch ? 1 : 0) +
    (activeFilter !== "all" ? 1 : 0) +
    (staffFilter !== "all" ? 1 : 0) +
    (superuserFilter !== "all" ? 1 : 0) +
    (emailVerifiedFilter !== "all" ? 1 : 0) +
    (phoneVerifiedFilter !== "all" ? 1 : 0) +
    (roleFilter !== "ALL" ? 1 : 0) +
    (groupFilter !== "ALL" ? 1 : 0) +
    (dateFilter !== "all" ? 1 : 0);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(users.map((u) => u.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Export Users to Excel / CSV (Full accurate fields + Selected support)
  const exportUsersRows = (targetList: UserItem[]) => {
    if (targetList.length === 0) {
      showFeedback("এক্সপোর্ট করার জন্য কোনো ব্যবহারকারী নেই।", "error");
      return;
    }
    const headers = [
      "ইউজার আইডি (User ID)",
      "গ্রাহকের নাম (Full Name)",
      "ইমেইল (Email)",
      "ফোন নম্বর (Phone)",
      "সিস্টেম ভূমিকা (Roles)",
      "দলসমূহ (Groups)",
      "স্টাফ কোড (Staff Code)",
      "সক্রিয় অবস্থা (Active)",
      "স্টাফ (Staff)",
      "সুপারইউজার (Superuser)",
      "ইমেইল ভেরিফাইড",
      "ফোন ভেরিফাইড",
      "সক্রিয় ডিভাইস (Active Devices)",
      "সক্রিয় সেশন (Active Sessions)",
      "ক্রয়কৃত বই (Books)",
      "অর্ডার সংখ্যা (Orders)",
      "যোগদানের তারিখ (Date Joined)",
      "সর্বশেষ লগইন (Last Login)",
    ];
    const rows = targetList.map((u) => [
      u.id,
      u.full_name || `${u.first_name || ""} ${u.last_name || ""}`.trim() || "নামহীন",
      u.email,
      u.phone || "N/A",
      u.roles && u.roles.length > 0 ? u.roles.join(", ") : u.role || "CUSTOMER",
      u.groups && u.groups.length > 0 ? u.groups.map((g) => g.name).join(", ") : "-",
      u.staff_profile?.employee_code || "-",
      u.is_active ? "সক্রিয় (Active)" : "নিষ্ক্রিয় (Inactive)",
      u.is_staff ? "Yes" : "No",
      u.is_superuser ? "Yes" : "No",
      u.email_verified ? "Yes" : "No",
      u.phone_verified ? "Yes" : "No",
      u.devices_count ?? 0,
      u.active_sessions_count ?? 0,
      u.books_count ?? 0,
      u.orders_count ?? 0,
      u.created_at || "N/A",
      u.last_login || "Never",
    ]);
    exportToExcelCSV(
      `porasuna_users_${new Date().toISOString().split("T")[0]}`,
      headers,
      rows
    );
    showFeedback(
      `${targetList.length} জন ব্যবহারকারীর তথ্য CSV/Excel ফাইলে এক্সপোর্ট হয়েছে।`,
      "success"
    );
  };

  // Handle Bulk Action
  const handleRunBulkAction = async () => {
    if (!bulkAction) {
      showFeedback("অনুগ্রহ করে একটি বাল্ক কাজ (Action) বাছাই করুন।", "error");
      return;
    }
    if (selectedIds.length === 0) {
      showFeedback("অনুগ্রহ করে অন্তত একজন ব্যবহারকারী নির্বাচন করুন।", "error");
      return;
    }

    if (bulkAction === "export_selected") {
      const selectedUsers = users.filter((u) => selectedIds.includes(u.id));
      exportUsersRows(selectedUsers);
      return;
    }

    if (bulkAction === "assign_role" && !bulkTargetRole) {
      showFeedback("অনুগ্রহ করে বরাদ্দ করার জন্য একটি রোল নির্বাচন করুন।", "error");
      return;
    }
    if (bulkAction === "assign_group" && !bulkTargetGroup) {
      showFeedback("অনুগ্রহ করে যুক্ত করার জন্য একটি দল (Group) নির্বাচন করুন।", "error");
      return;
    }

    if (
      bulkAction === "delete" &&
      !confirm(
        `আপনি কি নিশ্চিত যে নির্বাচিত ${selectedIds.length} জন ব্যবহারকারীকে স্থায়ীভাবে মুছে ফেলতে চান?`
      )
    ) {
      return;
    }

    if (
      bulkAction === "reset_devices" &&
      !confirm(
        `নির্বাচিত ${selectedIds.length} জন ব্যবহারকারীর সকল নিবন্ধিত ডিভাইস রিসেট ও সেশন লগআউট করতে চান?`
      )
    ) {
      return;
    }

    setIsBulkRunning(true);
    try {
      const res: any = await apiClient.post("/admin/users/bulk-action", {
        user_ids: selectedIds,
        action: bulkAction,
        role_id: bulkAction === "assign_role" ? bulkTargetRole : undefined,
        group_id:
          bulkAction === "assign_group" ? Number(bulkTargetGroup) : undefined,
      });
      if (res?.success) {
        showFeedback(
          res.data?.message || "বাল্ক অ্যাকশন সফলভাবে সম্পন্ন হয়েছে।",
          "success"
        );
        setSelectedIds([]);
        setBulkAction("");
        setBulkTargetRole("");
        setBulkTargetGroup("");
        refreshAll();
      }
    } catch (err: any) {
      showFeedback(
        err?.message || "বাল্ক অ্যাকশন সম্পাদন ব্যর্থ হয়েছে।",
        "error"
      );
    } finally {
      setIsBulkRunning(false);
    }
  };

  // Quick single-user actions
  const handleQuickResetDevices = async (userId: string, email: string) => {
    const reason = prompt(
      `'${email}' এর ডিভাইস রিসেট করার কারণ লিখুন:`,
      "Admin Quick Support Device Reset"
    );
    if (reason === null) return;
    try {
      const res: any = await apiClient.post(
        `/admin/users/${userId}/reset-devices`,
        { reason: reason.trim() || "Admin Quick Support Device Reset" }
      );
      if (res?.success) {
        showFeedback(
          `'${email}' এর ডিভাইস রিসেট ও অডিট লগ সম্পন্ন হয়েছে!`,
          "success"
        );
        refreshAll();
      }
    } catch (err: any) {
      showFeedback(err?.message || "ডিভাইস রিসেট ব্যর্থ হয়েছে।", "error");
    }
  };

  const handleQuickForceLogout = async (userId: string, email: string) => {
    if (!confirm(`'${email}' কে সকল ডিভাইস থেকে ফোর্স লগআউট করতে চান?`)) return;
    try {
      const res: any = await apiClient.post(
        `/admin/users/${userId}/force-logout`
      );
      if (res?.success) {
        showFeedback(
          res.data?.message || `'${email}' এর সেশন রিভোক করা হয়েছে।`,
          "success"
        );
        refreshAll();
      }
    } catch (err: any) {
      showFeedback(err?.message || "ফোর্স লগআউট ব্যর্থ হয়েছে।", "error");
    }
  };

  const handleSort = (field: string) => {
    setPage(1);
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const currentYear = new Date().getFullYear();

  const filterControls = (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-purple-600" />
          <h3 className="font-bold text-sm text-slate-800">
            ফিল্টার (Filters)
          </h3>
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700">
              {activeFilterCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs sm:text-[11px] text-blue-600 hover:text-blue-800 font-semibold hover:underline"
          >
            রিসেট
          </button>
          {mobileFiltersOpen && (
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="lg:hidden p-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
              aria-label="ফিল্টার বন্ধ করুন"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filter: Role */}
      <div className="space-y-1.5 text-xs">
        <p className="font-bold text-slate-700 text-[11px]">
          By Role (ভূমিকা)
        </p>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="w-full px-2.5 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-[11px] bg-slate-50/50 text-slate-700"
        >
          <option value="ALL">সকল রোল</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} ({r.users_count})
            </option>
          ))}
        </select>
      </div>

      {/* Filter: Group */}
      {groups.length > 0 && (
        <div className="space-y-1.5 text-xs border-t border-slate-100 pt-3">
          <p className="font-bold text-slate-700 text-[11px]">
            By Group (দল)
          </p>
          <select
            value={groupFilter}
            onChange={(e) => {
              setGroupFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-[11px] bg-slate-50/50 text-slate-700"
          >
            <option value="ALL">সকল দল</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.user_count})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 pt-1">
        {[
          {
            title: "By is_active অনুযায়ী",
            value: activeFilter,
            setter: setActiveFilter,
            yesLabel: "হ্যাঁ (সক্রিয়)",
            noLabel: "না (নিষ্ক্রিয়)",
          },
          {
            title: "By is_staff অনুযায়ী",
            value: staffFilter,
            setter: setStaffFilter,
            yesLabel: "হ্যাঁ (স্টাফ)",
            noLabel: "না (সাধারণ ইউজার)",
          },
          {
            title: "By সুপারইউজার মর্যাদা",
            value: superuserFilter,
            setter: setSuperuserFilter,
            yesLabel: "হ্যাঁ (SuperUser)",
            noLabel: "না",
          },
          {
            title: "By email_verified",
            value: emailVerifiedFilter,
            setter: setEmailVerifiedFilter,
            yesLabel: "হ্যাঁ (ভেরিফাইড)",
            noLabel: "না (আনভেরিফাইড)",
          },
          {
            title: "By phone_verified",
            value: phoneVerifiedFilter,
            setter: setPhoneVerifiedFilter,
            yesLabel: "হ্যাঁ (ভেরিফাইড)",
            noLabel: "না (আনভেরিফাইড)",
          },
        ].map((grp) => (
          <div
            key={grp.title}
            className="space-y-1.5 text-xs border-t border-slate-100 pt-3"
          >
            <p className="font-bold text-slate-700 text-[11px]">
              {grp.title}
            </p>
            <div className="flex flex-wrap lg:flex-col gap-1 lg:space-y-0.5 lg:pl-1">
              {[
                { k: "all", label: "সকল" },
                { k: "yes", label: grp.yesLabel },
                { k: "no", label: grp.noLabel },
              ].map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => {
                    grp.setter(opt.k as any);
                    setPage(1);
                  }}
                  className={`lg:w-full text-left py-1.5 lg:py-0.5 px-2.5 lg:px-2 rounded-lg lg:rounded text-xs lg:text-[11px] transition ${
                    grp.value === opt.k
                      ? "bg-purple-100 text-purple-800 font-bold"
                      : "bg-slate-50 lg:bg-transparent text-slate-600 hover:bg-slate-100 lg:hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="p-3 sm:p-5 lg:p-7 space-y-4 sm:space-y-5 flex-1 min-w-0">
      {/* Toast Feedback Message */}
      {feedbackMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between shadow-md transition-all print:hidden ${
            feedbackMsg.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
              : "bg-rose-50 border-rose-300 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="p-1 hover:opacity-75"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-600 via-[#0b836c] to-blue-600" />
        <div className="flex items-start sm:items-center gap-3 min-w-0 pt-1">
          <div className="p-2.5 sm:p-3 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white shadow-sm shrink-0">
            <Shield className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-xl font-bold text-slate-900 leading-snug">
                ১. ইউজার ও ডিভাইস সিকিউরিটি (User &amp; Device Security)
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Smart 2-Device DRM
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 line-clamp-2 sm:line-clamp-none">
              ব্যবহারকারী, হার্ডওয়্যার ডিভাইস বাইন্ডিং, সেশন কন্ট্রোল, ওটিপি ভেরিফিকেশন ও রোল-পারমিশন গভর্ন্যান্স
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0 print:hidden">
          <button
            type="button"
            onClick={refreshAll}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            title="রিফ্রেশ করুন"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? "animate-spin text-purple-600" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={() => exportUsersRows(users)}
            className="px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
            title="সকল গ্রাহক তথ্য এক্সেল/CSV ফাইলে ডাউনলোড করুন"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>গ্রাহক এক্সেল</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
            title="গ্রাহক তালিকা প্রিন্ট বা PDF ডাউনলোড করুন"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>প্রিন্ট / PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddUserOpen(true)}
            className="w-full sm:w-auto justify-center px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm shadow-[#0b836c]/30 transition cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ ব্যবহারকারী যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* 4 Colorful Live KPI Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 print:hidden">
        <div className="bg-gradient-to-br from-purple-600 to-indigo-700 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-purple-100 truncate">
              মোট নিবন্ধিত ইউজার
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {counts.total}
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 sm:mt-1.5 inline-block font-medium truncate max-w-full">
              {counts.active} সক্রিয় • {counts.email_verified ?? 0} ভেরিফাইড
            </span>
          </div>
          <Users className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-blue-600 to-cyan-700 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-blue-100 truncate">
              নিবন্ধিত ডিভাইস (DRM)
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {counts.devices}
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 sm:mt-1.5 inline-block font-medium truncate max-w-full">
              ১ ইউজার = সর্বোচ্চ {counts.max_devices_per_user ?? 2} ডিভাইস
            </span>
          </div>
          <Smartphone className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-emerald-100 truncate">
              সক্রিয় সেশন (Active)
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {counts.sessions} Active
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 sm:mt-1.5 inline-block font-medium truncate max-w-full">
              JWT টোকেন • {counts.resets ?? 0} রিসেট অডিট
            </span>
          </div>
          <Key className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl p-3 sm:p-4 text-white shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-amber-100 truncate">
              স্টাফ ও রোল গভর্ন্যান্স
            </p>
            <p className="text-xl sm:text-3xl font-extrabold mt-0.5 sm:mt-1">
              {counts.staff}
            </p>
            <span className="text-[9px] sm:text-[10px] bg-white/20 px-1.5 sm:px-2 py-0.5 rounded-full text-white mt-1 sm:mt-1.5 inline-block font-medium truncate max-w-full">
              {counts.superuser} সুপার • {counts.roles ?? roles.length} রোল •{" "}
              {counts.groups ?? groups.length} দল
            </span>
          </div>
          <FileCheck className="w-6 h-6 sm:w-9 sm:h-9 text-white/30 shrink-0" />
        </div>
      </div>

      {/* Sub-Tabs Switcher + Quick Sub-Module Links */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-1.5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-1 overflow-x-auto text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("users")}
            className={`px-3.5 py-2 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "users"
                ? "bg-[#0b836c] text-white shadow-xs font-bold"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>ব্যবহারকারীগণ ({counts.total})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("devices")}
            className={`px-3.5 py-2 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "devices"
                ? "bg-[#0b836c] text-white shadow-xs font-bold"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>নিবন্ধিত ডিভাইসসমূহ ({counts.devices})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("roles")}
            className={`px-3.5 py-2 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "roles"
                ? "bg-[#0b836c] text-white shadow-xs font-bold"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>রোল ও দলসমূহ ({roles.length + groups.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("staff")}
            className={`px-3.5 py-2 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "staff"
                ? "bg-[#0b836c] text-white shadow-xs font-bold"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>স্টাফ প্রোফাইলসমূহ ({counts.staff_profiles ?? counts.staff})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("security")}
            className={`px-3.5 py-2 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "security"
                ? "bg-[#0b836c] text-white shadow-xs font-bold"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>সেশন, ওটিপি ও অডিট</span>
          </button>
        </div>

        {/* Direct Deep Links to Sub-Pages */}
        <div className="flex items-center gap-1.5 px-2 pb-1 xl:pb-0 overflow-x-auto text-[11px] font-semibold">
          <Link
            href="/dashboard/users/otp"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <KeyRound className="w-3 h-3" />
            <span>OTP</span>
          </Link>
          <Link
            href="/dashboard/users/sessions"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 whitespace-nowrap flex items-center gap-1 transition"
          >
            <LogOut className="w-3 h-3" />
            <span>Sessions</span>
          </Link>
          <Link
            href="/dashboard/users/groups"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 whitespace-nowrap transition"
          >
            Groups
          </Link>
          <Link
            href="/dashboard/users/resets"
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 whitespace-nowrap transition"
          >
            Reset Audits
          </Link>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: USERS LIST (COMPLETE DJANGO USER ADMIN + SECURITY ENHANCED)   */}
      {/* ==================================================================== */}
      {activeTab === "users" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Main Table Area (Span 9 Columns) */}
          <div className="lg:col-span-9 bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden print:col-span-12 print:border-0 print:shadow-none">
            {/* Section Bar */}
            <div className="p-3.5 sm:p-5 border-b border-slate-100 bg-slate-50/60 flex items-start sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-slate-800">
                  ব্যবহারকারী (User) তালিকা ও নিরাপত্তা নিয়ন্ত্রণ
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  মোট {counts.filtered} টি ম্যাচিং রেকর্ড প্রদর্শিত হচ্ছে • যেকোনো ইউজারের উপর ক্লিক করে বিস্তারিত ও রোল/ডিভাইস নিয়ন্ত্রণ করুন
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className={`lg:hidden px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 transition print:hidden ${
                  mobileFiltersOpen || activeFilterCount > 0
                    ? "bg-[#0b836c] text-white border-[#0b836c] shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>ফিল্টার</span>
                {activeFilterCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                      mobileFiltersOpen || activeFilterCount > 0
                        ? "bg-white/25 text-white"
                        : "bg-purple-100 text-purple-700"
                    }`}
                  >
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Search Bar */}
            <div className="p-3 sm:p-3.5 border-b border-slate-100 bg-white flex items-center gap-2 print:hidden">
              <form
                onSubmit={handleSearchSubmit}
                className="flex-1 flex items-center gap-2 min-w-0"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="খুঁজুন (ইমেইল, ফোন নাম্বার, প্রথম/শেষ নাম)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs focus:outline-none focus:border-purple-500 bg-slate-50/50"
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
                  className="px-3.5 sm:px-4 py-2 sm:py-1.5 bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold rounded-lg transition shadow-2xs shrink-0 whitespace-nowrap cursor-pointer"
                >
                  খুঁজুন
                </button>
              </form>
            </div>

            {/* Date Hierarchy Chips */}
            <div className="px-3 sm:px-4 py-2 border-b border-slate-100 bg-slate-50/30 flex items-center gap-1.5 sm:gap-2 text-xs text-slate-600 overflow-x-auto print:hidden">
              <span className="font-semibold text-slate-500 shrink-0 text-[11px]">
                যোগদান:
              </span>
              {[
                { key: "all", label: "সকল" },
                { key: "this_year", label: String(currentYear) },
                { key: "this_month", label: "এই মাস" },
                { key: "7days", label: "শেষ ৭ দিন" },
                { key: "today", label: "আজ" },
              ].map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => {
                    setDateFilter(d.key as any);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 sm:py-0.5 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition ${
                    dateFilter === d.key
                      ? "bg-purple-100 text-purple-800 font-bold"
                      : "hover:bg-slate-100"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Bulk Action Bar */}
            <div className="p-3 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-2.5 text-xs print:hidden">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
                <span className="font-bold text-slate-700 shrink-0">
                  কাজ (Action):
                </span>
                <select
                  value={bulkAction}
                  onChange={(e) => setBulkAction(e.target.value)}
                  className="w-full sm:w-auto min-w-0 max-w-full px-3 py-2 sm:py-1.5 border border-slate-300 rounded-lg text-sm sm:text-xs bg-white text-slate-700 focus:outline-none focus:border-blue-500 shadow-2xs"
                >
                  <option value="">- অ্যাকশন নির্বাচন করুন -</option>
                  <option value="activate">সক্রিয় করুন (Activate)</option>
                  <option value="deactivate">নিষ্ক্রিয় ও লগআউট করুন (Deactivate)</option>
                  <option value="verify_email">ইমেইল ভেরিফাইড করুন (Verify Email)</option>
                  <option value="verify_phone">ফোন ভেরিফাইড করুন (Verify Phone)</option>
                  <option value="make_staff">স্টাফ মর্যাদা দিন (Grant Staff)</option>
                  <option value="remove_staff">স্টাফ মর্যাদা সরান (Remove Staff)</option>
                  <option value="revoke_sessions">ফোর্স লগআউট (Revoke All Sessions)</option>
                  <option value="reset_devices">নিবন্ধিত ডিভাইস রিসেট (With Audit)</option>
                  <option value="assign_role">নির্দিষ্ট রোল বরাদ্দ করুন (Assign Role)</option>
                  <option value="assign_group">নির্দিষ্ট দলে যুক্ত করুন (Assign Group)</option>
                  <option value="export_selected">নির্বাচিত ইউজার এক্সেল এক্সপোর্ট (CSV)</option>
                  <option value="delete">স্থায়ীভাবে মুছে ফেলুন (Delete)</option>
                </select>

                {bulkAction === "assign_role" && (
                  <select
                    value={bulkTargetRole}
                    onChange={(e) => setBulkTargetRole(e.target.value)}
                    className="w-full sm:w-auto min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 border border-purple-300 rounded-lg text-sm sm:text-xs bg-purple-50 text-purple-900 font-semibold"
                  >
                    <option value="">-- রোল বাছাই করুন --</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.id})
                      </option>
                    ))}
                  </select>
                )}

                {bulkAction === "assign_group" && (
                  <select
                    value={bulkTargetGroup}
                    onChange={(e) => setBulkTargetGroup(e.target.value)}
                    className="w-full sm:w-auto min-w-0 max-w-full px-2.5 py-2 sm:py-1.5 border border-indigo-300 rounded-lg text-sm sm:text-xs bg-indigo-50 text-indigo-900 font-semibold"
                  >
                    <option value="">-- দল (Group) বাছাই করুন --</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleRunBulkAction}
                  disabled={isBulkRunning || !bulkAction || selectedIds.length === 0}
                  className={`px-4 py-2 sm:py-1.5 rounded-lg font-bold text-xs shadow-2xs transition ${
                    selectedIds.length > 0 && bulkAction
                      ? "bg-[#0b836c] hover:bg-[#075e59] text-white cursor-pointer"
                      : "bg-slate-200 text-slate-400 cursor-not-allowed"
                  }`}
                >
                  {isBulkRunning ? "চলছে..." : "Run"}
                </button>

                <span className="text-[11px] text-slate-500 font-medium">
                  {selectedIds.length} of {users.length} selected
                </span>
              </div>
            </div>

            {/* Mobile Collapsible Filter Drawer */}
            {mobileFiltersOpen && (
              <div className="lg:hidden border-b border-purple-200/70 bg-purple-50/30 p-3.5 print:hidden">
                {filterControls}
              </div>
            )}

            {/* Mobile User Card List (< md) */}
            <div className="md:hidden print:hidden">
              {users.length > 0 && !loading && (
                <div className="px-3.5 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={users.length > 0 && selectedIds.length === users.length}
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer w-4 h-4"
                    />
                    <span>সকল ইউজার সিলেক্ট করুন</span>
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {users.length} জন
                  </span>
                </div>
              )}

              {loading ? (
                <div className="py-10 text-center text-slate-400 text-xs">
                  <RefreshCw className="w-5 h-5 animate-spin text-purple-600 mx-auto mb-2" />
                  ব্যবহারকারী ডাটা লোড হচ্ছে...
                </div>
              ) : users.length === 0 ? (
                <div className="py-10 text-center text-slate-400 text-xs px-4">
                  নির্বাচিত ফিল্টারে কোনো ব্যবহারকারী পাওয়া যায়নি।
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isSelected = selectedIds.includes(u.id);
                    const initialChar = (
                      u.first_name?.[0] ||
                      u.email?.[0] ||
                      "U"
                    ).toUpperCase();

                    return (
                      <div
                        key={u.id}
                        className={`p-3.5 space-y-3 transition ${
                          isSelected ? "bg-purple-50/60" : "bg-white"
                        }`}
                      >
                        {/* Row 1: Checkbox + Avatar + Identity + Status */}
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(u.id)}
                            className="mt-1 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer w-4 h-4 shrink-0"
                          />
                          <div
                            className={`w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${
                              u.is_superuser
                                ? "bg-rose-100 text-rose-700 border border-rose-200"
                                : u.is_staff
                                ? "bg-purple-100 text-purple-700 border border-purple-200"
                                : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {initialChar}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingUserId(u.id)}
                                className="font-bold text-sm text-slate-900 hover:text-purple-700 text-left truncate block"
                              >
                                {u.full_name}
                              </button>
                              {u.is_active ? (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  সক্রিয়
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                                  <XCircle className="w-2.5 h-2.5" />
                                  নিষ্ক্রিয়
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => setEditingUserId(u.id)}
                              className="text-blue-600 font-mono text-xs truncate block max-w-full text-left mt-0.5"
                            >
                              {u.email}
                            </button>

                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {u.phone && (
                                <span className="font-mono text-[11px] text-slate-500">
                                  {u.phone}
                                </span>
                              )}
                              {u.email_verified && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <MailCheck className="w-2.5 h-2.5" />
                                  Email
                                </span>
                              )}
                              {u.phone_verified && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  <PhoneCall className="w-2.5 h-2.5" />
                                  Phone
                                </span>
                              )}
                              {u.is_staff && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
                                  Staff
                                </span>
                              )}
                              {u.is_superuser && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-700">
                                  Super
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Row 2: Roles, Groups, DRM Devices & Library */}
                        <div className="pl-6 space-y-2">
                          <div className="flex flex-wrap gap-1">
                            {u.role_items && u.role_items.length > 0 ? (
                              u.role_items.map((ri) => (
                                <span
                                  key={ri.id}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    ri.id.includes("SUPER")
                                      ? "bg-rose-50 text-rose-700 border-rose-200"
                                      : ri.id === "ADMIN" || ri.id === "STAFF"
                                      ? "bg-purple-50 text-purple-700 border-purple-200"
                                      : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  }`}
                                >
                                  {ri.name}
                                </span>
                              ))
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                {u.role}
                              </span>
                            )}
                            {u.groups &&
                              u.groups.map((g) => (
                                <span
                                  key={g.id}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                                >
                                  Grp: {g.name}
                                </span>
                              ))}
                            {u.staff_profile && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                {u.staff_profile.employee_code}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            {(() => {
                              const isAdminExempt =
                                u.is_superuser ||
                                (u.roles || []).some((r) =>
                                  ["SUPERADMIN", "SUPER_ADMIN", "ADMIN"].includes(r)
                                );
                              return (
                                <span
                                  className={`px-2 py-0.5 rounded-full font-bold border ${
                                    isAdminExempt
                                      ? "bg-purple-50 text-purple-800 border-purple-200"
                                      : u.devices_count >= 2
                                      ? "bg-amber-50 text-amber-800 border-amber-200"
                                      : u.devices_count > 0
                                      ? "bg-blue-50 text-blue-700 border-blue-200"
                                      : "bg-slate-50 text-slate-500 border-slate-200"
                                  }`}
                                >
                                  {isAdminExempt
                                    ? `👑 ${u.devices_count} ডিভাইস (সীমাহীন)`
                                    : `📱 ${u.devices_count}/2 ডিভাইস`}
                                </span>
                              );
                            })()}
                            {(u.active_sessions_count ?? 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-full font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                ● {u.active_sessions_count} সেশন
                              </span>
                            )}
                            <span className="text-slate-500 font-medium inline-flex items-center gap-1">
                              <BookOpen className="w-3 h-3" />
                              {u.books_count ?? 0} বই • {u.orders_count ?? 0} অর্ডার
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                            <span>যোগদান: {formatBengaliDate(u.created_at)}</span>
                            <span>
                              লগইন: {u.last_login ? formatBengaliDate(u.last_login) : "কখনো নয়"}
                            </span>
                          </div>

                          {/* Touch Action Row */}
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingUserId(u.id)}
                              className="flex-1 py-2 px-3 rounded-xl text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition text-center"
                            >
                              Manage User
                            </button>
                            {u.devices_count > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickResetDevices(u.id, u.email)
                                }
                                className="py-2 px-2.5 rounded-xl bg-[#edf7f5] text-[#0b836c] hover:bg-[#d2ede7] border border-[#a9ddd2] text-[11px] font-bold flex items-center gap-1 transition"
                                title="১-ক্লিক ডিভাইস রিসেট"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>রিসেট</span>
                              </button>
                            )}
                            {(u.active_sessions_count ?? 0) > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickForceLogout(u.id, u.email)
                                }
                                className="py-2 px-2.5 rounded-xl bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 text-[11px] font-bold flex items-center gap-1 transition"
                                title="ফোর্স লগআউট"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>লগআউট</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Upgraded Users Table (Desktop >= md & Print) */}
            <div className="overflow-x-auto hidden md:block print:block">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 border-b border-slate-200/90 text-[11px] font-bold text-slate-700 select-none">
                  <tr>
                    <th className="py-3 px-3 w-8 print:hidden">
                      <input
                        type="checkbox"
                        checked={
                          users.length > 0 && selectedIds.length === users.length
                        }
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                      />
                    </th>
                    <th
                      onClick={() => handleSort("first_name")}
                      className="py-3 px-3 cursor-pointer hover:text-purple-600 transition"
                    >
                      <div className="flex items-center gap-1">
                        <span>ব্যবহারকারী ও যোগাযোগ</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </div>
                    </th>
                    <th className="py-3 px-3">ভূমিকা ও দল (Roles &amp; Groups)</th>
                    <th className="py-3 px-3">সিকিউরিটি (DRM / সেশন)</th>
                    <th className="py-3 px-3 text-center">স্ট্যাটাস (Status)</th>
                    <th
                      onClick={() => handleSort("created_at")}
                      className="py-3 px-3 cursor-pointer hover:text-purple-600 transition"
                    >
                      <div className="flex items-center gap-1">
                        <span>যোগদান ও লগইন</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </div>
                    </th>
                    <th className="py-3 px-3 text-right print:hidden">অ্যাকশন</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin text-purple-600" />
                          <span>ব্যবহারকারী ডাটা লোড হচ্ছে...</span>
                        </div>
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        নির্বাচিত ফিল্টারে কোনো ব্যবহারকারী পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => {
                      const isSelected = selectedIds.includes(u.id);
                      const initialChar = (
                        u.first_name?.[0] ||
                        u.email?.[0] ||
                        "U"
                      ).toUpperCase();

                      return (
                        <tr
                          key={u.id}
                          className={`transition ${
                            isSelected ? "bg-purple-50/60" : "hover:bg-slate-50/80"
                          }`}
                        >
                          <td className="py-3 px-3 print:hidden">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelect(u.id)}
                              className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                            />
                          </td>

                          {/* User & Contact Info */}
                          <td className="py-3 px-3">
                            <div className="flex items-start gap-2.5">
                              <div
                                className={`w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 ${
                                  u.is_superuser
                                    ? "bg-rose-100 text-rose-700 border border-rose-200"
                                    : u.is_staff
                                    ? "bg-purple-100 text-purple-700 border border-purple-200"
                                    : "bg-slate-100 text-slate-700 border border-slate-200"
                                }`}
                              >
                                {initialChar}
                              </div>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setEditingUserId(u.id)}
                                  className="font-bold text-slate-900 hover:text-purple-700 text-left block truncate max-w-[200px]"
                                >
                                  {u.full_name}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingUserId(u.id)}
                                  className="text-blue-600 hover:underline font-mono text-[11px] block truncate max-w-[210px]"
                                >
                                  {u.email}
                                </button>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  <span className="font-mono text-[10px] text-slate-500">
                                    {u.phone}
                                  </span>
                                  {u.email_verified && (
                                    <span
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      title="ইমেইল ভেরিফাইড"
                                    >
                                      <MailCheck className="w-2.5 h-2.5" />
                                      Email
                                    </span>
                                  )}
                                  {u.phone_verified && (
                                    <span
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200"
                                      title="ফোন ভেরিফাইড"
                                    >
                                      <PhoneCall className="w-2.5 h-2.5" />
                                      Phone
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Roles & Groups */}
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1 max-w-[180px]">
                              {u.role_items && u.role_items.length > 0 ? (
                                u.role_items.map((ri) => (
                                  <span
                                    key={ri.id}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                      ri.id.includes("SUPER")
                                        ? "bg-rose-50 text-rose-700 border-rose-200"
                                        : ri.id === "ADMIN" || ri.id === "STAFF"
                                        ? "bg-purple-50 text-purple-700 border-purple-200"
                                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    }`}
                                  >
                                    {ri.name}
                                  </span>
                                ))
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                  {u.role}
                                </span>
                              )}

                              {u.groups &&
                                u.groups.map((g) => (
                                  <span
                                    key={g.id}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                                  >
                                    Grp: {g.name}
                                  </span>
                                ))}

                              {u.staff_profile && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  {u.staff_profile.employee_code}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Security: Devices, Sessions, Books */}
                          <td className="py-3 px-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                {(() => {
                                  const isAdminExempt =
                                    u.is_superuser ||
                                    (u.roles || []).some((r) =>
                                      ["SUPERADMIN", "SUPER_ADMIN", "ADMIN"].includes(r)
                                    );
                                  return (
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                        isAdminExempt
                                          ? "bg-purple-50 text-purple-800 border-purple-200"
                                          : u.devices_count >= 2
                                          ? "bg-amber-50 text-amber-800 border-amber-200"
                                          : u.devices_count > 0
                                          ? "bg-blue-50 text-blue-700 border-blue-200"
                                          : "bg-slate-50 text-slate-500 border-slate-200"
                                      }`}
                                    >
                                      {isAdminExempt
                                        ? `👑 ${u.devices_count} ডিভাইস (সীমাহীন)`
                                        : `📱 ${u.devices_count}/2 ডিভাইস`}
                                    </span>
                                  );
                                })()}
                                {(u.active_sessions_count ?? 0) > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    ● {u.active_sessions_count} সেশন
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-slate-400">
                                <span className="inline-flex items-center gap-0.5">
                                  <BookOpen className="w-3 h-3" />
                                  {u.books_count ?? 0} বই
                                </span>
                                <span>• {u.orders_count ?? 0} অর্ডার</span>
                              </div>
                            </div>
                          </td>

                          {/* Status Badges */}
                          <td className="py-3 px-3 text-center">
                            <div className="flex flex-col items-center gap-1">
                              {u.is_active ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3" />
                                  সক্রিয়
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  <XCircle className="w-3 h-3" />
                                  নিষ্ক্রিয়
                                </span>
                              )}

                              <div className="flex items-center gap-1">
                                {u.is_staff && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
                                    Staff
                                  </span>
                                )}
                                {u.is_superuser && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-700">
                                    Super
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Joined & Last Login */}
                          <td className="py-3 px-3 text-[11px] whitespace-nowrap">
                            <p className="text-slate-700 font-medium">
                              {formatBengaliDate(u.created_at)}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              লগইন:{" "}
                              {u.last_login
                                ? formatBengaliDate(u.last_login)
                                : "কখনো নয়"}
                            </p>
                          </td>

                          {/* Quick Actions */}
                          <td className="py-3 px-3 text-right print:hidden">
                            <div className="flex items-center justify-end gap-1">
                              {u.devices_count > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickResetDevices(u.id, u.email)
                                  }
                                  className="p-1.5 rounded-lg bg-[#edf7f5] text-[#0b836c] hover:bg-[#d2ede7] border border-[#a9ddd2] transition"
                                  title="১-ক্লিক ডিভাইস রিসেট"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {(u.active_sessions_count ?? 0) > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickForceLogout(u.id, u.email)
                                  }
                                  className="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition"
                                  title="ফোর্স লগআউট"
                                >
                                  <LogOut className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingUserId(u.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2.5 py-1.5 rounded-lg transition"
                              >
                                <span>Manage</span>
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

            {/* Footer & Pagination Bar */}
            <div className="p-3.5 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-bold text-slate-700">
                  {users.length} জন প্রদর্শিত (মোট ম্যাচিং: {counts.filtered})
                </span>
                <span className="text-[11px] text-slate-400">
                  ডেটাবেজ রেকর্ড: {counts.total}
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

          {/* Right Filter Sidebar (Desktop >= lg) */}
          <div className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 print:hidden">
            {filterControls}
          </div>
        </div>
      )}

      {/* TAB 2: LIVE REGISTERED DRM DEVICES */}
      {activeTab === "devices" && (
        <DevicesTab onFeedback={showFeedback} onRefreshParent={refreshAll} />
      )}

      {/* TAB 3: LIVE SYSTEM ROLES & DJANGO GROUPS */}
      {activeTab === "roles" && (
        <RolesGroupsTab roles={roles} groups={groups} onRefresh={refreshAll} />
      )}

      {/* TAB 4: LIVE STAFF PROFILES */}
      {activeTab === "staff" && (
        <StaffTab onManageUser={(uid) => setEditingUserId(uid)} />
      )}

      {/* TAB 5: LIVE SESSIONS, OTP LOGS & RESET AUDITS */}
      {activeTab === "security" && (
        <SecurityAuditTab
          onFeedback={showFeedback}
          onRefreshParent={refreshAll}
        />
      )}

      {/* MODAL: ADD USER */}
      <AddUserModal
        open={isAddUserOpen}
        roles={roles}
        groups={groups}
        onClose={() => setIsAddUserOpen(false)}
        onSuccess={(msg) => {
          setIsAddUserOpen(false);
          showFeedback(msg, "success");
          refreshAll();
        }}
      />

      {/* DRAWER: MANAGE USER (PROFILE, RBAC, DEVICES, SESSIONS, LIBRARY, AUDIT) */}
      <UserDetailDrawer
        userId={editingUserId}
        roles={roles}
        groups={groups}
        onClose={() => setEditingUserId(null)}
        onUpdated={(msg) => {
          showFeedback(msg, "success");
          refreshAll();
        }}
      />
    </div>
  );
}

export default function UsersSecurityDashboard() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-400">
          লোড হচ্ছে...
        </div>
      }
    >
      <UsersSecurityDashboardContent />
    </Suspense>
  );
}
