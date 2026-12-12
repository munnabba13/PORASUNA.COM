"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Smartphone,
  Lock,
  Unlock,
  RotateCcw,
  Trash2,
  RefreshCw,
  ExternalLink,
  Key,
  Shield,
  Users as UsersIcon,
  Briefcase,
  CheckCircle2,
  XCircle,
  LogOut,
  KeyRound,
  ShieldAlert,
  Search,
  Laptop,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  DeviceItem,
  RoleOption,
  GroupOption,
  StaffProfileItem,
  SessionItem,
  OtpLogItem,
  ResetAuditItem,
  formatBengaliDate,
} from "./types";

/* ============================================================================
 * TAB 2: REAL REGISTERED DRM DEVICES (Fetched from /admin/devices)
 * ============================================================================ */
export function DevicesTab({
  onFeedback,
  onRefreshParent,
}: {
  onFeedback: (text: string, type: "success" | "error") => void;
  onRefreshParent: () => void;
}) {
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const loadDevices = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (search.trim()) q.set("search", search.trim());
      if (statusFilter === "ACTIVE") q.set("is_active", "true");
      if (statusFilter === "LOCKED") q.set("is_active", "false");
      const res: any = await apiClient.get(
        `/admin/devices${q.toString() ? `?${q.toString()}` : ""}`
      );
      if (res?.success && res.data) {
        setDevices(res.data.devices || []);
      }
    } catch (err: any) {
      onFeedback(err?.message || "ডিভাইস লোড ব্যর্থ হয়েছে।", "error");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, onFeedback]);

  useEffect(() => {
    loadDevices();
  }, [statusFilter]);

  const handleToggle = async (deviceId: string) => {
    try {
      const res: any = await apiClient.post(
        `/admin/devices/${deviceId}/toggle-active`
      );
      if (res?.success) {
        onFeedback(res.data?.message || "ডিভাইস স্ট্যাটাস আপডেট হয়েছে।", "success");
        loadDevices();
        onRefreshParent();
      }
    } catch (err: any) {
      onFeedback(err?.message || "অপারেশন ব্যর্থ হয়েছে।", "error");
    }
  };

  const handleResetUserDevices = async (userId: string, email: string) => {
    const reason = prompt(
      `'${email}' এর সকল ডিভাইস রিসেট করার কারণ লিখুন:`,
      "Admin Support Device Reset"
    );
    if (reason === null) return;
    try {
      const res: any = await apiClient.post(
        `/admin/users/${userId}/reset-devices`,
        { reason: reason.trim() || "Admin Support Device Reset" }
      );
      if (res?.success) {
        onFeedback("ডিভাইস রিসেট ও অডিট লগ সফল হয়েছে!", "success");
        loadDevices();
        onRefreshParent();
      }
    } catch (err: any) {
      onFeedback(err?.message || "রিসেট ব্যর্থ হয়েছে।", "error");
    }
  };

  const handleDelete = async (deviceId: string) => {
    if (!confirm("ডিভাইসটি স্থায়ীভাবে বিচ্ছিন্ন করতে চান?")) return;
    try {
      const res: any = await apiClient.delete(`/admin/devices/${deviceId}`);
      if (res?.success) {
        onFeedback("ডিভাইস বিচ্ছিন্ন করা হয়েছে।", "success");
        loadDevices();
        onRefreshParent();
      }
    } catch (err: any) {
      onFeedback(err?.message || "ডিলিট ব্যর্থ হয়েছে।", "error");
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="font-bold text-sm sm:text-base text-slate-800 flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
            <span>নিবন্ধিত DRM ডিভাইসসমূহ (Live Hardware Bindings)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            স্মার্ট ২-ডিভাইস লক পলিসি (১ ইউজার = সর্বোচ্চ ২ ডিভাইস)। প্রতিটি ডিভাইস আলাদাভাবে লক/আনলক বা রিসেট করুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadDevices}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>রিফ্রেশ</span>
          </button>
          <Link
            href="/dashboard/users/devices"
            className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 text-xs font-bold flex items-center gap-1"
          >
            <span>পূর্ণ ডিভাইস প্যানেল</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadDevices();
          }}
          className="relative w-full sm:w-80 flex items-center gap-2"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ইউজার, ডিভাইস নাম, আইপি বা ফিঙ্গারপ্রিন্ট..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 sm:py-1.5 text-sm sm:text-xs border border-slate-200 rounded-lg bg-slate-50/50"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-2 sm:py-1.5 bg-[#0b836c] hover:bg-[#075e59] text-white text-xs font-bold rounded-lg shrink-0 whitespace-nowrap cursor-pointer"
          >
            খুঁজুন
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(["ALL", "ACTIVE", "LOCKED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 sm:py-1 rounded-lg font-semibold transition cursor-pointer ${
                statusFilter === st
                  ? "bg-[#0b836c] text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {st === "ALL" ? "সকল" : st === "ACTIVE" ? "সক্রিয়" : "লকড"}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-slate-400 text-xs">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#0b836c]" />
          ডিভাইস তথ্য লোড হচ্ছে...
        </div>
      ) : devices.length === 0 ? (
        <div className="py-10 text-center text-slate-400 text-xs">
          কোনো নিবন্ধিত ডিভাইস পাওয়া যায়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {devices.map((d) => (
            <div
              key={d.id}
              className="p-4 rounded-xl border border-slate-200 hover:border-blue-300 transition bg-slate-50/40 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      d.is_active
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-rose-50 text-rose-700 border-rose-200"
                    }`}
                  >
                    {d.is_active ? "ACTIVE • Slot " : "LOCKED • Slot "}
                    {d.slot_number}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200/70 text-slate-700 flex items-center gap-1">
                    <Laptop className="w-3 h-3" />
                    {d.device_type}
                  </span>
                </div>

                <div>
                  <h4 className="font-bold text-xs text-slate-900">
                    {d.device_name}
                  </h4>
                  <p className="text-[11px] font-semibold text-slate-700 mt-0.5">
                    {d.user_name}
                  </p>
                  <p className="text-[11px] text-blue-600 font-mono truncate">
                    {d.user_email}
                  </p>
                </div>

                <div className="text-[10px] text-slate-500 font-mono space-y-0.5 bg-white p-2 rounded-lg border border-slate-100">
                  <p className="truncate" title={d.device_fingerprint}>
                    FP: {d.device_fingerprint}
                  </p>
                  <p>
                    IP: {d.ip_address} • {formatBengaliDate(d.last_active_at)}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggle(d.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition ${
                    d.is_active
                      ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                      : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                  }`}
                >
                  {d.is_active ? (
                    <>
                      <Lock className="w-3 h-3" />
                      <span>লক</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3 h-3" />
                      <span>আনলক</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleResetUserDevices(d.user_id, d.user_email)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2] hover:bg-[#d2ede7] flex items-center gap-1 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>রিসেট</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(d.id)}
                  className="p-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 transition"
                  title="ডিভাইস মুছে ফেলুন"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * TAB 3: LIVE SYSTEM ROLES & DJANGO GROUPS
 * ============================================================================ */
export function RolesGroupsTab({
  roles,
  groups,
  onRefresh,
}: {
  roles: RoleOption[];
  groups: GroupOption[];
  onRefresh: () => void;
}) {
  return (
    <div className="space-y-5">
      {/* System Roles Section */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-slate-800 flex items-center gap-2">
              <Key className="w-4 h-4 text-purple-600 shrink-0" />
              <span>সিস্টেম ভূমিকাসমূহ (System Roles — {roles.length}টি)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ডাটাবেজে সংরক্ষিত রোলসমূহ ও প্রতিটি রোলে বরাদ্দকৃত ব্যবহারকারী সংখ্যা
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>রিফ্রেশ</span>
            </button>
            <Link
              href="/dashboard/users/system-roles"
              className="px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 text-xs font-bold flex items-center gap-1"
            >
              <span>রোল ম্যানেজ করুন</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            <Link
              href="/dashboard/users/roles"
              className="px-3 py-1.5 rounded-lg bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2] hover:bg-[#d2ede7] text-xs font-bold flex items-center gap-1"
            >
              <span>রোল বরাদ্দসমূহ</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {roles.map((r) => (
            <div
              key={r.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-purple-300 transition flex flex-col justify-between space-y-2.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-black bg-purple-100 text-purple-700 font-mono">
                    {r.id}
                  </span>
                  {r.is_system_role && (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                      System
                    </span>
                  )}
                </div>
                <h4 className="font-bold text-xs text-slate-900 mt-2">
                  {r.name}
                </h4>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                  {r.description || "কাস্টম প্ল্যাটফর্ম ভূমিকা"}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
                <span className="text-slate-500">বরাদ্দকৃত ইউজার:</span>
                <span className="font-bold text-purple-700">
                  {r.users_count} জন
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Django Permission Groups Section */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-slate-800 flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-600" />
              <span>দল ও পারমিশনসমূহ (Django Groups — {groups.length}টি)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              গ্রানুলার Django Permission গ্রুপসমূহ যা ইউজারদের ওপর সরাসরি প্রয়োগ করা যায়
            </p>
          </div>
          <Link
            href="/dashboard/users/groups"
            className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-xs font-bold flex items-center gap-1 self-start"
          >
            <span>গ্রুপ ও পারমিশন এডিটর</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>

        {groups.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            এখনো কোনো Django Permission Group তৈরি করা হয়নি। উপরের &ldquo;গ্রুপ ও পারমিশন এডিটর&rdquo; বাটনে ক্লিক করে নতুন গ্রুপ তৈরি করুন।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {groups.map((g) => (
              <div
                key={g.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-slate-900">{g.name}</h4>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">
                    {g.permission_count} পারমিশন
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {g.permissions.slice(0, 4).map((p) => (
                    <span
                      key={p.id}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono"
                    >
                      {p.codename}
                    </span>
                  ))}
                  {g.permission_count > 4 && (
                    <span className="text-[10px] text-slate-400 font-semibold">
                      +{g.permission_count - 4} আরও
                    </span>
                  )}
                </div>
                <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                  <span>সদস্য সংখ্যা:</span>
                  <span className="font-bold text-slate-800">
                    {g.user_count} জন
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * TAB 4: LIVE STAFF PROFILES (Fetched from /admin/staff-profiles)
 * ============================================================================ */
export function StaffTab({
  onManageUser,
}: {
  onManageUser: (userId: string) => void;
}) {
  const [staff, setStaff] = useState<StaffProfileItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await apiClient.get("/admin/staff-profiles");
      if (res?.success && res.data) {
        setStaff(res.data.staff || []);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="font-bold text-sm sm:text-base text-slate-800 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-amber-600 shrink-0" />
            <span>স্টাফ প্রোফাইলসমূহ (Live Staff Directory — {staff.length} জন)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            এমপ্লয়ি কোড, ডিপার্টমেন্ট, পদবি (Designation) এবং সুপারইউজার এক্সেস রেকর্ড
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadStaff}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>রিফ্রেশ</span>
          </button>
          <Link
            href="/dashboard/users/staff"
            className="px-3 py-1.5 rounded-lg bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2] hover:bg-[#d2ede7] text-xs font-bold flex items-center gap-1"
          >
            <span>পূর্ণ স্টাফ প্যানেল</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-slate-400 text-xs">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-600" />
          স্টাফ প্রোফাইল লোড হচ্ছে...
        </div>
      ) : staff.length === 0 ? (
        <div className="py-10 text-center text-slate-400 text-xs">
          কোনো স্টাফ প্রোফাইল পাওয়া যায়নি।
        </div>
      ) : (
        <>
          <div className="overflow-x-auto hidden md:block">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700">
                <tr>
                  <th className="py-2.5 px-3">কর্মকর্তা (Name & Email)</th>
                  <th className="py-2.5 px-3">এমপ্লয়ি কোড</th>
                  <th className="py-2.5 px-3">ডিপার্টমেন্ট</th>
                  <th className="py-2.5 px-3">পদবি (Designation)</th>
                  <th className="py-2.5 px-3 text-center">মর্যাদা</th>
                  <th className="py-2.5 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((sp) => (
                  <tr key={sp.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-800">{sp.name}</p>
                      <p className="text-[11px] font-mono text-blue-600">
                        {sp.email}
                      </p>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-slate-700">
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                        {sp.employee_code}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-700">
                      {sp.department}
                    </td>
                    <td className="py-3 px-3 text-slate-700">{sp.designation}</td>
                    <td className="py-3 px-3 text-center">
                      {sp.is_superuser ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          Superuser
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          Staff
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onManageUser(sp.user_id)}
                        className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 font-bold text-[11px]"
                      >
                        Manage User
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Staff Cards */}
          <div className="md:hidden space-y-3">
            {staff.map((sp) => (
              <div
                key={sp.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{sp.name}</p>
                    <p className="text-[11px] font-mono text-blue-600 truncate">
                      {sp.email}
                    </p>
                  </div>
                  {sp.is_superuser ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                      Superuser
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                      Staff
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold">
                    {sp.employee_code}
                  </span>
                  <span>{sp.department}</span>
                  <span>• {sp.designation}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onManageUser(sp.user_id)}
                  className="w-full py-2 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 font-bold text-xs"
                >
                  Manage User
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * TAB 5: LIVE SESSIONS, OTP CHALLENGES & DEVICE RESET AUDITS
 * ============================================================================ */
export function SecurityAuditTab({
  onFeedback,
  onRefreshParent,
}: {
  onFeedback: (text: string, type: "success" | "error") => void;
  onRefreshParent: () => void;
}) {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [otpLogs, setOtpLogs] = useState<OtpLogItem[]>([]);
  const [resets, setResets] = useState<ResetAuditItem[]>([]);
  const [mobileOtpEnabled, setMobileOtpEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sessRes, otpRes, rstRes]: any[] = await Promise.all([
        apiClient.get("/admin/sessions?is_revoked=false"),
        apiClient.get("/admin/otp/logs"),
        apiClient.get("/admin/resets"),
      ]);
      if (sessRes?.success && sessRes.data) {
        setSessions((sessRes.data.sessions || []).slice(0, 8));
      }
      if (otpRes?.success && otpRes.data) {
        setOtpLogs((otpRes.data.logs || []).slice(0, 6));
        setMobileOtpEnabled(Boolean(otpRes.data.mobile_otp_enabled));
      }
      if (rstRes?.success && rstRes.data) {
        setResets((rstRes.data.resets || []).slice(0, 6));
      }
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRevoke = async (sessionId: string) => {
    try {
      const res: any = await apiClient.post(
        `/admin/sessions/${sessionId}/revoke`
      );
      if (res?.success) {
        onFeedback("সেশনটি রিভোক করা হয়েছে।", "success");
        loadAll();
        onRefreshParent();
      }
    } catch (err: any) {
      onFeedback(err?.message || "সেশন রিভোক ব্যর্থ হয়েছে।", "error");
    }
  };

  return (
    <div className="space-y-5">
      {/* Live Sessions Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
              <LogOut className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>সক্রিয় ইউজার সেশনসমূহ (Live JWT Sessions)</span>
            </h3>
            <p className="text-xs text-slate-500">
              বর্তমানে লগইন থাকা সেশনগুলো দেখুন এবং প্রয়োজনে ১ ক্লিকেই রিভোক করুন
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadAll}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50 flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>রিফ্রেশ</span>
            </button>
            <Link
              href="/dashboard/users/sessions"
              className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1"
            >
              <span>সকল সেশন</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {sessions.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            কোনো সক্রিয় সেশন নেই।
          </p>
        ) : (
          <>
            <div className="overflow-x-auto hidden md:block">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700">
                  <tr>
                    <th className="py-2 px-3">ব্যবহারকারী</th>
                    <th className="py-2 px-3">ডিভাইস</th>
                    <th className="py-2 px-3">IP</th>
                    <th className="py-2 px-3">সময়</th>
                    <th className="py-2 px-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-slate-800 block">
                          {s.user_name}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {s.user_email}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">{s.device_name}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        {s.ip_address}
                      </td>
                      <td className="py-2.5 px-3 text-[11px]">
                        {formatBengaliDate(s.created_at)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleRevoke(s.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 font-bold text-[11px]"
                        >
                          রিভোক
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Live Session Cards */}
            <div className="md:hidden space-y-2.5">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">
                        {s.user_name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 truncate">
                        {s.user_email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevoke(s.id)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 font-bold text-[11px] shrink-0"
                    >
                      রিভোক
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600 pt-1 border-t border-slate-200/70">
                    <span className="truncate max-w-[180px]">{s.device_name}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {s.ip_address}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    লগইন: {formatBengaliDate(s.created_at)}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Bottom 2-column Grid: OTP Logs + Device Reset Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* OTP Summary */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h4 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-purple-600 shrink-0" />
                <span>সাম্প্রতিক ওটিপি লগ</span>
              </h4>
              <span className="text-[11px] text-slate-500">
                Email Primary • Mobile SMS:{" "}
                <strong className={mobileOtpEnabled ? "text-emerald-600" : "text-slate-600"}>
                  {mobileOtpEnabled ? "ON" : "OFF"}
                </strong>
              </span>
            </div>
            <Link
              href="/dashboard/users/otp"
              className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 text-xs font-bold flex items-center gap-1 self-start sm:self-auto"
            >
              <span>ওটিপি প্যানেল</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>

          {otpLogs.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">
              কোনো ওটিপি চ্যালেঞ্জ নেই।
            </p>
          ) : (
            <div className="space-y-2">
              {otpLogs.map((o) => (
                <div
                  key={o.id}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/40 flex items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-slate-800 truncate">
                      {o.recipient}
                    </p>
                    <p className="text-[10px] text-slate-500 break-words">
                      {o.channel} • {o.purpose} • {formatBengaliDate(o.created_at)}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      o.status === "VERIFIED"
                        ? "bg-emerald-100 text-emerald-700"
                        : o.status === "PENDING"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {o.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Device Reset Audits */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h4 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>ডিভাইস রিসেট অডিট ট্রেইল</span>
              </h4>
              <span className="text-[11px] text-slate-500">
                সাপোর্ট টিম কর্তৃক অপরিবর্তনীয় রিসেট রেকর্ড
              </span>
            </div>
            <Link
              href="/dashboard/users/resets"
              className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 self-start sm:self-auto"
            >
              <span>সকল অডিট</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>

          {resets.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">
              কোনো ডিভাইস রিসেট অডিট রেকর্ড নেই।
            </p>
          ) : (
            <div className="space-y-2">
              {resets.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/40 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-bold text-slate-800 break-all">
                      {r.user_email}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {formatBengaliDate(r.created_at)}
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-900 bg-amber-50 px-2 py-1 rounded border border-amber-200/60 break-words">
                    {r.reason}
                  </p>
                  <p className="text-[10px] text-slate-500 font-mono break-all">
                    Agent: {r.agent_email} • IP: {r.ip_address}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
