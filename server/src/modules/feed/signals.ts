import { Types, trusted } from "mongoose";
import { InteractionModel, ViewModel, type InteractionType } from "../../models/interaction.ts";
import { PostModel, topicKeyOf } from "../../models/post.ts";
import { TasteModel } from "../../models/taste.ts";
import { logger } from "../../lib/logger.ts";
import { UserModel, isMinor } from "../../models/user.ts";
import { userIdOfSubject } from "./subject.ts";
import {
  EXPLICIT_SIGNALS,
  HEAT_HALF_LIFE,
  SIGNAL_WEIGHT,
  splitFor,
  TASTE_HALF_LIFE,
  bump,
  decay,
  dwellDelta,
  expectedDwellMs,
  isRealView,
  type Decaying,
} from "./score.ts";

/**
 * Turning what people do into what the feed knows. Every write path that
 * matters to ranking (like, save, reply, share, view, see less...) ends here.
 *
 * Nothing in this file may fail a user's request: a like must succeed even if
 * the taste update behind it does not. Callers use `recordSignal`, which logs
 * and swallows its own errors.
 */

type PostLike = {
  _id: Types.ObjectId;
  authorId: Types.ObjectId;
  topic?: string | null;
  topicKey?: string | null;
  kind: string;
  body?: string | null;
  media?: { kind: string; durationMs?: number | null }[];
};

/** Most keys kept per affinity map. The weakest are dropped past this. */
const MAX_KEYS = 150;

/** Heat each signal adds to a post's trending momentum. */
const HEAT: Partial<Record<InteractionType | "view", number>> = {
  view: 0.2,
  open: 0.5,
  like: 1,
  save: 2,
  share: 3,
  reply: 2.5,
  react: 1.2,
  vote: 0.8,
  see_more: 1,
  see_less: -2,
  report: -5,
};

/** Which post stats counter each signal moves, and by how much. */
const STAT: Partial<Record<InteractionType, [string, number]>> = {
  open: ["stats.opens", 1],
  save: ["stats.saves", 1],
  unsave: ["stats.saves", -1],
  share: ["stats.shares", 1],
  see_more: ["stats.seeMore", 1],
  see_less: ["stats.seeLess", 1],
  report: ["stats.reports", 1],
};

/**
 * Whether behaviour (dwell, likes, saves...) may shape this subject's taste.
 * No for under-18s — the app does not build behavioural profiles of minors;
 * their feed comes from interests they chose and accounts they follow — and no
 * for anyone who turned personalisation off. Cached briefly per subject.
 */
const learnCache = new Map<string, { implicit: boolean; until: number }>();
export async function mayLearnImplicitly(subject: string) {
  const userId = userIdOfSubject(subject);
  if (!userId) return true;
  const cached = learnCache.get(subject);
  if (cached && cached.until > Date.now()) return cached.implicit;
  const user = await UserModel.findById(userId).select("birthYear feed").lean();
  const implicit = Boolean(user) && !isMinor(user!) && user!.feed?.personalized !== false;
  learnCache.set(subject, { implicit, until: Date.now() + 5 * 60_000 });
  if (learnCache.size > 50_000) learnCache.clear();
  return implicit;
}
/** Settings changed: forget the cached answer. */
export function forgetLearnCache(subject: string) {
  learnCache.delete(subject);
}

/** Read-modify-write of one taste profile. Small document, rare contention. */
async function updateTaste(subject: string, post: PostLike, delta: number, now: number, type = "view") {
  if (delta === 0) return;
  if (!EXPLICIT_SIGNALS.has(type) && !(await mayLearnImplicitly(subject))) return;
  const split = splitFor(type);
  const taste = await TasteModel.findOneAndUpdate(
    { subject },
    { $setOnInsert: { subject } },
    { upsert: true, returnDocument: "after" },
  );
  const topicKey = post.topicKey ?? topicKeyOf(post.topic);
  const apply = (map: Map<string, Decaying>, key: string, d: number) => {
    map.set(key, bump(map.get(key), d, now));
    if (map.size > MAX_KEYS) prune(map, now);
  };
  if (topicKey && split.topic) apply(taste.topics as Map<string, Decaying>, topicKey, delta * split.topic);
  if (split.author) apply(taste.authors as Map<string, Decaying>, String(post.authorId), delta * split.author);
  if (split.kind) apply(taste.kinds as Map<string, Decaying>, post.kind, delta * split.kind);
  taste.signals += Math.abs(delta);
  await taste.save();
}

