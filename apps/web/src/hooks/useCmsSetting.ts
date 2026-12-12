"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { notifyPlatformSettingsUpdated } from "@/lib/platform-settings-context";

export interface CmsHistorySnapshot {
  id: string;
  action: string;
  actor_name: string;
  actor_email?: string | null;
  created_at: string;
  previous_value?: any;
  new_value?: any;
}

export interface CmsConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  loadingLabel?: string;
  onConfirm: () => Promise<void | boolean> | void | boolean;
}

interface UseCmsSettingOptions<T> {
  settingId: string;
  defaultValue: T;
  description: string;
  isPublic?: boolean;
  normalizeLoaded?: (raw: any, defaultVal: T) => T;
  validateBeforeSave?: (val: T) => string | null;
}

export function useCmsSetting<T>({
  settingId,
  defaultValue,
  description,
  isPublic = true,
  normalizeLoaded,
  validateBeforeSave,
}: UseCmsSettingOptions<T>) {
  const [data, setData] = useState<T>(defaultValue);
  const [savedSignature, setSavedSignature] = useState<string>("");
  const [historyLogs, setHistoryLogs] = useState<CmsHistorySnapshot[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [confirmModal, setConfirmModal] = useState<CmsConfirmState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const defaultValueRef = useRef<T>(defaultValue);
  const normalizeLoadedRef = useRef(normalizeLoaded);
  const validateBeforeSaveRef = useRef(validateBeforeSave);
  defaultValueRef.current = defaultValue;
  normalizeLoadedRef.current = normalizeLoaded;
  validateBeforeSaveRef.current = validateBeforeSave;

  const showToast = useCallback((msg: string, type: "success" | "error" = "success") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ msg, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const normalize = useCallback((raw: any): T => {
    const defVal = defaultValueRef.current;
    const customNormalizer = normalizeLoadedRef.current;
    if (customNormalizer) return customNormalizer(raw, defVal);
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return { ...defVal, ...raw };
    }
    return defVal;
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const histRes: any = await apiClient.get(
        `/admin/platform-settings/${settingId}/history?limit=15`,
        { cache: "no-store" }
      );
      if (histRes?.success && Array.isArray(histRes.data)) {
        setHistoryLogs(histRes.data);
      }
    } catch {
      // History requires admin auth and stays empty if unavailable
    }
  }, [settingId]);

  const loadData = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = Boolean(opts?.silent);
    if (!silent) {
      setLoading(true);
    }
    try {
      const res: any = await apiClient.get("/public/settings", { cache: "no-store" });
      const raw = res?.success && res.data ? res.data[settingId] : undefined;
      const next = normalize(raw);
      setData(next);
      setSavedSignature(JSON.stringify(next));
      await loadHistory();
    } catch (err: any) {
      showToast(err?.message || "কনফিগারেশন লোড করতে সমস্যা হয়েছে।", "error");
      if (!silent) {
        const fallback = normalize(undefined);
        setData(fallback);
        setSavedSignature(JSON.stringify(fallback));
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [loadHistory, normalize, settingId, showToast]);

  useEffect(() => {
    loadData();
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [loadData]);

  const currentSignature = useMemo(() => JSON.stringify(data), [data]);
  const isDirty = Boolean(savedSignature) && currentSignature !== savedSignature;

  const saveData = useCallback(
    async (overrideData?: T): Promise<boolean> => {
      const valueToSave = overrideData ?? data;
      const validator = validateBeforeSaveRef.current;
      if (validator) {
        const validationError = validator(valueToSave);
        if (validationError) {
          showToast(validationError, "error");
          return false;
        }
      }

      setSaving(true);
      try {
        const res: any = await apiClient.post("/admin/platform-settings", {
          id: settingId,
          value: valueToSave,
          description,
          is_public: isPublic,
        });

        if (res && res.success) {
          if (overrideData) setData(overrideData);
          setSavedSignature(JSON.stringify(valueToSave));
          notifyPlatformSettingsUpdated();
          showToast("পরিবর্তনগুলো সফলভাবে সেভ এবং লাইভ করা হয়েছে!", "success");
          await loadHistory();
          return true;
        }
        showToast(res?.error?.message || "সেভ ব্যর্থ হয়েছে। আবার চেষ্টা করুন।", "error");
        return false;
      } catch (err: any) {
        showToast(err?.message || "সার্ভার এরর হয়েছে।", "error");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [data, description, isPublic, loadHistory, settingId, showToast]
  );

  const restoreSnapshot = useCallback(
    (snapshotValue: any) => {
      const next = normalize(snapshotValue);
      setData(next);
      showToast("পূর্বের স্ন্যাপশট এডিটরে লোড হয়েছে। লাইভ করতে 'সংরক্ষণ' চাপুন।", "success");
    },
    [normalize, showToast]
  );

  const resetToDefaults = useCallback(() => {
    setConfirmModal({
      title: "ডিফল্ট কনফিগারেশনে রিসেট করবেন?",
      message: "বর্তমান পরিবর্তনগুলো ডিফল্ট সেটিংসে ফিরে যাবে (সংরক্ষণ না করা পর্যন্ত লাইভ সাইটে বদলাবে না)।",
      confirmLabel: "রিসেট করুন",
      onConfirm: () => {
        setData(defaultValueRef.current);
        setConfirmModal(null);
        showToast("ডিফল্ট কনফিগারেশন লোড করা হয়েছে। লাইভ করতে সংরক্ষণ করুন।", "success");
      },
    });
  }, [showToast]);

  return {
    data,
    setData,
    loading,
    saving,
    isDirty,
    historyLogs,
    toast,
    showToast,
    clearToast,
    confirmModal,
    setConfirmModal,
    loadData,
    saveData,
    restoreSnapshot,
    resetToDefaults,
  };
}
