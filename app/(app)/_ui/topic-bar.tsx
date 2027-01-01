"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { TOPICS } from "../../lib/topics";
import { useSession } from "../../lib/forooms-api";
import { useAuthPrompt } from "./providers";
import { softSpring } from "./motion";
import { HugeiconsIcon } from "@hugeicons/react";
import { Compass01Icon } from "@hugeicons/core-free-icons";
import { SearchIcon } from "./icons";

/**
 * The row over the Topics feed: search, Explore (channels, creators, make
 * friends, outreach), For you (ranked), Following, then every topic.
 * The selected chip scrolls itself into view; a pill slides between choices.
 */
export function TopicBar({ current }: { current: string }) {
  const router = useRouter();
  const session = useSession();
  const prompt = useAuthPrompt();
  const row = useRef<HTMLDivElement>(null);
  const chips = [
    { key: "for-you", label: "For you", href: "/" },
    { key: "following", label: "Following", href: "/following", auth: true },
    ...TOPICS.map((t) => ({ key: t, label: t, href: `/?topic=${encodeURIComponent(t)}` })),
  ];

  useEffect(() => {
    row.current?.querySelector<HTMLElement>(".is-on")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [current]);

  return (
    <div className="fx-topicbar" ref={row} role="tablist" aria-label="Topics">
      <button className="fx-topicbar__chip fx-topicbar__search" aria-label="Search people, topics and posts" onClick={() => router.push("/search")}>
        <SearchIcon size={18} />
      </button>
      <button className="fx-topicbar__chip fx-topicbar__search" aria-label="Explore topics, channels, creators and people" title="Explore" onClick={() => router.push("/explore")}>
        <HugeiconsIcon icon={Compass01Icon} size={18} color="currentColor" strokeWidth={1.8} aria-hidden="true" />
      </button>
      {chips.map((c) => {
        const on = c.key === current;
        return (
          <button
            key={c.key}
            role="tab"
            aria-selected={on}
            className={`fx-topicbar__chip ${on ? "is-on" : ""}`}
            onClick={() => {
              if (c.auth && session.status !== "signedIn") return prompt("Sign in to see people you follow.");
              router.push(c.href);
            }}
          >
            {on ? <motion.span layoutId="fx-topic-pill" className="fx-topicbar__pill" transition={softSpring} /> : null}
            <span>{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}