function prune(map: Map<string, Decaying>, now: number) {
  const ranked = [...map.entries()].sort(
    (a, b) =>
      Math.abs(decay(b[1].w, b[1].t, now, TASTE_HALF_LIFE)) -
      Math.abs(decay(a[1].w, a[1].t, now, TASTE_HALF_LIFE)),
  );
  for (const [key] of ranked.slice(MAX_KEYS)) map.delete(key);
}

/**
 * Re-bases a post's heat to now and adds `amount`, in one atomic update:
 * heat = heat · 2^(-(now − heatAt)/halfLife) + amount.
 */
async function addHeat(postId: Types.ObjectId, amount: number, now: Date) {
  if (!amount) return;
  await PostModel.updateOne({ _id: postId }, [
    {
      $set: {
        "stats.heat": {
          $add: [
            {
              $multiply: [
                { $ifNull: ["$stats.heat", 0] },
                {
                  $pow: [
                    2,
                    {
                      $divide: [
                        { $subtract: [{ $ifNull: ["$stats.heatAt", now] }, now] },
                        HEAT_HALF_LIFE,
                      ],
                    },
                  ],
                },
              ],
            },
            amount,
          ],
        },
        "stats.heatAt": now,
      },
    },
    // Mongoose 9 refuses pipeline updates unless asked for explicitly.
  ], { updatePipeline: true });
}

async function loadPost(postId: Types.ObjectId | string) {
  return PostModel.findById(postId)
    .select("authorId topic topicKey kind body media")
    .lean<PostLike>();
}

export type SignalInput = {
  subject: string;
  postId: Types.ObjectId | string;
  type: InteractionType;
  source?: string | null;
  position?: number | null;
  /** Pass the post when the caller already has it, to save a read. */
  post?: PostLike;
  /** Extra weight on top of the signal's own, e.g. for a meaningful reply. */
  bonus?: number;
};

/**
 * Records one explicit signal: log row, post stats, heat, the subject's taste,
 * and marks the view as engaged. Never throws.
 */
export async function recordSignal(input: SignalInput): Promise<void> {
  try {
    const post = input.post ?? (await loadPost(input.postId));
    if (!post) return;
    // Your own posts say nothing about your taste and must not pump their heat.
    if (input.subject === `u:${String(post.authorId)}`) return;

    const now = new Date();
    const weight = SIGNAL_WEIGHT[input.type] + (input.bonus ?? 0);
    const stat = STAT[input.type];

    await Promise.all([
      InteractionModel.create({
        subject: input.subject,
        postId: post._id,
        authorId: post.authorId,
        topic: post.topicKey ?? topicKeyOf(post.topic),
        type: input.type,
        weight,
        source: input.source ?? null,
        position: input.position ?? null,
        at: now,
      }),
      stat ? PostModel.updateOne({ _id: post._id }, { $inc: { [stat[0]]: stat[1] } }) : null,
      addHeat(post._id, HEAT[input.type] ?? 0, now),
      updateTaste(input.subject, post, weight, now.getTime(), input.type),
      weight > 0
        ? ViewModel.updateOne(
            { subject: input.subject, postId: post._id },
            {
              $set: { engaged: true, lastAt: now, ...(input.type === "open" ? { opened: true } : {}) },
              $setOnInsert: { firstAt: now },
            },
            { upsert: true },
          )
        : null,
    ]);
  } catch (err) {
    logger.warn({ err, type: input.type }, "signal not recorded");
  }
}

