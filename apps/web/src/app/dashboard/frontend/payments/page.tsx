"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CreditCard,
  ChevronRight,
  Save,
  ExternalLink,
  Smartphone,
  RotateCcw,
  ShieldAlert,
  Radio,
  PhoneCall,
  History,
  CheckCircle2,
  PlusCircle,
  RefreshCw,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notifyPlatformSettingsUpdated } from "@/lib/platform-settings-context";
import { useCmsSetting } from "@/hooks/useCmsSetting";
import { ManualPaymentSection } from "@/components/checkout/ManualPaymentSection";
import { PaymentQrManagementSection } from "@/components/dashboard/frontend/PaymentQrManagementSection";
import {
  ACCOUNT_TYPE_META,
  DEFAULT_PAYMENTS_CONFIG,
  ManualAccountType,
  ManualProviderChoice,
  normalizeBdMobileInput,
  normalizePaymentsConfig,
  OFFICIAL_SUPPORT_CONTACT,
  OFFICIAL_SUPPORT_TEL,
  PaymentsGatewayConfig,
  resolvePreferredMethod,
} from "@/lib/payment-config";
import { formatBDT } from "@/lib/utils";
import {
  CmsToastBanner,
  CmsConfirmModal,
  CmsLoadingSkeleton,
  CmsHistoryPanel,
  CmsStickySaveBar,
  CmsViewportPreview,
} from "@/components/dashboard/CmsSettingUi";

