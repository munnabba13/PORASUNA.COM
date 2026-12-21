"use client";

import React, { useState, useEffect, useRef, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Layers,
  Sparkles,
  BookOpen,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  TrendingDown,
  ShoppingBag,
  Zap,
  ChevronRight,
  ArrowLeft,
  Share2,
  Clock,
  FileText,
  AlertCircle,
  HelpCircle,
  Tag,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";
import { formatBDT } from "@/lib/utils";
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
  PaymentMethodChoice,
  PaymentsGatewayConfig,
  resolveEffectiveManualProvider,
  resolvePreferredManualProvider,
  resolvePreferredMethod,
} from "@/lib/payment-config";

interface IncludedBook {
  id: string;
  title: string;
  slug: string;
  author_name: string;
  category_name: string;
  regular_price: string;
  sale_price: string;
  cover_image_url: string;
  total_pages: number;
}

interface ComboOfferDetail {
  id: string;
  title: string;
  slug: string;
  tagline: string;
  description: string;
  cover_image_url: string;
  regular_price: string;
  combo_price: string;
  savings_amount: string;
  discount_percentage: number;
  badge_text: string;
  is_active: boolean;
  books_count: number;
  books: IncludedBook[];
  created_at: string;
}

export default function SingleComboDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const slug = resolvedParams.slug;
  const { settings } = usePlatformSettings();

  const [combo, setCombo] = useState<ComboOfferDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [ordering, setOrdering] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  const [paymentGateways, setPaymentGateways] = useState<PaymentsGatewayConfig>(DEFAULT_PAYMENTS_CONFIG);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodChoice>("bkash");
  const [manualProvider, setManualProvider] = useState<ManualProviderChoice>("manual_bkash");
  const [senderPhone, setSenderPhone] = useState<string>("");
  const [transactionId, setTransactionId] = useState<string>("");
  const [manualSuccess, setManualSuccess] = useState<any | null>(null);

  const [couponCode, setCouponCode] = useState<string>("");
  const [couponDiscount, setCouponDiscount] = useState<string>("0.00");
  const [couponApplied, setCouponApplied] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState<boolean>(false);
  const comboIdempRef = useRef<string>("");

  useEffect(() => {
    comboIdempRef.current = "";
  }, [combo?.id, couponApplied, paymentMethod, manualProvider, senderPhone, transactionId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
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
    if (savedCoupon) {
      localStorage.removeItem("pending_coupon_code");
    }
    localStorage.removeItem("pending_combo_id");
  }, []);

  useEffect(() => {
    if (settings?.payment_gateways_config) {
      const conf = normalizePaymentsConfig(settings.payment_gateways_config);
      setPaymentGateways(conf);
      setPaymentMethod(resolvePreferredMethod(conf));
      setManualProvider(resolvePreferredManualProvider(conf));
    }
  }, [settings]);

  useEffect(() => {
    async function fetchComboDetail() {
      setLoading(true);
      try {
        const res: any = await apiClient.get(`/combos/${slug}`, { cache: "no-store" });
        if (res?.success && res.data) {
          setCombo(res.data);
        }
      } catch (err: any) {
        console.error("Failed to load combo detail:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchComboDetail();
  }, [slug]);

  const handleApplyCoupon = async () => {
    if (!combo || !couponCode.trim() || applyingCoupon) return;
    setCouponError(null);

    const token = getAccessToken();
    if (!token) {
      if (typeof window !== "undefined") {
        localStorage.setItem("pending_coupon_code", couponCode.trim().toUpperCase());
        localStorage.setItem("pending_combo_id", combo.id);
      }
      router.push(`/register?redirect=${encodeURIComponent(`/combos/${combo.slug}`)}`);
      return;
    }

    setApplyingCoupon(true);
    try {
      const res: any = await apiClient.post("/coupons/apply", {
        code: couponCode.trim(),
        subtotal: parseFloat(combo.combo_price),
        combo_id: combo.id,
        ebook_ids: (combo.books || []).map((b) => b.id).filter(Boolean),
      });
      if (res?.success && res.data) {
        setCouponApplied(res.data.coupon_code);
        setCouponDiscount(res.data.discount_applied || "0.00");
      }
    } catch (err: any) {
      setCouponError(err?.message || "কুপন কোডটি সঠিক নয় বা মেয়াদোত্তীর্ণ।");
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

  // Handle Combo Checkout honoring active gateways (bKash, Nagad, Manual)
  const handleOrderCombo = async () => {
    if (!combo || ordering) return;
    setErrorMessage("");

    const token = getAccessToken();
    if (!token) {
      if (typeof window !== "undefined") {
        localStorage.setItem("pending_combo_id", combo.id);
      }
      router.push(`/register?redirect=${encodeURIComponent(`/combos/${combo.slug}`)}`);
      return;
    }

    if (!comboIdempRef.current) {
      comboIdempRef.current =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `idemp_combo_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    }
    const idempotencyKey = comboIdempRef.current;

    if (
      paymentGateways.bkash_enabled === false &&
      paymentGateways.nagad_enabled !== true &&
      paymentGateways.manual_enabled !== true
    ) {
      setErrorMessage("বর্তমানে সব পেমেন্ট গেটওয়ে সাময়িকভাবে বন্ধ আছে।");
      return;
    }

    if (paymentMethod === "manual") {
      const availableProviders = getAvailableManualProviders(paymentGateways);
      if (!paymentGateways.manual_enabled || availableProviders.length === 0) {
        setErrorMessage("ম্যানুয়াল / মার্চেন্ট পেমেন্ট বর্তমানে সাময়িকভাবে বন্ধ রয়েছে।");
        return;
      }
      const chosenProvider = resolveEffectiveManualProvider(paymentGateways, manualProvider);

      const normalizedPhone = normalizeBdMobileInput(senderPhone);
      if (!normalizedPhone) {
        setErrorMessage("অনুগ্রহ করে একটি সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।");
        return;
      }

      const normalizedTrx = normalizeTrxIdInput(transactionId);
      if (!normalizedTrx) {
        setErrorMessage("অনুগ্রহ করে সঠিক Transaction ID (TrxID — কমপক্ষে ৬ অক্ষর/সংখ্যা) লিখুন।");
        return;
      }

      setOrdering(true);
      try {
        const checkoutPath = chosenProvider.startsWith("merchant_") ? "/checkout/merchant" : "/checkout/manual";
        const res: any = await apiClient.post(
          checkoutPath,
          {
            combo_id: combo.id,
            payment_method: chosenProvider,
            sender_phone: normalizedPhone,
            transaction_id: normalizedTrx,
            coupon_code: couponApplied || undefined,
            utm_source: chosenProvider.startsWith("merchant_")
              ? "web_combo_merchant"
              : "web_combo_manual",
          },
          { idempotencyKey }
        );
        if (res?.success && res.data) {
          comboIdempRef.current = "";
          if (res.data.is_free || res.data.order_status === "COMPLETED") {
            router.push(`/library?order=${res.data.order_number}`);
            return;
          }
          setManualSuccess(res.data);
        } else {
          setErrorMessage(res?.error?.message || "কম্বো ম্যানুয়াল পেমেন্ট সাবমিট ব্যর্থ হয়েছে।");
        }
      } catch (err: any) {
        if (err?.status === 401) {
          if (typeof window !== "undefined") {
            localStorage.setItem("pending_combo_id", combo.id);
          }
          router.push(`/register?redirect=${encodeURIComponent(`/combos/${combo.slug}`)}`);
          return;
        }
        setErrorMessage(err?.message || "কম্বো ম্যানুয়াল পেমেন্ট সাবমিট ব্যর্থ হয়েছে।");
      } finally {
        setOrdering(false);
      }
      return;
    }

    if (paymentMethod === "nagad") {
      setOrdering(true);
      try {
        const res: any = await apiClient.post(
          "/checkout/nagad/create-payment",
          {
            combo_id: combo.id,
            coupon_code: couponApplied || undefined,
            utm_source: "web_combo_nagad",
          },
          { idempotencyKey }
        );
        if (res?.success && res.data) {
          comboIdempRef.current = "";
          if (res.data.is_free || res.data.order_status === "COMPLETED") {
            router.push(`/library?order=${res.data.order_number}`);
            return;
          }
          if (res.data.nagad_redirect_url) {
            window.location.href = res.data.nagad_redirect_url;
            return;
          }
        }
        setErrorMessage(res?.error?.message || "নগদ কম্বো পেমেন্ট শুরু করা যায়নি।");
      } catch (err: any) {
        if (err?.status === 401) {
          if (typeof window !== "undefined") {
            localStorage.setItem("pending_combo_id", combo.id);
          }
          router.push(`/register?redirect=${encodeURIComponent(`/combos/${combo.slug}`)}`);
          return;
        }
        setErrorMessage(err?.message || "নগদ কম্বো পেমেন্ট শুরু করা যায়নি।");
      } finally {
        setOrdering(false);
      }
      return;
    }

    setOrdering(true);
    try {
      const res: any = await apiClient.post(
        "/checkout/combo",
        {
          combo_id: combo.id,
          coupon_code: couponApplied || undefined,
        },
        { idempotencyKey }
      );

      if (res?.success && res.data) {
        comboIdempRef.current = "";
        if (res.data.is_free || res.data.order_status === "COMPLETED") {
          router.push(`/library?order=${res.data.order_number}`);
          return;
        }
        if (res.data.bkash_redirect_url) {
          window.location.href = res.data.bkash_redirect_url;
          return;
        }
        router.push("/orders");
      } else {
        setErrorMessage(res?.error?.message || "কম্বো অর্ডার প্রক্রিয়া করতে সমস্যা হয়েছে।");
      }
    } catch (err: any) {
      if (err?.status === 401) {
        if (typeof window !== "undefined") {
          localStorage.setItem("pending_combo_id", combo.id);
        }
        router.push(`/register?redirect=${encodeURIComponent(`/combos/${combo.slug}`)}`);
        return;
      }
      setErrorMessage(err?.message || "কম্বো অর্ডার প্রক্রিয়া করতে সমস্যা হয়েছে।");
    } finally {
      setOrdering(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-xs font-bold text-slate-500 mt-3">কম্বো বিবরণ লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!combo) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 text-center">
        <Layers className="w-14 h-14 text-slate-300 mb-3" />
        <h1 className="text-xl font-bold text-slate-800">কম্বো অফারটি পাওয়া যায়নি</h1>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">
          এই অফারটির মেয়াদ শেষ হয়ে থাকতে পারে অথবা ইউআরএলটি সঠিক নয়।
        </p>
        <Link
          href="/combos"
          className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition"
        >
          সব কম্বো অফার দেখুন
        </Link>
      </div>
    );
  }

  const baseComboPrice = parseFloat(combo.combo_price) || 0;
  const appliedCouponDiscountFloat = parseFloat(couponDiscount) || 0;
  const finalComboPayable = Math.max(0, baseComboPrice - appliedCouponDiscountFloat).toFixed(2);

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-20 overflow-x-clip">
      {/* Top Breadcrumb Header (Aligned with Navbar) */}
      <div className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-12 sm:h-14 flex items-center justify-between text-xs gap-2">
          <div className="flex items-center gap-2 text-slate-500 truncate">
            <Link href="/" className="hover:text-slate-800 transition">
              হোম
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
            <Link href="/combos" className="hover:text-slate-800 transition">
              কম্বো অফারসমূহ
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="font-bold text-emerald-700 truncate">{combo.title}</span>
          </div>

          <Link
            href="/combos"
            className="flex items-center gap-1 text-slate-500 hover:text-slate-800 font-semibold shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>অন্যান্য কম্বো</span>
          </Link>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 space-y-8">
        {errorMessage && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 shadow-xs">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Hero Section Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Visual Covers Stack */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-gradient-to-br from-slate-900 via-[#032e26] to-[#011d18] rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-emerald-900/60 relative overflow-hidden">
              <div className="flex items-center justify-between mb-4">
                <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-400 text-slate-950 shadow-xs">
                  {combo.badge_text}
                </span>
                {combo.discount_percentage > 0 && (
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-purple-500/30 border border-purple-400/40 text-purple-200">
                    {combo.discount_percentage}% ছাড়
                  </span>
                )}
              </div>

              {/* Combo Package Banner (or Overlapping Book Covers fallback) */}
              {combo.cover_image_url ? (
                <div className="rounded-2xl overflow-hidden shadow-2xl border border-white/15 bg-slate-950 aspect-[4/3] my-2">
                  <SafeCoverImage
                    src={combo.cover_image_url}
                    alt={combo.title}
                    className="w-full h-full object-cover"
                    fallback={
                      <div className="flex items-center justify-center py-6 relative min-h-[220px]">
                        {combo.books.slice(0, 3).map((b, idx) => (
                          <div
                            key={b.id || idx}
                            className={`rounded-2xl overflow-hidden shadow-2xl border-2 border-white/20 ${
                              idx === 0
                                ? "z-30 w-32 h-44 -rotate-6"
                                : idx === 1
                                ? "z-20 w-32 h-44 rotate-6 -ml-12"
                                : "z-10 w-32 h-44 rotate-12 -ml-12"
                            }`}
                          >
                            <SafeCoverImage
                              src={b.cover_image_url}
                              alt={b.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    }
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center py-6 relative min-h-[220px]">
                  {combo.books.slice(0, 3).map((b, idx) => (
                    <div
                      key={b.id || idx}
                      className={`rounded-2xl overflow-hidden shadow-2xl border-2 border-white/20 transition-transform duration-300 ${
                        idx === 0
                          ? "z-30 w-32 h-44 -rotate-6 hover:rotate-0"
                          : idx === 1
                          ? "z-20 w-32 h-44 rotate-6 -ml-12 hover:rotate-0"
                          : "z-10 w-32 h-44 rotate-12 -ml-12 hover:rotate-0"
                      }`}
                    >
                      <SafeCoverImage
                        src={b.cover_image_url}
                        alt={b.title}
                        className="w-full h-full object-cover"
                        fallback={
                          <div className="w-full h-full bg-emerald-800 flex items-center justify-center text-xs font-bold text-center p-2">
                            {b.title}
                          </div>
                        }
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="text-center pt-2">
                <span className="text-xs font-bold text-emerald-300">
                  {combo.books_count}টি পূর্ণাঙ্গ ই-বুক বান্ডেল একসাথে
                </span>
              </div>
            </div>

            {/* Platform Guarantees */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>এক অর্ডারে সব বই আনলক ও আজীবন লাইব্রেরি অ্যাক্সেস</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>বিকাশ ও নগদ দিয়ে তাৎক্ষণিক নিরাপদ পেমেন্ট সুবিধা</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>স্মার্ট রিডার দিয়ে মোবাইল, ট্যাব ও পিসিতে পড়ার নিশ্চয়তা</span>
              </div>
            </div>

            {/* Included Original Books Quick Links */}
            {combo.books && combo.books.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-[#0b836c]" />
                    <span>অন্তর্ভুক্ত মূল বইসমূহ ({combo.books.length}টি)</span>
                  </h3>
                  <span className="text-[10px] font-semibold text-slate-400">
                    বিস্তারিত দেখতে ক্লিক করুন
                  </span>
                </div>

                <div className="space-y-2">
                  {combo.books.map((b, idx) => (
                    <Link
                      key={b.id || idx}
                      href={`/ebooks/${b.slug}`}
                      className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-emerald-50/50 hover:border-emerald-300 transition group"
                    >
                      <SafeCoverImage
                        src={b.cover_image_url}
                        alt={b.title}
                        className="w-11 h-14 object-cover rounded-lg border border-slate-200 shrink-0 shadow-2xs"
                        fallback={
                          <div className="w-11 h-14 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                            <BookOpen className="w-4 h-4" />
                          </div>
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 group-hover:text-[#0b836c] transition line-clamp-2 leading-snug">
                          {b.title}
                        </p>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                          <span>{formatBDT(b.sale_price || b.regular_price)}</span>
                          {b.total_pages > 0 && (
                            <>
                              <span>•</span>
                              <span>{b.total_pages} পৃষ্ঠা</span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-[#0b836c] flex items-center gap-1 shrink-0 group-hover:translate-x-0.5 transition-transform">
                        <span className="hidden sm:inline">দেখুন</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Title, Pricing & 1-Click Order */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800">
                  ডিজিটাল কম্বো প্যাকেজ
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-snug">
                {combo.title}
              </h1>

              {combo.tagline && (
                <p className="text-sm font-medium text-slate-600">
                  {combo.tagline}
                </p>
              )}
            </div>

            {/* Prominent Pricing Card */}
            <div className="bg-gradient-to-br from-emerald-50 via-teal-50/40 to-white rounded-3xl border border-emerald-300/80 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-3xl sm:text-4xl font-black text-emerald-700 tracking-tight">
                  {formatBDT(finalComboPayable)}
                </span>
                {appliedCouponDiscountFloat > 0 ? (
                  <span className="text-base text-slate-400 line-through">
                    {formatBDT(combo.combo_price)}
                  </span>
                ) : (
                  parseFloat(combo.regular_price) > parseFloat(combo.combo_price) && (
                    <span className="text-base text-slate-400 line-through">
                      {formatBDT(combo.regular_price)}
                    </span>
                  )
                )}
                {combo.discount_percentage > 0 && (
                  <span className="px-3 py-1 rounded-xl text-xs font-black bg-purple-600 text-white shadow-xs">
                    {combo.discount_percentage}% সাশ্রয়
                  </span>
                )}
              </div>

              {(parseFloat(combo.savings_amount) > 0 || appliedCouponDiscountFloat > 0) && (
                <div className="p-3 rounded-2xl bg-white border border-emerald-200 flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">এই কম্বোতে আপনার মোট সাশ্রয়:</span>
                  <span className="text-sm font-black text-emerald-700">
                    {formatBDT((parseFloat(combo.savings_amount) || 0) + appliedCouponDiscountFloat)}
                  </span>
                </div>
              )}

              {/* Coupon Discount Box */}
              {!manualSuccess && (
                <div
                  data-testid="combo-coupon-box"
                  className="p-3.5 rounded-2xl bg-white border border-emerald-200/90 space-y-2.5 shadow-2xs"
                >
                  <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-800">
                    <span className="flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-[#075E59]" />
                      <span>কুপন ছাড় (অতিরিক্ত ডিসকাউন্ট)</span>
                    </span>
                    {appliedCouponDiscountFloat > 0 && (
                      <span className="text-[11px] font-black text-emerald-700">
                        -{formatBDT(couponDiscount)}
                      </span>
                    )}
                  </label>

                  <div className="flex flex-col min-[360px]:flex-row gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Tag className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <Input
                        placeholder="কুপন কোড (যেমন: PORASUNA20)"
                        value={couponCode}
                        onChange={(e) => {
                          setCouponCode(e.target.value);
                          if (couponError) setCouponError(null);
                        }}
                        className="pl-9 text-xs h-10 uppercase bg-slate-50/70"
                      />
                    </div>
                    <Button
                      type="button"
                      onClick={handleApplyCoupon}
                      disabled={applyingCoupon || !couponCode.trim()}
                      variant="outline"
                      className="text-xs h-10 px-4 font-bold border-slate-300 hover:border-[#075E59] hover:text-[#075E59] shrink-0 cursor-pointer"
                    >
                      {applyingCoupon ? "যাচাই হচ্ছে..." : "প্রয়োগ করুন"}
                    </Button>
                  </div>

                  {couponApplied && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span className="truncate">
                          কুপন <strong>{couponApplied}</strong> সফলভাবে প্রযোজ্য (-{formatBDT(couponDiscount)})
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
                    <div className="flex items-start gap-1.5 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                      <span>{couponError}</span>
                    </div>
                  )}
                </div>
              )}

              {manualSuccess ? (
                <ManualPaymentSuccessCard submission={manualSuccess} catalogHref="/combos" />
              ) : (
                <>
                  {/* Gateway Selector synced with payment_gateways_config */}
                  {(() => {
                    const activeGateways = [
                      paymentGateways.bkash_enabled !== false ? "bkash" : null,
                      paymentGateways.nagad_enabled === true ? "nagad" : null,
                      paymentGateways.manual_enabled === true ? "manual" : null,
                    ].filter(Boolean);
                    const manualTabMeta = getManualCheckoutTabLabel(paymentGateways);

                    if (activeGateways.length === 0) {
                      return (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs text-center font-semibold">
                          বর্তমানে সব পেমেন্ট গেটওয়ে সাময়িকভাবে বন্ধ আছে। অনুগ্রহ করে পরে চেষ্টা করুন।
                        </div>
                      );
                    }

                    const cols =
                      activeGateways.length === 1
                        ? "grid-cols-1"
                        : activeGateways.length === 2
                        ? "grid-cols-1 sm:grid-cols-2"
                        : "grid-cols-1 sm:grid-cols-3";

                    return (
                      <div className="space-y-3">
                        <div className={`grid ${cols} gap-2.5`}>
                          {paymentGateways.bkash_enabled !== false && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentMethod("bkash");
                                setErrorMessage("");
                              }}
                              className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer min-h-[44px] ${
                                paymentMethod === "bkash"
                                  ? "border-[#E2136E] bg-pink-50 text-[#E2136E] ring-2 ring-[#E2136E]/20"
                                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                              }`}
                            >
                              bKash অনলাইন
                            </button>
                          )}
                          {paymentGateways.nagad_enabled === true && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentMethod("nagad");
                                setErrorMessage("");
                              }}
                              className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer min-h-[44px] ${
                                paymentMethod === "nagad"
                                  ? "border-[#ED1C24] bg-red-50 text-[#ED1C24] ring-2 ring-[#ED1C24]/20"
                                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                              }`}
                            >
                              নগদ অনলাইন
                            </button>
                          )}
                          {paymentGateways.manual_enabled === true && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentMethod("manual");
                                setErrorMessage("");
                              }}
                              className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer min-h-[44px] ${
                                paymentMethod === "manual"
                                  ? "border-[#075E59] bg-emerald-50 text-[#075E59] ring-2 ring-[#075E59]/20"
                                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                              }`}
                            >
                              {manualTabMeta.title} ({manualTabMeta.subtitle})
                            </button>
                          )}
                        </div>

                        {paymentMethod === "manual" && (
                          <ManualPaymentSection
                            config={paymentGateways}
                            manualProvider={manualProvider}
                            onChangeProvider={(prov) => {
                              setManualProvider(prov);
                              setErrorMessage("");
                            }}
                            payableAmount={finalComboPayable}
                            senderPhone={senderPhone}
                            onChangeSenderPhone={(val) => {
                              setSenderPhone(val);
                              if (errorMessage) setErrorMessage("");
                            }}
                            transactionId={transactionId}
                            onChangeTransactionId={(val) => {
                              setTransactionId(val);
                              if (errorMessage) setErrorMessage("");
                            }}
                            errorMsg={paymentMethod === "manual" ? errorMessage : null}
                          />
                        )}

                        <button
                          onClick={handleOrderCombo}
                          disabled={ordering || (paymentMethod === "manual" && !paymentGateways.manual_enabled)}
                          className={`w-full py-4 rounded-2xl text-white text-base font-black shadow-lg transition-all transform hover:-translate-y-0.5 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2.5 ${
                            paymentMethod === "bkash"
                              ? "bg-[#E2136E] hover:bg-[#C1105D]"
                              : paymentMethod === "nagad"
                              ? "bg-[#ED1C24] hover:bg-[#D0171E]"
                              : "bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 hover:from-emerald-700 hover:to-teal-700"
                          }`}
                        >
                          {ordering ? (
                            <>
                              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                              <span>অর্ডার তৈরি হচ্ছে...</span>
                            </>
                          ) : (
                            <>
                              <Zap className="w-5 h-5 text-amber-300 fill-amber-300" />
                              <span>
                                {paymentMethod === "manual"
                                  ? `ম্যানুয়াল কম্বো পেমেন্ট সাবমিট (${formatBDT(finalComboPayable)})`
                                  : paymentMethod === "nagad"
                                  ? `নগদ দিয়ে কম্বো কিনুন (${formatBDT(finalComboPayable)})`
                                  : `সিঙ্গেল অর্ডারে কম্বো কিনুন (${formatBDT(finalComboPayable)})`}
                              </span>
                              <ArrowRight className="w-5 h-5" />
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })()}
                </>
              )}

              <p className="text-[11px] text-center text-slate-500">
                পেমেন্ট সম্পন্ন হওয়ার সাথে সাথেই অন্তর্ভুক্ত সব বই আপনার লাইব্রেরিতে চলে আসবে
              </p>
              <p className="text-[11px] text-center text-slate-500">
                ওয়াটারমার্ক-মুক্ত ক্লিন অভিজ্ঞতার জন্য ডেস্কটপ ব্রাউজার অথবা Android অ্যাপ ব্যবহার করুন।
              </p>
            </div>

            {/* Description */}
            {combo.description && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-2">
                <h3 className="font-bold text-sm text-slate-900">কম্বোর বিস্তারিত তথ্য</h3>
                <div className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                  {combo.description.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
                    part.startsWith("**") && part.endsWith("**") ? (
                      <strong key={i} className="font-bold text-slate-900">
                        {part.slice(2, -2)}
                      </strong>
                    ) : (
                      <React.Fragment key={i}>{part}</React.Fragment>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Detailed Included Books Breakdown */}
        <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-600" />
                <span>কম্বোতে যে বইগুলো পাচ্ছেন ({combo.books_count}টি ই-বুক)</span>
              </h2>
              <p className="text-xs text-slate-500">
                একসাথে কিনলে বইগুলোর নিয়মিত মূল্যের উপর বিশেষ প্যাকেজ ছাড় প্রযোজ্য হচ্ছে
              </p>
            </div>

            <span className="text-xs font-bold text-slate-500">
              বইগুলোর একক মূল্যের যোগফল: {formatBDT(combo.regular_price)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {combo.books.map((b, idx) => (
              <Link
                key={b.id || idx}
                href={`/ebooks/${b.slug}`}
                className="flex items-start gap-4 p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-emerald-300 transition shadow-2xs group"
              >
                <SafeCoverImage
                  src={b.cover_image_url}
                  alt={b.title}
                  className="w-16 h-[88px] object-cover rounded-xl shadow-xs border border-slate-200 shrink-0"
                  fallback={
                    <div className="w-16 h-[88px] rounded-xl bg-slate-200 flex flex-col items-center justify-center shrink-0 text-slate-400">
                      <BookOpen className="w-6 h-6" />
                    </div>
                  }
                />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-400">বই #{idx + 1}</span>
                    {b.category_name && (
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                        {b.category_name}
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 group-hover:text-[#0b836c] transition leading-snug">
                    {b.title}
                  </h3>

                  <p className="text-xs text-slate-500">
                    লেখক: {b.author_name}
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 text-xs">
                    <span className="text-[#0b836c] font-bold text-[11px] flex items-center gap-1">
                      <span>মূল বই ও নমুনা দেখুন</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                    <span className="font-bold text-slate-800">
                      {formatBDT(b.sale_price || b.regular_price)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Bottom Buy Reminder Banner (hidden after successful manual submission) */}
          {!manualSuccess && (
            <div className="p-6 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
              <div>
                <h4 className="font-black text-base">এই সবকটি বই একসাথে পড়তে চান?</h4>
                <p className="text-xs text-emerald-100 mt-0.5">
                  এখনই কম্বো অফারে ৳{combo.savings_amount} টাকা সাশ্রয়ে সংগ্রহ করুন
                </p>
              </div>

              <button
                onClick={handleOrderCombo}
                disabled={ordering}
                className="px-6 py-3 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 font-black text-xs transition shadow-md shrink-0 cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                <Zap className="w-4 h-4 text-emerald-700 fill-emerald-700" />
                <span>{formatBDT(finalComboPayable)} টাকায় এখনই কিনুন</span>
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
