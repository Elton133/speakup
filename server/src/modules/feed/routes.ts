import { Router, type Request } from "express";
import { Types, trusted } from "mongoose";
import rateLimit from "../../lib/rate-limit.ts";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { badRequest, forbidden } from "../../lib/errors.ts";
import { PostModel, topicKeyOf, type PostDoc } from "../../models/post.ts";
import { UserModel } from "../../models/user.ts";
import { TasteModel } from "../../models/taste.ts";
import { FollowModel } from "../../models/follow.ts";
import { BlockModel } from "../../models/block.ts";
import { FeedSessionModel } from "../../models/feed-session.ts";
import { INTERACTION_TYPES, InteractionModel } from "../../models/interaction.ts";
import { serializePosts } from "../posts/serialize.ts";
import { createSession, markServed } from "./build.ts";
import { forgetLearnCache, recordSignal, recordViews } from "./signals.ts";
import { feedHealth } from "./metrics.ts";
import { subjectOf } from "./subject.ts";

/**
 * Feeds and the event stream that trains them. Shared by the app and the
 * website: both send `Authorization` when signed in and `X-Device-Id` always.
 *
 *   GET  /feed                 For you (ranked).   ?cursor&limit
 *   GET  /feed/following       People you follow, newest first.
 *   POST /events               Batched impressions, dwell and client-only signals.
 */
export const feedRouter = Router();

