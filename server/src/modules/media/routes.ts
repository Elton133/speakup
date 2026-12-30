import { randomBytes } from "node:crypto";
import { Router } from "express";
import rateLimit from "../../lib/rate-limit.ts";
import { DeleteObjectCommand, S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { env } from "../../config/env.ts";
import { handler } from "../../lib/async-handler.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { HttpError, badRequest } from "../../lib/errors.ts";
import { createDirectUpload, hlsUrl, isStreamUrl, streamConfigured, thumbnailUrl, verifyStreamWebhook } from "../../lib/stream.ts";
import { enqueue, registerJob } from "../../lib/jobs.ts";
import { moderateText } from "../../lib/moderation.ts";
import { openCase } from "../../lib/safety.ts";
import { VideoModel } from "../../models/video.ts";
import { PostModel } from "../../models/post.ts";
import { BroadcastUpdateModel } from "../../models/channel.ts";

/**
 * Direct-to-storage uploads. The app asks for a signed URL, PUTs the file
 * straight to S3/R2, then sends the returned public `url` in the post. Files
 * never stream through this server, so a slow phone upload cannot tie up an
 * API worker.
 *
 *   POST /media/uploads { purpose, contentType, bytes }
 *     → { uploadUrl, method: "PUT", headers, url, expiresAt }
 *
 * The signature pins the content type and length, so the URL cannot be
 * reused to upload something bigger or of a different type.
 */
export const mediaRouter = Router();

const LIMITS = {
  photo: { types: ["image/jpeg", "image/png", "image/webp", "image/heic"], max: 15 * 1024 * 1024 },
  // Profile photos and covers are shrunk on the phone before upload (a
  // profile photo to 512px, a cover to 1500px wide), so these caps sit well
  // above what a real one weighs and keep storage small.
  avatar: { types: ["image/jpeg", "image/webp"], max: 1024 * 1024 },
  // A sticker someone made: a small square, shrunk on the phone.
  sticker: { types: ["image/png", "image/webp", "image/jpeg"], max: 1024 * 1024 },
  cover: { types: ["image/jpeg", "image/webp"], max: 2 * 1024 * 1024 },
  video: { types: ["video/mp4", "video/quicktime"], max: 200 * 1024 * 1024 },
  voice: { types: ["audio/mp4", "audio/m4a", "audio/aac", "audio/mpeg", "audio/webm"], max: 20 * 1024 * 1024 },
  // A finished track (music, spoken word).
  audio: { types: ["audio/mp4", "audio/m4a", "audio/aac", "audio/mpeg", "audio/wav", "audio/flac"], max: 80 * 1024 * 1024 },
} as const;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/webm": "webm",
  "audio/wav": "wav",
  "audio/flac": "flac",
};

const uploadSchema = z
  .object({
    purpose: z.enum(["photo", "avatar", "cover", "video", "voice", "audio", "sticker"]),
    contentType: z.string(),
    bytes: z.number().int().positive(),
  })
  .superRefine((v, ctx) => {
    const limit = LIMITS[v.purpose];
    if (!(limit.types as readonly string[]).includes(v.contentType)) {
      ctx.addIssue({ code: "custom", path: ["contentType"], message: `Use one of: ${limit.types.join(", ")}.` });
    }
    if (v.bytes > limit.max) {
      ctx.addIssue({ code: "custom", path: ["bytes"], message: `Too large; the limit is ${Math.round(limit.max / 1024 / 1024)} MB.` });
    }
  });

let s3: S3Client | null = null;
function client() {
  s3 ??= new S3Client({
    region: env.S3_REGION,
    ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true } : {}),
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  });
  return s3;
}

export function mediaConfigured() {
  return Boolean(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY && env.MEDIA_PUBLIC_URL);
}

/**
 * True when a media URL points at our own storage. Posts may only reference
 * uploaded files: an arbitrary URL would let a post show content that never
 * went through moderation, or track viewers through a third-party server.
 */
export function isOwnMediaUrl(url: string) {
  if (isStreamUrl(url)) return true;
  if (!env.MEDIA_PUBLIC_URL) return true; // development without storage
  return url.startsWith(env.MEDIA_PUBLIC_URL.replace(/\/$/, "") + "/");
}

/**
 * True when `url` is a profile photo or cover this user uploaded themselves.
 * Forum and channel images must be, so nobody can point one at someone
 * else's file (and then have it deleted when theirs is replaced).
 */
export function isOwnImageUpload(url: string, userId: string, purpose: "avatar" | "cover") {
  if (!env.MEDIA_PUBLIC_URL) return true; // development without storage
  return url.startsWith(`${env.MEDIA_PUBLIC_URL.replace(/\/$/, "")}/${purpose}/${userId}/`);
}

/**
 * Removes a replaced profile photo or cover from storage. Best effort: a
 * leftover file costs a little space, a failed request must not fail the save.
 */
export async function deleteReplacedImage(url: string | null | undefined) {
  if (!url || !mediaConfigured()) return;
  const base = `${env.MEDIA_PUBLIC_URL.replace(/\/$/, "")}/`;
  if (!url.startsWith(base)) return;
  const key = url.slice(base.length);
  if (!/^(avatar|cover)\//.test(key)) return;
  await client()
    .send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }))
    .catch(() => undefined);
}

const uploadLimit = rateLimit({ windowMs: 60 * 60_000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false });

