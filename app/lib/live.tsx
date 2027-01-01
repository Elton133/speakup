"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Participant, RemoteTrack, Room as LKRoom } from "livekit-client";
import { ApiError, api, useSession } from "./forooms-api";
import type { Author } from "./types";
import { useToast } from "../(app)/_ui/motion";

/**
 * Live audio rooms on the website, in step with the phone app
 * (mobile/src/live/session.tsx, server: modules/live).
 *
 * The one live room you're in is kept above every page of the web app, so
 * the audio carries on while you browse (the mini bar brings you back). It
 * wraps LiveKit's browser SDK: the server hands out a token with your role's
 * permissions, this connects with it, and everyone's role and raised hand
 * arrive as participant attributes that only the server can set.
 *
 * Browsers only play sound after someone has interacted with the page. Remote
 * audio is attached to hidden <audio> elements; when the browser refuses to
 * play them (a shared link opened straight into a room, say) `audioBlocked`
 * turns true and the room shows a "tap to hear the room" button, whose click
 * is the gesture `startAudio` needs.
 */

/* --------------------------------------------------------------- types ---- */

export type LiveRole = "host" | "speaker" | "listener";

export type LiveRoom = {
  id: string;
  title: string;
  topic: string | null;
  host: Author | null;
  speakers: Author[];
  /** People connected right now (host and speakers included). */
  listening: number;
  startedAt: string;
  /** Your role in it. */
  role: LiveRole;
  /** How many can listen at once (the host, speakers and moderators always get in). */
  capacity?: number;
  /** How many asked for a seat while it was full. */
  waiting?: number;
  /** The foroom and room it's in, when it's in one. `member`: whether you're in that foroom. */
  forum?: { id: string; name: string; avatarUrl: string | null; coverUrl: string | null; member?: boolean } | null;
  channel?: { id: string; name: string } | null;
  /** The circle it belongs to, when it's a circle's private live. */
  circle?: { id: string; name: string } | null;
  /** You can run it: the host, a moderator of its foroom, or an admin of its circle. Sent on join. */
  manages?: boolean;
};

/** Where a live starts: on its own, or in a foroom's room. */
export type LivePlace = { forumId: string; channelId: string; forumName: string; roomName: string };

/** The sizes a host can pick for a room (the server allows 10–500; 50 is the default). */
export const LIVE_CAPACITIES = [25, 50, 100, 200, 500] as const;
export const DEFAULT_CAPACITY = 50;

/** What starting a live takes. A circle's live is for the circle only and always fits it. */
export type LiveStart = { title: string; topic?: string | null; forumId?: string; channelId?: string; circleId?: string; capacity?: number };

/** The room was full when you tried to join it. */
export type LiveFull = { id: string; capacity: number; asked: boolean };

export type LiveJoin = { url: string; token: string; role: LiveRole };

/** A line in a room's chat. */
export type LiveChat = { id: string; body: string; at: string; author: Author };

/** The reactions anyone can send (kept in step with the server's LIVE_REACTIONS). */
export const LIVE_REACTIONS = ["❤️", "😂", "👏", "🔥", "💯", "🙌", "👀", "🙏"] as const;
export type LiveReaction = (typeof LIVE_REACTIONS)[number];

export const liveKeys = {
  all: ["live"] as const,
  forum: (id: string) => ["live", "forum", id] as const,
  circle: (id: string) => ["live", "circle", id] as const,
};

/** Live rooms are for adults for now (the server enforces it; this only hides the ways in). */
export const isAdult = (ageGroup?: string) => ageGroup === "adults" || ageGroup === "young_adults";

/** Rooms live now (one foroom's, with `forumId`). Empty for under-18s and when the server has no LiveKit. */
export function useLiveRooms(forumId?: string) {
  const session = useSession();
  return useQuery({
    queryKey: forumId ? liveKeys.forum(forumId) : liveKeys.all,
    enabled: session.status === "signedIn" && isAdult(session.user?.ageGroup),
    queryFn: () => api<{ rooms: LiveRoom[] }>(forumId ? `/live?forumId=${encodeURIComponent(forumId)}` : "/live"),
    select: (d) => d.rooms,
    refetchInterval: 20_000,
  });
}

/** A circle's live, if it has one on (members only; the server checks). */
export function useCircleLive(circleId: string, enabled: boolean) {
  const session = useSession();
  return useQuery({
    queryKey: liveKeys.circle(circleId),
    enabled: enabled && Boolean(circleId) && session.status === "signedIn" && isAdult(session.user?.ageGroup),
    queryFn: () => api<{ rooms: LiveRoom[] }>(`/live?circleId=${encodeURIComponent(circleId)}`),
    select: (d) => d.rooms.find((r) => r.circle?.id === circleId) ?? null,
    refetchInterval: 20_000,
  });
}

