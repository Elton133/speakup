"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/forooms-api";
import { keys } from "../../lib/queries";
import { TOPICS } from "../../lib/topics";
import type { Author, Post } from "../../lib/types";
import { Avatar } from "../_ui/post-bits";
import { PostGrid } from "../_ui/grid";
import { FollowButton } from "../_ui/follow-button";
import { SearchIcon } from "../_ui/icons";
import { softSpring } from "../_ui/motion";

type Person = Author & { viewerFollowing?: boolean };
type Results = { people: Person[]; topics: { topic: string; count: number }[]; posts: Post[] };
type Tab = "all" | "people" | "topics" | "posts";

/** Search people, topics and posts. Searches as you type. */
function Search() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [tab, setTab] = useState<Tab>("all");
  const term = useDebounced(q.trim(), 300);

  // Keep the address in step so a search can be shared or revisited.
  useEffect(() => {
    router.replace(term ? `/search?q=${encodeURIComponent(term)}` : "/search", { scroll: false });
  }, [term, router]);

  const results = useQuery({
    queryKey: keys.search(term),
    enabled: term.length > 0,
    queryFn: () => api<Results>(`/search?q=${encodeURIComponent(term)}`),
  });
  const r = results.data;
  const show = (t: Tab) => tab === "all" || tab === t;

  return (
    <div className="fx-page fx-page--narrow">
      <h1>Search</h1>
      <label className="fx-searchbox">
        <SearchIcon size={20} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="People, topics, posts" aria-label="Search" />
        {q ? <button aria-label="Clear" onClick={() => setQ("")}>×</button> : null}
      </label>

      {!term ? (
        <>
          <h2>Explore topics</h2>
          <div className="fx-chips" style={{ flexWrap: "wrap" }}>
            {TOPICS.map((t) => (
              <Link key={t} className="fx-chip" href={`/?topic=${encodeURIComponent(t)}`}>{t}</Link>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="fx-tabs">
            {(["all", "people", "topics", "posts"] as const).map((t) => (
              <button key={t} className={tab === t ? "is-on" : ""} onClick={() => setTab(t)} style={{ textTransform: "capitalize" }}>{t}</button>
            ))}
          </div>
          {results.isFetching && !r ? <div className="fx-spinner" /> : null}
          {r && !r.people.length && !r.topics.length && !r.posts.length ? <p className="fx-muted">Nothing matched “{term}”. Try a name, a @handle or a topic.</p> : null}

          {show("people") && r?.people.length ? (
            <section>
              {tab === "all" ? <h2>People</h2> : null}
              {r.people.map((p, i) => (
                <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: i * 0.03 }}>
                  <Link href={`/@${p.handle}`} className="fx-list-row">
                    <Avatar author={p} size={48} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <strong>{p.displayName}</strong>
                      <span className="fx-muted">@{p.handle}{p.bio ? ` · ${p.bio}` : ""}</span>
                    </span>
                    <FollowButton userId={p.id} name={p.displayName} following={Boolean(p.viewerFollowing)} size="sm" />
                  </Link>
                </motion.div>
              ))}
            </section>
          ) : null}

          {show("topics") && r?.topics.length ? (
            <section>
              {tab === "all" ? <h2>Topics</h2> : null}
              <div className="fx-chips" style={{ flexWrap: "wrap" }}>
                {r.topics.map((t) => (
                  <Link key={t.topic} className="fx-chip" href={`/?topic=${encodeURIComponent(t.topic)}`}>#{t.topic} · {t.count}</Link>
                ))}
              </div>
            </section>
          ) : null}

          {show("posts") && r?.posts.length ? (
            <section>
              {tab === "all" ? <h2>Posts</h2> : null}
              <PostGrid posts={r.posts} />
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="fx-spinner" />}>
      <Search />
    </Suspense>
  );
}
