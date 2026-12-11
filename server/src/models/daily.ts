import { Schema, model } from "mongoose";

/** One question for everyone each day. Scheduled by staff, or drawn from the starter bank. */
const questionSchema = new Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD (UTC)
    text: { type: String, required: true, maxlength: 200 },
    answerCount: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false },
);
questionSchema.index({ date: 1 }, { unique: true });
export const DailyQuestionModel = model("DailyQuestion", questionSchema);

const answerSchema = new Schema(
  {
    questionId: { type: Schema.Types.ObjectId, ref: "DailyQuestion", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, maxlength: 280 },
    likes: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
  },
  { timestamps: true, versionKey: false },
);
answerSchema.index({ questionId: 1, authorId: 1 }, { unique: true });
answerSchema.index({ questionId: 1, _id: -1 });
export const DailyAnswerModel = model("DailyAnswer", answerSchema);

const answerLikeSchema = new Schema(
  {
    answerId: { type: Schema.Types.ObjectId, ref: "DailyAnswer", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, versionKey: false },
);
answerLikeSchema.index({ answerId: 1, userId: 1 }, { unique: true });
answerLikeSchema.index({ userId: 1, answerId: 1 });
export const DailyAnswerLikeModel = model("DailyAnswerLike", answerLikeSchema);
