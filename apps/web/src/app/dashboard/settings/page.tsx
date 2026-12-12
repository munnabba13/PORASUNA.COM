"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Server,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Lock,
  Search,
  RefreshCw,
  Plus,
  Trash2,
  X,
  ChevronRight,
  Globe,
  Sliders,
  Pencil,
  History,
  Download,
  Upload,
  RotateCcw,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { getBackendOrigin, toBengaliDigits } from "@/components/dashboard/users/types";
import { CorePlatformNavTabs } from "@/components/dashboard/settings/CorePlatformNavTabs";

interface PlatformSettingItem {
  id: string;
  value: any;
  description: string;
  is_public: boolean;
  updated_at: string;
  updated_at_iso?: string;
  last_actor_name?: string | null;
  last_action?: string | null;
}

interface SettingHistoryItem {
  id: string;
  action: string;
  actor_name: string;
  actor_email: string | null;
  created_at: string;
  previous_value: any;
  new_value: any;
}

export default function CorePlatformSettingsDashboard() {
  const [settings, setSettings] = useState<PlatformSettingItem[]>([]);
  const [summary, setSummary] = useState({ total: 0, public: 0, private: 0 });
  const [healthStatus, setHealthStatus] = useState<"healthy" | "unhealthy" | "checking">("checking");
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [publicFilter, setPublicFilter] = useState("ALL");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Add / Edit Modal
  const [editorMode, setEditorMode] = useState<"create" | "edit" | null>(null);
  const [editorForm, setEditorForm] = useState({
    id: "",
    description: "",
    value: "{}",
    is_public: false,
  });
  const [jsonError, setJsonError] = useState<string | null>(null);

  // History Modal
  const [historyTargetId, setHistoryTargetId] = useState<string | null>(null);
  const [historyItems, setHistoryItems] = useState<SettingHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Delete Confirmation Modal
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const showFeedback = useCallback((text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== appliedSearch) {
        setAppliedSearch(searchInput);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, appliedSearch]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (publicFilter && publicFilter !== "ALL") q.set("is_public", publicFilter);

      const [listRes, sumRes, healthRes]: any[] = await Promise.all([
        apiClient.get(`/admin/platform-settings?${q.toString()}`),
        apiClient.get("/admin/platform-settings/summary").catch(() => null),
        apiClient.get("/health/ready").catch(() => null),
      ]);

      if (listRes?.success && Array.isArray(listRes.data)) {
        setSettings(listRes.data);
        if (!sumRes?.success) {
          const pub = listRes.data.filter((s: PlatformSettingItem) => s.is_public).length;
          setSummary({
            total: listRes.data.length,
            public: pub,
            private: listRes.data.length - pub,
          });
        }
      }
      if (sumRes?.success && sumRes.data) {
        setSummary(sumRes.data);
      }
      const hData = healthRes?.data || healthRes;
      if (hData?.status === "healthy") {
        setHealthStatus("healthy");
      } else {
        setHealthStatus("unhealthy");
      }
    } catch (err: any) {
      showFeedback(err?.message || "প্ল্যাটফর্ম সেটিংস লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, publicFilter, showFeedback]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const openCreateModal = () => {
    setJsonError(null);
    setEditorForm({ id: "", description: "", value: "{}", is_public: false });
    setEditorMode("create");
  };

  const openEditModal = (s: PlatformSettingItem) => {
    setJsonError(null);
    setEditorForm({
      id: s.id,
      description: s.description || "",
      value: JSON.stringify(s.value ?? {}, null, 2),
      is_public: s.is_public,
    });
    setEditorMode("edit");
  };

  const handleSaveSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorForm.id.trim()) {
      setJsonError("অনুগ্রহ করে সেটিং আইডি লিখুন।");
      return;
    }

    let parsedValue: any;
    try {
      parsedValue = JSON.parse(editorForm.value || "{}");
    } catch {
      setJsonError("অবৈধ JSON ফরম্যাট! অনুগ্রহ করে সঠিক JSON সিনট্যাক্স লিখুন।");
      return;
    }
    setJsonError(null);

    setActionLoading("save_setting");
    try {
      const res: any = await apiClient.post("/admin/platform-settings", {
        id: editorForm.id.trim(),
        description: editorForm.description.trim(),
        value: parsedValue,
        is_public: editorForm.is_public,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "প্ল্যাটফর্ম সেটিং সংরক্ষিত হয়েছে।", "success");
        setEditorMode(null);
        loadSettings();
      } else {
        showFeedback(res?.error?.message || "সেটিং সংরক্ষণে সমস্যা হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "সেটিং সংরক্ষণ ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleTogglePublic = async (settingId: string) => {
    setActionLoading(`toggle_${settingId}`);
    try {
      const res: any = await apiClient.post(`/admin/platform-settings/${settingId}/toggle-public`, {});
      if (res?.success) {
        showFeedback(res.data?.message || "স্ট্যাটাস পরিবর্তিত হয়েছে।", "success");
        loadSettings();
      }
    } catch (err: any) {
      showFeedback(err?.message || "টগল ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const confirmDeleteSetting = async () => {
    if (!deleteTargetId) return;
    setActionLoading(`delete_${deleteTargetId}`);
    try {
      const res: any = await apiClient.delete(`/admin/platform-settings/${deleteTargetId}`);
      if (res?.success) {
        showFeedback(res.data?.message || "সেটিং মুছে ফেলা হয়েছে।", "success");
        setDeleteTargetId(null);
        loadSettings();
      } else {
        showFeedback(res?.error?.message || "মুছতে ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "মুছতে ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const openHistoryModal = async (settingId: string) => {
    setHistoryTargetId(settingId);
    setHistoryLoading(true);
    setHistoryItems([]);
    try {
      const res: any = await apiClient.get(`/admin/platform-settings/${settingId}/history`);
      if (res?.success && Array.isArray(res.data)) {
        setHistoryItems(res.data);
      }
    } catch (err: any) {
      showFeedback(err?.message || "পরিবর্তনের ইতিহাস লোড করা যায়নি।", "error");
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleRollback = async (settingId: string, previousValue: any) => {
    setActionLoading(`rollback_${settingId}`);
    try {
      const existing = settings.find((s) => s.id === settingId);
      const res: any = await apiClient.post("/admin/platform-settings", {
        id: settingId,
        value: previousValue,
        description: existing?.description || "",
        is_public: existing?.is_public ?? false,
      });
      if (res?.success) {
        showFeedback(`'${settingId}' পূর্বের মানে রোলব্যাক করা হয়েছে।`, "success");
        setHistoryTargetId(null);
        loadSettings();
      }
    } catch (err: any) {
      showFeedback(err?.message || "রোলব্যাক ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportBundle = async () => {
    setActionLoading("export_bundle");
    try {
      const res: any = await apiClient.get("/admin/platform-settings/export-bundle");
      if (res?.success && res.data) {
        const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `porasuna-cms-bundle-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showFeedback("CMS ব্যাকআপ JSON সফলভাবে ডাউনলোড হয়েছে।", "success");
      }
    } catch (err: any) {
      showFeedback(err?.message || "বান্ডেল এক্সপোর্ট ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleImportBundleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionLoading("import_bundle");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const settingsObj = parsed?.settings || parsed;
      const res: any = await apiClient.post("/admin/platform-settings/import-bundle", {
        settings: settingsObj,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "CMS বান্ডেল সফলভাবে ইমপোর্ট হয়েছে।", "success");
        loadSettings();
      }
    } catch (err: any) {
      showFeedback(err?.message || "অবৈধ ব্যাকআপ ফাইল বা ইমপোর্ট ব্যর্থ।", "error");
    } finally {
      setActionLoading(null);
      if (importInputRef.current) importInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-5">
      {/* Toast Feedback */}
      {feedback && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 text-xs font-semibold animate-in fade-in slide-in-from-top-2 duration-300 ${
            feedback.type === "error" ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-[#0b836c]">কোর প্ল্যাটফর্ম ও অডিট লগ</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Server className="w-6 h-6 text-[#0b836c] shrink-0" />
            <span className="truncate">৫. কোর প্ল্যাটফর্ম ও সেটিংস</span>
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            প্ল্যাটফর্ম কনফিগারেশন, পরিবর্তন ইতিহাস, সার্ভার হেলথ ও অডিট ট্রেইল পরিচালনা
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => loadSettings()}
            className="p-2 border border-gray-200 text-gray-600 hover:text-[#0b836c] rounded-lg transition"
            title="রিফ্রেশ"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleExportBundle}
            disabled={actionLoading === "export_bundle"}
            className="px-3 py-2 border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 transition"
            title="CMS ব্যাকআপ JSON ডাউনলোড"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ব্যাকআপ</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            disabled={actionLoading === "import_bundle"}
            className="px-3 py-2 border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 transition"
            title="CMS ব্যাকআপ JSON রিস্টোর"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>ইমপোর্ট</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportBundleFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={openCreateModal}
            className="px-3.5 py-2 rounded-lg bg-[#0b836c] hover:bg-[#086956] text-white font-semibold text-xs inline-flex items-center gap-1.5 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন সেটিং</span>
          </button>

        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-500">মোট সেটিংস</p>
            <p className="text-2xl font-extrabold text-gray-900 mt-1">{toBengaliDigits(summary.total)} টি</p>
            <span className="text-[11px] text-cyan-600 font-medium">ডাটাবেস কনফিগারেশন</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
            <Sliders className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-500">পাবলিক সেটিংস</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{toBengaliDigits(summary.public)} টি</p>
            <span className="text-[11px] text-emerald-600 font-medium">ক্লায়েন্ট রীডেবল</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-500">প্রাইভেট সেটিংস</p>
            <p className="text-2xl font-extrabold text-indigo-600 mt-1">{toBengaliDigits(summary.private)} টি</p>
            <span className="text-[11px] text-indigo-600 font-medium">সার্ভার অনলি ফ্ল্যাগ</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
        </div>

        <Link
          href="/dashboard/settings/health"
          className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex items-center justify-between hover:border-emerald-200 transition"
        >
          <div>
            <p className="text-xs font-semibold text-gray-500">সিস্টেম হেলথ</p>
            <p
              className={`text-xl font-extrabold mt-1 ${
                healthStatus === "healthy"
                  ? "text-emerald-600"
                  : healthStatus === "unhealthy"
                  ? "text-rose-600"
                  : "text-amber-600"
              }`}
            >
              {healthStatus === "healthy" ? "সচল (OK)" : healthStatus === "unhealthy" ? "ত্রুটিপূর্ণ" : "যাচাই হচ্ছে..."}
            </p>
            <span className="text-[11px] text-gray-500 font-medium">বিস্তারিত দেখুন →</span>
          </div>
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              healthStatus === "healthy" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
            }`}
          >
            {healthStatus === "healthy" ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
        </Link>
      </div>

      {/* Unified Sub-Tabs */}
      <CorePlatformNavTabs />

      {/* Main Content Card */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        {/* Filters Bar */}
        <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="সেটিং আইডি বা বিবরণ খুঁজুন..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-[#0b836c]"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            <span className="text-[11px] text-gray-400 font-semibold shrink-0">পাবলিক ফিল্টার:</span>
            {[
              { id: "ALL", label: "সকল" },
              { id: "true", label: "পাবলিক" },
              { id: "false", label: "প্রাইভেট" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setPublicFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                  publicFilter === f.id
                    ? "bg-[#edf7f5] text-[#0b836c] font-bold"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-gray-100">
          {loading ? (
            <div className="py-10 text-center text-gray-400 text-xs">লোড হচ্ছে...</div>
          ) : settings.length === 0 ? (
            <div className="py-10 text-center text-gray-400 text-xs">কোনো প্ল্যাটফর্ম সেটিং পাওয়া যায়নি।</div>
          ) : (
            settings.map((s) => (
              <div key={s.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-xs text-gray-900 break-all">{s.id}</p>
                    <p className="text-xs text-gray-600 mt-0.5">{s.description || "-"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePublic(s.id)}
                    disabled={actionLoading === `toggle_${s.id}`}
                    className="shrink-0"
                  >
                    {s.is_public ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        পাবলিক
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                        প্রাইভেট
                      </span>
                    )}
                  </button>
                </div>
                <div className="p-2 rounded-lg bg-gray-50 font-mono text-[11px] text-gray-600 truncate">
                  {JSON.stringify(s.value)}
                </div>
                <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1">
                  <span>{s.updated_at}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(s)}
                      className="px-2 py-1 text-[#0b836c] hover:bg-[#edf7f5] rounded-md font-semibold inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>এডিট</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openHistoryModal(s.id)}
                      className="px-2 py-1 text-indigo-600 hover:bg-indigo-50 rounded-md font-semibold inline-flex items-center gap-1"
                    >
                      <History className="w-3 h-3" />
                      <span>ইতিহাস</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(s.id)}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-600">
            <thead className="bg-gray-50/75 border-b border-gray-100 text-[11px] font-semibold text-gray-500 uppercase">
              <tr>
                <th className="py-3.5 px-4">সেটিং আইডি (ID)</th>
                <th className="py-3.5 px-4">বিবরণ (Description)</th>
                <th className="py-3.5 px-4">সেটিং মান (Value)</th>
                <th className="py-3.5 px-4 text-center">পাবলিক</th>
                <th className="py-3.5 px-4">সর্বশেষ আপডেট</th>
                <th className="py-3.5 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-gray-400">
                    লোড হচ্ছে...
                  </td>
                </tr>
              ) : settings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-gray-400">
                    কোনো প্ল্যাটফর্ম সেটিং রেকর্ড পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                settings.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50/70 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-gray-900">{s.id}</td>
                    <td className="py-3.5 px-4 text-gray-700">{s.description || "-"}</td>
                    <td
                      className="py-3.5 px-4 font-mono text-[11px] text-gray-600 max-w-[220px] truncate"
                      title={JSON.stringify(s.value)}
                    >
                      {JSON.stringify(s.value)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleTogglePublic(s.id)}
                        disabled={actionLoading === `toggle_${s.id}`}
                        className="inline-flex items-center gap-1.5 focus:outline-none"
                        title="পাবলিক/প্রাইভেট পরিবর্তন করতে ক্লিক করুন"
                      >
                        {s.is_public ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>পাবলিক</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold flex items-center gap-1">
                            <Lock className="w-3 h-3 text-rose-600" />
                            <span>প্রাইভেট</span>
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-gray-500 font-mono text-[11px]">
                      <div>{s.updated_at}</div>
                      {s.last_actor_name && (
                        <div className="text-[10px] text-gray-400">{s.last_actor_name}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="p-1.5 text-[#0b836c] hover:bg-[#edf7f5] rounded-lg transition"
                          title="সম্পাদনা করুন"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openHistoryModal(s.id)}
                          className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                          title="পরিবর্তনের ইতিহাস"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTargetId(s.id)}
                          disabled={actionLoading === `delete_${s.id}`}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          title="সেটিং মুছুন"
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

      {/* Add / Edit Setting Modal */}
      {editorMode && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditorMode(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2 text-gray-900 font-bold">
                <Sliders className="w-5 h-5 text-[#0b836c]" />
                <h3 className="text-base">
                  {editorMode === "edit" ? `সেটিং সম্পাদনা: ${editorForm.id}` : "নতুন প্ল্যাটফর্ম সেটিং যোগ করুন"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditorMode(null)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSetting} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">সেটিং আইডি (ID) *</label>
                <input
                  type="text"
                  placeholder="যেমনঃ meta_capi_enabled বা bkash_live_enabled"
                  value={editorForm.id}
                  onChange={(e) => setEditorForm({ ...editorForm, id: e.target.value })}
                  disabled={editorMode === "edit"}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg font-mono focus:outline-none focus:border-[#0b836c] disabled:opacity-60"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">বিবরণ (Description)</label>
                <input
                  type="text"
                  placeholder="যেমনঃ Enable Meta Conversions API Server Dispatch"
                  value={editorForm.description}
                  onChange={(e) => setEditorForm({ ...editorForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-[#0b836c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">সেটিং মান (JSON Value) *</label>
                <textarea
                  rows={6}
                  placeholder='{"enabled": true}'
                  value={editorForm.value}
                  onChange={(e) => {
                    setEditorForm({ ...editorForm, value: e.target.value });
                    if (jsonError) setJsonError(null);
                  }}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg font-mono focus:outline-none focus:border-[#0b836c]"
                />
                {jsonError && <p className="text-[11px] text-rose-600 font-semibold mt-1">{jsonError}</p>}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="is_public_cb"
                  checked={editorForm.is_public}
                  onChange={(e) => setEditorForm({ ...editorForm, is_public: e.target.checked })}
                  className="rounded border-gray-300 text-[#0b836c] focus:ring-[#0b836c]"
                />
                <label htmlFor="is_public_cb" className="text-gray-700 font-medium">
                  পাবলিক সেটিং (ক্লায়েন্ট ব্রাউজারে দৃশ্যমান হবে)
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditorMode(null)}
                  className="px-4 py-2 border border-gray-200 text-gray-600 hover:bg-gray-50 rounded-lg transition"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "save_setting"}
                  className="px-5 py-2 bg-[#0b836c] hover:bg-[#086956] text-white font-semibold rounded-lg transition disabled:opacity-50 shadow-sm"
                >
                  {actionLoading === "save_setting" ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History & Rollback Modal */}
      {historyTargetId && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setHistoryTargetId(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-100 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 shrink-0">
              <div className="flex items-center gap-2 text-gray-900 font-bold">
                <History className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base">পরিবর্তন ইতিহাস: {historyTargetId}</h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTargetId(null)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3 text-xs">
              {historyLoading ? (
                <p className="text-center text-gray-400 py-8">ইতিহাস লোড হচ্ছে...</p>
              ) : historyItems.length === 0 ? (
                <p className="text-center text-gray-400 py-8">এই সেটিংয়ের কোনো পরিবর্তন ইতিহাস পাওয়া যায়নি।</p>
              ) : (
                historyItems.map((h) => (
                  <div key={h.id} className="p-3 rounded-xl border border-gray-100 bg-gray-50/50 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <span className="font-mono font-bold text-indigo-700">{h.action}</span>
                        <span className="text-gray-500 ml-2">• {h.actor_name}</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-400">{h.created_at}</span>
                    </div>
                    {h.previous_value !== null && h.previous_value !== undefined && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <pre className="p-2 rounded-lg bg-slate-900 text-amber-300 font-mono text-[10px] overflow-x-auto flex-1 max-h-24">
                          Prev: {JSON.stringify(h.previous_value)}
                        </pre>
                        <button
                          type="button"
                          onClick={() => handleRollback(historyTargetId, h.previous_value)}
                          disabled={actionLoading === `rollback_${historyTargetId}`}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>রোলব্যাক</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetId && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDeleteTargetId(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-gray-900">সেটিং মুছে ফেলতে চান?</h3>
            </div>
            <p className="text-xs text-gray-600">
              আপনি কি নিশ্চিত যে <code className="font-mono font-bold text-gray-900">{deleteTargetId}</code> সেটিংটি মুছে ফেলতে চান? এটি অডিট লগে সংরক্ষিত থাকবে।
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetId(null)}
                className="px-4 py-2 border border-gray-200 text-gray-600 rounded-lg text-xs font-semibold"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={confirmDeleteSetting}
                disabled={actionLoading === `delete_${deleteTargetId}`}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
              >
                {actionLoading === `delete_${deleteTargetId}` ? "মুছে ফেলা হচ্ছে..." : "নিশ্চিত মুছুন"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
