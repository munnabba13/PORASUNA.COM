"use client";

import React, { useState, useMemo } from "react";
import {
  X,
  Bookmark,
  Highlighter,
  Layers,
  Plus,
  Trash2,
  CheckCircle2,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toBengaliNumerals } from "@/lib/utils";
import {
  BookmarkItem,
  StudyNoteItem,
  StudyNoteColor,
  StudyNoteType,
} from "@/hooks/useStudyTools";

interface StudyNotesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: "bookmarks" | "notes" | "flashcards";
  currentPage: number;
  disabled?: boolean;
  bookmarks: BookmarkItem[];
  studyNotes: StudyNoteItem[];
  onAddBookmark: (page: number, title?: string, snippet?: string) => Promise<any>;
  onDeleteBookmark: (id: string) => Promise<any>;
  onAddStudyNote: (payload: {
    page_number: number;
    note_type?: StudyNoteType;
    color?: StudyNoteColor;
    quote_text?: string;
    note_text?: string;
  }) => Promise<any>;
  onUpdateStudyNote: (
    id: string,
    patch: Partial<Pick<StudyNoteItem, "color" | "quote_text" | "note_text" | "is_mastered">>
  ) => Promise<any>;
  onDeleteStudyNote: (id: string) => Promise<any>;
  onJumpToPage: (page: number) => void;
  getCurrentPageSnippet?: () => Promise<string>;
}

const COLOR_STYLES: Record<StudyNoteColor, { dot: string; card: string; label: string }> = {
  yellow: {
    dot: "bg-amber-400",
    card: "bg-amber-500/10 border-amber-500/35",
    label: "রিভিশন",
  },
  emerald: {
    dot: "bg-emerald-400",
    card: "bg-emerald-500/10 border-emerald-500/35",
    label: "গুরুত্বপূর্ণ",
  },
  sky: {
    dot: "bg-sky-400",
    card: "bg-sky-500/10 border-sky-500/35",
    label: "সূত্র/নিয়ম",
  },
  rose: {
    dot: "bg-rose-400",
    card: "bg-rose-500/10 border-rose-500/35",
    label: "কঠিন/CQ",
  },
};

