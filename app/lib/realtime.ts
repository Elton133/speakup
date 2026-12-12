"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { API_URL, getAccessToken } from "./forooms-api";
import type { ChannelMessage } from "./types";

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

type Page = { messages: ChannelMessage[]; nextCursor: string | null };

/** Live messages and typing for one forum channel, written into the query cache. */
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
      client.setQueryData<InfiniteData<Page>>(key, (d) =>
        d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [m, ...p.messages.filter((x) => x.id !== m.id)] } : p)) } : d,
      );
      setTyping((names) => names.filter((n) => n !== m.author.displayName));
    };
    const onDeleted = ({ id }: { id: string }) =>
      client.setQueryData<InfiniteData<Page>>(key, (d) => (d ? { ...d, pages: d.pages.map((p) => ({ ...p, messages: p.messages.filter((x) => x.id !== id) })) } : d));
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
    s.on("typing", onTyping);
    return () => {
      s.emit("leave", { room });
      s.off("connect", join);
      s.off("message", onMessage);
      s.off("message_deleted", onDeleted);
      s.off("typing", onTyping);
      clearTimeout(clear);
    };
  }, [enabled, room, channelId, client, key]);

  return {
    typing,
    notifyTyping() {
      if (!enabled || !room || Date.now() - last.current < 3000) return;
      last.current = Date.now();
      getSocket().emit("typing", { room });
    },
  };
}

type CircleMessage = { id: string; circleId: string; author: { id: string; displayName: string; handle: string; avatarUrl: string | null; avatarColor: string; bio: string }; body: string; createdAt: string; held?: boolean };
type CirclePage = { messages: CircleMessage[]; nextCursor: string | null };

/** Live messages for one circle (members only; the server checks). */
export function useLiveCircle(key: readonly unknown[], circleId: string, enabled: boolean) {
  const client = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const s = getSocket();
    const room = `circle:${circleId}`;
    const join = () => s.emit("join", { room });
    const onMessage = (m: CircleMessage) => {
      if (m.circleId !== circleId) return;
      client.setQueryData<InfiniteData<CirclePage>>(key, (d) =>
        d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [m, ...p.messages.filter((x) => x.id !== m.id)] } : p)) } : d,
      );
    };
    const onDeleted = ({ id }: { id: string }) =>
      client.setQueryData<InfiniteData<CirclePage>>(key, (d) => (d ? { ...d, pages: d.pages.map((p) => ({ ...p, messages: p.messages.filter((x) => x.id !== id) })) } : d));
    if (s.connected) join();
    s.on("connect", join);
    s.on("circle_message", onMessage);
    s.on("circle_message_deleted", onDeleted);
    return () => {
      s.emit("leave", { room });
      s.off("connect", join);
      s.off("circle_message", onMessage);
      s.off("circle_message_deleted", onDeleted);
    };
  }, [enabled, circleId, client, key]);
}

type DmMessage = { id: string; roomId: string; authorId: string; body: string; createdAt: string; held?: boolean };
type DmPage = { room: unknown; messages: (DmMessage & { fromMe: boolean })[]; nextCursor: string | null };

/** Live messages for one Room (participants only; the server checks). */
export function useLiveRoom(key: readonly unknown[], roomId: string, meId: string | undefined) {
  const client = useQueryClient();
  useEffect(() => {
    if (!meId) return;
    const s = getSocket();
    const room = `dm:${roomId}`;
    const join = () => s.emit("join", { room });
    const onMessage = (m: DmMessage) => {
      if (m.roomId !== roomId) return;
      client.setQueryData<InfiniteData<DmPage>>(key, (d) =>
        d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [{ ...m, fromMe: m.authorId === meId }, ...p.messages.filter((x) => x.id !== m.id)] } : p)) } : d,
      );
    };
    if (s.connected) join();
    s.on("connect", join);
    s.on("dm_message", onMessage);
    return () => {
      s.emit("leave", { room });
      s.off("connect", join);
      s.off("dm_message", onMessage);
    };
  }, [roomId, meId, client, key]);
}
