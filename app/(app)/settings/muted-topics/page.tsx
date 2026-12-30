"use client";

import { useState } from "react";
import { useSession } from "../../../lib/forooms-api";
import { useMuteTopic, useMutedTopics } from "../../../lib/account";
import { TOPICS } from "../../../lib/topics";
import { useToast } from "../../_ui/motion";
import { CloseIcon } from "../../_ui/icons";
import { LoadState, SectionTitle, SignInFirst, SubPage } from "../settings-ui";

/**
 * Topics kept out of your feed and search (muted-topics.tsx in the app).
 *   GET/POST /users/me/muted-topics { topic } · DELETE /users/me/muted-topics/:topic
 */
export default function MutedTopicsPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const topics = useMutedTopics(signedIn);
  const mute = useMuteTopic();
  const toast = useToast();
  const [draft, setDraft] = useState("");

  const muted = topics.data ?? [];
  const isMuted = (t: string) => muted.some((m) => m.toLowerCase() === t.toLowerCase());
  function set(topic: string, on: boolean) {
    mute.mutate({ topic, on }, { onError: () => toast("Couldn't save that. Try again.") });
  }

  if (session.status === "loading") return <div className="fx-spinner" />;
  return (
    <SubPage title="muted topics" intro="Muted conversations stay out of Home and search until you restore them.">
      {!signedIn ? (
        <SignInFirst what="your muted topics" />
      ) : (
        <>
          <form
            className="st-add"
            onSubmit={(e) => {
              e.preventDefault();
              const t = draft.trim().replace(/^#/, "");
              if (!t) return;
              if (!isMuted(t)) set(t, true);
              setDraft("");
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} placeholder="Mute a topic" aria-label="Topic to mute" />
            <button className="st-pill" disabled={!draft.trim()}>mute</button>
          </form>

          <SectionTitle>muted</SectionTitle>
          <LoadState loading={topics.isPending} error={topics.isError} onRetry={() => topics.refetch()} />
          {topics.data && !muted.length ? <p className="st-intro">No muted topics.</p> : null}
          {muted.length ? (
            <div className="st-chips">
              {muted.map((t) => (
                <button key={t} className="st-chip is-on" onClick={() => set(t, false)} aria-label={`Unmute ${t}`}>
                  {t} <CloseIcon size={14} strokeWidth={2.4} />
                </button>
              ))}
            </div>
          ) : null}

          <SectionTitle>topics on forooms</SectionTitle>
          <div className="st-chips">
            {TOPICS.filter((t) => !isMuted(t)).map((t) => (
              <button key={t} className="st-chip" onClick={() => set(t, true)} aria-label={`Mute ${t}`}>
                {t}
              </button>
            ))}
          </div>
        </>
      )}
    </SubPage>
  );
}
