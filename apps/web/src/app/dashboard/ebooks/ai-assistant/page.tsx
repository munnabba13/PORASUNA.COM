"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Sparkles,
  Save,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Database,
  ShieldAlert,
  RefreshCw,
  BookOpen,
} from "lucide-react";
import { apiClient, PorasunaApiError } from "@/lib/api-client";
import { toBengaliNumerals } from "@/lib/utils";
import EbooksModuleNav from "@/components/dashboard/ebooks/EbooksModuleNav";

interface AiAdminConfig {
  enabled: boolean;
  rag_enabled: boolean;
  api_key_configured: boolean;
  model: string;
  daily_quota_per_user: number;
  sample_daily_quota_per_ip: number;
  rate_limit_per_min: number;
  cache_ttl_seconds: number;
  max_question_chars: number;
  max_context_chars: number;
  max_output_tokens: number;
  timeout_seconds: number;
  allow_answer_copy: boolean;
  disabled_message: string;
  quota_exhausted_message: string;
  rate_limited_message: string;
  busy_message: string;
  has_db_override: boolean;
}

interface AiAdminSummary {
  total_books: number;
  indexed_books: number;
  total_chunks: number;
  total_embeddings: number;
  total_cached_answers?: number;
  total_cache_hits?: number;
}

interface BookRagRow {
  id: string;
  title: string;
  status: string;
  total_pages: number;
  has_main_file: boolean;
  file_format: string;
  indexed: boolean;
  chunks_count: number;
  pages_indexed: number;
  embeddings_count: number;
}

