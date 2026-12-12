"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  X,
  Users,
  Save,
  Trash2,
  RefreshCw,
  AlertCircle,
  ShieldAlert,
  ShieldCheck,
  Briefcase,
  Globe,
  ExternalLink,
  Copy,
  Check,
  LogOut,
  RotateCcw,
  Lock,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  StaffDetailData,
  formatBengaliDate,
  formatBengaliRelativeTime,
  toBengaliDigits,
} from "./types";

const PRESET_DEPARTMENTS = [
  "Platform Governance",
  "Learner Support Desk",
  "Content & Editorial",
  "Academic Operations",
  "Tech & Engineering",
  "Finance & Compliance",
];

interface StaffDetailDrawerProps {
  profileId: string | null;
  onClose: () => void;
  onUpdated: (message: string) => void;
  onDeleted: (message: string) => void;
}

export function StaffDetailDrawer({
  profileId,
  onClose,
  onUpdated,
  onDeleted,
}: StaffDetailDrawerProps) {
  const [detail, setDetail] = useState<StaffDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Inline Delete Guard
  const [confirmDeleteMode, setConfirmDeleteMode] = useState<null | "profile_only" | "demote">(null);
  const [deleting, setDeleting] = useState(false);

  // Editable Form State (Django Admin full parity)
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    phone: "",
    employee_code: "",
    department: "",
    designation: "",
    is_active: true,
    is_staff: true,
    is_superuser: false,
    role_ids: [] as string[],
    group_ids: [] as number[],
  });

  const loadDetail = useCallback(async () => {
    if (!profileId) return;
    setLoading(true);
    setErrorMsg(null);
    setConfirmDeleteMode(null);
    try {
      const res: any = await apiClient.get(`/admin/staff-profiles/${profileId}`);
      if (res?.success && res.data) {
        const d: StaffDetailData = res.data;
        setDetail(d);
        const p = d.profile;
        setForm({
          first_name: p.first_name || "",
          last_name: p.last_name || "",
          phone: p.phone && p.phone !== "-" ? p.phone : "",
          employee_code: p.employee_code || "",
          department: p.department || "",
          designation: p.designation || "",
          is_active: p.is_active ?? true,
          is_staff: p.is_staff ?? true,
          is_superuser: p.is_superuser ?? false,
          role_ids: (p.roles || []).map((r) => r.id),
          group_ids: (p.groups || []).map((g) => g.id),
        });
      } else {
        setErrorMsg(res?.error?.message || "স্টাফ প্রোফাইল পাওয়া যায়নি।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "স্টাফ তথ্য লোড করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    if (profileId) {
      loadDetail();
    } else {
      setDetail(null);
    }
  }, [profileId, loadDetail]);

  if (!profileId) return null;

  const toggleRole = (roleId: string) => {
    setForm((prev) => ({
      ...prev,
      role_ids: prev.role_ids.includes(roleId)
        ? prev.role_ids.filter((r) => r !== roleId)
        : [...prev.role_ids, roleId],
    }));
  };

  const toggleGroup = (groupId: number) => {
    setForm((prev) => ({
      ...prev,
      group_ids: prev.group_ids.includes(groupId)
        ? prev.group_ids.filter((g) => g !== groupId)
        : [...prev.group_ids, groupId],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.patch(`/admin/staff-profiles/${profileId}`, {
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        employee_code: form.employee_code.trim(),
        department: form.department.trim(),
        designation: form.designation.trim(),
        is_active: form.is_active,
        is_staff: form.is_staff,
        is_superuser: form.is_superuser,
        role_ids: form.role_ids,
        group_ids: form.group_ids,
      });
      if (res?.success) {
        onUpdated(res.data?.message || "স্টাফ প্রোফাইল ও পারমিশন আপডেট হয়েছে।");
        loadDetail();
      } else {
        setErrorMsg(res?.error?.message || "আপডেট ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "আপডেট ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!detail?.profile.id) return;
    try {
      const res: any = await apiClient.post("/admin/staff-profiles/bulk-action", {
        staff_ids: [detail.profile.id],
        action: "revoke_sessions",
      });
      if (res?.success) {
        onUpdated(res.data?.message || "সকল সেশন রিভোক করা হয়েছে।");
        loadDetail();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "সেশন রিভোক ব্যর্থ হয়েছে।");
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteMode) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      const demote = confirmDeleteMode === "demote";
      const res: any = await apiClient.delete(
        `/admin/staff-profiles/${profileId}?demote_user=${demote ? "true" : "false"}`
      );
      if (res?.success) {
        onDeleted(res.data?.message || "স্টাফ প্রোফাইল মুছে ফেলা হয়েছে।");
        onClose();
      } else {
        setErrorMsg(res?.error?.message || "মুছে ফেলা ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "মুছে ফেলা ব্যর্থ হয়েছে।");
    } finally {
      setDeleting(false);
    }
  };

  const p = detail?.profile;
  const initials = (p?.name || "S")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-2xl h-[100dvh] shadow-2xl sm:border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-[#edf7f5] to-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs ${
                p?.is_superuser
                  ? "bg-gradient-to-br from-rose-600 to-purple-700"
                  : "bg-gradient-to-br from-[#0b836c] to-teal-700"
              }`}
            >
              {initials || <Users className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                  {p ? p.name : "স্টাফ প্রোফাইল ও অ্যাক্সেস এডিটর"}
                </h3>
                {p?.is_superuser && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                    সুপারইউজার
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {p ? `${p.employee_code} • ${p.email}` : "লোড হচ্ছে..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading || !p || !detail ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin text-[#0b836c] mx-auto mb-2" />
              <span>স্টাফ প্রোফাইল, রোল ও অ্যাক্টিভিটি লোড হচ্ছে...</span>
            </div>
          ) : (
            <>
              {/* Quick Telemetry & Deep Links */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        p.is_active
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                      }`}
                    >
                      {p.is_active ? "সক্রিয় অ্যাকাউন্ট" : "সাসপেন্ডেড"}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(p.employee_code);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 1600);
                        } catch {}
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700"
                    >
                      <span>ID: {p.employee_code}</span>
                      {copiedCode ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3 text-slate-400" />
                      )}
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    শেষ লগইন: {p.last_login ? formatBengaliRelativeTime(p.last_login) : "তথ্য নেই"}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-white p-2 rounded-lg border border-slate-200">
                    <span className="text-base font-extrabold text-slate-900 block">
                      {toBengaliDigits(p.resets_performed_count ?? 0)}
                    </span>
                    <span className="text-[10px] text-slate-500">ডিভাইস রিসেট</span>
                  </div>
                  <div className="bg-white p-2 rounded-lg border border-slate-200">
                    <span className="text-base font-extrabold text-[#0b836c] block">
                      {toBengaliDigits(p.active_sessions_count ?? 0)}
                    </span>
                    <span className="text-[10px] text-slate-500">সক্রিয় সেশন</span>
                  </div>
                  <div className="bg-white p-2 rounded-lg border border-slate-200">
                    <span className="text-base font-extrabold text-indigo-600 block">
                      {toBengaliDigits(p.devices_count ?? 0)}
                    </span>
                    <span className="text-[10px] text-slate-500">নিবন্ধিত ডিভাইস</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Link
                    href={`/dashboard/users?search=${encodeURIComponent(p.email)}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                  >
                    <span>ইউজার প্রোফাইল</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                  <Link
                    href={`/dashboard/users/sessions?user_id=${p.user_id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 font-semibold text-[11px]"
                  >
                    <Globe className="w-3 h-3" />
                    <span>সেশন দেখুন</span>
                  </Link>
                  <Link
                    href={`/dashboard/users/resets?agent_id=${p.user_id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-800 font-semibold text-[11px]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>অনুমোদিত রিসেট</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleRevokeAllSessions}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 font-bold text-[11px]"
                  >
                    <LogOut className="w-3 h-3" /> ফোর্স লগআউট
                  </button>
                </div>
              </div>

              {/* Edit Form (Full Django Admin Parity) */}
              <form
                onSubmit={handleSave}
                className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-white space-y-3.5"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4 text-[#0b836c]" />
                    <span>প্রোফাইল ও RBAC অ্যাক্সেস এডিট</span>
                  </h4>
                  <span className="text-[10px] text-slate-400">
                    যোগদান: {formatBengaliDate(p.created_at)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">প্রথম নাম</label>
                    <input
                      type="text"
                      value={form.first_name}
                      onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">শেষ নাম</label>
                    <input
                      type="text"
                      value={form.last_name}
                      onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">এমপ্লয়ি কোড *</label>
                    <input
                      type="text"
                      required
                      value={form.employee_code}
                      onChange={(e) => setForm((f) => ({ ...f, employee_code: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">ফোন নম্বর</label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 block">বিভাগ (Department) *</label>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_DEPARTMENTS.map((dept) => (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, department: dept }))}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition ${
                          form.department === dept
                            ? "bg-[#0b836c] text-white border-[#0b836c]"
                            : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {dept}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    required
                    value={form.department}
                    onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">পদবি (Designation) *</label>
                  <input
                    type="text"
                    required
                    value={form.designation}
                    onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                {/* Account Privileges */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <span className="font-bold text-slate-700">সক্রিয় (Active)</span>
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                      className="w-4 h-4 accent-[#0b836c]"
                    />
                  </label>
                  <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                    <span className="font-bold text-slate-700">স্টাফ এক্সেস</span>
                    <input
                      type="checkbox"
                      checked={form.is_staff}
                      onChange={(e) => setForm((f) => ({ ...f, is_staff: e.target.checked }))}
                      className="w-4 h-4 accent-[#0b836c]"
                    />
                  </label>
                  <label className="flex items-center justify-between p-2.5 rounded-xl border border-rose-200 bg-rose-50/50 cursor-pointer">
                    <span className="font-bold text-rose-800">সুপারইউজার</span>
                    <input
                      type="checkbox"
                      checked={form.is_superuser}
                      onChange={(e) => setForm((f) => ({ ...f, is_superuser: e.target.checked }))}
                      className="w-4 h-4 accent-rose-600"
                    />
                  </label>
                </div>

                {/* System Roles */}
                {detail.roles_options.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 block">সিস্টেম ভূমিকা (System Roles)</label>
                    <div className="flex flex-wrap gap-1.5">
                      {detail.roles_options.map((r) => {
                        const active = form.role_ids.includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => toggleRole(r.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                              active
                                ? "bg-indigo-600 text-white border-indigo-600"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            {r.name} ({r.id})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Permission Groups */}
                {detail.groups_options.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 block">পারমিশন দলসমূহ (Django Groups)</label>
                    <div className="flex flex-wrap gap-1.5">
                      {detail.groups_options.map((g) => {
                        const active = form.group_ids.includes(g.id);
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => toggleGroup(g.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                              active
                                ? "bg-purple-600 text-white border-purple-600"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            {g.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? "সংরক্ষণ হচ্ছে..." : "পরিবর্তন সংরক্ষণ করুন"}</span>
                  </button>

                  {!confirmDeleteMode && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMode("profile_only")}
                        className="px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 font-bold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> প্রোফাইল মুছুন
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Safe Deletion Options */}
                {confirmDeleteMode && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
                    <p className="font-bold text-rose-900">
                      স্টাফ প্রোফাইল অপসারণের ধরন নির্বাচন করুন:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMode("profile_only")}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold ${
                          confirmDeleteMode === "profile_only"
                            ? "bg-white border-rose-500 text-rose-800"
                            : "bg-rose-100/50 border-rose-200 text-rose-700"
                        }`}
                      >
                        শুধু প্রোফাইল মুছুন (is_staff রাখুন)
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMode("demote")}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold ${
                          confirmDeleteMode === "demote"
                            ? "bg-rose-600 border-rose-600 text-white"
                            : "bg-white border-rose-200 text-rose-700"
                        }`}
                      >
                        <Lock className="w-3 h-3 inline mr-1" /> প্রোফাইল + স্টাফ এক্সেস প্রত্যাহার
                      </button>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMode(null)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-600"
                      >
                        বাতিল
                      </button>
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={handleConfirmDelete}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-50"
                      >
                        {deleting ? "মুছে ফেলা হচ্ছে..." : "নিশ্চিত অপসারণ"}
                      </button>
                    </div>
                  </div>
                )}
              </form>

              {/* Resets Approved by this Staff Member */}
              {detail.resets_performed.length > 0 && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                  <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-purple-600" />
                    <span>সম্পাদিত ডিভাইস রিসেট ({toBengaliDigits(detail.resets_performed.length)})</span>
                  </h4>
                  <div className="space-y-1.5">
                    {detail.resets_performed.map((ra) => (
                      <div
                        key={ra.id}
                        className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-[11px]"
                      >
                        <div className="flex justify-between gap-2 font-bold text-slate-800">
                          <span className="truncate">{ra.user_name} ({ra.user_email})</span>
                          <span className="text-[10px] font-normal text-slate-400 shrink-0">
                            {formatBengaliRelativeTime(ra.created_at)}
                          </span>
                        </div>
                        <p className="text-slate-600 mt-0.5 break-words">{ra.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent AuditLog activity */}
              {detail.audit_logs.length > 0 && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <h4 className="font-bold text-slate-700 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0b836c]" />
                    <span>সাম্প্রতিক সিস্টেম অডিট অ্যাক্টিভিটি</span>
                  </h4>
                  <div className="space-y-1.5">
                    {detail.audit_logs.map((al) => (
                      <div
                        key={al.id}
                        className="p-2 rounded-lg bg-white border border-slate-200 text-[10px] font-mono text-slate-600 flex justify-between gap-2"
                      >
                        <span>
                          <strong>{al.action}</strong> ({al.resource_type})
                        </span>
                        <span className="text-slate-400">{formatBengaliDate(al.created_at)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
