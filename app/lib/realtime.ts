"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { API_URL, getAccessToken } from "./forooms-api";
import type { Author, ChannelMessage, MessageMedia, MessageReaction } from "./types";

/** One live connection for the tab (Socket.IO at /realtime). Signed-in only. */
let socket: Socket | null = null;
function getSocket() {
  socket ??= io(API_URL, {
    path: "/realtime",
    transports: ["websocket"],
    auth: (cb) => {
      getAccessToken()
        .then((token) => cb({ token }))
        .catch(() => cb({}));
    },
  });
  return socket;
}

/** Puts a live message at the bottom of a chat's cache (the top of its first page). */
function prepend<M extends { id: string }>(client: QueryClient, key: readonly unknown[], m: M) {
  client.setQueryData<InfiniteData<{ messages: M[] }>>(key, (d) =>
    d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [m, ...p.messages.filter((x) => x.id !== m.id)] } : p)) } : d,
  );
}

/** Takes a removed message out of a chat's cache. */
function drop(client: QueryClient, key: readonly unknown[], id: string) {
  client.setQueryData<InfiniteData<{ messages: { id: string }[] }>>(key, (d) =>
    d ? { ...d, pages: d.pages.map((p) => ({ ...p, messages: p.messages.filter((x) => x.id !== id) })) } : d,
  );
}

/**
 * Tapback events carry only the message id (the counts and "mine" differ
 * per viewer), so the chat refetches. Batched: a burst of tapbacks is one
 * refetch.
 */
function refetchSoon(client: QueryClient, key: readonly unknown[]) {
  let t: ReturnType<typeof setTimeout> | undefined;
  return {
    run: () => {
      clearTimeout(t);
      t = setTimeout(() => void client.invalidateQueries({ queryKey: key }), 400);
    },
    cancel: () => clearTimeout(t),
  };
}

/** Live messages, tapbacks, deletes, room edits and typing for one forum channel, written into the query cache. */
export function useLiveChannel(key: readonly unknown[], forumId: string, channelId: string | null, enabled: boolean) {
  const client = useQueryClient();
  const [typing, setTyping] = useState<string[]>([]);
  const last = useRef(0);
  const room = channelId ? `channel:${forumId}:${channelId}` : null;

  useEffect(() => {
    if (!enabled || !room) return;
    const s = getSocket();
    const join = () => s.emit("join", { room });
    const onMessage = (m: ChannelMessage) => {
      if (m.channelId !== channelId) return;
      prepend(client, key, m);
      setTyping((names) => names.filter((n) => n !== m.author.displayName));
    };
    const onDeleted = ({ id }: { id: string }) => drop(client, key, id);
    const reactions = refetchSoon(client, key);
    // The host or a moderator changed the room (name, topic, access, pin): refetch the foroom.
    const onRoomEdited = (p: { id: string }) => {
      if (p.id === channelId) void client.invalidateQueries({ queryKey: ["forum", forumId] });
    };
    let clear: ReturnType<typeof setTimeout> | undefined;
    const onTyping = (p: { room: string; names: string[] }) => {
      if (p.room !== room) return;
      setTyping(p.names);
      clearTimeout(clear);
      clear = setTimeout(() => setTyping([]), 6000);
    };
    if (s.connected) join();
    s.on("connect", join);
    s.on("message", onMessage);
    s.on("message_deleted", onDeleted);
    s.on("channel_updated", onRoomEdited);
    s.on("reaction", reactions.run);
    s.on("typing", onTyping);
    return () => {
      s.emit("leave", { room });
      s.off("connect", join);
      s.off("message", onMessage);
      s.off("message_deleted", onDeleted);
      s.off("channel_updated", onRoomEdited);
      s.off("reaction", reactions.run);
      s.off("typing", onTyping);
      clearTimeout(clear);
      reactions.cancel();
    };
  }, [enabled, room, forumId, channelId, client, key]);

  return {
    typing,
    notifyTyping() {
      if (!enabled || !room || Date.now() - last.current < 3000) return;
      last.current = Date.now();
      getSocket().emit("typing", { room });
    },
  };
}

/**
 * Who's typing in a circle or DM, and a way to say you are (at most every
 * 3s). The server relays it only to people already in that socket room.
 */
