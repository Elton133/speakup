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
import { MoreMenu } from "../../_ui/chat/chat";
import "../../_ui/chat/chat.css";

type Room = { id: string; with: Author; lastMessageAt: string | null; lastMessagePreview: string; request?: boolean };

/**
 * Chat requests, like the app's (mobile/src/app/rooms/requests.tsx): chats
 * started by people you don't follow. Read them; follow back to reply (the
 * chat moves into your chats), or decline (and block).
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
  // Gone for good (they aren't told); "decline and block" blocks them too.
  const decline = useMutation({
    mutationFn: async ({ room, andBlock }: { room: Room; andBlock: boolean }) => {
      await api(`/rooms/${room.id}/decline`, { method: "POST", json: {} });
      if (andBlock) await api(`/users/${room.with.id}/block`, { method: "POST" });
      return andBlock;
    },
    onSuccess: (andBlock) => {
      toast(andBlock ? "Declined and blocked" : "Request declined");
      void client.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't decline it."),
  });
  const askDecline = (room: Room, andBlock: boolean) =>
    confirm(
      andBlock
        ? `Decline and block ${room.with.displayName}? The request goes away and they can't message you again. They aren't told.`
        : `Decline ${room.with.displayName}'s request? It goes away and they aren't told.`,
    ) && decline.mutate({ room, andBlock });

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
      <p className="ck-page__intro">From people you don&apos;t follow. Follow them back to reply, or decline. They aren&apos;t told.</p>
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
          <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" disabled={decline.isPending} onClick={() => askDecline(r, false)} aria-label={`Decline ${r.with.displayName}'s request`}>
            decline
          </button>
          <MoreMenu label={`More for ${r.with.displayName}`} items={[{ label: "Decline and block", danger: true, onClick: () => void askDecline(r, true) }]} />
        </div>
      ))}
    </div>
  );
}
