import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import * as SecureStore from "expo-secure-store";
import { DEV_BYPASS, installBypass } from "@/dev/bypass";
import { getDeviceId } from "@/lib/device-id";

/**
 * The one place the app talks to the API.
 *
 * Two things live here because they must be atomic across the whole app:
 * token storage, and refresh. If every caller refreshed on its own, a screen
 * with four parallel queries would fire four refreshes, and three of them would
 * present an already-rotated token — which the server correctly treats as theft
 * and responds to by revoking every session. So refresh is de-duplicated to a
 * single in-flight promise that every 401'd request awaits.
 */

const ACCESS_KEY = "speakup.access";
const REFRESH_KEY = "speakup.refresh";

/**
 * The Android emulator reaches the host machine on 10.0.2.2, not localhost.
 * Override with EXPO_PUBLIC_API_URL for a device or a deployed API.
 */
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  (process.env.EXPO_OS === "android" ? "http://10.0.2.2:4000" : "http://localhost:4000");

export type Tokens = { accessToken: string; refreshToken: string };

export async function readTokens(): Promise<Tokens | null> {
  const [accessToken, refreshToken] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_KEY),
    SecureStore.getItemAsync(REFRESH_KEY),
  ]);
  return accessToken && refreshToken ? { accessToken, refreshToken } : null;
}

export async function writeTokens(tokens: Tokens) {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_KEY, tokens.accessToken),
    SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken),
  ]);
}

export async function clearTokens() {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY),
    SecureStore.deleteItemAsync(REFRESH_KEY),
  ]);
}

/** Thrown for any non-2xx. Carries the server's code so callers can branch. */
export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let onSignedOut: (() => void) | null = null;
/** Lets the auth provider tear down state when a refresh finally fails. */
export function setSignedOutHandler(fn: (() => void) | null) {
  onSignedOut = fn;
}

/* ------------------------------------------------------------ instance ---- */

/**
 * Per-request flags. `skipAuth` omits the bearer token entirely — named that
 * way rather than `auth` because axios already owns `auth` for basic
 * credentials, and the two silently collide.
 */
type SpeakUpConfig = InternalAxiosRequestConfig & { skipAuth?: boolean; _retried?: boolean };

export const http = axios.create({
  baseURL: API_URL,
  timeout: 15_000,
  headers: { "content-type": "application/json" },
});

/**
 * A separate instance for the refresh call itself. Using `http` here would
 * re-enter the response interceptor on a 401 and recurse.
 */
const refreshHttp = axios.create({ baseURL: API_URL, timeout: 15_000 });

// Development only: answer requests from in-memory sample data. See dev/bypass.ts.
if (DEV_BYPASS) installBypass(http);

http.interceptors.request.use(async (config) => {
  // On every request, signed in or not: lets the feed personalise before
  // sign-up and carry that over to the new account. See lib/device-id.ts.
  config.headers.set("x-device-id", await getDeviceId());
  if ((config as SpeakUpConfig).skipAuth) return config;
  const tokens = await readTokens();
  if (tokens) config.headers.set("authorization", `Bearer ${tokens.accessToken}`);
  return config;
});

/**
 * New tokens; null when the server says the session is over (so sign out);
 * throws a network error when the server couldn't be reached or answered
 * with a server error. That last case must NOT sign anyone out: a weak signal
 * or a server waking up is not the end of a session.
 */
let refreshing: Promise<Tokens | null> | null = null;

async function refreshTokens(): Promise<Tokens | null> {
  // Collapse concurrent refreshes; see the note at the top of the file.
  refreshing ??= (async () => {
    try {
      const current = await readTokens();
      if (!current) return null;
      const { data } = await refreshHttp.post<Tokens>("/auth/refresh", {
        refreshToken: current.refreshToken,
      });
      await writeTokens(data);
      return data;
    } catch (e) {
      const status = (e as AxiosError).response?.status;
      if (status === 400 || status === 401 || status === 403) return null;
      throw new ApiError(0, "network", "Could not reach forooms. Check your connection and try again.");
    } finally {
      // Cleared on the next tick so callers awaiting this promise all see it.
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

http.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as SpeakUpConfig | undefined;
    const status = error.response?.status;

    // Retry once, and only for 401 — a 403 means authenticated but not allowed,
    // and refreshing would not change that. `_retried` stops a loop when the
    // fresh token is rejected too.
    if (status === 401 && config && !config.skipAuth && !config._retried) {
      config._retried = true;
      const next = await refreshTokens();
      if (!next) {
        await clearTokens();
        onSignedOut?.();
        throw new ApiError(401, "unauthorized", "Your session has ended. Please sign in again.");
      }
      config.headers.set("authorization", `Bearer ${next.accessToken}`);
      return http.request(config);
    }

    const payload = error.response?.data as
      | { error?: { code?: string; message?: string; details?: unknown } }
      | undefined;

    // A request that never reached the server has no response at all; saying
    // "something went wrong" there sends people hunting for a bug that is
    // actually a dropped connection.
    if (!error.response) {
      throw new ApiError(
        0,
        "network",
        "Could not reach forooms. Check your connection and try again.",
      );
    }

    throw new ApiError(
      status ?? 500,
      payload?.error?.code ?? "server_error",
      payload?.error?.message ?? "Something went wrong.",
      payload?.error?.details,
    );
  },
);

/* ---------------------------------------------------------------- api ---- */

type Options = Omit<AxiosRequestConfig, "url"> & { skipAuth?: boolean };

/**
 * Thin wrapper so callers get the payload directly and never touch the axios
 * response envelope. 204s come back as undefined.
 */
export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const { data } = await http.request<T>({ url: path, method: "GET", ...options });
  return data;
}
