/**
 * The wire shapes the API actually returns.
 *
 * These mirror `server/src/modules/posts/serialize.ts` and
 * `server/src/modules/users/profile.ts`. Keep them in step with those files —
 * they are the contract, not a convenience.
 */

export type ApiAuthor = {
  id: string;
  /** Display casing, e.g. "AmaOwusu". Render it with an @ in front. */
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  avatarColor: string;
  /** The official @forooms account. */
  official?: boolean;
};

export type PostKind = "thought" | "question" | "prayer" | "testimony" | "poll" | "voice";
export type ReplyAudience = "everyone" | "following" | "mentioned";

/**
 * Quiet reactions beyond the heart. The heart (like) stays its own thing;
 * a viewer holds at most one of these per post, and picking another replaces it.
 *
 * - `with_you` — "I'm with you" (Agreement01Icon)
 * - `helped`   — "This helped" (BulbIcon)
 * - `needed`   — "Needed this" (Sun03Icon)
 */
export type ReactionType = "with_you" | "helped" | "needed";

export type ApiMedia = {
  /** `audio` is a finished track (music, spoken word); `voice` is a voice note. */
  kind: "photo" | "video" | "voice" | "audio";
  url: string;
  posterUrl: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  status: "processing" | "ready" | "failed";
  alt: string;
  /** Audio tracks: the track's name, shown on the player. */
  title?: string | null;
  /** Audio tracks: who made it, when it is not simply the post's author. */
  artist?: string | null;
  /** Audio tracks: square cover art. */
  artworkUrl?: string | null;
};

/**
 * Showcase formats for creative posts. Absent on ordinary posts.
 *
 * - `gallery`  — a set of artworks, swiped through.
 * - `track`    — a song or spoken piece: one `audio` media item.
 * - `premiere` — a video that unlocks at `premiereAt`; poster until then.
 * - `lyric`    — a poem or lyric, set in serif on a deep colour.
 */
export type PostFormat = "gallery" | "track" | "premiere" | "lyric";

export type ApiPoll = {
  options: { id: string; text: string; votes: number }[];
  endsAt: string | null;
};

export type ApiPost = {
  id: string;
  /**
   * Null when the post is anonymous — the server never sends the identity.
   * Every renderer has to handle this case; there is no fallback author.
   */
  author: ApiAuthor | null;
  isAnonymous: boolean;
  kind: PostKind;
  body: string;
  topic: string | null;
  scripture: string | null;
  media: ApiMedia[];
  poll: ApiPoll | null;
  parentId: string | null;
  rootId: string | null;
  replyAudience: ReplyAudience;
  /** The author turned comments off: no reply box. */
  commentsOff?: boolean;
  /** Set once the author has edited the text (ISO). */
  editedAt?: string | null;
  counts: { likes: number; replies: number; reposts: number };
  /** Per-type reaction counts. Missing types (or a missing map) mean 0. */
  reactions?: Partial<Record<ReactionType, number>>;
  createdAt: string;
  /** A creative showcase format; absent means an ordinary post. */
  format?: PostFormat | null;
  /** The background card a text post wears (see theme/cards.ts). */
  card?: string | null;
  /** Premieres only: when the video goes live (ISO). */
  premiereAt?: string | null;
  /** Ranked feeds only: why this post is here, e.g. "Because you're into Prayer". */
  reason?: string | null;
  /** Ranked feeds only: the slot it was served in, echoed back with events. */
  rank?: { source: string; position: number; session: string } | null;
  /** Null when signed out. `isAuthor` is true even on your own anonymous post. */
  viewer: {
    liked: boolean;
    saved: boolean;
    isAuthor: boolean;
    votedOptionId: string | null;
    /** The viewer's own reaction, if any. Absent on older servers. */
    reaction?: ReactionType | null;
  } | null;
};

export type PostPage = { posts: ApiPost[]; nextCursor: string | null };

export type ApiProfile = ApiAuthor & {
  /** Profile extras (Edit profile). */
  pronouns?: string;
  location?: string;
  link?: string;
  /** One emoji shown on the profile photo. */
  vibe?: string;
  /** The card behind the profile header (theme/cards.ts id). */
  profileCard?: string | null;
  /** Their own cover photo; wins over profileCard. */
  coverUrl?: string | null;
  /** friends: people who follow each other with this person. */
  counts: { followers: number; following: number; posts: number; friends?: number };
  /** Forums they're in. */
  forums?: { id: string; name: string; avatarUrl: string | null; coverUrl: string | null; role?: "owner" | "moderator" | "member" }[];
  /** Circles they started (public ones; all of yours on your own profile). */
  circles?: { id: string; name: string; color: string; memberCount: number; visibility: "private" | "public" }[];
  viewer: {
    isMe: boolean;
    isFollowing: boolean;
    followsYou: boolean;
    isBlocked: boolean;
  } | null;
};

/** In follower lists the server also says whether you follow each person. */
export type UserPage = { users: (ApiAuthor & { viewerFollowing?: boolean })[]; nextCursor: string | null };

/**
 * Media as sent when posting. A Cloudflare Stream video goes by `streamUid`
 * alone; the server fills in its URLs.
 */
export type PostMediaInput = {
  kind: ApiMedia["kind"];
  url?: string;
  streamUid?: string;
  posterUrl?: string | null;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
  alt?: string;
};

export type CreatePostInput = {
  /** "gallery" lets a post carry up to ten photos and videos (otherwise four). */
  format?: "gallery" | null;
  kind?: PostKind;
  body?: string;
  topic?: string | null;
  scripture?: string | null;
  isAnonymous?: boolean;
  replyAudience?: ReplyAudience;
  media?: PostMediaInput[];
  pollOptions?: string[];
  pollEndsAt?: string | null;
  parentId?: string | null;
  /** The background card a text post wears (theme/cards.ts ids). */
  card?: string | null;
};
