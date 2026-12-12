"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  Search,
  Plus,
  BookOpen,
  DollarSign,
  Award,
  ChevronRight,
  Mail,
  Phone,
  Edit,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  X,
  AlertTriangle,
  UserCheck,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import EbooksModuleNav from "@/components/dashboard/ebooks/EbooksModuleNav";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import { CoverImageInput } from "@/components/dashboard/ebooks/CoverImageInput";

interface AuthorItem {
  id: string;
  name: string;
  slug: string;
  bio: string;
  avatar_url: string;
  is_active: boolean;
  ebooks_count: number;
  created_at: string | null;
}

export default function EbookAuthorsPage() {
  const [authors, setAuthors] = useState<AuthorItem[]>([]);
  const [counts, setCounts] = useState({ total: 0, active: 0 });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("ALL");

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAuthor, setEditingAuthor] = useState<AuthorItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formBio, setFormBio] = useState("");
  const [formAvatarUrl, setFormAvatarUrl] = useState("");
  const [formIsActive, setFormIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Feedback Notification
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const fetchAuthors = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (searchQuery.trim()) q.append("search", searchQuery.trim());
      if (activeFilter === "ACTIVE") q.append("is_active", "true");
      if (activeFilter === "INACTIVE") q.append("is_active", "false");

      const res: any = await apiClient.get(`/admin/authors${q.toString() ? `?${q.toString()}` : ""}`);
      if (res?.success && res.data) {
        setAuthors(res.data.authors || []);
        if (res.data.counts) setCounts(res.data.counts);
      }
    } catch (err) {
      console.error("Failed to load authors:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuthors();
  }, [activeFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAuthors();
  };

  const openAddModal = () => {
    setEditingAuthor(null);
    setFormName("");
    setFormSlug("");
    setFormBio("");
    setFormAvatarUrl("");
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (author: AuthorItem) => {
    setEditingAuthor(author);
    setFormName(author.name);
    setFormSlug(author.slug);
    setFormBio(author.bio);
    setFormAvatarUrl(author.avatar_url);
    setFormIsActive(author.is_active);
    setIsModalOpen(true);
  };

  const handleSaveAuthor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFeedbackMsg({ text: "লেখকের নাম আবশ্যক।", type: "error" });
      return;
    }
    setIsSubmitting(true);
    try {
      if (editingAuthor) {
        const res: any = await apiClient.patch(`/admin/authors/${editingAuthor.id}`, {
          name: formName.trim(),
          slug: formSlug.trim() || undefined,
          bio: formBio.trim(),
          avatar_url: formAvatarUrl.trim(),
          is_active: formIsActive,
        });
        if (res?.success) {
          setFeedbackMsg({ text: res.data?.message || "লেখক তথ্য আপডেট হয়েছে।", type: "success" });
          setIsModalOpen(false);
          fetchAuthors();
        }
      } else {
        const res: any = await apiClient.post("/admin/authors", {
          name: formName.trim(),
          slug: formSlug.trim() || undefined,
          bio: formBio.trim(),
          avatar_url: formAvatarUrl.trim(),
          is_active: formIsActive,
        });
        if (res?.success) {
          setFeedbackMsg({ text: res.data?.message || "নতুন লেখক প্রোফাইল তৈরি হয়েছে।", type: "success" });
          setIsModalOpen(false);
          fetchAuthors();
        }
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "অপারেশন ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setIsSubmitting(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const handleDeleteAuthor = async (author: AuthorItem) => {
    if (!confirm(`আপনি কি নিশ্চিত যে '${author.name}' এর প্রোফাইল মুছে ফেলতে চান?`)) return;
    try {
      const res: any = await apiClient.delete(`/admin/authors/${author.id}`);
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "লেখক প্রোফাইল মুছে ফেলা হয়েছে।", type: "success" });
        setSelectedIds((prev) => prev.filter((id) => id !== author.id));
        fetchAuthors();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "মুছে ফেলা সম্ভব হয়নি।", type: "error" });
    } finally {
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const handleToggleActive = async (author: AuthorItem) => {
    try {
      const res: any = await apiClient.patch(`/admin/authors/${author.id}`, {
        is_active: !author.is_active,
      });
      if (res?.success) {
        setFeedbackMsg({
          text: !author.is_active ? "লেখক প্রোফাইল সক্রিয় করা হয়েছে।" : "লেখক প্রোফাইল নিষ্ক্রিয় করা হয়েছে।",
          type: "success",
        });
        fetchAuthors();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  const handleBulkAction = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    if (bulkAction === "delete" && !confirm(`নির্বাচিত ${selectedIds.length} জন লেখক প্রোফাইল মুছে ফেলতে চান?`)) return;
    setIsBulkRunning(true);
    try {
      const res: any = await apiClient.post("/admin/authors/bulk-action", {
        author_ids: selectedIds,
        action: bulkAction,
      });
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "বাল্ক অ্যাকশন সম্পন্ন হয়েছে।", type: "success" });
        setSelectedIds([]);
        setBulkAction("");
        fetchAuthors();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setIsBulkRunning(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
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
            <span className="text-[#0b836c]">ই-বুক লেখকবৃন্দ</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-[#0b836c]" />
            ই-বুক লেখক ও শিক্ষকমণ্ডলী (E-Book Authors)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            ডিজিটাল কন্টেন্ট প্রণেতা, শিক্ষক ও পাবলিশারদের প্রোফাইল, প্রকাশনা এবং রয়্যালটি রেকর্ড।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchAuthors}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
            রিফ্রেশ
          </button>
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            নতুন লেখক যোগ করুন
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">মোট লেখক ও শিক্ষক</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{counts.total} জন</p>
            <span className="text-xs text-[#0b836c] font-medium">নিবন্ধিত কন্টেন্ট ক্রিয়েটর</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#0b836c]/10 text-[#0b836c] flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">সক্রিয় প্রোফাইল</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{counts.active} জন</p>
            <span className="text-xs text-emerald-600 font-medium">ক্যাটালগে প্রদর্শিত</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">রয়্যালটি মডেল</p>
            <p className="text-lg font-bold text-gray-900 mt-1">স্বয়ংক্রিয় হিসাব</p>
            <span className="text-xs text-indigo-600 font-medium">পাবলিশার ড্যাশবোর্ড সংযুক্ত</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Shared Module Navigation */}
      <EbooksModuleNav counts={{ authors: counts.total }} />

      {/* Filter & Bulk Action Toolbar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="লেখকের নাম বা পরিচিতি দিয়ে খুঁজুন..."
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

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-between md:justify-end">
            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
            >
              <option value="ALL">সকল স্ট্যাটাস (All)</option>
              <option value="ACTIVE">সক্রিয় (Active)</option>
              <option value="INACTIVE">নিষ্ক্রিয় (Inactive)</option>
            </select>

            <div className="flex flex-wrap items-center gap-1.5 border border-gray-200 rounded-lg px-2.5 py-1 bg-gray-50">
              <span className="text-xs text-gray-500">কাজ:</span>
              <select
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                className="text-xs bg-transparent border-0 font-medium text-gray-800 focus:outline-none"
              >
                <option value="">- অ্যাকশন -</option>
                <option value="activate">সক্রিয় করুন</option>
                <option value="deactivate">নিষ্ক্রিয় করুন</option>
                <option value="delete">মুছে ফেলুন</option>
              </select>
              <button
                onClick={handleBulkAction}
                disabled={!bulkAction || selectedIds.length === 0 || isBulkRunning}
                className="px-2.5 py-1 bg-[#0b836c] hover:bg-[#075e59] disabled:opacity-40 text-white text-xs font-bold rounded transition cursor-pointer"
              >
                {isBulkRunning ? "..." : "প্রয়োগ"}
              </button>
            </div>
          </div>
        </div>

        {authors.length > 0 && (
          <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
            <label className="inline-flex items-center gap-2 font-semibold text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={authors.length > 0 && selectedIds.length === authors.length}
                onChange={(e) => setSelectedIds(e.target.checked ? authors.map((a) => a.id) : [])}
                className="rounded text-[#0b836c]"
              />
              <span>সব লেখক নির্বাচন করুন ({authors.length})</span>
            </label>
            <span className="font-mono text-[11px] text-gray-500">{selectedIds.length} / {authors.length} নির্বাচিত</span>
          </div>
        )}
      </div>

      {/* Authors Grid */}
      {loading ? (
        <div className="p-12 text-center text-gray-400 text-sm bg-white rounded-xl border border-gray-100">
          <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
          লেখক তালিকা লোড হচ্ছে...
        </div>
      ) : authors.length === 0 ? (
        <div className="p-12 text-center text-gray-400 text-sm bg-white rounded-xl border border-gray-100">
          <Users className="w-8 h-8 text-gray-300 mx-auto mb-2" />
          কোনো লেখক পাওয়া যায়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {authors.map((author) => {
            const isChecked = selectedIds.includes(author.id);
            return (
            <div
              key={author.id}
              className={`bg-white rounded-xl border shadow-sm hover:shadow-md transition p-4 sm:p-6 flex flex-col justify-between ${
                isChecked ? "border-[#0b836c] ring-1 ring-[#0b836c]/20" : "border-gray-100"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds((prev) => [...prev, author.id]);
                        else setSelectedIds((prev) => prev.filter((id) => id !== author.id));
                      }}
                      className="rounded text-[#0b836c] shrink-0"
                    />
                    <SafeCoverImage
                      src={author.avatar_url}
                      alt={author.name}
                      className="w-12 h-12 rounded-full object-cover border border-[#0b836c]/30 shrink-0"
                      fallback={
                        <div className="w-12 h-12 rounded-full bg-[#0b836c]/10 text-[#0b836c] font-bold flex items-center justify-center text-sm shadow-xs border border-[#0b836c]/20 shrink-0">
                          {author.name?.slice(0, 2) || "AU"}
                        </div>
                      }
                    />
                    <div className="min-w-0">
                      <h3 className="font-bold text-gray-900 text-base truncate">{author.name}</h3>
                      <p className="text-xs text-gray-500 font-mono truncate">@{author.slug}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(author)}
                    title="স্ট্যাটাস পরিবর্তন করতে ক্লিক করুন"
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 transition ${
                      author.is_active
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                        : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                    }`}
                  >
                    {author.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                  </button>
                </div>

                <p className="mt-4 text-xs text-gray-600 line-clamp-2 min-h-[32px]">
                  {author.bio || "এই লেখকের জন্য এখনও কোনো বিস্তারিত বিবরণ যুক্ত করা হয়নি।"}
                </p>

                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                  <span className="text-gray-500">মোট প্রকাশিত বই:</span>
                  <span className="font-bold text-[#0b836c] bg-[#0b836c]/10 px-2 py-0.5 rounded">
                    {author.ebooks_count} টি বই
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-end gap-2 text-xs">
                <button
                  onClick={() => openEditModal(author)}
                  className="px-3 py-1.5 text-xs text-[#0b836c] hover:bg-[#0b836c]/10 rounded-lg font-semibold transition flex items-center gap-1"
                >
                  <Edit className="w-3.5 h-3.5" />
                  সম্পাদনা
                </button>
                <button
                  onClick={() => handleDeleteAuthor(author)}
                  className="px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg font-semibold transition flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  মুছুন
                </button>
              </div>
            </div>
          );
          })}
        </div>
      )}

      {/* Add / Edit Author Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-gray-100 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-[#0b836c]" />
                {editingAuthor ? "লেখক প্রোফাইল সম্পাদনা" : "নতুন লেখক যোগ করুন"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAuthor} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  লেখকের নাম (Author Name) *
                </label>
                <input
                  type="text"
                  placeholder="যেমন: মুন্না স্যার"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  স্ল্যাগ (Slug)
                </label>
                <input
                  type="text"
                  placeholder="যেমন: munna-sir (খালি রাখলে স্বয়ংক্রিয় তৈরি হবে)"
                  value={formSlug}
                  onChange={(e) => setFormSlug(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
              </div>

              <CoverImageInput
                key={editingAuthor?.id || "new-author"}
                label="প্রোফাইল ছবি (কম্পিউটার আপলোড অথবা গুগল ড্রাইভ লিংক)"
                value={formAvatarUrl}
                onChange={setFormAvatarUrl}
                previewAspect="square"
                helperText="ফাঁকা রাখলে ডিফল্ট লেখক আইকন প্রদর্শিত হবে (সর্বোচ্চ ৫ MB)।"
              />

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  সংক্ষিপ্ত পরিচিতি ও বায়ো (Bio)
                </label>
                <textarea
                  rows={3}
                  placeholder="যেমন: লেখক ও সিনিয়র গণিত ইনস্ট্রাক্টর..."
                  value={formBio}
                  onChange={(e) => setFormBio(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="auth_active"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                />
                <label htmlFor="auth_active" className="text-gray-800 font-medium">
                  সক্রিয় প্রোফাইল হিসেবে চালু রাখুন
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
                  {isSubmitting ? "সংরক্ষণ হচ্ছে..." : editingAuthor ? "আপডেট করুন" : "যোগ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
