"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/forooms-api";

/**
 * Staff: the team inbox. Every new member gets a welcome message from
 * @forooms; their replies land here, and staff answer as Forooms.
 * From GET/POST /team-inbox.
 */

type Member = { id: string; handle: string; displayName: string; avatarUrl: string | null; avatarColor: string };
type Conversation = {
  roomId: string;
  member: Member;
  lastMessageAt: string | null;
  lastPreview: string;
  lastFromTeam: boolean;
  replied: boolean;
  unread: boolean;
};
type Message = { id: string; body: string; fromTeam: boolean; held: boolean; createdAt: string };

const when = (iso: string | null) => {
  if (!iso) return "";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 60 / 24)}d ago`;
};

export function Inbox() {
  const [all, setAll] = useState(false);
  const [list, setList] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ conversations: Conversation[] }>("/team-inbox")
      .then((d) => setList(d.conversations))
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [load]);

  // By default only people who wrote back; everyone else just got the welcome.
  const shown = (list ?? []).filter((c) => all || c.replied);
  const unread = (list ?? []).filter((c) => c.unread).length;

  return (
    <section className="adm__section">
      <div className="adm__bar">
        <button className={`adm__chip ${!all ? "is-on" : ""}`} onClick={() => setAll(false)}>
          Replies{unread ? ` (${unread} new)` : ""}
        </button>
        <button className={`adm__chip ${all ? "is-on" : ""}`} onClick={() => setAll(true)}>
          Everyone welcomed
        </button>
      </div>
      <p className="adm__muted">
        Members&apos; replies to the welcome message from @forooms. Your answers are sent as Forooms.
      </p>
      {error ? <p className="adm__error">{error}</p> : null}
      {list && !shown.length ? <p className="adm__muted">{all ? "Nobody has been welcomed yet." : "No replies yet."}</p> : null}

      <div className="adm__grid adm__grid--two" style={{ alignItems: "start" }}>
        <div className="adm__card" style={{ padding: 0, overflow: "hidden" }}>
          {shown.map((c) => (
            <button
              key={c.roomId}
              onClick={() => setOpen(c.roomId)}
              style={{
                display: "flex",
                gap: 12,
                width: "100%",
                padding: "12px 14px",
                textAlign: "left",
                background: c.roomId === open ? "rgba(236,88,0,0.12)" : "transparent",
                borderBottom: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <Avatar member={c.member} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ display: "block" }}>
                  {c.member.displayName} {c.unread ? <span className="adm__tag adm__tag--urgent">new</span> : null}
                </strong>
                <span className="adm__muted" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {c.lastFromTeam ? "You: " : ""}
                  {c.lastPreview}
                </span>
              </span>
              <span className="adm__muted" style={{ whiteSpace: "nowrap", fontSize: 12 }}>{when(c.lastMessageAt)}</span>
            </button>
          ))}
        </div>
        {open ? <Thread key={open} roomId={open} onSent={load} /> : <p className="adm__muted">Pick a conversation.</p>}
      </div>
    </section>
  );
}

function Avatar({ member }: { member: Member }) {
  return member.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={member.avatarUrl} alt="" width={36} height={36} style={{ borderRadius: 18, objectFit: "cover", flexShrink: 0 }} />
  ) : (
    <span
      aria-hidden
      style={{ width: 36, height: 36, borderRadius: 18, background: member.avatarColor, display: "grid", placeItems: "center", fontWeight: 700, flexShrink: 0 }}
    >
      {member.displayName.charAt(0).toUpperCase()}
    </span>
  );
}

function Thread({ roomId, onSent }: { roomId: string; onSent: () => void }) {
  const [member, setMember] = useState<Member | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api<{ member: Member | null; messages: Message[] }>(`/team-inbox/${roomId}`)
      .then((d) => {
        if (!live) return;
        setMember(d.member);
        setMessages(d.messages);
        onSent(); // opening marks it read; refresh the list's "new" tags
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [roomId, onSent]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const { message } = await api<{ message: Message }>(`/team-inbox/${roomId}`, { method: "POST", json: { body } });
      setMessages((m) => [...(m ?? []), message]);
      setDraft("");
      onSent();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="adm__card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {member ? (
        <div className="adm__who" style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <Avatar member={member} />
          <span>
            <strong>{member.displayName}</strong> <span className="adm__muted">@{member.handle}</span>
          </span>
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 460, overflowY: "auto" }}>
        {(messages ?? []).map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: m.fromTeam ? "flex-end" : "flex-start",
              maxWidth: "80%",
              padding: "8px 12px",
              borderRadius: 16,
              whiteSpace: "pre-wrap",
              background: m.fromTeam ? "#EC5800" : "rgba(255,255,255,0.08)",
              color: "#fff",
              opacity: m.held ? 0.6 : 1,
            }}
          >
            {m.body}
            <div style={{ fontSize: 11, opacity: 0.7, marginTop: 4 }}>{m.held ? "Held for review" : when(m.createdAt)}</div>
          </div>
        ))}
      </div>
      {error ? <p className="adm__error">{error}</p> : null}
      <textarea
        className="adm__field"
        rows={3}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Reply as Forooms…"
        maxLength={2000}
      />
      <div className="adm__actions">
        <button className="adm__btn" disabled={!draft.trim() || sending} onClick={send}>
          {sending ? "Sending…" : "Send as Forooms"}
        </button>
      </div>
    </div>
  );
}
