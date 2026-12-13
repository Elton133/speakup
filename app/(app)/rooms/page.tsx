"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import type { Author } from "../../lib/types";
import { Avatar, ago } from "../_ui/post-bits";
import { softSpring, useToast } from "../_ui/motion";
import { AuthButton } from "../_ui/auth-button";

type Room = { id: string; with: Author; lastMessageAt: string | null; lastMessagePreview: string; lastFromMe: boolean; unread: boolean };

/** Rooms: your one-on-one conversations. */
export default function RoomsPage() {
  const session = useSession();
  const router = useRouter();
  const toast = useToast();
  const signedIn = session.status === "signedIn";
  const rooms = useQuery({ queryKey: ["rooms"], enabled: signedIn, queryFn: () => api<{ rooms: Room[] }>("/rooms"), refetchInterval: 30_000 });
  const [picking, setPicking] = useState(false);
  const eligible = useQuery({ queryKey: ["rooms", "eligible"], enabled: picking, queryFn: () => api<{ people: Author[] }>("/rooms/eligible"), select: (d) => d.people });
  const open = useMutation({
    mutationFn: (userId: string) => api<{ room: Room }>("/rooms", { method: "POST", json: { userId } }),
    onSuccess: ({ room }) => router.push(`/rooms/${room.id}`),
    onError: (err) => toast(err instanceof Error ? err.message : "Couldn't start that conversation."),
  });

  if (session.status === "signedOut") {
    return <div className="fx-page fx-page--narrow"><h1>Rooms</h1><p className="fx-muted">Your one-on-one conversations.</p><AuthButton className="fx-btn fx-btn--primary">Sign in</AuthButton></div>;
  }
  return (
    <div className="fx-page fx-page--narrow">
      <div className="fx-page__head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Rooms</h1>
        <button className="fx-btn fx-btn--primary" onClick={() => setPicking(!picking)}>{picking ? "Cancel" : "New message"}</button>
      </div>
      {picking ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={softSpring}>
          <p className="fx-muted">You can message people who follow you.</p>
          {eligible.isPending ? <div className="fx-spinner" /> : null}
          {eligible.data && !eligible.data.length ? <p className="fx-muted">Nobody yet. When people follow you, you can message them here.</p> : null}
          {eligible.data?.map((p) => (
            <button key={p.id} className="fx-list-row fx-pick" onClick={() => open.mutate(p.id)}>
              <Avatar author={p} size={44} />
              <span style={{ textAlign: "left" }}><strong>{p.displayName}</strong><span className="fx-muted">@{p.handle}</span></span>
            </button>
          ))}
        </motion.div>
      ) : (
        <>
          {rooms.isPending ? <div className="fx-spinner" /> : null}
          {rooms.data && !rooms.data.rooms.length ? <p className="fx-muted">No conversations yet. Start one with someone who follows you.</p> : null}
          {rooms.data?.rooms.map((r, i) => (
            <motion.div key={r.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: Math.min(i, 8) * 0.03 }}>
              <Link href={`/rooms/${r.id}`} className={`fx-list-row ${r.unread ? "fx-unread" : ""}`}>
                <Avatar author={r.with} size={50} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{r.with.displayName}</strong>
                  <span className="fx-muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {r.lastFromMe ? "You: " : ""}{r.lastMessagePreview}
                  </span>
                </span>
                {r.lastMessageAt ? <span className="fx-muted" style={{ fontSize: 13 }}>{ago(r.lastMessageAt)}</span> : null}
                {r.unread ? <span className="fx-dot-new" aria-label="Unread" /> : null}
              </Link>
            </motion.div>
          ))}
        </>
      )}
    </div>
  );
}
