import type { BrowserFamily } from "@/components/pwa/device-detection";

export const ANDROID_APP_PACKAGE = "com.porasuna.porasuna_mobile";
export const APP_URL_SCHEME = "porasuna";
export const APP_DOWNLOAD_PATH = "/download-app";
export const DEFAULT_PUBLIC_ORIGIN = "https://porasuna.com";
export const HEAVY_WATERMARK_CTA_BN = "ক্লিনভাবে পড়ার জন্য অ্যাপ ডাউনলোড করুন";
export const HEAVY_WATERMARK_CTA_EN = "Download the app for clean reading";
export const IOS_WATERMARK_CTA_BN =
  "ক্লিনভাবে পড়ার জন্য ডেস্কটপ অথবা অ্যান্ড্রয়েড অ্যাপে পড়ুন।";

export type WatermarkMode = "none" | "ios_light" | "android_heavy";

export interface MobileReaderGateInput {
  isAndroidDevice: boolean;
  isSample: boolean;
  isFreeBook: boolean;
  isVerifiedAdminOrStaff: boolean;
}

export interface AndroidDesktopSiteSignals {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  uaDataPlatform?: string;
  uaDataMobile?: boolean;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  hasCoarsePointer: boolean;
  hasNoHover: boolean;
}

export interface HeavyWatermarkGateInput {
  isAndroidDevice: boolean;
  isAndroidDesktopSite: boolean;
  isSample: boolean;
  isFreeBook: boolean;
  isVerifiedAdminOrStaff: boolean;
}

export interface ReaderWatermarkModeInput extends HeavyWatermarkGateInput {
  isIosDevice: boolean;
}

export interface HeavyWatermarkIdentityInput {
  email?: string | null;
  phone?: string | null;
  buyerContact?: string | null;
  buyerName?: string | null;
  orderNumber?: string | null;
  readerIdentity?: string | null;
  ctaText?: string;
}

export interface ReaderAppLaunchTarget {
  url: string;
  mode: "intent" | "scheme";
}

/**
 * Gates paid e-books on Android mobile browsers to the native PORASUNA Android app
 * (which enforces OS-level FLAG_SECURE screenshot & screen-recording protection).
 *
 * Intentionally does NOT gate:
 * - Free samples (`isSample`) or free books (`isFreeBook`) so learners can preview/read freely.
 * - Verified admin/staff users (`isVerifiedAdminOrStaff`) for preview & QA.
 * - Desktop browsers (handled by the web DRM reader).
 * - iOS devices: `/download-app` currently distributes a Safari PWA rather than a native
 *   App Store app, so hard-gating iOS would trap buyers in a redirect loop without gaining
 *   OS-level screenshot blocking.
 */
export function shouldGateReaderToAndroidApp(input: MobileReaderGateInput): boolean {
  return (
    Boolean(input.isAndroidDevice) &&
    !input.isSample &&
    !input.isFreeBook &&
    !input.isVerifiedAdminOrStaff
  );
}

/**
 * Best-effort heuristic detector for Android browsers (Chrome, Brave, Edge, Firefox,
 * Samsung Internet) when the user turns on "Desktop site".
 *
 * Desktop site hides `Android` and `Mobile` in `userAgent` and usually masks it as
 * `X11; Linux x86_64`, while touch/pointer media queries, `maxTouchPoints`, physical
 * `screen` dimensions, and `devicePixelRatio` remain phone-like.
 */
export function isAndroidDesktopSiteSuspected(s: AndroidDesktopSiteSignals): boolean {
  const ua = (s.userAgent || "").toLowerCase();
  const platform = (s.platform || "").toLowerCase();
  const uaDataPlatform = (s.uaDataPlatform || "").toLowerCase();

  // Never flag Windows, macOS, iOS, or ChromeOS.
  if (
    /windows|win32|win64|macintosh|macintel|iphone|ipad|ipod|cros/.test(ua) ||
    /win32|win64|macintel|iphone|ipad|ipod/.test(platform) ||
    /windows|macos|ios|chrome os/.test(uaDataPlatform)
  ) {
    return false;
  }

  // Direct leak where Android is still exposed despite desktop mode.
  if (
    ua.includes("android") ||
    platform.includes("android") ||
    uaDataPlatform === "android"
  ) {
    return true;
  }

  const looksLikeLinuxUa =
    ua.includes("linux") || ua.includes("x11") || platform.includes("linux");
  if (!looksLikeLinuxUa) {
    return false;
  }

  const touchFirst =
    Number(s.maxTouchPoints || 0) >= 2 && s.hasCoarsePointer && s.hasNoHover;
  if (!touchFirst) {
    return false;
  }

  const validScreen = s.screenWidth > 0 && s.screenHeight > 0;
  const minScreenDim = validScreen ? Math.min(s.screenWidth, s.screenHeight) : 0;
  const phoneSizedOrHighDpi =
    !validScreen || minScreenDim <= 720 || Number(s.devicePixelRatio || 1) >= 2;
  const armLinux = /armv\d|aarch64|arm64/.test(platform);

  return phoneSizedOrHighDpi || armLinux;
}

/**
 * Reads live browser signals safely (SSR-safe) to detect Android "Desktop site".
 */
