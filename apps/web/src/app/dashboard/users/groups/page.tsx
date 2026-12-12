"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Search,
  Plus,
  Users,
  KeyRound,
  CheckCircle2,
  Trash2,
  Edit2,
  ExternalLink,
  RefreshCw,
  X,
  ArrowRight,
  ArrowLeft,
  ChevronsRight,
  ChevronsLeft,
  ChevronRight,
  Check,
  Lock,
  Copy,
  FileSpreadsheet,
  Printer,
  Sparkles,
  Layers,
  Eye,
  AlertTriangle,
  SlidersHorizontal,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { exportToExcelCSV } from "@/lib/export-utils";
import {
  GroupOption,
  PermissionOption,
  GroupOverviewCounts,
  GroupAppModuleSummary,
  GroupPresetBlueprint,
  getBackendOrigin,
  toBengaliDigits,
} from "@/components/dashboard/users/types";
import { GroupDetailDrawer } from "@/components/dashboard/users/GroupDetailDrawer";

function getActionBadgeClass(action?: string) {
  if (action === "view") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (action === "add") return "bg-blue-50 text-blue-700 border-blue-200";
  if (action === "change") return "bg-amber-50 text-amber-800 border-amber-200";
  if (action === "delete") return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export default function GroupsPermissionsPage() {
  const [activeTab, setActiveTab] = useState<"groups" | "permissions" | "presets">("groups");
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [allPermissions, setAllPermissions] = useState<PermissionOption[]>([]);
  const [overviewCounts, setOverviewCounts] = useState<GroupOverviewCounts>({
    total_groups: 0,
    total_permissions: 0,
    unique_assigned_users: 0,
    total_memberships: 0,
    empty_groups: 0,
    app_count: 0,
  });
  const [appModules, setAppModules] = useState<GroupAppModuleSummary[]>([]);
  const [presets, setPresets] = useState<GroupPresetBlueprint[]>([]);

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [memberFilter, setMemberFilter] = useState<"all" | "with_members" | "empty">("all");
  const [sortBy, setSortBy] = useState<"name" | "perms_desc" | "users_desc">("name");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Permission Explorer filters
  const [permLibSearch, setPermLibSearch] = useState("");
  const [permLibApp, setPermLibApp] = useState("ALL");
  const [permLibAction, setPermLibAction] = useState("ALL");

  // Selection & Bulk Actions
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Inspector Drawer, Delete Modal & Clone Modal
  const [inspectGroupId, setInspectGroupId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GroupOption | null>(null);
  const [cloneTarget, setCloneTarget] = useState<GroupOption | null>(null);
  const [cloneName, setCloneName] = useState("");
  const [creatingPresetKey, setCreatingPresetKey] = useState<string | null>(null);

  // Create / Edit Group Dual-Column Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [groupName, setGroupName] = useState("");
  const [chosenPermissionIds, setChosenPermissionIds] = useState<number[]>([]);
  const [modalAppFilter, setModalAppFilter] = useState("ALL");
  const [modalActionFilter, setModalActionFilter] = useState("ALL");
  const [availableFilter, setAvailableFilter] = useState("");
  const [chosenFilter, setChosenFilter] = useState("");
  const [selectedAvailable, setSelectedAvailable] = useState<number[]>([]);
  const [selectedChosen, setSelectedChosen] = useState<number[]>([]);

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

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [groupsRes, permsRes, overviewRes]: any[] = await Promise.all([
        apiClient.get("/admin/groups"),
        apiClient.get("/admin/groups/permissions"),
        apiClient.get("/admin/groups/overview"),
      ]);

      if (groupsRes?.success && groupsRes.data) {
        setGroups(groupsRes.data);
      }
      if (permsRes?.success && permsRes.data) {
        setAllPermissions(permsRes.data);
      }
      if (overviewRes?.success && overviewRes.data) {
        if (overviewRes.data.counts) setOverviewCounts(overviewRes.data.counts);
        if (overviewRes.data.app_modules) setAppModules(overviewRes.data.app_modules);
        if (overviewRes.data.presets) setPresets(overviewRes.data.presets);
      }
    } catch (err: any) {
      showFeedback(err?.message || "দল ও পারমিশন লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, [showFeedback]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Open Modal Helpers
  const handleOpenCreateModal = (initialName = "", initialPermIds: number[] = []) => {
    setEditingGroupId(null);
    setGroupName(initialName);
    setChosenPermissionIds(initialPermIds);
    setModalAppFilter("ALL");
    setModalActionFilter("ALL");
    setSelectedAvailable([]);
    setSelectedChosen([]);
    setAvailableFilter("");
    setChosenFilter("");
    setShowModal(true);
  };

  const handleOpenEditModal = (group: GroupOption) => {
    setEditingGroupId(group.id);
    setGroupName(group.name);
    setChosenPermissionIds([...group.permission_ids]);
    setModalAppFilter("ALL");
    setModalActionFilter("ALL");
    setSelectedAvailable([]);
    setSelectedChosen([]);
    setAvailableFilter("");
    setChosenFilter("");
    setShowModal(true);
  };

  // Dual Picker Logic
  const availablePermissions = useMemo(() => {
    const chosenSet = new Set(chosenPermissionIds);
    return allPermissions.filter((p) => !chosenSet.has(p.id));
  }, [allPermissions, chosenPermissionIds]);

  const filteredAvailable = useMemo(() => {
    const term = availableFilter.trim().toLowerCase();
    return availablePermissions.filter((p) => {
      if (modalAppFilter !== "ALL" && p.app_label !== modalAppFilter) return false;
      if (modalActionFilter !== "ALL" && p.action !== modalActionFilter) return false;
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        p.codename.toLowerCase().includes(term) ||
        p.app_label.toLowerCase().includes(term)
      );
    });
  }, [availablePermissions, availableFilter, modalAppFilter, modalActionFilter]);

  const chosenPermissions = useMemo(() => {
    const chosenSet = new Set(chosenPermissionIds);
    return allPermissions.filter((p) => chosenSet.has(p.id));
  }, [allPermissions, chosenPermissionIds]);

  const filteredChosen = useMemo(() => {
    const term = chosenFilter.trim().toLowerCase();
    if (!term) return chosenPermissions;
    return chosenPermissions.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.codename.toLowerCase().includes(term) ||
        p.app_label.toLowerCase().includes(term)
    );
  }, [chosenPermissions, chosenFilter]);

  // Mobile-friendly multi-select (tap toggles item cleanly without needing Ctrl/Cmd!)
  const toggleAvailableSelect = (id: number) => {
    setSelectedAvailable((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleChosenSelect = (id: number) => {
    setSelectedChosen((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const quickAddOne = (id: number) => {
    setChosenPermissionIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setSelectedAvailable((prev) => prev.filter((x) => x !== id));
  };

  const quickRemoveOne = (id: number) => {
    setChosenPermissionIds((prev) => prev.filter((x) => x !== id));
    setSelectedChosen((prev) => prev.filter((x) => x !== id));
  };

  const handleChooseSelected = () => {
    if (selectedAvailable.length === 0) return;
    setChosenPermissionIds((prev) => Array.from(new Set([...prev, ...selectedAvailable])));
    setSelectedAvailable([]);
  };

  const handleRemoveSelected = () => {
    if (selectedChosen.length === 0) return;
    const toRemoveSet = new Set(selectedChosen);
    setChosenPermissionIds((prev) => prev.filter((id) => !toRemoveSet.has(id)));
    setSelectedChosen([]);
  };

  const handleChooseAll = () => {
    const ids = filteredAvailable.map((p) => p.id);
    setChosenPermissionIds((prev) => Array.from(new Set([...prev, ...ids])));
    setSelectedAvailable([]);
  };

  const handleRemoveAll = () => {
    const toRemoveSet = new Set(filteredChosen.map((p) => p.id));
    setChosenPermissionIds((prev) => prev.filter((id) => !toRemoveSet.has(id)));
    setSelectedChosen([]);
  };

  // Save Group (Create or Update)
  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      showFeedback("অনুগ্রহ করে দলের নাম প্রদান করুন।", "error");
      return;
    }

    setActionLoading(true);
    try {
      if (editingGroupId) {
        const res: any = await apiClient.patch(`/admin/groups/${editingGroupId}`, {
          name: groupName.trim(),
          permission_ids: chosenPermissionIds,
        });
        if (res?.success) {
          showFeedback(res.data?.message || "দলটি সফলভাবে আপডেট হয়েছে।", "success");
          setShowModal(false);
          await loadData();
        } else {
          showFeedback(res?.error?.message || "আপডেট ব্যর্থ হয়েছে।", "error");
        }
      } else {
        const res: any = await apiClient.post("/admin/groups", {
          name: groupName.trim(),
          permission_ids: chosenPermissionIds,
        });
        if (res?.success) {
          showFeedback(res.data?.message || "নতুন দল সফলভাবে তৈরি হয়েছে।", "success");
          setShowModal(false);
          await loadData();
        } else {
          showFeedback(res?.error?.message || "দল তৈরি ব্যর্থ হয়েছে।", "error");
        }
      }
    } catch (err: any) {
      showFeedback(err?.message || "সার্ভার এরর হয়েছে।", "error");
    } finally {
      setActionLoading(false);
    }
  };

  // Clone Group
  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneTarget || !cloneName.trim()) return;
    setActionLoading(true);
    try {
      const res: any = await apiClient.post(`/admin/groups/${cloneTarget.id}/clone`, {
        name: cloneName.trim(),
      });
      if (res?.success) {
        showFeedback(res.data?.message || "দলটি সফলভাবে ক্লোন হয়েছে।", "success");
        setCloneTarget(null);
        setCloneName("");
        await loadData();
      } else {
        showFeedback(res?.error?.message || "ক্লোন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "ক্লোন ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(false);
    }
  };

  // Safe Delete Group
  const handleConfirmDeleteGroup = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      const res: any = await apiClient.delete(`/admin/groups/${deleteTarget.id}`);
      if (res?.success) {
        showFeedback(res.data?.message || "দলটি মুছে ফেলা হয়েছে।", "success");
        setSelectedGroupIds((prev) => prev.filter((id) => id !== deleteTarget.id));
        setDeleteTarget(null);
        await loadData();
      } else {
        showFeedback(res?.error?.message || "মুছে ফেলা ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "মুছে ফেলা ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(false);
    }
  };

  // Bulk Delete
  const handleConfirmBulkDelete = async () => {
    if (selectedGroupIds.length === 0) return;
    setActionLoading(true);
    try {
      const res: any = await apiClient.post("/admin/groups/bulk-delete", {
        group_ids: selectedGroupIds,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "নির্বাচিত দলগুলো মুছে ফেলা হয়েছে।", "success");
        setSelectedGroupIds([]);
        setBulkConfirmOpen(false);
        await loadData();
      } else {
        showFeedback(res?.error?.message || "বাল্ক ডিলিট ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "বাল্ক ডিলিট ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(false);
    }
  };

  // Create Preset Group in 1 Click
  const handleCreatePreset = async (bp: GroupPresetBlueprint) => {
    setCreatingPresetKey(bp.key);
    try {
      const res: any = await apiClient.post("/admin/groups", {
        name: bp.name,
        permission_ids: bp.permission_ids,
      });
      if (res?.success) {
        showFeedback(res.data?.message || `'${bp.name}' দল তৈরি হয়েছে!`, "success");
        await loadData();
        setActiveTab("groups");
      } else {
        showFeedback(res?.error?.message || "প্রিসেট দল তৈরি ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "প্রিসেট তৈরি ব্যর্থ হয়েছে।", "error");
    } finally {
      setCreatingPresetKey(null);
    }
  };

  // Filtered & Sorted Groups
  const filteredGroups = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    const list = groups.filter((g) => {
      if (memberFilter === "with_members" && g.user_count === 0) return false;
      if (memberFilter === "empty" && g.user_count > 0 && g.permission_count > 0) return false;
      if (!term) return true;
      return (
        g.name.toLowerCase().includes(term) ||
        g.permissions.some(
          (p) =>
            p.name.toLowerCase().includes(term) ||
            p.codename.toLowerCase().includes(term) ||
            p.app_label.toLowerCase().includes(term)
        )
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "perms_desc") return b.permission_count - a.permission_count || a.name.localeCompare(b.name);
      if (sortBy === "users_desc") return b.user_count - a.user_count || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });
  }, [groups, searchQuery, memberFilter, sortBy]);

  // Filtered Permissions for Library Explorer
  const filteredLibPermissions = useMemo(() => {
    const term = permLibSearch.trim().toLowerCase();
    return allPermissions.filter((p) => {
      if (permLibApp !== "ALL" && p.app_label !== permLibApp) return false;
      if (permLibAction !== "ALL" && p.action !== permLibAction) return false;
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        p.codename.toLowerCase().includes(term) ||
        p.model.toLowerCase().includes(term) ||
        p.app_label.toLowerCase().includes(term)
      );
    });
  }, [allPermissions, permLibSearch, permLibApp, permLibAction]);

  const handleExportCsv = () => {
    if (groups.length === 0) {
      showFeedback("এক্সপোর্ট করার জন্য কোনো দল নেই।", "error");
      return;
    }
    const headers = [
      "Group ID",
      "দলের নাম",
      "সদস্য সংখ্যা",
      "পারমিশন সংখ্যা",
      "মডিউলসমূহ",
      "পারমিশন কোডসমূহ",
    ];
    const rows = filteredGroups.map((g) => [
      g.id,
      g.name,
      g.user_count,
      g.permission_count,
      (g.app_breakdown || []).map((a) => `${a.app_label}(${a.count})`).join(", ") || "-",
      g.permissions.map((p) => p.codename).join(", ") || "-",
    ]);
    exportToExcelCSV(
      `porasuna_groups_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showFeedback(`${filteredGroups.length} টি দলের তথ্য CSV ডাউনলোড হয়েছে।`, "success");
  };

  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) + (memberFilter !== "all" ? 1 : 0);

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
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0b836c] via-indigo-500 to-purple-600" />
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
            <span className="text-indigo-600">দল ও পারমিশনসমূহ</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 flex items-center gap-2 leading-snug">
              <div className="p-2 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-700 text-white shadow-xs shrink-0">
                <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span>দল ও পারমিশন সমূহ (Groups & Permissions)</span>
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              RBAC Parity Engine
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-1">
            ব্যবহারকারীদের দলভিত্তিক অনুমোদন, সদস্য ব্যবস্থাপনা ও {toBengaliDigits(overviewCounts.total_permissions || allPermissions.length)}টি মডিউল পারমিশন নিয়ন্ত্রণ।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0 print:hidden">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
            title="রিফ্রেশ"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-indigo-600" : ""}`} />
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
            onClick={() => handleOpenCreateModal()}
            className="w-full sm:w-auto justify-center px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ দল যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* Empty-State Blueprint Prompt */}
      {!loading && groups.length === 0 && presets.length > 0 && (
        <div className="bg-gradient-to-r from-indigo-50 via-purple-50 to-emerald-50 border border-indigo-200 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-xs sm:text-sm text-indigo-950">
                ⚡ রেডিমেড RBAC দল টেমপ্লেট দিয়ে দ্রুত শুরু করুন!
              </h3>
              <p className="text-[11px] sm:text-xs text-indigo-800 mt-0.5">
                আপনার {toBengaliDigits(allPermissions.length)}টি পারমিশন থেকে সাপোর্ট, ই-বুক এডিটর, ফাইন্যান্স এবং অডিটর দল ১ ক্লিকেই তৈরি করা যাবে।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("presets")}
            className="px-3.5 py-2 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white font-bold text-xs shrink-0 cursor-pointer"
          >
            ব্লুপ্রিন্ট দেখুন ({toBengaliDigits(presets.length)}টি) →
          </button>
        </div>
      )}

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab("groups");
            setMemberFilter("all");
            setSearchQuery("");
          }}
          className={`text-left bg-gradient-to-br from-indigo-600 to-purple-700 p-4 rounded-2xl text-white shadow-sm hover:shadow-md transition relative overflow-hidden group ${
            activeTab === "groups" && activeFilterCount === 0
              ? "ring-2 ring-indigo-300 ring-offset-2"
              : ""
          }`}
        >
          <p className="text-[11px] font-semibold text-indigo-100 uppercase tracking-wider">
            মোট দল সংখ্যা
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold mt-1">
            {toBengaliDigits(overviewCounts.total_groups)} টি
          </p>
          <p className="text-[11px] text-indigo-100 mt-1">Django Auth Groups</p>
          <Users className="w-10 h-10 text-white/15 absolute right-3 bottom-3 group-hover:scale-110 transition" />
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveTab((prev) => (prev === "permissions" ? "groups" : "permissions"))
          }
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-emerald-300 transition relative overflow-hidden ${
            activeTab === "permissions"
              ? "border-emerald-500 ring-2 ring-emerald-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            সিস্টেম পারমিশন লাইব্রেরি
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-600 mt-1">
            {toBengaliDigits(overviewCounts.total_permissions || allPermissions.length)} টি
          </p>
          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
            {toBengaliDigits(overviewCounts.app_count || appModules.length)}টি মডিউল ব্রাউজ করুন
          </p>
          <KeyRound className="w-8 h-8 text-emerald-500/20 absolute right-3 bottom-3" />
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("groups");
            setMemberFilter((prev) => (prev === "with_members" ? "all" : "with_members"));
          }}
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-purple-300 transition relative overflow-hidden ${
            memberFilter === "with_members"
              ? "border-purple-500 ring-2 ring-purple-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            ইউনিক দলভুক্ত সদস্য
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-purple-600 mt-1">
            {toBengaliDigits(overviewCounts.unique_assigned_users)} জন
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            মোট {toBengaliDigits(overviewCounts.total_memberships)} টি মেম্বারশিপ
          </p>
          <Lock className="w-8 h-8 text-purple-500/20 absolute right-3 bottom-3" />
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveTab((prev) => (prev === "presets" ? "groups" : "presets"))
          }
          className={`text-left bg-white p-4 rounded-2xl border shadow-xs hover:border-amber-300 transition relative overflow-hidden ${
            activeTab === "presets"
              ? "border-amber-500 ring-2 ring-amber-100"
              : "border-slate-200/90"
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            খালি দল ও ব্লুপ্রিন্ট
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-1">
            {toBengaliDigits(overviewCounts.empty_groups)} টি
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {toBengaliDigits(presets.length)}টি দ্রুত রোল টেমপ্লেট
          </p>
          <Sparkles className="w-8 h-8 text-amber-500/20 absolute right-3 bottom-3" />
        </button>
      </div>

      {/* View Mode Tabs & Bulk Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200/90 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab("groups")}
            className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === "groups"
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>দলসমূহ ({toBengaliDigits(groups.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("permissions")}
            className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === "permissions"
                ? "bg-[#0b836c] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>পারমিশন লাইব্রেরি ({toBengaliDigits(allPermissions.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("presets")}
            className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === "presets"
                ? "bg-purple-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>ব্লুপ্রিন্ট ({toBengaliDigits(presets.length)})</span>
          </button>
        </div>

        {selectedGroupIds.length > 0 && activeTab === "groups" && (
          <div className="hidden md:flex items-center gap-2 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl text-xs">
            <span className="font-bold text-rose-800">
              {toBengaliDigits(selectedGroupIds.length)} টি দল নির্বাচিত
            </span>
            <button
              type="button"
              onClick={() => setBulkConfirmOpen(true)}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" /> একসাথে মুছুন
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: GROUPS DIRECTORY */}
      {activeTab === "groups" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="p-3.5 sm:p-4 border-b border-slate-100 space-y-3 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 sm:max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="দলের নাম, পারমিশন বা মডিউল (ebooks, commerce...) খুঁজুন..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-sm sm:text-xs border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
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
                  <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                  <span>ফিল্টার</span>
                </button>
                <span className="text-xs text-slate-500">
                  মোট ফলাফল: <strong className="text-slate-900">{toBengaliDigits(filteredGroups.length)}</strong> টি দল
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
                  { val: "all", label: "সকল দল" },
                  { val: "with_members", label: "সদস্যযুক্ত" },
                  { val: "empty", label: "খালি দল" },
                ].map((f) => (
                  <button
                    key={f.val}
                    type="button"
                    onClick={() => setMemberFilter(f.val as any)}
                    className={`px-3 py-1.5 rounded-lg font-bold transition ${
                      memberFilter === f.val
                        ? "bg-[#0b836c] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-700"
              >
                <option value="name">সর্ট: নাম (A-Z)</option>
                <option value="perms_desc">সর্ট: বেশি পারমিশন</option>
                <option value="users_desc">সর্ট: বেশি সদস্য</option>
              </select>
            </div>
          </div>

          {/* Mobile Cards (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {loading ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
                তথ্য লোড হচ্ছে...
              </div>
            ) : filteredGroups.length === 0 ? (
              <div className="py-12 text-center text-slate-400 px-4 space-y-2">
                <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-600">কোনো দল পাওয়া যায়নি</p>
                <button
                  type="button"
                  onClick={() => handleOpenCreateModal()}
                  className="px-3.5 py-2 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold cursor-pointer"
                >
                  + নতুন দল তৈরি করুন
                </button>
              </div>
            ) : (
              filteredGroups.map((group) => {
                const isSel = selectedGroupIds.includes(group.id);
                return (
                  <div key={group.id} className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSel}
                          onChange={() =>
                            setSelectedGroupIds((prev) =>
                              prev.includes(group.id)
                                ? prev.filter((id) => id !== group.id)
                                : [...prev, group.id]
                            )
                          }
                          className="w-4 h-4 accent-indigo-600 shrink-0"
                        />
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                          {group.name.slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{group.name}</p>
                          <p className="text-[11px] text-slate-400">Group #{group.id}</p>
                        </div>
                      </label>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setInspectGroupId(group.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#edf7f5] text-[#0b836c] border border-[#bde6dc] font-bold text-[11px]"
                        >
                          সদস্য ও বিস্তারিত
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-purple-50 text-purple-700 font-bold rounded-full text-[11px]">
                        <Users className="w-3 h-3" /> {toBengaliDigits(group.user_count)} জন
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-50 text-emerald-700 font-bold rounded-full text-[11px]">
                        <KeyRound className="w-3 h-3" /> {toBengaliDigits(group.permission_count)} টি পারমিশন
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {group.permissions.slice(0, 3).map((p) => (
                        <span
                          key={p.id}
                          className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-mono border border-slate-200"
                        >
                          {p.codename}
                        </span>
                      ))}
                      {group.permissions.length > 3 && (
                        <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded text-[10px] font-bold">
                          +{toBengaliDigits(group.permissions.length - 3)} আরো
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(group)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold text-[11px] flex items-center gap-1"
                      >
                        <Edit2 className="w-3 h-3" /> এডিট
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCloneTarget(group);
                          setCloneName(`${group.name} Copy`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px] flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> ক্লোন
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(group)}
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table */}
          <div className="overflow-x-auto hidden md:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-600 uppercase tracking-wider font-bold text-[11px]">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        filteredGroups.length > 0 &&
                        selectedGroupIds.length === filteredGroups.length
                      }
                      onChange={(e) =>
                        setSelectedGroupIds(
                          e.target.checked ? filteredGroups.map((g) => g.id) : []
                        )
                      }
                      className="w-4 h-4 accent-indigo-600"
                    />
                  </th>
                  <th className="py-3 px-4">দলের নাম (Group Name)</th>
                  <th className="py-3 px-4">সদস্য সংখ্যা</th>
                  <th className="py-3 px-4">পারমিশন ও মডিউল</th>
                  <th className="py-3 px-4 text-right print:hidden">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
                      তথ্য লোড হচ্ছে...
                    </td>
                  </tr>
                ) : filteredGroups.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-16 text-center text-slate-400">
                      <ShieldCheck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                      <p className="text-sm font-semibold text-slate-600">কোনো দল পাওয়া যায়নি</p>
                      <p className="text-xs text-slate-400 mt-1">
                        উপরে &quot;+ দল যোগ করুন&quot; বা &quot;ব্লুপ্রিন্ট&quot; ট্যাব থেকে দ্রুত দল তৈরি করুন।
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredGroups.map((group) => (
                    <tr key={group.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={selectedGroupIds.includes(group.id)}
                          onChange={() =>
                            setSelectedGroupIds((prev) =>
                              prev.includes(group.id)
                                ? prev.filter((id) => id !== group.id)
                                : [...prev, group.id]
                            )
                          }
                          className="w-4 h-4 accent-indigo-600"
                        />
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                            {group.name.slice(0, 2)}
                          </div>
                          <div>
                            <div className="font-bold">{group.name}</div>
                            <div className="text-[11px] text-slate-400 font-normal">
                              Group #{group.id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => setInspectGroupId(group.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold rounded-full text-[11px] transition"
                        >
                          <Users className="w-3 h-3" />
                          {toBengaliDigits(group.user_count)} জন সদস্য
                        </button>
                      </td>
                      <td className="py-3.5 px-4 max-w-md space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 font-bold rounded-full text-[10px]">
                            <KeyRound className="w-3 h-3" />
                            {toBengaliDigits(group.permission_count)} টি
                          </span>
                          {(group.app_breakdown || []).slice(0, 3).map((ab) => (
                            <span
                              key={ab.app_label}
                              className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold"
                            >
                              {ab.app_label} ({toBengaliDigits(ab.count)})
                            </span>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {group.permissions.slice(0, 3).map((p) => (
                            <span
                              key={p.id}
                              className="px-1.5 py-0.5 bg-white text-slate-600 rounded text-[10px] font-mono border border-slate-200"
                              title={p.name}
                            >
                              {p.codename}
                            </span>
                          ))}
                          {group.permissions.length > 3 && (
                            <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded text-[10px] font-bold">
                              +{toBengaliDigits(group.permissions.length - 3)} আরো
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectGroupId(group.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#edf7f5] hover:bg-[#d8f0ea] text-[#0b836c] border border-[#bde6dc] font-bold text-[11px] inline-flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" /> সদস্য ও বিস্তারিত
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(group)}
                            className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg border border-indigo-200"
                            title="সম্পাদনা করুন"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCloneTarget(group);
                              setCloneName(`${group.name} Copy`);
                            }}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200"
                            title="ক্লোন করুন"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(group)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PERMISSION LIBRARY & MODULE EXPLORER */}
      {activeTab === "permissions" && (
        <div className="space-y-4">
          {/* App Module Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {appModules.map((mod) => {
              const active = permLibApp === mod.app_label;
              return (
                <button
                  key={mod.app_label}
                  type="button"
                  onClick={() =>
                    setPermLibApp((prev) =>
                      prev === mod.app_label ? "ALL" : mod.app_label
                    )
                  }
                  className={`text-left p-3.5 rounded-2xl border transition ${
                    active
                      ? "bg-[#0b836c] text-white border-[#0b836c] shadow-sm"
                      : "bg-white border-slate-200/90 hover:border-[#0b836c]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[10px] font-mono font-bold uppercase ${
                        active ? "text-emerald-100" : "text-[#0b836c]"
                      }`}
                    >
                      {mod.app_label}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {toBengaliDigits(mod.perm_count)}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] font-semibold mt-1 line-clamp-2 ${
                      active ? "text-white" : "text-slate-700"
                    }`}
                  >
                    {mod.label_bn}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={permLibSearch}
                  onChange={(e) => setPermLibSearch(e.target.value)}
                  placeholder="পারমিশনের নাম, codename (view_ebook) বা মডেল খুঁজুন..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50/50"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { val: "ALL", label: "সব ধরন" },
                  { val: "view", label: "View" },
                  { val: "add", label: "Add" },
                  { val: "change", label: "Change" },
                  { val: "delete", label: "Delete" },
                ].map((a) => (
                  <button
                    key={a.val}
                    type="button"
                    onClick={() => setPermLibAction(a.val)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold ${
                      permLibAction === a.val
                        ? "bg-[#0b836c] text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
                {permLibApp !== "ALL" && (
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenCreateModal(
                        `${permLibApp.toUpperCase()} Managers`,
                        filteredLibPermissions.map((p) => p.id)
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#075e59] text-white font-bold cursor-pointer"
                  >
                    + ফিল্টারকৃত ({toBengaliDigits(filteredLibPermissions.length)}) দিয়ে দল
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
              {filteredLibPermissions.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/40 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getActionBadgeClass(
                        p.action
                      )}`}
                    >
                      {p.action || "perm"}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {p.app_label}.{p.model}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900">{p.name}</p>
                  <p className="text-[11px] font-mono text-indigo-700">{p.codename}</p>
                  <p className="text-[10px] text-slate-500">
                    ব্যবহৃত দল: <strong>{toBengaliDigits(p.group_count ?? 0)} টি</strong>
                    {p.group_names && p.group_names.length > 0
                      ? ` (${p.group_names.slice(0, 2).join(", ")})`
                      : ""}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ONE-CLICK RBAC BLUEPRINTS */}
      {activeTab === "presets" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {presets.map((bp) => (
            <div
              key={bp.key}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                    {toBengaliDigits(bp.permission_count)} টি পারমিশন
                  </span>
                  {bp.already_exists && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                      ✓ তৈরি আছে
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{bp.title_bn}</h3>
                <p className="text-[11px] font-mono text-indigo-600">{bp.name}</p>
                <p className="text-xs text-slate-500 leading-relaxed">{bp.description}</p>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                {bp.already_exists && bp.existing_group_id ? (
                  <button
                    type="button"
                    onClick={() => setInspectGroupId(bp.existing_group_id!)}
                    className="w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs"
                  >
                    বিদ্যমান দল ও সদস্য দেখুন →
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={creatingPresetKey === bp.key}
                      onClick={() => handleCreatePreset(bp)}
                      className="flex-1 py-2 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
                    >
                      {creatingPresetKey === bp.key ? "তৈরি হচ্ছে..." : "১-ক্লিকে তৈরি করুন"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenCreateModal(bp.name, bp.permission_ids)}
                      className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs"
                    >
                      কাস্টমাইজ
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Mobile Floating Sticky Bulk Action Bar */}
      {selectedGroupIds.length > 0 && activeTab === "groups" && (
        <div className="md:hidden fixed bottom-3 left-3 right-3 z-40 bg-slate-900 text-white rounded-2xl p-3 shadow-2xl border border-slate-700 flex items-center justify-between gap-2 print:hidden">
          <span className="text-xs font-bold">
            {toBengaliDigits(selectedGroupIds.length)} টি দল নির্বাচিত
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedGroupIds([])}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-xs font-semibold"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={() => setBulkConfirmOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> মুছুন
            </button>
          </div>
        </div>
      )}

      {/* Group Inspector & Members Drawer */}
      <GroupDetailDrawer
        groupId={inspectGroupId}
        onClose={() => setInspectGroupId(null)}
        onEditGroup={(g) => handleOpenEditModal(g)}
        onCloneGroup={(g) => {
          setCloneTarget(g);
          setCloneName(`${g.name} Copy`);
        }}
        onDeleteGroup={(g) => setDeleteTarget(g)}
        onUpdated={(msg) => {
          showFeedback(msg, "success");
          loadData();
        }}
      />

      {/* Mobile-First Add / Edit Group Dual-Column Permission Picker Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-4xl rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90vh]">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-5 h-5 text-indigo-400 shrink-0" />
                <h2 className="text-sm sm:text-base font-bold truncate">
                  {editingGroupId ? "দল সম্পাদনা করুন (Change Group)" : "নতুন দল তৈরি করুন (Add Group)"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-white transition p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveGroup}
              className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  দলের নাম (Group Name) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: Support Executives, E-Book Editors"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-indigo-600"
                />
              </div>

              {/* Module & Action Quick Filter Row (Mobile & Desktop) */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-700">
                    অনুমোদন বাছাই (ট্যাপ করে একাধিক নির্বাচন অথবা + / − বাটনে দ্রুত যোগ করুন)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={modalAppFilter}
                    onChange={(e) => setModalAppFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                  >
                    <option value="ALL">সব মডিউল ({toBengaliDigits(allPermissions.length)})</option>
                    {appModules.map((m) => (
                      <option key={m.app_label} value={m.app_label}>
                        {m.app_label} — {m.label_bn} ({m.perm_count})
                      </option>
                    ))}
                  </select>

                  <div className="flex flex-wrap gap-1">
                    {["ALL", "view", "add", "change", "delete"].map((act) => (
                      <button
                        key={act}
                        type="button"
                        onClick={() => setModalActionFilter(act)}
                        className={`px-2.5 py-1 rounded-lg font-bold ${
                          modalActionFilter === act
                            ? "bg-[#0b836c] text-white"
                            : "bg-white border border-slate-200 text-slate-600"
                        }`}
                      >
                        {act === "ALL" ? "সব" : act}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dual Column Picker */}
              <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
                {/* Left Column: Available */}
                <div className="md:col-span-5 border border-slate-200 rounded-xl overflow-hidden flex flex-col h-72 sm:h-80 bg-slate-50/40">
                  <div className="p-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-bold text-slate-700 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                      বিদ্যমান ({toBengaliDigits(filteredAvailable.length)})
                    </span>
                    {selectedAvailable.length > 0 && (
                      <span className="text-[10px] font-bold text-indigo-600">
                        {toBengaliDigits(selectedAvailable.length)} নির্বাচিত
                      </span>
                    )}
                  </div>
                  <div className="p-2 border-b border-slate-200 bg-white">
                    <input
                      type="text"
                      placeholder="ফিল্টার..."
                      value={availableFilter}
                      onChange={(e) => setAvailableFilter(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="flex-1 overflow-y-auto p-1 bg-white">
                    {filteredAvailable.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 italic">
                        কোনো অনুমোদন নেই
                      </div>
                    ) : (
                      filteredAvailable.map((p) => {
                        const isSel = selectedAvailable.includes(p.id);
                        return (
                          <div
                            key={p.id}
                            onDoubleClick={() => quickAddOne(p.id)}
                            className={`px-2 py-1.5 my-0.5 rounded-lg flex items-center justify-between gap-1.5 transition ${
                              isSel ? "bg-indigo-50 border border-indigo-300" : "hover:bg-slate-50"
                            }`}
                          >
                            <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isSel}
                                onChange={() => toggleAvailableSelect(p.id)}
                                className="w-3.5 h-3.5 accent-indigo-600 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">{p.name}</p>
                                <p className="text-[10px] font-mono text-slate-400 truncate">
                                  {p.app_label}.{p.codename}
                                </p>
                              </div>
                            </label>
                            <button
                              type="button"
                              onClick={() => quickAddOne(p.id)}
                              className="px-2 py-1 rounded bg-indigo-100 hover:bg-indigo-600 text-indigo-700 hover:text-white font-bold text-xs shrink-0"
                              title="দ্রুত যোগ করুন"
                            >
                              +
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className="p-2 border-t border-slate-200 bg-slate-50 flex justify-center">
                    <button
                      type="button"
                      onClick={handleChooseAll}
                      disabled={filteredAvailable.length === 0}
                      className="text-indigo-600 font-bold flex items-center gap-1 disabled:opacity-40"
                    >
                      <span>সবগুলো যোগ করুন</span>
                      <ChevronsRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Middle Transfer Controls */}
                <div className="md:col-span-1 flex md:flex-col items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleChooseSelected}
                    disabled={selectedAvailable.length === 0}
                    className="px-3 py-2 md:p-2.5 bg-[#0b836c] hover:bg-[#075e59] text-white rounded-xl font-bold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4 hidden md:block" />
                    <span className="md:hidden">যোগ করুন ({selectedAvailable.length}) ↓</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveSelected}
                    disabled={selectedChosen.length === 0}
                    className="px-3 py-2 md:p-2.5 bg-slate-700 text-white rounded-xl font-bold disabled:opacity-40 flex items-center gap-1"
                  >
                    <ArrowLeft className="w-4 h-4 hidden md:block" />
                    <span className="md:hidden">সরান ({selectedChosen.length}) ↑</span>
                  </button>
                </div>

                {/* Right Column: Chosen */}
                <div className="md:col-span-5 border border-indigo-200 rounded-xl overflow-hidden flex flex-col h-72 sm:h-80 bg-indigo-50/20">
                  <div className="p-2.5 bg-indigo-100/70 border-b border-indigo-200 flex items-center justify-between">
                    <span className="font-bold text-indigo-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-700" />
                      বাছাইকৃত ({toBengaliDigits(filteredChosen.length)})
                    </span>
                    {selectedChosen.length > 0 && (
                      <span className="text-[10px] font-bold text-rose-600">
                        {toBengaliDigits(selectedChosen.length)} নির্বাচিত
                      </span>
                    )}
                  </div>
                  <div className="p-2 border-b border-indigo-100 bg-white">
                    <input
                      type="text"
                      placeholder="ফিল্টার..."
                      value={chosenFilter}
                      onChange={(e) => setChosenFilter(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="flex-1 overflow-y-auto p-1 bg-white">
                    {filteredChosen.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 italic">
                        কোনো অনুমোদন বাছাই করা হয়নি
                      </div>
                    ) : (
                      filteredChosen.map((p) => {
                        const isSel = selectedChosen.includes(p.id);
                        return (
                          <div
                            key={p.id}
                            onDoubleClick={() => quickRemoveOne(p.id)}
                            className={`px-2 py-1.5 my-0.5 rounded-lg flex items-center justify-between gap-1.5 transition ${
                              isSel ? "bg-rose-50 border border-rose-300" : "hover:bg-slate-50"
                            }`}
                          >
                            <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isSel}
                                onChange={() => toggleChosenSelect(p.id)}
                                className="w-3.5 h-3.5 accent-rose-600 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">{p.name}</p>
                                <p className="text-[10px] font-mono text-indigo-600 truncate">
                                  {p.app_label}.{p.codename}
                                </p>
                              </div>
                            </label>
                            <button
                              type="button"
                              onClick={() => quickRemoveOne(p.id)}
                              className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white font-bold text-xs shrink-0"
                              title="সরিয়ে নিন"
                            >
                              −
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className="p-2 border-t border-indigo-100 bg-indigo-50/50 flex justify-center">
                    <button
                      type="button"
                      onClick={handleRemoveAll}
                      disabled={filteredChosen.length === 0}
                      className="text-rose-600 font-bold flex items-center gap-1 disabled:opacity-40"
                    >
                      <ChevronsLeft className="w-3.5 h-3.5" />
                      <span>সবগুলো সরান</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl font-bold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2.5 bg-[#0b836c] hover:bg-[#075e59] text-white rounded-xl font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{actionLoading ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clone Group Modal */}
      {cloneTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Copy className="w-4 h-4 text-indigo-600" />
              <span>&apos;{cloneTarget.name}&apos;-এর দল ক্লোন করুন</span>
            </h3>
            <p className="text-slate-500">
              মূল দলের {toBengaliDigits(cloneTarget.permission_count)}টি পারমিশন নতুন দলে হুবহু কপি হবে।
            </p>
            <form onSubmit={handleCloneSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={cloneName}
                onChange={(e) => setCloneName(e.target.value)}
                placeholder="নতুন দলের নাম লিখুন..."
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs"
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
                  disabled={actionLoading || !cloneName.trim()}
                  className="px-4 py-2 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white font-bold cursor-pointer"
                >
                  {actionLoading ? "ক্লোন হচ্ছে..." : "ক্লোন করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Safe Delete Group Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  &apos;{deleteTarget.name}&apos; দলটি মুছে ফেলতে চান?
                </h3>
                <p className="text-slate-500 mt-1">
                  পারমিশন: {toBengaliDigits(deleteTarget.permission_count)}টি • বর্তমান সদস্য:{" "}
                  <strong className={deleteTarget.user_count > 0 ? "text-rose-700" : ""}>
                    {toBengaliDigits(deleteTarget.user_count)} জন
                  </strong>
                </p>
                {deleteTarget.user_count > 0 && (
                  <p className="mt-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                    ⚠️ সতর্কতা: দলটি মুছে ফেললে এর {toBengaliDigits(deleteTarget.user_count)} জন সদস্য তাদের দল-ভিত্তিক অনুমোদন হারাবেন।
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
                disabled={actionLoading}
                onClick={handleConfirmDeleteGroup}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold"
              >
                {actionLoading ? "মুছে ফেলা হচ্ছে..." : "নিশ্চিত মুছুন"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Modal */}
      {bulkConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <h3 className="font-bold text-sm text-slate-900">
              নির্বাচিত {toBengaliDigits(selectedGroupIds.length)} টি দল মুছে ফেলতে চান?
            </h3>
            <p className="text-slate-600">
              দলগুলো মুছে ফেললে সংশ্লিষ্ট সদস্যদের গ্রুপ-ভিত্তিক পারমিশন স্বয়ংক্রিয়ভাবে সরে যাবে।
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleConfirmBulkDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold"
              >
                {actionLoading ? "মুছে ফেলা হচ্ছে..." : "নিশ্চিত মুছুন"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
