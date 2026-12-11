import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

/**
 * What a subject (account or guest device) is into, learned from what they do.
 *
 * Every affinity is a decaying weight: `{ w, t }` means "weight w as of time t".
 * Reading it applies the decay since t; writing folds the new signal into the
 * decayed value and resets t. That keeps updates O(1) — no batch job has to
 * walk every profile to age it — and lets interests drift the way people's do.
 *
 * Weights can go negative ("see less", fast skips), and a negative topic is
 * pushed down rather than banned, so one bad tap is recoverable.
 */
const weightSchema = new Schema({ w: { type: Number, required: true }, t: { type: Date, required: true } }, { _id: false });

const tasteSchema = new Schema(
  {
    subject: { type: String, required: true },
    topics: { type: Map, of: weightSchema, default: () => new Map() },
    authors: { type: Map, of: weightSchema, default: () => new Map() },
    kinds: { type: Map, of: weightSchema, default: () => new Map() },
    // Total signal ever folded in. Low means a cold start: the feed leans on
    // trending and exploration until the profile has something to say.
    signals: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false },
);

tasteSchema.index({ subject: 1 }, { unique: true });

export type Taste = InferSchemaType<typeof tasteSchema>;
export type TasteDoc = HydratedDocument<Taste>;
export const TasteModel = model("Taste", tasteSchema);
