import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { useAudioPlayer, type AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { usePathname } from "expo-router";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { getSocket } from "@/lib/realtime";
import { useLive } from "@/live/session";

/**
 * In-app sounds: a soft chime when something happens while Forooms is open
 * and in front. The server already tells this phone about every notification
 * over the socket (`notification`); this picks the sound for it.
 *
 *   message  a new message in a DM or circle
 *   live     someone you follow (or your circle) went live, or a seat opened
 *   ping     a reply, a mention, an invite, someone joining your foroom
 *
 * Quiet on purpose for likes, reactions and follows (they'd never stop), for
 * the chat you're already reading, for a DM or circle you muted (`quiet`), and while you're in a live (it would go
 * out over your mic). One sound at most every couple of seconds. People can
 * turn them off in notification settings.
 */
type Sound = "message" | "live" | "ping";

const SOUND_FOR: Record<string, Sound> = {
  room_message: "message",
  circle_message: "message",
  live_started: "live",
  live_seat: "live",
  reply: "ping",
  mention: "ping",
  forum_invite: "ping",
  circle_invite: "ping",
  forum_join: "ping",
  forum_role: "ping",
};

const GAP_MS = 2500;

/* eslint-disable @typescript-eslint/no-require-imports */
const SOURCES: Record<Sound, number> = {
  message: require("@/assets/sounds/message.m4a"),
  live: require("@/assets/sounds/live.m4a"),
  ping: require("@/assets/sounds/ping.m4a"),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/* ------------------------------------------------- the on/off choice ---- */

const KEY = "forooms.inAppSounds";
let enabled = true;
const listeners = new Set<() => void>();
AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v === "off") {
      enabled = false;
      listeners.forEach((l) => l());
    }
  })
  .catch(() => undefined);

export function setInAppSounds(on: boolean) {
  enabled = on;
  listeners.forEach((l) => l());
  void AsyncStorage.setItem(KEY, on ? "on" : "off").catch(() => undefined);
}

/** Whether in-app sounds are on (for the switch in notification settings). */
export function useInAppSounds() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => enabled,
  );
}

/* ---------------------------------------------------------- the player ---- */

/** Mounted once, for signed-in accounts in the main app. */
export function InAppSounds() {
  const client = useQueryClient();
  const live = useLive();
  const pathname = usePathname();
  const players: Record<Sound, AudioPlayer> = {
    message: useAudioPlayer(SOURCES.message),
    live: useAudioPlayer(SOURCES.live),
    ping: useAudioPlayer(SOURCES.ping),
  };
  const inLive = live.status === "live" || live.status === "connecting";
  // Read inside the socket handler without re-subscribing on every change.
  const state = useRef({ pathname, inLive, players, last: 0 });
  useEffect(() => {
    state.current.pathname = pathname;
    state.current.inLive = inLive;
    state.current.players = players;
  });

  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const onNotification = (n: { type?: string; channelId?: string | null; liveId?: string | null; quiet?: boolean }) => {
      // The bell's count and the list catch up whether or not a sound plays.
      void client.invalidateQueries({ queryKey: ["notifications"], predicate: (q) => q.queryKey[1] !== "prefs" });
      const sound = n.type ? SOUND_FOR[n.type] : undefined;
      const now = Date.now();
      const st = state.current;
      if (!sound || n.quiet || !enabled || AppState.currentState !== "active" || st.inLive) return;
      // Already looking at it: the chat updates on its own.
      if (n.channelId && st.pathname.includes(n.channelId)) return;
      if (n.liveId && st.pathname.includes(n.liveId)) return;
      if (now - st.last < GAP_MS) return;
      st.last = now;
      const player = st.players[sound];
      try {
        player.volume = sound === "live" ? 0.7 : 0.55;
        void player.seekTo(0);
        player.play();
      } catch {
        // A sound is a nicety; never let it break anything.
      }
      Haptics.impactAsync(sound === "live" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    };
    s.on("notification", onNotification);
    return () => {
      s.off("notification", onNotification);
    };
  }, [client]);

  return null;
}
