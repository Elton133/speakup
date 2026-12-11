"use client";

import { useEffect, useRef, useState } from "react";
import type { Author, Media, Post } from "../../lib/types";
import { api } from "../../lib/forooms-api";
import { patchPost } from "../../lib/queries";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeftIcon, ChevronRightIcon, MuteIcon, VolumeIcon } from "./icons";

/* ------------------------------------------------------------ helpers ---- */

export function compact(n: number) {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, "")}K`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

export function ago(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** Deep, readable grounds for text posts, picked by post id. */
const GROUNDS = [
  ["#3A1408", "#EC5800"],
  ["#0F2A3A", "#2B6CB0"],
  ["#13281F", "#0F7A6C"],
  ["#2A1033", "#7B3FA0"],
  ["#3A1418", "#B83246"],
  ["#2A2410", "#A27A12"],
] as const;
export function groundFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) | 0;
  return GROUNDS[Math.abs(h) % GROUNDS.length]!;
}

export function Avatar({ author, size = 40 }: { author: Pick<Author, "displayName" | "avatarUrl" | "avatarColor"> | null; size?: number }) {
  if (author?.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- user uploads on our own CDN
    return <img className="fx-avatar" src={author.avatarUrl} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  }
  const initial = author ? author.displayName.trim().charAt(0).toUpperCase() : "?";
  return (
    <span className="fx-avatar fx-avatar--text" style={{ width: size, height: size, fontSize: size * 0.42, background: author?.avatarColor ?? "#333" }}>
      {author ? initial : "·"}
    </span>
  );
}

/* -------------------------------------------------------------- media ---- */

/** The post's visual: photos, video, a poll, or a text card. Fills its frame. */
export function PostVisual({ post, active = true, compact: small = false }: { post: Post; active?: boolean; compact?: boolean }) {
  const visual = post.media.filter((m) => m.kind === "photo" || m.kind === "video");
  if (visual[0]?.kind === "video") return <VideoPlayer media={visual[0]} active={active} small={small} />;
  if (visual.length) return <Photos media={visual} small={small} />;
  return <TextCard post={post} small={small} />;
}

function TextCard({ post, small }: { post: Post; small: boolean }) {
  const [from, to] = groundFor(post.id);
  const len = post.body.length;
  const size = small ? (len > 140 ? 13 : 16) : len > 360 ? 20 : len > 180 ? 26 : len > 80 ? 32 : 40;
  return (
    <div className="fx-textcard" style={{ background: `radial-gradient(120% 90% at 20% 10%, ${to} 0%, ${from} 70%)` }}>
      <p style={{ fontSize: size }} className={small ? "fx-clamp-6" : undefined}>
        {post.body}
      </p>
      {post.poll && !small ? <Poll post={post} /> : null}
      {post.scripture && !small ? <span className="fx-textcard__ref">{post.scripture}</span> : null}
    </div>
  );
}

function Photos({ media, small }: { media: Media[]; small: boolean }) {
  const [i, setI] = useState(0);
  const m = media[i]!;
  return (
    <div className="fx-photos">
      {/* The same image, blurred, fills the frame behind a contained one. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="fx-photos__wash" src={m.url} alt="" aria-hidden="true" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="fx-photos__img" src={m.url} alt={m.alt} loading="lazy" />
      {media.length > 1 && !small ? (
        <>
          {i > 0 ? (
            <button className="fx-photos__nav fx-photos__nav--prev" aria-label="Previous photo" onClick={(e) => (e.stopPropagation(), setI(i - 1))}>
              <ChevronLeftIcon size={20} />
            </button>
          ) : null}
          {i < media.length - 1 ? (
            <button className="fx-photos__nav fx-photos__nav--next" aria-label="Next photo" onClick={(e) => (e.stopPropagation(), setI(i + 1))}>
              <ChevronRightIcon size={20} />
            </button>
          ) : null}
          <div className="fx-dots">
            {media.map((_, n) => (
              <span key={n} className={n === i ? "is-on" : ""} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Muted by default, as browsers require for autoplay. One tap unmutes for the session. */
let sessionUnmuted = false;

function VideoPlayer({ media, active, small }: { media: Media; active: boolean; small: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(!sessionUnmuted);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let hls: { destroy(): void } | null = null;
    const isHls = media.url.endsWith(".m3u8");
    if (isHls && !video.canPlayType("application/vnd.apple.mpegurl")) {
      void import("hls.js").then(({ default: Hls }) => {
        if (!Hls.isSupported()) return;
        const h = new Hls({ capLevelToPlayerSize: true });
        h.loadSource(media.url);
        h.attachMedia(video);
        hls = h;
      });
    } else video.src = media.url;
    return () => hls?.destroy();
  }, [media.url]);

  useEffect(() => {
    const video = ref.current;
    if (!video || small) return;
    if (active) video.play().catch(() => undefined);
    else video.pause();
  }, [active, small]);

  return (
    <div className="fx-video" onClick={() => (ref.current?.paused ? ref.current.play() : ref.current?.pause())}>
      <video ref={ref} poster={media.posterUrl ?? undefined} muted={muted} loop playsInline preload="metadata" />
      {!small ? (
        <button
          className="fx-icon-btn fx-video__sound"
          aria-label={muted ? "Unmute" : "Mute"}
          onClick={(e) => {
            e.stopPropagation();
            sessionUnmuted = muted;
            setMuted(!muted);
          }}
        >
          {muted ? <MuteIcon size={20} /> : <VolumeIcon size={20} />}
        </button>
      ) : null}
    </div>
  );
}

function Poll({ post }: { post: Post }) {
  const client = useQueryClient();
  const poll = post.poll!;
  const voted = post.viewer?.votedOptionId ?? null;
  const total = poll.options.reduce((n, o) => n + o.votes, 0);
  const [error, setError] = useState<string | null>(null);
  async function vote(optionId: string) {
    if (voted) return;
    try {
      const r = await api<{ post: Post }>(`/posts/${post.id}/vote`, { method: "POST", json: { optionId } });
      patchPost(client, post.id, () => r.post);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't vote.");
    }
  }
  return (
    <div className="fx-poll" onClick={(e) => e.stopPropagation()}>
      {poll.options.map((o) => {
        const pct = total ? Math.round((o.votes / total) * 100) : 0;
        return (
          <button key={o.id} className={`fx-poll__opt ${voted === o.id ? "is-mine" : ""}`} disabled={Boolean(voted)} onClick={() => vote(o.id)}>
            {voted ? <span className="fx-poll__bar" style={{ width: `${pct}%` }} /> : null}
            <span>{o.text}</span>
            {voted ? <strong>{pct}%</strong> : null}
          </button>
        );
      })}
      <span className="fx-poll__meta">{error ?? `${compact(total)} vote${total === 1 ? "" : "s"}`}</span>
    </div>
  );
}
