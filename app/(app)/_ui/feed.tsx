"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UseInfiniteQueryResult, InfiniteData } from "@tanstack/react-query";
import type { Post, PostPage } from "../../lib/types";
import { useSession } from "../../lib/forooms-api";
import { useToggle } from "../../lib/queries";
import { Dwell, trackPost } from "../../lib/events";
import { Avatar, PostVisual, compact } from "./post-bits";
import { BookmarkIcon, ChevronDownIcon, ChevronUpIcon, CommentIcon, HeartIcon, MoreIcon, ShareIcon } from "./icons";
import { useAuthPrompt } from "./providers";
import { CommentsPanel } from "./comments";
import { PostMenu } from "./post-menu";
import { ReactionChip, ReactionPicker, useReactionTrigger } from "./reactions";
import { Sparks, softSpring, spring, useHeartBurst, useToast } from "./motion";
import { OfficialBadge } from "./official-badge";

/**
 * The full-screen vertical feed: one post per screen, snapping, with the
 * actions in a column beside it. Up/down arrow keys and the buttons on the
 * right move between posts; the next page loads before you reach the end,
 * and the feed ends honestly with "you're all caught up".
 */
export function Feed({
  query,
  empty,
  overlay,
  lead: Lead,
}: {
  query: UseInfiniteQueryResult<InfiniteData<PostPage>>;
  empty: React.ReactNode;
  /** Floats over the top of the feed (the topic row). */
  overlay?: React.ReactNode;
  /** A first screen before the posts (Home's "today"); gets a way to move on to the first post. */
  lead?: React.ComponentType<{ onNext: () => void }>;
}) {
  const posts = useMemo(() => {
    const seen = new Set<string>();
    return (query.data?.pages.flatMap((p) => p.posts) ?? []).filter((p) => !seen.has(p.id) && seen.add(p.id));
  }, [query.data]);
  const scroller = useRef<HTMLDivElement>(null);
  // -1 while the lead screen is showing.
  const [active, setActive] = useState(Lead ? -1 : 0);
  const [comments, setComments] = useState<Post | null>(null);
  const dwell = useRef(new Dwell());

  // Which slide is on screen: the one at least 60% visible.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
        }
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll("[data-index]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [posts.length]);

  // Time on screen, for the feed to learn from; paused while the tab is hidden.
  useEffect(() => {
    const d = dwell.current;
    d.show(posts[active]?.id ?? null);
    const onVis = () => d.show(document.visibilityState === "visible" ? (posts[active]?.id ?? null) : null);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [active, posts]);
  useEffect(() => () => dwell.current.show(null), []);

  // Load more before the end.
  useEffect(() => {
    if (active >= posts.length - 3 && query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  }, [active, posts.length, query]);

  const go = useCallback((delta: number) => {
    const root = scroller.current;
    if (!root) return;
    root.scrollBy({ top: delta * root.clientHeight, behavior: "smooth" });
  }, []);

  const next = useCallback(() => go(1), [go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        go(1);
      }
      if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        go(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  if (query.isPending) return <div className="fx-feedwrap">{overlay}<div className="fx-feed fx-feed--center"><div className="fx-spinner" /></div></div>;
  if (query.isError) {
    return (
      <div className="fx-feed fx-feed--center">
        <p>Couldn&apos;t load posts. {query.error instanceof Error ? query.error.message : ""}</p>
        <button className="fx-btn" onClick={() => query.refetch()}>Try again</button>
      </div>
    );
  }
  if (!posts.length) return <div className="fx-feedwrap">{overlay}<div className="fx-feed fx-feed--center">{empty}</div></div>;

  return (
    <div className={`fx-feedwrap ${comments ? "has-panel" : ""}`}>
      {overlay}
      <div className="fx-feed" ref={scroller}>
        {Lead ? (
          <section className="fx-slide hm-slide" data-index={-1} aria-label="Today">
            <Lead onNext={next} />
          </section>
        ) : null}
        {posts.map((post, i) => (
          <section className="fx-slide" key={post.id} data-index={i} aria-label={`Post ${i + 1}`}>
            <Slide post={post} active={i === active} onComments={() => setComments(post)} />
          </section>
        ))}
        <section className="fx-slide fx-slide--end" data-index={posts.length}>
          {query.isFetchingNextPage ? (
            <div className="fx-spinner" />
          ) : (
            <div className="fx-caughtup">
              <p className="fx-wordmark fx-wordmark--lg">forooms</p>
              <h2>You&apos;re all caught up.</h2>
              <p className="fx-muted">That&apos;s everything worth showing you right now. Come back later, or look around.</p>
              <div className="fx-row">
                <Link className="fx-btn fx-btn--primary" href="/">Browse topics</Link>
                <Link className="fx-btn" href="/forums">Visit forums</Link>
              </div>
            </div>
          )}
        </section>
      </div>
      <div className="fx-stepper">
        <button className="fx-icon-btn fx-icon-btn--round" aria-label="Previous post" disabled={active <= (Lead ? -1 : 0)} onClick={() => go(-1)}>
          <ChevronUpIcon />
        </button>
        <button className="fx-icon-btn fx-icon-btn--round" aria-label="Next post" disabled={active >= posts.length} onClick={() => go(1)}>
          <ChevronDownIcon />
        </button>
      </div>
      <AnimatePresence>
        {comments ? (
          <motion.div
            key="comments"
            className="fx-panelwrap"
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 60, opacity: 0 }}
            transition={spring}
          >
            <CommentsPanel post={comments} onClose={() => setComments(null)} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function Slide({ post, active, onComments }: { post: Post; active: boolean; onComments: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const router = useRouter();
  const session = useSession();
  const prompt = useAuthPrompt();
  const like = useToggle("like");
  const { layer, trigger } = useHeartBurst();
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // One click opens the post; a double-click likes it instead (and never
  // unlikes — the double-tap convention). The short wait tells them apart.
  function onMediaClick(e: React.MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, a")) return;
    if (clickTimer.current) return;
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null;
      trackPost("open", post);
      router.push(`/post/${post.id}`);
    }, 260);
  }
  function onMediaDoubleClick(e: React.MouseEvent<HTMLDivElement>) {
    if (clickTimer.current) clearTimeout(clickTimer.current);
    clickTimer.current = null;
    const box = e.currentTarget.getBoundingClientRect();
    trigger(e.clientX - box.left, e.clientY - box.top);
    if (session.status !== "signedIn") return prompt("Sign in to like posts.");
    if (!post.viewer?.liked) like.mutate({ post, on: true });
  }

  return (
    <motion.div
      className="fx-stagewrap"
      animate={{ scale: active ? 1 : 0.94, opacity: active ? 1 : 0.5 }}
      transition={softSpring}
    >
      <div className="fx-stage">
        <div className="fx-stage__media" role="link" tabIndex={0} aria-label="Open post" onClick={onMediaClick} onDoubleClick={onMediaDoubleClick} onKeyDown={(e) => e.key === "Enter" && router.push(`/post/${post.id}`)}>
          <PostVisual post={post} active={active} open="button" />
          {layer}
        </div>
        <motion.div
          className="fx-caption"
          initial={false}
          animate={active ? { y: 0, opacity: 1 } : { y: 14, opacity: 0 }}
          transition={{ ...softSpring, delay: active ? 0.08 : 0 }}
        >
          {post.author ? (
            <Link href={`/@${post.author.handle}`} className="fx-caption__who" onClick={() => trackPost("profile_tap", post)}>
              {post.author.displayName}
              <OfficialBadge size={14} show={post.author.official} /> <span>@{post.author.handle}</span>
            </Link>
          ) : (
            <span className="fx-caption__who">Anonymous</span>
          )}
          {post.media.length && post.body ? (
            <motion.p layout className={expanded ? "" : "fx-clamp-2"} onClick={() => setExpanded(!expanded)}>
              {post.body}
            </motion.p>
          ) : null}
          <div className="fx-caption__meta">
            {post.topic ? <Link href={`/?topic=${encodeURIComponent(post.topic)}`} className="fx-chip">#{post.topic}</Link> : null}
            {post.reason ? <span className="fx-reason">{post.reason}</span> : null}
            {post.editedAt ? <span className="fx-reason">edited</span> : null}
          </div>
        </motion.div>
      </div>
      <ActionRail post={post} onComments={onComments} active={active} />
    </motion.div>
  );
}

/** A count that rolls up or down when it changes. */
function Count({ value }: { value: number | string }) {
  return (
    <span className="fx-count">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={String(value)} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={spring}>
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function ActionRail({ post, onComments, active = true }: { post: Post; onComments: () => void; active?: boolean }) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const like = useToggle("like");
  const save = useToggle("save");
  const [menu, setMenu] = useState(false);
  const [sparkKey, setSparkKey] = useState(0);
  const reactions = useReactionTrigger();
  const toast = useToast();
  const signedIn = session.status === "signedIn";
  const liked = Boolean(post.viewer?.liked);
  const saved = Boolean(post.viewer?.saved);

  async function share() {
    const url = `${location.origin}/post/${post.id}?via=share`;
    trackPost("share", post);
    if (navigator.share) {
      await navigator.share({ url, text: post.body.slice(0, 100) }).catch(() => undefined);
    } else {
      await navigator.clipboard.writeText(url);
      toast("Link copied");
    }
  }

  return (
    <motion.div
      className="fx-rail"
      initial={false}
      animate={active ? "on" : "off"}
      variants={{ on: { transition: { staggerChildren: 0.04, delayChildren: 0.05 } }, off: {} }}
    >
      {post.author ? (
        <motion.span variants={railItem} className="fx-rail__avatar">
          <Link href={`/@${post.author.handle}`} aria-label={`${post.author.displayName}'s profile`}>
            <Avatar author={post.author} size={48} />
          </Link>
        </motion.span>
      ) : (
        <motion.span variants={railItem} className="fx-rail__avatar"><Avatar author={null} size={48} /></motion.span>
      )}
      {/* The heart, with the reactions beside it: hover or long-press the
          heart, or use the small chip under it. */}
      <motion.div variants={railItem} className="fp-heartwrap">
        <button
          className={`fx-rail__btn ${liked ? "is-liked" : ""}`}
          aria-pressed={liked}
          aria-label={liked ? "Unlike" : "Like"}
          {...reactions.bind}
          onClick={() => {
            if (reactions.swallowClick()) return;
            if (!signedIn) return prompt("Sign in to like posts.");
            if (!liked) setSparkKey((k) => k + 1);
            like.mutate({ post, on: !liked });
          }}
        >
          <motion.span className="fx-rail__circle" whileTap={{ scale: 0.85 }}>
            <motion.span key={liked ? "on" : "off"} initial={{ scale: liked ? 0.4 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 14 }} style={{ display: "grid" }}>
              <HeartIcon filled={liked} />
            </motion.span>
            {sparkKey ? <Sparks key={sparkKey} on /> : null}
          </motion.span>
          <Count value={compact(post.counts.likes)} />
        </button>
        <ReactionChip post={post} onClick={() => reactions.setOpen(!reactions.open)} />
        <AnimatePresence>{reactions.open ? <ReactionPicker key="react" post={post} onClose={() => reactions.setOpen(false)} /> : null}</AnimatePresence>
      </motion.div>
      <motion.button variants={railItem} className="fx-rail__btn" aria-label="Comments" onClick={onComments}>
        <motion.span className="fx-rail__circle" whileTap={{ scale: 0.85 }}><CommentIcon /></motion.span>
        <Count value={compact(post.counts.replies)} />
      </motion.button>
      <motion.button
        variants={railItem}
        className={`fx-rail__btn ${saved ? "is-saved" : ""}`}
        aria-pressed={saved}
        aria-label={saved ? "Remove from saved" : "Save"}
        onClick={() => {
          if (!signedIn) return prompt("Sign in to save posts.");
          save.mutate({ post, on: !saved });
          toast(saved ? "Removed from saved" : "Saved. Only you can see your saves.");
        }}
      >
        <motion.span className="fx-rail__circle" whileTap={{ scale: 0.85 }}>
          <motion.span key={saved ? "on" : "off"} initial={{ y: saved ? -6 : 0 }} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 500, damping: 15 }} style={{ display: "grid" }}>
            <BookmarkIcon filled={saved} />
          </motion.span>
        </motion.span>
        <span>Save</span>
      </motion.button>
      <motion.button variants={railItem} className="fx-rail__btn" aria-label="Share" onClick={share}>
        <motion.span className="fx-rail__circle" whileTap={{ scale: 0.85, rotate: -12 }}><ShareIcon /></motion.span>
        <span>Share</span>
      </motion.button>
      <motion.div variants={railItem} className="fx-rail__more">
        <button className="fx-rail__btn" aria-label="More options" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <motion.span className="fx-rail__circle" whileTap={{ scale: 0.85 }}><MoreIcon /></motion.span>
        </button>
        <AnimatePresence>{menu ? <PostMenu key="menu" post={post} onClose={() => setMenu(false)} /> : null}</AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

const railItem = {
  off: { opacity: 0.6, x: 6 },
  on: { opacity: 1, x: 0, transition: softSpring },
};
