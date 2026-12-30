"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import { api, useSession, refreshUser } from "../../lib/forooms-api";
import { markOnboardedHere, useSuggestedPeople, type SuggestedPerson } from "../../lib/account";
import { uploadImage } from "../../lib/media";
import { TOPICS } from "../../lib/topics";
import { enablePush, pushState, type PushState } from "../../lib/web-push";
import { Avatar, compact } from "../_ui/post-bits";
import { OfficialBadge } from "../_ui/official-badge";
import { BellIcon, CameraIcon, CheckIcon, ChevronLeftIcon, CloseIcon } from "../_ui/icons";
import { useToast } from "../_ui/motion";
import "./onboarding.css";

const STEPS = ["topics", "story", "people", "alerts"] as const;
type Step = (typeof STEPS)[number];
const MIN_TOPICS = 3;
const MAX_TOPICS = 12;
const ease = [0.22, 1, 0.36, 1] as const;

/**
 * First run for a new member, once, like the app's onboarding
 * (mobile/src/app/onboarding.tsx): what they want to talk about, who they
 * are, who to follow, and whether to hear about replies. Every step saves
 * something real, and every step can be skipped. Finishing marks the account
 * onboarded (PATCH /users/me { onboarded: true }), which stops the redirect
 * in providers.tsx.
 */
