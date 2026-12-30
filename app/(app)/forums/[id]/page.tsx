"use client";

import { RoomLive } from "../../_ui/live/room-live";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api, useSession } from "../../../lib/forooms-api";
import { keys, useForum } from "../../../lib/queries";
import { useLiveChannel } from "../../../lib/realtime";
import type { Author, ChannelMessage } from "../../../lib/types";
import { Avatar } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { useAuthPrompt } from "../../_ui/providers";
import { CloseIcon, ForumIcon, LockGlyph } from "../../_ui/icons";
import { Chat, ChatHead, type ChatLine, type ChatSend } from "../../_ui/chat/chat";
import { dropMessage, prependMessage, sendReaction } from "../../_ui/chat/cache";

type Page = { messages: ChannelMessage[]; nextCursor: string | null };
type Person = Author & { host: boolean; role: "owner" | "moderator" | null; here: boolean };

/** "Ama is typing…", "Ama and Kofi are typing…", "Ama, Kofi and Esi are typing…" */
function typingLabel(names: string[]) {
  if (!names.length) return null;
  if (names.length === 1) return `${names[0]} is typing…`;
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)} are typing…`;
}

/**
 * A foroom: its rooms at the side, the picked room's chat in the middle,
 * like the app's room (mobile/src/app/forum/[id]/channel/[channelId].tsx):
 * who's here, replies, tapbacks, photos, voice notes and stickers.
 */
export default function ForumPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const prompt = useAuthPrompt();
  const client = useQueryClient();
  const toast = useToast();
  const forum = useForum(id);
  // ?room=<channelId> opens that room (busy-room links, notifications).
  const params = useSearchParams();
  const wanted = params.get("room") ?? params.get("channel");
  const [picked, setPicked] = useState<string | null>(wanted);
  const [roomsOpen, setRoomsOpen] = useState(false);
  const channelId = picked ?? forum.data?.liveChannelId ?? forum.data?.channels[0]?.id ?? null;
  const channel = forum.data?.channels.find((c) => c.id === channelId);
  const key = useMemo(() => ["forum-messages", id, channelId] as const, [id, channelId]);
  const signedIn = session.status === "signedIn";
  const me = session.user;

  const messages = useInfiniteQuery({
    queryKey: key,
    enabled: Boolean(channelId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page>(`/forums/${id}/channels/${channelId}/messages${pageParam ? `?cursor=${pageParam}` : ""}`),
    getNextPageParam: (l: Page) => l.nextCursor ?? undefined,
    refetchInterval: 30_000,
    retry: (n, e) => !(e instanceof ApiError && e.status === 403) && n < 2,
  });
  const live = useLiveChannel(key, id, channelId, signedIn);
  // Who's in the room right now: the host first, then whoever is here.
  const people = useQuery({
    queryKey: ["room-people", id, channelId],
    enabled: Boolean(channelId),
    queryFn: () => api<{ people: Person[] }>(`/forums/${id}/channels/${channelId}/people`),
    select: (d) => d.people,
    refetchInterval: 30_000,
  });

  const f = forum.data;
  const member = Boolean(f?.viewerRole);
  const staff = f?.viewerRole === "owner" || f?.viewerRole === "moderator";
  const lines = useMemo<ChatLine[]>(
    () =>
      (messages.data?.pages.flatMap((p) => p.messages) ?? []).map((m) => ({
        id: m.id,
        body: m.body,
        media: m.media,
        reactions: m.reactions,
        createdAt: m.createdAt,
        mine: m.author.id === me?.id,
        author: m.author,
        held: m.held,
        replyTo: m.replyTo ? { authorName: m.replyTo.authorName, body: m.replyTo.body } : null,
        canDelete: m.author.id === me?.id || staff,
      })),
    [messages.data, me?.id, staff],
  );

  const join = useMutation({
    mutationFn: (on: boolean) => api(`/forums/${id}/membership`, { method: on ? "POST" : "DELETE" }),
    onSuccess: (_d, on) => {
      toast(on ? `You joined ${f?.name ?? "the foroom"}` : "You left the foroom");
      void messages.refetch();
    },
    onError: (e) => toast(e instanceof Error ? e.message : "That didn't work."),
    onSettled: () => client.invalidateQueries({ queryKey: keys.forum(id) }),
  });

  const [note, setNote] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatLine | null>(null);
  const send = useMutation({
    mutationFn: (input: ChatSend & { replyToId?: string }) =>
      api<{ message: ChannelMessage; moderation: { status: string } }>(`/forums/${id}/channels/${channelId}/messages`, { method: "POST", json: input }),
    onSuccess: (r) => {
      const held = r.moderation.status === "held";
      setNote(held ? "Your message will appear once it's been checked." : null);
      prependMessage(client, key, held ? { ...r.message, held: true } : r.message);
    },
    onError: (err) => setNote(err instanceof Error ? err.message : "Couldn't send."),
  });
  const onSend = useCallback(
    async (input: ChatSend) => {
      const replyToId = replyTo?.id;
      setReplyTo(null);
      try {
        return await send.mutateAsync({ ...input, ...(replyToId ? { replyToId } : {}) });
      } catch (e) {
        // Keep the reply around so a retry still answers the same message.
        if (replyToId) setReplyTo(replyTo);
        throw e;
      }
    },
    [send, replyTo],
  );
  const remove = useMutation({
    mutationFn: (messageId: string) => api(`/forums/${id}/channels/${channelId}/messages/${messageId}`, { method: "DELETE" }).then(() => messageId),
    onSuccess: (messageId) => dropMessage(client, key, messageId),
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't delete it."),
  });

  if (forum.isPending) return <div className="fx-spinner" />;
  if (!f) {
    return (
      <div className="ck-page">
        <div className="ck-page__head"><h1>forooms</h1></div>
        <p className="fx-muted">This foroom isn&apos;t available.</p>
        <Link className="ck-pillbtn" href="/forums">all forooms</Link>
      </div>
    );
  }

  const forbidden = messages.error instanceof ApiError && messages.error.status === 403;
  const typing = typingLabel(live.typing.filter((n) => n !== me?.displayName));
  const here = people.data ?? [];

  const joinBar = (
    <div className="ck-request">
      <p>{signedIn ? "Join this foroom to join the conversation." : "Sign in and join this foroom to take part."}</p>
      <div className="ck-request__actions">
        <button
          type="button"
          className="ck-pillbtn ck-pillbtn--orange"
          disabled={join.isPending}
          onClick={() => (signedIn ? join.mutate(true) : prompt("Sign in to join this foroom."))}
        >
          join
        </button>
      </div>
    </div>
  );

  return (
    <div className="ck-shell">
      {roomsOpen ? <div className="ck-side-scrim" onClick={() => setRoomsOpen(false)} /> : null}
      <nav className={`ck-side ${roomsOpen ? "is-open" : ""}`} aria-label="Rooms">
        <button type="button" className="ck-iconbtn ck-side__close" aria-label="Close" onClick={() => setRoomsOpen(false)}>
          <CloseIcon size={20} />
        </button>
        <h2>{f.name}</h2>
        <p className="ck-side__label">rooms</p>
        {f.channels.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`ck-side__item ${c.id === channelId ? "is-on" : ""}`}
            onClick={() => {
              setPicked(c.id);
              setReplyTo(null);
              setNote(null);
              setRoomsOpen(false);
            }}
          >
            <span># {c.name}</span>
            {c.access === "members" ? <LockGlyph size={13} /> : null}
            {c.activeNow ? <small>{c.activeNow} here</small> : null}
          </button>
        ))}
        <p className="fx-muted" style={{ fontSize: 13, margin: "16px 10px 0", lineHeight: 1.45 }}>
          {f.memberCount} members · led by {f.moderators.map((m) => m.displayName).join(", ")}
        </p>
        {member && f.viewerRole !== "owner" ? (
          <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" style={{ margin: "14px 10px 0", alignSelf: "flex-start" }} onClick={() => confirm(`Leave ${f.name}?`) && join.mutate(false)}>
            leave foroom
          </button>
        ) : null}
      </nav>
      <section className="ck-main">
        <ChatHead
          back="/forums"
          title={`# ${channel?.name ?? "room"}`}
          subtitle={channel?.topic || f.name}
          right={
            <>
              <button type="button" className="ck-iconbtn ck-side-toggle" aria-label="Rooms" onClick={() => setRoomsOpen(true)}>
                <ForumIcon size={22} />
              </button>
              {!member ? (
                <button type="button" className="ck-pillbtn ck-pillbtn--sm" onClick={() => (signedIn ? join.mutate(true) : prompt("Sign in to join this foroom."))}>
                  join
                </button>
              ) : null}
            </>
          }
        />
        {/* The live that's on in this room, or "go live in this room" for adult members. */}
        {f && channel ? <RoomLive forumId={f.id} forumName={f.name} channelId={channel.id} roomName={channel.name} member={member} /> : null}
        {here.length ? (
          <div className="ck-people" aria-label="People here">
            <span className="ck-people__label">here</span>
            {here.map((p) => (
              <Link key={p.id} href={`/@${p.handle}`} className={`ck-person ${p.host ? "is-host" : ""} ${p.here ? "" : "is-away"}`} title={p.host ? `${p.displayName} · runs this room` : p.displayName}>
                <span className="ck-person__ring">
                  <Avatar author={p} size={36} />
                </span>
                <span>{p.displayName.split(" ")[0]}</span>
              </Link>
            ))}
          </div>
        ) : null}
        {forbidden ? (
          <div className="ck-center">
            <div className="ck-intro">
              <LockGlyph size={28} />
              <h3>members only</h3>
              <p>This room is for members of {f.name}. Join to read along.</p>
              <button type="button" className="ck-pillbtn" disabled={join.isPending} onClick={() => (signedIn ? join.mutate(true) : prompt("Sign in to join this foroom."))}>
                join
              </button>
            </div>
          </div>
        ) : (
          <Chat
            key={channelId ?? "none"}
            lines={lines}
            showNames
            loading={messages.isPending && Boolean(channelId)}
            hasMore={messages.hasNextPage}
            loadingMore={messages.isFetchingNextPage}
            onLoadMore={() => void messages.fetchNextPage()}
            sending={send.isPending}
            placeholder={`Message #${channel?.name ?? "room"}`}
            note={note}
            typing={typing}
            footer={member ? undefined : joinBar}
            empty={
              <div className="ck-intro">
                <h3>be the first to post</h3>
                <p>{channel?.topic || "Say hello and get the conversation going."}</p>
              </div>
            }
            onSend={onSend}
            onReact={
              member
                ? (line, emoji) =>
                    void sendReaction(client, key, `/forums/${id}/channels/${channelId}/messages/${line.id}/reaction`, line.id, emoji).catch((e) =>
                      toast(e instanceof Error ? e.message : "Couldn't react."),
                    )
                : undefined
            }
            onReply={member ? setReplyTo : undefined}
            replyingTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            onDelete={(line) => remove.mutate(line.id)}
            onTyping={live.notifyTyping}
          />
        )}
      </section>
    </div>
  );
}
