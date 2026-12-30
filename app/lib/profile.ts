"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { api, useSession } from "./forooms-api";
import type { Author } from "./types";

/**
 * Profile hooks for the website: the people lists (followers, following,
 * friends), who follows you (to tell "follow back" and "friends" apart) and
 * your topics. Same endpoints as the app (mobile/src/api/users.ts, feed.ts).
 */

/** `followsViewer`: they follow you (servers from Dec 2026 on send it). */
export type Person = Author & { viewerFollowing?: boolean; followsViewer?: boolean };
type UsersPage = { users: Person[]; nextCursor: string | null };
export type PeopleKind = "followers" | "following" | "friends";

/** As the app (mobile/src/api/feed.ts) and the server's PUT /feed/interests cap. */
export const MAX_INTERESTS = 12;
export const interestKey = (topic: string) => topic.trim().toLowerCase();

/** The app's pronoun chips and vibe emoji (mobile/src/app/edit-profile.tsx). */
export const PRONOUNS = ["she/her", "he/him", "they/them"];
export const VIBES = ["✨", "🔥", "😎", "🎧", "📚", "🙏", "⚽️", "🎨", "🌍", "💭", "😂", "❤️", "🌱", "☕️", "🎮", "🇬🇭"];
/** Photo colours for people without a photo (mobile/src/theme/pin.ts tileColors). */
export const SWATCHES = ["#EC5800", "#F7DDD0", "#BCE7E1", "#E7DDFC", "#F6E7A7", "#1F3B2D", "#2B2B6B"];

function usersPath(handle: string, kind: PeopleKind, cursor?: string, limit = 30) {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (cursor) qs.set("cursor", cursor);
  return `/users/${encodeURIComponent(handle)}/${kind}?${qs}`;
}

/** Every page of a list, up to `maxPages` of 50 (enough to compare lists). */
async function allUsers(handle: string, kind: PeopleKind, maxPages = 10) {
  const out: Person[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const page = await api<UsersPage>(usersPath(handle, kind, cursor, 50));
    out.push(...page.users);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return out;
}

/** /@handle/followers or /following, page by page. Follow buttons depend on the viewer. */
export function usePeople(handle: string, kind: PeopleKind, enabled = true) {
  const session = useSession();
  return useInfiniteQuery({
    queryKey: ["profile", handle.toLowerCase(), kind, session.user?.id ?? "anon"],
    enabled: enabled && session.status !== "loading",
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<UsersPage>(usersPath(handle, kind, pageParam)),
    getNextPageParam: (l: UsersPage) => l.nextCursor ?? undefined,
  });
}

/** Their friends: people who follow them and whom they follow back. */
export function useFriends(handle: string, enabled = true) {
  const session = useSession();
  return useQuery({
    queryKey: ["profile", handle.toLowerCase(), "friends", session.user?.id ?? "anon"],
    enabled: enabled && session.status !== "loading",
    queryFn: async () => {
      // The server's friends list; an older server without it falls back to
      // the overlap of followers and following.
      try {
        return await allUsers(handle, "friends");
      } catch {
        const [followers, following] = await Promise.all([allUsers(handle, "followers"), allUsers(handle, "following")]);
        const theyFollow = new Set(following.map((p) => p.id));
        return followers.filter((p) => theyFollow.has(p.id));
      }
    },
  });
}

/**
 * Ids of the people who follow you, so a list can say "follow back" or
 * "friends". The lists only say whether you follow each person, not whether
 * they follow you.
 */
export function useMyFollowerIds() {
  const session = useSession();
  const handle = session.user?.handle;
  const q = useQuery({
    queryKey: ["profile", handle?.toLowerCase() ?? "", "follower-ids", session.user?.id ?? "anon"],
    enabled: Boolean(handle),
    staleTime: 60_000,
    queryFn: async () => (await allUsers(handle!, "followers")).map((p) => p.id),
  });
  return useMemo(() => new Set(q.data ?? []), [q.data]);
}

/* -------------------------------------------------------------- topics ---- */

type FeedSettings = { personalized: boolean; interests: string[] };
/** Shared with the settings page. */
const settingsKey = ["feed-settings"];

export function useFeedSettings(enabled = true) {
  return useQuery({ queryKey: settingsKey, enabled, queryFn: () => api<FeedSettings>("/feed/settings") });
}

/** Follow or unfollow one topic. Interests save as a whole list, optimistically. */
export function useToggleInterest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ topic, on }: { topic: string; on: boolean }) => {
      const current = client.getQueryData<FeedSettings>(settingsKey)?.interests ?? [];
      const key = interestKey(topic);
      const next = on ? [...new Set([...current, key])].slice(0, MAX_INTERESTS) : current.filter((t) => t !== key);
      client.setQueryData<FeedSettings>(settingsKey, (old) => ({ personalized: old?.personalized ?? true, interests: next }));
      await api("/feed/interests", { method: "PUT", json: { topics: next } });
      return current;
    },
    onError: () => client.invalidateQueries({ queryKey: settingsKey }),
    onSuccess: () => client.removeQueries({ queryKey: ["posts", "feed", "foryou"] }),
  });
}

/* --------------------------------------------------------------- links ---- */

/** "example.com/me" from "https://example.com/me/". */
export function prettyLink(url: string) {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

/** Copies the profile link, or opens the share sheet where the browser has one. */
export async function shareProfile(person: { handle: string; displayName: string }): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  const url = `${location.origin}/@${person.handle}`;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  if (touch && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: `${person.displayName} on Forooms`, url });
      return "shared";
    } catch (err) {
      if ((err as Error).name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}
