"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, ExternalLink, ShieldAlert, X } from "lucide-react";
import type { ReaderTheme } from "./reader-preferences";
import {
  APP_DOWNLOAD_PATH,
  HEAVY_WATERMARK_CTA_BN,
  IOS_WATERMARK_CTA_BN,
  type WatermarkMode,
  buildAndroidReaderDeepLink,
  buildHeavyWatermarkLines,
} from "./mobile-app-gate";

export interface ForensicWatermarkMeta {
  buyer_name?: string;
  buyer_contact?: string;
  order_id?: string | null;
  order_number?: string | null;
  file_id?: string | null;
  issued_at?: string;
  is_admin_preview?: boolean;
}

interface ReaderWatermarkOverlayProps {
  watermarkText?: string;
  readerIdentity?: string;
  forensicMeta?: ForensicWatermarkMeta | null;
  isOffline?: boolean;
  theme?: ReaderTheme;
  /** `"none"` (default), `"ios_light"` (~15-18% opacity), or `"android_heavy"` (~46-54% opacity). */
  mode?: WatermarkMode;
  /** Legacy boolean shorthand for `"android_heavy"`. */
  heavyMode?: boolean;
  /** Verified user email (from /auth/me) for forensic watermark lines. */
  userEmail?: string;
  /** Verified user phone (from /auth/me) for forensic watermark lines. */
  userPhone?: string;
  /** Canonical ebook ID used for the `porasuna://read/:id` deep-link pill. */
  ebookId?: string;
}

const HEAVY_SHIFT_PRESETS: Array<{ x: number; y: number; rotate: number }> = [
  { x: 0, y: 0, rotate: -27 },
  { x: -18, y: 14, rotate: -31 },
  { x: 16, y: -12, rotate: -23 },
  { x: -10, y: -16, rotate: -29 },
];

const LIGHT_SHIFT_PRESETS: Array<{ x: number; y: number; rotate: number }> = [
  { x: 0, y: 0, rotate: -26 },
  { x: -10, y: 8, rotate: -28 },
  { x: 10, y: -8, rotate: -25 },
];

const HEAVY_TILE_COUNT = 64;
const LIGHT_TILE_COUNT = 32;

/**
 * Clean DRM mode by default (returns null).
 * - `"android_heavy"`: dense ~46-54% opacity shifting watermark + crossing bands + app CTA pill
 *   (Android browser bypassing the native app gate via "Desktop site").
 * - `"ios_light"`: balanced ~15-18% opacity shifting forensic watermark (no heavy bands) with
 *   user email, phone, and clean-reading message for iPhone/iPad paid books.
 */
