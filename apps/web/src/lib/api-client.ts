/**
 * PORASUNA Universal Typed API Client
 * Adheres to Universal Success and Error Envelopes defined in api-spec.md §1.3
 */

import {
  clearAuthSession,
  getAccessToken,
  getRefreshToken,
  setSessionEndReason,
  updateStoredTokens,
} from "@/lib/auth-storage";

export interface PaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface MetaEnvelope {
  timestamp: string;
  request_id: string;
  pagination?: PaginationMeta;
}

export interface ApiResponse<T> {
  success: true;
  data: T;
  meta: MetaEnvelope;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: Record<string, any>;
  request_id: string;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorDetail;
}

export class PorasunaApiError extends Error {
  public code: string;
  public details?: Record<string, any>;
  public requestId: string;
  public timestamp: string;
  public status: number;

  constructor(error: ApiErrorDetail, status: number) {
    super(error.message);
    this.name = "PorasunaApiError";
    this.code = error.code;
    this.details = error.details;
    this.requestId = error.request_id;
    this.timestamp = error.timestamp;
    this.status = status;
  }
}

export interface RequestOptions extends RequestInit {
  idempotencyKey?: string;
  deviceFingerprint?: string;
  token?: string;
}

export class PorasunaApiClient {
  private baseUrl: string;
  /**
   * Bug F fix: Singleton refresh promise.
   * When multiple concurrent requests all receive 401, without this guard they
   * ALL independently call /auth/refresh, causing a thundering herd that
   * invalidates the first valid new token before all callers can use it.
   * With a singleton promise, the first 401 triggers one refresh; all others
   * await the same promise and receive the same new access_token.
   */
  private refreshPromise: Promise<string | null> | null = null;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
  }

  private generateRequestId(): string {
    return `req_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;
  }

  private shouldAttemptTokenRefresh(endpoint: string, options: RequestOptions, _retried: boolean): boolean {
    if (_retried || options.token) {
      return false;
    }
    const cleanPath = endpoint.split("?")[0];
    const skipPrefixes = [
      "/auth/login",
      "/auth/register",
      "/auth/refresh",
      "/auth/social/",
      "/auth/otp/",
      "/auth/forgot-password",
      "/auth/verify-reset-otp",
      "/auth/resend-reset-otp",
      "/auth/reset-password",
    ];
    if (skipPrefixes.some((p) => cleanPath.startsWith(p))) {
      return false;
    }
    return Boolean(getRefreshToken());
  }

  /**
   * Singleton token refresh — prevents thundering herd on concurrent 401s.
   * All concurrent 401 callers share one refresh call and get the same new token.
   */
  private async refreshAccessToken(): Promise<string | null> {
    if (this.refreshPromise) {
      // Another 401 already triggered a refresh — piggyback on it
      return this.refreshPromise;
    }
    this.refreshPromise = (async () => {
      try {
        const storedRefresh = getRefreshToken();
        const refreshResponse = await fetch(`${this.baseUrl}/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(storedRefresh ? { refresh_token: storedRefresh } : {}),
        });
        if (!refreshResponse.ok) {
          const errJson = await refreshResponse.json().catch(() => null);
          const detailCode = errJson?.error?.details?.code || errJson?.error?.code;
          if (typeof window !== "undefined") {
            if (detailCode === "DEVICE_REVOKED") {
              setSessionEndReason("device_revoked");
            } else if (detailCode === "TOKEN_REVOKED") {
              setSessionEndReason("token_revoked");
            } else if (detailCode === "SESSION_EXPIRED" || refreshResponse.status === 401) {
              setSessionEndReason("session_expired");
            }
            clearAuthSession();
          }
          return null;
        }
        const data = await refreshResponse.json().catch(() => null);
        const newToken = data?.data?.access_token ?? null;
        const newRefreshToken = data?.data?.refresh_token ?? null;
        if (newToken && typeof window !== "undefined") {
          updateStoredTokens(newToken, newRefreshToken);
        }
        return newToken;
      } catch {
        return null;
      } finally {
        // Clear the singleton so the next genuine 401 (after a successful re-auth) can re-refresh
        this.refreshPromise = null;
      }
    })();
    return this.refreshPromise;
  }

  async request<T>(endpoint: string, options: RequestOptions = {}, _retried = false): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    const headers = new Headers(options.headers || {});

    // Standard Headers
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    if (!headers.has("Accept")) headers.set("Accept", "application/json");
    if (!isFormData && !headers.has("Content-Type") && options.body) {
      headers.set("Content-Type", "application/json");
    }
    if (!headers.has("X-Request-Id")) headers.set("X-Request-Id", this.generateRequestId());

    const method = (options.method || "GET").toUpperCase();
    let idempotencyKey = options.idempotencyKey;
    if (!idempotencyKey && method !== "GET" && (
      endpoint.startsWith("/checkout") ||
      endpoint.startsWith("/orders") ||
      endpoint.startsWith("/payments") ||
      endpoint.startsWith("/finance") ||
      endpoint.startsWith("/coupons/apply") ||
      endpoint.startsWith("/pay/req") ||
      endpoint.startsWith("/admin/orders") ||
      endpoint.startsWith("/admin/payments") ||
      endpoint.startsWith("/admin/refunds") ||
      endpoint.startsWith("/admin/payouts") ||
      endpoint.startsWith("/admin/commissions") ||
      endpoint.startsWith("/admin/finance")
    )) {
      idempotencyKey = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `idemp_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
    }

    if (idempotencyKey) {
      headers.set("Idempotency-Key", idempotencyKey);
    }
    if (options.deviceFingerprint) {
      headers.set("X-Device-Fingerprint", options.deviceFingerprint);
    }
    if (options.token) {
      headers.set("Authorization", `Bearer ${options.token}`);
    } else if (typeof window !== "undefined") {
      const storedToken = getAccessToken();
      if (storedToken) {
        headers.set("Authorization", `Bearer ${storedToken}`);
      }
    }

    const response = await fetch(url, {
      credentials: options.credentials || "include",
      ...options,
      headers,
    });

    const json = await response.json().catch(() => null);

    if (!response.ok) {
      if (response.status === 401 && this.shouldAttemptTokenRefresh(endpoint, options, _retried)) {
        const newToken = await this.refreshAccessToken();
        if (newToken) {
          const retryOptions = { ...options, token: newToken };
          if (idempotencyKey) {
            retryOptions.idempotencyKey = idempotencyKey;
          }
          const retryHeaders = new Headers(options.headers || {});
          retryHeaders.set("Authorization", `Bearer ${newToken}`);
          if (idempotencyKey) {
            retryHeaders.set("Idempotency-Key", idempotencyKey);
          }
          retryOptions.headers = retryHeaders;
          return this.request<T>(endpoint, retryOptions, true);
        }
        // Refresh failed — fall through and throw the 401 error normally
      }

      if (json && json.success === false && json.error) {
        throw new PorasunaApiError(json.error, response.status);
      }
      if (json && (json.code || json.pending_login_token || json.details)) {
        throw new PorasunaApiError({
          code: json.code || "HTTP_ERROR",
          message: json.message || `HTTP Error ${response.status}`,
          details: json.details || {
            pending_login_token: json.pending_login_token,
            active_devices: json.active_devices,
          },
          request_id: headers.get("X-Request-Id") || "unknown",
          timestamp: new Date().toISOString(),
        }, response.status);
      }
      throw new PorasunaApiError({
        code: "HTTP_ERROR",
        message: `HTTP Error ${response.status}`,
        request_id: headers.get("X-Request-Id") || "unknown",
        timestamp: new Date().toISOString(),
      }, response.status);
    }

    return json as ApiResponse<T>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: "GET" });
  }

  post<T>(endpoint: string, body?: any, options?: RequestOptions): Promise<ApiResponse<T>> {
    const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
    let effectiveBody = body;
    if (!isFormData && typeof window !== "undefined" && endpoint.startsWith("/checkout")) {
      try {
        const expiresAt = Number(localStorage.getItem("porasuna_ref_expires") || "0");
        if (!expiresAt || Date.now() <= expiresAt) {
          const refCode = localStorage.getItem("porasuna_ref");
          const visitorToken = localStorage.getItem("porasuna_visitor");
          if (refCode || visitorToken) {
            effectiveBody = {
              ...(body && typeof body === "object" ? body : {}),
              ...(refCode && !(body && body.ref_code) ? { ref_code: refCode } : {}),
              ...(visitorToken && !(body && body.visitor_token) ? { visitor_token: visitorToken } : {}),
            };
          }
        }
      } catch {}
    }
    return this.request<T>(endpoint, {
      ...options,
      method: "POST",
      body: effectiveBody ? (isFormData ? effectiveBody : JSON.stringify(effectiveBody)) : undefined,
    });
  }

  put<T>(endpoint: string, body?: any, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...options,
      method: "PUT",
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  patch<T>(endpoint: string, body?: any, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...options,
      method: "PATCH",
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  delete<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: "DELETE" });
  }

  async getBinary(
    endpoint: string,
    options: RequestOptions = {},
    _retried = false
  ): Promise<{ blob: Blob; headers: Headers }> {
    const url = `${this.baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    const headers = new Headers(options.headers || {});
    if (!headers.has("X-Request-Id")) {
      headers.set("X-Request-Id", this.generateRequestId());
    }
    if (options.deviceFingerprint) {
      headers.set("X-Device-Fingerprint", options.deviceFingerprint);
    }
    if (options.token) {
      headers.set("Authorization", `Bearer ${options.token}`);
    } else if (typeof window !== "undefined") {
      const storedToken = getAccessToken();
      if (storedToken) {
        headers.set("Authorization", `Bearer ${storedToken}`);
      }
    }

    const response = await fetch(url, {
      credentials: options.credentials || "include",
      ...options,
      method: "GET",
      headers,
    });

    if (!response.ok) {
      if (response.status === 401 && this.shouldAttemptTokenRefresh(endpoint, options, _retried)) {
        const newToken = await this.refreshAccessToken();
        if (newToken) {
          return this.getBinary(endpoint, { ...options, token: newToken }, true);
        }
      }
      const errJson = await response.json().catch(() => null);
      if (errJson?.error) {
        throw new PorasunaApiError(errJson.error, response.status);
      }
      throw new PorasunaApiError(
        {
          code: "HTTP_ERROR",
          message: `HTTP Error ${response.status}`,
          request_id: headers.get("X-Request-Id") || "unknown",
          timestamp: new Date().toISOString(),
        },
        response.status
      );
    }

    const blob = await response.blob();
    return { blob, headers: response.headers };
  }

  async postBinary(
    endpoint: string,
    body?: any,
    options: RequestOptions = {},
    _retried = false
  ): Promise<{ blob: Blob; headers: Headers }> {
    const url = `${this.baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    const headers = new Headers(options.headers || {});
    if (!headers.has("Content-Type") && body !== undefined) {
      headers.set("Content-Type", "application/json");
    }
    if (!headers.has("X-Request-Id")) {
      headers.set("X-Request-Id", this.generateRequestId());
    }
    if (options.deviceFingerprint) {
      headers.set("X-Device-Fingerprint", options.deviceFingerprint);
    }
    if (options.token) {
      headers.set("Authorization", `Bearer ${options.token}`);
    } else if (typeof window !== "undefined") {
      const storedToken = getAccessToken();
      if (storedToken) {
        headers.set("Authorization", `Bearer ${storedToken}`);
      }
    }

    const response = await fetch(url, {
      credentials: options.credentials || "include",
      ...options,
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
      headers,
    });

    if (!response.ok) {
      if (response.status === 401 && this.shouldAttemptTokenRefresh(endpoint, options, _retried)) {
        const newToken = await this.refreshAccessToken();
        if (newToken) {
          return this.postBinary(endpoint, body, { ...options, token: newToken }, true);
        }
      }
      const errJson = await response.json().catch(() => null);
      if (errJson?.error) {
        throw new PorasunaApiError(errJson.error, response.status);
      }
      throw new PorasunaApiError(
        {
          code: "HTTP_ERROR",
          message: `HTTP Error ${response.status}`,
          request_id: headers.get("X-Request-Id") || "unknown",
          timestamp: new Date().toISOString(),
        },
        response.status
      );
    }

    const blob = await response.blob();
    return { blob, headers: response.headers };
  }

  // Pre-typed System Endpoints
  async getHealth() {
    return this.get<{ status: string; service: string; version: string; timestamp: string }>("/health");
  }

  async getReady() {
    return this.get<{
      status: string;
      healthy: boolean;
      dependencies: {
        database: string;
        redis_cache: string;
        redis_exam: string;
        arq_workers: string;
      };
      timestamp: string;
    }>("/ready");
  }
}

export const apiClient = new PorasunaApiClient();
