"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useLive } from "../../../lib/live";
import { MicIcon, MicOffIcon, VolumeIcon } from "../icons";
import { spring } from "../motion";
import "./live.css";

/**
 * While you're in a live room and looking at something else: who's talking,
 * your mic, and a click back into the room. Mounted once in the web app's
 * layout; hidden on the room page itself.
 */
export function LiveMiniBar() {
  const live = useLive();
  const pathname = usePathname();
  const show = live.status === "live" && Boolean(live.room) && !pathname.startsWith("/live/");
  const room = live.room;
  const speaking = live.people.find((p) => p.speaking);
  const onStage = live.role !== "listener";

  return (
    <AnimatePresence>
      {show && room ? (
        <motion.div
          key="mini"
          className="lv-mini"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={spring}
        >
          <Link href={`/live/${room.id}`} className="lv-mini__main" aria-label={`Back to the live room: ${room.title}`}>
            <span className="lv-dot" aria-hidden="true" />
            <span className="lv-mini__text">
              <strong>{room.title}</strong>
              <small>
                {live.audioBlocked
                  ? "sound is paused"
                  : speaking
                    ? `${speaking.me ? "you're" : `${speaking.name.split(" ")[0]} is`} talking`
                    : `${live.people.length} in the room`}
              </small>
            </span>
          </Link>
          {live.audioBlocked ? (
            <button type="button" className="lv-mini__btn is-on" aria-label="Hear the room" title="Hear the room" onClick={() => void live.startAudio()}>
              <VolumeIcon size={18} />
            </button>
          ) : null}
          {onStage ? (
            <button
              type="button"
              className={`lv-mini__btn ${live.micOn ? "is-on" : ""}`}
              aria-label={live.micOn ? "Mute" : "Unmute"}
              aria-pressed={live.micOn}
              onClick={() => void live.toggleMic()}
            >
              {live.micOn ? <MicIcon size={18} /> : <MicOffIcon size={18} />}
            </button>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
