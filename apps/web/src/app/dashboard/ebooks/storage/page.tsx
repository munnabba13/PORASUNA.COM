"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  HardDrive,
  Cloud,
  CheckCircle2,
  RefreshCw,
  ChevronRight,
  Server,
  AlertCircle,
  Database,
  ShieldCheck,
  X,
  Activity,
  Plus,
  Edit,
  Trash2,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import EbooksModuleNav from "@/components/dashboard/ebooks/EbooksModuleNav";

interface StorageConnectionItem {
  id: string;
  provider: "google_drive" | "server_local";
  base_path_or_folder_id: string;
  is_active: boolean;
  health_status: string;
  has_credentials?: boolean;
  files_count?: number;
  books_count?: number;
  total_size_bytes?: number;
  last_checked_at: string | null;
}

function formatBytes(bytes: number = 0) {
  if (!bytes) return "0 MB";
  if (bytes >= 1073741824) return `${(bytes / 1073741824).toFixed(2)} GB`;
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export default function EbookStoragePage() {
  const [connections, setConnections] = useState<StorageConnectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isTesting, setIsTesting] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, any> | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingConn, setEditingConn] = useState<StorageConnectionItem | null>(null);
  const [formId, setFormId] = useState("");
  const [formProvider, setFormProvider] = useState<"google_drive" | "server_local">("server_local");
  const [formBasePath, setFormBasePath] = useState("");
  const [formIsActive, setFormIsActive] = useState(true);
  const [formCredentialsJson, setFormCredentialsJson] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const showFeedback = (text: string, type: "success" | "error") => {
    setFeedbackMsg({ text, type });
    setTimeout(() => setFeedbackMsg(null), 5000);
  };

  const fetchConnections = async () => {
    setLoading(true);
    try {
      const res: any = await apiClient.get("/admin/storage/connections");
      if (res?.success && res.data) {
        setConnections(res.data || []);
      }
    } catch (err) {
      console.error("Failed to load storage connections:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConnections();
  }, []);

  const handleTestConnections = async () => {
    setIsTesting(true);
    setTestResults(null);
    try {
      const res: any = await apiClient.post("/admin/storage/connections/test");
      if (res?.success && res.data) {
        setTestResults(res.data);
        showFeedback("স্টোরেজ কানেক্টিভিটি টেস্ট সফলভাবে সম্পন্ন হয়েছে।", "success");
        fetchConnections();
      }
    } catch (err: any) {
      showFeedback(err?.message || "স্টোরেজ টেস্টে সমস্যা দেখা দিয়েছে।", "error");
    } finally {
      setIsTesting(false);
    }
  };

  const openAddModal = () => {
    setEditingConn(null);
    setFormId("");
    setFormProvider("server_local");
    setFormBasePath("/data/ebook_storage");
    setFormIsActive(true);
    setFormCredentialsJson("");
    setModalOpen(true);
  };

  const openEditModal = (conn: StorageConnectionItem) => {
    setEditingConn(conn);
    setFormId(conn.id);
    setFormProvider(conn.provider);
    setFormBasePath(conn.base_path_or_folder_id || "");
    setFormIsActive(conn.is_active);
    setFormCredentialsJson("");
    setModalOpen(true);
  };

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formBasePath.trim()) {
      showFeedback("রুট পাথ বা গুগল ড্রাইভ ফোল্ডার আইডি আবশ্যক।", "error");
      return;
    }

    let parsedCreds: Record<string, any> | undefined = undefined;
    if (formCredentialsJson.trim()) {
      try {
        parsedCreds = JSON.parse(formCredentialsJson.trim());
      } catch {
        showFeedback("Credentials JSON ফরম্যাট সঠিক নয়।", "error");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (editingConn) {
        const res: any = await apiClient.patch(`/admin/storage/connections/${editingConn.id}`, {
          provider: formProvider,
          base_path_or_folder_id: formBasePath.trim(),
          is_active: formIsActive,
          credentials_json: parsedCreds,
        });
        if (res?.success) {
          showFeedback(res.data?.message || "স্টোরেজ কানেকশন আপডেট হয়েছে।", "success");
          setModalOpen(false);
          fetchConnections();
        }
      } else {
        if (!formId.trim()) {
          showFeedback("কানেকশন আইডি আবশ্যক।", "error");
          setIsSubmitting(false);
          return;
        }
        const res: any = await apiClient.post("/admin/storage/connections", {
          id: formId.trim(),
          provider: formProvider,
          base_path_or_folder_id: formBasePath.trim(),
          is_active: formIsActive,
          credentials_json: parsedCreds,
        });
        if (res?.success) {
          showFeedback(res.data?.message || "নতুন স্টোরেজ কানেকশন যুক্ত হয়েছে।", "success");
          setModalOpen(false);
          fetchConnections();
        }
      }
    } catch (err: any) {
      showFeedback(err?.message || "সংরক্ষণ করা সম্ভব হয়নি।", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (conn: StorageConnectionItem) => {
    try {
      const res: any = await apiClient.patch(`/admin/storage/connections/${conn.id}`, {
        is_active: !conn.is_active,
      });
      if (res?.success) {
        showFeedback(!conn.is_active ? "অ্যাডাপ্টার সক্রিয় করা হয়েছে।" : "অ্যাডাপ্টার নিষ্ক্রিয় করা হয়েছে।", "success");
        fetchConnections();
      }
    } catch (err: any) {
      showFeedback(err?.message || "স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।", "error");
    }
  };

  const handleDeleteConnection = async (conn: StorageConnectionItem) => {
    if (!confirm(`আপনি কি নিশ্চিত যে '${conn.id}' স্টোরেজ অ্যাডাপ্টারটি মুছে ফেলতে চান?`)) return;
    try {
      const res: any = await apiClient.delete(`/admin/storage/connections/${conn.id}`);
      if (res?.success) {
        showFeedback(res.data?.message || "স্টোরেজ কানেকশন মুছে ফেলা হয়েছে।", "success");
        fetchConnections();
      }
    } catch (err: any) {
      showFeedback(err?.message || "মুছে ফেলা সম্ভব হয়নি।", "error");
    }
  };

  const formatDate = (isoStr: string | null) => {
    if (!isoStr) return "কখনও চেক করা হয়নি";
    try {
      return new Date(isoStr).toLocaleString("bn-BD", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoStr;
    }
  };

  const healthyCount = connections.filter(
    (c) => c.health_status === "HEALTHY" || c.health_status === "VERIFIED"
  ).length;
  const totalStorageBytes = connections.reduce((sum, c) => sum + (c.total_size_bytes || 0), 0);

  return (
    <div className="space-y-4 sm:space-y-6 p-3 sm:p-6 max-w-[1600px] w-full mx-auto">
      {/* Toast Feedback */}
      {feedbackMsg && (
        <div
          className={`p-3.5 sm:p-4 rounded-xl border flex items-center justify-between text-xs sm:text-sm transition-all shadow-sm ${
            feedbackMsg.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span className="font-medium">{feedbackMsg.text}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="text-gray-400 hover:text-gray-600 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Breadcrumb Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-xl border border-gray-100 shadow-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-gray-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <Link href="/dashboard/ebooks" className="hover:text-[#0b836c]">ডিজিটাল ই-বুক ও স্টোরেজ</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span className="text-[#0b836c]">স্টোরেজ ড্রাইভ কানেকশন</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <HardDrive className="w-5 h-5 sm:w-6 sm:h-6 text-[#0b836c] shrink-0" />
            <span className="truncate">ড্রাইভ ও ক্লাউড স্টোরেজ অ্যাডাপ্টার</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Google Drive Private Vault এবং Local Server Storage-এর সংযোগ স্থিতি, কনফিগারেশন ও স্বাস্থ্য নিরীক্ষা।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            onClick={fetchConnections}
            disabled={loading}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
            <span>রিফ্রেশ</span>
          </button>
          <button
            onClick={handleTestConnections}
            disabled={isTesting}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition shadow-xs disabled:opacity-50"
          >
            <Activity className={`w-4 h-4 ${isTesting ? "animate-spin" : ""}`} />
            <span>{isTesting ? "টেস্টিং..." : "কানেকশন টেস্ট"}</span>
          </button>
          <button
            onClick={openAddModal}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন কানেকশন যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">মোট স্টোরেজ ইঞ্জিন</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{connections.length} টি</p>
            <span className="text-xs text-[#0b836c] font-medium">মোট ব্যবহৃত: {formatBytes(totalStorageBytes)}</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#0b836c]/10 text-[#0b836c] flex items-center justify-center shrink-0">
            <Database className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">ডিআরএম এনক্রিপশন</p>
            <p className="text-lg font-bold text-emerald-600 mt-1">AES-256 সচল</p>
            <span className="text-xs text-emerald-600 font-medium">ডাউনলোড সুরক্ষা কার্যকর</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">সার্ভিস হেলথ স্ট্যাটাস</p>
            <p className={`text-lg font-bold mt-1 ${connections.length > 0 && healthyCount === connections.length ? "text-[#0b836c]" : "text-amber-600"}`}>
              {connections.length === 0
                ? "কোনো অ্যাডাপ্টার নেই"
                : `${healthyCount}/${connections.length} টি সচল (Healthy)`}
            </p>
            <span className="text-xs text-gray-500 font-medium">লাইভ কানেক্টিভিটি স্টেট</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Shared Module Navigation */}
      <EbooksModuleNav />

      {/* Storage Cards Grid */}
      {loading ? (
        <div className="bg-white rounded-xl border border-gray-100 p-10 text-center text-gray-400 text-xs">
          <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
          স্টোরেজ অ্যাডাপ্টার লোড হচ্ছে...
        </div>
      ) : connections.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-10 text-center space-y-3">
          <HardDrive className="w-10 h-10 text-gray-300 mx-auto" />
          <p className="text-sm font-bold text-gray-800">কোনো স্টোরেজ কানেকশন পাওয়া যায়নি</p>
          <p className="text-xs text-gray-500">ডিজিটাল ই-বুক ফাইল সংরক্ষণের জন্য প্রথম স্টোরেজ অ্যাডাপ্টার যুক্ত করুন।</p>
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition"
          >
            <Plus className="w-4 h-4" />
            <span>প্রথম কানেকশন যুক্ত করুন</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {connections.map((conn) => {
            const isGoogleDrive = conn.provider === "google_drive";
            const isHealthy = conn.health_status === "HEALTHY" || conn.health_status === "VERIFIED";

            return (
              <div
                key={conn.id}
                className={`bg-white rounded-xl border shadow-sm p-4 sm:p-6 flex flex-col justify-between ${
                  conn.is_active ? "border-gray-100" : "border-gray-200 opacity-75"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 ${
                          isGoogleDrive ? "bg-amber-50 text-amber-600" : "bg-blue-50 text-blue-600"
                        }`}
                      >
                        {isGoogleDrive ? <Cloud className="w-6 h-6" /> : <Server className="w-6 h-6" />}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-gray-900 text-sm sm:text-base truncate">
                          {isGoogleDrive ? "Google Drive Private Vault" : "Server Local Storage"}
                        </h3>
                        <p className="text-xs text-gray-500 font-mono mt-0.5 truncate">ID: {conn.id}</p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        isHealthy
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-rose-50 text-rose-700 border border-rose-200"
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${isHealthy ? "bg-emerald-500" : "bg-rose-500"}`} />
                      {conn.health_status}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2.5 text-xs text-gray-600 border-t border-gray-100 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-gray-500">ফোল্ডার আইডি / রুট পাথ:</span>
                      <span className="font-mono text-gray-800 bg-gray-50 px-2 py-0.5 rounded max-w-full sm:max-w-[220px] truncate" title={conn.base_path_or_folder_id}>
                        {conn.base_path_or_folder_id || "/data/ebook_storage"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-gray-500">সংযুক্ত বই ও ফাইল:</span>
                      <span className="font-mono font-semibold text-gray-800">
                        {conn.books_count ?? 0} টি বই • {conn.files_count ?? 0} টি ফাইল ({formatBytes(conn.total_size_bytes)})
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-gray-500">নিরাপত্তা স্তর:</span>
                      <span className="text-emerald-700 font-medium">
                        {isGoogleDrive ? "HMAC Signed Streaming" : "Direct Chunk Buffer (Private)"}
                      </span>
                    </div>
                  </div>

                  {testResults && testResults[conn.provider] && (
                    <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-100 text-xs">
                      <span className="font-semibold text-gray-700 block mb-1">সর্বশেষ টেস্ট ফলাফল:</span>
                      <p className="text-gray-600 font-mono text-[11px]">
                        স্ট্যাটাস: <span className="font-bold text-emerald-600">{testResults[conn.provider].status}</span>
                        {testResults[conn.provider].latency_ms && (
                          <span> • লেটেন্সি: {testResults[conn.provider].latency_ms} ms</span>
                        )}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                  <span className="text-[11px]">সর্বশেষ চেক: {formatDate(conn.last_checked_at)}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(conn)}
                      className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition ${
                        conn.is_active
                          ? "bg-emerald-50 text-[#0b836c] hover:bg-emerald-100"
                          : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                      }`}
                    >
                      {conn.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(conn)}
                      className="p-1.5 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-700 transition"
                      title="সম্পাদনা করুন"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteConnection(conn)}
                      className="p-1.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Storage Connection Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-xl border border-gray-100 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3.5 border-b border-gray-100">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-[#0b836c]" />
                {editingConn ? "স্টোরেজ কানেকশন সম্পাদনা" : "নতুন স্টোরেজ কানেকশন"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveConnection} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  কানেকশন আইডি (Connection ID) *
                </label>
                <input
                  type="text"
                  placeholder="যেমন: server_storage_primary বা google_drive_primary"
                  value={formId}
                  onChange={(e) => setFormId(e.target.value)}
                  disabled={Boolean(editingConn)}
                  required
                  className="w-full text-sm font-mono border border-gray-200 rounded-lg px-3 py-2 text-gray-800 disabled:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  স্টোরেজ প্রোভাইডার *
                </label>
                <select
                  value={formProvider}
                  onChange={(e) => setFormProvider(e.target.value as any)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
                >
                  <option value="server_local">Server Local Storage (/data/ebook_storage)</option>
                  <option value="google_drive">Google Drive Private Vault</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  রুট পাথ বা গুগল ড্রাইভ ফোল্ডার আইডি *
                </label>
                <input
                  type="text"
                  placeholder={formProvider === "google_drive" ? "Google Drive Folder ID" : "/data/ebook_storage"}
                  value={formBasePath}
                  onChange={(e) => setFormBasePath(e.target.value)}
                  required
                  className="w-full text-sm font-mono border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Credentials JSON (ঐচ্ছিক - পরিবর্তন করতে চাইলে পেস্ট করুন)
                </label>
                <textarea
                  rows={3}
                  placeholder='{"type": "service_account", ...}'
                  value={formCredentialsJson}
                  onChange={(e) => setFormCredentialsJson(e.target.value)}
                  className="w-full text-xs font-mono border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="conn_active"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="rounded text-[#0b836c]"
                />
                <label htmlFor="conn_active" className="text-gray-800 font-medium">
                  এই স্টোরেজ কানেকশন সক্রিয় রাখুন
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? "সংরক্ষণ হচ্ছে..." : editingConn ? "আপডেট করুন" : "তৈরি করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