/**
 * Reverses a signal's effect on taste and heat (for "undo"). The log row is
 * removed so co-engagement stops counting it. Never throws.
 */
export async function undoSignal(subject: string, postId: Types.ObjectId, type: InteractionType) {
  try {
    const post = await loadPost(postId);
    if (!post) return;
    const now = new Date();
    await Promise.all([
      InteractionModel.findOneAndDelete({ subject, postId, type }, { sort: { at: -1 } }),
      addHeat(post._id, -(HEAT[type] ?? 0), now),
      updateTaste(subject, post, -SIGNAL_WEIGHT[type], now.getTime(), type),
    ]);
  } catch (err) {
    logger.warn({ err, type }, "signal not undone");
  }
}

export type ViewInput = {
  subject: string;
  postId: string;
  /** Milliseconds the post was on screen (at least half visible). */
  dwellMs: number;
};

/**
 * Impressions and dwell, reported by the client in batches. One View row per
 * (subject, post) accumulates them; the post's stats and the subject's taste
 * move by the dwell judged against how long the post should take to read.
 */
export async function recordViews(views: ViewInput[]): Promise<void> {
  if (views.length === 0) return;
  const ids = [...new Set(views.map((v) => v.postId))].map((id) => new Types.ObjectId(id));
  const posts = await PostModel.find({ _id: trusted({ $in: ids }), deletedAt: null })
    .select("authorId topic topicKey kind body media")
    .lean<PostLike[]>();
  const byId = new Map(posts.map((p) => [String(p._id), p]));
  const now = new Date();

  for (const view of views) {
    const post = byId.get(view.postId);
    if (!post) continue;
    if (view.subject === `u:${String(post.authorId)}`) continue;
    try {
      const dwellMs = Math.max(0, Math.min(view.dwellMs, 10 * 60_000));
      const before = await ViewModel.findOneAndUpdate(
        { subject: view.subject, postId: post._id },
        {
          $inc: { impressions: 1, dwellMs },
          $set: { lastAt: now },
          $setOnInsert: { firstAt: now },
        },
        { upsert: true, returnDocument: "before" },
      ).lean();

      const expected = expectedDwellMs(post);
      const firstView = !before;
      const real = isRealView(dwellMs, expected);
      await Promise.all([
        PostModel.updateOne(
          { _id: post._id },
          { $inc: { "stats.impressions": 1, "stats.dwellMs": dwellMs, ...(firstView && real ? { "stats.viewers": 1 } : {}) } },
        ),
        real ? addHeat(post._id, HEAT.view ?? 0, now) : null,
        updateTaste(view.subject, post, dwellDelta(dwellMs, expected), now.getTime()),
      ]);
    } catch (err) {
      logger.warn({ err }, "view not recorded");
    }
  }
}

/**
 * A guest who signs up keeps what they taught the feed. The device profile is
 * folded into the account's, weight by weight, then removed.
 */
export async function mergeGuestTaste(deviceSubject: string, userId: string) {
  try {
    const guest = await TasteModel.findOne({ subject: deviceSubject });
    if (!guest) return;
    const now = Date.now();
    const user = await TasteModel.findOneAndUpdate(
      { subject: `u:${userId}` },
      { $setOnInsert: { subject: `u:${userId}` } },
      { upsert: true, returnDocument: "after" },
    );
    for (const field of ["topics", "authors", "kinds"] as const) {
      const into = user[field] as Map<string, Decaying>;
      for (const [key, value] of (guest[field] as Map<string, Decaying>).entries()) {
        into.set(key, bump(into.get(key), decay(value.w, value.t, now, TASTE_HALF_LIFE), now));
      }
    }
    user.signals += guest.signals;
    await user.save();
    await TasteModel.deleteOne({ _id: guest._id });
    await ViewModel.updateMany({ subject: deviceSubject }, { $set: { subject: `u:${userId}` } }).catch(() => {});
  } catch (err) {
    logger.warn({ err }, "guest taste not merged");
  }
}
