"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "./forooms-api";
import type { Post } from "./types";

/**
 * Your saved posts, a page at a time. GET /posts/saved/mine answers
 * `{ posts, nextCursor }` (pass `?cursor=`); an older server sends just
 * `{ posts }`, which reads as a single page. The key starts with "posts" so
 * a like or unsave patches these tiles too (see patchPost in queries.ts).
 */
type SavedPage = { posts: Post[]; nextCursor?: string | null };

export function useSavedPages(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["posts", "saved", "pages"],
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: "30" });
      if (pageParam) qs.set("cursor", pageParam);
      return api<SavedPage>(`/posts/saved/mine?${qs}`);
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
