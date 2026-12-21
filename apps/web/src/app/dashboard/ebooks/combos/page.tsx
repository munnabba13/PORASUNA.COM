"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Layers,
  BookOpen,
  Plus,
  Search,
  RefreshCw,
  Edit,
  Trash2,
  ExternalLink,
  CheckCircle2,
  TrendingDown,
  Check,
  X,
  AlertCircle,
  ChevronRight,
  Eye,
  Copy,
  Sparkles,
  AlertTriangle,
  Upload,
  Link2,
  BarChart3,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";
import EbooksModuleNav from "@/components/dashboard/ebooks/EbooksModuleNav";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";

interface IncludedBook {
  id: string;
  title: string;
  slug: string;
  status?: string;
  author_name: string;
  category_name: string;
  regular_price: string;
  sale_price: string;
  cover_image_url: string;
  total_pages: number;
}

interface ComboItem {
  id: string;
  title: string;
  slug: string;
  tagline: string;
  description: string;
  cover_image_url: string;
  regular_price: string;
  combo_price: string;
  savings_amount: string;
  discount_percentage: number;
  badge_text: string;
  is_active: boolean;
  display_order: number;
  books_count: number;
  books: IncludedBook[];
  created_at: string;
}

interface AvailableBook {
  id: string;
  title: string;
  slug: string;
  status: string;
  author_name: string;
  price: number;
  regular_price: string;
  sale_price: string;
  cover_image_url: string;
}

