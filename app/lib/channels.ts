"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { ApiError, api, useSession } from "./forooms-api";
import type { Author, Media, ReactionType } from "./types";

/**
 * Broadcast channels and creators, as in the app (mobile/src/api/channels.ts
 * and creators.ts). A channel is one person or team posting updates; people
 * follow, react and comment, but never post. Every creator has one.
 *
 *   GET    /channels?filter=following|discover&cursor=  → { channels, nextCursor }
 *   GET    /channels/feed?cursor=                       → { updates, nextCursor }
 *   GET    /channels/:id                                → { channel }
 *   POST   /channels/:id/follow | DELETE                → 204
 *   GET    /channels/:id/updates?cursor=                → { updates, nextCursor }
 *   POST   /channels/:id/updates { body, media }        → { update }   (team only)
 *   GET    /channels/:id/updates/:u/comments?cursor=    → { comments, nextCursor }
 *   POST   /channels/:id/updates/:u/comments { body }   → { comment }
 *   POST   /channels/:id/updates/:u/reactions { type } | DELETE → 204
 *   GET    /creators/spotlight, /creators?craft=, /users/:handle/creator
 *   POST   /creators/apply { crafts, tagline, links }   → { creator }
 */

/* --------------------------------------------------------------- types ---- */

export type ChannelKind = "creator" | "ministry" | "movement" | "leader";

export type BroadcastChannel = {
  id: string;
  name: string;
  handle: string;
  description: string;
  color: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  owner: Author;
  admins: Author[];
  followerCount: number;
  viewerFollowing: boolean;
  verified: boolean;
  kind: ChannelKind;
  creatorId?: string | null;
  viewerCanPost?: boolean;
  lastUpdateAt?: string | null;
};

export type ChannelSummary = Pick<BroadcastChannel, "id" | "name" | "handle" | "color" | "avatarUrl" | "verified" | "kind">;

export type ChannelUpdate = {
  id: string;
  channelId: string;
  channel?: ChannelSummary;
  author?: Author | null;
  body: string;
  media: Media[];
  createdAt: string;
  reactions: Partial<Record<ReactionType, number>>;
  commentCount: number;
  viewerReaction: ReactionType | null;
};

export type ChannelComment = { id: string; updateId: string; author: Author; body: string; createdAt: string };

type ChannelPage = { channels: BroadcastChannel[]; nextCursor: string | null };
type UpdatePage = { updates: ChannelUpdate[]; nextCursor: string | null };
type CommentPage = { comments: ChannelComment[]; nextCursor: string | null };

export const CHANNEL_KIND_LABEL: Record<ChannelKind, string> = { creator: "Creator", ministry: "Ministry", movement: "Movement", leader: "Leader" };

export type Craft = "music" | "art" | "film" | "writing" | "design" | "photography";
export const CRAFTS: readonly Craft[] = ["music", "art", "film", "writing", "design", "photography"];
export const CRAFT_LABEL: Record<Craft, string> = { music: "Music", art: "Art", film: "Film", writing: "Writing", design: "Design", photography: "Photography" };
export const CRAFT_COLOR: Record<Craft, string> = { music: "#EC5800", art: "#7FBF6A", film: "#7C8CF8", writing: "#E7A6C2", design: "#5BC2B5", photography: "#F6C84C" };
export const CRAFT_EMOJI: Record<Craft, string> = { music: "🎵", art: "🎨", film: "🎬", writing: "✍️", design: "📐", photography: "📷" };

export type CreatorLink = { label: string; url: string };
export type FeaturedWork = Media & { postId?: string | null; format?: string | null };
export type CreatorProfile = {
  userId: string;
  user: Author;
  crafts: Craft[];
  tagline: string;
  links: CreatorLink[];
  featuredMedia: FeaturedWork[];
  channelId: string;
  verified: boolean;
  spotlight?: boolean;
  isNew?: boolean;
  followerCount?: number;
  viewerFollowing?: boolean;
};
export type Spotlight = { creator: CreatorProfile; week: string; headline: string; blurb: string; work: FeaturedWork | null };
type CreatorPage = { creators: CreatorProfile[]; nextCursor: string | null };

const chk = {
  list: (filter: string, who: string) => ["channels", "list", filter, who] as const,
  channel: (id: string) => ["channels", "detail", id] as const,
  updates: (id: string) => ["channels", "updates", id] as const,
  feed: ["channels", "feed"] as const,
  comments: (c: string, u: string) => ["channels", "comments", c, u] as const,
};

/** Waits for the session so viewer-specific fields (following, canPost) are right. */
function useViewer() {
  const s = useSession();
  return { ready: s.status !== "loading", who: s.user?.id ?? "anon", signedIn: s.status === "signedIn" };
}

