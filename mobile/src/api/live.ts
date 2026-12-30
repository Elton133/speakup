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
};

export type LiveJoin = { url: string; token: string; role: LiveRole };

/** A line in a room's chat. */
export type LiveChat = { id: string; body: string; at: string; author: ApiAuthor };

/** The reactions anyone can send (kept in step with the server's LIVE_REACTIONS). */
export const LIVE_REACTIONS = ["❤️", "😂", "👏", "🔥", "💯", "🙌", "👀", "🙏"] as const;
export type LiveReaction = (typeof LIVE_REACTIONS)[number];

export const liveKeys = { all: ["live"] as const, room: (id: string) => ["live", id] as const };

/** Rooms live now. Empty for under-18s and when the server has no LiveKit. */
export function useLiveRooms() {
  return useQuery({
    queryKey: liveKeys.all,
    queryFn: () => api<{ rooms: LiveRoom[] }>("/live"),
    select: (d) => d.rooms,
    refetchInterval: 20_000,
  });
}

export const liveApi = {
  create: (input: { title: string; topic?: string | null }) =>
    api<{ room: LiveRoom; join: LiveJoin }>("/live", { method: "POST", data: input }),
  join: (id: string) => api<{ room: LiveRoom; join: LiveJoin }>(`/live/${id}/join`, { method: "POST" }),
  hand: (id: string, up: boolean) => api(`/live/${id}/hand`, { method: "POST", data: { up } }),
  speaker: (id: string, userId: string, speaker: boolean) =>
    api(`/live/${id}/speakers`, { method: "POST", data: { userId, speaker } }),
  remove: (id: string, userId: string) => api(`/live/${id}/remove`, { method: "POST", data: { userId } }),
  end: (id: string) => api(`/live/${id}/end`, { method: "POST" }),
  chat: (id: string) => api<{ messages: LiveChat[] }>(`/live/${id}/chat`),
  say: (id: string, body: string) => api<{ message: LiveChat }>(`/live/${id}/chat`, { method: "POST", data: { body } }),
  react: (id: string, emoji: LiveReaction) => api(`/live/${id}/react`, { method: "POST", data: { emoji } }),
};
