"use client";

import React, { useEffect, useState } from "react";
import { apiClient, PorasunaApiError } from "@/lib/api-client";
import { getDeviceFingerprint, getDeviceName } from "@/lib/fingerprint";

interface SocialAuthButtonsProps {
  mode?: "login" | "register";
  onSuccess: (data: any) => void;
  onDeviceSwapRequired?: (swapDetails: any) => void;
  onError: (msg: string) => void;
}

interface SocialConfig {
  google_login_enabled: boolean;
  facebook_login_enabled: boolean;
  google_enabled: boolean;
  google_client_id: string;
  facebook_enabled: boolean;
  facebook_app_id: string;
}

function loadExternalScript(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return reject(new Error("No window"));
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing) {
      if ((existing as any).dataset.loaded === "true") {
        resolve();
      } else {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
      }
      return;
    }
    const script = document.createElement("script");
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

export function SocialAuthButtons({
  mode = "login",
  onSuccess,
  onDeviceSwapRequired,
  onError,
}: SocialAuthButtonsProps) {
  const [config, setConfig] = useState<SocialConfig>({
    google_login_enabled: true,
    facebook_login_enabled: true,
    google_enabled: Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID),
    google_client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "",
    facebook_enabled: Boolean(process.env.NEXT_PUBLIC_FACEBOOK_APP_ID),
    facebook_app_id: process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || "",
  });
  const [loadingProvider, setLoadingProvider] = useState<"google" | "facebook" | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .get<SocialConfig>("/auth/social/config")
      .then((res) => {
        if (active && res?.success && res.data) {
          setConfig((prev) => ({
            google_login_enabled:
              typeof res.data.google_login_enabled === "boolean"
                ? res.data.google_login_enabled
                : prev.google_login_enabled,
            facebook_login_enabled:
              typeof res.data.facebook_login_enabled === "boolean"
                ? res.data.facebook_login_enabled
                : prev.facebook_login_enabled,
            google_enabled: res.data.google_enabled || prev.google_enabled,
            google_client_id: res.data.google_client_id || prev.google_client_id,
            facebook_enabled: res.data.facebook_enabled || prev.facebook_enabled,
            facebook_app_id: res.data.facebook_app_id || prev.facebook_app_id,
          }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const completeSocialBackendLogin = async (provider: "google" | "facebook", token: string) => {
    try {
      const fingerprint = await getDeviceFingerprint();
      const deviceName = getDeviceName();
      const res = await apiClient.post("/auth/social/login", {
        provider,
        token,
        device_fingerprint: fingerprint,
        device_name: deviceName,
      });
      if (res.success) {
        onSuccess(res.data);
      }
    } catch (err: any) {
      if (
        ((err instanceof PorasunaApiError && (err.code === "DEVICE_LIMIT_EXCEEDED" || err.status === 409)) ||
          err?.status === 409) &&
        onDeviceSwapRequired
      ) {
        const d = err.details || err;
        onDeviceSwapRequired({
          pending_login_token: d.pending_login_token,
          active_devices: d.active_devices || [],
          monthly_swaps_used: d.monthly_swaps_used || 0,
          monthly_swaps_max: d.monthly_swaps_max || 2,
        });
      } else {
        onError(err?.message || "সোশ্যাল লগইন সম্পন্ন করা যায়নি।");
      }
    } finally {
      setLoadingProvider(null);
    }
  };

  const handleFacebookClick = async () => {
    onError("");
    const appId = config.facebook_app_id || process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || "";
    if (!appId) {
      onError(
        "Facebook লগইন সক্রিয় করতে সার্ভার এনভায়রনমেন্টে FACEBOOK_APP_ID (বা NEXT_PUBLIC_FACEBOOK_APP_ID) কনফিগার করুন।"
      );
      return;
    }

    setLoadingProvider("facebook");
    try {
      await loadExternalScript("https://connect.facebook.net/en_US/sdk.js", "facebook-jssdk");
      const FB = (window as any).FB;
      if (!FB) {
        throw new Error("Facebook SDK লোড হয়নি।");
      }
      FB.init({
        appId,
        cookie: true,
        xfbml: false,
        version: "v19.0",
      });
      FB.login(
        (response: any) => {
          const accessToken = response?.authResponse?.accessToken;
          if (accessToken) {
            completeSocialBackendLogin("facebook", accessToken);
          } else {
            setLoadingProvider(null);
            onError("Facebook অথেনটিকেশন সম্পন্ন হয়নি।");
          }
        },
        { scope: "email,public_profile" }
      );
    } catch (err: any) {
      setLoadingProvider(null);
      onError(err?.message || "Facebook SDK লোড করতে সমস্যা হয়েছে।");
    }
  };

  const handleGoogleClick = async () => {
    onError("");
    const clientId = config.google_client_id || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
    if (!clientId) {
      onError(
        "Google লগইন সক্রিয় করতে সার্ভার এনভায়রনমেন্টে GOOGLE_OAUTH_CLIENT_ID (বা NEXT_PUBLIC_GOOGLE_CLIENT_ID) কনফিগার করুন।"
      );
      return;
    }

    setLoadingProvider("google");
    try {
      await loadExternalScript("https://accounts.google.com/gsi/client", "google-gsi-sdk");
      const g = (window as any).google;
      if (!g?.accounts?.oauth2) {
        throw new Error("Google SDK লোড হয়নি।");
      }
      const tokenClient = g.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: "openid email profile",
        callback: (resp: any) => {
          if (resp?.access_token) {
            completeSocialBackendLogin("google", resp.access_token);
          } else {
            setLoadingProvider(null);
            if (resp?.error && resp.error !== "popup_closed_by_user") {
              onError("Google অথেনটিকেশন বাতিল বা ব্যর্থ হয়েছে।");
            }
          }
        },
        error_callback: () => {
          setLoadingProvider(null);
          onError("Google লগইন পপআপ চালু করা যায়নি।");
        },
      });
      tokenClient.requestAccessToken();
    } catch (err: any) {
      setLoadingProvider(null);
      onError(err?.message || "Google SDK লোড করতে সমস্যা হয়েছে।");
    }
  };

  const actionText = mode === "register" ? "সাইন আপ" : "লগইন";
  const showFacebook = config.facebook_login_enabled;
  const showGoogle = config.google_login_enabled;

  if (!showFacebook && !showGoogle) {
    return null;
  }

  const isSingleButton = (showFacebook && !showGoogle) || (!showFacebook && showGoogle);

  return (
    <div className="space-y-3">
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
        <span className="mx-3 flex-shrink text-[11px] font-medium text-slate-400">
          অথবা দ্রুত {actionText} করুন
        </span>
        <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
      </div>

      <div className={isSingleButton ? "flex justify-center" : "grid grid-cols-1 sm:grid-cols-2 gap-2.5"}>
        {showFacebook && (
          <button
            type="button"
            onClick={handleFacebookClick}
            disabled={loadingProvider !== null}
            className={`${isSingleButton ? "w-full max-w-xs" : ""} flex items-center justify-center gap-2 rounded-xl border border-[#1877F2]/30 bg-[#1877F2]/5 px-3 py-2.5 text-xs font-bold text-[#1877F2] shadow-xs hover:bg-[#1877F2]/10 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer dark:bg-[#1877F2]/15 dark:text-blue-400`}
          >
            <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
            </svg>
            <span>
              {loadingProvider === "facebook"
                ? "সংযুক্ত হচ্ছে..."
                : isSingleButton
                ? `Facebook দিয়ে ${actionText} করুন`
                : "Facebook দিয়ে"}
            </span>
          </button>
        )}

        {showGoogle && (
          <button
            type="button"
            onClick={handleGoogleClick}
            disabled={loadingProvider !== null}
            className={`${isSingleButton ? "w-full max-w-xs" : ""} flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100`}
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>
              {loadingProvider === "google"
                ? "সংযুক্ত হচ্ছে..."
                : isSingleButton
                ? `Google দিয়ে ${actionText} করুন`
                : "Google দিয়ে"}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
