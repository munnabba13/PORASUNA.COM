/**
 * PORASUNA Persistent Offline Audio Cache (IndexedDB)
 *
 * Persists synthesized HD Bangla + English TTS MP3 clips locally in IndexedDB
 * so any browser (Chrome, Brave, Firefox, Edge, Safari) can play previously
 * listened or explicitly saved pages even with zero internet connection.
 */

const DB_NAME = "porasuna_offline_audio";
const DB_VERSION = 1;
const STORE_NAME = "clips";
const MAX_STORED_CLIPS = 1200;

export interface OfflineAudioClipRecord {
  cacheKey: string;
  ebookId: string;
  gender: string;
  text: string;
  mimeType: string;
  data: ArrayBuffer;
  byteLength: number;
  savedAt: string;
  lastUsedAt: number;
}

function isAudioCacheSupported(): boolean {
  return typeof window !== "undefined" && Boolean(window.indexedDB);
}

export function buildAudioCacheKey(ebookId: string, gender: string, text: string): string {
  return `${ebookId}::${gender}::${text.trim()}`;
}

function openAudioDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isAudioCacheSupported()) {
      reject(new Error("IndexedDB audio cache unavailable."));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "cacheKey" });
        store.createIndex("by_ebook", "ebookId", { unique: false });
        store.createIndex("by_last_used", "lastUsedAt", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open offline audio cache."));
  });
}

export async function getCachedAudioBlob(
  ebookId: string,
  gender: string,
  text: string
): Promise<Blob | null> {
  if (!ebookId || !text.trim() || !isAudioCacheSupported()) return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openAudioDB();
    const key = buildAudioCacheKey(ebookId, gender, text);
    const rec = await new Promise<OfflineAudioClipRecord | null>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as OfflineAudioClipRecord) || null);
      req.onerror = () => reject(req.error);
    });
    if (!rec || !rec.data || rec.data.byteLength < 64) return null;

    // Best-effort LRU touch without blocking playback
    try {
      const touchTx = db.transaction(STORE_NAME, "readwrite");
      touchTx.objectStore(STORE_NAME).put({ ...rec, lastUsedAt: Date.now() });
    } catch {}

    return new Blob([rec.data], { type: rec.mimeType || "audio/mpeg" });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function putCachedAudioBlob(
  ebookId: string,
  gender: string,
  text: string,
  blob: Blob
): Promise<boolean> {
  const normalized = text.trim();
  if (!ebookId || !normalized || !blob || blob.size < 64 || !isAudioCacheSupported()) {
    return false;
  }
  let db: IDBDatabase | null = null;
  try {
    const buffer = await blob.arrayBuffer();
    db = await openAudioDB();
    const record: OfflineAudioClipRecord = {
      cacheKey: buildAudioCacheKey(ebookId, gender, normalized),
      ebookId,
      gender,
      text: normalized,
      mimeType: blob.type || "audio/mpeg",
      data: buffer,
      byteLength: buffer.byteLength,
      savedAt: new Date().toISOString(),
      lastUsedAt: Date.now(),
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    // Enforce soft LRU cap to keep mobile browser storage healthy
    try {
      const count = await new Promise<number>((resolve, reject) => {
        const tx = db!.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (count > MAX_STORED_CLIPS) {
        const excess = count - MAX_STORED_CLIPS;
        await new Promise<void>((resolve) => {
          const tx = db!.transaction(STORE_NAME, "readwrite");
          const index = tx.objectStore(STORE_NAME).index("by_last_used");
          let deleted = 0;
          const cursorReq = index.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor || deleted >= excess) return;
            cursor.delete();
            deleted += 1;
            cursor.continue();
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    } catch {}

    return true;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

export async function getOfflineAudioStatsForBook(
  ebookId: string
): Promise<{ count: number; totalBytes: number }> {
  if (!ebookId || !isAudioCacheSupported()) return { count: 0, totalBytes: 0 };
  let db: IDBDatabase | null = null;
  try {
    db = await openAudioDB();
    const records = await new Promise<OfflineAudioClipRecord[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).index("by_ebook").getAll(ebookId);
      req.onsuccess = () => resolve((req.result as OfflineAudioClipRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    const totalBytes = records.reduce((sum, r) => sum + (r.byteLength || 0), 0);
    return { count: records.length, totalBytes };
  } catch {
    return { count: 0, totalBytes: 0 };
  } finally {
    db?.close();
  }
}

export async function deleteOfflineAudioForBook(ebookId: string): Promise<void> {
  if (!ebookId || !isAudioCacheSupported()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openAudioDB();
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      const index = tx.objectStore(STORE_NAME).index("by_ebook");
      const cursorReq = index.openKeyCursor(IDBKeyRange.only(ebookId));
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) return;
        tx.objectStore(STORE_NAME).delete(cursor.primaryKey);
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Non-fatal
  } finally {
    db?.close();
  }
}
