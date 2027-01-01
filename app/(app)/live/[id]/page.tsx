"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { api, useSession } from "../../../lib/forooms-api";
import { LIVE_CAPACITIES, LIVE_REACTIONS, isAdult, useLive, type FloatingReaction, type LivePerson } from "../../../lib/live";
import { ChevronDownIcon, CloseIcon, CommentIcon, HeartIcon, MicIcon, MicOffIcon, MoreIcon, ShareOutIcon, VolumeIcon } from "../../_ui/icons";
import { useToast } from "../../_ui/motion";
import { useAuthPrompt } from "../../_ui/providers";
import { Face, REPORT_REASONS, Sheet, shareRoom } from "../../_ui/live/live-bits";
import { LiveChat } from "../../_ui/live/live-chat";
import "../../_ui/live/live.css";

/**
 * A live audio room (forooms.co/live/<id>, the link the app shares). The host
 * and the people they invite up are on stage; everyone else listens, chats,
 * reacts and can ask to speak. Minimising keeps you in the room: the mini bar
 * brings you back. In step with the app's mobile/src/app/live/[id].tsx.
 */
export default function LiveRoomPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const prompt = useAuthPrompt();
  const signedOut = session.status === "signedOut";

  // Signed-out visitors (most shared links) get the sign-in modal straight away.
  useEffect(() => {
    if (signedOut) prompt("Sign in to join this live room.");
  }, [signedOut, prompt]);

  if (session.status === "loading") return <Pulling />;
  if (signedOut) {
    return (
      <Shell>
        <Message title="someone's live on forooms" detail="Sign in to pull up a seat and listen in.">
          <button type="button" className="lv-pill lv-pill--white lv-pill--block" onClick={() => prompt("Sign in to join this live room.")}>
            sign in
          </button>
        </Message>
      </Shell>
    );
  }
  if (!isAdult(session.user?.ageGroup)) {
    return (
      <Shell>
        <Message title="live rooms are for adults for now" detail="Open voice rooms aren't open to under-18s yet. Everything else on Forooms is yours." />
      </Shell>
    );
  }
  return <Room id={id} />;
}

