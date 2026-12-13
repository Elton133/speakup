/* eslint-disable @next/next/no-img-element -- ImageResponse draws plain <img>; next/image doesn't apply here. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { groundFor } from "./grounds";
import type { Author, Forum, Post, Profile } from "./types";

/**
 * Link previews and share cards: the pictures WhatsApp, X, iMessage, Slack
 * and Instagram Stories show for a Forooms link. Drawn on the server from
 * the public API, so they only ever show what a signed-out visitor can see.
 */

export const OG_SIZE = { width: 1200, height: 630 };
export const STORY_SIZE = { width: 1080, height: 1920 };
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.forooms.co";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const ORANGE = "#EC5800";
const fonts = Promise.all([
  readFile(join(process.cwd(), "app/fonts/TitanOne-Regular.ttf")),
  readFile(join(process.cwd(), "app/fonts/dm-sans-latin-500-normal.woff")),
  readFile(join(process.cwd(), "app/fonts/dm-sans-latin-700-normal.woff")),
]).then(([titan, sans500, sans700]) => [
  { name: "Titan One", data: titan, weight: 400 as const, style: "normal" as const },
  { name: "DM Sans", data: sans500, weight: 500 as const, style: "normal" as const },
  { name: "DM Sans", data: sans700, weight: 700 as const, style: "normal" as const },
]);

/* ------------------------------------------------------------- data ---- */

async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 600 } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export const getPublicPost = async (id: string) => (await get<{ post: Post }>(`/posts/${encodeURIComponent(id)}`))?.post ?? null;
export const getPublicProfile = async (handle: string) => (await get<{ profile: Profile }>(`/users/${encodeURIComponent(handle)}`))?.profile ?? null;
export const getPublicForum = async (id: string) => (await get<{ forum: Forum }>(`/forums/${encodeURIComponent(id)}`))?.forum ?? null;

/** An image as a data URL, or null: a broken image must not break the card. */
async function inline(url: string | null | undefined) {
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, { next: { revalidate: 3600 } });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|jpe?g|webp|gif)/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

/** Shortens on a word boundary with an ellipsis. */
export function snippet(text: string, max: number) {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 12)).trimEnd()}…`;
}

export const authorName = (post: Post) => (post.isAnonymous || !post.author ? "Anonymous" : post.author.displayName);

/**
 * Re-encodes a drawn card as JPEG. A card with a photo is ~1.5 MB as PNG,
 * which chat apps may refuse to show; as JPEG it's a small fraction of that.
 */
async function asJpeg(image: ImageResponse) {
  const jpeg = await sharp(Buffer.from(await image.arrayBuffer())).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=600" } });
}

/* ---------------------------------------------------------- pieces ---- */

function Wordmark({ size }: { size: number }) {
  return <div style={{ display: "flex", fontFamily: "Titan One", fontSize: size, color: "#fff", letterSpacing: 0.5 }}>forooms</div>;
}

function Face({ author, src, size }: { author: Pick<Author, "displayName" | "avatarColor"> | null; src: string | null; size: number }) {
  if (src) return <img src={src} width={size} height={size} style={{ width: size, height: size, borderRadius: size, objectFit: "cover" }} alt="" />;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: size, height: size, borderRadius: size, background: author?.avatarColor ?? "#333", color: "#111", fontSize: size * 0.44, fontWeight: 700 }}>
      {(author?.displayName ?? "?").charAt(0).toUpperCase()}
    </div>
  );
}

function Chip({ children, size = 26 }: { children: string; size?: number }) {
  return (
    <div style={{ display: "flex", padding: `${size * 0.35}px ${size * 0.75}px`, borderRadius: 999, background: "rgba(0,0,0,0.35)", color: "#fff", fontSize: size, fontWeight: 700 }}>
      {children}
    </div>
  );
}

/** Text size that keeps a post's words inside the card. */
function fitText(len: number, story: boolean) {
  if (story) return len > 300 ? 50 : len > 180 ? 62 : len > 90 ? 76 : 92;
  return len > 260 ? 34 : len > 160 ? 42 : len > 80 ? 52 : 62;
}

/* ------------------------------------------------------------ cards ---- */

/** A post, as a wide link preview (1200×630) or a Stories card (1080×1920). */
export async function postCard(post: Post | null, format: "og" | "story" = "og") {
  if (!post) return siteCard(format);
  const story = format === "story";
  const size = story ? STORY_SIZE : OG_SIZE;
  const visual = post.media.find((m) => m.kind === "photo" || m.kind === "video");
  const picture = await inline(visual?.kind === "photo" ? visual.url : visual?.posterUrl);
  const face = post.isAnonymous ? null : await inline(post.author?.avatarUrl);
  const [from, to] = groundFor(post.id);
  const body = snippet(post.body, picture ? (story ? 220 : 140) : story ? 420 : 300);
  const pad = story ? 88 : 56;

  return asJpeg(new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", position: "relative", fontFamily: "DM Sans", color: "#fff", background: `radial-gradient(120% 90% at 20% 10%, ${to} 0%, ${from} 70%)` }}>
        {picture ? <img src={picture} alt="" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover" }} /> : null}
        {picture ? <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", display: "flex", background: "linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0.05) 25%, rgba(0,0,0,0.55) 50%, rgba(0,0,0,0.92) 100%)" }} /> : null}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: `${pad}px ${pad}px 0` }}>
          {post.topic ? <Chip size={story ? 34 : 24}>{`#${post.topic}`}</Chip> : <div style={{ display: "flex" }} />}
          <Wordmark size={story ? 64 : 40} />
        </div>

        <div style={{ display: "flex", flex: 1, alignItems: picture ? "flex-end" : "center", padding: `0 ${pad}px` }}>
          {body ? (
            <div style={{ display: "flex", fontSize: picture ? (story ? 56 : 34) : fitText(body.length, story), fontWeight: 700, lineHeight: 1.2, letterSpacing: -0.5, textShadow: picture ? "0 2px 12px rgba(0,0,0,0.6)" : "none" }}>
              {body}
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: story ? 24 : 16, padding: `${story ? 48 : 28}px ${pad}px ${pad}px` }}>
          <Face author={post.isAnonymous ? null : post.author} src={face} size={story ? 88 : 56} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: story ? 40 : 26, fontWeight: 700 }}>{authorName(post)}</div>
            {!post.isAnonymous && post.author ? <div style={{ display: "flex", fontSize: story ? 32 : 21, color: "rgba(255,255,255,0.72)" }}>{`@${post.author.handle}`}</div> : null}
          </div>
          {story ? <div style={{ display: "flex", marginLeft: "auto", fontSize: 32, color: "rgba(255,255,255,0.72)" }}>forooms.co</div> : null}
        </div>
      </div>
    ),
    { ...size, fonts: await fonts },
  ));
}