const withCursor = (path: string, params: Record<string, string | undefined>) => {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  return `${path}${qs.size ? `?${qs}` : ""}`;
};

/* --------------------------------------------------------------- reads ---- */

export function useChannels(filter: "following" | "discover", enabled = true) {
  const v = useViewer();
  return useInfiniteQuery({
    queryKey: chk.list(filter, v.who),
    enabled: enabled && v.ready,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<ChannelPage>(withCursor("/channels", { filter, cursor: pageParam })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useChannel(id: string) {
  const v = useViewer();
  return useQuery({
    queryKey: [...chk.channel(id), v.who],
    enabled: v.ready && Boolean(id),
    queryFn: () => api<{ channel: BroadcastChannel }>(`/channels/${encodeURIComponent(id)}`),
    select: (d) => d.channel,
    retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
  });
}

export function useChannelUpdates(id: string) {
  const v = useViewer();
  return useInfiniteQuery({
    queryKey: [...chk.updates(id), v.who],
    enabled: v.ready && Boolean(id),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<UpdatePage>(withCursor(`/channels/${encodeURIComponent(id)}/updates`, { cursor: pageParam })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Updates from every channel you follow, newest first. Signed in only. */
export function useFollowingUpdates() {
  const v = useViewer();
  return useInfiniteQuery({
    queryKey: [...chk.feed, v.who],
    enabled: v.signedIn,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<UpdatePage>(withCursor("/channels/feed", { cursor: pageParam })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useUpdateComments(channelId: string, updateId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: chk.comments(channelId, updateId),
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<CommentPage>(withCursor(`/channels/${channelId}/updates/${updateId}/comments`, { cursor: pageParam })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export const flatChannels = (d: { pages: ChannelPage[] } | undefined) => d?.pages.flatMap((p) => p.channels) ?? [];
export const flatUpdates = (d: { pages: UpdatePage[] } | undefined) => d?.pages.flatMap((p) => p.updates) ?? [];
export const flatComments = (d: { pages: CommentPage[] } | undefined) => d?.pages.flatMap((p) => p.comments) ?? [];
export const flatCreators = (d: { pages: CreatorPage[] } | undefined) => d?.pages.flatMap((p) => p.creators) ?? [];

export function canPost(channel: BroadcastChannel | undefined, meId: string | undefined) {
  if (!channel) return false;
  if (channel.viewerCanPost !== undefined) return channel.viewerCanPost;
  return Boolean(meId && (channel.owner.id === meId || channel.admins.some((a) => a.id === meId)));
}

/* ------------------------------------------------------------- helpers ---- */

function patchUpdate(client: QueryClient, updateId: string, change: (u: ChannelUpdate) => ChannelUpdate) {
  for (const prefix of [["channels", "updates"], chk.feed]) {
    client.setQueriesData<InfiniteData<UpdatePage>>({ queryKey: prefix }, (data) =>
      data ? { ...data, pages: data.pages.map((p) => ({ ...p, updates: p.updates.map((u) => (u.id === updateId ? change(u) : u)) })) } : data,
    );
  }
}

function applyReaction(u: ChannelUpdate, next: ReactionType | null): ChannelUpdate {
  const prev = u.viewerReaction;
  if (prev === next) return u;
  const counts = { ...u.reactions };
  if (prev) counts[prev] = Math.max(0, (counts[prev] ?? 0) - 1);
  if (next) counts[next] = (counts[next] ?? 0) + 1;
  return { ...u, reactions: counts, viewerReaction: next };
}

function setFollowing<T extends { viewerFollowing?: boolean; followerCount?: number }>(c: T, on: boolean): T {
  if (Boolean(c.viewerFollowing) === on) return c;
  return { ...c, viewerFollowing: on, followerCount: Math.max(0, (c.followerCount ?? 0) + (on ? 1 : -1)) };
}

/* -------------------------------------------------------------- writes ---- */

/** Follow / unfollow a channel, optimistic on its page, in lists and on creator cards. */
export function useToggleChannelFollow() {
  const client = useQueryClient();
  const patch = (channelId: string, on: boolean) => {
    client.setQueriesData<{ channel: BroadcastChannel }>({ queryKey: chk.channel(channelId) }, (d) => (d ? { channel: setFollowing(d.channel, on) } : d));
    client.setQueriesData<InfiniteData<ChannelPage>>({ queryKey: ["channels", "list"] }, (d) =>
      d ? { ...d, pages: d.pages.map((p) => ({ ...p, channels: p.channels.map((c) => (c.id === channelId ? setFollowing(c, on) : c)) })) } : d,
    );
    client.setQueriesData<InfiniteData<CreatorPage>>({ queryKey: ["creators", "list"] }, (d) =>
      d ? { ...d, pages: d.pages.map((p) => ({ ...p, creators: p.creators.map((c) => (c.channelId === channelId ? setFollowing(c, on) : c)) })) } : d,
    );
    client.setQueriesData<{ spotlight: Spotlight | null }>({ queryKey: ["creators", "spotlight"] }, (d) =>
      d?.spotlight?.creator.channelId === channelId ? { spotlight: { ...d.spotlight, creator: setFollowing(d.spotlight.creator, on) } } : d,
    );
  };
  return useMutation({
    mutationFn: ({ channelId, on }: { channelId: string; on: boolean }) => api<void>(`/channels/${channelId}/follow`, { method: on ? "POST" : "DELETE" }),
    onMutate: ({ channelId, on }) => patch(channelId, on),
    onError: (_e, { channelId, on }) => patch(channelId, !on),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: chk.feed });
    },
  });
}

export function usePostUpdate(channelId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => api<{ update: ChannelUpdate }>(`/channels/${channelId}/updates`, { method: "POST", json: { body, media: [] } }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: chk.updates(channelId) });
      void client.invalidateQueries({ queryKey: chk.feed });
    },
  });
}

export function useReactToUpdate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ update, type }: { update: ChannelUpdate; type: ReactionType | null }) =>
      api<void>(`/channels/${update.channelId}/updates/${update.id}/reactions`, { method: type ? "POST" : "DELETE", json: type ? { type } : undefined }),
    onMutate: ({ update, type }) => {
      patchUpdate(client, update.id, (u) => applyReaction(u, type));
      return { id: update.id, was: update.viewerReaction };
    },
    onError: (_e, _v, ctx) => {
      if (ctx) patchUpdate(client, ctx.id, (u) => applyReaction(u, ctx.was));
    },
  });
}

export function useAddUpdateComment(channelId: string, updateId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => api<{ comment: ChannelComment }>(`/channels/${channelId}/updates/${updateId}/comments`, { method: "POST", json: { body } }),
    onSuccess: ({ comment }) => {
      client.setQueryData<InfiniteData<CommentPage>>(chk.comments(channelId, updateId), (d) =>
        d ? { ...d, pages: d.pages.map((p, i, all) => (i === all.length - 1 ? { ...p, comments: [...p.comments, comment] } : p)) } : d,
      );
      patchUpdate(client, updateId, (u) => ({ ...u, commentCount: u.commentCount + 1 }));
    },
  });
}

