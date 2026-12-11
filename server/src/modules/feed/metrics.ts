import { trusted } from "mongoose";
import { InteractionModel, ViewModel } from "../../models/interaction.ts";
import { PostModel } from "../../models/post.ts";
import { UserModel } from "../../models/user.ts";
import { ModerationCaseModel, MutedTopicModel } from "../../models/safety.ts";
import { DAY } from "./score.ts";

/**
 * Is the feed doing its job? Deliberately NOT "are people scrolling more".
 * Four groups, matching what the product is for:
 *
 *   relevance     — do people find what they are shown worth keeping?
 *   conversation  — are discussions thoughtful and plural, and safe?
 *   discovery     — are people meeting topics and voices beyond their usual?
 *   control       — are people steering their feed, and how often away from it?
 *
 * A change to the ranking weights should move these the right way, not just
 * engagement. Rates are per 1,000 impressions so they compare across weeks.
 */
export async function feedHealth(days: number) {
  const since = new Date(Date.now() - days * DAY);
  const per1k = (n: number, d: number) => (d > 0 ? Number(((1000 * n) / d).toFixed(2)) : 0);

  const [impressionRows, signalRows, bySourceRows, topicsPerPerson, convo, cases, controls] = await Promise.all([
    ViewModel.aggregate<{ impressions: number; people: number }>([
      { $match: { lastAt: { $gte: since } } },
      { $group: { _id: null, impressions: { $sum: "$impressions" }, people: { $addToSet: "$subject" } } },
      { $project: { impressions: 1, people: { $size: "$people" } } },
    ]),
    InteractionModel.aggregate<{ _id: string; n: number }>([
      { $match: { at: { $gte: since } } },
      { $group: { _id: "$type", n: { $sum: 1 } } },
    ]),
    // Which feed sources produce things people value (saves, shares, replies, more-like-this).
    InteractionModel.aggregate<{ _id: string | null; n: number }>([
      { $match: { at: { $gte: since }, type: { $in: ["save", "share", "reply", "see_more"] } } },
      { $group: { _id: "$source", n: { $sum: 1 } } },
    ]),
    // Distinct topics each person valued: a falling number is a narrowing feed.
    InteractionModel.aggregate<{ avg: number }>([
      { $match: { at: { $gte: since }, weight: { $gt: 0 }, topic: { $ne: null } } },
      { $group: { _id: "$subject", topics: { $addToSet: "$topic" } } },
      { $group: { _id: null, avg: { $avg: { $size: "$topics" } } } },
    ]),
    PostModel.aggregate<{ replies: number; meaningful: number; participants: number; threads: number }>([
      { $match: { createdAt: { $gte: since }, parentId: null, replyCount: { $gt: 0 } } },
      {
        $group: {
          _id: null,
          replies: { $sum: "$replyCount" },
          meaningful: { $sum: "$stats.meaningfulReplies" },
          participants: { $sum: "$stats.participants" },
          threads: { $sum: 1 },
        },
      },
    ]),
    ModerationCaseModel.aggregate<{ _id: string; n: number }>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    Promise.all([
      UserModel.countDocuments({ "feed.personalized": false, deletedAt: null }),
      MutedTopicModel.countDocuments({ createdAt: trusted({ $gte: since }) }),
    ]),
  ]);

  const impressions = impressionRows[0]?.impressions ?? 0;
  const people = impressionRows[0]?.people ?? 0;
  const signals = Object.fromEntries(signalRows.map((r) => [r._id, r.n])) as Record<string, number>;
  const c = convo[0] ?? { replies: 0, meaningful: 0, participants: 0, threads: 0 };
  const caseCounts = Object.fromEntries(cases.map((r) => [r._id, r.n])) as Record<string, number>;

  return {
    window: { days, since: since.toISOString(), impressions, people },
    relevance: {
      openRate: per1k(signals.open ?? 0, impressions),
      savesPer1k: per1k(signals.save ?? 0, impressions),
      sharesPer1k: per1k(signals.share ?? 0, impressions),
      moreLikeThisPer1k: per1k(signals.see_more ?? 0, impressions),
      notInterestedPer1k: per1k(signals.see_less ?? 0, impressions),
    },
    conversation: {
      threads: c.threads,
      meaningfulReplyShare: c.replies ? Number((c.meaningful / c.replies).toFixed(3)) : 0,
      voicesPerThread: c.threads ? Number((c.participants / c.threads).toFixed(2)) : 0,
      reportsPer1k: per1k(signals.report ?? 0, impressions),
      moderation: { open: caseCounts.open ?? 0, actioned: caseCounts.actioned ?? 0, dismissed: caseCounts.dismissed ?? 0 },
    },
    discovery: {
      topicsValuedPerPerson: Number((topicsPerPerson[0]?.avg ?? 0).toFixed(2)),
      valuedBySource: Object.fromEntries(bySourceRows.map((r) => [r._id ?? "unknown", r.n])),
    },
    control: {
      personalizationOff: controls[0],
      topicsMuted: controls[1],
      notInterested: signals.see_less ?? 0,
    },
  };
}
