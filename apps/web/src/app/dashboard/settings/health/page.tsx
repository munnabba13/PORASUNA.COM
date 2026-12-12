"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Server,
  Database,
  Zap,
  HardDrive,
  Cpu,
  ChevronRight,
  ExternalLink,
  Clock,
  Terminal,
  Play,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { getBackendOrigin, toBengaliDigits } from "@/components/dashboard/users/types";
import { CorePlatformNavTabs } from "@/components/dashboard/settings/CorePlatformNavTabs";

interface HealthData {
  status: string;
  database: string;
  redis: string;
  storage: string;
  db_latency_ms?: number;
  redis_latency_ms?: number;
  storage_latency_ms?: number;
  timestamp?: string;
}

interface FullDiagnosticData {
  deep: HealthData;
  readiness?: {
    status: string;
    healthy: boolean;
    dependencies: Record<string, string>;
    timestamp: string;
  };
  metrics?: {
    db_engine?: string;
    python_version?: string;
    django_version?: string;
    os_name?: string;
    outbox_pending?: number;
    outbox_failed?: number;
    disk_total_gb?: number;
    disk_free_gb?: number;
    disk_used_percent?: number;
  };
}

export default function SystemHealthDashboardPage() {
  const [healthData, setHealthData] = useState<HealthData | null>(null);
  const [diagnostics, setDiagnostics] = useState<FullDiagnosticData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [testingEndpoint, setTestingEndpoint] = useState<string | null>(null);
  const [endpointResponses, setEndpointResponses] = useState<Record<string, any>>({});
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(0);
  const [lastCheckTime, setLastCheckTime] = useState<string>("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const fetchHealthMetrics = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const readyRes: any = await apiClient.get("/health/ready").catch((err) => ({
        status: "unhealthy",
        database: "disconnected",
        redis: "disconnected",
        storage: "disconnected",
        error: err.message,
      }));

      const deepData: HealthData = readyRes.data || readyRes;
      setHealthData(deepData);

      const diagRes: any = await apiClient.get("/admin/system/health").catch(() => null);
      if (diagRes?.success && diagRes.data) {
        setDiagnostics(diagRes.data);
      }

      setLastCheckTime(new Date().toLocaleTimeString());
      if (!isSilent) {
        showToast("সিস্টেম হেলথ মেট্রিক্স সফলভাবে রিফ্রেশ করা হয়েছে।");
      }
    } catch {
      if (!isSilent) {
        showToast("হেলথ প্রোব রান করার সময় ত্রুটি ঘটেছে।");
      }
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealthMetrics();
  }, [fetchHealthMetrics]);

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (autoRefreshInterval > 0) {
      timerRef.current = setInterval(() => {
        fetchHealthMetrics(true);
      }, autoRefreshInterval * 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [autoRefreshInterval, fetchHealthMetrics]);

  const testSingleEndpoint = async (endpoint: string) => {
    setTestingEndpoint(endpoint);
    const start = performance.now();
    try {
      const res: any = await apiClient.get(endpoint);
      const latency = Math.round(performance.now() - start);
      setEndpointResponses((prev) => ({
        ...prev,
        [endpoint]: {
          success: true,
          status: 200,
          latency_ms: latency,
          data: res,
        },
      }));
    } catch (err: any) {
      const latency = Math.round(performance.now() - start);
      setEndpointResponses((prev) => ({
        ...prev,
        [endpoint]: {
          success: false,
          status: err?.status || 500,
          latency_ms: latency,
          error: err?.message || "Failed to connect",
        },
      }));
    } finally {
      setTestingEndpoint(null);
    }
  };

  const isHealthy = healthData?.status === "healthy";
  const dbConnected = healthData?.database === "connected";
  const redisConnected = healthData?.redis === "connected";
  const storageConnected = healthData?.storage === "connected";
  const outboxPending = diagnostics?.metrics?.outbox_pending ?? 0;
  const outboxFailed = diagnostics?.metrics?.outbox_failed ?? 0;

  return (
    <div className="space-y-5">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 border border-slate-700 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <Link href="/dashboard/settings" className="hover:text-[#0b836c]">কোর প্ল্যাটফর্ম</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-emerald-600">সিস্টেম ও সার্ভার হেলথ</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Activity className="w-6 h-6 text-emerald-600 shrink-0" />
            <span>সিস্টেম ও সার্ভার হেলথ মনিটর</span>
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            রিয়েল-টাইম ডিপ প্রোডাকশন হেলথ চেক (<code className="font-mono bg-gray-100 px-1 py-0.5 rounded text-[11px] text-emerald-700">/health/ready</code>) এবং ইনফ্রাস্ট্রাকচার মেট্রিক্স
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs gap-1.5">
            <Clock className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-gray-600 font-medium">অটো রিফ্রেশ:</span>
            <select
              value={autoRefreshInterval}
              onChange={(e) => setAutoRefreshInterval(Number(e.target.value))}
              className="bg-transparent font-bold text-emerald-700 focus:outline-none cursor-pointer"
            >
              <option value={0}>বন্ধ (Off)</option>
              <option value={5}>৫ সেকেন্ড</option>
              <option value={10}>১০ সেকেন্ড</option>
              <option value={30}>৩০ সেকেন্ড</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => fetchHealthMetrics(false)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>লাইভ প্রোব চালান</span>
          </button>


        </div>
      </div>

      {/* Unified Sub-Tabs */}
      <CorePlatformNavTabs />

      {/* Overall Status Hero Card */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border transition-all duration-300 shadow-sm ${
          isHealthy
            ? "bg-emerald-50/70 border-emerald-200"
            : "bg-rose-50/70 border-rose-200"
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div
              className={`p-3 rounded-2xl flex items-center justify-center shrink-0 ${
                isHealthy ? "bg-emerald-600 text-white shadow-md" : "bg-rose-600 text-white shadow-md"
              }`}
            >
              {isHealthy ? <CheckCircle2 className="w-7 h-7" /> : <AlertTriangle className="w-7 h-7" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-gray-900 tracking-tight">
                  {isHealthy ? "সকল সিস্টেম সম্পূর্ণ সচল ও স্বাস্থ্যবান" : "সতর্কতা: সিস্টেমে বিচ্ছিন্ন বা ত্রুটিপূর্ণ উপাদান রয়েছে"}
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider ${
                    isHealthy ? "bg-emerald-200 text-emerald-900" : "bg-rose-200 text-rose-900"
                  }`}
                >
                  {isHealthy ? "HEALTHY (200 OK)" : "UNHEALTHY (503)"}
                </span>
              </div>
              <p className="text-xs text-gray-600 mt-1">
                ডিপ প্রোডাকশন প্রোব: ডাটাবেস, রেডিস ক্যাশ এবং ফাইল স্টোরেজ যাচাই সম্পন্ন।
              </p>
            </div>
          </div>

          <div className="text-xs text-gray-500 font-mono self-end md:self-auto shrink-0">
            <div>সর্বশেষ পরীক্ষা: <span className="font-bold text-gray-800">{lastCheckTime || "এইমাত্র"}</span></div>
          </div>
        </div>
      </div>

      {/* Core Dependency Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
                  <Database className="w-4 h-4" />
                </div>
                <span className="font-bold text-xs text-gray-800">ডাটাবেস (Database)</span>
              </div>
              <span
                className={`flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  dbConnected ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${dbConnected ? "bg-emerald-500" : "bg-rose-500"}`} />
                {dbConnected ? "কানেক্টেড" : "বিচ্ছিন্ন"}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 leading-relaxed mb-3">
              কোর রিলেশনাল ডাটাবেস ও ACID ট্রানজ্যাকশন ইঞ্জিন।
            </p>
          </div>
          <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] font-mono text-gray-600">
            <span>ল্যাটেন্সি:</span>
            <span className="font-bold text-gray-900">
              {dbConnected && healthData?.db_latency_ms !== undefined ? `${healthData.db_latency_ms} ms` : "N/A"}
            </span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-rose-50 text-rose-600">
                  <Zap className="w-4 h-4" />
                </div>
                <span className="font-bold text-xs text-gray-800">ক্যাশ (Redis / Cache)</span>
              </div>
              <span
                className={`flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  redisConnected ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${redisConnected ? "bg-emerald-500" : "bg-rose-500"}`} />
                {redisConnected ? "কানেক্টেড" : "বিচ্ছিন্ন"}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 leading-relaxed mb-3">
              JWT ব্ল্যাকলিস্ট, ওটিপি রেট-লিমিটিং এবং ইন-মেমোরি ক্যাশ।
            </p>
          </div>
          <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] font-mono text-gray-600">
            <span>ল্যাটেন্সি:</span>
            <span className="font-bold text-gray-900">
              {redisConnected && healthData?.redis_latency_ms !== undefined ? `${healthData.redis_latency_ms} ms` : "N/A"}
            </span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                  <HardDrive className="w-4 h-4" />
                </div>
                <span className="font-bold text-xs text-gray-800">ই-বুক স্টোরেজ (Storage)</span>
              </div>
              <span
                className={`flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  storageConnected ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${storageConnected ? "bg-emerald-500" : "bg-rose-500"}`} />
                {storageConnected ? "কানেক্টেড" : "বিচ্ছিন্ন"}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 leading-relaxed mb-3">
              Cloudflare R2 / লোকাল মিডিয়া স্টোরেজ সংযোগ।
            </p>
          </div>
          <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] font-mono text-gray-600">
            <span>ল্যাটেন্সি:</span>
            <span className="font-bold text-gray-900">
              {storageConnected && healthData?.storage_latency_ms !== undefined ? `${healthData.storage_latency_ms} ms` : "N/A"}
            </span>
          </div>
        </div>

        <Link
          href="/dashboard/settings/outbox"
          className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm hover:border-purple-200 transition flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-purple-50 text-purple-600">
                  <Server className="w-4 h-4" />
                </div>
                <span className="font-bold text-xs text-gray-800">আউটবক্স কিউ (Outbox)</span>
              </div>
              <span
                className={`flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  outboxFailed > 0 ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${outboxFailed > 0 ? "bg-rose-500" : "bg-emerald-500"}`} />
                {outboxFailed > 0 ? `${toBengaliDigits(outboxFailed)} ব্যর্থ` : "স্বাভাবিক"}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 leading-relaxed mb-3">
              অ্যাসিঙ্ক্রোনাস SMS, ইমেইল ও পেমেন্ট ইভেন্ট ডিসপ্যাচার।
            </p>
          </div>
          <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] font-mono text-gray-600">
            <span>অপেক্ষমাণ:</span>
            <span className="font-bold text-purple-700">{toBengaliDigits(outboxPending)} টি</span>
          </div>
        </Link>
      </div>

      {/* Server Specifications */}
      <div className="bg-white rounded-xl border border-gray-100 p-5 shadow-sm">
        <h3 className="font-bold text-sm text-gray-900 mb-4 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-emerald-600" />
          <span>সার্ভার স্পেসিফিকেশন ও আর্কিটেকচার</span>
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div className="text-[11px] text-gray-500 font-medium">ডাটাবেস ইঞ্জিন</div>
            <div className="text-xs font-black text-gray-800 uppercase mt-1">
              {diagnostics?.metrics?.db_engine || "-"}
            </div>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div className="text-[11px] text-gray-500 font-medium">পাইথন ভার্সন</div>
            <div className="text-xs font-black text-gray-800 font-mono mt-1">
              {diagnostics?.metrics?.python_version ? `v${diagnostics.metrics.python_version}` : "-"}
            </div>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div className="text-[11px] text-gray-500 font-medium">ডিজাংগো ভার্সন</div>
            <div className="text-xs font-black text-gray-800 font-mono mt-1">
              {diagnostics?.metrics?.django_version ? `v${diagnostics.metrics.django_version}` : "-"}
            </div>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div className="text-[11px] text-gray-500 font-medium">সার্ভার ওএস</div>
            <div className="text-xs font-black text-gray-800 mt-1">
              {diagnostics?.metrics?.os_name || "-"}
            </div>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div className="text-[11px] text-gray-500 font-medium">ফ্রি ডিস্ক স্পেস</div>
            <div className="text-xs font-black text-emerald-600 font-mono mt-1">
              {diagnostics?.metrics?.disk_free_gb !== undefined ? `${diagnostics.metrics.disk_free_gb} GB` : "-"}
            </div>
          </div>

          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
            <div className="text-[11px] text-gray-500 font-medium">ডিস্ক ব্যবহার হার</div>
            <div className="text-xs font-black text-gray-800 font-mono mt-1">
              {diagnostics?.metrics?.disk_used_percent !== undefined ? `${diagnostics.metrics.disk_used_percent}%` : "-"}
            </div>
          </div>
        </div>
      </div>

      {/* Live Diagnostic Endpoint Tester */}
      <div className="bg-white rounded-xl border border-gray-100 p-5 shadow-sm">
        <div className="mb-4">
          <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-emerald-600" />
            <span>লাইভ ডিজাংগো হেলথ এন্ডপয়েন্ট প্রোব টেস্ট</span>
          </h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            সরাসরি ব্যাকএন্ডের হেলথ গেটওয়েতে রিকোয়েস্ট পাঠিয়ে লাইভ রেসপন্স যাচাই করুন
          </p>
        </div>

        <div className="space-y-3">
          {[
            { path: "/health/ready", desc: "Deep Production Readiness Probe" },
            { path: "/health/live", desc: "Process Liveness Probe" },
            { path: "/ready", desc: "Standard Readiness Probe" },
          ].map((probe) => {
            const resp = endpointResponses[probe.path];
            return (
              <div key={probe.path} className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 transition">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-blue-100 text-blue-800 font-mono">
                      GET
                    </span>
                    <span className="font-mono text-xs font-bold text-gray-800">/api/v1{probe.path}</span>
                    <span className="text-[11px] text-gray-500 hidden md:inline">({probe.desc})</span>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    {resp && (
                      <span
                        className={`text-[11px] font-mono font-bold ${
                          resp.success ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {resp.status} {resp.success ? "OK" : "ERR"} ({resp.latency_ms}ms)
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => testSingleEndpoint(probe.path)}
                      disabled={testingEndpoint === probe.path}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 transition disabled:opacity-50"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>রান করুন</span>
                    </button>
                  </div>
                </div>

                {resp && (
                  <pre
                    className={`mt-2.5 p-2.5 rounded-lg bg-slate-900 font-mono text-[11px] overflow-x-auto ${
                      resp.success ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {JSON.stringify(resp.success ? resp.data : { error: resp.error, status: resp.status }, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
