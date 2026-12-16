"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Users,
  Link2,
  Ticket,
  Copy,
  Check,
  MousePointerClick,
  ShoppingBag,
  Wallet,
  Clock,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT } from "@/lib/utils";

export default function PartnerDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [isPartner, setIsPartner] = useState(false);
  const [partner, setPartner] = useState<any>(null);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any>({});
  const [commissions, setCommissions] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<"COMMISSIONS" | "COUPONS" | "PAYOUTS">("COMMISSIONS");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadPartnerPortal = useCallback(async () => {
    setLoading(true);
    setAuthRequired(false);
    try {
      const ovRes: any = await apiClient.get("/partner/overview");
      if (!ovRes?.success || !ovRes.data?.is_partner) {
        setIsPartner(false);
        setLoading(false);
        return;
      }
      setIsPartner(true);
      setPartner(ovRes.data.partner);
      setCoupons(ovRes.data.coupons || []);
      setMetrics(ovRes.data.metrics || {});

      const [commRes, payRes]: any[] = await Promise.all([
        apiClient.get("/partner/commissions"),
        apiClient.get("/partner/payouts"),
      ]);
      if (commRes?.success && Array.isArray(commRes.data)) setCommissions(commRes.data);
      if (payRes?.success && Array.isArray(payRes.data)) setPayouts(payRes.data);
    } catch (err: any) {
      if (err?.status === 401) {
        setAuthRequired(true);
      }
      setIsPartner(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPartnerPortal();
  }, [loadPartnerPortal]);

  const copyText = (txt: string, key: string) => {
    navigator.clipboard.writeText(txt);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-7 h-7 animate-spin text-[#0b836c]" />
        <p className="text-sm font-semibold text-slate-600">পার্টনার ড্যাশবোর্ড লোড হচ্ছে...</p>
      </div>
    );
  }

  if (authRequired) {
    return (
      <div className="max-w-lg mx-auto my-16 bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-sm space-y-4">
        <ShieldCheck className="w-12 h-12 text-[#0b836c] mx-auto" />
        <h1 className="text-xl font-black text-slate-900">পার্টনার ড্যাশবোর্ডে প্রবেশ করতে লগইন করুন</h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          আপনার রেফারেল লিংক, কুপন ব্যবহার এবং কমিশন হিসাব দেখতে অনুগ্রহ করে আপনার নিবন্ধিত অ্যাকাউন্টে লগইন করুন।
        </p>
        <Link
          href="/login?redirect=/partner/dashboard"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold"
        >
          <span>লগইন করুন</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  if (!isPartner || !partner) {
    return (
      <div className="max-w-lg mx-auto my-16 bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-sm space-y-4">
        <Users className="w-12 h-12 text-amber-500 mx-auto" />
        <h1 className="text-xl font-black text-slate-900">আপনার অ্যাকাউন্টে কোনো পার্টনার প্রোফাইল যুক্ত নেই</h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          শিক্ষক, লেখক, শিক্ষার্থী বা প্রমোটার পার্টনার প্রোগ্রামে যুক্ত হতে এখনই অনলাইনে আবেদন জমা দিন অথবা প্ল্যাটফর্ম অ্যাডমিনের সাথে যোগাযোগ করুন।
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Link
            href="/partner/apply"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold"
          >
            <span>শিক্ষক / লেখক হিসেবে আবেদন করুন</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/ebooks"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
          >
            <span>ই-বুক স্টোরে ফিরে যান</span>
          </Link>
        </div>
      </div>
    );
  }

  const fullReferralUrl =
    typeof window !== "undefined" ? `${window.location.origin}${partner.referral_path}` : partner.referral_path;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-[#032e26] to-[#0b836c] rounded-3xl p-6 sm:p-8 text-white shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-bold text-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{partner.partner_type} পার্টনার পোর্টাল</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black">{partner.display_name}</h1>
          <p className="text-xs text-emerald-100/80">
            ডিফল্ট কমিশন হার:{" "}
            <strong className="text-white">
              {partner.default_commission_type === "PERCENTAGE"
                ? `${partner.default_commission_rate}%`
                : formatBDT(partner.default_commission_rate)}
            </strong>{" "}
            • পেআউট মাধ্যম: <strong className="text-white">{partner.payout_method}</strong>
          </p>
        </div>

        {/* Copyable Referral Link Box */}
        <div className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-2xl p-4 space-y-2 min-w-[280px]">
          <span className="text-[11px] font-bold text-emerald-200 flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5" /> আপনার নিজস্ব রেফারেল লিংক (৩০ দিন ট্র্যাকিং)
          </span>
          <div className="flex items-center gap-2">
            <code className="flex-1 bg-slate-950/60 border border-white/15 px-3 py-2 rounded-xl text-xs font-mono text-emerald-300 truncate">
              {fullReferralUrl}
            </code>
            <button
              type="button"
              onClick={() => copyText(fullReferralUrl, "ref-link")}
              className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedKey === "ref-link" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === "ref-link" ? "কপি হয়েছে" : "কপি"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <MousePointerClick className="w-3.5 h-3.5 text-blue-600" /> রেফারেল ক্লিক ও ক্রেতা
          </p>
          <p className="text-xl font-black text-slate-900 mt-1">
            {metrics.total_clicks || 0} <span className="text-xs font-semibold text-slate-400">ক্লিক</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            নিবন্ধিত ক্রেতা: <strong>{metrics.referred_customers_count || 0}</strong> • কুপন ব্যবহার: <strong>{metrics.total_coupon_usages || 0}</strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" /> মোট রেফারেল বিক্রয়
          </p>
          <p className="text-xl font-black text-slate-900 mt-1">{formatBDT(metrics.total_sales || 0)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">সফল অর্ডার: <strong>{metrics.total_orders_count || 0}টি</strong></p>
        </div>

        <div className="bg-amber-50/50 rounded-2xl border border-amber-200 p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-amber-800 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-600" /> পেন্ডিং ও অনুমোদিত কমিশন
          </p>
          <p className="text-xl font-black text-amber-700 mt-1">{formatBDT(metrics.pending_commission || 0)}</p>
          <p className="text-[11px] text-blue-700 font-bold mt-0.5">
            অনুমোদিত (Payable): {formatBDT(metrics.approved_commission || 0)}
          </p>
        </div>

        <div className="bg-emerald-50/50 rounded-2xl border border-emerald-200 p-4 shadow-2xs">
          <p className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-emerald-600" /> মোট প্রাপ্ত কমিশন (Paid)
          </p>
          <p className="text-xl font-black text-emerald-700 mt-1">{formatBDT(metrics.paid_commission || 0)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">রিভার্সড: {formatBDT(metrics.reversed_commission || 0)}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 p-2">
        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab("COMMISSIONS")}
            className={`px-4 py-2 rounded-lg cursor-pointer ${activeTab === "COMMISSIONS" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"}`}
          >
            বিক্রয় ও কমিশন ({commissions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("COUPONS")}
            className={`px-4 py-2 rounded-lg cursor-pointer ${activeTab === "COUPONS" ? "bg-white text-[#0b836c] shadow-xs" : "text-slate-600"}`}
          >
            আমার কুপনসমূহ ({coupons.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("PAYOUTS")}
            className={`px-4 py-2 rounded-lg cursor-pointer ${activeTab === "PAYOUTS" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"}`}
          >
            পেমেন্ট হিস্ট্রি ({payouts.length})
          </button>
        </div>
        <button type="button" onClick={loadPartnerPortal} className="p-2 text-slate-500 hover:text-[#0b836c] cursor-pointer">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Commissions Tab */}
      {activeTab === "COMMISSIONS" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-2xs">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">অর্ডার ও ক্রেতা</th>
                <th className="py-3 px-4">কুপন / মাধ্যম</th>
                <th className="py-3 px-4">বিক্রয়মূল্য</th>
                <th className="py-3 px-4">আপনার কমিশন</th>
                <th className="py-3 px-4">স্ট্যাটাস</th>
                <th className="py-3 px-4">তারিখ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {commissions.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400">এখনো কোনো রেফারেল বিক্রয় হয়নি।</td></tr>
              ) : (
                commissions.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-900">{c.order_number}</div>
                      <div className="text-[11px] text-slate-400">{c.customer_masked}</div>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {c.coupon_code ? (
                        <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-bold">{c.coupon_code}</span>
                      ) : (
                        <span className="text-slate-500">{c.attribution_source}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold">{formatBDT(c.net_payable_amount)}</td>
                    <td className="py-3 px-4 font-mono font-black text-emerald-700">{formatBDT(c.commission_amount)}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800">{c.status}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">{new Date(c.created_at).toLocaleDateString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Coupons Tab */}
      {activeTab === "COUPONS" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {coupons.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">
              আপনার নামে কোনো কুপন এখনো তৈরি করা হয়নি।
            </div>
          ) : (
            coupons.map((cp) => (
              <div key={cp.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-black text-base text-[#0b836c] bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-xl flex items-center gap-1.5">
                    <Ticket className="w-4 h-4" /> {cp.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(cp.code, cp.id)}
                    className="text-xs font-bold text-slate-600 hover:text-[#0b836c] flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === cp.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === cp.id ? "কপি হয়েছে" : "কপি"}</span>
                  </button>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <p>শিক্ষার্থী ছাড়: <strong>{cp.discount_type === "PERCENTAGE" ? `${cp.discount_value}%` : formatBDT(cp.discount_value)}</strong></p>
                  <p>আপনার কমিশন: <strong className="text-emerald-700">{cp.commission_type === "PERCENTAGE" ? `${cp.commission_rate}%` : formatBDT(cp.commission_rate)}</strong></p>
                  <p>মোট ব্যবহার: <strong>{cp.usages_count} বার</strong> • মেয়াদ: <span className="font-mono">{cp.valid_until}</span></p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Payouts Tab */}
      {activeTab === "PAYOUTS" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-2xs">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">রেফারেন্স</th>
                <th className="py-3 px-4">পরিমাণ</th>
                <th className="py-3 px-4">মাধ্যম ও TrxID</th>
                <th className="py-3 px-4">স্ট্যাটাস</th>
                <th className="py-3 px-4">তারিখ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payouts.length === 0 ? (
                <tr><td colSpan={5} className="py-10 text-center text-slate-400">এখনো কোনো পেমেন্ট সম্পন্ন হয়নি।</td></tr>
              ) : (
                payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.payout_reference}</td>
                    <td className="py-3 px-4 font-mono font-black text-emerald-700">{formatBDT(p.total_amount)}</td>
                    <td className="py-3 px-4 font-mono">{p.payment_method} • {p.transaction_reference || "-"}</td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3 h-3" /> {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">{p.paid_at ? new Date(p.paid_at).toLocaleDateString() : "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
