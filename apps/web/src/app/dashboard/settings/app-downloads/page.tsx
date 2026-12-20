"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Loader2,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { CorePlatformNavTabs } from "@/components/dashboard/settings/CorePlatformNavTabs";
import { apiClient } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";

interface AdminAppRelease {
  id: string;
  platform: string;
  version_name: string;
  version_code: number;
  original_filename: string;
  download_filename: string;
  file_size_bytes: number;
  sha256_checksum: string;
  min_android_version: string;
  release_notes: string;
  release_notes_en: string;
  is_active: boolean;
  is_archived: boolean;
  download_count: number;
  uploaded_by_name: string | null;
  released_at: string | null;
  created_at: string;
  download_url: string;
}

interface AppAnalytics {
  total_downloads: number;
  downloads_last_7d: number;
  apk_download_errors: number;
  pwa_guide_views: number;
  pwa_install_clicks: number;
  pwa_standalone_launches: number;
}

interface AdminPwaConfig {
  enabled: boolean;
  apk_distribution_enabled: boolean;
  show_ios_guide: boolean;
  install_prompt_banner_enabled: boolean;
  app_name: string;
  app_name_en: string;
  short_name: string;
  description: string;
  description_en: string;
  theme_color: string;
  background_color: string;
  display_mode: string;
  max_apk_upload_mb: number;
  env_max_apk_upload_mb: number;
  android_install_notes: string;
  android_install_notes_en: string;
  ios_install_notes: string;
  ios_install_notes_en: string;
}

