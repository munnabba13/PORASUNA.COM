"use client";

export type DeviceOsCategory = "android" | "ios" | "desktop" | "other";

export type BrowserFamily =
  | "safari"
  | "chrome"
  | "firefox"
  | "edge"
  | "samsung"
  | "inapp"
  | "other";

export interface DetectedClientInfo {
  os: DeviceOsCategory;
  deviceCategory: "ANDROID_PHONE" | "IPHONE" | "IPAD" | "DESKTOP" | "OTHER";
  browser: BrowserFamily;
  isIosSafari: boolean;
  isAndroidDevice: boolean;
  isIosDevice: boolean;
  isStandalone: boolean;
  isIpad: boolean;
}

/**
 * Multi-signal client detection that avoids relying on a single fragile UA check.
 * Handles iPadOS 13+ desktop-mode UA (`MacIntel` + `maxTouchPoints > 1`),
 * Chromium `userAgentData.platform`, and Safari standalone display checks.
 */
export function detectClientEnvironment(): DetectedClientInfo {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      os: "desktop",
      deviceCategory: "DESKTOP",
      browser: "other",
      isIosSafari: false,
      isAndroidDevice: false,
      isIosDevice: false,
      isStandalone: false,
      isIpad: false,
    };
  }

  const ua = (navigator.userAgent || "").toLowerCase();
  const platform = (navigator.platform || "").toLowerCase();
  const maxTouchPoints = Number(navigator.maxTouchPoints || 0);
  const uaData = (navigator as Navigator & {
    userAgentData?: { platform?: string; mobile?: boolean };
  }).userAgentData;
  const uaDataPlatform = (uaData?.platform || "").toLowerCase();

  // Android detection (multi-signal)
  const isAndroid =
    uaDataPlatform === "android" ||
    ua.includes("android") ||
    platform.includes("android");

  // iPhone / iPod / iPad (including iPadOS 13+ reporting MacIntel with multi-touch)
  const isIpad =
    /ipad/.test(ua) ||
    (platform === "macintel" && maxTouchPoints > 1 && !ua.includes("windows"));
  const isIphoneOrIpod = /iphone|ipod/.test(ua);
  const isIos = !isAndroid && (isIpad || isIphoneOrIpod || uaDataPlatform === "ios");

  // Browser family detection
  let browser: BrowserFamily = "other";
  const isInAppWebView =
    /fban|fbav|instagram|line\/|twitter|wv\)|micromessenger|tiktok|snapchat/.test(ua);
  if (isInAppWebView) {
    browser = "inapp";
  } else if (/edgios|edga|edg\//.test(ua)) {
    browser = "edge";
  } else if (/fxios|firefox\//.test(ua)) {
    browser = "firefox";
  } else if (/samsungbrowser/.test(ua)) {
    browser = "samsung";
  } else if (/crios|chrome\//.test(ua)) {
    browser = "chrome";
  } else if (/safari\//.test(ua)) {
    browser = "safari";
  }

  const isIosSafari =
    isIos &&
    browser === "safari" &&
    !/crios|fxios|edgios|opios|duckduckgo/.test(ua);

  const navStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const displayStandalone =
    typeof window.matchMedia === "function" &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches);
  const isStandalone = navStandalone || displayStandalone;

  let os: DeviceOsCategory = "other";
  let deviceCategory: DetectedClientInfo["deviceCategory"] = "OTHER";
  if (isAndroid) {
    os = "android";
    deviceCategory = "ANDROID_PHONE";
  } else if (isIos) {
    os = "ios";
    deviceCategory = isIpad ? "IPAD" : "IPHONE";
  } else if (
    /windows|macintosh|macintel|linux|cros|x11/.test(ua) ||
    /windows|macos|linux|chrome os/.test(uaDataPlatform)
  ) {
    os = "desktop";
    deviceCategory = "DESKTOP";
  }

  return {
    os,
    deviceCategory,
    browser,
    isIosSafari,
    isAndroidDevice: isAndroid,
    isIosDevice: isIos,
    isStandalone,
    isIpad,
  };
}

export async function postClearUserCacheToSw(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg?.active) {
      reg.active.postMessage({ type: "CLEAR_USER_CACHE" });
    }
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_USER_CACHE" });
    }
  } catch {
    // Non-fatal if SW is unsupported or blocked.
  }
}

export function trackAppDistributionEvent(payload: {
  event_type:
    | "PWA_GUIDE_VIEW"
    | "PWA_INSTALL_CLICK"
    | "PWA_STANDALONE_LAUNCH"
    | "APK_DOWNLOAD_ERROR";
  platform?: "ANDROID" | "IOS" | "DESKTOP" | "OTHER";
  device_category?: string;
  browser_family?: string;
  version_name?: string;
  error_code?: string;
  release_id?: string;
}): void {
  if (typeof window === "undefined") return;
  const baseUrl = (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(/\/+$/, "");
  const endpoint = `${baseUrl}/public/app-distribution/events`;
  const body = JSON.stringify(payload);
  try {
    if (typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(endpoint, blob)) return;
    }
    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-fatal analytics beacon.
  }
}
