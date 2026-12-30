"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "../../../lib/forooms-api";
import { cardFor } from "../../../lib/cards";
import {
  ANSWER_MAX,
  flattenAnswers,
  useAnswerQuestion,
  useAnswers,
  useTodayQuestion,
  useToggleAnswerLike,
  type DailyAnswer,
} from "../../../lib/home";
import { Avatar, ago, compact } from "../../_ui/post-bits";
import { ChevronLeftIcon, HeartIcon } from "../../_ui/icons";
import { OfficialBadge } from "../../_ui/official-badge";
import { useAuthPrompt } from "../../_ui/providers";
import { softSpring, useToast } from "../../_ui/motion";
import "../../_ui/home/home.css";

/**
 * Today's question (the app's question/[id].tsx). The id is the question's
 * id or "today"; either way this shows today's, because only today's is
 * open. Answer first and everyone's answers open up; or skip and look.
 */
export default function QuestionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const reduced = useReducedMotion();
  const signedIn = session.status === "signedIn";

  const today = useTodayQuestion();
  const question = today.data?.question;
  const myAnswer = today.data?.myAnswer ?? null;
  const answers = useAnswers(question?.id);
  const answer = useAnswerQuestion();

  const [draft, setDraft] = useState("");
  const [skipped, setSkipped] = useState(false);
  const [revealedNow, setRevealedNow] = useState(false);
  const [notice, setNotice] = useState<{ held: boolean; crisis: boolean } | null>(null);

  const revealed = Boolean(myAnswer) || skipped;
  const others = useMemo(() => flattenAnswers(answers.data).filter((a) => a.id !== myAnswer?.id), [answers.data, myAnswer?.id]);
  const animate = revealedNow && !reduced;
  // An old link to a past question still lands here, on today's.
  const stale = Boolean(question) && id !== "today" && id !== question?.id;

  // More answers as the end comes into view.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !revealed) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && answers.hasNextPage && !answers.isFetchingNextPage) void answers.fetchNextPage();
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [revealed, answers]);

  function back() {
    if (window.history.length > 1) router.back();
    else router.push("/");
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const body = draft.trim();
    if (!question || !body || answer.isPending) return;
    if (!signedIn) return prompt("Sign in to answer today's question.");
    answer.mutate(
      { questionId: question.id, body },
      {
        onSuccess: ({ moderation }) => {
          setDraft("");
          setRevealedNow(true);
          if (moderation.status === "held" || moderation.crisis) setNotice({ held: moderation.status === "held", crisis: moderation.crisis });
        },
        onError: (err) => toast(err instanceof Error ? err.message : "Your answer wasn't shared. Try again."),
      },
    );
  }

  const bar = (
    <div className="hm-bar">
      <button type="button" className="hm-round" aria-label="Back" onClick={back}>
        <ChevronLeftIcon size={22} />
      </button>
      <h1 className="hm-title">today&apos;s question</h1>
      <span style={{ width: 42 }} />
    </div>
  );

  if (today.isError) {
    return (
      <div className="hm-page">
        {bar}
        <div className="fx-feed--center" style={{ display: "grid" }}>
          <p>Couldn&apos;t load today&apos;s question.</p>
          <button className="hm-pill hm-pill--ghost" style={{ alignSelf: "center" }} onClick={() => today.refetch()}>try again</button>
        </div>
      </div>
    );
  }
  if (!question) {
    return (
      <div className="hm-page">
        {bar}
        <div className="fx-spinner" />
      </div>
    );
  }

  const count = question.answerCount;
  const faces = others.filter((a, i, all) => all.findIndex((b) => b.author.id === a.author.id) === i).slice(0, 4);
  const remaining = ANSWER_MAX - draft.length;

  return (
    <div className="hm-page">
      {bar}

      {stale ? <p className="hm-note">That question has closed. Here&apos;s today&apos;s.</p> : null}

      <motion.section
        className="hm-hero"
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={softSpring}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- one of our own card images */}
        <img className="hm-hero__bg" src={cardFor({ id: question.id }).image} alt="" />
        <span className="hm-hero__label">
          <i aria-hidden="true" />
          {count ? `${compact(count)} ${count === 1 ? "answer" : "answers"} so far` : "be the first to answer"}
        </span>
        <h2 className="hm-hero__text">{question.text}</h2>
        {faces.length ? (
          <span className="hm-meta" style={{ fontSize: 13 }}>
            <span className="hm-faces">
              {faces.map((a) => (
                <span key={a.id}><Avatar author={a.author} size={28} /></span>
              ))}
            </span>
            {myAnswer ? "you're in the conversation" : "are in the conversation"}
          </span>
        ) : null}
      </motion.section>

      {myAnswer ? null : (
        <form className="hm-composer" onSubmit={submit}>
          <label className="hm-field">
            <textarea
              aria-label="Your answer"
              value={draft}
              maxLength={ANSWER_MAX}
              placeholder="say it plainly. a sentence or two is plenty."
              onFocus={() => {
                if (!signedIn && session.status !== "loading") prompt("Sign in to answer today's question.");
              }}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
              }}
            />
            <span className={`hm-field__count ${remaining < 20 ? "is-low" : ""}`}>{remaining}</span>
          </label>
          <button type="submit" className="hm-pill hm-pill--big" disabled={!draft.trim() || answer.isPending}>
            {answer.isPending ? "sharing…" : "share my answer"}
          </button>
        </form>
      )}

      {notice ? (
        <p className="hm-note">
          {notice.held ? "Your answer will show once it's been checked. That usually doesn't take long. " : null}
          {notice.crisis
            ? "It sounds like things might be heavy right now. You don't have to carry it alone: talk to someone you trust, or contact a local helpline. If you're in danger, call your local emergency number."
            : null}
        </p>
      ) : null}

      {revealed ? (
        <motion.h2 className="hm-h2 hm-title" initial={animate ? { opacity: 0 } : false} animate={{ opacity: 1 }}>
          {myAnswer ? "what everyone said" : "answers so far"}
        </motion.h2>
      ) : answers.data ? (
        others.length ? (
          <div className="hm-locked">
            <div className="hm-locked__rows" aria-hidden="true">
              {others.slice(0, 3).map((a) => (
                <AnswerRow key={a.id} answer={a} />
              ))}
            </div>
            <div className="hm-locked__veil">
              <h3 className="hm-title">answer to see what everyone said 👀</h3>
              <p>Your take first, so theirs don&apos;t shape it. Then it all opens up.</p>
              <button
                type="button"
                className="hm-pill hm-pill--white"
                style={{ alignSelf: "center", marginTop: 8 }}
                onClick={() => {
                  setSkipped(true);
                  setRevealedNow(true);
                }}
              >
                skip and look
              </button>
            </div>
          </div>
        ) : (
          <p className="fx-muted">No answers yet. Yours could be the first.</p>
        )
      ) : (
        <div className="fx-spinner" />
      )}

      {revealed ? (
        <div className="hm-answers">
          <AnimatePresence initial={false}>
            {myAnswer ? (
              <motion.div key={myAnswer.id} initial={animate ? { opacity: 0, scale: 0.94 } : false} animate={{ opacity: 1, scale: 1 }} transition={softSpring}>
                <AnswerRow answer={myAnswer} mine />
              </motion.div>
            ) : null}
          </AnimatePresence>
          {others.map((a, i) => (
            <motion.div
              key={a.id}
              initial={animate ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: animate ? 0.12 + Math.min(i, 8) * 0.06 : 0 }}
            >
              <AnswerRow answer={a} />
            </motion.div>
          ))}
          {answers.data && !others.length && !myAnswer ? <p className="fx-muted">No answers yet. Yours could be the first.</p> : null}
          <div ref={sentinel} />
          {answers.isFetchingNextPage ? <div className="fx-spinner" /> : null}
        </div>
      ) : null}

      {revealed && myAnswer ? (
        <div className="fx-row" style={{ justifyContent: "center" }}>
          <Link className="hm-pill hm-pill--ghost" href="/today">today on forooms</Link>
        </div>
      ) : null}
    </div>
  );
}

