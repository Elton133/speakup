import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { api } from "@/lib/api-client";

/**
 * Uploads straight to storage (Cloudflare R2 / S3): the server signs a
 * short-lived URL, the file goes there directly, and the public URL comes
 * back to put in the post.
 *
 * Contract: POST /media/uploads { purpose, contentType, bytes }
 *           → { uploadUrl, method: "PUT", headers, url, expiresAt }
 */
export type UploadPurpose = "photo" | "avatar" | "cover" | "video" | "voice" | "audio";

const EXT_TYPE: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4a: "audio/m4a",
  mp3: "audio/mpeg",
};

function guessType(uri: string, fallback: string) {
  const ext = uri.split("?")[0]!.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TYPE[ext] ?? fallback;
}

/** Uploads a local file and returns its public URL. */
export async function uploadFile(input: { uri: string; purpose: UploadPurpose; contentType?: string | null }) {
  const blob = await (await fetch(input.uri)).blob();
  const contentType = input.contentType || blob.type || guessType(input.uri, "image/jpeg");
  const signed = await api<{ uploadUrl: string; method: "PUT"; headers: Record<string, string>; url: string }>(
    "/media/uploads",
    { method: "POST", data: { purpose: input.purpose, contentType, bytes: blob.size } },
  );
  const put = await fetch(signed.uploadUrl, { method: "PUT", headers: signed.headers, body: blob });
  if (!put.ok) throw new Error("The upload didn't go through. Check your connection and try again.");
  return signed.url;
}

/**
 * How big a profile photo or cover is stored. Photos are shrunk and
 * re-encoded on the phone before they leave it, so a 12-megapixel shot
 * becomes a ~50–250 KB file: fast to upload, cheap to store, and sharp at
 * the size it's shown. The server refuses anything over 1 MB / 2 MB.
 */
const IMAGE_SIZES = {
  avatar: { width: 512, compress: 0.72 },
  cover: { width: 1500, compress: 0.7 },
  // A photo sent in a chat.
  photo: { width: 1600, compress: 0.7 },
} as const;

/** Shrinks, re-encodes as JPEG and uploads a profile photo, cover or chat photo. */
export async function uploadImage(input: { uri: string; width: number; kind: "avatar" | "cover" | "photo" }) {
  const size = IMAGE_SIZES[input.kind];
  const context = ImageManipulator.manipulate(input.uri);
  // Never scale up a small photo.
  if (input.width > size.width) context.resize({ width: size.width });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: size.compress });
  return uploadFile({ uri: saved.uri, purpose: input.kind, contentType: "image/jpeg" });
}
