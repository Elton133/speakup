"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, signOut, useSession } from "../../lib/forooms-api";
import { Brand } from "../../components/brand";
import { PushToggle } from "../_ui/push-toggle";
import { AuthButton } from "../_ui/auth-button";

/** More: feed controls, account, and the pages about Forooms. */
export default function SettingsPage() {
  const session = useSession();
  const client = useQueryClient();
  const signedIn = session.status === "signedIn";
  const settings = useQuery({
    queryKey: ["feed-settings"],
    enabled: signedIn,
    queryFn: () => api<{ personalized: boolean; interests: string[] }>("/feed/settings"),
  });
  const [note, setNote] = useState<string | null>(null);

  async function setPersonalized(personalized: boolean) {
    await api("/feed/settings", { method: "PATCH", json: { personalized } });
    await settings.refetch();
    client.removeQueries({ queryKey: ["posts", "feed", "foryou"] });
  }

  return (
    <div className="fx-page fx-page--narrow">
      <h1>More</h1>
      {signedIn ? (
        <>
          <h2>Your feed</h2>
          <label className="fx-toggle">
            <span>
              <strong>Personalised For You</strong>
              <br />
              <span className="fx-muted" style={{ fontSize: 14 }}>Off: your feed uses only the people you follow, topics you chose, and what&apos;s new and well made.</span>
            </span>
            <input type="checkbox" checked={settings.data?.personalized ?? true} disabled={!settings.data} onChange={(e) => setPersonalized(e.target.checked)} />
          </label>
          <div className="fx-toggle">
            <span>
              <strong>Reset recommendations</strong>
              <br />
              <span className="fx-muted" style={{ fontSize: 14 }}>Forget what the feed learned about you and start fresh.</span>
            </span>
            <button
              className="fx-btn"
              onClick={async () => {
                if (!confirm("Reset your recommendations? This can't be undone.")) return;
                await api("/feed/reset", { method: "POST" });
                client.removeQueries({ queryKey: ["posts", "feed", "foryou"] });
                setNote("Done. Your feed starts fresh.");
              }}
            >
              Reset
            </button>
          </div>
          {note ? <p className="fx-notice">{note}</p> : null}
          <h2>Notifications</h2>
          <PushToggle />
          <h2>Account</h2>
          <div className="fx-row" style={{ justifyContent: "flex-start" }}>
            <Link className="fx-btn" href="/settings/profile">Edit profile</Link>
            {session.user?.role === "moderator" || session.user?.role === "admin" ? <Link className="fx-btn" href="/admin">Staff dashboard</Link> : null}
            <button className="fx-btn" onClick={() => signOut()}>Sign out</button>
            <button
              className="fx-btn fx-btn--ghost"
              onClick={async () => {
                if (!confirm("Delete your account? Your profile and posts are removed. This can't be undone.")) return;
                await api("/users/me", { method: "DELETE" });
                await signOut();
              }}
            >
              Delete account
            </button>
          </div>
        </>
      ) : (
        <div className="fx-row" style={{ justifyContent: "flex-start" }}>
          <AuthButton className="fx-btn fx-btn--primary">Sign in</AuthButton>
          <AuthButton mode="signup" className="fx-btn">Create an account</AuthButton>
        </div>
      )}
      <h2>About</h2>
      <div style={{ display: "grid", gap: 4 }}>
        <Link className="fx-list-row" href="/welcome">What <Brand /> is</Link>
        <Link className="fx-list-row" href="/community-guidelines">Community guidelines</Link>
        <Link className="fx-list-row" href="/privacy">Privacy</Link>
        <Link className="fx-list-row" href="/terms">Terms</Link>
      </div>
    </div>
  );
}
