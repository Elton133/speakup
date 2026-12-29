import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { ApiAuthor, ApiMedia, ReactionType } from "./types";

/**
 * Broadcast channels: one person or team posts updates, people follow.
 * Followers react and comment; they never post. Separate from Forums, which
 * are group conversations.
 *
 * Every creator gets a channel automatically (`kind: "creator"`, `creatorId`
 * set). Leaders, ministries and movements create theirs with POST /channels.
 *
 * Server contract (not built yet — the dev bypass answers these):
 *
 *   GET    /channels?filter=following|discover&cursor=   → { channels, nextCursor }
 *   GET    /channels/:id                                 → { channel }
 *   POST   /channels  { name, handle, description, color, kind } → { channel }
 *   POST   /channels/:id/follow                          → 204
 *   DELETE /channels/:id/follow                          → 204
 *   GET    /channels/:id/updates?cursor=                 → { updates, nextCursor }  (newest first)
 *   POST   /channels/:id/updates  { body, media }        → { update }   (owner/admin only; 403 otherwise)
 *   GET    /channels/:id/updates/:updateId/comments?cursor= → { comments, nextCursor }  (oldest first)
 *   POST   /channels/:id/updates/:updateId/comments { body } → { comment }
 *
 * Additions the client also uses:
 *
 *   GET    /channels/feed?cursor=                        → { updates, nextCursor }
 *          Updates from every channel the viewer follows, newest first. Each
 *          update carries `channel` (a ChannelSummary) so a card can name it.
 *   POST   /channels/:id/updates/:updateId/reactions { type } → 204  (replaces the viewer's reaction)
 *   DELETE /channels/:id/updates/:updateId/reactions        → 204
 *
 * Reactions reuse the post reaction types ("I'm with you", "This helped",
 * "Needed this"); a viewer holds at most one per update.
 */

/* --------------------------------------------------------------- types ---- */

export type ChannelKind = "creator" | "ministry" | "movement" | "leader";

export type BroadcastChannel = {
  id: string;
  name: string;
  /** Display casing, no @. */
  handle: string;
  description: string;
  /** Accent for the cover wash and avatar fallback. */
  color: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  owner: ApiAuthor;
  /** People who may post besides the owner. */
  admins: ApiAuthor[];
  followerCount: number;
  viewerFollowing: boolean;
  verified: boolean;
  kind: ChannelKind;
  /** The creator's user id, for a creator's automatic channel. */
  creatorId?: string | null;
  /** True when the viewer is the owner or an admin. Absent → derive from owner/admins. */
  viewerCanPost?: boolean;
  /** When the channel last posted, for "active" sorting. */
  lastUpdateAt?: string | null;
};

/** Just enough of a channel to label an update in the Following stream. */
export type ChannelSummary = Pick<
  BroadcastChannel,
  "id" | "name" | "handle" | "color" | "avatarUrl" | "verified" | "kind"
>;

export type ChannelUpdate = {
  id: string;
  channelId: string;
  /** Present on the Following stream; may be absent on a channel's own page. */
  channel?: ChannelSummary;
  /** Who on the team wrote it. Absent → the channel itself. */
  author?: ApiAuthor | null;
  body: string;
  media: ApiMedia[];
  createdAt: string;
  /** Per-type counts; missing means 0. */
  reactions: Partial<Record<ReactionType, number>>;
  commentCount: number;
  viewerReaction: ReactionType | null;
};

export type ChannelComment = {
  id: string;
  updateId: string;
  author: ApiAuthor;
  body: string;
  createdAt: string;
};

export type ChannelFilter = "following" | "discover";

export type CreateChannelInput = {
  name: string;
  handle: string;
  description: string;
  color: string;
  kind: Exclude<ChannelKind, "creator">;
};

type ChannelPage = { channels: BroadcastChannel[]; nextCursor: string | null };
export type UpdatePage = { updates: ChannelUpdate[]; nextCursor: string | null };
type CommentPage = { comments: ChannelComment[]; nextCursor: string | null };

export const CHANNEL_KIND_LABEL: Record<ChannelKind, string> = {
  creator: "Creator",
  ministry: "Ministry",
  movement: "Movement",
  leader: "Leader",
};

