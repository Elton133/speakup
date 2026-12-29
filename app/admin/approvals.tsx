"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/forooms-api";

/**
 * Staff: new forooms waiting for approval. Approve to open it, or decline with
 * a note the creator will see. From GET /forums/review/pending and
 * POST /forums/:id/review.
 */

type Pending = {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  createdAt: string;
  createdBy: { displayName: string; handle: string } | null;
};

const when = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 60) return `${m}m ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 60 / 24)}d ago`;
};

export function Approvals() {
  const [list, setList] = useState<Pending[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ forums: Pending[] }>("/forums/review/pending")
      .then((d) => setList(d.forums))
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function decide(f: Pending, decision: "approve" | "decline") {
    let note = "";
    if (decision === "decline") {
      const typed = window.prompt(`Why isn't “${f.name}” approved? The creator will see this note.`, "");
      if (typed === null) return;
      note = typed.trim();
    }
    setBusy(f.id);
    setError(null);
    try {
      await api(`/forums/${f.id}/review`, { method: "POST", json: { decision, note } });
      setList((l) => (l ?? []).filter((x) => x.id !== f.id));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="adm__section">
      <p className="adm__muted">New forooms wait here until the team approves them. Only their creator can see them until then.</p>
      {error ? <p className="adm__error">{error}</p> : null}
      {list && !list.length ? <p className="adm__muted">Nothing waiting. 🎉</p> : null}
      <div className="adm__cards">
        {(list ?? []).map((f) => (
          <article key={f.id} className="adm__card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <strong style={{ fontSize: 18 }}>{f.name}</strong>
            {f.description ? <p style={{ margin: 0 }}>{f.description}</p> : <p className="adm__muted" style={{ margin: 0 }}>No description</p>}
            <p className="adm__meta" style={{ margin: 0 }}>
              {f.categoryId} · by {f.createdBy ? `${f.createdBy.displayName} (@${f.createdBy.handle})` : "someone"} · {when(f.createdAt)}
            </p>
            <div className="adm__actions">
              <button className="adm__btn" disabled={busy === f.id} onClick={() => decide(f, "approve")}>
                Approve
              </button>
              <button className="adm__btn adm__btn--danger" disabled={busy === f.id} onClick={() => decide(f, "decline")}>
                Decline
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
