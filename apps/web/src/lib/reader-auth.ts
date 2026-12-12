/**
 * Utility to detect whether the active logged-in user is an Admin or Staff member,
 * or if the reader is launched in verified server-authorized admin preview mode.
 * Admins & staff are exempted from anti-screenshot curtains and DRM hotkey blocking.
 *
 * Never trusts URL query parameters (`?preview=admin`, `?role=admin`, etc.).
 */
import { getAccessToken, getStoredUserInfo } from "@/lib/auth-storage";

export function checkIsAdminOrStaff(explicitAdminFlag?: boolean): boolean {
  if (explicitAdminFlag === true) {
    return true;
  }

  if (typeof window === "undefined") {
    return false;
  }

  try {
    const accessToken = getAccessToken();
    if (!accessToken) {
      return false;
    }

    const parsed = getStoredUserInfo();
    if (parsed) {
      const roles: string[] = Array.isArray(parsed?.roles)
        ? parsed.roles.map((r: unknown) => String(r).toUpperCase())
        : [];
      const singleRole = parsed?.role ? String(parsed.role).toUpperCase() : "";
      if (
        Boolean(parsed?.is_staff) ||
        Boolean(parsed?.is_superuser) ||
        singleRole === "ADMIN" ||
        singleRole === "SUPER_ADMIN" ||
        singleRole === "SUPERADMIN" ||
        singleRole === "STAFF" ||
        roles.includes("ADMIN") ||
        roles.includes("SUPER_ADMIN") ||
        roles.includes("SUPERADMIN") ||
        roles.includes("STAFF")
      ) {
        return true;
      }
    }
  } catch {}

  return false;
}