export const ReaderWatermarkOverlay: React.FC<ReaderWatermarkOverlayProps> = ({
  readerIdentity,
  forensicMeta,
  theme = "dark",
  mode,
  heavyMode = false,
  userEmail,
  userPhone,
  ebookId,
}) => {
  const activeMode: WatermarkMode =
    mode && mode !== "none" ? mode : heavyMode ? "android_heavy" : "none";
  const isLight = activeMode === "ios_light";
  const isHeavy = activeMode === "android_heavy";

  const [shiftIndex, setShiftIndex] = useState(0);
  const [iosNoticeDismissed, setIosNoticeDismissed] = useState(false);

  const presets = isLight ? LIGHT_SHIFT_PRESETS : HEAVY_SHIFT_PRESETS;

  useEffect(() => {
    if (activeMode === "none") return;
    setShiftIndex(0);
    const intervalMs = isLight ? 6000 : 3500;
    const timer = setInterval(() => {
      setShiftIndex((prev) => (prev + 1) % presets.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [activeMode, isLight, presets.length]);

  const lines = useMemo(() => {
    if (activeMode === "none") return [];
    return buildHeavyWatermarkLines({
      email: userEmail,
      phone: userPhone,
      buyerContact: forensicMeta?.buyer_contact,
      buyerName: forensicMeta?.buyer_name,
      orderNumber: forensicMeta?.order_number,
      readerIdentity,
      ctaText: isLight ? IOS_WATERMARK_CTA_BN : HEAVY_WATERMARK_CTA_BN,
    });
  }, [
    activeMode,
    isLight,
    userEmail,
    userPhone,
    forensicMeta?.buyer_contact,
    forensicMeta?.buyer_name,
    forensicMeta?.order_number,
    readerIdentity,
  ]);

  if (activeMode === "none" || lines.length === 0) {
    return null;
  }

  const isDarkTheme = theme === "dark";
  const shift = presets[shiftIndex] || presets[0];
  const appDeepLink = isHeavy && ebookId ? buildAndroidReaderDeepLink(ebookId) : null;

  const bandColor = isDarkTheme
    ? "rgba(248, 113, 113, 0.14)"
    : "rgba(153, 27, 27, 0.13)";
  const lineColor = isDarkTheme
    ? "rgba(226, 232, 240, 0.14)"
    : "rgba(15, 23, 42, 0.14)";

  const tileCount = isLight ? LIGHT_TILE_COUNT : HEAVY_TILE_COUNT;
  const overlayId = isLight ? "porasuna-ios-watermark" : "porasuna-heavy-watermark";

  return (
    <>
      <div
        id={overlayId}
        aria-hidden="true"
        className="fixed inset-0 z-[25] pointer-events-none overflow-hidden select-none"
        style={{
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
        }}
      >
        <div
          className={`absolute -inset-[45%] flex flex-col justify-center ${
            isLight ? "gap-10" : "gap-5"
          } transition-transform duration-1000 ease-in-out`}
          style={{
            transform: `translate3d(${shift.x}px, ${shift.y}px, 0) rotate(${shift.rotate}deg)`,
            backgroundImage: isHeavy
              ? `repeating-linear-gradient(
              0deg,
              ${bandColor} 0px,
              ${bandColor} 28px,
              transparent 28px,
              transparent 88px
            ), repeating-linear-gradient(
              0deg,
              ${lineColor} 0px,
              ${lineColor} 1px,
              transparent 1px,
              transparent 44px
            )`
              : undefined,
          }}
        >
          <div
            className={
              isLight
                ? "grid grid-cols-2 sm:grid-cols-3 gap-x-12 gap-y-20 px-8 py-6"
                : "grid grid-cols-4 gap-x-8 gap-y-7 px-6 py-4"
            }
          >
            {Array.from({ length: tileCount }).map((_, tileIdx) => {
              const useCrimson = tileIdx % 2 === 0;
              const cols = isLight ? 2 : 4;
              const primaryColor = isLight
                ? isDarkTheme
                  ? useCrimson
                    ? "rgba(252, 165, 165, 0.17)"
                    : "rgba(241, 245, 249, 0.18)"
                  : useCrimson
                  ? "rgba(153, 27, 27, 0.17)"
                  : "rgba(15, 23, 42, 0.18)"
                : isDarkTheme
                ? useCrimson
                  ? "rgba(248, 113, 113, 0.54)"
                  : "rgba(241, 245, 249, 0.50)"
                : useCrimson
                ? "rgba(153, 27, 27, 0.54)"
                : "rgba(15, 23, 42, 0.50)";

              const secondaryColor = isLight
                ? isDarkTheme
                  ? useCrimson
                    ? "rgba(252, 165, 165, 0.15)"
                    : "rgba(226, 232, 240, 0.15)"
                  : useCrimson
                  ? "rgba(127, 29, 29, 0.15)"
                  : "rgba(30, 41, 59, 0.15)"
                : isDarkTheme
                ? useCrimson
                  ? "rgba(252, 165, 165, 0.48)"
                  : "rgba(226, 232, 240, 0.46)"
                : useCrimson
                ? "rgba(127, 29, 29, 0.48)"
                : "rgba(30, 41, 59, 0.46)";

              return (
                <div
                  key={tileIdx}
                  className="text-center leading-tight whitespace-nowrap"
                  style={{
                    transform:
                      Math.floor(tileIdx / cols) % 2 === 1
                        ? isLight
                          ? "translateX(44px)"
                          : "translateX(60px)"
                        : undefined,
                  }}
                >
                  {lines.map((line, lineIdx) => (
                    <div
                      key={lineIdx}
                      className={
                        isLight
                          ? lineIdx === 0
                            ? "text-[11px] sm:text-[12px] font-semibold tracking-wide"
                            : "text-[10px] sm:text-[11px] font-medium font-mono"
                          : lineIdx === 0
                          ? "text-[14px] sm:text-[15px] font-extrabold tracking-wide"
                          : "text-[12px] sm:text-[13px] font-bold font-mono"
                      }
                      style={{
                        color: lineIdx === 0 ? primaryColor : secondaryColor,
                      }}
                    >
                      {line}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact clickable pill for Android Desktop-site users */}
      {isHeavy && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[35] max-w-[95vw] pointer-events-auto">
          <div className="flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-950/92 border border-rose-500/45 shadow-2xl backdrop-blur-md text-white text-[11px] sm:text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-rose-200">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-400 shrink-0" />
              <span>{HEAVY_WATERMARK_CTA_BN}</span>
            </span>
            <div className="flex items-center gap-1.5">
              {appDeepLink && (
                <a
                  href={appDeepLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B836C] hover:bg-emerald-500 text-white font-bold transition whitespace-nowrap"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>অ্যাপে খুলুন</span>
                </a>
              )}
              <Link
                href={APP_DOWNLOAD_PATH}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold transition whitespace-nowrap"
              >
                <Download className="h-3 w-3" />
                <span>ডাউনলোড</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Subtle dismissible notice for iPhone/iPad users */}
      {isLight && !iosNoticeDismissed && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[35] max-w-[94vw] pointer-events-auto">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/85 border border-slate-700/80 shadow-xl backdrop-blur-md text-slate-200 text-[11px]">
            <span className="whitespace-nowrap truncate max-w-[78vw]">
              {IOS_WATERMARK_CTA_BN}
            </span>
            <button
              type="button"
              aria-label="নোটিশ বন্ধ করুন"
              onClick={() => setIosNoticeDismissed(true)}
              className="p-0.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white transition shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
