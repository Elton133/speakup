"use client";

import Link from "next/link";
import { notFound, useParams, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { signOut } from "../../lib/forooms-api";
import { useAuthorPosts, useNotifications, useProfile } from "../../lib/queries";
import { useSavedPages } from "../../lib/saved";
import { prettyLink, shareProfile } from "../../lib/profile";
import { coverOf } from "../../lib/cards";
import type { Profile } from "../../lib/types";
import { compact } from "../_ui/post-bits";
import { PostGrid } from "../_ui/grid";
import { FollowButton } from "../_ui/follow-button";
import { OfficialBadge } from "../_ui/official-badge";
import { Face, SpacesStrip } from "../_ui/profile-bits";
import { BellIcon, LeaveIcon, LinkIcon, LocationIcon, SettingsIcon, ShareOutIcon } from "../_ui/icons";
import { useToast, spring } from "../_ui/motion";
import "./profile.css";

/** /@handle — someone's profile: their card, who they are, their spaces, then their posts as a grid. */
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
  return <ProfileView key={tab} handle={handle} initialTab={tab} />;
}

type Tab = "posts" | "saved";

function ProfileView({ handle, initialTab }: { handle: string; initialTab: Tab }) {
  const profile = useProfile(handle);
  const isMe = Boolean(profile.data?.viewer?.isMe);
  const [tab, setTab] = useState<Tab>(initialTab);
  const posts = useAuthorPosts(handle);
  // The newest page here; the full list (load more) is on /saved.
  const saved = useSavedPages(isMe && tab === "saved");
  const savedPosts = saved.data?.pages.flatMap((p) => p.posts) ?? [];
  const list = useMemo(() => posts.data?.pages.flatMap((p) => p.posts) ?? [], [posts.data]);

  if (profile.isPending) return <div className="fx-spinner" />;
  if (!profile.data) {
    return (
      <div className="pf pf--narrow" style={{ textAlign: "center", paddingTop: 60 }}>
        <h1 className="pf-name" style={{ fontSize: 24 }}>this profile isn&apos;t available</h1>
        <p className="fx-muted">The account may have been deleted, or the link is wrong.</p>
        <Link className="pf-pill" href="/">back to for you</Link>
      </div>
    );
  }
  const p = profile.data;
  const tabs: Tab[] = isMe ? ["posts", "saved"] : ["posts"];

  return (
    <div className="pf">
      <Header p={p} isMe={isMe} />
      <SpacesStrip profile={p} isMe={isMe} />

      <div className="pf-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`pf-tab ${tab === t ? "is-on" : ""}`} onClick={() => setTab(t)}>
            {tab === t ? <motion.span layoutId="pf-tab" className="pf-tab__bg" transition={spring} /> : null}
            <span>{t}</span>
          </button>
        ))}
      </div>

      {tab === "posts" ? (
        <>
          {posts.isPending ? <div className="fx-spinner" /> : null}
          {!posts.isPending && !list.length ? <p className="pf-empty">{isMe ? "Nothing posted yet. Your posts show up here." : "No posts yet."}</p> : null}
          <PostGrid posts={list} />
          {posts.hasNextPage ? (
            <div className="fx-row" style={{ marginTop: 20 }}>
              <button className="pf-pill pf-pill--ghost" disabled={posts.isFetchingNextPage} onClick={() => posts.fetchNextPage()}>
                {posts.isFetchingNextPage ? "loading…" : "load more"}
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <>
          {saved.isPending ? <div className="fx-spinner" /> : null}
          {saved.data && !savedPosts.length ? <p className="pf-empty">Nothing saved yet. Only you can see this.</p> : null}
          <PostGrid posts={savedPosts} />
          {saved.hasNextPage ? (
            <Link href="/saved" className="pf-empty">
              See everything you&apos;ve saved
            </Link>
          ) : null}
        </>
      )}
    </div>
  );
}

