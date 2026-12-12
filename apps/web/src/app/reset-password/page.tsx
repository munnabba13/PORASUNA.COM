"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  ArrowRight,
  Circle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import { clearAuthSession } from "@/lib/auth-storage";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

export default function ResetPasswordPage() {
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [checkedStorage, setCheckedStorage] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setResetToken(sessionStorage.getItem("porasuna_pw_reset_token"));
      setCheckedStorage(true);
    }
  }, []);

  const rules = [
    { label: "Minimum 8 characters", ok: newPassword.length >= 8 },
    { label: "At least one uppercase letter (A-Z)", ok: /[A-Z]/.test(newPassword) },
    { label: "At least one lowercase letter (a-z)", ok: /[a-z]/.test(newPassword) },
    { label: "At least one number (0-9)", ok: /\d/.test(newPassword) },
    { label: "At least one special character (!@#$...)", ok: /[^A-Za-z0-9]/.test(newPassword) },
  ];
  const allRulesPassed = rules.every((r) => r.ok);
  const passwordsMatch = Boolean(confirmPassword) && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!resetToken) {
      setErrorMsg("পাসওয়ার্ড রিসেট সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় ওটিপি ভেরিফাই করুন।");
      return;
    }
    if (!allRulesPassed) {
      setErrorMsg("অনুগ্রহ করে পাসওয়ার্ডের সবগুলো শর্ত পূরণ করুন।");
      return;
    }
    if (!passwordsMatch) {
      setErrorMsg("নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মেলেনি।");
      return;
    }

    setSubmitting(true);
    try {
      const res: any = await apiClient.post("/auth/reset-password", {
        reset_token: resetToken,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });

      if (res?.success) {
        if (typeof window !== "undefined") {
          sessionStorage.removeItem("porasuna_pw_reset_token");
          sessionStorage.removeItem("porasuna_pw_reset");
          // Clear any stale client tokens since server sessions were revoked
          clearAuthSession();
        }
        setResetSuccess(true);
      } else {
        setErrorMsg(res?.error?.message || "পাসওয়ার্ড পরিবর্তন করা সম্ভব হয়নি।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "পাসওয়ার্ড পরিবর্তন ব্যর্থ হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।");
    } finally {
      setSubmitting(false);
    }
  };

  if (resetSuccess) {
    return (
      <main className="w-full bg-[#F0FAF7]">
        <AuthSplitLayout mode="login">
          <div className="text-center space-y-4 py-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-[#F0FAF7] border border-[#D9F5EB] flex items-center justify-center text-[#07866F]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-2xl font-black text-[#101B2B]">
              Your password has been reset successfully!
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              আপনার নতুন পাসওয়ার্ড সফলভাবে সেট করা হয়েছে। নিরাপত্তার জন্য পূর্ববর্তী সকল সেশন লগআউট
              করা হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।
            </p>
            <Button
              asChild
              className="w-full h-11 rounded-xl bg-[#07866F] hover:bg-[#075E59] text-white font-bold text-sm shadow-md shadow-[#07866F]/25"
            >
              <Link href="/login" className="inline-flex items-center justify-center gap-2">
                <span>Go to Login</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </AuthSplitLayout>
      </main>
    );
  }

  if (checkedStorage && !resetToken) {
    return (
      <main className="w-full bg-[#F0FAF7]">
        <AuthSplitLayout mode="login">
          <div className="text-center space-y-4 py-4">
            <AlertCircle className="h-11 w-11 text-[#E11D48] mx-auto" />
            <h2 className="text-xl font-black text-[#101B2B]">Reset Session Expired or Used</h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              This password reset authorization is missing, expired, or has already been used.
              Please request a new verification code.
            </p>
            <Button
              asChild
              className="w-full h-11 rounded-xl bg-[#07866F] hover:bg-[#075E59] text-white font-bold text-sm"
            >
              <Link href="/forgot-password">Request New OTP</Link>
            </Button>
          </div>
        </AuthSplitLayout>
      </main>
    );
  }

  return (
    <main className="w-full bg-[#F0FAF7]">
      <AuthSplitLayout mode="login">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FAF7] border border-[#D9F5EB] px-3 py-1 text-[11px] font-bold text-[#075E59]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#07866F]" />
            <span>Create Strong Password</span>
          </div>
          <h2 className="text-2xl sm:text-[26px] font-black tracking-tight text-[#101B2B]">
            Set New Password
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            আপনার অ্যাকাউন্টের জন্য একটি শক্তিশালী নতুন পাসওয়ার্ড সেট করুন।
          </p>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-50 p-3.5 text-xs text-rose-700 border border-rose-200">
            <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-[#E11D48]" />
            <span className="font-semibold">{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="reset-new-password"
              className="block text-xs font-bold text-[#12141F] mb-1.5"
            >
              New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                id="reset-new-password"
                type={showNew ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="h-11 pl-10 pr-10 rounded-xl border-slate-200 bg-white text-[#12141F] focus-visible:border-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59]/15"
                required
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-label={showNew ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#075E59] p-1 cursor-pointer"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="block text-xs font-bold text-[#12141F] mb-1.5"
            >
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                id="reset-confirm-password"
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="h-11 pl-10 pr-10 rounded-xl border-slate-200 bg-white text-[#12141F] focus-visible:border-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59]/15"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#075E59] p-1 cursor-pointer"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {confirmPassword && (
              <p
                className={`mt-1.5 text-[11px] font-bold flex items-center gap-1 ${
                  passwordsMatch ? "text-[#07866F]" : "text-[#E11D48]"
                }`}
              >
                {passwordsMatch ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Passwords match</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>Passwords do not match</span>
                  </>
                )}
              </p>
            )}
          </div>

          {/* Live Password Policy Checklist */}
          <div className="rounded-xl bg-[#F0FAF7] border border-[#D9F5EB] p-3.5 space-y-1.5">
            <span className="text-[11px] font-bold text-[#075E59] block mb-1">
              Password Requirements:
            </span>
            {rules.map((r) => (
              <div
                key={r.label}
                className={`flex items-center gap-2 text-[11px] font-medium ${
                  r.ok ? "text-[#07866F]" : "text-slate-500"
                }`}
              >
                {r.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#07866F] shrink-0" />
                ) : (
                  <Circle className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                )}
                <span>{r.label}</span>
              </div>
            ))}
          </div>

          <Button
            type="submit"
            disabled={submitting || !allRulesPassed || !passwordsMatch}
            className="w-full h-11 rounded-xl bg-[#07866F] hover:bg-[#075E59] text-white font-bold text-sm shadow-md shadow-[#07866F]/25 transition-all cursor-pointer"
          >
            {submitting ? "Resetting Password..." : "Reset Password"}
          </Button>
        </form>
      </AuthSplitLayout>
    </main>
  );
}
