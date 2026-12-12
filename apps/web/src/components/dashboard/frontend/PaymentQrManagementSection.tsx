"use client";

import React, { useEffect, useState } from "react";
import {
  QrCode,
  Upload,
  Eye,
  EyeOff,
  Trash2,
  ZoomIn,
  AlertTriangle,
  History,
  CheckCircle2,
  RefreshCw,
  X,
  Image as ImageIcon,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { MANUAL_PROVIDER_META, ManualProviderChoice } from "@/lib/payment-config";
import type { CmsConfirmState } from "@/hooks/useCmsSetting";

export interface PaymentQrRecord {
  id: string;
  method: "BKASH" | "NAGAD";
  account_type: "personal" | "merchant";
  gateway_key: ManualProviderChoice;
  channel_label: string;
  receiving_account_id?: string | null;
  receiving_account_number: string;
  title: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  width: number;
  height: number;
  sha256_hash: string;
  is_active: boolean;
  is_enabled: boolean;
  public_url?: string | null;
  admin_preview_endpoint?: string | null;
  replaced_by_id?: string | null;
  deactivated_at?: string | null;
  uploaded_by_name?: string | null;
  updated_by_name?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

interface PaymentQrManagementSectionProps {
  activeQrs?: Record<string, PaymentQrRecord | null> | null;
  qrHistory?: PaymentQrRecord[];
  activeNumbersBySlot: Record<ManualProviderChoice, string>;
  onRefresh: () => Promise<void>;
  showToast: (msg: string, type?: "success" | "error") => void;
  setConfirmModal: (modal: CmsConfirmState | null) => void;
}

const CHANNEL_CARDS: Array<{
  slot: ManualProviderChoice;
  accentCard: string;
  badgeCls: string;
  btnCls: string;
}> = [
  {
    slot: "manual_bkash",
    accentCard: "border-pink-200 bg-pink-50/35",
    badgeCls: "bg-[#E2136E] text-white",
    btnCls: "bg-[#E2136E] hover:bg-[#c5105e] text-white",
  },
  {
    slot: "merchant_bkash",
    accentCard: "border-fuchsia-200 bg-fuchsia-50/35",
    badgeCls: "bg-fuchsia-700 text-white",
    btnCls: "bg-fuchsia-700 hover:bg-fuchsia-800 text-white",
  },
  {
    slot: "manual_nagad",
    accentCard: "border-orange-200 bg-orange-50/35",
    badgeCls: "bg-[#ED1C24] text-white",
    btnCls: "bg-[#ED1C24] hover:bg-[#cf171e] text-white",
  },
  {
    slot: "merchant_nagad",
    accentCard: "border-amber-200 bg-amber-50/35",
    badgeCls: "bg-amber-700 text-white",
    btnCls: "bg-amber-700 hover:bg-amber-800 text-white",
  },
];

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);

/**
 * Fetches admin QR images through Authorization: Bearer token via apiClient.getBinary()
 * so disabled & historical replaced posters preview safely without exposing tokens in URLs.
 */
function AuthenticatedAdminQrImage({
  endpoint,
  alt,
  className = "w-36 h-36 object-contain",
}: {
  endpoint?: string | null;
  alt: string;
  className?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!endpoint) {
      setBlobUrl(null);
      return () => {};
    }

    setFailed(false);
    apiClient
      .getBinary(endpoint)
      .then(({ blob }) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [endpoint]);

  if (failed || !endpoint) {
    return (
      <div className="flex flex-col items-center justify-center text-slate-400 p-4 text-[11px]">
        <ImageIcon className="w-6 h-6 mb-1 opacity-60" />
        <span>ছবি পাওয়া যায়নি</span>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className="flex items-center justify-center p-6 text-slate-400">
        <RefreshCw className="w-4 h-4 animate-spin" />
      </div>
    );
  }

  return <img src={blobUrl} alt={alt} className={className} />;
}

export function PaymentQrManagementSection({
  activeQrs,
  qrHistory = [],
  activeNumbersBySlot,
  onRefresh,
  showToast,
  setConfirmModal,
}: PaymentQrManagementSectionProps) {
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [titleDrafts, setTitleDrafts] = useState<Record<string, string>>({});
  const [zoomQr, setZoomQr] = useState<PaymentQrRecord | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const handleFileSelectAndUpload = async (
    slot: ManualProviderChoice,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has((file.type || "").toLowerCase()) && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
      showToast("শুধুমাত্র PNG, JPG/JPEG অথবা WEBP ফরম্যাটের QR ছবি আপলোড করা যাবে।", "error");
      return;
    }
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      showToast("QR কোড ছবির আকার ০ থেকে ৫ মেগাবাইটের (5 MB) মধ্যে হতে হবে।", "error");
      return;
    }

    const meta = MANUAL_PROVIDER_META[slot];
    setBusySlot(`upload_${slot}`);
    try {
      const formData = new FormData();
      formData.append("payment_method", slot);
      formData.append("file", file);
      const customTitle = (titleDrafts[slot] || "").trim();
      if (customTitle) {
        formData.append("title", customTitle);
      }
      formData.append("is_enabled", "true");

      const res: any = await apiClient.post("/admin/manual-payments/qr", formData);
      if (res?.success) {
        showToast(res.data?.message || `${meta.labelBn} QR পোস্টার সফলভাবে আপলোড হয়েছে।`);
        setTitleDrafts((prev) => ({ ...prev, [slot]: "" }));
        await onRefresh();
      } else {
        showToast(res?.error?.message || "QR কোড আপলোড ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "QR কোড আপলোড ব্যর্থ হয়েছে।", "error");
    } finally {
      setBusySlot(null);
    }
  };

  const handleToggleEnabled = async (qr: PaymentQrRecord) => {
    setBusySlot(`toggle_${qr.gateway_key}`);
    try {
      const res: any = await apiClient.patch(`/admin/manual-payments/qr/${qr.id}`, {
        is_enabled: !qr.is_enabled,
      });
      if (res?.success) {
        showToast(
          !qr.is_enabled
            ? `${qr.channel_label} QR পোস্টার ফ্রন্টএন্ডে চালু হয়েছে।`
            : `${qr.channel_label} QR পোস্টার ফ্রন্টএন্ডে বন্ধ করা হয়েছে।`
        );
        await onRefresh();
      } else {
        showToast(res?.error?.message || "QR স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "QR স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।", "error");
    } finally {
      setBusySlot(null);
    }
  };

  const handleRequestDelete = (qr: PaymentQrRecord) => {
    setConfirmModal({
      title: `${qr.channel_label} QR পোস্টার মুছে ফেলুন`,
      message: "আপনি কি নিশ্চিতভাবে এই QR কোড পোস্টারটি সক্রিয় তালিকা থেকে সরাতে চান? পূর্বের কোনো পেমেন্ট বা রশিদের রেকর্ড এতে নষ্ট হবে না।",
      confirmLabel: "নিশ্চিত ও সরান",
      loadingLabel: "মুছে ফেলা হচ্ছে...",
      onConfirm: async () => {
        setBusySlot(`delete_${qr.gateway_key}`);
        try {
          const res: any = await apiClient.delete(`/admin/manual-payments/qr/${qr.id}`);
          if (!res?.success) {
            const msg = res?.error?.message || "QR পোস্টার সরানো যায়নি।";
            showToast(msg, "error");
            throw new Error(msg);
          }
          showToast(res.data?.message || "QR পোস্টার সফলভাবে সরানো হয়েছে।");
          await onRefresh();
          setConfirmModal(null);
        } catch (err: any) {
          const msg = err?.message || "QR পোস্টার সরানো যায়নি।";
          showToast(msg, "error");
          throw err instanceof Error ? err : new Error(msg);
        } finally {
          setBusySlot(null);
        }
      },
    });
  };

  return (
    <div
      data-testid="payment-qr-management-section"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div>
          <h2 className="font-black text-sm sm:text-base text-slate-900 flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#0b836c]" />
            <span>Payment QR Code Management (Make Payment ও Send Money পোস্টার)</span>
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Personal bKash, bKash Merchant, Personal Nagad ও Nagad Merchant — চারটি মেথডের প্রতিটির জন্য আলাদা লসলেস QR কোড পোস্টার আপলোড ও নিয়ন্ত্রণ করুন (PNG, JPG, WEBP সর্বোচ্চ ৫ MB)।
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowHistory((p) => !p)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer shrink-0"
        >
          <History className="w-3.5 h-3.5 text-[#0b836c]" />
          <span>QR আপলোড ইতিহাস ({qrHistory.length}টি)</span>
        </button>
      </div>

      {/* 4 Independent QR Management Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {CHANNEL_CARDS.map((card) => {
          const meta = MANUAL_PROVIDER_META[card.slot];
          const qr = activeQrs?.[card.slot] || null;
          const currentActiveNum = activeNumbersBySlot[card.slot] || "";
          const numberMismatch = Boolean(
            qr && currentActiveNum && qr.receiving_account_number && qr.receiving_account_number !== currentActiveNum
          );
          const isUploading = busySlot === `upload_${card.slot}`;
          const isToggling = busySlot === `toggle_${card.slot}`;
          const isDeleting = busySlot === `delete_${card.slot}`;

          return (
            <div
              key={card.slot}
              data-testid={`qr-admin-card-${card.slot}`}
              className={`p-4 rounded-2xl border space-y-3.5 ${card.accentCard}`}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${card.badgeCls}`}>
                    {meta.accountType === "merchant" ? "MERCHANT" : "PERSONAL"}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-900 truncate">{meta.labelBn} ({meta.labelEn})</h3>
                    <div className="text-[10px] text-slate-600 font-semibold">
                      {meta.actionEn} • রিসিভিং নম্বর:{" "}
                      <span className="font-mono font-bold text-slate-900">
                        {currentActiveNum || "সেট করা নেই"}
                      </span>
                    </div>
                  </div>
                </div>

                {qr ? (
                  <button
                    type="button"
                    data-testid={`qr-toggle-${card.slot}`}
                    disabled={isToggling}
                    onClick={() => handleToggleEnabled(qr)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer transition inline-flex items-center gap-1 shrink-0 ${
                      qr.is_enabled
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                        : "bg-slate-200 text-slate-600 border-slate-300"
                    }`}
                  >
                    {qr.is_enabled ? (
                      <>
                        <Eye className="w-3 h-3" />
                        <span>চালু (ON)</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" />
                        <span>বন্ধ (OFF)</span>
                      </>
                    )}
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200 shrink-0">
                    কোনো QR নেই
                  </span>
                )}
              </div>

              {/* Warning if receiving number rotated since QR was uploaded */}
              {numberMismatch && qr && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    এই QR পোস্টারটি পূর্বের নম্বর <strong className="font-mono">{qr.receiving_account_number}</strong> থাকাকালীন আপলোড করা হয়েছিল। বর্তমান নম্বর{" "}
                    <strong className="font-mono">{currentActiveNum}</strong> হলে নতুন নম্বরের QR আপলোড করুন।
                  </span>
                </div>
              )}

              {/* Preview Box */}
              <div className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
                <div className="relative bg-white p-2.5 rounded-xl border border-slate-200 shrink-0 flex items-center justify-center w-40 h-44 sm:w-44 sm:h-48">
                  {qr ? (
                    <>
                      <AuthenticatedAdminQrImage
                        endpoint={qr.admin_preview_endpoint}
                        alt={`${meta.labelEn} QR Preview`}
                        className="w-full h-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setZoomQr(qr)}
                        className="absolute bottom-1.5 right-1.5 p-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white cursor-pointer"
                        title="বড় করে দেখুন"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <div className="text-center text-slate-400 space-y-1">
                      <QrCode className="w-8 h-8 mx-auto opacity-40" />
                      <span className="text-[10px] block font-medium">কোনো QR আপলোড হয়নি</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 w-full space-y-2 text-[11px]">
                  {qr ? (
                    <div className="space-y-1 text-slate-600">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{qr.title || meta.labelBn}</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {qr.width}×{qr.height} px • {Math.max(1, Math.round(qr.file_size_bytes / 1024))} KB •{" "}
                        {qr.mime_type.replace("image/", "").toUpperCase()}
                      </div>
                      {qr.receiving_account_number && (
                        <div className="text-[10px] text-slate-600">
                          সংযুক্ত নম্বর: <strong className="font-mono">{qr.receiving_account_number}</strong>
                        </div>
                      )}
                      {qr.uploaded_by_name && (
                        <div className="text-[10px] text-slate-400">
                          আপলোড: {qr.uploaded_by_name}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      ছাত্রছাত্রীরা চেকআউটে {meta.labelBn} নির্বাচন করলে স্ক্যান করে দ্রুত পেমেন্ট করার জন্য পরিষ্কার QR কোড পোস্টার আপলোড করুন।
                    </p>
                  )}

                  <input
                    type="text"
                    value={titleDrafts[card.slot] || ""}
                    onChange={(e) => setTitleDrafts((prev) => ({ ...prev, [card.slot]: e.target.value }))}
                    placeholder="পোস্টার লেবেল (ঐচ্ছিক, যেমন: Desk QR 2026)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
                  />

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <label
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition shadow-2xs ${card.btnCls} ${
                        isUploading ? "opacity-60 pointer-events-none" : ""
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {isUploading ? "আপলোড হচ্ছে..." : qr ? "QR পরিবর্তন (Replace)" : "QR আপলোড করুন"}
                      </span>
                      <input
                        type="file"
                        data-testid={`qr-file-input-${card.slot}`}
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={isUploading}
                        onChange={(e) => handleFileSelectAndUpload(card.slot, e)}
                      />
                    </label>

                    {qr && (
                      <button
                        type="button"
                        data-testid={`qr-delete-${card.slot}`}
                        disabled={isDeleting}
                        onClick={() => handleRequestDelete(qr)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>মুছুন</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Collapsible Historical QR Upload & Replacement Log */}
      {showHistory && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
          <div className="text-xs font-black text-slate-800 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#0b836c]" />
            <span>QR কোড আপলোড ও প্রতিস্থাপন ইতিহাস ({qrHistory.length}টি রেকর্ড)</span>
          </div>
          {qrHistory.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">এখনো কোনো QR কোড আপলোড করা হয়নি।</p>
          ) : (
            <div className="divide-y divide-slate-200/70 max-h-60 overflow-y-auto text-[11px]">
              {qrHistory.map((item) => (
                <div key={item.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900">{item.channel_label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                          item.is_active
                            ? item.is_enabled
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {item.is_active ? (item.is_enabled ? "Active" : "Disabled") : "Replaced / Removed"}
                      </span>
                      {item.receiving_account_number && (
                        <span className="font-mono text-slate-600">নম্বর: {item.receiving_account_number}</span>
                      )}
                      <span className="font-mono text-slate-500">
                        ({item.width}×{item.height} px)
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      ফাইল: {item.original_filename} • আপলোড: {item.uploaded_by_name || "Admin"} •{" "}
                      {item.created_at ? new Date(item.created_at).toLocaleString("en-GB") : "-"}
                    </div>
                  </div>
                  {item.admin_preview_endpoint && (
                    <button
                      type="button"
                      onClick={() => setZoomQr(item)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[10px] cursor-pointer"
                    >
                      প্রিভিউ দেখুন
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Admin Zoom Lightbox Modal */}
      {zoomQr && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomQr(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl border border-slate-200 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="text-left">
                <div className="text-sm font-black text-slate-900">{zoomQr.channel_label}</div>
                <div className="text-[11px] font-mono text-slate-500">
                  {zoomQr.width}×{zoomQr.height} px • {zoomQr.receiving_account_number || "No number"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setZoomQr(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-center">
              <AuthenticatedAdminQrImage
                endpoint={zoomQr.admin_preview_endpoint}
                alt={zoomQr.channel_label}
                className="w-full max-w-[340px] h-auto max-h-[65vh] object-contain mx-auto"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
