"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { api, refreshUser, useSession, type Me } from "../../../lib/forooms-api";
import { uploadImage } from "../../../lib/media";
import { POST_CARDS, cardById, cardFor } from "../../../lib/cards";
import { TOPICS } from "../../../lib/topics";
import { MAX_INTERESTS, PRONOUNS, SWATCHES, VIBES, interestKey, useFeedSettings, useToggleInterest } from "../../../lib/profile";
import { useToast } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";
import { Face } from "../../_ui/profile-bits";
import { CameraIcon, ChevronLeftIcon, ImageIcon, LinkIcon, LocationIcon, PlusIcon, TrashIcon } from "../../_ui/icons";
import "../../[handle]/profile.css";

/**
 * Edit profile, as in the app (mobile/src/app/edit-profile.tsx): your cover
 * (a photo or one of the art cards), photo and vibe up top, then who you are,
 * where you are and what you're into. Name, bio and the rest save together
 * with Save; photos and topics save as soon as you change them.
 */
export default function EditProfilePage() {
  const session = useSession();
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (session.status !== "signedIn") return;
    // The full account (bio, discoverable and the rest), fresh.
    refreshUser().then(setMe, () => setFailed(true));
  }, [session.status]);

  if (session.status === "signedOut") {
    return (
      <div className="pf pf--narrow" style={{ textAlign: "center", paddingTop: 60 }}>
        <p className="fx-muted">Sign in to edit your profile.</p>
        <AuthButton className="pf-pill">sign in</AuthButton>
      </div>
    );
  }
  if (failed) {
    return (
      <div className="pf pf--narrow" style={{ textAlign: "center", paddingTop: 60 }}>
        <p className="fx-muted">Your profile didn&apos;t load. Check your connection.</p>
        <button className="pf-pill" onClick={() => location.reload()}>try again</button>
      </div>
    );
  }
  if (!me) return <div className="fx-spinner" />;
  return <EditForm me={me} />;
}

