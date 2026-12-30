"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../../lib/forooms-api";
import type { Author } from "../../../lib/types";
import { Avatar, ago } from "../../_ui/post-bits";
import { useToast } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";
import { ChevronLeftIcon, UserAddIcon } from "../../_ui/icons";
import "../../_ui/chat/chat.css";

type Room = { id: string; with: Author; lastMessageAt: string | null; lastMessagePreview: string; request?: boolean };

/**
 * Chat requests, like the app's (mobile/src/app/rooms/requests.tsx): chats
 * started by people you don't follow. Read them; follow back to reply (the
 * chat moves into your chats).
 */
export default function RequestsPage() {
  const session = useSession();
  const router = useRouter();
  const client = useQueryClient();
  const toast = useToast();
  const rooms = useQuery({ queryKey: ["rooms"], enabled: session.status === "signedIn", queryFn: () => api<{ rooms: Room[] }>("/rooms"), refetchInterval: 30_000 });
  const requests = (rooms.data?.rooms ?? []).filter((r) => r.request);
  const follow = useMutation({
    mutationFn: (room: Room) => api(`/users/${room.with.id}/follow`, { method: "POST" }).then(() => room),
    onSuccess: (room) => {
      void client.invalidateQueries({ queryKey: ["rooms"] });
      router.push(`/rooms/${room.id}`);
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't follow back."),
  });

  if (session.status === "signedOut") {
    return (
      <div className="ck-page">
        <div className="ck-page__head"><h1>chat requests</h1></div>
        <AuthButton className="ck-pillbtn">sign in</AuthButton>
      </div>
    );
  }

  return (
    <div className="ck-page">
      <div className="ck-page__head">
        <Link href="/rooms" className="ck-iconbtn" aria-label="Back to chats">
          <ChevronLeftIcon size={26} />
        </Link>
        <h1>chat requests</h1>
      </div>
      <p className="ck-page__intro">From people you don&apos;t follow. Follow them back to reply.</p>
      {rooms.isPending ? <div className="fx-spinner" /> : null}
      {rooms.data && !requests.length ? (
        <div className="ck-center">
          <div className="ck-intro">
            <h3>no chat requests</h3>
            <p>...yet 🌵</p>
          </div>
        </div>
      ) : null}
      {requests.map((r) => (
        <div key={r.id} className="ck-rowlink">
          <Link href={`/rooms/${r.id}`} style={{ display: "contents" }} aria-label={`${r.with.displayName}: ${r.lastMessagePreview}`}>
            <Avatar author={r.with} size={48} />
            <span className="ck-rowlink__text">
              <span className="ck-rowlink__top">
                <strong>{r.with.displayName}</strong>
                {r.lastMessageAt ? <small>{ago(r.lastMessageAt)}</small> : null}
              </span>
              <span className="ck-rowlink__sub">{r.lastMessagePreview}</span>
            </span>
          </Link>
          <button type="button" className="ck-pillbtn ck-pillbtn--orange ck-pillbtn--sm" disabled={follow.isPending} onClick={() => follow.mutate(r)} aria-label={`Follow ${r.with.displayName} back`}>
            <UserAddIcon size={15} strokeWidth={2} /> follow back
          </button>
        </div>
      ))}
    </div>
  );
}
