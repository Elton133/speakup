"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { keys, useExplore, useForYou } from "../lib/queries";
import { useNewestPostId } from "../lib/home";
import { Feed } from "./_ui/feed";
import { TopicBar } from "./_ui/topic-bar";
import { HomeToday, RefreshPill } from "./_ui/home/home-today";

/**
 * Topics: one feed. "For you" is the ranked algorithm and opens on what's on
 * today (moments, today's question, Today on forooms, live rooms); a topic
 * shows that topic's conversations. Works signed out too, learning from this
 * browser. Once a minute it checks for a newer post and offers "new posts".
 */
function Topics() {
  const topic = useSearchParams().get("topic");
  const forYou = useForYou();
  const byTopic = useExplore(topic);
  const query = topic ? byTopic : forYou;
  const client = useQueryClient();

  // The newest post when the feed was loaded is the baseline; anything newer
  // that isn't already in the feed earns the pill.
  const latest = useNewestPostId(topic, query.isSuccess);
  const [baseline, setBaseline] = useState<{ topic: string | null; id: string | null } | null>(null);
  if (latest && (baseline === null || baseline.topic !== topic)) setBaseline({ topic, id: latest });
  const hasNewer =
    Boolean(latest) &&
    baseline?.topic === topic &&
    latest !== baseline.id &&
    !query.data?.pages.some((p) => p.posts.some((x) => x.id === latest));

  function refresh() {
    setBaseline({ topic, id: latest });
    // Starting over from the first page also puts the feed back at the top.
    void client.resetQueries({ queryKey: topic ? keys.explore(topic) : keys.feed("foryou") });
  }

  return (
    <Feed
      key={topic ?? "for-you"}
      query={query}
      lead={topic ? undefined : HomeToday}
      overlay={
        <>
          <TopicBar current={topic ?? "for-you"} />
          <AnimatePresence>{hasNewer ? <RefreshPill key="refresh" onClick={refresh} /> : null}</AnimatePresence>
        </>
      }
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
