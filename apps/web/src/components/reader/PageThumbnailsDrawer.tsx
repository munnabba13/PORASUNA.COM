"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, Grid, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toBengaliNumerals } from "@/lib/utils";
import { ReaderTheme } from "./reader-preferences";

interface PageThumbnailsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  totalPages: number;
  currentPage: number;
  onSelectPage: (page: number) => void;
  pdfDoc?: any;
  pageSnippets?: string[];
  theme?: ReaderTheme;
  pdfDarkInvert?: boolean;
}

export function PageThumbnailsDrawer({
  isOpen,
  onClose,
  totalPages,
  currentPage,
  onSelectPage,
  pdfDoc,
  pageSnippets,
  theme = "dark",
  pdfDarkInvert = false,
}: PageThumbnailsDrawerProps) {
  const [filterPage, setFilterPage] = useState("");

  if (!isOpen) return null;

  const safeTotal = Math.max(1, totalPages);
  const pagesArray = Array.from({ length: safeTotal }, (_, i) => i + 1);
  const q = filterPage.trim().toLowerCase();
  const filteredPages = q
    ? pagesArray.filter((p) => {
        if (String(p).includes(q)) return true;
        if (pageSnippets && pageSnippets[p - 1]) {
          return pageSnippets[p - 1].toLowerCase().includes(q);
        }
        return false;
      })
    : pagesArray;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity duration-200"
        onClick={onClose}
      />

      {/* Drawer content */}
      <div className="relative w-full max-w-md bg-slate-900 border-l border-slate-800 text-slate-100 h-full flex flex-col shadow-2xl z-10 animate-in slide-in-from-right duration-250">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
          <div className="flex items-center gap-2">
            <Grid className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-bold text-sm text-white">পৃষ্ঠা থাম্বনেইল গ্রিড</h3>
              <p className="text-[11px] text-slate-400 font-mono">
                মোট {toBengaliNumerals(safeTotal)} পৃষ্ঠা
              </p>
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

        {/* Quick jump filter input */}
        <div className="p-3 border-b border-slate-800 bg-slate-950/40">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder={
                pageSnippets && pageSnippets.length > 0
                  ? "পৃষ্ঠা নম্বর বা বিষয় লিখে খুঁজুন..."
                  : "পৃষ্ঠা নম্বর দিয়ে ফিল্টার করুন..."
              }
              value={filterPage}
              onChange={(e) => setFilterPage(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-800/80 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Thumbnails grid */}
        <div className="flex-1 overflow-y-auto p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-2.5 content-start">
          {filteredPages.map((pageNum) => (
            <ThumbnailCard
              key={pageNum}
              pageNumber={pageNum}
              isCurrent={pageNum === currentPage}
              pdfDoc={pdfDoc}
              snippet={pageSnippets?.[pageNum - 1]}
              theme={theme}
              pdfDarkInvert={pdfDarkInvert}
              onClick={() => {
                onSelectPage(pageNum);
                onClose();
              }}
            />
          ))}
        </div>

        {/* Footer info */}
        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-800 bg-slate-950/80 text-[11px] text-slate-400 flex justify-between items-center">
          <span>
            বর্তমান পৃষ্ঠা: <strong className="text-emerald-400 font-mono">{toBengaliNumerals(currentPage)}</strong>
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={onClose}
            className="h-7 text-xs text-slate-300 hover:text-white"
          >
            ফিরে যান
          </Button>
        </div>
      </div>
    </div>
  );
}

function ThumbnailCard({
  pageNumber,
  isCurrent,
  pdfDoc,
  snippet,
  theme,
  pdfDarkInvert,
  onClick,
}: {
  pageNumber: number;
  isCurrent: boolean;
  pdfDoc?: any;
  snippet?: string;
  theme: ReaderTheme;
  pdfDarkInvert: boolean;
  onClick: () => void;
}) {
  const cardRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!pdfDoc) return;
    const el = cardRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
          }
        });
      },
      { rootMargin: "160px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [pdfDoc]);

  useEffect(() => {
    if (!visible || !pdfDoc || rendered) return;
    let cancelled = false;
    let renderTask: any = null;

    async function renderThumb() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseVp = page.getViewport({ scale: 1.0 });
        const thumbScale = Math.min(0.32, 130 / Math.max(1, baseVp.width));
        const vp = page.getViewport({ scale: thumbScale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = vp.width;
        canvas.height = vp.height;
        ctx.fillStyle = theme === "sepia" ? "#fbf0d9" : "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({ canvasContext: ctx, viewport: vp, intent: "display" });
        await renderTask.promise;
        if (!cancelled) setRendered(true);
      } catch {}
    }

    renderThumb();
    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {}
      }
    };
  }, [visible, pdfDoc, pageNumber, rendered, theme]);

  return (
    <button
      ref={cardRef}
      onClick={onClick}
      className={`flex flex-col items-center p-1.5 rounded-xl border text-center transition group relative ${
        isCurrent
          ? "bg-emerald-600/20 border-emerald-500 text-emerald-300 ring-2 ring-emerald-500/40"
          : "bg-slate-800/60 border-slate-700 hover:bg-slate-800 hover:border-slate-500 text-slate-300"
      }`}
    >
      <div
        className={`w-full aspect-[3/4] rounded-md border overflow-hidden flex flex-col items-center justify-center mb-1.5 relative transition ${
          isCurrent
            ? "bg-slate-900 border-emerald-500/80 shadow-md shadow-emerald-500/20"
            : "bg-slate-950/80 border-slate-700/80 group-hover:border-slate-500"
        }`}
      >
        {pdfDoc ? (
          <>
            <canvas
              ref={canvasRef}
              className="w-full h-full object-contain block"
              style={{
                filter:
                  theme === "dark" && pdfDarkInvert
                    ? "invert(0.9) hue-rotate(180deg)"
                    : "none",
              }}
            />
            {!rendered && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              </div>
            )}
          </>
        ) : (
          <div className="p-2 flex flex-col items-center justify-center h-full w-full text-center gap-1">
            <span
              className={`font-mono text-sm font-bold ${
                isCurrent ? "text-emerald-400" : "text-slate-400 group-hover:text-white"
              }`}
            >
              {toBengaliNumerals(pageNumber)}
            </span>
            {snippet && (
              <p className="text-[9px] leading-tight text-slate-400 line-clamp-3 break-words">
                {snippet}
              </p>
            )}
          </div>
        )}
      </div>

      <span className="text-[10px] font-medium truncate w-full">
        পৃষ্ঠা {toBengaliNumerals(pageNumber)}
      </span>
    </button>
  );
}