export default function AdminCombosPage() {
  const [combos, setCombos] = useState<ComboItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"order" | "discount" | "price" | "newest">("order");
  const [availableBooks, setAvailableBooks] = useState<AvailableBook[]>([]);

  // Bulk Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<string>("");
  const [isBulkRunning, setIsBulkRunning] = useState<boolean>(false);

  // Toast Feedback
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal State
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingCombo, setEditingCombo] = useState<ComboItem | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Form Fields
  const [formTitle, setFormTitle] = useState<string>("");
  const [formSlug, setFormSlug] = useState<string>("");
  const [formTagline, setFormTagline] = useState<string>("");
  const [formDescription, setFormDescription] = useState<string>("");
  const [formCoverUrl, setFormCoverUrl] = useState<string>("");
  const [coverInputMode, setCoverInputMode] = useState<"LOCAL" | "DRIVE_LINK">("DRIVE_LINK");
  const [uploadingCover, setUploadingCover] = useState<boolean>(false);

  const handleCoverFileChange = async (file: File | null) => {
    if (!file) return;
    setUploadingCover(true);
    setErrorMessage("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res: any = await apiClient.post("/admin/ebooks/upload-cover", fd, { headers: {} });
      if (res?.success && res?.data?.url) {
        setFormCoverUrl(res.data.url);
      } else {
        setErrorMessage(res?.message || "কভার ছবি আপলোড করা যায়নি।");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "কভার ছবি আপলোড ব্যর্থ হয়েছে।");
    } finally {
      setUploadingCover(false);
    }
  };
  const [formBadgeText, setFormBadgeText] = useState<string>("স্পেশাল কম্বো অফার");
  const [formComboPrice, setFormComboPrice] = useState<string>("");
  const [formSelectedBooks, setFormSelectedBooks] = useState<string[]>([]);
  const [formIsActive, setFormIsActive] = useState<boolean>(true);
  const [formDisplayOrder, setFormDisplayOrder] = useState<number>(0);
  const [bookSearchQuery, setBookSearchQuery] = useState<string>("");

  const showFeedback = (text: string, type: "success" | "error") => {
    setFeedbackMsg({ text, type });
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  // Load Combos
  const loadCombos = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await apiClient.get("/admin/combos", { cache: "no-store" });
      if (res?.success && res.data?.combos) {
        setCombos(res.data.combos);
      }
    } catch (err) {
      console.error("Failed to load combos:", err);
      showFeedback("কম্বো তালিকা লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  // Load All Books for selector (admin endpoint includes Drafts as well)
  const loadAvailableBooks = useCallback(async () => {
    try {
      const res: any = await apiClient.get("/admin/ebooks", { cache: "no-store" });
      const list = res?.data?.ebooks || res?.data || [];
      if (res?.success && Array.isArray(list)) {
        setAvailableBooks(
          list.map((b: any) => ({
            id: b.id,
            title: b.title,
            slug: b.slug,
            status: b.status || "PUBLISHED",
            author_name: b.author?.name || b.author_name || "",
            price: parseFloat(b.effective_price || b.sale_price || b.regular_price || "0"),
            regular_price: String(b.regular_price),
            sale_price: String(b.sale_price ?? b.regular_price),
            cover_image_url: b.cover_image_url,
          }))
        );
      }
    } catch (err) {
      console.error("Failed to load books:", err);
    }
  }, []);

  useEffect(() => {
    loadCombos();
    loadAvailableBooks();
  }, [loadCombos, loadAvailableBooks]);

  // Filtered & Sorted Combos
  const filteredCombos = useMemo(() => {
    const list = Array.isArray(combos) ? combos : [];
    const q = (search || "").toLowerCase().trim();
    const filtered = list.filter((c) => {
      const matchSearch =
        !q ||
        (c.title || "").toLowerCase().includes(q) ||
        (c.tagline || "").toLowerCase().includes(q) ||
        (c.slug || "").toLowerCase().includes(q) ||
        (c.books || []).some((b) => (b.title || "").toLowerCase().includes(q));
      const matchStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && Boolean(c.is_active)) ||
        (statusFilter === "inactive" && !c.is_active);
      return matchSearch && matchStatus;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "discount") return (b.discount_percentage || 0) - (a.discount_percentage || 0);
      if (sortBy === "price") return parseFloat(a.combo_price || "0") - parseFloat(b.combo_price || "0");
      if (sortBy === "newest") return (b.created_at || "").localeCompare(a.created_at || "");
      return (a.display_order || 0) - (b.display_order || 0);
    });
  }, [combos, search, statusFilter, sortBy]);

  // Calculations for Modal Form
  const selectedBooksSum = useMemo(() => {
    return formSelectedBooks.reduce((sum, bId) => {
      const b = availableBooks.find((book) => book.id === bId);
      return sum + (b ? b.price : 0);
    }, 0);
  }, [formSelectedBooks, availableBooks]);

  const formSavings = useMemo(() => {
    const offer = parseFloat(formComboPrice) || 0;
    return Math.max(0, selectedBooksSum - offer);
  }, [selectedBooksSum, formComboPrice]);

  const formDiscountPercent = useMemo(() => {
    if (selectedBooksSum <= 0) return 0;
    const offer = parseFloat(formComboPrice) || 0;
    return Math.max(0, Math.round(((selectedBooksSum - offer) / selectedBooksSum) * 100));
  }, [selectedBooksSum, formComboPrice]);

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingCombo(null);
    setFormTitle("");
    setFormSlug("");
    setFormTagline("");
    setFormDescription("");
    setFormCoverUrl("");
    setCoverInputMode("LOCAL");
    setFormBadgeText("স্পেশাল কম্বো অফার");
    setFormComboPrice("");
    setFormSelectedBooks([]);
    setFormIsActive(true);
    setFormDisplayOrder(combos.length);
    setErrorMessage("");
    setBookSearchQuery("");
    setModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (c: ComboItem) => {
    setEditingCombo(c);
    setFormTitle(c.title);
    setFormSlug(c.slug);
    setFormTagline(c.tagline || "");
    setFormDescription(c.description || "");
    setFormCoverUrl(c.cover_image_url || "");
    setCoverInputMode(c.cover_image_url && !c.cover_image_url.includes("/media/") ? "DRIVE_LINK" : "LOCAL");
    setFormBadgeText(c.badge_text || "স্পেশাল কম্বো অফার");
    setFormComboPrice(c.combo_price);
    setFormSelectedBooks((c.books || []).map((b) => b.id));
    setFormIsActive(c.is_active);
    setFormDisplayOrder(c.display_order || 0);
    setErrorMessage("");
    setBookSearchQuery("");
    setModalOpen(true);
  };

  // Toggle book selection
  const handleToggleBook = (bookId: string) => {
    setFormSelectedBooks((prev) =>
      prev.includes(bookId) ? prev.filter((id) => id !== bookId) : [...prev, bookId]
    );
  };

  // Save Combo (Create / Update)
  const handleSaveCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!formTitle.trim()) {
      setErrorMessage("কম্বো শিরোনাম পূরণ করা আবশ্যক।");
      return;
    }
    if (formSelectedBooks.length === 0) {
      setErrorMessage("কম্বোতে অন্তর্ভুক্ত করার জন্য অন্তত একটি বই নির্বাচন করুন।");
      return;
    }
    const offerPriceNum = parseFloat(formComboPrice);
    if (isNaN(offerPriceNum) || offerPriceNum < 0) {
      setErrorMessage("সঠিক কম্বো অফার মূল্য লিখুন।");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: formTitle.trim(),
        slug: formSlug.trim() || undefined,
        tagline: formTagline.trim() || "",
        description: formDescription.trim() || "",
        cover_image_url: formCoverUrl.trim() || "",
        ebook_ids: formSelectedBooks,
        regular_price: selectedBooksSum,
        combo_price: offerPriceNum,
        badge_text: formBadgeText.trim() || "স্পেশাল কম্বো অফার",
        is_active: formIsActive,
        display_order: formDisplayOrder,
      };

      if (editingCombo) {
        await apiClient.patch(`/admin/combos/${editingCombo.id}`, payload);
        showFeedback("কম্বো অফার সফলভাবে আপডেট হয়েছে।", "success");
      } else {
        await apiClient.post("/admin/combos", payload);
        showFeedback("নতুন কম্বো অফার সফলভাবে তৈরি হয়েছে।", "success");
      }

      setModalOpen(false);
      loadCombos();
    } catch (err: any) {
      setErrorMessage(err?.message || "কম্বো সংরক্ষণ করতে ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  // Toggle Active Status
  const handleToggleActive = async (combo: ComboItem) => {
    try {
      await apiClient.patch(`/admin/combos/${combo.id}`, {
        is_active: !combo.is_active,
      });
      setCombos((prev) =>
        prev.map((c) => (c.id === combo.id ? { ...c, is_active: !c.is_active } : c))
      );
      showFeedback(
        !combo.is_active ? "কম্বো অফারটি সক্রিয় করা হয়েছে।" : "কম্বো অফারটি নিষ্ক্রিয় করা হয়েছে।",
        "success"
      );
    } catch (err: any) {
      showFeedback(err?.message || "স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।", "error");
    }
  };

  // Duplicate Combo
  const handleDuplicateCombo = async (combo: ComboItem) => {
    try {
      await apiClient.post(`/admin/combos/${combo.id}/duplicate`);
      showFeedback(`"${combo.title}" এর একটি নিষ্ক্রিয় কপি তৈরি হয়েছে।`, "success");
      loadCombos();
    } catch (err: any) {
      showFeedback(err?.message || "কপি তৈরি করা সম্ভব হয়নি।", "error");
    }
  };

  // Delete Combo
  const handleDeleteCombo = async (combo: ComboItem) => {
    if (!confirm(`আপনি কি নিশ্চিত যে "${combo.title}" কম্বো অফারটি ডিলিট করতে চান?`)) return;
    try {
      await apiClient.delete(`/admin/combos/${combo.id}`);
      setCombos((prev) => prev.filter((c) => c.id !== combo.id));
      setSelectedIds((prev) => prev.filter((id) => id !== combo.id));
      showFeedback("কম্বো অফারটি সফলভাবে মুছে ফেলা হয়েছে।", "success");
    } catch (err: any) {
      showFeedback(err?.message || "কম্বো ডিলিট করা সম্ভব হয়নি।", "error");
    }
  };

  // Bulk Actions
  const handleBulkAction = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    if (bulkAction === "delete" && !confirm(`নির্বাচিত ${selectedIds.length} টি কম্বো মুছে ফেলতে চান?`)) return;
    setIsBulkRunning(true);
    try {
      const res: any = await apiClient.post("/admin/combos/bulk-action", {
        combo_ids: selectedIds,
        action: bulkAction,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "বাল্ক অ্যাকশন সম্পন্ন হয়েছে।", "success");
        setSelectedIds([]);
        setBulkAction("");
        loadCombos();
      }
    } catch (err: any) {
      showFeedback(err?.message || "বাল্ক অ্যাকশন ব্যর্থ হয়েছে।", "error");
    } finally {
      setIsBulkRunning(false);
    }
  };

  const handleCopyLink = (combo: ComboItem) => {
    const url = `${window.location.origin}/combos/${combo.slug}`;
    navigator.clipboard?.writeText(url);
    setCopiedId(combo.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Stats
  const comboList = Array.isArray(combos) ? combos : [];
  const activeCount = comboList.filter((c) => c.is_active).length;
  const maxDiscount =
    comboList.length > 0
      ? Math.max(...comboList.map((c) => c.discount_percentage || 0), 0)
      : 0;
  const totalBooksInCombos = comboList.reduce(
    (acc, c) => acc + (c.books_count || (c.books ? c.books.length : 0) || 0),
    0
  );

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

      {/* Header & Breadcrumb Card */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-gray-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-[#0b836c] transition">
              কন্ট্রোল প্যানেল
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <Link href="/dashboard/ebooks" className="hover:text-[#0b836c] transition">
              ২. ডিজিটাল ই-বুক ও স্টোরেজ
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span className="text-[#0b836c]">কম্বো ও বান্ডেল অফারসমূহ</span>
          </div>

          <div className="flex items-center gap-2.5 mt-1">
            <div className="p-2 rounded-xl bg-gradient-to-tr from-[#0b836c] to-teal-500 text-white shadow-xs shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-gray-900 truncate">
                কম্বো ও বান্ডেল বুক সেলস হাব
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                একাধিক বই একত্রিত করে বিশেষ ছাড় মূল্যে সিঙ্গেল অর্ডারে বিক্রয়ের প্যাকেজ পরিচালনা করুন।
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls (Responsive on Mobile) */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            onClick={loadCombos}
            disabled={loading}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 font-semibold text-xs transition shadow-xs"
            title="রিফ্রেশ করুন"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0b836c]" : ""}`} />
            <span>রিফ্রেশ</span>
          </button>

          <Link
            href="/dashboard/finance/products?mode=combos"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs transition shadow-xs"
            title="কম্বো ভিত্তিক সেলস, রেভিনিউ ও ক্রেতা তালিকা দেখুন"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>সেলস ও ক্রেতা রিপোর্ট</span>
          </Link>

          <Link
            href="/combos"
            target="_blank"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[#0b836c] font-semibold text-xs transition shadow-xs"
            title="স্টোরফ্রন্টে কম্বো পেজ দেখুন"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>স্টোরফ্রন্ট</span>
          </Link>

          <button
            onClick={handleOpenCreate}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg bg-[#0b836c] hover:bg-[#096e5b] text-white text-xs font-bold transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন কম্বো তৈরি করুন</span>
          </button>
        </div>
      </div>

      {/* Shared Module Navigation */}
      <EbooksModuleNav counts={{ combos: combos.length }} />

      {/* Stats Summary Cards (2x2 mobile, 4x1 desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-gray-100 p-3.5 sm:p-5 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              মোট কম্বো অফার
            </p>
            <p className="text-xl sm:text-2xl font-bold text-gray-900 mt-0.5 sm:mt-1">{combos.length} টি</p>
            <span className="text-[11px] sm:text-xs text-gray-500 block truncate">মোট তৈরি প্যাকেজ</span>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 p-3.5 sm:p-5 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              সক্রিয় অফার
            </p>
            <p className="text-xl sm:text-2xl font-bold text-[#0b836c] mt-0.5 sm:mt-1">{activeCount} টি লাইভ</p>
            <span className="text-[11px] sm:text-xs text-[#0b836c] block truncate">গ্রাহক অর্ডার করতে পারবেন</span>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 p-3.5 sm:p-5 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              সর্বোচ্চ ছাড় হার
            </p>
            <p className="text-xl sm:text-2xl font-bold text-purple-700 mt-0.5 sm:mt-1">{maxDiscount}% পর্যন্ত</p>
            <span className="text-[11px] sm:text-xs text-purple-600 block truncate">আকর্ষণীয় বান্ডেল ডিসকাউন্ট</span>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <TrendingDown className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 p-3.5 sm:p-5 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider truncate">
              অন্তর্ভুক্ত বই সংখ্যা
            </p>
            <p className="text-xl sm:text-2xl font-bold text-amber-600 mt-0.5 sm:mt-1">{totalBooksInCombos} টি বই</p>
            <span className="text-[11px] sm:text-xs text-amber-600 block truncate">সব কম্বোতে মোট যুক্ত বই</span>
          </div>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
        </div>
      </div>

      {/* Filter, Sort & Bulk Action Bar */}
      <div className="bg-white rounded-xl border border-gray-100 p-3.5 sm:p-4 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="কম্বো নাম, স্ল্যাগ বা বই দিয়ে খুঁজুন..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg text-xs border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setStatusFilter("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  statusFilter === "all"
                    ? "bg-[#0b836c] text-white shadow-xs"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                সকল ({combos.length})
              </button>
              <button
                onClick={() => setStatusFilter("active")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  statusFilter === "active"
                    ? "bg-[#0b836c] text-white shadow-xs"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                সক্রিয় ({activeCount})
              </button>
              <button
                onClick={() => setStatusFilter("inactive")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  statusFilter === "inactive"
                    ? "bg-[#0b836c] text-white shadow-xs"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                নিষ্ক্রিয় ({combos.length - activeCount})
              </button>
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
            >
              <option value="order">ক্রম অনুযায়ী</option>
              <option value="discount">সর্বোচ্চ ছাড় %</option>
              <option value="price">সর্বনিম্ন মূল্য</option>
              <option value="newest">সর্বশেষ তৈরি</option>
            </select>
          </div>
        </div>

        {/* Bulk Action Row */}
        {combos.length > 0 && (
          <div className="pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filteredCombos.length > 0 && selectedIds.length === filteredCombos.length}
                  onChange={(e) => {
                    if (e.target.checked) setSelectedIds(filteredCombos.map((c) => c.id));
                    else setSelectedIds([]);
                  }}
                  className="rounded text-[#0b836c] focus:ring-[#0b836c]"
                />
                <span>সব নির্বাচন</span>
              </label>
              <select
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-gray-50 font-medium text-gray-800 focus:outline-none"
              >
                <option value="">- বাল্ক অ্যাকশন -</option>
                <option value="activate">সক্রিয় করুন</option>
                <option value="deactivate">নিষ্ক্রিয় করুন</option>
                <option value="delete">মুছে ফেলুন</option>
              </select>
              <button
                onClick={handleBulkAction}
                disabled={!bulkAction || selectedIds.length === 0 || isBulkRunning}
                className="px-3 py-1.5 bg-[#0b836c] hover:bg-[#075e59] disabled:opacity-40 text-white text-xs font-bold rounded-lg transition cursor-pointer"
              >
                {isBulkRunning ? "চলছে..." : "প্রয়োগ করুন"}
              </button>
            </div>
            <span className="text-[11px] text-gray-500 font-mono">
              {selectedIds.length} / {filteredCombos.length} টি নির্বাচিত
            </span>
          </div>
        )}
      </div>

      {/* Combos Grid / List */}
      {loading ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center text-gray-400 shadow-sm">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#0b836c]" />
          <p className="text-xs font-semibold">কম্বো অফারসমূহ লোড হচ্ছে...</p>
        </div>
      ) : filteredCombos.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-10 sm:p-12 text-center shadow-sm">
          <Layers className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="font-bold text-sm text-gray-800">কোনো কম্বো অফার পাওয়া যায়নি</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
            {search
              ? "আপনার সার্চ অনুসন্ধানের সাথে কোনো কম্বো মিলছে না।"
              : "আপনার সিস্টেমে এখনো কোনো কম্বো অফার তৈরি করা হয়নি। উপরের বাটন দিয়ে তৈরি করুন।"}
          </p>
          <button
            onClick={handleOpenCreate}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0b836c] hover:bg-[#096e5b] text-white text-xs font-bold transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>প্রথম কম্বো অফার তৈরি করুন</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCombos.map((combo) => {
            const isChecked = selectedIds.includes(combo.id);
            return (
              <div
                key={combo.id}
                className={`bg-white rounded-xl border transition-all duration-200 overflow-hidden shadow-sm flex flex-col justify-between ${
                  isChecked
                    ? "border-[#0b836c] ring-1 ring-[#0b836c]/20"
                    : combo.is_active
                    ? "border-gray-100 hover:border-emerald-300"
                    : "border-gray-100 opacity-80"
                }`}
              >
                <div>
                  {/* Combo Card Header */}
                  <div className="p-3.5 sm:p-4 border-b border-gray-100 flex items-start justify-between gap-2.5 bg-gradient-to-r from-gray-50/70 to-white">
                    <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedIds((prev) => [...prev, combo.id]);
                          else setSelectedIds((prev) => prev.filter((id) => id !== combo.id));
                        }}
                        className="mt-1 rounded text-[#0b836c] focus:ring-[#0b836c] shrink-0"
                      />

                      <SafeCoverImage
                        src={combo.cover_image_url}
                        alt={combo.title}
                        className="w-12 h-16 sm:w-14 sm:h-[72px] object-cover rounded-lg shadow-xs border border-gray-200 shrink-0"
                        fallback={
                          <div className="w-12 h-16 sm:w-14 sm:h-[72px] rounded-lg bg-emerald-100 text-[#0b836c] flex flex-col items-center justify-center shrink-0 border border-emerald-200">
                            <Layers className="w-5 h-5 sm:w-6 sm:h-6" />
                            <span className="text-[9px] font-bold mt-1">কম্বো</span>
                          </div>
                        }
                      />

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            {combo.badge_text}
                          </span>
                          {combo.discount_percentage > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                              {combo.discount_percentage}% ছাড়
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 font-mono text-[10px]">
                            #{combo.display_order}
                          </span>
                        </div>
                        <h3 className="font-bold text-sm text-gray-900 leading-snug line-clamp-2">
                          {combo.title}
                        </h3>
                        {combo.tagline && (
                          <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{combo.tagline}</p>
                        )}
                      </div>
                    </div>

                    {/* Status Toggle Switch */}
                    <button
                      onClick={() => handleToggleActive(combo)}
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 transition ${
                        combo.is_active
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100"
                          : "bg-gray-100 text-gray-500 border border-gray-200 hover:bg-gray-200"
                      }`}
                      title={combo.is_active ? "নিষ্ক্রিয় করতে ক্লিক করুন" : "সক্রিয় করতে ক্লিক করুন"}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          combo.is_active ? "bg-emerald-500" : "bg-gray-400"
                        }`}
                      />
                      <span>{combo.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}</span>
                    </button>
                  </div>

                  {/* Included Books Section */}
                  <div className="p-3.5 sm:p-4 space-y-2">
                    <div className="text-[11px] font-bold text-gray-600 flex flex-wrap items-center justify-between gap-1">
                      <span className="flex items-center gap-1">
                        <BookOpen className="w-3.5 h-3.5 text-[#0b836c]" />
                        <span>অন্তর্ভুক্ত ই-বুকসমূহ ({combo.books_count}টি):</span>
                      </span>
                      <span className="text-gray-400 font-normal">
                        একক যোগফল: ৳{combo.regular_price}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {(combo.books || []).map((b, idx) => (
                        <div
                          key={b.id || idx}
                          className="flex items-center justify-between p-2 rounded-lg bg-gray-50 border border-gray-100 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <SafeCoverImage
                              src={b.cover_image_url}
                              alt={b.title}
                              className="w-6 h-8 object-cover rounded shadow-xs shrink-0"
                              fallback={
                                <div className="w-6 h-8 rounded bg-gray-200 flex items-center justify-center shrink-0 text-gray-400">
                                  <BookOpen className="w-3.5 h-3.5" />
                                </div>
                              }
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-gray-800 truncate block">
                                  {b.title}
                                </span>
                                {b.status && b.status !== "PUBLISHED" && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold shrink-0">
                                    {b.status}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-gray-400 truncate block">
                                {b.author_name}
                              </span>
                            </div>
                          </div>

                          <div className="text-right shrink-0 ml-2">
                            <span className="font-semibold text-gray-600 text-[11px] font-mono">
                              {formatBDT(b.sale_price || b.regular_price)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Combo Card Footer: Pricing & Action Buttons */}
                <div className="p-3.5 sm:p-4 bg-gray-50/70 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg sm:text-xl font-bold text-[#0b836c] font-mono">
                        {formatBDT(combo.combo_price)}
                      </span>
                      {parseFloat(combo.regular_price) > parseFloat(combo.combo_price) && (
                        <span className="text-xs text-gray-400 line-through font-mono">
                          {formatBDT(combo.regular_price)}
                        </span>
                      )}
                    </div>
                    {parseFloat(combo.savings_amount) > 0 && (
                      <span className="text-[10px] font-bold text-emerald-600 block">
                        গ্রাহকের সাশ্রয়: {formatBDT(combo.savings_amount)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(combo)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-600 text-xs font-semibold transition inline-flex items-center gap-1"
                      title="কম্বো লিংক কপি করুন"
                    >
                      {copiedId === combo.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDuplicateCombo(combo)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-amber-600 transition inline-flex items-center"
                      title="কম্বো ডুপ্লিকেট করুন"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>

                    <Link
                      href={`/combos/${combo.slug}`}
                      target="_blank"
                      className="min-h-[36px] px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-600 transition inline-flex items-center"
                      title="স্টোরফ্রন্টে দেখুন"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleOpenEdit(combo)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 transition inline-flex items-center gap-1 text-xs font-semibold"
                      title="এডিট করুন"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">এডিট</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteCombo(combo)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 transition inline-flex items-center"
                      title="ডিলিট করুন"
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

      {/* CREATE / EDIT COMBO MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-2xl my-auto max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-gray-200 flex items-center justify-between bg-gray-50/70 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="p-2 rounded-xl bg-[#0b836c] text-white shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm sm:text-base text-gray-900 truncate">
                    {editingCombo ? "কম্বো অফার সম্পাদনা করুন" : "নতুন কম্বো অফার তৈরি করুন"}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-gray-500 truncate">
                    একাধিক বই যুক্ত করে আকর্ষণীয় অফার মূল্যে বান্ডেল সেট করুন
                  </p>
                </div>
              </div>

              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveCombo} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Title & Slug */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    কম্বো শিরোনাম (Title) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="উদাঃ এইচএসসি বিজ্ঞান ৩টি বই কম্বো প্যাক"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    ইউআরএল স্ল্যাগ (Slug)
                  </label>
                  <input
                    type="text"
                    placeholder="ফাঁকা রাখলে টাইটেল থেকে তৈরি হবে"
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>
              </div>

              {/* Tagline & Badge */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    ট্যাগলাইন / সাব-টাইটেল (Tagline)
                  </label>
                  <input
                    type="text"
                    placeholder="উদাঃ সেরা ৩টি গাইড একসাথে বিশেষ অফারে"
                    value={formTagline}
                    onChange={(e) => setFormTagline(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    অফার ব্যাজ টেক্সট (Badge Text)
                  </label>
                  <input
                    type="text"
                    placeholder="উদাঃ স্পেশাল কম্বো অফার / ৪০% ছাড়"
                    value={formBadgeText}
                    onChange={(e) => setFormBadgeText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  />
                </div>
              </div>

              {/* Cover Image: Local Upload + Google Drive / URL + Live Preview */}
              <div className="p-3 rounded-xl bg-gray-50/70 border border-gray-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-gray-800">
                    কভার / ব্যানার ছবি (কম্পিউটার আপলোড অথবা গুগল ড্রাইভ লিংক)
                  </label>
                  <div className="inline-flex rounded-lg bg-gray-200/80 p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setCoverInputMode("LOCAL")}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
                        coverInputMode === "LOCAL"
                          ? "bg-white text-gray-900 shadow-xs"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      <Upload className="w-3 h-3" />
                      <span>কম্পিউটার আপলোড</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverInputMode("DRIVE_LINK")}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
                        coverInputMode === "DRIVE_LINK"
                          ? "bg-white text-[#0b836c] shadow-xs"
                          : "text-gray-600 hover:text-[#0b836c]"
                      }`}
                    >
                      <Link2 className="w-3 h-3" />
                      <span>গুগল ড্রাইভ / লিংক</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex-1 space-y-1.5">
                    {coverInputMode === "LOCAL" ? (
                      <div className="space-y-1.5">
                        <input
                          key="combo-cover-file-input"
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.gif,.avif,image/*"
                          disabled={uploadingCover}
                          onChange={(e) => handleCoverFileChange(e.target.files?.[0] || null)}
                          className="w-full text-xs bg-white border border-gray-200 rounded-lg p-1.5 text-gray-700 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-[11px] file:font-semibold file:bg-[#0b836c]/10 file:text-[#0b836c] hover:file:bg-[#0b836c]/20"
                        />
                        {uploadingCover ? (
                          <p className="text-[11px] text-[#0b836c] font-semibold flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>ছবি আপলোড হচ্ছে...</span>
                          </p>
                        ) : formCoverUrl ? (
                          <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-1">
                            <span className="truncate font-mono">{formCoverUrl}</span>
                            <button
                              type="button"
                              onClick={() => setFormCoverUrl("")}
                              className="text-rose-600 hover:underline font-semibold shrink-0"
                            >
                              মুছুন
                            </button>
                          </div>
                        ) : (
                          <p className="text-[10px] text-gray-500">
                            ফাঁকা রাখলে অন্তর্ভুক্ত ১ম বইটির কভার স্বয়ংক্রিয়ভাবে ব্যবহৃত হবে (সর্বোচ্চ ৫ MB)।
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <input
                          key="combo-cover-url-input"
                          type="text"
                          placeholder="https://drive.google.com/file/d/.../view অথবা সরাসরি ইমেজ URL"
                          value={formCoverUrl}
                          onChange={(e) => setFormCoverUrl(e.target.value)}
                          className="w-full px-3 py-2 bg-white rounded-lg text-xs border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                        />
                        <p className="text-[10px] text-gray-500">
                          গুগল ড্রাইভ লিংকের শেয়ারিং অপশন <em>&ldquo;Anyone with the link can view&rdquo;</em> রাখুন। ফাঁকা রাখলে ১ম বইয়ের কভার ব্যবহৃত হবে।
                        </p>
                      </div>
                    )}
                  </div>

                  {formCoverUrl && (
                    <div className="w-14 h-20 rounded-lg border border-gray-200 bg-white overflow-hidden shrink-0 shadow-xs">
                      <SafeCoverImage
                        src={formCoverUrl}
                        alt="Cover preview"
                        className="w-full h-full object-cover"
                        iconClassName="w-4 h-4 text-emerald-700/60"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Book Multi-Select Section */}
              <div className="border border-gray-200 rounded-xl p-3.5 sm:p-4 bg-gray-50/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-[#0b836c]" />
                    <span>অন্তর্ভুক্ত ই-বুকসমূহ ({formSelectedBooks.length}টি নির্বাচিত) *</span>
                  </label>
                  <span className="text-[11px] font-bold text-[#0b836c] font-mono">
                    একক মোট মূল্য: ৳{selectedBooksSum.toFixed(2)}
                  </span>
                </div>

                {/* Filter books search */}
                <input
                  type="text"
                  placeholder="বইয়ের নাম দিয়ে ফিল্টার করুন..."
                  value={bookSearchQuery}
                  onChange={(e) => setBookSearchQuery(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg text-xs border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
                />

                {/* Book Selection Checkboxes */}
                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                  {availableBooks
                    .filter((b) => !bookSearchQuery || b.title.toLowerCase().includes(bookSearchQuery.toLowerCase()))
                    .map((b) => {
                      const isSelected = formSelectedBooks.includes(b.id);
                      return (
                        <div
                          key={b.id}
                          onClick={() => handleToggleBook(b.id)}
                          className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition select-none ${
                            isSelected
                              ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-bold"
                              : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 transition ${
                                isSelected ? "bg-[#0b836c] text-white" : "border border-gray-300"
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                            <span className="truncate">{b.title}</span>
                            {b.status !== "PUBLISHED" && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold shrink-0">
                                {b.status}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-gray-500 font-mono shrink-0 ml-2">
                            {formatBDT(b.price)}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Pricing & Savings Preview Section */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-emerald-200/80 bg-emerald-50/40 rounded-xl p-3.5 sm:p-4">
                <div>
                  <label className="block text-xs font-bold text-gray-800 mb-1">
                    কম্বো অফার মূল্য (Combo Price - BDT) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="উদাঃ 450"
                    value={formComboPrice}
                    onChange={(e) => setFormComboPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-base font-bold text-[#0b836c] border border-emerald-300 bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#0b836c]"
                  />
                  <span className="text-[10px] text-gray-500 mt-0.5 block">
                    গ্রাহক এই একক মূল্যে পুরো কম্বো কিনবেন
                  </span>
                </div>

                <div className="flex flex-col justify-center space-y-1 bg-white p-3 rounded-lg border border-emerald-200">
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">বইগুলোর মূল দাম:</span>
                    <span className="font-bold text-gray-800 font-mono">৳{selectedBooksSum.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#0b836c] font-bold">গ্রাহকের সাশ্রয়:</span>
                    <span className="font-bold text-[#0b836c] font-mono">৳{formSavings.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs pt-1 border-t border-gray-100">
                    <span className="text-purple-700 font-bold">মোট ছাড়ের হার:</span>
                    <span className="font-bold text-purple-700">{formDiscountPercent}% অফ</span>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  কম্বোর বিস্তারিত বিবরণ (Description)
                </label>
                <textarea
                  rows={3}
                  placeholder="এই কম্বো প্যাকেজে কী কী সুবিধা আছে..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20"
                />
              </div>

              {/* Status and Display Order */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formIsActive}
                    onChange={(e) => setFormIsActive(e.target.checked)}
                    className="w-4 h-4 rounded text-[#0b836c] focus:ring-[#0b836c] border-gray-300"
                  />
                  <span className="text-xs font-bold text-gray-800">
                    এই কম্বো অফারটি সরাসরি সক্রিয় ও লাইভ থাকবে
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500 font-medium">ক্রম:</span>
                  <input
                    type="number"
                    value={formDisplayOrder}
                    onChange={(e) => setFormDisplayOrder(parseInt(e.target.value) || 0)}
                    className="w-16 px-2 py-1 rounded-lg text-xs border border-gray-200 text-center font-mono"
                  />
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 text-xs font-semibold transition"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#0b836c] hover:bg-[#096e5b] text-white text-xs font-bold transition shadow-xs disabled:opacity-50 flex items-center gap-2"
                >
                  {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingCombo ? "পরিবর্তন সংরক্ষণ করুন" : "কম্বো অফার তৈরি করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