export function detectAndroidDesktopSite(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  const uaData = (
    navigator as Navigator & {
      userAgentData?: { platform?: string; mobile?: boolean };
    }
  ).userAgentData;

  const hasCoarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const hasNoHover =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: none)").matches;

  return isAndroidDesktopSiteSuspected({
    userAgent: navigator.userAgent || "",
    platform: navigator.platform || "",
    maxTouchPoints: Number(navigator.maxTouchPoints || 0),
    uaDataPlatform: uaData?.platform,
    uaDataMobile: uaData?.mobile,
    screenWidth: Number(window.screen?.width || 0),
    screenHeight: Number(window.screen?.height || 0),
    devicePixelRatio: Number(window.devicePixelRatio || 1),
    hasCoarsePointer,
    hasNoHover,
  });
}

/**
 * Resolves the active reader watermark mode:
 * - `"none"` for free samples, free books, verified admin/staff, and desktop browsers.
 * - `"android_heavy"` (~46-54% opacity + bands + canvas bake) when Android bypasses the app
 *   gate using "Desktop site".
 * - `"ios_light"` (~15-18% opacity + canvas bake) on iPhone/iPad paid books while no native
 *   App Store app is distributed, keeping reading possible while clearly traceable.
 */
export function resolveReaderWatermarkMode(
  input: ReaderWatermarkModeInput
): WatermarkMode {
  if (input.isSample || input.isFreeBook || input.isVerifiedAdminOrStaff) {
    return "none";
  }
  if (input.isAndroidDesktopSite && !input.isAndroidDevice) {
    return "android_heavy";
  }
  if (input.isIosDevice && !input.isAndroidDevice) {
    return "ios_light";
  }
  return "none";
}

/**
 * Enables the dense, heavy dynamic watermark strictly when an Android browser
 * bypasses the native app gate via "Desktop site" on a paid book.
 */
export function shouldApplyHeavyAndroidDesktopWatermark(
  input: HeavyWatermarkGateInput
): boolean {
  return (
    resolveReaderWatermarkMode({
      ...input,
      isIosDevice: false,
    }) === "android_heavy"
  );
}

/**
 * Builds deduplicated watermark lines containing the CTA, user email, and mobile number
 * (falling back cleanly to buyerContact/buyerName/orderNumber when one field is absent).
 */
export function buildHeavyWatermarkLines(input: HeavyWatermarkIdentityInput): string[] {
  const lines: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (raw?: string | null) => {
    const val = (raw || "").trim();
    if (!val) return;
    const key = val.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    lines.push(val);
  };

  pushUnique(input.ctaText || HEAVY_WATERMARK_CTA_BN);

  const directEmail = (input.email || "").trim();
  const directPhone = (input.phone || "").trim();
  const fallbackContact = (input.buyerContact || "").trim();

  if (directEmail) {
    pushUnique(directEmail);
  } else if (fallbackContact && fallbackContact.includes("@")) {
    pushUnique(fallbackContact);
  }

  if (directPhone) {
    pushUnique(directPhone);
  } else if (fallbackContact && !fallbackContact.includes("@")) {
    pushUnique(fallbackContact);
  }

  // Only add extra identity metadata if neither email nor phone was resolved
  if (lines.length === 1) {
    pushUnique(input.buyerName);
    pushUnique(input.readerIdentity);
  }

  if (input.orderNumber && !input.orderNumber.startsWith("ADMIN-")) {
    pushUnique(`Order #${input.orderNumber}`);
  }

  return lines;
}

/**
 * Builds the `porasuna://` deep link handled by `porasuna app` (`AppRoutes.reader = '/read/:id'`).
 */
export function buildAndroidReaderDeepLink(ebookId: string): string {
  const cleanId = ebookId.trim();
  if (!cleanId) {
    return `${APP_URL_SCHEME}://library`;
  }
  return `${APP_URL_SCHEME}://read/${encodeURIComponent(cleanId)}`;
}

/**
 * Sanitizes a browser origin and builds the public `/download-app` fallback URL.
 */
export function sanitizeOriginFallbackUrl(origin?: string): string {
  const candidate = (origin || "").trim().replace(/\/+$/, "");
  if (candidate.startsWith("https://") || candidate.startsWith("http://")) {
    return `${candidate}${APP_DOWNLOAD_PATH}`;
  }
  return `${DEFAULT_PUBLIC_ORIGIN}${APP_DOWNLOAD_PATH}`;
}

/**
 * Builds an Android `intent://` URI so Chromium-based browsers (Chrome, Brave, Edge,
 * Samsung Internet) launch the installed app directly or fall back to `/download-app`.
 */
export function buildAndroidIntentUrl(ebookId: string, fallbackUrl: string): string {
  const cleanId = ebookId.trim();
  const pathPart = cleanId ? `read/${encodeURIComponent(cleanId)}` : "library";
  const safeFallback = encodeURIComponent(fallbackUrl);
  return `intent://${pathPart}#Intent;scheme=${APP_URL_SCHEME};package=${ANDROID_APP_PACKAGE};S.browser_fallback_url=${safeFallback};end`;
}

/**
 * Selects the most reliable launch URL for the detected Android browser family.
 * Brave on Android reports `chrome`, so Chromium browsers receive `intent://`.
 */
export function buildReaderAppLaunchTarget(params: {
  ebookId: string;
  browser: BrowserFamily;
  origin?: string;
}): ReaderAppLaunchTarget {
  const fallbackUrl = sanitizeOriginFallbackUrl(params.origin);
  if (
    params.browser === "chrome" ||
    params.browser === "edge" ||
    params.browser === "samsung"
  ) {
    return {
      url: buildAndroidIntentUrl(params.ebookId, fallbackUrl),
      mode: "intent",
    };
  }
  return {
    url: buildAndroidReaderDeepLink(params.ebookId),
    mode: "scheme",
  };
}
