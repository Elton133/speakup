import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

/**
 * Broadcast channels: one-to-many. A creator, ministry, movement or leader
 * posts updates; followers react and comment. Distinct from forum channels,
 * which are many-to-many chat rooms.
 */
export const CHANNEL_KINDS = ["creator", "ministry", "movement", "leader"] as const;

const broadcastSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    handle: { type: String, required: true, trim: true, lowercase: true },
    handleDisplay: { type: String, required: true, trim: true },
    description: { type: String, default: "", maxlength: 280 },
    color: { type: String, default: "#EC5800" },
    avatarUrl: { type: String, default: null },
    coverUrl: { type: String, default: null },
    kind: { type: String, enum: CHANNEL_KINDS, required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    adminIds: { type: [Schema.Types.ObjectId], default: [] },
    /** Set for a creator's automatic channel. */
    creatorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    // Verification is granted by staff, never self-claimed.
    verified: { type: Boolean, default: false },
    followerCount: { type: Number, default: 0, min: 0 },
    lastUpdateAt: { type: Date, default: null },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
broadcastSchema.index({ handle: 1 }, { unique: true });
broadcastSchema.index({ status: 1, followerCount: -1 });
broadcastSchema.index({ ownerId: 1 });
export type Broadcast = InferSchemaType<typeof broadcastSchema>;
export type BroadcastDoc = HydratedDocument<Broadcast>;
export const BroadcastModel = model("Broadcast", broadcastSchema);

const followSchema = new Schema(
  {
    channelId: { type: Schema.Types.ObjectId, ref: "Broadcast", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, versionKey: false },
);
followSchema.index({ channelId: 1, userId: 1 }, { unique: true });
followSchema.index({ userId: 1, createdAt: -1 });
export const BroadcastFollowModel = model("BroadcastFollow", followSchema);

const mediaSchema = new Schema(
  {
    kind: { type: String, enum: ["photo", "video", "voice"], required: true },
    url: { type: String, required: true },
    posterUrl: { type: String, default: null },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    durationMs: { type: Number, default: null },
    alt: { type: String, default: "" },
    status: { type: String, enum: ["processing", "ready", "failed"], default: "ready" },
    streamUid: { type: String, default: null },
  },
  { _id: false },
);

const updateSchema = new Schema(
  {
    channelId: { type: Schema.Types.ObjectId, ref: "Broadcast", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, default: "", maxlength: 2000 },
    media: { type: [mediaSchema], default: [] },
    reactionCounts: {
      with_you: { type: Number, default: 0, min: 0 },
      helped: { type: Number, default: 0, min: 0 },
      needed: { type: Number, default: 0, min: 0 },
    },
    commentCount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);
updateSchema.index({ channelId: 1, _id: -1 });
export type BroadcastUpdate = InferSchemaType<typeof updateSchema>;
export const BroadcastUpdateModel = model("BroadcastUpdate", updateSchema);

const commentSchema = new Schema(
  {
    updateId: { type: Schema.Types.ObjectId, ref: "BroadcastUpdate", required: true },
    channelId: { type: Schema.Types.ObjectId, ref: "Broadcast", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, maxlength: 1000 },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);
commentSchema.index({ updateId: 1, _id: 1 });
export const BroadcastCommentModel = model("BroadcastComment", commentSchema);

const reactionSchema = new Schema(
  {
    updateId: { type: Schema.Types.ObjectId, ref: "BroadcastUpdate", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["with_you", "helped", "needed"], required: true },
  },
  { timestamps: true, versionKey: false },
);
reactionSchema.index({ updateId: 1, userId: 1 }, { unique: true });
reactionSchema.index({ userId: 1, updateId: 1 });
export const BroadcastReactionModel = model("BroadcastReaction", reactionSchema);
