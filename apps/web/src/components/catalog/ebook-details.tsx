"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ShoppingBag,
  Zap,
  Shield,
  Smartphone,
  Check,
  ChevronLeft,
  ArrowRight,
  FileText,
  User,
  Sparkles,
  Eye,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";
import { formatBDT, toBengaliNumerals } from "@/lib/utils";
import { ReaderPageClient } from "@/components/reader/ReaderPageClient";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import { useLanguage } from "@/lib/language-context";
import { usePurchasedBooks } from "@/lib/purchased-books-context";

interface Author {
  id: string;
  name: string;
  slug: string;
  bio?: string;
}

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface EBookDetail {
  id: string;
  title: string;
  slug: string;
  category?: Category | null;
  author?: Author | null;
  regular_price: string | number;
  sale_price?: string | number | null;
  description?: string;
  cover_image_url?: string;
  total_pages?: number;
  is_downloadable?: boolean;
  status?: string;
  published_at?: string;
}

export function EBookDetailsView({ slug }: { slug: string }) {
  const router = useRouter();
  const { language, t, tc } = useLanguage();
  const { isBookPurchased } = usePurchasedBooks();
  const [book, setBook] = useState<EBookDetail | null>(null);
  const isPurchased = isBookPurchased(book?.id);
  const [loading, setLoading] = useState<boolean>(true);
  const [addingToCart, setAddingToCart] = useState<boolean>(false);
  const [added, setAdded] = useState<boolean>(false);
  const [showSamplePreview, setShowSamplePreview] = useState<boolean>(false);
  const [sampleTimestamp, setSampleTimestamp] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchBook() {
      setLoading(true);
      setError(null);
      try {
        const res: any = await apiClient.get(`/ebooks/${slug}`);
        if (res.success && res.data) {
          setBook(res.data);
        } else {
          throw new Error("বইয়ের তথ্য পাওয়া যায়নি।");
        }
      } catch (err: any) {
        console.warn("Could not fetch book details:", err);
        setError(err?.message || "বইয়ের তথ্য লোড করা সম্ভব হয়নি।");
        setBook(null);
      } finally {
        setLoading(false);
      }
    }
    fetchBook();
  }, [slug]);

  const price =
    book?.sale_price && parseFloat(String(book.sale_price)) > 0
      ? book.sale_price
      : book?.regular_price || 0;

  const hasDiscount =
    book?.sale_price &&
    parseFloat(String(book.sale_price)) < parseFloat(String(book.regular_price));

  const handleAddToCart = async () => {
    if (!book) return;
    const token = getAccessToken();
    if (!token) {
      if (typeof window !== "undefined") {
        localStorage.setItem("pending_cart_ebook_id", book.id);
      }
      router.push("/register?redirect=/cart");
      return;
    }
    setAddingToCart(true);
    try {
      const res: any = await apiClient.post("/cart/items", { ebook_id: book.id });
      if (res.success) {
        setAdded(true);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("cartchange"));
        }
        setTimeout(() => setAdded(false), 2500);
      }
    } catch (err: any) {
      if (err?.status === 401) {
        if (typeof window !== "undefined") {
          localStorage.setItem("pending_cart_ebook_id", book.id);
        }
        router.push("/register?redirect=/cart");
        return;
      }
      alert(err.message || "কার্টে যুক্ত করা সম্ভব হয়নি।");
    } finally {
      setAddingToCart(false);
    }
  };

  const handleBuyNow = async () => {
    if (!book) return;
    const token = getAccessToken();
    if (!token) {
      if (typeof window !== "undefined") {
        localStorage.setItem("pending_cart_ebook_id", book.id);
      }
      router.push("/register?redirect=/cart");
      return;
    }
    setAddingToCart(true);
    try {
      const res: any = await apiClient.post("/cart/items", { ebook_id: book.id });
      if (res?.success || res?.data) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("cartchange"));
        }
        router.push("/cart");
      } else {
        alert(res?.error?.message || "কার্টে যুক্ত করা সম্ভব হয়নি।");
      }
    } catch (err: any) {
      if (err?.status === 401) {
        if (typeof window !== "undefined") {
          localStorage.setItem("pending_cart_ebook_id", book.id);
        }
        router.push("/register?redirect=/cart");
        return;
      }
      if (err?.status === 400 && String(err?.message || "").includes("ইতোমধ্যে")) {
        router.push("/cart");
        return;
      }
      alert(err?.message || "কার্টে যুক্ত করা সম্ভব হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।");
    } finally {
      setAddingToCart(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-24 text-center text-slate-400">
        বইয়ের বিস্তারিত তথ্য লোড হচ্ছে...
      </div>
    );
  }

  if (error || !book) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
          বইটি খুঁজে পাওয়া যায়নি
        </h2>
        <p className="text-sm text-slate-500">অনুরোধকৃত বইটি বিদ্যমান নেই অথবা সরানো হয়েছে।</p>
        <Button asChild variant="outline">
          <Link href="/ebooks">সব বই দেখুন</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      
      {/* Back Link */}
      <div>
        <Link
          href="/ebooks"
          className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition gap-1"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{t("book_back_to_catalog")}</span>
        </Link>
      </div>

      {/* Main Book Detail Section */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 items-start">
        
        {/* Left Column: Book Cover & Preview Trigger */}
        <div className="md:col-span-5 lg:col-span-4 space-y-4">
          <div className="relative aspect-[3/4] w-full rounded-2xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 bg-slate-900">
            <SafeCoverImage
              src={book.cover_image_url}
              alt={book.title}
              className="w-full h-full object-cover"
              fallback={
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white bg-gradient-to-br from-[#12141F] via-[#075E59] to-[#0B836C]">
                  <BookOpen className="w-16 h-16 text-emerald-300 mb-4 opacity-90" />
                  <h3 className="font-bold text-lg leading-snug">{book.title}</h3>
                  {book.author && <p className="text-xs text-emerald-100 mt-2">{book.author.name}</p>}
                </div>
              }
            />

            {book.category && (
              <span className="absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md text-white text-[11px] font-semibold px-3 py-1 rounded-full border border-white/10">
                {tc(book.category.name)}
              </span>
            )}
          </div>

          {/* Sample Preview Button */}
          <Button
            onClick={() => {
              setSampleTimestamp(Date.now());
              setShowSamplePreview(true);
            }}
            variant="outline"
            className="w-full rounded-xl py-3 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs flex items-center justify-center gap-2"
          >
            <Eye className="w-4 h-4 text-[#0B836C]" />
            <span>{t("book_read_sample")}</span>
          </Button>

          <Link
            href="/reader-features"
            className="w-full rounded-xl py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200/80 dark:border-emerald-800/60 text-[#075E59] dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#0B836C] dark:text-emerald-400" />
            <span>
              {language === "en"
                ? "Explore Reader Features & Guide"
                : "রিডারের বৈশিষ্ট্য ও ব্যবহারবিধি দেখুন"}
            </span>
          </Link>
        </div>

        {/* Right Column: Book Metadata, Pricing & Buy Actions */}
        <div className="md:col-span-7 lg:col-span-8 space-y-6">
          
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 dark:text-white leading-tight">
              {book.title}
            </h1>

            {book.author && (
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                <span>{t("book_author")}</span>
                <span className="font-semibold text-[#0B836C] dark:text-emerald-400">
                  {book.author.name}
                </span>
              </div>
            )}
          </div>

          {/* Pricing Box */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs text-slate-500 block">{language === "en" ? "Current Price" : "বর্তমান মূল্য"}</span>
              <div className="flex items-baseline gap-3 mt-0.5">
                <span className="text-3xl font-extrabold text-[#0B836C] dark:text-emerald-400">
                  {formatBDT(price)}
                </span>
                {hasDiscount && (
                  <span className="text-base text-slate-400 line-through">
                    {formatBDT(book.regular_price)}
                  </span>
                )}
                {hasDiscount && (
                  <Badge className="bg-rose-500/10 text-rose-500 border-rose-500/20 text-xs">
                    {language === "en" ? "Discount" : "ছাড়"}
                  </Badge>
                )}
              </div>
            </div>

            {/* Fast Action Buttons - Thumb Friendly on Mobile */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
              {isPurchased ? (
                <Link
                  href={`/reader/${book.id}`}
                  className="w-full sm:w-auto rounded-xl px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md h-10 sm:h-9 transition"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{language === "en" ? "Read Now" : "এখনই পড়ুন"}</span>
                </Link>
              ) : (
                <>
                  <Button
                    onClick={handleAddToCart}
                    disabled={addingToCart}
                    variant="outline"
                    className="w-full sm:w-auto rounded-xl px-5 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 h-10 sm:h-9"
                  >
                    {added ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-500" />
                        <span>{t("book_added_cart")}</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4 text-slate-500" />
                        <span>{t("book_add_cart")}</span>
                      </>
                    )}
                  </Button>

                  <Button
                    onClick={handleBuyNow}
                    disabled={addingToCart}
                    className="w-full sm:w-auto rounded-xl px-6 py-2.5 bg-[#0B836C] hover:bg-[#075E59] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md h-10 sm:h-9"
                  >
                    <Zap className="w-4 h-4 text-amber-300" />
                    <span>{t("book_buy_now")}</span>
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Key Specifications Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-center">
              <span className="text-[10px] text-slate-500 block">{language === "en" ? "Total Pages" : "পৃষ্ঠা সংখ্যা"}</span>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 block">
                {language === "en" ? (book.total_pages || 1) : toBengaliNumerals(book.total_pages || 1)}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-center">
              <span className="text-[10px] text-slate-500 block">{language === "en" ? "Language" : "ভাষা"}</span>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 block">
                {language === "en" ? "Bangla" : "বাংলা"}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-center">
              <span className="text-[10px] text-slate-500 block">{language === "en" ? "Device Limit" : "ডিভাইস সীমা"}</span>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 block">
                {language === "en" ? "2 Active Devices" : "২টি সক্রিয় ডিভাইস"}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-center">
              <span className="text-[10px] text-slate-500 block">{language === "en" ? "Protection" : "কপিরাইট সুরক্ষা"}</span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                Clean DRM
              </span>
            </div>
          </div>

          {/* Book Description */}
          <div className="space-y-3 pt-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0B836C]" />
              <span>{t("book_description")}</span>
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {book.description || "এই বইটির কোনো বিস্তারিত বিবরণ এখনো যুক্ত করা হয়নি।"}
            </p>
          </div>

          {/* Author Bio Card */}
          {book.author && (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <User className="w-4 h-4 text-indigo-500" />
                <span>লেখক পরিচিতি: {book.author.name}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {book.author.bio || "লেখক পরিচিতি শীঘ্রই যুক্ত করা হবে।"}
              </p>
            </div>
          )}

          {/* DRM Guarantee Notice */}
          <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/50 dark:border-blue-900/50 text-xs text-blue-900 dark:text-blue-300">
            <Shield className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
            <div className="space-y-1">
              <p>
                <strong>নিরাপদ পাঠের নিশ্চয়তা:</strong> ক্রয় করার সাথে সাথে বইটি আপনার অ্যাকাউন্টের লাইব্রেরিতে উন্মুক্ত হবে।
              </p>
              <p className="text-[11px] text-blue-800/90 dark:text-blue-200/90">
                ওয়াটারমার্ক-মুক্ত ক্লিন অভিজ্ঞতার জন্য ডেস্কটপ ব্রাউজার অথবা Android অ্যাপ ব্যবহার করুন।
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Feature Sample Preview Reader */}
      {showSamplePreview && (
        <ReaderPageClient
          key={sampleTimestamp}
          ebookId={book.id}
          isSample={true}
          onClose={() => setShowSamplePreview(false)}
          onBuyNow={() => {
            setShowSamplePreview(false);
            handleBuyNow();
          }}
        />
      )}
    </div>
  );
}
