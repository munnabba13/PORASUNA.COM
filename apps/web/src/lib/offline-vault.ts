/**
 * PORASUNA Offline Encrypted Book Vault (IndexedDB + WebCrypto AES-256-GCM)
 *
 * Encrypts downloaded HTML & PDF e-books in IndexedDB using PBKDF2-derived
 * 256-bit AES-GCM keys bound to the user's browser device fingerprint.
 * Also provides WebCrypto decryption for the backend's ephemeral AES-256-GCM
 * cipher-stream envelopes.
 */

import type { ForensicWatermarkMeta } from "@/components/reader/ReaderWatermarkOverlay";

const DB_NAME = "porasuna_offline_vault";
const DB_VERSION = 1;
const STORE_NAME = "books";

export interface ServerCipherEnvelope {
  alg: string;
  iv_b64: string;
  aad_b64: string;
  payload_b64: string;
  file_id?: string;
  file_format?: string;
  is_sample?: boolean;
  sha256_hash?: string;
  byte_length?: number;
}

export interface OfflineVaultRecord {
  vaultKey: string;
  ebookId: string;
  fileId: string | null;
  isSample: boolean;
  title: string;
  fileFormat: "pdf" | "html";
  savedAt: string;
  byteLength: number;
  saltB64: string;
  ivB64: string;
  ciphertext: ArrayBuffer;
  readerIdentity: string;
  forensicMeta: ForensicWatermarkMeta | null;
  watermarkText: string;
}

export interface OfflineVaultSummary {
  vaultKey: string;
  ebookId: string;
  fileId: string | null;
  isSample: boolean;
  title: string;
  fileFormat: "pdf" | "html";
  savedAt: string;
  byteLength: number;
}

export interface DecryptedOfflineBook {
  vaultKey: string;
  ebookId: string;
  fileId: string | null;
  isSample: boolean;
  title: string;
  fileFormat: "pdf" | "html";
  savedAt: string;
  bytes: Uint8Array;
  readerIdentity: string;
  forensicMeta: ForensicWatermarkMeta | null;
  watermarkText: string;
}

export function base64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const len = binary.length;
  const buf = new ArrayBuffer(len);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(""));
}

function toExactArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

function isVaultSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.indexedDB) &&
    Boolean(window.crypto?.subtle)
  );
}

export function buildVaultKey(ebookId: string, fileId?: string | null, isSample = false): string {
  return `${ebookId}::${fileId || "default"}::${isSample ? "sample" : "full"}`;
}

const OFFLINE_OPT_OUT_KEY = "porasuna_offline_opt_out_v1";

function readOptOutSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(OFFLINE_OPT_OUT_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === "string")) : new Set();
  } catch {
    return new Set();
  }
}

function writeOptOutSet(next: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OFFLINE_OPT_OUT_KEY, JSON.stringify(Array.from(next)));
  } catch {
    // Non-fatal in private browsing / restricted storage.
  }
}

function optOutToken(ebookId: string, isSample = false): string {
  return `${ebookId}::${isSample ? "sample" : "full"}`;
}

export function isOfflineBookOptedOut(ebookId: string, isSample = false): boolean {
  if (!ebookId) return false;
  return readOptOutSet().has(optOutToken(ebookId, isSample));
}

export function markOfflineBookOptedOut(ebookId: string, isSample = false): void {
  if (!ebookId) return;
  const set = readOptOutSet();
  set.add(optOutToken(ebookId, isSample));
  writeOptOutSet(set);
}

export function clearOfflineBookOptOut(ebookId: string, isSample = false): void {
  if (!ebookId) return;
  const set = readOptOutSet();
  if (set.delete(optOutToken(ebookId, isSample))) {
    writeOptOutSet(set);
  }
}

