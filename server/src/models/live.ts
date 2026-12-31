import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

/**
 * A live audio room: a host, the people they've invited to speak, and
 * everyone listening. The audio itself runs through LiveKit (lib/livekit.ts);
 * this is the record of who's who. The LiveKit room is named by this id.
 */
const liveRoomSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    topic: { type: String, default: null, trim: true, maxlength: 40 },
    hostId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    /** Set when the live happens in a foroom's room; null for a standalone room. */
    forumId: { type: Schema.Types.ObjectId, ref: "Forum", default: null },
    channelId: { type: Schema.Types.ObjectId, ref: "ForumChannel", default: null },
    /** Set for a circle's private live: only its members see it or get in. */
    circleId: { type: Schema.Types.ObjectId, ref: "Circle", default: null },
    /** Most people let in at once. The host and the foroom's moderators can raise it. */
    capacity: { type: Number, default: 50 },
    /** People who found the room full and asked for a seat, oldest first. Cleared when there's room. */
    seatRequests: {
      type: [new Schema({ userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, at: { type: Date, default: Date.now } }, { _id: false })],
      default: [],
    },
    /** Invited up by the host. Kept here so a speaker who reconnects is still a speaker. */
    speakerIds: { type: [Schema.Types.ObjectId], default: [] },
    /** Removed by the host: they can't come back into this room. */
    removedIds: { type: [Schema.Types.ObjectId], default: [] },
    status: { type: String, enum: ["live", "ended"], default: "live" },
    endedAt: { type: Date, default: null },
    /** Most people in the room at once, for the host's summary. */
    peak: { type: Number, default: 0 },
  },
  { timestamps: true },
);
liveRoomSchema.index({ status: 1, createdAt: -1 });
liveRoomSchema.index({ forumId: 1, status: 1 });
liveRoomSchema.index({ circleId: 1, status: 1 });
export type LiveRoom = InferSchemaType<typeof liveRoomSchema>;
export type LiveRoomDoc = HydratedDocument<LiveRoom>;
export const LiveRoomModel = model("LiveRoom", liveRoomSchema);

/** A line in a live room's chat. Kept so people who join late see the last few. */
const liveMessageSchema = new Schema(
  {
    roomId: { type: Schema.Types.ObjectId, ref: "LiveRoom", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true, maxlength: 300 },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
  },
  { timestamps: true },
);
liveMessageSchema.index({ roomId: 1, _id: -1 });
export const LiveMessageModel = model("LiveMessage", liveMessageSchema);
