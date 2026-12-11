import { Schema, model, type InferSchemaType } from "mongoose";

/**
 * One row per (user, post). The unique index is what makes a double like
 * impossible under concurrency — the counter on the post is only ever moved
 * when this insert actually created a row, so a duplicate tap cannot inflate it.
 */
const likeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

likeSchema.index({ userId: 1, postId: 1 }, { unique: true });
// "did the viewer like any of these twenty posts" — one query per feed page.
likeSchema.index({ postId: 1, userId: 1 });

export type Like = InferSchemaType<typeof likeSchema>;
export const LikeModel = model("Like", likeSchema);

/** Same shape for saves; kept separate so a save is private and a like is not. */
const saveSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

saveSchema.index({ userId: 1, postId: 1 }, { unique: true });
// The saved screen: one user's saves, newest first.
saveSchema.index({ userId: 1, createdAt: -1 });

export type Save = InferSchemaType<typeof saveSchema>;
export const SaveModel = model("Save", saveSchema);

/** One vote per person per poll. Enforced by the index, not by a read. */
const pollVoteSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
    optionId: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

pollVoteSchema.index({ userId: 1, postId: 1 }, { unique: true });

export type PollVote = InferSchemaType<typeof pollVoteSchema>;
export const PollVoteModel = model("PollVote", pollVoteSchema);
