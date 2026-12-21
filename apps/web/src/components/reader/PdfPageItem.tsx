"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnnotationLayer } from "./AnnotationLayer";
import { Loader2 } from "lucide-react";
import { toBengaliNumerals } from "@/lib/utils";
import type { ReaderTheme } from "./reader-preferences";
import {
  buildPdfPageCacheKey,
  computePdfRenderParams,
  getPooledPdfPage,
  storePooledPdfPage,
} from "./pdf-page-pool";
import {
  type CanvasWatermarkMode,
  drawHeavyWatermarkOnCanvas,
} from "./pdf-watermark";

interface PdfPageItemProps {
  pageNumber: number;
  pdfDoc: any;
  scale: number;
  theme: ReaderTheme;
  brightness?: number;
  pdfDarkInvert?: boolean;
  eager?: boolean;
  crispVector?: boolean;
  searchQuery?: string;
  onNavigate: (pageNumber: number) => void;
  defaultAspect?: number;
  heavyWatermarkEnabled?: boolean;
  watermarkMode?: "none" | CanvasWatermarkMode;
  heavyWatermarkLines?: string[];
}

export const PdfPageItem: React.FC<PdfPageItemProps> = ({
  pageNumber,
  pdfDoc,
  scale,
  theme,
  brightness = 100,
  pdfDarkInvert = false,
  eager = false,
  crispVector = false,
  searchQuery = "",
  onNavigate,
  defaultAspect = 1.414, // Default A4 aspect ratio (height / width)
  heavyWatermarkEnabled = false,
  watermarkMode,
  heavyWatermarkLines,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);

  const [isVisible, setIsVisible] = useState<boolean>(eager);
  const [isRendered, setIsRendered] = useState<boolean>(false);
  const [pageObj, setPageObj] = useState<any>(null);
  const [viewport, setViewport] = useState<any>(null);
  const [pageDimensions, setPageDimensions] = useState<{ width: number; height: number }>({
    width: Math.round(595 * scale),
    height: Math.round(595 * scale * defaultAspect),
  });

  const renderTaskRef = useRef<any>(null);
  const textLayerTaskRef = useRef<any>(null);
  const resolvedCanvasWatermarkMode: "none" | CanvasWatermarkMode =
    watermarkMode && watermarkMode !== "none"
      ? watermarkMode
      : heavyWatermarkEnabled
      ? "android_heavy"
      : "none";
  const heavyWatermarkKey =
    resolvedCanvasWatermarkMode !== "none" &&
    heavyWatermarkLines &&
    heavyWatermarkLines.length > 0
      ? `${resolvedCanvasWatermarkMode}\n${heavyWatermarkLines.join("\n")}`
      : "";

  // 1. Virtualization Intersection Observer (Loads pages when within 800px of viewport)
  useEffect(() => {
    if (eager) {
      setIsVisible(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
          } else {
            // Memory optimization: unmount canvas when scrolled far away
            setIsVisible(false);
          }
        });
      },
      {
        root: null, // relative to viewport/scroll parent
        rootMargin: "1200px 0px 1200px 0px", // pre-render buffer
        threshold: 0,
      }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [eager]);

  // 2. Render Page onto Canvas + Protected PDF.js TextLayer when visible
  useEffect(() => {
    if (!isVisible || !pdfDoc) return;
    let isCancelled = false;

    async function renderPage() {
      try {
        const cacheKey = buildPdfPageCacheKey(pageNumber, scale, theme, crispVector);
        const pooled = getPooledPdfPage(pdfDoc, cacheKey);
        const canvas = canvasRef.current;

        if (pooled && canvas) {
          const ctx = canvas.getContext("2d", { alpha: true });
          if (ctx) {
            canvas.width = pooled.canvas.width;
            canvas.height = pooled.canvas.height;
            canvas.style.width = `${pooled.cssWidth}px`;
            canvas.style.height = `${pooled.cssHeight}px`;
            canvas.style.backgroundColor =
              theme === "sepia"
                ? "#fbf0d9"
                : theme === "ash"
                ? "#f1f4f8"
                : theme === "sage"
                ? "#eaf2ec"
                : "#ffffff";
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(pooled.canvas, 0, 0);
            if (heavyWatermarkKey) {
              const [wmMode, ...wmLines] = heavyWatermarkKey.split("\n");
              drawHeavyWatermarkOnCanvas(ctx, canvas.width, canvas.height, {
                lines: wmLines,
                cssWidth: pooled.cssWidth,
                cssHeight: pooled.cssHeight,
                mode: wmMode as CanvasWatermarkMode,
              });
            }
            setPageDimensions({
              width: Math.round(pooled.cssWidth),
              height: Math.round(pooled.cssHeight),
            });
            setIsRendered(true);
          }
        }

        const page = await pdfDoc.getPage(pageNumber);
        if (isCancelled) return;

        const { background, unscaledViewport, renderViewport } = computePdfRenderParams(
          page,
          scale,
          theme,
          crispVector
        );

        setPageObj(page);
        setViewport(unscaledViewport);
        setPageDimensions({
          width: Math.round(unscaledViewport.width),
          height: Math.round(unscaledViewport.height),
        });

        // Cancel previous tasks if any
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
          renderTaskRef.current = null;
        }
        if (textLayerTaskRef.current) {
          try {
            textLayerTaskRef.current.cancel();
          } catch {}
          textLayerTaskRef.current = null;
        }

        if (!pooled) {
          const liveCanvas = canvasRef.current;
          if (!liveCanvas) return;
          const ctx = liveCanvas.getContext("2d", { alpha: true });
          if (!ctx) return;

          liveCanvas.width = renderViewport.width;
          liveCanvas.height = renderViewport.height;
          liveCanvas.style.width = `${unscaledViewport.width}px`;
          liveCanvas.style.height = `${unscaledViewport.height}px`;
          liveCanvas.style.backgroundColor = background;
          ctx.clearRect(0, 0, renderViewport.width, renderViewport.height);

          const renderTask = page.render({
            canvasContext: ctx,
            viewport: renderViewport,
            intent: "display",
            background,
          });

          renderTaskRef.current = renderTask;
          await renderTask.promise;
          if (!isCancelled) {
            storePooledPdfPage(
              pdfDoc,
              cacheKey,
              liveCanvas,
              unscaledViewport.width,
              unscaledViewport.height
            );
            if (heavyWatermarkKey) {
              const [wmMode, ...wmLines] = heavyWatermarkKey.split("\n");
              drawHeavyWatermarkOnCanvas(ctx, liveCanvas.width, liveCanvas.height, {
                lines: wmLines,
                cssWidth: unscaledViewport.width,
                cssHeight: unscaledViewport.height,
                mode: wmMode as CanvasWatermarkMode,
              });
            }
          }
        }

        // Render protected PDF.js TextLayer for In-Book Search Highlights (copy/select locked)
        const textContainer = textLayerRef.current;
        const pdfjsLib = typeof window !== "undefined" ? (window as any).pdfjsLib : null;
        if (!isCancelled && textContainer && pdfjsLib?.renderTextLayer) {
          try {
            textContainer.innerHTML = "";
            textContainer.style.setProperty("--scale-factor", String(unscaledViewport.scale));
            const textContent = await page.getTextContent();
            if (!isCancelled) {
              const tlTask = pdfjsLib.renderTextLayer({
                textContentSource: textContent,
                container: textContainer,
                viewport: unscaledViewport,
                textDivs: [],
              });
              textLayerTaskRef.current = tlTask;
              await tlTask.promise;
            }
          } catch {}
        }

        if (!isCancelled) {
          setIsRendered(true);
        }
      } catch (err: any) {
        if (err?.name !== "RenderingCancelledException") {
          console.warn(`Render error on page ${pageNumber}:`, err);
        }
      }
    }

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
        renderTaskRef.current = null;
      }
      if (textLayerTaskRef.current) {
        try {
          textLayerTaskRef.current.cancel();
        } catch {}
        textLayerTaskRef.current = null;
      }
      if (pageObj && typeof pageObj.cleanup === "function") {
        try {
          pageObj.cleanup();
        } catch {}
      }
      setIsRendered(false);
    };
  }, [isVisible, pdfDoc, pageNumber, scale, theme, crispVector, heavyWatermarkKey]);

  // Apply Search Query Highlights directly onto PDF.js TextLayer spans
  useEffect(() => {
    const container = textLayerRef.current;
    if (!container || !isRendered) return;
    const q = searchQuery.trim().toLowerCase();
    const spans = container.querySelectorAll("span");
    spans.forEach((span) => {
      if (q && (span.textContent || "").toLowerCase().includes(q)) {
        span.style.backgroundColor = "rgba(250, 204, 21, 0.45)";
        span.style.outline = "1px solid rgba(245, 158, 11, 0.85)";
        span.style.borderRadius = "2px";
      } else {
        span.style.backgroundColor = "";
        span.style.outline = "";
        span.style.borderRadius = "";
      }
    });
  }, [searchQuery, isRendered]);

  const themePageBg = {
    dark: "bg-slate-900 border-slate-800 shadow-2xl",
    light: "bg-white border-slate-200 shadow-xl",
    sepia: "bg-[#FBF0D9] border-[#E8D7B8] shadow-xl",
    ash: "bg-[#F1F4F8] border-[#CBD5E1] shadow-xl",
    sage: "bg-[#EAF2EC] border-[#C7DFCE] shadow-xl",
  }[theme];

  return (
    <div
      ref={containerRef}
      id={`pdf-page-${pageNumber}`}
      data-page-number={pageNumber}
      className={`relative mx-auto rounded-lg overflow-hidden border transition-all duration-200 select-none ${themePageBg}`}
      style={{
        width: `${pageDimensions.width}px`,
        height: `${pageDimensions.height}px`,
        minHeight: `${pageDimensions.height}px`,
      }}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      {isVisible ? (
        <>
          {/* HTML5 Canvas for PDF Graphics */}
          <canvas
            ref={canvasRef}
            className="block w-full h-full cursor-default transition-[filter] duration-200"
            style={{
              filter: [
                theme === "dark" && pdfDarkInvert ? "invert(0.9) hue-rotate(180deg)" : "",
                brightness !== 100
                  ? `brightness(${brightness}%) contrast(${100 + Math.round((brightness - 100) * 0.4)}%)`
                  : "",
              ]
                .filter(Boolean)
                .join(" ") || "none",
            }}
          />

          {/* Protected PDF.js TextLayer (DRM copy-locked, highlights In-Book Search matches) */}
          <div
            ref={textLayerRef}
            aria-hidden="true"
            className="porasuna-pdf-text-layer absolute inset-0 overflow-hidden pointer-events-none select-none z-[5] [&>span]:text-transparent [&>span]:absolute [&>span]:whitespace-pre [&>span]:origin-top-left [&>span]:select-none"
            style={{
              userSelect: "none",
              WebkitUserSelect: "none",
            }}
          />

          {/* Interactive Clickable Annotation Layer (Internal & External Links) */}
          {pageObj && viewport && (
            <AnnotationLayer
              page={pageObj}
              pdfDoc={pdfDoc}
              viewport={viewport}
              onNavigate={onNavigate}
            />
          )}

          {/* Page Loading Spinner */}
          {!isRendered && (
            <div className="absolute inset-0 bg-slate-950/20 backdrop-blur-xs flex flex-col items-center justify-center text-slate-400 gap-2 z-30">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              <span className="text-[11px] font-medium font-mono">
                পৃষ্ঠা {toBengaliNumerals(pageNumber)} লোড হচ্ছে...
              </span>
            </div>
          )}
        </>
      ) : (
        /* Lightweight Placeholder Skeleton when Page is offscreen */
        <div className="w-full h-full flex flex-col items-center justify-center text-slate-400/50 bg-slate-800/10">
          <span className="text-xs font-mono font-medium">
            পৃষ্ঠা {toBengaliNumerals(pageNumber)}
          </span>
        </div>
      )}
    </div>
  );
};
