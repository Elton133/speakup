"use client";

import { useEffect, useState } from "react";
import { ApiError, api, refreshUser, signOut, useSession, type Me } from "../../../lib/forooms-api";
import { changePassword, sendPasswordCode, signOutEverywhere, signOutOtherDevices } from "../../../lib/account";
import { useToast } from "../../_ui/motion";
import { ButtonRow, Group, SectionTitle, SignInFirst, SubPage } from "../settings-ui";

/** The sign-up rules for a username (server: auth/schemas.ts), as the app checks them. */
function handleProblem(h: string) {
  if (h.length < 3) return "At least 3 characters.";
  if (h.length > 24) return "At most 24 characters.";
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/.test(h)) return "Letters, numbers and underscores only, not at the start or end.";
  if (h.includes("__")) return "No double underscores.";
  return null;
}

const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long" });

/**
 * Account and security, like the app's (edit-profile.tsx username field and
 * the password / devices rows in settings): change your username, set or
 * change your password, and sign out other devices or everywhere.
 */
export default function AccountSecurityPage() {
  const session = useSession();
  if (session.status === "loading") return <div className="fx-spinner" />;
  return (
    <SubPage title="account and security" intro="Your username, your password and where you're signed in.">
      {session.status !== "signedIn" || !session.user ? (
        <SignInFirst what="your account settings" />
      ) : (
        <>
          <HandleSection key={session.user.handle} me={session.user} />
          <PasswordSection me={session.user} />
          <DevicesSection />
        </>
      )}
    </SubPage>
  );
}

/* ------------------------------------------------------------ username ---- */

type HandleState = "same" | "invalid" | "checking" | "available" | "taken";

