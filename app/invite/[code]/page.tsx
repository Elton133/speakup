"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "../../lib/forooms-api";
import "../../account.css";
import { Brand } from "../../components/brand";

type Invite = {
  forum: { id: string; name: string; description: string; memberCount: number };
  invitedBy: { displayName: string } | null;
};

/** Where shared forum invite links land: opens the app, or explains how to get it. */
export default function InvitePage() {
  const { code } = useParams<{ code: string }>();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Invite>(`/invites/${encodeURIComponent(code)}`)
      .then(setInvite)
      .catch((err: Error) => setError(err.message));
  }, [code]);

  return (
    <main className="acct">
      <div className="acct__card">
        <Link href="/" className="acct__brand">← <Brand /></Link>
        {error ? (
          <>
            <h1>This invite doesn&apos;t work.</h1>
            <p>{error}</p>
          </>
        ) : !invite ? (
          <p>Opening your invite…</p>
        ) : (
          <>
            <p>{invite.invitedBy ? `${invite.invitedBy.displayName} invited you to` : "You're invited to"}</p>
            <h1>{invite.forum.name}</h1>
            {invite.forum.description ? <p>{invite.forum.description}</p> : null}
            <p className="acct__note">{invite.forum.memberCount} members</p>
            <a className="acct__button" style={{ display: "grid", placeItems: "center", textDecoration: "none" }} href={`speakup://invite/${encodeURIComponent(code)}`}>
              Open in the app
            </a>
            <p className="acct__note">Don&apos;t have the app yet? It&apos;s coming soon to the App Store and Google Play.</p>
          </>
        )}
      </div>
    </main>
  );
}
