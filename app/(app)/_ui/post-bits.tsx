"use client";

import { AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { Author, Media, Post } from "../../lib/types";
import { useSession } from "../../lib/forooms-api";
import { useVote } from "../../lib/queries";
import { cardFor } from "../../lib/cards";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, MicIcon, MuteIcon, PauseGlyph, PlayGlyph, VolumeIcon } from "./icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowExpand01Icon } from "@hugeicons/core-free-icons";
import { MediaViewer, useVideoSource } from "./media-viewer";
import { useAuthPrompt } from "./providers";
import "./post.css";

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

/** "1:05" from milliseconds. */
export function clock(ms: number | null | undefined) {
  const s = Math.max(0, Math.round((ms ?? 0) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * The old colour grounds, kept for anything that still imports them (link
 * previews). Text posts now wear their art card (lib/cards.ts).
 */
import { groundFor } from "../../lib/grounds";
export { groundFor };

/** Photos and videos to show, in order. Failed uploads are left out. */
export function visualMedia(post: Pick<Post, "media">) {
  return post.media.filter((m) => m.status !== "failed" && (m.kind === "photo" || m.kind === "video"));
}

/** The post's voice note (or audio track), if it has one. */
export function voiceOf(post: Pick<Post, "media">) {
  return post.media.find((m) => (m.kind === "voice" || m.kind === "audio") && m.status !== "failed") ?? null;
}

/**
 * A text post can hold several cards you swipe through: a line holding only
 * "---" starts the next one (the composer joins cards with "\n---\n").
 */
export function slidesOf(post: Pick<Post, "body">) {
  const parts = post.body
    .split(/\n\s*---\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts : [post.body];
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

/* -------------------------------------------------------------- visual ---- */

/**
 * The post's visual, filling its frame: a pager of photos and videos, or the
 * text on its art card (swipeable when it has several cards), with its poll
 * and voice note. `compact` is the small tile in grids: first item only, with
 * badges for video length, more items and a voice note.
 *
 * `open` puts the full-screen viewer in reach: "tap" opens it from a click on
 * the media (post page), "button" adds a small expand button (feed, where a
 * click opens the post instead).
 */
export function PostVisual({
  post,
  active = true,
  compact: small = false,
  open,
}: {
  post: Post;
  active?: boolean;
  compact?: boolean;
  open?: "tap" | "button";
}) {
  const visual = visualMedia(post);
  const voice = voiceOf(post);
  const [viewing, setViewing] = useState<number | null>(null);

  if (small) return <Tile post={post} visual={visual} voice={voice} />;
  if (!visual.length) return <TextCard post={post} voice={voice} />;

  return (
    <>
      <Pager
        count={visual.length}
        label="Media"
        render={(i, current) => (
          <MediaSlide
            media={visual[i]!}
            playing={active && current && viewing === null}
            onOpen={open === "tap" ? () => setViewing(i) : undefined}
          />
        )}
        extra={(current) => (
          <>
            {open === "button" ? (
              <button
                className="fp-expand" onDoubleClick={stop}
                aria-label="View full screen"
                onClick={(e) => {
                  e.stopPropagation();
                  setViewing(current);
                }}
              >
                <HugeiconsIcon icon={ArrowExpand01Icon} size={18} color="currentColor" strokeWidth={1.8} />
              </button>
            ) : null}
            {voice ? (
              <div className="fp-voice-float">
                <VoicePlayer media={voice} compact />
              </div>
            ) : null}
          </>
        )}
      />
      <AnimatePresence>
        {viewing !== null ? <MediaViewer key="viewer" media={visual} start={viewing} onClose={() => setViewing(null)} /> : null}
      </AnimatePresence>
    </>
  );
}

/**
 * Side-by-side slides that swipe natively (scroll snap), with arrows on
 * devices that have a pointer and dots when there's more than one.
 * `render(i, current)` draws slide i; `extra(current)` floats over them all.
 */
function Pager({
  count,
  label,
  render,
  extra,
}: {
  count: number;
  label: string;
  render: (i: number, current: boolean) => React.ReactNode;
  extra?: (current: number) => React.ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  function goTo(i: number) {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }

  return (
    <div className="fp-pager" aria-roledescription="carousel" aria-label={label}>
      <div
        className="fp-pager__track"
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          if (i !== index) setIndex(Math.min(count - 1, Math.max(0, i)));
        }}
      >
        {Array.from({ length: count }, (_, i) => (
          <div className="fp-pager__slide" key={i} aria-roledescription="slide" aria-label={`${i + 1} of ${count}`}>
            {render(i, i === index)}
          </div>
        ))}
      </div>
      {count > 1 ? (
        <>
          {index > 0 ? (
            <button className="fp-pager__nav fp-pager__nav--prev" onDoubleClick={stop} aria-label="Previous" onClick={(e) => (e.stopPropagation(), goTo(index - 1))}>
              <ChevronLeftIcon size={20} />
            </button>
          ) : null}
          {index < count - 1 ? (
            <button className="fp-pager__nav fp-pager__nav--next" onDoubleClick={stop} aria-label="Next" onClick={(e) => (e.stopPropagation(), goTo(index + 1))}>
              <ChevronRightIcon size={20} />
            </button>
          ) : null}
          <div className="fp-dots" aria-hidden="true">
            {Array.from({ length: count }, (_, n) => (
              <span key={n} className={n === index ? "is-on" : ""} />
            ))}
          </div>
        </>
      ) : null}
      {extra?.(index)}
    </div>
  );
}

function MediaSlide({ media, playing, onOpen }: { media: Media; playing: boolean; onOpen?: () => void }) {
  const open = onOpen
    ? (e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest("button, a")) return;
        e.stopPropagation();
        onOpen();
      }
    : undefined;
  return (
    <div className={`fp-media ${onOpen ? "is-openable" : ""}`} onClick={open}>
      {media.kind === "video" ? <VideoSlide media={media} playing={playing} /> : <Photo media={media} />}
    </div>
  );
}

function Photo({ media }: { media: Media }) {
  return (
    <>
      {/* The same image, blurred, fills the frame behind a contained one. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- user uploads on our own CDN */}
      <img className="fp-media__wash" src={media.url} alt="" aria-hidden="true" loading="lazy" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="fp-media__img" src={media.url} alt={media.alt} loading="lazy" />
    </>
  );
}

/** Keeps a click on a control from also reaching the feed (open post, double-click like). */
const stop = (e: React.SyntheticEvent) => e.stopPropagation();

/** Muted by default, as browsers require for autoplay. One tap unmutes for the session. */
let sessionUnmuted = false;

/** A video that plays while it's the one on screen, loops, and shows its length while paused. */
function VideoSlide({ media, playing }: { media: Media; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(!sessionUnmuted);
  const [paused, setPaused] = useState(true);
  const processing = media.status === "processing";
  useVideoSource(ref, processing ? null : media.url);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (playing) video.play().catch(() => undefined);
    else video.pause();
  }, [playing]);

  if (processing) {
    return (
      <>
        {media.posterUrl ? <Photo media={{ ...media, url: media.posterUrl }} /> : null}
        <div className="fp-processing">
          <span className="fp-processing__spin" />
          <p>Your video is processing. It&apos;ll show here for everyone once it&apos;s ready.</p>
        </div>
      </>
    );
  }

  return (
    <>
      <video
        ref={ref}
        className="fp-media__video"
        poster={media.posterUrl ?? undefined}
        muted={muted}
        loop
        playsInline
        preload="metadata"
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
      />
      {paused ? (
        <span className="fp-playbig" aria-hidden="true">
          <span><PlayGlyph size={26} filled /></span>
          {media.durationMs ? <small>{clock(media.durationMs)}</small> : null}
        </span>
      ) : null}
      <button
        className="fp-sound" onDoubleClick={stop}
        aria-label={muted ? "Unmute" : "Mute"}
        onClick={(e) => {
          e.stopPropagation();
          sessionUnmuted = muted;
          setMuted(!muted);
        }}
      >
        {muted ? <MuteIcon size={18} /> : <VolumeIcon size={18} />}
      </button>
    </>
  );
}

/* --------------------------------------------------------------- cards ---- */

/** Big while it's a headline, smaller as it becomes a paragraph (the app's canvasType). */
function textSize(length: number, small: boolean) {
  if (small) return length > 140 ? 13 : length > 60 ? 15 : 18;
  if (length < 40) return 38;
  if (length < 90) return 31;
  if (length < 160) return 26;
  if (length < 280) return 21;
  return 18;
}

/** A text post on its art card; several cards swipe. Poll, verse and voice ride on the first. */
function TextCard({ post, voice }: { post: Post; voice: Media | null }) {
  const card = cardFor(post);
  const slides = slidesOf(post);
  const style = { backgroundColor: card.bg, backgroundImage: `url(${card.image})`, color: card.fg } as React.CSSProperties;

  return (
    <div className="fp-card" style={style}>
      <Pager
        count={slides.length}
        label="Cards"
        render={(i) => (
          <div className="fp-card__slide">
            {slides[i] ? <p style={{ fontSize: textSize(slides[i]!.length, false) }}>{slides[i]}</p> : null}
            {i === 0 && post.poll ? <PollView post={post} /> : null}
            {i === 0 && voice ? <VoicePlayer media={voice} /> : null}
            {post.scripture && i === slides.length - 1 ? <span className="fp-card__ref">{post.scripture}</span> : null}
          </div>
        )}
      />
    </div>
  );
}

/** The small tile in grids: the first item, with badges. */
function Tile({ post, visual, voice }: { post: Post; visual: Media[]; voice: Media | null }) {
  const first = visual[0];
  if (!first) {
    const card = cardFor(post);
    const slides = slidesOf(post);
    const text = slides[0] ?? "";
    return (
      <div className="fp-card fp-card--tile" style={{ backgroundColor: card.bg, backgroundImage: `url(${card.image})`, color: card.fg }}>
        <div className="fp-card__slide">
          {text ? (
            <p className="fx-clamp-6" style={{ fontSize: textSize(text.length, true) }}>
              {text}
            </p>
          ) : null}
          {post.poll ? <span className="fp-tilepoll">poll · {post.poll.options.length} options</span> : null}
        </div>
        <span className="fp-badges">
          {voice ? (
            <span className="fp-badge">
              <MicIcon size={12} /> {clock(voice.durationMs)}
            </span>
          ) : null}
          {slides.length > 1 ? <span className="fp-badge fp-badge--end">1/{slides.length}</span> : null}
        </span>
      </div>
    );
  }
  const still = first.kind === "video" ? first.posterUrl : first.url;
  return (
    <div className="fp-media">
      {still ? (
        // eslint-disable-next-line @next/next/no-img-element -- user uploads on our own CDN
        <img className="fp-media__cover" src={still} alt={first.alt} loading="lazy" />
      ) : (
        <span className="fp-media__blank" />
      )}
      {first.kind === "video" && first.status === "processing" ? <span className="fp-processing fp-processing--tile">processing…</span> : null}
      <span className="fp-badges">
        {first.kind === "video" && first.status !== "processing" ? (
          <span className="fp-badge">
            <PlayGlyph size={11} filled /> {first.durationMs ? clock(first.durationMs) : null}
          </span>
        ) : null}
        {voice ? (
          <span className="fp-badge">
            <MicIcon size={12} /> {clock(voice.durationMs)}
          </span>
        ) : null}
        {visual.length > 1 ? <span className="fp-badge fp-badge--end">1/{visual.length}</span> : null}
      </span>
    </div>
  );
}

/* --------------------------------------------------------------- voice ---- */

/** Only one voice note plays at a time, anywhere on the page. */
let playingNow: HTMLAudioElement | null = null;

/** Bar heights for a voice note's waveform, the same every time for the same note. */
function waveOf(seed: string, count: number) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return Array.from({ length: count }, () => {
    h = (h * 1103515245 + 12345) | 0;
    return 0.25 + (Math.abs(h >> 8) % 100) / 133;
  });
}

/**
 * A voice note: play/pause, a waveform that fills as it plays (click to
 * seek) and the time. `compact` is the floating pill over photos and videos.
 */
export function VoicePlayer({ media, compact: pill = false }: { media: Media; compact?: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(media.durationMs ?? 0);
  const bars = waveOf(media.url, pill ? 18 : 32);
  const done = length ? Math.min(1, at / length) : 0;

  function toggle(e: React.MouseEvent) {
    e.stopPropagation();
    const audio = ref.current;
    if (!audio) return;
    if (audio.paused) {
      if (playingNow && playingNow !== audio) playingNow.pause();
      playingNow = audio;
      void audio.play().catch(() => undefined);
    } else audio.pause();
  }

  return (
    <div
      className={`fp-voice ${pill ? "fp-voice--pill" : ""} ${playing ? "is-playing" : ""}`}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <audio
        ref={ref}
        src={media.url}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => (setPlaying(false), setAt(0))}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime * 1000)}
        onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setLength(e.currentTarget.duration * 1000)}
      />
      <button className="fp-voice__play" aria-label={playing ? "Pause voice note" : "Play voice note"} onClick={toggle}>
        {playing ? <PauseGlyph size={16} filled /> : <PlayGlyph size={16} filled />}
      </button>
      <div
        className="fp-voice__wave"
        role="slider"
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(length / 1000)}
        aria-valuenow={Math.round(at / 1000)}
        tabIndex={0}
        onClick={(e) => {
          const audio = ref.current;
          if (!audio || !length) return;
          const box = e.currentTarget.getBoundingClientRect();
          const t = ((e.clientX - box.left) / box.width) * (length / 1000);
          audio.currentTime = Math.max(0, t);
          setAt(t * 1000);
        }}
        onKeyDown={(e) => {
          const audio = ref.current;
          if (!audio) return;
          if (e.key === "ArrowRight") audio.currentTime += 5;
          else if (e.key === "ArrowLeft") audio.currentTime = Math.max(0, audio.currentTime - 5);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {bars.map((h, i) => (
          <span key={i} className={i / bars.length < done ? "is-done" : ""} style={{ height: `${Math.round(h * 100)}%` }} />
        ))}
      </div>
      <span className="fp-voice__time">{clock(playing || at ? at : length)}</span>
      {!pill && media.title ? <span className="fp-voice__title">{media.title}{media.artist ? ` · ${media.artist}` : ""}</span> : null}
    </div>
  );
}