export const chk = {
  all: ["channels"] as const,
  list: (filter: ChannelFilter) => ["channels", "list", filter] as const,
  channel: (id: string) => ["channels", "detail", id] as const,
  updates: (id: string) => ["channels", "updates", id] as const,
  feed: () => ["channels", "feed"] as const,
  comments: (channelId: string, updateId: string) =>
    ["channels", "comments", channelId, updateId] as const,
};

export function canPost(channel: BroadcastChannel | undefined, meId: string | undefined) {
  if (!channel) return false;
  if (channel.viewerCanPost !== undefined) return channel.viewerCanPost;
  return Boolean(
    meId && (channel.owner.id === meId || channel.admins.some((a) => a.id === meId)),
  );
}

export function updateReactionTotal(update: ChannelUpdate) {
  return Object.values(update.reactions).reduce((sum, n) => sum + Math.max(0, n ?? 0), 0);
}

export function flattenChannels(data: { pages: ChannelPage[] } | undefined) {
  return data?.pages.flatMap((page) => page.channels) ?? [];
}

export function flattenUpdates(data: { pages: UpdatePage[] } | undefined) {
  return data?.pages.flatMap((page) => page.updates) ?? [];
}

export function flattenComments(data: { pages: CommentPage[] } | undefined) {
  return data?.pages.flatMap((page) => page.comments) ?? [];
}

/* --------------------------------------------------------------- reads ---- */

export function useChannels(filter: ChannelFilter, enabled = true) {
  return useInfiniteQuery({
    queryKey: chk.list(filter),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<ChannelPage>("/channels", { params: { filter, cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: ChannelPage) => last.nextCursor ?? undefined,
    enabled,
  });
}

export function useChannel(id: string | undefined) {
  return useQuery({
    queryKey: chk.channel(id ?? ""),
    queryFn: () => api<{ channel: BroadcastChannel }>(`/channels/${id}`),
    select: (data) => data.channel,
    enabled: Boolean(id),
  });
}

export function useChannelUpdates(id: string | undefined) {
  return useInfiniteQuery({
    queryKey: chk.updates(id ?? ""),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<UpdatePage>(`/channels/${id}/updates`, { params: { cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: UpdatePage) => last.nextCursor ?? undefined,
    enabled: Boolean(id),
  });
}

/** Updates from every channel you follow, newest first. */
export function useFollowingUpdates(enabled = true) {
  return useInfiniteQuery({
    queryKey: chk.feed(),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<UpdatePage>("/channels/feed", { params: { cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: UpdatePage) => last.nextCursor ?? undefined,
    enabled,
  });
}

export function useUpdateComments(channelId: string | undefined, updateId: string | undefined) {
  return useInfiniteQuery({
    queryKey: chk.comments(channelId ?? "", updateId ?? ""),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<CommentPage>(`/channels/${channelId}/updates/${updateId}/comments`, {
        params: { cursor: pageParam },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: CommentPage) => last.nextCursor ?? undefined,
    enabled: Boolean(channelId && updateId),
  });
}

/* ------------------------------------------------------------- helpers ---- */

/** Patches one update wherever it is cached: its channel page and the stream. */
function patchUpdate(
  client: QueryClient,
  updateId: string,
  change: (u: ChannelUpdate) => ChannelUpdate,
) {
  client.setQueriesData<InfiniteData<UpdatePage>>({ queryKey: ["channels", "updates"] }, (data) =>
    mapPages(data, updateId, change),
  );
  client.setQueryData<InfiniteData<UpdatePage>>(chk.feed(), (data) =>
    mapPages(data, updateId, change),
  );
}

function mapPages(
  data: InfiniteData<UpdatePage> | undefined,
  updateId: string,
  change: (u: ChannelUpdate) => ChannelUpdate,
) {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      updates: page.updates.map((u) => (u.id === updateId ? change(u) : u)),
    })),
  };
}

function applyReaction(update: ChannelUpdate, next: ReactionType | null): ChannelUpdate {
  const prev = update.viewerReaction;
  if (prev === next) return update;
  const counts = { ...update.reactions };
  if (prev) counts[prev] = Math.max(0, (counts[prev] ?? 0) - 1);
  if (next) counts[next] = (counts[next] ?? 0) + 1;
  return { ...update, reactions: counts, viewerReaction: next };
}

function setFollowing(channel: BroadcastChannel, on: boolean): BroadcastChannel {
  if (channel.viewerFollowing === on) return channel;
  return {
    ...channel,
    viewerFollowing: on,
    followerCount: Math.max(0, channel.followerCount + (on ? 1 : -1)),
  };
}

/* -------------------------------------------------------------- writes ---- */

export function useCreateBroadcastChannel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateChannelInput) =>
      api<{ channel: BroadcastChannel }>("/channels", { method: "POST", data: input }),
    onSuccess: ({ channel }) => {
      client.setQueryData(chk.channel(channel.id), { channel });
      client.invalidateQueries({ queryKey: ["channels", "list"] });
    },
  });
}

