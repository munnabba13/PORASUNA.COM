"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Laptop,
  Smartphone,
  ShieldCheck,
  Info,
  HelpCircle,
  Trash2,
  AlertCircle,
  Loader2,
  RefreshCw,
  LogOut,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api-client";
import { useLanguage } from "@/lib/language-context";
import { toBengaliNumerals } from "@/lib/utils";

interface RegisteredDevice {
  id: string;
  slot_number: number;
  device_name: string;
  device_type: string;
  ip_address?: string;
  last_active_at?: string | null;
  registered_at?: string | null;
  is_active: boolean;
  is_current?: boolean;
}

interface ActiveSessionItem {
  id: string;
  device_name: string;
  device_type: string;
  ip_address?: string;
  created_at?: string | null;
  expires_at?: string | null;
  is_current?: boolean;
}

export default function MyDevicesPage() {
  const { language, t } = useLanguage();
  const [devices, setDevices] = useState<RegisteredDevice[]>([]);
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [maxSlots, setMaxSlots] = useState<number>(2);
  const [isExempt, setIsExempt] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [revokingSessId, setRevokingSessId] = useState<string | null>(null);
  const [loggingOutOthers, setLoggingOutOthers] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  const fetchDevices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [devRes, sessRes]: any = await Promise.all([
        apiClient.get("/auth/devices"),
        apiClient.get("/auth/sessions").catch(() => null),
      ]);
      if (devRes?.success && devRes?.data) {
        setDevices(Array.isArray(devRes.data.devices) ? devRes.data.devices : []);
        if (typeof devRes.data.max_slots === "number") setMaxSlots(devRes.data.max_slots);
        setIsExempt(Boolean(devRes.data.is_exempt));
      } else {
        setDevices([]);
      }
      if (sessRes?.success && Array.isArray(sessRes?.data?.sessions)) {
        setSessions(sessRes.data.sessions);
      } else {
        setSessions([]);
      }
    } catch (err: any) {
      if (err?.status === 401) {
        setError(
          language === "en"
            ? "Please sign in to view and manage your active devices."
            : "আপনার নিবন্ধিত ডিভাইসগুলো দেখতে ও নিয়ন্ত্রণ করতে অনুগ্রহ করে লগইন করুন।"
        );
      } else {
        setError(
          err?.message ||
            (language === "en"
              ? "Could not load your active devices."
              : "ডিভাইস তালিকা লোড করা সম্ভব হয়নি।")
        );
      }
    } finally {
      setLoading(false);
    }
  }, [language]);

  useEffect(() => {
    fetchDevices();
  }, [fetchDevices]);

  const handleDisconnect = async (device: RegisteredDevice) => {
    setRemovingId(device.id);
    setFeedback(null);
    try {
      await apiClient.delete(`/auth/devices/${device.id}`);
      setDevices((prev) => prev.filter((d) => d.id !== device.id));
      setFeedback({
        type: "success",
        msg:
          language === "en"
            ? `${device.device_name} has been disconnected.`
            : `${device.device_name} সফলভাবে ডিসকানেক্ট করা হয়েছে।`,
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        msg:
          err?.message ||
          (language === "en"
            ? "Could not disconnect device."
            : "ডিভাইস ডিসকানেক্ট করা সম্ভব হয়নি।"),
      });
    } finally {
      setRemovingId(null);
    }
  };

  const handleRevokeSession = async (sessId: string) => {
    setRevokingSessId(sessId);
    setFeedback(null);
    try {
      await apiClient.delete(`/auth/sessions/${sessId}`);
      setSessions((prev) => prev.filter((s) => s.id !== sessId));
      setFeedback({
        type: "success",
        msg:
          language === "en"
            ? "Session has been signed out."
            : "সেশনটি সফলভাবে লগআউট করা হয়েছে।",
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        msg: err?.message || (language === "en" ? "Could not revoke session." : "সেশন বাতিল করা সম্ভব হয়নি।"),
      });
    } finally {
      setRevokingSessId(null);
    }
  };

  const handleLogoutOthers = async () => {
    setLoggingOutOthers(true);
    setFeedback(null);
    try {
      const res: any = await apiClient.post("/auth/logout-others", {});
      setSessions((prev) => prev.filter((s) => s.is_current));
      setFeedback({
        type: "success",
        msg:
          res?.data?.message ||
          (language === "en"
            ? "Signed out from all other sessions."
            : "অন্যান্য সব সেশন থেকে সফলভাবে লগআউট করা হয়েছে।"),
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        msg: err?.message || (language === "en" ? "Failed to sign out other sessions." : "অন্যান্য সেশন লগআউট করা যায়নি।"),
      });
    } finally {
      setLoggingOutOthers(false);
    }
  };

  const formatLastActive = (iso?: string | null) => {
    if (!iso) return language === "en" ? "Recently" : "সম্প্রতি";
    try {
      return new Date(iso).toLocaleString(language === "en" ? "en-US" : "bn-BD", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const activeCountDisplay =
    language === "en"
      ? `${devices.length} / ${isExempt ? "Unlimited" : maxSlots} Slots Active`
      : `${toBengaliNumerals(devices.length)} / ${isExempt ? "সীমাহীন" : toBengaliNumerals(maxSlots)} স্লট ব্যবহৃত`;

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {t("devices_title")}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {t("devices_subtitle")}
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Badge className="bg-emerald-50 text-[#075E59] border border-emerald-200 font-bold">
              {activeCountDisplay}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchDevices}
              disabled={loading}
              className="h-8 px-2.5 text-xs"
              title={language === "en" ? "Refresh" : "রিফ্রেশ"}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {/* Policy Banner */}
        <div className="mt-6 rounded-2xl bg-emerald-50/70 p-5 border border-emerald-200 text-slate-800">
          <div className="flex items-start gap-3">
            <Info className="h-5 w-5 text-[#0B836C] flex-shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm leading-relaxed">
              <span className="font-bold text-[#075E59]">{t("devices_rules_title")}</span>
              <ul className="list-disc pl-5 mt-1 space-y-1 text-slate-700">
                {language === "en" ? (
                  <>
                    <li>When logging in on a new device beyond the slot limit, you can automatically swap an active device.</li>
                    <li>You can swap your active devices up to 2 times per calendar month.</li>
                    <li>If a phone is lost or damaged, contact our central support for slot reset via SMS OTP.</li>
                  </>
                ) : (
                  <>
                    <li>সর্বোচ্চ সীমার পর নতুন ডিভাইসে লগইন করার সময় স্বয়ংক্রিয়ভাবে পূর্বের যেকোনো ১টি ডিভাইস প্রতিস্থাপন করা যাবে।</li>
                    <li>ক্যালেন্ডার মাসে সর্বোচ্চ ২ বার নিজের ডিভাইস পরিবর্তনের সুযোগ পাবেন।</li>
                    <li>ফোন হারিয়ে গেলে বা জরুরি প্রয়োজনে আমাদের সেন্ট্রাল সাপোর্ট টিমের মাধ্যমে এসএমএস ওটিপি ভেরিফিকেশন সাপেক্ষে স্লট রিসেট করা যাবে।</li>
                  </>
                )}
              </ul>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-5 rounded-xl p-3.5 text-xs font-semibold border ${
              feedback.type === "success"
                ? "bg-emerald-50 text-[#075E59] border-emerald-200"
                : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            {feedback.msg}
          </div>
        )}

        {/* Device Cards */}
        {loading ? (
          <div className="mt-10 py-16 text-center text-slate-400 flex flex-col items-center gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-[#0B836C]" />
            <span className="text-xs font-medium">
              {language === "en" ? "Loading active devices..." : "সক্রিয় ডিভাইস লোড হচ্ছে..."}
            </span>
          </div>
        ) : error ? (
          <div className="mt-8 p-8 text-center border border-rose-200 rounded-2xl bg-rose-50/60 text-rose-700">
            <AlertCircle className="h-8 w-8 mx-auto mb-2 text-rose-500" />
            <p className="text-sm font-semibold">{error}</p>
            <Button asChild className="mt-4 bg-[#0B836C] hover:bg-[#075E59] text-white text-xs font-semibold">
              <Link href="/login?redirect=/devices">{t("nav_login")}</Link>
            </Button>
          </div>
        ) : devices.length === 0 ? (
          <div className="mt-8 p-12 text-center border border-dashed border-slate-300 rounded-2xl bg-white">
            <Laptop className="h-10 w-10 text-slate-300 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-800">
              {language === "en" ? "No active devices registered yet" : "এখনো কোনো সক্রিয় ডিভাইস নিবন্ধিত নেই"}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {language === "en"
                ? "Devices appear here automatically when you sign in to read your e-books."
                : "আপনি লগইন করে ই-বুক পড়লে আপনার ব্যবহৃত ডিভাইসটি এখানে যুক্ত হবে।"}
            </p>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            {devices.map((dev) => {
              const isMobile =
                dev.device_type === "ANDROID" ||
                dev.device_type === "IOS" ||
                dev.device_name.toLowerCase().includes("mobile") ||
                dev.device_name.toLowerCase().includes("android") ||
                dev.device_name.toLowerCase().includes("iphone");
              return (
                <div
                  key={dev.id}
                  className={`rounded-2xl border p-6 bg-white shadow-sm relative flex flex-col justify-between gap-5 ${
                    dev.is_current
                      ? "border-[#0B836C] ring-2 ring-[#0B836C]/20"
                      : "border-slate-200"
                  }`}
                >
                  {dev.is_current && (
                    <Badge className="absolute top-4 right-4 bg-[#0B836C] text-white text-[10px] font-bold">
                      {t("devices_current_device")}
                    </Badge>
                  )}

                  <div className="flex items-center gap-4 pr-20">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-[#0B836C] border border-emerald-100 shrink-0">
                      {isMobile ? <Smartphone className="h-6 w-6" /> : <Laptop className="h-6 w-6" />}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-400">
                        {language === "en"
                          ? `Slot #${dev.slot_number}`
                          : `স্লট #${toBengaliNumerals(dev.slot_number)}`}
                      </span>
                      <h3 className="font-bold text-slate-900 text-base truncate" title={dev.device_name}>
                        {dev.device_name}
                      </h3>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="space-y-0.5">
                      <div>
                        {t("devices_last_active")} {formatLastActive(dev.last_active_at)}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[#0B836C] font-semibold">
                        <ShieldCheck className="h-3.5 w-3.5" /> {t("devices_active_badge")}
                      </span>
                    </div>

                    {!dev.is_current && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={removingId === dev.id}
                        onClick={() => handleDisconnect(dev)}
                        className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 h-8 px-2.5 shrink-0"
                      >
                        {removingId === dev.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            <Trash2 className="h-3.5 w-3.5 mr-1" />
                            <span>{language === "en" ? "Disconnect" : "বিচ্ছিন্ন করুন"}</span>
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Active Login Sessions */}
        {!loading && !error && sessions.length > 0 && (
          <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {language === "en" ? "Active Login Sessions" : "সক্রিয় লগইন সেশনসমূহ"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {language === "en"
                    ? "Manage where your account is currently signed in."
                    : "আপনার অ্যাকাউন্ট কোন কোন ব্রাউজার বা ডিভাইসে লগইন রয়েছে তা নিয়ন্ত্রণ করুন।"}
                </p>
              </div>
              {sessions.some((s) => !s.is_current) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loggingOutOthers}
                  onClick={handleLogoutOthers}
                  className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                >
                  {loggingOutOthers ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <LogOut className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  <span>
                    {language === "en" ? "Sign out all other sessions" : "অন্যান্য সব সেশন লগআউট করুন"}
                  </span>
                </Button>
              )}
            </div>

            <div className="divide-y divide-slate-100 mt-2">
              {sessions.map((sess) => (
                <div key={sess.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {sess.device_name}
                      </span>
                      {sess.is_current && (
                        <Badge className="bg-emerald-50 text-[#075E59] border border-emerald-200 text-[10px]">
                          {language === "en" ? "Current Session" : "বর্তমান সেশন"}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {formatLastActive(sess.created_at)}
                      </span>
                      {sess.ip_address && <span>IP: {sess.ip_address}</span>}
                    </div>
                  </div>
                  {!sess.is_current && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={revokingSessId === sess.id}
                      onClick={() => handleRevokeSession(sess.id)}
                      className="text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 h-8 px-2.5 shrink-0"
                    >
                      {revokingSessId === sess.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <span>{language === "en" ? "Revoke" : "লগআউট"}</span>
                      )}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Support Help Card */}
        <div className="mt-12 rounded-2xl bg-slate-100 p-6 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <HelpCircle className="h-8 w-8 text-slate-500 flex-shrink-0" />
            <div>
              <h4 className="font-bold text-slate-900 text-sm">
                {language === "en" ? "Having trouble with device slots?" : "ডিভাইস স্লট সংক্রান্ত জটিলতা?"}
              </h4>
              <p className="text-xs text-slate-500">
                {language === "en"
                  ? "Call our customer helpline or start a live chat."
                  : "আমাদের কাস্টমার সাপোর্ট এজেন্টকে কল করুন অথবা হেল্পলাইনে যোগাযোগ করুন।"}
              </p>
            </div>
          </div>
          <a href="tel:01570263959">
            <Button variant="outline" size="sm" className="bg-white">
              {t("nav_support")}
            </Button>
          </a>
        </div>
      </div>
    </div>
  );
}
