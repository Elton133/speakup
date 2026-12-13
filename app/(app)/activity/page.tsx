"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import { keys, useNotifications } from "../../lib/queries";
import type { Notification } from "../../lib/types";
import { Avatar, ago } from "../_ui/post-bits";
import { PushPrompt } from "../_ui/push-toggle";
import { AuthButton } from "../_ui/auth-button";

function href(n: Notification) {
  if (n.postId) return `/post/${n.postId}`;
  if (n.forumId) return `/forums/${n.forumId}`;
  if (n.type === "follow" && n.actors[0]) return `/@${n.actors[0].handle}`;
  return "/activity";
}

/** Activity: likes (grouped), replies, follows, forum and system notices. */
export default function ActivityPage() {
  const session = useSession();
  const client = useQueryClient();
  const notes = useNotifications(session.status === "signedIn");
  const read = useMutation({
    mutationFn: (ids?: string[]) => api("/notifications/read", { method: "POST", json: ids ? { ids } : {} }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.notifications }),
  });
  if (session.status === "signedOut") return <div className="fx-page"><h1>Activity</h1><AuthButton className="fx-btn fx-btn--primary">Sign in to see your activity</AuthButton></div>;
  const list = notes.data?.notifications ?? [];
  return (
    <div className="fx-page fx-page--narrow">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Activity</h1>
        {notes.data?.unread ? <button className="fx-btn fx-btn--ghost" onClick={() => read.mutate(undefined)}>Mark all read</button> : null}
      </div>
      <PushPrompt />
      {notes.isPending ? <div className="fx-spinner" /> : null}
      {!notes.isPending && !list.length ? <p className="fx-muted">Nothing yet. When someone replies to you or follows you, it shows up here.</p> : null}
      {list.map((n) => (
        <Link key={n.id} href={href(n)} className={`fx-list-row ${n.read ? "" : "fx-unread"}`} onClick={() => !n.read && read.mutate([n.id])}>
          <Avatar author={n.actors[0] ?? null} size={44} />
          <span style={{ flex: 1 }}>{n.text}</span>
          <span className="fx-muted">{ago(n.createdAt)}</span>
        </Link>
      ))}
    </div>
  );
}
