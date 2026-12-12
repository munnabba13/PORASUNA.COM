"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FileText,
  Search,
  Upload,
  Lock,
  HardDrive,
  FileCode,
  ShieldCheck,
  ChevronRight,
  DownloadCloud,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Plus,
  Trash2,
  X,
  ExternalLink,
  Link2,
  BookOpen,
  Eye,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import EbooksModuleNav from "@/components/dashboard/ebooks/EbooksModuleNav";

interface FileItem {
  id: string;
  ebook_id: string | null;
  ebook_title: string;
  storage_provider: string;
  file_path_or_id: string;
  file_format: string;
  file_size_bytes: number;
  file_size_formatted: string;
  sha256_hash: string;
  is_sample: boolean;
  uploaded_at: string | null;
}

interface EBookOption {
  id: string;
  title: string;
}

export default function EbookFilesPage() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [ebooks, setEbooks] = useState<EBookOption[]>([]);
  const [counts, setCounts] = useState({ total: 0, pdf: 0, html: 0 });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState("ALL");
  const [providerFilter, setProviderFilter] = useState("ALL");
  const [sampleFilter, setSampleFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isSyncingMeta, setIsSyncingMeta] = useState(false);

  // Modal State for Link / Upload
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"link" | "upload">("link");
  const [selectedEbookId, setSelectedEbookId] = useState("");
  const [linkDriveId, setLinkDriveId] = useState("");
  const [linkStorageProvider, setLinkStorageProvider] = useState("google_drive");
  const [linkFormat, setLinkFormat] = useState("auto");
  const [linkIsSample, setLinkIsSample] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Feedback Notification
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (searchQuery.trim()) q.append("search", searchQuery.trim());
      if (formatFilter !== "ALL") q.append("file_format", formatFilter);
      if (providerFilter !== "ALL") q.append("storage_provider", providerFilter);
      if (sampleFilter !== "ALL") q.append("is_sample", sampleFilter);

      const [filesRes, booksRes]: any = await Promise.all([
        apiClient.get(`/admin/files${q.toString() ? `?${q.toString()}` : ""}`),
        apiClient.get("/admin/ebooks"),
      ]);

      if (filesRes?.success && filesRes.data) {
        setFiles(filesRes.data.files || []);
        if (filesRes.data.counts) setCounts(filesRes.data.counts);
      }
      if (booksRes?.success && booksRes.data) {
        const bList = (booksRes.data.ebooks || []).map((b: any) => ({
          id: b.id,
          title: b.title,
        }));
        setEbooks(bList);
        if (bList.length && !selectedEbookId) {
          setSelectedEbookId(bList[0].id);
        }
      }
    } catch (err) {
      console.error("Failed to load files:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [formatFilter, providerFilter, sampleFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchData();
  };

  // Submit Link or Direct Upload
  const handleSaveFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEbookId) {
      setFeedbackMsg({ text: "অনুগ্রহ করে একটি ই-বুক নির্বাচন করুন।", type: "error" });
      return;
    }

    setIsSubmitting(true);
    try {
      if (modalMode === "link") {
        if (!linkDriveId.trim()) {
          setFeedbackMsg({ text: "গুগল ড্রাইভ ফাইল আইডি বা পাথ লিখুন।", type: "error" });
          setIsSubmitting(false);
          return;
        }
        const res: any = await apiClient.post("/admin/files/link", {
          ebook_id: selectedEbookId,
          file_path_or_id: linkDriveId.trim(),
          storage_provider: linkStorageProvider,
          file_format: linkFormat,
          is_sample: linkIsSample,
        });
        if (res?.success) {
          setFeedbackMsg({ text: res.data?.message || (linkIsSample ? "নমুনা প্রিভিউ লিঙ্ক যুক্ত হয়েছে।" : "ফাইল রেফারেন্স সংযুক্ত হয়েছে।"), type: "success" });
          setIsModalOpen(false);
          setLinkDriveId("");
          setLinkIsSample(false);
          fetchData();
        }
      } else {
        // Direct file upload via FormData
        if (!selectedFile) {
          setFeedbackMsg({ text: "অনুগ্রহ করে একটি PDF বা HTML ফাইল বাছাই করুন।", type: "error" });
          setIsSubmitting(false);
          return;
        }
        const formData = new FormData();
        formData.append("file", selectedFile);
        formData.append("storage_provider", linkStorageProvider);
        formData.append("is_sample", linkIsSample ? "true" : "false");

        const res: any = await apiClient.post(
          `/admin/ebooks/${selectedEbookId}/upload`,
          formData,
          { headers: {} } // Let browser set multipart content-type
        );
        if (res?.success) {
          setFeedbackMsg({ text: linkIsSample ? "নমুনা প্রিভিউ ফাইল সফলভাবে আপলোড হয়েছে।" : "ফাইল সফলভাবে আপলোড ও এনক্রিপ্ট করা হয়েছে।", type: "success" });
          setIsModalOpen(false);
          setSelectedFile(null);
          setLinkIsSample(false);
          fetchData();
        }
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "ফাইল সংযুক্তকরণ ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setIsSubmitting(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const handleDeleteFile = async (fileItem: FileItem) => {
    if (!confirm(`আপনি কি নিশ্চিত যে '${fileItem.ebook_title}' এর ফাইল রেফারেন্স মুছে ফেলতে চান?`)) return;
    try {
      const res: any = await apiClient.delete(`/admin/files/${fileItem.id}`);
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "ফাইল রেফারেন্স মুছে ফেলা হয়েছে।", type: "success" });
        setSelectedIds((prev) => prev.filter((id) => id !== fileItem.id));
        fetchData();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "মুছে ফেলা সম্ভব হয়নি।", type: "error" });
    } finally {
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`নির্বাচিত ${selectedIds.length} টি ফাইল রেফারেন্স মুছে ফেলতে চান?`)) return;
    setIsBulkDeleting(true);
    try {
      const res: any = await apiClient.post("/admin/files/bulk-delete", { ids: selectedIds });
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "ফাইল রেফারেন্স মুছে ফেলা হয়েছে।", type: "success" });
        setSelectedIds([]);
        fetchData();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "মুছে ফেলা সম্ভব হয়নি।", type: "error" });
    } finally {
      setIsBulkDeleting(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const handleSyncMetadata = async () => {
    setIsSyncingMeta(true);
    try {
      const res: any = await apiClient.post("/admin/files/sync-metadata", {});
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "মেটাডেটা সিঙ্ক সম্পন্ন হয়েছে।", type: "success" });
        fetchData();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "মেটাডেটা সিঙ্ক করা যায়নি।", type: "error" });
    } finally {
      setIsSyncingMeta(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const formatDate = (isoStr: string | null) => {
    if (!isoStr) return "-";
    try {
      return new Date(isoStr).toLocaleDateString("bn-BD", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 p-3 sm:p-6 max-w-[1600px] w-full mx-auto">
      {/* Toast Feedback */}
      {feedbackMsg && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between text-sm transition-all shadow-sm ${
            feedbackMsg.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            )}
            <span className="font-medium">{feedbackMsg.text}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="text-gray-400 hover:text-gray-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Breadcrumb Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-gray-500 mb-1">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <Link href="/dashboard/ebooks" className="hover:text-[#0b836c]">ডিজিটাল ই-বুক ও স্টোরেজ</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-[#0b836c]">ই-বুক ফাইলসমূহ</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <FileCode className="w-6 h-6 text-[#0b836c]" />
            ই-বুক ফাইল ও স্টোরেজ রেফারেন্স (E-Book Files)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Google Drive Private Vault এবং Server Local Storage-এ সংরক্ষিত এনক্রিপ্টেড PDF ও HTML ফাইলের অডিট।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSyncMetadata}
            disabled={isSyncingMeta || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition shadow-sm disabled:opacity-50"
            title="গুগল ড্রাইভ বা স্টোরেজ থেকে 0 B ফাইলের আসল সাইজ, হ্যাশ ও পেজ সংখ্যা সিঙ্ক করুন"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingMeta ? "animate-spin" : ""}`} />
            {isSyncingMeta ? "সিঙ্ক হচ্ছে..." : "সাইজ ও হ্যাশ সিঙ্ক"}
          </button>
          <button
            onClick={fetchData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
            রিফ্রেশ
          </button>
          <button
            onClick={() => {
              setModalMode("link");
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            নতুন ফাইল যোগ / আপলোড
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">মোট ফাইল রেফারেন্স</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{counts.total} টি</p>
            <span className="text-xs text-[#0b836c] font-medium">নিরাপদ ভল্টে সংরক্ষিত</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#0b836c]/10 text-[#0b836c] flex items-center justify-center">
            <HardDrive className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">PDF ডকুমেন্ট</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{counts.pdf} টি</p>
            <span className="text-xs text-blue-600 font-medium">ক্যানভাস স্ট্রিম রিডার</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">HTML ডিজিটাল ই-বুক</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{counts.html} টি</p>
            <span className="text-xs text-emerald-600 font-medium">Paged.js রেসপন্সিভ রিডার</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <FileCode className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Shared Module Navigation */}
      <EbooksModuleNav counts={{ files: counts.total }} />

      {/* Filter Toolbar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="বইয়ের নাম বা ড্রাইভ আইডি খুঁজুন..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 bg-[#0b836c] hover:bg-[#096e5b] text-white text-xs font-semibold rounded-lg transition"
            >
              সার্চ
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
            >
              <option value="ALL">সকল ফরম্যাট</option>
              <option value="PDF">PDF ডকুমেন্ট</option>
              <option value="HTML">HTML ই-বুক</option>
            </select>

            <select
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
            >
              <option value="ALL">সকল স্টোরেজ</option>
              <option value="google_drive">Google Drive</option>
              <option value="server_local">Server Local</option>
            </select>

            <select
              value={sampleFilter}
              onChange={(e) => setSampleFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
            >
              <option value="ALL">সব ধরন (Full + Sample)</option>
              <option value="false">মূল সম্পূর্ণ বই (Full)</option>
              <option value="true">নমুনা প্রিভিউ (Sample)</option>
            </select>
          </div>
        </div>

        {files.length > 0 && (
          <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 font-semibold text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={files.length > 0 && selectedIds.length === files.length}
                onChange={(e) => setSelectedIds(e.target.checked ? files.map((f) => f.id) : [])}
                className="rounded text-[#0b836c]"
              />
              <span>সব ফাইল নির্বাচন ({files.length})</span>
            </label>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-gray-500">{selectedIds.length} টি নির্বাচিত</span>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  disabled={isBulkDeleting}
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {isBulkDeleting ? "মুছে ফেলা হচ্ছে..." : "নির্বাচিত মুছুন"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Card View (md:hidden) */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
            ফাইল তালিকা লোড হচ্ছে...
          </div>
        ) : files.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400 text-xs">
            কোনো ফাইল রেকর্ড পাওয়া যায়নি।
          </div>
        ) : (
          files.map((file) => {
            const isChecked = selectedIds.includes(file.id);
            return (
              <div
                key={file.id}
                className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${
                  isChecked ? "border-[#0b836c] bg-emerald-50/20" : "border-gray-100"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds((prev) => [...prev, file.id]);
                        else setSelectedIds((prev) => prev.filter((id) => id !== file.id));
                      }}
                      className="mt-1 rounded text-[#0b836c]"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 text-sm truncate">{file.ebook_title}</p>
                      <p className="text-[11px] font-mono text-gray-400 truncate">{file.file_path_or_id || "-"}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${file.is_sample ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                    {file.is_sample ? "নমুনা" : "মূল বই"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold font-mono">{file.file_format}</span>
                  <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-mono">{file.file_size_formatted}</span>
                  <span className="text-gray-500">{file.storage_provider === "google_drive" ? "Google Vault" : "Local"}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                  <span className="text-gray-400">{formatDate(file.uploaded_at)}</span>
                  <div className="flex items-center gap-2">
                    {file.ebook_id && (
                      <a
                        href={`/reader/${file.ebook_id}?file_id=${encodeURIComponent(file.id)}${file.is_sample ? "&sample=true" : ""}&preview=admin`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded bg-[#0b836c]/10 text-[#0b836c] font-semibold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        রিডার
                      </a>
                    )}
                    <button
                      onClick={() => handleDeleteFile(file)}
                      className="px-2.5 py-1 rounded bg-rose-50 text-rose-600 font-semibold"
                    >
                      মুছুন
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Table */}
      <div className="hidden md:block bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-600">
            <thead className="bg-gray-50/75 border-b border-gray-100 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={files.length > 0 && selectedIds.length === files.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? files.map((f) => f.id) : [])}
                    className="rounded text-[#0b836c]"
                  />
                </th>
                <th className="py-3.5 px-4">ই-বুক শিরোনাম</th>
                <th className="py-3.5 px-4">ধরন (Role)</th>
                <th className="py-3.5 px-4">স্টোরেজ ইঞ্জিন</th>
                <th className="py-3.5 px-4">ফরম্যাট</th>
                <th className="py-3.5 px-4">সাইজ</th>
                <th className="py-3.5 px-4">রেফারেন্স / SHA-256</th>
                <th className="py-3.5 px-4">আপলোডের তারিখ</th>
                <th className="py-3.5 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
                    ফাইল তালিকা লোড হচ্ছে...
                  </td>
                </tr>
              ) : files.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400">
                    <FileCode className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    কোনো ফাইল রেকর্ড পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                files.map((file) => {
                  const isChecked = selectedIds.includes(file.id);
                  return (
                  <tr key={file.id} className={`hover:bg-gray-50/80 transition ${isChecked ? "bg-emerald-50/30" : ""}`}>
                    <td className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedIds((prev) => [...prev, file.id]);
                          else setSelectedIds((prev) => prev.filter((id) => id !== file.id));
                        }}
                        className="rounded text-[#0b836c]"
                      />
                    </td>
                    <td className="py-3.5 px-4 font-bold text-gray-900 max-w-xs truncate">
                      {file.ebook_title}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${file.is_sample ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                        {file.is_sample ? "নমুনা প্রিভিউ" : "মূল সম্পূর্ণ বই"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                          file.storage_provider === "google_drive"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-blue-50 text-blue-700 border border-blue-200"
                        }`}
                      >
                        {file.storage_provider === "google_drive" ? "Google Drive Vault" : "Server Local Storage"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                          file.file_format === "HTML"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : "bg-blue-100 text-blue-800 border border-blue-300"
                        }`}
                      >
                        {file.file_format}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-medium text-gray-700">
                      {file.file_size_formatted}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-gray-500 max-w-[180px]" title={file.file_path_or_id}>
                      <div className="truncate">{file.file_path_or_id || "-"}</div>
                      {file.sha256_hash && (
                        <div className="text-[9px] text-gray-400 truncate">sha256: {file.sha256_hash.slice(0, 12)}...</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-gray-500 whitespace-nowrap">
                      {formatDate(file.uploaded_at)}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                      {file.ebook_id && (
                        <a
                          href={`/reader/${file.ebook_id}?file_id=${encodeURIComponent(file.id)}${file.is_sample ? "&sample=true" : ""}&preview=admin`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 text-xs text-[#0b836c] hover:bg-[#0b836c]/10 rounded font-medium transition inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          রিডার
                        </a>
                      )}
                      <button
                        onClick={() => handleDeleteFile(file)}
                        className="px-2 py-1 text-xs text-rose-600 hover:bg-rose-50 rounded font-medium transition inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        মুছুন
                      </button>
                    </td>
                  </tr>
                );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Link / Upload Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-xl border border-gray-100 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <FileCode className="w-5 h-5 text-[#0b836c]" />
                ই-বুক ফাইল সংযুক্তকরণ
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Tabs: Link vs Upload */}
            <div className="flex items-center gap-2 mt-4 p-1 bg-gray-100 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setModalMode("link");
                  setLinkStorageProvider("google_drive");
                }}
                className={`flex-1 py-1.5 rounded-md transition text-center ${
                  modalMode === "link" ? "bg-white text-[#0b836c] shadow-xs" : "text-gray-600"
                }`}
              >
                গুগল ড্রাইভ লিংক / আইডি
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalMode("upload");
                  setLinkStorageProvider("server_local");
                }}
                className={`flex-1 py-1.5 rounded-md transition text-center ${
                  modalMode === "upload" ? "bg-white text-[#0b836c] shadow-xs" : "text-gray-600"
                }`}
              >
                সরাসরি কম্পিউটার থেকে আপলোড
              </button>
            </div>

            <form onSubmit={handleSaveFile} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  ই-বুক নির্বাচন করুন *
                </label>
                <select
                  value={selectedEbookId}
                  onChange={(e) => setSelectedEbookId(e.target.value)}
                  required
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                >
                  <option value="">ই-বুক বাছাই করুন...</option>
                  {ebooks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Role selector */}
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                <label className="block font-bold text-gray-800 mb-1.5">
                  ফাইলের ভূমিকা (File Role) *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLinkIsSample(false)}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      !linkIsSample
                        ? "border-[#0b836c] bg-[#0b836c]/10 text-[#0b836c] font-bold shadow-xs"
                        : "border-gray-200 bg-white text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>মূল সম্পূর্ণ বই</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkIsSample(true)}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      linkIsSample
                        ? "border-amber-500 bg-amber-50 text-amber-800 font-bold shadow-xs"
                        : "border-gray-200 bg-white text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 text-amber-600" />
                    <span>নমুনা প্রিভিউ (Free Sample)</span>
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-gray-500 leading-normal">
                  {linkIsSample
                    ? "💡 এটি ওয়েবসাইট দর্শনার্থীদের জন্য ফ্রন্টএন্ডে বিনামূল্যে 'নমুনা প্রিভিউ' বাটনে প্রদর্শিত হবে।"
                    : "💡 এটি ক্রেতাদের জন্য মূল সুরক্ষিত সম্পূর্ণ বই হিসেবে ব্যবহৃত হবে।"}
                </p>
              </div>

              {modalMode === "link" ? (
                <>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      গুগল ড্রাইভ ফাইল আইডি বা লিংক (Google Drive ID / Share Link) *
                    </label>
                    <input
                      type="text"
                      placeholder="যেমন: 13c9RBhCT6cStykArMA4_vlgBZzJZFBn8 অথবা সম্পূর্ণ ড্রাইভ লিংক"
                      value={linkDriveId}
                      onChange={(e) => setLinkDriveId(e.target.value)}
                      required
                      className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                    />
                    <span className="text-[11px] text-gray-500 mt-1 block">
                      * সম্পূর্ণ Google Drive Share Link পেস্ট করলেও সিস্টেম স্বয়ংক্রিয়ভাবে ID নিষ্কাশন করবে।
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">
                        স্টোরেজ প্রোভাইডার
                      </label>
                      <select
                        value={linkStorageProvider}
                        onChange={(e) => setLinkStorageProvider(e.target.value)}
                        className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                      >
                        <option value="google_drive">Google Drive</option>
                        <option value="server_local">Server Local</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">
                        ফাইলের ধরন (Format)
                      </label>
                      <select
                        value={linkFormat}
                        onChange={(e) => setLinkFormat(e.target.value)}
                        className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                      >
                        <option value="auto">স্বয়ংক্রিয় শনাক্তকরণ (Auto-Detect)</option>
                        <option value="pdf">PDF ডকুমেন্ট</option>
                        <option value="html">HTML ই-বুক</option>
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      ফাইল নির্বাচন করুন (.pdf বা .html) *
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.html,.htm"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                      required
                      className="w-full text-sm border border-gray-200 rounded-lg p-2 text-gray-800 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#0b836c]/10 file:text-[#0b836c] hover:file:bg-[#0b836c]/20"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      স্টোরেজ ভল্ট (Storage Target)
                    </label>
                    <select
                      value={linkStorageProvider}
                      onChange={(e) => setLinkStorageProvider(e.target.value)}
                      className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                    >
                      <option value="server_local">Server Local Storage (AES-256)</option>
                      <option value="google_drive">Google Drive Private Vault</option>
                    </select>
                  </div>
                  <span className="text-[11px] text-gray-500 block">
                    * সরাসরি আপলোডকৃত ফাইল নির্বাচিত সুরক্ষিত এনক্রিপ্টেড ভল্টে সংরক্ষিত হবে।
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? "প্রসেস হচ্ছে..." : modalMode === "link" ? "লিংক সংযুক্ত করুন" : "ফাইল আপলোড করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
