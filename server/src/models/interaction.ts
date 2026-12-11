import { Schema, model, type InferSchemaType } from "mongoose";

/**
 * The recommendation system's memory. Two collections, split by how they are
 * read:
 *
 *  - `View` is one row per (subject, post): how many times it was shown, how
 *    long it was looked at, whether it was opened. It answers "has this person
 *    seen this?" with a single indexed lookup, which every feed build needs.
 *
 *  - `Interaction` is an append-only log of explicit signals (like, save,
 *    share, reply, reaction, see more/less, ...). It feeds co-engagement
 *    ("people who liked this also liked") and is the training data if the
 *    ranking weights are ever learned rather than hand-set.
 *
 * A "subject" is whoever is looking: `u:<userId>` for an account, or
 * `d:<deviceId>` for a signed-out visitor on the website or a fresh install.
 * Guests get a personalised feed too, the way a short-video site does.
 */

export const INTERACTION_TYPES = [
  "open",
  "like",
  "unlike",
  "save",
  "unsave",
  "share",
  "reply",
  "react",
  "vote",
  "profile_tap",
  "follow",
  "see_more",
  "see_less",
  "report",
] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

const interactionSchema = new Schema(
  {
    subject: { type: String, required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
    // Denormalised from the post so co-engagement and taste updates never need
    // a join. The author is recorded even for anonymous posts; it never leaves
    // the server (see serializePost).
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    topic: { type: String, default: null },
    type: { type: String, enum: INTERACTION_TYPES, required: true },
    // The taste delta this event applied. Kept so the log can be replayed.
    weight: { type: Number, required: true },
    // The feed source and rank position, when the client reports them. This is
    // what lets "did the algorithm's picks get engagement?" be measured.
    source: { type: String, default: null },
    position: { type: Number, default: null },
    at: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

// A subject's recent signals, newest first: "what did this person just like".
interactionSchema.index({ subject: 1, at: -1 });
// Who engaged with a post: the first hop of co-engagement.
interactionSchema.index({ postId: 1, type: 1, at: -1 });
// Raw events are only useful while they are recent. 180 days keeps a season of
// taste without the log growing forever.
interactionSchema.index({ at: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });

export type Interaction = InferSchemaType<typeof interactionSchema>;
export const InteractionModel = model("Interaction", interactionSchema);

const viewSchema = new Schema(
  {
    subject: { type: String, required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
    impressions: { type: Number, default: 0 },
    dwellMs: { type: Number, default: 0 },
    opened: { type: Boolean, default: false },
    // Set once the person did anything positive with the post. A post seen and
    // ignored is the strongest "not this" signal a feed gets without asking.
    engaged: { type: Boolean, default: false },
    firstAt: { type: Date, default: () => new Date() },
    lastAt: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

viewSchema.index({ subject: 1, postId: 1 }, { unique: true });
// "Everything this person saw recently": the seen-filter for a feed build.
viewSchema.index({ subject: 1, lastAt: -1 });
viewSchema.index({ lastAt: 1 }, { expireAfterSeconds: 60 * 24 * 3600 });

export type View = InferSchemaType<typeof viewSchema>;
export const ViewModel = model("View", viewSchema);
