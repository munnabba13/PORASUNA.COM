"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Sun,
  Moon,
  BookOpen,
  Loader2,
  AlertCircle,
  Expand,
  Shrink,
  Play,
  Pause,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useReadingProgress } from "@/hooks/useReadingProgress";
import { getDeviceFingerprint } from "@/lib/fingerprint";
import { useReaderDrmShield } from "@/hooks/useReaderDrmShield";
import { DrmPrivacyCurtain } from "./DrmPrivacyCurtain";
import { ReaderHeaderBar } from "./ReaderHeaderBar";
import { ReaderLoadingOverlay } from "./ReaderLoadingOverlay";
import { TocDrawer, TocItem } from "./TocDrawer";
import { ForensicWatermarkMeta, ReaderWatermarkOverlay } from "./ReaderWatermarkOverlay";
import type { WatermarkMode } from "./mobile-app-gate";
import { downloadProtectedEbook } from "./reader-download";
import {
  acquireReaderSession,
  fetchDecryptedBookBytes,
  ReaderSessionInfo,
} from "./reader-drm";
import { getOfflineBook } from "@/lib/offline-vault";
import { useOfflineBookVault } from "@/hooks/useOfflineBookVault";
import {
  ReaderTheme,
  PageLayoutMode,
  FontFamilyOption,
  PageMarginOption,
  getFontFamilyCss,
  getMarginPx,
} from "./reader-preferences";
import { useReaderPreferences } from "@/hooks/useReaderPreferences";
import { ReaderEyeCareOverlay } from "./ReaderEyeCareOverlay";
import { ReaderFooterBar } from "./ReaderFooterBar";
import { ReaderSettingsSheet } from "./ReaderSettingsSheet";
import { PageThumbnailsDrawer } from "./PageThumbnailsDrawer";
import {
  ReaderLayoutToggle,
  ReaderEyeCarePopover,
  HtmlTypographyPopover,
} from "./ReaderHeaderExtras";
import { useStudyTools } from "@/hooks/useStudyTools";
import { StudySearchDrawer } from "./StudySearchDrawer";
import { StudyNotesDrawer } from "./StudyNotesDrawer";
import { AiAssistantDrawer } from "./AiAssistantDrawer";
import { AudioTtsBar } from "./AudioTtsBar";
import { RoughPenCanvas } from "./RoughPenCanvas";
import {
  extractHtmlReadableContent,
  ReadableChunk,
  ReadablePageContent,
} from "./tts-text";

interface HtmlReaderProps {
  ebookId: string;
  fileId?: string;
  isSample?: boolean;
  samplePagesSpec?: string;
  isAdminPreview?: boolean;
  title: string;
  isDownloadable?: boolean;
  totalPages?: number;
  watermarkText?: string;
  watermarkMode?: WatermarkMode;
  forceHeavyWatermark?: boolean;
  userEmail?: string;
  userPhone?: string;
  onClose?: () => void;
  onBuyNow?: () => void;
}

function parseSamplePagesSpec(spec?: string): Set<number> | null {
  if (!spec || !spec.trim()) return null;
  const bnToEn: Record<string, string> = {
    "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
    "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
  };
  const normalized = spec.replace(/[০-৯]/g, (d) => bnToEn[d] ?? d);
  const set = new Set<number>();
  for (const rawPart of normalized.split(",")) {
    const part = rawPart.trim();
    if (!part) continue;
    if (part.includes("-")) {
      const [aStr, bStr] = part.split("-", 2).map((s) => s.trim());
      const a = Number(aStr);
      const b = Number(bStr);
      if (Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b >= a) {
        for (let p = a; p <= b && set.size < 200; p++) set.add(p);
      }
    } else {
      const n = Number(part);
      if (Number.isInteger(n) && n >= 1 && set.size < 200) set.add(n);
    }
  }
  return set.size > 0 ? set : null;
}

