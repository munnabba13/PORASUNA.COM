"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  KeyRound,
  Search,
  Plus,
  UserCheck,
  Calendar,
  ShieldAlert,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Clock,
  BookOpen,
  RefreshCw,
  Trash2,
  X,
  AlertTriangle,
  DownloadCloud,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import EbooksModuleNav from "@/components/dashboard/ebooks/EbooksModuleNav";

interface EntitlementItem {
  id: string;
  user_id: string;
  user_email: string;
  user_phone: string;
  user_name: string;
  ebook_id: string;
  ebook_title: string;
  order_number: string;
  is_download_allowed: boolean;
  status: "ACTIVE" | "REVOKED";
  granted_at: string | null;
  revoked_at: string | null;
}

interface UserOption {
  id: string;
  email: string;
  name: string;
}

interface EBookOption {
  id: string;
  title: string;
}

export default function EbookEntitlementsPage() {
  const [entitlements, setEntitlements] = useState<EntitlementItem[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [ebooks, setEbooks] = useState<EBookOption[]>([]);
  const [counts, setCounts] = useState({ total: 0, active: 0, revoked: 0 });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [ebookFilter, setEbookFilter] = useState("ALL");
  const [downloadFilter, setDownloadFilter] = useState("ALL");

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Modal State for Grant Access
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalUserId, setModalUserId] = useState("");
  const [modalEbookId, setModalEbookId] = useState("");
  const [modalDownloadAllowed, setModalDownloadAllowed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Feedback Notification
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (searchQuery.trim()) q.append("search", searchQuery.trim());
      if (statusFilter !== "ALL") q.append("status", statusFilter);
      if (ebookFilter !== "ALL") q.append("ebook_id", ebookFilter);
      if (downloadFilter !== "ALL") q.append("is_download_allowed", downloadFilter);

      const [entRes, usersRes, booksRes]: any = await Promise.all([
        apiClient.get(`/admin/entitlements${q.toString() ? `?${q.toString()}` : ""}`),
        apiClient.get("/admin/users"),
        apiClient.get("/admin/ebooks"),
      ]);

      if (entRes?.success && entRes.data) {
        setEntitlements(entRes.data.entitlements || []);
        if (entRes.data.counts) setCounts(entRes.data.counts);
      }
      if (usersRes?.success && usersRes.data) {
        const uList = (usersRes.data.users || []).map((u: any) => ({
          id: u.id,
          email: u.email,
          name: u.first_name ? `${u.first_name} ${u.last_name || ""}`.trim() : u.email.split("@")[0],
        }));
        setUsers(uList);
        if (uList.length && !modalUserId) setModalUserId(uList[0].id);
      }
      if (booksRes?.success && booksRes.data) {
        const bList = (booksRes.data.ebooks || []).map((b: any) => ({
          id: b.id,
          title: b.title,
        }));
        setEbooks(bList);
        if (bList.length && !modalEbookId) setModalEbookId(bList[0].id);
      }
    } catch (err) {
      console.error("Failed to load entitlements:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [statusFilter, ebookFilter, downloadFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchData();
  };

  // Grant Entitlement
  const handleGrantEntitlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalUserId || !modalEbookId) {
      setFeedbackMsg({ text: "অনুগ্রহ করে শিক্ষার্থী এবং ই-বুক নির্বাচন করুন।", type: "error" });
      return;
    }
    setIsSubmitting(true);
    try {
      const res: any = await apiClient.post("/admin/entitlements", {
        user_id: modalUserId,
        ebook_id: modalEbookId,
        is_download_allowed: modalDownloadAllowed,
        status: "ACTIVE",
      });
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "লাইব্রেরি অধিকার সফলভাবে প্রদান করা হয়েছে।", type: "success" });
        setIsModalOpen(false);
        fetchData();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "অধিকার প্রদানে ত্রুটি হয়েছে।", type: "error" });
    } finally {
      setIsSubmitting(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  // Toggle Status (Revoke / Activate)
  const handleToggleStatus = async (item: EntitlementItem) => {
    try {
      const res: any = await apiClient.post(`/admin/entitlements/${item.id}/toggle-status`);
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "স্ট্যাটাস পরিবর্তন হয়েছে।", type: "success" });
        fetchData();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "অপারেশন ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  // Toggle Download Permission
  const handleToggleDownload = async (item: EntitlementItem) => {
    try {
      const res: any = await apiClient.post(`/admin/entitlements/${item.id}/toggle-download`);
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "ডাউনলোড পারমিশন পরিবর্তন হয়েছে।", type: "success" });
        fetchData();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "অপারেশন ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  // Delete Entitlement
  const handleDeleteEntitlement = async (item: EntitlementItem) => {
    if (!confirm(`আপনি কি নিশ্চিত যে '${item.user_email}' এর '${item.ebook_title}' পড়ার রেকর্ড মুছে ফেলতে চান?`)) return;
    try {
      const res: any = await apiClient.delete(`/admin/entitlements/${item.id}`);
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "রেকর্ড মুছে ফেলা হয়েছে।", type: "success" });
        fetchData();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "মুছে ফেলা সম্ভব হয়নি।", type: "error" });
    } finally {
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  // Bulk Actions
  const handleBulkAction = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    if (bulkAction === "delete" && !confirm(`নির্বাচিত ${selectedIds.length} টি অধিকার রেকর্ড মুছে ফেলতে চান?`)) return;
    setIsBulkRunning(true);
    try {
      const res: any = await apiClient.post("/admin/entitlements/bulk-action", {
        entitlement_ids: selectedIds,
        action: bulkAction,
      });
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "বাল্ক অ্যাকশন সফল হয়েছে।", type: "success" });
        setSelectedIds([]);
        setBulkAction("");
        fetchData();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setIsBulkRunning(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(entitlements.map((e) => e.id));
    } else {
      setSelectedIds([]);
    }
  };

  const formatDate = (isoStr: string | null) => {
    if (!isoStr) return "-";
    try {
      return new Date(isoStr).toLocaleDateString("bn-BD", {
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
            <span className="text-[#0b836c]">বই পড়ার লাইব্রেরি অধিকারসমূহ</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <KeyRound className="w-6 h-6 text-[#0b836c]" />
            বই পড়ার লাইব্রেরি অধিকারসমূহ (Book Entitlements)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            শিক্ষার্থীদের ক্রয়কৃত ডিজিটাল ই-বুক রিডিং পারমিশন, লাইব্রেরি লাইসেন্স ও ডাউনলোড অধিকার নিয়ন্ত্রণ।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
            রিফ্রেশ
          </button>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            লাইব্রেরি এক্সেস প্রদান করুন
          </button>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">মোট লাইব্রেরি বরাদ্দ</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{counts.total} টি</p>
            <span className="text-xs text-[#0b836c] font-medium">শিক্ষার্থীদের লাইব্রেরি ভল্ট</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#0b836c]/10 text-[#0b836c] flex items-center justify-center">
            <KeyRound className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">সক্রিয় পড়ার অধিকার</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{counts.active} টি</p>
            <span className="text-xs text-emerald-600 font-medium">তাত্ক্ষণিক রিডিং সক্রিয়</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">বাতিল / প্রত্যাহারকৃত</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">{counts.revoked} টি</p>
            <span className="text-xs text-rose-600 font-medium">রিফান্ড বা সাপোর্ট লক</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <XCircle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Shared Module Navigation */}
      <EbooksModuleNav counts={{ entitlements: counts.total }} />

      {/* Filter and Bulk Action Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ইউজার ইমেইল, ফোন বা বই দিয়ে খুঁজুন..."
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

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-end">
          <select
            value={ebookFilter}
            onChange={(e) => setEbookFilter(e.target.value)}
            className="text-xs border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 font-medium max-w-[200px] focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
          >
            <option value="ALL">সকল ই-বুক</option>
            {ebooks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
          >
            <option value="ALL">সকল স্ট্যাটাস (All)</option>
            <option value="ACTIVE">সক্রিয় (Active)</option>
            <option value="REVOKED">বাতিল (Revoked)</option>
          </select>

          <select
            value={downloadFilter}
            onChange={(e) => setDownloadFilter(e.target.value)}
            className="text-xs border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
          >
            <option value="ALL">ডাউনলোড (সব)</option>
            <option value="true">ডাউনলোড অনুমোদিত</option>
            <option value="false">শুধুমাত্র রিডার</option>
          </select>

          <div className="flex flex-wrap items-center gap-1.5 border border-gray-200 rounded-lg px-2.5 py-1.5 bg-gray-50 w-full sm:w-auto">
            <span className="text-xs text-gray-500 whitespace-nowrap">কাজ:</span>
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              className="flex-1 sm:flex-none text-xs bg-transparent border-0 font-medium text-gray-800 focus:outline-none"
            >
              <option value="">- অ্যাকশন নির্বাচন করুন -</option>
              <option value="activate">সক্রিয় করুন (Active)</option>
              <option value="revoke">বাতিল করুন (Revoke)</option>
              <option value="allow_download">ডাউনলোড অনুমতি দিন</option>
              <option value="deny_download">ডাউনলোড বন্ধ করুন</option>
              <option value="delete">মুছে ফেলুন (Delete)</option>
            </select>
            <button
              onClick={handleBulkAction}
              disabled={!bulkAction || selectedIds.length === 0 || isBulkRunning}
              className="px-3 py-1 bg-[#0b836c] hover:bg-[#075e59] disabled:opacity-40 text-white text-xs font-bold rounded transition cursor-pointer"
            >
              {isBulkRunning ? "চলছে..." : "প্রয়োগ করুন"}
            </button>
            <span className="text-[11px] text-gray-500 font-mono ml-1">
              {selectedIds.length}/{entitlements.length} নির্বাচিত
            </span>
          </div>
        </div>
      </div>

      {/* Mobile Card View (md:hidden) */}
      <div className="md:hidden space-y-3">
        {entitlements.length > 0 && (
          <div className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-gray-100 shadow-xs text-xs">
            <label className="flex items-center gap-2 font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={entitlements.length > 0 && selectedIds.length === entitlements.length}
                onChange={(e) => handleSelectAll(e.target.checked)}
                className="rounded text-[#0b836c]"
              />
              <span>সব নির্বাচন করুন ({entitlements.length})</span>
            </label>
            {selectedIds.length > 0 && (
              <span className="text-[#0b836c] font-bold">{selectedIds.length} টি নির্বাচিত</span>
            )}
          </div>
        )}
        {loading ? (
          <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
            অধিকার রেকর্ড লোড হচ্ছে...
          </div>
        ) : entitlements.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400 text-xs">
            কোনো লাইব্রেরি অধিকার পাওয়া যায়নি।
          </div>
        ) : (
          entitlements.map((item) => {
            const isChecked = selectedIds.includes(item.id);
            return (
            <div key={item.id} className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${isChecked ? "border-[#0b836c] bg-emerald-50/20" : "border-gray-100"}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedIds((prev) => [...prev, item.id]);
                      else setSelectedIds((prev) => prev.filter((id) => id !== item.id));
                    }}
                    className="mt-1 rounded text-[#0b836c]"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900 text-sm truncate">{item.user_name}</p>
                    <p className="text-[11px] font-mono text-gray-500 truncate">{item.user_email}</p>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${item.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                  {item.status}
                </span>
              </div>
              <p className="text-xs font-semibold text-gray-800 truncate">{item.ebook_title}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
                <button
                  type="button"
                  onClick={() => handleToggleDownload(item)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${item.is_download_allowed ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-gray-100 text-gray-600"}`}
                >
                  {item.is_download_allowed ? "ডাউনলোড: অনুমোদিত" : "ডাউনলোড: বন্ধ"}
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleToggleStatus(item)}
                    className={`px-2.5 py-1 rounded font-semibold ${item.status === "ACTIVE" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}
                  >
                    {item.status === "ACTIVE" ? "বাতিল" : "সক্রিয়"}
                  </button>
                  <button
                    onClick={() => handleDeleteEntitlement(item)}
                    className="px-2 py-1 rounded bg-rose-50 text-rose-600 font-semibold"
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
                    checked={entitlements.length > 0 && selectedIds.length === entitlements.length}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                  />
                </th>
                <th className="py-3.5 px-4">ব্যবহারকারী (USER)</th>
                <th className="py-3.5 px-4">ই-বুকের নাম (EBOOK)</th>
                <th className="py-3.5 px-4 font-mono">অর্ডার নম্বর</th>
                <th className="py-3.5 px-4 text-center">ডাউনলোড পারমিশন</th>
                <th className="py-3.5 px-4 text-center">স্ট্যাটাস</th>
                <th className="py-3.5 px-4">বরাদ্দের তারিখ</th>
                <th className="py-3.5 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
                    অধিকার রেকর্ড লোড হচ্ছে...
                  </td>
                </tr>
              ) : entitlements.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    <KeyRound className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    কোনো লাইব্রেরি অধিকার পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                entitlements.map((item) => {
                  const isChecked = selectedIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-gray-50/80 transition ${isChecked ? "bg-emerald-50/30" : ""}`}
                    >
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds((prev) => [...prev, item.id]);
                            } else {
                              setSelectedIds((prev) => prev.filter((id) => id !== item.id));
                            }
                          }}
                          className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-gray-900">{item.user_name}</p>
                        <p className="text-gray-500 font-mono text-[11px]">{item.user_email}</p>
                        <span className="text-[10px] text-gray-400 font-mono">{item.user_phone}</span>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-gray-900 max-w-xs truncate">
                        {item.ebook_title}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-gray-600 text-[11px]">
                        {item.order_number}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleDownload(item)}
                          title="ডাউনলোড পারমিশন পরিবর্তন করতে ক্লিক করুন"
                        >
                          {item.is_download_allowed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded font-semibold border border-emerald-200 transition">
                              অনুমোদিত
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded font-medium transition">
                              শুধুমাত্র রিডার
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleToggleStatus(item)}
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold transition ${
                            item.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-rose-100 text-rose-800 hover:bg-rose-200"
                          }`}
                          title="স্ট্যাটাস পরিবর্তন করতে ক্লিক করুন"
                        >
                          {item.status === "ACTIVE" ? "সক্রিয় (Active)" : "বাতিল (Revoked)"}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-gray-500 whitespace-nowrap">
                        {formatDate(item.granted_at)}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                        <button
                          onClick={() => handleToggleStatus(item)}
                          className="px-2 py-1 text-xs text-[#0b836c] hover:bg-[#0b836c]/10 rounded font-medium transition"
                        >
                          {item.status === "ACTIVE" ? "বাতিল করুন" : "সক্রিয় করুন"}
                        </button>
                        <button
                          onClick={() => handleDeleteEntitlement(item)}
                          className="px-2 py-1 text-xs text-rose-600 hover:bg-rose-50 rounded font-medium transition"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline mr-0.5" />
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

      {/* Grant Access Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-gray-100 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#0b836c]" />
                নতুন লাইব্রেরি অধিকার প্রদান
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGrantEntitlement} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  শিক্ষার্থী / ব্যবহারকারী নির্বাচন করুন *
                </label>
                <select
                  value={modalUserId}
                  onChange={(e) => setModalUserId(e.target.value)}
                  required
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                >
                  <option value="">ব্যবহারকারী বাছাই করুন...</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  ই-বুক নির্বাচন করুন *
                </label>
                <select
                  value={modalEbookId}
                  onChange={(e) => setModalEbookId(e.target.value)}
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

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="down_allowed"
                  checked={modalDownloadAllowed}
                  onChange={(e) => setModalDownloadAllowed(e.target.checked)}
                  className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                />
                <label htmlFor="down_allowed" className="text-gray-800 font-medium">
                  ডাউনলোড অধিকার দিন (অফলাইন PDF কপি ডাউনলোডের সুযোগ)
                </label>
              </div>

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
                  {isSubmitting ? "সংরক্ষণ হচ্ছে..." : "অধিকার প্রদান করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
