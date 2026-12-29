import { Router } from "express";
import { Types, trusted } from "mongoose";
import rateLimit from "../../lib/rate-limit.ts";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { badRequest, conflict, forbidden, notFound } from "../../lib/errors.ts";
import { screen, screenAfterPublish } from "../../lib/safety.ts";
import { notify } from "../../lib/notify.ts";
import { emitTo } from "../../lib/realtime.ts";
import { enqueue, registerJob } from "../../lib/jobs.ts";
import { BlockModel } from "../../models/block.ts";
import { UserModel, publicUser } from "../../models/user.ts";
import {
  BroadcastCommentModel,
  BroadcastFollowModel,
  BroadcastModel,
  BroadcastReactionModel,
  BroadcastUpdateModel,
  type BroadcastDoc,
} from "../../models/channel.ts";
import { REACTION_TYPES } from "../../models/reaction.ts";
import { deleteReplacedImage, isOwnImageUpload, isOwnMediaUrl } from "../media/routes.ts";
import { registerTarget } from "../reports/targets.ts";

/**
 * Broadcast channels. Contract: mobile/src/api/channels.ts.
 * Route order matters: /feed before /:id.
 */
export const channelsRouter = Router();

function oid(value: unknown, label = "id") {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw badRequest(`Invalid ${label}.`);
  return new Types.ObjectId(value);
}

async function liveChannel(id: Types.ObjectId) {
  const c = await BroadcastModel.findOne({ _id: id, deletedAt: null, status: "live" });
  if (!c) throw notFound("That channel does not exist.");
  return c;
}

function canPostTo(c: BroadcastDoc, userId?: string) {
  return Boolean(userId && (String(c.ownerId) === userId || c.adminIds.some((a) => String(a) === userId)));
}

async function hiddenFor(userId?: string) {
  if (!userId) return [];
  const rows = await BlockModel.find({ $or: [{ blockerId: userId }, { blockedId: userId }] }).lean();
  return rows.map((b) => (String(b.blockerId) === userId ? b.blockedId : b.blockerId));
}

/* ----------------------------------------------------------- serialize ---- */

export async function serializeChannels(channels: BroadcastDoc[], viewerId?: string) {
  if (!channels.length) return [];
  const userIds = [...new Set(channels.flatMap((c) => [c.ownerId, ...c.adminIds].map(String)))];
  const [users, follows] = await Promise.all([
    UserModel.find({ _id: trusted({ $in: userIds.map((id) => new Types.ObjectId(id)) }) }),
    viewerId
      ? BroadcastFollowModel.find({ userId: viewerId, channelId: trusted({ $in: channels.map((c) => c._id) }) }).lean()
      : Promise.resolve([]),
  ]);
  const byId = new Map(users.map((u) => [String(u._id), publicUser(u)]));
  const following = new Set(follows.map((f) => String(f.channelId)));
  return channels
    .map((c) => {
      const owner = byId.get(String(c.ownerId));
      if (!owner) return null;
      return {
        id: String(c._id),
        name: c.name,
        handle: c.handleDisplay,
        description: c.description,
        color: c.color,
        avatarUrl: c.avatarUrl ?? null,
        coverUrl: c.coverUrl ?? null,
        owner,
        admins: c.adminIds.map((a) => byId.get(String(a))).filter(Boolean),
        followerCount: c.followerCount,
        viewerFollowing: following.has(String(c._id)),
        verified: c.verified,
        kind: c.kind,
        creatorId: c.creatorId ? String(c.creatorId) : null,
        viewerCanPost: canPostTo(c, viewerId),
        lastUpdateAt: c.lastUpdateAt ? c.lastUpdateAt.toISOString() : null,
      };
    })
    .filter(Boolean);
}

function summary(c: BroadcastDoc) {
  return {
    id: String(c._id),
    name: c.name,
    handle: c.handleDisplay,
    color: c.color,
    avatarUrl: c.avatarUrl ?? null,
    verified: c.verified,
    kind: c.kind,
  };
}

type UpdateRow = {
  _id: Types.ObjectId;
  channelId: Types.ObjectId;
  authorId: Types.ObjectId;
  body: string;
  media: unknown[];
  reactionCounts?: { with_you?: number; helped?: number; needed?: number } | null;
  commentCount: number;
  createdAt: Date;
};

