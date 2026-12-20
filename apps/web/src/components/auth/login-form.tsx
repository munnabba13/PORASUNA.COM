"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Lock, Phone, Mail, ShieldCheck, AlertCircle, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient, PorasunaApiError } from "@/lib/api-client";
import { usePostAuthFlow } from "@/lib/auth-context";
import { getSessionEndReason, isAdminOrStaffUser, SessionEndReason } from "@/lib/auth-storage";
import { getDeviceFingerprint, getDeviceName } from "@/lib/fingerprint";
import { DeviceSwapModal } from "./device-swap-modal";
import { OTPModal } from "./otp-modal";
import { SocialAuthButtons } from "./social-auth-buttons";
import { PhoneRequiredModal } from "./phone-required-modal";
import { AuthSplitLayout } from "./auth-split-layout";

export function LoginForm() {
  const postAuthRedirect = usePostAuthFlow();
  const [authType, setAuthType] = useState<"PASSWORD" | "OTP">("PASSWORD");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [totpRequired, setTotpRequired] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<SessionEndReason | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string>(
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""
  );
  const [turnstileRequired, setTurnstileRequired] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  // Device Swap Modal State
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapData, setSwapData] = useState<any>(null);

  // OTP Modal State
  const [otpEnabled, setOtpEnabled] = useState(true);
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpChallengeId, setOtpChallengeId] = useState("");
  const [devOtp, setDevOtp] = useState<string | undefined>();
  const [otpDeliveryChannel, setOtpDeliveryChannel] = useState<"sms" | "email" | undefined>();
  const [otpMaskedDestination, setOtpMaskedDestination] = useState<string | undefined>();
  const [otpDeliveryMessage, setOtpDeliveryMessage] = useState<string | undefined>();
  const [otpFallbackUsed, setOtpFallbackUsed] = useState(false);
  const [otpResendAvailableIn, setOtpResendAvailableIn] = useState<number | undefined>();

  // Post-Google Phone Required Modal
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [phoneModalUserEmail, setPhoneModalUserEmail] = useState<string | undefined>();
  const [pendingAuthData, setPendingAuthData] = useState<any>(null);
  const [searchSuffix, setSearchSuffix] = useState("");

  useEffect(() => {
    const search = window.location.search || "";
    setSearchSuffix(search);
    setSessionNotice(getSessionEndReason());
    const params = new URLSearchParams(search);
    const prefillId = params.get("identifier");
    if (prefillId) {
      setIdentifier((prev) => prev || prefillId);
    } else {
      const remembered = localStorage.getItem("porasuna_remember_id");
      if (remembered) {
        setIdentifier((prev) => prev || remembered);
        setRememberMe(true);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .get<{
        otp_enabled: boolean;
        turnstile_enabled?: boolean;
        turnstile_site_key?: string;
      }>("/auth/otp/status")
      .then((res) => {
        if (active && res?.success && res.data) {
          if (typeof res.data.otp_enabled === "boolean") {
            setOtpEnabled(res.data.otp_enabled);
            if (!res.data.otp_enabled) {
              setAuthType("PASSWORD");
            }
          }
          if (res.data.turnstile_site_key) {
            setTurnstileSiteKey(res.data.turnstile_site_key);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!turnstileRequired || !turnstileSiteKey || typeof window === "undefined") return;
    let cancelled = false;

    const renderWidget = () => {
      if (cancelled || !turnstileContainerRef.current) return;
      const ts = (window as any).turnstile;
      if (!ts) return;
      if (turnstileWidgetIdRef.current) {
        try {
          ts.reset(turnstileWidgetIdRef.current);
          return;
        } catch {}
      }
      turnstileWidgetIdRef.current = ts.render(turnstileContainerRef.current, {
        sitekey: turnstileSiteKey,
        callback: (token: string) => {
          if (!cancelled) setTurnstileToken(token);
        },
        "expired-callback": () => {
          if (!cancelled) setTurnstileToken(null);
        },
        "error-callback": () => {
          if (!cancelled) setTurnstileToken(null);
        },
      });
    };

    if ((window as any).turnstile) {
      renderWidget();
    } else {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src*="challenges.cloudflare.com/turnstile"]'
      );
      if (existing) {
        existing.addEventListener("load", renderWidget);
      } else {
        const script = document.createElement("script");
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        script.onload = renderWidget;
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [turnstileRequired, turnstileSiteKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const fingerprint = await getDeviceFingerprint();
      const deviceName = getDeviceName();

      if (authType === "PASSWORD") {
        const res = await apiClient.post("/auth/login", {
          identifier,
          password,
          remember_me: rememberMe,
          device_fingerprint: fingerprint,
          device_name: deviceName,
          ...(turnstileToken ? { turnstile_token: turnstileToken } : {}),
          ...(totpRequired && totpCode.trim() ? { totp_code: totpCode.trim() } : {}),
        });

        if (res.success) {
          setTurnstileRequired(false);
          setTotpRequired(false);
          setFailedAttempts(0);
          handleAuthSuccess(res.data);
        }
      } else {
        // OTP Login: Email OTP priority when an email is entered
        const trimmed = identifier.trim();
        const isEmail = trimmed.includes("@");
        const otpReq: any = await apiClient.post("/auth/otp/request", {
          ...(isEmail ? { email: trimmed.toLowerCase() } : { phone: trimmed }),
          purpose: "LOGIN",
        });

        if (otpReq.success) {
          setOtpChallengeId(otpReq.data.challenge_id);
          setDevOtp(otpReq.data._dev_otp);
          setOtpDeliveryChannel(otpReq.data.delivery_channel);
          setOtpMaskedDestination(otpReq.data.masked_destination);
          setOtpDeliveryMessage(otpReq.data.message);
          setOtpFallbackUsed(Boolean(otpReq.data.fallback_used));
          setOtpResendAvailableIn(otpReq.data.resend_available_in);
          setOtpModalOpen(true);
        }
      }
    } catch (err: any) {
      if ((err instanceof PorasunaApiError && (err.code === "DEVICE_LIMIT_EXCEEDED" || err.status === 409)) || err?.status === 409) {
        // Smart Device Lock Triggered (409 Conflict)
        const d = err.details || err;
        setSwapData({
          pending_login_token: d.pending_login_token,
          active_devices: d.active_devices || [],
          max_devices: d.max_devices || 2,
          monthly_swaps_used: d.monthly_swaps_used || 0,
          monthly_swaps_max: d.monthly_swaps_max || 2,
        });
        setSwapModalOpen(true);
      } else {
        setTurnstileToken(null);
        if (turnstileWidgetIdRef.current && typeof window !== "undefined" && (window as any).turnstile) {
          try {
            (window as any).turnstile.reset(turnstileWidgetIdRef.current);
          } catch {}
        }
        const errCode = err instanceof PorasunaApiError ? err.code : err?.code;
        if (errCode === "TOTP_REQUIRED") {
          setTotpRequired(true);
          setErrorMsg(err.message || "২-ফ্যাক্টর Authenticator অ্যাপ থেকে ৬ সংখ্যার কোড দিন।");
          return;
        }
        if (errCode === "CAPTCHA_REQUIRED" || err?.status === 428) {
          setTurnstileRequired(true);
        }
        setFailedAttempts((prev) => {
          const next = prev + 1;
          if (next >= 3 && turnstileSiteKey) {
            setTurnstileRequired(true);
          }
          return next;
        });
        setErrorMsg(err.message || "লগইন ব্যর্থ হয়েছে। তথ্য যাচাই করুন।");
      }
    } finally {
      setLoading(false);
    }
  };

  const commitAuthAndRedirect = async (data: any, overrideUser?: any) => {
    if (typeof window !== "undefined") {
      if (rememberMe && identifier.trim()) {
        localStorage.setItem("porasuna_remember_id", identifier.trim());
      } else {
        localStorage.removeItem("porasuna_remember_id");
      }
    }
    await postAuthRedirect(data, { overrideUser, rememberMe });
  };

  const handleAuthSuccess = async (data: any) => {
    if (data?.user && !data.user.phone && !isAdminOrStaffUser(data.user)) {
      setPendingAuthData(data);
      setPhoneModalUserEmail(data.user.email);
      setPhoneModalOpen(true);
      return;
    }
    await commitAuthAndRedirect(data);
  };

  const handleOtpSuccess = async (data: any) => {
    setOtpModalOpen(false);
    // Complete OTP Login
    setLoading(true);
    try {
      const fingerprint = await getDeviceFingerprint();
      const deviceName = getDeviceName();
      const trimmed = identifier.trim();
      const res = await apiClient.post("/auth/login", {
        identifier: trimmed.includes("@") ? trimmed.toLowerCase() : trimmed,
        auth_type: "OTP",
        remember_me: rememberMe,
        otp_challenge_id: otpChallengeId,
        otp_code: data.login_grant_token || data.code || "verified",
        device_fingerprint: fingerprint,
        device_name: deviceName,
      });
      if (res.success) {
        handleAuthSuccess(res.data);
      }
    } catch (err: any) {
      if ((err instanceof PorasunaApiError && (err.code === "DEVICE_LIMIT_EXCEEDED" || err.status === 409)) || err?.status === 409) {
        const d = err.details || err;
        setSwapData({
          pending_login_token: d.pending_login_token,
          active_devices: d.active_devices || [],
          max_devices: d.max_devices || 2,
          monthly_swaps_used: d.monthly_swaps_used || 0,
          monthly_swaps_max: d.monthly_swaps_max || 2,
        });
        setSwapModalOpen(true);
      } else {
        setErrorMsg(err.message || "ওটিপি লগইন সম্পন্ন করা সম্ভব হয়নি।");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout mode="login">
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FAF7] border border-[#D9F5EB] px-3 py-1 text-[11px] font-bold text-[#075E59]">
          <span>শিক্ষার্থী ও অভিভাবক পোর্টাল</span>
        </div>
        <h2 className="text-2xl sm:text-[26px] font-black tracking-tight text-[#101B2B]">
          স্বাগতম পড়াশুনা.com-এ
        </h2>
        <p className="text-xs sm:text-sm text-slate-500">
          আপনার অ্যাকাউন্টে সাইন ইন করে পড়াশোনা শুরু করুন
        </p>
      </div>

      {/* Auth Mode Toggle */}
      {otpEnabled ? (
        <div className="mt-5 flex rounded-xl bg-[#F0FAF7] border border-[#D9F5EB] p-1">
          <button
            type="button"
            onClick={() => { setAuthType("PASSWORD"); setErrorMsg(null); }}
            className={`w-1/2 rounded-lg py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              authType === "PASSWORD"
                ? "bg-[#07866F] text-white shadow-sm"
                : "text-[#075E59] hover:bg-[#D9F5EB]/50"
            }`}
          >
            পাসওয়ার্ড দিয়ে
          </button>
          <button
            type="button"
            onClick={() => { setAuthType("OTP"); setErrorMsg(null); }}
            className={`w-1/2 rounded-lg py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              authType === "OTP"
                ? "bg-[#07866F] text-white shadow-sm"
                : "text-[#075E59] hover:bg-[#D9F5EB]/50"
            }`}
          >
            ওটিপি কোড দিয়ে
          </button>
        </div>
      ) : (
        <div className="mt-4 rounded-xl bg-[#F0FAF7] border border-[#D9F5EB] px-3.5 py-2 text-center text-[11px] font-semibold text-[#075E59]">
          পাসওয়ার্ড অথবা Facebook/Google দিয়ে লগইন করুন (ওটিপি লগইন সাময়িকভাবে বন্ধ)
        </div>
      )}

      {sessionNotice && !errorMsg && (
        <div
          className={`mt-4 flex items-start gap-2.5 rounded-xl p-3.5 text-xs border ${
            sessionNotice === "device_revoked"
              ? "bg-amber-50 text-amber-900 border-amber-200"
              : "bg-slate-50 text-slate-700 border-slate-200"
          }`}
        >
          <AlertCircle
            className={`h-4 w-4 flex-shrink-0 mt-0.5 ${
              sessionNotice === "device_revoked" ? "text-amber-600" : "text-slate-500"
            }`}
          />
          <div className="flex-1 leading-relaxed">
            {sessionNotice === "device_revoked" ? (
              <>
                <span className="font-bold block">এই ডিভাইস থেকে লগআউট হয়েছে</span>
                <span>
                  একটি অ্যাকাউন্টে সর্বোচ্চ ২টি ডিভাইসে একসাথে লগইন রাখা যায়। অন্য একটি ডিভাইসে লগইন করায় এই ডিভাইসের সেশন বন্ধ হয়েছে। আবার পড়তে চাইলে পুনরায় লগইন করুন।
                </span>
              </>
            ) : (
              <span>
                নিরাপত্তার জন্য আপনার আগের লগইন সেশন শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।
              </span>
            )}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-50 p-3.5 text-xs text-rose-700 border border-rose-200">
          <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-[#E11D48]" />
          <div className="flex-1">
            <span className="font-semibold block">{errorMsg}</span>
            {failedAttempts >= 3 && failedAttempts < 5 && (
              <span className="block mt-1 text-[11px] text-amber-700">
                নিরাপত্তা সুরক্ষায় রোবট যাচাই সক্রিয় রয়েছে। ৫ বার ভুল হলে সাময়িক স্থগিত করা হবে।
              </span>
            )}
          </div>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label
            htmlFor="login-identifier"
            className="block text-xs font-bold text-[#12141F] mb-1.5"
          >
            মোবাইল নম্বর অথবা ইমেইল
          </label>
          <div className="relative">
            {identifier.includes("@") ? (
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#07866F]" />
            ) : (
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            )}
            <Input
              id="login-identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@gmail.com বা 01XXXXXXXXX"
              className="h-11 pl-10 rounded-xl border-slate-200 bg-white text-[#12141F] placeholder:text-slate-400 focus-visible:border-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59]/15 transition-colors"
              required
            />
          </div>
          {authType === "OTP" && (
            <p className="mt-1.5 text-[11px] font-medium text-[#075E59]">
              ইমেইল ওটিপি অগ্রাধিকার — ইমেইল দিলে সরাসরি আপনার ইমেইলে ওটিপি পাঠানো হবে।
            </p>
          )}
        </div>

        {authType === "PASSWORD" && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="login-password"
                className="text-xs font-bold text-[#12141F]"
              >
                পাসওয়ার্ড
              </label>
              <Link
                href="/forgot-password"
                className="text-[11px] font-bold text-[#075E59] hover:text-[#07866F] hover:underline transition-colors"
              >
                পাসওয়ার্ড ভুলে গেছেন?
              </Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-11 pl-10 pr-10 rounded-xl border-slate-200 bg-white text-[#12141F] placeholder:text-slate-400 focus-visible:border-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59]/15 transition-colors"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#075E59] p-1 transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#07866F] focus:ring-[#075E59]"
                />
                <span>মনে রাখুন (Remember me)</span>
              </label>
            </div>
          </div>
        )}

        {/* Turnstile / Brute-Force Protection Widget */}
        {(turnstileRequired || failedAttempts >= 3) && (
          <div className="space-y-2">
            {turnstileSiteKey ? (
              <div className="rounded-xl border border-[#D9F5EB] bg-[#F0FAF7] p-3 text-center">
                <div ref={turnstileContainerRef} className="inline-block" />
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800 border border-amber-200">
                <ShieldCheck className="h-4 w-4 flex-shrink-0 text-amber-600" />
                <span>অতিরিক্ত ভুল প্রচেষ্টায় নিরাপত্তা ব্লক সক্রিয় রয়েছে।</span>
              </div>
            )}
          </div>
        )}

        {authType === "PASSWORD" && totpRequired && (
          <div>
            <label
              htmlFor="login-totp"
              className="block text-xs font-bold text-[#12141F] mb-1.5"
            >
              Authenticator 2FA কোড (৬ সংখ্যা)
            </label>
            <Input
              id="login-totp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="123456"
              className="h-11 rounded-xl border-[#07866F] bg-white text-[#12141F] tracking-widest text-center font-mono font-bold"
              autoFocus
              required
            />
          </div>
        )}

        <Button
          type="submit"
          disabled={
            loading ||
            !identifier ||
            (authType === "PASSWORD" && !password) ||
            (authType === "PASSWORD" && turnstileRequired && Boolean(turnstileSiteKey) && !turnstileToken)
          }
          className="w-full h-11 rounded-xl bg-[#07866F] hover:bg-[#075E59] text-white font-bold text-sm shadow-md shadow-[#07866F]/25 transition-all cursor-pointer"
        >
          {loading ? "যাচাই হচ্ছে..." : authType === "PASSWORD" ? "লগইন করুন" : "ওটিপি পাঠান"}
        </Button>
      </form>

      <div className="mt-4">
        <SocialAuthButtons
          mode="login"
          onSuccess={handleAuthSuccess}
          onDeviceSwapRequired={(d) => {
            setSwapData(d);
            setSwapModalOpen(true);
          }}
          onError={(msg) => setErrorMsg(msg || null)}
        />
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600 space-y-1.5">
        <div>
          অ্যাকাউন্ট নেই?{" "}
          <Link
            href={`/register${searchSuffix}`}
            className="font-bold text-[#075E59] hover:text-[#07866F] hover:underline transition-colors"
          >
            নতুন রেজিস্ট্রেশন করুন
          </Link>
        </div>
        <div className="text-[11px] text-slate-500">
          <Link
            href="/register?type=TEACHER"
            className="font-semibold text-[#07866F] hover:underline"
          >
            শিক্ষক হিসেবে নিবন্ধন
          </Link>
          <span className="mx-1.5 text-slate-300">•</span>
          <Link
            href="/register?type=AUTHOR"
            className="font-semibold text-[#07866F] hover:underline"
          >
            লেখক হিসেবে নিবন্ধন
          </Link>
        </div>
      </div>

      {/* Device Swap Modal */}
      {swapData && (
        <DeviceSwapModal
          isOpen={swapModalOpen}
          pendingToken={swapData.pending_login_token}
          activeDevices={swapData.active_devices || []}
          maxDevices={swapData.max_devices || 2}
          monthlySwapsUsed={swapData.monthly_swaps_used || 0}
          monthlySwapsMax={swapData.monthly_swaps_max || 2}
          onSuccess={handleAuthSuccess}
          onCancel={() => setSwapModalOpen(false)}
        />
      )}

      {/* OTP Verification Modal */}
      <OTPModal
        isOpen={otpModalOpen}
        email={identifier.includes("@") ? identifier.trim().toLowerCase() : undefined}
        phone={!identifier.includes("@") ? identifier.trim() : undefined}
        deliveryChannel={otpDeliveryChannel}
        maskedDestination={otpMaskedDestination}
        deliveryMessage={otpDeliveryMessage}
        fallbackUsed={otpFallbackUsed}
        resendAvailableIn={otpResendAvailableIn}
        challengeId={otpChallengeId}
        purpose="LOGIN"
        devOtp={devOtp}
        onSuccess={handleOtpSuccess}
        onCancel={() => setOtpModalOpen(false)}
      />

      {/* Mobile Phone Required Modal (after Google login if phone is missing) */}
      <PhoneRequiredModal
        isOpen={phoneModalOpen}
        userEmail={phoneModalUserEmail}
        authToken={pendingAuthData?.access_token}
        onCompleted={async (updatedUser) => {
          setPhoneModalOpen(false);
          if (pendingAuthData) {
            await commitAuthAndRedirect(pendingAuthData, updatedUser);
            setPendingAuthData(null);
          }
        }}
      />
    </AuthSplitLayout>
  );
}
