"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import type { Post } from "../../../lib/types";
import { useExplore, usePost } from "../../../lib/queries";
import { trackPost } from "../../../lib/events";
import { Avatar, PostVisual, ago, visualMedia } from "../../_ui/post-bits";
import { ActionRail } from "../../_ui/feed";
import { CommentsPanel } from "../../_ui/comments";
import { ReactionBar } from "../../_ui/reactions";
import { PostGrid } from "../../_ui/grid";
import "../../_ui/post.css";
import { OfficialBadge } from "../../_ui/official-badge";

/**
 * One post: the media large on the left (click a photo or video for the
 * full-screen viewer), the conversation on the right with the reactions,
 * and more posts like it underneath. On a phone it's one column.
 */
export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const post = usePost(id);
  useEffect(() => {
    if (post.data) trackPost("open", post.data);
  }, [post.data]);

  if (post.isPending) return <div className="fx-feed fx-feed--center"><div className="fx-spinner" /></div>;
  if (!post.data) {
    return (
      <div className="fx-feed fx-feed--center">
        <h2>This post isn&apos;t available.</h2>
        <p className="fx-muted">It may have been deleted, or its author has limited who can see it.</p>
        <Link className="fx-btn" href="/">Back to For You</Link>
      </div>
    );
  }
  const p = post.data;
  const hasMedia = visualMedia(p).length > 0;
  return (
    <div className="fp-postwrap">
      <div className="fx-postpage">
        <div className="fx-postpage__stage">
          <div className="fx-stage">
            <PostVisual key={p.id} post={p} active open="tap" />
          </div>
        </div>
        <div className="fx-postpage__side">
          <div className="fx-postpage__head">
            {p.parentId ? (
              <Link className="fp-parent" href={`/post/${p.parentId}`}>
                ← Replying in a conversation
              </Link>
            ) : null}
            {p.author ? (
              <Link href={`/@${p.author.handle}`} className="fx-list-row" style={{ padding: 0 }}>
                <Avatar author={p.author} size={44} />
                <span><strong>{p.author.displayName}<OfficialBadge size={14} show={p.author.official} /></strong><span className="fx-muted">@{p.author.handle} · {ago(p.createdAt)}{p.editedAt ? " · edited" : ""}</span></span>
              </Link>
            ) : (
              <span className="fx-list-row" style={{ padding: 0 }}>
                <Avatar author={null} size={44} />
                <span><strong>Anonymous</strong><span className="fx-muted">{ago(p.createdAt)}{p.editedAt ? " · edited" : ""}</span></span>
              </span>
            )}
            {hasMedia && p.body ? <p className="fp-postbody">{p.body}</p> : null}
            {hasMedia && p.scripture ? <span className="fp-scripture">{p.scripture}</span> : null}
            {p.topic ? <Link className="fx-chip" style={{ justifySelf: "start" }} href={`/?topic=${encodeURIComponent(p.topic)}`}>#{p.topic}</Link> : null}
            <ReactionBar post={p} />
            <div className="fx-postpage__actions">
              <ActionRail post={p} onComments={() => document.querySelector<HTMLInputElement>(".fx-composer input")?.focus()} />
            </div>
          </div>
          <CommentsPanel post={p} inline />
        </div>
      </div>
      <MoreLikeThis post={p} />
    </div>
  );
}

/** Posts on the same topic first, then whatever else is around, as the app does. */
function MoreLikeThis({ post }: { post: Post }) {
  const byTopic = useExplore(post.topic);
  const all = useExplore(null);
  const more = useMemo(() => {
    const seen = new Set<string>([post.id]);
    const list = [...(byTopic.data?.pages ?? []), ...(post.topic ? (all.data?.pages ?? []) : [])].flatMap((page) => page.posts);
    return list.filter((x) => !x.parentId && !seen.has(x.id) && seen.add(x.id)).slice(0, 12);
  }, [byTopic.data, all.data, post.id, post.topic]);

  if (!more.length) return null;
  return (
    <section className="fp-more" aria-label="More like this">
      <h2>more like this</h2>
      <PostGrid posts={more} />
    </section>
  );
}
