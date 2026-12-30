"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/forooms-api";

type Official = {
  account: { handle: string; displayName: string };
  followers: number;
  posts: { id: string; body: string; topic: string | null; createdAt: string; likes: number; replies: number }[];
};

const CARDS = ["aurora", "red-1", "red-2", "red-3", "red-4", "lagoon", "kente"] as const;
type Kind = "thought" | "question" | "poll";

/**
 * Post as Forooms: the official @forooms account, which every new member
 * follows. Staff write here; the post goes out from @forooms with the
 * official badge.
 */
export function OfficialPosts() {
  const [data, setData] = useState<Official | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("thought");
  const [body, setBody] = useState("");
  const [topic, setTopic] = useState("");
  const [card, setCard] = useState<string>("");
  const [options, setOptions] = useState(["", ""]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const load = useCallback(() => {
    api<Official>("/official")
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function post() {
    setBusy(true);
    setError(null);
    try {
      await api("/official/posts", {
        method: "POST",
        json: {
          body,
          kind,
          topic: topic || null,
          card: card || null,
          ...(kind === "poll" ? { pollOptions: options.map((o) => o.trim()).filter(Boolean) } : {}),
        },
      });
      setBody("");
      setOptions(["", ""]);
      setSent(true);
      setTimeout(() => setSent(false), 2500);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const ready = body.trim().length > 0 && (kind !== "poll" || options.filter((o) => o.trim()).length >= 2);

  return (
    <section className="adm__section">
      <p className="adm__muted">
        Posts go out from <strong>@{data?.account.handle ?? "forooms"}</strong>, the official account
        {data ? ` · ${data.followers} followers` : ""}. Every new member follows it.
      </p>
      {error ? <p className="adm__error">{error}</p> : null}

      <div className="adm__card adm__narrow">
        <div className="adm__bar">
          {(["thought", "question", "poll"] as const).map((k) => (
            <button key={k} className={`adm__chip ${kind === k ? "is-on" : ""}`} onClick={() => setKind(k)}>
              {k}
            </button>
          ))}
        </div>
        <label className="adm__field">
          {kind === "poll" ? "The question" : "Post"}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={600}
            rows={4}
            style={{ padding: 12, borderRadius: 10, border: "1px solid var(--line)", background: "#121212", color: "inherit", font: "inherit" }}
          />
        </label>
        {kind === "poll" ? (
          <div style={{ display: "grid", gap: 8 }}>
            {options.map((o, i) => (
              <label key={i} className="adm__field">
                Option {i + 1}
                <input value={o} maxLength={80} onChange={(e) => setOptions(options.map((x, n) => (n === i ? e.target.value : x)))} />
              </label>
            ))}
            {options.length < 4 ? (
              <button className="adm__btn adm__btn--quiet" onClick={() => setOptions([...options, ""])}>
                Add option
              </button>
            ) : null}
          </div>
        ) : null}
        <label className="adm__field">
          Topic (optional)
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Personal Development" />
        </label>
        <label className="adm__field">
          Card
          <select value={card} onChange={(e) => setCard(e.target.value)} style={{ height: 42, borderRadius: 10, background: "#121212", color: "inherit", border: "1px solid var(--line)" }}>
            <option value="">Pick one for me</option>
            {CARDS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <div className="adm__actions">
          <button className="adm__btn" disabled={!ready || busy} onClick={post}>
            {busy ? "Posting…" : "Post as Forooms"}
          </button>
          {sent ? <span className="adm__muted">Posted ✨</span> : null}
        </div>
      </div>

      <div className="adm__cards">
        {(data?.posts ?? []).map((p) => (
          <div key={p.id} className="adm__card">
            <div className="adm__meta">
              {p.topic ? <span className="adm__tag">{p.topic}</span> : null}
              <span className="adm__muted">{new Date(p.createdAt).toLocaleString()}</span>
              <span className="adm__muted">
                ♥ {p.likes} · 💬 {p.replies}
              </span>
            </div>
            <p style={{ margin: 0 }}>{p.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
