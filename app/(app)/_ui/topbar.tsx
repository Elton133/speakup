"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import { CircleIcon, CommentIcon, PlusIcon } from "./icons";
import { useAuthPrompt } from "./providers";

/**
 * The top bar, floating top-right on every page: Rooms (one-on-one chats),
 * Circles (small groups) and Post. Dots mark unread rooms and circles.
 * On phones it is a full-width header strip that pages sit below.
 */
export function TopBar() {
  const pathname = usePathname();
  const session = useSession();
  const prompt = useAuthPrompt();
  const signedIn = session.status === "signedIn";
  const rooms = useQuery({ queryKey: ["rooms"], enabled: signedIn, queryFn: () => api<{ rooms: { unread: boolean }[] }>("/rooms"), refetchInterval: 60_000 });
  const circles = useQuery({ queryKey: ["circles"], enabled: signedIn, queryFn: () => api<{ circles: { unread: boolean }[]; invites: unknown[] }>("/circles"), refetchInterval: 60_000 });
  const roomDot = rooms.data?.rooms.some((r) => r.unread);
  const circleDot = Boolean(circles.data?.circles.some((c) => c.unread) || circles.data?.invites.length);

  const items = [
    { href: "/rooms", label: "Rooms", icon: CommentIcon, dot: roomDot },
    { href: "/circles", label: "Circles", icon: CircleIcon, dot: circleDot },
    { href: "/create", label: "Post", icon: PlusIcon, primary: true },
  ];
  return (
    <nav className="fx-topbar" aria-label="Rooms, circles and posting">
      {/* Phones only: the top bar becomes a header strip with the wordmark. */}
      <Link href="/" className="fx-topbar__brand" aria-label="Forooms home">
        <span className="fx-wordmark">forooms</span>
      </Link>
      {items.map(({ href, label, icon: Icon, dot, primary }) => (
        <motion.span key={href} whileHover={{ y: -2 }} whileTap={{ scale: 0.92 }}>
          <Link
            href={href}
            aria-label={label}
            title={label}
            className={`fx-topbar__btn ${primary ? "is-primary" : ""} ${pathname.startsWith(href) ? "is-on" : ""}`}
            onClick={(e) => {
              if (!signedIn) {
                e.preventDefault();
                prompt(label === "Post" ? "Sign in to post." : `Sign in to use ${label.toLowerCase()}.`);
              }
            }}
          >
            <Icon size={22} />
            {dot ? <span className="fx-topbar__dot" /> : null}
          </Link>
        </motion.span>
      ))}
    </nav>
  );
}