export default function OnboardingPage() {
  const session = useSession();
  const router = useRouter();
  const toast = useToast();
  const user = session.user;

  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [busy, setBusy] = useState(false);
  const step: Step = STEPS[index]!;

  const [topics, setTopics] = useState<string[]>([]);
  const [bio, setBio] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null | undefined>(undefined);
  const [push, setPush] = useState<PushState | null>(null);

  useEffect(() => {
    if (session.status === "signedOut") router.replace("/");
  }, [session.status, router]);
  useEffect(() => {
    let live = true;
    pushState().then((s) => live && setPush(s)).catch(() => live && setPush("unsupported"));
    return () => {
      live = false;
    };
  }, []);

  if (!user) return <div className="ob"><div className="fx-spinner" /></div>;
  const bioText = bio ?? user.bio ?? "";

  function go(to: number) {
    setDir(to > index ? 1 : -1);
    setIndex(to);
  }

  async function finish() {
    setBusy(true);
    try {
      await api("/users/me", { method: "PATCH", json: { onboarded: true } });
      markOnboardedHere(user!.id);
      // Reload the signed-in user so `needsOnboarding` is false everywhere at once.
      await refreshUser().catch(() => undefined);
      router.replace("/");
    } catch (e) {
      toast(e instanceof Error ? `Couldn't finish setting up. ${e.message}` : "Couldn't finish setting up.");
      setBusy(false);
    }
  }

  /** Saves this step's answer (unless skipped), then moves on. */
  async function next(skip = false) {
    if (busy) return;
    if (!skip) {
      setBusy(true);
      try {
        if (step === "topics" && topics.length) await api("/feed/interests", { method: "PUT", json: { topics } });
        if (step === "story" && bioText.trim() !== (user!.bio ?? "")) await api("/users/me", { method: "PATCH", json: { bio: bioText.trim() } });
        if (step === "alerts" && push === "off") {
          // Must run from this click: browsers only ask then. A refusal is fine.
          setPush(await enablePush().catch(() => "off" as const));
        }
      } catch (e) {
        toast(e instanceof Error ? e.message : "Couldn't save that.");
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    if (index === STEPS.length - 1) await finish();
    else go(index + 1);
  }

  const canNext = step !== "topics" || topics.length >= MIN_TOPICS;
  const label =
    step === "topics"
      ? topics.length >= MIN_TOPICS
        ? "next"
        : `pick ${MIN_TOPICS - topics.length} more`
      : step === "alerts"
        ? push === "off"
          ? "turn on notifications"
          : "let's go"
        : "next";

  return (
    <div className="ob" role="dialog" aria-modal="true" aria-label="Set up your account">
      <div className="ob-frame">
        <header className="ob-top">
          {index > 0 ? (
            <button className="ob-round" aria-label="Back" onClick={() => go(index - 1)}>
              <ChevronLeftIcon size={22} strokeWidth={2} />
            </button>
          ) : (
            <span className="ob-brand" aria-hidden="true">forooms</span>
          )}
          <div className="ob-progress" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={index + 1} aria-label={`Step ${index + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => (
              <span key={s} className={i <= index ? "is-on" : ""} />
            ))}
          </div>
          <button className="ob-skip" onClick={() => next(true)} disabled={busy}>
            skip
          </button>
        </header>

        <div className="ob-stage">
          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.div
              key={step}
              className="ob-step"
              custom={dir}
              initial={{ opacity: 0, x: 40 * dir }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 * dir }}
              transition={{ duration: 0.28, ease }}
            >
              {step === "topics" ? <TopicsStep selected={topics} onChange={setTopics} /> : null}
              {step === "story" ? (
                <StoryStep
                  name={user.displayName}
                  color={user.avatarColor}
                  avatarUrl={avatarUrl === undefined ? user.avatarUrl : avatarUrl}
                  onAvatar={setAvatarUrl}
                  bio={bioText}
                  onBio={setBio}
                />
              ) : null}
              {step === "people" ? <PeopleStep /> : null}
              {step === "alerts" ? <AlertsStep state={push} /> : null}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className="ob-foot">
          <button className={`ob-next ${canNext ? "" : "is-off"}`} disabled={!canNext || busy} onClick={() => next()}>
            {busy ? <span className="ob-spin" aria-label="Saving" /> : label}
          </button>
          {step === "alerts" && push === "off" ? (
            <button className="ob-later" onClick={() => next(true)} disabled={busy}>
              not now
            </button>
          ) : null}
        </footer>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- steps ---- */

function Heading({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="ob-heading">
      <h1>{title}</h1>
      <p>{detail}</p>
    </div>
  );
}

function TopicsStep({ selected, onChange }: { selected: string[]; onChange: (t: string[]) => void }) {
  const toast = useToast();
  function toggle(topic: string) {
    if (selected.includes(topic)) return onChange(selected.filter((t) => t !== topic));
    if (selected.length >= MAX_TOPICS) return toast(`Up to ${MAX_TOPICS} for now. You can change these any time.`);
    onChange([...selected, topic]);
  }
  return (
    <>
      <Heading title="what do you love talking about?" detail={`Pick at least ${MIN_TOPICS}. Your feed starts with these, and you can change them any time.`} />
      <div className="ob-chips">
        {TOPICS.map((topic) => {
          const on = selected.includes(topic);
          return (
            <motion.button key={topic} whileTap={{ scale: 0.95 }} role="checkbox" aria-checked={on} className={`ob-chip ${on ? "is-on" : ""}`} onClick={() => toggle(topic)}>
              {on ? <CheckIcon size={15} strokeWidth={2.6} /> : null}
              {topic}
            </motion.button>
          );
        })}
      </div>
    </>
  );
}

function StoryStep({
  name,
  color,
  avatarUrl,
  onAvatar,
  bio,
  onBio,
}: {
  name: string;
  color: string;
  avatarUrl: string | null;
  onAvatar: (url: string) => void;
  bio: string;
  onBio: (b: string) => void;
}) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<number | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Pick a photo.");
    setUploading(0);
    try {
      const { url } = await uploadImage(file, "avatar", (f) => setUploading(f));
      await api("/users/me", { method: "PATCH", json: { avatarUrl: url } });
      onAvatar(url);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't upload that photo.");
    } finally {
      setUploading(null);
    }
  }

  return (
    <>
      <Heading title="what's your story?" detail="A photo and a line about you make it easier for people to say hi." />
      {/* The bio sits in a speech bubble that points at your photo. */}
      <div className="ob-bubble">
        <textarea
          value={bio}
          onChange={(e) => onBio(e.target.value)}
          maxLength={160}
          rows={4}
          placeholder="Introduce yourself. What do you care about? What are you curious about?"
          aria-label="Your bio"
        />
        <span className="ob-counter">{bio.length}/160</span>
      </div>
      <button className="ob-avatar" onClick={() => input.current?.click()} aria-label={avatarUrl ? "Change profile photo" : "Add profile photo"} disabled={uploading !== null}>
        <span className="ob-avatar__ring">
          <Avatar author={{ displayName: name, avatarUrl, avatarColor: color }} size={104} />
        </span>
        <span className="ob-avatar__cam" aria-hidden="true">
          {uploading !== null ? <span className="ob-spin ob-spin--sm" /> : <CameraIcon size={18} strokeWidth={2} />}
        </span>
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      <p className="ob-note">
        {uploading !== null ? `Uploading… ${Math.round(uploading * 100)}%` : avatarUrl ? "Looking good." : "Click to add a photo"}
      </p>
    </>
  );
}

/* ------------------------------------------------------------ people ---- */

/**
 * People worth hearing: suggested people one card at a time. Drag right or
 * press follow to follow; drag left or press pass to move on.
 */
function PeopleStep() {
  const people = useSuggestedPeople(true);
  const toast = useToast();
  const [at, setAt] = useState(0);
  const [followed, setFollowed] = useState(0);
  const list = people.data ?? [];
  const current = list[at];

  function decide(person: SuggestedPerson, follow: boolean) {
    setAt((i) => i + 1);
    if (!follow) return;
    setFollowed((n) => n + 1);
    api(`/users/${person.id}/follow`, { method: "POST" }).catch(() => {
      setFollowed((n) => n - 1);
      toast(`Couldn't follow ${person.displayName}.`);
    });
  }

  return (
    <>
      <Heading title="people worth hearing" detail="Follow the voices you want to hear. Their conversations show up in your feed." />
      {people.isPending ? <div className="fx-spinner" /> : null}
      {people.isError ? <p className="ob-note">Couldn&apos;t load suggestions. You can find people in search later.</p> : null}
      {people.data && !current ? (
        <div className="ob-done">
          <strong>{followed ? `you followed ${followed}` : "that's everyone for now"}</strong>
          <p>{followed ? "Their posts will show up in your feed." : "Find more people any time in search."}</p>
        </div>
      ) : null}
      {current ? (
        <div className="ob-deck">
          {list[at + 1] ? (
            <div className="ob-card ob-card--behind" aria-hidden="true">
              <PersonFace person={list[at + 1]!} />
            </div>
          ) : null}
          <SwipeCard key={current.id} person={current} onDecide={(f) => decide(current, f)} />
          <span className="ob-deck__count" aria-live="polite">
            {at + 1} of {list.length}
          </span>
        </div>
      ) : null}
    </>
  );
}

function SwipeCard({ person, onDecide }: { person: SuggestedPerson; onDecide: (follow: boolean) => void }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-12, 12]);
  const followOpacity = useTransform(x, [20, 120], [0, 1]);
  const passOpacity = useTransform(x, [-120, -20], [1, 0]);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);

  function leave(follow: boolean) {
    setLeaving(follow ? 1 : -1);
  }

  return (
    <motion.div
      className="ob-card"
      style={{ x, rotate }}
      drag={leaving ? false : "x"}
      dragSnapToOrigin
      dragElastic={0.6}
      onDragEnd={(_e, info: PanInfo) => {
        if (info.offset.x > 110 || info.velocity.x > 600) leave(true);
        else if (info.offset.x < -110 || info.velocity.x < -600) leave(false);
      }}
      animate={leaving ? { x: leaving * 520, opacity: 0 } : undefined}
      transition={{ duration: 0.25, ease }}
      onAnimationComplete={() => leaving && onDecide(leaving === 1)}
    >
      <motion.span className="ob-stamp ob-stamp--follow" style={{ opacity: followOpacity }} aria-hidden="true">follow</motion.span>
      <motion.span className="ob-stamp ob-stamp--pass" style={{ opacity: passOpacity }} aria-hidden="true">nah</motion.span>
      <PersonFace person={person} />
      <div className="ob-card__actions">
        <button className="ob-act ob-act--pass" onClick={() => leave(false)} aria-label={`Pass on ${person.displayName}`}>
          <CloseIcon size={24} strokeWidth={2.2} />
        </button>
        <button className="ob-act ob-act--follow" onClick={() => leave(true)} aria-label={`Follow ${person.displayName}`}>
          <CheckIcon size={26} strokeWidth={2.4} />
        </button>
      </div>
    </motion.div>
  );
}

