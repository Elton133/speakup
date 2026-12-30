"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import "../../account.css";
import { Brand } from "../../components/brand";

/** Where shared live room links land (forooms.co/live/<id>): open it in the app. */
export default function LiveRoomPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <main className="acct">
      <div className="acct__card">
        <Link href="/" className="acct__brand">← <Brand /></Link>
        <p>Someone&apos;s live right now on</p>
        <h1>
          <Brand />
        </h1>
        <p>Pull up a seat and listen in.</p>
        <a
          className="acct__button"
          style={{ display: "grid", placeItems: "center", textDecoration: "none" }}
          href={`forooms://live/${encodeURIComponent(id ?? "")}`}
        >
          Open in the app
        </a>
        <p className="acct__note">Don&apos;t have the app yet? It&apos;s coming soon to the App Store and Google Play.</p>
      </div>
    </main>
  );
}
