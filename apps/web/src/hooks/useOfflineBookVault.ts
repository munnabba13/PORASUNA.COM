"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearOfflineBookOptOut,
  deleteOfflineBook,
  hasOfflineBook,
  isOfflineBookOptedOut,
  markOfflineBookOptedOut,
  OfflineVaultSummary,
  requestPersistentStorage,
  saveOfflineBook,
} from "@/lib/offline-vault";
import { deleteOfflineAudioForBook } from "@/lib/offline-audio-cache";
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
  const autoSaveInFlightRef = useRef<boolean>(false);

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
        clearOfflineBookOptOut(ebookId, isSample);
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
        void requestPersistentStorage();
      } finally {
        setSavingOffline(false);
      }
    },
    [ebookId, fileId, isSample, title, fileFormat, savingOffline]
  );

  /**
   * Automatically encrypts and saves the book on first online load unless the
   * user has already saved it or explicitly deleted the offline copy.
   */
  const ensureAutoSaved = useCallback(
    async (opts: {
      getPlaintextBytes: () => Promise<Uint8Array>;
      fileIdOverride?: string;
      titleOverride?: string;
      readerIdentity?: string;
      forensicMeta?: ForensicWatermarkMeta | null;
      watermarkText?: string;
      fingerprint?: string;
    }) => {
      if (!ebookId || isSample || autoSaveInFlightRef.current) return;
      if (isOfflineBookOptedOut(ebookId, isSample)) return;

      autoSaveInFlightRef.current = true;
      try {
        const effectiveFileId = opts.fileIdOverride || fileId;
        const existing = await hasOfflineBook({
          ebookId,
          fileId: effectiveFileId,
          isSample,
        });
        if (existing) {
          setOfflineSummary(existing);
          void requestPersistentStorage();
          return;
        }

        setSavingOffline(true);
        const fp = opts.fingerprint || (await getDeviceFingerprint());
        const plaintextBytes = await opts.getPlaintextBytes();
        if (!plaintextBytes || plaintextBytes.byteLength === 0) return;

        // Re-check opt-out in case the user removed the copy while bytes were fetched.
        if (isOfflineBookOptedOut(ebookId, isSample)) return;

        const summary = await saveOfflineBook({
          ebookId,
          fileId: effectiveFileId,
          isSample,
          title: opts.titleOverride || title,
          fileFormat,
          plaintextBytes,
          fingerprint: fp,
          readerIdentity: opts.readerIdentity,
          forensicMeta: opts.forensicMeta,
          watermarkText: opts.watermarkText,
        });
        setOfflineSummary(summary);
        void requestPersistentStorage();
      } catch (err) {
        console.warn("Background offline auto-save skipped:", err);
      } finally {
        setSavingOffline(false);
        autoSaveInFlightRef.current = false;
      }
    },
    [ebookId, fileId, isSample, title, fileFormat]
  );

  const removeOfflineCopy = useCallback(async () => {
    markOfflineBookOptedOut(ebookId, isSample);
    await deleteOfflineBook({ ebookId, fileId, isSample });
    if (!isSample) {
      await deleteOfflineAudioForBook(ebookId);
    }
    setOfflineSummary(null);
  }, [ebookId, fileId, isSample]);

  return {
    offlineSummary,
    isSavedOffline: Boolean(offlineSummary),
    savingOffline,
    isOfflinePlayback,
    setIsOfflinePlayback,
    saveForOffline,
    ensureAutoSaved,
    removeOfflineCopy,
    refreshOfflineStatus: refreshStatus,
  };
}
