"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { SentIcon } from "@hugeicons/core-free-icons";
import { CloseIcon } from "../icons";
import { spring } from "../motion";
import "./live.css";

/**
 * Small pieces shared by the live room, its chat, the mini bar and the
 * go-live sheet: square faces, the sheet, and sharing a room's link.
 */

/** Faces in a live room are rounded squares, not circles: about a third of their size. */
export function Face({
  name,
  url,
  color,
  size,
  radius,
}: {
  name: string;
  url: string | null;
  color: string;
  size: number | string;
  /** Defaults to 32% of the size. */
  radius?: number | string;
}) {
  // A fixed size, or a width (e.g. "100%") with the height following it.
  const style = { width: size, height: typeof size === "number" ? size : "auto", aspectRatio: "1", borderRadius: radius ?? "32%", fontSize: typeof size === "number" ? size * 0.42 : undefined };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- user uploads on our own CDN
    return <img className="lv-face" src={url} alt="" style={style} />;
  }
  return (
    <span className="lv-face lv-face--text" style={{ ...style, background: color }} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || "·"}
    </span>
  );
}

/** The send arrow for chat (not among the shared icons). */
export function SendGlyph({ size = 20 }: { size?: number }) {
  return <HugeiconsIcon icon={SentIcon} size={size} color="currentColor" strokeWidth={1.9} aria-hidden="true" />;
}

/**
 * A sheet: rises from the bottom on phones, a centred card on computers.
 * Escape or a click outside closes it. Rendered into <body>, so a parent
 * with a backdrop blur (the phone top bar) can't trap it.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="sheet"
          className="lv-scrim"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="lv-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={spring}
          >
            <header className="lv-sheet__head">
              <h2>{title}</h2>
              <button type="button" className="lv-round lv-round--sm" aria-label="Close" onClick={onClose}>
                <CloseIcon size={18} />
              </button>
            </header>
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

const noop = () => () => undefined;

/** Report reasons, the same list posts use. */
export const REPORT_REASONS = ["Spam", "Scam", "Sexual content", "Self-harm", "Bullying or harassment", "Hate", "Violence", "False information", "Something else"];

/**
 * Shares a room's link: the share sheet where there is one (phones), the
 * clipboard elsewhere. Resolves to a confirmation line, or null.
 */
export async function shareRoom(id: string, title: string): Promise<string | null> {
  const url = `${location.origin}/live/${id}?via=share`;
  const text = `Join me live on Forooms: ${title}`;
  if (window.matchMedia("(pointer: coarse)").matches && navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return null;
    } catch (err) {
      if ((err as Error).name === "AbortError") return null;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "Link copied";
  } catch {
    return "Couldn't copy the link";
  }
}
