"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FolderTree,
  Plus,
  Search,
  BookOpen,
  Edit,
  Trash2,
  ChevronRight,
  TrendingUp,
  RefreshCw,
  CheckCircle2,
  XCircle,
  X,
  AlertTriangle,
  Layers,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import EbooksModuleNav from "@/components/dashboard/ebooks/EbooksModuleNav";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import { CoverImageInput } from "@/components/dashboard/ebooks/CoverImageInput";

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  parent_name: string | null;
  icon_url: string | null;
  display_order: number;
  is_active: boolean;
  ebooks_count: number;
  created_at: string | null;
}

export default function EbookCategoriesPage() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [counts, setCounts] = useState({ total: 0, active: 0, inactive: 0 });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("ALL");

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Modal State (Create / Edit)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formParentId, setFormParentId] = useState("");
  const [formIconUrl, setFormIconUrl] = useState("");
  const [formDisplayOrder, setFormDisplayOrder] = useState<number>(0);
  const [formIsActive, setFormIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Feedback Notification
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (searchQuery.trim()) q.append("search", searchQuery.trim());
      if (activeFilter === "ACTIVE") q.append("is_active", "true");
      if (activeFilter === "INACTIVE") q.append("is_active", "false");

      const res: any = await apiClient.get(`/admin/categories${q.toString() ? `?${q.toString()}` : ""}`);
      if (res?.success && res.data) {
        setCategories(res.data.categories || []);
        if (res.data.counts) setCounts(res.data.counts);
      }
    } catch (err) {
      console.error("Failed to load categories:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [activeFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCategories();
  };

  // Open Add Modal
  const openAddModal = () => {
    setEditingCategory(null);
    setFormName("");
    setFormSlug("");
    setFormParentId("");
    setFormIconUrl("");
    setFormDisplayOrder(categories.length);
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (cat: CategoryItem) => {
    setEditingCategory(cat);
    setFormName(cat.name);
    setFormSlug(cat.slug);
    setFormParentId(cat.parent_id || "");
    setFormIconUrl(cat.icon_url || "");
    setFormDisplayOrder(cat.display_order);
    setFormIsActive(cat.is_active);
    setIsModalOpen(true);
  };

  // Save (Create or Update)
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFeedbackMsg({ text: "ক্যাটাগরির নাম আবশ্যক।", type: "error" });
      return;
    }
    setIsSubmitting(true);
    try {
      if (editingCategory) {
        const res: any = await apiClient.patch(`/admin/categories/${editingCategory.id}`, {
          name: formName.trim(),
          slug: formSlug.trim() || undefined,
          parent_id: formParentId || null,
          icon_url: formIconUrl.trim(),
          display_order: Number(formDisplayOrder),
          is_active: formIsActive,
        });
        if (res?.success) {
          setFeedbackMsg({ text: res.data?.message || "ক্যাটাগরি সফলভাবে আপডেট হয়েছে।", type: "success" });
          setIsModalOpen(false);
          fetchCategories();
        }
      } else {
        const res: any = await apiClient.post("/admin/categories", {
          name: formName.trim(),
          slug: formSlug.trim() || undefined,
          parent_id: formParentId || null,
          icon_url: formIconUrl.trim(),
          display_order: Number(formDisplayOrder),
          is_active: formIsActive,
        });
        if (res?.success) {
          setFeedbackMsg({ text: res.data?.message || "নতুন ক্যাটাগরি তৈরি হয়েছে।", type: "success" });
          setIsModalOpen(false);
          fetchCategories();
        }
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "অপারেশন ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setIsSubmitting(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  // Toggle Active
  const handleToggleActive = async (cat: CategoryItem) => {
    try {
      const res: any = await apiClient.patch(`/admin/categories/${cat.id}`, {
        is_active: !cat.is_active,
      });
      if (res?.success) {
        setFeedbackMsg({
          text: !cat.is_active ? "ক্যাটাগরি সক্রিয় করা হয়েছে।" : "ক্যাটাগরি নিষ্ক্রিয় করা হয়েছে।",
          type: "success",
        });
        fetchCategories();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  // Delete Category
  const handleDeleteCategory = async (cat: CategoryItem) => {
    if (!confirm(`আপনি কি নিশ্চিত যে '${cat.name}' ক্যাটাগরি মুছে ফেলতে চান?`)) return;
    try {
      const res: any = await apiClient.delete(`/admin/categories/${cat.id}`);
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "ক্যাটাগরি মুছে ফেলা হয়েছে।", type: "success" });
        fetchCategories();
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
    if (bulkAction === "delete" && !confirm(`নির্বাচিত ${selectedIds.length} টি ক্যাটাগরি মুছে ফেলতে চান?`)) return;
    setIsBulkRunning(true);
    try {
      const res: any = await apiClient.post("/admin/categories/bulk-action", {
        category_ids: selectedIds,
        action: bulkAction,
      });
      if (res?.success) {
        setFeedbackMsg({ text: res.data?.message || "বাল্ক অ্যাকশন সফল হয়েছে।", type: "success" });
        setSelectedIds([]);
        setBulkAction("");
        fetchCategories();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", type: "error" });
    } finally {
      setIsBulkRunning(false);
      setTimeout(() => setFeedbackMsg(null), 4000);
    }
  };

  // Select all checkbox
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(categories.map((c) => c.id));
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
            <span className="text-[#0b836c]">ই-বুক ক্যাটাগরিসমূহ</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <FolderTree className="w-6 h-6 text-[#0b836c]" />
            ই-বুক ক্যাটাগরি ব্যবস্থাপনা (E-Book Categories)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            পড়াশুনা প্ল্যাটফর্মের একাডেমিক ও ডিজিটাল ই-বুকের বিষয়ভিত্তিক ক্যাটাগরি, ক্রম ও স্লাগ কনফিগারেশন।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchCategories}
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
            ই-বুক ক্যাটাগরি যোগ করুন
          </button>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">মোট ক্যাটাগরি</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{counts.total} টি</p>
            <span className="text-xs text-[#0b836c] font-medium">নিবন্ধিত বিষয়শ্রেণী</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#0b836c]/10 text-[#0b836c] flex items-center justify-center">
            <FolderTree className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">সক্রিয় ক্যাটাগরি</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{counts.active} টি</p>
            <span className="text-xs text-emerald-600 font-medium">স্টোরফ্রন্টে দৃশ্যমান</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">নিষ্ক্রিয় / খসড়া</p>
            <p className="text-2xl font-bold text-gray-500 mt-1">{counts.inactive} টি</p>
            <span className="text-xs text-gray-400 font-medium">লুকায়িত ক্যাটাগরি</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-gray-100 text-gray-500 flex items-center justify-center">
            <XCircle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Shared Module Navigation */}
      <EbooksModuleNav counts={{ categories: counts.total }} />

      {/* Django Admin Style Filter & Bulk Action Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ক্যাটাগরির নাম বা স্ল্যাগ দিয়ে খুঁজুন..."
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

        {/* Bulk Action & Active Filter */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-end">
          {/* Active Filter Dropdown */}
          <select
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value)}
            className="text-xs border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
          >
            <option value="ALL">সকল স্ট্যাটাস (All)</option>
            <option value="ACTIVE">সক্রিয় (Active)</option>
            <option value="INACTIVE">নিষ্ক্রিয় (Inactive)</option>
          </select>

          {/* Bulk Action Controls */}
          <div className="flex flex-wrap items-center gap-1.5 border border-gray-200 rounded-lg px-2.5 py-1.5 bg-gray-50 w-full sm:w-auto">
            <span className="text-xs text-gray-500 whitespace-nowrap">কাজ:</span>
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              className="flex-1 sm:flex-none text-xs bg-transparent border-0 font-medium text-gray-800 focus:outline-none"
            >
              <option value="">- অ্যাকশন নির্বাচন করুন -</option>
              <option value="activate">সক্রিয় করুন (Active)</option>
              <option value="deactivate">নিষ্ক্রিয় করুন (Inactive)</option>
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
              {selectedIds.length}/{categories.length} নির্বাচিত
            </span>
          </div>
        </div>
      </div>

      {/* Mobile Card View (md:hidden) */}
      <div className="md:hidden space-y-3">
        {categories.length > 0 && (
          <div className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-gray-100 shadow-xs text-xs">
            <label className="flex items-center gap-2 font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={categories.length > 0 && selectedIds.length === categories.length}
                onChange={(e) => handleSelectAll(e.target.checked)}
                className="rounded text-[#0b836c]"
              />
              <span>সব নির্বাচন করুন ({categories.length})</span>
            </label>
            {selectedIds.length > 0 && (
              <span className="text-[#0b836c] font-bold">{selectedIds.length} টি নির্বাচিত</span>
            )}
          </div>
        )}
        {loading ? (
          <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
            ক্যাটাগরি ডাটা লোড হচ্ছে...
          </div>
        ) : categories.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400 text-xs">
            কোনো ক্যাটাগরি পাওয়া যায়নি।
          </div>
        ) : (
          categories.map((cat) => {
            const isChecked = selectedIds.includes(cat.id);
            return (
              <div
                key={cat.id}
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
                        if (e.target.checked) setSelectedIds((prev) => [...prev, cat.id]);
                        else setSelectedIds((prev) => prev.filter((id) => id !== cat.id));
                      }}
                      className="mt-1 rounded text-[#0b836c]"
                    />
                    {cat.icon_url && (
                      <SafeCoverImage
                        src={cat.icon_url}
                        alt={cat.name}
                        className="w-8 h-8 rounded-lg object-cover border border-gray-200 shrink-0"
                        fallback={
                          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#0b836c] shrink-0">
                            <FolderTree className="w-4 h-4" />
                          </div>
                        }
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 text-sm truncate">{cat.name}</p>
                      <p className="text-[11px] font-mono text-gray-500 truncate">/{cat.slug}</p>
                      {cat.parent_name && (
                        <p className="text-[10px] text-indigo-600 mt-0.5">প্যারেন্ট: {cat.parent_name}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(cat)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      cat.is_active ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {cat.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-100">
                  <span>বই: <strong className="text-gray-800">{cat.ebooks_count}</strong> টি • ক্রম: {cat.display_order}</span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => openEditModal(cat)} className="px-2.5 py-1.5 rounded bg-[#0b836c]/10 text-[#0b836c] font-semibold">
                      সম্পাদনা
                    </button>
                    <button onClick={() => handleDeleteCategory(cat)} className="px-2.5 py-1.5 rounded bg-rose-50 text-rose-600 font-semibold">
                      মুছুন
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Table matching Django Admin columns */}
      <div className="hidden md:block bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-600">
            <thead className="bg-gray-50/75 border-b border-gray-100 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={categories.length > 0 && selectedIds.length === categories.length}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                  />
                </th>
                <th className="py-3.5 px-4">NAME (নাম)</th>
                <th className="py-3.5 px-4 font-mono">SLUG</th>
                <th className="py-3.5 px-4">PARENT</th>
                <th className="py-3.5 px-4 text-center">DISPLAY ORDER</th>
                <th className="py-3.5 px-4 text-center">ই-বুক সংখ্যা</th>
                <th className="py-3.5 px-4 text-center">IS ACTIVE</th>
                <th className="py-3.5 px-4">CREATED AT</th>
                <th className="py-3.5 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
                    ক্যাটাগরি ডাটা লোড হচ্ছে...
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400">
                    <FolderTree className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    কোনো ক্যাটাগরি পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                categories.map((cat) => {
                  const isChecked = selectedIds.includes(cat.id);
                  return (
                    <tr
                      key={cat.id}
                      className={`hover:bg-gray-50/80 transition ${isChecked ? "bg-emerald-50/30" : ""}`}
                    >
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds((prev) => [...prev, cat.id]);
                            } else {
                              setSelectedIds((prev) => prev.filter((id) => id !== cat.id));
                            }
                          }}
                          className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                        />
                      </td>
                      <td className="py-3.5 px-4 font-bold text-gray-900">
                        <div className="flex items-center gap-2">
                          {cat.icon_url && (
                            <SafeCoverImage
                              src={cat.icon_url}
                              alt={cat.name}
                              className="w-6 h-6 rounded object-cover border border-gray-200 shrink-0"
                              fallback={
                                <div className="w-6 h-6 rounded bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#0b836c] shrink-0">
                                  <FolderTree className="w-3.5 h-3.5" />
                                </div>
                              }
                            />
                          )}
                          <button
                            onClick={() => openEditModal(cat)}
                            className="text-left hover:text-[#0b836c] hover:underline"
                          >
                            {cat.name}
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-gray-600">{cat.slug}</td>
                      <td className="py-3.5 px-4 text-gray-500">{cat.parent_name || "-"}</td>
                      <td className="py-3.5 px-4 text-center font-mono font-semibold">{cat.display_order}</td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono font-semibold">
                          {cat.ebooks_count}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(cat)}
                          title="স্ট্যাটাস পরিবর্তন করতে ক্লিক করুন"
                          className="inline-flex items-center justify-center"
                        >
                          {cat.is_active ? (
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 hover:bg-emerald-200 transition">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-100 text-rose-700 hover:bg-rose-200 transition">
                              <XCircle className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-gray-500 whitespace-nowrap">{formatDate(cat.created_at)}</td>
                      <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                        <button
                          onClick={() => openEditModal(cat)}
                          className="px-2 py-1 text-xs text-[#0b836c] hover:bg-[#0b836c]/10 rounded font-medium transition"
                        >
                          <Edit className="w-3.5 h-3.5 inline mr-0.5" />
                          সম্পাদনা
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(cat)}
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

      {/* Add / Edit Category Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-xl border border-gray-100 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <FolderTree className="w-5 h-5 text-[#0b836c]" />
                {editingCategory ? "ক্যাটাগরি সম্পাদনা করুন" : "নতুন ই-বুক ক্যাটাগরি তৈরি"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  ক্যাটাগরির নাম (Category Name) *
                </label>
                <input
                  type="text"
                  placeholder="যেমন: উচ্চ মাধ্যমিক গণিত ও বিজ্ঞান"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  স্ল্যাগ (Slug - ইংরেজি ও হাইফেন)
                </label>
                <input
                  type="text"
                  placeholder="যেমন: hsc-science-math (খালি রাখলে স্বয়ংক্রিয় তৈরি হবে)"
                  value={formSlug}
                  onChange={(e) => setFormSlug(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  মূল ক্যাটাগরি (Parent Category - যদি থাকে)
                </label>
                <select
                  value={formParentId}
                  onChange={(e) => setFormParentId(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                >
                  <option value="">- কোনো প্যারেন্ট নেই (Top Level) -</option>
                  {categories
                    .filter((c) => !editingCategory || c.id !== editingCategory.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <CoverImageInput
                key={editingCategory?.id || "new-category"}
                label="আইকন / কভার ইমেজ (ঐচ্ছিক)"
                value={formIconUrl}
                onChange={setFormIconUrl}
                previewAspect="square"
                helperText="ফাঁকা রাখলে ডিফল্ট ক্যাটাগরি আইকন প্রদর্শিত হবে (সর্বোচ্চ ৫ MB)।"
              />

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  প্রদর্শনের ক্রম (Display Order)
                </label>
                <input
                  type="number"
                  value={formDisplayOrder}
                  onChange={(e) => setFormDisplayOrder(Number(e.target.value))}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="cat_active"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                />
                <label htmlFor="cat_active" className="text-gray-800 font-medium">
                  সক্রিয় রাখুন (স্টোরফ্রন্টে প্রদর্শন করুন)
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
                  {isSubmitting ? "সংরক্ষণ হচ্ছে..." : editingCategory ? "আপডেট করুন" : "তৈরি করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
