import test from "node:test";
import assert from "node:assert/strict";
import {
  ANDROID_APP_PACKAGE,
  HEAVY_WATERMARK_CTA_BN,
  IOS_WATERMARK_CTA_BN,
  buildAndroidIntentUrl,
  buildAndroidReaderDeepLink,
  buildHeavyWatermarkLines,
  buildReaderAppLaunchTarget,
  isAndroidDesktopSiteSuspected,
  resolveReaderWatermarkMode,
  sanitizeOriginFallbackUrl,
  shouldApplyHeavyAndroidDesktopWatermark,
  shouldGateReaderToAndroidApp,
} from "@/components/reader/mobile-app-gate";

test("shouldGateReaderToAndroidApp blocks paid books only on non-staff Android browsers", () => {
  assert.equal(
    shouldGateReaderToAndroidApp({
      isAndroidDevice: true,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    true
  );

  // Samples stay readable on mobile browser
  assert.equal(
    shouldGateReaderToAndroidApp({
      isAndroidDevice: true,
      isSample: true,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    false
  );

  // Free books stay readable on mobile browser
  assert.equal(
    shouldGateReaderToAndroidApp({
      isAndroidDevice: true,
      isSample: false,
      isFreeBook: true,
      isVerifiedAdminOrStaff: false,
    }),
    false
  );

  // Verified admin/staff can preview on mobile browser
  assert.equal(
    shouldGateReaderToAndroidApp({
      isAndroidDevice: true,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: true,
    }),
    false
  );

  // Desktop and iOS (PWA-only) are not hard-gated
  assert.equal(
    shouldGateReaderToAndroidApp({
      isAndroidDevice: false,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    false
  );
});

test("isAndroidDesktopSiteSuspected detects Android Chrome/Brave/Firefox Desktop site without flagging real desktops", () => {
  // Android Brave/Chrome with Desktop site ON (Linux x86_64 spoof + touch-first phone screen)
  assert.equal(
    isAndroidDesktopSiteSuspected({
      userAgent:
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      platform: "Linux x86_64",
      maxTouchPoints: 5,
      uaDataPlatform: "Linux",
      uaDataMobile: false,
      screenWidth: 412,
      screenHeight: 915,
      devicePixelRatio: 2.625,
      hasCoarsePointer: true,
      hasNoHover: true,
    }),
    true
  );

  // Android Firefox with Desktop site ON
  assert.equal(
    isAndroidDesktopSiteSuspected({
      userAgent:
        "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0",
      platform: "Linux aarch64",
      maxTouchPoints: 5,
      screenWidth: 393,
      screenHeight: 873,
      devicePixelRatio: 2.75,
      hasCoarsePointer: true,
      hasNoHover: true,
    }),
    true
  );

  // Android tablet with Desktop site ON (high DPI + touch-first)
  assert.equal(
    isAndroidDesktopSiteSuspected({
      userAgent:
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      platform: "Linux x86_64",
      maxTouchPoints: 10,
      screenWidth: 800,
      screenHeight: 1280,
      devicePixelRatio: 2,
      hasCoarsePointer: true,
      hasNoHover: true,
    }),
    true
  );

  // Real Windows touchscreen laptop must NOT be flagged
  assert.equal(
    isAndroidDesktopSiteSuspected({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      platform: "Win32",
      maxTouchPoints: 10,
      uaDataPlatform: "Windows",
      screenWidth: 1536,
      screenHeight: 864,
      devicePixelRatio: 1.25,
      hasCoarsePointer: false,
      hasNoHover: false,
    }),
    false
  );

  // Real macOS laptop must NOT be flagged
  assert.equal(
    isAndroidDesktopSiteSuspected({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
      platform: "MacIntel",
      maxTouchPoints: 0,
      screenWidth: 1440,
      screenHeight: 900,
      devicePixelRatio: 2,
      hasCoarsePointer: false,
      hasNoHover: false,
    }),
    false
  );

  // iPadOS Desktop site mode (MacIntel + touch) must NOT be flagged
  assert.equal(
    isAndroidDesktopSiteSuspected({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
      platform: "MacIntel",
      maxTouchPoints: 5,
      screenWidth: 820,
      screenHeight: 1180,
      devicePixelRatio: 2,
      hasCoarsePointer: true,
      hasNoHover: true,
    }),
    false
  );

  // Real Linux desktop (non-touch mouse) must NOT be flagged
  assert.equal(
    isAndroidDesktopSiteSuspected({
      userAgent:
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      platform: "Linux x86_64",
      maxTouchPoints: 0,
      screenWidth: 1920,
      screenHeight: 1080,
      devicePixelRatio: 1,
      hasCoarsePointer: false,
      hasNoHover: false,
    }),
    false
  );

  // Real Linux touchscreen laptop with trackpad (fine pointer + hover) must NOT be flagged
  assert.equal(
    isAndroidDesktopSiteSuspected({
      userAgent:
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      platform: "Linux x86_64",
      maxTouchPoints: 10,
      screenWidth: 1440,
      screenHeight: 900,
      devicePixelRatio: 1,
      hasCoarsePointer: false,
      hasNoHover: false,
    }),
    false
  );
});

test("shouldApplyHeavyAndroidDesktopWatermark triggers only for paid non-staff Android Desktop site", () => {
  assert.equal(
    shouldApplyHeavyAndroidDesktopWatermark({
      isAndroidDevice: false,
      isAndroidDesktopSite: true,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    true
  );

  assert.equal(
    shouldApplyHeavyAndroidDesktopWatermark({
      isAndroidDevice: false,
      isAndroidDesktopSite: true,
      isSample: true,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    false
  );

  assert.equal(
    shouldApplyHeavyAndroidDesktopWatermark({
      isAndroidDevice: false,
      isAndroidDesktopSite: true,
      isSample: false,
      isFreeBook: true,
      isVerifiedAdminOrStaff: false,
    }),
    false
  );

  assert.equal(
    shouldApplyHeavyAndroidDesktopWatermark({
      isAndroidDevice: false,
      isAndroidDesktopSite: true,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: true,
    }),
    false
  );

  assert.equal(
    shouldApplyHeavyAndroidDesktopWatermark({
      isAndroidDevice: true,
      isAndroidDesktopSite: true,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    false
  );
});

test("resolveReaderWatermarkMode selects ios_light, android_heavy, or none properly", () => {
  // iPhone / iPad paid book -> ios_light
  assert.equal(
    resolveReaderWatermarkMode({
      isAndroidDevice: false,
      isAndroidDesktopSite: false,
      isIosDevice: true,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    "ios_light"
  );

  // iPhone / iPad sample, free, or staff -> none
  assert.equal(
    resolveReaderWatermarkMode({
      isAndroidDevice: false,
      isAndroidDesktopSite: false,
      isIosDevice: true,
      isSample: true,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    "none"
  );
  assert.equal(
    resolveReaderWatermarkMode({
      isAndroidDevice: false,
      isAndroidDesktopSite: false,
      isIosDevice: true,
      isSample: false,
      isFreeBook: true,
      isVerifiedAdminOrStaff: false,
    }),
    "none"
  );
  assert.equal(
    resolveReaderWatermarkMode({
      isAndroidDevice: false,
      isAndroidDesktopSite: false,
      isIosDevice: true,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: true,
    }),
    "none"
  );

  // Desktop paid -> none
  assert.equal(
    resolveReaderWatermarkMode({
      isAndroidDevice: false,
      isAndroidDesktopSite: false,
      isIosDevice: false,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    "none"
  );

  // Android Desktop site paid -> android_heavy
  assert.equal(
    resolveReaderWatermarkMode({
      isAndroidDevice: false,
      isAndroidDesktopSite: true,
      isIosDevice: false,
      isSample: false,
      isFreeBook: false,
      isVerifiedAdminOrStaff: false,
    }),
    "android_heavy"
  );

  // iOS CTA line builds cleanly with email and phone
  assert.deepEqual(
    buildHeavyWatermarkLines({
      email: "ios@example.com",
      phone: "01700000000",
      ctaText: IOS_WATERMARK_CTA_BN,
    }),
    [IOS_WATERMARK_CTA_BN, "ios@example.com", "01700000000"]
  );
});

test("buildHeavyWatermarkLines includes CTA, email, phone, and falls back cleanly", () => {
  assert.deepEqual(
    buildHeavyWatermarkLines({
      email: "student@example.com",
      phone: "01712345678",
      orderNumber: "ORD-123",
    }),
    [
      HEAVY_WATERMARK_CTA_BN,
      "student@example.com",
      "01712345678",
      "Order #ORD-123",
    ]
  );

  assert.deepEqual(
    buildHeavyWatermarkLines({
      buyerContact: "fallback@example.com",
      phone: "01812345678",
    }),
    [HEAVY_WATERMARK_CTA_BN, "fallback@example.com", "01812345678"]
  );

  assert.deepEqual(
    buildHeavyWatermarkLines({
      buyerContact: "01912345678",
    }),
    [HEAVY_WATERMARK_CTA_BN, "01912345678"]
  );

  assert.deepEqual(
    buildHeavyWatermarkLines({
      buyerName: "Karim Ahmed",
    }),
    [HEAVY_WATERMARK_CTA_BN, "Karim Ahmed"]
  );
});

test("buildAndroidReaderDeepLink encodes ebook id and falls back to library", () => {
  assert.equal(
    buildAndroidReaderDeepLink("0b09a001-1234"),
    "porasuna://read/0b09a001-1234"
  );
  assert.equal(
    buildAndroidReaderDeepLink("  book/with space  "),
    "porasuna://read/book%2Fwith%20space"
  );
  assert.equal(buildAndroidReaderDeepLink("   "), "porasuna://library");
});

test("sanitizeOriginFallbackUrl validates origins and appends /download-app", () => {
  assert.equal(
    sanitizeOriginFallbackUrl("https://porasuna.com/"),
    "https://porasuna.com/download-app"
  );
  assert.equal(
    sanitizeOriginFallbackUrl("https://staging.porasuna.com"),
    "https://staging.porasuna.com/download-app"
  );
  assert.equal(
    sanitizeOriginFallbackUrl("javascript:alert(1)"),
    "https://porasuna.com/download-app"
  );
  assert.equal(
    sanitizeOriginFallbackUrl(""),
    "https://porasuna.com/download-app"
  );
});

test("buildAndroidIntentUrl uses official package and encoded fallback URL", () => {
  const url = buildAndroidIntentUrl(
    "0b09a001-9999",
    "https://porasuna.com/download-app"
  );
  assert.equal(
    url,
    `intent://read/0b09a001-9999#Intent;scheme=porasuna;package=${ANDROID_APP_PACKAGE};S.browser_fallback_url=https%3A%2F%2Fporasuna.com%2Fdownload-app;end`
  );
});

test("buildReaderAppLaunchTarget uses intent for Chromium browsers and scheme otherwise", () => {
  for (const browser of ["chrome", "edge", "samsung"] as const) {
    const target = buildReaderAppLaunchTarget({
      ebookId: "abc-123",
      browser,
      origin: "https://porasuna.com",
    });
    assert.equal(target.mode, "intent");
    assert.ok(target.url.startsWith("intent://read/abc-123#Intent;"));
  }

  for (const browser of ["firefox", "inapp", "other"] as const) {
    const target = buildReaderAppLaunchTarget({
      ebookId: "abc-123",
      browser,
      origin: "https://porasuna.com",
    });
    assert.equal(target.mode, "scheme");
    assert.equal(target.url, "porasuna://read/abc-123");
  }
});
