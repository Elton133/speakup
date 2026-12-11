import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.ts";

/**
 * Cloudflare Stream: transcoding, thumbnails and adaptive (HLS) playback.
 * Docs: developers.cloudflare.com/stream — direct creator uploads, webhooks.
 */
export function streamConfigured() {
  return Boolean(env.CF_ACCOUNT_ID && env.CF_STREAM_TOKEN && env.CF_STREAM_CUSTOMER_CODE);
}

const base = () => `https://customer-${env.CF_STREAM_CUSTOMER_CODE}.cloudflarestream.com`;
export const hlsUrl = (uid: string) => `${base()}/${uid}/manifest/video.m3u8`;
export const thumbnailUrl = (uid: string) => `${base()}/${uid}/thumbnails/thumbnail.jpg`;
export const isStreamUrl = (url: string) => streamConfigured() && url.startsWith(`${base()}/`);

/** Creates a one-time URL the app POSTs the file to (multipart, field "file", ≤ 200 MB). */
export async function createDirectUpload(input: { userId: string; maxDurationSeconds: number }) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/stream/direct_upload`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.CF_STREAM_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({
      maxDurationSeconds: input.maxDurationSeconds,
      expiry: new Date(Date.now() + 30 * 60_000).toISOString(),
      requireSignedURLs: false,
      creator: input.userId,
      meta: { userId: input.userId },
    }),
  });
  const body = (await res.json().catch(() => null)) as { success?: boolean; result?: { uploadURL: string; uid: string } } | null;
  if (!res.ok || !body?.success || !body.result) throw new Error(`Stream direct upload failed (${res.status})`);
  return body.result;
}

/**
 * Verifies a Stream webhook. Header: `Webhook-Signature: time=<unix>,sig1=<hex>`;
 * sig1 = hex(HMAC-SHA256(secret, `${time}.${rawBody}`)). Rejects anything
 * older than five minutes so a captured request cannot be replayed.
 */
export function verifyStreamWebhook(header: string | undefined, rawBody: Buffer) {
  if (!header || !env.CF_STREAM_WEBHOOK_SECRET) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const time = Number(parts.time);
  if (!parts.sig1 || !Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > 300) return false;
  const expected = createHmac("sha256", env.CF_STREAM_WEBHOOK_SECRET).update(`${parts.time}.`).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.sig1);
  return a.length === b.length && timingSafeEqual(a, b);
}
