import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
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
  /** They wrote first and you don't follow them: it's in your requests; follow back to reply. */
  request?: boolean;
  /** You wrote first and they don't follow you: it waits in their requests. */
  pending?: boolean;
  youFollow?: boolean;
  followsYou?: boolean;
  /** You muted it: no push or sound for it (it still shows unread). */
  muted?: boolean;
};

export type MessageMedia =
  | { kind: "photo" | "voice" | "video"; url: string; width: number | null; height: number | null; durationMs: number | null; sticker?: null; source?: null }
  /** The Forooms pack, drawn by the app from its id. */
  | { kind: "sticker"; sticker: string; source?: "pack" | null; url?: null; width?: null; height?: null; durationMs?: null }
  /** A sticker by its picture: animated emoji, GIPHY, or one someone made. */
  | { kind: "sticker"; source: "emoji" | "giphy" | "custom"; url: string; width?: number | null; height?: number | null; sticker?: string | null; durationMs?: null }
  /** A GIF from GIPHY. */
  | { kind: "gif"; url: string; width?: number | null; height?: number | null; source?: "giphy" | null; sticker?: null; durationMs?: null };

/** iMessage-style tapbacks; the server accepts only these. */
export const TAPBACKS = ["❤️", "👍", "👎", "😂", "‼️", "❓"] as const;
export type Tapback = (typeof TAPBACKS)[number];
export type MessageReaction = { emoji: string; count: number; mine: boolean };

/** Apply your own tapback change to a message's reaction list (for instant feedback). */
export function withMyReaction(reactions: MessageReaction[] | undefined, emoji: string | null): MessageReaction[] {
  const out = (reactions ?? [])
    .map((r) => (r.mine ? { ...r, count: r.count - 1, mine: false } : r))
    .filter((r) => r.count > 0);
  if (!emoji) return out;
  const hit = out.find((r) => r.emoji === emoji);
  return hit ? out.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r)) : [...out, { emoji, count: 1, mine: true }];
}

export type RoomMessage = { id: string; roomId: string; authorId: string; fromMe: boolean; body: string; media?: MessageMedia | null; reactions?: MessageReaction[]; createdAt: string; held?: boolean };
/** seenAt: when the other person last opened the chat. */
type RoomPage = { room: Room; seenAt?: string | null; messages: RoomMessage[]; nextCursor: string | null };

export function useRooms() {
  return useQuery({ queryKey: sk.rooms, queryFn: () => api<{ rooms: Room[] }>("/rooms"), select: (d) => d.rooms, refetchInterval: 30_000 });
}

export function useRoomEligible(enabled: boolean) {
  return useQuery({ queryKey: sk.roomEligible, enabled, queryFn: () => api<{ people: ApiAuthor[] }>("/rooms/eligible"), select: (d) => d.people });
}

export function useOpenRoom() {
  return useMutation({ mutationFn: (userId: string) => api<{ room: Room }>("/rooms", { method: "POST", data: { userId } }) });
}

/**
 * Decline a message request: it leaves your requests and won't come back (or
 * notify you) if they write again, until you open a chat with them yourself.
 * They aren't told.
 */
export function useDeclineRoom() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (roomId: string) => api(`/rooms/${roomId}/decline`, { method: "POST", data: {} }),
    onMutate: (roomId) => client.setQueryData<{ rooms: Room[] }>(sk.rooms, (d) => (d ? { rooms: d.rooms.filter((r) => r.id !== roomId) } : d)),
    onSettled: () => client.invalidateQueries({ queryKey: sk.rooms }),
  });
}

/** Mute or unmute a DM, for you only. */
export function useMuteRoom(roomId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (muted: boolean) => api<{ muted: boolean }>(`/rooms/${roomId}/mute`, { method: "POST", data: { muted } }),
    onSuccess: ({ muted }) => {
      client.setQueryData<InfiniteData<RoomPage>>(sk.room(roomId), (d) =>
        d ? { ...d, pages: d.pages.map((p) => ({ ...p, room: { ...p.room, muted } })) } : d,
      );
      client.setQueryData<{ rooms: Room[] }>(sk.rooms, (d) => (d ? { rooms: d.rooms.map((r) => (r.id === roomId ? { ...r, muted } : r)) } : d));
    },
  });
}

