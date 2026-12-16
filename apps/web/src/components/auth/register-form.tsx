"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { User, Phone, Mail, Lock, AlertCircle, ArrowRight, Eye, EyeOff, CheckCircle2, Circle, GraduationCap, PenTool, Building2, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient, PorasunaApiError } from "@/lib/api-client";
import { useAuth, usePostAuthFlow } from "@/lib/auth-context";
import { isAdminOrStaffUser } from "@/lib/auth-storage";
import { buildAuthRouteWithParams } from "@/lib/redirect-utils";
import { getDeviceFingerprint, getDeviceName } from "@/lib/fingerprint";
import { OTPModal } from "./otp-modal";
import { DeviceSwapModal } from "./device-swap-modal";
import { SocialAuthButtons } from "./social-auth-buttons";
import { PhoneRequiredModal } from "./phone-required-modal";
import { AuthSplitLayout, RegisterAccountRole } from "./auth-split-layout";

export function RegisterForm() {
  const router = useRouter();
  const { commitAuthSession } = useAuth();
  const postAuthRedirect = usePostAuthFlow();
  const [accountRole, setAccountRole] = useState<RegisterAccountRole>("STUDENT");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [curriculum, setCurriculum] = useState("BANGLA_MEDIUM");
  const [gradeLevel, setGradeLevel] = useState("HSC");
  const [organizationOrPenName, setOrganizationOrPenName] = useState("");
  const [expertiseOrGenre, setExpertiseOrGenre] = useState("");
  const [bioOrProposal, setBioOrProposal] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [existingAccountPrompt, setExistingAccountPrompt] = useState<{
    message: string;
    loginHref: string;
  } | null>(null);
  const [pendingRegAuth, setPendingRegAuth] = useState<any>(null);

  // OTP Modal State
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpChallengeId, setOtpChallengeId] = useState("");
  const [devOtp, setDevOtp] = useState<string | undefined>();
  const [otpDeliveryChannel, setOtpDeliveryChannel] = useState<"sms" | "email" | undefined>();
  const [otpMaskedDestination, setOtpMaskedDestination] = useState<string | undefined>();
  const [otpDeliveryMessage, setOtpDeliveryMessage] = useState<string | undefined>();
  const [otpFallbackUsed, setOtpFallbackUsed] = useState(false);
  const [otpResendAvailableIn, setOtpResendAvailableIn] = useState<number | undefined>();

  // Device Swap Modal State (for Social Login)
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapData, setSwapData] = useState<any>(null);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [pendingGoogleAuth, setPendingGoogleAuth] = useState<any>(null);
  const [searchSuffix, setSearchSuffix] = useState("");

  useEffect(() => {
    setSearchSuffix(window.location.search || "");
    const params = new URLSearchParams(window.location.search);
    const rawType = (params.get("type") || params.get("role") || "").trim().toUpperCase();
    if (rawType === "TEACHER" || rawType === "AUTHOR") {
      setAccountRole(rawType);
    }
  }, []);

  const finalizeSessionAndRedirect = async (data: any, overrideUser?: any) => {
    if (accountRole === "TEACHER" || accountRole === "AUTHOR") {
      await commitAuthSession(data, { overrideUser, rememberMe: true });
      try {
        await apiClient.post(
          "/partner/apply",
          {
            applicant_type: accountRole,
            full_name: fullName.trim() || overrideUser?.full_name || data?.user?.first_name || "",
            email: email.trim().toLowerCase() || overrideUser?.email || data?.user?.email || "",
            phone: phone.trim() || overrideUser?.phone || data?.user?.phone || "",
            organization_or_pen_name: organizationOrPenName.trim(),
            expertise_or_genre: expertiseOrGenre.trim(),
            bio_or_proposal: bioOrProposal.trim(),
          },
          data?.access_token ? { token: data.access_token } : undefined
        );
      } catch (err) {
        console.warn("Partner application submission after register failed:", err);
      }
      router.push("/partner/apply?submitted=1");
      return;
    }
    await postAuthRedirect(data, { overrideUser, rememberMe: true });
  };

  const passwordRules = [
    { label: "কমপক্ষে ৮ অক্ষর", ok: password.length >= 8 },
    { label: "১টি বড় হাতের অক্ষর (A-Z)", ok: /[A-Z]/.test(password) },
    { label: "১টি ছোট হাতের অক্ষর (a-z)", ok: /[a-z]/.test(password) },
    { label: "১টি সংখ্যা (0-9)", ok: /\d/.test(password) },
    { label: "১টি বিশেষ চিহ্ন (!@#$...)", ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const passedRulesCount = passwordRules.filter((r) => r.ok).length;
  const allPasswordRulesPassed = passedRulesCount === passwordRules.length;

  const handleSocialAuthSuccess = async (data: any) => {
    if (data?.user && !data.user.phone && !isAdminOrStaffUser(data.user)) {
      setPendingGoogleAuth(data);
      setPhoneModalOpen(true);
      return;
    }
    await finalizeSessionAndRedirect(data);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setExistingAccountPrompt(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim().replace(/\s+/g, "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg("অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা প্রদান করুন।");
      return;
    }
    if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(trimmedPhone)) {
      setErrorMsg("ফোন নম্বরটি সঠিক বাংলাদেশি ফরম্যাটে (01XXXXXXXXX বা +8801XXXXXXXXX) দিন।");
      return;
    }

    setLoading(true);

    try {
      const fingerprint = await getDeviceFingerprint();
      const deviceName = getDeviceName();
      const res: any = await apiClient.post("/auth/register", {
        full_name: fullName.trim(),
        email: trimmedEmail,
        phone: trimmedPhone,
        password,
        curriculum_type: curriculum,
        grade_level: gradeLevel,
        device_fingerprint: fingerprint,
        device_name: deviceName,
      });

      if (res.success) {
        if (res.data?.otp_challenge_id) {
          setPendingRegAuth(res.data);
          setOtpChallengeId(res.data.otp_challenge_id);
          setDevOtp(res.data._dev_otp);
          setOtpDeliveryChannel(res.data.otp_delivery_channel);
          setOtpMaskedDestination(res.data.otp_masked_destination);
          setOtpDeliveryMessage(res.data.otp_message);
          setOtpFallbackUsed(Boolean(res.data.otp_fallback_used));
          setOtpResendAvailableIn(res.data.otp_resend_available_in);
          setOtpModalOpen(true);
        } else {
          await finalizeSessionAndRedirect(res.data);
        }
      }
    } catch (err: any) {
      const errCode = err instanceof PorasunaApiError ? err.code : err?.code;
      const errField = err instanceof PorasunaApiError ? err.details?.field : err?.details?.field;
      const msgStr = String(err?.message || "");
      const isDuplicate =
        errCode === "IDENTIFIER_ALREADY_EXISTS" ||
        msgStr.includes("ইতোমধ্যে") ||
        msgStr.toLowerCase().includes("already exists") ||
        msgStr.toLowerCase().includes("already registered");

      if (isDuplicate) {
        const isPhoneDup = errField === "phone" || msgStr.includes("মোবাইল") || msgStr.includes("ফোন");
        const friendlyMsg = isPhoneDup
          ? "এই মোবাইল নম্বর দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট নিবন্ধিত রয়েছে। অনুগ্রহ করে আপনার বিদ্যমান অ্যাকাউন্টে লগইন করুন।"
          : "এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে আপনার বিদ্যমান অ্যাকাউন্টে লগইন করুন।";
        const loginHref = buildAuthRouteWithParams("/login", searchSuffix, {
          identifier: isPhoneDup ? trimmedPhone : trimmedEmail,
        });
        setExistingAccountPrompt({
          message: friendlyMsg,
          loginHref,
        });
        setErrorMsg(null);
      } else {
        setErrorMsg(msgStr || "রেজিস্ট্রেশন সম্পন্ন করা সম্ভব হয়নি।");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSuccess = async (data: any) => {
    setOtpModalOpen(false);
    if (data?.access_token) {
      await finalizeSessionAndRedirect(data);
      return;
    }
    if (pendingRegAuth?.access_token) {
      await finalizeSessionAndRedirect(pendingRegAuth);
      return;
    }
    router.push("/login");
  };

  return (
    <AuthSplitLayout mode="register" activeRole={accountRole} onSelectRole={setAccountRole}>
      <div className="space-y-2.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FAF7] border border-[#D9F5EB] px-3 py-1 text-[11px] font-bold text-[#075E59]">
          <span>
            {accountRole === "TEACHER"
              ? "শিক্ষক / ইনস্ট্রাক্টর নিবন্ধন"
              : accountRole === "AUTHOR"
              ? "লেখক / প্রকাশক নিবন্ধন"
              : "নতুন শিক্ষার্থী নিবন্ধন"}
          </span>
        </div>
        <h2 className="text-2xl sm:text-[26px] font-black tracking-tight text-[#101B2B]">
          {accountRole === "TEACHER"
            ? "শিক্ষক হিসেবে নিবন্ধন করুন"
            : accountRole === "AUTHOR"
            ? "লেখক হিসেবে নিবন্ধন করুন"
            : "নতুন অ্যাকাউন্ট তৈরি করুন"}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500">
          {accountRole === "TEACHER"
            ? "আপনার অ্যাকাউন্ট তৈরি করে শিক্ষক পার্টনার আবেদন জমা দিন"
            : accountRole === "AUTHOR"
            ? "আপনার অ্যাকাউন্ট তৈরি করে লেখক ও বই প্রকাশের আবেদন জমা দিন"
            : "পড়াশুনা.com ডিজিটাল প্ল্যাটফর্মে যুক্ত হয়ে পড়াশোনা শুরু করুন"}
        </p>

        {/* Account Role Switcher: Student / Teacher / Author */}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F0FAF7] border border-[#D9F5EB] p-1 pt-1">
          {(
            [
              { id: "STUDENT", label: "শিক্ষার্থী", icon: User },
              { id: "TEACHER", label: "শিক্ষক", icon: GraduationCap },
              { id: "AUTHOR", label: "লেখক", icon: PenTool },
            ] as const
          ).map((tab) => {
            const TabIcon = tab.icon;
            const active = accountRole === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAccountRole(tab.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-[#07866F] text-white shadow-xs"
                    : "text-[#075E59] hover:bg-[#D9F5EB]/60"
                }`}
              >
                <TabIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {existingAccountPrompt && (
        <div className="mt-4 rounded-xl bg-amber-50 p-4 text-xs text-amber-900 border border-amber-200 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-amber-600" />
            <span className="font-semibold leading-relaxed">{existingAccountPrompt.message}</span>
          </div>
          <Link
            href={existingAccountPrompt.loginHref}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#07866F] hover:bg-[#075E59] text-white font-bold px-3.5 py-2.5 transition shadow-xs"
          >
            <span>লগইন করুন (Please Log In)</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-50 p-3.5 text-xs text-rose-700 border border-rose-200">
          <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-[#E11D48]" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
        <div>
          <label
            htmlFor="reg-fullname"
            className="block text-xs font-bold text-[#12141F] mb-1.5"
          >
            {accountRole === "TEACHER"
              ? "শিক্ষকের পূর্ণ নাম *"
              : accountRole === "AUTHOR"
              ? "লেখকের পূর্ণ নাম *"
              : "শিক্ষার্থীর পূর্ণ নাম"}
          </label>
          <div className="relative">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              id="reg-fullname"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="যেমন: তানভীর আহমেদ"
              className="h-11 pl-10 rounded-xl border-slate-200 bg-white text-[#12141F] placeholder:text-slate-400 focus-visible:border-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59]/15 transition-colors"
              required
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="reg-email"
            className="block text-xs font-bold text-[#12141F] mb-1.5"
          >
            ইমেইল ঠিকানা (ওটিপি ভেরিফিকেশনের জন্য — অগ্রাধিকার) *
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#07866F]" />
            <Input
              id="reg-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@gmail.com"
              className="h-11 pl-10 rounded-xl border-slate-200 bg-white text-[#12141F] placeholder:text-slate-400 focus-visible:border-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59]/15 transition-colors"
              required
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="reg-phone"
            className="block text-xs font-bold text-[#12141F] mb-1.5"
          >
            মোবাইল নম্বর (সঠিক বাংলাদেশি নম্বর) *
          </label>
          <div className="relative">
            <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              id="reg-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="h-11 pl-10 rounded-xl border-slate-200 bg-white text-[#12141F] placeholder:text-slate-400 focus-visible:border-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59]/15 transition-colors"
              required
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="reg-password"
            className="block text-xs font-bold text-[#12141F] mb-1.5"
          >
            পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)
          </label>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              id="reg-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="h-11 pl-10 pr-10 rounded-xl border-slate-200 bg-white text-[#12141F] placeholder:text-slate-400 focus-visible:border-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59]/15 transition-colors"
              minLength={8}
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
          {password.length > 0 && (
            <div className="mt-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 space-y-2">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((step) => (
                  <div
                    key={step}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      passedRulesCount >= step
                        ? passedRulesCount === 5
                          ? "bg-[#07866F]"
                          : passedRulesCount >= 3
                            ? "bg-amber-500"
                            : "bg-rose-500"
                        : "bg-slate-200"
                    }`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                {passwordRules.map((rule) => (
                  <div
                    key={rule.label}
                    className={`flex items-center gap-1.5 ${
                      rule.ok ? "text-[#075E59] font-semibold" : "text-slate-500"
                    }`}
                  >
                    {rule.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#07866F] shrink-0" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                    )}
                    <span>{rule.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {accountRole === "STUDENT" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="reg-curriculum"
                className="block text-xs font-bold text-[#12141F] mb-1.5"
              >
                মাধ্যম
              </label>
              <select
                id="reg-curriculum"
                value={curriculum}
                onChange={(e) => setCurriculum(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#12141F] focus:border-[#075E59] focus:outline-none focus:ring-2 focus:ring-[#075E59]/15 transition-colors"
              >
                <option value="BANGLA_MEDIUM">বাংলা মিডিয়াম</option>
                <option value="ENGLISH_VERSION">ইংলিশ ভার্সন</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="reg-grade"
                className="block text-xs font-bold text-[#12141F] mb-1.5"
              >
                শ্রেণি / স্তর
              </label>
              <select
                id="reg-grade"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#12141F] focus:border-[#075E59] focus:outline-none focus:ring-2 focus:ring-[#075E59]/15 transition-colors"
              >
                <option value="HSC">এইচএসসি (HSC)</option>
                <option value="SSC">এসএসসি (SSC)</option>
                <option value="ADMISSION">বিশ্ববিদ্যালয় ভর্তি</option>
              </select>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-[#D9F5EB] bg-[#F0FAF7]/70 p-3.5 space-y-3">
            <div className="text-[11px] font-bold text-[#075E59] flex items-center gap-1.5">
              {accountRole === "TEACHER" ? (
                <>
                  <Building2 className="h-3.5 w-3.5" />
                  <span>শিক্ষক / ইনস্ট্রাক্টর প্রোফাইল তথ্য</span>
                </>
              ) : (
                <>
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>লেখক / বই প্রকাশনা প্রোফাইল তথ্য</span>
                </>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {accountRole === "TEACHER" ? "প্রতিষ্ঠান / কোচিং" : "লেখক নাম / প্রকাশনী"}
                </label>
                <Input
                  type="text"
                  value={organizationOrPenName}
                  onChange={(e) => setOrganizationOrPenName(e.target.value)}
                  placeholder={
                    accountRole === "TEACHER" ? "যেমন: ঢাকা কলেজ / অনলাইন ব্যাচ" : "যেমন: নিজ নাম বা প্রকাশনী"
                  }
                  className="h-10 rounded-xl border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {accountRole === "TEACHER" ? "বিষয় ও শ্রেণি" : "বইয়ের বিষয় / ক্যাটাগরি"}
                </label>
                <Input
                  type="text"
                  value={expertiseOrGenre}
                  onChange={(e) => setExpertiseOrGenre(e.target.value)}
                  placeholder={
                    accountRole === "TEACHER" ? "যেমন: পদার্থবিজ্ঞান (HSC)" : "যেমন: মেডিকেল / সাহিত্য / গাইড"
                  }
                  className="h-10 rounded-xl border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {accountRole === "TEACHER"
                  ? "অভিজ্ঞতা / সংক্ষিপ্ত পরিচিতি (ঐচ্ছিক)"
                  : "প্রস্তাবিত বই বা সংক্ষিপ্ত পরিচিতি (ঐচ্ছিক)"}
              </label>
              <textarea
                rows={2}
                value={bioOrProposal}
                onChange={(e) => setBioOrProposal(e.target.value)}
                placeholder={
                  accountRole === "TEACHER"
                    ? "আপনার পাঠদানের অভিজ্ঞতা বা চ্যানেল/কোর্স সম্পর্কে লিখুন..."
                    : "আপনি কী ধরনের ই-বুক প্রকাশ করতে চান তা সংক্ষেপে লিখুন..."
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#12141F] focus:border-[#075E59] focus:outline-none"
              />
            </div>
          </div>
        )}

        <Button
          type="submit"
          disabled={loading || !fullName || !email || !phone || !allPasswordRulesPassed}
          className="w-full h-11 rounded-xl bg-[#07866F] hover:bg-[#075E59] text-white font-bold text-sm mt-1 shadow-md shadow-[#07866F]/25 transition-all cursor-pointer"
        >
          {loading
            ? "প্রসেস হচ্ছে..."
            : accountRole === "TEACHER"
            ? "শিক্ষক অ্যাকাউন্ট ও আবেদন জমা দিন"
            : accountRole === "AUTHOR"
            ? "লেখক অ্যাকাউন্ট ও আবেদন জমা দিন"
            : "অ্যাকাউন্ট খুলুন"}
        </Button>
      </form>

      <div className="mt-4">
        <SocialAuthButtons
          mode="register"
          onSuccess={handleSocialAuthSuccess}
          onDeviceSwapRequired={(d) => {
            setSwapData(d);
            setSwapModalOpen(true);
          }}
          onError={(msg) => setErrorMsg(msg || null)}
        />
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
        ইতোমধ্যে অ্যাকাউন্ট আছে?{" "}
        <Link
          href={`/login${searchSuffix}`}
          className="font-bold text-[#075E59] hover:text-[#07866F] hover:underline transition-colors"
        >
          লগইন করুন
        </Link>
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
          onSuccess={handleSocialAuthSuccess}
          onCancel={() => setSwapModalOpen(false)}
        />
      )}

      {/* Mobile Phone Required Modal (after Google sign-up if phone is missing) */}
      <PhoneRequiredModal
        isOpen={phoneModalOpen}
        userEmail={pendingGoogleAuth?.user?.email}
        authToken={pendingGoogleAuth?.access_token}
        onCompleted={async (updatedUser) => {
          setPhoneModalOpen(false);
          if (pendingGoogleAuth) {
            await finalizeSessionAndRedirect(pendingGoogleAuth, updatedUser);
            setPendingGoogleAuth(null);
          }
        }}
      />

      {/* OTP Verification Modal */}
      <OTPModal
        isOpen={otpModalOpen}
        email={email.trim().toLowerCase()}
        phone={phone.trim()}
        deliveryChannel={otpDeliveryChannel}
        maskedDestination={otpMaskedDestination}
        deliveryMessage={otpDeliveryMessage}
        fallbackUsed={otpFallbackUsed}
        resendAvailableIn={otpResendAvailableIn}
        forceChannel={otpDeliveryChannel === "sms" ? "SMS" : "EMAIL"}
        challengeId={otpChallengeId}
        purpose="REGISTRATION"
        devOtp={devOtp}
        onSuccess={handleOtpSuccess}
        onCancel={() => setOtpModalOpen(false)}
      />
    </AuthSplitLayout>
  );
}
