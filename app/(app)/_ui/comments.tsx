"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Post } from "../../lib/types";
import { useSession } from "../../lib/forooms-api";
import { useCreatePost, useReplies } from "../../lib/queries";
import { Avatar, ago } from "./post-bits";
import { CloseIcon } from "./icons";
import { useAuthPrompt } from "./providers";
import "./post.css";

/**
 * Replies to a post, as a column: the list, then a composer pinned at the
 * bottom. Used as a slide-in panel in the feed and inline on a post's page.
 */
export function CommentsPanel({ post, onClose, inline = false }: { post: Post; onClose?: () => void; inline?: boolean }) {
  const replies = useReplies(post.id);
  const list = useMemo(() => replies.data?.pages.flatMap((p) => p.posts) ?? [], [replies.data]);

  return (
    <aside className={`fx-comments ${inline ? "fx-comments--inline" : ""}`} aria-label="Comments">
      <header className="fx-comments__head">
        <h2>{post.counts.replies ? `${post.counts.replies} ${post.counts.replies === 1 ? "reply" : "replies"}` : "Replies"}</h2>
        {onClose ? (
          <button className="fx-icon-btn" aria-label="Close comments" onClick={onClose}>
            <CloseIcon />
          </button>
        ) : null}
      </header>
      <div className="fx-comments__list">
        {replies.isPending ? <div className="fx-spinner" /> : null}
        {!replies.isPending && !list.length ? (
          <p className="fx-muted fx-pad">{post.commentsOff ? "Comments are off for this post." : "No replies yet. Be the first to add something thoughtful."}</p>
        ) : null}
        {list.map((r) => (
          <div key={r.id} className="fx-comment">
            {r.author ? (
              <Link href={`/@${r.author.handle}`}><Avatar author={r.author} size={36} /></Link>
            ) : (
              <Avatar author={null} size={36} />
            )}
            <div>
              <p className="fx-comment__who">
                {r.author ? r.author.displayName : "Anonymous"} <span className="fx-muted">· {ago(r.createdAt)}{r.editedAt ? " · edited" : ""}</span>
              </p>
              <p className="fx-comment__body">{r.body}</p>
            </div>
          </div>
        ))}
        {replies.hasNextPage ? (
          <button className="fx-btn fx-btn--ghost" onClick={() => replies.fetchNextPage()} disabled={replies.isFetchingNextPage}>
            More replies
          </button>
        ) : null}
      </div>
      <Composer post={post} />
    </aside>
  );
}

const QUICK_REPLIES = ["So true", "Tell me more", "Same here", "Thanks for sharing"];

function Composer({ post }: { post: Post }) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const create = useCreatePost();
  const [body, setBody] = useState("");
  const [note, setNote] = useState<string | null>(null);

  // The author turned comments off: no reply box, just the note (as in the app).
  if (post.commentsOff) {
    return (
      <div className="fx-composer">
        <p className="fx-composer__note fp-commentsoff">
          {post.viewer?.isAuthor ? "You turned comments off. Turn them back on from the post's ••• menu." : "Comments are off for this post."}
        </p>
      </div>
    );
  }

  if (session.status !== "signedIn") {
    return (
      <div className="fx-composer">
        <button className="fx-composer__fake" onClick={() => prompt("Sign in to reply.")}>Add a reply…</button>
      </div>
    );
  }

  function send(text: string) {
    if (!text.trim() || create.isPending) return;
    setNote(null);
    create.mutate(
      { parentId: post.id, body: text.trim() },
      {
        onSuccess: (r) => {
          setBody("");
          if (r.moderation.status === "held") setNote("Thanks. Your reply will appear once it's been checked.");
        },
        onError: (err) => setNote(err instanceof Error ? err.message : "Couldn't post that."),
      },
    );
  }

  return (
    <form
      className="fx-composer"
      onSubmit={(e) => {
        e.preventDefault();
        send(body);
      }}
    >
      {note ? <p className="fx-composer__note">{note}</p> : null}
      {/* One tap sends a short, kind reply, as in the app. */}
      {!body ? (
        <div className="fp-quick" role="group" aria-label="Quick replies">
          {QUICK_REPLIES.map((text) => (
            <button type="button" key={text} className="fp-quick__btn" disabled={create.isPending} onClick={() => send(text)}>
              {text}
            </button>
          ))}
        </div>
      ) : null}
      <div className="fx-composer__row">
        <input value={body} maxLength={600} onChange={(e) => setBody(e.target.value)} placeholder="Add a reply…" aria-label="Reply" />
        <button className="fx-btn fx-btn--primary" disabled={!body.trim() || create.isPending}>Post</button>
      </div>
    </form>
  );
}
