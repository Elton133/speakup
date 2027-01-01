"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ApiError, useSession } from "../../../lib/forooms-api";
import { eventDate, useOutreachEvent, useVolunteer } from "../../../lib/outreach";
import { useToast } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";
import { Empty, ErrorBox, PageHead, errorMessage } from "../../_ui/discover-bits";

/**
 * One outreach event (the app's outreach/[id].tsx): the partner, where,
 * the safeguarding note, what's needed, and a request for a volunteer place
 * with an emergency contact. Requests can be withdrawn until confirmed.
 */
export default function OutreachEventPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const toast = useToast();
  const event = useOutreachEvent(id);
  const volunteer = useVolunteer(id);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  // When the page opened: an event that has started takes no more requests.
  const [openedAt] = useState(() => Date.now());
  const e = event.data;

  if (event.isPending) {
    return (
      <div className="dx-page dx-page--narrow">
        <PageHead title="outreach" />
        <div className="fx-spinner" />
      </div>
    );
  }
  if (!e) {
    const missing = event.error instanceof ApiError && event.error.status < 500;
    return (
      <div className="dx-page dx-page--narrow">
        <PageHead title="outreach" />
        {missing ? (
          <Empty title="This outreach is not available.">
            <Link href="/outreach">See all outreach</Link>
          </Empty>
        ) : (
          <ErrorBox error={event.error} onRetry={() => void event.refetch()} />
        )}
      </div>
    );
  }

  const done = e.status === "completed";
  const invalid = name.trim().length < 2 || phone.trim().length < 5;
  const started = Boolean(e.startsAt && Date.parse(e.startsAt) < openedAt);

  return (
    <div className="dx-page dx-page--narrow">
      <PageHead title="outreach" />
      <span className={`dx-status ${done ? "is-done" : ""}`}>{done ? "Completed" : "Confirmed"}</span>
      <h2 className="dx-display">{e.title}</h2>
      <p className="dx-lede">{e.summary}</p>

      <div className="dx-event" style={{ marginTop: 18 }}>
        <h3 style={{ fontSize: 17 }}>{e.partnerName}</h3>
        <span className="dx-event__meta">
          {eventDate(e.startsAt)} · {e.publicLocation}
        </span>
        {e.safeguardingNote ? <p style={{ fontSize: 13 }}>{e.safeguardingNote}</p> : null}
        <span className="dx-small">
          {e.volunteerCount} of {e.capacity} places requested{e.minAge ? ` · ${e.minAge}+` : ""}
        </span>
      </div>

      {e.needs.length ? (
        <>
          <div className="dx-section">
            <h2>what the partner requested</h2>
          </div>
          <ul className="dx-needs">
            {e.needs.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </>
      ) : null}

      {e.volunteerStatus ? (
        <div className="dx-form" style={{ marginTop: 24 }}>
          <p style={{ margin: 0 }}>
            Your volunteer status: <strong style={{ color: "var(--accent)" }}>{e.volunteerStatus}</strong>
          </p>
          {e.volunteerStatus === "requested" || e.volunteerStatus === "waitlisted" ? (
            <button
              type="button"
              className="dx-pill dx-pill--ghost"
              disabled={volunteer.isPending}
              onClick={() =>
                volunteer.mutate(null, {
                  onSuccess: () => toast("Request withdrawn"),
                  onError: (err) => toast(`Couldn't withdraw. ${errorMessage(err)}`),
                })
              }
            >
              {volunteer.isPending ? "withdrawing…" : "withdraw request"}
            </button>
          ) : null}
        </div>
      ) : !done && !started ? (
        <>
          <div className="dx-section">
            <h2>request a volunteer place</h2>
          </div>
          {session.status !== "signedIn" ? (
            <Empty title="Sign in to request a place">
              <AuthButton className="dx-pill dx-pill--orange">sign in</AuthButton>
            </Empty>
          ) : (
            <form
              className="dx-form"
              onSubmit={(ev) => {
                ev.preventDefault();
                if (invalid || volunteer.isPending) return;
                volunteer.mutate(
                  { emergencyContactName: name.trim(), emergencyContactPhone: phone.trim() },
                  {
                    onSuccess: (r) =>
                      toast(r?.status === "waitlisted" ? "You're on the waitlist. The team will be in touch privately." : "Request received. The outreach team will confirm the place privately."),
                    onError: (err) => toast(`Could not request a place. ${errorMessage(err)}`),
                  },
                );
              }}
            >
              <input className="dx-input" value={name} onChange={(ev) => setName(ev.target.value)} autoComplete="name" aria-label="Emergency contact name" placeholder="Emergency contact name" maxLength={80} />
              <input className="dx-input" type="tel" value={phone} onChange={(ev) => setPhone(ev.target.value)} autoComplete="tel" aria-label="Emergency contact phone" placeholder="Emergency contact phone" maxLength={25} />
              <p className="dx-small">
                By requesting a place, you agree to the safeguarding code. Your emergency contact is visible only to authorized outreach leaders.
              </p>
              <button type="submit" className="dx-pill dx-pill--orange" disabled={invalid || volunteer.isPending}>
                {volunteer.isPending ? "sending request…" : "acknowledge and request"}
              </button>
            </form>
          )}
        </>
      ) : null}
    </div>
  );
}