/**
 * Follow / unfollow, optimistic on the channel page and in every list, so the
 * button and the count move together.
 */
export function useToggleChannelFollow() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ channelId, on }: { channelId: string; on: boolean }) =>
      api<void>(`/channels/${channelId}/follow`, { method: on ? "POST" : "DELETE" }),
    onMutate: async ({ channelId, on }) => {
      await client.cancelQueries({ queryKey: chk.channel(channelId) });
      const previous = client.getQueryData<{ channel: BroadcastChannel }>(chk.channel(channelId));
      client.setQueryData<{ channel: BroadcastChannel }>(chk.channel(channelId), (data) =>
        data ? { channel: setFollowing(data.channel, on) } : data,
      );
      client.setQueriesData<InfiniteData<ChannelPage>>({ queryKey: ["channels", "list"] }, (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                channels: page.channels.map((c) => (c.id === channelId ? setFollowing(c, on) : c)),
              })),
            }
          : data,
      );
      return { previous, channelId };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(chk.channel(context.channelId), context.previous);
      client.invalidateQueries({ queryKey: ["channels", "list"] });
    },
    onSettled: () => {
      client.invalidateQueries({ queryKey: chk.feed() });
      client.invalidateQueries({ queryKey: ["channels", "list"] });
      client.invalidateQueries({ queryKey: ["creators"] });
    },
  });
}

export function usePostUpdate(channelId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; media?: Omit<ApiMedia, "status">[] }) =>
      api<{ update: ChannelUpdate }>(`/channels/${channelId}/updates`, {
        method: "POST",
        data: input,
      }),
    onSuccess: ({ update }) => {
      client.setQueryData<InfiniteData<UpdatePage>>(chk.updates(channelId), (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page, i) =>
                i === 0 ? { ...page, updates: [update, ...page.updates] } : page,
              ),
            }
          : data,
      );
      client.invalidateQueries({ queryKey: chk.feed() });
    },
  });
}

export function useReactToUpdate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ update, type }: { update: ChannelUpdate; type: ReactionType | null }) =>
      api<void>(`/channels/${update.channelId}/updates/${update.id}/reactions`, {
        method: type ? "POST" : "DELETE",
        data: type ? { type } : undefined,
      }),
    onMutate: ({ update, type }) => {
      patchUpdate(client, update.id, (u) => applyReaction(u, type));
      return { id: update.id, was: update.viewerReaction };
    },
    onError: (_error, _vars, context) => {
      if (context) patchUpdate(client, context.id, (u) => applyReaction(u, context.was));
    },
  });
}

export function useAddUpdateComment(channelId: string, updateId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      api<{ comment: ChannelComment }>(`/channels/${channelId}/updates/${updateId}/comments`, {
        method: "POST",
        data: { body },
      }),
    onSuccess: ({ comment }) => {
      client.setQueryData<InfiniteData<CommentPage>>(chk.comments(channelId, updateId), (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page, i, all) =>
                i === all.length - 1 ? { ...page, comments: [...page.comments, comment] } : page,
              ),
            }
          : data,
      );
      patchUpdate(client, updateId, (u) => ({ ...u, commentCount: u.commentCount + 1 }));
    },
  });
}

/** The owner and admins: set or remove the channel's profile photo or cover. */
export function useUpdateChannelImages(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: { avatarUrl?: string | null; coverUrl?: string | null }) =>
      api<{ channel: BroadcastChannel }>(`/channels/${id}`, { method: "PATCH", data }),
    onSuccess: (data) => {
      client.setQueryData(chk.channel(id), data);
      client.invalidateQueries({ queryKey: ["channels", "list"] });
    },
  });
}
