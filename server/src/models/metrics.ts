import { Schema, model } from "mongoose";

/**
 * Growth measurement. Deliberately small: one row per person (or signed-out
 * device) per day they used Forooms, and a few daily counters. Nothing about
 * what they looked at; that lives in the feed's own View/Interaction logs.
 */

/** `subject` is `u:<userId>` or `d:<deviceId>`; `day` is a UTC date, YYYY-MM-DD. */
const activeDaySchema = new Schema(
  {
    subject: { type: String, required: true },
    day: { type: String, required: true },
    at: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);
activeDaySchema.index({ subject: 1, day: 1 }, { unique: true });
activeDaySchema.index({ day: 1 });
// Thirteen months: enough for year-on-year, no more.
activeDaySchema.index({ at: 1 }, { expireAfterSeconds: 400 * 24 * 3600 });
export const ActiveDayModel = model("ActiveDay", activeDaySchema);

/** A count per day per key: "push_sent_web", "arrival:share", ... */
const dailyCountSchema = new Schema(
  {
    day: { type: String, required: true },
    key: { type: String, required: true },
    n: { type: Number, default: 0 },
  },
  { versionKey: false },
);
dailyCountSchema.index({ day: 1, key: 1 }, { unique: true });
export const DailyCountModel = model("DailyCount", dailyCountSchema);
