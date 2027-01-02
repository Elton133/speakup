import { z } from "zod";
import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

export const POST_KINDS = ["thought", "question", "prayer", "testimony", "poll", "voice"] as const;
export const REPLY_AUDIENCES = ["everyone", "following", "mentioned"] as const;
export const MEDIA_KINDS = ["photo", "video", "voice", "audio"] as const;
/** Creative showcase formats. Absent on an ordinary post. */
export const POST_FORMATS = ["gallery", "track", "premiere", "lyric"] as const;
/** The background cards a text post can wear (the app draws them; keep in step with its theme/cards.ts). */
export const POST_CARDS = [
  "red-1", "red-2", "red-3", "red-4", "orange-1", "orange-2", "orange-3", "orange-4", "yellow-1", "yellow-2", "yellow-3", "yellow-4", "green-1", "green-2", "green-3", "green-4", "blue-1", "blue-2", "blue-3", "blue-4", "purple-1", "purple-2", "purple-3", "purple-4", "gray-1", "gray-2", "gray-3", "gray-4", "lagoon",
] as const;
/** Cards no longer offered. Older app versions may still send one: it's read as "no card". */
const RETIRED_CARDS = ["kente", "aurora"] as const;
/** A card from a request: a current one, or null for none or a retired one. */
export const cardInput = z
  .enum([...POST_CARDS, ...RETIRED_CARDS])
  .transform((c) => ((RETIRED_CARDS as readonly string[]).includes(c) ? null : (c as (typeof POST_CARDS)[number])));

const mediaSchema = new Schema(
  {
    kind: { type: String, enum: MEDIA_KINDS, required: true },
    url: { type: String, required: true },
    // Still frame for video and the waveform peak data for voice. Without a
    // poster the feed shows a black rectangle until the first frame decodes.
    posterUrl: { type: String, default: null },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    durationMs: { type: Number, default: null },
    // Required before a video is playable; uploads land as "processing".
    status: { type: String, enum: ["processing", "ready", "failed"], default: "ready" },
    /** Cloudflare Stream video id; the server derives the URLs from it. */
    streamUid: { type: String, default: null },
    alt: { type: String, default: "", maxlength: 300 },
  },
  { _id: false },
);

const pollOptionSchema = new Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: 80 },
    // Denormalised; the authoritative record is one PollVote row per voter, so
    // this can always be rebuilt if it drifts.
    votes: { type: Number, default: 0, min: 0 },
  },
  { _id: true },
);

