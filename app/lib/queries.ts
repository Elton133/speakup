"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { api, useSession } from "./forooms-api";
import type { CreatePostInput, Forum, Notification, Post, PostPage, Profile, ReactionType } from "./types";

/**
 * The web app's data hooks. Every list of posts lives under a key starting
 * with "posts", so a like or save can be patched everywhere at once.
 */
export const keys = {
  posts: ["posts"] as const,
  feed: (kind: string) => ["posts", "feed", kind] as const,
  explore: (topic: string | null) => ["posts", "explore", topic ?? "all"] as const,
  author: (handle: string) => ["posts", "author", handle.toLowerCase()] as const,
  saved: ["posts", "saved"] as const,
  post: (id: string) => ["posts", "one", id] as const,
  replies: (id: string) => ["posts", "replies", id] as const,
  profile: (handle: string) => ["profile", handle.toLowerCase()] as const,
  notifications: ["notifications"] as const,
  forums: (category: string | null) => ["forums", category ?? "all"] as const,
  forum: (id: string) => ["forum", id] as const,
  search: (q: string) => ["search", q] as const,
};

function infinite(key: readonly unknown[], path: string, params: Record<string, string | undefined> = {}, enabled = true) {
  return {
    queryKey: key,
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }: { pageParam?: string }) => {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries({ ...params, cursor: pageParam })) if (v) qs.set(k, v);
      return api<PostPage>(`${path}${qs.size ? `?${qs}` : ""}`);
    },
    getNextPageParam: (last: PostPage) => last.nextCursor ?? undefined,
  };
}

/**
 * Anything the server answers differently for a signed-in person (likes,
 * saves, a personal feed, forum membership) waits until the session has been
 * restored and is cached per viewer. Without this, a page opened by link
 * loads as a signed-out visitor and keeps showing that.
 */
function useViewer() {
  const s = useSession();
  return { ready: s.status !== "loading", who: s.user?.id ?? "anon" };
}

export const useForYou = () => {
  const v = useViewer();
  return useInfiniteQuery({ ...infinite([...keys.feed("foryou"), v.who], "/feed", { limit: "10" }, v.ready), staleTime: Infinity });
};
export const useFollowingFeed = (enabled: boolean) => useInfiniteQuery(infinite(keys.feed("following"), "/feed/following", { limit: "10" }, enabled));
export const useExplore = (topic: string | null) => {
  const v = useViewer();
  return useInfiniteQuery(infinite([...keys.explore(topic), v.who], "/posts/explore", { topic: topic ?? undefined, limit: "24" }, v.ready));
};
export const useAuthorPosts = (handle: string) => {
  const v = useViewer();
  return useInfiniteQuery(infinite([...keys.author(handle), v.who], `/posts/author/${encodeURIComponent(handle)}`, { limit: "24" }, v.ready));
};
export const useReplies = (id: string) => {
  const v = useViewer();
  return useInfiniteQuery(infinite([...keys.replies(id), v.who], `/posts/${id}/replies`, { limit: "30" }, v.ready));
};

export function useSaved(enabled: boolean) {
  return useQuery({ queryKey: keys.saved, enabled, queryFn: () => api<{ posts: Post[] }>("/posts/saved/mine"), select: (d) => d.posts });
}

export function usePost(id: string) {
  const v = useViewer();
  return useQuery({ queryKey: [...keys.post(id), v.who], enabled: v.ready, queryFn: () => api<{ post: Post }>(`/posts/${id}`), select: (d) => d.post });
}

/**
 * A profile depends on who is looking (isMe, isFollowing), so it waits for the
 * session to be restored and is cached per viewer. Otherwise opening your own
 * profile by URL shows it as a stranger would see it.
 */
export function useProfile(handle: string) {
  const v = useViewer();
  return useQuery({
    queryKey: [...keys.profile(handle), v.who],
    enabled: v.ready,
    queryFn: () => api<{ profile: Profile }>(`/users/${encodeURIComponent(handle)}`),
    select: (d) => d.profile,
  });
}

