"use client";

import { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import {
  detectClientEnvironment,
  postClearUserCacheToSw,
  trackAppDistributionEvent,
} from "./device-detection";

const STANDALONE_TRACK_KEY = "porasuna_pwa_standalone_tracked";

/**
 * Registers the security-hardened Service Worker (`/sw.js`), handles safe
 * app updates with user confirmation, purges runtime caches on logout, and
 * records standalone launches once per session without storing PII.
 */
export function PwaManager() {
  const { language } = useLanguage();
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const env = detectClientEnvironment();
    if (env.isStandalone) {
      try {
        if (!sessionStorage.getItem(STANDALONE_TRACK_KEY)) {
          sessionStorage.setItem(STANDALONE_TRACK_KEY, "1");
          trackAppDistributionEvent({
            event_type: "PWA_STANDALONE_LAUNCH",
            platform: env.os.toUpperCase() as "ANDROID" | "IOS" | "DESKTOP" | "OTHER",
            device_category: env.deviceCategory,
            browser_family: env.browser,
          });
        }
      } catch {
        // Ignore storage restrictions.
      }
    }

    if (!("serviceWorker" in navigator)) return;
    const isSecureOrLocal =
      window.isSecureContext ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (!isSecureOrLocal) return;

    let cancelled = false;

    const registerSw = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });

        if (!cancelled && reg.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(reg.waiting);
        }

        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (
              !cancelled &&
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setWaitingWorker(installing);
            }
          });
        });

        // Periodically check for updated static shell without aggressively reloading.
        void reg.update().catch(() => {});
      } catch {
        // Non-fatal in private browsing modes or restricted WebViews.
      }
    };

    void registerSw();

    let refreshing = false;
    const handleControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

    const handleAuthChange = () => {
      try {
        const hasToken =
          Boolean(localStorage.getItem("access_token")) ||
          Boolean(sessionStorage.getItem("access_token"));
        if (!hasToken) {
          void postClearUserCacheToSw();
        }
      } catch {
        // Ignore storage restrictions.
      }
    };
    window.addEventListener("authchange", handleAuthChange);

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      window.removeEventListener("authchange", handleAuthChange);
    };
  }, []);

  if (!waitingWorker) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 rounded-2xl bg-slate-900 text-white border border-emerald-500/40 shadow-2xl p-3.5 flex items-center gap-3"
    >
      <div className="h-9 w-9 rounded-xl bg-emerald-600/25 flex items-center justify-center shrink-0">
        <RefreshCw className="h-4 w-4 text-emerald-300" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold leading-snug">
          {language === "en" ? "New version available" : "নতুন আপডেট পাওয়া গেছে"}
        </p>
        <p className="text-[11px] text-slate-300">
          {language === "en"
            ? "Refresh to apply the latest improvements."
            : "সর্বশেষ উন্নতি পেতে রিলোড করুন।"}
        </p>
      </div>
      <button
        type="button"
        onClick={() => waitingWorker.postMessage({ type: "SKIP_WAITING" })}
        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 transition"
      >
        {language === "en" ? "Update" : "আপডেট"}
      </button>
      <button
        type="button"
        aria-label={language === "en" ? "Dismiss" : "বন্ধ করুন"}
        onClick={() => setWaitingWorker(null)}
        className="text-slate-400 hover:text-white p-1 shrink-0"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
