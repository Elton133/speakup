"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useSession } from "../../../lib/forooms-api";
import { isAdult } from "../../../lib/live";
import {
  CRAFTS,
  CRAFT_COLOR,
  CRAFT_EMOJI,
  CRAFT_LABEL,
  useApplyAsCreator,
  useCreatorByHandle,
  type Craft,
  type CreatorLink,
  type CreatorProfile,
} from "../../../lib/channels";
import { Avatar } from "../../_ui/post-bits";
import { CheckIcon, ChevronLeftIcon, CloseIcon, LinkIcon, PlusIcon } from "../../_ui/icons";
import { softSpring, useToast } from "../../_ui/motion";
import { AuthButton } from "../../_ui/auth-button";
import { Empty, PageHead, VerifiedTick, errorMessage } from "../../_ui/discover-bits";

const TAGLINE_MAX = 80;
const MAX_LINKS = 3;
const STEPS = ["what do you make?", "say it in a line", "looking good ✨"] as const;

const CRAFT_HINT: Record<Craft, string> = {
  music: "songs, worship, beats, spoken word",
  art: "painting, drawing, illustration",
  film: "shorts, docs, video essays",
  writing: "poems, essays, stories, lyrics",
  design: "posters, type, brand, layout",
  photography: "portraits, street, everyday light",
};

const TAGLINE_IDEAS: Record<Craft, string[]> = {
  music: ["songs for slow mornings and loud questions", "afrobeats from my bedroom studio"],
  art: ["painting the Accra I grew up in", "colour, chaos and a little calm"],
  film: ["short films about ordinary people", "telling our stories, one frame at a time"],
  writing: ["poems for the in-between hours", "essays on faith, family and everything else"],
  design: ["posters that make you look twice", "making brands that feel like home"],
  photography: ["everyday light in Kumasi", "portraits of the people I love"],
};

const NEXT = [
  { emoji: "🚪", title: "your room opens", detail: "followers get your updates, react and comment. Only you post there." },
  { emoji: "📌", title: "pin your best work", detail: "it shows on your profile as your portfolio." },
  { emoji: "🌟", title: "a shot at Spotlight", detail: "new creators get featured across Forooms." },
];

/** Become a creator (the app's creator/apply.tsx): what you make, your line, then a look at your card. */
export default function ApplyPage() {
  const session = useSession();
  const me = session.user;
  const existing = useCreatorByHandle(me?.handle);
  const [created, setCreated] = useState<CreatorProfile | null>(null);

  if (session.status === "loading" || (me && existing.isPending)) {
    return (
      <div className="dx-page dx-page--narrow">
        <PageHead title="become a creator" />
        <div className="fx-spinner" />
      </div>
    );
  }
  if (!me) {
    return (
      <div className="dx-page dx-page--narrow">
        <PageHead title="become a creator" />
        <Empty title="Sign in to become a creator">
          <AuthButton className="dx-pill dx-pill--orange">sign in</AuthButton>
        </Empty>
      </div>
    );
  }
  if (created) return <Done channelId={created.channelId} handle={me.handle} />;
  if (existing.data) {
    return (
      <div className="dx-page dx-page--narrow">
        <PageHead title="become a creator" />
        <Empty title="You're already a creator ✨">
          <Link href={`/channels/${existing.data.channelId}`}>Open your channel</Link>
        </Empty>
      </div>
    );
  }
  return <Steps adult={isAdult(me.ageGroup)} onDone={setCreated} />;
}

