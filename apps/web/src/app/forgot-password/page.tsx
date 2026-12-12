"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, AlertCircle, ArrowLeft, Send, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const rawInput = email.trim();
    const isEmail = rawInput.includes("@");
    const isBdPhone = /^(?:\+?88)?01[3-9]\d{8}$/.test(rawInput.replace(/\s+/g, ""));
    if (!isEmail && !isBdPhone) {
      setErrorMsg("অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা বা মোবাইল নম্বর (01XXXXXXXXX) প্রদান করুন।");
      return;
    }
    const normalizedTarget = isEmail ? rawInput.toLowerCase() : rawInput.replace(/\s+/g, "");

    setLoading(true);
    try {
      const res: any = await apiClient.post("/auth/forgot-password", {
        ...(isEmail ? { email: normalizedTarget } : { identifier: normalizedTarget }),
      });

      if (res?.success) {
        if (typeof window !== "undefined") {
          sessionStorage.setItem(
            "porasuna_pw_reset",
            JSON.stringify({
              email: isEmail ? normalizedTarget : "",
              identifier: normalizedTarget,
              expiresAt: Date.now() + (res.data?.expires_in_seconds || 300) * 1000,
              cooldownUntil: Date.now() + (res.data?.cooldown_seconds || 60) * 1000,
              notice:
                res.data?.message ||
                "If an account exists with these details, a password reset verification code has been sent.",
            })
          );
          sessionStorage.removeItem("porasuna_pw_reset_token");
        }
        const qParam = isEmail
          ? `email=${encodeURIComponent(normalizedTarget)}`
          : `identifier=${encodeURIComponent(normalizedTarget)}`;
        router.push(`/verify-reset-otp?${qParam}`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ওটিপি পাঠানো সম্ভব হয়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="w-full bg-[#F0FAF7]">
      <AuthSplitLayout mode="login">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FAF7] border border-[#D9F5EB] px-3 py-1 text-[11px] font-bold text-[#075E59]">
            <KeyRound className="h-3.5 w-3.5 text-[#07866F]" />
            <span>Password Recovery</span>
          </div>
          <h2 className="text-2xl sm:text-[26px] font-black tracking-tight text-[#101B2B]">
            Forgot Your Password?
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Don&apos;t worry! Enter your registered email address, and we&apos;ll send you a
            verification code to reset your password.
          </p>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-50 p-3.5 text-xs text-rose-700 border border-rose-200">
            <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-[#E11D48]" />
            <span className="font-semibold">{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="forgot-email"
              className="block text-xs font-bold text-[#12141F] mb-1.5"
            >
              Registered Email or Mobile Number
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#07866F]" />
              <Input
                id="forgot-email"
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com বা 01XXXXXXXXX"
                className="h-11 pl-10 rounded-xl border-slate-200 bg-white text-[#12141F] placeholder:text-slate-400 focus-visible:border-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59]/15 transition-colors"
                autoFocus
                required
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading || !email.trim()}
            className="w-full h-11 rounded-xl bg-[#07866F] hover:bg-[#075E59] text-white font-bold text-sm shadow-md shadow-[#07866F]/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span>{loading ? "Sending OTP..." : "Send OTP"}</span>
          </Button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-100 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#075E59] hover:text-[#07866F] hover:underline transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Login</span>
          </Link>
        </div>
      </AuthSplitLayout>
    </main>
  );
}
