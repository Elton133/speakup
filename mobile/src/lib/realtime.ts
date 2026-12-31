import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { API_URL, readTokens } from "@/lib/api-client";
import { DEV_BYPASS } from "@/dev/bypass";
import { fk, type ChannelMessage } from "@/api/forums";

/**
 * The live connection (Socket.IO at `/realtime` on the API server). One
 * socket for the whole app, opened lazily by the first screen that needs it.
 * The access token is read on every (re)connect, so a refreshed token is
 * picked up without restarting anything.
 *
 * In dev-bypass mode there is no server: nothing connects, and screens fall
 * back to the polling they already do.
 */
let socket: Socket | null = null;

export function getSocket() {
  if (DEV_BYPASS) return null;
  socket ??= io(API_URL, {
    path: "/realtime",
    transports: ["websocket"],
    auth: (cb) => {
      readTokens()
        .then((t) => cb({ token: t?.accessToken }))
        .catch(() => cb({}));
    },
  });
  return socket;
}

/** On sign-out: the next sign-in connects as the new account. */
export function closeSocket() {
  socket?.close();
  socket = null;
}

type MessagePage = { messages: ChannelMessage[]; nextCursor: string | null };

/**
 * Live updates for one forum channel: new and deleted messages go straight
 * into the message cache, and `typing` lists who is typing right now.
 * `notifyTyping` is throttled to one event every 3 seconds.
 */
export function useLiveChannel(forumId: string | undefined, channelId: string | undefined) {
  const client = useQueryClient();
  const [typing, setTyping] = useState<string[]>([]);
  const [live, setLive] = useState(false);
  const lastTyping = useRef(0);
  const room = forumId && channelId ? `channel:${forumId}:${channelId}` : null;

  useEffect(() => {
    const s = getSocket();
    if (!s || !room || !forumId || !channelId) return;
    const key = fk.messages(forumId, channelId);

    const join = () => s.emit("join", { room }, (ok: boolean) => setLive(ok));
    const onMessage = (message: ChannelMessage) => {
      if (message.channelId !== channelId) return;
      client.setQueryData<{ pages: MessagePage[]; pageParams: unknown[] }>(key, (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page, i) =>
                i === 0 ? { ...page, messages: [message, ...page.messages.filter((m) => m.id !== message.id)] } : page,
              ),
            }
          : data,
      );
      // Whoever just sent has stopped typing.
      setTyping((names) => names.filter((n) => n !== message.author.displayName));
    };
    const onDeleted = ({ id }: { id: string }) =>
      client.setQueryData<{ pages: MessagePage[]; pageParams: unknown[] }>(key, (data) =>
        data ? { ...data, pages: data.pages.map((p) => ({ ...p, messages: p.messages.filter((m) => m.id !== id) })) } : data,
      );
    let clear: ReturnType<typeof setTimeout> | null = null;
    const onTyping = (payload: { room: string; names: string[] }) => {
      if (payload.room !== room) return;
      setTyping(payload.names);
      if (clear) clearTimeout(clear);
      clear = setTimeout(() => setTyping([]), 6000);
    };
    const onDisconnect = () => setLive(false);

    if (s.connected) join();
    s.on("connect", join);
    s.on("disconnect", onDisconnect);
    s.on("message", onMessage);
    s.on("message_deleted", onDeleted);
    s.on("typing", onTyping);
    return () => {
      s.emit("leave", { room });
      s.off("connect", join);
      s.off("disconnect", onDisconnect);
      s.off("message", onMessage);
      s.off("message_deleted", onDeleted);
      s.off("typing", onTyping);
      if (clear) clearTimeout(clear);
    };
  }, [room, forumId, channelId, client]);

  function notifyTyping() {
    const s = getSocket();
    if (!s || !room || Date.now() - lastTyping.current < 3000) return;
    lastTyping.current = Date.now();
    s.emit("typing", { room });
  }

  return { typing, live, notifyTyping };
}

/**
 * Live updates for a DM ("dm:<roomId>") or circle ("circle:<circleId>"):
 * new messages and tapbacks refresh the cached chat at once (the 8-second
 * poll stays as a fallback), unsent messages disappear, and `typing` lists
 * who's typing. `notifyTyping` sends at most one event every 3 seconds.
 */
export function useLiveChat(kind: "dm" | "circle", id: string | undefined, key: readonly unknown[], myName?: string) {
  const client = useQueryClient();
  const [typing, setTyping] = useState<string[]>([]);
  const lastTyping = useRef(0);
  const room = id ? `${kind}:${id}` : null;
  const keyString = JSON.stringify(key);

  useEffect(() => {
    const s = getSocket();
    if (!s || !room) return;
    const queryKey = JSON.parse(keyString) as unknown[];
    const events = kind === "dm" ? { message: "dm_message", deleted: "dm_message_deleted", reaction: "dm_reaction" } : { message: "circle_message", deleted: "circle_message_deleted", reaction: "circle_reaction" };
    const join = () => s.emit("join", { room });
    let refetch: ReturnType<typeof setTimeout> | null = null;
    // A burst of messages or tapbacks becomes one refetch.
    const refresh = () => {
      if (refetch) clearTimeout(refetch);
      refetch = setTimeout(() => void client.invalidateQueries({ queryKey }), 150);
    };
    const onMessage = (m: { author?: { displayName?: string } }) => {
      refresh();
      const name = m.author?.displayName;
      setTyping((names) => (kind === "dm" ? [] : names.filter((n) => n !== name)));
    };
    const onDeleted = ({ id: messageId }: { id: string }) =>
      client.setQueryData<{ pages: { messages: { id: string }[] }[]; pageParams: unknown[] }>(queryKey, (data) =>
        data ? { ...data, pages: data.pages.map((p) => ({ ...p, messages: p.messages.filter((m) => m.id !== messageId) })) } : data,
      );
    let clear: ReturnType<typeof setTimeout> | null = null;
    const onTyping = (payload: { room: string; names: string[] }) => {
      if (payload.room !== room) return;
      setTyping(payload.names.filter((n) => n !== myName));
      if (clear) clearTimeout(clear);
      clear = setTimeout(() => setTyping([]), 6000);
    };

    if (s.connected) join();
    s.on("connect", join);
    s.on(events.message, onMessage);
    s.on(events.deleted, onDeleted);
    s.on(events.reaction, refresh);
    s.on("typing", onTyping);
    // The circle itself changed (name, privacy, people, roles): refetch it and the list.
    const onCircle = ({ id: circleId }: { id: string }) => {
      void client.invalidateQueries({ queryKey: ["circles", "detail", circleId] });
      void client.invalidateQueries({ queryKey: ["circles"], exact: true });
    };
    if (kind === "circle") s.on("circle_updated", onCircle);
    return () => {
      s.off("circle_updated", onCircle);
      s.emit("leave", { room });
      s.off("connect", join);
      s.off(events.message, onMessage);
      s.off(events.deleted, onDeleted);
      s.off(events.reaction, refresh);
      s.off("typing", onTyping);
      if (clear) clearTimeout(clear);
      if (refetch) clearTimeout(refetch);
    };
  }, [room, kind, keyString, client, myName]);

  function notifyTyping() {
    const s = getSocket();
    if (!s || !room || Date.now() - lastTyping.current < 3000) return;
    lastTyping.current = Date.now();
    s.emit("typing", { room });
  }

  return { typing, notifyTyping };
}
