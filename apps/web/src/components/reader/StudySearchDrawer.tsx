"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  FileSearch,
} from "lucide-react";
import { toBengaliNumerals } from "@/lib/utils";

export interface SearchMatchItem {
  pageNumber: number;
  snippet: string;
  count: number;
}

interface StudySearchDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  totalPages: number;
  activeSearchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onJumpToPage: (page: number) => void;
  /** Async indexer returning full plain text for any 1-indexed page */
  extractAllPagesText: (onProgress?: (pct: number) => void) => Promise<string[]>;
}

export function StudySearchDrawer({
  isOpen,
  onClose,
  totalPages,
  activeSearchQuery,
  onSearchQueryChange,
  onJumpToPage,
  extractAllPagesText,
}: StudySearchDrawerProps) {
  const [inputQuery, setInputQuery] = useState(activeSearchQuery);
  const [indexing, setIndexing] = useState(false);
  const [indexProgress, setIndexProgress] = useState(0);
  const [pagesCache, setPagesCache] = useState<string[] | null>(null);
  const [matches, setMatches] = useState<SearchMatchItem[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  // Sync external reset
  useEffect(() => {
    setInputQuery(activeSearchQuery);
  }, [activeSearchQuery]);

  const runSearch = useCallback(
    async (rawTerm: string) => {
      const q = rawTerm.trim();
      onSearchQueryChange(q);

      if (!q) {
        setMatches([]);
        setActiveMatchIdx(0);
        return;
      }

      let texts = pagesCache;
      if (!texts) {
        setIndexing(true);
        setIndexProgress(0);
        try {
          texts = await extractAllPagesText((pct) => setIndexProgress(pct));
          setPagesCache(texts);
        } finally {
          setIndexing(false);
        }
      }

      if (!texts) return;
      const lowerQ = q.toLowerCase();
      const found: SearchMatchItem[] = [];

      texts.forEach((pageText, idx) => {
        if (!pageText) return;
        const lowerText = pageText.toLowerCase();
        const pos = lowerText.indexOf(lowerQ);
        if (pos !== -1) {
          let occurrences = 0;
          let scanPos = pos;
          while (scanPos !== -1) {
            occurrences++;
            scanPos = lowerText.indexOf(lowerQ, scanPos + lowerQ.length);
          }
          const start = Math.max(0, pos - 38);
          const end = Math.min(pageText.length, pos + q.length + 62);
          const snippet =
            (start > 0 ? "..." : "") +
            pageText.slice(start, end).replace(/\s+/g, " ").trim() +
            (end < pageText.length ? "..." : "");
          found.push({
            pageNumber: idx + 1,
            snippet,
            count: occurrences,
          });
        }
      });

      setMatches(found);
      setActiveMatchIdx(0);
      if (found.length > 0) {
        onJumpToPage(found[0].pageNumber);
      }
    },
    [pagesCache, extractAllPagesText, onSearchQueryChange, onJumpToPage]
  );

  const stepMatch = (delta: -1 | 1) => {
    if (matches.length === 0) return;
    const next = (activeMatchIdx + delta + matches.length) % matches.length;
    setActiveMatchIdx(next);
    onJumpToPage(matches[next].pageNumber);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative w-full max-w-md bg-slate-900 border-l border-slate-800 text-slate-100 h-full flex flex-col shadow-2xl z-10 animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
          <div className="flex items-center gap-2">
            <FileSearch className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-bold text-sm text-white">বইয়ের ভেতর খুঁজুন (In-Book Search)</h3>
              <p className="text-[11px] text-slate-400">বাংলা/ইংরেজি শব্দ, CQ নম্বর বা সূত্র সার্চ</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            title="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(inputQuery);
          }}
          className="p-3 border-b border-slate-800 bg-slate-950/40 space-y-2"
        >
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                placeholder="যেমন: দ্বিঘাত, CQ 12, উপপাদ্য..."
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                className="w-full pl-8 pr-8 py-2 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              {inputQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setInputQuery("");
                    onSearchQueryChange("");
                    setMatches([]);
                  }}
                  className="absolute right-2 top-2 text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={indexing}
              className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition disabled:opacity-50"
            >
              খুঁজুন
            </button>
          </div>

          {indexing && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-emerald-300">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  বইয়ের পৃষ্ঠাগুলো ইনডেক্স হচ্ছে...
                </span>
                <span className="font-mono">{indexProgress}%</span>
              </div>
              <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${indexProgress}%` }}
                />
              </div>
            </div>
          )}

          {!indexing && matches.length > 0 && (
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-300">
                মোট <strong className="text-emerald-400 font-mono">{toBengaliNumerals(matches.length)}</strong>টি পৃষ্ঠায় পাওয়া গেছে
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => stepMatch(-1)}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  title="আগের ফলাফল"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono text-slate-400 px-1">
                  {toBengaliNumerals(activeMatchIdx + 1)}/{toBengaliNumerals(matches.length)}
                </span>
                <button
                  type="button"
                  onClick={() => stepMatch(1)}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  title="পরের ফলাফল"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Results list */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {!indexing && activeSearchQuery && matches.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <p className="text-xs">“{activeSearchQuery}” কোনো পৃষ্ঠায় পাওয়া যায়নি।</p>
              <p className="text-[11px] text-slate-500">অন্য শব্দ বা বানান দিয়ে চেষ্টা করুন।</p>
            </div>
          ) : (
            matches.map((item, idx) => {
              const isActive = idx === activeMatchIdx;
              return (
                <button
                  key={`${item.pageNumber}-${idx}`}
                  onClick={() => {
                    setActiveMatchIdx(idx);
                    onJumpToPage(item.pageNumber);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition space-y-1 ${
                    isActive
                      ? "bg-emerald-600/15 border-emerald-500 text-white"
                      : "bg-slate-800/60 border-slate-700/70 hover:bg-slate-800 text-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-400">
                      পৃষ্ঠা {toBengaliNumerals(item.pageNumber)}
                    </span>
                    <span className="text-[10px] font-mono bg-slate-900 px-1.5 py-0.5 rounded text-slate-400">
                      {toBengaliNumerals(item.count)} বার
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                    {item.snippet}
                  </p>
                </button>
              );
            })
          )}
        </div>

        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-800 bg-slate-950/80 text-[11px] text-slate-400 flex justify-between">
          <span>মোট পৃষ্ঠা: {toBengaliNumerals(totalPages)}</span>
          <span className="text-slate-500">সার্চ ফলাফল পৃষ্ঠায় হাইলাইট থাকবে</span>
        </div>
      </div>
    </div>
  );
}
