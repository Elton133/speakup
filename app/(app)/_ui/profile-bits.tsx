"use client";

import Link from "next/link";
import { cardFor } from "../../lib/cards";
import type { Profile } from "../../lib/types";
import { CircleIcon } from "./icons";
import "../[handle]/profile.css";

/** Dark text on light photo colours, white on dark ones. */
function inkOn(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#111";
  const n = parseInt(m[1]!, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#111" : "#fff";
}

/**
 * A person's photo, rounded-square like the app's profile header (`radius`
 * as a share of the size), or their initial on their colour.
 */
export function Face({
  person,
  size,
  radius = 0.3,
}: {
  person: { displayName: string; avatarUrl: string | null; avatarColor: string };
  size: number;
  radius?: number;
}) {
  const style = { width: size, height: size, borderRadius: Math.round(size * radius) };
  if (person.avatarUrl) {
    return (
      <span className="pf-face" style={style}>
        {/* eslint-disable-next-line @next/next/no-img-element -- user uploads on our own CDN */}
        <img src={person.avatarUrl} alt="" width={size} height={size} />
      </span>
    );
  }
  return (
    <span className="pf-face" aria-hidden="true" style={{ ...style, background: person.avatarColor || "#333", color: inkOn(person.avatarColor), fontSize: size * 0.42 }}>
      {person.displayName.trim().charAt(0).toUpperCase() || "·"}
    </span>
  );
}

/**
 * Their forooms (ones they created first, marked) and circles in one
 * swipeable row, as in the app's spaces strip. The server only sends public
 * circles for someone else's profile; filtered here too to be sure.
 */
export function SpacesStrip({ profile, isMe }: { profile: Profile; isMe: boolean }) {
  const forums = profile.forums ?? [];
  const circles = (profile.circles ?? []).filter((c) => isMe || c.visibility === "public");
  if (!forums.length && !circles.length) return null;
  return (
    <section className="pf-spaces" aria-label={isMe ? "Your forooms and circles" : "Their forooms and circles"}>
      <h2 className="pf-section-title">{isMe ? "your forooms & circles" : "forooms & circles"}</h2>
      <div className="pf-strip">
        {forums.map((f) => {
          const art = f.avatarUrl ?? f.coverUrl;
          const tag = f.role === "owner" ? "★ super mod" : f.role === "moderator" ? "mod" : "foroom";
          return (
            <Link key={`f:${f.id}`} href={`/forums/${f.id}`} className="pf-space" aria-label={`${f.name}${f.role === "owner" ? ", super moderator" : f.role === "moderator" ? ", moderator" : ""}`}>
              <span className="pf-space__art" style={art ? undefined : { backgroundImage: `url(${cardFor({ id: f.id }).image})` }}>
                {art ? (
                  // eslint-disable-next-line @next/next/no-img-element -- foroom art on our own CDN
                  <img src={art} alt="" loading="lazy" />
                ) : (
                  <>
                    <span className="pf-space__wash" />
                    <span className="pf-space__letter">{f.name.trim().charAt(0).toLowerCase()}</span>
                  </>
                )}
              </span>
              <span className="pf-space__name">{f.name}</span>
              <span className={`pf-space__tag ${f.role && f.role !== "member" ? "is-mod" : ""}`}>{tag}</span>
            </Link>
          );
        })}
        {circles.map((c) => (
          <Link key={`c:${c.id}`} href={`/circles/${c.id}`} className="pf-space" aria-label={`Circle ${c.name}`}>
            <span className="pf-space__art pf-space__art--circle" style={{ backgroundImage: `url(${cardFor({ id: c.id }).image})` }}>
              <span className="pf-space__wash" />
              <span className="pf-space__letter">{c.name.trim().charAt(0).toLowerCase()}</span>
              <span className="pf-space__badge">
                <CircleIcon size={13} />
              </span>
            </span>
            <span className="pf-space__name">{c.name}</span>
            <span className="pf-space__tag">{c.visibility === "public" ? "public circle" : "circle"}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