async function serializeUpdates(updates: UpdateRow[], viewerId?: string, withChannel = false) {
  if (!updates.length) return [];
  const [authors, reactions, channels] = await Promise.all([
    UserModel.find({ _id: trusted({ $in: [...new Set(updates.map((u) => String(u.authorId)))].map((id) => new Types.ObjectId(id)) }) }),
    viewerId
      ? BroadcastReactionModel.find({ userId: viewerId, updateId: trusted({ $in: updates.map((u) => u._id) }) }).lean()
      : Promise.resolve([]),
    withChannel
      ? BroadcastModel.find({ _id: trusted({ $in: [...new Set(updates.map((u) => String(u.channelId)))].map((id) => new Types.ObjectId(id)) }) })
      : Promise.resolve([] as BroadcastDoc[]),
  ]);
  const authorById = new Map(authors.map((u) => [String(u._id), publicUser(u)]));
  const reactionOf = new Map(reactions.map((r) => [String(r.updateId), r.type]));
  const channelById = new Map(channels.map((c) => [String(c._id), summary(c)]));
  return updates.map((u) => ({
    id: String(u._id),
    channelId: String(u.channelId),
    ...(withChannel ? { channel: channelById.get(String(u.channelId)) } : {}),
    author: authorById.get(String(u.authorId)) ?? null,
    body: u.body,
    media: u.media,
    createdAt: u.createdAt.toISOString(),
    reactions: {
      with_you: u.reactionCounts?.with_you ?? 0,
      helped: u.reactionCounts?.helped ?? 0,
      needed: u.reactionCounts?.needed ?? 0,
    },
    commentCount: u.commentCount,
    viewerReaction: reactionOf.get(String(u._id)) ?? null,
  }));
}

/* --------------------------------------------------------------- lists ---- */

channelsRouter.get(
  "/",
  optionalAuth,
  handler(async (req, res) => {
    const { filter, cursor } = z
      .object({ filter: z.enum(["following", "discover"]).default("discover"), cursor: z.string().optional() })
      .parse(req.query);
    const offset = Math.max(0, Math.min(5000, Number(cursor ?? 0) || 0));
    const limit = 20;

    let channels: BroadcastDoc[];
    if (filter === "following") {
      if (!req.userId) return res.json({ channels: [], nextCursor: null });
      const follows = await BroadcastFollowModel.find({ userId: req.userId }).sort({ createdAt: -1 }).skip(offset).limit(limit + 1).lean();
      const docs = await BroadcastModel.find({ _id: trusted({ $in: follows.map((f) => f.channelId) }), deletedAt: null, status: "live" });
      const byId = new Map(docs.map((d) => [String(d._id), d]));
      channels = follows.map((f) => byId.get(String(f.channelId))).filter(Boolean) as BroadcastDoc[];
    } else {
      // Discover: channels you do not follow, verified first, then by
      // followers and recent activity.
      const mine = req.userId ? await BroadcastFollowModel.find({ userId: req.userId }).select("channelId").lean() : [];
      channels = await BroadcastModel.find({
        deletedAt: null,
        status: "live",
        ...(mine.length ? { _id: trusted({ $nin: mine.map((m) => m.channelId) }) } : {}),
      })
        .sort({ verified: -1, followerCount: -1, lastUpdateAt: -1 })
        .skip(offset)
        .limit(limit + 1);
    }
    res.json({
      channels: await serializeChannels(channels.slice(0, limit), req.userId),
      nextCursor: channels.length > limit ? String(offset + limit) : null,
    });
  }),
);

