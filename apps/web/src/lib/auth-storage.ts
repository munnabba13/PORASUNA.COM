/**
 * Unified Client Authentication Storage & Presence Cookie Manager.
 * Supports persistent login (localStorage + 30d cookie) when Remember Me is enabled,
 * and ephemeral session-scoped login (sessionStorage + session cookie) when unchecked.
 */

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";
const USER_INFO_KEY = "user_info";
const REMEMBER_PREF_KEY = "porasuna_session_persist";
const PRESENCE_COOKIE = "porasuna_logged_in";
const STAFF_COOKIE = "porasuna_staff";
const SESSION_END_REASON_KEY = "porasuna_session_end_reason";

export type SessionEndReason = "device_revoked" | "session_expired" | "token_revoked";

export function setSessionEndReason(reason: SessionEndReason | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!reason) {
      window.sessionStorage.removeItem(SESSION_END_REASON_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_END_REASON_KEY, reason);
    }
  } catch {}
}

export function getSessionEndReason(): SessionEndReason | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.sessionStorage.getItem(SESSION_END_REASON_KEY);
    if (val === "device_revoked" || val === "session_expired" || val === "token_revoked") {
      return val;
    }
  } catch {}
  return null;
}

export function clearSessionEndReason(): void {
  setSessionEndReason(null);
}

export interface StoredAuthUser {
  id?: string;
  email?: string;
  phone?: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  curriculum_type?: string;
  grade_level?: string;
  totp_enabled?: boolean;
  roles?: string[];
  role?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  email_verified?: boolean;
  phone_verified?: boolean;
  [key: string]: any;
}

/**
 * Returns true when the authenticated user has admin/staff privileges
 * and should not be blocked by student/customer onboarding prompts.
 */
export function isAdminOrStaffUser(user?: StoredAuthUser | null): boolean {
  if (!user) return false;
  return (
    Boolean(user.is_staff || user.is_superuser) ||
    (Array.isArray(user.roles) && user.roles.includes("ADMIN"))
  );
}

function getStorage(persistent: boolean): Storage | null {
  if (typeof window === "undefined") return null;
  return persistent ? window.localStorage : window.sessionStorage;
}

export function isSessionPersistent(): boolean {
  if (typeof window === "undefined") return true;
  if (window.sessionStorage.getItem(ACCESS_TOKEN_KEY)) return false;
  if (window.localStorage.getItem(ACCESS_TOKEN_KEY)) return true;
  return window.sessionStorage.getItem(REMEMBER_PREF_KEY) !== "session";
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.sessionStorage.getItem(ACCESS_TOKEN_KEY) ||
    window.localStorage.getItem(ACCESS_TOKEN_KEY)
  );
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.sessionStorage.getItem(REFRESH_TOKEN_KEY) ||
    window.localStorage.getItem(REFRESH_TOKEN_KEY)
  );
}

export function getStoredUserInfo(): StoredAuthUser | null {
  if (typeof window === "undefined") return null;
  const raw =
    window.sessionStorage.getItem(USER_INFO_KEY) ||
    window.localStorage.getItem(USER_INFO_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    window.sessionStorage.removeItem(USER_INFO_KEY);
    window.localStorage.removeItem(USER_INFO_KEY);
    return null;
  }
}

export function setStoredUserInfo(user: StoredAuthUser): void {
  if (typeof window === "undefined") return;
  const persistent = isSessionPersistent();
  const target = getStorage(persistent);
  const other = getStorage(!persistent);
  target?.setItem(USER_INFO_KEY, JSON.stringify(user));
  other?.removeItem(USER_INFO_KEY);
  syncAuthCookies(Boolean(user?.is_staff || user?.is_superuser), persistent);
}

export function syncAuthCookies(isStaff: boolean, persistent: boolean): void {
  if (typeof document === "undefined") return;
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  const maxAgePart = persistent ? `; Max-Age=${30 * 86400}` : "";
  document.cookie = `${PRESENCE_COOKIE}=1; Path=/; SameSite=Lax${maxAgePart}${secureFlag}`;
  if (isStaff) {
    document.cookie = `${STAFF_COOKIE}=1; Path=/; SameSite=Lax${maxAgePart}${secureFlag}`;
  } else {
    document.cookie = `${STAFF_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`;
  }
}

export function clearAuthCookies(): void {
  if (typeof document === "undefined") return;
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${PRESENCE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`;
  document.cookie = `${STAFF_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`;
}

export function persistAuthSession(params: {
  accessToken: string;
  refreshToken?: string;
  user?: StoredAuthUser | null;
  rememberMe?: boolean;
}): void {
  if (typeof window === "undefined") return;
  const persistent = params.rememberMe !== false;
  const target = getStorage(persistent);
  const other = getStorage(!persistent);

  other?.removeItem(ACCESS_TOKEN_KEY);
  other?.removeItem(REFRESH_TOKEN_KEY);
  other?.removeItem(USER_INFO_KEY);

  window.sessionStorage.setItem(REMEMBER_PREF_KEY, persistent ? "local" : "session");
  target?.setItem(ACCESS_TOKEN_KEY, params.accessToken);
  if (params.refreshToken) {
    target?.setItem(REFRESH_TOKEN_KEY, params.refreshToken);
  }

  let normalizedUser: StoredAuthUser | null = null;
  if (params.user) {
    normalizedUser = {
      ...params.user,
      full_name:
        params.user.full_name ||
        `${params.user.first_name || ""} ${params.user.last_name || ""}`.trim() ||
        params.user.email ||
        params.user.phone ||
        "শিক্ষার্থী",
    };
    target?.setItem(USER_INFO_KEY, JSON.stringify(normalizedUser));
  }

  const isStaff = Boolean(normalizedUser?.is_staff || normalizedUser?.is_superuser);
  syncAuthCookies(isStaff, persistent);
  clearSessionEndReason();

  window.dispatchEvent(new Event("authchange"));
}

export function updateStoredTokens(accessToken: string, refreshToken?: string | null): void {
  if (typeof window === "undefined") return;
  const persistent = isSessionPersistent();
  const target = getStorage(persistent);
  target?.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) {
    target?.setItem(REFRESH_TOKEN_KEY, refreshToken);
  }
  const existing = getStoredUserInfo();
  syncAuthCookies(Boolean(existing?.is_staff || existing?.is_superuser), persistent);
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.localStorage.removeItem(USER_INFO_KEY);
  window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  window.sessionStorage.removeItem(USER_INFO_KEY);
  window.sessionStorage.removeItem(REMEMBER_PREF_KEY);
  clearAuthCookies();
  window.dispatchEvent(new Event("authchange"));
}
