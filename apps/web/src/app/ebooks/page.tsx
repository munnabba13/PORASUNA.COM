"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { BookOpen, Search, Filter, BookMarked, Layers, X, Sparkles } from "lucide-react";
import { EBookCard, EBookItem, sortEBooks } from "@/components/catalog/ebook-card";
import { matchesEBookCategory } from "@/lib/hero-cms";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { toBengaliNumerals } from "@/lib/utils";
import { useLanguage } from "@/lib/language-context";
import { usePlatformSettings } from "@/lib/platform-settings-context";

function EBooksCatalogContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language, t, tc } = useLanguage();

  const urlSearch = searchParams.get("search") || searchParams.get("q") || "";
  const urlCategory = searchParams.get("category") || "all";
  const urlSort = searchParams.get("sort") || "";

  const [ebooks, setEbooks] = useState<EBookItem[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>(urlCategory);
  const [search, setSearch] = useState<string>(urlSearch);
  const [sortOrder, setSortOrder] = useState<string>(urlSort);
  const [loading, setLoading] = useState<boolean>(true);
  const { settings } = usePlatformSettings();
  const ebooksConfig = settings?.frontend_ebooks_config || null;

  const activeSort = sortOrder || ebooksConfig?.default_sort || "newest";

  // Sync state if searchParams change
  useEffect(() => {
    const s = searchParams.get("search") || searchParams.get("q") || "";
    setSearch(s);
    const c = searchParams.get("category") || "all";
    setSelectedCategory(c);
    const so = searchParams.get("sort") || "";
    setSortOrder(so);
  }, [searchParams]);

  useEffect(() => {
    async function loadCatalog() {
      setLoading(true);
      try {
        const [booksRes, catRes]: [any, any] = await Promise.all([
          apiClient.get("/ebooks").catch(() => ({ data: [] })),
          apiClient.get("/categories").catch(() => ({ data: [] })),
        ]);
        const rawBooks = Array.isArray(booksRes?.data)
          ? booksRes.data
          : Array.isArray(booksRes)
          ? booksRes
          : [];
        const mappedBooks = rawBooks.map((b: any) => ({
          ...b,
          category_name: b.category_name || b.category?.name || "",
          category_slug: b.category_slug || b.category?.slug || "",
          author_name: b.author_name || b.author?.name || "",
          author_slug: b.author_slug || b.author?.slug || "",
        }));
        setEbooks(mappedBooks);

        const rawCats = Array.isArray(catRes?.data)
          ? catRes.data
          : Array.isArray(catRes)
          ? catRes
          : [];
        setCategories(rawCats);
      } catch (err) {
        console.warn("Failed loading ebooks:", err);
      } finally {
        setLoading(false);
      }
    }
    loadCatalog();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (selectedCategory && selectedCategory !== "all") params.set("category", selectedCategory);
    router.push(`/ebooks?${params.toString()}`);
  };

  const handleCategorySelect = (slug: string) => {
    setSelectedCategory(slug);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (slug !== "all") params.set("category", slug);
    router.push(`/ebooks${params.toString() ? `?${params.toString()}` : ""}`);
  };

  const clearSearch = () => {
    setSearch("");
    const params = new URLSearchParams();
    if (selectedCategory !== "all") params.set("category", selectedCategory);
    router.push(`/ebooks${params.toString() ? `?${params.toString()}` : ""}`);
  };

  const handleSortChange = (nextSort: string) => {
    setSortOrder(nextSort);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (selectedCategory !== "all") params.set("category", selectedCategory);
    if (nextSort) params.set("sort", nextSort);
    router.push(`/ebooks${params.toString() ? `?${params.toString()}` : ""}`);
  };

  const filteredBooks = sortEBooks(
    ebooks.filter((b) => {
      const matchesCat = matchesEBookCategory(b, selectedCategory);

      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query ||
        b.title.toLowerCase().includes(query) ||
        (b.author_name && b.author_name.toLowerCase().includes(query)) ||
        (b.category_name && b.category_name.toLowerCase().includes(query)) ||
        b.slug.toLowerCase().includes(query);

      return matchesCat && matchesSearch;
    }),
    activeSort
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Catalog Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-[#0B836C] border border-emerald-200/80 flex items-center justify-center shadow-sm">
            <Layers className="h-6 w-6 stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                {t("catalog_badge")}
              </h1>
              <span className="text-xs font-bold bg-[#0B836C] text-white px-2 py-0.5 rounded-full">
                {t("brand_title")}.com
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {t("catalog_sub")}
            </p>
          </div>
        </div>

        <Button asChild variant="outline" className="text-xs font-semibold self-start md:self-auto">
          <Link href="/library">
            <BookMarked className="w-4 h-4 mr-1.5 text-emerald-600" />
            <span>{t("nav_my_library")}</span>
          </Link>
        </Button>
      </div>

      {/* Search Input Bar (Prominent & Responsive) */}
      <form onSubmit={handleSearchSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={t("search_placeholder_long")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-10 py-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#0B836C]/30 focus:border-[#0B836C] transition"
          />
          {search && (
            <button
              type="button"
              onClick={clearSearch}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              title="মুছে ফেলুন"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <Button
          type="submit"
          className="bg-[#0B836C] hover:bg-[#075E59] text-white font-bold px-6 rounded-2xl text-sm shadow-md shadow-emerald-700/20"
        >
          {t("search_btn")}
        </Button>
      </form>

      {/* Category Filter Pills & Sort Dropdown */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 font-semibold">
          <span className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[#0B836C]" />
            <span>{t("filter_by_category")}</span>
          </span>
          <div className="flex items-center justify-between sm:justify-end gap-3">
            {ebooksConfig?.show_catalog_sort !== false && (
              <div className="flex items-center gap-1.5">
                <label htmlFor="catalog-sort" className="text-[11px] text-slate-500">
                  {language === "en" ? "Sort:" : "সাজান:"}
                </label>
                <select
                  id="catalog-sort"
                  value={activeSort}
                  onChange={(e) => handleSortChange(e.target.value)}
                  className="px-2.5 py-1 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 focus:outline-none focus:border-[#0B836C] cursor-pointer"
                >
                  <option value="newest">
                    {language === "en" ? "Newest First" : "সর্বশেষ প্রকাশিত"}
                  </option>
                  <option value="popular">
                    {language === "en" ? "Most Popular" : "সর্বাধিক জনপ্রিয়"}
                  </option>
                  <option value="price_asc">
                    {language === "en" ? "Price: Low to High" : "মূল্য: কম → বেশি"}
                  </option>
                  <option value="price_desc">
                    {language === "en" ? "Price: High to Low" : "মূল্য: বেশি → কম"}
                  </option>
                </select>
              </div>
            )}
            <span>
              {language === "en" ? `${filteredBooks.length} ${t("total_books_found")}` : `মোট ${toBengaliNumerals(filteredBooks.length)}${t("total_books_found")}`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
          <button
            onClick={() => handleCategorySelect("all")}
            className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-200 cursor-pointer ${
              selectedCategory === "all"
                ? "bg-[#0B836C] text-white shadow-md shadow-emerald-600/30"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {t("all_books")}
          </button>
          {categories.map((c) => (
            <button
              key={c.id || c.slug}
              onClick={() => handleCategorySelect(c.slug || c.name)}
              className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-200 cursor-pointer ${
                selectedCategory === (c.slug || c.name)
                  ? "bg-[#0B836C] text-white shadow-md shadow-emerald-600/30"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tc(c.name)}
            </button>
          ))}
        </div>
      </div>

      {/* Books Grid */}
      {loading ? (
        <div className="py-24 text-center text-slate-400">{t("loading_books")}</div>
      ) : filteredBooks.length === 0 ? (
        <div className="py-16 text-center text-slate-500 border border-dashed rounded-3xl border-slate-200 bg-white p-8">
          <BookOpen className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <h3 className="text-base font-bold text-slate-800">{t("no_books_found")}</h3>
          <p className="text-xs text-slate-400 mt-1 mb-4">
            {search
              ? language === "en"
                ? `No books found matching "${search}".`
                : `"${search}" এর সাথে মিলে এমন কোনো বই নেই।`
              : language === "en"
              ? "There are currently no active books in this category."
              : "এই ক্যাটাগরিতে বর্তমানে কোনো বই সক্রিয় নেই।"}
          </p>
          <Button
            onClick={() => {
              setSearch("");
              setSelectedCategory("all");
              setSortOrder("");
              router.push("/ebooks");
            }}
            variant="outline"
            className="text-xs rounded-full cursor-pointer"
          >
            {language === "en" ? "Show All Books Again" : "সব বই পুনরায় দেখুন"}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
          {filteredBooks.map((book) => (
            <EBookCard
              key={book.id || book.slug}
              ebook={book}
              cardStyle={ebooksConfig?.card_style || "modern"}
              showDiscountBadge={ebooksConfig?.show_discount_badge !== false}
              showFreePreviewBadge={ebooksConfig?.show_free_preview_badge !== false}
              showAuthor={ebooksConfig?.show_author !== false}
              showPagesBadge={ebooksConfig?.show_pages_badge !== false}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function EBooksCatalogPage() {
  return (
    <Suspense fallback={<div className="py-24 text-center text-slate-400">ক্যাটালগ লোড হচ্ছে...</div>}>
      <EBooksCatalogContent />
    </Suspense>
  );
}
