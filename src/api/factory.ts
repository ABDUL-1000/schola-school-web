import axios, {
  AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
} from "axios";
import type { ApiResponse, AuthTokens } from "@/types";
import {
  getAuthToken,
  getRefreshToken,
  getAuthState,
  useAuthStore,
} from "./store";
import { isTokenExpired } from "./auth-helpers";

export class APIError extends Error {
  /**
   * Same shape as an axios error, so `err.response.data.message` (used across
   * the apps) shows the server's message. Undefined for network errors.
   */
  public response?: { status: number; data: any };

  constructor(
    public statusCode: number,
    message: string,
    public data?: any,
  ) {
    super(message);
    this.name = "APIError";
    if (statusCode > 0) this.response = { status: statusCode, data: data ?? { message } };
  }
}

export interface ApiClientConfig {
  baseURL: string;
  refreshPath?: string;
  onAuthFailure?: () => void;
}

/** Sign-in, sign-up and password-reset requests: never refreshed or treated as an expired session. */
const SIGN_IN = /\/auth\/(login|register|verify-email|resend-code|password\/(forgot|verify-otp|reset)|forgot-password|verify-reset-otp|reset-password|request-otp|verify-otp)\b/;

export const createApiClient = (config: ApiClientConfig): AxiosInstance => {
  const instance = axios.create({
    baseURL: config.baseURL,
    timeout: 30000,
    headers: {
      "Content-Type": "application/json",
    },
    withCredentials: true,
  });

  // Mutex to prevent concurrent refresh attempts
  let isRefreshing = false;
  let refreshPromise: Promise<AuthTokens | null> | null = null;

  const attemptTokenRefresh = async (): Promise<AuthTokens | null> => {
    // Get refresh token from store first, then fallback to localStorage
    let refreshToken = getRefreshToken();
    if (!refreshToken && typeof window !== "undefined") {
      refreshToken = localStorage.getItem("refreshToken");
    }

    if (!refreshToken) return null;

    try {
      const refreshPath = config.refreshPath || "/auth/refresh";
      const response = await axios.post<ApiResponse<AuthTokens>>(
        `${config.baseURL}${refreshPath}`,
        { refreshToken },
        { withCredentials: true },
      );

      if (response.data.success && response.data.data) {
        const newTokens = response.data.data;
        const { login, user } = getAuthState();

        if (user) {
          login({
            user,
            token: newTokens.accessToken,
            refreshToken: newTokens.refreshToken,
          });
        }

        return newTokens;
      }

      return null;
    } catch {
      return null;
    }
  };

  const refreshTokenIfNeeded = async (): Promise<string | null> => {
    if (isRefreshing && refreshPromise) {
      const tokens = await refreshPromise;
      return tokens?.accessToken || null;
    }

    isRefreshing = true;
    refreshPromise = attemptTokenRefresh();

    try {
      const tokens = await refreshPromise;
      return tokens?.accessToken || null;
    } finally {
      isRefreshing = false;
      refreshPromise = null;
    }
  };

  // Request interceptor: add token to headers, proactively refresh if expired
  instance.interceptors.request.use(
    async (axiosConfig) => {
      // Signing in doesn't use (or check) an old session.
      if (SIGN_IN.test(String(axiosConfig.url ?? ""))) return axiosConfig;
      let token = getAuthToken();

      // Proactive refresh: if access token is expired but refresh token exists, refresh first
      if (token && isTokenExpired(token)) {
        const newToken = await refreshTokenIfNeeded();
        if (newToken) {
          token = newToken;
        } else {
          // Refresh failed — force logout
          useAuthStore.getState().logout();
          if (config.onAuthFailure) {
            config.onAuthFailure();
          }
        }
      }

      if (token) {
        axiosConfig.headers.Authorization = `Bearer ${token}`;
      }
      return axiosConfig;
    },
    (error) => Promise.reject(error),
  );

  // Response interceptor: handle 401 and errors
  instance.interceptors.response.use(
    (response) => {
      const data = response.data;
      // If the response follows the backend standard structure but has success=false
      if (data && typeof data === "object" && data.success === false) {
        throw new APIError(
          response.status,
          data.message || "An error occurred",
          data,
        );
      }
      return response;
    },
    async (error: AxiosError) => {
      const originalRequest = error.config as any;

      // A 401 means the session expired only if the request was sent with a session.
      // Sign-in attempts (wrong password, etc.) carry none: show the server's message instead.
      const sentWithSession = !!originalRequest?.headers?.Authorization;
      const isSignIn = SIGN_IN.test(String(originalRequest?.url ?? ""));

      // Handle 401 Unauthorized (fallback if proactive refresh missed it)
      if (error.response?.status === 401 && !originalRequest._retry && sentWithSession && !isSignIn) {
        originalRequest._retry = true;

        const newToken = await refreshTokenIfNeeded();
        if (newToken) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return instance(originalRequest);
        }

        // Refresh failed
        useAuthStore.getState().logout();
        if (config.onAuthFailure) {
          config.onAuthFailure();
        }
        return Promise.reject(error);
      }

      // Extract message from server response if available
      if (error.response) {
        const data = error.response.data as any;
        // The school's plan doesn't allow this (402 PLAN_LIMIT): tell the app so it can offer an upgrade.
        if (error.response.status === 402 && data?.data?.code === "PLAN_LIMIT" && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("schola:plan-limit", { detail: { message: data.message, ...data.data } }),
          );
        }
        const message = data?.message || error.message;
        const apiError = new APIError(error.response.status, message, data);
        return Promise.reject(apiError);
      }

      // Handle network errors
      if (!error.response) {
        return Promise.reject(
          new APIError(0, "Network error. Please check your connection."),
        );
      }

      return Promise.reject(error);
    },
  );

  /**
   * Check the session now (the app calls this on a timer and when the tab is
   * focused, so an idle user is signed out too). An expired token is refreshed
   * once; if that fails the user is signed out and sent to the login page.
   */
  const ensureSession = async (): Promise<boolean> => {
    const token = getAuthToken();
    if (!token) return false;
    if (!isTokenExpired(token)) return true;
    const fresh = await refreshTokenIfNeeded();
    if (fresh) return true;
    useAuthStore.getState().logout();
    config.onAuthFailure?.();
    return false;
  };
  sessionCheckers.add(ensureSession);

  return instance;
};

/** Session checks registered by createApiClient (one per API client). */
const sessionCheckers = new Set<() => Promise<boolean>>();

/** Run every client's session check (see ensureSession). */
export const checkSession = async () => {
  for (const check of sessionCheckers) await check();
};

// Helper function for making API calls
export const makeApiCall = async <T>(
  client: AxiosInstance,
  config: AxiosRequestConfig,
): Promise<T> => {
  const response = await client(config);
  return response.data;
};

