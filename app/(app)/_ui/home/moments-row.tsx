"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { useMemo, useSyncExternalStore } from "react";
import { useSession } from "../../../lib/forooms-api";
import { cardFor, coverOf } from "../../../lib/cards";
import { useFollowingRecent, type RecentPerson } from "../../../lib/home";
import { Avatar } from "../post-bits";
import "./home.css";

/* ---------------------------------------------------------------- seen ---- */

/** Ovals opened this visit (this tab). A fresh visit starts fresh, as in the app. */
const SEEN_KEY = "forooms.moments.seen";
const SEEN_EVENT = "forooms:moments";

function readSeen() {
  try {
    return sessionStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
}
function markSeen(key: string) {
  try {
    const all = new Set(readSeen().split("\n").filter(Boolean));
    all.add(key);
    sessionStorage.setItem(SEEN_KEY, [...all].slice(-200).join("\n"));
  } catch {
    /* no storage: nothing dims */
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}
function subscribe(onChange: () => void) {
  window.addEventListener(SEEN_EVENT, onChange);
  return () => window.removeEventListener(SEEN_EVENT, onChange);
}

/* ----------------------------------------------------------------- row ---- */

type Moment = { kind: "question"; key: string } | { kind: "person"; key: string; person: RecentPerson };

/**
 * The status row at the top of Home (the app's moments-row.tsx): today's
 * question, then people you follow who posted in the last two days. Tall
 * ovals; a person's cover fills theirs with their face at the bottom.
 * Opened ones dim and move to the end.
 */
export function MomentsRow() {
  const session = useSession();
  const me = session.user?.id;
  const following = useFollowingRecent();
  const seenRaw = useSyncExternalStore(subscribe, readSeen, () => "");
  const seen = useMemo(() => new Set(seenRaw.split("\n").filter(Boolean)), [seenRaw]);
  const reduced = useReducedMotion();
  const questionCard = cardFor({ id: `question:${new Date().toDateString()}` });

  const ordered = useMemo<Moment[]>(() => {
    const people: Moment[] = (following.data ?? [])
      .filter((p) => p.id !== me)
      .map((person) => ({ kind: "person", key: `member:${person.id}:${person.postedAt}`, person }));
    return [
      { kind: "question", key: "question:today" },
      ...people.filter((m) => !seen.has(m.key)),
      ...people.filter((m) => seen.has(m.key)),
    ];
  }, [following.data, me, seen]);

  return (
    <nav className="hm-moments" aria-label="Moments">
      {ordered.map((m, i) => {
        const isSeen = seen.has(m.key);
        const pop = reduced
          ? undefined
          : { initial: { opacity: 0, scale: 0.6 }, animate: { opacity: 1, scale: 1 }, transition: { type: "spring" as const, stiffness: 220, damping: 26, mass: 0.7, delay: Math.min(i, 8) * 0.06 } };
        if (m.kind === "question") {
          return (
            <Link key={m.key} href="/question/today" className={`hm-oval ${isSeen ? "is-seen" : ""}`} aria-label="Today's question" onClick={() => markSeen(m.key)}>
              <motion.span className="hm-oval__shape" {...pop}>
                <span className="hm-oval__fill">
                  {/* eslint-disable-next-line @next/next/no-img-element -- one of our own card images */}
                  <img src={questionCard.image} alt="" />
                  <span className="hm-oval__wash" />
                </span>
                <span className="hm-oval__q" aria-hidden="true">
                  <b>?</b>
                  <span>today&apos;s<br />question</span>
                </span>
              </motion.span>
              <span className="hm-oval__label">today&apos;s question</span>
            </Link>
          );
        }
        const { person } = m;
        return (
          <Link
            key={m.key}
            href={`/@${person.handle}`}
            className={`hm-oval ${isSeen ? "is-seen" : ""}`}
            aria-label={`${person.displayName}, new posts${isSeen ? " (seen)" : ""}`}
            onClick={() => markSeen(m.key)}
          >
            <motion.span className="hm-oval__shape" {...pop}>
              <span className="hm-oval__fill">
                {/* eslint-disable-next-line @next/next/no-img-element -- their cover, or one of our cards */}
                <img src={coverOf(person)} alt="" />
                {/* A big, soft version of their photo over the card, when they have one. */}
                {person.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- user uploads on our own CDN
                  <img src={person.avatarUrl} alt="" style={{ opacity: 0.92 }} />
                ) : null}
              </span>
              <span className="hm-oval__face">
                <Avatar author={person} size={28} />
              </span>
            </motion.span>
            <span className="hm-oval__label">{person.displayName.split(" ")[0] || person.displayName}</span>
          </Link>
        );
      })}
    </nav>
  );
}
