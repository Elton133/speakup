import { Schema, Types } from "mongoose";
import { z } from "zod";

/**
 * What a chat message (DMs and circles) can carry besides text: a photo, a
 * voice note, a short video or a sticker, plus tapback reactions.
 */

/** The sticker pack. The app draws them; the server only checks the id. */
export const STICKER_IDS = [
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
    kind: { type: String, enum: ["photo", "voice", "video", "sticker"], required: true },
    url: { type: String, default: null },
    sticker: { type: String, default: null },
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

const mediaInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.enum(["photo", "voice", "video"]),
    url: z.string().url().max(2048),
    width: z.number().int().positive().nullable().optional(),
    height: z.number().int().positive().nullable().optional(),
    durationMs: z.number().int().positive().max(5 * 60_000).nullable().optional(),
  }),
  z.object({ kind: z.literal("sticker"), sticker: z.enum(STICKER_IDS) }),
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

/** The uploaded file's URL, when the media has one (stickers don't). */
export function mediaUrl(media: MessageInputMedia) {
  return media && media.kind !== "sticker" ? media.url : null;
}

export function savedMedia(media: MessageInputMedia) {
  if (!media) return null;
  if (media.kind === "sticker") return { kind: "sticker" as const, url: null, sticker: media.sticker, width: null, height: null, durationMs: null };
  return { kind: media.kind, url: media.url, sticker: null, width: media.width ?? null, height: media.height ?? null, durationMs: media.durationMs ?? null };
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
