import { useQueryClient } from "@tanstack/react-query";
import { requestRecordingPermissionsAsync } from "expo-audio";
import * as Haptics from "expo-haptics";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Linking, NativeModules, Platform } from "react-native";
import type { Participant, Room as LKRoom } from "livekit-client";
import { liveApi, liveKeys, type LiveChat, type LiveJoin, type LiveReaction, type LiveRole, type LiveRoom, type LiveStart } from "@/api/live";
import { api } from "@/lib/api-client";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { ApiError } from "@/lib/api-client";

/** A room you tried to join that was full. `asked`: you've asked for a seat. */
export type FullRoom = { id: string; capacity: number; asked: boolean };

/**
 * The one live room you're in, kept above every screen so the audio carries
 * on while you browse (the mini bar brings you back). Wraps LiveKit: the
 * server hands out a token with your role's permissions, this connects with
 * it, and everyone's role and raised hand arrive as participant attributes
 * that only the server can set.
 *
 * LiveKit is native code. Builds made before it was added don't have it, and
 * an over-the-air update can't add it, so it's loaded only when the native
 * modules are present; otherwise `supported` is false and the app asks
 * people to update.
 */

export type LivePerson = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  avatarColor: string;
  role: LiveRole;
  /** When they raised their hand (ms), or null. */
  hand: number | null;
  speaking: boolean;
  micOn: boolean;
  me: boolean;
};

type Status = "idle" | "connecting" | "live" | "ended";
type EndReason = "left" | "ended" | "removed" | "error";

/** A reaction on its way up the screen. */
export type FloatingReaction = { key: string; emoji: string; userId: string };

type LiveValue = {
  supported: boolean;
  /** The room's chat, oldest first. */
  chat: LiveChat[];
  reactions: FloatingReaction[];
  say: (body: string) => Promise<boolean>;
  react: (emoji: LiveReaction) => void;
  status: Status;
  room: LiveRoom | null;
  role: LiveRole;
  people: LivePerson[];
  micOn: boolean;
  endReason: EndReason | null;
  join: (id: string) => Promise<boolean>;
  start: (input: LiveStart) => Promise<string | null>;
  /** Set when the last join found the room full. */
  full: FullRoom | null;
  askForSeat: () => Promise<void>;
  /** For the people running it: who's waiting for a seat, and the latest name. */
  seats: { waiting: number; latest: string | null };
  setCapacity: (capacity: number) => Promise<void>;
  /** Join the foroom this live is in (listeners who aren't members yet). */
  joinForum: () => Promise<void>;
  /** You can run the room: its host, or a moderator of its foroom. */
  manages: boolean;
  leave: () => Promise<void>;
  end: () => Promise<void>;
  toggleMic: () => Promise<void>;
  setHand: (up: boolean) => Promise<void>;
  setSpeaker: (userId: string, speaker: boolean) => Promise<void>;
  remove: (userId: string) => Promise<void>;
  /** For the people running it: turn someone's mic off (they can turn it back on). */
  muteMic: (userId: string) => Promise<void>;
  /** Forget an ended room (after its summary is dismissed). */
  reset: () => void;
};

const LiveContext = createContext<LiveValue | null>(null);

/** True when this build has LiveKit's native modules. */
export function liveSupported() {
  try {
    return Boolean(NativeModules.LKRNWebRTCModule && NativeModules.LivekitReactNativeModule);
  } catch {
    return false;
  }
}

type LK = { rn: typeof import("@livekit/react-native"); client: typeof import("livekit-client") };
let loaded: LK | null = null;
/** Loads LiveKit on first use (never at startup, so older builds never touch it). */
function livekit(): LK {
  if (loaded) return loaded;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const rn = require("@livekit/react-native") as LK["rn"];
  const client = require("livekit-client") as LK["client"];
  /* eslint-enable @typescript-eslint/no-require-imports */
  rn.registerGlobals();
  // Warnings and errors only: the debug output is a line per network event.
  client.setLogLevel("warn");
  rn.setLogLevel("warn");
  loaded = { rn, client };
  return loaded;
}

const ROLE_ORDER: Record<LiveRole, number> = { host: 0, speaker: 1, listener: 2 };

