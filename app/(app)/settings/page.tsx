"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  CheckmarkBadge01Icon,
  DashboardSquare01Icon,
  InformationCircleIcon,
  LegalDocument01Icon,
  Megaphone01Icon,
  Notification01Icon,
  PencilEdit02Icon,
  RefreshIcon,
  SecurityLockIcon,
  Shield01Icon,
  UserBlock01Icon,
  VolumeMute02Icon,
} from "@hugeicons/core-free-icons";
import { api, signOut, useSession } from "../../lib/forooms-api";
import { useFeedSettings } from "../../lib/account";
import { coverOf } from "../../lib/cards";
import { PushToggle } from "../_ui/push-toggle";
import { AuthButton } from "../_ui/auth-button";
import { Avatar } from "../_ui/post-bits";
import { OfficialBadge } from "../_ui/official-badge";
import { useToast } from "../_ui/motion";
import { ButtonRow, Group, LinkRow, SectionTitle, SwitchRow } from "./settings-ui";

const ORANGE = "#EC5800";

/**
 * "your account", like the app's settings screen: your card, your feed,
 * then settings, help & legal, log out. Edit profile lives at
 * /settings/profile.
 */
export default function SettingsPage() {
  const session = useSession();
  const client = useQueryClient();
  const toast = useToast();
  const signedIn = session.status === "signedIn";
  const user = session.user;
  const feed = useFeedSettings(signedIn);
  const [busy, setBusy] = useState(false);

  async function setPersonalized(personalized: boolean) {
    client.setQueryData(["feed-settings"], (d: { personalized: boolean; interests: string[] } | undefined) => (d ? { ...d, personalized } : d));
    try {
      await api("/feed/settings", { method: "PATCH", json: { personalized } });
      client.removeQueries({ queryKey: ["posts", "feed", "foryou"] });
    } catch {
      toast("Couldn't change that. Try again.");
    }
    await feed.refetch();
  }

  async function resetFeed() {
    if (!confirm("Reset your recommendations? This can't be undone.")) return;
    try {
      await api("/feed/reset", { method: "POST" });
      client.removeQueries({ queryKey: ["posts", "feed", "foryou"] });
      toast("Done. Your feed starts fresh.");
    } catch {
      toast("Couldn't reset. Try again.");
    }
  }

  async function deleteAccount() {
    if (!confirm("Delete your account? Your profile and posts are removed and you'll be signed out everywhere. This can't be undone.")) return;
    setBusy(true);
    try {
      await api("/users/me", { method: "DELETE" });
      await signOut();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't delete your account.");
      setBusy(false);
    }
  }

  if (session.status === "loading") return <div className="fx-spinner" />;

  return (
    <div className="fx-page fx-page--narrow st">
      <h1 className="st-title">{signedIn ? "your account" : "more"}</h1>

      {signedIn && user ? (
        <>
          <div className="st-card">
            <div className="st-card__banner">
              {/* eslint-disable-next-line @next/next/no-img-element -- card art and covers on our own CDN */}
              <img src={coverOf(user)} alt="" />
            </div>
            <div className="st-card__body">
              <span className="st-card__ring">
                <Avatar author={user} size={72} />
              </span>
              <span className="st-card__name">
                {user.displayName}
                {user.vibe ? ` ${user.vibe}` : ""}
                <OfficialBadge size={16} show={user.official} />
              </span>
              <span className="st-card__handle">
                @{user.handle}
                {user.pronouns ? `  ·  ${user.pronouns}` : ""}
              </span>
              <div className="st-card__buttons">
                <Link className="st-pill" href={`/@${user.handle}`}>view profile</Link>
                <Link className="st-pill st-pill--dark" href="/settings/profile">edit profile</Link>
              </div>
            </div>
          </div>

          <SectionTitle>your feed</SectionTitle>
          <Group>
            <SwitchRow
              icon={InformationCircleIcon}
              tint="#7A5AF8"
              label="Personalised For You"
              detail="Off: your feed uses only the people you follow, topics you chose, and what's new and well made."
              checked={feed.data?.personalized ?? true}
              disabled={!feed.data}
              onChange={setPersonalized}
            />
            <ButtonRow icon={RefreshIcon} tint="#2E9E6A" label="Reset recommendations" detail="Forget what the feed learned about you and start fresh." onClick={resetFeed} />
          </Group>

          <SectionTitle>this browser</SectionTitle>
          <Group>
            <PushToggle />
          </Group>

          <SectionTitle>settings</SectionTitle>
          <Group>
            <LinkRow href="/settings/profile" icon={PencilEdit02Icon} tint={ORANGE} label="edit profile" />
            <LinkRow href="/settings/account" icon={SecurityLockIcon} tint="#3B82F6" label="account and security" detail="Username, password, devices" />
            <LinkRow href="/settings/notifications" icon={Notification01Icon} tint="#E5484D" label="notifications" />
            <LinkRow href="/settings/safety" icon={Shield01Icon} tint="#2E9E6A" label="privacy and safety" />
            <LinkRow href="/settings/blocked" icon={UserBlock01Icon} tint="#6E6E6E" label="blocked people" />
            <LinkRow href="/settings/muted-topics" icon={VolumeMute02Icon} tint="#7A5AF8" label="muted topics" />
            <LinkRow href="/settings/standing" icon={CheckmarkBadge01Icon} tint="#3B82F6" label="account standing" />
            {user.role === "moderator" || user.role === "admin" ? <LinkRow href="/admin" icon={DashboardSquare01Icon} tint="#444" label="staff dashboard" /> : null}
          </Group>
        </>
      ) : (
        <div className="st-card__buttons" style={{ justifyContent: "flex-start", marginTop: 12 }}>
          <AuthButton className="st-pill">sign in</AuthButton>
          <AuthButton mode="signup" className="st-pill st-pill--dark">create an account</AuthButton>
        </div>
      )}

      <SectionTitle>help & legal</SectionTitle>
      <Group>
        <LinkRow href="/welcome" icon={InformationCircleIcon} tint={ORANGE} label="what forooms is" />
        <LinkRow href="/community-guidelines" icon={Megaphone01Icon} tint="#E5484D" label="community guidelines" />
        <LinkRow href="/terms" icon={LegalDocument01Icon} tint="#3B82F6" label="terms of service" />
        <LinkRow href="/privacy" icon={SecurityLockIcon} tint="#2E9E6A" label="privacy policy" />
      </Group>

      {signedIn ? (
        <div className="st-exit">
          <button className="st-pill st-pill--dark" onClick={() => confirm("Log out of Forooms?") && void signOut()}>
            log out
          </button>
          <button className="st-delete" onClick={deleteAccount} disabled={busy}>
            {busy ? "deleting…" : "delete account"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
