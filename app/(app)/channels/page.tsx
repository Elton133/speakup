"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "../../lib/forooms-api";
import {
  CHANNEL_KIND_LABEL,
  flatChannels,
  flatUpdates,
  useChannels,
  useFollowingUpdates,
  useToggleChannelFollow,
  type BroadcastChannel,
} from "../../lib/channels";
import { compact } from "../_ui/post-bits";
import { useToast } from "../_ui/motion";
import { useAuthPrompt } from "../_ui/providers";
import { ChannelAvatar, Empty, ErrorBox, LoadMore, PageHead, VerifiedTick, errorMessage } from "../_ui/discover-bits";
import { UpdateCard } from "./_parts/update-card";

type Tab = "following" | "discover";

/**
 * Channels: updates from the channels you follow, and channels to discover.
 * Leaders, ministries, movements and creators post; everyone else follows.
 */
export default function ChannelsPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const [picked, setPicked] = useState<Tab | null>(null);
  const tab: Tab = picked ?? (signedIn ? "following" : "discover");

  return (
    <div className="dx-page dx-page--narrow">
      <PageHead title="channels" right={<Link className="dx-pill dx-pill--ghost dx-pill--sm" href="/creators">creators</Link>} />
      <p className="dx-lede">Updates from leaders, ministries, movements and creators. They post; you follow, react and comment.</p>
      <div className="dx-tabs" role="tablist">
        {(["following", "discover"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`fx-chip ${tab === t ? "is-on" : ""}`} onClick={() => setPicked(t)}>
            {t === "following" ? "Following" : "Discover"}
          </button>
        ))}
      </div>
      {tab === "following" ? <Following signedIn={signedIn} onDiscover={() => setPicked("discover")} /> : <Discover />}
    </div>
  );
}

function Following({ signedIn, onDiscover }: { signedIn: boolean; onDiscover: () => void }) {
  const mine = useChannels("following", signedIn);
  const feed = useFollowingUpdates();
  const channels = flatChannels(mine.data);
  const updates = flatUpdates(feed.data);

  if (!signedIn) {
    return (
      <Empty title="Sign in to follow channels">
        Updates from channels you follow land here.{" "}
        <button type="button" className="fx-btn fx-btn--ghost fx-btn--sm" onClick={onDiscover}>
          Discover channels
        </button>
      </Empty>
    );
  }
  return (
    <>
      {channels.length ? (
        <div className="dx-rail" style={{ marginBottom: 18 }}>
          {channels.map((c) => (
            <Link key={c.id} href={`/channels/${c.id}`} style={{ display: "grid", justifyItems: "center", gap: 6, width: 72, flex: "none" }} aria-label={c.name}>
              <ChannelAvatar channel={c} size={56} />
              <span className="dx-small" style={{ maxWidth: 72, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {c.name.split(" ")[0]}
              </span>
            </Link>
          ))}
        </div>
      ) : null}
      {feed.isPending ? <div className="fx-spinner" /> : null}
      {feed.isError ? <ErrorBox error={feed.error} onRetry={() => void feed.refetch()} /> : null}
      {feed.isSuccess && !updates.length ? (
        <Empty title={channels.length ? "No updates yet" : "You don't follow any channels yet"}>
          {channels.length ? "New updates from your channels show up here." : "Follow a few and their updates land here. "}
          {channels.length ? null : (
            <button type="button" className="fx-btn fx-btn--ghost fx-btn--sm" onClick={onDiscover}>
              Discover channels
            </button>
          )}
        </Empty>
      ) : null}
      {updates.map((u, i) => (
        <UpdateCard key={u.id} update={u} index={i} showChannel />
      ))}
      <LoadMore query={feed} />
    </>
  );
}

function Discover() {
  const list = useChannels("discover");
  const channels = flatChannels(list.data);
  return (
    <>
      {list.isPending ? <div className="fx-spinner" /> : null}
      {list.isError ? <ErrorBox error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.isSuccess && !channels.length ? <Empty title="You're following everything">New channels will show up here.</Empty> : null}
      {channels.map((c) => (
        <ChannelRow key={c.id} channel={c} />
      ))}
      <LoadMore query={list} />
    </>
  );
}

function ChannelRow({ channel: c }: { channel: BroadcastChannel }) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const follow = useToggleChannelFollow();
  return (
    <div className="dx-chrow">
      <Link href={`/channels/${c.id}`} className="dx-chrow__main">
        <ChannelAvatar channel={c} size={48} />
        <span>
          <strong>
            {c.name}
            {c.verified ? <VerifiedTick size={14} /> : null}
          </strong>
          <small>
            {CHANNEL_KIND_LABEL[c.kind]} · {compact(c.followerCount)} {c.followerCount === 1 ? "follower" : "followers"}
          </small>
          {c.description ? <small>{c.description}</small> : null}
        </span>
      </Link>
      <button
        type="button"
        className={`dx-pill dx-pill--sm ${c.viewerFollowing ? "dx-pill--ghost" : "dx-pill--orange"}`}
        aria-pressed={c.viewerFollowing}
        aria-label={c.viewerFollowing ? `Unfollow ${c.name}` : `Follow ${c.name}`}
        onClick={() => {
          if (session.status !== "signedIn") return prompt(`Sign in to follow ${c.name}.`);
          follow.mutate({ channelId: c.id, on: !c.viewerFollowing }, { onError: (e) => toast(`Couldn't update follow. ${errorMessage(e)}`) });
        }}
      >
        {c.viewerFollowing ? "following" : "follow"}
      </button>
    </div>
  );
}
