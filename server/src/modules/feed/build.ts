import { Types, trusted } from "mongoose";
import { PostModel } from "../../models/post.ts";
import { UserModel } from "../../models/user.ts";
import { FollowModel } from "../../models/follow.ts";
import { BlockModel } from "../../models/block.ts";
import { InteractionModel, ViewModel, type InteractionType } from "../../models/interaction.ts";
import { TasteModel } from "../../models/taste.ts";
import { FeedSessionModel } from "../../models/feed-session.ts";
import { PostFeedbackModel } from "../../models/reaction.ts";
import { MutedTopicModel } from "../../models/safety.ts";
import {
  DAY,
  HEAT_HALF_LIFE,
  HOUR,
  TASTE_HALF_LIFE,
  decay,
  conversation,
  quality,
  readWeight,
  reasonFor,
  sampleQuality,
  score,
  squash,
  type Decaying,
  type Features,
  type PostStats,
  type Source,
} from "./score.ts";
import { COLD_START_MIX, DEFAULT_MIX, rerank, type Bucket, type Ranked } from "./rerank.ts";
import { userIdOfSubject } from "./subject.ts";

/**
 * Builds a ranked "For you" feed for one subject and stores it as a session.
 *
 *   candidates  → six sources, a few hundred posts
 *   filter      → blocked, suspended, already seen, "see less"
 *   score       → features + logistic model (score.ts)
 *   re-rank     → variety and quotas (rerank.ts)
 *
 * Each source is one or two indexed queries; the whole build is a dozen
 * round-trips run mostly in parallel, then pure computation.
 */

/** How far back the feed looks. Older posts surface through Explore/search. */
const WINDOW = 14 * DAY;
const SESSION_SIZE = 300;
const POSITIVE: InteractionType[] = ["open", "like", "save", "share", "reply", "react", "vote", "see_more", "follow"];

type Candidate = {
  id: string;
  sources: Set<Source>;
  networkLikes: number;
  similar: number;
};

type Lean = {
  _id: Types.ObjectId;
  authorId: Types.ObjectId;
  isAnonymous: boolean;
  kind: string;
  topic: string | null;
  topicKey: string | null;
  media: unknown[];
  likeCount: number;
  replyCount: number;
  stats: PostStats;
  createdAt: Date;
};

function add(map: Map<string, Candidate>, id: string, source: Source, extra?: Partial<Candidate>) {
  const c = map.get(id) ?? { id, sources: new Set<Source>(), networkLikes: 0, similar: 0 };
  c.sources.add(source);
  if (extra?.networkLikes) c.networkLikes = Math.max(c.networkLikes, extra.networkLikes);
  if (extra?.similar) c.similar = Math.max(c.similar, extra.similar);
  map.set(id, c);
}

/**
 * Posts that are eligible at all: top-level, live, recent, not by hidden
 * authors, and not already seen or served. Excluding seen posts inside the
 * query matters: a source that sorts by heat would otherwise keep returning
 * the same top posts the person has already scrolled past, and come back
 * empty after the filter.
 */
function eligible(since: Date, hidden: Types.ObjectId[], exclude: Types.ObjectId[], muted: string[]) {
  return {
    ...(muted.length ? { topicKey: trusted({ $nin: muted }) } : {}),
    parentId: null,
    deletedAt: null,
    status: "live",
    // A video still processing (or failed) is visible only to its author.
    "media.status": trusted({ $nin: ["processing", "failed"] }),
    createdAt: trusted({ $gte: since }),
    ...(hidden.length ? { authorId: trusted({ $nin: hidden }) } : {}),
    ...(exclude.length ? { _id: trusted({ $nin: exclude }) } : {}),
  };
}

async function hiddenAuthors(userId: string | null) {
  if (!userId) return [];
  const rows = await BlockModel.find({ $or: [{ blockerId: userId }, { blockedId: userId }] }).lean();
  return rows.map((b) => (String(b.blockerId) === userId ? b.blockedId : b.blockerId));
}

/* ---------------------------------------------------------- sources ---- */

async function fromFollowing(followees: Types.ObjectId[], base: object) {
  if (!followees.length) return [];
  return PostModel.find({ ...base, authorId: trusted({ $in: followees }), isAnonymous: false })
    .sort({ _id: -1 })
    .limit(150)
    .select("_id")
    .lean();
}

async function fromInterests(topics: string[], base: object) {
  const lists = await Promise.all(
    topics.map((topicKey) =>
      PostModel.find({ ...base, topicKey })
        .sort({ "stats.heat": -1 })
        .limit(40)
        .select("_id")
        .lean(),
    ),
  );
  return lists.flat();
}