/** Applies a change to one post in every cached list and detail. */
export function patchPost(client: QueryClient, id: string, change: (p: Post) => Post) {
  for (const [key, data] of client.getQueriesData<unknown>({ queryKey: keys.posts })) {
    if (!data) continue;
    const d = data as Partial<InfiniteData<PostPage>> & { post?: Post; posts?: Post[] };
    if (d.pages) {
      client.setQueryData(key, { ...d, pages: d.pages.map((p) => ({ ...p, posts: p.posts.map((x) => (x.id === id ? change(x) : x)) })) });
    } else if (d.post?.id === id) {
      client.setQueryData(key, { ...d, post: change(d.post) });
    } else if (Array.isArray(d.posts)) {
      client.setQueryData(key, { ...d, posts: d.posts.map((x) => (x.id === id ? change(x) : x)) });
    }
  }
}

/** Removes a post from every cached list ("not interested", delete, block). */
export function dropPost(client: QueryClient, id: string) {
  dropPosts(client, (x) => x.id === id);
}

/** Removes every cached post that matches, from lists and saved alike. */
export function dropPosts(client: QueryClient, match: (p: Post) => boolean) {
  for (const [key, data] of client.getQueriesData<unknown>({ queryKey: keys.posts })) {
    const d = data as Partial<InfiniteData<PostPage>> & { posts?: Post[] } | undefined;
    if (d?.pages) client.setQueryData(key, { ...d, pages: d.pages.map((p) => ({ ...p, posts: p.posts.filter((x) => !match(x)) })) });
    else if (Array.isArray(d?.posts)) client.setQueryData(key, { ...d, posts: d.posts.filter((x) => !match(x)) });
  }
}

export function useToggle(kind: "like" | "save") {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ post, on }: { post: Post; on: boolean }) => api<void>(`/posts/${post.id}/${kind}`, { method: on ? "POST" : "DELETE" }),
    onMutate: ({ post, on }) =>
      patchPost(client, post.id, (p) => ({
        ...p,
        counts: kind === "like" ? { ...p.counts, likes: Math.max(0, p.counts.likes + (on ? 1 : -1)) } : p.counts,
        viewer: p.viewer ? { ...p.viewer, [kind === "like" ? "liked" : "saved"]: on } : p.viewer,
      })),
    onError: (_e, { post }) => patchPost(client, post.id, () => post),
  });
}

export function useFeedback() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ post, signal }: { post: Post; signal: "more" | "less" }) => api<void>(`/posts/${post.id}/feedback`, { method: "POST", json: { signal } }),
    onMutate: ({ post, signal }) => {
      if (signal === "less") dropPost(client, post.id);
    },
  });
}

export function useCreatePost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePostInput) =>
      api<{ post: Post; moderation: { status: "live" | "held"; crisis: boolean } }>("/posts", { method: "POST", json: input }),
    onSuccess: (r) => {
      if (r.post.parentId) {
        client.invalidateQueries({ queryKey: keys.replies(r.post.parentId) });
        patchPost(client, r.post.parentId, (p) => ({ ...p, counts: { ...p.counts, replies: p.counts.replies + 1 } }));
      } else client.invalidateQueries({ queryKey: keys.posts });
    },
  });
}

export function useFollow(handle: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, on }: { userId: string; on: boolean }) => api<void>(`/users/${userId}/follow`, { method: on ? "POST" : "DELETE" }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.profile(handle) }),
  });
}

export function useNotifications(enabled: boolean) {
  return useQuery({
    queryKey: keys.notifications,
    enabled,
    queryFn: () => api<{ notifications: Notification[]; unread: number }>("/notifications"),
    refetchInterval: 60_000,
  });
}

export function useForums(category: string | null) {
  const v = useViewer();
  return useQuery({
    queryKey: [...keys.forums(category), v.who],
    enabled: v.ready,
    queryFn: () => api<{ forums: Forum[] }>(`/forums${category ? `?category=${category}` : ""}`),
    select: (d) => d.forums,
  });
}

export function useForum(id: string) {
  const v = useViewer();
  return useQuery({ queryKey: [...keys.forum(id), v.who], enabled: v.ready, queryFn: () => api<{ forum: Forum }>(`/forums/${id}`), select: (d) => d.forum, refetchInterval: 30_000 });
}

/* ----------------------------------------------------------- reactions ---- */

