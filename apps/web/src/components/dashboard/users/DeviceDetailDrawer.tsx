"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  X,
  Smartphone,
  Laptop,
  Tablet,
  Copy,
  Check,
  Trash2,
  RotateCcw,
  LogOut,
  RefreshCw,
  AlertCircle,
  ShieldAlert,
  Globe,
  Clock,
  Save,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { DeviceDetailData, formatBengaliDate } from "./types";

interface DeviceDetailDrawerProps {
  deviceId: string | null;
  onClose: () => void;
  onUpdated: (message: string) => void;
}

export function DeviceDetailDrawer({
  deviceId,
  onClose,
  onUpdated,
}: DeviceDetailDrawerProps) {
  const [detail, setDetail] = useState<DeviceDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedFp, setCopiedFp] = useState(false);
  const [resetReason, setResetReason] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  const [form, setForm] = useState({
    device_name: "",
    device_type: "WEB",
    slot_number: 1,
    ip_address: "",
    user_agent: "",
    is_active: true,
    force: false,
  });

  const loadDetail = useCallback(async () => {
    if (!deviceId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.get(`/admin/devices/${deviceId}`);
      if (res?.success && res.data) {
        const d: DeviceDetailData = res.data;
        setDetail(d);
        setForm({
          device_name: d.device.device_name || "",
          device_type: d.device.device_type || "WEB",
          slot_number: d.device.slot_number || 1,
          ip_address: d.device.ip_address || "127.0.0.1",
          user_agent: d.device.user_agent || "",
          is_active: d.device.is_active,
          force: false,
        });
      } else {
        setErrorMsg(res?.error?.message || "ডিভাইস তথ্য পাওয়া যায়নি।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ডিভাইস তথ্য লোড করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    if (deviceId) {
      loadDetail();
    } else {
      setDetail(null);
    }
  }, [deviceId, loadDetail]);

  if (!deviceId) return null;

  const handleCopyFp = async () => {
    if (!detail?.device.device_fingerprint) return;
    try {
      await navigator.clipboard.writeText(detail.device.device_fingerprint);
      setCopiedFp(true);
      setTimeout(() => setCopiedFp(false), 1800);
    } catch {}
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.patch(`/admin/devices/${deviceId}`, {
        device_name: form.device_name.trim(),
        device_type: form.device_type,
        slot_number: Number(form.slot_number),
        ip_address: form.ip_address.trim(),
        user_agent: form.user_agent.trim(),
        is_active: form.is_active,
        force: form.force,
      });
      if (res?.success) {
        onUpdated(res.data?.message || "ডিভাইস তথ্য আপডেট হয়েছে।");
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

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res: any = await apiClient.post(`/admin/sessions/${sessionId}/revoke`);
      if (res?.success) {
        loadDetail();
        onUpdated("সেশনটি সফলভাবে রিভোক করা হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "সেশন রিভোক ব্যর্থ হয়েছে।");
    }
  };

  const handleResetUserDevices = async () => {
    if (!detail?.device.user_id) return;
    const reason = resetReason.trim() || "Device Inspector Support Reset";
    setIsResetting(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post(
        `/admin/users/${detail.device.user_id}/reset-devices`,
        { reason }
      );
      if (res?.success) {
        setResetReason("");
        onUpdated("ইউজারের সকল ডিভাইস রিসেট ও অডিট লগ সম্পন্ন হয়েছে।");
        loadDetail();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "রিসেট ব্যর্থ হয়েছে।");
    } finally {
      setIsResetting(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("আপনি কি নিশ্চিত যে এই ডিভাইস রেকর্ডটি স্থায়ীভাবে মুছে ফেলতে চান?")) {
      return;
    }
    try {
      const res: any = await apiClient.delete(`/admin/devices/${deviceId}`);
      if (res?.success) {
        onUpdated("ডিভাইসটি স্থায়ীভাবে বিচ্ছিন্ন করা হয়েছে।");
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ডিভাইস ডিলিট ব্যর্থ হয়েছে।");
    }
  };

  const dev = detail?.device;
  const TypeIcon =
    dev?.device_type === "ANDROID"
      ? Smartphone
      : dev?.device_type === "IOS"
      ? Tablet
      : Laptop;

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-2xl h-[100dvh] shadow-2xl sm:border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-emerald-50/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0b836c] to-teal-700 text-white flex items-center justify-center shrink-0 shadow-xs">
              <TypeIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                {dev ? dev.device_name : "ডিভাইস ইন্সপেক্টর"}
              </h3>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {dev ? `${dev.user_email} • স্লট ${dev.slot_number}` : "লোড হচ্ছে..."}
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

          {loading || !dev ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
              <span>ডিভাইস ও সেশন তথ্য লোড হচ্ছে...</span>
            </div>
          ) : (
            <>
              {/* Admin Unrestricted Banner OR Conflict Alert */}
              {dev.user_is_exempt ? (
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                  <div className="text-[11px]">
                    <p className="font-bold">
                      👑 Platform Admin — সীমাহীন ডিভাইস অনুমোদিত
                    </p>
                    <p className="mt-0.5">
                      অ্যাডমিন অ্যাকাউন্টের ওপর স্মার্ট ২-ডিভাইস সীমাবদ্ধতা প্রযোজ্য নয় (বর্তমানে{" "}
                      <strong>{dev.user_active_devices_count ?? 1} টি</strong> সক্রিয় ডিভাইস)।
                    </p>
                  </div>
                </div>
              ) : (
                dev.has_conflict && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-[11px]">
                      <p className="font-bold">
                        ⚠️ স্লট/ডিভাইস সীমা কনফ্লিক্ট শনাক্ত হয়েছে!
                      </p>
                      <p className="mt-0.5">
                        এই ইউজারের বর্তমানে <strong>{dev.user_active_devices_count}/2</strong> টি সক্রিয় ডিভাইস বা ডুপ্লিকেট স্লট রয়েছে। নিচে থেকে অতিরিক্ত ডিভাইস লক অথবা রিসেট করুন।
                      </p>
                    </div>
                  </div>
                )
              )}

              {/* Hardware & Identity Read-only Inspector */}
              <div className="bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-700">
                    হার্ডওয়্যার ফিঙ্গারপ্রিন্ট (SHA / Device ID)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyFp}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                  >
                    {copiedFp ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700">কপি হয়েছে</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>কপি</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="font-mono text-[11px] bg-white p-2 rounded-lg border border-slate-200 text-slate-800 break-all">
                  {dev.device_fingerprint}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600">
                  <div className="bg-white p-2 rounded-lg border border-slate-200/70">
                    <span className="text-slate-400 block text-[10px]">নিবন্ধনের সময়</span>
                    <span className="font-semibold text-slate-800">
                      {formatBengaliDate(dev.registered_at)}
                    </span>
                  </div>
                  <div className="bg-white p-2 rounded-lg border border-slate-200/70">
                    <span className="text-slate-400 block text-[10px]">সর্বশেষ সক্রিয়</span>
                    <span className="font-semibold text-slate-800">
                      {formatBengaliDate(dev.last_active_at)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Editable Form (Django Change UserDevice Parity) */}
              <form
                onSubmit={handleSave}
                className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-3"
              >
                <h4 className="font-bold text-slate-800 border-b border-slate-100 pb-2">
                  ডিভাইস সেটিংস সম্পাদনা (Edit Hardware Record)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ডিভাইস নাম
                    </label>
                    <input
                      type="text"
                      value={form.device_name}
                      onChange={(e) =>
                        setForm({ ...form, device_name: e.target.value })
                      }
                      className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ডিভাইস টাইপ
                    </label>
                    <select
                      value={form.device_type}
                      onChange={(e) =>
                        setForm({ ...form, device_type: e.target.value })
                      }
                      className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs bg-white"
                    >
                      <option value="WEB">WEB (ব্রাউজার)</option>
                      <option value="ANDROID">ANDROID (অ্যান্ড্রয়েড)</option>
                      <option value="IOS">IOS (আইওএস)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      স্লট নম্বর (Slot Number)
                    </label>
                    <select
                      value={form.slot_number}
                      onChange={(e) =>
                        setForm({ ...form, slot_number: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs bg-white"
                    >
                      {Array.from(
                        {
                          length: dev.user_is_exempt
                            ? Math.max(5, Number(form.slot_number || 1) + 1)
                            : 2,
                        },
                        (_, idx) => idx + 1
                      ).map((num) => (
                        <option key={num} value={num}>
                          স্লট {num} (Slot {num})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      আইপি অ্যাড্রেস
                    </label>
                    <input
                      type="text"
                      value={form.ip_address}
                      onChange={(e) =>
                        setForm({ ...form, ip_address: e.target.value })
                      }
                      className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    ব্রাউজার / ইউজার এজেন্ট (User Agent)
                  </label>
                  <textarea
                    rows={2}
                    value={form.user_agent}
                    onChange={(e) =>
                      setForm({ ...form, user_agent: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-[11px] font-mono"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.checked })
                      }
                      className="rounded border-slate-300 text-[#0b836c] w-4 h-4"
                    />
                    <span className="font-bold text-slate-700">
                      {form.is_active
                        ? "✅ সক্রিয় ডিভাইস (Active)"
                        : "🔒 লক করা (Locked)"}
                    </span>
                  </label>

                  {!dev.user_is_exempt &&
                    form.is_active &&
                    !dev.is_active &&
                    (dev.user_active_devices_count ?? 0) >= 2 && (
                      <label className="flex items-center gap-1.5 cursor-pointer text-amber-800 font-semibold text-[11px]">
                        <input
                          type="checkbox"
                          checked={form.force}
                          onChange={(e) =>
                            setForm({ ...form, force: e.target.checked })
                          }
                          className="rounded border-amber-400 text-amber-600 w-3.5 h-3.5"
                        />
                        <span>পুরোনো ডিভাইস অটো-রিপ্লেস</span>
                      </label>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 font-bold text-xs flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ডিভাইস ডিলিট</span>
                  </button>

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
                        <span>পরিবর্তন সংরক্ষণ করুন</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Sibling Devices of this User */}
              <div className="bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-800">
                    এই ইউজারের অন্যান্য ডিভাইস ({detail?.sibling_devices?.length || 0} টি)
                  </h4>
                  <span className="text-[11px] font-bold text-slate-500">
                    {dev.user_is_exempt
                      ? `মোট সক্রিয়: ${dev.user_active_devices_count ?? 0} টি (সীমাহীন)`
                      : `মোট সক্রিয়: ${dev.user_active_devices_count ?? 0}/2`}
                  </span>
                </div>

                {detail?.sibling_devices && detail.sibling_devices.length > 0 ? (
                  <div className="space-y-1.5">
                    {detail.sibling_devices.map((sd) => (
                      <div
                        key={sd.id}
                        className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 truncate">
                            {sd.device_name}{" "}
                            <span className="font-mono text-slate-500">
                              (Slot {sd.slot_number})
                            </span>
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {sd.device_type} • {sd.ip_address} •{" "}
                            {formatBengaliDate(sd.last_active_at)}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            sd.is_active
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {sd.is_active ? "Active" : "Locked"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">
                    এই ইউজারের অন্য কোনো ডিভাইস নিবন্ধিত নেই।
                  </p>
                )}

                {/* Quick User-level Audit Reset */}
                <div className="pt-2 border-t border-slate-200/80 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="সব ডিভাইস রিসেটের কারণ লিখুন..."
                    value={resetReason}
                    onChange={(e) => setResetReason(e.target.value)}
                    className="flex-1 px-2.5 py-2 sm:py-1.5 border border-slate-200 rounded-lg bg-white text-sm sm:text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={isResetting}
                    onClick={handleResetUserDevices}
                    className="px-3 py-2 sm:py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] flex items-center justify-center gap-1 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isResetting ? "রিসেট হচ্ছে..." : "ইউজারের সব রিসেট"}</span>
                  </button>
                </div>
              </div>

              {/* Linked Device Sessions */}
              <div className="bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-2.5">
                <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-emerald-600" />
                  <span>এই ডিভাইসের সেশন হিস্টোরি ({detail?.sessions?.length || 0})</span>
                </h4>
                {detail?.sessions && detail.sessions.length > 0 ? (
                  <div className="space-y-1.5">
                    {detail.sessions.map((s) => (
                      <div
                        key={s.id}
                        className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-800">
                              {s.ip_address}
                            </span>
                            {s.is_revoked ? (
                              <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                Revoked
                              </span>
                            ) : s.is_expired ? (
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                Expired
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400">
                            লগইন: {formatBengaliDate(s.created_at)}
                          </p>
                        </div>
                        {!s.is_revoked && !s.is_expired && (
                          <button
                            type="button"
                            onClick={() => handleRevokeSession(s.id)}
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
                    কোনো লিংকড সেশন রেকর্ড নেই।
                  </p>
                )}
              </div>

              {/* Audit Logs for User */}
              {detail?.reset_audits && detail.reset_audits.length > 0 && (
                <div className="bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-2">
                  <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-purple-600" />
                    <span>পূর্ববর্তী ডিভাইস রিসেট অডিট</span>
                  </h4>
                  <div className="space-y-1.5">
                    {detail.reset_audits.map((r) => (
                      <div
                        key={r.id}
                        className="p-2 bg-white rounded-lg border border-slate-200 text-[11px]"
                      >
                        <p className="text-amber-900 font-medium">{r.reason}</p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {r.agent_email} • {r.ip_address} • {formatBengaliDate(r.created_at)}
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
