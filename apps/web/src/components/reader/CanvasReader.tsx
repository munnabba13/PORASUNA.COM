"use client";

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Sun,
  Moon,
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
import { PdfPageItem } from "./PdfPageItem";
import { TocDrawer, TocItem } from "./TocDrawer";
import { resolveDestinationPage } from "./AnnotationLayer";
import { ForensicWatermarkMeta, ReaderWatermarkOverlay } from "./ReaderWatermarkOverlay";
import {
  HEAVY_WATERMARK_CTA_BN,
  IOS_WATERMARK_CTA_BN,
  type WatermarkMode,
  buildHeavyWatermarkLines,
} from "./mobile-app-gate";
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
} from "./reader-preferences";
import { useReaderPreferences } from "@/hooks/useReaderPreferences";
import { clearPdfPagePool, warmPdfPagesPool } from "./pdf-page-pool";
import { ReaderEyeCareOverlay } from "./ReaderEyeCareOverlay";
import { ReaderFooterBar } from "./ReaderFooterBar";
import { ReaderSettingsSheet } from "./ReaderSettingsSheet";
import { PageThumbnailsDrawer } from "./PageThumbnailsDrawer";
import { ReaderLayoutToggle, ReaderEyeCarePopover } from "./ReaderHeaderExtras";
import { useStudyTools } from "@/hooks/useStudyTools";
import { StudySearchDrawer } from "./StudySearchDrawer";
import { StudyNotesDrawer } from "./StudyNotesDrawer";
import { AiAssistantDrawer } from "./AiAssistantDrawer";
import { AudioTtsBar } from "./AudioTtsBar";
import { RoughPenCanvas } from "./RoughPenCanvas";
import {
  extractPdfReadableContent,
  ReadablePageContent,
} from "./tts-text";

export interface CanvasReaderProps {
  ebookId: string;
  fileId?: string;
  isSample?: boolean;
  isAdminPreview?: boolean;
  title?: string;
  slug?: string;
  isDownloadable?: boolean;
  initialPage?: number;
  totalPages?: number;
  watermarkText?: string;
  watermarkMode?: WatermarkMode;
  forceHeavyWatermark?: boolean;
  userEmail?: string;
  userPhone?: string;
  onClose?: () => void;
  onBuyNow?: () => void;
}

