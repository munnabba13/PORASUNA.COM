"use client";

import React, { useEffect, useState } from "react";
import {
  Loader2,
  Sparkles,
  CheckCircle2,
  WifiOff,
  WrapText,
  BookOpen,
  RotateCcw,
  ArrowLeft,
} from "lucide-react";
import { toBengaliNumerals } from "@/lib/utils";

export interface ReaderLoadingStage {
  label: string;
  done: boolean;
  active: boolean;
}

interface ReaderLoadingOverlayProps {
  loadingMessage: string;
  isFirstTimeLoad: boolean;
  subtitle?: string;
  overlayMode?: "absolute" | "full";
  progress?: number;
  detailMessage?: string;
  isOffline?: boolean;
  variant?: "book" | "reflow" | "layout";
  stages?: ReaderLoadingStage[];
  onRetry?: () => void;
  onCancel?: () => void;
}

export function ReaderLoadingOverlay({
  loadingMessage,
  isFirstTimeLoad,
  subtitle = "বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে।",
  overlayMode = "absolute",
  progress,
  detailMessage,
  isOffline = false,
  variant = "book",
  stages,
  onRetry,
  onCancel,
}: ReaderLoadingOverlayProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    setElapsedSeconds(0);
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [variant]);

  const wrapperClass =
    overlayMode === "absolute"
      ? "absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/95 backdrop-blur-md text-white p-4 sm:p-8 overflow-y-auto"
      : "h-full flex flex-col items-center justify-center bg-slate-950 text-white p-4 sm:p-8 overflow-y-auto";

  const hasProgress = typeof progress === "number" && Number.isFinite(progress);
  const clampedProgress = hasProgress
    ? Math.max(0, Math.min(100, Math.round(progress)))
    : null;
  const isReflow = variant === "reflow" || variant === "layout";

  const heading = isReflow
    ? variant === "layout"
      ? "লেআউট প্রস্তুত হচ্ছে"
      : "রিফ্লো ভিউ বিল্ড হচ্ছে"
    : isFirstTimeLoad
    ? "প্রথমবার বইটি লোড হচ্ছে"
    : isOffline
    ? "অফলাইন থেকে বইটি প্রস্তুত হচ্ছে"
    : "বইটি লোড হচ্ছে";

  const defaultBody = isReflow
    ? "বইয়ের সাইজ বড় হওয়ায় ফন্ট, টেক্সট এবং পেজ রিফ্লো বিল্ড হতে কিছুক্ষণ সময় লাগছে। অনুগ্রহ করে অপেক্ষা করুন।"
    : isFirstTimeLoad
    ? "আপনার ডিভাইসে এই ই-বুকটি প্রথমবার লোড হতে কিছুটা সময় লাগতে পারে। বইয়ের সাইজ বড় হওয়ায় ফন্ট এবং পেজ বিল্ড হতে সময় লাগছে — সম্পূর্ণ লোড হওয়া পর্যন্ত রিডারটি বন্ধ করবেন না।"
    : "বইয়ের সাইজ বড় হওয়ায় বইয়ের ফন্ট এবং পেজ বিল্ড হতে কিছুক্ষণ সময় লাগছে। পুরো বইটি সম্পূর্ণ লোড হওয়া পর্যন্ত অনুগ্রহ করে অপেক্ষা করুন।";

  const IconComp = isReflow ? WrapText : BookOpen;

  return (
    <div
      className={wrapperClass}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="max-w-md w-full rounded-2xl bg-slate-900/95 border border-slate-800 shadow-2xl p-5 sm:p-7 text-center space-y-4">
        <div className="mx-auto relative w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
          <IconComp className="w-6 h-6 text-emerald-400" />
          <Loader2 className="absolute -top-1.5 -right-1.5 w-5 h-5 animate-spin text-teal-300 bg-slate-900 rounded-full p-0.5 border border-emerald-500/40" />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <h3 className="text-base sm:text-lg font-bold text-white flex items-center justify-center gap-1.5">
              {!isReflow && (
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>{heading}</span>
            </h3>
            {isOffline && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 border border-amber-500/40 text-amber-300">
                <WifiOff className="w-3 h-3" />
                অফলাইন ভল্ট
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {defaultBody}
          </p>
        </div>

        {/* Real Progress Bar + Percentage */}
        <div className="space-y-2 pt-1 text-left">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-400 truncate">
              {loadingMessage}
            </span>
            {clampedProgress !== null && (
              <span className="font-mono font-bold text-emerald-300 shrink-0">
                {toBengaliNumerals(clampedProgress)}%
              </span>
            )}
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-800 border border-slate-700/70 overflow-hidden relative">
            {clampedProgress !== null ? (
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 transition-all duration-300 ease-out relative overflow-hidden"
                style={{ width: `${Math.max(4, clampedProgress)}%` }}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-pulse" />
              </div>
            ) : (
              <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 animate-pulse" />
            )}
          </div>

          <p className="text-[11px] text-slate-400 leading-snug">
            {detailMessage || subtitle}
          </p>
        </div>

        {/* Step-by-step stage pills */}
        {stages && stages.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
            {stages.map((st) => (
              <span
                key={st.label}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition ${
                  st.done
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                    : st.active
                    ? "bg-teal-500/20 border-teal-400/50 text-white animate-pulse"
                    : "bg-slate-800/70 border-slate-700/60 text-slate-500"
                }`}
              >
                {st.done && <CheckCircle2 className="w-2.5 h-2.5" />}
                <span>{st.label}</span>
              </span>
            ))}
          </div>
        )}

        {isFirstTimeLoad && !isReflow && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-left space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>একবারই লোড করতে হবে!</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              সম্পূর্ণ লোড হয়ে গেলে এই ডিভাইসে বইটি স্বয়ংক্রিয়ভাবে সংরক্ষিত থাকবে এবং পরবর্তীতে অনেক দ্রুত ওপেন হবে।
            </p>
          </div>
        )}

        {elapsedSeconds >= 8 && !isReflow && (
          <p className="text-[11px] text-amber-300/90 leading-relaxed">
            চলছে ({toBengaliNumerals(elapsedSeconds)} সেকেন্ড) — বড় বই বা বেশি পেজের ক্ষেত্রে ফন্ট ও পেজ বিল্ড হতে একটু বেশি সময় লাগতে পারে।
          </p>
        )}

        {(onCancel || (onRetry && elapsedSeconds >= 25)) && (
          <div className="pt-1 flex items-center justify-center gap-2">
            {onRetry && elapsedSeconds >= 25 && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                আবার চেষ্টা করুন
              </button>
            )}
            {onCancel && elapsedSeconds >= 12 && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                ফিরে যান
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