const postSchema = new Schema(
  {
    // ALWAYS stored, even on an anonymous post. Anonymity is a presentation
    // rule applied by the serialiser, never an absence of data — moderation,
    // rate limiting and abuse review all need to know who wrote it. The
    // guarantee is that `serializePost` is the only thing that ever puts an
    // author on the wire, and it withholds the identity when `isAnonymous`.
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    isAnonymous: { type: Boolean, default: false },

    kind: { type: String, enum: POST_KINDS, default: "thought" },
    body: { type: String, default: "", maxlength: 600 },
    topic: { type: String, default: null, trim: true, maxlength: 40 },
    // Lowercased `topic`, set on save. Taste profiles and topic retrieval key on
    // this so "Prayer", "prayer " and "PRAYER" are one interest.
    topicKey: { type: String, default: null },
    // Free text like "Matthew 5:16" — a reference, not a foreign key, because
    // people cite ranges and paraphrases the reader still wants to see.
    scripture: { type: String, default: null, trim: true, maxlength: 60 },

    media: { type: [mediaSchema], default: [] },
    format: { type: String, enum: [...POST_FORMATS, null], default: null },
    /** The background card a text post wears; null for older posts (the app picks one from the id). */
    card: { type: String, default: null },
    /** Premieres only: when the video goes live. */
    premiereAt: { type: Date, default: null },
    poll: {
      type: new Schema(
        {
          options: { type: [pollOptionSchema], required: true },
          endsAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },

    // Set when this post is a reply. Replies live in the same collection so a
    // reply can itself be liked, reported and replied to with no special cases.
    parentId: { type: Schema.Types.ObjectId, ref: "Post", default: null },
    // The thread this belongs to — the top-level ancestor. Denormalised so a
    // whole conversation is one indexed query instead of a recursive walk.
    rootId: { type: Schema.Types.ObjectId, ref: "Post", default: null },

    replyAudience: { type: String, enum: REPLY_AUDIENCES, default: "everyone" },
    /**
     * People @mentioned in the body (posts/mentions.ts), kept in step on edit.
     * They are told, and may reply when replyAudience is "mentioned".
     */
    mentionIds: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
    /** The author turned comments off: no new replies (existing ones stay). */
    commentsOff: { type: Boolean, default: false },
    /** When the author last changed the text (PATCH /posts/:id). */
    editedAt: { type: Date, default: null },

    // Denormalised counters, moved with $inc. Counting on read would cost three
    // extra queries per post — sixty for a twenty-post feed page.
    likeCount: { type: Number, default: 0, min: 0 },
    replyCount: { type: Number, default: 0, min: 0 },
    repostCount: { type: Number, default: 0, min: 0 },

    // Per-type counts for the quiet reactions ("I'm with you", ...).
    reactionCounts: {
      with_you: { type: Number, default: 0, min: 0 },
      helped: { type: Number, default: 0, min: 0 },
      needed: { type: Number, default: 0, min: 0 },
    },

    // What the ranking system knows about how people respond to this post.
    // Counters only; rates are derived at read time with a prior (see
    // feed/score.ts) so a post with 2 views and 1 like is not "50% engaging".
    stats: {
      impressions: { type: Number, default: 0 },
      viewers: { type: Number, default: 0 },
      dwellMs: { type: Number, default: 0 },
      opens: { type: Number, default: 0 },
      saves: { type: Number, default: 0 },
      shares: { type: Number, default: 0 },
      reactions: { type: Number, default: 0 },
      seeMore: { type: Number, default: 0 },
      seeLess: { type: Number, default: 0 },
      reports: { type: Number, default: 0 },
      // Conversation health: replies that add something (see isMeaningful),
      // and how many different people replied. Raw reply counts reward
      // provocation; these reward conversation.
      meaningfulReplies: { type: Number, default: 0 },
      participants: { type: Number, default: 0 },
      // Trending momentum: a decaying sum of engagement weight. `heat` is the
      // value as of `heatAt`; readers decay it to now. A job re-bases it every
      // few minutes so the index on it stays a fair ordering.
      heat: { type: Number, default: 0 },
      heatAt: { type: Date, default: () => new Date() },
    },

    // "held": saved but kept out of every feed until a person reviews it
    // (moderation was unsure, or could not run). "removed": taken down by a
    // moderator. Only the author ever sees a non-live post.
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
    // Set by staff to feature a post as an editorial pick. Editorial picks
    // anchor new members' feeds and fill ~10% of everyone's.
    featuredAt: { type: Date, default: null },
    featuredBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    /** The writer seemed at risk; the app showed support resources. */
    crisisFlag: { type: Boolean, default: false },

    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// The author's own timeline, and the profile post count.
postSchema.index({ authorId: 1, _id: -1 });
// Replies of a post, oldest first — the order a conversation reads in.
postSchema.index({ parentId: 1, _id: 1 });
// Every post in a thread.
postSchema.index({ rootId: 1, _id: 1 });
// The reverse-chronological feed, restricted to top-level posts.
postSchema.index({ parentId: 1, _id: -1 });
// Candidate retrieval for the ranked feed: trending, and trending in a topic.
postSchema.index({ parentId: 1, deletedAt: 1, "stats.heat": -1 });
postSchema.index({ topicKey: 1, parentId: 1, "stats.heat": -1 });
// Search (GET /search). Mongo's text index is the starting point; Atlas
// Search replaces it when the corpus needs typo tolerance and ranking.
postSchema.index({ body: "text", topic: "text" }, { weights: { topic: 3, body: 1 }, name: "post_text" });
postSchema.index({ featuredAt: -1 }, { partialFilterExpression: { featuredAt: { $type: "date" } } });

postSchema.pre("validate", function () {
  this.topicKey = topicKeyOf(this.topic);
});

/** The normalised form of a topic, shared by posts and taste profiles. */
export function topicKeyOf(topic: string | null | undefined) {
  const key = topic?.trim().toLowerCase();
  return key ? key : null;
}

export type Post = InferSchemaType<typeof postSchema>;
export type PostDoc = HydratedDocument<Post>;
export const PostModel = model("Post", postSchema);
