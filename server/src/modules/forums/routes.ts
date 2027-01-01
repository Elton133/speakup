import { randomBytes } from "node:crypto";
import { Router, type Request } from "express";
import { Types, trusted } from "mongoose";
import rateLimit from "../../lib/rate-limit.ts";
import { z } from "zod";
import { env } from "../../config/env.ts";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { badRequest, forbidden, notFound } from "../../lib/errors.ts";
import { screen, screenAfterPublish } from "../../lib/safety.ts";
import { notify } from "../../lib/notify.ts";
import { emitTo, markActive } from "../../lib/realtime.ts";
import { presence } from "../../lib/presence.ts";
import { BlockModel, isBlockedEitherWay } from "../../models/block.ts";
import { FollowModel } from "../../models/follow.ts";
import { UserModel, publicUser } from "../../models/user.ts";
import {
  CATEGORY_IDS,
  ChannelMessageModel,
  FORUM_CATEGORIES,
  ForumChannelModel,
  ForumInviteModel,
  ForumMemberModel,
  ForumModel,
  type ForumDoc,
} from "../../models/forum.ts";
import { registerTarget } from "../reports/targets.ts";
import { endForumLives } from "../live/routes.ts";
import { rooms as liveKitRooms } from "../../lib/livekit.ts";
import { LiveRoomModel } from "../../models/live.ts";
import { serializeForum, serializeForums, serializeMessages } from "./serialize.ts";
import { deleteReplacedImage, isOwnImageUpload, isOwnMediaUrl } from "../media/routes.ts";
import { mediaPreview, mediaUrl, messageInput, reactionInput, reactionSummary, savedMedia, setReaction, imagesToScreen } from "../../lib/message-media.ts";

/**
 * Forums: category → forum (made by people, led by moderators) → channels
 * (chat rooms) → messages. Contract: mobile/src/api/forums.ts, plus:
 *
 *   GET    /forums/recommended                     → { forums }  (for the viewer)
 *   PATCH  /forums/:id/membership { muted }        → 204
 *   POST   /forums/:id/moderators { userId }       → 204  (owner only)
 *   DELETE /forums/:id/moderators/:userId          → 204  (owner only)
 *   DELETE /forums/:id/channels/:cid/messages/:mid → 204  (author or moderators)
 *   POST   /forums/:id/invites                     → { code, url }
 *   GET    /forums/review/pending                  → { forums }  (team: forooms waiting for approval)
 *   POST   /forums/:id/review { decision, note? }  → { forum }   (team: approve or decline)
 *   PATCH  /forums/:id/channels/:cid { name?, topic?, access?, pinned? } → { channel } (host or moderators)
 *   GET    /forums/:id/channels/:cid/people        → { host, people }  (who's in the room now)
 *   POST   /forums/:id/owner { userId }            → { forum }  (owner hands the foroom over; they become a moderator)
 *   DELETE /forums/:id/members/:userId             → 204  (remove; they can join again)
 *   POST   /forums/:id/bans { userId }             → 204  (remove and keep out)
 *   GET    /forums/:id/bans                        → { banned }  (staff)
 *   DELETE /forums/:id/bans/:userId                → 204  (lift a ban; they can join again)
 *   DELETE /forums/:id/channels/:cid               → 204  (host or moderators; ends a live in it)
 *   PATCH  /forums/:id/channels/order { ids }      → { channels }  (moderators)
 *   DELETE /forums/:id/invites                     → { revoked }  (moderators: every link stops working)
 *
 * Who can act on whom: moderators act on members; only the owner acts on
 * moderators; nobody acts on the owner (they hand the foroom over first).
 *
 * New forooms are "pending" until the team approves them; only their creator
 * sees them meanwhile. Team accounts (moderator/admin role) skip the wait.
 *
 * Forums are public to read; joining is needed to write. Live updates go to
 * the `channel:<forumId>:<channelId>` room (see lib/realtime.ts).
 */
export const forumsRouter = Router();

const ACTIVITY_HALF_LIFE = 3 * 24 * 3600_000;

function oid(value: unknown, label = "id") {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw badRequest(`Invalid ${label}.`);
  return new Types.ObjectId(value);
}

/** Forooms team: the user's own role, not a forum role. */
async function isTeam(userId: string | undefined) {
  if (!userId) return false;
  const u = await UserModel.findById(userId).select("role").lean();
  return u?.role === "moderator" || u?.role === "admin";
}

/**
 * A foroom that's open. Its creator can also open one still waiting for the
 * team's approval (pass `viewerId`), so they can set it up meanwhile: photos,
 * rooms, moderators. Nobody else sees it until it's approved.
 */
async function liveForum(id: Types.ObjectId, viewerId?: string) {
  const forum = await ForumModel.findOne({ _id: id, deletedAt: null, status: trusted({ $in: ["live", "pending"] }) });
  if (!forum || (forum.status !== "live" && (!viewerId || String(forum.ownerId) !== viewerId))) throw notFound("That forum does not exist.");
  return forum;
}

async function membership(forumId: Types.ObjectId, userId?: string) {
  if (!userId) return null;
  return ForumMemberModel.findOne({ forumId, userId }).lean();
}

function isStaff(role: string | undefined | null) {
  return role === "owner" || role === "moderator";
}

/** Adds activity, decayed like post heat: heat · 2^(−Δt/halfLife) + amount. */
async function bumpActivity(forumId: Types.ObjectId, amount: number) {
  const now = new Date();
  await ForumModel.updateOne({ _id: forumId }, [
    {
      $set: {
        activity: {
          $add: [
            {
              $multiply: [
                "$activity",
                { $pow: [2, { $divide: [{ $subtract: ["$activityAt", now] }, ACTIVITY_HALF_LIFE] }] },
              ],
            },
            amount,
          ],
        },
        activityAt: now,
      },
    },
  ], { updatePipeline: true });
}

/** Offset cursors for activity-ranked lists (the order moves, ids do not page it). */
function offsetOf(cursor: unknown) {
  const n = Number(cursor ?? 0);
  return Number.isInteger(n) && n >= 0 && n < 5000 ? n : 0;
}

/* --------------------------------------------------------------- reads ---- */

forumsRouter.get("/categories", (_req, res) => {
  res.json({ categories: FORUM_CATEGORIES });
});

