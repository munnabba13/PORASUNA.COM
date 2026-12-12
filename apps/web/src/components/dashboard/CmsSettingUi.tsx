"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  Monitor,
  RotateCcw,
  Save,
  Smartphone,
  X,
} from "lucide-react";
import type { CmsConfirmState, CmsHistorySnapshot } from "@/hooks/useCmsSetting";

export function CmsToastBanner({
  toast,
  onClose,
  offsetBottom = false,
}: {
  toast: { msg: string; type: "success" | "error" } | null;
  onClose?: () => void;
  offsetBottom?: boolean;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      className={`fixed z-[60] left-4 right-4 sm:left-auto sm:right-6 ${
        offsetBottom ? "bottom-20 lg:bottom-6" : "bottom-6"
      } sm:max-w-md px-4 py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-2.5 border text-xs font-semibold animate-in fade-in duration-200 ${
        toast.type === "error"
          ? "bg-rose-950 text-rose-100 border-rose-700"
          : "bg-slate-900 text-white border-emerald-500/40"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {toast.type === "error" ? (
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        )}
        <span className="leading-snug">{toast.msg}</span>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-white/10 text-slate-300 shrink-0 cursor-pointer"
          aria-label="Close"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function CmsConfirmModal({
  modal,
  onClose,
}: {
  modal: CmsConfirmState | null;
  onClose: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    submittingRef.current = false;
    setSubmitting(false);
    setErrorMessage(null);
  }, [modal]);

  if (!modal) return null;

  const handleSafeClose = () => {
    if (submittingRef.current) return;
    onClose();
  };

  const handleConfirm = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const result = await modal.onConfirm();
      if (result === false) {
        return;
      }
      onClose();
    } catch (err: any) {
      setErrorMessage(
        err?.message || "অপারেশনটি সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।"
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cms-confirm-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={handleSafeClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 sm:p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="cms-confirm-modal-title" className="text-sm font-black text-slate-900">
              {modal.title}
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed break-words">
              {modal.message}
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs font-semibold text-rose-800"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-snug break-words">{errorMessage}</span>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={submitting}
            onClick={handleSafeClose}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 transition"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
            <span>
              {submitting
                ? modal.loadingLabel || "প্রসেস হচ্ছে..."
                : modal.confirmLabel || "নিশ্চিত করুন"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function CmsLoadingSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-label="সেটিংস লোড হচ্ছে">
      <div className="h-24 rounded-2xl bg-slate-200/70" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="h-36 rounded-2xl bg-slate-200/70" />
        <div className="h-36 rounded-2xl bg-slate-200/70" />
        <div className="h-36 rounded-2xl bg-slate-200/70" />
      </div>
      <div className="h-64 rounded-2xl bg-slate-200/70" />
    </div>
  );
}

export function CmsHistoryPanel({
  logs,
  onRestore,
}: {
  logs: CmsHistorySnapshot[];
  onRestore: (snapshotValue: any) => void;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
      <div>
        <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
          <History className="w-4 h-4 text-amber-600" />
          <span>পরিবর্তন ইতিহাস ও রোলব্যাক (Audit Snapshots)</span>
        </h2>
        <p className="text-[11px] text-slate-500 mt-0.5">
          ডিজাঙ্গো `AuditLog` থেকে প্রাপ্ত পূর্ববর্তী সংরক্ষিত সংস্করণসমূহ ({logs.length}টি রেকর্ড)
        </p>
      </div>

      {logs.length === 0 ? (
        <div className="p-5 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
          এখনো কোনো সেভ করা অডিট হিস্ট্রি নেই। পরিবর্তন সংরক্ষণ করলে এখানে রেকর্ড জমা হবে।
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {logs.map((log) => (
            <div
              key={log.id}
              className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-800 truncate">
                  {log.actor_name} {log.actor_email ? `(${log.actor_email})` : ""}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {log.action} • {log.created_at}
                </div>
              </div>
              {log.new_value && (
                <button
                  type="button"
                  onClick={() => onRestore(log.new_value)}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>এই ভার্সন লোড করুন</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CmsStickySaveBar({
  isDirty,
  saving,
  onDiscard,
  onSave,
}: {
  isDirty: boolean;
  saving: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  if (!isDirty) return null;
  return (
    <div className="fixed bottom-3 inset-x-3 z-40 lg:hidden bg-slate-900/95 backdrop-blur-md text-white px-3.5 py-2.5 rounded-2xl shadow-2xl border border-emerald-500/40 flex items-center justify-between gap-2 animate-in slide-in-from-bottom-4 duration-200">
      <div className="min-w-0">
        <span className="text-xs font-bold block truncate text-emerald-300">
          অসংরক্ষিত পরিবর্তন রয়েছে
        </span>
        <span className="text-[10px] text-slate-400 block">
          সেভ করলে লাইভ সাইটে সাথে সাথে আপডেট হবে
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onDiscard}
          disabled={saving}
          className="px-2.5 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
        >
          বাতিল
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? "..." : "সংরক্ষণ"}</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Reusable live preview frame with Desktop <-> Mobile (390px) viewport toggle for CMS pages.
 */
export function CmsViewportPreview({
  title,
  subtitle,
  rightExtra,
  storefrontSurface = "light",
  children,
}: {
  title: string;
  subtitle?: string;
  rightExtra?: React.ReactNode;
  storefrontSurface?: "light" | "dark";
  children: React.ReactNode;
}) {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-black text-xs text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>{title}</span>
          </h2>
          {subtitle && (
            <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rightExtra}
          <div className="flex items-center bg-slate-100 rounded-full p-0.5 text-[11px] font-bold border border-slate-200">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition cursor-pointer ${
                viewport === "desktop"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="ডেস্কটপ প্রিভিউ"
            >
              <Monitor className="w-3 h-3" />
              <span>ডেক্সটপ</span>
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition cursor-pointer ${
                viewport === "mobile"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="মোবাইল প্রিভিউ (৩৯০px)"
            >
              <Smartphone className="w-3 h-3" />
              <span>মোবাইল (৩৯০px)</span>
            </button>
          </div>
        </div>
      </div>

      {viewport === "mobile" ? (
        <div className="flex justify-center py-2 px-1 bg-slate-100/70 rounded-2xl border border-dashed border-slate-300">
          <div
            data-preview-viewport="mobile"
            className={`w-full max-w-[390px] rounded-[28px] border-[6px] border-slate-800 shadow-2xl overflow-hidden ${
              storefrontSurface === "light" ? "cms-storefront-light bg-white" : "bg-slate-950"
            }`}
          >
            <div className="h-5 bg-slate-900 flex items-center justify-center">
              <span className="w-16 h-1.5 rounded-full bg-slate-700" />
            </div>
            <div className="w-full overflow-x-hidden">{children}</div>
          </div>
        </div>
      ) : (
        <div
          data-preview-viewport="desktop"
          className={`w-full rounded-xl overflow-hidden ${
            storefrontSurface === "light" ? "cms-storefront-light" : ""
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