/**
 * Best-effort request for persistent browser storage so mobile browsers
 * (Chrome, Brave, Safari) do not silently evict saved offline books.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    if (navigator.storage.persisted && (await navigator.storage.persisted())) {
      return true;
    }
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isVaultSupported()) {
      reject(new Error("Offline encrypted storage is not supported in this browser."));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "vaultKey" });
        store.createIndex("by_ebook", "ebookId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB offline vault."));
  });
}

async function deriveOfflineVaultKey(
  fingerprint: string,
  salt: Uint8Array<ArrayBuffer>,
  usage: "encrypt" | "decrypt"
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(`${fingerprint}:porasuna-offline-vault-v1`),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    [usage]
  );
}

/**
 * Decrypts a backend `/cipher-stream` AES-256-GCM envelope using the session's
 * ephemeral 256-bit key in memory.
 */
export async function decryptServerCipherEnvelope(
  cipherKeyB64: string,
  envelope: ServerCipherEnvelope
): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    throw new Error("WebCrypto AES-GCM decryption is unavailable in this environment.");
  }
  const keyBytes = base64ToUint8Array(cipherKeyB64);
  const ivBytes = base64ToUint8Array(envelope.iv_b64);
  const aadBytes = envelope.aad_b64 ? base64ToUint8Array(envelope.aad_b64) : new Uint8Array(new ArrayBuffer(0));
  const payloadBytes = base64ToUint8Array(envelope.payload_b64);

  const cryptoKey = await window.crypto.subtle.importKey(
    "raw",
    keyBytes.buffer,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: ivBytes,
      additionalData: aadBytes,
    },
    cryptoKey,
    payloadBytes
  );
  return new Uint8Array(decryptedBuffer);
}

export async function saveOfflineBook(params: {
  ebookId: string;
  fileId?: string | null;
  isSample?: boolean;
  title: string;
  fileFormat: "pdf" | "html";
  plaintextBytes: Uint8Array;
  fingerprint: string;
  readerIdentity?: string;
  forensicMeta?: ForensicWatermarkMeta | null;
  watermarkText?: string;
}): Promise<OfflineVaultSummary> {
  if (!isVaultSupported()) {
    throw new Error("আপনার ব্রাউজারে অফলাইন ইন-অ্যাপ এনক্রিপ্টেড সেভ সমর্থিত নয়।");
  }

  const isSample = Boolean(params.isSample);
  const vaultKey = buildVaultKey(params.ebookId, params.fileId, isSample);
  const saltBuf = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuf);
  window.crypto.getRandomValues(salt);

  const ivBuf = new ArrayBuffer(12);
  const iv = new Uint8Array(ivBuf);
  window.crypto.getRandomValues(iv);

  const aesKey = await deriveOfflineVaultKey(params.fingerprint, salt, "encrypt");
  const aad = new TextEncoder().encode(`${vaultKey}:${params.fingerprint}`);
  const ciphertext = await window.crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: aad,
    },
    aesKey,
    toExactArrayBuffer(params.plaintextBytes)
  );

  const record: OfflineVaultRecord = {
    vaultKey,
    ebookId: params.ebookId,
    fileId: params.fileId || null,
    isSample,
    title: params.title,
    fileFormat: params.fileFormat,
    savedAt: new Date().toISOString(),
    byteLength: params.plaintextBytes.byteLength,
    saltB64: uint8ArrayToBase64(salt),
    ivB64: uint8ArrayToBase64(iv),
    ciphertext,
    readerIdentity: params.readerIdentity || "",
    forensicMeta: params.forensicMeta || null,
    watermarkText: params.watermarkText || "PORASUNA.COM SECURE DRM",
  };

  const db = await openVaultDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("Failed to store encrypted offline book."));
    });
  } finally {
    db.close();
  }

  return {
    vaultKey: record.vaultKey,
    ebookId: record.ebookId,
    fileId: record.fileId,
    isSample: record.isSample,
    title: record.title,
    fileFormat: record.fileFormat,
    savedAt: record.savedAt,
    byteLength: record.byteLength,
  };
}

