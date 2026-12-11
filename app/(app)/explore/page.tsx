"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { useExplore } from "../../lib/queries";
import { PostGrid } from "../_ui/grid";

const TOPICS = ["Identity", "Culture", "Family", "Media", "Faith", "Purpose", "Mental health", "Grief", "School", "Music", "Prayer", "Relationships"];

function Explore() {
  const router = useRouter();
  const topic = useSearchParams().get("topic");
  const query = useExplore(topic);
  const posts = useMemo(() => query.data?.pages.flatMap((p) => p.posts) ?? [], [query.data]);

  return (
    <div className="fx-page">
      <h1>Explore</h1>
      <div className="fx-chips" role="tablist">
        <button className={`fx-chip ${!topic ? "is-on" : ""}`} onClick={() => router.push("/explore")}>All</button>
        {TOPICS.map((t) => (
          <button key={t} className={`fx-chip ${topic?.toLowerCase() === t.toLowerCase() ? "is-on" : ""}`} onClick={() => router.push(`/explore?topic=${encodeURIComponent(t)}`)}>
            {t}
          </button>
        ))}
      </div>
      {query.isPending ? <div className="fx-spinner" /> : null}
      {!query.isPending && !posts.length ? <p className="fx-muted">Nothing on {topic ?? "this"} yet.</p> : null}
      <PostGrid posts={posts} />
      {query.hasNextPage ? (
        <div className="fx-row" style={{ marginTop: 20 }}>
          <button className="fx-btn" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>Load more</button>
        </div>
      ) : null}
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<div className="fx-spinner" />}>
      <Explore />
    </Suspense>
  );
}
