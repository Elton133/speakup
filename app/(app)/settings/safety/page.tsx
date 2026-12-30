"use client";

import { useState } from "react";
import { CheckmarkBadge01Icon, Notification01Icon, Search01Icon, UserBlock01Icon, VolumeMute02Icon } from "@hugeicons/core-free-icons";
import { api, useSession } from "../../../lib/forooms-api";
import { useBlocked, useMutedTopics, useStanding } from "../../../lib/account";
import { useToast } from "../../_ui/motion";
import { Group, LinkRow, SectionTitle, SignInFirst, SubPage, SwitchRow } from "../settings-ui";

/** The protections for each age space, worded as in the app (mobile/src/api/ages.ts). */
const AGE_SPACE: Record<string, { label: string; lines: string[] }> = {
  kids: {
    label: "kids",
    lines: [
      "A grown-up approves the account",
      "No public posts, comments or messages",
      "No strangers: nobody can find or contact this account",
      "Only hand-picked stories, quizzes and explainers",
    ],
  },
  teens: {
    label: "teens",
    lines: [
      "Your profile is private: people you approve see your posts",
      "Only people you follow can message you",
      "Sensitive topics show a gentle note before you open them",
      "Your profile carries a Teen badge so others know to be kind",
    ],
  },
};

/**
 * Privacy and safety: who can find you, who you blocked, what you muted, and
 * how your account is doing. The app's safety screen, with the controls the
 * API has today.
 */
export default function SafetyPage() {
  const session = useSession();
  const toast = useToast();
  const signedIn = session.status === "signedIn";
  const user = session.user;
  const blocked = useBlocked(signedIn);
  const muted = useMutedTopics(signedIn);
  const standing = useStanding(signedIn);
  // The session copy of the account isn't refreshed by a PATCH, so the
  // switch keeps its own state after the first change.
  const [discoverable, setDiscoverable] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const findable = discoverable ?? user?.isDiscoverable ?? true;

  async function setFindable(on: boolean) {
    setDiscoverable(on);
    setSaving(true);
    try {
      await api("/users/me", { method: "PATCH", json: { isDiscoverable: on } });
    } catch (e) {
      setDiscoverable(!on);
      toast(e instanceof Error ? e.message : "Couldn't save that. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (session.status === "loading") return <div className="fx-spinner" />;
  const space = user?.ageGroup ? AGE_SPACE[user.ageGroup] : undefined;
  const count = (n: number | undefined, one: string, many: string) => (n === undefined ? undefined : n === 0 ? "None" : n === 1 ? `1 ${one}` : `${n} ${many}`);

  return (
    <SubPage title="privacy and safety" intro="Control who can find you, who you hear from, and what you see.">
      {!signedIn ? (
        <SignInFirst what="your privacy and safety settings" />
      ) : (
        <>
          <SectionTitle>privacy</SectionTitle>
          <Group>
            <SwitchRow
              icon={Search01Icon}
              tint="#3B82F6"
              label="Show me in search and suggestions"
              detail="Off: people can still open your profile from your posts, but won't find you by name."
              checked={findable}
              disabled={saving}
              onChange={setFindable}
            />
          </Group>

          <SectionTitle>people and topics</SectionTitle>
          <Group>
            <LinkRow href="/settings/blocked" icon={UserBlock01Icon} tint="#6E6E6E" label="blocked people" detail={count(blocked.data?.length, "account", "accounts")} />
            <LinkRow href="/settings/muted-topics" icon={VolumeMute02Icon} tint="#7A5AF8" label="muted topics" detail={count(muted.data?.length, "topic", "topics")} />
            <LinkRow href="/settings/notifications" icon={Notification01Icon} tint="#E5484D" label="notification choices" detail="Replies, follows, forooms and circles" />
            <LinkRow
              href="/settings/standing"
              icon={CheckmarkBadge01Icon}
              tint="#2E9E6A"
              label="account standing"
              detail={standing.data ? (standing.data.state === "good" ? "All good" : standing.data.state[0]!.toUpperCase() + standing.data.state.slice(1)) : undefined}
            />
          </Group>

          {space ? (
            <>
              <SectionTitle>your space: {space.label}</SectionTitle>
              <div className="st-standing">
                {space.lines.map((l) => (
                  <p key={l}>· {l}</p>
                ))}
                <small>These are on to keep your space safe while you are under 18.</small>
              </div>
            </>
          ) : null}
        </>
      )}
    </SubPage>
  );
}
