"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Loader2, AlertCircle } from "lucide-react";

interface SamplePreviewViewerProps {
  ebookId: string;
  title: string;
  cacheBuster: number;
}

export function SamplePreviewViewer({
  ebookId,
  title,
  cacheBuster,
}: SamplePreviewViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const observerRef = useRef<MutationObserver | null>(null);
  const headObserverRef = useRef<MutationObserver | null>(null);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [previewKind, setPreviewKind] = useState<"html" | "pdf" | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let activeObjectUrl: string | null = null;

    async function fetchSample() {
      setLoading(true);
      setErrorMsg(null);
      setBlobUrl(null);
      setPreviewKind(null);

      try {
        const apiBase =
          process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
        const url = `${apiBase}/ebooks/${ebookId}/sample-stream?v=${cacheBuster}`;
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const buf = await response.arrayBuffer();
        if (cancelled) return;

        const contentType = (
          response.headers.get("content-type") || ""
        ).toLowerCase();
        const headText = new TextDecoder("utf-8", { fatal: false })
          .decode(buf.slice(0, 512))
          .trimStart();

        const isPdf =
          headText.startsWith("%PDF") ||
          (contentType.includes("application/pdf") &&
            !headText.toLowerCase().startsWith("<!doctype") &&
            !headText.toLowerCase().startsWith("<html"));

        if (isPdf) {
          const blob = new Blob([buf], { type: "application/pdf" });
          activeObjectUrl = URL.createObjectURL(blob);
          setPreviewKind("pdf");
          setBlobUrl(activeObjectUrl);
          setLoading(false);
        } else {
          const htmlText = new TextDecoder("utf-8").decode(buf);
          const blob = new Blob([htmlText], {
            type: "text/html; charset=utf-8",
          });
          activeObjectUrl = URL.createObjectURL(blob);
          setPreviewKind("html");
          setBlobUrl(activeObjectUrl);
        }
      } catch (err: any) {
        if (!cancelled) {
          setErrorMsg(
            err?.message || "নমুনা প্রিভিউ লোড করতে সমস্যা হয়েছে।"
          );
          setLoading(false);
        }
      }
    }

    if (ebookId) {
      fetchSample();
    }

    return () => {
      cancelled = true;
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }
      if (headObserverRef.current) {
        headObserverRef.current.disconnect();
        headObserverRef.current = null;
      }
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
      }
    };
  }, [ebookId, cacheBuster]);

  const applyCenterLayout = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const iframeDoc =
        iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc || !iframeDoc.head || !iframeDoc.body) return;

      const pagedPages = iframeDoc.querySelector(
        ".pagedjs_pages"
      ) as HTMLElement | null;
      const pagedPage = iframeDoc.querySelector(
        ".pagedjs_page"
      ) as HTMLElement | null;
      const sheetContainer = (iframeDoc.querySelector(".sheet-container") ||
        iframeDoc.querySelector(".mg-front") ||
        iframeDoc.querySelector(".mg-wrap") ||
        iframeDoc.querySelector(".container")) as HTMLElement | null;

      const hasSheetLayout = !!(pagedPages || pagedPage || sheetContainer);
      const styleId = "porasuna-sample-center-css";
      const desiredMode = hasSheetLayout ? "sheet" : "plain";
      let styleEl = iframeDoc.getElementById(styleId) as HTMLStyleElement | null;

      if (!styleEl || styleEl.dataset.mode !== desiredMode) {
        if (styleEl) styleEl.remove();
        styleEl = iframeDoc.createElement("style");
        styleEl.id = styleId;
        styleEl.dataset.mode = desiredMode;
        styleEl.textContent = hasSheetLayout
          ? `
            html {
              margin: 0 !important;
              padding: 0 !important;
              background-color: #1e293b !important;
              width: 100% !important;
              min-height: 100% !important;
              overflow-x: auto !important;
              overflow-y: auto !important;
            }
            body {
              margin: 0 auto !important;
              padding: 20px 12px !important;
              background-color: #1e293b !important;
              width: 100% !important;
              min-height: 100vh !important;
              display: flex !important;
              flex-direction: column !important;
              align-items: center !important;
              justify-content: flex-start !important;
              box-sizing: border-box !important;
            }
            .pagedjs_pages {
              margin: 0 auto !important;
              padding: 0 !important;
              display: flex !important;
              flex-direction: column !important;
              align-items: center !important;
              justify-content: flex-start !important;
              width: auto !important;
              max-width: none !important;
            }
            .pagedjs_page {
              background: #ffffff !important;
              box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35) !important;
              margin: 0 auto 24px auto !important;
              border-radius: 6px !important;
            }
            .pagedjs_sheet {
              margin: 0 auto !important;
            }
            .sheet-container, .container, .mg-front, .mg-wrap {
              margin-left: auto !important;
              margin-right: auto !important;
            }
          `
          : `
            html {
              margin: 0 !important;
              padding: 16px 12px !important;
              background-color: #1e293b !important;
              width: 100% !important;
              min-height: 100% !important;
              box-sizing: border-box !important;
            }
            body {
              background-color: #ffffff !important;
              max-width: 860px !important;
              width: 100% !important;
              margin: 0 auto !important;
              padding: 18px 16px !important;
              border-radius: 10px !important;
              box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35) !important;
              box-sizing: border-box !important;
            }
            @media (min-width: 640px) {
              body {
                padding: 28px 36px !important;
              }
            }
          `;
        iframeDoc.head.appendChild(styleEl);
      } else if (iframeDoc.head.lastElementChild !== styleEl) {
        iframeDoc.head.appendChild(styleEl);
      }

      // Scale down proportionally on narrower mobile/tablet screens so content stays centered without horizontal clipping
      const availWidth =
        containerRef.current?.clientWidth ||
        iframe.clientWidth ||
        window.innerWidth;
      let docWidth = 794;
      if (pagedPage) {
        const w = parseFloat(
          iframeDoc.defaultView?.getComputedStyle(pagedPage).width || "0"
        );
        if (w > 300) docWidth = w;
      } else if (sheetContainer) {
        const w = parseFloat(
          iframeDoc.defaultView?.getComputedStyle(sheetContainer).width || "0"
        );
        if (w > 300) docWidth = w;
      }

      const targetEl = pagedPages || sheetContainer;
      if (targetEl && availWidth > 0 && availWidth - 28 < docWidth) {
        const fitScale = Math.max(
          0.35,
          parseFloat(((availWidth - 28) / docWidth).toFixed(3))
        );
        (targetEl.style as any).zoom = String(fitScale);
      } else if (targetEl) {
        (targetEl.style as any).zoom = "1";
      }
    } catch {
      // Cross-origin fallback (e.g. PDF viewer)
    }
  }, []);

  const handleIframeLoad = useCallback(() => {
    if (previewKind !== "html") {
      setLoading(false);
      return;
    }

    applyCenterLayout();

    const iframe = iframeRef.current;
    try {
      const iframeDoc =
        iframe?.contentDocument || iframe?.contentWindow?.document;
      if (iframeDoc?.body) {
        if (observerRef.current) {
          observerRef.current.disconnect();
        }
        const observer = new MutationObserver(() => {
          applyCenterLayout();
        });
        observer.observe(iframeDoc.body, { childList: true });
        observerRef.current = observer;
      }

      if (iframeDoc?.head) {
        if (headObserverRef.current) {
          headObserverRef.current.disconnect();
        }
        const headObserver = new MutationObserver(() => {
          if (iframeDoc.head.lastElementChild?.id !== "porasuna-sample-center-css") {
            applyCenterLayout();
          }
        });
        headObserver.observe(iframeDoc.head, { childList: true });
        headObserverRef.current = headObserver;
      }

      iframe?.contentWindow?.addEventListener("resize", applyCenterLayout);
    } catch {}

    // Allow Paged.js / MathJax initial layout tick to settle before hiding loader
    setTimeout(() => {
      applyCenterLayout();
      setLoading(false);
    }, 350);
  }, [previewKind, applyCenterLayout]);

  return (
    <div
      ref={containerRef}
      className="relative flex-1 w-full h-full bg-slate-900 rounded-xl overflow-hidden border border-slate-800"
    >
      {loading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-900/95 text-slate-300 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
          <span className="text-xs font-medium">
            নমুনা প্রিভিউ লোড হচ্ছে...
          </span>
        </div>
      )}

      {errorMsg ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-rose-300 gap-2">
          <AlertCircle className="w-8 h-8 text-rose-400" />
          <p className="text-sm font-semibold">{errorMsg}</p>
        </div>
      ) : blobUrl ? (
        <iframe
          ref={iframeRef}
          src={previewKind === "pdf" ? `${blobUrl}#view=FitH` : blobUrl}
          onLoad={handleIframeLoad}
          title={`নমুনা প্রিভিউ - ${title}`}
          className="w-full h-full border-0 bg-slate-800"
        />
      ) : null}
    </div>
  );
}
