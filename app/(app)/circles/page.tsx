"use client";

import "./circles.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { useSession } from "../../lib/forooms-api";
import { cardFor } from "../../lib/cards";
import { useCircles, useRespondToCircle, type Circle } from "../../lib/circles";
import { Avatar, ago } from "../_ui/post-bits";
import { useToast, softSpring } from "../_ui/motion";
import { AuthButton } from "../_ui/auth-button";
import { CircleIcon, PlusIcon } from "../_ui/icons";
import { Faces, KindChip, StartCircleModal } from "./circle-bits";

/**
 * Circles, like the app's (mobile/src/app/circles.tsx): your invitations,
 * then each circle as a tile wearing one of the Forooms cards, with who's in
 * it and the latest message.
 */
export default function CirclesPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const list = useCircles(signedIn);
  const [creating, setCreating] = useState(false);
  const mine = list.data?.circles ?? [];
  const invites = list.data?.invites ?? [];

  if (session.status === "signedOut") {
    return (
      <div className="cr-page">
        <div className="cr-hero">
          <h1>circles</h1>
          <p>your people, up close. small groups, up to 25.</p>
        </div>
        <AuthButton className="ck-pillbtn">sign in</AuthButton>
      </div>
    );
  }

  return (
    <div className="cr-page">
      <div className="cr-hero">
        <div className="cr-hero__row">
          <h1>circles</h1>
          <button type="button" className="cr-plus" aria-label="Start a circle" onClick={() => setCreating(true)}>
            <PlusIcon size={22} strokeWidth={2.2} />
          </button>
        </div>
        <p>your people, up close. small groups, up to 25.</p>
      </div>

      {invites.length ? (
        <>
          <h2 className="cr-section">invitations</h2>
          <div className="cr-invites">
            {invites.map((c) => (
              <InviteCard key={c.id} circle={c} />
            ))}
          </div>
        </>
      ) : null}

      {list.isPending && signedIn ? (
        <div className="fx-spinner" />
      ) : list.isError ? (
        <p className="cr-hint">Couldn&apos;t load your circles. <button type="button" className="cr-textbtn" onClick={() => void list.refetch()}>Try again</button></p>
      ) : !mine.length ? (
        <div className="cr-empty">
          <span className="cr-empty__icon"><CircleIcon size={64} strokeWidth={1.6} /></span>
          <h2>no circles yet</h2>
          <p>start one for your family, your squad, your study group, anyone you talk to every day.</p>
          <button type="button" className="ck-pillbtn ck-pillbtn--orange cr-big" onClick={() => setCreating(true)}>start a circle</button>
        </div>
      ) : (
        <>
          <h2 className="cr-section">your circles</h2>
          <div className="cr-grid">
            {mine.map((c, i) => (
              <Tile key={c.id} circle={c} index={i} meId={session.user?.id} />
            ))}
            <button type="button" className="cr-start" onClick={() => setCreating(true)}>
              <span className="cr-start__icon"><CircleIcon size={32} strokeWidth={1.8} /></span>
              <span>start a<br />circle</span>
            </button>
          </div>
        </>
      )}
      <StartCircleModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function Tile({ circle, index, meId }: { circle: Circle; index: number; meId?: string }) {
  const reduced = useReducedMotion();
  const card = cardFor({ id: circle.id });
  const last = circle.last;
  const who = last ? (last.authorId === meId ? "you" : last.authorName.split(" ")[0]) : null;
  return (
    <motion.div initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: Math.min(index, 8) * 0.05 }}>
      <Link
        href={`/circles/${circle.id}`}
        className="cr-tile"
        style={{ backgroundImage: `url(${card.image})`, backgroundColor: card.bg }}
        aria-label={`${circle.name}, ${circle.memberCount} members${circle.unread ? ", new messages" : ""}`}
      >
        <span className="cr-tile__top">
          <KindChip visibility={circle.visibility} label />
          {circle.unread ? <span className="cr-new">new</span> : null}
        </span>
        <span className="cr-tile__bottom">
          <strong className="cr-tile__name">{circle.name}</strong>
          <span className={`cr-tile__last ${circle.unread ? "is-unread" : ""}`}>{last ? `${who}: ${last.preview}` : "say the first hello 👋"}</span>
          <span className="cr-tile__foot">
            <Faces people={circle.faces ?? []} total={circle.memberCount} />
            {last ? <small>{ago(last.at)}</small> : null}
          </span>
        </span>
      </Link>
    </motion.div>
  );
}

function InviteCard({ circle }: { circle: Circle }) {
  const toast = useToast();
  const router = useRouter();
  const respond = useRespondToCircle();
  const card = cardFor({ id: circle.id });
  const by = circle.invitedBy;
  return (
    <div className="cr-invite" style={{ backgroundImage: `url(${card.image})`, backgroundColor: card.bg }}>
      <span className="cr-invite__by">
        {by ? <Avatar author={by} size={26} /> : null}
        <span>{by ? `${by.displayName.split(" ")[0]} invited you to` : "you're invited to"}</span>
        <KindChip visibility={circle.visibility} />
      </span>
      <strong className="cr-invite__name">{circle.name}</strong>
      <span className="cr-invite__foot">
        <Faces people={circle.faces ?? []} total={circle.memberCount} size={24} />
        <span style={{ flex: 1 }} />
        <button
          type="button"
          className="cr-notnow"
          disabled={respond.isPending}
          onClick={() =>
            respond.mutate({ id: circle.id, action: "decline" }, { onSuccess: () => toast("Invitation declined"), onError: (e) => toast(e instanceof Error ? e.message : "That didn't work.") })
          }
        >
          not now
        </button>
        <button
          type="button"
          className="ck-pillbtn"
          disabled={respond.isPending}
          onClick={() =>
            respond.mutate(
              { id: circle.id, action: "accept" },
              {
                onSuccess: () => {
                  toast("You're in 🎉");
                  router.push(`/circles/${circle.id}`);
                },
                onError: (e) => toast(e instanceof Error ? e.message : "That didn't work."),
              },
            )
          }
        >
          join
        </button>
      </span>
    </div>
  );
}
