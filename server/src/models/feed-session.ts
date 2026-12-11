import { Schema, model, type InferSchemaType } from "mongoose";

/**
 * A ranked feed, frozen for paging.
 *
 * A ranked list cannot be paged with an `_id < cursor` query: scores move
 * between requests, so page two would repeat or skip posts from page one. The
 * feed is ranked once, the ordered ids are stored here, and the cursor is just
 * (session, offset). Sessions expire after an hour; the next pull-to-refresh
 * builds a fresh one and leaves out what this one already served.
 */
const itemSchema = new Schema(
  {
    postId: { type: Schema.Types.ObjectId, required: true },
    source: { type: String, required: true },
    score: { type: Number, required: true },
    reason: { type: String, default: null },
  },
  { _id: false },
);

const feedSessionSchema = new Schema(
  {
    subject: { type: String, required: true },
    items: { type: [itemSchema], default: [] },
    // How far into `items` pages have actually been served. The next session
    // skips only these, not the whole ranked list: a ranked list of 300 that
    // someone scrolled 20 of still holds 280 good posts they never saw.
    servedUpTo: { type: Number, default: 0 },
    createdAt: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

feedSessionSchema.index({ subject: 1, createdAt: -1 });
feedSessionSchema.index({ createdAt: 1 }, { expireAfterSeconds: 3600 });

export type FeedSession = InferSchemaType<typeof feedSessionSchema>;
export const FeedSessionModel = model("FeedSession", feedSessionSchema);
