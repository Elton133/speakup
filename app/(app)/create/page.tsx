"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, useSession } from "../../lib/forooms-api";
import { useCreatePost } from "../../lib/queries";
import { ImageIcon } from "../_ui/icons";
import { TOPICS } from "../../lib/topics";
import { AuthButton } from "../_ui/auth-button";

const KINDS = [
  { value: "thought", label: "Thought" },
  { value: "question", label: "Question" },
  { value: "testimony", label: "Story" },
  { value: "prayer", label: "Prayer request" },
  { value: "poll", label: "Poll" },
];

/** Uploads straight to storage: the server signs a URL, the browser PUTs the file. */
async function upload(file: File) {
  const signed = await api<{ uploadUrl: string; headers: Record<string, string>; url: string }>("/media/uploads", {
    method: "POST",
    json: { purpose: "photo", contentType: file.type, bytes: file.size },
  });
  const res = await fetch(signed.uploadUrl, { method: "PUT", headers: signed.headers, body: file });
  if (!res.ok) throw new Error("The photo didn't upload. Try again.");
  return signed.url;
}

function size(file: File) {
  return new Promise<{ width: number; height: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = URL.createObjectURL(file);
  });
}

export default function CreatePage() {
  const session = useSession();
  const router = useRouter();
  const create = useCreatePost();
  const [kind, setKind] = useState("thought");
  const [body, setBody] = useState("");
  const [topic, setTopic] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [options, setOptions] = useState(["", ""]);
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ held: boolean; crisis: boolean; id: string } | null>(null);

  if (session.status === "signedOut") {
    return <div className="fx-page fx-page--narrow"><h1>Write a post</h1><AuthButton className="fx-btn fx-btn--primary">Sign in to post</AuthButton></div>;
  }
  if (result) {
    return (
      <div className="fx-page fx-page--narrow">
        <h1>{result.held ? "Thanks for sharing." : "Posted."}</h1>
        {result.held ? <p className="fx-notice">Your post will appear once it&apos;s been checked. That usually doesn&apos;t take long.</p> : null}
        {result.crisis ? (
          <p className="fx-notice">
            It sounds like things might be heavy right now. You don&apos;t have to carry it alone: talk to someone you trust, or contact a local
            helpline. If you&apos;re in danger, call your local emergency number.
          </p>
        ) : null}
        <div className="fx-row" style={{ justifyContent: "flex-start", marginTop: 16 }}>
          {!result.held ? <Link className="fx-btn fx-btn--primary" href={`/post/${result.id}`}>View post</Link> : null}
          <button className="fx-btn" onClick={() => (setResult(null), setBody(""), setPhoto(null), setOptions(["", ""]))}>Write another</button>
        </div>
      </div>
    );
  }

  const pollOptions = options.map((o) => o.trim()).filter(Boolean);
  const valid = kind === "poll" ? body.trim().length > 0 && pollOptions.length >= 2 : body.trim().length > 0 || Boolean(photo);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const media = photo ? [{ kind: "photo", url: await upload(photo), ...(await size(photo)), alt: "" }] : [];
      const r = await create.mutateAsync({
        kind,
        body: body.trim(),
        topic: topic.trim() || null,
        isAnonymous: anonymous,
        media,
        ...(kind === "poll" ? { pollOptions } : {}),
      });
      setResult({ held: r.moderation.status === "held", crisis: r.moderation.crisis, id: r.post.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't post that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fx-page fx-page--narrow">
      <h1>Write a post</h1>
      <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
        <div className="fx-chips">
          {KINDS.map((k) => (
            <button type="button" key={k.value} className={`fx-chip ${kind === k.value ? "is-on" : ""}`} onClick={() => setKind(k.value)}>
              {k.label}
            </button>
          ))}
        </div>
        <label className="fx-field">
          {kind === "poll" ? "Your question" : "What's on your mind?"}
          <textarea value={body} maxLength={600} onChange={(e) => setBody(e.target.value)} placeholder="Something culture taught you this week, a question you're carrying…" />
          <span className="fx-muted" style={{ fontWeight: 400, fontSize: 13 }}>{body.length}/600</span>
        </label>
        {kind === "poll" ? (
          <div className="fx-field">
            Options
            {options.map((o, i) => (
              <input key={i} value={o} maxLength={80} placeholder={`Option ${i + 1}`} onChange={(e) => setOptions(options.map((x, n) => (n === i ? e.target.value : x)))} />
            ))}
            {options.length < 4 ? <button type="button" className="fx-btn fx-btn--ghost" onClick={() => setOptions([...options, ""])}>Add option</button> : null}
          </div>
        ) : (
          <label className="fx-field">
            Photo (optional)
            <span className="fx-btn" style={{ justifySelf: "start" }}>
              <ImageIcon size={18} /> {photo ? photo.name : "Choose a photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            </span>
          </label>
        )}
        <label className="fx-field">
          Topic
          <input value={topic} maxLength={40} list="fx-topics" onChange={(e) => setTopic(e.target.value)} placeholder="Pick a topic or type your own" />
          <datalist id="fx-topics">
            {TOPICS.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </label>
        <label className="fx-toggle">
          <span>
            <strong>Post anonymously</strong>
            <br />
            <span className="fx-muted" style={{ fontSize: 14 }}>Your name won&apos;t be shown. Our team can still see who posted, to keep everyone safe.</span>
          </span>
          <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
        </label>
        {error ? <p className="fx-error">{error}</p> : null}
        <div className="fx-row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="fx-btn" onClick={() => router.back()}>Cancel</button>
          <button className="fx-btn fx-btn--primary" disabled={!valid || busy}>{busy ? "Posting…" : "Post"}</button>
        </div>
      </form>
    </div>
  );
}