function useTyping(room: string, enabled: boolean, meName?: string) {
  const [typing, setTyping] = useState<string[]>([]);
  const last = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    const s = getSocket();
    let clear: ReturnType<typeof setTimeout> | undefined;
    const onTyping = (p: { room: string; names: string[] }) => {
      if (p.room !== room) return;
      setTyping(p.names.filter((n) => n !== meName));
      clearTimeout(clear);
      clear = setTimeout(() => setTyping([]), 6000);
    };
    s.on("typing", onTyping);
    return () => {
      s.off("typing", onTyping);
      clearTimeout(clear);
    };
  }, [enabled, room, meName]);
  return {
    typing,
    /** Clears a name once their message lands. */
    clearTyping: (name: string) => setTyping((names) => (name === "*" ? [] : names.filter((n) => n !== name))),
    notifyTyping() {
      if (!enabled || Date.now() - last.current < 3000) return;
      last.current = Date.now();
      getSocket().emit("typing", { room });
    },
  };
}

export type CircleMessage = {
  id: string;
  circleId: string;
  author: Author;
  body: string;
  media?: MessageMedia | null;
  reactions?: MessageReaction[];
  createdAt: string;
  held?: boolean;
};

/** Live messages, tapbacks, removals and typing for one circle (members only; the server checks). */
export function useLiveCircle(key: readonly unknown[], circleId: string, enabled: boolean, meName?: string) {
  const client = useQueryClient();
  const typing = useTyping(`circle:${circleId}`, enabled, meName);
  const { clearTyping } = typing;
  useEffect(() => {
    if (!enabled) return;
    const s = getSocket();
    const room = `circle:${circleId}`;
    const join = () => s.emit("join", { room });
    const onMessage = (m: CircleMessage) => {
      if (m.circleId !== circleId) return;
      prepend(client, key, m);
      clearTyping(m.author.displayName);
    };
    const onDeleted = ({ id }: { id: string }) => drop(client, key, id);
    const reactions = refetchSoon(client, key);
    // The circle itself changed (name, privacy, people, roles): refetch it and the list.
    const onUpdated = (p: { id: string }) => {
      if (p.id !== circleId) return;
      void client.invalidateQueries({ queryKey: ["circle", circleId] });
      void client.invalidateQueries({ queryKey: ["circles"] });
    };
    if (s.connected) join();
    s.on("connect", join);
    s.on("circle_updated", onUpdated);
    s.on("circle_message", onMessage);
    s.on("circle_message_deleted", onDeleted);
    s.on("circle_reaction", reactions.run);
    return () => {
      s.emit("leave", { room });
      s.off("connect", join);
      s.off("circle_updated", onUpdated);
      s.off("circle_message", onMessage);
      s.off("circle_message_deleted", onDeleted);
      s.off("circle_reaction", reactions.run);
      reactions.cancel();
    };
    // clearTyping only touches state; leaving it out keeps the room joined once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, circleId, client, key]);
  return { typing: typing.typing, notifyTyping: typing.notifyTyping };
}

export type DmMessage = {
  id: string;
  roomId: string;
  authorId: string;
  body: string;
  media?: MessageMedia | null;
  reactions?: MessageReaction[];
  createdAt: string;
  held?: boolean;
};

/** Live messages, tapbacks, removals and typing for one DM (participants only; the server checks). */
export function useLiveRoom(key: readonly unknown[], roomId: string, meId: string | undefined, meName?: string) {
  const client = useQueryClient();
  const typing = useTyping(`dm:${roomId}`, Boolean(meId), meName);
  const { clearTyping } = typing;
  useEffect(() => {
    if (!meId) return;
    const s = getSocket();
    const room = `dm:${roomId}`;
    const join = () => s.emit("join", { room });
    const onMessage = (m: DmMessage) => {
      if (m.roomId !== roomId) return;
      prepend(client, key, { ...m, fromMe: m.authorId === meId });
      // In a DM, whoever's typing is the other person.
      if (m.authorId !== meId) clearTyping("*");
    };
    const onDeleted = ({ id }: { id: string }) => drop(client, key, id);
    const reactions = refetchSoon(client, key);
    if (s.connected) join();
    s.on("connect", join);
    s.on("dm_message", onMessage);
    s.on("dm_message_deleted", onDeleted);
    s.on("dm_reaction", reactions.run);
    return () => {
      s.emit("leave", { room });
      s.off("connect", join);
      s.off("dm_message", onMessage);
      s.off("dm_message_deleted", onDeleted);
      s.off("dm_reaction", reactions.run);
      reactions.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, meId, client, key]);
  return { typing: typing.typing, notifyTyping: typing.notifyTyping };
}
