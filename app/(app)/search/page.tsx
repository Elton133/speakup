"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/forooms-api";
import { keys } from "../../lib/queries";
import type { Author, Post } from "../../lib/types";
import { Avatar } from "../_ui/post-bits";
import { PostGrid } from "../_ui/grid";

type Results = { people: Author[]; topics: { topic: string; count: number }[]; posts: Post[] };

function Search() {
  const q = useSearchParams().get("q")?.trim() ?? "";
  const results = useQuery({ queryKey: keys.search(q), enabled: Boolean(q), queryFn: () => api<Results>(`/search?q=${encodeURIComponent(q)}`) });
  const r = results.data;
  return (
    <div className="fx-page">
      <h1>{q ? `Results for “${q}”` : "Search"}</h1>
      {results.isPending && q ? <div className="fx-spinner" /> : null}
      {r && !r.people.length && !r.topics.length && !r.posts.length ? <p className="fx-muted">Nothing matched. Try a topic like “identity” or a name.</p> : null}
      {r?.people.length ? (
        <>
          <h2>People</h2>
          {r.people.map((p) => (
            <Link key={p.id} href={`/@${p.handle}`} className="fx-list-row">
              <Avatar author={p} size={48} />
              <span><strong>{p.displayName}</strong><span className="fx-muted">@{p.handle}</span></span>
            </Link>
          ))}
        </>
      ) : null}
      {r?.topics.length ? (
        <>
          <h2>Topics</h2>
          <div className="fx-chips">
            {r.topics.map((t) => (
              <Link key={t.topic} className="fx-chip" href={`/explore?topic=${encodeURIComponent(t.topic)}`}>#{t.topic} · {t.count}</Link>
            ))}
          </div>
        </>
      ) : null}
      {r?.posts.length ? (
        <>
          <h2>Posts</h2>
          <PostGrid posts={r.posts} />
        </>
      ) : null}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="fx-spinner" />}>
      <Search />
    </Suspense>
  );
}
