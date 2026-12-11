"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import { spring } from "./motion";
import { useSession } from "../../lib/forooms-api";
import { useNotifications } from "../../lib/queries";
import { Avatar } from "./post-bits";
import { BellIcon, CircleIcon, CompassIcon, ForumIcon, HomeIcon, MenuIcon, PlusIcon, SearchIcon, UserIcon, UsersIcon } from "./icons";
import { useAuthPrompt } from "./providers";

/**
 * The left navigation, as on short-video sites: wordmark, search, the main
 * destinations, then account. Collapses to icons on narrow screens and becomes
 * a bottom bar on phones (CSS).
 */
export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const session = useSession();
  const prompt = useAuthPrompt();
  const [q, setQ] = useState("");
  const signedIn = session.status === "signedIn";
  const me = session.user;
  const notes = useNotifications(signedIn);
  const unread = notes.data?.unread ?? 0;

  const items = [
    { href: "/", label: "For You", icon: HomeIcon },
    { href: "/topics", label: "Topics", icon: CompassIcon },
    { href: "/following", label: "Following", icon: UsersIcon, auth: true },
    { href: "/forums", label: "Forums", icon: ForumIcon },
    { href: "/circles", label: "Circles", icon: CircleIcon, auth: true },
    { href: "/create", label: "Post", icon: PlusIcon, auth: true },
    { href: "/activity", label: "Activity", icon: BellIcon, auth: true, badge: unread },
    { href: me ? `/@${me.handle}` : "/profile", label: "Profile", icon: UserIcon, auth: true },
    { href: "/settings", label: "More", icon: MenuIcon },
  ];

  return (
    <aside className="fx-side">
      <Link href="/" className="fx-side__brand" aria-label="Forooms, For You">
        <span className="fx-wordmark">forooms</span>
      </Link>

      <form
        className="fx-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <SearchIcon size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search people, topics and posts" />
      </form>

      <nav className="fx-nav" aria-label="Main">
        {items.map(({ href, label, icon: Icon, auth, badge }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={label}
              href={href}
              className={`fx-nav__item ${active ? "is-active" : ""} ${label === "Post" ? "fx-nav__item--post" : ""}`}
              onClick={(e) => {
                if (auth && !signedIn) {
                  e.preventDefault();
                  prompt(label === "Post" ? "Sign in to post." : `Sign in to see ${label.toLowerCase()}.`);
                }
              }}
            >
              {/* One highlight that slides between items as you navigate. */}
              {active ? <motion.span layoutId="fx-nav-pill" className="fx-nav__pill" transition={spring} /> : null}
              <span className="fx-nav__icon">
                {label === "Profile" && me ? <Avatar author={me} size={26} /> : <Icon />}
                {badge ? <span className="fx-badge">{badge > 99 ? "99+" : badge}</span> : null}
              </span>
              <span className="fx-nav__label">{label}</span>
            </Link>
          );
        })}
      </nav>

      {session.status === "signedOut" ? (
        <div className="fx-side__cta">
          <p className="fx-muted">Sign in to follow people, like posts and join forums.</p>
          <Link className="fx-btn fx-btn--primary fx-btn--block" href="/signin">
            Sign in
          </Link>
        </div>
      ) : null}

      <footer className="fx-side__foot">
        <Link href="/welcome">About Forooms</Link>
        <Link href="/community-guidelines">Guidelines</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <span>© {new Date().getFullYear()} SpeakUp</span>
      </footer>
    </aside>
  );
}
