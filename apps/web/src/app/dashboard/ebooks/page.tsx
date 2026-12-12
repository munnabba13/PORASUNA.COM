"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BookOpen,
  FolderTree,
  Users,
  HardDrive,
  Search,
  Plus,
  Eye,
  CheckCircle2,
  Trash2,
  Edit,
  Upload,
  RefreshCw,
  X,
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  Link2,
  FileText,
  SlidersHorizontal,
  RotateCcw,
  Info,
  Cloud,
  Lock,
  Download,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import EbooksModuleNav from "@/components/dashboard/ebooks/EbooksModuleNav";
import EBookDetailDrawer, { EBookDetailItem } from "@/components/dashboard/ebooks/EBookDetailDrawer";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import { CoverImageInput } from "@/components/dashboard/ebooks/CoverImageInput";

interface CategoryOption {
  id: string;
  name: string;
}

interface AuthorOption {
  id: string;
  name: string;
}

export default function EBooksCatalogDashboard() {
  const [ebooks, setEbooks] = useState<EBookDetailItem[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [authors, setAuthors] = useState<AuthorOption[]>([]);
  const [counts, setCounts] = useState({
    total: 0,
    published: 0,
    draft: 0,
    archived: 0,
    combos: 0,
    local_storage: 0,
    google_drive: 0,
  });
  const [loading, setLoading] = useState(true);

  // Filters (Full Django EBookAdmin parity)
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [formatFilter, setFormatFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [authorFilter, setAuthorFilter] = useState("ALL");
  const [storageFilter, setStorageFilter] = useState("ALL");
  const [downloadableFilter, setDownloadableFilter] = useState("ALL");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Detail Drawer
  const [detailBook, setDetailBook] = useState<EBookDetailItem | null>(null);

  // Create / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<EBookDetailItem | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formAuthorId, setFormAuthorId] = useState("");
  const [formRegularPrice, setFormRegularPrice] = useState<number>(0);
  const [formSalePrice, setFormSalePrice] = useState<string>("");
  const [formTotalPages, setFormTotalPages] = useState<number>(1);
  const [formStorageProvider, setFormStorageProvider] = useState("server_local");
  const [formStatus, setFormStatus] = useState<"DRAFT" | "PUBLISHED" | "ARCHIVED">("PUBLISHED");
  const [formIsDownloadable, setFormIsDownloadable] = useState(false);
  const [formDescription, setFormDescription] = useState("");
  const [formCoverImageUrl, setFormCoverImageUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Upload File Modal
  const [uploadModalBook, setUploadModalBook] = useState<EBookDetailItem | null>(null);
  const [uploadMode, setUploadMode] = useState<"FILE" | "DRIVE_LINK">("FILE");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadStorage, setUploadStorage] = useState("server_local");
  const [driveLinkUrl, setDriveLinkUrl] = useState("");
  const [driveFileFormat, setDriveFileFormat] = useState<"auto" | "pdf" | "html">("auto");
  const [uploadIsSample, setUploadIsSample] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [samplePagesInput, setSamplePagesInput] = useState("");
  const [savingSamplePages, setSavingSamplePages] = useState(false);

  useEffect(() => {
    setSamplePagesInput(uploadModalBook?.sample_pages_spec || "");
  }, [uploadModalBook?.id, uploadModalBook?.sample_pages_spec]);

  const handleSaveSamplePages = async () => {
    if (!uploadModalBook) return;
    setSavingSamplePages(true);
    try {
      const res: any = await apiClient.post(`/admin/ebooks/${uploadModalBook.id}/sample-pages`, {
        sample_pages_spec: samplePagesInput.trim(),
      });
      if (res?.success) {
        showFeedback(res.data?.message || "নমুনা পৃষ্ঠা সংরক্ষণ করা হয়েছে।", "success");
        await fetchData();
      } else {
        showFeedback(res?.message || "নমুনা পৃষ্ঠা সংরক্ষণ ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "অবৈধ পৃষ্ঠা নম্বর বা রেঞ্জ। উদাহরণ: 1-5 অথবা 1, 3, 5, 10-12", "error");
    } finally {
      setSavingSamplePages(false);
    }
  };

  // In-Dashboard Live Reader Preview Modal
  const [previewReaderBook, setPreviewReaderBook] = useState<EBookDetailItem | null>(null);

  // Feedback Notification
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showFeedback = (text: string, type: "success" | "error") => {
    setFeedbackMsg({ text, type });
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (searchQuery.trim()) q.append("search", searchQuery.trim());
      if (statusFilter !== "ALL") q.append("status", statusFilter);
      if (formatFilter !== "ALL") q.append("file_format", formatFilter);
      if (categoryFilter !== "ALL") q.append("category_id", categoryFilter);
      if (authorFilter !== "ALL") q.append("author_id", authorFilter);
      if (storageFilter !== "ALL") q.append("storage_provider", storageFilter);
      if (downloadableFilter !== "ALL") q.append("is_downloadable", downloadableFilter);

      const [booksRes, catsRes, authsRes]: any = await Promise.all([
        apiClient.get(`/admin/ebooks${q.toString() ? `?${q.toString()}` : ""}`),
        apiClient.get("/admin/categories"),
        apiClient.get("/admin/authors"),
      ]);

      if (booksRes?.success && booksRes.data) {
        const list: EBookDetailItem[] = booksRes.data.ebooks || [];
        setEbooks(list);
        if (booksRes.data.counts) {
          setCounts((prev) => ({ ...prev, ...booksRes.data.counts }));
        }
        // Keep open drawer / upload modal synced with fresh data
        setDetailBook((curr) => (curr ? list.find((b) => b.id === curr.id) || null : null));
        setUploadModalBook((curr) => (curr ? list.find((b) => b.id === curr.id) || null : null));
      }
      if (catsRes?.success && catsRes.data) {
        const cList = (catsRes.data.categories || []).map((c: any) => ({
          id: c.id,
          name: c.name,
        }));
        setCategories(cList);
      }
      if (authsRes?.success && authsRes.data) {
        const aList = (authsRes.data.authors || []).map((a: any) => ({
          id: a.id,
          name: a.name,
        }));
        setAuthors(aList);
      }
    } catch (err) {
      console.error("Failed to load ebooks data:", err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, formatFilter, categoryFilter, authorFilter, storageFilter, downloadableFilter]);

  useEffect(() => {
    fetchData();
  }, [statusFilter, formatFilter, categoryFilter, authorFilter, storageFilter, downloadableFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchData();
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "ALL" ||
    formatFilter !== "ALL" ||
    categoryFilter !== "ALL" ||
    authorFilter !== "ALL" ||
    storageFilter !== "ALL" ||
    downloadableFilter !== "ALL";

  const resetAllFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setFormatFilter("ALL");
    setCategoryFilter("ALL");
    setAuthorFilter("ALL");
    setStorageFilter("ALL");
    setDownloadableFilter("ALL");
  };

  // Open Add Modal
  const openAddModal = () => {
    setEditingBook(null);
    setFormTitle("");
    setFormSlug("");
    setFormCategoryId(categories[0]?.id || "");
    setFormAuthorId(authors[0]?.id || "");
    setFormRegularPrice(200);
    setFormSalePrice("");
    setFormTotalPages(0);
    setFormStorageProvider("server_local");
    setFormStatus("PUBLISHED");
    setFormIsDownloadable(false);
    setFormDescription("");
    setFormCoverImageUrl("");
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (book: EBookDetailItem) => {
    setEditingBook(book);
    setFormTitle(book.title);
    setFormSlug(book.slug);
    setFormCategoryId(book.category_id || categories[0]?.id || "");
    setFormAuthorId(book.author_id || authors[0]?.id || "");
    setFormRegularPrice(book.regular_price);
    setFormSalePrice(book.sale_price !== null && book.sale_price !== undefined ? String(book.sale_price) : "");
    setFormTotalPages(book.total_pages);
    setFormStorageProvider(book.storage_provider);
    setFormStatus(book.status);
    setFormIsDownloadable(book.is_downloadable);
    setFormDescription(book.description);
    setFormCoverImageUrl(book.cover_image_url || "");
    setIsModalOpen(true);
  };

  // Save (Create or Update)
  const handleSaveEBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formCategoryId || !formAuthorId) {
      showFeedback("শিরোনাম, ক্যাটাগরি এবং লেখক আবশ্যক।", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      const hasSale = formSalePrice.trim() !== "";
      const payload: any = {
        title: formTitle.trim(),
        slug: formSlug.trim() || undefined,
        category_id: formCategoryId,
        author_id: formAuthorId,
        regular_price: Number(formRegularPrice),
        sale_price: hasSale ? Number(formSalePrice) : null,
        total_pages: Number(formTotalPages),
        storage_provider: formStorageProvider,
        status: formStatus,
        is_downloadable: formIsDownloadable,
        description: formDescription.trim(),
        cover_image_url: formCoverImageUrl.trim(),
      };

      if (editingBook) {
        payload.clear_sale_price = !hasSale;
        const res: any = await apiClient.patch(`/admin/ebooks/${editingBook.id}`, payload);
        if (res?.success) {
          showFeedback(res.data?.message || "ই-বুকের তথ্য আপডেট হয়েছে।", "success");
          setIsModalOpen(false);
          fetchData();
        }
      } else {
        const res: any = await apiClient.post("/admin/ebooks", payload);
        if (res?.success) {
          showFeedback(res.data?.message || "নতুন ই-বুক সফলভাবে তৈরি হয়েছে।", "success");
          setIsModalOpen(false);
          fetchData();
        }
      }
    } catch (err: any) {
      showFeedback(err?.message || "অপারেশন ব্যর্থ হয়েছে।", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Duplicate E-Book
  const handleDuplicateEBook = async (book: EBookDetailItem) => {
    try {
      const res: any = await apiClient.post(`/admin/ebooks/${book.id}/duplicate`);
      if (res?.success) {
        showFeedback(res.data?.message || "ই-বুকটির খসড়া কপি তৈরি হয়েছে।", "success");
        setDetailBook(null);
        fetchData();
      }
    } catch (err: any) {
      showFeedback(err?.message || "কপি তৈরি করা সম্ভব হয়নি।", "error");
    }
  };

  // Delete E-Book
  const handleDeleteEBook = async (book: EBookDetailItem) => {
    if (!confirm(`আপনি কি নিশ্চিত যে '${book.title}' ই-বুকটি মুছে ফেলতে চান?`)) return;
    try {
      const res: any = await apiClient.delete(`/admin/ebooks/${book.id}`);
      if (res?.success) {
        showFeedback(res.data?.message || "ই-বুক মুছে ফেলা হয়েছে।", "success");
        setSelectedIds((prev) => prev.filter((id) => id !== book.id));
        fetchData();
      }
    } catch (err: any) {
      showFeedback(err?.message || "মুছে ফেলা সম্ভব হয়নি।", "error");
    }
  };

  // Delete Attached File Reference
  const handleDeleteAttachedFile = async (fileId: string, bookTitle: string) => {
    if (!confirm(`'${bookTitle}' এর এই ফাইল রেফারেন্সটি মুছে ফেলতে চান?`)) return;
    try {
      const res: any = await apiClient.delete(`/admin/files/${fileId}`);
      if (res?.success) {
        showFeedback(res.data?.message || "ফাইল রেফারেন্স মুছে ফেলা হয়েছে।", "success");
        fetchData();
      }
    } catch (err: any) {
      showFeedback(err?.message || "ফাইল মুছে ফেলা সম্ভব হয়নি।", "error");
    }
  };

  // Bulk Actions
  const handleBulkAction = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    if (bulkAction === "delete" && !confirm(`নির্বাচিত ${selectedIds.length} টি ই-বুক মুছে ফেলতে চান?`)) return;
    setIsBulkRunning(true);
    try {
      const res: any = await apiClient.post("/admin/ebooks/bulk-action", {
        ebook_ids: selectedIds,
        action: bulkAction,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "বাল্ক অ্যাকশন সম্পন্ন হয়েছে।", "success");
        setSelectedIds([]);
        setBulkAction("");
        fetchData();
      }
    } catch (err: any) {
      showFeedback(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
    } finally {
      setIsBulkRunning(false);
    }
  };

  // Direct File Upload or Drive Link Submission
  const handleUploadFileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadModalBook) return;

    if (uploadMode === "DRIVE_LINK") {
      if (!driveLinkUrl.trim()) {
        showFeedback("অনুগ্রহ করে একটি বৈধ গুগল ড্রাইভ লিঙ্ক বা ফাইল আইডি দিন।", "error");
        return;
      }
      setIsUploading(true);
      try {
        const res: any = await apiClient.post("/admin/files/link", {
          ebook_id: uploadModalBook.id,
          file_path_or_id: driveLinkUrl.trim(),
          storage_provider: "google_drive",
          file_format: driveFileFormat,
          is_sample: uploadIsSample,
        });
        if (res?.success) {
          showFeedback(
            uploadIsSample
              ? "নমুনা প্রিভিউ লিঙ্ক সফলভাবে যুক্ত হয়েছে!"
              : "গুগল ড্রাইভ লিঙ্ক সফলভাবে বইটির সাথে সংযুক্ত করা হয়েছে!",
            "success"
          );
          setDriveLinkUrl("");
          setUploadIsSample(false);
          fetchData();
        }
      } catch (err: any) {
        showFeedback(err?.message || "গুগল ড্রাইভ লিঙ্ক সংযুক্ত করতে ব্যর্থ হয়েছে।", "error");
      } finally {
        setIsUploading(false);
      }
      return;
    }

    if (!uploadFile) {
      showFeedback("অনুগ্রহ করে একটি PDF বা HTML ফাইল নির্বাচন করুন।", "error");
      return;
    }
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("storage_provider", uploadStorage);
      formData.append("is_sample", uploadIsSample ? "true" : "false");

      const res: any = await apiClient.post(
        `/admin/ebooks/${uploadModalBook.id}/upload`,
        formData,
        { headers: {} }
      );
      if (res?.success) {
        showFeedback(
          uploadIsSample
            ? "নমুনা প্রিভিউ ফাইল সফলভাবে সংরক্ষিত হয়েছে।"
            : "মূল ফাইল সফলভাবে আপলোড ও ভল্টে এনক্রিপ্ট করা হয়েছে।",
          "success"
        );
        setUploadFile(null);
        setUploadIsSample(false);
        fetchData();
      }
    } catch (err: any) {
      showFeedback(err?.message || "আপলোড ব্যর্থ হয়েছে।", "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(ebooks.map((b) => b.id));
    } else {
      setSelectedIds([]);
    }
  };

  const toggleSelectOne = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    } else {
      setSelectedIds((prev) => prev.filter((item) => item !== id));
    }
  };

  const getReaderUrl = (bookId: string) => `/reader/${bookId}`;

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

      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-gray-500 mb-1">
            <Link href="/dashboard" className="hover:text-[#0b836c]">
              কন্ট্রোল প্যানেল
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span className="text-[#0b836c] truncate">২. ডিজিটাল ই-বুক ও স্টোরেজ</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 sm:w-6 sm:h-6 text-[#0b836c] shrink-0" />
            <span className="truncate">ডিজিটাল ই-বুক ক্যাটালগ</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            ই-বুক ক্যাটালগ, কম্বো অফার, ক্যাটাগরি, লেখক, ফাইল এনক্রিপশন ও ক্লাউড স্টোরেজ কন্ট্রোল প্যানেল।
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
            <span>রিফ্রেশ</span>
          </button>
          <button
            onClick={openAddModal}
            className="flex-[2] sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন ই-বুক যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Metric Cards (2x2 on mobile, 4x1 on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              মোট ই-বুক
            </p>
            <p className="text-xl sm:text-2xl font-bold text-gray-900 mt-0.5 sm:mt-1">{counts.total} টি</p>
            <span className="text-[11px] sm:text-xs text-[#0b836c] font-medium block truncate">
              {counts.published} প্রকাশিত • {counts.draft} খসড়া
            </span>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[#0b836c]/10 text-[#0b836c] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              লেখক ও ইনস্ট্রাক্টর
            </p>
            <p className="text-xl sm:text-2xl font-bold text-indigo-600 mt-0.5 sm:mt-1">{authors.length} জন</p>
            <span className="text-[11px] sm:text-xs text-indigo-600 font-medium block truncate">
              ভেরিফায়েড এডুকেটর
            </span>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              ক্যাটাগরি ও কম্বো
            </p>
            <p className="text-xl sm:text-2xl font-bold text-amber-600 mt-0.5 sm:mt-1">{categories.length} টি</p>
            <span className="text-[11px] sm:text-xs text-amber-600 font-medium block truncate">
              {counts.combos} টি কম্বো অফার
            </span>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <FolderTree className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              ডুয়াল DRM স্টোরেজ
            </p>
            <p className="text-base sm:text-lg font-bold text-emerald-600 mt-0.5 sm:mt-1 truncate">
              {counts.google_drive} ড্রাইভ • {counts.local_storage} লোকাল
            </p>
            <span className="text-[11px] sm:text-xs text-emerald-600 font-medium block truncate">
              AES-256 এনক্রিপ্টেড
            </span>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>
      </div>

      {/* Shared Domain 2 Module Navigation Pills (includes Combos & Bundles) */}
      <EbooksModuleNav
        counts={{
          ebooks: counts.total,
          combos: counts.combos,
          categories: categories.length,
          authors: authors.length,
        }}
      />

      {/* Filter and Bulk Action Toolbar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-100 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="relative w-full lg:w-80 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="বইয়ের নাম, স্ল্যাগ বা লেখক..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 bg-[#0b836c] hover:bg-[#096e5b] text-white text-xs font-semibold rounded-lg transition shrink-0"
            >
              সার্চ
            </button>
          </form>

          {/* Primary Filters & Advanced Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="flex-1 sm:flex-none text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
            >
              <option value="ALL">সকল স্ট্যাটাস</option>
              <option value="PUBLISHED">প্রকাশিত (Published)</option>
              <option value="DRAFT">খসড়া (Draft)</option>
              <option value="ARCHIVED">আর্কাইভ (Archived)</option>
            </select>

            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              className="flex-1 sm:flex-none text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
            >
              <option value="ALL">সকল ফরম্যাট</option>
              <option value="PDF">PDF ডকুমেন্ট</option>
              <option value="HTML">HTML ই-বুক</option>
            </select>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                showAdvancedFilters ||
                categoryFilter !== "ALL" ||
                authorFilter !== "ALL" ||
                storageFilter !== "ALL" ||
                downloadableFilter !== "ALL"
                  ? "bg-[#0b836c]/10 border-[#0b836c]/30 text-[#0b836c]"
                  : "bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>আরো ফিল্টার</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 transition"
                title="ফিল্টার রিসেট করুন"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">রিসেট</span>
              </button>
            )}
          </div>
        </div>

        {/* Advanced Django-Parity Filters (Category, Author, Storage Provider, Downloadable) */}
        {showAdvancedFilters && (
          <div className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
            >
              <option value="ALL">সকল ক্যাটাগরি</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={authorFilter}
              onChange={(e) => setAuthorFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
            >
              <option value="ALL">সকল লেখক</option>
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={storageFilter}
              onChange={(e) => setStorageFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
            >
              <option value="ALL">সকল স্টোরেজ ইঞ্জিন</option>
              <option value="server_local">Server Local Storage</option>
              <option value="google_drive">Google Drive Vault</option>
            </select>

            <select
              value={downloadableFilter}
              onChange={(e) => setDownloadableFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-2 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
            >
              <option value="ALL">ডাউনলোড পারমিশন (সব)</option>
              <option value="true">অফলাইন ডাউনলোড চালু</option>
              <option value="false">DRM সুরক্ষিত (ডাউনলোড বন্ধ)</option>
            </select>
          </div>
        )}

        {/* Bulk Action Bar */}
        <div className="pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 sm:flex-none">
            <span className="text-xs font-semibold text-gray-500 whitespace-nowrap">বাল্ক কাজ:</span>
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              className="flex-1 sm:w-52 text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-gray-50 font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
            >
              <option value="">- অ্যাকশন নির্বাচন করুন -</option>
              <option value="publish">প্রকাশিত করুন (Publish)</option>
              <option value="draft">খসড়া করুন (Draft)</option>
              <option value="archive">আর্কাইভ করুন (Archive)</option>
              <option value="delete">মুছে ফেলুন (Delete)</option>
            </select>
            <button
              onClick={handleBulkAction}
              disabled={!bulkAction || selectedIds.length === 0 || isBulkRunning}
              className="px-3 py-1.5 bg-[#0b836c] hover:bg-[#075e59] disabled:opacity-40 text-white text-xs font-bold rounded-lg transition shrink-0 cursor-pointer"
            >
              {isBulkRunning ? "চলছে..." : "প্রয়োগ করুন"}
            </button>
          </div>
          <span className="text-[11px] text-gray-500 font-mono">
            {selectedIds.length} / {ebooks.length} টি নির্বাচিত
          </span>
        </div>
      </div>

      {/* MOBILE CARD VIEW (md:hidden) - Optimized for Touch & Small Screens */}
      <div className="md:hidden space-y-3">
        {ebooks.length > 0 && (
          <div className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-gray-100 shadow-xs text-xs">
            <label className="flex items-center gap-2 font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={ebooks.length > 0 && selectedIds.length === ebooks.length}
                onChange={(e) => handleSelectAll(e.target.checked)}
                className="rounded text-[#0b836c] focus:ring-[#0b836c]"
              />
              <span>সবগুলো নির্বাচন করুন ({ebooks.length})</span>
            </label>
            {selectedIds.length > 0 && (
              <span className="text-[#0b836c] font-bold">{selectedIds.length} টি নির্বাচিত</span>
            )}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-xl border border-gray-100 p-10 text-center text-gray-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
            ই-বুক ক্যাটালগ লোড হচ্ছে...
          </div>
        ) : ebooks.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 p-10 text-center text-gray-400 text-xs">
            <BookOpen className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            কোনো ই-বুক পাওয়া যায়নি।
          </div>
        ) : (
          ebooks.map((b) => {
            const isChecked = selectedIds.includes(b.id);
            const hasDiscount =
              b.sale_price !== null && b.sale_price > 0 && b.sale_price < b.regular_price;
            const displayPrice = b.effective_price ?? b.sale_price ?? b.regular_price;

            return (
              <div
                key={b.id}
                className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-3 transition ${
                  isChecked ? "border-[#0b836c] bg-emerald-50/20" : "border-gray-100"
                }`}
              >
                {/* Top Row: Checkbox + Cover + Title + Status */}
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(e) => toggleSelectOne(b.id, e.target.checked)}
                    className="mt-1 rounded text-[#0b836c] focus:ring-[#0b836c] shrink-0"
                  />

                  <div className="w-12 h-16 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 shrink-0 overflow-hidden">
                    <SafeCoverImage
                      src={b.cover_image_url}
                      alt={b.title}
                      className="w-full h-full object-cover"
                      iconClassName="w-5 h-5 text-gray-400"
                      fallbackClassName="w-full h-full flex items-center justify-center bg-gray-100"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailBook(b)}
                        className="text-left text-sm font-bold text-gray-900 hover:text-[#0b836c] line-clamp-2 leading-snug"
                      >
                        {b.title}
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          b.status === "PUBLISHED"
                            ? "bg-emerald-100 text-emerald-800"
                            : b.status === "DRAFT"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {b.status}
                      </span>
                    </div>

                    <p className="text-[11px] text-gray-500 mt-1 truncate">
                      {b.author_name} • {b.category_name}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                          (b.file_format || "").toLowerCase() === "html"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {(b.file_format || "pdf").toUpperCase()}
                      </span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        {b.total_pages || 1} পাতা
                      </span>
                      <span className="text-[10px] text-gray-400 inline-flex items-center gap-0.5">
                        {b.storage_provider === "google_drive" ? (
                          <Cloud className="w-3 h-3 text-blue-500" />
                        ) : (
                          <HardDrive className="w-3 h-3 text-emerald-600" />
                        )}
                        {b.storage_provider === "google_drive" ? "Vault" : "Local"}
                      </span>
                      {!b.has_full_file && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold">
                          মূল ফাইল নেই
                        </span>
                      )}
                      {b.has_sample_file && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-semibold">
                          নমুনা আছে
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Middle Row: Price & Entitlements */}
                <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-bold text-gray-900 font-mono text-sm">
                      ৳{Number(displayPrice || 0).toFixed(2)}
                    </span>
                    {hasDiscount && (
                      <span className="text-[11px] text-gray-400 line-through font-mono">
                        ৳{Number(b.regular_price).toFixed(0)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-gray-600">
                    <span>ক্রেতা: <strong>{b.entitlements_count}</strong> জন</span>
                    {b.is_downloadable ? (
                      <span title="ডাউনলোডযোগ্য">
                        <Download className="w-3.5 h-3.5 text-indigo-600" />
                      </span>
                    ) : (
                      <span title="DRM সুরক্ষিত">
                        <Lock className="w-3.5 h-3.5 text-emerald-600" />
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Touch Actions */}
                <div className="grid grid-cols-5 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setPreviewReaderBook(b)}
                    className="py-2 rounded-lg text-[11px] font-semibold text-[#0b836c] bg-[#0b836c]/10 hover:bg-[#0b836c]/20 flex items-center justify-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>পড়ুন</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadModalBook(b)}
                    className="py-2 rounded-lg text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 flex items-center justify-center gap-1"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>ফাইল</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailBook(b)}
                    className="py-2 rounded-lg text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 flex items-center justify-center gap-1"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>তথ্য</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(b)}
                    className="py-2 rounded-lg text-[11px] font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 flex items-center justify-center gap-1"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteEBook(b)}
                    className="py-2 rounded-lg text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 flex items-center justify-center"
                    aria-label="মুছে ফেলুন"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* DESKTOP TABLE VIEW (hidden md:block) */}
      <div className="hidden md:block bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-600">
            <thead className="bg-gray-50/75 border-b border-gray-100 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={ebooks.length > 0 && selectedIds.length === ebooks.length}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                  />
                </th>
                <th className="py-3.5 px-4">ই-বুকের শিরোনাম</th>
                <th className="py-3.5 px-4">লেখক</th>
                <th className="py-3.5 px-4">ক্যাটাগরি</th>
                <th className="py-3.5 px-4">ফরম্যাট ও ফাইল</th>
                <th className="py-3.5 px-4">মূল্য</th>
                <th className="py-3.5 px-4 text-center">লাইব্রেরি ক্রেতা</th>
                <th className="py-3.5 px-4 text-center">স্ট্যাটাস</th>
                <th className="py-3.5 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
                    ই-বুক ক্যাটালগ লোড হচ্ছে...
                  </td>
                </tr>
              ) : ebooks.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400">
                    <BookOpen className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    কোনো ই-বুক পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                ebooks.map((b) => {
                  const isChecked = selectedIds.includes(b.id);
                  const hasDiscount =
                    b.sale_price !== null && b.sale_price > 0 && b.sale_price < b.regular_price;
                  const displayPrice = b.effective_price ?? b.sale_price ?? b.regular_price;

                  return (
                    <tr
                      key={b.id}
                      className={`hover:bg-gray-50/80 transition ${isChecked ? "bg-emerald-50/30" : ""}`}
                    >
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => toggleSelectOne(b.id, e.target.checked)}
                          className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                        />
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-gray-900">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-11 rounded bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 shrink-0 overflow-hidden">
                            <SafeCoverImage
                              src={b.cover_image_url}
                              alt={b.title}
                              className="w-full h-full object-cover"
                              iconClassName="w-4 h-4 text-gray-400"
                              fallbackClassName="w-full h-full flex items-center justify-center bg-gray-100"
                            />
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setDetailBook(b)}
                              className="text-left font-bold text-gray-900 hover:text-[#0b836c] hover:underline truncate max-w-xs block"
                            >
                              {b.title}
                            </button>
                            <div className="flex items-center gap-1.5 text-[10px] text-gray-400 font-mono">
                              <span>
                                {b.total_pages || 1} Pages •{" "}
                                {b.storage_provider === "google_drive" ? "Google Vault" : "Local Storage"}
                              </span>
                              {b.is_downloadable ? (
                                <span className="text-indigo-600 font-sans font-semibold">• ডাউনলোডযোগ্য</span>
                              ) : (
                                <span className="text-emerald-600 font-sans font-semibold">• DRM</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-gray-700 font-medium">{b.author_name}</td>
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[10px] font-semibold">
                          {b.category_name}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                              (b.file_format || "").toLowerCase() === "html"
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                : "bg-blue-100 text-blue-800 border border-blue-300"
                            }`}
                          >
                            {(b.file_format || "pdf").toUpperCase()}
                          </span>
                          {!b.has_full_file && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[9px] font-bold">
                              ফাইল নেই
                            </span>
                          )}
                          {b.has_sample_file && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[9px] font-bold">
                              নমুনা
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-gray-800 font-mono">
                        <div>৳{Number(displayPrice || 0).toFixed(2)}</div>
                        {hasDiscount && (
                          <div className="text-[10px] text-gray-400 line-through font-normal">
                            ৳{Number(b.regular_price).toFixed(2)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono font-semibold text-gray-700">
                        {b.entitlements_count} জন
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            b.status === "PUBLISHED"
                              ? "bg-emerald-100 text-emerald-800"
                              : b.status === "DRAFT"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailBook(b)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded-md transition"
                          title="বিস্তারিত ও ফাইল ইনলাইন"
                        >
                          <Info className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewReaderBook(b)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0b836c] bg-[#0b836c]/10 hover:bg-[#0b836c]/20 px-2.5 py-1 rounded-md transition"
                          title="কন্ট্রোল প্যানেলের ভেতরেই পড়ুন"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Read</span>
                        </button>
                        <a
                          href={getReaderUrl(b.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center text-gray-400 hover:text-gray-700 p-1 rounded-md transition align-middle"
                          title="নতুন ফুলস্ক্রিন ট্যাবে ওপেন করুন"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          onClick={() => setUploadModalBook(b)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded-md transition"
                          title="ফাইল আপলোড করুন"
                        >
                          <Upload className="w-3 h-3" />
                          <span>ফাইল</span>
                        </button>
                        <button
                          onClick={() => openEditModal(b)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded-md transition"
                          title="সম্পাদনা করুন"
                        >
                          <Edit className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => handleDeleteEBook(b)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-md transition"
                          title="মুছে ফেলুন"
                        >
                          <Trash2 className="w-3 h-3" />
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

      {/* E-Book Detail Drawer (Django Inline Files & Quick Actions) */}
      <EBookDetailDrawer
        book={detailBook}
        onClose={() => setDetailBook(null)}
        onEdit={openEditModal}
        onUpload={(b) => setUploadModalBook(b)}
        onPreview={(b) => setPreviewReaderBook(b)}
        onDuplicate={handleDuplicateEBook}
        onDeleteFile={handleDeleteAttachedFile}
      />

      {/* Add / Edit E-Book Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-4 sm:p-6 shadow-xl border border-gray-100 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3.5 border-b border-gray-100">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#0b836c]" />
                {editingBook ? "ই-বুক সম্পাদনা করুন" : "নতুন ডিজিটাল ই-বুক প্রকাশনা"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEBook} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    বইয়ের শিরোনাম (E-Book Title) *
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: উচ্চ মাধ্যমিক সাধারণ গণিত CQ"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    required
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    ইউআরএল স্ল্যাগ (URL Slug)
                  </label>
                  <input
                    type="text"
                    placeholder="খালি রাখলে স্বয়ংক্রিয়ভাবে তৈরি হবে"
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                    className="w-full text-sm font-mono border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    ক্যাটাগরি (Category) *
                  </label>
                  <select
                    value={formCategoryId}
                    onChange={(e) => setFormCategoryId(e.target.value)}
                    required
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  >
                    <option value="">ক্যাটাগরি নির্বাচন করুন...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    লেখক / ইনস্ট্রাক্টর (Author) *
                  </label>
                  <select
                    value={formAuthorId}
                    onChange={(e) => setFormAuthorId(e.target.value)}
                    required
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  >
                    <option value="">লেখক নির্বাচন করুন...</option>
                    {authors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    নিয়মিত মূল্য (৳) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formRegularPrice}
                    onChange={(e) => setFormRegularPrice(Number(e.target.value))}
                    required
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    অফার মূল্য (৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formSalePrice}
                    onChange={(e) => setFormSalePrice(e.target.value)}
                    placeholder="খালি রাখলে ছাড় নেই"
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    মোট পৃষ্ঠা সংখ্যা
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formTotalPages}
                    onChange={(e) => setFormTotalPages(Number(e.target.value))}
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    স্ট্যাটাস (Publication Status)
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  >
                    <option value="PUBLISHED">প্রকাশিত (Published)</option>
                    <option value="DRAFT">খসড়া (Draft)</option>
                    <option value="ARCHIVED">আর্কাইভ (Archived)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    স্টোরেজ প্রোভাইডার
                  </label>
                  <select
                    value={formStorageProvider}
                    onChange={(e) => setFormStorageProvider(e.target.value)}
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  >
                    <option value="server_local">Server Local Storage</option>
                    <option value="google_drive">Google Drive Private Vault</option>
                  </select>
                </div>
              </div>

              <CoverImageInput
                key={editingBook?.id || "new-ebook"}
                label="কভার ইমেজ (কম্পিউটার আপলোড অথবা গুগল ড্রাইভ লিংক)"
                value={formCoverImageUrl}
                onChange={setFormCoverImageUrl}
                previewAspect="portrait"
                helperText="ফাঁকা রাখলে ডিফল্ট বই কভার দেখাবে (সর্বোচ্চ ৫ MB)।"
              />

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  ই-বুকের বিবরণ ও ভূমিকা (Description)
                </label>
                <textarea
                  rows={3}
                  placeholder="বইটির বিষয়বস্তু, বৈশিষ্ট্য ও পাঠ্যক্রম সম্পর্কিত বর্ণনা..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="book_downloadable"
                  checked={formIsDownloadable}
                  onChange={(e) => setFormIsDownloadable(e.target.checked)}
                  className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                />
                <label htmlFor="book_downloadable" className="text-gray-800 font-medium">
                  শিক্ষার্থীদের অফলাইন PDF ডাউনলোড অনুমতি দিন (ডিফল্টভাবে বন্ধ রাখা নিরাপদ)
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
                  {isSubmitting ? "সংরক্ষণ হচ্ছে..." : editingBook ? "আপডেট করুন" : "ই-বুক তৈরি করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Direct Upload / Google Drive Link Modal */}
      {uploadModalBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-xl border border-gray-100 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3.5 border-b border-gray-100">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2 min-w-0">
                <Upload className="w-5 h-5 text-[#0b836c] shrink-0" />
                <span className="truncate">ফাইল সংযোজন: {uploadModalBook.title}</span>
              </h2>
              <button
                onClick={() => setUploadModalBook(null)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Existing Attached Files Summary */}
            {uploadModalBook.files && uploadModalBook.files.length > 0 && (
              <div className="mt-3 p-2.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5 text-[11px]">
                <p className="font-bold text-gray-700">বর্তমানে সংযুক্ত ফাইলসমূহ:</p>
                {uploadModalBook.files.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-gray-100">
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className={`px-1.5 py-0.5 rounded font-bold text-[9px] ${f.is_sample ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                        {f.is_sample ? "নমুনা" : "মূল বই"}
                      </span>
                      <span className="font-mono font-bold text-gray-700">{f.file_format}</span>
                      <span className="text-gray-400 truncate font-mono">{f.file_path_or_id}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAttachedFile(f.id, uploadModalBook.title)}
                      className="text-rose-600 hover:bg-rose-50 p-1 rounded"
                      title="মুছুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Mode Tabs */}
            <div className="mt-4 grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-xl">
              <button
                type="button"
                onClick={() => setUploadMode("FILE")}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
                  uploadMode === "FILE"
                    ? "bg-white text-gray-900 shadow-sm"
                    : "text-gray-500 hover:text-gray-900"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>কম্পিউটার আপলোড</span>
              </button>
              <button
                type="button"
                onClick={() => setUploadMode("DRIVE_LINK")}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
                  uploadMode === "DRIVE_LINK"
                    ? "bg-white text-[#0b836c] shadow-sm"
                    : "text-gray-500 hover:text-[#0b836c]"
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>গুগল ড্রাইভ লিঙ্ক</span>
              </button>
            </div>

            {/* File Purpose / Role Selector */}
            <div className="mt-3 p-3 bg-gray-50 border border-gray-200 rounded-xl">
              <label className="block font-bold text-gray-800 mb-1.5 text-xs">
                ফাইলের ভূমিকা (File Role) *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setUploadIsSample(false)}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    !uploadIsSample
                      ? "border-[#0b836c] bg-[#0b836c]/10 text-[#0b836c] font-bold shadow-xs"
                      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>মূল সম্পূর্ণ বই (Full)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUploadIsSample(true)}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    uploadIsSample
                      ? "border-amber-500 bg-amber-50 text-amber-800 font-bold shadow-xs"
                      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 text-amber-600" />
                  <span>নমুনা প্রিভিউ (Sample)</span>
                </button>
              </div>
              <p className="mt-2 text-[11px] text-gray-500 leading-normal">
                {uploadIsSample
                  ? "এটি ওয়েবসাইট দর্শনার্থীদের জন্য বিনামূল্যে 'নমুনা প্রিভিউ' বাটনে প্রদর্শিত হবে।"
                  : "এটি ক্রেতাদের জন্য মূল সুরক্ষিত সম্পূর্ণ বই হিসেবে ব্যবহৃত হবে।"}
              </p>
            </div>

            <form onSubmit={handleUploadFileSubmit} className="mt-4 space-y-4 text-xs">
              {uploadMode === "FILE" ? (
                <>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      PDF বা HTML ফাইল নির্বাচন করুন *
                    </label>
                    <input
                      key="upload-file-input"
                      type="file"
                      accept=".pdf,.html,.htm"
                      onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                      required
                      className="w-full text-sm border border-gray-200 rounded-lg p-2 text-gray-800 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#0b836c]/10 file:text-[#0b836c] hover:file:bg-[#0b836c]/20"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      স্টোরেজ ভল্ট
                    </label>
                    <select
                      value={uploadStorage}
                      onChange={(e) => setUploadStorage(e.target.value)}
                      className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                    >
                      <option value="server_local">Server Local Storage (AES-256)</option>
                      <option value="google_drive">Google Drive Private Vault</option>
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      গুগল ড্রাইভ ফাইল লিঙ্ক অথবা ফাইল আইডি *
                    </label>
                    <input
                      key="drive-link-input"
                      type="text"
                      placeholder="https://drive.google.com/file/d/.../view অথবা ফাইল আইডি"
                      value={driveLinkUrl}
                      onChange={(e) => setDriveLinkUrl(e.target.value)}
                      required
                      className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2.5 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      ই-বুক ফরম্যাট
                    </label>
                    <select
                      value={driveFileFormat}
                      onChange={(e) => setDriveFileFormat(e.target.value as "auto" | "pdf" | "html")}
                      className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                    >
                      <option value="auto">স্বয়ংক্রিয়ভাবে শনাক্ত করুন (Auto-Detect PDF / HTML)</option>
                      <option value="pdf">PDF ডকুমেন্ট (Digital PDF)</option>
                      <option value="html">HTML ই-বুক (Interactive Math / Web Book)</option>
                    </select>
                  </div>

                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-800 text-[11px] leading-relaxed">
                    <strong>গুরুত্বপূর্ণ:</strong> গুগল ড্রাইভের ফাইলের শেয়ারিং অপশন <em>&ldquo;Anyone with the link can view&rdquo;</em> নিশ্চিত করুন।
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setUploadModalBook(null)}
                  className="px-4 py-2 font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-5 py-2 font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition shadow-sm disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>সংরক্ষণ হচ্ছে...</span>
                    </>
                  ) : uploadMode === "DRIVE_LINK" ? (
                    <>
                      <Link2 className="w-4 h-4" />
                      <span>ড্রাইভ লিঙ্ক যুক্ত করুন</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>ফাইল আপলোড করুন</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Alternative Sample Option: Select Specific Pages from Main Book */}
            <div className="mt-4 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-amber-900">
                  <Eye className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>বিকল্প: মূল বই থেকে নমুনা পৃষ্ঠা নির্ধারণ</span>
                </div>
                {uploadModalBook.has_sample_file && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-900">
                    আলাদা নমুনা ফাইল সক্রিয়
                  </span>
                )}
              </div>
              <p className="text-[11px] text-amber-800/90 leading-relaxed">
                আলাদা নমুনা ফাইল আপলোড না করেই মূল বইয়ের নির্দিষ্ট পৃষ্ঠা (যেমন: <code className="bg-white/80 px-1 rounded font-mono">1-5</code> অথবা <code className="bg-white/80 px-1 rounded font-mono">1, 3, 5, 10-12</code>) নমুনা হিসেবে দেখাতে পারবেন।
                {uploadModalBook.has_sample_file && " (বি.দ্র.: আলাদা নমুনা ফাইল থাকলে সেটি অগ্রাধিকার পাবে; এটি ব্যবহার করতে চাইলে উপরের নমুনা ফাইলটি মুছে দিন।)"}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={samplePagesInput}
                  onChange={(e) => setSamplePagesInput(e.target.value)}
                  placeholder="যেমন: 1-5 অথবা 1, 3, 5, 10-12"
                  className="flex-1 text-xs border border-amber-300 bg-white rounded-lg px-3 py-2 text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                />
                <button
                  type="button"
                  onClick={handleSaveSamplePages}
                  disabled={savingSamplePages}
                  className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition disabled:opacity-50 shrink-0"
                >
                  {savingSamplePages ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-Dashboard Reader Modal */}
      {previewReaderBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-2 md:p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-7xl h-[94vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-slate-950/80 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="hidden sm:inline">কন্ট্রোল প্যানেল লাইভ রিডার</span>
                  <span className="sm:hidden">লাইভ রিডার</span>
                </span>
                <h2 className="text-sm md:text-base font-bold text-white truncate">
                  {previewReaderBook.title}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={getReaderUrl(previewReaderBook.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-white transition"
                  title="নতুন উইন্ডোতে ফুলস্ক্রিন রিডার"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">ফুলস্ক্রিন ট্যাব</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewReaderBook(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                  title="বন্ধ করুন"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-950 relative overflow-hidden">
              <iframe
                src={getReaderUrl(previewReaderBook.id)}
                className="w-full h-full border-0"
                title={`Reader - ${previewReaderBook.title}`}
                allow="fullscreen"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
