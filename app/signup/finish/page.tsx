"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, bootstrap, setBirthYear, signOut, useSession } from "../../lib/forooms-api";
import { AuthShell } from "../../components/auth/auth-shell";
import { AgeFields, isKidYear } from "../../components/auth/fields";

/**
 * Google and Apple don't tell us someone's age, and the kids rules depend on
 * it, so a social sign-up sets their birth year here once before anything else.
 */
export default function FinishSignUpPage() {
  const router = useRouter();
  const session = useSession();
  const [year, setYear] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void bootstrap();
  }, []);
  useEffect(() => {
    if (session.status === "signedOut") router.replace("/signin");
    else if (session.status === "signedIn" && !session.user?.needsAge) router.replace("/");
  }, [session, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await setBirthYear(Number(year), isKidYear(year) ? parentEmail : undefined);
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't connect. Try again.");
      setBusy(false);
    }
  }

  const me = session.user;
  return (
    <AuthShell title={me ? `Welcome, ${me.displayName.split(" ")[0]}.` : "One last thing."} subtitle="One last thing before you go in. You can change your name and handle later in your profile.">
      {me ? (
        <p className="acct__you">
          You&apos;re <strong>@{me.handle}</strong>
        </p>
      ) : null}
      <form onSubmit={submit} className="acct__form">
        <AgeFields year={year} setYear={setYear} parentEmail={parentEmail} setParentEmail={setParentEmail} />
        {error ? <p className="acct__error" role="alert">{error}</p> : null}
        <button className="acct__button" disabled={busy || session.status !== "signedIn"}>{busy ? "Saving…" : "Go in"}</button>
        <button type="button" className="acct__textbtn" onClick={() => void signOut().then(() => router.replace("/signin"))}>
          Not you? Sign out
        </button>
      </form>
    </AuthShell>
  );
}
