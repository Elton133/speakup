"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import { useSession } from "../../lib/forooms-api";
import { useProfile } from "../../lib/queries";
import { useFriends, useMyFollowerIds, usePeople, type Person } from "../../lib/profile";
import { compact } from "./post-bits";
import { FollowButton } from "./follow-button";
import { OfficialBadge } from "./official-badge";
import { Face } from "./profile-bits";
import { ChevronLeftIcon } from "./icons";
import { softSpring, spring } from "./motion";

type Kind = "followers" | "following" | "friends";

/** /@handle/followers, /following and /friends: the app's connections screen. */
export function PeopleList({ kind }: { kind: Kind }) {
  const raw = decodeURIComponent(useParams<{ handle: string }>().handle);
  if (!raw.startsWith("@")) notFound();
  const handle = raw.slice(1);
  return <People key={kind} handle={handle} kind={kind} />;
}

function People({ handle, kind }: { handle: string; kind: Kind }) {
  const session = useSession();
  const profile = useProfile(handle);
  const paged = usePeople(handle, kind === "following" ? "following" : "followers", kind !== "friends");
  const friends = useFriends(handle, kind === "friends");
  const myFollowers = useMyFollowerIds();
  const [query, setQuery] = useState("");

  const isOwner = session.user?.handle.toLowerCase() === handle.toLowerCase();
  const all: Person[] = kind === "friends" ? (friends.data ?? []) : (paged.data?.pages.flatMap((p) => p.users) ?? []);
  const pending = kind === "friends" ? friends.isPending : paged.isPending;
  const needle = query.trim().toLowerCase().replace(/^@/, "");
  const people = all.filter((p) => !needle || p.displayName.toLowerCase().includes(needle) || p.handle.toLowerCase().includes(needle));
  const counts = profile.data?.counts;
  const name = profile.data?.displayName;

  const segs: { key: Kind; label: string; count?: number }[] = [
    { key: "followers", label: "followers", count: counts?.followers },
    { key: "following", label: "following", count: counts?.following },
    { key: "friends", label: "friends", count: counts?.friends },
  ];

  return (
    <div className="pf pf--narrow">
      <div className="pf-bar">
        <Link className="pf-round" href={`/@${handle}`} aria-label={`Back to @${handle}`}>
          <ChevronLeftIcon size={22} />
        </Link>
        <h1>{isOwner ? "connections" : (name ?? `@${handle}`)}</h1>
      </div>

      <nav className="pf-segs" aria-label="Connections">
        {segs.map((s) => (
          <Link key={s.key} href={`/@${handle}/${s.key}`} className={`pf-tab ${kind === s.key ? "is-on" : ""}`} aria-current={kind === s.key ? "page" : undefined}>
            {kind === s.key ? <motion.span layoutId="pf-seg" className="pf-tab__bg" transition={spring} /> : null}
            <span>
              {s.label}
              {typeof s.count === "number" ? ` ${compact(s.count)}` : ""}
            </span>
          </Link>
        ))}
      </nav>

      <input
        className="pf-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={kind === "followers" ? "search followers" : kind === "following" ? "search who they follow" : "search friends"}
        aria-label="Search this list"
      />

      {pending ? <div className="fx-spinner" /> : null}
      {!pending && !people.length ? (
        <p className="pf-empty">
          {needle
            ? `Nobody matches “${query.trim()}”.`
            : kind === "followers"
              ? "No followers yet."
              : kind === "following"
                ? "Not following anyone yet."
                : "No friends yet. Friends are people who follow each other."}
        </p>
      ) : null}

      {people.map((p, i) => {
        // On your own followers list everyone follows you; elsewhere we check your followers.
        // The server says whether each person follows you; older servers don't, so fall back.
        const followsYou = p.followsViewer ?? ((isOwner && kind !== "following") || myFollowers.has(p.id));
        const iFollow = isOwner && kind !== "followers" ? (p.viewerFollowing ?? true) : Boolean(p.viewerFollowing);
        return (
          <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: Math.min(i, 10) * 0.03 }}>
            <Link href={`/@${p.handle}`} className="pf-row">
              <Face person={p} size={50} radius={0.5} />
              <span className="pf-row__who">
                <span className="pf-row__name">
                  <span>{p.displayName}</span>
                  <OfficialBadge size={15} show={p.official} />
                </span>
                <span className="pf-row__meta">
                  @{p.handle}
                  {p.bio ? ` · ${p.bio}` : ""}
                </span>
              </span>
              <FollowButton key={`${iFollow}:${followsYou}`} look="pill" size="sm" userId={p.id} name={p.displayName} following={iFollow} followsYou={followsYou} />
            </Link>
          </motion.div>
        );
      })}

      {kind !== "friends" && paged.hasNextPage ? (
        <div className="fx-row" style={{ marginTop: 16 }}>
          <button className="pf-pill pf-pill--ghost" disabled={paged.isFetchingNextPage} onClick={() => paged.fetchNextPage()}>
            {paged.isFetchingNextPage ? "loading…" : "load more"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
