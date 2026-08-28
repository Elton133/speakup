import type { CommunityComment } from "@/api/community";

/**
 * "John 3:16", "1 Corinthians 13:4", "Psalm 23" — matched by shape rather than
 * against the KJV dataset, so this stays cheap enough to run while rendering.
 */
const SCRIPTURE_REF = /\b([1-3]\s?)?[A-Z][a-z]{2,}\s+\d{1,3}(:\d{1,3})?\b/;

/** A long reply is not automatically a good one, but it is a deliberate one. */
const DEPTH_CHARS = 220;

export type ConsideredReason = "scripture" | "depth";

/**
 * Why a reply is worth surfacing. Deliberately NOT like-count: the brief is to
 * highlight considered responses, not popular ones, so the signals are what the
 * writer put in rather than what the crowd did afterwards.
 */
export function consideredReason(comment: CommunityComment): ConsideredReason | null {
  const body = comment.body.trim();
  if (SCRIPTURE_REF.test(body)) return "scripture";
  if (body.length >= DEPTH_CHARS) return "depth";
  return null;
}

export const CONSIDERED_LABEL: Record<ConsideredReason, string> = {
  scripture: "Carries Scripture",
  depth: "A considered reply",
};

export type ReplyNode = {
  comment: CommunityComment;
  replies: CommunityComment[];
};

/**
 * One level of nesting only. Deeper trees turn a conversation into an argument
 * map; a reply to a reply still reads under the thought it answers.
 */
export function buildThread(comments: CommunityComment[]): ReplyNode[] {
  const byId = new Map(comments.map((c) => [c.id, c]));
  const roots: ReplyNode[] = [];
  const nodes = new Map<string, ReplyNode>();

  for (const comment of comments) {
    // A reply whose parent was deleted is promoted rather than dropped.
    if (!comment.parentId || !byId.has(comment.parentId)) {
      const node: ReplyNode = { comment, replies: [] };
      nodes.set(comment.id, node);
      roots.push(node);
    }
  }
  for (const comment of comments) {
    if (!comment.parentId) continue;
    const parent = nodes.get(comment.parentId);
    if (parent) parent.replies.push(comment);
    else if (byId.has(comment.parentId)) {
      // Parent is itself a reply: attach to its root so nesting stays one deep.
      const grand = byId.get(comment.parentId);
      const root = grand?.parentId ? nodes.get(grand.parentId) : undefined;
      if (root) root.replies.push(comment);
    }
  }
  for (const node of nodes.values())
    node.replies.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return roots;
}

/**
 * The single reply worth lifting to the top, or null. Only kicks in once a
 * conversation is big enough that pinning one adds something — with two replies
 * it would just look arbitrary.
 */
export function pickHighlight(roots: ReplyNode[], minimumReplies = 4): ReplyNode | null {
  if (roots.length < minimumReplies) return null;
  const scored = roots
    .map((node) => ({ node, reason: consideredReason(node.comment) }))
    .filter((entry) => entry.reason !== null);
  if (!scored.length) return null;
  scored.sort((a, b) => {
    // Scripture outranks length; likes only break ties.
    const weight = (r: ConsideredReason | null) => (r === "scripture" ? 2 : 1);
    const byReason = weight(b.reason) - weight(a.reason);
    if (byReason) return byReason;
    return b.node.comment.likes - a.node.comment.likes;
  });
  return scored[0].node;
}
