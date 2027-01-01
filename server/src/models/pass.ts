import { Schema, model } from "mongoose";

/**
 * "Not now" on a suggested person (Make friends). They're left out of your
 * suggestions for a while, then may come round again: the row expires.
 */
export const PASS_DAYS = 30;

const passSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    passedId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, default: () => new Date(), expires: PASS_DAYS * 86_400 },
  },
  { versionKey: false },
);
passSchema.index({ userId: 1, passedId: 1 }, { unique: true });

export const PassModel = model("Pass", passSchema);
