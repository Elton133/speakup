"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "../../lib/forooms-api";
import { useForums } from "../../lib/queries";
import { useForumCategories, useLiveForums, useMyForums, type ForumCategory, type ForumFull } from "../../lib/forums";
import { Avatar, compact } from "../_ui/post-bits";
import { useAuthPrompt } from "../_ui/providers";
import { PlusIcon } from "../_ui/icons";
import { ForumMark } from "./_parts/bits";
import "./forums.css";

/**
 * Forooms, like the app's tab (mobile/src/app/(tabs)/forums.tsx): yours
 * first (with the ones waiting on the team), the ones with people in them
 * now, then every foroom by category, and "start a foroom".
 */
export default function ForumsPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const prompt = useAuthPrompt();
  const router = useRouter();
  const [category, setCategory] = useState<string | null>(null);
  const categories = useForumCategories();
  const forums = useForums(category);
  const mine = useMyForums();
  const live = useLiveForums();
  const [opened, setOpened] = useState<string | null>(null);
  const catById = new Map((categories.data ?? []).map((c) => [c.id, c]));
  const reviewing = mine.data?.find((f) => f.id === opened);

  function start() {
    if (signedIn) router.push("/forums/new");
    else prompt("Sign in to start a foroom.");
  }

  return (
    <div className="fr-page">
      <div className="fr-head">
        <div>
          <h1 className="fr-title">forooms</h1>
          <p className="fr-lede">Communities led by people who care, with rooms for real conversation.</p>
        </div>
        <button type="button" className="ck-pillbtn" onClick={start}>
          <PlusIcon size={16} /> start a foroom
        </button>
      </div>

      {signedIn ? (
        <>
          <div className="fr-section">
            <h2>your forooms</h2>
          </div>
          {mine.isPending ? <div className="fx-spinner" /> : null}
          {mine.data ? (
            <div className="fr-mine">
              {mine.data.map((f) => (
                <MineTile key={f.id} forum={f} onReview={() => setOpened(opened === f.id ? null : f.id)} />
              ))}
              <button type="button" className="fr-tile fr-tile--new" onClick={start}>
                <PlusIcon size={22} />
                <span>start a foroom</span>
              </button>
            </div>
          ) : null}
          {reviewing ? <ReviewNote forum={reviewing} onClose={() => setOpened(null)} /> : null}
        </>
      ) : null}

      {live.data?.length ? (
        <>
          <div className="fr-section">
            <h2>live now</h2>
          </div>
          <div className="fr-grid">
            {live.data.map((f) => (
              <ForumCard key={f.id} forum={f} category={catById.get(f.categoryId)} />
            ))}
          </div>
        </>
      ) : null}

      <div className="fr-section">
        <h2>{category ? (catById.get(category)?.name ?? "forooms") : "all forooms"}</h2>
      </div>
      <div className="fr-chips">
        <button type="button" className={`fr-chip ${!category ? "is-on" : ""}`} onClick={() => setCategory(null)}>
          all
        </button>
        {categories.data?.map((c) => (
          <button key={c.id} type="button" className={`fr-chip ${category === c.id ? "is-on" : ""}`} onClick={() => setCategory(c.id)}>
            {c.name}
          </button>
        ))}
      </div>
      {category && catById.get(category)?.description ? <p className="fr-hint" style={{ marginTop: -4, marginBottom: 14 }}>{catById.get(category)!.description}</p> : null}
      {forums.isPending ? <div className="fx-spinner" /> : null}
      {forums.data && !forums.data.length ? (
        <div className="fr-empty">
          No forooms here yet.{" "}
          <button type="button" className="fr-linkbtn" onClick={start}>
            Start the first one
          </button>
        </div>
      ) : null}
      <div className="fr-grid">
        {forums.data?.map((f) => (
          <ForumCard key={f.id} forum={f} category={category ? undefined : catById.get(f.categoryId)} />
        ))}
      </div>
    </div>
  );
}

