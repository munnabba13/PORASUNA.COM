"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import type { BrowserFamily } from "@/components/pwa/device-detection";
import {
  APP_DOWNLOAD_PATH,
  buildAndroidReaderDeepLink,
  buildReaderAppLaunchTarget,
} from "./mobile-app-gate";

interface ActiveAndroidReleaseInfo {
  version_name: string;
  file_size_bytes: number;
  min_android_version?: string;
}

interface MobileAppReaderGateProps {
  ebookId: string;
  title: string;
  coverUrl?: string;
  browser: BrowserFamily;
  onClose?: () => void;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function MobileAppReaderGate({
  ebookId,
  title,
  coverUrl,
  browser,
  onClose,
}: MobileAppReaderGateProps) {
  const { language } = useLanguage();
  const isEn = language === "en";

  const [release, setRelease] = useState<ActiveAndroidReleaseInfo | null>(null);
  const [releaseLoaded, setReleaseLoaded] = useState(false);
  const [apkEnabled, setApkEnabled] = useState(true);
  const [launchAttempted, setLaunchAttempted] = useState(false);
  const [showNotInstalledHint, setShowNotInstalledHint] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const apiBase = useMemo(
    () => (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(/\/+$/, ""),
    []
  );

  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://porasuna.com";

  const launchTarget = useMemo(
    () => buildReaderAppLaunchTarget({ ebookId, browser, origin }),
    [ebookId, browser, origin]
  );

  const directSchemeUrl = useMemo(
    () => buildAndroidReaderDeepLink(ebookId),
    [ebookId]
  );

  useEffect(() => {
    let cancelled = false;
    async function loadActiveRelease() {
      try {
        const res = await fetch(`${apiBase}/public/app-distribution`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!cancelled && res.ok && json?.success) {
          const cfg = json.data?.pwa_config;
          setApkEnabled(cfg?.apk_distribution_enabled !== false);
          const rel = json.data?.android_release;
          if (rel && rel.version_name) {
            setRelease({
              version_name: String(rel.version_name),
              file_size_bytes: Number(rel.file_size_bytes || 0),
              min_android_version: rel.min_android_version
                ? String(rel.min_android_version)
                : undefined,
            });
          } else {
            setRelease(null);
          }
        }
      } catch {
        // Non-fatal: buttons still work and link to /download-app
      } finally {
        if (!cancelled) {
          setReleaseLoaded(true);
        }
      }
    }
    void loadActiveRelease();
    return () => {
      cancelled = true;
    };
  }, [apiBase]);

  useEffect(() => {
    const cancelHintIfAppOpened = () => {
      if (document.hidden && fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
        setIsLaunching(false);
      }
    };
    document.addEventListener("visibilitychange", cancelHintIfAppOpened);
    return () => {
      document.removeEventListener("visibilitychange", cancelHintIfAppOpened);
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const handleOpenInApp = () => {
    setLaunchAttempted(true);
    setShowNotInstalledHint(false);
    setIsLaunching(true);

    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
    }

    // If Android switches to the installed app, visibilitychange cancels this timer.
    fallbackTimerRef.current = setTimeout(() => {
      fallbackTimerRef.current = null;
      setIsLaunching(false);
      if (!document.hidden) {
        setShowNotInstalledHint(true);
      }
    }, 1800);

    try {
      window.location.href = launchTarget.url;
    } catch {
      setIsLaunching(false);
      setShowNotInstalledHint(true);
    }
  };

  const sizeLabel = release ? formatFileSize(release.file_size_bytes) : "";
  const hasPublishedApk = apkEnabled && release !== null;
  const isInAppWebView = browser === "inapp";

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950 text-white overflow-y-auto">
      <div className="min-h-full flex flex-col items-center justify-center px-5 py-8 sm:py-12">
        <div className="w-full max-w-md space-y-5">
          {/* Top Brand & Back Row */}
          <div className="flex items-center justify-between">
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{isEn ? "Back" : "ফিরে যান"}</span>
              </button>
            ) : (
              <Link
                href="/library"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{isEn ? "My Library" : "আমার লাইব্রেরি"}</span>
              </Link>
            )}

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{isEn ? "Protected Reader" : "সুরক্ষিত রিডার"}</span>
            </span>
          </div>

          {/* Main Card */}
          <div className="rounded-3xl border border-slate-800 bg-slate-900/95 shadow-2xl p-6 space-y-5">
            {/* Book Identity */}
            <div className="flex items-center gap-3.5">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt={title}
                  className="h-16 w-12 rounded-lg object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <div className="h-14 w-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <Smartphone className="h-7 w-7" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wide">
                  {isEn ? "Open in Android App" : "Android অ্যাপে পড়ুন"}
                </p>
                <h1 className="text-base sm:text-lg font-extrabold text-white leading-snug line-clamp-2 mt-0.5">
                  {title}
                </h1>
              </div>
            </div>

            {/* Why App is Required */}
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isEn
                ? "For screenshot and screen-recording protection, paid e-books on Android must be opened in the official PORASUNA Android app instead of a mobile browser."
                : "স্ক্রিনশট ও স্ক্রিন রেকর্ডিং সুরক্ষার জন্য Android মোবাইলে কেনা বই ব্রাউজারের পরিবর্তে অফিসিয়াল পড়াশুনা অ্যাপে পড়তে হবে।"}
            </p>

            {/* In-App WebView Notice (Facebook / Instagram / etc.) */}
            {isInAppWebView && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                <span>
                  {isEn
                    ? "You are using an in-app browser. If the button below does not open the app, open this link in Chrome or download the APK from below."
                    : "আপনি ইন-অ্যাপ ব্রাউজারে আছেন। নিচের বাটনে অ্যাপ না খুললে Chrome ব্রাউজারে পেজটি খুলুন অথবা সরাসরি APK ডাউনলোড করুন।"}
                </span>
              </div>
            )}

