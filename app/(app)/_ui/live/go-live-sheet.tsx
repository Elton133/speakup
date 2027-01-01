"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/forooms-api";
import type { Forum } from "../../../lib/types";
import { DEFAULT_CAPACITY, LIVE_CAPACITIES, useLive, type LivePlace } from "../../../lib/live";
import { TOPICS } from "../../../lib/topics";
import { Sheet } from "./live-bits";

/**
 * Go live: a title, an optional topic, and you're on stage. You land in the
 * room as its host, muted until you tap the mic. With a `place` the live
 * starts in that foroom's room; with a `circle` it's the circle's private
 * live (only its members can get in, and it always fits all of them).
 * Anywhere else you pick how many can listen; in a foroom it starts at the
 * room size the foroom set.
 */
export function GoLiveSheet({ open, onClose, place, circle }: { open: boolean; onClose: () => void; place?: LivePlace; circle?: { id: string; name: string } }) {
  const live = useLive();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  // The foroom's room size, as the starting pick, until you pick another.
  const roomSize = useQuery({
    queryKey: ["go-live-room-size", place?.forumId ?? ""],
    enabled: open && Boolean(place) && !circle,
    queryFn: () => api<{ forum: Forum }>(`/forums/${place!.forumId}`),
    select: (d) => d.forum.settings?.roomSize,
    staleTime: 60_000,
  });
  const [picked, setPicked] = useState<number | null>(null);
  const fromForum = roomSize.data;
  const capacity = picked ?? (fromForum && (LIVE_CAPACITIES as readonly number[]).includes(fromForum) ? fromForum : DEFAULT_CAPACITY);
  const setCapacity = (n: number) => setPicked(n);
  const [busy, setBusy] = useState(false);
  const ready = title.trim().length >= 3 && !busy;

  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    const id = await live.start({
      title: title.trim(),
      topic,
      ...(circle ? { circleId: circle.id } : { capacity }),
      ...(place && !circle ? { forumId: place.forumId, channelId: place.channelId } : {}),
    });
    setBusy(false);
    if (!id) return;
    onClose();
    setTitle("");
    setTopic(null);
    setPicked(null);
    router.push(`/live/${id}`);
  }

  return (
    <Sheet open={open} onClose={onClose} title="go live">
      <form className="lv-golive" onSubmit={go}>
        <p className="lv-sheet__lead">
          {circle ? (
            <>
              Go live in <strong className="lv-golive__place">{circle.name}</strong>. It&apos;s private: only people in the circle can listen, and they&apos;ll hear that you&apos;re on.
            </>
          ) : place ? (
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
        {circle ? null : (
          <div className="lv-golive__size">
            <span className="lv-golive__label">how many can listen</span>
            <div className="lv-golive__topics" role="radiogroup" aria-label="How many can listen">
              {LIVE_CAPACITIES.map((n) => {
                const on = capacity === n;
                return (
                  <button key={n} type="button" role="radio" aria-checked={on} className={`lv-chip ${on ? "is-on" : ""}`} onClick={() => setCapacity(n)}>
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        )}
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
