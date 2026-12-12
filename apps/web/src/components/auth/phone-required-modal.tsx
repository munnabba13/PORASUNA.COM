"use client";

import React, { useState } from "react";
import { Phone, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";

interface PhoneRequiredModalProps {
  isOpen: boolean;
  userEmail?: string;
  authToken?: string;
  onCompleted: (updatedUser: any) => void;
}

export function PhoneRequiredModal({ isOpen, userEmail, authToken, onCompleted }: PhoneRequiredModalProps) {
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = phone.trim().replace(/\s+/g, "");
    if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(trimmed)) {
      setErrorMsg("সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।");
      return;
    }

    setSaving(true);
    try {
      const res: any = await apiClient.post(
        "/auth/me/phone",
        { phone: trimmed },
        authToken ? { token: authToken } : undefined
      );
      if (res?.success && res.data) {
        onCompleted(res.data);
      } else {
        setErrorMsg(res?.error?.message || "মোবাইল নম্বর আপডেট করা যায়নি।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "মোবাইল নম্বর আপডেট করতে সমস্যা হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-[#0b836c] dark:bg-emerald-900/40 dark:text-emerald-400">
            <Phone className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white">মোবাইল নম্বর যুক্ত করুন</h3>
            <p className="text-xs text-slate-500">
              {userEmail ? `${userEmail} — ` : ""}অ্যাকাউন্ট সম্পূর্ণ করতে আপনার সচল মোবাইল নম্বর দিন
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              মোবাইল নম্বর (বাংলাদেশ) *
            </label>
            <div className="relative">
              <Phone className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <Input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="pl-10"
                autoFocus
                required
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={saving || !phone.trim()}
            className="w-full bg-[#0b836c] hover:bg-[#075E59] text-white font-bold py-2.5 flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{saving ? "আপডেট হচ্ছে..." : "আপডেট করে প্রবেশ করুন"}</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
