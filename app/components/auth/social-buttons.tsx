"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, signInWithProvider, type Me } from "../../lib/forooms-api";
import { APPLE_SERVICES_ID, GOOGLE_CLIENT_ID, mountGoogleButton, signInWithApple } from "../../lib/social-auth";

const message = (err: unknown) => (err instanceof ApiError ? err.message : "Couldn't connect. Try again.");

/** Where someone goes after signing in: finish setup first if the account has no age yet. */
export function destinationFor(user: Me) {
  if (user.needsAge) return "/complete-profile";
  return user.role === "moderator" || user.role === "admin" ? "/admin" : "/";
}

/**
 * "Continue with Google". Google draws its own button for this sign-in flow
 * (their rules); the dark pill version matches the rest of the options.
 * Until a client id is set it shows greyed out, marked "Soon".
 */
export function GoogleButton({ mode, onSignedIn, onError }: { mode: "login" | "signup"; onSignedIn: (u: Me) => void; onError: (m: string) => void }) {
  const slot = useRef<HTMLDivElement>(null);
  const done = useRef(onSignedIn);
  const fail = useRef(onError);
  useEffect(() => {
    done.current = onSignedIn;
    fail.current = onError;
  });
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !slot.current) return;
    mountGoogleButton(slot.current, {
      text: mode === "signup" ? "signup_with" : "continue_with",
      theme: "filled_black",
      onToken: (t) => {
        signInWithProvider("google", t)
          .then((u) => done.current(u))
          .catch((err) => fail.current(message(err)));
      },
    }).catch(() => fail.current("Google sign-in didn't load. Check your connection."));
  }, [mode]);
  if (!GOOGLE_CLIENT_ID) return <SoonOption icon={<GoogleLogo />} label="Continue with Google" />;
  return (
    <div className="au-google" ref={slot}>
      {/* Held in place until Google's own button loads over it. */}
      <button type="button" className="au-option" tabIndex={-1}>
        <GoogleLogo />
        <span>Continue with Google</span>
      </button>
    </div>
  );
}

export function AppleButton({ onSignedIn, onError }: { onSignedIn: (u: Me) => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  if (!APPLE_SERVICES_ID) return <SoonOption icon={<AppleLogo />} label="Continue with Apple" />;
  return (
    <button
      type="button"
      className="au-option"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await signInWithApple();
          if (r) onSignedIn(await signInWithProvider("apple", r.idToken, r.name));
        } catch (err) {
          onError(err instanceof ApiError ? err.message : "Apple sign-in didn't work. Try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <AppleLogo />
      <span>{busy ? "Signing in…" : "Continue with Apple"}</span>
    </button>
  );
}

/** A way in that isn't ready yet: visible, greyed out, not clickable. */
export function SoonOption({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <button type="button" className="au-option is-soon" disabled aria-disabled="true" title="Coming soon">
      {icon}
      <span>{label}</span>
      <em className="au-soon">Soon</em>
    </button>
  );
}

export function QrIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 18v3" />
    </svg>
  );
}

export function FacebookLogo() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="11" fill="#1877F2" />
      <path fill="#fff" d="M13.4 19.5v-5.8h1.9l.3-2.3h-2.2V9.9c0-.7.2-1.1 1.1-1.1h1.2V6.8c-.2 0-.9-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.6H9v2.3h1.9v5.8z" />
    </svg>
  );
}

function GoogleLogo() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function AppleLogo() {
  return (
    <svg width="20" height="24" viewBox="0 0 17 20" aria-hidden>
      <path fill="currentColor" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1zM11.6 3c.7-.9 1.2-2 1-3.2-1 .1-2.2.7-3 1.5-.6.7-1.2 1.9-1 3.1 1.1.1 2.3-.6 3-1.4z" />
    </svg>
  );
}
