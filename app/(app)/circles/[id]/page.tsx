"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../../lib/forooms-api";
import { useLiveCircle, type CircleMessage } from "../../../lib/realtime";
import type { Author } from "../../../lib/types";
import { Avatar } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";
import { CloseIcon, GlobeGlyph, LockGlyph, UsersIcon } from "../../_ui/icons";
import { Chat, ChatHead, MoreMenu, type ChatLine, type ChatSend } from "../../_ui/chat/chat";
import { prependMessage, sendReaction } from "../../_ui/chat/cache";

type Member = Author & { role: "owner" | "admin" | "member"; status: "invited" | "active" };
type Circle = {
  id: string;
  name: string;
  description: string;
  color: string;
  visibility?: "private" | "public";
  memberCount: number;
  viewerRole: "owner" | "admin" | "member" | null;
  members: Member[];
};
type Page = { messages: CircleMessage[]; nextCursor: string | null };

/** One circle: its people at the side, the group chat in the middle (mobile/src/app/circles/[id].tsx). */
export default function CirclePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const session = useSession();
  const client = useQueryClient();
  const toast = useToast();
  const circle = useQuery({ queryKey: ["circle", id], enabled: session.status === "signedIn", queryFn: () => api<{ circle: Circle }>(`/circles/${id}`), select: (d) => d.circle });
  const member = Boolean(circle.data?.viewerRole);
  const key = useMemo(() => ["circle-messages", id] as const, [id]);
  const messages = useInfiniteQuery({
    queryKey: key,
    enabled: member,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page>(`/circles/${id}/messages${pageParam ? `?cursor=${pageParam}` : ""}`),
    getNextPageParam: (l: Page) => l.nextCursor ?? undefined,
    refetchInterval: 30_000,
  });
  useLiveCircle(key, id, member);
  const me = session.user?.id;
  const lines = useMemo<ChatLine[]>(
    () =>
      (messages.data?.pages.flatMap((p) => p.messages) ?? []).map((m) => ({
        id: m.id,
        body: m.body,
        media: m.media,
        reactions: m.reactions,
        createdAt: m.createdAt,
        mine: m.author.id === me,
        author: m.author,
        held: m.held,
      })),
    [messages.data, me],
  );
  const [note, setNote] = useState<string | null>(null);
  const [peopleOpen, setPeopleOpen] = useState(false);

  const send = useMutation({
    mutationFn: (input: ChatSend) => api<{ message: CircleMessage; moderation: { status: string } }>(`/circles/${id}/messages`, { method: "POST", json: input }),
    onSuccess: (r) => {
      setNote(r.moderation.status === "held" ? "Your message will appear once it's been checked." : null);
      prependMessage(client, key, r.message);
    },
    onError: (err) => setNote(err instanceof Error ? err.message : "Couldn't send."),
  });
  const onSend = useCallback((input: ChatSend) => send.mutateAsync(input), [send]);

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["circle", id] });
    void client.invalidateQueries({ queryKey: ["circles"] });
  };
  const respond = useMutation({
    mutationFn: (action: "accept" | "decline" | "join") => api(`/circles/${id}/${action}`, { method: "POST" }).then(() => action),
    onSuccess: (action) => {
      if (action === "decline") {
        toast("Invitation declined");
        void client.invalidateQueries({ queryKey: ["circles"] });
        router.push("/circles");
      } else {
        toast("You're in");
        refresh();
      }
    },
    onError: (e) => toast(e instanceof Error ? e.message : "That didn't work."),
  });
  const leave = useMutation({
    mutationFn: () => (circle.data?.viewerRole === "owner" ? api(`/circles/${id}`, { method: "DELETE" }) : api(`/circles/${id}/membership`, { method: "DELETE" })),
    onSuccess: () => {
      toast(circle.data?.viewerRole === "owner" ? "Circle deleted" : "You left the circle");
      void client.invalidateQueries({ queryKey: ["circles"] });
      router.push("/circles");
    },
    onError: (e) => toast(e instanceof Error ? e.message : "That didn't work."),
  });

  if (session.status === "signedOut") {
    return (
      <div className="ck-page">
        <div className="ck-page__head"><h1>circles</h1></div>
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
  const active = c.members.filter((m) => m.status === "active");
  const invited = c.members.filter((m) => m.status === "invited");
  const iAmInvited = invited.some((m) => m.id === me);
  const isPublic = c.visibility === "public";
  const owner = c.viewerRole === "owner";

  const confirmLeave = () => confirm(owner ? "Delete this circle for everyone?" : "Leave this circle?") && leave.mutate();

  return (
    <div className="ck-shell">
      {peopleOpen ? <div className="ck-side-scrim" onClick={() => setPeopleOpen(false)} /> : null}
      <nav className={`ck-side ${peopleOpen ? "is-open" : ""}`} aria-label="People">
        <button type="button" className="ck-iconbtn ck-side__close" aria-label="Close" onClick={() => setPeopleOpen(false)}>
          <CloseIcon size={20} />
        </button>
        <h2>{c.name}</h2>
        {c.description ? <p className="fx-muted" style={{ fontSize: 13, margin: "0 10px 8px" }}>{c.description}</p> : null}
        <p className="ck-side__label">{active.length} member{active.length === 1 ? "" : "s"}</p>
        {active.map((m) => (
          <Link key={m.id} href={`/@${m.handle}`} className="ck-side__item">
            <Avatar author={m} size={28} />
            <span>{m.displayName}</span>
            {m.role !== "member" ? <small>{m.role === "owner" ? "started it" : "admin"}</small> : null}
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
          <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" style={{ margin: "18px 10px 0", alignSelf: "flex-start" }} onClick={confirmLeave}>
            {owner ? "delete circle" : "leave circle"}
          </button>
        ) : null}
      </nav>
      <section className="ck-main">
        <ChatHead
          back="/circles"
          avatar={<Avatar author={{ displayName: c.name, avatarUrl: null, avatarColor: c.color }} size={38} />}
          title={c.name}
          subtitle={
            <>
              {isPublic ? <GlobeGlyph size={11} strokeWidth={2} /> : <LockGlyph size={11} strokeWidth={2} />}
              {isPublic ? "public" : "private"} · {active.length} member{active.length === 1 ? "" : "s"}
            </>
          }
          right={
            <>
              <button type="button" className="ck-iconbtn ck-side-toggle" aria-label="People" onClick={() => setPeopleOpen(true)}>
                <UsersIcon size={22} />
              </button>
              {member ? <MoreMenu items={[{ label: owner ? "Delete circle" : "Leave circle", danger: true, onClick: confirmLeave }]} /> : null}
            </>
          }
        />
        {!member ? (
          <div className="ck-center">
            <div className="ck-intro">
              <h3>{iAmInvited ? "you're invited" : isPublic ? "join this circle" : "this circle is private"}</h3>
              <p>{iAmInvited ? `Join ${c.name} to read and send messages.` : isPublic ? "It's public: join to read and take part." : "You need an invitation to see its chat."}</p>
              {iAmInvited ? (
                <div className="ck-request__actions" style={{ justifyContent: "center" }}>
                  <button type="button" className="ck-pillbtn" disabled={respond.isPending} onClick={() => respond.mutate("accept")}>join</button>
                  <button type="button" className="ck-pillbtn ck-pillbtn--dark" disabled={respond.isPending} onClick={() => respond.mutate("decline")}>decline</button>
                </div>
              ) : isPublic ? (
                <button type="button" className="ck-pillbtn" disabled={respond.isPending} onClick={() => respond.mutate("join")}>join</button>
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
            empty={
              <div className="ck-intro">
                <h3>be the first to post</h3>
                <p>Only people in {c.name} can see this chat.</p>
              </div>
            }
            onSend={onSend}
            onReact={(line, emoji) =>
              void sendReaction(client, key, `/circles/${id}/messages/${line.id}/reaction`, line.id, emoji).catch((e) => toast(e instanceof Error ? e.message : "Couldn't react."))
            }
          />
        )}
      </section>
    </div>
  );
}
