"use client";

import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { spring } from "./motion";
import type { Post } from "../../lib/types";
import { api, useSession } from "../../lib/forooms-api";
import { useFeedback } from "../../lib/queries";
import { EyeOffIcon, FlagIcon, ImageIcon, InfoIcon, ShareIcon, SparkIcon } from "./icons";
import { shareStoryCard } from "../../lib/share";
import { useAuthPrompt } from "./providers";

const REASONS = ["Spam", "Scam", "Sexual content", "Self-harm", "Bullying or harassment", "Hate", "Violence", "False information", "Something else"];

/**
 * The "•••" menu: steer the feed ("More like this" / "Not interested"),
 * share it as a Stories image or a link, see why it's here, or report it.
 */
export function PostMenu({ post, onClose }: { post: Post; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const feedback = useFeedback();
  const session = useSession();
  const prompt = useAuthPrompt();
  const [view, setView] = useState<"menu" | "why" | "report" | "done">("menu");
  const [done, setDone] = useState("");

  useEffect(() => {
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  function finish(text: string) {
    setDone(text);
    setView("done");
    setTimeout(onClose, 1400);
  }

  return (
    <motion.div
      className="fx-menu"
      ref={ref}
      role="menu"
      style={{ transformOrigin: "bottom right" }}
      initial={{ opacity: 0, scale: 0.85, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, y: 4 }}
      transition={spring}
    >
      {view === "menu" ? (
        <>
          <button role="menuitem" onClick={() => (feedback.mutate({ post, signal: "more" }), finish("You'll see more like this."))}>
            <SparkIcon size={20} /> More like this
          </button>
          <button role="menuitem" onClick={() => (feedback.mutate({ post, signal: "less" }), finish("Got it. Fewer posts like this."))}>
            <EyeOffIcon size={20} /> Not interested
          </button>
          <button
            role="menuitem"
            onClick={async () => {
              setDone("Making your card…");
              setView("done");
              const result = await shareStoryCard(post.id);
              finish(result === "shared" ? "Shared." : result === "downloaded" ? "Saved. Post it to your Story." : result === "cancelled" ? "Not shared." : "That didn't work. Try again.");
            }}
          >
            <ImageIcon size={20} /> Share to Stories
          </button>
          <button
            role="menuitem"
            onClick={async () => {
              await navigator.clipboard.writeText(`${location.origin}/post/${post.id}?via=share`).catch(() => undefined);
              finish("Link copied.");
            }}
          >
            <ShareIcon size={20} /> Copy link
          </button>
          {post.reason ? (
            <button role="menuitem" onClick={() => setView("why")}>
              <InfoIcon size={20} /> Why am I seeing this?
            </button>
          ) : null}
          <button role="menuitem" className="is-danger" onClick={() => (session.status === "signedIn" ? setView("report") : prompt("Sign in to report a post."))}>
            <FlagIcon size={20} /> Report
          </button>
        </>
      ) : null}
      {view === "why" ? (
        <div className="fx-menu__text">
          <strong>{post.reason}</strong>
          <p>Your feed mixes posts on topics you care about, people you follow, new voices and picks from the team. Use “Not interested” or “More like this” to steer it, or turn personalisation off in More.</p>
        </div>
      ) : null}
      {view === "report" ? (
        <>
          <p className="fx-menu__title">Why are you reporting this? Only our team sees it.</p>
          {REASONS.map((r) => (
            <button
              key={r}
              role="menuitem"
              onClick={() => {
                api("/reports", { method: "POST", json: { targetType: "post", targetId: post.id, reason: r } }).catch(() => undefined);
                finish("Thanks. We'll take a look.");
              }}
            >
              {r}
            </button>
          ))}
        </>
      ) : null}
      {view === "done" ? <p className="fx-menu__text">{done}</p> : null}
    </motion.div>
  );
}
