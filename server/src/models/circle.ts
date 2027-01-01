import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";
import { messageMediaSchema, reactionSchema } from "../lib/message-media.ts";

/**
 * Circles: small private groups a person gathers themselves (at most 25),
 * with a group chat. Unlike forums they are invite-only and invisible to
 * non-members. Invitations need a mutual follow, an adult can never add an
 * under-18, and kids accounts cannot reach circles at all (kids guard).
 */
export const CIRCLE_MAX = 25;

const circleSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    description: { type: String, default: "", trim: true, maxlength: 160 },
    color: { type: String, default: "#EC5800" },
    // "private": invite or link only. "public": anyone can find it and join.
    visibility: { type: String, enum: ["private", "public"], default: "private" },
    /** The code in its invite link (forooms.co/c/<code>); reset to cut off old links. */
    inviteCode: { type: String, default: null, index: { unique: true, sparse: true } },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    memberCount: { type: Number, default: 1 },
    lastMessageAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
export type Circle = InferSchemaType<typeof circleSchema>;
export type CircleDoc = HydratedDocument<Circle>;
export const CircleModel = model("Circle", circleSchema);

const circleMemberSchema = new Schema(
  {
    circleId: { type: Schema.Types.ObjectId, ref: "Circle", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // The owner can make members admins; admins help run the circle.
    role: { type: String, enum: ["owner", "admin", "member"], default: "member" },
    status: { type: String, enum: ["invited", "active"], default: "invited" },
    invitedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    lastReadAt: { type: Date, default: null },
    /** Muted: no push or chime for its messages, unread still shows. */
    muted: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false },
);
circleMemberSchema.index({ circleId: 1, userId: 1 }, { unique: true });
circleMemberSchema.index({ userId: 1, status: 1, updatedAt: -1 });
export const CircleMemberModel = model("CircleMember", circleMemberSchema);

const circleMessageSchema = new Schema(
  {
    circleId: { type: Schema.Types.ObjectId, ref: "Circle", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, default: "", maxlength: 2000 },
    media: { type: messageMediaSchema, default: null },
    reactions: { type: [reactionSchema], default: [] },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);
circleMessageSchema.index({ circleId: 1, _id: -1 });
export const CircleMessageModel = model("CircleMessage", circleMessageSchema);