function PersonFace({ person }: { person: SuggestedPerson }) {
  return (
    <div className="ob-face">
      <Avatar author={person} size={88} />
      <strong className="ob-face__name">
        {person.displayName}
        <OfficialBadge size={18} show={person.official} />
      </strong>
      <span className="ob-face__handle">@{person.handle}</span>
      {person.bio ? <p className="ob-face__bio">{person.bio}</p> : null}
      <div className="ob-face__counts">
        <span>
          <b>{compact(person.followers ?? 0)}</b> followers
        </span>
        <span>
          <b>{compact(person.friends ?? 0)}</b> friends
        </span>
      </div>
      {person.followedByYourFollows ? <span className="ob-face__mutual">followed by {person.followedByYourFollows} you follow</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------ alerts ---- */

function AlertsStep({ state }: { state: PushState | null }) {
  return (
    <>
      <div className="ob-bell" aria-hidden="true">
        <BellIcon size={44} strokeWidth={1.6} />
      </div>
      <Heading title="don't miss a reply" detail="We'll only tell you about things that matter:" />
      <ul className="ob-points">
        {["Someone replies to you or mentions you", "A new follower", "A conversation in your forooms gets going"].map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="ob-note ob-note--left">
        {state === "on"
          ? "Notifications are on for this browser."
          : state === "denied"
            ? "Notifications are blocked for this site. You can allow them in your browser's site settings later."
            : state === "needs-install"
              ? "On iPhone and iPad, add Forooms to your Home Screen first (Share, then Add to Home Screen), then turn notifications on in Settings."
              : state === "unsupported" || state === "unavailable"
                ? "This browser can't show notifications, but everything still shows up in Activity."
                : "You can change what you get in Settings, any time."}
      </p>
    </>
  );
}
