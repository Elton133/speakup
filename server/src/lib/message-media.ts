import { Schema, Types } from "mongoose";
import { z } from "zod";

/**
 * What a chat message (DMs, circles, foroom rooms) can carry besides text: a
 * photo, a voice note, a short video, a GIF or a sticker, plus tapbacks.
 *
 * Stickers come four ways: the Forooms pack (an id the app draws), animated
 * emoji (Google's Noto set), GIPHY stickers, and people's own (uploaded).
 */

/** The sticker pack. The app draws them; the server only checks the id. */
export const STICKER_IDS = [
  "eye-ye",
  "chop-life",
  "no-wahala",
  "god-dey",
  "ebei",
  "herh",
  "omo",
  "on-god",
  "me-nso",
  "how-far",
  "make-we-go",
  "yoo",
  "ampa",
  "ete-sen",
  "wo-ho-ye-fe",
  "me-do-wo",
  "chale",
  "ei",
  "akwaaba",
  "medaase",
  "ayekoo",
  "abeg",
  "we-move",
  "sharp-sharp",
  "small-small",
  "eish",
  "oh-boy",
  "hwe",
] as const;

/** iMessage-style tapbacks. One per person per message. */
export const REACTIONS = ["❤️", "👍", "👎", "😂", "‼️", "❓"] as const;

export const messageMediaSchema = new Schema(
  {
    kind: { type: String, enum: ["photo", "voice", "video", "sticker", "gif"], required: true },
    url: { type: String, default: null },
    sticker: { type: String, default: null },
    /** Where a sticker or GIF came from: "pack" (by id), "emoji", "giphy", or "custom" (uploaded). */
    source: { type: String, default: null },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    durationMs: { type: Number, default: null },
  },
  { _id: false },
);

export const reactionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    emoji: { type: String, enum: REACTIONS, required: true },
  },
  { _id: false },
);

const VIDEO_MAX_MS = 3 * 60_000;

/** GIPHY serves its files from these hosts only. */
const GIPHY_HOST = /^https:\/\/(media[0-9]?|i)\.giphy\.com\//;
/** Google's animated Noto emoji. */
const EMOJI_HOST = /^https:\/\/fonts\.gstatic\.com\/s\/e\/notoemoji\//;
export const isGiphyUrl = (url: string) => GIPHY_HOST.test(url);
export const isEmojiUrl = (url: string) => EMOJI_HOST.test(url);

const size = { width: z.number().int().positive().max(4000).nullable().optional(), height: z.number().int().positive().max(4000).nullable().optional() };
const httpsUrl = z.url({ protocol: /^https$/ }).max(2048);

const mediaInput = z.union([
  z.object({
    kind: z.enum(["photo", "voice", "video"]),
    url: z.string().url().max(2048),
    ...size,
    durationMs: z.number().int().positive().max(5 * 60_000).nullable().optional(),
  }),
  // The Forooms pack, by id.
  z.object({ kind: z.literal("sticker"), sticker: z.enum(STICKER_IDS) }),
  // A sticker by its picture: animated emoji, GIPHY, or someone's own upload.
  z
    .object({ kind: z.literal("sticker"), source: z.enum(["emoji", "giphy", "custom"]), url: httpsUrl, ...size })
    .refine((m) => (m.source === "emoji" ? isEmojiUrl(m.url) : m.source === "giphy" ? isGiphyUrl(m.url) : true), "That sticker isn't from a source Forooms supports."),
  // A GIF from GIPHY.
  z.object({ kind: z.literal("gif"), url: httpsUrl, ...size }).refine((m) => isGiphyUrl(m.url), "GIFs come from GIPHY."),
]);

/** Text, a photo, voice note, video or sticker (or media with a caption). */
export const messageInput = z
  .object({
    body: z.string().trim().max(2000).default(""),
    media: mediaInput.nullable().optional(),
  })
  .refine((v) => v.body.length > 0 || v.media, "Say something, or send a photo or voice note.")
  .refine((v) => !(v.media?.kind === "video" && (v.media.durationMs ?? 0) > VIDEO_MAX_MS), "Videos can be up to 3 minutes.");

export type MessageInputMedia = z.infer<typeof messageInput>["media"];

/**
 * The URL that must be one of our own uploads, if any: photos, voice notes,
 * videos and people's own stickers. GIPHY and emoji links are checked against
 * their hosts by the schema instead.
 */
export function mediaUrl(media: MessageInputMedia) {
  if (!media) return null;
  if (media.kind === "gif") return null;
  if (media.kind === "sticker") return "source" in media && media.source === "custom" ? media.url : null;
  return media.url;
}

/** Pictures to screen like a photo: photos, and stickers people made themselves. */
export function imagesToScreen(media: MessageInputMedia): string[] {
  if (!media) return [];
  if (media.kind === "photo") return [media.url];
  if (media.kind === "sticker" && "source" in media && media.source === "custom") return [media.url];
  return [];
}

export function savedMedia(media: MessageInputMedia) {
  if (!media) return null;
  if (media.kind === "sticker" && "sticker" in media)
    return { kind: "sticker" as const, url: null, sticker: media.sticker, source: "pack", width: null, height: null, durationMs: null };
  // `sticker: "sticker"` is for apps from before picture stickers: they draw
  // every sticker from its pack id and would crash on none; this way they
  // show a small "sticker" tag instead. Newer apps draw the picture.
  if (media.kind === "sticker" && "source" in media)
    return { kind: "sticker" as const, url: media.url, sticker: "sticker", source: media.source, width: media.width ?? null, height: media.height ?? null, durationMs: null };
  if (media.kind === "gif") return { kind: "gif" as const, url: media.url, sticker: null, source: "giphy", width: media.width ?? null, height: media.height ?? null, durationMs: null };
  return { kind: media.kind, url: media.url, sticker: null, source: null, width: media.width ?? null, height: media.height ?? null, durationMs: media.durationMs ?? null };
}

export function mediaPreview(body: string, media: { kind: string } | null | undefined) {
  if (body) return body;
  switch (media?.kind) {
    case "photo":
      return "📷 Photo";
    case "video":
      return "🎬 Video";
    case "sticker":
      return "Sent a sticker";
    case "gif":
      return "Sent a GIF";
    default:
      return "🎤 Voice message";
  }
}

/** Tapbacks as the app shows them: each emoji, how many, and whether one is yours. */
export function reactionSummary(reactions: { userId: Types.ObjectId | string; emoji: string }[] | null | undefined, viewerId: string) {
  const out = new Map<string, { emoji: string; count: number; mine: boolean }>();
  for (const r of reactions ?? []) {
    const row = out.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
    row.count += 1;
    if (String(r.userId) === viewerId) row.mine = true;
    out.set(r.emoji, row);
  }
  return [...out.values()];
}

export const reactionInput = z.object({ emoji: z.enum(REACTIONS).nullable() });

/** Your tapback replaces your last one on that message; null takes it off. */
export async function setReaction(
  model: { updateOne: (filter: object, update: object) => PromiseLike<unknown> },
  messageId: Types.ObjectId,
  userId: string,
  emoji: string | null,
) {
  const me = new Types.ObjectId(userId);
  await model.updateOne({ _id: messageId }, { $pull: { reactions: { userId: me } } });
  if (emoji) await model.updateOne({ _id: messageId }, { $push: { reactions: { userId: me, emoji } } });
}
