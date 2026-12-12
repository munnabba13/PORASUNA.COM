"use client";

import React from "react";
import { Loader2, Sparkles, CheckCircle2 } from "lucide-react";

interface ReaderLoadingOverlayProps {
  loadingMessage: string;
  isFirstTimeLoad: boolean;
  subtitle?: string;
  overlayMode?: "absolute" | "full";
}

export function ReaderLoadingOverlay({
  loadingMessage,
  isFirstTimeLoad,
  subtitle = "নিরাপদ রিডার প্রস্তুত হচ্ছে...",
  overlayMode = "absolute",
}: ReaderLoadingOverlayProps) {
  const wrapperClass =
    overlayMode === "absolute"
      ? "absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950 text-white p-4 sm:p-8 overflow-y-auto"
      : "h-full flex flex-col items-center justify-center bg-slate-950 text-white p-4 sm:p-8 overflow-y-auto";

  if (!isFirstTimeLoad) {
    return (
      <div className={wrapperClass}>
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-9 h-9 animate-spin text-emerald-400" />
          <p className="text-sm font-medium text-slate-300">{loadingMessage}</p>
          <span className="text-xs text-slate-500 font-mono">{subtitle}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <div className="max-w-md w-full rounded-2xl bg-slate-900/90 border border-slate-800 shadow-2xl p-5 sm:p-7 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
        </div>

        <div className="space-y-2">
          <h3 className="text-base sm:text-lg font-bold text-white flex items-center justify-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>প্রথমবার লোড হচ্ছে</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            আপনার ডিভাইসে এই ই-বুকটি প্রথমবার লোড হতে কিছুটা সময় লাগতে পারে। অনুগ্রহ করে অপেক্ষা করুন এবং সম্পূর্ণ ই-বুকটি লোড হওয়া পর্যন্ত রিডারটি বন্ধ করবেন না।
          </p>
        </div>

        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-left space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-300">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>একবারই লোড করতে হবে!</span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
            সম্পূর্ণ লোড হয়ে গেলে পরবর্তীতে এই ডিভাইসে ই-বুকটি সরাসরি ও দ্রুত ওপেন হবে। নতুন কোনো ডিভাইসে প্রথমবার প্রবেশ করলে আবারও একবার লোড হতে সময় লাগতে পারে।
          </p>
        </div>

        <div className="pt-1 space-y-1">
          <p className="text-xs font-medium text-emerald-400">{loadingMessage}</p>
          <p className="text-[11px] text-slate-400">
            ধৈর্য ধরুন, আপনার ই-বুকটি প্রস্তুত হচ্ছে।
          </p>
        </div>
      </div>
    </div>
  );
}
