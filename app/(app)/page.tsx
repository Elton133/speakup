"use client";

import Link from "next/link";
import { useForYou } from "../lib/queries";
import { Feed } from "./_ui/feed";

/** For You: the ranked feed. Works signed out too, learning from this browser. */
export default function ForYouPage() {
  const query = useForYou();
  return (
    <Feed
      query={query}
      empty={
        <>
          <p className="fx-wordmark fx-wordmark--lg">forooms</p>
          <h2>Nothing here yet.</h2>
          <p className="fx-muted">Be the first to start a conversation.</p>
          <Link className="fx-btn fx-btn--primary" href="/create">Write a post</Link>
        </>
      }
    />
  );
}
