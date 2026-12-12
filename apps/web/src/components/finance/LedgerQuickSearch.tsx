"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, Search, UserCheck, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useLanguage } from "@/lib/language-context";

interface QuickAccountItem {
  code: string;
  name: string;
  account_type: string;
  account_scope: string;
}

interface QuickPartyItem {
  id: string;
  party_code: string;
  full_name: string;
  category: string;
  status: string;
  contact_number: string;
}

export function LedgerQuickSearch({ className = "" }: { className?: string }) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{
    accounts: QuickAccountItem[];
    parties: QuickPartyItem[];
  }>({ accounts: [], parties: [] });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults({ accounts: [], parties: [] });
      setOpen(false);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res: any = await apiClient.get(
          `/admin/finance/ledger-search?q=${encodeURIComponent(trimmed)}&limit=8`,
          { cache: "no-store" }
        );
        if (res?.success && res.data) {
          setResults({
            accounts: res.data.accounts || [],
            parties: res.data.parties || [],
          });
          setOpen(true);
        }
      } catch {
        setResults({ accounts: [], parties: [] });
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  const hasAny = results.accounts.length > 0 || results.parties.length > 0;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onFocus={() => {
            if (query.trim()) setOpen(true);
          }}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            isEn
              ? "Quick jump: Account code/name or Party ID/name..."
              : "দ্রুত খুঁজুন: অ্যাকাউন্ট কোড/নাম বা পার্টি আইডি/নাম..."
          }
          aria-label={isEn ? "Search accounts and parties" : "অ্যাকাউন্ট ও পার্টি খুঁজুন"}
          className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#075E59]/25 focus:border-[#075E59]"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults({ accounts: [], parties: [] });
              setOpen(false);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-xl border border-slate-200 shadow-xl max-h-80 overflow-y-auto divide-y divide-slate-100 text-xs">
          {loading ? (
            <div className="p-3 text-slate-500 text-center">
              {isEn ? "Searching accounts & parties..." : "অ্যাকাউন্ট ও পার্টি খোঁজা হচ্ছে..."}
            </div>
          ) : !hasAny ? (
            <div className="p-3 text-slate-500 text-center">
              {isEn ? "No matching account or party found." : "কোনো মিল পাওয়া যায়নি।"}
            </div>
          ) : (
            <>
              {results.accounts.length > 0 && (
                <div className="p-2">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {isEn ? "General Ledger & Child Accounts" : "জেনারেল লেজার ও চাইল্ড অ্যাকাউন্ট"}
                  </div>
                  {results.accounts.map((acc) => (
                    <Link
                      key={acc.code}
                      href={`/dashboard/finance/ledger/${encodeURIComponent(acc.code)}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-emerald-50/70 transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <BookOpen className="w-3.5 h-3.5 text-[#075E59] shrink-0" />
                        <span className="font-mono font-bold text-[#075E59] shrink-0">{acc.code}</span>
                        <span className="font-semibold text-slate-800 truncate">{acc.name}</span>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold shrink-0">
                        {acc.account_scope}
                      </span>
                    </Link>
                  ))}
                </div>
              )}

              {results.parties.length > 0 && (
                <div className="p-2">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {isEn ? "Party Sub-Ledgers" : "পার্টি সাব-লেজার"}
                  </div>
                  {results.parties.map((p) => (
                    <Link
                      key={p.id}
                      href={`/dashboard/finance/parties/${encodeURIComponent(p.party_code)}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-emerald-50/70 transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <UserCheck className="w-3.5 h-3.5 text-[#0b836c] shrink-0" />
                        <span className="font-mono font-bold text-[#0b836c] shrink-0">{p.party_code}</span>
                        <span className="font-semibold text-slate-800 truncate">{p.full_name}</span>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-[#075E59] text-[10px] font-bold shrink-0">
                        {p.category}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
