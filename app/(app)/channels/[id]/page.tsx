"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import { ApiError, useSession } from "../../../lib/forooms-api";
import {
  CHANNEL_KIND_LABEL,
  canPost,
  flatUpdates,
  useChannel,
  useChannelUpdates,
  usePostUpdate,
  useToggleChannelFollow,
  type BroadcastChannel,
} from "../../../lib/channels";
import { Avatar, compact } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { useAuthPrompt } from "../../_ui/providers";
import { ChannelAvatar, Empty, ErrorBox, LoadMore, PageHead, VerifiedTick, errorMessage } from "../../_ui/discover-bits";
import { UpdateCard } from "../_parts/update-card";

/**
 * A broadcast channel (the app's channel/[id].tsx): cover, who runs it,
 * follow, and its updates newest first. The team can post text updates here;
 * photos and channel images are set from the app.
 */
export default function ChannelPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const channel = useChannel(id);
  const updates = useChannelUpdates(id);
  const c = channel.data;

  if (channel.isPending) {
    return (
      <div className="dx-page dx-page--narrow">
        <PageHead title="channel" />
        <div className="fx-spinner" />
      </div>
    );
  }
  if (!c) {
    const missing = channel.error instanceof ApiError && (channel.error.status === 404 || channel.error.status === 400);
    return (
      <div className="dx-page dx-page--narrow">
        <PageHead title="channel" />
        {missing ? (
          <Empty title="That channel isn't available.">
            <Link href="/channels">See other channels</Link>
          </Empty>
        ) : (
          <ErrorBox error={channel.error} onRetry={() => void channel.refetch()} title="That channel didn't load." />
        )}
      </div>
    );
  }

  const mayPost = canPost(c, session.user?.id);
  const list = flatUpdates(updates.data);

  return (
    <div className="dx-page dx-page--narrow">
      <PageHead title={c.name} />
      <Header channel={c} mayPost={mayPost} />
      {mayPost ? <Composer channel={c} /> : null}

      <div className="dx-section">
        <h2>updates</h2>
      </div>
      {updates.isPending ? <div className="fx-spinner" /> : null}
      {updates.isError ? <ErrorBox error={updates.error} onRetry={() => void updates.refetch()} /> : null}
      {updates.isSuccess && !list.length ? (
        <Empty title={mayPost ? "Send your first update" : "Nothing here yet"}>
          {mayPost ? "Followers see every update you send." : "Follow to see updates as soon as they land."}
        </Empty>
      ) : null}
      {list.map((u, i) => (
        <UpdateCard key={u.id} update={u} index={i} />
      ))}
      <LoadMore query={updates} />
    </div>
  );
}

function Header({ channel: c, mayPost }: { channel: BroadcastChannel; mayPost: boolean }) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const follow = useToggleChannelFollow();
  const team = [c.owner, ...c.admins];

  return (
    <>
      <div className="dx-cover" style={{ background: c.color }}>
        {c.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- channel cover on our own CDN
          <img src={c.coverUrl} alt="" />
        ) : (
          <span className="dx-cover__glow" />
        )}
      </div>
      <div className="dx-identity">
        <ChannelAvatar channel={c} size={84} />
        <h1>
          {c.name}
          {c.verified ? <VerifiedTick size={20} label="Verified channel" /> : null}
        </h1>
        <p className="dx-muted">
          @{c.handle} · {CHANNEL_KIND_LABEL[c.kind]} channel
        </p>
        {c.description ? <p style={{ lineHeight: 1.5 }}>{c.description}</p> : null}
        <p className="dx-count">
          <strong>{compact(c.followerCount)}</strong> <span className="dx-muted">{c.followerCount === 1 ? "follower" : "followers"}</span>
        </p>
        <div className="fx-row" style={{ justifyContent: "flex-start" }}>
          {mayPost ? (
            <span className="dx-badge">{c.owner.id === session.user?.id ? "You run this channel" : "You're on the team"}</span>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              className={`dx-pill ${c.viewerFollowing ? "dx-pill--ghost" : "dx-pill--orange"}`}
              aria-pressed={c.viewerFollowing}
              aria-label={c.viewerFollowing ? `Unfollow ${c.name}` : `Follow ${c.name}`}
              onClick={() => {
                if (session.status !== "signedIn") return prompt(`Sign in to follow ${c.name}.`);
                const on = !c.viewerFollowing;
                follow.mutate(
                  { channelId: c.id, on },
                  { onError: (e) => toast(`Couldn't update follow. ${errorMessage(e)}`), onSuccess: () => (on ? toast(`You're following ${c.name}`) : undefined) },
                );
              }}
            >
              {c.viewerFollowing ? "following" : "follow"}
            </motion.button>
          )}
          {c.creatorId ? (
            <Link className="dx-pill dx-pill--ghost" href={`/@${c.owner.handle}`}>
              portfolio
            </Link>
          ) : null}
        </div>
        <div className="dx-team">
          <span className="dx-team__faces">
            {team.slice(0, 4).map((p) => (
              <Avatar key={p.id} author={p} size={24} />
            ))}
          </span>
          <span>
            Run by <Link href={`/@${team[0].handle}`}>{team[0].displayName}</Link>
            {team.length > 1 ? ` and ${team.length - 1} more` : ""}
          </span>
        </div>
      </div>
    </>
  );
}

/** The team's composer: text updates. Photos are added from the app. */
function Composer({ channel }: { channel: BroadcastChannel }) {
  const toast = useToast();
  const post = usePostUpdate(channel.id);
  const [body, setBody] = useState("");
  const ready = Boolean(body.trim()) && !post.isPending;
  return (
    <form
      className="dx-composer"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        post.mutate(body.trim(), {
          onSuccess: () => {
            setBody("");
            toast(`Update sent. ${compact(channel.followerCount)} followers will see it.`);
          },
          onError: (e) => toast(`Not sent. ${errorMessage(e)}`),
        });
      }}
    >
      <textarea
        rows={3}
        maxLength={1000}
        value={body}
        aria-label="New update"
        placeholder={`Share an update with ${compact(channel.followerCount)} followers`}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="dx-composer__bar">
        <span className="dx-small">Only your team can post here. Add photos from the app.</span>
        <button type="submit" className="dx-pill dx-pill--orange dx-pill--sm" disabled={!ready}>
          {post.isPending ? "sending" : "send"}
        </button>
      </div>
    </form>
  );
}
