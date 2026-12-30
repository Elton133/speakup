"use client";

import Link from "next/link";
import { notFound, useParams, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { signOut } from "../../lib/forooms-api";
import { useAuthorPosts, useNotifications, useProfile, useSaved } from "../../lib/queries";
import { Avatar, compact } from "../_ui/post-bits";
import { PostGrid } from "../_ui/grid";
import { FollowButton } from "../_ui/follow-button";

/** /@handle — someone's profile: who they are, then their posts as a grid. */
export default function ProfilePage() {
  const raw = decodeURIComponent(useParams<{ handle: string }>().handle);
  if (!raw.startsWith("@")) notFound();
  const handle = raw.slice(1);
  return (
    <Suspense fallback={<div className="fx-spinner" />}>
      <ProfileWithTab handle={handle} />
    </Suspense>
  );
}

/** ?tab=saved opens the Saved tab; a new value remounts so the link always works. */
function ProfileWithTab({ handle }: { handle: string }) {
  const tab = useSearchParams().get("tab") === "saved" ? "saved" : "posts";
  return <Profile key={tab} handle={handle} initialTab={tab} />;
}

function Profile({ handle, initialTab }: { handle: string; initialTab: "posts" | "saved" }) {
  const profile = useProfile(handle);
  const isMe = Boolean(profile.data?.viewer?.isMe);
  const [tab, setTab] = useState<"posts" | "saved">(initialTab);
  const posts = useAuthorPosts(handle);
  const saved = useSaved(isMe && tab === "saved");
  const notes = useNotifications(isMe);
  const list = useMemo(() => posts.data?.pages.flatMap((p) => p.posts) ?? [], [posts.data]);

  if (profile.isPending) return <div className="fx-spinner" />;
  if (!profile.data) {
    return (
      <div className="fx-page"><h1>This account doesn&apos;t exist.</h1><Link className="fx-btn" href="/">Back to For You</Link></div>
    );
  }
  const p = profile.data;
  const following = Boolean(p.viewer?.isFollowing);

  return (
    <div className="fx-page">
      <header className="fx-profile">
        <Avatar author={p} size={116} />
        <div>
          <h1>{p.displayName}</h1>
          <p className="fx-muted" style={{ margin: "4px 0 0" }}>@{p.handle}</p>
          <div className="fx-stats">
            <Link href={`/@${p.handle}/following`}><strong>{compact(p.counts.following)}</strong><span className="fx-muted">Following</span></Link>
            <Link href={`/@${p.handle}/followers`}><strong>{compact(p.counts.followers)}</strong><span className="fx-muted">Followers</span></Link>
            <span><strong>{compact(p.counts.posts)}</strong><span className="fx-muted">Posts</span></span>
          </div>
          {p.bio ? <p style={{ margin: "0 0 12px", lineHeight: 1.5 }}>{p.bio}</p> : null}
          {isMe ? (
            <div className="fx-row" style={{ justifyContent: "flex-start" }}>
              <Link className="fx-btn fx-btn--primary" href="/activity">
                Activity{notes.data?.unread ? <span className="fx-count-pill">{notes.data.unread}</span> : null}
              </Link>
              <Link className="fx-btn" href="/settings/profile">Edit profile</Link>
              <Link className="fx-btn" href="/settings">Settings</Link>
              <button className="fx-btn" onClick={() => signOut()}>Sign out</button>
            </div>
          ) : (
            <div className="fx-row" style={{ justifyContent: "flex-start" }}>
              <FollowButton key={String(following)} userId={p.id} name={p.displayName} following={following} />
              {/* Anyone can start a chat; if they don't follow you back it waits in their requests. */}
              <Link className="fx-btn" href={`/rooms?with=${p.id}`}>Message</Link>
            </div>
          )}
        </div>
      </header>
      <div className="fx-tabs">
        <button className={tab === "posts" ? "is-on" : ""} onClick={() => setTab("posts")}>Posts</button>
        {isMe ? <button className={tab === "saved" ? "is-on" : ""} onClick={() => setTab("saved")}>Saved</button> : null}
      </div>
      {tab === "posts" ? (
        <>
          {!posts.isPending && !list.length ? <p className="fx-muted">No posts yet.</p> : null}
          <PostGrid posts={list} />
          {posts.hasNextPage ? <div className="fx-row" style={{ marginTop: 20 }}><button className="fx-btn" onClick={() => posts.fetchNextPage()}>Load more</button></div> : null}
        </>
      ) : (
        <>
          {saved.data && !saved.data.length ? <p className="fx-muted">Nothing saved yet. Only you can see this.</p> : null}
          <PostGrid posts={saved.data ?? []} />
        </>
      )}
    </div>
  );
}