forumsRouter.get(
  "/",
  optionalAuth,
  handler(async (req, res) => {
    const { category, cursor } = z
      .object({ category: z.enum(CATEGORY_IDS).optional(), cursor: z.string().optional() })
      .parse(req.query);
    const offset = offsetOf(cursor);
    const limit = 20;
    const forums = await ForumModel.find({ deletedAt: null, status: "live", ...(category ? { categoryId: category } : {}) })
      .sort({ activity: -1, _id: -1 })
      .skip(offset)
      .limit(limit + 1);
    res.json({
      forums: await serializeForums(forums.slice(0, limit), req.userId),
      nextCursor: forums.length > limit ? String(offset + limit) : null,
    });
  }),
);

forumsRouter.get(
  "/mine",
  requireAuth,
  handler(async (req, res) => {
    const rows = await ForumMemberModel.find({ userId: req.userId, bannedAt: null }).sort({ updatedAt: -1 }).limit(100).lean();
    const forums = await ForumModel.find({
      _id: trusted({ $in: rows.map((r) => r.forumId) }),
      deletedAt: null,
      // Live ones, plus forooms you started that are waiting on (or turned
      // down by) the team.
      $or: [{ status: "live" }, { ownerId: new Types.ObjectId(req.userId), status: trusted({ $in: ["pending", "declined"] }) }],
    }).sort({ activity: -1 });
    res.json({ forums: await serializeForums(forums, req.userId) });
  }),
);

forumsRouter.get(
  "/live",
  optionalAuth,
  handler(async (req, res) => {
    // Recently active forums, then keep the ones with people in them now.
    const recent = await ForumModel.find({ deletedAt: null, status: "live", activity: trusted({ $gt: 0.5 }) })
      .sort({ activity: -1 })
      .limit(40);
    const serialized = await serializeForums(recent, req.userId);
    res.json({ forums: serialized.filter((f) => f.activeNow > 0).sort((a, b) => b.activeNow - a.activeNow).slice(0, 12) });
  }),
);

/**
 * Forum discovery, its own engine (not the post feed). Ranks forums the
 * viewer has not joined by:
 *   - category fit: categories of forums they are already active in,
 *   - people they follow who are members,
 *   - life: recent activity and size (log-scaled so big forums do not win
 *     on size alone),
 * and always keeps one forum from a category they have not tried, so
 * discovery does not narrow to what they already do.
 */
forumsRouter.get(
  "/recommended",
  requireAuth,
  handler(async (req, res) => {
    const userId = req.userId!;
    const [mine, follows] = await Promise.all([
      ForumMemberModel.find({ userId }).select("forumId").lean(),
      FollowModel.find({ followerId: userId }).select("followeeId").lean(),
    ]);
    const joined = mine.map((m) => m.forumId);
    const joinedForums = await ForumModel.find({ _id: trusted({ $in: joined }) }).select("categoryId").lean();
    const categoryCount = new Map<string, number>();
    for (const f of joinedForums) categoryCount.set(f.categoryId, (categoryCount.get(f.categoryId) ?? 0) + 1);

    const candidates = await ForumModel.find({ deletedAt: null, status: "live", _id: trusted({ $nin: joined }) })
      .sort({ activity: -1 })
      .limit(150);
    const friendCounts = await ForumMemberModel.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { forumId: { $in: candidates.map((c) => c._id) }, userId: { $in: follows.map((f) => f.followeeId) } } },
      { $group: { _id: "$forumId", n: { $sum: 1 } } },
    ]);
    const friends = new Map(friendCounts.map((f) => [String(f._id), f.n]));

    const scored = candidates
      .map((f) => ({
        forum: f,
        score:
          1.5 * Math.min(1, (categoryCount.get(f.categoryId) ?? 0) / 2) +
          1.2 * Math.min(1, (friends.get(String(f._id)) ?? 0) / 3) +
          0.6 * Math.log1p(f.activity) +
          0.3 * Math.log1p(f.memberCount),
      }))
      .sort((a, b) => b.score - a.score);

    const picks = scored.slice(0, 9).map((s) => s.forum);
    const fresh = scored.find((s) => !categoryCount.has(s.forum.categoryId) && !picks.includes(s.forum));
    if (fresh) picks.push(fresh.forum);
    res.json({ forums: await serializeForums(picks, userId) });
  }),
);

forumsRouter.get(
  "/:id",
  optionalAuth,
  handler(async (req, res) => {
    const forum = await liveForum(oid(req.params.id), req.userId);
    res.json({ forum: await serializeForum(forum, req.userId) });
  }),
);

/* -------------------------------------------------------------- images ---- */

/**
 * PATCH /forums/:id { avatarUrl?, coverUrl?, name?, description?, settings? }
 * → { forum }. Owners and moderators change the foroom: its photo and cover
 * (null removes one), its name and description, and its settings (room size
 * for lives, who can go live, who can open rooms).
 */
forumsRouter.patch(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const forum = await liveForum(oid(req.params.id), req.userId);
    const member = await membership(forum._id, req.userId);
    if (!isStaff(member?.role)) throw forbidden("Only the forum's owner and moderators can change it.");
    const input = z
      .object({
        avatarUrl: z.string().url().nullable().optional(),
        coverUrl: z.string().url().nullable().optional(),
        // The same limits as when it was made.
        name: z.string().trim().min(3).max(40).optional(),
        description: z.string().trim().max(160).optional(),
        settings: z
          .object({
            roomSize: z.number().int().min(10).max(500).optional(),
            goLive: z.enum(["members", "moderators"]).optional(),
            openRooms: z.enum(["members", "moderators"]).optional(),
          })
          .strict()
          .optional(),
      })
      .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to change.")
      .parse(req.body);
    if (input.name !== undefined || input.description !== undefined) {
      const check = await screen(`${input.name ?? ""}\n${input.description ?? ""}`, { kind: "channel", authorId: req.userId!, youthAudience: true });
      if (check.status === "held") throw badRequest("Try a different name or description.");
      if (input.name !== undefined) forum.name = input.name;
      if (input.description !== undefined) forum.description = input.description;
    }
    if (input.settings) {
      const s = input.settings;
      if (s.roomSize !== undefined) forum.set("settings.roomSize", s.roomSize);
      if (s.goLive !== undefined) forum.set("settings.goLive", s.goLive);
      if (s.openRooms !== undefined) forum.set("settings.openRooms", s.openRooms);
    }
    for (const [field, purpose] of [["avatarUrl", "avatar"], ["coverUrl", "cover"]] as const) {
      const url = input[field];
      if (url && !isOwnImageUpload(url, req.userId!, purpose)) throw badRequest("Upload the photo from the app first.");
    }
    const previous = { avatarUrl: forum.avatarUrl, coverUrl: forum.coverUrl };
    if (input.avatarUrl !== undefined) forum.avatarUrl = input.avatarUrl;
    if (input.coverUrl !== undefined) forum.coverUrl = input.coverUrl;
    await forum.save();
    if (input.avatarUrl !== undefined && previous.avatarUrl !== forum.avatarUrl) void deleteReplacedImage(previous.avatarUrl);
    if (input.coverUrl !== undefined && previous.coverUrl !== forum.coverUrl) void deleteReplacedImage(previous.coverUrl);
    res.json({ forum: await serializeForum(forum, req.userId) });
  }),
);

