import { closeSocket } from "@/lib/realtime";
import { queryClient } from "@/lib/query-client";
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
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ApiError,
  api,
  clearTokens,
  readTokens,
  setSignedOutHandler,
  writeTokens,
  type Tokens,
} from "@/lib/api-client";
import type { AgeGroup } from "@/api/ages";
import { reportReferral } from "@/lib/referral";

/** The signed-in account, remembered for a fast next launch. */
const ME_KEY = "forooms.me";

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
  /** Still called "Friend" (a social sign-up that shared no name): asked once to pick one. */
  needsName?: boolean;
  /** Which space the account lives in. Absent on servers that predate ages. */
  ageGroup?: AgeGroup;
  /** Kids only: whether a grown-up has approved the account yet. */
  parentApproved?: boolean;
  /** Profile extras (Edit profile). */
  pronouns?: string;
  location?: string;
  link?: string;
  /** One emoji shown on the profile photo. */
  vibe?: string;
  /** The card behind the profile header (theme/cards.ts id). */
  profileCard?: string | null;
  coverUrl?: string | null;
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
  /** `authorizationCode`: Apple only, so the server can revoke the sign-in when the account is deleted. */
  signInWithProvider: (provider: "google" | "apple", idToken: string, displayName?: string, authorizationCode?: string) => Promise<void>;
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
    // A new session starts with nothing cached from whoever was here before.
    queryClient.clear();
    setUser(res.user);
  }, []);

  // A refresh that fails deep inside a query still has to clear the UI.
  useEffect(() => {
    setSignedOutHandler(() => {
      queryClient.clear();
      setUser(null);
    });
    return () => setSignedOutHandler(null);
  }, []);

  // Remember who's signed in, so the next launch can open straight into the
  // app instead of waiting on the server.
  useEffect(() => {
    if (!ready) return;
    if (user) void AsyncStorage.setItem(ME_KEY, JSON.stringify(user)).catch(() => undefined);
    else void AsyncStorage.removeItem(ME_KEY).catch(() => undefined);
  }, [user, ready]);

  // Resume a stored session on cold start. With a remembered account the app
  // opens at once and checks with the server in the background. Only the
  // server saying the session is over signs you out; a weak signal, a timeout
  // or a server waking up keeps you signed in.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const tokens = await readTokens().catch(() => null);
      if (!tokens) {
        if (!cancelled) setReady(true);
        return;
      }
      const cached = await AsyncStorage.getItem(ME_KEY).catch(() => null);
      if (cached && !cancelled) {
        try {
          setUser(JSON.parse(cached) as Me);
          setReady(true);
        } catch {
          // A broken cache: wait for the server below instead.
        }
      }
      for (let attempt = 0; attempt < 3 && !cancelled; attempt++) {
        try {
          const { user: me } = await api<{ user: Me }>("/users/me");
          if (!cancelled) setUser(me);
          break;
        } catch (e) {
          // The session really ended: the client has already cleared it.
          if (e instanceof ApiError && e.status === 401) {
            if (!cancelled) setUser(null);
            break;
          }
          // Couldn't reach the server: try again shortly, staying signed in.
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
      if (!cancelled) setReady(true);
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
    async (provider, idToken, displayName, authorizationCode) => {
      adopt(
        await api<AuthResponse>(`/auth/${provider}`, {
          method: "POST",
          skipAuth: true,
          data: { idToken, displayName, authorizationCode },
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
    // Nothing of this account's (feeds, chats, notifications, suggestions)
    // may show to the next one that signs in on this phone.
    queryClient.clear();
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
