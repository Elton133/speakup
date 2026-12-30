"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Media } from "../../lib/types";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./icons";
import "./post.css";

/**
 * Points a <video> at a post's video. Cloudflare Stream hands out HLS
 * (.m3u8): Safari plays it natively, everyone else gets hls.js, loaded only
 * when a video actually needs it.
 */
export function useVideoSource(ref: React.RefObject<HTMLVideoElement | null>, url: string | null) {
  useEffect(() => {
    const video = ref.current;
    if (!video || !url) return;
    let hls: { destroy(): void } | null = null;
    let gone = false;
    if (url.includes(".m3u8") && !video.canPlayType("application/vnd.apple.mpegurl")) {
      void import("hls.js").then(({ default: Hls }) => {
        if (gone || !Hls.isSupported()) return;
        const h = new Hls({ capLevelToPlayerSize: true });
        h.loadSource(url);
        h.attachMedia(video);
        hls = h;
      });
    } else video.src = url;
    return () => {
      gone = true;
      hls?.destroy();
    };
  }, [ref, url]);
}

/**
 * Full-screen photos and videos, the web side of the app's media viewer
 * (mobile/src/components/media-viewer.tsx). Arrow keys, the side buttons or
 * a swipe move between items; Esc, the close button or a click on the dark
 * edge closes it. A click on a photo zooms in where you clicked, and moving
 * the mouse pans; videos get the browser's own controls.
 */
export function MediaViewer({ media, start = 0, onClose }: { media: Media[]; start?: number; onClose: () => void }) {
  const [index, setIndex] = useState(() => Math.min(Math.max(0, start), media.length - 1));
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [dir, setDir] = useState(0);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const item = media[index];

  const go = useCallback(
    (delta: number) => {
      setZoom(null);
      setDir(delta);
      setIndex((i) => Math.min(media.length - 1, Math.max(0, i + delta)));
    },
    [media.length],
  );

  // Keys are caught before the feed's own arrow-key handler sees them, so the
  // feed behind never scrolls while this is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key !== "ArrowUp" && e.key !== "ArrowDown" && e.key !== "j" && e.key !== "k" && e.key !== " ") return;
      if (e.key === " " && (e.target as HTMLElement).tagName === "VIDEO") return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
    };
  }, [go, onClose]);

  if (!item || typeof document === "undefined") return null;

  return createPortal(
    <motion.div
      className="fp-viewer"
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      // React events bubble out of a portal to the component that opened it;
      // stopping them here keeps a click in the viewer from also opening the
      // post or liking it in the feed underneath.
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        if (!zoom) swipe.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        // A clear sideways swipe moves; a long pull down closes, as on a phone.
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
        else if (dy > 120 && Math.abs(dy) > Math.abs(dx) * 1.5) onClose();
      }}
    >
      <div className="fp-viewer__top">
        {media.length > 1 ? <span className="fp-viewer__count">{index + 1} / {media.length}</span> : <span />}
        <button className="fp-viewer__btn" aria-label="Close" onClick={onClose}>
          <CloseIcon size={22} />
        </button>
      </div>

      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.div
          key={index}
          className="fp-viewer__stage"
          custom={dir}
          initial={{ opacity: 0, x: dir * 60 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: dir * -60 }}
          transition={{ type: "spring", stiffness: 380, damping: 36 }}
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          {item.kind === "video" ? (
            <ViewerVideo media={item} />
          ) : (
            <ViewerPhoto media={item} zoom={zoom} setZoom={setZoom} />
          )}
        </motion.div>
      </AnimatePresence>

      {media.length > 1 ? (
        <>
          <button className="fp-viewer__nav fp-viewer__nav--prev" aria-label="Previous" disabled={index === 0} onClick={() => go(-1)}>
            <ChevronLeftIcon size={26} />
          </button>
          <button className="fp-viewer__nav fp-viewer__nav--next" aria-label="Next" disabled={index === media.length - 1} onClick={() => go(1)}>
            <ChevronRightIcon size={26} />
          </button>
          <div className="fp-viewer__dots" aria-hidden="true">
            {media.map((_, n) => (
              <span key={n} className={n === index ? "is-on" : ""} />
            ))}
          </div>
        </>
      ) : null}
      {item.alt ? <p className="fp-viewer__alt">{item.alt}</p> : null}
    </motion.div>,
    document.body,
  );
}

/** A photo that zooms 2.5× on click, centred where you clicked, and pans with the mouse. */
function ViewerPhoto({ media, zoom, setZoom }: { media: Media; zoom: { x: number; y: number } | null; setZoom: (z: { x: number; y: number } | null) => void }) {
  const ref = useRef<HTMLImageElement>(null);
  function at(e: React.PointerEvent | React.MouseEvent) {
    const box = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 };
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- user uploads on our own CDN
    <img
      ref={ref}
      className={`fp-viewer__photo ${zoom ? "is-zoomed" : ""}`}
      src={media.url}
      alt={media.alt}
      draggable={false}
      style={zoom ? { transform: "scale(2.5)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
      onClick={(e) => {
        e.stopPropagation();
        setZoom(zoom ? null : at(e));
      }}
      onPointerMove={(e) => {
        if (zoom && e.pointerType === "mouse") setZoom(at(e));
      }}
    />
  );
}

function ViewerVideo({ media }: { media: Media }) {
  const ref = useRef<HTMLVideoElement>(null);
  useVideoSource(ref, media.status === "processing" ? null : media.url);
  if (media.status === "processing") {
    return <p className="fp-viewer__note">This video is still processing. It&apos;ll be ready in a moment.</p>;
  }
  return (
    <video
      ref={ref}
      className="fp-viewer__video"
      poster={media.posterUrl ?? undefined}
      controls
      autoPlay
      playsInline
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}