/* ------------------------------------------------------------ creators ---- */

/** The app's "fair boost": never more than two established creators side by side while a new one waits. */
export function interleaveNewCreators(list: CreatorProfile[]) {
  const fresh = list.filter((c) => c.isNew);
  const known = list.filter((c) => !c.isNew);
  const out: CreatorProfile[] = [];
  while (fresh.length || known.length) {
    if (known.length) out.push(known.shift()!);
    if (fresh.length) out.push(fresh.shift()!);
    if (known.length && out.length % 3 !== 0) out.push(known.shift()!);
  }
  return out;
}

export function useSpotlight() {
  const v = useViewer();
  return useQuery({
    queryKey: ["creators", "spotlight", v.who],
    enabled: v.ready,
    queryFn: () => api<{ spotlight: Spotlight | null }>("/creators/spotlight"),
    select: (d) => d.spotlight,
    staleTime: 10 * 60_000,
  });
}

export function useCreators(craft: Craft | null) {
  const v = useViewer();
  return useInfiniteQuery({
    queryKey: ["creators", "list", craft ?? "all", v.who],
    enabled: v.ready,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<CreatorPage>(withCursor("/creators", { craft: craft ?? undefined, cursor: pageParam })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Null when they aren't a creator (404). */
export function useCreatorByHandle(handle: string | undefined) {
  return useQuery({
    queryKey: ["creators", "user", (handle ?? "").toLowerCase()],
    enabled: Boolean(handle),
    queryFn: async () => {
      try {
        return (await api<{ creator: CreatorProfile }>(`/users/${encodeURIComponent(handle ?? "")}/creator`)).creator;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
  });
}

export function useApplyAsCreator() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { crafts: Craft[]; tagline: string; links: CreatorLink[] }) => api<{ creator: CreatorProfile }>("/creators/apply", { method: "POST", json: input }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["creators"] });
      void client.invalidateQueries({ queryKey: ["channels"] });
    },
  });
}

/** The picture for a featured work: its photo, video poster or track artwork. Null for a lyric card. */
export function workImage(work: FeaturedWork): string | null {
  if (work.kind === "audio") return work.artworkUrl ?? null;
  if (work.kind === "video") return work.posterUrl;
  return work.url || null;
}

