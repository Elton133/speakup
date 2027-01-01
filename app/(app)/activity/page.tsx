"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import { UserAdd01Icon } from "@hugeicons/core-free-icons";
import { useSession } from "../../lib/forooms-api";
import { useClearNotifications, useDeleteNotification, useFollowers, useMarkRead, useNotificationPages } from "../../lib/account";
import type { Notification } from "../../lib/types";
import { Avatar, ago } from "../_ui/post-bits";
import { PushPrompt } from "../_ui/push-toggle";
import { AuthButton } from "../_ui/auth-button";
import { OfficialBadge } from "../_ui/official-badge";
import { BellIcon, CloseIcon, CommentIcon, HeartIcon, LiveIcon, SettingsIcon, UserAddIcon } from "../_ui/icons";
import { softSpring, useToast } from "../_ui/motion";
import { FollowPill } from "../search/follow-pill";
import "./activity.css";

/** How a row is grouped for the filters and its badge (as in the app). */
type Kind = "comment" | "like" | "community";

const KIND_OF: Record<string, Kind> = {
  reply: "comment",
  mention: "comment",
  like: "like",
  reaction: "like",
  follow: "like",
  forum_invite: "community",
  circle_invite: "community",
  circle_message: "comment",
  room_message: "comment",
  forum_role: "community",
  channel_update: "community",
  forum_join: "community",
  live_started: "community",
  live_seat: "community",
  daily: "community",
  moderation: "community",
  system: "community",
};
/** A type this page doesn't know yet (the server added one) still gets a row. */
const kindOf = (type: string): Kind => KIND_OF[type] ?? "community";

const FILTERS: { label: string; kind: Kind | null }[] = [
  { label: "all", kind: null },
  { label: "replies", kind: "comment" },
  { label: "likes & follows", kind: "like" },
  { label: "community", kind: "community" },
];

/**
 * Where a notification goes on the website. Mirrors the app's routing
 * (mobile/src/app/notifications.tsx): the post, the foroom room, the circle,
 * the conversation, the follower's profile.
 */
function destination(n: Notification): string | null {
  if (n.type === "moderation") return "/settings/standing";
  if (n.type === "daily") return "/today";
  // A circle going live, or a seat in a full room: straight into the room.
  if (n.liveId) return `/live/${n.liveId}`;
  if (n.postId) return `/post/${n.postId}`;
  // DMs and circle chats carry their channel; older rows fall back to the lists.
  if (n.type === "room_message") return n.channelId ? `/rooms/${n.channelId}` : "/rooms";
  if (n.type === "circle_message" || n.type === "circle_invite") return n.channelId ? `/circles/${n.channelId}` : "/circles";
  // A room that isn't in a foroom (/channels/[id]).
  if (n.channelId && !n.forumId && (n.type === "channel_update" || n.type === "reply")) return `/channels/${n.channelId}`;
  if (n.forumId && n.channelId) return `/forums/${n.forumId}?channel=${n.channelId}`;
  if (n.forumId) return `/forums/${n.forumId}`;
  if (n.type === "follow" && n.actors?.[0]) return `/@${n.actors[0].handle}`;
  // A live that has ended (or an older row without its id): the lives around now.
  if (n.type === "live_started" || n.type === "live_seat") return "/";
  return null;
}

/** "today", "this week", "earlier". */
function whenGroup(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "today";
  if (now.getTime() - d.getTime() < 7 * 86_400_000) return "this week";
  return "earlier";
}