async function fromTrending(base: object, limit: number) {
  return PostModel.find(base).sort({ "stats.heat": -1 }).limit(limit).select("_id").lean();
}

/** Posts people you follow engaged with, counted by how many of them did. */
async function fromNetwork(followees: Types.ObjectId[], since: Date) {
  if (!followees.length) return [];
  return InteractionModel.aggregate<{ _id: Types.ObjectId; n: number }>([
    {
      $match: {
        subject: { $in: followees.map((id) => `u:${String(id)}`) },
        type: { $in: ["like", "save", "share", "reply", "react"] },
        at: { $gte: since },
      },
    },
    { $group: { _id: "$postId", people: { $addToSet: "$subject" } } },
    { $project: { n: { $size: "$people" } } },
    { $sort: { n: -1 } },
    { $limit: 150 },
  ]);
}

/**
 * Item-to-item collaborative filtering, the classic "people who liked this
 * also liked". Three hops:
 *   1. the subject's recent positive engagements (seeds),
 *   2. other people who engaged with the same posts, ranked by overlap,
 *   3. what those people engaged with, weighted by how similar they are.
 */
async function fromSimilar(subject: string, since: Date) {
  const seedFilter = {
    subject,
    type: trusted({ $in: POSITIVE }),
    at: trusted({ $gte: new Date(Date.now() - 30 * DAY) }),
  };
  const seeds = await InteractionModel.find(seedFilter)
    .sort({ at: -1 })
    .limit(30)
    .select("postId")
    .lean();
  const seedIds = [...new Set(seeds.map((s) => String(s.postId)))].map((id) => new Types.ObjectId(id));
  if (!seedIds.length) return [];

  const neighbours = await InteractionModel.aggregate<{ _id: string; overlap: number }>([
    { $match: { postId: { $in: seedIds }, subject: { $ne: subject }, type: { $in: POSITIVE } } },
    { $group: { _id: "$subject", posts: { $addToSet: "$postId" } } },
    { $project: { overlap: { $size: "$posts" } } },
    { $sort: { overlap: -1 } },
    { $limit: 100 },
  ]);
  if (!neighbours.length) return [];
  const similarity = new Map(neighbours.map((n) => [n._id, n.overlap]));

  const rows = await InteractionModel.aggregate<{ _id: Types.ObjectId; subjects: string[]; weight: number }>([
    {
      $match: {
        subject: { $in: [...similarity.keys()] },
        postId: { $nin: seedIds },
        type: { $in: POSITIVE },
        at: { $gte: since },
      },
    },
    { $group: { _id: "$postId", subjects: { $addToSet: "$subject" }, weight: { $sum: "$weight" } } },
    { $sort: { weight: -1 } },
    { $limit: 300 },
  ]);
  return rows
    .map((r) => ({
      _id: r._id,
      // Sum of neighbour similarity, so a post liked by your closest match
      // counts for more than one liked by a stranger with one overlap.
      strength: r.subjects.reduce((sum, s) => sum + (similarity.get(s) ?? 0), 0),
    }))
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 150);
}

/**
 * New posts that have barely been shown. These are ranked with a Thompson
 * draw of their quality, so each gets a fair first audience and the ones
 * people respond to graduate into trending on their own.
 */
async function fromFresh(hidden: Types.ObjectId[], exclude: Types.ObjectId[]) {
  return PostModel.aggregate<{ _id: Types.ObjectId }>([
    {
      $match: {
        parentId: null,
        deletedAt: null,
        status: "live",
        "media.status": { $nin: ["processing", "failed"] },
        createdAt: { $gte: new Date(Date.now() - 2 * DAY) },
        "stats.impressions": { $lt: 150 },
        ...(hidden.length ? { authorId: { $nin: hidden } } : {}),
        ...(exclude.length ? { _id: { $nin: exclude } } : {}),
      },
    },
    { $sample: { size: 60 } },
    { $project: { _id: 1 } },
  ]);
}

/** Posts the editorial team featured. Anchors new members' feeds. */
async function fromEditorial(base: object) {
  const { createdAt: _recentOnly, ...rest } = base as Record<string, unknown>;
  return PostModel.find({ ...rest, featuredAt: trusted({ $gte: new Date(Date.now() - 30 * DAY) }) })
    .sort({ featuredAt: -1 })
    .limit(60)
    .select("_id")
    .lean();
}