/**
 * DELETE /forums/:id → 204. Only the owner deletes a foroom. It disappears
 * for everyone at once (lists, search, links), any live in its rooms ends,
 * and anyone looking at it is sent back (`forum_deleted`). The rows stay
 * behind, soft-deleted, for reports and the team.
 */
forumsRouter.delete(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const forum = await liveForum(oid(req.params.id), req.userId);
    if (String(forum.ownerId) !== req.userId) throw forbidden("Only the person who started this foroom can delete it.");
    forum.deletedAt = new Date();
    await forum.save();
    await endForumLives(forum._id);
    emitTo(`forum:${forum._id}`, "forum_deleted", { id: String(forum._id) });
    res.status(204).end();
  }),
);

/* -------------------------------------------------------------- create ---- */

const createSchema = z.object({
  // The same limits the app and website set on their fields.
  name: z.string().trim().min(3).max(40),
  description: z.string().trim().max(160).default(""),
  categoryId: z.enum(CATEGORY_IDS),
  channels: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
});

const createLimit = rateLimit({ windowMs: 24 * 3600_000, limit: 5, standardHeaders: "draft-7", legacyHeaders: false });

forumsRouter.post(
  "/",
  createLimit,
  requireAuth,
  handler(async (req, res) => {
    const input = createSchema.parse(req.body);
    const user = await UserModel.findById(req.userId).select("standing").lean();
    if (user?.standing?.state !== "good" && user?.standing?.state !== undefined) {
      throw forbidden("Your account can't create forums right now.");
    }
    const check = await screen([input.name, input.description, ...input.channels].join("\n"), {
      kind: "forum",
      authorId: req.userId!,
      youthAudience: true,
    });
    if (check.status === "held") throw badRequest("That forum needs a quick review before it can be created. Try different wording, or contact us.");

    const forum = await ForumModel.create({
      categoryId: input.categoryId,
      name: input.name,
      description: input.description,
      ownerId: req.userId,
      memberCount: 1,
      activity: 1,
      // The team approves new forooms; its own accounts don't wait.
      status: (await isTeam(req.userId)) ? "live" : "pending",
    });
    const names = input.channels.length ? [...new Set(input.channels)] : ["general"];
    await Promise.all([
      ForumMemberModel.create({ forumId: forum._id, userId: req.userId, role: "owner" }),
      ForumChannelModel.insertMany(names.map((name, position) => ({ forumId: forum._id, name, position }))),
    ]);
    res.status(201).json({ forum: await serializeForum(forum, req.userId) });
  }),
);

/* ---------------------------------------------------------- membership ---- */

forumsRouter.post(
  "/:id/membership",
  requireAuth,
  handler(async (req, res) => {
    const forum = await liveForum(oid(req.params.id));
    await joinForum(forum, req.userId!);
    res.status(204).end();
  }),
);

/** Joins (idempotent). Shared with invite acceptance. */
export async function joinForum(forum: ForumDoc, userId: string) {
  const existing = await ForumMemberModel.findOne({ forumId: forum._id, userId }).lean();
  if (existing?.bannedAt) throw forbidden("You can't join this forum.");
  if (existing) return;
  try {
    await ForumMemberModel.create({ forumId: forum._id, userId, role: "member" });
    await ForumModel.updateOne({ _id: forum._id }, { $inc: { memberCount: 1 } });
    await bumpActivity(forum._id, 0.5);
    // The person who started it hears about new people (grouped: "Ada and 4 others joined …").
    void notify({ userId: forum.ownerId, type: "forum_join", actorId: userId, forumId: forum._id, text: forum.name });
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
  }
}

forumsRouter.delete(
  "/:id/membership",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    const member = await membership(forumId, req.userId);
    if (member?.role === "owner") throw badRequest("Hand the foroom over to someone else first: foroom settings → members.");
    // A banned member stays recorded so the ban holds.
    const removed = await ForumMemberModel.deleteOne({ forumId, userId: req.userId, bannedAt: null });
    if (removed.deletedCount) await ForumModel.updateOne({ _id: forumId }, { $inc: { memberCount: -1 } });
    res.status(204).end();
  }),
);

forumsRouter.patch(
  "/:id/membership",
  requireAuth,
  handler(async (req, res) => {
    const { muted } = z.object({ muted: z.boolean() }).parse(req.body);
    const updated = await ForumMemberModel.updateOne({ forumId: oid(req.params.id), userId: req.userId }, { $set: { muted } });
    if (!updated.matchedCount) throw notFound("You are not in this forum.");
    res.status(204).end();
  }),
);

/* ------------------------------------------------------------- staff ---- */

forumsRouter.post(
  "/:id/moderators",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const target = oid(userId, "user id");
    if ((await membership(forumId, req.userId))?.role !== "owner") throw forbidden("Only the owner appoints moderators.");
    const updated = await ForumMemberModel.updateOne(
      { forumId, userId: target, role: "member", bannedAt: null },
      { $set: { role: "moderator" } },
    );
    if (!updated.matchedCount) throw badRequest("They need to be a member first.");
    void notify({ userId: target, type: "forum_role", actorId: req.userId, forumId, text: "You're now a moderator of a foroom" });
    res.status(204).end();
  }),
);

forumsRouter.delete(
  "/:id/moderators/:userId",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    if ((await membership(forumId, req.userId))?.role !== "owner") throw forbidden("Only the owner changes moderators.");
    await ForumMemberModel.updateOne(
      { forumId, userId: oid(req.params.userId, "user id"), role: "moderator" },
      { $set: { role: "member" } },
    );
    res.status(204).end();
  }),
);

