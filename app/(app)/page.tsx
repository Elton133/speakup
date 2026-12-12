"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useExplore, useForYou } from "../lib/queries";
import { Feed } from "./_ui/feed";
import { TopicBar } from "./_ui/topic-bar";

/**
 * Topics: one feed. "For you" is the ranked algorithm; a topic shows that
 * topic's conversations. Works signed out too, learning from this browser.
 */
function Topics() {
  const topic = useSearchParams().get("topic");
  const forYou = useForYou();
  const byTopic = useExplore(topic);
  return (
    <Feed
      key={topic ?? "for-you"}
      query={topic ? byTopic : forYou}
      overlay={<TopicBar current={topic ?? "for-you"} />}
      empty={
        <>
          <p className="fx-wordmark fx-wordmark--lg">forooms</p>
          <h2>{topic ? `Nothing on ${topic} yet.` : "Nothing here yet."}</h2>
          <p className="fx-muted">Be the first to start a conversation.</p>
          <Link className="fx-btn fx-btn--primary" href="/create">Write a post</Link>
        </>
      }
    />
  );
}

export default function TopicsPage() {
  return (
    <Suspense fallback={<div className="fx-feed fx-feed--center"><div className="fx-spinner" /></div>}>
      <Topics />
    </Suspense>
  );
}
