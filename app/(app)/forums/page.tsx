"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/forooms-api";
import { useForums } from "../../lib/queries";
import type { Forum } from "../../lib/types";

type Category = { id: string; name: string; description: string; color: string };

/** Forums: communities people run, each with chat channels. */
export default function ForumsPage() {
  const [category, setCategory] = useState<string | null>(null);
  const categories = useQuery({ queryKey: ["forum-categories"], queryFn: () => api<{ categories: Category[] }>("/forums/categories"), select: (d) => d.categories });
  const forums = useForums(category);
  return (
    <div className="fx-page">
      <h1>Forums</h1>
      <p className="fx-muted" style={{ marginTop: -8 }}>Communities led by people who care, with rooms for real conversation.</p>
      <div className="fx-chips" style={{ marginTop: 16 }}>
        <button className={`fx-chip ${!category ? "is-on" : ""}`} onClick={() => setCategory(null)}>All</button>
        {categories.data?.map((c) => (
          <button key={c.id} className={`fx-chip ${category === c.id ? "is-on" : ""}`} onClick={() => setCategory(c.id)}>{c.name}</button>
        ))}
      </div>
      {forums.isPending ? <div className="fx-spinner" /> : null}
      {forums.data && !forums.data.length ? <p className="fx-muted">No forums here yet. Forums can be started from the app.</p> : null}
      <div className="fx-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
        {forums.data?.map((f: Forum) => (
          <Link key={f.id} href={`/forums/${f.id}`} className="fx-forum-card" style={{ ["--c" as string]: f.color }}>
            <h3>{f.name}</h3>
            {f.description ? <p>{f.description}</p> : null}
            <span className="fx-muted" style={{ fontSize: 13 }}>
              {f.memberCount} member{f.memberCount === 1 ? "" : "s"} · {f.channels.length} room{f.channels.length === 1 ? "" : "s"}
              {f.activeNow ? <span className="fx-live"> · {f.activeNow} here now</span> : null}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
