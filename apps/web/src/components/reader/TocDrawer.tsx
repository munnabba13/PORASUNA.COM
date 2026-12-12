"use client";

import React, { useState } from "react";
import {
  X,
  BookOpen,
  Bookmark,
  ChevronRight,
  Search,
  Home,
  ListTree,
  FileText,
  Flame,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toBengaliNumerals } from "@/lib/utils";
import { StudyStatsData } from "@/hooks/useStudyTools";

export interface TocItem {
  id: string;
  title: string;
  pageNumber: number | null;
  items?: TocItem[];
}

interface TocDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  outline: TocItem[];
  currentPage: number;
  totalPages: number;
  onNavigate: (pageNumber: number) => void;
  masterTocPage?: number;
  chapterTocPage?: number;
  studyStats?: StudyStatsData;
  estimatedRemainingMinutes?: number;
}

export function TocDrawer({
  isOpen,
  onClose,
  outline,
  currentPage,
  totalPages,
  onNavigate,
  masterTocPage = 1,
  chapterTocPage = 2,
  studyStats,
  estimatedRemainingMinutes,
}: TocDrawerProps) {
  const [searchQuery, setSearchQuery] = useState("");

  if (!isOpen) return null;

  const handleSelectPage = (page: number) => {
    onNavigate(page);
    onClose();
  };

  // Filter outline items by search query
  const filterItems = (items: TocItem[]): TocItem[] => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();

    return items
      .map((item) => {
        const matchesSelf = item.title.toLowerCase().includes(q);
        const filteredChildren = item.items ? filterItems(item.items) : [];
        if (matchesSelf || filteredChildren.length > 0) {
          return { ...item, items: filteredChildren };
        }
        return null;
      })
      .filter(Boolean) as TocItem[];
  };

  const filteredOutline = filterItems(outline);

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Drawer Content */}
      <div className="relative w-full max-w-sm sm:max-w-md bg-slate-900 border-r border-slate-800 text-slate-100 h-full flex flex-col shadow-2xl z-10 animate-in slide-in-from-left duration-250">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
          <div className="flex items-center gap-2">
            <ListTree className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-sm text-white">সূচিপত্র</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            title="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Action Navigation Pills (Return to TOC / Master TOC) */}
        <div className="p-3 bg-slate-950/50 border-b border-slate-800/80 space-y-2 text-xs">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            দ্রুত নেভিগেশন
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSelectPage(masterTocPage)}
              className="text-xs justify-start h-8 bg-slate-800/80 hover:bg-emerald-600/20 hover:text-emerald-300 border-slate-700 truncate"
            >
              <Home className="w-3.5 h-3.5 mr-1.5 text-emerald-400 shrink-0" />
              <span className="truncate">মাস্টার সূচি</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSelectPage(chapterTocPage)}
              className="text-xs justify-start h-8 bg-slate-800/80 hover:bg-blue-600/20 hover:text-blue-300 border-slate-700 truncate"
            >
              <Bookmark className="w-3.5 h-3.5 mr-1.5 text-blue-400 shrink-0" />
              <span className="truncate">অধ্যায় সূচি</span>
            </Button>
          </div>
        </div>

        {/* Search Filter */}
        <div className="p-3 border-b border-slate-800">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="অধ্যায় বা টপিক খুঁজুন..."
              className="pl-8 text-xs bg-slate-800/70 border-slate-700 text-white placeholder:text-slate-400 h-9"
            />
          </div>
        </div>

        {/* Study Analytics Banner (Remaining Reading Time & Streak) */}
        {(studyStats || estimatedRemainingMinutes !== undefined) && (
          <div className="px-3 py-2.5 bg-emerald-950/30 border-b border-slate-800/80 grid grid-cols-3 gap-2 text-center">
            <div className="p-1.5 rounded-lg bg-slate-900/70 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                <Clock className="w-3 h-3 text-emerald-400" /> বাকি সময়
              </div>
              <div className="text-xs font-bold text-emerald-300 font-mono mt-0.5">
                {estimatedRemainingMinutes === 0
                  ? "সমাপ্ত"
                  : `~${toBengaliNumerals(estimatedRemainingMinutes ?? 0)} মি.`}
              </div>
            </div>
            <div className="p-1.5 rounded-lg bg-slate-900/70 border border-slate-800">
              <div className="text-[10px] text-slate-400">আজকের পড়া</div>
              <div className="text-xs font-bold text-sky-300 font-mono mt-0.5">
                {toBengaliNumerals(Math.max(1, Math.round((studyStats?.today_seconds || 0) / 60)))} মি.
              </div>
            </div>
            <div className="p-1.5 rounded-lg bg-slate-900/70 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                <Flame className="w-3 h-3 text-amber-400" /> স্ট্রিক
              </div>
              <div className="text-xs font-bold text-amber-300 font-mono mt-0.5">
                {toBengaliNumerals(studyStats?.streak_days || 0)} দিন
              </div>
            </div>
          </div>
        )}

        {/* Outline Bookmarks Tree with Chapter Milestones */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {filteredOutline.length > 0 ? (
            filteredOutline.map((item, idx) => {
              const startP = item.pageNumber || 1;
              const nextStart = filteredOutline[idx + 1]?.pageNumber;
              const endP = nextStart && nextStart > startP ? nextStart - 1 : totalPages;
              const chapterTotal = Math.max(1, endP - startP + 1);
              const milestonePct =
                currentPage < startP
                  ? 0
                  : currentPage > endP
                  ? 100
                  : Math.round(((currentPage - startP + 1) / chapterTotal) * 100);
              return (
                <OutlineNode
                  key={item.id}
                  item={item}
                  currentPage={currentPage}
                  onSelectPage={handleSelectPage}
                  milestonePct={milestonePct}
                />
              );
            })
          ) : (
            <div className="py-12 text-center text-slate-400 space-y-3">
              <BookOpen className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-xs">
                {searchQuery ? "কোনো অধ্যায় পাওয়া যায়নি।" : "নেভিগেট করতে উপরের বাটন ব্যবহার করুন।"}
              </p>
              <div className="pt-2 flex flex-col gap-1.5 max-w-xs mx-auto text-xs">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSelectPage(1)}
                  className="text-slate-300 hover:text-white justify-between"
                >
                  <span>প্রচ্ছদ পৃষ্ঠা</span>
                  <span className="font-mono text-slate-500">পৃষ্ঠা ১</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSelectPage(masterTocPage)}
                  className="text-slate-300 hover:text-white justify-between font-semibold text-emerald-400"
                >
                  <span>সূচিপত্র</span>
                  <span className="font-mono text-slate-500">পৃষ্ঠা {masterTocPage}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSelectPage(totalPages)}
                  className="text-slate-300 hover:text-white justify-between"
                >
                  <span>শেষ পৃষ্ঠা</span>
                  <span className="font-mono text-slate-500">পৃষ্ঠা {totalPages}</span>
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-800 bg-slate-950/80 text-[11px] text-slate-400 flex justify-between items-center">
          <span>বর্তমান পৃষ্ঠা: <strong className="text-emerald-400 font-mono">{currentPage}</strong> / {totalPages}</span>
          <span className="text-slate-500">ক্লিন ডিআরএম রিডার</span>
        </div>
      </div>
    </div>
  );
}

