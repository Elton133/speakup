import { Router, type Request } from "express";
import { trusted } from "mongoose";
import { z } from "zod";
import { handler } from "../../lib/async-handler.ts";
import { bump, dayOf } from "../../lib/activity.ts";
import { forbidden } from "../../lib/errors.ts";
import { optionalAuth, requireAuth } from "../../middleware/auth.ts";
import { ActiveDayModel, DailyCountModel } from "../../models/metrics.ts";
import { InteractionModel, ViewModel } from "../../models/interaction.ts";
import { PostModel } from "../../models/post.ts";
import { ChannelMessageModel, ForumModel } from "../../models/forum.ts";
import { UserModel } from "../../models/user.ts";

/**
 * Growth numbers for the team (staff only), and the tiny endpoint the
 * website calls when someone arrives from a push notification or a shared
 * link.
 *
 *   GET  /metrics/growth?days=7|30|90 → series, totals, retention, busiest, push, shares
 *   POST /metrics/arrival { via: "push" | "push_phone" | "share" } → 204
 */
export const metricsRouter = Router();

async function requireStaff(req: Request) {
  const user = await UserModel.findById(req.userId).select("role").lean();
  if (!user || (user.role !== "moderator" && user.role !== "admin")) throw forbidden();
}

metricsRouter.post(
  "/arrival",
  optionalAuth,
  handler(async (req, res) => {
    const { via } = z.object({ via: z.enum(["push", "push_phone", "share"]) }).parse(req.body);
    bump(`arrival:${via}`);
    res.status(204).end();
  }),
);

const DAY = 86_400_000;
const addDays = (day: string, n: number) => dayOf(new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY));
const byDay = (field: string) => ({ $dateToString: { format: "%Y-%m-%d", date: `$${field}` } });

/**
 * Who was active on which days, from the activity log plus the older logs
 * (likes, replies, views, posts) so history from before the log existed
 * still counts. Returns subject → set of days.
 */
async function activity(from: Date) {
  const fromDay = dayOf(from);
  const [logged, interactions, views, posts] = await Promise.all([
    ActiveDayModel.find({ day: trusted({ $gte: fromDay }) }).select("subject day").lean(),
    InteractionModel.aggregate<{ _id: { s: string; d: string } }>([
      { $match: { at: { $gte: from } } },
      { $group: { _id: { s: "$subject", d: byDay("at") } } },
    ]),
    ViewModel.aggregate<{ _id: { s: string; d: string } }>([
      { $match: { lastAt: { $gte: from } } },
      { $group: { _id: { s: "$subject", d: byDay("lastAt") } } },
    ]),
    PostModel.aggregate<{ _id: { a: string; d: string } }>([
      { $match: { createdAt: { $gte: from } } },
      { $group: { _id: { a: "$authorId", d: byDay("createdAt") } } },
    ]),
  ]);
  const days = new Map<string, Set<string>>();
  const add = (s: string, d: string) => {
    let set = days.get(s);
    if (!set) days.set(s, (set = new Set()));
    set.add(d);
  };
  for (const r of logged) add(r.subject, r.day);
  for (const r of interactions) add(r._id.s, r._id.d);
  for (const r of views) add(r._id.s, r._id.d);
  for (const r of posts) add(`u:${String(r._id.a)}`, r._id.d);
  return days;
}