export function useRoomMessages(id: string) {
  return useInfiniteQuery({
    queryKey: sk.room(id),
    queryFn: ({ pageParam }: { pageParam?: string }) => api<RoomPage>(`/rooms/${id}/messages`, { params: { cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: RoomPage) => l.nextCursor ?? undefined,
    // Only while the chat is open; quick enough for replies, tapbacks and "Seen".
    refetchInterval: 8000,
  });
}

export function useSendRoomMessage(id: string) {
  const client = useQueryClient();
  return useMutation({
    // Text, or a photo / voice note (with an optional caption).
    mutationFn: (input: string | { body?: string; media: MessageMedia }) =>
      api<{ message: RoomMessage; moderation: { status: string } }>(`/rooms/${id}/messages`, {
        method: "POST",
        data: typeof input === "string" ? { body: input } : { body: input.body ?? "", media: input.media },
      }),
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
  viewerRole: "owner" | "admin" | "member" | null;
  /** You muted it: no push or sound for it (it still shows unread). */
  muted?: boolean;
  /** private: invite or link only. public: anyone can find it and join. */
  visibility?: "private" | "public";
  unread: boolean;
  invitedBy?: ApiAuthor | null;
  members?: (ApiAuthor & { role: "owner" | "admin" | "member"; status: "invited" | "active" })[];
  /** List only: a few people in it, and the latest message. */
  faces?: ApiAuthor[];
  last?: { authorId: string; authorName: string; preview: string; at: string } | null;
};
export type CircleMessage = { id: string; circleId: string; author: ApiAuthor; body: string; media?: MessageMedia | null; reactions?: MessageReaction[]; createdAt: string; held?: boolean };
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
    mutationFn: (input: { name: string; description?: string; memberIds?: string[]; visibility?: "private" | "public" }) =>
      api<{ circle: Circle }>("/circles", { method: "POST", data: input }),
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

/** Takes a message out of a cached chat (paged `{ messages }`), for unsend and live removals. */
export function dropFromChat(client: QueryClient, key: readonly unknown[], messageId: string) {
  client.setQueryData<{ pages: { messages: { id: string }[] }[]; pageParams: unknown[] }>(key, (data) =>
    data ? { ...data, pages: data.pages.map((p) => ({ ...p, messages: p.messages.filter((m) => m.id !== messageId) })) } : data,
  );
}

/** Unsend one of your own DMs: gone for both of you. */
export function useUnsendRoomMessage(roomId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => api(`/rooms/${roomId}/messages/${messageId}`, { method: "DELETE" }),
    onSuccess: (_r, messageId) => {
      dropFromChat(client, sk.room(roomId), messageId);
      void client.invalidateQueries({ queryKey: sk.rooms });
    },
  });
}

/** Delete a circle message: your own, or anyone's if you run the circle. */
export function useDeleteCircleMessage(circleId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => api(`/circles/${circleId}/messages/${messageId}`, { method: "DELETE" }),
    onSuccess: (_r, messageId) => dropFromChat(client, sk.circleMessages(circleId), messageId),
  });
}

export function useCircleMessages(id: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: sk.circleMessages(id),
    enabled,
    queryFn: ({ pageParam }: { pageParam?: string }) => api<CirclePage>(`/circles/${id}/messages`, { params: { cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (l: CirclePage) => l.nextCursor ?? undefined,
    refetchInterval: 8000,
  });
}

export function useSendCircleMessage(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { body?: string; media: MessageMedia }) =>
      api<{ message: CircleMessage; moderation: { status: string } }>(`/circles/${id}/messages`, {
        method: "POST",
        data: typeof input === "string" ? { body: input } : { body: input.body ?? "", media: input.media },
      }),
    onSuccess: ({ message }) =>
      client.setQueryData<InfiniteData<CirclePage>>(sk.circleMessages(id), (d) =>
        d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [message, ...p.messages.filter((m) => m.id !== message.id)] } : p)) } : d,
      ),
  });
}

/** A tapback on a DM message. Shows at once; the server's answer settles it. */
export function useReactRoomMessage(id: string) {
  const client = useQueryClient();
  const patch = (messageId: string, fn: (r: MessageReaction[] | undefined) => MessageReaction[]) =>
    client.setQueryData<InfiniteData<RoomPage>>(sk.room(id), (d) =>
      d ? { ...d, pages: d.pages.map((p) => ({ ...p, messages: p.messages.map((m) => (m.id === messageId ? { ...m, reactions: fn(m.reactions) } : m)) })) } : d,
    );
  return useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string | null }) =>
      api<{ reactions: MessageReaction[] }>(`/rooms/${id}/messages/${messageId}/reaction`, { method: "POST", data: { emoji } }),
    onMutate: ({ messageId, emoji }) => patch(messageId, (r) => withMyReaction(r, emoji)),
    onSuccess: ({ reactions }, { messageId }) => patch(messageId, () => reactions),
    onError: () => client.invalidateQueries({ queryKey: sk.room(id) }),
  });
}

