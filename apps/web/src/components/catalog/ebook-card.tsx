"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ShoppingBag,
  Check,
  Eye,
  Sparkles,
  Flame,
  FileText,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";
import { formatBDT, toBengaliNumerals, resolveCoverImageUrl } from "@/lib/utils";
import { useLanguage } from "@/lib/language-context";
import { usePurchasedBooks } from "@/lib/purchased-books-context";

export interface EBookItem {
  id: string;
  title: string;
  slug: string;
  regular_price: string | number;
  sale_price?: string | number | null;
  cover_image_url?: string | null;
  author_name?: string;
  category_name?: string;
  total_pages?: number;
  is_downloadable?: boolean;
  sales_count?: number;
  published_at?: string | null;
}

export type EBookCardStyle = "modern" | "glass" | "minimal" | "academic";

export interface EBookCardProps {
  ebook: EBookItem;
  onCartUpdated?: () => void;
  showDiscountBadge?: boolean;
  showFreePreviewBadge?: boolean;
  showAuthor?: boolean;
  showPagesBadge?: boolean;
  cardStyle?: EBookCardStyle;
}

export function BookCoverFallback({ title, author }: { title: string; author?: string }) {
  return (
    <div className="flex flex-col h-full w-full items-center justify-center p-4 text-center bg-gradient-to-br from-emerald-600 via-[#0b836c] to-teal-800 text-white select-none relative overflow-hidden">
      {/* Decorative background lines */}
      <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-white via-transparent to-black" />
      <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full blur-2xl -mr-10 -mt-10" />
      
      <div className="relative z-10 flex flex-col items-center gap-2 max-w-[85%]">
        <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-md">
          <BookOpen className="w-6 h-6 text-white stroke-[2.2]" />
        </div>
        <span className="font-extrabold text-white text-xs sm:text-sm line-clamp-3 leading-snug drop-shadow-sm mt-1">
          {title}
        </span>
        {author && (
          <span className="text-[10px] text-emerald-100 font-medium line-clamp-1 bg-black/20 px-2 py-0.5 rounded-full mt-0.5">
            {author}
          </span>
        )}
      </div>
    </div>
  );
}

export function sortEBooks(books: EBookItem[], sortType: string = "newest"): EBookItem[] {
  const list = [...books];
  if (sortType === "price_asc") {
    return list.sort((a, b) => {
      const pA = parseFloat(String(a.sale_price && parseFloat(String(a.sale_price)) > 0 ? a.sale_price : a.regular_price || 0));
      const pB = parseFloat(String(b.sale_price && parseFloat(String(b.sale_price)) > 0 ? b.sale_price : b.regular_price || 0));
      return pA - pB;
    });
  }
  if (sortType === "price_desc") {
    return list.sort((a, b) => {
      const pA = parseFloat(String(a.sale_price && parseFloat(String(a.sale_price)) > 0 ? a.sale_price : a.regular_price || 0));
      const pB = parseFloat(String(b.sale_price && parseFloat(String(b.sale_price)) > 0 ? b.sale_price : b.regular_price || 0));
      return pB - pA;
    });
  }
  if (sortType === "popular") {
    return list.sort((a, b) => {
      const salesDiff = Number(b.sales_count || 0) - Number(a.sales_count || 0);
      if (salesDiff !== 0) return salesDiff;
      const discA = parseFloat(String(a.regular_price || 0)) - parseFloat(String(a.sale_price || a.regular_price || 0));
      const discB = parseFloat(String(b.regular_price || 0)) - parseFloat(String(b.sale_price || b.regular_price || 0));
      return discB - discA;
    });
  }
  // newest: sort by published_at desc when present, preserving existing order otherwise
  return list.sort((a, b) => {
    const tA = a.published_at ? Date.parse(a.published_at) : 0;
    const tB = b.published_at ? Date.parse(b.published_at) : 0;
    if (tA && tB && tB !== tA) return tB - tA;
    return 0;
  });
}

