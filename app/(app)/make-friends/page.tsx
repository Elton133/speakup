"use client";

import { useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import { useSuggestedPeople, type SuggestedPerson } from "../../lib/account";
import { compact } from "../_ui/post-bits";
import { EyeOffIcon, UserAddIcon } from "../_ui/icons";
import { useToast } from "../_ui/motion";
import { AuthButton } from "../_ui/auth-button";
import { Empty, ErrorBox, PageHead } from "../_ui/discover-bits";

const DECIDE_AT = 110;
const FLY = 520;

/**
 * Make friends (the app's make-friends.tsx and make-friends-deck.tsx):
 * suggested people one card at a time. Drag right or tap follow to follow;
 * drag left or tap "not now" to pass. Arrow keys work too.
 */
export default function MakeFriendsPage() {
  const session = useSession();
  return (
    <div className="dx-page dx-page--narrow">
      <PageHead title="make friends" />
      <p className="dx-lede" style={{ fontSize: 17, color: "var(--text)" }}>add interesting people to bring your feed to life 🧡🎉</p>
      {session.status === "loading" ? <div className="fx-spinner" /> : null}
      {session.status === "signedOut" ? (
        <div style={{ marginTop: 24 }}>
          <Empty title="Sign in to make friends">
            <AuthButton className="dx-pill dx-pill--orange">sign in</AuthButton>
          </Empty>
        </div>
      ) : null}
      {session.status === "signedIn" ? <Deck /> : null}
    </div>
  );
}

function Deck() {
  const suggested = useSuggestedPeople(true, 20);
  const client = useQueryClient();
  const toast = useToast();
  const follow = useMutation({
    mutationFn: (p: SuggestedPerson) => api(`/users/${p.id}/follow`, { method: "POST" }),
    onSuccess: (_d, p) => toast(`You're following ${p.displayName}`),
    onError: (_e, p) => toast(`Couldn't follow ${p.displayName}. Try again.`),
    onSettled: () => client.invalidateQueries({ queryKey: ["profile"] }),
  });
  const [index, setIndex] = useState(0);
  const people = suggested.data ?? [];
  const left = people.slice(index);

  if (suggested.isPending) return <div className="fx-spinner" />;
  if (suggested.isError) return <div style={{ marginTop: 24 }}><ErrorBox error={suggested.error} onRetry={() => void suggested.refetch()} /></div>;
  if (!left.length) {
    return (
      <div style={{ marginTop: 24 }}>
        <Empty title={people.length ? "That's everyone for now" : "You're early"}>
          {people.length ? "Check back soon for more people to meet." : "As more people join, you'll find them here."}
        </Empty>
        {people.length ? (
          <button
            type="button"
            className="dx-pill dx-pill--orange"
            style={{ margin: "16px auto 0", display: "flex" }}
            disabled={suggested.isFetching}
            onClick={() => void suggested.refetch().then(() => setIndex(0))}
          >
            {suggested.isFetching ? "looking…" : "show me more"}
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <div className="dx-deck">
      {left[1] ? (
        <div className="dx-card dx-card--behind" aria-hidden="true">
          <Face person={left[1]} />
        </div>
      ) : null}
      <AnimatePresence initial={false}>
        <SwipeCard
          key={left[0].id}
          person={left[0]}
          onDecide={(yes) => {
            if (yes) follow.mutate(left[0]);
            // "Not now" is remembered on the server for 30 days.
            else void api(`/users/${left[0].id}/pass`, { method: "POST" }).catch(() => undefined);
            setIndex((i) => i + 1);
          }}
        />
      </AnimatePresence>
    </div>
  );
}

function SwipeCard({ person, onDecide }: { person: SuggestedPerson; onDecide: (follow: boolean) => void }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, (v) => v / 18);
  const followStamp = useTransform(x, [20, DECIDE_AT], [0, 1]);
  const nahStamp = useTransform(x, [-DECIDE_AT, -20], [1, 0]);
  const [busy, setBusy] = useState(false);

  function fling(yes: boolean) {
    if (busy) return;
    setBusy(true);
    void animate(x, yes ? FLY : -FLY, { duration: 0.26 }).then(() => onDecide(yes));
  }

  return (
    <motion.div
      className="dx-card"
      style={{ x, rotate }}
      drag="x"
      dragSnapToOrigin
      dragElastic={0.9}
      onDragEnd={(_e, info: PanInfo) => {
        if (Math.abs(info.offset.x) > DECIDE_AT || Math.abs(info.velocity.x) > 900) fling(info.offset.x > 0);
      }}
      tabIndex={0}
      aria-label={`${person.displayName}. Right arrow to follow, left arrow for not now.`}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") fling(true);
        if (e.key === "ArrowLeft") fling(false);
      }}
      initial={{ scale: 0.95, opacity: 0.6 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <Face person={person} />
      <motion.span className="dx-stamp dx-stamp--follow" style={{ opacity: followStamp }} aria-hidden="true">
        follow
      </motion.span>
      <motion.span className="dx-stamp dx-stamp--nah" style={{ opacity: nahStamp }} aria-hidden="true">
        nah
      </motion.span>
      <div className="dx-card__actions">
        <button type="button" className="dx-card__action" aria-label={`Not now, ${person.displayName}`} onClick={() => fling(false)}>
          <span><EyeOffIcon size={26} /></span>
          not now
        </button>
        <button type="button" className="dx-card__action dx-card__action--follow" aria-label={`Follow ${person.displayName}`} onClick={() => fling(true)}>
          <span><UserAddIcon size={26} /></span>
          follow
        </button>
      </div>
    </motion.div>
  );
}

/** Photo (a rounded square), name, @handle, and their followers and friends. */
function Face({ person }: { person: SuggestedPerson }) {
  return (
    <div className="dx-face">
      <span className="dx-face__photo" style={{ background: person.avatarColor }}>
        {person.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- avatars on our own CDN
          <img src={person.avatarUrl} alt="" draggable={false} />
        ) : (
          person.displayName.trim().charAt(0).toUpperCase()
        )}
      </span>
      <div style={{ minWidth: 0 }}>
        <h2>{person.displayName}</h2>
        <span className="dx-muted" style={{ fontSize: 14 }}>@{person.handle}</span>
        {person.reason ? <span style={{ color: "#EC5800", fontSize: 13, fontWeight: 600 }}>{person.reason}</span> : null}
        <div className="dx-face__counts">
          <div>
            <strong>{compact(person.followers ?? 0)}</strong>
            <small>followers</small>
          </div>
          <div>
            <strong>{compact(person.friends ?? 0)}</strong>
            <small>friends</small>
          </div>
        </div>
      </div>
    </div>
  );
}
