import { Router } from "express";
import { Types, trusted } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { badRequest, conflict, notFound } from "../../lib/errors.ts";
import { screen } from "../../lib/safety.ts";
import { CRAFTS, CreatorModel } from "../../models/creator.ts";
import { BroadcastFollowModel, BroadcastModel } from "../../models/channel.ts";
import { PostModel, type PostDoc } from "../../models/post.ts";
import { UserModel, isMinor, publicUser } from "../../models/user.ts";
import { serializePosts } from "../posts/serialize.ts";
import { createChannel } from "../channels/routes.ts";
import { findByHandle } from "../users/profile.ts";

/**
 * Creators. Contract: mobile/src/api/creators.ts.
 *
 * FAIR BOOST: a creator accepted in the last 30 days, or with under 250
 * followers, is "new". Every discovery list interleaves them so that at least
 * one slot in three goes to a new creator, and the weekly Spotlight
 * alternates between new and established. Reach should follow the work, not
 * the audience someone already has.
 */
export const creatorsRouter = Router();
/** Mounted under /users for GET /users/:handle/creator. */
export const creatorProfileRouter = Router();

const NEW_DAYS = 30;
const NEW_FOLLOWERS = 250;
const DAY = 86_400_000;

type CreatorRow = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  crafts: string[];
  tagline: string;
  links: { label?: string | null; url?: string | null }[];
  channelId: Types.ObjectId;
  verified: boolean;
  acceptedAt: Date;
};

type CreatorOut = {
  userId: string;
  user: ReturnType<typeof publicUser>;
  crafts: string[];
  tagline: string;
  links: CreatorRow["links"];
  featuredMedia: Record<string, unknown>[];
  channelId: string;
  verified: boolean;
  isNew: boolean;
  followerCount: number;
  viewerFollowing: boolean;
};

async function serializeCreators(rows: CreatorRow[], viewerId?: string): Promise<CreatorOut[]> {
  if (!rows.length) return [];
  const [users, channels, follows, works] = await Promise.all([
    UserModel.find({ _id: trusted({ $in: rows.map((r) => r.userId) }), deletedAt: null }),
    BroadcastModel.find({ _id: trusted({ $in: rows.map((r) => r.channelId) }) }).select("followerCount").lean(),
    viewerId
      ? BroadcastFollowModel.find({ userId: viewerId, channelId: trusted({ $in: rows.map((r) => r.channelId) }) }).lean()
      : Promise.resolve([]),
    // Featured works: each creator's latest showcase posts with media.
    PostModel.aggregate<{ _id: Types.ObjectId; posts: { _id: Types.ObjectId; media: Record<string, unknown>[]; format: string | null; body: string }[] }>([
      {
        $match: {
          authorId: { $in: rows.map((r) => r.userId) },
          parentId: null,
          deletedAt: null,
          status: "live",
          isAnonymous: false,
          $or: [{ format: { $ne: null } }, { "media.0": { $exists: true } }],
        },
      },
      { $sort: { _id: -1 } },
      { $group: { _id: "$authorId", posts: { $push: { _id: "$_id", media: "$media", format: "$format", body: "$body" } } } },
      { $project: { posts: { $slice: ["$posts", 6] } } },
    ]),
  ]);
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const followers = new Map(channels.map((c) => [String(c._id), c.followerCount]));
  const following = new Set(follows.map((f) => String(f.channelId)));
  const worksBy = new Map(works.map((w) => [String(w._id), w.posts]));
  const now = Date.now();

  return rows
    .map((r) => {
      const user = userById.get(String(r.userId));
      if (!user) return null;
      const followerCount = followers.get(String(r.channelId)) ?? 0;
      const featuredMedia: Record<string, unknown>[] = (worksBy.get(String(r.userId)) ?? []).map((p) =>
        p.media[0]
          ? { ...p.media[0], postId: String(p._id), format: p.format }
          : // A lyric has no media: a photo with an empty url and its first line as title.
            { kind: "photo", url: "", title: p.body.split("\n")[0]?.slice(0, 80) ?? "", postId: String(p._id), format: p.format },
      );
      return {
        userId: String(r.userId),
        user: publicUser(user),
        crafts: r.crafts,
        tagline: r.tagline,
        // Under-18 creators never show outbound links (see apply).
        links: isMinor(user) ? [] : r.links,
        featuredMedia,
        channelId: String(r.channelId),
        verified: r.verified,
        isNew: now - r.acceptedAt.getTime() < NEW_DAYS * DAY || followerCount < NEW_FOLLOWERS,
        followerCount,
        viewerFollowing: following.has(String(r.channelId)),
      };
    })
    .filter((c): c is CreatorOut => c !== null);
}

/** At least one slot in three for a new creator, order kept within each group. */
export function fairInterleave<T extends { isNew?: boolean }>(list: T[]): T[] {
  const fresh = list.filter((c) => c.isNew);
  const established = list.filter((c) => !c.isNew);
  const out: T[] = [];
  while (fresh.length || established.length) {
    for (let i = 0; i < 2 && established.length; i++) out.push(established.shift()!);
    if (fresh.length) out.push(fresh.shift()!);
    if (!established.length) out.push(...fresh.splice(0));
  }
  return out;
}

/* --------------------------------------------------------------- lists ---- */

const craftQuery = z.object({ craft: z.enum(CRAFTS).optional(), cursor: z.string().optional() });

