"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Layers,
  Lock,
  RotateCw,
  Search,
  ShieldAlert,
  Sparkles,
  StickyNote,
  Trash2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import { BookCoverFallback } from "@/components/catalog/ebook-card";
import { apiClient } from "@/lib/api-client";
import { getSessionEndReason, SessionEndReason } from "@/lib/auth-storage";
import { useLanguage } from "@/lib/language-context";
import { toBengaliNumerals } from "@/lib/utils";
import type { StudyNoteColor, StudyNoteType } from "@/hooks/useStudyTools";

interface GlobalStudyNote {
  id: string;
  ebook_id: string;
  ebook_title: string;
  ebook_slug: string;
  ebook_cover_url: string;
  category_name: string;
  page_number: number;
  note_type: StudyNoteType;
  color: StudyNoteColor;
  quote_text: string;
  note_text: string;
  is_mastered: boolean;
  created_at: string;
  updated_at: string;
}

interface GlobalStudyNoteBook {
  ebook_id: string;
  title: string;
  slug: string;
  cover_image_url: string;
  notes_count: number;
  flashcards_count: number;
}

interface GlobalStudyNotesSummary {
  total_notes: number;
  total_highlights: number;
  total_sticky_notes: number;
  total_flashcards: number;
  mastered_count: number;
  unmastered_count: number;
  books_count: number;
}

const EMPTY_SUMMARY: GlobalStudyNotesSummary = {
  total_notes: 0,
  total_highlights: 0,
  total_sticky_notes: 0,
  total_flashcards: 0,
  mastered_count: 0,
  unmastered_count: 0,
  books_count: 0,
};

const COLOR_META: Record<
  StudyNoteColor,
  { dot: string; card: string; badge: string; bn: string; en: string }
> = {
  yellow: {
    dot: "bg-amber-400",
    card: "border-amber-200/90 bg-amber-50/45 dark:border-amber-500/30 dark:bg-amber-500/10",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
    bn: "রিভিশন",
    en: "Revision",
  },
  emerald: {
    dot: "bg-emerald-400",
    card: "border-emerald-200/90 bg-emerald-50/45 dark:border-emerald-500/30 dark:bg-emerald-500/10",
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300",
    bn: "গুরুত্বপূর্ণ",
    en: "Important",
  },
  sky: {
    dot: "bg-sky-400",
    card: "border-sky-200/90 bg-sky-50/45 dark:border-sky-500/30 dark:bg-sky-500/10",
    badge: "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300",
    bn: "সূত্র/নিয়ম",
    en: "Formula",
  },
  rose: {
    dot: "bg-rose-400",
    card: "border-rose-200/90 bg-rose-50/45 dark:border-rose-500/30 dark:bg-rose-500/10",
    badge: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300",
    bn: "কঠিন/CQ",
    en: "Hard/CQ",
  },
};

function computeLocalSummary(items: GlobalStudyNote[]): GlobalStudyNotesSummary {
  const bookIds = new Set<string>();
  let totalHighlights = 0;
  let totalStickyNotes = 0;
  let totalFlashcards = 0;
  let masteredCount = 0;
  for (const item of items) {
    bookIds.add(item.ebook_id);
    if (item.note_type === "highlight") totalHighlights += 1;
    else if (item.note_type === "flashcard") totalFlashcards += 1;
    else totalStickyNotes += 1;
    if (item.is_mastered) masteredCount += 1;
  }
  return {
    total_notes: items.length,
    total_highlights: totalHighlights,
    total_sticky_notes: totalStickyNotes,
    total_flashcards: totalFlashcards,
    mastered_count: masteredCount,
    unmastered_count: Math.max(0, items.length - masteredCount),
    books_count: bookIds.size,
  };
}

