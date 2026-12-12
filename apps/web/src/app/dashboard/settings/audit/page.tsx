"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ShieldAlert,
  Search,
  Lock,
  ChevronRight,
  ChevronLeft,
  Eye,
  CheckCircle2,
  Database,
  RefreshCw,
  ExternalLink,
  X,
  FileCode,
  FileSpreadsheet,
  Printer,
  AlertTriangle,
} from "lucide-react";
import { apiClient, PaginationMeta } from "@/lib/api-client";
import { downloadServerCSV, triggerPrintReport } from "@/lib/export-utils";
import { getBackendOrigin, toBengaliDigits } from "@/components/dashboard/users/types";
import { CorePlatformNavTabs } from "@/components/dashboard/settings/CorePlatformNavTabs";

export default function SecurityAuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [resourceFilter, setResourceFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });
  const [options, setOptions] = useState<{
    actions: string[];
    resource_types: string[];
    counts: { total: number; today: number; unique_actions: number; unique_resources: number };
  }>({
    actions: [],
    resource_types: [],
    counts: { total: 0, today: 0, unique_actions: 0, unique_resources: 0 },
  });
  const [selectedLog, setSelectedLog] = useState<any | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showFeedback = useCallback((text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== appliedSearch) {
        setPage(1);
        setAppliedSearch(searchInput);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, appliedSearch]);

  const loadOptions = useCallback(async () => {
    try {
      const res: any = await apiClient.get("/admin/audit-logs/options");
      if (res?.success && res.data) {
        setOptions({
          actions: res.data.actions || [],
          resource_types: res.data.resource_types || [],
          counts: res.data.counts || { total: 0, today: 0, unique_actions: 0, unique_resources: 0 },
        });
      }
    } catch {
      // ignore non-fatal
    }
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (actionFilter !== "ALL") q.set("action", actionFilter);
      if (resourceFilter !== "ALL") q.set("resource_type", resourceFilter);
      if (dateFilter !== "ALL") q.set("date_filter", dateFilter);
      q.set("page", String(page));
      q.set("page_size", "25");

      const res: any = await apiClient.get(`/admin/audit-logs?${q.toString()}`);
      if (res?.success && Array.isArray(res.data)) {
        setLogs(res.data);
        if (res.meta?.pagination) {
          setPagination(res.meta.pagination);
        }
      }
    } catch (err: any) {
      showFeedback(err?.message || "অডিট লগ লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, actionFilter, resourceFilter, dateFilter, page, showFeedback]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleExportCSV = async () => {
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (actionFilter !== "ALL") q.set("action", actionFilter);
      if (resourceFilter !== "ALL") q.set("resource_type", resourceFilter);
      if (dateFilter !== "ALL") q.set("date_filter", dateFilter);
      await downloadServerCSV(`/admin/audit-logs/export.csv?${q.toString()}`, "audit_logs.csv");
      showFeedback("অডিট লগ CSV ফাইল ডাউনলোড হয়েছে।", "success");
    } catch (err: any) {
      showFeedback(err?.message || "CSV ডাউনলোড ব্যর্থ হয়েছে।", "error");
    }
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 text-xs font-semibold ${
            feedback.type === "error" ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"
          }`}
        >
          {feedback.type === "error" ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white p-4 sm:p-6 rounded-xl border border-gray-100 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-[#0b836c]">কন্ট্রোল প্যানেল</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <Link href="/dashboard/settings" className="hover:text-[#0b836c]">কোর প্ল্যাটফর্ম</Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-rose-600">সিকিউরিটি ও অডিট লগ</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0" />
            <span>সিকিউরিটি ও অডিট লগ রেজিস্ট্রি</span>
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            প্ল্যাটফর্মের প্রতিটি সংবেদনশীল ক্রিয়াকলাপ, সেটিং পরিবর্তন ও পারমিশন আপডেটের অপরিবর্তনীয় অডিট লগ
          </p>
        </div>

        <div className="print:hidden flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              loadOptions();
              loadLogs();
            }}
            className="p-2 border border-gray-200 text-gray-600 hover:text-rose-600 rounded-lg transition"
            title="রিফ্রেশ"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3 py-2 border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => triggerPrintReport()}
            className="px-3 py-2 border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>প্রিন্ট</span>
          </button>

        </div>
      </div>

      {/* KPI Cards (DB-wide) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">মোট অডিট রেকর্ড</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{toBengaliDigits(options.counts.total)} টি</p>
            <span className="text-xs text-emerald-600 font-medium">
              আজকের লগ: {toBengaliDigits(options.counts.today)} টি
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">অ্যাকশন ক্যাটাগরি</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">
              {toBengaliDigits(options.counts.unique_actions)} টি
            </p>
            <span className="text-xs text-amber-600 font-medium">
              রিসোর্স টাইপ: {toBengaliDigits(options.counts.unique_resources)} টি
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">ফিল্টার ফলাফল</p>
            <p className="text-2xl font-bold text-purple-600 mt-1">{toBengaliDigits(pagination.total)} টি</p>
            <span className="text-xs text-purple-600 font-medium">অপরিবর্তনীয় অডিট ট্রেইল</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Unified Sub-Tabs */}
      <CorePlatformNavTabs />

      {/* Main Table & Cards */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        {/* Filters */}
        <div className="print:hidden p-4 border-b border-gray-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="অ্যাকশন, অ্যাক্টর, রিসোর্স বা আইপি দিয়ে খুঁজুন..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-rose-500"
              />
            </div>

            <span className="text-xs font-semibold text-gray-500">
              মোট <strong className="text-gray-900">{toBengaliDigits(pagination.total)}</strong> টি রেকর্ড
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100 text-xs">
            {options.actions.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-gray-400 font-semibold">অ্যাকশন:</span>
                <select
                  value={actionFilter}
                  onChange={(e) => {
                    setPage(1);
                    setActionFilter(e.target.value);
                  }}
                  className="px-2.5 py-1 rounded-lg text-[11px] border border-gray-200 bg-white focus:outline-none focus:border-rose-500"
                >
                  <option value="ALL">সকল অ্যাকশন</option>
                  {options.actions.map((act) => (
                    <option key={act} value={act}>{act}</option>
                  ))}
                </select>
              </div>
            )}

            {options.resource_types.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-gray-400 font-semibold">রিসোর্স:</span>
                <select
                  value={resourceFilter}
                  onChange={(e) => {
                    setPage(1);
                    setResourceFilter(e.target.value);
                  }}
                  className="px-2.5 py-1 rounded-lg text-[11px] border border-gray-200 bg-white focus:outline-none focus:border-rose-500"
                >
                  <option value="ALL">সকল রিসোর্স</option>
                  {options.resource_types.map((rt) => (
                    <option key={rt} value={rt}>{rt}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
              <span className="text-[11px] text-gray-400 font-semibold mr-1 shrink-0">তারিখ:</span>
              {[
                { id: "ALL", label: "সব" },
                { id: "today", label: "আজ" },
                { id: "last_7_days", label: "৭ দিন" },
                { id: "this_month", label: "এ মাস" },
                { id: "this_year", label: "এ বছর" },
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setDateFilter(d.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition ${
                    dateFilter === d.id
                      ? "bg-rose-100 text-rose-800 font-bold"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-gray-100">
          {loading ? (
            <div className="py-10 text-center text-gray-400 text-xs">লোড হচ্ছে...</div>
          ) : logs.length === 0 ? (
            <div className="py-10 text-center text-gray-400 text-xs">কোনো অডিট লগ পাওয়া যায়নি।</div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded font-mono font-bold text-[11px] bg-slate-100 text-slate-800 break-all">
                    {l.action}
                  </span>
                  <span className="font-mono text-[10px] text-gray-400 shrink-0">{l.created_at}</span>
                </div>
                <div className="text-xs">
                  <span className="font-semibold text-gray-900">{l.actor_name}</span>
                  {l.actor_email && <span className="text-gray-400 ml-1.5 font-mono text-[11px]">({l.actor_email})</span>}
                </div>
                <div className="flex items-center justify-between text-[11px] text-gray-500 font-mono pt-1">
                  <span className="truncate max-w-[200px]">{l.resource_type}: {l.resource_id}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedLog(l)}
                    className="px-2.5 py-1 bg-gray-100 text-gray-700 rounded-md font-semibold inline-flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3" />
                    <span>ভিউ</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-600">
            <thead className="bg-gray-50/75 border-b border-gray-100 text-[11px] font-semibold text-gray-500 uppercase">
              <tr>
                <th className="py-3.5 px-4">সময় (Created At)</th>
                <th className="py-3.5 px-4">অ্যাক্টর (Actor)</th>
                <th className="py-3.5 px-4">অ্যাকশন (Action)</th>
                <th className="py-3.5 px-4">টার্গেট রিসোর্স</th>
                <th className="py-3.5 px-4">আইপি অ্যাড্রেস</th>
                <th className="print:hidden py-3.5 px-4 text-right">বিস্তারিত</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-gray-400">লোড হচ্ছে...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-gray-400">
                    কোনো সিকিউরিটি ও অডিট লগ রেকর্ড পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-gray-50/70 transition">
                    <td className="py-3 px-4 font-mono text-[11px] text-gray-500 whitespace-nowrap">{l.created_at}</td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-gray-800 block">{l.actor_name}</span>
                      {l.actor_email && (
                        <span className="text-[10px] text-gray-400 block font-mono">{l.actor_email}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded font-mono font-bold text-[11px] bg-slate-100 text-slate-800">
                        {l.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-gray-700">
                      {l.resource_type} ({l.resource_id})
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-gray-500">{l.ip_address}</td>
                    <td className="print:hidden py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(l)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md font-semibold text-[11px] transition"
                      >
                        <Eye className="w-3 h-3" />
                        <span>ভিউ</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="print:hidden px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <span>
            পৃষ্ঠা {toBengaliDigits(pagination.page)} / {toBengaliDigits(pagination.total_pages)}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>পূর্ববর্তী</span>
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.total_pages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <span>পরবর্তী</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Payload Modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2 text-gray-900 font-bold">
                <FileCode className="w-5 h-5 text-rose-600" />
                <h3 className="text-base">অডিট লগ বিস্তারিত পে-লোড</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-2 gap-2 p-3 bg-gray-50 rounded-xl">
                <div>
                  <span className="text-gray-400 text-[10px] uppercase">অ্যাকশন</span>
                  <p className="font-bold text-gray-900 font-mono break-all">{selectedLog.action}</p>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] uppercase">রিসোর্স</span>
                  <p className="font-bold text-gray-900 font-mono break-all">
                    {selectedLog.resource_type}:{selectedLog.resource_id}
                  </p>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] uppercase">অ্যাক্টর</span>
                  <p className="font-medium text-gray-800">{selectedLog.actor_name}</p>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] uppercase">আইপি অ্যাড্রেস</span>
                  <p className="font-mono text-gray-800">{selectedLog.ip_address}</p>
                </div>
              </div>

              <div>
                <span className="font-semibold text-gray-700 block mb-1">Payload (JSON):</span>
                <pre className="p-3 bg-slate-900 text-emerald-400 rounded-xl font-mono text-[11px] overflow-x-auto max-h-60">
                  {JSON.stringify(selectedLog.payload, null, 2)}
                </pre>
              </div>

              <div className="pt-2 text-[11px] text-gray-400 font-mono truncate" title={selectedLog.user_agent}>
                User Agent: {selectedLog.user_agent || "None"}
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-100 mt-4">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg text-xs transition"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
