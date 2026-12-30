"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import type { Author } from "../../lib/types";
import { Avatar, ago } from "../_ui/post-bits";
import { softSpring, useToast } from "../_ui/motion";
import { AuthButton } from "../_ui/auth-button";
import { ChevronRightIcon, CloseIcon, LinkIcon, SearchIcon } from "../_ui/icons";
import { NewChatIcon, RequestsIcon } from "../_ui/chat/chat-icons";
import "../_ui/chat/chat.css";

type Room = { id: string; with: Author; lastMessageAt: string | null; lastMessagePreview: string; lastFromMe: boolean; unread: boolean; request?: boolean };
type Circle = { id: string; name: string; description: string; color: string; lastMessageAt: string | null; unread: boolean };
type Row = { key: string; href: string; name: string; avatar: Pick<Author, "displayName" | "avatarUrl" | "avatarColor">; preview: string; at: string | null; unread: boolean };

/**
 * Chats, like the app's (mobile/src/app/rooms.tsx): your one-on-one chats
 * and circles in one list, newest first. Chats from people you don't follow
 * wait in requests until you follow them back. "New chat" finds anyone.
 */
function Chats() {
  const session = useSession();
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const signedIn = session.status === "signedIn";
  const rooms = useQuery({ queryKey: ["rooms"], enabled: signedIn, queryFn: () => api<{ rooms: Room[] }>("/rooms"), refetchInterval: 30_000 });
  const circles = useQuery({ queryKey: ["circles"], enabled: signedIn, queryFn: () => api<{ circles: Circle[]; invites: Circle[] }>("/circles") });
  const [filter, setFilter] = useState<"all" | "dms">("all");
  const [needle, setNeedle] = useState("");
  const [composing, setComposing] = useState(false);

  const open = useMutation({
    mutationFn: (userId: string) => api<{ room: Room }>("/rooms", { method: "POST", json: { userId } }),
    onSuccess: ({ room }) => router.push(`/rooms/${room.id}`),
    onError: (err) => toast(err instanceof Error ? err.message : "Couldn't start that chat."),
  });

  // /rooms?with=<userId> opens (or starts) the chat with that person, for "Message" buttons elsewhere.
  const withId = params.get("with");
  const opened = useRef(false);
  useEffect(() => {
    if (!signedIn || !withId || opened.current) return;
    opened.current = true;
    open.mutate(withId);
  }, [signedIn, withId, open]);

  const requests = (rooms.data?.rooms ?? []).filter((r) => r.request);
  const rows = useMemo<Row[]>(() => {
    const people: Row[] = (rooms.data?.rooms ?? [])
      .filter((r) => !r.request)
      .map((r) => ({
        key: `dm:${r.id}`,
        href: `/rooms/${r.id}`,
        name: r.with.displayName,
        avatar: r.with,
        preview: `${r.lastFromMe ? "You: " : ""}${r.lastMessagePreview}`,
        at: r.lastMessageAt,
        unread: r.unread,
      }));
    const groups: Row[] =
      filter === "all"
        ? (circles.data?.circles ?? [])
            .filter((c) => c.lastMessageAt)
            .map((c) => ({
              key: `circle:${c.id}`,
              href: `/circles/${c.id}`,
              name: c.name,
              avatar: { displayName: c.name, avatarUrl: null, avatarColor: c.color },
              preview: c.description || "Circle",
              at: c.lastMessageAt,
              unread: c.unread,
            }))
        : [];
    const q = needle.trim().toLowerCase();
    return [...people, ...groups].filter((r) => !q || r.name.toLowerCase().includes(q)).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  }, [rooms.data, circles.data, filter, needle]);

  if (session.status === "signedOut") {
    return (
      <div className="ck-page">
        <div className="ck-page__head"><h1>chats</h1></div>
        <p className="ck-page__intro">Your one-on-one chats and circles.</p>
        <AuthButton className="ck-pillbtn">sign in</AuthButton>
      </div>
    );
  }

  return (
    <div className="ck-page">
      <div className="ck-page__head">
        <h1>chats</h1>
        <Link href="/rooms/requests" className="ck-iconbtn ck-badge-wrap" aria-label={requests.length ? `Chat requests, ${requests.length}` : "Chat requests"}>
          <RequestsIcon size={24} />
          {requests.length ? <span className="ck-badge">{requests.length}</span> : null}
        </Link>
        <button type="button" className="ck-pillbtn ck-pillbtn--orange" onClick={() => setComposing(!composing)} aria-expanded={composing}>
          {composing ? <CloseIcon size={18} /> : <NewChatIcon size={18} />} {composing ? "close" : "new chat"}
        </button>
      </div>

      {composing ? <NewChat onPick={(id) => open.mutate(id)} busy={open.isPending} meHandle={session.user?.handle} /> : null}

      {requests.length ? (
        <Link href="/rooms/requests" className="ck-requests-entry">
          <RequestsIcon size={22} />
          <strong>chat requests</strong>
          <span className="ck-count">{requests.length}</span>
          <ChevronRightIcon size={18} />
        </Link>
      ) : null}

      <div className="ck-filters">
        <button type="button" className={`ck-chip ${filter === "all" ? "is-on" : ""}`} onClick={() => setFilter("all")}>all</button>
        <button type="button" className={`ck-chip ${filter === "dms" ? "is-on" : ""}`} onClick={() => setFilter("dms")}>dms</button>
        <label className="ck-search">
          <SearchIcon size={18} />
          <input value={needle} onChange={(e) => setNeedle(e.target.value)} placeholder="search chats" aria-label="Search chats" />
        </label>
      </div>

      {rooms.isPending ? <div className="fx-spinner" /> : null}
      {rooms.isError ? <p className="fx-muted">Couldn&apos;t load your chats. <button className="fx-btn fx-btn--ghost fx-btn--sm" onClick={() => void rooms.refetch()}>Try again</button></p> : null}
      {rooms.data && !rows.length ? (
        <div className="ck-center">
          <div className="ck-intro">
            <h3>{needle ? "no chats match that" : "no chats yet"}</h3>
            <p>{needle ? "Try another name." : "Say hi to someone: start a new chat with anyone on Forooms."}</p>
          </div>
        </div>
      ) : null}
      {rows.map((r, i) => (
        <motion.div key={r.key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: Math.min(i, 8) * 0.03 }}>
          <Link href={r.href} className={`ck-rowlink ${r.unread ? "is-unread" : ""}`} aria-label={`${r.name}${r.unread ? ", unread" : ""}: ${r.preview}`}>
            <span className="ck-dotslot">{r.unread ? <span className="ck-dot" /> : null}</span>
            <Avatar author={r.avatar} size={48} />
            <span className="ck-rowlink__text">
              <span className="ck-rowlink__top">
                <strong>{r.name}</strong>
                {r.at ? <small>{ago(r.at)}</small> : null}
              </span>
              <span className="ck-rowlink__sub">{r.preview}</span>
            </span>
          </Link>
        </motion.div>
      ))}
    </div>
  );
}