function HandleSection({ me }: { me: Me }) {
  const toast = useToast();
  const [handle, setHandle] = useState(me.handle);
  const [lockedUntil, setLockedUntil] = useState<string | null>((me as Me & { handleChangeAvailableAt?: string | null }).handleChangeAvailableAt ?? null);
  const [lookup, setLookup] = useState<{ handle: string; available: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = handle.trim().replace(/^@/, "");
  const same = trimmed === me.handle;
  const problem = same ? null : handleProblem(trimmed);
  const state: HandleState = same
    ? "same"
    : problem
      ? "invalid"
      : trimmed.toLowerCase() === me.handle.toLowerCase()
        ? "available"
        : lookup?.handle === trimmed.toLowerCase()
          ? lookup.available
            ? "available"
            : "taken"
          : "checking";

  // Is a new username free? Asked a moment after typing stops.
  useEffect(() => {
    if (state !== "checking") return;
    const h = trimmed.toLowerCase();
    let live = true;
    const timer = setTimeout(() => {
      api<{ available?: boolean }>(`/auth/handles?handle=${encodeURIComponent(h)}`)
        .then((r) => live && setLookup({ handle: h, available: Boolean(r.available) }))
        .catch(() => undefined);
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [state, trimmed]);

  async function save() {
    if (state !== "available" || saving) return;
    if (trimmed.toLowerCase() !== me.handle.toLowerCase() && !confirm(`Change your username to @${trimmed}? Old links to @${me.handle} stop working, and you can't change it again for 14 days.`)) return;
    setSaving(true);
    setError(null);
    try {
      await api("/users/me", { method: "PATCH", json: { handle: trimmed } });
      await refreshUser();
      toast(`You're @${trimmed} now`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "handle_cooldown") {
        const at = (e.details as { availableAt?: string } | undefined)?.availableAt;
        if (at) setLockedUntil(at);
        setError(e.message);
      } else if (e instanceof ApiError && e.status === 409) {
        setLookup({ handle: trimmed.toLowerCase(), available: false });
        setError("That username is taken. Try another.");
      } else setError(errText(e, "Couldn't change your username."));
    } finally {
      setSaving(false);
    }
  }

  const locked = Boolean(lockedUntil && new Date(lockedUntil) > new Date());
  const note = locked
    ? `You can change your username again on ${day(lockedUntil!)}.`
    : state === "same"
      ? `You can change this once every 14 days. Old links to @${me.handle} stop working.`
      : state === "invalid"
        ? problem
        : state === "checking"
          ? "Checking…"
          : state === "taken"
            ? `@${trimmed} is taken.`
            : `@${trimmed} is available.`;

  return (
    <>
      <SectionTitle>username</SectionTitle>
      <div className="st-group">
        <form
          className="st-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="st-prefix">
            <span>@</span>
            <input
              value={handle}
              onChange={(e) => (setHandle(e.target.value), setError(null))}
              maxLength={24}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              disabled={locked}
              aria-label="Username"
            />
          </div>
          <p className={state === "available" && !same ? "st-form__ok" : state === "taken" || state === "invalid" ? "st-form__error" : "st-form__hint"}>{note}</p>
          {error ? <p className="st-form__error">{error}</p> : null}
          {!same && !locked ? (
            <div className="st-form__actions">
              <button className="st-pill st-pill--sm" disabled={state !== "available" || saving}>
                {saving ? "saving…" : "save username"}
              </button>
              <button type="button" className="st-pill st-pill--dark st-pill--sm" onClick={() => (setHandle(me.handle), setError(null))}>
                undo
              </button>
            </div>
          ) : null}
        </form>
      </div>
    </>
  );
}

/* ------------------------------------------------------------ password ---- */

function PasswordSection({ me }: { me: Me }) {
  const toast = useToast();
  // Accounts made with Google, Apple or a code have no password yet: they prove their inbox first.
  const [hasPassword, setHasPassword] = useState(me.hasPassword !== false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    setBusy(true);
    setError(null);
    try {
      const r = await sendPasswordCode();
      setSentTo(r.to);
    } catch (e) {
      // It already has one after all (set on another device): ask for it instead.
      if (e instanceof ApiError && /already have a password/i.test(e.message)) setHasPassword(true);
      setError(errText(e, "Couldn't send the code."));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (busy) return;
    if (next.length < 12) return setError("Use at least 12 characters.");
    if (next !== again) return setError("The two new passwords don't match.");
    if (hasPassword && !current) return setError("Enter your current password.");
    if (!hasPassword && !code.trim()) return setError("Enter the code we emailed you.");
    setBusy(true);
    setError(null);
    try {
      await changePassword(hasPassword ? { current, next } : { next, code: code.trim() });
      setCurrent("");
      setNext("");
      setAgain("");
      setCode("");
      setSentTo(null);
      setHasPassword(true);
      void refreshUser().catch(() => undefined);
      toast("Password saved. Your other devices were signed out.");
    } catch (e) {
      if (e instanceof ApiError && e.code === "code_required") setHasPassword(false);
      setError(errText(e, "Couldn't save your password."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SectionTitle>password</SectionTitle>
      <div className="st-group">
        <form
          className="st-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {hasPassword ? (
            <label>
              current password
              <input className="st-input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </label>
          ) : (
            <>
              <p className="st-form__hint">
                You sign in with Google, Apple or a code, so there&apos;s no password yet. To add one, we&apos;ll email you a code first.
              </p>
              {sentTo ? (
                <label>
                  code sent to {sentTo}
                  <input className="st-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
                </label>
              ) : null}
              <div className="st-form__actions">
                <button type="button" className="st-pill st-pill--dark st-pill--sm" disabled={busy} onClick={() => void sendCode()}>
                  {sentTo ? "send a new code" : "email me a code"}
                </button>
              </div>
            </>
          )}
          <label>
            new password
            <input className="st-input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </label>
          <label>
            new password again
            <input className="st-input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          </label>
          <p className="st-form__hint">At least 12 characters. Saving signs you out on your other devices; this one stays in.</p>
          {error ? <p className="st-form__error">{error}</p> : null}
          <div className="st-form__actions">
            <button className="st-pill st-pill--sm" disabled={busy || !next || (!hasPassword && !sentTo)}>
              {busy ? "saving…" : hasPassword ? "change password" : "set password"}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

/* ------------------------------------------------------------- devices ---- */

function DevicesSection() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function others() {
    if (!confirm("Sign out on every other phone and browser? You stay signed in here.")) return;
    setBusy(true);
    try {
      const { revoked } = await signOutOtherDevices();
      toast(revoked ? `Signed out on ${revoked} other ${revoked === 1 ? "device" : "devices"}` : "You weren't signed in anywhere else");
    } catch (e) {
      toast(errText(e, "Couldn't sign them out."));
    } finally {
      setBusy(false);
    }
  }

  async function everywhere() {
    if (!confirm("Sign out everywhere, this browser included? You'll need to sign in again.")) return;
    setBusy(true);
    try {
      await signOutEverywhere();
      await signOut();
    } catch (e) {
      toast(errText(e, "Couldn't sign you out."));
      setBusy(false);
    }
  }

  return (
    <>
      <SectionTitle>where you&apos;re signed in</SectionTitle>
      <Group>
        <ButtonRow label="Sign out other devices" detail="Every other phone and browser. You stay signed in here." disabled={busy} onClick={() => void others()} />
        <ButtonRow label="Sign out everywhere" detail="Every device, this browser too." danger disabled={busy} onClick={() => void everywhere()} />
      </Group>
    </>
  );
}
