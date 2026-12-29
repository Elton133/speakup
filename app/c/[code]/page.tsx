"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import "../../account.css";
import { Brand } from "../../components/brand";

/** Where circle invite links land (forooms.co/c/<code>): open it in the app. */
export default function CircleInvitePage() {
  const { code } = useParams<{ code: string }>();
  return (
    <main className="acct">
      <div className="acct__card">
        <Link href="/" className="acct__brand">← <Brand /></Link>
        <p>You&apos;re invited to a circle on</p>
        <h1>
          <Brand />
        </h1>
        <p>A small group of friends, talking.</p>
        <a
          className="acct__button"
          style={{ display: "grid", placeItems: "center", textDecoration: "none" }}
          href={`forooms://c/${encodeURIComponent(code ?? "")}`}
        >
          Open in the app
        </a>
        <p className="acct__note">Don&apos;t have the app yet? It&apos;s coming soon to the App Store and Google Play.</p>
      </div>
    </main>
  );
}
