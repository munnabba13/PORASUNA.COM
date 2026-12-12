"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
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
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatBDT, toBengaliNumerals } from "@/lib/utils";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import { useLanguage } from "@/lib/language-context";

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

interface ComboOffer {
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
}

export default function CombosCatalogPage() {
  const { language, tc } = useLanguage();
  const [combos, setCombos] = useState<ComboOffer[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    async function fetchCombos() {
      try {
        const res: any = await apiClient.get("/combos", { cache: "no-store" });
        if (res?.success && Array.isArray(res.data)) {
          setCombos(res.data);
        }
      } catch (err) {
        console.error("Failed to load combos:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchCombos();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-16">
      {/* Hero Banner Section */}
      <section className="bg-gradient-to-br from-slate-950 via-[#032e26] to-[#011d18] text-white py-16 px-4 sm:px-6 lg:px-8 border-b border-emerald-900/60 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20"></div>

        <div className="max-w-6xl mx-auto relative z-10 text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>{language === "en" ? "Special Combo & Bundle Offers" : "বিশেষ কম্বো ও বান্ডেল অফার"}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            {language === "en" ? (
              <>
                Multiple Books Together, <span className="text-emerald-400">at Special Bundle Prices</span>
              </>
            ) : (
              <>
                একাধিক বই একসাথে, <span className="text-emerald-400">সাশ্রয়ী অফার মূল্যে</span>
              </>
            )}
          </h1>

          <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
            {language === "en"
              ? "Complete your subject-wise preparation with curated book combos in a single order — enjoy guaranteed savings and instant digital library access."
              : "আপনার বিষয়ভিত্তিক প্রস্তুতি সম্পূর্ণ করতে সেরা বইগুলোর কম্বো প্যাক কিনুন এক অর্ডারে। প্রতিটি কম্বোতে পাবেন নিশ্চিত বিশেষ ছাড় এবং আজীবন ডিজিটাল অ্যাক্সেস।"}
          </p>
        </div>
      </section>

      {/* Main Catalog Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        {loading ? (
          <div className="text-center py-20 text-slate-400 space-y-3">
            <div className="w-8 h-8 border-3 border-[#0B836C] border-t-transparent rounded-full animate-spin mx-auto"></div>
            <p className="text-xs font-semibold">
              {language === "en" ? "Loading combo offers..." : "কম্বো অফারসমূহ লোড হচ্ছে..."}
            </p>
          </div>
        ) : combos.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-xs max-w-md mx-auto my-12">
            <Layers className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="font-bold text-base text-slate-800">
              {language === "en" ? "No combo offers available right now" : "বর্তমানে কোনো কম্বো অফার নেই"}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {language === "en"
                ? "New subject-wise combo bundles will be added soon."
                : "শীঘ্রই নতুন বিষয়ভিত্তিক কম্বো অফার যুক্ত করা হবে।"}
            </p>
            <Link
              href="/ebooks"
              className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B836C] text-white text-xs font-bold hover:bg-[#075E59] transition"
            >
              <span>{language === "en" ? "Browse Catalog" : "ক্যাটালগ দেখুন"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {combos.map((combo) => (
              <div
                key={combo.id}
                className="bg-white rounded-3xl border border-slate-200/90 hover:border-emerald-400 transition-all duration-200 shadow-xs hover:shadow-md overflow-hidden flex flex-col justify-between group"
              >
                <div>
                  {/* Full-width Package Banner Header */}
                  <div className="relative w-full aspect-[4/3] bg-gradient-to-br from-slate-900 via-[#032e26] to-[#0b836c] overflow-hidden border-b border-slate-100">
                    <SafeCoverImage
                      src={combo.cover_image_url}
                      alt={combo.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      fallback={
                        <div className="w-full h-full bg-gradient-to-tr from-[#0B836C] to-[#075E59] text-white flex flex-col items-center justify-center gap-2 p-4">
                          <Layers className="w-10 h-10 text-emerald-200" />
                          <span className="text-xs font-black">
                            {language === "en" ? "COMBO PACKAGE" : "কম্বো প্যাকেজ"}
                          </span>
                        </div>
                      }
                    />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                      {combo.badge_text && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 shadow-sm">
                          {combo.badge_text}
                        </span>
                      )}
                      {combo.discount_percentage > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white shadow-sm ml-auto">
                          {language === "en"
                            ? `${combo.discount_percentage}% OFF`
                            : `${toBengaliNumerals(combo.discount_percentage)}% ছাড়`}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Title & Tagline */}
                  <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-50 via-emerald-50/20 to-white border-b border-slate-100 space-y-1.5">
                    <span className="text-[11px] font-bold text-[#0B836C]">
                      {language === "en"
                        ? `${combo.books_count} books included`
                        : `${toBengaliNumerals(combo.books_count)}টি বই অন্তর্ভুক্ত`}
                    </span>

                    <h2 className="text-lg font-black text-slate-900 leading-snug group-hover:text-emerald-700 transition">
                      {combo.title}
                    </h2>

                    {combo.tagline && (
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {combo.tagline}
                      </p>
                    )}
                  </div>

                  {/* Included Books List */}
                  <div className="p-6 space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span className="flex items-center gap-1.5 text-emerald-800">
                        <BookOpen className="w-4 h-4 text-emerald-600" />
                        <span>{language === "en" ? "Books in this pack:" : "প্যাকেজে অন্তর্ভুক্ত বইসমূহ:"}</span>
                      </span>
                      <span className="text-slate-400 text-[11px]">
                        {language === "en"
                          ? `Regular total: ${formatBDT(combo.regular_price)}`
                          : `একক মূল্যের মোট: ${formatBDT(combo.regular_price)}`}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {combo.books.map((book, idx) => (
                        <div
                          key={book.id || idx}
                          className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-50/80 border border-slate-100 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <SafeCoverImage
                              src={book.cover_image_url}
                              alt={book.title}
                              className="w-8 h-10 object-cover rounded-lg shadow-2xs shrink-0"
                              fallback={
                                <div className="w-8 h-10 rounded-lg bg-slate-200 flex items-center justify-center shrink-0 text-slate-400">
                                  <BookOpen className="w-4 h-4" />
                                </div>
                              }
                            />
                            <div className="min-w-0">
                              <span className="font-bold text-slate-900 truncate block">
                                {book.title}
                              </span>
                              <span className="text-[11px] text-slate-400 truncate block">
                                {book.author_name || tc(book.category_name)}
                              </span>
                            </div>
                          </div>

                          <span className="text-xs font-semibold text-slate-600 shrink-0 ml-2">
                            {formatBDT(book.sale_price || book.regular_price)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Pricing & 1-Click Buy Action */}
                <div className="p-6 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black text-[#0B836C] tracking-tight">
                        {formatBDT(combo.combo_price)}
                      </span>
                      {parseFloat(combo.regular_price) > parseFloat(combo.combo_price) && (
                        <span className="text-sm text-slate-400 line-through">
                          {formatBDT(combo.regular_price)}
                        </span>
                      )}
                    </div>
                    {parseFloat(combo.savings_amount) > 0 && (
                      <span className="text-xs font-bold text-[#0B836C] block mt-0.5">
                        {language === "en"
                          ? `You save: ${formatBDT(combo.savings_amount)}!`
                          : `আপনার সাশ্রয়: ${formatBDT(combo.savings_amount)}!`}
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/combos/${combo.slug}`}
                    className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#0B836C] hover:bg-[#075E59] text-white text-xs font-black transition shadow-sm shadow-emerald-600/30"
                  >
                    <Zap className="w-4 h-4 text-amber-300" />
                    <span>{language === "en" ? "View Combo Offer" : "কম্বো অফার দেখুন"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
