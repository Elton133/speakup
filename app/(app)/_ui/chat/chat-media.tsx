"use client";

/* eslint-disable @next/next/no-img-element -- chat photos are user uploads on our own CDN */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MessageMedia } from "../../../lib/types";
import { uploadFile, uploadImage, videoInfo, type OnProgress } from "../../../lib/media";
import { CloseIcon, PauseGlyph, PlayGlyph } from "../icons";

/**
 * Photos, videos and voice notes in a chat, the same as the app
 * (mobile/src/components/chat-media.tsx).
 */

export const clockOf = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/* ------------------------------------------------------------ sending ---- */

const VIDEO_MAX_MS = 3 * 60_000;
/** What the server stores for chat videos (server/src/modules/media/routes.ts). */
const VIDEO_TYPES = ["video/mp4", "video/quicktime"];

/**
 * Uploads a picked photo or video and resolves to the media to send. Photos
 * are shrunk in the browser first. Chat videos go to our own storage (not
 * Cloudflare Stream), MP4 or MOV, up to three minutes.
 */
export async function uploadChatFile(file: File, onProgress?: OnProgress): Promise<MessageMedia> {
  if (file.type.startsWith("video/")) {
    if (!VIDEO_TYPES.includes(file.type)) throw new Error("That video type can't be sent. Try an MP4.");
    const info = await videoInfo(file);
    if (info.durationMs > VIDEO_MAX_MS + 500) throw new Error("Videos can be up to 3 minutes.");
    const url = await uploadFile(file, "video", onProgress, file.type);
    return { kind: "video", url, width: info.width || null, height: info.height || null, durationMs: info.durationMs ? Math.max(1, info.durationMs) : null };
  }
  if (!file.type.startsWith("image/")) throw new Error("Send a photo or a video.");
  const out = await uploadImage(file, "photo", onProgress);
  return { kind: "photo", url: out.url, width: out.width, height: out.height };
}

/* ------------------------------------------------------------ bubbles ---- */

/** Fits a picture of this shape into the bubble's box. */
function fit(width?: number | null, height?: number | null, maxW = 260, maxH = 320) {
  const ratio = width && height ? height / width : 1;
  let w = maxW;
  let h = w * ratio;
  if (h > maxH) {
    h = maxH;
    w = h / ratio;
  }
  return { width: Math.round(w), height: Math.round(h) };
}

/** A photo in a chat. Clicking it opens it full screen (the chat handles the click). */
export function PhotoBubble({ media }: { media: Extract<MessageMedia, { kind: "photo" | "voice" | "video" }> }) {
  const box = fit(media.width, media.height);
  return <img className="ck-photo" src={media.url} alt="Photo" loading="lazy" style={{ aspectRatio: `${box.width} / ${box.height}`, width: box.width }} />;
}

/** A short video, with the browser's own controls. */
export function VideoBubble({ media }: { media: Extract<MessageMedia, { kind: "photo" | "voice" | "video" }> }) {
  const box = fit(media.width, media.height, 280, 360);
  return (
    <video
      className="ck-video"
      src={media.url}
      controls
      playsInline
      preload="metadata"
      style={{ aspectRatio: `${box.width} / ${box.height}`, width: box.width }}
      // Keeps a click on the controls from opening the message menu.
      onClick={(e) => e.stopPropagation()}
    />
  );
}

/** A voice note: play/pause, how far along, and the time. One plays at a time. */
export function VoiceBubble({ media, mine }: { media: Extract<MessageMedia, { kind: "photo" | "voice" | "video" }>; mine: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(media.durationMs ?? 0);
  const progress = length ? Math.min(1, at / length) : 0;

  function toggle(e: React.MouseEvent) {
    e.stopPropagation();
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      // Stop any other voice note that's playing.
      document.querySelectorAll<HTMLAudioElement>("audio[data-voice]").forEach((other) => other !== a && other.pause());
      void a.play().catch(() => setPlaying(false));
    } else a.pause();
  }

  function seek(e: React.MouseEvent<HTMLSpanElement>) {
    e.stopPropagation();
    const a = audio.current;
    if (!a || !length) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = (Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * length) / 1000;
  }

  return (
    <span className={`ck-voice ${mine ? "is-mine" : ""}`}>
      <audio
        ref={audio}
        data-voice
        src={media.url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setAt(0);
        }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime * 1000)}
        onLoadedMetadata={(e) => {
          // WebM recordings often report Infinity until played through; keep the sent length then.
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setLength(d * 1000);
        }}
      />
      <button type="button" className="ck-voice__play" aria-label={playing ? "Pause voice message" : "Play voice message"} onClick={toggle}>
        {playing ? <PauseGlyph size={18} filled /> : <PlayGlyph size={18} filled />}
      </button>
      <span className="ck-voice__track" onClick={seek} role="presentation">
        <span className="ck-voice__fill" style={{ width: `${progress * 100}%` }} />
      </span>
      <span className="ck-voice__time">{clockOf(playing || at ? at : length)}</span>
    </span>
  );
}

/** While recording: a pulsing dot, the time, and cancel. The mic button sends. */
export function RecordingBar({ ms, onCancel }: { ms: number; onCancel: () => void }) {
  return (
    <div className="ck-recording" role="status" aria-live="polite">
      <span className="ck-recording__dot" aria-hidden="true" />
      <span className="ck-recording__time">{clockOf(ms)}</span>
      <span className="ck-recording__hint">recording… tap ↑ to send</span>
      <button type="button" className="ck-iconbtn" aria-label="Cancel voice note" onClick={onCancel}>
        <CloseIcon size={20} />
      </button>
    </div>
  );
}

/** A chat photo full screen. Escape or a click outside closes it. */
export function Lightbox({ url, onClose }: { url: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="ck-lightbox" role="dialog" aria-label="Photo" onClick={onClose}>
      <button type="button" className="ck-lightbox__close" aria-label="Close" onClick={onClose}>
        <CloseIcon size={26} />
      </button>
      <img src={url} alt="Photo" onClick={(e) => e.stopPropagation()} />
    </div>,
    document.body,
  );
}
