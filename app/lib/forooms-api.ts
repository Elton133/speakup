"use client";

import { useSyncExternalStore } from "react";

/**
 * The website's connection to the Forooms API — the same backend the app
 * uses.
 *
 * Session model (see server/src/modules/auth/web.ts):
 *  - The refresh token lives in an httpOnly cookie set by the API on
 *    /auth/web/*. This code never sees it; it cannot be stolen by a script.
 *  - The access token lives only in memory here. A reload loses it, and
 *    `bootstrap()` gets a fresh one from the cookie.
 *  - A random device id in a first-party cookie personalises the feed before
 *    sign-up and is merged into the account on sign-in.
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export type Me = {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  /** Null for accounts made with a phone number alone. */
  email: string | null;
  phone?: string | null;
  hasPassword?: boolean;
  role?: "member" | "moderator" | "admin";
  ageGroup?: "kids" | "teens" | "young_adults" | "adults";
  needsAge?: boolean;
  /** Still called "Friend" (a social sign-up that shared no name): asked once to pick one. */
  needsName?: boolean;
  /** New accounts go through onboarding (topics, photo, people) once. */
  needsOnboarding?: boolean;
  bio?: string;
  official?: boolean;
  isDiscoverable?: boolean;
  pronouns?: string;
  location?: string;
  link?: string;
  vibe?: string;
  profileCard?: string | null;
  coverUrl?: string | null;
};

export class ApiError extends Error {
  status: number;
  code: string;
  /** Extra detail some errors carry, e.g. the running live room's id on `live_exists`. */
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/* ------------------------------------------------------------ session ---- */

type Session = { status: "loading" | "signedOut" | "signedIn"; user: Me | null };
let session: Session = { status: "loading", user: null };
let accessToken: string | null = null;
const listeners = new Set<() => void>();
const set = (next: Session) => {
  session = next;
  for (const l of listeners) l();
};

export function useSession() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => session,
    () => session,
  );
}

/* ---------------------------------------------------------- device id ---- */