function personOf(p: Participant, me: boolean): LivePerson {
  let profile: { avatarUrl?: string | null; avatarColor?: string; handle?: string } = {};
  try {
    profile = JSON.parse(p.metadata || "{}");
  } catch {
    // Not ours; show the name only.
  }
  const role = (["host", "speaker", "listener"] as const).find((r) => r === p.attributes?.role) ?? "listener";
  const hand = p.attributes?.hand ? Number(p.attributes.hand) || null : null;
  return {
    id: p.identity,
    name: p.name || profile.handle || "someone",
    handle: profile.handle ?? "",
    avatarUrl: profile.avatarUrl ?? null,
    avatarColor: profile.avatarColor ?? "#262626",
    role,
    hand: role === "listener" ? hand : null,
    speaking: p.isSpeaking,
    micOn: p.isMicrophoneEnabled,
    me,
  };
}

export function LiveProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const toast = useToast();
  const client = useQueryClient();
  const [supported] = useState(liveSupported);
  const roomRef = useRef<LKRoom | null>(null);
  const audioCleanup = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [card, setCard] = useState<LiveRoom | null>(null);
  const [people, setPeople] = useState<LivePerson[]>([]);
  const [endReason, setEndReason] = useState<EndReason | null>(null);
  const [chat, setChat] = useState<LiveChat[]>([]);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const reactionSeq = useRef(0);
  const [full, setFull] = useState<FullRoom | null>(null);
  const [seats, setSeats] = useState<{ waiting: number; latest: string | null }>({ waiting: 0, latest: null });

  /** Shows a reaction for a few seconds, then lets it go. */
  const float = useCallback((emoji: string, userId: string) => {
    const key = `r${reactionSeq.current++}`;
    setReactions((list) => [...list.slice(-24), { key, emoji, userId }]);
    setTimeout(() => setReactions((list) => list.filter((r) => r.key !== key)), 2600);
  }, []);

  const refresh = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    const all = [personOf(room.localParticipant, true), ...[...room.remoteParticipants.values()].map((p) => personOf(p, false))];
    all.sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || (a.hand ?? Infinity) - (b.hand ?? Infinity) || a.name.localeCompare(b.name));
    setPeople(all);
  }, []);

  const stopAudio = useCallback(async () => {
    audioCleanup.current?.();
    audioCleanup.current = null;
    if (loaded) await loaded.rn.AudioSession.stopAudioSession().catch(() => undefined);
  }, []);

  const connect = useCallback(
    async (room: LiveRoom, join: LiveJoin) => {
      const { rn, client: lk } = livekit();
      // Out loud through the speaker, like a call on speakerphone; headphones
      // and Bluetooth take over when connected.
      if (Platform.OS === "ios") audioCleanup.current = rn.setupIOSAudioManagement(true);
      await rn.AudioSession.configureAudio({
        android: { audioTypeOptions: rn.AndroidAudioTypePresets.communication },
        ios: { defaultOutput: "speaker" },
      });
      await rn.AudioSession.startAudioSession();

      const lkRoom = new lk.Room({ adaptiveStream: false, dynacast: false });
      roomRef.current = lkRoom;
      const E = lk.RoomEvent;
      for (const event of [
        E.ParticipantConnected,
        E.ParticipantDisconnected,
        E.ActiveSpeakersChanged,
        E.ParticipantAttributesChanged,
        E.TrackMuted,
        E.TrackUnmuted,
        E.TrackPublished,
        E.TrackUnpublished,
        E.LocalTrackPublished,
        E.LocalTrackUnpublished,
        E.ParticipantNameChanged,
      ] as const) {
        lkRoom.on(event, refresh);
      }
      // Moved off stage by the host: the mic goes off with the permission.
      lkRoom.on(E.ParticipantPermissionsChanged, (_prev, participant) => {
        if (participant === lkRoom.localParticipant && !participant.permissions?.canPublish) {
          void lkRoom.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
        }
        refresh();
      });
      // Chat lines and reactions, sent to the room by the server.
      lkRoom.on(E.DataReceived, (payload, _participant, _kind, topic) => {
        try {
          const data = JSON.parse(new TextDecoder().decode(payload));
          if (topic === "chat") setChat((list) => (list.some((m) => m.id === data.id) ? list : [...list.slice(-199), data as LiveChat]));
          else if (topic === "chat_removed") setChat((list) => list.filter((m) => m.id !== data.id));
          else if (topic === "react" && data.userId !== lkRoom.localParticipant.identity) float(String(data.emoji), String(data.userId));
          // Only the host and moderators get these: someone found the room full.
          else if (topic === "seat") {
            setSeats({ waiting: Number(data.waiting) || 1, latest: typeof data.name === "string" ? data.name : null });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
          } else if (topic === "capacity") {
            setCard((c) => (c ? { ...c, capacity: Number(data.capacity) || c.capacity, waiting: Number(data.waiting) || 0 } : c));
            setSeats((s) => ({ waiting: Number(data.waiting) || 0, latest: Number(data.waiting) ? s.latest : null }));
          } else if (topic === "muted") {
            // LiveKit has already turned the mic off (TrackMuted refreshes the
            // button); this just says why. Tapping the mic turns it back on.
            toast({ title: "Your mic was muted", detail: "Someone running the room muted you. Tap the mic to speak again." });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
            refresh();
          }
        } catch {
          // Not one of ours.
        }
      });
      lkRoom.on(E.Disconnected, (reason) => {
        const R = lk.DisconnectReason;
        setEndReason(
          reason === R.PARTICIPANT_REMOVED ? "removed" : reason === R.ROOM_DELETED ? "ended" : reason === R.CLIENT_INITIATED ? "left" : "error",
        );
        setStatus("ended");
        roomRef.current = null;
        void stopAudio();
        void client.invalidateQueries({ queryKey: liveKeys.all });
      });

      setCard(room);
      setEndReason(null);
      setChat([]);
      setFull(null);
      setSeats({ waiting: room.waiting ?? 0, latest: null });
      // Never wait forever: an unreachable live server (a wrong URL, a
      // blocked network) fails after 20 seconds with a clear message.
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          lkRoom.connect(join.url, join.token, { autoSubscribe: true }),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("Couldn't reach the live room. Check your connection and try again.")), 20_000);
          }),
        ]);
      } catch (e) {
        lkRoom.removeAllListeners();
        await lkRoom.disconnect().catch(() => undefined);
        roomRef.current = null;
        throw e;
      } finally {
        clearTimeout(timer);
      }
      setStatus("live");
      refresh();
      // The last few chat lines, for anyone joining partway through.
      liveApi
        .chat(room.id)
        .then(({ messages }) => setChat((live) => [...messages, ...live.filter((m) => !messages.some((h) => h.id === m.id))]))
        .catch(() => undefined);
    },
    [client, float, refresh, stopAudio, toast],
  );

  const disconnect = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) await room.disconnect().catch(() => undefined);
    await stopAudio();
  }, [stopAudio]);

  const join = useCallback(
    async (id: string) => {
      if (!supported) return false;
      if (card?.id === id && status === "live") return true;
      await disconnect();
      setStatus("connecting");
      try {
        const { room, join } = await liveApi.join(id);
        await connect(room, join);
        return true;
      } catch (e) {
        setStatus("idle");
        await disconnect();
        // Full: the screen offers to ask for a seat instead of an error.
        if (e instanceof ApiError && e.code === "live_full") {
          const d = (e.details ?? {}) as { capacity?: number; asked?: boolean };
          setFull({ id, capacity: d.capacity ?? 0, asked: Boolean(d.asked) });
          return false;
        }
        toast({ title: "Couldn't join the room", detail: errorText(e), tone: "error" });
        return false;
      }
    },
    [card?.id, connect, disconnect, status, supported, toast],
  );

  const askForSeat = useCallback(async () => {
    if (!full) return;
    try {
      await liveApi.seat(full.id);
      setFull({ ...full, asked: true });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch (e) {
      toast({ title: "Couldn't ask for a seat", detail: errorText(e), tone: "error" });
    }
  }, [full, toast]);

  const setCapacity = useCallback(
    async (capacity: number) => {
      if (!card) return;
      try {
        await liveApi.capacity(card.id, capacity);
        const raised = capacity > (card.capacity ?? 0);
        setCard((c) => (c ? { ...c, capacity, waiting: raised ? 0 : c.waiting } : c));
        if (raised) setSeats({ waiting: 0, latest: null });
        Haptics.selectionAsync().catch(() => undefined);
      } catch (e) {
        toast({ title: "Couldn't change the room size", detail: errorText(e), tone: "error" });
      }
    },
    [card, toast],
  );

  const joinForum = useCallback(async () => {
    const forum = card?.forum;
    if (!forum) return;
    try {
      await api(`/forums/${forum.id}/membership`, { method: "POST" });
      setCard((c) => (c?.forum ? { ...c, forum: { ...c.forum, member: true } } : c));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      void client.invalidateQueries({ queryKey: ["forums"] });
    } catch (e) {
      toast({ title: "Couldn't join the foroom", detail: errorText(e), tone: "error" });
    }
  }, [card?.forum, client, toast]);

  const start = useCallback(
    async (input: LiveStart) => {
      if (!supported) return null;
      await disconnect();
      setStatus("connecting");
      try {
        const { room, join } = await liveApi.create(input);
        await connect(room, join);
        void client.invalidateQueries({ queryKey: liveKeys.all });
        return room.id;
      } catch (e) {
        setStatus("idle");
        await disconnect();
        // Someone's already live in that room: go to theirs.
        const existing = e instanceof ApiError && e.code === "live_exists" ? (e.details as { id?: string } | undefined)?.id : undefined;
        if (existing) {
          toast({ title: "Someone's already live here", detail: "Taking you to their room." });
          return existing;
        }
        toast({ title: "Couldn't go live", detail: errorText(e), tone: "error" });
        return null;
      }
    },
    [client, connect, disconnect, supported, toast],
  );

  const leave = useCallback(async () => {
    await disconnect();
    setEndReason("left");
    setStatus("ended");
    void client.invalidateQueries({ queryKey: liveKeys.all });
  }, [client, disconnect]);

  const end = useCallback(async () => {
    if (card) await liveApi.end(card.id).catch(() => undefined);
    await disconnect();
    setEndReason("ended");
    setStatus("ended");
    void client.invalidateQueries({ queryKey: liveKeys.all });
  }, [card, client, disconnect]);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const on = !room.localParticipant.isMicrophoneEnabled;
    if (on) {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        toast({ title: "Microphone is off for Forooms", detail: "Turn it on in Settings to speak.", tone: "error" });
        if (!perm.canAskAgain) void Linking.openSettings();
        return;
      }
    }
    try {
      await room.localParticipant.setMicrophoneEnabled(on);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    } catch (e) {
      toast({ title: "Couldn't turn the mic on", detail: errorText(e), tone: "error" });
    }
    refresh();
  }, [refresh, toast]);

  const guarded = useCallback(
    async (fn: () => Promise<unknown>, failure: string) => {
      try {
        await fn();
        Haptics.selectionAsync().catch(() => undefined);
      } catch (e) {
        toast({ title: failure, detail: errorText(e), tone: "error" });
      }
    },
    [toast],
  );

  const say = useCallback(
    async (body: string) => {
      if (!card) return false;
      try {
        const { message } = await liveApi.say(card.id, body);
        setChat((list) => (list.some((m) => m.id === message.id) ? list : [...list.slice(-199), message]));
        return true;
      } catch (e) {
        toast({ title: "Couldn't send that", detail: errorText(e), tone: "error" });
        return false;
      }
    },
    [card, toast],
  );

  const react = useCallback(
    (emoji: LiveReaction) => {
      const room = roomRef.current;
      if (!card || !room) return;
      // Shown at once for you; everyone else gets it from the server.
      float(emoji, room.localParticipant.identity);
      Haptics.selectionAsync().catch(() => undefined);
      void liveApi.react(card.id, emoji).catch(() => undefined);
    },
    [card, float],
  );

  const value = useMemo<LiveValue>(() => {
    const me = people.find((p) => p.me);
    return {
      supported,
      chat,
      reactions,
      say,
      react,
      status,
      room: card,
      role: me?.role ?? card?.role ?? "listener",
      manages: Boolean(card?.manages) || me?.role === "host",
      people,
      micOn: Boolean(me?.micOn),
      endReason,
      join,
      start,
      full,
      askForSeat,
      seats,
      setCapacity,
      joinForum,
      leave,
      end,
      toggleMic,
      setHand: (up) => guarded(() => liveApi.hand(card!.id, up), up ? "Couldn't raise your hand" : "Couldn't lower your hand"),
      setSpeaker: (userId, speaker) => guarded(() => liveApi.speaker(card!.id, userId, speaker), "Couldn't change that"),
      remove: (userId) => guarded(() => liveApi.remove(card!.id, userId), "Couldn't remove them"),
      muteMic: (userId) => guarded(() => liveApi.mute(card!.id, userId), "Couldn't mute them"),
      reset: () => {
        setStatus("idle");
        setCard(null);
        setPeople([]);
        setEndReason(null);
        setChat([]);
        setReactions([]);
        setFull(null);
        setSeats({ waiting: 0, latest: null });
      },
    };
  }, [askForSeat, card, chat, end, endReason, full, guarded, join, joinForum, leave, people, react, reactions, say, seats, setCapacity, start, status, supported, toggleMic]);

  // Signing out (or switching accounts) leaves the room.
  const signedIn = Boolean(user);
  useEffect(() => {
    if (!signedIn && roomRef.current) void disconnect();
  }, [signedIn, disconnect]);

    return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export function useLive() {
  const value = useContext(LiveContext);
  if (!value) throw new Error("useLive outside LiveProvider");
  return value;
}
