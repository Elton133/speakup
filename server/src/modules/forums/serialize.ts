import { mediaPreview, reactionSummary } from "../../lib/message-media.ts";
import { Types, trusted } from "mongoose";
import {
  FORUM_CATEGORIES,
  ForumChannelModel,
  ForumMemberModel,
  type ForumDoc,
  type ForumRole,
} from "../../models/forum.ts";
import { UserModel, publicUser } from "../../models/user.ts";
import { presenceCount, typingIn } from "../../lib/realtime.ts";

/**
 * Forums in the app's wire shape (mobile/src/api/forums.ts). The whole page
 * is resolved in four queries regardless of how many forums it holds.
 */
export async function serializeForums(forums: ForumDoc[], viewerId?: string) {
  if (forums.length === 0) return [];
  const ids = forums.map((f) => f._id);

  const [channels, staff, mine] = await Promise.all([
    ForumChannelModel.find({ forumId: trusted({ $in: ids }) }).sort({ position: 1, _id: 1 }).lean(),
    ForumMemberModel.find({ forumId: trusted({ $in: ids }), role: trusted({ $in: ["owner", "moderator"] }) }).lean(),
    viewerId
      ? ForumMemberModel.find({ forumId: trusted({ $in: ids }), userId: viewerId, bannedAt: null }).lean()
      : Promise.resolve([]),
  ]);
  const staffUsers = await UserModel.find({ _id: trusted({ $in: staff.map((m) => m.userId) }), deletedAt: null });
  const userById = new Map(staffUsers.map((u) => [String(u._id), publicUser(u)]));
  const roleOf = new Map(mine.map((m) => [String(m.forumId), m.role as ForumRole]));
  const mutedIn = new Set(mine.filter((m) => m.muted).map((m) => String(m.forumId)));

  return Promise.all(
    forums.map(async (f) => {
      const id = String(f._id);
      const color = FORUM_CATEGORIES.find((c) => c.id === f.categoryId)?.color ?? "#EC5800";
      const forumChannels = await Promise.all(
        channels
          .filter((c) => String(c.forumId) === id)
          .map(async (c) => {
            const room = `channel:${id}:${c._id}`;
            return {
              id: String(c._id),
              forumId: id,
              name: c.name,
              topic: c.topic,
              hostId: c.hostId ? String(c.hostId) : null,
              access: c.access ?? "everyone",
              pinned: c.pinned ?? null,
              lastMessageAt: c.lastMessageAt ? c.lastMessageAt.toISOString() : null,
              messageCount: c.messageCount,
              activeNow: await presenceCount(room),
              typing: await typingIn(room, viewerId),
            };
          }),
      );
      const busiest = [...forumChannels].sort((a, b) => b.activeNow - a.activeNow)[0];
      const moderators = staff
        .filter((m) => String(m.forumId) === id)
        .sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : 0))
        .map((m) => {
          const u = userById.get(String(m.userId));
          return u ? { ...u, role: m.role as "owner" | "moderator" } : null;
        })
        .filter(Boolean);

      return {
        id,
        categoryId: f.categoryId,
        name: f.name,
        description: f.description,
        color,
        avatarUrl: f.avatarUrl ?? null,
        coverUrl: f.coverUrl ?? null,
        // pending until the team approves it; declined with a note.
        status: f.status,
        reviewNote: f.status === "declined" ? f.reviewNote : "",
        memberCount: f.memberCount,
        moderators,
        channels: forumChannels,
        createdAt: f.createdAt.toISOString(),
        viewerRole: roleOf.get(id) ?? null,
        viewerMuted: mutedIn.has(id),
        settings: {
          roomSize: f.settings?.roomSize ?? 50,
          goLive: f.settings?.goLive ?? "members",
          openRooms: f.settings?.openRooms ?? "moderators",
        },
        activeNow: Math.max(
          await presenceCount(`forum:${id}`),
          forumChannels.reduce((n, c) => n + c.activeNow, 0),
        ),
        liveChannelId: busiest && busiest.activeNow > 0 ? busiest.id : null,
      };
    }),
  );
}

export async function serializeForum(forum: ForumDoc, viewerId?: string) {
  const [one] = await serializeForums([forum], viewerId);
  return one!;
}

/** Messages in the app's shape, with authors and reply previews resolved per page. */
export async function serializeMessages(
  messages: {
    _id: Types.ObjectId;
    channelId: Types.ObjectId;
    authorId: Types.ObjectId;
    body: string;
    media?: { kind: string } | null;
    reactions?: { userId: Types.ObjectId; emoji: string }[] | null;
    createdAt: Date;
    replyToId?: Types.ObjectId | null;
  }[],
  replyTargets: { _id: Types.ObjectId; authorId: Types.ObjectId; body: string; media?: { kind: string } | null }[],
  viewerId?: string,
) {
  const authorIds = [...new Set([...messages, ...replyTargets].map((m) => String(m.authorId)))];
  const users = await UserModel.find({ _id: trusted({ $in: authorIds.map((id) => new Types.ObjectId(id)) }) });
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const targets = new Map(replyTargets.map((t) => [String(t._id), t]));
  return messages
    .map((m) => {
      const author = byId.get(String(m.authorId));
      if (!author) return null;
      const target = m.replyToId ? targets.get(String(m.replyToId)) : undefined;
      return {
        id: String(m._id),
        channelId: String(m.channelId),
        author: publicUser(author),
        body: m.body,
        media: m.media ?? null,
        reactions: reactionSummary(m.reactions, viewerId ?? ""),
        createdAt: m.createdAt.toISOString(),
        replyTo: target
          ? {
              id: String(target._id),
              authorName: byId.get(String(target.authorId))?.displayName ?? "Someone",
              body: mediaPreview(target.body, target.media).slice(0, 140),
            }
          : null,
      };
    })
    .filter(Boolean);
}
