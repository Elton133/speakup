"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./forooms-api";
import type { PostMediaInput } from "./types";

/**
 * Uploads from the browser, the same contract as the app (mobile/src/api/
 * media.ts). Files go straight to storage: the API signs a short-lived URL,
 * the browser PUTs the file there, and the public URL comes back.
 *
 *   POST /media/uploads { purpose, contentType, bytes } → { uploadUrl, headers, url }
 *   POST /media/videos { bytes } → { uploadUrl, uid }   (Cloudflare Stream; multipart "file")
 */
export type UploadPurpose = "photo" | "avatar" | "cover" | "video" | "voice" | "audio" | "sticker";
export type OnProgress = (fraction: number) => void;

const FAILED = "The upload didn't go through. Check your connection and try again.";

/** XHR, not fetch: only XHR reports upload progress, and a big video with no progress looks frozen. */
function send(method: "PUT" | "POST", url: string, body: Blob | FormData, headers: Record<string, string>, onProgress?: OnProgress) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && e.total > 0 && onProgress(Math.min(1, e.loaded / e.total));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(FAILED)));
    xhr.onerror = () => reject(new Error(FAILED));
    xhr.ontimeout = () => reject(new Error(FAILED));
    xhr.send(body);
  });
}

/** Uploads a file or blob and returns its public URL. */
export async function uploadFile(file: Blob, purpose: UploadPurpose, onProgress?: OnProgress, contentType?: string) {
  const type = contentType || file.type || "application/octet-stream";
  const signed = await api<{ uploadUrl: string; headers: Record<string, string>; url: string }>("/media/uploads", {
    method: "POST",
    json: { purpose, contentType: type, bytes: file.size },
  });
  await send("PUT", signed.uploadUrl, file, signed.headers, onProgress);
  onProgress?.(1);
  return signed.url;
}

/* -------------------------------------------------------------- images ---- */

/**
 * Shrinks and re-encodes a picture in the browser before it leaves the
 * device: a 12-megapixel photo becomes a few hundred KB. `square` crops the
 * middle (stickers).
 */
export async function resizeImage(file: Blob, opts: { maxWidth: number; square?: boolean; type?: "image/jpeg" | "image/webp"; quality?: number }) {
  const bitmap = await createImageBitmap(file);
  let sx = 0, sy = 0, sw = bitmap.width, sh = bitmap.height;
  if (opts.square) {
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2;
    sy = (sh - side) / 2;
    sw = sh = side;
  }
  const scale = Math.min(1, opts.maxWidth / sw);
  const width = Math.round(sw * scale);
  const height = Math.round(sh * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
  bitmap.close();
  const type = opts.type ?? "image/jpeg";
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that picture."))), type, opts.quality ?? 0.8));
  return { blob, width, height, type };
}

const IMAGE_SIZES = {
  avatar: { maxWidth: 512, quality: 0.75 },
  cover: { maxWidth: 1500, quality: 0.72 },
  photo: { maxWidth: 1600, quality: 0.75 },
  sticker: { maxWidth: 512, quality: 0.82, square: true },
} as const;

/** Shrinks and uploads a profile photo, cover, photo or sticker. */
export async function uploadImage(file: Blob, kind: keyof typeof IMAGE_SIZES, onProgress?: OnProgress) {
  const size = IMAGE_SIZES[kind];
  // Avatars and covers must be JPEG or WebP; stickers keep WebP.
  const out = await resizeImage(file, { ...size, type: kind === "sticker" ? "image/webp" : "image/jpeg" });
  const url = await uploadFile(out.blob, kind, onProgress, out.type);
  return { url, width: out.width, height: out.height };
}

/* -------------------------------------------------------------- videos ---- */

/** Size and length of a video file, read by the browser. */
export function videoInfo(file: Blob) {
  return new Promise<{ width: number; height: number; durationMs: number }>((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      resolve({ width: video.videoWidth, height: video.videoHeight, durationMs: Math.round(video.duration * 1000) });
      URL.revokeObjectURL(video.src);
    };
    video.onerror = () => resolve({ width: 0, height: 0, durationMs: 0 });
    video.src = URL.createObjectURL(file);
  });
}

