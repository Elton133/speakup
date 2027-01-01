"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, api, bootstrap, setBirthYear, signOut, useSession } from "../lib/forooms-api";
import { AuthShell } from "../components/auth/auth-shell";
import { AgeFields, isKidYear } from "../components/auth/fields";

/** The stand-in the server uses when Apple or Google shares no name. */
const NO_NAME = "Friend";
const HANDLE_RE = /^[A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/;

/**
 * Google and Apple don't tell us someone's age (and Apple often not their
 * name), so a social sign-up picks a name and username and sets their birth
 * year here, once, before anything else — like email sign-up's profile step.
 */
export default function FinishSignUpPage() {
  const router = useRouter();
  const session = useSession();
  const me = session.user;
  const [name, setName] = useState<string | null>(null);
  const [handle, setHandle] = useState<string | null>(null);
  // Until they type, the name Apple/Google shared (not the "Friend" stand-in) and the made-up username.
  const nameValue = name ?? (me && me.displayName !== NO_NAME ? me.displayName : "");
  const handleValue = handle ?? me?.handle ?? "";
  // The last username the server said is taken; it only counts while it's still the one typed.
  const [takenHandle, setTakenHandle] = useState<string | null>(null);
  const taken = takenHandle !== null && takenHandle === handleValue.trim();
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

  // Is the username free? Their own made-up one counts as free.
  useEffect(() => {
    const h = handleValue.trim();
    if (!me || h.length < 3 || h.toLowerCase() === me.handle.toLowerCase()) return;
    let live = true;
    const timer = setTimeout(() => {
      api<{ available?: boolean }>(`/auth/handles?handle=${encodeURIComponent(h)}`)
        .then((r) => {
          if (live && r.available === false) setTakenHandle(h);
        })
        .catch(() => undefined);
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [handleValue, me]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const h = handleValue.trim().replace(/^@/, "");
    if (!nameValue.trim()) return setError("Add your name.");
    if (h.length < 3 || !HANDLE_RE.test(h) || h.includes("__")) return setError("Pick a username: at least 3 letters, numbers or underscores.");
    if (taken) return setError("That username is taken. Try another.");
    setBusy(true);
    setError(null);
    try {
      await setBirthYear(Number(year), isKidYear(year) ? parentEmail : undefined, { displayName: nameValue.trim(), handle: h });
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't connect. Try again.");
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Set up your profile" subtitle="Your name and username are how people find you. You can change them later in your profile.">
      <form onSubmit={submit} className="acct__form">
        <label className="acct__field">
          <span>What&apos;s your name?</span>
          <input required maxLength={40} autoComplete="name" value={nameValue} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
        </label>
        <label className="acct__field">
          <span>Username</span>
          <input
            required
            maxLength={24}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={handleValue}
            onChange={(e) => setHandle(e.target.value.replace(/^@/, "").replace(/\s/g, ""))}
            placeholder="username"
          />
          <small>{taken ? "That one's taken. Try another." : "Letters, numbers and underscores."}</small>
        </label>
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
