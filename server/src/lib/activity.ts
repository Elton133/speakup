import { ActiveDayModel, DailyCountModel } from "../models/metrics.ts";
import { logger } from "./logger.ts";

/** A UTC calendar day, YYYY-MM-DD. */
export const dayOf = (d: Date = new Date()) => d.toISOString().slice(0, 10);

// Who has already been recorded today on this server, so an active person
// costs one write a day rather than one per request.
let seenDay = dayOf();
const seen = new Set<string>();

/**
 * Records that a person (`u:<id>`) or signed-out device (`d:<id>`) used
 * Forooms today. Fire-and-forget: never slows or fails a request.
 */
export function markActive(subject: string) {
  const today = dayOf();
  if (today !== seenDay) {
    seen.clear();
    seenDay = today;
  }
  if (seen.has(subject)) return;
  seen.add(subject);
  ActiveDayModel.updateOne({ subject, day: today }, { $setOnInsert: { at: new Date() } }, { upsert: true }).catch((err) => {
    seen.delete(subject);
    logger.warn({ err }, "activity not recorded");
  });
}

/** Adds to today's counter for `key`. Fire-and-forget. */
export function bump(key: string, n = 1) {
  if (n <= 0) return;
  DailyCountModel.updateOne({ day: dayOf(), key }, { $inc: { n } }, { upsert: true }).catch((err) => logger.warn({ err, key }, "count not recorded"));
}
