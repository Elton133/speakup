"use client";

import { RoomLive } from "../../_ui/live/room-live";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api, useSession } from "../../../lib/forooms-api";
import { keys, useForum } from "../../../lib/queries";
import { useLiveChannel } from "../../../lib/realtime";
import type { Author, ChannelMessage, ForumChannel } from "../../../lib/types";
import { Avatar } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { useAuthPrompt } from "../../_ui/providers";
import { CloseIcon, ForumIcon, InfoIcon, LockGlyph, PlusIcon, UserAddIcon } from "../../_ui/icons";
import { Chat, ChatHead, type ChatLine, type ChatSend } from "../../_ui/chat/chat";
import { dropMessage, prependMessage, sendReaction } from "../../_ui/chat/cache";
import { settingsOf, useMyForums, type ForumFull } from "../../../lib/forums";
import { ForumSettingsSheet } from "../_parts/settings";
import { AboutPanel } from "../_parts/about";
import { ForumMark, PinGlyph, RoomSettingsIcon, SettingsIcon } from "../_parts/bits";
import { EditRoomSheet, HostRoomSheet, InviteFriendsSheet, ModeratorsSheet, PinBannerSheet, RoomPinned } from "../_parts/sheets";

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
  // The about panel (a drawer below 1400px), and the sheets for running the foroom.
  const [aboutOpen, setAboutOpen] = useState(false);
  const [sheet, setSheet] = useState<"host" | "edit" | "pin" | "mods" | "invite" | "settings" | null>(null);
  const router = useRouter();
  const [pinDismissed, setPinDismissed] = useState<Set<string>>(() => new Set());
  // A picked room that's since been deleted falls back to the busiest one.
  const pickedRoom = picked && forum.data?.channels.some((c) => c.id === picked) ? picked : null;
  const channelId = pickedRoom ?? forum.data?.liveChannelId ?? forum.data?.channels[0]?.id ?? null;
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

  const f = forum.data as ForumFull | undefined;
  // A new foroom waits for the team. Its creator can open it and set it up
  // meanwhile; nobody else can. A declined one isn't served at all, so its
  // creator gets the verdict from /forums/mine instead.
  const pending = f?.status === "pending";
  const mine = useMyForums(Boolean(forum.error));
  const waiting = forum.error ? mine.data?.find((x) => x.id === id && x.status !== "live") : undefined;
  const member = Boolean(f?.viewerRole);
  const staff = f?.viewerRole === "owner" || f?.viewerRole === "moderator";
  // The room's host and the foroom's moderators run the room.
  // Moderators always can open rooms; members too when the foroom lets them.
  const canOpenRooms = staff || (member && settingsOf(f).openRooms === "members");
  // The same for going live in a room.
  const canGoLive = staff || (member && settingsOf(f).goLive === "members");
  const canManage = staff || Boolean(channel?.hostId && me?.id && channel.hostId === me.id);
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
    [send, replyTo, setReplyTo],
  );
  const remove = useMutation({
    mutationFn: (messageId: string) => api(`/forums/${id}/channels/${channelId}/messages/${messageId}`, { method: "DELETE" }).then(() => messageId),
    onSuccess: (messageId) => dropMessage(client, key, messageId),
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't delete it."),
  });

  if (forum.isPending || (forum.error && mine.isLoading)) return <div className="fx-spinner" />;
  if (!f && waiting) return <WaitingForum forum={waiting} />;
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
        <button type="button" className="fr-sidehead" onClick={() => { setRoomsOpen(false); setAboutOpen(true); }} title={`About ${f.name}`}>
          <ForumMark forum={f} size={36} />
          <h2>{f.name}</h2>
        </button>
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
            {c.pinned ? <PinGlyph size={13} /> : null}
            {c.activeNow ? <small>{c.activeNow} here</small> : null}
          </button>
        ))}
        {canOpenRooms ? (
          <button type="button" className="ck-pillbtn ck-pillbtn--orange ck-pillbtn--sm fr-sidehost" onClick={() => { setRoomsOpen(false); setSheet("host"); }}>
            <PlusIcon size={15} /> host a room
          </button>
        ) : null}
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
              {member && channel && !pending ? (
                <button type="button" className="ck-iconbtn" aria-label="Invite friends to this room" title="Invite friends to this room" onClick={() => setSheet("invite")}>
                  <UserAddIcon size={21} />
                </button>
              ) : null}
              {canManage && channel ? (
                <button type="button" className="ck-iconbtn" aria-label="Edit this room" title="Edit this room" onClick={() => setSheet("edit")}>
                  <RoomSettingsIcon size={21} />
                </button>
              ) : null}
              {staff ? (
                <button type="button" className="ck-iconbtn" aria-label="Foroom settings" title="Foroom settings" onClick={() => setSheet("settings")}>
                  <SettingsIcon size={21} />
                </button>
              ) : null}
              <button type="button" className="ck-iconbtn fr-about-toggle" aria-label={`About ${f.name}`} title={`About ${f.name}`} onClick={() => setAboutOpen(true)}>
                <InfoIcon size={22} />
              </button>
              {!member ? (
                <button type="button" className="ck-pillbtn ck-pillbtn--sm" onClick={() => (signedIn ? join.mutate(true) : prompt("Sign in to join this foroom."))}>
                  join
                </button>
              ) : null}
            </>
          }
        />
        {pending ? (
          <div className="fr-pending" role="status">
            <strong>waiting for approval</strong>
            <span>Only you can see this for now. Add photos, rooms and moderators while the team takes a look; we&apos;ll let you know when it&apos;s live.</span>
          </div>
        ) : null}
        {/* The live that's on in this room, or "go live in this room" for adult members. Not before the foroom is approved. */}
        {f && channel && !pending ? <RoomLive forumId={f.id} forumName={f.name} channelId={channel.id} roomName={channel.name} member={canGoLive} /> : null}
        {/* What the host pinned: a banner or a link. */}
        {channel ? (
          <RoomPinned
            room={channel}
            canManage={canManage}
            onEdit={() => setSheet(channel.pinned?.kind === "link" ? "edit" : "pin")}
            dismissed={pinDismissed.has(channel.id)}
            onDismiss={() => setPinDismissed((s) => new Set(s).add(channel.id))}
          />
        ) : null}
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
      <AboutPanel
        forum={f}
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        signedIn={signedIn}
        joining={join.isPending}
        onJoin={() => (signedIn ? join.mutate(true) : prompt("Sign in to join this foroom."))}
        onLeave={() => confirm(`Leave ${f.name}?`) && join.mutate(false)}
        onManage={() => {
          setAboutOpen(false);
          setSheet("mods");
        }}
        onSettings={() => {
          setAboutOpen(false);
          setSheet("settings");
        }}
      />
      {staff ? (
        <ForumSettingsSheet
          forum={f}
          open={sheet === "settings"}
          onClose={() => setSheet(null)}
          onRoomDeleted={(roomId) => {
            if (roomId === channelId) {
              setPicked(null);
              setReplyTo(null);
              setNote(null);
            }
          }}
          onDeleted={() => {
            setSheet(null);
            router.push("/forums");
          }}
        />
      ) : null}
      {canOpenRooms ? (
        <HostRoomSheet
          forumId={f.id}
          open={sheet === "host"}
          onClose={() => setSheet(null)}
          onCreated={(roomId) => {
            setPicked(roomId);
            setReplyTo(null);
            setNote(null);
            toast("Your room is open");
          }}
        />
      ) : null}
      {f.viewerRole === "owner" ? <ModeratorsSheet forumId={f.id} open={sheet === "mods"} onClose={() => setSheet(null)} /> : null}
      {canManage && channel ? (
        <>
          <EditRoomSheet key={roomKey(channel)} forumId={f.id} room={channel} open={sheet === "edit"} onClose={() => setSheet(null)} />
          <PinBannerSheet key={`pin:${roomKey(channel)}`} forumId={f.id} room={channel} open={sheet === "pin"} onClose={() => setSheet(null)} />
        </>
      ) : null}
      {member && channel && !pending ? (
        <InviteFriendsSheet
          key={channel.id}
          forumId={f.id}
          room={channel}
          open={sheet === "invite"}
          onClose={() => setSheet(null)}
          onCopyLink={() => {
            setSheet(null);
            setAboutOpen(true);
          }}
        />
      ) : null}
    </div>
  );
}

