"use client";

import Link from "next/link";
import { useSession } from "../../../lib/forooms-api";
import { useBlocked, useUnblock } from "../../../lib/account";
import { Avatar } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { Group, LoadState, SignInFirst, SubPage } from "../settings-ui";

/**
 * People you blocked, with unblock (blocked-members.tsx in the app).
 *   GET /users/me/blocked · DELETE /users/:id/block
 */
export default function BlockedPage() {
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const blocked = useBlocked(signedIn);
  const unblock = useUnblock();
  const toast = useToast();

  if (session.status === "loading") return <div className="fx-spinner" />;
  return (
    <SubPage title="blocked people" intro="They can't find your profile, follow you, or message you. Unblocking doesn't follow them again.">
      {!signedIn ? (
        <SignInFirst what="who you blocked" />
      ) : (
        <>
          <LoadState loading={blocked.isPending} error={blocked.isError} onRetry={() => blocked.refetch()} />
          {blocked.data && !blocked.data.length ? (
            <div className="st-empty">
              <strong>nobody blocked</strong>
              <p>Block someone from the menu on their post or profile, and they&apos;ll be listed here.</p>
            </div>
          ) : null}
          {blocked.data?.length ? (
            <Group>
              {blocked.data.map((p) => (
                <div key={p.id} className="st-person">
                  <Avatar author={p} size={42} />
                  <span className="st-person__text">
                    <strong>{p.displayName}</strong>
                    <span>@{p.handle}</span>
                  </span>
                  <button
                    className="st-pill st-pill--sm"
                    disabled={unblock.isPending && unblock.variables === p.id}
                    onClick={() => {
                      if (!confirm(`Unblock ${p.displayName}?`)) return;
                      unblock.mutate(p.id, {
                        onSuccess: () => toast(`${p.displayName} is unblocked`),
                        onError: () => toast("Couldn't unblock. Try again."),
                      });
                    }}
                  >
                    unblock
                  </button>
                </div>
              ))}
            </Group>
          ) : null}
          <p className="st-intro" style={{ marginTop: 14 }}>
            Blocking is private: they aren&apos;t told. Read more in the <Link href="/community-guidelines" style={{ color: "#fff", fontWeight: 700 }}>community guidelines</Link>.
          </p>
        </>
      )}
    </SubPage>
  );
}
