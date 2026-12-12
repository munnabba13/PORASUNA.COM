"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, MailCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

function formatMMSS(totalSec: number): string {
  const s = Math.max(0, totalSec);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function maskDestination(raw: string): string {
  const clean = raw.trim();
  if (!clean) return "";
  if (clean.includes("@")) {
    const [local, domain] = clean.split("@");
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain || ""}`;
  }
  if (clean.length >= 7) {
    return `${clean.slice(0, 4)}***${clean.slice(-2)}`;
  }
  return clean;
}

function VerifyResetOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryEmail = (searchParams.get("email") || "").trim().toLowerCase();
  const queryIdent = (searchParams.get("identifier") || queryEmail).trim();

  const [email, setEmail] = useState(queryIdent);
  const [notice, setNotice] = useState(
    "If an account exists with this email address, a password reset verification code has been sent."
  );
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [expirySeconds, setExpirySeconds] = useState(300);
  const [cooldownSeconds, setCooldownSeconds] = useState(60);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resendSuccessMsg, setResendSuccessMsg] = useState<string | null>(null);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (queryIdent) {
      setEmail(queryIdent);
    }
    if (typeof window === "undefined") return;
    try {
      const saved = sessionStorage.getItem("porasuna_pw_reset");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!queryIdent && (parsed.identifier || parsed.email)) {
          setEmail(parsed.identifier || parsed.email);
        }
        if (parsed.notice) setNotice(parsed.notice);
        if (parsed.expiresAt) {
          setExpirySeconds(Math.max(0, Math.ceil((parsed.expiresAt - Date.now()) / 1000)));
        }
        if (parsed.cooldownUntil) {
          setCooldownSeconds(Math.max(0, Math.ceil((parsed.cooldownUntil - Date.now()) / 1000)));
        }
      }
    } catch {}
  }, [queryIdent]);

  useEffect(() => {
    const timer = setInterval(() => {
      setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleDigitChange = (idx: number, val: string) => {
    const clean = val.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[idx] = "";
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      for (let i = 0; i < 6; i++) next[i] = pasted[i] || "";
      setDigits(next);
      const focusIdx = Math.min(pasted.length, 5);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (digits[idx]) {
        const next = [...digits];
        next[idx] = "";
        setDigits(next);
      } else if (idx > 0) {
        inputRefs.current[idx - 1]?.focus();
        const next = [...digits];
        next[idx - 1] = "";
        setDigits(next);
      }
    } else if (e.key === "ArrowLeft" && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setDigits(next);
    inputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const otpCode = digits.join("");

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setResendSuccessMsg(null);

    if (!email) {
      router.replace("/forgot-password");
      return;
    }
    if (otpCode.length !== 6) {
      setErrorMsg("অনুগ্রহ করে ৬ ডিজিটের সম্পূর্ণ ওটিপি কোড প্রবেশ করান।");
      return;
    }

    setVerifying(true);
    try {
      const res: any = await apiClient.post("/auth/verify-reset-otp", {
        ...(email.includes("@") ? { email } : { identifier: email }),
        otp_code: otpCode,
      });

      if (res?.success && res.data?.reset_token) {
        if (typeof window !== "undefined") {
          sessionStorage.setItem("porasuna_pw_reset_token", res.data.reset_token);
        }
        router.push("/reset-password");
      } else {
        setErrorMsg(res?.error?.message || "ওটিপি ভেরিফিকেশন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "প্রদত্ত ওটিপি কোডটি সঠিক নয় বা মেয়াদোত্তীর্ণ।");
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!email || cooldownSeconds > 0 || resending) return;
    setErrorMsg(null);
    setResendSuccessMsg(null);
    setResending(true);

    try {
      const res: any = await apiClient.post("/auth/resend-reset-otp", {
        ...(email.includes("@") ? { email } : { identifier: email }),
      });
      if (res?.success) {
        const expSec = res.data?.expires_in_seconds || 300;
        const cdSec = res.data?.cooldown_seconds || 60;
        setExpirySeconds(expSec);
        setCooldownSeconds(cdSec);
        setDigits(["", "", "", "", "", ""]);
        inputRefs.current[0]?.focus();
        setResendSuccessMsg("নতুন ৬-ডিজিটের ভেরিফিকেশন কোড পাঠানো হয়েছে। পূর্ববর্তী কোড বাতিল হয়েছে।");
        if (typeof window !== "undefined") {
          sessionStorage.setItem(
            "porasuna_pw_reset",
            JSON.stringify({
              email: email.includes("@") ? email : "",
              identifier: email,
              expiresAt: Date.now() + expSec * 1000,
              cooldownUntil: Date.now() + cdSec * 1000,
              notice: res.data?.message || notice,
            })
          );
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "নতুন ওটিপি পাঠানো সম্ভব হয়নি। কিছুক্ষণ পর চেষ্টা করুন।");
    } finally {
      setResending(false);
    }
  };

  if (!email) {
    return (
      <AuthSplitLayout mode="login">
        <div className="text-center space-y-4 py-4">
          <AlertCircle className="h-10 w-10 text-amber-500 mx-auto" />
          <h2 className="text-xl font-black text-[#101B2B]">Email Address Missing</h2>
          <p className="text-xs text-slate-500">
            Please enter your registered email address first to receive a verification code.
          </p>
          <Button asChild className="bg-[#07866F] hover:bg-[#075E59] text-white rounded-xl">
            <Link href="/forgot-password">Go to Forgot Password</Link>
          </Button>
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout mode="login">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FAF7] border border-[#D9F5EB] px-3 py-1 text-[11px] font-bold text-[#075E59]">
          <MailCheck className="h-3.5 w-3.5 text-[#07866F]" />
          <span>Email Verification</span>
        </div>
        <h2 className="text-2xl sm:text-[26px] font-black tracking-tight text-[#101B2B]">
          {email.includes("@") ? "Verify Your Email" : "Verify Account"}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
          {notice}{" "}
          <span className="font-bold text-[#075E59] break-all">({maskDestination(email)})</span>
        </p>
      </div>

      {resendSuccessMsg && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#F0FAF7] p-3.5 text-xs text-[#075E59] border border-[#D9F5EB]">
          <CheckCircle2 className="h-4 w-4 flex-shrink-0 mt-0.5 text-[#07866F]" />
          <span className="font-semibold">{resendSuccessMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-50 p-3.5 text-xs text-rose-700 border border-rose-200">
          <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-[#E11D48]" />
          <span className="font-semibold">{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleVerify} className="mt-6 space-y-5">
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <label className="text-xs font-bold text-[#12141F]">
              Enter 6-Digit OTP Code
            </label>
            <span
              className={`inline-flex items-center gap-1 text-xs font-mono font-bold ${
                expirySeconds <= 60 ? "text-[#E11D48]" : "text-[#075E59]"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{expirySeconds > 0 ? formatMMSS(expirySeconds) : "Expired"}</span>
            </span>
          </div>

          <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
            {digits.map((d, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? "one-time-code" : "off"}
                maxLength={6}
                value={d}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                aria-label={`OTP digit ${idx + 1}`}
                autoFocus={idx === 0}
                className="h-12 sm:h-13 w-full rounded-xl border border-slate-200 bg-white text-center text-lg font-extrabold font-mono text-[#101B2B] shadow-2xs focus:border-[#075E59] focus:outline-none focus:ring-2 focus:ring-[#075E59]/20 transition-all"
              />
            ))}
          </div>
        </div>

        <Button
          type="submit"
          disabled={verifying || otpCode.length !== 6 || expirySeconds === 0}
          className="w-full h-11 rounded-xl bg-[#07866F] hover:bg-[#075E59] text-white font-bold text-sm shadow-md shadow-[#07866F]/25 transition-all cursor-pointer"
        >
          {verifying ? "Verifying..." : "Verify OTP"}
        </Button>
      </form>

      <div className="mt-5 flex items-center justify-between text-xs pt-4 border-t border-slate-100">
        <Link
          href="/forgot-password"
          className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-[#075E59] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Change Email</span>
        </Link>

        <button
          type="button"
          onClick={handleResend}
          disabled={cooldownSeconds > 0 || resending}
          className="inline-flex items-center gap-1.5 font-bold text-[#075E59] hover:text-[#07866F] disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
          <span>
            {cooldownSeconds > 0 ? `Resend OTP (${cooldownSeconds}s)` : "Resend OTP"}
          </span>
        </button>
      </div>
    </AuthSplitLayout>
  );
}

export default function VerifyResetOtpPage() {
  return (
    <main className="w-full bg-[#F0FAF7]">
      <Suspense fallback={<div className="min-h-screen bg-[#F0FAF7]" />}>
        <VerifyResetOtpContent />
      </Suspense>
    </main>
  );
}