function OutlineNode({
  item,
  currentPage,
  onSelectPage,
  level = 0,
  milestonePct,
}: {
  item: TocItem;
  currentPage: number;
  onSelectPage: (page: number) => void;
  level?: number;
  milestonePct?: number;
}) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = item.items && item.items.length > 0;
  const isCurrent = item.pageNumber === currentPage;

  return (
    <div className="space-y-0.5">
      <div
        className={`flex flex-col p-2 rounded-lg text-xs transition cursor-pointer ${
          isCurrent
            ? "bg-emerald-600/20 text-emerald-300 font-bold border border-emerald-500/30"
            : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
        }`}
        style={{ paddingLeft: `${Math.max(8, level * 16 + 8)}px` }}
        onClick={() => {
          if (item.pageNumber) {
            onSelectPage(item.pageNumber);
          } else if (hasChildren) {
            setExpanded(!expanded);
          }
        }}
      >
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-1.5 min-w-0 pr-2">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded(!expanded);
                }}
                className="p-0.5 text-slate-400 hover:text-white"
              >
                <ChevronRight
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    expanded ? "rotate-90" : ""
                  }`}
                />
              </button>
            ) : (
              <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <span className="truncate">{item.title}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {milestonePct !== undefined && milestonePct === 100 && (
              <span title="অধ্যায় সম্পন্ন">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
              </span>
            )}
            {item.pageNumber && (
              <span className="text-[10px] font-mono font-medium text-slate-400 bg-slate-800/60 px-1.5 py-0.5 rounded shrink-0">
                {toBengaliNumerals(item.pageNumber)}
              </span>
            )}
          </div>
        </div>

        {milestonePct !== undefined && milestonePct > 0 && milestonePct < 100 && (
          <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden mt-1.5">
            <div
              className="h-full bg-emerald-500 rounded-full"
              style={{ width: `${milestonePct}%` }}
            />
          </div>
        )}
      </div>

      {hasChildren && expanded && (
        <div className="space-y-0.5">
          {item.items!.map((child) => (
            <OutlineNode
              key={child.id}
              item={child}
              currentPage={currentPage}
              onSelectPage={onSelectPage}
              level={level + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
