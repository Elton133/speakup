import { useSyncExternalStore } from "react";
import { api } from "@/lib/api-client";

/**
 * "See more like this" / "See less like this".
 *
 * Client side first: "less" hides the post from every feed on this device at
 * once, and the last action can be undone from the toast. The signal is also
 * sent to `POST /posts/:id/feedback { signal: "more" | "less" }` (and removed
 * with `DELETE` on undo) for ranking. That endpoint does not exist on the
 * server yet; until it does, the request fails quietly and the local
 * behaviour still works.
 */
export type FeedbackSignal = "more" | "less";

type Last = { postId: string; signal: FeedbackSignal; at: number } | null;

let hidden: ReadonlySet<string> = new Set();
let last: Last = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function send(postId: string, method: "POST" | "DELETE", signal?: FeedbackSignal) {
  api(`/posts/${postId}/feedback`, { method, data: signal ? { signal } : undefined }).catch(() => {
    // Not live on the server yet — the local effect is what the person sees.
  });
}

export function sendFeedback(postId: string, signal: FeedbackSignal) {
  if (signal === "less") hidden = new Set([...hidden, postId]);
  last = { postId, signal, at: Date.now() };
  emit();
  send(postId, "POST", signal);
}

export function undoFeedback() {
  if (!last) return;
  const { postId, signal } = last;
  if (signal === "less") {
    const next = new Set(hidden);
    next.delete(postId);
    hidden = next;
  }
  last = null;
  emit();
  send(postId, "DELETE");
}

export function dismissFeedback() {
  if (!last) return;
  last = null;
  emit();
}

/** Ids hidden with "See less". Feeds filter these out. */
export function useHiddenPosts() {
  return useSyncExternalStore(subscribe, () => hidden);
}

/** The most recent action, for the Undo toast. */
export function useLastFeedback() {
  return useSyncExternalStore(subscribe, () => last);
}