function formatSize(bytes: number): string {
  if (!bytes) return "0 MB";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminAppDownloadsPage() {
  const [loading, setLoading] = useState(true);
  const [releases, setReleases] = useState<AdminAppRelease[]>([]);
  const [analytics, setAnalytics] = useState<AppAnalytics | null>(null);
  const [pwaConfig, setPwaConfig] = useState<AdminPwaConfig | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Upload form state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [versionName, setVersionName] = useState("1.0.0");
  const [versionCode, setVersionCode] = useState("1");
  const [minAndroid, setMinAndroid] = useState("Android 6.0+");
  const [notesBn, setNotesBn] = useState("");
  const [notesEn, setNotesEn] = useState("");
  const [activateNow, setActivateNow] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  // Edit notes modal
  const [editing, setEditing] = useState<AdminAppRelease | null>(null);
  const [savingPwa, setSavingPwa] = useState(false);

  const apiBase = useMemo(
    () => (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(/\/+$/, ""),
    []
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{
        releases: AdminAppRelease[];
        analytics: AppAnalytics;
        pwa_config: AdminPwaConfig;
      }>("/admin/app-releases");
      if (res?.success && res?.data) {
        setReleases(res.data.releases || []);
        setAnalytics(res.data.analytics || null);
        setPwaConfig(res.data.pwa_config || null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "ডাটা লোড করা যায়নি।";
      setFeedback({ type: "err", text: msg });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setFeedback({ type: "err", text: "প্রথমে একটি বৈধ .apk ফাইল নির্বাচন করুন।" });
      return;
    }
    if (!selectedFile.name.toLowerCase().endsWith(".apk")) {
      setFeedback({ type: "err", text: "শুধুমাত্র .apk ফাইল আপলোড করা যাবে।" });
      return;
    }
    const maxMb = pwaConfig?.max_apk_upload_mb || 200;
    if (selectedFile.size > maxMb * 1024 * 1024) {
      setFeedback({ type: "err", text: `APK সাইজ সর্বোচ্চ ${maxMb} MB হতে পারবে।` });
      return;
    }

    setUploading(true);
    setUploadPct(0);
    setFeedback(null);

    const form = new FormData();
    form.append("file", selectedFile);
    form.append("version_name", versionName.trim());
    form.append("version_code", versionCode.trim() || "1");
    form.append("min_android_version", minAndroid.trim() || "Android 6.0+");
    form.append("release_notes", notesBn.trim());
    form.append("release_notes_en", notesEn.trim());
    form.append("activate_now", activateNow ? "true" : "false");

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${apiBase}/admin/app-releases`);
    const token = getAccessToken();
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setUploadPct(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      setUploading(false);
      setUploadPct(0);
      try {
        const json = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && json?.success) {
          setFeedback({ type: "ok", text: json?.data?.message || "APK সফলভাবে আপলোড হয়েছে।" });
          setSelectedFile(null);
          setNotesBn("");
          setNotesEn("");
          if (fileInputRef.current) fileInputRef.current.value = "";
          void loadData();
        } else {
          setFeedback({
            type: "err",
            text: json?.error?.message || `আপলোড ব্যর্থ হয়েছে (HTTP ${xhr.status})।`,
          });
        }
      } catch {
        setFeedback({ type: "err", text: `আপলোড ব্যর্থ হয়েছে (HTTP ${xhr.status})।` });
      }
    };
    xhr.onerror = () => {
      setUploading(false);
      setUploadPct(0);
      setFeedback({ type: "err", text: "নেটওয়ার্ক ত্রুটির কারণে APK আপলোড ব্যর্থ হয়েছে।" });
    };
    xhr.send(form);
  };

  const handleReleaseAction = async (
    rel: AdminAppRelease,
    action: "activate" | "deactivate" | "delete"
  ) => {
    if (action === "delete") {
      const ok = window.confirm(`রিলিজ v${rel.version_name} স্থায়ীভাবে মুছে ফেলবেন?`);
      if (!ok) return;
    }
    setBusyId(rel.id);
    setFeedback(null);
    try {
      let res: { data?: { message?: string } };
      if (action === "delete") {
        res = await apiClient.delete<{ message?: string }>(`/admin/app-releases/${rel.id}`);
      } else {
        res = await apiClient.post<{ message?: string }>(`/admin/app-releases/${rel.id}/${action}`, {});
      }
      setFeedback({ type: "ok", text: res?.data?.message || "সফল হয়েছে।" });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "অপারেশন সম্পন্ন করা যায়নি।",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    setBusyId(editing.id);
    try {
      const res = await apiClient.patch<{ message?: string }>(`/admin/app-releases/${editing.id}`, {
        version_name: editing.version_name,
        min_android_version: editing.min_android_version,
        release_notes: editing.release_notes,
        release_notes_en: editing.release_notes_en,
      });
      setFeedback({ type: "ok", text: res?.data?.message || "রিলিজ তথ্য আপডেট হয়েছে।" });
      setEditing(null);
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "আপডেট ব্যর্থ হয়েছে।",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePwaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwaConfig) return;
    setSavingPwa(true);
    setFeedback(null);
    try {
      const res = await apiClient.put<{ message?: string; pwa_config?: AdminPwaConfig }>(
        "/admin/pwa-config",
        pwaConfig
      );
      setFeedback({ type: "ok", text: res?.data?.message || "PWA সেটিংস সংরক্ষিত হয়েছে।" });
      if (res?.data?.pwa_config) {
        setPwaConfig(res.data.pwa_config);
      }
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "PWA সেটিংস সংরক্ষণ করা যায়নি।",
      });
    } finally {
      setSavingPwa(false);
    }
  };

  const handleCopySha = async (rel: AdminAppRelease) => {
    try {
      await navigator.clipboard.writeText(rel.sha256_checksum);
      setCopiedId(rel.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {}
  };

  return (
    <div className="space-y-6">
      <CorePlatformNavTabs />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-[#0b836c]" />
            <span>অ্যাপ ডাউনলোড ও PWA ব্যবস্থাপনা</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            সরাসরি Android APK রিলিজ আপলোড, ভার্সন রোলব্যাক, ডাউনলোড অ্যানালিটিক্স এবং iOS PWA সেটিংস।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/download-app"
            target="_blank"
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>পাবলিক পেজ দেখুন</span>
          </Link>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-2 rounded-lg bg-[#0b836c] hover:bg-[#075E59] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>রিফ্রেশ</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Analytics KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: "মোট APK ডাউনলোড", value: analytics?.total_downloads ?? 0, tone: "text-[#0b836c]" },
          { label: "গত ৭ দিনে APK", value: analytics?.downloads_last_7d ?? 0, tone: "text-blue-700" },
          { label: "ডাউনলোড এরর", value: analytics?.apk_download_errors ?? 0, tone: "text-rose-600" },
          { label: "PWA গাইড ভিউ", value: analytics?.pwa_guide_views ?? 0, tone: "text-slate-900" },
          { label: "iOS ইনস্টল ক্লিক", value: analytics?.pwa_install_clicks ?? 0, tone: "text-amber-700" },
          { label: "Standalone লঞ্চ", value: analytics?.pwa_standalone_launches ?? 0, tone: "text-emerald-700" },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-xl border border-slate-100 shadow-xs p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">{kpi.label}</p>
            <p className={`text-2xl font-extrabold mt-1 ${kpi.tone}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Upload Form */}
      <form onSubmit={handleUpload} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#0b836c]" />
            <span>নতুন Android APK রিলিজ আপলোড করুন</span>
          </h2>
          <span className="text-[11px] text-slate-500">
            সর্বোচ্চ {pwaConfig?.max_apk_upload_mb ?? 200} MB • স্বাক্ষর ও ZIP যাচাইকৃত
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">APK ফাইল (.apk) *</label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="w-full text-xs border border-slate-200 rounded-lg p-2 bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">ভার্সন নাম *</label>
            <input
              type="text"
              required
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="1.0.1"
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">ভার্সন কোড *</label>
            <input
              type="number"
              required
              min={1}
              value={versionCode}
              onChange={(e) => setVersionCode(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">ন্যূনতম Android</label>
            <input
              type="text"
              value={minAndroid}
              onChange={(e) => setMinAndroid(e.target.value)}
              placeholder="Android 6.0+"
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">রিলিজ নোটস (বাংলা)</label>
            <textarea
              rows={2}
              value={notesBn}
              onChange={(e) => setNotesBn(e.target.value)}
              placeholder="নতুন ফিচার বা বাগ ফিক্স..."
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Release Notes (English)</label>
            <textarea
              rows={2}
              value={notesEn}
              onChange={(e) => setNotesEn(e.target.value)}
              placeholder="New features or bug fixes..."
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={activateNow}
              onChange={(e) => setActivateNow(e.target.checked)}
              className="rounded border-slate-300 text-[#0b836c]"
            />
            <span>আপলোডের সাথে সাথে পাবলিক ডাউনলোডের জন্য সক্রিয় করুন (আগের রিলিজ নিষ্ক্রিয় হবে)</span>
          </label>
          <button
            type="submit"
            disabled={uploading}
            className="px-5 py-2.5 rounded-xl bg-[#0b836c] hover:bg-[#075E59] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            <span>{uploading ? `আপলোড হচ্ছে ${uploadPct}%...` : "APK যাচাই ও আপলোড করুন"}</span>
          </button>
        </div>

        {uploading && (
          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className="bg-[#0b836c] h-2 transition-all duration-200"
              style={{ width: `${uploadPct}%` }}
            />
          </div>
        )}
      </form>

      {/* Release History Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">রিলিজ হিস্ট্রি ({releases.length})</h2>
          <p className="text-[11px] text-slate-500">একই সময়ে সর্বোচ্চ একটি রিলিজ পাবলিকলি সক্রিয় থাকে।</p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2 text-[#0b836c]" />
            লোড হচ্ছে...
          </div>
        ) : releases.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            এখনো কোনো Android APK রিলিজ আপলোড করা হয়নি।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold">
                <tr>
                  <th className="px-4 py-3">ভার্সন</th>
                  <th className="px-4 py-3">স্ট্যাটাস</th>
                  <th className="px-4 py-3">সাইজ</th>
                  <th className="px-4 py-3">SHA-256</th>
                  <th className="px-4 py-3">ডাউনলোড</th>
                  <th className="px-4 py-3">তারিখ</th>
                  <th className="px-4 py-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {releases.map((rel) => (
                  <tr key={rel.id} className={rel.is_active ? "bg-emerald-50/30" : ""}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">v{rel.version_name}</p>
                      <p className="text-[11px] text-slate-500">Code {rel.version_code} • {rel.min_android_version}</p>
                    </td>
                    <td className="px-4 py-3">
                      {rel.is_active ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          ACTIVE
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                          INACTIVE
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium">{formatSize(rel.file_size_bytes)}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void handleCopySha(rel)}
                        className="font-mono text-[11px] text-slate-600 hover:text-[#0b836c] flex items-center gap-1"
                      >
                        <span>{rel.sha256_checksum.slice(0, 10)}…</span>
                        {copiedId === rel.id ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">
                      <span className="inline-flex items-center gap-1">
                        <Download className="h-3 w-3 text-slate-400" />
                        {rel.download_count}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      {formatDate(rel.released_at || rel.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="রিলিজ নোট এডিট"
                          onClick={() => setEditing(rel)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        {rel.is_active ? (
                          <button
                            type="button"
                            disabled={busyId === rel.id}
                            title="নিষ্ক্রিয় করুন"
                            onClick={() => void handleReleaseAction(rel, "deactivate")}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold flex items-center gap-1"
                          >
                            <Power className="h-3 w-3" />
                            <span>বন্ধ</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busyId === rel.id}
                              title="পুনরায় সক্রিয় / রোলব্যাক করুন"
                              onClick={() => void handleReleaseAction(rel, "activate")}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[11px] font-bold flex items-center gap-1"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>সক্রিয়</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === rel.id}
                              title="মুছে ফেলুন"
                              onClick={() => void handleReleaseAction(rel, "delete")}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PWA Configuration Form */}
      {pwaConfig && (
        <form onSubmit={handleSavePwaConfig} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-4">
          <h2 className="text-sm font-extrabold text-slate-900">iOS PWA ও ডিস্ট্রিবিউশন কনফিগারেশন</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              { key: "enabled", label: "PWA সক্রিয়" },
              { key: "apk_distribution_enabled", label: "Android APK ডাউনলোড সক্রিয়" },
              { key: "show_ios_guide", label: "iOS ইনস্টল গাইড দেখান" },
              { key: "install_prompt_banner_enabled", label: "ইনস্টল ব্যানার সক্রিয়" },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(pwaConfig[item.key as keyof AdminPwaConfig])}
                  onChange={(e) =>
                    setPwaConfig({ ...pwaConfig, [item.key]: e.target.checked })
                  }
                />
                <span className="font-semibold text-slate-700">{item.label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">App Name (BN)</label>
              <input
                type="text"
                value={pwaConfig.app_name}
                onChange={(e) => setPwaConfig({ ...pwaConfig, app_name: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">App Name (EN)</label>
              <input
                type="text"
                value={pwaConfig.app_name_en}
                onChange={(e) => setPwaConfig({ ...pwaConfig, app_name_en: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Theme Color</label>
              <input
                type="text"
                value={pwaConfig.theme_color}
                onChange={(e) => setPwaConfig({ ...pwaConfig, theme_color: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Max APK MB (env ≤ {pwaConfig.env_max_apk_upload_mb})
              </label>
              <input
                type="number"
                min={10}
                max={pwaConfig.env_max_apk_upload_mb || 200}
                value={pwaConfig.max_apk_upload_mb}
                onChange={(e) =>
                  setPwaConfig({ ...pwaConfig, max_apk_upload_mb: Number(e.target.value) || 200 })
                }
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Android Install Guide (BN)</label>
              <textarea
                rows={2}
                value={pwaConfig.android_install_notes}
                onChange={(e) => setPwaConfig({ ...pwaConfig, android_install_notes: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">iOS Install Guide (BN)</label>
              <textarea
                rows={2}
                value={pwaConfig.ios_install_notes}
                onChange={(e) => setPwaConfig({ ...pwaConfig, ios_install_notes: e.target.value })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPwa}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2"
            >
              {savingPwa ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>PWA কনফিগারেশন সংরক্ষণ করুন</span>
            </button>
          </div>
        </form>
      )}

      {/* Edit Notes Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">রিলিজ সম্পাদনা: v{editing.version_name}</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              value={editing.version_name}
              onChange={(e) => setEditing({ ...editing, version_name: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              placeholder="Version Name"
            />
            <input
              type="text"
              value={editing.min_android_version}
              onChange={(e) => setEditing({ ...editing, min_android_version: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              placeholder="Min Android"
            />
            <textarea
              rows={3}
              value={editing.release_notes}
              onChange={(e) => setEditing({ ...editing, release_notes: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              placeholder="Release Notes (BN)"
            />
            <textarea
              rows={3}
              value={editing.release_notes_en}
              onChange={(e) => setEditing({ ...editing, release_notes_en: e.target.value })}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              placeholder="Release Notes (EN)"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEdit()}
                className="px-4 py-2 rounded-lg bg-[#0b836c] text-white text-xs font-bold"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
