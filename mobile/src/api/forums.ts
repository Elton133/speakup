import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { ApiAuthor } from "./types";
import { withMyReaction, type MessageMedia, type MessageReaction } from "./social";

/**
 * Forums: system categories → forums (created by people, led by moderators)
 * → channels (chat rooms) → messages.
 *
 * Server contract (not built yet — the dev bypass answers these):
 *
 *   GET    /forums/categories                         → { categories }
 *   GET    /forums?category=&cursor=                  → { forums, nextCursor }
 *   GET    /forums/mine                               → { forums }
 *   GET    /forums/live                               → { forums }       (activeNow > 0, most active first)
 *   POST   /forums  { name, description, categoryId, channels: string[] } → { forum }
 *   GET    /forums/:id                                → { forum }        (with channels + moderators)
 *   POST   /forums/:id/membership                     → 204  (join)
 *   DELETE /forums/:id/membership                     → 204  (leave)
 *   POST   /forums/:id/channels  { name, topic }      → { channel }      (owner/moderator only)
 *   GET    /forums/:id/channels/:channelId/messages?cursor= → { messages, nextCursor }  (newest first)
 *   POST   /forums/:id/channels/:channelId/messages  { body, replyToId? } → { message }
 *
 * Roles: the creator is `owner`; owners appoint `moderator`s; everyone else who
 * joined is `member`. Only owners and moderators may create channels.
 *
 * Presence: every Forum and ForumChannel carries `activeNow`, the number of
 * people seen in it in the last few minutes (reading or writing). A forum also
 * names its `liveChannelId`, the busiest channel right now, or null when it is
 * quiet. A channel carries `typing`: display names of people typing in it at
 * this moment, at most 3, never including the viewer. Clients poll for these
 * until the server offers a live connection.
 */

/* --------------------------------------------------------------- types ---- */

export type ForumRole = "owner" | "moderator" | "member";

export type ForumCategory = {
  id: string;
  name: string;
  description: string;
  /** Accent colour for the category's chips and covers. */
  color: string;
};

export type ForumChannel = {
  id: string;
  forumId: string;
  name: string;
  topic: string;
  lastMessageAt: string | null;
  messageCount: number;
  /** People here in the last few minutes. */
  activeNow: number;
  /** Display names typing right now (max 3, never you). */
  typing: string[];
  /** The moderator who opened the room. */
  hostId?: string | null;
  /** "everyone" can read along; "members" is for the foroom's members. */
  access?: "everyone" | "members";
  /** Pinned at the top: a host banner or a link. */
  pinned?: RoomPin | null;
};

export type RoomPin = { kind: "banner" | "link"; text: string; url: string | null };

/** Someone in a room right now (or its host). */
export type RoomPerson = ApiAuthor & { host: boolean; role: "owner" | "moderator" | "member" | null; here: boolean };

export type Forum = {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  color: string;
  /** The forum's profile photo; null shows its colour and initial. */
  avatarUrl: string | null;
  coverUrl: string | null;
  memberCount: number;
  /** The people in charge: the owner first, then moderators. */
  moderators: (ApiAuthor & { role: Exclude<ForumRole, "member"> })[];
  channels: ForumChannel[];
  createdAt: string;
  /** Null when you have not joined. */
  viewerRole: ForumRole | null;
  /** People active anywhere in the forum in the last few minutes. */
  activeNow: number;
  /** The busiest channel right now; null when nobody is talking. */
  liveChannelId: string | null;
  /** "pending" until the team approves a new foroom; "declined" with a note. */
  status?: "pending" | "live" | "declined" | "held" | "removed";
  reviewNote?: string;
  /** You muted this foroom: you stay in it but hear nothing. */
  viewerMuted?: boolean;
  /** Set by the owner and moderators. Missing on older servers. */
  settings?: ForumSettings;
};

export type ForumSettings = {
  /** How many can listen in a live started here, unless the host picks. */
  roomSize: number;
  /** Who can start a live in its rooms. */
  goLive: "members" | "moderators";
  /** Who can open a new room. */
  openRooms: "members" | "moderators";
};

