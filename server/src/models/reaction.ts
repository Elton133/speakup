import { Schema, model, type InferSchemaType } from "mongoose";

/** Quiet reactions beyond the heart. One per viewer per post; picking another replaces it. */
export const REACTION_TYPES = ["with_you", "helped", "needed"] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];

const reactionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
    type: { type: String, enum: REACTION_TYPES, required: true },
  },
  { timestamps: true, versionKey: false },
);

reactionSchema.index({ userId: 1, postId: 1 }, { unique: true });
reactionSchema.index({ postId: 1, userId: 1 });

export type Reaction = InferSchemaType<typeof reactionSchema>;
export const ReactionModel = model("Reaction", reactionSchema);

/**
 * "See more / see less like this". One per viewer per post, undoable. Private:
 * it shapes the viewer's own feed and the post's quality score, nothing else.
 */
const postFeedbackSchema = new Schema(
  {
    subject: { type: String, required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
    signal: { type: String, enum: ["more", "less"], required: true },
  },
  { timestamps: true, versionKey: false },
);

postFeedbackSchema.index({ subject: 1, postId: 1 }, { unique: true });
postFeedbackSchema.index({ subject: 1, signal: 1, createdAt: -1 });

export const PostFeedbackModel = model("PostFeedback", postFeedbackSchema);
