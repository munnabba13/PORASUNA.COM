"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShoppingBag,
  Trash2,
  Tag,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Smartphone,
  Sparkles,
  Check,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";
import { formatBDT } from "@/lib/utils";
import { useLanguage } from "@/lib/language-context";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import { usePlatformSettings } from "@/lib/platform-settings-context";
import { ManualPaymentSection, ManualPaymentSuccessCard } from "@/components/checkout/ManualPaymentSection";
import {
  DEFAULT_PAYMENTS_CONFIG,
  getAvailableManualProviders,
  getManualCheckoutTabLabel,
  ManualProviderChoice,
  normalizeBdMobileInput,
  normalizePaymentsConfig,
  normalizeTrxIdInput,
  PaymentsGatewayConfig,
  resolveEffectiveManualProvider,
  resolvePreferredManualProvider,
  resolvePreferredMethod,
} from "@/lib/payment-config";

interface CartItem {
  id: string;
  ebook_id: string;
  title: string;
  slug: string;
  cover_image_url?: string;
  author_name?: string;
  price: string;
  original_price?: string;
}

export default function CartPage() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const { settings } = usePlatformSettings();
  const [items, setItems] = useState<CartItem[]>([]);
  const [subtotal, setSubtotal] = useState("0.00");
  const [loading, setLoading] = useState(true);
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState("0.00");
  const [couponApplied, setCouponApplied] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const checkoutIdempRef = useRef<string>("");

  // Payment Method Selection State
  const [paymentMethod, setPaymentMethod] = useState<"bkash" | "nagad" | "manual">("bkash");
  const [manualProvider, setManualProvider] = useState<ManualProviderChoice>("manual_bkash");
  const [senderPhone, setSenderPhone] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualSuccess, setManualSuccess] = useState<any | null>(null);
  const [paymentGateways, setPaymentGateways] = useState<PaymentsGatewayConfig>(DEFAULT_PAYMENTS_CONFIG);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlCoupon = params.get("coupon");
    const savedCoupon = localStorage.getItem("pending_coupon_code");
    const activeCoupon = urlCoupon || savedCoupon;
    if (activeCoupon && !couponCode) {
      setCouponCode(activeCoupon.trim().toUpperCase());
      if (urlCoupon) {
        localStorage.setItem("pending_coupon_code", urlCoupon.trim().toUpperCase());
      }
    }

    const token = getAccessToken();
    if (!token) {
      router.push("/register?redirect=/cart");
      return;
    }
    if (savedCoupon) {
      localStorage.removeItem("pending_coupon_code");
    }
    fetchCart();
  }, [router]);

  useEffect(() => {
    if (settings?.payment_gateways_config) {
      const conf = normalizePaymentsConfig(settings.payment_gateways_config);
      setPaymentGateways(conf);
      setPaymentMethod(resolvePreferredMethod(conf));
      setManualProvider(resolvePreferredManualProvider(conf));
    }
  }, [settings]);

  const fetchCart = async () => {
    setLoading(true);
    try {
      const res: any = await apiClient.get("/cart");
      if (res.success && res.data) {
        setItems(res.data.items || []);
        setSubtotal(res.data.subtotal || "0.00");
      }
    } catch (err: any) {
      if (err?.status === 401) {
        router.push("/register?redirect=/cart");
        return;
      }
      console.error("Cart error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (ebookId: string) => {
    try {
      const res: any = await apiClient.delete(`/cart/items/${ebookId}`);
      if (res.success && res.data) {
        setItems(res.data.items || []);
        setSubtotal(res.data.subtotal || "0.00");
        setCouponApplied(null);
        setCouponDiscount("0.00");
      }
    } catch (err) {
      console.error("Remove error:", err);
    }
  };

  useEffect(() => {
    checkoutIdempRef.current = "";
  }, [items.length, subtotal, couponApplied, paymentMethod, manualProvider, senderPhone, transactionId]);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim() || applyingCoupon) return;
    setCouponError(null);
    setApplyingCoupon(true);
    try {
      const res: any = await apiClient.post("/coupons/apply", {
        code: couponCode.trim(),
        subtotal: parseFloat(subtotal),
        ebook_ids: items.map((i: any) => i.ebook_id || i.id).filter(Boolean),
      });
      if (res?.success && res.data) {
        setCouponApplied(res.data.coupon_code);
        setCouponDiscount(res.data.discount_applied);
      } else {
        setCouponError(res?.error?.message || "কুপন কোডটি সঠিক নয় বা মেয়াদোত্তীর্ণ।");
        setCouponApplied(null);
        setCouponDiscount("0.00");
      }
    } catch (err: any) {
      setCouponError(err.message || "কুপন কোডটি সঠিক নয় বা মেয়াদোত্তীর্ণ।");
      setCouponApplied(null);
      setCouponDiscount("0.00");
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleClearCoupon = () => {
    setCouponApplied(null);
    setCouponDiscount("0.00");
    setCouponCode("");
    setCouponError(null);
  };

  const finalPayable = Math.max(0, parseFloat(subtotal) - parseFloat(couponDiscount)).toFixed(2);

  const handleCheckout = async () => {
    if (checkoutLoading) return;
    setCheckoutLoading(true);
    setManualError(null);
    setCheckoutError(null);
    try {
      const token = getAccessToken();
      if (!token) {
        router.push("/register?redirect=/cart");
        return;
      }

      if (!checkoutIdempRef.current) {
        checkoutIdempRef.current =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `idemp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      }
      const idempotencyKey = checkoutIdempRef.current;

      if (paymentMethod === "manual") {
        const availableProviders = getAvailableManualProviders(paymentGateways);
        if (!paymentGateways.manual_enabled || availableProviders.length === 0) {
          setManualError("ম্যানুয়াল / মার্চেন্ট পেমেন্ট বর্তমানে সাময়িকভাবে বন্ধ রয়েছে।");
          return;
        }
        const chosenProvider = resolveEffectiveManualProvider(paymentGateways, manualProvider);

        const normalizedPhone = normalizeBdMobileInput(senderPhone);
        if (!normalizedPhone) {
          setManualError("অনুগ্রহ করে একটি সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।");
          return;
        }

        const normalizedTrx = normalizeTrxIdInput(transactionId);
        if (!normalizedTrx) {
          setManualError("অনুগ্রহ করে সঠিক Transaction ID (TrxID — কমপক্ষে ৬ অক্ষর/সংখ্যা) লিখুন।");
          return;
        }

        const checkoutPath = chosenProvider.startsWith("merchant_") ? "/checkout/merchant" : "/checkout/manual";
        const res: any = await apiClient.post(
          checkoutPath,
          {
            payment_method: chosenProvider,
            sender_phone: normalizedPhone,
            transaction_id: normalizedTrx,
            coupon_code: couponApplied || undefined,
            utm_source: chosenProvider.startsWith("merchant_")
              ? "web_cart_merchant_payment"
              : "web_cart_manual_payment",
          },
          { idempotencyKey }
        );

        if (res?.success && res.data) {
          checkoutIdempRef.current = "";
          if (res.data.auto_verified) {
            setManualSuccess(res.data);
            setItems([]);
            if (typeof window !== "undefined") {
              window.dispatchEvent(new Event("cartchange"));
              window.dispatchEvent(new Event("librarychange"));
            }
            return;
          }
          if (res.data.is_free || res.data.order_status === "COMPLETED") {
            setItems([]);
            if (typeof window !== "undefined") {
              window.dispatchEvent(new Event("cartchange"));
              window.dispatchEvent(new Event("librarychange"));
            }
            router.push(`/pay/callback?paymentID=${res.data.payment_id || "free"}&status=success`);
            return;
          }
          setManualSuccess(res.data);
          setItems([]);
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("librarychange"));
          }
        } else {
          setManualError(res?.error?.message || "ম্যানুয়াল পেমেন্ট সাবমিট করা যায়নি। পুনরায় চেষ্টা করুন।");
        }
        return;
      }

      if (paymentMethod === "nagad") {
        const res: any = await apiClient.post(
          "/checkout/nagad/create-payment",
          {
            coupon_code: couponApplied || undefined,
            utm_source: "web_cart_nagad",
          },
          { idempotencyKey }
        );

        if (res?.success && res.data) {
          checkoutIdempRef.current = "";
          if (res.data.is_free || res.data.order_status === "COMPLETED") {
            if (typeof window !== "undefined") {
              window.dispatchEvent(new Event("cartchange"));
              window.dispatchEvent(new Event("librarychange"));
            }
            router.push(`/pay/callback?paymentID=${res.data.payment_id || "free"}&status=success`);
            return;
          }
          if (res.data.nagad_redirect_url) {
            window.location.href = res.data.nagad_redirect_url;
            return;
          }
        }
        setCheckoutError(res?.error?.message || "নগদ চেকআউট শুরু করা যায়নি। পুনরায় চেষ্টা করুন।");
        return;
      }

      // Default: bKash
      const res: any = await apiClient.post(
        "/checkout/create-order",
        {
          coupon_code: couponApplied || undefined,
          utm_source: "web_cart_page",
        },
        { idempotencyKey }
      );

      if (res?.success && res.data) {
        checkoutIdempRef.current = "";
        if (res.data.bkash_redirect_url) {
          window.location.href = res.data.bkash_redirect_url;
        } else if (res.data.is_free || res.data.order_status === "COMPLETED") {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("cartchange"));
            window.dispatchEvent(new Event("librarychange"));
          }
          router.push(`/pay/callback?paymentID=${res.data.payment_id || "free"}&status=success`);
        }
      } else {
        setCheckoutError(res?.error?.message || "চেকআউট শুরু করা যায়নি। পুনরায় চেষ্টা করুন।");
      }
    } catch (err: any) {
      if (paymentMethod === "manual") {
        setManualError(err.message || "ম্যানুয়াল পেমেন্ট সাবমিট করা যায়নি। পুনরায় চেষ্টা করুন।");
      } else {
        setCheckoutError(err.message || "চেকআউট শুরু করা যায়নি। পুনরায় চেষ্টা করুন।");
      }
    } finally {
      setCheckoutLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 overflow-x-clip">
      {/* Page Title Bar (Aligned with Navbar max-w-7xl container) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 sm:mb-6 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200 text-[#075E59] dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-[#12141F] dark:text-white tracking-tight">
              {t("cart_title")}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t("cart_subtitle")}</p>
          </div>
        </div>

        <Link
          href="/ebooks"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-xs font-bold text-[#075E59] dark:text-emerald-300 transition shadow-2xs shrink-0"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>{language === "en" ? "Browse More E-Books" : "আরও বই দেখুন"}</span>
        </Link>
      </div>

      {loading ? (
        <div className="py-20 text-center text-sm text-slate-400">{t("cart_processing")}</div>
      ) : manualSuccess ? (
        <ManualPaymentSuccessCard submission={manualSuccess} catalogHref="/ebooks" />
      ) : items.length === 0 ? (
        <div className="p-10 sm:p-14 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900">
          <BookOpen className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700 dark:text-slate-300">{t("cart_empty_title")}</h3>
          <p className="text-xs text-slate-500 mt-1 mb-5">{t("cart_empty_desc")}</p>
          <Button asChild className="bg-[#075E59] hover:bg-[#054844] text-white font-semibold">
            <Link href="/ebooks">{t("view_all_books")}</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">
          {/* LEFT COLUMN: Selected Products, Coupon / Discount, and Order Details */}
          <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-24 min-w-0">
            {/* Selected Products Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
                <span>
                  {language === "en"
                    ? `Selected E-Books (${items.length})`
                    : `নির্বাচিত ই-বুক (${items.length}টি)`}
                </span>
                <span>{t("cart_item_price")}</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => (
                  <div
                    key={item.ebook_id}
                    className="p-3.5 sm:p-4 flex items-start gap-3.5 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition"
                  >
                    <div className="h-20 w-14 sm:h-24 sm:w-16 rounded-lg bg-slate-100 dark:bg-slate-800 flex-shrink-0 overflow-hidden border border-slate-200/80 shadow-2xs">
                      <SafeCoverImage
                        src={item.cover_image_url}
                        alt={item.title}
                        className="h-full w-full object-cover"
                        fallback={
                          <div className="h-full w-full flex items-center justify-center text-[10px] text-emerald-800 bg-emerald-50 font-bold p-1 text-center">
                            {language === "en" ? "Book" : "বই"}
                          </div>
                        }
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <h4 className="font-bold text-sm text-[#12141F] dark:text-white leading-snug line-clamp-2">
                        {item.title}
                      </h4>
                      {item.author_name && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.author_name}
                        </p>
                      )}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => handleRemove(item.ebook_id)}
                          className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:text-rose-700 font-semibold cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t("cart_item_remove")}</span>
                        </button>
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <div className="font-black text-sm text-[#12141F] dark:text-white">
                        {formatBDT(item.price)}
                      </div>
                      {item.original_price &&
                        parseFloat(item.original_price) > parseFloat(item.price) && (
                          <div className="text-[11px] text-slate-400 line-through">
                            {formatBDT(item.original_price)}
                          </div>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Coupon / Promo Discount Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-3">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Tag className="h-3.5 w-3.5 text-[#075E59]" />
                <span>{t("cart_discount")}</span>
              </label>

              <div className="flex flex-col min-[360px]:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <Tag className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder={
                      language === "en"
                        ? "Coupon code (e.g. PORASUNA20)"
                        : "কুপন কোড (যেমন: PORASUNA20)"
                    }
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    className="pl-9 text-xs h-10 uppercase bg-slate-50/60 dark:bg-slate-950"
                  />
                </div>
                <Button
                  type="button"
                  onClick={handleApplyCoupon}
                  disabled={applyingCoupon || !couponCode.trim()}
                  variant="outline"
                  className="text-xs h-10 px-4 font-bold border-slate-300 hover:border-[#075E59] hover:text-[#075E59] shrink-0 cursor-pointer"
                >
                  {applyingCoupon ? "যাচাই হচ্ছে..." : t("cart_coupon_apply")}
                </Button>
              </div>

              {couponApplied && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      কুপন <strong>{couponApplied}</strong> প্রযোজ্য (-{formatBDT(couponDiscount)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCoupon}
                    className="p-1 rounded-md hover:bg-emerald-100 text-emerald-800 cursor-pointer shrink-0"
                    aria-label="Remove coupon"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {couponError && (
                <div className="flex items-start gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{couponError}</span>
                </div>
              )}
            </div>

            {/* Order Details & Digital Delivery Guarantees (Desktop) */}
            <div className="hidden lg:block rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="font-bold text-slate-900 dark:text-white text-xs pb-1 border-b border-slate-100 dark:border-slate-800">
                {language === "en" ? "Order Details & Benefits" : "অর্ডার বিবরণ ও সুবিধাসমূহ"}
              </div>
              <div className="flex items-start gap-2">
                <Sparkles className="h-4 w-4 text-[#075E59] shrink-0 mt-0.5" />
                <span>
                  {language === "en"
                    ? `${items.length} digital e-book(s) unlocked directly in My Library after payment verification`
                    : `পেমেন্ট যাচাই হওয়ামাত্র ${items.length}টি ডিজিটাল ই-বুক আপনার 'আমার লাইব্রেরি'-তে আনলক হবে`}
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Smartphone className="h-4 w-4 text-[#075E59] shrink-0 mt-0.5" />
                <span>
                  {language === "en"
                    ? "Smart 2-Device Sync across mobile, tablet & desktop reader"
                    : "মোবাইল, ট্যাব ও কম্পিউটার — ২টি ডিভাইসে এক অ্যাকাউন্টে স্মার্ট রিডিং সুবিধা"}
                </span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-[#075E59] shrink-0 mt-0.5" />
                <span>
                  {language === "en"
                    ? "Official digital invoice & payment receipt issued per order"
                    : "প্রতিটি অর্ডারের জন্য অফিসিয়াল পেমেন্ট রশিদ ও ইনভয়েস সংরক্ষিত থাকে"}
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Order Summary, Payment Selection, QR/Merchant Details, Inputs & Submit */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm space-y-4">
              {/* Compact Order Summary Header */}
              <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3 sm:p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-slate-700">
                  <h2 className="font-black text-sm sm:text-base text-[#12141F] dark:text-white">
                    {t("cart_order_summary")}
                  </h2>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#075E59] dark:bg-emerald-950 dark:text-emerald-300">
                    {items.length} {language === "en" ? "Item(s)" : "টি বই"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-xs">
                  <div className="flex items-center gap-4 flex-wrap">
                    <div className="text-slate-600 dark:text-slate-400">
                      <span>{t("cart_subtotal")}: </span>
                      <strong className="font-bold text-slate-900 dark:text-white">
                        {formatBDT(subtotal)}
                      </strong>
                    </div>
                    {parseFloat(couponDiscount) > 0 && (
                      <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        <span>{t("cart_discount")}: </span>
                        <strong>-{formatBDT(couponDiscount)}</strong>
                      </div>
                    )}
                  </div>

                  <div className="flex items-baseline gap-2 ml-auto">
                    <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                      {t("cart_total")}:
                    </span>
                    <span className="text-xl sm:text-2xl font-black text-[#E11D48]">
                      {formatBDT(finalPayable)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-2.5">
                <label className="text-xs sm:text-sm font-bold text-[#12141F] dark:text-slate-100 block">
                  {t("cart_select_payment")}
                </label>

                {(() => {
                  const activeMethods = [
                    paymentGateways.bkash_enabled !== false ? "bkash" : null,
                    paymentGateways.nagad_enabled === true ? "nagad" : null,
                    paymentGateways.manual_enabled === true ? "manual" : null,
                  ].filter(Boolean);
                  const manualTabMeta = getManualCheckoutTabLabel(paymentGateways);

                  if (activeMethods.length === 0) {
                    return (
                      <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs text-center font-medium">
                        বর্তমানে সব অনলাইন পেমেন্ট গেটওয়ে রক্ষণাবেক্ষণের অধীনে আছে। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।
                      </div>
                    );
                  }

                  const gridColsClass =
                    activeMethods.length === 1
                      ? "grid-cols-1"
                      : activeMethods.length === 2
                      ? "grid-cols-1 sm:grid-cols-2"
                      : "grid-cols-1 sm:grid-cols-3";

                  return (
                    <div className={`grid ${gridColsClass} gap-2.5`}>
                      {/* bKash Tab */}
                      {paymentGateways.bkash_enabled !== false && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod("bkash");
                            setManualError(null);
                          }}
                          className={`p-3 rounded-xl border text-left transition flex items-center justify-between gap-2 cursor-pointer min-h-[54px] ${
                            paymentMethod === "bkash"
                              ? "border-[#E2136E] bg-pink-50/75 dark:bg-pink-950/25 text-[#E2136E] font-bold shadow-xs ring-2 ring-[#E2136E]/20"
                              : "border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-700 dark:text-slate-300 font-medium bg-white dark:bg-slate-900"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black tracking-wide">bKash</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              অনলাইন গেটওয়ে
                            </div>
                          </div>
                          {paymentMethod === "bkash" && (
                            <span className="h-5 w-5 rounded-full bg-[#E2136E] text-white flex items-center justify-center shrink-0">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      )}

                      {/* Nagad Tab (Only shown if explicitly enabled on backend) */}
                      {paymentGateways.nagad_enabled === true && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod("nagad");
                            setManualError(null);
                          }}
                          className={`p-3 rounded-xl border text-left transition flex items-center justify-between gap-2 cursor-pointer min-h-[54px] ${
                            paymentMethod === "nagad"
                              ? "border-[#ED1C24] bg-red-50/75 dark:bg-red-950/25 text-[#ED1C24] font-bold shadow-xs ring-2 ring-[#ED1C24]/20"
                              : "border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-700 dark:text-slate-300 font-medium bg-white dark:bg-slate-900"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black tracking-wide">নগদ (Nagad)</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">অনলাইন</div>
                          </div>
                          {paymentMethod === "nagad" && (
                            <span className="h-5 w-5 rounded-full bg-[#ED1C24] text-white flex items-center justify-center shrink-0">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      )}

                      {/* Personal & Merchant bKash/Nagad Tab */}
                      {paymentGateways.manual_enabled === true && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod("manual");
                            setManualError(null);
                          }}
                          className={`p-3 rounded-xl border text-left transition flex items-center justify-between gap-2 cursor-pointer min-h-[54px] ${
                            paymentMethod === "manual"
                              ? "border-[#075E59] bg-emerald-50/75 dark:bg-emerald-950/25 text-[#075E59] dark:text-emerald-300 font-bold shadow-xs ring-2 ring-[#075E59]/20"
                              : "border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-700 dark:text-slate-300 font-medium bg-white dark:bg-slate-900"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black tracking-wide">
                              {manualTabMeta.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {manualTabMeta.subtitle}
                            </div>
                          </div>
                          {paymentMethod === "manual" && (
                            <span className="h-5 w-5 rounded-full bg-[#075E59] text-white flex items-center justify-center shrink-0">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })()}

                {/* Manual / Merchant Send Money & Make Payment Workspace */}
                {paymentMethod === "manual" ? (
                  <ManualPaymentSection
                    config={paymentGateways}
                    manualProvider={manualProvider}
                    onChangeProvider={(prov) => {
                      setManualProvider(prov);
                      setManualError(null);
                    }}
                    payableAmount={finalPayable}
                    senderPhone={senderPhone}
                    onChangeSenderPhone={(val) => {
                      setSenderPhone(val);
                      if (manualError) setManualError(null);
                    }}
                    transactionId={transactionId}
                    onChangeTransactionId={(val) => {
                      setTransactionId(val);
                      if (manualError) setManualError(null);
                    }}
                    errorMsg={manualError}
                  />
                ) : (
                  <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                    <ShieldCheck className="h-4 w-4 text-[#075E59] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">
                      {paymentMethod === "nagad"
                        ? "নিচের বাটনে ক্লিক করলে নিরাপদ Nagad পেমেন্ট গেটওয়েতে রিডাইরেক্ট করা হবে। পেমেন্ট সম্পন্ন হওয়ামাত্র আপনার বইগুলো লাইব্রেরিতে আনলক হয়ে যাবে।"
                        : "নিচের বাটনে ক্লিক করলে নিরাপদ bKash টোকেনাইজড পেমেন্ট গেটওয়ে খুলবে। পেমেন্ট সম্পন্ন হওয়ামাত্র আপনার বইগুলো লাইব্রেরিতে আনলক হয়ে যাবে।"}
                    </span>
                  </div>
                )}
              </div>

              {/* Action Button */}
              <div className="space-y-2.5 pt-1">
                {checkoutError && (
                  <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{checkoutError}</span>
                  </div>
                )}
                {paymentGateways.bkash_enabled === false &&
                paymentGateways.nagad_enabled === false &&
                paymentGateways.manual_enabled === false ? (
                  <Button
                    disabled={true}
                    className="w-full min-h-[48px] bg-slate-300 text-slate-500 font-bold py-3 text-sm flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    পেমেন্ট গেটওয়ে সাময়িকভাবে বন্ধ আছে
                  </Button>
                ) : paymentMethod === "manual" ? (
                  <Button
                    onClick={handleCheckout}
                    disabled={checkoutLoading || !paymentGateways.manual_enabled}
                    className="w-full min-h-[48px] bg-[#075E59] hover:bg-[#054844] text-white font-bold py-3 text-sm sm:text-base flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
                  >
                    {checkoutLoading
                      ? language === "en"
                        ? "Verifying..."
                        : "পেমেন্ট তথ্য যাচাই হচ্ছে..."
                      : language === "en"
                      ? "Submit Manual Payment"
                      : "ম্যানুয়াল পেমেন্ট সাবমিট করুন"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : paymentMethod === "nagad" ? (
                  <Button
                    onClick={handleCheckout}
                    disabled={checkoutLoading}
                    className="w-full min-h-[48px] bg-[#ED1C24] hover:bg-[#D0171E] text-white font-bold py-3 text-sm sm:text-base flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
                  >
                    {checkoutLoading
                      ? language === "en"
                        ? "Preparing Nagad..."
                        : "নগদ পেমেন্ট প্রস্তুত হচ্ছে..."
                      : language === "en"
                      ? "Pay with Nagad"
                      : "Nagad দিয়ে পে করুন"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    onClick={handleCheckout}
                    disabled={checkoutLoading}
                    className="w-full min-h-[48px] bg-[#E2136E] hover:bg-[#C1105D] text-white font-bold py-3 text-sm sm:text-base flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
                  >
                    {checkoutLoading
                      ? language === "en"
                        ? "Preparing bKash..."
                        : "পেমেন্ট প্রস্তুত হচ্ছে..."
                      : language === "en"
                      ? "Pay with bKash"
                      : "bKash দিয়ে পে করুন"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                )}

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 pt-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {language === "en"
                      ? "100% Secure & Server-Verified Payment Gateway"
                      : paymentMethod === "manual"
                      ? "অ্যাডমিন ভেরিফাইড ১০০% সুরক্ষিত ম্যানুয়াল পেমেন্ট"
                      : paymentMethod === "nagad"
                      ? "সার্ভার-ভেরিফাইড ১০০% সুরক্ষিত Nagad গেটওয়ে"
                      : "সার্ভার-ভেরিফাইড ১০০% সুরক্ষিত bKash গেটওয়ে"}
                  </span>
                </div>

                <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                  {language === "en"
                    ? "For a clean, watermark-free reading experience, use a desktop browser or the Android app."
                    : "ওয়াটারমার্ক-মুক্ত ক্লিন অভিজ্ঞতার জন্য ডেস্কটপ ব্রাউজার অথবা Android অ্যাপ ব্যবহার করুন।"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
