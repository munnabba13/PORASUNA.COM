/**
 * PORASUNA Device Fingerprint Generator
 * Generates a stable cryptographic 64-character SHA-256 fingerprint from client browser entropy.
 * Adheres to PRD §5.3, Architecture §4.2, and API Specification Domain 1.
 */

export async function getDeviceFingerprint(): Promise<string> {
  if (typeof window === "undefined") {
    return "server_side_fingerprint_0000000000000000000000000000000000000000";
  }

  // 1. Check local storage cache for stability across tabs/sessions
  try {
    const cachedFp = localStorage.getItem("porasuna_device_fp");
    if (cachedFp && /^[a-f0-9]{64}$/.test(cachedFp)) {
      return cachedFp;
    }
  } catch {
    // Ignore localStorage access errors (e.g. strict private browsing mode)
  }

  try {
    // 2. Gather browser entropy components
    const screenEntropy = `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}`;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const languages = (navigator.languages || [navigator.language || "en"]).join(",");
    const hardwareConcurrency = navigator.hardwareConcurrency || 4;
    const userAgent = navigator.userAgent || "";

    // Canvas fingerprinting
    let canvasData = "";
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = 60;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.textBaseline = "top";
        ctx.font = "14px 'Arial', sans-serif";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#1e40af";
        ctx.fillRect(100, 5, 80, 30);
        ctx.fillStyle = "#f59e0b";
        ctx.fillText("PORASUNA DRM FP v4", 4, 20);
        ctx.fillStyle = "rgba(16, 185, 129, 0.8)";
        ctx.fillText("PORASUNA DRM FP v4", 6, 22);
        canvasData = canvas.toDataURL();
      }
    } catch {
      canvasData = "canvas_blocked";
    }

    const entropyString = `${userAgent}###${screenEntropy}###${timezone}###${languages}###${hardwareConcurrency}###${canvasData}`;

    // 3. Hash with SHA-256 via Web Crypto API
    if (window.crypto && window.crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(entropyString);
      const hashBuffer = await window.crypto.subtle.digest("SHA-256", data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const fingerprint = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

      try {
        localStorage.setItem("porasuna_device_fp", fingerprint);
      } catch {}
      return fingerprint;
    }

    // Fallback pseudo-random 64-char hex
    const fallbackFp = Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    try {
      localStorage.setItem("porasuna_device_fp", fallbackFp);
    } catch {}
    return fallbackFp;
  } catch {
    const fallbackFp = Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    return fallbackFp;
  }
}

export function getDeviceName(): string {
  if (typeof window === "undefined") return "Web Browser";

  const ua = navigator.userAgent;
  let browser = "Web Browser";
  if (ua.includes("Firefox")) browser = "Firefox";
  else if (ua.includes("Edg")) browser = "Microsoft Edge";
  else if (ua.includes("Chrome")) browser = "Chrome";
  else if (ua.includes("Safari")) browser = "Safari";

  let os = "Desktop";
  if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Macintosh|Mac OS X/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return `${browser} (${os})`;
}