const BUCKET_OF: Record<Source, Bucket> = {
  following: "community",
  network: "community",
  editorial: "editorial",
  similar: "interest",
  interest: "interest",
  trending: "discovery",
  fresh: "discovery",
};

/* ------------------------------------------------------------- build ---- */

export type BuiltItem = { postId: string; source: Source; score: number; reason: string | null };

/**
 * `relaxed`: a second pass for when nothing new is left (a young community, or
 * a long session). Recently served and seen-but-ignored posts may come back;
 * anything hidden with "see less" or already engaged with still never does.
 */
export async function buildFeed(subject: string | null, opts: { relaxed?: boolean } = {}): Promise<BuiltItem[]> {
  const now = Date.now();
  const userId = subject ? userIdOfSubject(subject) : null;
  const since = new Date(now - WINDOW);

  const [hidden, follows, taste, views, recentSessions, lessFeedback, mutedRows, viewer] = await Promise.all([
    hiddenAuthors(userId),
    userId ? FollowModel.find({ followerId: userId }).select("followeeId").lean() : [],
    subject ? TasteModel.findOne({ subject }).lean() : null,
    subject
      ? ViewModel.find({ subject, lastAt: trusted({ $gte: new Date(now - 3 * DAY) }) })
          .sort({ lastAt: -1 })
          .limit(3000)
          .select("postId impressions engaged")
          .lean()
      : [],
    subject
      ? FeedSessionModel.find({ subject, createdAt: trusted({ $gte: new Date(now - 2 * HOUR) }) })
          .select("items.postId servedUpTo")
          .lean()
      : [],
    subject ? PostFeedbackModel.find({ subject, signal: "less" }).select("postId").lean() : [],
    userId ? MutedTopicModel.find({ userId }).select("topicKey").lean() : [],
    userId ? UserModel.findById(userId).select("interests feed birthYear").lean() : null,
  ]);
  // Personalisation off: nothing learned from behaviour is used; the feed
  // ranks by follows, chosen interests, quality and recency. (Under-18s'
  // profiles hold only explicit signals already — see signals.ts.)
  const personalized = viewer?.feed?.personalized !== false;
  const chosen = new Set(viewer?.interests ?? []);
  const muted = mutedRows.map((m) => m.topicKey);

  const followees = follows.map((f) => f.followeeId);
  const followSet = new Set(followees.map(String));

  // Never again: anything the subject said "see less" to, already engaged
  // with, or was served in the last couple of hours. Seen-but-ignored posts
  // are excluded at retrieval too, and only let back in if the pool runs dry.
  const less = new Set(lessFeedback.map((f) => String(f.postId)));
  const served = new Set(
    recentSessions.flatMap((s) => s.items.slice(0, s.servedUpTo ?? 0).map((i) => String(i.postId))),
  );
  const viewed = new Map(views.map((v) => [String(v.postId), v]));
  const excludeIds = [...new Set(opts.relaxed ? [...less, ...views.filter((v) => v.engaged).map((v) => String(v.postId))] : [...less, ...served, ...viewed.keys()])]
    .slice(0, 4000)
    .map((id) => new Types.ObjectId(id));
  const base = eligible(since, hidden, excludeIds, muted);

  const learned = personalized ? taste : null;
  const topicMap = new Map(Object.entries((learned?.topics ?? {}) as Record<string, Decaying>));
  const authorMap = new Map(Object.entries((learned?.authors ?? {}) as Record<string, Decaying>));
  const kindMap = new Map(Object.entries((learned?.kinds ?? {}) as Record<string, Decaying>));
  const coldStart = (learned?.signals ?? 0) < 5 && followees.length === 0;

  // Chosen interests first, then the strongest learned ones.
  const topTopics = [
    ...new Set([
      ...chosen,
      ...[...topicMap.entries()]
        .map(([key, value]) => [key, readWeight(value, now)] as const)
        .filter(([, w]) => w > 0.3)
        .sort((a, b) => b[1] - a[1])
        .map(([key]) => key),
    ]),
  ].slice(0, 8);

  const [following, interests, trending, network, similar, fresh, editorial] = await Promise.all([
    fromFollowing(followees, base),
    fromInterests(topTopics, base),
    fromTrending(base, coldStart ? 150 : 80),
    fromNetwork(followees, new Date(now - 3 * DAY)),
    subject && personalized ? fromSimilar(subject, since) : [],
    fromFresh(hidden, excludeIds),
    fromEditorial(base),
  ]);

  const candidates = new Map<string, Candidate>();
  for (const p of following) add(candidates, String(p._id), "following");
  for (const p of interests) add(candidates, String(p._id), "interest");
  for (const p of network) add(candidates, String(p._id), "network", { networkLikes: p.n });
  for (const p of similar) add(candidates, String(p._id), "similar", { similar: p.strength });
  for (const p of trending) add(candidates, String(p._id), "trending");
  for (const p of fresh) add(candidates, String(p._id), "fresh");
  for (const p of editorial) add(candidates, String(p._id), "editorial");

  // Sources that do not go through `base` (network, similar, fresh) are
  // filtered here.
  for (const id of [...candidates.keys()]) {
    const view = viewed.get(id);
    if (less.has(id) || view?.engaged || (!opts.relaxed && served.has(id))) candidates.delete(id);
  }
  const unseen = [...candidates.keys()].filter((id) => !viewed.has(id));
  if (unseen.length >= 60) for (const id of candidates.keys()) if (viewed.has(id)) candidates.delete(id);

  if (candidates.size === 0) return [];

  const posts = await PostModel.find({
    _id: trusted({ $in: [...candidates.keys()].map((id) => new Types.ObjectId(id)) }),
    deletedAt: null,
    status: "live",
    "media.status": trusted({ $nin: ["processing", "failed"] }),
  })
    .select("authorId isAnonymous kind topic topicKey media likeCount replyCount stats createdAt featuredAt")
    .lean<(Lean & { featuredAt: Date | null })[]>();

  const authorIds = [...new Set(posts.map((p) => String(p.authorId)))];
  const authors = await UserModel.find({ _id: trusted({ $in: authorIds.map((id) => new Types.ObjectId(id)) }) })
    .select("displayName standing deletedAt")
    .lean();
  const authorById = new Map(authors.map((a) => [String(a._id), a]));

  // Co-engagement strength is a raw sum that grows with the size of the
  // community; scale it to 0–1 against this build's strongest candidate so it
  // means the same thing at 100 users and at 100,000.
  const maxSimilar = Math.max(1, ...[...candidates.values()].map((c) => c.similar));
  const maxNetwork = Math.max(1, ...[...candidates.values()].map((c) => c.networkLikes));

  const ranked: (Ranked & { reason: string | null; primary: Source })[] = [];
  for (const post of posts) {
    const id = String(post._id);
    const c = candidates.get(id)!;
    const authorId = String(post.authorId);
    const author = authorById.get(authorId);
    if (!author || author.deletedAt || author.standing?.state === "suspended") continue;
    // Sources outside `base` (network, similar, fresh) can still bring a muted topic.
    if (post.topicKey && muted.includes(post.topicKey)) continue;
    if (userId && authorId === userId) continue;

    // Anonymous posts are ranked without anything that would reveal who wrote
    // them: no follow bonus, no author affinity, and no reason that names or
    // implies the author. Otherwise "You follow Ada" under an anonymous post
    // would undo the anonymity the author chose.
    const anon = post.isAnonymous;
    const stats = { ...post.stats, heatAt: post.stats?.heatAt ?? post.createdAt } as PostStats;
    const evidence = { likes: post.likeCount, replies: post.replyCount, stats };
    const thin = (stats.viewers ?? 0) < 30;

    const features: Features = {
      author: anon ? 0 : squash(readWeight(authorMap.get(authorId), now)),
      topic: post.topicKey ? squash(readWeight(topicMap.get(post.topicKey), now)) : 0,
      kind: squash(readWeight(kindMap.get(post.kind), now)),
      explicitTopic: Boolean(post.topicKey && chosen.has(post.topicKey)),
      follows: !anon && followSet.has(authorId),
      networkLikes: c.networkLikes / maxNetwork,
      similar: c.similar / maxSimilar,
      quality: thin ? sampleQuality(evidence) : quality(evidence),
      conversation: conversation(evidence),
      ageMs: now - post.createdAt.getTime(),
      editorial: Boolean(post.featuredAt),
      seen: viewed.has(id),
      limited: author.standing?.state === "limited" || author.standing?.state === "warned",
    };

    // The source shown as the reason: the most personal one that applies.
    const order: Source[] = ["following", "network", "editorial", "similar", "interest", "trending", "fresh"];
    const primary = order.find((s) => c.sources.has(s) && !(anon && s === "following")) ?? "trending";

    ranked.push({
      id,
      authorId,
      topic: post.topicKey,
      kind: post.kind,
      source: primary,
      bucket: BUCKET_OF[primary],
      primary,
      score: score(features),
      reason: reasonFor(primary, features, {
        authorName: anon ? null : author.displayName,
        topic: post.topic,
        networkCount: c.networkLikes,
      }),
    });
  }

  return rerank(ranked, { mix: coldStart ? COLD_START_MIX : DEFAULT_MIX, limit: SESSION_SIZE })
    .map((r) => ({ postId: r.id, source: r.primary, score: Number(r.score.toFixed(5)), reason: r.reason }));
}

