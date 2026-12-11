/**
 * Every query key in the app, in one place.
 *
 * All post-bearing keys start with `"posts"` so a single like can patch the
 * same post everywhere it is cached — the home feed, explore, the detail
 * screen, a thread and the saved list — with one `setQueriesData` call. Adding
 * a post-bearing query under a different root silently opts it out of that.
 */
export const qk = {
  posts: ["posts"] as const,
  feed: () => ["posts", "feed"] as const,
  explore: () => ["posts", "explore"] as const,
  post: (id: string) => ["posts", "detail", id] as const,
  replies: (id: string) => ["posts", "replies", id] as const,
  saved: () => ["posts", "saved"] as const,
  byAuthor: (handle: string) => ["posts", "author", handle] as const,
  topic: (topic: string) => ["posts", "topic", topic] as const,

  users: ["users"] as const,
  profile: (handle: string) => ["users", "profile", handle] as const,
  followers: (handle: string) => ["users", "followers", handle] as const,
  following: (handle: string) => ["users", "following", handle] as const,
};
