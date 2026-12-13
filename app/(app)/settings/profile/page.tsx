"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, useSession, type Me } from "../../../lib/forooms-api";
import { Avatar } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";

type Full = Me & { bio: string; isDiscoverable: boolean };

/** Edit your name, bio and photo, and whether you're suggested to others. */
export default function EditProfilePage() {
  const session = useSession();
  const router = useRouter();
  const toast = useToast();
  const [me, setMe] = useState<Full | null>(null);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [discoverable, setDiscoverable] = useState(true);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session.status !== "signedIn") return;
    api<{ user: Full }>("/users/me").then(({ user }) => {
      setMe(user);
      setName(user.displayName);
      setBio(user.bio ?? "");
      setDiscoverable(user.isDiscoverable);
      setPhoto(user.avatarUrl);
    });
  }, [session.status]);

  if (session.status === "signedOut") return <div className="fx-page"><AuthButton className="fx-btn fx-btn--primary">Sign in</AuthButton></div>;
  if (!me) return <div className="fx-spinner" />;

  async function upload(file: File) {
    setError(null);
    try {
      const signed = await api<{ uploadUrl: string; headers: Record<string, string>; url: string }>("/media/uploads", {
        method: "POST",
        json: { purpose: "avatar", contentType: file.type, bytes: file.size },
      });
      const res = await fetch(signed.uploadUrl, { method: "PUT", headers: signed.headers, body: file });
      if (!res.ok) throw new Error("The photo didn't upload.");
      setPhoto(signed.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The photo didn't upload.");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/users/me", { method: "PATCH", json: { displayName: name.trim(), bio: bio.trim(), isDiscoverable: discoverable, avatarUrl: photo } });
      toast("Profile saved");
      router.push(`/@${me!.handle}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fx-page fx-page--narrow">
      <h1>Edit profile</h1>
      <form onSubmit={save} style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Avatar author={{ displayName: name || me.displayName, avatarUrl: photo, avatarColor: me.avatarColor }} size={84} />
          <div className="fx-row" style={{ justifyContent: "flex-start" }}>
            <label className="fx-btn">
              Change photo
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
            {photo ? <button type="button" className="fx-btn fx-btn--ghost" onClick={() => setPhoto(null)}>Remove</button> : null}
          </div>
        </div>
        <label className="fx-field">Name<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <label className="fx-field">
          Bio
          <textarea value={bio} maxLength={160} onChange={(e) => setBio(e.target.value)} style={{ minHeight: 90 }} placeholder="A line about you" />
          <span className="fx-muted" style={{ fontWeight: 400, fontSize: 13 }}>{bio.length}/160</span>
        </label>
        <label className="fx-toggle">
          <span>
            <strong>Suggest me to others</strong>
            <br />
            <span className="fx-muted" style={{ fontSize: 14 }}>Off: you won&apos;t appear in search or suggestions. People can still find you through your posts.</span>
          </span>
          <input type="checkbox" checked={discoverable} onChange={(e) => setDiscoverable(e.target.checked)} />
        </label>
        {error ? <p className="fx-error">{error}</p> : null}
        <div className="fx-row" style={{ justifyContent: "flex-end" }}>
          <Link className="fx-btn" href={`/@${me.handle}`}>Cancel</Link>
          <button className="fx-btn fx-btn--primary" disabled={busy || !name.trim()}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </div>
  );
}
