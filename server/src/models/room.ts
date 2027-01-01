import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";
import { messageMediaSchema, reactionSchema } from "../lib/message-media.ts";

/**
 * Rooms: one-on-one conversations. One room per pair of people, found by a
 * sorted `key` so opening a chat twice lands in the same room.
 */
const roomSchema = new Schema(
  {
    key: { type: String, required: true }, // "<smallerId>:<largerId>"
    participants: { type: [Schema.Types.ObjectId], ref: "User", required: true },
    /** Who opened it. For the other person it's a request until they follow back. */
    startedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    lastMessageAt: { type: Date, default: null },
    lastMessagePreview: { type: String, default: "" },
    lastAuthorId: { type: Schema.Types.ObjectId, default: null },
    /** userId → when they last read it. */
    readAt: { type: Map, of: Date, default: () => new Map() },
    /** People who hid the room from their list; it returns on a new message. */
    hiddenFor: { type: [Schema.Types.ObjectId], default: [] },
    /** People who muted it: no push or chime for it, unread still shows. */
    mutedBy: { type: [Schema.Types.ObjectId], default: [] },
    /**
     * People who declined it as a message request. It stays out of their list
     * (new messages don't bring it back, and they aren't told) until they open
     * a chat with that person themselves.
     */
    declinedBy: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true },
);
roomSchema.index({ key: 1 }, { unique: true });
roomSchema.index({ participants: 1, lastMessageAt: -1 });
export type Room = InferSchemaType<typeof roomSchema>;
export type RoomDoc = HydratedDocument<Room>;
export const RoomModel = model("Room", roomSchema);

const roomMessageSchema = new Schema(
  {
    roomId: { type: Schema.Types.ObjectId, ref: "Room", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // Text, or a photo, voice note, video or sticker (media can have a caption).
    body: { type: String, default: "", maxlength: 2000 },
    media: { type: messageMediaSchema, default: null },
    reactions: { type: [reactionSchema], default: [] },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);
roomMessageSchema.index({ roomId: 1, _id: -1 });
export const RoomMessageModel = model("RoomMessage", roomMessageSchema);
