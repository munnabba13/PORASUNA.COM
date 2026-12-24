import { apiClient } from "@/lib/api-client";
import { decryptServerCipherEnvelope, ServerCipherEnvelope } from "@/lib/offline-vault";
import type { ForensicWatermarkMeta } from "./ReaderWatermarkOverlay";

export interface ReaderSessionInfo {
  streamUrl: string;
  cipherStreamUrl?: string;
  cipherKey?: string;
  streamToken?: string;
  fileId?: string;
  fileFormat?: string;
  isSample: boolean;
  isDownloadable: boolean;
  readerIdentity: string;
  forensicMeta: ForensicWatermarkMeta | null;
}

export function resolveBackendOriginUrl(relativePath: string): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
  const baseUrl = apiUrl.replace(/\/api\/v1\/?$/, "");
  if (relativePath.startsWith("http://") || relativePath.startsWith("https://")) {
    return relativePath;
  }
  return `${baseUrl}${relativePath.startsWith("/") ? relativePath : `/${relativePath}`}`;
}

/**
 * Acquires a signed reader stream token + ephemeral AES-256-GCM session key
 * via either the strict admin preview route or the regular user read-token route.
 */
export async function acquireReaderSession(params: {
  ebookId: string;
  fileId?: string;
  isSample?: boolean;
  isAdminPreview?: boolean;
  fingerprint: string;
}): Promise<ReaderSessionInfo> {
  const { ebookId, fileId, isSample = false, isAdminPreview = false, fingerprint } = params;

  if (isSample && !isAdminPreview && !fileId) {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
    return {
      streamUrl: `${apiUrl}/ebooks/${ebookId}/sample-stream`,
      isSample: true,
      isDownloadable: false,
      readerIdentity: "FREE SAMPLE PREVIEW",
      forensicMeta: null,
    };
  }

  try {
    let tokenRes: any;
    if (isAdminPreview && fileId) {
      tokenRes = await apiClient.get<any>(
        `/admin/files/${encodeURIComponent(fileId)}/preview-token`,
        { deviceFingerprint: fingerprint }
      );
    } else {
      const tokenParams = new URLSearchParams();
      if (fileId) tokenParams.set("file_id", fileId);
      if (isSample) tokenParams.set("is_sample", "true");
      const tokenQuery = tokenParams.toString();
      tokenRes = await apiClient.get<any>(
        `/ebooks/${ebookId}/read-token${tokenQuery ? `?${tokenQuery}` : ""}`,
        { deviceFingerprint: fingerprint }
      );
    }

    if (tokenRes?.success && tokenRes?.data?.stream_url) {
      const d = tokenRes.data;
      return {
        streamUrl: resolveBackendOriginUrl(d.stream_url),
        cipherStreamUrl: d.cipher_stream_url ? resolveBackendOriginUrl(d.cipher_stream_url) : undefined,
        cipherKey: d.cipher_key || undefined,
        streamToken: d.stream_token || undefined,
        fileId: d.file_id || fileId,
        fileFormat: d.file_format ? String(d.file_format).toLowerCase() : undefined,
        isSample: d.is_sample !== undefined ? Boolean(d.is_sample) : isSample,
        isDownloadable: Boolean(d.is_downloadable) && !(d.is_sample ?? isSample),
        readerIdentity: d.reader_identity ? String(d.reader_identity) : "",
        forensicMeta: d.forensic_meta || null,
      };
    }
    throw new Error("ডকুমেন্ট অ্যাক্সেস টোকেন পাওয়া যায়নি।");
  } catch (err: any) {
    if (isSample && !isAdminPreview) {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
      const qs = fileId ? `?file_id=${encodeURIComponent(fileId)}` : "";
      return {
        streamUrl: `${apiUrl}/ebooks/${ebookId}/sample-stream${qs}`,
        isSample: true,
        isDownloadable: false,
        readerIdentity: "FREE SAMPLE PREVIEW",
        forensicMeta: null,
      };
    }
    throw err;
  }
}

export interface BookLoadProgressInfo {
  loadedBytes: number;
  totalBytes: number;
  percent: number | null;
  phase: "download" | "decrypt";
}

async function readResponseTextWithProgress(
  res: Response,
  onProgress?: (info: BookLoadProgressInfo) => void
): Promise<string> {
  const totalBytes = parseInt(res.headers.get("content-length") || "0", 10) || 0;
  if (!res.body || typeof res.body.getReader !== "function") {
    return res.text();
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loadedBytes += value.byteLength;
      onProgress?.({
        loadedBytes,
        totalBytes,
        percent: totalBytes > 0 ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100)) : null,
        phase: "download",
      });
    }
  }
  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8").decode(merged);
}

async function readResponseBytesWithProgress(
  res: Response,
  onProgress?: (info: BookLoadProgressInfo) => void
): Promise<Uint8Array<ArrayBuffer>> {
  const totalBytes = parseInt(res.headers.get("content-length") || "0", 10) || 0;
  if (!res.body || typeof res.body.getReader !== "function") {
    const ab = await res.arrayBuffer();
    return new Uint8Array(ab);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loadedBytes += value.byteLength;
      onProgress?.({
        loadedBytes,
        totalBytes,
        percent: totalBytes > 0 ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100)) : null,
        phase: "download",
      });
    }
  }
  const merged = new Uint8Array(new ArrayBuffer(loadedBytes));
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

/**
 * Fetches AES-256-GCM encrypted payload when available and decrypts in memory
 * via WebCrypto (zero plaintext transport). Falls back to authenticated streamUrl
 * for public sample streams.
 */
export async function fetchDecryptedBookBytes(
  session: ReaderSessionInfo,
  fingerprint: string,
  onProgress?: (info: BookLoadProgressInfo) => void
): Promise<Uint8Array<ArrayBuffer>> {
  if (session.cipherStreamUrl && session.cipherKey) {
    const res = await fetch(session.cipherStreamUrl, {
      credentials: "include",
      headers: {
        "X-Device-Fingerprint": fingerprint,
      },
    });
    if (res.ok) {
      const text = await readResponseTextWithProgress(res, onProgress);
      const json = JSON.parse(text);
      if (json?.success && json?.data?.payload_b64) {
        onProgress?.({
          loadedBytes: 0,
          totalBytes: 0,
          percent: 100,
          phase: "decrypt",
        });
        return decryptServerCipherEnvelope(
          session.cipherKey,
          json.data as ServerCipherEnvelope
        );
      }
    } else if (res.status === 403 || res.status === 401) {
      const txt = await res.text().catch(() => "");
      throw new Error(txt || "নিরাপদ এনক্রিপ্টেড স্ট্রিম যাচাইকরণ ব্যর্থ হয়েছে।");
    }
  }

  const fallbackRes = await fetch(session.streamUrl, {
    credentials: "include",
    headers: {
      "X-Device-Fingerprint": fingerprint,
    },
  });
  if (!fallbackRes.ok) {
    const errText = await fallbackRes.text().catch(() => "");
    throw new Error(errText || `বই লোড করতে ব্যর্থ (HTTP ${fallbackRes.status})।`);
  }
  return readResponseBytesWithProgress(fallbackRes, onProgress);
}
