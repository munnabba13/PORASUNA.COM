"use client";

import React, { useState, useEffect } from "react";
import {
  Smartphone,
  Laptop,
  Tablet,
  X,
  AlertCircle,
  RefreshCw,
  Wand2,
  ShieldCheck,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";

interface SimpleUserOption {
  id: string;
  email: string;
  full_name: string;
  devices_count: number;
  is_exempt: boolean;
}

interface AddDeviceModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function generateFingerprintHex() {
  const chars = "abcdef0123456789";
  let out = "dev_";
  for (let i = 0; i < 28; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function AddDeviceModal({ open, onClose, onSuccess }: AddDeviceModalProps) {
  const [users, setUsers] = useState<SimpleUserOption[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    user_id: "",
    device_name: "",
    device_type: "ANDROID",
    device_fingerprint: "",
    slot_number: "AUTO",
    ip_address: "127.0.0.1",
    user_agent: "PORASUNA Mobile/Web Client",
    is_active: true,
    force_replace_oldest: false,
  });

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    let cancelled = false;
    async function loadUsers() {
      setLoadingUsers(true);
      try {
        const res: any = await apiClient.get("/admin/users?page_size=100&ordering=email");
        if (!cancelled && res?.success && res.data?.users) {
          const list = res.data.users.map((u: any) => ({
            id: u.id,
            email: u.email,
            full_name: u.full_name || u.email,
            devices_count: u.devices_count ?? 0,
            is_exempt: Boolean(
              u.is_superuser ||
                (u.roles || []).some((r: string) =>
                  ["SUPERADMIN", "SUPER_ADMIN", "ADMIN"].includes(r)
                )
            ),
          }));
          setUsers(list);
          if (list.length > 0 && !form.user_id) {
            setForm((prev) => ({ ...prev, user_id: list[0].id }));
          }
        }
      } catch {
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    }
    loadUsers();
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const filteredUsers = userSearch.trim()
    ? users.filter(
        (u) =>
          u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
          u.full_name.toLowerCase().includes(userSearch.toLowerCase())
      )
    : users;

  const selectedUserObj = users.find((u) => u.id === form.user_id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.user_id || !form.device_name.trim()) {
      setErrorMsg("ব্যবহারকারী এবং ডিভাইসের নাম নির্বাচন/প্রদান করুন।");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const res: any = await apiClient.post("/admin/devices", {
        user_id: form.user_id,
        device_name: form.device_name.trim(),
        device_type: form.device_type,
        device_fingerprint: form.device_fingerprint.trim() || undefined,
        slot_number: form.slot_number === "AUTO" ? undefined : Number(form.slot_number),
        ip_address: form.ip_address.trim() || "127.0.0.1",
        user_agent: form.user_agent.trim() || "Admin Registered Device",
        is_active: form.is_active,
        force_replace_oldest: form.force_replace_oldest,
      });

      if (res?.success) {
        onSuccess(res.data?.message || "নতুন ডিভাইস সফলভাবে নিবন্ধিত হয়েছে।");
        setForm({
          user_id: users[0]?.id || "",
          device_name: "",
          device_type: "ANDROID",
          device_fingerprint: "",
          slot_number: "AUTO",
          ip_address: "127.0.0.1",
          user_agent: "PORASUNA Mobile/Web Client",
          is_active: true,
          force_replace_oldest: false,
        });
      } else {
        setErrorMsg(res?.error?.message || "ডিভাইস নিবন্ধন ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "ডিভাইস নিবন্ধন ব্যর্থ হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-4 sm:p-6 space-y-4 max-h-[94dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-[#edf7f5] text-[#0b836c] border border-[#a9ddd2] shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                নতুন ডিভাইস নিবন্ধন / হোয়াইটলিস্ট করুন
              </h3>
              <p className="text-[11px] text-slate-500">
                ব্যবহারকারীর জন্য সরাসরি হার্ডওয়্যার ডিভাইস যোগ করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {/* User Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-700">
                ব্যবহারকারী (User) *
              </label>
              {selectedUserObj && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    selectedUserObj.is_exempt
                      ? "bg-purple-100 text-purple-800 border border-purple-200"
                      : selectedUserObj.devices_count >= 2
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {selectedUserObj.is_exempt
                    ? `👑 Platform Admin • সীমাহীন (${selectedUserObj.devices_count}টি সক্রিয়)`
                    : `বর্তমান: ${selectedUserObj.devices_count}/2 সক্রিয় ডিভাইস`}
                </span>
              )}
            </div>
            <input
              type="text"
              placeholder="ইউজার ফিল্টার (ইমেইল বা নাম)..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="w-full px-3 py-2 sm:py-1.5 border border-slate-200 rounded-lg text-sm sm:text-xs bg-slate-50/50 focus:outline-none focus:border-[#0b836c]"
            />
            <select
              required
              value={form.user_id}
              onChange={(e) => setForm({ ...form, user_id: e.target.value })}
              disabled={loadingUsers}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs bg-white focus:outline-none focus:border-[#0b836c]"
            >
              {filteredUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.email}) —{" "}
                  {u.is_exempt
                    ? `[Admin সীমাহীন: ${u.devices_count}টি]`
                    : `[${u.devices_count}/2 ডিভাইস]`}
                </option>
              ))}
            </select>
          </div>

          {/* Device Name & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                ডিভাইসের নাম (Device Name) *
              </label>
              <input
                type="text"
                required
                placeholder="যেমন: Samsung A54 / Chrome"
                value={form.device_name}
                onChange={(e) => setForm({ ...form, device_name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs focus:outline-none focus:border-[#0b836c]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                স্লট নম্বর (Slot Number)
              </label>
              <select
                value={form.slot_number}
                onChange={(e) => setForm({ ...form, slot_number: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs bg-white focus:outline-none focus:border-[#0b836c]"
              >
                <option value="AUTO">অটো (Smart Slot Assign)</option>
                <option value="1">স্লট ১ (Slot 1)</option>
                <option value="2">স্লট ২ (Slot 2)</option>
              </select>
            </div>
          </div>

          {/* Device Type Pills */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">
              ডিভাইস টাইপ (Device Type)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: "ANDROID", label: "Android", icon: Smartphone },
                { key: "IOS", label: "iOS / iPad", icon: Tablet },
                { key: "WEB", label: "Web Browser", icon: Laptop },
              ].map((t) => {
                const Icon = t.icon;
                const active = form.device_type === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setForm({ ...form, device_type: t.key })}
                    className={`py-2 px-2 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 transition ${
                      active
                        ? "bg-[#0b836c] text-white border-[#0b836c] shadow-xs"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fingerprint */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">
                হার্ডওয়্যার ফিঙ্গারপ্রিন্ট (খালি রাখলে অটো তৈরি হবে)
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, device_fingerprint: generateFingerprintHex() })
                }
                className="text-[11px] font-semibold text-purple-600 hover:text-purple-700 flex items-center gap-1"
              >
                <Wand2 className="w-3 h-3" />
                <span>জেনারেট</span>
              </button>
            </div>
            <input
              type="text"
              placeholder="sha256 / unique device fingerprint..."
              value={form.device_fingerprint}
              onChange={(e) =>
                setForm({ ...form, device_fingerprint: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs font-mono focus:outline-none focus:border-[#0b836c]"
            />
          </div>

          {/* IP & User Agent */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                আইপি অ্যাড্রেস (IP)
              </label>
              <input
                type="text"
                value={form.ip_address}
                onChange={(e) => setForm({ ...form, ip_address: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs font-mono focus:outline-none focus:border-[#0b836c]"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                User Agent / মডেল নোট
              </label>
              <input
                type="text"
                value={form.user_agent}
                onChange={(e) => setForm({ ...form, user_agent: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm sm:text-xs focus:outline-none focus:border-[#0b836c]"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="rounded border-slate-300 text-[#0b836c] focus:ring-[#0b836c] w-4 h-4"
              />
              <span className="font-semibold text-slate-700">
                নিবন্ধনের সাথে সাথে সক্রিয় করুন (Active Reading Access)
              </span>
            </label>

            {selectedUserObj &&
              !selectedUserObj.is_exempt &&
              selectedUserObj.devices_count >= 2 &&
              form.is_active && (
              <label className="flex items-start gap-2 cursor-pointer pt-1 border-t border-slate-200/80 text-amber-800">
                <input
                  type="checkbox"
                  checked={form.force_replace_oldest}
                  onChange={(e) =>
                    setForm({ ...form, force_replace_oldest: e.target.checked })
                  }
                  className="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500 w-4 h-4"
                />
                <span className="font-semibold text-[11px]">
                  এই ইউজারের ইতিমধ্যেই ২টি সক্রিয় ডিভাইস আছে — সবচেয়ে পুরোনো ডিভাইসটি লক করে নতুনটি অটো-বসাবেন?
                </span>
              </label>
            )}
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0b836c] hover:bg-[#086c59] text-white shadow-xs transition flex items-center gap-1.5 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>নিবন্ধিত হচ্ছে...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>ডিভাইস নিবন্ধন করুন</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
