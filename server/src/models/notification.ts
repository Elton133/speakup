import { Schema, model, type InferSchemaType } from "mongoose";

export const NOTIFICATION_TYPES = [
  "like",
  "reaction",
  "reply",
  "mention",
  "follow",
  "forum_invite",
  "circle_invite",
  "circle_message",
  "room_message",
  "forum_role",
  "channel_update",
  "daily",
  "forum_join",
  "live_started",
  "live_seat",
  "moderation",
  "system",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/**
 * One row per thing worth telling someone. Repetitive kinds (likes,
 * reactions, follows) are GROUPED: a second like on the same post while the
 * first is unread updates that row ("Ada and 3 others liked your post")
 * instead of adding a row and a buzz per like.
 */
const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    /** What it is about, e.g. "post:<id>". Grouping key with `type`. */
    subjectKey: { type: String, default: null },
    postId: { type: Schema.Types.ObjectId, ref: "Post", default: null },
    forumId: { type: Schema.Types.ObjectId, default: null },
    channelId: { type: Schema.Types.ObjectId, default: null },
    /** A live room it's about (a circle going live, a seat in a full room). */
    liveId: { type: Schema.Types.ObjectId, default: null },
    /** Most recent actors first, at most 3 kept for the summary line. */
    actorIds: { type: [Schema.Types.ObjectId], default: [] },
    actorCount: { type: Number, default: 0 },
    /** Free text for system and moderation notices. */
    text: { type: String, default: "" },
    readAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, type: 1, subjectKey: 1, readAt: 1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 120 * 24 * 3600 });

export type Notification = InferSchemaType<typeof notificationSchema>;
export const NotificationModel = model("Notification", notificationSchema);

/** An Expo push token for one install. A person can have several devices. */
const pushTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    token: { type: String, required: true },
    platform: { type: String, enum: ["ios", "android", "web"], default: "ios" },
    lastSeenAt: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);
pushTokenSchema.index({ token: 1 }, { unique: true });
pushTokenSchema.index({ userId: 1 });
export const PushTokenModel = model("PushToken", pushTokenSchema);

/**
 * A browser's web push subscription: where to send (the push service's
 * endpoint) and the two keys that encrypt the message for that browser only.
 */
const webPushSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    endpoint: { type: String, required: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    userAgent: { type: String, default: "" },
    lastSeenAt: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);
webPushSchema.index({ endpoint: 1 }, { unique: true });
webPushSchema.index({ userId: 1 });
export const WebPushModel = model("WebPushSubscription", webPushSchema);