function AnswerRow({ answer, mine = false }: { answer: DailyAnswer; mine?: boolean }) {
  const like = useToggleAnswerLike();
  const session = useSession();
  const prompt = useAuthPrompt();
  return (
    <article className={`hm-answer ${mine ? "is-mine" : ""}`}>
      <Link href={`/@${answer.author.handle}`} aria-label={`${answer.author.displayName}'s profile`}>
        <Avatar author={answer.author} size={36} />
      </Link>
      <div className="hm-answer__main">
        <div className="hm-answer__meta">
          <Link href={`/@${answer.author.handle}`}>{answer.author.displayName}</Link>
          <OfficialBadge size={14} show={answer.author.official} />
          {mine ? <span className="hm-you">you</span> : null}
          <span>{ago(answer.createdAt)}</span>
        </div>
        <p className="hm-answer__body">{answer.body}</p>
      </div>
      <button
        type="button"
        className={`hm-like ${answer.viewerLiked ? "is-on" : ""}`}
        aria-pressed={answer.viewerLiked}
        aria-label={answer.viewerLiked ? "Unlike answer" : "Like answer"}
        onClick={() => {
          if (session.status !== "signedIn") return prompt("Sign in to like answers.");
          like.mutate({ answerId: answer.id, on: !answer.viewerLiked });
        }}
      >
        <motion.span key={answer.viewerLiked ? "on" : "off"} initial={{ scale: answer.viewerLiked ? 0.5 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 14 }} style={{ display: "grid" }}>
          <HeartIcon size={20} filled={answer.viewerLiked} />
        </motion.span>
        {answer.likes ? <span>{compact(answer.likes)}</span> : null}
      </button>
    </article>
  );
}
