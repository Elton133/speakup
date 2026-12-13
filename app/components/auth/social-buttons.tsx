"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, signInWithProvider, type Me } from "../../lib/forooms-api";
import { APPLE_SERVICES_ID, GOOGLE_CLIENT_ID, mountGoogleButton, signInWithApple } from "../../lib/social-auth";

const DEV = process.env.NODE_ENV === "development";

/** Where someone goes after signing in: finish setup first if the account has no age yet. */
export function destinationFor(user: Me) {
  if (user.needsAge) return "/signup/finish";
  return user.role === "moderator" || user.role === "admin" ? "/admin" : "/";
}

/**
 * "Continue with Google" and "Continue with Apple". Each appears only once its
 * client id is configured; in development an unconfigured one shows a
 * placeholder so the layout can be checked.
 */
export function SocialButtons({ mode }: { mode: "signin" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"google" | "apple" | null>(null);
  const showGoogle = Boolean(GOOGLE_CLIENT_ID) || DEV;
  const showApple = Boolean(APPLE_SERVICES_ID) || DEV;

  async function finish(provider: "google" | "apple", idToken: string, name?: string | null) {
    setBusy(provider);
    setError(null);
    try {
      const user = await signInWithProvider(provider, idToken, name);
      router.push(destinationFor(user));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't connect. Try again.");
      setBusy(null);
    }
  }

  async function apple() {
    if (!APPLE_SERVICES_ID) return setError("Apple sign-in isn't switched on yet.");
    setError(null);
    try {
      const r = await signInWithApple();
      if (r) await finish("apple", r.idToken, r.name);
    } catch {
      setError("Apple sign-in didn't work. Try again.");
    }
  }

  if (!showGoogle && !showApple) return null;
  return (
    <div className="acct__social">
      {showGoogle ? <GoogleButton mode={mode} onToken={(t) => finish("google", t)} onError={setError} /> : null}
      {showApple ? (
        <button type="button" className="acct__provider" onClick={apple} disabled={busy !== null}>
          <AppleLogo />
          <span>{busy === "apple" ? "Signing in…" : "Continue with Apple"}</span>
        </button>
      ) : null}
      {error ? <p className="acct__error" role="alert">{error}</p> : null}
      <div className="acct__or" role="separator">
        <span>{mode === "signup" ? "or sign up with email" : "or use your email"}</span>
      </div>
    </div>
  );
}

function GoogleButton({ mode, onToken, onError }: { mode: "signin" | "signup"; onToken: (t: string) => void; onError: (m: string) => void }) {
  const slot = useRef<HTMLDivElement>(null);
  const handler = useRef(onToken);
  useEffect(() => {
    handler.current = onToken;
  });
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !slot.current) return;
    mountGoogleButton(slot.current, { text: mode === "signup" ? "signup_with" : "continue_with", onToken: (t) => handler.current(t) }).catch(() => onError("Google sign-in didn't load. Check your connection."));
  }, [mode, onError]);

  // Google draws its own button (their rules for this sign-in flow). Until it
  // loads, and in development without a client id, a matching placeholder holds the space.
  return (
    <div className="acct__google" ref={slot}>
      <button type="button" className="acct__provider" onClick={() => !GOOGLE_CLIENT_ID && onError("Google sign-in isn't switched on yet.")}>
        <GoogleLogo />
        <span>Continue with Google</span>
      </button>
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function AppleLogo() {
  return (
    <svg width="17" height="20" viewBox="0 0 17 20" aria-hidden>
      <path fill="currentColor" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1zM11.6 3c.7-.9 1.2-2 1-3.2-1 .1-2.2.7-3 1.5-.6.7-1.2 1.9-1 3.1 1.1.1 2.3-.6 3-1.4z" />
    </svg>
  );
}
