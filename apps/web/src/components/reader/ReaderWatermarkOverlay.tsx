"use client";

import React from "react";
import type { ReaderTheme } from "./reader-preferences";

export interface ForensicWatermarkMeta {
  buyer_name?: string;
  buyer_contact?: string;
  order_id?: string | null;
  order_number?: string | null;
  file_id?: string | null;
  issued_at?: string;
  is_admin_preview?: boolean;
}

interface ReaderWatermarkOverlayProps {
  watermarkText?: string;
  readerIdentity?: string;
  forensicMeta?: ForensicWatermarkMeta | null;
  isOffline?: boolean;
  theme?: ReaderTheme;
}

/**
 * Clean DRM mode: visual watermarks are intentionally disabled per user preference
 * while retaining full session cryptography, device locking, and capture shields.
 */
export const ReaderWatermarkOverlay: React.FC<ReaderWatermarkOverlayProps> = () => null;
