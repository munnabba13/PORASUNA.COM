"use client";

import React, { useState } from "react";
import {
  UserPlus,
  X,
  Eye,
  EyeOff,
  Wand2,
  Shield,
  Users as UsersIcon,
  Briefcase,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { RoleOption, GroupOption } from "./types";

interface AddUserModalProps {
  open: boolean;
  roles: RoleOption[];
  groups: GroupOption[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function generateStrongPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  let pwd = "";
  for (let i = 0; i < 12; i++) {
    pwd += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pwd;
}

export function AddUserModal({
  open,
  roles,
  groups,
  onClose,
  onSuccess,
}: AddUserModalProps) {
  const [form, setForm] = useState({
    email: "",
    phone: "",
    first_name: "",
    last_name: "",
    password: generateStrongPassword(),
    role_ids: ["STUDENT"] as string[],
    group_ids: [] as number[],
    is_active: true,
    is_staff: false,
    is_superuser: false,
    email_verified: false,
    phone_verified: false,
    employee_code: "",
    department: "Learner Support Desk",
    designation: "Support Executive",
  });
  const [showPassword, setShowPassword] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!open) return null;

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.email.trim()) {
      setFormError("ইমেইল ঠিকানা আবশ্যক।");
      return;
    }

    setSubmitting(true);
    try {
      const res: any = await apiClient.post("/admin/users", {
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        password: form.password,
        role: form.role_ids[0] || "STUDENT",
        role_ids: form.role_ids,
        group_ids: form.group_ids,
        is_active: form.is_active,
        is_staff: form.is_staff,
        is_superuser: form.is_superuser,
        email_verified: form.email_verified,
        phone_verified: form.phone_verified,
        employee_code: form.is_staff && form.employee_code.trim() ? form.employee_code.trim() : null,
        department: form.is_staff && form.employee_code.trim() ? form.department.trim() : null,
        designation: form.is_staff && form.employee_code.trim() ? form.designation.trim() : null,
      });

      if (res?.success) {
        setForm({
          email: "",
          phone: "",
          first_name: "",
          last_name: "",
          password: generateStrongPassword(),
          role_ids: ["STUDENT"],
          group_ids: [],
          is_active: true,
          is_staff: false,
          is_superuser: false,
          email_verified: false,
          phone_verified: false,
          employee_code: "",
          department: "Learner Support Desk",
          designation: "Support Executive",
        });
        onSuccess(res.data?.message || "নতুন ব্যবহারকারী সফলভাবে তৈরি করা হয়েছে!");
      }
    } catch (err: any) {
      setFormError(err?.message || "ব্যবহারকারী তৈরি ব্যর্থ হয়েছে।");
    } finally {
      setSubmitting(false);
    }
  };

  const availableRoles: Array<{ id: string; name: string }> =
    roles.length > 0
      ? roles.map((r) => ({ id: r.id, name: r.name }))
      : [
          { id: "CUSTOMER", name: "সাধারণ গ্রাহক (Customer)" },
          { id: "STUDENT", name: "শিক্ষার্থী (Student)" },
          { id: "STAFF", name: "স্টাফ মেম্বার (Staff)" },
          { id: "SUPERADMIN", name: "সুপার অ্যাডমিন (SuperAdmin)" },
        ];

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 z-50 animate-in fade-in duration-150">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full p-4 sm:p-6 space-y-4 max-h-[94dvh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-800">
                নতুন ব্যবহারকারী যোগ করুন (Add User)
              </h3>
              <p className="text-[11px] text-slate-500">
                অ্যাকাউন্ট, ভূমিকা, দল (Group) ও ভেরিফিকেশন স্ট্যাটাস নির্ধারণ করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                ইমেইল ঠিকানা (Email) *
              </label>
              <input
                type="email"
                required
                placeholder="user@porasuna.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs focus:outline-none focus:border-[#0b836c] bg-slate-50/40"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                ফোন নাম্বার (Phone Number)
              </label>
              <input
                type="text"
                placeholder="+8801700000000"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs focus:outline-none focus:border-[#0b836c] font-mono bg-slate-50/40"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                প্রথম নাম (First Name)
              </label>
              <input
                type="text"
                placeholder="প্রথম নাম"
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs focus:outline-none focus:border-[#0b836c]"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                শেষ নাম (Last Name)
              </label>
              <input
                type="text"
                placeholder="শেষ নাম"
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs focus:outline-none focus:border-[#0b836c]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">
                পাসওয়ার্ড (Password) *
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, password: generateStrongPassword() })
                }
                className="text-[11px] font-semibold text-purple-600 hover:text-purple-700 flex items-center gap-1"
              >
                <Wand2 className="w-3 h-3" />
                <span>অটো-জেনারেট</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full px-3 py-2 pr-9 border border-slate-200 rounded-lg text-sm sm:text-xs focus:outline-none focus:border-[#0b836c] font-mono"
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

          {/* Multi-role selection */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="font-bold text-slate-700 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-purple-600" />
              <span>সিস্টেম ভূমিকাসমূহ (System Roles)</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {availableRoles.map((r) => {
                const active = form.role_ids.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleRole(r.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                      active
                        ? "bg-purple-600 text-white border-purple-600 shadow-2xs"
                        : "bg-white text-slate-600 border-slate-200 hover:border-purple-300"
                    }`}
                  >
                    {r.name} ({r.id})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Groups selection */}
          {groups.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <label className="font-bold text-slate-700 flex items-center gap-1.5">
                <UsersIcon className="w-3.5 h-3.5 text-indigo-600" />
                <span>দলসমূহ (Permission Groups)</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {groups.map((g) => {
                  const active = form.group_ids.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => toggleGroup(g.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                        active
                          ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                          : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                      }`}
                    >
                      {g.name} ({g.permission_count})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Status & Verification Checkboxes */}
          <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) =>
                  setForm({ ...form, is_active: e.target.checked })
                }
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="font-semibold text-slate-700">
                সক্রিয় অ্যাকাউন্ট (is_active)
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.email_verified}
                onChange={(e) =>
                  setForm({ ...form, email_verified: e.target.checked })
                }
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="font-semibold text-slate-700">
                ইমেইল ভেরিফাইড (email_verified)
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.phone_verified}
                onChange={(e) =>
                  setForm({ ...form, phone_verified: e.target.checked })
                }
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="font-semibold text-slate-700">
                ফোন ভেরিফাইড (phone_verified)
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_staff}
                onChange={(e) =>
                  setForm({ ...form, is_staff: e.target.checked })
                }
                className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
              />
              <span className="font-semibold text-slate-700">
                স্টাফ এক্সেস (is_staff)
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
                className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span className="font-semibold text-slate-700">
                সুপারইউজার মর্যাদা (is_superuser — পূর্ণ সিস্টেম নিয়ন্ত্রণ)
              </span>
            </label>
          </div>

          {/* Optional Staff Profile Fields when is_staff is toggled */}
          {form.is_staff && (
            <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2.5">
              <div className="flex items-center gap-1.5 font-bold text-amber-900">
                <Briefcase className="w-3.5 h-3.5 text-amber-700" />
                <span>স্টাফ প্রোফাইল তথ্য (ঐচ্ছিক)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="এমপ্লয়ি কোড (EMP-005)"
                  value={form.employee_code}
                  onChange={(e) =>
                    setForm({ ...form, employee_code: e.target.value })
                  }
                  className="px-2.5 py-2 sm:py-1.5 border border-amber-200 rounded-lg bg-white font-mono text-sm sm:text-xs"
                />
                <input
                  type="text"
                  placeholder="বিভাগ (Department)"
                  value={form.department}
                  onChange={(e) =>
                    setForm({ ...form, department: e.target.value })
                  }
                  className="px-2.5 py-2 sm:py-1.5 border border-amber-200 rounded-lg bg-white text-sm sm:text-xs"
                />
                <input
                  type="text"
                  placeholder="পদবি (Designation)"
                  value={form.designation}
                  onChange={(e) =>
                    setForm({ ...form, designation: e.target.value })
                  }
                  className="px-2.5 py-2 sm:py-1.5 border border-amber-200 rounded-lg bg-white text-sm sm:text-xs"
                />
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold transition"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-[#0b836c] hover:bg-[#086c59] text-white font-bold shadow-sm shadow-[#0b836c]/30 flex items-center gap-1.5 disabled:opacity-60 transition"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>তৈরি হচ্ছে...</span>
                </>
              ) : (
                <span>সংরক্ষণ করুন (Save)</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
