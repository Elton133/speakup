"use client";

import "./chat.css";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TAPBACKS, type Author, type MessageMedia, type MessageReaction } from "../../../lib/types";
import { useVoiceRecorder, uploadVoice } from "../../../lib/media";
import { useSaveSticker } from "../../../lib/stickers";
import { Avatar } from "../post-bits";
import { useToast } from "../motion";
import { ChevronLeftIcon, CloseIcon, CopyIcon, ImageIcon, MicIcon, MoreIcon, ReplyIcon, SmileGlyph, StickerGlyph, TrashIcon } from "../icons";
import { ClockIcon, SendUpIcon } from "./chat-icons";
import { Lightbox, PhotoBubble, RecordingBar, VideoBubble, VoiceBubble, uploadChatFile } from "./chat-media";
import { StickerDrawer, StickerMedia } from "./stickers";

/**
 * The website's chat, shared by DMs (Rooms), circles and foroom rooms. The
 * same chat as the app (mobile/src/components/chat.tsx): newest at the
 * bottom, your bubbles orange on the right, bursts from one person grouped,
 * days labelled, tapbacks, replies (foroom rooms), photos, videos, voice
 * notes, stickers and GIFs.
 */

/** Messages from one person closer together than this read as one burst. */
const GROUP_GAP_MS = 4 * 60_000;

export type ChatLine = {
  id: string;
  body: string;
  media?: MessageMedia | null;
  reactions?: MessageReaction[];
  createdAt: string;
  mine: boolean;
  author?: Author | null;
  held?: boolean;
  /** The message this one answers (foroom rooms). */
  replyTo?: { authorName: string; body: string } | null;
  /** Shows Delete in the message's menu (your own, or a moderator's power). */
  canDelete?: boolean;
};

export type ChatSend = { body: string; media?: MessageMedia | null };

/* -------------------------------------------------------------- time ---- */

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Today", "Yesterday", "Monday", or "Mon, 23 Dec" (with the year if it isn't this one). */
export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  if ((now.getTime() - d.getTime()) / 86_400_000 < 6) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

export const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

const senderOf = (line: ChatLine) => (line.mine ? "me" : (line.author?.id ?? "them"));

/** A line of text for a message that may be only media (reply previews, list previews). */
export function previewOf(line: Pick<ChatLine, "body" | "media">) {
  if (line.body) return line.body;
  switch (line.media?.kind) {
    case "photo":
      return "📷 Photo";
    case "video":
      return "🎬 Video";
    case "sticker":
      return "Sticker";
    case "gif":
      return "GIF";
    case "voice":
      return "🎤 Voice message";
    default:
      return "Attachment";
  }
}

/* ------------------------------------------------------------ header ---- */

/**
 * The bar above a chat: back, a picture, the name with a quiet second line,
 * and actions on the right.
 */
export function ChatHead({
  back,
  avatar,
  title,
  subtitle,
  href,
  right,
}: {
  back?: string;
  avatar?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  href?: string;
  right?: ReactNode;
}) {
  const who = (
    <>
      {avatar}
      <span className="ck-head__text">
        <strong>{title}</strong>
        {subtitle ? <span>{subtitle}</span> : null}
      </span>
    </>
  );
  return (
    <header className="ck-head">
      {back ? (
        <Link href={back} className="ck-iconbtn" aria-label="Back">
          <ChevronLeftIcon size={26} />
        </Link>
      ) : null}
      {href ? (
        <Link href={href} className="ck-head__who">
          {who}
        </Link>
      ) : (
        <div className="ck-head__who">{who}</div>
      )}
      {right ? <div className="ck-head__right">{right}</div> : null}
    </header>
  );
}