export default function PaymentGatewaysControlPage() {
  const {
    data: config,
    setData: setConfig,
    loading,
    saving,
    isDirty: configDirty,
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
  } = useCmsSetting<PaymentsGatewayConfig>({
    settingId: "payment_gateways_config",
    defaultValue: DEFAULT_PAYMENTS_CONFIG,
    description: "পেমেন্ট গেটওয়ে সক্রিয়/নিষ্ক্রিয় সেটিংস",
    normalizeLoaded: normalizePaymentsConfig,
    validateBeforeSave: (val) => {
      if (!val.bkash_enabled && !val.nagad_enabled && !val.manual_enabled) {
        return "সতর্কতা: কমপক্ষে একটি পেমেন্ট মেথড সক্রিয় রাখতে হবে!";
      }
      if (val.manual_enabled) {
        if (
          !val.manual_bkash_enabled &&
          !val.merchant_bkash_enabled &&
          !val.manual_nagad_enabled &&
          !val.merchant_nagad_enabled
        ) {
          return "ম্যানুয়াল / মার্চেন্ট পেমেন্ট চালু থাকলে অন্তত বিকাশ বা নগদের একটি অপশন চালু রাখতে হবে।";
        }
        if (val.manual_bkash_enabled && !val.bkash_account_number?.trim()) {
          return "পার্সোনাল বিকাশ চালু থাকলে বিকাশ একাউন্ট নম্বর প্রদান করা আবশ্যক।";
        }
        if (val.merchant_bkash_enabled && !val.merchant_bkash_account_number?.trim()) {
          return "বিকাশ মার্চেন্ট চালু থাকলে মার্চেন্ট নম্বর প্রদান করা আবশ্যক।";
        }
        if (val.manual_nagad_enabled && !val.nagad_account_number?.trim()) {
          return "পার্সোনাল নগদ চালু থাকলে নগদ একাউন্ট নম্বর প্রদান করা আবশ্যক।";
        }
        if (val.merchant_nagad_enabled && !val.merchant_nagad_account_number?.trim()) {
          return "নগদ মার্চেন্ট চালু থাকলে মার্চেন্ট নম্বর প্রদান করা আবশ্যক।";
        }
      }
      return null;
    },
  });

  // Synchronized `bkash_live_enabled` state & DB Receiving Account Lifecycle
  const [bkashLiveEnabled, setBkashLiveEnabled] = useState<boolean>(false);
  const [savedBkashLive, setSavedBkashLive] = useState<boolean>(false);
  const [previewMethod, setPreviewMethod] = useState<"bkash" | "nagad" | "manual">("bkash");
  const [previewManualProvider, setPreviewManualProvider] = useState<ManualProviderChoice>("manual_bkash");
  const [previewSenderPhone, setPreviewSenderPhone] = useState<string>("");
  const [previewTrxId, setPreviewTrxId] = useState<string>("");

  const [manualAccountsData, setManualAccountsData] = useState<any | null>(null);
  const [accountsLoading, setAccountsLoading] = useState<boolean>(true);
  const [manualBusy, setManualBusy] = useState<string | null>(null);

  type ChannelDraftState = Record<
    ManualProviderChoice,
    { number: string; label: string; reason: string }
  >;
  const EMPTY_DRAFTS: ChannelDraftState = {
    manual_bkash: { number: "", label: "", reason: "" },
    merchant_bkash: { number: "", label: "", reason: "" },
    manual_nagad: { number: "", label: "", reason: "" },
    merchant_nagad: { number: "", label: "", reason: "" },
  };
  const [channelDrafts, setChannelDrafts] = useState<ChannelDraftState>(EMPTY_DRAFTS);

  const updateChannelDraft = (
    slot: ManualProviderChoice,
    field: "number" | "label" | "reason",
    val: string
  ) => {
    setChannelDrafts((prev) => ({
      ...prev,
      [slot]: { ...prev[slot], [field]: val },
    }));
  };

  const loadBkashLiveSetting = async () => {
    try {
      const res: any = await apiClient.get("/public/settings", { cache: "no-store" });
      const enabled = Boolean(res?.data?.bkash_live_enabled?.enabled);
      setBkashLiveEnabled(enabled);
      setSavedBkashLive(enabled);
    } catch {}
  };

  const loadManualAccounts = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const res: any = await apiClient.get("/admin/manual-payments/accounts", { cache: "no-store" });
      if (res?.success && res.data) {
        setManualAccountsData(res.data);
      }
    } catch (err) {
      console.warn("Could not load /admin/manual-payments/accounts:", err);
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBkashLiveSetting();
    loadManualAccounts();
  }, [loadManualAccounts]);

  const handleToggleSubMethod = async (
    methodKey:
      | "manual_bkash_enabled"
      | "merchant_bkash_enabled"
      | "manual_nagad_enabled"
      | "merchant_nagad_enabled"
  ) => {
    const slotMap = {
      manual_bkash_enabled: {
        activeAcc: manualAccountsData?.active_personal_bkash ?? manualAccountsData?.active_bkash,
        cur: Boolean(manualAccountsData?.settings?.manual_bkash_enabled ?? config.manual_bkash_enabled),
        label: "Personal bKash",
      },
      merchant_bkash_enabled: {
        activeAcc: manualAccountsData?.active_merchant_bkash,
        cur: Boolean(manualAccountsData?.settings?.merchant_bkash_enabled ?? config.merchant_bkash_enabled),
        label: "bKash Merchant",
      },
      manual_nagad_enabled: {
        activeAcc: manualAccountsData?.active_personal_nagad ?? manualAccountsData?.active_nagad,
        cur: Boolean(manualAccountsData?.settings?.manual_nagad_enabled ?? config.manual_nagad_enabled),
        label: "Personal Nagad",
      },
      merchant_nagad_enabled: {
        activeAcc: manualAccountsData?.active_merchant_nagad,
        cur: Boolean(manualAccountsData?.settings?.merchant_nagad_enabled ?? config.merchant_nagad_enabled),
        label: "Nagad Merchant",
      },
    } as const;
    const slotInfo = slotMap[methodKey];

    if (!slotInfo.cur && !slotInfo.activeAcc?.account_number) {
      showToast(`প্রথমে নিচের ফর্ম থেকে একটি ${slotInfo.label} রিসিভিং নম্বর যোগ করুন।`, "error");
      return;
    }

    setManualBusy(methodKey);
    try {
      const res: any = await apiClient.patch("/admin/manual-payments/settings", {
        [methodKey]: !slotInfo.cur,
      });
      if (res?.success) {
        showToast(res.data?.message || `${slotInfo.label} সেটিংস আপডেট হয়েছে।`);
        await Promise.all([loadManualAccounts(), loadData({ silent: true })]);
        notifyPlatformSettingsUpdated();
      } else {
        showToast(res?.error?.message || "সেটিংস পরিবর্তন করা যায়নি।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "সেটিংস পরিবর্তন করা যায়নি।", "error");
    } finally {
      setManualBusy(null);
    }
  };

  const requestActivateNumber = (
    slotKey: ManualProviderChoice,
    method: "BKASH" | "NAGAD",
    accType: "personal" | "merchant"
  ) => {
    const draft = channelDrafts[slotKey];
    const norm = normalizeBdMobileInput(draft.number);
    if (!norm) {
      showToast("সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।", "error");
      return;
    }
    if (norm === OFFICIAL_SUPPORT_CONTACT) {
      showToast(
        `${OFFICIAL_SUPPORT_CONTACT} অফিসিয়াল কাস্টমার সাপোর্ট নম্বর। এটি পেমেন্ট রিসিভিং নম্বর হিসেবে সেট করা যাবে না।`,
        "error"
      );
      return;
    }

    const otherSlotActive =
      method === "BKASH"
        ? accType === "merchant"
          ? manualAccountsData?.active_personal_bkash?.account_number
          : manualAccountsData?.active_merchant_bkash?.account_number
        : accType === "merchant"
          ? manualAccountsData?.active_personal_nagad?.account_number
          : manualAccountsData?.active_merchant_nagad?.account_number;
    if (otherSlotActive && otherSlotActive === norm) {
      showToast("পার্সোনাল এবং মার্চেন্ট অ্যাকাউন্টের জন্য একই নম্বর ব্যবহার করা যাবে না।", "error");
      return;
    }

    const currentActive =
      method === "BKASH"
        ? accType === "merchant"
          ? manualAccountsData?.active_merchant_bkash?.account_number
          : manualAccountsData?.active_personal_bkash?.account_number
        : accType === "merchant"
          ? manualAccountsData?.active_merchant_nagad?.account_number
          : manualAccountsData?.active_personal_nagad?.account_number;

    const methodLabel =
      method === "BKASH"
        ? accType === "merchant" ? "bKash Merchant" : "Personal bKash"
        : accType === "merchant" ? "Nagad Merchant" : "Personal Nagad";

    setConfirmModal({
      title: `${methodLabel} রিসিভিং নম্বর পরিবর্তন নিশ্চিত করুন`,
      message: currentActive
        ? `নতুন নম্বর ${norm} সক্রিয় করা হলে পূর্ববর্তী নম্বর ${currentActive} ও এর সকল কালেকশন ইতিহাস সংরক্ষিত থাকবে এবং এখন থেকে নতুন পেমেন্ট ${norm} নম্বরে রেকর্ড হবে।`
        : `${norm} নম্বরটি ${methodLabel}-এর সক্রিয় রিসিভিং নম্বর হিসেবে যুক্ত হবে।`,
      confirmLabel: "নিশ্চিত ও সক্রিয় করুন",
      loadingLabel: "সক্রিয় হচ্ছে...",
      onConfirm: async () => {
        setManualBusy(`save_${slotKey}`);
        try {
          const res: any = await apiClient.post("/admin/manual-payments/accounts", {
            method,
            account_number: norm,
            account_type: accType,
            label: draft.label.trim(),
            reason: draft.reason.trim() || `Updated ${methodLabel} via Admin Payment Settings`,
          });
          if (!res?.success) {
            const msg = res?.error?.message || "রিসিভিং নম্বর সংরক্ষণ ব্যর্থ হয়েছে।";
            showToast(msg, "error");
            throw new Error(msg);
          }
          showToast(res.data?.message || `${methodLabel} নম্বর ${norm} সক্রিয় হয়েছে।`);
          setChannelDrafts((prev) => ({
            ...prev,
            [slotKey]: { number: "", label: "", reason: "" },
          }));
          await Promise.all([loadManualAccounts(), loadData({ silent: true })]);
          notifyPlatformSettingsUpdated();
          setConfirmModal(null);
        } catch (err: any) {
          const msg = err?.message || "রিসিভিং নম্বর সংরক্ষণ ব্যর্থ হয়েছে।";
          showToast(msg, "error");
          throw err instanceof Error ? err : new Error(msg);
        } finally {
          setManualBusy(null);
        }
      },
    });
  };

  const requestReactivateHistorical = (acc: any) => {
    const channelName =
      acc.method === "BKASH"
        ? acc.account_type === "merchant" ? "bKash Merchant" : "Personal bKash"
        : acc.account_type === "merchant" ? "Nagad Merchant" : "Personal Nagad";
    setConfirmModal({
      title: "পূর্ববর্তী রিসিভিং নম্বর পুনরায় চালু করুন",
      message: `${channelName} নম্বর ${acc.account_number}-কে পুনরায় সক্রিয় করা হলে পূর্ববর্তী ব্যবহারের ইতিহাস অক্ষত রেখে নতুন পিরিয়ড শুরু হবে।`,
      confirmLabel: "পুনরায় সক্রিয় করুন",
      loadingLabel: "পুনরায় চালু হচ্ছে...",
      onConfirm: async () => {
        setManualBusy(`react_${acc.id}`);
        try {
          const res: any = await apiClient.post(`/admin/manual-payments/accounts/${acc.id}/activate`, {
            reason: `Reactivated ${channelName} from historical list`,
          });
          if (!res?.success) {
            const msg = res?.error?.message || "নম্বর পুনরায় চালু করা যায়নি।";
            showToast(msg, "error");
            throw new Error(msg);
          }
          showToast(res.data?.message || `${acc.account_number} পুনরায় সক্রিয় হয়েছে।`);
          await Promise.all([loadManualAccounts(), loadData({ silent: true })]);
          notifyPlatformSettingsUpdated();
          setConfirmModal(null);
        } catch (err: any) {
          const msg = err?.message || "নম্বর পুনরায় চালু করা যায়নি।";
          showToast(msg, "error");
          throw err instanceof Error ? err : new Error(msg);
        } finally {
          setManualBusy(null);
        }
      },
    });
  };

  const bkashLiveDirty = bkashLiveEnabled !== savedBkashLive;
  const isDirty = configDirty || bkashLiveDirty;

  const toggleGateway = (gateway: "bkash" | "nagad" | "manual") => {
    setConfig((prev) => {
      const willEnable = !prev[`${gateway}_enabled`];
      let newDefault = prev.default_method;

      if (!willEnable && prev.default_method === gateway) {
        const others: ("bkash" | "nagad" | "manual")[] = (["bkash", "nagad", "manual"] as const).filter(
          (g) => g !== gateway
        );
        const available = others.find((g) => prev[`${g}_enabled`]);
        if (available) newDefault = available;
      }

      if (willEnable) {
        const othersAllDisabled = (["bkash", "nagad", "manual"] as const)
          .filter((g) => g !== gateway)
          .every((g) => !prev[`${g}_enabled`]);
        if (othersAllDisabled) newDefault = gateway;
      }

      return {
        ...prev,
        [`${gateway}_enabled`]: willEnable,
        default_method: newDefault,
      };
    });
  };

  const setDefaultGateway = (gateway: "bkash" | "nagad" | "manual") => {
    if (!config[`${gateway}_enabled`]) {
      showToast("নিষ্ক্রিয় গেটওয়েকে ডিফল্ট করা যাবে না। অনুগ্রহ করে প্রথমে এটি চালু (ON) করুন।", "error");
      return;
    }
    setConfig((prev) => ({ ...prev, default_method: gateway }));
  };

  const handleSave = async () => {
    if (!config.bkash_enabled && !config.nagad_enabled && !config.manual_enabled) {
      showToast("সতর্কতা: কমপক্ষে একটি পেমেন্ট মেথড সক্রিয় রাখতে হবে!", "error");
      return;
    }

    let verifiedDefault = config.default_method;
    if (!config[`${verifiedDefault}_enabled`]) {
      if (config.bkash_enabled) verifiedDefault = "bkash";
      else if (config.nagad_enabled) verifiedDefault = "nagad";
      else if (config.manual_enabled) verifiedDefault = "manual";
    }

    const payload: PaymentsGatewayConfig = {
      ...config,
      default_method: verifiedDefault,
      manual_account_number:
        config.bkash_account_number ||
        config.merchant_bkash_account_number ||
        config.nagad_account_number ||
        config.merchant_nagad_account_number ||
        config.manual_account_number,
    };

    const ok = await saveData(payload);
    if (ok && bkashLiveDirty) {
      try {
        await apiClient.post("/admin/platform-settings", {
          id: "bkash_live_enabled",
          value: { enabled: bkashLiveEnabled },
          description: "Enable bKash Live Payment Gateway",
          is_public: true,
        });
        setSavedBkashLive(bkashLiveEnabled);
        notifyPlatformSettingsUpdated();
      } catch (err: any) {
        showToast(err?.message || "bKash Live সুইচ সেভ ব্যর্থ হয়েছে।", "error");
      }
    }
  };

  const handleDiscardAll = async () => {
    await loadData();
    await loadBkashLiveSetting();
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-6">
      <CmsToastBanner toast={toast} onClose={clearToast} offsetBottom={isDirty} />
      <CmsConfirmModal modal={confirmModal} onClose={() => setConfirmModal(null)} />

      {/* Header & Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1 flex-wrap">
            <Link href="/dashboard" className="hover:text-slate-800 transition">
              ড্যাশবোর্ড
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <Link href="/dashboard/frontend" className="hover:text-slate-800 transition">
              ফ্রন্টএন্ড ডায়নামাইজেশন
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="font-bold text-emerald-600">পেমেন্ট গেটওয়ে কন্ট্রোল</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-100 text-blue-700 shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
                  পেমেন্ট সিস্টেম ও গেটওয়ে সুইচ
                </h1>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                    অসংরক্ষিত পরিবর্তন
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                বিকাশ (Live/Sandbox), নগদ এবং ম্যানুয়াল সেন্ড মানি (পৃথক বিকাশ ও নগদ নম্বর ও ধরন সহ) নিয়ন্ত্রণ করুন
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetToDefaults}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ডিফল্ট</span>
          </button>
          <Link
            href="/cart"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>চেকআউট কার্ট টেস্ট</span>
          </Link>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "সংরক্ষণ হচ্ছে..." : "পরিবর্তন সংরক্ষণ করুন"}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <CmsLoadingSkeleton />
      ) : (
        <>
          {/* 3 Main Payment Method Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Gateway 1: bKash Automated API */}
            <div
              className={`p-5 rounded-2xl border transition-all duration-200 flex flex-col justify-between shadow-2xs ${
                config.bkash_enabled
                  ? "bg-white border-pink-300 ring-2 ring-pink-500/10"
                  : "bg-slate-50 border-slate-200 opacity-60"
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-[#E2136E] text-white flex items-center justify-center font-black text-sm shadow-xs">
                      bK
                    </div>
                    <div>
                      <h3 className="font-black text-sm text-slate-900">বিকাশ পেমেন্ট গেটওয়ে</h3>
                      <span className="text-[10px] text-slate-500">স্বয়ংক্রিয় Tokenized API v1.2</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleGateway("bkash")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      config.bkash_enabled
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {config.bkash_enabled ? "চালু (ON)" : "বন্ধ (OFF)"}
                  </button>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed mb-4">
                  বিকাশ টোকেনাইজড API দিয়ে সরাসরি গ্রাহকের একাউন্ট থেকে পেমেন্ট ভেরিফাই ও তাৎক্ষণিক বই আনলক হয়।
                </p>

                {/* Synced `bkash_live_enabled` Toggle */}
                <div className="mb-4 p-3 rounded-xl bg-pink-50/70 border border-pink-200/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1">
                      <Radio className="w-3.5 h-3.5 text-[#E2136E]" />
                      <span>API এনভায়রনমেন্ট (`bkash_live_enabled`)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setBkashLiveEnabled((p) => !p)}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black transition cursor-pointer ${
                        bkashLiveEnabled
                          ? "bg-[#E2136E] text-white shadow-xs"
                          : "bg-amber-100 text-amber-800 border border-amber-300"
                      }`}
                    >
                      {bkashLiveEnabled ? "লাইভ প্রোডাকশন" : "স্যান্ডবক্স (Test)"}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-snug">
                    {bkashLiveEnabled
                      ? "সতর্কতা: লাইভ মোড চালু — Django .env-এ আসল bKash Merchant credentials থাকা আবশ্যক।"
                      : "স্যান্ডবক্স সিমুলেশন মোড চালু — টেস্ট চেকআউটে রিয়েল টাকা কাটবে না।"}
                  </p>
                </div>
              </div>

              <div
                onClick={() => config.bkash_enabled && setDefaultGateway("bkash")}
                className={`pt-3 border-t border-slate-100 flex items-center justify-between text-xs ${
                  config.bkash_enabled ? "cursor-pointer" : "cursor-not-allowed opacity-50"
                }`}
              >
                <span className="text-slate-500 font-medium">ডিফল্ট গেটওয়ে:</span>
                <input
                  type="radio"
                  name="default_method"
                  checked={config.default_method === "bkash"}
                  onChange={() => setDefaultGateway("bkash")}
                  disabled={!config.bkash_enabled}
                  className="accent-pink-600 cursor-pointer w-4 h-4"
                />
              </div>
            </div>

            {/* Gateway 2: Nagad Automated API */}
            <div
              className={`p-5 rounded-2xl border transition-all duration-200 flex flex-col justify-between shadow-2xs ${
                config.nagad_enabled
                  ? "bg-white border-orange-300 ring-2 ring-orange-500/10"
                  : "bg-slate-50 border-slate-200 opacity-60"
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-[#F7941D] text-white flex items-center justify-center font-black text-sm shadow-xs">
                      নগদ
                    </div>
                    <div>
                      <h3 className="font-black text-sm text-slate-900">নগদ পেমেন্ট গেটওয়ে</h3>
                      <span className="text-[10px] text-slate-500">ডাইরেক্ট চেকআউট রিডাইরেক্ট</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleGateway("nagad")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      config.nagad_enabled
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {config.nagad_enabled ? "চালু (ON)" : "বন্ধ (OFF)"}
                  </button>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed mb-4">
                  নগদ মোবাইল ব্যাংকিং গেটওয়ে। কার্ট এবং কম্বো উভয় চেকআউটেই এটি কাজ করে।
                </p>

                <div className="mb-4 p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-[10px] text-amber-900 leading-snug space-y-1">
                    <strong className="block font-bold">
                      {config.nagad_online_live_configured
                        ? "Nagad PGW ক্রেডেনশিয়াল সক্রিয় রয়েছে"
                        : "ডিফল্ট: বন্ধ (Nagad Online API কনফিগার নেই)"}
                    </strong>
                    <p>
                      বাস্তব Nagad Merchant-এর জন্য নিচের Merchant Payment Settings থেকে{" "}
                      <strong>নগদ মার্চেন্ট (Make Payment)</strong> নম্বর ব্যবহার করুন। প্রোডাকশনে অনলাইন API ক্রেডেনশিয়াল ছাড়া এই ট্যাব চালু রাখা যাবে না।
                    </p>
                  </div>
                </div>
              </div>

              <div
                onClick={() => config.nagad_enabled && setDefaultGateway("nagad")}
                className={`pt-3 border-t border-slate-100 flex items-center justify-between text-xs ${
                  config.nagad_enabled ? "cursor-pointer" : "cursor-not-allowed opacity-50"
                }`}
              >
                <span className="text-slate-500 font-medium">ডিফল্ট গেটওয়ে:</span>
                <input
                  type="radio"
                  name="default_method"
                  checked={config.default_method === "nagad"}
                  onChange={() => setDefaultGateway("nagad")}
                  disabled={!config.nagad_enabled}
                  className="accent-orange-500 cursor-pointer w-4 h-4"
                />
              </div>
            </div>

            {/* Gateway 3: Manual Send Money */}
            <div
              className={`p-5 rounded-2xl border transition-all duration-200 flex flex-col justify-between shadow-2xs ${
                config.manual_enabled
                  ? "bg-white border-blue-300 ring-2 ring-blue-500/10"
                  : "bg-slate-50 border-slate-200 opacity-60"
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
                      SEND
                    </div>
                    <div>
                      <h3 className="font-black text-sm text-slate-900">পার্সোনাল ও মার্চেন্ট পেমেন্ট</h3>
                      <span className="text-[10px] text-slate-500">Send Money & Make Payment (TrxID যাচাইকৃত)</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleGateway("manual")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      config.manual_enabled
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {config.manual_enabled ? "চালু (ON)" : "বন্ধ (OFF)"}
                  </button>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed mb-3">
                  গ্রাহক আপনার পৃথক পার্সোনাল বা মার্চেন্ট বিকাশ ও নগদ নম্বরে পেমেন্ট করে TrxID সাবমিট করলে অ্যাডমিন ভেরিফাই করবে।
                </p>

                <div className="grid grid-cols-2 gap-1.5 mb-4">
                  {(
                    [
                      { k: "manual_bkash_enabled", label: "Personal bKash", color: "pink" },
                      { k: "merchant_bkash_enabled", label: "bKash Merchant", color: "pink" },
                      { k: "manual_nagad_enabled", label: "Personal Nagad", color: "orange" },
                      { k: "merchant_nagad_enabled", label: "Nagad Merchant", color: "orange" },
                    ] as const
                  ).map((item) => {
                    const isOn = Boolean(manualAccountsData?.settings?.[item.k] ?? config[item.k]);
                    return (
                      <button
                        key={item.k}
                        type="button"
                        disabled={manualBusy === item.k}
                        onClick={() => handleToggleSubMethod(item.k)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition text-left truncate ${
                          isOn
                            ? item.color === "pink"
                              ? "bg-pink-50 text-pink-800 border-pink-300"
                              : "bg-orange-50 text-orange-800 border-orange-300"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                        }`}
                      >
                        {item.label}: {isOn ? "ON" : "OFF"}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                onClick={() => config.manual_enabled && setDefaultGateway("manual")}
                className={`pt-3 border-t border-slate-100 flex items-center justify-between text-xs ${
                  config.manual_enabled ? "cursor-pointer" : "cursor-not-allowed opacity-50"
                }`}
              >
                <span className="text-slate-500 font-medium">ডিফল্ট গেটওয়ে:</span>
                <input
                  type="radio"
                  name="default_method"
                  checked={config.default_method === "manual"}
                  onChange={() => setDefaultGateway("manual")}
                  disabled={!config.manual_enabled}
                  className="accent-blue-600 cursor-pointer w-4 h-4"
                />
              </div>
            </div>
          </div>

          {/* Dedicated Manual & Merchant Payment Settings (4 Strictly Isolated Historical Channels) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h2 className="font-black text-sm sm:text-base text-slate-900 flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#0b836c]" />
                  <span>Manual & Merchant Payment Settings (bKash & Nagad)</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  পার্সোনাল (Send Money) ও মার্চেন্ট (Make Payment) নম্বর সম্পূর্ণ পৃথকভাবে সংরক্ষিত ও হিসাবকৃত হয়। নম্বর পরিবর্তন করলে পূর্বের সব রেকর্ড নিরাপদে সংরক্ষিত থাকে।
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadManualAccounts()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${accountsLoading ? "animate-spin" : ""}`} />
                  <span>রিফ্রেশ</span>
                </button>
                <Link
                  href="/dashboard/finance/receiving-numbers"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0b836c] hover:bg-[#075E59] text-white text-xs font-bold transition shadow-xs"
                >
                  <span>নম্বরভিত্তিক কালেকশন রিপোর্ট</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Locked Official Customer Support Helpline Banner */}
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-black text-[#075E59] flex items-center gap-1.5">
                  <PhoneCall className="w-4 h-4 shrink-0" />
                  <span>অফিসিয়াল কাস্টমার সাপোর্ট নম্বর: {OFFICIAL_SUPPORT_CONTACT} (স্থায়ী ও লকড)</span>
                </div>
                <p className="text-[11px] text-emerald-900/80">
                  এই নম্বরটি কেবল ছাত্রছাত্রীদের পেমেন্ট সহায়তার জন্য ব্যবহৃত হয়। পার্সোনাল বা মার্চেন্ট কোনো রিসিভিং নম্বর হিসেবে এটি সেট করা যাবে না।
                </p>
              </div>
              <a
                href={OFFICIAL_SUPPORT_TEL}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#07866F] text-white font-mono font-black text-xs shrink-0"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>{OFFICIAL_SUPPORT_CONTACT}</span>
              </a>
            </div>

            {/* Reusable Section Renderer for Personal (Send Money) vs Merchant (Make Payment) */}
            {(() => {
              const allPanels = [
                {
                  slotKey: "manual_bkash" as ManualProviderChoice,
                  group: "personal" as const,
                  method: "BKASH" as const,
                  accountType: "personal" as const,
                  toggleKey: "manual_bkash_enabled" as const,
                  title: "বিকাশ পার্সোনাল (Personal bKash)",
                  subtitle: "Send Money",
                  accentBg: "bg-pink-50/40 border-pink-200",
                  badgeCls: "bg-[#E2136E] text-white",
                  textAccent: "text-[#E2136E]",
                  activeAcc: manualAccountsData?.active_personal_bkash ?? manualAccountsData?.active_bkash,
                  isEnabled: Boolean(manualAccountsData?.settings?.manual_bkash_enabled ?? config.manual_bkash_enabled),
                },
                {
                  slotKey: "manual_nagad" as ManualProviderChoice,
                  group: "personal" as const,
                  method: "NAGAD" as const,
                  accountType: "personal" as const,
                  toggleKey: "manual_nagad_enabled" as const,
                  title: "নগদ পার্সোনাল (Personal Nagad)",
                  subtitle: "Send Money",
                  accentBg: "bg-orange-50/40 border-orange-200",
                  badgeCls: "bg-[#ED1C24] text-white",
                  textAccent: "text-[#ED1C24]",
                  activeAcc: manualAccountsData?.active_personal_nagad ?? manualAccountsData?.active_nagad,
                  isEnabled: Boolean(manualAccountsData?.settings?.manual_nagad_enabled ?? config.manual_nagad_enabled),
                },
                {
                  slotKey: "merchant_bkash" as ManualProviderChoice,
                  group: "merchant" as const,
                  method: "BKASH" as const,
                  accountType: "merchant" as const,
                  toggleKey: "merchant_bkash_enabled" as const,
                  title: "বিকাশ মার্চেন্ট (bKash Merchant)",
                  subtitle: "Make Payment",
                  accentBg: "bg-fuchsia-50/40 border-fuchsia-200",
                  badgeCls: "bg-fuchsia-700 text-white",
                  textAccent: "text-fuchsia-700",
                  activeAcc: manualAccountsData?.active_merchant_bkash,
                  isEnabled: Boolean(manualAccountsData?.settings?.merchant_bkash_enabled ?? config.merchant_bkash_enabled),
                },
                {
                  slotKey: "merchant_nagad" as ManualProviderChoice,
                  group: "merchant" as const,
                  method: "NAGAD" as const,
                  accountType: "merchant" as const,
                  toggleKey: "merchant_nagad_enabled" as const,
                  title: "নগদ মার্চেন্ট (Nagad Merchant)",
                  subtitle: "Make Payment",
                  accentBg: "bg-amber-50/40 border-amber-200",
                  badgeCls: "bg-amber-700 text-white",
                  textAccent: "text-amber-700",
                  activeAcc: manualAccountsData?.active_merchant_nagad,
                  isEnabled: Boolean(manualAccountsData?.settings?.merchant_nagad_enabled ?? config.merchant_nagad_enabled),
                },
              ];

              const renderChannelPanel = (panel: (typeof allPanels)[number]) => {
                const draft = channelDrafts[panel.slotKey];
                const methodAccounts = (manualAccountsData?.accounts || []).filter(
                  (a: any) =>
                    a.method === panel.method &&
                    (a.account_type || "personal") === panel.accountType
                );

                return (
                  <div key={panel.slotKey} className={`p-4 rounded-2xl border space-y-4 ${panel.accentBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${panel.badgeCls}`}>
                          {panel.accountType === "merchant" ? "MERCHANT" : "PERSONAL"}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-black text-slate-900 truncate">{panel.title}</h3>
                          <span className="text-[10px] font-semibold text-slate-500">{panel.subtitle}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={manualBusy === panel.toggleKey}
                        onClick={() => handleToggleSubMethod(panel.toggleKey)}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition shrink-0 ${
                          panel.isEnabled
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                            : "bg-slate-200 text-slate-600 border-slate-300"
                        }`}
                      >
                        {panel.isEnabled ? "চালু (ON)" : "বন্ধ (OFF)"}
                      </button>
                    </div>

                    <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-500">বর্তমান সক্রিয় রিসিভিং নম্বর:</span>
                        {panel.activeAcc ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Active ({ACCOUNT_TYPE_META[(panel.activeAcc.account_type as ManualAccountType) || panel.accountType].bn})</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                            কোনো সক্রিয় নম্বর নেই
                          </span>
                        )}
                      </div>
                      {panel.activeAcc ? (
                        <>
                          <div className={`text-xl font-mono font-black tracking-wide ${panel.textAccent}`}>
                            {panel.activeAcc.account_number}
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            {panel.activeAcc.label && <span>লেবেল: <strong>{panel.activeAcc.label}</strong></span>}
                            {panel.activeAcc.activated_at && (
                              <span>চালু: {new Date(panel.activeAcc.activated_at).toLocaleString("en-GB")}</span>
                            )}
                            {panel.activeAcc.updated_by_name && (
                              <span>আপডেট: {panel.activeAcc.updated_by_name}</span>
                            )}
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-slate-500 py-1">
                          নিচের ফর্ম দিয়ে {panel.title} নম্বর সেট করুন।
                        </p>
                      )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5">
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <PlusCircle className={`w-3.5 h-3.5 ${panel.textAccent}`} />
                        <span>
                          {panel.activeAcc ? "নতুন নম্বর সেট / পরিবর্তন করুন" : "নতুন নম্বর যোগ করুন"}
                        </span>
                      </div>
                      <input
                        type="tel"
                        data-testid={`input-number-${panel.slotKey}`}
                        value={draft.number}
                        onChange={(e) => updateChannelDraft(panel.slotKey, "number", e.target.value)}
                        placeholder="017XXXXXXXX"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={draft.label}
                          onChange={(e) => updateChannelDraft(panel.slotKey, "label", e.target.value)}
                          placeholder="নম্বরের পরিচিতি / লেবেল"
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-[11px] bg-white focus:outline-none"
                        />
                        <input
                          type="text"
                          value={draft.reason}
                          onChange={(e) => updateChannelDraft(panel.slotKey, "reason", e.target.value)}
                          placeholder="পরিবর্তনের কারণ (ঐচ্ছিক)"
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-[11px] bg-white focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        data-testid={`save-number-${panel.slotKey}`}
                        disabled={manualBusy === `save_${panel.slotKey}`}
                        onClick={() => requestActivateNumber(panel.slotKey, panel.method, panel.accountType)}
                        className={`w-full py-2 rounded-xl text-white font-bold text-xs shadow-xs cursor-pointer transition disabled:opacity-50 ${panel.badgeCls}`}
                      >
                        {manualBusy === `save_${panel.slotKey}`
                          ? "সংরক্ষণ হচ্ছে..."
                          : panel.activeAcc
                            ? `পূর্ববর্তী নম্বর সংরক্ষণ করে নতুন নম্বর সক্রিয় করুন`
                            : `${panel.title} সক্রিয় করুন`}
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-black text-slate-700 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-slate-500" />
                        <span>ঐতিহাসিক ও বর্তমান নম্বর ({methodAccounts.length}টি)</span>
                      </div>

                      {methodAccounts.length === 0 ? (
                        <div className="text-[11px] text-slate-400 bg-white/80 rounded-xl p-3 text-center border border-slate-200/70">
                          এখনও কোনো {panel.title} নম্বর রেকর্ড হয়নি।
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                          {methodAccounts.map((acc: any) => (
                            <div
                              key={acc.id}
                              className={`p-2.5 rounded-xl border text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                                acc.is_active
                                  ? "bg-emerald-50/70 border-emerald-300"
                                  : "bg-white border-slate-200"
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono font-black text-slate-900 text-xs">
                                    {acc.account_number}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                      acc.is_active
                                        ? "bg-emerald-600 text-white"
                                        : "bg-slate-200 text-slate-700"
                                    }`}
                                  >
                                    {acc.is_active ? "Active" : "Historical"}
                                  </span>
                                  {acc.label && <span className="text-slate-600 font-semibold">{acc.label}</span>}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  ব্যবহার পিরিয়ড: {acc.usage_periods_count || (acc.periods?.length || 1)}টি • চালু:{" "}
                                  {acc.activated_at ? new Date(acc.activated_at).toLocaleDateString("en-GB") : "-"}
                                  {acc.deactivated_at
                                    ? ` → বন্ধ: ${new Date(acc.deactivated_at).toLocaleDateString("en-GB")}`
                                    : ""}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <Link
                                  href={`/dashboard/finance/receiving-numbers?account_id=${acc.id}`}
                                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[10px]"
                                >
                                  হিসাব দেখুন
                                </Link>
                                {!acc.is_active && (
                                  <button
                                    type="button"
                                    disabled={manualBusy === `react_${acc.id}`}
                                    onClick={() => requestReactivateHistorical(acc)}
                                    className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[10px] cursor-pointer"
                                  >
                                    পুনরায় চালু
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              };

              return (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                      <h3 className="text-xs sm:text-sm font-black text-slate-800 uppercase tracking-wide">
                        Merchant Payment Settings (Make Payment — bKash Merchant & Nagad Merchant)
                      </h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                        Merchant Accounts
                      </span>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {allPanels.filter((p) => p.group === "merchant").map(renderChannelPanel)}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                      <h3 className="text-xs sm:text-sm font-black text-slate-800 uppercase tracking-wide">
                        Personal Payment Settings (Send Money — Personal bKash & Personal Nagad)
                      </h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-800">
                        Personal Accounts
                      </span>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {allPanels.filter((p) => p.group === "personal").map(renderChannelPanel)}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Audit Trail of Manual Receiving Number & QR Changes */}
            {manualAccountsData?.history_logs?.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <div className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#0b836c]" />
                  <span>সাম্প্রতিক রিসিভিং নম্বর ও QR পরিবর্তন অডিট লগ</span>
                </div>
                <div className="divide-y divide-slate-200/70 max-h-40 overflow-y-auto text-[11px]">
                  {manualAccountsData.history_logs.slice(0, 10).map((log: any) => (
                    <div key={log.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-800">{log.action}</span>
                        {log.payload?.method && (
                          <span className="ml-2 text-slate-600">
                            {log.payload.gateway_key || log.payload.method}:{" "}
                            <strong className="font-mono">
                              {log.payload.account_number || log.payload.receiving_account_number || log.payload.dimensions || ""}
                            </strong>
                            {log.payload.previous_active_number && (
                              <span className="text-slate-400"> (পূর্বের: {log.payload.previous_active_number})</span>
                            )}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500">
                        {log.actor_name} • {log.created_at ? new Date(log.created_at).toLocaleString("en-GB") : "-"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Dedicated Backend-Controlled QR Code Poster Management (All 4 Channels) */}
          <PaymentQrManagementSection
            activeQrs={manualAccountsData?.active_qrs}
            qrHistory={manualAccountsData?.qr_history || []}
            activeNumbersBySlot={{
              manual_bkash: manualAccountsData?.active_personal_bkash?.account_number || config.bkash_account_number || "",
              merchant_bkash: manualAccountsData?.active_merchant_bkash?.account_number || config.merchant_bkash_account_number || "",
              manual_nagad: manualAccountsData?.active_personal_nagad?.account_number || config.nagad_account_number || "",
              merchant_nagad: manualAccountsData?.active_merchant_nagad?.account_number || config.merchant_nagad_account_number || "",
            }}
            onRefresh={async () => {
              await Promise.all([loadManualAccounts(), loadData({ silent: true })]);
              notifyPlatformSettingsUpdated();
            }}
            showToast={showToast}
            setConfirmModal={setConfirmModal}
          />

          {/* Live Checkout Payment Preview (Desktop <-> Mobile 390px) */}
          {(() => {
            const activePreviewMethod = config[`${previewMethod}_enabled`]
              ? previewMethod
              : resolvePreferredMethod(config);
            const samplePayable = "240.00";
            const activeQrs = manualAccountsData?.active_qrs || {};
            const previewConfig: PaymentsGatewayConfig = {
              ...config,
              manual_bkash_qr_enabled: Boolean(
                activeQrs.manual_bkash
                  ? activeQrs.manual_bkash.is_active && activeQrs.manual_bkash.is_enabled && config.manual_bkash_enabled
                  : config.manual_bkash_qr_enabled
              ),
              manual_bkash_qr_url: activeQrs.manual_bkash?.public_url ?? config.manual_bkash_qr_url ?? null,
              merchant_bkash_qr_enabled: Boolean(
                activeQrs.merchant_bkash
                  ? activeQrs.merchant_bkash.is_active && activeQrs.merchant_bkash.is_enabled && config.merchant_bkash_enabled
                  : config.merchant_bkash_qr_enabled
              ),
              merchant_bkash_qr_url: activeQrs.merchant_bkash?.public_url ?? config.merchant_bkash_qr_url ?? null,
              manual_nagad_qr_enabled: Boolean(
                activeQrs.manual_nagad
                  ? activeQrs.manual_nagad.is_active && activeQrs.manual_nagad.is_enabled && config.manual_nagad_enabled
                  : config.manual_nagad_qr_enabled
              ),
              manual_nagad_qr_url: activeQrs.manual_nagad?.public_url ?? config.manual_nagad_qr_url ?? null,
              merchant_nagad_qr_enabled: Boolean(
                activeQrs.merchant_nagad
                  ? activeQrs.merchant_nagad.is_active && activeQrs.merchant_nagad.is_enabled && config.merchant_nagad_enabled
                  : config.merchant_nagad_qr_enabled
              ),
              merchant_nagad_qr_url: activeQrs.merchant_nagad?.public_url ?? config.merchant_nagad_qr_url ?? null,
            };

            return (
              <CmsViewportPreview
                title="চেকআউট পেমেন্ট লাইভ প্রিভিউ (Cart & Combo)"
                subtitle="গ্রাহকের কার্ট ও কম্বো চেকআউট পেজে মেথড এবং ম্যানুয়াল সেন্ড মানি নির্দেশনা যেমন দেখাবে"
                storefrontSurface="light"
              >
                <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <span className="text-xs font-black text-slate-800">পেমেন্ট মেথড নির্বাচন করুন</span>
                    <span className="text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                      প্রদেয়: {formatBDT(samplePayable)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {config.bkash_enabled && (
                      <button
                        type="button"
                        onClick={() => setPreviewMethod("bkash")}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          activePreviewMethod === "bkash"
                            ? "border-[#E2136E] bg-pink-50/70 ring-2 ring-[#E2136E]/20"
                            : "border-slate-200 bg-white hover:border-pink-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black text-slate-900">বিকাশ (bKash)</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-pink-100 text-[#E2136E]">
                            {bkashLiveEnabled ? "Live" : "Sandbox"}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          {config.default_method === "bkash" ? "★ ডিফল্ট মেথড" : "ইনস্ট্যান্ট অনলাইন"}
                        </span>
                      </button>
                    )}

                    {config.nagad_enabled && (
                      <button
                        type="button"
                        onClick={() => setPreviewMethod("nagad")}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          activePreviewMethod === "nagad"
                            ? "border-[#F7941D] bg-orange-50/70 ring-2 ring-orange-500/20"
                            : "border-slate-200 bg-white hover:border-orange-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black text-slate-900">নগদ (Nagad)</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            Simulated
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          {config.default_method === "nagad" ? "★ ডিফল্ট মেথড" : "ডাইরেক্ট চেকআউট"}
                        </span>
                      </button>
                    )}

                    {config.manual_enabled && (
                      <button
                        type="button"
                        onClick={() => setPreviewMethod("manual")}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          activePreviewMethod === "manual"
                            ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20"
                            : "border-slate-200 bg-white hover:border-blue-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black text-slate-900">পার্সোনাল ও মার্চেন্ট পেমেন্ট</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">
                            TrxID
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          {config.default_method === "manual" ? "★ ডিফল্ট মেথড" : "ম্যানুয়াল ভেরিফাই"}
                        </span>
                      </button>
                    )}
                  </div>

                  {activePreviewMethod === "manual" && (
                    <ManualPaymentSection
                      config={previewConfig}
                      manualProvider={previewManualProvider}
                      onChangeProvider={setPreviewManualProvider}
                      payableAmount={samplePayable}
                      senderPhone={previewSenderPhone}
                      onChangeSenderPhone={setPreviewSenderPhone}
                      transactionId={previewTrxId}
                      onChangeTransactionId={setPreviewTrxId}
                    />
                  )}
                </div>
              </CmsViewportPreview>
            );
          })()}

          <CmsHistoryPanel logs={historyLogs} onRestore={restoreSnapshot} />
        </>
      )}

      <CmsStickySaveBar
        isDirty={isDirty}
        saving={saving}
        onDiscard={handleDiscardAll}
        onSave={handleSave}
      />
    </div>
  );
}
