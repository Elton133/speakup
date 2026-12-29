import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { ApiAuthor } from "./types";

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
};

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
};

export type ChannelMessage = {
  id: string;
  channelId: string;
  author: ApiAuthor;
  body: string;
  createdAt: string;
  replyTo: { id: string; authorName: string; body: string } | null;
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
    mutationFn: (input: { name: string; description: string; categoryId: string; channels: string[] }) =>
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
    mutationFn: (input: { name: string; topic: string }) =>
      api<{ channel: ForumChannel }>(`/forums/${forumId}/channels`, { method: "POST", data: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: fk.forum(forumId) }),
  });
}

export function useSendMessage(forumId: string, channelId: string) {
  const client = useQueryClient();
  const key = fk.messages(forumId, channelId);
  return useMutation({
    mutationFn: (input: { body: string; replyToId?: string }) =>
      api<{ message: ChannelMessage }>(`/forums/${forumId}/channels/${channelId}/messages`, {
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
