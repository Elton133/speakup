import { randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { Types, trusted } from "mongoose";
import { DailyAnswerModel } from "../models/daily.ts";
import { PushTokenModel, WebPushModel } from "../models/notification.ts";
import { DailySendModel, JobLockModel } from "../models/schedule.ts";
import { UserModel } from "../models/user.ts";
import { questionFor, today } from "../modules/daily/routes.ts";
import { dailyDueDate } from "./daily-time.ts";
import { enqueue, registerJob } from "./jobs.ts";
import { logger } from "./logger.ts";
import { notify } from "./notify.ts";

/**
 * Scheduled work, started once at boot (index.ts).
 *
 * Today: the "Today's question" nudge, once a day at about 09:00 in each
 * person's time zone. A sweep runs every few minutes; a lease in Mongo keeps
 * it to one server instance at a time, and a DailySend row per person per
 * local date makes sure nobody is nudged twice, whatever overlaps.
 */

const INSTANCE = `${hostname()}:${process.pid}:${randomBytes(3).toString("hex")}`;
const EVERY_MS = 10 * 60_000;
const BATCH = 500;

/** Takes the named lease for `ms`, or returns false when someone else holds it. */
export async function acquireLock(name: string, ms: number): Promise<boolean> {
  const now = new Date();
  try {
    await JobLockModel.findOneAndUpdate(
      { _id: name, until: trusted({ $lte: now }) },
      { $set: { until: new Date(now.getTime() + ms), holder: INSTANCE } },
      { upsert: true },
    );
    return true;
  } catch (err) {
    // The lease is live: the upsert collided with the existing row.
    if ((err as { code?: number }).code === 11000) return false;
    throw err;
  }
}

async function releaseLock(name: string) {
  await JobLockModel.updateOne({ _id: name, holder: INSTANCE }, { $set: { until: new Date(0) } });
}

/* ------------------------------------------------------ today's question ---- */

registerJob<{ userId: string; text: string }>("daily-question", async ({ userId, text }) => {
  await notify({ userId, type: "daily", text });
});

/**
 * One sweep: everyone who is 13 or over, hasn't switched the nudge (or push)
 * off, has a device to push to, hasn't answered yet, and for whom it's now
 * between 09:00 and noon. Returns how many were queued.
 */
export async function sendDailyQuestions(now = new Date()): Promise<number> {
  const question = await questionFor(today());
  // ageOf() is year - birthYear - 1; kids (under 13) are birthYear > year - 14.
  // `$not: { $gt }` also matches accounts with no birth year (treated as adults).
  const oldestKidYear = now.getFullYear() - 14;
  const cursor = UserModel.find({
    deletedAt: null,
    birthYear: trusted({ $not: { $gt: oldestKidYear } }),
    "notify.daily": trusted({ $ne: false }),
    "notify.push": trusted({ $ne: false }),
    "standing.state": trusted({ $ne: "suspended" }),
  })
    .select("_id notify.quietHours.tz")
    .lean()
    .cursor({ batchSize: BATCH });

  let queued = 0;
  let batch: { id: Types.ObjectId; date: string }[] = [];
  const flush = async () => {
    if (!batch.length) return;
    const ids = batch.map((b) => b.id);
    const [phones, browsers, answered] = await Promise.all([
      PushTokenModel.distinct("userId", { userId: trusted({ $in: ids }) }),
      WebPushModel.distinct("userId", { userId: trusted({ $in: ids }) }),
      DailyAnswerModel.distinct("authorId", { questionId: question._id, authorId: trusted({ $in: ids }) }),
    ]);
    const reachable = new Set([...phones, ...browsers].map(String));
    const done = new Set(answered.map(String));
    for (const { id, date } of batch) {
      if (!reachable.has(String(id)) || done.has(String(id))) continue;
      try {
        const res = await DailySendModel.updateOne(
          { userId: id, date },
          { $setOnInsert: { createdAt: now } },
          { upsert: true },
        );
        if (res.upsertedCount !== 1) continue; // already nudged today
      } catch (err) {
        if ((err as { code?: number }).code === 11000) continue; // a parallel run won
        throw err;
      }
      await enqueue("daily-question", { userId: String(id), text: question.text });
      queued++;
    }
    batch = [];
  };

  for await (const u of cursor) {
    const date = dailyDueDate(now, u.notify?.quietHours?.tz);
    if (!date) continue;
    batch.push({ id: u._id, date });
    if (batch.length >= BATCH) await flush();
  }
  await flush();
  return queued;
}

async function tick() {
  if (!(await acquireLock("daily-question", EVERY_MS - 60_000))) return;
  try {
    const queued = await sendDailyQuestions();
    if (queued) logger.info({ queued }, "today's question sent");
  } finally {
    await releaseLock("daily-question").catch(() => undefined);
  }
}

let timer: NodeJS.Timeout | null = null;

/** Starts the scheduled work. Call once at boot. */
export function startSchedule() {
  if (timer) return;
  const run = () => {
    tick().catch((err) => logger.error({ err }, "daily question sweep failed"));
  };
  // A minute after boot, then every ten.
  setTimeout(run, 60_000).unref();
  timer = setInterval(run, EVERY_MS);
  timer.unref();
}

export function stopSchedule() {
  if (timer) clearInterval(timer);
  timer = null;
}