const pageSchema = z.object({
  cursor: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/** `<sessionId>.<offset>` — opaque to clients. */
function parseCursor(cursor: string | undefined) {
  if (!cursor) return null;
  const [id, offset] = cursor.split(".");
  const n = Number(offset);
  if (!id || !Types.ObjectId.isValid(id) || !Number.isInteger(n) || n < 0 || n > 10_000) {
    throw badRequest("Invalid cursor.");
  }
  return { id, offset: n };
}

/**
 * One page of the ranked feed. Exported so `/posts/feed` (what the app calls
 * today) serves the same thing.
 */
export async function forYouPage(req: Request) {
  const { cursor, limit } = pageSchema.parse(req.query);
  const subject = subjectOf(req);
  const parsed = parseCursor(cursor);

  let sessionId: string;
  let items: { postId: string; source: string; reason: string | null }[];
  let offset = 0;

  const stored = parsed
    ? await FeedSessionModel.findOne({ _id: parsed.id, subject: subject ?? "anon" }).lean()
    : null;
  if (stored && parsed) {
    sessionId = String(stored._id);
    items = stored.items.map((i) => ({ postId: String(i.postId), source: i.source, reason: i.reason ?? null }));
    offset = parsed.offset;
  } else {
    // No cursor, or the session expired mid-scroll: build a fresh one. It
    // leaves out what recent sessions served, so the scroll continues rather
    // than restarting.
    const session = await createSession(subject);
    sessionId = session.id;
    items = session.items;
  }

  const slice = items.slice(offset, offset + limit);
  const docs = await PostModel.find({
    _id: trusted({ $in: slice.map((i) => new Types.ObjectId(i.postId)) }),
    deletedAt: null,
    status: "live",
  });
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  // Keep ranked order; drop anything deleted since the session was built.
  const ordered = slice.map((i) => byId.get(i.postId)).filter(Boolean) as PostDoc[];
  const serialized = await serializePosts(ordered, req.userId);
  const meta = new Map(slice.map((i, n) => [i.postId, { ...i, position: offset + n }]));

  const next = offset + limit;
  await markServed(sessionId, Math.min(next, items.length));
  return {
    posts: serialized.map((p) => {
      const m = meta.get(p.id);
      // `rank` is echoed back in /events so outcomes can be tied to the
      // source and slot that produced them.
      return { ...p, reason: m?.reason ?? null, rank: m ? { source: m.source, position: m.position, session: sessionId } : null };
    }),
    // A null cursor means "you're caught up": the app shows its end-of-feed
    // card instead of scrolling forever.
    nextCursor: next < items.length ? `${sessionId}.${next}` : null,
  };
}

feedRouter.get(
  "/",
  optionalAuth,
  handler(async (req, res) => {
    res.json(await forYouPage(req));
  }),
);

/** The chronological alternative. Always available: no one is forced into a ranked feed. */
feedRouter.get(
  "/following",
  requireAuth,
  handler(async (req, res) => {
    const query = z
      .object({
        cursor: z.string().refine((v) => Types.ObjectId.isValid(v)).optional(),
        limit: z.coerce.number().int().min(1).max(50).default(20),
      })
      .parse(req.query);
    const viewerId = req.userId!;
    const [follows, blocks] = await Promise.all([
      FollowModel.find({ followerId: viewerId }).select("followeeId").lean(),
      BlockModel.find({ $or: [{ blockerId: viewerId }, { blockedId: viewerId }] }).lean(),
    ]);
    const hidden = blocks.map((b) => (String(b.blockerId) === viewerId ? b.blockedId : b.blockerId));
    const posts = await PostModel.find({
      authorId: trusted({ $in: [...follows.map((f) => f.followeeId), new Types.ObjectId(viewerId)], $nin: hidden }),
      parentId: null,
      deletedAt: null,
      // Your own held posts show in your following feed; nobody else's do.
      $and: [{ $or: [{ status: "live" }, { authorId: viewerId }] }],
      // Anonymous posts never appear under "people you follow" — that list
      // would attribute them.
      $or: [{ isAnonymous: false }, { authorId: viewerId }],
      ...(query.cursor ? { _id: trusted({ $lt: new Types.ObjectId(query.cursor) }) } : {}),
    })
      .sort({ _id: -1 })
      .limit(query.limit + 1);
    const page = posts.slice(0, query.limit);
    res.json({
      posts: await serializePosts(page, viewerId),
      nextCursor: posts.length > query.limit ? String(page.at(-1)?._id) : null,
    });
  }),
);

/* -------------------------------------------------------------- events ---- */

/**
 * Signals only the client can see. Likes, saves, replies, votes, reactions and
 * feedback are recorded by their own endpoints, so they are not accepted here
 * — accepting them twice would let a client inflate them.
 */
const CLIENT_SIGNALS = ["open", "share", "profile_tap"] as const satisfies readonly (typeof INTERACTION_TYPES)[number][];

const eventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("view"),
    postId: z.string().refine((v) => Types.ObjectId.isValid(v)),
    dwellMs: z.number().int().min(0).max(600_000),
  }),
  z.object({
    type: z.enum(CLIENT_SIGNALS),
    postId: z.string().refine((v) => Types.ObjectId.isValid(v)),
    source: z.string().max(20).optional(),
    position: z.number().int().min(0).max(10_000).optional(),
  }),
]);

const eventsSchema = z.object({ events: z.array(eventSchema).min(1).max(100) });

const eventsLimit = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

feedRouter.post(
  "/events",
  eventsLimit,
  optionalAuth,
  handler(async (req, res) => {
    const subject = subjectOf(req);
    const { events } = eventsSchema.parse(req.body);
    // Accepted and dropped without a subject: there is nowhere to learn into.
    if (!subject) return res.status(202).end();

    // Collapse repeats in one batch: the client may report a post twice as it
    // scrolls back past it; that is one longer view, not two.
    const dwell = new Map<string, number>();
    const signals: { type: (typeof CLIENT_SIGNALS)[number]; postId: string; source?: string; position?: number }[] = [];
    const seen = new Set<string>();
    for (const e of events) {
      if (e.type === "view") dwell.set(e.postId, (dwell.get(e.postId) ?? 0) + e.dwellMs);
      else if (!seen.has(`${e.type}:${e.postId}`)) {
        seen.add(`${e.type}:${e.postId}`);
        signals.push(e);
      }
    }

    // Answer first; learning happens after the response so scrolling never
    // waits on it.
    res.status(202).end();
    await recordViews([...dwell].map(([postId, dwellMs]) => ({ subject, postId, dwellMs })));
    for (const s of signals) {
      await recordSignal({ subject, postId: s.postId, type: s.type, source: s.source ?? null, position: s.position ?? null });
    }
  }),
);

