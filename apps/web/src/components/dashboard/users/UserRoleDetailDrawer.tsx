"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  X,
  ShieldCheck,
  UserCheck,
  Mail,
  Phone,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  ArrowRightLeft,
  Shield,
  History,
  ExternalLink,
  Plus,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  RoleOption,
  UserRoleDetailData,
  formatBengaliDate,
  formatBengaliRelativeTime,
} from "./types";

interface Props {
  allocationId: string | null;
  roles: RoleOption[];
  onClose: () => void;
  onChanged: () => void;
  onFeedback: (text: string, type: "success" | "error") => void;
  onRequestRevoke: (id: string, userLabel: string, roleName: string, roleId: string) => void;
}

export function getRoleBadgeClasses(roleId: string) {
  switch ((roleId || "").toUpperCase()) {
    case "SUPER_ADMIN":
    case "SUPERADMIN":
      return "bg-rose-50 text-rose-700 border border-rose-200";
    case "ADMIN":
      return "bg-indigo-50 text-indigo-700 border border-indigo-200";
    case "SUPPORT":
    case "SUPPORT_AGENT":
    case "STAFF":
      return "bg-blue-50 text-blue-700 border border-blue-200";
    case "CUSTOMER":
    case "STUDENT":
      return "bg-[#edf7f5] text-[#0b836c] border border-[#bde6dc]";
    default:
      return "bg-purple-50 text-purple-700 border border-purple-200";
  }
}

