import { fetch } from "expo/fetch";
import { assertSupabaseConfigured, supabase } from "@/lib/supabase";

export type CommunityMedia = {
  id: string;
  kind: "video" | "audio" | "image";
  url: string;
  mimeType: string;
};
export type CommunityComment = {
  id: string;
  author: string;
  authorId: string;
  body: string;
  createdAt: string;
  likes: number;
  liked: boolean;
  /** null for a top-level reply; otherwise the reply it answers. */
  parentId: string | null;
  /** True when the person who wrote the thought is the one replying. */
  byAuthor: boolean;
  ownedByMe: boolean;
};
export type CommunityPost = {
  id: string;
  createdAt: string;
  author: string;
  authorId: string;
  topic: string;
  quote?: string;
  body: string;
  likes: number;
  comments: number;
  commentList: CommunityComment[];
  liked: boolean;
  saved: boolean;
  ownedByMe: boolean;
  anonymous: boolean;
  media: CommunityMedia[];
};

type PostRow = {
  id: string;
  created_at: string;
  author_id: string;
  topic: string;
  body: string;
  quote: string | null;
  is_anonymous: boolean;
  profiles: { display_name: string } | null;
  post_likes: Array<{ user_id: string }>;
  comments: Array<{
    id: string;
    author_id: string;
    parent_comment_id: string | null;
    body: string;
    created_at: string;
    is_anonymous: boolean;
    profiles: { display_name: string } | null;
    comment_likes: Array<{ user_id: string }>;
  }>;
  post_media: Array<{
    id: string;
    kind: "video" | "audio" | "image";
    public_url: string;
    mime_type: string;
  }>;
};

const POST_SELECT =
  "id,created_at,author_id,topic,body,quote,is_anonymous,profiles!posts_author_id_fkey(display_name),post_likes(user_id),comments(id,author_id,parent_comment_id,body,created_at,is_anonymous,profiles!comments_author_id_fkey(display_name),comment_likes(user_id)),post_media(id,kind,public_url,mime_type)";

export async function ensureCommunityUser() {
  assertSupabaseConfigured();
  const { data } = await supabase.auth.getUser();
  if (data.user) return data.user;
  const { data: signed, error } = await supabase.auth.signInAnonymously({
    options: { data: { display_name: "Guest seeker" } },
  });
  if (error || !signed.user) throw error || new Error("Anonymous account could not be created.");
  return signed.user;
}