creatorsRouter.get(
  "/",
  optionalAuth,
  handler(async (req, res) => {
    const { craft, cursor } = craftQuery.parse(req.query);
    const offset = Math.max(0, Math.min(5000, Number(cursor ?? 0) || 0));
    const limit = 20;
    const rows = await CreatorModel.find({ status: "live", ...(craft ? { crafts: craft } : {}) })
      .sort({ verified: -1, acceptedAt: -1 })
      .limit(400)
      .lean<CreatorRow[]>();
    const all = fairInterleave(await serializeCreators(rows, req.userId));
    res.json({ creators: all.slice(offset, offset + limit), nextCursor: all.length > offset + limit ? String(offset + limit) : null });
  }),
);

creatorsRouter.get(
  "/showcase",
  optionalAuth,
  handler(async (req, res) => {
    const { craft, cursor } = craftQuery.parse(req.query);
    const offset = Math.max(0, Math.min(5000, Number(cursor ?? 0) || 0));
    const limit = 20;
    const creators = await CreatorModel.find({ status: "live", ...(craft ? { crafts: craft } : {}) })
      .select("userId acceptedAt channelId")
      .lean();
    if (!creators.length) return res.json({ posts: [], nextCursor: null });
    const channels = await BroadcastModel.find({ _id: trusted({ $in: creators.map((c) => c.channelId) }) }).select("followerCount").lean();
    const followers = new Map(channels.map((c) => [String(c._id), c.followerCount]));
    const isNew = new Set(
      creators
        .filter((c) => Date.now() - c.acceptedAt.getTime() < NEW_DAYS * DAY || (followers.get(String(c.channelId)) ?? 0) < NEW_FOLLOWERS)
        .map((c) => String(c.userId)),
    );
    const posts = await PostModel.find({
      authorId: trusted({ $in: creators.map((c) => c.userId) }),
      format: trusted({ $ne: null }),
      parentId: null,
      deletedAt: null,
      status: "live",
      isAnonymous: false,
    })
      .sort({ _id: -1 })
      .limit(300);
    const ordered = fairInterleave(posts.map((p) => Object.assign(p, { isNew: isNew.has(String(p.authorId)) })));
    const page = ordered.slice(offset, offset + limit) as PostDoc[];
    res.json({ posts: await serializePosts(page, req.userId), nextCursor: ordered.length > offset + limit ? String(offset + limit) : null });
  }),
);

/**
 * This week's Spotlight. Rotates weekly through creators with at least one
 * showcase work, alternating between new and established creators.
 */
creatorsRouter.get(
  "/spotlight",
  optionalAuth,
  handler(async (req, res) => {
    const rows = await CreatorModel.find({ status: "live" }).sort({ _id: 1 }).limit(500).lean<CreatorRow[]>();
    const creators = (await serializeCreators(rows, req.userId)).filter((c) => c.featuredMedia.length > 0);
    if (!creators.length) return res.json({ spotlight: null });
    const week = Math.floor(Date.now() / (7 * DAY));
    const pool = creators.filter((c) => Boolean(c.isNew) === (week % 2 === 0));
    const list = pool.length ? pool : creators;
    const creator = list[Math.floor(week / 2) % list.length]!;
    const monday = new Date(week * 7 * DAY + 4 * DAY); // epoch week starts on a Thursday
    res.json({
      spotlight: {
        creator: { ...creator, spotlight: true },
        week: `Week of ${monday.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`,
        headline: creator.user.displayName,
        blurb: creator.tagline || `Making ${creator.crafts.join(", ")}.`,
        work: creator.featuredMedia[0] ?? null,
      },
    });
  }),
);

/* --------------------------------------------------------------- apply ---- */

const applySchema = z.object({
  crafts: z.array(z.enum(CRAFTS)).min(1).max(4),
  tagline: z.string().trim().max(140).default(""),
  links: z
    .array(z.object({ label: z.string().trim().min(1).max(30), url: z.url({ protocol: /^https$/ }).max(300) }))
    .max(4)
    .default([]),
});

creatorsRouter.post(
  "/apply",
  requireAuth,
  handler(async (req, res) => {
    const input = applySchema.parse(req.body);
    const user = await UserModel.findById(req.userId);
    if (!user) throw notFound();
    if (await CreatorModel.exists({ userId: user._id })) throw conflict("You're already a creator.");
    // Outbound links from a minor's public profile are a safeguarding risk
    // (contact off-platform); they are not accepted.
    if (isMinor(user) && input.links.length) throw badRequest("Links can be added once you're 18.");

    const check = await screen([input.tagline, ...input.links.map((l) => `${l.label} ${l.url}`)].join("\n"), {
      kind: "profile",
      authorId: req.userId!,
      youthAudience: true,
    });
    if (check.status === "held") throw badRequest("Your tagline or links need a quick change before you can apply.");

    // A free handle for the automatic channel: the user's handle, then numbered.
    let handle = user.handleDisplay;
    for (let n = 2; await BroadcastModel.exists({ handle: handle.toLowerCase() }); n++) handle = `${user.handleDisplay}${n}`;
    const channel = await createChannel({
      name: user.displayName,
      handle,
      description: input.tagline,
      color: "#EC5800",
      kind: "creator",
      ownerId: req.userId!,
      creatorId: req.userId!,
    });
    const creator = await CreatorModel.create({ userId: user._id, ...input, channelId: channel._id });
    const [out] = await serializeCreators([creator.toObject() as CreatorRow], req.userId);
    res.status(201).json({ creator: out });
  }),
);

creatorProfileRouter.get(
  "/:handle/creator",
  optionalAuth,
  handler(async (req, res) => {
    const user = await findByHandle(String(req.params.handle));
    const row = await CreatorModel.findOne({ userId: user.id, status: "live" }).lean<CreatorRow>();
    if (!row) throw notFound("They aren't a creator.");
    const [creator] = await serializeCreators([row], req.userId);
    if (!creator) throw notFound("They aren't a creator.");
    res.json({ creator });
  }),
);