/** Builds and stores a session; returns its id and items. */
/** Below this many ranked posts, a session is topped up with older ones. */
const BACKFILL_BELOW = 40;

/**
 * The newest posts of any age that aren't already in `have`: what tops up a
 * thin feed. The ranked feed only looks at the last two weeks and skips what
 * you've seen, engaged with or written, so in a young community it can run
 * dry; this keeps the screen from ever being blank. Hidden authors, muted
 * topics and "see less" still apply. Your own posts come last, and only when
 * there is nothing else at all.
 */
async function backfill(subject: string | null, have: BuiltItem[]): Promise<BuiltItem[]> {
  const userId = subject ? userIdOfSubject(subject) : null;
  const [hidden, less, muted] = await Promise.all([
    hiddenAuthors(userId),
    subject ? PostFeedbackModel.find({ subject, signal: "less" }).select("postId").lean() : [],
    userId ? MutedTopicModel.find({ userId }).select("topicKey").lean() : [],
  ]);
  const exclude = [...have.map((i) => new Types.ObjectId(i.postId)), ...less.map((f) => f.postId)];
  const query = eligible(new Date(0), hidden, exclude, muted.map((m) => m.topicKey));

  const newest = (filter: object) =>
    PostModel.find(filter).sort({ _id: -1 }).limit(SESSION_SIZE).select("authorId").lean();
  let posts = await newest(userId ? { ...query, authorId: trusted({ ...((query as { authorId?: object }).authorId ?? {}), $ne: new Types.ObjectId(userId) }) } : query);
  if (!posts.length && !have.length) posts = await newest(query);

  // Never from a suspended or deleted account.
  const authorIds = [...new Set(posts.map((p) => String(p.authorId)))].map((id) => new Types.ObjectId(id));
  const gone = new Set(
    (await UserModel.find({ _id: trusted({ $in: authorIds }), $or: [{ deletedAt: trusted({ $ne: null }) }, { "standing.state": "suspended" }] }).select("_id").lean()).map((u) => String(u._id)),
  );
  return posts
    .filter((p) => !gone.has(String(p.authorId)))
    .map((p) => ({ postId: String(p._id), source: "fresh" as Source, score: 0, reason: null }));
}

