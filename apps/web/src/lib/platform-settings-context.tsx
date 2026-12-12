"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";

const CMS_CHANNEL_NAME = "porasuna_cms_settings";
const CMS_STORAGE_KEY = "porasuna_cms_updated_at";

let inFlightSettingsRequest: Promise<Record<string, any> | null> | null = null;
let lastFetchedAt = 0;
let lastFetchedData: Record<string, any> | null = null;

export interface PlatformSettingsContextValue {
  settings: Record<string, any>;
  loading: boolean;
  loaded: boolean;
  refreshSettings: () => Promise<Record<string, any>>;
}

const PlatformSettingsContext = createContext<PlatformSettingsContextValue>({
  settings: {},
  loading: true,
  loaded: false,
  refreshSettings: async () => ({}),
});

/**
 * Broadcasts a setting update across same-tab and cross-tab consumers
 * so storefront views immediately revalidate with `cache: "no-store"`.
 */
export function notifyPlatformSettingsUpdated() {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event("platform-settings-updated"));
  } catch {}
  try {
    localStorage.setItem(CMS_STORAGE_KEY, String(Date.now()));
  } catch {}
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(CMS_CHANNEL_NAME);
      ch.postMessage({ type: "updated", ts: Date.now() });
      ch.close();
    }
  } catch {}
}

export function PlatformSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [loaded, setLoaded] = useState<boolean>(false);

  const refreshSettings = useCallback(async (force = false) => {
    try {
      const now = Date.now();
      if (!force && lastFetchedData && now - lastFetchedAt < 1000) {
        setSettings(lastFetchedData);
        setLoaded(true);
        return lastFetchedData;
      }

      if (force || !inFlightSettingsRequest) {
        inFlightSettingsRequest = apiClient
          .get("/public/settings", { cache: "no-store" })
          .then((res: any) => {
            if (res?.success && res.data && typeof res.data === "object") {
              lastFetchedData = res.data;
              lastFetchedAt = Date.now();
              return res.data as Record<string, any>;
            }
            return null;
          })
          .finally(() => {
            inFlightSettingsRequest = null;
          });
      }

      const data = await inFlightSettingsRequest;
      if (data) {
        setSettings(data);
        setLoaded(true);
        return data;
      }
    } catch (err) {
      console.warn("Could not load platform settings:", err);
    } finally {
      setLoading(false);
    }
    return {};
  }, []);

  useEffect(() => {
    refreshSettings(false);

    if (typeof window === "undefined") return;

    const handleRefresh = () => {
      refreshSettings(true);
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === CMS_STORAGE_KEY) {
        refreshSettings(true);
      }
    };

    window.addEventListener("platform-settings-updated", handleRefresh);
    window.addEventListener("storage", handleStorage);

    let channel: BroadcastChannel | null = null;
    try {
      if ("BroadcastChannel" in window) {
        channel = new BroadcastChannel(CMS_CHANNEL_NAME);
        channel.onmessage = () => {
          refreshSettings(true);
        };
      }
    } catch {}

    return () => {
      window.removeEventListener("platform-settings-updated", handleRefresh);
      window.removeEventListener("storage", handleStorage);
      if (channel) {
        channel.close();
      }
    };
  }, [refreshSettings]);

  return (
    <PlatformSettingsContext.Provider value={{ settings, loading, loaded, refreshSettings }}>
      {children}
    </PlatformSettingsContext.Provider>
  );
}

export function usePlatformSettings() {
  return useContext(PlatformSettingsContext);
}
