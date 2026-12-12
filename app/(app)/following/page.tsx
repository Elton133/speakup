"use client";

import Link from "next/link";
import { useSession } from "../../lib/forooms-api";
import { useFollowingFeed } from "../../lib/queries";
import { Feed } from "../_ui/feed";
import { TopicBar } from "../_ui/topic-bar";

/** People you follow, newest first. No ranking: always the plain alternative. */
export default function FollowingPage() {
  const session = useSession();
  const query = useFollowingFeed(session.status === "signedIn");
  if (session.status === "signedOut") {
    return (
      <div className="fx-feed fx-feed--center">
        <h2>See posts from people you follow.</h2>
        <Link className="fx-btn fx-btn--primary" href="/signin">Sign in</Link>
      </div>
    );
  }
  return (
    <Feed
      query={query}
      overlay={<TopicBar current="following" />}
      empty={
        <>
          <h2>Nobody to show yet.</h2>
          <p className="fx-muted">Follow people from their profiles and their posts will appear here, newest first.</p>
          <Link className="fx-btn fx-btn--primary" href="/">Find people to follow</Link>
        </>
      }
    />
  );
}
