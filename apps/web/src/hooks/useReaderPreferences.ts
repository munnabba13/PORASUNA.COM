"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  DEFAULT_READER_PREFERENCES,
  ReaderPreferencesSnapshot,
  ReaderTheme,
  loadAllSavedReaderPreferences,
  saveReaderPreferencesSnapshot,
  loadFromCloud,
  saveToCloud,
} from "@/components/reader/reader-preferences";
import { getAccessToken } from "@/lib/auth-storage";

export interface UseReaderPreferencesOptions {
  defaultTheme?: ReaderTheme;
  /** Invoked once on mount (with local prefs) and again if cloud profile holds newer prefs. */
  onHydrate?: (prefs: ReaderPreferencesSnapshot, source: "local" | "cloud") => void;
}

/**
 * Dual-layer reader preference sync (instant localStorage + debounced user profile API).
 * Guarantees offline persistence while keeping theme, zoom, speed, and typography synced
 * across desktop and mobile logins.
 */
export function useReaderPreferences(options: UseReaderPreferencesOptions = {}) {
  const { defaultTheme = "dark", onHydrate } = options;

  const [preferences, setPreferences] = useState<ReaderPreferencesSnapshot>(() => ({
    ...DEFAULT_READER_PREFERENCES,
    theme: defaultTheme,
  }));
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const onHydrateRef = useRef(onHydrate);
  onHydrateRef.current = onHydrate;

  const cloudEnabledRef = useRef<boolean>(false);
  const latestEditTsRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPatchRef = useRef<Partial<ReaderPreferencesSnapshot> | null>(null);

  const flushCloudPatch = useCallback(async () => {
    const patch = pendingPatchRef.current;
    if (!patch || !cloudEnabledRef.current) return;
    pendingPatchRef.current = null;

    setIsSyncing(true);
    try {
      const updated = await saveToCloud(patch);
      if (updated) {
        setPreferences(updated);
        saveReaderPreferencesSnapshot(updated);
      }
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const flushKeepalive = useCallback(() => {
    const patch = pendingPatchRef.current;
    if (!patch || !cloudEnabledRef.current || typeof window === "undefined") return;
    pendingPatchRef.current = null;

    const endpoint = `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"}/reader/preferences`;
    const body = JSON.stringify(patch);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    try {
      const token = getAccessToken();
      if (token) headers["Authorization"] = `Bearer ${token}`;
    } catch {}

    try {
      fetch(endpoint, {
        method: "POST",
        headers,
        body,
        keepalive: true,
        credentials: "include",
      });
    } catch {}
  }, []);

  // 1. Hydrate synchronously from localStorage, then reconcile with user profile API
  useEffect(() => {
    let cancelled = false;
    const localSnapshot = loadAllSavedReaderPreferences(defaultTheme);
    setPreferences(localSnapshot);
    onHydrateRef.current?.(localSnapshot, "local");

    async function reconcileCloud() {
      const cloudSnapshot = await loadFromCloud(defaultTheme);
      if (cancelled || !cloudSnapshot) return;

      cloudEnabledRef.current = true;
      const effectiveLocalTs = latestEditTsRef.current ?? localSnapshot.updatedAt;
      const cloudTs = cloudSnapshot.updatedAt;

      // Server wins when strictly newer OR when local device has no explicit user modifications yet
      if (cloudTs !== null && (effectiveLocalTs === null || cloudTs >= effectiveLocalTs)) {
        setPreferences(cloudSnapshot);
        saveReaderPreferencesSnapshot(cloudSnapshot);
        onHydrateRef.current?.(cloudSnapshot, "cloud");
      } else if (effectiveLocalTs !== null && (cloudTs === null || effectiveLocalTs > cloudTs)) {
        // Local has newer offline/early tweaks -> push up to profile seamlessly
        const currentLocal = loadAllSavedReaderPreferences(defaultTheme);
        const { updatedAt: _omit, ...rest } = currentLocal;
        const pushed = await saveToCloud({ ...rest, updatedAt: effectiveLocalTs });
        if (!cancelled && pushed) {
          setPreferences(pushed);
          saveReaderPreferencesSnapshot(pushed);
        }
      }

      // Flush any edits the user already made while cloud reconciliation was in flight
      if (!cancelled && pendingPatchRef.current) {
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        flushCloudPatch();
      }
    }

    reconcileCloud();

    return () => {
      cancelled = true;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [defaultTheme, flushCloudPatch]);

  // Flush queued changes before tab close / navigation
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleBeforeUnload = () => flushKeepalive();
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      flushKeepalive();
    };
  }, [flushKeepalive]);

  /**
   * Immediately updates localStorage + local hook state and schedules a debounced
   * profile sync PATCH (merging rapid slider adjustments into a single API request).
   */
  const updatePreference = useCallback(
    (patch: Partial<ReaderPreferencesSnapshot>) => {
      const now = Date.now();
      latestEditTsRef.current = now;
      const stampedPatch: Partial<ReaderPreferencesSnapshot> = { ...patch, updatedAt: now };

      saveReaderPreferencesSnapshot(stampedPatch);
      setPreferences((prev) => ({ ...prev, ...stampedPatch }));

      pendingPatchRef.current = {
        ...(pendingPatchRef.current || {}),
        ...stampedPatch,
      };

      if (!cloudEnabledRef.current) return;

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        flushCloudPatch();
      }, 900);
    },
    [flushCloudPatch]
  );

  return {
    preferences,
    updatePreference,
    isSyncing,
  };
}
