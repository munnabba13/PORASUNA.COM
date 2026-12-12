"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Compass,
  Search,
  BookOpen,
  ChevronRight,
  TrendingUp,
  RefreshCw,
  Trash2,
  CheckCircle2,
  X,
  AlertTriangle,
  Monitor,
  ExternalLink,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import EbooksModuleNav from "@/components/dashboard/ebooks/EbooksModuleNav";

interface ProgressItem {
  id: string;
  user_id: string;
  user_email: string;
  user_phone: string;
  user_name: string;
  ebook_id: string;
  ebook_title: string;
  last_read_page: number;
  total_pages: number;
  scroll_offset_ratio?: number;
  reading_percentage: number;
  last_device_name: string;
  updated_at: string | null;
}

interface EBookOption {
  id: string;
  title: string;
}

export default function EbookProgressPage() {
  const [records, setRecords] = useState<ProgressItem[]>([]);
  const [ebooks, setEbooks] = useState<EBookOption[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [ebookFilter, setEbookFilter] = useState("ALL");
  const [completionFilter, setCompletionFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkResetting, setIsBulkResetting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const fetchProgress = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (searchQuery.trim()) q.append("search", searchQuery.trim());
      if (ebookFilter !== "ALL") q.append("ebook_id", ebookFilter);
      if (completionFilter !== "ALL") q.append("completion", completionFilter);

      const [progRes, booksRes]: any = await Promise.all([
        apiClient.get(`/admin/progress${q.toString() ? `?${q.toString()}` : ""}`),
        apiClient.get("/admin/ebooks"),
      ]);

      if (progRes?.success && progRes.data) {
        setRecords(progRes.data.records || []);
        setTotalCount(progRes.data.total_count ?? (progRes.data.records || []).length);
      }
      if (booksRes?.success && booksRes.data) {
        setEbooks(
          (booksRes.data.ebooks || []).map((b: any) => ({
            id: b.id,
            title: b.title,
          }))
        );
      }
    } catch (err) {
      console.error("Failed to load reading progress:", err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, ebookFilter, completionFilter]);

  useEffect(() => {
    fetchProgress();
  }, [ebookFilter, completionFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchProgress();
  };

  const handleResetProgress = async (item: ProgressItem) => {
    if (!confirm(`আপনি কি নিশ্চিত যে '${item.user_name}' এর '${item.ebook_title}' বইয়ের রিডিং প্রগ্রেস রেকর্ড রিসেট করতে চান?`)) return;
    try {
      const res: any = await apiClient.delete(`/admin/progress/${item.id}`);
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "প্রগ্রেস রেকর্ড রিসেট করা হয়েছে।", type: "success" });
        setSelectedIds((prev) => prev.filter((id) => id !== item.id));
        fetchProgress();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "রিসেট ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const handleBulkReset = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`নির্বাচিত ${selectedIds.length} টি রিডিং প্রগ্রেস রেকর্ড রিসেট করতে চান?`)) return;
    setIsBulkResetting(true);
    try {
      const res: any = await apiClient.post("/admin/progress/bulk-reset", { ids: selectedIds });
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "প্রগ্রেস রেকর্ড রিসেট করা হয়েছে।", type: "success" });
        setSelectedIds([]);
        fetchProgress();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "বাল্ক রিসেট ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setIsBulkResetting(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const formatDate = (isoStr: string | null) => {
    if (!isoStr) return "-";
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

  const getReaderUrl = (bookId: string) => `/reader/${bookId}`;

  const avgCompletion = records.length
    ? (records.reduce((acc, curr) => acc + curr.reading_percentage, 0) / records.length).toFixed(1)
    : "0.0";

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
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span className="font-medium">{feedbackMsg.text}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="text-gray-400 hover:text-gray-600 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Breadcrumb Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-xl border border-gray-100 shadow-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-gray-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <Link href="/dashboard/ebooks" className="hover:text-[#0b836c]">ডিজিটাল ই-বুক ও স্টোরেজ</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span className="text-[#0b836c]">রিডিং প্রগ্রেস রেকর্ডসমূহ</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Compass className="w-5 h-5 sm:w-6 sm:h-6 text-[#0b836c] shrink-0" />
            <span className="truncate">রিডিং প্রগ্রেস ও লার্নিং অ্যানালিটিক্স</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            শিক্ষার্থীদের রিয়েল-টাইম বই পড়ার পৃষ্ঠা নম্বর, অগ্রগতি শতাংশ ও সর্বশেষ ব্যবহৃত ডিভাইস ট্র্যাকিং।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchProgress}
            disabled={loading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
            রিফ্রেশ
          </button>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">মোট সক্রিয় পাঠক রেকর্ড</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{totalCount} টি</p>
            <span className="text-xs text-[#0b836c] font-medium">রিয়েল-টাইম স্টেট সিঙ্ক</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#0b836c]/10 text-[#0b836c] flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">গড় রিডিং সমাপ্তি হার</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{avgCompletion}%</p>
            <span className="text-xs text-emerald-600 font-medium">শিক্ষার্থীদের পাঠ সক্রিয়তা</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">মাল্টি-ডিভাইস সিঙ্ক</p>
            <p className="text-lg font-bold text-indigo-600 mt-1">ল্যাপটপ ও মোবাইল</p>
            <span className="text-xs text-indigo-600 font-medium">স্মার্ট অটো-রিস্যুম</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Monitor className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Shared Module Navigation */}
      <EbooksModuleNav counts={{ progress: totalCount }} />

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="relative w-full lg:w-80 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="শিক্ষার্থীর নাম, ইমেইল বা ডিভাইস..."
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

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
            <select
              value={ebookFilter}
              onChange={(e) => setEbookFilter(e.target.value)}
              className="flex-1 sm:flex-none text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium max-w-[220px] focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
            >
              <option value="ALL">সকল ই-বুক</option>
              {ebooks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>

            <select
              value={completionFilter}
              onChange={(e) => setCompletionFilter(e.target.value)}
              className="flex-1 sm:flex-none text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
            >
              <option value="ALL">সকল অগ্রগতি</option>
              <option value="completed">সম্পন্ন (৯০%+)</option>
              <option value="in_progress">চলমান (১% - ৮৯%)</option>
              <option value="started">প্রাথমিক (০% - ১০%)</option>
            </select>
          </div>
        </div>

        {records.length > 0 && (
          <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 font-semibold text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={records.length > 0 && selectedIds.length === records.length}
                onChange={(e) => setSelectedIds(e.target.checked ? records.map((r) => r.id) : [])}
                className="rounded text-[#0b836c]"
              />
              <span>সব রেকর্ড নির্বাচন ({records.length})</span>
            </label>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-gray-500">{selectedIds.length} টি নির্বাচিত</span>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBulkReset}
                  disabled={isBulkResetting}
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {isBulkResetting ? "রিসেট হচ্ছে..." : "নির্বাচিত রিসেট করুন"}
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
            প্রগ্রেস ডাটা লোড হচ্ছে...
          </div>
        ) : records.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400 text-xs">
            কোনো রিডিং প্রগ্রেস রেকর্ড পাওয়া যায়নি।
          </div>
        ) : (
          records.map((r) => {
            const isChecked = selectedIds.includes(r.id);
            return (
              <div
                key={r.id}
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
                        if (e.target.checked) setSelectedIds((prev) => [...prev, r.id]);
                        else setSelectedIds((prev) => prev.filter((id) => id !== r.id));
                      }}
                      className="mt-1 rounded text-[#0b836c]"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 text-sm truncate">{r.user_name}</p>
                      <p className="text-[11px] font-mono text-gray-500 truncate">{r.user_email}</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#0b836c]/10 text-[#0b836c] font-mono font-bold text-[11px] shrink-0">
                    {r.reading_percentage}%
                  </span>
                </div>
                <p className="text-xs font-semibold text-gray-800 truncate">{r.ebook_title}</p>
                <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#0b836c] h-full rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, r.reading_percentage))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between pt-1.5 text-[11px] text-gray-500">
                  <span>পৃষ্ঠা {r.last_read_page}/{r.total_pages} • {r.last_device_name}</span>
                  <div className="flex items-center gap-1.5">
                    <a
                      href={getReaderUrl(r.ebook_id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded bg-[#0b836c]/10 text-[#0b836c] font-semibold inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      বই
                    </a>
                    <button
                      onClick={() => handleResetProgress(r)}
                      className="px-2.5 py-1 rounded bg-rose-50 text-rose-600 font-semibold"
                    >
                      রিসেট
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
                    checked={records.length > 0 && selectedIds.length === records.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? records.map((r) => r.id) : [])}
                    className="rounded text-[#0b836c]"
                  />
                </th>
                <th className="py-3.5 px-4">শিক্ষার্থী / পাঠক</th>
                <th className="py-3.5 px-4">ই-বুকের শিরোনাম</th>
                <th className="py-3.5 px-4">সর্বশেষ পৃষ্ঠা</th>
                <th className="py-3.5 px-4">সম্পূর্ণতার অগ্রগতি</th>
                <th className="py-3.5 px-4">ডিভাইস</th>
                <th className="py-3.5 px-4">সর্বশেষ পড়ার সময়</th>
                <th className="py-3.5 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
                    প্রগ্রেস ডাটা লোড হচ্ছে...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    <Compass className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    কোনো রিডিং প্রগ্রেস রেকর্ড পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                records.map((r) => {
                  const isChecked = selectedIds.includes(r.id);
                  return (
                    <tr key={r.id} className={`hover:bg-gray-50/80 transition ${isChecked ? "bg-emerald-50/30" : ""}`}>
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedIds((prev) => [...prev, r.id]);
                            else setSelectedIds((prev) => prev.filter((id) => id !== r.id));
                          }}
                          className="rounded text-[#0b836c]"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-gray-900">{r.user_name}</p>
                        <p className="text-gray-500 font-mono text-[11px]">{r.user_email}</p>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-gray-900 max-w-xs truncate">
                        {r.ebook_title}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-gray-700">
                        পৃষ্ঠা {r.last_read_page} / {r.total_pages}
                      </td>
                      <td className="py-3.5 px-4 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-100 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-[#0b836c] h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(100, Math.max(0, r.reading_percentage))}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-[11px] text-gray-700">
                            {r.reading_percentage}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-gray-600 font-medium">
                        {r.last_device_name}
                      </td>
                      <td className="py-3.5 px-4 text-gray-500 whitespace-nowrap">
                        {formatDate(r.updated_at)}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                        <a
                          href={getReaderUrl(r.ebook_id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 text-xs text-[#0b836c] hover:bg-[#0b836c]/10 rounded font-medium transition inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          রিডার
                        </a>
                        <button
                          onClick={() => handleResetProgress(r)}
                          className="px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50 rounded font-medium transition inline-flex items-center gap-1"
                          title="প্রগ্রেস রিসেট করুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          রিসেট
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
    </div>
  );
}
