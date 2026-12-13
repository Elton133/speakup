"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import type { Author } from "../../lib/types";
import { Avatar } from "../_ui/post-bits";
import { useToast, softSpring } from "../_ui/motion";
import { CheckIcon } from "../_ui/icons";
import { AuthButton } from "../_ui/auth-button";

type Circle = { id: string; name: string; description: string; color: string; memberCount: number; lastMessageAt: string | null; unread: boolean; invitedBy?: Author | null };

/** Circles: small private groups you gather yourself. */
export default function CirclesPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const client = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: ["circles"], enabled: signedIn, queryFn: () => api<{ circles: Circle[]; invites: Circle[] }>("/circles") });
  const [creating, setCreating] = useState(false);

  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => api(`/circles/${id}/${accept ? "accept" : "decline"}`, { method: "POST" }),
    onSuccess: (_d, v) => {
      toast(v.accept ? "You're in." : "Invitation declined");
      client.invalidateQueries({ queryKey: ["circles"] });
    },
  });

  if (session.status === "signedOut") {
    return (
      <div className="fx-page fx-page--narrow">
        <h1>Circles</h1>
        <p className="fx-muted">Small private groups with the people you trust.</p>
        <AuthButton className="fx-btn fx-btn--primary">Sign in</AuthButton>
      </div>
    );
  }

  return (
    <div className="fx-page fx-page--narrow">
      <div className="fx-page__head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Circles</h1>
        <button className="fx-btn fx-btn--primary" onClick={() => setCreating(!creating)}>{creating ? "Cancel" : "New circle"}</button>
      </div>
      <p className="fx-muted" style={{ marginTop: -8 }}>
        Small private groups, up to 25 people, with the people you trust. Only members can see a circle.
      </p>

      {creating ? <CreateCircle onDone={() => setCreating(false)} /> : null}

      {list.data?.invites.length ? (
        <>
          <h2>Invitations</h2>
          {list.data.invites.map((c) => (
            <div key={c.id} className="fx-list-row fx-unread">
              <span className="fx-circle-dot" style={{ background: c.color }} />
              <span style={{ flex: 1 }}>
                <strong>{c.name}</strong>
                <span className="fx-muted">{c.invitedBy ? `${c.invitedBy.displayName} invited you` : "You're invited"} · {c.memberCount} in</span>
              </span>
              <button className="fx-btn fx-btn--primary" onClick={() => respond.mutate({ id: c.id, accept: true })}>Join</button>
              <button className="fx-btn fx-btn--ghost" onClick={() => respond.mutate({ id: c.id, accept: false })}>Decline</button>
            </div>
          ))}
        </>
      ) : null}

      <h2>Your circles</h2>
      {list.isPending ? <div className="fx-spinner" /> : null}
      {list.data && !list.data.circles.length ? <p className="fx-muted">No circles yet. Start one with people you follow who follow you back.</p> : null}
      {list.data?.circles.map((c, i) => (
        <motion.div key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: i * 0.04 }}>
          <Link href={`/circles/${c.id}`} className="fx-list-row">
            <span className="fx-circle-dot" style={{ background: c.color }} />
            <span style={{ flex: 1 }}>
              <strong>{c.name}</strong>
              <span className="fx-muted">{c.description || `${c.memberCount} member${c.memberCount === 1 ? "" : "s"}`}</span>
            </span>
            {c.unread ? <span className="fx-dot-new" aria-label="New messages" /> : null}
          </Link>
        </motion.div>
      ))}
    </div>
  );
}

function CreateCircle({ onDone }: { onDone: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const eligible = useQuery({ queryKey: ["circles", "eligible"], queryFn: () => api<{ people: Author[] }>("/circles/eligible"), select: (d) => d.people });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => api("/circles", { method: "POST", json: { name, description, memberIds: picked } }),
    onSuccess: () => {
      toast("Circle started. Invitations sent.");
      client.invalidateQueries({ queryKey: ["circles"] });
      onDone();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Couldn't start the circle."),
  });

  return (
    <motion.form
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      transition={softSpring}
      style={{ display: "grid", gap: 14, overflow: "hidden", margin: "16px 0" }}
      onSubmit={(e) => (e.preventDefault(), create.mutate())}
    >
      <label className="fx-field">Name<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Sunday walk group" /></label>
      <label className="fx-field">What it&apos;s for (optional)<input value={description} maxLength={160} onChange={(e) => setDescription(e.target.value)} placeholder="Checking in on each other" /></label>
      <div className="fx-field">
        Invite people
        <span className="fx-muted" style={{ fontWeight: 400, fontSize: 13 }}>You can add people you follow who follow you back.</span>
        {eligible.isPending ? <div className="fx-spinner" /> : null}
        {eligible.data && !eligible.data.length ? <span className="fx-muted" style={{ fontWeight: 400 }}>Nobody yet. Follow people and when they follow you back, you can add them.</span> : null}
        <div style={{ display: "grid", gap: 4 }}>
          {eligible.data?.map((p) => {
            const on = picked.includes(p.id);
            return (
              <button
                type="button"
                key={p.id}
                className={`fx-list-row fx-pick ${on ? "is-on" : ""}`}
                onClick={() => setPicked(on ? picked.filter((x) => x !== p.id) : [...picked, p.id])}
                aria-pressed={on}
              >
                <Avatar author={p} size={36} />
                <span style={{ flex: 1, textAlign: "left" }}>{p.displayName} <span className="fx-muted">@{p.handle}</span></span>
                <span className="fx-pick__check">{on ? <CheckIcon size={18} /> : null}</span>
              </button>
            );
          })}
        </div>
      </div>
      {error ? <p className="fx-error">{error}</p> : null}
      <button className="fx-btn fx-btn--primary" disabled={!name.trim() || create.isPending}>{create.isPending ? "Starting…" : "Start circle"}</button>
    </motion.form>
  );
}
