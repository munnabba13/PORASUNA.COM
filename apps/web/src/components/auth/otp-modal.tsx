"use client";

import React, { useState, useEffect } from "react";
import { KeyRound, Clock, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import { BrandLogo } from "@/components/brand/BrandLogo";

interface OTPModalProps {
  isOpen: boolean;
  phone?: string;
  email?: string;
  channel?: string;
  deliveryChannel?: "sms" | "email";
  maskedDestination?: string;
  deliveryMessage?: string;
  fallbackUsed?: boolean;
  resendAvailableIn?: number;
  forceChannel?: "EMAIL" | "SMS";
  challengeId: string;
  purpose: string;
  onSuccess: (data: any) => void;
  onCancel: () => void;
  devOtp?: string;
}

export function OTPModal({
  isOpen,
  phone,
  email,
  channel,
  deliveryChannel,
  maskedDestination,
  deliveryMessage,
  fallbackUsed,
  resendAvailableIn,
  forceChannel,
  challengeId: initialChallengeId,
  purpose,
  onSuccess,
  onCancel,
  devOtp,
}: OTPModalProps) {
  const resolveChannel = (dc?: string, ch?: string, em?: string): "sms" | "email" => {
    const normalized = (dc || ch || "").toLowerCase().trim();
    if (normalized === "email") return "email";
    if (normalized === "sms") return "sms";
    return em ? "email" : "sms";
  };

  const [challengeId, setChallengeId] = useState(initialChallengeId);
  const [otpCode, setOtpCode] = useState("");
  const [cooldown, setCooldown] = useState(resendAvailableIn ?? 60);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeChannel, setActiveChannel] = useState<"sms" | "email">(
    resolveChannel(deliveryChannel, channel, email)
  );
  const [activeDestination, setActiveDestination] = useState<string>(
    maskedDestination || (resolveChannel(deliveryChannel, channel, email) === "email" ? email : phone) || "আপনার ঠিকানা"
  );
  const [activeMessage, setActiveMessage] = useState<string | undefined>(deliveryMessage);
  const [activeFallback, setActiveFallback] = useState<boolean>(Boolean(fallbackUsed));
  const [activeDevOtp, setActiveDevOtp] = useState<string | undefined>(devOtp);

  useEffect(() => {
    const nextChannel = resolveChannel(deliveryChannel, channel, email);
    setChallengeId(initialChallengeId);
    setOtpCode("");
    setCooldown(resendAvailableIn ?? 60);
    setErrorMsg(null);
    setActiveChannel(nextChannel);
    setActiveDestination(
      maskedDestination || (nextChannel === "email" ? email : phone) || "আপনার ঠিকানা"
    );
    setActiveMessage(deliveryMessage);
    setActiveFallback(Boolean(fallbackUsed));
    setActiveDevOtp(devOtp);
  }, [
    initialChallengeId,
    isOpen,
    deliveryChannel,
    channel,
    maskedDestination,
    deliveryMessage,
    fallbackUsed,
    resendAvailableIn,
    devOtp,
    email,
    phone,
  ]);

  useEffect(() => {
    if (!isOpen || cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, cooldown]);

  if (!isOpen) return null;

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.length !== 6) {
      setErrorMsg("৬ ডিজিটের সম্পূর্ণ ওটিপি কোড প্রবেশ করান।");
      return;
    }
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await apiClient.post("/auth/otp/verify", {
        challenge_id: challengeId,
        otp_code: otpCode,
        purpose,
      });
      if (res.success) {
        onSuccess(res.data);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "ওটিপি ভেরিফিকেশন ব্যর্থ হয়েছে।");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const payload: Record<string, any> = {
        phone,
        email,
        purpose,
      };
      if (forceChannel) {
        payload.force_channel = forceChannel;
      }
      const res: any = await apiClient.post("/auth/otp/request", payload);
      if (res.success) {
        const d = res.data || {};
        setChallengeId(d.challenge_id);
        setCooldown(d.resend_available_in ?? 60);
        setOtpCode("");
        const nextChannel = resolveChannel(d.delivery_channel, d.channel, email);
        setActiveChannel(nextChannel);
        if (d.masked_destination) {
          setActiveDestination(d.masked_destination);
        }
        if (d.message) {
          setActiveMessage(d.message);
        }
        setActiveFallback(Boolean(d.fallback_used));
        setActiveDevOtp(d._dev_otp);
      }
    } catch (err: any) {
      if (err?.details?.retry_after_seconds) {
        setCooldown(Number(err.details.retry_after_seconds));
      }
      setErrorMsg(err.message || "নতুন ওটিপি পাঠানো যায়নি।");
    } finally {
      setLoading(false);
    }
  };

  const defaultSubtitle =
    activeChannel === "email"
      ? activeFallback
        ? "মোবাইল SMS ওটিপি বর্তমানে বন্ধ রয়েছে। আপনার নিবন্ধিত ইমেইলে ৬-ডিজিটের ভেরিফিকেশন কোড পাঠানো হয়েছে।"
        : "আপনার ইমেইলে প্রেরিত ৬-ডিজিটের ওটিপি কোড দিন"
      : "আপনার মোবাইল নম্বরে প্রেরিত ৬-ডিজিটের ওটিপি কোড দিন";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {/* Branded Porasuna Header */}
        <div className="flex items-center justify-between bg-gradient-to-r from-[#101B2B] via-[#075E59] to-[#0B836C] px-6 py-4 text-white">
          <BrandLogo variant="primary" surface="dark" size="sm" showTaglineOnMobile />
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-emerald-100 border border-white/20">
            <KeyRound className="h-4 w-4" />
          </div>
        </div>

        <div className="p-6">
          <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <h3 className="font-bold text-slate-900 dark:text-white">ওটিপি ভেরিফিকেশন (OTP Verification)</h3>
            <p className="mt-1 text-xs text-slate-500">
              {activeMessage || defaultSubtitle}
            </p>
          </div>

          <form onSubmit={handleVerify} className="mt-5 space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-800/50">
            <span className="text-xs text-slate-500">
              {activeChannel === "email" ? "প্রেরিত ইমেইল: " : "প্রেরিত নম্বর: "}
            </span>
            <span className="font-mono text-sm font-semibold text-slate-800 dark:text-slate-200">
              {activeDestination}
            </span>
            {activeFallback && activeChannel === "email" && (
              <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                মোবাইল SMS ওটিপি বন্ধ থাকায় নিবন্ধিত ইমেইলে কোড পাঠানো হয়েছে
              </p>
            )}
          </div>

          {activeDevOtp && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2 text-center text-xs text-emerald-800 dark:border-emerald-900/30 dark:bg-emerald-950/20 dark:text-emerald-300">
              [টেস্ট মোড ওটিপি]: <span className="font-mono font-bold tracking-widest">{activeDevOtp}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              ৬ ডিজিটের সিকিউরিটি কোড
            </label>
            <Input
              type="text"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
              placeholder="1 2 3 4 5 6"
              className="text-center font-mono text-2xl tracking-[0.5em] font-bold"
              autoFocus
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
            <div className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              <span>{cooldown > 0 ? `${cooldown}s অপেক্ষা করুন` : "কোড পাননি?"}</span>
            </div>
            <button
              type="button"
              disabled={cooldown > 0 || loading}
              onClick={handleResend}
              className={`font-semibold transition ${
                cooldown > 0 ? "text-slate-400 cursor-not-allowed" : "text-blue-600 hover:underline dark:text-blue-400"
              }`}
            >
              পুনরায় কোড পাঠান
            </button>
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={loading}
              className="w-1/3"
            >
              বাতিল
            </Button>
            <Button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              className="w-2/3 bg-blue-600 hover:bg-blue-700 text-white font-semibold"
            >
              {loading ? "যাচাই হচ্ছে..." : "যাচাই করুন"}
            </Button>
          </div>
          </form>
        </div>
      </div>
    </div>
  );
}