const liveApi = {
  create: (input: LiveStart) =>
    api<{ room: LiveRoom; join: LiveJoin }>("/live", { method: "POST", json: input }),
  join: (id: string) => api<{ room: LiveRoom; join: LiveJoin }>(`/live/${id}/join`, { method: "POST" }),
  hand: (id: string, up: boolean) => api(`/live/${id}/hand`, { method: "POST", json: { up } }),
  speaker: (id: string, userId: string, speaker: boolean) => api(`/live/${id}/speakers`, { method: "POST", json: { userId, speaker } }),
  remove: (id: string, userId: string) => api(`/live/${id}/remove`, { method: "POST", json: { userId } }),
  /** Host or mods turn someone's mic off; they can turn it back on themselves. */
  mute: (id: string, userId: string) => api(`/live/${id}/mute`, { method: "POST", json: { userId } }),
  end: (id: string) => api(`/live/${id}/end`, { method: "POST" }),
  chat: (id: string) => api<{ messages: LiveChat[] }>(`/live/${id}/chat`),
  say: (id: string, body: string) => api<{ message: LiveChat }>(`/live/${id}/chat`, { method: "POST", json: { body } }),
  react: (id: string, emoji: LiveReaction) => api(`/live/${id}/react`, { method: "POST", json: { emoji } }),
  seat: (id: string) => api(`/live/${id}/seat`, { method: "POST" }),
  capacity: (id: string, capacity: number) => api<{ capacity: number }>(`/live/${id}/capacity`, { method: "POST", json: { capacity } }),
};

/** A plain sentence for a failed call. */
function errorText(e: unknown) {
  if (e instanceof ApiError) return e.code === "live_unavailable" ? "Live rooms are switched off right now. Try again later." : e.message;
  return e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.";
}

/* ---------------------------------------------------------- the session ---- */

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
export type EndReason = "left" | "ended" | "removed" | "error";

/** A reaction on its way up the screen. */
export type FloatingReaction = { key: string; emoji: string; userId: string };

type LiveValue = {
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
  /** The browser is holding the room's sound back until you click something. */
  audioBlocked: boolean;
  /** Starts the room's sound. Call it from a click. */
  startAudio: () => Promise<void>;
  join: (id: string) => Promise<boolean>;
  /** Set when the last join found the room full; cleared on the next try. */
  full: LiveFull | null;
  /** Asks the people running a full room for a seat. */
  askSeat: () => Promise<void>;
  /** How many can listen in the room you're in. */
  capacity: number;
  /** How many asked for a seat (managers hear about it as it happens). */
  waiting: number;
  /** Who asked for a seat last (managers only). */
  lastAsker: string | null;
  /** The host or a moderator changes how many fit. Resolves true when it worked. */
  setCapacity: (capacity: number) => Promise<boolean>;
  /** Joins the foroom the room is in (for listeners who aren't members yet). */
  joinForum: () => Promise<boolean>;
  /** Starts a live and joins it as host. Resolves to the room to open (yours, or the one already live there), or null. */
  start: (input: LiveStart) => Promise<string | null>;
  /** You can run the room: its host, a moderator of its foroom, or an admin of its circle. */
  manages: boolean;
  leave: () => Promise<void>;
  end: () => Promise<void>;
  toggleMic: () => Promise<void>;
  setHand: (up: boolean) => Promise<void>;
  setSpeaker: (userId: string, speaker: boolean) => Promise<void>;
  remove: (userId: string) => Promise<void>;
  /** Host or mods: turn someone's mic off (they can turn it back on). */
  muteMic: (userId: string) => Promise<void>;
  /** Forget an ended room (after its summary is dismissed). */
  reset: () => void;
};

const LiveContext = createContext<LiveValue | null>(null);