function mapPost(row: PostRow, userId: string | undefined, saved: Set<string>): CommunityPost {
  const anonymous = row.is_anonymous;
  return {
    id: row.id,
    createdAt: row.created_at,
    authorId: row.author_id,
    author: anonymous ? "Anonymous" : row.profiles?.display_name || "SpeakUp member",
    topic: row.topic,
    quote: row.quote || undefined,
    body: row.body,
    likes: row.post_likes.length,
    liked: Boolean(userId && row.post_likes.some((like) => like.user_id === userId)),
    comments: row.comments.length,
    saved: saved.has(row.id),
    ownedByMe: row.author_id === userId,
    anonymous,
    commentList: row.comments
      .map((comment) => ({
        id: comment.id,
        author: comment.is_anonymous ? "Anonymous" : comment.profiles?.display_name || "Member",
        authorId: comment.author_id,
        body: comment.body,
        createdAt: comment.created_at,
        likes: comment.comment_likes.length,
        liked: Boolean(userId && comment.comment_likes.some((like) => like.user_id === userId)),
        parentId: comment.parent_comment_id,
        byAuthor: comment.author_id === row.author_id,
        ownedByMe: comment.author_id === userId,
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    media: (row.post_media || []).map((media) => ({
      id: media.id,
      kind: media.kind,
      url: media.public_url,
      mimeType: media.mime_type,
    })),
  };
}

export async function loadFeed(search = "") {
  assertSupabaseConfigured();
  const { data: auth } = await supabase.auth.getUser();
  let query = supabase
    .from("posts")
    .select(POST_SELECT)
    .order("created_at", { ascending: false })
    .limit(30);
  const term = search.trim().replace(/[,()%_\\*]/g, " ");
  if (term) query = query.or(`body.ilike.%${term}%,quote.ilike.%${term}%,topic.ilike.%${term}%`);
  const [
    { data, error },
    { data: savedRows },
    { data: blockedRows },
    { data: hiddenRows },
    { data: mutedRows },
  ] = await Promise.all([
    query,
    auth.user ? supabase.from("saved_posts").select("post_id") : Promise.resolve({ data: [] }),
    auth.user
      ? supabase.from("blocked_members").select("blocked_id").eq("blocker_id", auth.user.id)
      : Promise.resolve({ data: [] }),
    auth.user
      ? supabase.from("hidden_posts").select("post_id").eq("user_id", auth.user.id)
      : Promise.resolve({ data: [] }),
    auth.user
      ? supabase.from("muted_topics").select("topic").eq("user_id", auth.user.id)
      : Promise.resolve({ data: [] }),
  ]);
  if (error) throw error;
  const saved = new Set((savedRows || []).map((row) => row.post_id as string));
  const blocked = new Set((blockedRows || []).map((row) => row.blocked_id as string));
  const hidden = new Set((hiddenRows || []).map((row) => row.post_id as string));
  const muted = new Set((mutedRows || []).map((row) => String(row.topic).toLowerCase()));
  return ((data || []) as unknown as PostRow[])
    .filter(
      (row) =>
        !blocked.has(row.author_id) && !hidden.has(row.id) && !muted.has(row.topic.toLowerCase()),
    )
    .map((row) => mapPost(row, auth.user?.id, saved));
}

export async function searchCommunityFeed(search: string, offset = 0, limit = 20) {
  assertSupabaseConfigured();
  const term = search.trim();
  if (!term) return [];
  const { data: ranked, error: rankError } = await supabase.rpc("search_speakup", {
    search_term: term,
    result_limit: limit,
    result_offset: offset,
  });
  if (rankError) throw rankError;
  const ids = (ranked || []).map((row: { id: string }) => row.id);
  if (!ids.length) return [];
  const { data: auth } = await supabase.auth.getUser();
  const [
    { data, error },
    { data: savedRows },
    { data: blockedRows },
    { data: hiddenRows },
    { data: mutedRows },
  ] = await Promise.all([
    supabase.from("posts").select(POST_SELECT).in("id", ids),
    auth.user
      ? supabase.from("saved_posts").select("post_id").eq("user_id", auth.user.id)
      : Promise.resolve({ data: [] }),
    auth.user
      ? supabase.from("blocked_members").select("blocked_id").eq("blocker_id", auth.user.id)
      : Promise.resolve({ data: [] }),
    auth.user
      ? supabase.from("hidden_posts").select("post_id").eq("user_id", auth.user.id)
      : Promise.resolve({ data: [] }),
    auth.user
      ? supabase.from("muted_topics").select("topic").eq("user_id", auth.user.id)
      : Promise.resolve({ data: [] }),
  ]);
  if (error) throw error;
  const saved = new Set((savedRows || []).map((row) => row.post_id as string));
  const blocked = new Set((blockedRows || []).map((row) => row.blocked_id as string));
  const hidden = new Set((hiddenRows || []).map((row) => row.post_id as string));
  const muted = new Set((mutedRows || []).map((row) => String(row.topic).toLowerCase()));
  const order = new Map<string, number>(
    ids.map((id: string, index: number) => [id, index] as [string, number]),
  );
  return ((data || []) as unknown as PostRow[])
    .filter(
      (row) =>
        !blocked.has(row.author_id) && !hidden.has(row.id) && !muted.has(row.topic.toLowerCase()),
    )
    .sort((a, b) => (order.get(a.id) || 0) - (order.get(b.id) || 0))
    .map((row) => mapPost(row, auth.user?.id, saved));
}

export async function loadSavedFeed() {
  const user = await ensureCommunityUser();
  const { data: savedRows, error: savedError } = await supabase
    .from("saved_posts")
    .select("post_id")
    .eq("user_id", user.id);
  if (savedError) throw savedError;
  const ids = (savedRows || []).map((row) => row.post_id as string);
  if (!ids.length) return [];
  const { data, error } = await supabase.from("posts").select(POST_SELECT).in("id", ids);
  if (error) throw error;
  const saved = new Set(ids);
  return ((data || []) as unknown as PostRow[]).map((row) => mapPost(row, user.id, saved));
}

export async function loadPost(id: string) {
  assertSupabaseConfigured();
  const { data: auth } = await supabase.auth.getUser();
  const [{ data, error }, { data: savedRow }] = await Promise.all([
    supabase.from("posts").select(POST_SELECT).eq("id", id).single(),
    auth.user
      ? supabase.from("saved_posts").select("post_id").eq("post_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (error) throw error;
  return mapPost(data as unknown as PostRow, auth.user?.id, new Set(savedRow ? [id] : []));
}

export async function toggleLike(postId: string, liked: boolean) {
  const user = await ensureCommunityUser();
  const query = supabase.from("post_likes");
  const { error } = liked
    ? await query.insert({ post_id: postId, user_id: user.id })
    : await query.delete().eq("post_id", postId).eq("user_id", user.id);
  if (error) throw error;
  if (liked) dispatchInteractionPush(postId, "like");
}

export async function toggleSaved(postId: string, saved: boolean) {
  const user = await ensureCommunityUser();
  const query = supabase.from("saved_posts");
  const { error } = saved
    ? await query.insert({ post_id: postId, user_id: user.id })
    : await query.delete().eq("post_id", postId).eq("user_id", user.id);
  if (error) throw error;
}

export async function addComment(postId: string, body: string, parentId?: string | null) {
  const user = await ensureCommunityUser();
  const { error } = await supabase.from("comments").insert({
    post_id: postId,
    author_id: user.id,
    body: body.trim(),
    is_anonymous: Boolean(user.is_anonymous),
    parent_comment_id: parentId ?? null,
  });
  if (error) throw error;
  dispatchInteractionPush(postId, "comment");
}

function dispatchInteractionPush(postId: string, kind: "like" | "comment") {
  supabase.auth.getSession().then(({ data }) => {
    const token = data.session?.access_token;
    if (!token) return;
    const baseUrl = process.env.EXPO_PUBLIC_WEB_URL || "https://speakup.forum";
    fetch(`${baseUrl}/api/push/interaction`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ postId, kind }),
    }).catch(() => undefined);
  });
}

/** `comment_likes` was already populated and read; this makes it writable. */
export async function toggleCommentLike(commentId: string, liked: boolean) {
  const user = await ensureCommunityUser();
  const query = supabase.from("comment_likes");
  const { error } = liked
    ? await query.insert({ comment_id: commentId, user_id: user.id })
    : await query.delete().eq("comment_id", commentId).eq("user_id", user.id);
  if (error) throw error;
}

export async function createPost(input: {
  topic: string;
  quote?: string;
  body: string;
  anonymous: boolean;
}) {
  const user = await ensureCommunityUser();
  const { data, error } = await supabase
    .from("posts")
    .insert({
      author_id: user.id,
      topic: input.topic,
      quote: input.quote || null,
      body: input.body,
      is_anonymous: Boolean(user.is_anonymous || input.anonymous),
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function uploadPostMedia(
  postId: string,
  asset: { uri: string; fileName?: string | null; mimeType?: string | null; fileSize?: number },
  onProgress?: (progress: number, label: string) => void,
) {
  onProgress?.(0.08, "Preparing media…");
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) throw new Error("Sign in before uploading media.");
  const blob = await (await fetch(asset.uri)).blob();
  onProgress?.(0.2, "Requesting a secure upload…");
  const mimeType = asset.mimeType || blob.type || "application/octet-stream";
  const baseUrl = process.env.EXPO_PUBLIC_WEB_URL || "https://speakup.forum";
  const signed = await fetch(`${baseUrl}/api/media/upload-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      fileName: asset.fileName || `speakup-${Date.now()}`,
      mimeType,
      size: asset.fileSize || blob.size,
    }),
  });
  const prepared = (await signed.json()) as {
    uploadUrl?: string;
    key?: string;
    publicUrl?: string;
    kind?: string;
    mimeType?: string;
    size?: number;
    error?: string;
  };
  if (!signed.ok || !prepared.uploadUrl)
    throw new Error(prepared.error || "Media upload could not start.");
  onProgress?.(0.38, "Uploading to Cloudflare…");
  const uploaded = await fetch(prepared.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": mimeType },
    body: blob,
  });
  if (!uploaded.ok) throw new Error("Cloudflare could not receive the media.");
  onProgress?.(0.88, "Finishing your post…");
  const user = await ensureCommunityUser();
  const { error } = await supabase.from("post_media").insert({
    post_id: postId,
    uploader_id: user.id,
    kind: prepared.kind,
    object_key: prepared.key,
    public_url: prepared.publicUrl,
    mime_type: prepared.mimeType,
    size_bytes: prepared.size,
  });
  if (error) throw error;
  onProgress?.(1, "Upload complete");
}

export type NoticeKind = "comment" | "like" | "community";
export type Notice = {
  id: string;
  kind: NoticeKind;
  message: string;
  post_id: string | null;
  is_read: boolean;
  created_at: string;
};

export async function loadNotices(): Promise<Notice[]> {
  const user = await ensureCommunityUser();
  const { data, error } = await supabase
    .from("notifications")
    .select("id,kind,message,post_id,is_read,created_at")
    .eq("recipient_id", user.id)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw error;
  return (data || []) as Notice[];
}

/** Flips `is_read`; the recipient-scoped RLS update policy allows this. */
export async function markNoticesRead(ids: string[]) {
  if (!ids.length) return;
  const user = await ensureCommunityUser();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("recipient_id", user.id)
    .in("id", ids);
  if (error) throw error;
}

export type NotificationPreferences = {
  likes: boolean;
  comments: boolean;
  community: boolean;
  pushEnabled: boolean;
};

const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  likes: true,
  comments: true,
  community: true,
  pushEnabled: false,
};

export async function loadNotificationPreferences(): Promise<NotificationPreferences> {
  const user = await ensureCommunityUser();
  const { data, error } = await supabase
    .from("notification_preferences")
    .select("likes,comments,community,push_enabled")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return DEFAULT_NOTIFICATION_PREFERENCES;
  return {
    likes: data.likes,
    comments: data.comments,
    community: data.community,
    pushEnabled: data.push_enabled,
  };
}

export async function updateNotificationPreferences(preferences: NotificationPreferences) {
  const user = await ensureCommunityUser();
  const { error } = await supabase.from("notification_preferences").upsert({
    user_id: user.id,
    likes: preferences.likes,
    comments: preferences.comments,
    community: preferences.community,
    push_enabled: preferences.pushEnabled,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function loadProfile() {
  const user = await ensureCommunityUser();
  const [{ data: profile }, { count: thoughts }, { count: saved }] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name,bio,is_discoverable")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("author_id", user.id),
    supabase
      .from("saved_posts")
      .select("post_id", { count: "exact", head: true })
      .eq("user_id", user.id),
  ]);
  return {
    user,
    displayName: profile?.display_name || user.user_metadata.display_name || "Guest seeker",
    bio: profile?.bio || null,
    isDiscoverable: profile?.is_discoverable || false,
    thoughts: thoughts || 0,
    saved: saved || 0,
  };
}

export type LightDay = { date: string; count: number };
export type LightJourney = {
  /** Ascending, one entry per day, oldest first. */
  days: LightDay[];
  daysLit: number;
  /** Distinct people who liked or responded to your thoughts, you excluded. */
  peopleHelped: number;
  month: {
    label: string;
    thoughts: number;
    responses: number;
    peopleReached: number;
    daysLit: number;
    topTopic: string | null;
  };
};

const JOURNEY_DAYS = 84; // 12 weeks, the width of the history grid

function utcDay(value: string) {
  return new Date(value).toISOString().slice(0, 10);
}

/**
 * The You screen's light history and monthly recap.
 *
 * Everything here is derived from posts, comments and likes that already exist —
 * `user_light_progress` only stores current totals, not a per-day trail — so the
 * trail is reconstructed from the days the member actually posted or responded,
 * which is exactly what the light triggers award points for.
 */
export async function loadLightJourney(): Promise<LightJourney> {
  const user = await ensureCommunityUser();
  const since = new Date(Date.now() - (JOURNEY_DAYS - 1) * 86_400_000);
  const sinceIso = new Date(
    Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), since.getUTCDate()),
  ).toISOString();

  const [{ data: myPosts }, { data: myComments }] = await Promise.all([
    supabase.from("posts").select("id,created_at,topic").eq("author_id", user.id),
    supabase
      .from("comments")
      .select("created_at")
      .eq("author_id", user.id)
      .gte("created_at", sinceIso),
  ]);

  const posts = myPosts || [];
  // Realistic author volumes are small; the cap keeps the `in` filter bounded.
  const postIds = posts.slice(0, 500).map((row) => row.id as string);

  const [{ data: likesOnMine }, { data: repliesToMine }] = postIds.length
    ? await Promise.all([
        supabase.from("post_likes").select("user_id,created_at").in("post_id", postIds),
        supabase.from("comments").select("author_id,created_at").in("post_id", postIds),
      ])
    : [{ data: [] }, { data: [] }];

  // --- activity trail -------------------------------------------------------
  const counts = new Map<string, number>();
  for (const row of posts) {
    const day = utcDay(row.created_at as string);
    if (day >= sinceIso.slice(0, 10)) counts.set(day, (counts.get(day) || 0) + 1);
  }
  for (const row of myComments || []) {
    const day = utcDay(row.created_at as string);
    counts.set(day, (counts.get(day) || 0) + 1);
  }
  const days: LightDay[] = [];
  for (let i = JOURNEY_DAYS - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    const key = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
      .toISOString()
      .slice(0, 10);
    days.push({ date: key, count: counts.get(key) || 0 });
  }

  // --- people reached -------------------------------------------------------
  const helpers = new Set<string>();
  for (const row of likesOnMine || [])
    if (row.user_id && row.user_id !== user.id) helpers.add(row.user_id as string);
  for (const row of repliesToMine || [])
    if (row.author_id && row.author_id !== user.id) helpers.add(row.author_id as string);

  // --- this month -----------------------------------------------------------
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const inMonth = (value: string) => value >= monthStart;

  const monthPosts = posts.filter((row) => inMonth(row.created_at as string));
  const monthReplies = (repliesToMine || []).filter(
    (row) => inMonth(row.created_at as string) && row.author_id !== user.id,
  );
  const monthPeople = new Set<string>();
  for (const row of (likesOnMine || []).filter((r) => inMonth(r.created_at as string)))
    if (row.user_id !== user.id) monthPeople.add(row.user_id as string);
  for (const row of monthReplies) monthPeople.add(row.author_id as string);

  const topicTally = new Map<string, number>();
  for (const row of monthPosts) {
    const topic = row.topic as string;
    topicTally.set(topic, (topicTally.get(topic) || 0) + 1);
  }
  const topTopic = [...topicTally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return {
    days,
    daysLit: days.filter((d) => d.count > 0).length,
    peopleHelped: helpers.size,
    month: {
      label: new Intl.DateTimeFormat(undefined, { month: "long" }).format(now),
      thoughts: monthPosts.length,
      responses: monthReplies.length,
      peopleReached: monthPeople.size,
      daysLit: days.filter((d) => d.count > 0 && inMonth(`${d.date}T00:00:00.000Z`)).length,
      topTopic,
    },
  };
}

export async function updateDisplayName(displayName: string) {
  const user = await ensureCommunityUser();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName.trim() })
    .eq("id", user.id);
  if (error) throw error;
}

export async function reportPost(
  postId: string,
  reason: "spam" | "harassment" | "misinformation" | "other",
) {
  const user = await ensureCommunityUser();
  const { error } = await supabase
    .from("reports")
    .upsert(
      { reporter_id: user.id, post_id: postId, reason },
      { onConflict: "reporter_id,post_id" },
    );
  if (error) throw error;
}

export async function reportComment(
  commentId: string,
  reason: "spam" | "harassment" | "misinformation" | "hate" | "sexual" | "danger" | "other",
) {
  const user = await ensureCommunityUser();
  const { error } = await supabase.from("content_reports").insert({
    reporter_id: user.id,
    comment_id: commentId,
    reason,
  });
  if (error) throw error;
}

export async function blockMember(memberId: string) {
  const user = await ensureCommunityUser();
  if (user.id === memberId) throw new Error("You cannot block your own account.");
  const { error } = await supabase
    .from("blocked_members")
    .upsert({ blocker_id: user.id, blocked_id: memberId });
  if (error) throw error;
}

export async function hidePost(postId: string) {
  const user = await ensureCommunityUser();
  const { data: post, error: lookupError } = await supabase
    .from("posts")
    .select("author_id")
    .eq("id", postId)
    .single();
  if (lookupError) throw lookupError;
  if (post.author_id === user.id) throw new Error("Your own thought cannot be hidden from you.");
  const { error } = await supabase
    .from("hidden_posts")
    .upsert({ user_id: user.id, post_id: postId });
  if (error) throw error;
}

export type BlockedMember = { id: string; displayName: string; blockedAt: string };

export async function loadBlockedMembers(): Promise<BlockedMember[]> {
  const user = await ensureCommunityUser();
  const { data, error } = await supabase
    .from("blocked_members")
    .select("blocked_id,created_at,profiles!blocked_members_blocked_id_fkey(display_name)")
    .eq("blocker_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map((row) => ({
    id: row.blocked_id as string,
    displayName:
      (row.profiles as unknown as { display_name?: string } | null)?.display_name ||
      "SpeakUp member",
    blockedAt: row.created_at as string,
  }));
}

export async function unblockMember(memberId: string) {
  const user = await ensureCommunityUser();
  const { error } = await supabase
    .from("blocked_members")
    .delete()
    .eq("blocker_id", user.id)
    .eq("blocked_id", memberId);
  if (error) throw error;
}

export type OutreachEvent = {
  id: string;
  title: string;
  summary: string;
  partnerName: string;
  publicLocation: string;
  startsAt: string | null;
  capacity: number;
  status: "confirmed" | "completed";
  needs: string[];
  safeguardingNote: string;
  volunteerStatus: "requested" | "confirmed" | "waitlisted" | "attended" | "declined" | null;
  volunteerCount: number;
};

export async function loadOutreachEvents(): Promise<OutreachEvent[]> {
  const { data: auth } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("outreach_events")
    .select(
      "id,title,summary,partner_name,public_location,starts_at,capacity,volunteer_count,status,needs,safeguarding_note,outreach_volunteers(user_id,status)",
    )
    .in("status", ["confirmed", "completed"])
    .order("starts_at", { ascending: true });
  if (error) throw error;
  return (data || []).map((row) => {
    const volunteers = (row.outreach_volunteers || []) as Array<{
      user_id: string;
      status: OutreachEvent["volunteerStatus"];
    }>;
    return {
      id: row.id,
      title: row.title,
      summary: row.summary,
      partnerName: row.partner_name,
      publicLocation: row.public_location,
      startsAt: row.starts_at,
      capacity: row.capacity,
      status: row.status as OutreachEvent["status"],
      needs: Array.isArray(row.needs) ? (row.needs as string[]) : [],
      safeguardingNote: row.safeguarding_note,
      volunteerStatus: volunteers.find((item) => item.user_id === auth.user?.id)?.status || null,
      volunteerCount: row.volunteer_count || 0,
    };
  });
}

export async function requestOutreachPlace(input: {
  eventId: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
}) {
  const user = await ensureCommunityUser();
  const { error } = await supabase.from("outreach_volunteers").insert({
    event_id: input.eventId,
    user_id: user.id,
    emergency_contact_name: input.emergencyContactName.trim(),
    emergency_contact_phone: input.emergencyContactPhone.trim(),
    safeguarding_acknowledged_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function withdrawOutreachRequest(eventId: string) {
  const user = await ensureCommunityUser();
  const { error } = await supabase
    .from("outreach_volunteers")
    .delete()
    .eq("event_id", eventId)
    .eq("user_id", user.id);
  if (error) throw error;
}

export async function muteTopic(topic: string) {
  const user = await ensureCommunityUser();
  const { error } = await supabase.from("muted_topics").upsert({ user_id: user.id, topic });
  if (error) throw error;
}

export async function loadMutedTopics(): Promise<string[]> {
  const user = await ensureCommunityUser();
  const { data, error } = await supabase
    .from("muted_topics")
    .select("topic")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map((row) => row.topic as string);
}

export async function unmuteTopic(topic: string) {
  const user = await ensureCommunityUser();
  const { error } = await supabase
    .from("muted_topics")
    .delete()
    .eq("user_id", user.id)
    .eq("topic", topic);
  if (error) throw error;
}

export async function updateDiscoverability(isDiscoverable: boolean) {
  const user = await ensureCommunityUser();
  const { error } = await supabase
    .from("profiles")
    .update({ is_discoverable: isDiscoverable, updated_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) throw error;
}

export type DiscoverableProfile = { id: string; displayName: string; bio: string | null };

export async function searchPeople(term: string): Promise<DiscoverableProfile[]> {
  const { data, error } = await supabase.rpc("search_discoverable_profiles", {
    search_term: term,
    result_limit: 12,
  });
  if (error) throw error;
  return (data || []).map((row: { id: string; display_name: string; bio: string | null }) => ({
    id: row.id,
    displayName: row.display_name,
    bio: row.bio,
  }));
}

export async function loadPublicProfile(memberId: string) {
  const [{ data: profile, error }, posts] = await Promise.all([
    supabase
      .from("profiles")
      .select("id,display_name,bio,is_discoverable")
      .eq("id", memberId)
      .eq("is_discoverable", true)
      .maybeSingle(),
    loadFeed(),
  ]);
  if (error) throw error;
  if (!profile) throw new Error("This profile is private or unavailable.");
  return {
    id: profile.id as string,
    displayName: profile.display_name as string,
    bio: profile.bio as string | null,
    posts: posts.filter((post) => post.authorId === memberId && !post.anonymous),
  };
}

export async function loadAccountStanding() {
  const user = await ensureCommunityUser();
  const [{ data: profile, error: profileError }, { data: actions, error: actionError }] =
    await Promise.all([
      supabase.from("profiles").select("account_status").eq("id", user.id).single(),
      supabase
        .from("moderation_actions")
        .select("id,action,created_at")
        .eq("target_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);
  if (profileError) throw profileError;
  if (actionError) throw actionError;
  return {
    status: profile.account_status as "active" | "warned" | "suspended",
    actions: (actions || []) as Array<{ id: string; action: string; created_at: string }>,
  };
}

export async function deleteAccount() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("No active account was found.");
  const baseUrl = process.env.EXPO_PUBLIC_WEB_URL || "https://speakup.forum";
  const response = await fetch(`${baseUrl}/api/account`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${data.session.access_token}` },
  });
  const result = (await response.json()) as { error?: string };
  if (!response.ok) throw new Error(result.error || "Account deletion failed.");
  await supabase.auth.signOut();
}