/** The room sizes a foroom (or a host) can pick from. */
export const ROOM_SIZES = [25, 50, 100, 200, 500] as const;

export type ChannelMessage = {
  id: string;
  channelId: string;
  author: ApiAuthor;
  body: string;
  media?: MessageMedia | null;
  reactions?: MessageReaction[];
  createdAt: string;
  replyTo: { id: string; authorName: string; body: string } | null;
  held?: boolean;
};

type ForumPage = { forums: Forum[]; nextCursor: string | null };
type MessagePage = { messages: ChannelMessage[]; nextCursor: string | null };

export const fk = {
  all: ["forums"] as const,
  categories: () => ["forums", "categories"] as const,
  list: (category: string | null) => ["forums", "list", category ?? "all"] as const,
  mine: () => ["forums", "mine"] as const,
  live: () => ["forums", "live"] as const,
  forum: (id: string) => ["forums", "detail", id] as const,
  messages: (forumId: string, channelId: string) =>
    ["forums", "messages", forumId, channelId] as const,
};

export function canModerate(forum: Forum | undefined) {
  return forum?.viewerRole === "owner" || forum?.viewerRole === "moderator";
}

/* --------------------------------------------------------------- reads ---- */

export function useForumCategories() {
  return useQuery({
    queryKey: fk.categories(),
    queryFn: () => api<{ categories: ForumCategory[] }>("/forums/categories"),
    select: (data) => data.categories,
    staleTime: 10 * 60_000,
  });
}

export function useForums(category: string | null) {
  return useInfiniteQuery({
    queryKey: fk.list(category),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<ForumPage>("/forums", { params: { category: category ?? undefined, cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: ForumPage) => last.nextCursor ?? undefined,
    // Keeps the "talking now" counts fresh while the tab is open.
    refetchInterval: 30_000,
  });
}

export function useMyForums() {
  return useQuery({
    queryKey: fk.mine(),
    queryFn: () => api<{ forums: Forum[] }>("/forums/mine"),
    select: (data) => data.forums,
  });
}

/** Pass `{ live: true }` on screens that show presence, to poll for it. */
export function useForum(id: string | undefined, options?: { live?: boolean }) {
  return useQuery({
    queryKey: fk.forum(id ?? ""),
    queryFn: () => api<{ forum: Forum }>(`/forums/${id}`),
    select: (data) => data.forum,
    enabled: Boolean(id),
    refetchInterval: options?.live ? 8000 : false,
  });
}

/** Forums with people in them right now, most active first. Polled. */
export function useLiveForums(enabled = true) {
  return useQuery({
    queryKey: fk.live(),
    queryFn: () => api<{ forums: Forum[] }>("/forums/live"),
    select: (data) => data.forums,
    enabled,
    refetchInterval: 15_000,
  });
}

/** Most active channels first; quiet ones keep their order. */
export function sortChannelsByActivity(channels: ForumChannel[]) {
  return channels
    .map((channel, index) => ({ channel, index }))
    .sort((a, b) => b.channel.activeNow - a.channel.activeNow || a.index - b.index)
    .map(({ channel }) => channel);
}

/** "Ama is typing", "Ama and Kofi are typing", "Ama, Kofi and Esi are typing". */
export function typingLabel(names: string[]) {
  const first = names.slice(0, 3).map((name) => name.split(" ")[0] || name);
  if (first.length === 0) return "";
  if (first.length === 1) return `${first[0]} is typing`;
  return `${first.slice(0, -1).join(", ")} and ${first[first.length - 1]} are typing`;
}

/**
 * A channel's messages, newest first (render in an inverted list). Polled
 * every few seconds until the server offers a live connection.
 */
export function useChannelMessages(forumId: string | undefined, channelId: string | undefined) {
  return useInfiniteQuery({
    queryKey: fk.messages(forumId ?? "", channelId ?? ""),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<MessagePage>(`/forums/${forumId}/channels/${channelId}/messages`, {
        params: { cursor: pageParam },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: MessagePage) => last.nextCursor ?? undefined,
    enabled: Boolean(forumId && channelId),
    // A safety net only: new messages arrive live over the socket
    // (lib/realtime.ts). Fast polling remains in dev mode, which has no socket.
    refetchInterval: process.env.EXPO_PUBLIC_DEV_BYPASS === "1" ? 5000 : 30_000,
  });
}

/* -------------------------------------------------------------- writes ---- */

export function useCreateForum() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; description: string; categoryId: string; channels?: string[] }) =>
      api<{ forum: Forum }>("/forums", { method: "POST", data: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: fk.all }),
  });
}

