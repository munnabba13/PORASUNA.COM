/**
 * Validates that a post-auth redirect target is a safe relative internal path,
 * preventing open-redirect vulnerabilities (e.g. //evil.com, https://evil.com, /\evil.com).
 */
export function getSafeRedirectPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Builds `/login` or `/register` URL preserving safe `redirect` and optional extra query parameters.
 */
export function buildAuthRouteWithParams(
  targetPath: "/login" | "/register",
  currentSearch: string,
  extraParams?: Record<string, string | undefined>
): string {
  const incoming = new URLSearchParams(currentSearch || "");
  const out = new URLSearchParams();
  const safeRedirect = getSafeRedirectPath(incoming.get("redirect"));
  if (safeRedirect) {
    out.set("redirect", safeRedirect);
  }
  const coupon = incoming.get("coupon");
  if (coupon) {
    out.set("coupon", coupon);
  }
  if (extraParams) {
    for (const [k, v] of Object.entries(extraParams)) {
      if (v && v.trim()) {
        out.set(k, v.trim());
      }
    }
  }
  const qs = out.toString();
  return qs ? `${targetPath}?${qs}` : targetPath;
}
