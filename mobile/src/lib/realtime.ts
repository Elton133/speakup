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
