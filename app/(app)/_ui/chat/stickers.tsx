"use client";

/* eslint-disable @next/next/no-img-element -- stickers and GIFs are animated pictures from GIPHY, Google and our CDN */

import { useEffect, useRef, useState } from "react";
import type { MessageMedia } from "../../../lib/types";
import { ApiError } from "../../../lib/forooms-api";
import { EMOJI, STICKERS, emojiAnimated, emojiStill, makeSticker, packSticker, useGiphy, useMyStickers, useRemoveSticker, type GiphyItem } from "../../../lib/stickers";
import { CloseIcon, SearchIcon, TrashIcon } from "../icons";
import { useToast } from "../motion";
import { AddIcon } from "./chat-icons";

/**
 * Stickers on the web, the same as the app (mobile/src/components/
 * stickers.tsx): the Forooms pack drawn from text, animated emoji, GIPHY
 * stickers and GIFs, and your own tray.
 */

/** One pack sticker: a tilted Titan One pill, sized so its longest word fits on one line. */
export function PackSticker({ id, size = 120 }: { id: string; size?: number }) {
  const s = packSticker(id);
  const longest = Math.max(...s.text.split(" ").map((w) => w.length));
  const font = Math.min(size * 0.22, (size * 0.74) / (longest * 0.66));
  return (
    <span
      className="ck-pack"
      role="img"
      aria-label={`Sticker: ${s.text}${s.meaning ? `, ${s.meaning}` : ""}`}
      style={{
        minWidth: size,
        padding: `${size * 0.1}px ${size * 0.12}px`,
        borderRadius: size * 0.22,
        background: s.bg,
        color: s.fg,
        fontSize: font,
        transform: `rotate(${s.tilt}deg)`,
      }}
    >
      {s.text}
    </span>
  );
}

/** Any sticker or GIF in a message: the pack, animated emoji, GIPHY, or someone's own. */
export function StickerMedia({ media, size = 130 }: { media: MessageMedia; size?: number }) {
  // A picture wins: picture stickers also carry a placeholder pack id for older apps.
  if (media.kind === "sticker" && media.sticker && !media.url) return <PackSticker id={media.sticker} size={size - 6} />;
  if (media.kind === "gif" && media.url) {
    const ratio = media.width && media.height ? media.height / media.width : 0.75;
    const w = Math.min(240, size * 1.8);
    return <img className="ck-gif" src={media.url} alt="GIF" loading="lazy" style={{ width: w, height: Math.min(320, w * ratio) }} />;
  }
  if (media.kind === "sticker" && media.url) {
    // Made-from-a-photo stickers get rounded corners; the rest have their own shapes.
    return (
      <img
        src={media.url}
        alt="Sticker"
        loading="lazy"
        style={{ width: size, height: size, objectFit: "contain", borderRadius: media.source === "custom" ? size * 0.22 : 0 }}
      />
    );
  }
  return null;
}

/* ---------------------------------------------------------- the drawer ---- */

type Tab = "forooms" | "emoji" | "stickers" | "gifs" | "mine";
const TABS: Tab[] = ["forooms", "emoji", "stickers", "gifs", "mine"];

/**
 * The sticker drawer: the Forooms pack, animated emoji, GIPHY stickers and
 * GIFs (with search), and your own tray, where you can make a sticker from a
 * picture. Click one to send it.
 */
export function StickerDrawer({ onPick, onClose }: { onPick: (media: MessageMedia) => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("forooms");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="ck-drawer" role="dialog" aria-label="Stickers">
      <div className="ck-drawer__top">
        <div className="ck-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={t === tab} className={`ck-tab ${t === tab ? "is-on" : ""}`} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <button type="button" className="ck-iconbtn" aria-label="Close stickers" onClick={onClose}>
          <CloseIcon size={20} />
        </button>
      </div>
      <div className="ck-drawer__body">
        {tab === "forooms" ? <PackTab onPick={onPick} /> : null}
        {tab === "emoji" ? <EmojiTab onPick={onPick} /> : null}
        {tab === "stickers" || tab === "gifs" ? <GiphyTab key={tab} type={tab} onPick={onPick} /> : null}
        {tab === "mine" ? <MineTab onPick={onPick} /> : null}
      </div>
    </div>
  );
}

function PackTab({ onPick }: { onPick: (media: MessageMedia) => void }) {
  return (
    <div className="ck-grid ck-grid--pack">
      {STICKERS.map((s) => (
        <button key={s.id} type="button" className="ck-cell" aria-label={`Send ${s.text}, ${s.meaning}`} onClick={() => onPick({ kind: "sticker", sticker: s.id })}>
          <PackSticker id={s.id} size={84} />
          <span className="ck-cell__meaning">{s.meaning}</span>
        </button>
      ))}
    </div>
  );
}