/* ---------------------------------------------------------------- poll ---- */

const LETTERS = ["A", "B", "C", "D"];

/** "ends in 2 days", "ends in 5 hours", "final results", or null when it's open-ended. */
function timeLeft(endsAt: string | null, now: number) {
  if (!endsAt) return null;
  const ms = Date.parse(endsAt) - now;
  if (ms <= 0) return "final results";
  const h = Math.round(ms / 3_600_000);
  if (h < 1) return "ends in under an hour";
  if (h < 48) return `ends in ${h} ${h === 1 ? "hour" : "hours"}`;
  return `ends in ${Math.round(h / 24)} days`;
}

/**
 * A poll you can vote on once: pick an option and the results grow in, yours
 * in orange, the leader ticked. A closed poll only shows its results.
 */
export function PollView({ post }: { post: Post }) {
  const vote = useVote();
  const session = useSession();
  const prompt = useAuthPrompt();
  const [now] = useState(() => Date.now());
  const poll = post.poll!;
  const voted = post.viewer?.votedOptionId ?? null;
  const ended = Boolean(poll.endsAt && Date.parse(poll.endsAt) <= now);
  const show = Boolean(voted) || ended;
  const total = poll.options.reduce((n, o) => n + o.votes, 0);
  const top = Math.max(0, ...poll.options.map((o) => o.votes));
  const left = timeLeft(poll.endsAt, now);

  return (
    <div className="fp-poll" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {poll.options.map((o, i) => {
        const share = total ? Math.round((o.votes / total) * 100) : 0;
        const mine = voted === o.id;
        const leading = show && total > 0 && o.votes === top;
        return (
          <button
            key={o.id}
            className={`fp-poll__opt ${mine ? "is-mine" : ""}`}
            disabled={show || vote.isPending}
            aria-label={`${o.text}${show ? `, ${share}%` : ""}${mine ? ", your vote" : ""}`}
            onClick={() => {
              if (session.status !== "signedIn") return prompt("Sign in to vote.");
              vote.mutate({ post, optionId: o.id });
            }}
          >
            <span className="fp-poll__fill" style={{ width: show ? `${share}%` : 0, transitionDelay: `${i * 70}ms` }} />
            <span className="fp-poll__letter">{mine ? <CheckIcon size={14} /> : LETTERS[i]}</span>
            <span className="fp-poll__text">{o.text}</span>
            {show ? <strong className={leading ? "is-lead" : ""}>{share}%</strong> : null}
          </button>
        );
      })}
      <span className="fp-poll__meta">
        {vote.error ? (vote.error instanceof Error ? vote.error.message : "Couldn't vote.") : `${compact(total)} vote${total === 1 ? "" : "s"}${left ? ` · ${left}` : ""}`}
      </span>
    </div>
  );
}
