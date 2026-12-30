"use client";

import Link from "next/link";
import { useBusyRooms } from "../../../lib/home";
import "./home.css";

/**
 * Foroom rooms busy right now (GET /forums/rooms/live), as small pills that
 * scroll sideways: the foroom's picture, the room, and how many are in it.
 * Nothing when it's quiet.
 */
export function BusyRooms({ title = "busy in forooms" }: { title?: string }) {
  const rooms = useBusyRooms();
  const list = (rooms.data ?? []).slice(0, 10);
  if (!list.length) return null;
  return (
    <section className="hm-section" aria-label="Busy foroom rooms">
      <h2 className="hm-section__title">{title}</h2>
      <div className="hm-rooms">
        {list.map((r) => (
          <Link key={r.id} href={`/forums/${r.forum.id}?room=${r.id}`} className="hm-room" aria-label={`${r.forum.name}, #${r.name}${r.here ? `, ${r.here} here now` : ""}`}>
            <span className="hm-room__pic" aria-hidden="true">
              {r.forum.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- foroom pictures on our own CDN
                <img src={r.forum.avatarUrl} alt="" />
              ) : (
                r.forum.name.trim().charAt(0).toUpperCase()
              )}
            </span>
            <span className="hm-room__text">
              <strong>#{r.name}</strong>
              <span>
                {r.here ? <span className="hm-room__here">{r.here} here · </span> : null}
                {r.forum.name}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
