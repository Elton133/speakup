import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

/** The fixed categories every forum belongs to. Mirrors the app. */
export const FORUM_CATEGORIES = [
  { id: "faith", name: "Faith & Scripture", description: "Bible study, theology and honest questions.", color: "#C2690A" },
  { id: "family", name: "Family & Parenting", description: "Raising children, marriage, what kids are exposed to.", color: "#D9485F" },
  { id: "culture", name: "Culture & Media", description: "What culture, school and media are teaching, and how to answer.", color: "#2B6CB0" },
  { id: "youth", name: "Youth, Campus & Outreach", description: "Teens, students, and serving beyond the walls.", color: "#0F7A6C" },
] as const;
export const CATEGORY_IDS = FORUM_CATEGORIES.map((c) => c.id) as [string, ...string[]];

const forumSchema = new Schema(
  {
    categoryId: { type: String, enum: CATEGORY_IDS, required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: "", trim: true, maxlength: 280 },
    coverUrl: { type: String, default: null },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    memberCount: { type: Number, default: 0, min: 0 },
    // Decaying activity, like a post's heat: messages and joins add to it.
    // Forum discovery sorts by it so living communities surface first.
    activity: { type: Number, default: 0 },
    activityAt: { type: Date, default: () => new Date() },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
forumSchema.index({ categoryId: 1, status: 1, activity: -1 });
forumSchema.index({ status: 1, activity: -1 });
export type Forum = InferSchemaType<typeof forumSchema>;
export type ForumDoc = HydratedDocument<Forum>;
export const ForumModel = model("Forum", forumSchema);

export const FORUM_ROLES = ["owner", "moderator", "member"] as const;
export type ForumRole = (typeof FORUM_ROLES)[number];

const memberSchema = new Schema(
  {
    forumId: { type: Schema.Types.ObjectId, ref: "Forum", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: FORUM_ROLES, default: "member" },
    // Stays a member, but hears nothing from this forum.
    muted: { type: Boolean, default: false },
    // Removed by a moderator: cannot rejoin until lifted.
    bannedAt: { type: Date, default: null },
    lastReadAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);
memberSchema.index({ forumId: 1, userId: 1 }, { unique: true });
memberSchema.index({ userId: 1, createdAt: -1 });
memberSchema.index({ forumId: 1, role: 1 });
export const ForumMemberModel = model("ForumMember", memberSchema);

const channelSchema = new Schema(
  {
    forumId: { type: Schema.Types.ObjectId, ref: "Forum", required: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    topic: { type: String, default: "", trim: true, maxlength: 140 },
    messageCount: { type: Number, default: 0 },
    lastMessageAt: { type: Date, default: null },
    position: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false },
);
channelSchema.index({ forumId: 1, position: 1 });
export const ForumChannelModel = model("ForumChannel", channelSchema);

const messageSchema = new Schema(
  {
    forumId: { type: Schema.Types.ObjectId, ref: "Forum", required: true },
    channelId: { type: Schema.Types.ObjectId, ref: "ForumChannel", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, maxlength: 2000 },
    replyToId: { type: Schema.Types.ObjectId, default: null },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);
messageSchema.index({ channelId: 1, _id: -1 });
export type ChannelMessage = InferSchemaType<typeof messageSchema>;
export const ChannelMessageModel = model("ChannelMessage", messageSchema);

const inviteSchema = new Schema(
  {
    code: { type: String, required: true },
    forumId: { type: Schema.Types.ObjectId, ref: "Forum", required: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    uses: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false },
);
inviteSchema.index({ code: 1 }, { unique: true });
inviteSchema.index({ forumId: 1, invitedBy: 1, expiresAt: -1 });
export const ForumInviteModel = model("ForumInvite", inviteSchema);
