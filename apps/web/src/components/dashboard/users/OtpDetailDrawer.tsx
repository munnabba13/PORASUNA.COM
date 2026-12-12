"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  X,
  KeyRound,
  Mail,
  Smartphone,
  Copy,
  Check,
  Eye,
  EyeOff,
  Trash2,
  RefreshCw,
  AlertCircle,
  Clock,
  Save,
  Send,
  Ban,
  UserCheck,
  ExternalLink,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  OtpDetailData,
  formatBengaliDate,
  formatBengaliRelativeTime,
  toBengaliDigits,
} from "./types";

interface OtpDetailDrawerProps {
  otpId: string | null;
  onClose: () => void;
  onUpdated: (message: string) => void;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

export function OtpDetailDrawer({
  otpId,
  onClose,
  onUpdated,
}: OtpDetailDrawerProps) {
  const [detail, setDetail] = useState<OtpDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [revealCode, setRevealCode] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    is_consumed: false,
    attempts_count: 0,
    expires_at: "",
    reason: "",
  });

  const loadDetail = useCallback(async () => {
    if (!otpId) return;
    setLoading(true);
    setErrorMsg(null);
    setConfirmDelete(false);
    setRevealCode(false);
    try {
      const res: any = await apiClient.get(`/admin/otp/${otpId}`);
      if (res?.success && res.data) {
        const d: OtpDetailData = res.data;
        setDetail(d);
        setForm({
          is_consumed: Boolean(d.otp.is_consumed),
          attempts_count: d.otp.attempts,
          expires_at: toDatetimeLocalValue(d.otp.expires_at),
          reason: "",
        });
      } else {
        setErrorMsg(res?.error?.message || "ওটিপি তথ্য পাওয়া যায়নি।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ওটিপি তথ্য লোড করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [otpId]);

  useEffect(() => {
    if (otpId) {
      loadDetail();
    } else {
      setDetail(null);
    }
  }, [otpId, loadDetail]);

  if (!otpId) return null;

  const handleCopy = async (key: string, val?: string | null) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {}
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const expiresIso = form.expires_at ? new Date(form.expires_at).toISOString() : undefined;
      const res: any = await apiClient.patch(`/admin/otp/${otpId}`, {
        is_consumed: form.is_consumed,
        attempts_count: Number(form.attempts_count),
        expires_at: expiresIso,
        reason: form.reason.trim() || undefined,
      });
      if (res?.success) {
        onUpdated(res.data?.message || "ওটিপি তথ্য আপডেট হয়েছে।");
        loadDetail();
      } else {
        setErrorMsg(res?.error?.message || "আপডেট ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "আপডেট ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickExtend = async (mins: number) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.patch(`/admin/otp/${otpId}`, {
        extend_minutes: mins,
        is_consumed: false,
        attempts_count: 0,
        reason: `Admin extended OTP validity by +${mins}m`,
      });
      if (res?.success) {
        onUpdated(`মেয়াদ +${toBengaliDigits(mins)} মিনিট বাড়ানো ও প্রচেষ্টা রিসেট হয়েছে।`);
        loadDetail();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "মেয়াদ বাড়ানো ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleInvalidate = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post(`/admin/otp/${otpId}/invalidate`);
      if (res?.success) {
        onUpdated(res.data?.message || "ওটিপি চ্যালেঞ্জ বাতিল করা হয়েছে।");
        loadDetail();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "বাতিল ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleResend = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post(`/admin/otp/${otpId}/resend`);
      if (res?.success) {
        const devCode = res.data?._dev_otp ? ` (কোড: ${res.data._dev_otp})` : "";
        onUpdated(`নতুন ওটিপি প্রেরিত হয়েছে!${devCode}`);
        loadDetail();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "পুনরায় প্রেরণ ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleClearRateLimit = async (identifier: string) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post("/admin/otp/rate-limit/clear", {
        identifier,
      });
      if (res?.success) {
        onUpdated(res.data?.message || "রেট লিমিট রিসেট সম্পন্ন হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "রেট লিমিট রিসেট ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.delete(`/admin/otp/${otpId}`);
      if (res?.success) {
        onUpdated(res.data?.message || "ওটিপি রেকর্ড মুছে ফেলা হয়েছে।");
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ডিলিট ব্যর্থ হয়েছে।");
    } finally {
      setDeleting(false);
    }
  };

  const o = detail?.otp;
  const u = detail?.matched_user;
  const maxAtt = o?.max_attempts || 3;

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-2xl h-[100dvh] shadow-2xl sm:border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-purple-50/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0b836c] to-purple-700 text-white flex items-center justify-center shrink-0 shadow-xs">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                {o ? `${o.recipient} — ওটিপি ইন্সপেক্টর` : "ওটিপি চ্যালেঞ্জ ইন্সপেক্টর"}
              </h3>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {o ? `${o.channel} • ${o.purpose} • IP: ${o.ip_address}` : "লোড হচ্ছে..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-200/70 text-slate-500 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading || !o ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
              <span>ওটিপি চ্যালেঞ্জ তথ্য লোড হচ্ছে...</span>
            </div>
          ) : (
            <>
              {/* Status & Quick Controls Banner */}
              <div
                className={`p-3.5 rounded-xl border space-y-3 ${
                  o.status === "VERIFIED"
                    ? "bg-emerald-50/70 border-emerald-200"
                    : o.status === "PENDING"
                    ? "bg-amber-50/70 border-amber-200"
                    : o.status === "FAILED"
                    ? "bg-rose-50/70 border-rose-200"
                    : "bg-slate-100 border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {o.status === "VERIFIED" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        ভেরিফাইড (Verified)
                      </span>
                    ) : o.status === "PENDING" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        <Clock className="w-3.5 h-3.5" />
                        পেন্ডিং • {toBengaliDigits(o.remaining_seconds || 0)} সে. বাকি
                      </span>
                    ) : o.status === "FAILED" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                        <XCircle className="w-3.5 h-3.5" />
                        ব্যর্থ / লকড ({toBengaliDigits(o.attempts)}/{toBengaliDigits(maxAtt)})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
                        <Clock className="w-3.5 h-3.5" />
                        মেয়াদোত্তীর্ণ (Expired)
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                      প্রচেষ্টা: {toBengaliDigits(o.attempts)}/{toBengaliDigits(maxAtt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleResend}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#086c59] text-white text-[11px] font-bold flex items-center gap-1 transition"
                    >
                      <Send className="w-3 h-3" />
                      <span>নতুন OTP পাঠান</span>
                    </button>
                    {o.status === "PENDING" && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleInvalidate}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1 transition"
                      >
                        <Ban className="w-3 h-3" />
                        <span>বাতিল</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* OTP Code Box */}
                <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 block">
                      ওটিপি ভেরিফিকেশন কোড
                    </span>
                    <span className="font-mono text-xl font-black tracking-[0.25em] text-slate-900">
                      {revealCode ? o.code : o.code_masked}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {o.has_raw_code && (
                      <>
                        <button
                          type="button"
                          onClick={() => setRevealCode((v) => !v)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center gap-1"
                        >
                          {revealCode ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5 text-rose-500" />
                              <span>লুকান</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5 text-purple-600" />
                              <span>দেখুন</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy("code", o.code)}
                          className="px-2.5 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold text-[11px] flex items-center gap-1"
                        >
                          {copiedKey === "code" ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>কপি হয়েছে</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>কপি</span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Recipient & Cryptographic Info */}
              <div className="bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-2.5">
                <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-purple-600" />
                  <span>প্রাপক ও ক্রিপ্টোগ্রাফিক তথ্য</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Mail className="w-3 h-3" /> ইমেইল ঠিকানা
                    </span>
                    <p className="font-mono font-bold text-slate-800 break-all mt-0.5">
                      {o.email || "-"}
                    </p>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Smartphone className="w-3 h-3" /> মোবাইল নম্বর
                    </span>
                    <p className="font-mono font-bold text-slate-800 break-all mt-0.5">
                      {o.phone || "-"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-slate-200">
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] text-slate-400 block">Challenge UUID</span>
                    <span className="font-mono text-[11px] text-slate-700 break-all">{o.id}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy("id", o.id)}
                    className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-[10px] font-bold shrink-0"
                  >
                    {copiedKey === "id" ? "কপি হয়েছে" : "কপি"}
                  </button>
                </div>

                {o.otp_code_hash && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-slate-200">
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] text-slate-400 block">
                        SHA-256 OTP Hash
                      </span>
                      <span className="font-mono text-[10px] text-slate-600 break-all">
                        {o.otp_code_hash}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy("hash", o.otp_code_hash)}
                      className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-[10px] font-bold shrink-0"
                    >
                      {copiedKey === "hash" ? "কপি হয়েছে" : "কপি"}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 block">প্রেরণের সময় (created_at)</span>
                    <span className="font-semibold text-slate-800 block">
                      {formatBengaliDate(o.created_at)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {formatBengaliRelativeTime(o.created_at)}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-400 block">মেয়াদোত্তীর্ণ (expires_at)</span>
                    <span className="font-semibold text-slate-800 block">
                      {formatBengaliDate(o.expires_at)}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      IP: {o.ip_address}
                    </span>
                  </div>
                </div>

                {/* Rate-Limit Unblock Action */}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleClearRateLimit(o.email || o.phone || o.recipient)}
                  className="w-full py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>এই প্রাপকের রেট-লিমিট (৩ বার/১৫ মি.) আনব্লক করুন</span>
                </button>
              </div>

              {/* Matched User Profile Card */}
              {u && (
                <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-[#0b836c]" />
                      নিবন্ধিত অ্যাকাউন্ট পাওয়া গেছে
                    </p>
                    <p className="font-bold text-slate-900 truncate mt-0.5">{u.full_name}</p>
                    <p className="text-[10px] font-mono text-slate-500 truncate">
                      {u.email} • {u.phone}
                    </p>
                  </div>
                  <Link
                    href={`/dashboard/users?search=${encodeURIComponent(u.email !== "-" ? u.email : u.phone)}`}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[#0b836c] font-bold text-[11px] flex items-center gap-1 shrink-0"
                  >
                    <span>প্রোফাইল</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              )}

              {/* Django Admin Change Form Parity */}
              <form
                onSubmit={handleSave}
                className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h4 className="font-bold text-slate-800">
                    চ্যালেঞ্জ সম্পাদনা (Django Admin Edit Parity)
                  </h4>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleQuickExtend(3)}
                      className="px-2 py-1 rounded-lg bg-[#edf7f5] hover:bg-[#d2ede7] text-[#0b836c] border border-[#a9ddd2] text-[10px] font-bold"
                    >
                      +৩ মি. রি-অ্যাক্টিভ
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleQuickExtend(10)}
                      className="px-2 py-1 rounded-lg bg-[#edf7f5] hover:bg-[#d2ede7] text-[#0b836c] border border-[#a9ddd2] text-[10px] font-bold"
                    >
                      +১০ মি. বাড়ান
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ভুল প্রচেষ্টা সংখ্যা (Attempts Count)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={form.attempts_count}
                      onChange={(e) =>
                        setForm({ ...form, attempts_count: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      মেয়াদোত্তীর্ণ সময় (Expires At)
                    </label>
                    <input
                      type="datetime-local"
                      value={form.expires_at}
                      onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
                      className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    অডিট নোট (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    placeholder="পরিবর্তনের কারণ লিখুন..."
                    value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_consumed}
                    onChange={(e) => setForm({ ...form, is_consumed: e.target.checked })}
                    className="rounded border-slate-300 text-[#0b836c] w-4 h-4"
                  />
                  <span className="font-bold text-slate-700">
                    ব্যবহৃত / ভেরিফাইড হিসেবে চিহ্নিত (is_consumed)
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 font-bold text-xs flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ডিলিট</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={handleDelete}
                        className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
                      >
                        {deleting ? "মুছছে..." : "নিশ্চিত ডিলিট"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-xs"
                      >
                        বাতিল
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-xs flex items-center gap-1.5 shadow-xs disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>সংরক্ষণ হচ্ছে...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>পরিবর্তন সংরক্ষণ</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Recent Challenges for same recipient */}
              {detail?.recent_challenges && detail.recent_challenges.length > 0 && (
                <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <h4 className="font-bold text-slate-800">
                    এই প্রাপকের পূর্ববর্তী ওটিপি ({detail.recent_challenges.length})
                  </h4>
                  <div className="space-y-1.5">
                    {detail.recent_challenges.map((rc) => (
                      <div
                        key={rc.id}
                        className="p-2 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-800">
                            {rc.purpose} ({rc.channel})
                          </span>
                          <p className="text-[10px] text-slate-400">
                            {formatBengaliDate(rc.created_at)} • {rc.ip_address}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 shrink-0">
                          {rc.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Audit Logs */}
              {detail?.audit_logs && detail.audit_logs.length > 0 && (
                <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <h4 className="font-bold text-slate-800">অডিট লগ</h4>
                  <div className="space-y-1.5">
                    {detail.audit_logs.map((al) => (
                      <div
                        key={al.id}
                        className="p-2 bg-white rounded-lg border border-slate-200 text-[11px]"
                      >
                        <div className="flex justify-between gap-2">
                          <span className="font-bold text-slate-800">{al.action}</span>
                          <span className="text-[10px] text-slate-400">
                            {formatBengaliDate(al.created_at)}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono">
                          Actor: {al.actor_email} • IP: {al.ip_address}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
