"use client";

import { useEffect, useState } from "react";
import { disablePush, enablePush, pushState, type PushState } from "../../lib/web-push";
import { Brand } from "../../components/brand";

const FAILED = "Couldn't turn notifications on in this browser. Private windows can't get them; try a normal window.";

/** Explains each state in a sentence; the button only appears when it can work. */
function explain(state: PushState) {
  switch (state) {
    case "on":
      return "On for this browser. You'll hear about replies, messages and new followers.";
    case "off":
      return "Get a notification when someone replies, messages you or follows you.";
    case "denied":
      return "Notifications are blocked for this site in your browser. Allow them in the browser's site settings, then come back.";
    case "needs-install":
      return null;
    case "unsupported":
      return "This browser can't show notifications. Try Chrome, Edge, Firefox or Safari.";
    case "unavailable":
      return "Notifications on the web aren't switched on yet.";
  }
}

export function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    let live = true;
    pushState().then((s) => live && setState(s)).catch(() => live && setState("unsupported"));
    return () => {
      live = false;
    };
  }, []);
  return [state, setState] as const;
}

/** The Settings row: turn notifications on or off for this browser. */
export function PushToggle() {
  const [state, setState] = usePushState();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!state) return null;

  async function flip() {
    setBusy(true);
    setFailed(false);
    try {
      setState(state === "on" ? await disablePush() : await enablePush());
    } catch {
      setFailed(true);
      setState(await pushState().catch(() => "unsupported" as const));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fx-toggle">
      <span>
        <strong>Notifications on this browser</strong>
        <br />
        <span className="fx-muted" style={{ fontSize: 14 }}>
          {failed ? FAILED : state === "needs-install" ? <InstallHint /> : explain(state)}
        </span>
      </span>
      {state === "on" || state === "off" ? (
        <button className={`fx-btn ${state === "off" ? "fx-btn--primary" : ""}`} onClick={flip} disabled={busy}>
          {busy ? "…" : state === "on" ? "Turn off" : "Turn on"}
        </button>
      ) : null}
    </div>
  );
}

function InstallHint() {
  return (
    <>
      On iPhone and iPad, add <Brand /> to your Home Screen first: tap Share, then Add to Home Screen. Open it from there and turn notifications on.
    </>
  );
}

const DISMISSED = "forooms_push_prompt_dismissed";

/**
 * A one-time nudge on the Activity page for people who haven't turned
 * notifications on. Hidden once they do, or once they say not now.
 */
export function PushPrompt() {
  const [state, setState] = usePushState();
  const [hidden, setHidden] = useState(() => typeof window !== "undefined" && localStorage.getItem(DISMISSED) === "1");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (hidden || (state !== "off" && state !== "needs-install")) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED, "1");
    setHidden(true);
  };

  return (
    <div className="fx-pushprompt" role="region" aria-label="Turn on notifications">
      <div>
        <strong>Don&apos;t miss a reply</strong>
        <p>{failed ? FAILED : state === "needs-install" ? <InstallHint /> : "Turn on notifications and we'll tell you when someone replies, messages you or follows you."}</p>
      </div>
      <div className="fx-pushprompt__actions">
        {state === "off" ? (
          <button
            className="fx-btn fx-btn--primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setFailed(false);
              try {
                setState(await enablePush());
              } catch {
                setFailed(true);
              }
              setBusy(false);
            }}
          >
            {busy ? "…" : "Turn on"}
          </button>
        ) : null}
        <button className="fx-btn" onClick={dismiss}>
          Not now
        </button>
      </div>
    </div>
  );
}
