import { closeSocket } from "@/lib/realtime";
import { unregisterPushNotificationsAsync } from "@/services/notifications";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import {
  api,
  clearTokens,
  readTokens,
  setSignedOutHandler,
  writeTokens,
  type Tokens,
} from "@/lib/api-client";
import type { AgeGroup } from "@/api/ages";
import { reportReferral } from "@/lib/referral";

export type Me = {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  avatarColor: string;
  /** Null for accounts made with a phone number alone. */
  email: string | null;
  phone?: string | null;
  hasPassword?: boolean;
  isDiscoverable: boolean;
  standing: { state: string; strikes: number };
  /** True for accounts made by social sign-in that have not given a birth year yet. */
  /** True until a new member finishes (or skips) the first-run steps. */
  needsOnboarding?: boolean;
  needsAge?: boolean;
  /** Which space the account lives in. Absent on servers that predate ages. */
  ageGroup?: AgeGroup;
  /** Kids only: whether a grown-up has approved the account yet. */
  parentApproved?: boolean;
};

type AuthResponse = Tokens & { user: Me };

export type CodeChannel = "sms" | "email";

type AuthContextValue = {
  user: Me | null;
  /** False until the stored session has been checked. Gate routing on this. */
  ready: boolean;
  /** Password log-in with a phone number, an email or an @handle. */
  signIn: (identifier: string, password: string) => Promise<void>;
  /** Sends a 6-digit code by text (Ghana numbers) or email. */
  /** With codes switched off on the server, a new sign-up comes back with its `ticket` directly. */
  sendCode: (channel: CodeChannel, to: string) => Promise<{ expiresIn: number; resendIn: number; ticket?: string }>;
  /**
   * Checks a code. An existing account is signed in ("signedIn"); a new
   * number or address gets a ticket for {@link completeSignup}.
   */
  verifyCode: (channel: CodeChannel, to: string, code: string) => Promise<{ signedIn: true } | { needsSignup: true; ticket: string }>;
  /** Creates the account for a verified phone or email, and signs in. */
  completeSignup: (input: { ticket: string; displayName: string; handle: string; birthDate: string; parentEmail?: string; password?: string }) => Promise<void>;
  signUp: (input: {
    email: string;
    password: string;
    handle: string;
    displayName: string;
    /** From the "When were you born?" step; the server derives ageGroup. */
    birthYear?: number;
    /** Required by the server when birthYear puts the person under 13. */
    parentEmail?: string;
  }) => Promise<void>;
  signInWithProvider: (provider: "google" | "apple", idToken: string, displayName?: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  /**
   * Starts a reset. Resolves the same way whether or not the address has an
   * account — the server will not say, so the UI must not imply that it did.
   */
  requestPasswordReset: (email: string) => Promise<void>;
  /** Finishes a reset. The server signs the user in, so this adopts the session. */
  resetPassword: (token: string, password: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const value = use(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);

  const adopt = useCallback(async (res: AuthResponse) => {
    await writeTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    setUser(res.user);
  }, []);

  // A refresh that fails deep inside a query still has to clear the UI.
  useEffect(() => {
    setSignedOutHandler(() => setUser(null));
    return () => setSignedOutHandler(null);
  }, []);

  // Resume a stored session on cold start.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (await readTokens()) {
          const { user: me } = await api<{ user: Me }>("/users/me");
          if (!cancelled) setUser(me);
        }
      } catch {
        // An unusable stored session is the same as no session.
        await clearTokens();
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback<AuthContextValue["signIn"]>(
    async (identifier, password) => {
      adopt(await api<AuthResponse>("/auth/login", { method: "POST", skipAuth: true, data: { identifier, password } }));
    },
    [adopt],
  );

  const sendCode = useCallback<AuthContextValue["sendCode"]>(
    (channel, to) => api("/auth/otp/send", { method: "POST", skipAuth: true, data: { channel, to } }),
    [],
  );

  const verifyCode = useCallback<AuthContextValue["verifyCode"]>(
    async (channel, to, code) => {
      const res = await api<AuthResponse | { needsSignup: true; ticket: string }>("/auth/otp/verify", {
        method: "POST",
        skipAuth: true,
        data: { channel, to, code },
      });
      if ("needsSignup" in res) return { needsSignup: true, ticket: res.ticket };
      await adopt(res);
      return { signedIn: true };
    },
    [adopt],
  );

  const completeSignup = useCallback<AuthContextValue["completeSignup"]>(
    async (input) => {
      await adopt(await api<AuthResponse>("/auth/otp/complete", { method: "POST", skipAuth: true, data: input }));
      // A friend's invite link brought them here: give that friend the credit.
      void reportReferral().catch(() => undefined);
    },
    [adopt],
  );

  const signUp = useCallback<AuthContextValue["signUp"]>(
    async (input) => {
      adopt(await api<AuthResponse>("/auth/register", { method: "POST", skipAuth: true, data: input }));
      void reportReferral().catch(() => undefined);
    },
    [adopt],
  );

  const signInWithProvider = useCallback<AuthContextValue["signInWithProvider"]>(
    async (provider, idToken, displayName) => {
      adopt(
        await api<AuthResponse>(`/auth/${provider}`, {
          method: "POST",
          skipAuth: true,
          data: { idToken, displayName },
        }),
      );
    },
    [adopt],
  );

  const signOut = useCallback(async () => {
    const tokens = await readTokens();
    // Clear locally first: signing out must work offline and must never block
    // on the network. The server call is best-effort revocation.
    // This phone stops receiving the account's pushes, and the live
    // connection closes so the next sign-in connects as the new account.
    await unregisterPushNotificationsAsync().catch(() => undefined);
    closeSocket();
    await clearTokens();
    setUser(null);
    if (tokens) {
      await api("/auth/logout", {
        method: "POST",
        skipAuth: true,
        data: { refreshToken: tokens.refreshToken },
      }).catch(() => undefined);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const { user: me } = await api<{ user: Me }>("/users/me");
    setUser(me);
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    await api("/auth/forgot-password", {
      method: "POST",
      skipAuth: true,
      data: { email },
    });
  }, []);

  const resetPassword = useCallback<AuthContextValue["resetPassword"]>(
    async (token, password) => {
      // Resetting revokes every other session server-side, so the tokens this
      // returns are the only live ones — adopting them is what keeps the user
      // signed in rather than bouncing them back to the sign-in screen.
      adopt(
        await api<AuthResponse>("/auth/reset-password", {
          method: "POST",
          skipAuth: true,
          data: { token, password },
        }),
      );
    },
    [adopt],
  );

  const value = useMemo(
    () => ({
      user,
      ready,
      signIn,
      sendCode,
      verifyCode,
      completeSignup,
      signUp,
      signInWithProvider,
      signOut,
      refreshUser,
      requestPasswordReset,
      resetPassword,
    }),
    [
      user,
      ready,
      signIn,
      sendCode,
      verifyCode,
      completeSignup,
      signUp,
      signInWithProvider,
      signOut,
      refreshUser,
      requestPasswordReset,
      resetPassword,
    ],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}
