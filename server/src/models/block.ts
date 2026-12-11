import { Schema, model, type InferSchemaType } from "mongoose";

/**
 * Blocking is symmetric in effect: neither party sees the other's content or
 * profile. Stored one-directionally with the blocker recorded, because who
 * blocked whom matters for unblocking and for moderation review.
 */
const blockSchema = new Schema(
  {
    blockerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    blockedId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

blockSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });
blockSchema.index({ blockedId: 1 });

export type Block = InferSchemaType<typeof blockSchema>;
export const BlockModel = model("Block", blockSchema);

/** True when either party has blocked the other. */
export async function isBlockedEitherWay(a: string, b: string) {
  const hit = await BlockModel.exists({
    $or: [
      { blockerId: a, blockedId: b },
      { blockerId: b, blockedId: a },
    ],
  });
  return Boolean(hit);
}