export function useToggleMembership() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ forumId, join }: { forumId: string; join: boolean }) =>
      api<void>(`/forums/${forumId}/membership`, { method: join ? "POST" : "DELETE" }),
    onMutate: async ({ forumId, join }) => {
      await client.cancelQueries({ queryKey: fk.forum(forumId) });
      client.setQueryData<{ forum: Forum }>(fk.forum(forumId), (data) =>
        data
          ? {
              forum: {
                ...data.forum,
                viewerRole: join ? "member" : null,
                memberCount: Math.max(0, data.forum.memberCount + (join ? 1 : -1)),
              },
            }
          : data,
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: fk.all }),
  });
}

export function useCreateChannel(forumId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; topic?: string; access?: "everyone" | "members"; pinned?: RoomPin | null }) =>
      api<{ channel: ForumChannel }>(`/forums/${forumId}/channels`, { method: "POST", data: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: fk.forum(forumId) }),
  });
}

export function useSendMessage(forumId: string, channelId: string) {
  const client = useQueryClient();
  const key = fk.messages(forumId, channelId);
  return useMutation({
    mutationFn: (input: { body?: string; media?: MessageMedia; replyToId?: string }) =>
      api<{ message: ChannelMessage; moderation?: { status: string } }>(`/forums/${forumId}/channels/${channelId}/messages`, {
        method: "POST",
        data: input,
      }),
    onSuccess: ({ message }) => {
      // Put the new message at the head so it appears instantly.
      client.setQueryData<{ pages: MessagePage[]; pageParams: unknown[] }>(key, (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page, i) =>
                i === 0
                  ? { ...page, messages: [message, ...page.messages.filter((m) => m.id !== message.id)] }
                  : page,
              ),
            }
          : data,
      );
    },
  });
}

export function flattenMessages(data: { pages: MessagePage[] } | undefined) {
  return data?.pages.flatMap((page) => page.messages) ?? [];
}

export function flattenForums(data: { pages: ForumPage[] } | undefined) {
  return data?.pages.flatMap((page) => page.forums) ?? [];
}

/** Owners and moderators: set or remove the forum's profile photo or cover. */
export function useUpdateForumImages(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: { avatarUrl?: string | null; coverUrl?: string | null }) =>
      api<{ forum: Forum }>(`/forums/${id}`, { method: "PATCH", data }),
    onSuccess: (data) => {
      client.setQueryData(fk.forum(id), data);
      client.invalidateQueries({ queryKey: ["forums", "list"] });
      client.invalidateQueries({ queryKey: fk.mine() });
    },
  });
}

/** The owner deletes the foroom for everyone. */
export function useDeleteForum(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/forums/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      client.removeQueries({ queryKey: fk.forum(id) });
      client.invalidateQueries({ queryKey: ["forums"] });
    },
  });
}

/** Owners and moderators: rename the foroom, rewrite its description, change its settings. */
export function useUpdateForum(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: { name?: string; description?: string; settings?: Partial<ForumSettings> }) =>
      api<{ forum: Forum }>(`/forums/${id}`, { method: "PATCH", data }),
    onSuccess: (data) => {
      client.setQueryData(fk.forum(id), data);
      client.invalidateQueries({ queryKey: ["forums", "list"] });
      client.invalidateQueries({ queryKey: fk.mine() });
    },
  });
}

/** The host or moderators change a room: name, topic, who can read it, what's pinned. */
export function useUpdateRoom(forumId: string, channelId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { name?: string; topic?: string; access?: "everyone" | "members"; pinned?: RoomPin | null }) =>
      api(`/forums/${forumId}/channels/${channelId}`, { method: "PATCH", data: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: fk.forum(forumId) }),
  });
}