/**
 * New chat: find anyone by name or @handle. If they don't follow you, the
 * chat lands in their requests and they can answer once they follow back.
 */
function NewChat({ onPick, busy, meHandle }: { onPick: (userId: string) => void; busy: boolean; meHandle?: string }) {
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(draft.trim().replace(/^@/, "")), 300);
    return () => clearTimeout(t);
  }, [draft]);
  const found = useQuery({
    queryKey: ["search", "people", q],
    enabled: q.length > 0,
    queryFn: () => api<{ people: Author[] }>(`/search?type=people&q=${encodeURIComponent(q)}`),
    select: (d) => d.people,
  });
  const invite = () => {
    const url = `${location.origin}/@${meHandle ?? ""}`;
    navigator.clipboard?.writeText(`Come talk with me on forooms: ${url}`).then(
      () => toast("Invite link copied"),
      () => toast(url),
    );
  };
  return (
    <motion.div className="ck-newchat" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={softSpring}>
      <h2>new chat</h2>
      <label className="ck-search">
        <SearchIcon size={18} />
        <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="to: search people" aria-label="Search people" autoCapitalize="none" autoCorrect="off" />
      </label>
      <p>Anyone on Forooms. If they don&apos;t follow you, it waits in their requests.</p>
      <button type="button" className="ck-person-row" onClick={invite}>
        <span className="ck-iconbtn" style={{ background: "#1d1d1d" }}><LinkIcon size={20} /></span>
        <span><strong>invite a friend via link</strong></span>
      </button>
      {found.isFetching && !found.data ? <div className="fx-spinner" /> : null}
      {q && found.data && !found.data.length ? <p>No people found.</p> : null}
      {found.data?.map((p) => (
        <button key={p.id} type="button" className="ck-person-row" disabled={busy} onClick={() => onPick(p.id)}>
          <Avatar author={p} size={40} />
          <span>
            <strong>{p.displayName}</strong>
            <small>@{p.handle}</small>
          </span>
        </button>
      ))}
    </motion.div>
  );
}

export default function RoomsPage() {
  return (
    <Suspense fallback={<div className="fx-spinner" />}>
      <Chats />
    </Suspense>
  );
}
