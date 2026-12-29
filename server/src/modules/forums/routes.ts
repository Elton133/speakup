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
import { BlockModel, isBlockedEitherWay } from "../../models/block.ts";
import { FollowModel } from "../../models/follow.ts";
import { UserModel } from "../../models/user.ts";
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
import { serializeForum, serializeForums, serializeMessages } from "./serialize.ts";
import { deleteReplacedImage, isOwnImageUpload } from "../media/routes.ts";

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

async function liveForum(id: Types.ObjectId) {
  const forum = await ForumModel.findOne({ _id: id, deletedAt: null, status: "live" });
  if (!forum) throw notFound("That forum does not exist.");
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
      status: "live",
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
    const forum = await liveForum(oid(req.params.id));
    res.json({ forum: await serializeForum(forum, req.userId) });
  }),
);

/* -------------------------------------------------------------- images ---- */

/**
 * PATCH /forums/:id { avatarUrl?, coverUrl? } → { forum }. Owners and
 * moderators set the forum's profile photo and cover; null removes one.
 */
forumsRouter.patch(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const forum = await liveForum(oid(req.params.id));
    const member = await membership(forum._id, req.userId);
    if (!isStaff(member?.role)) throw forbidden("Only the forum's owner and moderators can change its photos.");
    const input = z
  .object({
    avatarUrl: z.string().url().nullable().optional(),
    coverUrl: z.string().url().nullable().optional(),
  })
  .refine((v) => v.avatarUrl !== undefined || v.coverUrl !== undefined, "Nothing to change.").parse(req.body);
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

/* -------------------------------------------------------------- create ---- */

const createSchema = z.object({
  name: z.string().trim().min(3).max(60),
  description: z.string().trim().max(280).default(""),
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
    if (member?.role === "owner") throw badRequest("Hand the forum to another moderator before leaving it.");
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
    void notify({ userId: target, type: "forum_role", actorId: req.userId, forumId, text: "You're now a moderator of a forum" });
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

/* ------------------------------------------------------------ channels ---- */

forumsRouter.post(
  "/:id/channels",
  requireAuth,
  handler(async (req, res) => {
    const forumId = oid(req.params.id);
    const input = z.object({ name: z.string().trim().min(1).max(40), topic: z.string().trim().max(140).default("") }).parse(req.body);
    await liveForum(forumId);
    if (!isStaff((await membership(forumId, req.userId))?.role)) throw forbidden("Only moderators can add channels.");
    if ((await ForumChannelModel.countDocuments({ forumId })) >= 20) throw badRequest("A forum can have up to 20 channels.");
    const check = await screen(`${input.name}\n${input.topic}`, { kind: "channel", authorId: req.userId!, youthAudience: true });
    if (check.status === "held") throw badRequest("Try a different channel name or topic.");
    const position = await ForumChannelModel.countDocuments({ forumId });
    const channel = await ForumChannelModel.create({ forumId, ...input, position });
    res.status(201).json({
      channel: {
        id: String(channel._id),
        forumId: String(forumId),
        name: channel.name,
        topic: channel.topic,
        lastMessageAt: null,
        messageCount: 0,
        activeNow: 0,
        typing: [],
      },
    });
  }),
);

/* ------------------------------------------------------------ messages ---- */

async function channelOf(req: Request) {
  const forumId = oid(req.params.id);
  const channelId = oid(req.params.channelId, "channel id");
  await liveForum(forumId);
  const channel = await ForumChannelModel.findOne({ _id: channelId, forumId });
  if (!channel) throw notFound("That channel does not exist.");
  return { forumId, channelId, channel };
}

forumsRouter.get(
  "/:id/channels/:channelId/messages",
  optionalAuth,
  handler(async (req, res) => {
    const { forumId, channelId } = await channelOf(req);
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
      ? await ChannelMessageModel.find({ _id: trusted({ $in: replyIds }), deletedAt: null, status: "live" }).select("authorId body").lean()
      : [];
    if (req.userId) markActive(`channel:${forumId}:${channelId}`, req.userId);
    res.json({
      messages: await serializeMessages(page, targets),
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
    const input = z
      .object({
        body: z.string().trim().min(1).max(2000),
        replyToId: z.string().refine((v) => Types.ObjectId.isValid(v)).nullish(),
      })
      .parse(req.body);
    const member = await membership(forumId, req.userId);
    if (!member || member.bannedAt) throw forbidden("Join the forum to take part.");

    let replyTo = null;
    if (input.replyToId) {
      replyTo = await ChannelMessageModel.findOne({ _id: input.replyToId, channelId, deletedAt: null, status: "live" }).lean();
      if (!replyTo) throw badRequest("That message is no longer here.");
      if (await isBlockedEitherWay(req.userId!, String(replyTo.authorId))) throw forbidden("You can't reply to them.");
    }

    const check = await screenAfterPublish(input.body, { kind: "message", authorId: req.userId!, youthAudience: true });
    const message = await ChannelMessageModel.create({
      forumId,
      channelId,
      authorId: req.userId,
      body: input.body,
      replyToId: replyTo?._id ?? null,
      status: check.status,
    });
    await check.afterSave("message", message._id);

    const [serialized] = await serializeMessages([message], replyTo ? [replyTo] : []);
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
            text: input.body.slice(0, 120),
          });
        }
      }
    }
    markActive(`channel:${forumId}:${channelId}`, req.userId!);
    res.status(201).json({ message: serialized, moderation: { status: check.status, crisis: check.crisis } });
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
