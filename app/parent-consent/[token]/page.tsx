"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, api } from "../../lib/forooms-api";
import "../../account.css";
import { Brand } from "../../components/brand";

/**
 * Where the parental consent email lands. No account needed: the link itself
 * is the one-time credential. See server/src/modules/kids/consent.ts — this
 * is a placeholder flow until a verifiable consent provider is connected.
 */
export default function ParentConsentPage() {
  const { token } = useParams<{ token: string }>();
  const [child, setChild] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "approved" | "declined" | "invalid">("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ childName: string }>(`/kids/consent/${encodeURIComponent(token)}`)
      .then((r) => {
        setChild(r.childName);
        setState("ready");
      })
      .catch(() => setState("invalid"));
  }, [token]);

  async function decide(approve: boolean) {
    setBusy(true);
    try {
      await api(`/kids/consent/${encodeURIComponent(token)}`, { method: "POST", json: { approve } });
      setState(approve ? "approved" : "declined");
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setState("invalid");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="acct">
      <div className="acct__card">
        {state === "loading" ? <p>Checking the link…</p> : null}
        {state === "invalid" ? (
          <>
            <h1>This link has already been used.</h1>
            <p>Each link works once. If you still need to decide, ask your child to send a new request from the app.</p>
          </>
        ) : null}
        {state === "ready" ? (
          <>
            <h1>{child} would like to use <Brand /> Kids.</h1>
            <p>
              <Brand /> Kids is a space with short stories, quizzes and picture guides about noticing what screens and
              adverts teach. Kids accounts cannot post publicly, message anyone, follow strangers or comment. Nothing
              your child does is shown to other people.
            </p>
            <div className="acct__row">
              <button className="acct__button" disabled={busy} onClick={() => decide(true)}>Allow</button>
              <button className="acct__button acct__button--quiet" disabled={busy} onClick={() => decide(false)}>Decline</button>
            </div>
            <p className="acct__note">You can contact us at any time to close the account and remove its data.</p>
          </>
        ) : null}
        {state === "approved" ? (
          <>
            <h1>Thank you.</h1>
            <p>{child}&apos;s account is ready. They&apos;ll see today&apos;s adventure next time they open the app.</p>
          </>
        ) : null}
        {state === "declined" ? (
          <>
            <h1>Understood.</h1>
            <p>The account stays closed. Nothing was shared.</p>
          </>
        ) : null}
      </div>
    </main>
  );
}
