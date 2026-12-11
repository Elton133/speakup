"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { softSpring } from "./motion";
import type { Post } from "../../lib/types";
import { PostVisual, compact } from "./post-bits";
import { HeartIcon } from "./icons";

/** A grid of post tiles, as on Explore, profiles and search. */
export function PostGrid({ posts }: { posts: Post[] }) {
  return (
    <div className="fx-grid">
      {posts.map((p, i) => (
        <motion.div
          key={p.id}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...softSpring, delay: Math.min(i % 24, 12) * 0.035 }}
          whileHover={{ y: -4 }}
        >
          <Link href={`/post/${p.id}`} className="fx-tile">
            <span className="fx-tile__zoom">
              <PostVisual post={p} active={false} compact />
            </span>
            <span className="fx-tile__meta">
              <HeartIcon size={15} /> {compact(p.counts.likes)}
              {p.topic ? <span className="fx-muted" style={{ marginLeft: "auto" }}>#{p.topic}</span> : null}
            </span>
          </Link>
        </motion.div>
      ))}
    </div>
  );
}
