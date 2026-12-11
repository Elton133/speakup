"use client";

import { api } from "./forooms-api";

/**
 * What the feed learns from on the web: time each post was on screen, plus
 * opens, shares and profile taps. Same contract as the app (POST /feed/events),
 * batched every 10 seconds and flushed when the tab is hidden.
 */
type FeedEvent =
  | { type: "view"; postId: string; dwellMs: number }
  | { type: "open" | "share" | "profile_tap"; postId: string; source?: string; position?: number };

const queue: FeedEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

export function flushEvents() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!queue.length) return;
  const events = queue.splice(0, 100);
  api("/feed/events", { method: "POST", json: { events }, keepalive: true }).catch(() => undefined);
}

export function track(event: FeedEvent) {
  if (event.type === "view" && event.dwellMs < 300) return;
  queue.push(event);
  if (queue.length >= 25) flushEvents();
  else timer ??= setTimeout(flushEvents, 10_000);
}

export function trackPost(type: "open" | "share" | "profile_tap", post: { id: string; rank?: { source: string; position: number } | null }) {
  track({ type, postId: post.id, ...(post.rank ? { source: post.rank.source, position: post.rank.position } : {}) });
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushEvents();
  });
}

/** Tracks how long one post at a time is on screen (the feed's active slide). */
export class Dwell {
  private current: { id: string; since: number } | null = null;
  show(id: string | null) {
    const now = Date.now();
    if (this.current && this.current.id !== id) track({ type: "view", postId: this.current.id, dwellMs: now - this.current.since });
    if (!id) this.current = null;
    else if (this.current?.id !== id) this.current = { id, since: now };
  }
}
