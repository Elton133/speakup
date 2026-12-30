"use client";

import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Agreement01Icon, BulbIcon, Sun03Icon } from "@hugeicons/core-free-icons";
import type { Post, ReactionType } from "../../lib/types";
import { useSession } from "../../lib/forooms-api";
import { REACTION_LABEL, REACTION_TYPES, reactionTotal, useReact } from "../../lib/queries";
import { compact } from "./post-bits";
import { useAuthPrompt } from "./providers";
import { spring } from "./motion";
import "./post.css";

/**
 * The reactions beside the heart, as in the app (mobile/src/components/
 * reaction-bar.tsx): "I'm with you", "This helped", "Needed this". One per
 * person per post; picking yours again takes it back.
 */
const ICON = { with_you: Agreement01Icon, helped: BulbIcon, needed: Sun03Icon } as const;

export function ReactionIcon({ type, size = 20 }: { type: ReactionType; size?: number }) {
  return <HugeiconsIcon icon={ICON[type]} size={size} color="currentColor" strokeWidth={1.8} aria-hidden="true" />;
}

/** Sets or clears the viewer's reaction, asking a visitor to sign in first. */
function usePick(post: Post) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const react = useReact();
  const mine = post.viewer?.reaction ?? null;
  return {
    mine,
    pick(type: ReactionType) {
      if (session.status !== "signedIn") return prompt("Sign in to react to posts.");
      react.mutate({ post, type: mine === type ? null : type });
    },
  };
}

/** A row of the three reactions with their counts, for the post page. */
export function ReactionBar({ post }: { post: Post }) {
  const { mine, pick } = usePick(post);
  return (
    <div className="fp-reactbar" role="group" aria-label="Reactions">
      {REACTION_TYPES.map((t) => {
        const n = post.reactions?.[t] ?? 0;
        const on = mine === t;
        return (
          <motion.button
            key={t}
            className={`fp-reactbar__btn ${on ? "is-on" : ""}`}
            aria-pressed={on}
            aria-label={on ? `Remove "${REACTION_LABEL[t]}"` : REACTION_LABEL[t]}
            whileTap={{ scale: 0.92 }}
            onClick={() => pick(t)}
          >
            <motion.span key={on ? "on" : "off"} initial={{ scale: on ? 0.5 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 14 }} style={{ display: "grid" }}>
              <ReactionIcon type={t} size={18} />
            </motion.span>
            <span>{REACTION_LABEL[t]}</span>
            {n ? <strong>{compact(n)}</strong> : null}
          </motion.button>
        );
      })}
    </div>
  );
}

/**
 * The three reactions as a floating picker. Opens beside the heart on hover
 * or a long press (see useReactionTrigger), or from the small chip below it.
 */
export function ReactionPicker({ post, onClose, className = "" }: { post: Post; onClose: () => void; className?: string }) {
  const { mine, pick } = usePick(post);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Presses on the picker's own wrapper (the heart and its chip) are left to
    // them, so the chip can close the picker it opened.
    const onDown = (e: PointerEvent) => !(ref.current?.parentElement ?? ref.current)?.contains(e.target as Node) && onClose();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <motion.div
      ref={ref}
      className={`fp-picker ${className}`}
      role="menu"
      aria-label="React"
      initial={{ opacity: 0, scale: 0.8, x: 10 }}
      animate={{ opacity: 1, scale: 1, x: 0 }}
      exit={{ opacity: 0, scale: 0.85, x: 6 }}
      transition={spring}
      onClick={(e) => e.stopPropagation()}
    >
      {REACTION_TYPES.map((t, i) => (
        <motion.button
          key={t}
          role="menuitemradio"
          aria-checked={mine === t}
          className={`fp-picker__opt ${mine === t ? "is-on" : ""}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.03 + i * 0.045 }}
          whileHover={{ scale: 1.12 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => {
            pick(t);
            onClose();
          }}
        >
          <ReactionIcon type={t} size={22} />
          <span>{REACTION_LABEL[t]}</span>
        </motion.button>
      ))}
    </motion.div>
  );
}

/**
 * Wiring for the heart: hovering it with a mouse for a moment, or pressing
 * and holding on a touch screen, opens the picker. `swallowClick` tells the
 * heart's click handler that a long press just happened, so it doesn't like.
 */
export function useReactionTrigger() {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  return {
    open,
    setOpen,
    swallowClick() {
      const was = longPressed.current;
      longPressed.current = false;
      return was;
    },
    bind: {
      onPointerEnter: (e: React.PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        clear();
        timer.current = setTimeout(() => setOpen(true), 550);
      },
      onPointerLeave: (e: React.PointerEvent) => {
        if (e.pointerType === "mouse") clear();
      },
      onPointerDown: (e: React.PointerEvent) => {
        if (e.pointerType === "mouse") return;
        longPressed.current = false;
        clear();
        timer.current = setTimeout(() => {
          longPressed.current = true;
          setOpen(true);
        }, 450);
      },
      onPointerUp: (e: React.PointerEvent) => {
        if (e.pointerType !== "mouse") clear();
      },
      onContextMenu: (e: React.MouseEvent) => {
        // A long press on a phone would otherwise open the browser's menu.
        if (open || longPressed.current) e.preventDefault();
      },
    },
  };
}

/** The chip under the heart: your reaction (or a neutral one) and the total. */
export function ReactionChip({ post, onClick }: { post: Post; onClick: () => void }) {
  const mine = post.viewer?.reaction ?? null;
  const total = reactionTotal(post);
  return (
    <button className={`fp-reactchip ${mine ? "is-on" : ""}`} aria-label={mine ? `Your reaction: ${REACTION_LABEL[mine]}` : "React"} onClick={onClick}>
      <ReactionIcon type={mine ?? "with_you"} size={16} />
      {total ? <span>{compact(total)}</span> : null}
    </button>
  );
}