/** A tapback on a circle message. */
export function useReactCircleMessage(id: string) {
  const client = useQueryClient();
  const patch = (messageId: string, fn: (r: MessageReaction[] | undefined) => MessageReaction[]) =>
    client.setQueryData<InfiniteData<CirclePage>>(sk.circleMessages(id), (d) =>
      d ? { ...d, pages: d.pages.map((p) => ({ ...p, messages: p.messages.map((m) => (m.id === messageId ? { ...m, reactions: fn(m.reactions) } : m)) })) } : d,
    );
  return useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string | null }) =>
      api<{ reactions: MessageReaction[] }>(`/circles/${id}/messages/${messageId}/reaction`, { method: "POST", data: { emoji } }),
    onMutate: ({ messageId, emoji }) => patch(messageId, (r) => withMyReaction(r, emoji)),
    onSuccess: ({ reactions }, { messageId }) => patch(messageId, () => reactions),
    onError: () => client.invalidateQueries({ queryKey: sk.circleMessages(id) }),
  });
}

/* ------------------------------------------------- running a circle ---- */

/** The owner and admins: rename, describe, or switch public/private. */
export function useUpdateCircle(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { name?: string; description?: string; visibility?: "private" | "public" }) =>
      api<{ circle: Circle }>(`/circles/${id}`, { method: "PATCH", data: input }),
    onSuccess: (data) => {
      client.setQueryData(sk.circle(id), data);
      void client.invalidateQueries({ queryKey: sk.circles });
    },
  });
}

/** The circle's invite link code. */
export function useCircleLink(id: string, enabled = true) {
  return useQuery({
    queryKey: ["circles", "link", id] as const,
    queryFn: () => api<{ code: string }>(`/circles/${id}/link`),
    select: (d) => d.code,
    enabled,
  });
}

export function useResetCircleLink(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ code: string }>(`/circles/${id}/link/reset`, { method: "POST" }),
    onSuccess: (d) => client.setQueryData(["circles", "link", id], d),
  });
}

/** The owner makes a member an admin, or not. */
export function useSetCircleRole(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: "admin" | "member" }) =>
      api(`/circles/${id}/members/${userId}/role`, { method: "POST", data: { role } }),
    onSettled: () => client.invalidateQueries({ queryKey: sk.circle(id) }),
  });
}

/** The owner hands the circle to a member; the old owner stays on as an admin. */
export function useHandOverCircle(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api(`/circles/${id}/owner`, { method: "POST", data: { userId } }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: sk.circle(id) });
      void client.invalidateQueries({ queryKey: sk.circles });
    },
  });
}

/** Mute or unmute a circle, for you only. */
export function useMuteCircle(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (muted: boolean) => api<{ muted: boolean }>(`/circles/${id}/mute`, { method: "POST", data: { muted } }),
    onSuccess: ({ muted }) => {
      client.setQueryData<{ circle: Circle }>(sk.circle(id), (d) => (d ? { circle: { ...d.circle, muted } } : d));
      client.setQueryData<{ circles: Circle[]; invites: Circle[] }>(sk.circles, (d) =>
        d ? { ...d, circles: d.circles.map((c) => (c.id === id ? { ...c, muted } : c)) } : d,
      );
    },
  });
}

export function useRemoveCircleMember(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api(`/circles/${id}/members/${userId}`, { method: "DELETE" }),
    onSettled: () => client.invalidateQueries({ queryKey: sk.circle(id) }),
  });
}

/** An invite link: who it's for, before joining. */
export function useCircleInvitePreview(code: string | undefined) {
  return useQuery({
    queryKey: ["circles", "join", code ?? ""] as const,
    queryFn: () => api<{ circle: Circle; member: boolean }>(`/circles/join/${code}`),
    enabled: Boolean(code),
  });
}

export function useJoinCircle(code: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ circle: Circle }>(`/circles/join/${code}`, { method: "POST" }),
    onSuccess: () => client.invalidateQueries({ queryKey: sk.circles }),
  });
}

/** Invite people into a circle in the app (they get an invitation to accept). */
export function useInviteToCircle(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (userIds: string[]) => api<{ invited: number }>(`/circles/${id}/invites`, { method: "POST", data: { userIds } }),
    onSuccess: () => client.invalidateQueries({ queryKey: sk.circle(id) }),
  });
}

/** Join a public circle straight from search or its page. */
export function useJoinPublicCircle(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ circle: Circle }>(`/circles/${id}/join`, { method: "POST" }),
    onSuccess: (data) => {
      client.setQueryData(sk.circle(id), data);
      void client.invalidateQueries({ queryKey: sk.circles });
    },
  });
}