export async function createSession(subject: string | null) {
  let items = await buildFeed(subject);
  // Nothing new left: offer recent posts again rather than an empty screen.
  if (items.length === 0) items = await buildFeed(subject, { relaxed: true });
  // Still thin (a young community, or someone who's seen it all): top up
  // with older posts, newest first, after the ranked ones.
  if (items.length < BACKFILL_BELOW) items = [...items, ...(await backfill(subject, items))].slice(0, SESSION_SIZE);
  // Written straight to the collection: the session is never edited, and
  // building and change-tracking 300 Mongoose sub-documents for it was a large
  // share of the cost of opening the feed under load. Same fields as the schema.
  const _id = new Types.ObjectId();
  await FeedSessionModel.collection.insertOne({
    _id,
    subject: subject ?? "anon",
    items: items.map((i) => ({ postId: new Types.ObjectId(i.postId), source: i.source, score: i.score, reason: i.reason ?? null })),
    servedUpTo: 0,
    createdAt: new Date(),
  });
  return { id: String(_id), items };
}

/** Records that a session has been served up to `upTo` items. Only ever moves forward. */
export async function markServed(sessionId: string, upTo: number) {
  await FeedSessionModel.updateOne(
    { _id: sessionId, servedUpTo: trusted({ $lt: upTo }) },
    { $set: { servedUpTo: upTo } },
  );
}

/** Re-bases every recently active post's heat to now. Run every few minutes. */
export async function rebaseHeat() {
  const now = new Date();
  await PostModel.updateMany(
    { "stats.heat": trusted({ $gt: 0.01 }), createdAt: trusted({ $gte: new Date(now.getTime() - WINDOW) }) },
    [
      {
        $set: {
          "stats.heat": {
            $multiply: [
              "$stats.heat",
              { $pow: [2, { $divide: [{ $subtract: ["$stats.heatAt", now] }, HEAT_HALF_LIFE] }] },
            ],
          },
          "stats.heatAt": now,
        },
      },
    ],
    { updatePipeline: true },
  );
}

export { TASTE_HALF_LIFE };