/**
 * GET /forums/:id/members?q= → { members }: the foroom's people with their
 * roles, for the super moderator picking moderators. Staff only.
 */
forumsRouter.get(
  "/:id/members",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    await liveForum(forumId, req.userId);
    if (!isStaff((await membership(forumId, req.userId))?.role)) throw forbidden("Only moderators can see the member list.");
    const q = z.object({ q: z.string().trim().max(40).default("") }).parse(req.query).q.toLowerCase();
    const rows = await ForumMemberModel.find({ forumId, bannedAt: null }).sort({ role: 1, createdAt: 1 }).limit(500).lean();
    const users = await UserModel.find({ _id: trusted({ $in: rows.map((r) => r.userId) }), deletedAt: null });
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const rank = { owner: 0, moderator: 1, member: 2 } as Record<string, number>;
    const members = rows
      .map((r) => {
        const u = byId.get(String(r.userId));
        return u ? { ...publicUser(u), role: r.role } : null;
      })
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .filter((m) => !q || m.displayName.toLowerCase().includes(q) || m.handle.toLowerCase().startsWith(q))
      .sort((a, b) => (rank[a.role] ?? 3) - (rank[b.role] ?? 3))
      .slice(0, 100);
    res.json({ members });
  }),
);

/**
 * Checks the viewer may act on `target` in this foroom: moderators act on
 * members, only the owner acts on moderators, nobody acts on the owner or on
 * themselves. Returns both memberships (the target's may be null).
 */
async function staffOver(forumId: Types.ObjectId, viewerId: string, target: Types.ObjectId) {
  const me = await membership(forumId, viewerId);
  if (!isStaff(me?.role) || me?.bannedAt) throw forbidden("Only the foroom's owner and moderators can do that.");
  if (String(target) === viewerId) throw badRequest("You can't do that to yourself.");
  const them = await ForumMemberModel.findOne({ forumId, userId: target }).lean();
  if (them?.role === "owner") throw forbidden("Nobody can do that to the foroom's owner.");
  if (them?.role === "moderator" && me?.role !== "owner") throw forbidden("Only the owner can do that to a moderator.");
  return { me: me!, them };
}

/**
 * The owner hands the foroom to someone in it (usually a moderator). They
 * become the owner; the old owner stays on as a moderator and can then leave.
 */
forumsRouter.post(
  "/:id/owner",
  requireAuth,
  handler(async (req, res) => {
    const forum = await liveForum(oid(req.params.id), req.userId);
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const target = oid(userId, "user id");
    if (String(forum.ownerId) !== req.userId) throw forbidden("Only the owner can hand the foroom over.");
    if (String(target) === req.userId) throw badRequest("It's already yours.");
    const them = await ForumMemberModel.findOne({ forumId: forum._id, userId: target, bannedAt: null }).lean();
    if (!them) throw badRequest("They need to be a member first.");
    const user = await UserModel.findOne({ _id: target, deletedAt: null }).select("_id").lean();
    if (!user) throw badRequest("That account is no longer here.");
    // Forum first, and only if it's still yours: two handovers at once can't
    // both win. A half-done handover still leaves one owner of the foroom
    // itself; the roles follow.
    const moved = await ForumModel.updateOne({ _id: forum._id, ownerId: new Types.ObjectId(req.userId) }, { $set: { ownerId: target } });
    if (!moved.modifiedCount) throw forbidden("Only the owner can hand the foroom over.");
    forum.ownerId = target;
    await ForumMemberModel.updateOne({ _id: them._id }, { $set: { role: "owner" } });
    await ForumMemberModel.updateOne({ forumId: forum._id, userId: req.userId }, { $set: { role: "moderator" } });
    void notify({ userId: target, type: "forum_role", actorId: req.userId, forumId: forum._id, text: `You now own “${forum.name}”` });
    res.json({ forum: await serializeForum(forum, req.userId) });
  }),
);

/** Remove someone: they leave the foroom but can join again. */
forumsRouter.delete(
  "/:id/members/:userId",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    await liveForum(forumId, req.userId);
    const target = oid(req.params.userId, "user id");
    const { them } = await staffOver(forumId, req.userId!, target);
    if (!them || them.bannedAt) throw notFound("They're not in this foroom.");
    const removed = await ForumMemberModel.deleteOne({ _id: them._id, bannedAt: null });
    if (removed.deletedCount) await ForumModel.updateOne({ _id: forumId, memberCount: trusted({ $gt: 0 }) }, { $inc: { memberCount: -1 } });
    res.status(204).end();
  }),
);

/** Ban someone: they're removed and can't join again until it's lifted. */
forumsRouter.post(
  "/:id/bans",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    await liveForum(forumId, req.userId);
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const target = oid(userId, "user id");
    const { them } = await staffOver(forumId, req.userId!, target);
    if (them?.bannedAt) {
      res.status(204).end();
      return;
    }
    if (them) {
      const banned = await ForumMemberModel.updateOne(
        { _id: them._id, bannedAt: null },
        { $set: { bannedAt: new Date(), bannedRole: them.role, role: "member", muted: true } },
      );
      if (banned.modifiedCount) await ForumModel.updateOne({ _id: forumId, memberCount: trusted({ $gt: 0 }) }, { $inc: { memberCount: -1 } });
    } else {
      // Not in it (say, removed a moment ago): the ban still keeps them out.
      if (!(await UserModel.exists({ _id: target }))) throw notFound("That account is no longer here.");
      await ForumMemberModel.updateOne(
        { forumId, userId: target },
        { $setOnInsert: { role: "member", bannedAt: new Date(), bannedRole: "member", muted: true } },
        { upsert: true },
      );
    }
    res.status(204).end();
  }),
);

/** The people banned from the foroom, newest ban first. Staff only. */
forumsRouter.get(
  "/:id/bans",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    await liveForum(forumId, req.userId);
    if (!isStaff((await membership(forumId, req.userId))?.role)) throw forbidden("Only moderators can see who's banned.");
    const rows = await ForumMemberModel.find({ forumId, bannedAt: trusted({ $ne: null }) }).sort({ bannedAt: -1 }).limit(200).lean();
    const users = await UserModel.find({ _id: trusted({ $in: rows.map((r) => r.userId) }), deletedAt: null });
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const banned = rows.flatMap((r) => {
      const u = byId.get(String(r.userId));
      return u ? [{ ...publicUser(u), bannedAt: r.bannedAt!.toISOString() }] : [];
    });
    res.json({ banned });
  }),
);

