"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth-storage";

interface PurchasedBooksContextValue {
  purchasedIds: Set<string>;
  isLoading: boolean;
  isBookPurchased: (ebookId?: string | null) => boolean;
  refreshPurchasedBooks: () => Promise<void>;
}

const PurchasedBooksContext = createContext<PurchasedBooksContextValue>({
  purchasedIds: new Set<string>(),
  isLoading: false,
  isBookPurchased: () => false,
  refreshPurchasedBooks: async () => {},
});

export function PurchasedBooksProvider({ children }: { children: React.ReactNode }) {
  const [purchasedIds, setPurchasedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);

  const refreshPurchasedBooks = useCallback(async () => {
    if (typeof window === "undefined") return;
    const token = getAccessToken();
    if (!token) {
      setPurchasedIds(new Set());
      return;
    }

    setIsLoading(true);
    try {
      const res: any = await apiClient.get("/library");
      if (res?.success && Array.isArray(res.data)) {
        const ids = new Set<string>();
        for (const item of res.data) {
          const id = item?.ebook_id || item?.id;
          if (id) ids.add(String(id));
        }
        setPurchasedIds(ids);
      }
    } catch {
      // Keep existing state on transient errors; authchange handles 401 token removal
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPurchasedBooks();

    const handleRefresh = () => {
      refreshPurchasedBooks();
    };
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key !== null &&
        e.key !== "access_token" &&
        e.key !== "refresh_token" &&
        e.key !== "user_info"
      ) {
        return;
      }
      refreshPurchasedBooks();
    };

    window.addEventListener("authchange", handleRefresh);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("librarychange", handleRefresh);
    return () => {
      window.removeEventListener("authchange", handleRefresh);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("librarychange", handleRefresh);
    };
  }, [refreshPurchasedBooks]);

  const isBookPurchased = useCallback(
    (ebookId?: string | null) => {
      if (!ebookId) return false;
      return purchasedIds.has(String(ebookId));
    },
    [purchasedIds]
  );

  return (
    <PurchasedBooksContext.Provider
      value={{ purchasedIds, isLoading, isBookPurchased, refreshPurchasedBooks }}
    >
      {children}
    </PurchasedBooksContext.Provider>
  );
}

export function usePurchasedBooks() {
  return useContext(PurchasedBooksContext);
}
