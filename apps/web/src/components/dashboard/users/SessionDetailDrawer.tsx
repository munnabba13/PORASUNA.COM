"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  X,
  Globe,
  Smartphone,
  Laptop,
  Tablet,
  Copy,
  Check,
  Trash2,
  LogOut,
  RefreshCw,
  AlertCircle,
  ShieldAlert,
  Clock,
  Save,
  RotateCcw,
  KeyRound,
  UserCheck,
  ExternalLink,
  CalendarPlus,
  CheckCircle2,
  XCircle,
  Activity,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  SessionDetailData,
  formatBengaliDate,
  formatBengaliRelativeTime,
  formatSessionRemaining,
  toBengaliDigits,
} from "./types";

interface SessionDetailDrawerProps {
  sessionId: string | null;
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

export function SessionDetailDrawer({
  sessionId,
  onClose,
  onUpdated,
}: SessionDetailDrawerProps) {
  const [detail, setDetail] = useState<SessionDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [form, setForm] = useState({
    is_revoked: false,
    ip_address: "",
    expires_at: "",
    reason: "",
  });

  const loadDetail = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    setErrorMsg(null);
    setConfirmDelete(false);
    try {
      const res: any = await apiClient.get(`/admin/sessions/${sessionId}`);
      if (res?.success && res.data) {
        const d: SessionDetailData = res.data;
        setDetail(d);
        setForm({
          is_revoked: d.session.is_revoked,
          ip_address: d.session.ip_address || "127.0.0.1",
          expires_at: toDatetimeLocalValue(d.session.expires_at),
          reason: "",
        });
      } else {
        setErrorMsg(res?.error?.message || "সেশন তথ্য পাওয়া যায়নি।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "সেশন তথ্য লোড করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (sessionId) {
      loadDetail();
    } else {
      setDetail(null);
    }
  }, [sessionId, loadDetail]);

  if (!sessionId) return null;

  const handleCopy = async (key: string, text?: string | null) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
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
      const res: any = await apiClient.patch(`/admin/sessions/${sessionId}`, {
        is_revoked: form.is_revoked,
        ip_address: form.ip_address.trim(),
        expires_at: expiresIso,
        reason: form.reason.trim() || undefined,
      });
      if (res?.success) {
        onUpdated(res.data?.message || "সেশনের তথ্য আপডেট হয়েছে।");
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

  const handleQuickExtend = async (days: number) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post(`/admin/sessions/${sessionId}/extend`, {
        days,
        reason: `Admin extended session by +${days} days`,
      });
      if (res?.success) {
        onUpdated(res.data?.message || `মেয়াদ +${days} দিন বাড়ানো হয়েছে।`);
        loadDetail();
      } else {
        setErrorMsg(res?.error?.message || "মেয়াদ বাড়ানো ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "মেয়াদ বাড়ানো ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeOrRestore = async () => {
    if (!detail?.session) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const endpoint = detail.session.is_revoked
        ? `/admin/sessions/${sessionId}/restore`
        : `/admin/sessions/${sessionId}/revoke`;
      const res: any = await apiClient.post(
        endpoint,
        detail.session.is_revoked ? undefined : { bump_user_ver: false }
      );
      if (res?.success) {
        onUpdated(res.data?.message || "সেশন স্ট্যাটাস আপডেট হয়েছে।");
        loadDetail();
      } else {
        setErrorMsg(res?.error?.message || "অপারেশন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "অপারেশন ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleForceLogoutUser = async () => {
    if (!detail?.user?.id) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post(
        `/admin/users/${detail.user.id}/force-logout`
      );
      if (res?.success) {
        onUpdated(res.data?.message || "ইউজারের সকল সেশন ফোর্স লগআউট হয়েছে।");
        loadDetail();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ফোর্স লগআউট ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeSibling = async (sid: string) => {
    try {
      const res: any = await apiClient.post(`/admin/sessions/${sid}/revoke`);
      if (res?.success) {
        onUpdated("সহযোগী সেশনটি রিভোক করা হয়েছে।");
        loadDetail();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "রিভোক ব্যর্থ হয়েছে।");
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.delete(`/admin/sessions/${sessionId}`);
      if (res?.success) {
        onUpdated(res.data?.message || "সেশন রেকর্ডটি মুছে ফেলা হয়েছে।");
        onClose();
      } else {
        setErrorMsg(res?.error?.message || "ডিলিট ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ডিলিট ব্যর্থ হয়েছে।");
    } finally {
      setDeleting(false);
    }
  };

  const s = detail?.session;
  const u = detail?.user;
  const dev = detail?.device;
  const DevIcon =
    s?.device_type === "ANDROID"
      ? Smartphone
      : s?.device_type === "IOS"
      ? Tablet
      : Laptop;

  const progressPct = (() => {
    if (!s?.created_at || !s?.expires_at) return 0;
    const start = new Date(s.created_at).getTime();
    const end = new Date(s.expires_at).getTime();
    const now = Date.now();
    if (end <= start) return 0;
    const pct = Math.round(((end - now) / (end - start)) * 100);
    return Math.max(0, Math.min(100, pct));
  })();

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-2xl h-[100dvh] shadow-2xl sm:border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-emerald-50/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0b836c] to-teal-700 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                {s ? `${s.user_name} — সেশন ইন্সপেক্টর` : "সেশন ইন্সপেক্টর"}
              </h3>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {s ? `${s.ip_address} • ${s.device_name}` : "লোড হচ্ছে..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-200/70 text-slate-500 transition shrink-0"
            aria-label="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading || !s || !u ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
              <span>সেশন ও টোকেন তথ্য লোড হচ্ছে...</span>
            </div>
          ) : (
            <>
              {/* Live Status & Lifetime Bar */}
              <div
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  s.is_revoked
                    ? "bg-rose-50/70 border-rose-200"
                    : s.is_expired
                    ? "bg-slate-100 border-slate-200"
                    : s.device_is_active === false
                    ? "bg-amber-50 border-amber-300"
                    : "bg-emerald-50/60 border-emerald-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {s.is_revoked ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                        <XCircle className="w-3.5 h-3.5" />
                        রিভোকড (Revoked)
                      </span>
                    ) : s.is_expired ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
                        <Clock className="w-3.5 h-3.5" />
                        মেয়াদোত্তীর্ণ (Expired)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        সক্রিয় লাইভ সেশন
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                      {formatSessionRemaining(s.remaining_seconds, s.is_revoked, s.is_expired)}
                    </span>
                    {s.is_current && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                        বর্তমান সেশন
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleRevokeOrRestore}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
                      s.is_revoked
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "bg-rose-600 hover:bg-rose-700 text-white"
                    }`}
                  >
                    {s.is_revoked ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>পুনরায় সক্রিয় করুন</span>
                      </>
                    ) : (
                      <>
                        <LogOut className="w-3.5 h-3.5" />
                        <span>তাৎক্ষণিক রিভোক</span>
                      </>
                    )}
                  </button>
                </div>

                {s.device_is_active === false && !s.is_revoked && !s.is_expired && (
                  <p className="text-[11px] text-amber-900 font-semibold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      সতর্কতা: এই সেশনের সাথে যুক্ত ডিভাইসটি বর্তমানে লক করা রয়েছে!
                    </span>
                  </p>
                )}

                {!s.is_revoked && !s.is_expired && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-500 font-medium">
                      <span>টোকেন লাইফটাইম অবশিষ্ট</span>
                      <span>{toBengaliDigits(progressPct)}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/80 overflow-hidden border border-slate-200/70">
                      <div
                        className="h-full rounded-full bg-[#0b836c] transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Cryptographic Identifiers (Django Admin Readonly Fields) */}
              <div className="bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-2.5">
                <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-[#0b836c]" />
                  <span>টোকেন ও ক্রিপ্টোগ্রাফিক আইডেন্টিটি</span>
                </h4>

                <div className="space-y-2">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold text-slate-500">
                        Session UUID
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy("sid", s.id)}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-[#0b836c]"
                      >
                        {copiedKey === "sid" ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === "sid" ? "কপি হয়েছে" : "কপি"}</span>
                      </button>
                    </div>
                    <p className="font-mono text-[11px] bg-white p-2 rounded-lg border border-slate-200 text-slate-800 break-all">
                      {s.id}
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold text-slate-500">
                        Refresh Token SHA-256 Hash
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy("hash", s.refresh_token_hash)}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-[#0b836c]"
                      >
                        {copiedKey === "hash" ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === "hash" ? "কপি হয়েছে" : "কপি"}</span>
                      </button>
                    </div>
                    <p className="font-mono text-[11px] bg-white p-2 rounded-lg border border-slate-200 text-slate-700 break-all">
                      {s.refresh_token_hash || "-"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                    <span className="text-slate-400 block text-[10px]">লগইন সময় (created_at)</span>
                    <span className="font-semibold text-slate-800 block">
                      {formatBengaliDate(s.created_at)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {formatBengaliRelativeTime(s.created_at)}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                    <span className="text-slate-400 block text-[10px]">মেয়াদোত্তীর্ণ (expires_at)</span>
                    <span className="font-semibold text-slate-800 block">
                      {formatBengaliDate(s.expires_at)}
                    </span>
                    <span className="text-[10px] text-[#0b836c] font-semibold">
                      {formatSessionRemaining(s.remaining_seconds, s.is_revoked, s.is_expired)}
                    </span>
                  </div>
                </div>
              </div>

              {/* User & Bound Hardware Device Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-purple-600" />
                      <span>ব্যবহারকারী</span>
                    </span>
                    <Link
                      href={`/dashboard/users?search=${encodeURIComponent(u.email)}`}
                      className="text-[10px] font-bold text-[#0b836c] hover:underline flex items-center gap-0.5"
                    >
                      <span>প্রোফাইল</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-bold text-slate-900">{u.full_name}</p>
                      {(u.is_superuser || u.is_staff) && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-800">
                          {u.is_superuser ? "Superuser" : "Staff"}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-blue-600 break-all">{u.email}</p>
                    <p className="text-[10px] font-mono text-slate-500">{u.phone}</p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleForceLogoutUser}
                    className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>এই ইউজারের সব সেশন লগআউট</span>
                  </button>
                </div>

                <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <DevIcon className="w-4 h-4 text-blue-600" />
                      <span>সংযুক্ত ডিভাইস</span>
                    </span>
                    {dev && (
                      <Link
                        href={`/dashboard/users/devices?search=${encodeURIComponent(
                          dev.device_fingerprint
                        )}`}
                        className="text-[10px] font-bold text-[#0b836c] hover:underline flex items-center gap-0.5"
                      >
                        <span>ডিভাইস পেজ</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>

                  {dev ? (
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="font-bold text-slate-900 truncate">{dev.device_name}</p>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9px] font-bold shrink-0 ${
                            dev.is_active
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {dev.is_active ? "Active" : "Locked"}
                        </span>
                      </div>
                      <p className="text-[10px] font-mono text-slate-600">
                        {dev.device_type} • স্লট {dev.slot_number} • {dev.ip_address}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 break-all line-clamp-2">
                        UA: {dev.user_agent}
                      </p>
                    </div>
                  ) : (
                    <div className="bg-white p-3 rounded-lg border border-slate-200 text-[11px] text-slate-400 italic">
                      কোনো হার্ডওয়্যার ডিভাইস লিংক করা নেই (Legacy / Unlinked)।
                    </div>
                  )}
                </div>
              </div>

              {/* Django Admin Change Form Parity */}
              <form
                onSubmit={handleSave}
                className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h4 className="font-bold text-slate-800">
                    সেশন সম্পাদনা ও মেয়াদ নিয়ন্ত্রণ (Edit Session)
                  </h4>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleQuickExtend(7)}
                      className="px-2 py-1 rounded-lg bg-[#edf7f5] hover:bg-[#d2ede7] text-[#0b836c] border border-[#a9ddd2] text-[10px] font-bold flex items-center gap-1"
                    >
                      <CalendarPlus className="w-3 h-3" />
                      <span>+৭ দিন</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleQuickExtend(30)}
                      className="px-2 py-1 rounded-lg bg-[#edf7f5] hover:bg-[#d2ede7] text-[#0b836c] border border-[#a9ddd2] text-[10px] font-bold flex items-center gap-1"
                    >
                      <CalendarPlus className="w-3 h-3" />
                      <span>+৩০ দিন</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      আইপি অ্যাড্রেস (IP Address)
                    </label>
                    <input
                      type="text"
                      value={form.ip_address}
                      onChange={(e) => setForm({ ...form, ip_address: e.target.value })}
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
                    অডিট নোট / পরিবর্তনের কারণ (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: সন্দেহজনক আইপি পর্যবেক্ষণের পর পরিবর্তন"
                    value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={form.is_revoked}
                    onChange={(e) => setForm({ ...form, is_revoked: e.target.checked })}
                    className="rounded border-slate-300 text-rose-600 w-4 h-4"
                  />
                  <span className="font-bold text-slate-700">
                    {form.is_revoked
                      ? "🚫 রিভোক করা (Revoked / Force Logged Out)"
                      : "✅ সক্রিয় (Active / Allowed to Refresh)"}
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
                      <span>সেশন ডিলিট</span>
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

              {/* Sibling Sessions of Same User */}
              <div className="bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-2.5">
                <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  <span>এই ইউজারের অন্যান্য সেশন ({detail?.sibling_sessions?.length || 0})</span>
                </h4>

                {detail?.sibling_sessions && detail.sibling_sessions.length > 0 ? (
                  <div className="space-y-1.5">
                    {detail.sibling_sessions.map((sib) => (
                      <div
                        key={sib.id}
                        className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-800 truncate">
                              {sib.device_name}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {sib.ip_address}
                            </span>
                            {sib.is_revoked ? (
                              <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                রিভোকড
                              </span>
                            ) : sib.is_expired ? (
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                মেয়াদ শেষ
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                                সক্রিয়
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400">
                            লগইন: {formatBengaliDate(sib.created_at)}
                          </p>
                        </div>

                        {!sib.is_revoked && !sib.is_expired && (
                          <button
                            type="button"
                            onClick={() => handleRevokeSibling(sib.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold text-[10px] flex items-center gap-1 shrink-0"
                          >
                            <LogOut className="w-3 h-3" />
                            <span>রিভোক</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">
                    এই ইউজারের আর কোনো সেশন নেই।
                  </p>
                )}
              </div>

              {/* Recent Audit Logs */}
              {detail?.audit_logs && detail.audit_logs.length > 0 && (
                <div className="bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-2">
                  <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-purple-600" />
                    <span>সেশন অডিট লগ</span>
                  </h4>
                  <div className="space-y-1.5">
                    {detail.audit_logs.map((al) => (
                      <div
                        key={al.id}
                        className="p-2.5 bg-white rounded-lg border border-slate-200 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">{al.action}</span>
                          <span className="text-[10px] text-slate-400">
                            {formatBengaliDate(al.created_at)}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5">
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
