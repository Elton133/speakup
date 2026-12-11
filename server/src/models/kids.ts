import { Schema, model } from "mongoose";

/**
 * Curated kids content: infographics, stories, quizzes. Written by the
 * editorial team, never by members. One of each is served per day, rotating
 * through the active items in order.
 */
const kidsItemSchema = new Schema(
  {
    itemId: { type: String, required: true },
    type: { type: String, enum: ["infographic", "story", "quiz"], required: true },
    /** The item in the app's shape (mobile/src/api/ages.ts), minus nothing. */
    data: { type: Schema.Types.Mixed, required: true },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false },
);
kidsItemSchema.index({ itemId: 1 }, { unique: true });
kidsItemSchema.index({ type: 1, active: 1, order: 1 });
export const KidsItemModel = model("KidsItem", kidsItemSchema);

/** A finished item, once per child per item per day. */
const progressSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    itemId: { type: String, required: true },
    type: { type: String, required: true },
    day: { type: String, required: true },
    stars: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, versionKey: false },
);
progressSchema.index({ userId: 1, itemId: 1, day: 1 }, { unique: true });
progressSchema.index({ userId: 1, day: 1 });
export const KidsProgressModel = model("KidsProgress", progressSchema);