type LK = typeof import("livekit-client");
let loaded: Promise<LK> | null = null;
/** Loads LiveKit on first use, in the browser only (never during server rendering). */
function livekit(): Promise<LK> {
  loaded ??= import("livekit-client").then(
    (lk) => {
      // Warnings and errors only: the debug output is a line per network event.
      lk.setLogLevel("warn");
      return lk;
    },
    (e) => {
      // A failed download (flaky network) can be tried again next time.
      loaded = null;
      throw e;
    },
  );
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
  const session = useSession();
  const toast = useToast();
  const client = useQueryClient();
  const roomRef = useRef<LKRoom | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [card, setCard] = useState<LiveRoom | null>(null);
  const [people, setPeople] = useState<LivePerson[]>([]);
  const [endReason, setEndReason] = useState<EndReason | null>(null);
  const [chat, setChat] = useState<LiveChat[]>([]);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [full, setFull] = useState<LiveFull | null>(null);
  const [capacity, setCapacityState] = useState(DEFAULT_CAPACITY);
  const [waiting, setWaiting] = useState(0);
  const [lastAsker, setLastAsker] = useState<string | null>(null);
  const reactionSeq = useRef(0);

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

  const connect = useCallback(
    async (room: LiveRoom, join: LiveJoin) => {
      const lk = await livekit();
      if (!lk.isBrowserSupported()) throw new Error("This browser can't join live rooms. Try a recent Chrome, Firefox, Safari or Edge.");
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
      // Everyone's voice plays through a hidden <audio> element of its own.
      // LiveKit tries to play each one; if the browser says no, it reports
      // it through AudioPlaybackStatusChanged below.
      lkRoom.on(E.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind !== lk.Track.Kind.Audio) return;
        const el = track.attach();
        el.hidden = true;
        el.dataset.forooms = "live";
        document.body.appendChild(el);
      });
      lkRoom.on(E.TrackUnsubscribed, (track: RemoteTrack) => {
        for (const el of track.detach()) el.remove();
      });
      lkRoom.on(E.AudioPlaybackStatusChanged, () => setAudioBlocked(!lkRoom.canPlaybackAudio));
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
          // Someone asked for a seat in the full room (sent to the host and moderators only).
          else if (topic === "seat") {
            setWaiting(Number(data.waiting) || 0);
            setLastAsker(typeof data.name === "string" ? data.name : null);
          }
          // The room's size changed (sent to everyone).
          else if (topic === "capacity") {
            if (Number(data.capacity)) setCapacityState(Number(data.capacity));
            setWaiting(Number(data.waiting) || 0);
            if (!Number(data.waiting)) setLastAsker(null);
          }
          // Someone running the room muted your mic. LiveKit has already
          // turned it off (TrackMuted refreshes the button); this says why.
          else if (topic === "muted") {
            toast("Someone running the room muted your mic. Click the mic to speak again.");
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
        setAudioBlocked(false);
        if (roomRef.current === lkRoom) roomRef.current = null;
        // LiveKit detaches tracks on disconnect; sweep up any element left behind.
        for (const el of document.querySelectorAll("audio[data-forooms='live']")) el.remove();
        void client.invalidateQueries({ queryKey: liveKeys.all });
      });

      setCard(room);
      setEndReason(null);
      setChat([]);
      setCapacityState(room.capacity ?? DEFAULT_CAPACITY);
      setWaiting(room.waiting ?? 0);
      setLastAsker(null);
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
        if (roomRef.current === lkRoom) roomRef.current = null;
        throw e;
      } finally {
        clearTimeout(timer);
      }
      setStatus("live");
      // Joining usually follows a click, so this often unlocks sound right
      // away; when it can't, the room shows "tap to hear the room".
      await lkRoom.startAudio().catch(() => undefined);
      setAudioBlocked(!lkRoom.canPlaybackAudio);
      refresh();
      // The last few chat lines, for anyone joining partway through.
      liveApi
        .chat(room.id)
        .then(({ messages }) => setChat((live) => [...messages, ...live.filter((m) => !messages.some((h) => h.id === m.id))]))
        .catch(() => undefined);
    },
    [client, float, refresh, toast],
  );

  const disconnect = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      // Quietly: this is us leaving, not the room ending.
      room.removeAllListeners();
      await room.disconnect().catch(() => undefined);
    }
    for (const el of document.querySelectorAll("audio[data-forooms='live']")) el.remove();
    setAudioBlocked(false);
  }, []);

  const join = useCallback(
    async (id: string) => {
      if (card?.id === id && status === "live") return true;
      await disconnect();
      setStatus("connecting");
      setFull(null);
      try {
        const { room, join } = await liveApi.join(id);
        await connect(room, join);
        return true;
      } catch (e) {
        setStatus("idle");
        setCard(null);
        await disconnect();
        // Full: the room page offers to ask for a seat instead of a toast.
        if (e instanceof ApiError && e.code === "live_full") {
          const d = (e.details ?? {}) as { capacity?: number; asked?: boolean };
          setFull({ id, capacity: Number(d.capacity) || DEFAULT_CAPACITY, asked: Boolean(d.asked) });
          return false;
        }
        toast(`Couldn't join the room. ${errorText(e)}`);
        return false;
      }
    },
    [card?.id, connect, disconnect, status, toast],
  );

  const start = useCallback(
    async (input: LiveStart) => {
      await disconnect();
      setStatus("connecting");
      try {
        const { room, join } = await liveApi.create(input);
        await connect(room, join);
        void client.invalidateQueries({ queryKey: liveKeys.all });
        return room.id;
      } catch (e) {
        setStatus("idle");
        setCard(null);
        await disconnect();
        // Someone's already live in that room: go to theirs.
        const existing = e instanceof ApiError && e.code === "live_exists" ? (e.details as { id?: string } | undefined)?.id : undefined;
        if (existing) {
          toast(input.circleId ? "Your circle's already live. Taking you there." : "Someone's already live here. Taking you to their room.");
          return existing;
        }
        toast(`Couldn't go live. ${errorText(e)}`);
        return null;
      }
    },
    [client, connect, disconnect, toast],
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
    if (on && !navigator.mediaDevices?.getUserMedia) {
      toast("This browser can't use a microphone here. Try a recent Chrome, Firefox, Safari or Edge.");
      return;
    }
    try {
      await room.localParticipant.setMicrophoneEnabled(on);
      // The click that turned the mic on also counts as the gesture sound needs.
      if (!room.canPlaybackAudio) await room.startAudio().catch(() => undefined);
    } catch (e) {
      const lk = await livekit();
      const failure = lk.MediaDeviceFailure.getFailure(e);
      toast(
        failure === lk.MediaDeviceFailure.PermissionDenied
          ? "Your browser blocked the microphone. Allow it for this site (the icon by the address bar), then try again."
          : failure === lk.MediaDeviceFailure.NotFound
            ? "No microphone found. Plug one in and try again."
            : failure === lk.MediaDeviceFailure.DeviceInUse
              ? "Another app is using your microphone. Close it and try again."
              : `Couldn't turn the mic on. ${errorText(e)}`,
      );
    }
    refresh();
  }, [refresh, toast]);

  const startAudio = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    await room.startAudio().catch(() => undefined);
    setAudioBlocked(!room.canPlaybackAudio);
  }, []);

  const guarded = useCallback(
    async (fn: () => Promise<unknown>, failure: string) => {
      try {
        await fn();
      } catch (e) {
        toast(`${failure}. ${errorText(e)}`);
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
        toast(`Couldn't send that. ${errorText(e)}`);
        return false;
      }
    },
    [card, toast],
  );

  const askSeat = useCallback(async () => {
    if (!full) return;
    try {
      await liveApi.seat(full.id);
      setFull((f) => (f && f.id === full.id ? { ...f, asked: true } : f));
    } catch (e) {
      toast(`Couldn't ask for a seat. ${errorText(e)}`);
    }
  }, [full, toast]);

  const setCapacity = useCallback(
    async (next: number) => {
      if (!card) return false;
      try {
        const r = await liveApi.capacity(card.id, next);
        setCapacityState(r.capacity);
        // Raising it lets everyone who asked know, and clears the list.
        if (r.capacity > capacity) {
          setWaiting(0);
          setLastAsker(null);
        }
        return true;
      } catch (e) {
        toast(`Couldn't change the room size. ${errorText(e)}`);
        return false;
      }
    },
    [capacity, card, toast],
  );

  const joinForum = useCallback(async () => {
    const forum = card?.forum;
    if (!forum) return false;
    try {
      await api(`/forums/${forum.id}/membership`, { method: "POST" });
      setCard((c) => (c?.forum ? { ...c, forum: { ...c.forum, member: true } } : c));
      void client.invalidateQueries({ queryKey: ["forum", forum.id] });
      void client.invalidateQueries({ queryKey: ["forums-mine"] });
      return true;
    } catch (e) {
      toast(`Couldn't join ${forum.name}. ${errorText(e)}`);
      return false;
    }
  }, [card?.forum, client, toast]);

  const react = useCallback(
    (emoji: LiveReaction) => {
      const room = roomRef.current;
      if (!card || !room) return;
      // Shown at once for you; everyone else gets it from the server.
      float(emoji, room.localParticipant.identity);
      void liveApi.react(card.id, emoji).catch(() => undefined);
    },
    [card, float],
  );

  const value = useMemo<LiveValue>(() => {
    const me = people.find((p) => p.me);
    return {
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
      audioBlocked,
      startAudio,
      join,
      full,
      askSeat,
      capacity,
      waiting,
      lastAsker,
      setCapacity,
      joinForum,
      start,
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
        setFull(null);
        setWaiting(0);
        setLastAsker(null);
        setPeople([]);
        setEndReason(null);
        setChat([]);
        setReactions([]);
      },
    };
  }, [askSeat, audioBlocked, capacity, card, chat, end, endReason, full, guarded, join, joinForum, lastAsker, leave, people, react, reactions, say, setCapacity, start, startAudio, status, toggleMic, waiting]);

  // Signing out (or switching accounts) leaves the room.
  const signedOut = session.status === "signedOut";
  useEffect(() => {
    if (signedOut && roomRef.current) void leave();
  }, [signedOut, leave]);

  // Closing the tab or the page unmounting (leaving the web app) hangs up.
  useEffect(() => () => void roomRef.current?.disconnect().catch(() => undefined), []);

  return <LiveContext value={value}>{children}</LiveContext>;
}

export function useLive() {
  const value = use(LiveContext);
  if (!value) throw new Error("useLive outside LiveProvider");
  return value;
}
