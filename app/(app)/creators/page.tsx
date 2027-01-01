"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useSession } from "../../lib/forooms-api";
import {
  CRAFTS,
  CRAFT_LABEL,
  flatCreators,
  interleaveNewCreators,
  useCreatorByHandle,
  useCreators,
  useSpotlight,
  useToggleChannelFollow,
  workImage,
  type Craft,
  type CreatorProfile,
  type FeaturedWork,
} from "../../lib/channels";
import { Avatar, compact } from "../_ui/post-bits";
import { SparkIcon } from "../_ui/icons";
import { softSpring, useToast } from "../_ui/motion";
import { useAuthPrompt } from "../_ui/providers";
import { Empty, ErrorBox, LoadMore, PageHead, VerifiedTick, errorMessage } from "../_ui/discover-bits";

/**
 * Creators: this week's Spotlight, then everyone who makes music, art, film,
 * writing, design or photography, filterable by craft. New creators get a
 * fair share of every row (the app's "fair boost"). Following a creator
 * follows their channel.
 */
export default function CreatorsPage() {
  const session = useSession();
  const me = session.user;
  const [craft, setCraft] = useState<Craft | null>(null);
  const creators = useCreators(craft);
  const list = useMemo(() => interleaveNewCreators(flatCreators(creators.data)), [creators.data]);
  const mine = useCreatorByHandle(me?.handle);

  return (
    <div className="dx-page">
      <PageHead title="creators" right={<Link className="dx-pill dx-pill--ghost dx-pill--sm" href="/channels">channels</Link>} />
      <p className="dx-lede">People making music, art, film, words, design and photography. Reach follows the work, not the audience.</p>

      <Spotlight />

      {me && mine.isSuccess && !mine.data ? (
        <section className="dx-cta">
          <span className="dx-spot__eyebrow" style={{ color: "#fff" }}>
            <SparkIcon size={16} /> FOR CREATORS
          </span>
          <h2>become a creator</h2>
          <p>Make music, art, film or words? Share it with people who&apos;ll actually listen.</p>
          <Link className="dx-pill" href="/creators/apply">apply now</Link>
        </section>
      ) : null}

      <div className="dx-section">
        <h2>creators to know</h2>
      </div>
      <div className="dx-crafts" role="tablist" aria-label="Crafts">
        <button type="button" role="tab" aria-selected={!craft} className={`fx-chip ${!craft ? "is-on" : ""}`} onClick={() => setCraft(null)}>
          All
        </button>
        {CRAFTS.map((c) => (
          <button key={c} type="button" role="tab" aria-selected={craft === c} className={`fx-chip ${craft === c ? "is-on" : ""}`} onClick={() => setCraft(c)}>
            {CRAFT_LABEL[c]}
          </button>
        ))}
      </div>
      <div style={{ height: 12 }} />
      {creators.isPending ? <div className="fx-spinner" /> : null}
      {creators.isError ? <ErrorBox error={creators.error} onRetry={() => void creators.refetch()} /> : null}
      {creators.isSuccess && !list.length ? (
        <Empty title={craft ? `No ${CRAFT_LABEL[craft].toLowerCase()} creators yet` : "No creators yet"}>
          {me ? <Link href="/creators/apply">Be the first</Link> : "Check back soon."}
        </Empty>
      ) : null}
      <div className="dx-creators">
        {list.map((c, i) => (
          <CreatorCard key={c.userId} creator={c} index={i} />
        ))}
      </div>
      <LoadMore query={creators} />
    </div>
  );
}

function Work({ work, accent }: { work: FeaturedWork; accent: string }) {
  const src = workImage(work);
  const inner = src ? (
    // eslint-disable-next-line @next/next/no-img-element -- creator work on our own CDN
    <img src={src} alt={work.alt || ""} loading="lazy" />
  ) : (
    <span>{work.title || work.alt || "A new piece"}</span>
  );
  const cls = `dx-work ${src ? "" : "dx-work--lyric"}`;
  return work.postId ? (
    <Link href={`/post/${work.postId}`} className={cls} style={{ background: src ? undefined : accent }}>
      {inner}
    </Link>
  ) : (
    <span className={cls} style={{ background: src ? undefined : accent }}>
      {inner}
    </span>
  );
}

