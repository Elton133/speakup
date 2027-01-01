import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { qk } from "./keys";
import type { ApiPost, CreatePostInput, PostPage } from "./types";

const PAGE_SIZE = 20;

/* ------------------------------------------------------- cache patching ---- */

/**
 * Applies `update` to one post everywhere it is cached.
 *
 * A post is not owned by a single query: the same row appears in the home feed,
 * in explore, in a thread, in saved and on its own detail screen, each under a
 * different key and each paginated separately. Liking it in one place has to
 * move it in all of them, or scrolling back reveals a stale heart.
 *
 * Rather than tracking which caches hold which post, this walks every query
 * under the `"posts"` root and rewrites the three shapes those queries use.
 * That is why {@link qk} keeps all post-bearing keys under that prefix.
 */
export function patchPostInCaches(
  client: QueryClient,
  postId: string,
  update: (post: ApiPost) => ApiPost,
) {
  const one = (post: ApiPost) => (post.id === postId ? update(post) : post);

  client.setQueriesData({ queryKey: qk.posts }, (data: unknown) => {
    if (!data || typeof data !== "object") return data;

    // Infinite list: { pages: [{ posts, nextCursor }], pageParams }
    if ("pages" in data) {
      const infinite = data as { pages: PostPage[]; pageParams: unknown[] };
      return {
        ...infinite,
        pages: infinite.pages.map((page) => ({ ...page, posts: page.posts.map(one) })),
      };
    }
    // Flat list: { posts }
    if ("posts" in data) {
      const flat = data as { posts: ApiPost[] };
      return { ...flat, posts: flat.posts.map(one) };
    }
    // Detail: { post }
    if ("post" in data) {
      const detail = data as { post: ApiPost };
      return { ...detail, post: one(detail.post) };
    }
    return data;
  });
}

/** Drops a post from every cached list, for delete. */
function removePostFromCaches(client: QueryClient, postId: string) {
  client.setQueriesData({ queryKey: qk.posts }, (data: unknown) => {
    if (!data || typeof data !== "object") return data;
    const keep = (post: ApiPost) => post.id !== postId;
    if ("pages" in data) {
      const infinite = data as { pages: PostPage[]; pageParams: unknown[] };
      return {
        ...infinite,
        pages: infinite.pages.map((page) => ({ ...page, posts: page.posts.filter(keep) })),
      };
    }
    if ("posts" in data) {
      const flat = data as { posts: ApiPost[] };
      return { ...flat, posts: flat.posts.filter(keep) };
    }
    return data;
  });
  client.removeQueries({ queryKey: qk.post(postId) });
}

/* --------------------------------------------------------------- reads ---- */

function infinitePosts(key: readonly unknown[], path: string, enabled = true) {
  return {
    queryKey: key,
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<PostPage>(path, { params: { limit: PAGE_SIZE, cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: PostPage) => last.nextCursor ?? undefined,
    enabled,
  };
}

/** Posts from the people you follow, plus your own. Requires a session. */
export function useFeed(enabled = true) {
  return useInfiniteQuery(infinitePosts(qk.feed(), "/posts/feed", enabled));
}

/** Everything public, newest first. Works signed out. */
export function useExplore(enabled = true) {
  return useInfiniteQuery(infinitePosts(qk.explore(), "/posts/explore", enabled));
}

export function usePost(id: string | undefined) {
  return useQuery({
    queryKey: qk.post(id ?? ""),
    queryFn: () => api<{ post: ApiPost }>(`/posts/${id}`),
    enabled: Boolean(id),
    select: (data) => data.post,
  });
}

/** A post's replies, oldest first — the order a conversation reads in. */
export function useReplies(id: string | undefined) {
  return useInfiniteQuery(infinitePosts(qk.replies(id ?? ""), `/posts/${id}/replies`, Boolean(id)));
}

/**
 * One author's public posts. Excludes their anonymous posts by design — the
 * server does that, and it is the whole point of the profile tab.
 */
export function useAuthorPosts(handle: string | undefined) {
  return useInfiniteQuery(
    infinitePosts(qk.byAuthor(handle ?? ""), `/posts/author/${handle}`, Boolean(handle)),
  );
}

/** Explore, narrowed to one topic. Same endpoint, filtered server-side. */
export function useTopicPosts(topic: string | undefined) {
  return useInfiniteQuery({
    queryKey: qk.topic(topic ?? ""),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<PostPage>("/posts/explore", {
        params: { limit: PAGE_SIZE, cursor: pageParam, topic },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: PostPage) => last.nextCursor ?? undefined,
    enabled: Boolean(topic),
  });
}

/**
 * Your saves, newest saved first, a page at a time. `data` is the flat list
 * of what has loaded so far; call `fetchNextPage` (while `hasNextPage`) for more.
 */
export function useSavedPosts(enabled = true) {
  return useInfiniteQuery({
    queryKey: qk.saved(),
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      api<PostPage>("/posts/saved/mine", { params: { limit: 30, cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: PostPage) => last.nextCursor ?? undefined,
    enabled,
    select: (data) => data.pages.flatMap((page) => page.posts),
  });
}

/* ------------------------------------------------------------- writes ---- */

export function useCreatePost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePostInput) =>
      api<{ post: ApiPost }>("/posts", { method: "POST", data: input }),
    onSuccess: ({ post }) => {
      // A new top-level post belongs at the head of the feeds; a reply changes
      // its parent's count and its thread. Refetching is correct here because
      // the server assigns the id and timestamp, and there is no scroll
      // position to preserve at the top of a list.
      if (post.parentId) {
        client.invalidateQueries({ queryKey: qk.replies(post.parentId) });
        patchPostInCaches(client, post.parentId, (p) => ({
          ...p,
          counts: { ...p.counts, replies: p.counts.replies + 1 },
        }));
      } else {
        client.invalidateQueries({ queryKey: qk.feed() });
        client.invalidateQueries({ queryKey: qk.explore() });
      }
      client.invalidateQueries({ queryKey: qk.users });
    },
  });
}

export function useDeletePost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (post: ApiPost) => api<void>(`/posts/${post.id}`, { method: "DELETE" }),
    onSuccess: (_result, post) => {
      removePostFromCaches(client, post.id);
      if (post.parentId) {
        patchPostInCaches(client, post.parentId, (p) => ({
          ...p,
          counts: { ...p.counts, replies: Math.max(0, p.counts.replies - 1) },
        }));
      }
      client.invalidateQueries({ queryKey: qk.users });
    },
  });
}

