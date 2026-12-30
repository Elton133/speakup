"use client";

import Link from "next/link";
import { cardFor } from "../../../lib/cards";
import { flattenAnswers, useAnswers, useTodayQuestion } from "../../../lib/home";
import { Avatar, compact } from "../post-bits";
import "./home.css";

/**
 * Today's question as a card (the app's today-question-card.tsx): one of the
 * Forooms cards under a wash, the question in Titan One, who has answered,
 * and "answer" or "see answers".
 */
export function TodayQuestionCard() {
  const today = useTodayQuestion();
  const question = today.data?.question;
  const answered = Boolean(today.data?.myAnswer);
  const answers = useAnswers(question?.id);
  const faces = flattenAnswers(answers.data)
    .filter((a, i, all) => all.findIndex((b) => b.author.id === a.author.id) === i)
    .slice(0, 3);

  if (today.isError) return null;
  if (!question) return <div className="hm-qcard hm-qcard--loading" aria-label="Loading today's question" />;

  const count = question.answerCount;
  const countLabel = `${compact(count)} ${count === 1 ? "answer" : "answers"}`;

  return (
    <Link href={`/question/${question.id}`} className="hm-qcard" aria-label={`Today's question: ${question.text}. ${count ? countLabel : "No answers yet"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- one of our own card images */}
      <img className="hm-qcard__bg" src={cardFor({ id: question.id }).image} alt="" />
      <span className="hm-label">
        <span className="hm-live-dot" aria-hidden="true" />
        today&apos;s question
      </span>
      <p className="hm-qcard__text">{question.text}</p>
      <div style={{ display: "grid", gap: 10 }}>
        <span className="hm-meta">
          {faces.length ? (
            <span className="hm-faces">
              {faces.map((a) => (
                <span key={a.id}><Avatar author={a.author} size={22} /></span>
              ))}
            </span>
          ) : null}
          {count ? countLabel : "be the first"}
        </span>
        <span className={`hm-pill ${answered ? "hm-pill--quiet" : ""}`}>{answered ? "see answers" : "answer"}</span>
      </div>
    </Link>
  );
}
