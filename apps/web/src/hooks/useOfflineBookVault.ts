"use client";

import { useCallback, useEffect, useState } from "react";
import {
  deleteOfflineBook,
  hasOfflineBook,
  OfflineVaultSummary,
  saveOfflineBook,
} from "@/lib/offline-vault";
import { getDeviceFingerprint } from "@/lib/fingerprint";
import type { ForensicWatermarkMeta } from "@/components/reader/ReaderWatermarkOverlay";

interface UseOfflineBookVaultParams {
  ebookId: string;
  fileId?: string;
  isSample: boolean;
  title: string;
  fileFormat: "pdf" | "html";
}

export function useOfflineBookVault({
  ebookId,
  fileId,
  isSample,
  title,
  fileFormat,
}: UseOfflineBookVaultParams) {
  const [offlineSummary, setOfflineSummary] = useState<OfflineVaultSummary | null>(null);
  const [savingOffline, setSavingOffline] = useState<boolean>(false);
  const [isOfflinePlayback, setIsOfflinePlayback] = useState<boolean>(false);

  const refreshStatus = useCallback(async () => {
    if (!ebookId) return;
    const summary = await hasOfflineBook({ ebookId, fileId, isSample });
    setOfflineSummary(summary);
  }, [ebookId, fileId, isSample]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const saveForOffline = useCallback(
    async (opts: {
      getPlaintextBytes: () => Promise<Uint8Array>;
      readerIdentity?: string;
      forensicMeta?: ForensicWatermarkMeta | null;
      watermarkText?: string;
    }) => {
      if (savingOffline) return;
      setSavingOffline(true);
      try {
        const fingerprint = await getDeviceFingerprint();
        const plaintextBytes = await opts.getPlaintextBytes();
        const summary = await saveOfflineBook({
          ebookId,
          fileId,
          isSample,
          title,
          fileFormat,
          plaintextBytes,
          fingerprint,
          readerIdentity: opts.readerIdentity,
          forensicMeta: opts.forensicMeta,
          watermarkText: opts.watermarkText,
        });
        setOfflineSummary(summary);
      } finally {
        setSavingOffline(false);
      }
    },
    [ebookId, fileId, isSample, title, fileFormat, savingOffline]
  );

  const removeOfflineCopy = useCallback(async () => {
    await deleteOfflineBook({ ebookId, fileId, isSample });
    setOfflineSummary(null);
  }, [ebookId, fileId, isSample]);

  return {
    offlineSummary,
    isSavedOffline: Boolean(offlineSummary),
    savingOffline,
    isOfflinePlayback,
    setIsOfflinePlayback,
    saveForOffline,
    removeOfflineCopy,
    refreshOfflineStatus: refreshStatus,
  };
}