export default function AdminAiAssistantPage() {
  const [config, setConfig] = useState<AiAdminConfig | null>(null);
  const [summary, setSummary] = useState<AiAdminSummary | null>(null);
  const [books, setBooks] = useState<BookRagRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [indexingId, setIndexingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  const showNotice = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{
        config: AiAdminConfig;
        summary: AiAdminSummary;
        books: BookRagRow[];
      }>("/admin/ai-assistant/config");
      if (res?.success && res.data) {
        setConfig(res.data.config);
        setSummary(res.data.summary);
        setBooks(res.data.books || []);
      }
    } catch (err) {
      showNotice(
        err instanceof PorasunaApiError
          ? err.message
          : "AI কনফিগারেশন লোড করা যায়নি।",
        true
      );
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config || saving) return;
    setSaving(true);
    try {
      const res = await apiClient.post<{ config: AiAdminConfig; message?: string }>(
        "/admin/ai-assistant/config",
        {
          enabled: config.enabled,
          rag_enabled: config.rag_enabled,
          model: config.model,
          daily_quota_per_user: Number(config.daily_quota_per_user),
          sample_daily_quota_per_ip: Number(config.sample_daily_quota_per_ip),
          rate_limit_per_min: Number(config.rate_limit_per_min),
          cache_ttl_seconds: Number(config.cache_ttl_seconds),
          max_question_chars: Number(config.max_question_chars),
          max_context_chars: Number(config.max_context_chars),
          max_output_tokens: Number(config.max_output_tokens),
          timeout_seconds: Number(config.timeout_seconds),
          allow_answer_copy: config.allow_answer_copy,
          disabled_message: config.disabled_message,
          quota_exhausted_message: config.quota_exhausted_message,
          rate_limited_message: config.rate_limited_message,
          busy_message: config.busy_message,
        }
      );
      if (res?.success && res.data?.config) {
        setConfig(res.data.config);
        showNotice(res.data.message || "সংরক্ষিত হয়েছে ✓");
      }
    } catch (err) {
      showNotice(
        err instanceof PorasunaApiError ? err.message : "সংরক্ষণ করা যায়নি।",
        true
      );
    } finally {
      setSaving(false);
    }
  };

  const handleIndexBook = async (bookId: string) => {
    if (indexingId) return;
    setIndexingId(bookId);
    try {
      const res = await apiClient.post<{
        pages_indexed: number;
        chunks_count: number;
        embeddings_created?: number;
      }>(`/admin/ebooks/${encodeURIComponent(bookId)}/ai-index`, {
        generate_embeddings: true,
      });
      if (res?.success && res.data) {
        showNotice(
          `ইনডেক্স সম্পন্ন: ${toBengaliNumerals(res.data.pages_indexed)} পৃষ্ঠা, ${toBengaliNumerals(res.data.chunks_count)} চাঙ্ক।`
        );
        await loadData();
      }
    } catch (err) {
      showNotice(
        err instanceof PorasunaApiError
          ? err.message
          : "বইটি ইনডেক্স করা যায়নি।",
        true
      );
    } finally {
      setIndexingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-[#0b836c]" />
            <span>AI স্টাডি অ্যাসিস্ট্যান্ট কন্ট্রোল</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Google Gemini চালু/বন্ধ, শিক্ষার্থীর প্রশ্নসীমা, বাংলা বার্তা এবং Book-Wide RAG ইনডেক্স পরিচালনা করুন।
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>রিফ্রেশ</span>
        </button>
      </div>

      <EbooksModuleNav counts={{ ebooks: summary?.total_books }} />

      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            toast.isError
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {toast.isError ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {loading && !config ? (
        <div className="bg-white rounded-xl border border-gray-100 p-10 flex items-center justify-center gap-2 text-sm text-gray-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#0b836c]" />
          <span>লোড হচ্ছে...</span>
        </div>
      ) : config ? (
        <>
          {/* Live Status Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-xs">
              <p className="text-[11px] font-medium text-gray-500">AI স্ট্যাটাস</p>
              <p
                className={`text-lg font-bold mt-1 ${
                  config.enabled ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {config.enabled ? "চালু (Active)" : "বন্ধ (Paused)"}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-xs">
              <p className="text-[11px] font-medium text-gray-500">GEMINI_API_KEY</p>
              <p
                className={`text-lg font-bold mt-1 ${
                  config.api_key_configured ? "text-emerald-700" : "text-amber-600"
                }`}
              >
                {config.api_key_configured ? "সংযুক্ত ✓" : "যুক্ত করা হয়নি"}
              </p>
              <p className="text-[10px] text-gray-400 mt-0.5">সার্ভার `.env`-এ সংরক্ষিত</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-xs">
              <p className="text-[11px] font-medium text-gray-500">RAG ইনডেক্সকৃত বই</p>
              <p className="text-lg font-bold text-gray-900 mt-1">
                {toBengaliNumerals(summary?.indexed_books || 0)}/{toBengaliNumerals(summary?.total_books || 0)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-xs">
              <p className="text-[11px] font-medium text-gray-500">মোট চাঙ্ক / এম্বেডিং</p>
              <p className="text-lg font-bold text-gray-900 mt-1">
                {toBengaliNumerals(summary?.total_chunks || 0)} / {toBengaliNumerals(summary?.total_embeddings || 0)}
              </p>
            </div>
            <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-4 shadow-xs col-span-2 lg:col-span-1">
              <p className="text-[11px] font-medium text-emerald-800">স্থায়ী ক্যাশ (টোকেন সেভ)</p>
              <p className="text-lg font-bold text-emerald-700 mt-1">
                {toBengaliNumerals(summary?.total_cached_answers || 0)} উত্তর
              </p>
              <p className="text-[10px] text-emerald-700/80 mt-0.5">
                মোট ক্যাশ হিট: {toBengaliNumerals(summary?.total_cache_hits || 0)} বার
              </p>
            </div>
          </div>

          {!config.api_key_configured && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                সার্ভারের <code className="font-mono bg-amber-100 px-1 rounded">.env.production</code> ফাইলে{" "}
                <code className="font-mono bg-amber-100 px-1 rounded">GEMINI_API_KEY</code> যুক্ত না করা পর্যন্ত
                শিক্ষার্থীরা AI উত্তর পাবে না। নিরাপত্তার কারণে API Key কখনোই অ্যাডমিন প্যানেল বা ব্রাউজারে সংরক্ষণ করা হয় না।
              </p>
            </div>
          )}

          {/* Settings Form */}
          <form onSubmit={handleSave} className="bg-white rounded-xl border border-gray-100 shadow-xs p-5 space-y-6">
            {/* Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50">
                <div>
                  <span className="text-sm font-semibold text-gray-900 block">AI অ্যাসিস্ট্যান্ট চালু</span>
                  <span className="text-[11px] text-gray-500">বন্ধ করলে সব রিডারে সাথে সাথে থেমে যাবে</span>
                </div>
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                  className="w-5 h-5 accent-[#0b836c] mt-0.5"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50">
                <div>
                  <span className="text-sm font-semibold text-gray-900 block">পুরো বই RAG চালু</span>
                  <span className="text-[11px] text-gray-500">পেইড/ফ্রি বইয়ে ক্রস-পেজ সাইটেশন সক্রিয়</span>
                </div>
                <input
                  type="checkbox"
                  checked={config.rag_enabled}
                  onChange={(e) => setConfig({ ...config, rag_enabled: e.target.checked })}
                  className="w-5 h-5 accent-[#0b836c] mt-0.5"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 cursor-pointer hover:bg-amber-50">
                <div>
                  <span className="text-sm font-semibold text-gray-900 flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600" /> উত্তর কপি অনুমোদন
                  </span>
                  <span className="text-[11px] text-amber-800">DRM সুরক্ষার জন্য বন্ধ রাখা সুপারিশকৃত</span>
                </div>
                <input
                  type="checkbox"
                  checked={config.allow_answer_copy}
                  onChange={(e) => setConfig({ ...config, allow_answer_copy: e.target.checked })}
                  className="w-5 h-5 accent-amber-600 mt-0.5"
                />
              </label>
            </div>

            {/* Quotas & Limits */}
            <div>
              <h2 className="text-sm font-bold text-gray-900 mb-3">প্রশ্নসীমা, রেট লিমিট ও মডেল</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">শিক্ষার্থীপ্রতি দৈনিক লিমিট</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={config.daily_quota_per_user}
                    onChange={(e) => setConfig({ ...config, daily_quota_per_user: Number(e.target.value) })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">নমুনা প্রিভিউ দৈনিক লিমিট (IP)</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={config.sample_daily_quota_per_ip}
                    onChange={(e) => setConfig({ ...config, sample_daily_quota_per_ip: Number(e.target.value) })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">প্রতি মিনিটে সর্বোচ্চ প্রশ্ন (RPM)</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={config.rate_limit_per_min}
                    onChange={(e) => setConfig({ ...config, rate_limit_per_min: Number(e.target.value) })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">Gemini মডেল নাম</span>
                  <input
                    type="text"
                    value={config.model}
                    onChange={(e) => setConfig({ ...config, model: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">সর্বোচ্চ প্রশ্ন অক্ষর</span>
                  <input
                    type="number"
                    min={50}
                    max={2000}
                    value={config.max_question_chars}
                    onChange={(e) => setConfig({ ...config, max_question_chars: Number(e.target.value) })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">কনটেক্সট অক্ষর সীমা</span>
                  <input
                    type="number"
                    min={200}
                    max={12000}
                    value={config.max_context_chars}
                    onChange={(e) => setConfig({ ...config, max_context_chars: Number(e.target.value) })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">ম্যাক্স আউটপুট টোকেন</span>
                  <input
                    type="number"
                    min={128}
                    max={4000}
                    value={config.max_output_tokens}
                    onChange={(e) => setConfig({ ...config, max_output_tokens: Number(e.target.value) })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">ক্যাশ মেয়াদ (সেকেন্ড)</span>
                  <input
                    type="number"
                    min={60}
                    max={2592000}
                    value={config.cache_ttl_seconds}
                    onChange={(e) => setConfig({ ...config, cache_ttl_seconds: Number(e.target.value) })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
              </div>
            </div>

            {/* Custom Bengali Messages */}
            <div className="space-y-3">
              <div>
                <h2 className="text-sm font-bold text-gray-900">কাস্টম বাংলা বার্তাসমূহ</h2>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  কোটা শেষ বার্তায় প্লেসহোল্ডার ব্যবহার করতে পারবেন:{" "}
                  <code className="font-mono bg-gray-100 px-1 rounded">{`{daily_limit}`}</code>,{" "}
                  <code className="font-mono bg-gray-100 px-1 rounded">{`{used_today}`}</code>,{" "}
                  <code className="font-mono bg-gray-100 px-1 rounded">{`{reset_in}`}</code>,{" "}
                  <code className="font-mono bg-gray-100 px-1 rounded">{`{reset_time}`}</code>
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">AI বন্ধ থাকলে বার্তা</span>
                  <textarea
                    rows={2}
                    value={config.disabled_message}
                    onChange={(e) => setConfig({ ...config, disabled_message: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">দৈনিক লিমিট শেষ হলে বার্তা</span>
                  <textarea
                    rows={2}
                    value={config.quota_exhausted_message}
                    onChange={(e) => setConfig({ ...config, quota_exhausted_message: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">দ্রুত প্রশ্ন (RPM) সীমা পূর্ণ হলে বার্তা</span>
                  <textarea
                    rows={2}
                    value={config.rate_limited_message}
                    onChange={(e) => setConfig({ ...config, rate_limited_message: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-gray-700">Gemini ব্যস্ত (429) হলে বার্তা</span>
                  <textarea
                    rows={2}
                    value={config.busy_message}
                    onChange={(e) => setConfig({ ...config, busy_message: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0b836c] hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>কনফিগারেশন সংরক্ষণ করুন</span>
              </button>
            </div>
          </form>

          {/* Book-Wide RAG Indexing Table */}
          <div className="bg-white rounded-xl border border-gray-100 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-[#0b836c]" />
              <h2 className="text-sm font-bold text-gray-900">বইয়ের Book-Wide RAG ইনডেক্স পরিচালনা</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-2.5">বইয়ের নাম</th>
                    <th className="px-4 py-2.5">ফরম্যাট</th>
                    <th className="px-4 py-2.5">স্ট্যাটাস</th>
                    <th className="px-4 py-2.5">পৃষ্ঠা / চাঙ্ক</th>
                    <th className="px-4 py-2.5">এম্বেডিং</th>
                    <th className="px-4 py-2.5 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {books.map((b) => (
                    <tr key={b.id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-2.5 font-medium text-gray-900">
                        <span className="inline-flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="truncate max-w-xs">{b.title}</span>
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono uppercase text-gray-500">
                        {b.file_format || "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        {b.indexed ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold text-[10px]">
                            ইনডেক্সকৃত
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 font-semibold text-[10px]">
                            অবাকি
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-gray-600">
                        {toBengaliNumerals(b.pages_indexed)} / {toBengaliNumerals(b.chunks_count)}
                      </td>
                      <td className="px-4 py-2.5 text-gray-600">
                        {toBengaliNumerals(b.embeddings_count)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          disabled={!b.has_main_file || indexingId !== null}
                          onClick={() => handleIndexBook(b.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0b836c] hover:bg-emerald-700 disabled:bg-gray-200 disabled:text-gray-500 text-white font-semibold text-[11px]"
                        >
                          {indexingId === b.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          <span>{b.indexed ? "রিবিল্ড" : "ইনডেক্স করুন"}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {books.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-gray-400">
                        কোনো ই-বুক পাওয়া যায়নি।
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