export function UserRoleDetailDrawer({
  allocationId,
  roles,
  onClose,
  onChanged,
  onFeedback,
  onRequestRevoke,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<UserRoleDetailData | null>(null);
  const [swapRoleId, setSwapRoleId] = useState("");
  const [swapping, setSwapping] = useState(false);
  const [addRoleId, setAddRoleId] = useState("");
  const [adding, setAdding] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!allocationId) return;
    setLoading(true);
    try {
      const res: any = await apiClient.get(`/admin/user-roles/${allocationId}`);
      if (res?.success && res.data) {
        setDetail(res.data);
        setSwapRoleId(res.data.allocation?.role_id || "");
        const heldIds = new Set((res.data.user_all_roles || []).map((r: any) => r.role_id));
        const firstUnassigned = roles.find((r) => !heldIds.has(r.id));
        setAddRoleId(firstUnassigned?.id || "");
      }
    } catch (err: any) {
      onFeedback(err?.message || "রোল বরাদ্দের বিস্তারিত লোড করা যায়নি।", "error");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allocationId, onFeedback]);

  useEffect(() => {
    if (allocationId) {
      loadDetail();
    } else {
      setDetail(null);
    }
  }, [allocationId, loadDetail]);

  if (!allocationId) return null;

  const handleSwapRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !swapRoleId || swapRoleId === detail.allocation.role_id) return;
    setSwapping(true);
    try {
      const res: any = await apiClient.patch(`/admin/user-roles/${detail.allocation.id}`, {
        role_id: swapRoleId,
      });
      if (res?.success) {
        onFeedback(res.data?.message || "ভূমিকা পরিবর্তন করা হয়েছে।", "success");
        await loadDetail();
        onChanged();
      }
    } catch (err: any) {
      onFeedback(err?.message || "ভূমিকা পরিবর্তন ব্যর্থ হয়েছে।", "error");
    } finally {
      setSwapping(false);
    }
  };

  const handleAddExtraRole = async () => {
    if (!detail || !addRoleId) return;
    setAdding(true);
    try {
      const res: any = await apiClient.post("/admin/user-roles", {
        user_id: detail.user.id,
        role_id: addRoleId,
      });
      if (res?.success) {
        onFeedback(res.data?.message || "অতিরিক্ত ভূমিকা যুক্ত করা হয়েছে।", "success");
        await loadDetail();
        onChanged();
      }
    } catch (err: any) {
      onFeedback(err?.message || "ভূমিকা যুক্ত করা যায়নি।", "error");
    } finally {
      setAdding(false);
    }
  };

  const heldIds = new Set((detail?.user_all_roles || []).map((r) => r.role_id));
  const availableExtraRoles = roles.filter((r) => !heldIds.has(r.id));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-xl h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-[#074d3f] text-white shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">রোল বরাদ্দ বিস্তারিত (Role Allocation)</h2>
              <p className="text-[11px] text-emerald-100/90 truncate">
                {detail ? `${detail.user.name} • ${detail.allocation.role_name}` : "ডাটা লোড হচ্ছে..."}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-gray-50/50">
          {loading || !detail ? (
            <div className="py-16 text-center text-gray-400 text-sm">
              <RefreshCw className="w-7 h-7 animate-spin text-[#0b836c] mx-auto mb-2" />
              রোল বরাদ্দের তথ্য লোড হচ্ছে...
            </div>
          ) : (
            <>
              {/* User Identity Card */}
              <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-gray-900">{detail.user.name}</h3>
                      {detail.user.is_active ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          সক্রিয়
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          নিষ্ক্রিয়
                        </span>
                      )}
                      {detail.user.is_superuser && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          Superuser
                        </span>
                      )}
                      {detail.user.is_staff && !detail.user.is_superuser && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Staff
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 space-y-1 text-xs text-gray-600">
                      <p className="flex items-center gap-1.5 break-all">
                        <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        {detail.user.email}
                      </p>
                      <p className="flex items-center gap-1.5 font-mono">
                        <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        {detail.user.phone}
                      </p>
                      <p className="flex items-center gap-1.5 text-[11px] text-gray-500">
                        <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        সর্বশেষ লগইন: {detail.user.last_login ? formatBengaliDate(detail.user.last_login) : "কখনোই না"}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/dashboard/users?search=${encodeURIComponent(detail.user.email !== "-" ? detail.user.email : detail.user.phone)}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0b836c] bg-[#edf7f5] hover:bg-[#daf1ec] rounded-lg transition shrink-0"
                  >
                    প্রোফাইল
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                <div className="pt-3 border-t border-gray-100 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[11px] text-gray-400 block">বরাদ্দকারী অ্যাডমিন</span>
                    <span className="font-semibold text-gray-800">{detail.allocation.assigned_by}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-gray-400 block">বরাদ্দের সময়</span>
                    <span className="font-semibold text-gray-800">
                      {formatBengaliDate(detail.allocation.assigned_at)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Swap / Reassign Current Allocation */}
              <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                    <ArrowRightLeft className="w-4 h-4 text-[#0b836c]" />
                    এই বরাদ্দের ভূমিকা পরিবর্তন (Swap Role)
                  </h4>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getRoleBadgeClasses(detail.allocation.role_id)}`}>
                    {detail.allocation.role_name}
                  </span>
                </div>

                <form onSubmit={handleSwapRole} className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={swapRoleId}
                    onChange={(e) => setSwapRoleId(e.target.value)}
                    className="flex-1 text-xs border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.id})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={swapping || swapRoleId === detail.allocation.role_id}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] rounded-lg transition disabled:opacity-50 shrink-0"
                  >
                    {swapping ? "পরিবর্তন হচ্ছে..." : "ভূমিকা বদলান"}
                  </button>
                </form>

                <div className="pt-2 flex items-center justify-between border-t border-gray-100">
                  <span className="text-[11px] text-gray-500">
                    এই বরাদ্দটি বাতিল করতে চাইলে প্রত্যাহার করুন
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onRequestRevoke(
                        detail.allocation.id,
                        detail.user.email !== "-" ? detail.user.email : detail.user.name,
                        detail.allocation.role_name,
                        detail.allocation.role_id
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    প্রত্যাহার করুন
                  </button>
                </div>
              </div>

              {/* All Roles Held by This User */}
              <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm space-y-3">
                <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#0b836c]" />
                  এই ইউজারের সকল ভূমিকা ({detail.user_all_roles.length} টি)
                </h4>

                <div className="space-y-2">
                  {detail.user_all_roles.map((ur) => (
                    <div
                      key={ur.id}
                      className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                        ur.id === detail.allocation.id
                          ? "bg-[#edf7f5]/60 border-[#0b836c]/30"
                          : "bg-gray-50/70 border-gray-100"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${getRoleBadgeClasses(ur.role_id)}`}>
                            {ur.role_name}
                          </span>
                          <span className="text-[10px] font-mono text-gray-400">{ur.role_id}</span>
                        </div>
                        <p className="text-[10px] text-gray-500 mt-1">
                          বরাদ্দকারী: {ur.assigned_by} • {formatBengaliDate(ur.assigned_at)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestRevoke(
                            ur.id,
                            detail.user.email !== "-" ? detail.user.email : detail.user.name,
                            ur.role_name,
                            ur.role_id
                          )
                        }
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition shrink-0"
                        title="প্রত্যাহার করুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {availableExtraRoles.length > 0 && (
                  <div className="pt-2 border-t border-gray-100 flex flex-col sm:flex-row gap-2">
                    <select
                      value={addRoleId}
                      onChange={(e) => setAddRoleId(e.target.value)}
                      className="flex-1 text-xs border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700"
                    >
                      {availableExtraRoles.map((r) => (
                        <option key={r.id} value={r.id}>
                          + {r.name} ({r.id})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={adding || !addRoleId}
                      onClick={handleAddExtraRole}
                      className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-semibold text-[#0b836c] bg-[#edf7f5] hover:bg-[#daf1ec] border border-[#bde6dc] rounded-lg transition disabled:opacity-50 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {adding ? "যুক্ত হচ্ছে..." : "অতিরিক্ত রোল যোগ"}
                    </button>
                  </div>
                )}
              </div>

              {/* Capabilities Granted by This Role */}
              <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-[#0b836c]" />
                    এই রোলের অনুমোদিত ক্ষমতা ({detail.role_capabilities.length} টি)
                  </h4>
                  <Link
                    href="/dashboard/users/system-roles"
                    className="text-[11px] font-semibold text-[#0b836c] hover:underline"
                  >
                    রোল ম্যাট্রিক্স দেখুন →
                  </Link>
                </div>
                {detail.role_capabilities.length === 0 ? (
                  <p className="text-xs text-gray-400">এই রোলে কোনো অতিরিক্ত ক্যাপাবিলিটি যুক্ত নেই।</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {detail.role_capabilities.map((cap) => (
                      <span
                        key={cap.id}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-gray-50 text-gray-700 border border-gray-200"
                        title={cap.id}
                      >
                        <CheckCircle2 className="w-3 h-3 text-[#0b836c]" />
                        {cap.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Audit Logs */}
              <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm space-y-3">
                <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#0b836c]" />
                  সাম্প্রতিক অডিট লগ ({detail.audit_logs.length})
                </h4>
                {detail.audit_logs.length === 0 ? (
                  <p className="text-xs text-gray-400">এখনো কোনো অডিট লগ রেকর্ড হয়নি।</p>
                ) : (
                  <div className="space-y-2">
                    {detail.audit_logs.map((al) => (
                      <div key={al.id} className="p-2.5 rounded-lg bg-gray-50 border border-gray-100 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-gray-800 font-mono text-[11px]">{al.action}</span>
                          <span className="text-[10px] text-gray-400">
                            {formatBengaliRelativeTime(al.created_at)}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-600 mt-0.5">
                          অ্যাডমিন: {al.actor_email} • IP: <span className="font-mono">{al.ip_address}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