/** Unsend your own message in a room, or (moderators) delete anyone's. Photos go with it. */
export function useDeleteChannelMessage(forumId: string, channelId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => api(`/forums/${forumId}/channels/${channelId}/messages/${messageId}`, { method: "DELETE" }),
    onSuccess: (_r, messageId) => {
      client.setQueryData<{ pages: { messages: { id: string }[] }[]; pageParams: unknown[] }>(fk.messages(forumId, channelId), (data) =>
        data ? { ...data, pages: data.pages.map((p) => ({ ...p, messages: p.messages.filter((m) => m.id !== messageId) })) } : data,
      );
    },
  });
}

/** Who's in a room right now, host first. Refreshed while you're there. */
export function useRoomPeople(forumId: string | undefined, channelId: string | undefined) {
  return useQuery({
    queryKey: ["forums", "people", forumId ?? "", channelId ?? ""] as const,
    queryFn: () => api<{ people: RoomPerson[] }>(`/forums/${forumId}/channels/${channelId}/people`),
    select: (d) => d.people,
    enabled: Boolean(forumId && channelId),
    refetchInterval: 15_000,
  });
}

export type ForumMember = ApiAuthor & { role: ForumRole };

/** The foroom's people and their roles (moderators only), for choosing moderators. */
export function useForumMembers(forumId: string, q: string, enabled: boolean) {
  return useQuery({
    queryKey: ["forums", "members", forumId, q.trim().toLowerCase()] as const,
    queryFn: () => api<{ members: ForumMember[] }>(`/forums/${forumId}/members`, { params: { q: q.trim() || undefined } }),
    select: (d) => d.members,
    enabled,
  });
}

/** The super moderator makes someone a moderator, or steps them back to member. */
export function useSetModerator(forumId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, on }: { userId: string; on: boolean }) =>
      on
        ? api(`/forums/${forumId}/moderators`, { method: "POST", data: { userId } })
        : api(`/forums/${forumId}/moderators/${userId}`, { method: "DELETE" }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["forums", "members", forumId] });
      void client.invalidateQueries({ queryKey: fk.forum(forumId) });
    },
  });
}

export type LiveRoom = {
  id: string;
  name: string;
  access: "everyone" | "members";
  pinned: RoomPin | null;
  here: number;
  lastMessageAt: string | null;
  people: ApiAuthor[];
  forum: { id: string; name: string; avatarUrl: string | null; coverUrl?: string | null; memberCount: number; joined: boolean };
};

/** Rooms with people in them now (or talking in the last half hour), busiest first. For Home. */
export function useLiveRooms(enabled = true) {
  return useQuery({
    queryKey: ["forums", "rooms", "live"] as const,
    queryFn: () => api<{ rooms: LiveRoom[] }>("/forums/rooms/live"),
    select: (data) => data.rooms,
    enabled,
    refetchInterval: 20_000,
  });
}

/** A tapback on a room message. Shows at once; the server's answer settles it. */
export function useReactChannelMessage(forumId: string, channelId: string) {
  const client = useQueryClient();
  const key = fk.messages(forumId, channelId);
  const patch = (messageId: string, fn: (r: MessageReaction[] | undefined) => MessageReaction[]) =>
    client.setQueryData<{ pages: MessagePage[]; pageParams: unknown[] }>(key, (d) =>
      d ? { ...d, pages: d.pages.map((p) => ({ ...p, messages: p.messages.map((m) => (m.id === messageId ? { ...m, reactions: fn(m.reactions) } : m)) })) } : d,
    );
  return useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string | null }) =>
      api<{ reactions: MessageReaction[] }>(`/forums/${forumId}/channels/${channelId}/messages/${messageId}/reaction`, { method: "POST", data: { emoji } }),
    onMutate: ({ messageId, emoji }) => patch(messageId, (r) => withMyReaction(r, emoji)),
    onSuccess: ({ reactions }, { messageId }) => patch(messageId, () => reactions),
    onError: () => client.invalidateQueries({ queryKey: key }),
  });
}

/* ----------------------------------------------------------- managing ---- */

export type BannedPerson = ApiAuthor & { bannedAt: string };

