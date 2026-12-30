"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Suspense, useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnonymousIcon, AtIcon, BookOpen01Icon, GlobeIcon, UserGroupIcon } from "@hugeicons/core-free-icons";
import { useSession } from "../../lib/forooms-api";
import { useCreatePost } from "../../lib/queries";
import { POST_CARDS, randomCard, type Card } from "../../lib/cards";
import { uploadPostMedia, uploadVoice, useVoiceRecorder, videoInfo } from "../../lib/media";
import type { CreatePostInput, Media, PostMediaInput } from "../../lib/types";
import { TOPICS } from "../../lib/topics";
import { AuthButton } from "../_ui/auth-button";
import { CameraIcon, CloseIcon, ImageIcon, MicIcon, PlayGlyph, PlusIcon, StopGlyph, TrashIcon } from "../_ui/icons";
import { VoicePlayer, clock } from "../_ui/post-bits";
import { softSpring, spring } from "../_ui/motion";
import "./create.css";

/**
 * Write a post, the web side of the app's composer (mobile/src/app/create.tsx).
 * The text is written straight onto the art card it will wear, and can run
 * over several cards; photos, videos and a voice note ride along; a poll gets
 * 2–4 options and a length. Every post needs a topic. On a wide screen the
 * card sits on the left with the options on the right; on a phone it's one
 * column.
 */

/** The server's body cap (posts/schemas.ts), across all the cards. */
const MAX_LENGTH = 600;
/** Photos and videos in one post; more than four makes it a gallery. */
const MAX_MEDIA = 10;
const VIDEO_MAX_MS = 10 * 60_000;
const VIDEO_MAX_BYTES = 200 * 1024 * 1024;
/** A line holding only this splits a text post into swipeable cards. */
const CARD_BREAK = "\n---\n";

const FORMATS = [
  { key: "thought", label: "thought" },
  { key: "question", label: "question" },
  { key: "poll", label: "poll" },
] as const;
type Format = (typeof FORMATS)[number]["key"];

const PLACEHOLDER: Record<Format, string> = {
  thought: "What's on your mind?",
  question: "What do you want to ask?",
  poll: "Ask something people can vote on…",
};

const AUDIENCES = [
  { key: "everyone", label: "Everyone", detail: "Anyone on forooms can reply.", icon: GlobeIcon },
  { key: "following", label: "People you follow", detail: "Only people you follow can reply.", icon: UserGroupIcon },
  { key: "mentioned", label: "People you mention", detail: "Only people you @mention can reply.", icon: AtIcon },
] as const;
type Audience = (typeof AUDIENCES)[number]["key"];

const POLL_LENGTHS = [
  { days: 1, label: "1 day" },
  { days: 3, label: "3 days" },
  { days: 7, label: "1 week" },
  { days: 0, label: "open" },
];

/** Verses are offered only on posts in this topic. */
const FAITH_TOPIC = "Religion & Spirituality";
const VERSES = [
  { reference: "Psalm 46:10", text: "Be still, and know that I am God." },
  { reference: "Micah 6:8", text: "Act justly, love mercy, and walk humbly." },
  { reference: "Romans 12:12", text: "Be joyful in hope, patient in affliction, faithful in prayer." },
];

/** A photo or video picked but not uploaded yet; it goes up when posting. */
type Attachment = { id: string; file: File; kind: "photo" | "video"; preview: string; durationMs: number | null };

/** Big while it's a headline, smaller as it becomes a paragraph (the app's canvasType). */
function canvasSize(length: number) {
  if (length < 40) return 34;
  if (length < 90) return 28;
  if (length < 160) return 23;
  if (length < 280) return 19;
  return 16;
}

export default function CreatePage() {
  return (
    <Suspense fallback={<div className="fx-feed fx-feed--center"><div className="fx-spinner" /></div>}>
      <Composer />
    </Suspense>
  );
}

