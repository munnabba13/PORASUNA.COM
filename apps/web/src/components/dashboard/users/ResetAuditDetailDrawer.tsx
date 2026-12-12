"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  X,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  UserCheck,
  Smartphone,
  Laptop,
  Tablet,
  Globe,
  Clock,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  RotateCcw,
  Lock,
  ExternalLink,
  KeyRound,
  Fingerprint,
  FileText,
  BadgeAlert,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  ResetAuditDetailData,
  formatBengaliDate,
  formatBengaliRelativeTime,
  toBengaliDigits,
} from "./types";

interface ResetAuditDetailDrawerProps {
  resetId: string | null;
  onClose: () => void;
  onTriggerReReset: (userId: string, identifier: string) => void;
  onFilterByUser: (userId: string, label: string) => void;
  onFilterByAgent: (agentId: string, label: string) => void;
}

export function ResetAuditDetailDrawer({
  resetId,
  onClose,
  onTriggerReReset,
  onFilterByUser,
  onFilterByAgent,
}: ResetAuditDetailDrawerProps) {
  const [detail, setDetail] = useState<ResetAuditDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!resetId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.get(`/admin/resets/${resetId}`);
      if (res?.success && res.data) {
        setDetail(res.data);
      } else {
        setErrorMsg(res?.error?.message || "রিসেট অডিট বিস্তারিত পাওয়া যায়নি।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "অডিট বিস্তারিত লোড করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [resetId]);

  useEffect(() => {
    if (resetId) {
      loadDetail();
    } else {
      setDetail(null);
    }
  }, [resetId, loadDetail]);

  if (!resetId) return null;

  const handleCopy = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {}
  };

  const r = detail?.reset;
  const user = detail?.user;
  const agent = detail?.agent;
  const isOtpVerified = r?.verification_mode === "OTP_VERIFIED" || Boolean(r?.otp_verified_at);

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-2xl h-[100dvh] shadow-2xl sm:border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-emerald-50/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0b836c] to-teal-700 text-white flex items-center justify-center shrink-0 shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                  ডিভাইস রিসেট ফরেনসিক অডিট
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <Lock className="w-2.5 h-2.5" /> অপরিবর্তনীয়
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {r ? `Audit ID: ${r.id}` : "লোড হচ্ছে..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 transition shrink-0"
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

          {loading || !r || !user ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
              <span>ফরেনসিক অডিট ট্রেইল ও ডিভাইস তথ্য লোড হচ্ছে...</span>
            </div>
          ) : (
            <>
              {/* Repeat Suspect Warning */}
              {r.is_repeat_suspect && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-2.5">
                  <BadgeAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="text-[11px]">
                    <p className="font-bold">
                      ⚠️ পুনরাবৃত্ত ডিভাইস রিসেট সতর্কতা (DRM Account-Sharing Alert)
                    </p>
                    <p className="mt-0.5 text-rose-800">
                      এই শিক্ষার্থী গত ৩০ দিনে <strong>{toBengaliDigits(r.user_reset_count_30d || 0)} বার</strong> (মোট {toBengaliDigits(r.user_reset_count_total || 1)} বার) ডিভাইস রিসেট নিয়েছেন। একাধিক ব্যবহারকারীর অ্যাকাউন্ট শেয়ারিং যাচাই করুন।
                    </p>
                  </div>
                </div>
              )}

              {/* Immutable Integrity & Verification Status */}
              <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isOtpVerified ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" /> OTP ভেরিফাইড রিসেট
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        <ShieldAlert className="w-3.5 h-3.5" /> স্টাফ ডিরেক্ট বাইপাস
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500">
                      • {formatBengaliRelativeTime(r.created_at)}
                    </span>
                  </div>

                  {r.integrity_digest && (
                    <button
                      type="button"
                      onClick={() => handleCopy(r.integrity_digest || "", "digest")}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-mono text-slate-700 hover:bg-slate-100"
                      title="DRM Audit Integrity Digest কপি করুন"
                    >
                      <Fingerprint className="w-3 h-3 text-[#0b836c]" />
                      <span>SHA256:{r.integrity_digest}</span>
                      {copiedKey === "digest" ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3 text-slate-400" />
                      )}
                    </button>
                  )}
                </div>

                {/* Reset Reason Box */}
                <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 flex items-center gap-1">
                      <FileText className="w-3 h-3" /> রিসেটের কারণ (Audit Justification)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(r.reason, "reason")}
                      className="text-[10px] text-amber-700 hover:underline inline-flex items-center gap-1"
                    >
                      {copiedKey === "reason" ? "কপিড ✓" : "কপি"}
                    </button>
                  </div>
                  <p className="text-xs font-semibold text-amber-950 break-words leading-relaxed">
                    {r.reason}
                  </p>
                </div>

                {/* Telemetry Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-slate-400 block text-[10px]">রিসেটের সময় ও তারিখ</span>
                    <strong className="text-slate-800">{formatBengaliDate(r.created_at)}</strong>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-slate-400 block text-[10px]">OTP যাচাইয়ের সময়</span>
                    <strong className="text-slate-800">
                      {r.otp_verified_at ? formatBengaliDate(r.otp_verified_at) : "OTP ছাড়াই স্টাফ অনুমোদিত"}
                    </strong>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-slate-400 block text-[10px]">অনুমোদন পোর্টাল IP Address</span>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <strong className="font-mono text-slate-800">{r.ip_address || "-"}</strong>
                      <button
                        type="button"
                        onClick={() => handleCopy(r.ip_address || "", "ip")}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        {copiedKey === "ip" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-slate-400 block text-[10px]">ক্লায়েন্ট ডিভাইস / ব্রাউজার</span>
                    <strong className="text-slate-800 block truncate" title={r.user_agent || ""}>
                      {r.user_agent_summary || "Admin Portal"}
                    </strong>
                  </div>
                </div>

                {r.user_agent && (
                  <div className="bg-slate-900 text-slate-200 rounded-lg p-2.5 font-mono text-[10px] break-all">
                    <span className="text-slate-400 block mb-0.5 uppercase tracking-wider text-[9px]">
                      Raw User-Agent Header
                    </span>
                    {r.user_agent}
                  </div>
                )}
              </div>

              {/* Target Student Profile & Actions */}
              <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      গ্রাহক / শিক্ষার্থী প্রোফাইল
                    </span>
                    <h4 className="font-bold text-sm text-slate-900 mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>{user.full_name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          user.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {user.is_active ? "সক্রিয় অ্যাকাউন্ট" : "নিষ্ক্রিয়"}
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-600 break-all">
                      {user.email || "-"} {user.phone ? `• ${user.phone}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onFilterByUser(user.id, user.email || user.full_name);
                        onClose();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition"
                    >
                      শুধু এই শিক্ষার্থীর অডিট
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTriggerReReset(user.id, user.email || user.phone || user.full_name);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] flex items-center gap-1 transition"
                    >
                      <RotateCcw className="w-3 h-3" /> পুনঃ-রিসেট
                    </button>
                  </div>
                </div>

                {/* Quick Deep Links */}
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/dashboard/users?search=${encodeURIComponent(user.email || user.phone || user.full_name)}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                  >
                    <span>ইউজার প্রোফাইল</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                  <Link
                    href={`/dashboard/users/devices?search=${encodeURIComponent(user.email || user.phone || "")}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-[11px]"
                  >
                    <Smartphone className="w-3 h-3" />
                    <span>নিবন্ধিত ডিভাইস ({toBengaliDigits(detail.user_devices.length)})</span>
                  </Link>
                  <Link
                    href={`/dashboard/users/sessions?user_id=${user.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold text-[11px]"
                  >
                    <Globe className="w-3 h-3" />
                    <span>সক্রিয় সেশন ({toBengaliDigits(user.active_sessions_count)})</span>
                  </Link>
                  <Link
                    href={`/dashboard/users/otp?search=${encodeURIComponent(user.email || user.phone || "")}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 font-semibold text-[11px]"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>ওটিপি হিস্টোরি</span>
                  </Link>
                </div>

                {/* Current User Devices Snapshot */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-700">
                    বর্তমান ডিভাইস স্লট অবস্থা ({toBengaliDigits(detail.user_devices.filter((d) => d.is_active).length)} সক্রিয় / মোট {toBengaliDigits(detail.user_devices.length)})
                  </p>
                  {detail.user_devices.length === 0 ? (
                    <p className="text-[11px] text-slate-400 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      বর্তমানে এই শিক্ষার্থীর কোনো নিবন্ধিত ডিভাইস রেকর্ড নেই।
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {detail.user_devices.map((d) => {
                        const DevIcon =
                          d.device_type === "ANDROID"
                            ? Smartphone
                            : d.device_type === "IOS"
                            ? Tablet
                            : Laptop;
                        return (
                          <div
                            key={d.id}
                            className="p-2 rounded-lg border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <DevIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800 truncate">
                                  স্লট {d.slot_number}: {d.device_name}
                                </p>
                                <p className="text-[10px] text-slate-500 font-mono truncate">
                                  {d.device_type} • {d.ip_address} • সর্বশেষ: {formatBengaliRelativeTime(d.last_active_at)}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                d.is_active
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {d.is_active ? "সক্রিয়" : "লকড"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Performing Agent / Staff Profile */}
              {agent && (
                <div className="p-3.5 sm:p-4 rounded-xl border border-purple-200/70 bg-purple-50/30 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                        <UserCheck className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 text-xs flex flex-wrap items-center gap-1.5">
                          <span>{agent.full_name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                            {agent.is_superuser ? "সুপারএডমিন" : "সাপোর্ট স্টাফ"}
                          </span>
                          {agent.employee_code && (
                            <span className="px-1.5 py-0.5 rounded bg-white border border-purple-200 text-purple-700 font-mono text-[10px]">
                              #{agent.employee_code}
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {agent.email} {agent.designation ? `• ${agent.designation}` : ""} {agent.department ? `(${agent.department})` : ""}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onFilterByAgent(agent.id, agent.full_name);
                        onClose();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold text-[10px]"
                    >
                      মোট {toBengaliDigits(agent.total_resets_performed)} টি রিসেট দেখুন
                    </button>
                  </div>
                </div>
              )}

              {/* Recent OTP Challenges for Verification Correlation */}
              {detail.user_recent_otps.length > 0 && (
                <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                  <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-purple-600" />
                    <span>শিক্ষার্থীর সাম্প্রতিক OTP চ্যালেঞ্জ ({toBengaliDigits(detail.user_recent_otps.length)})</span>
                  </h4>
                  <div className="space-y-1.5">
                    {detail.user_recent_otps.map((o) => (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100 text-[11px]"
                      >
                        <span className="font-mono text-slate-700">
                          {o.channel} • {o.purpose} • {o.ip_address}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400 text-[10px]">
                            {formatBengaliDate(o.created_at)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              o.status === "VERIFIED"
                                ? "bg-emerald-100 text-emerald-700"
                                : o.status === "FAILED"
                                ? "bg-rose-100 text-rose-700"
                                : o.status === "PENDING"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {o.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Student Full Reset History Timeline */}
              <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#0b836c]" />
                  <span>এই শিক্ষার্থীর পূর্ণ রিসেট টাইমলাইন ({toBengaliDigits(detail.user_reset_history.length)})</span>
                </h4>
                <div className="space-y-2">
                  {detail.user_reset_history.map((item) => {
                    const isCurrent = item.id === r.id;
                    return (
                      <div
                        key={item.id}
                        className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
                          isCurrent
                            ? "border-[#0b836c] bg-[#edf7f5]/60"
                            : "border-slate-200 bg-slate-50/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-bold text-slate-800">
                            {item.agent_name}
                            {isCurrent && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#0b836c] text-white text-[9px]">
                                বর্তমান রেকর্ড
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {formatBengaliDate(item.created_at)}
                          </span>
                        </div>
                        <p className="text-slate-700 break-words">{item.reason}</p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          {item.otp_verified_at ? "OTP Verified" : "Staff Bypass"} • IP: {item.ip_address}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Core AuditLog entries */}
              {detail.audit_logs.length > 0 && (
                <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                  <h4 className="font-bold text-slate-700 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-slate-600" />
                    <span>সিস্টেম সিকিউরিটি অডিট লগ ({toBengaliDigits(detail.audit_logs.length)})</span>
                  </h4>
                  <div className="space-y-1.5">
                    {detail.audit_logs.map((al) => (
                      <div
                        key={al.id}
                        className="p-2 rounded-lg bg-white border border-slate-200 text-[10px] font-mono text-slate-600 flex flex-wrap justify-between gap-1"
                      >
                        <span>
                          <strong>{al.action}</strong> by {al.actor_email}
                        </span>
                        <span className="text-slate-400">{formatBengaliDate(al.created_at)}</span>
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
