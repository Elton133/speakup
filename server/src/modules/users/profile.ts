import { FollowModel } from "../../models/follow.ts";
import { PostModel } from "../../models/post.ts";
import { BlockModel } from "../../models/block.ts";
import { UserModel, publicUser, type UserDoc, profileExtras } from "../../models/user.ts";
import { ForumMemberModel, ForumModel } from "../../models/forum.ts";
import { CircleMemberModel, CircleModel } from "../../models/circle.ts";
import { trusted } from "mongoose";
import { notFound } from "../../lib/errors.ts";

export type Profile = ReturnType<typeof publicUser> & {
  /** friends: people who follow each other with this person. */
  counts: { followers: number; following: number; posts: number; friends: number };
  /** Forums they're in, for their profile card. */
  forums: { id: string; name: string; avatarUrl: string | null; coverUrl: string | null; role: string }[];
  /** Circles they started that the viewer may see: public ones, or all of them on your own profile. */
  circles: { id: string; name: string; color: string; memberCount: number; visibility: string }[];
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

  // Friends: people they follow who follow them back.
  const followingIds = (await FollowModel.find({ followerId: id }).select("followeeId").limit(5000).lean()).map((f) => f.followeeId);
  const [friends, memberships] = await Promise.all([
    followingIds.length ? FollowModel.countDocuments({ followeeId: id, followerId: trusted({ $in: followingIds }) }) : 0,
    ForumMemberModel.find({ userId: id, bannedAt: null }).select("forumId role").limit(30).lean(),
  ]);
  const roleIn = new Map(memberships.map((m) => [String(m.forumId), m.role as string]));
  const isMe = viewerId === id;
  const ownedCircles = await CircleModel.find({
    ownerId: id,
    deletedAt: null,
    ...(isMe ? {} : { visibility: "public" }),
  })
    .select("name color memberCount visibility")
    .sort({ memberCount: -1 })
    .limit(12)
    .lean();
  // Your own profile also shows circles you're in.
  const joinedCircles = isMe
    ? await CircleModel.find({
        _id: trusted({ $in: (await CircleMemberModel.find({ userId: id, status: "active" }).select("circleId").limit(30).lean()).map((m) => m.circleId) }),
        ownerId: trusted({ $ne: user._id }),
        deletedAt: null,
      })
        .select("name color memberCount visibility")
        .limit(12)
        .lean()
    : [];
  const forums = memberships.length
    ? await ForumModel.find({ _id: trusted({ $in: memberships.map((m) => m.forumId) }), deletedAt: null, status: "live" })
        .select("name avatarUrl coverUrl memberCount")
        .sort({ memberCount: -1 })
        .limit(12)
        .lean()
    : [];

  return {
    ...publicUser(user),
    ...profileExtras(user),
    counts: { followers, following, posts: postCount, friends },
    // Forooms they created come first.
    forums: forums
      .map((f) => ({ id: String(f._id), name: f.name, avatarUrl: f.avatarUrl ?? null, coverUrl: f.coverUrl ?? null, role: roleIn.get(String(f._id)) ?? "member" }))
      .sort((a, b) => (a.role === "owner" ? -1 : 0) - (b.role === "owner" ? -1 : 0)),
    circles: [...ownedCircles, ...joinedCircles].map((c) => ({
      id: String(c._id),
      name: c.name,
      color: c.color,
      memberCount: c.memberCount,
      visibility: c.visibility ?? "private",
    })),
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
