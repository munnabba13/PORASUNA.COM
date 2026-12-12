"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, BookMarked, Loader2, ArrowRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";

export default function ReaderIndexPage() {
  const router = useRouter();
  const [emptyState, setEmptyState] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function resolveBestReaderTarget() {
      try {
        const token = getAccessToken();
        if (token) {
          try {
            const libRes: any = await apiClient.get("/library", { cache: "no-store" });
            const owned = Array.isArray(libRes?.data) ? libRes.data : [];
            if (!cancelled && owned.length > 0 && owned[0]?.ebook_id) {
              router.replace(`/reader/${owned[0].ebook_id}`);
              return;
            }
          } catch {
            // Fall back to public catalog sample
          }
        }

        const catRes: any = await apiClient.get("/ebooks", { cache: "no-store" });
        const books = Array.isArray(catRes?.data)
          ? catRes.data
          : Array.isArray(catRes)
          ? catRes
          : [];
        if (!cancelled && books.length > 0 && (books[0]?.id || books[0]?.slug)) {
          const targetId = books[0].id || books[0].slug;
          router.replace(`/reader/${targetId}?sample=true`);
          return;
        }
      } catch {
        // Show fallback UI
      }
      if (!cancelled) {
        setEmptyState(true);
      }
    }

    resolveBestReaderTarget();
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!emptyState) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
        <h1 className="text-base font-bold">সিকিউর ক্লিন DRM রিডার চালু হচ্ছে...</h1>
        <p className="text-xs text-slate-400">
          আপনার লাইব্রেরি বা নমুনা বই লোড করা হচ্ছে
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 space-y-4 shadow-2xl">
        <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
          <BookOpen className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-black">পড়াশুনা.com ক্লিন ওয়েব রিডার</h1>
        <p className="text-xs text-slate-400 leading-relaxed">
          পড়ার জন্য আপনার লাইব্রেরি থেকে বই বাছাই করুন অথবা ই-বুক ক্যাটালগ থেকে ফ্রি নমুনা পড়ুন।
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2 justify-center">
          <Link
            href="/library"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
          >
            <BookMarked className="w-4 h-4" />
            <span>আমার লাইব্রেরি</span>
          </Link>
          <Link
            href="/ebooks"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition"
          >
            <span>ই-বুক ক্যাটালগ</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