/** Activity: replies, likes (grouped), follows with follow back, forooms and circles. */
export default function ActivityPage() {
  const session = useSession();
  const router = useRouter();
  const signedIn = session.status === "signedIn";
  const notes = useNotificationPages(signedIn);
  const read = useMarkRead();
  const remove = useDeleteNotification();
  const clear = useClearNotifications();
  const toast = useToast();
  const followers = useFollowers(signedIn ? session.user?.handle : undefined);
  const [filter, setFilter] = useState<Kind | null>(null);
  // People followed back on this visit, so their rows flip to "friends" at once.
  const [followedNow, setFollowedNow] = useState<Record<string, boolean>>({});

  const all = useMemo(() => notes.data?.pages.flatMap((p) => p.notifications) ?? [], [notes.data]);
  const unread = notes.data?.pages[0]?.unread ?? all.filter((n) => !n.read).length;
  const rows = useMemo(() => all.filter((n) => !filter || kindOf(n.type) === filter), [all, filter]);
  const groups = useMemo(() => {
    const out: { label: string; items: Notification[] }[] = [];
    for (const n of rows) {
      const g = whenGroup(n.createdAt);
      if (out.at(-1)?.label !== g) out.push({ label: g, items: [] });
      out.at(-1)!.items.push(n);
    }
    return out;
  }, [rows]);
  const iFollow = useMemo(() => new Set((followers.data ?? []).filter((u) => u.viewerFollowing).map((u) => u.id)), [followers.data]);
  const toFollowBack = (followers.data ?? []).filter((u) => !u.viewerFollowing && !followedNow[u.id]);

  if (session.status === "loading") return <div className="fx-spinner" />;
  if (!signedIn) {
    return (
      <div className="fx-page fx-page--narrow ac">
        <h1 className="ac-title">activity</h1>
        <p className="ac-lede">Replies, likes and new followers show up here.</p>
        <AuthButton className="ac-pill">sign in to see your activity</AuthButton>
      </div>
    );
  }

  function open(n: Notification) {
    if (!n.read) read.mutate([n.id]);
    const to = destination(n);
    if (to) router.push(to);
  }
  const markFollowed = (id: string, on: boolean) => setFollowedNow((c) => ({ ...c, [id]: on }));
  const dismiss = (n: Notification) => remove.mutate(n.id, { onError: () => toast("Couldn't delete that. Try again.") });
  const clearAll = () => {
    if (!confirm("Clear all your notifications? This can't be undone.")) return;
    clear.mutate(undefined, { onSuccess: () => toast("Notifications cleared"), onError: () => toast("Couldn't clear them. Try again.") });
  };

  return (
    <div className="fx-page fx-page--narrow ac">
      <div className="ac-top">
        <div>
          <h1 className="ac-title">activity</h1>
          <p className="ac-lede">{unread ? `${unread} new since you last looked` : "you're up to date ✨"}</p>
        </div>
        <div className="ac-top__actions">
          {unread ? (
            <button className="ac-pill ac-pill--dark" onClick={() => read.mutate(undefined)} disabled={read.isPending}>
              mark all read
            </button>
          ) : null}
          {all.length ? (
            <button className="ac-pill ac-pill--dark" onClick={clearAll} disabled={clear.isPending}>
              clear all
            </button>
          ) : null}
          <Link href="/settings/notifications" className="ac-round" aria-label="Notification settings" title="Notification settings">
            <SettingsIcon size={20} />
          </Link>
        </div>
      </div>

      <PushPrompt />

      {toFollowBack.length ? (
        <section className="ac-requests" aria-label="Follow back">
          <div className="ac-requests__head">
            <div className="ac-faces">
              {toFollowBack.slice(0, 3).map((u) => (
                <span key={u.id} className="ac-face">
                  <Avatar author={u} size={32} />
                </span>
              ))}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong className="ac-requests__title">follow back</strong>
              <p className="ac-requests__text">
                {toFollowBack
                  .slice(0, 2)
                  .map((u) => u.displayName.split(" ")[0])
                  .join(", ")}
                {toFollowBack.length > 2 ? ` and ${toFollowBack.length - 2} more` : ""} follow you
              </p>
            </div>
            <span className="ac-count">{toFollowBack.length}</span>
          </div>
          {toFollowBack.slice(0, 3).map((u) => (
            <Link key={u.id} href={`/@${u.handle}`} className="ac-person">
              <Avatar author={u} size={40} />
              <span className="ac-person__name">
                <strong>
                  {u.displayName}
                  <OfficialBadge size={14} show={u.official} />
                </strong>
                <span>@{u.handle}</span>
              </span>
              <FollowPill userId={u.id} name={u.displayName} following={false} label="follow back" onChange={(on) => markFollowed(u.id, on)} />
            </Link>
          ))}
          {toFollowBack.length > 3 && session.user ? (
            <Link href={`/@${session.user.handle}/followers`} className="ac-requests__all">
              see all {toFollowBack.length}
            </Link>
          ) : null}
        </section>
      ) : null}

      <div className="ac-filters" role="tablist" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.label} role="tab" aria-selected={filter === f.kind} className={`ac-filter ${filter === f.kind ? "is-on" : ""}`} onClick={() => setFilter(f.kind)}>
            {f.label}
          </button>
        ))}
      </div>

      {notes.isPending ? <div className="fx-spinner" /> : null}
      {notes.isError && !notes.data ? (
        <div className="ac-empty">
          <strong>activity didn&apos;t load</strong>
          <p>Check your connection and try again.</p>
          <button className="ac-pill" onClick={() => notes.refetch()}>try again</button>
        </div>
      ) : null}
      {notes.data && !rows.length ? (
        <div className="ac-empty">
          <BellIcon size={40} />
          <strong>{filter ? "nothing here yet" : "it's quiet… for now"}</strong>
          <p>
            {filter
              ? "Try another filter to see more of what has reached you."
              : "Post something, join a foroom or start a circle. When people respond, you'll see it here."}
          </p>
        </div>
      ) : null}

      <AnimatePresence initial={false} mode="popLayout">
        {groups.map((g) => (
          <motion.section key={`${filter}:${g.label}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={softSpring}>
            <h2 className="ac-group">{g.label}</h2>
            {g.items.map((n) =>
              n.type === "follow" && n.actors[0] ? (
                <FollowRow
                  key={n.id}
                  notice={n}
                  following={iFollow.has(n.actors[0].id) || Boolean(followedNow[n.actors[0].id])}
                  onFollowed={(on) => markFollowed(n.actors[0]!.id, on)}
                  onOpen={() => !n.read && read.mutate([n.id])}
                  onDelete={() => dismiss(n)}
                />
              ) : (
                <NoticeRow key={n.id} notice={n} onOpen={() => open(n)} onDelete={() => dismiss(n)} />
              ),
            )}
          </motion.section>
        ))}
      </AnimatePresence>

      {notes.hasNextPage ? (
        <div className="ac-moreWrap">
          <button className="ac-pill ac-pill--dark" onClick={() => notes.fetchNextPage()} disabled={notes.isFetchingNextPage}>
            {notes.isFetchingNextPage ? "loading…" : "show older"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

const BADGE_ICON = { comment: CommentIcon, like: HeartIcon, community: BellIcon } as const;
/** Some community kinds get a badge of their own: someone joining your foroom, a live. */
const TYPE_ICON: Record<string, typeof BellIcon> = { forum_join: UserAddIcon, live_started: LiveIcon, live_seat: LiveIcon, mention: CommentIcon };

/** Who did it (with a badge for what), the line, and when. */
/** The small × that deletes one notification. */
function DeleteButton({ onDelete }: { onDelete: () => void }) {
  return (
    <button type="button" className="ac-del" aria-label="Delete notification" title="Delete" onClick={onDelete}>
      <CloseIcon size={16} />
    </button>
  );
}

function NoticeRow({ notice, onOpen, onDelete }: { notice: Notification; onOpen: () => void; onDelete: () => void }) {
  const kind = kindOf(notice.type);
  const to = destination(notice);
  const Badge = TYPE_ICON[notice.type] ?? BADGE_ICON[kind];
  const actor = notice.actors[0];
  const body = (
    <>
      <span className="ac-who">
        {actor ? <Avatar author={actor} size={46} /> : <span className="ac-brand" aria-hidden="true">f</span>}
        <span className={`ac-badge ac-badge--${kind}`} aria-hidden="true">
          <Badge size={11} strokeWidth={2.4} filled={kind === "like"} />
        </span>
      </span>
      <span className="ac-body">
        <span className="ac-text">{notice.text}</span>
        <span className="ac-time">{ago(notice.createdAt)}</span>
      </span>
      {!notice.read ? <span className="ac-dot" aria-label="New" /> : null}
    </>
  );
  const cls = `ac-row ${notice.read ? "" : "is-unread"}`;
  if (!to) {
    return (
      <div className="ac-item">
        <div className={cls} onClick={onOpen} role="presentation">
          {body}
        </div>
        <DeleteButton onDelete={onDelete} />
      </div>
    );
  }
  return (
    <div className="ac-item">
      <Link
        href={to}
        className={cls}
        onClick={(e) => {
          // Let modified clicks open a new tab; a plain click marks it read and goes.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          onOpen();
        }}
      >
        {body}
      </Link>
      <DeleteButton onDelete={onDelete} />
    </div>
  );
}

/** "Kim added you. 2m", then the person with a follow-back pill. */
function FollowRow({
  notice,
  following,
  onFollowed,
  onOpen,
  onDelete,
}: {
  notice: Notification;
  following: boolean;
  onFollowed: (on: boolean) => void;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const person = notice.actors[0]!;
  const first = person.displayName.split(" ")[0];
  return (
    <div className={`ac-follow ${notice.read ? "" : "is-unread"}`}>
      <p className="ac-follow__line">
        <strong>{first}</strong>
        {notice.actorCount > 1 ? ` and ${notice.actorCount - 1} more` : ""} followed you. <span className="ac-time">{ago(notice.createdAt)}</span>
        <DeleteButton onDelete={onDelete} />
      </p>
      <Link href={`/@${person.handle}`} className="ac-person ac-person--card" onClick={onOpen}>
        <span className="ac-who">
          <Avatar author={person} size={44} />
          <span className="ac-badge ac-badge--like" aria-hidden="true">
            <HugeiconsIcon icon={UserAdd01Icon} size={11} color="currentColor" strokeWidth={2.4} />
          </span>
        </span>
        <span className="ac-person__name">
          <strong>
            {person.displayName}
            <OfficialBadge size={14} show={person.official} />
          </strong>
          <span>@{person.handle}</span>
        </span>
        {following ? (
          <span className="ac-friends">friends</span>
        ) : (
          <FollowPill userId={person.id} name={person.displayName} following={false} label="follow back" onChange={onFollowed} />
        )}
      </Link>
    </div>
  );
}
