"use client";

import React from "react";
import Link from "next/link";
import {
  X,
  Target,
  ShieldCheck,
  RefreshCw,
  Trash2,
  Copy,
  CheckCircle2,
  Code2,
} from "lucide-react";
import {
  MarketingEventRecord,
  getCapiStatusStyle,
  getMarketingPlatformStyle,
  formatBDTAmount,
} from "./types";

interface EventPayloadDrawerProps {
  event: MarketingEventRecord | null;
  actionLoading: string | null;
  onClose: () => void;
  onRetry: (eventId: string) => void;
  onUpdateStatus: (eventId: string, status: string) => void;
  onDelete: (id: string, name: string, eventId: string) => void;
  onCopy: (text: string) => void;
}

export default function EventPayloadDrawer({
  event,
  actionLoading,
  onClose,
  onRetry,
  onUpdateStatus,
  onDelete,
  onCopy,
}: EventPayloadDrawerProps) {
  if (!event) return null;

  const statusSt = getCapiStatusStyle(event.capi_status);
  const platSt = getMarketingPlatformStyle(event.platform);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="flex-1 hidden sm:block" onClick={onClose} />
      <div className="w-full sm:max-w-xl bg-white h-full overflow-y-auto shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Target className="w-5 h-5 text-purple-600 shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-slate-900">{event.event_name}</h2>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${platSt.cls}`}>
                {platSt.label}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusSt.cls}`}>
                {statusSt.label}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onCopy(event.event_id)}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 hover:text-purple-700 cursor-pointer"
            >
              <span className="truncate max-w-[260px]">Event ID: {event.event_id}</span>
              <Copy className="w-3 h-3 shrink-0" />
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 flex-1 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">গ্রাহক ও অর্ডার</span>
              <p className="font-bold text-slate-900">{event.user_name}</p>
              {event.user_email && <p className="font-mono text-[11px] text-slate-600">{event.user_email}</p>}
              {event.user_phone && <p className="font-mono text-[11px] text-slate-600">{event.user_phone}</p>}
              {event.order_number && (
                <Link
                  href={`/dashboard/orders?search=${event.order_number}`}
                  className="inline-block mt-1 font-mono font-bold text-blue-600 hover:underline"
                >
                  {event.order_number} ({formatBDTAmount(event.order_amount)})
                </Link>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">অ্যাট্রিবিউশন ও স্ট্যাটাস</span>
              <p className="text-slate-700">
                <strong>UTM Source:</strong>{" "}
                <span className="font-mono">{event.utm_source || "-"}</span>
              </p>
              <p className="text-slate-700">
                <strong>UTM Campaign:</strong>{" "}
                <span className="font-mono">{event.utm_campaign || "-"}</span>
              </p>
              <div className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{event.is_server_verified ? "সার্ভার-ভেরিফাইড (SHA-256 PII)" : "অভেরিফাইড"}</span>
              </div>
              <div className="pt-1">
                <select
                  value={event.capi_status}
                  disabled={actionLoading === event.id}
                  onChange={(e) => onUpdateStatus(event.id, e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs font-semibold"
                >
                  <option value="SENT">SENT (সফলভাবে প্রেরিত)</option>
                  <option value="PENDING">PENDING (অপেক্ষমাণ)</option>
                  <option value="FAILED">FAILED (ব্যর্থ)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-purple-600" />
                CAPI / GA4 ইভেন্ট পেলোড ও রেসপন্স (JSON)
              </span>
              <span className="text-[10px] font-mono text-emerald-700 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Zero Raw PII
              </span>
            </div>
            <pre className="bg-slate-950 text-sky-300 p-4 text-[11px] font-mono overflow-x-auto max-h-96">
              {JSON.stringify(event.event_data || {}, null, 2)}
            </pre>
          </div>
        </div>

        <div className="sticky bottom-0 bg-slate-50 border-t border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onDelete(event.id, event.event_name, event.event_id)}
            disabled={actionLoading === `delete_${event.id}`}
            className="px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>মুছে ফেলুন</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold text-xs cursor-pointer"
            >
              বন্ধ করুন
            </button>
            <button
              type="button"
              disabled={actionLoading === `retry_${event.id}`}
              onClick={() => onRetry(event.id)}
              className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${actionLoading === `retry_${event.id}` ? "animate-spin" : ""}`} />
              <span>পুনরায় প্রেরণ (Re-dispatch)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
