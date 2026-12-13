"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import { spring } from "./motion";
import { useSession } from "../../lib/forooms-api";
import { useNotifications } from "../../lib/queries";
import { Avatar } from "./post-bits";
import { CompassIcon, ForumIcon, SearchIcon, UserIcon } from "./icons";
import { useAuthPrompt } from "./providers";
import { SidebarExtras } from "./sidebar-extras";
import { Brand } from "../../components/brand";
import { AuthButton } from "./auth-button";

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

  // Three destinations. Rooms, Circles and posting live in the top bar;
  // activity and settings are reached from your profile.
  const items = [
    { href: "/", label: "Topics", icon: CompassIcon },
    { href: "/forums", label: "Forums", icon: ForumIcon },
    { href: me ? `/@${me.handle}` : "/profile", label: "Profile", icon: UserIcon, auth: true, badge: unread },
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
          const active = href === "/" ? pathname === "/" || pathname === "/following" : label === "Profile" ? pathname.startsWith("/@") || pathname.startsWith("/activity") || pathname.startsWith("/settings") : pathname.startsWith(href);
          return (
            <Link
              key={label}
              href={href}
              className={`fx-nav__item ${active ? "is-active" : ""} `}
              onClick={(e) => {
                if (auth && !signedIn) {
                  e.preventDefault();
                  prompt(`Sign in to see your ${label.toLowerCase()}.`);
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

      <SidebarExtras />

      {session.status === "signedOut" ? (
        <div className="fx-side__cta">
          <p className="fx-muted">Sign in to follow people, like posts and join forums.</p>
          <AuthButton className="fx-btn fx-btn--primary fx-btn--block">
            Sign in
          </AuthButton>
        </div>
      ) : null}

      <footer className="fx-side__foot">
        <Link href="/welcome">About <Brand /></Link>
        <Link href="/community-guidelines">Guidelines</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <span>© {new Date().getFullYear()} SpeakUp</span>
      </footer>
    </aside>
  );
}
