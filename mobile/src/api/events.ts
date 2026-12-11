import { useEffect } from "react";
import { AppState } from "react-native";
import { api } from "@/lib/api-client";
import type { ApiPost } from "./types";

/**
 * What the feed learns from: how long each post was on screen, which posts
 * were opened, shared, or led to a profile. Likes, saves, replies, votes,
 * reactions and "see more/less" are learned from their own endpoints, so
 * they are not sent here.
 *
 * Contract:
 *   POST /feed/events { events: Event[] } → 202
 *     Event = { type: "view", postId, dwellMs }
 *           | { type: "open" | "share" | "profile_tap", postId, source?, position? }
 *
 * Events are batched: sent every 10 seconds, at 25 queued, and when the app
 * goes to the background. A failed send is dropped rather than retried — a
 * lost view costs a little ranking signal, a retry storm costs battery.
 */
export type FeedEvent =
  | { type: "view"; postId: string; dwellMs: number }
  | { type: "open" | "share" | "profile_tap"; postId: string; source?: string; position?: number };

const FLUSH_MS = 10_000;
const MAX_BATCH = 25;
/** Shorter than this is a scroll-past, not a look; not worth a row. */
const MIN_DWELL_MS = 300;

let queue: FeedEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function schedule() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flushEvents();
  }, FLUSH_MS);
}

export async function flushEvents() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (queue.length === 0) return;
  const batch = queue.slice(0, 100);
  queue = queue.slice(100);
  try {
    await api("/feed/events", { method: "POST", data: { events: batch } });
  } catch {
    // Dropped on purpose; see the note at the top.
  }
  if (queue.length) schedule();
}

export function track(event: FeedEvent) {
  if (event.type === "view" && event.dwellMs < MIN_DWELL_MS) return;
  queue.push(event);
  if (queue.length >= MAX_BATCH) void flushEvents();
  else schedule();
}

/** Open, share or profile tap on a post, carrying the feed slot it came from. */
export function trackPost(type: "open" | "share" | "profile_tap", post: Pick<ApiPost, "id" | "rank">) {
  track({
    type,
    postId: post.id,
    ...(post.rank ? { source: post.rank.source, position: post.rank.position } : {}),
  });
}

AppState.addEventListener("change", (state) => {
  if (state !== "active") void flushEvents();
});

/* ------------------------------------------------------------ dwell ---- */

/**
 * Accumulates time-on-screen per post. The grid tells it which posts are at
 * least half visible after every scroll; posts that leave are reported with
 * the time they were in view. `pause` (screen blurred, app backgrounded)
 * closes every open interval.
 */
export class DwellTracker {
  private since = new Map<string, number>();
  private paused = false;

  update(visible: Iterable<string>, now = Date.now()) {
    if (this.paused) return;
    const next = new Set(visible);
    for (const [id, start] of this.since) {
      if (!next.has(id)) {
        this.since.delete(id);
        track({ type: "view", postId: id, dwellMs: now - start });
      }
    }
    for (const id of next) if (!this.since.has(id)) this.since.set(id, now);
  }

  pause(now = Date.now()) {
    this.paused = true;
    for (const [id, start] of this.since) track({ type: "view", postId: id, dwellMs: now - start });
    this.since.clear();
  }

  resume() {
    this.paused = false;
  }
}

/**
 * For a post's own screen: records the open, and the time spent on the screen
 * as a view when the person leaves it. Time spent reading a post and its
 * replies is the strongest "this was worth it" signal the app has.
 */
export function useTrackPostScreen(postId: string | undefined) {
  useEffect(() => {
    if (!postId) return;
    track({ type: "open", postId });
    let start = Date.now();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") start = Date.now();
      else track({ type: "view", postId, dwellMs: Date.now() - start });
    });
    return () => {
      sub.remove();
      if (AppState.currentState === "active") track({ type: "view", postId, dwellMs: Date.now() - start });
    };
  }, [postId]);
}
