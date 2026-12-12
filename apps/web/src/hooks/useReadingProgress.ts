'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { apiClient } from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { getDeviceName } from '@/lib/fingerprint';

export interface ReadingProgressData {
  ebook_id: string;
  last_read_page: number;
  total_pages: number;
  scroll_offset_ratio: number;
  reading_percentage: number;
  last_device_name?: string | null;
  last_synced_at?: string | null;
}

export interface UseReadingProgressOptions {
  ebookId: string;
  initialTotalPages?: number;
  disabled?: boolean;
  onInitialPageLoaded?: (page: number, scrollRatio?: number) => void;
}

export function useReadingProgress({
  ebookId,
  initialTotalPages = 1,
  disabled = false,
  onInitialPageLoaded,
}: UseReadingProgressOptions) {
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(initialTotalPages);
  const [scrollRatio, setScrollRatio] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isFirstMountRef = useRef<boolean>(true);
  const pendingSyncRef = useRef<{ page: number; total: number; ratio: number } | null>(null);
  const totalPagesRef = useRef<number>(totalPages);
  totalPagesRef.current = totalPages;

  // 1. On book open: Fetch progress from GET /api/v1/ebooks/{id}/reading-progress. Jump directly to last_read_page.
  useEffect(() => {
    let isCancelled = false;

    async function fetchInitialProgress() {
      if (typeof window !== "undefined" && !getAccessToken()) {
        if (!isCancelled) {
          setIsLoading(false);
          isFirstMountRef.current = false;
        }
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        const res: any = await apiClient.get(`/ebooks/${ebookId}/reading-progress`);
        if (!isCancelled && res.success && res.data) {
          const data = res.data;
          const initialPage = data.last_read_page || 1;
          const total = data.total_pages || initialTotalPages;
          setCurrentPage(initialPage);
          if (total > 1) {
            setTotalPages(total);
          }
          if (data.scroll_offset_ratio !== undefined) {
            setScrollRatio(Number(data.scroll_offset_ratio));
          }
          if (onInitialPageLoaded) {
            onInitialPageLoaded(initialPage, Number(data.scroll_offset_ratio || 0));
          }
        }
      } catch (err: any) {
        console.warn('Could not sync initial reading progress from server:', err);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
          isFirstMountRef.current = false;
        }
      }
    }

    if (ebookId && !disabled) {
      fetchInitialProgress();
    } else {
      setIsLoading(false);
      isFirstMountRef.current = false;
    }

    return () => {
      isCancelled = true;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [ebookId]);

  // 2. Dispatch progress sync to backend
  const syncProgress = useCallback(
    async (page: number, total: number, ratio: number = 0) => {
      if (!ebookId || disabled) return;
      if (typeof window !== "undefined" && !getAccessToken()) return;
      setIsSyncing(true);
      try {
        const deviceName = getDeviceName();
        const percentage = Math.min(
          100,
          Math.max(0, parseFloat(((page / Math.max(total, 1)) * 100).toFixed(2)))
        );
        await apiClient.post(`/ebooks/${ebookId}/reading-progress`, {
          last_read_page: page,
          page_number: page,
          total_pages: total,
          scroll_offset_ratio: ratio,
          reading_percentage: percentage,
          device_name: deviceName,
        });
        pendingSyncRef.current = null;
      } catch (err: any) {
        if (err?.status !== 401) {
          console.warn('Could not save reading progress:', err?.message || err);
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [ebookId, disabled]
  );

  // Flush pending debounced progress on beforeunload or unmount to guarantee zero data loss
  const flushPendingSync = useCallback(() => {
    if (pendingSyncRef.current && ebookId && !disabled) {
      const { page, total, ratio } = pendingSyncRef.current;
      const deviceName = getDeviceName();
      const percentage = Math.min(
        100,
        Math.max(0, parseFloat(((page / Math.max(total, 1)) * 100).toFixed(2)))
      );
      const payload = JSON.stringify({
        last_read_page: page,
        page_number: page,
        total_pages: total,
        scroll_offset_ratio: ratio,
        reading_percentage: percentage,
        device_name: deviceName,
      });

      const endpoint = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'}/ebooks/${ebookId}/reading-progress`;
      let bearerToken: string | null = null;
      try {
        if (typeof window !== 'undefined') {
          bearerToken = getAccessToken();
        }
      } catch {}

      if (bearerToken) {
        try {
          fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${bearerToken}`,
            },
            body: payload,
            keepalive: true,
            credentials: 'include',
          });
        } catch {}
      }
      pendingSyncRef.current = null;
    }
  }, [ebookId, disabled]);

  // Hook beforeunload to flush sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleBeforeUnload = () => {
      flushPendingSync();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushPendingSync();
    };
  }, [flushPendingSync]);

  // 3. On page change: Debounce (500ms) and dispatch POST /api/v1/ebooks/{id}/reading-progress
  const updatePage = useCallback(
    (newPage: number, newTotalPages?: number, newRatio: number = 0) => {
      const targetTotal = newTotalPages || totalPagesRef.current;
      const boundedPage = Math.max(1, Math.min(newPage, targetTotal));

      setCurrentPage(boundedPage);
      if (newTotalPages && newTotalPages !== totalPagesRef.current) {
        setTotalPages(newTotalPages);
        totalPagesRef.current = newTotalPages;
      }
      setScrollRatio(newRatio);

      // Track pending sync state
      pendingSyncRef.current = disabled ? null : { page: boundedPage, total: targetTotal, ratio: newRatio };

      // Avoid auto-syncing during initial mount before server fetch or in sample preview mode
      if (isFirstMountRef.current || disabled) return;

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        syncProgress(boundedPage, targetTotal, newRatio);
      }, 500);
    },
    [totalPages, syncProgress]
  );

  const readingPercentage = Math.min(
    100,
    Math.max(0, Math.round((currentPage / Math.max(totalPages, 1)) * 100))
  );

  return {
    currentPage,
    setCurrentPage: updatePage,
    totalPages,
    setTotalPages,
    scrollRatio,
    setScrollRatio,
    readingPercentage,
    isLoading,
    isSyncing,
    error,
    syncProgress,
  };
}
