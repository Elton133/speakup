"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "./forooms-api";
import type { Author, Notification, Post } from "./types";

/**
 * Data hooks for search, activity, settings and onboarding. Same API as the
 * phone app (mobile/src/api/account.ts, search.ts, users.ts).
 */

/* -------------------------------------------------------------- search ---- */

export type SearchPerson = Author & { viewerFollowing: boolean };
export type SearchForoom = {
  id: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  memberCount: number;
  joined: boolean;
};
export type SearchCircle = { id: string; name: string; description: string; color: string; memberCount: number; joined: boolean };
export type SearchResults = {
  people: SearchPerson[];
  forums: SearchForoom[];
  circles: SearchCircle[];
  topics: { topic: string; count: number }[];
  posts: Post[];
};

/** GET /search?q= — waits for the session so joined / following are right. */
export function useSearchAll(term: string) {
  const s = useSession();
  return useQuery({
    queryKey: ["search", term, s.user?.id ?? "anon"],
    enabled: term.length > 0 && s.status !== "loading",
    queryFn: () => api<SearchResults>(`/search?q=${encodeURIComponent(term)}`),
    placeholderData: (prev) => prev,
  });
}

export type SuggestedPerson = Author & { followedByYourFollows?: number; followers?: number; friends?: number };

/** GET /users/suggested: who to follow, the official account first until followed. */
export function useSuggestedPeople(enabled: boolean) {
  return useQuery({
    queryKey: ["suggested-people"],
    enabled,
    queryFn: () => api<{ people: SuggestedPerson[] }>("/users/suggested"),
    select: (d) => d.people,
    staleTime: 5 * 60_000,
  });
}

