import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";
import { messageMediaSchema, reactionSchema } from "../lib/message-media.ts";

/**
 * Every forum sits in one of the twenty Forooms topics (the same list as the
 * feed). A forum takes its colour from its topic.
 */
export const FORUM_CATEGORIES = [
  { id: "religion", name: "Religion & Spirituality", description: "Faith, belief, doubt and meaning.", color: "#C2690A" },
  { id: "politics", name: "Politics & Governance", description: "Power, policy and how we're governed.", color: "#5B6EE1" },
  { id: "relationships", name: "Relationships & Love", description: "Dating, friendship, marriage and heartbreak.", color: "#E0457B" },
  { id: "family", name: "Family & Parenting", description: "Raising children and the people we come home to.", color: "#D9485F" },
  { id: "education", name: "Education & Learning", description: "School, study and learning for life.", color: "#2B9FD8" },
  { id: "money", name: "Money & Finance", description: "Earning, saving, spending and debt.", color: "#2FA36B" },
  { id: "traditions", name: "Culture & Traditions", description: "Heritage, customs and where we come from.", color: "#C9892B" },
  { id: "health", name: "Health & Well-being", description: "Body, mind and looking after yourself.", color: "#27A79A" },
  { id: "technology", name: "Technology & Innovation", description: "Apps, AI and what's being built.", color: "#3D7BE0" },
  { id: "behaviour", name: "Human Behaviour", description: "Why people do what they do.", color: "#9B6BE0" },
  { id: "society", name: "Society & Social Issues", description: "The issues shaping how we live together.", color: "#E06A3D" },
  { id: "law", name: "Law, Justice & Rights", description: "Rights, fairness and the justice system.", color: "#6C7BD1" },
  { id: "business", name: "Business & Entrepreneurship", description: "Starting, running and growing a business.", color: "#D4A21B" },
  { id: "growth", name: "Personal Development", description: "Habits, purpose and becoming who you want to be.", color: "#EC5800" },
  { id: "environment", name: "Environment & Nature", description: "Climate, the outdoors and the world around us.", color: "#4CAF50" },
  { id: "sports", name: "Sports & Recreation", description: "Teams, games and staying active.", color: "#E8513A" },
  { id: "entertainment", name: "Entertainment & Media", description: "Music, film, shows and what we watch.", color: "#B648C9" },
  { id: "philosophy", name: "Philosophy & Morality", description: "Right, wrong and the big questions.", color: "#7C5CD6" },
  { id: "work", name: "Work & Career", description: "Jobs, careers and the work we do.", color: "#2E86AB" },
  { id: "history", name: "History & World Affairs", description: "The past, and what's happening around the world.", color: "#A0784B" },
] as const;

/** The first four categories (SpeakUp) and where their forums now live. */
const LEGACY_CATEGORIES: Record<string, string> = { faith: "religion", culture: "entertainment", youth: "growth" };

export const CATEGORY_IDS = FORUM_CATEGORIES.map((c) => c.id) as [string, ...string[]];

const forumSchema = new Schema(
  {
    // Old category ids stay valid so existing forums load until they're moved.
    categoryId: { type: String, enum: [...CATEGORY_IDS, ...Object.keys(LEGACY_CATEGORIES)], required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: "", trim: true, maxlength: 280 },
    avatarUrl: { type: String, default: null },
    coverUrl: { type: String, default: null },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    memberCount: { type: Number, default: 0, min: 0 },
    // Decaying activity, like a post's heat: messages and joins add to it.
    // Forum discovery sorts by it so living communities surface first.
    activity: { type: Number, default: 0 },
    activityAt: { type: Date, default: () => new Date() },
    // New forooms wait for the team ("pending") before anyone else sees them.
    status: { type: String, enum: ["pending", "live", "declined", "held", "removed"], default: "pending" },
    /** The team's note when it declines (shown to the creator). */
    reviewNote: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
    // What the owner and moderators set in the foroom's settings.
    settings: {
      // How many can listen in a live started here, unless the host picks.
      roomSize: { type: Number, default: 50, min: 10, max: 500 },
      // Who can start a live in the foroom's rooms.
      goLive: { type: String, enum: ["members", "moderators"], default: "members" },
      // Who can open a new room.
      openRooms: { type: String, enum: ["members", "moderators"], default: "moderators" },
    },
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
    // The role they had when banned: only the owner lifts a moderator's ban.
    bannedRole: { type: String, enum: [...FORUM_ROLES, null], default: null },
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
    name: { type: String, required: true, trim: true, maxlength: 60 },
    topic: { type: String, default: "", trim: true, maxlength: 140 },
    /** The moderator who opened the room; they can change its pinned item. */
    hostId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    /** "everyone" can read along; "members" is for the foroom's members only. */
    access: { type: String, enum: ["everyone", "members"], default: "everyone" },
    /** What's pinned at the top: a host banner (text) or a link. */
    pinned: {
      type: new Schema(
        { kind: { type: String, enum: ["banner", "link"], required: true }, text: { type: String, default: "", maxlength: 500 }, url: { type: String, default: null } },
        { _id: false },
      ),
      default: null,
    },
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
    // Text, or a photo, voice note, video or sticker (media can have a caption).
    body: { type: String, default: "", maxlength: 2000 },
    media: { type: messageMediaSchema, default: null },
    reactions: { type: [reactionSchema], default: [] },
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

/**
 * Moves forums from the first four categories onto the twenty topics. Runs at
 * boot; once nothing is left in an old category it changes nothing.
 */
export async function migrateForumCategories() {
  for (const [from, to] of Object.entries(LEGACY_CATEGORIES)) {
    await ForumModel.updateMany({ categoryId: from }, { $set: { categoryId: to } });
  }
}
