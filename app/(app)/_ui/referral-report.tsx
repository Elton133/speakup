"use client";

import { useEffect, useRef } from "react";
import { api, useSession } from "../../lib/forooms-api";

/** Set by /join/<handle>: whose invite link brought this browser here. */
const REFERRAL_KEY = "forooms.referral";

/**
 * Credits a friend's invite link wherever the sign-up happened. The join page
 * remembers the handle; once anyone is signed in on any page, it's reported
 * once (the server only counts it for a new account) and forgotten — like the
 * app's lib/referral.ts.
 */
export function ReferralReport() {
  const session = useSession();
  const sent = useRef(false);
  useEffect(() => {
    if (session.status !== "signedIn" || sent.current) return;
    let ref: string | null = null;
    try {
      ref = localStorage.getItem(REFERRAL_KEY);
    } catch {
      return;
    }
    if (!ref) return;
    sent.current = true;
    void api("/users/me/referral", { method: "POST", json: { ref } })
      .catch(() => undefined)
      .finally(() => {
        try {
          localStorage.removeItem(REFERRAL_KEY);
        } catch {
          /* nothing to clean up */
        }
      });
  }, [session.status]);
  return null;
}
