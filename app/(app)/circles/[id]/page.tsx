"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../../lib/forooms-api";
import { useLiveCircle } from "../../../lib/realtime";
import type { Author } from "../../../lib/types";
import { Avatar, ago } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";

type Member = Author & { role: "owner" | "member"; status: "invited" | "active" };
type Circle = { id: string; name: string; description: string; color: string; memberCount: number; viewerRole: "owner" | "member" | null; members: Member[] };
type Message = { id: string; circleId: string; author: Author; body: string; createdAt: string; held?: boolean };
type Page = { messages: Message[]; nextCursor: string | null };

/** One circle: its people on the left, the group chat in the middle. */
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
  const list = messages.data?.pages.flatMap((p) => p.messages) ?? [];
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (body: string) => api<{ message: Message; moderation: { status: string } }>(`/circles/${id}/messages`, { method: "POST", json: { body } }),
    onSuccess: (r) => {
      setDraft("");
      setNote(r.moderation.status === "held" ? "Your message will appear once it's been checked." : null);
      client.setQueryData<{ pages: Page[]; pageParams: unknown[] }>(key, (d) =>
        d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [r.message, ...p.messages.filter((m) => m.id !== r.message.id)] } : p)) } : d,
      );
    },
    onError: (err) => setNote(err instanceof Error ? err.message : "Couldn't send."),
  });
  const leave = useMutation({
    mutationFn: () => (circle.data?.viewerRole === "owner" ? api(`/circles/${id}`, { method: "DELETE" }) : api(`/circles/${id}/membership`, { method: "DELETE" })),
    onSuccess: () => {
      toast(circle.data?.viewerRole === "owner" ? "Circle deleted" : "You left the circle");
      client.invalidateQueries({ queryKey: ["circles"] });
      router.push("/circles");
    },
  });

  if (session.status === "signedOut") return <div className="fx-page"><AuthButton className="fx-btn fx-btn--primary">Sign in</AuthButton></div>;
  if (circle.isPending) return <div className="fx-spinner" />;
  if (!circle.data) return <div className="fx-page"><h1>This circle isn&apos;t available.</h1><Link className="fx-btn" href="/circles">Your circles</Link></div>;
  const c = circle.data;
  const active = c.members.filter((m) => m.status === "active");
  const invited = c.members.filter((m) => m.status === "invited");

  return (
    <div className="fx-chat">
      <nav className="fx-chat__channels" aria-label="People">
        <h2><span className="fx-circle-dot" style={{ background: c.color }} /> {c.name}</h2>
        {c.description ? <p className="fx-muted" style={{ fontSize: 13, margin: "0 10px 12px" }}>{c.description}</p> : null}
        {active.map((m) => (
          <Link key={m.id} href={`/@${m.handle}`} className="fx-chat__channel" style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Avatar author={m} size={28} /> {m.displayName} {m.role === "owner" ? <span className="fx-muted" style={{ fontSize: 12 }}>· started it</span> : null}
          </Link>
        ))}
        {invited.length ? <p className="fx-muted" style={{ fontSize: 13, margin: "14px 10px 4px" }}>Invited</p> : null}
        {invited.map((m) => (
          <span key={m.id} className="fx-chat__channel" style={{ display: "flex", gap: 10, alignItems: "center", opacity: 0.6 }}>
            <Avatar author={m} size={28} /> {m.displayName}
          </span>
        ))}
        {member ? (
          <button
            className="fx-btn fx-btn--ghost"
            style={{ marginTop: 16 }}
            onClick={() => confirm(c.viewerRole === "owner" ? "Delete this circle for everyone?" : "Leave this circle?") && leave.mutate()}
          >
            {c.viewerRole === "owner" ? "Delete circle" : "Leave circle"}
          </button>
        ) : null}
      </nav>
      <section className="fx-chat__main">
        <header className="fx-chat__head">
          <strong>{c.name}</strong>
          <span className="fx-muted">{active.length} member{active.length === 1 ? "" : "s"} · private</span>
        </header>
        {!member ? (
          <div className="fx-feed--center" style={{ flex: 1 }}>
            <p>You&apos;re invited to this circle.</p>
            <Link className="fx-btn fx-btn--primary" href="/circles">See invitation</Link>
          </div>
        ) : (
          <>
            <div className="fx-chat__messages">
              {list.map((m) => (
                <div key={m.id} className="fx-comment" style={m.held ? { opacity: 0.55 } : undefined}>
                  <Avatar author={m.author} size={36} />
                  <div>
                    <p className="fx-comment__who">{m.author.displayName} <span className="fx-muted">· {ago(m.createdAt)}{m.held ? " · being checked" : ""}</span></p>
                    <p className="fx-comment__body">{m.body}</p>
                  </div>
                </div>
              ))}
              {messages.hasNextPage ? <button className="fx-btn fx-btn--ghost" onClick={() => messages.fetchNextPage()}>Earlier messages</button> : null}
              {!messages.isPending && !list.length ? <p className="fx-muted fx-pad">No messages yet. Start the conversation.</p> : null}
            </div>
            <form className="fx-composer" onSubmit={(e) => (e.preventDefault(), draft.trim() && send.mutate(draft.trim()))}>
              {note ? <p className="fx-composer__note">{note}</p> : null}
              <div className="fx-composer__row">
                <input value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} placeholder={`Message ${c.name}`} aria-label="Message" />
                <button className="fx-btn fx-btn--primary" disabled={!draft.trim() || send.isPending}>Send</button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
