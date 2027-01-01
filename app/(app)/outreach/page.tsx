"use client";

import Link from "next/link";
import { eventDate, useOutreachEvents } from "../../lib/outreach";
import { ChevronRightIcon } from "../_ui/icons";
import { Empty, ErrorBox, PageHead } from "../_ui/discover-bits";

/**
 * Outreach (the app's outreach.tsx): confirmed service opportunities with
 * partners. Open one to see what's needed and request a place.
 */
export default function OutreachPage() {
  const events = useOutreachEvents();
  return (
    <div className="dx-page dx-page--narrow">
      <PageHead title="outreach" />
      <h2 className="dx-display">Show up where light is needed.</h2>
      <p className="dx-lede" style={{ marginBottom: 20 }}>
        Places are limited because service must stay safe, prepared, and useful.
      </p>
      {events.isPending ? <div className="fx-spinner" /> : null}
      {events.isError ? <ErrorBox error={events.error} onRetry={() => void events.refetch()} /> : null}
      {events.isSuccess && !events.data.length ? (
        <Empty title="Preparation is happening quietly.">Confirmed opportunities appear after the partner and safeguarding plan are ready.</Empty>
      ) : null}
      {events.data?.map((e) => {
        const done = e.status === "completed";
        return (
          <Link key={e.id} href={`/outreach/${e.id}`} className="dx-event">
            <span className="dx-event__top">
              <span className={`dx-status ${done ? "is-done" : ""}`}>{done ? "Completed" : "Confirmed"}</span>
              <ChevronRightIcon size={20} />
            </span>
            <h3>{e.title}</h3>
            <p>{e.summary}</p>
            <hr />
            <span className="dx-event__meta">
              {eventDate(e.startsAt)} · {e.publicLocation}
            </span>
            <span className="dx-small">
              {e.volunteerStatus ? `You: ${e.volunteerStatus} · ` : ""}
              {e.volunteerCount} of {e.capacity} places requested
            </span>
          </Link>
        );
      })}
    </div>
  );
}
