"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { usePost } from "../../../lib/queries";
import { trackPost } from "../../../lib/events";
import { Avatar, PostVisual, ago } from "../../_ui/post-bits";
import { ActionRail } from "../../_ui/feed";
import { CommentsPanel } from "../../_ui/comments";

/** One post: the media large on the left, the conversation on the right. */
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
        <Link className="fx-btn" href="/">Back to For You</Link>
      </div>
    );
  }
  const p = post.data;
  return (
    <div className="fx-postpage">
      <div className="fx-postpage__stage">
        <div className="fx-stage">
          <PostVisual post={p} active />
        </div>
      </div>
      <div className="fx-postpage__side">
        <div className="fx-postpage__head">
          {p.author ? (
            <Link href={`/@${p.author.handle}`} className="fx-list-row" style={{ padding: 0 }}>
              <Avatar author={p.author} size={44} />
              <span><strong>{p.author.displayName}</strong><span className="fx-muted">@{p.author.handle} · {ago(p.createdAt)}</span></span>
            </Link>
          ) : (
            <span className="fx-list-row" style={{ padding: 0 }}><Avatar author={null} size={44} /><strong>Anonymous</strong></span>
          )}
          {p.media.length && p.body ? <p style={{ margin: 0, lineHeight: 1.5 }}>{p.body}</p> : null}
          {p.topic ? <Link className="fx-chip" style={{ justifySelf: "start" }} href={`/explore?topic=${encodeURIComponent(p.topic)}`}>#{p.topic}</Link> : null}
          <div className="fx-postpage__actions">
            <ActionRail post={p} onComments={() => document.querySelector<HTMLInputElement>(".fx-composer input")?.focus()} />
          </div>
        </div>
        <CommentsPanel post={p} inline />
      </div>
    </div>
  );
}