function EmojiTab({ onPick }: { onPick: (media: MessageMedia) => void }) {
  return (
    <>
      <div className="ck-grid ck-grid--emoji">
        {EMOJI.map((e) => (
          <button
            key={e.cp}
            type="button"
            className="ck-cell"
            aria-label={`Send ${e.name}`}
            title={e.name}
            onClick={() => onPick({ kind: "sticker", source: "emoji", url: emojiAnimated(e.cp), width: 512, height: 512 })}
          >
            <img src={emojiStill(e.cp)} alt="" loading="lazy" width={44} height={44} />
          </button>
        ))}
      </div>
      <p className="ck-credit">Animated emoji by Google (Noto Emoji, CC BY 4.0)</p>
    </>
  );
}

function GiphyTab({ type, onPick }: { type: "stickers" | "gifs"; onPick: (media: MessageMedia) => void }) {
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  // Search a moment after typing stops, not on every key.
  useEffect(() => {
    const t = setTimeout(() => setQ(draft), 450);
    return () => clearTimeout(t);
  }, [draft]);
  const results = useGiphy(type, q, true);
  const items = results.data?.pages.flatMap((p) => p.items) ?? [];
  const more = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = results;
  // More results as the end scrolls into view.
  useEffect(() => {
    const el = more.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && !isFetchingNextPage && void fetchNextPage(), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const send = (item: GiphyItem) =>
    onPick(
      type === "gifs"
        ? { kind: "gif", url: item.url, width: item.width, height: item.height }
        : { kind: "sticker", source: "giphy", url: item.url, width: item.width, height: item.height },
    );

  return (
    <>
      <label className="ck-search">
        <SearchIcon size={18} />
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={type === "gifs" ? "search GIFs" : "search stickers"} aria-label={type === "gifs" ? "Search GIFs" : "Search stickers"} />
      </label>
      {results.isError ? (
        // A 503 says GIPHY isn't set up on the server; its message says so plainly.
        <p className="ck-empty">{results.error instanceof ApiError ? results.error.message : "GIF search isn't working right now."}</p>
      ) : results.isPending ? (
        <div className="fx-spinner" />
      ) : !items.length ? (
        <p className="ck-empty">nothing found. try another word.</p>
      ) : (
        <div className={`ck-grid ${type === "gifs" ? "ck-grid--gifs" : "ck-grid--giphy"}`}>
          {items.map((item) => (
            <button key={item.id} type="button" className="ck-cell" aria-label={`Send ${item.title || (type === "gifs" ? "GIF" : "sticker")}`} onClick={() => send(item)}>
              <img src={item.preview} alt="" loading="lazy" className={type === "gifs" ? "ck-gif ck-gif--cell" : "ck-giphy"} />
            </button>
          ))}
        </div>
      )}
      <div ref={more} />
      <p className="ck-credit">Powered by GIPHY</p>
    </>
  );
}

function MineTab({ onPick }: { onPick: (media: MessageMedia) => void }) {
  const toast = useToast();
  const mine = useMyStickers();
  const remove = useRemoveSticker();
  const [making, setMaking] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function make(f: File) {
    setMaking(true);
    try {
      await makeSticker(f);
      await mine.refetch();
      toast("Sticker made. It's in your tray.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't make the sticker.");
    } finally {
      setMaking(false);
    }
  }

  return (
    <div className="ck-grid ck-grid--mine">
      <button type="button" className="ck-make" disabled={making} onClick={() => file.current?.click()} aria-label="Make a sticker from a picture">
        {making ? <span className="fx-spinner ck-spinner" /> : <AddIcon size={26} />}
        <span>{making ? "making…" : "make one"}</span>
      </button>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void make(f);
        }}
      />
      {(mine.data ?? []).map((s) => (
        <div key={s.id} className="ck-mine">
          <button type="button" className="ck-cell" aria-label="Send this sticker" onClick={() => onPick({ kind: "sticker", source: s.source, url: s.url, width: s.width, height: s.height })}>
            <img
              src={s.source === "emoji" ? s.url.replace("/512.webp", "/emoji.svg") : s.url}
              alt=""
              loading="lazy"
              style={{ borderRadius: s.source === "custom" ? "22%" : 0 }}
            />
          </button>
          <button
            type="button"
            className="ck-mine__remove"
            aria-label="Remove from your tray"
            title="Remove"
            disabled={remove.isPending}
            onClick={() => confirm("Remove this sticker? Chats you sent it in keep it.") && remove.mutate(s.id)}
          >
            <TrashIcon size={14} />
          </button>
        </div>
      ))}
      {!mine.isPending && !mine.data?.length ? (
        <p className="ck-empty ck-span">make a sticker from a picture, or save a sticker from any chat (its ••• menu) to keep it here.</p>
      ) : null}
    </div>
  );
}
