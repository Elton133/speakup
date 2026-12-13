"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { api, useSession } from "./forooms-api";
import type { Forum, Notification, Post, PostPage, Profile } from "./types";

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
  for (const [key, data] of client.getQueriesData<unknown>({ queryKey: keys.posts })) {
    const d = data as Partial<InfiniteData<PostPage>> | undefined;
    if (d?.pages) client.setQueryData(key, { ...d, pages: d.pages.map((p) => ({ ...p, posts: p.posts.filter((x) => x.id !== id) })) });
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
    mutationFn: (input: Record<string, unknown>) =>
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