export async function profileCard(profile: Profile | null) {
  if (!profile) return siteCard("og");
  const face = await inline(profile.avatarUrl);
  return asJpeg(new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", fontFamily: "DM Sans", color: "#fff", background: `radial-gradient(90% 120% at 0% 100%, #3a1500 0%, #120700 40%, #000 75%)`, padding: 64, gap: 56, alignItems: "center" }}>
        <Face author={profile} src={face} size={260} />
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 14 }}>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 700, letterSpacing: -1, lineHeight: 1.05 }}>{snippet(profile.displayName, 28)}</div>
          <div style={{ display: "flex", fontSize: 32, color: "rgba(255,255,255,0.65)" }}>{`@${profile.handle}`}</div>
          {profile.bio ? <div style={{ display: "flex", fontSize: 30, lineHeight: 1.35, color: "#d6d5cf", marginTop: 8 }}>{snippet(profile.bio, 120)}</div> : null}
          <div style={{ display: "flex", gap: 36, marginTop: 18, fontSize: 28, color: "rgba(255,255,255,0.75)" }}>
            <div style={{ display: "flex", gap: 10 }}>
              <span style={{ fontWeight: 700, color: "#fff" }}>{String(profile.counts.followers)}</span> followers
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <span style={{ fontWeight: 700, color: "#fff" }}>{String(profile.counts.posts)}</span> posts
            </div>
          </div>
        </div>
        <div style={{ display: "flex", position: "absolute", right: 56, top: 48 }}>
          <Wordmark size={40} />
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await fonts },
  ));
}

export async function forumCard(forum: Forum | null) {
  if (!forum) return siteCard("og");
  const owner = forum.moderators.find((m) => m.role === "owner") ?? forum.moderators[0];
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", fontFamily: "DM Sans", color: "#fff", background: `radial-gradient(100% 120% at 0% 0%, ${forum.color}55 0%, #0b0b0a 55%)`, padding: 64 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 700, color: "rgba(255,255,255,0.7)", letterSpacing: 3 }}>FORUM</div>
          <Wordmark size={40} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 180, height: 180, borderRadius: 52, background: forum.color, fontFamily: "Titan One", fontSize: 110, color: "#fff" }}>
            {forum.name.trim().charAt(0).toLowerCase()}
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 12 }}>
            <div style={{ display: "flex", fontSize: 60, fontWeight: 700, lineHeight: 1.05, letterSpacing: -1 }}>{snippet(forum.name, 40)}</div>
            {forum.description ? <div style={{ display: "flex", fontSize: 30, lineHeight: 1.35, color: "#d6d5cf" }}>{snippet(forum.description, 110)}</div> : null}
          </div>
        </div>
        <div style={{ display: "flex", gap: 28, fontSize: 28, color: "rgba(255,255,255,0.75)" }}>
          <div style={{ display: "flex" }}>{`${forum.memberCount} member${forum.memberCount === 1 ? "" : "s"}`}</div>
          <div style={{ display: "flex" }}>{`${forum.channels.length} room${forum.channels.length === 1 ? "" : "s"}`}</div>
          {owner ? <div style={{ display: "flex" }}>{`led by ${owner.displayName}`}</div> : null}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await fonts },
  );
}

/** The site itself: the wordmark and the line. */
export async function siteCard(format: "og" | "story" = "og") {
  const story = format === "story";
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", fontFamily: "DM Sans", color: "#fff", background: `radial-gradient(120% 80% at 50% 110%, #3a1500 0%, #000 60%)`, gap: story ? 36 : 18 }}>
        <div style={{ display: "flex", fontSize: story ? 30 : 22, fontWeight: 700, letterSpacing: 4, color: ORANGE }}>A PRODUCT OF SPEAKUP</div>
        <Wordmark size={story ? 200 : 150} />
        <div style={{ display: "flex", fontSize: story ? 52 : 40, fontWeight: 500, color: "#e9e8e3" }}>Rooms for real conversation.</div>
      </div>
    ),
    { ...(story ? STORY_SIZE : OG_SIZE), fonts: await fonts },
  );
}