mediaRouter.post(
  "/uploads",
  uploadLimit,
  requireAuth,
  handler(async (req, res) => {
    if (!mediaConfigured()) throw new HttpError(503, "Uploads aren't set up on this server yet.", "media_unavailable");
    const input = uploadSchema.parse(req.body);

    const month = new Date().toISOString().slice(0, 7);
    const key = `${input.purpose}/${req.userId}/${month}/${randomBytes(12).toString("hex")}.${EXT[input.contentType]}`;
    const expiresIn = 10 * 60;

    const uploadUrl = await getSignedUrl(
      client(),
      new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        ContentType: input.contentType,
        ContentLength: input.bytes,
        CacheControl: "public, max-age=31536000, immutable",
      }),
      { expiresIn },
    );

    res.status(201).json({
      uploadUrl,
      method: "PUT",
      headers: { "content-type": input.contentType },
      url: `${env.MEDIA_PUBLIC_URL.replace(/\/$/, "")}/${key}`,
      expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    });
  }),
);

/* ---------------------------------------------------------------- video ---- */

/**
 * Video goes to Cloudflare Stream, not R2: it needs transcoding into
 * adaptive streams and thumbnails, which Stream does.
 *
 *   POST /media/videos { bytes }  → { uploadUrl, uid }
 *        The app POSTs the file to uploadUrl as multipart form field "file".
 *        Then it creates the post with media [{ kind: "video", streamUid: uid }];
 *        the server fills in the playback URL and poster. The post stays
 *        visible only to its author until Stream finishes and the thumbnail
 *        passes moderation (webhook below).
 *
 *   POST /media/webhooks/stream   (Cloudflare → us, signed)
 */
mediaRouter.post(
  "/videos",
  uploadLimit,
  requireAuth,
  handler(async (req, res) => {
    if (!streamConfigured()) throw new HttpError(503, "Video uploads aren't set up on this server yet.", "video_unavailable");
    const { bytes } = z.object({ bytes: z.number().int().positive().max(200 * 1024 * 1024, "Videos can be up to 200 MB.") }).parse(req.body);
    void bytes;
    const upload = await createDirectUpload({ userId: req.userId!, maxDurationSeconds: 600 });
    await VideoModel.create({ uid: upload.uid, userId: req.userId });
    res.status(201).json({ uploadUrl: upload.uploadURL, uid: upload.uid });
  }),
);

type StreamPayload = {
  uid?: string;
  readyToStream?: boolean;
  status?: { state?: string; errorReasonCode?: string; errReasonCode?: string };
  duration?: number;
  input?: { width?: number; height?: number };
};

mediaRouter.post(
  "/webhooks/stream",
  handler(async (req, res) => {
    const raw = (req as unknown as { rawBody?: Buffer }).rawBody;
    if (!raw || !verifyStreamWebhook(req.get("webhook-signature"), raw)) throw new HttpError(401, "Bad signature.", "bad_signature");
    const payload = req.body as StreamPayload;
    if (!payload.uid) return res.status(204).end();
    const ready = payload.readyToStream === true || payload.status?.state === "ready";
    const failed = payload.status?.state === "error";
    if (!ready && !failed) return res.status(204).end();

    const video = await VideoModel.findOneAndUpdate(
      { uid: payload.uid },
      {
        $set: {
          status: ready ? "ready" : "failed",
          durationMs: payload.duration ? Math.round(payload.duration * 1000) : null,
          width: payload.input?.width ?? null,
          height: payload.input?.height ?? null,
          error: failed ? (payload.status?.errorReasonCode ?? payload.status?.errReasonCode ?? "ERR_UNKNOWN") : null,
        },
      },
      { returnDocument: "after" },
    );
    // Answer quickly; Cloudflare retries slow or failed deliveries.
    res.status(204).end();
    if (video) await enqueue("video-ready", { uid: video.uid });
  }),
);

/** Marks every post and channel update using this video ready (or failed), after a moderation look at the thumbnail. */
registerJob<{ uid: string }>("video-ready", async ({ uid }) => {
  const video = await VideoModel.findOne({ uid }).lean();
  if (!video) return;
  const status = video.status === "ready" ? "ready" : "failed";
  const set = {
    "media.$[v].status": status,
    "media.$[v].durationMs": video.durationMs,
    "media.$[v].width": video.width,
    "media.$[v].height": video.height,
  };
  const filters = { arrayFilters: [{ "v.streamUid": uid }] };
  await PostModel.updateMany({ "media.streamUid": uid }, { $set: set }, filters);
  await BroadcastUpdateModel.updateMany({ "media.streamUid": uid }, { $set: set }, filters);
  if (status !== "ready") return;

  // The thumbnail is checked like a photo would have been at posting time.
  const check = await moderateText("", { kind: "post", authorId: String(video.userId), youthAudience: true, imageUrls: [thumbnailUrl(uid)] });
  if (check.decision === "allow") return;
  for (const post of await PostModel.find({ "media.streamUid": uid, status: "live" }).select("_id body").lean()) {
    await PostModel.updateOne({ _id: post._id }, { $set: { status: "held" } });
    await openCase({ targetType: "post", targetId: post._id, authorId: video.userId, source: "ai:video", categories: check.categories, snapshot: post.body });
  }
});

/**
 * Fills in a Stream video's URLs from the server's own record. Throws when
 * the uid is unknown or belongs to someone else, so a post cannot borrow
 * another person's upload.
 */
export async function resolveStreamMedia<T extends { kind: string; url?: string; streamUid?: string | null }>(media: T[], userId: string) {
  return Promise.all(
    media.map(async (m) => {
      if (!m.streamUid) return { ...m, streamUid: null };
      const video = await VideoModel.findOne({ uid: m.streamUid, userId }).lean();
      if (!video) throw badRequest("That video upload wasn't found.");
      return {
        ...m,
        kind: "video",
        url: hlsUrl(video.uid),
        posterUrl: thumbnailUrl(video.uid),
        durationMs: video.durationMs,
        width: video.width,
        height: video.height,
        status: video.status === "ready" ? "ready" : video.status === "failed" ? "failed" : "processing",
      };
    }),
  );
}
