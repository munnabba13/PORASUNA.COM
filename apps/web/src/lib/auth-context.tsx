"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import {
  StoredAuthUser,
  clearAuthSession,
  getAccessToken,
  getRefreshToken,
  getStoredUserInfo,
  isSessionPersistent,
  persistAuthSession,
  setStoredUserInfo,
  syncAuthCookies,
} from "@/lib/auth-storage";
import { getSafeRedirectPath } from "@/lib/redirect-utils";

interface AuthContextValue {
  user: StoredAuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  cartCount: number;
  refreshAuth: () => Promise<StoredAuthUser | null>;
  refreshCart: () => Promise<void>;
  commitAuthSession: (
    data: any,
    options?: { overrideUser?: StoredAuthUser; rememberMe?: boolean }
  ) => Promise<void>;
  logout: (redirectTo?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  cartCount: 0,
  refreshAuth: async () => null,
  refreshCart: async () => {},
  commitAuthSession: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<StoredAuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [cartCount, setCartCount] = useState<number>(0);
  const inflightAuthRef = useRef<Promise<StoredAuthUser | null> | null>(null);
  const isLoggingOutRef = useRef<boolean>(false);

  const refreshCart = useCallback(async () => {
    if (typeof window !== "undefined" && !getAccessToken()) {
      setCartCount(0);
      return;
    }
    try {
      const res: any = await apiClient.get("/cart");
      if (res?.success && res.data?.items) {
        setCartCount(res.data.items.length);
      } else {
        setCartCount(0);
      }
    } catch {
      // Non-fatal; cart endpoint uses session cookie / optional auth
    }
  }, []);

  const refreshAuth = useCallback(async (): Promise<StoredAuthUser | null> => {
    if (typeof window === "undefined" || isLoggingOutRef.current) {
      setIsLoading(false);
      return null;
    }

    const token = getAccessToken();
    if (!token) {
      if (getStoredUserInfo()) {
        clearAuthSession();
      }
      setUser(null);
      setCartCount(0);
      setIsLoading(false);
      return null;
    }

    const cachedUser = getStoredUserInfo();
    if (cachedUser) {
      setUser(cachedUser);
      syncAuthCookies(
        Boolean(cachedUser.is_staff || cachedUser.is_superuser),
        isSessionPersistent()
      );
    }

    if (inflightAuthRef.current) {
      return inflightAuthRef.current;
    }

    const task = (async () => {
      try {
        const res: any = await apiClient.get("/auth/me");
        if (isLoggingOutRef.current || !getAccessToken()) {
          return null;
        }
        if (res?.success && res.data) {
          setUser(res.data);
          setStoredUserInfo(res.data);
          return res.data as StoredAuthUser;
        }
        clearAuthSession();
        setUser(null);
        return null;
      } catch (err: any) {
        if (err?.status === 401 || !getAccessToken()) {
          clearAuthSession();
          setUser(null);
        }
        return null;
      } finally {
        setIsLoading(false);
        inflightAuthRef.current = null;
      }
    })();

    inflightAuthRef.current = task;
    return task;
  }, []);

  useEffect(() => {
    refreshAuth();
    refreshCart();

    const onAuthChange = () => {
      if (!isLoggingOutRef.current) {
        refreshAuth();
      }
      refreshCart();
    };
    const onStorageChange = (e: StorageEvent) => {
      if (
        e.key !== null &&
        e.key !== "access_token" &&
        e.key !== "refresh_token" &&
        e.key !== "user_info"
      ) {
        return;
      }
      onAuthChange();
    };
    const onCartChange = () => {
      refreshCart();
    };

    window.addEventListener("authchange", onAuthChange);
    window.addEventListener("storage", onStorageChange);
    window.addEventListener("cartchange", onCartChange);
    return () => {
      window.removeEventListener("authchange", onAuthChange);
      window.removeEventListener("storage", onStorageChange);
      window.removeEventListener("cartchange", onCartChange);
    };
  }, [refreshAuth, refreshCart]);

  const commitAuthSession = useCallback(
    async (
      data: any,
      options?: { overrideUser?: StoredAuthUser; rememberMe?: boolean }
    ) => {
      const effectiveUser: StoredAuthUser | undefined =
        options?.overrideUser ||
        data?.user ||
        (data?.user_id
          ? {
              id: data.user_id,
              email: data.email,
              phone: data.phone,
              first_name: data.first_name,
              last_name: data.last_name,
              roles: data.roles || ["CUSTOMER"],
            }
          : undefined);

      isLoggingOutRef.current = false;
      persistAuthSession({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        user: effectiveUser,
        rememberMe:
          options?.rememberMe !== undefined
            ? options.rememberMe
            : data?.remember_me !== false,
      });
      if (effectiveUser) {
        setUser(effectiveUser);
      }

      if (typeof window !== "undefined") {
        const pendingEbookId = localStorage.getItem("pending_cart_ebook_id");
        if (pendingEbookId) {
          try {
            await apiClient.post("/cart/items", { ebook_id: pendingEbookId });
            localStorage.removeItem("pending_cart_ebook_id");
            window.dispatchEvent(new Event("cartchange"));
          } catch (e) {
            console.warn("Could not add pending item to cart:", e);
          }
        }
        localStorage.removeItem("pending_combo_id");
      }
    },
    []
  );

  const logout = useCallback(
    async (redirectTo: string = "/login") => {
      isLoggingOutRef.current = true;
      const accessToken = getAccessToken();
      const refreshToken = getRefreshToken();

      setUser(null);
      setCartCount(0);
      clearAuthSession();

      try {
        await apiClient
          .post(
            "/auth/logout",
            refreshToken ? { refresh_token: refreshToken } : {},
            accessToken ? { token: accessToken } : undefined
          )
          .catch(() => {});
      } catch {}

      isLoggingOutRef.current = false;
      if (redirectTo) {
        router.push(redirectTo);
      }
    },
    [router]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user && getAccessToken()),
        isLoading,
        cartCount,
        refreshAuth,
        refreshCart,
        commitAuthSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

/**
 * Shared post-authentication completion hook used by LoginForm and RegisterForm
 * to eliminate duplicated token persistence, cart fulfillment, and role redirect logic.
 */
export function usePostAuthFlow() {
  const router = useRouter();
  const { commitAuthSession } = useAuth();

  return useCallback(
    async (
      data: any,
      options?: { overrideUser?: StoredAuthUser; rememberMe?: boolean }
    ) => {
      await commitAuthSession(data, options);

      const effectiveUser = options?.overrideUser || data?.user;
      if (typeof window !== "undefined") {
        const urlParams = new URLSearchParams(window.location.search);
        const redirectUrl = getSafeRedirectPath(urlParams.get("redirect"));
        if (redirectUrl) {
          router.push(redirectUrl);
          return;
        }
      }

      const isAdminUser =
        Boolean(effectiveUser?.is_staff || effectiveUser?.is_superuser) ||
        (Array.isArray(effectiveUser?.roles) && effectiveUser.roles.includes("ADMIN"));
      if (isAdminUser) {
        router.push("/dashboard");
        return;
      }

      router.push("/library");
    },
    [commitAuthSession, router]
  );
}
