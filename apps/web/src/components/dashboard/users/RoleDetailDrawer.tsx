"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  X,
  Shield,
  Users,
  Check,
  UserPlus,
  UserMinus,
  Search,
  Copy,
  RefreshCw,
  AlertCircle,
  Edit2,
  Trash2,
  ExternalLink,
  Clock,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  RoleDetailData,
  RoleOption,
  formatBengaliDate,
  toBengaliDigits,
} from "./types";

interface CandidateUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_active: boolean;
  has_role: boolean;
}

interface RoleDetailDrawerProps {
  roleId: string | null;
  onClose: () => void;
  onEditRole: (role: RoleOption) => void;
  onCloneRole: (role: RoleOption) => void;
  onDeleteRole: (role: RoleOption) => void;
  onUpdated: (message: string) => void;
}

export function RoleDetailDrawer({
  roleId,
  onClose,
  onEditRole,
  onCloneRole,
  onDeleteRole,
  onUpdated,
}: RoleDetailDrawerProps) {
  const [tab, setTab] = useState<"members" | "capabilities" | "audit">("members");
  const [detail, setDetail] = useState<RoleDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [memberSearch, setMemberSearch] = useState("");
  const [candidates, setCandidates] = useState<CandidateUser[]>([]);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!roleId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.get(`/admin/roles/${roleId}`);
      if (res?.success && res.data) {
        setDetail(res.data);
      } else {
        setErrorMsg(res?.error?.message || "রোলের তথ্য পাওয়া যায়নি।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "রোলের তথ্য লোড করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [roleId]);

  const loadCandidates = useCallback(
    async (qStr: string) => {
      if (!roleId) return;
      setSearchingMembers(true);
      try {
        const q = new URLSearchParams();
        if (qStr.trim()) q.set("search", qStr.trim());
        const res: any = await apiClient.get(
          `/admin/roles/${roleId}/member-candidates${q.toString() ? `?${q.toString()}` : ""}`
        );
        if (res?.success && res.data) {
          setCandidates(res.data.candidates || []);
        }
      } catch {
      } finally {
        setSearchingMembers(false);
      }
    },
    [roleId]
  );

  useEffect(() => {
    if (roleId) {
      loadDetail();
    } else {
      setDetail(null);
      setCandidates([]);
    }
  }, [roleId, loadDetail]);

  useEffect(() => {
    if (!roleId || tab !== "members") return;
    const t = setTimeout(() => {
      loadCandidates(memberSearch);
    }, 260);
    return () => clearTimeout(t);
  }, [roleId, tab, memberSearch, loadCandidates]);

  if (!roleId) return null;

  const handleMemberAction = async (userId: string, action: "add" | "remove") => {
    setBusyUserId(userId);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post(`/admin/roles/${roleId}/members`, {
        action,
        user_ids: [userId],
      });
      if (res?.success) {
        onUpdated(res.data?.message || "রোল বরাদ্দ আপডেট হয়েছে।");
        await Promise.all([loadDetail(), loadCandidates(memberSearch)]);
      } else {
        setErrorMsg(res?.error?.message || "অপারেশন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "অপারেশন ব্যর্থ হয়েছে।");
    } finally {
      setBusyUserId(null);
    }
  };

  const r = detail?.role;
  const members = detail?.members || [];
  const capLabels = (detail?.capability_catalog || []).reduce<Record<string, string>>(
    (acc, c) => {
      acc[c.id] = `${c.label} (${c.module})`;
      return acc;
    },
    {}
  );

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-2xl h-[100dvh] shadow-2xl sm:border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-[#edf7f5] to-indigo-50/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0b836c] to-teal-700 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                  {r ? r.name : "রোল ইন্সপেক্টর"}
                </h3>
                {r?.is_system_role && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700 inline-flex items-center gap-0.5">
                    <Lock className="w-2.5 h-2.5" /> কোর
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {r ? `${r.id} • ${toBengaliDigits(r.users_count)} জন ব্যবহারকারী` : "লোড হচ্ছে..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation & Action Strip */}
        {r && (
          <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "members", label: `সদস্যবৃন্দ (${toBengaliDigits(members.length)})` },
                {
                  key: "capabilities",
                  label: `ক্যাপাবিলিটি (${toBengaliDigits((r.capabilities || []).length)})`,
                },
                { key: "audit", label: "অডিট লগ" },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key as any)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    tab === t.key
                      ? "bg-[#0b836c] text-white"
                      : "bg-white border border-slate-200 text-slate-600"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditRole(r);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-bold flex items-center gap-1"
              >
                <Edit2 className="w-3 h-3" /> এডিট
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCloneRole(r);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> ক্লোন
              </button>
              {!r.is_system_role && !r.is_protected_core && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDeleteRole(r);
                  }}
                  className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-600"
                  title="রোল মুছুন"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading || !r || !detail ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
              রোলের বিস্তারিত তথ্য লোড হচ্ছে...
            </div>
          ) : tab === "members" ? (
            <div className="space-y-4">
              {/* Assigned Users */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#0b836c]" />
                    <span>বরাদ্দকৃত ব্যবহারকারী ({toBengaliDigits(members.length)} জন)</span>
                  </h4>
                  <Link
                    href={`/dashboard/users/roles?role=${r.id}`}
                    className="text-[11px] font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                  >
                    পূর্ণ তালিকা <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                {members.length === 0 ? (
                  <p className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 text-center">
                    এই রোলে এখনো কোনো ব্যবহারকারী বরাদ্দ করা হয়নি।
                  </p>
                ) : (
                  <div className="space-y-2">
                    {members.map((m) => (
                      <div
                        key={m.assignment_id}
                        className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 truncate">{m.name}</span>
                            {m.is_superuser && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold">
                                সুপারইউজার
                              </span>
                            )}
                            {m.is_staff && !m.is_superuser && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
                                স্টাফ
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 break-all">{m.email}</p>
                          <p className="text-[10px] text-slate-400">
                            বরাদ্দকারী: {m.assigned_by} • {formatBengaliDate(m.assigned_at)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Link
                            href={`/dashboard/users?search=${encodeURIComponent(m.email)}`}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            disabled={busyUserId === m.user_id}
                            onClick={() => handleMemberAction(m.user_id, "remove")}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] flex items-center gap-1 disabled:opacity-50"
                          >
                            <UserMinus className="w-3 h-3" /> প্রত্যাহার
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Assign Users Directly */}
              <div className="p-3.5 rounded-xl border border-[#bde6dc] bg-[#edf7f5]/60 space-y-2.5">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-[#0b836c]" />
                  <span>এই রোলটি ব্যবহারকারীকে বরাদ্দ করুন</span>
                </h4>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="ইউজার বা স্টাফের নাম, ইমেইল বা ফোন খুঁজুন..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1.5">
                  {searchingMembers ? (
                    <div className="py-4 text-center text-slate-400">খোঁজা হচ্ছে...</div>
                  ) : candidates.length === 0 ? (
                    <div className="py-4 text-center text-slate-400">কোনো ইউজার পাওয়া যায়নি।</div>
                  ) : (
                    candidates.map((c) => (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 truncate">{c.name}</p>
                          <p className="text-[11px] text-slate-500 break-all">
                            {c.email || c.phone}
                          </p>
                        </div>
                        {c.has_role ? (
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3 h-3" /> বরাদ্দ আছে
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyUserId === c.id}
                            onClick={() => handleMemberAction(c.id, "add")}
                            className="px-2.5 py-1.5 rounded-lg bg-[#0b836c] hover:bg-[#086c59] text-white font-bold text-[11px] flex items-center gap-1 shrink-0 disabled:opacity-50"
                          >
                            <UserPlus className="w-3 h-3" /> বরাদ্দ দিন
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : tab === "capabilities" ? (
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-bold text-slate-800">ভূমিকার বিবরণ:</p>
                <p className="text-slate-600 mt-1">
                  {r.description || "কোনো বিবরণ যোগ করা হয়নি — এডিট বাটন থেকে বিবরণ যোগ করুন।"}
                </p>
              </div>
              <div className="space-y-1.5">
                {(r.capabilities || []).map((cap) => (
                  <div
                    key={cap}
                    className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Check className="w-4 h-4 text-[#0b836c] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-slate-800 truncate">{cap}</p>
                        {capLabels[cap] && (
                          <p className="text-[11px] text-slate-500">{capLabels[cap]}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {detail.audit_logs.length === 0 ? (
                <p className="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                  এই রোলের কোনো পরিবর্তন অডিট লগ নেই।
                </p>
              ) : (
                detail.audit_logs.map((al) => (
                  <div
                    key={al.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-800 block">
                        {al.action}
                      </span>
                      <span className="text-slate-500">
                        {al.actor_email} • IP: {al.ip_address}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {formatBengaliDate(al.created_at)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