function deviceId() {
  const match = document.cookie.match(/(?:^|; )forooms_device=([A-Za-z0-9_-]+)/);
  if (match) return match[1]!;
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const id = Array.from(bytes, (b) => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"[b % 64]).join("");
  document.cookie = `forooms_device=${id}; Path=/; Max-Age=${60 * 60 * 24 * 400}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  return id;
}

/* ------------------------------------------------------------ requests ---- */

async function raw(path: string, init: RequestInit & { json?: unknown } = {}) {
  const web = path.startsWith("/auth/web/");
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    // The session cookie only ever goes to /auth/web on the API.
    credentials: web ? "include" : "omit",
    headers: {
      "content-type": "application/json",
      "x-device-id": deviceId(),
      ...(web ? { "x-forooms-web": "1" } : {}),
      ...(accessToken && !web ? { authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
    body: init.json === undefined ? init.body : JSON.stringify(init.json),
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = body?.error ?? {};
    throw new ApiError(res.status, err.code ?? "error", err.message ?? "Something went wrong. Please try again.", err.details);
  }
  return body;
}

let refreshing: Promise<boolean> | null = null;
/** Gets a new access token from the session cookie. One at a time. */
async function refresh() {
  refreshing ??= raw("/auth/web/refresh", { method: "POST" })
    .then((b: { accessToken: string }) => {
      accessToken = b.accessToken;
      return true;
    })
    .catch(() => {
      accessToken = null;
      return false;
    })
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

/** Calls the API, refreshing the access token once on a 401. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  try {
    return await raw(path, init);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && !path.startsWith("/auth/web/") && (await refresh())) {
      return raw(path, init);
    }
    if (err instanceof ApiError && err.status === 401) set({ status: "signedOut", user: null });
    throw err;
  }
}

/** The current access token, for the live connection. Refreshes if needed. */
export async function getAccessToken() {
  if (!accessToken) await refresh();
  return accessToken;
}

/* -------------------------------------------------------------- auth ---- */

/**
 * A plain flag on this site saying "a session cookie probably exists". It is
 * not a credential (the real token is the API's httpOnly cookie); it only
 * saves a signed-out visitor a pointless refresh call on every page load.
 */
const HINT = "forooms_signed_in";
function setHint(on: boolean) {
  document.cookie = on
    ? `${HINT}=1; Path=/; Max-Age=${60 * 60 * 24 * 30}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`
    : `${HINT}=; Path=/; Max-Age=0`;
}

/** Restores a session from the cookie on page load. */
export async function bootstrap() {
  if (session.status !== "loading") return;
  if (!document.cookie.includes(`${HINT}=1`)) return set({ status: "signedOut", user: null });
  if (!(await refresh())) {
    setHint(false);
    return set({ status: "signedOut", user: null });
  }
  try {
    const { user } = await api<{ user: Me }>("/users/me");
    set({ status: "signedIn", user });
  } catch {
    set({ status: "signedOut", user: null });
  }
}

/** Re-reads the signed-in account (after editing the profile) so every page shows the change. */
export async function refreshUser() {
  const { user } = await api<{ user: Me }>("/users/me");
  set({ status: "signedIn", user });
  return user;
}

function adopt(body: { user: Me; accessToken: string }) {
  accessToken = body.accessToken;
  setHint(true);
  set({ status: "signedIn", user: body.user });
  return body.user;
}

/** Password log-in with a phone number, an email or an @handle. */
export async function signIn(identifier: string, password: string) {
  return adopt(await raw("/auth/web/login", { method: "POST", json: { identifier, password } }));
}

/* ------------------------------------------------- one-time codes ---- */

export type CodeChannel = "sms" | "email";

/** Sends a 6-digit code by text or email. */
export async function sendCode(channel: CodeChannel, to: string): Promise<{ expiresIn: number; resendIn: number }> {
  return raw("/auth/web/otp/send", { method: "POST", json: { channel, to } });
}

/**
 * Checks a code. An existing account is signed in; a new number or address
 * gets a ticket to finish signing up with {@link completeSignup}.
 */
export async function verifyCode(channel: CodeChannel, to: string, code: string): Promise<{ user: Me } | { needsSignup: true; ticket: string }> {
  const body = await raw("/auth/web/otp/verify", { method: "POST", json: { channel, to, code } });
  if (body?.needsSignup) return { needsSignup: true, ticket: body.ticket };
  return { user: adopt(body) };
}

export async function completeSignup(input: { ticket: string; displayName: string; handle: string; birthDate: string; parentEmail?: string; password?: string }) {
  return adopt(await raw("/auth/web/otp/complete", { method: "POST", json: input }));
}

export async function signUp(input: {
  email: string;
  password: string;
  handle: string;
  displayName: string;
  birthYear: number;
  parentEmail?: string;
}) {
  return adopt(await raw("/auth/web/register", { method: "POST", json: input }));
}

/** Google or Apple: the browser got an ID token, the API turns it into a session. */
export async function signInWithProvider(provider: "google" | "apple", idToken: string, displayName?: string | null) {
  return adopt(await raw(`/auth/web/${provider}`, { method: "POST", json: { idToken, ...(displayName ? { displayName } : {}) } }));
}

/**
 * Social sign-ups arrive without a birth year (and often without a name);
 * the year is set once, here, with the name and username they choose.
 */
export async function setBirthYear(birthYear: number, parentEmail?: string, profile?: { displayName: string; handle: string }) {
  const { user } = await api<{ user: Me }>("/users/me/age", {
    method: "PUT",
    json: { birthYear, ...(parentEmail ? { parentEmail } : {}), ...(profile ?? {}) },
  });
  set({ status: "signedIn", user });
  return user;
}

export async function signOut() {
  // This browser stops getting the account's notifications. Done first,
  // while the session can still tell the API to forget it.
  await import("./web-push").then((m) => m.forgetPushOnSignOut()).catch(() => undefined);
  accessToken = null;
  setHint(false);
  set({ status: "signedOut", user: null });
  await raw("/auth/web/logout", { method: "POST" }).catch(() => undefined);
}