async function readRecordFromVault(
  ebookId: string,
  fileId?: string | null,
  isSample = false
): Promise<OfflineVaultRecord | null> {
  if (!isVaultSupported()) return null;
  const db = await openVaultDB();
  try {
    const exactKey = buildVaultKey(ebookId, fileId, isSample);
    const exact = await new Promise<OfflineVaultRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(exactKey);
      req.onsuccess = () => resolve((req.result as OfflineVaultRecord) || null);
      req.onerror = () => reject(req.error);
    });
    if (exact) return exact;

    // Fallback: match by ebookId + isSample when caller did not know fileId while offline
    const allForBook = await new Promise<OfflineVaultRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const index = tx.objectStore(STORE_NAME).index("by_ebook");
      const req = index.getAll(ebookId);
      req.onsuccess = () => resolve((req.result as OfflineVaultRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    return (
      allForBook.find((r) => Boolean(r.isSample) === Boolean(isSample)) ||
      (fileId ? null : allForBook[0] || null)
    );
  } finally {
    db.close();
  }
}

export async function getOfflineBook(params: {
  ebookId: string;
  fileId?: string | null;
  isSample?: boolean;
  fingerprint: string;
}): Promise<DecryptedOfflineBook | null> {
  const record = await readRecordFromVault(params.ebookId, params.fileId, Boolean(params.isSample));
  if (!record) return null;

  const salt = base64ToUint8Array(record.saltB64);
  const iv = base64ToUint8Array(record.ivB64);
  const aesKey = await deriveOfflineVaultKey(params.fingerprint, salt, "decrypt");
  const aad = new TextEncoder().encode(`${record.vaultKey}:${params.fingerprint}`);

  const plainBuffer = await window.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: aad,
    },
    aesKey,
    record.ciphertext
  );

  return {
    vaultKey: record.vaultKey,
    ebookId: record.ebookId,
    fileId: record.fileId,
    isSample: record.isSample,
    title: record.title,
    fileFormat: record.fileFormat,
    savedAt: record.savedAt,
    bytes: new Uint8Array(plainBuffer),
    readerIdentity: record.readerIdentity,
    forensicMeta: record.forensicMeta,
    watermarkText: record.watermarkText,
  };
}

export async function hasOfflineBook(params: {
  ebookId: string;
  fileId?: string | null;
  isSample?: boolean;
}): Promise<OfflineVaultSummary | null> {
  try {
    const rec = await readRecordFromVault(params.ebookId, params.fileId, Boolean(params.isSample));
    if (!rec) return null;
    return {
      vaultKey: rec.vaultKey,
      ebookId: rec.ebookId,
      fileId: rec.fileId,
      isSample: rec.isSample,
      title: rec.title,
      fileFormat: rec.fileFormat,
      savedAt: rec.savedAt,
      byteLength: rec.byteLength,
    };
  } catch {
    return null;
  }
}

export async function deleteOfflineBook(params: {
  ebookId: string;
  fileId?: string | null;
  isSample?: boolean;
}): Promise<void> {
  if (!isVaultSupported()) return;
  const rec = await readRecordFromVault(params.ebookId, params.fileId, Boolean(params.isSample));
  if (!rec) return;
  const db = await openVaultDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(rec.vaultKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function listOfflineBooks(): Promise<OfflineVaultSummary[]> {
  if (!isVaultSupported()) return [];
  const db = await openVaultDB();
  try {
    const records = await new Promise<OfflineVaultRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineVaultRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    return records.map((r) => ({
      vaultKey: r.vaultKey,
      ebookId: r.ebookId,
      fileId: r.fileId,
      isSample: r.isSample,
      title: r.title,
      fileFormat: r.fileFormat,
      savedAt: r.savedAt,
      byteLength: r.byteLength,
    }));
  } finally {
    db.close();
  }
}