/** POST /forums/:id/membership — join a foroom from search. */
export function useJoinForoom() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/forums/${id}/membership`, { method: "POST" }),
    onSettled: () => {
      client.invalidateQueries({ queryKey: ["forums"] });
      client.invalidateQueries({ queryKey: ["search"] });
    },
  });
}

/** POST /circles/:id/join — join a public circle straight from search. */
export function useJoinCircle() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<unknown>(`/circles/${id}/join`, { method: "POST" }),
    onSettled: () => {
      client.invalidateQueries({ queryKey: ["circles"] });
      client.invalidateQueries({ queryKey: ["search"] });
    },
  });
}

/* ----------------------------------------------------------- activity ---- */

type NotificationPage = { notifications: Notification[]; nextCursor: string | null; unread: number };

/**
 * GET /notifications, page by page. Under the "notifications" key, so
 * marking read (which invalidates that key) refreshes the sidebar badge too.
 */
export function useNotificationPages(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["notifications", "pages"],
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<NotificationPage>(`/notifications${pageParam ? `?cursor=${pageParam}` : ""}`),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: 60_000,
  });
}

/** POST /notifications/read { ids? } — no ids marks everything read. */
export function useMarkRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => api<void>("/notifications/read", { method: "POST", json: ids ? { ids } : {} }),
    onSettled: () => client.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

export type ListedPerson = Author & { viewerFollowing: boolean };

/** GET /users/:handle/followers — for "follow back" on Activity. */
export function useFollowers(handle: string | undefined) {
  return useQuery({
    queryKey: ["followers", handle?.toLowerCase() ?? ""],
    enabled: Boolean(handle),
    queryFn: () => api<{ users: ListedPerson[]; nextCursor: string | null }>(`/users/${encodeURIComponent(handle!)}/followers?limit=50`),
    select: (d) => d.users,
  });
}

/* ----------------------------------------------------------- settings ---- */

export type NotificationPrefs = { push: boolean; likes: boolean; replies: boolean; follows: boolean; community: boolean; daily: boolean };

export function useNotificationPrefs(enabled: boolean) {
  return useQuery({ queryKey: ["notification-prefs"], enabled, queryFn: () => api<NotificationPrefs>("/notifications/preferences") });
}

/** PATCH /notifications/preferences — optimistic, the answer replaces it. */
export function useUpdateNotificationPrefs() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<NotificationPrefs>) => api<NotificationPrefs>("/notifications/preferences", { method: "PATCH", json: patch }),
    onMutate: (patch) => {
      const was = client.getQueryData<NotificationPrefs>(["notification-prefs"]);
      if (was) client.setQueryData(["notification-prefs"], { ...was, ...patch });
      return { was };
    },
    onError: (_e, _p, ctx) => ctx?.was && client.setQueryData(["notification-prefs"], ctx.was),
    onSuccess: (prefs) => client.setQueryData(["notification-prefs"], prefs),
  });
}

export type BlockedPerson = Author & { blockedAt: string };

export function useBlocked(enabled: boolean) {
  return useQuery({ queryKey: ["blocked"], enabled, queryFn: () => api<{ members: BlockedPerson[] }>("/users/me/blocked"), select: (d) => d.members });
}

export function useUnblock() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/users/${id}/block`, { method: "DELETE" }),
    onMutate: (id) => {
      const was = client.getQueryData<{ members: BlockedPerson[] }>(["blocked"]);
      if (was) client.setQueryData(["blocked"], { members: was.members.filter((m) => m.id !== id) });
      return { was };
    },
    onError: (_e, _id, ctx) => ctx?.was && client.setQueryData(["blocked"], ctx.was),
    onSettled: () => {
      client.invalidateQueries({ queryKey: ["blocked"] });
      client.invalidateQueries({ queryKey: ["profile"] });
      client.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export function useMutedTopics(enabled: boolean) {
  return useQuery({ queryKey: ["muted-topics"], enabled, queryFn: () => api<{ topics: string[] }>("/users/me/muted-topics"), select: (d) => d.topics });
}

export function useMuteTopic() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ topic, on }: { topic: string; on: boolean }) =>
      on
        ? api<void>("/users/me/muted-topics", { method: "POST", json: { topic } })
        : api<void>(`/users/me/muted-topics/${encodeURIComponent(topic)}`, { method: "DELETE" }),
    onMutate: ({ topic, on }) => {
      const was = client.getQueryData<{ topics: string[] }>(["muted-topics"]);
      if (was) {
        const rest = was.topics.filter((t) => t.toLowerCase() !== topic.toLowerCase());
        client.setQueryData(["muted-topics"], { topics: on ? [topic, ...rest] : rest });
      }
      return { was };
    },
    onError: (_e, _v, ctx) => ctx?.was && client.setQueryData(["muted-topics"], ctx.was),
    onSettled: () => {
      client.invalidateQueries({ queryKey: ["muted-topics"] });
      client.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export type Standing = { state: "good" | "warned" | "limited" | "suspended"; strikes: number; explanation: string };

export function useStanding(enabled: boolean) {
  return useQuery({ queryKey: ["standing"], enabled, queryFn: () => api<Standing>("/users/me/standing") });
}

export function useFeedSettings(enabled: boolean) {
  return useQuery({ queryKey: ["feed-settings"], enabled, queryFn: () => api<{ personalized: boolean; interests: string[] }>("/feed/settings") });
}

/* --------------------------------------------------------- onboarding ---- */

/**
 * The session store in forooms-api.ts has no "reload me" helper, so a
 * finished onboarding is also remembered in this browser; the redirect in
 * providers.tsx checks both. The next sign-in or reload reads the server's
 * answer (needsOnboarding false) anyway.
 */
const ONBOARDED = "forooms_onboarded";

export function markOnboardedHere(userId: string) {
  try {
    localStorage.setItem(`${ONBOARDED}:${userId}`, "1");
  } catch {
    /* private mode: the server's flag takes over on reload */
  }
}

export function onboardedHere(userId: string) {
  try {
    return localStorage.getItem(`${ONBOARDED}:${userId}`) === "1";
  } catch {
    return false;
  }
}
