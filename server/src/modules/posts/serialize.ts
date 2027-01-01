import { Types, trusted } from "mongoose";
import { LikeModel, SaveModel, PollVoteModel } from "../../models/like.ts";
import { ReactionModel, type ReactionType } from "../../models/reaction.ts";
import { UserModel, publicUser, type UserDoc } from "../../models/user.ts";
import type { PostDoc } from "../../models/post.ts";

type Author = ReturnType<typeof publicUser>;

export type SerializedPost = {
  id: string;
  /** Null when the post is anonymous. The identity is never sent. */
  author: Author | null;
  isAnonymous: boolean;
  kind: string;
  body: string;
  topic: string | null;
  scripture: string | null;
  media: unknown[];
  format: string | null;
  card: string | null;
  premiereAt: string | null;
  poll: { options: { id: string; text: string; votes: number }[]; endsAt: string | null } | null;
  parentId: string | null;
  rootId: string | null;
  replyAudience: string;
  /** No new replies while true; the app shows "comments are off". */
  commentsOff: boolean;
  /** Set once the author has edited the text. */
  editedAt: string | null;
  counts: { likes: number; replies: number; reposts: number };
  reactions: Partial<Record<ReactionType, number>>;
  createdAt: string;
  /** How the signed-in viewer relates to this post. Null when signed out. */
  viewer: {
    liked: boolean;
    saved: boolean;
    isAuthor: boolean;
    votedOptionId: string | null;
    reaction: ReactionType | null;
  } | null;
};

/**
 * Turns posts into wire shape.
 *
 * This is the ONLY place a post's author reaches a response, which is what
 * makes the anonymity promise enforceable: `authorId` is always on the document
 * (moderation needs it) and is dropped exactly here. A route that hand-rolls
 * its own post JSON bypasses that and deanonymises the author, so routes must
 * always come through this function.
 *
 * Viewer state is resolved for the whole page in three queries rather than
 * three per post.
 */
export async function serializePosts(
  posts: PostDoc[],
  viewerId?: string,
): Promise<SerializedPost[]> {
  if (posts.length === 0) return [];

  const postIds = posts.map((p) => p._id);

  // Only non-anonymous posts need their author fetched. Anonymous ones are not
  // even looked up, so an author cannot leak through a mistake downstream.
  const authorIds = [...new Set(posts.filter((p) => !p.isAnonymous).map((p) => String(p.authorId)))];

  const [authors, likes, saves, votes, reactions] = await Promise.all([
    authorIds.length
      ? UserModel.find({ _id: trusted({ $in: authorIds.map((id) => new Types.ObjectId(id)) }) })
      : Promise.resolve([] as UserDoc[]),
    viewerId
      ? LikeModel.find({ userId: viewerId, postId: trusted({ $in: postIds }) }).lean()
      : Promise.resolve([]),
    viewerId
      ? SaveModel.find({ userId: viewerId, postId: trusted({ $in: postIds }) }).lean()
      : Promise.resolve([]),
    viewerId
      ? PollVoteModel.find({ userId: viewerId, postId: trusted({ $in: postIds }) }).lean()
      : Promise.resolve([]),
    viewerId
      ? ReactionModel.find({ userId: viewerId, postId: trusted({ $in: postIds }) }).lean()
      : Promise.resolve([]),
  ]);

  const authorById = new Map(authors.map((u) => [String(u._id), publicUser(u)]));
  const liked = new Set(likes.map((l) => String(l.postId)));
  const saved = new Set(saves.map((s) => String(s.postId)));
  const votedBy = new Map(votes.map((v) => [String(v.postId), String(v.optionId)]));
  const reactedWith = new Map(reactions.map((r) => [String(r.postId), r.type as ReactionType]));

  return posts.map((p) => {
    const id = String(p._id);
    return {
      id,
      author: p.isAnonymous ? null : (authorById.get(String(p.authorId)) ?? null),
      isAnonymous: p.isAnonymous,
      kind: p.kind,
      body: p.body,
      topic: p.topic ?? null,
      scripture: p.scripture ?? null,
      media: p.media,
      format: p.format ?? null,
      card: p.card ?? null,
      premiereAt: p.premiereAt ? p.premiereAt.toISOString() : null,
      poll: p.poll
        ? {
            options: p.poll.options.map((o) => ({
              id: String(o._id),
              text: o.text,
              votes: o.votes,
            })),
            endsAt: p.poll.endsAt ? p.poll.endsAt.toISOString() : null,
          }
        : null,
      parentId: p.parentId ? String(p.parentId) : null,
      rootId: p.rootId ? String(p.rootId) : null,
      replyAudience: p.replyAudience,
      commentsOff: Boolean(p.commentsOff),
      editedAt: p.editedAt ? p.editedAt.toISOString() : null,
      counts: { likes: p.likeCount, replies: p.replyCount, reposts: p.repostCount },
      reactions: {
        with_you: p.reactionCounts?.with_you ?? 0,
        helped: p.reactionCounts?.helped ?? 0,
        needed: p.reactionCounts?.needed ?? 0,
      },
      createdAt: p.createdAt.toISOString(),
      viewer: viewerId
        ? {
            liked: liked.has(id),
            saved: saved.has(id),
            // True for the author even when anonymous — they still need their
            // own delete affordance on a post nobody else can attribute.
            isAuthor: String(p.authorId) === viewerId,
            votedOptionId: votedBy.get(id) ?? null,
            reaction: reactedWith.get(id) ?? null,
          }
        : null,
    };
  });
}

export async function serializePost(post: PostDoc, viewerId?: string) {
  const [one] = await serializePosts([post], viewerId);
  return one!;
}