export function StudyNotesDrawer({
  isOpen,
  onClose,
  initialTab = "bookmarks",
  currentPage,
  disabled = false,
  bookmarks,
  studyNotes,
  onAddBookmark,
  onDeleteBookmark,
  onAddStudyNote,
  onUpdateStudyNote,
  onDeleteStudyNote,
  onJumpToPage,
  getCurrentPageSnippet,
}: StudyNotesDrawerProps) {
  const [activeTab, setActiveTab] = useState<"bookmarks" | "notes" | "flashcards">(initialTab);
  const [bmTitle, setBmTitle] = useState("");
  const [noteQuote, setNoteQuote] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [noteColor, setNoteColor] = useState<StudyNoteColor>("yellow");
  const [noteType, setNoteType] = useState<StudyNoteType>("note");
  const [colorFilter, setColorFilter] = useState<StudyNoteColor | "all">("all");
  const [cardIdx, setCardIdx] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [saving, setSaving] = useState(false);

  const filteredNotes = useMemo(() => {
    if (colorFilter === "all") return studyNotes;
    return studyNotes.filter((n) => n.color === colorFilter);
  }, [studyNotes, colorFilter]);

  const flashcardDeck = useMemo(() => {
    return filteredNotes;
  }, [filteredNotes]);

  if (!isOpen) return null;

  const handleSaveBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || saving) return;
    setSaving(true);
    try {
      const snippet = getCurrentPageSnippet ? await getCurrentPageSnippet() : "";
      await onAddBookmark(currentPage, bmTitle || `পৃষ্ঠা ${currentPage}`, snippet.slice(0, 120));
      setBmTitle("");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStudyNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || saving || (!noteQuote.trim() && !noteBody.trim())) return;
    setSaving(true);
    try {
      await onAddStudyNote({
        page_number: currentPage,
        note_type: noteType,
        color: noteColor,
        quote_text: noteQuote.trim(),
        note_text: noteBody.trim(),
      });
      setNoteQuote("");
      setNoteBody("");
    } finally {
      setSaving(false);
    }
  };

  const handleGrabPageSnippet = async () => {
    if (!getCurrentPageSnippet) return;
    const snippet = (await getCurrentPageSnippet()).trim();
    if (snippet) setNoteQuote(snippet.slice(0, 220));
  };

  const safeCardIdx = flashcardDeck.length > 0 ? Math.min(cardIdx, flashcardDeck.length - 1) : 0;
  const activeCard = flashcardDeck[safeCardIdx];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={onClose} />

      <div className="relative w-full max-w-md bg-slate-900 border-l border-slate-800 text-slate-100 h-full pb-[env(safe-area-inset-bottom)] flex flex-col shadow-2xl z-10 animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-bold text-sm text-white">স্টাডি ও রিভিশন হাব</h3>
              <p className="text-[11px] text-slate-400">বুকমার্ক, হাইলাইট, নোট ও ফ্ল্যাশকার্ড</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1 p-2 bg-slate-950/60 border-b border-slate-800 text-xs">
          <button
            onClick={() => setActiveTab("bookmarks")}
            className={`py-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition ${
              activeTab === "bookmarks"
                ? "bg-emerald-600/25 text-emerald-300 border border-emerald-500/40"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>বুকমার্ক ({toBengaliNumerals(bookmarks.length)})</span>
          </button>
          <button
            onClick={() => setActiveTab("notes")}
            className={`py-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition ${
              activeTab === "notes"
                ? "bg-emerald-600/25 text-emerald-300 border border-emerald-500/40"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>নোট ({toBengaliNumerals(studyNotes.length)})</span>
          </button>
          <button
            onClick={() => {
              setActiveTab("flashcards");
              setIsCardFlipped(false);
            }}
            className={`py-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition ${
              activeTab === "flashcards"
                ? "bg-emerald-600/25 text-emerald-300 border border-emerald-500/40"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>ফ্ল্যাশকার্ড</span>
          </button>
        </div>

        {disabled && (
          <div className="m-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
            নমুনা প্রিভিউ মোডে ক্লাউড বুকমার্ক ও নোট সেভ নিষ্ক্রিয় আছে।
          </div>
        )}

        {/* TAB 1: BOOKMARKS */}
        {activeTab === "bookmarks" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <form onSubmit={handleSaveBookmark} className="p-3 border-b border-slate-800 space-y-2 bg-slate-950/30">
              <label className="text-[11px] text-slate-400 block">
                বর্তমান পৃষ্ঠা ({toBengaliNumerals(currentPage)}) বুকমার্ক করুন:
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder={`বুকমার্কের নাম (যেমন: CQ ১২ সমাধান)`}
                  value={bmTitle}
                  onChange={(e) => setBmTitle(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={disabled || saving}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 px-3 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> সেভ
                </Button>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {bookmarks.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  এখনো কোনো বুকমার্ক সেভ করা হয়নি।
                </div>
              ) : (
                bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 flex items-start justify-between gap-2 group"
                  >
                    <button
                      onClick={() => {
                        onJumpToPage(bm.page_number);
                        onClose();
                      }}
                      className="text-left flex-1 min-w-0 space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded">
                          পৃষ্ঠা {toBengaliNumerals(bm.page_number)}
                        </span>
                        <span className="text-xs font-semibold text-white truncate">
                          {bm.title}
                        </span>
                      </div>
                      {bm.snippet && (
                        <p className="text-[11px] text-slate-400 line-clamp-2">{bm.snippet}</p>
                      )}
                    </button>
                    <button
                      onClick={() => onDeleteBookmark(bm.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: HIGHLIGHTS & STICKY NOTES */}
        {activeTab === "notes" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <form onSubmit={handleSaveStudyNote} className="p-3 border-b border-slate-800 space-y-2 bg-slate-950/30">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  পৃষ্ঠা {toBengaliNumerals(currentPage)} — রঙিন হাইলাইট ও নোট:
                </span>
                {getCurrentPageSnippet && (
                  <button
                    type="button"
                    onClick={handleGrabPageSnippet}
                    className="text-[10px] text-emerald-400 hover:underline"
                  >
                    + পৃষ্ঠার উদ্ধৃতি আনুন
                  </button>
                )}
              </div>

              <input
                type="text"
                placeholder="হাইলাইট করা লাইন / টপিক বা CQ শিরোনাম..."
                value={noteQuote}
                onChange={(e) => setNoteQuote(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <textarea
                rows={2}
                placeholder="নিজের স্টিকি নোট, ব্যাখ্যা বা সূত্র লিখুন..."
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(["yellow", "emerald", "sky", "rose"] as StudyNoteColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNoteColor(c)}
                      title={COLOR_STYLES[c].label}
                      className={`w-5 h-5 rounded-full ${COLOR_STYLES[c].dot} border-2 transition ${
                        noteColor === c ? "border-white scale-110" : "border-transparent opacity-60"
                      }`}
                    />
                  ))}
                  <select
                    value={noteType}
                    onChange={(e) => setNoteType(e.target.value as StudyNoteType)}
                    className="ml-1 bg-slate-800 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-slate-200"
                  >
                    <option value="note">স্টিকি নোট</option>
                    <option value="highlight">হাইলাইট</option>
                    <option value="flashcard">ফ্ল্যাশকার্ড</option>
                  </select>
                </div>

                <Button
                  type="submit"
                  size="sm"
                  disabled={disabled || saving || (!noteQuote.trim() && !noteBody.trim())}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3"
                >
                  ক্লাউডে সেভ
                </Button>
              </div>
            </form>

            {/* Quick Revision Color Filter */}
            <div className="px-3 py-2 border-b border-slate-800 flex items-center gap-1 overflow-x-auto text-[11px]">
              <button
                onClick={() => setColorFilter("all")}
                className={`px-2 py-0.5 rounded-full transition ${
                  colorFilter === "all"
                    ? "bg-slate-700 text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                সকল ({toBengaliNumerals(studyNotes.length)})
              </button>
              {(["yellow", "emerald", "sky", "rose"] as StudyNoteColor[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setColorFilter(c)}
                  className={`px-2 py-0.5 rounded-full flex items-center gap-1 transition ${
                    colorFilter === c
                      ? "bg-slate-700 text-white font-semibold"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${COLOR_STYLES[c].dot}`} />
                  <span>{COLOR_STYLES[c].label}</span>
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredNotes.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  কোনো হাইলাইট বা নোট পাওয়া যায়নি।
                </div>
              ) : (
                filteredNotes.map((n) => {
                  const style = COLOR_STYLES[n.color] || COLOR_STYLES.yellow;
                  return (
                    <div key={n.id} className={`p-3 rounded-xl border space-y-1.5 ${style.card}`}>
                      <div className="flex items-center justify-between text-[11px]">
                        <button
                          onClick={() => {
                            onJumpToPage(n.page_number);
                            onClose();
                          }}
                          className="font-mono font-semibold text-white hover:text-emerald-300 flex items-center gap-1.5"
                        >
                          <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                          পৃষ্ঠা {toBengaliNumerals(n.page_number)} • {style.label}
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() =>
                              onUpdateStudyNote(n.id, { is_mastered: !n.is_mastered })
                            }
                            title={n.is_mastered ? "আয়ত্ত হয়েছে" : "আয়ত্ত হিসেবে চিহ্নিত করুন"}
                            className={`p-1 rounded transition ${
                              n.is_mastered
                                ? "text-emerald-400"
                                : "text-slate-500 hover:text-emerald-300"
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteStudyNote(n.id)}
                            className="p-1 rounded text-slate-500 hover:text-rose-400 transition"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {n.quote_text && (
                        <p className="text-xs font-medium text-white bg-black/25 px-2 py-1 rounded">
                          “{n.quote_text}”
                        </p>
                      )}
                      {n.note_text && (
                        <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                          {n.note_text}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: FLASHCARDS & QUICK REVISION DECK */}
        {activeTab === "flashcards" && (
          <div className="flex-1 flex flex-col p-4 justify-between">
            <div className="flex items-center gap-1 overflow-x-auto text-[11px] pb-2 border-b border-slate-800">
              <button
                onClick={() => {
                  setColorFilter("all");
                  setCardIdx(0);
                  setIsCardFlipped(false);
                }}
                className={`px-2 py-0.5 rounded-full ${
                  colorFilter === "all" ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-400"
                }`}
              >
                সব কার্ড ({toBengaliNumerals(studyNotes.length)})
              </button>
              {(["yellow", "emerald", "sky", "rose"] as StudyNoteColor[]).map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    setColorFilter(c);
                    setCardIdx(0);
                    setIsCardFlipped(false);
                  }}
                  className={`px-2 py-0.5 rounded-full flex items-center gap-1 ${
                    colorFilter === c ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-400"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${COLOR_STYLES[c].dot}`} />
                  <span>{COLOR_STYLES[c].label}</span>
                </button>
              ))}
            </div>

            {activeCard ? (
              <div className="flex-1 flex flex-col items-center justify-center py-4 space-y-4">
                <div
                  onClick={() => setIsCardFlipped((f) => !f)}
                  className="w-full min-h-[220px] rounded-2xl border border-slate-700 bg-gradient-to-br from-slate-800/90 to-slate-950 p-5 flex flex-col justify-between cursor-pointer shadow-xl hover:border-emerald-500/60 transition select-none"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-mono text-emerald-400">
                      কার্ড {toBengaliNumerals(safeCardIdx + 1)}/{toBengaliNumerals(flashcardDeck.length)} • পৃষ্ঠা{" "}
                      {toBengaliNumerals(activeCard.page_number)}
                    </span>
                    <span className="flex items-center gap-1 text-slate-400">
                      <RotateCw className="w-3 h-3" /> {isCardFlipped ? "সমাধান/নোট" : "প্রশ্ন/টপিক"}
                    </span>
                  </div>

                  <div className="my-4 text-center space-y-2">
                    {!isCardFlipped ? (
                      <p className="text-sm font-semibold text-white leading-relaxed">
                        {activeCard.quote_text || activeCard.note_text || `পৃষ্ঠা ${activeCard.page_number}-এর রিভিশন নোট`}
                      </p>
                    ) : (
                      <p className="text-sm text-emerald-200 leading-relaxed whitespace-pre-wrap">
                        {activeCard.note_text || activeCard.quote_text}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>উল্টাতে কার্ডে ক্লিক করুন</span>
                    {activeCard.is_mastered && (
                      <span className="text-emerald-400 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> জানা হয়েছে
                      </span>
                    )}
                  </div>
                </div>

                <div className="w-full flex items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={flashcardDeck.length <= 1}
                    onClick={() => {
                      setIsCardFlipped(false);
                      setCardIdx((safeCardIdx - 1 + flashcardDeck.length) % flashcardDeck.length);
                    }}
                    className="bg-slate-800 border-slate-700 text-slate-200 text-xs"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" /> আগেরটি
                  </Button>

                  <Button
                    size="sm"
                    variant={activeCard.is_mastered ? "default" : "outline"}
                    onClick={() =>
                      onUpdateStudyNote(activeCard.id, { is_mastered: !activeCard.is_mastered })
                    }
                    className={`text-xs ${
                      activeCard.is_mastered
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-slate-800 border-slate-700 text-slate-200"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                    {activeCard.is_mastered ? "আয়ত্ত ✓" : "জানা হয়েছে"}
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={flashcardDeck.length <= 1}
                    onClick={() => {
                      setIsCardFlipped(false);
                      setCardIdx((safeCardIdx + 1) % flashcardDeck.length);
                    }}
                    className="bg-slate-800 border-slate-700 text-slate-200 text-xs"
                  >
                    পরেরটি <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>

                <button
                  onClick={() => {
                    onJumpToPage(activeCard.page_number);
                    onClose();
                  }}
                  className="text-xs text-emerald-400 hover:underline"
                >
                  বইয়ের {toBengaliNumerals(activeCard.page_number)} নম্বর পৃষ্ঠায় যান →
                </button>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
                <Layers className="w-10 h-10 text-slate-600" />
                <p className="text-xs">রিভিশনের জন্য কোনো নোট বা হাইলাইট পাওয়া যায়নি।</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab("notes")}
                  className="text-xs bg-slate-800 border-slate-700 text-emerald-400"
                >
                  নোট তৈরি করুন
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
