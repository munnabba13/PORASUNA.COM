"use client";

import { useEffect, useRef, useState, useCallback, RefObject } from "react";
import { checkIsAdminOrStaff } from "@/lib/reader-auth";

export type DrmBlackoutReason =
  | "blur"
  | "visibility_hidden"
  | "pagehide"
  | "printscreen"
  | "os_snip_hotkey"
  | "blocked_shortcut"
  | "three_finger_touch"
  | "system_gesture_cancel"
  | "before_print"
  | "copy_attempt"
  | "screen_capture";

interface UseReaderDrmShieldOptions {
  /** Primary protected viewport element (scroll container for PDF, wrapper/iframe for HTML) */
  protectedContentRef?: RefObject<HTMLElement | null>;
  /** Optional same-origin iframe ref (for HtmlReader) */
  iframeRef?: RefObject<HTMLIFrameElement | null>;
  /** Extra keydown handler (e.g. arrow keys / spacebar) invoked when key isn't blocked by DRM */
  onAllowedKeyDown?: (e: KeyboardEvent) => void;
  /** Explicit admin preview / staff mode flag */
  isAdminPreview?: boolean;
  /** Enable or disable shield (always true for regular student DRM readers, false for admin/staff) */
  enabled?: boolean;
}

const CLIPBOARD_WARNING_TEXT =
  "কপিরাইট আইন অনুযায়ী এই কনটেন্টের স্ক্রিনশট, ছবি বা টেক্সট কপি সম্পূর্ণ নিষিদ্ধ।";

const CAPTURE_CLIPBOARD_REASONS = new Set<DrmBlackoutReason>([
  "printscreen",
  "os_snip_hotkey",
  "blocked_shortcut",
  "three_finger_touch",
  "system_gesture_cancel",
  "copy_attempt",
  "screen_capture",
]);

/**
 * Unified Zero-Delay DRM Anti-Screenshot & Privacy Curtain Hook.
 * Synchronously toggles `drm-blackout-active` CSS classes and inline styles across
 * both the parent document and any same-origin reader iframe before React reconciles.
 */
