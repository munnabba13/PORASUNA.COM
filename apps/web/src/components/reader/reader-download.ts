import { getDeviceFingerprint } from "@/lib/fingerprint";

/**
 * Triggers an authenticated, fingerprint-bound secure e-book download
 * for books/entitlements where download permission is granted.
 */
export async function downloadProtectedEbook(
  streamUrl: string,
  title: string,
  ext: "pdf" | "html"
): Promise<void> {
  const fingerprint = await getDeviceFingerprint();
  const separator = streamUrl.includes("?") ? "&" : "?";
  const dlUrl = `${streamUrl}${separator}download=true`;
  const res = await fetch(dlUrl, {
    headers: { "X-Device-Fingerprint": fingerprint },
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`ডাউনলোড ব্যর্থ হয়েছে (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const safeBase = (title || "ebook").replace(/[\\/:*?"<>|]+/g, "_").trim() || "ebook";
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = `${safeBase}.${ext}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
