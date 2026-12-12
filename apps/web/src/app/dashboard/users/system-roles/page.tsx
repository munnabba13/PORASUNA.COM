"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  Check,
  ChevronRight,
  Shield,
  RefreshCw,
  X,
  AlertTriangle,
  CheckCircle2,
  Users,
  Edit2,
  Trash2,
  ExternalLink,
  Copy,
  FileSpreadsheet,
  Printer,
  Eye,
  Lock,
  Grid,
  LayoutGrid,
  SlidersHorizontal,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import {
  RoleOption,
  RoleCounts,
  CapabilityDef,
  getBackendOrigin,
  formatBengaliDate,
  toBengaliDigits,
} from "@/components/dashboard/users/types";
import { RoleDetailDrawer } from "@/components/dashboard/users/RoleDetailDrawer";

function getBadgeStyle(code: string) {
  switch (code) {
    case "SUPERADMIN":
    case "SUPER_ADMIN":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "ADMIN":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "SUPPORT":
    case "SUPPORT_AGENT":
    case "STAFF":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "CUSTOMER":
      return "bg-[#edf7f5] text-[#0b836c] border-[#bde6dc]";
    default:
      return "bg-purple-50 text-purple-700 border-purple-200";
  }
}

export default function SystemRolesPage() {
  const [activeTab, setActiveTab] = useState<"roles" | "matrix">("roles");
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [counts, setCounts] = useState<RoleCounts>({
    total: 0,
    filtered: 0,
    system_roles: 0,
    custom_roles: 0,
    unassigned_roles: 0,
    missing_descriptions: 0,
    total_assignments: 0,
    unique_assigned_users: 0,
  });
  const [capabilityCatalog, setCapabilityCatalog] = useState<CapabilityDef[]>([]);

  // Filters
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [systemFilter, setSystemFilter] = useState<"ALL" | "SYSTEM" | "CUSTOM" | "UNASSIGNED">("ALL");
  const [createdDateFilter, setCreatedDateFilter] = useState("all");
  const [ordering, setOrdering] = useState("id");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Drawer & Modals
  const [inspectRoleId, setInspectRoleId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleOption | null>(null);
  const [cloneTarget, setCloneTarget] = useState<RoleOption | null>(null);
  const [cloneId, setCloneId] = useState("");
  const [cloneName, setCloneName] = useState("");

  // Create / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingProtectedCore, setEditingProtectedCore] = useState(false);
  const [modalRoleId, setModalRoleId] = useState("");
  const [modalRoleName, setModalRoleName] = useState("");
  const [modalDescription, setModalDescription] = useState("");
  const [modalIsSystem, setModalIsSystem] = useState(false);
  const [modalCapabilities, setModalCapabilities] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [feedbackMsg, setFeedbackMsg] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const showFeedback = useCallback((text: string, type: "success" | "error") => {
    setFeedbackMsg({ text, type });
    setTimeout(() => {
      setFeedbackMsg((prev) => (prev?.text === text ? null : prev));
    }, 4800);
  }, []);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchQuery !== appliedSearch) {
        setAppliedSearch(searchQuery);
      }
    }, 320);
    return () => clearTimeout(t);
  }, [searchQuery, appliedSearch]);

  const fetchRoles = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (systemFilter === "SYSTEM") q.set("is_system_role", "true");
      if (systemFilter === "CUSTOM") q.set("is_system_role", "false");
      if (createdDateFilter !== "all") q.set("created_at_filter", createdDateFilter);
      q.set("ordering", ordering);

      const res: any = await apiClient.get(`/admin/roles?${q.toString()}`);
      if (res?.success && res.data) {
        let fetched: RoleOption[] = res.data.roles || [];
        if (systemFilter === "UNASSIGNED") {
          fetched = fetched.filter((r) => (r.users_count || 0) === 0);
        }
        setRoles(fetched);
        if (res.data.counts) setCounts(res.data.counts);
        if (res.data.capability_catalog) setCapabilityCatalog(res.data.capability_catalog);
      }
    } catch (err: any) {
      showFeedback(err?.message || "সিস্টেম রোল লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, systemFilter, createdDateFilter, ordering, showFeedback]);

  useEffect(() => {
    fetchRoles();
  }, [fetchRoles]);

  const handleOpenCreateModal = () => {
    setIsEditing(false);
    setEditingProtectedCore(false);
    setModalRoleId("");
    setModalRoleName("");
    setModalDescription("");
    setModalIsSystem(false);
    setModalCapabilities(["users.view_profiles", "reports.view_analytics"]);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (role: RoleOption) => {
    setIsEditing(true);
    setEditingProtectedCore(Boolean(role.is_protected_core));
    setModalRoleId(role.id);
    setModalRoleName(role.name);
    setModalDescription(role.description || "");
    setModalIsSystem(role.is_system_role);
    setModalCapabilities([...(role.capabilities || [])]);
    setIsModalOpen(true);
  };

  const handleRoleNameChange = (val: string) => {
    setModalRoleName(val);
    if (!isEditing && !modalRoleId.trim()) {
      const autoSlug = val
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 28);
      if (autoSlug) setModalRoleId(autoSlug);
    }
  };

  const toggleCapability = (capId: string) => {
    setModalCapabilities((prev) =>
      prev.includes(capId) ? prev.filter((c) => c !== capId) : [...prev, capId]
    );
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalRoleName.trim() || (!isEditing && !modalRoleId.trim())) {
      showFeedback("অনুগ্রহ করে রোলের কোড ও নাম লিখুন।", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEditing) {
        const res: any = await apiClient.patch(`/admin/roles/${modalRoleId}`, {
          name: modalRoleName.trim(),
          description: modalDescription.trim(),
          is_system_role: editingProtectedCore ? true : modalIsSystem,
          capabilities: modalCapabilities,
        });
        if (res?.success) {
          showFeedback(res.data?.message || "রোল সফলভাবে আপডেট হয়েছে।", "success");
          setIsModalOpen(false);
          fetchRoles();
        } else {
          showFeedback(res?.error?.message || "আপডেট ব্যর্থ হয়েছে।", "error");
        }
      } else {
        const res: any = await apiClient.post("/admin/roles", {
          id: modalRoleId.trim().toUpperCase(),
          name: modalRoleName.trim(),
          description: modalDescription.trim(),
          is_system_role: modalIsSystem,
          capabilities: modalCapabilities,
        });
        if (res?.success) {
          showFeedback(res.data?.message || "নতুন রোল সফলভাবে তৈরি হয়েছে।", "success");
          setIsModalOpen(false);
          fetchRoles();
        } else {
          showFeedback(res?.error?.message || "রোল তৈরি ব্যর্থ হয়েছে।", "error");
        }
      }
    } catch (err: any) {
      showFeedback(err?.message || "সার্ভার এরর হয়েছে।", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeleteRole = async () => {
    if (!deleteTarget) return;
    setIsSubmitting(true);
    try {
      const res: any = await apiClient.delete(`/admin/roles/${deleteTarget.id}`);
      if (res?.success) {
        showFeedback(res.data?.message || "রোল সফলভাবে মুছে ফেলা হয়েছে।", "success");
        setDeleteTarget(null);
        fetchRoles();
      } else {
        showFeedback(res?.error?.message || "মুছে ফেলা ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "সার্ভার এরর হয়েছে।", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneTarget || !cloneId.trim() || !cloneName.trim()) return;
    setIsSubmitting(true);
    try {
      const res: any = await apiClient.post(`/admin/roles/${cloneTarget.id}/clone`, {
        id: cloneId.trim().toUpperCase(),
        name: cloneName.trim(),
      });
      if (res?.success) {
        showFeedback(res.data?.message || "রোল ক্লোন সম্পন্ন হয়েছে।", "success");
        setCloneTarget(null);
        setCloneId("");
        setCloneName("");
        fetchRoles();
      } else {
        showFeedback(res?.error?.message || "রোল ক্লোন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "ক্লোন ব্যর্থ হয়েছে।", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    if (roles.length === 0) {
      showFeedback("এক্সপোর্ট করার জন্য কোনো রোল নেই।", "error");
      return;
    }
    const headers = [
      "Role ID",
      "রোলের নাম",
      "ধরন",
      "বরাদ্দকৃত ইউজার",
      "ক্যাপাবিলিটি সংখ্যা",
      "ক্যাপাবিলিটি স্কোপসমূহ",
      "বিবরণ",
    ];
    const rows = roles.map((r) => [
      r.id,
      r.name,
      r.is_system_role ? "Core System" : "Custom",
      r.users_count,
      r.capabilities?.length || 0,
      (r.capabilities || []).join(", ") || "-",
      r.description || "-",
    ]);
    exportToExcelCSV(
      `porasuna_system_roles_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showFeedback(`${roles.length} টি সিস্টেম রোলের তালিকা CSV ডাউনলোড হয়েছে।`, "success");
  };

  // Group capability catalog by module
  const catalogByModule = useMemo(() => {
    return capabilityCatalog.reduce<Record<string, CapabilityDef[]>>((acc, cap) => {
      if (!acc[cap.module]) acc[cap.module] = [];
      acc[cap.module].push(cap);
      return acc;
    }, {});
  }, [capabilityCatalog]);

  const activeFilterCount =
    (appliedSearch.trim() ? 1 : 0) +
    (systemFilter !== "ALL" ? 1 : 0) +
    (createdDateFilter !== "all" ? 1 : 0);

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
            <span className="text-[#0b836c]">সিস্টেম ভূমিকাসমূহ</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 flex items-center gap-2 leading-snug">
              <div className="p-2 rounded-xl bg-gradient-to-br from-[#0b836c] to-teal-700 text-white shadow-xs shrink-0">
                <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span>সিস্টেম ভূমিকাসমূহ (System Roles & Capabilities)</span>
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2]">
              Dynamic Capability Policy
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-1">
            প্ল্যাটফর্মের গ্রানুলার রোল ক্যাপাবিলিটি পলিসি, প্রিভিলেজ ম্যাট্রিক্স ও সরাসরি ইউজার রোল বরাদ্দ নিয়ন্ত্রণ।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0 print:hidden">
          <Link
            href="/dashboard/users/roles"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl hover:bg-indigo-100 transition"
          >
            <Users className="w-3.5 h-3.5" />
            <span>রোল বরাদ্দ</span>
          </Link>

          <button
            type="button"
            onClick={fetchRoles}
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
            onClick={handleOpenCreateModal}
            className="w-full sm:w-auto justify-center inline-flex items-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-bold text-white bg-[#0b836c] hover:bg-[#086c59] rounded-xl transition shadow-sm shadow-[#0b836c]/30"
          >
            <Plus className="w-4 h-4" />
            <span>+ নতুন রোল তৈরি করুন</span>
          </button>
        </div>
      </div>

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab("roles");
            setSystemFilter("ALL");
            setSearchQuery("");
            setCreatedDateFilter("all");
          }}
          className={`text-left bg-gradient-to-br from-[#0b836c] to-teal-700 p-4 rounded-2xl text-white shadow-sm hover:shadow-md transition relative overflow-hidden group ${
            activeTab === "roles" && activeFilterCount === 0
              ? "ring-2 ring-emerald-300 ring-offset-2"
              : ""
          }`}
        >
          <p className="text-[11px] font-semibold text-emerald-100 uppercase tracking-wider">
            মোট সিস্টেম রোল
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold mt-1">
            {toBengaliDigits(counts.total)} টি
          </p>
          <p className="text-[11px] text-emerald-100 mt-1">
            কোর {toBengaliDigits(counts.system_roles)} • কাস্টম {toBengaliDigits(counts.custom_roles)}
          </p>
          <Shield className="w-10 h-10 text-white/15 absolute right-3 bottom-3 group-hover:scale-110 transition" />
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("roles");
            setSystemFilter((prev) =>
              prev === "SYSTEM" ? "CUSTOM" : prev === "CUSTOM" ? "ALL" : "SYSTEM"
            );
          }}
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-indigo-300 transition relative overflow-hidden ${
            systemFilter === "SYSTEM" || systemFilter === "CUSTOM"
              ? "border-indigo-500 ring-2 ring-indigo-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            কোর বনাম কাস্টম রোল
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-indigo-600 mt-1">
            {toBengaliDigits(counts.system_roles)}{" "}
            <span className="text-sm font-bold text-slate-400">
              / {toBengaliDigits(counts.custom_roles)} কাস্টম
            </span>
          </p>
          <p className="text-[11px] text-indigo-700 font-semibold mt-1">ক্লিক করে ফিল্টার করুন</p>
          <Lock className="w-8 h-8 text-indigo-500/20 absolute right-3 bottom-3" />
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveTab((prev) => (prev === "matrix" ? "roles" : "matrix"))
          }
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-purple-300 transition relative overflow-hidden ${
            activeTab === "matrix"
              ? "border-purple-500 ring-2 ring-purple-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            মোট রোল বরাদ্দ ও ইউজার
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-purple-600 mt-1">
            {toBengaliDigits(counts.unique_assigned_users)} জন
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {toBengaliDigits(counts.total_assignments)} বরাদ্দ • ক্যাপাবিলিটি ম্যাট্রিক্স
          </p>
          <Users className="w-8 h-8 text-purple-500/20 absolute right-3 bottom-3" />
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("roles");
            setSystemFilter((prev) => (prev === "UNASSIGNED" ? "ALL" : "UNASSIGNED"));
          }}
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-amber-300 transition relative overflow-hidden ${
            systemFilter === "UNASSIGNED"
              ? "border-amber-500 ring-2 ring-amber-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            অব্যবহৃত ও বিবরণহীন
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-1">
            {toBengaliDigits(counts.unassigned_roles)}{" "}
            <span className="text-sm font-bold text-slate-400">
              • {toBengaliDigits(counts.missing_descriptions)} বিবরণহীন
            </span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">০ জন ইউজারযুক্ত রোল</p>
          <AlertTriangle className="w-8 h-8 text-amber-500/20 absolute right-3 bottom-3" />
        </button>
      </div>

      {/* View Switch Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200/90 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab("roles")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === "roles"
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>রোল কার্ডসমূহ ({toBengaliDigits(roles.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("matrix")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === "matrix"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>ক্যাপাবিলিটি তুলনা ম্যাট্রিক্স</span>
          </button>
        </div>
      </div>

      {activeTab === "roles" ? (
        <>
          {/* Search & Filter Bar */}
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 sm:max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="রোল কোড (ADMIN, SUPPORT), নাম বা বিবরণ দিয়ে খুঁজুন..."
                  className="w-full pl-9 pr-8 py-2 text-sm sm:text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                  className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#0b836c]" />
                  <span>ফিল্টার</span>
                </button>
                <span className="text-xs text-slate-500">
                  প্রদর্শিত: <strong className="text-slate-900">{toBengaliDigits(roles.length)}</strong> টি রোল
                </span>
              </div>
            </div>

            <div
              className={`${
                mobileFiltersOpen ? "flex" : "hidden md:flex"
              } flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs`}
            >
              <div className="flex flex-wrap gap-1.5">
                {[
                  { val: "ALL", label: "সব রোল" },
                  { val: "SYSTEM", label: "কোর সিস্টেম" },
                  { val: "CUSTOM", label: "কাস্টম রোল" },
                  { val: "UNASSIGNED", label: "অব্যবহৃত (০ জন)" },
                ].map((f) => (
                  <button
                    key={f.val}
                    type="button"
                    onClick={() => setSystemFilter(f.val as any)}
                    className={`px-3 py-1.5 rounded-lg font-bold transition ${
                      systemFilter === f.val
                        ? "bg-[#0b836c] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={createdDateFilter}
                  onChange={(e) => setCreatedDateFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-700"
                >
                  <option value="all">সময়: সব রেকর্ড</option>
                  <option value="today">আজকে</option>
                  <option value="7days">গত ৭ দিন</option>
                  <option value="this_month">এই মাস</option>
                  <option value="this_year">এই বছর</option>
                </select>

                <select
                  value={ordering}
                  onChange={(e) => setOrdering(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-700"
                >
                  <option value="id">সর্ট: রোল কোড (A-Z)</option>
                  <option value="name">সর্ট: নাম (A-Z)</option>
                  <option value="-users_count">সর্ট: বেশি ইউজার আগে</option>
                  <option value="-created_at">সর্ট: নতুন আগে</option>
                </select>
              </div>
            </div>
          </div>

          {/* Roles Grid */}
          {loading ? (
            <div className="p-12 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200/90">
              <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
              সিস্টেম ভূমিকা তালিকা লোড হচ্ছে...
            </div>
          ) : roles.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200/90">
              <Shield className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              কোনো সিস্টেম ভূমিকা পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {roles.map((role) => {
                const caps = role.capabilities || [];
                return (
                  <div
                    key={role.id}
                    className="bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md transition overflow-hidden flex flex-col justify-between"
                  >
                    <div
                      className={`h-1 w-full ${
                        role.is_system_role
                          ? "bg-gradient-to-r from-[#0b836c] to-indigo-500"
                          : "bg-gradient-to-r from-purple-500 to-pink-500"
                      }`}
                    />
                    <div className="p-4 sm:p-5 space-y-3.5 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="font-bold text-slate-900 text-base sm:text-lg truncate">
                              {role.name}
                            </h3>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span
                              className={`font-mono text-[11px] px-2.5 py-0.5 rounded-md border font-bold ${getBadgeStyle(
                                role.id
                              )}`}
                            >
                              {role.id}
                            </span>
                            {role.is_system_role && (
                              <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold inline-flex items-center gap-0.5">
                                <Lock className="w-2.5 h-2.5" /> কোর সিস্টেম
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[10px] text-slate-400 block uppercase font-bold">
                            বরাদ্দকৃত ইউজার
                          </span>
                          <span className="text-lg font-extrabold text-slate-900 block">
                            {toBengaliDigits(role.users_count)} জন
                          </span>
                        </div>
                      </div>

                      <p
                        className={`text-xs leading-relaxed ${
                          role.description
                            ? "text-slate-600"
                            : "text-amber-700 bg-amber-50/70 border border-amber-200/60 px-2.5 py-1.5 rounded-lg italic"
                        }`}
                      >
                        {role.description ||
                          "বিবরণ যুক্ত করা হয়নি — এডিট বাটন থেকে ভূমিকাটির দায়িত্ব লিখুন।"}
                      </p>

                      {role.sample_users && role.sample_users.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-slate-400">সদস্য:</span>
                          {role.sample_users.map((su) => (
                            <span
                              key={su.id}
                              className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold"
                            >
                              {su.name}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="pt-3 border-t border-slate-100 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-700">
                            অ্যাক্সেস ক্যাপাবিলিটি স্কোপ ({toBengaliDigits(caps.length)}টি):
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {caps.slice(0, 6).map((perm) => (
                            <div
                              key={perm}
                              className="flex items-center gap-1.5 text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-100 px-2.5 py-1 rounded-lg truncate"
                              title={perm}
                            >
                              <Check className="w-3 h-3 text-[#0b836c] shrink-0" />
                              <span className="truncate">{perm}</span>
                            </div>
                          ))}
                          {caps.length > 6 && (
                            <button
                              type="button"
                              onClick={() => setInspectRoleId(role.id)}
                              className="text-[11px] font-bold text-[#0b836c] bg-[#edf7f5] px-2.5 py-1 rounded-lg text-left"
                            >
                              + আরো {toBengaliDigits(caps.length - 6)}টি ক্যাপাবিলিটি দেখুন
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectRoleId(role.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-[11px] inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" /> সদস্য ও বিস্তারিত
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(role)}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-bold text-[11px] inline-flex items-center gap-1"
                        >
                          <Edit2 className="w-3 h-3" /> এডিট
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCloneTarget(role);
                            setCloneId(`${role.id}_V2`);
                            setCloneName(`${role.name} Copy`);
                          }}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                          title="রোল ক্লোন করুন"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {!role.is_system_role && !role.is_protected_core && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(role)}
                            className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-600"
                            title="রোল মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <Link
                        href={`/dashboard/users/roles?role=${role.id}`}
                        className="text-[11px] text-indigo-600 hover:underline font-bold"
                      >
                        বরাদ্দকৃত তালিকা →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* TAB 2: CAPABILITY COMPARISON MATRIX */
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="font-bold text-sm text-slate-900">
              সিস্টেম রোল বনাম ক্যাপাবিলিটি প্রিভিলেজ ম্যাট্রিক্স
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              সবগুলো রোলের অ্যাক্সেস তুলনা দেখুন; যেকোনো রোলের ঘরে ক্লিক করে সরাসরি এডিট করতে পারবেন।
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700">
                <tr>
                  <th className="py-3 px-4 sticky left-0 bg-slate-50 z-10 min-w-[210px]">
                    ক্যাপাবিলিটি ও মডিউল
                  </th>
                  {roles.map((r) => (
                    <th key={r.id} className="py-3 px-3 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(r)}
                        className="hover:text-[#0b836c]"
                      >
                        <span className="font-mono font-bold block">{r.id}</span>
                        <span className="text-[10px] text-slate-400 font-normal">
                          ({toBengaliDigits(r.users_count)} জন)
                        </span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {capabilityCatalog.map((cap) => (
                  <tr key={cap.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 sticky left-0 bg-white z-10 border-r border-slate-100">
                      <span className="font-bold text-slate-800 block">{cap.label}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {cap.id} • {cap.module}
                      </span>
                    </td>
                    {roles.map((r) => {
                      const has = (r.capabilities || []).includes(cap.id);
                      return (
                        <td key={r.id} className="py-2.5 px-3 text-center">
                          {has ? (
                            <span className="inline-flex w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 items-center justify-center">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Role Inspector & Direct User Assignment Drawer */}
      <RoleDetailDrawer
        roleId={inspectRoleId}
        onClose={() => setInspectRoleId(null)}
        onEditRole={(r) => handleOpenEditModal(r)}
        onCloneRole={(r) => {
          setCloneTarget(r);
          setCloneId(`${r.id}_V2`);
          setCloneName(`${r.name} Copy`);
        }}
        onDeleteRole={(r) => setDeleteTarget(r)}
        onUpdated={(msg) => {
          showFeedback(msg, "success");
          fetchRoles();
        }}
      />

      {/* Create / Edit Role Modal with Interactive Capabilities Picker */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-r from-[#edf7f5] to-white flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#0b836c]" />
                <span>
                  {isEditing ? `ভূমিকা সম্পাদনা (${modalRoleId})` : "নতুন সিস্টেম ভূমিকা তৈরি করুন"}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveRole}
              className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    ভূমিকার নাম (Role Name) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: কন্টেন্ট এডিটর (Content Editor)"
                    value={modalRoleName}
                    onChange={(e) => handleRoleNameChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    ভূমিকা কোড (Role ID) *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isEditing}
                    placeholder="যেমন: CONTENT_EDITOR"
                    value={modalRoleId}
                    onChange={(e) =>
                      setModalRoleId(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_")
                      )
                    }
                    className={`w-full px-3 py-2.5 rounded-xl border border-slate-200 font-mono font-bold text-xs ${
                      isEditing ? "bg-slate-100 text-slate-500 cursor-not-allowed" : "bg-white"
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  বিবরণ (Description)
                </label>
                <textarea
                  rows={2}
                  value={modalDescription}
                  onChange={(e) => setModalDescription(e.target.value)}
                  placeholder="এই ভূমিকার দায়িত্ব ও সীমাবদ্ধতা..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modalIsSystem}
                  disabled={editingProtectedCore}
                  onChange={(e) => setModalIsSystem(e.target.checked)}
                  className="w-4 h-4 accent-[#0b836c]"
                />
                <span className="font-bold text-slate-700">
                  কোর সিস্টেম রোল হিসেবে চিহ্নিত করুন
                  {editingProtectedCore && " (সুরক্ষিত)"}
                </span>
              </label>

              {/* Granular Capabilities Picker */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800">
                    ক্যাপাবিলিটি ও প্রিভিলেজ স্কোপস ({toBengaliDigits(modalCapabilities.length)}টি নির্বাচিত)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setModalCapabilities(
                        modalCapabilities.length === capabilityCatalog.length
                          ? []
                          : capabilityCatalog.map((c) => c.id)
                      )
                    }
                    className="text-[11px] font-bold text-[#0b836c] hover:underline"
                  >
                    {modalCapabilities.length === capabilityCatalog.length
                      ? "সব বাতিল"
                      : "সবগুলো নির্বাচন করুন"}
                  </button>
                </div>

                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {Object.entries(catalogByModule).map(([modName, caps]) => (
                    <div
                      key={modName}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        {modName}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {caps.map((cap) => {
                          const active = modalCapabilities.includes(cap.id);
                          return (
                            <label
                              key={cap.id}
                              className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition ${
                                active
                                  ? "bg-[#edf7f5] border-[#0b836c] text-slate-900"
                                  : "bg-white border-slate-200 text-slate-600"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={active}
                                onChange={() => toggleCapability(cap.id)}
                                className="w-3.5 h-3.5 accent-[#0b836c] mt-0.5 shrink-0"
                              />
                              <div className="min-w-0">
                                <span className="font-bold block truncate">{cap.label}</span>
                                <span className="text-[10px] font-mono text-slate-400 block truncate">
                                  {cap.id}
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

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
                  className="px-5 py-2.5 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSubmitting ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clone Role Modal */}
      {cloneTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Copy className="w-4 h-4 text-[#0b836c]" />
              <span>&apos;{cloneTarget.name}&apos;-এর রোল ক্লোন করুন</span>
            </h3>
            <p className="text-slate-500">
              মূল রোলের {toBengaliDigits((cloneTarget.capabilities || []).length)}টি ক্যাপাবিলিটি স্কোপ নতুন রোলে কপি হবে।
            </p>
            <form onSubmit={handleCloneSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={cloneId}
                onChange={(e) =>
                  setCloneId(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))
                }
                placeholder="নতুন রোল কোড (যেমন: SUPPORT_L2)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
              />
              <input
                type="text"
                required
                value={cloneName}
                onChange={(e) => setCloneName(e.target.value)}
                placeholder="নতুন রোলের নাম..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCloneTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-[#0b836c] text-white font-bold"
                >
                  {isSubmitting ? "ক্লোন হচ্ছে..." : "ক্লোন করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Safe Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  &apos;{deleteTarget.name}&apos; ({deleteTarget.id}) রোলটি মুছে ফেলতে চান?
                </h3>
                <p className="text-slate-500 mt-1">
                  বরাদ্দকৃত ব্যবহারকারী:{" "}
                  <strong>{toBengaliDigits(deleteTarget.users_count)} জন</strong>
                  {deleteTarget.created_at && ` • তৈরি: ${formatBengaliDate(deleteTarget.created_at)}`}
                </p>
                {deleteTarget.users_count > 0 && (
                  <p className="mt-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                    ⚠️ সতর্কতা: রোলটি মুছে ফেললে {toBengaliDigits(deleteTarget.users_count)} জন ব্যবহারকারীর রোল বরাদ্দ স্বয়ংক্রিয়ভাবে বাতিল হবে।
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmDeleteRole}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold"
              >
                {isSubmitting ? "মুছে ফেলা হচ্ছে..." : "নিশ্চিত মুছুন"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