function refreshPeople(client: ReturnType<typeof useQueryClient>, forumId: string) {
  void client.invalidateQueries({ queryKey: ["forums", "members", forumId] });
  void client.invalidateQueries({ queryKey: ["forums", "bans", forumId] });
  void client.invalidateQueries({ queryKey: fk.forum(forumId) });
}

/** The owner hands the foroom to someone in it; they stay on as a moderator. */
export function useHandOverForum(forumId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api<{ forum: Forum }>(`/forums/${forumId}/owner`, { method: "POST", data: { userId } }),
    onSuccess: (data) => client.setQueryData(fk.forum(forumId), data),
    onSettled: () => {
      refreshPeople(client, forumId);
      void client.invalidateQueries({ queryKey: fk.mine() });
    },
  });
}

/** Moderators remove someone (they can join again) or ban them (they can't). */
export function useRemoveMember(forumId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, ban }: { userId: string; ban: boolean }) =>
      ban
        ? api(`/forums/${forumId}/bans`, { method: "POST", data: { userId } })
        : api(`/forums/${forumId}/members/${userId}`, { method: "DELETE" }),
    onSettled: () => refreshPeople(client, forumId),
  });
}

/** Who's banned from the foroom (moderators only). */
export function useForumBans(forumId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["forums", "bans", forumId] as const,
    queryFn: () => api<{ banned: BannedPerson[] }>(`/forums/${forumId}/bans`),
    select: (d) => d.banned,
    enabled,
  });
}

/** Lift a ban: they can join again. */
export function useUnban(forumId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api(`/forums/${forumId}/bans/${userId}`, { method: "DELETE" }),
    onSettled: () => refreshPeople(client, forumId),
  });
}

/** The host or moderators delete a room (its chat goes, a live in it ends). */
export function useDeleteRoom(forumId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (channelId: string) => api(`/forums/${forumId}/channels/${channelId}`, { method: "DELETE" }),
    onSuccess: (_r, channelId) => {
      client.setQueryData<{ forum: Forum }>(fk.forum(forumId), (d) =>
        d ? { forum: { ...d.forum, channels: d.forum.channels.filter((c) => c.id !== channelId) } } : d,
      );
      client.removeQueries({ queryKey: fk.messages(forumId, channelId) });
    },
    onSettled: () => client.invalidateQueries({ queryKey: fk.all }),
  });
}

/** Moderators put the rooms in order (every room id, top first). Shows at once. */
export function useReorderRooms(forumId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api(`/forums/${forumId}/channels/order`, { method: "PATCH", data: { ids } }),
    onMutate: async (ids) => {
      await client.cancelQueries({ queryKey: fk.forum(forumId) });
      const before = client.getQueryData<{ forum: Forum }>(fk.forum(forumId));
      client.setQueryData<{ forum: Forum }>(fk.forum(forumId), (d) => {
        if (!d) return d;
        const byId = new Map(d.forum.channels.map((c) => [c.id, c]));
        return { forum: { ...d.forum, channels: ids.map((i) => byId.get(i)).filter((c): c is ForumChannel => Boolean(c)) } };
      });
      return { before };
    },
    onError: (_e, _ids, ctx) => {
      if (ctx?.before) client.setQueryData(fk.forum(forumId), ctx.before);
    },
    onSettled: () => client.invalidateQueries({ queryKey: fk.forum(forumId) }),
  });
}

/** Mute a foroom: you stay in it but hear nothing from it. */
export function useMuteForum(forumId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (muted: boolean) => api(`/forums/${forumId}/membership`, { method: "PATCH", data: { muted } }),
    onMutate: (muted) => {
      client.setQueryData<{ forum: Forum }>(fk.forum(forumId), (d) => (d ? { forum: { ...d.forum, viewerMuted: muted } } : d));
    },
    onSettled: () => client.invalidateQueries({ queryKey: fk.forum(forumId) }),
  });
}

/** Moderators reset the invite links: every shared link stops working. */
export function useResetInvites(forumId: string) {
  return useMutation({
    mutationFn: () => api<{ revoked: number }>(`/forums/${forumId}/invites`, { method: "DELETE" }),
  });
}
