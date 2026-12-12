"use client";

import React, { useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";

const REF_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

function ReferralTrackerInner() {
  const searchParams = useSearchParams();
  const refParam = searchParams.get("ref");

  useEffect(() => {
    if (typeof window === "undefined") return;

    async function syncReferral() {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

      // 1. Track ?ref=code if present in URL
      if (refParam && refParam.trim()) {
        try {
          const existingVisitor = localStorage.getItem("porasuna_visitor");
          const res = await fetch(`${apiBase}/referrals/track`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              partner_code: refParam.trim(),
              visitor_token: existingVisitor,
              landing_path: window.location.pathname,
              referrer_url: document.referrer || "",
            }),
          });
          const json = await res.json().catch(() => null);
          if (json?.success && json?.data) {
            localStorage.setItem("porasuna_ref", json.data.partner_code);
            localStorage.setItem("porasuna_visitor", json.data.visitor_token);
            localStorage.setItem("porasuna_ref_expires", String(Date.now() + REF_WINDOW_MS));
            localStorage.removeItem("porasuna_ref_bound_sig");
          }
        } catch {}
      }

      // 2. Clean expired local referral window (> 30 days)
      const expiresAt = Number(localStorage.getItem("porasuna_ref_expires") || "0");
      if (expiresAt > 0 && Date.now() > expiresAt) {
        localStorage.removeItem("porasuna_ref");
        localStorage.removeItem("porasuna_visitor");
        localStorage.removeItem("porasuna_ref_expires");
        localStorage.removeItem("porasuna_ref_bound_sig");
        return;
      }

      // 3. If user is logged in and has an active referral, bind to UserReferralAttribution once
      const token = getAccessToken();
      const partnerCode = localStorage.getItem("porasuna_ref");
      const visitorToken = localStorage.getItem("porasuna_visitor");
      if (token && (partnerCode || visitorToken)) {
        const sig = `${token.slice(-12)}:${partnerCode || ""}:${visitorToken || ""}`;
        if (localStorage.getItem("porasuna_ref_bound_sig") !== sig) {
          try {
            await apiClient.post("/referrals/bind", {
              partner_code: partnerCode,
              visitor_token: visitorToken,
            });
            localStorage.setItem("porasuna_ref_bound_sig", sig);
          } catch {}
        }
      }
    }

    syncReferral();
  }, [refParam]);

  return null;
}

export function ReferralTracker() {
  return (
    <Suspense fallback={null}>
      <ReferralTrackerInner />
    </Suspense>
  );
}