            {/* Primary & Secondary Actions */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleOpenInApp}
                className="w-full py-3.5 px-5 rounded-2xl bg-[#0B836C] hover:bg-emerald-500 active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/30 transition cursor-pointer"
              >
                <ExternalLink className="h-4 w-4" />
                <span>
                  {isLaunching
                    ? isEn
                      ? "Opening PORASUNA App..."
                      : "পড়াশুনা অ্যাপ খোলা হচ্ছে..."
                    : isEn
                    ? "Open in PORASUNA App"
                    : "পড়াশুনা অ্যাপে খুলুন"}
                </span>
              </button>

              <Link
                href={APP_DOWNLOAD_PATH}
                className={`w-full py-3 px-5 rounded-2xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition ${
                  showNotInstalledHint
                    ? "bg-emerald-500/20 border-emerald-400 text-emerald-100 hover:bg-emerald-500/30"
                    : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100"
                }`}
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>
                  {hasPublishedApk
                    ? isEn
                      ? `Download Android App (v${release.version_name}${sizeLabel ? ` • ${sizeLabel}` : ""})`
                      : `Android অ্যাপ ডাউনলোড করুন (v${release.version_name}${sizeLabel ? ` • ${sizeLabel}` : ""})`
                    : isEn
                    ? "Go to App Download Page"
                    : "অ্যাপ ডাউনলোড পেজে যান"}
                </span>
              </Link>
            </div>

            {/* Post-click fallback hint when app didn't open */}
            {showNotInstalledHint && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-[11px] text-emerald-100 leading-relaxed space-y-1.5">
                <p className="font-bold">
                  {isEn ? "App didn't open?" : "অ্যাপ খোলেনি?"}
                </p>
                <p className="text-emerald-200/90">
                  {isEn
                    ? "If PORASUNA isn't installed yet, tap the Download button above to install the official APK. Already installed? Try the direct link:"
                    : "পড়াশুনা অ্যাপ ইনস্টল করা না থাকলে উপরের ডাউনলোড বাটন থেকে অফিসিয়াল APK ইনস্টল করুন। ইনস্টল করা থাকলে সরাসরি চেষ্টা করুন:"}
                </p>
                <a
                  href={directSchemeUrl}
                  className="inline-flex items-center gap-1 underline font-semibold text-emerald-300"
                >
                  <span>{isEn ? "Launch directly (porasuna://)" : "সরাসরি অ্যাপ লঞ্চ করুন"}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            {/* Notice if APK release is not currently published */}
            {releaseLoaded && !hasPublishedApk && !launchAttempted && (
              <p className="text-[11px] text-amber-300/90 text-center leading-relaxed">
                {isEn
                  ? "No active Android APK release is published right now. If you already have the app installed, tap \"Open in PORASUNA App\", or read on a desktop browser."
                  : "বর্তমানে নতুন Android APK রিলিজ প্রকাশ করা নেই। আপনার ফোনে অ্যাপ ইনস্টল করা থাকলে উপরের বাটনে খুলুন, অথবা ডেস্কটপ ব্রাউজার থেকে পড়ুন।"}
              </p>
            )}

            {/* Benefits */}
            <div className="pt-4 border-t border-slate-800 space-y-2 text-[11px] text-slate-400">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {isEn
                    ? "Blocks screenshots and screen recording automatically inside the Android app."
                    : "Android অ্যাপের ভেতরে স্বয়ংক্রিয়ভাবে স্ক্রিনশট ও স্ক্রিন রেকর্ডিং ব্লক থাকে।"}
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {isEn
                    ? "Sign in with the same account — your purchased library, notes, and reading progress stay synced."
                    : "একই অ্যাকাউন্টে লগইন করলেই আপনার কেনা বই, নোট ও পড়ার অগ্রগতি সিঙ্ক থাকবে।"}
                </span>
              </div>
              <div className="flex items-start gap-2">
                <BookOpen className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  {isEn
                    ? "Free samples remain readable in mobile browsers, and full books work on desktop browsers too."
                    : "মোবাইল ব্রাউজারে ফ্রি নমুনা পড়া যাবে, আর কম্পিউটার/ল্যাপটপ ব্রাউজারেও সব বই পড়া যাবে।"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
