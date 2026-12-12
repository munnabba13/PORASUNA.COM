"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  X,
  ShieldCheck,
  Users,
  KeyRound,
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
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  GroupDetailData,
  GroupOption,
  formatBengaliDate,
  toBengaliDigits,
} from "./types";

interface CandidateMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_active: boolean;
  is_member: boolean;
}

interface GroupDetailDrawerProps {
  groupId: number | null;
  onClose: () => void;
  onEditGroup: (group: GroupOption) => void;
  onCloneGroup: (group: GroupOption) => void;
  onDeleteGroup: (group: GroupOption) => void;
  onUpdated: (message: string) => void;
}

export function GroupDetailDrawer({
  groupId,
  onClose,
  onEditGroup,
  onCloneGroup,
  onDeleteGroup,
  onUpdated,
}: GroupDetailDrawerProps) {
  const [tab, setTab] = useState<"members" | "permissions" | "audit">("members");
  const [detail, setDetail] = useState<GroupDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Member add search
  const [memberSearch, setMemberSearch] = useState("");
  const [candidates, setCandidates] = useState<CandidateMember[]>([]);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!groupId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.get(`/admin/groups/${groupId}`);
      if (res?.success && res.data) {
        setDetail(res.data);
      } else {
        setErrorMsg(res?.error?.message || "দলের তথ্য পাওয়া যায়নি।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "দলের তথ্য লোড করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  const loadCandidates = useCallback(
    async (qStr: string) => {
      if (!groupId) return;
      setSearchingMembers(true);
      try {
        const q = new URLSearchParams();
        if (qStr.trim()) q.set("search", qStr.trim());
        const res: any = await apiClient.get(
          `/admin/groups/${groupId}/member-candidates${q.toString() ? `?${q.toString()}` : ""}`
        );
        if (res?.success && res.data) {
          setCandidates(res.data.candidates || []);
        }
      } catch {
      } finally {
        setSearchingMembers(false);
      }
    },
    [groupId]
  );

  useEffect(() => {
    if (groupId) {
      loadDetail();
    } else {
      setDetail(null);
      setCandidates([]);
    }
  }, [groupId, loadDetail]);

  useEffect(() => {
    if (!groupId || tab !== "members") return;
    const t = setTimeout(() => {
      loadCandidates(memberSearch);
    }, 260);
    return () => clearTimeout(t);
  }, [groupId, tab, memberSearch, loadCandidates]);

  if (!groupId) return null;

  const handleMemberMutation = async (userId: string, action: "add" | "remove") => {
    setBusyUserId(userId);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post(`/admin/groups/${groupId}/members`, {
        action,
        user_ids: [userId],
      });
      if (res?.success) {
        onUpdated(res.data?.message || "দলের সদস্য তালিকা আপডেট হয়েছে।");
        await Promise.all([loadDetail(), loadCandidates(memberSearch)]);
      } else {
        setErrorMsg(res?.error?.message || "সদস্য পরিবর্তন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "অপারেশন ব্যর্থ হয়েছে।");
    } finally {
      setBusyUserId(null);
    }
  };

  const g = detail?.group;
  const members = detail?.members || [];

  // Group permissions by app_label
  const permsByApp = (g?.permissions || []).reduce<
    Record<string, Array<{ id: number; name: string; codename: string; app_label: string }>>
  >((acc, p) => {
    if (!acc[p.app_label]) acc[p.app_label] = [];
    acc[p.app_label].push(p);
    return acc;
  }, {});

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-2xl h-[100dvh] shadow-2xl sm:border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-indigo-50/70 to-[#edf7f5] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-700 text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-xs">
              {g ? g.name.slice(0, 2).toUpperCase() : <ShieldCheck className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                {g ? g.name : "দল ও সদস্য ইন্সপেক্টর"}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {g
                  ? `Group #${g.id} • ${toBengaliDigits(g.user_count)} জন সদস্য • ${toBengaliDigits(g.permission_count)} টি পারমিশন`
                  : "লোড হচ্ছে..."}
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

        {/* Action Strip */}
        {g && (
          <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "members", label: `সদস্যবৃন্দ (${toBengaliDigits(members.length)})` },
                { key: "permissions", label: `পারমিশন (${toBengaliDigits(g.permission_count)})` },
                { key: "audit", label: "অডিট লগ" },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key as any)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    tab === t.key
                      ? "bg-indigo-600 text-white"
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
                  onEditGroup(g);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-bold flex items-center gap-1"
              >
                <Edit2 className="w-3 h-3" /> এডিট
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCloneGroup(g);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> ক্লোন
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDeleteGroup(g);
                }}
                className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-600"
                title="দল মুছুন"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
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

          {loading || !g || !detail ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-indigo-600 mx-auto mb-2" />
              দলের বিস্তারিত তথ্য লোড হচ্ছে...
            </div>
          ) : tab === "members" ? (
            <div className="space-y-4">
              {/* Current Members */}
              <div className="space-y-2">
                <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-purple-600" />
                  <span>বর্তমান সদস্যবৃন্দ ({toBengaliDigits(members.length)} জন)</span>
                </h4>
                {members.length === 0 ? (
                  <p className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 text-center">
                    এই দলে এখনো কোনো ব্যবহারকারী যুক্ত করা হয়নি। নিচে থেকে সদস্য যোগ করুন।
                  </p>
                ) : (
                  <div className="space-y-2">
                    {members.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 truncate">{m.name}</span>
                            {m.employee_code && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] font-bold text-slate-700">
                                #{m.employee_code}
                              </span>
                            )}
                            {m.is_superuser && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold">
                                সুপারইউজার
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 break-all">{m.email}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Link
                            href={`/dashboard/users?search=${encodeURIComponent(m.email)}`}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                            title="ইউজার প্রোফাইল"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            disabled={busyUserId === m.id}
                            onClick={() => handleMemberMutation(m.id, "remove")}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] flex items-center gap-1 disabled:opacity-50"
                          >
                            <UserMinus className="w-3 h-3" /> সরান
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add Members Picker */}
              <div className="p-3.5 rounded-xl border border-indigo-200/80 bg-indigo-50/30 space-y-2.5">
                <h4 className="font-bold text-indigo-950 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-indigo-600" />
                  <span>দলে নতুন সদস্য যুক্ত করুন</span>
                </h4>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="স্টাফ বা ইউজারের নাম, ইমেইল বা ফোন খুঁজুন..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1.5">
                  {searchingMembers ? (
                    <div className="py-4 text-center text-slate-400">খোঁজা হচ্ছে...</div>
                  ) : candidates.length === 0 ? (
                    <div className="py-4 text-center text-slate-400">কোনো ইউজার মেলেনি।</div>
                  ) : (
                    candidates.map((c) => (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-800 truncate">{c.name}</span>
                            {c.is_staff && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                স্টাফ
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 break-all">
                            {c.email || c.phone}
                          </p>
                        </div>
                        {c.is_member ? (
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3 h-3" /> যুক্ত আছেন
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyUserId === c.id}
                            onClick={() => handleMemberMutation(c.id, "add")}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] flex items-center gap-1 shrink-0 disabled:opacity-50"
                          >
                            <UserPlus className="w-3 h-3" /> যুক্ত করুন
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : tab === "permissions" ? (
            <div className="space-y-3">
              {Object.keys(permsByApp).length === 0 ? (
                <p className="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                  এই দলে কোনো পারমিশন যুক্ত নেই।
                </p>
              ) : (
                Object.entries(permsByApp).map(([app, perms]) => (
                  <div
                    key={app}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                        {app}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                        {toBengaliDigits(perms.length)} টি
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {perms.map((p) => (
                        <span
                          key={p.id}
                          className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-[11px]"
                          title={p.name}
                        >
                          <strong className="font-mono text-indigo-700">{p.codename}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {detail.audit_logs.length === 0 ? (
                <p className="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                  এই দলের কোনো পরিবর্তন অডিট লগ নেই।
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
