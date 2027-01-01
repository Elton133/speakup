/** Wire types, shared with the app (mobile/src/api/types.ts). */

export type Author = {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  avatarColor: string;
  /** The official @forooms account: gets the official badge everywhere. */
  official?: boolean;
};

export type Media = {
  kind: "photo" | "video" | "voice" | "audio";
  url: string;
  posterUrl: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  status: "processing" | "ready" | "failed";
  alt: string;
  /** Audio tracks only. */
  title?: string | null;
  artist?: string | null;
  artworkUrl?: string | null;
};

/** Media as sent when posting. A Cloudflare Stream video goes by `streamUid` alone. */
export type PostMediaInput = {
  kind: Media["kind"];
  url?: string;
  streamUid?: string;
  posterUrl?: string | null;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
  alt?: string;
};

export type CreatePostInput = {
  kind?: string;
  body?: string;
  topic?: string | null;
  scripture?: string | null;
  isAnonymous?: boolean;
  replyAudience?: "everyone" | "following" | "mentioned";
  media?: PostMediaInput[];
  /** "gallery" lets a post carry up to ten photos and videos (otherwise four). */
  format?: "gallery" | null;
  card?: string | null;
  pollOptions?: string[];
  pollEndsAt?: string | null;
  parentId?: string | null;
};

export type ReactionType = "with_you" | "helped" | "needed";

export type Post = {
  id: string;
  author: Author | null;
  isAnonymous: boolean;
  kind: string;
  body: string;
  topic: string | null;
  scripture: string | null;
  media: Media[];
  format: string | null;
  /** The art card a text post wears (lib/cards.ts ids). */
  card?: string | null;
  premiereAt?: string | null;
  rootId?: string | null;
  poll: { options: { id: string; text: string; votes: number }[]; endsAt: string | null } | null;
  parentId: string | null;
  replyAudience: string;
  counts: { likes: number; replies: number; reposts: number };
  reactions?: Partial<Record<ReactionType, number>>;
  createdAt: string;
  /** The author turned replies off; the ones already there stay. */
  commentsOff?: boolean;
  /** Set once the author has edited the text (ISO). */
  editedAt?: string | null;
  viewer: { liked: boolean; saved: boolean; isAuthor: boolean; votedOptionId: string | null; reaction?: ReactionType | null } | null;
  /** Ranked feeds only. */
  reason?: string | null;
  rank?: { source: string; position: number; session: string } | null;
};

export type PostPage = { posts: Post[]; nextCursor: string | null };

export type Profile = Author & {
  counts: { followers: number; following: number; posts: number; friends?: number };
  pronouns?: string;
  location?: string;
  link?: string;
  vibe?: string;
  profileCard?: string | null;
  coverUrl?: string | null;
  forums?: { id: string; name: string; avatarUrl: string | null; coverUrl: string | null; role?: "owner" | "moderator" | "member" }[];
  circles?: { id: string; name: string; color: string; memberCount: number; visibility: string }[];
  viewer: { isMe: boolean; isFollowing: boolean; followsYou: boolean; isBlocked: boolean } | null;
};

export type Notification = {
  id: string;
  type: string;
  text: string;
  actors: Author[];
  actorCount: number;
  postId: string | null;
  forumId: string | null;
  channelId: string | null;
  /** A live room it's about: a circle went live, or a seat in a full room. */
  liveId?: string | null;
  read: boolean;
  createdAt: string;
};

export type RoomPin = { kind: "banner" | "link"; text: string; url: string | null };

export type ForumChannel = {
  id: string;
  forumId: string;
  name: string;
  topic: string;
  lastMessageAt: string | null;
  messageCount: number;
  activeNow: number;
  typing: string[];
  /** "members": only the foroom's members can read it. */
  access?: "everyone" | "members";
  pinned?: RoomPin | null;
  hostId?: string | null;
};

export type Forum = {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  color: string;
  avatarUrl?: string | null;
  coverUrl: string | null;
  memberCount: number;
  moderators: (Author & { role: "owner" | "moderator" })[];
  channels: ForumChannel[];
  createdAt: string;
  viewerRole: "owner" | "moderator" | "member" | null;
  /** You muted it: no notifications from it. */
  viewerMuted?: boolean;
  activeNow: number;
  liveChannelId: string | null;
  /** Set by the owner and moderators. Missing on older servers. */
  settings?: ForumSettings;
};

export type ForumSettings = {
  /** How many can listen in a live started here, unless the host picks. */
  roomSize: number;
  /** Who can start a live in its rooms. */
  goLive: "members" | "moderators";
  /** Who can open a new room. */
  openRooms: "members" | "moderators";
};

export type ChannelMessage = {
  id: string;
  channelId: string;
  author: Author;
  body: string;
  createdAt: string;
  replyTo: { id: string; authorName: string; body: string } | null;
  media?: MessageMedia | null;
  reactions?: MessageReaction[];
  held?: boolean;
};

/**
 * What a chat message (DMs, circles, foroom rooms) can carry besides text.
 * Same union as the server (server/src/lib/message-media.ts).
 */
export type MessageMedia =
  | { kind: "photo" | "voice" | "video"; url: string; width?: number | null; height?: number | null; durationMs?: number | null; sticker?: null; source?: null }
  /** The Forooms pack, drawn from its id. */
  | { kind: "sticker"; sticker: string; source?: "pack" | null; url?: null; width?: null; height?: null; durationMs?: null }
  /** A sticker by its picture: animated emoji, GIPHY, or one someone made. */
  | { kind: "sticker"; source: "emoji" | "giphy" | "custom"; url: string; width?: number | null; height?: number | null; sticker?: string | null; durationMs?: null }
  /** A GIF from GIPHY. */
  | { kind: "gif"; url: string; width?: number | null; height?: number | null; source?: "giphy" | null; sticker?: null; durationMs?: null };

/** Tapbacks the server accepts on chat messages. */
export const TAPBACKS = ["❤️", "👍", "👎", "😂", "‼️", "❓"] as const;
export type MessageReaction = { emoji: string; count: number; mine: boolean };
