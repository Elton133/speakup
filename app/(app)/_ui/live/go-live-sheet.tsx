"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLive, type LivePlace } from "../../../lib/live";
import { TOPICS } from "../../../lib/topics";
import { Sheet } from "./live-bits";

/**
 * Go live: a title, an optional topic, and you're on stage. You land in the
 * room as its host, muted until you tap the mic. With a `place` the live
 * starts in that foroom's room.
 */
export function GoLiveSheet({ open, onClose, place }: { open: boolean; onClose: () => void; place?: LivePlace }) {
  const live = useLive();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = title.trim().length >= 3 && !busy;

  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    const id = await live.start({ title: title.trim(), topic, ...(place ? { forumId: place.forumId, channelId: place.channelId } : {}) });
    setBusy(false);
    if (!id) return;
    onClose();
    setTitle("");
    setTopic(null);
    router.push(`/live/${id}`);
  }

  return (
    <Sheet open={open} onClose={onClose} title="go live">
      <form className="lv-golive" onSubmit={go}>
        <p className="lv-sheet__lead">
          {place ? (
            <>
              Go live in <strong className="lv-golive__place">#{place.roomName}</strong> · {place.forumName}. Members can listen in, and you invite them up to talk.
            </>
          ) : (
            "Start a live audio room. People can listen in, and you invite them up to talk."
          )}
        </p>
        <input
          className="lv-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="what are we talking about?"
          maxLength={80}
          enterKeyHint="go"
          aria-label="Room title"
          autoFocus
        />
        <div className="lv-golive__topics" role="radiogroup" aria-label="Topic (optional)">
          {TOPICS.map((t) => {
            const on = topic === t;
            return (
              <button key={t} type="button" role="radio" aria-checked={on} className={`lv-chip ${on ? "is-on" : ""}`} onClick={() => setTopic(on ? null : t)}>
                {t.toLowerCase()}
              </button>
            );
          })}
        </div>
        <button type="submit" className="lv-pill lv-pill--white lv-pill--block" disabled={!ready} aria-busy={busy}>
          {busy ? (
            "going live…"
          ) : (
            <>
              <span className="lv-dot" aria-hidden="true" /> go live
            </>
          )}
        </button>
        <p className="lv-golive__note">You&apos;ll start muted. Your browser asks for the microphone when you first unmute.</p>
      </form>
    </Sheet>
  );
}