export const CanvasReader: React.FC<CanvasReaderProps> = ({
  ebookId,
  fileId,
  isSample = false,
  isAdminPreview = false,
  title = "ডিজিটাল ই-বুক",
  slug,
  isDownloadable = false,
  initialPage = 1,
  totalPages: propTotalPages = 1,
  watermarkText,
  watermarkMode,
  forceHeavyWatermark = false,
  userEmail,
  userPhone,
  onClose,
  onBuyNow,
}) => {
  const activeWatermarkMode: WatermarkMode =
    watermarkMode && watermarkMode !== "none"
      ? watermarkMode
      : forceHeavyWatermark
      ? "android_heavy"
      : "none";
  // Zoom & Display states
  const [scale, setScale] = useState<number>(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      const w = window.innerWidth;
      return parseFloat(Math.max(0.35, (w - 12) / 595).toFixed(2));
    }
    return 1.15;
  });
  const [isFitWidth, setIsFitWidth] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth < 768;
    }
    return false;
  });
  const isFitWidthRef = useRef<boolean>(isFitWidth);
  isFitWidthRef.current = isFitWidth;
  const prevScaleRef = useRef<number>(1.15);

  const [theme, setTheme] = useState<ReaderTheme>("dark");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isTocOpen, setIsTocOpen] = useState<boolean>(false);
  const [isThumbnailsOpen, setIsThumbnailsOpen] = useState<boolean>(false);
  const [isMobileSettingsOpen, setIsMobileSettingsOpen] = useState<boolean>(false);
  const [isHudVisible, setIsHudVisible] = useState<boolean>(true);
  const [layoutMode, setLayoutMode] = useState<PageLayoutMode>("vertical");
  const [pdfDarkInvert, setPdfDarkInvert] = useState<boolean>(true);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(false);

  // Academic Power Features states
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isNotesOpen, setIsNotesOpen] = useState<boolean>(false);
  const [isAiOpen, setIsAiOpen] = useState<boolean>(false);
  const [isTtsOpen, setIsTtsOpen] = useState<boolean>(false);
  const [ttsRate, setTtsRate] = useState<number>(1.0);
  const [isPenActive, setIsPenActive] = useState<boolean>(false);
  const [crispVector, setCrispVector] = useState<boolean>(false);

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

  // Sync display preferences cleanly with localStorage + User Profile API
  const { updatePreference } = useReaderPreferences({
    defaultTheme: "dark",
    onHydrate: (prefs) => {
      setTheme(prefs.theme);
      setBrightness(prefs.brightness);
      setWarmth(prefs.warmth);
      setReadingSpeed(prefs.readingSpeed);
      setTtsRate(prefs.ttsRate);
      setLayoutMode(prefs.layoutMode);
      setPdfDarkInvert(prefs.pdfDarkInvert);
      setCrispVector(prefs.crispVector);
      if (typeof window !== "undefined" && window.innerWidth >= 768) {
        setIsFitWidth(prefs.pdfFitWidth);
        isFitWidthRef.current = prefs.pdfFitWidth;
        if (!prefs.pdfFitWidth) {
          setScale(prefs.pdfScale);
          prevScaleRef.current = prefs.pdfScale;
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

  const togglePdfDarkInvert = useCallback(() => {
    setPdfDarkInvert((prev) => {
      const next = !prev;
      updatePreference({ pdfDarkInvert: next });
      return next;
    });
  }, [updatePreference]);

  const toggleCrispVector = useCallback(() => {
    setCrispVector((prev) => {
      const next = !prev;
      updatePreference({ crispVector: next });
      return next;
    });
  }, [updatePreference]);

  const updateTtsRate = useCallback(
    (nextRate: number) => {
      setTtsRate(nextRate);
      updatePreference({ ttsRate: nextRate });
    },
    [updatePreference]
  );

  const applyManualPdfScale = useCallback(
    (updater: number | ((prev: number) => number)) => {
      setIsFitWidth(false);
      isFitWidthRef.current = false;
      setScale((prev) => {
        const raw = typeof updater === "function" ? updater(prev) : updater;
        const clamped = Math.max(0.35, Math.min(3.0, parseFloat(raw.toFixed(2))));
        prevScaleRef.current = clamped;
        updatePreference({ pdfScale: clamped, pdfFitWidth: false });
        return clamped;
      });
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

  // Loading & Document states
  const [loadingDoc, setLoadingDoc] = useState<boolean>(true);
  const [loadingMessage, setLoadingMessage] = useState<string>("নিরাপদ বই লোড হচ্ছে...");
  const [loadingDetail, setLoadingDetail] = useState<string>(
    "বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।"
  );
  const [loadingProgress, setLoadingProgress] = useState<number>(8);
  const [isOfflineLoad, setIsOfflineLoad] = useState<boolean>(false);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [outline, setOutline] = useState<TocItem[]>([]);
  const [masterTocPage, setMasterTocPage] = useState<number>(1);
  const [chapterTocPage, setChapterTocPage] = useState<number>(2);

  // DOM References (declared early so DRM shield can lock scroll viewport synchronously)
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pagesWrapperRef = useRef<HTMLDivElement>(null);
  const allowedKeyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});

  // Security Privacy Shield (Unified Zero-Delay Anti-Screenshot & Focus Protection)
  const {
    isDrmActive,
    isPrivacyMaskActive,
    blackoutReason,
    restoreView,
  } = useReaderDrmShield({
    protectedContentRef: scrollContainerRef,
    onAllowedKeyDown: (e) => allowedKeyHandlerRef.current(e),
    isAdminPreview,
  });

  const cycleTheme = useCallback(() => {
    const order: ReaderTheme[] = ["dark", "sepia", "ash", "sage", "light"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    updateTheme(next);
  }, [theme, updateTheme]);

  const [canDownload, setCanDownload] = useState<boolean>(Boolean(isDownloadable) && !isSample);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [readerIdentity, setReaderIdentity] = useState<string>("");
  const [forensicMeta, setForensicMeta] = useState<ForensicWatermarkMeta | null>(null);
  const heavyWatermarkLines = useMemo(() => {
    if (activeWatermarkMode === "none") return undefined;
    return buildHeavyWatermarkLines({
      email: userEmail,
      phone: userPhone,
      buyerContact: forensicMeta?.buyer_contact,
      buyerName: forensicMeta?.buyer_name,
      orderNumber: forensicMeta?.order_number,
      readerIdentity,
      ctaText:
        activeWatermarkMode === "ios_light"
          ? IOS_WATERMARK_CTA_BN
          : HEAVY_WATERMARK_CTA_BN,
    });
  }, [
    activeWatermarkMode,
    userEmail,
    userPhone,
    forensicMeta?.buyer_contact,
    forensicMeta?.buyer_name,
    forensicMeta?.order_number,
    readerIdentity,
  ]);
  const streamUrlRef = useRef<string | null>(null);
  const sessionRef = useRef<ReaderSessionInfo | null>(null);
  const pdfBytesRef = useRef<Uint8Array | null>(null);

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
    title: title || "ডিজিটাল ই-বুক",
    fileFormat: "pdf",
  });

  const ensureAutoSavedRef = useRef(ensureAutoSaved);
  ensureAutoSavedRef.current = ensureAutoSaved;
  const titleRef = useRef(title || "ডিজিটাল ই-বুক");
  titleRef.current = title || "ডিজিটাল ই-বুক";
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
          if (pdfBytesRef.current) {
            return pdfBytesRef.current;
          }
          if (sessionRef.current) {
            const fp = await getDeviceFingerprint();
            const plain = await fetchDecryptedBookBytes(sessionRef.current, fp);
            pdfBytesRef.current = plain;
            return plain;
          }
          if (pdfDoc && typeof pdfDoc.getData === "function") {
            const data = await pdfDoc.getData();
            return data instanceof Uint8Array ? data : new Uint8Array(data);
          }
          throw new Error("অফলাইন সেভ করার জন্য পিডিএফ ডেটা পাওয়া যায়নি।");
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
    pdfDoc,
    readerIdentity,
    forensicMeta,
    watermarkText,
    showToast,
  ]);

  // Secondary DOM References
  const firstPageDimRef = useRef<{ width: number; height: number }>({ width: 595, height: 842 });
  const isNavigatingRef = useRef<boolean>(false);
  const pendingInitialPageRef = useRef<number | null>(null);
  const touchSwipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const hudTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTouchEndTimeRef = useRef<number>(0);

  // Reading progress hook
  const {
    currentPage,
    setCurrentPage,
    totalPages,
    setTotalPages,
    readingPercentage,
    isSyncing,
  } = useReadingProgress({
    ebookId,
    initialTotalPages: propTotalPages,
    disabled: isSample,
    onInitialPageLoaded: (page) => {
      pendingInitialPageRef.current = page;
      setTimeout(() => {
        const el = document.getElementById(`pdf-page-${page}`);
        if (el) {
          isNavigatingRef.current = true;
          el.scrollIntoView({ behavior: "auto", block: "start" });
          setCurrentPage(page);
          pendingInitialPageRef.current = null;
          setTimeout(() => {
            isNavigatingRef.current = false;
          }, 500);
        }
      }, 250);
    },
  });

  // Cloud-synced Study Tools: Bookmarks, Highlights/Notes & Reading Analytics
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

  const getPdfReadableContent = useCallback(
    async (preferExplicitPage: boolean = false): Promise<ReadablePageContent> => {
      if (!pdfDoc) return { chunks: [], initialIndex: 0 };
      try {
        let targetPageNum = currentPage;
        const container = scrollContainerRef.current;

        if (!preferExplicitPage && layoutMode === "vertical" && container) {
          const cRect = container.getBoundingClientRect();
          const pageEls = container.querySelectorAll("[data-page-number]");
          let bestPage = currentPage;
          let bestOverlap = -1;
          pageEls.forEach((el) => {
            const pAttr = el.getAttribute("data-page-number");
            if (!pAttr) return;
            const rect = el.getBoundingClientRect();
            const overlap = Math.max(
              0,
              Math.min(rect.bottom, cRect.bottom) - Math.max(rect.top, cRect.top + (isHudVisible ? 52 : 10))
            );
            if (overlap > bestOverlap) {
              bestOverlap = overlap;
              bestPage = parseInt(pAttr, 10) || bestPage;
            }
          });
          targetPageNum = bestPage;
        }

        if (layoutMode === "spread" && isDesktopViewport) {
          const leftP = targetPageNum % 2 === 1 ? targetPageNum : Math.max(1, targetPageNum - 1);
          const spreadPages = leftP + 1 <= totalPages ? [leftP, leftP + 1] : [leftP];
          const allChunks: ReadablePageContent["chunks"] = [];
          let initialIndex = 0;
          let foundFirst = false;

          for (const pNum of spreadPages) {
            const page = await pdfDoc.getPage(pNum);
            const pageEl = preferExplicitPage ? null : document.getElementById(`pdf-page-${pNum}`);
            const res = await extractPdfReadableContent(page, {
              pageNumber: pNum,
              pageElement: pageEl,
              scrollContainer: preferExplicitPage ? null : container,
              isHudVisible,
            });
            if (!foundFirst && res.chunks.length > 0) {
              initialIndex = preferExplicitPage ? 0 : allChunks.length + res.initialIndex;
              foundFirst = true;
            }
            allChunks.push(...res.chunks);
          }

          return {
            chunks: allChunks,
            initialIndex,
            activePageNumber: spreadPages[0],
          };
        }

        const page = await pdfDoc.getPage(targetPageNum);
        const pageEl =
          preferExplicitPage ? null : document.getElementById(`pdf-page-${targetPageNum}`);
        const res = await extractPdfReadableContent(page, {
          pageNumber: targetPageNum,
          pageElement: pageEl,
          scrollContainer: preferExplicitPage ? null : container,
          isHudVisible,
        });
        if (preferExplicitPage) {
          return { ...res, initialIndex: 0 };
        }
        return res;
      } catch {
        return { chunks: [], initialIndex: 0 };
      }
    },
    [pdfDoc, currentPage, totalPages, layoutMode, isDesktopViewport, isHudVisible]
  );

  const getCurrentPdfPageText = useCallback(async () => {
    if (!pdfDoc) return "";
    try {
      const content = await getPdfReadableContent(true);
      if (content.chunks.length > 0) {
        return content.chunks.map((c) => c.text).join(" ");
      }
      const page = await pdfDoc.getPage(currentPage);
      const tc = await page.getTextContent();
      return (tc.items || []).map((i: any) => i.str || "").join(" ");
    } catch {
      return "";
    }
  }, [pdfDoc, currentPage, getPdfReadableContent]);

  const getAiPageContext = useCallback(async () => {
    const raw = await getCurrentPdfPageText();
    return raw.replace(/\s+/g, " ").trim().slice(0, 4500);
  }, [getCurrentPdfPageText]);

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

  const extractAllPdfPagesText = useCallback(
    async (onProgress?: (pct: number) => void) => {
      if (!pdfDoc) return [];
      const out: string[] = [];
      const count = pdfDoc.numPages || 0;
      for (let p = 1; p <= count; p++) {
        try {
          const page = await pdfDoc.getPage(p);
          const tc = await page.getTextContent();
          out.push((tc.items || []).map((i: any) => i.str || "").join(" "));
        } catch {
          out.push("");
        }
        if (onProgress && (p % 3 === 0 || p === count)) {
          onProgress(Math.round((p / Math.max(1, count)) * 100));
        }
      }
      return out;
    },
    [pdfDoc]
  );

  // Load PDF.js library locally with enhanced FunctionBasedShading support
  const loadPdfJsLibrary = async (): Promise<any> => {
    if (typeof window === "undefined") return null;

    return new Promise((resolve, reject) => {
      const existing = document.getElementById("pdfjs-core-script") as HTMLScriptElement;
      if (existing && (window as any).pdfjsLib) {
        (window as any).pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.js?v=5";
        return resolve((window as any).pdfjsLib);
      }

      const script = document.createElement("script");
      script.id = "pdfjs-core-script";
      script.src = "/pdfjs/pdf.js?v=5";
      script.async = true;
      script.onload = () => {
        const lib = (window as any).pdfjsLib;
        if (lib) {
          lib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.js?v=5";
          resolve(lib);
        } else {
          reject(new Error("পিডিএফ রিডার ইঞ্জিন (PDF.js) লোড করা যায়নি।"));
        }
      };
      script.onerror = (e) => reject(e);
      document.head.appendChild(script);
    });
  };

  // Smooth Navigation to Target Page (respects Vertical / Flip / Spread mode)
  const scrollToPage = useCallback((targetPage: number, smooth: boolean = true) => {
    const clamped = Math.max(1, targetPage);
    if (layoutMode !== "vertical") {
      setCurrentPage(clamped);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: "auto" });
      }
      return;
    }

    const el = document.getElementById(`pdf-page-${clamped}`);
    if (el) {
      isNavigatingRef.current = true;
      el.scrollIntoView({
        behavior: smooth ? "smooth" : "auto",
        block: "start",
      });
      setCurrentPage(clamped);
      setTimeout(() => {
        isNavigatingRef.current = false;
      }, 600);
    }
  }, [layoutMode, setCurrentPage]);

  // Step page handler respecting Single Flip & Two-Page Spread mode
  const stepPage = useCallback((delta: -1 | 1) => {
    if (layoutMode === "spread" && isDesktopViewport) {
      const leftPage = currentPage % 2 === 1 ? currentPage : Math.max(1, currentPage - 1);
      const next = delta === -1 ? Math.max(1, leftPage - 2) : Math.min(totalPages, leftPage + 2);
      scrollToPage(next, true);
    } else {
      const next = delta === -1 ? Math.max(1, currentPage - 1) : Math.min(totalPages, currentPage + 1);
      scrollToPage(next, true);
    }
  }, [layoutMode, isDesktopViewport, currentPage, totalPages, scrollToPage]);

  // Download allowed PDF copy
  const handleDownloadBook = useCallback(async () => {
    if (!streamUrlRef.current || !canDownload || downloading) return;
    setDownloading(true);
    showToast("ডাউনলোড শুরু হচ্ছে...");
    try {
      await downloadProtectedEbook(streamUrlRef.current, title || ebookId, "pdf");
      showToast("ডাউনলোড সম্পন্ন হয়েছে ✓");
    } catch (err: any) {
      showToast(err?.message || "ফাইল ডাউনলোড করা যায়নি।", true);
    } finally {
      setDownloading(false);
    }
  }, [canDownload, downloading, title, ebookId, showToast]);

  // Fit-Width scale calculator (accounts for Two-Page Spread on desktop)
  const calculateFitWidthScale = useCallback((modeOverride?: PageLayoutMode) => {
    const effectiveMode = modeOverride ?? layoutMode;
    if (!scrollContainerRef.current) return 1.0;
    const containerWidth = scrollContainerRef.current.clientWidth;
    const isMobile = containerWidth < 768;
    const isTwoPage = effectiveMode === "spread" && containerWidth >= 768;
    const padding = isMobile ? 12 : isTwoPage ? 72 : 44;
    const availableWidth = Math.max(240, containerWidth - padding);
    const singleBase = firstPageDimRef.current.width || 595;
    const baseWidth = isTwoPage ? singleBase * 2 : singleBase;
    const computed = parseFloat((availableWidth / baseWidth).toFixed(2));
    return Math.max(0.35, Math.min(3.0, computed));
  }, [layoutMode]);

  const updateLayoutMode = useCallback((mode: PageLayoutMode) => {
    setLayoutMode(mode);
    updatePreference({ layoutMode: mode });
    if (typeof window !== "undefined" && scrollContainerRef.current) {
      if (mode === "spread" && window.innerWidth >= 768) {
        const fit = calculateFitWidthScale("spread");
        setScale(fit);
        setIsFitWidth(true);
      } else if (isFitWidth || window.innerWidth < 768) {
        const fit = calculateFitWidthScale(mode);
        setScale(fit);
      }
    }
    if (mode === "vertical") {
      setTimeout(() => {
        const el = document.getElementById(`pdf-page-${currentPage}`);
        if (el) {
          isNavigatingRef.current = true;
          el.scrollIntoView({ behavior: "auto", block: "start" });
          setTimeout(() => { isNavigatingRef.current = false; }, 400);
        }
      }, 80);
    }
  }, [calculateFitWidthScale, currentPage, isFitWidth, updatePreference]);

  // Fit-Width Toggle Handler
  const toggleFitWidth = useCallback(() => {
    if (!isFitWidth) {
      prevScaleRef.current = scale;
      const fitScale = calculateFitWidthScale();
      setScale(fitScale);
      setIsFitWidth(true);
      updatePreference({ pdfFitWidth: true });
    } else {
      const next = prevScaleRef.current || 1.15;
      setScale(next);
      setIsFitWidth(false);
      updatePreference({ pdfFitWidth: false, pdfScale: next });
    }
  }, [isFitWidth, scale, calculateFitWidthScale, updatePreference]);

  // Listen for window resize when Fit-Width is active or on mobile
  useEffect(() => {
    const handleResize = () => {
      if (isFitWidth || (typeof window !== "undefined" && window.innerWidth < 768)) {
        setScale(calculateFitWidthScale());
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isFitWidth, calculateFitWidthScale]);

  // 60fps GPU-Composited Touch Pinch-to-Zoom (zero React/PDF.js re-render during gesture),
  // Double-Tap Zoom, Horizontal Swipe Flip & Center-Tap HUD Toggle via native non-passive listeners.
  const lastTapRef = useRef<number>(0);
  const liveTouchRef = useRef({
    scale,
    isFitWidth,
    layoutMode,
    stepPage,
    calculateFitWidthScale,
    applyManualPdfScale,
    updatePreference,
  });
  liveTouchRef.current = {
    scale,
    isFitWidth,
    layoutMode,
    stepPage,
    calculateFitWidthScale,
    applyManualPdfScale,
    updatePreference,
  };

  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;

    let pinchActive = false;
    let wasPinching = false;
    let startDist: number | null = null;
    let startScale = 1;
    let pendingScale = 1;
    let pendingRatio = 1;
    let pendingTx = 0;
    let pendingTy = 0;
    let startMidX = 0;
    let startMidY = 0;
    let lastMidX = 0;
    let lastMidY = 0;
    let startScrollLeft = 0;
    let startScrollTop = 0;
    let pinchRaf: number | null = null;
    let prevOverflow = "";

    const clearPinchTransform = () => {
      if (pinchRaf !== null) {
        cancelAnimationFrame(pinchRaf);
        pinchRaf = null;
      }
      const wrapper = pagesWrapperRef.current;
      if (wrapper) {
        wrapper.style.transform = "";
        wrapper.style.transformOrigin = "";
        wrapper.style.willChange = "";
      }
      scroller.style.overflow = prevOverflow;
    };

    const commitPinch = () => {
      if (!pinchActive) return;
      pinchActive = false;
      startDist = null;
      const ratio = startScale > 0 ? pendingScale / startScale : 1;
      const finalScale = Math.max(0.35, Math.min(3.0, parseFloat(pendingScale.toFixed(2))));
      const targetScrollLeft = Math.max(0, (startScrollLeft + startMidX) * ratio - lastMidX);
      const targetScrollTop = Math.max(0, (startScrollTop + startMidY) * ratio - lastMidY);

      clearPinchTransform();

      // Single React + PDF.js crisp vector re-render commit on finger release
      liveTouchRef.current.applyManualPdfScale(finalScale);

      // Anchor scroll immediately to the exact focal point without smooth-scroll lag
      requestAnimationFrame(() => {
        const prevBehavior = scroller.style.scrollBehavior;
        scroller.style.scrollBehavior = "auto";
        scroller.scrollLeft = targetScrollLeft;
        scroller.scrollTop = targetScrollTop;
        scroller.style.scrollBehavior = prevBehavior;
      });
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 3) {
        // Captured & blacked out synchronously by useReaderDrmShield
        if (pinchActive) commitPinch();
        startDist = null;
        touchSwipeStartRef.current = null;
        wasPinching = true;
        return;
      }
      if (e.touches.length === 2) {
        if (hudTapTimerRef.current) {
          clearTimeout(hudTapTimerRef.current);
          hudTapTimerRef.current = null;
        }
        touchSwipeStartRef.current = null;

        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        if (dist < 10) return;

        const rect = scroller.getBoundingClientRect();
        startDist = dist;
        startScale = liveTouchRef.current.scale;
        pendingScale = startScale;
        pendingRatio = 1;
        startMidX = (t0.clientX + t1.clientX) / 2 - rect.left;
        startMidY = (t0.clientY + t1.clientY) / 2 - rect.top;
        lastMidX = startMidX;
        lastMidY = startMidY;
        startScrollLeft = scroller.scrollLeft;
        startScrollTop = scroller.scrollTop;
        pendingTx = 0;
        pendingTy = 0;
        pinchActive = true;
        wasPinching = true;

        prevOverflow = scroller.style.overflow;
        scroller.style.overflow = "hidden";
        const wrapper = pagesWrapperRef.current;
        if (wrapper) {
          wrapper.style.transformOrigin = "0 0";
          wrapper.style.willChange = "transform";
        }
        return;
      }
      if (e.touches.length === 1) {
        wasPinching = false;
        if (hudTapTimerRef.current) {
          clearTimeout(hudTapTimerRef.current);
          hudTapTimerRef.current = null;
        }
        const t = e.touches[0];
        const now = Date.now();
        touchSwipeStartRef.current = { x: t.clientX, y: t.clientY, time: now };

        if (now - lastTapRef.current < 320) {
          // Double tap: toggle zoom between fit-width and 1.45x
          touchSwipeStartRef.current = null;
          const st = liveTouchRef.current;
          if (st.isFitWidth) {
            st.applyManualPdfScale((s) => s * 1.45);
          } else {
            const fit = st.calculateFitWidthScale();
            setScale(fit);
            setIsFitWidth(true);
            st.updatePreference({ pdfFitWidth: true });
          }
          lastTapRef.current = 0;
        } else {
          lastTapRef.current = now;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchActive && startDist !== null) {
        if (e.cancelable) e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const rect = scroller.getBoundingClientRect();
        const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        const factor = dist / startDist;
        const clampedScale = Math.max(0.35, Math.min(3.0, startScale * factor));
        const visualRatio = startScale > 0 ? clampedScale / startScale : 1;

        pendingScale = clampedScale;
        pendingRatio = visualRatio;
        lastMidX = (t0.clientX + t1.clientX) / 2 - rect.left;
        lastMidY = (t0.clientY + t1.clientY) / 2 - rect.top;

        pendingTx = (lastMidX - startMidX) - (startScrollLeft + startMidX) * (visualRatio - 1);
        pendingTy = (lastMidY - startMidY) - (startScrollTop + startMidY) * (visualRatio - 1);

        if (pinchRaf === null) {
          pinchRaf = requestAnimationFrame(() => {
            pinchRaf = null;
            if (!pinchActive) return;
            const wrapper = pagesWrapperRef.current;
            if (wrapper) {
              wrapper.style.transform = `translate3d(${pendingTx}px, ${pendingTy}px, 0) scale(${pendingRatio})`;
            }
          });
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (pinchActive && e.touches.length < 2) {
        commitPinch();
        lastTouchEndTimeRef.current = Date.now();
        return;
      }
      if (wasPinching) {
        if (e.touches.length === 0) wasPinching = false;
        touchSwipeStartRef.current = null;
        lastTouchEndTimeRef.current = Date.now();
        return;
      }

      const start = touchSwipeStartRef.current;
      touchSwipeStartRef.current = null;
      if (!start || e.changedTouches.length !== 1) return;
      lastTouchEndTimeRef.current = Date.now();

      const endTouch = e.changedTouches[0];
      const dx = endTouch.clientX - start.x;
      const dy = endTouch.clientY - start.y;
      const dt = Date.now() - start.time;
      const st = liveTouchRef.current;

      // Horizontal Swipe to flip page in Flip / Spread modes
      if (
        (st.layoutMode === "flip" || st.layoutMode === "spread") &&
        dt < 650 &&
        Math.abs(dx) > 48 &&
        Math.abs(dx) > Math.abs(dy) * 1.25
      ) {
        if (dx < 0) st.stepPage(1);
        else st.stepPage(-1);
        return;
      }

      // Clean single tap toggles Immersive HUD (skip if interactive control tapped)
      if (Math.hypot(dx, dy) < 10 && dt < 280) {
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('a, button, input, select, textarea, [role="button"]')) return;
        hudTapTimerRef.current = setTimeout(() => {
          setIsHudVisible((prev) => !prev);
        }, 280);
      }
    };

    const onTouchCancel = () => {
      if (pinchActive) {
        pinchActive = false;
        startDist = null;
        clearPinchTransform();
      }
      wasPinching = false;
      touchSwipeStartRef.current = null;
    };

    scroller.addEventListener("touchstart", onTouchStart, { passive: true });
    scroller.addEventListener("touchmove", onTouchMove, { passive: false });
    scroller.addEventListener("touchend", onTouchEnd, { passive: true });
    scroller.addEventListener("touchcancel", onTouchCancel, { passive: true });

    return () => {
      scroller.removeEventListener("touchstart", onTouchStart);
      scroller.removeEventListener("touchmove", onTouchMove);
      scroller.removeEventListener("touchend", onTouchEnd);
      scroller.removeEventListener("touchcancel", onTouchCancel);
      clearPinchTransform();
    };
  }, []);

  const handleViewportClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - lastTouchEndTimeRef.current < 500) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('a, button, input, select, textarea, [role="button"]')) return;
    if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
    setIsHudVisible((prev) => !prev);
  };

  // Fullscreen Toggle Handler
  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Sync fullscreen state with ESC / browser exit
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      // Recompute fit-width if active
      if (isFitWidth) {
        setTimeout(() => setScale(calculateFitWidthScale()), 150);
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, [isFitWidth, calculateFitWidthScale]);

  // Fetch token and load PDF document into memory
  useEffect(() => {
    let isCancelled = false;

    async function initializeSecureStream() {
      setLoadingDoc(true);
      setErrorMessage(null);
      setLoadingProgress(10);
      setLoadingMessage("নিরাপদ রিডার লাইসেন্স যাচাই হচ্ছে...");
      setLoadingDetail("বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।");

      try {
        const fingerprint = await getDeviceFingerprint();
        setLoadingProgress(18);
        setLoadingMessage("পিডিএফ ইঞ্জিন প্রস্তুত হচ্ছে...");

        // Load PDF.js engine first so both offline vault & online HTTP 206 streaming can use it
        const pdfjs = await loadPdfJsLibrary();
        if (!pdfjs) {
          throw new Error("পিডিএফ রিডার ইঞ্জিন চালু করা সম্ভব হয়নি।");
        }
        if (isCancelled) return;
        setLoadingProgress(26);

        const openPdfFromBytes = async (rawBytes: Uint8Array) => {
          pdfBytesRef.current = rawBytes;
          setLoadingMessage("পিডিএফ ফন্ট এবং পেজ বিল্ড হচ্ছে...");
          const bufTask = pdfjs.getDocument({
            data: rawBytes,
            cMapUrl: "/pdfjs/cmaps/",
            cMapPacked: true,
            standardFontDataUrl: "/pdfjs/standard_fonts/",
          });
          bufTask.onProgress = (p: { loaded?: number; total?: number }) => {
            if (isCancelled) return;
            if (p?.total && p.total > 0 && p.loaded !== undefined) {
              const pct = Math.min(100, Math.round((p.loaded / p.total) * 100));
              setLoadingProgress(65 + Math.round(pct * 0.2));
            }
          };
          return bufTask.promise;
        };

        let doc: any = null;
        const isOfflineNow = typeof navigator !== "undefined" && !navigator.onLine;

        if (isOfflineNow && !isAdminPreview) {
          setIsOfflineLoad(true);
          setLoadingProgress(35);
          setLoadingMessage("অফলাইন ভল্ট থেকে বইটি পড়া হচ্ছে...");
          const offlineBook = await getOfflineBook({ ebookId, fileId, isSample, fingerprint });
          if (offlineBook) {
            setReaderIdentity(offlineBook.readerIdentity || "");
            setForensicMeta(offlineBook.forensicMeta || null);
            setIsOfflinePlayback(true);
            setLoadingProgress(62);
            doc = await openPdfFromBytes(offlineBook.bytes);
          }
        }

        if (!doc) {
          try {
            setIsOfflineLoad(false);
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
            setIsOfflinePlayback(false);

            setLoadingProgress(32);
            setLoadingMessage("পেজ স্ট্রিম লোড হচ্ছে...");
            setLoadingDetail("বইয়ের সাইজ বড় হওয়ায় পেজ ও ফন্ট বিল্ড হতে কিছুক্ষণ সময় লাগছে।");
            try {
              const loadingTask = pdfjs.getDocument({
                url: session.streamUrl,
                httpHeaders: {
                  "X-Device-Fingerprint": fingerprint,
                },
                withCredentials: true,
                rangeChunkSize: 65536,
                disableAutoFetch: true,
                disableRange: false,
                disableStream: false,
                cMapUrl: "/pdfjs/cmaps/",
                cMapPacked: true,
                standardFontDataUrl: "/pdfjs/standard_fonts/",
              });
              loadingTask.onProgress = (p: { loaded?: number; total?: number }) => {
                if (isCancelled) return;
                if (p?.loaded !== undefined) {
                  const mbLoaded = (p.loaded / (1024 * 1024)).toFixed(1);
                  if (p.total && p.total > 0) {
                    const pct = Math.min(100, Math.round((p.loaded / p.total) * 100));
                    const mbTotal = (p.total / (1024 * 1024)).toFixed(1);
                    setLoadingProgress(32 + Math.round(pct * 0.45));
                    setLoadingMessage(`পেজ স্ট্রিম লোড হচ্ছে... (${mbLoaded} / ${mbTotal} MB)`);
                  } else {
                    setLoadingMessage(`পেজ স্ট্রিম লোড হচ্ছে... (${mbLoaded} MB)`);
                  }
                }
              };
              doc = await loadingTask.promise;
            } catch (streamErr) {
              console.warn("Range streaming fallback to AES-GCM cipher stream:", streamErr);
              setLoadingMessage("এনক্রিপ্টেড বই ডাউনলোড হচ্ছে...");
              const plainBytes = await fetchDecryptedBookBytes(session, fingerprint, (info) => {
                if (isCancelled) return;
                if (info.phase === "decrypt") {
                  setLoadingProgress(65);
                  setLoadingMessage("বই ডিক্রিপ্ট হচ্ছে...");
                  return;
                }
                if (info.percent !== null && info.totalBytes > 0) {
                  const mbLoaded = (info.loadedBytes / (1024 * 1024)).toFixed(1);
                  const mbTotal = (info.totalBytes / (1024 * 1024)).toFixed(1);
                  setLoadingProgress(34 + Math.round(info.percent * 0.30));
                  setLoadingMessage(`বই ডাউনলোড হচ্ছে... (${mbLoaded} / ${mbTotal} MB)`);
                }
              });
              if (isCancelled) return;
              doc = await openPdfFromBytes(plainBytes);
            }

            // Auto-save encrypted copy in background on first online load (respects explicit user delete)
            if (!isCancelled && !isSample && !isAdminPreview && doc) {
              const activeDoc = doc;
              void ensureAutoSavedRef.current({
                getPlaintextBytes: async () => {
                  if (pdfBytesRef.current) return pdfBytesRef.current;
                  try {
                    const data = await activeDoc.getData();
                    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
                    pdfBytesRef.current = bytes;
                    return bytes;
                  } catch {
                    const bytes = await fetchDecryptedBookBytes(session, fingerprint);
                    pdfBytesRef.current = bytes;
                    return bytes;
                  }
                },
                fileIdOverride: session.fileId || fileId,
                titleOverride: titleRef.current,
                readerIdentity: session.readerIdentity || "",
                forensicMeta: session.forensicMeta || null,
                watermarkText: watermarkTextRef.current,
                fingerprint,
              });
            }
          } catch (onlineErr) {
            if (!isAdminPreview) {
              const offlineBook = await getOfflineBook({ ebookId, fileId, isSample, fingerprint });
              if (offlineBook) {
                setIsOfflineLoad(true);
                setReaderIdentity(offlineBook.readerIdentity || "");
                setForensicMeta(offlineBook.forensicMeta || null);
                setIsOfflinePlayback(true);
                setLoadingProgress(60);
                setLoadingMessage("অফলাইন ভল্ট থেকে বইটি খোলা হচ্ছে...");
                doc = await openPdfFromBytes(offlineBook.bytes);
              } else {
                throw onlineErr;
              }
            } else {
              throw onlineErr;
            }
          }
        }

        if (isCancelled) return;

        setLoadingProgress(84);
        setLoadingMessage(`মোট ${doc.numPages}টি পৃষ্ঠা প্রস্তুত হচ্ছে...`);
        setLoadingDetail("প্রথম পৃষ্ঠা ও সূচিপত্র বিল্ড করা হচ্ছে — প্রায় প্রস্তুত!");
        setPdfDoc(doc);
        setTotalPages(doc.numPages);

        // Read first page dimensions for aspect ratio baseline
        try {
          const firstPage = await doc.getPage(1);
          const vp = firstPage.getViewport({ scale: 1.0 });
          firstPageDimRef.current = { width: vp.width, height: vp.height };

          if (typeof window !== "undefined" && (window.innerWidth < 768 || isFitWidthRef.current)) {
            const containerWidth = scrollContainerRef.current?.clientWidth || window.innerWidth;
            const padding = containerWidth < 768 ? 12 : 44;
            const availableWidth = Math.max(240, containerWidth - padding);
            const computed = parseFloat((availableWidth / vp.width).toFixed(2));
            const safeScale = Math.max(0.35, Math.min(3.0, computed));
            setScale(safeScale);
            setIsFitWidth(true);
          }
        } catch {}

        // 5. Extract outline (Bookmarks) & detect Master/Chapter TOC pages
        try {
          const rawOutline = await doc.getOutline();
          const items: TocItem[] = [];

          if (rawOutline && rawOutline.length > 0) {
            for (let i = 0; i < rawOutline.length; i++) {
              const node = rawOutline[i];
              const pNum = node.dest ? await resolveDestinationPage(doc, node.dest) : null;
              const subItems: TocItem[] = [];
              if (node.items && node.items.length > 0) {
                for (let j = 0; j < node.items.length; j++) {
                  const subNode = node.items[j];
                  const subP = subNode.dest ? await resolveDestinationPage(doc, subNode.dest) : null;
                  subItems.push({
                    id: `toc-${i}-${j}`,
                    title: subNode.title,
                    pageNumber: subP,
                  });
                }
              }
              items.push({
                id: `toc-${i}`,
                title: node.title,
                pageNumber: pNum,
                items: subItems,
              });
            }
          }

          // Check named destinations for Master TOC and Chapter TOC
          try {
            const masterTocP = await resolveDestinationPage(doc, "master-toc");
            if (masterTocP) setMasterTocPage(masterTocP);

            const chTocP =
              (await resolveDestinationPage(doc, "c1-masterTocSection")) ||
              (await resolveDestinationPage(doc, "c1-toc-type-1"));
            if (chTocP) setChapterTocPage(chTocP);
          } catch {}

          if (!isCancelled) {
            setOutline(items);
          }
        } catch (tocErr) {
          console.warn("TOC outline extraction note:", tocErr);
        }
        if (!isCancelled) {
          setLoadingProgress(96);
          setLoadingMessage("বই সম্পূর্ণ প্রস্তুত হচ্ছে...");
        }
      } catch (err: any) {
        if (!isCancelled) {
          console.error("Reader initialization error:", err);
          setErrorMessage(err.message || "ই-বুকটি লোড করা সম্ভব হয়নি।");
        }
      } finally {
        if (!isCancelled) {
          setLoadingProgress(100);
          setLoadingDoc(false);
        }
      }
    }

    if (ebookId) {
      initializeSecureStream();
    }

    return () => {
      isCancelled = true;
    };
  }, [ebookId, fileId, isSample, isAdminPreview, setTotalPages, setIsOfflinePlayback, reloadNonce]);

  // Clear LRU canvas pool when switching books or unmounting
  useEffect(() => {
    if (!pdfDoc) return;
    return () => {
      clearPdfPagePool(pdfDoc);
    };
  }, [pdfDoc]);

  // Pre-render adjacent +/-2 pages into LRU canvas pool for zero-spinner scrolling & flipping
  useEffect(() => {
    if (!pdfDoc || loadingDoc) return;
    let cancelled = false;
    const step = layoutMode === "spread" && isDesktopViewport ? 2 : 1;
    const targets = [
      currentPage + step,
      currentPage - step,
      currentPage + step * 2,
      currentPage - step * 2,
    ].filter((p, idx, arr) => p >= 1 && p <= totalPages && arr.indexOf(p) === idx);

    const timer = setTimeout(() => {
      warmPdfPagesPool(
        pdfDoc,
        targets,
        { scale, theme, crispVector },
        () => cancelled
      );
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pdfDoc, loadingDoc, currentPage, totalPages, scale, theme, crispVector, layoutMode, isDesktopViewport]);

  // Restore saved reading page once pdfDoc finishes loading and page elements mount
  useEffect(() => {
    if (!pdfDoc || loadingDoc || !pendingInitialPageRef.current) return;
    const targetPage = Math.min(totalPages, Math.max(1, pendingInitialPageRef.current));
    const timer = setTimeout(() => {
      const el = document.getElementById(`pdf-page-${targetPage}`);
      if (el) {
        isNavigatingRef.current = true;
        el.scrollIntoView({ behavior: "auto", block: "start" });
        setCurrentPage(targetPage);
        pendingInitialPageRef.current = null;
        setTimeout(() => {
          isNavigatingRef.current = false;
        }, 500);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [pdfDoc, loadingDoc, totalPages, setCurrentPage]);

  // Active page detection via IntersectionObserver on continuous scroll
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !pdfDoc || loadingDoc || layoutMode !== "vertical") return;

    const pageElements = container.querySelectorAll("[data-page-number]");
    if (pageElements.length === 0) return;

    let timeoutId: NodeJS.Timeout;

    const detectActivePageByOverlap = () => {
      if (isNavigatingRef.current || pendingInitialPageRef.current !== null) return;
      const cRect = container.getBoundingClientRect();
      let bestPage: number | null = null;
      let bestOverlap = 0;
      pageElements.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const overlap = Math.max(
          0,
          Math.min(rect.bottom, cRect.bottom) - Math.max(rect.top, cRect.top + 48)
        );
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          const p = el.getAttribute("data-page-number");
          if (p) bestPage = parseInt(p, 10);
        }
      });
      if (bestPage !== null && !isNaN(bestPage) && bestPage !== currentPage) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
          setCurrentPage(bestPage!);
        }, 120);
      }
    };

    const observer = new IntersectionObserver(
      () => {
        detectActivePageByOverlap();
      },
      {
        root: container,
        threshold: [0.05, 0.25, 0.5, 0.75],
      }
    );

    pageElements.forEach((el) => observer.observe(el));
    container.addEventListener("scroll", detectActivePageByOverlap, { passive: true });

    return () => {
      clearTimeout(timeoutId);
      observer.disconnect();
      container.removeEventListener("scroll", detectActivePageByOverlap);
    };
  }, [pdfDoc, loadingDoc, currentPage, setCurrentPage, layoutMode]);

  // Allowed Keyboard Navigation (delegated from unified capture-phase DRM shield)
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

      if (key === "escape" && !isHudVisible) {
        setIsHudVisible(true);
      }

      const isInputFocused =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement;
      if (!isInputFocused && (layoutMode === "flip" || layoutMode === "spread")) {
        if (key === "arrowright" || key === "pagedown" || (key === " " && !e.shiftKey && !isReadingMode)) {
          e.preventDefault();
          stepPage(1);
          return;
        } else if (key === "arrowleft" || key === "pageup" || (key === " " && e.shiftKey && !isReadingMode)) {
          e.preventDefault();
          stepPage(-1);
          return;
        }
      }

      if (!isInputFocused && scrollContainerRef.current) {
        if (key === "arrowdown") {
          scrollContainerRef.current.scrollBy({ top: 120, behavior: "smooth" });
        } else if (key === "arrowup") {
          scrollContainerRef.current.scrollBy({ top: -120, behavior: "smooth" });
        } else if (key === "pagedown" || (key === " " && !e.shiftKey)) {
          scrollContainerRef.current.scrollBy({
            top: scrollContainerRef.current.clientHeight * 0.85,
            behavior: "smooth",
          });
        } else if (key === "pageup" || (key === " " && e.shiftKey)) {
          scrollContainerRef.current.scrollBy({
            top: -scrollContainerRef.current.clientHeight * 0.85,
            behavior: "smooth",
          });
        } else if (key === "home") {
          scrollToPage(1, true);
        } else if (key === "end") {
          scrollToPage(totalPages, true);
        }
      }
    };
  }, [totalPages, scrollToPage, stepPage, layoutMode, isReadingMode, isHudVisible]);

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

    const scrollContainer = scrollContainerRef.current;
    if (!scrollContainer) return;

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
        const atBottom =
          scrollContainer.scrollTop + scrollContainer.clientHeight >= scrollContainer.scrollHeight - 4;
        if (atBottom) {
          setIsReadingPlaying(false);
          return;
        }
        scrollContainer.scrollTop += intScroll;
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

  // Theme definitions
  const themeClasses = {
    dark: "bg-slate-950 text-slate-100",
    light: "bg-slate-100 text-slate-900",
    sepia: "bg-[#F4ECE1] text-[#3E2723]",
    ash: "bg-[#E6EAEF] text-slate-900",
    sage: "bg-[#DFECE3] text-slate-900",
  }[theme];

  const canvasContainerBg = {
    dark: "bg-slate-900",
    light: "bg-[#e2e8f0]",
    sepia: "bg-[#EBDDC8]",
    ash: "bg-[#DCE1E8]",
    sage: "bg-[#D2E1D7]",
  }[theme];

  const leftSpreadPage =
    layoutMode === "spread" && isDesktopViewport
      ? currentPage % 2 === 1
        ? currentPage
        : Math.max(1, currentPage - 1)
      : currentPage;

  const visiblePageNumbers =
    layoutMode === "vertical"
      ? Array.from({ length: totalPages }, (_, i) => i + 1)
      : layoutMode === "spread" && isDesktopViewport
      ? leftSpreadPage + 1 <= totalPages
        ? [leftSpreadPage, leftSpreadPage + 1]
        : [leftSpreadPage]
      : [currentPage];

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => {
        if (isDrmActive) e.preventDefault();
      }}
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden ${isDrmActive ? "select-none" : ""} ${themeClasses}`}
      style={isDrmActive ? { userSelect: "none", WebkitUserSelect: "none" } : undefined}
    >
      {/* Strict Print & Screen Guard CSS (enforced when DRM shield is active) */}
      {isDrmActive && (
        <style
          dangerouslySetInnerHTML={{
            __html: `
              @media print {
                body, html, #reader-root, canvas, div, main, header, footer {
                  display: none !important;
                  visibility: hidden !important;
                }
              }
              .drm-blackout-active main,
              .drm-blackout-active canvas,
              .drm-blackout-active [id^="pdf-page-"] {
                display: none !important;
                visibility: hidden !important;
                opacity: 0 !important;
                filter: blur(50px) !important;
              }
            `,
          }}
        />
      )}

      {/* 1. Immersive Auto-Hiding Mobile-First Top Header Toolbar */}
      <ReaderHeaderBar
        title={title}
        formatLabel="PDF"
        isSample={isSample}
        isAdminPreview={isAdminPreview}
        isHudVisible={isHudVisible}
        currentPage={currentPage}
        totalPages={totalPages}
        onClose={onClose}
        onBuyNow={onBuyNow}
        onOpenToc={() => setIsTocOpen(true)}
        onJumpMasterToc={() => scrollToPage(masterTocPage, true)}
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
        crispVector={crispVector}
        onToggleCrispVector={toggleCrispVector}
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
        hasActiveMobileBadges={warmth > 0 || isSavedOffline || isPenActive || isFitWidth}
        readingPercentage={readingPercentage}
      />

      {/* 2. Main Document Viewport (Scroll / Swipe Flip / Two-Page Spread + Tap HUD) */}
      <main
        ref={scrollContainerRef}
        tabIndex={0}
        data-drm-protected={isDrmActive ? "true" : "false"}
        onClick={handleViewportClick}
        className={`reader-secure-content relative flex-1 w-full h-full overflow-y-auto overflow-x-auto overscroll-contain touch-pan-x touch-pan-y ${canvasContainerBg} scroll-smooth focus:outline-none`}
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
        {(layoutMode === "flip" || layoutMode === "spread") && !loadingDoc && !errorMessage && pdfDoc && (
          <>
            <button
              onClick={(e) => {
                e.stopPropagation();
                stepPage(-1);
              }}
              disabled={currentPage <= 1}
              title="পূর্ববর্তী পৃষ্ঠা (Left Arrow)"
              className="hidden md:flex fixed left-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-slate-900/65 hover:bg-slate-900/95 border border-slate-700/70 text-slate-200 disabled:opacity-20 transition shadow-xl backdrop-blur-sm"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                stepPage(1);
              }}
              disabled={visiblePageNumbers[visiblePageNumbers.length - 1] >= totalPages}
              title="পরবর্তী পৃষ্ঠা (Right Arrow)"
              className="hidden md:flex fixed right-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-slate-900/65 hover:bg-slate-900/95 border border-slate-700/70 text-slate-200 disabled:opacity-20 transition shadow-xl backdrop-blur-sm"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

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

        {loadingDoc ? (
          <ReaderLoadingOverlay
            loadingMessage={loadingMessage}
            detailMessage={loadingDetail}
            progress={loadingProgress}
            isOffline={isOfflineLoad}
            isFirstTimeLoad={isFirstTimeLoad}
            subtitle="বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।"
            overlayMode="full"
            stages={[
              {
                label: "লাইসেন্স",
                done: loadingProgress >= 20,
                active: loadingProgress < 20,
              },
              {
                label: isOfflineLoad ? "অফলাইন রিড" : "ডাউনলোড ও স্ট্রিম",
                done: loadingProgress >= 75,
                active: loadingProgress >= 20 && loadingProgress < 75,
              },
              {
                label: "ফন্ট ও পেজ বিল্ড",
                done: loadingProgress >= 98,
                active: loadingProgress >= 75 && loadingProgress < 98,
              },
            ]}
            onRetry={() => setReloadNonce((n) => n + 1)}
            onCancel={onClose}
          />
        ) : errorMessage ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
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
        ) : pdfDoc ? (
          <div
            ref={pagesWrapperRef}
            className={`w-full min-w-full px-1 sm:px-4 pt-16 pb-32 sm:pb-24 ${
              layoutMode === "vertical"
                ? "flex flex-col items-center gap-3 sm:gap-8"
                : layoutMode === "spread" && isDesktopViewport
                ? "min-h-full flex flex-row items-start justify-center gap-5"
                : "min-h-full flex flex-col items-center justify-center"
            }`}
          >
            {visiblePageNumbers.map((pageNum) => (
              <PdfPageItem
                key={pageNum}
                pageNumber={pageNum}
                pdfDoc={pdfDoc}
                scale={scale}
                theme={theme}
                brightness={brightness}
                pdfDarkInvert={pdfDarkInvert}
                eager={layoutMode !== "vertical" || Math.abs(pageNum - currentPage) <= 1}
                crispVector={crispVector}
                searchQuery={searchQuery}
                onNavigate={(destPage) => scrollToPage(destPage, true)}
                defaultAspect={
                  firstPageDimRef.current.height / (firstPageDimRef.current.width || 595)
                }
                watermarkMode={activeWatermarkMode}
                heavyWatermarkLines={heavyWatermarkLines}
              />
            ))}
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
        layoutMode={layoutMode}
        watermarkText={watermarkText}
        onNavigatePage={(p) => scrollToPage(p, true)}
        onStepPage={stepPage}
        onOpenThumbnails={() => setIsThumbnailsOpen(true)}
        onJumpToToc={() => scrollToPage(chapterTocPage, true)}
        onToggleFullscreen={toggleFullscreen}
        isHtml={false}
        theme={theme}
        onCycleTheme={cycleTheme}
        isFitWidth={isFitWidth}
        onToggleFitWidth={toggleFitWidth}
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
          <ReaderLayoutToggle
            layoutMode={layoutMode}
            onChangeLayoutMode={updateLayoutMode}
          />
        }
        rightControls={
          <>
            <Button
              variant={isFitWidth ? "default" : "outline"}
              size="sm"
              onClick={toggleFitWidth}
              className={`text-xs h-8 px-2 rounded-lg transition font-medium flex items-center gap-1 ${
                isFitWidth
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
              className={`text-xs h-8 px-2 rounded-lg transition font-medium flex items-center gap-1 ${
                isReadingMode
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
                onClick={() => applyManualPdfScale((s) => s - 0.15)}
                title="জুম কমান"
                disabled={scale <= 0.35}
                className="p-1.5 rounded-md text-slate-400 hover:text-white transition disabled:opacity-30"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => applyManualPdfScale(1.15)}
                title="জুম রিসেট (১১৫%)"
                className="text-[11px] text-slate-300 hover:text-white px-1.5 font-mono"
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                onClick={() => applyManualPdfScale((s) => s + 0.15)}
                title="জুম বাড়ান"
                disabled={scale >= 3.0}
                className="p-1.5 rounded-md text-slate-400 hover:text-white transition disabled:opacity-30"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="items-center bg-slate-900 rounded-lg p-0.5 border border-slate-800 hidden md:flex">
              <button
                onClick={() => updateTheme("dark")}
                title="ডার্ক মোড"
                className={`p-1.5 rounded-md transition ${
                  theme === "dark" ? "bg-slate-800 text-sky-400" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => updateTheme("sepia")}
                title="সেপিয়া মোড"
                className={`p-1.5 rounded-md transition ${
                  theme === "sepia" ? "bg-amber-900/40 text-amber-300" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span className="text-xs font-bold leading-none px-0.5">S</span>
              </button>
              <button
                onClick={() => updateTheme("ash")}
                title="অ্যাশ থিম (চোখের আরামদায়ক ধূসর)"
                className={`p-1.5 rounded-md transition flex items-center justify-center ${
                  theme === "ash" ? "bg-slate-700 ring-1 ring-slate-300" : "hover:bg-slate-800"
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-[#CBD5E1] border border-slate-400 block" />
              </button>
              <button
                onClick={() => updateTheme("sage")}
                title="আই-কেয়ার থিম (আলো-নিরোধক সবুজ)"
                className={`p-1.5 rounded-md transition flex items-center justify-center ${
                  theme === "sage" ? "bg-emerald-950 ring-1 ring-emerald-400" : "hover:bg-slate-800"
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-[#C7DFCE] border border-emerald-500 block" />
              </button>
              <button
                onClick={() => updateTheme("light")}
                title="লাইট মোড"
                className={`p-1.5 rounded-md transition ${
                  theme === "light" ? "bg-slate-700 text-amber-300" : "text-slate-400 hover:text-slate-200"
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
              isHtml={false}
              pdfDarkInvert={pdfDarkInvert}
              onTogglePdfDarkInvert={togglePdfDarkInvert}
              placement="bottom"
            />
          </>
        }
      />

      {/* Reading Mode Floating Speed Control Bar */}
      {isReadingMode && (
        <div
          className={`fixed ${
            isHudVisible ? "bottom-32 sm:bottom-24" : "bottom-5"
          } left-1/2 -translate-x-1/2 z-40 w-[92vw] max-w-md sm:w-auto flex items-center justify-between sm:justify-start gap-2 sm:gap-3 bg-slate-900/95 border border-indigo-500/40 backdrop-blur-md px-3 sm:px-4 py-2 rounded-2xl shadow-2xl text-slate-100 animate-in fade-in slide-in-from-bottom-3 duration-200 transition-all`}
        >
          {/* Play / Pause Toggle Button */}
          <button
            onClick={() => setIsReadingPlaying((p) => !p)}
            className={`p-2 rounded-xl transition flex items-center justify-center ${
              isReadingPlaying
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
            className={`text-[10px] px-2 py-1 rounded-md transition font-medium hidden sm:inline-block ${
              readingSpeed === 0.2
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

      {/* 3.5. Shared Mobile & Tablet Settings Sheet */}
      <ReaderSettingsSheet
        isOpen={isMobileSettingsOpen}
        onClose={() => setIsMobileSettingsOpen(false)}
        formatLabel="PDF"
        scale={scale}
        isFitWidth={isFitWidth}
        minScale={0.35}
        maxScale={3.0}
        zoomStepLabel="-15%"
        onZoomOut={() => applyManualPdfScale((s) => s - 0.15)}
        onZoomIn={() => applyManualPdfScale((s) => s + 0.15)}
        onResetZoom={() => applyManualPdfScale(1.0)}
        onToggleFitWidth={() => {
          setScale(calculateFitWidthScale());
          setIsFitWidth(true);
          updatePreference({ pdfFitWidth: true });
        }}
        theme={theme}
        onChangeTheme={updateTheme}
        brightness={brightness}
        onChangeBrightness={updateBrightness}
        warmth={warmth}
        onChangeWarmth={updateWarmth}
        pdfDarkInvert={pdfDarkInvert}
        onTogglePdfDarkInvert={togglePdfDarkInvert}
        layoutMode={layoutMode}
        onChangeLayoutMode={updateLayoutMode}
        isHtml={false}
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
        onJumpMasterToc={() => scrollToPage(masterTocPage, true)}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenNotesHub={() => setIsNotesOpen(true)}
        isAiOpen={isAiOpen}
        onToggleAi={toggleAiDrawer}
        isTtsOpen={isTtsOpen}
        onToggleTts={() => setIsTtsOpen((v) => !v)}
        isPenActive={isPenActive}
        onTogglePen={() => setIsPenActive((v) => !v)}
        crispVector={crispVector}
        onToggleCrispVector={toggleCrispVector}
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
        getPageText={getCurrentPdfPageText}
        getReadableContent={getPdfReadableContent}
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
        onNavigate={(destPage) => scrollToPage(destPage, true)}
        masterTocPage={masterTocPage}
        chapterTocPage={chapterTocPage}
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
        onJumpToPage={(destPage) => scrollToPage(destPage, true)}
        extractAllPagesText={extractAllPdfPagesText}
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
        onJumpToPage={(destPage) => scrollToPage(destPage, true)}
        getCurrentPageSnippet={getCurrentPdfPageText}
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
        onJumpToPage={(destPage) => scrollToPage(destPage, true)}
        onAddStudyNote={addStudyNote}
        onNotify={showToast}
      />

      {/* 4.5. PDF Page Thumbnail Preview Grid Drawer */}
      <PageThumbnailsDrawer
        isOpen={isThumbnailsOpen}
        onClose={() => setIsThumbnailsOpen(false)}
        totalPages={totalPages}
        currentPage={currentPage}
        onSelectPage={(destPage) => scrollToPage(destPage, true)}
        pdfDoc={pdfDoc}
        theme={theme}
        pdfDarkInvert={pdfDarkInvert}
      />

      {/* 5. Synchronous Zero-Delay Screen Capture & Window Inactivity Privacy Curtain */}
      <DrmPrivacyCurtain
        isActive={isPrivacyMaskActive}
        reason={blackoutReason}
        onRestore={() => restoreView(true)}
      />
    </div>
  );
};

export default CanvasReader;
