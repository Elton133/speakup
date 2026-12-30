import { Schema, model, type InferSchemaType } from "mongoose";

/** Everything that can be reported or held for review. */
export const TARGET_TYPES = ["post", "message", "comment", "answer", "user", "forum", "channel", "update", "circle_message", "room_message", "live_room", "live_message"] as const;
export type TargetType = (typeof TARGET_TYPES)[number];

/**
 * One report by one person. Unique per (reporter, target) so a single person
 * cannot pile reports on something; the case below counts distinct reporters.
 */
const reportSchema = new Schema(
  {
    reporterId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetType: { type: String, enum: TARGET_TYPES, required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    reason: { type: String, required: true, maxlength: 60 },
    note: { type: String, default: "", maxlength: 500 },
  },
  { timestamps: true, versionKey: false },
);
reportSchema.index({ reporterId: 1, targetType: 1, targetId: 1 }, { unique: true });
export const ReportModel = model("Report", reportSchema);

/**
 * The review queue. One open case per target, fed by AI holds and by reports.
 * Reviewers work from this, not from raw reports.
 */
const caseSchema = new Schema(
  {
    targetType: { type: String, enum: TARGET_TYPES, required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    status: { type: String, enum: ["open", "actioned", "dismissed"], default: "open" },
    // Why it is here. Several sources can stack on one case.
    sources: { type: [String], default: [] },
    categories: { type: [String], default: [] },
    reportCount: { type: Number, default: 0 },
    // Raised for self-harm, minors, grooming: these jump the queue.
    priority: { type: Number, default: 0 },
    /** A copy of the text at the time, so edits or deletes cannot hide it. */
    snapshot: { type: String, default: "" },
    resolvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    resolvedAt: { type: Date, default: null },
    resolution: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);
caseSchema.index({ targetType: 1, targetId: 1, status: 1 });
caseSchema.index({ status: 1, priority: -1, createdAt: 1 });
export type ModerationCase = InferSchemaType<typeof caseSchema>;
export const ModerationCaseModel = model("ModerationCase", caseSchema);

/** Topics a person never wants in their feeds. */
const mutedTopicSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    topicKey: { type: String, required: true },
    topic: { type: String, required: true },
  },
  { timestamps: true, versionKey: false },
);
mutedTopicSchema.index({ userId: 1, topicKey: 1 }, { unique: true });
export const MutedTopicModel = model("MutedTopic", mutedTopicSchema);
