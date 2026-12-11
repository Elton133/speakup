/**
 * Reactions beyond the heart: "I'm with you", "This helped", "Needed this".
 *
 * Contract (one reaction per viewer per post; the heart/like is separate):
 *   POST   /posts/:id/reactions  { type: ReactionType }  → 204
 *          Sets the viewer's reaction, replacing any previous one.
 *   DELETE /posts/:id/reactions                          → 204
 *          Clears the viewer's reaction.
 *
 * The post payload carries `reactions` (per-type counts, missing = 0) and
 * `viewer.reaction` (the viewer's pick or null). Both are optional on the wire.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { qk } from "./keys";
import { patchPostInCaches } from "./posts";
import type { ApiPost, ReactionType } from "./types";

export const REACTION_TYPES: readonly ReactionType[] = ["with_you", "helped", "needed"];

export const REACTION_LABEL: Record<ReactionType, string> = {
  with_you: "I'm with you",
  helped: "This helped",
  needed: "Needed this",
};

/** Total reactions on a post, treating missing counts as 0. */
export function reactionTotal(post: ApiPost) {
  const r = post.reactions ?? {};
  return REACTION_TYPES.reduce((sum, t) => sum + Math.max(0, r[t] ?? 0), 0);
}

/** Moves the viewer's reaction from whatever it was to `next`, adjusting counts. */
function applyReaction(post: ApiPost, next: ReactionType | null): ApiPost {
  const prev = post.viewer?.reaction ?? null;
  if (prev === next) return post;
  const counts: Partial<Record<ReactionType, number>> = { ...(post.reactions ?? {}) };
  if (prev) counts[prev] = Math.max(0, (counts[prev] ?? 0) - 1);
  if (next) counts[next] = (counts[next] ?? 0) + 1;
  return {
    ...post,
    reactions: counts,
    viewer: post.viewer ? { ...post.viewer, reaction: next } : post.viewer,
  };
}

/**
 * Sets (`type`) or clears (`null`) the viewer's reaction, optimistically in
 * every cache; on failure the previous reaction is written back.
 */
export function useReact() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ post, type }: { post: ApiPost; type: ReactionType | null }) =>
      type
        ? api<void>(`/posts/${post.id}/reactions`, { method: "POST", data: { type } })
        : api<void>(`/posts/${post.id}/reactions`, { method: "DELETE" }),
    onMutate: async ({ post, type }) => {
      await client.cancelQueries({ queryKey: qk.posts });
      const was = post.viewer?.reaction ?? null;
      patchPostInCaches(client, post.id, (p) => applyReaction(p, type));
      return { postId: post.id, was };
    },
    onError: (_error, _variables, context) => {
      if (context) patchPostInCaches(client, context.postId, (p) => applyReaction(p, context.was));
    },
  });
}
