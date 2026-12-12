"use client";

import React from "react";
import { Shield, Lock } from "lucide-react";
import type { DrmBlackoutReason } from "@/hooks/useReaderDrmShield";

interface DrmPrivacyCurtainProps {
  isActive: boolean;
  reason: DrmBlackoutReason;
  onRestore: () => void;
}

const REASON_MESSAGES: Record<DrmBlackoutReason, { badge: string; detail: string }> = {
  blur: {
    badge: "উইন্ডো ফোকাস সুরক্ষা",
    detail:
      "ব্রাউজার উইন্ডোর বাইরে ফোকাস যাওয়ায় (Snipping Tool / Alt+Tab / অন্য অ্যাপ) বইয়ের কনটেন্ট সাময়িকভাবে কালো পর্দায় সুরক্ষিত করা হয়েছে।",
  },
  visibility_hidden: {
    badge: "ট্যাব প্রাইভেসি প্রহর",
    detail:
      "ট্যাব বা স্ক্রিন মিনিমাইজ থাকায় সুরক্ষার স্বার্থে কনটেন্ট লুকানো হয়েছে।",
  },
  pagehide: {
    badge: "সেশন সুরক্ষা",
    detail: "পেইজ পরিবর্তনের সময় কপিরাইট প্রটেকশন সক্রিয় রয়েছে।",
  },
  printscreen: {
    badge: "PrintScreen প্রতিরক্ষা",
    detail:
      "PrintScreen চাপার চেষ্টা শনাক্ত হয়েছে। কপিরাইট সুরক্ষার জন্য কনটেন্ট ব্লক করা হয়েছে ও ক্লিপবোর্ড মুছে ফেলা হয়েছে।",
  },
  os_snip_hotkey: {
    badge: "Snipping / OS স্ক্রিনশট শর্টকাট প্রতিরক্ষা",
    detail:
      "সিস্টেম স্ক্রিনশট শর্টকাট (Win+Shift+S / Snipping / Cmd+Shift) শনাক্ত হওয়ায় স্ক্রিন তাৎক্ষণিকভাবে কালো করা হয়েছে।",
  },
  blocked_shortcut: {
    badge: "কপি ও ইন্সপেক্ট প্রতিরক্ষা",
    detail:
      "কপি, প্রিন্ট, সেভ বা ডেভেলপার টুলস শর্টকাট এই সিকিউর রিডারে সম্পূর্ণ নিষিদ্ধ।",
  },
  three_finger_touch: {
    badge: "৩-আঙুল স্ক্রিনশট প্রতিরক্ষা",
    detail:
      "মোবাইলে তিন আঙুলের স্ক্রিনশট/জেসচার শনাক্ত হওয়ায় কনটেন্ট তাৎক্ষণিক সুরক্ষিত করা হয়েছে।",
  },
  system_gesture_cancel: {
    badge: "সিস্টেম জেসচার প্রতিরক্ষা",
    detail:
      "সিস্টেম-লেভেল স্ক্রিন ক্যাপচার বা মাল্টি-টাচ ইন্টারসেপ্ট শনাক্ত হওয়ায় কনটেন্ট সুরক্ষিত রাখা হয়েছে।",
  },
  before_print: {
    badge: "প্রিন্ট ও PDF এক্সপোর্ট প্রতিরক্ষা",
    detail: "সুরক্ষিত ই-বুক প্রিন্ট বা PDF সেভ করা সম্পূর্ণ নিষিদ্ধ।",
  },
  copy_attempt: {
    badge: "ক্লিপবোর্ড কপি প্রতিরক্ষা",
    detail: "পাঠ্য বা ছবি কপি করা DRM নীতিমালায় নিষিদ্ধ।",
  },
  screen_capture: {
    badge: "স্ক্রিন রেকর্ডিং প্রতিরক্ষা",
    detail: "স্ক্রিন শেয়ারিং বা রেকর্ডিং চেষ্টা শনাক্ত হওয়ায় ভিউপোর্ট বন্ধ রাখা হয়েছে।",
  },
};

/**
 * Always-mounted Synchronous Privacy Curtain:
 * Controlled BOTH by CSS (`body.drm-blackout-active #porasuna-drm-curtain`) in <1ms
 * AND React state so screen capture tools never catch a pre-render frame.
 */
export function DrmPrivacyCurtain({
  isActive,
  reason,
  onRestore,
}: DrmPrivacyCurtainProps) {
  const info = REASON_MESSAGES[reason] || REASON_MESSAGES.blur;

  return (
    <div
      id="porasuna-drm-curtain"
      role="dialog"
      aria-modal="true"
      aria-label="DRM গোপনীয়তা সুরক্ষা"
      onClick={onRestore}
      className={`${
        isActive ? "flex" : "hidden"
      } fixed inset-0 z-[120] bg-black flex-col items-center justify-center p-6 text-center select-none touch-manipulation`}
      style={{
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
      }}
    >
      <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-emerald-500/40 flex items-center justify-center mb-4 text-emerald-400 shadow-2xl shadow-emerald-500/10 animate-pulse">
        <Shield className="w-8 h-8" />
      </div>

      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] font-semibold mb-3">
        <Lock className="w-3 h-3" />
        <span>{info.badge}</span>
      </div>

      <h3 className="text-lg sm:text-xl font-bold text-white mb-2 tracking-wide">
        গোপনীয়তা ও কপিরাইট সুরক্ষা চালু
      </h3>

      <p className="text-xs sm:text-sm text-slate-400 max-w-sm mb-6 leading-relaxed">
        {info.detail}
      </p>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRestore();
        }}
        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-emerald-500/20 transition"
      >
        পড়া চালিয়ে যান
      </button>
    </div>
  );
}
