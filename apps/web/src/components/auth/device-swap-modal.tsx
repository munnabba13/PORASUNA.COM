"use client";

import React, { useEffect, useState } from "react";
import { Smartphone, Laptop, AlertCircle, ArrowRightLeft, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api-client";
import { getDeviceFingerprint, getDeviceName } from "@/lib/fingerprint";

export interface ActiveDevice {
  id?: string;
  device_id?: string;
  slot_number: number;
  device_name: string;
  device_type?: string;
  user_agent?: string;
  ip_address?: string;
  last_active_at: string;
}

interface DeviceSwapModalProps {
  isOpen: boolean;
  pendingToken: string;
  activeDevices: ActiveDevice[];
  maxDevices?: number;
  monthlySwapsUsed?: number;
  monthlySwapsMax?: number;
  onSuccess: (data: any) => void;
  onCancel: () => void;
}

export function DeviceSwapModal({
  isOpen,
  pendingToken,
  activeDevices = [],
  maxDevices = 2,
  monthlySwapsUsed = 0,
  monthlySwapsMax = 2,
  onSuccess,
  onCancel,
}: DeviceSwapModalProps) {
  const [selectedId, setSelectedId] = useState<string>(
    activeDevices[0]?.id || activeDevices[0]?.device_id || String(activeDevices[0]?.slot_number || 1)
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || activeDevices.length === 0) return;
    const validIds = new Set(
      activeDevices.map((d) => d.id || d.device_id || String(d.slot_number))
    );
    if (!validIds.has(selectedId)) {
      setSelectedId(
        activeDevices[0].id || activeDevices[0].device_id || String(activeDevices[0].slot_number || 1)
      );
    }
  }, [isOpen, activeDevices, selectedId]);

  if (!isOpen) return null;

  const remainingSwaps = Math.max(0, monthlySwapsMax - monthlySwapsUsed);

  const handleSwap = async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      const currentFp = await getDeviceFingerprint();
      const currentDevName = getDeviceName();

      const res = await apiClient.post(
        "/auth/device-challenge/swap",
        {
          pending_login_token: pendingToken,
          device_id_to_replace: selectedId,
          device_fingerprint: currentFp,
          device_name: currentDevName,
        }
      );

      if (res.success) {
        onSuccess(res.data);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "ডিভাইস সোয়াপ সম্পন্ন করা সম্ভব হয়নি।");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white">
              ইতিমধ্যে {maxDevices}টি ডিভাইসে লগইন করা আছে
            </h3>
            <p className="text-xs text-slate-500">
              একটি অ্যাকাউন্টে সর্বোচ্চ {maxDevices}টি ডিভাইসে একসাথে লগইন রাখা যায়। এই ডিভাইসে লগইন করতে পুরোনো যেকোনো ১টি ডিভাইস লগআউট করুন।
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50/70 p-3 text-xs text-blue-900 dark:bg-blue-950/30 dark:text-blue-300">
            <span>সুরক্ষা নীতি: প্রতি অ্যাকাউন্টে সর্বোচ্চ {maxDevices}টি সক্রিয় ডিভাইস</span>
            <Badge className="bg-blue-600 text-white font-mono">
              সক্রিয়: {activeDevices.length} / {maxDevices}
            </Badge>
          </div>
          <div className="mt-2 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
            <span>মাসিক ডিভাইস পরিবর্তনের সীমা (মাসে সর্বোচ্চ {monthlySwapsMax} বার)</span>
            <span className="font-mono font-bold">
              ব্যবহৃত: {monthlySwapsUsed} / {monthlySwapsMax} (বাকি: {remainingSwaps})
            </span>
          </div>
          {remainingSwaps <= 0 && (
            <div className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <span>চলতি মাসে সর্বোচ্চ {monthlySwapsMax} বার ডিভাইস পরিবর্তনের সীমা শেষ হয়েছে। অনুগ্রহ করে সাপোর্টে যোগাযোগ করুন।</span>
            </div>
          )}

          <p className="mt-4 text-xs font-semibold text-slate-700 dark:text-slate-300">
            এই নতুন ডিভাইসে লগইন করতে নিচের কোন পুরোনো ডিভাইসটি লগআউট করবেন?
          </p>

          <div className="mt-3 space-y-3">
            {activeDevices.map((dev) => {
              const devKey = dev.id || dev.device_id || String(dev.slot_number);
              const isSelected = selectedId === devKey;
              const isPhone = (dev.device_type === "ANDROID" || dev.device_type === "IOS" ||
                dev.device_name.toLowerCase().includes("phone") || dev.device_name.toLowerCase().includes("mobile"));

              return (
                <div
                  key={devKey}
                  onClick={() => setSelectedId(devKey)}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border p-4 transition ${
                    isSelected
                      ? "border-blue-600 bg-blue-50/30 dark:border-blue-500 dark:bg-blue-950/20"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-800"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {isPhone ? <Smartphone className="h-5 w-5" /> : <Laptop className="h-5 w-5" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          স্লট #{dev.slot_number}: {dev.device_name}
                        </span>
                        <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-600 dark:text-slate-400">
                          {dev.device_type || "WEB"}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 block">
                        সর্বশেষ সক্রিয়: {dev.last_active_at ? new Date(dev.last_active_at).toLocaleString("bn-BD") : "এখনই"}
                      </span>
                      {dev.ip_address && (
                        <span className="text-[11px] text-slate-400 block font-mono">
                          IP: {dev.ip_address}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className={`h-5 w-5 rounded-full border-2 flex items-center justify-center ${
                    isSelected ? "border-blue-600 bg-blue-600" : "border-slate-300 dark:border-slate-700"
                  }`}>
                    {isSelected && <div className="h-2 w-2 rounded-full bg-white" />}
                  </div>
                </div>
              );
            })}
          </div>

          {errorMsg && (
            <div className="mt-4 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="mt-6 flex gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={loading}
              className="w-1/3"
            >
              বাতিল
            </Button>
            <Button
              type="button"
              onClick={handleSwap}
              disabled={loading || !selectedId || remainingSwaps <= 0}
              className="w-2/3 bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <ArrowRightLeft className="h-4 w-4" />
              {loading ? "পরিবর্তন হচ্ছে..." : "নির্বাচিত ডিভাইস লগআউট করে লগইন করুন"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
