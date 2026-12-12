"use client";

import React from "react";
import {
  X,
  BookOpen,
  Eye,
  Edit,
  Upload,
  Copy,
  ExternalLink,
  Trash2,
  FileText,
  HardDrive,
  Cloud,
  Users,
  Compass,
  Download,
  Lock,
  Check,
  Sparkles,
} from "lucide-react";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";

export interface EBookFileSummary {
  id: string;
  storage_provider: string;
  file_path_or_id: string;
  file_format: string;
  file_size_bytes: number;
  is_sample: boolean;
  uploaded_at: string | null;
}

export interface EBookDetailItem {
  id: string;
  title: string;
  slug: string;
  category_id: string | null;
  category_name: string;
  author_id: string | null;
  author_name: string;
  regular_price: number;
  sale_price: number | null;
  effective_price?: number;
  cover_image_url: string;
  description: string;
  total_pages: number;
  sample_pages_spec?: string;
  is_downloadable: boolean;
  storage_provider: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  file_format: string;
  file_size_bytes: number;
  has_file: boolean;
  has_full_file?: boolean;
  has_sample_file?: boolean;
  files?: EBookFileSummary[];
  entitlements_count: number;
  reading_progress_count?: number;
  published_at: string | null;
  created_at: string;
}

interface EBookDetailDrawerProps {
  book: EBookDetailItem | null;
  onClose: () => void;
  onEdit: (book: EBookDetailItem) => void;
  onUpload: (book: EBookDetailItem) => void;
  onPreview: (book: EBookDetailItem) => void;
  onDuplicate: (book: EBookDetailItem) => void;
  onDeleteFile: (fileId: string, bookTitle: string) => void;
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export default function EBookDetailDrawer({
  book,
  onClose,
  onEdit,
  onUpload,
  onPreview,
  onDuplicate,
  onDeleteFile,
}: EBookDetailDrawerProps) {
  const [copied, setCopied] = React.useState(false);

  if (!book) return null;

  const hasDiscount =
    book.sale_price !== null &&
    book.sale_price > 0 &&
    book.sale_price < book.regular_price;

  const discountPct = hasDiscount
    ? Math.round(((book.regular_price - (book.sale_price || 0)) / book.regular_price) * 100)
    : 0;

  const copyStorefrontUrl = () => {
    const url = `${window.location.origin}/ebooks/${book.slug}`;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full sm:max-w-xl bg-white h-full shadow-2xl flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-5 h-5 text-[#0b836c] shrink-0" />
            <h2 className="text-base font-bold text-gray-900 truncate">
              ই-বুক বিস্তারিত ও ফাইল ইনলাইন
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/60 transition"
            aria-label="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-xs">
          {/* Top Overview Card */}
          <div className="flex gap-4">
            <div className="w-20 h-28 sm:w-24 sm:h-32 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
              <SafeCoverImage
                src={book.cover_image_url}
                alt={book.title}
                className="w-full h-full object-cover"
                iconClassName="w-8 h-8 text-gray-300"
                fallbackClassName="w-full h-full flex items-center justify-center bg-gray-100"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    book.status === "PUBLISHED"
                      ? "bg-emerald-100 text-emerald-800"
                      : book.status === "DRAFT"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {book.status}
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold uppercase font-mono">
                  {(book.file_format || "PDF").toUpperCase()}
                </span>
                {book.is_downloadable ? (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-semibold inline-flex items-center gap-1">
                    <Download className="w-3 h-3" /> ডাউনলোডযোগ্য
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> DRM সুরক্ষিত
                  </span>
                )}
              </div>

              <h3 className="text-base sm:text-lg font-bold text-gray-900 leading-snug">
                {book.title}
              </h3>

              <div className="text-gray-600 space-y-0.5">
                <p>
                  <span className="text-gray-400">লেখক:</span>{" "}
                  <strong className="text-gray-800">{book.author_name}</strong>
                </p>
                <p>
                  <span className="text-gray-400">ক্যাটাগরি:</span>{" "}
                  <strong className="text-gray-800">{book.category_name}</strong>
                </p>
                <p className="font-mono text-[11px] text-gray-500 truncate">
                  Slug: /{book.slug}
                </p>
              </div>
            </div>
          </div>

          {/* Pricing & Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <p className="text-[10px] text-gray-400 font-semibold">বিক্রয় মূল্য</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-base font-bold text-[#0b836c] font-mono">
                  ৳{Number(book.effective_price ?? book.sale_price ?? book.regular_price).toFixed(0)}
                </span>
                {hasDiscount && (
                  <span className="text-[11px] text-gray-400 line-through font-mono">
                    ৳{Number(book.regular_price).toFixed(0)}
                  </span>
                )}
              </div>
              {hasDiscount && (
                <span className="text-[10px] text-rose-600 font-bold">-{discountPct}% ছাড়</span>
              )}
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <p className="text-[10px] text-gray-400 font-semibold">পৃষ্ঠা সংখ্যা</p>
              <p className="text-base font-bold text-gray-900 mt-1 font-mono">
                {book.total_pages || 1}
              </p>
              <span className="text-[10px] text-gray-500">পৃষ্ঠা</span>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <p className="text-[10px] text-gray-400 font-semibold flex items-center gap-1">
                <Users className="w-3 h-3" /> লাইব্রেরি ক্রেতা
              </p>
              <p className="text-base font-bold text-indigo-600 mt-1 font-mono">
                {book.entitlements_count} জন
              </p>
              <span className="text-[10px] text-gray-500">অধিকারপ্রাপ্ত</span>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <p className="text-[10px] text-gray-400 font-semibold flex items-center gap-1">
                <Compass className="w-3 h-3" /> সক্রিয় পাঠক
              </p>
              <p className="text-base font-bold text-amber-600 mt-1 font-mono">
                {book.reading_progress_count ?? 0} জন
              </p>
              <span className="text-[10px] text-gray-500">রিডিং রেকর্ড</span>
            </div>
          </div>

          {/* Storefront Link Copy */}
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-emerald-800 uppercase">স্টোরফ্রন্ট লিংক</p>
              <p className="text-[11px] font-mono text-emerald-700 truncate">
                /ebooks/{book.slug}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={copyStorefrontUrl}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-700 font-semibold hover:bg-emerald-100 transition inline-flex items-center gap-1"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "কপি হয়েছে" : "কপি"}</span>
              </button>
              <a
                href={`/ebooks/${book.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100 transition"
                title="স্টোরফ্রন্টে দেখুন"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Description */}
          {book.description && (
            <div className="space-y-1.5">
              <h4 className="font-bold text-gray-800">বিবরণ (Description)</h4>
              <p className="text-gray-600 leading-relaxed whitespace-pre-line bg-gray-50 p-3 rounded-xl border border-gray-100">
                {book.description}
              </p>
            </div>
          )}

          {/* Attached Files (Django EBookFileInline Parity) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-gray-800 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#0b836c]" />
                সংযুক্ত ফাইলসমূহ ({book.files?.length || 0} টি)
              </h4>
              <button
                type="button"
                onClick={() => onUpload(book)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 transition"
              >
                <Upload className="w-3 h-3" />
                <span>ফাইল যোগ/আপডেট</span>
              </button>
            </div>

            {!book.files || book.files.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 text-amber-800 text-center">
                এখনো কোনো মূল বই বা নমুনা ফাইল যুক্ত করা হয়নি।
              </div>
            ) : (
              <div className="space-y-2">
                {book.files.map((f) => (
                  <div
                    key={f.id}
                    className="p-3 rounded-xl border border-gray-200 bg-white flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            f.is_sample
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {f.is_sample ? "নমুনা প্রিভিউ (Sample)" : "মূল সম্পূর্ণ বই (Full)"}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-mono text-[10px] font-bold">
                          {f.file_format}
                        </span>
                        <span className="text-[10px] text-gray-500 font-mono">
                          {formatBytes(f.file_size_bytes)}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 font-mono truncate flex items-center gap-1">
                        {f.storage_provider === "google_drive" ? (
                          <Cloud className="w-3 h-3 text-blue-500 shrink-0" />
                        ) : (
                          <HardDrive className="w-3 h-3 text-emerald-600 shrink-0" />
                        )}
                        <span className="truncate">{f.file_path_or_id}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteFile(f.id, book.title)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition shrink-0"
                      title="ফাইল রেফারেন্স মুছুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-gray-100 bg-gray-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onDuplicate(book)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-100 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>ড্রাফট কপি</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPreview(book)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#0b836c] bg-[#0b836c]/10 hover:bg-[#0b836c]/20 transition"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Read</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(book);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#0b836c] hover:bg-[#096e5b] transition shadow-xs"
            >
              <Edit className="w-3.5 h-3.5" />
              <span>সম্পাদনা</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