/** Lift a ban. They're not put back in; they can join again themselves. */
forumsRouter.delete(
  "/:id/bans/:userId",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    await liveForum(forumId, req.userId);
    const mine = await membership(forumId, req.userId);
    if (!isStaff(mine?.role) || mine?.bannedAt) throw forbidden("Only moderators can lift a ban.");
    const row = await ForumMemberModel.findOne({ forumId, userId: oid(req.params.userId, "user id"), bannedAt: trusted({ $ne: null }) }).lean();
    if (!row) {
      res.status(204).end();
      return;
    }
    // Only the owner acts on moderators, so only the owner lifts a ban on one.
    if (row.bannedRole === "moderator" && mine?.role !== "owner") throw forbidden("Only the owner can lift this ban.");
    await ForumMemberModel.deleteOne({ _id: row._id });
    res.status(204).end();
  }),
);

/* ------------------------------------------------------------ channels ---- */

forumsRouter.post(
  "/:id/channels",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    const input = z
      .object({
        name: z.string().trim().min(1).max(60),
        topic: z.string().trim().max(140).default(""),
        access: z.enum(["everyone", "members"]).default("everyone"),
        pinned: pinnedSchema.nullable().optional(),
      })
      .parse(req.body);
    await liveForum(forumId, req.userId);
    const opener = await membership(forumId, req.userId);
    const forumDoc = await ForumModel.findById(forumId).select("settings").lean();
    const anyMember = forumDoc?.settings?.openRooms === "members";
    if (opener?.bannedAt) throw forbidden("You can't open rooms here.");
    if (!isStaff(opener?.role) && !(anyMember && opener)) throw forbidden(anyMember ? "Join the foroom to open a room." : "Only moderators can open rooms.");
    if ((await ForumChannelModel.countDocuments({ forumId })) >= 20) throw badRequest("A foroom can have up to 20 rooms.");
    const check = await screen(`${input.name}\n${input.topic}\n${input.pinned?.text ?? ""}`, { kind: "channel", authorId: req.userId!, youthAudience: true });
    if (check.status === "held") throw badRequest("Try a different room name or topic.");
    const position = await ForumChannelModel.countDocuments({ forumId });
    const channel = await ForumChannelModel.create({ forumId, ...input, pinned: input.pinned ?? null, hostId: req.userId, position });
    res.status(201).json({
      channel: {
        id: String(channel._id),
        forumId: String(forumId),
        name: channel.name,
        topic: channel.topic,
        hostId: req.userId,
        access: channel.access,
        pinned: channel.pinned ?? null,
        lastMessageAt: null,
        messageCount: 0,
        activeNow: 0,
        typing: [],
      },
    });
  }),
);

const pinnedSchema = z.object({
  kind: z.enum(["banner", "link"]),
  text: z.string().trim().max(500).default(""),
  url: z.string().url().max(2048).nullable().optional(),
});

/**
 * PATCH /forums/:id/channels/order { ids } → { channels }. Moderators put the
 * rooms in order; `ids` is every room, top first. Registered before the
 * `/:channelId` routes so "order" isn't read as a room id.
 */
forumsRouter.patch(
  "/:id/channels/order",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    await liveForum(forumId, req.userId);
    if (!isStaff((await membership(forumId, req.userId))?.role)) throw forbidden("Only moderators can reorder rooms.");
    const { ids } = z.object({ ids: z.array(z.string().refine((v) => Types.ObjectId.isValid(v))).min(1).max(20) }).parse(req.body);
    const existing = await ForumChannelModel.find({ forumId }).select("_id").lean();
    const known = new Set(existing.map((c) => String(c._id)));
    if (new Set(ids).size !== ids.length || ids.length !== known.size || ids.some((i) => !known.has(i))) {
      throw badRequest("The rooms changed. Pull to refresh and try again.");
    }
    await ForumChannelModel.bulkWrite(
      ids.map((i, position) => ({ updateOne: { filter: { _id: new Types.ObjectId(i), forumId }, update: { $set: { position } } } })),
    );
    emitTo(`forum:${forumId}`, "forum_updated", { id: String(forumId) });
    res.json({ channels: ids });
  }),
);

/**
 * DELETE /forums/:id/channels/:channelId → 204. The room's host or the
 * foroom's moderators delete a room: it goes from the list, its chat goes
 * with it (kept soft-deleted for reports), and a live in it ends. A foroom
 * keeps at least one room.
 */
forumsRouter.delete(
  "/:id/channels/:channelId",
  requireAuth,
  handler(async (req, res) => {
    const { forumId, channel } = await channelOf(req);
    const mine = await membership(forumId, req.userId);
    // The host counts only while still in good standing in the foroom.
    const hostHere = String(channel.hostId) === req.userId && Boolean(mine) && !mine?.bannedAt;
    if (!isStaff(mine?.role) && !hostHere) throw forbidden("Only the host and moderators can delete this room.");
    if ((await ForumChannelModel.countDocuments({ forumId })) <= 1) throw badRequest("A foroom needs at least one room.");
    await ForumChannelModel.deleteOne({ _id: channel._id });
    // Two deletes at once could both pass the count above: if this one left
    // the foroom with no rooms, put it back.
    if ((await ForumChannelModel.countDocuments({ forumId })) === 0) {
      await ForumChannelModel.create(channel.toObject());
      throw badRequest("A foroom needs at least one room.");
    }
    for (const live of await LiveRoomModel.find({ forumId, channelId: channel._id, status: "live" })) {
      live.status = "ended";
      live.endedAt = new Date();
      await live.save();
      await liveKitRooms()
        .deleteRoom(String(live._id))
        .catch(() => undefined);
    }
    await ChannelMessageModel.updateMany({ channelId: channel._id, deletedAt: null }, { $set: { deletedAt: new Date() } });
    // Close the gap so positions stay 0..n-1.
    const rest = await ForumChannelModel.find({ forumId }).sort({ position: 1, _id: 1 }).select("_id").lean();
    if (rest.length) {
      await ForumChannelModel.bulkWrite(rest.map((c, position) => ({ updateOne: { filter: { _id: c._id }, update: { $set: { position } } } })));
    }
    emitTo(`channel:${forumId}:${channel._id}`, "channel_deleted", { id: String(channel._id) });
    emitTo(`forum:${forumId}`, "forum_updated", { id: String(forumId) });
    res.status(204).end();
  }),
);

