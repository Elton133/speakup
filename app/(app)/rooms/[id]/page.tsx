"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../../lib/forooms-api";
import { useLiveRoom } from "../../../lib/realtime";
import type { Author } from "../../../lib/types";
import { Avatar, ago } from "../../_ui/post-bits";
import { spring } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";

type Message = { id: string; roomId: string; authorId: string; fromMe: boolean; body: string; createdAt: string; held?: boolean };
type Page = { room: { id: string; with: Author }; messages: Message[]; nextCursor: string | null };

/** One conversation: bubbles, newest at the bottom, live. */
export default function RoomPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const client = useQueryClient();
  const key = useMemo(() => ["room-messages", id] as const, [id]);
  const messages = useInfiniteQuery({
    queryKey: key,
    enabled: session.status === "signedIn",
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page>(`/rooms/${id}/messages${pageParam ? `?cursor=${pageParam}` : ""}`),
    getNextPageParam: (l: Page) => l.nextCursor ?? undefined,
    refetchInterval: 30_000,
  });
  useLiveRoom(key, id, session.user?.id);
  // Opening the conversation marks it read on the server; refresh the dot.
  const loaded = Boolean(messages.data);
  useEffect(() => {
    if (loaded) client.invalidateQueries({ queryKey: ["rooms"] });
  }, [loaded, client]);
  const other = messages.data?.pages[0]?.room.with;
  const list = messages.data?.pages.flatMap((p) => p.messages) ?? [];
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (body: string) => api<{ message: Message; moderation: { status: string } }>(`/rooms/${id}/messages`, { method: "POST", json: { body } }),
    onSuccess: (r) => {
      setDraft("");
      setNote(r.moderation.status === "held" ? "Your message will be delivered once it's been checked." : null);
      client.setQueryData<{ pages: Page[]; pageParams: unknown[] }>(key, (d) =>
        d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [r.message, ...p.messages.filter((m) => m.id !== r.message.id)] } : p)) } : d,
      );
      client.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: (err) => setNote(err instanceof Error ? err.message : "Couldn't send."),
  });

  if (session.status === "signedOut") return <div className="fx-page"><AuthButton className="fx-btn fx-btn--primary">Sign in</AuthButton></div>;
  if (messages.isError) return <div className="fx-page"><h1>This conversation isn&apos;t available.</h1><Link className="fx-btn" href="/rooms">All rooms</Link></div>;

  return (
    <div className="fx-chat">
      <section className="fx-chat__main">
        <header className="fx-chat__head">
          <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Link href="/rooms" className="fx-btn fx-btn--ghost" style={{ padding: "0 8px" }}>←</Link>
            {other ? (
              <Link href={`/@${other.handle}`} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Avatar author={other} size={36} />
                <strong>{other.displayName}</strong>
              </Link>
            ) : null}
          </span>
        </header>
        <div className="fx-chat__messages fx-bubbles">
          <AnimatePresence initial={false}>
            {list.map((m) => (
              <motion.div
                key={m.id}
                layout
                className={`fx-bubble ${m.fromMe ? "is-mine" : ""}`}
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: m.held ? 0.55 : 1, y: 0, scale: 1 }}
                transition={spring}
              >
                <span>{m.body}</span>
                <small>{m.held ? "Being checked" : ago(m.createdAt)}</small>
              </motion.div>
            ))}
          </AnimatePresence>
          {messages.hasNextPage ? <button className="fx-btn fx-btn--ghost" onClick={() => messages.fetchNextPage()}>Earlier messages</button> : null}
          {!messages.isPending && !list.length ? <p className="fx-muted fx-pad">Say hello.</p> : null}
        </div>
        <form className="fx-composer" onSubmit={(e) => (e.preventDefault(), draft.trim() && send.mutate(draft.trim()))}>
          {note ? <p className="fx-composer__note">{note}</p> : null}
          <div className="fx-composer__row">
            <input value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} placeholder="Message" aria-label="Message" />
            <button className="fx-btn fx-btn--primary" disabled={!draft.trim() || send.isPending}>Send</button>
          </div>
        </form>
      </section>
    </div>
  );
}