/** Updates from every channel the viewer follows, newest first. */
channelsRouter.get(
  "/feed",
  requireAuth,
  handler(async (req, res) => {
    const { cursor } = z.object({ cursor: z.string().refine((v) => Types.ObjectId.isValid(v)).optional() }).parse(req.query);
    const follows = await BroadcastFollowModel.find({ userId: req.userId }).select("channelId").lean();
    if (!follows.length) return res.json({ updates: [], nextCursor: null });
    const limit = 20;
    const rows = await BroadcastUpdateModel.find({
      channelId: trusted({ $in: follows.map((f) => f.channelId) }),
      deletedAt: null,
      status: "live",
      ...(cursor ? { _id: trusted({ $lt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = rows.slice(0, limit);
    res.json({
      updates: await serializeUpdates(page, req.userId, true),
      nextCursor: rows.length > limit ? String(page.at(-1)?._id) : null,
    });
  }),
);

channelsRouter.get(
  "/:id",
  optionalAuth,
  handler(async (req, res) => {
    const c = await liveChannel(oid(req.params.id));
    const [channel] = await serializeChannels([c], req.userId);
    res.json({ channel });
  }),
);

/* -------------------------------------------------------------- images ---- */

/**
 * PATCH /channels/:id { avatarUrl?, coverUrl? } → { channel }. The owner and
 * admins set the channel's profile photo and cover; null removes one.
 */
channelsRouter.patch(
  "/:id",
  requireAuth,
  handler(async (req, res) => {
    const c = await liveChannel(oid(req.params.id));
    if (!canPostTo(c, req.userId)) throw forbidden("Only the channel's owner and admins can change its photos.");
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
    const previous = { avatarUrl: c.avatarUrl, coverUrl: c.coverUrl };
    if (input.avatarUrl !== undefined) c.avatarUrl = input.avatarUrl;
    if (input.coverUrl !== undefined) c.coverUrl = input.coverUrl;
    await c.save();
    if (input.avatarUrl !== undefined && previous.avatarUrl !== c.avatarUrl) void deleteReplacedImage(previous.avatarUrl);
    if (input.coverUrl !== undefined && previous.coverUrl !== c.coverUrl) void deleteReplacedImage(previous.coverUrl);
    const [channel] = await serializeChannels([c], req.userId);
    res.json({ channel });
  }),
);

/* -------------------------------------------------------------- create ---- */

const HANDLE = /^[A-Za-z0-9_]{3,30}$/;
const createSchema = z.object({
  name: z.string().trim().min(2).max(60),
  handle: z.string().trim().regex(HANDLE, "3–30 letters, numbers or underscores."),
  description: z.string().trim().max(280).default(""),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#EC5800"),
  kind: z.enum(["ministry", "movement", "leader"]),
});

const createLimit = rateLimit({ windowMs: 24 * 3600_000, limit: 3, standardHeaders: "draft-7", legacyHeaders: false });

channelsRouter.post(
  "/",
  createLimit,
  requireAuth,
  handler(async (req, res) => {
    const input = createSchema.parse(req.body);
    if ((await BroadcastModel.countDocuments({ ownerId: req.userId, deletedAt: null })) >= 3) {
      throw badRequest("You can run up to three channels.");
    }
    const check = await screen(`${input.name}\n@${input.handle}\n${input.description}`, {
      kind: "channel",
      authorId: req.userId!,
      youthAudience: true,
    });
    if (check.status === "held") throw badRequest("That channel needs different wording before it can be created.");
    const channel = await createChannel({ ...input, ownerId: req.userId! });
    const [serialized] = await serializeChannels([channel], req.userId);
    res.status(201).json({ channel: serialized });
  }),
);

/** Shared with creator applications, which create a "creator" channel. */
export async function createChannel(input: {
  name: string;
  handle: string;
  description: string;
  color: string;
  kind: "creator" | "ministry" | "movement" | "leader";
  ownerId: string;
  creatorId?: string;
}) {
  try {
    const channel = await BroadcastModel.create({
      name: input.name,
      handle: input.handle.toLowerCase(),
      handleDisplay: input.handle,
      description: input.description,
      color: input.color,
      kind: input.kind,
      ownerId: input.ownerId,
      creatorId: input.creatorId ?? null,
      followerCount: 1,
    });
    // The owner follows their own channel so it shows in their stream.
    await BroadcastFollowModel.create({ channelId: channel._id, userId: input.ownerId });
    return channel;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw conflict("That handle is taken.");
    throw err;
  }
}

/* -------------------------------------------------------------- follow ---- */

channelsRouter.post(
  "/:id/follow",
  requireAuth,
  handler(async (req, res) => {
    const c = await liveChannel(oid(req.params.id));
    const r = await BroadcastFollowModel.updateOne(
      { channelId: c._id, userId: req.userId },
      { $setOnInsert: { channelId: c._id, userId: req.userId } },
      { upsert: true },
    );
    if (r.upsertedCount) await BroadcastModel.updateOne({ _id: c._id }, { $inc: { followerCount: 1 } });
    res.status(204).end();
  }),
);

channelsRouter.delete(
  "/:id/follow",
  requireAuth,
  handler(async (req, res) => {
    const id = oid(req.params.id);
    const r = await BroadcastFollowModel.deleteOne({ channelId: id, userId: req.userId });
    if (r.deletedCount) await BroadcastModel.updateOne({ _id: id }, { $inc: { followerCount: -1 } });
    res.status(204).end();
  }),
);

/* ------------------------------------------------------------- updates ---- */

channelsRouter.get(
  "/:id/updates",
  optionalAuth,
  handler(async (req, res) => {
    const c = await liveChannel(oid(req.params.id));
    const { cursor } = z.object({ cursor: z.string().refine((v) => Types.ObjectId.isValid(v)).optional() }).parse(req.query);
    const limit = 20;
    const rows = await BroadcastUpdateModel.find({
      channelId: c._id,
      deletedAt: null,
      status: "live",
      ...(cursor ? { _id: trusted({ $lt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = rows.slice(0, limit);
    res.json({ updates: await serializeUpdates(page, req.userId), nextCursor: rows.length > limit ? String(page.at(-1)?._id) : null });
  }),
);

const mediaSchema = z.object({
  kind: z.enum(["photo", "video", "voice"]),
  url: z.url({ protocol: /^https?$/ }).max(2048),
  posterUrl: z.url({ protocol: /^https?$/ }).max(2048).nullish(),
  width: z.number().int().positive().nullish(),
  height: z.number().int().positive().nullish(),
  durationMs: z.number().int().positive().nullish(),
  alt: z.string().trim().max(300).optional(),
});

channelsRouter.post(
  "/:id/updates",
  requireAuth,
  handler(async (req, res) => {
    const c = await liveChannel(oid(req.params.id));
    if (!canPostTo(c, req.userId)) throw forbidden("Only the channel's team can post here.");
    const input = z
      .object({ body: z.string().trim().max(2000).default(""), media: z.array(mediaSchema).max(6).default([]) })
      .refine((v) => v.body || v.media.length, "Write something or add media.")
      .parse(req.body);
    if (input.media.some((m) => !isOwnMediaUrl(m.url) || (m.posterUrl && !isOwnMediaUrl(m.posterUrl)))) {
      throw badRequest("Media must be uploaded through the app.");
    }
    const check = await screenAfterPublish(input.body, {
      kind: "post",
      authorId: req.userId!,
      youthAudience: true,
      imageUrls: input.media.flatMap((m) => (m.kind === "photo" ? [m.url] : m.posterUrl ? [m.posterUrl] : [])),
    });
    const update = await BroadcastUpdateModel.create({
      channelId: c._id,
      authorId: req.userId,
      body: input.body,
      media: input.media,
      status: check.status,
    });
    await check.afterSave("update", update._id);
    if (check.status === "live") {
      await BroadcastModel.updateOne({ _id: c._id }, { $set: { lastUpdateAt: new Date() } });
      const [serialized] = await serializeUpdates([update.toObject()], undefined, true);
      emitTo(`broadcast:${c._id}`, "update", serialized);
      await enqueue("broadcast-fanout", { channelId: String(c._id), updateId: String(update._id), authorId: req.userId });
    }
    const [out] = await serializeUpdates([update.toObject()], req.userId);
    res.status(201).json({ update: out, moderation: { status: check.status } });
  }),
);

/**
 * Tells followers about a new update, in pages so a channel with many
 * followers does not hold a request open. notify() applies each person's
 * preferences and the no-push rules for minors.
 */
registerJob<{ channelId: string; updateId: string; authorId: string }>("broadcast-fanout", async ({ channelId, authorId }) => {
  const channel = await BroadcastModel.findById(channelId).select("name").lean();
  if (!channel) return;
  let after: Types.ObjectId | null = null;
  for (;;) {
    const page: { _id: Types.ObjectId; userId: Types.ObjectId }[] = await BroadcastFollowModel.find({
      channelId,
      ...(after ? { _id: trusted({ $gt: after }) } : {}),
    })
      .sort({ _id: 1 })
      .limit(500)
      .select("userId")
      .lean();
    if (!page.length) break;
    await Promise.all(
      page.map((f) =>
        notify({ userId: f.userId, type: "channel_update", actorId: authorId, channelId, text: `${channel.name} posted an update` }),
      ),
    );
    after = page.at(-1)!._id;
  }
});

/* ------------------------------------------------------------ comments ---- */

channelsRouter.get(
  "/:id/updates/:updateId/comments",
  optionalAuth,
  handler(async (req, res) => {
    const updateId = oid(req.params.updateId, "update id");
    const { cursor } = z.object({ cursor: z.string().refine((v) => Types.ObjectId.isValid(v)).optional() }).parse(req.query);
    const hidden = await hiddenFor(req.userId);
    const limit = 30;
    const rows = await BroadcastCommentModel.find({
      updateId,
      deletedAt: null,
      status: "live",
      ...(hidden.length ? { authorId: trusted({ $nin: hidden }) } : {}),
      ...(cursor ? { _id: trusted({ $gt: new Types.ObjectId(cursor) }) } : {}),
    })
      .sort({ _id: 1 })
      .limit(limit + 1)
      .lean();
    const page = rows.slice(0, limit);
    const users = await UserModel.find({ _id: trusted({ $in: page.map((r) => r.authorId) }) });
    const byId = new Map(users.map((u) => [String(u._id), publicUser(u)]));
    res.json({
      comments: page
        .map((r) => {
          const author = byId.get(String(r.authorId));
          return author ? { id: String(r._id), updateId: String(updateId), author, body: r.body, createdAt: r.createdAt.toISOString() } : null;
        })
        .filter(Boolean),
      nextCursor: rows.length > limit ? String(page.at(-1)?._id) : null,
    });
  }),
);

const commentLimit = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });

channelsRouter.post(
  "/:id/updates/:updateId/comments",
  commentLimit,
  requireAuth,
  handler(async (req, res) => {
    const channelId = oid(req.params.id);
    const update = await BroadcastUpdateModel.findOne({ _id: oid(req.params.updateId, "update id"), channelId, deletedAt: null, status: "live" });
    if (!update) throw notFound("That update is no longer here.");
    const { body } = z.object({ body: z.string().trim().min(1).max(1000) }).parse(req.body);
    const check = await screenAfterPublish(body, { kind: "comment", authorId: req.userId!, youthAudience: true });
    const comment = await BroadcastCommentModel.create({ updateId: update._id, channelId, authorId: req.userId, body, status: check.status });
    await check.afterSave("comment", comment._id);
    if (check.status === "live") {
      await BroadcastUpdateModel.updateOne({ _id: update._id }, { $inc: { commentCount: 1 } });
      void notify({ userId: update.authorId, type: "reply", actorId: req.userId, channelId, text: body.slice(0, 120) });
    }
    const me = await UserModel.findById(req.userId);
    res.status(201).json({
      comment: { id: String(comment._id), updateId: String(update._id), author: publicUser(me!), body, createdAt: comment.createdAt.toISOString() },
      moderation: { status: check.status, crisis: check.crisis },
    });
  }),
);

/* ----------------------------------------------------------- reactions ---- */

channelsRouter.post(
  "/:id/updates/:updateId/reactions",
  requireAuth,
  handler(async (req, res) => {
    const updateId = oid(req.params.updateId, "update id");
    const { type } = z.object({ type: z.enum(REACTION_TYPES) }).parse(req.body);
    const exists = await BroadcastUpdateModel.exists({ _id: updateId, channelId: oid(req.params.id), deletedAt: null, status: "live" });
    if (!exists) throw notFound("That update is no longer here.");
    const before = await BroadcastReactionModel.findOneAndUpdate(
      { updateId, userId: req.userId },
      { $set: { type } },
      { upsert: true, returnDocument: "before" },
    ).lean();
    if (before?.type !== type) {
      const inc: Record<string, number> = { [`reactionCounts.${type}`]: 1 };
      if (before) inc[`reactionCounts.${before.type}`] = -1;
      await BroadcastUpdateModel.updateOne({ _id: updateId }, { $inc: inc });
    }
    res.status(204).end();
  }),
);

channelsRouter.delete(
  "/:id/updates/:updateId/reactions",
  requireAuth,
  handler(async (req, res) => {
    const updateId = oid(req.params.updateId, "update id");
    const removed = await BroadcastReactionModel.findOneAndDelete({ updateId, userId: req.userId }).lean();
    if (removed) await BroadcastUpdateModel.updateOne({ _id: updateId }, { $inc: { [`reactionCounts.${removed.type}`]: -1 } });
    res.status(204).end();
  }),
);

/* ------------------------------------------------- moderation targets ---- */

registerTarget("channel", {
  snapshot: async (id) => {
    const c = await BroadcastModel.findOne({ _id: id }).select("ownerId name description").lean();
    return c ? { authorId: c.ownerId, text: `${c.name}\n${c.description}` } : null;
  },
  setStatus: async (id, status) => {
    await BroadcastModel.updateOne({ _id: id }, { $set: { status } });
  },
});

registerTarget("update", {
  snapshot: async (id) => {
    const u = await BroadcastUpdateModel.findOne({ _id: id }).select("authorId body").lean();
    return u ? { authorId: u.authorId, text: u.body } : null;
  },
  setStatus: async (id, status) => {
    await BroadcastUpdateModel.updateOne({ _id: id }, { $set: { status } });
  },
});

registerTarget("comment", {
  snapshot: async (id) => {
    const c = await BroadcastCommentModel.findOne({ _id: id }).select("authorId body").lean();
    return c ? { authorId: c.authorId, text: c.body } : null;
  },
  setStatus: async (id, status) => {
    await BroadcastCommentModel.updateOne({ _id: id }, { $set: { status } });
  },
});
