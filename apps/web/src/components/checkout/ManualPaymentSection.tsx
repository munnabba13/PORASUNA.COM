"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  PhoneCall,
  Copy,
  Check,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  QrCode,
  ZoomIn,
  X,
  ChevronDown,
  ChevronUp,
  Info,
  Smartphone,
  Hash,
  BookOpen,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import {
  getAvailableManualProviders,
  getQrPosterForProvider,
  getReceivingNumberForProvider,
  isManualProviderEnabled,
  MANUAL_PROVIDER_META,
  MANUAL_PROVIDER_ORDER,
  ManualProviderChoice,
  OFFICIAL_SUPPORT_CONTACT,
  OFFICIAL_SUPPORT_TEL,
  PaymentsGatewayConfig,
  resolveEffectiveManualProvider,
} from "@/lib/payment-config";
import { formatBDT } from "@/lib/utils";

interface ManualPaymentSectionProps {
  config: PaymentsGatewayConfig;
  manualProvider: ManualProviderChoice;
  onChangeProvider: (provider: ManualProviderChoice) => void;
  payableAmount: number | string;
  senderPhone: string;
  onChangeSenderPhone: (val: string) => void;
  transactionId: string;
  onChangeTransactionId: (val: string) => void;
  errorMsg?: string | null;
}

