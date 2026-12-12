"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, BookMarked, ArrowRight, Sparkles, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { toBengaliNumerals } from "@/lib/utils";
import { useLanguage } from "@/lib/language-context";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";
import { BookCoverFallback } from "@/components/catalog/ebook-card";

interface LibraryBook {
  id: string;
  ebook_id: string;
  title: string;
  slug: string;
  cover_image_url?: string;
  author_name?: string;
  category_name?: string;
  total_pages: number;
  last_read_page: number;
  reading_percentage: string;
  is_download_allowed?: boolean;
}

export default function LibraryPage() {
  const { language, t, tc } = useLanguage();
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchLibrary();
  }, []);

  const fetchLibrary = async () => {
    setLoading(true);
    try {
      const res: any = await apiClient.get("/library");
      if (res.success && res.data) {
        setBooks(res.data);
      }
    } catch (err: any) {
      setError(err.message || t("library_loading"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-emerald-50 text-[#0B836C] border border-emerald-200/80 dark:bg-emerald-950/60 flex items-center justify-center shadow-sm">
            <BookMarked className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t("library_title")}</h1>
            <p className="text-xs text-slate-500">{t("library_subtitle")}</p>
          </div>
        </div>

        <Button asChild variant="outline" className="text-xs font-semibold">
          <Link href="/ebooks">
            <Sparkles className="h-3.5 w-3.5 mr-1.5 text-amber-500" />
            <span>{t("library_explore_more")}</span>
          </Link>
        </Button>
      </div>

      {loading ? (
        <div className="py-24 text-center text-slate-400">{t("library_loading")}</div>
      ) : error ? (
        <div className="p-8 text-center border border-rose-100 rounded-2xl bg-rose-50/50 text-rose-700">
          <AlertCircle className="h-8 w-8 mx-auto mb-2" />
          <p className="text-sm font-semibold">{error}</p>
          <Button asChild variant="outline" className="mt-4 text-xs">
            <Link href="/login">{t("nav_login")}</Link>
          </Button>
        </div>
      ) : books.length === 0 ? (
        <div className="p-16 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <BookOpen className="h-14 w-14 text-slate-300 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300">{t("library_empty_title")}</h3>
          <p className="text-xs text-slate-500 mt-1 mb-6 max-w-sm mx-auto">
            {t("library_empty_desc")}
          </p>
          <Button asChild className="bg-[#0B836C] hover:bg-[#075E59] text-white font-semibold">
            <Link href="/ebooks">{t("library_browse_catalog")}</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
          {books.map((book) => {
            const percentage = parseFloat(book.reading_percentage || "0");
            return (
              <div
                key={book.ebook_id}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  {/* Cover */}
                  <div className="relative aspect-[3/4] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <SafeCoverImage
                      src={book.cover_image_url}
                      alt={book.title}
                      className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                      fallback={<BookCoverFallback title={book.title} author={book.author_name} />}
                    />
                    {book.category_name && (
                      <span className="absolute top-2.5 left-2.5 bg-black/60 text-white backdrop-blur-sm text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        {tc(book.category_name)}
                      </span>
                    )}
                  </div>

                  {/* Metadata */}
                  <div className="p-4 space-y-2">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-2" title={book.title}>
                      {book.title}
                    </h3>
                    {book.author_name && (
                      <p className="text-xs text-slate-500 truncate">{book.author_name}</p>
                    )}

                    {/* Progress Bar */}
                    <div className="space-y-1 pt-2">
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>
                          {t("library_page")} {language === "en" ? book.last_read_page : toBengaliNumerals(book.last_read_page)} / {language === "en" ? book.total_pages : toBengaliNumerals(book.total_pages)}
                        </span>
                        <span>{language === "en" ? `${Math.round(percentage)}%` : `${toBengaliNumerals(Math.round(percentage))}%`}</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0B836C] rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Read Action */}
                <div className="p-4 pt-0">
                  <Button asChild className="w-full bg-[#0B836C] hover:bg-[#075E59] text-white font-semibold text-xs flex items-center justify-center gap-1.5">
                    <Link href={`/reader/${book.ebook_id}`}>
                      <span>{percentage > 0 ? t("library_continue_reading") : t("library_read_now")}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
