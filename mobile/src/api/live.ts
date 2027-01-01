import { useQuery } from "@tanstack/react-query";
import type { ApiAuthor } from "@/api/types";
import { api } from "@/lib/api-client";

/**
 * Live audio rooms (server: modules/live). The audio runs through LiveKit;
 * these calls decide who's in and with what role. See live/session.tsx for
 * the connection itself.
 */
export type LiveRole = "host" | "speaker" | "listener";

export type LiveRoom = {
  id: string;
  title: string;
  topic: string | null;
  host: ApiAuthor | null;
  speakers: ApiAuthor[];
  /** People connected right now (host and speakers included). */
  listening: number;
  startedAt: string;
  /** Your role in it. */
  role: LiveRole;
  /** The foroom and room it's in, when it's in one. `member`: whether you're in that foroom. */
  forum?: { id: string; name: string; avatarUrl: string | null; coverUrl: string | null; member?: boolean } | null;
  channel?: { id: string; name: string } | null;
  /** The circle it's private to, for a circle's live. */
  circle?: { id: string; name: string } | null;
  /** How many it lets in; the host and moderators can raise it. */
  capacity?: number;
  /** How many asked for a seat while it was full. */
  waiting?: number;
  /** You can run it: the host, or a moderator of its foroom. Sent on join. */
  manages?: boolean;
};

/** Where a live starts: on its own, in a foroom's room, or privately in a circle. */
export type LivePlace = { forumId: string; channelId: string; forumName: string; roomName: string } | { circleId: string; circleName: string };

/** What starting a live sends. */
export type LiveStart = { title: string; topic?: string | null; forumId?: string; channelId?: string; circleId?: string; capacity?: number };

/** Seat counts a host can pick. */
export const LIVE_CAPACITIES = [25, 50, 100, 200, 500] as const;

export type LiveJoin = { url: string; token: string; role: LiveRole };

/** A line in a room's chat. */
export type LiveChat = { id: string; body: string; at: string; author: ApiAuthor };

/** The reactions anyone can send (kept in step with the server's LIVE_REACTIONS). */
export const LIVE_REACTIONS = ["❤️", "😂", "👏", "🔥", "💯", "🙌", "👀", "🙏"] as const;
export type LiveReaction = (typeof LIVE_REACTIONS)[number];

export const liveKeys = {
  all: ["live"] as const,
  forum: (id: string) => ["live", "forum", id] as const,
  circle: (id: string) => ["live", "circle", id] as const,
};

/** Rooms live now (one foroom's with `forumId`, one circle's with `circleId`). Empty for under-18s and when the server has no LiveKit. */
export function useLiveRooms(forumId?: string, circleId?: string) {
  return useQuery({
    queryKey: forumId ? liveKeys.forum(forumId) : circleId ? liveKeys.circle(circleId) : liveKeys.all,
    queryFn: () => api<{ rooms: LiveRoom[] }>("/live", forumId ? { params: { forumId } } : circleId ? { params: { circleId } } : undefined),
    select: (d) => d.rooms,
    refetchInterval: 20_000,
  });
}

export const liveApi = {
  create: (input: LiveStart) =>
    api<{ room: LiveRoom; join: LiveJoin }>("/live", { method: "POST", data: input }),
  join: (id: string) => api<{ room: LiveRoom; join: LiveJoin }>(`/live/${id}/join`, { method: "POST" }),
  hand: (id: string, up: boolean) => api(`/live/${id}/hand`, { method: "POST", data: { up } }),
  speaker: (id: string, userId: string, speaker: boolean) =>
    api(`/live/${id}/speakers`, { method: "POST", data: { userId, speaker } }),
  remove: (id: string, userId: string) => api(`/live/${id}/remove`, { method: "POST", data: { userId } }),
  /** Host or mods turn someone's mic off; they can turn it back on. */
  mute: (id: string, userId: string) => api(`/live/${id}/mute`, { method: "POST", data: { userId } }),
  end: (id: string) => api(`/live/${id}/end`, { method: "POST" }),
  chat: (id: string) => api<{ messages: LiveChat[] }>(`/live/${id}/chat`),
  say: (id: string, body: string) => api<{ message: LiveChat }>(`/live/${id}/chat`, { method: "POST", data: { body } }),
  react: (id: string, emoji: LiveReaction) => api(`/live/${id}/react`, { method: "POST", data: { emoji } }),
  /** The room is full: ask the host and moderators for a seat. */
  seat: (id: string) => api(`/live/${id}/seat`, { method: "POST" }),
  capacity: (id: string, capacity: number) => api<{ capacity: number }>(`/live/${id}/capacity`, { method: "POST", data: { capacity } }),
};
