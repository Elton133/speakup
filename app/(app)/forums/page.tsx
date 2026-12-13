"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/forooms-api";
import { useForums } from "../../lib/queries";
import type { Forum } from "../../lib/types";
import { Avatar, compact } from "../_ui/post-bits";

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
      <div className="fx-forums">
        {forums.data?.map((f: Forum) => (
          <ForumCard key={f.id} forum={f} />
        ))}
      </div>
    </div>
  );
}

/**
 * A forum at a glance: its colour as a badge with its initial, who leads it,
 * what it's about, and whether anyone is in there right now.
 */
function ForumCard({ forum: f }: { forum: Forum }) {
  const leads = f.moderators.slice(0, 3);
  const owner = f.moderators.find((m) => m.role === "owner") ?? f.moderators[0];
  return (
    <Link href={`/forums/${f.id}`} className="fx-forumcard" style={{ ["--c" as string]: f.color }}>
      <div className="fx-forumcard__head">
        <span className="fx-forumcard__badge" aria-hidden>{f.name.trim().charAt(0).toLowerCase()}</span>
        <div className="fx-forumcard__title">
          <h3>{f.name}</h3>
          {owner ? <span>led by {owner.displayName}</span> : null}
        </div>
        {f.viewerRole ? <span className="fx-forumcard__joined">Joined</span> : null}
      </div>
      {f.description ? <p className="fx-forumcard__about">{f.description}</p> : null}
      <div className="fx-forumcard__foot">
        {leads.length ? (
          <span className="fx-forumcard__faces" aria-hidden>
            {leads.map((m) => (
              <Avatar key={m.id} author={m} size={22} />
            ))}
          </span>
        ) : null}
        <span>
          {compact(f.memberCount)} member{f.memberCount === 1 ? "" : "s"} · {f.channels.length} room{f.channels.length === 1 ? "" : "s"}
        </span>
        {f.activeNow ? <span className="fx-forumcard__live">{f.activeNow} here now</span> : null}
      </div>
    </Link>
  );
}
