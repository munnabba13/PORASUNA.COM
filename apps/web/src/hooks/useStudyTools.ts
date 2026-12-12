'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { apiClient } from '@/lib/api-client';

export interface BookmarkItem {
  id: string;
  ebook_id: string;
  page_number: number;
  title: string;
  snippet: string;
  color: string;
  created_at: string;
}

export type StudyNoteColor = 'yellow' | 'emerald' | 'sky' | 'rose';
export type StudyNoteType = 'highlight' | 'note' | 'flashcard';

export interface StudyNoteItem {
  id: string;
  ebook_id: string;
  page_number: number;
  note_type: StudyNoteType;
  color: StudyNoteColor;
  quote_text: string;
  note_text: string;
  is_mastered: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudyStatsData {
  today_seconds: number;
  streak_days: number;
  total_seconds_last_30d: number;
  total_pages_last_30d: number;
  avg_seconds_per_page: number;
}

export function useStudyTools(ebookId: string, disabled: boolean = false) {
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [studyNotes, setStudyNotes] = useState<StudyNoteItem[]>([]);
  const [studyStats, setStudyStats] = useState<StudyStatsData>({
    today_seconds: 0,
    streak_days: 0,
    total_seconds_last_30d: 0,
    total_pages_last_30d: 0,
    avg_seconds_per_page: 90,
  });
  const [loadingStudy, setLoadingStudy] = useState<boolean>(false);

  const pendingPagesTurnedRef = useRef<number>(0);

  // Load cloud bookmarks, notes & reading stats
  useEffect(() => {
    if (!ebookId || disabled) return;
    let cancelled = false;

    async function loadAll() {
      setLoadingStudy(true);
      try {
        const [bkRes, notesRes, statsRes]: any = await Promise.all([
          apiClient.get(`/ebooks/${ebookId}/bookmarks`).catch(() => null),
          apiClient.get(`/ebooks/${ebookId}/study-notes`).catch(() => null),
          apiClient.get(`/ebooks/${ebookId}/study-stats`).catch(() => null),
        ]);
        if (cancelled) return;
        if (bkRes?.success && Array.isArray(bkRes.data)) {
          setBookmarks(bkRes.data);
        }
        if (notesRes?.success && Array.isArray(notesRes.data)) {
          setStudyNotes(notesRes.data);
        }
        if (statsRes?.success && statsRes.data) {
          setStudyStats(statsRes.data);
        }
      } finally {
        if (!cancelled) setLoadingStudy(false);
      }
    }

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [ebookId, disabled]);

  // Active study heartbeat every 30s (only while tab is visible)
  useEffect(() => {
    if (!ebookId || disabled) return;

    const timer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const turned = pendingPagesTurnedRef.current;
      pendingPagesTurnedRef.current = 0;
      try {
        const res: any = await apiClient.post(`/ebooks/${ebookId}/study-heartbeat`, {
          delta_seconds: 30,
          pages_turned: turned,
        });
        if (res?.success && res.data) {
          setStudyStats(res.data);
        }
      } catch {}
    }, 30000);

    return () => clearInterval(timer);
  }, [ebookId, disabled]);

  const recordPageTurn = useCallback(() => {
    if (!disabled) {
      pendingPagesTurnedRef.current = Math.min(50, pendingPagesTurnedRef.current + 1);
    }
  }, [disabled]);

  const addBookmark = useCallback(
    async (pageNumber: number, title?: string, snippet: string = '', color: string = 'emerald') => {
      if (!ebookId || disabled) return null;
      const res: any = await apiClient.post(`/ebooks/${ebookId}/bookmarks`, {
        page_number: pageNumber,
        title: title?.trim() || `পৃষ্ঠা ${pageNumber}`,
        snippet: snippet.trim(),
        color,
      });
      if (res?.success && res.data) {
        setBookmarks((prev) =>
          [...prev, res.data].sort((a, b) => a.page_number - b.page_number)
        );
        return res.data as BookmarkItem;
      }
      return null;
    },
    [ebookId, disabled]
  );

  const deleteBookmark = useCallback(
    async (bookmarkId: string) => {
      if (!ebookId || disabled) return;
      setBookmarks((prev) => prev.filter((b) => b.id !== bookmarkId));
      await apiClient.delete(`/ebooks/${ebookId}/bookmarks/${bookmarkId}`).catch(() => {});
    },
    [ebookId, disabled]
  );

  const addStudyNote = useCallback(
    async (payload: {
      page_number: number;
      note_type?: StudyNoteType;
      color?: StudyNoteColor;
      quote_text?: string;
      note_text?: string;
    }) => {
      if (!ebookId || disabled) return null;
      const res: any = await apiClient.post(`/ebooks/${ebookId}/study-notes`, payload);
      if (res?.success && res.data) {
        setStudyNotes((prev) =>
          [res.data, ...prev].sort((a, b) => a.page_number - b.page_number)
        );
        return res.data as StudyNoteItem;
      }
      return null;
    },
    [ebookId, disabled]
  );

  const updateStudyNote = useCallback(
    async (
      noteId: string,
      patch: Partial<Pick<StudyNoteItem, 'color' | 'quote_text' | 'note_text' | 'is_mastered'>>
    ) => {
      if (!ebookId || disabled) return null;
      const res: any = await apiClient.patch(`/ebooks/${ebookId}/study-notes/${noteId}`, patch);
      if (res?.success && res.data) {
        setStudyNotes((prev) => prev.map((n) => (n.id === noteId ? res.data : n)));
        return res.data as StudyNoteItem;
      }
      return null;
    },
    [ebookId, disabled]
  );

  const deleteStudyNote = useCallback(
    async (noteId: string) => {
      if (!ebookId || disabled) return;
      setStudyNotes((prev) => prev.filter((n) => n.id !== noteId));
      await apiClient.delete(`/ebooks/${ebookId}/study-notes/${noteId}`).catch(() => {});
    },
    [ebookId, disabled]
  );

  const estimateRemainingMinutes = useCallback(
    (currentPage: number, totalPages: number) => {
      const remainingPages = Math.max(0, totalPages - currentPage);
      if (remainingPages === 0) return 0;
      return Math.max(1, Math.round((remainingPages * (studyStats.avg_seconds_per_page || 90)) / 60));
    },
    [studyStats.avg_seconds_per_page]
  );

  return {
    bookmarks,
    studyNotes,
    studyStats,
    loadingStudy,
    recordPageTurn,
    addBookmark,
    deleteBookmark,
    addStudyNote,
    updateStudyNote,
    deleteStudyNote,
    estimateRemainingMinutes,
  };
}
