"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useSession } from "../../lib/forooms-api";

const laterKey = (id: string) => `forooms.namePrompt.later.${id}`;
const listeners = new Set<() => void>();
function dismissed(id: string) {
  try {
    return localStorage.getItem(laterKey(id)) === "1";
  } catch {
    return false;
  }
}

/**
 * Once, for accounts still called "Friend" (Apple or Google shared no name at
 * sign-up): a nudge to add their own, like the app's name prompt. Dismissed
 * for good in this browser with ×.
 */
export function NameBanner() {
  const session = useSession();
  const me = session.status === "signedIn" ? session.user : null;
  const hidden = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (me ? dismissed(me.id) : true),
    () => true,
  );
  if (!me?.needsName || hidden) return null;
  return (
    <div className="fx-notice" style={{ display: "flex", alignItems: "center", gap: 12, margin: "12px 16px 0" }}>
      <span style={{ flex: 1 }}>
        People see you as <strong>&quot;Friend&quot;</strong>. <Link href="/settings/profile" style={{ color: "var(--accent, #EC5800)", fontWeight: 600 }}>Add your name</Link> so they know who you are.
      </span>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => {
          try {
            localStorage.setItem(laterKey(me.id), "1");
          } catch {
            /* private mode: it just shows again */
          }
          listeners.forEach((l) => l());
        }}
        style={{ background: "none", border: 0, color: "var(--muted)", fontSize: 20, cursor: "pointer" }}
      >
        ×
      </button>
    </div>
  );
}