/** The host or the foroom's moderators change a room: its name, topic, who can read it, what's pinned. */
forumsRouter.patch(
  "/:id/channels/:channelId",
  requireAuth,
  handler(async (req, res) => {
    const { forumId, channel } = await channelOf(req);
    const mine = await membership(forumId, req.userId);
    const hostHere = String(channel.hostId) === req.userId && Boolean(mine) && !mine?.bannedAt;
    if (!isStaff(mine?.role) && !hostHere) throw forbidden("Only the host and moderators can change this room.");
    const input = z
      .object({
        name: z.string().trim().min(1).max(60).optional(),
        topic: z.string().trim().max(140).optional(),
        access: z.enum(["everyone", "members"]).optional(),
        pinned: pinnedSchema.nullable().optional(),
      })
      .parse(req.body);
    if (input.pinned?.kind === "link" && !input.pinned.url) throw badRequest("Add the link to pin.");
    const check = await screen(`${input.name ?? ""}\n${input.topic ?? ""}\n${input.pinned?.text ?? ""}`, { kind: "channel", authorId: req.userId!, youthAudience: true });
    if (check.status === "held") throw badRequest("Try different wording.");
    if (input.name !== undefined) channel.name = input.name;
    if (input.topic !== undefined) channel.topic = input.topic;
    if (input.access !== undefined) channel.access = input.access;
    if (input.pinned !== undefined) channel.pinned = input.pinned ? { kind: input.pinned.kind, text: input.pinned.text, url: input.pinned.url ?? null } : null;
    await channel.save();
    emitTo(`channel:${forumId}:${channel._id}`, "channel_updated", { id: String(channel._id) });
    res.json({ channel: { id: String(channel._id), name: channel.name, topic: channel.topic, access: channel.access, pinned: channel.pinned ?? null, hostId: channel.hostId ? String(channel.hostId) : null } });
  }),
);

/** Who's in the room right now (seen in the last few minutes), host first. */
forumsRouter.get(
  "/:id/channels/:channelId/people",
  optionalAuth,
  handler(async (req, res) => {
    const { forumId, channel } = await channelOf(req);
    const here = await presence().members(`channel:${forumId}:${channel._id}`, 60);
    const ids = [...new Set([...(channel.hostId ? [String(channel.hostId)] : []), ...here])];
    const [users, staff] = await Promise.all([
      UserModel.find({ _id: trusted({ $in: ids.map((i) => new Types.ObjectId(i)) }), deletedAt: null }),
      ForumMemberModel.find({ forumId, role: trusted({ $in: ["owner", "moderator"] }) }).select("userId role").lean(),
    ]);
    const roleOf = new Map(staff.map((m) => [String(m.userId), m.role]));
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const people = ids
      .map((i) => byId.get(i))
      .filter((u): u is NonNullable<typeof u> => Boolean(u))
      .map((u) => ({
        ...publicUser(u),
        host: String(u._id) === String(channel.hostId),
        role: roleOf.get(String(u._id)) ?? null,
        here: here.includes(String(u._id)),
      }));
    res.json({ people });
  }),
);

/**
 * GET /forums/rooms/live → { rooms }: rooms with people in them right now (or
 * talking in the last half hour), across live forooms, busiest first. For the
 * cards at the top of Home. Members-only rooms show only to members.
 */
forumsRouter.get(
  "/rooms/live",
  optionalAuth,
  handler(async (req, res) => {
    const since = new Date(Date.now() - 30 * 60_000);
    const channels = await ForumChannelModel.find({ lastMessageAt: trusted({ $gte: since }) }).sort({ lastMessageAt: -1 }).limit(60).lean();
    const forumIds = [...new Set(channels.map((c) => String(c.forumId)))].map((i) => new Types.ObjectId(i));
    const [forums, mine] = await Promise.all([
      ForumModel.find({ _id: trusted({ $in: forumIds }), deletedAt: null, status: "live" }).lean(),
      req.userId ? ForumMemberModel.find({ userId: req.userId, forumId: trusted({ $in: forumIds }), bannedAt: null }).select("forumId").lean() : Promise.resolve([]),
    ]);
    const forumById = new Map(forums.map((f) => [String(f._id), f]));
    const memberOf = new Set(mine.map((m) => String(m.forumId)));
    const rooms = [];
    for (const c of channels) {
      const f = forumById.get(String(c.forumId));
      if (!f) continue;
      if (c.access === "members" && !memberOf.has(String(c.forumId))) continue;
      const here = await presence().members(`channel:${c.forumId}:${c._id}`, 12);
      rooms.push({ c, f, here });
    }
    rooms.sort((a, b) => b.here.length - a.here.length || (b.c.lastMessageAt?.getTime() ?? 0) - (a.c.lastMessageAt?.getTime() ?? 0));
    const top = rooms.slice(0, 10);
    // A few faces per room: people here, else the latest people talking.
    const recentAuthors = await Promise.all(
      top.map((r) =>
        r.here.length >= 4
          ? Promise.resolve([] as string[])
          : ChannelMessageModel.find({ channelId: r.c._id, deletedAt: null, status: "live" })
              .sort({ _id: -1 })
              .limit(20)
              .select("authorId")
              .lean()
              .then((ms) => [...new Set(ms.map((m) => String(m.authorId)))]),
      ),
    );
    const faceIds = top.map((r, i) => [...new Set([...r.here, ...recentAuthors[i]!])].slice(0, 4));
    const users = await UserModel.find({ _id: trusted({ $in: [...new Set(faceIds.flat())].map((i) => new Types.ObjectId(i)) }), deletedAt: null });
    const userById = new Map(users.map((u) => [String(u._id), publicUser(u)]));
    res.json({
      rooms: top.map((r, i) => ({
        id: String(r.c._id),
        name: r.c.name,
        access: r.c.access ?? "everyone",
        pinned: r.c.pinned ?? null,
        here: r.here.length,
        lastMessageAt: r.c.lastMessageAt ? r.c.lastMessageAt.toISOString() : null,
        people: faceIds[i]!.map((id) => userById.get(id)).filter(Boolean),
        forum: { id: String(r.f._id), name: r.f.name, avatarUrl: r.f.avatarUrl ?? null, coverUrl: r.f.coverUrl ?? null, memberCount: r.f.memberCount, joined: memberOf.has(String(r.f._id)) },
      })),
    });
  }),
);

/* ---------------------------------------------------------------- team ---- */

