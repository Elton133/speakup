"use client";

import "../circles.css";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../../lib/forooms-api";
import { useLiveCircle, type CircleMessage } from "../../../lib/realtime";
import { cardFor } from "../../../lib/cards";
import { circleLink, shareLink, useCircle, useCircleLink, useLeaveCircle, useMuteCircle, useRespondToCircle } from "../../../lib/circles";
import { Avatar } from "../../_ui/post-bits";
import { OfficialBadge } from "../../_ui/official-badge";
import { useToast } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";
import { CloseIcon, GlobeGlyph, LiveIcon, LockGlyph, SettingsIcon, UserAddIcon, UsersIcon } from "../../_ui/icons";
import { isAdult, useCircleLive } from "../../../lib/live";
import { LiveNowCard } from "../../_ui/live/room-live";
import { GoLiveSheet } from "../../_ui/live/go-live-sheet";
import { Chat, ChatHead, MoreMenu, type ChatLine, type ChatSend } from "../../_ui/chat/chat";
import { dropMessage, prependMessage, sendReaction } from "../../_ui/chat/cache";
import { InviteModal } from "../circle-bits";

type Page = { messages: CircleMessage[]; nextCursor: string | null };

/** "Ama is typing…", "Ama and Kofi are typing…", "Ama, Kofi and Esi are typing…" */
function typingLabel(names: string[]) {
  if (!names.length) return null;
  if (names.length === 1) return `${names[0]} is typing…`;
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)} are typing…`;
}

/** One circle: its people at the side, the group chat in the middle (mobile/src/app/circles/[id].tsx). */
export default function CirclePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const session = useSession();
  const client = useQueryClient();
  const toast = useToast();
  const circle = useCircle(id, session.status === "signedIn");
  const member = Boolean(circle.data?.viewerRole);
  const link = useCircleLink(id, member);
  const key = useMemo(() => ["circle-messages", id] as const, [id]);
  const messages = useInfiniteQuery({
    queryKey: key,
    enabled: member,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page>(`/circles/${id}/messages${pageParam ? `?cursor=${pageParam}` : ""}`),
    getNextPageParam: (l: Page) => l.nextCursor ?? undefined,
    refetchInterval: 30_000,
  });
  const me = session.user;
  const live = useLiveCircle(key, id, member, me?.displayName);
  const role = circle.data?.viewerRole ?? null;
  // The circle's private live, if one's on (adults only, like every live).
  const circleLive = useCircleLive(id, member);
  const canLive = member && isAdult(me?.ageGroup);
  const [goingLive, setGoingLive] = useState(false);
  const staff = role === "owner" || role === "admin";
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
        // Your own messages; any message for the owner and admins.
        canDelete: m.author.id === me?.id || staff,
      })),
    [messages.data, me?.id, staff],
  );
  const [note, setNote] = useState<string | null>(null);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);

  const send = useMutation({
    mutationFn: (input: ChatSend) => api<{ message: CircleMessage; moderation: { status: string } }>(`/circles/${id}/messages`, { method: "POST", json: input }),
    onSuccess: (r) => {
      setNote(r.moderation.status === "held" ? "Your message will appear once it's been checked." : null);
      prependMessage(client, key, r.message);
    },
    onError: (err) => setNote(err instanceof Error ? err.message : "Couldn't send."),
  });
  const onSend = useCallback((input: ChatSend) => send.mutateAsync(input), [send]);
  const remove = useMutation({
    mutationFn: (messageId: string) => api(`/circles/${id}/messages/${messageId}`, { method: "DELETE" }).then(() => messageId),
    onSuccess: (messageId) => dropMessage(client, key, messageId),
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't delete it."),
  });

  const respond = useRespondToCircle();
  const leave = useLeaveCircle(id, role === "owner");
  const mute = useMuteCircle(id);

  if (session.status === "signedOut") {
    return (
      <div className="ck-page">
        <div className="ck-page__head"><h1>circles</h1></div>
        <p className="fx-muted">Sign in to see this circle.</p>
        <AuthButton className="ck-pillbtn">sign in</AuthButton>
      </div>
    );
  }
  if (circle.isPending) return <div className="fx-spinner" />;
  if (!circle.data) {
    return (
      <div className="ck-page">
        <div className="ck-page__head"><h1>circles</h1></div>
        <p className="fx-muted">This circle isn&apos;t available.</p>
        <Link className="ck-pillbtn" href="/circles">your circles</Link>
      </div>
    );
  }
  const c = circle.data;
  const active = (c.members ?? []).filter((m) => m.status === "active");
  const invited = (c.members ?? []).filter((m) => m.status === "invited");
  const iAmInvited = invited.some((m) => m.id === me?.id);
  const isPublic = c.visibility === "public";
  const owner = role === "owner";
  // Anyone in a public circle can bring friends in; a private one is up to its owner and admins.
  const canInvite = staff || (member && isPublic);
  const settingsHref = `/circles/${id}/settings`;

  const act = (action: "accept" | "decline" | "join") =>
    respond.mutate(
      { id, action },
      {
        onSuccess: () => {
          if (action === "decline") {
            toast("Invitation declined");
            router.push("/circles");
          } else toast("You're in 🎉");
        },
        onError: (e) => toast(e instanceof Error ? e.message : "That didn't work."),
      },
    );
  const confirmLeave = () => {
    if (!confirm(owner ? `Delete “${c.name}” for everyone? The chat and everything in it goes. This can't be undone.` : `Leave “${c.name}”?`)) return;
    leave.mutate(undefined, {
      onSuccess: () => {
        toast(owner ? "Circle deleted" : "You left the circle");
        router.push("/circles");
      },
      onError: (e) => toast(e instanceof Error ? e.message : "That didn't work."),
    });
  };
  const share = () => {
    if (!link.data) return;
    const url = circleLink(link.data);
    void shareLink(url, `Join my circle “${c.name}” on forooms`).then((r) => {
      if (r === "copied") toast("Invite link copied");
      else if (r === "failed") toast(url);
    });
  };

  const menu = member
    ? [
        { label: "Circle settings", href: settingsHref, onClick: () => undefined },
        { label: canInvite ? "Invite people" : "Invite link", onClick: () => setInviting(true) },
        ...(canLive && !circleLive.data ? [{ label: "Go live", onClick: () => setGoingLive(true) }] : []),
        ...(link.data ? [{ label: "Share invite link", onClick: share }] : []),
        {
          label: c.muted ? "Unmute circle" : "Mute circle",
          onClick: () =>
            mute.mutate(!c.muted, {
              onSuccess: ({ muted }) => toast(muted ? "Muted. No notifications from this circle." : "Unmuted"),
              onError: (e) => toast(e instanceof Error ? e.message : "That didn't work."),
            }),
        },
        { label: owner ? "Delete circle" : "Leave circle", danger: true, onClick: confirmLeave },
      ]
    : [];

  return (
    <div className="ck-shell">
      {peopleOpen ? <div className="ck-side-scrim" onClick={() => setPeopleOpen(false)} /> : null}
      <nav className={`ck-side ${peopleOpen ? "is-open" : ""}`} aria-label="People">
        <button type="button" className="ck-iconbtn ck-side__close" aria-label="Close" onClick={() => setPeopleOpen(false)}>
          <CloseIcon size={20} />
        </button>
        <div className="cr-sidecard" style={{ backgroundImage: `url(${cardFor({ id: c.id }).image})` }}>
          <span className="cr-chip has-label">
            {isPublic ? <GlobeGlyph size={13} strokeWidth={2} /> : <LockGlyph size={13} strokeWidth={2} />}
            <span>{isPublic ? "public" : "private"}</span>
          </span>
          <strong>{c.name}</strong>
        </div>
        {c.description ? <p className="cr-about">{c.description}</p> : null}
        {member ? (
          <div className="cr-sideactions">
            {canInvite ? (
              <button type="button" className="ck-pillbtn ck-pillbtn--sm" onClick={() => setInviting(true)}>
                <UserAddIcon size={16} /> invite
              </button>
            ) : null}
            <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" disabled={!link.data} onClick={share}>share link</button>
          </div>
        ) : null}
        <p className="ck-side__label">{active.length} member{active.length === 1 ? "" : "s"}</p>
        {active.map((m) => (
          <Link key={m.id} href={`/@${m.handle}`} className="ck-side__item">
            <Avatar author={m} size={28} />
            <span>
              {m.displayName}
              <OfficialBadge size={13} show={m.official} />
            </span>
            {m.role !== "member" ? <small>{m.role === "owner" ? "host" : "admin"}</small> : null}
          </Link>
        ))}
        {invited.length ? <p className="ck-side__label">invited</p> : null}
        {invited.map((m) => (
          <span key={m.id} className="ck-side__item" style={{ opacity: 0.6 }}>
            <Avatar author={m} size={28} />
            <span>{m.displayName}</span>
          </span>
        ))}
        {member ? (
          <div className="cr-sidefoot">
            <Link href={settingsHref} className="ck-side__item">
              <SettingsIcon size={20} />
              <span>circle settings</span>
            </Link>
          </div>
        ) : null}
      </nav>
      <section className="ck-main">
        <ChatHead
          back="/circles"
          avatar={<Avatar author={{ displayName: c.name, avatarUrl: null, avatarColor: c.color }} size={38} />}
          title={c.name}
          href={member ? settingsHref : undefined}
          subtitle={
            <>
              {isPublic ? <GlobeGlyph size={11} strokeWidth={2} /> : <LockGlyph size={11} strokeWidth={2} />}
              {isPublic ? "public" : "private"} · {active.length} member{active.length === 1 ? "" : "s"}
              {c.muted ? " · muted" : ""}
            </>
          }
          right={
            <>
              {canLive && !circleLive.data ? (
                <button type="button" className="ck-iconbtn cr-golive" aria-label="Go live in this circle" title="Go live" onClick={() => setGoingLive(true)}>
                  <LiveIcon size={22} />
                </button>
              ) : null}
              {canInvite ? (
                <button type="button" className="ck-iconbtn" aria-label="Invite people" onClick={() => setInviting(true)}>
                  <UserAddIcon size={22} />
                </button>
              ) : null}
              <button type="button" className="ck-iconbtn ck-side-toggle" aria-label="People" onClick={() => setPeopleOpen(true)}>
                <UsersIcon size={22} />
              </button>
              {member ? <MoreMenu items={menu} /> : null}
            </>
          }
        />
        {member && circleLive.data ? (
          <div className="lv-roomlive lv-roomlive--circle">
            <LiveNowCard room={circleLive.data} />
          </div>
        ) : null}
        {staff && !c.description && !welcomeDismissed ? (
          <div className="cr-nudge">
            <Avatar author={me ?? null} size={36} />
            <Link href={settingsHref} className="cr-nudge__text">
              <strong>add a welcome note?</strong>
              <small>tell people what this circle is for</small>
            </Link>
            <button type="button" className="ck-iconbtn" aria-label="Not now" onClick={() => setWelcomeDismissed(true)}>
              <CloseIcon size={18} />
            </button>
          </div>
        ) : null}
        {!member ? (
          <div className="ck-center">
            <div className="ck-intro">
              <h3>{iAmInvited ? "you're invited" : isPublic ? "join this circle" : "this circle is private"}</h3>
              <p>{iAmInvited ? `Join ${c.name} to read and send messages.` : isPublic ? "It's public: join to read and take part." : "You need an invitation to see its chat."}</p>
              {iAmInvited ? (
                <div className="cr-actions">
                  <button type="button" className="ck-pillbtn" disabled={respond.isPending} onClick={() => act("accept")}>join</button>
                  <button type="button" className="ck-pillbtn ck-pillbtn--dark" disabled={respond.isPending} onClick={() => act("decline")}>decline</button>
                </div>
              ) : isPublic ? (
                <button type="button" className="ck-pillbtn" disabled={respond.isPending} onClick={() => act("join")}>{respond.isPending ? "joining…" : "join circle"}</button>
              ) : (
                <Link className="ck-pillbtn" href="/circles">your circles</Link>
              )}
            </div>
          </div>
        ) : (
          <Chat
            lines={lines}
            showNames
            loading={messages.isPending}
            hasMore={messages.hasNextPage}
            loadingMore={messages.isFetchingNextPage}
            onLoadMore={() => void messages.fetchNextPage()}
            sending={send.isPending}
            placeholder={`Message ${c.name}`}
            note={note}
            typing={typingLabel(live.typing)}
            onTyping={live.notifyTyping}
            empty={
              <div className="ck-intro">
                <h3>be the first to post</h3>
                <p>{isPublic ? `Everyone in ${c.name} can see this chat.` : `Only people in ${c.name} can see this chat.`}</p>
                {canInvite && active.length < 3 ? (
                  <button type="button" className="ck-pillbtn ck-pillbtn--sm" onClick={() => setInviting(true)}>
                    <UserAddIcon size={16} /> invite people
                  </button>
                ) : null}
              </div>
            }
            onSend={onSend}
            onDelete={(line) => remove.mutate(line.id)}
            onReact={(line, emoji) =>
              void sendReaction(client, key, `/circles/${id}/messages/${line.id}/reaction`, line.id, emoji).catch((e) => toast(e instanceof Error ? e.message : "Couldn't react."))
            }
          />
        )}
      </section>
      {canLive ? <GoLiveSheet open={goingLive} onClose={() => setGoingLive(false)} circle={{ id: c.id, name: c.name }} /> : null}
      {member ? <InviteModal circle={c} open={inviting} onClose={() => setInviting(false)} canInvite={canInvite} /> : null}
    </div>
  );
}