export function EBookCard({
  ebook,
  onCartUpdated,
  showDiscountBadge = true,
  showFreePreviewBadge = true,
  showAuthor = true,
  showPagesBadge = true,
  cardStyle = "modern",
}: EBookCardProps) {
  const router = useRouter();
  const { language, t, tc } = useLanguage();
  const { isBookPurchased } = usePurchasedBooks();
  const isPurchased = isBookPurchased(ebook.id);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [cartToast, setCartToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  const showCardToast = (msg: string, type: "success" | "error" = "success") => {
    setCartToast({ msg, type });
    setTimeout(() => setCartToast(null), 2600);
  };

  const regularPrice = parseFloat(String(ebook.regular_price || 0));
  const salePrice =
    ebook.sale_price !== null && ebook.sale_price !== undefined
      ? parseFloat(String(ebook.sale_price))
      : regularPrice;
  const price = salePrice > 0 ? salePrice : regularPrice;
  const isFree = price <= 0;
  const hasDiscount = regularPrice > 0 && salePrice < regularPrice;
  const discountPercent = hasDiscount
    ? Math.round(((regularPrice - salePrice) / regularPrice) * 100)
    : 0;

  const [imageError, setImageError] = useState(false);

  const coverUrl = imageError ? null : resolveCoverImageUrl(ebook.cover_image_url);

  const handleAddToCart = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const token = getAccessToken();
    if (!token) {
      if (typeof window !== "undefined") {
        localStorage.setItem("pending_cart_ebook_id", ebook.id);
      }
      router.push("/register?redirect=/cart");
      return;
    }
    setAdding(true);
    try {
      const res: any = await apiClient.post("/cart/items", { ebook_id: ebook.id });
      if (res.success) {
        setAdded(true);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("cartchange"));
        }
        showCardToast(language === "en" ? "Added to cart" : "কার্টে যুক্ত হয়েছে", "success");
        if (onCartUpdated) onCartUpdated();
        setTimeout(() => setAdded(false), 2500);
      }
    } catch (err: any) {
      if (err?.status === 401) {
        if (typeof window !== "undefined") {
          localStorage.setItem("pending_cart_ebook_id", ebook.id);
        }
        router.push("/register?redirect=/cart");
        return;
      }
      showCardToast(
        err?.message || (language === "en" ? "Could not add to cart." : "কার্টে যুক্ত করা সম্ভব হয়নি।"),
        "error"
      );
    } finally {
      setAdding(false);
    }
  };

  const inlineToastBanner = cartToast ? (
    <div
      role="status"
      className={`mx-3 mb-2 px-2.5 py-1.5 rounded-lg text-[10px] font-bold text-center shadow-xs ${
        cartToast.type === "error"
          ? "bg-rose-50 text-rose-700 border border-rose-200"
          : "bg-emerald-50 text-emerald-700 border border-emerald-200"
      }`}
    >
      {cartToast.msg}
    </div>
  ) : null;

  // ---------------------------------------------------------------------------
  // Variant 1: Modern Portrait (মডার্ন পোর্ট্রেট - ক্লাসিক ও ভারসাম্যপূর্ণ)
  // ---------------------------------------------------------------------------
  if (cardStyle === "modern") {
    return (
      <div className="group flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm transition-all duration-200 hover:shadow-lg hover:border-[#0B836C]/50 dark:border-slate-800 dark:bg-slate-900 justify-between">
        <div>
          {/* Cover */}
          <Link
            href={`/ebooks/${ebook.slug || ebook.id}`}
            className="block relative aspect-[3/4] w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
          >
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={ebook.title}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <BookCoverFallback title={ebook.title} author={ebook.author_name} />
            )}

            {/* Category Badge (Top Left) */}
            {ebook.category_name && (
              <div className="absolute top-3 left-3 z-10">
                <Badge className="bg-slate-900/80 backdrop-blur-md text-white border-0 text-[10px] shadow-sm">
                  {tc(ebook.category_name)}
                </Badge>
              </div>
            )}

            {/* Discount / Free Badges (Top Right) */}
            <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-1">
              {showDiscountBadge && hasDiscount && (
                <span className="inline-flex items-center gap-1 bg-rose-600 text-white font-black text-[10px] px-2 py-0.5 rounded-full shadow-md animate-in fade-in">
                  <Flame className="w-2.5 h-2.5" />
                  <span>{discountPercent}% {language === "en" ? "OFF" : "ছাড়"}</span>
                </span>
              )}
              {showFreePreviewBadge && isFree && (
                <span className="inline-flex items-center gap-1 bg-emerald-600 text-white font-bold text-[10px] px-2 py-0.5 rounded-full shadow-md">
                  <Sparkles className="w-2.5 h-2.5" />
                  <span>{language === "en" ? "Free" : "ফ্রি পড়ুন"}</span>
                </span>
              )}
            </div>
          </Link>

          {/* Content */}
          <div className="p-4 space-y-1.5">
            {showAuthor && ebook.author_name && (
              <span className="text-[11px] text-slate-500 font-medium truncate block">
                {ebook.author_name}
              </span>
            )}
            <Link href={`/ebooks/${ebook.slug || ebook.id}`}>
              <h3
                className="font-bold text-sm text-slate-900 dark:text-white line-clamp-2 hover:text-[#0B836C] transition"
                title={ebook.title}
              >
                {ebook.title}
              </h3>
            </Link>
            <div className="flex items-baseline justify-between gap-2 pt-1">
              <div className="flex items-baseline gap-2">
                <span className="text-base font-bold text-[#0B836C] dark:text-emerald-400">
                  {isFree ? (language === "en" ? "FREE" : "বিনামূল্যে") : formatBDT(price)}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-slate-400 line-through">
                    {formatBDT(ebook.regular_price)}
                  </span>
                )}
              </div>
              {showPagesBadge && Boolean(ebook.total_pages) && (
                <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded font-mono shrink-0">
                  <FileText className="w-2.5 h-2.5 text-slate-400" />
                  <span>
                    {language === "en"
                      ? `${ebook.total_pages}p`
                      : `${toBengaliNumerals(ebook.total_pages!)} পৃ.`}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action Button */}
        {inlineToastBanner}
        <div className="p-4 pt-0">
          <Button
            onClick={handleAddToCart}
            disabled={adding}
            className={`w-full font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
              added
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-[#0B836C] hover:bg-[#075E59] text-white"
            }`}
          >
            {added ? (
              <>
                <Check className="h-4 w-4" />
                <span>{t("added_to_cart")}</span>
              </>
            ) : (
              <>
                <ShoppingBag className="h-4 w-4" />
                <span>{adding ? t("adding") : t("add_to_cart")}</span>
              </>
            )}
          </Button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Variant 2: Glass & Elevated (গ্লাস এলিভেটেড - প্রিমিয়াম ইন্টারঅ্যাকটিভ)
  // ---------------------------------------------------------------------------
  if (cardStyle === "glass") {
    return (
      <div className="group relative flex flex-col rounded-3xl border border-slate-200/90 bg-gradient-to-b from-white via-white to-slate-50/70 dark:from-slate-900 dark:to-slate-950 overflow-hidden shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl hover:shadow-emerald-500/10 hover:border-emerald-400/50 justify-between">
        <div>
          {/* Cover & Overlay Quick Read Action */}
          <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={ebook.title}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-108"
              />
            ) : (
              <BookCoverFallback title={ebook.title} author={ebook.author_name} />
            )}

            {/* Glass Hover Action Bar */}
            <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-2 p-4">
              <Link
                href={`/ebooks/${ebook.slug || ebook.id}`}
                className="px-3.5 py-1.5 rounded-full bg-white/95 text-slate-900 text-xs font-bold shadow-lg hover:bg-emerald-600 hover:text-white transition flex items-center gap-1.5 transform translate-y-2 group-hover:translate-y-0 duration-300"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{language === "en" ? "Read Sample" : "নমুনা পড়ুন"}</span>
              </Link>
            </div>

            {/* Category Tag */}
            {ebook.category_name && (
              <div className="absolute top-3 left-3 z-10">
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black tracking-wide bg-slate-900/80 text-white backdrop-blur-md shadow-sm">
                  {tc(ebook.category_name)}
                </span>
              </div>
            )}

            {/* Badges Top Right */}
            <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-1.5">
              {showDiscountBadge && hasDiscount && (
                <span className="inline-flex items-center gap-1 bg-gradient-to-r from-rose-600 to-pink-600 text-white font-black text-[10px] px-2.5 py-0.5 rounded-full shadow-md">
                  <Flame className="w-2.5 h-2.5" />
                  <span>{discountPercent}% {language === "en" ? "OFF" : "ছাড়"}</span>
                </span>
              )}
              {showFreePreviewBadge && isFree && (
                <span className="inline-flex items-center gap-1 bg-emerald-600 text-white font-bold text-[10px] px-2 py-0.5 rounded-full shadow-md">
                  <Sparkles className="w-2.5 h-2.5" />
                  <span>{language === "en" ? "Free" : "ফ্রি"}</span>
                </span>
              )}
            </div>
          </div>

          {/* Details */}
          <div className="p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              {showAuthor && ebook.author_name ? (
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold block truncate">
                  {ebook.author_name}
                </span>
              ) : (
                <span />
              )}
              {showPagesBadge && Boolean(ebook.total_pages) && (
                <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded font-mono shrink-0">
                  <FileText className="w-2.5 h-2.5 text-slate-400" />
                  <span>
                    {language === "en"
                      ? `${ebook.total_pages}p`
                      : `${toBengaliNumerals(ebook.total_pages!)} পৃ.`}
                  </span>
                </span>
              )}
            </div>
            <Link href={`/ebooks/${ebook.slug || ebook.id}`}>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white line-clamp-2 hover:text-emerald-600 transition leading-snug">
                {ebook.title}
              </h3>
            </Link>
          </div>
        </div>

        {/* Price & Action Row */}
        {inlineToastBanner}
        <div className="p-4 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <div className="text-base font-black text-slate-900 dark:text-white">
              {isFree ? (language === "en" ? "FREE" : "ফ্রি") : formatBDT(price)}
            </div>
            {hasDiscount && (
              <span className="text-[11px] text-slate-400 line-through">
                {formatBDT(ebook.regular_price)}
              </span>
            )}
          </div>
          <Button
            onClick={handleAddToCart}
            disabled={adding}
            size="sm"
            className={`rounded-xl px-3.5 text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer ${
              added
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }`}
          >
            {added ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("added_to_cart")}</span>
              </>
            ) : (
              <>
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>{adding ? t("adding") : t("add_to_cart")}</span>
              </>
            )}
          </Button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Variant 3: Compact Minimalist (কম্প্যাক্ট মিনিমালিস্ট - স্লিম ও ফাস্ট)
  // ---------------------------------------------------------------------------
  if (cardStyle === "minimal") {
    return (
      <div className="group flex flex-col rounded-xl border border-slate-200/80 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-200 justify-between">
        <div>
          {/* Cover */}
          <Link
            href={`/ebooks/${ebook.slug || ebook.id}`}
            className="block relative aspect-[4/5] w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
          >
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={ebook.title}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-103"
              />
            ) : (
              <BookCoverFallback title={ebook.title} author={ebook.author_name} />
            )}

            {/* Overlays */}
            {ebook.category_name && (
              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded text-[9px] font-bold bg-slate-900/85 text-white backdrop-blur-xs">
                {tc(ebook.category_name)}
              </span>
            )}
            {showDiscountBadge && hasDiscount && (
              <span className="absolute top-2 right-2 bg-red-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full">
                -{discountPercent}%
              </span>
            )}
          </Link>

          {/* Title & Author */}
          <div className="p-3 space-y-1">
            <Link href={`/ebooks/${ebook.slug || ebook.id}`}>
              <h3 className="font-bold text-xs text-slate-900 dark:text-white line-clamp-2 hover:underline leading-snug">
                {ebook.title}
              </h3>
            </Link>
            <div className="flex items-center justify-between gap-1.5">
              {showAuthor && ebook.author_name ? (
                <span className="text-[10px] text-slate-500 truncate block">
                  {ebook.author_name}
                </span>
              ) : (
                <span />
              )}
              {showPagesBadge && Boolean(ebook.total_pages) && (
                <span className="text-[9px] text-slate-500 font-mono shrink-0">
                  {language === "en"
                    ? `${ebook.total_pages}p`
                    : `${toBengaliNumerals(ebook.total_pages!)} পৃ.`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Minimal Bottom Bar */}
        {inlineToastBanner}
        <div className="p-3 pt-0 flex items-center justify-between gap-1.5">
          <div className="flex items-baseline gap-1.5">
            <span className="font-extrabold text-sm text-slate-900 dark:text-white">
              {isFree ? (language === "en" ? "FREE" : "ফ্রি") : formatBDT(price)}
            </span>
            {hasDiscount && (
              <span className="text-[10px] text-slate-400 line-through">
                {formatBDT(ebook.regular_price)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={adding}
            className={`p-2 rounded-lg text-xs font-bold transition flex items-center justify-center cursor-pointer ${
              added
                ? "bg-emerald-600 text-white"
                : "bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900"
            }`}
            title={added ? t("added_to_cart") : t("add_to_cart")}
          >
            {added ? <Check className="w-3.5 h-3.5" /> : <ShoppingBag className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Variant 4: Academic Detailed Book (অ্যাকাডেমিক বুকশেলফ - টেক্সটবুক/নোটস)
  // ---------------------------------------------------------------------------
  return (
    <div className="group flex flex-col rounded-2xl border-2 border-slate-200/90 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs hover:shadow-lg hover:border-emerald-500/60 transition-all duration-200 justify-between border-l-4 border-l-emerald-600">
      <div>
        {/* Cover */}
        <Link
          href={`/ebooks/${ebook.slug || ebook.id}`}
          className="block relative aspect-[3/4] w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
        >
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={ebook.title}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <BookCoverFallback title={ebook.title} author={ebook.author_name} />
          )}

          {/* Academic DRM / Verified Tag */}
          <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 bg-slate-900/85 backdrop-blur-md text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded-md shadow-xs">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            <span>{language === "en" ? "DRM Verified" : "DRM ভেরিফাইড"}</span>
          </div>

          {/* Badges Top Right */}
          <div className="absolute top-2.5 right-2.5 z-10 flex flex-col items-end gap-1">
            {showDiscountBadge && hasDiscount && (
              <span className="bg-rose-600 text-white font-black text-[10px] px-2 py-0.5 rounded-md shadow-xs">
                {discountPercent}% {language === "en" ? "OFF" : "ছাড়"}
              </span>
            )}
            {showFreePreviewBadge && isFree && (
              <span className="bg-emerald-600 text-white font-bold text-[10px] px-2 py-0.5 rounded-md shadow-xs">
                {language === "en" ? "FREE" : "ফ্রি"}
              </span>
            )}
          </div>
        </Link>

        {/* Academic Details */}
        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="truncate max-w-[120px] font-medium text-emerald-700 dark:text-emerald-400">
              {tc(ebook.category_name || (language === "en" ? "Academic" : "একাডেমিক"))}
            </span>
            {showPagesBadge && Boolean(ebook.total_pages) && (
              <span className="flex items-center gap-1 text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono">
                <FileText className="w-3 h-3 text-slate-400" />
                <span>
                  {language === "en"
                    ? `${ebook.total_pages} pp.`
                    : `${toBengaliNumerals(ebook.total_pages!)} পৃ.`}
                </span>
              </span>
            )}
          </div>

          <Link href={`/ebooks/${ebook.slug || ebook.id}`}>
            <h3 className="font-black text-sm text-slate-900 dark:text-white line-clamp-2 hover:text-emerald-700 transition leading-snug">
              {ebook.title}
            </h3>
          </Link>

          {showAuthor && ebook.author_name && (
            <span className="text-[11px] text-slate-500 font-medium block truncate">
              {language === "en" ? "By:" : "লেখক:"} {ebook.author_name}
            </span>
          )}

          <div className="flex items-baseline gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-base font-black text-emerald-700 dark:text-emerald-400">
              {isFree ? (language === "en" ? "FREE" : "বিনামূল্যে") : formatBDT(price)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-slate-400 line-through">
                {formatBDT(ebook.regular_price)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Dual Action Bottom Bar */}
      {inlineToastBanner}
      <div className="p-3 bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
        <Link
          href={`/ebooks/${ebook.slug || ebook.id}`}
          className="py-1.5 px-2 rounded-xl text-center text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 transition flex items-center justify-center gap-1"
        >
          <Eye className="w-3.5 h-3.5 text-slate-500" />
          <span>{language === "en" ? "Sample" : "নমুনা"}</span>
        </Link>
        {isPurchased ? (
          <Link
            href={`/reader/${ebook.id}`}
            className="py-1.5 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{language === "en" ? "Read" : "পড়ুন"}</span>
          </Link>
        ) : (
          <Button
            onClick={handleAddToCart}
            disabled={adding}
            size="sm"
            className={`py-1.5 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
              added
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-[#0b836c] hover:bg-[#086251] text-white"
            }`}
          >
            {added ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>{language === "en" ? "Added" : "যুক্ত"}</span>
              </>
            ) : (
              <>
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>{adding ? "..." : (language === "en" ? "Buy" : "কিনুন")}</span>
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
