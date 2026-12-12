"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
  Users,
  Smartphone,
  Key,
  KeyRound,
  BookOpen,
  ShoppingBag,
  ShieldAlert,
  Lock,
  Unlock,
  RotateCcw,
  Trash2,
  X,
  RefreshCw,
  LogOut,
  Briefcase,
  Eye,
  EyeOff,
  Wand2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search,
  ShieldCheck,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  UserDetailData,
  RoleOption,
  GroupOption,
  PermissionOption,
  formatBengaliDate,
} from "./types";

interface UserDetailDrawerProps {
  userId: string | null;
  roles: RoleOption[];
  groups: GroupOption[];
  onClose: () => void;
  onUpdated: (msg: string) => void;
}

export function UserDetailDrawer({
  userId,
  roles,
  groups,
  onClose,
  onUpdated,
}: UserDetailDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<"profile" | "security" | "audit">(
    "profile"
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [detail, setDetail] = useState<UserDetailData | null>(null);
  const [allPermissions, setAllPermissions] = useState<PermissionOption[]>([]);
  const [showPermPicker, setShowPermPicker] = useState<boolean>(false);
  const [permSearch, setPermSearch] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [resetReason, setResetReason] = useState<string>("");

  const [form, setForm] = useState({
    email: "",
    first_name: "",
    last_name: "",
    phone: "",
    password: "",
    is_active: true,
    is_staff: false,
    is_superuser: false,
    email_verified: false,
    phone_verified: false,
    role_ids: [] as string[],
    group_ids: [] as number[],
    user_permission_ids: [] as number[],
    employee_code: "",
    department: "",
    designation: "",
  });

  const loadDetails = async (uid: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.get(`/admin/users/${uid}/details`);
      if (res?.success && res.data) {
        const d: UserDetailData = res.data;
        setDetail(d);
        setForm({
          email: d.user.email || "",
          first_name: d.user.first_name || "",
          last_name: d.user.last_name || "",
          phone: d.user.phone || "",
          password: "",
          is_active: d.user.is_active,
          is_staff: d.user.is_staff,
          is_superuser: d.user.is_superuser,
          email_verified: d.user.email_verified,
          phone_verified: d.user.phone_verified,
          role_ids: (d.roles || []).map((r) => r.role_id),
          group_ids: d.user.group_ids || [],
          user_permission_ids: d.user.user_permission_ids || [],
          employee_code: d.staff_profile?.employee_code || "",
          department: d.staff_profile?.department || "",
          designation: d.staff_profile?.designation || "",
        });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ব্যবহারকারীর বিস্তারিত তথ্য লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userId) {
      setDrawerTab("profile");
      setShowPermPicker(false);
      setActionMsg(null);
      loadDetails(userId);
    } else {
      setDetail(null);
    }
  }, [userId]);

  useEffect(() => {
    if (showPermPicker && allPermissions.length === 0) {
      apiClient
        .get("/admin/groups/permissions")
        .then((res: any) => {
          if (res?.success && Array.isArray(res.data)) {
            setAllPermissions(res.data);
          }
        })
        .catch(() => {});
    }
  }, [showPermPicker, allPermissions.length]);

  const filteredPermissions = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    if (!q) return allPermissions.slice(0, 80);
    return allPermissions
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.codename.toLowerCase().includes(q) ||
          p.app_label.toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [allPermissions, permSearch]);

  if (!userId) return null;

  const notifyLocal = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 4000);
  };

  const toggleRoleId = (id: string) => {
    setForm((prev) => ({
      ...prev,
      role_ids: prev.role_ids.includes(id)
        ? prev.role_ids.filter((r) => r !== id)
        : [...prev.role_ids, id],
    }));
  };

  const toggleGroupId = (id: number) => {
    setForm((prev) => ({
      ...prev,
      group_ids: prev.group_ids.includes(id)
        ? prev.group_ids.filter((g) => g !== id)
        : [...prev.group_ids, id],
    }));
  };

  const togglePermId = (id: number) => {
    setForm((prev) => ({
      ...prev,
      user_permission_ids: prev.user_permission_ids.includes(id)
        ? prev.user_permission_ids.filter((p) => p !== id)
        : [...prev.user_permission_ids, id],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload: Record<string, any> = {
        email: form.email.trim(),
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        is_active: form.is_active,
        is_staff: form.is_staff,
        is_superuser: form.is_superuser,
        email_verified: form.email_verified,
        phone_verified: form.phone_verified,
        role_ids: form.role_ids,
        group_ids: form.group_ids,
        user_permission_ids: form.user_permission_ids,
      };
      if (form.password.trim()) {
        payload.password = form.password.trim();
      }
      if (form.employee_code.trim()) {
        payload.employee_code = form.employee_code.trim();
        payload.department = form.department.trim() || "General";
        payload.designation = form.designation.trim() || "Staff Member";
      }

      const res: any = await apiClient.patch(`/admin/users/${userId}`, payload);
      if (res?.success) {
        onUpdated(res.data?.message || "ব্যবহারকারীর তথ্য সফলভাবে আপডেট হয়েছে!");
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "তথ্য সংরক্ষণ ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async () => {
    if (
      !confirm(
        `আপনি কি নিশ্চিত যে '${detail?.user?.email || "এই ব্যবহারকারী"}' কে স্থায়ীভাবে মুছে ফেলতে চান?`
      )
    )
      return;
    setErrorMsg(null);
    try {
      const res: any = await apiClient.delete(`/admin/users/${userId}`);
      if (res?.success) {
        onUpdated(res.data?.message || "ব্যবহারকারী মুছে ফেলা হয়েছে।");
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ব্যবহারকারী মুছে ফেলা সম্ভব হয়নি।");
    }
  };

  const handleResetDevices = async () => {
    if (
      !confirm(
        "এই ব্যবহারকারীর সকল নিবন্ধিত ডিভাইস রিসেট ও সক্রিয় সেশন লগআউট করতে চান?"
      )
    )
      return;
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post(`/admin/users/${userId}/reset-devices`, {
        reason: resetReason.trim() || "Customer Support 1-Click Device Reset",
      });
      if (res?.success) {
        setResetReason("");
        notifyLocal("ডিভাইস রিসেট ও অডিট লগ সম্পন্ন হয়েছে!");
        await loadDetails(userId);
        onUpdated("ডিভাইস রিসেট সম্পন্ন হয়েছে!");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ডিভাইস রিসেট ব্যর্থ হয়েছে।");
    }
  };

  const handleToggleDeviceLock = async (deviceId: string) => {
    try {
      const res: any = await apiClient.post(
        `/admin/devices/${deviceId}/toggle-active`
      );
      if (res?.success) {
        notifyLocal(res.data?.message || "ডিভাইস স্ট্যাটাস পরিবর্তিত হয়েছে।");
        await loadDetails(userId);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ডিভাইস স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।");
    }
  };

  const handleDeleteDevice = async (deviceId: string) => {
    if (!confirm("এই ডিভাইসটি স্থায়ীভাবে বিচ্ছিন্ন করতে চান?")) return;
    try {
      const res: any = await apiClient.delete(`/admin/devices/${deviceId}`);
      if (res?.success) {
        notifyLocal("ডিভাইস বিচ্ছিন্ন করা হয়েছে।");
        await loadDetails(userId);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ডিভাইস বিচ্ছিন্ন করা যায়নি।");
    }
  };

  const handleForceLogoutAll = async () => {
    if (!confirm("ব্যবহারকারীর সকল সক্রিয় JWT সেশন লগআউট করতে চান?")) return;
    try {
      const res: any = await apiClient.post(
        `/admin/users/${userId}/force-logout`
      );
      if (res?.success) {
        notifyLocal(res.data?.message || "সকল সেশন রিভোক করা হয়েছে।");
        await loadDetails(userId);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ফোর্স লগআউট ব্যর্থ হয়েছে।");
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res: any = await apiClient.post(
        `/admin/sessions/${sessionId}/revoke`
      );
      if (res?.success) {
        notifyLocal("সেশন রিভোক করা হয়েছে।");
        await loadDetails(userId);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "সেশন রিভোক ব্যর্থ হয়েছে।");
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-150">
      <div className="bg-white w-full sm:max-w-2xl h-[100dvh] shadow-2xl sm:border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-purple-50/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
              {(detail?.user?.first_name?.[0] || detail?.user?.email?.[0] || "U").toUpperCase()}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                {detail?.user
                  ? `${detail.user.first_name} ${detail.user.last_name}`.trim() ||
                    detail.user.email
                  : "লোড হচ্ছে..."}
              </h3>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {detail?.user?.email} • ID: {userId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-4 pt-2.5 border-b border-slate-200 bg-white flex items-center gap-1 overflow-x-auto text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setDrawerTab("profile")}
            className={`px-3.5 py-2 border-b-2 transition whitespace-nowrap flex items-center gap-1.5 ${
              drawerTab === "profile"
                ? "border-purple-600 text-purple-700 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>প্রোফাইল ও পারমিশন</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerTab("security")}
            className={`px-3.5 py-2 border-b-2 transition whitespace-nowrap flex items-center gap-1.5 ${
              drawerTab === "security"
                ? "border-purple-600 text-purple-700 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>
              ডিভাইস ও সেশন ({detail?.devices?.filter((d) => d.is_active).length || 0}/2)
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerTab("audit")}
            className={`px-3.5 py-2 border-b-2 transition whitespace-nowrap flex items-center gap-1.5 ${
              drawerTab === "audit"
                ? "border-purple-600 text-purple-700 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>বই, অর্ডার ও অডিট</span>
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {actionMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{actionMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-slate-400">
              <RefreshCw className="w-7 h-7 animate-spin text-purple-600 mx-auto mb-2" />
              <span>ব্যবহারকারীর বিস্তারিত তথ্য লোড হচ্ছে...</span>
            </div>
          ) : (
            <>
              {/* TAB 1: PROFILE, ROLES, GROUPS, PERMISSIONS & STAFF */}
              {drawerTab === "profile" && (
                <form onSubmit={handleSave} className="space-y-4">
                  <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
                    <h4 className="font-bold text-slate-800 flex items-center gap-2 border-b border-slate-200 pb-2">
                      <Users className="w-4 h-4 text-purple-600" />
                      <span>ব্যক্তিগত তথ্য ও ক্রেডেনশিয়াল</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          ইমেইল ঠিকানা *
                        </label>
                        <input
                          type="email"
                          required
                          value={form.email}
                          onChange={(e) =>
                            setForm({ ...form, email: e.target.value })
                          }
                          className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg bg-white font-mono text-sm sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          ফোন নাম্বার
                        </label>
                        <input
                          type="text"
                          placeholder="+8801XXXXXXXXX"
                          value={form.phone}
                          onChange={(e) =>
                            setForm({ ...form, phone: e.target.value })
                          }
                          className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg bg-white font-mono text-sm sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          প্রথম নাম
                        </label>
                        <input
                          type="text"
                          value={form.first_name}
                          onChange={(e) =>
                            setForm({ ...form, first_name: e.target.value })
                          }
                          className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg bg-white text-sm sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          শেষ নাম
                        </label>
                        <input
                          type="text"
                          value={form.last_name}
                          onChange={(e) =>
                            setForm({ ...form, last_name: e.target.value })
                          }
                          className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg bg-white text-sm sm:text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-slate-700">
                          নতুন পাসওয়ার্ড সেট করুন (ঐচ্ছিক)
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const pwd = `Prs@${Math.floor(100000 + Math.random() * 900000)}`;
                            setForm({ ...form, password: pwd });
                            setShowPassword(true);
                          }}
                          className="text-[11px] font-semibold text-purple-600 hover:text-purple-700 flex items-center gap-1"
                        >
                          <Wand2 className="w-3 h-3" />
                          <span>নতুন পাসওয়ার্ড জেনারেট</span>
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          placeholder="অপরিবর্তিত রাখতে চাইলে খালি রাখুন..."
                          value={form.password}
                          onChange={(e) =>
                            setForm({ ...form, password: e.target.value })
                          }
                          className="w-full px-3 py-2 sm:py-1.5 pr-9 border border-slate-200 rounded-lg bg-white font-mono text-sm sm:text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* All 5 Django Boolean Flags */}
                    <div className="pt-2 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.is_active}
                          onChange={(e) =>
                            setForm({ ...form, is_active: e.target.checked })
                          }
                          className="rounded text-emerald-600"
                        />
                        <span className="font-semibold text-slate-700">
                          সক্রিয় (Active)
                        </span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.email_verified}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              email_verified: e.target.checked,
                            })
                          }
                          className="rounded text-emerald-600"
                        />
                        <span className="font-semibold text-slate-700">
                          ইমেইল ভেরিফাইড
                        </span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.phone_verified}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              phone_verified: e.target.checked,
                            })
                          }
                          className="rounded text-emerald-600"
                        />
                        <span className="font-semibold text-slate-700">
                          ফোন ভেরিফাইড
                        </span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.is_staff}
                          onChange={(e) =>
                            setForm({ ...form, is_staff: e.target.checked })
                          }
                          className="rounded text-purple-600"
                        />
                        <span className="font-semibold text-slate-700">
                          স্টাফ (Staff)
                        </span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={form.is_superuser}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              is_superuser: e.target.checked,
                              is_staff: e.target.checked ? true : form.is_staff,
                            })
                          }
                          className="rounded text-rose-600"
                        />
                        <span className="font-semibold text-slate-700">
                          সুপারইউজার মর্যাদা (Superuser)
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Multi-Role Assignment (UserRoleInline) */}
                  <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <h4 className="font-bold text-slate-800 flex items-center gap-2">
                        <Key className="w-4 h-4 text-amber-600" />
                        <span>সিস্টেম রোলসমূহ (User Roles Inline)</span>
                      </h4>
                      <span className="text-[11px] text-slate-500">
                        {form.role_ids.length} টি নির্বাচিত
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {roles.map((r) => {
                        const selected = form.role_ids.includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => toggleRoleId(r.id)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                              selected
                                ? "bg-purple-600 text-white border-purple-600 shadow-2xs"
                                : "bg-white text-slate-600 border-slate-200 hover:border-purple-300"
                            }`}
                          >
                            {r.name} ({r.id})
                          </button>
                        );
                      })}
                    </div>
                    {detail?.roles && detail.roles.length > 0 && (
                      <div className="pt-2 space-y-1">
                        {detail.roles.map((r, i) => (
                          <div
                            key={i}
                            className="text-[11px] text-slate-500 flex items-center justify-between bg-white px-2.5 py-1 rounded border border-slate-100"
                          >
                            <span className="font-semibold text-slate-700">
                              {r.role_name}
                            </span>
                            <span className="font-mono text-[10px]">
                              By {r.assigned_by} •{" "}
                              {formatBengaliDate(r.assigned_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Django Groups & User Permissions */}
                  <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <h4 className="font-bold text-slate-800 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-indigo-600" />
                        <span>দল ও পারমিশন (Django Groups & Permissions)</span>
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowPermPicker(!showPermPicker)}
                        className="text-[11px] font-bold text-indigo-600 hover:underline"
                      >
                        {showPermPicker
                          ? "সরাসরি পারমিশন লুকান"
                          : `সরাসরি পারমিশন (${form.user_permission_ids.length})`}
                      </button>
                    </div>

                    {groups.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {groups.map((g) => {
                          const selected = form.group_ids.includes(g.id);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => toggleGroupId(g.id)}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                                selected
                                  ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                                  : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                              }`}
                            >
                              {g.name} ({g.permission_count} perms)
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">
                        কোনো পারমিশন গ্রুপ তৈরি করা নেই। &ldquo;দল ও পারমিশনসমূহ&rdquo; থেকে গ্রুপ তৈরি করুন।
                      </p>
                    )}

                    {showPermPicker && (
                      <div className="pt-2 border-t border-slate-200 space-y-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="পারমিশন খুঁজুন (e.g. ebook, order, user)..."
                            value={permSearch}
                            onChange={(e) => setPermSearch(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                        </div>
                        <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-lg bg-white divide-y divide-slate-100">
                          {filteredPermissions.map((p) => {
                            const checked = form.user_permission_ids.includes(
                              p.id
                            );
                            return (
                              <label
                                key={p.id}
                                className="flex items-center gap-2 px-2.5 py-1.5 hover:bg-slate-50 cursor-pointer text-[11px]"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => togglePermId(p.id)}
                                  className="rounded text-indigo-600"
                                />
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                  {p.app_label}
                                </span>
                                <span className="text-slate-700 truncate">
                                  {p.name}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Staff Profile Inline */}
                  {(form.is_staff || detail?.staff_profile) && (
                    <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-200 space-y-3">
                      <h4 className="font-bold text-amber-900 flex items-center gap-2 border-b border-amber-200/70 pb-2">
                        <Briefcase className="w-4 h-4 text-amber-700" />
                        <span>স্টাফ প্রোফাইল (Staff Profile Inline)</span>
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            এমপ্লয়ি কোড
                          </label>
                          <input
                            type="text"
                            placeholder="ADM-001"
                            value={form.employee_code}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                employee_code: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-2 sm:py-1.5 border border-amber-200 rounded-lg bg-white font-mono text-sm sm:text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            ডিপার্টমেন্ট
                          </label>
                          <input
                            type="text"
                            placeholder="Support Desk"
                            value={form.department}
                            onChange={(e) =>
                              setForm({ ...form, department: e.target.value })
                            }
                            className="w-full px-2.5 py-2 sm:py-1.5 border border-amber-200 rounded-lg bg-white text-sm sm:text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            পদবি (Designation)
                          </label>
                          <input
                            type="text"
                            placeholder="Executive"
                            value={form.designation}
                            onChange={(e) =>
                              setForm({ ...form, designation: e.target.value })
                            }
                            className="w-full px-2.5 py-2 sm:py-1.5 border border-amber-200 rounded-lg bg-white text-sm sm:text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Save / Delete Footer */}
                  <div className="flex items-center justify-between pt-3 border-t border-slate-200 sticky bottom-0 bg-white py-3">
                    <button
                      type="button"
                      onClick={handleDeleteUser}
                      className="text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ইউজার ডিলিট</span>
                    </button>

                    <button
                      type="submit"
                      disabled={saving}
                      className="px-5 py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold shadow-sm flex items-center gap-1.5 disabled:opacity-60 transition"
                    >
                      {saving ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>সংরক্ষণ হচ্ছে...</span>
                        </>
                      ) : (
                        <span>পরিবর্তন সংরক্ষণ করুন</span>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: DEVICES & SESSIONS */}
              {drawerTab === "security" && (
                <div className="space-y-5">
                  {/* Registered Devices */}
                  <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                      <h4 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-blue-600" />
                        <span>নিবন্ধিত ডিভাইসসমূহ (Smart 2-Device Lock)</span>
                      </h4>
                      <button
                        type="button"
                        onClick={handleResetDevices}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 font-bold text-[11px] flex items-center gap-1 self-start transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>1-Click সব ডিভাইস রিসেট</span>
                      </button>
                    </div>

                    <input
                      type="text"
                      placeholder="রিসেটের কারণ লিখুন (Audit Log Reason - ঐচ্ছিক)..."
                      value={resetReason}
                      onChange={(e) => setResetReason(e.target.value)}
                      className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg bg-white text-sm sm:text-[11px]"
                    />

                    {detail?.devices && detail.devices.length > 0 ? (
                      <div className="space-y-2">
                        {detail.devices.map((d) => (
                          <div
                            key={d.id}
                            className="p-3 bg-white rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-800 truncate">
                                  {d.device_name}
                                </span>
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                                  {d.device_type}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    d.is_active
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-rose-100 text-rose-700"
                                  }`}
                                >
                                  {d.is_active ? "Active" : "Locked"}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500 font-mono mt-1 break-all">
                                Slot {d.slot_number} • IP: {d.ip_address} •
                                সক্রিয়: {formatBengaliDate(d.last_active_at)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                              <button
                                type="button"
                                onClick={() => handleToggleDeviceLock(d.id)}
                                className={`p-2 sm:p-1.5 rounded-lg border transition ${
                                  d.is_active
                                    ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                }`}
                                title={
                                  d.is_active ? "ডিভাইস লক" : "ডিভাইস আনলক"
                                }
                              >
                                {d.is_active ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDevice(d.id)}
                                className="p-2 sm:p-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 transition"
                                title="ডিভাইস মুছে ফেলুন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400 italic text-center py-3">
                        কোনো নিবন্ধিত ডিভাইস নেই।
                      </p>
                    )}
                  </div>

                  {/* Active Sessions Inline */}
                  <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                      <h4 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                        <LogOut className="w-4 h-4 text-emerald-600" />
                        <span>ইউজার সেশনসমূহ (JWT Sessions)</span>
                      </h4>
                      <button
                        type="button"
                        onClick={handleForceLogoutAll}
                        className="px-2.5 py-1.5 sm:py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] flex items-center gap-1 self-start sm:self-auto transition"
                      >
                        <LogOut className="w-3 h-3" />
                        <span>সকল সেশন ফোর্স লগআউট</span>
                      </button>
                    </div>

                    {detail?.sessions && detail.sessions.length > 0 ? (
                      <div className="space-y-2">
                        {detail.sessions.map((s) => (
                          <div
                            key={s.id}
                            className="p-3 bg-white rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-800 truncate">
                                  {s.device_name || "Web Browser"}
                                </span>
                                {s.is_revoked ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                                    Revoked
                                  </span>
                                ) : s.is_expired ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                                    Expired
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                                    Active
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-500 font-mono mt-0.5 break-all">
                                IP: {s.ip_address} • তৈরি:{" "}
                                {formatBengaliDate(s.created_at)}
                              </p>
                            </div>
                            {!s.is_revoked && !s.is_expired && (
                              <button
                                type="button"
                                onClick={() => handleRevokeSession(s.id)}
                                className="px-2.5 py-1.5 sm:py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold text-[11px] self-end sm:self-center transition shrink-0"
                              >
                                রিভোক
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400 italic text-center py-3">
                        কোনো সেশন রেকর্ড পাওয়া যায়নি।
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: LIBRARY, ORDERS & AUDIT HISTORY */}
              {drawerTab === "audit" && (
                <div className="space-y-5">
                  {/* Orders Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                    <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                      <span className="text-[10px] font-bold text-purple-600 block">
                        মোট অর্ডার
                      </span>
                      <span className="text-lg font-extrabold text-slate-900">
                        {detail?.orders_summary?.total_orders ?? 0} টি
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[10px] font-bold text-emerald-700 block">
                        সম্পন্ন অর্ডার
                      </span>
                      <span className="text-lg font-extrabold text-emerald-700">
                        {detail?.orders_summary?.completed_orders ?? 0} টি
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                      <span className="text-[10px] font-bold text-blue-700 block">
                        মোট ক্রয় (BDT)
                      </span>
                      <span className="text-lg font-extrabold text-blue-800">
                        ৳{detail?.orders_summary?.total_spent || "0.00"}
                      </span>
                    </div>
                  </div>

                  {/* Owned E-Books */}
                  <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-2.5">
                    <h4 className="font-bold text-slate-800 flex items-center gap-2 border-b border-slate-200 pb-2">
                      <BookOpen className="w-4 h-4 text-[#0b836c]" />
                      <span>
                        লাইব্রেরি বইসমূহ ({detail?.entitlements?.length || 0})
                      </span>
                    </h4>
                    {detail?.entitlements && detail.entitlements.length > 0 ? (
                      <div className="space-y-1.5">
                        {detail.entitlements.map((e) => (
                          <div
                            key={e.id}
                            className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between"
                          >
                            <span className="font-semibold text-slate-800 truncate">
                              {e.ebook_title}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                e.status === "ACTIVE"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {e.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400 italic text-center py-2">
                        কোনো বইয়ের লাইব্রেরি অ্যাক্সেস নেই।
                      </p>
                    )}
                  </div>

                  {/* Recent OTP Challenges */}
                  <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-2.5">
                    <h4 className="font-bold text-slate-800 flex items-center gap-2 border-b border-slate-200 pb-2">
                      <KeyRound className="w-4 h-4 text-purple-600" />
                      <span>সাম্প্রতিক ওটিপি চ্যালেঞ্জসমূহ</span>
                    </h4>
                    {detail?.recent_otps && detail.recent_otps.length > 0 ? (
                      <div className="space-y-1.5">
                        {detail.recent_otps.map((o) => (
                          <div
                            key={o.id}
                            className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between"
                          >
                            <div>
                              <span className="font-bold text-slate-700">
                                {o.purpose} ({o.channel})
                              </span>
                              <span className="block text-[10px] text-slate-400">
                                {formatBengaliDate(o.created_at)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold px-2 py-0.5 bg-slate-100 rounded text-slate-800">
                                {o.code}
                              </span>
                              {o.is_consumed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                              ) : (
                                <XCircle className="w-4 h-4 text-amber-500" />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400 italic text-center py-2">
                        কোনো ওটিপি ইতিহাস নেই।
                      </p>
                    )}
                  </div>

                  {/* Device Reset Audit Logs */}
                  <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-2.5">
                    <h4 className="font-bold text-slate-800 flex items-center gap-2 border-b border-slate-200 pb-2">
                      <ShoppingBag className="w-4 h-4 text-rose-600" />
                      <span>ডিভাইস রিসেট অডিট হিস্ট্রি</span>
                    </h4>
                    {detail?.reset_audits && detail.reset_audits.length > 0 ? (
                      <div className="space-y-1.5">
                        {detail.reset_audits.map((ra) => (
                          <div
                            key={ra.id}
                            className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1"
                          >
                            <p className="font-semibold text-slate-800">
                              {ra.reason}
                            </p>
                            <p className="text-[10px] text-slate-500 font-mono">
                              By {ra.agent_email} • IP: {ra.ip_address} •{" "}
                              {formatBengaliDate(ra.created_at)}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400 italic text-center py-2">
                        কোনো ডিভাইস রিসেট অডিট রেকর্ড নেই।
                      </p>
                    )}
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
