"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./forooms-api";
import type { Author } from "./types";

/**
 * Circles on the website: the same calls as the app (mobile/src/api/social.ts)
 * against server/src/modules/circles/routes.ts.
 */

export type CircleVisibility = "private" | "public";
export type CircleRole = "owner" | "admin" | "member";
export type CircleMember = Author & { role: CircleRole; status: "invited" | "active" };

export type Circle = {
  id: string;
  name: string;
  description: string;
  color: string;
  visibility?: CircleVisibility;
  memberCount: number;
  lastMessageAt: string | null;
  viewerRole: CircleRole | null;
  /** You muted it: no push or chime; unread still shows. */
  muted?: boolean;
  unread: boolean;
  /** GET /circles/:id and the join calls. */
  members?: CircleMember[];
  /** GET /circles: a few faces and the latest message. */
  faces?: Author[];
  last?: { authorId: string; authorName: string; preview: string; at: string } | null;
  invitedBy?: Author | null;
};

export const circleKeys = {
  list: ["circles"] as const,
  one: (id: string) => ["circle", id] as const,
  link: (id: string) => ["circle", id, "link"] as const,
  eligible: ["circles", "eligible"] as const,
  invite: (code: string) => ["circle-invite", code] as const,
};

/** The link people open to join: forooms.co/c/<code>, the same as the app's circleLink. */
export function circleLink(code: string) {
  const origin = typeof window === "undefined" ? "https://www.forooms.co" : window.location.origin;
  return `${origin}/c/${code}`;
}

export function useCircles(enabled: boolean) {
  return useQuery({ queryKey: circleKeys.list, enabled, queryFn: () => api<{ circles: Circle[]; invites: Circle[] }>("/circles") });
}

export function useCircle(id: string, enabled: boolean) {
  return useQuery({ queryKey: circleKeys.one(id), enabled: enabled && Boolean(id), queryFn: () => api<{ circle: Circle }>(`/circles/${id}`), select: (d) => d.circle });
}

/** Members only: the circle's invite code. */
export function useCircleLink(id: string, enabled: boolean) {
  return useQuery({ queryKey: circleKeys.link(id), enabled: enabled && Boolean(id), queryFn: () => api<{ code: string }>(`/circles/${id}/link`), select: (d) => d.code });
}

/** People you could add: mutual follows, minus blocks, minus under-18s when you're an adult. */
export function useCircleEligible(enabled: boolean) {
  return useQuery({ queryKey: circleKeys.eligible, enabled, queryFn: () => api<{ people: Author[] }>("/circles/eligible"), select: (d) => d.people });
}

/**
 * What an invite link opens. Works signed out too, with less in it (name,
 * description, privacy and size), so the cache is kept apart per state.
 */
export function useCircleInvitePreview(code: string, enabled: boolean, signedIn: boolean) {
  return useQuery({
    queryKey: [...circleKeys.invite(code), signedIn ? "in" : "out"],
    enabled: enabled && Boolean(code),
    retry: false,
    queryFn: () => api<{ circle: Circle; member: boolean }>(`/circles/join/${encodeURIComponent(code)}`),
  });
}

/** Refreshes a circle and the list after a change. */
function useRefresh(id?: string) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: circleKeys.list });
    if (id) void client.invalidateQueries({ queryKey: circleKeys.one(id) });
  };
}

export function useCreateCircle() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (input: { name: string; description?: string; visibility: CircleVisibility; memberIds?: string[] }) =>
      api<{ circle: Circle }>("/circles", { method: "POST", json: input }),
    onSuccess: refresh,
  });
}

export function useUpdateCircle(id: string) {
  const client = useQueryClient();
  const refresh = useRefresh(id);
  return useMutation({
    mutationFn: (input: { name?: string; description?: string; visibility?: CircleVisibility }) =>
      api<{ circle: Circle }>(`/circles/${id}`, { method: "PATCH", json: input }),
    onSuccess: (r) => {
      client.setQueryData(circleKeys.one(id), { circle: r.circle });
      refresh();
    },
  });
}

export function useInviteToCircle(id: string) {
  const refresh = useRefresh(id);
  return useMutation({
    mutationFn: (userIds: string[]) => api<{ invited: string[] }>(`/circles/${id}/invites`, { method: "POST", json: { userIds } }),
    onSuccess: refresh,
  });
}

/** Accept or decline an invitation, or join a public circle straight in. */
export function useRespondToCircle() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "accept" | "decline" | "join" }) => api(`/circles/${id}/${action}`, { method: "POST" }).then(() => ({ id, action })),
    onSuccess: ({ id }) => {
      void client.invalidateQueries({ queryKey: circleKeys.list });
      void client.invalidateQueries({ queryKey: circleKeys.one(id) });
    },
  });
}

export function useSetCircleRole(id: string) {
  const refresh = useRefresh(id);
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: "admin" | "member" }) => api(`/circles/${id}/members/${userId}/role`, { method: "POST", json: { role } }),
    onSuccess: refresh,
  });
}

export function useRemoveCircleMember(id: string) {
  const refresh = useRefresh(id);
  return useMutation({
    mutationFn: (userId: string) => api(`/circles/${id}/members/${userId}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
}

/** Mute or unmute a circle, for you only (POST /circles/:id/mute { muted }). */
export function useMuteCircle(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (muted: boolean) => api<{ muted: boolean }>(`/circles/${id}/mute`, { method: "POST", json: { muted } }),
    onSuccess: ({ muted }) => {
      client.setQueryData<{ circle: Circle }>(circleKeys.one(id), (d) => (d ? { circle: { ...d.circle, muted } } : d));
      void client.invalidateQueries({ queryKey: circleKeys.list });
    },
  });
}

/** The owner hands the circle to someone in it; they stay on as an admin (POST /circles/:id/owner). */
export function useHandOverCircle(id: string) {
  const refresh = useRefresh(id);
  return useMutation({
    mutationFn: (userId: string) => api(`/circles/${id}/owner`, { method: "POST", json: { userId } }),
    onSuccess: refresh,
  });
}

/** Leave (members) or delete (the owner). */
export function useLeaveCircle(id: string, owner: boolean) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(owner ? `/circles/${id}` : `/circles/${id}/membership`, { method: "DELETE" }),
    onSuccess: () => {
      client.removeQueries({ queryKey: circleKeys.one(id) });
      void client.invalidateQueries({ queryKey: circleKeys.list });
    },
  });
}

export function useResetCircleLink(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ code: string }>(`/circles/${id}/link/reset`, { method: "POST" }),
    onSuccess: (r) => client.setQueryData(circleKeys.link(id), r),
  });
}

export function useJoinCircleByCode(code: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ circle: Circle }>(`/circles/join/${encodeURIComponent(code)}`, { method: "POST" }),
    onSuccess: (r) => {
      client.setQueryData(circleKeys.one(r.circle.id), r);
      void client.invalidateQueries({ queryKey: circleKeys.list });
    },
  });
}

/** Copies a link, falling back to showing it. Resolves true when copied. */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The share sheet where there is one (Android browsers), else a copy. */
export async function shareLink(url: string, text: string): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "forooms", text, url });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  return (await copyText(url)) ? "copied" : "failed";
}
