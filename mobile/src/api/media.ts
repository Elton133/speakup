import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { createVideoPlayer } from "expo-video";
import { api, ApiError } from "@/lib/api-client";
import type { PostMediaInput } from "@/api/types";

/**
 * Uploads straight to storage (Cloudflare R2 / S3): the server signs a
 * short-lived URL, the file goes there directly, and the public URL comes
 * back to put in the post.
 *
 * Contract: POST /media/uploads { purpose, contentType, bytes }
 *           → { uploadUrl, method: "PUT", headers, url, expiresAt }
 */
export type UploadPurpose = "photo" | "avatar" | "cover" | "video" | "voice" | "audio" | "sticker";

/** Called with 0…1 as the file goes up. */
export type OnProgress = (fraction: number) => void;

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

const UPLOAD_FAILED = "The upload didn't go through. Check your connection and try again.";

/**
 * Sends a body with XMLHttpRequest rather than fetch: only XHR reports upload
 * progress, and a 50 MB video with no progress looks frozen.
 */
function send(method: "PUT" | "POST", url: string, body: Blob | FormData, headers: Record<string, string>, onProgress?: OnProgress) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
      };
    }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(UPLOAD_FAILED)));
    xhr.onerror = () => reject(new Error(UPLOAD_FAILED));
    xhr.ontimeout = () => reject(new Error(UPLOAD_FAILED));
    xhr.send(body);
  });
}

/** Uploads a local file and returns its public URL. */
export async function uploadFile(input: { uri: string; purpose: UploadPurpose; contentType?: string | null; onProgress?: OnProgress }) {
  const blob = await (await fetch(input.uri)).blob();
  const contentType = input.contentType || blob.type || guessType(input.uri, "image/jpeg");
  const signed = await api<{ uploadUrl: string; method: "PUT"; headers: Record<string, string>; url: string }>(
    "/media/uploads",
    { method: "POST", data: { purpose: input.purpose, contentType, bytes: blob.size } },
  );
  await send("PUT", signed.uploadUrl, blob, signed.headers, input.onProgress);
  input.onProgress?.(1);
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
  // A photo in a post or a chat.
  photo: { width: 1600, compress: 0.72 },
} as const;

/** Shrinks, re-encodes as JPEG and uploads a profile photo, cover or chat photo. */
export async function uploadImage(input: { uri: string; width: number; kind: "avatar" | "cover" | "photo"; onProgress?: OnProgress }) {
  const shrunk = await shrinkImage(input);
  return uploadFile({ uri: shrunk.uri, purpose: input.kind, contentType: "image/jpeg", onProgress: input.onProgress });
}

async function shrinkImage(input: { uri: string; width: number; kind: keyof typeof IMAGE_SIZES }) {
  const size = IMAGE_SIZES[input.kind];
  const context = ImageManipulator.manipulate(input.uri);
  // Never scale up a small photo.
  if (input.width > size.width) context.resize({ width: size.width });
  const image = await context.renderAsync();
  return image.saveAsync({ format: SaveFormat.JPEG, compress: size.compress });
}

/* ------------------------------------------------------------ for posts ---- */

/** Something picked in the composer, before it is uploaded. */
export type LocalMedia = {
  id: string;
  kind: "photo" | "video";
  uri: string;
  width: number;
  height: number;
  durationMs: number | null;
  mimeType: string | null;
};

/** A photo for a post: shrunk on the phone, then uploaded. */
export async function uploadPostPhoto(item: LocalMedia, onProgress?: OnProgress): Promise<PostMediaInput> {
  const shrunk = await shrinkImage({ uri: item.uri, width: item.width, kind: "photo" });
  const url = await uploadFile({ uri: shrunk.uri, purpose: "photo", contentType: "image/jpeg", onProgress });
  return { kind: "photo", url, width: shrunk.width, height: shrunk.height, alt: "" };
}

/**
 * A still from the video, made on the phone, so the feed has something to
 * show before the video loads (Cloudflare Stream makes its own; plain
 * storage doesn't). Null if the phone can't make one.
 */
async function makePoster(uri: string) {
  const player = createVideoPlayer(uri);
  try {
    const [frame] = await player.generateThumbnailsAsync([0.4], { maxWidth: 1080 });
    if (!frame) return null;
    const image = await ImageManipulator.manipulate(frame).renderAsync();
    return await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.72 });
  } catch {
    return null;
  } finally {
    player.release();
  }
}

/**
 * A video for a post. With Cloudflare Stream set up on the server it goes
 * there (transcoded to adaptive streams, with its own thumbnail); otherwise it
 * goes to plain storage with a poster made on the phone.
 */
export async function uploadPostVideo(item: LocalMedia, onProgress?: OnProgress): Promise<PostMediaInput> {
  const blob = await (await fetch(item.uri)).blob();
  const durationMs = item.durationMs ? Math.max(1, Math.round(item.durationMs)) : null;
  try {
    const { uploadUrl, uid } = await api<{ uploadUrl: string; uid: string }>("/media/videos", {
      method: "POST",
      data: { bytes: blob.size },
    });
    const form = new FormData();
    // React Native's FormData takes a file as { uri, name, type }.
    form.append("file", { uri: item.uri, name: "video.mp4", type: item.mimeType || "video/mp4" } as unknown as Blob);
    await send("POST", uploadUrl, form, {}, onProgress);
    return { kind: "video", streamUid: uid, width: item.width || null, height: item.height || null, durationMs };
  } catch (e) {
    if (!(e instanceof ApiError && e.code === "video_unavailable")) throw e;
  }

  // No Stream: the poster is a small share of the work, so it gets the last 10%.
  const contentType = item.mimeType === "video/quicktime" ? "video/quicktime" : "video/mp4";
  const url = await uploadFile({ uri: item.uri, purpose: "video", contentType, onProgress: (f) => onProgress?.(f * 0.9) });
  const poster = await makePoster(item.uri);
  const posterUrl = poster ? await uploadFile({ uri: poster.uri, purpose: "photo", contentType: "image/jpeg" }).catch(() => null) : null;
  onProgress?.(1);
  return {
    kind: "video",
    url,
    posterUrl,
    width: item.width || poster?.width || null,
    height: item.height || poster?.height || null,
    durationMs,
  };
}

export function uploadPostMedia(item: LocalMedia, onProgress?: OnProgress) {
  return item.kind === "video" ? uploadPostVideo(item, onProgress) : uploadPostPhoto(item, onProgress);
}
