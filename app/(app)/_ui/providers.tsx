"use client";

import Link from "next/link";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { bootstrap, useSession } from "../../lib/forooms-api";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { CloseIcon } from "./icons";
import { ToastProvider, spring } from "./motion";
import { refreshPushSubscription } from "../../lib/web-push";

/**
 * App-wide state for the web app: the data cache, the restored session, and
 * the "sign in to do that" prompt any action can raise.
 */
const AuthPromptContext = createContext<(reason?: string) => void>(() => undefined);
export const useAuthPrompt = () => use(AuthPromptContext);

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }),
  );
  const [reason, setReason] = useState<string | null>(null);

  useEffect(() => {
    void bootstrap();
  }, []);

  // Google and Apple sign-ups have no birth year yet, and the kids rules need
  // one, so they finish that step before using the app.
  const router = useRouter();
  const session = useSession();
  const needsAge = Boolean(session.user?.needsAge);
  useEffect(() => {
    if (needsAge) router.replace("/signup/finish");
  }, [needsAge, router]);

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
      <AuthPromptContext value={(r) => setReason(r ?? "Sign in to join the conversation.")}>
        {children}
        <AnimatePresence>
        {reason ? (
          <motion.div
            key="auth"
            className="fx-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Sign in"
            onClick={() => setReason(null)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="fx-modal__card"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 30, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.97 }}
              transition={spring}
            >
              <button className="fx-icon-btn fx-modal__close" aria-label="Close" onClick={() => setReason(null)}>
                <CloseIcon />
              </button>
              <p className="fx-wordmark fx-wordmark--lg">forooms</p>
              <h2>{reason}</h2>
              <p className="fx-muted">Follow people and topics, like and save posts, and talk in forums.</p>
              <Link className="fx-btn fx-btn--primary fx-btn--block" href="/signup" onClick={() => setReason(null)}>
                Create an account
              </Link>
              <Link className="fx-btn fx-btn--block" href="/signin" onClick={() => setReason(null)}>
                Sign in
              </Link>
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
