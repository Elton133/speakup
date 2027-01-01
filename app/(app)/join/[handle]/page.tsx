"use client";

import "../../_ui/chat/chat.css";
import "../../circles/circles.css";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { api, useSession } from "../../../lib/forooms-api";
import { useProfile } from "../../../lib/queries";
import { Avatar } from "../../_ui/post-bits";
import { OfficialBadge } from "../../_ui/official-badge";
import { FollowButton } from "../../_ui/follow-button";
import { AuthButton } from "../../_ui/auth-button";
import { useAuthPrompt } from "../../_ui/providers";
import { AppNote } from "../../invite/app-note";

/** Who sent the invite, kept in this browser until the account it brought in reports it. */
const REFERRAL_KEY = "forooms.referral";

/**
 * A friend's invite link (forooms.co/join/<handle>), like the app's
 * (mobile/src/app/join/[handle].tsx): who invited you, and a way in. Signed
 * out, sign up right here (the modal opens over this page); once signed in,
 * the friend gets the credit (POST /users/me/referral, which the server only
 * counts for new accounts) and you can follow them, which makes you friends
 * when they follow you too.
 */
export default function JoinPage() {
  const { handle = "" } = useParams<{ handle: string }>();
  const clean = decodeURIComponent(handle).replace(/^@/, "");
  const session = useSession();
  const prompt = useAuthPrompt();
  const profile = useProfile(clean);
  const inviter = profile.data;
  const signedIn = session.status === "signedIn";
  const isMe = Boolean(inviter?.viewer?.isMe);

  // Remember whose link this was, so a sign-up that happens here still credits them.
  useEffect(() => {
    if (!clean) return;
    try {
      localStorage.setItem(REFERRAL_KEY, clean);
    } catch {
      /* private mode: reported below while this page is open anyway */
    }
  }, [clean]);

  // Signed in (usually just signed up in the modal): report it once.
  const reported = useRef(false);
  useEffect(() => {
    if (!signedIn || reported.current || !clean || isMe) return;
    reported.current = true;
    void api("/users/me/referral", { method: "POST", json: { ref: clean } })
      .catch(() => undefined)
      .finally(() => {
        try {
          localStorage.removeItem(REFERRAL_KEY);
        } catch {
          /* nothing to clean up */
        }
      });
  }, [signedIn, clean, isMe]);

  // Arriving signed out: offer to make an account straight away.
  const signedOut = session.status === "signedOut";
  const name = inviter?.displayName;
  const settled = !profile.isPending;
  useEffect(() => {
    if (signedOut && settled) prompt(name ? `${name} invited you to forooms. Make an account to join them.` : undefined, "signup");
  }, [signedOut, settled, name, prompt]);

  if (session.status === "loading" || profile.isPending) return <div className="fx-spinner" />;

  const deepLink = `forooms://join/${encodeURIComponent(clean)}`;
  const first = inviter?.displayName.split(" ")[0] ?? "your friend";

  return (
    <div className="cr-page cr-page--narrow">
      <div className="cr-invitepage">
        {inviter ? (
          <>
            <Avatar author={inviter} size={96} />
            <span className="cr-invitepage__kicker">{isMe ? "this is your invite link" : `${inviter.displayName} invited you to forooms`}</span>
            <h1 className="cr-title" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {inviter.displayName}
              <OfficialBadge size={20} show={inviter.official} />
            </h1>
            <p className="cr-hint" style={{ margin: 0 }}>@{inviter.handle}</p>
            {inviter.bio ? <p className="cr-about">{inviter.bio}</p> : null}
          </>
        ) : (
          <>
            <span className="cr-invitepage__kicker">you&apos;re invited to forooms</span>
            <h1 className="cr-title">real conversations with your people.</h1>
          </>
        )}

        {isMe ? (
          <p className="cr-hint">Share it with friends. When they sign up through it, they&apos;ll count towards your invites.</p>
        ) : signedIn ? (
          inviter ? (
            <>
              <p className="cr-hint">
                {inviter.viewer?.isFollowing && inviter.viewer.followsYou
                  ? `You and ${first} are friends.`
                  : inviter.viewer?.followsYou
                    ? `${first} follows you. Follow back to be friends.`
                    : `Follow ${first} to see their posts. When they follow you too, you're friends.`}
              </p>
              <div className="cr-actions">
                <FollowButton
                  key={String(inviter.viewer?.isFollowing)}
                  userId={inviter.id}
                  name={inviter.displayName}
                  following={Boolean(inviter.viewer?.isFollowing)}
                  followsYou={Boolean(inviter.viewer?.followsYou)}
                />
                <Link href={`/@${inviter.handle}`} className="ck-pillbtn ck-pillbtn--dark">see profile</Link>
                <Link href="/" className="ck-pillbtn ck-pillbtn--dark">go to your feed</Link>
              </div>
            </>
          ) : (
            <Link href="/" className="ck-pillbtn ck-pillbtn--orange cr-big">go to your feed</Link>
          )
        ) : (
          <>
            <p className="cr-hint">Real conversations with your people, about the things you care about. Make an account to join {first}.</p>
            <div className="cr-actions">
              <AuthButton mode="signup" className="ck-pillbtn ck-pillbtn--orange cr-big">sign up</AuthButton>
              <AuthButton className="ck-pillbtn ck-pillbtn--dark cr-big">sign in</AuthButton>
            </div>
          </>
        )}

        <AppNote deepLink={deepLink} />
      </div>
    </div>
  );
}