function Composer() {
  const session = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const create = useCreatePost();

  // Opened with ?format=, ?topic= and ?body= from elsewhere (a topic page,
  // "Today on forooms"); anything unknown is ignored.
  const [format, setFormat] = useState<Format>(() => FORMATS.find((f) => f.key === params.get("format")?.toLowerCase())?.key ?? "thought");
  const [topic, setTopic] = useState<string | null>(() => TOPICS.find((t) => t === params.get("topic")) ?? null);
  const nextId = useRef(1);
  const [cards, setCards] = useState(() => [{ id: 0, text: params.get("body")?.slice(0, MAX_LENGTH) ?? "" }]);
  const [page, setPage] = useState(0);
  const [tile, setTile] = useState<Card>(() => randomCard());
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [voiceNote, setVoiceNote] = useState<{ url: string; durationMs: number } | null>(null);
  const [voiceUploading, setVoiceUploading] = useState(false);
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [pollDays, setPollDays] = useState(1);
  const [scripture, setScripture] = useState<string | null>(null);
  const [audience, setAudience] = useState<Audience>("everyone");
  const [anonymous, setAnonymous] = useState(false);
  // 0…1 while the files go up; null otherwise.
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ held: boolean; crisis: boolean; id: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const voice = useVoiceRecorder();
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const textareas = useRef<(HTMLTextAreaElement | null)[]>([]);
  const topicsRef = useRef<HTMLDivElement>(null);

  // Previews are object URLs; let them go when the page does.
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const body = cards
    .map((c) => c.text.trim())
    .filter(Boolean)
    .join(CARD_BREAK);
  const current = cards[Math.min(page, cards.length - 1)]!;
  const uploading = progress !== null || voiceUploading;
  const busy = uploading || create.isPending || voice.recording;
  const options = pollOptions.map((o) => o.trim()).filter(Boolean);
  const valid = format === "poll" ? options.length >= 2 : Boolean(body) || attachments.length > 0 || Boolean(voiceNote);

  if (session.status === "signedOut") {
    return (
      <div className="fx-page fx-page--narrow fc-signedout">
        <p className="fx-wordmark fx-wordmark--lg">forooms</p>
        <h1>Start a conversation</h1>
        <p className="fx-muted">Sign in to share a thought, ask a question or run a poll.</p>
        <AuthButton className="fc-pill">sign in to post</AuthButton>
      </div>
    );
  }

  if (result) {
    return (
      <div className="fx-page fx-page--narrow fc-done">
        <h1>{result.held ? "Thanks for sharing." : "Conversation started."}</h1>
        {result.held ? <p className="fx-notice">Your post will appear once it&apos;s been checked. That usually doesn&apos;t take long.</p> : null}
        {result.crisis ? (
          <p className="fx-notice">
            It sounds like things might be heavy right now. You don&apos;t have to carry it alone: talk to someone you trust, or contact a local
            helpline. If you&apos;re in danger, call your local emergency number.
          </p>
        ) : null}
        <div className="fx-row" style={{ justifyContent: "flex-start", marginTop: 16 }}>
          {!result.held ? <Link className="fc-pill" href={`/post/${result.id}`}>view post</Link> : null}
          <button className="fc-pill fc-pill--ghost" onClick={() => setResult(null)}>write another</button>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------ cards ---- */

  function setText(text: string) {
    // The cap counts every card and the breaks between them.
    const others = cards.filter((c) => c.id !== current.id).reduce((n, c) => n + c.text.trim().length + (c.text.trim() ? CARD_BREAK.length : 0), 0);
    setCards((items) => items.map((c) => (c.id === current.id ? { ...c, text: text.slice(0, Math.max(0, MAX_LENGTH - others)) } : c)));
    if (error) setError(null);
  }

  function focusCard(i: number) {
    setPage(i);
    requestAnimationFrame(() => textareas.current[i]?.focus());
  }

  function addCard() {
    if (body.length + CARD_BREAK.length >= MAX_LENGTH || cards.length >= 10) return;
    setCards((items) => [...items, { id: nextId.current++, text: "" }]);
    focusCard(cards.length);
  }

  function removeCard(i: number) {
    if (cards.length < 2) return;
    setCards((items) => items.filter((_, n) => n !== i));
    setPage(Math.max(0, Math.min(i, cards.length - 2)));
  }

  /* ------------------------------------------------------------ media ---- */

  async function addFiles(files: FileList | File[] | null) {
    if (!files?.length) return;
    const room = MAX_MEDIA - attachments.length;
    if (room <= 0) return setError(`Up to ${MAX_MEDIA} photos and videos. Remove one to add another.`);
    const picked: Attachment[] = [];
    const problems: string[] = [];
    for (const file of Array.from(files)) {
      if (picked.length >= room) {
        problems.push(`Only ${MAX_MEDIA} photos and videos fit in one post.`);
        break;
      }
      const isVideo = file.type.startsWith("video/");
      if (!isVideo && !file.type.startsWith("image/")) {
        problems.push(`${file.name} isn't a photo or video.`);
        continue;
      }
      let durationMs: number | null = null;
      if (isVideo) {
        if (file.size > VIDEO_MAX_BYTES) {
          problems.push("Videos can be up to 200 MB. Try a shorter clip.");
          continue;
        }
        durationMs = (await videoInfo(file)).durationMs || null;
        if ((durationMs ?? 0) > VIDEO_MAX_MS + 500) {
          problems.push("Videos can be up to 10 minutes.");
          continue;
        }
      }
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      picked.push({ id: `${Date.now()}-${picked.length}-${file.name}`, file, kind: isVideo ? "video" : "photo", preview, durationMs });
    }
    setError(problems.length ? [...new Set(problems)].join(" ") : null);
    if (picked.length) setAttachments((items) => [...items, ...picked].slice(0, MAX_MEDIA));
  }

  function removeAttachment(id: string) {
    setAttachments((items) => {
      const gone = items.find((a) => a.id === id);
      if (gone) {
        URL.revokeObjectURL(gone.preview);
        previews.current.delete(gone.preview);
      }
      return items.filter((a) => a.id !== id);
    });
  }

  function moveAttachment(id: string, delta: number) {
    setAttachments((items) => {
      const i = items.findIndex((a) => a.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= items.length) return items;
      const next = [...items];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
  }

  /* ------------------------------------------------------------ voice ---- */

  async function toggleRecording() {
    setError(null);
    if (voice.recording) {
      const note = await voice.stop();
      if (!note) return setError("That was too short to keep. Hold on a little longer.");
      setVoiceUploading(true);
      try {
        const url = await uploadVoice(note);
        setVoiceNote({ url, durationMs: note.durationMs });
      } catch (err) {
        setError(err instanceof Error ? err.message : "The voice note didn't upload. Try again.");
      } finally {
        setVoiceUploading(false);
      }
      return;
    }
    try {
      setVoiceNote(null);
      await voice.start();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start recording.");
    }
  }

  /* ---------------------------------------------------------- posting ---- */

  async function publish() {
    // The reason shows next to the Post button rather than in a dialog.
    if (format === "poll" && options.length < 2) return setError("A poll needs at least two options.");
    if (format !== "poll" && !valid) return setError("Your thought is waiting for words.");
    if (voice.recording) return setError("Finish your voice note first: press stop.");
    if (!topic) {
      setError("Pick a topic so people can find your post.");
      topicsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setError(null);

    const media: PostMediaInput[] = [];
    if (attachments.length) {
      // One at a time, so a weak connection isn't split across files and the
      // bar moves steadily; each file is an equal share of it.
      setProgress(0);
      try {
        for (const [i, a] of attachments.entries()) {
          media.push(await uploadPostMedia(a.file, (f) => setProgress((i + f) / attachments.length)));
        }
      } catch (err) {
        setProgress(null);
        return setError(err instanceof Error ? err.message : "The upload didn't go through. Try again.");
      }
      setProgress(null);
    }
    if (voiceNote) media.push({ kind: "voice", url: voiceNote.url, durationMs: voiceNote.durationMs || null });

    const input: CreatePostInput = {
      // A voice note with no words or pictures is a voice post.
      kind: format !== "poll" && voiceNote && !body && !attachments.length ? "voice" : format,
      body,
      topic,
      scripture: topic === FAITH_TOPIC ? scripture : null,
      isAnonymous: anonymous,
      replyAudience: audience,
      media,
      format: media.filter((m) => m.kind !== "voice").length > 4 ? "gallery" : null,
      card: tile.id,
      ...(format === "poll" ? { pollOptions: options, pollEndsAt: pollDays ? new Date(Date.now() + pollDays * 86_400_000).toISOString() : null } : {}),
    };
    create.mutate(input, {
      onSuccess: (r) => {
        setResult({ held: r.moderation.status === "held", crisis: r.moderation.crisis, id: r.post.id });
        setCards([{ id: nextId.current++, text: "" }]);
        setPage(0);
        attachments.forEach((a) => URL.revokeObjectURL(a.preview));
        setAttachments([]);
        setVoiceNote(null);
        setPollOptions(["", ""]);
        setScripture(null);
        setTile(randomCard());
      },
      onError: (err) => setError(err instanceof Error ? err.message : "Couldn't post that."),
    });
  }

  const postLabel = progress !== null ? `uploading ${Math.round(progress * 100)}%` : voiceUploading ? "saving voice…" : create.isPending ? "posting…" : "post";
  const voiceMedia: Media | null = voiceNote
    ? { kind: "voice", url: voiceNote.url, posterUrl: null, width: null, height: null, durationMs: voiceNote.durationMs, status: "ready", alt: "" }
    : null;

  return (
    <div
      className={`fc ${dragging ? "is-dragging" : ""}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void addFiles(e.dataTransfer.files);
      }}
    >
      <header className="fc-head">
        <button className="fc-iconbtn" aria-label="Close" onClick={() => router.back()}>
          <CloseIcon size={22} />
        </button>
        <span className="fc-head__as">
          Posting as {anonymous ? "Anonymous" : (session.user?.displayName ?? "you")}
        </span>
        <button className={`fc-pill fc-head__post ${valid ? "" : "is-dim"}`} disabled={busy} onClick={publish}>
          {postLabel}
        </button>
      </header>

      <div className="fc-formats" role="tablist" aria-label="Format">
        {FORMATS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={format === f.key}
            className={`fc-format ${format === f.key ? "is-on" : ""}`}
            onClick={() => (setFormat(f.key), setError(null))}
          >
            {format === f.key ? <motion.span layoutId="fc-format" className="fc-format__bg" transition={spring} /> : null}
            <span>{f.label}</span>
          </button>
        ))}
      </div>

      <div className="fc-panes">
        {/* ------------------------------------------------ the card ---- */}
        <section className="fc-left" aria-label="Your post">
          <div className="fc-canvas" style={{ backgroundColor: tile.bg, backgroundImage: `url(${tile.image})`, color: tile.fg }}>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                key={current.id}
                className="fc-canvas__page"
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={softSpring}
              >
                <textarea
                  ref={(el) => {
                    textareas.current[page] = el;
                  }}
                  value={current.text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={page === 0 ? PLACEHOLDER[format] : "Keep going…"}
                  aria-label={`Card ${page + 1} of ${cards.length}`}
                  style={{ fontSize: canvasSize(current.text.length), color: tile.fg }}
                  autoFocus
                />
              </motion.div>
            </AnimatePresence>
            {cards.length > 1 ? (
              <button className="fc-canvas__remove" aria-label={`Remove card ${page + 1}`} onClick={() => removeCard(page)}>
                <TrashIcon size={16} />
              </button>
            ) : null}
            {topic === FAITH_TOPIC && scripture ? <span className="fc-canvas__ref">{scripture}</span> : null}
            <span className="fc-canvas__count">{body.length}/{MAX_LENGTH}</span>
          </div>

          <div className="fc-cards" aria-label="Cards">
            {cards.map((c, i) => (
              <button key={c.id} className={`fc-cardtab ${i === page ? "is-on" : ""}`} aria-label={`Card ${i + 1}`} aria-current={i === page} onClick={() => focusCard(i)}>
                {i + 1}
              </button>
            ))}
            <button className="fc-cardtab fc-cardtab--add" onClick={addCard} disabled={body.length + CARD_BREAK.length >= MAX_LENGTH || cards.length >= 10}>
              <PlusIcon size={16} /> card
            </button>
          </div>

          <div className="fc-swatches" role="radiogroup" aria-label="Card background">
            {POST_CARDS.map((c) => (
              <button
                key={c.id}
                role="radio"
                aria-checked={tile.id === c.id}
                aria-label={c.name}
                title={c.name}
                className={`fc-swatch ${tile.id === c.id ? "is-on" : ""}`}
                style={{ backgroundColor: c.bg, backgroundImage: `url(${c.image})` }}
                onClick={() => setTile(c)}
              />
            ))}
          </div>

          {attachments.length ? (
            <div className="fc-attach">
              {attachments.map((a, i) => (
                <div key={a.id} className="fc-thumb">
                  {a.kind === "video" ? (
                    <video src={a.preview} muted playsInline preload="metadata" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- a local preview
                    <img src={a.preview} alt="" />
                  )}
                  {a.kind === "video" ? (
                    <span className="fc-thumb__badge">
                      <PlayGlyph size={10} filled /> {clock(a.durationMs)}
                    </span>
                  ) : null}
                  {progress !== null ? (
                    <span className="fc-thumb__progress" style={{ transform: `scaleX(${Math.min(1, Math.max(0, progress * attachments.length - i))})` }} />
                  ) : null}
                  <div className="fc-thumb__tools">
                    {i > 0 ? <button aria-label="Move earlier" disabled={uploading} onClick={() => moveAttachment(a.id, -1)}>‹</button> : null}
                    {i < attachments.length - 1 ? <button aria-label="Move later" disabled={uploading} onClick={() => moveAttachment(a.id, 1)}>›</button> : null}
                    <button aria-label="Remove" disabled={uploading} onClick={() => removeAttachment(a.id)}>
                      <CloseIcon size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {progress !== null ? (
            <div className="fc-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
              <span style={{ transform: `scaleX(${progress})` }} />
            </div>
          ) : null}
        </section>

        {/* --------------------------------------------- the options ---- */}
        <section className="fc-right" aria-label="Options">
          <div className="fc-tools">
            <button className="fc-tool" disabled={uploading || attachments.length >= MAX_MEDIA} onClick={() => fileInput.current?.click()}>
              <ImageIcon size={20} />
              <span>{attachments.length ? `photos & videos · ${attachments.length}/${MAX_MEDIA}` : "photos & videos"}</span>
            </button>
            <button className="fc-tool fc-tool--camera" disabled={uploading || attachments.length >= MAX_MEDIA} onClick={() => cameraInput.current?.click()}>
              <CameraIcon size={20} />
              <span>camera</span>
            </button>
            <input ref={fileInput} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => (void addFiles(e.target.files), (e.target.value = ""))} />
            <input ref={cameraInput} type="file" accept="image/*,video/*" capture="environment" hidden onChange={(e) => (void addFiles(e.target.files), (e.target.value = ""))} />
          </div>

          {format !== "poll" ? (
            <div className="fc-block">
              <h3>voice note</h3>
              {voice.recording ? (
                <div className="fc-rec">
                  <span className="fc-rec__dot" aria-hidden="true" />
                  <span className="fc-rec__time">{clock(voice.ms)}</span>
                  <button className="fc-pill fc-pill--small" onClick={toggleRecording}>
                    <StopGlyph size={14} filled /> stop
                  </button>
                  <button className="fc-pill fc-pill--small fc-pill--ghost" onClick={() => void voice.cancel()}>
                    discard
                  </button>
                </div>
              ) : voiceMedia ? (
                <div className="fc-voice">
                  <VoicePlayer media={voiceMedia} />
                  <button className="fc-iconbtn" aria-label="Remove voice note" onClick={() => setVoiceNote(null)}>
                    <TrashIcon size={18} />
                  </button>
                </div>
              ) : (
                <button className="fc-tool" disabled={voiceUploading} onClick={toggleRecording}>
                  <MicIcon size={20} />
                  <span>{voiceUploading ? "saving…" : "record a voice note"}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="fc-block">
              <h3>options</h3>
              {pollOptions.map((o, i) => (
                <div key={i} className="fc-option">
                  <span className="fc-option__letter">{"ABCD"[i]}</span>
                  <input
                    value={o}
                    maxLength={80}
                    placeholder={`Option ${i + 1}`}
                    onChange={(e) => (setPollOptions(pollOptions.map((x, n) => (n === i ? e.target.value : x))), setError(null))}
                  />
                  {pollOptions.length > 2 ? (
                    <button className="fc-iconbtn" aria-label={`Remove option ${i + 1}`} onClick={() => setPollOptions(pollOptions.filter((_, n) => n !== i))}>
                      <CloseIcon size={16} />
                    </button>
                  ) : null}
                </div>
              ))}
              {pollOptions.length < 4 ? (
                <button className="fc-add" onClick={() => setPollOptions([...pollOptions, ""])}>
                  <PlusIcon size={16} /> add option
                </button>
              ) : null}
              <div className="fc-chips" role="radiogroup" aria-label="Poll length">
                {POLL_LENGTHS.map((d) => (
                  <button key={d.days} role="radio" aria-checked={pollDays === d.days} className={`fc-chip ${pollDays === d.days ? "is-on" : ""}`} onClick={() => setPollDays(d.days)}>
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="fc-block" ref={topicsRef}>
            <h3>topic <span className="fc-req">required</span></h3>
            <div className="fc-chips fc-chips--wrap" role="radiogroup" aria-label="Topic">
              {TOPICS.map((t) => (
                <button key={t} role="radio" aria-checked={topic === t} className={`fc-chip ${topic === t ? "is-on" : ""}`} onClick={() => (setTopic(topic === t ? null : t), setError(null))}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          {topic === FAITH_TOPIC ? (
            <div className="fc-block">
              <h3>
                <HugeiconsIcon icon={BookOpen01Icon} size={16} color="currentColor" strokeWidth={1.8} aria-hidden="true" /> verse <span className="fc-req">optional</span>
              </h3>
              <div className="fc-list" role="radiogroup" aria-label="Verse">
                {VERSES.map((v) => (
                  <button key={v.reference} role="radio" aria-checked={scripture === v.reference} className={`fc-listitem ${scripture === v.reference ? "is-on" : ""}`} onClick={() => setScripture(scripture === v.reference ? null : v.reference)}>
                    <strong>{v.reference}</strong>
                    <span>{v.text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="fc-block">
            <h3>who can reply</h3>
            <div className="fc-list" role="radiogroup" aria-label="Who can reply">
              {AUDIENCES.map((a) => (
                <button key={a.key} role="radio" aria-checked={audience === a.key} className={`fc-listitem fc-listitem--row ${audience === a.key ? "is-on" : ""}`} onClick={() => setAudience(a.key)}>
                  <HugeiconsIcon icon={a.icon} size={20} color="currentColor" strokeWidth={1.7} aria-hidden="true" />
                  <span>
                    <strong>{a.label}</strong>
                    <span>{a.detail}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <label className="fc-switch">
            <HugeiconsIcon icon={AnonymousIcon} size={22} color="currentColor" strokeWidth={1.7} aria-hidden="true" />
            <span>
              <strong>Post anonymously</strong>
              <span>Your name won&apos;t be shown. Our team can still see who posted, to keep everyone safe.</span>
            </span>
            <input type="checkbox" role="switch" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
            <span className="fc-switch__track" aria-hidden="true" />
          </label>

          {error ? (
            <p className="fc-error" role="alert">
              {error}
            </p>
          ) : null}
          <button className={`fc-pill fc-post ${valid ? "" : "is-dim"}`} disabled={busy} onClick={publish}>
            {postLabel}
          </button>
          {dragging ? <p className="fc-drop">Drop photos or videos to add them</p> : null}
        </section>
      </div>
    </div>
  );
}
