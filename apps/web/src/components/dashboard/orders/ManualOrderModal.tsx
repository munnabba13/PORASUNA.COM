"use client";

import React, { useEffect, useState } from "react";
import { X, Plus, ShoppingBag, Check, BookOpen, Layers, Search } from "lucide-react";
import { apiClient } from "@/lib/api-client";

interface ManualOrderModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (msg: string) => void;
}

export default function ManualOrderModal({ open, onClose, onCreated }: ManualOrderModalProps) {
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [users, setUsers] = useState<any[]>([]);
  const [ebooks, setEbooks] = useState<any[]>([]);
  const [combos, setCombos] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState("");

  const [mode, setMode] = useState<"ebooks" | "combo">("ebooks");
  const [userId, setUserId] = useState("");
  const [userIdentifier, setUserIdentifier] = useState("");
  const [selectedEbookIds, setSelectedEbookIds] = useState<string[]>([]);
  const [comboId, setComboId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [customDiscount, setCustomDiscount] = useState("");
  const [gateway, setGateway] = useState("manual_admin");
  const [transactionId, setTransactionId] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [utmSource, setUtmSource] = useState("admin_manual");
  const [autoApprove, setAutoApprove] = useState(true);

  useEffect(() => {
    if (!open) return;
    setLoadingOptions(true);
    apiClient
      .get(`/admin/orders/options${userSearch ? `?user_search=${encodeURIComponent(userSearch)}` : ""}`)
      .then((res: any) => {
        if (res?.success && res.data) {
          setUsers(res.data.users || []);
          setEbooks(res.data.ebooks || []);
          setCombos(res.data.combos || []);
          setCoupons(res.data.coupons || []);
          if (!userId && res.data.users?.length > 0) {
            setUserId(res.data.users[0].id);
          }
          if (!comboId && res.data.combos?.length > 0) {
            setComboId(res.data.combos[0].id);
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoadingOptions(false));
  }, [open, userSearch]);

  if (!open) return null;

  const toggleEbook = (id: string) => {
    setSelectedEbookIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const resetForm = () => {
    setMode("ebooks");
    setSelectedEbookIds([]);
    setCouponCode("");
    setCustomDiscount("");
    setGateway("manual_admin");
    setTransactionId("");
    setSenderPhone("");
    setUtmSource("admin_manual");
    setAutoApprove(true);
    setUserIdentifier("");
    setUserSearch("");
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const selectedCoupon = couponCode
    ? coupons.find((c) => String(c.code || "").toUpperCase() === couponCode.toUpperCase())
    : null;

  const estimatedSubtotal =
    mode === "combo"
      ? Number(combos.find((c) => c.id === comboId)?.combo_price || 0)
      : ebooks
          .filter((b) => selectedEbookIds.includes(b.id))
          .reduce((s, b) => s + Number(b.price || 0), 0);

  let estimatedCouponDiscount = 0;
  if (!customDiscount && selectedCoupon && estimatedSubtotal > 0) {
    if (String(selectedCoupon.discount_type || "").toUpperCase() === "PERCENTAGE") {
      const rawD = (estimatedSubtotal * Number(selectedCoupon.discount_value || 0)) / 100;
      const cap = selectedCoupon.max_discount_cap ? Number(selectedCoupon.max_discount_cap) : Infinity;
      estimatedCouponDiscount = Math.min(rawD, cap, estimatedSubtotal);
    } else {
      estimatedCouponDiscount = Math.min(Number(selectedCoupon.discount_value || 0), estimatedSubtotal);
    }
  }
  const effectiveDiscount = customDiscount ? Math.max(0, Number(customDiscount || 0)) : estimatedCouponDiscount;
  const estimatedPayable = Math.max(0, estimatedSubtotal - effectiveDiscount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId && !userIdentifier.trim()) {
      alert("গ্রাহক নির্বাচন করুন অথবা ইমেইল/ফোন লিখুন।");
      return;
    }
    if (mode === "ebooks" && selectedEbookIds.length === 0) {
      alert("অন্তত একটি ই-বুক নির্বাচন করুন।");
      return;
    }
    if (mode === "combo" && !comboId) {
      alert("একটি কম্বো নির্বাচন করুন।");
      return;
    }

    setSubmitting(true);
    try {
      const res: any = await apiClient.post("/admin/orders", {
        user_id: userIdentifier.trim() ? undefined : userId,
        user_identifier: userIdentifier.trim() || undefined,
        ebook_ids: mode === "ebooks" ? selectedEbookIds : undefined,
        combo_id: mode === "combo" ? comboId : undefined,
        coupon_code: couponCode || undefined,
        custom_discount_amount: customDiscount ? parseFloat(customDiscount) : undefined,
        gateway,
        transaction_id: transactionId.trim() || undefined,
        sender_phone: senderPhone.trim() || undefined,
        utm_source: utmSource.trim() || "admin_manual",
        auto_approve: autoApprove,
      });
      if (res?.success) {
        onCreated(res.data?.message || "ম্যানুয়াল অর্ডার তৈরি হয়েছে!");
        resetForm();
        onClose();
      } else {
        alert(res?.error?.message || "অর্ডার তৈরি ব্যর্থ হয়েছে।");
      }
    } catch (err: any) {
      alert(err?.message || "অর্ডার তৈরিতে ত্রুটি হয়েছে।");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200">
        <div className="sticky top-0 bg-white z-10 flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0b836c] flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                নতুন ম্যানুয়াল অর্ডার তৈরি করুন
              </h3>
              <p className="text-[11px] text-slate-500">
                WhatsApp/ফোন বা ডাইরেক্ট পেমেন্ট অর্ডার যোগ করে বই সক্রিয় করুন
              </p>
            </div>
          </div>
          <button type="button" onClick={handleClose} className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {/* Customer Selection */}
          <div className="space-y-2">
            <label className="block font-bold text-slate-700">গ্রাহক / শিক্ষার্থী নির্বাচন *</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="নাম, ইমেইল বা ফোন দিয়ে গ্রাহক ফিল্টার করুন..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <select
              value={userId}
              onChange={(e) => {
                setUserId(e.target.value);
                setUserIdentifier("");
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="">-- তালিকা থেকে বাছাই করুন --</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email || u.phone || "No contact"})
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="অথবা সরাসরি ইমেইল / ফোন নম্বর লিখুন (তালিকায় না থাকলে)"
              value={userIdentifier}
              onChange={(e) => setUserIdentifier(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
          </div>

          {/* Product Mode Toggle */}
          <div>
            <label className="block font-bold text-slate-700 mb-1.5">আইটেমের ধরন</label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setMode("ebooks")}
                className={`py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  mode === "ebooks" ? "bg-white text-[#0b836c] shadow-xs" : "text-slate-600"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>ই-বুক সমূহ</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("combo")}
                className={`py-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  mode === "combo" ? "bg-white text-[#0b836c] shadow-xs" : "text-slate-600"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>কম্বো ও বান্ডেল</span>
              </button>
            </div>
          </div>

          {mode === "ebooks" ? (
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">
                ই-বুক নির্বাচন করুন ({selectedEbookIds.length}টি নির্বাচিত) *
              </label>
              <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {loadingOptions && ebooks.length === 0 ? (
                  <div className="p-4 text-center text-slate-400">লোড হচ্ছে...</div>
                ) : (
                  ebooks.map((b) => {
                    const checked = selectedEbookIds.includes(b.id);
                    return (
                      <label
                        key={b.id}
                        className={`flex items-center justify-between px-3 py-2.5 cursor-pointer hover:bg-slate-50 ${
                          checked ? "bg-emerald-50/60" : ""
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEbook(b.id)}
                            className="w-4 h-4 rounded text-[#0b836c]"
                          />
                          <span className="font-semibold text-slate-800 truncate">{b.title}</span>
                        </div>
                        <span className="font-mono font-bold text-slate-700 shrink-0 ml-2">৳{b.price}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">কম্বো বান্ডেল বাছাই করুন *</label>
              <select
                value={comboId}
                onChange={(e) => setComboId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
              >
                <option value="">-- কম্বো নির্বাচন করুন --</option>
                {combos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.books_count}টি বই) — ৳{c.combo_price}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Gateway & Payment Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">পেমেন্ট মেথড</label>
              <select
                value={gateway}
                onChange={(e) => setGateway(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
              >
                <option value="manual_admin">ম্যানুয়াল অ্যাডমিন (Admin Grant)</option>
                <option value="manual_bkash">পার্সোনাল বিকাশ (Send Money)</option>
                <option value="merchant_bkash">বিকাশ মার্চেন্ট (Make Payment)</option>
                <option value="manual_nagad">পার্সোনাল নগদ (Send Money)</option>
                <option value="merchant_nagad">নগদ মার্চেন্ট (Make Payment)</option>
                <option value="promo_free">ফ্রি প্রমোশনাল (Promo Free)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">ট্রানজ্যাকশন আইডি (ঐচ্ছিক)</label>
              <input
                type="text"
                placeholder="যেমন: BK9A2X..."
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">প্রেরক মোবাইল (ঐচ্ছিক)</label>
              <input
                type="text"
                placeholder="017XXXXXXXX"
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">কুপন কোড (ঐচ্ছিক)</label>
              <select
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono"
              >
                <option value="">-- কুপন নেই --</option>
                {coupons.map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.code} ({c.discount_type === "PERCENTAGE" ? `${c.discount_value}%` : `৳${c.discount_value}`})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">কাস্টম ছাড় ৳ (ঐচ্ছিক)</label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={customDiscount}
                onChange={(e) => setCustomDiscount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">সোর্স / মাধ্যম (UTM)</label>
              <input
                type="text"
                value={utmSource}
                onChange={(e) => setUtmSource(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          {/* Summary & Auto Approve */}
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-600 block">আনুমানিক প্রদেয় (ছাড় বাদে)</span>
              <span className="text-base font-black font-mono text-[#0b836c]">
                ৳{estimatedPayable.toFixed(2)}
              </span>
              {effectiveDiscount > 0 && (
                <span className="text-[10px] text-emerald-700 block font-mono">
                  মূল ৳{estimatedSubtotal.toFixed(2)} - ছাড় ৳{effectiveDiscount.toFixed(2)}
                </span>
              )}
            </div>
            <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
              <input
                type="checkbox"
                checked={autoApprove}
                onChange={(e) => setAutoApprove(e.target.checked)}
                className="w-4 h-4 rounded text-[#0b836c]"
              />
              <span>সাথে সাথে অনুমোদন ও বই আনলক</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[#0b836c] hover:bg-[#096b58] text-white font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? "তৈরি হচ্ছে..." : "অর্ডার সংরক্ষণ করুন"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
