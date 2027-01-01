import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { ApiAuthor } from "./types";

/**
 * The person's own account surfaces on the server: notifications and push,
 * safety controls (blocks, muted topics, reports, standing), outreach, and
 * account deletion. Contracts live with the routes in server/src/modules/.
 */

export const ak = {
  notifications: ["notifications"] as const,
  prefs: ["notifications", "prefs"] as const,
  blocked: ["account", "blocked"] as const,
  muted: ["account", "muted-topics"] as const,
  standing: ["account", "standing"] as const,
  outreach: ["outreach"] as const,
};

/* ------------------------------------------------------- notifications ---- */

export type NotificationType =
  | "like"
  | "reaction"
  | "reply"
  | "mention"
  | "follow"
  | "forum_invite"
  | "circle_invite"
  | "circle_message"
  | "room_message"
  | "forum_role"
  | "channel_update"
  | "daily"
  | "forum_join"
  | "live_started"
  | "live_seat"
  | "moderation"
  | "system";

export type ApiNotification = {
  id: string;
  type: NotificationType;
  /** Ready-made line, e.g. "Ada and 3 others liked your post". */
  text: string;
  actors: ApiAuthor[];
  actorCount: number;
  postId: string | null;
  forumId: string | null;
  channelId: string | null;
  /** A live room it's about (a circle going live, a seat in a full room). */
  liveId?: string | null;
  read: boolean;
  createdAt: string;
};

type NotificationPage = { notifications: ApiNotification[]; nextCursor: string | null; unread: number };

export function useNotifications() {
  return useInfiniteQuery({
    queryKey: ak.notifications,
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<NotificationPage>("/notifications", { params: { cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: NotificationPage) => last.nextCursor ?? undefined,
  });
}

/** Marks some (or, with no ids, all) notifications read. */
export function useMarkNotificationsRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => api<void>("/notifications/read", { method: "POST", data: ids ? { ids } : {} }),
    onMutate: async (ids) => {
      await client.cancelQueries({ queryKey: ak.notifications });
      client.setQueryData<{ pages: NotificationPage[]; pageParams: unknown[] }>(ak.notifications, (old) =>
        old
          ? {
              ...old,
              pages: old.pages.map((p) => ({
                ...p,
                notifications: p.notifications.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)),
              })),
            }
          : old,
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: ak.notifications }),
  });
}

export type NotificationPrefs = {
  push: boolean;
  likes: boolean;
  replies: boolean;
  follows: boolean;
  community: boolean;
  /** DMs and circle chats. */
  messages: boolean;
  daily: boolean;
};

export function useNotificationPrefs() {
  return useQuery({ queryKey: ak.prefs, queryFn: () => api<NotificationPrefs>("/notifications/preferences") });
}

export function useUpdateNotificationPrefs() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<NotificationPrefs>) =>
      api<NotificationPrefs>("/notifications/preferences", { method: "PATCH", data: patch }),
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: ak.prefs });
      const previous = client.getQueryData<NotificationPrefs>(ak.prefs);
      if (previous) client.setQueryData(ak.prefs, { ...previous, ...patch });
      return { previous };
    },
    onError: (_e, _p, ctx) => ctx?.previous && client.setQueryData(ak.prefs, ctx.previous),
    onSuccess: (data) => client.setQueryData(ak.prefs, data),
  });
}

export function savePushToken(token: string) {
  return api<void>("/notifications/push-token", {
    method: "POST",
    data: { token, platform: process.env.EXPO_OS === "android" ? "android" : "ios" },
  });
}

export function removePushToken(token: string) {
  return api<void>("/notifications/push-token", { method: "DELETE", data: { token } });
}

/* -------------------------------------------------------------- safety ---- */

export type BlockedMember = ApiAuthor & { blockedAt: string };

export function useBlockedMembers() {
  return useQuery({
    queryKey: ak.blocked,
    queryFn: () => api<{ members: BlockedMember[] }>("/users/me/blocked"),
    select: (d) => d.members,
  });
}

export function useSetBlocked() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, blocked }: { userId: string; blocked: boolean }) =>
      api<void>(`/users/${userId}/block`, { method: blocked ? "POST" : "DELETE" }),
    onSettled: () => {
      client.invalidateQueries({ queryKey: ak.blocked });
      // Their posts leave (or return to) every feed.
      client.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export function useMutedTopics() {
  return useQuery({
    queryKey: ak.muted,
    queryFn: () => api<{ topics: string[] }>("/users/me/muted-topics"),
    select: (d) => d.topics,
  });
}

export function useSetTopicMuted() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ topic, muted }: { topic: string; muted: boolean }) =>
      muted
        ? api<void>("/users/me/muted-topics", { method: "POST", data: { topic } })
        : api<void>(`/users/me/muted-topics/${encodeURIComponent(topic)}`, { method: "DELETE" }),
    onSettled: () => client.invalidateQueries({ queryKey: ak.muted }),
  });
}

export type Standing = { state: "good" | "warned" | "limited" | "suspended"; strikes: number; explanation: string };

export function useStanding() {
  return useQuery({ queryKey: ak.standing, queryFn: () => api<Standing>("/users/me/standing") });
}

/**
 * What can be reported (server: models/safety.ts TARGET_TYPES). "message" is a
 * foroom room message, "room_message" a DM, "circle_message" a circle chat line.
 */
export type ReportTarget =
  | "post"
  | "message"
  | "comment"
  | "answer"
  | "user"
  | "forum"
  | "channel"
  | "update"
  | "circle_message"
  | "room_message"
  | "live_room"
  | "live_message";

export function report(input: { targetType: ReportTarget; targetId: string; reason: string; note?: string }) {
  return api<{ ok: true }>("/reports", { method: "POST", data: input });
}

export function deleteAccount() {
  return api<void>("/users/me", { method: "DELETE" });
}

/* ------------------------------------------------------------ outreach ---- */

export type OutreachEvent = {
  id: string;
  title: string;
  summary: string;
  partnerName: string;
  publicLocation: string;
  startsAt: string | null;
  capacity: number;
  status: "confirmed" | "completed";
  needs: string[];
  safeguardingNote: string;
  minAge: number;
  volunteerStatus: "requested" | "confirmed" | "waitlisted" | "attended" | "declined" | null;
  volunteerCount: number;
};

export function useOutreachEvents() {
  return useQuery({
    queryKey: ak.outreach,
    queryFn: () => api<{ events: OutreachEvent[] }>("/outreach"),
    select: (d) => d.events,
  });
}

export function useVolunteer(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { emergencyContactName: string; emergencyContactPhone: string } | null) => {
      if (!input) {
        await api<void>(`/outreach/${eventId}/volunteer`, { method: "DELETE" });
        return null;
      }
      return api<{ status: "requested" | "waitlisted" }>(`/outreach/${eventId}/volunteer`, {
        method: "POST",
        data: { ...input, safeguardingAcknowledged: true },
      });
    },
    onSettled: () => client.invalidateQueries({ queryKey: ak.outreach }),
  });
}