/** A still from the video for the feed, made in the browser. Null if it can't. */
function posterFrom(file: Blob) {
  return new Promise<Blob | null>((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const done = (b: Blob | null) => {
      URL.revokeObjectURL(video.src);
      resolve(b);
    };
    video.onloadeddata = () => (video.currentTime = Math.min(0.4, video.duration || 0));
    video.onseeked = () => {
      const scale = Math.min(1, 1080 / (video.videoWidth || 1080));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => done(b), "image/jpeg", 0.75);
    };
    video.onerror = () => done(null);
    video.src = URL.createObjectURL(file);
  });
}

/**
 * A video for a post: to Cloudflare Stream when the server has it (adaptive
 * streaming and its own poster), otherwise to storage with a poster made here.
 */
export async function uploadPostVideo(file: File, onProgress?: OnProgress): Promise<PostMediaInput> {
  const info = await videoInfo(file);
  try {
    const { uploadUrl, uid } = await api<{ uploadUrl: string; uid: string }>("/media/videos", { method: "POST", json: { bytes: file.size } });
    const form = new FormData();
    form.append("file", file);
    await send("POST", uploadUrl, form, {}, onProgress);
    return { kind: "video", streamUid: uid, width: info.width || null, height: info.height || null, durationMs: info.durationMs || null };
  } catch (e) {
    if (!(e instanceof ApiError && e.code === "video_unavailable")) throw e;
  }
  const type = file.type === "video/quicktime" ? "video/quicktime" : "video/mp4";
  const url = await uploadFile(file, "video", (f) => onProgress?.(f * 0.9), type);
  const poster = await posterFrom(file);
  const posterUrl = poster ? await uploadFile(poster, "photo", undefined, "image/jpeg").catch(() => null) : null;
  onProgress?.(1);
  return { kind: "video", url, posterUrl, width: info.width || null, height: info.height || null, durationMs: info.durationMs || null };
}

/** A photo or video for a post. */
export async function uploadPostMedia(file: File, onProgress?: OnProgress): Promise<PostMediaInput> {
  if (file.type.startsWith("video/")) return uploadPostVideo(file, onProgress);
  const out = await uploadImage(file, "photo", onProgress);
  return { kind: "photo", url: out.url, width: out.width, height: out.height, alt: "" };
}

/* --------------------------------------------------------------- voice ---- */

/**
 * The audio type to record in. MP4 with AAC first: it plays everywhere,
 * including the iPhone app. Recent Chrome and Safari can record it; Firefox
 * only records WebM, which the server also accepts.
 */
function recordingType() {
  for (const t of ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm"]) if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) return t;
  return "";
}

/**
 * Records a voice note with the microphone. `start` asks for the mic; `stop`
 * resolves to the recording; `cancel` throws it away. Capped at five minutes.
 */
export function useVoiceRecorder(maxMs = 5 * 60_000) {
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const [recording, setRecording] = useState(false);
  const [ms, setMs] = useState(0);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      const elapsed = Date.now() - startedAt.current;
      setMs(elapsed);
      if (elapsed >= maxMs) recorder.current?.stop();
    }, 200);
    return () => clearInterval(t);
  }, [recording, maxMs]);

  async function start() {
    const type = recordingType();
    if (!type || !navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't record audio.");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => {
      throw new Error("Allow the microphone for Forooms in your browser to record.");
    });
    chunks.current = [];
    const r = new MediaRecorder(stream, { mimeType: type });
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    recorder.current = r;
    startedAt.current = Date.now();
    setMs(0);
    r.start(250);
    setRecording(true);
  }

  function finish(keep: boolean) {
    return new Promise<{ blob: Blob; durationMs: number; type: string } | null>((resolve) => {
      const r = recorder.current;
      if (!r) return resolve(null);
      const durationMs = Date.now() - startedAt.current;
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        setRecording(false);
        const type = r.mimeType.split(";")[0] || "audio/webm";
        resolve(keep && durationMs > 700 ? { blob: new Blob(chunks.current, { type }), durationMs: Math.min(durationMs, maxMs), type } : null);
      };
      if (r.state !== "inactive") r.stop();
      else r.onstop?.(new Event("stop"));
    });
  }

  return { recording, ms, start, stop: () => finish(true), cancel: () => finish(false) };
}

/** Uploads a recorded voice note. */
export async function uploadVoice(note: { blob: Blob; type: string }, onProgress?: OnProgress) {
  return uploadFile(note.blob, "voice", onProgress, note.type);
}