function EditForm({ me }: { me: Me }) {
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const session = useSession();
  // Photo changes refresh the session user; read the live photo from there.
  const avatarUrl = session.user?.avatarUrl ?? me.avatarUrl;

  const [name, setName] = useState(me.displayName);
  const [bio, setBio] = useState(me.bio ?? "");
  const [pronouns, setPronouns] = useState(me.pronouns ?? "");
  const [location, setLocation] = useState(me.location ?? "");
  const [link, setLink] = useState(me.link ?? "");
  const [vibe, setVibe] = useState(me.vibe ?? "");
  const [cardId, setCardId] = useState<string | null>(me.profileCard ?? null);
  const [color, setColor] = useState(me.avatarColor || SWATCHES[0]!);
  const [discoverable, setDiscoverable] = useState(me.isDiscoverable ?? true);
  // Your own cover photo, if you've uploaded one; it wins over the card.
  const [cover, setCover] = useState<string | null>(me.coverUrl ?? null);
  const [savedCover, setSavedCover] = useState<string | null>(me.coverUrl ?? null);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<"avatar" | "cover" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const card = cardById(cardId) ?? cardFor({ id: me.id });
  const settings = useFeedSettings();
  const toggleTopic = useToggleInterest();
  const mine = new Set(settings.data?.interests ?? []);

  function refreshEverywhere() {
    void client.invalidateQueries({ queryKey: ["profile"] });
  }

  /** Photos save on their own as soon as they're uploaded or removed, like the app. */
  async function changePhoto(kind: "avatar" | "cover", file: File | null) {
    setError(null);
    setBusy(kind);
    try {
      const url = file ? (await uploadImage(file, kind)).url : null;
      await api("/users/me", { method: "PATCH", json: kind === "avatar" ? { avatarUrl: url } : { coverUrl: url } });
      if (kind === "cover") {
        setCover(url);
        setSavedCover(url);
      }
      await refreshUser();
      refreshEverywhere();
      toast(file ? (kind === "avatar" ? "Photo updated" : "Cover updated") : kind === "avatar" ? "Photo removed" : "Cover removed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The photo didn't upload.");
    } finally {
      setBusy(null);
    }
  }

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (saving) return;
    if (!name.trim()) return setError("Add your name.");
    setSaving(true);
    setError(null);
    try {
      // Everything public is screened like posts on the server.
      await api("/users/me", {
        method: "PATCH",
        json: {
          displayName: name.trim(),
          bio: bio.trim(),
          avatarColor: color,
          pronouns: pronouns.trim(),
          location: location.trim(),
          link: link.trim(),
          vibe,
          profileCard: cardId,
          isDiscoverable: discoverable,
          // Picking a card after uploading a photo swaps back to the card.
          ...(cover !== savedCover ? { coverUrl: cover } : {}),
        },
      });
      const user = await refreshUser();
      refreshEverywhere();
      toast("Profile updated ✨");
      router.push(`/@${user.handle}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  }

  const pick = (input: React.RefObject<HTMLInputElement | null>) => input.current?.click();

  return (
    <form className="pf pf--narrow" onSubmit={save}>
      <div className="pf-bar">
        <Link className="pf-round" href={`/@${me.handle}`} aria-label="Back to your profile">
          <ChevronLeftIcon size={22} />
        </Link>
        <h1>edit profile</h1>
        <button className="pf-pill pf-pill--orange" disabled={saving || busy !== null}>
          {saving ? "saving…" : "save"}
        </button>
      </div>

      {/* Hidden pickers; JPEG out, resized in the browser (lib/media.ts). */}
      <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && changePhoto("avatar", e.target.files[0]), (e.target.value = ""))} />
      <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && changePhoto("cover", e.target.files[0]), (e.target.value = ""))} />

      {/* Your cover, with the photo and vibe on its bottom edge. */}
      <div className="pe-banner" style={{ backgroundImage: `url(${cover ?? card.image})` }}>
        {busy === "cover" ? (
          <div className="pe-banner__busy">
            <span className="pe-spin" />
          </div>
        ) : null}
        <button type="button" className="pe-banner__chip" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>
          <ImageIcon size={15} /> {picking ? "done" : "change cover"}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {picking ? (
          <motion.div key="cards" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} style={{ overflow: "hidden" }}>
            <div className="pe-cards" role="radiogroup" aria-label="Cover">
              {/* Your own photo first: upload one, or pick it again once you have. */}
              <button
                type="button"
                role="radio"
                aria-checked={Boolean(cover)}
                aria-label={cover ? "Your cover photo" : "Upload your own cover photo"}
                className={`pe-card pe-card--photo ${cover ? "is-on" : ""}`}
                disabled={busy === "cover"}
                style={cover || savedCover ? { backgroundImage: `url(${cover ?? savedCover})` } : undefined}
                onClick={() => (savedCover && !cover ? setCover(savedCover) : pick(coverInput))}
              >
                {cover || savedCover ? null : <PlusIcon size={20} />}
              </button>
              {POST_CARDS.map((c) => {
                const on = !cover && c.id === card.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={`${c.name} card`}
                    title={c.name}
                    className={`pe-card ${on ? "is-on" : ""}`}
                    style={{ backgroundImage: `url(${c.image})`, backgroundColor: c.bg }}
                    onClick={() => {
                      setCardId(c.id);
                      setCover(null);
                    }}
                  />
                );
              })}
            </div>
            <div className="pe-cover-actions">
              <button type="button" className="pf-pill pf-pill--ghost pf-pill--small" disabled={busy === "cover"} onClick={() => pick(coverInput)}>
                <CameraIcon size={15} /> {savedCover ? "new cover photo" : "upload a cover photo"}
              </button>
              {savedCover ? (
                <button type="button" className="pf-pill pf-pill--ghost pf-pill--small" disabled={busy === "cover"} onClick={() => changePhoto("cover", null)}>
                  <TrashIcon size={15} /> remove cover photo
                </button>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="pe-identity">
        <div className="pe-avatar">
          <Face person={{ displayName: name || me.displayName, avatarUrl, avatarColor: color }} size={104} />
          {busy === "avatar" ? (
            <span className="pe-avatar__busy">
              <span className="pe-spin" />
            </span>
          ) : null}
          <button type="button" className="pe-avatar__cam" aria-label={avatarUrl ? "Change profile photo" : "Add profile photo"} disabled={busy === "avatar"} onClick={() => pick(avatarInput)}>
            <CameraIcon size={17} />
          </button>
          {vibe ? <span className="pf-vibe">{vibe}</span> : null}
        </div>
        <p className="pe-preview-name">{name || "your name"}</p>
        <p className="pe-preview-handle">
          @{me.handle}
          {pronouns ? ` · ${pronouns}` : ""}
          {location ? ` · 📍 ${location}` : ""}
        </p>
        <div className="pe-photo-actions">
          <button type="button" className="pf-pill pf-pill--ghost pf-pill--small" disabled={busy === "avatar"} onClick={() => pick(avatarInput)}>
            {avatarUrl ? "change photo" : "add photo"}
          </button>
          {avatarUrl ? (
            <button type="button" className="pf-pill pf-pill--ghost pf-pill--small" disabled={busy === "avatar"} onClick={() => changePhoto("avatar", null)}>
              remove
            </button>
          ) : null}
        </div>
        {!avatarUrl ? (
          <div className="pe-swatches" role="radiogroup" aria-label="Photo colour">
            {SWATCHES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={color === s} aria-label={`Colour ${s}`} className={`pe-swatch ${color === s ? "is-on" : ""}`} onClick={() => setColor(s)}>
                <span style={{ background: s }} />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {error ? <p className="pe-error" role="alert">{error}</p> : null}

      <Section title="about you">
        <Field label="name" value={name} onChange={setName} max={40} autoComplete="name" />
        <div style={{ display: "grid", gap: 8 }}>
          <Field label="pronouns" value={pronouns} onChange={setPronouns} max={24} placeholder="optional" />
          <div className="pe-chips">
            {PRONOUNS.map((p) => (
              <button key={p} type="button" aria-pressed={pronouns === p} className={`pe-chip ${pronouns === p ? "is-on" : ""}`} onClick={() => setPronouns(pronouns === p ? "" : p)}>
                {p}
              </button>
            ))}
          </div>
        </div>
        <Field label="bio" value={bio} onChange={setBio} max={160} multiline placeholder="a line or two about you" counter />
      </Section>

      <Section title="your vibe" hint="shows on your photo">
        <div className="pe-vibes" role="radiogroup" aria-label="Vibe">
          {VIBES.map((v) => (
            <button key={v} type="button" role="radio" aria-checked={vibe === v} aria-label={`Vibe ${v}`} className={`pe-vibe ${vibe === v ? "is-on" : ""}`} onClick={() => setVibe(vibe === v ? "" : v)}>
              {v}
            </button>
          ))}
        </div>
      </Section>

      <Section title="around">
        <Field label="location" icon={<LocationIcon size={18} />} value={location} onChange={setLocation} max={40} placeholder="e.g. Accra" />
        <Field label="link" icon={<LinkIcon size={18} />} value={link} onChange={setLink} max={120} placeholder="your site, portfolio, anything" type="url" />
      </Section>

      <Section title="your topics" hint={`${mine.size}/${MAX_INTERESTS} · shapes your feed`}>
        <div className="pe-chips">
          {TOPICS.map((t) => {
            const on = mine.has(interestKey(t));
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                className={`pe-chip ${on ? "is-on" : ""}`}
                onClick={() => {
                  if (!on && mine.size >= MAX_INTERESTS) return toast(`Up to ${MAX_INTERESTS} topics. Take one off to add another.`);
                  toggleTopic.mutate({ topic: t, on: !on }, { onError: () => toast("That didn't save. Try again.") });
                }}
              >
                {t}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="privacy">
        <label className="pe-toggle">
          <span>
            Suggest me to others
            <small>Off: you won&apos;t appear in search or suggestions. People can still find you through your posts.</small>
          </span>
          <input type="checkbox" checked={discoverable} onChange={(e) => setDiscoverable(e.target.checked)} />
          <span className="pe-switch" aria-hidden="true" />
        </label>
      </Section>

      <p className="pe-note">
        Your cover, photo, name, bio and the rest are public. Your username can&apos;t be changed yet. You can still post anonymously whenever you need to.
      </p>
      <div className="fx-row" style={{ marginTop: 18 }}>
        <button className="pf-pill" disabled={saving || busy !== null}>{saving ? "saving…" : "save changes"}</button>
      </div>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="pe-section">
      <div className="pe-section__head">
        <h2>{title}</h2>
        {hint ? <span>{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  max,
  multiline,
  counter,
  icon,
  placeholder,
  type = "text",
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  multiline?: boolean;
  counter?: boolean;
  icon?: React.ReactNode;
  placeholder?: string;
  type?: "text" | "url";
  autoComplete?: string;
}) {
  return (
    <label className="pe-field">
      {label}
      <span className="pe-field__box">
        {icon}
        {multiline ? (
          <textarea value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input
            type="text"
            inputMode={type === "url" ? "url" : undefined}
            autoCapitalize={type === "url" ? "none" : undefined}
            autoCorrect={type === "url" ? "off" : undefined}
            spellCheck={type === "url" ? false : undefined}
            value={value}
            maxLength={max}
            placeholder={placeholder}
            autoComplete={autoComplete}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </span>
      {counter ? <span className="pe-field__count">{value.length}/{max}</span> : null}
    </label>
  );
}
