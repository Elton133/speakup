"use client";

import "./circles.css";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon } from "@hugeicons/core-free-icons";
import type { Author } from "../../lib/types";
import {
  circleLink,
  copyText,
  shareLink,
  useCircleEligible,
  useCircleLink,
  useCreateCircle,
  useInviteToCircle,
  useResetCircleLink,
  type Circle,
  type CircleVisibility,
} from "../../lib/circles";
import { Avatar } from "../_ui/post-bits";
import { OfficialBadge } from "../_ui/official-badge";
import { useToast, spring } from "../_ui/motion";
import { CheckIcon, CloseIcon, CopyIcon, GlobeGlyph, LockGlyph, SearchIcon, ShareOutIcon } from "../_ui/icons";

/* ------------------------------------------------------------- modal ---- */

/** A dialog over the page: a sheet from the bottom on phones, a card in the middle on computers. */
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open ? (
        <motion.div className="cr-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <div className="cr-modal__scrim" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="cr-modal__card"
            initial={reduced ? false : { y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
            transition={spring}
          >
            <div className="cr-modal__head">
              <button type="button" className="ck-iconbtn" aria-label="Close" onClick={onClose}>
                <CloseIcon size={22} />
              </button>
              <h2 id={titleId}>{title}</h2>
            </div>
            <div className="cr-modal__body">{children}</div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------- faces ---- */

/** A few overlapping faces and "+N". */
export function Faces({ people, total, size = 26 }: { people: Author[]; total: number; size?: number }) {
  const extra = Math.max(0, total - people.length);
  return (
    <span className="cr-faces">
      {people.map((p) => (
        <span key={p.id} className="cr-face" style={{ marginLeft: -size * 0.32 }}>
          <Avatar author={p} size={size} />
        </span>
      ))}
      {extra > 0 ? (
        <span className="cr-face cr-face--more" style={{ marginLeft: -size * 0.32, height: size + 4, minWidth: size + 4 }}>
          +{extra}
        </span>
      ) : null}
    </span>
  );
}

export function KindChip({ visibility, label = false }: { visibility?: CircleVisibility; label?: boolean }) {
  const isPublic = visibility === "public";
  return (
    <span className={`cr-chip ${label ? "has-label" : ""}`} aria-label={isPublic ? "Public circle" : "Private circle"}>
      {isPublic ? <GlobeGlyph size={13} strokeWidth={2} /> : <LockGlyph size={13} strokeWidth={2} />}
      {label ? <span>{isPublic ? "public" : "private"}</span> : null}
    </span>
  );
}

/* -------------------------------------------------------- visibility ---- */

const KINDS: { key: CircleVisibility; title: string; detail: string }[] = [
  { key: "private", title: "private circle", detail: "invite or link only" },
  { key: "public", title: "public circle", detail: "anyone can find it and join" },
];

/** Public or private, as two rows with a tick. */
export function VisibilityPicker({ value, onChange, disabled }: { value: CircleVisibility; onChange: (v: CircleVisibility) => void; disabled?: boolean }) {
  return (
    <div className="cr-choices" role="radiogroup" aria-label="Who can find it">
      {KINDS.map((k) => {
        const on = value === k.key;
        return (
          <button
            key={k.key}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            className={`cr-choice ${on ? "is-on" : ""}`}
            onClick={() => !on && onChange(k.key)}
          >
            <span className="cr-choice__icon">{k.key === "public" ? <GlobeGlyph size={20} /> : <LockGlyph size={20} />}</span>
            <span className="cr-choice__text">
              <strong>{k.title}</strong>
              <small>{k.detail}</small>
            </span>
            <span className="cr-choice__tick">{on ? <CheckIcon size={16} strokeWidth={2.4} /> : null}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------- start circle ---- */

/** Start a circle: public or private, a name, an optional line on what it's for. You land in it. */
export function StartCircleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const create = useCreateCircle();
  const [visibility, setVisibility] = useState<CircleVisibility>("private");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ready = name.trim().length > 0 && !create.isPending;

  function submit() {
    if (!ready) return;
    setError(null);
    create.mutate(
      { name: name.trim(), description: description.trim(), visibility },
      {
        onSuccess: ({ circle }) => {
          onClose();
          setName("");
          setDescription("");
          router.push(`/circles/${circle.id}`);
        },
        onError: (e) => setError(e instanceof Error ? e.message : "Couldn't start the circle."),
      },
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="start a circle">
      <form
        className="cr-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <VisibilityPicker value={visibility} onChange={setVisibility} />
        <label className="cr-field">
          <span>name</span>
          <input autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="sunday walk group" />
        </label>
        <label className="cr-field">
          <span>what it&apos;s for (optional)</span>
          <textarea value={description} maxLength={160} rows={2} onChange={(e) => setDescription(e.target.value)} placeholder="checking in on each other" />
        </label>
        {error ? <p className="cr-error">{error}</p> : null}
        <button type="submit" className="ck-pillbtn cr-wide" disabled={!ready}>
          {create.isPending ? "starting…" : "start circle"}
        </button>
        <p className="cr-hint">Up to 25 people. You can invite friends and share a link once it&apos;s started.</p>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------ invite ---- */

/**
 * Invite people: your friends (people who follow you back), searchable, each
 * with its own invite button, and the circle's link underneath.
 */
export function InviteModal({ circle, open, onClose, canInvite }: { circle: Circle; open: boolean; onClose: () => void; canInvite: boolean }) {
  const toast = useToast();
  const people = useCircleEligible(open && canInvite);
  const invite = useInviteToCircle(circle.id);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const needle = q.trim().toLowerCase().replace(/^@/, "");
  const list = (people.data ?? []).filter((p) => !needle || p.displayName.toLowerCase().includes(needle) || p.handle.toLowerCase().includes(needle));
  const statusOf = (id: string) => {
    const m = circle.members?.find((x) => x.id === id);
    return m?.status === "active" ? "in the circle" : m || sent.has(id) ? "invited" : null;
  };

  function send(id: string) {
    setBusy(id);
    invite.mutate([id], {
      onSuccess: () => setSent((s) => new Set(s).add(id)),
      onError: (e) => toast(e instanceof Error ? e.message : "Couldn't invite them."),
      onSettled: () => setBusy(null),
    });
  }

  return (
    <Modal open={open} onClose={onClose} title="invite people">
      {canInvite ? (
        <>
          <label className="ck-search">
            <SearchIcon size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="search your friends" aria-label="Search your friends" autoCapitalize="none" autoCorrect="off" />
          </label>
          <p className="cr-hint">You can add people you follow who follow you back.</p>
          {people.isPending ? <div className="fx-spinner" /> : null}
          {people.data && !people.data.length ? <p className="cr-hint">Nobody yet. Follow people, and when they follow you back you can add them. Or share the link below.</p> : null}
          {people.data?.length && !list.length ? <p className="cr-hint">No one matches “{q}”.</p> : null}
          <div className="cr-people">
            {list.map((p) => {
              const status = statusOf(p.id);
              return (
                <div key={p.id} className="cr-person">
                  <Avatar author={p} size={40} />
                  <span className="cr-person__text">
                    <strong>
                      {p.displayName}
                      <OfficialBadge size={14} show={p.official} />
                    </strong>
                    <small>@{p.handle}</small>
                  </span>
                  {status ? (
                    <span className="cr-person__status">{status}</span>
                  ) : (
                    <button type="button" className="ck-pillbtn ck-pillbtn--sm" disabled={busy === p.id} onClick={() => send(p.id)}>
                      {busy === p.id ? "…" : "invite"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <p className="cr-hint">In a private circle, its owner and admins invite people. You can still share the link.</p>
      )}
      <LinkCard circle={circle} />
    </Modal>
  );
}

/* -------------------------------------------------------------- link ---- */

/** The circle's invite link with copy, share and (for the people who run it) reset. */
export function LinkCard({ circle, canReset = false }: { circle: Circle; canReset?: boolean }) {
  const toast = useToast();
  const link = useCircleLink(circle.id, Boolean(circle.viewerRole));
  const reset = useResetCircleLink(circle.id);
  const url = link.data ? circleLink(link.data) : "";

  return (
    <div className="cr-link">
      <span className="cr-link__label">or share the link</span>
      <span className="cr-link__url">{url ? url.replace(/^https?:\/\//, "") : link.isError ? "couldn't load the link" : "…"}</span>
      <div className="cr-link__actions">
        <button
          type="button"
          className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm"
          disabled={!url}
          onClick={() => void copyText(url).then((ok) => toast(ok ? "Link copied" : url))}
        >
          <CopyIcon size={16} /> copy
        </button>
        <button
          type="button"
          className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm"
          disabled={!url}
          onClick={() =>
            void shareLink(url, `Join my circle “${circle.name}” on forooms`).then((r) => {
              if (r === "copied") toast("Link copied");
              else if (r === "failed") toast(url);
            })
          }
        >
          <ShareOutIcon size={16} /> share
        </button>
        {canReset ? (
          <button
            type="button"
            className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm"
            disabled={reset.isPending}
            onClick={() => {
              if (!confirm("Reset the invite link? The old link will stop working. Anyone who already joined stays in.")) return;
              reset.mutate(undefined, {
                onSuccess: () => toast("New link made"),
                onError: (e) => toast(e instanceof Error ? e.message : "Couldn't reset it."),
              });
            }}
          >
            <HugeiconsIcon icon={RefreshIcon} size={16} color="currentColor" strokeWidth={1.8} aria-hidden="true" /> reset
          </button>
        ) : null}
      </div>
    </div>
  );
}
