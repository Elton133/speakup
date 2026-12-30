"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "../../../lib/forooms-api";
import { useCreateForum, useForumCategories, type ForumFull } from "../../../lib/forums";
import { useAuthPrompt } from "../../_ui/providers";
import { ChevronLeftIcon, CloseIcon, PlusIcon } from "../../_ui/icons";
import { ForumMark, errorText } from "../_parts/bits";
import "../forums.css";

const NAME_MAX = 40;
const DESCRIPTION_MAX = 160;
const MAX_ROOMS = 6;

/** "Book Club!" → "book-club". */
function roomSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 30);
}

/**
 * Start a foroom, like the app (mobile/src/app/forum/new.tsx): a name, what
 * it's about, its topic and its first rooms. New forooms wait for a quick look
 * from the team; meanwhile only you can see them.
 */
export default function NewForumPage() {
  const session = useSession();
  const prompt = useAuthPrompt();
  const router = useRouter();
  const categories = useForumCategories();
  const create = useCreateForum();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [rooms, setRooms] = useState<string[]>(["general"]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<ForumFull | null>(null);

  const slug = roomSlug(draft);

  function addRoom() {
    if (!slug || rooms.length >= MAX_ROOMS) return;
    if (!rooms.includes(slug)) setRooms([...rooms, slug]);
    setDraft("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (session.status !== "signedIn") return prompt("Sign in to start a foroom.");
    if (!categoryId) return setError("Pick a topic for your foroom.");
    if (name.trim().length < 3) return setError("Give it a name of at least 3 letters.");
    if (create.isPending) return;
    setError(null);
    create.mutate(
      { name: name.trim(), description: description.trim(), categoryId, channels: rooms.length ? rooms : ["general"] },
      {
        onSuccess: ({ forum }) => {
          if (forum.status === "pending") setSent(forum);
          else router.replace(`/forums/${forum.id}`);
        },
        onError: (err) => setError(errorText(err, "That foroom was not created.")),
      },
    );
  }

  if (sent) {
    return (
      <div className="fr-page">
        <div className="fr-done">
          <ForumMark forum={sent} size={72} />
          <h2>sent to the team ✨</h2>
          <p>
            We&apos;ll take a quick look at “{sent.name}” and let you know, usually within a day. Until then it&apos;s in your forooms, and only you can see it.
          </p>
          <Link href="/forums" className="ck-pillbtn">
            got it
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="fr-page">
      <div className="fr-head">
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Link href="/forums" className="ck-iconbtn" aria-label="Back to forooms">
            <ChevronLeftIcon size={24} />
          </Link>
          <h1 className="fr-title">new foroom</h1>
        </div>
      </div>
      <p className="fr-lede">A home for a conversation you care about. You&apos;ll lead it as its super moderator.</p>

      <form className="fr-form" onSubmit={submit}>
        <label className="fr-field">
          <span className="fr-label">
            name <small>{name.length}/{NAME_MAX}</small>
          </span>
          <input className="fr-input" value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lagos book club" autoFocus />
        </label>

        <label className="fr-field">
          <span className="fr-label">
            what it&apos;s about <small>{description.length}/{DESCRIPTION_MAX}</small>
          </span>
          <textarea className="fr-textarea" value={description} maxLength={DESCRIPTION_MAX} onChange={(e) => setDescription(e.target.value)} placeholder="Who it's for and what you talk about" />
        </label>

        <div className="fr-field">
          <span className="fr-label">topic</span>
          {categories.isPending ? <div className="fx-spinner" style={{ margin: "8px 0" }} /> : null}
          <div className="fr-chips fr-chips--wrap" role="radiogroup" aria-label="Topic">
            {categories.data?.map((c) => {
              const on = categoryId === c.id;
              return (
                <button key={c.id} type="button" role="radio" aria-checked={on} className={`fr-chip ${on ? "is-on" : ""}`} onClick={() => setCategoryId(c.id)}>
                  {c.name}
                </button>
              );
            })}
          </div>
          {categoryId ? <p className="fr-hint">{categories.data?.find((c) => c.id === categoryId)?.description}</p> : null}
        </div>

        <div className="fr-field">
          <span className="fr-label">
            rooms <small>{rooms.length}/{MAX_ROOMS}</small>
          </span>
          <div className="fr-rooms">
            {rooms.map((r) => (
              <span key={r} className="fr-roomchip">
                # {r}
                <button type="button" aria-label={`Remove ${r}`} onClick={() => setRooms(rooms.filter((x) => x !== r))}>
                  <CloseIcon size={14} />
                </button>
              </span>
            ))}
          </div>
          {rooms.length < MAX_ROOMS ? (
            <div className="fr-addroom">
              <input
                className="fr-input"
                value={draft}
                maxLength={40}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addRoom();
                  }
                }}
                placeholder="add a room, e.g. introductions"
                aria-label="Room name"
              />
              <button type="button" className="ck-pillbtn ck-pillbtn--dark" style={{ height: 44 }} disabled={!slug} onClick={addRoom}>
                <PlusIcon size={15} /> add
              </button>
            </div>
          ) : null}
          <p className="fr-hint">Rooms are where people talk. You can host more later.</p>
        </div>

        {error ? <p className="fr-error">{error}</p> : null}
        <div className="fr-actions">
          <button type="submit" className="ck-pillbtn ck-pillbtn--orange" style={{ height: 48, padding: "0 26px", fontSize: 16 }} disabled={create.isPending}>
            {create.isPending ? "creating…" : "create foroom"}
          </button>
          <Link href="/forums" className="ck-pillbtn ck-pillbtn--dark" style={{ height: 48 }}>
            cancel
          </Link>
        </div>
        <p className="fr-hint">New forooms get a quick look from the Forooms team before anyone else can see them.</p>
      </form>
    </div>
  );
}
