"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { useSession } from "../../../lib/forooms-api";
import { useExplore } from "../../../lib/queries";
import { MAX_INTERESTS, interestKey, useFeedSettings, useToggleInterest } from "../../../lib/profile";
import { useToast } from "../../_ui/motion";
import { useAuthPrompt } from "../../_ui/providers";
import { TOPIC_BLURBS, safeDecode, topicFromSlug, topicImage } from "../../../lib/explore";
import { PostGrid } from "../../_ui/grid";
import { Empty, ErrorBox, LoadMore, PageHead, errorMessage } from "../../_ui/discover-bits";

/**
 * One topic (the app's topic/[id].tsx): what it covers, a way to post in it,
 * following it (your interests), and its conversations. `/topic/money-finance`;
 * a name typed any which way also resolves. An unknown id still gets a page,
 * as in the app: posts can carry free-text topics.
 */
export default function TopicPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const known = topicFromSlug(id);
  const topic = known ?? safeDecode(id ?? "").replace(/-/g, " ").trim();
  const feed = useExplore(topic || null);
  const signedIn = session.status === "signedIn";
  const settings = useFeedSettings(signedIn);
  const toggle = useToggleInterest();
  const interests = settings.data?.interests ?? [];
  const followed = interests.includes(interestKey(topic));

  function follow() {
    if (!signedIn) return prompt("Sign in to follow topics.");
    if (!followed && interests.length >= MAX_INTERESTS) return toast(`You can follow up to ${MAX_INTERESTS} topics. Unfollow one to make room.`);
    toggle.mutate({ topic, on: !followed }, { onError: (e) => toast(`Couldn't update topics. ${errorMessage(e)}`) });
  }
  const posts = useMemo(() => {
    const seen = new Set<string>();
    return (feed.data?.pages.flatMap((p) => p.posts) ?? []).filter((p) => !seen.has(p.id) && seen.add(p.id));
  }, [feed.data]);

  if (!topic) {
    return (
      <div className="dx-page">
        <PageHead title="topic" />
        <Empty title="That topic doesn't exist.">
          <Link href="/explore">Browse all topics</Link>
        </Empty>
      </div>
    );
  }

  return (
    <div className="dx-page">
      <PageHead title="topic" />
      <section className="dx-hero">
        {/* eslint-disable-next-line @next/next/no-img-element -- Unsplash CDN */}
        <img src={topicImage(topic)} alt="" />
        <h1>{topic}</h1>
        <p>{known ? TOPIC_BLURBS[known] : "Conversations tagged with this topic."}</p>
        <div className="fx-row">
          <button type="button" className={`dx-pill ${followed ? "dx-pill--ghost" : ""}`} aria-pressed={followed} onClick={follow}>
            {followed ? "following" : "follow"}
          </button>
          <Link className="dx-pill dx-pill--orange" href={`/create?topic=${encodeURIComponent(topic)}`}>
            start a conversation
          </Link>
        </div>
      </section>

      <div className="dx-section">
        <h2>conversations</h2>
      </div>
      {feed.isPending ? <div className="fx-spinner" /> : null}
      {feed.isError ? <ErrorBox error={feed.error} onRetry={() => void feed.refetch()} /> : null}
      {feed.isSuccess && !posts.length ? <Empty title={`Nothing on ${topic} yet.`}>Be the first to start a conversation.</Empty> : null}
      <PostGrid posts={posts} />
      <LoadMore query={feed} />
    </div>
  );
}
