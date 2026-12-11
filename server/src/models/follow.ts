import { Schema, model, type InferSchemaType } from "mongoose";

const followSchema = new Schema(
  {
    followerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    followeeId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// The pair is the identity of the row: the unique index is what makes a double
// follow impossible under concurrency, rather than a read-then-write.
followSchema.index({ followerId: 1, followeeId: 1 }, { unique: true });
// "who follows me", newest first — the follower list query.
followSchema.index({ followeeId: 1, createdAt: -1 });
// "who I follow" — the following list, and the feed's author lookup.
followSchema.index({ followerId: 1, createdAt: -1 });

export type Follow = InferSchemaType<typeof followSchema>;
export const FollowModel = model("Follow", followSchema);