function Steps({ adult, onDone }: { adult: boolean; onDone: (c: CreatorProfile) => void }) {
  const router = useRouter();
  const toast = useToast();
  const reduced = useReducedMotion();
  const apply = useApplyAsCreator();
  const [step, setStep] = useState(0);
  const [crafts, setCrafts] = useState<Craft[]>([]);
  const [tagline, setTagline] = useState("");
  const [links, setLinks] = useState<CreatorLink[]>([]);

  // The server takes https links only, and none from under-18s.
  const cleanLinks = adult
    ? links
        .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
        .filter((l) => l.url)
        .map((l) => ({
          label: l.label || l.url.replace(/^https?:\/\//, "").split("/")[0],
          url: /^https?:\/\//.test(l.url) ? l.url.replace(/^http:\/\//, "https://") : `https://${l.url}`,
        }))
    : [];
  const ideas = [...new Set(crafts.flatMap((c) => TAGLINE_IDEAS[c]))].slice(0, 4);
  const canNext = step === 0 ? crafts.length > 0 : step === 1 ? tagline.trim().length >= 4 : !apply.isPending;

  function next() {
    if (!canNext) return;
    if (step < 2) return setStep(step + 1);
    apply.mutate(
      { crafts, tagline: tagline.trim(), links: cleanLinks },
      { onSuccess: ({ creator }) => onDone(creator), onError: (e) => toast(`Not sent. ${errorMessage(e)}`) },
    );
  }

  return (
    <div className="dx-page dx-page--narrow">
      <div className="dx-head">
        <button type="button" className="dx-round" aria-label={step ? "Previous step" : "Close"} onClick={() => (step ? setStep(step - 1) : router.back())}>
          {step ? <ChevronLeftIcon size={22} /> : <CloseIcon size={20} />}
        </button>
        <h1 className="dx-title">become a creator</h1>
        <span className="dx-muted">
          {step + 1}/{STEPS.length}
        </span>
      </div>
      <div className="dx-steps" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((_, i) => (
          <i key={i} className={i <= step ? "is-on" : ""} />
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={step} initial={reduced ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? undefined : { opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
          <h2 className="dx-step-title">{STEPS[step]}</h2>

          {step === 0 ? (
            <>
              <p className="dx-lede">Pick everything you make. You&apos;ll get a creator profile, a portfolio and a room of your own.</p>
              <div className="dx-tiles">
                {CRAFTS.map((craft) => {
                  const on = crafts.includes(craft);
                  const color = CRAFT_COLOR[craft];
                  return (
                    <motion.button
                      key={craft}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      whileTap={{ scale: 0.95 }}
                      className={`dx-tile ${on ? "is-on" : ""}`}
                      style={{ background: on ? color : `${color}1F`, borderColor: on ? color : `${color}55` }}
                      onClick={() => setCrafts((l) => (l.includes(craft) ? l.filter((c) => c !== craft) : [...l, craft]))}
                    >
                      <span aria-hidden="true">{CRAFT_EMOJI[craft]}</span>
                      <strong>{CRAFT_LABEL[craft].toLowerCase()}</strong>
                      <small>{CRAFT_HINT[craft]}</small>
                      {on ? (
                        <motion.span className="dx-tile__check" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={softSpring}>
                          <CheckIcon size={20} />
                        </motion.span>
                      ) : null}
                    </motion.button>
                  );
                })}
              </div>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <p className="dx-lede">One line that tells people what your work is about. This is the first thing they&apos;ll read.</p>
              <div style={{ marginTop: 14 }}>
                <textarea
                  className="dx-input"
                  rows={2}
                  value={tagline}
                  maxLength={TAGLINE_MAX}
                  aria-label="Tagline"
                  placeholder="songs for slow mornings and loud questions"
                  onChange={(e) => setTagline(e.target.value)}
                />
                <p className="dx-small" style={{ textAlign: "right", margin: "4px 0 0" }}>
                  {tagline.length}/{TAGLINE_MAX}
                </p>
              </div>
              {ideas.length && !tagline ? (
                <>
                  <p className="dx-label">need a nudge? tap one</p>
                  <div className="dx-ideas">
                    {ideas.map((idea) => (
                      <button key={idea} type="button" className="dx-idea" onClick={() => setTagline(idea)}>
                        {idea}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              <p className="dx-label">your card, live</p>
              <Preview crafts={crafts} tagline={tagline} links={cleanLinks} />
              {adult ? (
                <>
                  <p className="dx-label">links (optional)</p>
                  {links.map((link, i) => (
                    <div key={i} className="dx-link-row">
                      <input
                        className="dx-input"
                        value={link.label}
                        maxLength={20}
                        placeholder="label"
                        aria-label={`Link ${i + 1} label`}
                        onChange={(e) => setLinks(links.map((l, n) => (n === i ? { ...l, label: e.target.value } : l)))}
                      />
                      <input
                        className="dx-input"
                        type="url"
                        value={link.url}
                        placeholder="yoursite.com"
                        aria-label={`Link ${i + 1} address`}
                        autoCapitalize="none"
                        onChange={(e) => setLinks(links.map((l, n) => (n === i ? { ...l, url: e.target.value } : l)))}
                      />
                      <button type="button" className="dx-round" aria-label={`Remove link ${i + 1}`} onClick={() => setLinks(links.filter((_, n) => n !== i))}>
                        <CloseIcon size={16} />
                      </button>
                    </div>
                  ))}
                  {links.length < MAX_LINKS ? (
                    <button type="button" className="dx-pill dx-pill--ghost dx-pill--sm" onClick={() => setLinks([...links, { label: "", url: "" }])}>
                      <PlusIcon size={16} /> add a link
                    </button>
                  ) : null}
                </>
              ) : (
                <p className="dx-small" style={{ marginTop: 14 }}>Links can be added once you&apos;re 18.</p>
              )}
            </>
          ) : null}

          {step === 2 ? (
            <>
              <p className="dx-lede">Here&apos;s your card. Happy with it? Join and your room opens straight away.</p>
              <div style={{ marginTop: 14 }}>
                <Preview crafts={crafts} tagline={tagline} links={cleanLinks} />
              </div>
              <p className="dx-label">what happens next</p>
              {NEXT.map((s) => (
                <div key={s.title} className="dx-next">
                  <span aria-hidden="true">{s.emoji}</span>
                  <div>
                    <strong>{s.title}</strong>
                    <small>{s.detail}</small>
                  </div>
                </div>
              ))}
              <p className="dx-small">Keep it honest and kind. The community guidelines still apply.</p>
            </>
          ) : null}
        </motion.div>
      </AnimatePresence>

      <div className="dx-footer">
        <button type="button" className={`dx-pill ${step === 2 && canNext ? "dx-pill--orange" : ""}`} disabled={!canNext} onClick={next}>
          {step === 0 ? (crafts.length ? `continue with ${crafts.length}` : "pick at least one") : step === 1 ? "continue" : apply.isPending ? "joining…" : "join as a creator ✨"}
        </button>
      </div>
    </div>
  );
}

/** Your creator card, as people will see it: updates as you type. */
function Preview({ crafts, tagline, links }: { crafts: Craft[]; tagline: string; links: CreatorLink[] }) {
  const me = useSession().user;
  return (
    <div className="dx-preview">
      <div className="dx-preview__top">
        <Avatar author={me} size={52} />
        <span>
          <strong style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {me?.displayName ?? "you"} <VerifiedTick size={15} label="Creator" />
          </strong>
          <small>@{me?.handle} · creator</small>
        </span>
      </div>
      <p className="dx-preview__line" style={{ opacity: tagline.trim() ? 1 : 0.6 }}>
        {tagline.trim() ? `“${tagline.trim()}”` : "your line goes here…"}
      </p>
      <div className="dx-preview__chips">
        {crafts.map((c) => (
          <span key={c}>
            {CRAFT_EMOJI[c]} {CRAFT_LABEL[c].toLowerCase()}
          </span>
        ))}
        {links.map((l) => (
          <span key={l.url}>
            <LinkIcon size={12} /> {l.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function Done({ channelId, handle }: { channelId: string; handle: string }) {
  return (
    <div className="dx-page dx-page--narrow">
      <motion.div className="dx-done" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={softSpring}>
        <span className="dx-done__mark" aria-hidden="true">✨</span>
        <h1>you&apos;re a creator ✨</h1>
        <p>Your channel is open, so people can follow your work. New creators get a fair share of Spotlight from day one.</p>
        <p className="dx-small">The verified tick comes after a short look at your work. Keep posting.</p>
        <div className="fx-row">
          <Link className="dx-pill dx-pill--orange" href={`/channels/${channelId}`}>open your channel</Link>
          <Link className="dx-pill dx-pill--ghost" href={`/@${handle}`}>see your profile</Link>
        </div>
      </motion.div>
    </div>
  );
}
