"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useSession } from "../../lib/forooms-api";
import { useExplore, useForums } from "../../lib/queries";
import { useSuggestedPeople } from "../../lib/account";
import { TOPICS } from "../../lib/topics";
import { topicImage, topicSlug } from "../../lib/explore";
import { Avatar, compact } from "../_ui/post-bits";
import { PostGrid } from "../_ui/grid";
import { FollowButton } from "../_ui/follow-button";
import { SearchIcon } from "../_ui/icons";
import { Empty, ErrorBox, LoadMore, PageHead } from "../_ui/discover-bits";

/** Other ways into Forooms beyond the feed. */
const WAYS = [
  { href: "/channels", emoji: "📣", title: "channels", detail: "updates from leaders and movements" },
  { href: "/creators", emoji: "🎨", title: "creators", detail: "music, art, film and words" },
  { href: "/make-friends", emoji: "🧡", title: "make friends", detail: "interesting people, one at a time", auth: true },
  { href: "/today", emoji: "☀️", title: "today", detail: "one prompt a day, keep your streak" },
  { href: "/outreach", emoji: "🤝", title: "outreach", detail: "show up where light is needed" },
];

/**
 * Explore (the app's explore.tsx): search, the twenty topics, forooms worth
 * joining, people to follow, and the conversations getting the most replies.
 */
export default function ExplorePage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const feed = useExplore(null);
  const forums = useForums(null);
  const people = useSuggestedPeople(signedIn);
  const posts = useMemo(() => {
    const seen = new Set<string>();
    return (feed.data?.pages.flatMap((p) => p.posts) ?? []).filter((p) => !seen.has(p.id) && seen.add(p.id));
  }, [feed.data]);
  const forumList = (forums.data ?? []).slice(0, 8);

  return (
    <div className="dx-page">
      <PageHead title="explore" back={false} />
      <Link href="/search" className="dx-searchbtn" aria-label="Search people, topics and conversations">
        <SearchIcon size={20} /> Search people, topics and conversations
      </Link>

      <div className="dx-ways">
        {WAYS.filter((w) => !w.auth || signedIn).map((w) => (
          <Link key={w.href} href={w.href} className="dx-way">
            <span aria-hidden="true">{w.emoji}</span>
            <strong>{w.title}</strong>
            <small>{w.detail}</small>
          </Link>
        ))}
      </div>

      <div className="dx-section">
        <h2>browse topics</h2>
      </div>
      <div className="dx-rail">
        {TOPICS.map((t) => (
          <Link key={t} href={`/topic/${topicSlug(t)}`} className="dx-topic" aria-label={`Topic: ${t}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Unsplash CDN, sized for a card */}
            <img src={topicImage(t)} alt="" loading="lazy" />
            <strong>{t}</strong>
          </Link>
        ))}
      </div>

      {forumList.length ? (
        <>
          <div className="dx-section">
            <h2>forooms worth joining</h2>
            <Link href="/forums">See all</Link>
          </div>
          <div className="dx-rail">
            {forumList.map((f) => (
              <Link key={f.id} href={`/forums/${f.id}`} className="dx-forum">
                <i style={{ background: f.color }} />
                <strong>{f.name}</strong>
                <span className="dx-small" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {f.description}
                </span>
                <span className="dx-small">
                  {compact(f.memberCount)} members{f.activeNow > 0 ? ` · ${compact(f.activeNow)} here now` : ""}
                </span>
              </Link>
            ))}
          </div>
        </>
      ) : null}

      {people.data?.length ? (
        <>
          <div className="dx-section">
            <h2>people to follow</h2>
            <Link href="/make-friends">Make friends</Link>
          </div>
          <div style={{ maxWidth: 560 }}>
            {people.data.slice(0, 5).map((p) => (
              <div key={p.id} className="dx-person">
                <Link href={`/@${p.handle}`} className="dx-person__who">
                  <Avatar author={p} size={46} />
                  <span>
                    <strong>{p.displayName}</strong>
                    <small>{p.followedByYourFollows ? `Followed by ${p.followedByYourFollows} you follow` : `@${p.handle}${p.bio ? ` · ${p.bio}` : ""}`}</small>
                  </span>
                </Link>
                <FollowButton userId={p.id} name={p.displayName} following={false} size="sm" />
              </div>
            ))}
          </div>
        </>
      ) : null}

      <div className="dx-section">
        <h2>hot conversations</h2>
      </div>
      {feed.isPending ? <div className="fx-spinner" /> : null}
      {feed.isError ? <ErrorBox error={feed.error} onRetry={() => void feed.refetch()} /> : null}
      {feed.isSuccess && !posts.length ? <Empty title="Nothing here yet">Conversations from across forooms will show up here.</Empty> : null}
      <PostGrid posts={posts} />
      <LoadMore query={feed} />
    </div>
  );
}
