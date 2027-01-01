"use client";

import "../../_ui/chat/chat.css";
import "../../circles/circles.css";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api, useSession } from "../../../lib/forooms-api";
import type { Author, Forum } from "../../../lib/types";
import { Avatar } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { useAuthPrompt } from "../../_ui/providers";
import { AuthButton } from "../../_ui/auth-button";
import { AppNote } from "../app-note";

type Invite = { forum: Forum; invitedBy: Author | null };

/**
 * Where a foroom invite link lands (forooms.co/invite/<code>), like the app's
 * invite screen (mobile/src/app/invite/[code].tsx): who invited you, to what,
 * and one button to join. Signed out, the sign-in modal opens over this page
 * and you come back to the same button. On an iPhone it can also open the app.
 *   GET /invites/:code · POST /invites/:code/accept → { forumId }
 */
export default function InvitePage() {
  const { code = "" } = useParams<{ code: string }>();
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const session = useSession();
  const prompt = useAuthPrompt();
  const signedIn = session.status === "signedIn";
  const invite = useQuery({
    // Per viewer: whether you're already in it depends on who's asking.
    queryKey: ["forum-invite", code, session.user?.id ?? "anon"],
    enabled: session.status !== "loading" && Boolean(code),
    queryFn: () => api<Invite>(`/invites/${encodeURIComponent(code)}`),
    retry: false,
  });
  const accept = useMutation({
    mutationFn: () => api<{ forumId: string }>(`/invites/${encodeURIComponent(code)}/accept`, { method: "POST" }),
    onSuccess: ({ forumId }) => {
      toast(`Welcome to ${invite.data?.forum.name ?? "the foroom"} 🎉`);
      void client.invalidateQueries({ queryKey: ["forums"] });
      void client.invalidateQueries({ queryKey: ["forum", forumId] });
      router.replace(`/forums/${forumId}`);
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't join. Try again."),
  });

  // Arriving signed out: open the sign-in modal once we know what it's for.
  const name = invite.data?.forum.name;
  const signedOut = session.status === "signedOut";
  const settled = !invite.isPending;
  useEffect(() => {
    if (signedOut && settled) prompt(name ? `Sign in to join ${name}.` : "Sign in to join this foroom.");
  }, [signedOut, settled, name, prompt]);

  if (session.status === "loading" || invite.isPending) return <div className="fx-spinner" />;

  const deepLink = `forooms://invite/${encodeURIComponent(code)}`;

  if (invite.error || !invite.data) {
    const status = invite.error instanceof ApiError ? invite.error.status : 0;
    const dead = status === 404 || status === 410;
    return (
      <div className="cr-page cr-page--narrow">
        <div className="cr-invitepage">
          <h1 className="cr-title">{status === 410 ? "this invite has expired" : dead ? "this invite isn't working" : "that didn't load"}</h1>
          <p className="cr-hint">
            {dead ? "Invite links stop working after a while. Ask whoever sent it for a fresh one." : "Check your connection and try again."}
          </p>
          <div className="cr-actions">
            {dead ? null : (
              <button type="button" className="ck-pillbtn" onClick={() => void invite.refetch()}>try again</button>
            )}
            <Link href="/forums" className="ck-pillbtn ck-pillbtn--dark">browse forooms</Link>
          </div>
        </div>
      </div>
    );
  }

  const { forum, invitedBy } = invite.data;
  const joined = Boolean(forum.viewerRole);
  const open = () => router.replace(`/forums/${forum.id}`);

  return (
    <div className="cr-page cr-page--narrow">
      <div className="cr-invitepage">
        <div
          className="cr-hero-card cr-hero-card--tall"
          style={{
            backgroundColor: forum.color || "#EC5800",
            ...(forum.coverUrl ? { backgroundImage: `url(${forum.coverUrl})` } : {}),
          }}
        >
          <strong>{forum.name}</strong>
          <small>
            {forum.memberCount} {forum.memberCount === 1 ? "member" : "members"}
          </small>
        </div>
        {invitedBy ? (
          <span className="cr-invitepage__kicker" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Avatar author={invitedBy} size={24} /> {invitedBy.displayName} invited you to a foroom
          </span>
        ) : (
          <span className="cr-invitepage__kicker">you&apos;re invited to a foroom</span>
        )}
        <h1 className="cr-title">{forum.name}</h1>
        {forum.description ? <p className="cr-about">{forum.description}</p> : null}

        {signedIn ? (
          <button
            type="button"
            className="ck-pillbtn ck-pillbtn--orange cr-big"
            disabled={accept.isPending}
            onClick={() => (joined ? open() : accept.mutate())}
          >
            {joined ? "open foroom" : accept.isPending ? "joining…" : `join ${forum.name}`}
          </button>
        ) : (
          <>
            <p className="cr-hint">Sign in or make an account to join. You&apos;ll come right back here.</p>
            <div className="cr-actions">
              <AuthButton className="ck-pillbtn">sign in</AuthButton>
              <AuthButton mode="signup" className="ck-pillbtn ck-pillbtn--dark">sign up</AuthButton>
            </div>
          </>
        )}
        {joined ? <p className="cr-hint">You&apos;re already in this foroom.</p> : null}

        <AppNote deepLink={deepLink} />
      </div>
    </div>
  );
}
