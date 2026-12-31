"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "./forooms-api";
import { keys } from "./queries";
import type { Author, Forum, ForumChannel, RoomPin } from "./types";

/**
 * Starting and running forooms on the web, like the app (mobile/src/api/
 * forums.ts): your forooms, live ones, making one, its photos, moderators,
 * rooms, invites. Contract: server/src/modules/forums/routes.ts.
 */

/** A foroom as the server sends it, with its review state for its creator. */
export type ForumFull = Forum & {
  /** "pending" until the team approves a new foroom; "declined" with a note. */
  status?: "pending" | "live" | "declined" | "held" | "removed";
  reviewNote?: string;
};

export type ForumCategory = { id: string; name: string; description: string; color: string };
export type ForumMember = Author & { role: "owner" | "moderator" | "member" };
export type RoomAccess = "everyone" | "members";

export function useForumCategories() {
  return useQuery({
    queryKey: ["forum-categories"],
    queryFn: () => api<{ categories: ForumCategory[] }>("/forums/categories"),
    select: (d) => d.categories,
    staleTime: 60 * 60_000,
  });
}

/** Forooms you're in, plus ones you started that wait on (or were turned down by) the team. */
export function useMyForums(enabled = true) {
  const s = useSession();
  return useQuery({
    queryKey: ["forums-mine", s.user?.id ?? "anon"],
    enabled: enabled && s.status === "signedIn",
    queryFn: () => api<{ forums: ForumFull[] }>("/forums/mine"),
    select: (d) => d.forums,
  });
}

/** Forooms with people in them right now, busiest first. */
export function useLiveForums() {
  const s = useSession();
  return useQuery({
    queryKey: ["forums-live", s.user?.id ?? "anon"],
    enabled: s.status !== "loading",
    queryFn: () => api<{ forums: ForumFull[] }>("/forums/live"),
    select: (d) => d.forums,
    refetchInterval: 60_000,
  });
}

export function useCreateForum() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; description: string; categoryId: string; channels: string[] }) =>
      api<{ forum: ForumFull }>("/forums", { method: "POST", json: input }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["forums-mine"] });
      void client.invalidateQueries({ queryKey: ["forums"] });
    },
  });
}

function useRefreshForum(id: string) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: keys.forum(id) });
    void client.invalidateQueries({ queryKey: ["forums-mine"] });
  };
}

/** Owners and moderators change the foroom's profile photo or cover (null removes it). */
export function useUpdateForumImages(id: string) {
  const refresh = useRefreshForum(id);
  return useMutation({
    mutationFn: (input: { avatarUrl?: string | null; coverUrl?: string | null }) =>
      api<{ forum: ForumFull }>(`/forums/${id}`, { method: "PATCH", json: input }),
    onSuccess: refresh,
  });
}

/** The foroom's people with their roles (staff only), for picking moderators. */
export function useForumMembers(id: string, q: string, enabled: boolean) {
  return useQuery({
    queryKey: ["forum-members", id, q],
    enabled,
    queryFn: () => api<{ members: ForumMember[] }>(`/forums/${id}/members${q ? `?q=${encodeURIComponent(q)}` : ""}`),
    select: (d) => d.members,
    placeholderData: (prev) => prev,
  });
}

/** The owner makes someone a moderator, or takes it back. */
export function useSetModerator(id: string) {
  const client = useQueryClient();
  const refresh = useRefreshForum(id);
  return useMutation({
    mutationFn: ({ userId, on }: { userId: string; on: boolean }) =>
      on
        ? api<void>(`/forums/${id}/moderators`, { method: "POST", json: { userId } })
        : api<void>(`/forums/${id}/moderators/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      void client.invalidateQueries({ queryKey: ["forum-members", id] });
    },
  });
}

/** Moderators open a room. */
export function useCreateRoom(id: string) {
  const refresh = useRefreshForum(id);
  return useMutation({
    mutationFn: (input: { name: string; topic: string; access: RoomAccess; pinned: RoomPin | null }) =>
      api<{ channel: ForumChannel }>(`/forums/${id}/channels`, { method: "POST", json: input }),
    onSuccess: refresh,
  });
}

/** The host or moderators change a room: name, topic, who it's for, what's pinned. */
export function useUpdateRoom(id: string, channelId: string) {
  const refresh = useRefreshForum(id);
  return useMutation({
    mutationFn: (input: { name?: string; topic?: string; access?: RoomAccess; pinned?: RoomPin | null }) =>
      api<{ channel: ForumChannel }>(`/forums/${id}/channels/${channelId}`, { method: "PATCH", json: input }),
    onSuccess: refresh,
  });
}

/** Members hear nothing from a muted foroom. The foroom's `viewerMuted` follows once it's saved. */
export function useMuteForum(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (muted: boolean) => api<void>(`/forums/${id}/membership`, { method: "PATCH", json: { muted } }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.forum(id) }),
  });
}

/** An invite link to the foroom (the same one for two weeks). */
export function useForumInvite(id: string) {
  return useMutation({
    mutationFn: () => api<{ code: string; url: string }>(`/forums/${id}/invites`, { method: "POST" }),
  });
}

/** Friends (people who follow you back), the ones you can bring into a room. */
export function useFriendsToInvite(enabled: boolean) {
  return useQuery({
    queryKey: ["circles", "eligible"],
    enabled,
    queryFn: () => api<{ people: Author[] }>("/circles/eligible"),
    select: (d) => d.people,
  });
}

/** Sends a room invite: they get a notification that opens the room. */
export function inviteToRoom(forumId: string, channelId: string, userIds: string[]) {
  return api<{ invited: number }>(`/forums/${forumId}/channels/${channelId}/invite`, { method: "POST", json: { userIds } });
}

/** "example.com/x" → "https://example.com/x"; null when it isn't a web link. */
export function normalizeLink(value: string) {
  const v = value.trim();
  if (!v) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
