"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

const REF_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export default function ReferralRedirectPage() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [statusText, setStatusText] = useState("রেফারেল লিংক যাচাই হচ্ছে...");

  useEffect(() => {
    const rawCode = (params?.code || "").trim();
    const nextPath = searchParams.get("next") || "/ebooks";
    const safeNext = nextPath.startsWith("/") ? nextPath : "/ebooks";

    async function trackAndRedirect() {
      if (!rawCode) {
        router.replace(safeNext);
        return;
      }

      try {
        const existingVisitor =
          typeof window !== "undefined" ? localStorage.getItem("porasuna_visitor") : null;
        const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
        const res = await fetch(`${apiBase}/referrals/track`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            partner_code: rawCode,
            visitor_token: existingVisitor,
            landing_path: safeNext,
            referrer_url: typeof document !== "undefined" ? document.referrer : "",
          }),
        });
        const json = await res.json().catch(() => null);
        if (json?.success && json?.data) {
          localStorage.setItem("porasuna_ref", json.data.partner_code);
          localStorage.setItem("porasuna_visitor", json.data.visitor_token);
          localStorage.setItem("porasuna_ref_expires", String(Date.now() + REF_WINDOW_MS));
          localStorage.removeItem("porasuna_ref_bound_sig");
          setStatusText("ই-বুক স্টোরে নিয়ে যাওয়া হচ্ছে...");
        }
      } catch {
        // Store code locally as fallback even if network was slow
        try {
          localStorage.setItem("porasuna_ref", rawCode.toLowerCase());
          localStorage.setItem("porasuna_ref_expires", String(Date.now() + REF_WINDOW_MS));
        } catch {}
      } finally {
        router.replace(safeNext);
      }
    }

    trackAndRedirect();
  }, [params?.code, searchParams, router]);

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center gap-3">
      <Loader2 className="w-8 h-8 animate-spin text-[#0b836c]" />
      <p className="text-sm font-semibold text-slate-700">{statusText}</p>
    </div>
  );
}
