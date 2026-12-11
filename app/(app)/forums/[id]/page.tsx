"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../../lib/forooms-api";
import { keys, useForum } from "../../../lib/queries";
import { useLiveChannel } from "../../../lib/realtime";
import type { ChannelMessage } from "../../../lib/types";
import { Avatar, ago } from "../../_ui/post-bits";
import { useAuthPrompt } from "../../_ui/providers";

type Page = { messages: ChannelMessage[]; nextCursor: string | null };

/** A forum: its rooms on the left, the live conversation in the middle. */
export default function ForumPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const prompt = useAuthPrompt();
  const client = useQueryClient();
  const forum = useForum(id);
  const [picked, setPicked] = useState<string | null>(null);
  const channelId = picked ?? forum.data?.liveChannelId ?? forum.data?.channels[0]?.id ?? null;
  const channel = forum.data?.channels.find((c) => c.id === channelId);
  const key = useMemo(() => ["forum-messages", id, channelId] as const, [id, channelId]);
  const signedIn = session.status === "signedIn";

  const messages = useInfiniteQuery({
    queryKey: key,
    enabled: Boolean(channelId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page>(`/forums/${id}/channels/${channelId}/messages${pageParam ? `?cursor=${pageParam}` : ""}`),
    getNextPageParam: (l: Page) => l.nextCursor ?? undefined,
    refetchInterval: 30_000,
  });
  const live = useLiveChannel(key, id, channelId, signedIn);
  const list = messages.data?.pages.flatMap((p) => p.messages) ?? [];

  const join = useMutation({
    mutationFn: (on: boolean) => api(`/forums/${id}/membership`, { method: on ? "POST" : "DELETE" }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.forum(id) }),
  });
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (body: string) => api<{ message: ChannelMessage; moderation: { status: string } }>(`/forums/${id}/channels/${channelId}/messages`, { method: "POST", json: { body } }),
    onSuccess: (r) => {
      setDraft("");
      setNote(r.moderation.status === "held" ? "Your message will appear once it's been checked." : null);
      if (r.moderation.status === "live") {
        client.setQueryData<{ pages: Page[]; pageParams: unknown[] }>(key, (d) =>
          d ? { ...d, pages: d.pages.map((p, i) => (i === 0 ? { ...p, messages: [r.message, ...p.messages.filter((m) => m.id !== r.message.id)] } : p)) } : d,
        );
      }
    },
    onError: (err) => setNote(err instanceof Error ? err.message : "Couldn't send."),
  });

  if (forum.isPending) return <div className="fx-spinner" />;
  if (!forum.data) return <div className="fx-page"><h1>This forum isn&apos;t available.</h1><Link className="fx-btn" href="/forums">All forums</Link></div>;
  const f = forum.data;
  const member = Boolean(f.viewerRole);

  return (
    <div className="fx-chat">
      <nav className="fx-chat__channels" aria-label="Rooms">
        <h2>{f.name}</h2>
        {f.channels.map((c) => (
          <button key={c.id} className={`fx-chat__channel ${c.id === channelId ? "is-on" : ""}`} onClick={() => setPicked(c.id)}>
            # {c.name} {c.activeNow ? <span className="fx-live">· {c.activeNow}</span> : null}
          </button>
        ))}
        <p className="fx-muted" style={{ fontSize: 13, margin: "16px 10px 0" }}>
          {f.memberCount} members · led by {f.moderators.map((m) => m.displayName).join(", ")}
        </p>
      </nav>
      <section className="fx-chat__main">
        <header className="fx-chat__head">
          <div>
            <strong># {channel?.name}</strong>
            {channel?.topic ? <span className="fx-muted"> · {channel.topic}</span> : null}
          </div>
          {member ? (
            f.viewerRole !== "owner" ? <button className="fx-btn fx-btn--ghost" onClick={() => join.mutate(false)}>Leave</button> : null
          ) : (
            <button className="fx-btn fx-btn--primary" onClick={() => (signedIn ? join.mutate(true) : prompt("Sign in to join this forum."))}>Join forum</button>
          )}
        </header>
        <div className="fx-chat__messages">
          {list.map((m) => (
            <div key={m.id} className="fx-comment">
              <Link href={`/@${m.author.handle}`}><Avatar author={m.author} size={36} /></Link>
              <div>
                <p className="fx-comment__who">{m.author.displayName} <span className="fx-muted">· {ago(m.createdAt)}</span></p>
                {m.replyTo ? <p className="fx-muted" style={{ margin: "0 0 4px", fontSize: 13 }}>↪ {m.replyTo.authorName}: {m.replyTo.body}</p> : null}
                <p className="fx-comment__body">{m.body}</p>
              </div>
            </div>
          ))}
          {messages.hasNextPage ? <button className="fx-btn fx-btn--ghost" onClick={() => messages.fetchNextPage()}>Earlier messages</button> : null}
          {!messages.isPending && !list.length ? <p className="fx-muted fx-pad">No messages yet. Say hello.</p> : null}
        </div>
        <div className="fx-typing">{live.typing.length ? `${live.typing.join(", ")} ${live.typing.length === 1 ? "is" : "are"} typing…` : ""}</div>
        {member ? (
          <form className="fx-composer" onSubmit={(e) => (e.preventDefault(), draft.trim() && send.mutate(draft.trim()))}>
            {note ? <p className="fx-composer__note">{note}</p> : null}
            <div className="fx-composer__row">
              <input value={draft} maxLength={2000} onChange={(e) => (setDraft(e.target.value), live.notifyTyping())} placeholder={`Message #${channel?.name ?? ""}`} aria-label="Message" />
              <button className="fx-btn fx-btn--primary" disabled={!draft.trim() || send.isPending}>Send</button>
            </div>
          </form>
        ) : (
          <div className="fx-composer"><p className="fx-muted" style={{ margin: 0 }}>Join the forum to take part.</p></div>
        )}
      </section>
    </div>
  );
}