/** One of your forooms. One waiting on the team opens for you to set up; a declined one shows the team's note. */
function MineTile({ forum: f, onReview }: { forum: ForumFull; onReview: () => void }) {
  const waiting = f.status === "pending";
  const declined = f.status === "declined";
  const body = (
    <>
      <ForumMark forum={f} size={36} />
      <strong>{f.name}</strong>
      {waiting ? (
        <small className="is-pending">waiting for approval</small>
      ) : declined ? (
        <small className="is-declined">not approved</small>
      ) : f.activeNow ? (
        <small>
          <span className="fr-livedot" /> {compact(f.activeNow)} here
        </small>
      ) : (
        <small>
          {f.viewerRole === "owner" ? "you lead this · " : f.viewerRole === "moderator" ? "moderator · " : ""}
          {f.channels.length} {f.channels.length === 1 ? "room" : "rooms"}
        </small>
      )}
    </>
  );
  if (declined) {
    return (
      <button type="button" className="fr-tile is-waiting" onClick={onReview} aria-label={`${f.name}, not approved`}>
        {body}
      </button>
    );
  }
  return (
    <Link href={`/forums/${f.id}`} className={`fr-tile ${waiting ? "is-waiting" : ""}`} aria-label={waiting ? `${f.name}, waiting for approval. Open to set it up` : undefined}>
      {body}
    </Link>
  );
}

function ReviewNote({ forum: f, onClose }: { forum: ForumFull; onClose: () => void }) {
  const declined = f.status === "declined";
  return (
    <div className="fr-review" role="status">
      <strong>{declined ? "not approved" : "waiting for approval"}</strong>
      {declined
        ? f.reviewNote || `“${f.name}” wasn't approved. You're welcome to try again with changes.`
        : `The Forooms team is taking a quick look at “${f.name}”. We'll let you know as soon as it's live, usually within a day. Until then only you can see it.`}
      <div className="fr-actions">
        <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" onClick={onClose}>
          got it
        </button>
      </div>
    </div>
  );
}

/** A foroom at a glance: its mark, who leads it, what it's about, and who's in there now. */
function ForumCard({ forum: f, category }: { forum: ForumFull; category?: ForumCategory }) {
  const leads = f.moderators.slice(0, 3);
  const owner = f.moderators.find((m) => m.role === "owner") ?? f.moderators[0];
  const role = f.viewerRole === "owner" ? "you lead this" : f.viewerRole === "moderator" ? "moderator" : f.viewerRole ? "joined" : null;
  return (
    <Link href={f.liveChannelId ? `/forums/${f.id}?room=${f.liveChannelId}` : `/forums/${f.id}`} className="fr-card">
      <div className="fr-card__top">
        <ForumMark forum={f} size={46} />
        <span className="fr-card__name">
          <strong>{f.name}</strong>
          <span>
            {category ? <span style={{ color: category.color }}>{category.name}</span> : null}
            {category && owner ? " · " : null}
            {owner ? `led by ${owner.displayName}` : null}
          </span>
        </span>
        {role ? <span className="fr-tag">{role}</span> : null}
      </div>
      {f.description ? <p>{f.description}</p> : null}
      <div className="fr-card__foot">
        {leads.length ? (
          <span style={{ display: "inline-flex" }} aria-hidden>
            {leads.map((m, i) => (
              <span key={m.id} style={{ marginLeft: i ? -6 : 0, borderRadius: "50%", boxShadow: "0 0 0 2px #121212", display: "inline-flex" }}>
                <Avatar author={m} size={22} />
              </span>
            ))}
          </span>
        ) : null}
        <span>
          {compact(f.memberCount)} member{f.memberCount === 1 ? "" : "s"} · {f.channels.length} room{f.channels.length === 1 ? "" : "s"}
        </span>
        {f.activeNow ? (
          <span className="fr-card__live">
            <span className="fr-livedot" /> {f.activeNow} here now
          </span>
        ) : null}
      </div>
    </Link>
  );
}