metricsRouter.get(
  "/growth",
  requireAuth,
  handler(async (req, res) => {
    await requireStaff(req);
    const { days } = z
      .object({ days: z.coerce.number().int().refine((d) => [7, 30, 90].includes(d), "7, 30 or 90").default(30) })
      .parse(req.query);
    const today = dayOf();
    const firstDay = addDays(today, -(days - 1));
    const windowStart = new Date(`${firstDay}T00:00:00Z`);
    // Read activity back far enough for 30-day actives as well as the window.
    const activityStart = new Date(Math.min(windowStart.getTime(), Date.parse(`${addDays(today, -29)}T00:00:00Z`)));

    const [active, signups, postsByDay, topics, forumsBusy, counts, shares] = await Promise.all([
      activity(activityStart),
      UserModel.find({ createdAt: trusted({ $gte: windowStart }), deletedAt: null }).select("_id createdAt").lean(),
      PostModel.aggregate<{ _id: { d: string; reply: boolean }; n: number }>([
        { $match: { createdAt: { $gte: windowStart }, deletedAt: null } },
        { $group: { _id: { d: byDay("createdAt"), reply: { $ne: ["$parentId", null] } }, n: { $sum: 1 } } },
      ]),
      PostModel.aggregate<{ _id: string; n: number }>([
        { $match: { createdAt: { $gte: windowStart }, deletedAt: null, parentId: null, status: "live", topic: { $ne: null } } },
        { $group: { _id: "$topic", n: { $sum: 1 } } },
        { $sort: { n: -1 } },
        { $limit: 8 },
      ]),
      ChannelMessageModel.aggregate<{ _id: unknown; n: number; people: unknown[] }>([
        { $match: { createdAt: { $gte: windowStart }, deletedAt: null } },
        { $group: { _id: "$forumId", n: { $sum: 1 }, people: { $addToSet: "$authorId" } } },
        { $sort: { n: -1 } },
        { $limit: 5 },
      ]),
      DailyCountModel.find({ day: trusted({ $gte: firstDay }) }).lean(),
      InteractionModel.countDocuments({ type: "share", at: trusted({ $gte: windowStart }) }),
    ]);

    // Per-day series.
    const dayList = Array.from({ length: days }, (_, i) => addDays(firstDay, i));
    const people = new Map(dayList.map((d) => [d, 0]));
    const visitors = new Map(dayList.map((d) => [d, 0]));
    for (const [subject, set] of active) {
      const target = subject.startsWith("u:") ? people : visitors;
      for (const d of set) if (target.has(d)) target.set(d, target.get(d)! + 1);
    }
    const signupDay = new Map(signups.map((u) => [String(u._id), dayOf(new Date(u.createdAt as Date))]));
    const signupsPerDay = new Map(dayList.map((d) => [d, 0]));
    for (const d of signupDay.values()) if (signupsPerDay.has(d)) signupsPerDay.set(d, signupsPerDay.get(d)! + 1);
    const postsPer = new Map<string, number>();
    const repliesPer = new Map<string, number>();
    for (const r of postsByDay) (r._id.reply ? repliesPer : postsPer).set(r._id.d, r.n);

    const series = dayList.map((d) => ({
      day: d,
      signups: signupsPerDay.get(d) ?? 0,
      active: people.get(d) ?? 0,
      visitors: visitors.get(d) ?? 0,
      posts: postsPer.get(d) ?? 0,
      replies: repliesPer.get(d) ?? 0,
    }));

    // Distinct signed-in people over the last n days.
    const activeWithin = (n: number) => {
      const from = addDays(today, -(n - 1));
      let count = 0;
      for (const [subject, set] of active) if (subject.startsWith("u:") && [...set].some((d) => d >= from)) count++;
      return count;
    };

    // Retention: of the people who joined in the window, who came back.
    // Only cohorts whose return days are complete count, so today can't skew it.
    let d1Cohort = 0;
    let d1Back = 0;
    let w1Cohort = 0;
    let w1Back = 0;
    for (const [id, joined] of signupDay) {
      const seen = active.get(`u:${id}`) ?? new Set<string>();
      if (addDays(joined, 1) < today) {
        d1Cohort++;
        if (seen.has(addDays(joined, 1))) d1Back++;
      }
      if (addDays(joined, 7) < today) {
        w1Cohort++;
        if ([1, 2, 3, 4, 5, 6, 7].some((k) => seen.has(addDays(joined, k)))) w1Back++;
      }
    }
    const rate = (back: number, cohort: number) => (cohort ? Math.round((back / cohort) * 1000) / 10 : null);

    const sum = (key: string) => counts.filter((c) => c.key === key).reduce((n, c) => n + c.n, 0);
    const forumNames = new Map(
      (await ForumModel.find({ _id: trusted({ $in: forumsBusy.map((f) => f._id) }) }).select("name").lean()).map((f) => [String(f._id), f.name]),
    );
    const sentWeb = sum("push_sent_web");
    const opened = sum("arrival:push");
    const sentPhone = sum("push_sent_phone");
    const openedPhone = sum("arrival:push_phone");

    res.json({
      window: { days, from: firstDay, to: today },
      series,
      totals: {
        signups: signups.length,
        posts: series.reduce((n, s) => n + s.posts, 0),
        replies: series.reduce((n, s) => n + s.replies, 0),
        activeToday: activeWithin(1),
        active7: activeWithin(7),
        active30: activeWithin(30),
      },
      retention: {
        nextDay: { cohort: d1Cohort, returned: d1Back, rate: rate(d1Back, d1Cohort) },
        firstWeek: { cohort: w1Cohort, returned: w1Back, rate: rate(w1Back, w1Cohort) },
      },
      topics: topics.map((t) => ({ topic: t._id, posts: t.n })),
      forums: forumsBusy.map((f) => ({
        id: String(f._id),
        name: forumNames.get(String(f._id)) ?? "Deleted forum",
        messages: f.n,
        people: f.people.length,
      })),
      push: {
        sentWeb,
        sentPhone,
        openedWeb: opened,
        openedPhone,
        openRate: sentWeb ? Math.round((opened / sentWeb) * 1000) / 10 : null,
        openRatePhone: sentPhone ? Math.round((openedPhone / sentPhone) * 1000) / 10 : null,
      },
      shares: { made: shares, arrivals: sum("arrival:share") },
    });
  }),
);
