"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import { useNotifications } from "../../lib/queries";
import type { Author, Forum } from "../../lib/types";
import { Avatar } from "./post-bits";
import { FollowButton } from "./follow-button";
import { HugeiconsIcon } from "@hugeicons/react";
import { Compass01Icon, Megaphone01Icon } from "@hugeicons/core-free-icons";
import { BellIcon, BookmarkIcon, CircleIcon, CommentIcon, HandIcon, MenuIcon, SparkIcon, UsersIcon } from "./icons";

/** Ways into Forooms beyond the feed, as in the app's explore. */
const ExploreIcon = ({ size = 19 }: { size?: number }) => <HugeiconsIcon icon={Compass01Icon} size={size} color="currentColor" strokeWidth={1.7} aria-hidden="true" />;
const ChannelsIcon = ({ size = 19 }: { size?: number }) => <HugeiconsIcon icon={Megaphone01Icon} size={size} color="currentColor" strokeWidth={1.7} aria-hidden="true" />;
const DISCOVER = [
  { href: "/explore", label: "Explore", icon: ExploreIcon },
  { href: "/channels", label: "Channels", icon: ChannelsIcon },
  { href: "/creators", label: "Creators", icon: SparkIcon },
  { href: "/make-friends", label: "Make friends", icon: UsersIcon },
  { href: "/outreach", label: "Outreach", icon: HandIcon },
];
import { LiveStrip } from "./live/live-strip";

type Suggested = Author & { followedByYourFollows: number };

/**
 * Desktop-only extras under the main nav (hidden by CSS below 1180px):
 * shortcuts with unread markers, rooms live now, your forums, and people to follow.
 * The queries share keys with the top bar and profile, so nothing is fetched twice.
 */
export function SidebarExtras() {
  const pathname = usePathname();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const me = session.user;

  const notes = useNotifications(signedIn);
  const rooms = useQuery({ queryKey: ["rooms"], enabled: signedIn, queryFn: () => api<{ rooms: { unread: boolean }[] }>("/rooms"), refetchInterval: 60_000 });
  const circles = useQuery({ queryKey: ["circles"], enabled: signedIn, queryFn: () => api<{ circles: { unread: boolean }[]; invites: unknown[] }>("/circles"), refetchInterval: 60_000 });
  const forums = useQuery({ queryKey: ["forums", "mine"], enabled: signedIn, queryFn: () => api<{ forums: Forum[] }>("/forums/mine"), select: (d) => d.forums.slice(0, 5), staleTime: 60_000 });
  const people = useQuery({ queryKey: ["people", "suggested"], enabled: signedIn, queryFn: () => api<{ people: Suggested[] }>("/users/suggested"), select: (d) => d.people.slice(0, 5), staleTime: 5 * 60_000 });

  if (!signedIn || !me) return null;

  const roomsUnread = rooms.data?.rooms.filter((r) => r.unread).length ?? 0;
  const circlesUnread = (circles.data?.circles.filter((c) => c.unread).length ?? 0) + (circles.data?.invites.length ?? 0);
  const shortcuts = [
    { href: "/rooms", label: "Rooms", icon: CommentIcon, count: roomsUnread },
    { href: "/circles", label: "Circles", icon: CircleIcon, count: circlesUnread },
    { href: "/activity", label: "Activity", icon: BellIcon, count: notes.data?.unread ?? 0 },
    { href: "/saved", label: "Saved", icon: BookmarkIcon, count: 0 },
    { href: "/settings", label: "Settings", icon: MenuIcon, count: 0 },
  ];

  return (
    <div className="fx-extras">
      <section className="fx-extras__group" aria-label="Shortcuts">
        {shortcuts.map(({ href, label, icon: Icon, count }) => (
          <Link key={label} href={href} className={`fx-extras__link ${pathname === href ? "is-on" : ""}`}>
            <Icon size={19} />
            <span>{label}</span>
            {count ? <span className="fx-extras__count">{count > 99 ? "99+" : count}</span> : null}
          </Link>
        ))}
      </section>

      <section className="fx-extras__group" aria-label="Discover">
        {DISCOVER.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={`fx-extras__link ${pathname === href || pathname.startsWith(`${href}/`) ? "is-on" : ""}`}>
            <Icon size={19} />
            <span>{label}</span>
          </Link>
        ))}
      </section>

      {/* Live audio rooms on now; nothing when none are (or for under-18s). */}
      <LiveStrip stacked title="Live now" />

      <section className="fx-extras__group">
        <header className="fx-extras__head">
          <h2>Your forums</h2>
          <Link href="/forums">See all</Link>
        </header>
        {forums.data?.length ? (
          forums.data.map((f) => (
            <Link key={f.id} href={`/forums/${f.id}`} className={`fx-extras__forum ${pathname === `/forums/${f.id}` ? "is-on" : ""}`}>
              <span className="fx-extras__swatch" style={{ background: f.color }}>{f.name.slice(0, 1).toUpperCase()}</span>
              <span className="fx-extras__name">{f.name}</span>
              {f.activeNow > 0 ? <span className="fx-extras__live" title={`${f.activeNow} here now`} /> : null}
            </Link>
          ))
        ) : forums.isSuccess ? (
          <p className="fx-extras__empty">
            You haven&apos;t joined any forums yet. <Link href="/forums">Find one</Link>
          </p>
        ) : null}
      </section>

      {people.data?.length ? (
        <section className="fx-extras__group">
          <header className="fx-extras__head">
            <h2>People to follow</h2>
            <Link href="/make-friends">See more</Link>
          </header>
          {people.data.map((p) => (
            <div key={p.id} className="fx-extras__person">
              <Link href={`/@${p.handle}`} className="fx-extras__who">
                <Avatar author={p} size={34} />
                <span>
                  <strong>{p.displayName}</strong>
                  <small>{p.followedByYourFollows ? `${p.followedByYourFollows} of your follows` : `@${p.handle}`}</small>
                </span>
              </Link>
              <FollowButton userId={p.id} name={p.displayName} following={false} size="sm" />
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