/* ------------------------------------------------------------ controls ---- */

/**
 * The person's control over their feed. The algorithm assists; it does not
 * silently decide.
 *
 *   GET   /feed/settings                 → { personalized, interests }
 *   PATCH /feed/settings { personalized } → 204
 *   PUT   /feed/interests { topics }      → 204   (onboarding and settings)
 *   POST  /feed/reset                     → 204   (forget everything learned)
 */
feedRouter.get(
  "/settings",
  requireAuth,
  handler(async (req, res) => {
    const user = await UserModel.findById(req.userId).select("feed interests").lean();
    res.json({ personalized: user?.feed?.personalized !== false, interests: user?.interests ?? [] });
  }),
);

feedRouter.patch(
  "/settings",
  requireAuth,
  handler(async (req, res) => {
    const { personalized } = z.object({ personalized: z.boolean() }).parse(req.body);
    await UserModel.updateOne({ _id: req.userId }, { $set: { "feed.personalized": personalized } });
    forgetLearnCache(`u:${req.userId}`);
    res.status(204).end();
  }),
);

feedRouter.put(
  "/interests",
  requireAuth,
  handler(async (req, res) => {
    const { topics } = z.object({ topics: z.array(z.string().trim().min(1).max(40)).max(12) }).parse(req.body);
    const keys = [...new Set(topics.map((t) => topicKeyOf(t)).filter((t): t is string => Boolean(t)))];
    await UserModel.updateOne({ _id: req.userId }, { $set: { interests: keys } });
    res.status(204).end();
  }),
);

/**
 * Start over. Everything the feed learned is forgotten: the taste profile and
 * the behavioural log it was built from. Reports stay (they are safety
 * records, not preferences), and so do "see less" choices — the person asked
 * not to see those posts and a reset should not bring them back.
 */
feedRouter.post(
  "/reset",
  requireAuth,
  handler(async (req, res) => {
    const subject = `u:${req.userId}`;
    await Promise.all([
      TasteModel.deleteOne({ subject }),
      InteractionModel.deleteMany({ subject, type: trusted({ $ne: "report" }) }),
      FeedSessionModel.deleteMany({ subject }),
    ]);
    forgetLearnCache(subject);
    res.status(204).end();
  }),
);

/* ----------------------------------------------------------- editorial ---- */

async function requireStaff(req: Request) {
  const user = await UserModel.findById(req.userId).select("role").lean();
  if (!user || (user.role !== "moderator" && user.role !== "admin")) throw forbidden();
}

/** Staff feature a post as an editorial pick (or un-feature it). */
feedRouter.post(
  "/editorial/:postId",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    if (!Types.ObjectId.isValid(String(req.params.postId))) throw badRequest("Invalid id.");
    const updated = await PostModel.updateOne(
      { _id: req.params.postId, deletedAt: null, status: "live", parentId: null },
      { $set: { featuredAt: new Date(), featuredBy: req.userId } },
    );
    if (!updated.matchedCount) throw badRequest("Only live, top-level posts can be featured.");
    res.status(204).end();
  }),
);

feedRouter.delete(
  "/editorial/:postId",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    if (!Types.ObjectId.isValid(String(req.params.postId))) throw badRequest("Invalid id.");
    await PostModel.updateOne({ _id: req.params.postId }, { $set: { featuredAt: null, featuredBy: null } });
    res.status(204).end();
  }),
);

/** How well the feed is serving people. Staff only; see metrics.ts. */
feedRouter.get(
  "/metrics",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const { days } = z.object({ days: z.coerce.number().int().min(1).max(90).default(7) }).parse(req.query);
    res.json(await feedHealth(days));
  }),
);
