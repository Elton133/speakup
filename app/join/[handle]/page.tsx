"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "../../lib/forooms-api";
import "../../account.css";
import { Brand } from "../../components/brand";

type Profile = { displayName: string; handle: string };

/**
 * Where personal invite links land (forooms.co/join/<handle>): who invited
 * you, and a button that opens the app with the invite, so the friend who
 * sent it gets the credit when you sign up.
 */
export default function JoinPage() {
  const { handle } = useParams<{ handle: string }>();
  const clean = decodeURIComponent(handle ?? "").replace(/^@/, "");
  const [inviter, setInviter] = useState<Profile | null>(null);

  useEffect(() => {
    api<{ profile: Profile }>(`/users/${encodeURIComponent(clean)}`)
      .then((r) => setInviter(r.profile))
      .catch(() => setInviter(null));
  }, [clean]);

  return (
    <main className="acct">
      <div className="acct__card">
        <Link href="/" className="acct__brand">← <Brand /></Link>
        <p>{inviter ? `${inviter.displayName} invited you to` : "You're invited to"}</p>
        <h1>
          <Brand />
        </h1>
        <p>Real conversations with your people, about the things you care about.</p>
        <a
          className="acct__button"
          style={{ display: "grid", placeItems: "center", textDecoration: "none" }}
          href={`forooms://join/${encodeURIComponent(clean)}`}
        >
          Open in the app
        </a>
        <p className="acct__note">Don&apos;t have the app yet? It&apos;s coming soon to the App Store and Google Play.</p>
      </div>
    </main>
  );
}
