"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "../../../lib/forooms-api";
import { isAdult, useLiveRooms, type LiveRoom } from "../../../lib/live";
import { LiveIcon } from "../icons";
import { Face } from "./live-bits";
import { GoLiveSheet } from "./go-live-sheet";
import "./live.css";

/** A live happening now: its title, who's hosting, how many are in, and a way in. */
export function LiveNowCard({ room }: { room: LiveRoom }) {
  return (
    <Link
      href={`/live/${room.id}`}
      className="lv-now"
      aria-label={`Live now: ${room.title}, hosted by ${room.host?.displayName ?? "someone"}, ${room.listening} in the room. Join`}
    >
      <span className="lv-now__body">
        <span className="lv-tag">
          <span className="lv-dot" aria-hidden="true" />
          live now{room.channel ? ` · #${room.channel.name}` : ""}
        </span>
        <strong className="lv-now__title">{room.title}</strong>
        <span className="lv-now__meta">
          {room.host ? <Face name={room.host.displayName} url={room.host.avatarUrl} color={room.host.avatarColor} size={20} radius={7} /> : null}
          {room.host ? `${room.host.displayName.split(" ")[0]} · ` : ""}
          {room.listening} in the room
        </span>
      </span>
      <span className="lv-pill lv-pill--white lv-pill--sm">join</span>
    </Link>
  );
}

/**
 * The live part of a foroom room: the live that's on in it, or (for members
 * who are adults) a way to start one.
 */
export function RoomLive({ forumId, forumName, channelId, roomName, member }: { forumId: string; forumName: string; channelId: string; roomName: string; member: boolean }) {
  const session = useSession();
  const lives = useLiveRooms(forumId);
  const [starting, setStarting] = useState(false);
  if (!isAdult(session.user?.ageGroup)) return null;
  const here = lives.data?.find((l) => l.channel?.id === channelId);
  if (here)
    return (
      <div className="lv-roomlive">
        <LiveNowCard room={here} />
      </div>
    );
  if (!member) return null;
  return (
    <div className="lv-roomlive">
      <button type="button" className="lv-start" onClick={() => setStarting(true)} aria-label={`Go live in ${roomName}`}>
        <LiveIcon size={20} />
        go live in this room
      </button>
      <GoLiveSheet open={starting} onClose={() => setStarting(false)} place={{ forumId, channelId, forumName, roomName }} />
    </div>
  );
}
