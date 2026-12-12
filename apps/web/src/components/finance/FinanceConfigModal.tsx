"use client";

import React, { useEffect, useState } from "react";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { FinanceConfig } from "@/hooks/useFinanceSummary";

const GATEWAY_LABELS: Record<string, string> = {
  bkash: "bKash (অটোমেটিক গেটওয়ে)",
  nagad: "নগদ (অটোমেটিক গেটওয়ে)",
  manual_bkash: "পার্সোনাল বিকাশ (Send Money)",
  merchant_bkash: "বিকাশ মার্চেন্ট (Make Payment)",
  manual_nagad: "পার্সোনাল নগদ (Send Money)",
  merchant_nagad: "নগদ মার্চেন্ট (Make Payment)",
  manual_admin: "অ্যাডমিন সরাসরি এন্ট্রি",
  promo_free: "১০০% কুপন / প্রমো ফ্রি",
};

interface FinanceConfigModalProps {
  open: boolean;
  config: FinanceConfig;
  saving: boolean;
  onClose: () => void;
  onSave: (nextConfig: Partial<FinanceConfig>) => Promise<boolean>;
}

export function FinanceConfigModal({
  open,
  config,
  saving,
  onClose,
  onSave,
}: FinanceConfigModalProps) {
  const [feeRates, setFeeRates] = useState<Record<string, number>>(config.gateway_fee_rates);
  const [defaultRoyalty, setDefaultRoyalty] = useState<number>(config.default_author_royalty_rate);
  const [vatRate, setVatRate] = useState<number>(config.vat_rate);
  const [vatMode, setVatMode] = useState<"inclusive" | "exclusive">(config.vat_mode);

  useEffect(() => {
    if (!open) return;
    setFeeRates({ ...config.gateway_fee_rates });
    setDefaultRoyalty(config.default_author_royalty_rate);
    setVatRate(config.vat_rate);
    setVatMode(config.vat_mode);
  }, [open, config]);

  if (!open) return null;

  const gatewayKeys = Object.keys({ ...GATEWAY_LABELS, ...feeRates });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSave({
      gateway_fee_rates: feeRates,
      default_author_royalty_rate: defaultRoyalty,
      vat_rate: vatRate,
      vat_mode: vatMode,
    });
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-sm text-slate-900">
                গেটওয়ে ফি, ভ্যাট ও লেখক রয়্যালটি কনফিগারেশন
              </h3>
              <p className="text-[11px] text-slate-500">
                সকল রিপোর্ট ও নিট মুনাফা ক্যালকুলেশনে তাৎক্ষণিকভাবে কার্যকর হবে
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="space-y-2.5">
            <div className="font-bold text-slate-800">১. গেটওয়ে-ভিত্তিক চার্জ / ফি রেট (%)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {gatewayKeys.map((gwKey) => (
                <div
                  key={gwKey}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 text-[11px]">
                      {GATEWAY_LABELS[gwKey] || gwKey.toUpperCase()}
                    </span>
                    {gwKey === "bkash" && (
                      <div className="flex items-center gap-1">
                        {[1.5, 1.85].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setFeeRates((prev) => ({ ...prev, bkash: preset }))}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              feeRates[gwKey] === preset
                                ? "bg-emerald-600 text-white"
                                : "bg-white border border-slate-200 text-slate-600"
                            }`}
                          >
                            {preset}%
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={25}
                      step="0.01"
                      value={feeRates[gwKey] ?? 0}
                      onChange={(e) =>
                        setFeeRates((prev) => ({
                          ...prev,
                          [gwKey]: Math.max(0, Math.min(25, parseFloat(e.target.value) || 0)),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900"
                    />
                    <span className="font-bold text-slate-500">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 block">ডিফল্ট লেখক রয়্যালটি (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={defaultRoyalty}
                onChange={(e) =>
                  setDefaultRoyalty(Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)))
                }
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 block">ট্যাক্স / ভ্যাট হার (%)</span>
              <input
                type="number"
                min={0}
                max={50}
                step="0.25"
                value={vatRate}
                onChange={(e) =>
                  setVatRate(Math.max(0, Math.min(50, parseFloat(e.target.value) || 0)))
                }
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 block">ভ্যাট হিসাব পদ্ধতি</span>
              <select
                value={vatMode}
                onChange={(e) => setVatMode(e.target.value as "inclusive" | "exclusive")}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800"
              >
                <option value="inclusive">অন্তর্ভুক্ত (Inclusive)</option>
                <option value="exclusive">অতিরিক্ত (Exclusive)</option>
              </select>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ ও পুনঃগণনা করুন"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