export function useReaderDrmShield({
  protectedContentRef,
  iframeRef,
  onAllowedKeyDown,
  isAdminPreview = false,
  enabled: initialEnabled = true,
}: UseReaderDrmShieldOptions) {
  // Check if admin/staff to exempt them completely from blackout and hotkey interception
  const isPrivilegedStaff = checkIsAdminOrStaff(isAdminPreview);
  const enabled = initialEnabled && !isPrivilegedStaff;

  const [isPrivacyMaskActive, setIsPrivacyMaskActive] = useState<boolean>(false);
  const [blackoutReason, setBlackoutReason] = useState<DrmBlackoutReason>("blur");

  const isPrivacyActiveRef = useRef<boolean>(false);
  const lockUntilRef = useRef<number>(0);
  const lastReasonRef = useRef<DrmBlackoutReason>("blur");
  const timedRestoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMultiTouchTimeRef = useRef<number>(0);
  const activePointersRef = useRef<Set<number>>(new Set());
  const onAllowedKeyDownRef = useRef(onAllowedKeyDown);
  onAllowedKeyDownRef.current = onAllowedKeyDown;

  const isReaderFocused = useCallback((): boolean => {
    if (typeof document === "undefined") return true;
    if (document.hidden) return false;
    if (document.hasFocus()) return true;
    try {
      const iframeDoc =
        iframeRef?.current?.contentDocument || iframeRef?.current?.contentWindow?.document;
      if (iframeDoc && typeof iframeDoc.hasFocus === "function" && iframeDoc.hasFocus()) {
        return true;
      }
    } catch {}
    return false;
  }, [iframeRef]);

  const applySyncDomLock = useCallback(
    (locked: boolean) => {
      if (typeof document !== "undefined") {
        if (locked) {
          document.body.classList.add("drm-blackout-active");
          document.documentElement.classList.add("drm-blackout-active");
        } else {
          document.body.classList.remove("drm-blackout-active");
          document.documentElement.classList.remove("drm-blackout-active");
        }
      }

      const contentEl = protectedContentRef?.current;
      if (contentEl) {
        if (locked) {
          contentEl.style.filter = "blur(80px)";
          contentEl.style.opacity = "0";
          contentEl.style.visibility = "hidden";
        } else {
          contentEl.style.removeProperty("filter");
          contentEl.style.removeProperty("opacity");
          contentEl.style.removeProperty("visibility");
        }
      }

      try {
        const iframeEl = iframeRef?.current;
        if (iframeEl) {
          if (locked) {
            iframeEl.style.filter = "blur(80px)";
            iframeEl.style.opacity = "0";
            iframeEl.style.visibility = "hidden";
          } else {
            iframeEl.style.removeProperty("filter");
            iframeEl.style.removeProperty("opacity");
            iframeEl.style.removeProperty("visibility");
          }
          const iframeDoc = iframeEl.contentDocument || iframeEl.contentWindow?.document;
          if (iframeDoc?.documentElement) {
            if (locked) {
              iframeDoc.documentElement.classList.add("drm-iframe-locked");
              iframeDoc.documentElement.style.visibility = "hidden";
              iframeDoc.documentElement.style.opacity = "0";
            } else {
              iframeDoc.documentElement.classList.remove("drm-iframe-locked");
              iframeDoc.documentElement.style.removeProperty("visibility");
              iframeDoc.documentElement.style.removeProperty("opacity");
            }
          }
        }
      } catch {}
    },
    [protectedContentRef, iframeRef]
  );

  const wipeClipboardQuietly = useCallback(() => {
    const attemptWipe = () => {
      try {
        if (
          typeof navigator !== "undefined" &&
          navigator.clipboard &&
          typeof navigator.clipboard.writeText === "function"
        ) {
          navigator.clipboard.writeText(CLIPBOARD_WARNING_TEXT).catch(() => {});
        }
      } catch {}
    };
    attemptWipe();
    [10, 35, 90, 200, 500, 1000].forEach((ms) => setTimeout(attemptWipe, ms));
  }, []);

  const restoreView = useCallback(
    (force: boolean = false) => {
      if (!force && Date.now() < lockUntilRef.current) {
        return;
      }
      if (!force && !isReaderFocused()) {
        return;
      }
      lockUntilRef.current = 0;
      if (timedRestoreTimerRef.current) {
        clearTimeout(timedRestoreTimerRef.current);
        timedRestoreTimerRef.current = null;
      }
      applySyncDomLock(false);
      isPrivacyActiveRef.current = false;
      setIsPrivacyMaskActive(false);
    },
    [applySyncDomLock, isReaderFocused]
  );

  const triggerBlackout = useCallback(
    (reason: DrmBlackoutReason = "blur", durationMs: number = 0) => {
      if (!enabled) return;

      applySyncDomLock(true);
      isPrivacyActiveRef.current = true;
      lastReasonRef.current = reason;
      setBlackoutReason(reason);
      setIsPrivacyMaskActive(true);

      if (durationMs > 0) {
        const targetUntil = Date.now() + durationMs;
        if (targetUntil > lockUntilRef.current) {
          lockUntilRef.current = targetUntil;
        }
        if (timedRestoreTimerRef.current) {
          clearTimeout(timedRestoreTimerRef.current);
        }
        timedRestoreTimerRef.current = setTimeout(() => {
          timedRestoreTimerRef.current = null;
          if (Date.now() >= lockUntilRef.current && isReaderFocused()) {
            restoreView(false);
          }
        }, durationMs + 50);
      }

      if (CAPTURE_CLIPBOARD_REASONS.has(reason)) {
        wipeClipboardQuietly();
      }
    },
    [enabled, applySyncDomLock, wipeClipboardQuietly, isReaderFocused, restoreView]
  );

  const handleKeyDownCapture = useCallback(
    (e: KeyboardEvent) => {
      if (!enabled) return;
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      const key = e.key ? e.key.toLowerCase() : "";
      const isApplePlatform =
        typeof navigator !== "undefined" &&
        /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");

      const isPrintScreenKey =
        e.key === "PrintScreen" ||
        e.code === "PrintScreen" ||
        e.keyCode === 44 ||
        e.key === "F13" ||
        e.key === "Snapshot";

      // On Windows/Linux, pressing Windows/Meta/OS key is the first key in Win+Shift+S (Snipping Tool)
      // and Win+PrintScreen / Win+G. Blocking synchronously beats the OS screenshot compositor race.
      const isWindowsSnipLauncher =
        !isApplePlatform &&
        (e.key === "Meta" ||
          e.key === "OS" ||
          e.key === "Super" ||
          e.key === "Win" ||
          e.metaKey ||
          e.keyCode === 91 ||
          e.keyCode === 92);

      // macOS screenshot shortcuts: Cmd+Shift+3 / 4 / 5 / 6 / s
      const isMacSnipShortcut =
        isApplePlatform &&
        e.metaKey &&
        e.shiftKey &&
        ["3", "4", "5", "6", "s"].includes(key);

      // Browser/Snipping/DevTools/Save/Print/Copy shortcuts
      const isBlockedBrowserCombo =
        e.key === "F12" ||
        (isCtrlOrCmd && ["p", "s", "c", "u"].includes(key)) ||
        (isCtrlOrCmd && e.shiftKey && ["i", "j", "c", "s", "k"].includes(key));

      if (isPrintScreenKey) {
        e.preventDefault();
        e.stopPropagation();
        triggerBlackout("printscreen", 2500);
        return false;
      }

      if (isWindowsSnipLauncher || isMacSnipShortcut) {
        e.preventDefault();
        e.stopPropagation();
        triggerBlackout("os_snip_hotkey", 2400);
        return false;
      }

      if (isBlockedBrowserCombo) {
        e.preventDefault();
        e.stopPropagation();
        triggerBlackout("blocked_shortcut", 2200);
        return false;
      }

      onAllowedKeyDownRef.current?.(e);
    },
    [enabled, triggerBlackout]
  );

  const handleKeyUpCapture = useCallback(
    (e: KeyboardEvent) => {
      if (!enabled) return;
      if (
        e.key === "PrintScreen" ||
        e.code === "PrintScreen" ||
        e.keyCode === 44 ||
        e.key === "F13" ||
        e.key === "Snapshot"
      ) {
        e.preventDefault();
        e.stopPropagation();
        triggerBlackout("printscreen", 2500);
        return false;
      }
    },
    [enabled, triggerBlackout]
  );

  const handleCopyCapture = useCallback(
    (e: ClipboardEvent) => {
      if (!enabled) return;
      e.preventDefault();
      if (e.clipboardData) {
        try {
          e.clipboardData.clearData();
        } catch {}
      }
      triggerBlackout("copy_attempt", 1600);
    },
    [enabled, triggerBlackout]
  );

  /**
   * Attaches identical DRM listeners inside the HtmlReader same-origin srcDoc iframe.
   * Returns a cleanup function.
   */
  const attachToIframeDocument = useCallback(
    (iframeDoc: Document, iframeWin?: Window | null) => {
      if (!enabled) {
        const onPassThroughKeyDown = (e: KeyboardEvent) => {
          onAllowedKeyDownRef.current?.(e);
        };
        iframeDoc.addEventListener("keydown", onPassThroughKeyDown);
        return () => {
          iframeDoc.removeEventListener("keydown", onPassThroughKeyDown);
        };
      }

      const preventInteractiveBypass = (target: EventTarget | null) =>
        target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

      const onContextMenu = (e: Event) => e.preventDefault();
      const onDragStart = (e: Event) => e.preventDefault();
      const onSelectStart = (e: Event) => {
        if (!preventInteractiveBypass(e.target)) {
          e.preventDefault();
        }
      };

      const onIframeTouchStart = (e: TouchEvent) => {
        if (e.touches.length === 2) {
          lastMultiTouchTimeRef.current = Date.now();
        } else if (e.touches.length >= 3) {
          if (e.cancelable) e.preventDefault();
          e.stopPropagation();
          lastMultiTouchTimeRef.current = Date.now();
          triggerBlackout("three_finger_touch", 2600);
        }
      };

      const onIframeTouchMove = (e: TouchEvent) => {
        if (e.touches.length >= 3) {
          if (e.cancelable) e.preventDefault();
          e.stopPropagation();
          lastMultiTouchTimeRef.current = Date.now();
          triggerBlackout("three_finger_touch", 2600);
        }
      };

      const onIframeTouchCancel = () => {
        if (Date.now() - lastMultiTouchTimeRef.current < 450) {
          triggerBlackout("system_gesture_cancel", 2200);
        }
      };

      const onIframePointerDown = (e: PointerEvent) => {
        if (e.pointerType === "touch") {
          activePointersRef.current.add(e.pointerId);
          if (activePointersRef.current.size >= 2) {
            lastMultiTouchTimeRef.current = Date.now();
          }
          if (activePointersRef.current.size >= 3) {
            e.preventDefault();
            e.stopPropagation();
            triggerBlackout("three_finger_touch", 2600);
          }
        }
      };

      const onIframePointerEnd = (e: PointerEvent) => {
        activePointersRef.current.delete(e.pointerId);
      };

      const onIframeBlur = () => {
        setTimeout(() => {
          if (!isReaderFocused()) {
            triggerBlackout("blur");
          }
        }, 15);
      };

      const onIframeFocus = () => {
        restoreView(false);
      };

      iframeDoc.addEventListener("contextmenu", onContextMenu);
      iframeDoc.addEventListener("dragstart", onDragStart);
      iframeDoc.addEventListener("selectstart", onSelectStart);
      iframeDoc.addEventListener("keydown", handleKeyDownCapture, { capture: true, passive: false });
      iframeDoc.addEventListener("keyup", handleKeyUpCapture, { capture: true, passive: false });
      iframeDoc.addEventListener("copy", onIframeCopyCapture);
      iframeDoc.addEventListener("cut", onIframeCopyCapture);
      iframeDoc.addEventListener("touchstart", onIframeTouchStart, { capture: true, passive: false });
      iframeDoc.addEventListener("touchmove", onIframeTouchMove, { capture: true, passive: false });
      iframeDoc.addEventListener("touchcancel", onIframeTouchCancel, { capture: true });
      iframeDoc.addEventListener("pointerdown", onIframePointerDown, { capture: true, passive: false });
      iframeDoc.addEventListener("pointerup", onIframePointerEnd, { capture: true });
      iframeDoc.addEventListener("pointercancel", onIframePointerEnd, { capture: true });

      function onIframeCopyCapture(e: ClipboardEvent) {
        handleCopyCapture(e);
      }

      const onIframeBeforePrint = () => {
        triggerBlackout("before_print", 3000);
      };

      const onIframeAfterPrint = () => {
        if (Date.now() >= lockUntilRef.current && isReaderFocused()) {
          restoreView(false);
        }
      };

      if (iframeWin) {
        iframeWin.addEventListener("contextmenu", onContextMenu);
        iframeWin.addEventListener("keydown", handleKeyDownCapture, { capture: true, passive: false });
        iframeWin.addEventListener("keyup", handleKeyUpCapture, { capture: true, passive: false });
        iframeWin.addEventListener("copy", onIframeCopyCapture);
        iframeWin.addEventListener("blur", onIframeBlur);
        iframeWin.addEventListener("focus", onIframeFocus);
        iframeWin.addEventListener("beforeprint", onIframeBeforePrint);
        iframeWin.addEventListener("afterprint", onIframeAfterPrint);
      }

      return () => {
        iframeDoc.removeEventListener("contextmenu", onContextMenu);
        iframeDoc.removeEventListener("dragstart", onDragStart);
        iframeDoc.removeEventListener("selectstart", onSelectStart);
        iframeDoc.removeEventListener("keydown", handleKeyDownCapture, { capture: true } as any);
        iframeDoc.removeEventListener("keyup", handleKeyUpCapture, { capture: true } as any);
        iframeDoc.removeEventListener("copy", onIframeCopyCapture);
        iframeDoc.removeEventListener("cut", onIframeCopyCapture);
        iframeDoc.removeEventListener("touchstart", onIframeTouchStart, { capture: true } as any);
        iframeDoc.removeEventListener("touchmove", onIframeTouchMove, { capture: true } as any);
        iframeDoc.removeEventListener("touchcancel", onIframeTouchCancel, { capture: true } as any);
        iframeDoc.removeEventListener("pointerdown", onIframePointerDown, { capture: true } as any);
        iframeDoc.removeEventListener("pointerup", onIframePointerEnd, { capture: true } as any);
        iframeDoc.removeEventListener("pointercancel", onIframePointerEnd, { capture: true } as any);
        if (iframeWin) {
          iframeWin.removeEventListener("contextmenu", onContextMenu);
          iframeWin.removeEventListener("keydown", handleKeyDownCapture, { capture: true } as any);
          iframeWin.removeEventListener("keyup", handleKeyUpCapture, { capture: true } as any);
          iframeWin.removeEventListener("copy", onIframeCopyCapture);
          iframeWin.removeEventListener("blur", onIframeBlur);
          iframeWin.removeEventListener("focus", onIframeFocus);
          iframeWin.removeEventListener("beforeprint", onIframeBeforePrint);
          iframeWin.removeEventListener("afterprint", onIframeAfterPrint);
        }
      };
    },
    [enabled, handleKeyDownCapture, handleKeyUpCapture, handleCopyCapture, triggerBlackout, restoreView, isReaderFocused]
  );

  // Global window & document capture-phase DRM listeners + focus heartbeat
  useEffect(() => {
    if (!enabled) {
      applySyncDomLock(false);
      setIsPrivacyMaskActive(false);
      isPrivacyActiveRef.current = false;
      const onPassThroughKeyDown = (e: KeyboardEvent) => {
        onAllowedKeyDownRef.current?.(e);
      };
      window.addEventListener("keydown", onPassThroughKeyDown);
      return () => {
        window.removeEventListener("keydown", onPassThroughKeyDown);
      };
    }

    const handleWindowBlur = () => {
      const activeEl = typeof document !== "undefined" ? document.activeElement : null;
      const movingIntoOwnIframe = Boolean(
        iframeRef?.current && activeEl && activeEl === iframeRef.current
      );
      if (movingIntoOwnIframe) return;
      // Grace period: external tools (screenshot, notifications) steal focus briefly.
      // Only blackout if focus is not restored within 650ms AND the page is not hidden.
      if (blurGraceTimerRef.current) clearTimeout(blurGraceTimerRef.current);
      blurGraceTimerRef.current = setTimeout(() => {
        blurGraceTimerRef.current = null;
        if (!isReaderFocused() && document.hidden) {
          triggerBlackout("blur");
        }
      }, 650);
    };

    const handleWindowFocus = () => {
      // Cancel any pending blur grace timer when focus is restored
      if (blurGraceTimerRef.current) {
        clearTimeout(blurGraceTimerRef.current);
        blurGraceTimerRef.current = null;
      }
      restoreView(false);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerBlackout("visibility_hidden");
      } else {
        restoreView(false);
      }
    };

    const handlePageHide = () => {
      triggerBlackout("pagehide");
    };

    const handleBeforePrint = () => {
      triggerBlackout("before_print", 3000);
    };

    const handleTouchStartGlobal = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        lastMultiTouchTimeRef.current = Date.now();
      } else if (e.touches.length >= 3) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        lastMultiTouchTimeRef.current = Date.now();
        triggerBlackout("three_finger_touch", 2600);
      }
    };

    const handleTouchMoveGlobal = (e: TouchEvent) => {
      if (e.touches.length >= 3) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        lastMultiTouchTimeRef.current = Date.now();
        triggerBlackout("three_finger_touch", 2600);
      }
    };

    const handleTouchCancelGlobal = () => {
      if (Date.now() - lastMultiTouchTimeRef.current < 450) {
        triggerBlackout("system_gesture_cancel", 2200);
      }
    };

    const handlePointerDownGlobal = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        activePointersRef.current.add(e.pointerId);
        if (activePointersRef.current.size >= 2) {
          lastMultiTouchTimeRef.current = Date.now();
        }
        if (activePointersRef.current.size >= 3) {
          e.preventDefault();
          e.stopPropagation();
          triggerBlackout("three_finger_touch", 2600);
        }
      }
    };

    const handlePointerEndGlobal = (e: PointerEvent) => {
      activePointersRef.current.delete(e.pointerId);
    };

    const handleSelectStart = (e: Event) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
    };

    const handleContextMenu = (e: Event) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
    };

    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeprint", handleBeforePrint);
    window.addEventListener("keydown", handleKeyDownCapture, { capture: true, passive: false });
    window.addEventListener("keyup", handleKeyUpCapture, { capture: true, passive: false });
    window.addEventListener("copy", handleCopyCapture);
    window.addEventListener("cut", handleCopyCapture);
    window.addEventListener("touchstart", handleTouchStartGlobal, { capture: true, passive: false });
    window.addEventListener("touchmove", handleTouchMoveGlobal, { capture: true, passive: false });
    window.addEventListener("touchcancel", handleTouchCancelGlobal, { capture: true });
    window.addEventListener("pointerdown", handlePointerDownGlobal, { capture: true, passive: false });
    window.addEventListener("pointerup", handlePointerEndGlobal, { capture: true });
    window.addEventListener("pointercancel", handlePointerEndGlobal, { capture: true });
    document.addEventListener("selectstart", handleSelectStart);
    document.addEventListener("contextmenu", handleContextMenu);

    // 120ms focus heartbeat catches silent OS focus steals (e.g. Snipping Tool Delay / Split / Overlay)
    const focusPoll = setInterval(() => {
      if (!isReaderFocused()) {
        // Only trigger blackout from heartbeat when the tab is actually hidden (backgrounded).
        // Pure window-blur without visibility change = external tool (screenshot, notification) —
        // the grace timer in handleWindowBlur already handles that case with a 650ms delay.
        if (!isPrivacyActiveRef.current && document.hidden) {
          triggerBlackout("blur");
        }
      } else if (isPrivacyActiveRef.current && Date.now() >= lockUntilRef.current) {
        restoreView(false);
      }
    }, 120);

    // Best-effort guard against in-page getDisplayMedia capture extensions
    let originalGetDisplayMedia: any = null;
    try {
      if (navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function") {
        originalGetDisplayMedia = navigator.mediaDevices.getDisplayMedia;
        navigator.mediaDevices.getDisplayMedia = async (...args: any[]) => {
          triggerBlackout("screen_capture", 4000);
          return originalGetDisplayMedia.apply(navigator.mediaDevices, args);
        };
      }
    } catch {}

    // Best-effort Chrome/Edge Keyboard Lock in Fullscreen to capture PrintScreen / Meta keys
    const handleFullscreenKeyboardLock = () => {
      try {
        const navAny = navigator as any;
        if (!navAny?.keyboard?.lock) return;
        if (document.fullscreenElement) {
          navAny.keyboard.lock(["PrintScreen", "MetaLeft", "MetaRight"]).catch(() => {});
        } else if (typeof navAny.keyboard.unlock === "function") {
          navAny.keyboard.unlock();
        }
      } catch {}
    };
    document.addEventListener("fullscreenchange", handleFullscreenKeyboardLock);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenKeyboardLock);
      try {
        const navAny = navigator as any;
        navAny?.keyboard?.unlock?.();
      } catch {}
      clearInterval(focusPoll);
      if (timedRestoreTimerRef.current) {
        clearTimeout(timedRestoreTimerRef.current);
      }
      if (blurGraceTimerRef.current) {
        clearTimeout(blurGraceTimerRef.current);
        blurGraceTimerRef.current = null;
      }
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeprint", handleBeforePrint);
      window.removeEventListener("keydown", handleKeyDownCapture, { capture: true } as any);
      window.removeEventListener("keyup", handleKeyUpCapture, { capture: true } as any);
      window.removeEventListener("copy", handleCopyCapture);
      window.removeEventListener("cut", handleCopyCapture);
      window.removeEventListener("touchstart", handleTouchStartGlobal, { capture: true } as any);
      window.removeEventListener("touchmove", handleTouchMoveGlobal, { capture: true } as any);
      window.removeEventListener("touchcancel", handleTouchCancelGlobal, { capture: true } as any);
      window.removeEventListener("pointerdown", handlePointerDownGlobal, { capture: true } as any);
      window.removeEventListener("pointerup", handlePointerEndGlobal, { capture: true } as any);
      window.removeEventListener("pointercancel", handlePointerEndGlobal, { capture: true } as any);
      document.removeEventListener("selectstart", handleSelectStart);
      document.removeEventListener("contextmenu", handleContextMenu);

      try {
        if (originalGetDisplayMedia && navigator.mediaDevices) {
          navigator.mediaDevices.getDisplayMedia = originalGetDisplayMedia;
        }
      } catch {}

      applySyncDomLock(false);
    };
  }, [
    enabled,
    iframeRef,
    isReaderFocused,
    handleKeyDownCapture,
    handleKeyUpCapture,
    handleCopyCapture,
    triggerBlackout,
    restoreView,
    applySyncDomLock,
  ]);

  return {
    isDrmActive: enabled,
    isPrivacyMaskActive,
    blackoutReason,
    triggerBlackout,
    restoreView,
    attachToIframeDocument,
    handleKeyDownCapture,
    handleKeyUpCapture,
    handleCopyCapture,
  };
}
