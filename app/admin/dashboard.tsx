"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, bootstrap, signOut, useSession } from "../lib/forooms-api";
import { Brand } from "../components/brand";
import { Growth } from "./growth";
import { Inbox } from "./inbox";
import { OfficialPosts } from "./official";
import { Approvals } from "./approvals";

/**
 * The staff dashboard: everything moderators and admins need, on the same API
 * as the app. Staff are ordinary accounts with role "moderator" or "admin"
 * (set in the database, never through the API); every request is checked on
 * the server, so this page hiding a button is convenience, not security.
 */

type Tab = "queue" | "approvals" | "inbox" | "official" | "growth" | "health" | "editorial" | "daily" | "outreach";

type Case = {
  id: string;
  targetType: string;
  targetId: string;
  status: string;
  sources: string[];
  categories: string[];
  reportCount: number;
  priority: number;
  snapshot: string;
  createdAt: string;
  resolution?: string | null;
  author: { id: string; displayName: string; handle: string; standing?: { state: string; strikes: number } } | null;
};

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${m}m ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 60 / 24)}d ago`;
};

export function Dashboard() {
  const session = useSession();
  const [tab, setTab] = useState<Tab>("queue");

  useEffect(() => {
    void bootstrap();
  }, []);

  if (session.status === "loading") return <main className="adm adm--center">Loading…</main>;
  if (session.status === "signedOut") {
    return (
      <main className="adm adm--center">
        <p>Sign in with a staff account to continue.</p>
        <Link className="adm__btn" href="/signin">Sign in</Link>
      </main>
    );
  }
  const role = session.user?.role;
  if (role !== "moderator" && role !== "admin") {
    return (
      <main className="adm adm--center">
        <p>This area is for the <Brand /> team.</p>
        <button className="adm__btn adm__btn--quiet" onClick={() => signOut()}>Sign out</button>
      </main>
    );
  }

  return (
    <main className="adm">
      <header className="adm__top">
        <strong><Brand /> staff</strong>
        <nav className="adm__tabs">
          {(["queue", "approvals", "inbox", "official", "growth", "health", "editorial", "daily", "outreach"] as const).map((t) => (
            <button key={t} className={t === tab ? "is-on" : ""} onClick={() => setTab(t)}>
              {{ queue: "Review queue", approvals: "Approvals", inbox: "Inbox", official: "Post as Forooms", growth: "Growth", health: "Feed health", editorial: "Editorial", daily: "Daily question", outreach: "Outreach" }[t]}
            </button>
          ))}
        </nav>
        <span className="adm__who">
          {session.user?.displayName} · {role}
          <button className="adm__link" onClick={() => signOut()}>Sign out</button>
        </span>
      </header>
      {tab === "queue" ? <Queue isAdmin={role === "admin"} /> : null}
      {tab === "approvals" ? <Approvals /> : null}
      {tab === "inbox" ? <Inbox /> : null}
      {tab === "official" ? <OfficialPosts /> : null}
      {tab === "growth" ? <Growth /> : null}
      {tab === "health" ? <Health /> : null}
      {tab === "editorial" ? <Editorial /> : null}
      {tab === "daily" ? <Daily /> : null}
      {tab === "outreach" ? <Outreach /> : null}
    </main>
  );
}

/* --------------------------------------------------------------- queue ---- */

function Queue({ isAdmin }: { isAdmin: boolean }) {
  const [status, setStatus] = useState<"open" | "actioned" | "dismissed">("open");
  const [cases, setCases] = useState<Case[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ cases: Case[] }>(`/reports/queue?status=${status}`)
      .then((r) => setCases(r.cases))
      .catch((e: Error) => setError(e.message));
  }, [status]);
  useEffect(load, [load]);

  async function resolve(c: Case, action: "dismiss" | "remove" | "warn" | "suspend") {
    if (action === "suspend" && !confirm(`Suspend ${c.author?.displayName ?? "this account"}? They are signed out everywhere and their posts are hidden.`)) return;
    const note = action === "dismiss" ? undefined : prompt("Note for the record (optional)") ?? undefined;
    try {
      await api(`/reports/cases/${c.id}/resolve`, { method: "POST", json: { action, note } });
      setCases((list) => list?.filter((x) => x.id !== c.id) ?? null);
    } catch (e) {
      alert(e instanceof ApiError ? e.message : "That didn't work.");
    }
  }

  return (
    <section className="adm__section">
      <div className="adm__bar">
        {(["open", "actioned", "dismissed"] as const).map((s) => (
          <button
            key={s}
            className={`adm__chip ${s === status ? "is-on" : ""}`}
            onClick={() => {
              setCases(null);
              setStatus(s);
            }}
          >
            {s}
          </button>
        ))}
        <button className="adm__link" onClick={load}>Refresh</button>
      </div>
      {error ? <p className="adm__error">{error}</p> : null}
      {!cases ? <p className="adm__muted">Loading…</p> : cases.length === 0 ? <p className="adm__muted">Nothing here. 🎉</p> : null}
      <div className="adm__cards">
        {cases?.map((c) => (
          <article key={c.id} className={`adm__card ${c.priority >= 10 ? "is-urgent" : ""}`}>
            <div className="adm__meta">
              <span className="adm__tag">{c.targetType}</span>
              {c.priority >= 10 ? <span className="adm__tag adm__tag--urgent">urgent</span> : null}
              {c.categories.map((k) => <span key={k} className="adm__tag">{k}</span>)}
              <span className="adm__muted">{c.reportCount ? `${c.reportCount} report${c.reportCount === 1 ? "" : "s"} · ` : ""}{c.sources.join(", ")} · {ago(c.createdAt)}</span>
            </div>
            <blockquote>{c.snapshot || <em>(no text)</em>}</blockquote>
            <div className="adm__meta">
              {c.author ? (
                <span>
                  {c.author.displayName} <span className="adm__muted">@{c.author.handle} · {c.author.standing?.state ?? "good"}, {c.author.standing?.strikes ?? 0} strikes</span>
                </span>
              ) : <span className="adm__muted">Unknown author</span>}
            </div>
            {status === "open" ? (
              <div className="adm__actions">
                <button className="adm__btn adm__btn--quiet" onClick={() => resolve(c, "dismiss")}>Looks fine</button>
                <button className="adm__btn" onClick={() => resolve(c, "remove")}>Remove</button>
                <button className="adm__btn" onClick={() => resolve(c, "warn")}>Remove + warn</button>
                {isAdmin ? <button className="adm__btn adm__btn--danger" onClick={() => resolve(c, "suspend")}>Suspend</button> : null}
              </div>
            ) : (
              <p className="adm__muted">{c.resolution}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- health ---- */

type HealthReport = {
  window: { days: number; impressions: number; people: number };
  relevance: Record<string, number>;
  conversation: { threads: number; meaningfulReplyShare: number; voicesPerThread: number; reportsPer1k: number; moderation: Record<string, number> };
  discovery: { topicsValuedPerPerson: number; valuedBySource: Record<string, number> };
  control: Record<string, number>;
};

const LABELS: Record<string, string> = {
  openRate: "Opens per 1k views",
  savesPer1k: "Saves per 1k views",
  sharesPer1k: "Shares per 1k views",
  moreLikeThisPer1k: "“More like this” per 1k",
  notInterestedPer1k: "“Not interested” per 1k",
  personalizationOff: "People with personalisation off",
  topicsMuted: "Topics muted this period",
  notInterested: "“Not interested” taps",
};

function Health() {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<HealthReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<HealthReport>(`/feed/metrics?days=${days}`).then(setData).catch((e: Error) => setError(e.message));
  }, [days]);

  return (
    <section className="adm__section">
      <div className="adm__bar">
        {[1, 7, 30].map((d) => (
          <button
            key={d}
            className={`adm__chip ${d === days ? "is-on" : ""}`}
            onClick={() => {
              setData(null);
              setDays(d);
            }}
          >{d === 1 ? "24 hours" : `${d} days`}</button>
        ))}
      </div>
      <p className="adm__muted">What the feed is for: things worth keeping, real conversation, new ground, and people in control. Not time spent.</p>
      {error ? <p className="adm__error">{error}</p> : null}
      {!data ? <p className="adm__muted">Loading…</p> : (
        <div className="adm__grid">
          <Stat label="Views" value={data.window.impressions} sub={`${data.window.people} people`} />
          {Object.entries(data.relevance).map(([k, v]) => <Stat key={k} label={LABELS[k] ?? k} value={v} />)}
          <Stat label="Thoughtful replies" value={`${Math.round(data.conversation.meaningfulReplyShare * 100)}%`} sub="of all replies" />
          <Stat label="Voices per thread" value={data.conversation.voicesPerThread} />
          <Stat label="Reports per 1k views" value={data.conversation.reportsPer1k} />
          <Stat label="Open review cases" value={data.conversation.moderation.open ?? 0} />
          <Stat label="Topics valued per person" value={data.discovery.topicsValuedPerPerson} sub="falling = narrowing feeds" />
          {Object.entries(data.control).map(([k, v]) => <Stat key={k} label={LABELS[k] ?? k} value={v} />)}
          <div className="adm__stat adm__stat--wide">
            <span className="adm__muted">What people valued, by feed source</span>
            <div className="adm__meta">
              {Object.entries(data.discovery.valuedBySource).map(([k, v]) => <span key={k} className="adm__tag">{k}: {v}</span>)}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="adm__stat">
      <span className="adm__muted">{label}</span>
      <strong>{value}</strong>
      {sub ? <span className="adm__muted">{sub}</span> : null}
    </div>
  );
}

/* ----------------------------------------------------------- editorial ---- */

function Editorial() {
  const [postId, setPostId] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  async function run(feature: boolean) {
    const id = postId.trim().split("/").pop() ?? "";
    try {
      await api(`/feed/editorial/${id}`, { method: feature ? "POST" : "DELETE" });
      setMsg(feature ? "Featured. It joins editorial picks in people's feeds for 30 days." : "Removed from editorial picks.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "That didn't work.");
    }
  }
  return (
    <section className="adm__section adm__narrow">
      <h2>Editorial picks</h2>
      <p className="adm__muted">Picks fill about one slot in ten for everyone, and much more of a new member&apos;s first feed. Choose posts that start good conversations, not the most popular ones.</p>
      <label className="adm__field">Post id or link<input value={postId} onChange={(e) => setPostId(e.target.value)} placeholder="6b1c0a5c47dcc438c64739f8" /></label>
      <div className="adm__actions">
        <button className="adm__btn" onClick={() => run(true)}>Feature</button>
        <button className="adm__btn adm__btn--quiet" onClick={() => run(false)}>Un-feature</button>
      </div>
      {msg ? <p>{msg}</p> : null}
    </section>
  );
}

/* --------------------------------------------------------------- daily ---- */

function Daily() {
  const [date, setDate] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  async function save() {
    try {
      await api("/daily/questions", { method: "POST", json: { date, text } });
      setMsg(`Scheduled for ${date}.`);
      setText("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "That didn't work.");
    }
  }
  return (
    <section className="adm__section adm__narrow">
      <h2>Schedule today&apos;s question</h2>
      <p className="adm__muted">Days without a scheduled question use the starter bank. Keep it warm and plain: a question anyone can answer.</p>
      <label className="adm__field">Day (UTC)<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="adm__field">Question<input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="What's one thing a show taught you this week?" /></label>
      <button className="adm__btn" disabled={text.trim().length < 5} onClick={save}>Schedule</button>
      {msg ? <p>{msg}</p> : null}
    </section>
  );
}

/* ------------------------------------------------------------ outreach ---- */

type OutreachEvent = { id: string; title: string; startsAt: string | null; capacity: number; volunteerCount: number; status: string; publicLocation: string };
type Volunteer = { user: { id: string; displayName: string } | null; age: number | null; status: string; emergencyContactName: string; emergencyContactPhone: string };

function Outreach() {
  const [events, setEvents] = useState<OutreachEvent[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [volunteers, setVolunteers] = useState<Volunteer[] | null>(null);
  const [draft, setDraft] = useState({ title: "", summary: "", partnerName: "", publicLocation: "", startsAt: "", capacity: 10, minAge: 16 });

  const load = useCallback(() => {
    api<{ events: OutreachEvent[] }>("/outreach").then((r) => setEvents(r.events)).catch(() => setEvents([]));
  }, []);
  useEffect(load, [load]);

  async function show(id: string) {
    setOpen(id);
    setVolunteers(null);
    const r = await api<{ volunteers: Volunteer[] }>(`/outreach/${id}/volunteers`);
    setVolunteers(r.volunteers);
  }
  async function setStatus(eventId: string, userId: string, status: string) {
    await api(`/outreach/${eventId}/volunteers/${userId}`, { method: "POST", json: { status } });
    void show(eventId);
    load();
  }
  async function create() {
    await api("/outreach", {
      method: "POST",
      json: { ...draft, startsAt: draft.startsAt ? new Date(draft.startsAt).toISOString() : null, status: "confirmed" },
    });
    setDraft({ title: "", summary: "", partnerName: "", publicLocation: "", startsAt: "", capacity: 10, minAge: 16 });
    load();
  }

  return (
    <section className="adm__section">
      <div className="adm__cards">
        {events?.map((e) => (
          <article key={e.id} className="adm__card">
            <div className="adm__meta">
              <strong>{e.title}</strong>
              <span className="adm__muted">{e.startsAt ? new Date(e.startsAt).toLocaleString() : "No date"} · {e.publicLocation} · {e.volunteerCount}/{e.capacity}</span>
            </div>
            <button className="adm__link" onClick={() => show(e.id)}>Volunteers</button>
            {open === e.id ? (
              !volunteers ? <p className="adm__muted">Loading…</p> : volunteers.length === 0 ? <p className="adm__muted">No requests yet.</p> : (
                <table className="adm__table">
                  <tbody>
                    {volunteers.map((v) => (
                      <tr key={v.user?.id}>
                        <td>{v.user?.displayName}{v.age !== null && v.age < 18 ? <span className="adm__tag adm__tag--urgent">under 18</span> : null}</td>
                        <td>{v.status}</td>
                        <td className="adm__muted">{v.emergencyContactName} · {v.emergencyContactPhone}</td>
                        <td>
                          {["confirmed", "waitlisted", "declined", "attended"].map((s) => (
                            <button key={s} className="adm__link" onClick={() => v.user && setStatus(e.id, v.user.id, s)}>{s}</button>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : null}
          </article>
        ))}
      </div>
      <div className="adm__narrow">
        <h2>New event</h2>
        <label className="adm__field">Title<input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
        <label className="adm__field">Summary<input value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} /></label>
        <label className="adm__field">Partner<input value={draft.partnerName} onChange={(e) => setDraft({ ...draft, partnerName: e.target.value })} /></label>
        <label className="adm__field">Public meeting point (never a private address)<input value={draft.publicLocation} onChange={(e) => setDraft({ ...draft, publicLocation: e.target.value })} /></label>
        <label className="adm__field">Starts<input type="datetime-local" value={draft.startsAt} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })} /></label>
        <div className="adm__actions">
          <label className="adm__field">Places<input type="number" min={1} value={draft.capacity} onChange={(e) => setDraft({ ...draft, capacity: Number(e.target.value) })} /></label>
          <label className="adm__field">Minimum age<input type="number" min={13} value={draft.minAge} onChange={(e) => setDraft({ ...draft, minAge: Number(e.target.value) })} /></label>
        </div>
        <button className="adm__btn" disabled={draft.title.trim().length < 3} onClick={create}>Publish event</button>
      </div>
    </section>
  );
}
