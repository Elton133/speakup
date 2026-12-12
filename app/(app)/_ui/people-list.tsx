"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { api, useSession } from "../../lib/forooms-api";
import type { Author } from "../../lib/types";
import { Avatar } from "./post-bits";
import { FollowButton } from "./follow-button";
import { softSpring } from "./motion";

type Page = { users: (Author & { viewerFollowing?: boolean })[]; nextCursor: string | null };

/** /@handle/followers and /@handle/following. */
export function PeopleList({ kind }: { kind: "followers" | "following" }) {
  const raw = decodeURIComponent(useParams<{ handle: string }>().handle);
  if (!raw.startsWith("@")) notFound();
  const handle = raw.slice(1);
  const session = useSession();
  // Follow buttons depend on who is looking, so wait for the session.
  const list = useInfiniteQuery({
    queryKey: ["profile", handle.toLowerCase(), kind, session.user?.id ?? "anon"],
    enabled: session.status !== "loading",
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page>(`/users/${encodeURIComponent(handle)}/${kind}${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`),
    getNextPageParam: (l: Page) => l.nextCursor ?? undefined,
  });
  const people = list.data?.pages.flatMap((p) => p.users) ?? [];
  return (
    <div className="fx-page fx-page--narrow">
      <Link href={`/@${handle}`} className="fx-muted">← @{handle}</Link>
      <h1 style={{ marginTop: 8 }}>{kind === "followers" ? "Followers" : "Following"}</h1>
      {list.isPending ? <div className="fx-spinner" /> : null}
      {!list.isPending && !people.length ? <p className="fx-muted">{kind === "followers" ? "No followers yet." : "Not following anyone yet."}</p> : null}
      {people.map((p, i) => (
        <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: Math.min(i, 10) * 0.03 }}>
          <Link href={`/@${p.handle}`} className="fx-list-row">
            <Avatar author={p} size={48} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong>{p.displayName}</strong>
              <span className="fx-muted">@{p.handle}</span>
            </span>
            <FollowButton userId={p.id} name={p.displayName} following={Boolean(p.viewerFollowing)} size="sm" />
          </Link>
        </motion.div>
      ))}
      {list.hasNextPage ? <div className="fx-row" style={{ marginTop: 16 }}><button className="fx-btn" onClick={() => list.fetchNextPage()}>Load more</button></div> : null}
    </div>
  );
}
