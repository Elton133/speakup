"use client";

import Link from "next/link";
import { useSession } from "../../../lib/forooms-api";
import { useNotificationPrefs, useUpdateNotificationPrefs, type NotificationPrefs } from "../../../lib/account";
import { PushToggle } from "../../_ui/push-toggle";
import { useToast } from "../../_ui/motion";
import { Group, LoadState, SectionTitle, SignInFirst, SubPage, SwitchRow } from "../settings-ui";

const OPTIONS: { key: keyof NotificationPrefs; title: string; detail: string }[] = [
  { key: "push", title: "Allow push notifications", detail: "Turn off to keep everything inside Forooms" },
  { key: "replies", title: "Replies and mentions", detail: "When someone joins your conversation" },
  { key: "likes", title: "Likes and reactions", detail: "Grouped, never one buzz per like" },
  { key: "follows", title: "New followers", detail: "When someone starts listening" },
  { key: "community", title: "Forooms and rooms", detail: "Invites, roles and room updates" },
  { key: "daily", title: "Today's question", detail: "One gentle nudge a day" },
];

/**
 * Which moments can reach you, as in the app (notification-settings.tsx).
 *   GET / PATCH /notifications/preferences
 * These are the account's choices, for every phone and browser; whether this
 * browser can show notifications at all is the row at the top.
 */
export default function NotificationSettingsPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const prefs = useNotificationPrefs(signedIn);
  const update = useUpdateNotificationPrefs();
  const toast = useToast();

  if (session.status === "loading") return <div className="fx-spinner" />;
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

          <SectionTitle>what you hear about</SectionTitle>
          <LoadState loading={prefs.isPending} error={prefs.isError} onRetry={() => prefs.refetch()} />
          {prefs.data ? (
            <Group>
              {OPTIONS.map((o) => (
                <SwitchRow
                  key={o.key}
                  label={o.title}
                  detail={o.detail}
                  checked={prefs.data[o.key]}
                  // Everything else is push-only, so it rests while push is off.
                  disabled={o.key !== "push" && !prefs.data.push}
                  onChange={(value) => update.mutate({ [o.key]: value }, { onError: () => toast("Couldn't save that. Try again.") })}
                />
              ))}
            </Group>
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