function useFollowCreator(creator: CreatorProfile) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const follow = useToggleChannelFollow();
  const following = Boolean(creator.viewerFollowing);
  const name = creator.user.displayName;
  return {
    following,
    mine: session.user?.id === creator.userId,
    toggle() {
      if (session.status !== "signedIn") return prompt(`Sign in to follow ${name}.`);
      follow.mutate({ channelId: creator.channelId, on: !following }, { onError: (e) => toast(`Couldn't update follow. ${errorMessage(e)}`) });
    },
  };
}

function FollowPill({ creator }: { creator: CreatorProfile }) {
  const f = useFollowCreator(creator);
  if (f.mine) return null;
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      className={`dx-pill dx-pill--sm ${f.following ? "dx-pill--ghost" : "dx-pill--orange"}`}
      aria-pressed={f.following}
      aria-label={f.following ? `Unfollow ${creator.user.displayName}` : `Follow ${creator.user.displayName}`}
      onClick={f.toggle}
    >
      {f.following ? "following" : "follow"}
    </motion.button>
  );
}

function CreatorCard({ creator: c, index }: { creator: CreatorProfile; index: number }) {
  const works = c.featuredMedia.slice(0, 3);
  return (
    <motion.article className="dx-creator" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: Math.min(index, 8) * 0.04 }}>
      {works.length ? (
        <div className="dx-creator__works">
          {[0, 1, 2].map((i) => (works[i] ? <Work key={i} work={works[i]} accent={c.user.avatarColor} /> : <span key={i} className="dx-work" />))}
        </div>
      ) : null}
      <Link href={`/@${c.user.handle}`} className="dx-creator__who">
        <Avatar author={c.user} size={40} />
        <span>
          <strong>
            {c.user.displayName}
            {c.verified ? <VerifiedTick size={14} /> : null}
            {c.isNew ? <span className="dx-new">new</span> : null}
          </strong>
          <small>
            {c.crafts.map((k) => CRAFT_LABEL[k]).join(" · ")}
            {c.followerCount ? ` · ${compact(c.followerCount)} followers` : ""}
          </small>
        </span>
      </Link>
      {c.tagline ? <p className="dx-creator__tag">{c.tagline}</p> : null}
      <div className="dx-creator__actions">
        <FollowPill creator={c} />
        <Link className="dx-pill dx-pill--ghost dx-pill--sm" href={`/channels/${c.channelId}`}>
          channel
        </Link>
      </div>
    </motion.article>
  );
}

/** This week's Spotlight: one creator, their work large, and a way in. */
function Spotlight() {
  const spotlight = useSpotlight();
  const s = spotlight.data;
  if (spotlight.isPending) return <div className="fx-spinner" />;
  if (!s) return null;
  const piece = s.work ?? s.creator.featuredMedia[0] ?? null;
  const src = piece ? workImage(piece) : null;
  const cta = piece?.kind === "audio" ? "listen" : piece?.kind === "video" ? "watch" : "see the work";
  const href = piece?.postId ? `/post/${piece.postId}` : `/@${s.creator.user.handle}`;
  return (
    <section className="dx-spot" aria-label={`Spotlight, ${s.week}`}>
      <Link href={href} className="dx-spot__art" style={{ background: src ? undefined : s.creator.user.avatarColor }}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- creator work on our own CDN
          <img src={src} alt={piece?.alt || ""} />
        ) : (
          <span className="dx-work--lyric" style={{ display: "grid", placeItems: "center", fontSize: 22, padding: 24 }}>
            {piece?.title || s.headline}
          </span>
        )}
      </Link>
      <div className="dx-spot__body">
        <span className="dx-spot__eyebrow">
          <SparkIcon size={14} /> Spotlight · {s.week}
        </span>
        <h2>{s.headline}</h2>
        <p>{s.blurb}</p>
        <Link href={`/@${s.creator.user.handle}`} className="dx-creator__who">
          <Avatar author={s.creator.user} size={34} />
          <span>
            <strong>
              {s.creator.user.displayName}
              {s.creator.verified ? <VerifiedTick size={14} /> : null}
            </strong>
            <small>
              {s.creator.crafts.map((c) => CRAFT_LABEL[c]).join(" · ")}
              {s.creator.followerCount ? ` · ${compact(s.creator.followerCount)} followers` : ""}
            </small>
          </span>
        </Link>
        <div className="fx-row" style={{ justifyContent: "flex-start" }}>
          <Link className="dx-pill" href={href}>
            {cta}
          </Link>
          <FollowPill creator={s.creator} />
        </div>
      </div>
    </section>
  );
}

