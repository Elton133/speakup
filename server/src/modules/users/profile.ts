import { FollowModel } from "../../models/follow.ts";
import { PostModel } from "../../models/post.ts";
import { BlockModel } from "../../models/block.ts";
import { UserModel, publicUser, type UserDoc } from "../../models/user.ts";
import { notFound } from "../../lib/errors.ts";

export type Profile = ReturnType<typeof publicUser> & {
  counts: { followers: number; following: number; posts: number };
  /** How the signed-in viewer relates to this profile. Null when signed out. */
  viewer: {
    isMe: boolean;
    isFollowing: boolean;
    followsYou: boolean;
    isBlocked: boolean;
  } | null;
};

/**
 * Counts are computed per request for now. They are cheap at this size because
 * `follows` is indexed on both directions, but they are the first thing to
 * denormalise onto the user document when profiles get hot — a count query per
 * profile view does not survive a popular account.
 */
export async function buildProfile(user: UserDoc, viewerId?: string): Promise<Profile> {
  const id = user.id as string;

  const [followers, following, postCount, isFollowing, followsYou, isBlocked] = await Promise.all([
    FollowModel.countDocuments({ followeeId: id }),
    FollowModel.countDocuments({ followerId: id }),
    // Top-level, non-anonymous posts only. Replies are excluded because the
    // profile tab does not list them. Anonymous posts are excluded because
    // counting them here would leak their existence: a viewer who sees "5
    // posts" above a list of 3 learns that 2 anonymous ones exist.
    PostModel.countDocuments({
      authorId: id,
      parentId: null,
      deletedAt: null,
      isAnonymous: false,
    }),
    viewerId ? FollowModel.exists({ followerId: viewerId, followeeId: id }) : null,
    viewerId ? FollowModel.exists({ followerId: id, followeeId: viewerId }) : null,
    viewerId
      ? BlockModel.exists({
          $or: [
            { blockerId: viewerId, blockedId: id },
            { blockerId: id, blockedId: viewerId },
          ],
        })
      : null,
  ]);

  return {
    ...publicUser(user),
    counts: { followers, following, posts: postCount },
    viewer: viewerId
      ? {
          isMe: viewerId === id,
          isFollowing: Boolean(isFollowing),
          followsYou: Boolean(followsYou),
          isBlocked: Boolean(isBlocked),
        }
      : null,
  };
}

/** Looks a profile up by handle, hiding deleted accounts. */
export async function findByHandle(handle: string) {
  const user = await UserModel.findOne({ handle: handle.toLowerCase(), deletedAt: null });
  if (!user) throw notFound("That profile does not exist.");
  return user;
}