/** Remounts a room's edit sheets when the room changes, so they open with what's saved. */
function roomKey(c: ForumChannel) {
  return `${c.id}:${c.name}:${c.topic}:${c.access ?? ""}:${c.pinned?.kind ?? ""}:${c.pinned?.text ?? ""}:${c.pinned?.url ?? ""}`;
}

/** A foroom its creator started that the team hasn't approved (or turned down). */
function WaitingForum({ forum }: { forum: ForumFull }) {
  const declined = forum.status === "declined";
  return (
    <div className="fr-waiting">
      <ForumMark forum={forum} size={72} />
      <h1>{forum.name}</h1>
      <div className="fr-review">
        <strong>{declined ? "not approved" : "waiting for approval"}</strong>
        {declined
          ? forum.reviewNote || `“${forum.name}” wasn't approved. You're welcome to try again with changes.`
          : `The Forooms team is taking a quick look at “${forum.name}”. We'll let you know as soon as it's live, usually within a day.`}
      </div>
      <div className="fr-actions" style={{ justifyContent: "center" }}>
        <Link className="ck-pillbtn" href="/forums">
          all forooms
        </Link>
        {declined ? (
          <Link className="ck-pillbtn ck-pillbtn--dark" href="/forums/new">
            start another
          </Link>
        ) : null}
      </div>
    </div>
  );
}