export function HtmlReader({
  ebookId,
  fileId,
  isSample = false,
  samplePagesSpec,
  isAdminPreview = false,
  title,
  isDownloadable = false,
  totalPages: initialTotalPages = 1,
  watermarkText,
  watermarkMode,
  forceHeavyWatermark = false,
  userEmail,
  userPhone,
  onClose,
  onBuyNow,
}: HtmlReaderProps) {
  const activeWatermarkMode: WatermarkMode =
    watermarkMode && watermarkMode !== "none"
      ? watermarkMode
      : forceHeavyWatermark
      ? "android_heavy"
      : "none";
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const prevScaleRef = useRef<number>(1.0);
  const currentZoomRef = useRef<number>(1.0);
  const hudTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTouchEndTimeRef = useRef<number>(0);
  const iframeDrmCleanupRef = useRef<(() => void) | null>(null);
  const allowedKeyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => { });

  // Zoom & View scaling states - auto fit-width on mobile (<768px)
  const [scale, setScale] = useState<number>(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      // Safe initial scale for mobile: standard A4 portrait width is ~794px
      const initialFit = parseFloat(((window.innerWidth - 8) / 794).toFixed(2));
      return Math.max(0.25, Math.min(1.0, initialFit));
    }
    return 1.0;
  });
  const [isFitWidth, setIsFitWidth] = useState<boolean>(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      return true;
    }
    return false;
  });
  const isFitWidthRef = useRef<boolean>(isFitWidth);
  isFitWidthRef.current = isFitWidth;
  const applyIframeZoomRef = useRef<(zoomScale: number) => void>(() => { });
  const [theme, setTheme] = useState<ReaderTheme>("light");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isTocOpen, setIsTocOpen] = useState<boolean>(false);
  const [isThumbnailsOpen, setIsThumbnailsOpen] = useState<boolean>(false);
  const [isMobileSettingsOpen, setIsMobileSettingsOpen] = useState<boolean>(false);
  const [isHudVisible, setIsHudVisible] = useState<boolean>(true);
  const [layoutMode, setLayoutMode] = useState<PageLayoutMode>("vertical");
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(false);
  const [pageSnippets, setPageSnippets] = useState<string[]>([]);

  // HTML Reflow & Typography controls
  const [isReflowMode, setIsReflowMode] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<number>(100);
  const [lineHeight, setLineHeight] = useState<number>(1.6);
  const [fontFamily, setFontFamily] = useState<FontFamilyOption>("system");
  const [pageMargin, setPageMargin] = useState<PageMarginOption>("normal");
  const [reflowOverlay, setReflowOverlay] = useState<{
    progress: number;
    message: string;
    detail: string;
    variant: "reflow" | "layout";
  } | null>(null);
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reflowBuildTokenRef = useRef<number>(0);

  const showToast = useCallback((message: string, isError: boolean = false) => {
    setToast({ message, isError });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Reading Mode / Auto-Scroll states
  const [isReadingMode, setIsReadingMode] = useState<boolean>(false);
  const [isReadingPlaying, setIsReadingPlaying] = useState<boolean>(true);
  const [readingSpeed, setReadingSpeed] = useState<number>(1.0);
  const animFrameRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number>(0);
  const scrollRemainderRef = useRef<number>(0);

  // Brightness & Blue-Light Eye-Care warmth
  const [brightness, setBrightness] = useState<number>(100);
  const [warmth, setWarmth] = useState<number>(0);
  const [ttsRate, setTtsRate] = useState<number>(1.0);

  // Sync display & typography preferences cleanly with localStorage + User Profile API
  const { updatePreference } = useReaderPreferences({
    defaultTheme: "light",
    onHydrate: (prefs) => {
      setTheme(prefs.theme);
      setBrightness(prefs.brightness);
      setWarmth(prefs.warmth);
      setReadingSpeed(prefs.readingSpeed);
      setTtsRate(prefs.ttsRate);
      setLayoutMode(prefs.layoutMode);
      setIsReflowMode(prefs.isReflowMode);
      setFontSize(prefs.fontSize);
      setLineHeight(prefs.lineHeight);
      setFontFamily(prefs.fontFamily);
      setPageMargin(prefs.pageMargin);
      if (typeof window !== "undefined" && window.innerWidth >= 768) {
        setIsFitWidth(prefs.htmlFitWidth);
        isFitWidthRef.current = prefs.htmlFitWidth;
        if (!prefs.htmlFitWidth) {
          setScale(prefs.htmlScale);
          prevScaleRef.current = prefs.htmlScale;
          applyIframeZoomRef.current(prefs.htmlScale);
        }
      }
    },
  });

  useEffect(() => {
    setIsDesktopViewport(window.innerWidth >= 768);
    const onViewportCheck = () => setIsDesktopViewport(window.innerWidth >= 768);
    window.addEventListener("resize", onViewportCheck);
    return () => window.removeEventListener("resize", onViewportCheck);
  }, []);

  const updateTheme = useCallback(
    (nextTheme: ReaderTheme) => {
      setTheme(nextTheme);
      updatePreference({ theme: nextTheme });
    },
    [updatePreference]
  );

  const updateBrightness = useCallback(
    (nextBrightness: number) => {
      setBrightness(nextBrightness);
      updatePreference({ brightness: nextBrightness });
    },
    [updatePreference]
  );

  const updateWarmth = useCallback(
    (nextWarmth: number) => {
      setWarmth(nextWarmth);
      updatePreference({ warmth: nextWarmth });
    },
    [updatePreference]
  );

  const runReflowTransition = useCallback(
    (
      nextReflow: boolean,
      applyMutation: () => void,
      options?: { variant?: "reflow" | "layout"; customTitle?: string }
    ) => {
      const token = ++reflowBuildTokenRef.current;
      const variant = options?.variant ?? "reflow";
      setReflowOverlay({
        progress: 18,
        message:
          options?.customTitle ||
          (nextReflow
            ? "মোবাইল রিফ্লো ভিউ তৈরি হচ্ছে..."
            : "মূল পেজ লেআউট পুনর্গঠন করা হচ্ছে..."),
        detail:
          "বইয়ের সাইজ বড় হওয়ায় ফন্ট এবং পেজ রিফ্লো বিল্ড হতে কিছুক্ষণ সময় লাগছে। অনুগ্রহ করে অপেক্ষা করুন।",
        variant,
      });

      // Double rAF guarantees the progress overlay paints BEFORE heavy layout recalculation
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (reflowBuildTokenRef.current !== token) return;
          setReflowOverlay((prev) =>
            prev
              ? {
                  ...prev,
                  progress: 48,
                  message: nextReflow
                    ? "টেক্সট, কলাম ও ছবি স্ক্রিনে ফিট করা হচ্ছে..."
                    : "পৃষ্ঠার ফরম্যাট ও ফন্ট পুনরায় সাজানো হচ্ছে...",
                }
              : null
          );

          applyMutation();

          setTimeout(() => {
            if (reflowBuildTokenRef.current !== token) return;
            setReflowOverlay((prev) =>
              prev
                ? {
                    ...prev,
                    progress: 82,
                    message: "ফন্ট ও পেজ লেআউট যাচাই হচ্ছে...",
                  }
                : null
            );

            const iframeDoc =
              iframeRef.current?.contentDocument ||
              iframeRef.current?.contentWindow?.document;
            const fontsReady =
              iframeDoc?.fonts && typeof iframeDoc.fonts.ready?.then === "function"
                ? iframeDoc.fonts.ready.catch(() => {})
                : Promise.resolve();
            const cap = new Promise<void>((resolve) => setTimeout(resolve, 650));

            Promise.race([fontsReady, cap]).then(() => {
              if (reflowBuildTokenRef.current !== token) return;
              setReflowOverlay((prev) =>
                prev ? { ...prev, progress: 100, message: "প্রস্তুত!" } : null
              );
              setTimeout(() => {
                if (reflowBuildTokenRef.current !== token) return;
                setReflowOverlay(null);
                showToast(
                  options?.customTitle
                    ? "ফন্ট ও লেআউট আপডেট হয়েছে"
                    : nextReflow
                    ? "রিফ্লো মোড চালু হয়েছে"
                    : "মূল পেজ ভিউ ফিরে এসেছে"
                );
              }, 160);
            });
          }, 140);
        });
      });
    },
    [showToast]
  );

  const updateLayoutMode = useCallback(
    (nextMode: PageLayoutMode, disableReflow: boolean = false) => {
      if (disableReflow) {
        runReflowTransition(
          false,
          () => {
            setLayoutMode(nextMode);
            setIsReflowMode(false);
            updatePreference({ layoutMode: nextMode, isReflowMode: false });
          },
          {
            variant: "layout",
            customTitle:
              nextMode === "spread"
                ? "২-পেজ স্প্রেড লেআউট তৈরি হচ্ছে..."
                : "ফ্লিপ পেজ লেআউট তৈরি হচ্ছে...",
          }
        );
      } else {
        setLayoutMode(nextMode);
        updatePreference({ layoutMode: nextMode });
      }
    },
    [runReflowTransition, updatePreference]
  );

  const toggleReflowMode = useCallback(() => {
    const next = !liveStateRef.current.isReflowMode;
    runReflowTransition(next, () => {
      setIsReflowMode(next);
      updatePreference({ isReflowMode: next });
    });
  }, [runReflowTransition, updatePreference]);

  const updateFontSize = useCallback(
    (nextSize: number) => {
      const clamped = Math.max(75, Math.min(160, nextSize));
      setFontSize(clamped);
      updatePreference({ fontSize: clamped });
    },
    [updatePreference]
  );

  const updateLineHeight = useCallback(
    (nextLh: number) => {
      const clamped = parseFloat(Math.max(1.2, Math.min(2.4, nextLh)).toFixed(1));
      setLineHeight(clamped);
      updatePreference({ lineHeight: clamped });
    },
    [updatePreference]
  );

  const updateFontFamily = useCallback(
    (nextFont: FontFamilyOption) => {
      if (totalPagesRef.current >= 15) {
        runReflowTransition(
          liveStateRef.current.isReflowMode,
          () => {
            setFontFamily(nextFont);
            updatePreference({ fontFamily: nextFont });
          },
          {
            variant: "layout",
            customTitle: "বইয়ের ফন্ট পরিবর্তন ও রি-বিল্ড হচ্ছে...",
          }
        );
        return;
      }
      setFontFamily(nextFont);
      updatePreference({ fontFamily: nextFont });
    },
    [runReflowTransition, updatePreference]
  );

  const updatePageMargin = useCallback(
    (nextMargin: PageMarginOption) => {
      setPageMargin(nextMargin);
      updatePreference({ pageMargin: nextMargin });
    },
    [updatePreference]
  );

  const resetTypography = useCallback(() => {
    const applyReset = () => {
      setIsReflowMode(false);
      setFontSize(100);
      setLineHeight(1.6);
      setFontFamily("system");
      setPageMargin("normal");
      updatePreference({
        isReflowMode: false,
        fontSize: 100,
        lineHeight: 1.6,
        fontFamily: "system",
        pageMargin: "normal",
      });
    };
    if (liveStateRef.current.isReflowMode) {
      runReflowTransition(false, applyReset);
    } else {
      applyReset();
      showToast("ফন্ট ও লেআউট রিসেট হয়েছে");
    }
  }, [runReflowTransition, showToast, updatePreference]);

  const updateTtsRate = useCallback(
    (nextRate: number) => {
      setTtsRate(nextRate);
      updatePreference({ ttsRate: nextRate });
    },
    [updatePreference]
  );

  const updateReadingSpeed = useCallback(
    (updater: number | ((prev: number) => number)) => {
      setReadingSpeed((prev) => {
        const raw = typeof updater === "function" ? updater(prev) : updater;
        const clamped = Math.min(2.5, Math.max(0.1, parseFloat(raw.toFixed(1))));
        updatePreference({ readingSpeed: clamped });
        return clamped;
      });
    },
    [updatePreference]
  );

  // Apply zoom scaling to document inside iframe
  const applyIframeZoom = useCallback((zoomScale: number) => {
    try {
      const effectiveZoom = isReflowMode ? 1 : zoomScale;
      currentZoomRef.current = effectiveZoom;
      const iframe = iframeRef.current;
      if (!iframe) return;
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) return;

      const containerWidth = containerRef.current?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 800);
      const isMobile = containerWidth < 768;
      const topSafePad = isMobile ? "66px" : "60px";
      const bottomSafePad = isMobile ? "122px" : "92px";

      const pagedPages = iframeDoc.querySelector(".pagedjs_pages") as HTMLElement;
      if (pagedPages) {
        // Paged.js document: apply zoom exclusively to .pagedjs_pages container
        // Keeping body unzoomed ensures Paged.js layout and fixed header/footer safe padding stay consistent
        (pagedPages.style as any).zoom = String(effectiveZoom);
        pagedPages.style.margin = "0 auto";
        pagedPages.style.setProperty("padding-top", "0px", "important");
        pagedPages.style.setProperty("padding-bottom", "0px", "important");

        if (iframeDoc.body) {
          (iframeDoc.body.style as any).zoom = "1";
          iframeDoc.body.style.margin = "0 auto";
          iframeDoc.body.style.setProperty("padding-top", topSafePad, "important");
          iframeDoc.body.style.setProperty("padding-bottom", bottomSafePad, "important");
        }
      } else {
        // Continuous non-Paged.js document: only zoom body if not a Paged.js book in loading phase
        const isPagedDocument =
          !!iframeDoc.querySelector('script[src*="pagedjs"],script[src*="paged.polyfill"]') ||
          !!(iframeDoc.defaultView as any)?.Paged ||
          !!(iframeDoc.defaultView as any)?.PagedPolyfill;
        if (!isPagedDocument && iframeDoc.body) {
          (iframeDoc.body.style as any).zoom = String(effectiveZoom);
          iframeDoc.body.style.margin = "0 auto";
          iframeDoc.body.style.setProperty(
            "padding-top",
            `${Math.round((isMobile ? 66 : 60) / Math.max(0.25, effectiveZoom))}px`,
            "important"
          );
          iframeDoc.body.style.setProperty(
            "padding-bottom",
            `${Math.round((isMobile ? 122 : 92) / Math.max(0.25, effectiveZoom))}px`,
            "important"
          );
        }
      }
    } catch (e) {
      console.warn("Iframe zoom adjustment note:", e);
    }
  }, [isReflowMode]);
  applyIframeZoomRef.current = applyIframeZoom;

  const applyManualHtmlScale = useCallback(
    (updater: number | ((prev: number) => number), extraPatch?: { isReflowMode?: boolean }) => {
      setIsFitWidth(false);
      isFitWidthRef.current = false;
      setScale((prev) => {
        const raw = typeof updater === "function" ? updater(prev) : updater;
        const next = Math.max(0.25, Math.min(2.5, parseFloat(raw.toFixed(2))));
        prevScaleRef.current = next;
        applyIframeZoom(next);
        updatePreference({ htmlScale: next, htmlFitWidth: false, ...(extraPatch || {}) });
        return next;
      });
    },
    [applyIframeZoom, updatePreference]
  );

  useEffect(() => {
    applyIframeZoom(scale);
  }, [scale, isReflowMode, applyIframeZoom]);

  // Apply smart dark theme CSS & image/SVG/canvas color preservation inside iframe
  const applyIframeTheme = useCallback((activeTheme: ReaderTheme) => {
    try {
      const iframe = iframeRef.current;
      if (!iframe) return;
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc || !iframeDoc.head || !iframeDoc.documentElement) return;

      const styleId = "porasuna-reader-theme-css";
      let styleEl = iframeDoc.getElementById(styleId) as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = iframeDoc.createElement("style");
        styleEl.id = styleId;
        iframeDoc.head.appendChild(styleEl);
      }

      if (activeTheme === "dark") {
        styleEl.textContent = `
          html {
            filter: invert(0.92) hue-rotate(180deg) !important;
            background-color: #020617 !important;
          }
          body {
            background-color: #020617 !important;
          }
          .pagedjs_page,
          .pagedjs_sheet {
            background-color: #ffffff !important;
          }
          /* Re-invert photos, charts, videos, canvases, and non-math SVG illustrations */
          img, video, canvas, object, embed, picture, svg:not(mjx-container svg), .no-invert {
            filter: invert(1) hue-rotate(180deg) !important;
          }
          svg:not(mjx-container svg) {
            background-color: #ffffff !important;
            border-radius: 6px !important;
          }
          mjx-container, mjx-container svg, mjx-container img, mjx-container canvas {
            filter: none !important;
            background-color: transparent !important;
          }
        `;
      } else if (activeTheme === "sepia") {
        const hasPagedLayout = !!iframeDoc.querySelector(".pagedjs_pages");
        styleEl.textContent = `
          html {
            filter: sepia(0.22) contrast(0.96) !important;
            background-color: ${hasPagedLayout ? "transparent" : "#FBF0D9"} !important;
          }
          body {
            background-color: ${hasPagedLayout ? "transparent" : "#FBF0D9"} !important;
          }
          .pagedjs_page,
          .pagedjs_sheet {
            background-color: #FBF0D9 !important;
          }
        `;
      } else if (activeTheme === "ash") {
        const hasPagedLayout = !!iframeDoc.querySelector(".pagedjs_pages");
        styleEl.textContent = `
          html {
            filter: contrast(0.95) brightness(0.96) !important;
            background-color: #DCE1E8 !important;
          }
          body {
            background-color: ${hasPagedLayout ? "transparent" : "#E6EAEF"} !important;
          }
          .pagedjs_page,
          .pagedjs_sheet {
            background-color: #F1F4F8 !important;
          }
        `;
      } else if (activeTheme === "sage") {
        const hasPagedLayout = !!iframeDoc.querySelector(".pagedjs_pages");
        styleEl.textContent = `
          html {
            filter: contrast(0.94) brightness(0.95) !important;
            background-color: #D2E1D7 !important;
          }
          body {
            background-color: ${hasPagedLayout ? "transparent" : "#DFECE3"} !important;
          }
          .pagedjs_page,
          .pagedjs_sheet {
            background-color: #EAF2EC !important;
          }
        `;
      } else {
        const hasPagedLayout = !!iframeDoc.querySelector(".pagedjs_pages");
        styleEl.textContent = `
          html {
            filter: none !important;
            background-color: ${hasPagedLayout ? "transparent" : "#ffffff"} !important;
          }
          body {
            background-color: ${hasPagedLayout ? "transparent" : "#ffffff"} !important;
          }
          .pagedjs_page,
          .pagedjs_sheet {
            background-color: #ffffff !important;
          }
        `;
      }
    } catch { }
  }, []);

  useEffect(() => {
    applyIframeTheme(theme);
  }, [theme, applyIframeTheme]);

  // Apply fluid Reflow Mode & Typography CSS inside iframe
  const applyIframeTypography = useCallback(() => {
    try {
      const iframe = iframeRef.current;
      if (!iframe) return;
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc || !iframeDoc.head || !iframeDoc.documentElement) return;

      // Load self-hosted Bengali font first so offline books always keep crisp typography
      if (fontFamily === "hind-siliguri" || fontFamily === "noto-serif-bengali") {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const localFontLinkId = "porasuna-local-fonts";
        if (origin && !iframeDoc.getElementById(localFontLinkId)) {
          const localLink = iframeDoc.createElement("link");
          localLink.id = localFontLinkId;
          localLink.rel = "stylesheet";
          localLink.href = `${origin}/fonts/hind-siliguri.css`;
          iframeDoc.head.appendChild(localLink);
        }
        const fontLinkId = "porasuna-google-fonts";
        if (fontFamily === "noto-serif-bengali" && !iframeDoc.getElementById(fontLinkId)) {
          const link = iframeDoc.createElement("link");
          link.id = fontLinkId;
          link.rel = "stylesheet";
          link.href =
            "https://fonts.googleapis.com/css2?family=Noto+Serif+Bengali:wght@400;600;700&display=swap";
          iframeDoc.head.appendChild(link);
        }
      }

      const styleId = "porasuna-reader-typography-css";
      let styleEl = iframeDoc.getElementById(styleId) as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = iframeDoc.createElement("style");
        styleEl.id = styleId;
        iframeDoc.head.appendChild(styleEl);
      }

      const fontCss = getFontFamilyCss(fontFamily);
      const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
      const marginPx = getMarginPx(pageMargin, isMobile);
      const fontMult = (fontSize / 100).toFixed(2);

      const fontRule = fontCss
        ? `
          body, p, li, dd, dt, blockquote, td, th, h1, h2, h3, h4, h5, h6, a {
            font-family: ${fontCss} !important;
          }
        `
        : "";

      const typographyRule =
        isReflowMode || fontSize !== 100 || lineHeight !== 1.6
          ? `
          p, li, dd, dt, blockquote, td, th {
            ${isReflowMode || fontSize !== 100 ? `font-size: calc(${fontMult} * 15px) !important;` : ""}
            line-height: ${lineHeight} !important;
          }
          `
          : "";

      const reflowRule = isReflowMode
        ? `
          html, body {
            max-width: 100% !important;
            overflow-x: hidden !important;
          }
          .pagedjs_pages {
            width: 100% !important;
            padding: ${isMobile ? "64px 8px 116px" : "60px 14px 92px"} !important;
            align-items: stretch !important;
          }
          .pagedjs_page,
          .sheet-container,
          .mg-wrap,
          .mg-front,
          .container {
            width: 100% !important;
            max-width: 740px !important;
            min-width: 0 !important;
            height: auto !important;
            min-height: auto !important;
            margin: 0 auto 14px !important;
            padding: ${marginPx}px !important;
            box-shadow: none !important;
            border-radius: 10px !important;
            overflow: visible !important;
          }
          .pagedjs_page_content,
          .pagedjs_area {
            width: 100% !important;
            height: auto !important;
          }
          img, picture, svg:not(mjx-container svg), canvas {
            max-width: 100% !important;
            height: auto !important;
          }
          mjx-container {
            max-width: 100% !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            display: inline-block !important;
            vertical-align: middle !important;
          }
          table, pre, code {
            display: block !important;
            max-width: 100% !important;
            overflow-x: auto !important;
          }
        `
        : `
          .pagedjs_pages {
            padding-top: 0 !important;
            padding-bottom: 0 !important;
          }
          body {
            padding-top: ${isMobile ? "66px" : "60px"} !important;
            padding-bottom: ${isMobile ? "122px" : "92px"} !important;
          }
        `;

      styleEl.textContent = `
        body {
          text-rendering: optimizeLegibility;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }
        ${fontRule}\n${typographyRule}\n${reflowRule}`;
    } catch { }
  }, [isReflowMode, fontSize, lineHeight, fontFamily, pageMargin]);

  useEffect(() => {
    applyIframeTypography();
  }, [applyIframeTypography]);

  // Apply Horizontal Flip vs Two-Page Spread vs Vertical Scroll visibility inside iframe
  const syncHtmlPageVisibility = useCallback(
    (pageNum: number, mode: PageLayoutMode, desktop: boolean, reflow: boolean) => {
      try {
        const iframe = iframeRef.current;
        if (!iframe) return;
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (!iframeDoc || !iframeDoc.documentElement) return;

        const effectiveMode: PageLayoutMode =
          reflow ? "vertical" : mode === "spread" && !desktop ? "flip" : mode;

        iframeDoc.documentElement.setAttribute("data-porasuna-mode", effectiveMode);

        const layoutStyleId = "porasuna-reader-layout-css";
        let layoutStyle = iframeDoc.getElementById(layoutStyleId) as HTMLStyleElement | null;
        if (!layoutStyle) {
          layoutStyle = iframeDoc.createElement("style");
          layoutStyle.id = layoutStyleId;
          iframeDoc.head?.appendChild(layoutStyle);
        }

        layoutStyle.textContent = `
          html[data-porasuna-mode="flip"] .pagedjs_pages {
            min-height: 100vh !important;
            justify-content: center !important;
            padding: 60px 12px 84px !important;
          }
          html[data-porasuna-mode="flip"] .pagedjs_page:not([data-porasuna-visible="true"]) {
            display: none !important;
          }
          html[data-porasuna-mode="flip"] .pagedjs_page[data-porasuna-visible="true"] {
            display: block !important;
            margin: 0 auto !important;
          }
          html[data-porasuna-mode="spread"] .pagedjs_pages {
            flex-direction: row !important;
            flex-wrap: nowrap !important;
            justify-content: center !important;
            align-items: flex-start !important;
            gap: 20px !important;
            padding: 64px 20px 84px !important;
          }
          html[data-porasuna-mode="spread"] .pagedjs_page:not([data-porasuna-visible="true"]) {
            display: none !important;
          }
          html[data-porasuna-mode="spread"] .pagedjs_page[data-porasuna-visible="true"] {
            display: block !important;
            margin: 0 !important;
          }
        `;

        const pagedPages = iframeDoc.querySelectorAll(".pagedjs_page");
        if (pagedPages.length === 0) return;

        const safeCurrent = Math.max(1, Math.min(pagedPages.length, pageNum));
        let visibleSet: Set<number>;
        if (effectiveMode === "spread") {
          const left = safeCurrent % 2 === 1 ? safeCurrent : Math.max(1, safeCurrent - 1);
          visibleSet = new Set([left, Math.min(pagedPages.length, left + 1)]);
        } else if (effectiveMode === "flip") {
          visibleSet = new Set([safeCurrent]);
        } else {
          visibleSet = new Set(Array.from({ length: pagedPages.length }, (_, i) => i + 1));
        }

        pagedPages.forEach((p, idx) => {
          if (visibleSet.has(idx + 1)) {
            p.setAttribute("data-porasuna-visible", "true");
          } else {
            p.removeAttribute("data-porasuna-visible");
          }
        });
      } catch { }
    },
    []
  );

  // Measure true unzoomed document content width in CSS pixels
  const getDocumentContentWidth = useCallback((): number => {
    try {
      const iframe = iframeRef.current;
      const iframeDoc = iframe?.contentDocument || iframe?.contentWindow?.document;
      if (!iframeDoc) return 794;

      // 1. If Paged.js page exists, get its actual CSS layout width
      const pagedPage = iframeDoc.querySelector(".pagedjs_page") as HTMLElement;
      if (pagedPage) {
        const compW = parseFloat(iframeDoc.defaultView?.getComputedStyle(pagedPage).width || "0");
        if (compW > 300) return Math.round(compW);
        return 794;
      }

      // 2. Fallback for non-Paged.js containers
      const sheetEl = (iframeDoc.querySelector(".sheet-container") ||
        iframeDoc.querySelector(".mg-front") ||
        iframeDoc.querySelector(".mg-wrap") ||
        iframeDoc.querySelector(".container")) as HTMLElement;
      if (sheetEl) {
        const compW = parseFloat(iframeDoc.defaultView?.getComputedStyle(sheetEl).width || "0");
        if (compW > 300) return Math.round(compW);
      }

      if (iframeDoc.body && iframeDoc.body.scrollWidth > 350) {
        return iframeDoc.body.scrollWidth;
      }
    } catch { }
    return 794;
  }, []);

  // Fit Width toggle
  const toggleFitWidth = useCallback((disableReflow: boolean = false) => {
    if (disableReflow) {
      setIsReflowMode(false);
    }
    setIsFitWidth((prev) => {
      const next = !prev;
      isFitWidthRef.current = next;
      const containerWidth = containerRef.current?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 800);
      const isMobile = containerWidth < 768;
      const docWidth = getDocumentContentWidth();
      const margin = isMobile ? 8 : 36;

      if (next) {
        prevScaleRef.current = scale;
        const computed = Math.min(2.0, Math.max(0.25, parseFloat(((containerWidth - margin) / docWidth).toFixed(2))));
        setScale(computed);
        applyIframeZoom(computed);
        updatePreference({ htmlFitWidth: true, ...(disableReflow ? { isReflowMode: false } : {}) });
      } else {
        const resetScale = prevScaleRef.current && prevScaleRef.current !== scale ? prevScaleRef.current : 1.0;
        setScale(resetScale);
        applyIframeZoom(resetScale);
        updatePreference({
          htmlFitWidth: false,
          htmlScale: resetScale,
          ...(disableReflow ? { isReflowMode: false } : {}),
        });
      }
      return next;
    });
  }, [scale, applyIframeZoom, getDocumentContentWidth, updatePreference]);

  // Window resize listener for responsive fit-to-width
  useEffect(() => {
    const handleResize = () => {
      if (typeof window === "undefined") return;
      if (window.innerWidth < 768 || isFitWidth) {
        try {
          const docW = getDocumentContentWidth();
          const availW = (containerRef.current?.clientWidth || window.innerWidth) - (window.innerWidth < 768 ? 8 : 36);
          const newFit = Math.min(2.0, Math.max(0.25, parseFloat((availW / docW).toFixed(2))));
          setScale(newFit);
          applyIframeZoom(newFit);
        } catch { }
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isFitWidth, applyIframeZoom, getDocumentContentWidth]);

  // Loading & Content states
  const [loadingDoc, setLoadingDoc] = useState<boolean>(true);
  const [loadingMessage, setLoadingMessage] = useState<string>("নিরাপদ বই লোড হচ্ছে...");
  const [loadingDetail, setLoadingDetail] = useState<string>(
    "বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।"
  );
  const [loadingProgress, setLoadingProgress] = useState<number>(8);
  const [isOfflineLoad, setIsOfflineLoad] = useState<boolean>(false);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [isFirstTimeLoad] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      const key = `porasuna_reader_loaded_${ebookId}_${isSample ? "sample" : "full"}`;
      return !window.localStorage.getItem(key);
    } catch {
      return true;
    }
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!loadingDoc && !errorMessage && typeof window !== "undefined") {
      try {
        const key = `porasuna_reader_loaded_${ebookId}_${isSample ? "sample" : "full"}`;
        window.localStorage.setItem(key, "1");
      } catch {}
    }
  }, [loadingDoc, errorMessage, ebookId, isSample]);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [outline, setOutline] = useState<TocItem[]>([]);
  const [masterTocPage, setMasterTocPage] = useState<number>(1);

  // DRM & Privacy states
  const [canDownload, setCanDownload] = useState<boolean>(Boolean(isDownloadable) && !isSample);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [readerIdentity, setReaderIdentity] = useState<string>("");
  const [forensicMeta, setForensicMeta] = useState<ForensicWatermarkMeta | null>(null);
  const streamUrlRef = useRef<string | null>(null);
  const sessionRef = useRef<ReaderSessionInfo | null>(null);
  const rawHtmlRef = useRef<string | null>(null);

  const {
    isDrmActive,
    isPrivacyMaskActive,
    blackoutReason,
    restoreView,
    attachToIframeDocument,
  } = useReaderDrmShield({
    protectedContentRef: iframeRef,
    iframeRef,
    onAllowedKeyDown: (e) => allowedKeyHandlerRef.current(e),
    isAdminPreview,
  });

  const cycleTheme = useCallback(() => {
    const order: ReaderTheme[] = ["dark", "sepia", "ash", "sage", "light"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    updateTheme(next);
  }, [theme, updateTheme]);

  const {
    offlineSummary,
    isSavedOffline,
    savingOffline,
    isOfflinePlayback,
    setIsOfflinePlayback,
    saveForOffline,
    ensureAutoSaved,
    removeOfflineCopy,
  } = useOfflineBookVault({
    ebookId,
    fileId,
    isSample,
    title,
    fileFormat: "html",
  });

  const ensureAutoSavedRef = useRef(ensureAutoSaved);
  ensureAutoSavedRef.current = ensureAutoSaved;
  const titleRef = useRef(title);
  titleRef.current = title;
  const watermarkTextRef = useRef(watermarkText);
  watermarkTextRef.current = watermarkText;

  const handleToggleOfflineSave = useCallback(async () => {
    try {
      if (isSavedOffline) {
        await removeOfflineCopy();
        showToast("অফলাইন কপি মুছে ফেলা হয়েছে");
        return;
      }
      await saveForOffline({
        getPlaintextBytes: async () => {
          if (rawHtmlRef.current) {
            return new TextEncoder().encode(rawHtmlRef.current);
          }
          if (sessionRef.current) {
            const fp = await getDeviceFingerprint();
            return fetchDecryptedBookBytes(sessionRef.current, fp);
          }
          throw new Error("অফলাইন সেভ করার জন্য বইয়ের ডেটা পাওয়া যায়নি।");
        },
        readerIdentity,
        forensicMeta,
        watermarkText,
      });
      showToast("বইটি অফলাইনের জন্য এনক্রিপ্টেড সেভ হয়েছে ✓");
    } catch (err: any) {
      showToast(err?.message || "অফলাইনে সংরক্ষণ করা যায়নি।", true);
    }
  }, [
    isSavedOffline,
    removeOfflineCopy,
    saveForOffline,
    readerIdentity,
    forensicMeta,
    watermarkText,
    showToast,
  ]);

  // Pending Resume-Reading state (restored once iframe & Paged.js layout settle)
  const pendingResumeRef = useRef<{ page: number; scrollRatio: number; restored: boolean } | null>(null);
  const isRestoringPositionRef = useRef<boolean>(false);

  const totalPagesRef = useRef<number>(initialTotalPages || 1);
  // Sync reading progress hook
  const {
    currentPage,
    setCurrentPage,
    totalPages,
    setTotalPages,
    readingPercentage,
    isSyncing,
  } = useReadingProgress({
    ebookId,
    initialTotalPages: initialTotalPages || 1,
    disabled: isSample,
    onInitialPageLoaded: (page, scrollRatio = 0) => {
      if (page > 1 || scrollRatio > 0.01) {
        pendingResumeRef.current = { page, scrollRatio, restored: false };
      } else {
        pendingResumeRef.current = { page: 1, scrollRatio: 0, restored: true };
      }
      // Try immediately in case iframe finished loading first
      setTimeout(() => {
        try {
          const iframe = iframeRef.current;
          const iframeDoc = iframe?.contentDocument || iframe?.contentWindow?.document;
          if (!iframeDoc || !pendingResumeRef.current || pendingResumeRef.current.restored) return;
          const target = pendingResumeRef.current;
          const pagedPages = iframeDoc.querySelectorAll(".pagedjs_page");
          if (pagedPages.length > 0 && pagedPages[target.page - 1]) {
            isRestoringPositionRef.current = true;
            (pagedPages[target.page - 1] as HTMLElement).scrollIntoView({ behavior: "auto", block: "start" });
            target.restored = true;
            setTimeout(() => { isRestoringPositionRef.current = false; }, 250);
          } else {
            const isPagedDoc =
              !!iframeDoc.querySelector('script[src*="pagedjs"],script[src*="paged.polyfill"]') ||
              !!(iframeDoc.defaultView as any)?.Paged ||
              !!(iframeDoc.defaultView as any)?.PagedPolyfill;
            const scrollEl = iframeDoc.scrollingElement || iframeDoc.documentElement || iframeDoc.body;
            if (!isPagedDoc && scrollEl && scrollEl.scrollHeight > scrollEl.clientHeight) {
              isRestoringPositionRef.current = true;
              const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
              const top =
                target.scrollRatio > 0.01
                  ? target.scrollRatio * maxScroll
                  : ((target.page - 1) / Math.max(initialTotalPages - 1, 1)) * maxScroll;
              scrollEl.scrollTo({ top, behavior: "auto" });
              target.restored = true;
              setTimeout(() => { isRestoringPositionRef.current = false; }, 250);
            }
          }
        } catch { }
      }, 100);
    },
  });

  // Academic Power Features states
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isNotesOpen, setIsNotesOpen] = useState<boolean>(false);
  const [isAiOpen, setIsAiOpen] = useState<boolean>(false);
  const [isTtsOpen, setIsTtsOpen] = useState<boolean>(false);
  const [isPenActive, setIsPenActive] = useState<boolean>(false);

  const {
    bookmarks,
    studyNotes,
    studyStats,
    recordPageTurn,
    addBookmark,
    deleteBookmark,
    addStudyNote,
    updateStudyNote,
    deleteStudyNote,
    estimateRemainingMinutes,
  } = useStudyTools(ebookId, isSample);

  useEffect(() => {
    recordPageTurn();
  }, [currentPage, recordPageTurn]);

  const estRemainingMinutes = estimateRemainingMinutes(currentPage, totalPages);

  const getHtmlReadableContent = useCallback(
    async (preferExplicitPage: boolean = false): Promise<ReadablePageContent> => {
      try {
        const iframeDoc =
          iframeRef.current?.contentDocument || iframeRef.current?.contentWindow?.document;
        if (!iframeDoc) return { chunks: [], initialIndex: 0 };
        const st = liveStateRef.current;
        return extractHtmlReadableContent(iframeDoc, {
          layoutMode: st.layoutMode,
          isReflowMode: st.isReflowMode,
          currentPage: st.currentPage,
          isDesktopViewport: st.isDesktopViewport,
          isHudVisible: st.isHudVisible,
          preferExplicitPage,
        });
      } catch {
        return { chunks: [], initialIndex: 0 };
      }
    },
    []
  );

  const getCurrentHtmlPageText = useCallback(async () => {
    try {
      const content = await getHtmlReadableContent(true);
      if (content.chunks.length > 0) {
        return content.chunks.map((c) => c.text).join(" ");
      }
      const iframeDoc = iframeRef.current?.contentDocument || iframeRef.current?.contentWindow?.document;
      if (!iframeDoc) return "";
      const pagedPages = iframeDoc.querySelectorAll(".pagedjs_page");
      if (pagedPages.length > 0 && pagedPages[currentPage - 1]) {
        return (pagedPages[currentPage - 1] as HTMLElement).innerText || "";
      }
      return iframeDoc.body?.innerText?.slice(0, 3500) || "";
    } catch {
      return "";
    }
  }, [currentPage, getHtmlReadableContent]);

  const getAiPageContext = useCallback(async () => {
    const raw = await getCurrentHtmlPageText();
    return raw.replace(/\s+/g, " ").trim().slice(0, 4500);
  }, [getCurrentHtmlPageText]);

  const toggleAiDrawer = useCallback(() => {
    setIsAiOpen((prev) => {
      const next = !prev;
      if (next) {
        setIsSearchOpen(false);
        setIsNotesOpen(false);
        setIsTocOpen(false);
        setIsThumbnailsOpen(false);
      }
      return next;
    });
  }, []);

  const highlightHtmlTtsChunk = useCallback((chunk: ReadableChunk | null) => {
    try {
      const iframeDoc =
        iframeRef.current?.contentDocument || iframeRef.current?.contentWindow?.document;
      if (!iframeDoc || !iframeDoc.head) return;

      const styleId = "porasuna-tts-highlight-css";
      if (!iframeDoc.getElementById(styleId)) {
        const st = iframeDoc.createElement("style");
        st.id = styleId;
        st.textContent = `
          [data-porasuna-tts-active="true"] {
            outline: 2px solid rgba(16, 185, 129, 0.72) !important;
            outline-offset: 4px !important;
            background-color: rgba(16, 185, 129, 0.11) !important;
            border-radius: 6px !important;
            transition: background-color 0.25s ease, outline-color 0.25s ease !important;
          }
        `;
        iframeDoc.head.appendChild(st);
      }

      iframeDoc
        .querySelectorAll('[data-porasuna-tts-active="true"]')
        .forEach((n) => n.removeAttribute("data-porasuna-tts-active"));

      if (!chunk?.elementId) return;
      const target = iframeDoc.querySelector(
        `[data-porasuna-tts-id="${chunk.elementId}"]`
      ) as HTMLElement | null;
      if (!target) return;

      target.setAttribute("data-porasuna-tts-active", "true");

      // Scroll smoothly into view if outside visible safe area
      const win = iframeDoc.defaultView;
      const vh = win?.innerHeight || 800;
      const rect = target.getBoundingClientRect();
      if (rect.top < 54 || rect.bottom > vh - 120) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    } catch { }
  }, []);

  const extractAllHtmlPagesText = useCallback(
    async (onProgress?: (pct: number) => void) => {
      try {
        const iframeDoc = iframeRef.current?.contentDocument || iframeRef.current?.contentWindow?.document;
        if (!iframeDoc) return [];
        const pagedPages = iframeDoc.querySelectorAll(".pagedjs_page");
        if (pagedPages.length > 0) {
          const list = Array.from(pagedPages).map((p) => (p as HTMLElement).innerText || "");
          onProgress?.(100);
          return list;
        }
        const full = iframeDoc.body?.innerText || "";
        const chunkTotal = Math.max(1, totalPages);
        const chunkSize = Math.ceil(full.length / chunkTotal);
        const chunks: string[] = [];
        for (let i = 0; i < chunkTotal; i++) {
          chunks.push(full.slice(i * chunkSize, (i + 1) * chunkSize));
        }
        onProgress?.(100);
        return chunks;
      } catch {
        return [];
      }
    },
    [totalPages]
  );

  // Highlight active In-Book Search matches inside HTML iframe safely (skipping MathJax)
  useEffect(() => {
    try {
      const iframeDoc = iframeRef.current?.contentDocument || iframeRef.current?.contentWindow?.document;
      if (!iframeDoc || !iframeDoc.body) return;

      // Clear previous marks cleanly
      const oldMarks = iframeDoc.querySelectorAll('mark[data-porasuna-search="true"]');
      oldMarks.forEach((mark) => {
        const parent = mark.parentNode;
        if (parent) {
          parent.replaceChild(iframeDoc.createTextNode(mark.textContent || ""), mark);
          parent.normalize();
        }
      });

      const q = searchQuery.trim();
      if (!q) return;

      const lowerQ = q.toLowerCase();
      const walker = iframeDoc.createTreeWalker(iframeDoc.body, NodeFilter.SHOW_TEXT);
      const targets: Text[] = [];
      let node = walker.nextNode();
      while (node && targets.length < 220) {
        const el = node.parentElement;
        if (
          el &&
          !["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA"].includes(el.tagName) &&
          !el.closest("mjx-container") &&
          node.nodeValue &&
          node.nodeValue.toLowerCase().includes(lowerQ)
        ) {
          targets.push(node as Text);
        }
        node = walker.nextNode();
      }

      targets.forEach((textNode) => {
        const val = textNode.nodeValue || "";
        const idx = val.toLowerCase().indexOf(lowerQ);
        if (idx === -1 || !textNode.parentNode) return;
        const frag = iframeDoc.createDocumentFragment();
        if (idx > 0) frag.appendChild(iframeDoc.createTextNode(val.slice(0, idx)));
        const mark = iframeDoc.createElement("mark");
        mark.setAttribute("data-porasuna-search", "true");
        mark.style.backgroundColor = "#fde047";
        mark.style.color = "#0f172a";
        mark.style.padding = "0 2px";
        mark.style.borderRadius = "2px";
        mark.textContent = val.slice(idx, idx + q.length);
        frag.appendChild(mark);
        if (idx + q.length < val.length) {
          frag.appendChild(iframeDoc.createTextNode(val.slice(idx + q.length)));
        }
        textNode.parentNode.replaceChild(frag, textNode);
      });
    } catch { }
  }, [searchQuery, loadingDoc]);

  // 1. Fetch Auth & AES-256-GCM Encrypted Stream, decrypt in memory, and mount via srcDoc (zero blob URL)
  useEffect(() => {
    let isCancelled = false;

    async function mountDecodedHtml(rawHtml: string, offlineMode: boolean) {
      if (isCancelled) return;
      if (rawHtml.trim().startsWith("%PDF-")) {
        throw new Error("এই ফাইলটি HTML ই-বুক নয় বা অ্যাক্সেস সীমিত করা হয়েছে।");
      }
      rawHtmlRef.current = rawHtml;
      setIsOfflinePlayback(offlineMode);
      setLoadingMessage("ফন্ট, গাণিতিক ফর্মুলা ও পৃষ্ঠা লেআউট প্রস্তুত হচ্ছে...");

      const bridgeScript = `<script id="porasuna-render-bridge">(function(){
        if(window.__porasunaBridgeInstalled)return;
        window.__porasunaBridgeInstalled=true;
        var done=false;
        var savedCache=null;
        function captureCache(){
          try{
            var c=document.getElementById('MJX-SVG-global-cache');
            if(c && !savedCache) savedCache=c.cloneNode(true);
          }catch(e){}
        }
        function ensureCacheOnBody(){
          try{
            var existing=document.getElementById('MJX-SVG-global-cache');
            var target=existing||savedCache;
            if(target && document.body){
              if(!existing){
                document.body.insertBefore(target.cloneNode(true), document.body.firstChild);
              }else if(existing.parentElement!==document.body){
                document.body.insertBefore(existing, document.body.firstChild);
              }
              var active=document.getElementById('MJX-SVG-global-cache');
              if(active){
                active.style.cssText='position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;display:block;';
              }
            }
          }catch(e){}
        }
        function reportProgress(pct, message, detail){
          try{
            if(window.parent && window.parent !== window){
              window.parent.postMessage({
                type: 'porasuna:build-progress',
                percent: Math.max(0, Math.min(100, Math.round(pct))),
                message: message || '',
                detail: detail || ''
              }, '*');
            }
          }catch(e){}
        }
        function finish(){
          if(done)return;
          done=true;
          ensureCacheOnBody();
          reportProgress(94, 'বইয়ের বাংলা ফন্ট লোড হচ্ছে...', 'সবগুলো ফন্ট প্রস্তুত হলেই পুরো বই দেখা যাবে।');
          var fontsPromise=(document.fonts&&document.fonts.ready)?document.fonts.ready.catch(function(){}):Promise.resolve();
          var timeoutPromise=new Promise(function(r){setTimeout(r,8000);});
          Promise.race([fontsPromise,timeoutPromise]).then(function(){
            ensureCacheOnBody();
            requestAnimationFrame(function(){
              ensureCacheOnBody();
              reportProgress(100, 'বই সম্পূর্ণ প্রস্তুত!', '');
              document.documentElement.dataset.porasunaReady='true';
              document.dispatchEvent(new CustomEvent('porasuna:document-ready'));
            });
          });
        }
        var hooked=false;
        var builtPageCount=0;
        function hookPaged(){
          if(hooked)return;
          if(window.PagedPolyfill && typeof window.PagedPolyfill.preview==='function'){
            hooked=true;
            var origPreview=window.PagedPolyfill.preview.bind(window.PagedPolyfill);
            window.PagedPolyfill.preview=function(){
              captureCache();
              reportProgress(68, 'বইয়ের পেজ বিল্ড শুরু হচ্ছে...', 'বইয়ের সাইজ বড় হওয়ায় ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।');
              var res;
              try{res=origPreview.apply(this,arguments);}catch(e){finish();throw e;}
              return Promise.resolve(res).then(function(val){
                setTimeout(finish,60);
                return val;
              },function(err){
                setTimeout(finish,60);
                throw err;
              });
            };
          }
          if(window.Paged && typeof window.Paged.registerHandlers==='function'){
            try{
              var H=class extends window.Paged.Handler{
                afterPageLayout(){
                  builtPageCount++;
                  var est=Math.min(92, 68 + Math.round(24 * (1 - Math.exp(-builtPageCount / 35))));
                  if(builtPageCount===1 || builtPageCount%4===0){
                    reportProgress(
                      est,
                      'বইয়ের পেজ বিল্ড হচ্ছে... (' + builtPageCount + 'টি পেজ তৈরি)',
                      'বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।'
                    );
                  }
                }
                afterRendered(){setTimeout(finish,80);}
              };
              window.Paged.registerHandlers(H);
            }catch(e){}
          }
        }
        hookPaged();
        document.addEventListener('DOMContentLoaded', hookPaged);
        var hasPaged=!!(window.PagedPolyfill||window.Paged||document.querySelector('script[src*="pagedjs"],script[src*="paged.polyfill"]'));
        if(!hasPaged){
          var onReadyCheck=function(){
            reportProgress(76, 'গাণিতিক ফর্মুলা ও কনটেন্ট প্রস্তুত হচ্ছে...', 'বইয়ের ফন্ট এবং লেআউট সাজানো হচ্ছে।');
            var mjxWait=(window.MathJax&&window.MathJax.startup&&window.MathJax.startup.promise)?window.MathJax.startup.promise.catch(function(){}):Promise.resolve();
            mjxWait.then(function(){setTimeout(finish,50);});
          };
          if(document.readyState==='loading'){
            document.addEventListener('DOMContentLoaded', onReadyCheck);
          }else{
            onReadyCheck();
          }
        }
      })();</script>`;

      // Rewrite external Paged.js & MathJax CDNs to self-hosted same-origin /vendor/ scripts
      // and inject local Hind Siliguri font stylesheet so saved books render accurately offline.
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      let instrumentedHtml = rawHtml;
      if (origin) {
        instrumentedHtml = instrumentedHtml.replace(
          /(<script\b[^>]*\bsrc=["'])https?:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/pagedjs(?:@[^/"']+)?\/dist\/paged\.polyfill(?:\.min)?\.js(?:[?#][^"']*)?(["'])/gi,
          `$1${origin}/vendor/paged.polyfill.min.js$2`
        );
        instrumentedHtml = instrumentedHtml.replace(
          /(<script\b[^>]*\bsrc=["'])https?:\/\/(?:cdn\.jsdelivr\.net\/npm\/mathjax@3\/es5\/tex-svg(?:-full)?\.js|cdnjs\.cloudflare\.com\/ajax\/libs\/mathjax\/3[^/"']*\/es5\/tex-svg(?:-full)?\.js|unpkg\.com\/mathjax@3\/es5\/tex-svg(?:-full)?\.js)(?:[?#][^"']*)?(["'])/gi,
          `$1${origin}/vendor/tex-svg.js$2`
        );
        const localFontTag = `<link id="porasuna-offline-hind-siliguri" rel="stylesheet" href="${origin}/fonts/hind-siliguri.css" />`;
        if (!instrumentedHtml.includes("porasuna-offline-hind-siliguri")) {
          if (/<head[^>]*>/i.test(instrumentedHtml)) {
            instrumentedHtml = instrumentedHtml.replace(/<head[^>]*>/i, (m) => `${m}${localFontTag}`);
          } else {
            instrumentedHtml = `${localFontTag}${instrumentedHtml}`;
          }
        }
      }
      if (/<\/body>/i.test(instrumentedHtml)) {
        instrumentedHtml = instrumentedHtml.replace(/<\/body>/i, `${bridgeScript}</body>`);
      } else if (/<\/html>/i.test(instrumentedHtml)) {
        instrumentedHtml = instrumentedHtml.replace(/<\/html>/i, `${bridgeScript}</html>`);
      } else {
        instrumentedHtml = `${instrumentedHtml}${bridgeScript}`;
      }

      setHtmlContent(instrumentedHtml);
    }

    async function loadSecureHtml() {
      setLoadingDoc(true);
      setErrorMessage(null);
      setLoadingProgress(12);
      setLoadingMessage("নিরাপদ রিডার লাইসেন্স যাচাই হচ্ছে...");
      setLoadingDetail("বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।");

      const fingerprint = await getDeviceFingerprint();
      const isOfflineNow = typeof navigator !== "undefined" && !navigator.onLine;

      if (isOfflineNow && !isAdminPreview) {
        setIsOfflineLoad(true);
        setLoadingProgress(28);
        setLoadingMessage("অফলাইন ভল্ট থেকে এনক্রিপ্টেড বই পড়া হচ্ছে...");
        const offline = await getOfflineBook({ ebookId, fileId, isSample, fingerprint });
        if (offline) {
          setReaderIdentity(offline.readerIdentity || "");
          setForensicMeta(offline.forensicMeta || null);
          setLoadingProgress(55);
          setLoadingMessage("অফলাইন বই ডিক্রিপ্ট সম্পন্ন, পেজ বিল্ড হচ্ছে...");
          const offlineHtml = new TextDecoder("utf-8").decode(offline.bytes);
          await mountDecodedHtml(offlineHtml, true);
          return;
        }
      }

      try {
        setIsOfflineLoad(false);
        setLoadingProgress(18);
        const session = await acquireReaderSession({
          ebookId,
          fileId,
          isSample,
          isAdminPreview,
          fingerprint,
        });
        if (isCancelled) return;

        sessionRef.current = session;
        streamUrlRef.current = session.streamUrl;
        setCanDownload(session.isDownloadable);
        if (session.readerIdentity) {
          setReaderIdentity(session.readerIdentity);
        }
        setForensicMeta(session.forensicMeta || null);

        setLoadingProgress(24);
        setLoadingMessage("নিরাপদ বই ডাউনলোড হচ্ছে...");
        const plainBytes = await fetchDecryptedBookBytes(session, fingerprint, (info) => {
          if (isCancelled) return;
          if (info.phase === "decrypt") {
            setLoadingProgress(58);
            setLoadingMessage("এনক্রিপ্টেড কনটেন্ট ডিক্রিপ্ট হচ্ছে...");
            setLoadingDetail("নিরাপদ মেমোরিতে বই খোলা হচ্ছে — কোন অস্থায়ী ফাইল সংরক্ষণ করা হয় না।");
            return;
          }
          const mbLoaded = (info.loadedBytes / (1024 * 1024)).toFixed(1);
          if (info.percent !== null && info.totalBytes > 0) {
            const mbTotal = (info.totalBytes / (1024 * 1024)).toFixed(1);
            const scaled = 24 + Math.round(info.percent * 0.32);
            setLoadingProgress(scaled);
            setLoadingMessage(`বই ডাউনলোড হচ্ছে... (${mbLoaded} / ${mbTotal} MB)`);
            setLoadingDetail("ডাউনলোড শেষে ফন্ট এবং পেজ বিল্ড হবে — অনুগ্রহ করে অপেক্ষা করুন।");
          } else {
            setLoadingMessage(`বই ডাউনলোড হচ্ছে... (${mbLoaded} MB)`);
          }
        });
        if (isCancelled) return;
        setLoadingProgress(64);
        setLoadingMessage("বইয়ের ফন্ট এবং পেজ বিল্ড শুরু হচ্ছে...");
        setLoadingDetail("বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।");
        const rawHtml = new TextDecoder("utf-8").decode(plainBytes);
        await mountDecodedHtml(rawHtml, false);

        // Auto-save encrypted copy in background on first online load (respects explicit user delete)
        if (!isCancelled && !isSample && !isAdminPreview) {
          void ensureAutoSavedRef.current({
            getPlaintextBytes: async () => plainBytes,
            fileIdOverride: session.fileId || fileId,
            titleOverride: titleRef.current,
            readerIdentity: session.readerIdentity || "",
            forensicMeta: session.forensicMeta || null,
            watermarkText: watermarkTextRef.current,
            fingerprint,
          });
        }
      } catch (err: any) {
        if (!isCancelled && !isAdminPreview) {
          try {
            const offline = await getOfflineBook({ ebookId, fileId, isSample, fingerprint });
            if (offline) {
              setIsOfflineLoad(true);
              setReaderIdentity(offline.readerIdentity || "");
              setForensicMeta(offline.forensicMeta || null);
              setLoadingProgress(55);
              setLoadingMessage("অফলাইন ভল্ট থেকে বইটি খোলা হচ্ছে...");
              const offlineHtml = new TextDecoder("utf-8").decode(offline.bytes);
              await mountDecodedHtml(offlineHtml, true);
              return;
            }
          } catch { }
        }
        if (!isCancelled) {
          console.error("HTML Reader loading error:", err);
          setErrorMessage(err?.message || "ই-বুকটি লোড করা সম্ভব হয়নি।");
          setLoadingDoc(false);
        }
      }
    }

    if (ebookId) {
      loadSecureHtml();
    }

    return () => {
      isCancelled = true;
    };
  }, [ebookId, fileId, isSample, isAdminPreview, setIsOfflinePlayback, reloadNonce]);

  // Listen to real Paged.js / Font / MathJax build progress messages posted by the iframe bridge
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== "porasuna:build-progress") return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (typeof data.percent === "number") {
        setLoadingProgress((prev) => Math.max(prev, Math.min(100, data.percent)));
      }
      if (typeof data.message === "string" && data.message.trim()) {
        setLoadingMessage(data.message);
      }
      if (typeof data.detail === "string" && data.detail.trim()) {
        setLoadingDetail(data.detail);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Clean up any previous iframe DRM listener set on unmount
  useEffect(() => {
    return () => {
      iframeDrmCleanupRef.current?.();
      iframeDrmCleanupRef.current = null;
    };
  }, []);

  // Allowed reading shortcuts (delegated from unified capture-phase DRM shield)
  useEffect(() => {
    allowedKeyHandlerRef.current = (e: KeyboardEvent) => {
      const key = e.key ? e.key.toLowerCase() : "";

      if (isReadingMode && (key === " " || e.code === "Space")) {
        const isInput = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
        if (!isInput) {
          e.preventDefault();
          setIsReadingPlaying((p) => !p);
          return;
        }
      }

      if (key === "escape" && !liveStateRef.current.isHudVisible) {
        setIsHudVisible(true);
      }

      const isInput = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (isInput) return;

      if (
        !liveStateRef.current.isReflowMode &&
        (liveStateRef.current.layoutMode === "flip" || liveStateRef.current.layoutMode === "spread")
      ) {
        if (key === "arrowright" || key === "pagedown" || (key === " " && !e.shiftKey && !isReadingMode)) {
          e.preventDefault();
          stepPageRef.current(1);
          return;
        } else if (key === "arrowleft" || key === "pageup" || (key === " " && e.shiftKey && !isReadingMode)) {
          e.preventDefault();
          stepPageRef.current(-1);
          return;
        }
      }

      // Forward vertical keyboard scroll from parent window into the iframe document viewport
      if (e.view === window && iframeRef.current) {
        try {
          const iframeDoc = iframeRef.current.contentDocument || iframeRef.current.contentWindow?.document;
          const scrollEl = iframeDoc?.scrollingElement || iframeDoc?.documentElement || iframeDoc?.body;
          if (!scrollEl) return;

          if (key === "arrowdown") {
            e.preventDefault();
            scrollEl.scrollBy({ top: 120, behavior: "smooth" });
          } else if (key === "arrowup") {
            e.preventDefault();
            scrollEl.scrollBy({ top: -120, behavior: "smooth" });
          } else if (key === "pagedown" || (key === " " && !e.shiftKey && !isReadingMode)) {
            e.preventDefault();
            scrollEl.scrollBy({ top: scrollEl.clientHeight * 0.85, behavior: "smooth" });
          } else if (key === "pageup" || (key === " " && e.shiftKey && !isReadingMode)) {
            e.preventDefault();
            scrollEl.scrollBy({ top: -scrollEl.clientHeight * 0.85, behavior: "smooth" });
          } else if (key === "home") {
            e.preventDefault();
            scrollEl.scrollTo({ top: 0, behavior: "smooth" });
          } else if (key === "end") {
            e.preventDefault();
            scrollEl.scrollTo({ top: scrollEl.scrollHeight, behavior: "smooth" });
          }
        } catch {}
      }
    };
  }, [isReadingMode]);

  // Auto-scroll loop for Reading Mode
  useEffect(() => {
    if (!isReadingMode || !isReadingPlaying) {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      lastTimestampRef.current = 0;
      scrollRemainderRef.current = 0;
      return;
    }

    lastTimestampRef.current = performance.now();
    scrollRemainderRef.current = 0;

    const iframe = iframeRef.current;
    if (!iframe) return;
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) return;
    const scrollEl = iframeDoc.scrollingElement || iframeDoc.documentElement || iframeDoc.body;
    if (!scrollEl) return;

    const step = (now: number) => {
      if (!lastTimestampRef.current) lastTimestampRef.current = now;
      const deltaTime = Math.min(0.1, (now - lastTimestampRef.current) / 1000);
      lastTimestampRef.current = now;

      // Base speed: 36px per second at 1.0x (ultra-slow 0.1x-0.2x = 3.6-7.2px/sec for kids)
      const pxPerSec = 36 * readingSpeed;
      const toScroll = pxPerSec * deltaTime + scrollRemainderRef.current;
      const intScroll = Math.floor(toScroll);
      scrollRemainderRef.current = toScroll - intScroll;

      if (intScroll > 0) {
        const atBottom = scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 4;
        if (atBottom) {
          setIsReadingPlaying(false);
          return;
        }
        scrollEl.scrollTop += intScroll;
      }

      animFrameRef.current = requestAnimationFrame(step);
    };

    animFrameRef.current = requestAnimationFrame(step);

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [isReadingMode, isReadingPlaying, readingSpeed]);

  // Keep latest layout, theme & pagination state accessible to iframe listeners
  const liveStateRef = useRef({
    scale,
    theme,
    currentPage,
    totalPages,
    layoutMode,
    isDesktopViewport,
    isReflowMode,
    isHudVisible,
  });
  liveStateRef.current = {
    scale,
    theme,
    currentPage,
    totalPages,
    layoutMode,
    isDesktopViewport,
    isReflowMode,
    isHudVisible,
  };
  totalPagesRef.current = totalPages;

  // Keep page visibility synchronized when layout, reflow, or page changes
  useEffect(() => {
    syncHtmlPageVisibility(currentPage, layoutMode, isDesktopViewport, isReflowMode);
  }, [currentPage, layoutMode, isDesktopViewport, isReflowMode, totalPages, syncHtmlPageVisibility]);

  // Navigate to specific page (respects Flip / Two-Page Spread / Vertical Scroll & Reflow)
  const navigateToPage = useCallback((targetPage: number) => {
    try {
      const clamped = Math.max(1, Math.min(totalPages, targetPage));
      const iframe = iframeRef.current;
      if (!iframe) return;
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) return;

      const pagedPages = iframeDoc.querySelectorAll(".pagedjs_page");
      const scrollEl = iframeDoc.scrollingElement || iframeDoc.documentElement || iframeDoc.body;

      if (!isReflowMode && layoutMode !== "vertical" && pagedPages.length > 0) {
        setCurrentPage(clamped);
        syncHtmlPageVisibility(clamped, layoutMode, isDesktopViewport, isReflowMode);
        if (scrollEl) {
          scrollEl.scrollTo({ top: 0, behavior: "auto" });
        }
        return;
      }

      if (pagedPages && pagedPages[clamped - 1]) {
        (pagedPages[clamped - 1] as HTMLElement).scrollIntoView({ behavior: "smooth", block: "start" });
        setCurrentPage(clamped);
        return;
      }

      // Fallback for continuous document
      if (scrollEl && totalPages > 1) {
        const targetScroll = ((clamped - 1) / (totalPages - 1)) * (scrollEl.scrollHeight - scrollEl.clientHeight);
        scrollEl.scrollTo({ top: targetScroll, behavior: "smooth" });
        setCurrentPage(clamped);
      }
    } catch { }
  }, [setCurrentPage, totalPages, isReflowMode, layoutMode, isDesktopViewport, syncHtmlPageVisibility]);

  const stepPage = useCallback((delta: -1 | 1) => {
    const st = liveStateRef.current;
    if (!st.isReflowMode && st.layoutMode === "spread" && st.isDesktopViewport) {
      const left = st.currentPage % 2 === 1 ? st.currentPage : Math.max(1, st.currentPage - 1);
      const next = delta === -1 ? Math.max(1, left - 2) : Math.min(st.totalPages, left + 2);
      navigateToPage(next);
    } else {
      const next = delta === -1 ? Math.max(1, st.currentPage - 1) : Math.min(st.totalPages, st.currentPage + 1);
      navigateToPage(next);
    }
  }, [navigateToPage]);

  const stepPageRef = useRef(stepPage);
  stepPageRef.current = stepPage;

  // Navigate to specific chapter/heading by ID or title
  const navigateToSection = useCallback((target: number | string) => {
    if (typeof target === "number") {
      navigateToPage(target);
      return;
    }

    try {
      const iframe = iframeRef.current;
      if (!iframe) return;
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) return;

      let el =
        iframeDoc.getElementById(target) ||
        iframeDoc.querySelector(`[data-running-header*="${target}"]`) ||
        iframeDoc.querySelector(`[name="${target}"]`);
      if (!el && target === "master-toc") {
        el = iframeDoc.getElementById("toc-section") || iframeDoc.querySelector(".pagedjs_first_page");
      }
      if (el) {
        const pagedParent = el.closest(".pagedjs_page");
        if (pagedParent && pagedParent.parentElement) {
          const pIndex = Array.from(pagedParent.parentElement.children).indexOf(pagedParent);
          if (pIndex >= 0 && !isReflowMode && layoutMode !== "vertical") {
            navigateToPage(pIndex + 1);
            return;
          }
        }
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch { }
  }, [navigateToPage, isReflowMode, layoutMode]);

  // 3. Iframe Load Handler: Attach DRM, Wait for Fonts/MathJax/Paged.js, Prune Sample & Reveal
  const handleIframeLoad = useCallback(() => {
    try {
      const iframe = iframeRef.current;
      if (!iframe) return;

      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) return;

      // Function to restore saved page/scroll once Paged.js or continuous DOM settles
      const attemptRestoreInitialPosition = (allowContinuousFallback = false) => {
        try {
          const target = pendingResumeRef.current;
          if (!target || target.restored) return;
          if (target.page <= 1 && target.scrollRatio <= 0.01) {
            target.restored = true;
            return;
          }

          const pagedPages = iframeDoc.querySelectorAll(".pagedjs_page");
          if (pagedPages.length > 0) {
            const clampedIndex = Math.min(pagedPages.length - 1, Math.max(0, target.page - 1));
            const targetEl = pagedPages[clampedIndex] as HTMLElement | undefined;
            if (targetEl) {
              isRestoringPositionRef.current = true;
              const st = liveStateRef.current;
              if (!st.isReflowMode && st.layoutMode !== "vertical") {
                setCurrentPage(clampedIndex + 1);
                syncHtmlPageVisibility(clampedIndex + 1, st.layoutMode, st.isDesktopViewport, st.isReflowMode);
              } else {
                targetEl.scrollIntoView({ behavior: "auto", block: "start" });
              }
              target.restored = true;
              setTimeout(() => {
                isRestoringPositionRef.current = false;
              }, 300);
            }
            return;
          }

          const isPagedDoc =
            !!iframeDoc.querySelector('script[src*="pagedjs"],script[src*="paged.polyfill"]') ||
            !!(iframeDoc.defaultView as any)?.Paged ||
            !!(iframeDoc.defaultView as any)?.PagedPolyfill;
          if (!isPagedDoc || allowContinuousFallback) {
            const scrollEl = iframeDoc.scrollingElement || iframeDoc.documentElement || iframeDoc.body;
            if (scrollEl && scrollEl.scrollHeight > scrollEl.clientHeight) {
              isRestoringPositionRef.current = true;
              const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
              const top =
                target.scrollRatio > 0.01
                  ? target.scrollRatio * maxScroll
                  : ((target.page - 1) / Math.max(totalPages - 1, 1)) * maxScroll;
              scrollEl.scrollTo({ top, behavior: "auto" });
              target.restored = true;
              setTimeout(() => {
                isRestoringPositionRef.current = false;
              }, 300);
            }
          }
        } catch { }
      };

      const extractBookOutline = () => {
        try {
          const extractedToc: TocItem[] = [];

          const masterToc = iframeDoc.getElementById("master-toc");
          if (masterToc) {
            const pagedParent = masterToc.closest(".pagedjs_page");
            let pageNum = 1;
            if (pagedParent && pagedParent.parentElement) {
              const pIndex = Array.from(pagedParent.parentElement.children).indexOf(pagedParent);
              if (pIndex >= 0) pageNum = pIndex + 1;
            }
            extractedToc.push({
              id: "master-toc",
              title: "মাস্টার সূচিপত্র",
              pageNumber: pageNum,
            });
            setMasterTocPage(pageNum);
          }

          const chapterEls = iframeDoc.querySelectorAll(".mg-chapter[data-running-header], [data-running-header]");
          chapterEls.forEach((el, idx) => {
            const headerTitle =
              el.getAttribute("data-running-header") || (el as HTMLElement).innerText?.split("\n")[0]?.trim();
            const id = el.id || `chapter-target-${idx + 1}`;
            if (!el.id) el.id = id;

            const pagedParent = el.closest(".pagedjs_page");
            let pageNum = idx + 2;
            if (pagedParent && pagedParent.parentElement) {
              const pIndex = Array.from(pagedParent.parentElement.children).indexOf(pagedParent);
              if (pIndex >= 0) pageNum = pIndex + 1;
            }

            if (headerTitle && !extractedToc.some((t) => t.title === headerTitle)) {
              extractedToc.push({
                id,
                title: headerTitle.trim(),
                pageNumber: pageNum,
              });
            }
          });

          if (extractedToc.length <= 1) {
            const headings = iframeDoc.querySelectorAll("h1, h2, h3, [data-chapter]");
            headings.forEach((h, idx) => {
              const headingTitle = (h as HTMLElement).innerText?.trim();
              if (headingTitle && !extractedToc.some((t) => t.title === headingTitle)) {
                const id = h.id || `heading-target-${idx + 1}`;
                if (!h.id) h.id = id;
                const pagedParent = h.closest(".pagedjs_page");
                let pageNum = idx + 1;
                if (pagedParent && pagedParent.parentElement) {
                  const pIndex = Array.from(pagedParent.parentElement.children).indexOf(pagedParent);
                  if (pIndex >= 0) pageNum = pIndex + 1;
                }
                extractedToc.push({
                  id,
                  title: headingTitle,
                  pageNumber: pageNum,
                });
              }
            });
          }

          if (extractedToc.length > 0) {
            setOutline(extractedToc);
          }
          return extractedToc;
        } catch {
          return [] as TocItem[];
        }
      };

      // Inject base CSS helper (also re-invoked after Paged.js Polisher settles)
      const ensureBaseIframeCss = () => {
        try {
          if (iframeDoc.head && !iframeDoc.querySelector('meta[name="viewport"]')) {
            const vp = iframeDoc.createElement("meta");
            vp.name = "viewport";
            vp.content = "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no";
            iframeDoc.head.appendChild(vp);
          }

          const baseStyleId = "porasuna-reader-base-css";
          let style = iframeDoc.getElementById(baseStyleId) as HTMLStyleElement | null;
          if (!style && iframeDoc.head) {
            style = iframeDoc.createElement("style");
            style.id = baseStyleId;
            iframeDoc.head.appendChild(style);
          }
          if (!style) return;
          style.textContent = `
            html {
              padding: 0 !important;
              overflow-x: auto !important;
              overflow-y: auto !important;
              overscroll-behavior: contain !important;
              -webkit-overflow-scrolling: touch !important;
              touch-action: pan-x pan-y !important;
            }
            body {
              overflow: visible !important;
            }
            html, body {
              margin: 0 !important;
              background-color: transparent !important;
              box-sizing: border-box !important;
              ${isDrmActive ? `
              user-select: none !important;
              -webkit-user-select: none !important;
              -webkit-touch-callout: none !important;
              -webkit-user-drag: none !important;
              ` : ""}
            }
            ${isDrmActive ? `
            img, picture, canvas, video, svg {
              -webkit-touch-callout: none !important;
              -webkit-user-drag: none !important;
            }
            ` : ""}
            html.drm-iframe-locked,
            html.drm-iframe-locked body {
              visibility: hidden !important;
              opacity: 0 !important;
              filter: blur(80px) !important;
            }
            .pagedjs_pages {
              margin: 0 auto !important;
              padding-top: 0 !important;
              padding-bottom: 0 !important;
              display: flex !important;
              flex-direction: column !important;
              align-items: center !important;
              justify-content: flex-start !important;
            }
            .pagedjs_page {
              background-color: #ffffff !important;
              border-radius: 6px !important;
              box-shadow: 0 8px 30px rgba(0, 0, 0, 0.28) !important;
              margin-bottom: 24px !important;
              margin-left: auto !important;
              margin-right: auto !important;
            }
            .pagedjs_first_page {
              margin-top: 0 !important;
            }
            #MJX-SVG-global-cache {
              position: absolute !important;
              width: 0 !important;
              height: 0 !important;
              overflow: hidden !important;
              visibility: hidden !important;
              pointer-events: none !important;
              display: block !important;
            }
            ::-webkit-scrollbar {
              width: 8px;
              height: 8px;
            }
            ::-webkit-scrollbar-track {
              background: rgba(15, 23, 42, 0.6);
            }
            ::-webkit-scrollbar-thumb {
              background: rgba(100, 116, 139, 0.5);
              border-radius: 4px;
            }
            ::-webkit-scrollbar-thumb:hover {
              background: rgba(148, 163, 184, 0.8);
            }
          `;
        } catch (styleErr) {
          console.warn("Could not inject custom CSS into iframe:", styleErr);
        }
      };

      // Function to apply fit scaling & extract page thumbnails snippets once Paged.js settles
      let pagedRenderedSettled = false;
      const applyFitWhenReady = () => {
        try {
          const pagedPagesContainer = iframeDoc.querySelector(".pagedjs_pages") as HTMLElement;
          const renderedPages = iframeDoc.querySelectorAll(".pagedjs_page");

          if (renderedPages.length > 0 && pagedPagesContainer) {
            setTotalPages(renderedPages.length);

            const snippets = Array.from(renderedPages).map((p, idx) => {
              const heading = (
                p.querySelector("h1, h2, h3, .mg-ch-title, [data-running-header]") as HTMLElement | null
              )?.innerText?.trim();
              const text =
                heading ||
                (p as HTMLElement).innerText?.replace(/\s+/g, " ").trim() ||
                "";
              return text.slice(0, 64) || `পৃষ্ঠা ${idx + 1}`;
            });
            setPageSnippets(snippets);

            const st = liveStateRef.current;
            if (!pagedRenderedSettled) {
              pagedRenderedSettled = true;
              ensureBaseIframeCss();
              applyIframeTheme(st.theme);
              applyIframeTypography();
              extractBookOutline();
            }
            syncHtmlPageVisibility(st.currentPage, st.layoutMode, st.isDesktopViewport, st.isReflowMode);

            const containerWidth = containerRef.current?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 800);
            const isMobile = containerWidth < 768;
            const docW = getDocumentContentWidth();
            const isTwoPage = !st.isReflowMode && st.layoutMode === "spread" && containerWidth >= 768;
            const effectiveDocW = isTwoPage ? docW * 2 + 28 : docW;
            const useFit = isFitWidthRef.current;
            const margin = isMobile ? 8 : isTwoPage ? 64 : (useFit ? 36 : 0);

            if (!st.isReflowMode && (isMobile || useFit || isTwoPage)) {
              const availW = containerWidth - margin;
              const fitScale = Math.min(2.0, Math.max(0.25, parseFloat((availW / effectiveDocW).toFixed(2))));
              setScale(fitScale);
              applyIframeZoom(fitScale);
            } else {
              applyIframeZoom(st.scale);
            }
            attemptRestoreInitialPosition(false);
            return true;
          }
          return false;
        } catch {
          return false;
        }
      };

      if (!applyFitWhenReady()) {
        iframeDoc.addEventListener(
          "pagedjs:rendered",
          () => {
            pagedRenderedSettled = false;
            applyFitWhenReady();
          },
          { once: true }
        );

        [250, 750, 1600, 3200].forEach((delay) => setTimeout(applyFitWhenReady, delay));

        // Safety-only fallback: if a document sets PagedConfig = { auto: false } WITHOUT its own PagedPolyfill.preview() trigger
        // Never race with documents that call PagedPolyfill.preview() after MathJax/fonts settle.
        try {
          const win = iframe.contentWindow as any;
          const docCallsPreview = Boolean(rawHtmlRef.current?.includes("PagedPolyfill.preview"));
          if (!docCallsPreview && win?.PagedPolyfill && typeof win.PagedPolyfill.preview === "function") {
            setTimeout(() => {
              try {
                const alreadyStarted = Boolean(
                  iframeDoc.querySelector(".pagedjs_pages, template[data-ref='pagedjs-content']") ||
                  win.__porasunaPagedFallbackDone
                );
                if (!alreadyStarted && typeof win.PagedPolyfill?.preview === "function") {
                  win.__porasunaPagedFallbackDone = true;
                  win.PagedPolyfill.preview();
                }
              } catch {}
            }, 3500);
          }
        } catch {}

        try {
          const observer = new MutationObserver(() => {
            if (iframeDoc.querySelectorAll(".pagedjs_page").length > 0 && applyFitWhenReady()) {
              observer.disconnect();
            }
          });
          observer.observe(iframeDoc.body, { childList: true, subtree: true });
        } catch { }
      }

      // Inject mobile viewport meta & reader base CSS inside iframe head.
      // CRITICAL: Never inject `@media print { ... display: none }` inside iframe head because
      // Paged.js Polisher unwraps `@media print` blocks into active screen styles!
      // Anti-print blocking is enforced safely at parent `globals.css` + `beforeprint` hook.
      ensureBaseIframeCss();
      applyIframeTheme(liveStateRef.current.theme);
      applyIframeTypography();

      // 0.5. Wait for Fonts + MathJax + Paged.js to completely settle, then prune sample pages & reveal reader
      const sampleAllowedSet = isSample ? parseSamplePagesSpec(samplePagesSpec) : null;
      if (sampleAllowedSet && sampleAllowedSet.size > 0) {
        const filterStyleId = "porasuna-sample-page-filter";
        if (!iframeDoc.getElementById(filterStyleId)) {
          const nthSelectors = Array.from(sampleAllowedSet)
            .map((p) => `.pagedjs_pages > .pagedjs_page:nth-child(${p})`)
            .join(",\n");
          const filterStyle = iframeDoc.createElement("style");
          filterStyle.id = filterStyleId;
          filterStyle.textContent = `
            .pagedjs_pages > .pagedjs_page { display: none !important; }
            ${nthSelectors} { display: flex !important; }
          `;
          iframeDoc.head.appendChild(filterStyle);
        }
      }

      let finalized = false;
      const preserveMathJaxCache = () => {
        try {
          const cache = iframeDoc.getElementById("MJX-SVG-global-cache");
          if (cache && iframeDoc.body && cache.parentElement !== iframeDoc.body) {
            iframeDoc.body.insertBefore(cache, iframeDoc.body.firstChild);
          }
          if (cache) {
            (cache as HTMLElement).style.cssText =
              "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;display:block;";
          }
        } catch {}
      };

      const finalizeDocumentReady = () => {
        if (finalized) return;
        finalized = true;
        preserveMathJaxCache();

        if (sampleAllowedSet && sampleAllowedSet.size > 0) {
          const pages = Array.from(iframeDoc.querySelectorAll(".pagedjs_page"));
          if (pages.length > 0) {
            pages.forEach((el, idx) => {
              if (!sampleAllowedSet.has(idx + 1)) {
                el.remove();
              }
            });
            iframeDoc.getElementById("porasuna-sample-page-filter")?.remove();
          } else {
            const sheets = Array.from(iframeDoc.querySelectorAll(".sheet-container, .mg-page"));
            if (sheets.length > 1) {
              sheets.forEach((el, idx) => {
                if (!sampleAllowedSet.has(idx + 1)) {
                  el.remove();
                }
              });
              setTotalPages(iframeDoc.querySelectorAll(".sheet-container, .mg-page").length || 1);
            }
          }
        }

        preserveMathJaxCache();
        pagedRenderedSettled = false;
        applyFitWhenReady();
        ensureBaseIframeCss();
        applyIframeTheme(liveStateRef.current.theme);
        applyIframeTypography();

        requestAnimationFrame(() => {
          preserveMathJaxCache();
          setLoadingDoc(false);
        });
      };

      if (iframeDoc.documentElement.dataset.porasunaReady === "true") {
        finalizeDocumentReady();
      } else {
        iframeDoc.addEventListener("porasuna:document-ready", finalizeDocumentReady, { once: true });
        // Generous safety timeout (60s) only if a third-party script fails offline
        setTimeout(finalizeDocumentReady, 60000);
      }

      // 1. Attach unified synchronous DRM guards (focus/blur, keys, 3-finger touch, copy/print) inside iframe
      const iframeWin = iframe.contentWindow;
      iframeDrmCleanupRef.current?.();
      iframeDrmCleanupRef.current = attachToIframeDocument(iframeDoc, iframeWin);

      // 1.5. Touch Gestures inside iframe: 60fps GPU Pinch-to-Zoom, Double-Tap Zoom, Swipe Page-Flip & Single-Tap HUD
      let iframeTouchDist: number | null = null;
      let iframeStartScale = scale;
      let iframePendingScale = scale;
      let iframePendingRatio = 1;
      let iframePendingTx = 0;
      let iframePendingTy = 0;
      let iframeStartMidX = 0;
      let iframeStartMidY = 0;
      let iframeLastMidX = 0;
      let iframeLastMidY = 0;
      let iframeStartScrollLeft = 0;
      let iframeStartScrollTop = 0;
      let iframePinchActive = false;
      let iframeWasPinching = false;
      let iframePinchRaf: number | null = null;
      let iframePrevParentOverflow = "";
      let iframeLastTap = 0;
      let iframeSwipeStart: { x: number; y: number; time: number } | null = null;

      const clearIframePinchTransform = () => {
        if (iframePinchRaf !== null) {
          cancelAnimationFrame(iframePinchRaf);
          iframePinchRaf = null;
        }
        iframe.style.transform = "";
        iframe.style.transformOrigin = "";
        iframe.style.willChange = "";
        if (iframe.parentElement) {
          iframe.parentElement.style.overflow = iframePrevParentOverflow;
        }
      };

      const commitIframePinch = () => {
        if (!iframePinchActive) return;
        iframePinchActive = false;
        iframeTouchDist = null;
        const ratio = iframeStartScale > 0 ? iframePendingScale / iframeStartScale : 1;
        const finalScale = Math.max(0.25, Math.min(2.5, parseFloat(iframePendingScale.toFixed(2))));

        clearIframePinchTransform();

        // Single layout commit + synchronous focal-point scroll restore (zero reflow during gesture)
        applyIframeZoomRef.current(finalScale);
        try {
          const scrollEl = (iframeDoc.scrollingElement || iframeDoc.documentElement || iframeDoc.body) as HTMLElement | null;
          if (scrollEl) {
            const prevBehavior = scrollEl.style.scrollBehavior;
            scrollEl.style.scrollBehavior = "auto";
            scrollEl.scrollLeft = Math.max(0, (iframeStartScrollLeft + iframeStartMidX) * ratio - iframeLastMidX);
            scrollEl.scrollTop = Math.max(0, (iframeStartScrollTop + iframeStartMidY) * ratio - iframeLastMidY);
            scrollEl.style.scrollBehavior = prevBehavior;
          }
        } catch {}
        applyManualHtmlScale(finalScale);
      };

      iframeDoc.addEventListener("touchstart", (e: TouchEvent) => {
        if (e.touches.length >= 3) {
          if (iframePinchActive) commitIframePinch();
          iframeTouchDist = null;
          iframeSwipeStart = null;
          iframeWasPinching = true;
          return;
        } else if (e.touches.length === 2) {
          if (hudTapTimerRef.current) {
            clearTimeout(hudTapTimerRef.current);
            hudTapTimerRef.current = null;
          }
          iframeSwipeStart = null;
          if (liveStateRef.current.isReflowMode) return;

          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
          if (dist < 10) return;

          const scrollEl = iframeDoc.scrollingElement || iframeDoc.documentElement || iframeDoc.body;
          iframeTouchDist = dist;
          iframeStartScale = liveStateRef.current.scale;
          iframePendingScale = iframeStartScale;
          iframePendingRatio = 1;
          iframePendingTx = 0;
          iframePendingTy = 0;
          iframeStartMidX = (t0.clientX + t1.clientX) / 2;
          iframeStartMidY = (t0.clientY + t1.clientY) / 2;
          iframeLastMidX = iframeStartMidX;
          iframeLastMidY = iframeStartMidY;
          iframeStartScrollLeft = scrollEl ? scrollEl.scrollLeft : 0;
          iframeStartScrollTop = scrollEl ? scrollEl.scrollTop : 0;
          iframePinchActive = true;
          iframeWasPinching = true;

          if (iframe.parentElement) {
            iframePrevParentOverflow = iframe.parentElement.style.overflow;
            iframe.parentElement.style.overflow = "hidden";
          }
          iframe.style.transformOrigin = "0 0";
          iframe.style.willChange = "transform";
        } else if (e.touches.length === 1) {
          iframeWasPinching = false;
          if (hudTapTimerRef.current) {
            clearTimeout(hudTapTimerRef.current);
            hudTapTimerRef.current = null;
          }
          const t = e.touches[0];
          const now = Date.now();
          iframeSwipeStart = { x: t.clientX, y: t.clientY, time: now };

          if (!liveStateRef.current.isReflowMode && now - iframeLastTap < 320) {
            iframeSwipeStart = null;
            const availW = (containerRef.current?.clientWidth || window.innerWidth) - 16;
            const docW = getDocumentContentWidth();
            const fitScale = Math.min(1.0, Math.max(0.25, parseFloat((availW / docW).toFixed(2))));
            applyManualHtmlScale((current) => (current <= fitScale + 0.05 ? 1.45 : fitScale));
            iframeLastTap = 0;
            return;
          }
          iframeLastTap = now;
        }
      }, { passive: true });

      iframeDoc.addEventListener("touchmove", (e: TouchEvent) => {
        if (e.touches.length === 2 && iframePinchActive && iframeTouchDist !== null && !liveStateRef.current.isReflowMode) {
          if (e.cancelable) e.preventDefault();
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
          const factor = dist / iframeTouchDist;
          const clampedScale = Math.max(0.25, Math.min(2.5, iframeStartScale * factor));
          const visualRatio = iframeStartScale > 0 ? clampedScale / iframeStartScale : 1;

          iframePendingScale = clampedScale;
          iframePendingRatio = visualRatio;
          iframeLastMidX = (t0.clientX + t1.clientX) / 2;
          iframeLastMidY = (t0.clientY + t1.clientY) / 2;

          iframePendingTx = (iframeLastMidX - iframeStartMidX) - iframeStartMidX * (visualRatio - 1);
          iframePendingTy = (iframeLastMidY - iframeStartMidY) - iframeStartMidY * (visualRatio - 1);

          if (iframePinchRaf === null) {
            iframePinchRaf = requestAnimationFrame(() => {
              iframePinchRaf = null;
              if (!iframePinchActive) return;
              iframe.style.transform = `translate3d(${iframePendingTx}px, ${iframePendingTy}px, 0) scale(${iframePendingRatio})`;
            });
          }
        }
      }, { passive: false });

      iframeDoc.addEventListener("touchend", (e: TouchEvent) => {
        if (iframePinchActive && e.touches.length < 2) {
          commitIframePinch();
          lastTouchEndTimeRef.current = Date.now();
          return;
        }
        if (iframeWasPinching) {
          if (e.touches.length === 0) iframeWasPinching = false;
          iframeSwipeStart = null;
          lastTouchEndTimeRef.current = Date.now();
          return;
        }

        const start = iframeSwipeStart;
        iframeSwipeStart = null;
        if (!start || e.changedTouches.length !== 1) return;

        lastTouchEndTimeRef.current = Date.now();
        const endTouch = e.changedTouches[0];
        const dx = endTouch.clientX - start.x;
        const dy = endTouch.clientY - start.y;
        const dt = Date.now() - start.time;
        const st = liveStateRef.current;

        // Horizontal Swipe to flip page in Flip / Spread modes
        if (
          !st.isReflowMode &&
          (st.layoutMode === "flip" || st.layoutMode === "spread") &&
          dt < 650 &&
          Math.abs(dx) > 48 &&
          Math.abs(dx) > Math.abs(dy) * 1.25
        ) {
          if (dx < 0) stepPageRef.current(1);
          else stepPageRef.current(-1);
          return;
        }

        // Single clean tap toggles Immersive HUD
        if (Math.hypot(dx, dy) < 10 && dt < 280) {
          const targetEl = e.target as HTMLElement | null;
          if (targetEl?.closest('a, button, input, select, textarea, summary, details, [role="button"]')) return;
          hudTapTimerRef.current = setTimeout(() => {
            setIsHudVisible((prev) => !prev);
          }, 280);
        }
      }, { passive: true });

      iframeDoc.addEventListener("touchcancel", () => {
        if (iframePinchActive) {
          iframePinchActive = false;
          iframeTouchDist = null;
          clearIframePinchTransform();
        }
        iframeWasPinching = false;
        iframeSwipeStart = null;
      }, { passive: true });

      // 2. Intercept internal anchor clicks & handle Desktop Click HUD toggle
      iframeDoc.addEventListener("click", (e) => {
        const a = (e.target as HTMLElement).closest("a");
        if (a) {
          const href = a.getAttribute("href");
          if (href && href.startsWith("#")) {
            e.preventDefault();
            e.stopPropagation();
            const targetId = href.slice(1);
            const targetEl =
              iframeDoc.getElementById(targetId) ||
              iframeDoc.querySelector(`[name="${targetId}"]`) ||
              iframeDoc.querySelector(`[data-chapter-toc="${targetId}"]`);
            if (targetEl) {
              const pagedParent = targetEl.closest(".pagedjs_page");
              const st = liveStateRef.current;
              if (pagedParent && pagedParent.parentElement && !st.isReflowMode && st.layoutMode !== "vertical") {
                const pIndex = Array.from(pagedParent.parentElement.children).indexOf(pagedParent);
                if (pIndex >= 0) {
                  setCurrentPage(pIndex + 1);
                  syncHtmlPageVisibility(pIndex + 1, st.layoutMode, st.isDesktopViewport, st.isReflowMode);
                  return;
                }
              }
              targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          } else if (href && (href.startsWith("http://") || href.startsWith("https://"))) {
            a.setAttribute("target", "_blank");
            a.setAttribute("rel", "noopener noreferrer");
          }
          return;
        }

        // Desktop click on non-interactive surface toggles HUD
        if (Date.now() - lastTouchEndTimeRef.current < 500) return;
        const interactive = (e.target as HTMLElement | null)?.closest('a, button, input, select, textarea, summary, [role="button"]');
        if (interactive) return;
        if (iframeWin?.getSelection()?.toString()) return;
        setIsHudVisible((prev) => !prev);
      });

      // 3. Extract Table of Contents items (also re-run after Paged.js layout settles)
      const extractedToc = extractBookOutline();

      // 4. Function to calculate active page and progress
      const updateReadingProgress = (allowPageSync = true) => {
        try {
          const st = liveStateRef.current;
          // In Flip/Spread non-Reflow modes, page tracking is controlled explicitly via navigation
          if (!st.isReflowMode && st.layoutMode !== "vertical") return;

          const scrollEl = iframeDoc.scrollingElement || iframeDoc.documentElement || iframeDoc.body;
          if (!scrollEl) return;

          const pagedPages = iframeDoc.querySelectorAll(".pagedjs_page");
          const total = pagedPages.length > 0 ? pagedPages.length : Math.max(1, extractedToc.length);
          setTotalPages(total);

          // Avoid overwriting restored page back to page 1 while layout/resume scroll is still settling
          if (!allowPageSync || isRestoringPositionRef.current) return;
          if (pendingResumeRef.current && !pendingResumeRef.current.restored) return;

          const { scrollTop, scrollHeight, clientHeight } = scrollEl;
          const maxScroll = scrollHeight - clientHeight;

          if (pagedPages.length > 0) {
            const pagedContainer = iframeDoc.querySelector(".pagedjs_pages") as HTMLElement | null;
            const cssZoom = parseFloat((pagedContainer?.style as any)?.zoom || "1") || 1;
            const firstPage = pagedPages[0] as HTMLElement;
            const rectW = firstPage.getBoundingClientRect().width;
            const offW = firstPage.offsetWidth;
            const coordMult =
              offW > 0 && Math.abs(cssZoom - 1) > 0.02
                ? Math.abs(rectW / offW - cssZoom) < 0.15
                  ? 1
                  : cssZoom
                : 1;

            let activeIdx = 0;
            let bestOverlap = -1;
            pagedPages.forEach((p, idx) => {
              const rect = (p as HTMLElement).getBoundingClientRect();
              const vTop = rect.top * coordMult;
              const vBottom = rect.bottom * coordMult;
              const overlap = Math.max(0, Math.min(vBottom, clientHeight) - Math.max(vTop, 48));
              if (overlap > bestOverlap) {
                bestOverlap = overlap;
                activeIdx = idx;
              }
            });
            const ratio = maxScroll > 0 ? scrollTop / maxScroll : 0;
            setCurrentPage(activeIdx + 1, total, ratio);
          } else if (maxScroll > 0) {
            const ratio = scrollTop / maxScroll;
            const computedPage = Math.min(total, Math.max(1, Math.ceil(ratio * total)));
            setCurrentPage(computedPage, total, ratio);
          }
        } catch { }
      };

      const handleScrollProgress = () => updateReadingProgress(true);

      // Listen for scroll on iframe
      const scrollWindow = iframeDoc.defaultView || iframe.contentWindow;
      scrollWindow?.addEventListener("scroll", handleScrollProgress, { passive: true });

      // Attempt initial restore & settle total page count without resetting saved page to 1
      attemptRestoreInitialPosition(false);
      setTimeout(() => { attemptRestoreInitialPosition(false); updateReadingProgress(false); }, 800);
      setTimeout(() => { attemptRestoreInitialPosition(true); updateReadingProgress(false); }, 2000);
      setTimeout(() => { attemptRestoreInitialPosition(true); updateReadingProgress(false); }, 4000);
    } catch (e) {
      console.warn("Iframe post-load initialization:", e);
    }
  }, [applyIframeZoom, applyIframeTheme, applyIframeTypography, syncHtmlPageVisibility, attachToIframeDocument, applyManualHtmlScale, getDocumentContentWidth, isDrmActive, isFitWidth, scale, setCurrentPage, setTotalPages, theme, totalPages]);

  // Fullscreen toggle handler
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => { });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => { });
      setIsFullscreen(false);
    }
  };

  // Zoom handlers
  const handleZoomIn = () => applyManualHtmlScale((s) => s + 0.1);
  const handleZoomOut = () => applyManualHtmlScale((s) => Math.max(0.3, s - 0.1));
  const handleResetZoom = () => applyManualHtmlScale(1.0);

  // Download allowed e-book copy
  const handleDownloadBook = useCallback(async () => {
    if (!streamUrlRef.current || !canDownload || downloading) return;
    setDownloading(true);
    showToast("ডাউনলোড শুরু হচ্ছে...");
    try {
      await downloadProtectedEbook(streamUrlRef.current, title, "html");
      showToast("ডাউনলোড সম্পন্ন হয়েছে ✓");
    } catch (err: any) {
      showToast(err?.message || "ফাইল ডাউনলোড করা যায়নি।", true);
    } finally {
      setDownloading(false);
    }
  }, [canDownload, downloading, title, showToast]);

  // Overall brightness filter
  const brightnessFilter = brightness !== 100
    ? `brightness(${brightness}%) contrast(${100 + Math.round((brightness - 100) * 0.4)}%)`
    : "none";

  // Canvas container background matching CanvasReader
  const canvasContainerBg = {
    dark: "bg-slate-950",
    light: "bg-slate-900/90",
    sepia: "bg-[#2A241E]",
    ash: "bg-[#DCE1E8]",
    sage: "bg-[#D2E1D7]",
  }[theme];

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => {
        if (isDrmActive) e.preventDefault();
      }}
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden ${isDrmActive ? "select-none" : ""} bg-slate-950 text-slate-100`}
      style={isDrmActive ? { userSelect: "none", WebkitUserSelect: "none" } : undefined}
    >
      {/* 1. Immersive Auto-Hiding Mobile-First Top Header Toolbar */}
      <ReaderHeaderBar
        title={title}
        formatLabel="HTML"
        isSample={isSample}
        isAdminPreview={isAdminPreview}
        isHudVisible={isHudVisible}
        currentPage={currentPage}
        totalPages={totalPages}
        onClose={onClose}
        onBuyNow={onBuyNow}
        onOpenToc={() => setIsTocOpen(true)}
        onJumpMasterToc={() => navigateToSection("master-toc")}
        isSearchActive={Boolean(searchQuery.trim())}
        onOpenSearch={() => setIsSearchOpen(true)}
        bookmarksCount={bookmarks.length}
        notesCount={studyNotes.length}
        onOpenNotesHub={() => setIsNotesOpen(true)}
        isAiOpen={isAiOpen}
        onToggleAi={toggleAiDrawer}
        isTtsOpen={isTtsOpen}
        onToggleTts={() => setIsTtsOpen((v) => !v)}
        isPenActive={isPenActive}
        onTogglePen={() => setIsPenActive((v) => !v)}
        isSavedOffline={isSavedOffline}
        savingOffline={savingOffline}
        isOfflinePlayback={isOfflinePlayback}
        onToggleOfflineSave={isSample ? undefined : handleToggleOfflineSave}
        streakDays={studyStats.streak_days}
        estimatedRemainingMinutes={estRemainingMinutes}
        canDownload={canDownload}
        downloading={downloading}
        onDownload={handleDownloadBook}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        onOpenMobileSettings={() => setIsMobileSettingsOpen(true)}
        hasActiveMobileBadges={isReflowMode || warmth > 0 || isSavedOffline || isPenActive}
        readingPercentage={readingPercentage}
      />

      {/* 2. Main Document Viewport */}
      <main
        data-drm-protected={isDrmActive ? "true" : "false"}
        className={`reader-secure-content flex-1 w-full h-full overflow-y-auto overflow-x-auto touch-pan-x touch-pan-y relative ${canvasContainerBg} flex flex-col items-center justify-start`}
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        <ReaderWatermarkOverlay
          watermarkText={watermarkText}
          readerIdentity={readerIdentity}
          forensicMeta={forensicMeta}
          isOffline={isOfflinePlayback}
          theme={theme}
          mode={activeWatermarkMode}
          userEmail={userEmail}
          userPhone={userPhone}
          ebookId={ebookId}
        />

        {/* Floating Edge Flip Arrows in Flip / Spread modes (Desktop) */}
        {!isReflowMode && (layoutMode === "flip" || layoutMode === "spread") && !loadingDoc && !errorMessage && htmlContent && (
          <>
            <button
              onClick={() => stepPage(-1)}
              disabled={currentPage <= 1}
              title="পূর্ববর্তী পৃষ্ঠা (Left Arrow)"
              className="hidden md:flex fixed left-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-slate-900/65 hover:bg-slate-900/95 border border-slate-700/70 text-slate-200 disabled:opacity-20 transition shadow-xl backdrop-blur-sm"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={() => stepPage(1)}
              disabled={currentPage >= totalPages}
              title="পরবর্তী পৃষ্ঠা (Right Arrow)"
              className="hidden md:flex fixed right-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-slate-900/65 hover:bg-slate-900/95 border border-slate-700/70 text-slate-200 disabled:opacity-20 transition shadow-xl backdrop-blur-sm"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Loading Overlay */}
        {loadingDoc && (
          <ReaderLoadingOverlay
            loadingMessage={loadingMessage}
            detailMessage={loadingDetail}
            progress={loadingProgress}
            isOffline={isOfflineLoad}
            isFirstTimeLoad={isFirstTimeLoad}
            subtitle="বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।"
            overlayMode="absolute"
            stages={[
              {
                label: "লাইসেন্স",
                done: loadingProgress >= 20,
                active: loadingProgress < 20,
              },
              {
                label: isOfflineLoad ? "অফলাইন রিড" : "ডাউনলোড ও ডিক্রিপ্ট",
                done: loadingProgress >= 62,
                active: loadingProgress >= 20 && loadingProgress < 62,
              },
              {
                label: "ফন্ট ও পেজ বিল্ড",
                done: loadingProgress >= 98,
                active: loadingProgress >= 62 && loadingProgress < 98,
              },
            ]}
            onRetry={() => setReloadNonce((n) => n + 1)}
            onCancel={onClose}
          />
        )}

        {/* Reflow / Layout Building Overlay */}
        {!loadingDoc && reflowOverlay && (
          <ReaderLoadingOverlay
            loadingMessage={reflowOverlay.message}
            detailMessage={reflowOverlay.detail}
            progress={reflowOverlay.progress}
            isFirstTimeLoad={false}
            variant={reflowOverlay.variant}
            overlayMode="absolute"
          />
        )}

        {/* Non-blocking UX Toast */}
        {toast && (
          <div
            role="status"
            className={`fixed top-16 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full text-xs font-semibold shadow-2xl border backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-150 ${
              toast.isError
                ? "bg-rose-950/95 border-rose-500/60 text-rose-100"
                : "bg-slate-900/95 border-emerald-500/50 text-emerald-200"
            }`}
          >
            {toast.message}
          </div>
        )}

        {errorMessage ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto z-10">
            <AlertCircle className="w-12 h-12 text-rose-500 mb-3" />
            <h3 className="text-base font-bold text-white mb-1">ই-বুকটি লোড করা সম্ভব হয়নি</h3>
            <p className="text-xs text-slate-400 leading-relaxed mb-6">{errorMessage}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                size="sm"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                আবার চেষ্টা করুন
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={`/login?redirect=${encodeURIComponent(`/reader/${ebookId}`)}`}>লগইন করুন</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/library">লাইব্রেরিতে ফিরে যান</Link>
              </Button>
            </div>
          </div>
        ) : htmlContent ? (
          <div
            className="w-full h-full flex flex-col items-center justify-start overflow-y-auto overflow-x-auto transition-[filter] duration-200"
            style={{ filter: brightnessFilter, WebkitOverflowScrolling: "touch" }}
          >
            <iframe
              ref={iframeRef}
              srcDoc={htmlContent}
              title={title}
              onLoad={handleIframeLoad}
              className="w-full h-full border-0 select-none bg-transparent block"
              style={{ width: "100%", height: "100%" }}
            />
          </div>
        ) : null}
      </main>

      {/* Warm Eye-Care Blue Light Filter & Immersive Floating Restore Pill */}
      <ReaderEyeCareOverlay
        warmth={warmth}
        isHudVisible={isHudVisible}
        onShowHud={() => setIsHudVisible(true)}
      />

      {/* 3. Shared Bottom Scrubber Bar & Navigation Footer */}
      <ReaderFooterBar
        currentPage={currentPage}
        totalPages={totalPages}
        readingPercentage={readingPercentage}
        isSyncing={isSyncing}
        loadingDoc={loadingDoc}
        isFullscreen={isFullscreen}
        isHudVisible={isHudVisible}
        layoutMode={isReflowMode ? "vertical" : layoutMode}
        watermarkText={watermarkText}
        pageSnippets={pageSnippets}
        onNavigatePage={navigateToPage}
        onStepPage={stepPage}
        onOpenThumbnails={() => setIsThumbnailsOpen(true)}
        onJumpToToc={() => navigateToSection("master-toc")}
        onToggleFullscreen={toggleFullscreen}
        isHtml={true}
        theme={theme}
        onCycleTheme={cycleTheme}
        isReflowMode={isReflowMode}
        onToggleReflowMode={toggleReflowMode}
        isTtsOpen={isTtsOpen}
        onToggleTts={() => setIsTtsOpen((v) => !v)}
        isReadingMode={isReadingMode}
        isReadingPlaying={isReadingPlaying}
        onToggleReadingMode={() => {
          setIsReadingMode((prev) => {
            const next = !prev;
            if (next) setIsReadingPlaying(true);
            return next;
          });
        }}
        onOpenSettings={() => setIsMobileSettingsOpen(true)}
        leftControls={
          <>
            <ReaderLayoutToggle
              layoutMode={layoutMode}
              onChangeLayoutMode={(mode) => updateLayoutMode(mode, mode !== "vertical" && isReflowMode)}
            />
            <HtmlTypographyPopover
              isReflowMode={isReflowMode}
              onToggleReflowMode={toggleReflowMode}
              fontSize={fontSize}
              onChangeFontSize={updateFontSize}
              lineHeight={lineHeight}
              onChangeLineHeight={updateLineHeight}
              fontFamily={fontFamily}
              onChangeFontFamily={updateFontFamily}
              pageMargin={pageMargin}
              onChangePageMargin={updatePageMargin}
              onReset={resetTypography}
              placement="bottom"
            />
          </>
        }
        rightControls={
          <>
            <Button
              variant={isFitWidth ? "default" : "outline"}
              size="sm"
              onClick={() => toggleFitWidth(isReflowMode)}
              className={`text-xs h-8 px-2 rounded-lg transition font-medium flex items-center gap-1 ${isFitWidth && !isReflowMode
                ? "bg-emerald-600 hover:bg-emerald-700 text-white border-transparent"
                : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800"
                }`}
              title={isFitWidth ? "জুম রিসেট" : "স্ক্রিন অনুযায়ী ফিট"}
            >
              {isFitWidth ? <Shrink className="w-3.5 h-3.5" /> : <Expand className="w-3.5 h-3.5" />}
              <span className="hidden xl:inline">স্ক্রিন ফিট</span>
            </Button>

            <Button
              variant={isReadingMode ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setIsReadingMode((prev) => {
                  const next = !prev;
                  if (next) setIsReadingPlaying(true);
                  return next;
                });
              }}
              className={`text-xs h-8 px-2 rounded-lg transition font-medium flex items-center gap-1 ${isReadingMode
                ? "bg-indigo-600 hover:bg-indigo-700 text-white border-transparent"
                : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800"
                }`}
              title={isReadingMode ? "অটো-স্ক্রোল বন্ধ করুন" : "অটো-স্ক্রোল চালু করুন"}
            >
              {isReadingMode && isReadingPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              <span className="hidden xl:inline">অটো-স্ক্রোল</span>
            </Button>

            <div className="flex items-center bg-slate-900 rounded-lg p-0.5 border border-slate-800">
              <button
                onClick={handleZoomOut}
                title="জুম কমান"
                disabled={scale <= 0.3 || isReflowMode}
                className="p-1.5 rounded-md text-slate-400 hover:text-white transition disabled:opacity-30"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleResetZoom}
                title="জুম রিসেট (১০০%)"
                disabled={isReflowMode}
                className="text-[11px] text-slate-300 hover:text-white px-1.5 font-mono disabled:opacity-40"
              >
                {isReflowMode ? "রিফ্লো" : `${Math.round(scale * 100)}%`}
              </button>
              <button
                onClick={handleZoomIn}
                title="জুম বাড়ান"
                disabled={scale >= 2.5 || isReflowMode}
                className="p-1.5 rounded-md text-slate-400 hover:text-white transition disabled:opacity-30"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="items-center bg-slate-900 rounded-lg p-0.5 border border-slate-800 hidden md:flex">
              <button
                onClick={() => updateTheme("dark")}
                title="স্মার্ট ডার্ক মোড"
                className={`p-1.5 rounded-md transition ${theme === "dark" ? "bg-slate-800 text-sky-400" : "text-slate-400 hover:text-slate-200"
                  }`}
              >
                <Moon className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => updateTheme("sepia")}
                title="সেপিয়া মোড"
                className={`p-1.5 rounded-md transition ${theme === "sepia" ? "bg-amber-900/40 text-amber-300" : "text-slate-400 hover:text-slate-200"
                  }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => updateTheme("ash")}
                title="অ্যাশ থিম (চোখের আরামদায়ক ধূসর)"
                className={`p-1.5 rounded-md transition flex items-center justify-center ${theme === "ash" ? "bg-slate-700 ring-1 ring-slate-300" : "hover:bg-slate-800"
                  }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-[#CBD5E1] border border-slate-400 block" />
              </button>
              <button
                onClick={() => updateTheme("sage")}
                title="আই-কেয়ার থিম (আলো-নিরোধক সবুজ)"
                className={`p-1.5 rounded-md transition flex items-center justify-center ${theme === "sage" ? "bg-emerald-950 ring-1 ring-emerald-400" : "hover:bg-slate-800"
                  }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-[#C7DFCE] border border-emerald-500 block" />
              </button>
              <button
                onClick={() => updateTheme("light")}
                title="লাইট মোড"
                className={`p-1.5 rounded-md transition ${theme === "light" ? "bg-slate-700 text-amber-300" : "text-slate-400 hover:text-slate-200"
                  }`}
              >
                <Sun className="w-3.5 h-3.5" />
              </button>
            </div>

            <ReaderEyeCarePopover
              theme={theme}
              brightness={brightness}
              onChangeBrightness={updateBrightness}
              warmth={warmth}
              onChangeWarmth={updateWarmth}
              isHtml={true}
              placement="bottom"
            />
          </>
        }
      />

      {/* Reading Mode Floating Speed Control Bar */}
      {isReadingMode && (
        <div
          className={`fixed ${isHudVisible ? "bottom-32 sm:bottom-24" : "bottom-5"
            } left-1/2 -translate-x-1/2 z-40 w-[92vw] max-w-md sm:w-auto flex items-center justify-between sm:justify-start gap-2 sm:gap-3 bg-slate-900/95 border border-indigo-500/40 backdrop-blur-md px-3 sm:px-4 py-2 rounded-2xl shadow-2xl text-slate-100 animate-in fade-in slide-in-from-bottom-3 duration-200 transition-all`}
        >
          {/* Play / Pause Toggle Button */}
          <button
            onClick={() => setIsReadingPlaying((p) => !p)}
            className={`p-2 rounded-xl transition flex items-center justify-center ${isReadingPlaying
              ? "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
              : "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 animate-pulse"
              }`}
            title={isReadingPlaying ? "অটো-স্ক্রোল বিরতি (Space)" : "অটো-স্ক্রোল চালু (Space)"}
          >
            {isReadingPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <div className="h-5 w-px bg-slate-800" />

          {/* Slower Button (Down to 0.1x Ultra Slow) */}
          <button
            onClick={() => updateReadingSpeed((s) => s - 0.1)}
            disabled={readingSpeed <= 0.1}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-300 hover:text-white transition"
            title="ধীরগতি (সর্বনিম্ন 0.1x)"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          {/* Speed Slider & Current Label */}
          <div className="flex flex-col items-center min-w-[130px] sm:min-w-[160px]">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <span className="text-indigo-400 font-mono">{readingSpeed.toFixed(1)}x</span>
              <span className="text-[11px] text-slate-400 font-normal">
                {readingSpeed <= 0.2
                  ? "অতি ধীর (শিশু)"
                  : readingSpeed <= 0.4
                    ? "খুব ধীর"
                    : readingSpeed <= 0.7
                      ? "শান্ত গতি"
                      : readingSpeed <= 1.1
                        ? "স্বাভাবিক"
                        : readingSpeed <= 1.6
                          ? "দ্রুত"
                          : "অতি দ্রুত"}
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={2.5}
              step={0.1}
              value={readingSpeed}
              onChange={(e) => updateReadingSpeed(parseFloat(e.target.value))}
              className="w-full h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500 mt-1"
              title="গতি সমন্বয় করুন (0.1x থেকে 2.5x)"
            />
          </div>

          {/* Faster Button (Up to 2.5x) */}
          <button
            onClick={() => updateReadingSpeed((s) => s + 0.1)}
            disabled={readingSpeed >= 2.5}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-300 hover:text-white transition"
            title="দ্রুতগতি (সর্বোচ্চ 2.5x)"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          <div className="h-5 w-px bg-slate-800" />

          {/* Quick Preset: Kids (0.2x) */}
          <button
            onClick={() => updateReadingSpeed(0.2)}
            className={`text-[10px] px-2 py-1 rounded-md transition font-medium hidden sm:inline-block ${readingSpeed === 0.2
              ? "bg-indigo-600 text-white"
              : "bg-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            title="শিশুদের জন্য অতি ধীর (0.2x) গতি সেট করুন"
          >
            শিশু মোড
          </button>

          {/* Exit Reading Mode */}
          <button
            onClick={() => setIsReadingMode(false)}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition"
            title="রিডিং মোড বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3.5. Shared Mobile & Tablet Settings Sheet (with HTML Reflow & Typography) */}
      <ReaderSettingsSheet
        isOpen={isMobileSettingsOpen}
        onClose={() => setIsMobileSettingsOpen(false)}
        formatLabel="HTML"
        scale={scale}
        isFitWidth={isFitWidth}
        minScale={0.3}
        maxScale={2.5}
        zoomStepLabel="-10%"
        onZoomOut={handleZoomOut}
        onZoomIn={handleZoomIn}
        onResetZoom={handleResetZoom}
        onToggleFitWidth={() => toggleFitWidth(isReflowMode)}
        theme={theme}
        onChangeTheme={updateTheme}
        brightness={brightness}
        onChangeBrightness={updateBrightness}
        warmth={warmth}
        onChangeWarmth={updateWarmth}
        layoutMode={layoutMode}
        onChangeLayoutMode={(mode) => updateLayoutMode(mode, mode !== "vertical" && isReflowMode)}
        isHtml={true}
        isReflowMode={isReflowMode}
        onToggleReflowMode={toggleReflowMode}
        fontSize={fontSize}
        onChangeFontSize={updateFontSize}
        lineHeight={lineHeight}
        onChangeLineHeight={updateLineHeight}
        fontFamily={fontFamily}
        onChangeFontFamily={updateFontFamily}
        pageMargin={pageMargin}
        onChangePageMargin={updatePageMargin}
        onResetTypography={resetTypography}
        isReadingMode={isReadingMode}
        onToggleReadingMode={() => {
          setIsReadingMode((prev) => {
            const next = !prev;
            if (next) setIsReadingPlaying(true);
            return next;
          });
        }}
        canDownload={canDownload}
        isSample={isSample}
        downloading={downloading}
        onDownload={handleDownloadBook}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        onJumpMasterToc={() => navigateToSection("master-toc")}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenNotesHub={() => setIsNotesOpen(true)}
        isAiOpen={isAiOpen}
        onToggleAi={toggleAiDrawer}
        isTtsOpen={isTtsOpen}
        onToggleTts={() => setIsTtsOpen((v) => !v)}
        isPenActive={isPenActive}
        onTogglePen={() => setIsPenActive((v) => !v)}
        studyStats={studyStats}
        estimatedRemainingMinutes={estRemainingMinutes}
        isSavedOffline={isSavedOffline}
        savingOffline={savingOffline}
        isOfflinePlayback={isOfflinePlayback}
        offlineSizeBytes={offlineSummary?.byteLength}
        onToggleOfflineSave={isSample ? undefined : handleToggleOfflineSave}
      />

      {/* Temporary Rough Sketch Pen Overlay (CQ / Math working) */}
      <RoughPenCanvas
        isActive={isPenActive}
        isHudVisible={isHudVisible}
        onClose={() => setIsPenActive(false)}
      />

      {/* Interactive TTS Audio Reader Bar */}
      <AudioTtsBar
        isOpen={isTtsOpen}
        onClose={() => setIsTtsOpen(false)}
        currentPage={currentPage}
        totalPages={totalPages}
        isHudVisible={isHudVisible}
        ebookId={ebookId}
        isSample={isSample}
        getPageText={getCurrentHtmlPageText}
        getReadableContent={getHtmlReadableContent}
        onHighlightChunk={highlightHtmlTtsChunk}
        onNextPage={() => stepPage(1)}
        rate={ttsRate}
        onChangeRate={updateTtsRate}
      />

      {/* 4. Table of Contents Slide-Out Drawer with Chapter Milestones & Analytics */}
      <TocDrawer
        isOpen={isTocOpen}
        onClose={() => setIsTocOpen(false)}
        outline={outline}
        currentPage={currentPage}
        totalPages={totalPages}
        onNavigate={(destPage) => navigateToSection(destPage)}
        masterTocPage={masterTocPage}
        studyStats={studyStats}
        estimatedRemainingMinutes={estRemainingMinutes}
      />

      {/* 4.2. In-Book Search Drawer */}
      <StudySearchDrawer
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        totalPages={totalPages}
        activeSearchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onJumpToPage={(destPage) => navigateToPage(destPage)}
        extractAllPagesText={extractAllHtmlPagesText}
      />

      {/* 4.4. Cloud Bookmarks, Sticky Notes & Flashcard Revision Drawer */}
      <StudyNotesDrawer
        isOpen={isNotesOpen}
        onClose={() => setIsNotesOpen(false)}
        currentPage={currentPage}
        disabled={isSample}
        bookmarks={bookmarks}
        studyNotes={studyNotes}
        onAddBookmark={addBookmark}
        onDeleteBookmark={deleteBookmark}
        onAddStudyNote={addStudyNote}
        onUpdateStudyNote={updateStudyNote}
        onDeleteStudyNote={deleteStudyNote}
        onJumpToPage={(destPage) => navigateToPage(destPage)}
        getCurrentPageSnippet={getCurrentHtmlPageText}
      />

      {/* 4.45. Single-Provider Google Gemini AI Study Assistant Drawer */}
      <AiAssistantDrawer
        isOpen={isAiOpen}
        onClose={() => setIsAiOpen(false)}
        ebookId={ebookId}
        isSample={isSample}
        currentPage={currentPage}
        totalPages={totalPages}
        getPageText={getAiPageContext}
        onJumpToPage={(destPage) => navigateToPage(destPage)}
        onAddStudyNote={addStudyNote}
        onNotify={showToast}
      />

      {/* 4.5. HTML Page Thumbnail & Snippet Grid Drawer */}
      <PageThumbnailsDrawer
        isOpen={isThumbnailsOpen}
        onClose={() => setIsThumbnailsOpen(false)}
        totalPages={totalPages}
        currentPage={currentPage}
        onSelectPage={(destPage) => navigateToPage(destPage)}
        pageSnippets={pageSnippets}
        theme={theme}
      />

      {/* 5. Synchronous Zero-Delay Screen Capture & Focus Privacy Curtain */}
      <DrmPrivacyCurtain
        isActive={isPrivacyMaskActive}
        reason={blackoutReason}
        onRestore={() => restoreView(true)}
      />
    </div>
  );
}
