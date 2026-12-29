"use client";

import { useEffect, useState } from "react";
import { api } from "../lib/forooms-api";

/** Staff: is Forooms growing, and do people come back? From GET /metrics/growth. */

type Day = { day: string; signups: number; active: number; visitors: number; posts: number; replies: number };
type Growth = {
  window: { days: number; from: string; to: string };
  series: Day[];
  totals: { signups: number; posts: number; replies: number; activeToday: number; active7: number; active30: number };
  retention: {
    nextDay: { cohort: number; returned: number; rate: number | null };
    firstWeek: { cohort: number; returned: number; rate: number | null };
  };
  topics: { topic: string; posts: number }[];
  forums: { id: string; name: string; messages: number; people: number }[];
  push: { sentWeb: number; sentPhone: number; openedWeb: number; openedPhone: number; openRate: number | null; openRatePhone: number | null };
  shares: { made: number; arrivals: number };
};

const ORANGE = "#EC5800";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const label = (day: string) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
const pct = (v: number | null) => (v === null ? "Not enough yet" : `${v}%`);

export function Growth() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Growth | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api<Growth>(`/metrics/growth?days=${days}`)
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [days]);

  return (
    <section className="adm__section">
      <div className="adm__bar">
        {[7, 30, 90].map((d) => (
          <button
            key={d}
            className={`adm__chip ${d === days ? "is-on" : ""}`}
            onClick={() => {
              setData(null);
              setError(null);
              setDays(d);
            }}
          >
            {d} days
          </button>
        ))}
      </div>
      <p className="adm__muted">Are people arriving, and do they come back? Days are in UTC. Today is still in progress.</p>
      {error ? <p className="adm__error">{error}</p> : null}
      {!data ? (
        error ? null : <p className="adm__muted">Loading…</p>
      ) : (
        <>
          <div className="adm__grid">
            <Stat label="Active today" value={data.totals.activeToday} sub="signed-in people" />
            <Stat label="Active, last 7 days" value={data.totals.active7} />
            <Stat label="Active, last 30 days" value={data.totals.active30} />
            <Stat label="New accounts" value={data.totals.signups} sub={`in ${data.window.days} days`} />
            <Stat
              label="Came back next day"
              value={pct(data.retention.nextDay.rate)}
              sub={data.retention.nextDay.cohort ? `${data.retention.nextDay.returned} of ${data.retention.nextDay.cohort} new people` : "needs a full day after sign-up"}
            />
            <Stat
              label="Came back in first week"
              value={pct(data.retention.firstWeek.rate)}
              sub={data.retention.firstWeek.cohort ? `${data.retention.firstWeek.returned} of ${data.retention.firstWeek.cohort} new people` : "needs a full week after sign-up"}
            />
            <Stat label="Posts" value={data.totals.posts} sub={`${data.totals.replies} replies`} />
            <Stat
              label="Push opened (phones)"
              value={data.push.openRatePhone === null ? "None sent" : `${data.push.openRatePhone}%`}
              sub={`${data.push.openedPhone} of ${data.push.sentPhone} sent`}
            />
            <Stat
              label="Push opened (web)"
              value={data.push.openRate === null ? "None sent" : `${data.push.openRate}%`}
              sub={`${data.push.openedWeb} of ${data.push.sentWeb} sent`}
            />
            <Stat label="Visits from shared links" value={data.shares.arrivals} sub={`${data.shares.made} shares made`} />
          </div>

          <Chart title="Active people per day" note="Signed-in people who used Forooms that day. Lighter: signed-out visitors." days={data.series} bars={[{ key: "active", color: ORANGE }]} ghost="visitors" />
          <Chart title="New accounts per day" days={data.series} bars={[{ key: "signups", color: "#f2c14e" }]} />
          <Chart title="Posts and replies per day" note="Orange: posts. Teal: replies." days={data.series} bars={[{ key: "posts", color: ORANGE }, { key: "replies", color: "#27A79A" }]} />

          <div className="adm__grid adm__grid--two">
            <Ranked title="Busiest topics" rows={data.topics.map((t) => ({ name: t.topic, value: t.posts, unit: t.posts === 1 ? "post" : "posts" }))} empty="No topic posts in this window." />
            <Ranked title="Busiest forums" rows={data.forums.map((f) => ({ name: f.name, value: f.messages, unit: `${f.messages === 1 ? "message" : "messages"} · ${f.people} ${f.people === 1 ? "person" : "people"}` }))} empty="No forum messages in this window." />
          </div>
        </>
      )}
    </section>
  );
}

function Stat({ label: name, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="adm__stat">
      <span className="adm__muted">{name}</span>
      <strong>{value}</strong>
      {sub ? <span className="adm__muted">{sub}</span> : null}
    </div>
  );
}

/**
 * Daily bars. Several `bars` stack (they add up: posts + replies = all
 * writing). `ghost` draws a faint bar behind, for a related count.
 */
function Chart({ title, note, days, bars, ghost }: { title: string; note?: string; days: Day[]; bars: { key: keyof Day; color: string }[]; ghost?: keyof Day }) {
  const W = 960;
  const H = 180;
  const pad = { left: 36, right: 8, top: 10, bottom: 24 };
  const total = (d: Day) => bars.reduce((n, b) => n + Number(d[b.key]), 0);
  const max = Math.max(1, ...days.map((d) => Math.max(total(d), ghost ? Number(d[ghost]) : 0)));
  const step = (W - pad.left - pad.right) / days.length;
  const barW = Math.max(2, step * 0.7);
  const y = (v: number) => pad.top + (H - pad.top - pad.bottom) * (1 - v / max);
  const ticks = [0, Math.round(max / 2), max];
  const labelEvery = Math.ceil(days.length / 8);

  return (
    <div className="adm__stat adm__stat--wide">
      <strong className="adm__charttitle">{title}</strong>
      {note ? <span className="adm__muted">{note}</span> : null}
      <svg viewBox={`0 0 ${W} ${H}`} className="adm__chart" role="img" aria-label={title}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} stroke="#2e2e2b" />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8a8a84">{t}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = pad.left + i * step + (step - barW) / 2;
          let base = 0;
          return (
            <g key={d.day}>
              <title>{`${label(d.day)}: ${bars.map((b) => `${String(b.key)} ${d[b.key]}`).join(", ")}${ghost ? `, ${String(ghost)} ${d[ghost]}` : ""}`}</title>
              {ghost ? <rect x={x} y={y(Number(d[ghost]))} width={barW} height={y(0) - y(Number(d[ghost]))} fill="#ffffff" opacity="0.12" rx="2" /> : null}
              {bars.map((b) => {
                const v = Number(d[b.key]);
                const top = y(base + v);
                const rect = <rect key={String(b.key)} x={x} y={top} width={barW} height={y(base) - top} fill={b.color} rx="2" />;
                base += v;
                return rect;
              })}
              {i % labelEvery === 0 ? (
                <text x={x + barW / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#8a8a84">{label(d.day)}</text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Ranked({ title, rows, empty }: { title: string; rows: { name: string; value: number; unit: string }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="adm__stat">
      <strong className="adm__charttitle">{title}</strong>
      {rows.length ? (
        <ol className="adm__ranked">
          {rows.map((r) => (
            <li key={r.name}>
              <span className="adm__rankname">{r.name}</span>
              <span className="adm__rankbar"><i style={{ width: `${(r.value / max) * 100}%` }} /></span>
              <span className="adm__muted">{r.value} {r.unit}</span>
            </li>
          ))}
        </ol>
      ) : (
        <span className="adm__muted">{empty}</span>
      )}
    </div>
  );
}
