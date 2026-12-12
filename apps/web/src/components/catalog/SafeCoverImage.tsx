"use client";

import React, { useState, useEffect } from "react";
import { BookOpen } from "lucide-react";
import { resolveCoverImageUrl } from "@/lib/utils";

export interface SafeCoverImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
  iconClassName?: string;
  fallbackClassName?: string;
}

/**
 * Renders book covers safely with Google Drive normalization, `no-referrer` policy,
 * and automatic fallback when external images fail to load.
 */
export function SafeCoverImage({
  src,
  alt,
  className = "h-full w-full object-cover",
  fallback,
  iconClassName = "w-5 h-5 text-emerald-700/60",
  fallbackClassName = "h-full w-full flex items-center justify-center bg-gradient-to-br from-emerald-50 via-teal-50 to-slate-100 text-slate-500 p-2 text-center",
}: SafeCoverImageProps) {
  const [hasError, setHasError] = useState(false);
  const resolvedUrl = resolveCoverImageUrl(src);

  useEffect(() => {
    setHasError(false);
  }, [resolvedUrl]);

  if (!resolvedUrl || hasError) {
    if (fallback) {
      return <>{fallback}</>;
    }
    return (
      <div className={fallbackClassName}>
        <BookOpen className={iconClassName} />
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
