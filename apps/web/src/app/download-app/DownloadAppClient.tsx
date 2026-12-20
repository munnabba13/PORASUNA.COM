"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import {
  DetectedClientInfo,
  detectClientEnvironment,
  trackAppDistributionEvent,
} from "@/components/pwa/device-detection";
import { IosInstallGuide } from "@/components/pwa/IosInstallGuide";

interface ActiveAndroidRelease {
  id: string;
  platform: string;
  version_name: string;
  version_code: number;
  download_filename: string;
  file_size_bytes: number;
  sha256_checksum: string;
  mime_type: string;
  min_android_version: string;
  release_notes: string;
  release_notes_en: string;
  download_count: number;
  released_at: string;
  download_url: string;
}

interface PublicPwaConfig {
  enabled: boolean;
  apk_distribution_enabled: boolean;
  show_ios_guide: boolean;
  install_prompt_banner_enabled: boolean;
  app_name: string;
  app_name_en: string;
  short_name: string;
  description: string;
  description_en: string;
  theme_color: string;
  background_color: string;
  display_mode: string;
  android_install_notes: string;
  android_install_notes_en: string;
  ios_install_notes: string;
  ios_install_notes_en: string;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatReleaseDate(iso: string, isEn: boolean): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString(isEn ? "en-GB" : "bn-BD", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function AndroidLogo({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.523 15.3414a.88.88 0 1 1 0-1.76.88.88 0 0 1 0 1.76zm-11.046 0a.88.88 0 1 1 0-1.76.88.88 0 0 1 0 1.76zm11.405-6.02 1.997-3.46a.416.416 0 0 0-.152-.567.416.416 0 0 0-.568.152L17.136 8.95a12.31 12.31 0 0 0-10.272 0L4.841 5.446a.416.416 0 0 0-.568-.152.416.416 0 0 0-.152.567l1.997 3.46C2.688 11.186.343 14.658 0 18.761h24c-.344-4.103-2.688-7.575-6.118-9.44z" />
    </svg>
  );
}

function AppleLogo({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.68-.83 1.14-1.99 1.01-3.15-.98.04-2.17.65-2.87 1.48-.63.72-1.18 1.9-1.03 3.03 1.09.08 2.21-.53 2.89-1.36z" />
    </svg>
  );
}

export function DownloadAppClient() {
  const { language } = useLanguage();
  const isEn = language === "en";

  const [client, setClient] = useState<DetectedClientInfo>({
    os: "desktop",
    deviceCategory: "DESKTOP",
    browser: "other",
    isIosSafari: false,
    isAndroidDevice: false,
    isIosDevice: false,
    isStandalone: false,
    isIpad: false,
  });

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [release, setRelease] = useState<ActiveAndroidRelease | null>(null);
  const [pwaConfig, setPwaConfig] = useState<PublicPwaConfig | null>(null);

  const [downloading, setDownloading] = useState(false);
  const [downloadMessage, setDownloadMessage] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copiedSha, setCopiedSha] = useState(false);
  const [showAndroidSteps, setShowAndroidSteps] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const apiBase = useMemo(
    () => (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(/\/+$/, ""),
    []
  );

  const loadDistribution = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch(`${apiBase}/public/app-distribution`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to load app release details.");
      }
      setRelease(json.data?.android_release || null);
      setPwaConfig(json.data?.pwa_config || null);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
          ? "Could not load app download information."
          : "অ্যাপ ডাউনলোড তথ্য লোড করা যায়নি।";
      setFetchError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const detected = detectClientEnvironment();
    setClient(detected);
    if (detected.isIosDevice) {
      setShowIosGuide(true);
      trackAppDistributionEvent({
        event_type: "PWA_GUIDE_VIEW",
        platform: "IOS",
        device_category: detected.deviceCategory,
        browser_family: detected.browser,
      });
    } else if (detected.isAndroidDevice) {
      setShowAndroidSteps(true);
    }
    void loadDistribution();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAndroidDownload = async () => {
    if (!release || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    setDownloadMessage(null);

    const downloadHref = release.download_url.startsWith("http")
      ? release.download_url
      : `${apiBase.replace(/\/api\/v1$/, "")}${release.download_url}`;

    try {
      // Lightweight check via metadata refresh before triggering native download stream.
      const checkRes = await fetch(`${apiBase}/public/app-distribution`, {
        cache: "no-store",
      });
      const checkJson = await checkRes.json();
      const liveRelease = checkJson?.data?.android_release as ActiveAndroidRelease | null;
      if (!checkRes.ok || !liveRelease) {
        throw new Error(
          isEn
            ? "Android APK is currently unavailable. Please try again later."
            : "Android APK বর্তমানে ডাউনলোডের জন্য উপলব্ধ নয়। কিছুক্ষণ পর আবার চেষ্টা করুন।"
        );
      }

      // Trigger real browser / Android Download Manager stream (handles 80MB+ & Range resume safely).
      const link = document.createElement("a");
      link.href = downloadHref;
      link.setAttribute("download", liveRelease.download_filename || `porasuna-v${liveRelease.version_name}.apk`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setShowAndroidSteps(true);
      setDownloadMessage(
        isEn
          ? `Download started (${liveRelease.download_filename}). Check your browser downloads bar.`
          : `ডাউনলোড শুরু হয়েছে (${liveRelease.download_filename})। আপনার ব্রাউজারের ডাউনলোড বারে অগ্রগতি দেখুন।`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
          ? "Download could not be started."
          : "ডাউনলোড শুরু করা যায়নি।";
      setDownloadError(msg);
      trackAppDistributionEvent({
        event_type: "APK_DOWNLOAD_ERROR",
        platform: "ANDROID",
        device_category: client.deviceCategory,
        browser_family: client.browser,
        version_name: release.version_name,
        release_id: release.id,
        error_code: "CLIENT_TRIGGER_ERROR",
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleCopySha = async () => {
    if (!release?.sha256_checksum) return;
    try {
      await navigator.clipboard.writeText(release.sha256_checksum);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    } catch {
      // Clipboard unavailable.
    }
  };

  const handleIosInstallClick = () => {
    setShowIosGuide(true);
    trackAppDistributionEvent({
      event_type: "PWA_INSTALL_CLICK",
      platform: client.isIosDevice ? "IOS" : (client.os.toUpperCase() as "ANDROID" | "IOS" | "DESKTOP" | "OTHER"),
      device_category: client.deviceCategory,
      browser_family: client.browser,
    });
    setTimeout(() => {
      document.getElementById("ios-install-guide")?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 60);
  };

  const iosPrioritized = client.isIosDevice;
  const androidPrioritized = client.isAndroidDevice;

  const androidNotes = isEn
    ? release?.release_notes_en || release?.release_notes
    : release?.release_notes || release?.release_notes_en;

  const androidInstallHelp = isEn
    ? pwaConfig?.android_install_notes_en || pwaConfig?.android_install_notes
    : pwaConfig?.android_install_notes || pwaConfig?.android_install_notes_en;

  const iosInstallHelp = isEn
    ? pwaConfig?.ios_install_notes_en || pwaConfig?.ios_install_notes
    : pwaConfig?.ios_install_notes || pwaConfig?.ios_install_notes_en;

  const androidCard = (
    <section
      aria-label="Android APK Download"
      className={`rounded-3xl border bg-white p-6 sm:p-7 shadow-sm flex flex-col ${
        androidPrioritized
          ? "border-[#0B836C] ring-2 ring-emerald-500/20 order-1"
          : iosPrioritized
          ? "border-slate-200 order-2"
          : "border-slate-200"
      }`}
    >
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3.5">
          <div className="h-14 w-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center relative shrink-0">
            <img
              src="/icons/icon-192x192.png"
              alt="PORASUNA App Icon"
              className="h-11 w-11 rounded-xl"
            />
            <span className="absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
              <AndroidLogo className="h-3.5 w-3.5" />
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {isEn ? "Android Application" : "Android অ্যাপ্লিকেশন"}
              </h2>
              {androidPrioritized && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  {isEn ? "Recommended for your device" : "আপনার ডিভাইসের জন্য উপযুক্ত"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEn ? "Direct APK Package • Official Release" : "সরাসরি APK ফাইল • অফিসিয়াল রিলিজ"}
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
          <Loader2 className="h-6 w-6 animate-spin text-[#0B836C]" />
          <span>{isEn ? "Checking latest Android release..." : "সর্বশেষ Android রিলিজ যাচাই করা হচ্ছে..."}</span>
        </div>
      ) : release && pwaConfig?.apk_distribution_enabled !== false ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-5">
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
              <p className="text-[10px] text-slate-500 font-semibold uppercase">
                {isEn ? "Version" : "ভার্সন"}
              </p>
              <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                v{release.version_name}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
              <p className="text-[10px] text-slate-500 font-semibold uppercase flex items-center gap-1">
                <HardDrive className="h-3 w-3" />
                {isEn ? "File Size" : "ফাইল সাইজ"}
              </p>
              <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                {formatFileSize(release.file_size_bytes)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 col-span-2 sm:col-span-1">
              <p className="text-[10px] text-slate-500 font-semibold uppercase flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {isEn ? "Released" : "প্রকাশের তারিখ"}
              </p>
              <p className="text-xs font-bold text-slate-900 mt-1">
                {formatReleaseDate(release.released_at, isEn)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAndroidDownload}
            disabled={downloading}
            className="w-full rounded-2xl bg-[#075E59] hover:bg-[#0B836C] disabled:opacity-60 text-white py-3.5 px-5 font-bold text-sm flex items-center justify-center gap-2.5 shadow-md shadow-emerald-900/15 transition cursor-pointer"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>
              {downloading
                ? isEn
                  ? "Starting APK Download..."
                  : "APK ডাউনলোড শুরু হচ্ছে..."
                : isEn
                ? `Download Android App (v${release.version_name})`
                : `Android অ্যাপ ডাউনলোড করুন (v${release.version_name})`}
            </span>
          </button>

          {downloadMessage && (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{downloadMessage}</span>
            </div>
          )}

          {downloadError && (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{downloadError}</span>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px]">
            <div className="min-w-0">
              <span className="font-bold text-slate-600">SHA-256: </span>
              <span className="font-mono text-slate-500 break-all">
                {release.sha256_checksum.slice(0, 16)}...{release.sha256_checksum.slice(-12)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopySha}
              className="shrink-0 px-2 py-1 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold flex items-center gap-1"
            >
              {copiedSha ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              <span>{copiedSha ? (isEn ? "Copied" : "কপি হয়েছে") : (isEn ? "Copy" : "কপি")}</span>
            </button>
          </div>

          {androidNotes && (
            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-bold text-slate-700 mb-1">
                {isEn ? "Release Notes" : "এই ভার্সনের নতুন পরিবর্তন"}
              </p>
              <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                {androidNotes}
              </p>
            </div>
          )}

          <div className="mt-4 text-[11px] text-slate-500 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              {release.min_android_version} •{" "}
              {isEn ? "MIME: Android APK Package" : "সরাসরি নিরাপদ APK ডাউনলোড"}
            </span>
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center space-y-2 my-2">
          <Smartphone className="h-8 w-8 text-amber-600 mx-auto" />
          <p className="text-sm font-bold text-amber-900">
            {isEn
              ? "Verified Android APK release is coming soon"
              : "যাচাইকৃত Android APK রিলিজ শীঘ্রই আসছে"}
          </p>
          <p className="text-xs text-amber-800 leading-relaxed">
            {isEn
              ? "No signed stable APK is published yet. Meanwhile, you can use the full Porasuna Web Reader right from your browser."
              : "এখনো কোনো স্বাক্ষরিত স্থিতিশীল APK প্রকাশ করা হয়নি। ততদিন ব্রাউজার থেকেই পড়াশুনা ওয়েব রিডার ব্যবহার করুন।"}
          </p>
          <Link
            href="/reader"
            className="inline-flex items-center gap-1.5 mt-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{isEn ? "Open Web Reader" : "ওয়েব রিডার খুলুন"}</span>
          </Link>
        </div>
      )}

      {/* Collapsible Android Installation & Security Guide */}
      <div className="mt-5 pt-4 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setShowAndroidSteps((prev) => !prev)}
          className="w-full flex items-center justify-between text-xs font-bold text-slate-800 hover:text-[#075E59] transition cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-[#0B836C]" />
            {isEn
              ? "How to install APK & security notice"
              : "APK ইনস্টল করার নিয়ম ও নিরাপত্তা তথ্য"}
          </span>
          {showAndroidSteps ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showAndroidSteps && (
          <div className="mt-3 space-y-2.5 text-xs text-slate-600 leading-relaxed">
            <ol className="list-decimal list-inside space-y-1.5 bg-slate-50 rounded-xl p-3 border border-slate-100">
              <li>
                {isEn
                  ? "Download the APK file directly from this official porasuna.com page."
                  : "এই অফিসিয়াল porasuna.com পেজ থেকেই সরাসরি APK ফাইল ডাউনলোড করুন।"}
              </li>
              <li>
                {isEn
                  ? "Tap the completed download notification or open it from your Files / Downloads folder."
                  : "ডাউনলোড শেষ হলে নোটিফিকেশন অথবা ফাইল ম্যানেজারের Downloads ফোল্ডার থেকে ফাইলটি খুলুন।"}
              </li>
              <li>
                {isEn
                  ? "If Android prompts you, open Settings → enable \"Allow from this source\" for Chrome/your browser."
                  : "Android অনুমতি চাইলে Settings → আপনার ব্রাউজারের জন্য \"Allow from this source\" চালু করুন।"}
              </li>
              <li>
                {isEn
                  ? "Tap Install, then open PORASUNA and sign in with your existing account."
                  : "Install ট্যাপ করুন এবং অ্যাপ চালু করে আপনার আগের অ্যাকাউন্ট দিয়েই লগইন করুন।"}
              </li>
            </ol>
            {androidInstallHelp && (
              <p className="text-[11px] text-slate-500">{androidInstallHelp}</p>
            )}
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900">
              <strong>{isEn ? "Security Note: " : "নিরাপত্তা সতর্কতা: "}</strong>
              {isEn
                ? "Because this APK is installed outside Google Play, always confirm the domain is https://porasuna.com and optionally verify the SHA-256 checksum above before installing."
                : "Google Play-এর বাইরে থেকে APK ইনস্টল করার সময় অবশ্যই নিশ্চিত হন যে আপনি https://porasuna.com থেকে ডাউনলোড করছেন এবং চাইলে উপরের SHA-256 চেকসাম মিলিয়ে নিন।"}
            </div>
          </div>
        )}
      </div>
    </section>
  );

  const iosCard = (
    <section
      aria-label="iOS PWA Installation"
      className={`rounded-3xl border bg-white p-6 sm:p-7 shadow-sm flex flex-col ${
        iosPrioritized
          ? "border-[#0B836C] ring-2 ring-emerald-500/20 order-1"
          : androidPrioritized
          ? "border-slate-200 order-2"
          : "border-slate-200"
      }`}
    >
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3.5">
          <div className="h-14 w-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center relative shrink-0">
            <img
              src="/icons/apple-touch-icon.png"
              alt="PORASUNA iOS Icon"
              className="h-11 w-11 rounded-xl"
            />
            <span className="absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-full bg-slate-900 text-white flex items-center justify-center shadow">
              <AppleLogo className="h-3.5 w-3.5" />
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {isEn ? "iOS Application (PWA)" : "iOS অ্যাপ্লিকেশন (PWA)"}
              </h2>
              {iosPrioritized && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  {isEn ? "Recommended for iPhone/iPad" : "iPhone/iPad-এর জন্য উপযুক্ত"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEn
                ? "Safari Web App • No App Store or IPA needed"
                : "Safari ওয়েব অ্যাপ • App Store বা IPA লাগে না"}
            </p>
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-600 leading-relaxed mb-5">
        {isEn
          ? "Add Porasuna directly to your iPhone or iPad Home Screen using Safari. Enjoy full-screen app launch, instant updates, and your complete library & protected reader."
          : "Safari ব্রাউজার দিয়ে সরাসরি আপনার iPhone বা iPad-এর হোম স্ক্রিনে পড়াশুনা যুক্ত করুন। এতে অ্যাপের মতো ফুল-স্ক্রিন অভিজ্ঞতা, দ্রুত আপডেট এবং আপনার পূর্ণ লাইব্রেরি ও রিডার ব্যবহার করতে পারবেন।"}
      </p>

      <button
        type="button"
        onClick={handleIosInstallClick}
        className="w-full rounded-2xl bg-slate-900 hover:bg-slate-800 text-white py-3.5 px-5 font-bold text-sm flex items-center justify-center gap-2.5 shadow-md transition cursor-pointer"
      >
        <AppleLogo className="h-4 w-4" />
        <span>
          {client.isStandalone
            ? isEn
              ? "Installed on Home Screen"
              : "হোম স্ক্রিনে ইনস্টল করা আছে"
            : isEn
            ? "Install on iPhone / iPad"
            : "iPhone / iPad-এ ইনস্টল করুন"}
        </span>
      </button>

      <div className="mt-5 pt-4 border-t border-slate-100">
        {showIosGuide || iosPrioritized ? (
          <IosInstallGuide
            language={language}
            client={client}
            customNotes={iosInstallHelp}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setShowIosGuide(true);
              trackAppDistributionEvent({
                event_type: "PWA_GUIDE_VIEW",
                platform: client.os.toUpperCase() as "ANDROID" | "IOS" | "DESKTOP" | "OTHER",
                device_category: client.deviceCategory,
                browser_family: client.browser,
              });
            }}
            className="w-full flex items-center justify-between text-xs font-bold text-slate-800 hover:text-[#075E59] transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#0B836C]" />
              {isEn ? "View 5-step Safari installation guide" : "Safari ইনস্টলেশনের ৫টি সহজ ধাপ দেখুন"}
            </span>
            <ChevronDown className="h-4 w-4" />
          </button>
        )}
      </div>
    </section>
  );

  return (
    <div className="min-h-[75vh] bg-gradient-to-b from-emerald-50/60 via-slate-50 to-slate-50 py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto">
        {/* Hero Header */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-emerald-200 text-[#075E59] text-xs font-bold shadow-xs mb-4">
            <img
              src="/icons/icon-192x192.png"
              alt="PORASUNA"
              className="h-4 w-4 rounded"
            />
            <span>{isEn ? "Official Porasuna App Center" : "অফিসিয়াল পড়াশুনা অ্যাপ সেন্টার"}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            {isEn
              ? "Download Porasuna App"
              : "পড়াশুনা অ্যাপ ডাউনলোড ও ইনস্টল করুন"}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
            {isEn
              ? "Install the official Android APK directly or add the iOS Web App (PWA) to your iPhone/iPad Home Screen in seconds."
              : "Android ডিভাইসের জন্য সরাসরি অফিসিয়াল APK ডাউনলোড করুন, অথবা iPhone/iPad-এ কোনো App Store ছাড়াই Safari দিয়ে PWA অ্যাপ ইনস্টল করুন।"}
          </p>
        </div>

        {fetchError && (
          <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-3 text-xs text-rose-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{fetchError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadDistribution()}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-bold flex items-center gap-1 hover:bg-rose-100 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isEn ? "Retry" : "পুনরায় চেষ্টা"}</span>
            </button>
          </div>
        )}

        {/* Two Clearly Separated Cards with Device-Aware Ordering */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {androidCard}
          {iosCard}
        </div>

        {/* Helpful Reassurance Bar */}
        <div className="mt-10 rounded-2xl bg-white border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-slate-900">
                {isEn ? "Same Account & Library" : "একই অ্যাকাউন্ট ও লাইব্রেরি"}
              </p>
              <p className="text-slate-500 mt-0.5">
                {isEn
                  ? "Your purchased books, notes, and reading progress stay synced across Web, Android, and iOS."
                  : "ওয়েব, Android ও iOS—সব জায়গায় আপনার কেনা বই, নোট ও পড়ার অগ্রগতি সিঙ্ক থাকে।"}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <BookOpen className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-slate-900">
                {isEn ? "Clean Protected Reader" : "ওয়াটারমার্ক-মুক্ত স্মার্ট রিডার"}
              </p>
              <p className="text-slate-500 mt-0.5">
                {isEn
                  ? "Enjoy crisp PDF & HTML reading, dark/sepia themes, bookmarks, and audio TTS."
                  : "পরিষ্কার PDF ও HTML রিডার, ডার্ক/সেপিয়া থিম, বুকমার্ক ও অডিও TTS সুবিধা।"}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-teal-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-slate-900">
                {isEn ? "Always Up to Date" : "সর্বদা হালনাগাদ"}
              </p>
              <p className="text-slate-500 mt-0.5">
                {isEn
                  ? "Check SHA-256 integrity on every Android release and get instant updates on iOS PWA."
                  : "প্রতিটি Android রিলিজে SHA-256 যাচাই এবং iOS PWA-তে তাৎক্ষণিক আপডেট পান।"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
