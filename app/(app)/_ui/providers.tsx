"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, use, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, bootstrap, useSession, type Me } from "../../lib/forooms-api";
import { AuthFlow, type AuthMode } from "../../components/auth/auth-flow";
import { destinationFor } from "../../components/auth/social-buttons";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { CloseIcon } from "./icons";
import { ToastProvider, spring } from "./motion";
import { refreshPushSubscription } from "../../lib/web-push";
import { LiveProvider } from "../../lib/live";
import { onboardedHere } from "../../lib/account";

/** Pages a signed-in person who hasn't onboarded yet is never sent away from. */
const ONBOARDING_EXEMPT = ["/onboarding", "/complete-profile", "/signin", "/signup", "/privacy", "/terms", "/community-guidelines", "/welcome", "/parent-consent"];

/**
 * App-wide state for the web app: the data cache, the restored session, and
 * the log in / sign up modal any action can open ("Sign in to follow Ada").
 */
const AuthPromptContext = createContext<(reason?: string, mode?: AuthMode) => void>(() => undefined);
export const useAuthPrompt = () => use(AuthPromptContext);

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }),
  );
  const [auth, setAuth] = useState<{ reason: string | null; mode: AuthMode } | null>(null);
  // Stable, so pages can open it from an effect without looping.
  const openAuth = useCallback((r?: string, mode: AuthMode = "login") => setAuth({ reason: r ?? null, mode }), []);

  useEffect(() => {
    void bootstrap();
  }, []);

  // Google and Apple sign-ups have no birth year yet, and the kids rules need
  // one, so they finish that step before using the app.
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  // Switching accounts (or signing out) drops everything cached for the last
  // one, so nothing of theirs shows to whoever signs in next in this browser.
  const who = session.status === "signedIn" ? (session.user?.id ?? null) : session.status === "signedOut" ? null : undefined;
  const lastWho = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (who === undefined) return;
    if (lastWho.current !== undefined && lastWho.current !== who) client.clear();
    lastWho.current = who;
  }, [who, client]);
  // /signin and /signup are the same modal over the feed; closing it there goes home.
  const onAuthPage = pathname === "/signin" || pathname === "/signup";
  function closeAuth() {
    setAuth(null);
    if (onAuthPage) router.replace("/");
  }
  function afterSignIn(user: Me) {
    setAuth(null);
    if (user.needsAge) router.push("/complete-profile");
    else if (onAuthPage) router.replace(destinationFor(user));
  }
  useEffect(() => {
    if (!auth) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeAuth();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  const needsAge = Boolean(session.user?.needsAge);
  useEffect(() => {
    if (needsAge) router.replace("/complete-profile");
  }, [needsAge, router]);

  // New accounts go through onboarding once (topics, photo, people, alerts),
  // as in the app. Never away from the pages someone may need first.
  const userId = session.user?.id;
  const needsOnboarding = Boolean(session.user?.needsOnboarding) && !needsAge;
  const onboardingExempt = ONBOARDING_EXEMPT.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  useEffect(() => {
    if (needsOnboarding && userId && !onboardingExempt && !onboardedHere(userId)) router.replace("/onboarding");
  }, [needsOnboarding, userId, onboardingExempt, router]);

  // Someone arriving from a push notification or a shared link: counted once
  // for the team's growth numbers, then the tag is tidied out of the address.
  useEffect(() => {
    const url = new URL(location.href);
    const via = url.searchParams.get("via");
    if (via !== "push" && via !== "share") return;
    void api("/metrics/arrival", { method: "POST", json: { via } }).catch(() => undefined);
    url.searchParams.delete("via");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  }, []);

  // Browsers rotate push subscriptions now and then; keep the API's copy fresh.
  const signedIn = session.status === "signedIn";
  useEffect(() => {
    if (signedIn) void refreshPushSubscription();
  }, [signedIn]);

  return (
    <QueryClientProvider client={client}>
      {/* "user": every animation follows the system's reduce-motion setting. */}
      <MotionConfig reducedMotion="user">
      <ToastProvider>
      <AuthPromptContext value={openAuth}>
        {/* The live room you're in, kept across pages so the audio carries on. */}
        <LiveProvider>{children}</LiveProvider>
        <AnimatePresence>
          {auth ? (
            <motion.div
              key="auth"
              className="au-modal"
              role="dialog"
              aria-modal="true"
              aria-label={auth.mode === "login" ? "Log in" : "Sign up"}
              onClick={closeAuth}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                className="au-card"
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, y: 24, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.98 }}
                transition={spring}
              >
                <button className="au-close" aria-label="Close" onClick={closeAuth}>
                  <CloseIcon />
                </button>
                <AuthFlow key={`${auth.mode}:${auth.reason ?? ""}`} initialMode={auth.mode} reason={auth.reason} onDone={afterSignIn} />
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </AuthPromptContext>
      </ToastProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
