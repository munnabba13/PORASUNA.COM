"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Layers,
  Search,
  CheckCircle2,
  Clock,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  Plus,
  Trash2,
  Send,
  Eye,
  X,
  FileCode,
  AlertTriangle,
  Zap,
  RotateCcw,
  FileSpreadsheet,
} from "lucide-react";
import { apiClient, PaginationMeta } from "@/lib/api-client";
import { downloadServerCSV } from "@/lib/export-utils";
import { getBackendOrigin, toBengaliDigits } from "@/components/dashboard/users/types";
import { CorePlatformNavTabs } from "@/components/dashboard/settings/CorePlatformNavTabs";

export default function OutboxEventsPage() {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [eventTypeFilter, setEventTypeFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    page_size: 25,
    total: 0,
    total_pages: 1,
  });
  const [options, setOptions] = useState<{
    event_types: string[];
    counts: { total: number; pending: number; processing: number; dispatched: number; failed: number };
  }>({
    event_types: [],
    counts: { total: 0, pending: 0, processing: 0, dispatched: 0, failed: 0 },
  });

  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<any | null>(null);

  // Add Outbox Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newEvent, setNewEvent] = useState({
    event_type: "ORDER_PURCHASE_COMPLETED",
    payload: JSON.stringify(
      { order_number: "ORD-20261128-MANUAL", user_phone: "01700000001", payable_amount: "250.00" },
      null,
      2
    ),
    status: "PENDING",
  });
  const [jsonError, setJsonError] = useState<string | null>(null);

  // Confirm Modal (replaces native confirm())
  const [confirmAction, setConfirmAction] = useState<{
    mode: "dispatch_all" | "retry_failed" | "delete";
    id?: string;
    eventType?: string;
  } | null>(null);

  const showFeedback = useCallback((text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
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
      const res: any = await apiClient.get("/admin/outbox-events/options");
      if (res?.success && res.data) {
        setOptions({
          event_types: Array.from(new Set<string>(res.data.event_types || [])),
          counts: res.data.counts || { total: 0, pending: 0, processing: 0, dispatched: 0, failed: 0 },
        });
      }
    } catch {
      // ignore non-fatal
    }
  }, []);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (statusFilter !== "ALL") q.set("status", statusFilter);
      if (eventTypeFilter !== "ALL") q.set("event_type", eventTypeFilter);
      if (dateFilter !== "ALL") q.set("date_filter", dateFilter);
      q.set("page", String(page));
      q.set("page_size", "25");

      const res: any = await apiClient.get(`/admin/outbox-events?${q.toString()}`);
      if (res?.success && Array.isArray(res.data)) {
        setEvents(res.data);
        if (res.meta?.pagination) {
          setPagination(res.meta.pagination);
        }
      }
    } catch (err: any) {
      showFeedback(err?.message || "আউটবক্স ইভেন্ট লোড করতে সমস্যা হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, statusFilter, eventTypeFilter, dateFilter, page, showFeedback]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const refreshAll = () => {
    loadOptions();
    loadEvents();
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    let parsedPayload: any;
    try {
      parsedPayload = JSON.parse(newEvent.payload || "{}");
    } catch {
      setJsonError("পে-লোডটি সঠিক JSON ফরম্যাটে হতে হবে।");
      return;
    }
    setJsonError(null);

    setActionLoading("create_event");
    try {
      const res: any = await apiClient.post("/admin/outbox-events", {
        event_type: newEvent.event_type.trim(),
        payload: parsedPayload,
        status: newEvent.status,
      });
      if (res?.success) {
        showFeedback(res.data?.message || "আউটবক্স ইভেন্ট তৈরি হয়েছে।", "success");
        setShowAddModal(false);
        refreshAll();
      } else {
        showFeedback(res?.error?.message || "ইভেন্ট তৈরিতে সমস্যা হয়েছে।", "error");
      }
    } catch (err: any) {
      showFeedback(err?.message || "তৈরি ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDispatchSingle = async (eventId: string, eventType: string) => {
    setActionLoading(`dispatch_${eventId}`);
    try {
      const res: any = await apiClient.post(`/admin/outbox-events/${eventId}/dispatch`, {});
      if (res?.success) {
        showFeedback(
          res.data?.message || `ইভেন্ট '${eventType}' প্রেরিত হয়েছে।`,
          res.data?.success === false ? "error" : "success"
        );
        refreshAll();
      }
    } catch (err: any) {
      showFeedback(err?.message || "প্রেরণ ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRetrySingle = async (eventId: string) => {
    setActionLoading(`retry_${eventId}`);
    try {
      const res: any = await apiClient.post(`/admin/outbox-events/${eventId}/retry`, {});
      if (res?.success) {
        showFeedback(
          res.data?.message || "ইভেন্ট রিট্রাই সম্পন্ন হয়েছে।",
          res.data?.success === false ? "error" : "success"
        );
        refreshAll();
      }
    } catch (err: any) {
      showFeedback(err?.message || "রিট্রাই ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction) return;
    setActionLoading(confirmAction.mode);
    try {
      if (confirmAction.mode === "dispatch_all") {
        const res: any = await apiClient.post("/admin/outbox-events/dispatch-all", {});
        if (res?.success) {
          showFeedback(res.data?.message || "সকল অপেক্ষমাণ ইভেন্ট প্রেরিত হয়েছে।", "success");
        }
      } else if (confirmAction.mode === "retry_failed") {
        const res: any = await apiClient.post("/admin/outbox-events/retry-failed", {});
        if (res?.success) {
          showFeedback(res.data?.message || "ব্যর্থ ইভেন্ট রিট্রাই সম্পন্ন হয়েছে।", "success");
        }
      } else if (confirmAction.mode === "delete" && confirmAction.id) {
        const res: any = await apiClient.delete(`/admin/outbox-events/${confirmAction.id}`);
        if (res?.success) {
          showFeedback(res.data?.message || "আউটবক্স ইভেন্ট মুছে ফেলা হয়েছে।", "success");
        }
      }
      setConfirmAction(null);
      refreshAll();
    } catch (err: any) {
      showFeedback(err?.message || "অপারেশন ব্যর্থ হয়েছে।", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportCSV = async () => {
    try {
      const q = new URLSearchParams();
      if (appliedSearch.trim()) q.set("search", appliedSearch.trim());
      if (statusFilter !== "ALL") q.set("status", statusFilter);
      if (eventTypeFilter !== "ALL") q.set("event_type", eventTypeFilter);
      if (dateFilter !== "ALL") q.set("date_filter", dateFilter);
      await downloadServerCSV(`/admin/outbox-events/export.csv?${q.toString()}`, "outbox_events.csv");
      showFeedback("আউটবক্স CSV ফাইল ডাউনলোড হয়েছে।", "success");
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
            <span className="text-purple-600">আউটবক্স ট্রানজ্যাকশন ইভেন্টস</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Layers className="w-6 h-6 text-purple-600 shrink-0" />
            <span>আউটবক্স ট্রানজ্যাকশন ইভেন্টস</span>
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            অ্যাসিঙ্ক্রোনাস ইভেন্ট পাবলিশিং ও রিলায়েবল মেসেজিং কিউ (At-Least-Once Delivery)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={refreshAll}
            className="p-2 border border-gray-200 text-gray-600 hover:text-purple-600 rounded-lg transition"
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
          {options.counts.failed > 0 && (
            <button
              type="button"
              onClick={() => setConfirmAction({ mode: "retry_failed" })}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-lg transition inline-flex items-center gap-1.5 shadow-sm"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ব্যর্থ রিট্রাই ({toBengaliDigits(options.counts.failed)})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmAction({ mode: "dispatch_all" })}
            disabled={options.counts.pending === 0}
            className="px-3.5 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold text-xs rounded-lg transition inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>সকল প্রেরণ ({toBengaliDigits(options.counts.pending)})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setJsonError(null);
              setShowAddModal(true);
            }}
            className="px-3.5 py-2 bg-[#0b836c] hover:bg-[#086956] text-white font-semibold text-xs rounded-lg transition inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>ইভেন্ট যোগ</span>
          </button>

        </div>
      </div>

      {/* KPI Cards (DB-wide) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">মোট ইভেন্ট</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{toBengaliDigits(options.counts.total)} টি</p>
            <span className="text-xs text-purple-600 font-medium">ট্রানজ্যাকশন রেজিস্ট্রি</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">অপেক্ষমাণ (Pending)</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{toBengaliDigits(options.counts.pending)} টি</p>
            <span className="text-xs text-amber-600 font-medium">প্রক্রিয়াকরণ বাকি</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">প্রেরিত (Dispatched)</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{toBengaliDigits(options.counts.dispatched)} টি</p>
            <span className="text-xs text-emerald-600 font-medium">ডেলিভারি সম্পন্ন</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">ব্যর্থ (Failed)</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">{toBengaliDigits(options.counts.failed)} টি</p>
            <span className="text-xs text-rose-600 font-medium">রিট্রাই প্রয়োজন</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Unified Sub-Tabs */}
      <CorePlatformNavTabs />

      {/* Main Table Card */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        {/* Filters */}
        <div className="p-4 border-b border-gray-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="ইভেন্ট টাইপ, আইডি বা এরর লগ খুঁজুন..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {options.event_types.length > 0 && (
                <select
                  value={eventTypeFilter}
                  onChange={(e) => {
                    setPage(1);
                    setEventTypeFilter(e.target.value);
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs border border-gray-200 bg-white focus:outline-none focus:border-purple-500 font-mono"
                >
                  <option value="ALL">সকল ইভেন্ট টাইপ</option>
                  {options.event_types.map((et) => (
                    <option key={et} value={et}>{et}</option>
                  ))}
                </select>
              )}
              <span className="text-xs font-semibold text-gray-500">
                মোট <strong className="text-gray-900">{toBengaliDigits(pagination.total)}</strong> টি
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100 text-xs">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
              <span className="text-[11px] text-gray-400 font-semibold mr-1 shrink-0">স্ট্যাটাস:</span>
              {[
                { id: "ALL", label: "সকল" },
                { id: "PENDING", label: "অপেক্ষমাণ" },
                { id: "PROCESSING", label: "প্রক্রিয়াধীন" },
                { id: "DISPATCHED", label: "প্রেরিত" },
                { id: "FAILED", label: "ব্যর্থ" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setStatusFilter(s.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition ${
                    statusFilter === s.id
                      ? "bg-purple-100 text-purple-800 font-bold"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
              <span className="text-[11px] text-gray-400 font-semibold mr-1 shrink-0">তারিখ:</span>
              {[
                { id: "ALL", label: "সব" },
                { id: "today", label: "আজ" },
                { id: "last_7_days", label: "৭ দিন" },
                { id: "this_month", label: "এ মাস" },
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
                      ? "bg-gray-200 text-gray-900 font-bold"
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
          ) : events.length === 0 ? (
            <div className="py-10 text-center text-gray-400 text-xs">কোনো আউটবক্স ইভেন্ট পাওয়া যায়নি।</div>
          ) : (
            events.map((e) => (
              <div key={e.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono font-bold text-xs text-gray-900 break-all">{e.event_type}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      e.status === "DISPATCHED"
                        ? "bg-emerald-100 text-emerald-800"
                        : e.status === "PENDING"
                        ? "bg-amber-100 text-amber-800"
                        : e.status === "PROCESSING"
                        ? "bg-blue-100 text-blue-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {e.status}
                  </span>
                </div>
                <p className="text-xs text-gray-600 truncate">{e.payload_summary || JSON.stringify(e.payload)}</p>
                <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1">
                  <span>রিট্রাই: {toBengaliDigits(e.retry_count)} • {e.created_at}</span>
                  <div className="flex items-center gap-1">
                    {e.status === "PENDING" && (
                      <button
                        type="button"
                        onClick={() => handleDispatchSingle(e.id, e.event_type)}
                        className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-md"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(e.status === "FAILED" || e.status === "PROCESSING") && (
                      <button
                        type="button"
                        onClick={() => handleRetrySingle(e.id)}
                        className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-md"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(e)}
                      className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-md"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction({ mode: "delete", id: e.id, eventType: e.event_type })}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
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
                <th className="py-3.5 px-4">ইভেন্ট টাইপ</th>
                <th className="py-3.5 px-4">পে-লোড সারসংক্ষেপ</th>
                <th className="py-3.5 px-4">স্ট্যাটাস</th>
                <th className="py-3.5 px-4 text-center">রিট্রাই</th>
                <th className="py-3.5 px-4">প্রেরণের সময়</th>
                <th className="py-3.5 px-4">তৈরির তারিখ</th>
                <th className="py-3.5 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-400">লোড হচ্ছে...</td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-400">
                    কোনো আউটবক্স ট্রানজ্যাকশন ইভেন্ট পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                events.map((e) => (
                  <tr key={e.id} className="hover:bg-gray-50/70 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-gray-900">{e.event_type}</td>
                    <td className="py-3.5 px-4 text-gray-600 max-w-[240px] truncate" title={e.payload_summary}>
                      {e.payload_summary || JSON.stringify(e.payload)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          e.status === "DISPATCHED"
                            ? "bg-emerald-100 text-emerald-800"
                            : e.status === "PENDING"
                            ? "bg-amber-100 text-amber-800"
                            : e.status === "PROCESSING"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {e.status_display || e.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono font-semibold">
                      {toBengaliDigits(e.retry_count)}
                    </td>
                    <td className="py-3.5 px-4 text-gray-500 font-mono text-[11px]">{e.dispatched_at}</td>
                    <td className="py-3.5 px-4 text-gray-500 font-mono text-[11px]">{e.created_at}</td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        {e.status === "PENDING" && (
                          <button
                            type="button"
                            onClick={() => handleDispatchSingle(e.id, e.event_type)}
                            disabled={actionLoading === `dispatch_${e.id}`}
                            className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-lg transition"
                            title="এখনই প্রেরণ করুন"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {(e.status === "FAILED" || e.status === "PROCESSING") && (
                          <button
                            type="button"
                            onClick={() => handleRetrySingle(e.id)}
                            disabled={actionLoading === `retry_${e.id}`}
                            className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition"
                            title="পুনরায় চেষ্টা করুন (Retry)"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(e)}
                          className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition"
                          title="পে-লোড দেখুন"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ mode: "delete", id: e.id, eventType: e.event_type })}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          title="ইভেন্ট মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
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
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2 text-gray-900 font-bold">
                <FileCode className="w-5 h-5 text-purple-600" />
                <h3 className="text-base">আউটবক্স ইভেন্ট পে-লোড</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-2 gap-2 p-3 bg-gray-50 rounded-xl">
                <div>
                  <span className="text-gray-400 text-[10px] uppercase">ইভেন্ট টাইপ</span>
                  <p className="font-bold text-gray-900 font-mono break-all">{selectedEvent.event_type}</p>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] uppercase">স্ট্যাটাস</span>
                  <p className="font-semibold text-purple-600">{selectedEvent.status_display}</p>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] uppercase">তৈরি</span>
                  <p className="font-mono text-gray-600">{selectedEvent.created_at}</p>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] uppercase">প্রেরণ</span>
                  <p className="font-mono text-gray-600">{selectedEvent.dispatched_at}</p>
                </div>
              </div>

              <div>
                <span className="font-semibold text-gray-700 block mb-1">Payload (JSON):</span>
                <pre className="p-3 bg-slate-900 text-emerald-400 rounded-xl font-mono text-[11px] overflow-x-auto max-h-60">
                  {JSON.stringify(selectedEvent.payload, null, 2)}
                </pre>
              </div>

              {selectedEvent.error_log && (
                <div className="p-2.5 bg-rose-50 text-rose-700 rounded-lg font-mono text-[11px]">
                  Error Log: {selectedEvent.error_log}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-100 mt-4">
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-lg text-xs transition"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Outbox Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2 text-gray-900 font-bold">
                <Layers className="w-5 h-5 text-purple-600" />
                <h3 className="text-base">আউটবক্স ট্রানজ্যাকশন ইভেন্ট তৈরি করুন</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">ইভেন্ট টাইপ *</label>
                <select
                  value={newEvent.event_type}
                  onChange={(e) => setNewEvent({ ...newEvent, event_type: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-purple-500 font-mono"
                  required
                >
                  <option value="ORDER_PURCHASE_COMPLETED">ORDER_PURCHASE_COMPLETED</option>
                  <option value="ORDER_REFUND_COMPLETED">ORDER_REFUND_COMPLETED</option>
                  <option value="USER_DEVICE_SWAPPED">USER_DEVICE_SWAPPED</option>
                  <option value="SMS_OTP_REQUESTED">SMS_OTP_REQUESTED</option>
                  <option value="CAPI_PURCHASE_DISPATCH">CAPI_PURCHASE_DISPATCH</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">ইভেন্ট পে-লোড (JSON) *</label>
                <textarea
                  rows={4}
                  value={newEvent.payload}
                  onChange={(e) => {
                    setNewEvent({ ...newEvent, payload: e.target.value });
                    if (jsonError) setJsonError(null);
                  }}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg font-mono focus:outline-none focus:border-purple-500"
                  required
                />
                {jsonError && <p className="text-[11px] text-rose-600 font-semibold mt-1">{jsonError}</p>}
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">স্ট্যাটাস</label>
                <select
                  value={newEvent.status}
                  onChange={(e) => setNewEvent({ ...newEvent, status: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-purple-500"
                >
                  <option value="PENDING">অপেক্ষমাণ (Pending Dispatch)</option>
                  <option value="DISPATCHED">প্রেরিত (Successfully Dispatched)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-gray-200 text-gray-600 hover:bg-gray-50 rounded-lg transition"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "create_event"}
                  className="px-5 py-2 bg-[#0b836c] hover:bg-[#075e59] text-white font-semibold rounded-lg transition disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  {actionLoading === "create_event" ? "তৈরি হচ্ছে..." : "ইভেন্ট সংরক্ষণ করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-purple-600">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-gray-900">
                {confirmAction.mode === "dispatch_all"
                  ? "সকল অপেক্ষমাণ ইভেন্ট প্রেরণ?"
                  : confirmAction.mode === "retry_failed"
                  ? "ব্যর্থ ইভেন্ট রিট্রাই করবেন?"
                  : "আউটবক্স ইভেন্ট মুছবেন?"}
              </h3>
            </div>
            <p className="text-xs text-gray-600">
              {confirmAction.mode === "dispatch_all"
                ? "সকল Pending আউটবক্স ইভেন্ট এখনই প্রসেস ও প্রেরণ করা হবে।"
                : confirmAction.mode === "retry_failed"
                ? "সকল ব্যর্থ/আটকে থাকা ইভেন্ট পুনরায় প্রসেস করা হবে।"
                : `ইভেন্ট '${confirmAction.eventType}' স্থায়ীভাবে মুছে ফেলা হবে।`}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 border border-gray-200 text-gray-600 rounded-lg text-xs font-semibold"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={executeConfirmAction}
                disabled={Boolean(actionLoading)}
                className={`px-4 py-2 text-white rounded-lg text-xs font-semibold disabled:opacity-50 ${
                  confirmAction.mode === "delete" ? "bg-rose-600 hover:bg-rose-700" : "bg-[#0b836c] hover:bg-[#075e59]"
                }`}
              >
                {actionLoading ? "প্রক্রিয়াধীন..." : "নিশ্চিত করুন"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
