"use client";

import Link from "next/link";
import { useSession } from "../../../lib/forooms-api";
import { useStanding, type Standing } from "../../../lib/account";
import { LoadState, SignInFirst, SubPage } from "../settings-ui";

const LOOK: Record<Standing["state"], { label: string; color: string }> = {
  good: { label: "all good", color: "#2E9E6A" },
  warned: { label: "warned", color: "#F5A524" },
  limited: { label: "limited", color: "#EC5800" },
  suspended: { label: "suspended", color: "#E5484D" },
};

/** Account standing, in plain words (account-standing.tsx in the app). GET /users/me/standing */
export default function StandingPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const standing = useStanding(signedIn);

  if (session.status === "loading") return <div className="fx-spinner" />;
  const s = standing.data;
  const look = s ? (LOOK[s.state] ?? LOOK.good) : null;
  return (
    <SubPage title="account standing" intro="How your account is doing with the community guidelines.">
      {!signedIn ? (
        <SignInFirst what="your account standing" />
      ) : (
        <>
          <LoadState loading={standing.isPending} error={standing.isError} onRetry={() => standing.refetch()} />
          {s && look ? (
            <div className="st-standing">
              <span className="st-standing__state">
                <span className="st-standing__dot" style={{ background: look.color }} aria-hidden="true" />
                {look.label}
              </span>
              <p>{s.explanation}</p>
              {s.strikes ? <small>{s.strikes === 1 ? "1 guideline issue" : `${s.strikes} guideline issues`} on record.</small> : null}
            </div>
          ) : null}
          <p className="st-intro" style={{ marginTop: 14 }}>
            Read the <Link href="/community-guidelines" style={{ color: "#fff", fontWeight: 700 }}>community guidelines</Link> to see what&apos;s okay on Forooms.
          </p>
        </>
      )}
    </SubPage>
  );
}
