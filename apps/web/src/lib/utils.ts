import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats standard digits into Bengali numerals.
 */
export function toBengaliNumerals(num: number | string): string {
  const bengaliDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(num).replace(/[0-9]/g, (digit) => bengaliDigits[parseInt(digit, 10)]);
}

/**
 * Formats a monetary value into BDT with Bengali currency symbol.
 */
export function formatBDT(amount: number | string | null | undefined): string {
  const parsed = Number(amount ?? 0);
  const safeAmount = Number.isFinite(parsed) ? parsed : 0;
  const formatted = safeAmount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `৳${toBengaliNumerals(formatted)}`;
}

/**
 * Converts Bengali digits and magnitude words (লাখ, কোটি) into readable English stat strings.
 */
export function toEnglishStatValue(val: string): string {
  const bengaliDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(val || "")
    .replace(/[০-৯]/g, (ch) => String(bengaliDigits.indexOf(ch)))
    .replace(/\s*কোটি/g, " Crore")
    .replace(/\s*লাখ/g, " Lakh")
    .replace(/\s*হাজার/g, "K")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Normalizes book cover URLs, converting Google Drive sharing links into embeddable thumbnail URLs.
 */
export function resolveCoverImageUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.includes("drive.google.com")) {
    const match =
      trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
      trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (match?.[1]) {
      return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w800`;
    }
  }
  if (trimmed.startsWith("/media/") || trimmed.startsWith("/api/")) {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
    const origin = apiBase.replace(/\/api\/v1\/?$/, "");
    return `${origin}${trimmed}`;
  }
  return trimmed;
}