export function ManualPaymentSection({
  config,
  manualProvider,
  onChangeProvider,
  payableAmount,
  senderPhone,
  onChangeSenderPhone,
  transactionId,
  onChangeTransactionId,
  errorMsg,
}: ManualPaymentSectionProps) {
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [qrImgFailed, setQrImgFailed] = useState(false);
  const [showFullInstructions, setShowFullInstructions] = useState(false);

  const availableProviders = getAvailableManualProviders(config);
  const effectiveProvider = resolveEffectiveManualProvider(config, manualProvider);
  const meta = MANUAL_PROVIDER_META[effectiveProvider];
  const isBkashSelected = meta.method === "BKASH";
  const isMerchantSelected = meta.accountType === "merchant";
  const activeNumber = getReceivingNumberForProvider(config, effectiveProvider);
  const qrPoster = getQrPosterForProvider(config, effectiveProvider);
  const hasVisibleQr = Boolean(qrPoster.enabled && qrPoster.url && !qrImgFailed);
  const customBackendInstructions = (config.manual_instructions || "").trim();

  useEffect(() => {
    setQrImgFailed(false);
    setQrZoomOpen(false);
  }, [effectiveProvider, qrPoster.url]);

  // Show enabled channels and any configured-but-disabled channels (with Inactive badge, never exposing disabled numbers)
  const displayableProviders = MANUAL_PROVIDER_ORDER.filter((p) => {
    const enabled = isManualProviderEnabled(config, p);
    const hasConfiguredNumber = Boolean(getReceivingNumberForProvider(config, p));
    return enabled || hasConfiguredNumber;
  });

  const bkashOptions = displayableProviders.filter((p) => MANUAL_PROVIDER_META[p].method === "BKASH");
  const nagadOptions = displayableProviders.filter((p) => MANUAL_PROVIDER_META[p].method === "NAGAD");

  const handleCopyReceivingNumber = () => {
    if (!activeNumber || typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(activeNumber).catch(() => {});
    setCopiedNumber(true);
    setTimeout(() => setCopiedNumber(false), 2000);
  };

  if (!config.manual_enabled || availableProviders.length === 0) {
    return (
      <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-200 space-y-2">
        <div className="flex items-start gap-2 font-bold">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>ম্যানুয়াল / মার্চেন্ট পেমেন্ট বর্তমানে সাময়িকভাবে বন্ধ রয়েছে।</span>
        </div>
        <p className="text-[11px] leading-relaxed">
          অনুগ্রহ করে সক্রিয় পেমেন্ট গেটওয়ে ব্যবহার করুন অথবা সরাসরি পেমেন্ট সাপোর্ট নম্বরে{" "}
          <a href={OFFICIAL_SUPPORT_TEL} className="font-black underline text-[#075E59]">
            {OFFICIAL_SUPPORT_CONTACT}
          </a>{" "}
          কল করুন।
        </p>
      </div>
    );
  }

  const renderProviderButton = (optKey: ManualProviderChoice) => {
    const opt = MANUAL_PROVIDER_META[optKey];
    const isEnabled = isManualProviderEnabled(config, optKey);
    const isSelected = isEnabled && effectiveProvider === optKey;
    const isBkash = opt.method === "BKASH";

    return (
      <button
        key={optKey}
        type="button"
        role="tab"
        data-testid={`provider-tab-${optKey}`}
        aria-selected={isSelected}
        disabled={!isEnabled}
        onClick={() => {
          if (isEnabled) onChangeProvider(optKey);
        }}
        className={`relative p-2.5 rounded-xl border text-left transition-all flex items-start justify-between gap-2 min-w-0 ${
          !isEnabled
            ? "bg-slate-100/80 dark:bg-slate-800/50 text-slate-400 border-slate-200 dark:border-slate-700 opacity-65 cursor-not-allowed"
            : isSelected
            ? isBkash
              ? "bg-[#E2136E] text-white border-[#E2136E] shadow-md ring-2 ring-[#E2136E]/25 cursor-pointer"
              : "bg-[#ED1C24] text-white border-[#ED1C24] shadow-md ring-2 ring-[#ED1C24]/25 cursor-pointer"
            : "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-slate-300 hover:bg-slate-50/80 cursor-pointer"
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`inline-flex items-center justify-center h-5 px-1.5 rounded text-[10px] font-black tracking-tight shrink-0 ${
                !isEnabled
                  ? "bg-slate-200 text-slate-500"
                  : isSelected
                  ? "bg-white/20 text-white"
                  : isBkash
                  ? "bg-pink-100 text-[#E2136E]"
                  : "bg-red-100 text-[#ED1C24]"
              }`}
            >
              {isBkash ? "bKash" : "Nagad"}
            </span>
            <span className="font-bold text-xs leading-tight break-words">
              {opt.labelBn}
            </span>
          </div>
          <div
            className={`text-[11px] font-medium leading-snug ${
              !isEnabled
                ? "text-slate-400"
                : isSelected
                ? "text-white/90"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {opt.actionEn} ({opt.accountType === "merchant" ? "Merchant" : "Personal"})
          </div>
        </div>

        <span
          className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
            !isEnabled
              ? "bg-slate-200 text-slate-500"
              : isSelected
              ? "bg-white text-slate-900"
              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
          }`}
        >
          {!isEnabled ? (
            "বন্ধ"
          ) : isSelected ? (
            <>
              <Check className="h-2.5 w-2.5 text-emerald-600 stroke-[3]" />
              <span>নির্বাচিত</span>
            </>
          ) : (
            "সক্রিয়"
          )}
        </span>
      </button>
    );
  };

  return (
    <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3.5 sm:p-4 space-y-3.5 animate-in fade-in duration-200 text-xs min-w-0">
      {/* 1. Payment Channel Selection (Personal vs Merchant bKash & Nagad) */}
      <div className="space-y-2.5" role="tablist" aria-label="বিকাশ ও নগদ পেমেন্ট মেথড নির্বাচন">
        {bkashOptions.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#E2136E] flex items-center justify-between gap-2">
              <span>bKash (বিকাশ)</span>
              <span className="text-slate-500 font-semibold normal-case text-[10px]">
                {bkashOptions.length === 2
                  ? "Personal & Merchant"
                  : MANUAL_PROVIDER_META[bkashOptions[0]].actionEn}
              </span>
            </div>
            <div className={`grid gap-2.5 ${bkashOptions.length >= 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
              {bkashOptions.map(renderProviderButton)}
            </div>
          </div>
        )}

        {nagadOptions.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#ED1C24] flex items-center justify-between gap-2">
              <span>Nagad (নগদ)</span>
              <span className="text-slate-500 font-semibold normal-case text-[10px]">
                {nagadOptions.length === 2
                  ? "Personal & Merchant"
                  : MANUAL_PROVIDER_META[nagadOptions[0]].actionEn}
              </span>
            </div>
            <div className={`grid gap-2.5 ${nagadOptions.length >= 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
              {nagadOptions.map(renderProviderButton)}
            </div>
          </div>
        )}
      </div>

      {/* 2. Payment Account Details + Dedicated Scannable QR Code Grid */}
      <div
        className={`grid gap-4 items-stretch ${
          hasVisibleQr ? "grid-cols-1 md:grid-cols-12" : "grid-cols-1"
        }`}
      >
        {/* Account & Support Info Card */}
        <div
          className={`${
            hasVisibleQr ? "md:col-span-5" : ""
          } rounded-2xl border p-3.5 sm:p-4 flex flex-col justify-between gap-3 min-w-0 ${
            isBkashSelected
              ? "bg-pink-50/75 dark:bg-pink-950/20 border-pink-200 dark:border-pink-900/40"
              : "bg-orange-50/75 dark:bg-orange-950/20 border-orange-200 dark:border-orange-900/40"
          }`}
        >
          <div className="space-y-3">
            {/* Account Type & Channel Status Badges */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                data-testid="manual-account-type-badge"
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${
                  isMerchantSelected
                    ? "bg-[#12141F] text-white dark:bg-white dark:text-slate-900"
                    : "bg-white text-slate-800 border border-slate-300 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700"
                }`}
              >
                {isMerchantSelected ? "Merchant • Make Payment" : "Personal • Send Money"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                <span>সক্রিয় মেথড</span>
              </span>
            </div>

            {/* Receiving Account Number Box */}
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 p-3.5 space-y-2.5 shadow-2xs">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>{meta.instructionHeadingBn}:</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <strong
                  data-testid="manual-receiving-number"
                  className={`font-mono text-lg sm:text-xl font-black tracking-wider break-all ${
                    isBkashSelected ? "text-[#E2136E]" : "text-[#ED1C24]"
                  }`}
                >
                  {activeNumber}
                </strong>
                <button
                  type="button"
                  onClick={handleCopyReceivingNumber}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 active:scale-[0.98] transition cursor-pointer shrink-0 min-h-[38px]"
                >
                  {copiedNumber ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-700 dark:text-emerald-400">কপি হয়েছে</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>নম্বর কপি করুন</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Exact Payable Amount */}
            <div className="flex items-center justify-between gap-2 rounded-xl bg-white/95 dark:bg-slate-900/80 px-3.5 py-2.5 border border-slate-200/80 dark:border-slate-700">
              <span className="font-semibold text-slate-700 dark:text-slate-200 text-xs">
                প্রদেয় পরিমাণ ({meta.actionBn}):
              </span>
              <strong className="text-base sm:text-lg font-black text-[#075E59] dark:text-emerald-400">
                {formatBDT(payableAmount)}
              </strong>
            </div>
          </div>

          {/* Official Customer Support Helpline Box (Clean Layout — stacks cleanly in split QR view) */}
          <div
            className={`rounded-xl bg-emerald-50/95 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 p-3 flex gap-2.5 ${
              hasVisibleQr
                ? "flex-col"
                : "flex-col sm:flex-row sm:items-center justify-between"
            }`}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-bold text-[#075E59] dark:text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>অফিসিয়াল সাপোর্ট নম্বর (পেমেন্ট নম্বর নয়)</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                {meta.actionBn} করার আগে ও সাবমিটের পর কল করে নিশ্চিত হোন।
              </p>
            </div>
            <a
              href={OFFICIAL_SUPPORT_TEL}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#075E59] hover:bg-[#054844] text-white font-mono font-black text-xs px-3.5 py-2 shadow-xs transition shrink-0 min-h-[38px] ${
                hasVisibleQr ? "w-full" : ""
              }`}
            >
              <PhoneCall className="h-3.5 w-3.5 shrink-0" />
              <span>কল করুন: {OFFICIAL_SUPPORT_CONTACT}</span>
            </a>
          </div>
        </div>

        {/* Dedicated Large Scannable QR Code Payment Card */}
        {hasVisibleQr && qrPoster.url && (
          <div
            data-testid="payment-qr-poster-card"
            className="md:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-4 flex flex-col items-center justify-between gap-3 shadow-xs min-w-0"
          >
            <div className="w-full flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <QrCode
                  className={`h-4 w-4 shrink-0 ${
                    isBkashSelected ? "text-[#E2136E]" : "text-[#ED1C24]"
                  }`}
                />
                <span className="font-bold text-xs text-slate-900 dark:text-slate-100">
                  {meta.labelBn} QR
                </span>
              </div>
              <button
                type="button"
                data-testid="payment-qr-enlarge-btn"
                onClick={() => setQrZoomOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer shrink-0 transition"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                <span>বড় করে দেখুন</span>
              </button>
            </div>

            {/* Clean White High-Contrast QR Frame — Preserves Original Aspect Ratio */}
            <button
              type="button"
              onClick={() => setQrZoomOpen(true)}
              className="w-full max-w-[260px] sm:max-w-[300px] lg:max-w-[320px] bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs cursor-zoom-in hover:border-slate-300 transition flex items-center justify-center mx-auto"
              title="বড় করে স্ক্যান করুন"
            >
              <img
                data-testid="payment-qr-image"
                src={qrPoster.url}
                alt={`${meta.labelEn} QR Code Poster`}
                onError={() => setQrImgFailed(true)}
                className="w-full h-auto max-h-[340px] sm:max-h-[380px] object-contain mx-auto select-none"
              />
            </button>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug text-center max-w-xs">
              আপনার {isBkashSelected ? "বিকাশ" : "নগদ"} অ্যাপ দিয়ে QR স্ক্যান করে{" "}
              <strong className="text-slate-700 dark:text-slate-200">{meta.actionBn}</strong> সম্পন্ন করুন।
            </p>
          </div>
        )}
      </div>

      {/* QR Code Full-Contrast Enlarge Modal */}
      {qrZoomOpen && qrPoster.enabled && qrPoster.url && (
        <div
          data-testid="payment-qr-zoom-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setQrZoomOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl border border-slate-200 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="text-left min-w-0">
                <div className="text-sm sm:text-base font-black text-slate-900 truncate">
                  {meta.labelBn} QR পোস্টার
                </div>
                <div className="text-xs font-mono font-bold text-slate-500">
                  {meta.actionBn}: {activeNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrZoomOpen(false)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
                aria-label="Close QR Preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 flex items-center justify-center">
              <img
                src={qrPoster.url}
                alt={`${meta.labelEn} Large QR`}
                className="w-full max-w-[340px] sm:max-w-[400px] h-auto max-h-[62vh] object-contain mx-auto select-none"
              />
            </div>
            <p className="text-xs text-slate-600">
              প্রদেয় পরিমাণ:{" "}
              <strong className="text-[#075E59]">{formatBDT(payableAmount)}</strong> • পেমেন্ট শেষে নিচে TrxID সাবমিট করুন।
            </p>
          </div>
        </div>
      )}

      {/* 3. Structured & Expandable Payment Instructions */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Info className="h-4 w-4 text-[#075E59] shrink-0" />
            <p className="font-bold text-xs text-slate-900 dark:text-white">
              <span>পেমেন্ট নির্দেশাবলি:</span>{" "}
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                ({meta.shortTitleBn} — {meta.actionBn})
              </span>
            </p>
          </div>

          <button
            type="button"
            aria-expanded={showFullInstructions}
            onClick={() => setShowFullInstructions((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#075E59] dark:text-emerald-300 font-bold text-[11px] cursor-pointer transition shrink-0"
          >
            <span>
              {showFullInstructions ? "সংক্ষিপ্ত নির্দেশনা" : "সম্পূর্ণ নির্দেশনা দেখুন"}
            </span>
            {showFullInstructions ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Compact Numbered Quick Steps (Always Visible, Zero Clutter) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-2.5 flex items-start gap-2">
            <span className="h-5 w-5 rounded-full bg-[#075E59] text-white font-black text-[10px] flex items-center justify-center shrink-0">
              ১
            </span>
            <span className="text-slate-700 dark:text-slate-200 leading-snug">
              পেমেন্টের আগে{" "}
              <a href={OFFICIAL_SUPPORT_TEL} className="font-mono font-bold text-[#075E59] underline">
                {OFFICIAL_SUPPORT_CONTACT}
              </a>{" "}
              নম্বরে কল করে নিশ্চিত হোন।
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-2.5 flex items-start gap-2">
            <span className="h-5 w-5 rounded-full bg-[#075E59] text-white font-black text-[10px] flex items-center justify-center shrink-0">
              ২
            </span>
            <span className="text-slate-700 dark:text-slate-200 leading-snug">
              {isBkashSelected ? "বিকাশ" : "নগদ"} অ্যাপ থেকে{" "}
              <strong>{meta.actionBn}</strong> ({activeNumber}) সম্পন্ন করুন।
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-2.5 flex items-start gap-2">
            <span className="h-5 w-5 rounded-full bg-[#075E59] text-white font-black text-[10px] flex items-center justify-center shrink-0">
              ৩
            </span>
            <span className="text-slate-700 dark:text-slate-200 leading-snug">
              নিচে Sender Number ও <strong>TrxID</strong> সাবমিট করে সাপোর্ট নম্বরে জানান।
            </span>
          </div>
        </div>

        {/* Expandable Complete Backend-Preserved Instructions */}
        {showFullInstructions && (
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-[11px] sm:text-xs text-slate-700 dark:text-slate-200 leading-relaxed animate-in fade-in duration-150">
            <ol className="space-y-1.5 list-none pl-0">
              <li>
                <span className="font-bold text-[#075E59]">১.</span> {meta.actionBn} করার আগে অবশ্যই আমাদের পেমেন্ট সাপোর্ট নম্বর{" "}
                <a href={OFFICIAL_SUPPORT_TEL} className="font-mono font-black text-[#075E59] underline">
                  {OFFICIAL_SUPPORT_CONTACT}
                </a>
                -এ ফোন করে যোগাযোগ করে নিন।
              </li>
              <li>
                <span className="font-bold text-[#075E59]">২.</span> আমাদের প্রতিনিধির সঙ্গে যোগাযোগ করে নিশ্চিত হওয়ার পর আপনার{" "}
                {isBkashSelected ? "বিকাশ" : "নগদ"} অ্যাপ থেকে{" "}
                <strong className="underline">{meta.actionBn}</strong> অপশনে গিয়ে প্রদর্শিত{" "}
                <strong className={isBkashSelected ? "text-[#E2136E]" : "text-[#ED1C24]"}>
                  {meta.stepMethodLabel}
                </strong>{" "}
                নম্বরে (<span className="font-mono font-bold">{activeNumber}</span>) পেমেন্ট সম্পন্ন করুন।
              </li>
              <li>
                <span className="font-bold text-[#075E59]">৩.</span> {meta.actionBn} সফল হলে আপনার ব্যবহৃত মোবাইল নম্বর এবং Transaction ID (TrxID) নিচের ফর্মে সাবমিট করুন।
              </li>
              <li>
                <span className="font-bold text-[#075E59]">৪.</span> পেমেন্টের তথ্য সাবমিট করার পর আবার{" "}
                <a href={OFFICIAL_SUPPORT_TEL} className="font-mono font-black text-[#075E59] underline">
                  {OFFICIAL_SUPPORT_CONTACT}
                </a>{" "}
                নম্বরে যোগাযোগ করে আপনার Sender Mobile Number এবং Transaction ID জানিয়ে দিন।
              </li>
              <li>
                <span className="font-bold text-[#075E59]">৫.</span> এতে দ্রুত পেমেন্ট ভেরিফিকেশন সম্পন্ন করে আপনার কেনা E-book বা Combo Package-এর অ্যাক্সেস ও অফিসিয়াল পেমেন্ট রশিদ প্রদান করা সম্ভব হবে।
              </li>
            </ol>

            {customBackendInstructions && (
              <div className="p-3 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-950 dark:text-amber-200 whitespace-pre-line">
                {customBackendInstructions}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Mandatory Payment Submission Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5 min-w-0">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
            <Smartphone className="h-3.5 w-3.5 text-[#075E59] shrink-0" />
            <span>আপনার প্রেরক মোবাইল নম্বর (Sender Mobile Number) *</span>
          </label>
          <Input
            type="tel"
            inputMode="tel"
            placeholder="01XXXXXXXXX"
            value={senderPhone}
            onChange={(e) => onChangeSenderPhone(e.target.value)}
            className="h-11 text-sm bg-white dark:bg-slate-900 font-mono border-slate-300 focus-visible:ring-[#075E59]"
            required
          />
        </div>

        <div className="space-y-1.5 min-w-0">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
            <Hash className="h-3.5 w-3.5 text-[#075E59] shrink-0" />
            <span>ট্রানজেকশন আইডি (Transaction ID / TrxID) *</span>
          </label>
          <Input
            type="text"
            placeholder="যেমন: BKL9X87ZQ2"
            value={transactionId}
            onChange={(e) => onChangeTransactionId(e.target.value.toUpperCase())}
            className="h-11 text-sm bg-white dark:bg-slate-900 uppercase font-mono border-slate-300 focus-visible:ring-[#075E59]"
            required
          />
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span className="leading-snug">{errorMsg}</span>
        </div>
      )}
    </div>
  );
}

export function ManualPaymentSuccessCard({
  submission,
  catalogHref = "/ebooks",
}: {
  submission: any;
  catalogHref?: string;
}) {
  const [verified, setVerified] = useState<boolean>(
    Boolean(submission?.auto_verified || submission?.order_status === "COMPLETED")
  );
  const [liveReceiptStatus, setLiveReceiptStatus] = useState<string>(
    submission?.receipt_status || (verified ? "ISSUED" : "PENDING_VERIFICATION")
  );

  useEffect(() => {
    const initialDone = Boolean(submission?.auto_verified || submission?.order_status === "COMPLETED");
    setVerified(initialDone);
    if (initialDone || !submission?.order_id) return;

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 30; // Poll up to 2 minutes (every 4s) for incoming SMS webhook confirmation

    const timer = setInterval(async () => {
      attempts += 1;
      if (cancelled || attempts > maxAttempts) {
        clearInterval(timer);
        return;
      }
      try {
        const res: any = await apiClient.get(`/orders/${submission.order_id}`);
        if (!cancelled && res?.success && res.data?.order_status === "COMPLETED") {
          setVerified(true);
          setLiveReceiptStatus("ISSUED");
          clearInterval(timer);
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("cartchange"));
            window.dispatchEvent(new Event("librarychange"));
          }
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [submission?.order_id, submission?.auto_verified, submission?.order_status]);

  return (
    <div className="p-6 sm:p-10 text-center border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-3xl max-w-2xl mx-auto space-y-5 animate-in fade-in duration-300">
      <div className="h-16 w-16 bg-emerald-100 dark:bg-emerald-900/50 text-[#07866F] rounded-full flex items-center justify-center mx-auto shadow-md">
        <CheckCircle2 className="h-10 w-10" />
      </div>

      {verified && (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold shadow-xs">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>স্বয়ংক্রিয় SMS ভেরিফিকেশন সম্পন্ন</span>
        </div>
      )}

      <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
        {verified ? "পেমেন্ট যাচাই সম্পন্ন ও বই আনলক হয়েছে!" : "পেমেন্ট তথ্য সফলভাবে জমা হয়েছে!"}
      </h2>

      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
        {verified ? (
          <>
            আপনার পেমেন্ট সফলভাবে নিশ্চিত হয়েছে ({liveReceiptStatus})। আপনার কেনা ডিজিটাল ই-বুক এখন <strong>&lsquo;আমার লাইব্রেরি&rsquo;</strong>-তে পড়ার জন্য প্রস্তুত।
          </>
        ) : (
          <>
            আপনার অর্ডারটি <strong>পেন্ডিং (যাচাইয়ের অপেক্ষায়)</strong> রয়েছে। SMS ভেরিফিকেশন বা অ্যাডমিন অনুমোদন সম্পন্ন হলেই আপনার কেনা বই বা কম্বো প্যাকেজ লাইব্রেরিতে আনলক হবে।
          </>
        )}
      </p>

      {/* Post-submission call reminder to 01570263959 (shown only while pending) */}
      {!verified && (
        <div className="max-w-md mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 text-left space-y-2.5">
          <p className="text-xs font-bold text-amber-950 dark:text-amber-200 leading-relaxed">
            দ্রুত পেমেন্ট ভেরিফিকেশনের জন্য এখনই আমাদের অফিসিয়াল সাপোর্ট নম্বরে যোগাযোগ করে আপনার Sender Mobile Number ও Transaction ID জানিয়ে দিন:
          </p>
          <a
            href={OFFICIAL_SUPPORT_TEL}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#07866F] hover:bg-[#075E59] text-white font-mono font-black text-sm px-4 py-2.5 transition shadow-xs w-full sm:w-auto"
          >
            <PhoneCall className="h-4 w-4" />
            <span>কল করুন: {OFFICIAL_SUPPORT_CONTACT}</span>
          </a>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 rounded-2xl text-left text-xs space-y-2.5 max-w-md mx-auto shadow-sm">
        {(submission.receipt_number || submission.invoice_number) && (
          <div className="flex justify-between gap-2 flex-wrap">
            <span className="text-slate-500">রশিদ নম্বর (Receipt Slip):</span>
            <span className="font-bold font-mono text-slate-900 dark:text-white break-all">
              {submission.receipt_number || submission.invoice_number}
            </span>
          </div>
        )}
        <div className="flex justify-between gap-2 flex-wrap">
          <span className="text-slate-500">অর্ডার নম্বর:</span>
          <span className="font-bold font-mono text-slate-800 dark:text-slate-200 break-all">
            {submission.order_number}
          </span>
        </div>
        <div className="flex justify-between gap-2 flex-wrap">
          <span className="text-slate-500">পেমেন্ট মেথড:</span>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {submission.gateway_name}
          </span>
        </div>
        {submission.account_type && (
          <div className="flex justify-between gap-2 flex-wrap">
            <span className="text-slate-500">অ্যাকাউন্ট ধরন:</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold text-[11px] text-slate-800 dark:text-slate-200">
              {submission.account_type === "merchant"
                ? "মার্চেন্ট (Make Payment)"
                : "পার্সোনাল (Send Money)"}
            </span>
          </div>
        )}
        {submission.receiving_account_number && (
          <div className="flex justify-between gap-2 flex-wrap">
            <span className="text-slate-500">রিসিভিং নম্বর:</span>
            <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
              {submission.receiving_account_number}
            </span>
          </div>
        )}
        <div className="flex justify-between gap-2 flex-wrap">
          <span className="text-slate-500">প্রেরক মোবাইল:</span>
          <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
            {submission.sender_phone}
          </span>
        </div>
        <div className="flex justify-between gap-2 flex-wrap">
          <span className="text-slate-500">ট্রানজেকশন আইডি (TrxID):</span>
          <span className="font-bold font-mono text-[#07866F] break-all">
            {submission.transaction_id}
          </span>
        </div>
        <div className="flex justify-between border-t border-slate-100 dark:border-slate-800 pt-2.5">
          <span className="text-slate-700 dark:text-slate-300 font-bold">পরিশোধিত পরিমাণ:</span>
          <span className="font-black text-[#07866F] text-sm">
            ৳{submission.payable_amount}
          </span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        {verified ? (
          <Button asChild className="w-full sm:w-auto bg-[#07866F] hover:bg-[#075E59] text-white font-bold">
            <Link href="/library">
              <BookOpen className="h-4 w-4 mr-1.5" />
              <span>আমার লাইব্রেরি খুলুন</span>
              <ArrowRight className="h-4 w-4 ml-1.5" />
            </Link>
          </Button>
        ) : null}
        <Button
          asChild
          variant={verified ? "outline" : "default"}
          className={verified ? "w-full sm:w-auto" : "w-full sm:w-auto bg-[#07866F] hover:bg-[#075E59] text-white font-bold"}
        >
          <Link href="/orders">
            <span>অর্ডার হিস্ট্রি দেখুন</span>
            <ArrowRight className="h-4 w-4 ml-1.5" />
          </Link>
        </Button>
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link href={catalogHref}>ক্যাটালগে ফিরে যান</Link>
        </Button>
      </div>
    </div>
  );
}
