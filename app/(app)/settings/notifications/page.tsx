"use client";

import Link from "next/link";
import { useSession } from "../../../lib/forooms-api";
import { browserTimeZone, useNotificationPrefs, useUpdateNotificationPrefs, type QuietHours } from "../../../lib/account";
import { PushToggle } from "../../_ui/push-toggle";
import { useToast } from "../../_ui/motion";
import { Group, LoadState, SectionTitle, SignInFirst, SubPage, SwitchRow } from "../settings-ui";

/** Labels for the switches we know, in the app's order. Keys the server adds later still get a row. */
const KNOWN: { key: string; title: string; detail: string }[] = [
  { key: "push", title: "Allow push notifications", detail: "Turn off to keep everything inside Forooms" },
  { key: "messages", title: "New messages", detail: "DMs and circle chats" },
  { key: "replies", title: "Replies and mentions", detail: "When someone joins your conversation" },
  { key: "likes", title: "Likes and reactions", detail: "Grouped, never one buzz per like" },
  { key: "follows", title: "New followers", detail: "When someone starts listening" },
  { key: "community", title: "Forooms and rooms", detail: "Invites, roles and room updates" },
  { key: "daily", title: "Today's question", detail: "One gentle nudge a day" },
];

const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

/** "22:00" → "10 pm". */
function hourLabel(hhmm: string) {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const suffix = h < 12 ? "am" : "pm";
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return m ? `${twelve}:${String(m).padStart(2, "0")} ${suffix}` : `${twelve} ${suffix}`;
}

/** "someNewKey" → "Some new key", for a switch this page has no words for yet. */
function humanize(key: string) {
  const words = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Which moments can reach you, as in the app (notification-settings.tsx).
 *   GET / PATCH /notifications/preferences
 * These are the account's choices, for every phone and browser; whether this
 * browser can show notifications at all is the row at the top. Quiet hours
 * are kept in this browser's time zone.
 */
export default function NotificationSettingsPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const prefs = useNotificationPrefs(signedIn);
  const update = useUpdateNotificationPrefs();
  const toast = useToast();

  if (session.status === "loading") return <div className="fx-spinner" />;

  const data = prefs.data;
  // Every on/off switch the server sent back, the known ones first.
  const switches = data
    ? [
        ...KNOWN.filter((k) => typeof data[k.key] === "boolean"),
        ...Object.keys(data)
          .filter((k) => typeof data[k] === "boolean" && !KNOWN.some((o) => o.key === k))
          .map((k) => ({ key: k, title: humanize(k), detail: "" })),
      ]
    : [];
  const quiet: QuietHours = { on: false, start: "22:00", end: "07:00", tz: "UTC", ...(data?.quietHours ?? {}) };
  const saveQuiet = (patch: Partial<Omit<QuietHours, "tz">>) =>
    update.mutate({ quietHours: { ...patch, tz: browserTimeZone() } }, { onError: (e) => toast(e instanceof Error ? e.message : "Couldn't save quiet hours.") });
  const here = browserTimeZone();

  return (
    <SubPage title="notifications" intro="Choose which moments can reach you.">
      {!signedIn ? (
        <SignInFirst what="your notification settings" />
      ) : (
        <>
          <SectionTitle>this browser</SectionTitle>
          <Group>
            <PushToggle />
          </Group>

          <SectionTitle>push alerts</SectionTitle>
          <p className="st-intro">These only decide what can buzz your phone or browser. Everything still shows up in your activity.</p>
          <LoadState loading={prefs.isPending} error={prefs.isError} onRetry={() => prefs.refetch()} />
          {data ? (
            <Group>
              {switches.map((o) => (
                <SwitchRow
                  key={o.key}
                  label={o.title}
                  detail={o.detail || undefined}
                  checked={data[o.key] === true}
                  // Everything else is push-only, so it rests while push is off.
                  disabled={o.key !== "push" && data.push === false}
                  onChange={(value) => update.mutate({ [o.key]: value }, { onError: () => toast("Couldn't save that. Try again.") })}
                />
              ))}
            </Group>
          ) : null}

          {data ? (
            <>
              <SectionTitle>quiet hours</SectionTitle>
              <Group>
                <SwitchRow
                  label="Quiet hours"
                  detail="No push alerts overnight. Everything waits in your activity."
                  checked={quiet.on}
                  onChange={(on) => saveQuiet({ on })}
                />
                {quiet.on ? (
                  <>
                    <label className="st-row">
                      <span className="st-row__text">
                        <span className="st-row__label">From</span>
                      </span>
                      <select className="st-select" value={quiet.start} aria-label="Quiet from" onChange={(e) => saveQuiet({ start: e.target.value })}>
                        {HOURS.includes(quiet.start) ? null : <option value={quiet.start}>{hourLabel(quiet.start)}</option>}
                        {HOURS.map((h) => (
                          <option key={h} value={h}>
                            {hourLabel(h)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="st-row">
                      <span className="st-row__text">
                        <span className="st-row__label">Until</span>
                      </span>
                      <select className="st-select" value={quiet.end} aria-label="Quiet until" onChange={(e) => saveQuiet({ end: e.target.value })}>
                        {HOURS.includes(quiet.end) ? null : <option value={quiet.end}>{hourLabel(quiet.end)}</option>}
                        {HOURS.map((h) => (
                          <option key={h} value={h}>
                            {hourLabel(h)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                ) : null}
              </Group>
              {quiet.on ? (
                <p className="st-intro" style={{ marginTop: 10 }}>
                  {quiet.tz && quiet.tz !== here
                    ? `Saved in ${quiet.tz} time. Change a time to use this browser's (${here}).`
                    : `In your time zone, ${here}.`}
                </p>
              ) : null}
            </>
          ) : null}

          <p className="st-intro" style={{ marginTop: 14 }}>
            Under 18? You only get push alerts for replies, mentions and invites, never likes. Everything still shows up in{" "}
            <Link href="/activity" style={{ color: "#fff", fontWeight: 700 }}>activity</Link>.
          </p>
        </>
      )}
    </SubPage>
  );
}
