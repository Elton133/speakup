"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { uploadImage } from "../../../lib/media";
import { cardFor } from "../../../lib/cards";
import { useForumCategories, useForumInvite, useMuteForum, useUpdateForumImages, type ForumFull } from "../../../lib/forums";
import { Avatar, compact } from "../../_ui/post-bits";
import { OfficialBadge } from "../../_ui/official-badge";
import { useToast } from "../../_ui/motion";
import { CameraIcon, CloseIcon, CopyIcon, ShareOutIcon } from "../../_ui/icons";
import { ForumMark, errorText, roleLabel } from "./bits";

/**
 * The foroom at a glance, like the app's forum screen: cover and photo
 * (owners and moderators change them), what it's about, who's in charge,
 * the invite link and mute. Docked on wide screens, a drawer elsewhere.
 */
export function AboutPanel({
  forum: f,
  open,
  onClose,
  signedIn,
  onJoin,
  onLeave,
  joining,
  onManage,
  onSettings,
}: {
  forum: ForumFull;
  open: boolean;
  onClose: () => void;
  signedIn: boolean;
  onJoin: () => void;
  onLeave: () => void;
  joining: boolean;
  onManage: () => void;
  /** Owners and moderators: open the foroom's settings. */
  onSettings: () => void;
}) {
  const toast = useToast();
  const categories = useForumCategories();
  const category = categories.data?.find((c) => c.id === f.categoryId);
  const staff = f.viewerRole === "owner" || f.viewerRole === "moderator";
  const member = Boolean(f.viewerRole);

  const images = useUpdateForumImages(f.id);
  const [busy, setBusy] = useState<"avatar" | "cover" | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);

  async function changePhoto(kind: "avatar" | "cover", file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    try {
      const { url } = await uploadImage(file, kind);
      await images.mutateAsync(kind === "avatar" ? { avatarUrl: url } : { coverUrl: url });
      toast(kind === "avatar" ? "Photo updated" : "Cover updated");
    } catch (e) {
      toast(errorText(e, "The photo didn't upload."));
    } finally {
      setBusy(null);
    }
  }

  async function removePhoto(kind: "avatar" | "cover") {
    setBusy(kind);
    try {
      await images.mutateAsync(kind === "avatar" ? { avatarUrl: null } : { coverUrl: null });
      toast(kind === "avatar" ? "Photo removed" : "Cover removed");
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  // What the server says (`viewerMuted`), with the switch flipping at once while it saves.
  const [flipped, setFlipped] = useState<boolean | null>(null);
  const muted = flipped ?? Boolean(f.viewerMuted);
  const mute = useMuteForum(f.id);
  function toggleMute() {
    const next = !muted;
    setFlipped(next);
    mute.mutate(next, {
      onSuccess: () => {
        // The foroom has been refetched by now; its viewerMuted takes over.
        setFlipped(null);
        toast(next ? `${f.name} is muted` : `${f.name} is unmuted`);
      },
      onError: (e) => {
        setFlipped(null);
        toast(errorText(e));
      },
    });
  }

  const invite = useForumInvite(f.id);
  const [link, setLink] = useState<string | null>(null);
  async function getLink() {
    if (link) return link;
    const r = await invite.mutateAsync();
    setLink(r.url);
    return r.url;
  }
  async function copyLink() {
    try {
      const url = await getLink();
      await navigator.clipboard.writeText(url);
      toast("Invite link copied");
    } catch (e) {
      toast(errorText(e, "Couldn't copy the link."));
    }
  }
  async function shareLink() {
    try {
      const url = await getLink();
      if (navigator.share) await navigator.share({ title: f.name, text: `Join ${f.name} on Forooms`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Invite link copied");
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      toast(errorText(e, "Couldn't share the link."));
    }
  }

  const cover = f.coverUrl || cardFor({ id: f.id }).image;

  return (
    <>
      <div className={`fr-about-scrim ${open ? "is-open" : ""}`} onClick={onClose} />
      <aside className={`fr-about ${open ? "is-open" : ""}`} aria-label={`About ${f.name}`}>
        <button type="button" className="ck-iconbtn fr-about__close" aria-label="Close" onClick={onClose}>
          <CloseIcon size={20} />
        </button>
        <div className="fr-cover">
          {/* eslint-disable-next-line @next/next/no-img-element -- user uploads on our own CDN */}
          <img src={cover} alt="" />
          {staff ? (
            <>
              <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => void changePhoto("cover", e.target.files?.[0]).finally(() => (e.target.value = ""))} />
              <button
                type="button"
                className="fr-photo-btn fr-photo-btn--cover"
                aria-label={f.coverUrl ? "Change cover photo" : "Add cover photo"}
                title={f.coverUrl ? "Change cover photo" : "Add cover photo"}
                disabled={busy === "cover"}
                onClick={() => coverInput.current?.click()}
              >
                {busy === "cover" ? "…" : <CameraIcon size={17} />}
              </button>
            </>
          ) : null}
        </div>
        <div className="fr-about__intro">
          <div className="fr-about__avatar">
            <ForumMark forum={f} size={76} />
            {staff ? (
              <>
                <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => void changePhoto("avatar", e.target.files?.[0]).finally(() => (e.target.value = ""))} />
                <button
                  type="button"
                  className="fr-photo-btn fr-photo-btn--avatar"
                  aria-label={f.avatarUrl ? "Change profile photo" : "Add profile photo"}
                  title={f.avatarUrl ? "Change profile photo" : "Add profile photo"}
                  disabled={busy === "avatar"}
                  onClick={() => avatarInput.current?.click()}
                >
                  {busy === "avatar" ? "…" : <CameraIcon size={15} />}
                </button>
              </>
            ) : null}
          </div>
          {category ? (
            <span className="fr-about__cat" style={{ color: category.color }}>
              {category.name}
            </span>
          ) : null}
          <h2 className="fr-about__name">{f.name}</h2>
          {f.description ? <p className="fr-about__desc">{f.description}</p> : null}
          <div className="fr-about__meta">
            <span>
              {compact(f.memberCount)} {f.memberCount === 1 ? "member" : "members"}
            </span>
            <span>
              {f.channels.length} {f.channels.length === 1 ? "room" : "rooms"}
            </span>
            {f.activeNow ? (
              <span className="fr-card__live">
                <span className="fr-livedot" /> {f.activeNow} here now
              </span>
            ) : null}
          </div>
          <div className="fr-about__actions">
            {f.viewerRole === "owner" ? (
              <span className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" style={{ cursor: "default" }}>
                you lead this
              </span>
            ) : member ? (
              <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" disabled={joining} onClick={onLeave}>
                joined · leave
              </button>
            ) : (
              <button type="button" className="ck-pillbtn ck-pillbtn--orange ck-pillbtn--sm" disabled={joining} onClick={onJoin}>
                join
              </button>
            )}
            {staff ? (
              <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" onClick={onSettings}>
                settings
              </button>
            ) : null}
            {staff && f.coverUrl ? (
              <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" disabled={busy !== null} onClick={() => void removePhoto("cover")}>
                remove cover
              </button>
            ) : null}
            {staff && f.avatarUrl ? (
              <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" disabled={busy !== null} onClick={() => void removePhoto("avatar")}>
                remove photo
              </button>
            ) : null}
          </div>
        </div>

        {/* A foroom waiting for approval has nobody to invite yet: only its creator can open it. */}
        {member && f.status !== "pending" ? (
          <section className="fr-about__block">
            <h3>invite people</h3>
            <div className="fr-invite">
              <code>{link ? link.replace(/^https?:\/\//, "") : "a link anyone can join with"}</code>
              <button type="button" className="ck-iconbtn" aria-label="Copy invite link" title="Copy invite link" disabled={invite.isPending} onClick={() => void copyLink()}>
                <CopyIcon size={18} />
              </button>
              <button type="button" className="ck-pillbtn ck-pillbtn--sm" disabled={invite.isPending} onClick={() => void shareLink()}>
                <ShareOutIcon size={15} /> share
              </button>
            </div>
            <p className="fr-hint">The link works for two weeks{staff ? ", until a moderator resets it in settings" : ""}.</p>
          </section>
        ) : signedIn ? null : (
          <section className="fr-about__block">
            <p className="fr-hint">Sign in to join, talk in its rooms and invite friends.</p>
          </section>
        )}

        {f.moderators.length ? (
          <section className="fr-about__block">
            <h3>
              people in charge
              {f.viewerRole === "owner" ? (
                <button type="button" className="fr-linkbtn" onClick={onManage}>
                  manage
                </button>
              ) : null}
            </h3>
            <div className="fr-people">
              {f.moderators.map((p) => (
                <Link key={p.id} href={`/@${p.handle}`} className="fr-person">
                  <Avatar author={p} size={40} />
                  <span className="fr-person__who">
                    <strong>
                      {p.displayName}
                      <OfficialBadge show={p.official} size={14} />
                    </strong>
                    <span>@{p.handle}</span>
                  </span>
                  <span className="fr-role">{roleLabel(p.role)}</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {member ? (
          <section className="fr-about__block" style={{ paddingBottom: 24 }}>
            <div className="fr-toggle">
              <span>
                mute this foroom
                <small>Stay a member, but hear nothing from it.</small>
              </span>
              <button type="button" role="switch" aria-checked={muted} aria-label="Mute this foroom" className="fr-switch" disabled={mute.isPending} onClick={toggleMute} />
            </div>
          </section>
        ) : null}
      </aside>
    </>
  );
}