/** The team's queue: forooms waiting for approval, oldest first. */
forumsRouter.get(
  "/review/pending",
  requireAuth,
  handler(async (req, res) => {
    if (!(await isTeam(req.userId))) throw forbidden();
    const forums = await ForumModel.find({ status: "pending", deletedAt: null }).sort({ createdAt: 1 }).limit(100);
    const owners = await UserModel.find({ _id: trusted({ $in: forums.map((f) => f.ownerId) }) });
    const ownerById = new Map(owners.map((u) => [String(u._id), publicUser(u)]));
    const out = await serializeForums(forums, req.userId);
    res.json({ forums: out.map((f, i) => ({ ...f, createdBy: ownerById.get(String(forums[i]!.ownerId)) ?? null })) });
  }),
);

/** The team approves a foroom (it goes live) or declines it, with a note for the creator. */
forumsRouter.post(
  "/:id/review",
  requireAuth,
  handler(async (req, res) => {
    if (!(await isTeam(req.userId))) throw forbidden();
    const { decision, note } = z.object({ decision: z.enum(["approve", "decline"]), note: z.string().trim().max(400).default("") }).parse(req.body);
    const forum = await ForumModel.findOne({ _id: oid(req.params.id), deletedAt: null, status: trusted({ $in: ["pending", "declined", "live"] }) });
    if (!forum) throw notFound("That foroom does not exist.");
    forum.status = decision === "approve" ? "live" : "declined";
    forum.reviewNote = decision === "decline" ? note : "";
    forum.reviewedAt = new Date();
    await forum.save();
    void notify({
      userId: forum.ownerId,
      type: "system",
      forumId: forum._id,
      text:
        decision === "approve"
          ? `Your foroom “${forum.name}” is live! Open your first room.`
          : `Your foroom “${forum.name}” wasn't approved${note ? `: ${note}` : "."}`,
    });
    res.json({ forum: await serializeForum(forum, req.userId) });
  }),
);

/* ------------------------------------------------------------ messages ---- */

async function channelOf(req: Request) {
  const forumId = oid(req.params.id);
  const channelId = oid(req.params.channelId, "channel id");
  await liveForum(forumId, req.userId);
  const channel = await ForumChannelModel.findOne({ _id: channelId, forumId });
  if (!channel) throw notFound("That channel does not exist.");
  return { forumId, channelId, channel };
}

forumsRouter.get(
  "/:id/channels/:channelId/messages",
  optionalAuth,
  handler(async (req, res) => {
    const { forumId, channelId, channel } = await channelOf(req);
    // A members-only room is for the foroom's members.
    if (channel.access === "members") {
      const m = await membership(forumId, req.userId);
      if (!m || m.bannedAt) throw forbidden("This room is for members of the foroom. Join to read along.");
    }
    const { cursor } = z.object({ cursor: z.string().refine((v) => Types.ObjectId.isValid(v)).optional() }).parse(req.query);
    const limit = 40;
    // Messages from people the viewer blocked (or who blocked them) are left out.
    const blocks = req.userId
      ? await BlockModel.find({ $or: [{ blockerId: req.userId }, { blockedId: req.userId }] }).lean()
      : [];
    const hidden = blocks.map((b) => (String(b.blockerId) === req.userId ? b.blockedId : b.blockerId));
    const filter: Record<string, unknown> = {
      channelId,
      deletedAt: null,
      // Your own held messages stay visible to you; the app marks them.
      $or: [{ status: "live" }, ...(req.userId ? [{ authorId: new Types.ObjectId(req.userId), status: "held" }] : [])],
    };
    if (hidden.length) filter.authorId = trusted({ $nin: hidden });
    if (cursor) filter._id = trusted({ $lt: new Types.ObjectId(cursor) });
    const rows = await ChannelMessageModel.find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = rows.slice(0, limit);
    const replyIds = page.flatMap((m) => (m.replyToId ? [m.replyToId] : []));
    const targets = replyIds.length
      ? await ChannelMessageModel.find({ _id: trusted({ $in: replyIds }), deletedAt: null, status: "live" }).select("authorId body media").lean()
      : [];
    if (req.userId) markActive(`channel:${forumId}:${channelId}`, req.userId);
    res.json({
      messages: await serializeMessages(page, targets, req.userId),
      nextCursor: rows.length > limit ? String(page.at(-1)?._id) : null,
    });
  }),
);

const messageLimit = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { code: "rate_limited", message: "You're sending messages quickly. Take a breath and try again." } },
});

forumsRouter.post(
  "/:id/channels/:channelId/messages",
  messageLimit,
  requireAuth,
  handler(async (req, res) => {
    const { forumId, channelId } = await channelOf(req);
    const input = messageInput.parse(req.body);
    const { replyToId } = z.object({ replyToId: z.string().refine((v) => Types.ObjectId.isValid(v)).nullish() }).parse(req.body);
    const url = mediaUrl(input.media);
    if (url && !isOwnMediaUrl(url)) throw badRequest("Upload it through Forooms first.");
    const member = await membership(forumId, req.userId);
    if (!member || member.bannedAt) throw forbidden("Join the forum to take part.");

    let replyTo = null;
    if (replyToId) {
      replyTo = await ChannelMessageModel.findOne({ _id: replyToId, channelId, deletedAt: null, status: "live" }).lean();
      if (!replyTo) throw badRequest("That message is no longer here.");
      if (await isBlockedEitherWay(req.userId!, String(replyTo.authorId))) throw forbidden("You can't reply to them.");
    }

    const check = await screenAfterPublish(input.body, {
      kind: "message",
      authorId: req.userId!,
      youthAudience: true,
      imageUrls: imagesToScreen(input.media),
    });
    const message = await ChannelMessageModel.create({
      forumId,
      channelId,
      authorId: req.userId,
      body: input.body,
      media: savedMedia(input.media),
      replyToId: replyTo?._id ?? null,
      status: check.status,
    });
    await check.afterSave("message", message._id);

    const [serialized] = await serializeMessages([message], replyTo ? [replyTo] : [], req.userId);
    if (check.status === "live") {
      await ForumChannelModel.updateOne({ _id: channelId }, { $inc: { messageCount: 1 }, $set: { lastMessageAt: new Date() } });
      await bumpActivity(forumId, 1);
      emitTo(`channel:${forumId}:${channelId}`, "message", serialized);
      if (replyTo && String(replyTo.authorId) !== req.userId) {
        const target = await ForumMemberModel.findOne({ forumId, userId: replyTo.authorId }).select("muted").lean();
        if (!target?.muted) {
          void notify({
            userId: replyTo.authorId,
            type: "reply",
            actorId: req.userId,
            forumId,
            channelId,
            text: mediaPreview(input.body, input.media).slice(0, 120),
          });
        }
      }
    }
    markActive(`channel:${forumId}:${channelId}`, req.userId!);
    res.status(201).json({ message: serialized, moderation: { status: check.status, crisis: check.crisis } });
  }),
);

