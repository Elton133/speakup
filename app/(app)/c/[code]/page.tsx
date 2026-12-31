"use client";

import "../../circles/circles.css";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "../../../lib/forooms-api";
import { cardFor } from "../../../lib/cards";
import { useCircleInvitePreview, useJoinCircleByCode } from "../../../lib/circles";
import { useToast } from "../../_ui/motion";
import { useAuthPrompt } from "../../_ui/providers";
import { AuthButton } from "../../_ui/auth-button";
import { KindChip } from "../../circles/circle-bits";

/**
 * A circle invite link (forooms.co/c/<code>), the same link the app shares
 * (mobile/src/components/art-share.tsx circleLink): see the circle, then
 * join. Signed out, you're asked to sign in first.
 */
export default function CircleInvitePage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const prompt = useAuthPrompt();
  const signedIn = session.status === "signedIn";
  // Signed out, the server still says which circle it is (name, about, size).
  const preview = useCircleInvitePreview(code ?? "", session.status !== "loading", signedIn);
  const join = useJoinCircleByCode(code ?? "");
  const c = preview.data?.circle;

  // Arriving signed out: open the sign-in modal once we know which circle it is.
  const signedOut = session.status === "signedOut";
  const settled = !preview.isPending;
  const name = preview.data?.circle.name;
  useEffect(() => {
    if (signedOut && settled) prompt(name ? `Sign in to join ${name}.` : "Sign in to join this circle.");
  }, [signedOut, settled, name, prompt]);

  if (session.status === "loading" || preview.isPending) return <div className="fx-spinner" />;

  if (!signedIn) {
    const art = c ? cardFor({ id: c.id }) : null;
    return (
      <div className="cr-page cr-page--narrow">
        <div className="cr-invitepage">
          {c && art ? (
            <>
              <div className="cr-hero-card cr-hero-card--tall" style={{ backgroundImage: `url(${art.image})`, backgroundColor: art.bg }}>
                <KindChip visibility={c.visibility} label />
                <strong>{c.name}</strong>
                <small>
                  {c.memberCount} {c.memberCount === 1 ? "member" : "members"}
                </small>
              </div>
              <span className="cr-invitepage__kicker">you&apos;re invited to a circle on forooms</span>
              <h1 className="cr-title">{c.name}</h1>
              {c.description ? <p className="cr-about">{c.description}</p> : null}
              <p className="cr-hint">Sign in or make an account to see who&apos;s in it and join.</p>
            </>
          ) : (
            <>
              <span className="cr-invitepage__kicker">you&apos;re invited to a circle on forooms</span>
              <h1 className="cr-title">a small group of friends, talking.</h1>
              <p className="cr-hint">Sign in or make an account to see who&apos;s in it and join.</p>
            </>
          )}
          <div className="cr-actions">
            <AuthButton className="ck-pillbtn">sign in</AuthButton>
            <AuthButton mode="signup" className="ck-pillbtn ck-pillbtn--dark">sign up</AuthButton>
          </div>
        </div>
      </div>
    );
  }

  if (!c) {
    return (
      <div className="cr-page cr-page--narrow">
        <div className="cr-invitepage">
          <h1 className="cr-title">this invite doesn&apos;t work</h1>
          <p className="cr-hint">{preview.error instanceof Error ? preview.error.message : "Ask for a new link."}</p>
          <Link href="/circles" className="ck-pillbtn">your circles</Link>
        </div>
      </div>
    );
  }

  const open = (id: string) => router.replace(`/circles/${id}`);
  const card = cardFor({ id: c.id });

  return (
    <div className="cr-page cr-page--narrow">
      <div className="cr-invitepage">
        <div className="cr-hero-card cr-hero-card--tall" style={{ backgroundImage: `url(${card.image})`, backgroundColor: card.bg }}>
          <KindChip visibility={c.visibility} label />
          <strong>{c.name}</strong>
          <small>
            {c.memberCount} {c.memberCount === 1 ? "member" : "members"}
          </small>
        </div>
        <span className="cr-invitepage__kicker">{preview.data?.member ? "you're in this circle" : "you're invited to the circle"}</span>
        <h1 className="cr-title">{c.name}</h1>
        {c.description ? <p className="cr-about">{c.description}</p> : null}
        <button
          type="button"
          className="ck-pillbtn ck-pillbtn--orange cr-big"
          disabled={join.isPending}
          onClick={() =>
            preview.data?.member
              ? open(c.id)
              : join.mutate(undefined, {
                  onSuccess: ({ circle }) => {
                    toast("You're in 🎉");
                    open(circle.id);
                  },
                  onError: (e) => toast(e instanceof Error ? e.message : "Couldn't join."),
                })
          }
        >
          {preview.data?.member ? "open circle" : join.isPending ? "joining…" : "join circle"}
        </button>
      </div>
    </div>
  );
}