/**
 * The author edits their post: new text (checked again on the server, marked
 * edited) and/or comments off or on. The server's copy replaces the cached one.
 */
export function useEditPost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, ...patch }: { postId: string; body?: string; commentsOff?: boolean }) =>
      api<{ post: ApiPost }>(`/posts/${postId}`, { method: "PATCH", data: patch }),
    onSuccess: ({ post }) => patchPostInCaches(client, post.id, (p) => ({ ...p, ...post, reason: p.reason, rank: p.rank })),
  });
}

/**
 * Like and save share one implementation: both are a toggle that has to feel
 * instant, so both write the new state into every cache before the request
 * leaves. On failure they write the captured previous values back rather than
 * restoring whole cache snapshots — the post is the only thing that moved, and
 * a snapshot would also undo anything else that landed in between.
 */
function useToggle(
  path: "like" | "save",
  apply: (post: ApiPost, on: boolean) => ApiPost,
  read: (post: ApiPost) => boolean,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ post, on }: { post: ApiPost; on: boolean }) =>
      api<void>(`/posts/${post.id}/${path}`, { method: on ? "POST" : "DELETE" }),
    onMutate: async ({ post, on }) => {
      await client.cancelQueries({ queryKey: qk.posts });
      const was = read(post);
      patchPostInCaches(client, post.id, (p) => apply(p, on));
      return { postId: post.id, was };
    },
    onError: (_error, _variables, context) => {
      if (context) patchPostInCaches(client, context.postId, (p) => apply(p, context.was));
    },
    onSuccess: () => {
      // The saved list is a membership query, not a field on the post, so it
      // cannot be patched in place — it has to be refetched.
      if (path === "save") client.invalidateQueries({ queryKey: qk.saved() });
    },
  });
}

export function useToggleLike() {
  return useToggle(
    "like",
    (post, on) =>
      post.viewer?.liked === on
        ? post
        : {
            ...post,
            counts: { ...post.counts, likes: Math.max(0, post.counts.likes + (on ? 1 : -1)) },
            viewer: post.viewer ? { ...post.viewer, liked: on } : null,
          },
    (post) => Boolean(post.viewer?.liked),
  );
}

export function useToggleSave() {
  return useToggle(
    "save",
    (post, on) => ({ ...post, viewer: post.viewer ? { ...post.viewer, saved: on } : null }),
    (post) => Boolean(post.viewer?.saved),
  );
}

export function useVote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, optionId }: { postId: string; optionId: string }) =>
      api<{ post: ApiPost }>(`/posts/${postId}/vote`, { method: "POST", data: { optionId } }),
    onMutate: async ({ postId, optionId }) => {
      await client.cancelQueries({ queryKey: qk.posts });
      // Optimistic so the bar fills on tap. The server's response replaces this
      // with the authoritative tallies a moment later.
      patchPostInCaches(client, postId, (post) =>
        !post.poll || post.viewer?.votedOptionId
          ? post
          : {
              ...post,
              poll: {
                ...post.poll,
                options: post.poll.options.map((o) =>
                  o.id === optionId ? { ...o, votes: o.votes + 1 } : o,
                ),
              },
              viewer: post.viewer ? { ...post.viewer, votedOptionId: optionId } : null,
            },
      );
    },
    onSuccess: ({ post }) => patchPostInCaches(client, post.id, () => post),
    onError: (_error, { postId }) => {
      client.invalidateQueries({ queryKey: qk.post(postId) });
      client.invalidateQueries({ queryKey: qk.feed() });
      client.invalidateQueries({ queryKey: qk.explore() });
    },
  });
}

/** Flattens an infinite query's pages for a FlatList. */
export function flattenPages(data: { pages: PostPage[] } | undefined): ApiPost[] {
  return data?.pages.flatMap((page) => page.posts) ?? [];
}
