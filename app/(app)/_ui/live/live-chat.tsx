"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "../../../lib/forooms-api";
import { useLive } from "../../../lib/live";
import { CloseIcon, FlagIcon } from "../icons";
import { useToast } from "../motion";
import { Face, REPORT_REASONS, SendGlyph, Sheet } from "./live-bits";

/**
 * The live room's chat. On computers it's a panel beside the room, always
 * open; on phones it's a sheet over the room (`open`). Lines are screened by
 * the server before anyone sees them; anyone else's line can be reported.
 */
export function LiveChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  const live = useLive();
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);

  // Keep the newest line in view as lines arrive.
  const count = live.chat.length;
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, open]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    const ok = await live.say(body);
    setSending(false);
    if (ok) setDraft("");
  }

  function report(reason: string) {
    const id = reportId;
    setReportId(null);
    if (!id) return;
    api("/reports", { method: "POST", json: { targetType: "live_message", targetId: id, reason } }).catch(() => undefined);
    toast("Thanks. We'll take a look.");
  }

  const myId = live.people.find((p) => p.me)?.id;
  const on = live.status === "live" && Boolean(live.room);

  return (
    <>
      {open ? <div className="lv-chat__scrim" onClick={onClose} aria-hidden="true" /> : null}
      <aside className={`lv-chat ${open ? "is-open" : ""}`} aria-label="Room chat">
        <header className="lv-chat__head">
          <h2>room chat</h2>
          <button type="button" className="lv-round lv-round--sm lv-chat__close" aria-label="Close chat" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </header>
        <div ref={list} className="lv-chat__list" aria-live="polite">
          {live.chat.length ? (
            live.chat.map((m) => {
              const mine = m.author.id === myId;
              return (
                <div key={m.id} className="lv-chat__line">
                  <Face name={m.author.displayName} url={m.author.avatarUrl} color={m.author.avatarColor} size={30} radius={10} />
                  <p>
                    <strong>{mine ? "you" : m.author.displayName} </strong>
                    {m.body}
                  </p>
                  {!mine ? (
                    <button type="button" className="lv-chat__report" aria-label={`Report ${m.author.displayName}'s message`} title="Report" onClick={() => setReportId(m.id)}>
                      <FlagIcon size={15} />
                    </button>
                  ) : null}
                </div>
              );
            })
          ) : (
            <p className="lv-chat__empty">no messages yet. say hi to the room 👋</p>
          )}
        </div>
        <form className="lv-chat__form" onSubmit={send}>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={on ? "send chat" : "the room has ended"}
            disabled={!on}
            maxLength={300}
            enterKeyHint="send"
            aria-label="Chat message"
          />
          <button type="submit" className={`lv-chat__send ${draft.trim() ? "is-ready" : ""}`} aria-label="Send" disabled={!draft.trim() || sending}>
            <SendGlyph />
          </button>
        </form>
      </aside>
      <Sheet open={Boolean(reportId)} onClose={() => setReportId(null)} title="report message">
        <p className="lv-sheet__lead">Why are you reporting this? Only our team sees it.</p>
        <div className="lv-group">
          {REPORT_REASONS.map((r) => (
            <button key={r} type="button" className="lv-row" onClick={() => report(r)}>
              {r.toLowerCase()}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
