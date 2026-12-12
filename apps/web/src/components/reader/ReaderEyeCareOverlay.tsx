"use client";

import React from "react";
import { Eye } from "lucide-react";

interface ReaderEyeCareOverlayProps {
  /** 0 to 60 percentage for warm amber blue-light filter */
  warmth: number;
  isHudVisible: boolean;
  onShowHud: () => void;
}

/**
 * Shared pointer-safe warm blue-light filter & floating HUD restore pill
 * when immersive tap-to-hide HUD mode is active.
 */
export function ReaderEyeCareOverlay({
  warmth,
  isHudVisible,
  onShowHud,
}: ReaderEyeCareOverlayProps) {
  const normalized = Math.max(0, Math.min(60, warmth));
  const amberAlpha = parseFloat((normalized * 0.0055).toFixed(3));
  const multiplyAlpha = parseFloat((normalized * 0.007).toFixed(3));

  return (
    <>
      {normalized > 0 && (
        <>
          <div
            aria-hidden="true"
            className="fixed inset-0 z-20 pointer-events-none transition-colors duration-200"
            style={{
              backgroundColor: `rgba(255, 162, 48, ${multiplyAlpha})`,
              mixBlendMode: "multiply",
            }}
          />
          <div
            aria-hidden="true"
            className="fixed inset-0 z-20 pointer-events-none transition-colors duration-200"
            style={{
              backgroundColor: `rgba(245, 145, 30, ${amberAlpha})`,
            }}
          />
        </>
      )}

      {/* Discreet Floating HUD Restore Button when toolbars are hidden */}
      {!isHudVisible && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onShowHud();
          }}
          className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 hover:bg-slate-900/95 border border-slate-700/70 backdrop-blur-md text-slate-200 text-[11px] font-medium shadow-lg transition-all duration-200 animate-in fade-in"
          title="টুলবার ও কন্ট্রোল দেখান"
        >
          <Eye className="w-3.5 h-3.5 text-emerald-400" />
          <span>টুলবার দেখান</span>
        </button>
      )}
    </>
  );
}
