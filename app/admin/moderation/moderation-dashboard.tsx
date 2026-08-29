"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BrandLogo } from "../../components/brand-logo";

type Report = {
  id: string;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
  reporter: { display_name: string } | null;
  post: {
    id: string;
    body: string;
    topic: string;
    moderation_status: string;
    author: { id: string; display_name: string; account_status: string } | null;
  } | null;
  source?: "post" | "content";
  comment?: {
    id: string;
    body: string;
    author: { id: string; display_name: string; account_status: string } | null;
  } | null;
  target_user?: { id: string; display_name: string; account_status: string } | null;
};

const statuses = ["open", "reviewing", "resolved", "dismissed", "all"];

export function ModerationDashboard({ email }: { email: string }) {
  const [status, setStatus] = useState("open");
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [announcement, setAnnouncement] = useState({
    title: "",
    message: "",
    url: "/community?view=notices",
  });
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false);
  const [announcementResult, setAnnouncementResult] = useState("");
  const [outreach, setOutreach] = useState({
    title: "",
    summary: "",
    partnerName: "",
    publicLocation: "",
    privateAddress: "",
    startsAt: "",
    capacity: "12",
    needs: "",
  });
  const [outreachResult, setOutreachResult] = useState("");
  const [outreachEvents, setOutreachEvents] = useState<
    Array<{
      id: string;
      title: string;
      status: string;
      volunteer_count: number;
      capacity: number;
      outreach_volunteers: Array<{
        user_id: string;
        status: string;
        emergency_contact_name: string;
        emergency_contact_phone: string;
        profiles: { display_name: string } | null;
      }>;
    }>
  >([]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    const response = await fetch(`/api/admin/reports?status=${status}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) setError(payload.error || "Could not load reports");
    else setReports(payload.reports || []);
    setLoading(false);
  }, [status]);

  useEffect(() => {
    // The effect starts an external request; state updates happen after it resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadReports();
  }, [loadReports]);
  const loadOutreach = useCallback(async () => {
    const response = await fetch("/api/admin/outreach", { cache: "no-store" });
    const payload = await response.json();
    if (response.ok) setOutreachEvents(payload.events || []);
  }, []);
  useEffect(() => {
    // The effect starts an external request; state updates happen after it resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadOutreach();
  }, [loadOutreach]);

  async function act(reportId: string, action: string, source?: string) {
    setWorking(reportId);
    setError("");
    const response = await fetch("/api/admin/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportId, action, note: notes[reportId] || "", source }),
    });
    const payload = await response.json();
    if (!response.ok) setError(payload.error || "Moderation action failed");
    else await loadReports();
    setWorking(null);
  }

  async function sendAnnouncement(event: React.FormEvent) {
    event.preventDefault();
    setSendingAnnouncement(true);
    setAnnouncementResult("");
    const response = await fetch("/api/admin/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(announcement),
    });
    const payload = await response.json();
    setAnnouncementResult(
      response.ok
        ? `Sent in-app to ${payload.recipients} members and pushed to ${payload.pushed} devices.`
        : payload.error || "The announcement could not be sent.",
    );
    if (response.ok) setAnnouncement({ title: "", message: "", url: "/community?view=notices" });
    setSendingAnnouncement(false);
  }

  async function createOutreach(event: React.FormEvent) {
    event.preventDefault();
    setOutreachResult("Creating…");
    const response = await fetch("/api/admin/outreach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...outreach,
        capacity: Number(outreach.capacity),
        startsAt: outreach.startsAt ? new Date(outreach.startsAt).toISOString() : undefined,
        needs: outreach.needs.split("\n"),
      }),
    });
    const payload = await response.json();
    setOutreachResult(
      response.ok
        ? "Saved as planning. Confirm it only after partner and safeguarding checks."
        : payload.error || "Could not create outreach.",
    );
    if (response.ok) {
      setOutreach({
        title: "",
        summary: "",
        partnerName: "",
        publicLocation: "",
        privateAddress: "",
        startsAt: "",
        capacity: "12",
        needs: "",
      });
      await loadOutreach();
    }
  }
  async function changeOutreachStatus(id: string, nextStatus: string) {
    const response = await fetch("/api/admin/outreach", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus }),
    });
    const payload = await response.json();
    if (!response.ok) setOutreachResult(payload.error || "Could not update outreach.");
    else await loadOutreach();
  }
  async function changeVolunteerStatus(id: string, volunteerUserId: string, status: string) {
    const response = await fetch("/api/admin/outreach", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, volunteerUserId, status }),
    });
    const payload = await response.json();
    if (!response.ok) setOutreachResult(payload.error || "Could not update volunteer.");
    else await loadOutreach();
  }

  return (
    <main className="moderation-shell">
      <header className="moderation-header">
        <Link href="/">
          <BrandLogo />
        </Link>
        <div>
          <span>MODERATION DESK</span>
          <small>{email}</small>
        </div>
        <Link className="moderation-exit" href="/community">
          Return to community
        </Link>
      </header>
      <section className="moderation-hero">
        <p>TRUTH WITH ACCOUNTABILITY</p>
        <h1>Keep the conversation in the light.</h1>
        <span>
          Review reports carefully, preserve honest disagreement, and act where conduct harms the
          community.
        </span>
      </section>
      <nav className="moderation-tabs" aria-label="Report status">
        {statuses.map((item) => (
          <button
            className={status === item ? "active" : ""}
            onClick={() => setStatus(item)}
            key={item}
          >
            {item}
          </button>
        ))}
      </nav>
      <form className="announcement-composer" onSubmit={sendAnnouncement}>
        <div>
          <p>COMMUNITY BROADCAST</p>
          <h2>Send a notification.</h2>
          <span>
            This creates an in-app notice for every member and a push notification for subscribed
            devices.
          </span>
        </div>
        <label>
          Title
          <input
            required
            maxLength={80}
            value={announcement.title}
            onChange={(event) =>
              setAnnouncement((current) => ({ ...current, title: event.target.value }))
            }
            placeholder="This week in the light"
          />
        </label>
        <label>
          Message
          <textarea
            required
            maxLength={240}
            value={announcement.message}
            onChange={(event) =>
              setAnnouncement((current) => ({ ...current, message: event.target.value }))
            }
            placeholder="Write a clear, timely community update…"
          />
        </label>
        <label>
          Destination
          <input
            required
            value={announcement.url}
            onChange={(event) =>
              setAnnouncement((current) => ({ ...current, url: event.target.value }))
            }
            placeholder="/community?view=notices"
          />
        </label>
        <footer>
          <small>
            {announcement.message.length} / 240 {announcementResult && `· ${announcementResult}`}
          </small>
          <button disabled={sendingAnnouncement}>
            {sendingAnnouncement ? "Sending…" : "Send notification"}
          </button>
        </footer>
      </form>
      {outreachEvents.length > 0 && (
        <section className="report-list">
          {outreachEvents.map((item) => (
            <article className="report-card" key={item.id}>
              <header>
                <div>
                  <span className="report-reason">{item.status}</span>
                  <b>{item.title}</b>
                </div>
                <time>
                  {item.volunteer_count} / {item.capacity} volunteers
                </time>
              </header>
              <div className="report-actions">
                <button onClick={() => changeOutreachStatus(item.id, "planning")}>Planning</button>
                <button onClick={() => changeOutreachStatus(item.id, "confirmed")}>Confirm</button>
                <button onClick={() => changeOutreachStatus(item.id, "completed")}>Complete</button>
                <button
                  className="danger"
                  onClick={() => changeOutreachStatus(item.id, "cancelled")}
                >
                  Cancel
                </button>
              </div>
              {item.outreach_volunteers?.map((volunteer) => (
                <div className="report-context" key={volunteer.user_id}>
                  <p>
                    <b>{volunteer.profiles?.display_name || "Member"}</b> · {volunteer.status}
                    <br />
                    Emergency contact: {volunteer.emergency_contact_name} ·{" "}
                    {volunteer.emergency_contact_phone}
                  </p>
                  <div className="report-actions">
                    <button
                      onClick={() => changeVolunteerStatus(item.id, volunteer.user_id, "confirmed")}
                    >
                      Confirm volunteer
                    </button>
                    <button
                      onClick={() =>
                        changeVolunteerStatus(item.id, volunteer.user_id, "waitlisted")
                      }
                    >
                      Waitlist
                    </button>
                    <button
                      onClick={() => changeVolunteerStatus(item.id, volunteer.user_id, "attended")}
                    >
                      Attended
                    </button>
                    <button
                      onClick={() => changeVolunteerStatus(item.id, volunteer.user_id, "declined")}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </article>
          ))}
        </section>
      )}
      <form className="announcement-composer" onSubmit={createOutreach}>
        <div>
          <p>BEYOND THE WALLS</p>
          <h2>Plan an outreach.</h2>
          <span>
            Private addresses stay restricted. New events remain hidden from members until
            confirmed.
          </span>
        </div>
        <label>
          Title
          <input
            required
            minLength={3}
            maxLength={100}
            value={outreach.title}
            onChange={(event) => setOutreach((value) => ({ ...value, title: event.target.value }))}
          />
        </label>
        <label>
          Summary
          <textarea
            required
            minLength={10}
            maxLength={600}
            value={outreach.summary}
            onChange={(event) =>
              setOutreach((value) => ({ ...value, summary: event.target.value }))
            }
          />
        </label>
        <label>
          Partner name
          <input
            required
            value={outreach.partnerName}
            onChange={(event) =>
              setOutreach((value) => ({ ...value, partnerName: event.target.value }))
            }
          />
        </label>
        <label>
          Public location
          <input
            required
            placeholder="Accra, Ghana"
            value={outreach.publicLocation}
            onChange={(event) =>
              setOutreach((value) => ({ ...value, publicLocation: event.target.value }))
            }
          />
        </label>
        <label>
          Private address
          <input
            value={outreach.privateAddress}
            onChange={(event) =>
              setOutreach((value) => ({ ...value, privateAddress: event.target.value }))
            }
          />
        </label>
        <label>
          Date and time
          <input
            type="datetime-local"
            value={outreach.startsAt}
            onChange={(event) =>
              setOutreach((value) => ({ ...value, startsAt: event.target.value }))
            }
          />
        </label>
        <label>
          Volunteer capacity
          <input
            type="number"
            min="1"
            max="500"
            value={outreach.capacity}
            onChange={(event) =>
              setOutreach((value) => ({ ...value, capacity: event.target.value }))
            }
          />
        </label>
        <label>
          Requested needs, one per line
          <textarea
            value={outreach.needs}
            onChange={(event) => setOutreach((value) => ({ ...value, needs: event.target.value }))}
          />
        </label>
        <footer>
          <small>{outreachResult}</small>
          <button>Create planning event</button>
        </footer>
      </form>
      {error && <div className="moderation-message error">{error}</div>}
      {loading ? (
        <div className="moderation-message">Loading reports…</div>
      ) : reports.length === 0 ? (
        <div className="moderation-empty">
          <h2>No reports here.</h2>
          <p>This queue is clear.</p>
        </div>
      ) : (
        <section className="report-list">
          {reports.map((report) => (
            <article className="report-card" key={report.id}>
              <header>
                <div>
                  <span className="report-reason">{report.reason}</span>
                  <b>{report.status}</b>
                </div>
                <time>{new Date(report.created_at).toLocaleString()}</time>
              </header>
              <div className="report-context">
                <p>
                  Reported by <b>{report.reporter?.display_name || "Community member"}</b>
                </p>
                <p>
                  Author <b>{report.post?.author?.display_name || "Unknown"}</b> ·{" "}
                  {report.post?.author?.account_status || "active"}
                </p>
              </div>
              <blockquote>
                {report.post?.body ||
                  report.comment?.body ||
                  (report.target_user
                    ? `Member report: ${report.target_user.display_name}`
                    : "This content is no longer available.")}
              </blockquote>
              {report.details && <p className="report-details">Reporter note: {report.details}</p>}
              <label>
                Moderator note
                <textarea
                  value={notes[report.id] || ""}
                  onChange={(event) =>
                    setNotes((current) => ({ ...current, [report.id]: event.target.value }))
                  }
                  placeholder="Record the reason for this decision…"
                />
              </label>
              <div className="report-actions">
                <button
                  disabled={working === report.id}
                  onClick={() => act(report.id, "reviewing", report.source)}
                >
                  Reviewing
                </button>
                <button
                  disabled={working === report.id}
                  onClick={() => act(report.id, "dismissed", report.source)}
                >
                  Dismiss
                </button>
                {report.source !== "content" && (
                  <button
                    disabled={working === report.id}
                    onClick={() => act(report.id, "hidden", report.source)}
                  >
                    Hide post
                  </button>
                )}
                {report.source !== "content" && (
                  <button
                    disabled={working === report.id}
                    onClick={() => act(report.id, "removed", report.source)}
                  >
                    Remove post
                  </button>
                )}
                {report.source !== "content" && (
                  <button
                    disabled={working === report.id}
                    onClick={() => act(report.id, "warned", report.source)}
                  >
                    Warn author
                  </button>
                )}
                {report.source !== "content" && (
                  <button
                    className="danger"
                    disabled={working === report.id}
                    onClick={() => act(report.id, "suspended", report.source)}
                  >
                    Suspend author
                  </button>
                )}
                {report.source === "content" && (
                  <button
                    disabled={working === report.id}
                    onClick={() => act(report.id, "resolved", report.source)}
                  >
                    Resolve
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
