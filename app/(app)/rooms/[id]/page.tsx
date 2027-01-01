"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../../lib/forooms-api";
import { useLiveRoom, type DmMessage } from "../../../lib/realtime";
import type { Author } from "../../../lib/types";
import { Avatar } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";
import { LockGlyph, UserAddIcon } from "../../_ui/icons";
import { Chat, ChatHead, MoreMenu, type ChatLine, type ChatSend } from "../../_ui/chat/chat";
import { dropMessage, prependMessage, sendReaction } from "../../_ui/chat/cache";

type Message = DmMessage & { fromMe: boolean };
type RoomSummary = {
  id: string;
  with: Author;
  lastMessageAt: string | null;
  lastMessagePreview: string;
  lastFromMe: boolean;
  unread: boolean;
  /** They wrote first and you don't follow them: reply once you follow back. */
  request?: boolean;
  /** You wrote first and they don't follow you: it waits in their requests. */
  pending?: boolean;
  youFollow?: boolean;
  followsYou?: boolean;
  /** You muted it: no push or chime; unread still shows. */
  muted?: boolean;
};
type Page = { room: RoomSummary; seenAt: string | null; messages: Message[]; nextCursor: string | null };

/** One conversation, like the app's (mobile/src/app/rooms/[id].tsx): bubbles, tapbacks, media, live. */
export default function RoomPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const session = useSession();
  const client = useQueryClient();
  const toast = useToast();
  const key = useMemo(() => ["room-messages", id] as const, [id]);
  const messages = useInfiniteQuery({
    queryKey: key,
    enabled: session.status === "signedIn",
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page>(`/rooms/${id}/messages${pageParam ? `?cursor=${pageParam}` : ""}`),
    getNextPageParam: (l: Page) => l.nextCursor ?? undefined,
    refetchInterval: 30_000,
  });
  const live = useLiveRoom(key, id, session.user?.id, session.user?.displayName);
  // Opening the conversation marks it read on the server; refresh the dot.
  const loaded = Boolean(messages.data);
  useEffect(() => {
    if (loaded) void client.invalidateQueries({ queryKey: ["rooms"] });
  }, [loaded, client]);

  const first = messages.data?.pages[0];
  const room = first?.room;
  const them = room?.with;
  const name = (them?.displayName ?? "them").split(" ")[0];
  const lines = useMemo<ChatLine[]>(
    () =>
      (messages.data?.pages.flatMap((p) => p.messages) ?? []).map((m) => ({
        id: m.id,
        body: m.body,
        media: m.media,
        reactions: m.reactions,
        createdAt: m.createdAt,
        mine: m.fromMe,
        held: m.held,
        // You can unsend your own messages (for both of you).
        canDelete: m.fromMe,
      })),
    [messages.data],
  );

  const [note, setNote] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (input: ChatSend) => api<{ message: Message; moderation: { status: string } }>(`/rooms/${id}/messages`, { method: "POST", json: input }),
    onSuccess: (r) => {
      setNote(r.moderation.status === "held" ? "Your message will be delivered once it's been checked." : null);
      prependMessage(client, key, r.message);
      void client.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: (err) => setNote(err instanceof Error ? err.message : "Couldn't send."),
  });
  const onSend = useCallback((input: ChatSend) => send.mutateAsync(input), [send]);

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["rooms"] });
    void messages.refetch();
  };
  const follow = useMutation({
    mutationFn: (userId: string) => api(`/users/${userId}/follow`, { method: "POST" }),
    onSuccess: () => {
      toast(`You follow ${name} now. You can reply.`);
      refresh();
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't follow back."),
  });
  const block = useMutation({
    mutationFn: (userId: string) => api(`/users/${userId}/block`, { method: "POST" }),
    onSuccess: () => {
      toast(`${name} is blocked`);
      void client.invalidateQueries({ queryKey: ["rooms"] });
      router.push("/rooms");
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't block them."),
  });
  const remove = useMutation({
    mutationFn: () => api(`/rooms/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast("Chat deleted");
      void client.invalidateQueries({ queryKey: ["rooms"] });
      router.push("/rooms");
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't delete the chat."),
  });
  const mute = useMutation({
    mutationFn: (muted: boolean) => api<{ muted: boolean }>(`/rooms/${id}/mute`, { method: "POST", json: { muted } }),
    onSuccess: ({ muted }) => {
      toast(muted ? `Muted. No notifications from ${name}'s messages.` : "Unmuted");
      client.setQueryData<{ pages: Page[]; pageParams: unknown[] }>(key, (d) =>
        d ? { ...d, pages: d.pages.map((p) => ({ ...p, room: { ...p.room, muted } })) } : d,
      );
      void client.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: (e) => toast(e instanceof Error ? e.message : "That didn't work."),
  });
  // A request you don't want: it leaves your requests for good, and they aren't told.
  const decline = useMutation({
    mutationFn: async ({ andBlock }: { andBlock: boolean }) => {
      await api(`/rooms/${id}/decline`, { method: "POST", json: {} });
      if (andBlock && them) await api(`/users/${them.id}/block`, { method: "POST" });
      return andBlock;
    },
    onSuccess: (andBlock) => {
      toast(andBlock ? `Declined and blocked ${name}` : "Request declined");
      void client.invalidateQueries({ queryKey: ["rooms"] });
      router.push("/rooms/requests");
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't decline it."),
  });
  const confirmDecline = (andBlock: boolean) =>
    confirm(
      andBlock
        ? `Decline and block ${them?.displayName ?? "them"}? The request goes away and they can't message you again. They aren't told.`
        : `Decline this request? It goes away and more messages from ${name} here won't notify you. They aren't told.`,
    ) && decline.mutate({ andBlock });
  const confirmBlock = () => them && confirm(`Block ${them.displayName}? They won't be able to message you or see your posts.`) && block.mutate(them.id);
  const confirmDelete = () => confirm("Delete this chat? It leaves your list until someone sends a new message.") && remove.mutate();

  if (session.status === "signedOut") {
    return (
      <div className="ck-page">
        <div className="ck-page__head"><h1>chats</h1></div>
        <AuthButton className="ck-pillbtn">sign in</AuthButton>
      </div>
    );
  }
  if (messages.isError) {
    return (
      <div className="ck-page">
        <div className="ck-page__head"><h1>chats</h1></div>
        <p className="fx-muted">This conversation isn&apos;t available.</p>
        <Link className="ck-pillbtn" href="/rooms">all chats</Link>
      </div>
    );
  }

  // They wrote first and you don't follow them yet: follow back to reply.
  const requestBar =
    room?.request && them ? (
      <div className="ck-request">
        <p>
          <strong>{them.displayName}</strong> wants to chat. Follow back to reply.
        </p>
        <div className="ck-request__actions">
          <button type="button" className="ck-pillbtn ck-pillbtn--orange" disabled={follow.isPending} onClick={() => follow.mutate(them.id)}>
            <UserAddIcon size={16} strokeWidth={2} /> follow back
          </button>
          <button type="button" className="ck-pillbtn ck-pillbtn--dark" disabled={decline.isPending} onClick={() => confirmDecline(false)}>decline</button>
          <button type="button" className="ck-pillbtn ck-pillbtn--dark" disabled={decline.isPending} onClick={() => confirmDecline(true)}>decline and block</button>
        </div>
      </div>
    ) : null;

  const locked = room ? !room.followsYou : false;
  return (
    <div className="ck-shell">
      <section className="ck-main">
        <ChatHead
          back="/rooms"
          href={them ? `/@${them.handle}` : undefined}
          avatar={them ? <Avatar author={them} size={38} /> : null}
          title={them?.displayName ?? "Chat"}
          subtitle={
            them ? (
              locked ? (
                <>
                  <LockGlyph size={11} strokeWidth={2} /> private · they don&apos;t follow you back
                </>
              ) : (
                `@${them.handle}${room?.muted ? " · muted" : ""}`
              )
            ) : null
          }
          right={
            them ? (
              <MoreMenu
                items={[
                  { label: "View profile", href: `/@${them.handle}`, onClick: () => undefined },
                  ...(room?.request
                    ? [
                        { label: "Decline request", onClick: () => void confirmDecline(false) },
                        { label: "Decline and block", danger: true, onClick: () => void confirmDecline(true) },
                      ]
                    : [{ label: room?.muted ? "Unmute chat" : "Mute chat", onClick: () => mute.mutate(!room?.muted) }]),
                  { label: `Block ${name}`, danger: true, onClick: confirmBlock },
                  { label: "Delete chat", danger: true, onClick: confirmDelete },
                ]}
              />
            ) : null
          }
        />
        <Chat
          lines={lines}
          loading={messages.isPending}
          hasMore={messages.hasNextPage}
          loadingMore={messages.isFetchingNextPage}
          onLoadMore={() => void messages.fetchNextPage()}
          sending={send.isPending}
          placeholder={`Message ${name}`}
          note={room?.pending ? `${name} doesn't follow you yet, so your messages wait in their requests.` : note}
          footer={requestBar}
          empty={
            <div className="ck-intro">
              {them ? <Avatar author={them} size={84} /> : null}
              <h3>say hi to {name}</h3>
              <p>This is the start of your conversation. Only the two of you can see it.</p>
            </div>
          }
          starters={room?.request ? undefined : ["Hey 👋", "How's your week going?", "Loved your last post"]}
          onSend={onSend}
          onReact={(line, emoji) =>
            void sendReaction(client, key, `/rooms/${id}/messages/${line.id}/reaction`, line.id, emoji).catch((e) => toast(e instanceof Error ? e.message : "Couldn't react."))
          }
          seenAt={first?.seenAt ?? null}
          onDelete={(line) =>
            void api(`/rooms/${id}/messages/${line.id}`, { method: "DELETE" })
              .then(() => dropMessage(client, key, line.id))
              .catch((e) => toast(e instanceof Error ? e.message : "Couldn't unsend that."))
          }
          onTyping={live.notifyTyping}
          typing={live.typing.length ? `${name} is typing…` : null}
        />
      </section>
    </div>
  );
}
