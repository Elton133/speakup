/** Wire types, shared with the app (mobile/src/api/types.ts). */

export type Author = {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  avatarColor: string;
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
  poll: { options: { id: string; text: string; votes: number }[]; endsAt: string | null } | null;
  parentId: string | null;
  replyAudience: string;
  counts: { likes: number; replies: number; reposts: number };
  reactions?: Partial<Record<ReactionType, number>>;
  createdAt: string;
  viewer: { liked: boolean; saved: boolean; isAuthor: boolean; votedOptionId: string | null; reaction?: ReactionType | null } | null;
  /** Ranked feeds only. */
  reason?: string | null;
  rank?: { source: string; position: number; session: string } | null;
};

export type PostPage = { posts: Post[]; nextCursor: string | null };

export type Profile = Author & {
  counts: { followers: number; following: number; posts: number };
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
  read: boolean;
  createdAt: string;
};

export type ForumChannel = { id: string; forumId: string; name: string; topic: string; lastMessageAt: string | null; messageCount: number; activeNow: number; typing: string[] };

export type Forum = {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  color: string;
  coverUrl: string | null;
  memberCount: number;
  moderators: (Author & { role: "owner" | "moderator" })[];
  channels: ForumChannel[];
  createdAt: string;
  viewerRole: "owner" | "moderator" | "member" | null;
  activeNow: number;
  liveChannelId: string | null;
};

export type ChannelMessage = {
  id: string;
  channelId: string;
  author: Author;
  body: string;
  createdAt: string;
  replyTo: { id: string; authorName: string; body: string } | null;
};
