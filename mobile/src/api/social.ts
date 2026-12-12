import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { ApiAuthor } from "./types";

/**
 * Rooms (one-on-one conversations) and Circles (small private groups).
 * Contracts: server/src/modules/rooms and server/src/modules/circles.
 *
 * Who can message whom: the other person follows you; adults and under-18s
 * must follow each other. Circles: invite people you mutually follow, up to 25.
 */
export const sk = {
  rooms: ["rooms"] as const,
  roomEligible: ["rooms", "eligible"] as const,
  room: (id: string) => ["rooms", "messages", id] as const,
  circles: ["circles"] as const,
  circleEligible: ["circles", "eligible"] as const,
  circle: (id: string) => ["circles", "detail", id] as const,
  circleMessages: (id: string) => ["circles", "messages", id] as const,
};

/* --------------------------------------------------------------- rooms ---- */

export type Room = {
  id: string;
  with: ApiAuthor;
  lastMessageAt: string | null;
  lastMessagePreview: string;
  lastFromMe: boolean;
  unread: boolean;
};

export type RoomMessage = { id: string; roomId: string; authorId: string; fromMe: boolean; body: string; createdAt: string; held?: boolean };
type RoomPage = { room: Room; messages: RoomMessage[]; nextCursor: string | null };

export function useRooms() {
  return useQuery({ queryKey: sk.rooms, queryFn: () => api<{ rooms: Room[] }>("/rooms"), select: (d) => d.rooms, refetchInterval: 30_000 });
}

export function useRoomEligible(enabled: boolean) {
  return useQuery({ queryKey: sk.roomEligible, enabled, queryFn: () => api<{ people: ApiAuthor[] }>("/rooms/eligible"), select: (d) => d.people });
}

export function useOpenRoom() {
  return useMutation({ mutationFn: (userId: string) => api<{ room: Room }>("/rooms", { method: "POST", data: { userId } }) });
}

export function useRoomMessages(id: string) {
  return useInfiniteQuery({
    queryKey: sk.room(id),
    queryFn: ({ pageParam }: { pageParam?: string }) => api<RoomPage>(`/rooms/${id}/messages`, { params: { cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: RoomPage) => l.nextCursor ?? undefined,
    refetchInterval: process.env.EXPO_PUBLIC_DEV_BYPASS === "1" ? 5000 : 30_000,
  });
}

export function useSendRoomMessage(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => api<{ message: RoomMessage; moderation: { status: string } }>(`/rooms/${id}/messages`, { method: "POST", data: { body } }),
    onSuccess: ({ message }) => {
      client.setQueryData<InfiniteData<RoomPage>>(sk.room(id), (d) =>
        d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [message, ...p.messages.filter((m) => m.id !== message.id)] } : p)) } : d,
      );
      client.invalidateQueries({ queryKey: sk.rooms });
    },
  });
}

/* ------------------------------------------------------------- circles ---- */

export type Circle = {
  id: string;
  name: string;
  description: string;
  color: string;
  memberCount: number;
  lastMessageAt: string | null;
  viewerRole: "owner" | "member" | null;
  unread: boolean;
  invitedBy?: ApiAuthor | null;
  members?: (ApiAuthor & { role: "owner" | "member"; status: "invited" | "active" })[];
};
export type CircleMessage = { id: string; circleId: string; author: ApiAuthor; body: string; createdAt: string; held?: boolean };
type CirclePage = { messages: CircleMessage[]; nextCursor: string | null };

export function useCircles() {
  return useQuery({ queryKey: sk.circles, queryFn: () => api<{ circles: Circle[]; invites: Circle[] }>("/circles"), refetchInterval: 30_000 });
}

export function useCircle(id: string) {
  return useQuery({ queryKey: sk.circle(id), queryFn: () => api<{ circle: Circle }>(`/circles/${id}`), select: (d) => d.circle });
}

export function useCircleEligible(enabled: boolean) {
  return useQuery({ queryKey: sk.circleEligible, enabled, queryFn: () => api<{ people: ApiAuthor[] }>("/circles/eligible"), select: (d) => d.people });
}

export function useCreateCircle() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; description: string; memberIds: string[] }) => api<{ circle: Circle }>("/circles", { method: "POST", data: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: sk.circles }),
  });
}

export function useRespondToCircle() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => api(`/circles/${id}/${accept ? "accept" : "decline"}`, { method: "POST" }),
    onSettled: () => client.invalidateQueries({ queryKey: sk.circles }),
  });
}

export function useLeaveCircle(id: string, owner: boolean) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(owner ? `/circles/${id}` : `/circles/${id}/membership`, { method: "DELETE" }),
    onSettled: () => client.invalidateQueries({ queryKey: sk.circles }),
  });
}

export function useCircleMessages(id: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: sk.circleMessages(id),
    enabled,
    queryFn: ({ pageParam }: { pageParam?: string }) => api<CirclePage>(`/circles/${id}/messages`, { params: { cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: CirclePage) => l.nextCursor ?? undefined,
    refetchInterval: process.env.EXPO_PUBLIC_DEV_BYPASS === "1" ? 5000 : 30_000,
  });
}

export function useSendCircleMessage(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => api<{ message: CircleMessage; moderation: { status: string } }>(`/circles/${id}/messages`, { method: "POST", data: { body } }),
    onSuccess: ({ message }) =>
      client.setQueryData<InfiniteData<CirclePage>>(sk.circleMessages(id), (d) =>
        d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [message, ...p.messages.filter((m) => m.id !== message.id)] } : p)) } : d,
      ),
  });
}