function Header({ p, isMe }: { p: Profile; isMe: boolean }) {
  const toast = useToast();
  const notes = useNotifications(isMe);
  const following = Boolean(p.viewer?.isFollowing);
  const followsYou = Boolean(p.viewer?.followsYou);
  const blocked = Boolean(p.viewer?.isBlocked);
  const base = `/@${p.handle}`;

  async function share() {
    const result = await shareProfile(p);
    if (result === "copied") toast("Profile link copied");
    else if (result === "failed") toast("Couldn't copy the link");
  }

  return (
    <header>
      <div className="pf-cover" style={{ backgroundImage: `url(${coverOf(p)})` }}>
        <div className="pf-cover__tools">
          <button className="pf-round pf-round--glass" aria-label="Share profile" title="Share profile" onClick={share}>
            <ShareOutIcon size={19} />
          </button>
          {isMe ? (
            <Link className="pf-round pf-round--glass" href="/settings" aria-label="Settings" title="Settings">
              <SettingsIcon size={19} />
            </Link>
          ) : null}
        </div>
      </div>

      <div className="pf-head">
        <div className="pf-avatar">
          <Face person={p} size={112} radius={0.3} />
          {p.vibe ? (
            <span className="pf-vibe" role="img" aria-label={`Vibe ${p.vibe}`}>
              {p.vibe}
            </span>
          ) : null}
        </div>
        <div className="pf-who">
          <h1 className="pf-name">
            {p.displayName}
            <OfficialBadge size={22} show={p.official} />
          </h1>
          <p className="pf-handle">
            @{p.handle}
            {p.pronouns ? ` · ${p.pronouns}` : ""}
            {!isMe && followsYou && !following ? <span className="pf-tag">follows you</span> : null}
          </p>
        </div>
        <div className="pf-actions">
          {isMe ? (
            <>
              <Link className="pf-pill" href="/settings/profile">edit profile</Link>
              <Link className="pf-pill pf-pill--ghost" href="/activity">
                <BellIcon size={17} /> activity
                {notes.data?.unread ? <span className="pf-dot">{notes.data.unread > 99 ? "99+" : notes.data.unread}</span> : null}
              </Link>
            </>
          ) : blocked ? null : (
            <>
              <FollowButton key={`${following}:${followsYou}`} look="pill" userId={p.id} name={p.displayName} following={following} followsYou={followsYou} />
              {/* Anyone can start a chat; if they don't follow you back it waits in their requests. */}
              <Link className="pf-pill pf-pill--ghost" href={`/rooms?with=${p.id}`}>message</Link>
            </>
          )}
        </div>
      </div>

      <div className="pf-body">
        {p.bio ? (
          <p className="pf-bio">{p.bio}</p>
        ) : isMe ? (
          <Link className="pf-bio-prompt" href="/settings/profile">Add a short bio to personalise your profile</Link>
        ) : null}

        {p.location || p.link ? (
          <div className="pf-extras">
            {p.location ? (
              <span>
                <LocationIcon size={16} /> {p.location}
              </span>
            ) : null}
            {p.link ? (
              <a href={p.link} target="_blank" rel="noopener noreferrer nofollow ugc">
                <LinkIcon size={16} /> {prettyLink(p.link)}
              </a>
            ) : null}
          </div>
        ) : null}

        <div className="pf-stats">
          <span className="pf-stat"><strong>{compact(p.counts.posts)}</strong> {p.counts.posts === 1 ? "post" : "posts"}</span>
          <Link className="pf-stat" href={`${base}/followers`}><strong>{compact(p.counts.followers)}</strong> {p.counts.followers === 1 ? "follower" : "followers"}</Link>
          <Link className="pf-stat" href={`${base}/following`}><strong>{compact(p.counts.following)}</strong> following</Link>
          {typeof p.counts.friends === "number" ? (
            <Link className="pf-stat" href={`${base}/friends`}><strong>{compact(p.counts.friends)}</strong> {p.counts.friends === 1 ? "friend" : "friends"}</Link>
          ) : null}
        </div>

        {blocked && !isMe ? <p className="pf-blocked">You can&apos;t follow or message this account.</p> : null}

        {isMe ? (
          <div>
            <button className="pf-pill pf-pill--ghost pf-pill--small" onClick={() => signOut()}>
              <LeaveIcon size={15} /> sign out
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