export default function AllLibraryNotesPage() {
  const { language } = useLanguage();
  const isEn = language === "en";
  const fmtNum = useCallback(
    (n: number) => (isEn ? String(n) : toBengaliNumerals(n)),
    [isEn]
  );

  const [items, setItems] = useState<GlobalStudyNote[]>([]);
  const [books, setBooks] = useState<GlobalStudyNoteBook[]>([]);
  const [summary, setSummary] = useState<GlobalStudyNotesSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authState, setAuthState] = useState<"none" | "login_required" | SessionEndReason>("none");

  // UI state
  const [activeTab, setActiveTab] = useState<"notes" | "flashcards">("notes");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBookId, setSelectedBookId] = useState<string>("all");
  const [selectedType, setSelectedType] = useState<StudyNoteType | "all">("all");
  const [selectedColor, setSelectedColor] = useState<StudyNoteColor | "all">("all");
  const [masteryFilter, setMasteryFilter] = useState<"all" | "pending" | "mastered">("all");

  // Flashcard deck state
  const [deckMode, setDeckMode] = useState<"flashcard" | "all">("all");
  const [cardIdx, setCardIdx] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);

  // Mutation feedback state
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadAllNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuthState("none");
    try {
      const res: any = await apiClient.get("/study-notes?limit=500");
      if (res?.success && res.data) {
        const loadedItems: GlobalStudyNote[] = Array.isArray(res.data.items)
          ? res.data.items
          : [];
        const loadedBooks: GlobalStudyNoteBook[] = Array.isArray(res.data.books)
          ? res.data.books
          : [];
        const loadedSummary: GlobalStudyNotesSummary = res.data.summary || computeLocalSummary(loadedItems);
        setItems(loadedItems);
        setBooks(loadedBooks);
        setSummary(loadedSummary);
        setDeckMode(loadedSummary.total_flashcards > 0 ? "flashcard" : "all");
      }
    } catch (err: any) {
      const status = err?.status;
      const detailCode = err?.details?.code || err?.code;
      const storedReason = getSessionEndReason();
      if (
        status === 401 ||
        detailCode === "AUTH_REQUIRED" ||
        detailCode === "DEVICE_REVOKED" ||
        detailCode === "SESSION_EXPIRED" ||
        detailCode === "TOKEN_REVOKED"
      ) {
        if (detailCode === "DEVICE_REVOKED" || storedReason === "device_revoked") {
          setAuthState("device_revoked");
        } else if (detailCode === "SESSION_EXPIRED" || storedReason === "session_expired") {
          setAuthState("session_expired");
        } else if (detailCode === "TOKEN_REVOKED" || storedReason === "token_revoked") {
          setAuthState("token_revoked");
        } else {
          setAuthState("login_required");
        }
      } else {
        setError(
          err?.message ||
            (isEn ? "Failed to load saved notes." : "সেভ করা নোটগুলো লোড করা যায়নি।")
        );
      }
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    loadAllNotes();
  }, [loadAllNotes]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedBookId !== "all" && item.ebook_id !== selectedBookId) return false;
      if (selectedColor !== "all" && item.color !== selectedColor) return false;
      if (masteryFilter === "pending" && item.is_mastered) return false;
      if (masteryFilter === "mastered" && !item.is_mastered) return false;
      if (activeTab === "notes" && selectedType !== "all" && item.note_type !== selectedType) {
        return false;
      }
      if (q) {
        const hay = `${item.ebook_title} ${item.quote_text} ${item.note_text}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, searchQuery, selectedBookId, selectedColor, masteryFilter, selectedType, activeTab]);

  const flashcardDeck = useMemo(() => {
    if (deckMode === "flashcard") {
      return filteredItems.filter((n) => n.note_type === "flashcard");
    }
    return filteredItems;
  }, [filteredItems, deckMode]);

  const safeCardIdx = flashcardDeck.length > 0 ? Math.min(cardIdx, flashcardDeck.length - 1) : 0;
  const activeCard = flashcardDeck[safeCardIdx];

  useEffect(() => {
    setCardIdx(0);
    setIsCardFlipped(false);
  }, [selectedBookId, selectedColor, masteryFilter, searchQuery, deckMode]);

  useEffect(() => {
    if (activeTab !== "flashcards" || flashcardDeck.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        setIsCardFlipped((f) => !f);
      } else if (e.code === "ArrowRight" && flashcardDeck.length > 1) {
        setIsCardFlipped(false);
        setCardIdx((idx) => (idx + 1) % flashcardDeck.length);
      } else if (e.code === "ArrowLeft" && flashcardDeck.length > 1) {
        setIsCardFlipped(false);
        setCardIdx((idx) => (idx - 1 + flashcardDeck.length) % flashcardDeck.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab, flashcardDeck.length]);

  const handleToggleMastered = async (note: GlobalStudyNote) => {
    setBusyId(note.id);
    setActionError(null);
    const nextValue = !note.is_mastered;
    try {
      const res: any = await apiClient.patch(
        `/ebooks/${note.ebook_id}/study-notes/${note.id}`,
        { is_mastered: nextValue }
      );
      if (res?.success) {
        setItems((prev) => {
          const updated = prev.map((n) =>
            n.id === note.id ? { ...n, is_mastered: nextValue } : n
          );
          setSummary(computeLocalSummary(updated));
          return updated;
        });
      }
    } catch (err: any) {
      setActionError(
        err?.message ||
          (isEn ? "Could not update mastery status." : "আয়ত্ত স্ট্যাটাস আপডেট করা যায়নি।")
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteNote = async (note: GlobalStudyNote) => {
    if (confirmDeleteId !== note.id) {
      setConfirmDeleteId(note.id);
      return;
    }
    setBusyId(note.id);
    setActionError(null);
    try {
      await apiClient.delete(`/ebooks/${note.ebook_id}/study-notes/${note.id}`);
      setConfirmDeleteId(null);
      setItems((prev) => {
        const updated = prev.filter((n) => n.id !== note.id);
        setSummary(computeLocalSummary(updated));
        setBooks((prevBooks) =>
          prevBooks
            .map((b) => {
              if (b.ebook_id !== note.ebook_id) return b;
              return {
                ...b,
                notes_count: Math.max(0, b.notes_count - 1),
                flashcards_count:
                  note.note_type === "flashcard"
                    ? Math.max(0, b.flashcards_count - 1)
                    : b.flashcards_count,
              };
            })
            .filter((b) => b.notes_count > 0)
        );
        return updated;
      });
    } catch (err: any) {
      setActionError(
        err?.message || (isEn ? "Could not delete note." : "নোট মুছে ফেলা যায়নি।")
      );
    } finally {
      setBusyId(null);
    }
  };

  const renderTypeBadge = (t: StudyNoteType) => {
    if (t === "flashcard") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 px-2 py-0.5 text-[10px] font-bold">
          <Layers className="h-3 w-3" />
          {isEn ? "Flashcard" : "ফ্ল্যাশকার্ড"}
        </span>
      );
    }
    if (t === "highlight") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold">
          <Highlighter className="h-3 w-3" />
          {isEn ? "Highlight" : "হাইলাইট"}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 px-2 py-0.5 text-[10px] font-bold">
        <StickyNote className="h-3 w-3" />
        {isEn ? "Sticky Note" : "স্টিকি নোট"}
      </span>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 sm:py-10 space-y-6">
      {/* Top Breadcrumb + Header */}
      <div className="space-y-4">
        <Link
          href="/library"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B836C] transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{isEn ? "Back to My Library" : "আমার লাইব্রেরিতে ফিরুন"}</span>
        </Link>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#0B836C] to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-emerald-900/15 shrink-0">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {isEn ? "My Notes & Flashcards" : "আমার সব নোট ও ফ্ল্যাশকার্ড"}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                {isEn
                  ? "Review saved AI answers, highlights, notes, and flashcards from every book in one place."
                  : "রিডারে না ঢুকেই সব বই থেকে সেভ করা AI উত্তর, নোট, হাইলাইট ও ফ্ল্যাশকার্ড একসাথে দেখুন ও রিভিশন দিন।"}
              </p>
            </div>
          </div>

          <Button asChild variant="outline" className="text-xs font-semibold self-start md:self-auto">
            <Link href="/library">
              <BookOpen className="h-3.5 w-3.5 mr-1.5 text-[#0B836C]" />
              {isEn ? "Open Library" : "বইয়ের তালিকা"}
            </Link>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="py-24 text-center text-slate-400 text-sm">
          {isEn ? "Loading your notes and flashcards..." : "আপনার নোট ও ফ্ল্যাশকার্ড লোড হচ্ছে..."}
        </div>
      ) : authState !== "none" ? (
        <div
          className={`p-8 sm:p-10 text-center border rounded-2xl max-w-xl mx-auto ${
            authState === "device_revoked"
              ? "border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
              : "border-emerald-200/80 bg-[#F0FAF7] text-slate-800 dark:border-emerald-900/60 dark:bg-slate-900 dark:text-slate-100"
          }`}
        >
          <div
            className={`h-12 w-12 rounded-2xl mx-auto mb-3 flex items-center justify-center ${
              authState === "device_revoked"
                ? "bg-amber-100 text-amber-600 dark:bg-amber-900/50 dark:text-amber-300"
                : "bg-emerald-100 text-[#075E59] dark:bg-emerald-900/50 dark:text-emerald-300"
            }`}
          >
            {authState === "device_revoked" ? (
              <ShieldAlert className="h-6 w-6" />
            ) : (
              <Lock className="h-6 w-6" />
            )}
          </div>
          <h2 className="text-lg font-bold mb-1.5">
            {authState === "device_revoked"
              ? "এই ডিভাইস থেকে লগআউট হয়েছে"
              : authState === "session_expired" || authState === "token_revoked"
              ? "লগইন সেশন শেষ হয়েছে"
              : isEn
              ? "Sign in to view your notes"
              : "নোট ও ফ্ল্যাশকার্ড দেখতে লগইন করুন"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
            {isEn
              ? "All notes and flashcards saved inside your books are synced securely to your account."
              : "রিডারে সেভ করা আপনার সব নোট ও ফ্ল্যাশকার্ড অ্যাকাউন্টে সুরক্ষিত ও সিঙ্ক করা আছে।"}
          </p>
          <Button asChild className="mt-5 bg-[#07866F] hover:bg-[#075E59] text-white font-semibold px-6">
            <Link href="/login?next=/library/notes">
              {isEn ? "Sign In" : "লগইন করুন"}
            </Link>
          </Button>
        </div>
      ) : error ? (
        <div className="p-8 text-center border border-rose-200 dark:border-rose-900/60 rounded-2xl bg-rose-50/50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-8 w-8 mx-auto mb-2" />
          <p className="text-sm font-semibold">{error}</p>
          <Button variant="outline" className="mt-4 text-xs" onClick={loadAllNotes}>
            {isEn ? "Try Again" : "আবার চেষ্টা করুন"}
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="p-12 sm:p-16 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-900/40">
          <Layers className="h-14 w-14 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">
            {isEn ? "No notes or flashcards saved yet" : "এখনো কোনো নোট বা ফ্ল্যাশকার্ড সেভ করা হয়নি"}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5 mb-6 max-w-md mx-auto leading-relaxed">
            {isEn
              ? "Open any book in the reader and save highlights, notes, or AI Assistant answers as notes or flashcards—they will all appear here automatically."
              : "যেকোনো বইয়ের রিডারে ঢুকে হাইলাইট, নোট অথবা AI অ্যাসিস্ট্যান্টের উত্তর নোট/ফ্ল্যাশকার্ড হিসেবে সেভ করুন—সবগুলো এখানে অটোমেটিক চলে আসবে।"}
          </p>
          <Button asChild className="bg-[#0B836C] hover:bg-[#075E59] text-white font-semibold">
            <Link href="/library">
              {isEn ? "Go to My Books" : "আমার বইগুলোতে যান"}
            </Link>
          </Button>
        </div>
      ) : (
        <>
          {/* Summary Stats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-medium text-slate-500">
                {isEn ? "Total Saved" : "মোট সংরক্ষিত"}
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                {fmtNum(summary.total_notes)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isEn
                  ? `${summary.books_count} books`
                  : `${fmtNum(summary.books_count)}টি বই থেকে`}
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/25 p-4">
              <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                {isEn ? "Notes & Highlights" : "নোট ও হাইলাইট"}
              </p>
              <p className="text-2xl font-bold text-sky-900 dark:text-sky-100 mt-0.5">
                {fmtNum(summary.total_sticky_notes + summary.total_highlights)}
              </p>
              <p className="text-[11px] text-sky-600/80 dark:text-sky-400/80 mt-0.5">
                {isEn
                  ? `${summary.total_sticky_notes} notes • ${summary.total_highlights} highlights`
                  : `${fmtNum(summary.total_sticky_notes)} নোট • ${fmtNum(summary.total_highlights)} হাইলাইট`}
              </p>
            </div>
            <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/25 p-4">
              <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                {isEn ? "Flashcards" : "ফ্ল্যাশকার্ড"}
              </p>
              <p className="text-2xl font-bold text-indigo-900 dark:text-indigo-100 mt-0.5">
                {fmtNum(summary.total_flashcards)}
              </p>
              <p className="text-[11px] text-indigo-600/80 dark:text-indigo-400/80 mt-0.5">
                {isEn ? "Ready to flip & revise" : "উল্টে রিভিশনের জন্য প্রস্তুত"}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-4">
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                {isEn ? "Mastered" : "আয়ত্ত হয়েছে"}
              </p>
              <p className="text-2xl font-bold text-emerald-900 dark:text-emerald-100 mt-0.5">
                {fmtNum(summary.mastered_count)}
              </p>
              <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                {isEn
                  ? `${summary.unmastered_count} left to review`
                  : `${fmtNum(summary.unmastered_count)}টি রিভিশন বাকি`}
              </p>
            </div>
          </div>

          {actionError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 flex items-center justify-between gap-2">
              <span>{actionError}</span>
              <button
                onClick={() => setActionError(null)}
                className="font-semibold underline shrink-0"
              >
                {isEn ? "Dismiss" : "বন্ধ করুন"}
              </button>
            </div>
          )}

          {/* Main Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1">
              <button
                onClick={() => setActiveTab("notes")}
                className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  activeTab === "notes"
                    ? "bg-white dark:bg-slate-800 text-[#0B836C] dark:text-emerald-300 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <StickyNote className="h-3.5 w-3.5" />
                <span>
                  {isEn
                    ? `All Notes (${items.length})`
                    : `সব নোট ও হাইলাইট (${fmtNum(items.length)})`}
                </span>
              </button>
              <button
                onClick={() => {
                  setActiveTab("flashcards");
                  setIsCardFlipped(false);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  activeTab === "flashcards"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>
                  {isEn
                    ? `Flashcard Deck (${summary.total_flashcards})`
                    : `ফ্ল্যাশকার্ড ডেক (${fmtNum(summary.total_flashcards)})`}
                </span>
              </button>
            </div>

            {activeTab === "flashcards" && (
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 text-[11px]">
                <button
                  onClick={() => setDeckMode("flashcard")}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    deckMode === "flashcard"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {isEn
                    ? `Flashcards only (${summary.total_flashcards})`
                    : `শুধু ফ্ল্যাশকার্ড (${fmtNum(summary.total_flashcards)})`}
                </button>
                <button
                  onClick={() => setDeckMode("all")}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    deckMode === "all"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {isEn
                    ? `All notes as cards (${items.length})`
                    : `সব নোট কার্ড আকারে (${fmtNum(items.length)})`}
                </button>
              </div>
            )}
          </div>

          {/* Search & Filters Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isEn
                      ? "Search by book, topic, formula, or note text..."
                      : "বইয়ের নাম, টপিক, সূত্র বা নোটের লেখা দিয়ে খুঁজুন..."
                  }
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B836C]/40"
                />
              </div>

              <select
                value={selectedBookId}
                onChange={(e) => setSelectedBookId(e.target.value)}
                aria-label={isEn ? "Filter by book" : "বই অনুযায়ী ফিল্টার"}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B836C]/40 sm:max-w-[260px]"
              >
                <option value="all">
                  {isEn
                    ? `All books (${books.length})`
                    : `সব বই (${fmtNum(books.length)})`}
                </option>
                {books.map((b) => (
                  <option key={b.ebook_id} value={b.ebook_id}>
                    {b.title} ({fmtNum(b.notes_count)})
                  </option>
                ))}
              </select>

              <select
                value={masteryFilter}
                onChange={(e) => setMasteryFilter(e.target.value as "all" | "pending" | "mastered")}
                aria-label={isEn ? "Filter by mastery" : "আয়ত্ত স্ট্যাটাস"}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B836C]/40"
              >
                <option value="all">{isEn ? "All statuses" : "সব স্ট্যাটাস"}</option>
                <option value="pending">{isEn ? "Needs review" : "রিভিশন বাকি"}</option>
                <option value="mastered">{isEn ? "Mastered" : "আয়ত্ত হয়েছে"}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {activeTab === "notes" && (
                <>
                  {(["all", "note", "highlight", "flashcard"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setSelectedType(t)}
                      className={`px-2.5 py-1 rounded-full font-semibold transition border ${
                        selectedType === t
                          ? "bg-[#0B836C] border-[#0B836C] text-white"
                          : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#0B836C]/60"
                      }`}
                    >
                      {t === "all"
                        ? isEn
                          ? "All types"
                          : "সব ধরন"
                        : t === "note"
                        ? isEn
                          ? "Notes"
                          : "নোট"
                        : t === "highlight"
                        ? isEn
                          ? "Highlights"
                          : "হাইলাইট"
                        : isEn
                        ? "Flashcards"
                        : "ফ্ল্যাশকার্ড"}
                    </button>
                  ))}
                  <span className="mx-1 text-slate-300 dark:text-slate-700">|</span>
                </>
              )}

              <button
                onClick={() => setSelectedColor("all")}
                className={`px-2.5 py-1 rounded-full font-semibold transition border ${
                  selectedColor === "all"
                    ? "bg-slate-800 dark:bg-slate-200 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900"
                    : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {isEn ? "All colors" : "সব রঙ"}
              </button>
              {(["yellow", "emerald", "sky", "rose"] as StudyNoteColor[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setSelectedColor(c)}
                  className={`px-2.5 py-1 rounded-full font-semibold flex items-center gap-1.5 transition border ${
                    selectedColor === c
                      ? "bg-slate-800 dark:bg-slate-200 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900"
                      : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${COLOR_META[c].dot}`} />
                  <span>{isEn ? COLOR_META[c].en : COLOR_META[c].bn}</span>
                </button>
              ))}
            </div>
          </div>

          {/* TAB 1: NOTES LIST */}
          {activeTab === "notes" && (
            <>
              {filteredItems.length === 0 ? (
                <div className="p-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-500">
                  {isEn
                    ? "No saved items match the current filters."
                    : "এই ফিল্টারে কোনো নোট বা ফ্ল্যাশকার্ড পাওয়া যায়নি।"}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredItems.map((note) => {
                    const meta = COLOR_META[note.color] || COLOR_META.yellow;
                    const isBusy = busyId === note.id;
                    const confirming = confirmDeleteId === note.id;
                    return (
                      <div
                        key={note.id}
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition shadow-sm ${meta.card}`}
                      >
                        <div className="space-y-2.5">
                          {/* Book & Metadata Row */}
                          <div className="flex items-start justify-between gap-2.5">
                            <Link
                              href={`/reader/${note.ebook_id}`}
                              className="flex items-center gap-2.5 min-w-0 group"
                            >
                              <div className="h-11 w-8 rounded-md overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0 border border-slate-300/60 dark:border-slate-700">
                                <SafeCoverImage
                                  src={note.ebook_cover_url}
                                  alt={note.ebook_title}
                                  className="h-full w-full object-cover"
                                  fallback={
                                    <BookCoverFallback
                                      title={note.ebook_title}
                                      author=""
                                    />
                                  }
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-[#0B836C] transition">
                                  {note.ebook_title || (isEn ? "E-Book" : "ই-বুক")}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  <span className="text-[10px] font-mono font-semibold bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-700">
                                    {isEn
                                      ? `Page ${note.page_number}`
                                      : `পৃষ্ঠা ${fmtNum(note.page_number)}`}
                                  </span>
                                  {renderTypeBadge(note.note_type)}
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                                  >
                                    <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                                    {isEn ? meta.en : meta.bn}
                                  </span>
                                </div>
                              </div>
                            </Link>
                          </div>

                          {/* Quote / Prompt */}
                          {note.quote_text && (
                            <p className="text-xs font-semibold text-slate-900 dark:text-white bg-white/75 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 rounded-xl px-3 py-2 leading-relaxed">
                              “{note.quote_text}”
                            </p>
                          )}

                          {/* Body / Answer */}
                          {note.note_text && (
                            <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                              {note.note_text}
                            </p>
                          )}
                        </div>

                        {/* Actions Footer */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80">
                          <div className="flex items-center gap-1.5">
                            <button
                              disabled={isBusy}
                              onClick={() => handleToggleMastered(note)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
                                note.is_mastered
                                  ? "bg-emerald-600 border-emerald-600 text-white"
                                  : "bg-white/80 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600"
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                {note.is_mastered
                                  ? isEn
                                    ? "Mastered"
                                    : "আয়ত্ত ✓"
                                  : isEn
                                  ? "Mark mastered"
                                  : "আয়ত্ত মার্ক"}
                              </span>
                            </button>

                            <button
                              disabled={isBusy}
                              onClick={() => handleDeleteNote(note)}
                              onBlur={() => {
                                if (confirmDeleteId === note.id) setConfirmDeleteId(null);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
                                confirming
                                  ? "bg-rose-600 border-rose-600 text-white"
                                  : "bg-white/80 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-300"
                              }`}
                              title={isEn ? "Delete note" : "মুছে ফেলুন"}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>
                                {confirming
                                  ? isEn
                                    ? "Confirm?"
                                    : "নিশ্চিত?"
                                  : isEn
                                  ? "Delete"
                                  : "মুছুন"}
                              </span>
                            </button>
                          </div>

                          <Link
                            href={`/reader/${note.ebook_id}`}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B836C] dark:text-emerald-400 hover:underline"
                          >
                            <span>{isEn ? "Open Book" : "বই খুলুন"}</span>
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TAB 2: INTERACTIVE FLASHCARD DECK */}
          {activeTab === "flashcards" && (
            <div className="max-w-2xl mx-auto space-y-4">
              {activeCard ? (
                <>
                  <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                    <span className="font-semibold text-[#0B836C] dark:text-emerald-400">
                      {isEn
                        ? `Card ${safeCardIdx + 1} / ${flashcardDeck.length}`
                        : `কার্ড ${fmtNum(safeCardIdx + 1)} / ${fmtNum(flashcardDeck.length)}`}
                    </span>
                    <span className="truncate max-w-[65%] font-medium">
                      {activeCard.ebook_title} •{" "}
                      {isEn
                        ? `Page ${activeCard.page_number}`
                        : `পৃষ্ঠা ${fmtNum(activeCard.page_number)}`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsCardFlipped((f) => !f)}
                    className={`w-full min-h-[270px] rounded-3xl border p-6 sm:p-8 flex flex-col justify-between text-center shadow-xl transition-all duration-200 select-none ${
                      isCardFlipped
                        ? "bg-gradient-to-br from-[#064E3B] via-[#0B5D4E] to-slate-950 border-emerald-400/60 text-white"
                        : "bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 border-slate-700 hover:border-emerald-500/60 text-white"
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-emerald-300 font-semibold">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            (COLOR_META[activeCard.color] || COLOR_META.yellow).dot
                          }`}
                        />
                        {isEn
                          ? (COLOR_META[activeCard.color] || COLOR_META.yellow).en
                          : (COLOR_META[activeCard.color] || COLOR_META.yellow).bn}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <RotateCw className="h-3.5 w-3.5" />
                        {isCardFlipped
                          ? isEn
                            ? "Answer / Note"
                            : "উত্তর / ব্যাখ্যা"
                          : isEn
                          ? "Question / Topic"
                          : "প্রশ্ন / টপিক"}
                      </span>
                    </div>

                    <div className="my-6 max-h-[260px] overflow-y-auto px-1">
                      {!isCardFlipped ? (
                        <p className="text-base sm:text-lg font-bold leading-relaxed text-white whitespace-pre-wrap break-words">
                          {activeCard.quote_text ||
                            activeCard.note_text ||
                            (isEn
                              ? `Revision card from page ${activeCard.page_number}`
                              : `পৃষ্ঠা ${fmtNum(activeCard.page_number)}-এর রিভিশন নোট`)}
                        </p>
                      ) : (
                        <p className="text-sm sm:text-base text-emerald-100 leading-relaxed whitespace-pre-wrap break-words">
                          {activeCard.note_text || activeCard.quote_text}
                        </p>
                      )}
                    </div>

                    <div className="w-full flex items-center justify-between text-[11px] text-slate-300/80">
                      <span>
                        {isEn
                          ? "Click or press Space to flip"
                          : "উল্টাতে কার্ডে ক্লিক করুন (বা Space)"}
                      </span>
                      {activeCard.is_mastered && (
                        <span className="text-emerald-300 font-bold inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isEn ? "Mastered" : "জানা হয়েছে"}
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      variant="outline"
                      disabled={flashcardDeck.length <= 1}
                      onClick={() => {
                        setIsCardFlipped(false);
                        setCardIdx(
                          (safeCardIdx - 1 + flashcardDeck.length) % flashcardDeck.length
                        );
                      }}
                      className="text-xs font-semibold"
                    >
                      <ChevronLeft className="h-4 w-4 mr-1" />
                      {isEn ? "Previous" : "আগেরটি"}
                    </Button>

                    <Button
                      disabled={busyId === activeCard.id}
                      onClick={() => handleToggleMastered(activeCard)}
                      variant={activeCard.is_mastered ? "default" : "outline"}
                      className={`text-xs font-semibold ${
                        activeCard.is_mastered
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                          : ""
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4 mr-1" />
                      {activeCard.is_mastered
                        ? isEn
                          ? "Mastered ✓"
                          : "আয়ত্ত ✓"
                        : isEn
                        ? "Mark Mastered"
                        : "জানা হয়েছে"}
                    </Button>

                    <Button
                      variant="outline"
                      disabled={flashcardDeck.length <= 1}
                      onClick={() => {
                        setIsCardFlipped(false);
                        setCardIdx((safeCardIdx + 1) % flashcardDeck.length);
                      }}
                      className="text-xs font-semibold"
                    >
                      {isEn ? "Next" : "পরেরটি"}
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>

                  <div className="text-center pt-1">
                    <Link
                      href={`/reader/${activeCard.ebook_id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B836C] dark:text-emerald-400 hover:underline"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>
                        {isEn
                          ? `Open "${activeCard.ebook_title}" (Page ${activeCard.page_number})`
                          : `"${activeCard.ebook_title}" বইটি খুলুন (পৃষ্ঠা ${fmtNum(activeCard.page_number)})`}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </>
              ) : (
                <div className="p-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                  <Layers className="h-10 w-10 text-slate-400 mx-auto" />
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {deckMode === "flashcard" && summary.total_flashcards === 0
                      ? isEn
                        ? "You have no items saved specifically as flashcards yet, but you can flip through all your notes."
                        : "শুধু ফ্ল্যাশকার্ড টাইপের কোনো কার্ড এখনো নেই—তবে আপনি চাইলে সব নোট কার্ড আকারে উল্টে রিভিশন দিতে পারেন।"
                      : isEn
                      ? "No flashcards match the current filters."
                      : "এই ফিল্টারে কোনো ফ্ল্যাশকার্ড পাওয়া যায়নি।"}
                  </p>
                  {deckMode === "flashcard" && items.length > 0 && (
                    <Button
                      size="sm"
                      onClick={() => setDeckMode("all")}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs"
                    >
                      {isEn
                        ? `Show all notes as cards (${items.length})`
                        : `সব নোট কার্ড আকারে দেখান (${fmtNum(items.length)})`}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