/** The reactions beside the heart, in the app's order (mobile/src/api/reactions.ts). */
export const REACTION_TYPES: readonly ReactionType[] = ["with_you", "helped", "needed"];
export const REACTION_LABEL: Record<ReactionType, string> = {
  with_you: "I'm with you",
  helped: "This helped",
  needed: "Needed this",
};

/** Total reactions on a post, missing counts as 0. */
export function reactionTotal(post: Post) {
  const r = post.reactions ?? {};
  return REACTION_TYPES.reduce((sum, t) => sum + Math.max(0, r[t] ?? 0), 0);
}

/** Moves the viewer's reaction from whatever it was to `next`, counts included. */
function applyReaction(post: Post, next: ReactionType | null): Post {
  const prev = post.viewer?.reaction ?? null;
  if (prev === next) return post;
  const counts: Partial<Record<ReactionType, number>> = { ...(post.reactions ?? {}) };
  if (prev) counts[prev] = Math.max(0, (counts[prev] ?? 0) - 1);
  if (next) counts[next] = (counts[next] ?? 0) + 1;
  return { ...post, reactions: counts, viewer: post.viewer ? { ...post.viewer, reaction: next } : post.viewer };
}

/**
 * Sets (`type`) or clears (`null`) the viewer's one reaction, optimistically
 * everywhere; a failure puts the old one back.
 *   POST /posts/:id/reactions { type } · DELETE /posts/:id/reactions
 */
export function useReact() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ post, type }: { post: Post; type: ReactionType | null }) =>
      type
        ? api<void>(`/posts/${post.id}/reactions`, { method: "POST", json: { type } })
        : api<void>(`/posts/${post.id}/reactions`, { method: "DELETE" }),
    onMutate: ({ post, type }) => {
      const was = post.viewer?.reaction ?? null;
      patchPost(client, post.id, (p) => applyReaction(p, type));
      return { was };
    },
    onError: (_e, { post }, ctx) => ctx && patchPost(client, post.id, (p) => applyReaction(p, ctx.was)),
  });
}

/* --------------------------------------------------------------- polls ---- */

/** Votes once: the count and "your vote" move at once, the server's answer replaces them. */
export function useVote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ post, optionId }: { post: Post; optionId: string }) =>
      api<{ post: Post }>(`/posts/${post.id}/vote`, { method: "POST", json: { optionId } }),
    onMutate: ({ post, optionId }) =>
      patchPost(client, post.id, (p) =>
        !p.poll || p.viewer?.votedOptionId
          ? p
          : {
              ...p,
              poll: { ...p.poll, options: p.poll.options.map((o) => (o.id === optionId ? { ...o, votes: o.votes + 1 } : o)) },
              viewer: p.viewer ? { ...p.viewer, votedOptionId: optionId } : p.viewer,
            },
      ),
    onSuccess: (r) => patchPost(client, r.post.id, () => r.post),
    onError: (_e, { post }) => patchPost(client, post.id, () => post),
  });
}

/* --------------------------------------------------- delete and block ---- */

/** Deletes your own post and takes it out of every list at once. */
export function useDeletePost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (post: Post) => api<void>(`/posts/${post.id}`, { method: "DELETE" }),
    onSuccess: (_r, post) => {
      dropPost(client, post.id);
      client.removeQueries({ queryKey: keys.post(post.id) });
      if (post.parentId) {
        patchPost(client, post.parentId, (p) => ({ ...p, counts: { ...p.counts, replies: Math.max(0, p.counts.replies - 1) } }));
      }
    },
  });
}

/**
 * The author edits their post: new text (checked again on the server, marked
 * edited) and/or comments off or on. PATCH /posts/:id { body?, commentsOff? }.
 * The server's copy replaces the cached one everywhere.
 */
export function useEditPost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ post, ...patch }: { post: Post; body?: string; commentsOff?: boolean }) =>
      api<{ post: Post }>(`/posts/${post.id}`, { method: "PATCH", json: patch }),
    onSuccess: ({ post }) => patchPost(client, post.id, (p) => ({ ...p, ...post, reason: p.reason, rank: p.rank })),
  });
}

/** Blocks someone: their posts leave every list on this screen straight away. */
export function useBlock() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api<void>(`/users/${userId}/block`, { method: "POST" }),
    onSuccess: (_r, userId) => {
      dropPosts(client, (p) => p.author?.id === userId);
      client.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}
