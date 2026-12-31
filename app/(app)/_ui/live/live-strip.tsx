"use client";

import Link from "next/link";
import { useLiveRooms, type LiveRoom } from "../../../lib/live";
import { Face } from "./live-bits";
import "./live.css";

/**
 * Rooms live right now. A row of cards that scrolls sideways (Home), or a
 * column (`stacked`, the sidebar). Nothing at all when none are, and for
 * under-18s (the server sends them none).
 */
export function LiveStrip({ stacked = false, title }: { stacked?: boolean; title?: string }) {
  const rooms = useLiveRooms();
  const list = rooms.data ?? [];
  if (!list.length) return null;
  return (
    <section className={`lv-strip ${stacked ? "lv-strip--stacked" : ""}`} aria-label="Live now">
      {title ? <h2 className="lv-strip__title">{title}</h2> : null}
      <div className="lv-strip__row">
        {list.map((room) => (
          <LiveCard key={room.id} room={room} />
        ))}
      </div>
    </section>
  );
}

function LiveCard({ room }: { room: LiveRoom }) {
  const faces = [room.host, ...room.speakers].filter((a, i, all) => a && all.findIndex((b) => b?.id === a.id) === i).slice(0, 4);
  return (
    <Link
      href={`/live/${room.id}`}
      className="lv-card"
      aria-label={`Live: ${room.title}, hosted by ${room.host?.displayName ?? "someone"}, ${room.listening} in the room`}
    >
      <span className="lv-tag">
        <span className="lv-dot" aria-hidden="true" />
        live{room.topic ? ` · ${room.topic.toLowerCase()}` : ""}
      </span>
      <strong className="lv-card__title">{room.title}</strong>
      {room.forum && room.channel ? (
        <span className="lv-card__place">
          {room.forum.name} · #{room.channel.name}
        </span>
      ) : room.circle ? (
        <span className="lv-card__place">{room.circle.name} · circle</span>
      ) : null}
      <span className="lv-card__foot">
        <span className="lv-card__faces">
          {faces.map((f) => (
            <Face key={f!.id} name={f!.displayName} url={f!.avatarUrl} color={f!.avatarColor} size={26} radius={9} />
          ))}
        </span>
        <span className="lv-card__count">{room.listening} in the room</span>
      </span>
    </Link>
  );
}
