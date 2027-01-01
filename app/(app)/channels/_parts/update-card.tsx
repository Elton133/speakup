"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { useSession } from "../../../lib/forooms-api";
import { REACTION_LABEL, REACTION_TYPES } from "../../../lib/queries";
import {
  flatComments,
  useAddUpdateComment,
  useReactToUpdate,
  useUpdateComments,
  type ChannelSummary,
  type ChannelUpdate,
} from "../../../lib/channels";
import { Avatar, ago, compact } from "../../_ui/post-bits";
import { ReactionIcon } from "../../_ui/reactions";
import { CommentIcon } from "../../_ui/icons";
import { softSpring, useToast } from "../../_ui/motion";
import { useAuthPrompt } from "../../_ui/providers";
import { ChannelAvatar, VerifiedTick, errorMessage } from "../../_ui/discover-bits";

/**
 * One broadcast update (the app's UpdateCard): who sent it, the words, the
 * first photo, reactions and comments. `showChannel` names the channel, for
 * the stream of updates from everything you follow.
 */
export function UpdateCard({ update, showChannel, index = 0 }: { update: ChannelUpdate; showChannel?: boolean; index?: number }) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const react = useReactToUpdate();
  const [open, setOpen] = useState(false);
  const source: ChannelSummary | undefined = update.channel;
  const media = update.media.find((m) => m.kind === "photo" || (m.kind === "video" && m.posterUrl));

  return (
    <motion.article
      className="dx-update"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...softSpring, delay: Math.min(index, 4) * 0.06 }}
    >
      {showChannel && source ? (
        <Link href={`/channels/${source.id}`} className="dx-update__from">
          <ChannelAvatar channel={source} size={36} />
          <span>
            <strong>
              {source.name}
              {source.verified ? <VerifiedTick size={14} /> : null}
            </strong>
            {update.author ? `${update.author.displayName} · ` : ""}
            {ago(update.createdAt)}
          </span>
        </Link>
      ) : (
        <div className="dx-update__from">
          {update.author ? <Avatar author={update.author} size={28} /> : null}
          <span>
            {update.author ? `${update.author.displayName} · ` : ""}
            {ago(update.createdAt)}
          </span>
        </div>
      )}

      {update.body ? <p className="dx-update__body">{update.body}</p> : null}
      {media ? (
        // eslint-disable-next-line @next/next/no-img-element -- channel media on our own CDN
        <img className="dx-update__media" src={(media.kind === "video" ? media.posterUrl : media.url) ?? undefined} alt={media.alt || ""} loading="lazy" />
      ) : null}

      <div className="dx-update__bar" role="group" aria-label="Reactions">
        {REACTION_TYPES.map((type) => {
          const mine = update.viewerReaction === type;
          const count = update.reactions[type] ?? 0;
          return (
            <motion.button
              key={type}
              type="button"
              whileTap={{ scale: 0.92 }}
              className={`dx-react ${mine ? "is-on" : ""}`}
              aria-pressed={mine}
              aria-label={`${REACTION_LABEL[type]}${count ? `, ${count}` : ""}`}
              title={REACTION_LABEL[type]}
              onClick={() => {
                if (session.status !== "signedIn") return prompt("Sign in to react to updates.");
                react.mutate({ update, type: mine ? null : type });
              }}
            >
              <ReactionIcon type={type} size={18} />
              {count ? compact(count) : null}
            </motion.button>
          );
        })}
        <button type="button" className={`dx-react ${open ? "is-on" : ""}`} aria-expanded={open} aria-label={`Comments, ${update.commentCount}`} onClick={() => setOpen(!open)}>
          <CommentIcon size={18} />
          {update.commentCount ? compact(update.commentCount) : null}
        </button>
      </div>

      {open ? <Comments update={update} /> : null}
    </motion.article>
  );
}

/** Comments under one update, oldest first, with a box to add one. */
function Comments({ update }: { update: ChannelUpdate }) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const comments = useUpdateComments(update.channelId, update.id, true);
  const add = useAddUpdateComment(update.channelId, update.id);
  const [draft, setDraft] = useState("");
  const rows = flatComments(comments.data);

  function send() {
    const body = draft.trim();
    if (!body || add.isPending) return;
    if (session.status !== "signedIn") return prompt("Sign in to comment.");
    setDraft("");
    add.mutate(body, {
      onError: (e) => {
        setDraft(body);
        toast(`Comment not sent. ${errorMessage(e)}`);
      },
    });
  }

  return (
    <div className="dx-comments">
      {comments.isPending ? <div className="fx-spinner" style={{ margin: "8px auto" }} /> : null}
      {comments.isError ? (
        <p className="dx-small">
          Comments didn&apos;t load.{" "}
          <button type="button" className="fx-btn fx-btn--ghost fx-btn--sm" onClick={() => void comments.refetch()}>
            Try again
          </button>
        </p>
      ) : null}
      {comments.isSuccess && !rows.length ? <p className="dx-small">No comments yet. Say something kind.</p> : null}
      {rows.map((c) => (
        <div key={c.id} className="dx-comment">
          <Avatar author={c.author} size={32} />
          <div>
            <small>
              <Link href={`/@${c.author.handle}`}>
                <strong>{c.author.displayName}</strong>
              </Link>
              {ago(c.createdAt)}
            </small>
            <p>{c.body}</p>
          </div>
        </div>
      ))}
      {comments.hasNextPage ? (
        <button type="button" className="fx-btn fx-btn--ghost fx-btn--sm" disabled={comments.isFetchingNextPage} onClick={() => void comments.fetchNextPage()}>
          {comments.isFetchingNextPage ? "Loading…" : "More comments"}
        </button>
      ) : null}
      <form
        className="dx-comment-form"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          className="dx-input"
          rows={1}
          maxLength={500}
          value={draft}
          placeholder="Add a comment"
          aria-label="Comment"
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => {
            if (session.status === "signedOut") prompt("Sign in to comment.");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button type="submit" className="dx-pill dx-pill--orange dx-pill--sm" disabled={!draft.trim() || add.isPending}>
          send
        </button>
      </form>
    </div>
  );
}
