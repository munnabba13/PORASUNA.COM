"use client";

import React, { useState } from "react";
import { X, Link2, Copy, CheckCircle2, Sparkles } from "lucide-react";
import { apiClient } from "@/lib/api-client";

interface UtmBuilderModalProps {
  open: boolean;
  onClose: () => void;
}

export default function UtmBuilderModal({ open, onClose }: UtmBuilderModalProps) {
  const [baseUrl, setBaseUrl] = useState("https://porasuna.com/ebooks");
  const [utmSource, setUtmSource] = useState("facebook");
  const [utmMedium, setUtmMedium] = useState("cpc");
  const [utmCampaign, setUtmCampaign] = useState("eid_ebook_offer_2026");
  const [utmContent, setUtmContent] = useState("video_ad_01");
  const [copied, setCopied] = useState(false);

  // CAPI Test Payload Simulator
  const [testEmail, setTestEmail] = useState("student@porasuna.com");
  const [testPhone, setTestPhone] = useState("01712345678");
  const [testCode, setTestCode] = useState("");
  const [testResult, setTestResult] = useState<any | null>(null);
  const [testing, setTesting] = useState(false);

  if (!open) return null;

  const generatedUrl = (() => {
    try {
      const url = new URL(baseUrl.trim() || "https://porasuna.com");
      if (utmSource.trim()) url.searchParams.set("utm_source", utmSource.trim());
      if (utmMedium.trim()) url.searchParams.set("utm_medium", utmMedium.trim());
      if (utmCampaign.trim()) url.searchParams.set("utm_campaign", utmCampaign.trim());
      if (utmContent.trim()) url.searchParams.set("utm_content", utmContent.trim());
      return url.toString();
    } catch {
      return baseUrl;
    }
  })();

  const copyUrl = () => {
    navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const runCapiTest = async () => {
    setTesting(true);
    try {
      const res: any = await apiClient.post("/admin/marketing/events/test-dispatch", {
        platform: "meta_capi",
        event_name: "Purchase",
        test_event_code: testCode.trim() || undefined,
        sample_email: testEmail,
        sample_phone: testPhone,
        amount: 450,
      });
      if (res?.success) {
        setTestResult(res.data?.payload_preview || res.data);
      }
    } catch (err: any) {
      alert(err?.message || "টেস্ট সিমুলেশন ব্যর্থ হয়েছে।");
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-5 text-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-purple-600" />
            <h3 className="text-base font-bold text-slate-900">UTM লিংক বিল্ডার ও CAPI পেলোড টেস্টার</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* UTM Link Builder */}
        <div className="space-y-3">
          <p className="font-bold text-slate-800">১. অ্যাড ক্যাম্পেইন ট্র্যাকিং URL তৈরি করুন</p>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">ল্যান্ডিং পেজ URL</label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">UTM Source</label>
              <input
                type="text"
                value={utmSource}
                onChange={(e) => setUtmSource(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">UTM Medium</label>
              <input
                type="text"
                value={utmMedium}
                onChange={(e) => setUtmMedium(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">UTM Campaign</label>
              <input
                type="text"
                value={utmCampaign}
                onChange={(e) => setUtmCampaign(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">UTM Content</label>
              <input
                type="text"
                value={utmContent}
                onChange={(e) => setUtmContent(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 space-y-2">
            <p className="font-mono text-[11px] text-purple-950 break-all">{generatedUrl}</p>
            <button
              type="button"
              onClick={copyUrl}
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "কপি হয়েছে!" : "ট্র্যাকিং লিংক কপি করুন"}</span>
            </button>
          </div>
        </div>

        {/* SHA-256 PII & CAPI Test */}
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <p className="font-bold text-slate-800 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            ২. Meta CAPI SHA-256 PII হ্যাশিং ও ডিডুপ্লিকেশন টেস্ট
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="ইমেইল"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
            <input
              type="text"
              placeholder="ফোন (017...)"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
            <input
              type="text"
              placeholder="Test Event Code (ঐচ্ছিক)"
              value={testCode}
              onChange={(e) => setTestCode(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <button
            type="button"
            disabled={testing}
            onClick={runCapiTest}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
          >
            {testing ? "যাচাই হচ্ছে..." : "SHA-256 পেলোড প্রিভিউ দেখুন"}
          </button>

          {testResult && (
            <pre className="bg-slate-950 text-emerald-300 p-3 rounded-xl font-mono text-[11px] overflow-x-auto max-h-48">
              {JSON.stringify(testResult, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
