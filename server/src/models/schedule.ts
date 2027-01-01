import { Schema, model } from "mongoose";

/**
 * One "today's question" nudge per person per local date. The unique index is
 * what makes the daily send idempotent: a restart, an overlapping run or a
 * second server instance can't send it twice. Old rows expire.
 */
const dailySendSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    /** The person's local date, YYYY-MM-DD. */
    date: { type: String, required: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);
dailySendSchema.index({ userId: 1, date: 1 }, { unique: true });
dailySendSchema.index({ createdAt: 1 }, { expireAfterSeconds: 14 * 86_400 });
export const DailySendModel = model("DailySend", dailySendSchema);

/**
 * A lease so only one server instance runs a scheduled sweep at a time.
 * `_id` is the task name; whoever moves `until` forward holds it.
 */
const jobLockSchema = new Schema(
  {
    _id: { type: String, required: true },
    until: { type: Date, required: true },
    holder: { type: String, default: "" },
  },
  { versionKey: false },
);
export const JobLockModel = model("JobLock", jobLockSchema);