/** A "•••" button with a small menu (block, delete chat, leave). */
export function MoreMenu({ label = "More", items }: { label?: string; items: { label: string; onClick: () => void; danger?: boolean; href?: string }[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div className="ck-more-wrap">
      <button type="button" className="ck-iconbtn" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreIcon size={24} />
      </button>
      {open ? (
        <>
          <div className="ck-backdrop" onClick={() => setOpen(false)} />
          <div className="ck-dropdown" role="menu">
            {items.map((i) =>
              i.href ? (
                <Link key={i.label} role="menuitem" href={i.href} className="ck-dropdown__item" onClick={() => setOpen(false)}>
                  {i.label}
                </Link>
              ) : (
                <button
                  key={i.label}
                  type="button"
                  role="menuitem"
                  className={`ck-dropdown__item ${i.danger ? "is-danger" : ""}`}
                  onClick={() => {
                    setOpen(false);
                    i.onClick();
                  }}
                >
                  {i.label}
                </button>
              ),
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------- tapbacks ---- */

/** The emoji pills under a bubble. Clicking one adds yours (or takes it off). */
function ReactionPills({ reactions, onToggle }: { reactions: MessageReaction[]; onToggle?: (emoji: string | null) => void }) {
  return (
    <span className="ck-pills">
      {reactions.map((r) => (
        <button
          key={r.emoji}
          type="button"
          className={`ck-pill ${r.mine ? "is-mine" : ""}`}
          disabled={!onToggle}
          aria-label={`${r.emoji} ${r.count}${r.mine ? ", yours" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggle?.(r.mine ? null : r.emoji);
          }}
        >
          <span>{r.emoji}</span>
          {r.count > 1 ? <small>{r.count}</small> : null}
        </button>
      ))}
    </span>
  );
}

type MenuTarget = { line: ChatLine; x: number; y: number };

/**
 * A message's menu (right-click, long-press, or its •••): tapbacks along the
 * top, then reply, save sticker, copy and delete. Picking your current
 * tapback again takes it off.
 */
function MessageMenu({
  target,
  onClose,
  onReact,
  onReply,
  onDelete,
}: {
  target: MenuTarget;
  onClose: () => void;
  onReact?: (line: ChatLine, emoji: string | null) => void;
  onReply?: (line: ChatLine) => void;
  onDelete?: (line: ChatLine) => void;
}) {
  const toast = useToast();
  const save = useSaveSticker();
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const { line } = target;

  // Kept on screen: measured once drawn, then nudged inside the window.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.max(8, Math.min(target.x - (line.mine ? w : 0), window.innerWidth - w - 8));
    const top = Math.max(8, Math.min(target.y - h - 8 > 8 ? target.y - h - 8 : target.y + 8, window.innerHeight - h - 8));
    setPos({ left, top });
  }, [target, line.mine]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Stickers by picture (emoji, GIPHY, someone's own) and GIFs can go in your tray.
  const savable = line.media && (line.media.kind === "sticker" || line.media.kind === "gif") && line.media.url ? line.media : null;
  const current = line.reactions?.find((r) => r.mine)?.emoji ?? null;

  return (
    <>
      <div className="ck-backdrop" onClick={onClose} onContextMenu={(e) => (e.preventDefault(), onClose())} />
      <motion.div
        ref={box}
        className="ck-menu"
        role="menu"
        style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: -9999 }}
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 30 }}
      >
        {onReact && !line.held ? (
          <div className="ck-tapbacks">
            {TAPBACKS.map((emoji) => {
              const on = emoji === current;
              return (
                <button
                  key={emoji}
                  type="button"
                  className={`ck-tapback ${on ? "is-on" : ""}`}
                  aria-label={on ? `Remove ${emoji}` : `React ${emoji}`}
                  aria-pressed={on}
                  onClick={() => {
                    onReact(line, on ? null : emoji);
                    onClose();
                  }}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
        ) : null}
        {onReply && !line.held ? (
          <button type="button" role="menuitem" className="ck-menu__item" onClick={() => (onReply(line), onClose())}>
            <ReplyIcon size={18} /> Reply
          </button>
        ) : null}
        {savable ? (
          <button
            type="button"
            role="menuitem"
            className="ck-menu__item"
            onClick={() => {
              save.mutate(
                {
                  url: savable.url!,
                  source: savable.kind === "gif" ? "giphy" : savable.source === "emoji" || savable.source === "giphy" ? savable.source : "custom",
                  width: savable.width ?? null,
                  height: savable.height ?? null,
                },
                { onSuccess: () => toast("Saved to your stickers"), onError: (e) => toast(e instanceof Error ? e.message : "Couldn't save it") },
              );
              onClose();
            }}
          >
            <StickerGlyph size={18} /> Save sticker
          </button>
        ) : null}
        {line.body ? (
          <button
            type="button"
            role="menuitem"
            className="ck-menu__item"
            onClick={() => {
              navigator.clipboard?.writeText(line.body).then(
                () => toast("Copied"),
                () => toast("Couldn't copy"),
              );
              onClose();
            }}
          >
            <CopyIcon size={18} /> Copy
          </button>
        ) : null}
        {onDelete && line.canDelete ? (
          <button
            type="button"
            role="menuitem"
            className="ck-menu__item is-danger"
            onClick={() => {
              onClose();
              if (confirm("Delete this message for everyone?")) onDelete(line);
            }}
          >
            <TrashIcon size={18} /> Delete
          </button>
        ) : null}
      </motion.div>
    </>
  );
}

/* -------------------------------------------------------------- chat ---- */

export function Chat({
  lines,
  onSend,
  sending = false,
  placeholder,
  showNames = false,
  loading = false,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  note,
  empty,
  starters,
  footer,
  media = true,
  onReact,
  seenAt,
  onReply,
  replyingTo,
  onCancelReply,
  onDelete,
  onTyping,
  typing,
}: {
  /** Newest first, as the server pages them. */
  lines: ChatLine[];
  /** Resolves once sent; a rejection puts the text back in the box. */
  onSend: (input: ChatSend) => Promise<unknown>;
  sending?: boolean;
  placeholder: string;
  /** Group chats: names and photos on other people's bursts. */
  showNames?: boolean;
  loading?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  /** A quiet line above the message box (held message, pending request, an error). */
  note?: ReactNode;
  /** Shown instead of the list while the chat has no messages. */
  empty?: ReactNode;
  /** One-click openers, offered while the chat is empty. */
  starters?: string[];
  /** Replaces the message box (e.g. "follow back to reply", "join to take part"). */
  footer?: ReactNode;
  /** Photos, videos, voice notes and stickers. */
  media?: boolean;
  onReact?: (line: ChatLine, emoji: string | null) => void;
  /** DMs: when the other person last opened the chat, for "Seen" / "Delivered". */
  seenAt?: string | null;
  /** Foroom rooms: Reply, with the message shown above the box. */
  onReply?: (line: ChatLine) => void;
  replyingTo?: ChatLine | null;
  onCancelReply?: () => void;
  onDelete?: (line: ChatLine) => void;
  /** Called as you type (for "… is typing"). */
  onTyping?: () => void;
  /** "Ama is typing…" */
  typing?: string | null;
}) {
  const reduced = useReducedMotion();
  const [draft, setDraft] = useState("");
  // Everything sent before the chat opened is history: only messages that
  // arrive while you're here animate in. (Slack for clock differences.)
  const [openedAt] = useState(() => Date.now() - 5000);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [stickers, setStickers] = useState(false);
  const [upload, setUpload] = useState<{ label: string; progress: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const held = useRef(false);
  const voice = useVoiceRecorder();

  // Your newest delivered message carries "Seen" or "Delivered" (DMs only).
  const lastMineId = seenAt === undefined ? null : (lines.find((l) => l.mine && !l.held)?.id ?? null);
  const busy = sending || Boolean(upload);
  const ready = draft.trim().length > 0 && !busy;

  // Earlier messages load as the top of the chat scrolls into view.
  useEffect(() => {
    const el = top.current;
    if (!el || !hasMore || !onLoadMore) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && !loadingMore && onLoadMore(), { root: list.current, rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadingMore, onLoadMore]);

  // A reply starts with the box ready to type in.
  useEffect(() => {
    if (replyingTo) input.current?.focus();
  }, [replyingTo]);

  /** Back to the newest message (the list runs bottom-up, so that's 0). */
  const toBottom = () => list.current?.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });

  const sendInput = useCallback(
    async (input: ChatSend) => {
      setError(null);
      toBottom();
      await onSend(input);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- toBottom reads a ref
    [onSend],
  );

  async function sendText(text = draft) {
    const body = text.trim();
    if (!body || busy) return;
    setDraft("");
    if (input.current) input.current.style.height = "";
    try {
      await sendInput({ body });
    } catch {
      // The page shows why; the words come back so nothing is lost.
      setDraft((d) => d || body);
    }
  }

  async function sendMedia(m: MessageMedia) {
    try {
      await sendInput({ body: "", media: m });
    } catch {
      /* the page shows why */
    }
  }

  async function attach(f: File) {
    setUpload({ label: f.type.startsWith("video/") ? "sending video" : "sending photo", progress: 0 });
    try {
      const m = await uploadChatFile(f, (p) => setUpload((u) => (u ? { ...u, progress: p } : u)));
      await sendMedia(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't send.");
    } finally {
      setUpload(null);
    }
  }

  async function micPress() {
    setError(null);
    if (voice.recording) {
      const note = await voice.stop();
      if (!note) return setError("Hold on a little longer: that voice note was too short.");
      setUpload({ label: "sending voice note", progress: 0 });
      try {
        const url = await uploadVoice(note, (p) => setUpload((u) => (u ? { ...u, progress: p } : u)));
        await sendMedia({ kind: "voice", url, durationMs: Math.max(1, Math.round(note.durationMs)) });
      } catch (e) {
        setError(e instanceof Error ? e.message : "The voice note didn't send.");
      } finally {
        setUpload(null);
      }
      return;
    }
    try {
      await voice.start();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start recording.");
    }
  }

  const openMenu = (line: ChatLine, x: number, y: number) => {
    if (!onReact && !onReply && !line.body && !line.media && !line.canDelete) return;
    setMenu({ line, x, y });
  };

  // Touch: hold a bubble to open its menu (iPhones don't send contextmenu).
  const touchStart = (line: ChatLine) => (e: React.PointerEvent) => {
    held.current = false;
    if (e.pointerType !== "touch") return;
    const { clientX: x, clientY: y } = e;
    press.current = {
      x,
      y,
      timer: setTimeout(() => {
        openMenu(line, x, y);
        press.current = null;
        // The finger lifting next would "click" the bubble (opening a photo); skip that one.
        held.current = true;
      }, 450),
    };
  };
  const touchMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) touchEnd();
  };
  const touchEnd = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };

  return (
    <div className="ck-chat">
      <div className="ck-list" ref={list} onScroll={() => menu && setMenu(null)} onPointerDown={() => stickers && setStickers(false)}>
        {loading ? (
          <div className="ck-center">
            <div className="fx-spinner" />
          </div>
        ) : lines.length === 0 ? (
          <div className="ck-center">{empty}</div>
        ) : (
          lines.map((item, index) => {
            // Newest first: index - 1 is newer, index + 1 older.
            const newer = lines[index - 1];
            const older = lines[index + 1];
            const t = Date.parse(item.createdAt);
            const newDay = !older || !sameDay(new Date(older.createdAt), new Date(item.createdAt));
            const joinsOlder = !!older && !newDay && senderOf(older) === senderOf(item) && t - Date.parse(older.createdAt) < GROUP_GAP_MS;
            const joinsNewer = !!newer && senderOf(newer) === senderOf(item) && sameDay(new Date(newer.createdAt), new Date(item.createdAt)) && Date.parse(newer.createdAt) - t < GROUP_GAP_MS;
            const theirs = !item.mine;
            const m = item.media;
            const bare = !!m && m.kind !== "voice" && !item.body && !item.replyTo;
            const fresh = !reduced && t > openedAt;
            const r = 20;
            const corners = item.mine
              ? { borderTopRightRadius: joinsOlder ? 6 : r, borderBottomRightRadius: joinsNewer ? 6 : r }
              : { borderTopLeftRadius: joinsOlder ? 6 : r, borderBottomLeftRadius: joinsNewer ? 6 : r };
            const bubble = (
              <div
                className={`ck-bubble ${item.mine ? "is-mine" : ""} ${bare ? "is-bare" : ""} ${item.held ? "is-held" : ""} ${m?.kind === "photo" ? "has-photo" : ""}`}
                style={bare ? undefined : corners}
                tabIndex={0}
                aria-label={`${item.mine ? "You" : (item.author?.displayName ?? "Them")}: ${previewOf(item)}`}
                onContextMenu={(e) => {
                  e.preventDefault();
                  touchEnd();
                  openMenu(item, e.clientX, e.clientY);
                }}
                onPointerDown={touchStart(item)}
                onPointerMove={touchMove}
                onPointerUp={touchEnd}
                onPointerCancel={touchEnd}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " " || e.key === "ContextMenu") {
                    e.preventDefault();
                    const b = e.currentTarget.getBoundingClientRect();
                    openMenu(item, item.mine ? b.right : b.left, b.top);
                  }
                }}
                onClick={() => {
                  if (held.current) return void (held.current = false);
                  if (m?.kind === "photo") setViewing(m.url);
                }}
              >
                {theirs && showNames && !joinsOlder && item.author ? <span className="ck-name">{item.author.displayName}</span> : null}
                {item.replyTo ? (
                  <span className="ck-quote">
                    <strong>{item.replyTo.authorName}</strong>
                    <span>{item.replyTo.body}</span>
                  </span>
                ) : null}
                {m?.kind === "photo" ? <PhotoBubble media={m} /> : null}
                {m?.kind === "video" ? <VideoBubble media={m} /> : null}
                {m?.kind === "voice" ? <VoiceBubble media={m} mine={item.mine} /> : null}
                {m?.kind === "sticker" || m?.kind === "gif" ? (
                  <span className="ck-sticker">
                    <StickerMedia media={m} size={130} />
                  </span>
                ) : null}
                {item.body ? <span className="ck-body">{item.body}</span> : null}
              </div>
            );
            const content = (
              <>
                {newDay ? (
                  <div className="ck-day">
                    <span>{dayLabel(item.createdAt)}</span>
                  </div>
                ) : null}
                <div className={`ck-row ${item.mine ? "is-mine" : ""}`} style={{ marginTop: joinsOlder ? 2 : 10 }}>
                  {theirs && showNames ? (
                    <span className="ck-avatar">
                      {!joinsNewer && item.author ? (
                        <Link href={`/@${item.author.handle}`} aria-label={item.author.displayName}>
                          <Avatar author={item.author} size={28} />
                        </Link>
                      ) : null}
                    </span>
                  ) : null}
                  <div className="ck-stack">
                    {bubble}
                    {item.reactions?.length ? <ReactionPills reactions={item.reactions} onToggle={onReact && !item.held ? (e) => onReact(item, e) : undefined} /> : null}
                  </div>
                  <button
                    type="button"
                    className="ck-dots"
                    aria-label="Message options"
                    onClick={(e) => {
                      const b = e.currentTarget.getBoundingClientRect();
                      openMenu(item, item.mine ? b.right : b.left, b.top);
                    }}
                  >
                    <MoreIcon size={18} />
                  </button>
                </div>
                {item.held || !joinsNewer || item.id === lastMineId ? (
                  <div className={`ck-meta ${item.mine ? "is-mine" : ""}`} style={!item.mine && showNames ? { marginLeft: 44 } : undefined}>
                    {item.held ? <ClockIcon size={12} /> : null}
                    {item.held ? "Being checked" : clock(item.createdAt)}
                    {item.id === lastMineId ? <span className="ck-seen"> · {seenAt && Date.parse(seenAt) >= t ? "Seen" : "Delivered"}</span> : null}
                  </div>
                ) : null}
              </>
            );
            return fresh ? (
              <motion.div key={item.id} className="ck-item" initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 30 }}>
                {content}
              </motion.div>
            ) : (
              <div key={item.id} className="ck-item">
                {content}
              </div>
            );
          })
        )}
        {/* Last in the DOM, so at the top on screen. */}
        <div ref={top} className="ck-top">
          {hasMore ? (
            <button type="button" className="fx-btn fx-btn--ghost fx-btn--sm" disabled={loadingMore} onClick={onLoadMore}>
              {loadingMore ? "Loading…" : "Earlier messages"}
            </button>
          ) : null}
        </div>
      </div>

      <div className="ck-composer">
        {typing ? <p className="ck-typing">{typing}</p> : null}
        {upload ? (
          <div className="ck-upload" role="status">
            <span>{upload.label}… {Math.round(upload.progress * 100)}%</span>
            <span className="ck-upload__bar">
              <span style={{ width: `${upload.progress * 100}%` }} />
            </span>
          </div>
        ) : null}
        {error || note ? <p className="ck-note">{error ?? note}</p> : null}
        {replyingTo ? (
          <div className="ck-replybar">
            <ReplyIcon size={18} />
            <span>
              <strong>Replying to {replyingTo.mine ? "yourself" : (replyingTo.author?.displayName ?? "them")}</strong>
              <span>{previewOf(replyingTo)}</span>
            </span>
            <button type="button" className="ck-iconbtn" aria-label="Cancel reply" onClick={onCancelReply}>
              <CloseIcon size={18} />
            </button>
          </div>
        ) : null}
        {!footer && !loading && lines.length === 0 && starters?.length ? (
          <div className="ck-starters">
            {starters.map((s) => (
              <button key={s} type="button" className="ck-starter" disabled={busy} onClick={() => void sendText(s)}>
                {s}
              </button>
            ))}
          </div>
        ) : null}

        {footer ? (
          <div className="ck-footer">{footer}</div>
        ) : (
          <form
            className="ck-bar"
            onSubmit={(e) => {
              e.preventDefault();
              void sendText();
            }}
          >
            {media ? (
              <button
                type="button"
                className={`ck-mic ${voice.recording ? "is-recording" : ""}`}
                aria-label={voice.recording ? "Send voice note" : "Record a voice note"}
                disabled={busy}
                onClick={() => void micPress()}
              >
                {busy && !sending ? <span className="fx-spinner ck-spinner" /> : voice.recording ? <SendUpIcon size={22} /> : <MicIcon size={22} strokeWidth={2} />}
              </button>
            ) : null}
            {voice.recording ? (
              <RecordingBar ms={voice.ms} onCancel={() => void voice.cancel()} />
            ) : (
              <div className="ck-input">
                <textarea
                  ref={input}
                  rows={1}
                  value={draft}
                  maxLength={2000}
                  placeholder={placeholder}
                  aria-label={placeholder}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    // Grows with the message, up to a few lines.
                    e.target.style.height = "";
                    e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px`;
                    if (e.target.value) onTyping?.();
                  }}
                  onKeyDown={(e) => {
                    // Enter sends on a keyboard; on a phone it's a new line and ↑ sends.
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !window.matchMedia("(pointer: coarse)").matches) {
                      e.preventDefault();
                      void sendText();
                    }
                  }}
                />
                {media && !ready ? (
                  <span className="ck-input__tools">
                    <button type="button" className="ck-iconbtn" aria-label="Stickers" aria-expanded={stickers} onClick={() => setStickers(!stickers)}>
                      <SmileGlyph size={22} />
                    </button>
                    <button type="button" className="ck-iconbtn" aria-label="Send a photo or video" disabled={busy} onClick={() => file.current?.click()}>
                      <ImageIcon size={22} />
                    </button>
                  </span>
                ) : null}
              </div>
            )}
            {ready && !voice.recording ? (
              <button type="submit" className="ck-send" aria-label="Send">
                <SendUpIcon size={20} />
              </button>
            ) : null}
            <input
              ref={file}
              type="file"
              accept="image/*,video/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void attach(f);
              }}
            />
          </form>
        )}
        {stickers && media && !footer ? (
          <StickerDrawer
            onClose={() => setStickers(false)}
            onPick={(m) => {
              setStickers(false);
              void sendMedia(m);
            }}
          />
        ) : null}
      </div>

      {menu ? <MessageMenu target={menu} onClose={() => setMenu(null)} onReact={onReact} onReply={onReply} onDelete={onDelete} /> : null}
      {viewing ? <Lightbox url={viewing} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}