/**
 * POST /forums/:id/channels/:channelId/invite { userIds } → { invited }
 * Bring friends (people who follow you back) into a room, in the app: they
 * get a notification that opens the room.
 */
forumsRouter.post(
  "/:id/channels/:channelId/invite",
  requireAuth,
  handler(async (req, res) => {
    const { forumId, channelId, channel } = await channelOf(req);
    const member = await membership(forumId, req.userId);
    if (!member || member.bannedAt) throw forbidden("Join the foroom to invite people.");
    const { userIds } = z.object({ userIds: z.array(z.string().refine((v) => Types.ObjectId.isValid(v))).min(1).max(20) }).parse(req.body);
    const forum = await ForumModel.findById(forumId).select("name").lean();
    const me = new Types.ObjectId(req.userId);
    let invited = 0;
    for (const id of userIds) {
      const them = new Types.ObjectId(id);
      const [iFollow, theyFollow] = await Promise.all([
        FollowModel.exists({ followerId: me, followeeId: them }),
        FollowModel.exists({ followerId: them, followeeId: me }),
      ]);
      if (!iFollow || !theyFollow) continue; // friends only
      void notify({
        userId: them,
        type: "forum_invite",
        actorId: req.userId,
        forumId,
        channelId,
        text: `invited you to “${channel.name}” in ${forum?.name ?? "a foroom"}`,
      });
      invited += 1;
    }
    res.json({ invited });
  }),
);

/** A tapback on a room message, for members. One per person; null removes yours. */
forumsRouter.post(
  "/:id/channels/:channelId/messages/:messageId/reaction",
  requireAuth,
  handler(async (req, res) => {
    const { forumId, channelId } = await channelOf(req);
    const member = await membership(forumId, req.userId);
    if (!member || member.bannedAt) throw forbidden("Join the foroom to take part.");
    const messageId = oid(req.params.messageId, "message id");
    const { emoji } = reactionInput.parse(req.body);
    if (!(await ChannelMessageModel.exists({ _id: messageId, channelId, deletedAt: null, status: "live" }))) throw notFound("Message not found");
    await setReaction(ChannelMessageModel, messageId, req.userId!, emoji);
    const m = await ChannelMessageModel.findById(messageId).select("reactions").lean();
    emitTo(`channel:${forumId}:${channelId}`, "reaction", { id: String(messageId) });
    res.json({ reactions: reactionSummary(m?.reactions, req.userId!) });
  }),
);

forumsRouter.delete(
  "/:id/channels/:channelId/messages/:messageId",
  requireAuth,
  handler(async (req, res) => {
    const { forumId, channelId } = await channelOf(req);
    const message = await ChannelMessageModel.findOne({ _id: oid(req.params.messageId, "message id"), channelId, deletedAt: null });
    if (!message) throw notFound("That message is already gone.");
    const own = String(message.authorId) === req.userId;
    if (!own && !isStaff((await membership(forumId, req.userId))?.role)) throw forbidden();
    message.deletedAt = new Date();
    if (!own) message.status = "removed";
    await message.save();
    if (message.status !== "held") {
      await ForumChannelModel.updateOne({ _id: channelId }, { $inc: { messageCount: -1 } });
    }
    emitTo(`channel:${forumId}:${channelId}`, "message_deleted", { id: String(message._id) });
    res.status(204).end();
  }),
);

/* ------------------------------------------------------------- invites ---- */

forumsRouter.post(
  "/:id/invites",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    await liveForum(forumId);
    const member = await membership(forumId, req.userId);
    if (!member || member.bannedAt) throw forbidden("Join the forum to invite people.");
    // Reuse a recent code so sharing twice gives the same link.
    const existing = await ForumInviteModel.findOne({
      forumId,
      invitedBy: req.userId,
      expiresAt: trusted({ $gt: new Date(Date.now() + 24 * 3600_000) }),
    }).lean();
    const code =
      existing?.code ??
      (
        await ForumInviteModel.create({
          code: randomBytes(6).toString("base64url"),
          forumId,
          invitedBy: req.userId,
          expiresAt: new Date(Date.now() + 14 * 24 * 3600_000),
        })
      ).code;
    res.status(201).json({ code, url: `${env.WEB_URL.replace(/\/$/, "")}/invite/${code}` });
  }),
);

/**
 * DELETE /forums/:id/invites → { revoked }. Moderators reset the foroom's
 * invite links: every link anyone shared stops working at once, and the next
 * share makes a new one.
 */
forumsRouter.delete(
  "/:id/invites",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    await liveForum(forumId, req.userId);
    if (!isStaff((await membership(forumId, req.userId))?.role)) throw forbidden("Only moderators can reset the invite links.");
    const now = new Date();
    const revoked = await ForumInviteModel.updateMany({ forumId, expiresAt: trusted({ $gt: now }) }, { $set: { expiresAt: now } });
    res.json({ revoked: revoked.modifiedCount });
  }),
);

/* ------------------------------------------------- moderation targets ---- */

registerTarget("forum", {
  snapshot: async (id) => {
    const f = await ForumModel.findOne({ _id: id, deletedAt: null }).select("ownerId name description").lean();
    return f ? { authorId: f.ownerId, text: `${f.name}\n${f.description}` } : null;
  },
  setStatus: async (id, status) => {
    await ForumModel.updateOne({ _id: id }, { $set: { status } });
  },
});

registerTarget("message", {
  snapshot: async (id) => {
    const m = await ChannelMessageModel.findOne({ _id: id }).select("authorId body").lean();
    return m ? { authorId: m.authorId, text: m.body } : null;
  },
  setStatus: async (id, status) => {
    const m = await ChannelMessageModel.findOneAndUpdate({ _id: id }, { $set: { status } }).lean();
    if (m && status !== "live") emitTo(`channel:${m.forumId}:${m.channelId}`, "message_deleted", { id: String(id) });
  },
});
