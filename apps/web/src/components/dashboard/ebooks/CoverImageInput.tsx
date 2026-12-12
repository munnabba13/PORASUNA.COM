"use client";

import React, { useEffect, useState } from "react";
import { Upload, Link2, RefreshCw, Image as ImageIcon } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { SafeCoverImage } from "@/components/catalog/SafeCoverImage";

interface CoverImageInputProps {
  label?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  helperText?: string;
  previewAspect?: "square" | "portrait";
  onError?: (msg: string) => void;
}

export function CoverImageInput({
  label = "কভার / আইকন ইমেজ (কম্পিউটার আপলোড অথবা গুগল ড্রাইভ লিংক)",
  value,
  onChange,
  helperText = "ফাঁকা রাখলে ডিফল্ট আইকন/কভার ব্যবহৃত হবে (সর্বোচ্চ ৫ MB)।",
  previewAspect = "portrait",
  onError,
}: CoverImageInputProps) {
  const [mode, setMode] = useState<"LOCAL" | "DRIVE_LINK">(() =>
    value && !value.includes("/media/") ? "DRIVE_LINK" : "LOCAL"
  );
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    setLocalError("");
    if (value && value.includes("/media/")) {
      setMode("LOCAL");
    } else if (value && !value.includes("/media/")) {
      setMode("DRIVE_LINK");
    }
  }, [value]);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setLocalError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res: any = await apiClient.post("/admin/ebooks/upload-cover", fd, { headers: {} });
      if (res?.success && res?.data?.url) {
        onChange(res.data.url);
      } else {
        const msg = res?.message || "ছবি আপলোড করা যায়নি।";
        setLocalError(msg);
        onError?.(msg);
      }
    } catch (err: any) {
      const msg = err?.message || "ছবি আপলোড ব্যর্থ হয়েছে।";
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setUploading(false);
    }
  };

  const previewSizeClass =
    previewAspect === "square" ? "w-16 h-16" : "w-14 h-20";

  return (
    <div className="p-3 rounded-xl bg-gray-50/70 border border-gray-200 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-bold text-gray-800">
          {label}
        </label>
        <div className="inline-flex rounded-lg bg-gray-200/80 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setMode("LOCAL")}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
              mode === "LOCAL"
                ? "bg-white text-gray-900 shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <Upload className="w-3 h-3" />
            <span>কম্পিউটার আপলোড</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("DRIVE_LINK")}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
              mode === "DRIVE_LINK"
                ? "bg-white text-[#0b836c] shadow-xs"
                : "text-gray-600 hover:text-[#0b836c]"
            }`}
          >
            <Link2 className="w-3 h-3" />
            <span>গুগল ড্রাইভ / লিংক</span>
          </button>
        </div>
      </div>

      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0 space-y-1.5">
          {mode === "LOCAL" ? (
            <div className="space-y-1.5">
              <input
                key="cover-image-file-input"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.gif,.avif,image/*"
                disabled={uploading}
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="w-full text-xs bg-white border border-gray-200 rounded-lg p-1.5 text-gray-700 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-[11px] file:font-semibold file:bg-[#0b836c]/10 file:text-[#0b836c] hover:file:bg-[#0b836c]/20"
              />
              {uploading ? (
                <p className="text-[11px] text-[#0b836c] font-semibold flex items-center gap-1">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>ছবি আপলোড হচ্ছে...</span>
                </p>
              ) : value ? (
                <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-1">
                  <span className="truncate font-mono">{value}</span>
                  <button
                    type="button"
                    onClick={() => onChange("")}
                    className="text-rose-600 hover:underline font-semibold shrink-0"
                  >
                    মুছুন
                  </button>
                </div>
              ) : (
                <p className="text-[10px] text-gray-500">{helperText}</p>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  key="cover-image-url-input"
                  type="text"
                  placeholder="https://drive.google.com/file/d/.../view অথবা সরাসরি ইমেজ URL"
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  className="w-full px-3 py-2 bg-white rounded-lg text-xs border border-gray-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#0b836c]/20 focus:border-[#0b836c]"
                />
                {value && (
                  <button
                    type="button"
                    onClick={() => onChange("")}
                    className="px-2 py-2 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg shrink-0"
                  >
                    মুছুন
                  </button>
                )}
              </div>
              <p className="text-[10px] text-gray-500">
                গুগল ড্রাইভ লিংকের শেয়ারিং অপশন <em>&ldquo;Anyone with the link can view&rdquo;</em> রাখুন। {helperText}
              </p>
            </div>
          )}

          {localError && (
            <p className="text-[11px] text-rose-600 font-semibold">{localError}</p>
          )}
        </div>

        {/* Visual Display / Live Preview */}
        <div
          className={`${previewSizeClass} rounded-xl border border-gray-200 bg-white overflow-hidden shrink-0 shadow-xs flex items-center justify-center`}
          title="লাইভ ভিজ্যুয়াল প্রিভিউ"
        >
          {value ? (
            <SafeCoverImage
              src={value}
              alt="Visual preview"
              className="w-full h-full object-cover"
              iconClassName="w-5 h-5 text-emerald-700/60"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-gray-300 gap-0.5 p-1 text-center">
              <ImageIcon className="w-5 h-5" />
              <span className="text-[9px] font-semibold text-gray-400">প্রিভিউ</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
