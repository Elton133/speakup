import { z } from "zod";
import { Types } from "mongoose";
import { MEDIA_KINDS, POST_CARDS, POST_FORMATS, POST_KINDS, REPLY_AUDIENCES } from "../../models/post.ts";

export const objectIdSchema = z
  .string()
  .refine((v) => Types.ObjectId.isValid(v), { message: "Not a valid id." });

/**
 * `z.url()` alone accepts ANY scheme that parses, including `javascript:` and
 * `data:` — both of which become script execution the moment a client renders
 * the value into an href or an <img src>. Media URLs only ever come from our
 * own storage, so the scheme is pinned rather than filtered.
 */
const httpUrl = z.url({ protocol: /^https?$/ }).max(2048);

const mediaSchema = z.object({
  kind: z.enum(MEDIA_KINDS),
  // A Cloudflare Stream video is sent by `streamUid` alone; the server fills
  // in its URLs (media/routes.ts resolveStreamMedia).
  url: httpUrl.optional(),
  streamUid: z.string().regex(/^[a-f0-9]{32}$/).nullish(),
  posterUrl: httpUrl.nullish(),
  width: z.number().int().positive().nullish(),
  height: z.number().int().positive().nullish(),
  durationMs: z.number().int().positive().nullish(),
  alt: z.string().trim().max(300).optional(),
}).refine((m) => Boolean(m.url) || Boolean(m.streamUid), { message: "Media needs a url or a streamUid.", path: ["url"] });

export const createPostSchema = z
  .object({
    kind: z.enum(POST_KINDS).default("thought"),
    body: z.string().trim().max(600).default(""),
    topic: z.string().trim().max(40).nullish(),
    scripture: z.string().trim().max(60).nullish(),
    isAnonymous: z.boolean().default(false),
    replyAudience: z.enum(REPLY_AUDIENCES).default("everyone"),
    media: z.array(mediaSchema).max(10).default([]),
    format: z.enum(POST_FORMATS).nullish(),
    card: z.enum(POST_CARDS).nullish(),
    premiereAt: z.string().datetime().nullish(),
    pollOptions: z.array(z.string().trim().min(1).max(80)).min(2).max(4).optional(),
    pollEndsAt: z.string().datetime().nullish(),
    parentId: objectIdSchema.nullish(),
  })
  // A post has to actually contain something. Without this a tap on an empty
  // composer creates a blank row that renders as a gap in the feed.
  .refine((v) => v.body.length > 0 || v.media.length > 0 || (v.pollOptions?.length ?? 0) > 0, {
    message: "Write something, add media, or add poll options.",
    path: ["body"],
  })
  // Only a gallery carries more than four items.
  .refine((v) => v.media.length <= 4 || v.format === "gallery", {
    message: "Up to four media items, or ten in a gallery.",
    path: ["media"],
  })
  .refine((v) => v.format !== "premiere" || Boolean(v.premiereAt), {
    message: "A premiere needs a start time.",
    path: ["premiereAt"],
  })
  .refine((v) => v.kind !== "poll" || (v.pollOptions?.length ?? 0) >= 2, {
    message: "A poll needs at least two options.",
    path: ["pollOptions"],
  })
  // Poll options are only meaningful on a poll; accepting them elsewhere would
  // store a poll that nothing ever renders.
  .refine((v) => v.kind === "poll" || !v.pollOptions, {
    message: "Only a poll can have options.",
    path: ["pollOptions"],
  });

/** PATCH /posts/:id: the author changes the text, or turns comments off or on. */
export const editPostSchema = z
  .object({
    body: z.string().trim().max(600).optional(),
    commentsOff: z.boolean().optional(),
  })
  .refine((v) => v.body !== undefined || v.commentsOff !== undefined, { message: "Nothing to change." });

export const exploreSchema = z.object({
  cursor: objectIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  /** Exact-match topic filter, case-insensitive. */
  topic: z.string().trim().min(1).max(40).optional(),
});

export const feedSchema = z.object({
  // ObjectId cursor, not createdAt: ids are unique and time-ordered, so two
  // posts written in the same millisecond cannot cause a skipped or repeated
  // row the way a timestamp cursor can.
  cursor: objectIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const voteSchema = z.object({ optionId: objectIdSchema });