function Room({ id }: { id: string }) {
  const live = useLive();
  const toast = useToast();
  const router = useRouter();
  const asked = useRef(false);
  const [failed, setFailed] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [details, setDetails] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [person, setPerson] = useState<LivePerson | null>(null);
  const [sizing, setSizing] = useState(false);
  // The seat banner, once closed, stays closed until someone else asks.
  const [seenWaiting, setSeenWaiting] = useState(0);
  const [joinedForum, setJoinedForum] = useState(false);
  const [joiningForum, setJoiningForum] = useState(false);

  // Join once, on arrival, unless this is already the room you're in (live,
  // or just ended). Never again by itself: when the room ends while this
  // page is open, it shows the summary rather than trying to rejoin.
  const here = live.room?.id === id;
  const { join } = live;
  useEffect(() => {
    if (!id || asked.current) return;
    asked.current = true;
    if (here) return;
    void join(id).then((ok) => {
      if (!ok) setFailed(true);
    });
  }, [id, here, join]);

  function retry() {
    setFailed(false);
    void join(id).then((ok) => {
      if (!ok) setFailed(true);
    });
  }

  function back() {
    if (window.history.length > 1) router.back();
    else router.push("/");
  }

  if (live.status === "ended" && here) {
    const reason = live.endReason;
    return (
      <Shell onBack={back}>
        <Message
          title={reason === "removed" ? "the host removed you" : reason === "left" ? "you left the room" : reason === "error" ? "the connection dropped" : "this room has ended"}
          detail={reason === "error" ? "Check your connection and try joining again." : "Thanks for pulling up a seat."}
        >
          {reason === "error" ? (
            <button type="button" className="lv-pill lv-pill--white lv-pill--block" onClick={retry}>
              try again
            </button>
          ) : null}
          <button
            type="button"
            className="lv-pill lv-pill--dark lv-pill--block"
            onClick={() => {
              live.reset();
              back();
            }}
          >
            back
          </button>
        </Message>
      </Shell>
    );
  }

  // Full: ask the people running it for a seat, or try again.
  if (failed && live.status !== "connecting" && live.full?.id === id) {
    const asked = live.full.asked;
    return (
      <Shell onBack={back}>
        <Message
          title="this room is full"
          detail={
            asked
              ? `You asked for a seat. We'll let you know when there's room (it fits ${live.full.capacity}).`
              : `It fits ${live.full.capacity} and they're all here. Ask the host for a seat and we'll let you know when there's room.`
          }
        >
          {asked ? (
            <button type="button" className="lv-pill lv-pill--white lv-pill--block" disabled>
              asked. we&apos;ll let you know
            </button>
          ) : (
            <button type="button" className="lv-pill lv-pill--white lv-pill--block" onClick={() => void live.askSeat()}>
              ask for a seat
            </button>
          )}
          <button type="button" className="lv-pill lv-pill--dark lv-pill--block" onClick={retry}>
            try again
          </button>
          <button type="button" className="lv-pill lv-pill--dark lv-pill--block" onClick={back}>
            back
          </button>
        </Message>
      </Shell>
    );
  }

  if (failed && live.status !== "connecting") {
    return (
      <Shell onBack={back}>
        <Message title="couldn't join this room" detail="It may have ended, or you can't be in it. Check your connection and try again.">
          <button type="button" className="lv-pill lv-pill--white lv-pill--block" onClick={retry}>
            try again
          </button>
          <button type="button" className="lv-pill lv-pill--dark lv-pill--block" onClick={back}>
            back
          </button>
        </Message>
      </Shell>
    );
  }

  if (!here || live.status === "connecting" || live.status === "idle") return <Pulling onBack={back} />;

  const room = live.room!;
  const stage = live.people.filter((p) => p.role !== "listener");
  const audience = live.people.filter((p) => p.role === "listener");
  const hands = audience.filter((p) => p.hand);
  const isHost = live.role === "host";
  // The host, or a moderator of the foroom the live is in.
  const runs = live.manages;
  const onStage = live.role !== "listener";
  const me = live.people.find((p) => p.me);
  const last = live.chat.at(-1);
  // A circle's live always fits the whole circle: no size to manage.
  const sized = runs && !room.circle;
  const seatBanner = sized && live.waiting > 0 && live.waiting !== seenWaiting;
  const offerForum = room.forum && (room.forum.member === false || joinedForum) ? room.forum : null;

  async function joinForum() {
    setJoiningForum(true);
    const ok = await live.joinForum();
    setJoiningForum(false);
    if (ok) setJoinedForum(true);
  }

  async function resize(n: number) {
    const ok = await live.setCapacity(n);
    if (ok) {
      setSizing(false);
      toast(`The room fits ${n} now`);
    }
  }

  async function share() {
    const said = await shareRoom(room.id, room.title);
    if (said) toast(said);
  }

  /** Host and mods get choices; everyone else goes to the profile. */
  function tap(p: LivePerson) {
    if (p.me) return;
    if (runs && p.role !== "host") setPerson(p);
    else if (p.handle) router.push(`/@${p.handle}`);
  }

  function reportRoom(reason: string) {
    setReporting(false);
    api("/reports", { method: "POST", json: { targetType: "live_room", targetId: room.id, reason } }).catch(() => undefined);
    toast("Thanks. We'll take a look.");
  }

  return (
    <div className="lv-page">
      <div className="lv-room">
        <div className="lv-bar">
          <button type="button" className="lv-round" aria-label="Minimise. You stay in the room" title="Minimise" onClick={back}>
            <ChevronDownIcon size={22} />
          </button>
          <span className="lv-grow" />
          <button type="button" className="lv-round" aria-label="Share the room" title="Share" onClick={() => void share()}>
            <ShareOutIcon size={19} />
          </button>
          <button
            type="button"
            className="lv-leave"
            aria-label={isHost ? "End the room" : "Leave quietly"}
            onClick={() => (isHost ? setConfirmEnd(true) : void live.leave())}
          >
            ✌️ {isHost ? "end" : "leave"}
          </button>
        </div>

        <motion.header className="lv-head" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="lv-meta">
            <span className="lv-tag">
              <span className="lv-dot" aria-hidden="true" />
              live{room.topic ? ` · ${room.topic.toLowerCase()}` : ""}
            </span>
            <span className="lv-count">
              {sized ? `${live.people.length}/${live.capacity}` : live.people.length} in the room
            </span>
            <span className="lv-grow" />
            <button type="button" className="lv-icon" aria-label="Room details" title="Room details" onClick={() => setDetails(true)}>
              <MoreIcon size={24} />
            </button>
          </div>
          <h1 className="lv-title">{room.title}</h1>
          {room.forum && room.channel ? (
            <Link href={`/forums/${room.forum.id}`} className="lv-place" aria-label={`In ${room.forum.name}, room ${room.channel.name}. Open the foroom`}>
              <Face name={room.forum.name} url={room.forum.avatarUrl} color="#262626" size={22} radius={7} />
              {room.forum.name} · #{room.channel.name}
            </Link>
          ) : room.circle ? (
            <Link href={`/circles/${room.circle.id}`} className="lv-place" aria-label={`In the circle ${room.circle.name}. Open the circle`}>
              <Face name={room.circle.name} url={null} color="#262626" size={22} radius={7} />
              {room.circle.name} · circle
            </Link>
          ) : null}
          {offerForum ? (
            <button
              type="button"
              className={`lv-pill lv-pill--sm lv-joinforum ${joinedForum ? "lv-pill--dark" : "lv-pill--white"}`}
              disabled={joinedForum || joiningForum}
              onClick={() => void joinForum()}
            >
              {joinedForum ? "joined" : joiningForum ? "joining…" : `join ${offerForum.name.toLowerCase()}`}
            </button>
          ) : null}
        </motion.header>

        {seatBanner ? (
          <div className="lv-seats" role="status">
            <span className="lv-seats__text">
              <strong>
                {live.waiting === 1 ? `${live.lastAsker ?? "someone"} wants a seat` : `${live.waiting} people want a seat`}
              </strong>
              <small>the room&apos;s full at {live.capacity}</small>
            </span>
            <button type="button" className="lv-pill lv-pill--white lv-pill--sm" onClick={() => setSizing(true)}>
              make room
            </button>
            <button type="button" className="lv-icon" aria-label="Not now" onClick={() => setSeenWaiting(live.waiting)}>
              <CloseIcon size={18} />
            </button>
          </div>
        ) : null}

        {live.audioBlocked ? (
          <button type="button" className="lv-hear" onClick={() => void live.startAudio()}>
            <VolumeIcon size={20} />
            tap to hear the room
          </button>
        ) : null}

        <div className="lv-grid lv-grid--stage">
          {stage.map((p) => (
            <Person key={p.id} person={p} onClick={() => tap(p)} stage />
          ))}
        </div>

        {runs && hands.length ? (
          <>
            <h2 className="lv-section">hands up · {hands.length}</h2>
            <div className="lv-hands">
              {hands.map((p) => (
                <div key={p.id} className="lv-hand">
                  <Face name={p.name} url={p.avatarUrl} color={p.avatarColor} size={40} />
                  <span className="lv-hand__who">
                    <strong>{p.name}</strong>
                    {p.handle ? <small>@{p.handle}</small> : null}
                  </span>
                  <button type="button" className="lv-pill lv-pill--white lv-pill--sm" aria-label={`Invite ${p.name} to speak`} onClick={() => void live.setSpeaker(p.id, true)}>
                    invite up
                  </button>
                </div>
              ))}
            </div>
          </>
        ) : null}

        <h2 className="lv-section">listening · {audience.length}</h2>
        {audience.length ? (
          <div className="lv-grid lv-grid--audience">
            {audience.map((p) => (
              <Person key={p.id} person={p} onClick={() => tap(p)} />
            ))}
          </div>
        ) : (
          <p className="lv-empty">no one&apos;s listening yet. share the room to bring people in.</p>
        )}

        {/* The latest chat line, then what you can do. */}
        <div className="lv-dock">
          {last ? (
            <button type="button" className="lv-last" aria-label="Open the room chat" onClick={() => setChatOpen(true)}>
              <Face name={last.author.displayName} url={last.author.avatarUrl} color={last.author.avatarColor} size={24} radius={8} />
              <span>
                <strong>{last.author.displayName.split(" ")[0]} </strong>
                {last.body}
              </span>
            </button>
          ) : null}

          <AnimatePresence>
            {picking ? (
              <motion.div className="lv-picker" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} role="group" aria-label="Reactions">
                {LIVE_REACTIONS.map((emoji) => (
                  <button key={emoji} type="button" aria-label={`React ${emoji}`} onClick={() => live.react(emoji)}>
                    {emoji}
                  </button>
                ))}
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div className="lv-dock__row">
            {onStage ? (
              <button
                type="button"
                className={`lv-primary ${live.micOn ? "is-on" : "is-muted"}`}
                aria-label={live.micOn ? "Mute" : "Unmute"}
                aria-pressed={live.micOn}
                onClick={() => void live.toggleMic()}
              >
                {live.micOn ? <MicIcon size={20} strokeWidth={2} /> : <MicOffIcon size={20} strokeWidth={2} />}
                {live.micOn ? "you're live" : "tap to talk"}
              </button>
            ) : (
              <button
                type="button"
                className={`lv-primary ${me?.hand ? "is-muted" : "is-ask"}`}
                aria-label={me?.hand ? "Lower your hand" : "Ask to speak"}
                aria-pressed={Boolean(me?.hand)}
                onClick={() => void live.setHand(!me?.hand)}
              >
                <span aria-hidden="true">✋</span>
                {me?.hand ? "hand raised" : "ask to speak"}
              </button>
            )}
            <span className="lv-grow" />
            <button type="button" className="lv-round lv-round--lg lv-dock__chat" aria-label="Room chat" onClick={() => setChatOpen(true)}>
              <CommentIcon size={22} />
            </button>
            <button
              type="button"
              className={`lv-round lv-round--lg ${picking ? "is-on" : ""}`}
              aria-label={picking ? "Close reactions" : "React"}
              aria-expanded={picking}
              onClick={() => setPicking((p) => !p)}
            >
              <HeartIcon size={22} filled={picking} />
            </button>
          </div>
        </div>
      </div>

      <LiveChat open={chatOpen} onClose={() => setChatOpen(false)} />
      <Reactions items={live.reactions} />

      <Sheet open={details} onClose={() => setDetails(false)} title="room details">
        <div className="lv-group">
          <button type="button" className="lv-row" onClick={() => (setDetails(false), void share())}>
            share room
          </button>
          {sized ? (
            <button type="button" className="lv-row lv-row--split" onClick={() => (setDetails(false), setSizing(true))}>
              room size
              <span>{live.capacity}</span>
            </button>
          ) : null}
          {live.role === "speaker" && me ? (
            <button type="button" className="lv-row" onClick={() => (setDetails(false), void live.setSpeaker(me.id, false))}>
              move back to listening
            </button>
          ) : null}
          {!isHost ? (
            <button type="button" className="lv-row" onClick={() => (setDetails(false), setReporting(true))}>
              report room
            </button>
          ) : null}
        </div>
        {runs ? (
          <div className="lv-group">
            <button type="button" className="lv-row is-danger" onClick={() => (setDetails(false), setConfirmEnd(true))}>
              end room for everyone
            </button>
          </div>
        ) : null}
      </Sheet>

      <Sheet open={sizing} onClose={() => setSizing(false)} title="room size">
        <p className="lv-sheet__lead">
          {live.waiting
            ? `${live.waiting} ${live.waiting === 1 ? "person wants" : "people want"} a seat. Make the room bigger and they'll hear there's room.`
            : `How many can listen at once. Speakers and moderators always get in.`}
        </p>
        <div className="lv-sizes" role="radiogroup" aria-label="Room size">
          {LIVE_CAPACITIES.map((n) => {
            const on = live.capacity === n;
            return (
              <button key={n} type="button" role="radio" aria-checked={on} className={`lv-chip ${on ? "is-on" : ""}`} onClick={() => (on ? setSizing(false) : void resize(n))}>
                {n}
              </button>
            );
          })}
        </div>
        <p className="lv-golive__note">{live.people.length} in the room now · fits {live.capacity}</p>
      </Sheet>

      <Sheet open={reporting} onClose={() => setReporting(false)} title="report room">
        <p className="lv-sheet__lead">Why are you reporting this room? Only our team sees it.</p>
        <div className="lv-group">
          {REPORT_REASONS.map((r) => (
            <button key={r} type="button" className="lv-row" onClick={() => reportRoom(r)}>
              {r.toLowerCase()}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={confirmEnd} onClose={() => setConfirmEnd(false)} title="end the room?">
        <p className="lv-sheet__lead">Everyone will be disconnected.</p>
        <div className="lv-stack">
          <button type="button" className="lv-pill lv-pill--danger lv-pill--block" onClick={() => (setConfirmEnd(false), void live.end())}>
            end room
          </button>
          <button type="button" className="lv-pill lv-pill--dark lv-pill--block" onClick={() => setConfirmEnd(false)}>
            cancel
          </button>
        </div>
      </Sheet>

      <Sheet open={Boolean(person)} onClose={() => setPerson(null)} title={person?.name ?? ""}>
        {person ? (
          <div className="lv-group">
            {person.handle ? (
              <button type="button" className="lv-row" onClick={() => (setPerson(null), router.push(`/@${person.handle}`))}>
                view profile
              </button>
            ) : null}
            {person.role !== "listener" && person.micOn ? (
              <button type="button" className="lv-row" onClick={() => (setPerson(null), void live.muteMic(person.id))}>
                mute mic
              </button>
            ) : null}
            {person.role === "speaker" ? (
              <button type="button" className="lv-row" onClick={() => (setPerson(null), void live.setSpeaker(person.id, false))}>
                move to listeners
              </button>
            ) : (
              <button type="button" className="lv-row" onClick={() => (setPerson(null), void live.setSpeaker(person.id, true))}>
                invite to speak
              </button>
            )}
            <button type="button" className="lv-row is-danger" onClick={() => (setPerson(null), void live.remove(person.id))}>
              remove from room
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}

/**
 * A face in the room: a rounded square, never a circle. On stage it carries
 * the name under it, a tight orange edge while they talk and a muted badge.
 */
function Person({ person, onClick, stage }: { person: LivePerson; onClick: () => void; stage?: boolean }) {
  const label = `${person.name}${person.role === "host" ? ", host" : ""}${person.speaking ? ", speaking" : ""}${stage && !person.micOn ? ", muted" : ""}${person.hand ? ", hand raised" : ""}`;
  return (
    <motion.button layout type="button" className={`lv-person ${stage ? "lv-person--stage" : ""}`} aria-label={label} onClick={onClick} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <span className="lv-person__pic">
        <Face name={person.name} url={person.avatarUrl} color={person.avatarColor} size="100%" />
        {/* The talking edge sits right on the photo: no gap. */}
        <span className={`lv-person__edge ${person.speaking ? "is-speaking" : ""}`} aria-hidden="true" />
        {stage && !person.micOn ? (
          <span className="lv-person__muted" aria-hidden="true">
            <MicOffIcon size={12} strokeWidth={2.2} />
          </span>
        ) : null}
        {person.hand ? (
          <motion.span className="lv-person__hand" aria-hidden="true" initial={{ scale: 0 }} animate={{ scale: 1 }}>
            ✋
          </motion.span>
        ) : null}
      </span>
      <span className="lv-person__name">{person.me ? "you" : person.name.split(" ")[0]}</span>
      {person.role === "host" ? <span className="lv-person__host">host</span> : null}
    </motion.button>
  );
}

/** Reactions drift up the right side and fade. */
function Reactions({ items }: { items: FloatingReaction[] }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <div className="lv-reactions" aria-hidden="true">
      {items.map((r) => {
        // A steady sideways spread per reaction, so a burst doesn't stack.
        const n = Number(r.key.slice(1)) || 0;
        return (
          <motion.span
            key={r.key}
            style={{ right: 10 + ((n * 23) % 70) }}
            initial={{ opacity: 0, y: 0, scale: 0.6 }}
            animate={{ opacity: [0, 1, 1, 0], y: [0, -24, -160, -300], scale: [0.6, 1.15, 1, 1] }}
            transition={{ duration: 2.4, times: [0, 0.12, 0.6, 1], ease: "easeOut" }}
          >
            {r.emoji}
          </motion.span>
        );
      })}
    </div>
  );
}

function Shell({ children, onBack }: { children: React.ReactNode; onBack?: () => void }) {
  const router = useRouter();
  return (
    <div className="lv-page lv-page--shell">
      <div className="lv-room">
        <div className="lv-bar">
          <button type="button" className="lv-round" aria-label="Close" onClick={onBack ?? (() => router.push("/"))}>
            <ChevronDownIcon size={22} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Pulling({ onBack }: { onBack?: () => void }) {
  return (
    <Shell onBack={onBack}>
      <div className="lv-center" role="status">
        <span className="lv-spinner" aria-hidden="true" />
        <p className="lv-connecting">pulling up a seat…</p>
      </div>
    </Shell>
  );
}

function Message({ title, detail, children }: { title: string; detail: string; children?: React.ReactNode }) {
  return (
    <div className="lv-center">
      <h1 className="lv-message__title">{title}</h1>
      <p className="lv-message__detail">{detail}</p>
      <div className="lv-stack">{children}</div>
    </div>
  );
}
